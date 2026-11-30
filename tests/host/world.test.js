import { describe, expect, it } from 'vitest';
import { WORLD_SEED, createWorld, dayIndexOf } from '../../app/page/world.js';
import { createTime } from '../../app/page/time.js';
import { liveWeatherAt } from '../../app/page/world/live.js';
import { seasonOf, northernDay } from '../../app/page/world/season.js';
import {
  amountsOf,
  lookOf,
  simulatedWeather,
  snowCoverAt,
  weatherAt,
} from '../../app/page/world/weather.js';
import { worldGrid } from './fixtures/world-grid.js';

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const ATLANTA = 33.7;

/** A world on a manual clock, in the zone UTC so that the wall clock is the clock (the local day is the UTC day). */
function make({
  ms = Date.UTC(2026, 10, 15, 12, 0),
  latitude = ATLANTA,
  seed = 7,
  table = null,
  zone = 'UTC',
} = {}) {
  const state = { now: ms, table, latitude };
  const clock = { now: () => state.now };
  const time = createTime({
    clock,
    readZone: () => zone,
    latitude: () => state.latitude,
    longitude: () => -84.4,
  });
  const place = {
    get: () => ({ name: 'Test', latitude: state.latitude, longitude: -84.4, source: 'default' }),
  };
  const world = createWorld({ clock, time, place, seed, table: () => state.table });
  return { world, state };
}

/** Hourly rows from `start`, `count` of them; `row(i)` overrides some numbers. */
const rows = (start, count, row = () => ({})) =>
  Array.from({ length: count }, (_, i) => ({
    ms: start + i * HOUR,
    kind: 'cloudy',
    cloud: 0.8,
    precipMmH: 0,
    windMs: 4,
    windDeg: 200,
    tempC: 10,
    ...row(i),
  }));

describe('a snapshot with no live data is the simulated world of the farm house', () => {
  it('has its season, weather, snow cover and local time over the shared grid', () => {
    for (const c of worldGrid().filter((_, i) => i % 3 === 0)) {
      const ms = Date.UTC(c.year, c.month - 1, c.day) + c.when.minuteOfDay * MIN;
      const { world } = make({ ms, latitude: c.latitude, seed: c.seed });
      const s = world.at(ms);
      expect(s.ms).toBe(ms);
      expect(s.local).toMatchObject({
        year: c.year,
        month: c.month,
        day: c.day,
        dayOfYear: c.when.dayOfYear,
      });
      expect(s.season).toEqual({
        ...seasonOf(c.when.dayOfYear, c.latitude),
        dayOfYear: c.when.dayOfYear,
      });
      expect(s.weather).toEqual(simulatedWeather(c.seed, c.when, c.latitude));
      expect(s.weather.source).toBe('simulated');
      expect(s.snowCover).toBe(snowCoverAt(c.seed, c.when, c.latitude));
      expect(s.daylight.nightness).toBeGreaterThanOrEqual(0);
      expect(['night', 'dawn', 'golden', 'day', 'dusk']).toContain(s.daylight.phase);
    }
  });

  it('is frozen all the way down', () => {
    const { world } = make();
    const s = world.now();
    for (const part of [s, s.local, s.season, s.daylight, s.weather, s.today])
      expect(Object.isFrozen(part)).toBe(true);
    expect(() => {
      s.weather.cloud = 0;
    }).toThrow(TypeError);
  });

  it('is a function of the moment: a jump of the clock and a long gap give the same snapshot as before', () => {
    const { world } = make();
    const ms = Date.UTC(2026, 3, 9, 15, 40);
    const first = world.at(ms);
    world.at(Date.UTC(2027, 0, 1));
    world.at(Date.UTC(2026, 3, 9, 3, 0));
    expect(world.at(ms)).toEqual(first);
    expect(make({ ms }).world.now()).toEqual(first);
  });

  it('a place in the south is half a year later (the season day)', () => {
    const ms = Date.UTC(2026, 0, 15, 12);
    expect(make({ ms }).world.at(ms).season).toMatchObject({ name: 'winter', south: false });
    const south = make({ ms, latitude: -33.9 }).world.at(ms).season;
    expect(south).toMatchObject({ name: 'summer', south: true });
    expect(south.day).toBe(northernDay(15, -33.9));
    expect(Number.isInteger(south.day)).toBe(true);
  });
});

