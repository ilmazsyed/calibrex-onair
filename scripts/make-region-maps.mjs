// Draws each country's first-level outlines (states, provinces, regions) for the TV's story map
// (public/tv/regions/<ISO2>.json) from Natural Earth's 1:10m admin-1 file with the large lakes cut out (public domain):
//
//   curl -o /tmp/a1.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces_lakes.geojson
//   node scripts/make-region-maps.mjs /tmp/a1.geojson
//
// Each file: { country: <the country's id in map-world.json>, bbox: [west, south, east, north],
// s: [{ n, bn, hi, c: [lon, lat], r: [rings] }] }. Outlines are simplified to the country's
// size; a country with very many small units (the United Kingdom's districts) is drawn by its
// larger regions. India keeps its own hand-checked file (public/tv/map-states.json).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";

const src = process.argv[2];
if (!src || !existsSync(src)) { console.error("usage: node scripts/make-region-maps.mjs <ne_10m_admin_1_states_provinces_lakes.geojson>"); process.exit(1); }
const out = new URL("../public/tv/regions/", import.meta.url);
mkdirSync(out, { recursive: true });
const world = JSON.parse(readFileSync(new URL("../public/tv/map-world.json", import.meta.url)));
const features = JSON.parse(readFileSync(src, "utf8")).features;

