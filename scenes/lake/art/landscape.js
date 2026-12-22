// The land of the lake as plain data (DESIGN.md section 5): the far range, the near ridge, the far forest and the two banks.
// Pure: a seed in, lists of points out, the same on every machine; no Pixi, no clock. The view (`index.js`) turns the points
// into polygons and redraws them when the screen's width changes.
//
// Every line is a function of x in the design's coordinates, so a wider screen shows more of the same hills and a seed never
// changes what a narrower screen showed: the mountain range and the ridge are anchored on the middle (`centre`), the banks on
// their own edge (`left`, `right`), see `layout.place`. A line is made of control points (the shape the owner chose in the
// mock-ups), a smooth value noise of two wavelengths (so no two ridges look drawn by one hand) and a short moving average that
// rounds the peaks a little.
import { lerp, smooth, unit } from '../../../shared/math.js';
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
 * and 60, then a moving average of three points. Returns `[x, y]` points every `STEP` units.
 */
function line(controls, { rough, seed, from = -REACH, to = DESIGN.width + REACH }) {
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
    for (let k = Math.max(0, i - 1); k <= Math.min(raw.length - 1, i + 1); k++) {
      sum += raw[k][1];
      count++;
    }
    return [x, Math.round((sum / count) * 10) / 10];
  });
}

// The far range: a long ridge with a peak left of the middle, a saddle at the middle and two peaks to the right (mock-up).
const FAR_RANGE = [
  [-1100, 470], [-600, 430], [-200, 400], [0, 380], [140, 372], [300, 358], [420, 380], [560, 430], [680, 500],
  [800, 538], [920, 520], [1040, 470], [1160, 395], [1240, 350], [1300, 372], [1380, 374], [1460, 392],
  [1560, 404], [1700, 420], [1920, 432], [2300, 470], [2700, 440], [3020, 470],
]; // prettier-ignore
// The near ridge: a green hill on each side, low in the middle where the far forest stands.
const NEAR_RIDGE = [
  [-1100, 640], [-300, 620], [0, 590], [160, 545], [300, 525], [440, 560], [560, 610], [700, 660], [800, 690],
  [900, 680], [1000, 650], [1100, 600], [1220, 578], [1350, 585], [1470, 600], [1600, 625], [1800, 655],
  [2100, 640], [3020, 650],
]; // prettier-ignore
// The banks, from the screen's edge to where the bank meets the water (the water line is `WATERLINE`). A bank is written in
// its own edge's coordinates: the left bank from the left edge (-60 is a little off the screen), the right bank in the design's
// x (1920 is its edge, 1980 a little off the screen).
const LEFT_BANK = [
  [-60, 672], [120, 676], [260, 684], [420, 700], [560, 716], [660, 727], [710, WATERLINE],
]; // prettier-ignore
const RIGHT_BANK = [
  [1130, WATERLINE], [1190, 727], [1290, 716], [1420, 700], [1560, 688], [1700, 680], [1860, 676], [1980, 672],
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
    const y = through(controls, x) + edge * 5 * noise(x, 70, seed);
    top.push([x, Math.round(Math.min(y, WATERLINE) * 10) / 10]);
  }
  return { top, foot: BANK_FOOT };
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
    const height = (20 + rng.next() * 30) * envelope;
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
 * All the land, from a seed. `range` and `ridge` are `[x, y]` lines to close down to `FAR_SHORE` and anchored on the middle;
 * `forest` is anchored on the middle; `left` and `right` are banks anchored on their edges.
 */
export function landscape(seed = SEED) {
  return {
    range: line(FAR_RANGE, { rough: 30, seed }),
    ridge: line(NEAR_RIDGE, { rough: 16, seed: seed + 11 }),
    forest: forest(seed + 23),
    left: bank(LEFT_BANK, seed + 31),
    right: bank(RIGHT_BANK, seed + 37),
  };
}
