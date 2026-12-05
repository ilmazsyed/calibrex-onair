import { SITE, SITE_HOST } from "./site/runtime.js";
import { resolveDesks, makeCategorizer } from "./site/desks.js";
import { BRAND_EN } from "./site/runtime.js";
// Wire sources (publisher RSS) and fact extraction for the the site wire desk.
// Every source is public and keyless. Nothing is fabricated: a failed source is reported
// as unavailable and simply contributes no items.

const UA = `Mozilla/5.0 (compatible; ${BRAND_EN.short.replace(/[^\w.-]+/g, "")}Wire/1.0${SITE_HOST ? `; +https://${SITE_HOST}` : ""})`;

// Small per-isolate cache so bursts of visitors share one upstream fetch.
const memo = new Map();
export async function cached(key, ttlMs, fn) {
  const hit = memo.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  const value = await fn();
  memo.set(key, { value, expires: Date.now() + ttlMs });
  if (memo.size > 200) memo.delete(memo.keys().next().value);
  return value;
}

/* ---------------- Text helpers ---------------- */

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", rupee: "₹" };
export function decodeEntities(s = "") {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}
const stripTags = (s = "") => s.replace(/<[^>]*>/g, " ");
const squash = (s = "") => s.replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
const cdata = (s = "") => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
export const plain = (s = "") => squash(decodeEntities(stripTags(cdata(s))));

// The desks come from the site (src/site/desks.js: presets and the customer's own keywords).
export const DESK_SET = resolveDesks(SITE.desks);
const CAT = makeCategorizer(DESK_SET);
export const DESKS = DESK_SET.map(d => d.category);
export const PLACE_DESKS = DESK_SET.filter(d => d.kind === "place").map(d => d.category);
export const SUBJECT_DESKS = DESK_SET.filter(d => d.kind === "subject").map(d => d.category);
export const FALLBACK_DESK = CAT.fallback;
export const subjectDesk = CAT.subjectDesk;
export const placeDesk = CAT.placeDesk;
export const categorize = CAT.categorize;
export const isDesk = d => DESKS.includes(d);
// The language a headline is written in, from its script.
export const scriptLang = t => /[\u0980-\u09FF]/.test(t) ? "bn" : /[\u0900-\u097F]/.test(t) ? "hi" : "en";

/* ---------------- Wire sources: RSS / Atom ---------------- */
// The approved outlets are kept in D1 (control room → Wire sources); nothing is hard-coded here.

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1] : "";
}
function attr(block, tagName, attrName) {
  const m = block.match(new RegExp(`<${tagName}\\b[^>]*\\b${attrName}=["']([^"']+)["']`, "i"));
  return m ? decodeEntities(m[1]) : "";
}

