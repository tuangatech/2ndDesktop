// The shape of a cow (DEC-127): a deep barrel, a short thick neck and a broad head, an udder, ears out to the sides, a tail
// with a tuft and four legs, from the numbers of the flat cow of art/animals.js (the body 102 long and 35 to 85 high, the head
// joint at (30, 62)). The patches are not in the shape: the shader paints them on the rest position. Pure.
import { curve, createBuilder, ellipsoidRings, resample, smoothstep } from './mesh.js';
import { PART, addBarrel, addLegs } from './quadruped.js';
import { JOINT } from './skeleton.js';

/** Where the head, the ear and the tail turn, in the space of the gait (y down); the same as the drawn cow. */
export const JOINTS = { head: [30, -62], ear: [55, -78], tail: [-50, -70] };

const SIDE = 9.2;
const SEGMENTS = 14;

const TOP = curve([
  [-51, 64],
  [-48, 74],
  [-38, 83],
  [-20, 85.5],
  [0, 85],
  [20, 85.5],
  [36, 84.5],
  [46, 79],
  [51, 71],
  [52.5, 65],
]);
const BOTTOM = curve([
  [-51, 62],
  [-48, 52],
  [-38, 43],
  [-20, 37.5],
  [0, 34.5],
  [20, 35.5],
  [36, 39],
  [46, 47],
  [51, 56],
  [52.5, 63],
]);
const WIDTH = curve([
  [-51, 0],
  [-48, 8],
  [-38, 14],
  [-20, 16.5],
  [0, 17.2],
  [20, 17],
  [36, 15.5],
  [46, 11],
  [51, 6],
  [52.5, 0],
]);

const headWeight = (t) => smoothstep(0.03, 0.34, t);

/** @param {import('../game/gait.js').Rig} rig */
export function buildCow(rig) {
  const b = createBuilder();
  addBarrel(b, {
    top: TOP,
    bottom: BOTTOM,
    width: WIDTH,
    from: -51,
    to: 52.5,
    rings: 30,
    segments: SEGMENTS,
  });

  // The neck and the head, one tube: from the shoulder, forward and a little down, to the broad muzzle.
  const neck = resample(
    [
      { p: [26, 62, 0], a: 19, b: 14 },
      { p: [42, 64, 0], a: 15.5, b: 12.2 },
      { p: [58, 66, 0], a: 12.6, b: 10.8 },
      { p: [69, 64.5, 0], a: 11.8, b: 10.2 },
      { p: [78, 61, 0], a: 9.2, b: 8.6 },
      { p: [84, 57.5, 0], a: 7.6, b: 7.8 },
      { p: [87.5, 55.5, 0], a: 0, b: 0 },
    ],
    26,
  );
  b.tube(neck, {
    segments: SEGMENTS,
    skin: (t) => [JOINT.torso, JOINT.head, headWeight(t)],
    part: (t) => (t > 0.84 ? PART.muzzle : t > 0.5 ? PART.head : PART.body),
  });

  // The udder, between the hind legs.
  b.tube(ellipsoidRings([-18, 36, 0], [8.5, 6.2, 7], 6), {
    segments: 10,
    skin: () => [JOINT.torso, JOINT.torso, 0],
    part: () => PART.muzzle,
  });

  for (const side of [-1, 1]) {
    // The ears are flat leaves: out to the sides from behind the poll, wide in x and thin, drooping a little, so that from
    // the side each is a leaf shape and not a bump.
    const ear = resample(
      [
        { p: [57, 75, side * 6], a: 3, b: 1.8 },
        { p: [56, 76, side * 12], a: 6, b: 1.4 },
        { p: [54, 74, side * 19], a: 6.6, b: 1.2 },
        { p: [52, 70.5, side * 25], a: 4, b: 0.9 },
        { p: [50.5, 67, side * 28.5], a: 0, b: 0 },
      ],
      12,
    );
    b.tube(ear, {
      segments: 8,
      skin: () => [JOINT.ear, JOINT.ear, 0],
      part: () => PART.ear,
      up: [1, 0, 0],
    });
    // The eyes.
    b.tube(ellipsoidRings([72.5, 67.5, side * 8.6], [1.9, 1.9, 1.5], 6), {
      segments: 8,
      skin: () => [JOINT.head, JOINT.head, 0],
      part: () => PART.eye,
    });
  }

  // The tail with a tuft: a thin stalk that swells smoothly into a teardrop of hair (no step between the two).
  const tail = resample(
    [
      { p: [-50, 70, 0], a: 2.8, b: 2.6 },
      { p: [-56, 62, 0], a: 2.4, b: 2.2 },
      { p: [-59, 48, 0], a: 2.1, b: 2 },
      { p: [-59, 34, 0], a: 2, b: 1.9 },
      { p: [-58.5, 24, 0], a: 2, b: 1.9 },
      { p: [-58, 19, 0], a: 2.8, b: 2.4 },
      { p: [-57.5, 14.5, 0], a: 3.5, b: 3 },
      { p: [-57, 10, 0], a: 3.3, b: 2.8 },
      { p: [-57, 6.5, 0], a: 2.2, b: 1.9 },
      { p: [-57, 4, 0], a: 1, b: 0.9 },
      { p: [-57, 3, 0], a: 0, b: 0 },
    ],
    36,
  );
  b.tube(tail, { segments: 8, skin: () => [JOINT.tail, JOINT.tail, 0], part: () => PART.hair });

  addLegs(b, rig, {
    side: SIDE,
    hoofTop: 6.5,
    shadeTop: 0.7,
    controls: ({ hind, knee, sole, column }) => {
      const topR = hind ? 8.6 : 7.4;
      return [
        column(rig.hipRest + 8, topR),
        column(rig.hipRest - 4, topR - 0.5),
        column(knee + 3, 5.6),
        column(knee, 5.5),
        column(knee - 4, 4.6),
        column(knee - rig.shin * 0.45, 4.3),
        column(sole + 9, 4.2),
        column(sole + 7.4, 4.6),
        column(sole + 6.5, 4.2),
        column(sole + 5.6, 5),
        column(sole + 0.4, 5.3),
        column(sole, 4.4),
        column(sole - 0.05, 0),
      ];
    },
  });
  return b.build();
}
