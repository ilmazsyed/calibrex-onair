// Phase 4: building a customer's app in their own Cloudflare account, against a fake Cloudflare
// that keeps state like the real one (scripts, databases, buckets, uploaded files, domains).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { advance, workerVars, toBase64, fromBase64, STEPS, BATCH_BYTES } from "../console/lib/deploy.js";
import { startingSite } from "../console/lib/sites.js";
import { assetHash, precacheList, fillServiceWorker } from "../src/site/release.js";
import { wranglerSettings } from "../scripts/release.mjs";

const enc = new TextEncoder(), dec = new TextDecoder();
const sha = s => createHash("sha256").update(s).digest("hex");
const ACCOUNT = "0123456789abcdef0123456789abcdef";

// A small release, shaped like scripts/release.mjs makes them.
async function makeRelease() {
  const files = {
    "/index.html": `<html lang="__SITE_LANG__"><title>__SITE_TITLE__</title><script src="/site.js"></script></html>`,
    "/sw.js": `const BUILD = "__BUILD_ID__";\nconst PRECACHE = __PRECACHE__;\n`,
    "/assets/app-1.js": "console.log('app');".repeat(50),
    "/assets/big-1.js": "x".repeat(BATCH_BYTES - 10),
    "/admin.html": `<title>__SITE_NAME__ admin</title>`
  };
  const modules = { "worker.js": `const SLOT={json:"__SITE_JSON__"};export default{fetch(){return new Response(SLOT.json)}}`, "0001_x.sql": "CREATE TABLE x (a);" };
  const blobs = new Map();
  const assets = [];
  for (const [path, text] of Object.entries(files)) {
    blobs.set(sha(text), enc.encode(text).buffer);
    const fill = path === "/sw.js" ? "sw" : /__SITE_/.test(text) ? "html" : "";
    assets.push({ path, sha256: sha(text), size: text.length, ...(fill ? { fill } : { hash: await assetHash(toBase64(enc.encode(text)), path) }) });
  }
  const mods = Object.entries(modules).map(([name, text]) => { blobs.set(sha(text), enc.encode(text).buffer); return { name, type: name.endsWith(".js") ? "esm" : "text", sha256: sha(text), size: text.length }; });
  const release = {
    version: "2026.12.04-test", main_module: "worker.js", compatibility_date: "2026-10-16", compatibility_flags: ["nodejs_compat"],
    not_found_handling: "single-page-application", run_worker_first: ["/api/*"], crons: ["* * * * *"],
    vars: { ADMIN_EMAIL: "admin@example.com", SITE_URL: "", WIX_SITE: "", ARCHIVE_DAYS: "90" },
    durable_objects: [{ name: "CONTROL", class_name: "TvControl" }], do_migration: { tag: "v1", new_sqlite_classes: ["TvControl"] },
    headers: "/*\n  X-Frame-Options: DENY\n", assets, modules: mods
  };
  return { release, blob: async h => { if (!blobs.has(h)) throw new Error("missing blob"); return blobs.get(h); } };
}

