// What is the same in every customer's build of a release, and what each customer's build fills
// in: shared by the Vite build (one site, locally) and the OnAir console (each customer's site,
// from a release). Pure: no imports.

// Files an installed app keeps for offline use: everything but the service worker itself, the
// headers file, share pictures and the control room's pages.
export function precacheList(paths) {
  return paths
    .filter(f => !/^\/(sw\.js|_headers|_redirects|og-image[\w-]*\.jpg|admin|tv\.html|producer|pcr|studio|prompter|guest|onair)/.test(f) && !/\/(admin|tv|producer|pcr|studio|prompter|guest|onair|studiodesk|rtc|crshell|control|uilang)-/.test(f))
    .map(f => (f === "/index.html" ? "/" : f))
    .sort();
}

// The service worker with its build ID and precache list. The ID must change whenever any file
// does, so installed apps pick up a new release or a new theme.
export function fillServiceWorker(sw, files, buildId) {
  if (!sw.includes('const BUILD = "__BUILD_ID__";') || !sw.includes("const PRECACHE = __PRECACHE__;")) throw new Error("sw.js has no placeholders to fill");
  const out = sw.replace('const BUILD = "__BUILD_ID__";', `const BUILD = "${buildId}";`).replace("const PRECACHE = __PRECACHE__;", `const PRECACHE = ${JSON.stringify(files)};`);
  if (out.includes("__PRECACHE__;") || out.includes('"__BUILD_ID__"')) throw new Error("sw.js placeholders were not filled");
  return out;
}

// The hash Cloudflare's asset upload identifies a file by: the first 32 hex characters of the
// SHA-256 of the file's base64 text followed by its extension (Workers static assets, direct upload).
export async function assetHash(base64, path) {
  const ext = (path.match(/\.([^./]+)$/) || [, ""])[1];
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(base64 + ext));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

export const CONTENT_TYPES = { html: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json", webmanifest: "application/manifest+json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", ico: "image/x-icon", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", mp3: "audio/mpeg", mp4: "video/mp4", webm: "video/webm", txt: "text/plain", xml: "application/xml", wasm: "application/wasm", map: "application/json", geojson: "application/json" };
export const typeOf = path => CONTENT_TYPES[(path.match(/\.([^./]+)$/) || [, ""])[1].toLowerCase()] || "application/octet-stream";
