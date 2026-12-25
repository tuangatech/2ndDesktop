// The small pictures of the lake's weather and life (DESIGN.md 4.3): the clouds, the banks of fog, the falling things, the rings
// and glints on the water, the fish, the birds and the firefly. Every one is drawn once, small, and used for many sprites (a
// streak for four hundred drops). Each is drawn around its own centre (x and y are minus half the size), so a sprite with its
// anchor in the middle can be put at a point. Pure: no Pixi, no clock; the colours are the light's (the scene tints them).
import { makeRng } from '../../../shared/rng.js';
import { n } from '../../../shared/draw-ops.js';
import { makePicture } from '../../../shared/picture/paint.js';

const centred = (width, height, resolution, ops) =>
  makePicture({ x: -width / 2, y: -height / 2, width, height, resolution }, ops);
const glow = (x, y, rx, ry, colour, alpha) => ({
  t: 'glow',
  x: n(x),
  y: n(y),
  rx: n(rx),
  ry: n(ry),
  colour,
  alpha,
});
const oval = (x, y, rx, ry, fill, alpha = 1) => ({
  t: 'ellipse',
  x: n(x),
  y: n(y),
  rx: n(rx),
  ry: n(ry),
  fill,
  alpha,
});

/**
 * A cloud in the lake's flat style: a long soft base and a few round tops in white, a cooler shade under the base (the scene
 * tints it grey in rain and dark at night).
 */
export function cloudPicture(variant = 0) {
  const rng = makeRng(131 + variant);
  const ops = [oval(0, 20, 236, 15, '#d9e0e6', 0.85), oval(0, 12, 252, 17, '#f6f8f8', 0.95)];
  const puffs = 5 + (variant % 2);
  for (let i = 0; i < puffs; i++) {
    const x = -170 + (i * 340) / (puffs - 1) + rng.range(-14, 14);
    const r = rng.range(30, 56) * (1 - Math.abs(x) / 460);
    ops.push(oval(x, 6 - r * 0.45, r * 1.25, r * 0.78, '#fbfcfc', 0.96));
  }
  ops.push(glow(0, 4, 250, 40, '#ffffff', 0.35));
  return centred(560, 150, 0.5, ops);
}

/** A long bank of fog, wider than the design so it can drift sideways without showing an end. */
export function fogPicture(seed = 132) {
  const rng = makeRng(seed);
  const ops = [];
  for (let i = 0; i < 20; i++) {
    ops.push(
      glow(
        -1300 + i * 136 + rng.range(-40, 40),
        rng.range(-18, 18),
        rng.range(200, 320),
        rng.range(40, 70),
        '#e3eaed',
        rng.range(0.5, 0.78),
      ),
    );
  }
  return centred(2900, 180, 0.3, ops);
}

/** A raindrop as a thin streak, falling straight down (the scene turns it with the wind). */
export const rainPicture = () =>
  centred(6, 24, 1, [
    { t: 'path', d: 'M 0 -10 L 0 10', stroke: '#dce6ee', width: 1.4, cap: 'round' },
  ]);

/** A snowflake: a small soft white dot. */
export const flakePicture = () =>
  centred(8, 8, 2, [glow(0, 0, 4, 4, '#fbfbf7', 1), oval(0, 0, 1.8, 1.8, '#fbfbf7')]);

/** The colours of the leaves that fall: the four of the autumn (as the leaves lying on the banks). */
export const LEAF_COLOURS = ['#d9a23c', '#c2692f', '#b4552e', '#e0b44a'];
/** A leaf: a small oval in an autumn colour, turned by the scene as it falls. */
export const leafPicture = (colour) => centred(10, 6, 2, [oval(0, 0, 4.6, 2.4, colour)]);

/** The colours of the petals that fall: the dogwood's, white and pink. */
export const PETAL_COLOURS = ['#f7f3ea', '#f0b3c3', '#f6dde4'];
/** A petal: a small pale oval. */
export const petalPicture = (colour) => centred(7, 5, 2, [oval(0, 0, 3.2, 1.9, colour)]);

/** A ring on the water: a thin ellipse, scaled as it spreads (its alpha fades with its age). */
export const ringPicture = () =>
  centred(64, 16, 2, [
    { t: 'ellipse', x: 0, y: 0, rx: 30, ry: 6.4, stroke: '#eef5f6', width: 1.5 },
  ]);

/** A glint of the sun (or the moon) on the water: a short bright dash with a soft end. */
export const glintPicture = () =>
  centred(40, 8, 2, [glow(0, 0, 19, 3.6, '#fff1c8', 0.9), oval(0, 0, 8, 0.9, '#fffaee')]);

/** The fish in the air, seen from the side, nose to the right, in the dark of the water. */
export const fishPicture = () =>
  centred(44, 20, 2, [
    {
      t: 'path',
      d: 'M -10 0 Q -2 -5 8 -2.6 Q 12 -1 13 0 Q 12 1 8 2.6 Q -2 5 -10 0 Z M -9 0 L -17 -5.5 L -15 0 L -17 5.5 Z',
      fill: '#4c6670',
    },
    oval(1, 1.6, 8, 1.7, '#cdd9d6', 0.8),
    oval(8, -0.8, 0.9, 0.9, '#1d2a30'),
  ]);

/** A bird seen from far, in three poses of its wings: raised (0), level (1) and lowered (2). */
export function birdPicture(pose) {
  const d = [
    'M -9 -6 Q -4 -7.5 0 0 Q 4 -7.5 9 -6',
    'M -9 -1 Q -4 -4 0 0 Q 4 -4 9 -1',
    'M -9 4 Q -4 0 0 0 Q 4 0 9 4',
  ][pose];
  return centred(22, 16, 2, [{ t: 'path', d, stroke: '#4d5864', width: 1.7, cap: 'round' }]);
}

/** A firefly: a small warm glow with a bright point. */
export const fireflyPicture = () =>
  centred(6.5, 6.5, 4, [glow(0, 0, 3, 3, '#d8f080', 0.7), oval(0, 0, 0.45, 0.45, '#f8fbc4')]);

/**
 * The tail of a shooting star: a wedge standing on its head (at the foot of the picture), 100 units long and 3.4 wide there, that
 * grows fainter and thinner toward its end. The scene turns it along the path and stretches it to the length of the tail.
 */
export const meteorTailPicture = () =>
  makePicture({ x: -3, y: 0, width: 6, height: 100, resolution: 2 }, [
    {
      t: 'path',
      d: 'M -0.25 0 L 0.25 0 L 1.7 100 L -1.7 100 Z',
      fill: {
        y0: 0,
        y1: 100,
        stops: [
          [0, '#b9cff5', 0],
          [0.55, '#c9daf8', 0.35],
          [0.9, '#eef4ff', 0.85],
          [1, '#ffffff', 1],
        ],
      },
    },
  ]);

/** The head of a shooting star: a point of white light in a faint blue glow. */
export const meteorHeadPicture = () =>
  centred(16, 16, 3, [glow(0, 0, 8, 8, '#cfe0ff', 0.3), glow(0, 0, 2.6, 2.6, '#ffffff', 1)]);