describe('now() is made once for a moment, a table and a place', () => {
  it('is a new snapshot when only the place changes and the clock stands still (the dev kit paused)', () => {
    const { world, state } = make({ ms: Date.UTC(2026, 10, 15, 12, 0) });
    const atlanta = world.now();
    expect(atlanta.season.name).toBe('autumn');
    state.latitude = -33.9;
    const sydney = world.now();
    expect(sydney).not.toBe(atlanta);
    expect(sydney.season.name).toBe('spring');
    expect(world.now()).toBe(sydney);
    expect(sydney.today).not.toEqual(atlanta.today);
  });

  it('gives the same object for the same clock and the same table, a new one when either changes', () => {
    const { world, state } = make();
    const a = world.now();
    expect(world.now()).toBe(a);
    state.now += MIN;
    const b = world.now();
    expect(b).not.toBe(a);
    expect(b.ms).toBe(a.ms + MIN);
    state.table = rows(state.now - 6 * HOUR, 12);
    const c = world.now();
    expect(c).not.toBe(b);
    expect(c.weather.source).toBe('live');
    expect(world.now()).toBe(c);
  });
});

describe('live weather from the hourly table', () => {
  const start = Date.UTC(2026, 10, 15, 0);

  it('answers inside the table and simulates before it, from its last row, and across a gap', () => {
    const table = rows(start, 24);
    const { world } = make({ table });
    expect(world.at(start + 5 * HOUR + 7 * MIN).weather.source).toBe('live');
    expect(world.at(start).weather.source).toBe('live');
    expect(world.at(start - MIN).weather.source).toBe('simulated');
    expect(world.at(start + 23 * HOUR - MIN).weather.source).toBe('live');
    expect(world.at(start + 23 * HOUR).weather.source).toBe('simulated');
    const gap = [...rows(start, 3), ...rows(start + 9 * HOUR, 3)];
    expect(liveWeatherAt(gap, start + 4 * HOUR, false)).toBeNull();
    expect(liveWeatherAt(gap, start + 1 * HOUR, false)).not.toBeNull();
    expect(liveWeatherAt(null, start, false)).toBeNull();
    expect(liveWeatherAt(rows(start, 1), start, false)).toBeNull();
  });

  it('blends the numbers by the minute between two rows and takes the kind of the nearest', () => {
    const table = rows(start, 6, (i) => ({
      tempC: i === 2 ? 10 : i === 3 ? 14 : 10,
      cloud: i === 3 ? 0.4 : 0.8,
      kind: i === 3 ? 'clear' : 'cloudy',
      windMs: i === 3 ? 8 : 4,
    }));
    const { world } = make({ table });
    const early = world.at(start + 2 * HOUR + 15 * MIN).weather;
    expect(early.tempC).toBeCloseTo(11, 9);
    expect(early.temperature).toBe(early.tempC);
    expect(early.cloud).toBeCloseTo(0.7, 9);
    expect(early.windMs).toBeCloseTo(5, 9);
    expect(early.kind).toBe('cloudy');
    expect(world.at(start + 2 * HOUR + 45 * MIN).weather.kind).toBe('clear');
    expect(early.wind).toBeCloseTo(5 / 15, 9);
  });

  it('takes the rain of the NEXT row: the snapshot at 13:19 holds the 14:00 row', () => {
    const table = rows(start, 24, (i) => ({
      precipMmH: i === 14 ? 3 : 0,
      kind: i === 14 ? 'rain' : 'cloudy',
    }));
    const { world } = make({ table });
    const rain = world.at(start + 13 * HOUR + 19 * MIN).weather;
    expect(rain.precipMmH).toBe(3);
    const full = 0.6 + ((3 - 2.5) / (7.6 - 2.5)) * 0.4;
    // The amount has turned most of the way (19 of the 30 minutes of the fade); the units are the row's exact number.
    expect(rain.precipitation).toBeGreaterThan(0.5 * full);
    expect(rain.precipitation).toBeLessThan(full);
    expect(world.at(start + 13 * HOUR + 30 * MIN).weather.precipitation).toBeCloseTo(full, 9);
    expect(world.at(start + 13 * HOUR).weather.precipitation).toBe(0);
    // The units step at the hour (the dry 15:00 row), the amount does not: it starts to turn from the 14:00 row's.
    expect(world.at(start + 14 * HOUR).weather.precipMmH).toBe(0);
    expect(world.at(start + 14 * HOUR).weather.precipitation).toBeCloseTo(full, 9);
    expect(world.at(start + 14 * HOUR + 30 * MIN).weather.precipitation).toBe(0);
    expect(world.at(start + 12 * HOUR + 59 * MIN).weather.precipMmH).toBe(0);
  });

  it('the rain amount is continuous across every full hour of a table with different rain in each row', () => {
    const mm = [0, 6, 0.2, 0.2, 9, 0, 3, 0.5, 0, 1.5, 0, 0];
    const { world } = make({ table: rows(start, 12, (i) => ({ precipMmH: mm[i] })) });
    let biggest = 0;
    let top = 0;
    // Two minutes each side of every full hour, every ten seconds (a step would be there), and the rain at the half hours.
    for (let h = 1; h <= 10; h++) {
      let last = null;
      for (let t = start + h * HOUR - 2 * MIN; t <= start + h * HOUR + 2 * MIN; t += 10_000) {
        const amount = world.at(t).weather.precipitation;
        if (last !== null) biggest = Math.max(biggest, Math.abs(amount - last));
        last = amount;
      }
      top = Math.max(top, world.at(start + h * HOUR + 30 * MIN).weather.precipitation);
    }
    // The steepest part of the S curve over the widest turn (1 in 30 minutes) is 1.5 / 180 each ten seconds.
    expect(biggest).toBeLessThan(0.01);
    expect(top).toBeGreaterThan(0.9);
  });

  it('a hole in a row is never a downpour: the moments it touches are simulated', () => {
    for (const bad of [undefined, NaN, null]) {
      const table = rows(start, 24, (i) => ({ precipMmH: i === 14 ? bad : 0 }));
      const { world } = make({ table });
      for (const t of [start + 13 * HOUR + 19 * MIN, start + 14 * HOUR + 5 * MIN]) {
        const w = world.at(t).weather;
        expect(w.source).toBe('simulated');
        expect(Number.isFinite(w.precipitation) && w.precipitation < 1).toBe(true);
        expect(Number.isFinite(w.tempC) && Number.isFinite(w.windDeg)).toBe(true);
      }
      expect(world.at(start + 6 * HOUR).weather.source).toBe('live');
    }
    for (const field of ['cloud', 'windMs', 'windDeg', 'tempC']) {
      const table = rows(start, 24, (i) => ({ [field]: i === 10 ? NaN : 5 }));
      expect(liveWeatherAt(table, start + 9 * HOUR + 30 * MIN, false)).toBeNull();
    }
  });

  it('carries the amounts of the mapping and the units side by side', () => {
    const table = rows(start, 6, () => ({
      kind: 'fog',
      precipMmH: 0.5,
      windMs: 7.5,
      cloud: 0.7,
      tempC: 3,
    }));
    const w = make({ table }).world.at(start + HOUR).weather;
    expect(w).toMatchObject({
      kind: 'fog',
      fog: 1,
      precipitation: 0.25,
      wind: 0.5,
      cloud: 0.7,
      precipMmH: 0.5,
      windMs: 7.5,
      tempC: 3,
      snowShare: 0,
      source: 'live',
    });
    expect(w).toMatchObject(
      amountsOf({ kind: 'fog', cloud: 0.7, precipMmH: 0.5, windMs: 7.5, tempC: 3 }),
    );
    expect(w.storminess).toBe(0);
  });

  it('turns rain into snow at or below the snow temperature, but never in summer', () => {
    const cold = rows(start, 6, () => ({ kind: 'rain', precipMmH: 1, tempC: -2 }));
    const w = make({ table: cold }).world.at(start + HOUR).weather;
    expect(w.kind).toBe('snow');
    expect(w.snowShare).toBe(1);
    const summerStart = Date.UTC(2026, 6, 15, 0);
    const summer = rows(summerStart, 6, () => ({ kind: 'rain', precipMmH: 1, tempC: -2 }));
    expect(make({ table: summer }).world.at(summerStart + HOUR).weather.kind).toBe('rain');
    const warm = rows(start, 6, () => ({ kind: 'rain', precipMmH: 1, tempC: 6 }));
    expect(make({ table: warm }).world.at(start + HOUR).weather.kind).toBe('rain');
  });

  it('turns the wind round the short way', () => {
    const table = rows(start, 3, (i) => ({ windDeg: i === 0 ? 350 : 10 }));
    const w = make({ table }).world.at(start + 30 * MIN).weather;
    expect(w.windDeg).toBeCloseTo(0, 9);
  });

  it('a scene with no grant (no table) is simulated at the same moment where a granted one is live', () => {
    const table = rows(start, 24);
    const ms = start + 6 * HOUR;
    expect(make({ table: null }).world.at(ms).weather.source).toBe('simulated');
    expect(make({ table }).world.at(ms).weather.source).toBe('live');
  });
});

