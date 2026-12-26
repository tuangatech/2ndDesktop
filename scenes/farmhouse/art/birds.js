// The two birds of the sky (scenes/farmhouse/DESIGN.md rule R23): a robin and a blue jay, each in two pictures: the body (with
// the head and the tail) and one wing, which the scene turns about the shoulder to make it beat. Pure, like the other art
// modules: drawing operations, a texture each when the scene needs them. Drawn in the bird's own space: the origin is the
// middle of the body, the nose to the right, about 40 units long from beak to tail.
import { n } from './colour.js';
import { makePicture } from './draw.js';

const RESOLUTION = 2;

const oval = (x, y, rx, ry, fill, extra = {}) => ({ t: 'ellipse', x, y, rx, ry, fill, ...extra });
const poly = (points, fill) => ({
  t: 'path',
  d: `M ${points.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L ')} Z`,
  fill,
});
/** An ellipse turned about its own centre, as a path. */
const tilted = (x, y, rx, ry, degrees, fill) => {
  const a = (degrees * Math.PI) / 180;
  const points = [];
  for (let i = 0; i < 20; i++) {
    const t = (i / 20) * Math.PI * 2;
    const px = Math.cos(t) * rx;
    const py = Math.sin(t) * ry;
    points.push([x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a)]);
  }
  return poly(points, fill);
};

/** Where the shoulder is, in the bird's space: the wing turns about it. */
export const SHOULDER = Object.freeze([2, -3]);

const FRAMES = {
  body: { x: -28, y: -14, width: 52, height: 26 },
  wing: { x: -9, y: -23, width: 18, height: 25 },
};

function robin() {
  return {
    body: [
      poly(
        [
          [-8, -2],
          [-21, -5],
          [-21, 3],
          [-8, 3],
        ],
        '#52463d',
      ),
      oval(0, 0, 11.5, 6.4, '#6b5c50'),
      oval(3.5, 2.2, 7.8, 4.4, '#d8642c'), // the red-orange breast
      oval(10.5, -3.2, 5.2, 5, '#4a4039'),
      oval(11.4, -4.2, 1.5, 1.5, '#f4eee2'),
      oval(11.7, -4.2, 0.8, 0.8, '#1d1a18'),
      poly(
        [
          [14.8, -3.8],
          [19.5, -2.6],
          [14.8, -1.5],
        ],
        '#e6b13a',
      ),
    ],
    wing: [
      tilted(-1.5, -9.5, 4.6, 10.5, -12, '#5a4c42'),
      tilted(-1, -13, 2.4, 5.5, -12, '#7b6a5c'),
    ],
  };
}

function jay() {
  return {
    body: [
      poly(
        [
          [-9, -2],
          [-27, -5.5],
          [-27, 3.5],
          [-9, 3],
        ],
        '#2f5aa0',
      ),
      oval(-19, -1, 1.2, 3.2, '#1d2b4a'), // the dark bars of the tail
      oval(-14, -0.6, 1.1, 3, '#1d2b4a'),
      oval(0, 0, 12.4, 6.8, '#3f70b8'),
      oval(3.5, 2.6, 8.4, 4.2, '#e6ebf0'), // the pale breast
      oval(11, -3.6, 5.8, 5.2, '#5688cc'),
      tilted(8.8, -9, 2.6, 5.2, -28, '#3f70b8'), // the crest
      { t: 'path', d: 'M 7.5 1.4 Q 12.5 3.8 14 -1.2', stroke: '#1c2433', width: 1.5, cap: 'round' }, // the collar
      oval(11.8, -4.4, 1.4, 1.4, '#f4eee2'),
      oval(12.1, -4.4, 0.8, 0.8, '#10131a'),
      poly(
        [
          [15.2, -4.2],
          [20.5, -2.8],
          [15.2, -1.6],
        ],
        '#2b2f38',
      ),
    ],
    wing: [
      tilted(-1.5, -9.5, 4.8, 11, -12, '#2f5aa0'),
      tilted(-1.8, -9, 4.2, 1.1, -12, '#1d2b4a'), // the dark bars of the wing
      tilted(-1.6, -13, 4, 1, -12, '#e6ebf0'),
      tilted(-1.2, -5.5, 3.8, 1, -12, '#1d2b4a'),
    ],
  };
}

/**
 * The pictures of one bird: `body` and `wing`, and the shoulder.
 * @param {'robin'|'jay'} kind
 */
export function birdParts(kind) {
  const ops = kind === 'jay' ? jay() : robin();
  return {
    body: makePicture({ ...FRAMES.body, resolution: RESOLUTION }, ops.body),
    wing: makePicture({ ...FRAMES.wing, resolution: RESOLUTION }, ops.wing),
    shoulder: SHOULDER,
  };
}
