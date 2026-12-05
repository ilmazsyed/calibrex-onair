// The site's time zone (site.region.timezone, an IANA name such as "Africa/Lagos"), for every
// schedule, clock and day boundary in the app. Daylight saving is handled by Intl.
//
//   zoned(t)      a Date whose UTC fields are the site's wall-clock time at instant t
//                 (so zoned(t).getUTCHours() is the local hour, .toISOString().slice(0, 10) the local day)
//   fromZoned(ms) the instant at which the site's wall clock shows ms (read as UTC fields)
//   zoneDay(t)    the local date, "YYYY-MM-DD"
//   tzOffset(t)   how far the site's clock is ahead of UTC at t, in ms
//   tzLabel(t)    the zone's short name at t ("IST", "EDT"), or site.region.tzLabel

export function makeZone(tz = "UTC", label = "") {
  let fmt;
  try { fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }); }
  catch { tz = "UTC"; fmt = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }); }
  const cache = new Map();
  // Offsets change only at a zone's transitions, which fall on quarter hours: cached per quarter hour.
  function tzOffset(t = Date.now()) {
    const key = Math.floor(t / 9e5);
    let off = cache.get(key);
    if (off === undefined) {
      const s = key * 9e5, p = Object.fromEntries(fmt.formatToParts(new Date(s)).map(x => [x.type, x.value]));
      off = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - s;
      if (cache.size > 2000) cache.clear();
      cache.set(key, off);
    }
    return off;
  }
  const zoned = (t = Date.now()) => new Date(t + tzOffset(t));
  const fromZoned = ms => { const guess = ms - tzOffset(ms); return ms - tzOffset(guess); };
  const zoneDay = (t = Date.now()) => zoned(t).toISOString().slice(0, 10);
  // A short name for the zone at t ("IST", "EDT", "GMT+1"), for labels such as "18:30 IST".
  const names = ["en-IN", "en-GB", "en-US"].map(loc => { try { return new Intl.DateTimeFormat(loc, { timeZone: tz, timeZoneName: "short" }); } catch { return null; } }).filter(Boolean);
  function tzLabel(t = Date.now()) {
    if (label) return label;
    let first = "";
    for (const f of names) { const n = f.formatToParts(new Date(t)).find(x => x.type === "timeZoneName")?.value || ""; if (n && !/^(GMT|UTC)[+-]/.test(n)) return n; first ||= n; }
    return first || tz;
  }
  return { TZ: tz, tzLabel, tzOffset, zoned, fromZoned, zoneDay };
}
