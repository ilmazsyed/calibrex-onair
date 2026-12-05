// The on-air language (src/site/onair.js): every phrase the code puts on air through oa("…") has
// an English and a Hindi form, and the newsreaders speak the on-air language, never a fixed one.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { WORDS } from "../src/site/onair-words.js";

const root = new URL("../", import.meta.url);
const files = [...readdirSync(new URL("src/", root)).filter(f => f.endsWith(".js")).map(f => `src/${f}`), "admin.js"];
const read = f => readFileSync(new URL(f, root), "utf8");
const BENGALI = /[ঀ-৿]/;

test("every on-air phrase has English and Hindi", () => {
  const missing = [];
  for (const f of files) {
    for (const m of read(f).matchAll(/\boa\(\s*(?:"((?:[^"\\]|\\.)*)"|`([^`$]*)`)\s*\)/g)) {
      const key = JSON.parse(`"${m[1] ?? m[2].replace(/"/g, '\\"')}"`);
      const w = WORDS[key];
      if (!w?.en || !w?.hi) missing.push(`${f}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("the English and Hindi phrases are written in their own scripts", () => {
  for (const [bn, w] of Object.entries(WORDS)) {
    assert.ok(BENGALI.test(bn), `key not in Bengali: ${bn}`);
    assert.ok(!BENGALI.test(w.en) && !BENGALI.test(w.hi), `Bengali left in: ${bn}`);
    assert.ok(/[ऀ-ॿ]/.test(w.hi) || /^[\w\s.·+▶&-]+$/.test(w.hi), `Hindi not in Devanagari: ${bn}`);
  }
});

test("the newsreaders speak the on-air language", () => {
  for (const f of files) {
    const s = read(f);
    for (const m of s.matchAll(/synthesize\([^)]*\)/g)) assert.ok(!/"bn-IN"/.test(m[0]), `${f}: a fixed Bengali voice: ${m[0]}`);
  }
  assert.match(read("src/bulletinvoice.js"), /`\$\{OA_TTS\}-Chirp3-HD-/);
});
