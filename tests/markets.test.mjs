// The market board (src/site/exchanges.js): its own switch, and the exchange, currency and
// hours from the site, with India's Nifty 50 and rupee as one preset.
import test from "node:test";
import assert from "node:assert/strict";
import { marketOf, exchangeOpen, marketErrors, EXCHANGES } from "../src/site/exchanges.js";
import { isOn, cronOn, pathOn } from "../src/site/gates.js";
import { FEATURES, validateSite, DEFAULT_SITE, mergeSite } from "../src/site/config.js";

const all = Object.fromEntries(Object.keys(FEATURES).map(k => [k, true]));

test("the market board is its own switch, on the site with or without a TV channel", () => {
  assert.ok(isOn({ features: all }, "markets"));
  assert.ok(cronOn({ features: all }, "market brief"));
  assert.ok(!cronOn({ features: { ...all, markets: false } }, "market brief"));
  assert.ok(cronOn({ features: { ...all, markets: false } }, "tv sources"), "the TV runs on without it");
  const noTV = { features: { ...all, tvHorizontal: false, tvVertical: false } };
  assert.ok(isOn(noTV, "markets") && cronOn(noTV, "market brief"), "a newspaper has its Markets page");
  assert.ok(!pathOn({ features: { ...all, markets: false } }, "/markets"));
  assert.ok(!pathOn({ features: { ...all, markets: false } }, "/api/markets"));
});

test("the exchange follows the country, or the world board in its currency", () => {
  const india = marketOf({ region: { country: "IN" } });
  assert.equal(india.exchange, "in");
  assert.deepEqual(india.indices.map(x => x.sym), ["^NSEI", "^BSESN"]);
  assert.equal(india.stocks.length, 50);
  assert.equal(india.currency.code, "INR");
  assert.deepEqual(india.fx.map(x => x.sym), ["USDINR=X", "GBPINR=X", "EURINR=X"]);
  assert.equal(india.units.gold[1].en, "per 10 g");

  const us = marketOf({ region: { country: "US" } });
  assert.equal(us.exchange, "us");
  assert.equal(us.usdRate, null, "a dollar site needs no conversion");
  assert.deepEqual(us.units, {});

  const lagos = marketOf({ region: { country: "NG" } });
  assert.equal(lagos.exchange, "world");
  assert.equal(lagos.currency.code, "NGN");
  assert.equal(lagos.currency.sign, "₦");
  assert.deepEqual(lagos.fx.map(x => x.sym), ["USDNGN=X", "EURNGN=X", "GBPNGN=X"]);
  assert.equal(lagos.usdRate, "USDNGN=X");
  assert.equal(lagos.units.gold[1].en, "per ounce");
});

test("a site can change any part of its exchange", () => {
  const m = marketOf({ region: { country: "IN" }, market: { exchange: "gb", fx: ["usd", "inr"] } });
  assert.equal(m.exchange, "gb");
  assert.deepEqual(m.fx.map(x => x.code), ["USD", "INR"]);
  const own = marketOf({ market: { exchange: "world", indices: [["^N225", "Nikkei 225"]], currency: "JPY", tz: "Asia/Tokyo", hours: ["09:00", "15:30"] } });
  assert.equal(own.indices[0].name.bn, "Nikkei 225", "a missing name falls back to English");
  assert.equal(own.currency.code, "JPY");
  assert.ok(!own.fx.some(x => x.code === "JPY"), "never the home currency against itself");
});

test("market hours are the exchange's own", () => {
  const india = marketOf({ region: { country: "IN" } }), us = marketOf({ region: { country: "US" } });
  const wedNoonIST = new Date("2026-12-02T06:30:00Z");
  assert.ok(exchangeOpen(india, wedNoonIST));
  assert.ok(!exchangeOpen(us, wedNoonIST), "New York is asleep");
  assert.ok(!exchangeOpen(india, new Date("2026-12-05T06:30:00Z")), "Saturday");
});

test("site.market is checked", () => {
  assert.deepEqual(marketErrors(null), []);
  assert.deepEqual(marketErrors({ exchange: "in" }), []);
  assert.ok(marketErrors({ exchange: "mars" }).length);
  assert.ok(marketErrors({ currency: "rupees" }).length);
  assert.ok(marketErrors({ hours: ["9", "5"] }).length);
  assert.ok(validateSite(mergeSite(DEFAULT_SITE, { market: { exchange: "nyse" } })).some(e => e.startsWith("market.exchange")));
  for (const id of Object.keys(EXCHANGES)) assert.deepEqual(marketErrors({ exchange: id }), []);
});

test("no exchange is written into the market code", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../src/markets.js", import.meta.url), "utf8");
  assert.ok(!/NSEI|BSESN|INR=X|NIFTY/.test(s));
  const e = readFileSync(new URL("../src/engine.js", import.meta.url), "utf8");
  assert.ok(!/M\.(nifty|sensex|usd|gbp|eur)\b/.test(e));
});
