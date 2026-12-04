// The TV's market update (30 seconds after each weather briefing): Nifty 50 and Sensex, the
// day's top three gainers and losers among the Nifty 50, crude oil, gold and silver, and the
// rupee against the dollar, pound and euro. From Yahoo Finance's public chart data (delayed or
// last available; nothing is estimated), fetched by the minute cron every ten minutes while the
// Indian market is open and every hour otherwise, kept in settings ("market_brief").
import { BRAND_EN, zoned, SITE_HOST } from "./site/runtime.js";
const UA = `Mozilla/5.0 (compatible; ${BRAND_EN.short.replace(/[^\w.-]+/g, "")}TV/1.0${SITE_HOST ? `; +https://${SITE_HOST}` : ""})`;
// The Nifty 50, with each company's short name in English, Bengali and Hindi.
const NIFTY50 = [
  ["ADANIENT", "Adani Ent", "আদানি এন্টারপ্রাইজ", "अदाणी एंटरप्राइजेज"], ["ADANIPORTS", "Adani Ports", "আদানি পোর্টস", "अदाणी पोर्ट्स"], ["APOLLOHOSP", "Apollo Hospitals", "অ্যাপোলো হাসপাতাল", "अपोलो हॉस्पिटल्स"],
  ["ASIANPAINT", "Asian Paints", "এশিয়ান পেন্টস", "एशियन पेंट्स"], ["AXISBANK", "Axis Bank", "অ্যাক্সিস ব্যাঙ্ক", "एक्सिस बैंक"], ["BAJAJ-AUTO", "Bajaj Auto", "বজাজ অটো", "बजाज ऑटो"],
  ["BAJFINANCE", "Bajaj Finance", "বজাজ ফিনান্স", "बजाज फ़ाइनेंस"], ["BAJAJFINSV", "Bajaj Finserv", "বজাজ ফিনসার্ভ", "बजाज फ़िनसर्व"], ["BEL", "BEL", "বিইএল", "बीईएल"],
  ["BHARTIARTL", "Bharti Airtel", "ভারতী এয়ারটেল", "भारती एयरटेल"], ["CIPLA", "Cipla", "সিপলা", "सिप्ला"], ["COALINDIA", "Coal India", "কোল ইন্ডিয়া", "कोल इंडिया"],
  ["DRREDDY", "Dr Reddy's", "ডক্টর রেড্ডিজ", "डॉ. रेड्डीज़"], ["EICHERMOT", "Eicher Motors", "আইশার মোটরস", "आयशर मोटर्स"], ["ETERNAL", "Eternal", "ইটারনাল", "इटरनल"],
  ["GRASIM", "Grasim", "গ্রাসিম", "ग्रासिम"], ["HCLTECH", "HCL Tech", "এইচসিএল টেক", "एचसीएल टेक"], ["HDFCBANK", "HDFC Bank", "এইচডিএফসি ব্যাঙ্ক", "एचडीएफ़सी बैंक"],
  ["HDFCLIFE", "HDFC Life", "এইচডিএফসি লাইফ", "एचडीएफ़सी लाइफ़"], ["HEROMOTOCO", "Hero MotoCorp", "হিরো মোটোকর্প", "हीरो मोटोकॉर्प"], ["HINDALCO", "Hindalco", "হিন্ডালকো", "हिंडाल्को"],
  ["HINDUNILVR", "HUL", "হিন্দুস্তান ইউনিলিভার", "हिंदुस्तान यूनिलीवर"], ["ICICIBANK", "ICICI Bank", "আইসিআইসিআই ব্যাঙ্ক", "आईसीआईसीआई बैंक"], ["INDUSINDBK", "IndusInd Bank", "ইন্ডাসইন্ড ব্যাঙ্ক", "इंडसइंड बैंक"],
  ["INFY", "Infosys", "ইনফোসিস", "इंफ़ोसिस"], ["ITC", "ITC", "আইটিসি", "आईटीसी"], ["JIOFIN", "Jio Financial", "জিও ফিনান্সিয়াল", "जियो फ़ाइनेंशियल"],
  ["JSWSTEEL", "JSW Steel", "জেএসডব্লিউ স্টিল", "जेएसडब्ल्यू स्टील"], ["KOTAKBANK", "Kotak Bank", "কোটাক ব্যাঙ্ক", "कोटक बैंक"], ["LT", "L&T", "এলঅ্যান্ডটি", "एलएंडटी"],
  ["M&M", "M&M", "মাহিন্দ্রা", "महिंद्रा"], ["MARUTI", "Maruti Suzuki", "মারুতি সুজুকি", "मारुति सुज़ुकी"], ["NESTLEIND", "Nestle India", "নেসলে ইন্ডিয়া", "नेस्ले इंडिया"],
  ["NTPC", "NTPC", "এনটিপিসি", "एनटीपीसी"], ["ONGC", "ONGC", "ওএনজিসি", "ओएनजीसी"], ["POWERGRID", "Power Grid", "পাওয়ার গ্রিড", "पावर ग्रिड"],
  ["RELIANCE", "Reliance", "রিলায়েন্স", "रिलायंस"], ["SBILIFE", "SBI Life", "এসবিআই লাইফ", "एसबीआई लाइफ़"], ["SBIN", "SBI", "এসবিআই", "एसबीआई"],
  ["SHRIRAMFIN", "Shriram Finance", "শ্রীরাম ফিনান্স", "श्रीराम फ़ाइनेंस"], ["SUNPHARMA", "Sun Pharma", "সান ফার্মা", "सन फ़ार्मा"], ["TATACONSUM", "Tata Consumer", "টাটা কনজিউমার", "टाटा कंज़्यूमर"],
  ["TMPV", "Tata Motors", "টাটা মোটরস", "टाटा मोटर्स"], ["TATASTEEL", "Tata Steel", "টাটা স্টিল", "टाटा स्टील"], ["TCS", "TCS", "টিসিএস", "टीसीएस"],
  ["TECHM", "Tech Mahindra", "টেক মাহিন্দ্রা", "टेक महिंद्रा"], ["TITAN", "Titan", "টাইটান", "टाइटन"], ["TRENT", "Trent", "ট্রেন্ট", "ट्रेंट"],
  ["ULTRACEMCO", "UltraTech Cement", "আলট্রাটেক সিমেন্ট", "अल्ट्राटेक सीमेंट"], ["WIPRO", "Wipro", "উইপ্রো", "विप्रो"]
];
const OTHERS = {
  nifty: ["^NSEI", "Nifty 50", "নিফটি ৫০", "निफ़्टी 50"], sensex: ["^BSESN", "Sensex", "সেনসেক্স", "सेंसेक्स"],
  crude: ["BZ=F", "Crude oil (Brent)", "অপরিশোধিত তেল", "कच्चा तेल"], gold: ["GC=F", "Gold", "সোনা", "सोना"], silver: ["SI=F", "Silver", "রুপো", "चांदी"],
  usd: ["USDINR=X", "US Dollar", "ডলার", "डॉलर"], gbp: ["GBPINR=X", "British Pound", "পাউন্ড", "पाउंड"], eur: ["EURINR=X", "Euro", "ইউরো", "यूरो"]
};
// One symbol's latest price and its change on the previous close. Indices use the day's 15-minute
// chart (for the sparkline, against the chart's previous close); everything else the last five
// daily bars, so the change is against the previous day's close (the one-day chart gives the
// currencies no previous close and showed them flat at 0.00%).
async function chart(symbol, i, interval = "1d") {
  const range = interval === "1d" ? "5d" : "1d";
  for (const host of i % 2 ? ["query2", "query1"] : ["query1", "query2"]) {
    try {
      const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(7000), cf: { cacheTtl: 60, cacheEverything: true } });
      if (!r.ok) continue;
      const res = (await r.json())?.chart?.result?.[0], m = res?.meta || {};
      const value = Number(m.regularMarketPrice);
      if (!Number.isFinite(value)) continue;
      const closes = (res.indicators?.quote?.[0]?.close || []).filter(v => v !== null && Number.isFinite(Number(v))).map(Number);
      // The previous close: the last daily bar from a day before the latest price's day.
      let prev = Number(m.chartPreviousClose ?? m.previousClose);
      if (interval === "1d") {
        const off = Number(m.gmtoffset) || 0, day = t => Math.floor((t + off) / 86400), today = day(Number(m.regularMarketTime) || Date.now() / 1000);
        const ts = res.timestamp || [], cl = res.indicators?.quote?.[0]?.close || [];
        prev = NaN;
        for (let k = ts.length - 1; k >= 0; k--) if (cl[k] != null && Number.isFinite(Number(cl[k])) && day(ts[k]) < today) { prev = Number(cl[k]); break; }
      }
      if (!Number.isFinite(prev)) prev = Number(m.previousClose ?? m.chartPreviousClose);
      const ok = Number.isFinite(prev) && prev;
      return { value, prev: ok ? prev : null, change: ok ? value - prev : null, pct: ok ? (value - prev) / prev * 100 : null, state: m.marketState || "", spark: closes.slice(-40) };
    } catch { /* the other host */ }
  }
  return null;
}
// Many symbols, a few at a time (Yahoo turns away fifty requests at once).
async function charts(symbols, size = 8) {
  const out = [];
  for (let i = 0; i < symbols.length; i += size) out.push(...await Promise.all(symbols.slice(i, i + size).map((s, j) => chart(s, i + j))));
  return out;
}
const istNow = () => zoned();
const marketHours = () => { const d = istNow(), day = d.getUTCDay(), m = d.getUTCHours() * 60 + d.getUTCMinutes(); return day >= 1 && day <= 5 && m >= 9 * 60 && m <= 16 * 60; };
const round = (n, d = 2) => n == null ? null : Math.round(n * 10 ** d) / 10 ** d;

