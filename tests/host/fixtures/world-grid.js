// The one grid of dates, hours, places and seeds that the tests of `host.world` share (docs/platform/01 section 10.2; the Mac's
// `Re W-96`): the parity test of the module against the farm house's own rules (v0.3, step V5a) and, after the refit (step
// V5b), the hash of the farm house's `view()` output over the same grid. One fixture, so a date added here is checked by both.

const DAY = 86_400_000;

/** One date in every month of 2026, the leap day of 2028, and both ends of a year. [year, month, day] */
export const DATES = [
  [2026, 1, 1],
  [2026, 1, 31],
  [2026, 2, 28],
  [2028, 2, 29],
  [2026, 3, 1],
  [2026, 3, 20],
  [2026, 4, 15],
  [2026, 5, 31],
  [2026, 6, 21],
  [2026, 7, 15],
  [2026, 8, 31],
  [2026, 9, 22],
  [2026, 10, 31],
  [2026, 11, 15],
  [2026, 12, 21],
  [2026, 12, 31],
  [2028, 12, 31],
];
/** Minutes after local midnight: midnight, inside the first half hour of a block, early, the 13:19 of the Mac's example,
 *  evening, and the last minute of the day. */
export const MINUTES = [0, 29.5, 360, 799, 1080, 1439.5];
/** Atlanta (the default place, north), Sydney (south), Tromso (the clamp of the shift, polar day and night) and Singapore
 *  (near the equator, where a latitude of 0 and up counts as north). */
export const PLACES = [
  { name: 'Atlanta', latitude: 33.7, longitude: -84.4 },
  { name: 'Sydney', latitude: -33.9, longitude: 151.2 },
  { name: 'Tromso', latitude: 69.6, longitude: 18.9 },
  { name: 'Singapore', latitude: 1.3, longitude: 103.8 },
];
export const SEEDS = [1, 20_261_129];

/** The day of the year, 1 to 366. */
export const dayOfYearOf = (year, month, day) =>
  Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / DAY) + 1;

/** Every combination, each with the `when` of the weather (`dayIndex`, `dayOfYear`, `minuteOfDay`). */
export function worldGrid() {
  const cases = [];
  for (const [year, month, day] of DATES)
    for (const minuteOfDay of MINUTES)
      for (const place of PLACES)
        for (const seed of SEEDS)
          cases.push({
            year,
            month,
            day,
            place,
            seed,
            latitude: place.latitude,
            when: {
              dayIndex: Math.floor(Date.UTC(year, month - 1, day) / DAY),
              dayOfYear: dayOfYearOf(year, month, day),
              minuteOfDay,
            },
          });
  return cases;
}
