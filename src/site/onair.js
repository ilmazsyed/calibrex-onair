// The on-air language: what the TV channels, the bulletins' newsreader, the segments, the AVO
// files, the explainers and the owner's Desk Brief write and say. It is the site's main language
// (Bengali, English or Hindi); every on-air phrase is written once in Bengali in the code and
// looked up here (src/site/onair-words.js) for English and Hindi. Digits, times, dates and the
// units a figure is counted in follow the same language.
//
// Runs in the browser and the Worker.

import { DEFAULT_LANG, brandWords, localeOf, TZ } from "./runtime.js";
import { WORDS } from "./onair-words.js";

export const OA = ["bn", "en", "hi"].includes(DEFAULT_LANG) ? DEFAULT_LANG : "en";
export const OA_BRAND = brandWords(OA);
export const OA_LOCALE = localeOf(OA);
const SCRIPT_DIGITS = { bn: "০১২৩৪৫৬৭৮৯" };

// The newsreaders' language for Google Text-to-Speech (an English site takes its country's
// English where Google has Chirp 3 HD voices for it, else American English).
const EN_TTS = ["en-US", "en-GB", "en-AU", "en-IN"];
export const OA_TTS = OA === "en" ? (EN_TTS.includes(OA_LOCALE) ? OA_LOCALE : "en-US") : `${OA}-IN`;
// A sentence's full stop: the দাঁড়ি (।) in Bengali and Hindi, a full stop in English.
export const OA_STOP = OA === "en" ? "." : "।";

// A phrase on air, from its Bengali form. (A phrase missing from the table shows in Bengali; a
// test keeps the table complete.)
export const oa = bn => OA === "bn" ? bn : (WORDS[bn]?.[OA] ?? bn);
// A phrase per language, written in place (for phrases built around a value).
export const oa3 = (bn, en, hi) => ({ bn, en, hi })[OA];
// A place or market name in the on-air language ({ en, bn, hi }, English when missing).
export const oaName = x => x?.[OA] || x?.en || x?.bn || "";
// Digits as the on-air language writes them.
export const oaDigits = s => SCRIPT_DIGITS[OA] ? String(s).replace(/\d/g, d => SCRIPT_DIGITS[OA][d]) : String(s);
// A figure in any script, as a number.
export const oaNum = t => Number(String(t).replace(/[০-৯]/g, d => "০১২৩৪৫৬৭৮৯".indexOf(d)).replace(/,/g, ""));

// Days and months.
export const OA_DAYS = {
  bn: ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  hi: ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"]
}[OA];
export const OA_MONTHS = {
  bn: ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"]
}[OA];

