// The wood of a leafy tree (step 2d, after the owner's look at the winter trees): a trunk that narrows smoothly from its flare
// to its top, limbs that leave it and bend toward the light, and the branches and twigs that fork from them, each a tapered
// shape. The same picture is the whole of a bare tree in winter and the frame the leaves hide in summer. Pure: a species'
// trunk spec and a seed in, drawing operations out (the same on every machine), in the tree's own space (x = 0 on the trunk's
// axis, y = 0 on the ground, up is negative).
import { n } from '../../../shared/draw-ops.js';
import { clamp, lerp, wrapPi } from '../../../shared/math.js';
import { makeRng } from '../../../shared/rng.js';

const UP = -Math.PI / 2;
const DOWN = Math.PI / 2;

/** The points of a quadratic curve `from` to `to` bending toward `control`, `steps` + 1 of them. */
const quad = (from, control, to, steps) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const a = (1 - t) ** 2;
    const b = 2 * (1 - t) * t;
    const c = t * t;
    return [a * from[0] + b * control[0] + c * to[0], a * from[1] + b * control[1] + c * to[1]];
  });

/** Collects the operations and the box they cover. */
function sink() {
  const ops = [];
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const see = (x, y, pad = 0) => {
    box.x0 = Math.min(box.x0, x - pad);
    box.x1 = Math.max(box.x1, x + pad);
    box.y0 = Math.min(box.y0, y - pad);
    box.y1 = Math.max(box.y1, y + pad);
  };
  return { ops, box, see };
}

/** A tapered shape along a centre line of `[x, y, width]` points, as the text of a closed path. */
function taperPath(points) {
  const left = [];
  const right = [];
  points.forEach(([x, y, w], i) => {
    const [px, py] = points[Math.max(0, i - 1)];
    const [qx, qy] = points[Math.min(points.length - 1, i + 1)];
    const len = Math.hypot(qx - px, qy - py) || 1;
    const nx = -(qy - py) / len;
    const ny = (qx - px) / len;
    left.push([x + (nx * w) / 2, y + (ny * w) / 2]);
    right.push([x - (nx * w) / 2, y - (ny * w) / 2]);
  });
  const all = [...left, ...right.reverse()];
  return all.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${n(x)} ${n(y)}`).join('') + 'Z';
}

/** A line along the points, for the thin twigs. */
const linePath = (points) =>
  points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${n(x)} ${n(y)}`).join('');

/**
 * A branch that grows `len` units from (x, y) at `angle`, bending toward the light (`curl` above 0, up; below 0, down: a weeping
 * twig), narrowing from `w` to a little under half. Down to `depth` more generations fork from it: side branches part way along,
 * and two at the tip.
 */
function grow(out, rng, bark, { x, y, angle, len, w, depth, curl, inside }) {
  const steps = clamp(Math.round(len / 10), 3, 9);
  const points = [];
  let a = angle;
  let px = x;
  let py = y;
  for (let i = 0; i <= steps; i++) {
    if (inside && i > 0 && !inside(px, py)) break; // a twig stops at the edge of the crown: summer leaves hide it, no stub shows
    points.push([px, py, lerp(w, w * 0.42, i / steps)]);
    out.see(px, py, w);
    a += wrapPi((curl >= 0 ? UP : DOWN) - a) * 0.15 * Math.abs(curl) + (rng.next() - 0.5) * 0.18;
    px += (Math.cos(a) * len) / steps;
    py += (Math.sin(a) * len) / steps;
  }
  if (points.length < 2) return;
  if (w >= 2.4) out.ops.push({ t: 'path', d: taperPath(points), fill: bark.body });
  else
    out.ops.push({
      t: 'path',
      d: linePath(points),
      stroke: bark.line,
      alpha: 0.85,
      width: n(Math.max(0.9, w * 0.8)),
      cap: 'round',
    });
  if (depth <= 0) return;
  const side = rng.next() < 0.5 ? 1 : -1;
  [0.42, 0.72].forEach((at, k) => {
    const [bx, by] = points[Math.min(points.length - 1, Math.round(at * steps))];
    const heading = Math.atan2(points.at(-1)[1] - points[0][1], points.at(-1)[0] - points[0][0]);
    const turn = (0.4 + rng.next() * 0.4) * (k % 2 ? -side : side);
    grow(out, rng, bark, {
      x: bx,
      y: by,
      angle: heading + turn,
      len: len * lerp(0.5, 0.35, at),
      w: w * 0.55,
      depth: depth - 1,
      curl,
      inside,
    });
  });
  const [tx, ty] = points.at(-1);
  for (const turn of [-1, 1]) {
    grow(out, rng, bark, {
      x: tx,
      y: ty,
      angle: a + turn * (0.3 + rng.next() * 0.35),
      len: len * 0.45,
      w: w * 0.5,
      depth: depth - 1,
      curl,
      inside,
    });
  }
}

