// The share card's page (1200×630), drawn as HTML and photographed by src/ogcard.js.
import { SITE, pick, DESK_LIST, SHADES, BRAND_EN, BADGE_SRC, PROMO_SRC, LOGO_SRC, SITE_HOST, SITE_LANGS, DEFAULT_LANG, brandWords, siteName, siteTagline, TZ, localeOf } from "./site/runtime.js";
import { OA, OA_BRAND, oa3, oaDigits } from "./site/onair.js";
const esc = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const bnDigits = s => String(s).replace(/\d/g, d => "০১২৩৪৫৬৭৮৯"[d]);
// Each desk's names (Bengali, English, Hindi) and its two tones (deep, bright), from the site.
const TONES = [["#8e2a35", "#ff6a5c"], ["#b4570e", "#ffb347"], ["#5b2d91", "#c084fc"], ["#0f5c8c", "#38bdf8"], ["#a3166f", "#ff5fb8"], ["#1d7a3a", "#4ade80"], ["#b8740a", "#fcd34d"]];
const DESK = Object.fromEntries(DESK_LIST.map((d, i) => [d.category, [pick(d.name, "bn"), pick(d.name, "en"), pick(d.name, "hi"), ...(i === 0 ? [SHADES.primary, SHADES.primaryBright] : TONES[(i - 1) % TONES.length])]]));
const LI = { bn: 0, en: 1, hi: 2 };
const KIND = { brief: ["সংক্ষেপে", "In brief", "संक्षेप में"], rewrite: ["এইমাত্র", "Just in", "अभी-अभी"], article: ["বিশেষ প্রতিবেদন", "Report", "रिपोर्ट"] };
// The site's first desks, as a short "what we cover" line (Bengali), for the card when there are no headlines.
// The first desks, in the on-air language (src/site/onair.js).
const COVER = DESK_LIST.slice(0, 4).map(d => pick(d.name, OA));
const BRAND = [brandWords("bn").name, BRAND_EN.name.toUpperCase(), brandWords("hi").name];

export const CARD_PATH = slug => `/og/${encodeURIComponent(slug)}.jpg`;

function dateLine(iso, lang) {
  try {
    const s = new Date(iso || Date.now()).toLocaleDateString(localeOf(lang || DEFAULT_LANG), { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });
    return lang === "bn" ? bnDigits(s) : s;
  } catch { return ""; }
}

