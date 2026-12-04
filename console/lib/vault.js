// The vault: customers' Cloudflare tokens and API keys, encrypted at rest.
//
// AES-GCM with a 256-bit key held only in the console Worker's VAULT_KEY secret (base64). Each
// value gets its own random 12-byte IV. Values are decrypted only for a check or a build, inside
// the Worker; the API never sends one back (the console shows a hint: the last four characters).

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

const keys = new Map();
async function vaultKey(secret) {
  if (!secret) throw new Error("The console has no VAULT_KEY secret: set one (32 random bytes, base64) before storing keys.");
  if (keys.has(secret)) return keys.get(secret);
  const raw = unb64(secret);
  if (raw.length !== 32) throw new Error("VAULT_KEY must be 32 bytes, base64 encoded.");
  const k = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  keys.set(secret, k);
  return k;
}

// The additional data binds a value to its place (customer and name), so a stored value cannot be
// moved to another customer's row and still decrypt.
export async function seal(secret, plain, place) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(place) }, await vaultKey(secret), new TextEncoder().encode(plain));
  return { enc: b64(enc), iv: b64(iv) };
}
export async function open(secret, { enc, iv }, place) {
  const out = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv), additionalData: new TextEncoder().encode(place) }, await vaultKey(secret), unb64(enc));
  return new TextDecoder().decode(out);
}
export const hintOf = v => (String(v).length > 8 ? `…${String(v).slice(-4)}` : "set");
