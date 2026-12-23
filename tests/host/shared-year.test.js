import { describe, expect, it } from 'vitest';
import {
  DAYS_PER_DEGREE,
  HALF_YEAR,
  HOME_LATITUDE,
  MAX_SHIFT_DEGREES,
  YEAR,
  envelope,
  keyed,
  northernDay,
  rises,
  shiftedDays,
  wrapDay,
} from '../../shared/year.js';
import * as host from '../../app/page/world/season.js';

describe('shared/year.js', () => {
  it('wraps a day into 1 to 365, both ways, and a leap day counts as day 1', () => {
    expect(wrapDay(1)).toBe(1);
    expect(wrapDay(365)).toBe(365);
    expect(wrapDay(366)).toBe(1);
    expect(wrapDay(0)).toBe(365);
    expect(wrapDay(-364)).toBe(1);
    expect(wrapDay(731)).toBe(1);
    expect(YEAR).toBe(365);
    expect(HALF_YEAR + 182).toBe(YEAR);
  });

  it('puts a southern place half a year later and leaves a northern one', () => {
    expect(northernDay(10, 33.7)).toBe(10);
    expect(northernDay(10, 0)).toBe(10); // the equator counts as north
    expect(northernDay(10, -33.9)).toBe(wrapDay(10 + HALF_YEAR));
  });

  it('moves smoothly between keys, flat beyond them, with no jump over the new year', () => {
    const keys = [
      [1, 0],
      [100, 1],
      [200, 1],
      [365, 0],
    ];
    expect(keyed(1, keys)).toBe(0);
    expect(keyed(100, keys)).toBe(1);
    expect(keyed(150, keys)).toBe(1);
    expect(keyed(365, keys)).toBe(0);
    expect(keyed(-50, keys)).toBe(0);
    expect(keyed(999, keys)).toBe(0);
    expect(keyed(50.5, keys)).toBeCloseTo(0.5, 1);
    expect(Math.abs(keyed(365, keys) - keyed(1, keys))).toBe(0);
    let last = keyed(1, keys);
    for (let d = 2; d <= 365; d++) {
      const v = keyed(d, keys);
      expect(Math.abs(v - last)).toBeLessThan(0.08);
      last = v;
    }
  });

  it('shifts the days of a place: Atlanta not at all, a far place by days a degree, never past the ends', () => {
    expect(shiftedDays(100, HOME_LATITUDE)).toEqual({ day: 100, spring: 100, autumn: 100 });
    expect(shiftedDays(100)).toEqual(shiftedDays(100, HOME_LATITUDE));
    const far = shiftedDays(100, HOME_LATITUDE + 10);
    expect(far.spring).toBe(100 - 10 * DAYS_PER_DEGREE); // a later spring: an earlier day on the table
    expect(far.autumn).toBe(100 + 10 * DAYS_PER_DEGREE);
    const farthest = shiftedDays(100, 89);
    expect(farthest.spring).toBe(100 - MAX_SHIFT_DEGREES * DAYS_PER_DEGREE); // at most 12 degrees count
    for (const lat of [-60, -33.9, 0, 33.7, 64]) {
      for (let d = 1; d <= 365; d += 7) {
        const s = shiftedDays(d, lat);
        for (const v of [s.day, s.spring, s.autumn]) {
          expect(v).toBeGreaterThanOrEqual(1);
          expect(v).toBeLessThanOrEqual(365);
        }
      }
    }
    expect(shiftedDays(50, -33.9).day).toBe(northernDay(50, -33.9)); // the southern shift comes first
  });

  it('rises from 0 to 1 and an envelope comes and goes', () => {
    expect(rises(10, [20, 40])).toBe(0);
    expect(rises(30, [20, 40])).toBe(0.5);
    expect(rises(50, [20, 40])).toBe(1);
    const dates = [10, 20, 40, 50];
    expect(envelope(5, dates)).toBe(0);
    expect(envelope(30, dates)).toBe(1);
    expect(envelope(15, dates)).toBe(0.5);
    expect(envelope(45, dates)).toBe(0.5);
    expect(envelope(60, dates)).toBe(0);
  });

  it('is what the host serves: the host re-exports these, it keeps no copy', () => {
    for (const name of ['YEAR', 'HALF_YEAR', 'HOME_LATITUDE', 'MAX_SHIFT_DEGREES'])
      expect(host[name]).toBe({ YEAR, HALF_YEAR, HOME_LATITUDE, MAX_SHIFT_DEGREES }[name]);
    expect(host.wrapDay).toBe(wrapDay);
    expect(host.northernDay).toBe(northernDay);
    expect(host.keyed).toBe(keyed);
  });
});
