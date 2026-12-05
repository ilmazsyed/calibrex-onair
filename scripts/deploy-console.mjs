// Puts the OnAir console in Calibrex's own Cloudflare account, on its own address.
//
//   CLOUDFLARE_API_TOKEN=… node scripts/deploy-console.mjs --account <account id> \
//     --domain onair.example.com [--secrets-out ~/onair-console-secrets.json]
//
// It builds the console's pages and Worker, creates its database (onair-console) and its release
// storage (onair-releases) if they are missing, uploads the pages and the Worker, sets the health
// schedule and puts the console on the domain (the domain must be in the same account).
//
// The first time, it makes the console's three secrets (VAULT_KEY, SETUP_TOKEN, RELEASE_TOKEN),
// sets them on the Worker and writes them to --secrets-out: keep that file somewhere safe and off
// this computer. Later runs keep the secrets already on the Worker.
//
// The token needs, on Calibrex's account: Workers Scripts Edit, D1 Edit, Workers R2 Storage Edit,
// Account Settings Read; and on the domain's zone: Zone Read, DNS Edit, Workers Routes Edit.

import { execSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { cf, cfError } from "../console/lib/cf.js";
import { assetHash, typeOf } from "../src/site/release.js";
import { toBase64 } from "../console/lib/deploy.js";
import { wranglerSettings } from "./release.mjs";
import { direct } from "./lib/direct.mjs";

const ROOT = resolve(import.meta.dirname, "..");
const arg = name => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : ""; };
const walk = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const NAME = "calibrex-onair-console", DB = "onair-console", BUCKET = "onair-releases";

