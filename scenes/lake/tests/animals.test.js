import { describe, expect, it } from 'vitest';
import { clash, windowEvent } from '../../../shared/events.js';
import {
  ANIMAL_VISITORS,
  CM,
  BUTTERFLIES,
  BUTTERFLY_WIND,
  DEER,
  DRAGONFLIES,
  DRAGONFLY_WIND,
  DUCKLINGS,
  DUCKS,
  GEESE,
  HERON,
  SIZE,
  animalWeight,
  butterfliesAt,
  deerAt,
  dragonfliesAt,
  nearDragonflyAt,
  farDeerAt,
  FARDEER,
  nearButterfliesAt,
  NEARWINGS,
  NEARFLY,
  ducksAt,
  geeseAt,
  heronAt,
  winterCoat,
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
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** The frames of a visit, a tenth of a second apart. */
const visit = (fn, span) => {
  const out = [];
  for (let s = 0; s < span; s += 0.1) out.push(fn(s));
  return out.filter(Boolean);
};

describe('when the animals come', () => {
  it('lists the animals after the fish and the flock, rarer than both', () => {
    expect(VISITORS.map((v) => v.name)).toEqual([
      'fish',
      'flock',
      'heron',
      'deer',
      'fardeer',
      'ducks',
      'dragonflies',
      'nearfly',
      'butterflies',
      'nearwings',
      'geese',
      'meteor',
      'flurry',
    ]);
    const rate = (v) => v.chance / v.period;
    for (const animal of ANIMAL_VISITORS) {
      expect(rate(animal)).toBeLessThan(rate(VISITORS[0])); // rarer than a fish
      expect(animal.places?.length, animal.name).toBeGreaterThan(0); // and each says where it is
      expect(animal.span).toBeLessThan(animal.period); // a visit fits in its window
    }
  });

  it('wants the heron at dawn and dusk, all year but rarer in winter, and never in rain, at night or over snow', () => {
    expect(animalWeight('heron', snap(DRY), DAWN, JULY)).toBeGreaterThan(1);
    expect(animalWeight('heron', snap(DRY), NOON, JULY)).toBeGreaterThan(0);
    expect(animalWeight('heron', snap(DRY), NOON, JULY)).toBeLessThan(
      animalWeight('heron', snap(DRY), DAWN, JULY) / 3,
    );
    expect(animalWeight('heron', snap(RAIN), DAWN, JULY)).toBe(0);
    expect(animalWeight('heron', snap(DRY), NIGHT, JULY)).toBe(0);
    expect(animalWeight('heron', snap(DRY, 0.8), DAWN, JULY)).toBe(0);
    // the great blue heron stays through the winter (the owner, 2026-12-27), but rarer
    expect(animalWeight('heron', snap(DRY), DAWN, JANUARY)).toBeGreaterThan(0.5);
    expect(animalWeight('heron', snap(DRY), DAWN, JANUARY)).toBeLessThan(
      animalWeight('heron', snap(DRY), DAWN, JULY) / 2,
    );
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

  it('wants the ducks by day, all year but rarer in winter, never in rain or over snow, not at night', () => {
    expect(animalWeight('ducks', snap(DRY), NOON, JULY)).toBe(1);
    expect(animalWeight('ducks', snap(RAIN), NOON, JULY)).toBe(0);
    expect(animalWeight('ducks', snap(DRY, 0.8), NOON, JULY)).toBe(0);
    expect(animalWeight('ducks', snap(DRY), NIGHT, JULY)).toBe(0);
    expect(animalWeight('ducks', snap(DRY), NOON, JANUARY)).toBeGreaterThan(0.3);
    expect(animalWeight('ducks', snap(DRY), NOON, JANUARY)).toBeLessThan(0.6);
    expect(animalWeight('ducks', snap(DRY), NOON, 60)).toBeLessThan(1);
  });

  it('wants the dragonflies by day from the middle of April to the middle of October, never in rain, a strong wind or at night', () => {
    const calm = (wind) => snap({ ...DRY, wind });
    expect(animalWeight('dragonflies', calm(0.2), NOON, JULY)).toBe(1);
    expect(animalWeight('dragonflies', calm(0.2), DAWN, JULY)).toBeLessThan(1);
    expect(animalWeight('dragonflies', calm(0.2), DAWN, JULY)).toBeGreaterThan(0);
    expect(animalWeight('dragonflies', calm(DRAGONFLY_WIND + 0.05), NOON, JULY)).toBe(0);
    expect(animalWeight('dragonflies', snap({ ...RAIN, wind: 0.1 }), NOON, JULY)).toBe(0);
    expect(animalWeight('dragonflies', calm(0.2), NIGHT, JULY)).toBe(0);
    expect(animalWeight('dragonflies', calm(0.2), NOON, JANUARY)).toBe(0);
    expect(animalWeight('dragonflies', calm(0.2), NOON, 100)).toBe(0); // 10 April
    expect(animalWeight('dragonflies', calm(0.2), NOON, 130)).toBeGreaterThan(0.5); // May
    expect(animalWeight('dragonflies', calm(0.2), NOON, 285)).toBeGreaterThan(0); // October
    expect(animalWeight('dragonflies', calm(0.2), NOON, 300)).toBe(0);
    expect(animalWeight('dragonflies', snap(DRY), NOON, JULY)).toBe(1); // a world with no wind in it
  });

  it('wants the butterflies by day from the end of March to the middle of October, the sunnier the more, never in rain or a strong wind', () => {
    const sky = (cloud, wind = 0.2) => snap({ ...DRY, cloud, wind });
    const MAY = 135;
    expect(animalWeight('butterflies', sky(0), NOON, MAY)).toBe(1);
    expect(animalWeight('butterflies', sky(1), NOON, MAY)).toBeLessThan(0.5);
    expect(animalWeight('butterflies', sky(1), NOON, MAY)).toBeGreaterThan(0);
    expect(animalWeight('butterflies', sky(0), DAWN, MAY)).toBeLessThan(1);
    expect(animalWeight('butterflies', sky(0, BUTTERFLY_WIND + 0.05), NOON, MAY)).toBe(0);
    expect(animalWeight('butterflies', snap({ ...RAIN, wind: 0.1 }), NOON, MAY)).toBe(0);
    expect(animalWeight('butterflies', sky(0), NIGHT, MAY)).toBe(0);
    expect(animalWeight('butterflies', sky(0), NOON, JANUARY)).toBe(0);
    expect(animalWeight('butterflies', sky(0), NOON, 80)).toBe(0); // 21 March
    expect(animalWeight('butterflies', sky(0), NOON, 250)).toBe(1); // September: the monarchs pass
    expect(animalWeight('butterflies', sky(0), NOON, 285)).toBeGreaterThan(0); // October
    expect(animalWeight('butterflies', sky(0), NOON, 296)).toBe(0);
    expect(animalWeight('butterflies', snap(DRY), NOON, JULY)).toBe(1); // a world with no cloud or wind in it
  });

  it('wants the geese by day in spring and autumn, a few in winter, none in summer, never in rain or at night', () => {
    const SPRING_DAY = 90;
    const AUTUMN_DAY = 290;
    expect(animalWeight('geese', snap(DRY), NOON, SPRING_DAY)).toBe(1);
    expect(animalWeight('geese', snap(DRY), NOON, AUTUMN_DAY)).toBe(1);
    expect(animalWeight('geese', snap(DRY), DAWN, AUTUMN_DAY)).toBe(1);
    expect(animalWeight('geese', snap(DRY), NOON, JULY)).toBe(0);
    expect(animalWeight('geese', snap(DRY), NOON, 150)).toBeLessThan(0.5); // the end of May
    expect(animalWeight('geese', snap(DRY), NOON, 230)).toBe(0); // the middle of August
    expect(animalWeight('geese', snap(DRY), NOON, 244)).toBeGreaterThan(0); // 1 September: the first come
    // a few winter on the lake (the owner, 2026-12-27)
    expect(animalWeight('geese', snap(DRY), NOON, JANUARY)).toBeGreaterThan(0.2);
    expect(animalWeight('geese', snap(DRY), NOON, JANUARY)).toBeLessThan(0.5);
    expect(animalWeight('geese', snap(RAIN), NOON, SPRING_DAY)).toBe(0);
    expect(animalWeight('geese', snap(DRY), NIGHT, SPRING_DAY)).toBe(0);
  });

  it('is reached through `weightOf`, which also gives nothing with reduced motion', () => {
    expect(weightOf('heron', snap(DRY), DAWN, false, JULY)).toBe(
      animalWeight('heron', snap(DRY), DAWN, JULY),
    );
    expect(weightOf('deer', snap(DRY), DAWN, true, JULY)).toBe(0);
    expect(weightOf('unknown', snap(DRY), DAWN, false, JULY)).toBe(0);
  });

  it('has at most one visitor in a place at a time and finds each of the animals over a few days', () => {
    const seen = new Set();
    const start = Date.parse('2027-07-14T00:00:00-04:00');
    for (let ms = start; ms < start + 3 * 86_400_000; ms += 20_000) {
      const now = visitorsNow(ms, () => 1);
      const going = Object.entries(now).filter(([, v]) => v);
      for (const [x] of going) {
        for (const [y] of going) {
          if (x < y) expect(clash(now[x], now[y]), `${x} and ${y} at ${ms}`).toBe(false);
        }
      }
      for (const [name] of going) seen.add(name);
    }
    expect([...seen].sort()).toEqual([
      'butterflies',
      'deer',
      'dragonflies',
      'ducks',
      'fardeer',
      'fish',
      'flock',
      'flurry',
      'geese',
      'heron',
      'meteor',
      'nearfly',
      'nearwings',
    ]);
  });

  it('lets two animals of different places be there together', () => {
    const start = Date.parse('2027-07-14T00:00:00-04:00');
    let together = 0;
    for (let ms = start; ms < start + 3 * 86_400_000; ms += 20_000) {
      const now = visitorsNow(ms, () => 1);
      if (now.ducks && (now.butterflies || now.dragonflies || now.deer || now.heron)) together++;
    }
    expect(together).toBeGreaterThan(5); // the ducks on the water and something on the bank
  });

  it('shows the insects while the heron stands or the deer drinks, and the two kinds together (the owner, 2026-12-27)', () => {
    const start = Date.parse('2027-07-14T00:00:00-04:00');
    const seen = { heron: 0, deer: 0, both: 0 };
    for (let ms = start; ms < start + 20 * 86_400_000; ms += 20_000) {
      const now = visitorsNow(ms, () => 1);
      const insect = now.dragonflies || now.butterflies;
      if (now.heron && insect) seen.heron++;
      if (now.deer && insect) seen.deer++;
      if (now.dragonflies && now.butterflies) seen.both++;
    }
    expect(seen.heron).toBeGreaterThan(0);
    expect(seen.deer).toBeGreaterThan(0);
    expect(seen.both).toBeGreaterThan(0);
  });
});

describe('the dragonfly of the near reeds', () => {
  const event = eventOf('nearfly');
  const tips = [0, 1, 2, 3].map((i) => ({
    side: 'right',
    x: 1700 + i * 60,
    y: 760 + (i % 2) * 40,
  }));
  const fly = (e, s, list = tips) => nearDragonflyAt(at(e, s), WIDTH, list);

  it('takes a place of its own, so it blocks nothing and nothing blocks it', () => {
    const own = ANIMAL_VISITORS.find((v) => v.name === 'nearfly');
    expect(own.places).toEqual(['corner']);
    for (const other of VISITORS.filter((v) => v.name !== 'nearfly'))
      for (const place of other.places ?? []) expect(place).not.toBe('corner');
  });

  it('is there with the others, and as often as the dragonflies of the bank: by day in their season, not at night', () => {
    const noon = { night: 0, golden: 0 };
    const calm = {
      weather: { precipitation: 0, storminess: 0, wind: 0.1, cloud: 0 },
      snowCover: 0,
    };
    expect(animalWeight('nearfly', calm, noon, 200)).toBe(
      animalWeight('dragonflies', calm, noon, 200),
    );
    expect(animalWeight('nearfly', calm, noon, 200)).toBeGreaterThan(0);
    expect(animalWeight('nearfly', calm, { night: 1, golden: 0 }, 200)).toBe(0);
    expect(animalWeight('nearfly', calm, noon, 20)).toBe(0); // January
  });

  it('is one, not there before or after its visit and not where there is nothing to perch on', () => {
    expect(fly(event, -1)).toEqual([]);
    expect(fly(event, DRAGONFLIES.span)).toEqual([]);
    expect(fly(event, 40, [])).toEqual([]);
    for (let nth = 0; nth < 10; nth++) expect(fly(eventOf('nearfly', { nth }), 40)).toHaveLength(1);
  });

  it('flies in the corner, close to the viewer and big, and never in the reflection', () => {
    const seen = new Set();
    for (let nth = 0; nth < 20; nth++) {
      const e = eventOf('nearfly', { nth });
      for (let s = 3; s < DRAGONFLIES.span - 3; s += 1.5) {
        const [f] = fly(e, s);
        seen.add(f.species);
        expect(f.mirror).toBe(0);
        expect(f.scale).toBeGreaterThan(
          dragonfliesAt(at(eventOf('dragonflies'), 40), WIDTH, [])[0]?.scale ?? 0,
        );
        const onScreen = NEARFLY.ground - f.h; // where it is drawn, down the screen
        expect(onScreen).toBeGreaterThan(Math.min(NEARFLY.lo, ...tips.map((t) => t.y)) - 60);
        expect(onScreen).toBeLessThan(NEARFLY.hi + 10);
        expect(f.x).toBeGreaterThan(1700 - 150 - 260);
        expect(f.x).toBeLessThan(WIDTH);
      }
    }
    expect([...seen].sort()).toEqual(['blue', 'red']);
  });

  it('flies higher by the lift of the corner', () => {
    const lifted = tips.map((t) => ({ ...t, y: t.y - 100 }));
    for (let s = 3; s < DRAGONFLIES.span - 3; s += 2) {
      const [low] = fly(event, s);
      const [high] = nearDragonflyAt(at(event, s), WIDTH, lifted, 100);
      expect(high.h).toBeCloseTo(low.h + 100, 6);
    }
  });

  it('perches on the tip of a cattail with its wings at rest, and darts between the stops', () => {
    let perched = 0;
    let darting = 0;
    for (let nth = 0; nth < 20; nth++) {
      const e = eventOf('nearfly', { nth });
      for (let s = 3; s < DRAGONFLIES.span - 3; s += 0.5) {
        const [f] = fly(e, s);
        if (f.settle > 0.95) {
          perched++;
          expect(
            tips.some(
              (t) =>
                Math.abs(t.x - f.x) < 1 && Math.abs(NEARFLY.ground - f.h + 0.4 * f.scale - t.y) < 1,
            ),
          ).toBe(true);
        }
        if (f.blur === 1 && f.settle === 0) darting++;
      }
    }
    expect(perched).toBeGreaterThan(0);
    expect(darting).toBeGreaterThan(0);
  });
});

describe('the geese and the places they take', () => {
  const start = Date.parse('2027-04-14T00:00:00-04:00');
  /** Each moment of 20 days (every 30 s) with a flock going on and what else is on the sky or the water then. */
  function seenWithGeese() {
    const out = { crossing: [], landing: [] };
    for (let ms = start; ms < start + 20 * 86_400_000; ms += 30_000) {
      const now = visitorsNow(ms, () => 1);
      if (!now.geese) continue;
      (now.geese.u(2) < GEESE.lands ? out.landing : out.crossing).push(now);
    }
    return out;
  }
  const { crossing, landing } = seenWithGeese();

  it('takes the sky for a flock that only crosses, the sky and the water for one that lands', () => {
    expect(crossing.length).toBeGreaterThan(20);
    expect(landing.length).toBeGreaterThan(20);
    for (const now of crossing) expect(now.geese.places).toEqual(['sky']);
    for (const now of landing) expect(now.geese.places).toEqual(['sky', 'water']);
  });

  it('lets the ducks and the jumping fish go on under a flock that only crosses, never under one that lands', () => {
    expect(crossing.some((now) => now.ducks)).toBe(true);
    expect(crossing.some((now) => now.fish)).toBe(true);
    for (const now of landing) {
      expect(now.ducks).toBeNull();
      expect(now.fish).toBeNull();
    }
  });

  it('still keeps the other things of the sky away from a crossing flock', () => {
    for (const now of crossing) {
      expect(now.flock).toBeNull();
      expect(now.flurry).toBeNull();
      expect(now.meteor).toBeNull();
    }
  });
});

describe('the heron', () => {
  const event = eventOf('heron');
  const frames = (e = event, width = WIDTH) => visit((s) => heronAt(at(e, s), width), HERON.span);

  it('is not there before or after its visit', () => {
    expect(heronAt(at(event, -1), WIDTH)).toBeNull();
    expect(heronAt(at(event, HERON.span), WIDTH)).toBeNull();
  });

  it('flies in out of the distance: far, high and small, then lower and bigger, wings beating', () => {
    const first = heronAt(at(event, 0.5), WIDTH);
    const last = heronAt(at(event, HERON.arrive - 0.5), WIDTH);
    expect(first.alpha).toBeLessThan(0.6);
    expect(first.lift).toBeGreaterThan(300);
    expect(first.open).toBe(1);
    expect(first.scale).toBeLessThan(last.scale / 1.8);
    expect(first.y).toBeLessThan(last.y - 40);
    expect(last.lift).toBeLessThan(first.lift / 4);
    const beats = new Set();
    for (let s = 1; s < HERON.arrive; s += 0.1)
      beats.add(Math.floor(heronAt(at(event, s), WIDTH).beat * 4));
    expect(beats.size).toBeGreaterThan(10);
  });

  it('lands in the shallows under a bank and folds its wings', () => {
    const down = heronAt(at(event, HERON.arrive + 3), WIDTH);
    expect(down.lift).toBe(0);
    expect(down.open).toBe(0);
    expect(down.y).toBeGreaterThan(WATERLINE + 10);
    expect(down.y).toBeLessThan(WATERLINE + 60);
    expect(down.water).toBeGreaterThan(0); // it stands in water: the legs are cut at the surface
    const folding = heronAt(at(event, HERON.arrive + 0.4), WIDTH);
    expect(folding.open).toBeGreaterThan(0);
    expect(folding.open).toBeLessThan(1);
  });

  it('wades slowly, standing still between its steps, and strikes at a fish a time or two', () => {
    const list = frames().filter((f) => f.lift === 0);
    expect(list.some((f) => f.gait === 1)).toBe(true);
    expect(list.some((f) => f.gait === 0)).toBe(true);
    expect(Math.max(...list.map((f) => f.strike))).toBeGreaterThan(0.95);
    // a strike is a few moments, not a stance: it is over in a few seconds
    const striking = list.filter((f) => f.strike > 0.5).length * 0.1;
    expect(striking).toBeGreaterThan(1);
    expect(striking).toBeLessThan(10);
    // never faster than a slow stalk (cm a second)
    let last = null;
    for (const f of list) {
      if (last && f.gait === 1) expect(Math.abs(f.walked - last.walked)).toBeLessThan(2.2);
      last = f;
    }
  });

  it('crouches, springs and flies off, up and smaller, fading out far away', () => {
    const list = frames();
    const take = list.findIndex((f) => f.crouch > 0.5);
    expect(take).toBeGreaterThan(0);
    const start = list[take + 40];
    const end = list.at(-1);
    expect(start.open).toBe(1);
    expect(start.lift).toBeGreaterThan(0);
    expect(end.lift).toBeGreaterThan(start.lift * 2);
    expect(end.scale).toBeLessThan(start.scale / 2);
    expect(end.alpha).toBeLessThan(0.1);
    expect(end.pitch).toBeGreaterThan(-0.2);
  });

  it('turns smoothly, never in a jump, and never moves in one either', () => {
    for (const nth of [0, 1, 2, 3]) {
      const list = frames(eventOf('heron', { nth }));
      for (let i = 1; i < list.length; i++) {
        expect(Math.abs(wrap(list[i].heading - list[i - 1].heading))).toBeLessThan(0.35);
        expect(Math.hypot(list[i].x - list[i - 1].x, list[i].y - list[i - 1].y)).toBeLessThan(6);
      }
    }
  });

  it('stands at the foot of the bank on the screen, wide or narrow: the lake has one bank, on the right', () => {
    for (const nth of [0, 1, 2, 3]) {
      for (const width of [1440, 1920, 2520]) {
        const e = eventOf('heron', { nth });
        const h = heronAt(at(e, HERON.arrive + 3), width);
        expect(h.x).toBeGreaterThanOrEqual(bankPlace('right', 1160, width) - 80);
        expect(h.x).toBeLessThanOrEqual(width);
      }
    }
  });

  it('is a function of the second only', () => {
    expect(heronAt(at(event, 77), WIDTH)).toEqual(heronAt(at(event, 77), WIDTH));
  });
});

describe('the deer', () => {
  const event = eventOf('deer');
  const frames = (e = event) => visit((s) => deerAt(at(e, s), WIDTH, ground), DEER.span);

  it('is not there before or after its visit', () => {
    expect(deerAt(at(event, -1), WIDTH, ground)).toBeNull();
    expect(deerAt(at(event, DEER.span), WIDTH, ground)).toBeNull();
  });

  it('comes down from the grass to the water, drinks with its head up now and then, and goes back', () => {
    const list = frames();
    const start = list[10];
    const drinking = list.filter((f) => f.lower > 0.95);
    expect(drinking.length).toBeGreaterThan(300); // a minute and more with its head down
    expect(drinking.every((f) => f.gait === 0)).toBe(true);
    expect(drinking.every((f) => f.y === WATERLINE - 3)).toBe(true);
    expect(start.y).toBeLessThan(WATERLINE - 20);
    expect(start.lower).toBe(0);
    // it lifts its head and looks round between the drinks
    const heads = list.filter((f) => f.alert > 0.9 && f.y === WATERLINE - 3);
    expect(heads.length).toBeGreaterThan(30);
    const end = list.at(-1);
    expect(end.y).toBeLessThan(WATERLINE - 20);
    expect(end.alpha).toBeLessThan(0.2);
  });

  it('walks at a walking pace and stops to stand and look', () => {
    const list = frames();
    const walking = list.filter((f) => f.gait === 1);
    expect(walking.length).toBeGreaterThan(100);
    const steps = list.slice(1).map((f, i) => f.walked - list[i].walked);
    expect(Math.max(...steps)).toBeLessThan(DEER.hurry * 0.1 + 0.01);
    expect(Math.max(...steps)).toBeGreaterThan(DEER.walk * 0.1 * 0.9);
  });

  it('faces the way it walks, and nearly towards the viewer at the water', () => {
    const list = frames();
    const mid = list.find((f) => f.gait === 1 && f.y > WATERLINE - 20);
    expect(Math.sin(mid.heading)).toBeGreaterThan(0.5); // towards the viewer: it walks down the bank
    // from the first drink to the last, head down or up: it does not turn its back between them
    const down = (f) => f.lower > 0.95;
    const atWater = list.slice(list.findIndex(down), list.findLastIndex(down) + 1);
    expect(atWater.every((f) => Math.sin(f.heading) > 0.9)).toBe(true);
    expect(Math.abs(Math.cos(atWater[0].heading))).toBeGreaterThan(0.05);
  });

  it('never moves or turns in a jump', () => {
    for (const nth of [0, 1, 2, 3]) {
      const list = frames(eventOf('deer', { nth }));
      for (let i = 1; i < list.length; i++) {
        expect(Math.hypot(list[i].x - list[i - 1].x, list[i].y - list[i - 1].y)).toBeLessThan(2);
        expect(Math.abs(wrap(list[i].heading - list[i - 1].heading))).toBeLessThan(0.3);
        expect(Math.abs(list[i].alpha - list[i - 1].alpha)).toBeLessThan(0.2);
        expect(Math.abs(list[i].lower - list[i - 1].lower)).toBeLessThan(0.2);
      }
    }
  });

  it('is about the size of a deer: 150 cm is some 60 design units', () => {
    const f = deerAt(at(event, 60), WIDTH, ground);
    expect(f.scale * 150).toBeGreaterThan(55);
    expect(f.scale * 150).toBeLessThan(75);
    expect(f.scale).toBeCloseTo(CM * SIZE.deer * (f.scale / (CM * SIZE.deer)), 6);
  });

  it('has a reflection only where it is at the water', () => {
    const list = frames();
    expect(list[10].mirror).toBe(0);
    expect(Math.max(...list.map((f) => f.mirror))).toBe(1);
  });

  it('wears the coat of the season, and a buck has antlers only in the cold months', () => {
    expect(winterCoat(JULY)).toBe(0);
    expect(winterCoat(JANUARY)).toBe(1);
    expect(winterCoat(100)).toBeGreaterThan(0);
    expect(winterCoat(100)).toBeLessThan(1);
    expect(winterCoat(285)).toBeGreaterThan(0);
    expect(winterCoat(285)).toBeLessThan(1);
    let bucks = 0;
    for (let nth = 0; nth < 40; nth++) {
      const e = eventOf('deer', { nth });
      expect(deerAt(at(e, 60), WIDTH, ground, 0).buck).toBe(false);
      bucks += deerAt(at(e, 60), WIDTH, ground, 1).buck ? 1 : 0;
    }
    expect(bucks).toBeGreaterThan(3);
    expect(bucks).toBeLessThan(25);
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
    expect(ducksAt(at(event, DUCKS.span), WIDTH, JULY)).toEqual([]);
  });

  it('swim anywhere on the open water: on the left half of the lake as well as on the right', () => {
    const xs = [];
    for (let nth = 0; nth < 30; nth++) {
      for (const d of ducksAt(at(eventOf('ducks', { nth }), 60), WIDTH, JULY)) xs.push(d.x);
    }
    expect(Math.min(...xs)).toBeLessThan(WIDTH * 0.25);
    expect(Math.max(...xs)).toBeGreaterThan(WIDTH * 0.75);
    expect(xs.every((x) => x > 0 && x < WIDTH)).toBe(true);
  });

  it('are two to four on the water, the first a hen', () => {
    for (const nth of [0, 1, 2, 3, 4, 5]) {
      const e = eventOf('ducks', { nth });
      const list = ducksAt(at(e, 60), WIDTH, JANUARY);
      expect(list.length).toBeGreaterThanOrEqual(2);
      expect(list.length).toBeLessThanOrEqual(4);
      expect(list[0].kind).toBe('hen');
      for (const d of list) {
        expect(d.y).toBeGreaterThan(WATERLINE + 20);
        expect(d.y).toBeLessThan(WATERLINE + 90);
        expect(d.water).toBe(0);
      }
    }
  });

  it('swim in a file over the same line, each where the one before it was a moment ago', () => {
    const list = ducksAt(at(event, 100), WIDTH, JULY);
    const later = ducksAt(at(event, 100 + DUCKS.follow), WIDTH, JULY);
    // the second duck is, DUCKS.follow seconds later, where the first is now
    expect(later[1].x).toBeCloseTo(list[0].x, 6);
    expect(later[1].y).toBeCloseTo(list[0].y, 6);
    expect(later[1].heading).toBeCloseTo(list[0].heading, 2);
  });

  it('turn about on the water: over a lap they face every way, and never turn in a jump', () => {
    const heads = [];
    let last = null;
    for (let s = 20; s < 20 + 96; s += 0.1) {
      const d = ducksAt(at(event, s), WIDTH, JANUARY)[0];
      heads.push(d.heading);
      if (last !== null) expect(Math.abs(wrap(d.heading - last))).toBeLessThan(0.12);
      last = d.heading;
    }
    const facing = (lo, hi) => heads.some((h) => Math.cos(h) > lo && Math.cos(h) < hi);
    expect(facing(0.8, 1.01)).toBe(true); // to the right
    expect(facing(-1.01, -0.8)).toBe(true); // to the left
    expect(heads.some((h) => Math.sin(h) > 0.2)).toBe(true); // towards the viewer
    expect(heads.some((h) => Math.sin(h) < -0.2)).toBe(true); // and away
  });

  it('swim slowly: a few tens of centimetres a second', () => {
    let last = ducksAt(at(event, 20), WIDTH, JANUARY)[0];
    for (let s = 20.1; s < 120; s += 0.1) {
      const d = ducksAt(at(event, s), WIDTH, JANUARY)[0];
      expect(Math.hypot(d.x - last.x, d.y - last.y) / 0.1 / (CM * SIZE.hen)).toBeLessThan(45);
      last = d;
    }
  });

  it('tip their heads under the water now and then, one at a time', () => {
    let dabbling = 0;
    for (let s = 0; s < 200; s += 0.1) {
      const list = ducksAt(at(event, s), WIDTH, JANUARY);
      dabbling += list.some((d) => d.dabble > 0.5) ? 1 : 0;
    }
    expect(dabbling).toBeGreaterThan(30);
    expect(dabbling).toBeLessThan(900);
  });

  it('have ducklings in the weeks of May to July only, three to six, small, behind the grown ones', () => {
    for (const days of [DUCKLINGS[0], 170, DUCKLINGS[1]]) {
      const list = ducksAt(at(event, 100), WIDTH, days);
      const young = list.filter((d) => d.kind === 'duckling');
      expect(young.length).toBeGreaterThanOrEqual(3);
      expect(young.length).toBeLessThanOrEqual(6);
      const hen = list[0];
      for (const d of young) expect(d.scale).toBeLessThan(hen.scale * 1.4);
      // they come after the grown ones in the file: they are where a grown one was
      const later = ducksAt(at(event, 100 + 20), WIDTH, days);
      expect(later.filter((d) => d.kind !== 'duckling').length).toBe(list.length - young.length);
    }
    for (const days of [DUCKLINGS[0] - 1, DUCKLINGS[1] + 1, JANUARY]) {
      expect(ducksAt(at(event, 100), WIDTH, days).some((d) => d.kind === 'duckling')).toBe(false);
    }
  });

  it('are made bigger than life, and the ducklings more so, to be seen from across the lake', () => {
    expect(SIZE.hen).toBeGreaterThan(1);
    expect(SIZE.duckling).toBeGreaterThan(SIZE.hen);
    const list = ducksAt(at(event, 100), WIDTH, JULY);
    const hen = list.find((d) => d.kind === 'hen');
    expect(hen.scale / CM).toBeGreaterThan(SIZE.hen * 0.9);
  });

  it('fade in and out at the two ends of their visit', () => {
    expect(ducksAt(at(event, 0.5), WIDTH, JULY)[0].alpha).toBeLessThan(0.1);
    expect(ducksAt(at(event, 110), WIDTH, JULY)[0].alpha).toBe(1);
    expect(ducksAt(at(event, DUCKS.span - 0.5), WIDTH, JULY)[0].alpha).toBeLessThan(0.1);
  });
});

describe('the dragonflies', () => {
  const event = eventOf('dragonflies');
  // the tops of reeds along the tip of the left bank, and of the right one
  const perches = [
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ side: 'left', x: 440 + i * 18, y: 664 + (i % 3) * 4 })),
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ side: 'right', x: 1400 + i * 18, y: 664 + (i % 3) * 4 })),
  ];
  const flies = (e, s, list = perches) => dragonfliesAt(at(e, s), WIDTH, list);

  it('is not there before or after its visit', () => {
    expect(flies(event, -1)).toEqual([]);
    expect(flies(event, DRAGONFLIES.span)).toEqual([]);
  });

  it('is one to three, blue darners and red skimmers, over the reeds of one bank', () => {
    const counts = new Set();
    const species = new Set();
    for (let nth = 0; nth < 40; nth++) {
      const e = eventOf('dragonflies', { nth });
      const list = flies(e, 40);
      counts.add(list.length);
      for (const f of list) species.add(f.species);
      for (const f of list) {
        // the lake has one bank, on the right: they come to its reeds
        expect(f.x).toBeGreaterThan(1250);
        expect(f.x).toBeLessThan(1560);
      }
    }
    expect([...counts].sort()).toEqual([1, 2, 3]);
    expect([...species].sort()).toEqual(['blue', 'red']);
  });

  it('hovers and darts over the water just in front of the reeds, never far from the shore', () => {
    for (const f of visit((s) => flies(event, s)[0], DRAGONFLIES.span)) {
      expect(f.y).toBeGreaterThanOrEqual(WATERLINE - 1);
      expect(f.y).toBeLessThan(WATERLINE + 50);
      expect(f.lift).toBeGreaterThan(0);
      expect(f.lift * f.scale).toBeLessThan(90); // never high above the reeds
      expect(f.water).toBe(0);
    }
  });

  it('never moves or turns in a jump, and stays within the speed of a dart', () => {
    const most = { ground: 0, heading: 0, lift: 0 };
    const step = 1 / 15;
    for (let nth = 0; nth < 12; nth++) {
      const e = eventOf('dragonflies', { nth });
      for (let k = 0; k < e.u(1) * 3 + 1; k++) {
        let before = null;
        for (let s = 0; s < DRAGONFLIES.span; s += step) {
          const f = flies(e, s)[k];
          if (!f) continue;
          if (before) {
            most.ground = Math.max(most.ground, Math.hypot(f.x - before.x, f.y - before.y));
            most.heading = Math.max(most.heading, Math.abs(wrap(f.heading - before.heading)));
            most.lift = Math.max(most.lift, Math.abs(f.lift - before.lift) * f.scale);
          }
          before = f;
        }
      }
    }
    expect(most.ground).toBeLessThan(DRAGONFLIES.speed * 1.6 * step + 1);
    expect(most.heading).toBeLessThan(0.6);
    expect(most.lift).toBeLessThan(DRAGONFLIES.speed * 1.6 * step + 1);
  });

  it('perches on the top of a reed, wings flat and still, and the thorax over that reed', () => {
    let perched = 0;
    for (let nth = 0; nth < 12; nth++) {
      const e = eventOf('dragonflies', { nth });
      for (let s = 0; s < DRAGONFLIES.span; s += 0.5) {
        for (const f of flies(e, s)) {
          if (f.settle < 0.99) continue;
          perched++;
          expect(f.blur).toBeLessThan(0.02);
          const top = f.y - f.lift * f.scale; // where the thorax is on the screen
          expect(perches.some((p) => Math.abs(p.x - f.x) < 0.5 && Math.abs(p.y - top) < 3)).toBe(
            true,
          );
        }
      }
    }
    expect(perched).toBeGreaterThan(10);
  });

  it('beats its wings as a fan in the air and keeps them still when it perches', () => {
    const air = visit((s) => flies(event, s)[0], DRAGONFLIES.span).filter((f) => f.settle === 0);
    expect(air.length).toBeGreaterThan(100);
    for (const f of air) expect(f.blur).toBe(1);
  });

  it('dips its tail in the water now and then: low, nose up, tail bent down', () => {
    let dips = 0;
    for (let nth = 0; nth < 12; nth++) {
      const e = eventOf('dragonflies', { nth });
      for (let s = 0; s < DRAGONFLIES.span; s += 0.5) {
        for (const f of flies(e, s)) {
          if (f.curl > 0.5) {
            dips++;
            expect(f.pitch).toBeGreaterThan(0.5);
            expect(f.lift).toBeLessThan(8);
          }
        }
      }
    }
    expect(dips).toBeGreaterThan(0);
  });

  it('is made bigger than life, but smaller than a reed is tall: a darner is about 15 units long', () => {
    expect(SIZE.dragonfly).toBeGreaterThan(SIZE.hen);
    const f = flies(event, 40)[0];
    expect(f.scale / CM).toBeCloseTo(SIZE.dragonfly);
    const darner = 8.6 * f.scale;
    expect(darner).toBeGreaterThan(12);
    expect(darner).toBeLessThan(18);
  });

  it('flies in from over the water and out again, fading at both ends', () => {
    expect(flies(event, 0.3)[0].alpha).toBeLessThan(0.1);
    expect(flies(event, 40)[0].alpha).toBe(1);
    expect(flies(event, DRAGONFLIES.span - 0.3)[0].alpha).toBeLessThan(0.1);
  });

  it('finds a place with no reed to perch on, and is a function of the second only', () => {
    const bare = flies(event, 40, []);
    expect(bare.length).toBeGreaterThan(0);
    for (const f of bare) expect(f.settle).toBe(0);
    expect(flies(event, 33.3)).toEqual(flies(event, 33.3));
  });
});

