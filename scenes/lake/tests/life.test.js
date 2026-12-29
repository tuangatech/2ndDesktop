import { describe, expect, it } from 'vitest';
import { windowEvent } from '../../../shared/events.js';
import { KIND } from '../../../shared/falling.js';
import { MAX_AMPLITUDE } from '../game/water.js';
import {
  CROWN,
  FIREFLIES,
  GLINT_CAP,
  JUMP,
  RING_CAP,
  RISE,
  ANIMAL_ODDS,
  SEED,
  VISITORS,
  cloudsAt,
  depthOf,
  driftAt,
  fallingOf,
  firefliesAt,
  fireflyAt,
  FISH_MARGIN,
  fishAt,
  flockAt,
  glintAt,
  hazeTint,
  keptWeights,
  lightTint,
  mistAt,
  oddsOf,
  rainRings,
  rainRingsFor,
  rippleOf,
  skyFallAt,
  swayAt,
  treeFallAt,
  visitorsNow,
  weightOf,
} from '../game/life.js';
import { DESIGN, FAR_SHORE, WATERLINE } from '../layout.js';

const NOW = Date.parse('2027-07-15T10:00:00-04:00');
const CLEAR = {
  kind: 'clear',
  cloud: 0.05,
  precipitation: 0,
  snowShare: 0,
  fog: 0,
  wind: 0.25,
  storminess: 0,
};
const RAIN = {
  kind: 'rain',
  cloud: 0.95,
  precipitation: 0.6,
  snowShare: 0,
  fog: 0.1,
  wind: 0.45,
  storminess: 0.1,
};
const SNOW = { ...RAIN, kind: 'snow', precipitation: 0.5, snowShare: 1 };
const DAY = { night: 0, golden: 0 };
const NIGHT = { night: 1, golden: 0 };
const snap = (weather, snowCover = 0) => ({ weather, snowCover });
const eventOf = (name, from = 0) => {
  const spec = VISITORS.find((v) => v.name === name);
  for (let w = from; w < from + 400; w++) {
    const e = windowEvent(SEED, spec, w);
    if (e) return { ...e, x: 0.5, seconds: spec.span * 0.5 };
  }
  throw new Error('no event');
};

describe('the visitors of the lake', () => {
  it('a fish is wanted more at dawn and dusk, never over snow, and a flock only in daylight and fair weather', () => {
    const golden = { night: 0, golden: 1 };
    expect(weightOf('fish', snap(CLEAR), golden)).toBeGreaterThan(
      weightOf('fish', snap(CLEAR), DAY),
    );
    expect(weightOf('fish', snap(CLEAR, 0.6), DAY)).toBe(0);
    expect(weightOf('flock', snap(CLEAR), DAY)).toBe(1);
    expect(weightOf('flock', snap(CLEAR), NIGHT)).toBe(0);
    expect(weightOf('flock', snap(RAIN), DAY)).toBe(0);
    expect(weightOf('flock', snap({ ...CLEAR, storminess: 0.9 }), DAY)).toBe(0);
  });

  it('reduced motion has no visitors at all', () => {
    for (const name of ['fish', 'flock']) expect(weightOf(name, snap(CLEAR), DAY, true)).toBe(0);
  });

  it('a fish and a flock can be there together (water and sky), and both come in a morning', () => {
    let fish = 0;
    let flock = 0;
    let both = 0;
    for (let ms = NOW; ms < NOW + 4 * 3600e3; ms += 1000) {
      const now = visitorsNow(ms, (name) => weightOf(name, snap(CLEAR), DAY));
      if (now.fish && now.flock) both++;
      if (now.fish) fish++;
      if (now.flock) flock++;
    }
    expect(fish).toBeGreaterThan(100);
    expect(flock).toBeGreaterThan(200);
    expect(both).toBeGreaterThan(0); // the old one-visitor rule would have made this 0
  });
});

