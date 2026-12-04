// Story labels for the channel's running order: each story's desk (where it is from, so two from
// the same desk never run back to back and home, the country and the world take turns) and its weight
// (heavy: death, crime, war, disaster; light: culture, festivals, sport, science, human interest),
// so a light story follows every two heavy ones. Rules by words, Bengali, English and Hindi, and the
// category; a story can be relabelled in the AVO Story Desk when a rule gets it wrong.
const HEAVY = /মৃত|মৃত্যু|খুন|হত্যা|ধর্ষণ|নিহত|আহত|দুর্ঘটনা|বিস্ফোরণ|হামলা|জঙ্গি|সন্ত্রাস|যুদ্ধ|গুলি|অগ্নিকাণ্ড|আগুন|বন্যা|ভূমিকম্প|ঘূর্ণিঝড়|গ্রেফতার|গ্রেপ্তার|আত্মহত্যা|অপহরণ|দুর্নীতি|প্রতারণা|সংঘর্ষ|রক্তাক্ত|লাশ|দেহ উদ্ধার|নিখোঁজ|ধস|বিপর্যয়|मौत|मृत्यु|हत्या|बलात्कार|दुष्कर्म|हादसा|दुर्घटना|विस्फोट|धमाका|हमला|आतंक|युद्ध|गोलीबारी|आग|बाढ़|भूकंप|चक्रवात|गिरफ़्तार|गिरफ्तार|आत्महत्या|अपहरण|भ्रष्टाचार|घोटाला|धोखाधड़ी|झड़प|शव|लापता|भूस्खलन|\b(dead|deaths?|died|dies|killed|murder\w*|rape\w*|accident|blast|explosion|attack\w*|terror\w*|war|fire|flood\w*|earthquake|cyclone|arrest\w*|suicide|crash\w*|riot\w*|kidnap\w*|abduct\w*|corruption|fraud|scam|clash\w*|body found|missing|landslide|disaster)\b/i;
const LIGHT = /উৎসব|পুজো|পূজা|মেলা|সাফল্য|পুরস্কার|শিরোপা|জয়ী|রেকর্ড|বিজ্ঞান|প্রযুক্তি|সিনেমা|ছবিমুক্তি|গান|ভাইরাল|শিল্প|সংস্কৃতি|বই|প্রদর্শনী|উদ্বোধন|সম্মান|বিয়ে|জন্মদিন|পর্যটন|খুদে|নজির|त्योहार|उत्सव|पूजा|मेला|सफलता|पुरस्कार|सम्मान|ख़िताब|खिताब|रिकॉर्ड|विज्ञान|तकनीक|फ़िल्म|फिल्म|गाना|वायरल|कला|संस्कृति|किताब|प्रदर्शनी|उद्घाटन|शादी|जन्मदिन|पर्यटन|\b(festival|award|record|science|technology|culture|film|movie|music|viral|wins|won|launch|celebrat|exhibition|wedding|birthday|tourism|honour|honor)/i;
import { REGION } from "./site/runtime.js";
import { normDk } from "./site/region.js";
// The desk key: city, region, country, near (the neighbours the site follows), world, sports,
// business, other (src/site/region.js, from the site's desks).
export const deskKey = (category = "", text = "") => REGION.deskKey(category, text);
export function weightOf(category = "", text = "") {
  if (HEAVY.test(text)) return "heavy";
  if (["sports", "entertainment", "lifestyle"].includes(String(category).toLowerCase()) || LIGHT.test(text)) return "light";
  return "mid";
}
// The bulletins' order (src/tvchannel.js, src/engine.js): the region's politics first, then the
// city's, the country's; then the region, the city and the country; then the world, sports,
// entertainment, lifestyle and the rest (src/site/region.js).
export const isPolitics = text => REGION.isPolitics(String(text || ""));
export const bulletinRank = (category = "", text = "") => REGION.bulletinRank(category, text);
export const labelsOf = (category, text, override) => ({ dk: override?.dk ? normDk(override.dk) : deskKey(category, text), weight: override?.weight || weightOf(category, text) });
