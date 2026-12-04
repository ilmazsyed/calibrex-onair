// The TV's market board (src/markets.js): which exchange a site follows. A preset brings the
// exchange's indices, its leading stocks, its hours and the home currency; site.market picks one
// ({ exchange: "in" }) and may change any part of it ({ exchange: "world", currency: "NGN",
// fx: ["USD", "GBP", "EUR"] }). With no site.market the board follows the site's country, or the
// world board in the country's currency.
//
// Runs in Node, the browser and the Worker: no imports.

// Currencies the board knows: sign, name, and the locale its figures are grouped in.
export const CURRENCIES = {
  INR: { sign: "₹", locale: "en-IN", name: { en: "Rupee", bn: "টাকা", hi: "रुपया" } },
  USD: { sign: "$", locale: "en-US", name: { en: "US Dollar", bn: "ডলার", hi: "डॉलर" } },
  GBP: { sign: "£", locale: "en-GB", name: { en: "British Pound", bn: "পাউন্ড", hi: "पाउंड" } },
  EUR: { sign: "€", locale: "en-IE", name: { en: "Euro", bn: "ইউরো", hi: "यूरो" } },
  JPY: { sign: "¥", locale: "en-US", name: { en: "Japanese Yen", bn: "ইয়েন", hi: "येन" } },
  CAD: { sign: "C$", locale: "en-CA", name: { en: "Canadian Dollar", bn: "কানাডিয়ান ডলার", hi: "कनाडाई डॉलर" } },
  AUD: { sign: "A$", locale: "en-AU", name: { en: "Australian Dollar", bn: "অস্ট্রেলিয়ান ডলার", hi: "ऑस्ट्रेलियाई डॉलर" } },
  CHF: { sign: "Fr", locale: "de-CH", name: { en: "Swiss Franc", bn: "সুইস ফ্রাঁ", hi: "स्विस फ़्रैंक" } },
  CNY: { sign: "¥", locale: "zh-CN", name: { en: "Chinese Yuan", bn: "ইউয়ান", hi: "युआन" } },
  AED: { sign: "AED ", locale: "en-AE", name: { en: "UAE Dirham", bn: "দিরহাম", hi: "दिरहम" } },
  SGD: { sign: "S$", locale: "en-SG", name: { en: "Singapore Dollar", bn: "সিঙ্গাপুর ডলার", hi: "सिंगापुर डॉलर" } },
  BDT: { sign: "৳", locale: "en-IN", name: { en: "Taka", bn: "বাংলাদেশি টাকা", hi: "टका" } },
  NPR: { sign: "Rs ", locale: "en-IN", name: { en: "Nepali Rupee", bn: "নেপালি টাকা", hi: "नेपाली रुपया" } },
  PKR: { sign: "Rs ", locale: "en-IN", name: { en: "Pakistani Rupee", bn: "পাকিস্তানি টাকা", hi: "पाकिस्तानी रुपया" } },
  LKR: { sign: "Rs ", locale: "en-IN", name: { en: "Sri Lankan Rupee", bn: "শ্রীলঙ্কার টাকা", hi: "श्रीलंकाई रुपया" } },
  NGN: { sign: "₦", locale: "en-NG", name: { en: "Naira", bn: "নাইরা", hi: "नायरा" } },
  KES: { sign: "KSh ", locale: "en-KE", name: { en: "Kenyan Shilling", bn: "কেনিয়ান শিলিং", hi: "केन्याई शिलिंग" } },
  ZAR: { sign: "R", locale: "en-ZA", name: { en: "Rand", bn: "র‍্যান্ড", hi: "रैंड" } },
  GHS: { sign: "GH₵", locale: "en-GH", name: { en: "Cedi", bn: "সেডি", hi: "सेडी" } }
};
// A country's currency, for a site with no exchange of its own.
const COUNTRY_CURRENCY = { IN: "INR", US: "USD", GB: "GBP", IE: "EUR", DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", JP: "JPY", CA: "CAD", AU: "AUD", CH: "CHF", CN: "CNY", AE: "AED",
  SG: "SGD", BD: "BDT", NP: "NPR", PK: "PKR", LK: "LKR", NG: "NGN", KE: "KES", ZA: "ZAR", GH: "GHS" };

