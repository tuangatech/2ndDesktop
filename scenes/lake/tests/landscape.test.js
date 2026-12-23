import { describe, expect, it } from 'vitest';
import { BANK_LIP, SEED, bankTopAt, farSpruce, landscape } from '../art/landscape.js';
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

  it('shows the pale range above the main one at the sides but not over the saddle', () => {
    const at = (line, x) =>
      line.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best))[1];
    for (const x of [100, 1700]) expect(at(land.pale, x)).toBeLessThan(at(land.range, x));
    for (const x of [800, 900]) expect(at(land.pale, x)).toBeGreaterThanOrEqual(at(land.range, x));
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

  it('has a few hundred small spruces on the far shore, tallest in the middle', () => {
    expect(land.forest.length).toBeGreaterThan(100);
    expect(land.forest.length).toBeLessThan(400);
    for (const tree of land.forest) {
      expect(tree.x).toBeGreaterThanOrEqual(400);
      expect(tree.x).toBeLessThanOrEqual(1420);
      expect(tree.base).toBeLessThanOrEqual(FAR_SHORE);
      expect(tree.base).toBeGreaterThan(FAR_SHORE - 5);
      expect(tree.height).toBeGreaterThanOrEqual(6);
      expect(tree.height).toBeLessThanOrEqual(50);
      expect(tree.width).toBeGreaterThan(0);
      expect(tree.width).toBeLessThan(tree.height);
      expect(SUMMER_NOON.farForest[tree.tone]).toBeTypeOf('string');
    }
    const tallest = land.forest.reduce((a, b) => (b.height > a.height ? b : a));
    expect(tallest.x).toBeGreaterThan(700);
    expect(tallest.x).toBeLessThan(1100);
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

  it('gives the y of a bank at x: on its points, between them, and the end values beyond', () => {
    const bank = land.left;
    for (const [x, y] of bank.top.slice(3, 9)) expect(bankTopAt(bank, x)).toBeCloseTo(y, 6);
    const [[x0, y0], [x1, y1]] = bank.top.slice(10, 12);
    expect(bankTopAt(bank, (x0 + x1) / 2)).toBeCloseTo((y0 + y1) / 2, 6);
    expect(bankTopAt(bank, -1e6)).toBe(bank.top[0][1]);
    expect(bankTopAt(bank, 1e6)).toBe(bank.top.at(-1)[1]);
  });
});
