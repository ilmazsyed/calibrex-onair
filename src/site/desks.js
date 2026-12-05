// Desk presets: ready-made desks with the keywords that file a story on them. The OnAir wizard
// offers these; a customer can also make their own desk with their own keywords.
//
// kind "subject": filed by subject wherever the story happened (checked first).
// kind "place":   filed by where it happened; checked in `order` (then list order); the desk
//                 marked `fallback` (or the last place desk) takes what matches nothing.
// For the wire desk (src/site/filing.js) a subject desk has a `beat`, and a place desk a `level`
// (city, region, country, world or diaspora), the desk it lies `within`, and an `area` matching
// the place the model names. `about` tells the model what belongs on the desk; `politics` adds
// party and leader names that mark a political story (src/site/region.js).
// Hard news (politics, crime, courts) stays on its place desk even when a star is in it, except sport.

export const HARD_NEWS = /\b(bjp|tmc|trinamool|congress|cpi\(?m\)?|candidate|by-?election|assembly|lok sabha|rajya sabha|minister|ias|ips|police|arrest(ed)?|murder|threat|extortion|court|scientist|physicist|nobel)\b|বিজেপি|তৃণমূল|কংগ্রেস|সিপিএম|প্রার্থী|উপনির্বাচন|বিধানসভা|লোকসভা|রাজ্যসভা|মন্ত্রী|আইএএস|আইপিএস|পুলিশ|গ্রেফতার|খুন|হুমকি|তোলাবাজি|আদালত|রাজনৈতিক|বিজ্ঞানী|নোবেল/i;
// Plain words that mark hard news anywhere, added to HARD_NEWS for every site.
export const HARD_NEWS_GENERIC = /\b(election|parliament|minister|president|prime minister|police|arrest(ed)?|murder|court|judge|verdict|protest|strike)\b/i;

// The diaspora desk of the Bengal pack: what surely belongs there, and what a source made for it may bring in
// (Bengal and Bengali culture abroad, or a rule that touches Indians living abroad; a crime story
// about one person of Indian origin is not).
const PROBASHI_SURE = /\b(bengali (diaspora|community|association|associations|families|expats?|students?|doctors?|engineers?)|bengalis? (in|abroad|living|settled|across) [a-z]|non-resident bengalis?|nri bengalis?|probashi|prabasi|bong (diaspora|community)|durga puja (in|at|across) (london|uk|britain|england|new york|new jersey|california|texas|usa|us|america|canada|toronto|australia|sydney|melbourne|dubai|uae|singapore|germany|berlin|paris|japan|tokyo)|(bengali|bangla) school abroad)\b|প্রবাসী বাঙালি|প্রবাসে বাঙালি|প্রবাসের বাঙালি|প্রবাসী বঙ্গ|বিদেশে বাঙালি|বিদেশের মাটিতে বাঙালি|বিদেশে দুর্গাপুজো|বিদেশে পুজো|প্রবাসে পুজো|প্রবাসে দুর্গা|প্রবাসী ভারতীয়|অনাবাসী ভারতীয়|प्रवासी बंगाली|प्रवासी भारतीय/i;
// What a Probashi-only source may bring in: Bengal and Bengali culture abroad, or a rule or
// development that touches Indians living abroad. A crime story about someone of Indian origin is not.
const BENGAL_ABROAD = /\b(bengal|bengali|bengalis|bangla|kolkata|calcutta|durga puja|pujo|tagore|rabindra|poila baisakh|pohela boishakh)\b|বাঙালি|বাংলা|কলকাতা|দুর্গাপুজো|রবীন্দ্র|প্রবাস/i;
const INDIANS = /\b(india|indians?|indian-origin|nris?|overseas indians?|indian diaspora|pravasi bharatiya)\b|ভারতীয়|প্রবাসী/i;
const NRI_RULES = /\b(visas?|h-1b|h1b|green cards?|oci|passports?|immigration|immigrants?|deport\w*|citizenship|remittances?|study permits?|work permits?|students?|workers?|tax|consulate|embassy|safety|advisory)\b|ভিসা|পাসপোর্ট|অভিবাসন|দূতাবাস|পড়ুয়া|শ্রমিক/i;