// The fake Cloudflare: just the API the build uses, with state.
function fakeCloudflare({ zones = [{ id: "zone1", name: "example.com" }], subdomain = "acme", failOnce = {} } = {}) {
  const st = { scripts: {}, dbs: [], buckets: [], files: new Map(), domains: [], schedules: {}, enabled: {}, calls: [], sessions: {} };
  const ok = (result, status = 200) => new Response(JSON.stringify({ success: true, result, errors: [] }), { status, headers: { "content-type": "application/json" } });
  const bad = (status, message) => new Response(JSON.stringify({ success: false, errors: [{ code: status, message }] }), { status });
  const fetch = async (url, init = {}) => {
    const u = new URL(url), m = init.method || "GET", p = u.pathname.replace("/client/v4", "");
    st.calls.push(`${m} ${p}`);
    const key = `${m} ${p}`;
    if (failOnce[key]) { const f = failOnce[key]; delete failOnce[key]; return bad(f[0], f[1]); }
    const auth = (init.headers?.authorization || "");
    if (u.hostname !== "api.cloudflare.com") {
      // The customer's app itself.
      const host = u.hostname, name = host.endsWith(".workers.dev") ? host.split(".")[0] : st.domains.find(d => d.hostname === host)?.service;
      if (!name || !st.scripts[name] || (host.endsWith(".workers.dev") && !st.enabled[name])) throw new TypeError("fetch failed");
      return new Response(JSON.stringify({ ok: true, database: true }), { headers: { "content-type": "application/json" } });
    }
    const A = `/accounts/${ACCOUNT}`;
    let mm;
    if (key === `GET ${A}/workers/scripts`) return ok(Object.entries(st.scripts).map(([id, s]) => ({ id, migration_tag: s.migrationTag })));
    if (key === `GET ${A}/d1/database`) return ok(st.dbs.filter(d => !u.searchParams.get("name") || d.name === u.searchParams.get("name")));
    if (key === `POST ${A}/d1/database`) { const d = { uuid: `db-${st.dbs.length + 1}`, name: JSON.parse(init.body).name }; st.dbs.push(d); return ok(d); }
    if ((mm = p.match(/^\/accounts\/\w+\/r2\/buckets\/([\w-]+)$/)) && m === "GET") return st.buckets.includes(mm[1]) ? ok({ name: mm[1] }) : bad(404, "The specified bucket does not exist.");
    if (key === `POST ${A}/r2/buckets`) { st.buckets.push(JSON.parse(init.body).name); return ok({}); }
    if ((mm = p.match(/^\/accounts\/\w+\/workers\/scripts\/([\w-]+)\/assets-upload-session$/))) {
      const manifest = JSON.parse(init.body).manifest, missing = [...new Set(Object.values(manifest).map(x => x.hash))].filter(h => !st.files.has(h));
      const jwt = `session-${Object.keys(st.sessions).length + 1}`;
      st.sessions[jwt] = { manifest, missing: new Set(missing) };
      const buckets = []; for (let i = 0; i < missing.length; i += 3) buckets.push(missing.slice(i, i + 3));
      return ok({ jwt: missing.length ? jwt : `complete-${jwt}`, buckets });
    }
    if (p === `${A}/workers/assets/upload` && u.searchParams.get("base64") === "true") {
      const jwt = auth.replace("Bearer ", ""), s = st.sessions[jwt];
      if (!s) return bad(401, "Bad upload token");
      for (const [hash, file] of init.body.entries()) {
        const b64 = await file.text(), path = Object.entries(s.manifest).find(([, x]) => x.hash === hash)?.[0];
        if (!path || await assetHash(b64, path) !== hash) return bad(400, `Hash mismatch for ${path}`);
        st.files.set(hash, { path, bytes: fromBase64(b64), type: file.type });
        s.missing.delete(hash);
      }
      return s.missing.size ? ok({}, 202) : ok({ jwt: `complete-${jwt}` }, 201);
    }
    if ((mm = p.match(/^\/accounts\/\w+\/workers\/scripts\/([\w-]+)$/)) && m === "PUT") {
      const meta = JSON.parse(await init.body.get("metadata").text());
      if (!meta.assets?.jwt?.startsWith("complete-")) return bad(400, "Assets upload not complete");
      const prev = st.scripts[mm[1]];
      if (meta.migrations && (meta.migrations.old_tag || "") !== (prev?.migrationTag || "")) return bad(400, "Migration tag mismatch");
      if (!meta.migrations && !prev) return bad(400, "Durable Object class TvControl has no migration");
      const modules = {};
      for (const [name, f] of init.body.entries()) if (name !== "metadata") modules[name] = { text: await f.text(), type: f.type };
      st.scripts[mm[1]] = { meta, modules, migrationTag: meta.migrations?.new_tag || prev?.migrationTag };
      return ok({ id: mm[1], etag: "e1" });
    }
    if ((mm = p.match(/^\/accounts\/\w+\/workers\/scripts\/([\w-]+)\/schedules$/)) && m === "PUT") { if (!st.scripts[mm[1]]) return bad(404, "No such script"); st.schedules[mm[1]] = JSON.parse(init.body); return ok({ schedules: st.schedules[mm[1]] }); }
    if ((mm = p.match(/^\/accounts\/\w+\/workers\/scripts\/([\w-]+)\/subdomain$/)) && m === "POST") { if (!st.scripts[mm[1]]) return bad(404, "No such script"); st.enabled[mm[1]] = JSON.parse(init.body).enabled; return ok({}); }
    if (key === `GET ${A}/workers/subdomain`) return subdomain ? ok({ subdomain }) : bad(404, "No subdomain");
    if (key === "GET /zones") return ok(zones.filter(z => z.name === u.searchParams.get("name")));
    if (key === `PUT ${A}/workers/domains`) { const b = JSON.parse(init.body); st.domains = st.domains.filter(d => d.hostname !== b.hostname); st.domains.push({ id: `dom-${st.domains.length + 1}`, ...b }); return ok(b); }
    if (key === `GET ${A}/workers/domains`) return ok(st.domains.filter(d => d.service === u.searchParams.get("service")));
    if ((mm = p.match(/^\/accounts\/\w+\/workers\/domains\/([\w-]+)$/)) && m === "DELETE") { st.domains = st.domains.filter(d => d.id !== mm[1]); return ok(null); }
    return bad(404, `fake: no route ${key}`);
  };
  return { st, fetch };
}

