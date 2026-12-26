// What the farm house makes of the season (scenes/farmhouse/DESIGN.md section 4 and table 4.2): the tables that turn the day on the
// northern curve into a look (the leaves, their colour, the field, the winter light), as smooth curves and not four switches. The
// season itself (its name, the hemisphere shift, the day on the northern curve) is `host.world`'s since v0.3 (DEC-93); the day
// helpers (`wrapDay`, `northernDay`, `keyed`, `YEAR`) are `shared/year.js`. Pure: no Pixi, no clock.

import { keyed } from '../../../shared/year.js';

// Leaves on the forest: none in winter, fresh in April, full from May, falling from mid-November.
const LEAF = [
  [1, 0],
  [60, 0],
  [85, 0.15],
  [105, 0.6],
  [125, 1],
  [290, 1],
  [315, 0.55],
  [335, 0.1],
  [350, 0],
  [365, 0],
];
// Colour of the leaves: 0 green, about 0.35 first yellow, 0.8 red and orange at the peak (late October), 1 brown.
const TURN = [
  [1, 0],
  [255, 0],
  [275, 0.35],
  [295, 0.8],
  [325, 1],
  [345, 1],
  [365, 0],
];
// The field: pale in winter, bright green in spring, deep in summer, straw patches in autumn.
const GRASS = [
  [1, 0.15],
  [60, 0.3],
  [90, 0.8],
  [120, 1],
  [200, 0.95],
  [250, 0.8],
  [290, 0.55],
  [330, 0.3],
  [365, 0.15],
];
// How wintry the date is (snow is allowed only when this is above 0 or it is cold enough, see `host.world`, the weather).
const WINTER = [
  [1, 1],
  [50, 0.9],
  [80, 0],
  [330, 0],
  [350, 0.8],
  [365, 1],
];

/**
 * The looks of the farm house on a day of the northern curve: the four numbers (0 to 1) that the leaves, their colour, the
 * field and the winter light follow. The curve itself (the name of the season, the hemisphere shift, `day`) is `host.world`'s.
 * @param {number} day  `season.day` of a snapshot of `host.world`
 * @returns {{leaf: number, turn: number, grass: number, winter: number}}
 */
export function seasonLook(day) {
  return {
    leaf: keyed(day, LEAF),
    turn: keyed(day, TURN),
    grass: keyed(day, GRASS),
    winter: keyed(day, WINTER),
  };
}
