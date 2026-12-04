// The site's region, from its desks and site.region: which desk is the home city, the home
// region and the country, the neighbours it follows closely, the words that mark a political
// story, and the places it shows the weather for. The channel's running order, the bulletins'
// segments, the e-paper's pages, the AVO desk's quotas and the weather all read this, so no place
// is written into the code.
//
// Runs in Node, the browser and the Worker.

import { pick } from "./config.js";
import { WORLD_PLACES, PRESET_PLACES } from "./gazetteer.js";

// A story's desk key (src/labels.js): where it is from, as the running order sees it.
export const DK_KEYS = ["city", "region", "country", "near", "world", "sports", "business", "other"];
// Keys stored before the region was read from the site.
const OLD_DK = { kolkata: "city", bengal: "region", india: "country", bangladesh: "near" };
export const normDk = k => OLD_DK[k] || (DK_KEYS.includes(k) ? k : "other");
// The AVO desk's region quotas: home (city and region), the country, the neighbours, the world.
export const AVO_REGIONS = ["home", "country", "near", "world"];
const OLD_REGION = { bengal: "home", india: "country", neighbours: "near" };
export const normRegion = r => OLD_REGION[r] || (AVO_REGIONS.includes(r) ? r : "home");
// The bulletins' segments that were named after a place.
const OLD_SEG = { kolkata10: "home10", bangladesh: "near" };
export const normSeg = s => OLD_SEG[s] || s;

// Plain words that mark a political story in any of the three languages; a site and its desks
// add their own (party and leader names: desks' `politics`, site.region.politics).
const POLITICS_WORDS = ["রাজনীতি", "রাজনৈতিক", "মুখ্যমন্ত্রী", "মন্ত্রী", "প্রধানমন্ত্রী", "বিধায়ক", "সাংসদ", "বিধানসভা", "লোকসভা", "রাজ্যসভা", "সংসদ",
  "নির্বাচন", "উপনির্বাচন", "ভোট", "প্রার্থী", "রাজ্যপাল", "পঞ্চায়েত", "কাউন্সিলর", "দলবদল",
  "राजनीति", "राजनीतिक", "मुख्यमंत्री", "मंत्री", "प्रधानमंत्री", "विधायक", "सांसद", "विधानसभा", "लोकसभा", "राज्यसभा", "संसद", "चुनाव", "उपचुनाव", "राज्यपाल",
  "politic", "election", "by-election", "minister", "assembly", "parliament", "governor", "senator", "senate", "lawmaker", "legislat"];

const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const nf = t => String(t || "").normalize("NFC");
// Words that start where a match starts (any script).
const wordsRe = words => {
  const w = [...new Set(words.map(x => nf(x).trim()).filter(Boolean))].sort((a, b) => b.length - a.length).map(escRe);
  return w.length ? new RegExp(`(?<![\\p{L}\\p{M}])(?:${w.join("|")})`, "iu") : null;
};