describe('the fish that jumps', () => {
  const width = DESIGN.width;
  /** The first events of a kind: `rises` picks the quiet rise to a fly, otherwise the leap. */
  const events = (rises, kind = null) => {
    const out = [];
    for (let w = 0; w < 400 && out.length < 8; w++) {
      const e = windowEvent(SEED, VISITORS[0], w);
      if (!e) continue;
      const f =
        fishAt({ ...e, seconds: 0.3 }, width).fish ?? fishAt({ ...e, seconds: 0.1 }, width).fish;
      const isRise = e.u(3) < 0.33;
      if (isRise === rises && (!kind || f?.kind === kind)) out.push(e);
    }
    return out;
  };

  it('is in the air for the leap and then only its rings are left', () => {
    const e = events(false)[0];
    expect(fishAt({ ...e, seconds: JUMP * 0.5 }, width).fish).not.toBeNull();
    const after = fishAt({ ...e, seconds: JUMP + 1 }, width);
    expect(after.fish).toBeNull();
    expect(after.rings.length).toBeGreaterThan(0);
    expect(fishAt({ ...e, seconds: 4.5 }, width).rings.length).toBeLessThan(after.rings.length + 1);
  });

  it('is a bass or a trout, a 3D fish that stands at the water line and is drawn at the size of its place', () => {
    const kinds = new Set();
    for (const e of [...events(false), ...events(true)]) {
      const f = fishAt({ ...e, seconds: 0.5 }, width).fish;
      kinds.add(f.kind);
      expect(f.water).toBe(0);
      expect(f.mirror).toBe(1);
      expect(f.scale).toBeGreaterThan(0.4);
      expect(f.scale).toBeLessThan(2.4);
      expect(Math.abs((Math.abs(f.heading) % (2 * Math.PI)) - Math.PI / 2)).toBeGreaterThan(1);
    }
    expect(kinds).toEqual(new Set(['bass', 'trout']));
    // a fish farther up the lake is smaller
    const sizes = events(false).map((e) => fishAt({ ...e, seconds: 0.5 }, width).fish);
    const near = sizes.reduce((a, b) => (b.y > a.y ? b : a));
    const far = sizes.reduce((a, b) => (b.y < a.y ? b : a));
    expect(near.scale).toBeGreaterThan(far.scale);
  });

  it('leaps out of the water and comes back to it at the other side', () => {
    for (const e of events(false)) {
      const at = (sec) => fishAt({ ...e, seconds: sec }, width).fish;
      const start = at(0.001);
      expect(start.lift).toBeLessThan(0);
      expect(at(JUMP * 0.5).lift).toBeGreaterThan(25);
      expect(at(JUMP - 0.001).lift).toBeLessThan(0);
      expect(Math.abs(at(JUMP - 0.001).x - start.x)).toBeGreaterThan(15);
      expect(at(JUMP * 0.5).y).toBe(start.y);
    }
  });

  it('rises to a fly now and then, and stays under the water but for its snout, back and fin', () => {
    const list = events(true);
    expect(list.length).toBeGreaterThan(3);
    for (const e of list) {
      let ring = 0;
      for (let sec = 0; sec < RISE; sec += 0.2) {
        const f = fishAt({ ...e, seconds: sec }, width).fish;
        expect(f.lift).toBeLessThan(0);
        ring = Math.max(ring, fishAt({ ...e, seconds: sec }, width).rings.length);
      }
      expect(fishAt({ ...e, seconds: RISE + 0.2 }, width).fish).toBeNull();
      expect(ring).toBeGreaterThan(0);
    }
  });

  it('jumps anywhere on the open water, with rings that spread and fade', () => {
    for (let w = 0; w < 120; w++) {
      const e = windowEvent(SEED, VISITORS[0], w);
      if (!e) continue;
      for (const seconds of [0.2, 0.9, 1.5, 2.5, 3.5]) {
        const { fish, rings } = fishAt({ ...e, seconds }, width);
        for (const r of [...rings, ...(fish ? [fish] : [])]) {
          expect(r.y).toBeGreaterThan(FAR_SHORE - 60);
          expect(r.y).toBeLessThan(DESIGN.height);
          expect(r.x).toBeGreaterThan(FISH_MARGIN - 60);
          expect(r.x).toBeLessThan(width - FISH_MARGIN + 60);
        }
        for (const r of rings) {
          expect(r.age).toBeGreaterThan(0);
          expect(r.age).toBeLessThan(1);
        }
      }
    }
  });

  it('is seen on the left half of the lake as well as on the right, now that no bank stands on the left', () => {
    const xs = [];
    for (let w = 0; w < 200; w++) {
      const e = windowEvent(SEED, VISITORS[0], w);
      if (e) xs.push(fishAt({ ...e, seconds: 0.2 }, width).rings[0]?.x ?? width / 2);
    }
    expect(xs.some((x) => x < width * 0.3)).toBe(true);
    expect(xs.some((x) => x > width * 0.7)).toBe(true);
  });
});

