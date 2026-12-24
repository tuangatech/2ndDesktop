import { describe, expect, it } from 'vitest';
import { AMPLITUDE, MARGIN, MAX_AMPLITUDE, ROW, rowCount, rowShift } from '../game/water.js';

describe('the water rows', () => {
  it('count the rows that cover a height', () => {
    expect(rowCount(350)).toBe(88);
    expect(rowCount(352)).toBe(88);
    expect(rowCount(353)).toBe(89);
    expect(rowCount(10, 4)).toBe(3);
    expect(rowCount(0)).toBe(0);
  });

  it('do not slide at amplitude 0', () => {
    for (let row = 0; row < 88; row++) expect(Math.abs(rowShift(row, 88, 12.3, 0))).toBe(0);
  });

  it('slide by no more than the amplitude, and the margin covers it', () => {
    let top = 0;
    for (let row = 0; row < 88; row++) {
      for (let t = 0; t < 30; t += 0.07) top = Math.max(top, Math.abs(rowShift(row, 88, t)));
    }
    expect(top).toBeLessThanOrEqual(AMPLITUDE);
    expect(top).toBeGreaterThan(AMPLITUDE * 0.95); // and does reach it
    expect(MARGIN).toBeGreaterThanOrEqual(MAX_AMPLITUDE);
    expect(ROW).toBeGreaterThan(0);
  });

  it('slide more toward the viewer than at the water line', () => {
    const peak = (row) => {
      let best = 0;
      for (let t = 0; t < 30; t += 0.05) best = Math.max(best, Math.abs(rowShift(row, 88, t)));
      return best;
    };
    expect(peak(0)).toBeLessThanOrEqual(AMPLITUDE * 0.4 + 1e-9);
    expect(peak(87)).toBeGreaterThan(peak(0) * 2);
    expect(peak(60)).toBeGreaterThan(peak(20));
  });

  it('are a function of the time alone, and move with it', () => {
    expect(rowShift(10, 88, 5)).toBe(rowShift(10, 88, 5));
    expect(rowShift(10, 88, 5)).not.toBe(rowShift(10, 88, 5.5));
    expect(rowShift(10, 88, 5)).not.toBe(rowShift(11, 88, 5)); // neighbours differ: a ripple, not a slab
    expect(Number.isFinite(rowShift(0, 1, 1.7e9))).toBe(true); // an epoch time in seconds
    expect(Math.abs(rowShift(0, 0, 0))).toBe(0);
  });
});