export function regionModel(desks, site = {}) {
  const region = site.region || {};
  const places = desks.filter(d => d.kind === "place").sort((a, b) => a.order - b.order);
  const at = level => places.filter(d => d.level === level);
  const city = at("city")[0] || null, home = at("region")[0] || null, country = at("country")[0] || null;
  const world = places.find(d => d.fallback) || at("world")[0] || null;
  const byCat = new Map(desks.map(d => [String(d.category).toLowerCase(), d]));
  const politics = wordsRe([...POLITICS_WORDS, ...desks.flatMap(d => d.politics || []), ...(region.politics || [])]);
  const near = region.near?.keywords?.length ? wordsRe(region.near.keywords) : null;
  const isPolitics = text => Boolean(politics) && politics.test(nf(text));

  // The desk key: a subject desk by its beat, a place desk by its level; a story about the
  // neighbours the site follows is "near" wherever it was filed.
  function deskKey(category = "", text = "") {
    const d = byCat.get(String(category).toLowerCase());
    if (d?.kind === "subject" && /^sports?$/.test(d.beat)) return "sports";
    if (d?.kind === "subject" && d.beat === "business") return "business";
    if (near && near.test(nf(text))) return "near";
    if (d?.kind !== "place") return "other";
    if (d.level === "city") return "city";
    if (d.level === "region") return "region";
    if (d.level === "country" || d.level === "diaspora") return "country";
    return "world";
  }
  // The bulletins' order: the region's politics first, then the city's, the country's; then the
  // region, the city and the country; then the world, sport, entertainment, lifestyle and the rest.
  function bulletinRank(category = "", text = "") {
    const pol = isPolitics(text), dk = deskKey(category, text), beat = byCat.get(String(category).toLowerCase())?.beat;
    if (dk === "region") return pol ? 0 : 3;
    if (dk === "city") return pol ? 1 : 4;
    if (dk === "country") return pol ? 2 : 5;
    if (dk === "world" || dk === "near") return 6;
    if (dk === "sports") return 7;
    if (beat === "entertainment") return 8;
    if (beat === "lifestyle") return 9;
    return 10;
  }

  // Names for the keys, per language: the desks' own names.
  const deskName = (d, lang) => d ? pick(d.name, lang) : "";
  const nearName = lang => pick(region.near?.name, lang) || { bn: "পড়শি দেশ", hi: "पड़ोसी देश" }[lang] || "Neighbours";
  const homeName = lang => deskName(city || home || country, lang) || pick(region.city, lang) || "";
  function keyName(key, lang = "en") {
    const fixed = { sports: { en: "Sports", bn: "খেলা", hi: "खेल" }, business: { en: "Business", bn: "ব্যবসা", hi: "कारोबार" }, other: { en: "Other", bn: "অন্যান্য", hi: "अन्य" } }[key];
    if (fixed) return pick(fixed, lang);
    if (key === "near") return nearName(lang);
    const d = { city, region: home, country, world }[key];
    return deskName(d, lang) || pick({ city: { en: "City", bn: "শহর", hi: "शहर" }, region: { en: "Region", bn: "রাজ্য", hi: "राज्य" }, country: { en: "Country", bn: "দেশ", hi: "देश" }, world: { en: "World", bn: "বিশ্ব", hi: "दुनिया" } }[key], lang);
  }
  // The home desks (city and region), and the country desks (country and diaspora).
  const homeDesks = [city, ...at("city").slice(1), home, ...at("region").slice(1)].filter(Boolean).map(d => d.category);
  const countryDesks = [...at("country"), ...at("diaspora")].map(d => d.category);
  // A headline set in the home city (the city desk carries every story set there).
  const cityRe = city?.area || city?.re || null;
  const inCity = text => Boolean(cityRe) && new RegExp(nf(cityRe.source), cityRe.flags.replace("g", "")).test(nf(text));

  // Weather places: site.region.weather [{ name: {en, bn, hi}, lat, lon, home }]. The first is the
  // site's own city (the header and the ticker); `home` places make the regional board, the rest
  // the country's.
  const weather = (region.weather || []).filter(p => Number.isFinite(+p.lat) && Number.isFinite(+p.lon))
    .map((p, i) => ({ en: pick(p.name, "en"), bn: pick(p.name, "bn"), hi: pick(p.name, "hi"), lat: +p.lat, lon: +p.lon, zone: p.home === false ? "country" : "home" }));

  // Places for the story-of-the-hour map: the site's own, its desks' presets', then the world's
  // ([names "a|b", lat, lon], the first name shown).
  const own = p => [[...new Set(typeof p.name === "string" ? [p.name] : Object.values(p.name || {}))].filter(Boolean).join("|"), +p.lat, +p.lon];
  const mapPlaces = [...(region.places || []), ...(region.weather || [])].map(own).filter(p => p[0] && Number.isFinite(p[1]) && Number.isFinite(p[2]))
    .concat(desks.flatMap(d => PRESET_PLACES[d.preset || d.slug] || []), WORLD_PLACES);

  return { places: mapPlaces, city, home, country, world, near, isPolitics, deskKey, bulletinRank, keyName, nearName, homeName, homeDesks, countryDesks, inCity, weather };
}
