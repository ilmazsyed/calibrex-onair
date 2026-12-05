// Feature switches (src/site/gates.js).
import test from "node:test";
import assert from "node:assert/strict";
import { isOn, featureOfPath, pathOn, cronOn, GATES, CRON_GATES } from "../src/site/gates.js";
import { FEATURES } from "../src/site/config.js";

const all = Object.fromEntries(Object.keys(FEATURES).map(k => [k, true]));
const noTV = { features: { ...all, tvHorizontal: false, tvVertical: false } };

test("paths belong to the right feature", () => {
  const cases = { "/watch": "tv", "/en/watch": "tv", "/tv.html": "tv", "/shorts": "tvVertical", "/producer.html": "producer", "/producer": "producer",
    "/livefeed.html": "tv", "/live": null, "/coverage/x": "liveCoverage", "/api/admin/tv/desk": "tv", "/api/tts/x": "listen", "/api/tv/videos": "tv",
    "/admin.html#wire": "wire", "/admin.html#editorial": null, "/admin.html": null, "/epaper?lang=en": "epaper", "/newsprint.html": "epaper",
    "/studio.html": "studio", "/api/studio/guest": "studio", "/article/x": null, "/": null, "/community": "community", "/community-guidelines": null,
    "https://news.example.com/events": "events" };
  for (const [p, k] of Object.entries(cases)) assert.equal(featureOfPath(p), k, p);
});

test("a feature that is off takes its pages, desks and jobs with it", () => {
  assert.ok(!pathOn(noTV, "/watch"));
  assert.ok(!pathOn(noTV, "/pcr.html"), "the PCR needs a TV channel");
  assert.ok(!isOn(noTV, "producer"));
  assert.ok(pathOn(noTV, "/article/x"));
  assert.ok(pathOn(noTV, "/epaper"));
  assert.ok(!cronOn(noTV, "tv sources"));
  assert.ok(!cronOn(noTV, "rundowns"));
  assert.ok(cronOn(noTV, "wire desk"));
  assert.ok(cronOn(noTV, "indexnow"), "jobs no feature owns always run");
  const vOnly = { features: { ...all, tvHorizontal: false } };
  assert.ok(pathOn(vOnly, "/watch") && pathOn(vOnly, "/shorts") && isOn(vOnly, "pcr"));
  assert.ok(!pathOn({ features: { ...all, epaper: false } }, "/api/admin/epaper/send"));
});

test("every gated feature is a real feature", () => {
  for (const k of [...Object.keys(GATES), ...Object.keys(CRON_GATES)]) assert.ok(k === "tv" || FEATURES[k], k);
});

test("every gated job and page is one the app has", async () => {
  const { readFileSync, existsSync } = await import("node:fs");
  const root = new URL("../", import.meta.url).pathname;
  const worker = readFileSync(root + "src/worker.js", "utf8");
  const steps = new Set([...worker.matchAll(/await step\("([^"]+)"/g)].map(m => m[1]));
  for (const s of Object.values(CRON_GATES).flat()) assert.ok(steps.has(s), `cron step "${s}"`);
  const toml = readFileSync(root + "wrangler.toml", "utf8");
  for (const p of Object.values(GATES).flat().filter(p => /^\/[a-z]+$/.test(p) && existsSync(`${root}${p.slice(1)}.html`)))
    assert.ok(toml.includes(`"${p}.html"`), `${p}.html must run the Worker first, so its switch is checked`);
});