// The card page: the browser photographs this at 1200×630.
export function cardHTML(a) {
  const lang = LI[a.lang] !== undefined ? a.lang : LI[DEFAULT_LANG] !== undefined ? DEFAULT_LANG : "en", li = LI[lang];
  const d = DESK[a.category] || Object.values(DESK)[0], photo = a.image || "";
  const title = String(a.title || ""), len = [...title].length;
  const size = len < 36 ? 76 : len < 60 ? 64 : len < 90 ? 54 : 46;
  const kind = (KIND[a.kind] || KIND.article)[li];
  const font = lang === "hi" ? `"Noto Serif Devanagari","Hind",serif` : lang === "en" ? `"Merriweather","Georgia",serif` : `var(--serif)`;
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><link rel="stylesheet" href="/site.css">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+Devanagari:wght@700;800&family=Merriweather:wght@900&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
html,body{width:1200px;height:630px;overflow:hidden;background:color-mix(in srgb,var(--maroon) 15%,#000)}
.c{position:relative;width:1200px;height:630px;overflow:hidden;color:#fff;font-family:var(--sans);--d:${d[3]};--g:${d[4]}}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ph .shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(10,2,4,.96) 0%,rgba(10,2,4,.86) 42%,rgba(10,2,4,.35) 72%,rgba(10,2,4,.1) 100%),linear-gradient(0deg,rgba(0,0,0,.65),transparent 40%)}
.np{background:radial-gradient(ellipse 80% 90% at 85% 15%,var(--g) 0%,transparent 55%),radial-gradient(ellipse 70% 80% at 0% 100%,var(--d) 0%,transparent 60%),linear-gradient(135deg,var(--d) 0%,color-mix(in srgb,var(--maroon) 40%,#000) 70%,color-mix(in srgb,var(--maroon) 15%,#000) 100%)}
.np .rays{position:absolute;inset:-40%;background:repeating-conic-gradient(from 10deg at 80% 20%,rgba(255,255,255,.07) 0 4deg,transparent 4deg 14deg)}
.np .dots{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.14) 1.5px,transparent 1.5px);background-size:26px 26px;mask-image:linear-gradient(120deg,transparent 30%,#000 100%)}
.wm{position:absolute;right:-20px;bottom:40px;font:900 210px/1 ${font};color:rgba(255,255,255,.08);white-space:nowrap;letter-spacing:-2px}
.ring{position:absolute;right:70px;top:60px;width:300px;height:300px;border-radius:50%;border:3px solid rgba(255,255,255,.18);box-shadow:0 0 0 30px rgba(255,255,255,.04),0 0 0 70px rgba(255,255,255,.03)}
.sl{position:absolute;top:-10%;height:120%;transform:skewX(-16deg)}
.s1{left:-60px;width:26px;background:var(--g)}
.s2{left:-14px;width:8px;background:var(--gold)}
.top{position:absolute;left:64px;right:56px;top:44px;display:flex;align-items:center;gap:18px}
.logo{padding:10px 16px;background:#fff;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.35)}
.logo img{height:62px;display:block}
.kind{display:inline-flex;align-items:center;gap:10px;padding:9px 18px;border-radius:999px;background:#e00;font:800 24px var(--sans);box-shadow:0 8px 24px rgba(224,0,0,.45)}
.kind i{width:12px;height:12px;border-radius:50%;background:#fff}
.desk{margin-left:auto;padding:9px 20px;border-radius:999px;background:rgba(255,255,255,.14);border:2px solid rgba(255,255,255,.35);font:800 26px var(--sans)}
.main{position:absolute;left:64px;bottom:118px;width:${photo ? 690 : 1020}px}
.main .tag{display:inline-block;margin-bottom:16px;padding:6px 16px;background:var(--d);border-left:8px solid var(--gold);font:800 26px var(--sans)}
h1{font:800 ${size}px/1.28 ${font};text-shadow:0 6px 24px rgba(0,0,0,.45);display:-webkit-box;-webkit-line-clamp:${photo ? 4 : 3};-webkit-box-orient:vertical;overflow:hidden}
.bar{position:absolute;left:0;right:0;bottom:0;height:78px;display:flex;align-items:center;gap:22px;padding:0 56px 0 64px;background:linear-gradient(90deg,var(--red),var(--red-deep))}
.bar b{font:900 26px var(--display);letter-spacing:.06em}
.bar span{font:700 24px var(--sans);opacity:.92}
.bar em{margin-left:auto;font:800 22px var(--display);font-style:normal;padding:8px 16px;border-radius:10px;background:rgba(0,0,0,.25)}
</style></head><body>
<div class="c ${photo ? "ph" : "np"}">
${photo ? `<img class="bg" src="${esc(photo)}" alt="">` : `<div class="rays"></div><div class="dots"></div><div class="ring"></div><div class="wm">${esc(d[li])}</div>`}
<div class="shade"></div><i class="sl s1"></i><i class="sl s2"></i>
<div class="top"><span class="logo"><img src="${BADGE_SRC}" alt=""></span><span class="kind"><i></i>${esc(kind)}</span><span class="desk">${esc(d[li])}</span></div>
<div class="main">${photo ? `<span class="tag">${esc(d[li])}</span>` : ""}<h1>${esc(title)}</h1></div>
<div class="bar"><b>${esc(BRAND[li])}</b><span>${esc(dateLine(a.publishedAt, lang))}</span><em>LIVE</em></div>
</div></body></html>`;
}


// The site's own share card (src/ogcard.js renderSiteCard): the TV channel live, as the hero:
// a TV screen showing the channel now (the newest story's checked photo, or the studio), with
// the channel's own graphics on it (the logo bug, LIVE and the time, the lower third with the top
// headline, the ticker with the next ones), and beside it the full logo, "লাইভ টিভি", the
// tagline and the address. Redrawn through the day, so a shared link always shows what is on.
export function siteCardHTML({ photo = PROMO_SRC, headlines = [], at = Date.now() } = {}) {
  const h0 = headlines[0] || `${OA_BRAND.name}: ${COVER.join(", ")}`, rest = headlines.slice(1, 3);
  const time = at ? oaDigits(new Date(at).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })) : "";
  const len = [...h0].length, hs = len < 40 ? 34 : len < 64 ? 30 : 26;
  return `<!doctype html><html lang="${OA}"><head><meta charset="utf-8"><link rel="stylesheet" href="/site.css">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>

<style>
*{box-sizing:border-box;margin:0}
html,body{width:1200px;height:630px;overflow:hidden;background:color-mix(in srgb,var(--maroon) 25%,#000)}
.c{position:relative;width:1200px;height:630px;overflow:hidden;color:#fff;font-family:var(--sans);
  background:radial-gradient(ellipse 60% 80% at 30% 45%,var(--maroon) 0%,transparent 70%),radial-gradient(ellipse 50% 70% at 100% 0%,color-mix(in srgb,var(--maroon) 55%,#000) 0%,transparent 70%),linear-gradient(135deg,color-mix(in srgb,var(--maroon) 40%,#000),color-mix(in srgb,var(--maroon) 15%,#000) 70%)}
.rays{position:absolute;inset:-40%;background:repeating-conic-gradient(from 0deg at 34% 48%,rgba(255,255,255,.045) 0 3deg,transparent 3deg 12deg)}
.dots{position:absolute;inset:0;background-image:radial-gradient(rgba(var(--gold-rgb),.16) 1.4px,transparent 1.4px);background-size:24px 24px;mask-image:linear-gradient(100deg,transparent 45%,#000 100%)}
.glow{position:absolute;left:40px;top:120px;width:760px;height:430px;border-radius:40px;background:var(--red);filter:blur(70px);opacity:.28}
/* the TV */
.tv{position:absolute;left:44px;top:96px;width:744px;height:420px;border-radius:22px;padding:10px;background:linear-gradient(145deg,var(--gold),color-mix(in srgb,var(--gold) 60%,#000) 55%,color-mix(in srgb,var(--gold) 70%,#fff));box-shadow:0 30px 70px rgba(0,0,0,.6)}
.scr{position:relative;width:100%;height:100%;border-radius:14px;overflow:hidden;background:#000}
.scr>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.scr .sh{position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.78) 0%,rgba(0,0,0,.1) 46%,transparent 60%),linear-gradient(180deg,rgba(0,0,0,.45),transparent 22%)}
.bug{position:absolute;left:16px;top:14px;padding:6px 9px;background:#fff;border-radius:9px;box-shadow:0 4px 14px rgba(0,0,0,.4)}
.bug img{height:44px;display:block}
.live{position:absolute;right:14px;top:16px;display:flex;align-items:center;gap:8px}
.live b{display:flex;align-items:center;gap:7px;padding:5px 12px;border-radius:7px;background:var(--live);font:900 19px var(--display);letter-spacing:.08em;box-shadow:0 0 0 2px rgba(255,255,255,.25)}
.live b i{width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px rgba(255,255,255,.3)}
.live span{padding:5px 11px;border-radius:7px;background:rgba(0,0,0,.6);font:800 19px var(--sans)}
.l3{position:absolute;left:16px;right:16px;bottom:52px;display:flex;align-items:stretch;border-radius:8px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.45)}
.l3 em{flex:none;display:flex;align-items:center;padding:0 14px;background:var(--red);font:800 21px var(--sans);font-style:normal}
.l3 h1{flex:1;padding:9px 14px;background:#fff;color:var(--ink);font:800 ${hs}px/1.3 var(--serif);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;border-bottom:4px solid var(--gold)}
.tk{position:absolute;left:0;right:0;bottom:0;height:40px;display:flex;align-items:center;background:#0d0d10;border-top:2px solid var(--gold)}
.tk b{flex:none;height:100%;display:flex;align-items:center;padding:0 12px;background:var(--gold);color:var(--gold-ink);font:800 17px var(--sans)}
.tk span{padding:0 14px;font:700 17px var(--sans);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tk span+span:before{content:"◆";color:var(--gold);margin-right:14px}
.stand{position:absolute;left:360px;top:516px;width:112px;height:22px;background:linear-gradient(color-mix(in srgb,var(--gold) 60%,#000),color-mix(in srgb,var(--gold) 30%,#000));clip-path:polygon(18% 0,82% 0,100% 100%,0 100%);border-radius:0 0 6px 6px}
/* the side */
.side{position:absolute;left:822px;right:36px;top:70px;bottom:44px;display:flex;flex-direction:column;align-items:flex-start}
.logo{padding:12px 18px;background:#fff;border-radius:18px;box-shadow:0 12px 34px rgba(0,0,0,.45)}
.logo img{height:96px;display:block}
.big{margin-top:30px;font:900 64px/1.02 var(--serif);color:#fff;text-shadow:0 6px 26px rgba(0,0,0,.5)}
.big small{display:block;font:900 30px/1.2 var(--display);letter-spacing:.14em;color:var(--gold);margin-bottom:6px}
.sub{margin-top:16px;font:700 23px/1.4 var(--sans);color:rgba(255,255,255,.88)}
.tag{margin-top:10px;font:800 21px var(--serif);color:var(--gold)}
.cta{margin-top:auto;display:flex;align-items:center;gap:12px;padding:12px 20px;border-radius:999px;background:var(--live);font:800 24px var(--sans);box-shadow:0 10px 30px rgba(var(--red-rgb),.5),0 0 0 3px rgba(var(--gold-rgb),.6)}
.cta i{width:0;height:0;border-left:16px solid #fff;border-top:10px solid transparent;border-bottom:10px solid transparent}
.cta small{font:800 20px var(--display);opacity:.9}
.band{position:absolute;left:0;right:0;top:0;height:8px;background:linear-gradient(90deg,var(--red),var(--gold),var(--red))}
</style></head><body>
<div class="c"><div class="rays"></div><div class="dots"></div><i class="band"></i><div class="glow"></div>
<div class="tv"><div class="scr"><img src="${esc(photo)}" alt=""><div class="sh"></div>
<div class="bug"><img src="${BADGE_SRC}" alt=""></div>
<div class="live"><b><i></i>LIVE</b>${time ? `<span>${esc(time)}</span>` : ""}</div>
<div class="l3"><em>${oa3("এইমাত্র", "Just in", "अभी-अभी")}</em><h1>${esc(h0)}</h1></div>
<div class="tk"><b>${oa3("শিরোনাম", "Headlines", "सुर्ख़ियाँ")}</b>${(rest.length ? rest : [COVER.join(" · ")]).map(t => `<span>${esc(t)}</span>`).join("")}</div>
</div></div><i class="stand"></i>
<div class="side"><span class="logo"><img src="${BADGE_SRC}" alt=""></span>
<div class="big"><small>LIVE TV</small>${oa3("সরাসরি খবর", "Live news", "सीधी ख़बरें")}</div>
<div class="sub">${esc(COVER.join(", "))}: ${oa3("সারাদিন, সারারাত", "all day, all night", "दिन-रात")}</div>
<div class="tag">${esc(siteTagline(OA) || "")}</div>
<div class="cta"><i></i>${oa3("এখনই দেখুন", "Watch now", "अभी देखिए")} <small>${SITE_HOST}</small></div></div>
</div></body></html>`;
}

// The e-paper's share card (1200×630): today's three front pages (Bengali, English, Hindi) side by
// side, each drawn by the e-paper itself (/epaper?card=1), with the English ad line.
// The top half of one language's front page (the masthead and the lead), for the app's home page.
export function epaperFrontHTML(lang, edition) {
  return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/site.css"><style>
html,body{margin:0;width:744px;height:603px;overflow:hidden;background:#f6f2ea}
iframe{position:absolute;left:0;top:0;width:1240px;height:2010px;border:0;transform:scale(.6);transform-origin:0 0}
</style></head><body><iframe src="/epaper?lang=${lang}&card=1${edition ? `&ed=${encodeURIComponent(edition)}` : ""}" scrolling="no"></iframe></body></html>`;
}
const LANG_LABEL = { bn: "বাংলা", en: "English", hi: "हिन्दी" }, LANG_EN = { bn: "Bengali", en: "English", hi: "Hindi" };
export function epaperCardHTML(edition) {
  // The site's editions, its main language in the middle (the one drawn larger).
  const L = ["bn", "en", "hi"].filter(l => SITE_LANGS.includes(l)), langs = L.length === 3 ? [L.find(l => l !== OA), OA, L.filter(l => l !== OA)[1]] : [OA, ...L.filter(l => l !== OA)];
  const left0 = 600 - (langs.length * 306 - 18) / 2;
  const pg = (lang, i, name) => `<div class="pg${lang === OA ? " main" : ""}" style="left:${left0 + i * 306}px"><iframe src="/epaper?lang=${lang}&card=1${edition ? `&ed=${encodeURIComponent(edition)}` : ""}" scrolling="no"></iframe><span>${name}</span></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/site.css"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@600;800;900&display=swap" rel="stylesheet"><style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{background:radial-gradient(ellipse at 50% 18%,color-mix(in srgb,var(--maroon) 45%,#000) 0%,color-mix(in srgb,var(--maroon) 15%,#000) 45%,#07070b 100%);font-family:Inter,Arial,sans-serif;color:#fff;position:relative}
.pg{position:absolute;top:22px;width:288px;height:467px;border-radius:4px;overflow:hidden;box-shadow:0 18px 40px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.12);background:#f6f2ea}
.pg.main{top:12px;transform:scale(1.04);z-index:2;box-shadow:0 26px 50px rgba(0,0,0,.65),0 0 0 2px var(--gold)}
.pg iframe{position:absolute;left:0;top:0;width:1240px;height:2010px;border:0;transform:scale(.2323);transform-origin:0 0}
.pg span{position:absolute;left:8px;top:8px;padding:3px 9px;border-radius:4px;background:var(--red);font:800 13px Inter,sans-serif;letter-spacing:.04em}
.band{position:absolute;left:0;right:0;bottom:0;height:120px;display:flex;align-items:center;gap:22px;padding:0 44px;background:linear-gradient(90deg,var(--red),var(--red-deep));border-top:4px solid var(--gold)}
.band img{height:78px;background:#fff;border-radius:10px;padding:6px 10px}
.band b{display:block;font:900 34px/1.1 Inter,sans-serif;letter-spacing:-.01em}
.band em{display:block;font:600 19px/1.35 Inter,sans-serif;font-style:normal;color:color-mix(in srgb,var(--gold) 45%,#fff);margin-top:6px}
.band .go{margin-left:auto;padding:12px 20px;border-radius:10px;background:#fff;color:var(--red);font:900 20px Inter,sans-serif;white-space:nowrap}
</style></head><body>
<div class="pages">${langs.map((l, i) => pg(l, i, LANG_LABEL[l])).join("")}</div>
<div class="band"><img src="${BADGE_SRC}" alt="${BRAND_EN.name}"><div><b>Today's ${BRAND_EN.short} News e-papers</b><em>${langs.map(l => LANG_EN[l]).join(" · ")}. Morning and evening editions, free to read.</em></div><span class="go">${SITE_HOST}/epaper</span></div>
</body></html>`;
}

// The site's own picture (1200×630): the fallback for any share that has no card of its own
// (/og-image.jpg). The full logo on a white plate (never cropped), the name and the tagline in the
// site's main language, on the site's colours. Photographed once by the headless browser.
export function brandCardHTML() {
  const name = siteName(DEFAULT_LANG), tag = siteTagline(DEFAULT_LANG) || "", host = SITE_HOST || "";
  const len = [...name].length, fs = len < 18 ? 76 : len < 30 ? 60 : 46;
  return `<!doctype html><html lang="${DEFAULT_LANG}"><head><meta charset="utf-8"><link rel="stylesheet" href="/site.css"><style>
*{box-sizing:border-box;margin:0}
html,body{width:1200px;height:630px;overflow:hidden}
.c{position:relative;width:1200px;height:630px;overflow:hidden;color:var(--on-maroon,#fff);font-family:var(--sans);
  background:radial-gradient(ellipse 70% 90% at 85% 10%,var(--red) 0%,transparent 60%),linear-gradient(135deg,var(--maroon),color-mix(in srgb,var(--maroon) 35%,#000))}
.dots{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.12) 1.6px,transparent 1.6px);background-size:28px 28px}
.ring{position:absolute;right:-160px;top:-200px;width:760px;height:760px;border-radius:50%;border:3px solid rgba(var(--gold-rgb),.4)}
.ring+.ring{right:-60px;top:-100px;width:560px;height:560px;border-color:rgba(255,255,255,.14)}
.in{position:absolute;left:84px;right:84px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center}
.logo{align-self:flex-start;padding:16px 24px;background:#fff;border-radius:20px;box-shadow:0 14px 40px rgba(0,0,0,.35)}
.logo img{display:block;height:110px;max-width:640px;object-fit:contain}
h1{margin-top:40px;font:900 ${fs}px/1.05 var(--display);letter-spacing:-.01em}
.bar{width:150px;height:9px;margin-top:22px;background:var(--gold);border-radius:5px}
p{margin-top:20px;font:700 30px/1.35 var(--serif);opacity:.92}
.host{position:absolute;left:84px;bottom:42px;font:800 22px var(--sans);letter-spacing:.06em;opacity:.8}
</style></head><body><div class="c"><i class="dots"></i><i class="ring"></i><i class="ring"></i>
<div class="in"><span class="logo"><img src="${esc(LOGO_SRC)}" alt=""></span><h1>${esc(name)}</h1><i class="bar"></i>${tag ? `<p>${esc(tag)}</p>` : ""}</div>
${host ? `<div class="host">${esc(host.toUpperCase())}</div>` : ""}</div></body></html>`;
}
