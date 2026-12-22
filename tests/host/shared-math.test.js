import { describe, expect, it } from 'vitest';
import {
  clamp,
  clamp01,
  ease,
  hash,
  lerp,
  smooth,
  unit,
  wrapAngle,
  wrapPi,
} from '../../shared/math.js';
import * as farmhouse from '../../scenes/farmhouse/game/hash.js';
import * as world from '../../app/page/world/math.js';

describe('shared/math.js', () => {
  it('hashes the same numbers to the same number on every machine', () => {
    expect(hash(1, 2, 3)).toBe(hash(1, 2, 3));
    expect(hash(1, 2, 3)).not.toBe(hash(3, 2, 1));
    expect(hash()).toBe(0x811c9dc5);
    const u = unit(7, 8);
    expect(u).toBeGreaterThanOrEqual(0);
    expect(u).toBeLessThan(1);
  });

  it('clamps, mixes and smooths', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp01(0.4)).toBe(0.4);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(smooth(-1)).toBe(0);
    expect(smooth(2)).toBe(1);
    expect(smooth(0.5)).toBe(0.5);
    expect(ease(2, 0)).toBe(0);
    expect(ease(2, 1)).toBeCloseTo(1 - Math.exp(-2));
  });

  it('turns an angle into a short turn, both ways', () => {
    for (const wrap of [wrapAngle, wrapPi]) {
      expect(wrap(0.5)).toBeCloseTo(0.5);
      expect(wrap(Math.PI * 2 + 0.5)).toBeCloseTo(0.5);
      expect(wrap(-Math.PI * 2 - 0.5)).toBeCloseTo(-0.5);
      expect(Math.abs(wrap(7 * Math.PI))).toBeCloseTo(Math.PI);
    }
  });

  it('gives the copy of the farm house the same numbers, which its game layer keeps', () => {
    for (const name of ['hash', 'unit', 'clamp', 'clamp01', 'smooth', 'lerp']) {
      for (const args of [
        [1, 2, 3],
        [0.3, 0, 1],
        [-4, 7, 9],
      ]) {
        expect(farmhouse[name](...args), name).toBe(world[name](...args));
      }
    }
  });
});
