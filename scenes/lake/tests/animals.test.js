import { describe, expect, it } from 'vitest';
import { windowEvent } from '../../../shared/events.js';
import {
  ANIMAL_VISITORS,
  DUCKLINGS,
  WARM_SEASON,
  animalWeight,
  deerAt,
  ducksAt,
  heronAt,
} from '../game/animals.js';
import { VISITORS, SEED, visitorsNow, weightOf } from '../game/life.js';
import { WATERLINE, bankPlace } from '../layout.js';

const DRY = { precipitation: 0, storminess: 0 };
const RAIN = { precipitation: 0.6, storminess: 0.1 };
const snap = (weather, snowCover = 0) => ({ weather, snowCover });
const DAWN = { night: 0, golden: 1 };
const NOON = { night: 0, golden: 0 };
const NIGHT = { night: 1, golden: 0 };
const JULY = 196;
const JANUARY = 15;
const WIDTH = 1920;
const ground = () => 690;

/** The event of an animal with number `window`, found by looking for a window that has one. */
function eventOf(name, { nth = 0, seconds = 0 } = {}) {
  const spec = ANIMAL_VISITORS.find((v) => v.name === name);
  let found = 0;
  for (let w = 1; w < 1000; w++) {
    const event = windowEvent(SEED, spec, w, 1);
    if (!event) continue;
    if (found++ < nth) continue;
    return { ...event, seconds, x: seconds / spec.span };
  }
  throw new Error('no event');
}
const at = (event, seconds) => ({ ...event, seconds });

describe('when the animals come', () => {
  it('lists the three animals after the fish and the flock, rarer than both', () => {
    expect(VISITORS.map((v) => v.name)).toEqual(['fish', 'flock', 'heron', 'deer', 'ducks']);
    const rate = (v) => v.chance / v.period;
    for (const animal of ANIMAL_VISITORS) {
      expect(rate(animal)).toBeLessThan(rate(VISITORS[1]));
      expect(animal.span).toBeLessThan(animal.period); // a visit fits in its window
    }
  });

  it('wants the heron at dawn and dusk from spring to autumn, and never in rain, at night or over snow', () => {
    expect(animalWeight('heron', snap(DRY), DAWN, JULY)).toBeGreaterThan(1);
    expect(animalWeight('heron', snap(DRY), NOON, JULY)).toBeGreaterThan(0);
    expect(animalWeight('heron', snap(DRY), NOON, JULY)).toBeLessThan(
      animalWeight('heron', snap(DRY), DAWN, JULY) / 3,
    );
    expect(animalWeight('heron', snap(RAIN), DAWN, JULY)).toBe(0);
    expect(animalWeight('heron', snap(DRY), NIGHT, JULY)).toBe(0);
    expect(animalWeight('heron', snap(DRY, 0.8), DAWN, JULY)).toBe(0);
    expect(animalWeight('heron', snap(DRY), DAWN, JANUARY)).toBe(0);
    expect(animalWeight('heron', snap(DRY), DAWN, WARM_SEASON[0] - 1)).toBe(0);
    expect(animalWeight('heron', snap(DRY), DAWN, WARM_SEASON[1] + 1)).toBe(0);
  });

  it('wants the deer at dawn and dusk all year, never in rain or at night', () => {
    for (const days of [JANUARY, 100, JULY]) {
      expect(animalWeight('deer', snap(DRY), DAWN, days)).toBeGreaterThan(1);
    }
    expect(animalWeight('deer', snap(DRY, 0.9), DAWN, JANUARY)).toBeGreaterThan(1);
    expect(animalWeight('deer', snap(DRY), NOON, JULY)).toBeLessThan(0.5);
    expect(animalWeight('deer', snap(RAIN), DAWN, JULY)).toBe(0);
    expect(animalWeight('deer', snap(DRY), NIGHT, JULY)).toBe(0);
  });

  it('wants the ducks by day from spring to autumn, never in rain or over snow, not at night', () => {
    expect(animalWeight('ducks', snap(DRY), NOON, JULY)).toBe(1);
    expect(animalWeight('ducks', snap(RAIN), NOON, JULY)).toBe(0);
    expect(animalWeight('ducks', snap(DRY, 0.8), NOON, JULY)).toBe(0);
    expect(animalWeight('ducks', snap(DRY), NIGHT, JULY)).toBe(0);
    expect(animalWeight('ducks', snap(DRY), NOON, JANUARY)).toBe(0);
  });

  it('is reached through `weightOf`, which also gives nothing with reduced motion', () => {
    expect(weightOf('heron', snap(DRY), DAWN, false, JULY)).toBe(
      animalWeight('heron', snap(DRY), DAWN, JULY),
    );
    expect(weightOf('deer', snap(DRY), DAWN, true, JULY)).toBe(0);
    expect(weightOf('unknown', snap(DRY), DAWN, false, JULY)).toBe(0);
  });

  it('has at most one visitor at a time and finds each of the animals over a few days', () => {
    const seen = new Set();
    const start = Date.parse('2027-07-14T00:00:00-04:00');
    for (let ms = start; ms < start + 3 * 86_400_000; ms += 20_000) {
      const now = visitorsNow(ms, () => 1);
      const going = Object.entries(now).filter(([, v]) => v);
      expect(going.length).toBeLessThanOrEqual(1);
      for (const [name] of going) seen.add(name);
    }
    expect([...seen].sort()).toEqual(['deer', 'ducks', 'fish', 'flock', 'heron']);
  });
});

