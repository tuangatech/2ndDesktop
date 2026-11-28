import { describe, expect, it } from 'vitest';
import {
  TULIP_COLOURS,
  hollyBerriesPicture,
  hollyPicture,
  hollySnowPicture,
  tulipFlowerPicture,
  tulipStemPicture,
} from '../art/garden.js';
import { gardenAt } from '../game/garden.js';

const DAYS = Array.from({ length: 365 }, (_, i) => i + 1);

describe('R24 the garden: when', () => {
  it('has tulips in the spring and none in the winter, summer or autumn', () => {
    const april = gardenAt(100);
    expect(april.shoot).toBe(1);
    expect(april.bloom).toBe(1);
    for (const day of [10, 40, 170, 200, 260, 300, 350]) {
      expect(gardenAt(day).bloom, `day ${day}`).toBe(0);
      expect(gardenAt(day).shoot, `day ${day}`).toBe(0);
    }
  });

  it('opens the flowers from the buds in March, and loses them in May', () => {
    expect(gardenAt(66).bloom).toBeGreaterThan(0);
    expect(gardenAt(66).bloom).toBeLessThan(0.3);
    expect(gardenAt(85).bloom).toBeGreaterThan(0.5);
    expect(gardenAt(125).bloom).toBeLessThan(0.5);
    expect(gardenAt(140).bloom).toBe(0);
    expect(gardenAt(140).shoot).toBeGreaterThan(0); // the leaves are still up
    expect(gardenAt(160).shoot).toBe(0);
  });

  it('has the holly berries from the autumn to the end of winter, and none in summer', () => {
    expect(gardenAt(330).berries).toBe(1);
    expect(gardenAt(365).berries).toBe(1);
    expect(gardenAt(1).berries).toBe(1);
    expect(gardenAt(40).berries).toBe(1);
    expect(gardenAt(75).berries).toBeGreaterThan(0);
    expect(gardenAt(75).berries).toBeLessThan(1);
    for (const day of [100, 150, 200, 250]) expect(gardenAt(day).berries, `day ${day}`).toBe(0);
  });

  it('changes by a little from one day to the next, all through the year (no jump, also across the new year)', () => {
    let before = gardenAt(365);
    for (const day of [...DAYS]) {
      const now = gardenAt(day);
      for (const key of ['shoot', 'bloom', 'berries']) {
        expect(Math.abs(now[key] - before[key]), `${key} on day ${day}`).toBeLessThan(0.2);
        expect(now[key]).toBeGreaterThanOrEqual(0);
        expect(now[key]).toBeLessThanOrEqual(1);
      }
      before = now;
    }
  });

  it('is later in spring and earlier in autumn for a place further from the equator, and the same for the same place', () => {
    expect(gardenAt(75, 45).bloom).toBeLessThan(gardenAt(75, 33.7).bloom);
    expect(gardenAt(290, 45).berries).toBeGreaterThan(gardenAt(290, 33.7).berries);
    expect(gardenAt(100, 33.7)).toEqual(gardenAt(100, 33.7));
    expect(JSON.stringify(DAYS.map((d) => gardenAt(d, -33.9)))).not.toMatch(/NaN|null/);
  });
});

describe('the garden art', () => {
  it('has a stem, a flower in each of four colours, a holly, its berries and its snow, with no bad number', () => {
    expect(TULIP_COLOURS).toHaveLength(4);
    const pictures = [
      tulipStemPicture(),
      ...TULIP_COLOURS.map((_, i) => tulipFlowerPicture(i)),
      hollyPicture(),
      hollyBerriesPicture(),
      hollySnowPicture(),
    ];
    for (const picture of pictures) {
      expect(picture.ops.length).toBeGreaterThan(0);
      expect(JSON.stringify(picture.ops)).not.toMatch(/NaN|undefined|Infinity/);
      expect(picture.pixelWidth).toBe(Math.round(picture.width * 2));
    }
    const flowers = new Set(TULIP_COLOURS.map((_, i) => JSON.stringify(tulipFlowerPicture(i).ops)));
    expect(flowers.size).toBe(4);
  });
});
