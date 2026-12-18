// The shape of the hay (DEC-129): three low heaps, each a squashed ellipsoid that rests on the ground, with a few dozen
// straws sticking out of them and a few lying on the grass round them. No joints: it never moves. Pure, and seeded, so
// the hay always looks the same. Same space as the animals (y up, z towards the viewer, origin on the ground in the middle).
import { makeRng } from '../../../shared/rng.js';
import { ellipsoidRings } from '../../../shared/three-d/curve.js';
import { createBuilder } from '../../../shared/three-d/tube.js';
import { PART } from './quadruped.js';

/** The heaps: where (x, z), how long, how high and how deep. */
export const HEAPS = [
  { x: -27, z: 5, rx: 27, h: 27, rz: 16 },
  { x: 26, z: 7, rx: 25, h: 23, rz: 15 },
  { x: 0, z: -7, rx: 25, h: 33, rz: 15 },
];

const still = () => [0, 0, 0];

/** How high the heaps are at a place, 0 where there is none: the top of the highest ellipsoid over it. */
export function heapHeight(x, z) {
  let top = 0;
  for (const m of HEAPS) {
    const d = ((x - m.x) / m.rx) ** 2 + ((z - m.z) / m.rz) ** 2;
    if (d < 1) top = Math.max(top, m.h * (0.5 + 0.5 * Math.sqrt(1 - d)));
  }
  return top;
}

export function buildHay(seed = 12) {
  const rng = makeRng(seed);
  const b = createBuilder();
  for (const m of HEAPS) {
    b.tube(ellipsoidRings([m.x, m.h / 2, m.z], [m.rx, m.h / 2, m.rz], 9), {
      segments: 14,
      skin: still,
      part: () => PART.body,
    });
  }
  const straw = (from, way, length, radius) => {
    // A straw bends a little towards the ground as it goes.
    const at = (k) => [
      from[0] + way[0] * length * k,
      Math.max(0.4, from[1] + way[1] * length * k - k * k * length * 0.28), // never into the ground
      from[2] + way[2] * length * k,
    ];

    const shade = rng.range(0.82, 1.08) * (0.72 + 0.38 * Math.min(1, from[1] / 24));
    b.tube(
      [
        { p: at(0), a: radius, b: radius },
        { p: at(0.4), a: radius * 0.95, b: radius * 0.95 },
        { p: at(0.8), a: radius * 0.7, b: radius * 0.7 },
        { p: at(1), a: 0, b: 0 },
      ],
      { segments: 5, skin: still, part: () => PART.hair, shade: () => shade },
    );
  };
  // The straws that stand out of the heaps.
  for (let placed = 0, tries = 0; placed < 230 && tries < 2000; tries++) {
    const x = rng.range(-56, 54);
    const z = rng.range(-20, 22);
    const top = heapHeight(x, z);
    if (top < 3) continue;
    const phi = rng.range(0, Math.PI * 2);
    const out = rng.range(0.35, 0.95);
    const way = [Math.cos(phi) * out, 1 - out * 0.55, Math.sin(phi) * out];
    straw([x, top - 1.5, z], way, rng.range(8, 16), rng.range(0.75, 1.05));
    placed++;
  }
  // The straws that lie on the grass round the heaps.
  for (let i = 0; i < 26; i++) {
    const phi = rng.range(0, Math.PI * 2);
    const x = Math.cos(phi) * rng.range(30, 62);
    const z = Math.sin(phi) * rng.range(12, 24);
    const dir = rng.range(0, Math.PI);
    straw([x, 0.9, z], [Math.cos(dir), 0.05, Math.sin(dir)], rng.range(8, 15), 0.8);
  }
  return b.build();
}
