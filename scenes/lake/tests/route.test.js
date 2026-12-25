import { describe, expect, it } from 'vitest';
import { createRoute } from '../game/route.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

describe('a route on the ground', () => {
  const route = createRoute([0, 0], 0, [
    { stay: 2, mode: 'look' },
    { walk: [300, 0], speed: 50, mode: 'walk' },
    { stay: 3, mode: 'look' },
    { walk: [300, 400], speed: 40, mode: 'walk' },
  ]);

  it('starts where it was put, facing the way it was told', () => {
    const r = route.at(0);
    expect([r.x, r.z, r.heading, r.speed, r.walked, r.mode]).toEqual([0, 0, 0, 0, 0, 'look']);
  });

  it('reaches the end of a walk exactly, having covered its length', () => {
    const end = route.at(route.duration);
    expect(end.x).toBeCloseTo(300, 6);
    expect(end.z).toBeCloseTo(400, 6);
    expect(end.walked).toBeCloseTo(700, 6);
    expect(end.speed).toBeCloseTo(0, 6);
  });

  it('gets up to speed and slows down: it starts and ends a walk at rest and cruises at its speed', () => {
    const walk = route.segments[1];
    expect(route.at(walk.t0).speed).toBeCloseTo(0, 6);
    expect(route.at((walk.t0 + walk.t1) / 2).speed).toBeCloseTo(50, 6);
    expect(route.at(walk.t1 - 1e-6).speed).toBeCloseTo(0, 3);
  });

  it('never goes back, and never jumps: a tenth of a second moves it by less than a tenth of the top speed', () => {
    let last = route.at(0);
    for (let s = 0.1; s <= route.duration; s += 0.1) {
      const r = route.at(s);
      expect(r.walked).toBeGreaterThanOrEqual(last.walked - 1e-9);
      expect(Math.hypot(r.x - last.x, r.z - last.z)).toBeLessThan(50 * 0.1 + 1e-6);
      last = r;
    }
  });

  it('faces the line of a walk, and comes round to it in a little time rather than at once at a corner', () => {
    expect(route.at(route.segments[1].t0 + 1).heading).toBeCloseTo(0, 6);
    const corner = createRoute([0, 0], 0, [
      { walk: [300, 0], speed: 50 },
      { walk: [300, 400], speed: 40 },
    ]);
    const second = corner.segments[1];
    expect(corner.at(second.t0 + 0.02).heading).toBeLessThan(0.1);
    expect(corner.at(second.t1 - 0.5).heading).toBeCloseTo(Math.PI / 2, 6);
    let last = corner.at(0).heading;
    for (let s = 0.1; s <= corner.duration; s += 0.1) {
      const h = corner.at(s).heading;
      expect(Math.abs(wrap(h - last))).toBeLessThan(0.35);
      last = h;
    }
  });

  it('stands still in a stay, and turns to the next walk before it goes', () => {
    const stay = route.segments[2];
    const a = route.at(stay.t0 + 0.1);
    const b = route.at(stay.t1 - 0.1);
    expect([a.x, a.z, a.speed]).toEqual([b.x, b.z, 0]);
    expect(b.heading).toBeCloseTo(Math.atan2(400, 0), 6);
  });

  it('is the same at the same second, in any order of asking', () => {
    const times = [40, 3, 17.3, 0, 9, 17.3];
    const first = times.map((t) => route.at(t));
    expect(times.map((t) => route.at(t))).toEqual(first);
    expect(first[2]).toEqual(first[5]);
  });

  it('says which step it is in and how long is left of it', () => {
    const r = route.at(route.segments[1].t0 + 1);
    expect(r.step).toBe(1);
    expect(r.local).toBeCloseTo(1, 6);
    expect(r.left).toBeCloseTo(route.segments[1].t1 - route.segments[1].t0 - 1, 6);
  });
});
