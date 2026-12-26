import { describe, expect, it } from 'vitest';
import { BANK_LIP, SEED, bankTopAt, farSpruce, farTree, landscape } from '../art/landscape.js';
import { SUMMER_NOON } from '../art/palette.js';
import { DESIGN, FAR_SHORE, WATERLINE, fit, place } from '../layout.js';

const SHAPES = [
  [1920, 1080],
  [3840, 2160],
  [1440, 1080],
  [1280, 1024],
  [2560, 1080],
  [5120, 1440], // 32:9
  [800, 1200],
  [1, 1],
];
const everyNumber = (value) =>
  Array.isArray(value)
    ? value.every(everyNumber)
    : typeof value === 'object' && value !== null
      ? Object.values(value).every(everyNumber)
      : typeof value !== 'number' || Number.isFinite(value);

describe('the lake landscape', () => {
  const land = landscape();

  it('is the same for the same seed and different for another', () => {
    expect(landscape(SEED)).toEqual(land);
    expect(landscape(SEED + 1).range).not.toEqual(land.range);
    expect(landscape(SEED + 1).forest).not.toEqual(land.forest);
  });

  it('is made of finite numbers, sorted by x', () => {
    expect(everyNumber(land)).toBe(true);
    for (const line of [
      land.pale,
      land.range,
      land.ridge,
      land.foothills,
      ...[land.left, land.right, land.leftBack, land.rightBack].map((b) => b.top),
    ]) {
      for (let i = 1; i < line.length; i++) expect(line[i][0]).toBeGreaterThan(line[i - 1][0]);
    }
  });

  it('reaches past both edges of the widest screen (32:9) for the middle lines', () => {
    const widest = fit(5120, 1440).width; // 3840 units
    const reach = (widest - DESIGN.width) / 2;
    for (const line of [land.pale, land.range, land.ridge, land.foothills]) {
      expect(line[0][0]).toBeLessThanOrEqual(-reach);
      expect(line.at(-1)[0]).toBeGreaterThanOrEqual(DESIGN.width + reach);
    }
  });

  it('keeps the far range above the near ridge at the sides, and both above the far shore', () => {
    const at = (line, x) =>
      line.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best))[1];
    for (const x of [300, 1240, 1700]) expect(at(land.range, x)).toBeLessThan(at(land.ridge, x));
    for (const [, y] of [...land.pale, ...land.range, ...land.ridge]) {
      expect(y).toBeGreaterThan(250);
      expect(y).toBeLessThan(FAR_SHORE);
    }
  });

  it('shows the pale range above the main one at the sides and through the saddle, lower than the main peak', () => {
    const at = (line, x) =>
      line.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best))[1];
    for (const x of [100, 1700]) expect(at(land.pale, x)).toBeLessThan(at(land.range, x));
    expect(at(land.pale, 800)).toBeLessThan(at(land.range, 800));
    const top = (line) => Math.min(...line.filter(([x]) => x >= 0 && x <= 1920).map((p) => p[1]));
    expect(top(land.pale)).toBeGreaterThan(top(land.range));
  });

  it('puts the foothills between the ridge and the far shore, and a back mound behind each bank', () => {
    const at = (line, x) =>
      line.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best))[1];
    for (const x of [200, 1500]) expect(at(land.foothills, x)).toBeGreaterThan(at(land.ridge, x));
    for (const x of [0, 300]) expect(at(land.leftBack.top, x)).toBeLessThan(at(land.left.top, x));
    for (const x of [1500, 1900]) {
      expect(at(land.rightBack.top, x)).toBeLessThan(at(land.right.top, x));
    }
  });

  it('has the peaks of the mock-up: one left of the middle, two right, a saddle between', () => {
    const near = (x) =>
      land.range.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best))[1];
    expect(near(300)).toBeLessThan(near(800) - 100);
    expect(near(1240)).toBeLessThan(near(800) - 100);
    expect(near(1240)).toBeLessThan(near(1920));
  });

  it('holds the banks at the screen edges and has them meet the water at the water line', () => {
    for (const [w, h] of SHAPES) {
      const { width } = fit(w, h);
      const left = place('left', land.left.top[0][0], width);
      const right = place('right', land.right.top.at(-1)[0], width);
      expect(left).toBeLessThanOrEqual(0); // the left bank starts off the screen
      expect(right).toBeGreaterThanOrEqual(width); // the right bank ends off the screen
    }
    // where a bank ends it is on the water line, so it tapers away instead of ending in a wall
    for (const bank of [land.left, land.leftBack]) expect(bank.top.at(-1)[1]).toBe(WATERLINE);
    for (const bank of [land.right, land.rightBack]) expect(bank.top[0][1]).toBe(WATERLINE);
    for (const bank of [land.left, land.right, land.leftBack, land.rightBack]) {
      for (const [, y] of bank.top) {
        expect(y).toBeGreaterThan(610);
        expect(y).toBeLessThanOrEqual(WATERLINE);
      }
      expect(bank.foot).toBeGreaterThanOrEqual(WATERLINE);
      expect(BANK_LIP).toBeGreaterThan(0);
    }
  });

  it('has a few hundred small spruces in three rows going back on the far meadow, in clumps, with open meadow before the water', () => {
    expect(land.forest.length).toBeGreaterThan(200);
    expect(land.forest.length).toBeLessThan(700);
    expect(new Set(land.forest.map((t) => t.row))).toEqual(new Set([0, 1, 2]));
    for (const tree of land.forest) {
      expect(tree.x).toBeGreaterThanOrEqual(340);
      expect(tree.x).toBeLessThanOrEqual(1480);
      // the feet stand 20 to 55 units back from the water
      expect(tree.base).toBeLessThanOrEqual(FAR_SHORE - 20);
      expect(tree.base).toBeGreaterThan(FAR_SHORE - 55);
      expect(tree.height).toBeGreaterThanOrEqual(6);
      expect(tree.height).toBeLessThanOrEqual(80);
      expect(tree.width).toBeGreaterThan(0);
      expect(tree.width).toBeLessThan(tree.height);
      expect(SUMMER_NOON.farForest[tree.tone]).toBeTypeOf('string');
    }
    const rowOf = (row) => land.forest.filter((t) => t.row === row);
    const mean = (trees, key) => trees.reduce((a, t) => a + t[key], 0) / trees.length;
    // each row further back stands higher up and is smaller
    expect(mean(rowOf(0), 'base')).toBeLessThan(mean(rowOf(1), 'base') - 5);
    expect(mean(rowOf(1), 'base')).toBeLessThan(mean(rowOf(2), 'base') - 5);
    expect(mean(rowOf(0), 'height')).toBeLessThan(mean(rowOf(2), 'height'));
    // the heights come in clumps, not a hedge rising to the middle: in the front row, stretches of 100 units in the middle
    // differ a lot in their mean height
    const stretch = (x) =>
      mean(
        rowOf(2).filter((t) => t.x >= x && t.x < x + 100),
        'height',
      );
    const means = [500, 600, 700, 800, 900, 1000, 1100, 1200].map(stretch);
    expect(Math.max(...means) / Math.min(...means)).toBeGreaterThan(1.5);
  });

  it('has a dark edge along the far shore at the water, a few ragged units high', () => {
    expect(land.shore.length).toBeGreaterThan(100);
    expect(land.shore[0][0]).toBeLessThanOrEqual(340);
    expect(land.shore.at(-1)[0]).toBeGreaterThanOrEqual(1480);
    const heights = land.shore.map(([, y]) => FAR_SHORE - y);
    for (const h of heights) {
      expect(h).toBeGreaterThan(2);
      expect(h).toBeLessThan(8);
    }
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(1.5);
  });

  it('uses only colours from the palette, as `#rrggbb` text', () => {
    const colours = [...Object.values(SUMMER_NOON).flat()];
    for (const c of colours) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('has far spruces with tiers (a small one a triangle) and a few pale trees at the ends of the far shore', () => {
    for (const tree of land.forest) {
      const points = farSpruce(tree);
      expect(points.length).toBe(tree.height < 16 ? 6 : 22);
      expect(points.every(Number.isFinite)).toBe(true);
      const ys = points.filter((_, i) => i % 2 === 1);
      expect(Math.min(...ys)).toBeCloseTo(tree.base - tree.height, 6); // the apex
      expect(Math.max(...ys)).toBeCloseTo(tree.base, 6); // the foot
    }
    expect(land.forest.some((t) => t.height >= 16)).toBe(true);
    expect(land.tufts).toHaveLength(14);
    for (const t of land.tufts) {
      expect(t.y + t.ry).toBeLessThanOrEqual(FAR_SHORE);
      expect(t.x < 500 || t.x > 1300).toBe(true);
      expect(SUMMER_NOON.farTufts[t.tone]).toBeTypeOf('string');
    }
  });

  it('has groups of maple, ginkgo, birch and dogwood among the far spruces, on the far meadow, not evenly spaced', () => {
    expect(land.leafy.length).toBeGreaterThanOrEqual(15);
    expect(land.leafy.length).toBeLessThanOrEqual(32);
    expect(new Set(land.leafy.map((t) => t.kind))).toEqual(
      new Set(['maple', 'ginkgo', 'birch', 'dogwood']),
    );
    for (const tree of land.leafy) {
      expect(tree.x).toBeGreaterThan(300);
      expect(tree.x).toBeLessThan(1600);
      expect(tree.height).toBeGreaterThan(10);
      expect(tree.height).toBeLessThan(60);
      expect(tree.base).toBeLessThanOrEqual(FAR_SHORE - 20);
      expect(tree.base).toBeGreaterThan(FAR_SHORE - 40);
      expect(SUMMER_NOON.farLeafy[tree.tone]).toBeTypeOf('string');
      const polygons = farTree(tree);
      expect(polygons.length).toBeGreaterThan(0);
      for (const points of polygons) {
        expect(points.every(Number.isFinite)).toBe(true);
        const ys = points.filter((_, i) => i % 2 === 1);
        expect(Math.min(...ys)).toBeGreaterThanOrEqual(tree.base - tree.height * 1.15);
        expect(Math.max(...ys)).toBeLessThanOrEqual(tree.base + 1e-6);
      }
      expect(farTree(tree)).toEqual(polygons); // the same tree, the same shape
    }
    const xs = land.leafy.map((t) => t.x).sort((a, b) => a - b);
    const gaps = xs.slice(1).map((x, i) => x - xs[i]);
    const median = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
    expect(Math.max(...gaps)).toBeGreaterThan(1.6 * median); // groups and open meadow
  });

  it('has banks with body: still thick toward the tip, then a blunt end, with small hummocks on the top', () => {
    for (const [bank, from, to] of [
      [land.left, 500, 640],
      [land.right, 1240, 1400],
    ]) {
      for (const [x, y] of bank.top)
        if (x >= from && x <= to) expect(WATERLINE - y).toBeGreaterThan(20);
      const ys = bank.top.map(([, y]) => y);
      const steps = ys.slice(1).map((y, i) => Math.abs(y - ys[i]));
      expect(Math.max(...steps)).toBeGreaterThan(1.5); // not a straight slope
    }
  });

  it('gives the y of a bank at x: on its points, between them, and the end values beyond', () => {
    const bank = land.left;
    for (const [x, y] of bank.top.slice(3, 9)) expect(bankTopAt(bank, x)).toBeCloseTo(y, 6);
    const [[x0, y0], [x1, y1]] = bank.top.slice(10, 12);
    expect(bankTopAt(bank, (x0 + x1) / 2)).toBeCloseTo((y0 + y1) / 2, 6);
    expect(bankTopAt(bank, -1e6)).toBe(bank.top[0][1]);
    expect(bankTopAt(bank, 1e6)).toBe(bank.top.at(-1)[1]);
  });
});
