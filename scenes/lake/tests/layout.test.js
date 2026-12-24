import { describe, expect, it } from 'vitest';
import {
  DESIGN,
  BANK_SPAN,
  MIN_BANK_SCALE,
  MIN_WIDTH,
  bankPlace,
  bankScale,
  fit,
  place,
} from '../layout.js';
import { landscape } from '../art/landscape.js';

const SHAPES = [
  [1920, 1080], // 16:9
  [2560, 1440],
  [3840, 2160], // 4K
  [1440, 1080], // 4:3
  [1280, 1024], // 5:4
  [2560, 1080], // 21:9
  [3440, 1440],
  [5120, 1440], // 32:9
  [800, 1200], // portrait
  [1, 1],
];

describe('the lake layout', () => {
  it('scales from the height and shows 1920, 1440 and 2520 units on 16:9, 4:3 and 21:9', () => {
    expect(fit(1920, 1080)).toEqual({ scale: 1, x: 0, y: 0, width: 1920, top: 0 });
    expect(fit(3840, 2160).scale).toBe(2);
    expect(fit(1440, 1080).width).toBe(1440);
    expect(fit(2560, 1080).width).toBeCloseTo(2560, 6);
  });

  it('never crops the design from top to bottom down to 4:3, and never shows less than 1440 units', () => {
    for (const [w, h] of SHAPES) {
      const f = fit(w, h);
      expect(f.scale).toBeGreaterThan(0);
      expect(f.width).toBeGreaterThanOrEqual(MIN_WIDTH - 1e-6);
      // the screen shows the whole design: its bottom is the screen's bottom, its top is not below the screen's top
      expect(f.y + DESIGN.height * f.scale).toBeCloseTo(Math.max(1, h), 6);
      expect(f.y).toBeGreaterThanOrEqual(-1e-9);
      expect(f.top).toBeGreaterThanOrEqual(-1e-9);
      // the screen's width in units is its width in pixels over the scale
      expect(f.width * f.scale).toBeCloseTo(Math.max(1, w), 6);
    }
  });

  it('shows sky above the picture only on a screen narrower than 4:3', () => {
    expect(fit(1440, 1080).top).toBe(0);
    expect(fit(1920, 1080).top).toBe(0);
    expect(fit(800, 1200).top).toBeGreaterThan(0);
  });

  it('holds the left things at the left edge and the right things at the right edge', () => {
    for (const [w, h] of SHAPES) {
      const { width } = fit(w, h);
      expect(place('left', 100, width)).toBe(100);
      // a right thing keeps its distance from the right edge: 1920 - x in the design
      expect(width - place('right', 1820, width)).toBeCloseTo(100, 6);
      // a centre thing keeps its distance from the middle
      expect(place('centre', 960, width)).toBeCloseTo(width / 2, 6);
    }
    expect(place('right', 1820, 1920)).toBe(1820);
    expect(place('right', 1820, 1440)).toBe(1340);
    expect(() => place('top', 0, 1920)).toThrow(/anchor/);
  });

  it('keeps over a third of the screen as water between the banks down to 4:3 and does not shrink a wide screen', () => {
    expect(bankScale(1920)).toBe(1);
    expect(bankScale(2520)).toBe(1);
    expect(bankScale(1440)).toBeGreaterThanOrEqual(MIN_BANK_SCALE);
    expect(bankScale(100)).toBe(MIN_BANK_SCALE);
    const land = landscape();
    const tip = (bank) => bank.top.at(-1)[0];
    for (const [w, h] of [
      [1920, 1080],
      [1620, 1080],
      [1440, 1080],
      [2560, 1080],
      [3840, 1080],
    ]) {
      const { width } = fit(w, h);
      // the inner tips of the left bank (its last point is at 700) and of the right bank (its first at 1160)
      const left = bankPlace('left', 700, width);
      const right = bankPlace('right', land.right.top[0][0], width);
      const gap = (right - left) / width;
      expect(gap).toBeGreaterThan(0.3);
      expect(right).toBeGreaterThan(left);
    }
    expect(tip(land.left)).toBeGreaterThan(0);
    // at 16:9 the banks are drawn BANK_SPAN of their length, held to their edges
    expect(bankPlace('left', 300, 1920)).toBeCloseTo(300 * BANK_SPAN, 6);
    expect(bankPlace('right', 1700, 1920)).toBeCloseTo(1920 - 220 * BANK_SPAN, 6);
    expect(() => bankPlace('centre', 0, 1920)).toThrow(/side/);
  });
});
