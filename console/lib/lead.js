// "Talk to us" on the product page. The note goes to Calibrex's own enquiries service (the one
// calibrex.org uses), marked as an OnAir enquiry. It is sent from here, server to server, so the
// visitor's browser only ever talks to this address.

export const LEADS_URL = "https://calibrex.org/api/leads";
const LIMIT = 5, WINDOW_MS = 60 * 60e3;

const clean = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, n);

// Checks the form and returns { lead } or { error }.
export function readLead(b) {
  if (clean(b.website, 200)) return { spam: true };  // the hidden field people never see
  const lead = {
    name: clean(b.name, 120), company: clean(b.newsroom, 160), email: clean(b.email, 200).toLowerCase(),
    message: String(b.message ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, " ").trim().slice(0, 4000),
    product: "Calibrex OnAir"
  };
  if (!lead.name) return { error: "Please give your name." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lead.email)) return { error: "Please give an e-mail address we can reply to." };
  if (!lead.message && !lead.company) return { error: "Tell us a little about your newsroom." };
  return { lead };
}

// POST /api/lead. db: the console's D1 (tries are counted in login_attempts, as "lead:<ip>").
export async function handleLead(request, db, send = fetch) {
  let b = {};
  try { b = await request.json(); } catch { return [400, { error: "The form could not be read." }]; }
  const r = readLead(b);
  if (r.spam) return [200, { ok: true }];
  if (r.error) return [400, { error: r.error }];
  const key = `lead:${request.headers.get("cf-connecting-ip") || "unknown"}`, since = new Date(Date.now() - WINDOW_MS).toISOString();
  const n = await db.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE email=? AND at>?").bind(key, since).first();
  if (n.n >= LIMIT) return [429, { error: "Thank you: we have your notes already. We will be in touch soon." }];
  await db.prepare("INSERT INTO login_attempts (email, at) VALUES (?,?)").bind(key, new Date().toISOString()).run();
  const res = await send(LEADS_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r.lead) }).catch(() => null);
  if (!res || !res.ok) return [502, { error: "Your note did not go through. Please try again in a minute." }];
  return [200, { ok: true }];
}
