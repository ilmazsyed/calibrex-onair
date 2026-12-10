// The live preview: a customer's site drawn with the core's own CSS (the same files every app
// ships), with sample stories. The console page beside it posts the site configuration and its
// CSS variables (/api/preview); nothing here is the customer's live app.
import "../src/style.css";
import "../src/layouts.css";
import "../src/tv.css";
import "./preview.css";
import { pick } from "../src/site/config.js";
import { wordmarkSvg, badgeSvg } from "../src/site/render.js";

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const svgUrl = svg => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const STORIES = [
  ["Parliament passes the new transport bill after a late sitting", "The vote ends a month of argument over fares and new lines."],
  ["Heavy rain closes schools in three districts", "Forecasters expect the storm to move north by the weekend."],
  ["Markets close higher as bank shares rally", "The main index gains for a fifth day running."],
  ["The home side win the final on penalties", "A last-minute save sends the cup back home."],
  ["New hospital wing opens with two hundred beds", "The first patients move in on Monday."],
  ["Talks resume on the border trade agreement", "Officials say a deal is close."],
  ["Power prices to fall from next month", "The regulator cuts the tariff for households."],
  ["City marathon draws a record field", "More than forty thousand runners take part."]
];
// A picture stand-in in the site's colours (the preview has no photographs).
const thumb = i => `<div class="thumb" style="background:linear-gradient(${120 + i * 40}deg,rgb(var(--red-rgb) / .85),rgb(var(--maroon-rgb) / .9) 60%,rgb(var(--gold-rgb) / .8))"></div>`;

function draw(site, uploads) {
  const lang = site.languages?.default || "en", name = pick(site.name, lang) || "Your news", short = pick(site.short, lang) || name;
  const desks = (site.desks || []).map(d => pick(d.name, lang) || d.slug);
  const logo = site.logo ? uploads.logo || svgUrl(wordmarkSvg(site)) : svgUrl(wordmarkSvg(site));
  const badge = site.badge ? uploads.badge || svgUrl(badgeSvg(site)) : svgUrl(badgeSvg(site));
  const L = site.layout || {}, O = site.onair || {};
  document.documentElement.dataset.layout = `${L.home || "stage"} ${L.header || "dock"} ${L.cards || "glass"} ${L.density || "compact"} ${L.fill || "solid"}`;
  document.documentElement.dataset.theme = L.theme === "dark" ? "dark" : "light";
  const slug = i => esc(site.desks?.[i]?.slug || "");
  document.documentElement.lang = lang;
  const side = STORIES.slice(1, 6).map(([t], i) => `<a class="side-item side-text" href="#"><span class="kicker">${esc(desks[i % desks.length] || "News")}</span><h3>${esc(t)}</h3><span class="meta">${i + 1} h ago</span></a>`).join("");
  const cards = STORIES.slice(2, 6).map(([t, d], i) => `<a class="ed-card glass" href="#">${thumb(i)}<span class="body"><span class="kicker">${esc(desks[i % desks.length] || "News")}</span><h3>${esc(t)}</h3><p>${esc(d)}</p><span class="meta">${i + 2} h ago</span></span></a>`).join("");
  const nav = ["Home", ...desks, "Latest", "Watch", "E-paper"].map((x, i) => `<a href="#"${i === 0 ? ' aria-current="page"' : ""}>${esc(x)}</a>`).join("");
  document.getElementById("app").innerHTML = `
  <div class="ticker"><div class="wrap ticker-in"><span class="ticker-label"><span class="pulse"></span><span>Breaking</span></span>
    <div class="ticker-track"><div class="ticker-move" style="animation:none">${STORIES.slice(0, 4).map(([t]) => `<span class="ticker-item"><time>20:${15 + t.length % 40}</time> ${esc(t)}</span>`).join("")}</div></div></div></div>
  <header class="wrap">
    <div class="utility"><div class="utility-left"><span>Saturday, 5 December</span></div>
      <div class="utility-right"><a class="live-tv-btn" href="#"><span class="live-dot"></span><span class="live-word">LIVE</span><span class="live-tv-word">TV</span></a><span class="guest"><button class="text-btn" type="button">Sign in</button><button class="btn btn-red btn-sm" type="button">Join free</button></span></div></div>
    <div class="masthead"><div class="nameplate"><a class="nameplate-link" href="#"><img class="mast-logo" src="${esc(logo)}" alt="${esc(name)}"></a>
      <div class="nameplate-tag"><p class="tagline">${esc(pick(site.tagline, lang))}</p><p class="tag-sub">${desks.slice(0, 4).map(esc).join(" · ")}</p></div></div><span class="mast-rule"></span></div>
  </header>
  <div class="nav-dock"><div class="wrap"><nav class="site-nav glass">${nav}</nav></div></div>
  <main id="view"><div class="wrap home">
    <a class="home-hero" href="#"><span class="hh-pic">${thumb(0).replace('style="', 'style="height:100%;')}</span><span class="hh-text"><span class="kicker">${esc(desks[0] || "News")}</span><b>${esc(STORIES[0][0])}</b><span>${esc(STORIES[0][1])}</span></span></a>
    <div class="lead-grid">
      <section class="side-stack"><div class="kicker">Top stories</div>${side}</section>
      <div class="lead-mid"><section class="home-live"><div class="hl-head"><b><span class="dot-live"></span>LIVE TV</b><a class="link-gold" href="#">Watch full screen →</a></div><div class="hl-player" id="tv"></div></section></div>
      <div class="latest-col"><aside class="live-rail glass"><div class="live-title"><b><span class="dot-live"></span>Latest</b></div>
        <div class="timeline compact">${STORIES.map(([t], i) => `<a class="stream-item" href="#"><time>${20 - i}:0${i}</time><span><b>${esc(t)}</b></span></a>`).join("")}</div></aside></div>
    </div>
    <section class="band desk-band" data-desk-slug="${slug(0)}"><div class="section-head"><h2><a href="#">${esc(desks[0] || "News")}</a></h2><a class="link-gold" href="#">More →</a></div><div class="card-grid">${cards}</div></section>
    <section class="band desk-band" data-desk-slug="${slug(1)}"><div class="section-head"><h2><a href="#">${esc(desks[1] || "World")}</a></h2></div><div class="card-grid">${cards}</div></section>
  </div></main>`;

  document.getElementById("tv").innerHTML = tvFrame(site, lang, badge, true);
  fitTv();
}