export const DESK_PRESETS = {
  // Subjects
  sport: { kind: "subject", name: { en: "Sports", bn: "খেলা", hi: "खेल" }, re: /\b(cricket|cricketer|football|footballer|ipl|isl|i-league|test match|odi|t20|world cup|olympics?|tennis|hockey|badminton|chess|wrestling|athletics|mohun bagan|east bengal (fc|club)|mohammedan sporting|fifa|bcci|virat kohli|rohit sharma|sourav ganguly|messi|ronaldo|grand prix|formula ?1|wicket|century|hat-?trick|durand cup|santosh trophy|ranji)\b|ক্রিকেট|ফুটবল|আইপিএল|আইএসএল|বিশ্বকাপ|অলিম্পিক|টেনিস|হকি|ব্যাডমিন্টন|দাবাড়ু|মোহনবাগান|ইস্টবেঙ্গল|মহমেডান স্পোর্টিং|টেস্ট ম্যাচ|উইকেট|সেঞ্চুরি|হ্যাটট্রিক|ডুরান্ড কাপ|সন্তোষ ট্রফি|রঞ্জি|সৌরভ গঙ্গোপাধ্যায়|বিরাট কোহলি|রোহিত শর্মা|মেসি|রোনাল্ডো|খেলোয়াড়|ক্রীড়া|क्रिकेट|फुटबॉल|खिलाड़ी|ओलंपिक/i, ignoresHardNews: true, beat: "sports", about: "every sport and sportsperson, at any level: matches, tournaments, clubs, transfers" },
  entertainment: { kind: "subject", name: { en: "Entertainment", bn: "বিনোদন", hi: "मनोरंजन" }, re: /\b(bollywood|tollywood|box office|trailer|web series|ott release|netflix|amazon prime video|hotstar|film festival|kiff|movie|cinema|actor|actress|singer|concert|music video|album|oscars?|grammy|filmfare|national film award|shah rukh|salman khan|prosenjit|bigg boss|reality show)\b|সিনেমা|চলচ্চিত্র|ছবির শুটিং|ছবি মুক্তি|অভিনেতা|অভিনেত্রী|অভিনয়|টলিউড|বলিউড|ওয়েব সিরিজ|ধারাবাহিক|গায়ক|গায়িকা|সঙ্গীতশিল্পী|কনসার্ট|চিত্রপরিচালক|বক্স অফিস|ট্রেলার|প্রসেনজিৎ|শাহরুখ|চলচ্চিত্র উৎসব|রিয়্যালিটি শো|बॉलीवुड|फिल्म|अभिनेता|अभिनेत्री/i, beat: "entertainment", about: "films, television and web series, music, theatre, celebrities and their work, film festivals, box office" },
  lifestyle: { kind: "subject", name: { en: "Lifestyle", bn: "জীবনধারা", hi: "जीवनशैली" }, re: /\b(lifestyle|health tips|fitness|diet|recipes?|fashion|beauty tips|skincare|travel (guide|tips|destination)|tourist spots?|yoga|wellness|weight loss|parenting|horoscope|astrology)\b|জীবনধারা|লাইফস্টাইল|রেসিপি|রান্না|ফ্যাশন|ত্বকের যত্ন|চুলের যত্ন|রূপচর্চা|ভ্রমণ|বেড়াতে যান|ঘুরে আসুন|যোগাসন|শরীরচর্চা|ডায়েট|ওজন কমা|স্বাস্থ্য টিপস|প্যারেন্টিং|রাশিফল|হেঁশেল|ফ্যাটি লিভার|কোলেস্টেরল|ঘুমের সমস্যা|जीवनशैली|रेसिपी|फैशन|राशिफल/i, beat: "lifestyle", about: "health and fitness advice, food and recipes, fashion and beauty, travel features, relationships and parenting, astrology, festival customs as features" },
  business: { kind: "subject", name: { en: "Business", bn: "ব্যবসা", hi: "कारोबार" }, re: /\b(sensex|nifty|stock market|shares?|ipo|rbi|repo rate|inflation|gdp|budget|tax|gst|startup|funding|quarterly results?|profit|revenue|merger|acquisition)\b|শেয়ার বাজার|সেনসেক্স|নিফটি|মুদ্রাস্ফীতি|বাজেট|জিএসটি|স্টার্টআপ|मुद्रास्फीति|शेयर बाजार|सेंसेक्स|बजट/i, beat: "business", about: "markets, companies, results, banking, prices, jobs and the economy's numbers" },
  // Places: India and the world
  india: { kind: "place", politics: ["বিজেপি", "কংগ্রেস", "মোদী", "অমিত শাহ", "রাহুল গান্ধী", "भाजपा", "कांग्रेस", "मोदी", "bjp", "congress"], name: { en: "India", bn: "ভারত", hi: "भारत" }, re: /\b(india|indian|delhi|new delhi|mumbai|chennai|bengaluru|hyderabad|modi|amit shah|rahul gandhi|lok sabha|rajya sabha|parliament|supreme court|centre|union government|bjp|congress|uttar pradesh|uttarakhand|himachal|punjab|haryana|rajasthan|madhya pradesh|chhattisgarh|telangana|andhra|goa|sikkim|manipur|meghalaya|mizoram|nagaland|arunachal|jammu|kashmir|ladakh|bihar|assam|odisha|jharkhand|tripura|maharashtra|gujarat|kerala|karnataka|tamil nadu|rbi|isro|sriharikota)\b|ভারত|দিল্লি|মোদী|অমিত শাহ|রাহুল গান্ধী|সংসদ|সুপ্রিম কোর্ট|কেন্দ্র|বিজেপি|কংগ্রেস|বিহার|অসম|ওড়িশা|ঝাড়খণ্ড|ত্রিপুরা|মুম্বই|উত্তরপ্রদেশ|উত্তরাখণ্ড|হিমাচল|পঞ্জাব|রাজস্থান|মণিপুর|কাশ্মীর|ইসরো|भारत|दिल्ली|मोदी|संसद|सुप्रीम कोर्ट|केंद्र|उत्तराखंड|उत्तर प्रदेश|बिहार|कश्मीर/i, order: 40, level: "country", area: /^(india|bharat|ভারত|भारत)$/i, about: "India as a whole: the central government, Parliament, the Supreme Court, national politics, the economy, national sport" },
  world: { kind: "place", name: { en: "World", bn: "বিশ্ব", hi: "दुनिया" }, fallback: true, order: 90, level: "world", about: "events abroad, and foreign affairs where the event happened abroad" },
  // Places: the Bengal region pack (a regional preset, offered for Bengal-focused sites)
  kolkata: { kind: "place", name: { en: "Kolkata", bn: "কলকাতা", hi: "कोलकाता" }, re: /\b(kolkata|calcutta|howrah|salt ?lake|bidhannagar|new ?town|rajarhat|lalbazar|nabanna|dum ?dum|behala|jadavpur|tollygunge|esplanade|sealdah|park street|kmc)\b|কলকাতা|কলিকাতা|হাওড়া|সল্টলেক|বিধাননগর|নিউটাউন|নিউ টাউন|রাজারহাট|লালবাজার|নবান্ন|দমদম|বেহালা|যাদবপুর|টালিগঞ্জ|ধর্মতলা|শিয়ালদহ|পার্ক স্ট্রিট|পুরসভা|कोलकाता|हावड़ा/i, order: 20, level: "city", within: "west-bengal", area: /kolkata|calcutta|howrah|salt ?lake|bidhannagar|new ?town|rajarhat|dum ?dum|baranagar|behala|jadavpur|tollygunge|garia|kasba|barasat|sonarpur|কলকাতা|হাওড়া|সল্টলেক|বিধাননগর|নিউ ?টাউন|রাজারহাট|দমদম|বরানগর|বেহালা|যাদবপুর|টালিগঞ্জ|গড়িয়া|কসবা/i, about: "a local story in Kolkata and its suburbs (Howrah, Salt Lake, New Town, Dum Dum, Behala, Jadavpur and so on): a fire, an accident, crime, civic works, the municipality, a local event" },
  "west-bengal": { kind: "place", politics: ["তৃণমূল", "সিপিএম", "সিপিআই", "বামফ্রন্ট", "বামেদের", "আইএসএফ", "মমতা", "শুভেন্দু", "অভিষেক", "সুকান্ত", "শমীক", "নবান্ন", "tmc", "trinamool", "cpi"], name: { en: "West Bengal", bn: "পশ্চিমবঙ্গ", hi: "पश्चिम बंगाल" }, re: /\b(west bengal|bengal|siliguri|darjeeling|durgapur|asansol|kharagpur|midnapore|medinipur|bardhaman|burdwan|nadia|murshidabad|malda|jalpaiguri|cooch ?behar|hooghly|birbhum|bankura|purulia|sundarbans?|digha|mamata|abhishek banerjee|suvendu|trinamool|tmc|calcutta high court)\b|পশ্চিমবঙ্গ|বঙ্গ|রাজ্য|শিলিগুড়ি|দার্জিলিং|দুর্গাপুর|আসানসোল|খড়্গপুর|মেদিনীপুর|বর্ধমান|নদিয়া|মুর্শিদাবাদ|মালদহ|জলপাইগুড়ি|কোচবিহার|হুগলি|বীরভূম|বাঁকুড়া|পুরুলিয়া|সুন্দরবন|দিঘা|মমতা|অভিষেক|শুভেন্দু|তৃণমূল|পুরভোট|पश्चिम बंगाल|बंगाल|ममता/i, order: 30, level: "region", within: "india", area: /west ?bengal|পশ্চিমবঙ্গ|^bengal$/i, about: "anywhere else in West Bengal, or West Bengal as a whole: the state government, Nabanna, the chief minister, the state assembly, state-wide politics and parties, the Calcutta High Court, a district, even if the announcement was made in Kolkata" },
  "probashi-bangali": { kind: "place", name: { en: "Probashi Bangali", bn: "প্রবাসী বাঙালি", hi: "प्रवासी बंगाली" }, re: /\b(bengali diaspora|non-resident bengali|bengalis? (in|abroad|living)|probashi|bengali association|durga puja (in|at) (london|new york|delhi|mumbai|bengaluru|toronto|sydney|dubai))\b|প্রবাসী|প্রবাসে|বিদেশে বাঙালি|বাঙালি সংগঠন|ভিনরাজ্যে|পরিযায়ী শ্রমিক|প্রবাসী বাঙালি|प्रवासी बंगाली/i, order: 10, level: "diaspora", about: "Bengalis living outside West Bengal, above all abroad, as the subject of the story: their associations and festivals (Durga Puja, Poila Baisakh, Rabindra Jayanti abroad), Bengali language, schools, music, theatre and food abroad, their achievements and troubles, migrant workers from Bengal elsewhere; and developments that affect Indians living abroad (visas, immigration, OCI cards, passports, NRI taxes and remittances, the safety of Indian students and workers abroad)", sure: PROBASHI_SURE, admits: t => PROBASHI_SURE.test(t) || BENGAL_ABROAD.test(t) || (INDIANS.test(t) && NRI_RULES.test(t)) }
};

