// The Calibrex OnAir console: Calibrex's control room for its customers' apps.
//
// Runs in Calibrex's own Cloudflare account (console/wrangler.toml), never a customer's. Staff
// sign in, set up each customer's site (the wizard), keep the checklist of what the customer must
// provide, connect the customer's Cloudflare account with a token (stored encrypted, checked on
// the Connect page), then build and manage the app in that account (lib/manage.js, lib/deploy.js).
//
// Secrets: VAULT_KEY (32 random bytes, base64: encrypts tokens and keys), SETUP_TOKEN (lets the
// first staff account be created; remove it afterwards), RELEASE_TOKEN (lets scripts/release.mjs
// upload core releases).

import m0001 from "./migrations/0001_init.sql";
import m0002 from "./migrations/0002_deploys.sql";
import { DEFAULT_SITE, mergeSite, validateSite, FEATURES, LAYOUTS, THEMES, PALETTES, FONT_CHOICES, LANGUAGES, STYLES, GENRE_NAMES } from "../src/site/config.js";
import { paletteWarnings, siteCss } from "../src/site/render.js";
import { hashPassword, checkPassword, passwordProblem, randomId, startSession, currentStaff, endSession, sessionCookie, same } from "./lib/auth.js";
import { seal, open, hintOf } from "./lib/vault.js";
import { connectionChecks, checksPass, tokenPermissions } from "./lib/cf.js";
import { checklist, KEYS, SETTINGS, settingsErrors, keysFor } from "./lib/checklist.js";
import { handleDeploys, healthStep, releaseApi, releasesForStaff } from "./lib/manage.js";
import { startingSite } from "./lib/sites.js";
import { handleLead } from "./lib/lead.js";

const MIGRATIONS = [["0001_init.sql", m0001], ["0002_deploys.sql", m0002]];
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
const err = (message, status = 400, extra = {}) => json({ error: message, ...extra }, status);
const now = () => new Date().toISOString();

let ready = null;
async function migrate(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
  const done = new Set((await db.prepare("SELECT name FROM d1_migrations").all()).results.map(r => r.name));
  for (const [name, sql] of MIGRATIONS) if (!done.has(name))
    await db.batch([...sql.replace(/--[^\n]*/g, "").split(";").map(x => x.trim()).filter(Boolean).map(q => db.prepare(q)), db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(name)]);
}
const schema = env => (ready ??= migrate(env.CDB).catch(e => { ready = null; throw e; }));

export const audit = (env, staff, customerId, action, detail = "") =>
  env.CDB.prepare("INSERT INTO audit (at, staff_id, customer_id, action, detail) VALUES (?,?,?,?,?)").bind(now(), staff?.id || "", customerId || "", action, typeof detail === "string" ? detail : JSON.stringify(detail)).run();

const slug = s => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "news";

async function body(request) {
  if (!(request.headers.get("content-type") || "").includes("application/json")) throw Object.assign(new Error("Send JSON."), { status: 415 });
  const text = await request.text();
  if (text.length > 4e6) throw Object.assign(new Error("Too large."), { status: 413 });
  try { return JSON.parse(text || "{}"); } catch { throw Object.assign(new Error("That is not valid JSON."), { status: 400 }); }
}

