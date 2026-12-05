// The people and desks that write for the site. Shared by the site and the Worker (bylines,
// author pages, structured data). The desks are fixed here; reporters and guest writers are
// added in the control room (Writers) and joined onto this list at run time.
import { SITE, BRAND_EN, DESK_LIST, siteCity, pick } from "./site/runtime.js";
// The newsroom's city ("" when the site sets none) and what its desks cover, for the desks' bios.
const CITY = siteCity("en");
const COVERS = DESK_LIST.filter(d => d.kind !== "subject").map(d => pick(d.name, "en"));
const list = a => a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : a.join("");
export const WRITERS = [
  {
    key: "news-desk", name: `${BRAND_EN.short} News Desk`, role: `The ${BRAND_EN.short} newsroom${CITY ? `, ${CITY}` : ""}`,
    photo: "/icon-192.png", portrait: "/icon-512.png", isDesk: true,
    bio: `News from the ${BRAND_EN.name} desk${CITY ? ` in ${CITY}` : ""}${COVERS.length ? `: ${list(COVERS)}` : ""}.`,
    sameAs: Object.values(SITE.social || {}).filter(u => /^https:\/\//.test(String(u)))
  },
  {
    key: "wire-desk", name: `${BRAND_EN.short} Wire`, role: "Wire desk",
    photo: "/icon-192.png", portrait: "/icon-512.png", isDesk: true, isWire: true,
    bio: `Short reports written by the ${BRAND_EN.short} wire desk from several published sources, checked against each other.`,
    sameAs: []
  }
];
export const DEFAULT_WRITER = "news-desk";
export const WIRE_WRITER = "wire-desk";
export const writer = key => WRITERS.find(w => w.key === key) || WRITERS[0];

// Guest writers from the control room. They are appended to WRITERS in place, so every import
// (bylines, author pages, the CMS) sees them.
const BUILT_IN = WRITERS.length;
export const isBuiltIn = key => WRITERS.slice(0, BUILT_IN).some(w => w.key === key);
// No photo yet: a monogram on the site's primary colour.
export function initialsPhoto(name) {
  const ini = String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(p => [...p][0]).join("").toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${(SITE.palette?.primary || "#333333").replace(/[^#0-9a-f]/gi, "")}"/><text x="50" y="50" dy=".35em" text-anchor="middle" font-family="Montserrat,Arial,sans-serif" font-weight="700" font-size="38" fill="#fff">${ini.replace(/[<&>]/g, "")}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
export const guestWriter = r => ({ key: r.key, name: r.name, role: r.role || "Reporter", photo: r.photo || initialsPhoto(r.name), portrait: r.photo || initialsPhoto(r.name), bio: r.bio || "", sameAs: [], guest: true });
export function setGuestWriters(rows) { WRITERS.splice(BUILT_IN, WRITERS.length, ...rows.filter(r => !isBuiltIn(r.key)).map(guestWriter)); }