describe('the heron', () => {
  const event = eventOf('heron');
  it('is not there before or after its visit', () => {
    expect(heronAt(at(event, -1), WIDTH)).toBeNull();
    expect(heronAt(at(event, 150), WIDTH)).toBeNull();
  });

  it('fades in, stands in the shallows under a bank, strikes at a fish and flies off, up and smaller', () => {
    expect(heronAt(at(event, 0), WIDTH).alpha).toBe(0);
    const stands = heronAt(at(event, 10), WIDTH);
    expect(stands.alpha).toBe(1);
    expect(stands.y).toBeGreaterThan(WATERLINE);
    expect(stands.y).toBeLessThan(WATERLINE + 30);
    expect(['stand', 'dip']).toContain(stands.pose);
    const poses = new Set();
    for (let s = 5; s < 118; s += 0.2) poses.add(heronAt(at(event, s), WIDTH).pose);
    expect([...poses].sort()).toEqual(['dip', 'stand']);
    const early = heronAt(at(event, 128), WIDTH);
    const late = heronAt(at(event, 148), WIDTH);
    expect(early.pose).toMatch(/^fly/);
    expect(late.y).toBeLessThan(early.y);
    expect(late.size).toBeLessThan(early.size);
    expect(late.alpha).toBeLessThan(early.alpha);
    expect(late.flying).toBeGreaterThan(early.flying);
  });

  it('beats its wings through the three poses while it flies', () => {
    const poses = new Set();
    for (let s = 130; s < 140; s += 0.1) poses.add(heronAt(at(event, s), WIDTH).pose);
    expect([...poses].sort()).toEqual(['fly0', 'fly1', 'fly2']);
  });

  it('stands at the foot of a bank on the screen, wide or narrow', () => {
    for (const nth of [0, 1, 2, 3]) {
      const e = eventOf('heron', { nth });
      for (const width of [1440, 1920, 2520]) {
        const h = heronAt(at(e, 20), width);
        const left = bankPlace('left', 600, width);
        const right = bankPlace('right', 1560, width);
        const inLeft = h.x >= 0 && h.x <= left + 1;
        const inRight = h.x >= bankPlace('right', 1230, width) - 1 && h.x <= width;
        expect(inLeft || inRight).toBe(true);
        expect(right).toBeGreaterThan(left);
      }
    }
  });

  it('is the same at the same second, whatever came before', () => {
    expect(heronAt(at(event, 77), WIDTH)).toEqual(heronAt(at(event, 77), WIDTH));
  });
});

