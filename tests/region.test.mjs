// The site's region (src/site/region.js): desk keys, the bulletins' order, names, weather and map
// places, all from the site's own desks and region.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolveDesks } from "../src/site/desks.js";
import { regionModel, normDk, normRegion, normSeg } from "../src/site/region.js";

const PACK = JSON.parse(readFileSync(new URL("../docs/region-packs/bengal.json", import.meta.url), "utf8"));
const BENGAL = resolveDesks(["kolkata", "west-bengal", "india", "probashi-bangali", "world", "entertainment", "sport", "lifestyle"].map(slug => ({ slug })));
const bengal = regionModel(BENGAL, { region: PACK.region });

test("Bengal desks: keys, order and names come from the desks", () => {
  assert.equal(bengal.deskKey("Kolkata", "Fire in a market"), "city");
  assert.equal(bengal.deskKey("West Bengal", ""), "region");
  assert.equal(bengal.deskKey("India", ""), "country");
  assert.equal(bengal.deskKey("Probashi Bangali", ""), "country");
  assert.equal(bengal.deskKey("World", "ঢাকায় বিক্ষোভ"), "near");
  assert.equal(bengal.deskKey("Sports", ""), "sports");
  assert.equal(bengal.bulletinRank("West Bengal", "তৃণমূলের মিছিল"), 0);
  assert.equal(bengal.bulletinRank("Kolkata", "পুরসভার কাউন্সিলর"), 1);
  assert.equal(bengal.bulletinRank("India", "মোদীর সভা"), 2);
  assert.equal(bengal.bulletinRank("Kolkata", "রাস্তায় জল"), 4);
  assert.equal(bengal.bulletinRank("Entertainment", "নতুন ছবি"), 8);
  assert.equal(bengal.keyName("city", "bn"), "কলকাতা");
  assert.equal(bengal.keyName("near", "en"), "Bangladesh");
  assert.ok(bengal.inCity("Howrah station crowded"));
  assert.equal(bengal.weather[0].en, "Kolkata");
  assert.ok(bengal.weather.some(p => p.zone === "country"));
  assert.ok(bengal.places.some(p => p[0].startsWith("নৈহাটি")));
});

test("A Lagos site: nothing from Bengal", () => {
  const desks = resolveDesks([
    { slug: "lagos", name: { en: "Lagos" }, level: "city", within: "south-west", keywords: ["Lagos", "Ikeja", "Lekki"] },
    { slug: "south-west", name: { en: "South West" }, level: "region", keywords: ["Ogun", "Oyo", "Ibadan"] },
    { slug: "nigeria", name: { en: "Nigeria" }, level: "country", keywords: ["Abuja", "Kano", "Nigeria"], politics: ["APC", "PDP", "Tinubu"] },
    { slug: "world" }, { slug: "sport", preset: "sport" }
  ]);
  const m = regionModel(desks, { region: { country: "NG", weather: [{ name: { en: "Lagos" }, lat: 6.52, lon: 3.38 }] } });
  assert.equal(m.deskKey("Lagos", ""), "city");
  assert.equal(m.deskKey("Nigeria", ""), "country");
  assert.equal(m.deskKey("World", "Dhaka protest"), "world");
  assert.equal(m.bulletinRank("Nigeria", "Tinubu meets governors"), 2);
  assert.equal(m.bulletinRank("Nigeria", "Floods in Kano"), 5);
  assert.equal(m.near, null);
  assert.equal(m.homeName("en"), "Lagos");
  assert.deepEqual(m.homeDesks, ["Lagos", "South West"]);
  assert.ok(!m.places.some(p => /Kolkata|Naihati|Delhi/.test(p[0])));
  assert.equal(m.weather[0].en, "Lagos");
});

test("Keys stored before the region came from the site still read", () => {
  assert.equal(normDk("kolkata"), "city");
  assert.equal(normDk("bangladesh"), "near");
  assert.equal(normRegion("bengal"), "home");
  assert.equal(normRegion("neighbours"), "near");
  assert.equal(normSeg("kolkata10"), "home10");
});

test("No place is written into the engine", () => {
  const root = new URL("../", import.meta.url).pathname;
  const bad = [];
  for (const f of [...readdirSync(root + "src").filter(f => f.endsWith(".js")).map(f => "src/" + f), "admin.js"]) {
    const s = readFileSync(root + f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    if (/Kolkata|কলকাতা|West Bengal|পশ্চিমবঙ্গ|Probashi|24×7|২৪×৭/.test(s)) bad.push(f);
  }
  assert.deepEqual(bad, []);
});
