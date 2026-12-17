// The shape of a horse (DEC-127): a barrel, a neck and head, a mane, an ear, a tail and four legs, each a tube through rings
// (mesh.js). The numbers follow the flat horse of art/animals.js (the body 108 long and 43 to 85 high, the head joint at
// (32, 74), the legs of the rig) so that the 3D horse stands where the drawn one did. Pure.
import { curve, createBuilder, ellipsoidRings, resample, smoothstep } from './mesh.js';
import { PART, addBarrel, addLegs } from './quadruped.js';
import { JOINT } from './skeleton.js';

export { PART };

/** Where the head, the ear and the tail turn, in the space of the gait (y down); the same as the drawn horse. */
export const JOINTS = { head: [32, -74], ear: [60, -115], tail: [-48, -70] };

/** How far the legs are from the middle of the body, to each side. */
const SIDE = 8.4;

const SEGMENTS = 14;

// The barrel: the top line, the bottom line and the half width, along x (the croup, the back, the withers, the chest, the
// belly that rises towards the flank).
const TOP = curve([
  [-51, 68],
  [-49.5, 76],
  [-44, 83],
  [-34, 85],
  [-20, 83.5],
  [-5, 81.5],
  [10, 82.5],
  [24, 85],
  [37, 83.5],
  [46, 78],
  [50, 71],
  [51.5, 66],
]);
const BOTTOM = curve([
  [-51, 66],
  [-49.5, 58],
  [-44, 52],
  [-34, 49],
  [-20, 47],
  [-5, 44.5],
  [10, 43],
  [24, 42.5],
  [37, 44.5],
  [46, 52],
  [50, 59],
  [51.5, 65],
]);
const WIDTH = curve([
  [-51, 0],
  [-49.5, 7],
  [-44, 12.5],
  [-34, 16],
  [-20, 15.2],
  [-5, 14.5],
  [10, 14.8],
  [24, 15.6],
  [37, 14.5],
  [46, 10.5],
  [50, 6],
  [51.5, 0],
]);

/** The weight of the head joint along the neck and head (0 at the body, 1 from a third of the way on). */
const headWeight = (t) => smoothstep(0.04, 0.4, t);

/**
 * @param {import('../game/gait.js').Rig} rig
 */
export function buildHorse(rig) {
  const b = createBuilder();

  addBarrel(b, {
    top: TOP,
    bottom: BOTTOM,
    width: WIDTH,
    from: -51,
    to: 51.5,
    rings: 30,
    segments: SEGMENTS,
  });

  // The neck and the head, one tube from the withers up to the poll and down to the nose.
  const neckPath = [
    { p: [20, 64, 0], a: 17, b: 12.5 },
    { p: [30, 79, 0], a: 14.5, b: 10.8 },
    { p: [42, 95, 0], a: 11.4, b: 9 },
    { p: [53, 109, 0], a: 9.8, b: 8.6 },
    { p: [63, 106, 0], a: 10.4, b: 8.8 },
    { p: [72, 100, 0], a: 8, b: 7 },
    { p: [80, 94, 0], a: 6.2, b: 5.8 },
    { p: [85.5, 90.5, 0], a: 5.2, b: 5 },
    { p: [87.5, 89, 0], a: 0, b: 0 },
  ];
  const neck = resample(neckPath, 30);
  b.tube(neck, {
    segments: SEGMENTS,
    up: [0, 1, 0],
    skin: (t) => [JOINT.torso, JOINT.head, headWeight(t)],
    part: (t) => (t > 0.9 ? PART.muzzle : t > 0.55 ? PART.head : PART.body),
  });

  // The mane along the crest of the neck, from the withers to the poll: a ridge that rides on the back of the neck.
  const crest = [];
  for (let k = 3; k <= 11; k++) {
    const ring = neck[k];
    const way = [neck[k + 1].p[0] - neck[k - 1].p[0], neck[k + 1].p[1] - neck[k - 1].p[1]];
    const len = Math.hypot(...way);
    // The way across the neck, to the back and up.
    const across = [-way[1] / len, way[0] / len];
    const fade = Math.sin(((k - 3) / 8) * Math.PI) * 0.45 + 0.55;
    crest.push({
      p: [ring.p[0] + across[0] * ring.a * 0.96, ring.p[1] + across[1] * ring.a * 0.96, 0],
      a: 3.6 * fade,
      b: 2.4 * fade,
    });
  }
  // The ends are poles a little beyond the first and last ring (two rings at one place would have no way between them).
  const cap = (from, to) => ({
    p: [to.p[0] + (to.p[0] - from.p[0]) * 0.5, to.p[1] + (to.p[1] - from.p[1]) * 0.5, 0],
    a: 0,
    b: 0,
  });
  b.tube(
    [cap(crest[1], crest[0]), ...crest, cap(crest[crest.length - 2], crest[crest.length - 1])],
    {
      segments: 6,
      skin: (t) => [JOINT.torso, JOINT.head, headWeight(0.1 + t * 0.28)],
      part: () => PART.hair,
    },
  );

  // The ears, one on each side of the poll.
  for (const side of [-1, 1]) {
    const ear = resample(
      [
        { p: [55, 112, side * 3.8], a: 3.4, b: 2 },
        { p: [58, 120, side * 4], a: 3.1, b: 1.9 },
        { p: [61.5, 129, side * 3.8], a: 0, b: 0 },
      ],
      6,
    );
    b.tube(ear, {
      segments: 6,
      skin: () => [JOINT.ear, JOINT.ear, 0],
      part: () => PART.ear,
      up: [0, 0, 1],
    });
    // The eyes.
    const eye = ellipsoidRings([66, 106.5, side * 7.6], [1.9, 1.9, 1.5], 6);
    b.tube(eye, { segments: 8, skin: () => [JOINT.head, JOINT.head, 0], part: () => PART.eye });
  }

  // The tail.
  const tail = resample(
    [
      { p: [-46, 70, 0], a: 4.4, b: 3.8 },
      { p: [-53, 66, 0], a: 4.6, b: 4 },
      { p: [-60, 54, 0], a: 4.4, b: 3.8 },
      { p: [-63.5, 38, 0], a: 3.6, b: 3.2 },
      { p: [-64, 26, 0], a: 2.2, b: 2 },
      { p: [-64, 22, 0], a: 0, b: 0 },
    ],
    14,
  );
  b.tube(tail, { segments: 8, skin: () => [JOINT.tail, JOINT.tail, 0], part: () => PART.hair });

  // The legs.
  addLegs(b, rig, {
    side: SIDE,
    hoofTop: 5.4,
    controls: ({ hind, knee, sole, column }) => {
      const topR = hind ? 7.6 : 6.4;
      return [
        column(rig.hipRest + 6, topR),
        column(rig.hipRest - 5, topR - 0.4),
        column(knee + 4, 4.9),
        column(knee, 5.1),
        column(knee - 4, 4.2),
        column(knee - rig.shin * 0.45, 3.9),
        column(sole + 9, 4),
        column(sole + 6.4, 4.4),
        column(sole + 5.6, 4.1),
        column(sole + 4.8, 4.9),
        column(sole + 0.4, 5.3),
        column(sole, 4.2),
        column(sole - 0.05, 0),
      ];
    },
  });

  return b.build();
}
