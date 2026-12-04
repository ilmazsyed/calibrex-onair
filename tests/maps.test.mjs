// The story map's outlines (public/tv/regions/<country>.json, scripts/make-region-maps.mjs): every
// country has its states or provinces, a box around its main land, and its id on the world map.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../public/tv/regions/", import.meta.url);
const files = readdirSync(dir).filter(f => /^[A-Z]{2}\.json$/.test(f));
const world = JSON.parse(readFileSync(new URL("../public/tv/map-world.json", import.meta.url)));
const map = cc => JSON.parse(readFileSync(new URL(`${cc}.json`, dir)));

test("the countries customers are in have their outlines", () => {
  assert.ok(files.length > 200);
  for (const cc of ["IN", "BD", "NG", "US", "GB", "KE", "ZA", "AE", "AU", "CA"]) {
    const m = map(cc);
    assert.ok(m.s.length >= 3, cc);
    assert.ok(world.some(c => c.id === m.country), `${cc}: on the world map`);
  }
});

test("each file is well formed, and its box is the main land", () => {
  for (const f of files) {
    const m = JSON.parse(readFileSync(new URL(f, dir)));
    const [w, s, e, n] = m.bbox;
    assert.ok(w <= e && s <= n, f);
    for (const x of m.s) { assert.ok(x.n && x.c?.length === 2 && x.r.length, `${f}: ${x.n}`); assert.ok(x.r.every(r => r.length >= 4), `${f}: ${x.n}`); }
  }
  const us = map("US").bbox, fr = map("FR").bbox;
  assert.ok(us[0] > -130 && us[2] < -60, "the United States: the 48 states, not Alaska");
  assert.ok(fr[0] > -10 && fr[3] > 45, "France: Europe, not French Guiana");
});

test("India keeps its hand-checked states", () => {
  const states = JSON.parse(readFileSync(new URL("../public/tv/map-states.json", import.meta.url)));
  assert.deepEqual(map("IN").s.map(x => x.n), states.map(x => x.n));
  assert.equal(map("IN").country, "356");
});

test("the TV reads the site's own country, not South Asia's", () => {
  const e = readFileSync(new URL("../src/engine.js", import.meta.url), "utf8");
  assert.ok(!/"356"|map-states\.json/.test(e));
  assert.match(e, /\/tv\/regions\/\$\{HOME_CC\}\.json/);
});