describe('at(ms, { dayOfYear }): a calendar of its own', () => {
  it('moves the season, the mean temperature and the snow to that day and keeps the real day and its blocks', () => {
    const seed = 7;
    const ms = Date.UTC(2026, 10, 15, 18, 40); // 15 November, day 319
    const { world } = make({ ms, seed });
    const real = world.at(ms);
    const july = world.at(ms, { dayOfYear: 196 });
    expect(real.season.name).toBe('autumn');
    expect(july.season).toEqual({ ...seasonOf(196, ATLANTA), dayOfYear: 196 });
    expect(july.season.name).toBe('summer');
    expect(july.local.dayOfYear).toBe(319);
    const when = {
      dayIndex: dayIndexOf(real.local),
      dayOfYear: 196,
      minuteOfDay: real.local.minuteOfDay,
    };
    expect(july.weather).toEqual(simulatedWeather(seed, when, ATLANTA));
    expect(july.snowCover).toBe(snowCoverAt(seed, when, ATLANTA));
  });

  it('is simulated even where a live table covers the moment', () => {
    const ms = Date.UTC(2026, 10, 15, 12);
    const { world } = make({ ms, table: rows(ms - 6 * HOUR, 24) });
    expect(world.at(ms).weather.source).toBe('live');
    expect(world.at(ms, { dayOfYear: 100 }).weather.source).toBe('simulated');
  });

  it('is the farm house Fast mode: the real day seeds the weather, never the fast date, and the two kinds differ somewhere', () => {
    // Look for a moment where the weather of the real day (override season), the weather of the real day without the override
    // and the weather of the fast date's own day all differ in kind: a test that cannot tell them apart is blind.
    const seed = 7;
    let found = null;
    for (let d = 0; d < 400 && !found; d++) {
      const dayIndex = 20_300 + d;
      const real = { dayIndex, dayOfYear: 1 + (d % 365), minuteOfDay: 14 * 60 };
      const fastDay = 196;
      const rightWhen = { ...real, dayOfYear: fastDay };
      const wrongWhen = { dayIndex: dayIndex + 90, dayOfYear: fastDay, minuteOfDay: 14 * 60 };
      const right = weatherAt(seed, rightWhen, ATLANTA).kind;
      const wrong = weatherAt(seed, wrongWhen, ATLANTA).kind;
      const plain = weatherAt(seed, real, ATLANTA).kind;
      if (right !== wrong && right !== plain) found = { real, fastDay, right, wrong, plain };
    }
    expect(found).not.toBeNull();
    const ms = found.real.dayIndex * DAY + found.real.minuteOfDay * MIN;
    const snapshot = make({ ms, seed }).world.at(ms, { dayOfYear: found.fastDay });
    expect(snapshot.weather.kind).toBe(found.right);
    expect(snapshot.weather.kind).not.toBe(found.wrong);
    expect(snapshot.season.name).toBe('summer');
  });
});