export function parseFeed(xml, sourceName) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks.map(b => {
    const title = plain(tag(b, "title"));
    let link = plain(tag(b, "link"));
    if (!/^https?:/i.test(link)) link = attr(b, "link", "href");
    if (!/^https?:/i.test(link)) link = plain(tag(b, "guid"));
    const rawDate = plain(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date"));
    const time = Date.parse(rawDate);
    const desc = cdata(tag(b, "description") || tag(b, "summary") || tag(b, "content:encoded"));
    const image = attr(b, "media:content", "url") || attr(b, "media:thumbnail", "url")
      || (/<enclosure\b[^>]*type=["']image/i.test(b) ? attr(b, "enclosure", "url") : "")
      || (desc.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ?? "");
    const summary = plain(desc).slice(0, 600);
    const encoded = cdata(tag(b, "content:encoded"));
    return {
      title, url: link, source: sourceName, guid: plain(tag(b, "guid")) || link,
      publishedAt: Number.isFinite(time) ? new Date(time).toISOString() : null,
      image: /^https?:\/\//.test(image) ? decodeEntities(image) : "",
      summary, html: encoded, author: plain(tag(b, "dc:creator")),
      tags: (b.match(/<category[^>]*>[\s\S]*?<\/category>/gi) || []).map(c => plain(c)).filter(Boolean).slice(0, 8),
      lang: scriptLang(title), category: categorize(`${title} ${summary}`)
    };
  }).filter(i => i.title && /^https?:\/\//i.test(i.url));
}

/* ---------------- Reader view ---------------- */

const BOILERPLATE = /(subscribe|sign up|sign in|log in|newsletter|cookie|all rights reserved|advertisement|follow us|download the app|click here|read more:|also read|recommended|©)/i;

export function safeArticleUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || raw.length > 2000) return null;
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost")) return null;
  if (/^[\d.]+$/.test(h) || h.includes(":")) return null; // bare IPv4 / IPv6
  return u;
}

// Pull readable text out of an HTML response with HTMLRewriter (no DOM in Workers).
export async function extractReadable(response) {
  const meta = {}, all = [], scoped = [];
  let cur = null, inArticle = 0, skip = 0, titleTag = "";
  const take = (t) => ({
    element(el) {
      if (skip) return;
      const block = { t, x: "" }, parent = cur, isScoped = inArticle > 0;
      cur = block;
      el.onEndTag(() => { all.push(block); if (isScoped) scoped.push(block); cur = parent; });
    }
  });
  let inTitle = false;
  const rewriter = new HTMLRewriter()
    .on("meta", { element(el) {
      const k = (el.getAttribute("property") || el.getAttribute("name") || "").toLowerCase();
      const v = el.getAttribute("content");
      if (k && v && !meta[k]) meta[k] = v;
    } })
    .on("title", { element(el) { inTitle = true; el.onEndTag(() => { inTitle = false; }); } })
    .on("article, [itemprop=articleBody], main", { element(el) { inArticle++; el.onEndTag(() => { inArticle--; }); } })
    .on("nav, footer, aside, form, figure, header, script, style, noscript, [aria-hidden=\"true\"]", { element(el) { skip++; el.onEndTag(() => { skip--; }); } })
    .on("p", take("p"))
    .on("h2, h3", take("h"))
    .on("li", take("li"))
    .onDocument({ text(t) { if (inTitle) titleTag += t.text; else if (cur && !skip) cur.x += t.text; } });
  await rewriter.transform(response).arrayBuffer();

  const clean = list => list.map(b => ({ t: b.t, x: squash(decodeEntities(b.x)) }))
    .filter(b => b.t === "h" ? b.x.length > 3 && b.x.length < 140 : b.x.length >= (b.t === "li" ? 25 : 40))
    .filter(b => !BOILERPLATE.test(b.x) || b.x.length > 220);
  const chars = l => l.filter(b => b.t === "p").reduce((n, b) => n + b.x.length, 0);
  let blocks = clean(scoped);
  if (chars(blocks) < 600) blocks = clean(all).filter(b => b.t !== "li");
  // Drop headings and list items that come before the first real paragraph (menus, teasers).
  const first = blocks.findIndex(b => b.t === "p");
  blocks = first > 0 ? blocks.slice(first) : blocks;

  return {
    title: squash(decodeEntities(meta["og:title"] || meta["twitter:title"] || titleTag)),
    site: squash(decodeEntities(meta["og:site_name"] || "")),
    image: meta["og:image"] || meta["twitter:image"] || "",
    byline: squash(decodeEntities(meta["author"] || meta["article:author"] || "")).replace(/^https?:\/\/\S+$/, ""),
    publishedAt: meta["article:published_time"] || meta["date"] || null,
    description: squash(decodeEntities(meta["og:description"] || meta["description"] || "")),
    robots: [meta["robots"], meta["googlebot"]].filter(Boolean).join(","),
    blocks: blocks.slice(0, 150),
    paragraphChars: chars(blocks)
  };
}

const READER_UA = `Mozilla/5.0 (compatible; ${BRAND_EN.short.replace(/[^\w.-]+/g, "")}Wire/1.0${SITE_HOST ? `; +https://${SITE_HOST}` : ""})`;
// The wire desk reads a source story for its facts only. The text is used to write a new report
// in our own words and is never shown to readers; it is capped and kept out of every API answer.
export async function sourceText(raw, { maxChars = 6000 } = {}) {
  const u = safeArticleUrl(raw);
  if (!u) return null;
  try {
    const response = await fetch(u.toString(), { redirect: "follow", signal: AbortSignal.timeout(9000), headers: { "user-agent": READER_UA, accept: "text/html,application/xhtml+xml" } });
    if (!response.ok || !/text\/html|xhtml/i.test(response.headers.get("content-type") || "")) return null;
    const page = await extractReadable(response);
    let text = "";
    for (const b of page.blocks.filter(x => x.t === "p")) { if (text.length + b.x.length > maxChars) break; text += b.x + "\n\n"; }
    return { title: page.title, description: page.description, publishedAt: page.publishedAt, text: text.trim(), robots: page.robots };
  } catch { return null; }
}
