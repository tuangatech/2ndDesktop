import { describe, expect, it } from 'vitest';
import { wx } from './world-helpers.js';
import { birdParts } from '../art/birds.js';
import { BIRDS, KINDS, birdWeather, birdsAt, flightAt } from '../game/birds.js';

const SEED = 20261127;
const CLEAR = wx({ cloud: 0.1, precipitation: 0, wind: 0.2, fog: 0, kind: 'clear' });
const at = (seconds, extra = {}) =>
  birdsAt(seconds * 1000, { seed: SEED, nightness: 0, weather: CLEAR, ...extra });

/** The start of the first flight after `from` seconds, found at a second's step. */
function nextFlight(from) {
  for (let s = from; s < from + 3 * BIRDS.period; s++) if (flightAt(s * 1000, SEED)) return s;
  throw new Error('no flight');
}

describe('R23 the birds: when they fly', () => {
  it('make one flight in each slot of twenty minutes, and none between', () => {
    let seconds = 0;
    const starts = [];
    for (let s = 0; s < 6 * BIRDS.period; s++) {
      const now = Boolean(flightAt(s * 1000, SEED));
      if (now && !seconds) starts.push(s);
      seconds = now ? 1 : 0;
    }
    expect(starts.length).toBeGreaterThanOrEqual(5);
    expect(starts.length).toBeLessThanOrEqual(6);
    // About twenty minutes apart (a flight can start anywhere in its slot).
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i] - starts[i - 1]).toBeLessThan(2 * BIRDS.period);
      expect(starts[i] - starts[i - 1]).toBeGreaterThan(BIRDS.crossing);
    }
  });

  it('never fly at night, in rain, in snow, in a storm or in thick fog', () => {
    const start = nextFlight(0) + 10;
    expect(at(start).amount).toBe(1);
    expect(at(start, { nightness: 1 }).amount).toBe(0);
    expect(at(start, { weather: wx({ ...CLEAR, precipitation: 0.5 }) }).amount).toBe(0);
    expect(at(start, { weather: wx(wx({ ...CLEAR, kind: 'storm', wind: 0.9 })) }).amount).toBe(0);
    expect(at(start, { weather: wx({ ...CLEAR, fog: 1 }) }).amount).toBe(0);
    expect(at(start).birds.length).toBeGreaterThan(0);
  });

  it('give way to the dusk and the rain by a ramp, not a step', () => {
    let last = birdWeather(0, CLEAR);
    for (let n = 0; n <= 1; n += 0.01) {
      const v = birdWeather(n, CLEAR);
      expect(Math.abs(v - last)).toBeLessThan(0.1);
      last = v;
    }
    last = birdWeather(0, CLEAR);
    for (let p = 0; p <= 0.2; p += 0.002) {
      const v = birdWeather(0, wx({ ...CLEAR, precipitation: p }));
      expect(Math.abs(v - last)).toBeLessThan(0.1);
      last = v;
    }
  });
});

describe('R23 the birds: the flight', () => {
  it('is two robins in some flights and two blue jays in others, never one of each', () => {
    const seen = new Set();
    for (let slot = 0; slot < 60; slot++) {
      const s = nextFlight(slot * BIRDS.period) + 10;
      const { birds } = at(s);
      if (birds.length === 2) {
        expect(birds[0].kind).toBe(birds[1].kind);
        seen.add(birds[0].kind);
      }
    }
    expect([...seen].sort()).toEqual([...KINDS].sort());
  });

  it('has two birds of one kind, one behind the other, crossing the whole width', () => {
    const start = nextFlight(0);
    let both = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    for (let s = start; s < start + BIRDS.crossing + BIRDS.lag + 2; s += 0.25) {
      const { birds } = at(s);
      if (birds.length === 2) {
        both++;
        expect(birds[0].kind).toBe(birds[1].kind);
        expect(KINDS).toContain(birds[0].kind);
        expect(birds[0].facing).toBe(birds[1].facing);
        // The second is behind the first, on the side it came from.
        const gap = (birds[0].x - birds[1].x) * birds[0].facing;
        expect(gap).toBeGreaterThan(0);
        expect(gap).toBeLessThan(200);
      }
      for (const b of birds) {
        minX = Math.min(minX, b.x);
        maxX = Math.max(maxX, b.x);
      }
    }
    expect(both).toBeGreaterThan(100);
    expect(minX).toBeLessThan(-50); // in from outside the screen
    expect(maxX).toBeGreaterThan(BIRDS.width + 50);
  });

  it('climbs and drops on the way, within the sky, and the wings beat', () => {
    const start = nextFlight(0);
    let lowY = Infinity;
    let highY = -Infinity;
    let up = 0;
    let down = 0;
    const strokes = new Set();
    for (let s = start; s < start + BIRDS.crossing; s += 0.1) {
      const lead = at(s).birds[0];
      if (!lead) continue;
      lowY = Math.min(lowY, lead.y);
      highY = Math.max(highY, lead.y);
      if (lead.tilt * lead.facing < -0.05) up++;
      if (lead.tilt * lead.facing > 0.05) down++;
      strokes.add(Math.round(lead.wing * 4));
    }
    expect(lowY).toBeGreaterThan(120); // below the top of the sky
    expect(highY).toBeLessThan(620); // above the field
    expect(highY - lowY).toBeGreaterThan(100); // up and down
    expect(up).toBeGreaterThan(20);
    expect(down).toBeGreaterThan(20);
    expect(strokes.size).toBeGreaterThan(5); // the whole beat, from up to down
  });

  it('moves smoothly: no jump of position or wing from one frame (at 15 a second) to the next', () => {
    const start = nextFlight(0);
    let before = null;
    for (let s = start + 3; s < start + 24; s += 1 / 15) {
      const lead = at(s).birds[0];
      if (before) {
        expect(Math.abs(lead.x - before.x)).toBeLessThan(15);
        expect(Math.abs(lead.y - before.y)).toBeLessThan(15);
        // the robin beats 3.1 times a second (DEC-160): at 15 frames a second a step of the wing is up to 1.21; at the 30 of the desktop 0.65
        expect(Math.abs(lead.wing - before.wing)).toBeLessThan(1.3);
      }
      before = lead;
    }
  });

  it('is the same for the same moment (a function of the clock)', () => {
    const start = nextFlight(0) + 7;
    expect(at(start)).toEqual(at(start));
    expect(JSON.stringify(at(start))).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe('the bird art', () => {
  it('has a body and a wing for each kind, with no bad number', () => {
    for (const kind of KINDS) {
      const parts = birdParts(kind);
      expect(parts.body.ops.length).toBeGreaterThan(5);
      expect(parts.wing.ops.length).toBeGreaterThan(0);
      expect(JSON.stringify([parts.body.ops, parts.wing.ops])).not.toMatch(
        /NaN|undefined|Infinity/,
      );
      expect(parts.body.pixelWidth).toBe(Math.round(parts.body.width * 2));
    }
  });
});