describe('the flock', () => {
  it('is five to nine birds that cross the whole width in the length of the event, one way or the other', () => {
    for (let w = 0; w < 200; w++) {
      const e = windowEvent(SEED, VISITORS[1], w);
      if (!e) continue;
      const start = flockAt({ ...e, x: 0.02, seconds: 1 }, DESIGN.width);
      const end = flockAt({ ...e, x: 0.98, seconds: 69 }, DESIGN.width);
      expect(start.length).toBeGreaterThanOrEqual(5);
      expect(start.length).toBeLessThanOrEqual(9);
      const lead = (birds) => birds[0].x;
      expect(Math.abs(lead(end) - lead(start))).toBeGreaterThan(DESIGN.width * 0.9);
      expect(Math.sign(lead(end) - lead(start))).toBe(start[0].dir);
      for (const b of start) {
        expect(b.y).toBeGreaterThan(40);
        expect(b.y).toBeLessThan(300);
        expect(b.wing).toBeGreaterThanOrEqual(0);
        expect(b.wing).toBeLessThanOrEqual(1);
      }
    }
  });

  it('crosses a wider screen too', () => {
    const e = { ...eventOf('flock'), seconds: 1 };
    const wide = flockAt({ ...e, x: 0.99 }, 2520)[0].x;
    const narrow = flockAt({ ...e, x: 0.99 }, 1440)[0].x;
    expect(Math.abs(wide - narrow)).toBeGreaterThan(1000); // 1080 units wider, the flock crosses all of it
    expect(Math.abs(wide - narrow)).toBeLessThan(1100);
  });
});

describe('the rain on the water', () => {
  it('makes rings only from rain, up to the cap, none from snow', () => {
    expect(rainRingsFor(CLEAR)).toBe(0);
    expect(rainRingsFor(SNOW)).toBe(0);
    expect(rainRingsFor({ ...RAIN, precipitation: 1 })).toBe(RING_CAP);
    expect(rainRingsFor(RAIN)).toBeGreaterThan(rainRingsFor({ ...RAIN, precipitation: 0.2 }));
  });

  it('puts every ring on the water with an age of 0 to 1, a function of the clock only', () => {
    for (const t of [0, 3.3, 1_800_000_000.5]) {
      const rings = rainRings(t, 40, 1920);
      expect(rings).toHaveLength(40);
      expect(rainRings(t, 40, 1920)).toEqual(rings);
      for (const r of rings) {
        expect(r.age).toBeGreaterThanOrEqual(0);
        expect(r.age).toBeLessThan(1);
        expect(r.y).toBeGreaterThan(FAR_SHORE);
        expect(r.y).toBeLessThan(DESIGN.height);
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.x).toBeLessThanOrEqual(1920);
        expect(r.size).toBeGreaterThan(0.3);
        expect(r.size).toBeLessThanOrEqual(1);
      }
    }
  });

  it('a ring is smaller far away, in perspective', () => {
    const rings = rainRings(10, 56, 1920);
    const far = rings.filter((r) => depthOf(r.y) < 0.2);
    const near = rings.filter((r) => depthOf(r.y) > 0.6);
    expect(far.length).toBeGreaterThan(0);
    expect(Math.max(...far.map((r) => r.size))).toBeLessThan(
      Math.min(...near.map((r) => r.size)) + 0.2,
    );
  });
});