/**
 * The trunk (or stems) and the limbs of a tree.
 * @param {{base: number, top: number, width: number, stems?: {dx: number, lean: number}[], marks?: number,
 *          limbs: number[][], twigs?: {depth: number, curl: number}}} t  the species' trunk (`shapeOf(...).trunk`)
 * @param {{body: string, shade: string, light: string, line: string}} bark
 * @param {number} seed
 * @param {(x: number, y: number) => boolean} [inside]  where the twigs may go (the crown): they stop at its edge
 * @returns {{ops: object[], box: {x: number, y: number, width: number, height: number}}}
 */
export function woodOf(t, bark, seed, inside) {
  const rng = makeRng(seed + 101);
  const out = sink();
  const { depth = 2, curl = 0.5 } = t.twigs ?? {};
  const stems = t.stems ?? [{ dx: 0, lean: (rng.next() - 0.5) * 6 }]; // one trunk leans a little
  const halfTop = (t.width * 0.6) / 2;
  const halfBase = t.base / 2;
  const spines = [];

  // the stems: one smooth taper each, from the flare at the ground to the fork
  if (t.top > 0) {
    for (const { dx, lean } of stems) {
      const spine = quad([dx, 0], [dx + lean * 0.2, -t.top * 0.55], [dx + lean, -t.top], 14);
      const points = spine.map(([x, y], i) => [
        x,
        y,
        2 * lerp(halfTop, halfBase, (1 - i / 14) ** 2.6),
      ]);
      spines.push(spine);
      for (const [x, y, w] of points) out.see(x, y, w);
      out.ops.push({ t: 'path', d: taperPath(points), fill: bark.body });
      // the shaded side: the right half of the same shape
      const shade = points.map(([x, y, w], i) => [x + w * 0.25, y, w * 0.5 + 0 * i]);
      out.ops.push({ t: 'path', d: taperPath(shade), fill: bark.shade });
      // the lit edge
      out.ops.push({
        t: 'path',
        d: linePath(points.map(([x, y, w]) => [x - w * 0.36, y])),
        stroke: bark.light,
        width: 1.6,
        cap: 'round',
      });
      // furrows (or, on a birch, dark dashes across the white bark)
      for (let k = 0; k < 4; k++) {
        const s0 = rng.next() * 0.3;
        const s1 = s0 + 0.15 + rng.next() * 0.25;
        const off = (rng.next() - 0.5) * 0.7;
        const at = (s) => {
          const i = Math.round(s * 14);
          const [x, y, w] = points[i];
          return [x + off * w, y];
        };
        out.ops.push({
          t: 'path',
          d: linePath([at(s0), at((s0 + s1) / 2), at(s1)]),
          stroke: bark.line,
          width: 1,
          alpha: 0.5,
        });
      }
      for (let k = 0; k < (t.marks ?? 0); k++) {
        const [x, y, w] = points[Math.round((0.08 + rng.next() * 0.84) * 14)];
        out.ops.push({
          t: 'path',
          d: `M${n(x - w * 0.3)} ${n(y)} L${n(x + w * 0.3)} ${n(y)}`,
          stroke: bark.line,
          width: 1.8,
          cap: 'round',
        });
      }
    }
  }

  // the limbs: each leaves the trunk and bends out and up to its tip, then forks into branches and twigs
  t.limbs.forEach(([x, y, from = -t.top, width = t.width * 0.55], i) => {
    const spine = spines.length ? spines[i % spines.length] : null;
    const at = spine ? clamp(Math.round((-from / t.top) * 14), 0, 14) : 0;
    const [ax, ay] = spine ? spine[at] : [0, from];
    const start = spine
      ? Math.min(width, 2 * lerp(halfTop, halfBase, (1 - at / 14) ** 2.6) * 0.8)
      : width;
    const spineOfLimb = quad([ax, ay], [lerp(ax, x, 0.6), lerp(ay, y, 0.18)], [x, y], 10);
    const heading = Math.atan2(y - ay, x - ax);
    const points = spineOfLimb.map(([px, py], k) => [px, py, lerp(start, start * 0.4, k / 10)]);
    for (const [px, py, w] of points) out.see(px, py, w);
    out.ops.push({ t: 'path', d: taperPath(points), fill: bark.body });
    const len = Math.hypot(x - ax, y - ay);
    // the branches fork from the outer half of the limb and from its end
    grow(out, rng, bark, {
      x,
      y,
      angle: Math.atan2(y - spineOfLimb[8][1], x - spineOfLimb[8][0]),
      len: len * 0.5,
      w: start * 0.4,
      depth,
      curl,
      inside,
    });
    for (const k of [4, 7]) {
      const [bx, by] = spineOfLimb[k];
      grow(out, rng, bark, {
        x: bx,
        y: by,
        angle:
          heading + (k === 4 ? -1 : 1) * (0.45 + rng.next() * 0.35) * (rng.next() < 0.5 ? 1 : -1),
        len: len * 0.45,
        w: start * 0.34,
        depth: depth - 1,
        curl,
        inside,
      });
    }
  });

  const { x0, y0, x1, y1 } = out.box;
  const reach = Math.max(Math.abs(x0), Math.abs(x1)) + 3;
  return {
    ops: out.ops,
    box: { x: -reach, y: y0 - 3, width: 2 * reach, height: y1 - y0 + 3 },
  };
}
