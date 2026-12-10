// The daily magazine (the "magazine" feature): one issue a day in the site's languages, with a
// cover in the manner of a weekly news magazine (the site's name as the masthead, a cover photo,
// one cover line and a few teasers, in the site's colours) and the day's stories inside, desk by
// desk.
//
// Each day's issue is drafted four hours before its publishing time (Magazine desk, by default
// 7:00 in the site's time zone) from the stories published in the 30 hours before it: the cover
// story and up to five stories from each desk. Stories sent to the newsprint ("Send to newsprint"
// on the desks; the e-paper's pool) come first. Until an editor touches it, the draft is rebuilt
// every 20 minutes. The editor chooses the cover story, removes and orders stories, edits the
// cover lines in each language and approves it. At the publishing time the issue goes out
// whatever happens: its cover lines are written then if no one wrote them (Gemini's free tier, in
// the site's house style; without it, the stories' own headlines in each language).
//
// Pictures: every story in an issue gets one. A story's own photo first (wire rewrites carry
// none); else a photograph under a free licence from Wikimedia Commons or Openverse, found by
// English search terms (the wire desk's model, else the headline's names, else the desk and the
// country) and credited with its author and licence. Pictures are looked for in the minute cron,
// a few stories at a time, from the moment the issue is drafted. On the Magazine desk the editor
// uploads a picture, finds another or takes it out, for any story, before or after publishing.
// The wire rewrites themselves still carry no photo: the picture belongs to the magazine page.
import { geminiJSON, wireReady, WRITING_STYLE, imageTerms } from "./wiredesk.js";
import { commonsAll, openverseAll } from "./bulletinimg.js";
import { storyPath } from "./store.js";
import { zoned, fromZoned, SITE_LANGS, DEFAULT_LANG, DESK_LIST, FALLBACK_SLUG, siteName, pick, SITE } from "./site/runtime.js";

const DRAFT_BEFORE = 4 * 3600e3, BUILD_EVERY = 20 * 60e3, WINDOW = 30 * 3600e3, PER_SECTION = 5;
export const LANGS = SITE_LANGS;
// The sections: the site's desks, in their order.
export const SECTIONS = DESK_LIST.map(d => ({ key: d.slug, cats: [d.category], title: Object.fromEntries(LANGS.map(l => [l, pick(d.name, l)])) }));
const sectionOf = cat => SECTIONS.find(s => s.cats.includes(cat))?.key || FALLBACK_SLUG;
const LANG_NAME = { en: "English", bn: "Bengali (Bengali script, standard colloquial Bengali)", hi: "Hindi (Devanagari)" };
const J = (t, d) => { try { return JSON.parse(t || ""); } catch { return d; } };
const clean = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const siteDay = ms => zoned(ms).toISOString().slice(0, 10);
const nowIso = (t = Date.now()) => new Date(t).toISOString();

