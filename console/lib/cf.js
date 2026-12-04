// The Cloudflare API, as the console uses it with a customer's token: the Connect checks here, the
// build in deploy.js. Every call goes to the customer's own account; nothing is shared between
// customers. `fetch` can be replaced (tests use a fake Cloudflare).

export const API = "https://api.cloudflare.com/client/v4";

export async function cf(token, method, path, { body, form, fetch: f = globalThis.fetch, raw = false } = {}) {
  const headers = { authorization: `Bearer ${token}` };
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers["content-type"] = typeof body === "string" ? "text/plain" : "application/json"; payload = typeof body === "string" ? body : JSON.stringify(body); }
  let res;
  try { res = await f(API + path, { method, headers, body: payload }); }
  catch (e) { return { ok: false, status: 0, errors: [{ message: `Cloudflare could not be reached: ${e.message}` }] }; }
  if (raw) return { ok: res.ok, status: res.status, response: res };
  let data = {};
  try { data = await res.json(); } catch { /* not JSON */ }
  return { ok: res.ok && data.success !== false, status: res.status, result: data.result, errors: data.errors || [], info: data.result_info };
}
export const cfError = r => (r.errors || []).map(e => e.message || String(e.code)).join("; ") || `HTTP ${r.status}`;

// The permissions a customer's token needs, for the checklist (what to tick in the dashboard).
export function tokenPermissions(site, domain) {
  const p = [
    ["Account", "Workers Scripts", "Edit", "to upload the app"],
    ["Account", "D1", "Edit", "to create and use the app's database"],
    ["Account", "Account Settings", "Read", "to read the account's workers.dev address"]
  ];
  if (site?.features?.library) p.push(["Account", "Workers R2 Storage", "Edit", "for the video library's storage"]);
  if (domain) p.push(["Zone", "Zone", "Read", `to find ${domain}`], ["Zone", "Workers Routes", "Edit", `to put the app on ${domain}`], ["Zone", "DNS", "Edit", `to point ${domain} at the app`]);
  return p;
}

// The Connect checks: each is { key, label, ok, detail }. "warn" is a check that passes with
// something for the customer to do.
export async function connectionChecks({ token, accountId, site, domain, fetch }) {
  const out = [], o = { fetch };
  const add = (key, label, ok, detail = "") => out.push({ key, label, ok, detail });
  let v = await cf(token, "GET", `/accounts/${accountId}/tokens/verify`, o);
  if (!v.ok) v = await cf(token, "GET", "/user/tokens/verify", o);
  if (!v.ok || v.result?.status !== "active") { add("token", "The token is valid and active", false, v.ok ? `The token is ${v.result?.status}.` : cfError(v)); return out; }
  add("token", "The token is valid and active", true, v.result.expires_on ? `Expires ${v.result.expires_on.slice(0, 10)}.` : "No expiry date.");

  const a = await cf(token, "GET", `/accounts/${accountId}`, o);
  add("account", "The account is reachable", a.ok, a.ok ? `Account “${a.result?.name}”.` : `${cfError(a)} Check the account ID and the token's account.`);
  if (!a.ok) return out;

  const w = await cf(token, "GET", `/accounts/${accountId}/workers/scripts`, o);
  add("workers", "Workers: the token can manage scripts", w.ok, w.ok ? `${(w.result || []).length} Worker(s) in the account.` : `${cfError(w)} The token needs Workers Scripts: Edit.`);
  const d = await cf(token, "GET", `/accounts/${accountId}/d1/database`, o);
  add("d1", "D1: the token can manage databases", d.ok, d.ok ? `${(d.result || []).length} database(s).` : `${cfError(d)} The token needs D1: Edit.`);
  const s = await cf(token, "GET", `/accounts/${accountId}/workers/subdomain`, o);
  const sub = s.result?.subdomain;
  if (s.ok && sub) add("subdomain", "The account has a workers.dev address", true, `${sub}.workers.dev`);
  else add("subdomain", "The account has a workers.dev address", "warn", s.ok ? "None yet: open Workers & Pages in the Cloudflare dashboard once and choose one." : `${cfError(s)} The token needs Account Settings: Read.`);
  if (site?.features?.library) {
    const r = await cf(token, "GET", `/accounts/${accountId}/r2/buckets`, o);
    add("r2", "R2: storage for the video library", r.ok, r.ok ? "R2 is on." : `${cfError(r)} Turn on R2 in the dashboard (free tier) and give the token Workers R2 Storage: Edit.`);
  }
  if (domain) {
    const apex = domain.split(".").slice(-2).join(".");
    const z = await cf(token, "GET", `/zones?name=${encodeURIComponent(apex)}&account.id=${accountId}`, o);
    const zone = z.ok && z.result?.[0];
    add("zone", `The domain ${apex} is in the account`, !!zone, zone ? `Zone ${zone.status}.` : z.ok ? `Add ${apex} to this Cloudflare account first.` : `${cfError(z)} The token needs Zone: Read for ${apex}.`);
  }
  return out;
}
export const checksPass = checks => checks.length > 0 && checks.every(c => c.ok === true || c.ok === "warn");
