import { describe, expect, it } from 'vitest';
import { windowEvent } from '../../../shared/events.js';
import {
  FLURRY_FLAKES,
  FLURRY_VISITOR,
  flurryFlakes,
  flurryWeight,
  withFlurry,
} from '../game/flurry.js';
import { SEED, VISITORS, weightOf } from '../game/life.js';
import { POOL } from '../game/life.js';

const weather = (over = {}) => ({ precipitation: 0, storminess: 0, cloud: 0.8, ...over });
const snap = (w = weather(), snowCover = 0) => ({ weather: w, snowCover });
const DAY = { night: 0, golden: 0 };
const NIGHT = { night: 1, golden: 0 };

describe('the snow flurry', () => {
  it('is a visitor of the sky, of 2 to 3 minutes, in a window of 10 minutes', () => {
    expect(VISITORS).toContain(FLURRY_VISITOR);
    expect(FLURRY_VISITOR.places).toEqual(['sky']);
    for (let w = 0; w < 400; w++) {
      const e = windowEvent(SEED, FLURRY_VISITOR, w);
      if (!e) continue;
      const seconds = (e.end - e.start) / 1000;
      expect(seconds).toBeGreaterThanOrEqual(110);
      expect(seconds).toBeLessThanOrEqual(170);
    }
  });

  it('is wanted in the cold months under cloud, never in other months, rain, lying snow, a clear sky or at night', () => {
    expect(flurryWeight(snap(), DAY, 15)).toBe(1); // January
    expect(flurryWeight(snap(), DAY, 40)).toBe(1);
    expect(flurryWeight(snap(), DAY, 350)).toBe(1); // mid-December
    expect(flurryWeight(snap(), DAY, 100)).toBe(0); // April
    expect(flurryWeight(snap(), DAY, 196)).toBe(0);
    expect(flurryWeight(snap(), DAY, 300)).toBe(0);
    expect(flurryWeight(snap(weather({ cloud: 0 })), DAY, 15)).toBe(0);
    expect(flurryWeight(snap(weather({ cloud: 0.4 })), DAY, 15)).toBeGreaterThan(0);
    expect(flurryWeight(snap(weather({ cloud: 0.4 })), DAY, 15)).toBeLessThan(1);
    expect(flurryWeight(snap(weather({ precipitation: 0.5 })), DAY, 15)).toBe(0);
    expect(flurryWeight(snap(weather(), 0.6), DAY, 15)).toBe(0);
    expect(flurryWeight(snap(), NIGHT, 15)).toBe(0);
  });

  it('is reached through `weightOf`, and not with reduced motion', () => {
    expect(weightOf('flurry', snap(), DAY, false, 15)).toBe(1);
    expect(weightOf('flurry', snap(), DAY, true, 15)).toBe(0);
  });

  it('thickens, is at its most in the middle and thins out, never over the pool of the snow', () => {
    const at = (x) => flurryFlakes({ x });
    expect(at(0)).toBe(0);
    expect(at(1)).toBe(0);
    expect(at(0.5)).toBe(FLURRY_FLAKES);
    expect(at(0.15)).toBeGreaterThan(0);
    expect(at(0.15)).toBeLessThan(at(0.4));
    expect(at(0.85)).toBeLessThan(at(0.6));
    expect(FLURRY_FLAKES).toBeLessThan(POOL.snow / 2); // a light flurry
  });

  it('adds its flakes to the weather snow and never takes any away', () => {
    expect(withFlurry({ rain: 0, snow: 0, leaves: 0, petals: 0 }, { x: 0.5 }).snow).toBe(
      FLURRY_FLAKES,
    );
    expect(withFlurry({ rain: 0, snow: 300, leaves: 0, petals: 0 }, { x: 0.5 }).snow).toBe(300);
    expect(withFlurry({ rain: 5, snow: 0, leaves: 1, petals: 2 }, { x: 0 })).toEqual({
      rain: 5,
      snow: 0,
      leaves: 1,
      petals: 2,
    });
  });
});
