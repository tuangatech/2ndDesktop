import { describe, expect, it } from 'vitest';
import { landscape } from '../art/landscape.js';
import { JUMP, depthOf } from '../game/life.js';
import {
  FISH_AFTER,
  FISH_CHANCE,
  PEBBLE_RINGS,
  THROW_CAP,
  pebbleAt,
  planThrow,
  waterAt,
} from '../game/pebble.js';
import { DESIGN, FAR_SHORE, bankPlace } from '../layout.js';

const width = DESIGN.width;
const bankFrom = landscape().right.top[0][0];
const plan = (x, y, extra = {}) =>
  planThrow({ x, y, width, bankFrom, number: 1, fish: false, ...extra });
/** A throw every 20 ms of its life. */
const frames = (p) =>
  Array.from({ length: Math.ceil(p.life / 0.02) }, (_, i) => pebbleAt(p, i * 0.02)).filter(Boolean);

describe('where a stone can be thrown', () => {
  it('takes the open water and not the sky, the far shore or the bank', () => {
    for (const w of [1440, 1920, 2520]) {
      expect(waterAt(300, 900, w, bankFrom)).toBe(true);
      expect(waterAt(300, FAR_SHORE + 20, w, bankFrom)).toBe(true);
      expect(waterAt(300, 400, w, bankFrom)).toBe(false);
      expect(waterAt(300, FAR_SHORE - 1, w, bankFrom)).toBe(false);
      expect(waterAt(bankPlace('right', 1500, w), 710, w, bankFrom)).toBe(false); // the bank
      expect(waterAt(bankPlace('right', 1500, w), 900, w, bankFrom)).toBe(true); // the water below it
    }
    expect(waterAt(-1, 900, width, bankFrom)).toBe(false);
    expect(waterAt(300, DESIGN.height + 1, width, bankFrom)).toBe(false);
    expect(waterAt(Number.NaN, 900, width, bankFrom)).toBe(false);
  });
});

describe('the skipping pebble', () => {
  it('skips three times to a far place and twice near the shore, and sinks where it was thrown', () => {
    for (const [x, y, skips] of [
      [500, 730, 3],
      [960, 800, 3],
      [1500, 1000, 2],
      [20, 1070, 2],
    ]) {
      const p = plan(x, y);
      expect(p.legs).toHaveLength(skips + 1);
      expect(p.legs.at(-1).to).toEqual({ x, y });
      for (const { to } of p.legs) {
        expect(to.x).toBeGreaterThanOrEqual(0);
        expect(to.x).toBeLessThanOrEqual(width);
        expect(to.y).toBeLessThanOrEqual(DESIGN.height - 6);
      }
      // each hop is shorter than the one before, and lower
      const hops = p.legs
        .slice(1)
        .map((leg) => Math.hypot(leg.to.x - leg.from.x, leg.to.y - leg.from.y));
      hops.slice(1).forEach((hop, i) => expect(hop).toBeLessThan(hops[i] + 1));
      p.legs.slice(1).forEach((leg, i) => expect(leg.height).toBeLessThan(p.legs[i].height));
    }
  });

  it('flies away from the near shore, smaller as it goes, and is gone once it has sunk', () => {
    const p = plan(400, 730);
    const stones = frames(p)
      .map((f) => f.stone)
      .filter(Boolean);
    expect(depthOf(stones[0].y)).toBeGreaterThan(0.6);
    expect(stones.at(-1).size).toBeLessThan(stones[0].size * 0.6);
    expect(stones.at(-1).x).toBeCloseTo(400, -2);
    expect(pebbleAt(p, p.sink + 0.01).stone).toBeNull();
    expect(pebbleAt(p, p.sink - 0.01).stone).not.toBeNull();
  });

  it('is thrown from the bottom middle of the screen straight toward the place', () => {
    for (const [x, y] of [
      [200, 780],
      [960, 800],
      [1000, 730],
      [1700, 1000],
    ]) {
      const p = plan(x, y);
      const { from } = p.legs[0];
      expect(from).toEqual({ x: width / 2, y: DESIGN.height + 40 });
      // every touch lies on the line from the thrower to the place
      for (const { to } of p.legs) {
        const off = (to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x);
        expect(Math.abs(off) / Math.hypot(x - from.x, y - from.y)).toBeLessThan(20);
      }
    }
  });

  it('ends as a speck far out, with smaller and flatter rings the farther they are', () => {
    const far = plan(400, 730);
    const stones = frames(far)
      .map((f) => f.stone)
      .filter(Boolean);
    expect(stones.at(-1).size).toBeLessThan(stones[0].size * 0.25);
    expect(stones.at(-1).size).toBeGreaterThan(0.1); // still there to see
    // the first ring of each place the stone touches
    const rings = far.legs.map((leg) => {
      const after = far.legs.indexOf(leg) === far.legs.length - 1 ? 0.2 : 0.05;
      return pebbleAt(far, leg.start + leg.time + after).rings.find((r) => r.y === leg.to.y);
    });
    rings.slice(1, -1).forEach((r, i) => {
      expect(r.size).toBeLessThan(rings[i].size);
      expect(r.flat).toBeLessThan(rings[i].flat);
    });
    expect(rings.at(-1).size).toBeLessThan(rings[0].size * 0.5);
  });

  it('leaves small rings and drops at each touch and wider rings where it sinks', () => {
    const p = plan(400, 800);
    const first = p.legs[0];
    const touch = pebbleAt(p, first.time + 0.1);
    expect(touch.rings.length).toBeGreaterThan(0);
    expect(touch.rings[0].x).toBe(first.to.x);
    expect(touch.drops.length).toBe(4);
    const sunk = pebbleAt(p, p.sink + 0.4);
    expect(sunk.rings.filter((r) => r.x === 400 && r.y === 800).length).toBe(2);
    expect(sunk.drops.length).toBe(7);
    const most = Math.max(...frames(p).map((f) => f.rings.length));
    expect(most * THROW_CAP).toBeLessThanOrEqual(PEBBLE_RINGS);
  });

  it('is nothing before the throw and after its life', () => {
    const p = plan(400, 800);
    expect(pebbleAt(p, -0.1)).toBeNull();
    expect(pebbleAt(p, p.life)).toBeNull();
    expect(pebbleAt(p, Number.NaN)).toBeNull();
    expect(pebbleAt(p, p.life - 0.01).rings.length).toBe(0);
  });

  it('shows one faint ring and no flight with reduced motion', () => {
    const p = plan(400, 800, { reduced: true, fish: true });
    const f = pebbleAt(p, 0.5);
    expect(f.stone).toBeNull();
    expect(f.drops).toEqual([]);
    expect(f.fish).toBeNull();
    expect(f.rings).toHaveLength(1);
  });

  it('brings a fish up about one time in five, a moment after the stone sinks, and none when told not to', () => {
    const plans = Array.from({ length: 400 }, (_, number) =>
      planThrow({ x: 200 + (number % 37) * 30, y: 850, width, bankFrom, number }),
    );
    const share = plans.filter((p) => p.fish).length / plans.length;
    expect(share).toBeGreaterThan(FISH_CHANCE - 0.08);
    expect(share).toBeLessThan(FISH_CHANCE + 0.08);
    const p = plans.find((q) => q.fish);
    expect(pebbleAt(p, p.sink + FISH_AFTER - 0.1).fish).toBeNull();
    expect(pebbleAt(p, p.sink + FISH_AFTER + JUMP / 2).fish.fish).not.toBeNull();
    for (let number = 0; number < 50; number++) expect(plan(400, 850, { number }).fish).toBe(false);
  });
});
