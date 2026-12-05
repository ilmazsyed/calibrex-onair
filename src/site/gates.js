// Feature switches (site.features): which pages, API routes, scheduled jobs and menu entries
// belong to each feature. The Worker answers 404 for a route whose feature is off, skips its
// scheduled jobs, and every menu (the reader's, the control room's, the phone's) leaves it out.
// One table, so a feature switched off is gone everywhere at once.
//
// Runs in Node, the browser and the Worker: no imports.

// Features that need another one: the TV desks need a TV channel.
const TV = ["tvHorizontal", "tvVertical"];
export const REQUIRES = { producer: TV, pcr: TV, studio: TV, prompter: TV, library: TV, ads: TV };

// "tv" means either channel. A feature is on only when site.features says so (the site is
// merged over the defaults, so every feature has a value).
export function isOn(site, key) {
  const f = site?.features || {};
  if (key === "tv") return TV.some(k => f[k] === true);
  const req = REQUIRES[key];
  return f[key] === true && (!req || req.some(k => f[k] === true));
}

// Paths per feature. A path matches when it starts with one of these and then ends or goes on
// with "/", "?", "#" or "."; "admin#<view>" is a control-room screen (admin.html#<view>).
export const GATES = {
  wire: ["/api/admin/wire", "admin#wire"],
  briefs: ["/briefs"],
  // ("/live" is the Latest page, always there; live coverage is the /coverage pages)
  liveCoverage: ["/coverage", "/api/admin/live", "admin#live"],
  explainers: ["/explainer", "/api/admin/explainers"],
  epaper: ["/epaper", "/newsprint", "/api/epaper", "/api/admin/epaper"],
  listen: ["/api/tts"],
  push: ["/api/push", "/api/alerts", "/api/admin/alerts", "/api/admin/alert-settings", "admin#alerts"],
  community: ["/community", "/discussion", "/api/community", "/api/admin/community", "/api/admin/community-replies", "admin#community"],
  events: ["/events", "/api/events", "/api/admin/events", "admin#events"],
  wix: ["/api/admin/wix", "admin#wix"],
  tvVertical: ["/shorts", "/api/shorts"],
  markets: ["/markets", "/api/markets"],
  editions: ["/editions"],
  magazine: ["/magazine", "/magdesk", "/api/magazine", "/api/admin/magazine"],
  tv: ["/watch", "/tv", "/api/tv", "/api/admin/tv", "/api/admin/heads", "/api/admin/clips", "/api/admin/boards", "/api/admin/polls", "/api/admin/sponsors", "/api/admin/comments", "/api/admin/audience-tv",
    "/breaking", "/livefeed", "/headlines", "/onair", "/oapdesk", "/avodesk", "/avorec", "/progdesk", "admin#tv", "admin#multimedia"],
  producer: ["/producer", "/liverundown", "/api/admin/lrd", "/api/admin/rundowns", "/api/admin/templates", "/api/admin/nrcs"],
  pcr: ["/pcr", "/api/admin/macros", "/api/admin/companion"],
  studio: ["/studio", "/guest", "/api/studio", "/api/admin/studio", "/api/rtc"],
  prompter: ["/prompter"],
  library: ["/library", "/clips", "/api/admin/library"],
  ads: ["/adsdesk", "/api/admin/ads"]
};

// Scheduled jobs per feature (the names of the Worker's cron steps).
export const CRON_GATES = {
  wire: ["wire desk", "subject desks"],
  push: ["scheduled stories", "daily alerts", "push delivery"],
  epaper: ["e-paper", "e-paper card"],
  wix: ["wix feed", "wix backfill"],
  tv: ["tv sources", "tv headlines", "bulletin pictures", "bulletin voices", "tv links", "headline voices", "avo engine", "programmes", "site card"],
  producer: ["rundowns", "rundown cues"],
  library: ["content library", "clips"],
  markets: ["market brief"],
  magazine: ["magazine"]
};

const LANG = /^\/(?:en|bn|hi)(?=\/|$)/;
const ENTRIES = Object.entries(GATES).flatMap(([k, ps]) => ps.map(p => [k, p])).sort((a, b) => b[1].length - a[1].length);

// The feature a path belongs to, or null. Accepts "/watch", "/en/watch", "/tv.html",
// "/admin.html#wire", "https://…/epaper?lang=en".
export function featureOfPath(path) {
  let p = String(path || "");
  try { if (/^https?:/.test(p)) { const u = new URL(p); p = u.pathname + u.hash; } } catch {}
  const hash = p.match(/#([\w-]+)/)?.[1] || "";
  p = p.replace(/[?#].*$/, "").replace(LANG, "") || "/";
  if (/^\/admin(?:\.html)?\/?$/.test(p)) p = hash ? `admin#${hash}` : "admin";
  for (const [k, pre] of ENTRIES) {
    if (p === pre || (p.startsWith(pre) && /^[/?#.]/.test(p.slice(pre.length)))) return k;
  }
  return null;
}
export const pathOn = (site, path) => { const k = featureOfPath(path); return !k || isOn(site, k); };
export function cronOn(site, step) {
  for (const [k, steps] of Object.entries(CRON_GATES)) if (steps.includes(step)) return isOn(site, k);
  return true;
}
