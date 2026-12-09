// The OnAir console as an installable app. Pages come from the network first, so staff always
// get the latest console; the last copy is kept so the app still opens offline. The API
// (customers, tokens, builds) is never cached.
const CACHE = "onair-console-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("onair-console-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || r.mode !== "navigate") return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || !u.pathname.startsWith("/console/")) return;
  e.respondWith(fetch(r).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("/console/", copy)); }
    return res;
  }).catch(() => caches.match("/console/")));
});