// One frame of the horizontal TV channel, with the markup the player draws (src/engine.js), so
// the jacket, ticker and background choices (src/tvlook.css) look here as they do on air.
// picture: a story on air (a picture stand-in under the graphics); otherwise the studio between stories.
function tvFrame(site, lang, badge, picture) {
  const O = site.onair || {}, desks = (site.desks || []).map(d => pick(d.name, lang) || d.slug);
  const short = pick(site.short, lang) || pick(site.name, lang) || "News";
  const items = STORIES.slice(1, 6).map(([t]) => `<span>${esc(t)}</span>`).join("<i>◆</i>");
  return `<div class="tvp-fit" style="aspect-ratio:16/9"><div class="tvp tvp-h" data-jacket="${esc(O.jacket || "glass")}" data-ticker="${esc(O.ticker || "band")}" data-bg="${esc(O.background || "dots")}" data-genre="${esc(O.genre || "daily")}" style="width:1920px;height:1080px">
    <div class="tvp-bg"><i class="dots"></i><i class="arc a1"></i><i class="arc a2"></i><i class="gm"></i><i class="sheen"></i></div>
    <div class="tvp-stage">${picture ? `<div class="pv-shot"></div>` : `<div class="pv-studio"><span class="kicker">${esc(desks[0] || "News")}</span><b>${esc(STORIES[0][0])}</b><span>${esc(STORIES[0][1])}</span></div>`}</div>
    <div class="tvp-gfx">
      <div class="tv-dt"><div class="dt-top"><span class="dt-live"><i></i>LIVE</span><b class="dt-time">20:15</b></div><div class="dt-sub"><span class="dt-date">SAT 5 DEC</span></div></div>
      ${picture ? `<div class="tv-l3"><span class="lt-tag"><i class="lt-pulse"></i><b>NEWS<br>UPDATE</b><small>${esc(desks[0] || "News")}</small></span><span class="lt-text">${esc(STORIES[0][0])}</span></div>` : ""}
      <div class="tv-ticker"><span class="tk-label">${esc(short)}</span><div class="tk-track"><div class="tk-move" style="--dur:60s"><div>${items}<i>◆</i></div><div aria-hidden="true">${items}<i>◆</i></div></div></div></div>
    </div>
    <div class="tv-bug tv-bug-fixed"><img src="${esc(badge)}" alt=""></div>
  </div></div>`;
}

// The frames are drawn at 1920×1080 and scaled to their box.
function fitTv() {
  for (const f of document.querySelectorAll(".tvp-fit")) { const t = f.querySelector(".tvp"); if (t) t.style.transform = `scale(${f.clientWidth / 1920})`; }
}
addEventListener("resize", fitTv);

// The "Live TV" view: the channel alone, large, on a story and in the studio between stories.
function drawTv(site, uploads) {
  const lang = site.languages?.default || "en", O = site.onair || {};
  const badge = site.badge ? uploads.badge || svgUrl(badgeSvg(site)) : svgUrl(badgeSvg(site));
  document.documentElement.dataset.theme = "dark";
  document.documentElement.lang = lang;
  const chip = (k, v) => `<span class="pv-chip">${k}: <b>${esc(v)}</b></span>`;
  document.getElementById("app").innerHTML = `<div class="pv-tv">
    <div class="pv-tvhead"><b><span class="dot-live"></span>Live TV preview</b>${chip("Jacket", O.jacket || "glass")}${chip("Ticker", O.ticker || "band")}${chip("Background", O.background || "dots")}${chip("Theme", O.genre || "daily")}</div>
    <p class="pv-cap">On a story: the picture fills the screen under the graphics.</p>${tvFrame(site, lang, badge, true)}
    <p class="pv-cap">In the studio, between stories: the studio background shows.</p>${tvFrame(site, lang, badge, false)}
  </div>`;
  fitTv();
}

// Only the console's own page may drive the preview.
addEventListener("message", e => {
  if (e.origin !== location.origin || e.data?.type !== "site") return;
  document.getElementById("siteVars").textContent = e.data.css || "";
  (e.data.view === "tv" ? drawTv : draw)(e.data.config || {}, e.data.uploads || {});
});
parent.postMessage({ type: "preview-ready" }, location.origin);
