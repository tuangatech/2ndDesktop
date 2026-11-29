// The time of day of `host.world` (docs/platform/01 section 10.2), built on `host.time`: its `sun()` (sunrise, noon, sunset,
// `polar`) and `nightness()`. The farm house's `timeOfDay` in `game/sky.js` (the arcs of the sun and the moon, the golden
// hour) keeps drawing from the same numbers; this adds the named phase a scene can branch on (a street's shops close at
// night, its lights come on at dusk). Pure.

const MIN = 60_000;

/** Minutes around sunrise and sunset that count as dawn and dusk, and the hour of warm light next to each. */
const DAWN_BEFORE = 40;
const DAWN_AFTER = 30;
const GOLDEN_AFTER_DAWN = 60;
const DUSK_BEFORE = 30;
const DUSK_AFTER = 40;
const GOLDEN_BEFORE_DUSK = 60;

/**
 * The phase of the day at a moment.
 * @param {number} ms
 * @param {{sunrise: number|null, sunset: number|null, polar: 'day'|'night'|null}} sun  of the day of `ms`
 * @returns {'night'|'dawn'|'golden'|'day'|'dusk'}
 *          dawn runs from 40 minutes before sunrise to 30 after it, then an hour of warm light (`golden`); the evening is
 *          an hour of `golden`, then dusk from 30 minutes before sunset to 40 after it (the same edges as the smooth
 *          `nightness` of `host.time`, which is 1 outside them); polar day is `day` and polar night is `night`.
 *          `sun` is the sun of the day of `ms`: where a sunset is after about 23:20 (a northern summer above about 55 degrees)
 *          the dusk would run past midnight, and the next day's sun says `night` at 00:10; that is accepted
 */
export function phaseAt(ms, sun) {
  if (sun.polar === 'day') return 'day';
  if (sun.polar === 'night') return 'night';
  const at = (t, minutes) => t + minutes * MIN;
  if (ms < at(sun.sunrise, -DAWN_BEFORE)) return 'night';
  if (ms < at(sun.sunrise, DAWN_AFTER)) return 'dawn';
  if (ms < at(sun.sunrise, DAWN_AFTER + GOLDEN_AFTER_DAWN)) return 'golden';
  if (ms < at(sun.sunset, -(DUSK_BEFORE + GOLDEN_BEFORE_DUSK))) return 'day';
  if (ms < at(sun.sunset, -DUSK_BEFORE)) return 'golden';
  if (ms < at(sun.sunset, DUSK_AFTER)) return 'dusk';
  return 'night';
}

/**
 * The `daylight` part of a snapshot.
 * @param {number} ms
 * @param {{sunrise: number|null, noon: number, sunset: number|null, dayLengthMinutes: number,
 *          polar: 'day'|'night'|null}} sun  `host.time.sun(ms)`
 * @param {number} nightness  `host.time.nightness(ms)`
 */
export function daylightOf(ms, sun, nightness) {
  return {
    phase: phaseAt(ms, sun),
    polar: sun.polar,
    nightness,
    sunrise: sun.sunrise,
    noon: sun.noon,
    sunset: sun.sunset,
    dayLengthMinutes: sun.dayLengthMinutes,
  };
}
