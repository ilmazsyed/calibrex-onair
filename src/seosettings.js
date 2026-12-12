// The site's search and sharing settings (control room → SEO & sharing), kept in D1 so the
// newsroom changes them without a rebuild:
// - titles / descriptions: the home page's title and description in search results and link
//   previews, per language (empty: the site's name, tagline and description);
// - keywords: the site's subjects, for the home page and the publisher's schema.org data;
// - google / bing / yandex: the codes from Google Search Console, Bing Webmaster Tools and
//   Yandex Webmaster (the whole <meta> tag may be pasted: the code is taken from it);
// - index: whether search engines may list the site (off: robots.txt and every page say no);
// - card / cardUrl: the share card of every page without its own: "auto" (the TV channel live
//   with the top headline, made by the app) or "custom" (a picture the newsroom uploads);
// - indexnow: new and changed stories announced to Bing, Yandex and the other IndexNow engines.
import { SITE_LANGS } from "./site/runtime.js";

const KEY = "seo:settings";
const DEFAULTS = { titles: {}, descriptions: {}, keywords: "", google: "", bing: "", yandex: "", index: true, card: "auto", cardUrl: "", indexnow: true, indexnowKey: "" };
const J = (t, d) => { try { return JSON.parse(t || ""); } catch { return d; } };
const clean = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
// A verification code, or the code inside a pasted <meta … content="…"> tag.
export const verifyCode = v => { const s = String(v || "").trim(), m = s.match(/content\s*=\s*["']([^"']+)["']/i); return (m ? m[1] : s).replace(/[^\w.:=+/-]/g, "").slice(0, 120); };
const imageRef = v => { const s = String(v || "").trim().slice(0, 1500); return /^\/(media|brand)\/[\w.?=&-]+$/.test(s) || /^https:\/\/\S+$/i.test(s) ? s : ""; };

let memo = null, memoAt = 0;
export async function seoSettings(env, fresh = false) {
  if (!fresh && memo && Date.now() - memoAt < 60e3) return memo;
  const r = env.DB ? await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(KEY).first().catch(() => null) : null;
  const s = { ...DEFAULTS, ...J(r?.value, {}) };
  memo = s; memoAt = Date.now();
  return s;
}
export async function saveSeo(env, b = {}) {
  const cur = await seoSettings(env, true);
  const perLang = (src, n) => Object.fromEntries(SITE_LANGS.map(l => [l, clean(src?.[l], n)]).filter(([, v]) => v));
  const next = {
    ...cur,
    titles: b.titles !== undefined ? perLang(b.titles, 70) : cur.titles,
    descriptions: b.descriptions !== undefined ? perLang(b.descriptions, 170) : cur.descriptions,
    keywords: b.keywords !== undefined ? String(b.keywords || "").split(/[,\n]/).map(k => clean(k, 40)).filter(Boolean).slice(0, 20).join(", ") : cur.keywords,
    google: b.google !== undefined ? verifyCode(b.google) : cur.google,
    bing: b.bing !== undefined ? verifyCode(b.bing) : cur.bing,
    yandex: b.yandex !== undefined ? verifyCode(b.yandex) : cur.yandex,
    index: b.index !== undefined ? !!b.index : cur.index,
    card: b.card === "custom" || b.card === "auto" ? b.card : cur.card,
    cardUrl: b.cardUrl !== undefined ? imageRef(b.cardUrl) : cur.cardUrl,
    indexnow: b.indexnow !== undefined ? !!b.indexnow : cur.indexnow
  };
  if (next.card === "custom" && !next.cardUrl) next.card = "auto";
  if (!next.indexnowKey) next.indexnowKey = crypto.randomUUID().replace(/-/g, "");
  await env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(KEY, JSON.stringify(next)).run();
  memo = next; memoAt = Date.now();
  return next;
}
// The key IndexNow checks at /indexnow.txt (made the first time it is needed).
export async function indexNowKey(env) {
  const s = await seoSettings(env);
  return s.indexnowKey || (await saveSeo(env, {})).indexnowKey;
}
// The custom share card, when the newsroom chose one.
export const customCard = s => s.card === "custom" && s.cardUrl ? s.cardUrl : "";