const OZ = 31.1035;
function inRupees(b) {
  const usd = b?.usd?.value;
  if (!usd) return b;
  if (b.gold && b.gold.inr == null) Object.assign(b.gold, { inr: Math.round(b.gold.value * usd / OZ * 10), inrUnitEn: "per 10 g", inrUnitBn: "প্রতি ১০ গ্রাম", inrUnitHi: "प्रति 10 ग्राम" });
  if (b.silver && b.silver.inr == null) Object.assign(b.silver, { inr: Math.round(b.silver.value * usd / OZ * 1000), inrUnitEn: "per kg", inrUnitBn: "প্রতি কেজি", inrUnitHi: "प्रति किलो" });
  if (b.crude && b.crude.inr == null) Object.assign(b.crude, { inr: Math.round(b.crude.value * usd), inrUnitEn: "per barrel", inrUnitBn: "প্রতি ব্যারেল", inrUnitHi: "प्रति बैरल" });
  return b;
}

export async function marketBrief(env, { force = false } = {}) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key='market_brief'").first().catch(() => null);
  let have = null; try { have = row ? JSON.parse(row.value) : null; } catch { /* refetch */ }
  const age = have ? Date.now() - have.at : Infinity;
  // A brief from before the ticker (no list of stocks) is refreshed at once.
  if (!force && have?.all?.length && age < (marketHours() ? 10 : 60) * 60e3) return have;
  if (!force && have && !have.all?.length && age < 5 * 60e3) return have;
  const keys = Object.keys(OTHERS);
  const [others, stocks] = await Promise.all([
    Promise.all(keys.map((k, i) => chart(OTHERS[k][0], i, k === "nifty" || k === "sensex" ? "15m" : "1d"))),
    charts(NIFTY50.map(([s]) => `${s}.NS`))
  ]);
  const pick = {};
  keys.forEach((k, i) => { const q = others[i]; pick[k] = q ? { en: OTHERS[k][1], bn: OTHERS[k][2], hi: OTHERS[k][3], value: round(q.value), change: round(q.change), pct: round(q.pct), state: q.state, ...(k === "nifty" || k === "sensex" ? { spark: q.spark.map(v => round(v, 1)) } : {}) } : null; });
  // Commodities in rupees, in Indian units: gold per 10 grams, silver per kilogram, crude per
  // barrel (the international price at today's rupee rate; Indian duties and taxes not included).
  inRupees(pick);
  const moved = NIFTY50.map(([s, en, bn, hi], i) => stocks[i] && stocks[i].pct != null ? { en, bn, hi, value: round(stocks[i].value), change: round(stocks[i].change), pct: round(stocks[i].pct) } : null).filter(Boolean).sort((a, b) => b.pct - a.pct);
  // Every Nifty 50 stock, for the market ticker (in index order, compact).
  const all = NIFTY50.map(([, en], i) => stocks[i] && stocks[i].pct != null ? [en, round(stocks[i].value), round(stocks[i].pct)] : null).filter(Boolean);
  // A failed round of stock prices keeps the last good list rather than emptying the ticker.
  const keep = !moved.length && have?.all?.length;
  const out = { at: Date.now(), open: marketHours(), ...pick, gainers: keep ? have.gainers : moved.slice(0, 3), losers: keep ? have.losers : moved.slice(-3).reverse(), all: keep ? have.all : all };
  // Only a brief with the indices in it replaces the last good one.
  if (out.nifty || out.sensex) {
    await env.DB.prepare("INSERT INTO settings (key,value) VALUES ('market_brief',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(out)).run();
    return out;
  }
  return have;
}
// What the screens get (read only; the cron refreshes it).
export async function marketForScreens(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key='market_brief'").first().catch(() => null);
  try { return row ? inRupees(JSON.parse(row.value)) : null; } catch { return null; }
}
