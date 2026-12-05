// Builds a customer's app in the customer's own Cloudflare account, one small step at a time.
//
// A job is { kind, state }. advance(job, io) runs the job's next step and returns what happened;
// the console stores the state between steps (manage.js), so no single request does much work:
// the free plan's per-request limits hold, and a step that fails can be tried again.
//
// Deploy:  prepare → database → bucket → session → upload (once per batch) → script → schedules
//          → subdomain → domain → smoke
// Suspend: unschedule → unroute → undomain (the app and its data stay in the account)
//
// io gives the step what it needs and nothing else:
//   cf(method, path, opts)      the Cloudflare API with the customer's token (lib/cf.js)
//   fetch                       for the upload session's token and the smoke test
//   blob(sha256)                a release file (ArrayBuffer) from the RELEASES bucket
//   release                     the release's manifest (scripts/release.mjs)
//   config                      the customer's site configuration (the chosen version)
//   settings, accountId, secrets, uploads [{ slot, type, data (base64), sha256 }]

import { cf as cfCall, cfError, API } from "./cf.js";
import { renderSiteFiles, htmlTokens, fillTokens } from "../../src/site/render.js";
import { fillWorkerSite } from "../../src/site/fill.js";
import { featureOn } from "../../src/site/config.js";
import { precacheList, fillServiceWorker, assetHash, typeOf } from "../../src/site/release.js";

export const STEPS = {
  deploy: ["prepare", "database", "bucket", "session", "upload", "script", "schedules", "subdomain", "domain", "smoke"],
  suspend: ["unschedule", "unroute", "undomain"]
};
export const STEP_LABELS = {
  prepare: "Prepare the customer's files", database: "The app's database", bucket: "Storage for the video library",
  session: "Compare files with the account", upload: "Upload files", script: "Upload the Worker", schedules: "Schedules",
  subdomain: "The workers.dev address", domain: "The app's own domain", smoke: "Check the app answers",
  unschedule: "Stop the schedules", unroute: "Close the workers.dev address", undomain: "Take the app off its domain"
};
const UPLOAD_EXT = { "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg", "image/svg+xml": "svg" };
// One upload request carries at most this much (before base64), so a step stays small.
export const BATCH_BYTES = 1_500_000;
const SMOKE_TRIES = 12, SMOKE_GAP_MS = 5000;

export const dbName = s => `${s.workerName}-db`;
export const bucketName = s => `${s.workerName}-clips`;
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const sha256 = async data => hex(await crypto.subtle.digest("SHA-256", typeof data === "string" ? enc.encode(data) : data));

