// The site configuration: everything that makes one customer's app theirs.
//
// Calibrex OnAir writes one of these for each customer (name, logo, palette, fonts, layout,
// desks, languages, features, legal details) and ships it with the core build as /site.json,
// /site.js and /site.css (see render.js). The core code never names a brand: it reads this.
//
// Runs in Node (OnAir console, Vite build), in the browser and in the Worker: no imports but the
// other site modules.

import { marketErrors } from "./exchanges.js";

export const SITE_SCHEMA_VERSION = 1;

// Languages the core has interface dictionaries for. English is the key language.
export const LANGUAGES = {
  en: { name: "English", native: "English", locale: "en-IN", digits: "latn" },
  bn: { name: "Bengali", native: "বাংলা", locale: "bn-IN", digits: "beng" },
  hi: { name: "Hindi", native: "हिन्दी", locale: "hi-IN", digits: "latn" }
};

// Every feature the core can switch on or off. OnAir shows these as the customer's choices.
export const FEATURES = {
  // Publishing
  articles: { group: "publishing", label: "Articles and CMS", always: true },
  wire: { group: "publishing", label: "Wire desk (AI rewrites from approved outlets)", needs: ["GEMINI_API_KEY"] },
  briefs: { group: "publishing", label: "Short briefs", needs: ["GEMINI_API_KEY"] },
  liveCoverage: { group: "publishing", label: "Live coverage pages" },
  explainers: { group: "publishing", label: "Explainers" },
  epaper: { group: "publishing", label: "E-paper" },
  magazine: { group: "publishing", label: "Daily magazine (a cover and the day's stories, desk by desk)" },
  editions: { group: "publishing", label: "Editions (long reads by the site's writers, with a newsletter link)" },
  listen: { group: "publishing", label: "Listen (text to speech)", needs: ["GOOGLE_TTS_API_KEY"] },
  push: { group: "publishing", label: "Push alerts" },
  community: { group: "publishing", label: "Community and comments" },
  events: { group: "publishing", label: "Events" },
  wix: { group: "publishing", label: "Import from a Wix blog" },
  // Television
  tvHorizontal: { group: "tv", label: "TV channel, horizontal (16:9)", needs: ["YOUTUBE_API_KEY"] },
  tvVertical: { group: "tv", label: "TV channel, vertical (9:16)", needs: ["YOUTUBE_API_KEY"] },
  producer: { group: "tv", label: "Bulletin producer and rundowns" },
  pcr: { group: "tv", label: "PCR (vision mixer)" },
  studio: { group: "tv", label: "Live studio (guests by link)" },
  prompter: { group: "tv", label: "Teleprompter" },
  library: { group: "tv", label: "Video library and clips", needs: ["R2"] },
  ads: { group: "tv", label: "Ad box and sponsor rotation" },
  // (on the site as the Markets page; on the TV, when there is a channel, as the market update)
  markets: { group: "publishing", label: "Markets (the site's exchange, commodities, currencies)" }
};

// The two starting styles. Each is only a starting point: every value can be changed.
export const STYLES = {
  publishing: {
    label: "Publishing first",
    features: ["articles", "wire", "briefs", "liveCoverage", "explainers", "listen", "push", "community", "events"],
    layout: { home: "river", header: "bar", cards: "flat", radius: 6, density: "airy" }
  },
  tv: {
    label: "TV first",
    features: ["articles", "wire", "briefs", "liveCoverage", "listen", "push", "tvHorizontal", "tvVertical", "producer", "pcr", "prompter", "ads", "markets"],
    layout: { home: "stage", header: "dock", cards: "glass", radius: 16, density: "compact" }
  },
  magazine: {
    label: "Magazine first",
    features: ["articles", "wire", "briefs", "explainers", "listen", "push", "magazine", "editions", "epaper", "community"],
    layout: { home: "magazine", header: "centered", cards: "shadow", radius: 4, density: "airy" }
  },
  regional: {
    label: "Regional daily",
    features: ["articles", "wire", "briefs", "liveCoverage", "push", "epaper", "events", "community", "markets"],
    layout: { home: "broadsheet", header: "split", cards: "rule", radius: 2, density: "compact" }
  },
  digital: {
    label: "Digital only",
    features: ["articles", "wire", "briefs", "liveCoverage", "explainers", "listen", "push", "tvVertical"],
    layout: { home: "list", header: "plain", cards: "tint", radius: 12, density: "compact" }
  }
};

