// The form of the mountains and of the near ridge (the owner, 2026-12-25: "lit and shadow faces, ridge lines, haze at the bottom,
// forest on the near ridge"). A range is one flat shape (`landscape.js`); this module works out, from its top line alone, the
// flat shapes laid over it: the face of each peak turned away from the sun (the light comes from the upper left, as on the
// trees), a thin lit edge down the sunny side, the gullies that score both faces, and the small spruces that cover the near
// ridge. Pure: lines in, flat point lists out, the same on every machine; the view (`index.js`) fills them.
import { clamp, lerp, unit } from '../../../shared/math.js';
import { makeRng } from '../../../shared/rng.js';

const round = (v) => Math.round(v * 10) / 10;
/** The smooth value noise of `landscape.js`: in [-0.5, 0.5] along t. */
const noise = (t, wavelength, seed) => {
  const p = t / wavelength;
  const i = Math.floor(p);
  const f = p - i;
  const s = f * f * (3 - 2 * f);
  return lerp(unit(seed, i), unit(seed, i + 1), s) - 0.5;
};

/** The y of a line at x, straight between its points. */
function topAt(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (x <= points[i][0]) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      return lerp(y0, y1, (x - x0) / (x1 - x0));
    }
  }
  return points.at(-1)[1];
}

/**
 * The peaks of a line: each point that is the highest (the smallest y) within `window` points either side and stands at least
 * `rise` units above the lowest point between it and the next peak on each side. Returns their indices, left to right.
 * @param {number[][]} points  `[x, y]`, y down
 */
export function peaksOf(points, { window = 3, rise = 24 } = {}) {
  const found = [];
  for (let i = 1; i < points.length - 1; i++) {
    const y = points[i][1];
    let top = true;
    for (let k = Math.max(0, i - window); k <= Math.min(points.length - 1, i + window); k++) {
      if (k !== i && (points[k][1] < y || (points[k][1] === y && k < i))) top = false;
    }
    if (top) found.push(i);
  }
  // keep a peak only if it rises enough over the valleys to both sides. A crag next to a summit fails that, and so would the
  // summit if it were measured against the crag; so the lowest failing peak goes first, and the others are measured again
  // against the peaks that are left, until every peak stands out
  const lowest = (a, b) => {
    let m = -Infinity;
    for (let k = a; k <= b; k++) m = Math.max(m, points[k][1]);
    return m;
  };
  const kept = found.slice();
  for (;;) {
    let worst = -1;
    kept.forEach((i, n) => {
      const left = n > 0 ? kept[n - 1] : 0;
      const right = n < kept.length - 1 ? kept[n + 1] : points.length - 1;
      const stands =
        lowest(left, i) - points[i][1] >= rise && lowest(i, right) - points[i][1] >= rise;
      if (!stands && (worst < 0 || points[i][1] > points[kept[worst]][1])) worst = n;
    });
    if (worst < 0) return kept;
    kept.splice(worst, 1);
  }
}

/**
 * The faces of a range, seen in the flat style of the scene: each stretch of the top line that falls to the right (it faces away
 * from the sun, which is up and to the left) casts a band of shadow down the flank below it, and each stretch that rises gets a
 * thinner band of light. A band is widest under the summit and pinches out at the valley; its lower edge is ragged and slants
 * back toward the summit, so the boundary under a summit reads as the ridge that runs down toward the viewer. Inside a shadow
 * band, a few narrow darker wedges are the gullies between the spurs.
 * Returns `{shadow, lit, gullies}`, each a list of polygons as flat points `[x0, y0, x1, y1, ...]` in the line's own x.
 * @param {number[][]} points  the top line of the range, `[x, y]`, y down, sorted by x
 * @param {object} options
 * @param {number} options.base  the foot of the range: no band reaches below it
 * @param {number} options.seed
 * @param {number} [options.rise]  how far a stretch must fall (or rise) to get a band
 * @param {number} [options.gullies]  how many gullies in a shadow band, about, for each 100 units of its width
 */
