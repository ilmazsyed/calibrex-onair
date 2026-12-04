// A new customer's starting site configuration.
import { DEFAULT_SITE, mergeSite, FEATURES, STYLES } from "../../src/site/config.js";

// A new customer's site: the chosen style's features and layout over the neutral defaults.
export function startingSite(name, style = "tv", id = "") {
  const st = STYLES[style] || STYLES.tv;
  return mergeSite(DEFAULT_SITE, {
    // (every language's text is set, so none of the neutral defaults' words is left behind)
    id, style, ...Object.fromEntries(["name", "short", "tagline", "description"].map(k => [k, { en: k === "name" || k === "short" ? name : "", bn: "", hi: "" }])), owner: name, poweredBy: "Calibrex OnAir",
    languages: { default: "en", enabled: ["en"] }, layout: st.layout,
    // Plain desks to start from; the wizard's Desks step names the newsroom's own.
    desks: [["news", "News"], ["world", "World"], ["business", "Business"], ["sport", "Sport"]].map(([slug, en]) => ({ slug, name: { en } })),
    features: Object.fromEntries(Object.entries(FEATURES).map(([k, f]) => [k, !!f.always || st.features.includes(k)]))
  });
}