// The part of the day, as a time is said: রাত, ভোর, সকাল… (Bengali and Hindi say it before the hour).
export function oaPart(h) {
  const k = h < 4 ? 0 : h < 6 ? 1 : h < 12 ? 2 : h < 16 ? 3 : h < 18 ? 4 : h < 20 ? 5 : 0;
  return { bn: ["রাত", "ভোর", "সকাল", "দুপুর", "বিকেল", "সন্ধ্যা"], en: ["night", "early morning", "morning", "afternoon", "afternoon", "evening"], hi: ["रात", "सुबह", "सुबह", "दोपहर", "शाम", "शाम"] }[OA][k];
}
// A clock time as the newsreader says it: "রাত ৮টা ১৫", "8.15pm", "रात 8:15 बजे".
export function oaClock(h, m) {
  const h12 = h % 12 || 12, mm = String(m).padStart(2, "0");
  if (OA === "bn") return `${oaPart(h)} ${oaDigits(h12)}টা${m ? ` ${oaDigits(mm)}` : ""}`;
  if (OA === "hi") return `${oaPart(h)} ${h12}${m ? `:${mm}` : ""} बजे`;
  return `${h12}${m ? `.${mm}` : ""}${h < 12 ? "am" : "pm"}`;
}
// A programme's time as the promos say it, to the quarter: "সাড়ে ৬টা", "6.30pm", "साढ़े 6 बजे".
export function oaSlot(h, m) {
  const h12 = h % 12 || 12, part = oaPart(h);
  if (OA === "bn") {
    const tail = n => `${oaDigits(n)}${n === 2 ? "টো" : n === 3 || n === 4 ? "টে" : "টা"}`;
    if (m < 15) return `${part} ${tail(h12)}`;
    if (m < 30) return `${part} সোয়া ${tail(h12)}`;
    if (m < 45) return `${part} ${h12 === 1 ? "দেড়টা" : h12 === 2 ? "আড়াইটে" : `সাড়ে ${tail(h12)}`}`;
    return `${part} পৌনে ${tail(h12 % 12 + 1)}`;
  }
  if (OA === "hi") {
    if (m < 15) return `${part} ${h12} बजे`;
    if (m < 30) return `${part} सवा ${h12} बजे`;
    if (m < 45) return `${part} ${h12 === 1 ? "डेढ़ बजे" : h12 === 2 ? "ढाई बजे" : `साढ़े ${h12} बजे`}`;
    return `${part} पौने ${h12 % 12 + 1} बजे`;
  }
  const q = [0, 15, 30, 45][Math.min(3, Math.floor(m / 15))];
  return `${h12}${q ? `.${q}` : ""}${h < 12 ? "am" : "pm"}`;
}
// "শনিবার, ১৫ নভেম্বর", "Saturday, 15 November", "शनिवार, 15 नवंबर".
export const oaDayDate = d => `${OA_DAYS[d.getUTCDay()]}, ${oaDigits(d.getUTCDate())} ${OA_MONTHS[d.getUTCMonth()]}`;
// A date from the clock, in the site's time zone, as the locale writes it.
export const oaDate = (t, o = { weekday: "long", day: "numeric", month: "long" }) => { try { return oaDigits(new Date(t).toLocaleDateString(OA_LOCALE, { timeZone: TZ, ...o })); } catch { return ""; } };
// "Stay with <brand>".
export const oaStayWith = () => oa3(`${OA_BRAND.short}-এর সঙ্গে থাকুন`, `Stay with ${OA_BRAND.short}`, `${OA_BRAND.short} के साथ बने रहिए`);
// Degrees Celsius.
export const OA_C = oa3("°সে", "°C", "°से");

// The units a figure in a story is counted in (for the key figures that count up on screen), and
// a pattern for a figure in any script followed by one.
export const OA_UNITS = {
  bn: "কোটি|লক্ষ|লাখ|হাজার|টাকা|জন|শতাংশ|%|ফুট|কিমি|কিলোমিটার|ডিগ্রি|বছর|দিন|ঘণ্টা|মিটার|টন|বিঘা|একর|কেজি|লিটার|মিনিট|আসন|ভোট",
  en: "crore|lakh|million|billion|thousand|rupees|dollars|naira|pounds|euros|people|per cent|percent|%|feet|km|kilometres|degrees|years|days|hours|metres|tonnes|acres|kg|litres|minutes|seats|votes",
  hi: "करोड़|लाख|हज़ार|हजार|रुपये|लोग|लोगों|प्रतिशत|%|फुट|किमी|किलोमीटर|डिग्री|साल|वर्ष|दिन|घंटे|मीटर|टन|एकड़|किलो|लीटर|मिनट|सीटें|सीट|वोट"
}[OA];
export const OA_FIG = `([০-৯0-9][০-৯0-9,.]*)\\s*(${OA_UNITS})(?![\\p{L}\\p{M}])`;

// A picture's credit line: "ছবি: …", "Photo: …", "फ़ोटो: …"; "courtesy of" a publication. A credit
// already written in any of the languages is recognised as one.
export const OA_PHOTO = oa3("ছবি", "Photo", "फ़ोटो");
export const OA_COURTESY = oa3("ছবি: সৌজন্যে ", "Photo: courtesy of ", "फ़ोटो: सौजन्य ");
export const CREDIT_RE = /^(ছবি|Photo|फ़ोटो|फोटो)\b|^(ছবি|फ़ोटो)/i;
export const COURTESY_RE = /^(ছবি: সৌজন্যে |Photo: courtesy of |फ़ोटो: सौजन्य )/;