describe('today: the highest and lowest temperature of the computer’s local day', () => {
  const midnight = Date.UTC(2026, 10, 15, 0);

  it('is one value for every moment of a day with a time change, whoever asks first (23 and 25 hours)', () => {
    const NY = 'America/New_York';
    // [month, day, hours in the local day, the UTC hour of its noon]: spring forward and fall back of 2026.
    for (const [month, day, hours, noonUtc] of [
      [3, 8, 23, 16],
      [11, 1, 25, 17],
    ]) {
      const origin = Date.UTC(2026, month - 1, day - 1);
      const noon = Date.UTC(2026, month - 1, day, noonUtc);
      // A row each hour with the temperature of its index: the high minus the low is the hours of the local day minus one.
      const table = rows(origin, 72, (i) => ({
        tempC: 5 + i,
        kind: origin + i * HOUR === noon ? 'rain' : 'cloudy',
      }));
      const probe = make({ zone: NY }).world;
      const moments = [];
      for (
        let t = Date.UTC(2026, month - 1, day);
        t < Date.UTC(2026, month - 1, day + 1, 12);
        t += 15 * MIN
      ) {
        const l = probe.at(t).local;
        if (l.month === month && l.day === day) moments.push(t);
      }
      expect(moments.length).toBe(hours * 4);
      const days = [false, true].map((backward) => {
        const { world } = make({ zone: NY, table });
        const todays = (backward ? [...moments].reverse() : moments).map((t) => world.at(t).today);
        for (const today of todays) expect(today).toEqual(todays[0]);
        return todays[0];
      });
      expect(days[1]).toEqual(days[0]);
      expect(days[0].highC - days[0].lowC).toBe(hours - 1);
      expect(days[0].kind).toBe('rain');
    }
  });

  it('is the highest and lowest of the 24 hours, simulated where no table is held', () => {
    const { world } = make({ ms: midnight + 9 * HOUR, seed: 3 });
    const s = world.now();
    const temps = [];
    for (let h = 0; h < 24; h++) {
      const when = {
        dayIndex: dayIndexOf(s.local),
        dayOfYear: s.local.dayOfYear,
        minuteOfDay: h * 60,
      };
      temps.push(simulatedWeather(3, when, ATLANTA).tempC);
    }
    expect(s.today.highC).toBe(Math.max(...temps));
    expect(s.today.lowC).toBe(Math.min(...temps));
    expect(s.today.highC).toBeGreaterThan(s.today.lowC);
    // The same for every moment of the local day.
    expect(world.at(midnight + 23 * HOUR).today).toEqual(s.today);
    expect(world.at(midnight + DAY + HOUR).today).not.toEqual(s.today);
  });

  it('takes the held rows and completes the other hours with the simulation', () => {
    // Rows for the whole day: 20 at 15:00 and 2 at 05:00, nothing else above 12 or below 4.
    const table = rows(midnight, 25, (i) => ({
      tempC: i === 15 ? 20 : i === 5 ? 2 : 8,
      kind: i === 12 ? 'rain' : 'cloudy',
    }));
    const s = make({ ms: midnight + 9 * HOUR, table }).world.now();
    expect(s.today).toEqual({ highC: 20, lowC: 2, kind: 'rain' });
    // Rows for the afternoon only: the morning is simulated and may be colder than the rows.
    const afternoon = rows(midnight + 12 * HOUR, 12, () => ({ tempC: 30 }));
    const partial = make({ ms: midnight + 13 * HOUR, table: afternoon, seed: 3 }).world.now();
    expect(partial.today.highC).toBeGreaterThanOrEqual(30);
    expect(partial.today.lowC).toBeLessThan(30);
  });

  it('is of the computer’s local day and not of the place', () => {
    // A place on the other side of the world gives the same day, since the day is the computer's own.
    const ms = Date.UTC(2026, 10, 15, 9);
    const a = make({ ms, latitude: ATLANTA }).world.now();
    const b = make({ ms, latitude: -33.9 }).world.now();
    expect(a.local).toEqual(b.local);
  });
});

