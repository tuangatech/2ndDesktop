// The calendar of the animals (DESIGN.md 4.3): how much each kind of animal is about on each day of the year, 0 (none) to 1 (the
// peak of its season). It is the weight of the year in `animalWeight`; the weather and the hour are the rest of it. The days are the
// northern ones (`daysOf(...).day`: a southern place is already half a year on). A curve moves smoothly between its days, so no
// animal arrives in one day. Pure: numbers in, numbers out.
import { keyed } from '../../../shared/year.js';

/**
 * Each animal's year, as `[day, amount]` keys from day 1 to day 365 (1 January, 1 February 32, 1 March 60, 1 April 91, 1 May 121,
 * 1 June 152, 1 July 182, 1 August 213, 1 September 244, 1 October 274, 1 November 305, 1 December 335). The owner asked for more
 * animals in every season (2026-12-27), so the heron, the ducks and the geese stay in the winter, rarer, and the butterflies and the
 * dragonflies have longer seasons.
 */
export const CALENDAR = Object.freeze({
  // the great blue heron stays all year: rarer from December to February
  heron: [
    [1, 0.4],
    [60, 0.4],
    [90, 1],
    [300, 1],
    [330, 0.4],
    [365, 0.4],
  ],
  // the deer is there all year (the winter coat, and in the cold a visit by day as well, are in `animalWeight`)
  deer: [
    [1, 1],
    [365, 1],
  ],
  // mallards stay on open water all year: rarer in December and January
  ducks: [
    [1, 0.4],
    [40, 0.4],
    [70, 1],
    [320, 1],
    [350, 0.4],
    [365, 0.4],
  ],
  // the geese pass in spring (from the start of March to the middle of May) and autumn (September to the end of November), and a
  // few winter on the lake
  geese: [
    [1, 0.3],
    [40, 0.3],
    [60, 1],
    [135, 1],
    [160, 0],
    [235, 0],
    [255, 1],
    [330, 1],
    [350, 0.3],
    [365, 0.3],
  ],
  // butterflies: from the end of March to the middle of October (the monarchs pass in September and October)
  butterflies: [
    [1, 0],
    [80, 0],
    [100, 1],
    [262, 1],
    [295, 0],
    [365, 0],
  ],
  // dragonflies: from the middle of April to the middle of October, at their best from June to August
  dragonflies: [
    [1, 0],
    [100, 0],
    [130, 0.7],
    [160, 1],
    [250, 1],
    [275, 0.5],
    [300, 0],
    [365, 0],
  ],
});

/** How much of its peak an animal is about on a day of the year (`days`: the northern day), 0 for a name that has no year. */
export const yearOf = (name, days) => (CALENDAR[name] ? keyed(days, CALENDAR[name]) : 0);
