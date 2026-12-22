// The parts that every four-legged animal has (DEC-127): a barrel for the body and four legs, each an upper and a lower leg
// in one tube. The horse, the cow and the sheep differ in the numbers they pass here and in what they add (a neck and head, a
// tail, the wool). Pure.
import { JOINT } from './skeleton.js';

/** The parts: what the shader colours (the coat, the mane, the hooves, ...). */
export const PART = {
  body: 0,
  head: 1,
  leg: 2,
  hair: 3,
  hoof: 4,
  eye: 5,
  muzzle: 6,
  ear: 7,
  /** A leg that darkens towards the hoof below the knee (a horse's points, DEC-135). */
  points: 8,
  /** A cow's horn (DEC-137). */
  horn: 9,
};

/**
 * The barrel: rings along x, closer together at the ends where the surface turns quickly, each an ellipse from the top line to
 * the bottom line with the half width, all functions of x (`curve` of mesh.js).
 * @param {import('./mesh.js').Builder} b
 * @param {{top: (x: number) => number, bottom: (x: number) => number, width: (x: number) => number, from: number,
 *   to: number, rings?: number, segments?: number, part?: number, bump?: (p: number[]) => number,
 *   shade?: (t: number, p: number[]) => number}} shape  `bump` and `shade` as in `tube` (the wool of the sheep)
 */
export function addBarrel(
  b,
  { top, bottom, width, from, to, rings = 30, segments = 14, part = PART.body, bump, shade },
) {
  const barrel = [];
  for (let k = 0; k < rings; k++) {
    const s = 0.5 - 0.5 * Math.cos((k / (rings - 1)) * Math.PI);
    const x = from + s * (to - from);
    const end = k === 0 || k === rings - 1;
    barrel.push({
      p: [x, (top(x) + bottom(x)) / 2, 0],
      a: end ? 0 : (top(x) - bottom(x)) / 2,
      b: end ? 0 : width(x),
    });
  }
  b.tube(barrel, {
    segments,
    skin: () => [JOINT.torso, JOINT.torso, 0],
    part: () => part,
    bump,
    shade,
  });
}

/**
 * The frame of a head that runs from the poll to the tip of the muzzle: `at(t, off)` is the point `t` of the way along it
 * (0 at the poll, 1 at the tip) and `off` across it towards the jaw (and `k` more, for a ring that is rounder than its profile).
 * @param {number[]} poll
 * @param {number[]} tip
 */
export function headFrame(poll, tip) {
  const along = [tip[0] - poll[0], tip[1] - poll[1]];
  const length = Math.hypot(...along);
  const d = [along[0] / length, along[1] / length];
  const back = [d[1], -d[0]]; // across the head, towards the jaw
  const at = (t, off, k = 0) => [
    poll[0] + d[0] * length * t + back[0] * (off + k),
    poll[1] + d[1] * length * t + back[1] * (off + k),
  ];
  return { along, length, d, back, at };
}