export function faces(points, { base, seed, rise = 24, gullies = 1.2 }) {
  const rng = makeRng(seed);
  // the stretches: from each peak that stands out down to the lowest point before the next one (falling), and up to each peak
  // from the lowest point after the one before (rising); a small bump on the way does not cut a flank in two
  const peaks = peaksOf(points, { rise });
  const lowest = (a, b) => {
    let best = a;
    for (let k = a; k <= b; k++) if (points[k][1] > points[best][1]) best = k;
    return best;
  };
  const runs = [];
  peaks.forEach((p, n) => {
    const prev = n > 0 ? peaks[n - 1] : 0;
    const next = n < peaks.length - 1 ? peaks[n + 1] : points.length - 1;
    const before = lowest(prev, p);
    const after = lowest(p, next);
    if (before < p) runs.push({ from: before, to: p, falls: false });
    if (after > p) runs.push({ from: p, to: after, falls: true });
  });
  const shadow = [];
  const lit = [];
  const cuts = [];
  for (const { from, to, falls } of runs) {
    const run = points.slice(from, to + 1);
    const drop = Math.abs(run.at(-1)[1] - run[0][1]);
    if (drop < rise || run.length < 3) continue;
    if (falls) {
      // The flank away from the sun, from the summit down to the foot: on the left it is bounded by the ridge that runs down from
      // the summit toward the viewer (it drifts right as it goes down and zigzags over the spurs), on the right by the gully
      // that runs down from the valley.
      const width = run.at(-1)[0] - run[0][0];
      // the ridge runs well out over the flank, however close the next summit stands, but never above the top line
      const drift = Math.max(width * 0.7, (base - run[0][1]) * 0.45) * (0.8 + 0.35 * rng.next());
      const below = (x, y) => Math.max(y, topAt(points, x) + 6);
      const [sx, sy] = run[0];
      const [vx, vy] = run.at(-1);
      const steps = Math.max(3, Math.ceil((base - sy) / 16));
      const ridge = [];
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const zig =
          (k % 2 ? 1 : -1) * 4 * Math.sqrt(t) + 22 * noise(t * 300, 90, seed + from) * Math.sqrt(t);
        const rx = sx + drift * t ** 0.85 + zig;
        ridge.push([round(rx), round(below(rx, sy + t * (base - sy)))]);
      }
      const gsteps = Math.max(2, Math.ceil((base - vy) / 16));
      const gully = [];
      for (let k = 1; k <= gsteps; k++) {
        const t = k / gsteps;
        // the gully leans back under the flank and wanders, so the shadow does not end on a straight upright edge
        const x = vx - width * 0.22 * t ** 1.3 + 26 * noise(t * 200, 30, seed + to) * Math.sqrt(t);
        const gx = Math.max(x, sx + drift * t ** 0.85 + 30);
        gully.push([round(gx), round(below(gx, vy + t * (base - vy)))]);
      }
      shadow.push([...run.flat(), ...gully.flat(), ...ridge.reverse().flat()]);
    } else {
      // the sunny flank: a thin band of light just under the top line, widest under the summit
      const depth = clamp(drop * 0.35 + 10, 14, 70);
      const lower = run
        .map(([x, y], k) => {
          const t = k / (run.length - 1); // 1 at the summit
          const d = depth * t ** 0.8 * (1 + 0.3 * noise(x, 50, seed + from));
          return [round(x + d * 0.15), round(Math.min(base, y + d))];
        })
        .reverse();
      lit.push([...run.flat(), ...lower.flat()]);
    }
    const top = run[0][1];
    const depth = Math.max(0, base - top) * 0.45;
    if (!falls) continue;
    // the gullies: narrow wedges from the top line down into the band, leaning back toward the summit
    const width = run.at(-1)[0] - run[0][0];
    const count = Math.round((width / 100) * gullies * (0.6 + rng.next() * 0.8));
    for (let g = 0; g < count; g++) {
      const k = 1 + Math.floor(rng.next() * (run.length - 2));
      const [x, y] = run[k];
      const t = k / (run.length - 1);
      const len = depth * Math.sin((Math.PI / 2) * (1 - t)) ** 0.8 * (0.5 + 0.4 * rng.next());
      if (len < 14) continue;
      const w = 3 + rng.next() * 5;
      const lean = len * (rng.next() * 0.5 - 0.35);
      cuts.push([
        round(x - w / 2), round(y + 1),
        round(x + w / 2), round(y + 2),
        round(x + lean * 0.55 + w * 0.15), round(y + len * 0.6),
        round(x + lean), round(Math.min(base, y + len)),
        round(x + lean * 0.6 - w * 0.3), round(y + len * 0.55),
      ]); // prettier-ignore
    }
  }
  return { shadow, lit, gullies: cuts };
}

/**
 * The small spruces that cover the near ridge: a ragged skyline of tree tops along its top line, and more of them scattered over
 * its body, smaller and closer together higher up (further away). Each is `{x, base, height, width, tone}` (a narrow triangle;
 * `tone` 0 the shadowed side of the wood, 1 the body, 2 a lit top), sorted from the back (top) to the front.
 * @param {number[][]} points  the top line of the ridge
 * @param {object} options
 * @param {number} options.foot  where the ridge ends below (it is covered by the foothills from there)
 * @param {number} options.seed
 */
export function ridgeForest(points, { foot, seed }) {
  const rng = makeRng(seed);
  const at = (x) => {
    if (x <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      if (x <= points[i][0]) {
        const [x0, y0] = points[i - 1];
        const [x1, y1] = points[i];
        return lerp(y0, y1, (x - x0) / (x1 - x0));
      }
    }
    return points.at(-1)[1];
  };
  const trees = [];
  const from = points[0][0];
  const to = points.at(-1)[0];
  // the skyline: close together, standing on the line itself
  for (let x = from; x <= to; x += 3 + rng.next() * 4) {
    const height = 7 + rng.next() * 9;
    trees.push({
      x: round(x),
      base: round(at(x) + 3),
      height: round(height),
      width: round(height * 0.42),
      tone: 1,
    });
  }
  // the body: rows down the slope, sparser and bigger lower down; the patches of lighter wood follow a slow noise
  for (let x = from; x <= to; x += 6 + rng.next() * 6) {
    const top = at(x);
    for (let y = top + 6 + rng.next() * 6; y < foot; y += 7 + rng.next() * 8) {
      const t = clamp((y - top) / Math.max(1, foot - top), 0, 1);
      if (rng.next() < 0.18) continue; // a clearing
      const height = (6 + rng.next() * 6) * (1 + 0.5 * t);
      const patch = noise(x, 160, seed + 5) + 0.5 * noise(x + y * 3, 50, seed + 6);
      trees.push({
        x: round(x + (rng.next() - 0.5) * 6),
        base: round(y),
        height: round(height),
        width: round(height * 0.45),
        tone: patch > 0.12 ? 2 : patch < -0.15 ? 0 : 1,
      });
    }
  }
  return trees.sort((a, b) => a.base - b.base);
}
