// The site configuration at run time, available synchronously everywhere.
//
// Browser: /site.js (a plain script loaded before any module) sets window.SITE.
// Worker:  Calibrex OnAir writes the customer's site into SLOT when it builds their Worker: it
//          replaces the string "__SITE_JSON__" in the bundled script with the site as JSON text
//          (see fillWorkerSite below). Local work uses site.config.json.

import { isOn, pathOn as gatePathOn, cronOn as gateCronOn } from "./gates.js";
import { makeZone } from "./zone.js";
import { DEFAULT_SITE, mergeSite, pick, featureOn, LANGUAGES } from "./config.js";
import { resolveDesks } from "./desks.js";
import { regionModel } from "./region.js";
import LOCAL from "../../site.config.json";

export { pick, featureOn, LANGUAGES };

const SLOT = { json: "__SITE_JSON__" };
const bundled = () => { try { return SLOT.json.startsWith("{") ? JSON.parse(SLOT.json) : null; } catch { return null; } };

export const SITE = mergeSite(DEFAULT_SITE, globalThis.SITE || bundled() || LOCAL || {});

export const siteName = (lang = SITE.languages.default) => pick(SITE.name, lang);
export const DEFAULT_LANG = SITE.languages.default;
// A language's locale in the site's country ("en-NG", "bn-IN"), for dates and numbers.
export const localeOf = lang => { const c = String(SITE.region?.country || "").toUpperCase(); try { return Intl.getCanonicalLocales(`${lang}-${c}`)[0]; } catch { return LANGUAGES[lang]?.locale || lang; } };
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
// The region: home city, region and country desks, neighbours, politics words, weather places.
export const REGION = regionModel(DESK_LIST, SITE);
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

// The site's pictures: uploaded ones, or the ones drawn from its name and colours (render.js).
export const LOGO_SRC = SITE.logo?.src || "/brand/logo.svg";
export const ICON_SRC = SITE.icon?.src || "/brand/icon.svg";
export const BADGE_SRC = SITE.badge?.src || "/brand/badge.svg";
export const PROMO_SRC = SITE.promo?.src || "/brand/promo.svg";
export const JACKET_STRIP_SRC = "/brand/jacket-strip.svg";

// Names in Bengali and Hindi, for on-air text written in those languages.
export const BRAND_BN = brandWords("bn");
export const BRAND_HI = brandWords("hi");
// The site's public address without the scheme ("news.example.com"), for on-air and print lines.
export const SITE_HOST = (() => { try { return new URL(SITE.url).host; } catch { return globalThis.location?.host || ""; } })();
export const siteTagline = (lang = DEFAULT_LANG) => pick(SITE.tagline, lang);
export const siteCity = (lang = DEFAULT_LANG) => pick(SITE.region?.city, lang);

// The site's colours as plain hex, for canvas drawing and generated pictures (CSS uses the
// variables in /site.css instead).
const _rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mixHex = (a, b, t) => "#" + _rgb(a).map((v, i) => Math.round(v + (_rgb(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");
const P = SITE.palette;
export const SHADES = {
  primary: P.primary, primaryDeep: mixHex(P.primary, "#000000", 0.26), primaryBright: mixHex(P.primary, "#ffffff", 0.25),
  secondary: P.secondary, secondaryDeep: mixHex(P.secondary, "#000000", 0.45), secondaryNight: mixHex(P.secondary, "#000000", 0.8),
  accent: P.accent, accentLight: mixHex(P.accent, "#ffffff", 0.4), ink: P.ink, bg: P.bg
};

// The site's time zone (src/site/zone.js).
export const { TZ, tzLabel, tzOffset, zoned, fromZoned, zoneDay } = makeZone(SITE.region?.timezone || "UTC", SITE.region?.tzLabel || "");

// Feature switches (src/site/gates.js): whether a feature, a path or a scheduled job is on.
export const on = key => isOn(SITE, key);
export const pathOn = path => gatePathOn(SITE, path);
export const cronOn = step => gateCronOn(SITE, step);
