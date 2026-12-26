// The land of the lake as plain data (DESIGN.md section 5): the far range (two ranges), the near ridge and the foothills, the far
// forest and the two banks (each a back mound and a front lip).
// Pure: a seed in, lists of points out, the same on every machine; no Pixi, no clock. The view (`index.js`) turns the points
// into polygons and redraws them when the screen's width changes.
//
// Every line is a function of x in the design's coordinates, so a wider screen shows more of the same hills and a seed never
// changes what a narrower screen showed: the mountain range and the ridge are anchored on the middle (`centre`), the banks on
// their own edge (`left`, `right`), see `layout.place`. A line is made of control points (the shape the owner chose in the
// mock-ups), a smooth value noise of two wavelengths (so no two ridges look drawn by one hand) and a short moving average that
// rounds the peaks a little.
import { clamp, lerp, smooth, unit } from '../../../shared/math.js';
import { makeRng } from '../../../shared/rng.js';
import { DESIGN, FAR_SHORE, WATERLINE } from '../layout.js';

/** The scene's own seed (a fixed number: the same land at every launch). */
export const SEED = 20261222;

/** How far, in design units, a line reaches either side of the design: enough for the widest screen shown, 32:9 at 1080 high. */
const REACH = 1100;
/** The distance between two points of a line. */
const STEP = 20;

/** A smooth value noise in [-0.5, 0.5] along x: the same x and seed give the same number. */
const noise = (x, wavelength, seed) => {
  const p = x / wavelength;
  const i = Math.floor(p);
  return lerp(unit(seed, i), unit(seed, i + 1), smooth(p - i)) - 0.5;
};

/** The value at x of a line given by `[x, y]` control points sorted by x (straight between them, flat beyond the ends). */
function through(controls, x) {
  if (x <= controls[0][0]) return controls[0][1];
  for (let i = 1; i < controls.length; i++) {
    if (x <= controls[i][0]) {
      const [x0, y0] = controls[i - 1];
      const [x1, y1] = controls[i];
      return lerp(y0, y1, (x - x0) / (x1 - x0));
    }
  }
  return controls.at(-1)[1];
}

/**
 * A line across the design and `REACH` units beyond it either side: control points, noise of `rough` units at wavelengths 170
 * and 60, crags of `crag` units, then a moving average of `2 * average + 1` points (0: none, so the peaks stay sharp). Returns
 * `[x, y]` points every `step` units.
 *
 * The crags are a ridged noise (the absolute value of a noise, at wavelengths 70 and 26): pointed tops and rounded notches
 * between them, as rock breaks, where a plain noise gives soft round bumps. They grow with the height of the line, so the
 * summits are broken and the low slopes stay smooth.
 */
function line(
  controls,
  { rough, seed, average = 1, crag = 0, step = STEP, from = -REACH, to = DESIGN.width + REACH },
) {
  const raw = [];
  for (let x = from; x <= to + 1e-9; x += step) {
    const base = through(controls, x);
    const high = clamp((640 - base) / 260, 0.25, 1);
    const rock = crag
      ? crag *
        high *
        (2 * Math.abs(noise(x, 70, seed + 5)) + 1.2 * Math.abs(noise(x, 26, seed + 6)) - 0.5)
      : 0;
    raw.push([x, base + rough * (noise(x, 170, seed) + 0.5 * noise(x, 60, seed + 1)) + rock]);
  }
  return raw.map(([x], i) => {
    let sum = 0;
    let count = 0;
    for (let k = Math.max(0, i - average); k <= Math.min(raw.length - 1, i + average); k++) {
      sum += raw[k][1];
      count++;
    }
    return [x, Math.round((sum / count) * 10) / 10];
  });
}

