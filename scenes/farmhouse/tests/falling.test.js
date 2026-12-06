import { describe, expect, it } from 'vitest';
import { KIND, MOTION, fallAt } from '../game/falling.js';

const SEED = 20261127;
const NOW = 1_795_000_000; // the clock in seconds, about what it really is
const FRAME = 1 / 15;
const KINDS = Object.entries(KIND);

describe('falling things (rain, snow, leaves, petals)', () => {
  it('move a little from one frame to the next at the real clock, never by a screen', () => {
    for (const [name, kind] of KINDS) {
      const top = name === 'rain' ? 1100 : 60; // units a frame: the fall plus a little sideways
      for (let i = 0; i < 40; i++) {
        let before = fallAt(SEED, i, kind, NOW, 0.4);
        for (let n = 1; n < 150; n++) {
          const now = fallAt(SEED, i, kind, NOW + n * FRAME, 0.4);
          const dy = now.y - before.y;
          // (now and then a thing wraps from the bottom to the top, or from one side to the other, where it is off the
          // screen: not counted)
          const dx = now.x - before.x;
          if (dy > -500 && Math.abs(dx) < 1200) {
            expect(Math.abs(dx), `${name} ${i} x`).toBeLessThan(top * FRAME + 6);
            expect(Math.abs(dy), `${name} ${i} y`).toBeLessThan(top * FRAME + 6);
          }
          before = now;
        }
      }
    }
  });

  it('move smoothly when the wind changes, as it does over half an hour of a change of weather', () => {
    for (const [, kind] of KINDS) {
      for (let i = 0; i < 40; i++) {
        const calm = fallAt(SEED, i, kind, NOW, 0.4);
        const more = fallAt(SEED, i, kind, NOW, 0.4001);
        expect(Math.abs(more.x - calm.x)).toBeLessThan(0.5);
      }
    }
  });

  it('lean with the wind, more the more it blows, and not at all in no wind', () => {
    const still = fallAt(SEED, 3, KIND.leaves, NOW, 0);
    const blown = fallAt(SEED, 3, KIND.leaves, NOW, 1);
    expect(still.slope).toBe(0);
    expect(blown.slope).toBeCloseTo(MOTION.leaves.lean);
    expect(fallAt(SEED, 3, KIND.rain, NOW, 1).slope).toBeGreaterThan(0);
  });

  it('is the same for the same moment (a function of the clock)', () => {
    expect(fallAt(SEED, 5, KIND.petals, NOW, 0.3)).toEqual(fallAt(SEED, 5, KIND.petals, NOW, 0.3));
  });

  it('keeps the leaves and the petals slow: nothing of them falls faster than 55 units a second', () => {
    expect(MOTION.leaves.speed[1]).toBeLessThanOrEqual(55);
    expect(MOTION.petals.speed[1]).toBeLessThanOrEqual(46);
    expect(MOTION.leaves.speed[0]).toBeGreaterThanOrEqual(20);
    expect(MOTION.petals.speed[0]).toBeGreaterThanOrEqual(20);
  });

  it('lets the autumn leaves fall a fifth faster than the petals, and the petals as they were', () => {
    expect(MOTION.petals.speed).toEqual([24, 44]);
    expect(MOTION.leaves.speed[0]).toBeCloseTo(MOTION.petals.speed[0] * 1.2);
    expect(MOTION.leaves.speed[1]).toBeCloseTo(MOTION.petals.speed[1] * 1.2);
    // On the screen: in a second a leaf falls between a fifth more than the slowest petal and a fifth more than the fastest.
    for (let i = 0; i < 40; i++) {
      const fell =
        fallAt(SEED, i, KIND.leaves, NOW + 1, 0).y - fallAt(SEED, i, KIND.leaves, NOW, 0).y;
      if (fell > 0) {
        expect(fell).toBeGreaterThanOrEqual(28.8 - 1e-6);
        expect(fell).toBeLessThanOrEqual(52.8 + 1e-6);
      }
    }
  });
});
