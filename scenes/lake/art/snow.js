// The snow and the ice as plain data (DESIGN.md 4.2, `lake-winter.png`): the caps on the ranges, the copy of a picture that makes
// a rim of snow along the top of every bough and every tier of a conifer, and the floes of the ice rim. Pure: no Pixi, no clock.
import { lerp, unit } from '../../../shared/math.js';
import { makeRng } from '../../../shared/rng.js';
import { makePicture } from '../../../shared/picture/paint.js';
import { n } from '../../../shared/draw-ops.js';
import { SNOW } from './palette.js';

/** The y (in design units) below which the snow on a range reaches, for the amount of snow 0 to 1: the peaks first. */
export const snowLevel = (snow) => lerp(330, 570, snow);

/**
 * The caps of snow on a range: for every stretch of the line that stands higher than the snow level, a polygon from the line
 * down to a ragged lower edge. Returns lists of flat points `[x0, y0, x1, y1, ...]`.
 * @param {number[][]} line  `[x, y]` points of the range's top edge
 * @param {number} snow  0 to 1
 * @param {number} seed
 */
export function snowCaps(line, snow, seed) {
  if (snow <= 0) return [];
  const level = snowLevel(snow);
  const edge = (x) => level + (unit(seed, Math.round(x / 20)) - 0.5) * 26;
  const caps = [];
  let run = [];
  const close = () => {
    if (run.length >= 2) {
      const top = run.flatMap(([x, y]) => [x, y]);
      const low = run
        .slice()
        .reverse()
        .flatMap(([x, y], i, all) => {
          const end = i === 0 || i === all.length / 2 - 1 || i === run.length - 1;
          return [x, end ? y : Math.max(y + 3, edge(x))];
        });
      caps.push([...top, ...low]);
    }
    run = [];
  };
  for (const p of line) {
    if (p[1] < edge(p[0])) run.push(p);
    else close();
  }
  close();
  return caps;
}

/** `d` of an SVG path (absolute commands M L Q C Z, as the lake writes them) moved by `dy`. */
export function shiftPath(d, dy) {
  let at = 0;
  return d.replace(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g, (token) => {
    if (/[A-Za-z]/.test(token)) {
      at = 0;
      return token;
    }
    const value = at++ % 2 ? n(+token + dy) : token;
    return value;
  });
}

/**
 * The snow on a tree's picture: the same shapes, all in the snow's white, moved up `rise` units. Drawn behind the tree, the
 * white shows along every upper edge (the top of a bough, of a twig, of a tier): a rim of snow, from one small texture.
 * @param {{x: number, y: number, width: number, height: number, ops: object[]}} picture
 * @param {number} rise
 * @param {number} resolution
 */
export function snowUnder(picture, rise, resolution) {
  const ops = [];
  for (const op of picture.ops) {
    if (op.t === 'path') {
      const line = !op.fill && op.stroke;
      ops.push({
        t: 'path',
        d: shiftPath(op.d, -rise),
        ...(line
          ? { stroke: SNOW.bright, width: (op.width ?? 1) + 0.8, cap: op.cap ?? 'round' }
          : { fill: SNOW.bright }),
      });
    } else if (op.t === 'rect') ops.push({ ...op, y: n(op.y - rise), fill: SNOW.bright });
    else if (op.t === 'ellipse') ops.push({ ...op, y: n(op.y - rise), fill: SNOW.bright });
  }
  return makePicture(
    {
      x: picture.x,
      y: picture.y - rise - 1,
      width: picture.width,
      height: picture.height + rise + 1,
      resolution,
    },
    ops,
  );
}

/**
 * The floes of the ice on one side, from a seed: `{x, dy, rx, ry, order}` in the bank's own x, `dy` units below the water line,
 * `order` 0 to 1 (the floes with the lowest order are there first as the ice forms).
 * @param {number} seed
 * @param {number} reach  how far from its edge the bank goes
 */
export function floesOf(seed, reach) {
  const rng = makeRng(seed);
  const out = [];
  for (let i = 0; i < 16; i++) {
    const near = i < 10;
    out.push({
      x: rng.range(reach * 0.15, reach + (near ? 60 : 160)),
      dy: near ? rng.range(10, 42) : rng.range(40, 130),
      rx: rng.range(10, near ? 30 : 38),
      ry: rng.range(2.4, 4.6),
      order: (i + rng.next()) / 16,
    });
  }
  return out;
}
