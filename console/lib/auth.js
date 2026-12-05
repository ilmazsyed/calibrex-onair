// Staff sign-in for the OnAir console: PBKDF2 password hashes, random session tokens (only their
// SHA-256 is stored), an HttpOnly, Secure, SameSite=Strict cookie.

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
export const randomId = (n = 16) => hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async s => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

// Workers allow at most 100,000 PBKDF2 iterations.
const ITER = 100000;
export async function hashPassword(password, salt = randomId(16)) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: ITER }, key, 256);
  return { hash: hex(bits), salt };
}
// Constant time, so the comparison does not leak how much of a hash or token matched.
export function same(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
export async function checkPassword(password, { pw_hash, pw_salt }) {
  return same((await hashPassword(password, pw_salt)).hash, pw_hash);
}
export function passwordProblem(p) {
  if (String(p || "").length < 12) return "Use at least 12 characters.";
  return "";
}

export const COOKIE = "onair_s";
const DAY = 864e5, LIFE = 12 * 3600e3;
export function cookieOf(request, name = COOKIE) {
  const m = (request.headers.get("cookie") || "").split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return m ? m.slice(name.length + 1) : "";
}
export const sessionCookie = (token, maxAge = LIFE / 1000) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

export async function startSession(db, staffId) {
  const token = randomId(32), now = Date.now();
  await db.prepare("INSERT INTO sessions (id, staff_id, created_at, expires_at) VALUES (?,?,?,?)").bind(await sha256(token), staffId, new Date(now).toISOString(), new Date(now + LIFE).toISOString()).run();
  await db.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(new Date(now - DAY).toISOString()).run();
  return token;
}
export async function currentStaff(request, db) {
  const token = cookieOf(request);
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  return db.prepare("SELECT s.id, s.email, s.name, s.role FROM sessions x JOIN staff s ON s.id = x.staff_id WHERE x.id = ? AND x.expires_at > ?")
    .bind(await sha256(token), new Date().toISOString()).first();
}
export async function endSession(request, db) {
  const token = cookieOf(request);
  if (token) await db.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256(token)).run();
}