const MANY = 60;   // more units than this: draw the regions instead
const r2 = n => Math.round(n * 100) / 100;
// Douglas–Peucker on one ring.
function simplify(pts, tol) {
  if (pts.length < 5) return pts;
  // A closed ring starts and ends on one point: split it at the point farthest from the start.
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  let mid = 1; pts.forEach(([x, y], i) => { if (Math.hypot(x - pts[0][0], y - pts[0][1]) > Math.hypot(pts[mid][0] - pts[0][0], pts[mid][1] - pts[0][1])) mid = i; });
  keep[mid] = 1;
  const stack = [[0, mid], [mid, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let far = -1, dmax = tol;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len; if (d > dmax) { dmax = d; far = i; } }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const area = r => Math.abs(r.reduce((s, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x * y2 - x2 * y; }, 0)) / 2;
// Every ring, the holes (lakes) too: the map is drawn even-odd, so a hole shows as water.
const ringsOf = g => g.type === "Polygon" ? g.coordinates : g.type === "MultiPolygon" ? g.coordinates.flat() : [];
// Names without the word for the kind of unit ("কেব্বি অঙ্গরাজ্য" → "কেব্বি").
const BN_KIND = /\s+(উপবিভাগ|অঙ্গরাজ্য|রাজ্য|প্রদেশ|বিভাগ|জেলা|কাউন্টি|অঞ্চল|প্রশাসনিক অঞ্চল)$/u;
const HI_KIND = /\s+(उपक्षेत्र|राज्य|प्रांत|प्रान्त|संभाग|ज़िला|जिला|काउंटी|क्षेत्र)$/u;
const clean = (s, re) => { const t = String(s || "").trim(); const u = t.replace(re, ""); return u || t; };
// A group of neighbouring units as one shape: the edges two units share cancel out, and what is
// left is stitched back into rings (Natural Earth's neighbours share their vertices exactly).
function dissolve(rings) {
  const key = (a, b) => `${a[0]},${a[1]}|${b[0]},${b[1]}`, edges = new Map();
  for (const r of rings) for (let i = 0; i < r.length - 1; i++) {
    const a = r[i], b = r[i + 1];
    if (a[0] === b[0] && a[1] === b[1]) continue;
    const back = key(b, a);
    if (edges.has(back)) edges.delete(back); else edges.set(key(a, b), [a, b]);
  }
  const from = new Map();
  for (const [k, [a, b]] of edges) { const f = `${a[0]},${a[1]}`; if (!from.has(f)) from.set(f, []); from.get(f).push(b); }
  const out = [];
  for (const [start, list] of from) {
    while (list.length) {
      const ring = [start.split(",").map(Number)]; let at = start, guard = 0;
      do { const nx = from.get(at)?.pop(); if (!nx) break; ring.push(nx); at = `${nx[0]},${nx[1]}`; } while (at !== start && ++guard < 1e6);
      if (ring.length >= 4) out.push(ring);
    }
  }
  return out;
}
const worldId = (iso, admin) => (world.find(c => c.n === admin) || world.find(c => c.n?.startsWith(admin.split(" ")[0])))?.id || null;

const byCountry = new Map();
for (const f of features) {
  const p = f.properties, iso = p.iso_a2;
  if (!/^[A-Z]{2}$/.test(iso || "")) continue;
  if (!byCountry.has(iso)) byCountry.set(iso, []);
  byCountry.get(iso).push(f);
}
let total = 0, files = 0;
for (const [iso, fs] of byCountry) {
  if (iso === "IN") continue;
  const many = fs.length > MANY;
  // Units, or the regions they belong to.
  const groups = new Map();
  for (const f of fs) {
    const p = f.properties, key = many ? (p.region || p.geonunit || p.name || p.admin) : p.adm1_code;
    if (!groups.has(key)) groups.set(key, { n: many ? key : p.name || p.name_en || p.admin, bn: many ? "" : clean(p.name_bn, BN_KIND), hi: many ? "" : clean(p.name_hi, HI_KIND), rings: [], pts: [] });
    const g = groups.get(key);
    g.rings.push(...ringsOf(f.geometry));
    if (Number.isFinite(p.longitude)) g.pts.push([p.longitude, p.latitude, p.area_sqkm || 1]);
  }
  if (![...groups.values()].some(g => g.rings.length)) continue;
  // Far-flung islands (a country's overseas parts) would stretch the box: use the main land's.
  const big = [...groups.values()].flatMap(g => g.rings).sort((a, b) => area(b) - area(a));
  // The main land: the cluster of large rings (each within 25 degrees of the next) with the most
  // land in it, so Alaska does not stand for the United States nor French Guiana for France.
  const mid = r => r.reduce((m, p) => [m[0] + p[0] / r.length, m[1] + p[1] / r.length], [0, 0]);
  const large = big.filter(r => area(r) >= area(big[0]) * 0.02).map(r => ({ r, m: mid(r), a: area(r) }));
  const near = (x, y) => Math.hypot(x.m[0] - y.m[0], x.m[1] - y.m[1]) < 25;
  const groupsOf = [], seen = new Set();
  for (const x of large) {
    if (seen.has(x)) continue;
    const g = [x]; seen.add(x);
    for (let i = 0; i < g.length; i++) for (const y of large) if (!seen.has(y) && near(g[i], y)) { seen.add(y); g.push(y); }
    groupsOf.push(g);
  }
  const main = groupsOf.sort((a, b) => b.reduce((t, y) => t + y.a, 0) - a.reduce((t, y) => t + y.a, 0))[0].flatMap(y => y.r);
  const box = main.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
  const diag = Math.hypot(box[2] - box[0], box[3] - box[1]), tol = Math.max(0.01, diag / 500), minArea = (diag / 300) ** 2;
  const s = [...groups.values()].map(g => {
    if (many) g.rings = dissolve(g.rings);
    const sorted = g.rings.slice().sort((a, b) => area(b) - area(a));
    const r = sorted.filter((ring, i) => i === 0 || area(ring) >= minArea).map(ring => simplify(ring, tol).map(([x, y]) => [r2(x), r2(y)])).filter(ring => ring.length >= 4);
    // The label point: the unit's own (Natural Earth's); for a group, its units' points weighted
    // by their size; else the largest ring's middle.
    const wt = g.pts.reduce((t, p) => t + p[2], 0);
    const lp = g.pts.length ? [g.pts.reduce((t, p) => t + p[0] * p[2], 0) / wt, g.pts.reduce((t, p) => t + p[1] * p[2], 0) / wt] : null;
    const c = lp ? [r2(lp[0]), r2(lp[1])] : (ring => [r2(ring.reduce((a, p) => a + p[0], 0) / ring.length), r2(ring.reduce((a, p) => a + p[1], 0) / ring.length)])(sorted[0]);
    const x = { n: g.n, c, r };
    if (g.bn) x.bn = g.bn; if (g.hi) x.hi = g.hi;
    return x;
  }).filter(x => x.r.length);
  const json = JSON.stringify({ country: worldId(iso, fs[0].properties.admin), bbox: box.map(r2), s });
  writeFileSync(new URL(`${iso}.json`, out), json + "\n");
  total += json.length; files++;
}
// India: the hand-checked outlines, in the same form.
const IN = JSON.parse(readFileSync(new URL("../public/tv/map-states.json", import.meta.url)));
const inPts = IN.flatMap(x => x.r.flat());
writeFileSync(new URL("IN.json", out), JSON.stringify({ country: "356", bbox: [68.1, 6.7, 97.4, 35.7], s: IN.map(({ n, bn, hi, c, r }) => ({ n, ...(bn ? { bn } : {}), ...(hi ? { hi } : {}), c, r })) }) + "\n");
console.log(`${files + 1} countries, ${(total / 1024 / 1024).toFixed(2)} MB (India: ${inPts.length} points)`);