describe('the butterflies', () => {
  const event = eventOf('butterflies');
  // the tops of flowers and of tall grass along each bank (design units): `flower` where a butterfly can sip
  const spots = [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
      side: 'left',
      x: 60 + i * 55,
      y: 640 + (i % 3) * 12,
      flower: i % 3 !== 2,
    })),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
      side: 'right',
      x: 1500 + i * 55,
      y: 640 + (i % 3) * 12,
      flower: i % 3 !== 2,
    })),
  ];
  const flutter = (e, s, list = spots) => butterfliesAt(at(e, s), WIDTH, list);

  it('is not there before or after its visit, nor where there is nothing to land on', () => {
    expect(flutter(event, -1)).toEqual([]);
    expect(flutter(event, BUTTERFLIES.span)).toEqual([]);
    expect(flutter(event, 40, [])).toEqual([]);
  });

  it('is one to three, monarchs and sulphurs, over the flowers of one bank', () => {
    const counts = new Set();
    const species = new Set();
    for (let nth = 0; nth < 40; nth++) {
      const e = eventOf('butterflies', { nth });
      const list = flutter(e, 50);
      counts.add(list.length);
      for (const f of list) species.add(f.species);
    }
    expect([...counts].sort()).toEqual([1, 2, 3]);
    expect([...species].sort()).toEqual(['monarch', 'sulphur']);
    const left = event.u(0) < 0.5;
    for (let s = 0; s < BUTTERFLIES.span; s += 0.5) {
      for (const f of flutter(event, s)) {
        // over the bank it came to, or out over the water on its way in and out
        expect(left ? f.x : WIDTH - f.x).toBeGreaterThan(-5);
      }
    }
  });

  it('never moves or turns in a jump, and flies at a slow pace', () => {
    const most = { ground: 0, heading: 0, fold: 0, stroke: 0 };
    const step = 1 / 15;
    for (let nth = 0; nth < 12; nth++) {
      const e = eventOf('butterflies', { nth });
      for (let k = 0; k < 3; k++) {
        let before = null;
        for (let s = 0; s < BUTTERFLIES.span; s += step) {
          const f = flutter(e, s)[k];
          if (!f) continue;
          if (before) {
            most.ground = Math.max(most.ground, Math.hypot(f.x - before.x, f.y - before.y));
            most.heading = Math.max(most.heading, Math.abs(wrap(f.heading - before.heading)));
            most.fold = Math.max(most.fold, Math.abs(f.fold - before.fold));
            most.stroke = Math.max(most.stroke, Math.abs(f.stroke - before.stroke));
          }
          before = f;
        }
      }
    }
    expect(most.ground).toBeLessThan(BUTTERFLIES.speed * 4 * step + 3); // it leaves faster than it strolls
    expect(most.heading).toBeLessThan(0.5);
    expect(most.fold).toBeLessThan(0.2);
    expect(most.stroke).toBeLessThan(0.35);
  });

  it('lands on an open flower, wings half open, and sips with the proboscis down', () => {
    let sips = 0;
    for (let nth = 0; nth < 12; nth++) {
      const e = eventOf('butterflies', { nth });
      for (let s = 0; s < BUTTERFLIES.span; s += 0.5) {
        for (const f of flutter(e, s)) {
          if (f.feed < 0.99) continue;
          sips++;
          expect(f.stroke).toBe(0);
          expect(f.fold).toBeGreaterThan(0.1);
          expect(f.fold).toBeLessThan(0.95);
          // its feet are on the top of a flower
          const feet = f.y + 0.5 * f.scale * (f.species === 'monarch' ? 1 : 0.62);
          expect(
            spots.some((p) => p.flower && Math.abs(p.x - f.x) < 0.5 && Math.abs(p.y - feet) < 0.8),
          ).toBe(true);
        }
      }
    }
    expect(sips).toBeGreaterThan(5);
  });

  it('rests with the wings shut or basks with them spread on the tall grass, and beats them in the air', () => {
    const seen = { shut: 0, bask: 0, air: 0 };
    for (let nth = 0; nth < 16; nth++) {
      const e = eventOf('butterflies', { nth });
      for (let s = 0; s < BUTTERFLIES.span; s += 0.5) {
        for (const f of flutter(e, s)) {
          if (f.fold > 0.99) seen.shut++;
          else if (f.stroke === 0 && f.feed === 0 && f.fold === 0) seen.bask++;
          else if (f.stroke > 0.5) seen.air++;
          expect(f.feed === 0 || f.fold < 0.95).toBe(true);
        }
      }
    }
    expect(seen.shut).toBeGreaterThan(5);
    expect(seen.bask).toBeGreaterThan(5);
    expect(seen.air).toBeGreaterThan(200);
  });

  it('is made bigger than life: a monarch is about 16 units across, a sulphur about 10', () => {
    expect(SIZE.butterfly).toBeGreaterThan(SIZE.hen);
    const f = flutter(event, 50)[0];
    expect(f.scale / CM).toBeCloseTo(SIZE.butterfly);
    expect(9 * f.scale).toBeGreaterThan(13);
    expect(9 * f.scale).toBeLessThan(19);
  });

  it('flies in from over the water and out again, fading at both ends, and is a function of the second only', () => {
    expect(flutter(event, 0.3)[0].alpha).toBeLessThan(0.1);
    expect(flutter(event, 50)[0].alpha).toBe(1);
    expect(flutter(event, BUTTERFLIES.span - 0.3)[0].alpha).toBeLessThan(0.1);
    expect(flutter(event, 33.3)).toEqual(flutter(event, 33.3));
  });
});