/* ---------- settings ---------- */
export async function magazineSettings(env) {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key='magazine:settings'").first().catch(() => null);
  const s = { time: "07:00", on: true, ...J(r?.value, {}) };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)) s.time = "07:00";
  return s;
}
const saveSettings = (env, s) => env.DB.prepare("INSERT INTO settings (key,value) VALUES ('magazine:settings',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(s)).run();
// When a day's issue goes out (UTC ms), the time read in the site's time zone.
export const publishAt = (day, time) => fromZoned(Date.parse(`${day}T${time}:00Z`));

/* ---------- building an issue ---------- */
// Stories the desks sent to the newsprint in the 30 hours before.
async function sentIds(env, at) {
  const { results } = await env.DB.prepare("SELECT ref FROM epaper_pool WHERE kind='article' AND created_at>=?").bind(nowIso(at - WINDOW).replace("T", " ").slice(0, 19)).all().catch(() => ({ results: [] }));
  return new Set(results.map(r => r.ref));
}
async function candidates(env, at) {
  const { results } = await env.DB.prepare(`SELECT id,slug,kind,title,dek,category,image_url,hero_url,published_at,origin,writer,lang,length(body) AS len FROM articles
    WHERE status='published' AND published_at<=? AND published_at>=? ORDER BY published_at DESC LIMIT 200`).bind(nowIso(at), nowIso(at - WINDOW)).all();
  return results;
}
// A story's own picture (none for a wire rewrite).
const picOf = r => r.origin === "wire" ? "" : (r.hero_url || r.image_url || "");
// The cover story: what the desks sent first, the desk's own long reads, long reports with a
// photo, the newest breaking the ties.
const score = (a, at) => (a.sent ? 8 : 0) + (a.kind === "edition" ? 6 : 0) + (a.origin !== "wire" ? 3 : 0) + (picOf(a) ? 2 : 0) + Math.min(2, (a.len || 0) / 3000) - (at - Date.parse(a.published_at)) / (12 * 3600e3);
function layout(rows, at, lead = "", removed = []) {
  const pool = rows.filter(r => !removed.includes(r.id)).sort((a, b) => score(b, at) - score(a, at));
  const cover = pool.find(r => r.id === lead) || pool[0];
  if (!cover) return { lead: "", items: [] };
  const items = [], per = {};
  for (const r of pool) {
    if (r.id === cover.id) continue;
    const s = sectionOf(r.category);
    if ((per[s] = (per[s] || 0) + 1) > PER_SECTION) continue;
    items.push({ id: r.id, section: s });
  }
  return { lead: cover.id, items };
}
export async function buildIssue(env, day, { force = false, t = Date.now() } = {}) {
  const s = await magazineSettings(env), at = publishAt(day, s.time);
  const cur = await env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
  if (cur && (cur.status === "published" || (!force && cur.touched))) return cur;
  const end = Math.min(t, at), rows = await candidates(env, end), sent = await sentIds(env, end);
  for (const r of rows) if (sent.has(r.id)) r.sent = true;
  const keepLead = force && cur?.touched ? cur.lead : "", removed = cur ? J(cur.removed, []) : [];
  const { lead, items } = layout(rows, end, keepLead, removed);
  const n = cur?.number || (((await env.DB.prepare("SELECT MAX(number) AS n FROM magazine_issues").first())?.n || 0) + 1);
  await env.DB.prepare(`INSERT INTO magazine_issues (id,number,status,lead,items,built_at,updated_at) VALUES (?,?,'draft',?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET lead=excluded.lead, items=excluded.items, built_at=excluded.built_at, updated_at=excluded.updated_at`)
    .bind(day, n, lead, JSON.stringify(items), nowIso(t), nowIso(t)).run();
  return env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
}

/* ---------- stories, in each language ---------- */
async function stories(env, ids) {
  if (!ids.length) return new Map();
  const q = ids.map(() => "?").join(",");
  const [{ results: rows }, { results: tr }] = await Promise.all([
    env.DB.prepare(`SELECT id,slug,kind,title,dek,category,image_url,hero_url,published_at,origin,writer,lang FROM articles WHERE id IN (${q})`).bind(...ids).all(),
    env.DB.prepare(`SELECT ref,lang,title,dek FROM translations WHERE kind='article' AND ref IN (${q}) AND title<>'' AND status IN ('ready','manual')`).bind(...ids).all().catch(() => ({ results: [] }))
  ]);
  return new Map(rows.map(r => [r.id, { ...r, pic: picOf(r), tr: Object.fromEntries(tr.filter(x => x.ref === r.id).map(x => [x.lang, { title: x.title, dek: x.dek }])) }]));
}
// A story in a language: its own text in its own language, else its translation, else its own.
const inLang = (r, lang) => ((r.lang || DEFAULT_LANG) !== lang && r.tr?.[lang]) || { title: r.title, dek: r.dek };
const hasLang = (r, lang) => (r.lang || DEFAULT_LANG) === lang || !!r.tr?.[lang];

/* ---------- pictures ---------- */
const PIC_RETRY = 6 * 3600e3;
const picsOf = row => J(row?.pics, {});
const picRef = v => { const x = String(v || "").trim().slice(0, 1500); return /^\/(media|brand)\/[\w.-]+$/.test(x) || /^https:\/\/\S+$/i.test(x) ? x : ""; };
// The picture a story shows in an issue: the editor's choice, else its own photo, else one found.
export function pictureOf(r, P) {
  const p = P[r.id];
  if (p?.src === "none") return null;
  if (p?.src === "editor" && p.url) return p;
  if (r.pic) return { url: r.pic, credit: "", src: "own" };
  return p?.url ? p : null;
}
// Where readers load it: uploads and the story's own photo as they are; found pictures through
// this site (/api/magazine/img/<day>/<id>), so a library that refuses other sites still shows.
const hash = u => { let h = 0; for (const c of String(u)) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
const picSrc = (day, id, p) => !p ? "" : p.src === "own" || p.url.startsWith("/") ? p.url : `/api/magazine/img/${day}/${encodeURIComponent(id)}?v=${hash(p.url)}`;
// Search terms without the model: the names in the English headline, then the desk and the country.
const CAP_STOP = /^(The|A|An|In|On|At|For|And|But|Of|To|With|After|Before|Over|How|Why|What|When|Who|New|First|Last|This|That|As|By|From)$/;
const enTitle = r => (r.lang || DEFAULT_LANG) === "en" ? r.title : r.tr?.en?.title || "";
// (a capital at the start of the headline is only a name if it is more than one word)
const names = t => [...String(t || "").matchAll(/\b[A-Z][\w'’.-]*(?:\s+(?:of\s+|the\s+)?[A-Z][\w'’.-]*)*/g)]
  .map(m => ({ x: m[0].split(/\s+/).filter((w, i) => i || !CAP_STOP.test(w)).join(" "), first: m.index === 0 }))
  .filter(n => n.x.length > 3 && (!n.first || n.x.includes(" "))).map(n => n.x)
  .filter((x, i, a) => a.indexOf(x) === i).sort((a, b) => b.length - a.length).slice(0, 2);
const KW_STOP = new Set("with from that this were have will after over into about says said amid more than their they them what when where which goes gets opens close closes record month months year years week third second first new for and the".split(" "));
const keyTerm = t => String(t || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(w => w.length >= 4 && !KW_STOP.has(w)).slice(0, 3).join(" ");
const country = () => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(String(SITE.region?.country || "").toUpperCase()) || ""; } catch { return ""; } };
const deskTerm = cat => { const d = DESK_LIST.find(x => x.category === cat); const n = d ? pick(d.name, "en") : ""; return n ? `${n} ${country()}`.trim() : country(); };
async function findPic(r, terms, used, skip = new Set()) {
  const qs = [...new Set([...(terms || []), ...names(enTitle(r)), keyTerm(enTitle(r)), deskTerm(r.category)].map(q => String(q || "").trim()).filter(Boolean))].slice(0, 5);
  for (const q of qs) for (const look of [commonsAll, openverseAll]) {
    const x = (await look(q, 8).catch(() => [])).find(x => x.url && !used.has(x.url) && !skip.has(x.url));
    if (x) return { url: x.url, page: x.page || "", credit: String(x.credit || "").replace(/^[^:]{1,14}:\s*/, "").slice(0, 160) };
  }
  return null;
}
const termsFor = async (env, list) => { try { return await imageTerms(env, list.map(r => ({ id: r.id, title: enTitle(r) || r.title, dek: r.lang === "en" ? r.dek : r.tr?.en?.dek || r.dek }))); } catch { return {}; } };
// Looks for pictures for up to n stories of an issue that have none (each again after six hours).
export async function fillPics(env, day, n = 2, t = Date.now()) {
  const row = await env.DB.prepare("SELECT id,lead,items,pics FROM magazine_issues WHERE id=?").bind(day).first().catch(() => null);
  if (!row?.lead) return { done: 0 };
  const P = picsOf(row), ids = [row.lead, ...J(row.items, []).map(i => i.id)], m = await stories(env, ids);
  const need = ids.map(id => m.get(id)).filter(r => r && !pictureOf(r, P) && P[r.id]?.src !== "none" && !(P[r.id]?.tried && t - P[r.id].tried < PIC_RETRY)).slice(0, n);
  if (!need.length) return { done: 0 };
  const used = new Set([...Object.values(P).map(p => p.url), ...[...m.values()].map(r => r.pic)].filter(Boolean)), terms = await termsFor(env, need), got = {};
  for (const r of need) { const hit = await findPic(r, terms[r.id], used); got[r.id] = hit ? { ...hit, src: "auto" } : { url: "", src: "auto", tried: t }; if (hit) used.add(hit.url); }
  // (read again, so a change made on the desk meanwhile is kept)
  const cur = picsOf(await env.DB.prepare("SELECT pics FROM magazine_issues WHERE id=?").bind(day).first());
  for (const [id, p] of Object.entries(got)) if (!cur[id] || (cur[id].src === "auto" && !cur[id].url)) cur[id] = p;
  await env.DB.prepare("UPDATE magazine_issues SET pics=? WHERE id=?").bind(JSON.stringify(cur), day).run();
  return { done: need.length, found: Object.values(got).filter(p => p.url).length };
}
// GET /api/magazine/img/<day>/<id>: a found picture, through the image proxy.
export async function magazinePicUrl(env, day, id) {
  const row = await env.DB.prepare("SELECT pics FROM magazine_issues WHERE id=?").bind(day).first().catch(() => null);
  const p = picsOf(row)[id];
  return p?.url && p.src !== "none" ? p.url : "";
}

