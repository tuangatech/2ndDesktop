// The life of the sky's lights (game/sparkle.js): the twinkle of the stars, the rays of the sun.
import { describe, expect, it } from 'vitest';
import { rayAt, rayFan, raysStrength, twinkleAt } from '../game/sparkle.js';

describe('the twinkle of a star', () => {
  it('stays between a little under its full brightness and all of it', () => {
    for (let i = 0; i < 150; i++) {
      for (let t = 0; t < 60; t += 0.37) {
        const k = twinkleAt(i, t, i % 10 === 0);
        expect(k).toBeLessThanOrEqual(1);
        expect(k).toBeGreaterThan(0.5);
      }
    }
  });

  it('is a function of the clock alone, and differs from star to star', () => {
    expect(twinkleAt(5, 12.5)).toBe(twinkleAt(5, 12.5));
    expect(twinkleAt(5, 12.5)).not.toBe(twinkleAt(6, 12.5));
    expect(twinkleAt(5, 12.5)).not.toBe(twinkleAt(5, 14));
    expect(Number.isFinite(twinkleAt(0, 1.7e9))).toBe(true); // an epoch time in seconds
  });

  it('dims a big star more than a small one', () => {
    const low = (big) =>
      Math.min(...Array.from({ length: 400 }, (_, k) => twinkleAt(3, k * 0.13, big)));
    expect(low(true)).toBeLessThan(low(false));
  });

  it('stands still at full brightness with reduced motion', () => {
    for (let i = 0; i < 20; i++) expect(twinkleAt(i, 33.3, true, true)).toBe(1);
  });
});

describe('the rays of the sun', () => {
  it('fan out all round, each with a length, a width and a strength', () => {
    const fan = rayFan();
    expect(fan.length).toBeGreaterThanOrEqual(9);
    for (const ray of fan) {
      expect(ray.length).toBeGreaterThan(500);
      expect(ray.width).toBeGreaterThan(0.5);
      expect(ray.alpha).toBeGreaterThan(0);
      expect(ray.alpha).toBeLessThanOrEqual(1);
    }
    const angles = fan.map((r) => r.angle);
    expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(Math.PI * 1.4);
    expect(rayFan()).toEqual(rayFan());
  });

  it('turn a little and breathe, and stand still with reduced motion', () => {
    const ray = rayFan()[0];
    let low = Infinity;
    let high = 0;
    for (let t = 0; t < 300; t += 1) {
      const f = rayAt(ray, t);
      expect(Math.abs(f.angle - ray.angle)).toBeLessThan(0.04);
      low = Math.min(low, f.alpha);
      high = Math.max(high, f.alpha);
    }
    expect(high).toBeGreaterThan(low * 1.5);
    expect(high).toBeLessThanOrEqual(ray.alpha + 1e-9);
    expect(rayAt(ray, 5, true)).toEqual(rayAt(ray, 500, true));
  });

  it('are stronger under a low sun, and gone with no sun', () => {
    expect(raysStrength(1, 1)).toBeGreaterThan(raysStrength(1, 0) * 4);
    expect(raysStrength(0, 1)).toBe(0);
    expect(raysStrength(0.5, 1)).toBeLessThan(raysStrength(1, 1));
    expect(raysStrength(1, 1)).toBeLessThanOrEqual(1);
  });
});
