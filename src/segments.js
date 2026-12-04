// The channel's segments and its programming clock (src/engine.js plays them).
//
// Bulletins at :00, :15, :30 and :45, each when the item on air ends (a video is never cut): the
// region's politics first, then the city's, the country's, then the region, the city, the country,
// the world, sports, entertainment, lifestyle (src/labels.js bulletinRank), from the last thirty minutes. The
// :00 and :30 bulletins are followed by the weather and the markets; the :15 and :45 ones by a desk
// segment (slot c: sports, entertainment, world, lifestyle, by time of day). No two segments run
// back to back. Each half-hour also has two segment slots (eight and twenty-two minutes in) on top
// of the bulletins; which segment fills a slot depends on the time of day:
//   morning 6–10   the city, the home desks' ten       (the city and the commute)
//   day 10–17      the neighbours' desk (or the world) / the city, numbers / the home ten
//   prime 17–23    story of the hour, the home ten / numbers
//   late 23–6      আজকের দিনে, সংখ্যায় আজ
// A slot's list rotates half-hour by half-hour; a segment with nothing to show gives way to the next
// one that has. The control room can change any daypart (Scheduler › Programming clock).
//
// Everything is built from what the channel already has: the wire's stories (last twelve hours),
// their pictures (src/bulletinimg.js), the newsreader's lines where the bulletin has one, the
// weather, and Bengali Wikipedia's "on this day" page for আজকের দিনে (fetched once a day).
import { sentencesIn } from "./sentences.js";
import { labelsOf } from "./labels.js";
import { BRAND_EN, zoned, REGION, DESK_LIST, DEFAULT_LANG } from "./site/runtime.js";
import { normSeg } from "./site/region.js";
import { OA, oa3, oaDigits, oaNum, OA_UNITS, OA_MONTHS } from "./site/onair.js";

// The segments' names on air. Two are named from the site's region: the home desks' ten (its city
// or region desk's name) and the neighbours' desk (only when the site follows neighbours).
export const SEG_NAMES = {
  city: oa3("শহরের খবর", "City News", "शहर की ख़बरें"),
  home10: `${REGION.homeName(OA) || oa3("শহর ও রাজ্য", "Home", "शहर और राज्य")} ${oaDigits(10)}`,
  ...(REGION.near ? { near: oa3(`${REGION.nearName("bn")} ডেস্ক`, `${REGION.nearName("en")} Desk`, `${REGION.nearName("hi")} डेस्क`) } : {}),
  world: oa3("এক মিনিটে বিশ্ব", "World in a Minute", "एक मिनट में दुनिया"), numbers: oa3("সংখ্যায় আজ", "Today in Numbers", "आज, अंकों में"),
  sports: oa3("খেলার খবর", "Sport", "खेल की ख़बरें"), onthisday: oa3("আজকের দিনে", "On This Day", "आज के दिन"),
  soth: oa3("এই ঘণ্টার বড় খবর", "Story of the Hour", "इस घंटे की बड़ी ख़बर"), entertainment: oa3("বিনোদনের খবর", "Entertainment", "मनोरंजन की ख़बरें"),
  lifestyle: oa3("জীবনধারা", "Lifestyle", "जीवनशैली")
};
// Slots a (:08 and :38) and b (:22 and :52) rotate half-hour by half-hour; slot c follows the
// quick bulletins at :15 and :45 with the desk segments (sports, entertainment, world, lifestyle),
// a fixed turn for each quarter so the promos can say when each one plays.
export const CLOCK_DEFAULT = {
  morning: { from: 6, a: ["city"], b: ["home10"], c: ["lifestyle", "sports"], avoEvery: 3 },
  day: { from: 10, a: [...(REGION.near ? ["near"] : ["world"]), "city"], b: ["numbers", "home10"], c: ["world", "entertainment", "lifestyle"], avoEvery: 3 },
  prime: { from: 17, a: ["soth"], b: ["home10", "numbers"], c: ["sports", "entertainment", "world"], avoEvery: 2 },
  late: { from: 23, a: ["onthisday"], b: ["numbers"], c: ["entertainment", "world"], avoEvery: 4 }
};
export const SLOT_MINUTES = { a: 8, b: 22, c: 15 };
// The clock as the control room set it (each daypart's slot lists and AVO rhythm), on the defaults.
export function clockOf(s) {
  const out = structuredClone(CLOCK_DEFAULT), c = s.clock || {};
  for (const [k, d] of Object.entries(out)) {
    const x = c[k] || {}, ok = v => Array.isArray(v) ? v.map(normSeg).filter(n => SEG_NAMES[n]).slice(0, 4) : null;
    if (ok(x.a)?.length) d.a = ok(x.a);
    if (ok(x.b)?.length) d.b = ok(x.b);
    if (ok(x.c)?.length) d.c = ok(x.c);
    if (Number.isFinite(+x.avoEvery)) d.avoEvery = Math.max(1, Math.min(8, Math.round(+x.avoEvery)));
  }
  return out;
}