/* ---------- the cover lines ---------- */
const COVER_SCHEMA = { type: "OBJECT", properties: Object.fromEntries(LANGS.map(l => [l, { type: "OBJECT", properties: { kicker: { type: "STRING" }, line: { type: "STRING" }, sub: { type: "STRING" }, teasers: { type: "ARRAY", items: { type: "STRING" } } }, required: ["line", "teasers"] }])), required: LANGS };
const COVER_RULES = () => `You write the cover of ${siteName("en")}'s daily news magazine, in the manner of a great weekly news magazine's cover. Its desks: ${DESK_LIST.map(d => pick(d.name, "en")).join(", ")}.
- "line": the cover line for the cover story: at most 6 words, strong and plain, true to the story, no question marks unless the story itself asks one, no exclamation marks, no clickbait.
- "kicker": 1 to 3 words above it naming the subject (e.g. "THE BORDER", "MARKETS").
- "sub": one sentence (at most 18 words) under the cover line saying what the story finds.
- "teasers": one short line (at most 7 words) for each of the other stories given, in the order given.
Use only what the headlines and standfirsts say. Write the same cover in ${LANGS.map(l => `${LANG_NAME[l]} ("${l}")`).join(", ")}.
${WRITING_STYLE ? `The house style:\n${WRITING_STYLE}` : ""}`;
export async function writeCover(env, issue) {
  const ids = [issue.lead, ...J(issue.items, []).map(i => i.id)].filter(Boolean);
  const m = await stories(env, ids), lead = m.get(issue.lead);
  if (!lead) return null;
  const teaserIds = J(issue.items, []).map(i => i.id).filter(id => m.has(id)).slice(0, 4);
  // Without Gemini (or if it fails): the stories' own headlines, in each language.
  const plain = Object.fromEntries(LANGS.map(l => [l, { kicker: "", line: inLang(lead, l).title, sub: inLang(lead, l).dek || "", teasers: teaserIds.map(id => inLang(m.get(id), l).title), auto: true }]));
  if (!wireReady(env)) return plain;
  try {
    const text = `Cover story:\nHeadline: ${lead.title}\nStandfirst: ${lead.dek || ""}\n\nOther stories (teasers, in this order):\n${teaserIds.map((id, i) => `${i + 1}. ${m.get(id).title}`).join("\n")}`;
    const out = await geminiJSON(env, COVER_RULES(), text, COVER_SCHEMA, 2048);
    if (!LANGS.every(l => out?.[l]?.line)) return plain;
    return Object.fromEntries(LANGS.map(l => [l, { kicker: clean(out[l].kicker, 40), line: clean(out[l].line, 90), sub: clean(out[l].sub, 200), teasers: (out[l].teasers || []).slice(0, teaserIds.length).map(x => clean(x, 80)), ids: teaserIds }]));
  } catch { return plain; }
}