describe('the geese', () => {
  /** The first event of the geese that crosses (`lands` false) or that lands. */
  const geese = (lands, nth = 0) => {
    let found = 0;
    for (let k = 0; k < 400; k++) {
      const e = eventOf('geese', { nth: k });
      if (e.u(2) < GEESE.lands !== lands) continue;
      if (found++ === nth) return e;
    }
    throw new Error('none');
  };
  const flock = (e, s, width = WIDTH) => geeseAt(at(e, s), width);
  const end = (e) => {
    let last = 0;
    for (let s = 0; s < GEESE.span; s += 0.5) if (flock(e, s).length) last = s;
    return last;
  };

  it('is not there before or after its visit', () => {
    for (const lands of [false, true]) {
      const e = geese(lands);
      expect(flock(e, -1)).toEqual([]);
      expect(flock(e, GEESE.span)).toEqual([]);
      expect(flock(e, 1).length).toBeGreaterThan(2);
    }
  });

  it('is one flock in three that comes down, the others cross', () => {
    let lands = 0;
    const all = 90;
    for (let k = 0; k < all; k++) if (eventOf('geese', { nth: k }).u(2) < GEESE.lands) lands++;
    expect(lands).toBeGreaterThan(all * 0.2);
    expect(lands).toBeLessThan(all * 0.48);
  });

  it('crosses the sky in a V of five to nine, high up, from beyond one edge to beyond the other', () => {
    const sizes = new Set();
    for (let nth = 0; nth < 30; nth++) {
      const e = geese(false, nth);
      const first = flock(e, 0.5);
      sizes.add(first.length);
      expect(first.length).toBeGreaterThanOrEqual(5);
      expect(first.length).toBeLessThanOrEqual(9);
      const dir = Math.cos(first[0].heading) > 0 ? 1 : -1;
      const early = flock(e, 0);
      expect(early.every((g) => (dir > 0 ? g.x < -50 : g.x > WIDTH + 50))).toBe(true);
      const mid = flock(e, end(e) / 2);
      for (const g of mid) {
        expect(g.y).toBeLessThan(WATERLINE - 250); // up in the sky
        expect(g.y).toBeGreaterThan(20);
        expect(g.water).toBeUndefined(); // nowhere near the water: no cut, no reflection
        expect(g.open).toBe(1);
        expect(g.lift).toBeUndefined();
      }
      // the leader is the front of the V, each pair behind it, one on either side
      const [leader, ...rest] = mid;
      for (const g of rest) expect(dir * (g.x - leader.x)).toBeLessThan(0);
      expect(Math.min(...rest.map((g) => g.y)) < leader.y).toBe(true);
      expect(Math.max(...rest.map((g) => g.y)) > leader.y).toBe(true);
      const last = flock(e, end(e));
      expect(last.length).toBeGreaterThan(0);
      expect(last.every((g) => (dir > 0 ? g.x > WIDTH - 200 : g.x < 200))).toBe(true);
    }
    expect(sizes.size).toBeGreaterThan(2);
  });

  it('is on the screen for as long as it takes to cross, and leaves it before the visit ends', () => {
    for (let nth = 0; nth < 10; nth++) {
      const e = geese(false, nth);
      expect(end(e)).toBeGreaterThan(30);
      expect(end(e)).toBeLessThan(GEESE.span);
      const gone = flock(e, end(e) + 0.5);
      expect(gone).toEqual([]);
    }
  });

  it('fades a flock that lands before the visit ends, also on a very wide screen', () => {
    const wide = 3413; // 32:9, in design units
    let seen = 0;
    for (let nth = 0; nth < 30; nth++) {
      const e = geese(true, nth);
      const last = flock(e, GEESE.span - 0.05, wide);
      expect(last.every((g) => g.alpha < 0.01 || g.x < 0 || g.x > wide)).toBe(true);
      expect(flock(e, GEESE.span - GEESE.fade - 1, wide).every((g) => g.alpha === 1)).toBe(true);
      seen += last.filter((g) => g.x > 0 && g.x < wide).length;
    }
    expect(seen).toBeGreaterThan(0); // some are still over the screen: the fade is what hides them
  });

  it('beats the wings of each goose a little behind the one before it, and keeps no still frame', () => {
    const e = geese(false);
    const a = flock(e, 10);
    const b = flock(e, 10.1);
    expect(a[0].beat).not.toBe(a[a.length - 1].beat);
    for (let i = 0; i < a.length; i++) {
      expect(b[i].beat).toBeGreaterThan(a[i].beat);
      expect(a[i].stroke).toBe(1);
    }
    expect(a[1].beat).toBeLessThan(a[0].beat);
    expect(a[3].beat).toBeLessThan(a[1].beat);
  });

  it('moves smoothly: no jump of a goose from one tenth of a second to the next', () => {
    const most = { ground: 0, scale: 0, heading: 0 };
    for (const lands of [false, true]) {
      for (let nth = 0; nth < 6; nth++) {
        const e = geese(lands, nth);
        let before = flock(e, 0);
        for (let s = 0.1; s < GEESE.span; s += 0.1) {
          const now = flock(e, s);
          if (now.length && before.length === now.length) {
            for (let i = 0; i < now.length; i++) {
              most.ground = Math.max(
                most.ground,
                Math.hypot(now[i].x - before[i].x, now[i].y - before[i].y),
              );
              most.scale = Math.max(most.scale, Math.abs(now[i].scale - before[i].scale));
              most.heading = Math.max(
                most.heading,
                Math.abs(wrap(now[i].heading - before[i].heading)),
              );
            }
          }
          before = now;
        }
      }
    }
    expect(most.ground).toBeLessThan(15);
    expect(most.scale).toBeLessThan(0.02);
    expect(most.heading).toBeLessThan(0.35);
  });

  it('comes down on the water: three to five, a glide in with the wings cupped and the feet forward, then afloat', () => {
    for (let nth = 0; nth < 20; nth++) {
      const e = geese(true, nth);
      const start = flock(e, 1);
      expect(start.length).toBeGreaterThanOrEqual(3);
      expect(start.length).toBeLessThanOrEqual(5);
      const sky = flock(e, 1);
      for (const g of sky) expect(g.lift).toBeGreaterThan(1200);
      // the last moments before the touch-down: low, the wings cupped, the feet hanging, the nose up
      const flare = flock(e, GEESE.come - 0.8)[0];
      expect(flare.lift).toBeLessThan(40);
      expect(flare.cup).toBeGreaterThan(0.8);
      expect(flare.dangle).toBeGreaterThan(0.8);
      expect(flare.pitch).toBeGreaterThan(0.25);
      // afloat: the wings in, down in the water, a neck that is not stretched out
      const afloat = flock(e, 70);
      expect(afloat.length).toBe(start.length);
      for (const g of afloat) {
        expect(g.lift).toBe(0);
        expect(g.float).toBeCloseTo(30, 3);
        expect(g.open).toBe(0);
        expect(g.water).toBe(0);
        expect(g.mirror).toBe(1);
        expect(g.y).toBeGreaterThan(WATERLINE + 60);
        expect(g.y).toBeLessThan(WATERLINE + 260);
        expect(g.x).toBeGreaterThan(150);
        expect(g.x).toBeLessThan(WIDTH - 150);
      }
    }
  });

  it('is bigger on the water, near, than in the sky, far, and a goose is bigger than a hen', () => {
    const e = geese(true);
    const sky = flock(e, 1)[0].scale;
    const water = flock(e, 70)[0].scale;
    expect(water).toBeGreaterThan(sky * 1.4);
    expect(water * 100).toBeGreaterThan(SIZE.hen * CM * 55 * 1.5); // 100 cm of a goose, 55 of a hen
    expect(sky).toBeCloseTo(GEESE.sky, 2);
  });

  it('floats for a good while, turning and looking up now and then, and not standing still', () => {
    const e = geese(true);
    const at50 = flock(e, 50)[0];
    const at100 = flock(e, 100)[0];
    expect(Math.hypot(at100.x - at50.x, at100.y - at50.y)).toBeGreaterThan(8);
    let up = 0;
    let headings = 0;
    for (let s = 30; s < 140; s += 0.5) {
      const g = flock(e, s)[0];
      if (g.alert > 0.5) up++;
      headings = Math.max(headings, Math.abs(wrap(g.heading - flock(e, 30)[0].heading)));
    }
    expect(up).toBeGreaterThan(2);
    expect(headings).toBeGreaterThan(0.5);
  });

  it('runs along the water one after another, climbs away, and is gone from the screen by the end', () => {
    for (let nth = 0; nth < 20; nth++) {
      const e = geese(true, nth);
      const n = flock(e, 1).length;
      const before = flock(e, GEESE.off - 3);
      const mid = flock(e, GEESE.off + 14);
      // the leader goes first: a moment in, it is up in the air and the last goose is still on the water or just starting
      expect(mid[0].lift).toBeGreaterThan(mid[n - 1].lift);
      expect(before.every((g) => g.lift === 0)).toBe(true);
      const late = flock(e, GEESE.span - 0.1);
      expect(late.length).toBe(n);
      expect(late.every((g) => g.x < -40 || g.x > WIDTH + 40)).toBe(true);
      // the run: wings out and beating hard, the neck stretched
      const run = flock(e, GEESE.off + 12 + 0.5 * n)[0];
      expect(run.open).toBe(1);
      expect(run.stroke).toBe(1);
    }
  });

  it('rises smaller and higher as it leaves, and its reflection fades as it goes up', () => {
    const e = geese(true);
    const run = flock(e, GEESE.off + 4)[0];
    const gone = flock(e, GEESE.off + 30)[0];
    expect(run.mirror).toBeGreaterThan(0.5);
    expect(gone.mirror).toBe(0);
    expect(gone.scale).toBeLessThan(run.scale);
    expect(gone.lift).toBeGreaterThan(1000);
  });

  it('reads a narrow and a wide screen alike: it starts and ends beyond the edges', () => {
    for (const width of [1440, 2520]) {
      const e = geese(false);
      const dir = Math.cos(flock(e, 0.5, width)[0].heading) > 0 ? 1 : -1;
      for (const g of flock(e, 0, width)) expect(dir > 0 ? g.x < -50 : g.x > width + 50).toBe(true);
      for (let s = 0; s < GEESE.span; s += 0.5) {
        for (const g of flock(e, s, width)) {
          expect(Number.isFinite(g.x + g.y + g.scale + g.beat + g.heading)).toBe(true);
        }
      }
    }
  });
});

