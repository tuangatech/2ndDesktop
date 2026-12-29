// The simulated world the player chooses (DEC-108, docs/platform/01 section 10.2): which season is shown and, for a held
// season, which weather. Pure, so `host.world`, `host.time` and their tests share it. Real time is no choice at all (null).
//
// A choice is `{ season, weather, startedAt }`: `season` is 'halfday' (a year in 12 hours, DEC-230), 'year' (a year in 12 days) or a season's name; `weather` is
// 'auto' (it changes by itself) or a kind, for a held season only; `startedAt` is the moment (epoch ms) the year in 12 days
// was chosen, which is its first of January. The year's numbers are those of the farm house's former Fast mode.

import { smooth } from '../../../shared/math.js';
import { previewDay } from './preview.js';
import { YEAR, daysIntoSeason, northernDay, wrapDay } from './season.js';
import { FADE_MINUTES, seasonKinds } from './weather.js';

const DAY_MS = 86_400_000;
/** Days of the year that pass in one real day of the year in 12 days: a twelfth of a year. */
export const YEAR_DAYS_PER_DAY = YEAR / 12;

/** How many days of the quick year have passed at `ms`; a clock set back before the start stays at the start. */
export const yearElapsed = (ms, startedAt) =>
  (Math.max(0, ms - startedAt) / DAY_MS) * YEAR_DAYS_PER_DAY;

/** The year in 12 hours starts at this hour of the computer's clock, and again 12 hours later. */
const HALF_DAY_STARTS = 6;

/**
 * How many days of the year in 12 hours have passed at `ms` (0 to 365): a year runs from 06:00 to 18:00 on the computer's
 * clock and again from 18:00 to 06:00, so January is at 6 o'clock, February at 7 and a month is about an hour. The share is of
 * the real length of those hours, so the night of a clock change (11 or 13 hours) still has no step in it.
 */
export function halfDayElapsed(ms) {
  const at = new Date(ms);
  const evening = HALF_DAY_STARTS + 12;
  const on = (days, hour) =>
    new Date(at.getFullYear(), at.getMonth(), at.getDate() + days, hour).getTime();
  const hour = at.getHours();
  let from = on(0, HALF_DAY_STARTS);
  let to = on(0, evening);
  if (hour < HALF_DAY_STARTS) [from, to] = [on(-1, evening), on(0, HALF_DAY_STARTS)];
  else if (hour >= evening) [from, to] = [on(0, evening), on(1, HALF_DAY_STARTS)];
  return ((ms - from) / (to - from)) * YEAR;
}

/**
 * The winter of the year in 12 hours (DEC-231). The simulated climate is Atlanta's, where snow hardly ever lies, so this year
 * brings its own: on the northern curve snow falls from early December to mid January, lies from late December, and melts
 * through February. Both numbers come and go over some days, never as a step.
 * @param {number} day  the day of the year with its fraction (1 up to 366), as `chosenSunDay` gives it
 * @param {number} latitude  a southern place has it half a year later
 * @returns {{falling: number, cover: number}} 0 to 1: how much of a snowfall there is, and of the ground is white
 */
export function halfDayWinter(day, latitude) {
  const whole = Math.floor(day);
  const north = northernDay(wrapDay(whole), latitude) + (day - whole);
  const d = north < YEAR / 2 ? north + YEAR : north; // one winter is in one piece: from July to June
  const ramp = (from, to) => smooth((d - from) / (to - from));
  return {
    falling: ramp(340, 348) * (1 - ramp(376, 384)),
    cover: ramp(342, 360) * (1 - ramp(397, 424)),
  };
}

/**
 * The day of the year (1 to 365) the chosen world shows at `ms`: the season, the mean temperature, the snow and what grows
 * follow it. A held season is the middle of its first month, as a preview is.
 */
export function chosenDay(choice, ms, latitude) {
  if (choice.season === 'halfday') return wrapDay(1 + Math.floor(halfDayElapsed(ms)));
  if (choice.season !== 'year') return previewDay(choice.season, latitude);
  return wrapDay(1 + Math.floor(yearElapsed(ms, choice.startedAt ?? 0)));
}

/** The same day for the sun: with its fraction in the quick year, so that sunrise and sunset move without a step. */
export function chosenSunDay(choice, ms, latitude) {
  if (choice.season === 'halfday') return 1 + halfDayElapsed(ms);
  if (choice.season !== 'year') return previewDay(choice.season, latitude);
  return 1 + (yearElapsed(ms, choice.startedAt ?? 0) % YEAR);
}

/** How many days of the chosen year pass in a real minute, or null: its season does not change by itself. */
function daysPerMinute(choice) {
  if (choice.season === 'halfday') return YEAR / (12 * 60);
  return choice.season === 'year' ? YEAR_DAYS_PER_DAY / (24 * 60) : null;
}

/**
 * A quick year changes season in the middle of a block of weather, and the kind of a block is drawn by the season, so a storm
 * would come or go in one frame. For the half hour after a season starts the weather is still on its way from the last one's.
 * @returns {{day: number, share: number}|null}  `day` is the last day of the season before and `share` (0 to 1) how far the
 *          change has come; null when no season has just started
 */
export function seasonFade(choice, ms, latitude) {
  const perMinute = daysPerMinute(choice);
  if (!perMinute) return null;
  const sunDay = chosenSunDay(choice, ms, latitude);
  const today = chosenDay(choice, ms, latitude);
  const into = daysIntoSeason(northernDay(today, latitude));
  const minutes = (into + (sunDay - Math.floor(sunDay))) / perMinute;
  if (minutes >= FADE_MINUTES) return null;
  return { day: wrapDay(today - into - 1), share: smooth(minutes / FADE_MINUTES) };
}

/** The weather the player holds in a season of this name, or null: it changes by itself (or the kind does not fit). */
export function heldKind(choice, seasonName) {
  if (!choice || choice.season === 'year' || choice.season === 'halfday') return null;
  return seasonKinds(seasonName).includes(choice.weather) ? choice.weather : null;
}
