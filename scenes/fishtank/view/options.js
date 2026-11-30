// The tank's options from scene.json, turned into the numbers the view uses. Pure: no Pixi, so a unit test can hold it.
// The host has already checked a value against the manifest; a value this file does not know is still ignored.
import { visual } from './visualConfig.js';

/** The share of a bubble chain that is made for a value of the `bubbles` option (1, a third or 0), or undefined. */
export function bubbleLevel(value) {
  const levels = visual.bubbles.levels;
  return typeof value === 'string' && Object.hasOwn(levels, value) ? levels[value] : undefined;
}
