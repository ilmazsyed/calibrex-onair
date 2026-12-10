// Runs in the Worker; no imports, so the tests can load it.
// The channel's own music (the control room's Channel music): an uploaded audio track (Content
// Library, /clips/…) for each kind of music, "all" for every kind without its own, and the
// one-shots (the channel ID, the breaking sting, the stinger). Both channels share it.
export const MUSIC_SLOTS = ["all", "headlines", "heads", "upnext", "bulletin", "avo", "weather", "market", "ident", "breaking", "stinger"];
export async function musicOf(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key='tv:music'").first().catch(() => null);
  let m = {}; try { m = JSON.parse(row?.value || "{}"); } catch { /* none */ }
  return { tracks: m.tracks || {}, level: Number.isFinite(m.level) ? m.level : 80 };
}
export async function saveMusic(env, b) {
  const tracks = {};
  for (const k of MUSIC_SLOTS) { const u = String(b?.tracks?.[k] || ""); if (/^\/clips\/[\w./-]+$/.test(u) && !u.includes("..")) tracks[k] = u; }
  const n = parseInt(b?.level, 10), m = { tracks, level: Number.isFinite(n) ? Math.max(5, Math.min(120, n)) : 80 };
  await env.DB.prepare("INSERT INTO settings (key,value) VALUES ('tv:music',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(m)).run();
  // Music on air is never cleared away by the Content Library's housekeeping.
  for (const u of Object.values(tracks)) await env.DB.prepare("UPDATE clips SET keep=1 WHERE r2_key=?").bind(u.slice(1)).run().catch(() => {});
  return m;
}
