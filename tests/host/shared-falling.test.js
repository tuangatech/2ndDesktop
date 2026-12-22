import { describe, expect, it } from 'vitest';
import { KIND, MOTION, fallAt } from '../../shared/falling.js';

const FARM = { width: 2100, height: 900 };
const LAKE = { width: 1920, height: 1080 };
const NOW = 1_800_000_123;

describe('shared/falling.js: rain, snow, leaves and petals as a function of the clock', () => {
  it('every thing of every kind stays inside the design space and its margin, at any time', () => {
    for (const design of [FARM, LAKE]) {
      for (const kind of Object.values(KIND)) {
        for (let i = 0; i < 40; i++) {
          for (const t of [0, 1.5, NOW, NOW + 77.7]) {
            const p = fallAt(design, 9, i, kind, t, 0.6);
            expect(p.y).toBeGreaterThanOrEqual(-40);
            expect(p.y).toBeLessThan(design.height + 40);
            expect(p.x).toBeGreaterThanOrEqual(-150);
            expect(p.x).toBeLessThan(design.width + 150);
          }
        }
      }
    }
  });

  it('the same design, seed, thing and time give the same place, and the design size changes it', () => {
    const a = fallAt(FARM, 5, 3, KIND.snow, NOW, 0.3);
    expect(fallAt(FARM, 5, 3, KIND.snow, NOW, 0.3)).toEqual(a);
    expect(fallAt(LAKE, 5, 3, KIND.snow, NOW, 0.3)).not.toEqual(a);
  });

  it('a thing falls through the height of its own design and comes back round to the top', () => {
    const p = fallAt(LAKE, 1, 2, KIND.rain, NOW, 0);
    const speed = MOTION.rain.speed[0] + p.u3 * (MOTION.rain.speed[1] - MOTION.rain.speed[0]);
    const lap = (LAKE.height + 80) / speed;
    expect(fallAt(LAKE, 1, 2, KIND.rain, NOW + lap, 0).y).toBeCloseTo(p.y, 3);
    expect(fallAt(LAKE, 1, 2, KIND.rain, NOW + 0.5, 0).y).not.toBeCloseTo(p.y, 1);
  });
});
