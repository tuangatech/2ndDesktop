import { describe, expect, it } from 'vitest';
import { clash, eventAt, rate, visitorsAt, windowEvent, windowIndex } from '../../shared/events.js';

const FISH = { name: 'fish', period: 45, chance: 0.25, span: 4.4, salt: 71 };
const FLOCK = { name: 'flock', period: 180, chance: 1 / 3, span: 60, salt: 72 };
const NOW = 1_800_000_123_000;
const WINDOWS = 4000;

describe('shared/events.js: things that happen now and then, found from the clock', () => {
  it('a window has the same event every time it is asked, and an event is inside its window', () => {
    for (let w = 0; w < 300; w++) {
      const a = windowEvent(9, FISH, w);
      expect(windowEvent(9, FISH, w)?.start).toBe(a?.start);
      if (!a) continue;
      expect(a.end - a.start).toBeCloseTo(FISH.span * 1000, 3);
      expect(windowIndex(a.start, 9, FISH)).toBe(w);
      expect(windowIndex(a.end - 1, 9, FISH)).toBe(w);
      for (let k = 0; k < 4; k++) expect(a.u(k)).toBe(windowEvent(9, FISH, w).u(k));
    }
  });

  it('about `chance` of the windows have an event, more with a weight and none with a weight of 0', () => {
    const share = (weight) => {
      let n = 0;
      for (let w = 0; w < WINDOWS; w++) if (windowEvent(5, FISH, w, weight)) n++;
      return n / WINDOWS;
    };
    expect(share(1)).toBeGreaterThan(0.21);
    expect(share(1)).toBeLessThan(0.29);
    expect(share(2)).toBeGreaterThan(0.45);
    expect(share(0)).toBe(0);
    expect(share(10)).toBe(1);
  });

  it('a heavier weight only adds events, it never moves one', () => {
    for (let w = 0; w < 500; w++) {
      const light = windowEvent(5, FISH, w, 1);
      const heavy = windowEvent(5, FISH, w, 2);
      if (light) expect(heavy?.start).toBe(light.start);
    }
  });

  it('eventAt says how far into the event it is, and nothing outside it', () => {
    let seen = 0;
    for (let w = 0; w < 200; w++) {
      const e = windowEvent(3, FISH, w);
      if (!e) continue;
      seen++;
      expect(eventAt(e.start - 1, 3, FISH)).toBeNull();
      expect(eventAt(e.end, 3, FISH)).toBeNull();
      expect(eventAt(e.start, 3, FISH).x).toBe(0);
      expect(eventAt(e.start + (e.end - e.start) / 2, 3, FISH).x).toBeCloseTo(0.5, 6);
      expect(eventAt(e.start + 1500, 3, FISH).seconds).toBeCloseTo(1.5, 6);
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('the weight of a window is asked for the window the clock is in', () => {
    const asked = new Set();
    eventAt(NOW, 3, FISH, (w) => (asked.add(w), 1));
    expect([...asked]).toEqual([windowIndex(NOW, 3, FISH)]);
  });

  it('the rarer kind is the one with the smaller rate', () => {
    expect(rate(FLOCK)).toBeLessThan(rate(FISH));
  });

  it('no two visitors at once: where a fish and a flock overlap the rarer one wins', () => {
    let both = 0;
    let flocks = 0;
    let fishes = 0;
    for (let ms = NOW; ms < NOW + 3 * 3600 * 1000; ms += 1000) {
      const now = visitorsAt(ms, 8, [FISH, FLOCK]);
      if (now.fish && now.flock) both++;
      if (now.flock) flocks++;
      if (now.fish) fishes++;
    }
    expect(both).toBe(0);
    expect(flocks).toBeGreaterThan(0);
    expect(fishes).toBeGreaterThan(0);
  });

  it('the flock keeps its place and the fish gives way, as often as they would overlap', () => {
    let gave = 0;
    for (let w = 0; w < 400; w++) {
      const flock = windowEvent(8, FLOCK, w);
      if (!flock) continue;
      const mid = flock.start + 30_000;
      const alone = eventAt(mid, 8, FISH);
      const now = visitorsAt(mid, 8, [FISH, FLOCK]);
      expect(now.flock?.window).toBe(w);
      if (alone) {
        gave++;
        expect(now.fish).toBeNull();
      }
    }
    expect(gave).toBeGreaterThan(0);
  });

  it('the weight of a kind reaches only its own windows', () => {
    const only = visitorsAt(NOW, 8, [FISH, FLOCK], (name) => (name === 'fish' ? 0 : 1));
    expect(only.fish).toBeNull();
    for (let ms = NOW; ms < NOW + 1800_000; ms += 1000) {
      expect(
        visitorsAt(ms, 8, [FISH, FLOCK], (name) => (name === 'flock' ? 0 : 1)).flock,
      ).toBeNull();
    }
  });

  it('an event may last as long as its own numbers say, up to the span of its kind', () => {
    const LONG = {
      name: 'long',
      period: 600,
      chance: 1,
      span: 300,
      salt: 90,
      spanOf: (u) => (u(2) < 0.5 ? 300 : 60),
    };
    const seen = new Set();
    for (let w = 0; w < 200; w++) {
      const e = windowEvent(4, LONG, w);
      const seconds = (e.end - e.start) / 1000;
      seen.add(seconds);
      expect(seconds).toBe(e.u(2) < 0.5 ? 300 : 60);
      expect(windowIndex(e.end - 1, 4, LONG)).toBe(w); // inside its window
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([60, 300]);
  });

  it('two kinds clash only where they share a place; a kind with no places takes them all', () => {
    expect(clash({ places: ['water'] }, { places: ['bank'] })).toBe(false);
    expect(clash({ places: ['water', 'sky'] }, { places: ['sky'] })).toBe(true);
    expect(clash({}, { places: ['bank'] })).toBe(true);
    expect(clash({ places: ['bank'] }, {})).toBe(true);
  });

  it('an event of a kind with `placesOf` takes the places of its own numbers, and clashes only there', () => {
    const geese = {
      name: 'geese',
      period: 300,
      chance: 0.3,
      span: 120,
      salt: 94,
      places: ['sky', 'water'],
      placesOf: (u) => (u(2) < 0.5 ? ['sky', 'water'] : ['sky']),
    };
    const duck = { name: 'duck', period: 100, chance: 0.9, span: 80, salt: 91, places: ['water'] };
    let crossing = 0;
    let landing = 0;
    for (let ms = NOW; ms < NOW + 3600e3 * 24; ms += 5000) {
      const now = visitorsAt(ms, 8, [geese, duck]);
      if (!now.geese) continue;
      const lands = now.geese.u(2) < 0.5;
      expect(now.geese.places).toEqual(lands ? ['sky', 'water'] : ['sky']);
      if (lands)
        expect(now.duck).toBeNull(); // the water has one
      else if (now.duck) crossing++;
      if (lands) landing++;
    }
    expect(landing).toBeGreaterThan(20);
    expect(crossing).toBeGreaterThan(20); // a flock that only crosses leaves the water alone
  });

  it('events of different places go on together, those of one place never', () => {
    const duck = { name: 'duck', period: 100, chance: 0.6, span: 80, salt: 91, places: ['water'] };
    const fly = { name: 'fly', period: 100, chance: 0.6, span: 80, salt: 92, places: ['bank'] };
    const fish = { name: 'fish2', period: 100, chance: 0.6, span: 80, salt: 93, places: ['water'] };
    let together = 0;
    for (let ms = NOW; ms < NOW + 3600e3 * 6; ms += 5000) {
      const now = visitorsAt(ms, 8, [duck, fly, fish]);
      if (now.duck && now.fly) together++;
      expect(now.duck && now.fish2).toBeFalsy(); // the water has one
    }
    expect(together).toBeGreaterThan(50);
  });
});