// The butterflies close to the viewer, over the flowers of the near corner (DEC-236).
describe('the butterflies of the near corner', () => {
  const spots = [
    { x: 1700, y: 950, flower: true },
    { x: 1800, y: 900, flower: true },
    { x: 1870, y: 890, flower: true },
  ];
  const all = () =>
    Array.from({ length: 12 }, (_, nth) => eventOf('nearwings', { nth })).map((e) =>
      [5, 20, 40, 60, 80, 95].flatMap((seconds) => nearButterfliesAt({ ...e, seconds }, spots)),
    );

  it('has one or two, much larger than the far ones, with no reflection', () => {
    for (const frames of all()) {
      expect(frames.length).toBeGreaterThan(0);
      expect(frames.length).toBeLessThanOrEqual(12);
      for (const f of frames) {
        expect(f.scale).toBeCloseTo(CM * SIZE.nearwings, 6);
        expect(f.mirror).toBe(0);
        expect([f.x, f.y].every(Number.isFinite)).toBe(true);
      }
    }
  });

  it('stays about the flowers, and comes and goes over the water to their left', () => {
    for (const f of all().flat()) {
      expect(f.x).toBeGreaterThan(1700 - 250 * NEARWINGS.reach);
      expect(f.x).toBeLessThan(1870 + 40 * NEARWINGS.reach + 20);
      expect(f.y).toBeGreaterThan(890 - 120 * NEARWINGS.reach);
      expect(f.y).toBeLessThan(960);
    }
  });

  it('does not come where no flower is out, nor before or after its visit', () => {
    const e = eventOf('nearwings');
    expect(nearButterfliesAt({ ...e, seconds: 20 }, [])).toEqual([]);
    expect(nearButterfliesAt({ ...e, seconds: -1 }, spots)).toEqual([]);
    expect(nearButterfliesAt({ ...e, seconds: 101 }, spots)).toEqual([]);
  });

  it('keeps the year and the weather of the butterflies', () => {
    for (const days of [20, 90, 200, 330]) {
      const fair = snap({ ...DRY, wind: 0.1 });
      expect(animalWeight('nearwings', fair, NOON, days)).toBe(
        animalWeight('butterflies', fair, NOON, days),
      );
    }
  });
});

