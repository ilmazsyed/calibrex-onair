// Tests for the site layer: configuration, the files made from it, desks and the Worker slot.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveSite, validateSite, DEFAULT_SITE, requiredKeys, mergeSite } from "../src/site/config.js";
import { renderSiteFiles, contrast, paletteWarnings, htmlTokens, fillTokens } from "../src/site/render.js";
import { resolveDesks, makeCategorizer } from "../src/site/desks.js";
import { fillWorkerSite } from "../src/site/fill.js";

const LAGOS = {
  id: "lagos-live", name: { en: "Lagos Live" }, languages: { default: "en", enabled: ["en"] },
  desks: [{ slug: "lagos", name: { en: "Lagos" }, kind: "place", keywords: ["Lagos", "Ikeja"] }, { slug: "world" }, { slug: "sport" }],
  palette: { primary: "#0B7A43", secondary: "#0E3B2E", accent: "#F28C28", ink: "#121512", bg: "#FBFAF6" }
};

test("the default site is valid", () => assert.deepEqual(validateSite(DEFAULT_SITE), []));

test("bad input is refused with reasons", () => {
  assert.throws(() => resolveSite({ name: { en: "" } }), /name.en is required/);
  assert.throws(() => resolveSite({ palette: { primary: "red" } }), /palette.primary/);
  assert.throws(() => resolveSite({ languages: { default: "fr", enabled: ["fr"] } }), /languages.default/);
  assert.throws(() => resolveSite({ name: { en: "A <b>news</b>" } }), /must not contain/);
  assert.throws(() => resolveSite({ desks: [{ slug: "Bad Slug" }] }), /desk slug/);
  assert.throws(() => resolveSite({ layout: { home: "nope" } }), /home must be one of/);
});

test("arrays replace, objects merge", () => {
  const s = mergeSite(DEFAULT_SITE, { desks: [{ slug: "x" }], palette: { primary: "#000000" } });
  assert.equal(s.desks.length, 1);
  assert.equal(s.palette.secondary, DEFAULT_SITE.palette.secondary);
});

test("every site file is made, and names never leak from another brand", () => {
  const { files } = renderSiteFiles(LAGOS);
  for (const f of ["site.json", "site.js", "site.css", "manifest.webmanifest", "brand/logo.svg", "brand/icon.svg"]) assert.ok(files[f], f);
  const all = Object.values(files).join("\n");
  assert.match(all, /Lagos Live/);
  assert.doesNotMatch(all, /rashtrix|raisina|রাষ্ট্রিক্স/i);
  assert.match(files["site.css"], /--red:#0B7A43/);
  assert.equal(JSON.parse(files["manifest.webmanifest"]).theme_color, "#0B7A43");
});

test("an uploaded logo is used as it is, never redrawn", () => {
  const { files } = renderSiteFiles({ ...LAGOS, logo: { src: "/brand/logo.png", width: 400, height: 100, alt: "Lagos Live" } });
  assert.equal(files["brand/logo.svg"], undefined);
  assert.match(files["site.js"], /\/brand\/logo\.png/);
});

test("the accent is darkened until it reads as text", () => {
  const { files } = renderSiteFiles({ ...LAGOS, palette: { ...LAGOS.palette, accent: "#FFE600" } });
  const ink = files["site.css"].match(/--gold-ink:(#[0-9A-F]{6})/)[1];
  assert.ok(contrast(ink, LAGOS.palette.bg) >= 4.5);
});

test("pale palettes are warned about", () => {
  assert.ok(paletteWarnings({ ...LAGOS.palette, primary: "#F5F5F0" }).length > 0);
  assert.equal(paletteWarnings(LAGOS.palette).length, 0);
});

test("HTML tokens are filled and escaped", () => {
  const t = htmlTokens(resolveSite({ ...LAGOS, tagline: { en: "News & views" } }));
  assert.equal(fillTokens("<title>__SITE_TITLE__</title>", t), "<title>Lagos Live — News &amp; views</title>");
});

test("stories are filed on the customer's own desks", () => {
  const c = makeCategorizer(resolveDesks(LAGOS.desks));
  assert.equal(c.categorize("Traffic in Ikeja this morning"), "Lagos");
  assert.equal(c.categorize("Elections in Ghana"), "World");
  assert.equal(c.categorize("Cricket world cup final"), "Sports");
});

test("presets keep the Bengal region pack working", () => {
  const c = makeCategorizer(resolveDesks(["kolkata", "west-bengal", "india", "probashi-bangali", "world", "sport", "entertainment"].map(slug => ({ slug }))));
  assert.equal(c.categorize("Fire in Howrah station"), "Kolkata");
  assert.equal(c.categorize("BJP fields actress in Siliguri"), "West Bengal");
  assert.equal(c.categorize("Durga Puja in London draws Bengalis abroad"), "Probashi Bangali");
  assert.equal(c.categorize("Mohun Bagan win the derby in Kolkata"), "Sports");
});

test("the Worker slot is filled exactly once", () => {
  const bundle = 'const SLOT = { json: "__SITE_JSON__" };';
  const out = fillWorkerSite(bundle, resolveSite(LAGOS));
  assert.equal(JSON.parse(JSON.parse(out.match(/json: (".*")/)[1])).name.en, "Lagos Live");
  assert.throws(() => fillWorkerSite("no slot", {}), /found 0/);
});

test("keys follow the features chosen", () => {
  const keys = requiredKeys(resolveSite({ ...LAGOS, features: { wire: true, tvHorizontal: false, tvVertical: false, listen: false, library: false } }));
  assert.ok(keys.includes("GEMINI_API_KEY"));
  assert.ok(!keys.includes("YOUTUBE_API_KEY"));
});

test("the code only uses brand pictures the site layer makes", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const made = new Set(Object.keys(renderSiteFiles({}).files).filter(f => f.startsWith("brand/")).map(f => "/" + f));
  const root = new URL("../", import.meta.url).pathname;
  const files = [...readdirSync(root + "src").filter(f => /\.(js|css)$/.test(f)).map(f => "src/" + f), ...readdirSync(root).filter(f => f.endsWith(".html"))];
  const bad = [];
  for (const f of files) for (const m of readFileSync(root + f, "utf8").matchAll(/\/brand\/[\w.-]+\.(webp|png|jpe?g|svg)/g)) if (!made.has(m[0])) bad.push(`${f}: ${m[0]}`);
  assert.deepEqual(bad, []);
});

test("every file imports the site names it uses", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const root = new URL("../", import.meta.url).pathname;
  const runtime = readFileSync(root + "src/site/runtime.js", "utf8");
  const names = [...runtime.matchAll(/export (?:const|function|let) ([A-Z]\w*)/g)].map(m => m[1]).concat(["SITE", "TZ", "zoned", "fromZoned", "tzLabel", "zoneDay", "tzOffset"]);
  const bad = [];
  for (const f of [...readdirSync(root + "src").filter(f => f.endsWith(".js")).map(f => "src/" + f), "admin.js"]) {
    const s = readFileSync(root + f, "utf8").replace(/\/\/[^\n]*/g, "");
    const imported = new Set([...s.matchAll(/import \{([^}]*)\} from/g)].flatMap(m => m[1].split(",").map(x => x.trim().split(" as ").pop())));
    const declared = new Set([...s.matchAll(/(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)/g)].map(m => m[1]));
    for (const n of names) if (new RegExp(`(?<![\\w.$])${n}\\b(?!\\s*:)`).test(s) && !imported.has(n) && !declared.has(n)) bad.push(`${f}: ${n}`);
  }
  assert.deepEqual(bad, []);
});
