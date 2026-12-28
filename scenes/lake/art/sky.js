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
/** The warm glow of a low sun: a wide pink band, an orange one and a hot core, one over the other, for the sky above the ridges. */
export const horizonGlow = () =>
  makePicture({ x: -1200, y: -210, width: 2400, height: 420, resolution: 0.3 }, [
    { t: 'glow', x: 0, y: 110, rx: 1150, ry: 200, colour: '#ff8f7a', alpha: 0.8 },
    { t: 'glow', x: 0, y: 120, rx: 640, ry: 135, colour: '#ffa85e', alpha: 0.9 },
    { t: 'glow', x: 0, y: 130, rx: 260, ry: 80, colour: '#ffd79a', alpha: 0.9 },
  ]);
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
 * @returns {{c: number, u: number, v: number, r: number, a: number}[]}  `c` the tint: 0 white, 1 cool, 2 warm;  `u` and `v` 0 to 1; `r` the radius in design units; `a` the alpha
 */
export function starField(seed = 77, count = 150) {
  const rng = makeRng(seed);
  return Array.from({ length: count }, () => {
    const big = rng.next() < 0.1;
    const tint = rng.next(); // most are white, some cool, a few warm
    return {
      c: tint < 0.62 ? 0 : tint < 0.88 ? 1 : 2,
      u: rng.next(),
      v: rng.next() ** 1.4,
      r: big ? 2.1 : rng.range(0.9, 1.5),
      a: big ? rng.range(0.8, 1) : rng.range(0.4, 0.85),
    };
  });
}

/** A star as a soft dot (drawn at 4 pixels a unit, so it stays round when scaled to its size: the sprite's scale is the star's radius over 3). */
export const starDot = () => centred(8, 4, [disc(3, '#ffffff')]);

/**
 * One ray of the sun: a soft beam from a point (the picture's origin) down 900 units, fading toward its end. It is four faint
 * wedges one inside the other, so it has no hard edge. The scene turns and stretches it.
 */
export const rayPicture = () =>
  makePicture(
    { x: -70, y: 0, width: 140, height: 900, resolution: 0.4 },
    [70, 52, 34, 17].map((half) => ({
      t: 'path',
      d: `M -0.8 0 L 0.8 0 L ${half} 900 L -${half} 900 Z`,
      fill: {
        y0: 0,
        y1: 900,
        stops: [
          [0, '#fff3d2', 0.2],
          [0.3, '#ffeec4', 0.09],
          [1, '#ffe8b8', 0],
        ],
      },
    })),
  );