// The far pale range, behind the main one: it shows above it at the sides and through the saddle, a second row of peaks. Its
// summits are lower than the main peak and nowhere opposite it, so the two ranges do not make a V around the middle.
const PALE_RANGE = [
  [-1100, 430], [-600, 392], [-300, 360], [-80, 326], [30, 348], [130, 338], [240, 372], [380, 410], [520, 450],
  [640, 462], [720, 446], [790, 432], [850, 450], [920, 490], [1000, 520], [1120, 500], [1260, 440], [1420, 404],
  [1520, 392], [1610, 386], [1690, 358], [1740, 380], [1830, 396], [1960, 412], [2200, 384], [2500, 370],
  [2800, 392], [3020, 404],
]; // prettier-ignore
// The far range: a broad massif on the left with several summits, a shoulder that steps down to a high saddle left of the
// middle (not a V down to the forest), then a slope that climbs in steps (a tooth, a shoulder) to one tall peak right of the
// middle, steep on both faces, and a long broken ridge to the right. Crags break every top (`crag` in `landscape`).
const FAR_RANGE = [
  [-1100, 470], [-600, 444], [-300, 420], [-120, 412], [0, 404], [110, 400], [190, 386], [260, 372], [320, 392],
  [370, 400], [430, 388], [500, 412], [560, 432], [610, 438], [660, 434], [720, 458], [780, 486], [830, 498],
  [880, 494], [930, 466], [970, 452], [1010, 466], [1060, 430], [1110, 408], [1160, 402], [1200, 360],
  [1236, 304], [1272, 336], [1310, 380], [1360, 372], [1420, 392], [1490, 384], [1560, 404], [1640, 414],
  [1760, 438], [1920, 450], [2300, 470], [2700, 440], [3020, 470],
]; // prettier-ignore
// The near ridge: a green hill on each side, low in the middle where the far forest stands.
const NEAR_RIDGE = [
  [-1100, 640], [-300, 600], [0, 560], [120, 530], [220, 520], [340, 540], [460, 575], [580, 630], [700, 680],
  [800, 698], [900, 690], [1000, 660], [1100, 615], [1220, 586], [1300, 580], [1400, 590], [1520, 604],
  [1650, 622], [1800, 646], [2100, 630], [3020, 650],
]; // prettier-ignore
// The foothills: darker, low hills in front of the ridge that reach the far shore; across the middle they are a low hazy band
// (the mock-up's far shore) that the far forest stands in front of.
const FOOTHILLS = [
  [-1100, 680], [0, 652], [200, 636], [380, 646], [500, 656], [600, 662], [700, 658], [800, 664], [900, 660], [1000, 656],
  [1100, 662], [1200, 668], [1300, 660], [1400, 654], [1600, 668], [1800, 654], [2100, 662], [3020, 670],
]; // prettier-ignore
// The banks, from the screen's edge to where the bank meets the water (the water line is `WATERLINE`). A bank is written in
// its own edge's coordinates: the left bank from the left edge (-60 is a little off the screen), the right bank in the design's
// x (1920 is its edge, 1980 a little off the screen). Each is a back mound (high and wide, where the trees stand) and a front
// bank (lower, with the lip of lighter grass and the flowers).
const LEFT_BACK = [
  [-60, 624], [100, 620], [240, 626], [380, 642], [490, 660], [580, 680], [650, 700], [700, WATERLINE],
]; // prettier-ignore
const RIGHT_BACK = [
  [1180, WATERLINE], [1212, 704], [1270, 686], [1360, 668], [1480, 652], [1620, 638], [1780, 630], [1920, 626], [1980, 624],
]; // prettier-ignore
const LEFT_BANK = [
  [-60, 668], [100, 668], [240, 678], [380, 686], [500, 692], [580, 698], [640, 706], [680, 718], [700, WATERLINE],
]; // prettier-ignore
const RIGHT_BANK = [
  [1160, WATERLINE], [1188, 718], [1236, 706], [1296, 698], [1390, 692], [1500, 686], [1640, 680], [1780, 676], [1900, 672], [1980, 668],
]; // prettier-ignore

/** Where a bank ends below: its foot is the water line, so a bank tapers to nothing where it meets the water. */
const BANK_FOOT = WATERLINE + 1;
/** How far down from the top edge of a bank its lip of lighter grass reaches. */
export const BANK_LIP = 7;