const { cf } = await import("../console/lib/cf.js");
async function io(fake, extra = {}) {
  const { release, blob } = await makeRelease();
  const config = startingSite("Lagos Live", "tv", "lagos");
  return {
    cf: (method, path, opts = {}) => cf("customer-token", method, path, { fetch: fake.fetch, ...opts }),
    fetch: fake.fetch, accountId: ACCOUNT, release, blob, config,
    settings: { workerName: "lagos-live", adminEmail: "editor@example.com", domain: "news.example.com" },
    secrets: { ADMIN_PASSWORD: "a-very-long-admin-pass", GEMINI_API_KEY: "" },
    uploads: [{ slot: "logo", type: "image/png", data: Buffer.from("fake-png-bytes").toString("base64"), sha256: "x" }],
    ...extra
  };
}
async function run(kind, ioObj, state = {}) {
  const job = { kind, state }, logs = [];
  for (let i = 0; i < 80; i++) {
    const r = await advance(job, ioObj);
    if (r.log) logs.push(r.log);
    if (r.done || r.failed) return { ...r, state: job.state, logs };
  }
  throw new Error("The build did not finish: " + logs.join("\n"));
}

test("a first build makes everything in the customer's account", async () => {
  const fake = fakeCloudflare(), x = await io(fake);
  const r = await run("deploy", x);
  assert.ok(r.done, r.logs.join("\n"));
  const s = fake.st.scripts["lagos-live"];
  assert.ok(s, "the Worker exists");
  // The site is inside the Worker, and the database, bindings, keys and variables are set.
  assert.match(s.modules["worker.js"].text, /Lagos Live/);
  assert.ok(!s.modules["worker.js"].text.includes('"__SITE_JSON__"'));
  assert.equal(s.modules["worker.js"].type, "application/javascript+module");
  assert.equal(s.modules["0001_x.sql"].type, "text/plain");
  const b = Object.fromEntries(s.meta.bindings.map(x => [x.name, x]));
  assert.equal(b.DB.id, fake.st.dbs[0].uuid);
  assert.equal(fake.st.dbs[0].name, "lagos-live-db");
  assert.equal(b.CONTROL.class_name, "TvControl");
  assert.equal(b.ADMIN_PASSWORD.type, "secret_text");
  assert.ok(!b.GEMINI_API_KEY, "an empty key is not sent");
  assert.ok(!Object.keys(b).some(k => k.startsWith("__")), "the Cloudflare token never goes to the app");
  assert.equal(b.ADMIN_EMAIL.text, "editor@example.com");
  assert.equal(b.SITE_URL.text, "https://news.example.com");
  assert.deepEqual(s.meta.migrations, { new_tag: "v1", new_sqlite_classes: ["TvControl"] });
  assert.equal(s.meta.assets.config.run_worker_first[0], "/api/*");
  assert.match(s.meta.assets.config._headers, /X-Frame-Options/);
  // Every file was uploaded with the hash Cloudflare checks, pages filled for this customer.
  const byPath = Object.fromEntries([...fake.st.files.values()].map(f => [f.path, f]));
  for (const p of ["/index.html", "/sw.js", "/site.js", "/site.css", "/manifest.webmanifest", "/brand/logo.png", "/assets/big-1.js"]) assert.ok(byPath[p], `${p} uploaded`);
  const index = dec.decode(byPath["/index.html"].bytes);
  assert.ok(!index.includes("__SITE_"), index);
  assert.match(index, /Lagos Live/);
  const sw = dec.decode(byPath["/sw.js"].bytes);
  assert.match(sw, /const BUILD = "[0-9a-f]{12}"/);
  assert.ok(sw.includes('"/site.css"') && sw.includes('"/"') && !sw.includes("/admin.html"), sw);
  assert.equal(dec.decode(byPath["/brand/logo.png"].bytes), "fake-png-bytes");
  assert.equal(byPath["/index.html"].type, "text/html");
  // Schedules, the workers.dev address, the domain, and the app answered.
  assert.deepEqual(fake.st.schedules["lagos-live"], [{ cron: "* * * * *" }]);
  assert.equal(fake.st.enabled["lagos-live"], true);
  assert.deepEqual(fake.st.domains.map(d => [d.hostname, d.zone_id, d.service]), [["news.example.com", "zone1", "lagos-live"]]);
  assert.equal(r.state.url, "https://news.example.com");
  assert.equal(r.state.workersDev, "https://lagos-live.acme.workers.dev");
  assert.ok(!fake.st.buckets.length, "no bucket while the library is off");
  // The big file went in its own upload: no request carries more than BATCH_BYTES.
  assert.ok(fake.st.calls.filter(c => c.includes("/assets/upload")).length >= 2);
});

