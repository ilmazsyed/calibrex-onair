// The house writing style the wire desk, briefs, explainers and the e-paper follow, per
// language. A site sets its own in `site.writing` (OnAir's wizard: a paragraph or a list of
// rules per language); without one, these plain defaults are used. They name no publication.

export const DEFAULT_WRITING = {
  bn: `Bengali style (follow strictly):
- Standard colloquial Bengali (চলিত ভাষা). Never সাধু ভাষা (no করিয়াছে, হইয়াছে, তাহার).
- Standard spellings and verb forms: হয়েছে, গিয়েছে, জানিয়েছেন, বলেছেন; common news words as readers know them (পুলিশ, দমকল, পুরসভা, রাজ্য সরকার, কেন্দ্র, বিধানসভা, লোকসভা).
- Short, clear sentences; one idea per sentence; active voice; the most important fact first; plain everyday words; English words only where Bengali readers use them (ট্রেন, হাসপাতাল, পুলিশ, ভোট).
- Attribution: “পুলিশ সূত্রে খবর”, “দমকল জানিয়েছে”, “তিনি বলেন”, “প্রশাসনের দাবি”. Never mention other news outlets.
- Respectful forms for named adults (তিনি, জানিয়েছেন). No exclamation marks, no rhetorical questions, no slang or clickbait. Keep it sober.
- Bengali digits (০–৯) for every number in the Bengali text; dates like ৭ নভেম্বর, times like সকাল ১০টা।
- Headline: a short sentence in the present or past tense with a comma pause (e.g. “বস্তিতে আগুন, পুড়ল একাধিক ঝুপড়ি”), no full stop at the end.`,
  en: `English style (follow strictly):
- Plain, clear English; short sentences; active voice; the most important fact first.
- Attribute claims to the people or bodies who made them ("police said", "the minister told reporters"). Never mention other news outlets.
- No exclamation marks, no rhetorical questions, no clickbait; neutral and sober.
- Headline: a short sentence case line with a verb, no full stop at the end.`,
  hi: `Hindi style (follow strictly):
- Plain standard Hindi (मानक हिंदी), the words readers use every day; English words only where Hindi readers use them.
- Short, clear sentences; active voice; the most important fact first.
- Attribution: “पुलिस के मुताबिक”, “उन्होंने कहा”. Never mention other news outlets.
- No exclamation marks, no rhetorical questions, no clickbait; neutral and sober.
- Headline: a short sentence with a verb, no full stop at the end.`
};

const LANG_NAME = { bn: "Bengali", en: "English", hi: "Hindi" };

// One language's style: the site's own, or the default.
export function writingStyle(site, lang) {
  const own = site?.writing?.[lang];
  const text = Array.isArray(own) ? own.map(r => `- ${r}`).join("\n") : String(own || "").trim();
  return text ? `${LANG_NAME[lang] || lang} house style (follow strictly):\n${text.replace(/^[^\n]*house style[^\n]*\n/i, "")}` : DEFAULT_WRITING[lang] || "";
}

// Every language the desk writes, together (the desk writes Bengali, English and Hindi in one call).
export const writingStyles = (site, langs = ["bn", "en", "hi"]) => langs.map(l => writingStyle(site, l)).filter(Boolean).join("\n\n");