/** A bank: the points of its top edge (the noise gives the grass a living edge), and where the lip ends. */
function bank(controls, seed) {
  const top = [];
  const last = controls.at(-1)[0];
  const first = controls[0][0];
  for (let x = first; x <= last + 1e-9; x += STEP) {
    const edge = x <= first + 1e-9 || x >= last - 1e-9 ? 0 : 1; // the two ends stay where they are
    // slow swells and small hummocks of grass, so a bank is not a straight slope
    // long swells (a rise, a dip), slow swells and small hummocks of grass, so a bank is nowhere a straight slope
    const y =
      through(controls, x) +
      edge * (22 * noise(x, 210, seed + 9) + 9 * noise(x, 90, seed) + 5 * noise(x, 36, seed + 5));
    top.push([x, Math.round(Math.min(y, WATERLINE) * 10) / 10]);
  }
  return { top, foot: BANK_FOOT };
}

/** The y of a bank's top edge at x (in the bank's own coordinates), straight between its points; the end values beyond them. */
export function bankTopAt(bank, x) {
  const pts = bank.top;
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0])
      return lerp(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]));
  }
  return pts.at(-1)[1];
}

/**
 * The far forest: small spruces on the far shore in three rows going back, a few hundred of them, thinning out at either end.
 * The rows stand back from the water on the far meadow (the owner's choice of 2026-12-25: the meadow stays between them and
 * the water), each further back smaller and hazier (the view mixes the back row with the air), and their feet follow a slow
 * swell of the ground, so no row is a straight line. The heights come in clumps (a slow noise: stands of tall trees, low
 * stretches, now and then one taller than the rest), not a hedge that rises to the middle (the owner, 2026-12-25: "2 or 3 rows
 * going back, varied heights"). Each is `{x, base, height, width, tone, row}` (a narrow triangle; `tone` is an index into the
 * palette's list); row 0 is the back row, 2 the front one.
 */
function forest(seed) {
  const rng = makeRng(seed);
  const trees = [];
  const from = 340;
  const to = 1480;
  for (const [row, foot, scale, gap] of [
    [0, FAR_SHORE - 46, 0.62, 0.05],
    [1, FAR_SHORE - 34, 0.82, 0.12],
    [2, FAR_SHORE - 25, 1, 0.3],
  ]) {
    for (let x = from + row * 3; x <= to; x += 4 + row + rng.next() * (5 + 2 * row)) {
      const ends = Math.min(1, (x - from) / 160, (to - x) / 160) ** 0.7; // thin out only near the ends
      const clump =
        0.35 + 1.25 * (noise(x, 130, seed + row) + 0.5) + 0.4 * noise(x, 37, seed + 7 + row);
      if (rng.next() < gap * (1.4 - clump)) continue; // the front rows are open in places, so the meadow shows
      const tall = rng.next() < 0.05 ? 1.35 : 1;
      const height = (26 + rng.next() * 34) * clump * tall * ends * scale;
      if (height < 6) continue;
      const ground = 4 * noise(x, 220, seed + 13) + 2 * noise(x, 70, seed + 14 + row);
      trees.push({
        x: Math.round(x * 10) / 10,
        base: Math.round((foot + ground - rng.next() * 3) * 10) / 10,
        height: Math.round(Math.min(78, height) * 10) / 10,
        width: Math.round(height * (0.28 + rng.next() * 0.1) * 10) / 10,
        tone:
          row === 0
            ? 1 + Math.floor(rng.next() * 2)
            : row === 1
              ? Math.floor(rng.next() * 3)
              : rng.pick([0, 2]),
        row,
      });
    }
  }
  return trees;
}

/**
 * The dark edge of the far shore where it meets the water: the shade under the bank and its wet foot, a ragged band a few units
 * high along the whole far shore. `[x, y]` points of its top edge, anchored on the middle; it closes down to `FAR_SHORE`.
 */
function shoreEdge(seed) {
  const out = [];
  for (let x = 300; x <= 1520; x += 8) {
    const y =
      FAR_SHORE - 2.5 - 3 * (noise(x, 90, seed) + 0.5) - 1.5 * (noise(x, 23, seed + 1) + 0.5);
    out.push([x, Math.round(y * 10) / 10]);
  }
  return out;
}

