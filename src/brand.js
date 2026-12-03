// The customer's brand, from the site configuration (src/site/). The customer's logo is always
// shown whole, as uploaded: never cropped or redrawn. Until one is uploaded, a plain wordmark
// drawn from the name is used (/brand/logo.svg).
import { SITE, pick } from "./site/runtime.js";

const lang = SITE.languages.default;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const BRAND = {
  name: pick(SITE.name, "en"), short: pick(SITE.short, "en"),
  nameIn: l => pick(SITE.name, l), shortIn: l => pick(SITE.short, l),
  owner: SITE.owner, editor: SITE.editor, poweredBy: SITE.poweredBy,
  tagline: pick(SITE.tagline, lang), taglineIn: l => pick(SITE.tagline, l),
  red: SITE.palette.primary, maroon: SITE.palette.secondary, gold: SITE.palette.accent, ink: SITE.palette.ink,
  lang
};

const logo = SITE.logo;
const icon = SITE.icon || { src: "/brand/icon.svg" };
export const brandMark = (cls = "brand-mark") => `<span class="${cls}" aria-hidden="true"><img src="${esc(icon.src)}" alt="" width="64" height="64" decoding="async"></span>`;
export const fullLogo = (cls = "full-logo") => `<img class="${cls}" src="${esc(logo.src)}" alt="${esc(logo.alt || BRAND.name)}" width="${logo.width}" height="${logo.height}" decoding="async">`;
// A tagline split into its phrases (by ।, | or ·) for layouts that stack them.
export const taglineParts = (l = lang) => pick(SITE.tagline, l).split(/\s*[।|·]\s*/).filter(Boolean);