export async function publishIssue(env, day, by = "auto", t = Date.now()) {
  const row = await env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
  if (!row || row.status === "published") return row;
  if (!row.lead) return row;   // nothing to publish yet: tried again next minute
  let cover = J(row.cover, null);
  if (!cover || !LANGS.every(l => cover[l]?.line)) cover = { ...(await writeCover(env, row) || {}), ...(cover || {}) };
  await env.DB.prepare("UPDATE magazine_issues SET status='published', cover=?, published_at=?, approved_by=COALESCE(approved_by,?), updated_at=? WHERE id=? AND status<>'published'")
    .bind(JSON.stringify(cover), nowIso(t), by, nowIso(t), day).run();
  return env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
}

// Cron, every minute: draft today's issue four hours before its time (rebuilt every 20 minutes
// until an editor touches it), and publish it at its time, approved or not.
export async function magazineStep(env, t = Date.now()) {
  const s = await magazineSettings(env);
  if (!s.on) return null;
  const day = siteDay(t), at = publishAt(day, s.time);
  // Pictures for the newest issue and the one readers have now.
  const { results: newest } = await env.DB.prepare("SELECT id FROM (SELECT id FROM magazine_issues WHERE lead<>'' ORDER BY id DESC LIMIT 1) UNION SELECT id FROM (SELECT id FROM magazine_issues WHERE status='published' ORDER BY id DESC LIMIT 1)").all().catch(() => ({ results: [] }));
  for (const { id } of newest) await fillPics(env, id, 2, t).catch(e => console.error("magazine pictures:", e?.message || e));
  if (t < at - DRAFT_BEFORE) return null;
  const row = await env.DB.prepare("SELECT status,touched,built_at FROM magazine_issues WHERE id=?").bind(day).first();
  if (row?.status === "published") return null;
  if (!row || (!row.touched && t - Date.parse(row.built_at || 0) > BUILD_EVERY)) await buildIssue(env, day, { t });
  if (t >= at) return publishIssue(env, day, "auto", t);
  return null;
}