// A figure and the unit it is counted in, in the on-air language (src/site/onair.js); a count of
// years over 150 is a date, not a figure.
const toNum = oaNum;
const UNITS = OA === "bn" ? `${OA_UNITS}|টি` : OA_UNITS;
const YEARS = /^(বছর|years|साल|वर्ष)$/;
const FIG = new RegExp(`([০-৯0-9][০-৯0-9,.]*)\\s*(${UNITS})(?![\\p{L}\\p{M}])`, "u");
// A city-life story (the trains, the roads, the power and the water), in any of the languages.
const CITY = new RegExp([
  "মেট্রো|লোকাল ট্রেন|ট্রেন বাতিল|ট্রেন চলাচল|যানজট|ট্র্যাফিক|ট্রাফিক|বাস ধর্মঘট|বাস পরিষেবা|লোডশেডিং|বিদ্যুৎ বিভ্রাট|জল সরবরাহ|ফেরি|উড়ালপুল|রাস্তা বন্ধ|অটো|ক্যাব|বিমানবন্দর",
  "\\b(?:metro|local trains?|trains? cancelled|train services?|traffic|gridlock|jam|bus strike|bus services?|power cuts?|outage|load.?shedding|water supply|ferry|flyover|road closed|roads? closures?|airport|commuters?)\\b",
  "मेट्रो|लोकल ट्रेन|ट्रेन रद्द|जाम|ट्रैफ़िक|ट्रैफिक|बस हड़ताल|बिजली कटौती|बिजली गुल|पानी की आपूर्ति|जलापूर्ति|फ्लाईओवर|सड़क बंद|हवाई अड्डा|एयरपोर्ट"
].join("|"), "i");
const plain = t => String(t || "").replace(/<[^>]+>/g, " ").replace(/[#*_>]+/g, " ").replace(/\s+/g, " ").trim();
// The first sentence, whole (never cut with a "…"; src/sentences.js).
const firstSentence = t => sentencesIn(t)[0] || "";

// On this day: the day's page on Wikipedia in the on-air language ("১১ নভেম্বর", "November 11",
// "11 नवंबर"), its events section, three lines.
const WIKI_MONTHS = { hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितम्बर", "अक्टूबर", "नवम्बर", "दिसम्बर"] };
const dayPage = d => OA === "en" ? `${OA_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
  : `${oaDigits(d.getUTCDate())} ${(WIKI_MONTHS[OA] || OA_MONTHS)[d.getUTCMonth()]}`;
const EVENTS = /^(ঘটনা|ঘটনাবলী|ঘটনাবলি|Events|घटनाएँ|घटनाएं|घटनाएँ|प्रमुख घटनाएँ|प्रमुख घटनाएं)/;
// The events section, its sub-headings (an English page's centuries) included.
function eventsOf(text) {
  const parts = text.split(/\n(?===[^=])/), i = parts.findIndex(p => EVENTS.test(p.replace(/^==\s*/, "")));
  return i < 0 ? "" : parts[i];
}
const unwiki = t => String(t).replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "").replace(/\{\{[^{}]*\}\}/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\[https?:\S+\s([^\]]*)\]/g, "$1").replace(/'{2,}/g, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
async function onThisDay(env) {
  // (kept per language: a site that changes its main language fetches the day again)
  const d = zoned(), key = `otd:${OA}:${d.toISOString().slice(5, 10)}`;
  const have = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(key).first().catch(() => null);
  if (have) { try { const j = JSON.parse(have.value); if (j.y === d.getUTCFullYear() && (j.items.length || Date.now() - j.at < 6 * 3600e3)) return j.items; } catch { /* again */ } }
  let items = [];
  try {
    const page = dayPage(d);
    const r = await fetch(`https://${OA}.wikipedia.org/w/api.php?action=parse&format=json&prop=wikitext&redirects=1&page=${encodeURIComponent(page)}`, { headers: { "user-agent": `${BRAND_EN.short}TV/1.0 (news channel; on-this-day card)` }, signal: AbortSignal.timeout(8000) });
    const text = (await r.json())?.parse?.wikitext?.["*"] || "";
    const sec = eventsOf(text);
    for (const line of sec.split("\n")) {
      const m = line.match(/^\*+\s*(?:\[\[)?([০-৯0-9]{3,4})(?:\]\])?\s*(?:খ্রি\S*|AD|CE|ई\.?)?\s*(?:[-–—:]|\{\{snd\}\}|&ndash;)\s*(.+)$/);
      if (!m) continue;
      const y = toNum(m[1]), t = unwiki(m[2]);
      if (y >= 1000 && t.length >= 20 && t.length <= 170) items.push({ y, text: t });
    }
    // Three, spread over the centuries, the most recent first.
    items.sort((a, b) => b.y - a.y);
    if (items.length > 3) { const n = items.length; items = [items[0], items[Math.floor(n / 3)], items[Math.floor(2 * n / 3)]]; }
  } catch { items = []; }
  await env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, JSON.stringify({ y: d.getUTCFullYear(), at: Date.now(), items })).run().catch(() => {});
  return items;
}