// The current site configuration and the rest of a customer's record.
export async function customerRecord(env, id) {
  const c = await env.CDB.prepare("SELECT * FROM customers WHERE id=?").bind(id).first();
  if (!c) return null;
  const v = await env.CDB.prepare("SELECT id, config, created_at FROM site_versions WHERE customer_id=? ORDER BY id DESC LIMIT 1").bind(id).first();
  const conn = await env.CDB.prepare("SELECT * FROM connections WHERE customer_id=?").bind(id).first();
  const secrets = Object.fromEntries((await env.CDB.prepare("SELECT name, hint FROM secrets WHERE customer_id=?").bind(id).all()).results.map(r => [r.name, r.hint || "set"]));
  return { customer: { ...c, settings: JSON.parse(c.settings || "{}") }, config: v ? JSON.parse(v.config) : null, siteVersion: v?.id || null, connection: conn ? { ...conn, checks: JSON.parse(conn.checks || "[]"), checks_ok: !!conn.checks_ok } : null, secrets };
}
export async function secretOf(env, customerId, name) {
  const r = await env.CDB.prepare("SELECT enc, iv FROM secrets WHERE customer_id=? AND name=?").bind(customerId, name).first();
  return r ? open(env.VAULT_KEY, r, `${customerId}:${name}`) : "";
}
async function putSecret(env, customerId, name, value) {
  const s = await seal(env.VAULT_KEY, value, `${customerId}:${name}`);
  await env.CDB.prepare("INSERT INTO secrets (customer_id, name, enc, iv, hint, updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(customer_id, name) DO UPDATE SET enc=excluded.enc, iv=excluded.iv, hint=excluded.hint, updated_at=excluded.updated_at")
    .bind(customerId, name, s.enc, s.iv, name === "__cloudflare" ? hintOf(value) : hintOf(value), now()).run();
}

const UPLOAD_SLOTS = { logo: "The full logo (wide)", icon: "The square app icon", badge: "The upright badge for the TV bug and cards", promo: "A wide picture for TV promo cards" };
const UPLOAD_TYPES = { "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg", "image/svg+xml": "svg" };