/* ---------- for readers ---------- */
export async function readerIssue(env, { day = "", lang = DEFAULT_LANG } = {}) {
  if (!LANGS.includes(lang)) lang = DEFAULT_LANG;
  const row = day
    ? await env.DB.prepare("SELECT * FROM magazine_issues WHERE id=? AND status='published'").bind(day).first()
    : await env.DB.prepare("SELECT * FROM magazine_issues WHERE status='published' ORDER BY id DESC LIMIT 1").first();
  if (!row) return null;
  return issueOut(env, row, lang);
}
async function issueOut(env, row, lang) {
  const items = J(row.items, []), m = await stories(env, [row.lead, ...items.map(i => i.id)].filter(Boolean)), P = picsOf(row);
  const card = id => { const r = m.get(id); if (!r) return null; const t = inLang(r, lang), p = pictureOf(r, P); return { id, slug: r.slug, href: storyPath(r), title: t.title, dek: t.dek || "", category: r.category, image: picSrc(row.id, id, p), credit: p?.credit || "", picFrom: p?.src || (P[id]?.src === "none" ? "none" : ""), hasOwn: !!r.pic, origin: r.origin, translated: hasLang(r, lang) }; };
  const lead = card(row.lead);
  const covers = J(row.cover, {}), cover = covers[lang] || covers[DEFAULT_LANG] || null;
  return {
    day: row.id, number: row.number, status: row.status, publishedAt: row.published_at, lang,
    cover: lead ? { kicker: cover?.kicker || "", line: cover?.line || lead.title, sub: cover?.sub || lead.dek, teasers: cover?.teasers?.length ? cover.teasers : items.slice(0, 4).map(i => card(i.id)?.title).filter(Boolean), image: lead.image, credit: lead.credit, story: lead } : null,
    sections: SECTIONS.map(s => ({ key: s.key, title: s.title[lang] || s.title[DEFAULT_LANG], items: items.filter(i => i.section === s.key).map(i => card(i.id)).filter(Boolean) })).filter(s => s.items.length)
  };
}
export async function issueList(env, limit = 30, lang = DEFAULT_LANG) {
  const { results } = await env.DB.prepare("SELECT id,number,lead,cover,pics,published_at FROM magazine_issues WHERE status='published' ORDER BY id DESC LIMIT ?").bind(limit).all();
  const m = await stories(env, results.map(r => r.lead).filter(Boolean));
  return results.map(r => { const a = m.get(r.lead), c = J(r.cover, {}); return { day: r.id, number: r.number, line: (c[lang] || c[DEFAULT_LANG])?.line || (a ? inLang(a, lang).title : ""), image: a ? picSrc(r.id, r.lead, pictureOf(a, picsOf(r))) : "" }; });
}