// Layout choices. Combined with palette, fonts and the on-air look these keep every app distinct.
export const LAYOUTS = {
  home: ["stage", "river", "grid", "magazine", "broadsheet", "list"],
  header: ["dock", "bar", "centered", "split", "plain"],
  cards: ["glass", "flat", "outline", "shadow", "rule", "tint"],
  density: ["compact", "airy"],
  // How the brand colour is laid on bands, buttons and on-air tags: flat, or a gradient from the
  // brand colour into the second colour.
  fill: ["solid", "gradient"],
  jacket: ["glass", "solid", "slant", "minimal", "bold", "pill"],
  ticker: ["band", "split", "crawl", "bold"],
  background: ["dots", "lines", "plain", "gradient", "grid", "studio"],
  // The channel's theme: its moving studio background, its scene changes and the mood of its
  // built-in music (src/tvlook.css, src/engine.js MOOD). "daily" is the general news look.
  genre: ["daily", "business", "sports", "religious", "lifestyle", "entertainment", "world", "defence", "politics", "technology"]
};
// What each channel theme is called in the console.
export const GENRE_NAMES = { daily: "Daily news", business: "Business news", sports: "Sports news", religious: "Religious and devotional", lifestyle: "Lifestyle", entertainment: "Entertainment and films", world: "World news", defence: "Defence news", politics: "Politics", technology: "Technology" };
// The look readers first see (they can still switch light and dark themselves).
export const THEMES = ["light", "dark"];
// Which of those are the on-air look (site.onair); the rest are the reader's (site.layout).
export const ONAIR_LOOK = ["jacket", "ticker", "background", "genre"];

// Starting palettes for the wizard. Every one reads well (render.js paletteWarnings is empty for
// each; tests/theme.test.mjs). A customer can start from one and change any colour.
export const PALETTES = {
  cobalt: { name: "Cobalt", primary: "#1F4FD1", secondary: "#14306F", accent: "#F2B705", ink: "#101114", bg: "#FFFFFF" },
  crimson: { name: "Crimson", primary: "#C8102E", secondary: "#5B0E1A", accent: "#E0A526", ink: "#141414", bg: "#FFFFFF" },
  forest: { name: "Forest", primary: "#0E7A43", secondary: "#0B3D26", accent: "#E2B33C", ink: "#0F1512", bg: "#FFFFFF" },
  teal: { name: "Teal", primary: "#007C89", secondary: "#08343B", accent: "#FF8A3D", ink: "#0E1416", bg: "#FFFFFF" },
  plum: { name: "Plum", primary: "#6B2FA3", secondary: "#2E1247", accent: "#F4B740", ink: "#151218", bg: "#FFFFFF" },
  ember: { name: "Ember", primary: "#C2410C", secondary: "#431407", accent: "#0E7490", ink: "#18120F", bg: "#FFFBF7" },
  graphite: { name: "Graphite", primary: "#2B2F36", secondary: "#0B0D10", accent: "#E5484D", ink: "#0B0D10", bg: "#FFFFFF" },
  newsprint: { name: "Newsprint", primary: "#9E1B1B", secondary: "#1D1D1D", accent: "#B8860B", ink: "#1A1A1A", bg: "#FBF8F1" },
  royal: { name: "Royal and gold", primary: "#3B2DB3", secondary: "#1A1458", accent: "#E8B10E", ink: "#121124", bg: "#FFFFFF" },
  ocean: { name: "Ocean", primary: "#0369A1", secondary: "#0B2E4A", accent: "#14B8A6", ink: "#0B1620", bg: "#FFFFFF" },
  sunset: { name: "Sunset", primary: "#DB2777", secondary: "#4A0D2E", accent: "#F59E0B", ink: "#1A0E14", bg: "#FFFFFF" },
  saffron: { name: "Saffron and navy", primary: "#C2560C", secondary: "#12234A", accent: "#138808", ink: "#14161C", bg: "#FFFFFF" },
  rose: { name: "Rose", primary: "#BE123C", secondary: "#3F0A17", accent: "#F4A261", ink: "#1A1013", bg: "#FFF9FA" },
  olive: { name: "Olive", primary: "#4D7C0F", secondary: "#1F2E07", accent: "#D97706", ink: "#13170D", bg: "#FBFBF6" },
  slate: { name: "Slate and lime", primary: "#334155", secondary: "#0F172A", accent: "#84CC16", ink: "#0F172A", bg: "#FFFFFF" },
  coral: { name: "Coral and teal", primary: "#D9461F", secondary: "#1B4D56", accent: "#2EC4B6", ink: "#14191A", bg: "#FFFFFF" }
};

