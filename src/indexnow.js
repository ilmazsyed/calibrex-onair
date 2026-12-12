// IndexNow: new and updated stories are announced to search engines that take it (Bing, Yandex,
// Seznam, Naver…) within minutes, instead of waiting for them to crawl the sitemap. Google does
// not use IndexNow; it reads the sitemaps (robots.txt) and Search Console.
// Each site has its own key (src/seosettings.js), public by design: it is served at
// /indexnow.txt to prove the site is ours. Switched off in the control room (SEO & sharing), or
// when search engines may not list the site, nothing is sent.
import { seoSettings, indexNowKey } from "./seosettings.js";
import { storyPath } from "./store.js";
import { SITE_LANGS, DEFAULT_LANG } from "./site/runtime.js";

const get = async (env, k) => (await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(k).first().catch(() => null))?.value || "";
const put = (env, k, v) => env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(k, v).run();
const pre = l => l === DEFAULT_LANG ? "" : `/${l}`;

// The site's public address: SITE_URL, else the address readers reach it at (saved on a visit).
export const siteOrigin = async env => String(env.SITE_URL || await get(env, "site_origin") || "").replace(/\/+$/, "");

// Every ten minutes (the cron): the stories published or changed since the last call, in each
// language they are shown in, up to 100 addresses.
export async function indexNow(env) {
  const s = await seoSettings(env, true);
  if (!s.indexnow || !s.index) return { skipped: "switched off" };
  const o = await siteOrigin(env);
  if (!/^https:\/\//.test(o)) return { skipped: "no site address yet" };
  const last = await get(env, "indexnow_at"), now = new Date();
  if (last && now - Date.parse(last) < 10 * 60e3) return { waiting: true };
  const since = new Date(Math.max(Date.parse(last || 0) || 0, now - 6 * 3600e3)).toISOString();
  const { results } = await env.DB.prepare("SELECT slug, hidden_langs FROM articles WHERE status='published' AND pulled_at IS NULL AND published_at<=? AND (published_at>=? OR updated_at>=?) ORDER BY published_at DESC LIMIT 40")
    .bind(now.toISOString(), since, since).all().catch(() => ({ results: [] }));
  await put(env, "indexnow_at", now.toISOString());
  if (!results.length) return { sent: 0 };
  const urls = results.flatMap(r => SITE_LANGS.filter(l => !String(r.hidden_langs || "").split(",").includes(l)).map(l => `${o}${pre(l)}${storyPath(r)}`)).slice(0, 100);
  const key = await indexNowKey(env);
  const res = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(o).host, key, keyLocation: `${o}/indexnow.txt`, urlList: urls }), signal: AbortSignal.timeout(10000) }).catch(() => null);
  await put(env, "indexnow_last", JSON.stringify({ at: now.toISOString(), sent: urls.length, status: res?.status || 0 })).catch(() => {});
  return { sent: urls.length, status: res?.status || 0 };
}
