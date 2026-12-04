// Moves fixed reds, maroons and golds in the core's CSS onto the site's palette.
//
// The core's designs were drawn in one house red, maroon and gold. Each of those colours (and its
// lighter and darker shades) is replaced by the nearest step of the site's own colour scale, which
// /site.css defines (src/site/render.js shadeVars): --red-d1 … --red-d9 darker, --red-l1 … --red-l9
// lighter, the same for --maroon and --gold, and an -rgb triplet of each for alpha colours.
// Greys, blues, greens and the colours of other companies' marks (YouTube, WhatsApp…) are left.
//
//   node scripts/palette-shades.mjs            rewrite the files
//   node scripts/palette-shades.mjs --check    fail if a fixed brand colour is left (the tests run this)

import { readFileSync, writeFileSync } from "node:fs";

export const FILES = ["src/style.css", "src/tv.css", "src/tvlook.css", "src/layouts.css", "src/epaperview.css"];
// The house colours the designs were drawn in, as the reference of each family's scale.
const REF = { red: "#e0101a", maroon: "#9a3a3f", gold: "#f2c14e" };
// Lines about other companies' marks keep their own colours.
const THEIRS = /youtube|\byt-|whatsapp|facebook|telegram|linkedin|twitter|\bx-share|instagram|google|apple|android|tribar|flag/i;

const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
function hsl([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
// Which family a colour belongs to, or null to leave it.
export function familyOf(hex) {
  const [h, s, l] = hsl(rgbOf(hex));
  if (l < 0.03 || l > 0.97) return null;
  if ((h >= 342 || h <= 14) && s >= 0.35) return s >= 0.62 ? "red" : "maroon";
  if (h >= 30 && h <= 56 && s >= 0.5 && l >= 0.25) return "gold";
  return null;
}
// The step on the family's scale: "" (the colour itself), "d1".."d9" or "l1".."l9".
export function stepOf(hex, fam) {
  const l = hsl(rgbOf(hex))[2], ref = hsl(rgbOf(REF[fam]))[2];
  if (Math.abs(l - ref) < 0.04) return "";
  const t = l < ref ? 1 - l / ref : (l - ref) / (1 - ref), n = Math.max(1, Math.min(9, Math.round(t * 10)));
  return (l < ref ? "d" : "l") + n;
}
const varOf = (hex, fam) => { const st = stepOf(hex, fam); return st ? `--${fam}-${st}` : `--${fam === "red" ? "red" : fam}`; };
const toHex = (r, g, b) => "#" + [r, g, b].map(v => (+v).toString(16).padStart(2, "0")).join("");

export function recolour(css) {
  let changed = 0;
  const out = css.split("\n").map(line => {
    if (THEIRS.test(line)) return line;
    // #rrggbb
    line = line.replace(/#([0-9a-fA-F]{6})\b/g, (m, x) => { const f = familyOf("#" + x); if (!f) return m; changed++; return `var(${varOf("#" + x, f)})`; });
    // rgb(r,g,b) / rgba(r,g,b,a) with numbers
    line = line.replace(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+%?)\s*)?\)/g, (m, r, g, b, a) => {
      const hex = toHex(r, g, b), f = familyOf(hex); if (!f) return m; changed++;
      const v = varOf(hex, f); return a == null ? `var(${v})` : `rgb(var(${v}-rgb) / ${a})`;
    });
    return line;
  }).join("\n");
  return { css: out, changed };
}

// Anything left that should not be.
export function leftovers(css) {
  const bad = [];
  css.split("\n").forEach((line, i) => {
    if (THEIRS.test(line)) return;
    for (const m of line.matchAll(/#([0-9a-fA-F]{6})\b/g)) if (familyOf("#" + m[1])) bad.push(`${i + 1}: ${m[0]}`);
    for (const m of line.matchAll(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/g)) if (familyOf(toHex(m[1], m[2], m[3]))) bad.push(`${i + 1}: ${m[0]})`);
  });
  return bad;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const check = process.argv.includes("--check");
  let fail = 0;
  for (const f of FILES) {
    let src; try { src = readFileSync(f, "utf8"); } catch { continue; }
    if (check) { const b = leftovers(src); if (b.length) { fail++; console.error(`${f}: fixed brand colours left:\n  ${b.slice(0, 20).join("\n  ")}`); } continue; }
    const { css, changed } = recolour(src);
    if (changed) writeFileSync(f, css);
    console.log(`${f}: ${changed} colours moved onto the palette`);
  }
  if (fail) process.exit(1);
}