// Font families the core is tested with (all Google Fonts, free). Latin headline and body faces,
// and for each other script the faces that carry it. A site may name another Google font: the name
// is checked only for safe characters (validateSite).
export const FONT_CHOICES = {
  headline: ["Noto Serif", "Merriweather", "Playfair Display", "Lora", "Source Serif 4", "DM Serif Display", "Roboto Slab", "Libre Baskerville"],
  body: ["Inter", "Noto Sans", "Roboto", "Source Sans 3", "IBM Plex Sans", "Work Sans", "Open Sans", "Lato"],
  display: ["Montserrat", "Oswald", "Archivo", "Barlow Condensed", "Bebas Neue", "Anton", "Poppins", "Rubik"],
  bn: { headline: ["Noto Serif Bengali", "Tiro Bangla"], body: ["Noto Sans Bengali", "Hind Siliguri", "Anek Bangla", "Baloo Da 2"] },
  hi: { headline: ["Noto Serif Devanagari", "Tiro Devanagari Hindi"], body: ["Noto Sans Devanagari", "Hind", "Mukta", "Anek Devanagari"] }
};
const FONT_NAME = /^[A-Za-z0-9][A-Za-z0-9 ]{1,48}$/;

// A neutral site: what a fresh build shows before OnAir writes the customer's own.
export const DEFAULT_SITE = {
  schema: SITE_SCHEMA_VERSION,
  id: "demo",
  style: "tv",
  name: { en: "OnAir Demo News", bn: "অনএয়ার ডেমো নিউজ", hi: "ऑनएयर डेमो न्यूज़" },
  short: { en: "OnAir Demo", bn: "ডেমো", hi: "डेमो" },
  tagline: { en: "News you can watch, hear and read", bn: "খবর দেখুন, শুনুন, পড়ুন", hi: "ख़बर देखें, सुनें, पढ़ें" },
  description: { en: "The latest news, live coverage and alerts.", bn: "সর্বশেষ খবর, লাইভ কভারেজ আর অ্যালার্ট।", hi: "ताज़ा ख़बरें, लाइव कवरेज और अलर्ट।" },
  owner: "OnAir Demo",
  editor: "",
  poweredBy: "Calibrex OnAir",
  url: "",
  languages: { default: "en", enabled: ["en", "bn", "hi"] },
  // The region (src/site/region.js): the country, time zone and home city; `near`, the neighbours
  // the site follows closely ({ name: {en, bn, hi}, keywords }); `politics`, party and leader
  // names that mark a political story; `weather`, the places it shows the weather for
  // ([{ name: {en, bn, hi}, lat, lon, home }], the first is the site's own city; home: false puts
  // a place on the country's board); `places`, more places a story may name, for the TV's maps
  // ([{ name: {en, bn, hi}, lat, lon }]; the desk presets bring their region's own).
  region: { country: "IN", timezone: "Asia/Kolkata", city: "", near: null, politics: [], weather: [], places: [] },
  // The TV's market board (src/site/exchanges.js): null follows the country's exchange (India,
  // the United States, the United Kingdom) or the world board in its currency; { exchange,
  // currency, fx, indices, stocks, hours, tz } picks a preset and changes any part of it.
  market: null,
  // Desks (each may carry its own colour, color: "#rrggbb", for its section on the site): a preset by slug (src/site/desks.js), or the customer's own: { slug, name, kind:
  // "place"|"subject", keywords, and for the wire desk's filing (src/site/filing.js) level:
  // "city"|"region"|"country"|"world"|"diaspora", within: <slug>, area: [place names], about }.
  desks: [
    { slug: "india", name: { en: "India", bn: "ভারত", hi: "भारत" } },
    { slug: "world", name: { en: "World", bn: "বিশ্ব", hi: "दुनिया" } },
    { slug: "business", name: { en: "Business", bn: "ব্যবসা", hi: "कारोबार" } },
    { slug: "sport", name: { en: "Sport", bn: "খেলা", hi: "खेल" } }
  ],
  palette: {
    primary: "#1F4FD1",   // the brand colour: buttons, live, breaking
    secondary: "#14306F", // the second colour: on-air frames, bands
    accent: "#F2B705",    // thin accents only
    ink: "#101114",
    bg: "#FFFFFF"
  },
  fonts: {
    headline: "Noto Serif",  // story headlines
    body: "Inter",           // interface and story text
    display: "Montserrat",   // caps, on-air straps
    // Extra families per script, added after the main ones (e.g. Bengali needs its own).
    scripts: { bn: { headline: "Noto Serif Bengali", body: "Hind Siliguri" }, hi: { headline: "Noto Serif Devanagari", body: "Hind" } }
  },
  layout: { home: "stage", header: "dock", cards: "glass", radius: 16, density: "compact", fill: "solid", theme: "light" },
  onair: { jacket: "glass", ticker: "band", background: "dots", genre: "daily" },
  // The two TV channels' names; empty uses "<short> TV" and "<short> Shorts" in each language.
  tv: { horizontal: {}, vertical: {} },
  logo: null,  // { src, width, height, alt } — null draws a wordmark from the name
  icon: null,  // square app icon (PNG); null draws one from the name
  badge: null, // upright logo for TV bugs, cards and jackets { src, width, height }; null draws one
  promo: null, // a wide picture for the TV promo cards (a studio, a skyline); null draws one
  social: { x: "", youtube: "", facebook: "", instagram: "", newsletter: "" },  // newsletter: where readers subscribe to the editions
  contact: { email: "", phone: "", address: "" },
  legal: {
    entity: "",
    grievanceOfficer: { name: "", email: "" },
    country: "IN"
  },
  // The demo has every feature on, so the whole core can be seen and tested; a customer's site
  // starts from its style's list (STYLES) and OnAir's choices.
  features: Object.fromEntries(Object.keys(FEATURES).map(k => [k, true])),
  // House writing style per language, for the wire desk, briefs, explainers and the e-paper:
  // { bn: "rules…" or ["rule", …], en: …, hi: … }. A language left out uses the plain default
  // (src/site/writing.js).
  writing: {},
  // Seeds for the Editorial Charter (src/charter.js): facts that must never be wrong and
  // corrections applied to everything written ({ find, replace, unless }); the owner edits them.
  charter: { facts: [], corrections: [] }
};

