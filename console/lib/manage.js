// Phase 4: building and managing customers' apps from the console.
//
//   Releases   scripts/release.mjs uploads a core release (RELEASE_TOKEN); staff choose one to build.
//   Builds     deploy (the chosen release and site version), rollback (an earlier build's release
//              and site version), resume (the last live build again), suspend (schedules stopped,
//              addresses closed; the app and its data stay in the customer's account).
//              Each runs as small steps (deploy.js): the Build page asks for the next step until
//              the build is done, and the schedule carries on any build left running.
//   Health     every 15 minutes, each live app's /api/health.

import { advance, STEPS, STEP_LABELS } from "./deploy.js";
import { cf } from "./cf.js";
import { same } from "./auth.js";
import { checklist } from "./checklist.js";
import { audit, customerRecord, secretOf } from "../worker.js";

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const err = (message, status = 400) => json({ error: message }, status);
const now = () => new Date().toISOString();
const LOCK_MS = 60_000;
const SHA = /^[0-9a-f]{64}$/, VERSION = /^[\w.-]{3,64}$/;

// ---- Releases --------------------------------------------------------------------------------

async function blobsPresent(env) {
  const have = new Set();
  let cursor;
  do {
    const page = await env.RELEASES.list({ prefix: "blobs/", cursor, limit: 1000 });
    for (const o of page.objects) have.add(o.key.slice(6));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return have;
}
const needed = manifest => [...new Set([...manifest.assets.map(a => a.sha256), ...manifest.modules.map(m => m.sha256)])];

export function manifestProblem(m) {
  if (!m || typeof m !== "object") return "No manifest.";
  if (!VERSION.test(m.version || "")) return "The version must be 3–64 letters, digits, dots, dashes or underscores.";
  if (!Array.isArray(m.assets) || !m.assets.length || !Array.isArray(m.modules) || !m.modules.length) return "The manifest lists no files.";
  if (!m.modules.some(x => x.name === m.main_module)) return "The main module is missing.";
  for (const a of m.assets) if (!a.path?.startsWith("/") || !SHA.test(a.sha256 || "") || !(a.fill || /^[0-9a-f]{32}$/.test(a.hash || ""))) return `Bad file entry ${a.path}.`;
  for (const x of m.modules) if (!/^[\w.-]+$/.test(x.name || "") || !SHA.test(x.sha256 || "")) return `Bad module entry ${x.name}.`;
  if (!/^\d{4}-\d\d-\d\d$/.test(m.compatibility_date || "")) return "No compatibility date.";
  return "";
}

// The release script's endpoints: a bearer token, no staff session.
export async function releaseApi(request, env, url) {
  const p = url.pathname, m = request.method;
  if (!p.startsWith("/api/releases") || !(request.headers.get("authorization") || "").startsWith("Bearer ")) return null;
  const token = request.headers.get("authorization").slice(7);
  if (!env.RELEASE_TOKEN || !same(token, env.RELEASE_TOKEN)) return err("The release token is not right.", 403);

  if (p === "/api/releases" && m === "POST") {
    const { manifest } = await request.json();
    const problem = manifestProblem(manifest);
    if (problem) return err(problem);
    const old = await env.CDB.prepare("SELECT published FROM releases WHERE version=?").bind(manifest.version).first();
    if (old?.published) return err("That release is already published; build a new one.", 409);
    await env.CDB.prepare("INSERT INTO releases (version, notes, manifest, created_at, published) VALUES (?,?,?,?,0) ON CONFLICT(version) DO UPDATE SET manifest=excluded.manifest")
      .bind(manifest.version, "", JSON.stringify(manifest), now()).run();
    const have = await blobsPresent(env);
    return json({ missing: needed(manifest).filter(h => !have.has(h)) });
  }
  const bm = p.match(/^\/api\/releases\/blobs\/([0-9a-f]{64})$/);
  if (bm && m === "PUT") {
    const buf = await request.arrayBuffer();
    if (buf.byteLength > 25e6) return err("Too large.", 413);
    const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map(b => b.toString(16).padStart(2, "0")).join("");
    if (h !== bm[1]) return err("The file does not match its hash.");
    await env.RELEASES.put(`blobs/${h}`, buf);
    return json({ ok: true });
  }
  const pm = p.match(/^\/api\/releases\/([\w.-]+)\/publish$/);
  if (pm && m === "POST") {
    const r = await env.CDB.prepare("SELECT manifest FROM releases WHERE version=?").bind(pm[1]).first();
    if (!r) return err("No such release.", 404);
    const have = await blobsPresent(env), missing = needed(JSON.parse(r.manifest)).filter(h => !have.has(h));
    if (missing.length) return err(`${missing.length} file(s) are not uploaded yet.`, 409);
    await env.CDB.prepare("UPDATE releases SET published=1 WHERE version=?").bind(pm[1]).run();
    await audit(env, null, "", "release.publish", pm[1]);
    return json({ ok: true });
  }
  return err("Not found.", 404);
}

// Staff: the releases list and notes.
export async function releasesForStaff({ env, p, m, staff, body }) {
  if (p === "/api/releases" && m === "GET") {
    const { results } = await env.CDB.prepare("SELECT version, notes, created_at, published, manifest FROM releases ORDER BY created_at DESC LIMIT 50").all();
    const used = Object.fromEntries((await env.CDB.prepare("SELECT release, COUNT(DISTINCT customer_id) AS n FROM deploys WHERE status='done' GROUP BY release").all()).results.map(r => [r.release, r.n]));
    return json({ releases: results.map(r => { const mf = JSON.parse(r.manifest); return { version: r.version, notes: r.notes, created_at: r.created_at, published: !!r.published, commit: mf.commit, files: mf.assets.length, modules: mf.modules.length, size: mf.assets.reduce((s, a) => s + (a.size || 0), 0) + mf.modules.reduce((s, x) => s + (x.size || 0), 0), customers: used[r.version] || 0 }; }) });
  }
  const nm = p.match(/^\/api\/releases\/([\w.-]+)$/);
  if (nm && m === "PUT") {
    const notes = String((await body()).notes || "").slice(0, 2000);
    await env.CDB.prepare("UPDATE releases SET notes=? WHERE version=?").bind(notes, nm[1]).run();
    await audit(env, staff, "", "release.notes", nm[1]);
    return json({ ok: true });
  }
  return null;
}

// ---- Builds ----------------------------------------------------------------------------------

const lastLive = (env, id) => env.CDB.prepare("SELECT id, release, site_version, url FROM deploys WHERE customer_id=? AND status='done' AND kind!='suspend' ORDER BY id DESC LIMIT 1").bind(id).first();
const isDeploy = kind => kind !== "suspend";

// What a step needs (deploy.js io), loaded fresh for each step.
async function ioFor(env, row, f) {
  const rec = await customerRecord(env, row.customer_id);
  const token = await secretOf(env, row.customer_id, "__cloudflare");
  if (!token || !rec.connection?.account_id) throw new Error("The customer's Cloudflare account is not connected.");
  const io = { cf: (method, path, opts = {}) => cf(token, method, path, { fetch: f, ...opts }), fetch: f, accountId: rec.connection.account_id, settings: rec.customer.settings };
  if (!isDeploy(row.kind)) return io;
  const rel = await env.CDB.prepare("SELECT manifest FROM releases WHERE version=? AND published=1").bind(row.release).first();
  if (!rel) throw new Error(`Release ${row.release} is not available.`);
  const v = await env.CDB.prepare("SELECT config FROM site_versions WHERE customer_id=? AND id=?").bind(row.customer_id, row.site_version).first();
  if (!v) throw new Error(`Site version ${row.site_version} is gone.`);
  const secrets = {};
  for (const name of Object.keys(rec.secrets)) if (!name.startsWith("__")) secrets[name] = await secretOf(env, row.customer_id, name);
  return {
    ...io, release: JSON.parse(rel.manifest), config: JSON.parse(v.config), secrets,
    uploads: (await env.CDB.prepare("SELECT slot, type, data, sha256 FROM uploads WHERE customer_id=?").bind(row.customer_id).all()).results,
    blob: async sha => { const o = await env.RELEASES.get(`blobs/${sha}`); if (!o) throw new Error(`Release file ${sha.slice(0, 12)} is missing.`); return o.arrayBuffer(); }
  };
}

// One step of a running build, under a lock. Returns the build's row afterwards.
export async function stepDeploy(env, id, staff = null, f = globalThis.fetch.bind(globalThis)) {
  const t = Date.now();
  const got = await env.CDB.prepare("UPDATE deploys SET lock_until=? WHERE id=? AND status='running' AND lock_until<? AND next_at<=?").bind(t + LOCK_MS, id, t, t).run();
  if (!got.meta?.changes) return env.CDB.prepare("SELECT * FROM deploys WHERE id=?").bind(id).first();
  const row = await env.CDB.prepare("SELECT * FROM deploys WHERE id=?").bind(id).first();
  const job = { kind: isDeploy(row.kind) ? "deploy" : "suspend", state: JSON.parse(row.state || "{}") };
  let r;
  try { r = await advance(job, await ioFor(env, row, f)); }
  catch (e) { r = { log: e.message, failed: true }; }
  const line = r.log && !r.quiet ? `${now().slice(11, 19)}  ${r.log}\n` : "";
  const status = r.failed ? "failed" : r.done ? "done" : "running";
  const url = job.state.url || row.url || "";
  await env.CDB.prepare("UPDATE deploys SET state=?, log=log||?, status=?, url=?, lock_until=0, next_at=?, finished_at=? WHERE id=?")
    .bind(JSON.stringify(job.state), line, status, url, Date.now() + (r.waitMs || 0), status === "running" ? null : now(), id).run();
  if (status !== "running") {
    await audit(env, staff, row.customer_id, `${row.kind}.${status}`, `#${id} ${row.release || ""} ${status === "failed" ? r.log : url}`.trim());
    if (status === "done") {
      await env.CDB.prepare("UPDATE customers SET status=?, updated_at=? WHERE id=?").bind(row.kind === "suspend" ? "suspended" : "live", now(), row.customer_id).run();
      if (row.kind === "suspend") await env.CDB.prepare("DELETE FROM health WHERE customer_id=?").bind(row.customer_id).run();
    }
  }
  return env.CDB.prepare("SELECT * FROM deploys WHERE id=?").bind(id).first();
}

const view = (row, names = {}) => {
  const st = JSON.parse(row.state || "{}"), order = STEPS[isDeploy(row.kind) ? "deploy" : "suspend"];
  return { id: row.id, kind: row.kind, status: row.status, release: row.release, siteVersion: row.site_version, url: row.url, log: row.log, by: names[row.staff_id] || "", startedAt: row.started_at, finishedAt: row.finished_at,
    step: Math.min(st.step || 0, order.length), steps: order.map(s => STEP_LABELS[s]), warning: st.warning || "", waitMs: row.status === "running" ? Math.max(0, (row.next_at || 0) - Date.now()) : 0 };
};
const missingRows = rec => checklist({ config: rec.config, settings: rec.customer.settings, connection: rec.connection, secrets: rec.secrets }).rows.filter(r => !r.done && r.key !== "logo").map(r => r.label);

export async function handleDeploys({ env, id, sub, m, rec, staff, body }) {
  if (sub === "/deploys" && m === "GET") {
    const rows = (await env.CDB.prepare("SELECT * FROM deploys WHERE customer_id=? ORDER BY id DESC LIMIT 30").bind(id).all()).results;
    const names = Object.fromEntries((await env.CDB.prepare("SELECT id, name FROM staff").all()).results.map(s => [s.id, s.name]));
    const releases = (await env.CDB.prepare("SELECT version, notes, created_at FROM releases WHERE published=1 ORDER BY created_at DESC LIMIT 20").all()).results;
    const health = await env.CDB.prepare("SELECT * FROM health WHERE customer_id=?").bind(id).first();
    const versions = (await env.CDB.prepare("SELECT id, note, created_at FROM site_versions WHERE customer_id=? ORDER BY id DESC LIMIT 30").bind(id).all()).results;
    return json({ deploys: rows.map(r => view(r, names)), live: await lastLive(env, id), status: rec.customer.status, connected: !!rec.connection?.checks_ok, releases, versions, siteVersion: rec.siteVersion, health, missing: missingRows(rec) });
  }

  if (sub === "/deploys" && m === "POST") {
    const b = await body(), kind = String(b.kind || "");
    if (!["deploy", "rollback", "resume", "suspend"].includes(kind)) return err("Unknown kind of build.");
    if (!rec.connection?.checks_ok) return err("Connect the customer's Cloudflare account first (the Connect page).");
    const running = await env.CDB.prepare("SELECT id FROM deploys WHERE customer_id=? AND status='running'").bind(id).first();
    if (running) return err(`Build #${running.id} is still running.`, 409);
    let release = "", siteVersion = null;
    if (kind === "deploy") {
      const missing = missingRows(rec);
      if (missing.length) return err(`Not ready: ${missing.join(", ")}.`);
      release = String(b.release || "") || (await env.CDB.prepare("SELECT version FROM releases WHERE published=1 ORDER BY created_at DESC LIMIT 1").first())?.version || "";
      siteVersion = Number(b.siteVersion) || rec.siteVersion;
    } else if (kind === "rollback") {
      const to = await env.CDB.prepare("SELECT release, site_version FROM deploys WHERE id=? AND customer_id=? AND status='done' AND kind!='suspend'").bind(Number(b.to), id).first();
      if (!to) return err("Choose an earlier build that finished.");
      ({ release, site_version: siteVersion } = to);
    } else if (kind === "resume") {
      const l = await lastLive(env, id);
      if (!l) return err("There is no earlier build to resume.");
      ({ release, site_version: siteVersion } = l);
    } else if (kind === "suspend" && rec.customer.status !== "live") return err("Only a live app can be suspended.");
    if (isDeploy(kind)) {
      if (!release || !(await env.CDB.prepare("SELECT 1 FROM releases WHERE version=? AND published=1").bind(release).first())) return err("No published release to build from. Upload one with scripts/release.mjs.");
      if (!(await env.CDB.prepare("SELECT 1 FROM site_versions WHERE customer_id=? AND id=?").bind(id, siteVersion).first())) return err("No such site version.");
    }
    const r = await env.CDB.prepare("INSERT INTO deploys (customer_id, release, site_version, kind, status, log, url, staff_id, started_at, state) VALUES (?,?,?,?,'running','','',?,?,'{}')")
      .bind(id, release, siteVersion, kind, staff.id, now()).run();
    const did = r.meta?.last_row_id;
    await audit(env, staff, id, `${kind}.start`, `#${did} ${release} ${siteVersion ? `site v${siteVersion}` : ""}`.trim());
    await audit(env, staff, id, "token.use", `Build #${did}`);
    return json({ ok: true, id: did });
  }

  const dm = sub.match(/^\/deploys\/(\d+)(\/step|\/stop)?$/);
  if (!dm) return null;
  const row = await env.CDB.prepare("SELECT * FROM deploys WHERE id=? AND customer_id=?").bind(Number(dm[1]), id).first();
  if (!row) return err("No such build.", 404);
  if (!dm[2] && m === "GET") return json({ deploy: view(row) });
  if (dm[2] === "/step" && m === "POST") return json({ deploy: view(await stepDeploy(env, row.id, staff)) });
  if (dm[2] === "/stop" && m === "POST") {
    if (row.status !== "running") return err("That build is not running.");
    await env.CDB.prepare("UPDATE deploys SET status='failed', log=log||?, finished_at=? WHERE id=?").bind(`${now().slice(11, 19)}  Stopped by ${staff.name}.\n`, now(), row.id).run();
    await audit(env, staff, id, `${row.kind}.stop`, `#${row.id}`);
    return json({ ok: true });
  }
  return null;
}

// ---- The schedule ----------------------------------------------------------------------------

// Carries on builds left running (a closed page), then checks live apps' health. Each run stays
// within the free plan's 50 outside requests.
export async function healthStep(env, { fetch: f = globalThis.fetch.bind(globalThis), budget = 40 } = {}) {
  let left = budget;
  const running = (await env.CDB.prepare("SELECT id FROM deploys WHERE status='running' AND next_at<=? ORDER BY id LIMIT 5").bind(Date.now()).all()).results;
  for (const r of running) { if (left < 8) break; await stepDeploy(env, r.id, null, f); left -= 8; }

  const apps = (await env.CDB.prepare(`SELECT c.id, (SELECT url FROM deploys d WHERE d.customer_id=c.id AND d.status='done' AND d.kind!='suspend' ORDER BY d.id DESC LIMIT 1) AS url
    FROM customers c LEFT JOIN health h ON h.customer_id=c.id WHERE c.status='live' ORDER BY h.checked_at IS NOT NULL, h.checked_at LIMIT ?`).bind(Math.max(0, left)).all()).results;
  for (const a of apps) {
    if (!a.url) continue;
    const t = Date.now();
    let ok = 0, status = 0, detail = "";
    try {
      const r = await f(`${a.url}/api/health`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      status = r.status;
      const d = await r.json().catch(() => ({}));
      ok = r.ok && d.ok ? 1 : 0;
      detail = ok ? (d.database ? "" : "No database binding.") : `HTTP ${r.status}`;
    } catch (e) { detail = e.name === "TimeoutError" ? "No answer in 8 seconds." : e.message; }
    await env.CDB.prepare("INSERT INTO health (customer_id, checked_at, ok, status, ms, detail) VALUES (?,?,?,?,?,?) ON CONFLICT(customer_id) DO UPDATE SET checked_at=excluded.checked_at, ok=excluded.ok, status=excluded.status, ms=excluded.ms, detail=excluded.detail")
      .bind(a.id, now(), ok, status, Date.now() - t, detail.slice(0, 300)).run();
  }
}
