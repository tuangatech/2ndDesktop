// The simulated world the player chooses (DEC-108, docs/platform/01 section 10.2): which season is shown and, for a held
// season, which weather. Pure, so `host.world`, `host.time` and their tests share it. Real time is no choice at all (null).
//
// A choice is `{ season, weather, startedAt }`: `season` is 'year' (a year in 12 days) or a season's name; `weather` is
// 'auto' (it changes by itself) or a kind, for a held season only; `startedAt` is the moment (epoch ms) the year in 12 days
// was chosen, which is its first of January. The year's numbers are those of the farm house's former Fast mode.

import { previewDay } from './preview.js';
import { YEAR, wrapDay } from './season.js';
import { seasonKinds } from './weather.js';

const DAY_MS = 86_400_000;
/** Days of the year that pass in one real day of the year in 12 days: a twelfth of a year. */
export const YEAR_DAYS_PER_DAY = YEAR / 12;

/** How many days of the quick year have passed at `ms`; a clock set back before the start stays at the start. */
export const yearElapsed = (ms, startedAt) =>
  (Math.max(0, ms - startedAt) / DAY_MS) * YEAR_DAYS_PER_DAY;

/**
 * The day of the year (1 to 365) the chosen world shows at `ms`: the season, the mean temperature, the snow and what grows
 * follow it. A held season is the middle of its first month, as a preview is.
 */
export function chosenDay(choice, ms, latitude) {
  if (choice.season !== 'year') return previewDay(choice.season, latitude);
  return wrapDay(1 + Math.floor(yearElapsed(ms, choice.startedAt ?? 0)));
}

/** The same day for the sun: with its fraction in the quick year, so that sunrise and sunset move without a step. */
export function chosenSunDay(choice, ms, latitude) {
  if (choice.season !== 'year') return previewDay(choice.season, latitude);
  return 1 + (yearElapsed(ms, choice.startedAt ?? 0) % YEAR);
}

/** The weather the player holds in a season of this name, or null: it changes by itself (or the kind does not fit). */
export function heldKind(choice, seasonName) {
  if (!choice || choice.season === 'year') return null;
  return seasonKinds(seasonName).includes(choice.weather) ? choice.weather : null;
}