// The does of the far shore (DEC-237).
describe('the does of the far shore', () => {
  const visits = () => Array.from({ length: 12 }, (_, nth) => eventOf('fardeer', { nth }));
  const frames = (e, width = 1920) =>
    Array.from({ length: FARDEER.span }, (_, seconds) => farDeerAt({ ...e, seconds }, width));

  it('are one or two, half the size of the near deer, on the strip of the far shore', () => {
    const counts = new Set();
    for (const e of visits()) {
      const all = frames(e);
      counts.add(Math.max(...all.map((f) => f.length)));
      for (const doe of all.flat()) {
        expect(doe.scale).toBeCloseTo(CM * FARDEER.size, 6);
        expect(doe.y).toBeGreaterThanOrEqual(679);
        expect(doe.y).toBeLessThanOrEqual(700);
        expect(doe.buck).toBe(false);
      }
    }
    expect([...counts].sort()).toEqual([1, 2]);
  });

  it('put their heads down at the water only facing the lake, never sideways', () => {
    for (const e of visits()) {
      for (const doe of frames(e).flat()) {
        if (doe.mode !== 'drink' || doe.lower < 0.5) continue;
        expect(doe.y).toBeCloseTo(699, 0);
        expect(Math.sin(doe.heading)).toBeGreaterThan(0.75); // toward the viewer, where the water is
      }
    }
  });

  it('graze on the grass, and take the drinking pose only at the water', () => {
    let grazed = 0;
    for (const e of visits()) {
      for (const doe of frames(e).flat()) {
        if (doe.mode === 'graze' && doe.graze > 0.9) {
          grazed++;
          expect(doe.lower).toBe(0);
          expect(doe.y).toBeLessThan(695);
        }
        if (doe.lower > 0) expect(doe.graze).toBe(0);
        if (doe.mode !== 'graze') expect(doe.graze).toBe(0);
        if (doe.mode !== 'drink') expect(doe.lower).toBe(0);
      }
    }
    expect(grazed).toBeGreaterThan(20);
  });

  it('come out of the trees, drink, and are gone again before the window ends', () => {
    for (const e of visits()) {
      const all = frames(e);
      expect(all[1][0].alpha).toBeLessThan(0.3);
      expect(all[1][0].y).toBeLessThan(682);
      expect(all.flat().some((d) => d.mode === 'drink')).toBe(true);
      expect(all[FARDEER.span - 1]).toEqual([]);
    }
  });

  it('are each back among the trees when they are last seen', () => {
    for (let nth = 0; nth < 40; nth++) {
      const last = new Map(); // by the doe's own number: its last frame
      for (const doe of frames(eventOf('fardeer', { nth })).flat()) last.set(doe.salt, doe);
      for (const doe of last.values()) expect(doe.y).toBeLessThan(682);
    }
  });

  it('keep clear of the bank on a narrow screen, and reflect only near the water', () => {
    for (const e of visits()) {
      for (const doe of frames(e, 1440).flat()) {
        expect(doe.x).toBeGreaterThan(250);
        expect(doe.x).toBeLessThan(1000);
        if (doe.y < 690) expect(doe.mirror).toBe(0);
      }
    }
  });

  it('keep the year and the hours of the deer, and are not there outside their visit', () => {
    const fair = snap({ ...DRY });
    for (const days of [20, 100, 200, 320]) {
      expect(animalWeight('fardeer', fair, DAWN, days)).toBe(
        animalWeight('deer', fair, DAWN, days),
      );
    }
    const e = eventOf('fardeer');
    expect(farDeerAt({ ...e, seconds: -1 }, 1920)).toEqual([]);
    expect(farDeerAt({ ...e, seconds: FARDEER.span }, 1920)).toEqual([]);
  });
});