// Commodity units: the factor on the dollar price (per troy ounce, per barrel) and the unit's name.
const OZ = 31.1035;
const UNIT = {
  tenGrams: [10 / OZ, { en: "per 10 g", bn: "প্রতি ১০ গ্রাম", hi: "प्रति 10 ग्राम" }],
  kilo: [1000 / OZ, { en: "per kg", bn: "প্রতি কেজি", hi: "प्रति किलो" }],
  ounce: [1, { en: "per ounce", bn: "প্রতি আউন্স", hi: "प्रति औंस" }],
  barrel: [1, { en: "per barrel", bn: "প্রতি ব্যারেল", hi: "प्रति बैरल" }]
};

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
].map(([s, en, bn, hi]) => [`${s}.NS`, en, bn, hi]);

// The Dow Jones's thirty (company names as they are known; English only).
const DOW30 = [["AAPL", "Apple"], ["AMGN", "Amgen"], ["AMZN", "Amazon"], ["AXP", "American Express"], ["BA", "Boeing"], ["CAT", "Caterpillar"], ["CRM", "Salesforce"], ["CSCO", "Cisco"],
  ["CVX", "Chevron"], ["DIS", "Disney"], ["GS", "Goldman Sachs"], ["HD", "Home Depot"], ["HON", "Honeywell"], ["IBM", "IBM"], ["JNJ", "Johnson & Johnson"], ["JPM", "JPMorgan"],
  ["KO", "Coca-Cola"], ["MCD", "McDonald's"], ["MMM", "3M"], ["MRK", "Merck"], ["MSFT", "Microsoft"], ["NKE", "Nike"], ["NVDA", "Nvidia"], ["PG", "Procter & Gamble"],
  ["SHW", "Sherwin-Williams"], ["TRV", "Travelers"], ["UNH", "UnitedHealth"], ["V", "Visa"], ["VZ", "Verizon"], ["WMT", "Walmart"]];
// The FTSE 100's largest twenty.
const FTSE20 = [["AZN.L", "AstraZeneca"], ["SHEL.L", "Shell"], ["HSBA.L", "HSBC"], ["ULVR.L", "Unilever"], ["BP.L", "BP"], ["RIO.L", "Rio Tinto"], ["GSK.L", "GSK"], ["REL.L", "RELX"],
  ["BATS.L", "BAT"], ["LSEG.L", "LSEG"], ["DGE.L", "Diageo"], ["BARC.L", "Barclays"], ["LLOY.L", "Lloyds"], ["NG.L", "National Grid"], ["RR.L", "Rolls-Royce"], ["VOD.L", "Vodafone"],
  ["TSCO.L", "Tesco"], ["BA.L", "BAE Systems"], ["PRU.L", "Prudential"], ["GLEN.L", "Glencore"]];

// Index names: [symbol, English, Bengali, Hindi].
const IDX = {
  nifty: ["^NSEI", "Nifty 50", "নিফটি ৫০", "निफ़्टी 50"], sensex: ["^BSESN", "Sensex", "সেনসেক্স", "सेंसेक्स"],
  sp500: ["^GSPC", "S&P 500", "এসঅ্যান্ডপি ৫০০", "एसएंडपी 500"], dow: ["^DJI", "Dow Jones", "ডাও জোন্স", "डाउ जोन्स"], nasdaq: ["^IXIC", "Nasdaq", "নাসডাক", "नैस्डैक"],
  ftse: ["^FTSE", "FTSE 100", "এফটিএসই ১০০", "एफ़टीएसई 100"], nikkei: ["^N225", "Nikkei 225", "নিক্কেই ২২৫", "निक्केई 225"]
};

// The presets. hours: [open, close] in the exchange's time zone, Monday to Friday.
export const EXCHANGES = {
  in: { label: "India (NSE and BSE)", tz: "Asia/Kolkata", hours: ["09:00", "16:00"], indices: [IDX.nifty, IDX.sensex], stocks: NIFTY50,
    stockName: { en: "Nifty 50", bn: "নিফটি ৫০", hi: "निफ़्टी 50" }, currency: "INR", fx: ["USD", "GBP", "EUR"], units: { gold: "tenGrams", silver: "kilo", crude: "barrel" } },
  us: { label: "United States (NYSE and Nasdaq)", tz: "America/New_York", hours: ["09:30", "16:00"], indices: [IDX.sp500, IDX.dow], stocks: DOW30,
    stockName: { en: "Dow 30" }, currency: "USD", fx: ["EUR", "GBP", "CAD"] },
  gb: { label: "United Kingdom (London Stock Exchange)", tz: "Europe/London", hours: ["08:00", "16:30"], indices: [IDX.ftse], stocks: FTSE20,
    stockName: { en: "FTSE 100" }, currency: "GBP", fx: ["USD", "EUR", "CHF"] },
  // No exchange of the site's own: the world's leading indices, in the site's currency.
  world: { label: "World markets (in the site's currency)", tz: "America/New_York", hours: ["09:30", "16:00"], indices: [IDX.sp500, IDX.ftse], stocks: [],
    currency: "USD", fx: ["EUR", "GBP", "JPY"] }
};
const BY_COUNTRY = { IN: "in", US: "us", GB: "gb" };

