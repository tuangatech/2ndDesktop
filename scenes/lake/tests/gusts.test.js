// How the leaves and petals fall (game/gusts.js): quiet, a single one now and then, a gust about every three minutes.
import { describe, expect, it } from 'vitest';
import { fallSeconds } from '../../../shared/falling.js';
import { GUST, gustSize, inTheAir } from '../game/gusts.js';
import { CROWN, KIND, POOL, SEED, treeFallAt, treeLeavesAt } from '../game/life.js';

const START = 180 * 10_000_000; // a clock of about 1.8 billion seconds, at the start of a window
const KINDS = [
  [KIND.leaves, 36, POOL.leaves],
  [KIND.petals, 50, POOL.petals],
];
const UNDER = { width: CROWN.reach, height: CROWN.span };

/** How many are in the air at every half second of `windows` windows. */
const seconds = (kind, count, wind, windows = 20) =>
  Array.from(
    { length: windows * GUST.window * 2 },
    (_, k) => treeLeavesAt(kind, count, START + k / 2, wind).length,
  );

const share = (list, test) => list.filter(test).length / list.length;

describe('how the leaves and petals fall', () => {
  it('none when the season asks for none', () => {
    for (const [kind] of KINDS) expect(seconds(kind, 0, 1, 2).every((n) => n === 0)).toBe(true);
  });

  it('are quiet most of the time, with a single one now and then', () => {
    for (const [kind, full] of KINDS) {
      const air = seconds(kind, full, 0.2);
      expect(share(air, (n) => n <= 1)).toBeGreaterThan(0.7);
      expect(share(air, (n) => n === 1)).toBeGreaterThan(0.4);
    }
  });

  it('come in a gust in every window, never more in the air than the pool holds', () => {
    for (const [kind, full, most] of KINDS) {
      for (const wind of [0, 0.5, 1]) {
        const air = seconds(kind, full, wind);
        expect(Math.max(...air)).toBeLessThanOrEqual(most);
        for (let w = 0; w < 20; w++) {
          const window = air.slice(w * GUST.window * 2, (w + 1) * GUST.window * 2);
          expect(Math.max(...window)).toBeGreaterThan(5);
        }
      }
    }
  });

  it('bring a second gust when the wind is up, and a fuller one', () => {
    const busy = (wind) => share(seconds(KIND.leaves, 36, wind), (n) => n > 2);
    expect(busy(1)).toBeGreaterThan(busy(0.2) * 1.6);
    expect(busy(0.3)).toBeCloseTo(busy(0), 1);
    expect(gustSize(KIND.leaves, 36, 1)).toBeGreaterThan(gustSize(KIND.leaves, 36, 0));
    expect(gustSize(KIND.leaves, 11, 0.3)).toBeLessThan(gustSize(KIND.leaves, 36, 0.3));
  });

  it('let go at the crown and fall once: none appears lower down', () => {
    for (const [kind, full] of KINDS) {
      let before = new Set(treeLeavesAt(kind, full, START, 0.8).map((leaf) => leaf.id));
      const gone = new Set();
      for (let t = START + 0.1; t < START + 2 * GUST.window; t += 0.1) {
        const now = new Set();
        for (const { id, age } of treeLeavesAt(kind, full, t, 0.8)) {
          now.add(id);
          expect(gone.has(id)).toBe(false);
          expect(age).toBeLessThan(fallSeconds(UNDER, SEED, id, kind));
          if (!before.has(id)) {
            expect(age).toBeLessThan(0.11);
            expect(treeFallAt(kind, id, age, 0.8, 1920).y).toBeLessThan(CROWN.top);
          }
        }
        for (const id of before) if (!now.has(id)) gone.add(id);
        before = now;
      }
    }
  });

  it('the same clock gives the same leaves', () => {
    const at = () => inTheAir(UNDER, 7, KIND.leaves, 36, START + 40, 0.5);
    expect(at()).toEqual(at());
  });
});