test("a second build sends only what changed, and keeps the Durable Object migration", async () => {
  const fake = fakeCloudflare(), x = await io(fake);
  assert.ok((await run("deploy", x)).done);
  const before = fake.st.files.size, uploads = fake.st.calls.filter(c => c.includes("/assets/upload")).length;
  // Same site: nothing to upload.
  const again = await run("deploy", x);
  assert.ok(again.done, again.logs.join("\n"));
  assert.equal(fake.st.calls.filter(c => c.includes("/assets/upload")).length, uploads);
  assert.match(again.logs.join("\n"), /already in the account/);
  assert.equal(fake.st.scripts["lagos-live"].meta.migrations, undefined);
  assert.equal(fake.st.dbs.length, 1, "the database is reused");
  // A new tagline: the pages, the site files and the service worker change; the scripts do not.
  x.config = { ...x.config, tagline: { en: "News from home" } };
  const third = await run("deploy", x);
  assert.ok(third.done);
  const added = [...fake.st.files.values()].slice(before).map(f => f.path).sort();
  assert.ok(added.includes("/index.html") && added.includes("/sw.js") && added.includes("/site.js"), added.join(","));
  assert.ok(!added.includes("/assets/app-1.js") && !added.includes("/assets/big-1.js"));
  assert.notEqual(third.state.buildId, again.state.buildId);
});

test("the video library gets its own bucket", async () => {
  const fake = fakeCloudflare(), x = await io(fake);
  x.config = { ...x.config, features: { ...x.config.features, library: true } };
  const r = await run("deploy", x);
  assert.ok(r.done, r.logs.join("\n"));
  assert.deepEqual(fake.st.buckets, ["lagos-live-clips"]);
  assert.equal(fake.st.scripts["lagos-live"].meta.bindings.find(b => b.name === "CLIPS").bucket_name, "lagos-live-clips");
});

test("without a domain the app lives at its workers.dev address", async () => {
  const fake = fakeCloudflare(), x = await io(fake);
  x.settings = { ...x.settings, domain: "" };
  const r = await run("deploy", x);
  assert.ok(r.done);
  assert.equal(r.state.url, "https://lagos-live.acme.workers.dev");
  assert.equal(fake.st.scripts["lagos-live"].meta.bindings.find(b => b.name === "SITE_URL").text, "");
  assert.ok(!fake.st.calls.some(c => c.includes("/zones")));
});

