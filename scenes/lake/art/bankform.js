// The form of the front banks (the owner, 2026-12-26: "Work on item D: banks", after the design review: the banks were flat
// slabs of one green with a straight cut at the water). A bank is a top line and a foot (`landscape.js`); this module works out,
// from those alone, the flat shapes laid over its body: bands of shade that deepen toward the water, patches of lighter and
// darker grass that follow the slope, a strip of wet mud at the foot with a ragged edge that reaches into the water, and a few
// stones in it. Pure: a bank in, lists of points out, the same on every machine; the view (`index.js`) fills them and the
// light's tint grades them with the rest of the bank.
import { clamp, lerp, unit } from '../../../shared/math.js';
import { makeRng } from '../../../shared/rng.js';
import { BANK_LIP, bankTopAt } from './landscape.js';

const round = (v) => Math.round(v * 10) / 10;
/** A smooth value noise in [0, 1] along x. */
const noise = (x, wavelength, seed) => {
  const p = x / wavelength;
  const i = Math.floor(p);
  const f = p - i;
  return lerp(unit(seed, i), unit(seed, i + 1), f * f * (3 - 2 * f));
};

/** How far the wet strip reaches below the foot, at most: the bank's edge against the water is ragged, not a ruled line. */
export const WET_REACH = 3.5;
/** The shade bands: how far down the body each starts (0 the lip, 1 the foot). Stacked, the shade is deepest at the water. */
export const BAND_STARTS = [0.32, 0.56, 0.78];

/**
 * The shapes over a bank's body.
 * @param {{top: number[][], foot: number}} bank  from `landscape()`: the top edge `[x, y]` (y down) and the foot's y
 * @param {number} seed
 * @returns {{bands: number[][], wet: number[], patches: object[], stones: object[]}} `bands` (polygons, flat points, one for each
 *   of `BAND_STARTS`), `wet` (a polygon), `patches` (`{x, y, rx, ry, light}`) and `stones` (`{x, y, rx, ry}`), all in the bank's own x
 */
export function bankForm(bank, seed) {
  const rng = makeRng(seed);
  const { foot } = bank;
  const first = bank.top[0][0];
  const last = bank.top.at(-1)[0];
  const body = (x) => Math.min(bankTopAt(bank, x) + BANK_LIP, foot); // the top of the bank's body, under its lip
  const xs = [];
  for (let x = first; x <= last + 1e-9; x += 10) xs.push(x);

  // the shade: each band starts a fraction of the way down the body, along a gently wandering line, and runs to the foot
  const bands = BAND_STARTS.map((f, b) => {
    const edge = xs.map((x) => {
      const avail = foot - body(x);
      return [x, round(body(x) + avail * (f + 0.12 * (noise(x, 70, seed + b) - 0.5)))];
    });
    return [...edge.flatMap(([x, y]) => [x, y]), last, foot, first, foot];
  });

  // the wet strip: from a ragged line a few units above the foot to a ragged line a few units below it; it thins to nothing where
  // the bank does (the tip at the water)
  const top = [];
  const bottom = [];
  for (const x of xs) {
    const avail = foot - body(x);
    const grow = clamp(avail / 14, 0, 1);
    top.push([
      x,
      round(foot - grow * (3.5 + 4.5 * noise(x, 40, seed + 5) + 2 * noise(x, 13, seed + 6))),
    ]);
    bottom.push([x, round(foot + grow * (0.4 + WET_REACH * noise(x, 17, seed + 7)))]);
  }
  const wet = [...top, ...bottom.reverse()].flatMap(([x, y]) => [x, y]);

  // patches of grass, lighter and darker, flat ellipses lying along the slope
  const patches = [];
  const count = Math.round((last - first) / 38);
  for (let i = 0; i < count; i++) {
    const x = first + 24 + rng.next() * (last - first - 48);
    const avail = foot - body(x);
    if (avail < 22) continue;
    patches.push({
      x: round(x),
      y: round(body(x) + 5 + rng.next() * (avail - 18)),
      rx: round(12 + rng.next() * 26),
      ry: round(2.4 + rng.next() * 3.6),
      light: rng.next() < 0.55,
    });
  }
  patches.sort((a, b) => a.y - b.y);

  // stones in the mud, in small groups
  const stones = [];
  const groups = Math.round((last - first) / 95);
  for (let g = 0; g < groups; g++) {
    const centre = first + 40 + rng.next() * (last - first - 80);
    const n = 2 + Math.floor(rng.next() * 3);
    for (let i = 0; i < n; i++) {
      const x = centre + (rng.next() - 0.5) * 26;
      if (foot - body(x) < 12) continue;
      const rx = 2 + rng.next() * 3.4;
      stones.push({
        x: round(x),
        y: round(foot - 1.2 - rng.next() * 3.2),
        rx: round(rx),
        ry: round(rx * (0.5 + rng.next() * 0.2)),
      });
    }
  }
  return { bands, wet, patches, stones };
}
