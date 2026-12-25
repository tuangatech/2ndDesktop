// The light on the lake's animals: one sun, one soft fill from the sky, both from the lake's own light of the moment (the colour
// of its grade over the land, how dark the night is, where the sun or the moon is on its arc). Pure. The directions are in the
// screen's space: x to the right, y up, z towards the viewer.
import { clamp01 } from '../../../shared/math.js';
import { unit } from '../../../shared/three-d/vec3.js';

/**
 * @param {{sun: number|null, moon: number|null}} tod  from `timeOfDay`
 * @param {number[]} tint  the colour of the light, three numbers from 0 to 1
 * @param {number} dim  1 in the day, less at night: how much of its light an animal keeps
 * @returns {{dir: number[], sun: number[], fill: number[]}}
 */
export function animalLight(tod, tint, dim) {
  const arc = clamp01(tod.sun ?? tod.moon ?? 0.5);
  const high = Math.sin(Math.PI * arc);
  const dir = unit([-Math.cos(Math.PI * arc) * 0.85, 0.3 + 0.7 * high, 0.45]);
  const sun = tint.map((c) => c * dim);
  const fill = [0.5, 0.56, 0.66].map((c, i) => c * tint[i] * dim * 1.05);
  return { dir, sun, fill };
}
