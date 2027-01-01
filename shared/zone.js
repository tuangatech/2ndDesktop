// What a time zone shows at a moment, read with Intl: its wall clock, its offset from UTC, and the moment of a wall clock.
// The page's `host.time`, the main process's weather text ("the time there, 3 hours ahead") and the market's days in New York
// all need it, so it is written once. Pure: the zone and the moment are passed in.

const MINUTE = 60_000;

/** One formatter for each zone: making one costs far more than using it, and `host.time` asks several times an answer. */
const wallFormats = new Map();
function wallFormat(zone) {
  let format = wallFormats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    wallFormats.set(zone, format);
  }
  return format;
}

/**
 * The wall clock of a zone at a moment, as numbers.
 * @param {string} zone  an IANA name such as "America/New_York"
 * @param {number} epochMs
 * @returns {{year: number, month: number, day: number, hour: number, minute: number, second: number}}
 */
export function wallClock(zone, epochMs) {
  const part = {};
  for (const { type, value } of wallFormat(zone).formatToParts(epochMs)) {
    if (type !== 'literal') part[type] = Number(value);
  }
  return part;
}

/**
 * The offset of a zone from UTC at a moment, in minutes (east is positive), read with Intl.
 * @param {string} zone
 * @param {number} epochMs
 */
export function zoneOffsetMinutes(zone, epochMs) {
  const w = wallClock(zone, epochMs);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return Math.round((asUtc - Math.floor(epochMs / 1000) * 1000) / MINUTE);
}

const two = (n) => String(n).padStart(2, '0');

/** A moment as the zone's date (`2026-12-30`) and time (`14:10`). */
export function zoneDateTime(zone, epochMs) {
  const w = wallClock(zone, epochMs);
  return {
    date: `${String(w.year).padStart(4, '0')}-${two(w.month)}-${two(w.day)}`,
    time: `${two(w.hour)}:${two(w.minute)}`,
  };
}

/** The moment of a date (`2026-12-30`) and time (`14:10`) in the zone. The offset is read at the wall clock taken as UTC, so the answer is wrong from a clock change until the wall clock has passed the zone's offset (New York: 02:00 to 07:00 on the day). */
export function zoneMoment(zone, date, time) {
  const guess = Date.parse(`${date}T${time}:00Z`);
  return guess - zoneOffsetMinutes(zone, guess) * MINUTE;
}