describe('the glints and the wind', () => {
  it('glints stand in a column under the body that widens toward the viewer', () => {
    let nearest = 0;
    let furthest = 0;
    for (let i = 0; i < GLINT_CAP; i++) {
      const g = glintAt(i, 12.3, 900);
      expect(g.y).toBeGreaterThan(FAR_SHORE);
      expect(g.alpha).toBeGreaterThanOrEqual(0);
      expect(g.alpha).toBeLessThanOrEqual(1);
      const spread = Math.abs(g.x - 900);
      if (depthOf(g.y) < 0.2) nearest = Math.max(nearest, spread);
      else if (depthOf(g.y) > 0.6) furthest = Math.max(furthest, spread);
    }
    expect(furthest).toBeGreaterThan(nearest);
  });

  it('under a low sun the path is narrower and its dashes wider; most glints are in its middle (the owner, 2026-12-27)', () => {
    const spread = (low) => {
      let sum = 0;
      let wide = 0;
      for (let i = 0; i < GLINT_CAP; i++) {
        const g = glintAt(i, 12.3, 900, false, low);
        sum += Math.abs(g.x - 900);
        wide += g.width;
      }
      return { sum, wide };
    };
    expect(spread(1).sum).toBeLessThan(spread(0).sum);
    expect(spread(1).wide).toBeGreaterThan(spread(0).wide * 1.4);
    let middle = 0;
    for (let i = 0; i < GLINT_CAP; i++) {
      const g = glintAt(i, 12.3, 900);
      if (Math.abs(g.x - 900) < 16 + 134 * depthOf(g.y) * 0.5) middle++;
    }
    expect(middle).toBeGreaterThan(GLINT_CAP * 0.55);
  });

  it('with reduced motion the glints stand still', () => {
    expect(glintAt(3, 1, 900, true)).toEqual(glintAt(3, 50, 900, true));
  });

  it('a tree leans a little, more in the wind, never with reduced motion', () => {
    const peak = (wind) =>
      Math.max(...Array.from({ length: 4000 }, (_, k) => Math.abs(swayAt(k * 0.1, 3, wind))));
    expect(peak(0)).toBeGreaterThan(0.002);
    expect(peak(1)).toBeGreaterThan(peak(0) * 2);
    expect(peak(1)).toBeLessThan(0.04);
    expect(swayAt(12, 3, 1, true)).toBe(0);
    expect(swayAt(12, 3, 0.5)).toBe(swayAt(12, 3, 0.5));
  });

  it('the ripple grows with the wind and stays inside what the reflection allows', () => {
    expect(rippleOf({ wind: 1 }).amp).toBeLessThanOrEqual(MAX_AMPLITUDE);
    expect(rippleOf({ wind: 0.9 }).amp).toBeGreaterThan(rippleOf({ wind: 0.1 }).amp);
    expect(rippleOf({ wind: 0.25 }).amp).toBeGreaterThan(2.9); // a calm day is the look that was approved
    expect(rippleOf({ wind: 0.5 }, true).amp).toBeLessThan(1);
    expect(rippleOf({ wind: 0.5 }, true).rate).toBeLessThan(1);
  });
});

