// The shape of a sheep (DEC-127): a body of wool made of a cluster of round puffs, a dark head with its ears out to the sides
// and four thin dark legs, from the numbers of the flat sheep of art/animals.js (the body 60 long and 12 to 48 high, the head
// joint at (24, 34), no tail). Pure.
import { createBuilder, ellipsoidRings, resample, smoothstep } from './mesh.js';
import { PART, addLegs } from './quadruped.js';
import { JOINT } from './skeleton.js';

/** Where the head and the ear turn, in the space of the gait (y down); the same as the drawn sheep. A sheep has no tail. */
export const JOINTS = { head: [24, -34], ear: [30, -37], tail: [-30, -30] };

const SIDE = 7;

// The puffs of wool: centre x and y, radius (the sprite's circles, y up), and how far to each side the pair of puffs stands.
const PUFFS = [
  [-20, 36, 14, 6],
  [-4, 44, 17, 5],
  [14, 40, 16, 6],
  [-10, 30, 15, 8],
  [10, 28, 15, 8],
  [-28, 30, 10, 5],
  [25, 32, 10, 5],
];

const headWeight = (t) => smoothstep(0.02, 0.3, t);

/** @param {import('../game/gait.js').Rig} rig */
export function buildSheep(rig) {
  const b = createBuilder();
  const wool = () => [JOINT.torso, JOINT.torso, 0];

  // The body under the wool, then the puffs, in the middle and to each side.
  b.tube(ellipsoidRings([0, 30, 0], [30, 18, 16], 9), {
    segments: 12,
    skin: wool,
    part: () => PART.body,
  });
  for (const [x, y, r, side] of PUFFS) {
    for (const z of [0, side, -side]) {
      const k = z === 0 ? 1 : 0.88;
      b.tube(ellipsoidRings([x, y, z], [r * k, r * k, r * 0.85 * k], 7), {
        segments: 9,
        skin: wool,
        part: () => PART.body,
      });
    }
  }

  // The head, dark, hanging a little: one tube from the neck to the nose.
  const head = resample(
    [
      { p: [28, 38, 0], a: 8.5, b: 6.4 },
      { p: [37, 34, 0], a: 9.4, b: 7 },
      { p: [43, 27, 0], a: 8, b: 6.2 },
      { p: [46, 20, 0], a: 5.6, b: 4.6 },
      { p: [46.6, 17, 0], a: 0, b: 0 },
    ],
    16,
  );
  b.tube(head, {
    segments: 10,
    skin: (t) => [JOINT.torso, JOINT.head, headWeight(t)],
    part: () => PART.hair,
  });
  // The tuft of wool on the forehead.
  b.tube(ellipsoidRings([38, 45, 0], [6.2, 5.6, 5.4], 6), {
    segments: 9,
    skin: () => [JOINT.head, JOINT.head, 0],
    part: () => PART.body,
  });

  for (const side of [-1, 1]) {
    const ear = resample(
      [
        { p: [34, 38, side * 4], a: 2.4, b: 1.5 },
        { p: [31, 38, side * 9.5], a: 2.5, b: 1.4 },
        { p: [28, 36, side * 15], a: 0, b: 0 },
      ],
      6,
    );
    b.tube(ear, {
      segments: 6,
      skin: () => [JOINT.ear, JOINT.ear, 0],
      part: () => PART.hair,
      up: [1, 0, 0],
    });
    b.tube(ellipsoidRings([41.5, 30.5, side * 5.4], [1.3, 1.3, 1], 6), {
      segments: 8,
      skin: () => [JOINT.head, JOINT.head, 0],
      part: () => PART.eye,
    });
  }

  addLegs(b, rig, {
    side: SIDE,
    hoofTop: 0,
    shadeTop: 0.8,
    farShade: 0.72,
    parts: { near: PART.hair, far: PART.hair, hoof: PART.hair },
    controls: ({ hind, knee, sole, column }) => [
      column(rig.hipRest + 6, hind ? 4.6 : 4.2),
      column(rig.hipRest - 2, 3.4),
      column(knee, 2.6),
      column(knee - rig.shin * 0.5, 2.1),
      column(sole + 1.5, 2.3),
      column(sole, 2.1),
      column(sole - 0.05, 0),
    ],
  });
  return b.build();
}