const isObj = v => v && typeof v === "object" && !Array.isArray(v);

// Deep merge: arrays and plain values in `over` replace those in `base`.
export function mergeSite(base, over) {
  if (!isObj(over)) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = isObj(v) && isObj(base[k]) ? mergeSite(base[k], v) : v;
  return out;
}

// A full, checked site from whatever OnAir (or a test) supplies.
export function resolveSite(input = {}) {
  const site = mergeSite(DEFAULT_SITE, input);
  const errors = validateSite(site);
  if (errors.length) throw new Error("Site configuration: " + errors.join("; "));
  return site;
}

const HEX = /^#[0-9a-f]{6}$/i;

export function validateSite(site) {
  const errors = [];
  if (!site.name?.en?.trim()) errors.push("name.en is required");
  // Names go straight into pages: no markup characters.
  for (const k of ["name", "short", "tagline"]) for (const [l, v] of Object.entries(site[k] || {})) if (/[<>"`{}]/.test(v || "")) errors.push(`${k}.${l} must not contain < > " \` { or }`);
  if (!LANGUAGES[site.languages?.default]) errors.push("languages.default must be one of " + Object.keys(LANGUAGES).join(", "));
  for (const l of site.languages?.enabled || []) if (!LANGUAGES[l]) errors.push(`unknown language ${l}`);
  if (!site.languages?.enabled?.includes(site.languages?.default)) errors.push("the default language must be enabled");
  for (const k of ["primary", "secondary", "accent", "ink", "bg"]) if (!HEX.test(site.palette?.[k] || "")) errors.push(`palette.${k} must be a #rrggbb colour`);
  for (const [k, choices] of Object.entries(LAYOUTS)) {
    const v = ONAIR_LOOK.includes(k) ? site.onair?.[k] : site.layout?.[k];
    if (v != null && !choices.includes(v)) errors.push(`${k} must be one of ${choices.join(", ")}`);
  }
  const r = site.layout?.radius;
  if (r != null && !(Number.isFinite(Number(r)) && Number(r) >= 0 && Number(r) <= 32)) errors.push("layout.radius must be a number of pixels from 0 to 32");
  // Font names go into the site's CSS: letters, digits and spaces only.
  for (const k of ["headline", "body", "display"]) if (site.fonts?.[k] != null && !FONT_NAME.test(site.fonts[k])) errors.push(`fonts.${k} must be a font name (letters, digits and spaces)`);
  for (const [l, s] of Object.entries(site.fonts?.scripts || {})) for (const [k, v] of Object.entries(s || {})) if (!FONT_NAME.test(v || "")) errors.push(`fonts.scripts.${l}.${k} must be a font name (letters, digits and spaces)`);
  if (!Array.isArray(site.desks) || !site.desks.length) errors.push("at least one desk is needed");
  for (const d of site.desks || []) if (!/^[a-z0-9-]{2,32}$/.test(d.slug || "")) errors.push(`desk slug "${d.slug}" must be 2–32 lowercase letters, digits or hyphens`);
  for (const d of site.desks || []) if (d.color != null && d.color !== "" && !HEX.test(d.color)) errors.push(`desk ${d.slug}: color must be a #rrggbb colour`);
  if (site.layout?.theme != null && !THEMES.includes(site.layout.theme)) errors.push(`theme must be one of ${THEMES.join(", ")}`);
  for (const k of Object.keys(site.features || {})) if (!FEATURES[k]) errors.push(`unknown feature ${k}`);
  errors.push(...marketErrors(site.market));
  return errors;
}

// The text in a language, falling back to English.
export const pick = (value, lang = "en") => (isObj(value) ? value[lang] || value.en || "" : value || "");

export const featureOn = (site, key) => Boolean(FEATURES[key]?.always || site?.features?.[key]);

// The secrets and switches a site needs from its customer, from the features chosen.
export function requiredKeys(site) {
  const keys = new Set();
  for (const [k, f] of Object.entries(FEATURES)) if (featureOn(site, k)) for (const n of f.needs || []) keys.add(n);
  return [...keys];
}
