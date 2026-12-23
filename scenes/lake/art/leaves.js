// The leaf shapes of the lake's trees (DESIGN.md section 7: a crown is single leaves in each species' own outline). Pure: a
// list of lobes in, a closed outline in a unit box out, and the path text of one leaf placed anywhere. Step 1d has the two
// maples; the ginkgo's fan, the birch's and dogwood's ovals come with 1e.
import { n } from '../../../shared/draw-ops.js';

/** The lobes of a leaf: `[angle in degrees from the leaf's axis, length]`, the axis pointing away from the stem. */
export const LOBES = Object.freeze({
  /** The sugar maple: five lobes, the lower pair short. */
  sugar: [[0, 1], [-52, 0.82], [52, 0.82], [-100, 0.5], [100, 0.5]], // prettier-ignore
  /** The red maple: three lobes and a pair of small ones. */
  red: [[0, 1], [-58, 0.78], [58, 0.78], [-112, 0.34], [112, 0.34]], // prettier-ignore
});

/** How deep a notch between two lobes goes, as a share of the shorter lobe (the sugar maple's are deeper). */
const NOTCH = { sugar: 0.34, red: 0.28 };
/** The half angle of a lobe, in degrees, and how far out its shoulders are. */
const LOBE_HALF = 15;
const SHOULDER = 0.62;

const polar = (degrees, r) => {
  const a = (degrees * Math.PI) / 180;
  return [r * Math.sin(a), -r * Math.cos(a)];
};

/**
 * The outline of a leaf: points of a closed polygon in a box whose longer side is 1, centred on the origin, the leaf's axis
 * pointing up (negative y).
 * @param {'sugar'|'red'} kind
 * @returns {Array<[number, number]>}
 */
export function leafOutline(kind) {
  const lobes = [...LOBES[kind]].sort((a, b) => a[0] - b[0]);
  const raw = [polar(180, NOTCH[kind] * 0.8)];
  lobes.forEach(([angle, length], i) => {
    const before = i === 0 ? -180 : (lobes[i - 1][0] + angle) / 2;
    const shorter = i === 0 ? length : Math.min(length, lobes[i - 1][1]);
    if (i > 0) raw.push(polar(before, NOTCH[kind] * shorter));
    raw.push(
      polar(angle - LOBE_HALF, SHOULDER * length),
      polar(angle, length),
      polar(angle + LOBE_HALF, SHOULDER * length),
    );
  });
  const xs = raw.map((p) => p[0]);
  const ys = raw.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const size = Math.max(x1 - x0, y1 - y0);
  return raw.map(([x, y]) => [(x - (x0 + x1) / 2) / size, (y - (y0 + y1) / 2) / size]);
}

/**
 * The path text (`M x y L ... Z`) of an outline placed at (cx, cy), `size` units long, turned by `angle` radians.
 * @param {Array<[number, number]>} outline
 */
export function leafPath(outline, cx, cy, size, angle) {
  const cos = Math.cos(angle) * size;
  const sin = Math.sin(angle) * size;
  let d = '';
  for (let i = 0; i < outline.length; i++) {
    const [x, y] = outline[i];
    d += `${i === 0 ? 'M' : 'L'}${n(cx + x * cos - y * sin)} ${n(cy + x * sin + y * cos)}`;
  }
  return d + 'Z';
}
