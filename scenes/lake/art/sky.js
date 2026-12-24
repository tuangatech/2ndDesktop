// The sun, the moon and the stars of the lake (DESIGN.md 4.1): a soft halo (drawn small, it is only a glow) and a disc (drawn
// at 1.5 times, so its edge stays clean on a 4K screen). Pictures are drawn around their own centre, so a sprite put at a point
// is centred on it. The stars are a field of points in units of the screen (`u` across, `v` down the sky), so the same stars
// fill any width. Pure: no Pixi, no clock.
import { makeRng } from '../../../shared/rng.js';
import { makePicture } from '../../../shared/picture/paint.js';

const centred = (size, resolution, ops) =>
  makePicture({ x: -size / 2, y: -size / 2, width: size, height: size, resolution }, ops);
const glow = (rx, colour, alpha) => ({ t: 'glow', x: 0, y: 0, rx, ry: rx, colour, alpha });
const disc = (rx, fill, x = 0, y = 0) => ({ t: 'ellipse', x, y, rx, ry: rx, fill });

/** The sun's wide warm glow. */
export const sunHalo = () =>
  centred(520, 0.35, [glow(256, '#fff0c4', 0.45), glow(110, '#fff6dc', 0.75)]);
/** The sun's disc. */
export const sunDisc = () => centred(80, 1.5, [disc(30, '#fffaea')]);
/** The moon's cool glow. */
export const moonHalo = () =>
  centred(360, 0.4, [glow(172, '#b4c6ee', 0.42), glow(78, '#dce6ff', 0.5)]);
/** The moon's disc with two soft craters. */
export const moonDisc = () =>
  centred(80, 1.5, [
    disc(34, '#f1efe2'),
    disc(7, '#dedccd', -11, -8),
    disc(5, '#e3e1d3', 11, 10),
    disc(4, '#e6e4d6', 8, -14),
  ]);

/**
 * The stars: `count` points, thicker toward the top of the sky, a few bigger and brighter.
 * @returns {{u: number, v: number, r: number, a: number}[]}  `u` and `v` 0 to 1; `r` the radius in design units; `a` the alpha
 */
export function starField(seed = 77, count = 150) {
  const rng = makeRng(seed);
  return Array.from({ length: count }, () => {
    const big = rng.next() < 0.1;
    return {
      u: rng.next(),
      v: rng.next() ** 1.4,
      r: big ? 2.1 : rng.range(0.9, 1.5),
      a: big ? rng.range(0.8, 1) : rng.range(0.4, 0.85),
    };
  });
}