const isObj = v => v && typeof v === "object" && !Array.isArray(v);
const money = code => ({ code, ...(CURRENCIES[code] || { sign: `${code} `, locale: "en-US", name: { en: code } }) });

// The site's board: the preset with the site's changes, every part filled in.
export function marketOf(site = {}) {
  const want = isObj(site.market) ? site.market : {};
  const country = String(site.region?.country || "").toUpperCase();
  const id = EXCHANGES[want.exchange] ? want.exchange : BY_COUNTRY[country] || "world";
  const p = { ...EXCHANGES[id], ...want, exchange: id };
  // The world board is in the country's currency unless the site says otherwise.
  const code = String(want.currency || (id === "world" && COUNTRY_CURRENCY[country]) || p.currency).toUpperCase();
  const fx = (want.fx || (id === "world" && code !== "USD" ? ["USD", "EUR", "GBP"] : p.fx)).map(c => String(c).toUpperCase()).filter(c => c !== code);
  const units = code === "USD" ? {} : { gold: "ounce", silver: "ounce", crude: "barrel", ...(p.units || {}) };
  return {
    exchange: id, tz: p.tz, hours: p.hours,
    indices: (p.indices || []).slice(0, 2).map(([sym, en, bn, hi]) => ({ sym, name: { en, bn: bn || en, hi: hi || en } })),
    stocks: (p.stocks || []).map(([sym, en, bn, hi]) => ({ sym, name: { en, bn: bn || en, hi: hi || en } })),
    stockName: p.stockName || null,
    currency: money(code),
    // Each currency against the site's: Yahoo's "<foreign><home>=X" gives the home price of one.
    fx: fx.map(c => ({ ...money(c), sym: `${c}${code}=X` })),
    // Dollar commodity prices in the home currency (none for a dollar site).
    usdRate: code === "USD" ? null : `USD${code}=X`,
    units: Object.fromEntries(Object.entries(units).map(([k, u]) => [k, UNIT[u] || UNIT.ounce]))
  };
}

// Whether the exchange is open (weekdays, between its hours, in its own time zone).
export function exchangeOpen(m, at = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: m.tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at).map(x => [x.type, x.value]));
  const mins = s => { const [h, mm] = String(s).split(":").map(Number); return h * 60 + (mm || 0); };
  const now = Number(parts.hour) * 60 + Number(parts.minute);
  return !["Sat", "Sun"].includes(parts.weekday) && now >= mins(m.hours[0]) && now <= mins(m.hours[1]);
}

// site.market, checked (src/site/config.js).
export function marketErrors(market) {
  const errors = [];
  if (market == null) return errors;
  if (!isObj(market)) return ["market must be an object"];
  if (market.exchange != null && !EXCHANGES[market.exchange]) errors.push(`market.exchange must be one of ${Object.keys(EXCHANGES).join(", ")}`);
  if (market.currency != null && !/^[A-Za-z]{3}$/.test(market.currency)) errors.push("market.currency must be a three-letter currency code");
  if (market.fx != null && (!Array.isArray(market.fx) || market.fx.some(c => !/^[A-Za-z]{3}$/.test(c)))) errors.push("market.fx must be a list of three-letter currency codes");
  for (const k of ["indices", "stocks"]) if (market[k] != null && (!Array.isArray(market[k]) || market[k].some(x => !Array.isArray(x) || typeof x[0] !== "string" || typeof x[1] !== "string"))) errors.push(`market.${k} must be a list of [symbol, English name, Bengali, Hindi]`);
  if (market.hours != null && (!Array.isArray(market.hours) || market.hours.length !== 2 || market.hours.some(h => !/^\d{2}:\d{2}$/.test(h)))) errors.push('market.hours must be ["HH:MM", "HH:MM"]');
  if (market.tz != null) { try { new Intl.DateTimeFormat("en", { timeZone: market.tz }); } catch { errors.push("market.tz must be a time zone"); } }
  return errors;
}