test("problems stop the build with a plain reason; passing troubles are tried again", async () => {
  // A domain not in the account.
  let fake = fakeCloudflare({ zones: [] }), r = await run("deploy", await io(fake));
  assert.ok(r.failed);
  assert.match(r.logs.at(-1), /news\.example\.com, example\.com is a zone|Add the domain to Cloudflare/);
  // No workers.dev address chosen yet.
  fake = fakeCloudflare({ subdomain: "" }); r = await run("deploy", await io(fake));
  assert.ok(r.failed);
  assert.match(r.logs.at(-1), /workers\.dev address/);
  // Cloudflare busy once: the step is tried again and the build finishes.
  fake = fakeCloudflare({ failOnce: { [`POST /accounts/${ACCOUNT}/d1/database`]: [503, "Service unavailable"] } });
  r = await run("deploy", await io(fake));
  assert.ok(r.done, r.logs.join("\n"));
  assert.ok(r.logs.some(l => /Trying again/.test(l)));
  // A refused permission is not tried again.
  fake = fakeCloudflare({ failOnce: { [`GET /accounts/${ACCOUNT}/d1/database`]: [403, "Authentication error"] } });
  r = await run("deploy", await io(fake));
  assert.ok(r.failed);
  assert.match(r.logs.at(-1), /Authentication error/);
});

test("suspending closes the app but keeps it and its data", async () => {
  const fake = fakeCloudflare(), x = await io(fake);
  assert.ok((await run("deploy", x)).done);
  const r = await run("suspend", x);
  assert.ok(r.done, r.logs.join("\n"));
  assert.deepEqual(fake.st.schedules["lagos-live"], []);
  assert.equal(fake.st.enabled["lagos-live"], false);
  assert.equal(fake.st.domains.length, 0);
  assert.ok(fake.st.scripts["lagos-live"] && fake.st.dbs.length === 1);
  assert.deepEqual(STEPS.suspend.length, r.state.step);
  // Resuming is a build of the same version: everything opens again.
  const back = await run("deploy", x);
  assert.ok(back.done);
  assert.equal(fake.st.enabled["lagos-live"], true);
  assert.equal(fake.st.domains.length, 1);
});

test("the Worker's variables come from the release and the settings", () => {
  const v = workerVars({ vars: { ADMIN_EMAIL: "admin@example.com", SITE_URL: "", ARCHIVE_DAYS: "90" } }, { adminEmail: "a@b.co", domain: "tv.example.org", youtubeChannel: "UC0123456789012345678901" });
  assert.deepEqual(v, { ADMIN_EMAIL: "a@b.co", SITE_URL: "https://tv.example.org", ARCHIVE_DAYS: "90", WIX_SITE: "", YOUTUBE_CHANNEL: "UC0123456789012345678901" });
});

test("the release reads the core's wrangler.toml", () => {
  const w = wranglerSettings(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8"));
  assert.match(w.compatibility_date, /^\d{4}-\d\d-\d\d$/);
  assert.deepEqual(w.compatibility_flags, ["nodejs_compat"]);
  assert.equal(w.not_found_handling, "single-page-application");
  assert.ok(w.run_worker_first.includes("/api/*") && w.run_worker_first.includes("/tv.html") && w.run_worker_first.length > 50);
  assert.deepEqual(w.crons, ["* * * * *"]);
  assert.deepEqual(w.durable_objects, [{ name: "CONTROL", class_name: "TvControl" }]);
  assert.deepEqual(w.do_migration, { tag: "v1", new_sqlite_classes: ["TvControl"] });
  assert.ok("ADMIN_EMAIL" in w.vars && "GEMINI_MODELS" in w.vars);
  assert.ok(!Object.keys(w.vars).some(k => /PASSWORD|_KEY|TOKEN|SECRET/.test(k)), "no secrets in the release's variables");
});

test("the service worker and its precache list", () => {
  const files = precacheList(["/index.html", "/sw.js", "/_headers", "/admin.html", "/tv.html", "/assets/admin-1.js", "/assets/index-1.js", "/site.css"]);
  assert.deepEqual(files, ["/", "/assets/index-1.js", "/site.css"]);
  const sw = fillServiceWorker('const BUILD = "__BUILD_ID__";\nconst PRECACHE = __PRECACHE__;', files, "abc123def456");
  assert.equal(sw, 'const BUILD = "abc123def456";\nconst PRECACHE = ["/","/assets/index-1.js","/site.css"];');
  assert.throws(() => fillServiceWorker("nothing here", files, "x"));
});

test("base64 both ways", () => {
  const bytes = new Uint8Array(70000).map((_, i) => i * 7 % 256);
  assert.deepEqual(fromBase64(toBase64(bytes)), bytes);
  assert.equal(toBase64(enc.encode("hello")), "aGVsbG8=");
});
