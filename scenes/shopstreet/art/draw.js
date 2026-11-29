// Builders for the drawing operations of a picture. The operations are the farm house's (scenes/farmhouse/art/draw.js:
// rect, ellipse, path, glow, clip; a fill is a '#rrggbb' colour or a vertical gradient), so the painter that scene uses
// can paint these pictures too when the shop street becomes a scene. Only the builders are here: this concept step has
// no painter, `toSvg.js` turns the same operations into an SVG for the preview picture.
import { n } from './colour.js';

export const rect = (x, y, w, h, fill, extra = {}) => ({
  t: 'rect',
  x: n(x),
  y: n(y),
  w: n(w),
  h: n(h),
  fill,
  ...extra,
});
export const ellipse = (x, y, rx, ry, fill, extra = {}) => ({
  t: 'ellipse',
  x: n(x),
  y: n(y),
  rx: n(rx),
  ry: n(ry),
  fill,
  ...extra,
});
export const ball = (x, y, r, fill, extra = {}) => ellipse(x, y, r, r, fill, extra);
export const path = (d, fill, extra = {}) => ({ t: 'path', d, fill, ...extra });
export const glow = (x, y, rx, ry, colour, alpha) => ({
  t: 'glow',
  x: n(x),
  y: n(y),
  rx: n(rx),
  ry: n(ry),
  colour,
  alpha,
});

/** Path text for a list of [x, y] points: a polyline, closed when `close` is set. */
export const poly = (points, close = false) =>
  'M' + points.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L') + (close ? ' Z' : '');

/** A line through points: stroke only, round ends. */
export const line = (points, stroke, width, extra = {}) => ({
  t: 'path',
  d: poly(points),
  stroke,
  width: n(width),
  cap: 'round',
  ...extra,
});

/** A vertical gradient fill from the top colour to the bottom one (both may be clear). */
export const gradient = (y0, y1, c1, c2, a1 = 1, a2 = 1) => ({
  y0,
  y1,
  stops: [
    [0, c1, a1],
    [1, c2, a2],
  ],
});

/** A band that is clear at both edges, thickest a third of the way down: no line shows where it starts. */
export const band = (y0, y1, colour, alpha) => ({
  y0,
  y1,
  stops: [
    [0, colour, 0],
    [0.35, colour, alpha],
    [1, colour, 0],
  ],
});

/** A soft shadow on the ground: an oval that is darkest in the middle. */
export const shadow = (x, y, rx, ry = rx * 0.14, alpha = 0.2) =>
  glow(x, y, rx, ry, '#2e2a26', alpha);

/**
 * The operations scaled by `k` about the point (ax, ay): to make one piece bigger or smaller without changing its drawing
 * code. Path text must be plain x y pairs (M, L, Q), which every piece of this scene uses except the awning's arcs.
 * @param {object[]} ops
 */
export function scaleOps(ops, k, ax, ay) {
  const X = (v) => ax + (v - ax) * k;
  const Y = (v) => ay + (v - ay) * k;
  const fill = (f) => (f && typeof f === 'object' ? { ...f, y0: n(Y(f.y0)), y1: n(Y(f.y1)) } : f);
  return ops.map((op) => {
    const o = { ...op };
    if (op.t === 'rect') {
      Object.assign(o, { x: n(X(op.x)), y: n(Y(op.y)), w: n(op.w * k), h: n(op.h * k) });
      if (op.rx) o.rx = n(op.rx * k);
    } else if (op.t === 'ellipse' || op.t === 'glow') {
      Object.assign(o, { x: n(X(op.x)), y: n(Y(op.y)), rx: n(op.rx * k), ry: n(op.ry * k) });
    } else if (op.t === 'path') {
      o.d = op.d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a, b) => `${n(X(+a))} ${n(Y(+b))}`);
    }
    if (op.fill) o.fill = fill(op.fill);
    if (op.width) o.width = n(op.width * k);
    return o;
  });
}