export function toBase64(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (typeof u.toBase64 === "function") return u.toBase64();
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
export const fromBase64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

class StepError extends Error {
  constructor(message, retry = false) { super(message); this.retry = retry; }
}
const check = (r, what) => {
  if (!r.ok) throw new StepError(`${what}: ${cfError(r)}`, r.status === 0 || r.status === 429 || r.status >= 500);
  return r.result;
};

// The customer's Worker variables: the release's defaults, then the deployment settings.
export function workerVars(release, settings) {
  const v = { ...(release.vars || {}) };
  v.ADMIN_EMAIL = settings.adminEmail || v.ADMIN_EMAIL || "";
  v.SITE_URL = settings.domain ? `https://${settings.domain}` : "";
  v.WIX_SITE = settings.wixSite || "";
  if (settings.youtubeChannel) v.YOUTUBE_CHANNEL = settings.youtubeChannel;
  return v;
}

// The bytes of one file of the customer's build.
async function content(entry, io, state, site) {
  if (entry.from === "blob") return io.blob(entry.sha);
  if (entry.from === "html") return enc.encode(fillTokens(dec.decode(await io.blob(entry.sha)), htmlTokens(site)));
  if (entry.from === "sw") return enc.encode(fillServiceWorker(dec.decode(await io.blob(entry.sha)), state.precache, state.buildId));
  if (entry.from === "site") return enc.encode(renderSiteFiles(io.config).files[entry.file]);
  if (entry.from === "upload") {
    const u = (io.uploads || []).find(x => x.slot === entry.slot);
    if (!u) throw new StepError(`The ${entry.slot} picture was removed during the build. Start the build again.`);
    return fromBase64(u.data);
  }
  throw new StepError(`Unknown file source ${entry.from}`);
}

const steps = {
  // Every file of this customer's build, with the hash Cloudflare knows it by. Nothing is uploaded.
  async prepare(state, io) {
    const { site, files: siteFiles } = renderSiteFiles(io.config);
    const files = {};
    for (const a of io.release.assets) {
      files[a.path] = a.fill === "html" ? { from: "html", sha: a.sha256 } : a.fill === "sw" ? { from: "sw", sha: a.sha256 } : { from: "blob", sha: a.sha256, hash: a.hash, size: a.size };
    }
    for (const f of Object.keys(siteFiles)) files["/" + f] = { from: "site", file: f };
    for (const u of io.uploads || []) if (UPLOAD_EXT[u.type]) files[`/brand/${u.slot}.${UPLOAD_EXT[u.type]}`] = { from: "upload", slot: u.slot };
    state.precache = precacheList(Object.keys(files));
    // Everything but the service worker, whose build ID is made from the rest.
    for (const [path, e] of Object.entries(files)) if (!e.hash && e.from !== "sw") {
      const bytes = await content(e, io, state, site);
      e.hash = await assetHash(toBase64(bytes), path); e.size = bytes.byteLength;
    }
    state.buildId = (await sha256(Object.keys(files).sort().filter(p => files[p].from !== "sw").map(p => `${p}:${files[p].hash}`).join("\n"))).slice(0, 12);
    for (const [path, e] of Object.entries(files)) if (e.from === "sw") {
      const bytes = await content(e, io, state, site);
      e.hash = await assetHash(toBase64(bytes), path); e.size = bytes.byteLength;
    }
    state.files = files;
    const list = check(await io.cf("GET", `/accounts/${io.accountId}/workers/scripts`), "Reading the account's Workers");
    const mine = (list || []).find(s => s.id === io.settings.workerName);
    state.existing = !!mine; state.migrationTag = mine?.migration_tag || "";
    return `${Object.keys(files).length} files for build ${state.buildId}; the Worker ${mine ? "exists and will be updated" : "is new"}.`;
  },

  async database(state, io) {
    const name = dbName(io.settings);
    const found = check(await io.cf("GET", `/accounts/${io.accountId}/d1/database?name=${encodeURIComponent(name)}&per_page=100`), "Looking for the database");
    let db = (found || []).find(d => d.name === name);
    if (!db) db = check(await io.cf("POST", `/accounts/${io.accountId}/d1/database`, { body: { name } }), "Creating the database");
    state.dbId = db.uuid;
    return `Database ${name} (${db.uuid}). The app creates its tables on first use.`;
  },

  async bucket(state, io) {
    const site = renderSiteFiles(io.config).site;
    if (!featureOn(site, "library")) { state.bucket = ""; return "Not needed: the video library is off."; }
    const name = bucketName(io.settings);
    const r = await io.cf("GET", `/accounts/${io.accountId}/r2/buckets/${name}`);
    if (!r.ok && r.status !== 404) check(r, "Looking for the bucket");
    if (!r.ok) check(await io.cf("POST", `/accounts/${io.accountId}/r2/buckets`, { body: { name } }), "Creating the bucket");
    state.bucket = name;
    return `Bucket ${name}${r.ok ? "" : " created"}.`;
  },

  // Cloudflare says which files it does not have yet; only those are sent.
  async session(state, io) {
    const manifest = Object.fromEntries(Object.entries(state.files).map(([p, e]) => [p, { hash: e.hash, size: e.size }]));
    const r = check(await io.cf("POST", `/accounts/${io.accountId}/workers/scripts/${io.settings.workerName}/assets-upload-session`, { body: { manifest } }), "Starting the upload");
    const sizeOf = Object.fromEntries(Object.values(state.files).map(e => [e.hash, e.size]));
    // Cloudflare's batches, split further so each request stays small.
    const batches = [];
    for (const b of r.buckets || []) {
      let cur = [], bytes = 0;
      for (const h of b) {
        if (cur.length && bytes + sizeOf[h] > BATCH_BYTES) { batches.push(cur); cur = []; bytes = 0; }
        cur.push(h); bytes += sizeOf[h] || 0;
      }
      if (cur.length) batches.push(cur);
    }
    state.batches = batches; state.jwt = r.jwt; state.completion = batches.length ? "" : r.jwt;
    const n = batches.flat().length;
    return n ? `${n} of ${Object.keys(manifest).length} files to upload, in ${batches.length} part(s).` : "Every file is already in the account.";
  },

  async upload(state, io) {
    if (!state.batches.length) return { log: "Nothing to upload." };
    const batch = state.batches[0], site = renderSiteFiles(io.config).site;
    const byHash = new Map(Object.entries(state.files).map(([p, e]) => [e.hash, [p, e]]));
    const form = new FormData();
    for (const h of batch) {
      const [path, e] = byHash.get(h);
      form.append(h, new File([toBase64(await content(e, io, state, site))], h, { type: typeOf(path) }));
    }
    const r = await cfCall(state.jwt, "POST", `/accounts/${io.accountId}/workers/assets/upload?base64=true`, { form, fetch: io.fetch });
    const res = check(r, "Uploading files");
    if (res?.jwt) state.completion = res.jwt;
    state.batches.shift();
    const left = state.batches.length;
    return { log: `Uploaded ${batch.length} file(s)${left ? `; ${left} part(s) left` : ""}.`, again: left > 0 };
  },

  async script(state, io) {
    if (!state.completion) throw new StepError("Cloudflare did not confirm the upload. Start the build again.");
    const rel = io.release, s = io.settings, site = renderSiteFiles(io.config).site;
    const bindings = [
      { type: "assets", name: "ASSETS" },
      { type: "d1", name: "DB", id: state.dbId },
      { type: "ai", name: "AI" },
      { type: "browser", name: "BROWSER" },
      ...(rel.durable_objects || []).map(d => ({ type: "durable_object_namespace", name: d.name, class_name: d.class_name })),
      ...(state.bucket ? [{ type: "r2_bucket", name: "CLIPS", bucket_name: state.bucket }] : []),
      ...Object.entries(workerVars(rel, s)).map(([name, text]) => ({ type: "plain_text", name, text: String(text) })),
      ...Object.entries(io.secrets || {}).filter(([n, v]) => v && !n.startsWith("__")).map(([name, text]) => ({ type: "secret_text", name, text }))
    ];
    const metadata = {
      main_module: rel.main_module, compatibility_date: rel.compatibility_date, compatibility_flags: rel.compatibility_flags || [], bindings,
      assets: { jwt: state.completion, config: { not_found_handling: rel.not_found_handling, run_worker_first: rel.run_worker_first, ...(rel.headers ? { _headers: rel.headers } : {}) } }
    };
    const m = rel.do_migration;
    if (m && state.migrationTag !== m.tag) metadata.migrations = { ...(state.migrationTag ? { old_tag: state.migrationTag } : {}), new_tag: m.tag, new_sqlite_classes: m.new_sqlite_classes };
    const form = new FormData();
    form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
    for (const mod of rel.modules) {
      let text = await io.blob(mod.sha256);
      if (mod.name === rel.main_module) text = fillWorkerSite(dec.decode(text), site);
      form.append(mod.name, new File([text], mod.name, { type: mod.type === "esm" ? "application/javascript+module" : "text/plain" }));
    }
    const r = check(await io.cf("PUT", `/accounts/${io.accountId}/workers/scripts/${s.workerName}`, { form }), "Uploading the Worker");
    state.etag = r?.etag || "";
    return `Worker ${s.workerName} uploaded with ${bindings.length} bindings (${bindings.filter(b => b.type === "secret_text").length} keys).`;
  },

  async schedules(state, io) {
    const crons = io.release.crons || [];
    check(await io.cf("PUT", `/accounts/${io.accountId}/workers/scripts/${io.settings.workerName}/schedules`, { body: crons.map(cron => ({ cron })) }), "Setting the schedules");
    return crons.length ? `Runs ${crons.join(", ")}.` : "No schedules.";
  },

  async subdomain(state, io) {
    const name = io.settings.workerName;
    check(await io.cf("POST", `/accounts/${io.accountId}/workers/scripts/${name}/subdomain`, { body: { enabled: true, previews_enabled: false } }), "Opening the workers.dev address");
    const sd = check(await io.cf("GET", `/accounts/${io.accountId}/workers/subdomain`), "Reading the workers.dev address");
    if (!sd?.subdomain) throw new StepError("The account has no workers.dev address yet: open Workers & Pages in the Cloudflare dashboard once and choose one, then build again.");
    state.workersDev = `https://${name}.${sd.subdomain}.workers.dev`;
    return state.workersDev;
  },

  async domain(state, io) {
    const host = io.settings.domain;
    if (!host) { state.url = state.workersDev; return "No domain: the app is at its workers.dev address."; }
    const labels = host.split("."), tried = [];
    let zone = null;
    for (let i = 0; i <= labels.length - 2 && !zone; i++) {
      const name = labels.slice(i).join("."); tried.push(name);
      const z = check(await io.cf("GET", `/zones?name=${encodeURIComponent(name)}&account.id=${io.accountId}`), "Looking for the domain's zone");
      zone = (z || []).find(x => x.name === name) || null;
    }
    if (!zone) throw new StepError(`None of ${tried.join(", ")} is a zone in the customer's account. Add the domain to Cloudflare first.`);
    check(await io.cf("PUT", `/accounts/${io.accountId}/workers/domains`, { body: { hostname: host, service: io.settings.workerName, zone_id: zone.id, environment: "production" } }), "Putting the app on its domain");
    state.url = `https://${host}`;
    return `${host} (zone ${zone.name}).`;
  },

  // The app's own health check, through its public address. A new address can take a minute.
  async smoke(state, io) {
    const urls = [...new Set([state.url, state.workersDev].filter(Boolean))];
    state.tries = (state.tries || 0) + 1;
    for (const u of urls) {
      try {
        const r = await io.fetch(`${u}/api/health`, { headers: { accept: "application/json" } });
        const d = await r.json().catch(() => ({}));
        if (r.ok && d.ok) { state.url = state.url || u; return `${u} answers (database ${d.database ? "connected" : "missing"}).`; }
      } catch { /* not yet */ }
    }
    if (state.tries < SMOKE_TRIES) return { log: `Waiting for ${urls[0]} to answer (${state.tries}/${SMOKE_TRIES}).`, again: true, waitMs: SMOKE_GAP_MS, quiet: state.tries > 1 };
    state.warning = `${urls[0]} did not answer within a minute. The health check will keep trying.`;
    return state.warning;
  },

  async unschedule(state, io) {
    const r = await io.cf("PUT", `/accounts/${io.accountId}/workers/scripts/${io.settings.workerName}/schedules`, { body: [] });
    if (!r.ok && r.status !== 404) check(r, "Stopping the schedules");
    return "Schedules stopped.";
  },
  async unroute(state, io) {
    const r = await io.cf("POST", `/accounts/${io.accountId}/workers/scripts/${io.settings.workerName}/subdomain`, { body: { enabled: false, previews_enabled: false } });
    if (!r.ok && r.status !== 404) check(r, "Closing the workers.dev address");
    return "The workers.dev address is closed.";
  },
  async undomain(state, io) {
    const list = check(await io.cf("GET", `/accounts/${io.accountId}/workers/domains?service=${encodeURIComponent(io.settings.workerName)}`), "Reading the app's domains");
    for (const d of list || []) check(await io.cf("DELETE", `/accounts/${io.accountId}/workers/domains/${d.id}`), `Removing ${d.hostname}`);
    return (list || []).length ? `Removed ${(list || []).map(d => d.hostname).join(", ")}. The app and its data are kept.` : "No domain to remove.";
  }
};

// Runs the job's next step. Returns { log, done, failed, waitMs, quiet }; job.state is updated in place.
export async function advance(job, io) {
  const order = STEPS[job.kind === "suspend" ? "suspend" : "deploy"];
  const state = job.state || (job.state = {});
  state.step ??= 0;
  const name = order[state.step];
  if (!name) return { log: "", done: true };
  try {
    const out = await steps[name](state, io);
    const r = typeof out === "string" ? { log: out } : out;
    state.attempts = 0;
    if (!r.again) state.step++;
    return { log: `${STEP_LABELS[name]}: ${r.log}`, done: state.step >= order.length, waitMs: r.waitMs || 0, quiet: !!r.quiet };
  } catch (e) {
    state.attempts = (state.attempts || 0) + 1;
    if (e.retry && state.attempts < 4) return { log: `${STEP_LABELS[name]}: ${e.message} Trying again.`, waitMs: 3000 * state.attempts };
    return { log: `${STEP_LABELS[name]}: ${e.message}`, failed: true };
  }
}
export { API };