async function main() {
  const token = process.env.CLOUDFLARE_API_TOKEN, account = arg("account"), domain = arg("domain").toLowerCase();
  if (!token || !/^[0-9a-f]{32}$/.test(account)) throw new Error("Set CLOUDFLARE_API_TOKEN and --account <32-character account id>.");
  if (domain && !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) throw new Error("--domain must be a host name such as onair.example.com.");
  const api = async (method, path, opts, what) => { const r = await cf(token, method, path, opts); if (!r.ok) throw new Error(`${what}: ${cfError(r)}`); return r.result; };
  const A = `/accounts/${account}`;
  const say = s => console.log(`  ${s}`);

  console.log("Building the console…");
  const out = join(ROOT, "release", "console");
  execSync(`npm run console:build && npx wrangler deploy --dry-run -c console/wrangler.toml --outdir ${JSON.stringify(out)}`, { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] });
  const settings = wranglerSettings(readFileSync(join(ROOT, "console", "wrangler.toml"), "utf8"));

  console.log(`Deploying to account ${account}${domain ? ` on ${domain}` : ""}…`);
  const scripts = await api("GET", `${A}/workers/scripts`, {}, "Reading the account's Workers");
  const first = !(scripts || []).some(s => s.id === NAME);
  say(first ? "The console is new in this account." : "The console exists and will be updated.");

  let db = ((await api("GET", `${A}/d1/database?name=${DB}`, {}, "Looking for the database")) || []).find(d => d.name === DB);
  if (!db) db = await api("POST", `${A}/d1/database`, { body: { name: DB } }, "Creating the database");
  say(`Database ${DB} (${db.uuid}).`);
  const b = await cf(token, "GET", `${A}/r2/buckets/${BUCKET}`);
  if (!b.ok && b.status !== 404) throw new Error(`Looking for the release storage: ${cfError(b)}. Turn on R2 in the dashboard (free tier) and give the token Workers R2 Storage: Edit.`);
  if (!b.ok) await api("POST", `${A}/r2/buckets`, { body: { name: BUCKET } }, "Creating the release storage");
  say(`Release storage ${BUCKET}${b.ok ? "" : " created"}.`);

  // The pages.
  const dist = join(ROOT, "dist-console"), files = {};
  let headers = "";
  for (const f of walk(dist)) {
    const path = "/" + relative(dist, f).split("\\").join("/"), buf = readFileSync(f);
    if (path === "/_headers") { headers = buf.toString("utf8"); continue; }
    files[path] = { b64: toBase64(buf), size: buf.length };
    files[path].hash = await assetHash(files[path].b64, path);
  }
  const session = await api("POST", `${A}/workers/scripts/${NAME}/assets-upload-session`, { body: { manifest: Object.fromEntries(Object.entries(files).map(([p, f]) => [p, { hash: f.hash, size: f.size }])) } }, "Starting the upload");
  let completion = session.jwt;
  const byHash = new Map(Object.entries(files).map(([p, f]) => [f.hash, [p, f]]));
  for (const bucket of session.buckets || []) {
    const form = new FormData();
    for (const h of bucket) { const [p, f] = byHash.get(h); form.append(h, new File([f.b64], h, { type: typeOf(p) })); }
    const r = await cf(session.jwt, "POST", `${A}/workers/assets/upload?base64=true`, { form, fetch: direct });
    if (!r.ok) throw new Error(`Uploading the pages: ${cfError(r)}`);
    if (r.result?.jwt) completion = r.result.jwt;
  }
  say(`${(session.buckets || []).flat().length} of ${Object.keys(files).length} page files uploaded.`);

  // The Worker, its bindings and (the first time) its secrets.
  let secrets = null;
  if (first) {
    const target = resolve(arg("secrets-out") || join(process.env.HOME || ".", "onair-console-secrets.json"));
    if (existsSync(target)) throw new Error(`${target} already exists: move it away, or deploy without creating new secrets.`);
    secrets = { VAULT_KEY: randomBytes(32).toString("base64"), SETUP_TOKEN: randomBytes(24).toString("base64url"), RELEASE_TOKEN: randomBytes(32).toString("base64url") };
    writeFileSync(target, JSON.stringify({ account, domain, worker: NAME, ...secrets, note: "Keep this file safe and off shared computers. VAULT_KEY decrypts every customer's token and keys: if it is lost they must all be entered again." }, null, 2) + "\n", { mode: 0o600 });
    say(`Secrets made and written to ${target}.`);
  }
  const metadata = {
    main_module: "worker.js", compatibility_date: settings.compatibility_date, compatibility_flags: settings.compatibility_flags,
    bindings: [
      { type: "assets", name: "ASSETS" }, { type: "d1", name: "CDB", id: db.uuid }, { type: "r2_bucket", name: "RELEASES", bucket_name: BUCKET },
      ...Object.entries(secrets || {}).map(([name, text]) => ({ type: "secret_text", name, text }))
    ],
    ...(first ? {} : { keep_bindings: ["secret_text"] }),
    assets: { jwt: completion, config: { not_found_handling: settings.not_found_handling, run_worker_first: settings.run_worker_first, ...(headers ? { _headers: headers } : {}) } }
  };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  for (const f of readdirSync(out).filter(f => /\.(js|sql)$/.test(f)))
    form.append(f, new File([readFileSync(join(out, f))], f, { type: f.endsWith(".js") ? "application/javascript+module" : "text/plain" }));
  await api("PUT", `${A}/workers/scripts/${NAME}`, { form }, "Uploading the console's Worker");
  say("Worker uploaded.");
  await api("PUT", `${A}/workers/scripts/${NAME}/schedules`, { body: settings.crons.map(cron => ({ cron })) }, "Setting the schedule");
  say(`Schedule ${settings.crons.join(", ")}.`);

  // Its address: the domain, with the workers.dev address closed; or workers.dev alone.
  let url;
  if (domain) {
    const labels = domain.split(".");
    let zone = null;
    for (let i = 0; i <= labels.length - 2 && !zone; i++) zone = ((await api("GET", `/zones?name=${labels.slice(i).join(".")}&account.id=${account}`, {}, "Looking for the domain")) || [])[0] || null;
    if (!zone) throw new Error(`${domain} is not in this Cloudflare account: add the domain first (Add a domain, free plan).`);
    await api("PUT", `${A}/workers/domains`, { body: { hostname: domain, service: NAME, zone_id: zone.id, environment: "production" } }, `Putting the console on ${domain}`);
    await api("POST", `${A}/workers/scripts/${NAME}/subdomain`, { body: { enabled: false, previews_enabled: false } }, "Closing the workers.dev address");
    url = `https://${domain}`;
  } else {
    await api("POST", `${A}/workers/scripts/${NAME}/subdomain`, { body: { enabled: true, previews_enabled: false } }, "Opening the workers.dev address");
    url = `https://${NAME}.${(await api("GET", `${A}/workers/subdomain`, {}, "Reading the workers.dev address")).subdomain}.workers.dev`;
  }
  say(`Address ${url}`);
  for (let i = 1; i <= 24; i++) {
    const r = await direct(`${url}/api/status`).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    if (d && "setup" in d) { console.log(`Done. The console answers at ${url}${d.setup ? ": open it and create the owner account with the SETUP_TOKEN." : "."}`); return; }
    await new Promise(ok => setTimeout(ok, 5000));
  }
  console.log(`Deployed, but ${url} did not answer within two minutes (a new domain's certificate can take a few minutes). Try it shortly.`);
}
main().catch(e => { console.error(e.message); process.exit(1); });
