import { describe, expect, it } from 'vitest';
import {
  AMPLITUDE,
  MARGIN,
  MAX_AMPLITUDE,
  ROW,
  rowCount,
  rowShift,
  streaksOf,
} from '../game/water.js';

describe('the water rows', () => {
  it('count the rows that cover a height', () => {
    expect(rowCount(350)).toBe(175);
    expect(rowCount(352)).toBe(176);
    expect(rowCount(353)).toBe(177);
    expect(rowCount(10, 4)).toBe(3);
    expect(rowCount(0)).toBe(0);
  });

  it('do not slide at amplitude 0', () => {
    for (let row = 0; row < 176; row++) expect(Math.abs(rowShift(row, 176, 12.3, 0))).toBe(0);
  });

  it('slide by no more than the amplitude, and the margin covers it', () => {
    let top = 0;
    for (let row = 0; row < 176; row++) {
      for (let t = 0; t < 30; t += 0.07) top = Math.max(top, Math.abs(rowShift(row, 176, t)));
    }
    expect(top).toBeLessThanOrEqual(AMPLITUDE);
    expect(top).toBeGreaterThan(AMPLITUDE * 0.95); // and does reach it
    expect(MARGIN).toBeGreaterThanOrEqual(MAX_AMPLITUDE);
    expect(ROW).toBeGreaterThan(0);
  });

  it('slide more toward the viewer than at the water line', () => {
    const peak = (row) => {
      let best = 0;
      for (let t = 0; t < 30; t += 0.05) best = Math.max(best, Math.abs(rowShift(row, 176, t)));
      return best;
    };
    expect(peak(0)).toBeLessThanOrEqual(AMPLITUDE * 0.4 + 1e-9);
    expect(peak(175)).toBeGreaterThan(peak(0) * 2);
    expect(peak(60)).toBeGreaterThan(peak(20));
  });

  it('are a function of the time alone, and move with it', () => {
    expect(rowShift(10, 176, 5)).toBe(rowShift(10, 176, 5));
    expect(rowShift(10, 176, 5)).not.toBe(rowShift(10, 176, 5.5));
    expect(rowShift(10, 176, 5)).not.toBe(rowShift(11, 176, 5)); // neighbours differ: a ripple, not a slab
    expect(Number.isFinite(rowShift(0, 1, 1.7e9))).toBe(true); // an epoch time in seconds
    expect(Math.abs(rowShift(0, 0, 0))).toBe(0);
  });

  it('change little from one row to the next: a smooth ripple, not steps (the owner, 2026-12-27)', () => {
    let step = 0;
    for (let row = 0; row < 175; row++) {
      for (let t = 0; t < 30; t += 0.1) {
        step = Math.max(step, Math.abs(rowShift(row + 1, 176, t) - rowShift(row, 176, t)));
      }
    }
    expect(step).toBeLessThan(0.7);
  });
});

describe('the wind streaks', () => {
  const lines = streaksOf(20261225, 700, 1080);

  it('lie on the water, the same from the same seed', () => {
    expect(lines).toHaveLength(14);
    expect(streaksOf(20261225, 700, 1080)).toEqual(lines);
    for (const s of lines) {
      expect(s.y).toBeGreaterThan(700);
      expect(s.y).toBeLessThan(1080);
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(1);
      expect(s.alpha).toBeGreaterThan(0);
      expect(s.alpha).toBeLessThan(0.15); // faint
    }
  });

  it('are thin and short far away and thicker and longer near the viewer', () => {
    const sorted = [...lines].sort((a, b) => a.y - b.y);
    const far = sorted.slice(0, 4);
    const near = sorted.slice(-4);
    const mean = (xs, k) => xs.reduce((s, x) => s + x[k], 0) / xs.length;
    expect(mean(near, 'thickness')).toBeGreaterThan(mean(far, 'thickness') * 1.5);
    expect(mean(near, 'length')).toBeGreaterThan(mean(far, 'length'));
    // more of them near the far shore than near the viewer
    expect(lines.filter((s) => s.y < 890).length).toBeGreaterThan(lines.length / 2);
  });
});