async function api(request, env, url, staff, ctx) {
  const p = url.pathname, m = request.method;

  if (p === "/api/me" && m === "GET") return json({ staff });
  if (p === "/api/logout" && m === "POST") { await endSession(request, env.CDB); return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0) }); }

  // What the wizard offers: every choice comes from the core, so the console never drifts from it.
  if (p === "/api/options" && m === "GET") return json({
    features: FEATURES, layouts: LAYOUTS, genreNames: GENRE_NAMES, themes: THEMES, palettes: PALETTES, fonts: FONT_CHOICES, languages: LANGUAGES, styles: STYLES, defaultSite: DEFAULT_SITE,
    keys: Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [k, { label: v.label, who: v.who, how: v.how }])), settings: SETTINGS, uploads: UPLOAD_SLOTS
  });
  // A site's CSS variables and palette warnings, for the live preview.
  if (p === "/api/preview" && m === "POST") {
    const site = mergeSite(DEFAULT_SITE, (await body(request)).config || {}), errors = validateSite(site);
    return json({ errors, warnings: errors.length ? [] : paletteWarnings(site.palette), css: errors.length ? "" : siteCss(site) });
  }

  if (p === "/api/staff") {
    if (staff.role !== "owner") return err("Only an owner can manage staff.", 403);
    if (m === "GET") return json({ staff: (await env.CDB.prepare("SELECT id, email, name, role, created_at, last_login FROM staff ORDER BY created_at").all()).results });
    if (m === "POST") {
      const b = await body(request), email = String(b.email || "").trim().toLowerCase(), problem = passwordProblem(b.password);
      if (!/^[^@\s]+@[^@\s]+$/.test(email) || !String(b.name || "").trim()) return err("A name and an e-mail address are needed.");
      if (problem) return err(problem);
      const { hash, salt } = await hashPassword(b.password), id = randomId(8);
      try { await env.CDB.prepare("INSERT INTO staff (id, email, name, pw_hash, pw_salt, role, created_at) VALUES (?,?,?,?,?,?,?)").bind(id, email, String(b.name).trim().slice(0, 80), hash, salt, b.role === "owner" ? "owner" : "operator", now()).run(); }
      catch { return err("That e-mail address already has an account."); }
      await audit(env, staff, "", "staff.add", email);
      return json({ ok: true, id });
    }
  }

  if (p === "/api/customers" && m === "GET") {
    const { results } = await env.CDB.prepare(`SELECT c.id, c.name, c.status, c.settings, c.updated_at, x.checks_ok, x.subdomain,
      (SELECT status || '|' || kind || '|' || started_at || '|' || url FROM deploys d WHERE d.customer_id=c.id ORDER BY d.id DESC LIMIT 1) AS last,
      h.ok AS healthy, h.checked_at AS health_at FROM customers c LEFT JOIN connections x ON x.customer_id=c.id LEFT JOIN health h ON h.customer_id=c.id ORDER BY c.name`).all();
    return json({ customers: results.map(r => { const [st, kind, at, u] = (r.last || "").split("|"); return { id: r.id, name: r.name, status: r.status, settings: JSON.parse(r.settings || "{}"), connected: !!r.checks_ok, subdomain: r.subdomain || "", lastDeploy: r.last ? { status: st, kind, at, url: u } : null, healthy: r.healthy == null ? null : !!r.healthy, healthAt: r.health_at, updatedAt: r.updated_at }; }) });
  }
  if (p === "/api/customers" && m === "POST") {
    const b = await body(request), name = String(b.name || "").trim().slice(0, 80);
    if (!name || /[<>"`{}]/.test(name)) return err("Give the customer's name (no < > \" ` { }).");
    let id = slug(name);
    if (await env.CDB.prepare("SELECT 1 FROM customers WHERE id=?").bind(id).first()) id = `${id}-${randomId(2)}`;
    const config = startingSite(name, b.style, id), settings = { workerName: id, adminEmail: String(b.contactEmail || "").trim(), domain: "" };
    await env.CDB.batch([
      env.CDB.prepare("INSERT INTO customers (id, name, contact_name, contact_email, settings, created_at, updated_at) VALUES (?,?,?,?,?,?,?)").bind(id, name, String(b.contactName || "").slice(0, 80), String(b.contactEmail || "").slice(0, 120), JSON.stringify(settings), now(), now()),
      env.CDB.prepare("INSERT INTO site_versions (customer_id, config, note, created_by, created_at) VALUES (?,?,?,?,?)").bind(id, JSON.stringify(config), `Started from the ${STYLES[b.style] ? b.style : "tv"} style`, staff.id, now())
    ]);
    await audit(env, staff, id, "customer.add", name);
    return json({ ok: true, id });
  }

  const rel = await releasesForStaff({ env, p, m, staff, body: () => body(request) });
  if (rel) return rel;

  const cm = p.match(/^\/api\/customers\/([a-z0-9-]+)(\/.*)?$/);
  if (!cm) return err("Not found.", 404);
  const id = cm[1], sub = cm[2] || "";
  const rec = await customerRecord(env, id);
  if (!rec) return err("No such customer.", 404);

  if (!sub && m === "GET") {
    const versions = (await env.CDB.prepare("SELECT id, note, created_by, created_at FROM site_versions WHERE customer_id=? ORDER BY id DESC LIMIT 30").bind(id).all()).results;
    const uploads = (await env.CDB.prepare("SELECT slot, type, sha256, width, height, updated_at FROM uploads WHERE customer_id=?").bind(id).all()).results;
    const conn = rec.connection;
    return json({ ...rec, versions, uploads, permissions: tokenPermissions(mergeSite(DEFAULT_SITE, rec.config || {}), rec.customer.settings.domain),
      checklist: checklist({ config: rec.config, settings: rec.customer.settings, connection: conn, secrets: rec.secrets }), keysNeeded: keysFor(mergeSite(DEFAULT_SITE, rec.config || {})),
      hasToken: !!rec.secrets.__cloudflare });
  }
  if (!sub && m === "PUT") {
    const b = await body(request), s = { ...rec.customer.settings, ...(b.settings || {}) };
    for (const k of Object.keys(s)) if (!(k in SETTINGS)) delete s[k];
    for (const k of Object.keys(s)) s[k] = String(s[k] ?? "").trim();
    const e = b.settings ? settingsErrors(s).filter(x => Object.keys(b.settings).some(k => x.startsWith(k))) : [];
    if (e.length) return err(e.join("; "), 400, { errors: e });
    await env.CDB.prepare("UPDATE customers SET name=?, contact_name=?, contact_email=?, notes=?, settings=?, updated_at=? WHERE id=?")
      .bind(String(b.name ?? rec.customer.name).slice(0, 80), String(b.contactName ?? rec.customer.contact_name).slice(0, 80), String(b.contactEmail ?? rec.customer.contact_email).slice(0, 120), String(b.notes ?? rec.customer.notes).slice(0, 4000), JSON.stringify(s), now(), id).run();
    await audit(env, staff, id, "customer.update", Object.keys(b).join(","));
    return json({ ok: true });
  }

  // Save the site configuration as a new version (the newest is the current one).
  if (sub === "/site" && m === "PUT") {
    const b = await body(request), site = mergeSite(DEFAULT_SITE, b.config || {});
    site.id = id;
    const errors = validateSite(site);
    if (errors.length) return err("The site configuration has problems.", 400, { errors });
    const r = await env.CDB.prepare("INSERT INTO site_versions (customer_id, config, note, created_by, created_at) VALUES (?,?,?,?,?)").bind(id, JSON.stringify(site), String(b.note || "").slice(0, 200), staff.id, now()).run();
    await env.CDB.prepare("UPDATE customers SET updated_at=? WHERE id=?").bind(now(), id).run();
    await audit(env, staff, id, "site.save", String(b.note || ""));
    return json({ ok: true, version: r.meta?.last_row_id, warnings: paletteWarnings(site.palette) });
  }
  const vm = sub.match(/^\/site\/(\d+)$/);
  if (vm && m === "GET") {
    const v = await env.CDB.prepare("SELECT id, config, note, created_at FROM site_versions WHERE customer_id=? AND id=?").bind(id, Number(vm[1])).first();
    return v ? json({ version: { ...v, config: JSON.parse(v.config) } }) : err("No such version.", 404);
  }

  // The customer's pictures. The site configuration points at them under /brand/.
  const um = sub.match(/^\/uploads\/(logo|icon|badge|promo)$/);
  if (um && m === "PUT") {
    const b = await body(request), ext = UPLOAD_TYPES[b.type], data = String(b.data || "");
    if (!ext) return err("Upload a PNG, WebP, JPEG or SVG.");
    if (!/^[A-Za-z0-9+/=]+$/.test(data) || data.length > 1.4e6) return err("The picture must be under 1 MB.");
    if (ext === "svg" && /<script|on\w+\s*=|javascript:|<foreignObject/i.test(atob(data))) return err("That SVG has scripts in it: export it again as a plain picture.");
    const w = Math.round(Number(b.width) || 0), h = Math.round(Number(b.height) || 0);
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(atob(data), c => c.charCodeAt(0))))].map(x => x.toString(16).padStart(2, "0")).join("");
    await env.CDB.prepare("INSERT INTO uploads (customer_id, slot, type, data, sha256, width, height, updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(customer_id, slot) DO UPDATE SET type=excluded.type, data=excluded.data, sha256=excluded.sha256, width=excluded.width, height=excluded.height, updated_at=excluded.updated_at")
      .bind(id, um[1], b.type, data, hash, w || null, h || null, now()).run();
    // Point the site at it (a new version), with a fingerprint so browsers fetch the new one.
    const config = { ...(rec.config || startingSite(rec.customer.name, "tv", id)) };
    config[um[1]] = { src: `/brand/${um[1]}.${ext}?v=${hash.slice(0, 8)}`, ...(w && h ? { width: w, height: h } : {}), ...(um[1] === "logo" ? { alt: config.name?.en || rec.customer.name } : {}) };
    await env.CDB.prepare("INSERT INTO site_versions (customer_id, config, note, created_by, created_at) VALUES (?,?,?,?,?)").bind(id, JSON.stringify(config), `New ${um[1]}`, staff.id, now()).run();
    await audit(env, staff, id, "upload", um[1]);
    return json({ ok: true, src: config[um[1]].src });
  }
  if (um && m === "DELETE") {
    await env.CDB.prepare("DELETE FROM uploads WHERE customer_id=? AND slot=?").bind(id, um[1]).run();
    const config = { ...(rec.config || {}) }; config[um[1]] = null;
    await env.CDB.prepare("INSERT INTO site_versions (customer_id, config, note, created_by, created_at) VALUES (?,?,?,?,?)").bind(id, JSON.stringify(config), `Removed the ${um[1]}`, staff.id, now()).run();
    await audit(env, staff, id, "upload.remove", um[1]);
    return json({ ok: true });
  }
  if (um && m === "GET") {
    const u = await env.CDB.prepare("SELECT type, data FROM uploads WHERE customer_id=? AND slot=?").bind(id, um[1]).first();
    if (!u) return err("None.", 404);
    return new Response(Uint8Array.from(atob(u.data), c => c.charCodeAt(0)), { headers: { "content-type": u.type, "cache-control": "private, max-age=60", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'", "x-content-type-options": "nosniff" } });
  }

  // Connect: the customer's account ID and token. The token is stored encrypted and never sent back.
  if (sub === "/connect" && (m === "PUT" || m === "POST")) {
    const b = m === "PUT" ? await body(request) : {};
    const accountId = String(b.accountId ?? rec.connection?.account_id ?? "").trim();
    if (!/^[0-9a-f]{32}$/.test(accountId)) return err("The Account ID is 32 letters and digits (the dashboard shows it on the account's home page).");
    if (b.token != null) {
      const t = String(b.token).trim();
      if (!/^[\w-]{30,200}$/.test(t)) return err("That does not look like a Cloudflare API token.");
      await putSecret(env, id, "__cloudflare", t);
      await audit(env, staff, id, "token.store", hintOf(t));
    }
    const token = await secretOf(env, id, "__cloudflare");
    if (!token) return err("Enter the customer's API token first.");
    const site = mergeSite(DEFAULT_SITE, rec.config || {});
    const checks = await connectionChecks({ token, accountId, site, domain: rec.customer.settings.domain });
    await audit(env, staff, id, "token.use", "Connect checks");
    const ok = checksPass(checks), sd = checks.find(c => c.key === "subdomain" && c.ok === true)?.detail?.replace(".workers.dev", "") || "";
    await env.CDB.prepare("INSERT INTO connections (customer_id, account_id, checks, checks_ok, subdomain, verified_at) VALUES (?,?,?,?,?,?) ON CONFLICT(customer_id) DO UPDATE SET account_id=excluded.account_id, checks=excluded.checks, checks_ok=excluded.checks_ok, subdomain=excluded.subdomain, verified_at=excluded.verified_at")
      .bind(id, accountId, JSON.stringify(checks), ok ? 1 : 0, sd, now()).run();
    return json({ ok, checks });
  }
  if (sub === "/connect" && m === "DELETE") {
    await env.CDB.batch([env.CDB.prepare("DELETE FROM secrets WHERE customer_id=? AND name='__cloudflare'").bind(id), env.CDB.prepare("UPDATE connections SET checks_ok=0, checks='[]' WHERE customer_id=?").bind(id)]);
    await audit(env, staff, id, "token.remove");
    return json({ ok: true });
  }

  // The keys the customer's features need (KEYS): stored encrypted, set on the Worker at each build.
  const km = sub.match(/^\/keys\/([A-Z_]+)$/);
  if (km && !KEYS[km[1]]) return err("Unknown key.", 404);
  if (km && m === "PUT") {
    const v = String((await body(request)).value || "").trim();
    if (!v || v.length > 4000 || /\s/.test(v) && km[1] !== "ADMIN_PASSWORD") return err("Paste the key exactly as given, without spaces.");
    if (km[1] === "ADMIN_PASSWORD" && passwordProblem(v)) return err(passwordProblem(v));
    await putSecret(env, id, km[1], v);
    await audit(env, staff, id, "key.store", `${km[1]} ${hintOf(v)}`);
    return json({ ok: true, hint: hintOf(v) });
  }
  if (km && m === "DELETE") {
    await env.CDB.prepare("DELETE FROM secrets WHERE customer_id=? AND name=?").bind(id, km[1]).run();
    await audit(env, staff, id, "key.remove", km[1]);
    return json({ ok: true });
  }

  if (sub === "/audit" && m === "GET") {
    const { results } = await env.CDB.prepare("SELECT a.at, a.action, a.detail, s.name AS who FROM audit a LEFT JOIN staff s ON s.id=a.staff_id WHERE a.customer_id=? ORDER BY a.id DESC LIMIT 200").bind(id).all();
    return json({ audit: results });
  }

  // Phase 4: builds, updates, rollback, suspension, health (console/lib/manage.js).
  const out = await handleDeploys({ request, env, id, sub, m, rec, staff, body: () => body(request), ctx });
  return out || err("Not found.", 404);
}

async function guestApi(request, env, url) {
  const p = url.pathname, m = request.method;
  if (p === "/api/lead" && m === "POST") { const [status, out] = await handleLead(request, env.CDB); return json(out, status); }
  if (p === "/api/status" && m === "GET") {
    const n = await env.CDB.prepare("SELECT COUNT(*) AS n FROM staff").first();
    return json({ setup: !n.n, vault: !!env.VAULT_KEY });
  }
  // The first account, once, with the SETUP_TOKEN secret.
  if (p === "/api/setup" && m === "POST") {
    const n = await env.CDB.prepare("SELECT COUNT(*) AS n FROM staff").first();
    if (n.n) return err("The console is already set up.", 403);
    const b = await body(request);
    if (!env.SETUP_TOKEN || !same(String(b.token || ""), env.SETUP_TOKEN)) return err("The setup token is not right.", 403);
    const email = String(b.email || "").trim().toLowerCase(), problem = passwordProblem(b.password);
    if (!/^[^@\s]+@[^@\s]+$/.test(email) || !String(b.name || "").trim()) return err("A name and an e-mail address are needed.");
    if (problem) return err(problem);
    const { hash, salt } = await hashPassword(b.password), id = randomId(8);
    await env.CDB.prepare("INSERT INTO staff (id, email, name, pw_hash, pw_salt, role, created_at) VALUES (?,?,?,?,?,'owner',?)").bind(id, email, String(b.name).trim().slice(0, 80), hash, salt, now()).run();
    await audit(env, { id }, "", "setup", email);
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(await startSession(env.CDB, id)) });
  }
  if (p === "/api/login" && m === "POST") {
    const b = await body(request), email = String(b.email || "").trim().toLowerCase();
    const since = new Date(Date.now() - 15 * 60e3).toISOString();
    const tries = await env.CDB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE email=? AND at>?").bind(email, since).first();
    if (tries.n >= 8) return err("Too many tries. Wait fifteen minutes.", 429);
    const s = await env.CDB.prepare("SELECT id, pw_hash, pw_salt FROM staff WHERE email=?").bind(email).first();
    if (!s || !(await checkPassword(String(b.password || ""), s))) {
      await env.CDB.prepare("INSERT INTO login_attempts (email, at) VALUES (?,?)").bind(email, now()).run();
      return err("The e-mail or password is not right.", 401);
    }
    await env.CDB.batch([env.CDB.prepare("DELETE FROM login_attempts WHERE email=? OR at<?").bind(email, since), env.CDB.prepare("UPDATE staff SET last_login=? WHERE id=?").bind(now(), s.id)]);
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(await startSession(env.CDB, s.id)) });
  }
  return null;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      await schema(env);
      // Changes come only from the console's own pages.
      if (request.method !== "GET" && request.method !== "HEAD") {
        const origin = request.headers.get("origin");
        if (origin && origin !== url.origin) return err("Cross-site request refused.", 403);
      }
      const release = await releaseApi(request, env, url);
      if (release) return release;
      const guest = await guestApi(request, env, url);
      if (guest) return guest;
      const staff = await currentStaff(request, env.CDB);
      if (!staff) return err("Sign in.", 401);
      return await api(request, env, url, staff, ctx);
    } catch (e) {
      return err(e.status ? e.message : `The console hit a problem: ${e.message}`, e.status || 500);
    }
  },
  // Every 15 minutes: the health of every live app (manage.js).
  async scheduled(event, env, ctx) {
    await schema(env);
    ctx.waitUntil(healthStep(env));
  }
};
