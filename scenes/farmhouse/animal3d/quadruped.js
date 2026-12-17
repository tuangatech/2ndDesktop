// The parts that every four-legged animal has (DEC-127): a barrel for the body and four legs, each an upper and a lower leg
// in one tube. The horse, the cow and the sheep differ in the numbers they pass here and in what they add (a neck and head, a
// tail, the wool). Pure.
import { resample, smoothstep } from './mesh.js';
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
  legFar: 8,
};

/**
 * The barrel: rings along x, closer together at the ends where the surface turns quickly, each an ellipse from the top line to
 * the bottom line with the half width, all functions of x (`curve` of mesh.js).
 * @param {import('./mesh.js').Builder} b
 * @param {{top: (x: number) => number, bottom: (x: number) => number, width: (x: number) => number, from: number,
 *   to: number, rings?: number, segments?: number, part?: number}} shape
 */
export function addBarrel(
  b,
  { top, bottom, width, from, to, rings = 30, segments = 14, part = PART.body },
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
  b.tube(barrel, { segments, skin: () => [JOINT.torso, JOINT.torso, 0], part: () => part });
}

/**
 * The four legs, each a tube from inside the body down to the sole; the weight passes from the upper joint to the lower one
 * around the knee.
 * @param {import('./mesh.js').Builder} b
 * @param {import('../game/gait.js').Rig} rig
 * @param {object} options
 * @param {number} options.side  how far the legs are from the middle of the body, to each side
 * @param {(c: {hind: boolean, knee: number, sole: number, column: (y: number, r: number, w?: number) => object}) => object[]} options.controls
 *   the rings of one leg from the top to the sole (the last a pole)
 * @param {number} options.hoofTop  how far above the sole the hoof begins (0 for none)
 * @param {{near: number, far: number, hoof: number}} [options.parts]
 * @param {number} [options.shadeTop]  the shade of the leg just below the body (the belly's shadow); 1 for none
 * @param {number} [options.farShade]  the shade of the far legs (they are in the shadow of the body)
 */
export function addLegs(
  b,
  rig,
  { side, controls, hoofTop, parts = {}, shadeTop = 0.62, farShade = 1 },
) {
  const {
    near: nearPart = PART.leg,
    far: farPart = PART.legFar,
    hoof: hoofPart = PART.hoof,
  } = parts;
  const knee = rig.hipRest - rig.thigh;
  const sole = knee - rig.shin;
  rig.legs.forEach((leg, i) => {
    const near = leg.layer === 'near';
    const z = near ? side : -side;
    const column = (y, r, w = 0.9) => ({ p: [leg.x, y, z], a: r, b: r * w });
    const tube = resample(controls({ hind: leg.bend < 0, knee, sole, column }), 26);
    const part = near ? nearPart : farPart;
    const hoof = near ? hoofPart : farPart;
    b.tube(tube, {
      segments: 10,
      up: [1, 0, 0],
      skin: (t, p) => [JOINT.thigh + i, JOINT.shin + i, smoothstep(knee + 3.5, knee - 3.5, p[1])],
      part: (t, p) => (hoofTop > 0 && p[1] < sole + hoofTop ? hoof : part),
      shade: (t, p) =>
        (near ? 1 : farShade) *
        (shadeTop + (1 - shadeTop) * smoothstep(rig.hipRest + 4, rig.hipRest - 14, p[1])),
    });
  });
}