describe('the deer', () => {
  const event = eventOf('deer');
  it('is not there before or after its visit', () => {
    expect(deerAt(at(event, -1), WIDTH, ground)).toBeNull();
    expect(deerAt(at(event, 136), WIDTH, ground)).toBeNull();
  });

  it('comes down from the grass to the water, drinks with its head up now and then, and goes back', () => {
    const start = deerAt(at(event, 1), WIDTH, ground);
    const drinking = deerAt(at(event, 60), WIDTH, ground);
    const leaving = deerAt(at(event, 120), WIDTH, ground);
    expect(start.y).toBeLessThan(drinking.y);
    expect(drinking.y).toBe(WATERLINE - 3);
    expect(leaving.y).toBeLessThan(drinking.y);
    expect(start.size).toBeLessThan(drinking.size);
    expect(start.pose).toMatch(/^walk/);
    const poses = new Set();
    for (let s = 30; s < 100; s += 0.25) poses.add(deerAt(at(event, s), WIDTH, ground).pose);
    expect([...poses].sort()).toEqual(['drink', 'stand']);
    const walking = new Set();
    for (let s = 0; s < 20; s += 0.1) walking.add(deerAt(at(event, s), WIDTH, ground).pose);
    expect([...walking].sort()).toEqual(['walk0', 'walk1']);
  });

  it('never moves in a jump: a tenth of a second moves it a little', () => {
    let last = deerAt(at(event, 0), WIDTH, ground);
    for (let s = 0.1; s < 136; s += 0.1) {
      const now = deerAt(at(event, s), WIDTH, ground);
      expect(Math.hypot(now.x - last.x, now.y - last.y)).toBeLessThan(2);
      expect(Math.abs(now.alpha - last.alpha)).toBeLessThan(0.2);
      last = now;
    }
  });

  it('asks the ground of the bank it stands at', () => {
    const asked = [];
    deerAt(at(event, 5), WIDTH, (side, x) => (asked.push([side, x]), 690));
    expect(asked).toHaveLength(1);
    expect(['left', 'right']).toContain(asked[0][0]);
  });
});

describe('the ducks', () => {
  const event = eventOf('ducks');
  it('is not there before or after its visit', () => {
    expect(ducksAt(at(event, -1), WIDTH, JULY)).toEqual([]);
    expect(ducksAt(at(event, 220), WIDTH, JULY)).toEqual([]);
  });

  it('are two to four on the water under a bank, and swim the same way, slowly', () => {
    for (const nth of [0, 1, 2, 3, 4, 5]) {
      const e = eventOf('ducks', { nth });
      const early = ducksAt(at(e, 60), WIDTH, JANUARY);
      const later = ducksAt(at(e, 120), WIDTH, JANUARY);
      expect(early.length).toBeGreaterThanOrEqual(2);
      expect(early.length).toBeLessThanOrEqual(4);
      expect(early.every((d) => d.kind !== 'duckling')).toBe(true);
      expect(early[0].kind).toBe('hen');
      for (const d of early) {
        expect(d.y).toBeGreaterThan(WATERLINE + 15);
        expect(d.y).toBeLessThan(WATERLINE + 60);
      }
      const sign = Math.sign(later[0].x - early[0].x);
      expect(sign).not.toBe(0);
      expect(early[0].flip).toBe(sign < 0);
      expect(Math.abs(later[0].x - early[0].x) / 60).toBeLessThan(12); // units a second
    }
  });

  it('are in a file, each behind the one before, and do not stand on each other', () => {
    const list = ducksAt(at(event, 100), WIDTH, JULY);
    const sign = list[0].flip ? -1 : 1;
    for (let i = 1; i < list.length; i++) {
      expect((list[i - 1].x - list[i].x) * sign).toBeGreaterThan(14);
    }
    const adults = list.filter((d) => d.kind !== 'duckling');
    for (let i = 1; i < adults.length; i++) {
      expect(Math.abs(adults[i].x - adults[i - 1].x)).toBeGreaterThan(30);
    }
  });

  it('have ducklings in the weeks of May to July only, three to six, small, behind the grown ones', () => {
    for (const days of [DUCKLINGS[0], 170, DUCKLINGS[1]]) {
      const list = ducksAt(at(event, 100), WIDTH, days);
      const young = list.filter((d) => d.kind === 'duckling');
      expect(young.length).toBeGreaterThanOrEqual(3);
      expect(young.length).toBeLessThanOrEqual(6);
      for (const d of young) expect(d.size).toBeLessThan(0.7);
      const sign = list[0].flip ? -1 : 1;
      const lastAdult = list.filter((d) => d.kind !== 'duckling').at(-1);
      for (const d of young) expect((lastAdult.x - d.x) * sign).toBeGreaterThan(0);
    }
    for (const days of [DUCKLINGS[0] - 1, DUCKLINGS[1] + 1, JANUARY]) {
      expect(ducksAt(at(event, 100), WIDTH, days).some((d) => d.kind === 'duckling')).toBe(false);
    }
  });

  it('fade in and out at the two ends of their visit', () => {
    expect(ducksAt(at(event, 0.5), WIDTH, JULY)[0].alpha).toBeLessThan(0.1);
    expect(ducksAt(at(event, 110), WIDTH, JULY)[0].alpha).toBe(1);
    expect(ducksAt(at(event, 219.5), WIDTH, JULY)[0].alpha).toBeLessThan(0.1);
  });
});
