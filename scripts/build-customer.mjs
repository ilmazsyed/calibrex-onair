// Builds one customer's app from the command line, with the same steps as the console's Build
// page (console/lib/deploy.js). For Calibrex staff when the console is not at hand, and for testing.
//
//   CLOUDFLARE_API_TOKEN=… node scripts/build-customer.mjs \
//     --release release/<version> --site customer-site.json --settings customer-settings.json \
//     --account <account id> [--secrets customer-secrets.json] [--suspend]
//
// settings: { workerName, adminEmail, domain?, youtubeChannel?, wixSite? } (console/lib/checklist.js)
// secrets:  { ADMIN_PASSWORD, GEMINI_API_KEY, … } (only the ones the site's features use)
//
// Calls that carry the customer's token use fetch. The file upload carries Cloudflare's own
// short-lived upload pass instead, so it goes straight to Cloudflare (node:https), never through
// a proxy that might put the account token in its place.

import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import https from "node:https";
import { advance, STEPS } from "../console/lib/deploy.js";
import { cf } from "../console/lib/cf.js";
import { resolveSite } from "../src/site/config.js";

const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : dflt; };
const json = p => JSON.parse(readFileSync(p, "utf8"));

// fetch, straight to the host.
async function direct(url, init = {}) {
  const req = new Request(url, init), body = init.body ? Buffer.from(await req.arrayBuffer()) : null;
  const headers = Object.fromEntries(req.headers);
  if (body) headers["content-length"] = String(body.length);
  return new Promise((ok, fail) => {
    const r = https.request(url, { method: req.method, headers, agent: new https.Agent(), timeout: 30000 }, res => {
      const chunks = []; res.on("data", c => chunks.push(c));
      res.on("end", () => ok(new Response(Buffer.concat(chunks), { status: res.statusCode, headers: Object.entries(res.headers).filter(([, v]) => typeof v === "string") })));
    });
    r.on("timeout", () => r.destroy(new Error("timed out"))); r.on("error", fail);
    if (body) r.write(body);
    r.end();
  });
}

async function main() {
  const token = process.env.CLOUDFLARE_API_TOKEN, accountId = arg("account");
  if (!token || !/^[0-9a-f]{32}$/.test(accountId || "")) throw new Error("Set CLOUDFLARE_API_TOKEN and --account <32-character account id>.");
  const kind = process.argv.includes("--suspend") ? "suspend" : "deploy";
  const relDir = resolve(arg("release", ""));
  const release = json(join(relDir, "manifest.json"));
  // Release files by SHA-256, read from the release folder.
  const where = new Map();
  for (const a of release.assets) where.set(a.sha256, join(relDir, "assets", a.path));
  for (const m of release.modules) where.set(m.sha256, join(relDir, "worker", m.name));
  const config = json(arg("site")), settings = json(arg("settings"));
  resolveSite(config);  // refuses a configuration with problems before anything is sent
  const io = {
    cf: (method, path, opts = {}) => cf(token, method, path, opts),
    fetch: direct, accountId, release, config, settings,
    secrets: arg("secrets") ? json(arg("secrets")) : {}, uploads: [],
    blob: async sha => { const p = where.get(sha); if (!p) throw new Error(`No release file ${sha}`); const b = readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }
  };
  const job = { kind, state: {} };
  console.log(`${kind === "deploy" ? "Building" : "Suspending"} ${settings.workerName} in account ${accountId} (${STEPS[kind].length} steps)…`);
  for (let i = 0; i < 200; i++) {
    const r = await advance(job, io);
    if (r.log && !r.quiet) console.log(`  ${r.log}`);
    if (r.failed) { console.error("Stopped."); process.exit(1); }
    if (r.done) { console.log(`Done.${job.state.url ? ` The app: ${job.state.url}` : ""}`); return; }
    if (r.waitMs) await new Promise(ok => setTimeout(ok, r.waitMs));
  }
  throw new Error("Too many steps.");
}
main().catch(e => { console.error(e.message); process.exit(1); });