const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A desk's matcher: its preset's, or one made from the customer's keywords (any language).
export function deskMatcher(desk) {
  if (desk.keywords?.length) {
    const words = desk.keywords.map(k => String(k).trim()).filter(Boolean).map(escRe);
    const latin = words.filter(w => /^[\x00-\x7f]+$/.test(w)), other = words.filter(w => !/^[\x00-\x7f]+$/.test(w));
    const parts = [latin.length ? `\\b(?:${latin.join("|")})\\b` : "", other.join("|")].filter(Boolean);
    return parts.length ? new RegExp(parts.join("|"), "i") : null;
  }
  return DESK_PRESETS[desk.preset || desk.slug]?.re || null;
}

// The site's desks, complete: kind, category (the stored name), matcher and check order.
export function resolveDesks(desks) {
  const list = desks.map((d, i) => {
    const preset = DESK_PRESETS[d.preset || d.slug] || {};
    const name = d.name || preset.name || { en: d.slug };
    const kind = d.kind || preset.kind || "place", re = deskMatcher(d) || preset.re || null;
    const about = d.about || preset.about || (d.keywords?.length ? `stories about ${d.keywords.slice(0, 12).join(", ")}` : name.en);
    return { ...preset, ...d, name, kind, about, category: d.category || name.en, order: d.order ?? preset.order ?? 50 + i, re, area: d.area ? deskMatcher({ keywords: d.area }) : preset.area || re,
      ...(kind === "subject" ? { beat: d.beat || preset.beat || (d.slug || name.en).toLowerCase() } : { level: d.level || preset.level || (d.fallback ? "world" : "region") }) };
  });
  const places = list.filter(d => d.kind === "place");
  if (places.length && !places.some(d => d.fallback)) places[places.length - 1].fallback = true;
  return list;
}

export function makeCategorizer(desks, extraHardNews) {
  const subjects = desks.filter(d => d.kind === "subject" && d.re);
  const places = desks.filter(d => d.kind === "place").sort((a, b) => a.order - b.order);
  const fallback = places.find(d => d.fallback) || places[places.length - 1] || desks[0];
  const hard = t => HARD_NEWS.test(t) || HARD_NEWS_GENERIC.test(t) || (extraHardNews && extraHardNews.test(t));
  const subjectDesk = text => {
    const t = String(text);
    for (const d of subjects) if (d.ignoresHardNews && d.re.test(t)) return d.category;
    if (hard(t)) return null;
    for (const d of subjects) if (!d.ignoresHardNews && d.re.test(t)) return d.category;
    return null;
  };
  const placeDesk = text => {
    const t = String(text);
    for (const d of places) if (d.re && !d.fallback && d.re.test(t)) return d.category;
    return fallback.category;
  };
  return { subjectDesk, placeDesk, categorize: text => subjectDesk(text) || placeDesk(text), fallback: fallback.category };
}