// Places a story may name, for the story of the hour's map: the site's region (its desks'
// presets, site.region.places and its weather places) and the world (src/site/region.js).
const PLACES = REGION.places.map(([n, lat, lon]) => ({ names: n.split("|"), name: n.split("|")[0], lat, lon }));
// In the order the text names them; a place within a few kilometres of one already found (a
// town and its district) is left out.
export const placesIn = text => {
  const hits = [];
  for (const p of PLACES) { let at = Infinity; for (const n of p.names) { const m = text.match(new RegExp(`(?<![\\p{L}\\p{M}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u")); if (m && m.index < at) at = m.index; } if (at < Infinity) hits.push({ at, p }); }
  const out = [];
  for (const { p } of hits.sort((a, b) => a.at - b.at)) if (!out.some(o => o.name === p.name || Math.hypot(o.lat - p.lat, o.lon - p.lon) < 0.12)) out.push({ name: p.name, lat: p.lat, lon: p.lon });
  return out.slice(0, 3);
};
// What the story is about, for the segment's icon.
// (Bengali, English and Hindi words; English is matched in any case, src: TOPIC_RE.)
const TOPICS = [["fire", /আগুন|অগ্নিকাণ্ড|বিস্ফোরণ|দমকল|fire|blaze|explosion|blast|firefighters|आग|विस्फोट|धमाका|दमकल/], ["crash", /দুর্ঘটনা|সংঘর্ষ|লাইনচ্যুত|উল্টে|accident|crash|collision|derail\w*|overturned|हादसा|दुर्घटना|टक्कर|पटरी से उतर/], ["crime", /পুলিশ|গ্রেফতার|খুন|চুরি|ডাকাতি|অভিযুক্ত|সিবিআই|ইডি|তদন্ত|আটক|হামলা|গুলি|বোমা|জঙ্গি|police|arrest\w*|murder\w*|killed|theft|robbery|accused|CBI|ED|probe|investigation|detained|attack\w*|shot|shooting|bomb|militants?|terror\w*|पुलिस|गिरफ़्तार|गिरफ्तार|हत्या|चोरी|डकैती|आरोपी|सीबीआई|ईडी|जांच|जाँच|हिरासत|हमला|गोली|बम|आतंकी/],
  ["court", /আদালত|হাইকোর্ট|সুপ্রিম কোর্ট|বিচারপতি|মামলা|রায়|court|High Court|Supreme Court|judge|justice|verdict|case|ruling|अदालत|हाईकोर्ट|हाई कोर्ट|सुप्रीम कोर्ट|न्यायाधीश|मामला|मुक़दमा|फ़ैसला|फैसला/], ["vote", /নির্বাচন|ভোট|প্রার্থী|কমিশন|বিধানসভা|লোকসভা|elections?|polls?|votes?|voting|candidates?|Election Commission|assembly|parliament|चुनाव|वोट|मतदान|उम्मीदवार|प्रत्याशी|चुनाव आयोग|विधानसभा|लोकसभा/], ["weather", /বৃষ্টি|ঝড়|ঘূর্ণিঝড়|আবহাওয়া|তাপমাত্রা|শীত|গরম|বন্যা|নিম্নচাপ|rain\w*|storm|cyclone|weather|temperature|cold|heat\w*|floods?|depression|monsoon|बारिश|तूफ़ान|तूफान|चक्रवात|मौसम|तापमान|ठंड|गर्मी|बाढ़|मानसून/],
  ["health", /হাসপাতাল|চিকিৎসা|ডেঙ্গি|রোগী|স্বাস্থ্য|ডাক্তার|চিকিৎসক|hospital|treatment|dengue|patients?|health|doctors?|अस्पताल|इलाज|डेंगू|मरीज़|मरीज|स्वास्थ्य|डॉक्टर/], ["sport", /ম্যাচ|ক্রিকেট|ফুটবল|গোল|উইকেট|মোহনবাগান|ইস্টবেঙ্গল|টুর্নামেন্ট|match|cricket|football|goal|wickets?|tournament|league|cup|मैच|क्रिकेट|फ़ुटबॉल|फुटबॉल|गोल|विकेट|टूर्नामेंट/],
  ["faith", /পুজো|প্রতিমা|বিসর্জন|উৎসব|মন্দির|ভক্ত|ইদ(?![\p{L}\p{M}])|ইদের|মেলা|festival|temple|mosque|church|devotees|puja|Eid|fair|pilgrims?|पूजा|उत्सव|त्योहार|मंदिर|भक्त|ईद|मेला/], ["travel", /ট্রেন|মেট্রো|বাস|বিমান|উড়ান|ফেরি|রাস্তা|যান চলাচল|trains?|metro|bus|flights?|airline|ferry|road|traffic|ट्रेन|मेट्रो|बस|उड़ान|विमान|सड़क|यातायात/], ["protest", /বিক্ষোভ|ধর্মঘট|অবরোধ|মিছিল|আন্দোলন|protests?|strike|blockade|march|rally|agitation|विरोध|प्रदर्शन|हड़ताल|धरना|जुलूस|आंदोलन/],
  ["money", /টাকা|দাম(?![\p{L}\p{M}])|দামে|বাজার|শেয়ার|বাজেট|কর(?![\p{L}\p{M}])|করের|ব্যাংক|ব্যাঙ্ক|prices?|market|shares?|budget|tax\w*|banks?|economy|inflation|rupees?|dollars?|रुपये|दाम|क़ीमत|कीमत|बाज़ार|बाजार|शेयर|बजट|कर|टैक्स|बैंक/], ["school", /পরীক্ষা|স্কুল|বিশ্ববিদ্যালয়|ছাত্র|শিক্ষক|পড়ুয়া|exams?|schools?|universit\w+|students?|teachers?|परीक्षा|स्कूल|विश्वविद्यालय|छात्र|शिक्षक/], ["politics", /মন্ত্রী|সরকার|তৃণমূল|বিজেপি|সিপিএম|কংগ্রেস|দল(?![\p{L}\p{M}])|দলের|দলীয়|নেতা|minister|government|party|BJP|Congress|leader|opposition|president|prime minister|मंत्री|सरकार|भाजपा|बीजेपी|कांग्रेस|पार्टी|नेता|विपक्ष/]];
// A word must start where the match starts (so "রায়" is not found in "ইসরায়েল", nor "বাস" in "বিশ্বাস").
const atWordStart = re => new RegExp(`(?<![\\p{L}\\p{M}])(?:${re.source})(?![a-z])`, "iu");
const TOPIC_RE = TOPICS.map(([k, re]) => [k, atWordStart(re)]);
export const topicOf = text => (TOPIC_RE.find(([, re]) => re.test(text)) || ["news"])[0];
const QUOTE = /[“"‘']([^”"’']{25,170})[”"’']/;
const words = t => new Set(String(t || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(w => w.length >= 3));
// The story of the hour: the biggest story in the AVO pool of the last three hours (most outlets
// and alerts first, then the newest), with its places, a quote from the report and the earlier
// stories on the same subject (a timeline).
async function storyOfHour(env, avo) {
  const recent = (avo || []).filter(x => Date.parse(x.at) > Date.now() - 3 * 3600e3 && x.voice?.length);
  const top = (recent.length ? recent : (avo || []).filter(x => x.voice?.length)).slice().sort((a, b) => (b.score || 0) - (a.score || 0) || String(b.at).localeCompare(String(a.at)))[0];
  if (!top) return null;
  const art = top.id && !String(top.id).startsWith("brk:") ? await env.DB.prepare("SELECT title, substr(body,1,4000) AS body, published_at FROM articles WHERE id=?").bind(top.id).first().catch(() => null) : null;
  const body = plain(art?.body || ""), lines = top.lines || [];
  // The map shows only the places the headline or the first two sentences name (a place further
  // down a report is often only a mention).
  const q = body.match(QUOTE);
  let timeline = [];
  if (art) {
    const W = words(top.title);
    const { results } = await env.DB.prepare(`SELECT title, published_at FROM articles WHERE status='published' AND lang='${DEFAULT_LANG}' AND pulled_at IS NULL AND id<>? AND published_at>=? AND published_at<? ORDER BY published_at DESC LIMIT 200`)
      .bind(top.id, new Date(Date.now() - 48 * 3600e3).toISOString(), art.published_at).all().catch(() => ({ results: [] }));
    timeline = results.filter(r => { let n = 0; for (const w of words(r.title)) if (W.has(w)) n++; return n >= 2; }).slice(0, 4).map(r => ({ t: r.title, at: r.published_at })).reverse();
  }
  // A figure in each sentence, if it has one (the segment counts it up on screen).
  const figs = lines.map(l => { const m = l.match(FIG); const n = m ? toNum(m[1]) : 0; return n > 0 && !(YEARS.test(m[2]) && n > 150) ? { n, dec: /[.]/.test(m[1]), unit: m[2] } : null; });
  // No photographs: the story of the hour is told in the channel's own graphics (a search picture
  // can belong to another story).
  return { id: top.id, t: top.title, d: top.desk, at: top.at, lines, voice: top.voice, secs: top.secs, upd: !!top.upd, topic: topicOf(`${top.title} ${lines.slice(0, 2).join(" ")}`),
    places: placesIn(`${top.title} ${lines.slice(0, 2).join(" ")}`), figs, quote: q ? q[1].trim() : "", timeline };
}

const memo = new Map();
// The segments' material (refreshed once a minute). `voices` maps a story title to its
// newsreader line (the bulletin's), so a story the bulletin has voiced is read in the segment too.
export async function segmentsData(env, s, voices = new Map(), avo = []) {
  const hit = memo.get("segs");
  let base = hit && Date.now() - hit.at < 60e3 ? hit.value : null;
  if (!base) {
    const { results } = await env.DB.prepare(`SELECT id, title, category, substr(body,1,1200) AS body, published_at FROM articles WHERE status='published' AND lang='${DEFAULT_LANG}' AND pulled_at IS NULL
      AND kind IN ('rewrite','brief') AND published_at>=? ORDER BY published_at DESC LIMIT 120`).bind(new Date(Date.now() - 12 * 3600e3).toISOString()).all().catch(() => ({ results: [] }));
    const ids = results.map(r => r.id), pics = new Map();
    for (let i = 0; i < ids.length; i += 90) {
      const part = ids.slice(i, i + 90);
      (await env.DB.prepare(`SELECT article_id, url, credit FROM bulletin_images WHERE url<>'' AND article_id IN (${part.map(() => "?").join(",")})`).bind(...part).all().catch(() => ({ results: [] }))).results.forEach(r => pics.set(r.article_id, r));
    }
    const all = results.map(r => {
      const text = `${r.title} ${plain(r.body).slice(0, 600)}`, l = labelsOf(r.category, text);
      return { t: r.title, d: r.category, line: firstSentence(r.body), at: r.published_at, ...l, img: pics.has(r.id) ? `/api/tv/bimg/${encodeURIComponent(r.id)}?v=${encodeURIComponent((pics.get(r.id).url.split("/").pop() || "").slice(-12))}` : "", text };
    });
    const take = (f, n) => all.filter(f).slice(0, n).map(({ text, ...x }) => x);
    const numbers = [];
    for (const x of all) {
      const m = (`${x.t} ${x.line}`).match(FIG); if (!m) continue;
      const n = toNum(m[1]); if (!(n > 0) || (YEARS.test(m[2]) && n > 150)) continue;
      numbers.push({ n, dec: /[.]/.test(m[1]), unit: m[2], line: x.t, d: x.d, dk: x.dk });
      if (numbers.length >= 5) break;
    }
    base = {
      home10: take(x => x.dk === "city" || x.dk === "region", 10),
      world: take(x => x.dk === "world", 5),
      near: take(x => x.dk === "near", 5),
      sports: take(x => x.dk === "sports", 5),
      entertainment: take(x => DESK_LIST.find(d => d.category === x.d)?.beat === "entertainment", 5),
      lifestyle: take(x => DESK_LIST.find(d => d.category === x.d)?.beat === "lifestyle", 5),
      city: take(x => (x.dk === "city" || x.dk === "region") && CITY.test(x.text), 4),
      numbers,
      onthisday: await onThisDay(env)
    };
    memo.set("segs", { at: Date.now(), value: base });
  }
  const voiced = list => list.map(x => voices.has(x.t) ? { ...x, ...voices.get(x.t) } : x);
  return {
    ...base,
    soth: await (async () => { const h = memo.get("soth"); if (h && Date.now() - h.at < 60e3) return h.value; const v = await storyOfHour(env, avo).catch(() => null); memo.set("soth", { at: Date.now(), value: v }); return v; })(),
    home10: voiced(base.home10), world: voiced(base.world), near: voiced(base.near || []), sports: voiced(base.sports), city: voiced(base.city),
    entertainment: voiced(base.entertainment), lifestyle: voiced(base.lifestyle),
    score: s.score?.on && s.score.text ? s.score.text : "",
    notice: s.notice?.on && s.notice.text ? s.notice.text : ""
  };
}
