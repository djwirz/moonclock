// Time zones are the page's job (spec 6.2): the core only sees UTC instants.
// Uses the browser's own zone data through Intl; nothing is fetched.

const DAY_MS = 86400000;
const J2000_DAYS_FROM_1970 = 10957;

const formatters = new Map();
function formatter(zone) {
  if (!formatters.has(zone)) {
    formatters.set(zone, new Intl.DateTimeFormat("en-GB", {
      timeZone: zone, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }));
  }
  return formatters.get(zone);
}

/** Throws RangeError if `zone` is not a known IANA zone. */
export function checkZone(zone) {
  formatter(zone);
}

/** Wall-clock fields in `zone` at the UTC millisecond `ms`. */
export function localFields(ms, zone) {
  const p = {};
  for (const part of formatter(zone).formatToParts(new Date(ms))) p[part.type] = part.value;
  return {
    year: +p.year, month: +p.month, day: +p.day,
    hour: +p.hour, minute: +p.minute, second: +p.second,
  };
}

/** Offset of `zone` from UTC in seconds at the UTC millisecond `ms`. */
export function offsetAt(ms, zone) {
  const f = localFields(ms, zone);
  const asUtc = Date.UTC(f.year, f.month - 1, f.day, f.hour, f.minute, f.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 1000);
}

/**
 * Turn a wall-clock time in `zone` into what the core needs: UTC day number
 * (days since 2000-01-01), seconds into that UTC day, and the zone's offset
 * in seconds at that instant.
 */
export function zonedToCore(year, month, day, hour, minute, zone) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  const before = offsetAt(guess - DAY_MS, zone);
  const after = offsetAt(guess + DAY_MS, zone);
  const valid = [before, after]
    .map((off) => ({ off, ms: guess - off * 1000 }))
    .filter((c) => offsetAt(c.ms, zone) === c.off)
    .sort((x, y) => x.ms - y.ms);
  // Two valid instants: ambiguous, take the first. None: skipped, so use the
  // offset from before the change, which moves the time forward.
  const pick = valid.length ? valid[0] : { off: before, ms: guess - before * 1000 };
  return fromMs(pick.ms, offsetAt(pick.ms, zone));
}

export function fromMs(ms, offset) {
  const days = Math.floor(ms / DAY_MS);
  return {
    day: days - J2000_DAYS_FROM_1970,
    sec: Math.floor((ms - days * DAY_MS) / 1000),
    offset,
  };
}
