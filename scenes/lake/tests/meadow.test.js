// The far shore's meadow (art/meadow.js): shapes from a seed, inside the band between the forest and the water.
import { describe, expect, it } from 'vitest';
import { FROM, FOOT, SWELLS, TO, TOP, meadowOf, swellAt } from '../art/meadow.js';
import { FAR_SHORE } from '../layout.js';

describe('the far shore meadow', () => {
  it('is the same for the same seed and differs for another', () => {
    expect(meadowOf(7)).toEqual(meadowOf(7));
    expect(meadowOf(7).blades[0]).not.toEqual(meadowOf(8).blades[0]);
  });

  it('keeps every swell inside the band, from the trees to the water', () => {
    for (const swell of SWELLS) {
      for (let x = FROM; x <= TO; x += 7) {
        const y = swellAt(swell, x);
        expect(y).toBeGreaterThan(FAR_SHORE - TOP);
        expect(y).toBeLessThan(FAR_SHORE - FOOT);
      }
    }
  });

  it('lets the swells differ along the shore, so the band is not flat', () => {
    for (const swell of SWELLS) {
      const ys = Array.from({ length: 200 }, (_, i) => swellAt(swell, FROM + i * 12));
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(5);
    }
  });

  it('stands blades, patches and gravel along the whole shore and inside the band', () => {
    const m = meadowOf(1);
    expect(m.blades.length).toBeGreaterThanOrEqual(420);
    for (const b of m.blades) {
      expect(b.x).toBeGreaterThan(FROM - 10);
      expect(b.x).toBeLessThan(TO + 10);
      expect(b.y).toBeGreaterThan(FAR_SHORE - TOP);
      expect(b.y).toBeLessThan(FAR_SHORE);
      expect(b.h).toBeGreaterThan(0);
    }
    for (const p of m.patches) {
      expect(p.y).toBeGreaterThan(FAR_SHORE - TOP);
      expect(p.y).toBeLessThan(FAR_SHORE - FOOT);
    }
    expect(m.gravel.length).toBeGreaterThan(5);
    expect(m.fringe.length).toBeGreaterThan(50);
  });

  it('puts more blades, and taller ones, toward the water', () => {
    const m = meadowOf(1);
    const near = m.blades.filter((b) => b.y > FAR_SHORE - 14);
    const far = m.blades.filter((b) => b.y <= FAR_SHORE - 14);
    expect(near.length).toBeGreaterThan(far.length);
    const mean = (list) => list.reduce((s, b) => s + b.h, 0) / list.length;
    expect(mean(near)).toBeGreaterThan(mean(far));
  });
});
