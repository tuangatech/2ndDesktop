// How far a time zone is from UTC at a moment, read with Intl. The page's `host.time` and the main process's weather text
// ("the time there, 3 hours ahead") both need it, so it is written once. Pure: the zone and the moment are passed in.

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
 * The offset of a zone from UTC at a moment, in minutes (east is positive), read with Intl.
 * @param {string} zone  an IANA name such as "America/New_York"
 * @param {number} epochMs
 */
export function zoneOffsetMinutes(zone, epochMs) {
  const part = {};
  for (const { type, value } of wallFormat(zone).formatToParts(epochMs)) {
    part[type] = Number(value);
  }
  const asUtc = Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second);
  return Math.round((asUtc - Math.floor(epochMs / 1000) * 1000) / MINUTE);
}