describe('clouds, fog and mist', () => {
  it('a clear sky has next to none and an overcast one all nine; they drift with the clock', () => {
    const count = (w) => cloudsAt(w, 100, 1920).filter((c) => c.alpha > 0).length;
    expect(count(CLEAR)).toBeLessThanOrEqual(1);
    expect(count({ ...CLEAR, cloud: 1 })).toBe(9);
    const a = cloudsAt({ ...CLEAR, cloud: 1 }, 100, 1920);
    const b = cloudsAt({ ...CLEAR, cloud: 1 }, 160, 1920);
    expect(b[0].x).not.toBe(a[0].x);
  });

  it('a gust does not make the clouds jump, and reduced motion slows them', () => {
    const calm = cloudsAt({ ...CLEAR, cloud: 1, wind: 0.5 }, 7777.7, 1920);
    const gust = cloudsAt({ ...CLEAR, cloud: 1, wind: 0.52 }, 7777.7, 1920);
    calm.forEach((c, i) => expect(Math.abs(gust[i].x - c.x)).toBeLessThan(10));
    const slow = cloudsAt({ ...CLEAR, cloud: 1 }, 100, 1920, true);
    const fast = cloudsAt({ ...CLEAR, cloud: 1 }, 100, 1920);
    const first = cloudsAt({ ...CLEAR, cloud: 1 }, 0, 1920);
    expect(Math.abs(slow[0].x - first[0].x)).toBeLessThan(Math.abs(fast[0].x - first[0].x));
  });

  it('the haze is white by day, grey in rain, dark at night; a snowfall keeps its flakes white', () => {
    const lum = (hex) =>
      parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
    expect(hazeTint(DAY, CLEAR)).toMatch(/^#[0-9a-f]{6}$/);
    expect(lum(hazeTint(DAY, RAIN))).toBeLessThan(lum(hazeTint(DAY, CLEAR)));
    expect(lum(hazeTint(NIGHT, CLEAR))).toBeLessThan(lum(hazeTint(DAY, CLEAR)));
    expect(lightTint(DAY)).toBe('#ffffff');
    expect(lum(lightTint(NIGHT))).toBeLessThan(lum(lightTint(DAY)));
  });

  it('morning mist lies on the water after sunrise in the growing season, not in winter, rain or a polar day', () => {
    const sunrise = NOW;
    const at = (hours, extra = {}, grow = 1) =>
      mistAt(
        {
          ms: sunrise + hours * 3600e3,
          daylight: { sunrise, polar: null },
          weather: CLEAR,
          ...extra,
        },
        grow,
      );
    expect(at(0.1).low).toBeGreaterThan(0.5);
    expect(at(0.1).low).toBeGreaterThan(at(1.5).low);
    expect(at(5).low).toBe(0);
    expect(at(0.1, {}, 0).low).toBe(0);
    expect(at(0.1, { weather: RAIN }).low).toBeLessThan(at(0.1).low);
    expect(at(0.1, { daylight: { sunrise, polar: 'day' } }).low).toBe(0);
    expect(at(5, { weather: { ...CLEAR, fog: 1 } }).low).toBeGreaterThan(0.7);
  });
});

describe('what falls', () => {
  it('rain and snow come from the weather, leaves from the autumn, petals from the blossom', () => {
    const none = fallingOf(snap(CLEAR), { turn: 0, leaf: 1 }, 0);
    expect(none).toEqual({ rain: 0, snow: 0, leaves: 0, petals: 0 });
    expect(fallingOf(snap(RAIN), { turn: 0, leaf: 1 }, 0).rain).toBeGreaterThan(100);
    expect(fallingOf(snap(SNOW, 0.5), { turn: 0, leaf: 1 }, 0).snow).toBeGreaterThan(100);
    expect(fallingOf(snap(CLEAR), { turn: 0.9, leaf: 0.5 }, 0).leaves).toBeGreaterThan(10);
    expect(fallingOf(snap(CLEAR), { turn: 0.9, leaf: 0.5 }, 0).petals).toBe(0);
    expect(fallingOf(snap(CLEAR), { turn: 0, leaf: 1 }, 1).petals).toBeGreaterThan(20);
  });

  it('rain and snow cover the screen at any width and over the top of a tall window', () => {
    for (const [width, top] of [
      [1920, 0],
      [1440, 0],
      [2520, 0],
      [1440, 300],
    ]) {
      for (let i = 0; i < 60; i++) {
        const p = skyFallAt(KIND.rain, i, 1234.5, 0.4, width, top);
        expect(p.y).toBeGreaterThanOrEqual(-top - 40);
        expect(p.y).toBeLessThan(DESIGN.height + 40);
        expect(p.x).toBeGreaterThanOrEqual(-150);
        expect(p.x).toBeLessThan(width + 150);
      }
    }
  });

  it('leaves and petals come down under the crowns of the bank and fade out before the ground', () => {
    for (const width of [1440, 1920, 2520]) {
      for (const kind of [KIND.leaves, KIND.petals]) {
        for (let i = 0; i < 50; i++) {
          for (const age of [0, 3, 9.5]) {
            const p = treeFallAt(kind, i, age, 0.3, width);
            expect(p.y).toBeGreaterThanOrEqual(CROWN.top - 40);
            expect(p.y).toBeLessThanOrEqual(CROWN.top + CROWN.span + 40);
            expect(p.alpha).toBeGreaterThanOrEqual(0);
            expect(p.alpha).toBeLessThanOrEqual(1);
            if (p.alpha > 0) {
              expect(p.y).toBeLessThan(WATERLINE);
              expect(p.x).toBeGreaterThan(width * 0.55); // the one bank is on the right
            }
          }
        }
      }
    }
  });
});

describe('the fireflies', () => {
  const summer = { day: 196 };
  it('glow on summer nights without rain, not by day, in winter or in the rain', () => {
    const a = (weather, days, tod) => firefliesAt({ weather }, days, tod);
    expect(a(CLEAR, summer, NIGHT)).toBeGreaterThan(0.8);
    expect(a(CLEAR, summer, DAY)).toBe(0);
    expect(a(CLEAR, { day: 15 }, NIGHT)).toBe(0);
    expect(a(CLEAR, { day: 300 }, NIGHT)).toBe(0);
    expect(a(RAIN, summer, NIGHT)).toBe(0);
    expect(a(CLEAR, { day: 150 }, NIGHT)).toBeLessThan(a(CLEAR, summer, NIGHT));
  });

  it('drift over the bank, low, and glow on and off', () => {
    for (let i = 0; i < FIREFLIES; i++) {
      const lows = [];
      for (const t of [0, 5, 10, 100, 1_800_000_000]) {
        const f = fireflyAt(i, t, 1920);
        expect(f.y).toBeGreaterThan(560); // never above about three metres
        expect(f.y).toBeLessThan(725);
        expect(f.alpha).toBeGreaterThanOrEqual(0);
        expect(f.alpha).toBeLessThanOrEqual(1);
        expect(f.x).toBeGreaterThan(960); // the one bank is on the right
        lows.push(f.alpha);
      }
      expect(Math.max(...lows)).toBeGreaterThan(Math.min(...lows));
    }
    expect(fireflyAt(2, 1, 1920, true)).toEqual(fireflyAt(2, 900, 1920, true));
  });
});

describe('what floats', () => {
  it('a leaf or a floe drifts a little, bounded, as a function of the clock', () => {
    for (const kind of ['leaf', 'floe']) {
      let wide = 0;
      for (let i = 0; i < 60; i++) {
        for (let t = 0; t < 600; t += 7.3) {
          const d = driftAt(kind, i, t, 1);
          expect(Math.abs(d.dx)).toBeLessThanOrEqual(kind === 'leaf' ? 32 : 18);
          expect(Math.abs(d.dy)).toBeLessThan(6);
          expect(Math.abs(d.turn)).toBeLessThanOrEqual(0.5);
          wide = Math.max(wide, Math.abs(d.dx));
        }
      }
      expect(wide).toBeGreaterThan(kind === 'leaf' ? 10 : 5);
      expect(driftAt(kind, 4, 99.9, 0.3)).toEqual(driftAt(kind, 4, 99.9, 0.3));
    }
    expect(driftAt('floe', 3, 400, 1).turn).toBe(0);
  });

  it('a gust does not make anything jump, and each thing wanders in its own way', () => {
    for (let i = 0; i < 40; i++) {
      const calm = driftAt('leaf', i, 1_800_000_000.3, 0.5);
      const gust = driftAt('leaf', i, 1_800_000_000.3, 0.52);
      expect(Math.abs(gust.dx - calm.dx)).toBeLessThan(1);
    }
    expect(driftAt('leaf', 1, 100, 0.3).dx).not.toBe(driftAt('leaf', 2, 100, 0.3).dx);
  });

  it('with reduced motion nothing drifts', () => {
    expect(driftAt('leaf', 5, 321, 1, true)).toEqual({ dx: 0, dy: 0, turn: 0 });
  });
});

describe('the setting "Animals" (DEC-234)', () => {
  const snapshot = {
    weather: { precipitation: 0, storminess: 0, wind: 0.2, cloud: 0.3, fog: 0 },
    snowCover: 0,
  };
  const noon = { night: 0, golden: 0 };
  const weight = (name, odds) => weightOf(name, snapshot, noon, false, 196, odds);

  it('is lively unless it says calm', () => {
    expect(oddsOf('calm')).toBe(1);
    expect(oddsOf('lively')).toBe(ANIMAL_ODDS.lively);
    expect(oddsOf(undefined)).toBe(ANIMAL_ODDS.lively);
  });

  it('brings the living visitors more often, and not the shooting star or the flurry', () => {
    for (const { name } of VISITORS) {
      const living = name !== 'meteor' && name !== 'flurry';
      expect(weight(name, 3.5), name).toBeCloseTo(weight(name, 1) * (living ? 3.5 : 1));
    }
  });

  it('shows a large animal much more of the time when it is lively', () => {
    const share = (odds) => {
      let seen = 0;
      let n = 0;
      for (let s = 0; s < 40 * 3600; s += 30, n++) {
        const now = visitorsNow(NOW + s * 1000, (name) => weight(name, odds));
        if (now.heron || now.deer || now.ducks || now.geese) seen++;
      }
      return seen / n;
    };
    expect(share(ANIMAL_ODDS.calm)).toBeLessThan(0.4);
    expect(share(ANIMAL_ODDS.lively)).toBeGreaterThan(0.6);
  });
});

describe('the weights kept for the windows of the visitors', () => {
  it('lets a long visit run to its end when the world turns bad in the middle of it', () => {
    const snapshot = {
      weather: { precipitation: 0, storminess: 0, wind: 0.1, cloud: 0.3 },
      snowCover: 0,
    };
    let bad = false;
    const weightFor = keptWeights((name) =>
      bad ? 0 : weightOf(name, snapshot, { night: 0, golden: 0 }, false, 105, ANIMAL_ODDS.lively),
    );
    let following = null;
    let followed = 0;
    for (let ms = NOW; ms < NOW + 60 * 3_600_000; ms += 2000) {
      const { geese } = visitorsNow(ms, weightFor);
      if (following === null) {
        if (geese && geese.seconds < 3) {
          following = {
            window: geese.window,
            end: ms + (geese.seconds / geese.x - geese.seconds) * 1000,
          };
          followed++;
          bad = true;
        }
      } else if (ms >= following.end - 2000) {
        following = null;
        bad = false;
      } else {
        expect(geese?.window).toBe(following.window);
      }
    }
    expect(followed).toBeGreaterThan(20);
  });

  it('asks the world once a window, forgets the oldest beyond its size, and all on clear', () => {
    let asked = 0;
    const weightFor = keptWeights(() => ++asked, 2);
    expect([weightFor('a', 1), weightFor('a', 1), weightFor('a', 2)]).toEqual([1, 1, 2]);
    weightFor('a', 3);
    expect(weightFor('a', 1)).toBe(4);
    weightFor.clear();
    expect(weightFor('a', 3)).toBe(5);
  });
});