/**
 * The outline of a far spruce as flat points `[x0, y0, x1, y1, ...]` (a tree of 16 units or more has three tiers with a notch
 * between them, a smaller one is a triangle): the mock-up's far forest is made of such small tiered trees.
 */
export function farSpruce({ x, base, height, width }) {
  const half = width / 2;
  if (height < 16) return [x - half, base, x + half, base, x, base - height];
  const t1 = base - height * 0.62; // where the second tier starts
  const t2 = base - height * 0.3;
  const notch = half * 0.62;
  return [
    x, base - height,
    x + half * 0.42, t1 + height * 0.06,
    x + notch * 0.5, t1 + height * 0.02,
    x + half * 0.74, t2 + height * 0.06,
    x + notch * 0.8, t2 + height * 0.02,
    x + half, base,
    x - half, base,
    x - notch * 0.8, t2 + height * 0.02,
    x - half * 0.74, t2 + height * 0.06,
    x - notch * 0.5, t1 + height * 0.02,
    x - half * 0.42, t1 + height * 0.06,
  ]; // prettier-ignore
}

/**
 * The leafy trees among the far spruces (maple, ginkgo, birch and dogwood, hazy and small, in the mock-up's yellow-green and tan):
 * each `{x, base, height, width, tone, kind, front}`, in groups of three to five with open meadow between, smaller toward the
 * ends of the far shore.
 */
function leafy(seed) {
  const rng = makeRng(seed);
  const out = [];
  const SIZES = {
    maple: [30, 44, 0.95],
    ginkgo: [34, 50, 0.66],
    birch: [34, 48, 0.3],
    dogwood: [16, 24, 1.5],
  };
  const TONES = { maple: [1, 0, 3], ginkgo: [0, 2], birch: [3], dogwood: [2] };
  for (const [centre, kinds] of [
    [430, ['maple', 'birch', 'dogwood']],
    [560, ['ginkgo', 'maple', 'maple', 'dogwood']],
    [700, ['birch', 'ginkgo', 'maple']],
    [850, ['maple', 'dogwood', 'ginkgo', 'birch', 'maple']],
    [1000, ['ginkgo', 'maple', 'birch', 'dogwood']],
    [1150, ['maple', 'birch', 'ginkgo', 'ginkgo']],
    [1290, ['dogwood', 'maple', 'birch']],
    [1410, ['maple', 'ginkgo', 'birch']],
  ]) {
    kinds.forEach((kind, i) => {
      const x = centre + (i - (kinds.length - 1) / 2) * 32 + (rng.next() - 0.5) * 22;
      const t = clamp((x - 340) / 1140, 0, 1);
      const [lo, hi, aspect] = SIZES[kind];
      const height = lerp(lo * 0.75, hi * 1.1, rng.next()) * (0.65 + 0.35 * Math.sin(Math.PI * t));
      out.push({
        x: Math.round(x * 10) / 10,
        base: Math.round((FAR_SHORE - 28 - rng.next() * 8) * 10) / 10,
        height: Math.round(height * 10) / 10,
        width: Math.round(height * aspect * 10) / 10,
        tone: rng.pick(TONES[kind]),
        kind,
        front: rng.next() < 0.6, // drawn over the spruces, or behind them
      });
    });
  }
  return out;
}

/** The outline of a far leafy tree as flat points: a lobed cone, widest low down, like the mock-up's small maples and ginkgos. */
export function farLeaf({ x, base, height, width }) {
  const h = height;
  const w = width / 2;
  return [
    x, base - h,
    x + w * 0.3, base - h * 0.9,
    x + w * 0.55, base - h * 0.74,
    x + w * 0.44, base - h * 0.68,
    x + w * 0.82, base - h * 0.48,
    x + w * 0.66, base - h * 0.4,
    x + w, base - h * 0.16,
    x + w * 0.84, base,
    x - w * 0.84, base,
    x - w, base - h * 0.16,
    x - w * 0.66, base - h * 0.4,
    x - w * 0.82, base - h * 0.48,
    x - w * 0.44, base - h * 0.68,
    x - w * 0.55, base - h * 0.74,
    x - w * 0.3, base - h * 0.9,
  ]; // prettier-ignore
}

