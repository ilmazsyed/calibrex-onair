// Draws the dotted world map used behind TV graphics (public/tv/worldmap-dots.svg) from the
// Natural Earth outlines in public/tv/map-world.json (public domain). Equirectangular, 1920×900,
// latitudes 84°N to 60°S, white dots on transparent. Run once: node scripts/make-worldmap.mjs
import { readFileSync, writeFileSync } from "node:fs";

const W = 1920, H = 900, N = 84, S = -60, STEP = 12, R = 3.4;
const countries = JSON.parse(readFileSync(new URL("../public/tv/map-world.json", import.meta.url)));
const rings = countries.flatMap(c => c.r);
const inside = (lon, lat) => {
  let hit = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit;
    }
  }
  return hit;
};
const dots = [];
for (let y = STEP / 2; y < H; y += STEP) {
  for (let x = STEP / 2; x < W; x += STEP) {
    const lon = (x / W) * 360 - 180, lat = N - (y / H) * (N - S);
    if (inside(lon, lat)) dots.push(`M${x - R} ${y}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0`);
  }
}
writeFileSync(new URL("../public/tv/worldmap-dots.svg", import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path fill="#fff" fill-opacity=".55" d="${dots.join("")}"/></svg>\n`);
console.log(`${dots.length} dots`);
