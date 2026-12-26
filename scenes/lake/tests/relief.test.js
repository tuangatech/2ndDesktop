import { describe, expect, it } from 'vitest';
import { faces, peaksOf, ridgeForest } from '../art/relief.js';
import { landscape } from '../art/landscape.js';
import { FAR_SHORE } from '../layout.js';

const land = landscape();
const BASE = FAR_SHORE + 10;
const xs = (poly) => poly.filter((_, i) => i % 2 === 0);
const ys = (poly) => poly.filter((_, i) => i % 2 === 1);

describe('the peaks of a line', () => {
  it('are the summits that stand out over their valleys', () => {
    const line = [
      [0, 500],
      [20, 400],
      [40, 500],
      [60, 490],
      [80, 495],
      [100, 300],
      [120, 520],
    ];
    expect(peaksOf(line, { window: 1, rise: 24 })).toEqual([1, 5]);
  });

  it('find the tall summit of the far range, right of the middle', () => {
    const peaks = peaksOf(land.range, { rise: 36 }).map((i) => land.range[i]);
    const tallest = peaks.reduce((a, b) => (b[1] < a[1] ? b : a));
    expect(tallest[0]).toBeGreaterThan(1150);
    expect(tallest[0]).toBeLessThan(1350);
  });
});

describe.each([
  ['far range', land.range, 36],
  ['pale range', land.pale, 30],
  ['near ridge', land.ridge, 14],
])('the faces of the %s', (name, line, rise) => {
  const form = faces(line, { base: BASE, seed: 67, rise, gullies: 0.7 });

  it('are the same from the same seed', () => {
    expect(faces(line, { base: BASE, seed: 67, rise, gullies: 0.7 })).toEqual(form);
  });

  it('have shadow on the side away from the sun and light on the sunny side', () => {
    expect(form.shadow.length).toBeGreaterThan(0);
    expect(form.lit.length).toBeGreaterThan(0);
    // a shadow starts at a summit and runs down the top line to the right; a lit band ends at a summit
    for (const poly of form.shadow) expect(poly[3]).toBeLessThan(poly[5] + 1e-9);
  });

  it('stay inside the range: below its top line and above its foot', () => {
    const top = (x) => {
      let y = line[0][1];
      for (let i = 1; i < line.length; i++) {
        if (x <= line[i][0]) {
          const [x0, y0] = line[i - 1];
          const [x1, y1] = line[i];
          y = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
          break;
        }
      }
      return y;
    };
    for (const poly of [...form.shadow, ...form.lit, ...form.gullies]) {
      for (const y of ys(poly)) expect(y).toBeLessThanOrEqual(BASE + 1e-9);
      for (const v of poly) expect(Number.isFinite(v)).toBe(true);
    }
    for (const poly of form.shadow) {
      const px = xs(poly);
      const py = ys(poly);
      px.forEach((x, i) => expect(py[i]).toBeGreaterThanOrEqual(top(x) - 0.5));
    }
  });
});

describe('the wood on the near ridge', () => {
  const trees = ridgeForest(land.ridge, { foot: FAR_SHORE - 20, seed: 73 });

  it('is a few thousand small spruces, the same from the same seed, back to front', () => {
    expect(trees.length).toBeGreaterThan(800);
    expect(trees.length).toBeLessThan(6000);
    expect(ridgeForest(land.ridge, { foot: FAR_SHORE - 20, seed: 73 })).toEqual(trees);
    for (let i = 1; i < trees.length; i++)
      expect(trees[i].base).toBeGreaterThanOrEqual(trees[i - 1].base);
  });

  it('stands on the ridge, small, in three tones', () => {
    for (const t of trees) {
      expect(t.height).toBeGreaterThan(4);
      expect(t.height).toBeLessThan(25);
      expect([0, 1, 2]).toContain(t.tone);
      // in the body above the foot, or on the top line itself (the skyline, which runs low at the far ends)
      expect(t.base).toBeLessThanOrEqual(Math.max(FAR_SHORE - 20, 700) + 1e-9);
    }
    expect(new Set(trees.map((t) => t.tone)).size).toBe(3);
  });
});
