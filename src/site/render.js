// Turns a site configuration into the files that make the core build look and read as the
// customer's own: /site.json, /site.js, /site.css, /manifest.webmanifest and, when the customer
// has not uploaded them, a wordmark logo and an icon drawn from their name and colours.
//
// Used by the Vite build (with site.config.json, for local work) and by Calibrex OnAir when it
// builds a customer's app. Pure functions, no imports beyond config.js.

import { resolveSite, pick, LANGUAGES } from "./config.js";

// ---- colour helpers -------------------------------------------------------------------------
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex = ([r, g, b]) => "#" + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
const lum = h => {
  const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// Text that reads on a colour: white or the ink, whichever contrasts more.
const onColour = (c, ink) => (contrast(c, "#FFFFFF") >= contrast(c, ink) ? "#FFFFFF" : ink);
// The accent darkened until it reads as text on white (WCAG AA, 4.5:1).
const readable = (c, bg) => { let out = c; for (let i = 0; i < 20 && contrast(out, bg) < 4.5; i++) out = mix(out, "#000000", 0.12); return out; };
const triplet = c => rgb(c).join(" ");

// Palette warnings for the OnAir wizard (shown, not enforced).
export function paletteWarnings(p) {
  const w = [];
  if (contrast(p.ink, p.bg) < 7) w.push("Text and background are close: body text will be hard to read.");
  if (contrast(p.primary, p.bg) < 3) w.push("The brand colour is pale against the background: buttons and the live tag will not stand out.");
  if (contrast(p.primary, p.secondary) < 1.4) w.push("The brand and second colours are nearly the same: on-air bands will look flat.");
  return w;
}

// ---- fonts ----------------------------------------------------------------------------------
const family = name => `"${name}"`;
export function fontFamilies(site) {
  const f = site.fonts, langs = site.languages.enabled;
  const extra = key => langs.map(l => f.scripts?.[l]?.[key]).filter(Boolean);
  return {
    headline: [f.headline, ...extra("headline")],
    body: [f.body, ...extra("body")],
    display: [f.display, ...extra("body")]
  };
}
export function googleFontsUrl(site) {
  const fam = fontFamilies(site);
  const names = [...new Set([...fam.headline, ...fam.body, ...fam.display])];
  const q = names.map(n => "family=" + n.replace(/ /g, "+") + ":wght@400;500;600;700;800").join("&");
  return `https://fonts.googleapis.com/css2?${q}&display=swap`;
}

// ---- files ----------------------------------------------------------------------------------
export function siteCss(site) {
  const p = site.palette, fam = fontFamilies(site);
  const stack = (list, tail) => [...list.map(family), tail].join(",");
  const deep = mix(p.primary, "#000000", 0.26);
  const vars = {
    "--bg": p.bg, "--ink": p.ink, "--ink-2": mix(p.ink, p.bg, 0.18), "--muted": mix(p.ink, p.bg, 0.4),
    "--line": `rgb(${triplet(p.ink)} / .1)`,
    "--red": p.primary, "--red-deep": deep, "--red-rgb": triplet(p.primary), "--on-red": onColour(p.primary, p.ink),
    "--live": p.primary,
    "--maroon": p.secondary, "--maroon-rgb": triplet(p.secondary), "--on-maroon": onColour(p.secondary, p.ink),
    "--gold": p.accent, "--gold-rgb": triplet(p.accent), "--gold-ink": readable(p.accent, p.bg), "--saffron": p.accent,
    "--ink-rgb": triplet(p.ink),
    "--brand": p.primary, "--brand-2": p.secondary, "--accent": p.accent,
    "--serif": stack(fam.headline, "Georgia,serif"),
    "--sans": stack(fam.body, "system-ui,-apple-system,'Segoe UI',sans-serif"),
    "--display": stack(fam.display, "Arial,sans-serif"),
    "--mono": stack(fam.display, "ui-sans-serif,sans-serif"),
    "--radius": `${Number(site.layout.radius) || 0}px`
  };
  const body = Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";");
  return `@import url("${googleFontsUrl(site)}");\n:root{${body}}\n`;
}

// What the browser code reads (window.SITE). Only what pages need: never secrets.
export function sitePublic(site) {
  const { schema, id, style, name, short, tagline, description, owner, editor, poweredBy, url, languages, region, desks, palette, layout, onair, social, contact, features } = site;
  return { schema, id, style, name, short, tagline, description, owner, editor, poweredBy, url, languages, region, desks, palette, layout, onair, social, contact, features, logo: logoInfo(site), icon: site.icon || { src: "/brand/icon.svg" } };
}
export function siteJs(site) {
  return `window.SITE=${JSON.stringify(sitePublic(site))};document.documentElement.dataset.layout=${JSON.stringify(`${site.layout.home} ${site.layout.header} ${site.layout.cards} ${site.layout.density}`)};\n`;
}

