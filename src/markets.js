// The TV's market update (30 seconds after each weather briefing): the site's exchange (its
// indices, the day's top three gainers and losers among its leading stocks), crude oil, gold and
// silver, and the home currency against three others. The exchange comes from the site
// (site.market, src/site/exchanges.js; India's Nifty 50 and rupee is one preset). From Yahoo
// Finance's public chart data (delayed or last available; nothing is estimated), fetched by the
// minute cron every ten minutes while the exchange is open and every hour otherwise, kept in
// settings ("market_brief"). The whole board is the "markets" feature.
import { BRAND_EN, SITE_HOST, SITE } from "./site/runtime.js";
import { marketOf, exchangeOpen } from "./site/exchanges.js";

const MK = marketOf(SITE);
const UA = `Mozilla/5.0 (compatible; ${BRAND_EN.short.replace(/[^\w.-]+/g, "")}TV/1.0${SITE_HOST ? `; +https://${SITE_HOST}` : ""})`;
// One symbol's latest price and its change on the previous close. Indices use the day's 15-minute
// chart (for the sparkline, against the chart's previous close); everything else the last five
// daily bars, so the change is against the previous day's close (the one-day chart gives the
// currencies no previous close and showed them flat at 0.00%).
async function chart(symbol, i, interval = "1d") {
  const range = interval === "1d" ? "5d" : "1d";
  for (const host of i % 2 ? ["query2", "query1"] : ["query1", "query2"]) {
    try {
      const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(7000), cf: { cacheTtl: 60, cacheEverything: true } });
      if (!r.ok) continue;
      const res = (await r.json())?.chart?.result?.[0], m = res?.meta || {};
      const value = Number(m.regularMarketPrice);
      if (!Number.isFinite(value)) continue;
      const closes = (res.indicators?.quote?.[0]?.close || []).filter(v => v !== null && Number.isFinite(Number(v))).map(Number);
      // The previous close: the last daily bar from a day before the latest price's day.
      let prev = Number(m.chartPreviousClose ?? m.previousClose);
      if (interval === "1d") {
        const off = Number(m.gmtoffset) || 0, day = t => Math.floor((t + off) / 86400), today = day(Number(m.regularMarketTime) || Date.now() / 1000);
        const ts = res.timestamp || [], cl = res.indicators?.quote?.[0]?.close || [];
        prev = NaN;
        for (let k = ts.length - 1; k >= 0; k--) if (cl[k] != null && Number.isFinite(Number(cl[k])) && day(ts[k]) < today) { prev = Number(cl[k]); break; }
      }
      if (!Number.isFinite(prev)) prev = Number(m.previousClose ?? m.chartPreviousClose);
      const ok = Number.isFinite(prev) && prev;
      return { value, prev: ok ? prev : null, change: ok ? value - prev : null, pct: ok ? (value - prev) / prev * 100 : null, state: m.marketState || "", spark: closes.slice(-40) };
    } catch { /* the other host */ }
  }
  return null;
}
// Many symbols, a few at a time (Yahoo turns away fifty requests at once).
async function charts(symbols, size = 8) {
  const out = [];
  for (let i = 0; i < symbols.length; i += size) out.push(...await Promise.all(symbols.slice(i, i + size).map((s, j) => chart(s, i + j))));
  return out;
}
const marketHours = () => exchangeOpen(MK);
const round = (n, d = 2) => n == null ? null : Math.round(n * 10 ** d) / 10 ** d;
// Small currency rates (a yen in dollars) keep more decimals.
const roundFx = n => n == null ? null : round(n, Math.abs(n) < 10 ? 4 : 2);

// Commodities in the home currency, in the exchange's units (gold per 10 grams and silver per
// kilogram in India; per ounce elsewhere): the international price at today's rate, local duties
// and taxes not included.
function inHomeMoney(b) {
  const rate = b?.usdRate;
  if (!rate) return b;
  for (const [k, [factor, unit]] of Object.entries(MK.units)) {
    if (b[k] && b[k].loc == null) Object.assign(b[k], { loc: Math.round(b[k].value * rate * factor), locUnit: unit });
  }
  return b;
}

