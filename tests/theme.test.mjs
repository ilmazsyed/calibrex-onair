// The theme engine: every layout and on-air choice has its look, the starting palettes read well,
// and font names and corners are checked before they reach the site's CSS.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LAYOUTS, ONAIR_LOOK, PALETTES, STYLES, THEMES, FONT_CHOICES, DEFAULT_SITE, mergeSite, validateSite } from "../src/site/config.js";
import { paletteWarnings, siteCss, siteJs, deskCss } from "../src/site/render.js";

const css = f => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const site = over => mergeSite(DEFAULT_SITE, over);

test("every layout choice but the first (style.css's own) has rules", () => {
  const layouts = css("layouts.css"), tv = css("tvlook.css");
  for (const [k, choices] of Object.entries(LAYOUTS)) {
    if (k === "radius") continue;
    for (const c of choices.slice(1)) {
      if (ONAIR_LOOK.includes(k)) assert.match(tv, new RegExp(`\\.tvp\\[data-${k === "background" ? "bg" : k}=${c}\\]`), `${k}: ${c}`);
      else assert.ok(layouts.includes(`data-layout~="${c}"`), `${k}: ${c}`);
    }
  }
  // the choices never share a word, since they sit together on <html data-layout>
  const words = ["home", "header", "cards", "density"].flatMap(k => LAYOUTS[k]);
  assert.equal(new Set(words).size, words.length);
});

test("the player and the pages carry the site's look", () => {
  assert.match(css("engine.js"), /data-jacket="\$\{LOOK\.jacket\}" data-ticker="\$\{LOOK\.ticker\}" data-bg="\$\{LOOK\.background\}"/);
  assert.match(css("tv.css"), /^@import "\.\/tvlook\.css";/);
  assert.match(css("main.js"), /import "\.\/layouts\.css";/);
  assert.match(siteJs(site({ layout: { home: "river", header: "centered", cards: "outline", density: "airy" } })), /dataset\.layout="river centered outline airy solid"/);
});

test("the starting palettes all read well", () => {
  for (const [k, p] of Object.entries(PALETTES)) assert.deepEqual(paletteWarnings(p), [], k);
});

test("choices are checked", () => {
  assert.deepEqual(validateSite(site({ onair: { jacket: "slant", ticker: "crawl", background: "gradient" } })), []);
  assert.ok(validateSite(site({ onair: { background: "stars" } })).some(e => e.startsWith("background")));
  assert.ok(validateSite(site({ layout: { header: "floating" } })).some(e => e.startsWith("header")));
  assert.ok(validateSite(site({ layout: { radius: 90 } })).some(e => e.startsWith("layout.radius")));
});

test("font names cannot break out of the site's CSS", () => {
  for (const f of [...FONT_CHOICES.headline, ...FONT_CHOICES.body, ...FONT_CHOICES.display, ...FONT_CHOICES.bn.body, ...FONT_CHOICES.hi.headline])
    assert.deepEqual(validateSite(site({ fonts: { body: f } })), [], f);
  assert.ok(validateSite(site({ fonts: { body: 'Inter";}body{background:url(x)' } })).length);
  assert.ok(validateSite(site({ fonts: { scripts: { bn: { body: "x}y" } } } })).length);
  assert.match(siteCss(site({ fonts: { headline: "Lora" } })), /--serif:"Lora"/);
});

test("no fixed brand reds, maroons or golds are left in the core's CSS", async () => {
  const { FILES, leftovers } = await import("../scripts/palette-shades.mjs");
  for (const f of FILES) { let s; try { s = css(f.replace(/^src\//, "")); } catch { continue; } assert.deepEqual(leftovers(s), [], f); }
  const v = siteCss(site({}));
  for (const k of ["--red-d5", "--red-l9-rgb", "--maroon-d9", "--gold-l6"]) assert.ok(v.includes(k + ":"), k);
});

test("more looks: sixteen palettes, gradient fill, starting styles and a dark start", () => {
  assert.ok(Object.keys(PALETTES).length >= 16);
  for (const [k, st] of Object.entries(STYLES)) {
    assert.deepEqual(validateSite(site({ layout: st.layout })), [], k);
    assert.match(siteJs(site({ layout: st.layout })), new RegExp(`dataset\\.layout="${st.layout.home} `), k);
  }
  assert.match(siteJs(site({ layout: { fill: "gradient" } })), / gradient"/);
  assert.ok(validateSite(site({ layout: { fill: "rainbow" } })).some(e => e.startsWith("fill")));
  assert.deepEqual(THEMES, ["light", "dark"]);
  assert.match(siteJs(site({ layout: { theme: "dark" } })), /localStorage\.getItem\("rw-theme"\)\)document\.documentElement\.dataset\.theme="dark"/);
  assert.doesNotMatch(siteJs(site({})), /dataset\.theme/);
  assert.ok(validateSite(site({ layout: { theme: "sepia" } })).some(e => e.startsWith("theme")));
});

test("a desk's own colour reaches its sections, and nothing else gets in", () => {
  const s = site({ desks: [{ slug: "sport", name: { en: "Sport" }, color: "#13795B" }, { slug: "world", name: { en: "World" } }] });
  assert.deepEqual(validateSite(s), []);
  const c = deskCss(s);
  assert.match(c, /\[data-desk-slug="sport"\]\{--desk:#13795B;--desk-rgb:19 121 91;/);
  assert.doesNotMatch(c, /world/);
  assert.ok(siteCss(s).includes(c));
  assert.ok(validateSite(site({ desks: [{ slug: "sport", name: { en: "Sport" }, color: "red;}x{" }] })).some(e => /color/.test(e)));
  assert.match(css("main.js"), /data-desk-slug="\$\{esc\(DESK_SLUG\[d\]/);
  assert.match(css("layouts.css"), /:where\(\[data-desk-slug\]\)\{--desk:var\(--red\)/);
});