/* ---------- the control room's Magazine desk: /api/admin/magazine ---------- */
export async function handleMagazine(request, env, url, user, { json, err, audit }) {
  const s = await magazineSettings(env), parts = url.pathname.split("/").slice(4);
  const who = user.display_name || user.displayName || user.email || "editor";
  const day = /^\d{4}-\d{2}-\d{2}$/.test(parts[0] || "") ? parts[0] : siteDay(Date.now());
  const b = request.method === "GET" ? {} : await request.json().catch(() => ({}));
  if (url.pathname === "/api/admin/magazine/settings" && request.method === "PUT") {
    const next = { time: /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time || "") ? b.time : s.time, on: b.on === undefined ? s.on : !!b.on };
    await saveSettings(env, next); await audit("magazine.settings", "settings", "magazine", next);
    return json({ ok: true, settings: next }, 200, { "cache-control": "no-store" });
  }
  if (request.method === "GET") {
    let row = await env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
    if (!row && url.searchParams.get("build")) row = await buildIssue(env, day);
    const at = publishAt(day, s.time), rows = await candidates(env, Math.min(Date.now(), at)), sent = await sentIds(env, Math.min(Date.now(), at));
    const out = row ? await issueOut(env, row, DEFAULT_LANG) : null;
    return json({ settings: s, day, publishAt: nowIso(at), langs: LANGS, issue: row ? { ...out, touched: !!row.touched, approvedBy: row.approved_by, approvedAt: row.approved_at, builtAt: row.built_at, lead: row.lead, removed: J(row.removed, []), coverEdit: J(row.cover, null) } : null,
      pool: rows.map(r => ({ id: r.id, title: r.title, dek: r.dek || "", category: r.category, section: sectionOf(r.category), image: picOf(r), publishedAt: r.published_at, origin: r.origin, kind: r.kind, sent: sent.has(r.id) })), past: await issueList(env, 14),
      items: row ? J(row.items, []) : [], sections: SECTIONS.map(x => ({ key: x.key, title: x.title[DEFAULT_LANG] || x.title.en })),
      issues: (await env.DB.prepare("SELECT id, number, status FROM magazine_issues ORDER BY id DESC LIMIT 12").all()).results, today: siteDay(Date.now()) }, 200, { "cache-control": "no-store" });
  }
  let row = await env.DB.prepare("SELECT * FROM magazine_issues WHERE id=?").bind(day).first();
  const action = parts[1] || "";
  if (action === "build") { await buildIssue(env, day, { force: true }); await audit("magazine.build", "magazine", day, {}); return json({ ok: true }, 200, { "cache-control": "no-store" }); }
  if (!row) return err("Draft the issue first (Rebuild).");
  if (action === "pic") {
    // A story's picture: upload or address (url), find another (find), none (remove), or back to automatic (reset).
    const id = String(b.id || ""), ids = [row.lead, ...J(row.items, []).map(i => i.id)];
    if (!ids.includes(id)) return err("That story is not in this issue.");
    const P = picsOf(row);
    if (b.remove) P[id] = { url: "", src: "none" };
    else if (b.reset) delete P[id];
    else if (b.find) {
      const r = (await stories(env, [id])).get(id);
      if (!r) return err("That story is no longer on the site.");
      const skip = new Set([...(P[id]?.skip || []), P[id]?.url, r.pic].filter(Boolean)), used = new Set(Object.values(P).map(p => p.url).filter(Boolean));
      const hit = await findPic(r, (await termsFor(env, [r]))[id], used, skip);
      if (!hit) return err("No other free picture was found for this story. Upload one instead.");
      P[id] = { ...hit, src: "editor", skip: [...skip].slice(-20) };
    } else {
      const url = picRef(b.url);
      if (!url) return err("Upload a picture, or give its https address.");
      P[id] = { url, credit: clean(b.credit, 120), page: "", src: "editor" };
    }
    await env.DB.prepare("UPDATE magazine_issues SET pics=?, updated_at=? WHERE id=?").bind(JSON.stringify(P), nowIso(), day).run();
    await audit("magazine.pic", "magazine", day, { id, how: b.remove ? "remove" : b.reset ? "reset" : b.find ? "find" : "set" });
    return json({ ok: true, pic: P[id] || null }, 200, { "cache-control": "no-store" });
  }
  if (row.status === "published") return err("This issue is already out.");
  const touch = (sql, ...v) => env.DB.prepare(`UPDATE magazine_issues SET ${sql}, touched=1, updated_at=? WHERE id=?`).bind(...v, nowIso(), day).run();
  if (action === "lead") {
    const id = String(b.id || "");
    if (!(await env.DB.prepare("SELECT 1 FROM articles WHERE id=? AND status='published'").bind(id).first())) return err("Choose a published story.");
    const items = J(row.items, []).filter(i => i.id !== id);
    if (row.lead && row.lead !== id) { const a = await env.DB.prepare("SELECT category FROM articles WHERE id=?").bind(row.lead).first(); items.unshift({ id: row.lead, section: sectionOf(a?.category) }); }
    await touch("lead=?, items=?, cover=NULL", id, JSON.stringify(items));
  } else if (action === "remove") {
    const id = String(b.id || ""), removed = [...new Set([...J(row.removed, []), id])];
    await touch("items=?, removed=?", JSON.stringify(J(row.items, []).filter(i => i.id !== id)), JSON.stringify(removed));
  } else if (action === "add") {
    const id = String(b.id || ""), a = await env.DB.prepare("SELECT category FROM articles WHERE id=? AND status='published'").bind(id).first();
    if (!a) return err("Choose a published story.");
    const items = J(row.items, []).filter(i => i.id !== id); items.push({ id, section: sectionOf(a.category) });
    await touch("items=?, removed=?", JSON.stringify(items), JSON.stringify(J(row.removed, []).filter(x => x !== id)));
  } else if (action === "cover") {
    // The cover lines, per language, as the editor wrote them (an empty language is written at publishing).
    const c = Object.fromEntries(LANGS.map(l => { const x = b[l] || {}; return [l, { kicker: clean(x.kicker, 40), line: clean(x.line, 90), sub: clean(x.sub, 200), teasers: (Array.isArray(x.teasers) ? x.teasers : String(x.teasers || "").split("\n")).map(v => clean(v, 80)).filter(Boolean).slice(0, 5) }]; }).filter(([, x]) => x.line));
    await touch("cover=?", JSON.stringify(c));
  } else if (action === "write-cover") {
    const c = await writeCover(env, row);
    if (!c) return err("Choose the cover story first.");
    await touch("cover=?", JSON.stringify(c));
  } else if (action === "items") {
    // The stories in each section, in order (moved, reordered or removed).
    const keys = SECTIONS.map(x => x.key), want = (Array.isArray(b.items) ? b.items : []).map(i => ({ id: String(i?.id || ""), section: keys.includes(i?.section) ? i.section : "" })).filter(i => i.id && i.section && i.id !== row.lead).slice(0, 60);
    const ids = [...new Set(want.map(i => i.id))];
    const ok = ids.length ? new Set((await env.DB.prepare(`SELECT id FROM articles WHERE status='published' AND id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results.map(r => r.id)) : new Set();
    const seen = new Set(), items = want.filter(i => ok.has(i.id) && !seen.has(i.id) && seen.add(i.id));
    const gone = J(row.items, []).map(i => i.id).filter(id => !seen.has(id));
    await touch("items=?, removed=?", JSON.stringify(items), JSON.stringify([...new Set([...J(row.removed, []).filter(x => !seen.has(x)), ...gone])]));
  } else if (action === "approve" && b.undo) {
    await touch("status='draft', approved_by=NULL, approved_at=NULL");
  } else if (action === "approve") {
    await touch("status='approved', approved_by=?, approved_at=?", who, nowIso());
  } else if (action === "publish") {
    await touch("approved_by=COALESCE(approved_by,?)", who);
    await publishIssue(env, day, who);
  } else return err("Not found.", 404);
  await audit(`magazine.${action}`, "magazine", day, { id: b.id });
  return json({ ok: true }, 200, { "cache-control": "no-store" });
}
