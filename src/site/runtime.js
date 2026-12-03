// The site configuration at run time, available synchronously everywhere.
//
// Browser: /site.js (a plain script loaded before any module) sets window.SITE.
// Worker:  Calibrex OnAir writes the customer's site into SLOT when it builds their Worker: it
//          replaces the string "__SITE_JSON__" in the bundled script with the site as JSON text
//          (see fillWorkerSite below). Local work uses site.config.json.

import { DEFAULT_SITE, mergeSite, pick, featureOn, LANGUAGES } from "./config.js";
import { resolveDesks } from "./desks.js";
import LOCAL from "../../site.config.json";

export { pick, featureOn, LANGUAGES };

const SLOT = { json: "__SITE_JSON__" };
const bundled = () => { try { return SLOT.json.startsWith("{") ? JSON.parse(SLOT.json) : null; } catch { return null; } };

export const SITE = mergeSite(DEFAULT_SITE, globalThis.SITE || bundled() || LOCAL || {});

export const siteName = (lang = SITE.languages.default) => pick(SITE.name, lang);
export const DEFAULT_LANG = SITE.languages.default;
export const SITE_LANGS = SITE.languages.enabled;
// The default language lives at the bare addresses; every other enabled language under /<code>/.
export const PREFIXED_LANGS = SITE_LANGS.filter(l => l !== DEFAULT_LANG);
export const LANG_PREFIX = new RegExp(`^/(${PREFIXED_LANGS.join("|") || "-none-"})(?=/|$)`);
export const LANG_PREFIX_SLASH = new RegExp(`^/(${PREFIXED_LANGS.join("|") || "-none-"})/`);

// Desks: the configured ones, complete (src/site/desks.js). A story's category is its desk's
// English name; addresses use the slug.
export const DESK_LIST = resolveDesks(SITE.desks);
export const DESK_CATEGORIES = DESK_LIST.map(d => d.category);
export const DESK_SLUGS = Object.fromEntries(DESK_LIST.map(d => [d.category, d.slug]));
export const DESK_NAMES = Object.fromEntries(Object.keys(LANGUAGES).map(l => [l, Object.fromEntries(DESK_LIST.map(d => [d.category, pick(d.name, l)]))]));
export const FIRST_DESK = DESK_LIST[0].category;
export const FALLBACK_SLUG = (DESK_LIST.find(d => d.fallback) || DESK_LIST[DESK_LIST.length - 1]).slug;
export const deskBySlug = slug => DESK_LIST.find(d => d.slug === slug);
export const deskByCategory = cat => DESK_LIST.find(d => d.category === cat);
export const deskName = (cat, lang) => DESK_NAMES[lang]?.[cat] || cat;

// The site's names in a language, for interface text. The dictionaries (src/i18n/*.js) write
// them as {name}, {short}, {tv} and {shorts}; the code writes the English names (BRAND_EN).
const TV_WORD = { en: "TV", bn: "টিভি", hi: "टीवी" }, SHORTS_WORD = { en: "Shorts", bn: "শর্টস", hi: "शॉर्ट्स" };
export function brandWords(lang = DEFAULT_LANG) {
  const name = pick(SITE.name, lang), short = pick(SITE.short, lang) || name;
  return {
    name, short,
    tv: pick(SITE.tv?.horizontal, lang) || `${short} ${TV_WORD[lang] || "TV"}`,
    shorts: pick(SITE.tv?.vertical, lang) || `${short} ${SHORTS_WORD[lang] || "Shorts"}`
  };
}
export const BRAND_EN = brandWords("en");
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// "{short}" → the name in that language.
export const fillBrand = (text, words) => String(text).replace(/\{(name|short|tv|shorts)\}/g, (_, k) => words[k]);
// A dictionary pattern written with \{short\} etc. → one that matches the English names.
export const brandPattern = re => new RegExp(re.source.replace(/\\\{(name|short|tv|shorts)\\\}/g, (_, k) => escRe(BRAND_EN[k])), re.flags);
