// The live branch of `host.world` (docs/platform/01 section 10.2; docs/platform/02 section 11): the weather at a moment from the
// hourly table the weather connector keeps, in the units of `weather@1`. Pure. The table is a list of rows, oldest first, one
// for each hour, already checked by the connector:
//
//   { ms, kind, cloud, precipMmH, windMs, windDeg, tempC }
//
// `ms` is the time of the row (epoch ms, from the unix time of the answer, GMT); `kind` one of the kinds of `weather@1`;
// `cloud` 0 to 1. Between two rows the numbers are blended by the minute (the wind direction round the circle), the kind is
// the nearest row's, and the rain is the NEXT row's because an hourly sum ends at its time (DEC-91): the rain at 13:19 is
// in the 14:00 row. A moment the table does not cover (before its first row, from its last, or across a gap of more than
// two hours) is not live: the caller simulates it.

import { SNOW_BELOW, amountsOf, storminess } from './weather.js';
import { lerp } from './math.js';

const HOUR = 3_600_000;
/** The widest gap between two rows that still counts as covered. */
const MAX_GAP = 2 * HOUR;

/** Rain, drizzle and storm fall as snow at or below the snow temperature, and never in a summer month (the farm house's rule). */
function kindOf(row, summer) {
  const falls = row.kind === 'rain' || row.kind === 'drizzle' || row.kind === 'storm';
  return falls && row.tempC <= SNOW_BELOW && !summer ? 'snow' : row.kind;
}

/** The wind direction between two bearings, the short way round (degrees, 0 to 360). */
function lerpBearing(a, b, t) {
  const diff = ((((b - a) % 360) + 540) % 360) - 180;
  return (((a + diff * t) % 360) + 360) % 360;
}

/**
 * The live weather at a moment, or null when the table does not cover it.
 * @param {{ms: number, kind: string, cloud: number, precipMmH: number, windMs: number, windDeg: number, tempC: number}[]|null} table
 * @param {number} ms
 * @param {boolean} summer  whether the place is in its summer (no snow then)
 */
export function liveWeatherAt(table, ms, summer) {
  if (!table || table.length < 2 || ms < table[0].ms || ms >= table.at(-1).ms) return null;
  let i = 0;
  while (table[i + 1].ms <= ms) i++;
  const a = table[i];
  const b = table[i + 1];
  if (b.ms - a.ms > MAX_GAP) return null;
  const t = (ms - a.ms) / (b.ms - a.ms);
  const kindA = kindOf(a, summer);
  const kindB = kindOf(b, summer);
  const kind = t < 0.5 ? kindA : kindB;
  const units = {
    kind,
    cloud: lerp(a.cloud, b.cloud, t),
    // The rain of the hour that starts at `a` is the sum that ends at `b`.
    precipMmH: b.precipMmH,
    windMs: lerp(a.windMs, b.windMs, t),
    windDeg: lerpBearing(a.windDeg, b.windDeg, t),
    tempC: lerp(a.tempC, b.tempC, t),
  };
  const amounts = amountsOf(units);
  // Fog and snow follow the kinds of the two rows, so they fade in and out with the hours.
  amounts.fog = lerp(kindA === 'fog' ? 1 : 0, kindB === 'fog' ? 1 : 0, t);
  amounts.snowShare = lerp(kindA === 'snow' ? 1 : 0, kindB === 'snow' ? 1 : 0, t);
  return {
    kind,
    ...amounts,
    precipMmH: units.precipMmH,
    windMs: units.windMs,
    windDeg: units.windDeg,
    tempC: units.tempC,
    storminess: storminess(amounts),
    source: 'live',
  };
}
