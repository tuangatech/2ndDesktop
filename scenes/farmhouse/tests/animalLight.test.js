import { describe, expect, it } from 'vitest';
import { lightAt } from '../animal3d/light.js';

const clear = { cloud: 0, storminess: 0 };
const day = (sun, extra = {}) => ({ night: 0, golden: 0, sun, moon: null, ...extra });

describe('the light on the 3D animals', () => {
  it('comes from the left in the morning, from above at noon and from the right in the evening', () => {
    expect(lightAt(day(0.05), clear).dir[0]).toBeLessThan(-0.4);
    expect(Math.abs(lightAt(day(0.5), clear).dir[0])).toBeLessThan(0.05);
    expect(lightAt(day(0.95), clear).dir[0]).toBeGreaterThan(0.4);
    expect(lightAt(day(0.5), clear).dir[1]).toBeGreaterThan(lightAt(day(0.05), clear).dir[1]);
  });

  it('has a unit direction and colours of a lit scene', () => {
    for (const arc of [0, 0.3, 0.5, 1]) {
      const { dir, sun, fill } = lightAt(day(arc), clear);
      expect(Math.hypot(...dir)).toBeCloseTo(1, 9);
      for (const c of [...sun, ...fill]) expect(c).toBeGreaterThan(0);
    }
  });

  it('is warm at the golden hour, cool and dim at night, and soft under cloud', () => {
    const noon = lightAt(day(0.5), clear);
    const gold = lightAt(day(0.04, { golden: 1 }), clear);
    expect(gold.sun[0] / gold.sun[2]).toBeGreaterThan(noon.sun[0] / noon.sun[2]);
    const night = lightAt({ night: 1, golden: 0, sun: null, moon: 0.5 }, clear);
    expect(night.sun[2]).toBeGreaterThan(night.sun[0]);
    expect(night.sun[0]).toBeLessThan(noon.sun[0] * 0.7);
    const grey = lightAt(day(0.5), { cloud: 1, storminess: 0 });
    expect(grey.sun[0]).toBeLessThan(noon.sun[0]);
    expect(grey.fill[0]).toBeGreaterThan(noon.fill[0]);
  });

  it('puts the moon on its arc when there is no sun', () => {
    const { dir } = lightAt({ night: 1, golden: 0, sun: null, moon: 0.05 }, clear);
    expect(dir[0]).toBeLessThan(-0.4);
  });

  it('throws the shadow away from the sun, longer when the sun is low, and fainter under cloud', () => {
    const morning = lightAt(day(0.05), clear).shadow;
    const noon = lightAt(day(0.5), clear).shadow;
    const evening = lightAt(day(0.95), clear).shadow;
    expect(morning.shift).toBeGreaterThan(0.2);
    expect(evening.shift).toBeLessThan(-0.2);
    expect(Math.abs(noon.shift)).toBeLessThan(0.05);
    expect(morning.stretch).toBeGreaterThan(noon.stretch);
    expect(lightAt(day(0.5), { cloud: 1, storminess: 0 }).shadow.strength).toBeLessThanOrEqual(
      noon.strength,
    );
  });
});