export function logoInfo(site) {
  return site.logo || { src: "/brand/logo.svg", width: 480, height: 120, alt: pick(site.name, site.languages.default) };
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// A plain wordmark from the name: used only until the customer uploads their own logo.
export function wordmarkSvg(site) {
  const p = site.palette, name = pick(site.name, "en").toUpperCase();
  // Bold caps run about 0.68 em a letter: size the name to fit, and squeeze only very long ones.
  const room = 420, fs = Math.max(26, Math.min(64, Math.floor(room / (0.68 * Math.max(name.length, 4)))));
  const fit = name.length * fs * 0.68 > room ? ` textLength="${room}" lengthAdjust="spacingAndGlyphs"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="120" viewBox="0 0 480 120"><rect width="480" height="120" rx="14" fill="${p.bg}"/><rect x="0" y="0" width="12" height="120" rx="6" fill="${p.primary}"/><text x="34" y="${Math.round(60 + fs * 0.35)}"${fit} font-family="${esc(site.fonts.display)},Arial,sans-serif" font-weight="800" font-size="${fs}" letter-spacing="1" fill="${p.ink}">${esc(name)}</text></svg>`;
}

// A square app icon from the first letter: used only until the customer uploads their own.
export function iconSvg(site) {
  const p = site.palette, letter = (pick(site.short, "en") || pick(site.name, "en")).trim()[0]?.toUpperCase() || "N";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="${p.primary}"/><rect x="40" y="40" width="432" height="432" rx="84" fill="none" stroke="${p.accent}" stroke-width="10"/><text x="256" y="350" text-anchor="middle" font-family="${esc(site.fonts.display)},Arial,sans-serif" font-weight="800" font-size="300" fill="${onColour(p.primary, p.ink)}">${esc(letter)}</text></svg>`;
}

export function manifest(site) {
  const lang = site.languages.default, icon = site.icon;
  const icons = icon
    ? [{ src: icon.src192 || icon.src, sizes: "192x192", type: "image/png", purpose: "any" }, { src: icon.src512 || icon.src, sizes: "512x512", type: "image/png", purpose: "any" }, { src: icon.maskable || icon.src512 || icon.src, sizes: "512x512", type: "image/png", purpose: "maskable" }]
    : [{ src: "/brand/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }];
  return {
    id: "/", name: pick(site.name, "en"), short_name: pick(site.short, "en") || pick(site.name, "en"),
    description: pick(site.description, lang), lang: LANGUAGES[lang].locale, dir: "ltr",
    start_url: "/?source=pwa", scope: "/", display: "standalone", display_override: ["standalone", "minimal-ui"],
    orientation: "any", background_color: site.palette.bg, theme_color: site.palette.primary, categories: ["news"],
    prefer_related_applications: false, icons,
    shortcuts: [
      { name: pick({ en: "Latest", bn: "সর্বশেষ খবর", hi: "ताज़ा ख़बरें" }, lang), url: "/live" },
      ...site.desks.slice(0, 2).map(d => ({ name: pick(d.name, lang), url: `/desk/${d.slug}` })),
      { name: pick({ en: "Saved", bn: "সেভ করা খবর", hi: "सहेजी ख़बरें" }, lang), url: "/saved" }
    ]
  };
}

// Tokens in the core's HTML pages, filled per site (OnAir does this when it builds an app).
export function htmlTokens(site) {
  const lang = site.languages.default;
  const name = pick(site.name, lang), tagline = pick(site.tagline, lang);
  return {
    "__SITE_LANG__": LANGUAGES[lang].locale,
    "__SITE_NAME__": esc(name),
    "__SITE_NAME_EN__": esc(pick(site.name, "en")),
    "__SITE_SHORT__": esc(pick(site.short, "en") || pick(site.name, "en")),
    "__SITE_TAGLINE__": esc(tagline),
    "__SITE_TITLE__": esc(tagline ? `${name} — ${tagline}` : name),
    "__SITE_DESCRIPTION__": esc(pick(site.description, lang)),
    "__SITE_PRIMARY__": site.palette.primary,
    "__SITE_INK__": site.palette.ink,
    "__SITE_OG_LOCALE__": LANGUAGES[lang].locale.replace("-", "_"),
    "__SITE_X__": esc(site.social?.x ? "@" + site.social.x.replace(/^@/, "") : ""),
    "__SITE_FONTS_URL__": esc(googleFontsUrl(site))
  };
}
export const fillTokens = (text, tokens) => text.replace(/__SITE_[A-Z_]+__/g, t => (t in tokens ? tokens[t] : t));

// Every per-site file, as { path: content }. Logo and icon are drawn only when not uploaded.
export function renderSiteFiles(input) {
  const site = resolveSite(input);
  const files = {
    "site.json": JSON.stringify(site, null, 2) + "\n",
    "site.js": siteJs(site),
    "site.css": siteCss(site),
    "manifest.webmanifest": JSON.stringify(manifest(site), null, 2) + "\n"
  };
  if (!site.logo) files["brand/logo.svg"] = wordmarkSvg(site);
  if (!site.icon) files["brand/icon.svg"] = iconSvg(site);
  return { site, files };
}
