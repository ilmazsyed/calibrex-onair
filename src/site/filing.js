// How the wire desk files a story, from the site's desks: the filing part of the model's
// instructions, the answer's choices, and the desk chosen from the model's answer.
//
// The model says where the story happened (city, district, state, country), how far it reaches
// (scope) and what kind of story it is (beat). Subject desks take their beat wherever the story
// happened. News goes by place: a city desk when the place is in its area, unless it is regional
// news (the government, the assembly, the courts), which goes to the desk the city lies within;
// then a region desk, then a country desk; anything abroad goes to the fallback desk.

const nf = t => String(t || "").normalize("NFC");
const test = (re, t) => Boolean(re) && new RegExp(nf(re.source), re.flags.replace("g", "")).test(nf(t));

// Regional news that happens in a city but belongs to the region's desk.
export const REGIONAL_LEVEL = /chief minister|\bcm\b|assembly|governor|high court|state government|\bminister|\bmla\b|election commission|নবান্ন|মুখ্যমন্ত্রী|বিধানসভা|রাজ্যপাল|হাইকোর্ট|হাই কোর্ট|রাজ্য সরকার|মন্ত্রী|বিধায়ক|নির্বাচন কমিশন|मुख्यमंत्री|विधानसभा|राज्यपाल|हाईकोर्ट|विधायक|मंत्री/i;

const countryName = code => {
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(String(code).toUpperCase()) || code; } catch { return code; }
};

export function filingModel(desks, site = {}) {
  const subjects = desks.filter(d => d.kind === "subject");
  const places = desks.filter(d => d.kind === "place").sort((a, b) => a.order - b.order);
  const at = level => places.filter(d => d.level === level);
  const bySlug = slug => desks.find(d => d.slug === slug);
  const fallback = places.find(d => d.fallback) || places[places.length - 1] || desks[0];
  const diaspora = at("diaspora")[0] || null;
  const home = site.region?.country ? countryName(site.region.country) : "";
  const beats = [...new Set(subjects.map(d => d.beat))];
  const scopes = ["city", "state", "national", "international", ...(diaspora ? ["diaspora"] : [])];
  const quote = d => `"${d.category}"`;
  const sporty = d => d?.ignoresHardNews;

  // The filing part of the instructions.
  const scopeLines = [
    `- "city": a local story in one city or town and its suburbs${at("city").length ? ` (${at("city").map(d => d.category).join(", ")})` : ""}: a fire, an accident, crime, civic works, the municipality, a local event.`,
    `- "state": a state or province, or a region as a whole: its government, its assembly, its high court, region-wide politics, a district.`,
    `- "national": ${home || "the country"} as a whole, or a part of it the site has no desk for: the national government, parliament, the supreme court, national politics, the economy, national sport.`,
    `- "international": events outside ${home || "the country"}, and foreign affairs where the event happened abroad.`,
    ...(diaspora ? [`- "diaspora": ${diaspora.about}. This applies whatever the beat, except sport.`] : [])
  ];
  const beatLines = [...subjects.map(d => `- "${d.beat}": ${d.about}.`),
    `- "news": everything else: politics, government, crime, courts, accidents, civic life, the economy, science. A crime, court case, accident or political story about a star or a sportsperson is "news".`];
  const deskLines = [...subjects.map(d => `- ${quote(d)}: beat "${d.beat}".`), ...places.map(d => `- ${quote(d)}: ${d.about}.`)];
  const prompt = `Also file the story correctly. First give "place": where the main event happened (city or town, district, state, country, in English; leave a part empty if the sources do not say). Then "scope":
${scopeLines.join("\n")}
Then "beat", the kind of story:
${beatLines.join("\n")}
Then "desk", which must match the beat (for a subject beat) or, for news, the place and scope:
${deskLines.join("\n")}
Give up to five short topic tags in English.`;

  // The desk, from the model's answer. The model's own desk is used only when it gives no place.
  const heads = out => `${out?.en?.title || ""} ${out?.bn?.title || ""} ${out?.hi?.title || ""}`;
  const isDesk = (name, kind) => desks.some(d => d.category === name && (!kind || d.kind === kind));
  function deskFor(out) {
    const subject = subjects.find(d => d.beat === out?.beat);
    if (diaspora && !sporty(subject) && (out?.scope === "diaspora" || test(diaspora.sure, `${heads(out)} ${out?.en?.dek || ""}`))) return diaspora.category;
    if (subject) return subject.category;
    if (isDesk(out?.desk, "subject")) return out.desk;
    const p = out?.place || {}, scope = out?.scope;
    if (![p.country, p.state, p.city].some(x => String(x || "").trim())) return isDesk(out?.desk, "place") ? out.desk : null;
    if (diaspora && scope === "diaspora") return diaspora.category;
    const country = String(p.country || "").trim(), state = String(p.state || "").trim(), local = `${p.city || ""} ${p.district || ""}`;
    const countryDesk = at("country").find(d => test(d.area, country) || (!country && test(d.re, `${state} ${local}`)));
    const regionDesk = at("region").find(d => test(d.area, state));
    const cityDesk = at("city").find(d => test(d.area, local) || (!local.trim() && regionDesk && regionDesk.slug === d.within && test(d.area, heads(out))));
    const homeKnown = at("country").length > 0;
    if (country && homeKnown && !countryDesk && !regionDesk && !cityDesk) return fallback.category;
    if (scope === "international" && !regionDesk && !cityDesk) return fallback.category;
    if (cityDesk) {
      // A city story stays on the city desk unless it is regional news, which goes up a level.
      if (scope === "city" || !test(REGIONAL_LEVEL, heads(out))) return cityDesk.category;
      return (bySlug(cityDesk.within) || regionDesk || cityDesk).category;
    }
    if (regionDesk) return regionDesk.category;
    if (countryDesk) return countryDesk.category;
    if (isDesk(out?.desk, "place")) return out.desk;
    return (at("country")[0] || fallback).category;
  }

  // A source made for one desk: a note for the model, and whether the result belongs there.
  const deskNote = d => `\n\nThese sources come from a feed for the ${d.category} desk (${d.about}). If the story does not belong on that desk, set "unusable": true with the reason "not for the ${d.category} desk".`;
  const belongs = (d, out) => deskFor(out) === d.category || test(d.sure, `${heads(out)} ${out?.en?.dek || ""}`);
  const admits = (category, text) => { const d = desks.find(x => x.category === category); return !d?.admits || d.admits(nf(text)); };

  return { prompt, beats, scopes, deskFor, deskNote, belongs, admits, diaspora, fallback: fallback.category, desk: name => desks.find(d => d.category === name) };
}
