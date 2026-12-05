// A one-line title for a video in the on-air language (src/site/onair.js), from its YouTube title
// and description: only the words in that language's script, with channel names, hashtags, links,
// words in other scripts and stock prefixes or suffixes ("ব্রেকিং", "Shorts", "लाइव", the site's
// own names …) dropped. Used for the TV's "up next" card when the wire desk has not written one yet.
import { OA, OA_BRAND, oaDigits } from "./site/onair.js";
const SCRIPT = { bn: "ঀ-৿", hi: "ऀ-ॿ", en: "A-Za-z" }[OA];
const LETTER = new RegExp(`[${SCRIPT}]`, "g");
const count = s => (String(s).match(LETTER) || []).length;
const escRe = t => String(t || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// The site's names in the on-air language, as the channels write them in their titles.
const OWN = [...new Set([OA_BRAND.name, OA_BRAND.short, OA_BRAND.tv, OA_BRAND.shorts].filter(Boolean))].map(escRe).join("|");
const STOCK = {
  bn: `ব্রেকিং(?: নিউজ)?|এইমাত্র(?: পাওয়া খবর)?|বড় খবর|লাইভ|শর্টস|শর্ট|খবর|সংবাদ|${OWN ? `(?:${OWN})(?: নিউজ| টিভি| ২৪x৭)?|` : ""}বাংলা খবর|আজকের খবর|দেখুন|ভিডিও|সাবস্ক্রাইব করুন`,
  en: `breaking(?: news)?|just in|big news|live|shorts?|news|latest news|top news|${OWN ? `(?:${OWN})(?: news| tv| 24x7)?|` : ""}today'?s news|watch|video|subscribe(?: now)?`,
  hi: `ब्रेकिंग(?: न्यूज़| न्यूज)?|अभी-अभी|बड़ी ख़बर|बड़ी खबर|लाइव|शॉर्ट्स|शॉर्ट|ख़बर|खबर|समाचार|${OWN ? `(?:${OWN})(?: न्यूज़| टीवी)?|` : ""}हिंदी समाचार|आज की ख़बर|आज की खबर|देखिए|देखें|वीडियो|सब्सक्राइब करें`
}[OA];
const JUNK = new RegExp(`^(?:${STOCK})$`, "i");
export function tidyLine(s, max = 80) {
  let t = String(s || "").replace(/https?:\/\/\S+/g, " ").replace(/[#@][^\s#@]+/g, " ");
  if (OA !== "en") t = t.replace(/[A-Za-z][A-Za-z0-9'’&.\-]*/g, " ");
  let line = oaDigits(t
    .replace(new RegExp(`[^${SCRIPT}0-9\\s,'‘’\\-?${OA === "en" ? ".&:%" : ""}]`, "g"), " ")
    .replace(/\s+/g, " ").replace(/^[\s,\-'‘’।.:]+|[\s,\-'‘’।.:]+$/g, "").trim());
  if (line.length > max) { const cut = line.slice(0, max), sp = cut.lastIndexOf(" "); line = `${sp > 30 ? cut.slice(0, sp) : cut}…`; }
  return line;
}
const parts = s => String(s || "").replace(/https?:\/\/\S+/g, " ").replace(/[#@][^\s#@]+/g, " ")
  .split(/\s*(?:[|｜•【】\[\]()«»"“”]|\s[-–—:]\s|\n|।|!)\s*/)
  .map(p => tidyLine(p, 400)).filter(p => count(p) >= 4 && !JUNK.test(p));
export function bnLine(title = "", desc = "") {
  let line = parts(title).sort((a, b) => count(b) - count(a))[0] || "";
  if (count(line) < 10) {
    const d = parts(String(desc || "").split("\n").slice(0, 6).join("\n"))[0] || "";
    if (count(d) > count(line)) line = d;
  }
  return tidyLine(line);
}
