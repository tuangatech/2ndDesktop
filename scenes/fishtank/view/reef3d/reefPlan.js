// What the two rocks of the tank look like (DEC-123). A rock is thick limbs, each from one point to another with a
// radius at both ends, that rockShape.js melts together. Pure. An original composition; lengths are rock units.
// The ids of the pieces are in docs/scenes/fishtank-cast.md.

const limb = (a, b, ra, rb = ra) => [a, b, ra, rb];
const chain = (points) =>
  points.slice(1).map((p, i) => limb(points[i].slice(0, 3), p.slice(0, 3), points[i][3], p[3]));

// R1, the big rock: a thick mass with two openings, an arch at the sand and a window in the tower.
const MAIN_LIMBS = [
  limb([14, 8, 0], [62, 12, 6], 20, 17),
  limb([30, 16, 2], [46, 46, -6], 21, 15),
  limb([40, 38, -2], [76, 32, 2], 20, 17),
  limb([46, 46, -6], [80, 60, -8], 15, 17),
  // The arch: two legs and what they carry.
  limb([76, 10, 8], [84, 52, -4], 15, 16),
  limb([168, 8, 4], [168, 56, -4], 17, 18),
  ...chain([
    [80, 62, -8, 17],
    [112, 69, -8, 17],
    [140, 69, -8, 17],
    [168, 72, -10, 18],
    [192, 80, -10, 17],
  ]),
  // The right half, solid.
  limb([174, 12, 2], [258, 14, 4], 20, 18),
  limb([192, 18, -4], [196, 80, -10], 22, 18),
  limb([246, 18, 0], [240, 76, -8], 18, 15),
  limb([218, 16, -2], [218, 64, -8], 27, 23),
  limb([180, 46, -4], [236, 46, -4], 20),
  limb([192, 84, -10], [240, 80, -8], 16, 15),
  // The window.
  ...chain([
    [190, 92, -10, 16],
    [180, 120, -10, 12],
    [192, 147, -10, 13],
    [220, 158, -12, 17],
    [248, 144, -10, 17],
    [254, 114, -8, 17],
    [240, 80, -8, 15],
  ]),
];

// R2, a small one for a wide tank: a solid pile.
const SIDE_LIMBS = [
  limb([0, 8, 0], [62, 8, 4], 18, 15),
  limb([14, 14, -2], [32, 50, -6], 18, 13),
  limb([32, 46, -6], [58, 26, -2], 13, 15),
  limb([36, 14, 2], [40, 32, -2], 18, 14),
];

/** `offset` moves the noise, so the two rocks are not alike; `width` and `height` are how far a rock reaches. */
export const ROCKS = {
  main: { limbs: MAIN_LIMBS, offset: 1193, width: 282, height: 182 },
  side: { limbs: SIDE_LIMBS, offset: 5471, width: 90, height: 66 },
};
