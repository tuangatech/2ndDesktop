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
 * and 60, then a moving average of `2 * average + 1` points (0: none, so the peaks stay sharp). Returns `[x, y]` points every
 * `STEP` units.
 */
function line(controls, { rough, seed, average = 1, from = -REACH, to = DESIGN.width + REACH }) {
  const raw = [];
  for (let x = from; x <= to + 1e-9; x += STEP) {
    raw.push([
      x,
      through(controls, x) + rough * (noise(x, 170, seed) + 0.5 * noise(x, 60, seed + 1)),
    ]);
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

// The far pale range, behind the main one: it shows above it at the sides, a second row of peaks.
const PALE_RANGE = [
  [-1100, 420], [-500, 380], [-120, 330], [60, 300], [200, 330], [360, 392], [520, 440], [700, 545], [900, 565],
  [1100, 520], [1300, 420], [1500, 372], [1640, 352], [1760, 378], [1900, 400], [2100, 360], [2400, 340],
  [2800, 380], [3020, 400],
]; // prettier-ignore
// The far range: a long ridge with a broad, lower shoulder on the left, a saddle left of the middle, one tall sharp peak right of
// it and a small second summit further right (not the mirror of itself, after the owner's look at step 1g), steep in the middle
// and cut by crags.
const FAR_RANGE = [
  [-1100, 470], [-600, 440], [-250, 418], [-40, 402], [80, 396], [160, 404], [230, 388], [300, 380], [380, 398],
  [470, 440], [560, 462], [640, 468], [700, 486], [760, 520], [820, 532], [900, 520], [980, 470], [1060, 410],
  [1130, 362], [1190, 330], [1230, 308], [1262, 300], [1300, 322], [1340, 348], [1390, 340], [1450, 356],
  [1520, 376], [1580, 372], [1640, 388], [1720, 420], [1920, 438], [2300, 470], [2700, 440], [3020, 470],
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
 * The far forest: small spruces on the far shore, a few hundred of them, tallest in the middle and thinning out to nothing
 * at either end. Each is `{x, base, height, width, tone}` (a narrow triangle; `tone` is an index into the palette's list).
 */
function forest(seed) {
  const rng = makeRng(seed);
  const trees = [];
  const from = 400;
  const to = 1420;
  for (let x = from; x <= to; x += 4 + rng.next() * 5) {
    const t = (x - from) / (to - from);
    const envelope = Math.sin(Math.PI * t) ** 0.8; // 0 at the ends, 1 in the middle
    const height = (24 + rng.next() * 40) * envelope;
    if (height < 6) continue;
    trees.push({
      x: Math.round(x * 10) / 10,
      base: Math.round((FAR_SHORE - rng.next() * 4) * 10) / 10,
      height: Math.round(height * 10) / 10,
      width: Math.round(height * (0.28 + rng.next() * 0.1) * 10) / 10,
      tone: Math.floor(rng.next() * 3),
    });
  }
  return trees;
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
 * The pale leafy trees among the far spruces (the mock-up's yellow-green and tan maples and ginkgos, hazy and small): each
 * `{x, base, height, width, tone}`, spread over the far shore and smaller toward its ends.
 */
function leafy(seed) {
  const rng = makeRng(seed);
  const out = [];
  // groups of three or four, with open shore between them, so they are not spaced like fence posts
  for (const [centre, count] of [
    [470, 3],
    [650, 4],
    [850, 3],
    [1010, 4],
    [1210, 4],
    [1390, 3],
  ]) {
    for (let i = 0; i < count; i++) {
      const x = centre + (rng.next() - 0.5) * 130;
      const t = clamp((x - 400) / 1100, 0, 1);
      const height = (24 + rng.next() * 22) * (0.6 + 0.4 * Math.sin(Math.PI * t));
      out.push({
        x: Math.round(x * 10) / 10,
        base: Math.round((FAR_SHORE - rng.next() * 3) * 10) / 10,
        height: Math.round(height * 10) / 10,
        width: Math.round(height * (0.7 + rng.next() * 0.25) * 10) / 10,
        tone: Math.floor(rng.next() * 4),
        front: rng.next() < 0.5, // drawn over the spruces, or behind them
      });
    }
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
 * on the middle; `forest` is anchored on the middle; `left`, `right` (the front banks) and `leftBack`, `rightBack` (the mounds
 * behind them) are banks anchored on their edges.
 */
export function landscape(seed = SEED) {
  return {
    pale: line(PALE_RANGE, { rough: 20, seed: seed + 3, average: 0 }),
    range: line(FAR_RANGE, { rough: 24, seed, average: 0 }),
    ridge: line(NEAR_RIDGE, { rough: 16, seed: seed + 11 }),
    foothills: line(FOOTHILLS, { rough: 8, seed: seed + 17 }),
    forest: forest(seed + 23),
    leafy: leafy(seed + 47),
    tufts: tufts(seed + 29),
    left: bank(LEFT_BANK, seed + 31),
    right: bank(RIGHT_BANK, seed + 37),
    leftBack: bank(LEFT_BACK, seed + 41),
    rightBack: bank(RIGHT_BACK, seed + 43),
  };
}