export async function marketBrief(env, { force = false } = {}) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key='market_brief'").first().catch(() => null);
  let have = null; try { have = row ? JSON.parse(row.value) : null; } catch { /* refetch */ }
  const age = have ? Date.now() - have.at : Infinity;
  // A brief for another exchange (the site changed it) or from before this one's format is
  // refreshed at once; one with no stocks (a failed round, or an exchange without them) soon.
  const same = have?.exchange === MK.exchange && Array.isArray(have.indices);
  if (!force && same && (have.all?.length || !MK.stocks.length) && age < (marketHours() ? 10 : 60) * 60e3) return have;
  if (!force && same && !have.all?.length && age < 5 * 60e3) return have;
  const COM = { crude: ["BZ=F", "Crude oil (Brent)", "অপরিশোধিত তেল", "कच्चा तेल"], gold: ["GC=F", "Gold", "সোনা", "सोना"], silver: ["SI=F", "Silver", "রুপো", "चांदी"] };
  const one = (q, name, extra = {}) => q ? { ...name, value: round(q.value), change: round(q.change), pct: round(q.pct), state: q.state, ...extra } : null;
  const [idx, com, fx, rate, stocks] = await Promise.all([
    Promise.all(MK.indices.map((x, i) => chart(x.sym, i, "15m"))),
    Promise.all(Object.values(COM).map((c, i) => chart(c[0], i + 1))),
    Promise.all(MK.fx.map((c, i) => chart(c.sym, i))),
    MK.usdRate ? (MK.fx.find(c => c.code === "USD") ? null : chart(MK.usdRate, 0)) : null,
    charts(MK.stocks.map(x => x.sym))
  ]);
  const indices = MK.indices.map((x, i) => one(idx[i], x.name, { spark: (idx[i]?.spark || []).map(v => round(v, 1)) })).filter(Boolean);
  const pick = {};
  Object.entries(COM).forEach(([k, [, en, bn, hi]], i) => { pick[k] = one(com[i], { en, bn, hi }); });
  const cur = MK.fx.map((c, i) => fx[i] ? { code: c.code, sign: c.sign, ...c.name, value: roundFx(fx[i].value), change: roundFx(fx[i].change), pct: round(fx[i].pct), state: fx[i].state } : null).filter(Boolean);
  const usdRate = MK.usdRate ? (cur.find(c => c.code === "USD")?.value ?? rate?.value ?? null) : null;
  const moved = MK.stocks.map((x, i) => stocks[i] && stocks[i].pct != null ? { ...x.name, value: round(stocks[i].value), change: round(stocks[i].change), pct: round(stocks[i].pct) } : null).filter(Boolean).sort((a, b) => b.pct - a.pct);
  // Every leading stock, for the market ticker (in index order, compact).
  const all = MK.stocks.map((x, i) => stocks[i] && stocks[i].pct != null ? [x.name.en, round(stocks[i].value), round(stocks[i].pct)] : null).filter(Boolean);
  // A failed round of stock prices keeps the last good list rather than emptying the ticker.
  const keep = !moved.length && have?.all?.length && have.exchange === MK.exchange;
  const out = {
    at: Date.now(), open: marketHours(), exchange: MK.exchange, home: { code: MK.currency.code, sign: MK.currency.sign, locale: MK.currency.locale, ...MK.currency.name },
    stockName: MK.stockName, indices, ...pick, fx: cur, usdRate,
    gainers: keep ? have.gainers : moved.slice(0, 3), losers: keep ? have.losers : moved.slice(-3).reverse(), all: keep ? have.all : all
  };
  inHomeMoney(out);
  // Only a brief with the indices in it replaces the last good one.
  if (indices.length) {
    await env.DB.prepare("INSERT INTO settings (key,value) VALUES ('market_brief',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(out)).run();
    return out;
  }
  return have;
}
// What the screens get (read only; the cron refreshes it).
export async function marketForScreens(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key='market_brief'").first().catch(() => null);
  try { const b = row ? JSON.parse(row.value) : null; return b?.exchange === MK.exchange && b.indices?.length ? inHomeMoney(b) : null; } catch { return null; }
}
