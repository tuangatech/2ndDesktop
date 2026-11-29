// The garden in front of the house (rule R24): a tulip in four colours, in two pictures (the stem with its leaves, and the
// flower) so the scene can grow the one and open the other; and a holly bush with its berries in a picture of their own,
// and a cap of snow. Pure, like the other art modules: drawing operations, a texture each when the scene needs them.
import { n } from './colour.js';
import { makePicture } from './draw.js';

const RESOLUTION = 2;

/** The tulips: about 27 units tall with the flower (the porch door is 60): the owner asked twice for smaller ones with shorter stems (DEC-81). */
export const TULIP_SIZE = 0.95;
export const STEM_HEIGHT = 20;
/** The bed (design units, along the foot of the foundation, left of the porch steps) and how many tulips it holds. */
export const TULIP_BEDS = Object.freeze([{ from: 868, to: 1004, count: 12 }]);
/** The holly bushes: where their foot is and how large. They stand clear of the lit windows (x 935 to 975 and 1127 to 1167, down to y 553 with the glow), which are drawn over the grade and so over any bush that reaches them (the owner, 2026-11-28). */
export const HOLLY_PLACES = Object.freeze([
  { x: 895, y: 584, size: 1.0 },
  { x: 1214, y: 584, size: 1.1 },
  { x: 1288, y: 583, size: 1.0 },
]);

const oval = (x, y, rx, ry, fill, extra = {}) => ({ t: 'ellipse', x, y, rx, ry, fill, ...extra });
const poly = (points, fill) => ({
  t: 'path',
  d: `M ${points.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L ')} Z`,
  fill,
});

/** The tulip colours: red, yellow, pink and purple (each: the petals, the shaded petals). */
export const TULIP_COLOURS = Object.freeze([
  ['#d63a33', '#a82a2a'],
  ['#f0c93a', '#cf9d22'],
  ['#ec86ae', '#c95f8d'],
  ['#8d52b0', '#6a3a8a'],
]);

/** A tulip's stem and its two long leaves, in its own space: the foot at the origin, standing 20 units high. */
export function tulipStemPicture() {
  const green = '#5d8a3e';
  const dark = '#46702d';
  const ops = [
    {
      t: 'path',
      d: 'M 0 0 L 0 -20',
      stroke: green,
      width: 1.6,
      cap: 'round',
    },
    poly(
      [
        [0.5, 0],
        [-5, -5],
        [-4.5, -9.5],
        [-1, -4.5],
      ],
      dark,
    ),
    poly(
      [
        [-0.5, 0],
        [5, -4.5],
        [4.5, -9],
        [1, -3.5],
      ],
      green,
    ),
  ];
  return makePicture({ x: -9, y: -20, width: 18, height: 21, resolution: RESOLUTION }, ops);
}

/** A tulip's flower, in its own space: the stem's top (the foot of the cup) at the origin. Open: the petals spread. */
export function tulipFlowerPicture(colour) {
  const [light, shade] = TULIP_COLOURS[colour % TULIP_COLOURS.length];
  const ops = [
    poly(
      [
        [-4.2, -3],
        [-4.8, -9.5],
        [-2.4, -7],
        [0, -10.6],
        [2.4, -7],
        [4.8, -9.5],
        [4.2, -3],
        [0, 0.8],
      ],
      light,
    ),
    oval(0, -4.4, 2.4, 4.6, shade, { alpha: 0.55 }),
    oval(-1.8, -6, 0.9, 2.2, '#ffffff', { alpha: 0.25 }),
  ];
  return makePicture({ x: -6, y: -12, width: 12, height: 14, resolution: RESOLUTION }, ops);
}

/** The holly bush: a dark glossy green, with a ragged edge, in its own space (the foot at the origin, 54 wide, 40 high). */
export function hollyPicture() {
  const ops = [
    oval(0, -13, 27, 13, '#27402b'),
    oval(-12, -21, 15, 12, '#2f4d33'),
    oval(11, -22, 16, 12, '#2c4a30'),
    oval(0, -27, 14, 10, '#355a3a'),
  ];
  // Points of leaves along the top and sides, so the edge is not a smooth ball.
  for (let i = 0; i < 18; i++) {
    const a = Math.PI * (1.05 + (i / 17) * 0.9);
    const x = Math.cos(a) * 27 * (0.7 + 0.3 * ((i * 7) % 3) * 0.5);
    const y = -14 + Math.sin(a) * 21;
    ops.push(oval(x, y, 3.2, 2, i % 2 ? '#3d6a42' : '#2b4a30'));
  }
  return makePicture({ x: -31, y: -42, width: 62, height: 44, resolution: RESOLUTION }, ops);
}

/** The holly's berries, in the same space as the bush: clusters of red among the leaves. */
export function hollyBerriesPicture() {
  const spots = [
    [-20, -14],
    [-14, -22],
    [-8, -12],
    [-3, -26],
    [4, -17],
    [9, -28],
    [13, -14],
    [18, -23],
    [22, -11],
    [-26, -9],
    [-11, -30],
    [0, -9],
    [7, -22],
    [16, -31],
    [-17, -17],
  ];
  const ops = [];
  for (const [x, y] of spots) {
    ops.push(
      oval(x, y, 2.5, 2.5, '#c8262c'),
      oval(x - 0.7, y - 0.8, 0.8, 0.8, '#f08a80', { alpha: 0.8 }),
    );
  }
  return makePicture({ x: -31, y: -42, width: 62, height: 44, resolution: RESOLUTION }, ops);
}

/** A cap of snow for the holly (the scene shows it as the snow lies). */
export function hollySnowPicture() {
  const ops = [
    oval(0, -27, 17, 5, '#f4f7fa', { alpha: 0.95 }),
    oval(-13, -21, 10, 4, '#f4f7fa', { alpha: 0.9 }),
    oval(13, -22, 10, 4, '#f4f7fa', { alpha: 0.9 }),
  ];
  return makePicture({ x: -31, y: -42, width: 62, height: 44, resolution: RESOLUTION }, ops);
}
