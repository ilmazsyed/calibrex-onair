// Editions: long reads as their own story kind, behind the "editions" switch.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isOn, pathOn } from "../src/site/gates.js";
import { FEATURES, DEFAULT_SITE, mergeSite, validateSite } from "../src/site/config.js";

test("editions are a switch of their own, and the page goes with it", () => {
  assert.equal(FEATURES.editions.group, "publishing");
  const on = mergeSite(DEFAULT_SITE, {}), off = mergeSite(DEFAULT_SITE, { features: { editions: false } });
  assert.equal(isOn(on, "editions"), true);
  assert.equal(pathOn(on, "/editions"), true);
  assert.equal(pathOn(off, "/editions"), false);
  // a single edition is a story page, there whether the series page is on or not
  assert.equal(pathOn(off, "/edition/some-slug"), true);
});

test("the newsletter link is part of the site's social links", () => {
  assert.equal(DEFAULT_SITE.social.newsletter, "");
  assert.deepEqual(validateSite(mergeSite(DEFAULT_SITE, { social: { newsletter: "https://example.com/subscribe" } })), []);
});

test("the core takes edition as a story kind and the reader has the page", () => {
  const worker = readFileSync(new URL("../src/worker.js", import.meta.url), "utf8");
  assert.match(worker, /STORY_KINDS = \[[^\]]*"edition"/);
  const main = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");
  assert.match(main, /editions: viewEditions/);
  assert.doesNotMatch(main, /editions: viewLive/);
  for (const k of ["Editions", "Long reads", "Subscribe to the newsletter", "No editions yet. New editions every week."]) {
    for (const f of ["bn", "hi"]) assert.ok(readFileSync(new URL(`../src/i18n/${f}.js`, import.meta.url), "utf8").includes(`\n  ${JSON.stringify(k)}:`), `${f}: ${k}`);
  }
});