describe('what the farm house needs of host.world (v0.3, step V5b)', () => {
  it('today is made when a scene first reads it, once for a snapshot, and is frozen like the rest', () => {
    const { world } = make();
    const s = world.now();
    expect(Object.keys(s)).toContain('today');
    expect(s.today).toBe(s.today);
    expect(Object.isFrozen(s.today)).toBe(true);
    expect(Object.isFrozen(s)).toBe(true);
    expect(JSON.parse(JSON.stringify(s)).today).toEqual(s.today);
  });

  it('lookOf gives the amounts of a kind of weather and its storminess, and refuses a kind that does not exist', () => {
    expect(lookOf('clear')).toEqual({
      kind: 'clear',
      cloud: 0.05,
      precipitation: 0,
      fog: 0,
      wind: 0.25,
      snowShare: 0,
      storminess: 0,
    });
    expect(lookOf('snow')).toMatchObject({ kind: 'snow', snowShare: 1, precipitation: 0.5 });
    expect(lookOf('storm').storminess).toBeGreaterThan(0.95);
    expect(() => lookOf('hail')).toThrow(/no weather kind/);
  });

  it('the weather seed is the farm house’s own, so that the move changed no picture', () => {
    expect(WORLD_SEED).toBe(20_261_127);
  });
});