/**
 * The outline of a far leafy tree as flat polygons (each a list `[x0, y0, x1, y1, ...]`): a maple a lobed round crown on a short
 * trunk, a ginkgo a lobed cone, a birch a narrow pale oval on a thin trunk, a dogwood two flat tiers. All small and flat: far
 * trees are only a shape.
 */
export function farTree(tree) {
  const { x, base, height: h, width, kind } = tree;
  const w = width / 2;
  const phase = (x * 7.3) % 6.28; // each tree has its own lobes
  const lobed = (cx, cy, rx, ry, lobes, depth) => {
    const pts = [];
    for (let i = 0; i < lobes * 3; i++) {
      const a = (i / (lobes * 3)) * Math.PI * 2;
      const r = 1 + depth * Math.sin(a * lobes + phase);
      pts.push(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r);
    }
    return pts;
  };
  const trunk = (half, top) => [
    x - half,
    base,
    x + half,
    base,
    x + half * 0.8,
    base - top,
    x - half * 0.8,
    base - top,
  ];
  if (kind === 'ginkgo') return [farLeaf(tree)];
  if (kind === 'birch')
    return [trunk(0.9, h * 0.4), lobed(x, base - h * 0.62, w, h * 0.4, 5, 0.08)];
  if (kind === 'dogwood')
    return [
      trunk(1, h * 0.4),
      lobed(x, base - h * 0.34, w, h * 0.24, 6, 0.1),
      lobed(x + w * 0.05, base - h * 0.66, w * 0.62, h * 0.22, 5, 0.1),
    ];
  return [trunk(1.2, h * 0.4), lobed(x, base - h * 0.64, w, h * 0.38, 7, 0.09)];
}

/**
 * Pale rounded trees, a few on each end of the far shore (the mock-up has yellow-green and tan ones among the spruces):
 * each `{x, y, rx, ry, tone}`, `y` the centre.
 */
function tufts(seed) {
  const rng = makeRng(seed);
  const out = [];
  for (const [from, to, count] of [
    [404, 470, 7],
    [1350, 1424, 7],
  ]) {
    for (let i = 0; i < count; i++) {
      const rx = 7 + rng.next() * 7;
      const ry = rx * (0.6 + rng.next() * 0.3);
      out.push({
        x: Math.round((from + rng.next() * (to - from)) * 10) / 10,
        y: Math.round((FAR_SHORE - 1 - ry) * 10) / 10,
        rx: Math.round(rx * 10) / 10,
        ry: Math.round(ry * 10) / 10,
        tone: Math.floor(rng.next() * 3),
      });
    }
  }
  return out;
}

/**
 * All the land, from a seed. `pale`, `range`, `ridge` and `foothills` are `[x, y]` lines to close down to `FAR_SHORE` and anchored
 * on the middle; `forest` and `shore` (the dark edge of the far shore at the water) are anchored on the middle; `left`, `right`
 * (the front banks) and `leftBack`, `rightBack` (the mounds behind them) are banks anchored on their edges.
 */
export function landscape(seed = SEED) {
  return {
    pale: line(PALE_RANGE, { rough: 14, seed: seed + 3, average: 0, crag: 12, step: 10 }),
    range: line(FAR_RANGE, { rough: 16, seed, average: 0, crag: 18, step: 10 }),
    ridge: line(NEAR_RIDGE, { rough: 16, seed: seed + 11 }),
    foothills: line(FOOTHILLS, { rough: 8, seed: seed + 17 }),
    forest: forest(seed + 23),
    shore: shoreEdge(seed + 53),
    leafy: leafy(seed + 47),
    tufts: tufts(seed + 29),
    left: bank(LEFT_BANK, seed + 31),
    right: bank(RIGHT_BANK, seed + 37),
    leftBack: bank(LEFT_BACK, seed + 41),
    rightBack: bank(RIGHT_BACK, seed + 43),
  };
}
