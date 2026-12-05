// Builds a core release: the files every customer's app is made from, with nothing of any site in
// them, and (with --upload) sends it to the OnAir console.
//
//   node scripts/release.mjs                         build release/<version>/ and its manifest
//   node scripts/release.mjs --upload <console-url>  …and upload it (RELEASE_TOKEN in the environment)
//
// The manifest lists every asset and Worker module by SHA-256 (the console stores each once, in its
// RELEASES bucket), the settings the Worker needs from wrangler.toml, and which files the console
// fills in for each customer (the pages' __SITE_…__ tokens, the service worker).

import { execSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { createHash } from "node:crypto";
import { assetHash, typeOf } from "../src/site/release.js";

const ROOT = resolve(import.meta.dirname, "..");
const sh = (cmd, env = {}) => execSync(cmd, { cwd: ROOT, stdio: "inherit", env: { ...process.env, ...env } });
const sha = buf => createHash("sha256").update(buf).digest("hex");
const walk = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });

// The few wrangler.toml settings a customer's Worker copies (no TOML library: the file is ours).
export function wranglerSettings(toml) {
  const str = k => (toml.match(new RegExp(`^${k}\\s*=\\s*"([^"]*)"`, "m")) || [])[1];
  const arr = k => { const m = toml.match(new RegExp(`^${k}\\s*=\\s*\\[([\\s\\S]*?)\\]`, "m")); return m ? [...m[1].replace(/#[^\n]*/g, "").matchAll(/"([^"]*)"/g)].map(x => x[1]) : []; };
  const section = name => { const m = toml.match(new RegExp(`^\\[${name.replace(/[[\]]/g, "\\$&")}\\]\\s*$([\\s\\S]*?)(?=^\\[|(?![\\s\\S]))`, "m")); return m ? m[1] : ""; };
  const vars = Object.fromEntries([...section("vars").matchAll(/^([A-Z_][A-Z0-9_]*)\s*=\s*"([^"]*)"/gm)].map(m => [m[1], m[2]]));
  const assets = section("assets");
  return {
    compatibility_date: str("compatibility_date"),
    compatibility_flags: arr("compatibility_flags"),
    not_found_handling: (assets.match(/not_found_handling\s*=\s*"([^"]+)"/) || [])[1] || "none",
    run_worker_first: arr("run_worker_first"),
    crons: arr("crons"),
    vars,
    durable_objects: [...toml.matchAll(/\[\[durable_objects\.bindings\]\]\s*name\s*=\s*"([^"]+)"\s*class_name\s*=\s*"([^"]+)"/g)].map(m => ({ name: m[1], class_name: m[2] })),
    do_migration: (() => { const m = toml.match(/\[\[migrations\]\]\s*tag\s*=\s*"([^"]+)"\s*new_sqlite_classes\s*=\s*\[([^\]]*)\]/); return m ? { tag: m[1], new_sqlite_classes: [...m[2].matchAll(/"([^"]+)"/g)].map(x => x[1]) } : null; })()
  };
}

async function build() {
  const commit = execSync("git rev-parse --short HEAD", { cwd: ROOT }).toString().trim();
  const dirty = execSync("git status --porcelain", { cwd: ROOT }).toString().trim() ? "-dirty" : "";
  const version = `${new Date().toISOString().slice(0, 10).replace(/-/g, ".")}-${commit}${dirty}`;
  const out = join(ROOT, "release", version);
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });

  sh("node scripts/brandguard.mjs && node scripts/check-migrations.mjs");
  sh(`npx vite build --outDir ${JSON.stringify(join(out, "assets"))} --emptyOutDir`, { ONAIR_RELEASE: "1" });
  sh(`npx wrangler deploy --dry-run --outdir ${JSON.stringify(join(out, "worker"))}`);

  const settings = wranglerSettings(readFileSync(join(ROOT, "wrangler.toml"), "utf8"));
  const assets = [];
  let headers = "";
  for (const f of walk(join(out, "assets")).sort()) {
    const path = "/" + relative(join(out, "assets"), f).split("\\").join("/"), buf = readFileSync(f);
    if (path === "/_headers") { headers = buf.toString("utf8"); continue; }
    const text = /\.(html|js)$/.test(path) ? buf.toString("utf8") : "";
    const fill = path === "/sw.js" ? "sw" : /__SITE_[A-Z_]+__/.test(text) && path.endsWith(".html") ? "html" : "";
    assets.push({ path, sha256: sha(buf), size: buf.length, type: typeOf(path), ...(fill ? { fill } : { hash: await assetHash(buf.toString("base64"), path) }) });
  }
  // A page token left in a script would show on every customer's pages: refuse the release. (The
  // Worker's site slot also reaches the browser bundle, unused there: pages read window.SITE.)
  for (const a of assets) if (a.path.endsWith(".js") && a.path !== "/sw.js" && /__SITE_(?!JSON__)[A-Z_]+__/.test(readFileSync(join(out, "assets", a.path)).toString())) throw new Error(`${a.path} holds a site token`);
  const modules = [];
  for (const f of readdirSync(join(out, "worker")).sort()) {
    if (!/\.(js|sql)$/.test(f)) continue;
    const buf = readFileSync(join(out, "worker", f));
    modules.push({ name: f, type: f.endsWith(".js") ? "esm" : "text", sha256: sha(buf), size: buf.length });
  }
  const bundle = readFileSync(join(out, "worker", "worker.js"), "utf8");
  if (bundle.split('"__SITE_JSON__"').length !== 2) throw new Error("The Worker bundle must hold the site slot exactly once.");
  const manifest = { version, commit, created_at: new Date().toISOString(), main_module: "worker.js", ...settings, headers, assets, modules };
  writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 1));
  console.log(`\nRelease ${version}: ${assets.length} files (${assets.filter(a => a.fill).length} filled per customer), ${modules.length} Worker modules.\n${out}`);
  return { out, manifest };
}

async function upload({ out, manifest }, base) {
  const token = process.env.RELEASE_TOKEN;
  if (!token) throw new Error("Set RELEASE_TOKEN (the console's RELEASE_TOKEN secret).");
  const call = async (method, path, body, type = "application/json") => {
    const r = await fetch(base.replace(/\/$/, "") + path, { method, headers: { authorization: `Bearer ${token}`, "content-type": type }, body });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${method} ${path}: ${d.error || r.status}`);
    return d;
  };
  const { missing } = await call("POST", "/api/releases", JSON.stringify({ manifest }));
  const where = new Map([...manifest.assets.map(a => [a.sha256, join(out, "assets", a.path)]), ...manifest.modules.map(m => [m.sha256, join(out, "worker", m.name)])]);
  let n = 0;
  for (const h of missing) { await call("PUT", `/api/releases/blobs/${h}`, readFileSync(where.get(h)), "application/octet-stream"); if (++n % 25 === 0) console.log(`  ${n}/${missing.length} uploaded`); }
  await call("POST", `/api/releases/${encodeURIComponent(manifest.version)}/publish`, "{}");
  console.log(`Uploaded ${missing.length} new files; release ${manifest.version} is ready in the console.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf("--upload");
  build().then(r => (i > 0 ? upload(r, process.argv[i + 1]) : null)).catch(e => { console.error(e.message); process.exit(1); });
}
