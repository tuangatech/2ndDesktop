import { describe, expect, it } from 'vitest';
import { createWorld } from '../../app/page/world.js';
import { createTime } from '../../app/page/time.js';
import {
  MAX_HOLE_MS,
  MAX_STALE_MS,
  MIN_PAST_HOURS,
  liveSnowCover,
} from '../../app/page/world/snow.js';
import { snowCoverAt } from '../../app/page/world/weather.js';
import { STALE_AFTER, mergeLog, needsSeed } from '../../app/main/weather/log.js';

// The snow cover from the hourly log of the weather connector (v0.3, V7d): the simulation's rule for real hours.
const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 0, 10, 12, 0); // a January noon, UTC
const ATLANTA = 33.7;

/** Hourly log rows, the last one at `T0` unless `start` says otherwise, each made by `make(i)`. */
const log = (count, make = () => ({}), start = T0 - (count - 1) * HOUR) =>
  Array.from({ length: count }, (_, i) => ({
    ms: start + i * HOUR,
    kind: 'cloudy',
    tempC: -3,
    precipMmH: 0,
    ...make(i),
  }));
const options = (seed = 0.2) => ({ seedCover: () => seed, summerAt: () => false });

describe('liveSnowCover', () => {
  it('says nothing for a log that is missing, empty, too short or too old', () => {
    expect(liveSnowCover(null, T0, options())).toBeNull();
    expect(liveSnowCover([], T0, options())).toBeNull();
    expect(liveSnowCover(log(MIN_PAST_HOURS - 1), T0, options())).toBeNull();
    expect(liveSnowCover(log(MIN_PAST_HOURS), T0, options())).not.toBeNull();
    // The newest past hour is more than 6 hours behind the clock.
    expect(liveSnowCover(log(48), T0 + MAX_STALE_MS, options())).not.toBeNull();
    expect(liveSnowCover(log(48), T0 + MAX_STALE_MS + 1, options())).toBeNull();
  });

  it('starts from the simulated cover where the log starts, and stays there on a dry, freezing day', () => {
    expect(liveSnowCover(log(48), T0, options(0.2))).toBeCloseTo(0.2, 10);
    expect(liveSnowCover(log(48), T0, options(0.7))).toBeCloseTo(0.7, 10);
  });

  it('builds up while it snows, by a quarter of the simulated block for each hour', () => {
    const snowing = log(48, (i) => (i >= 24 ? { kind: 'snow', precipMmH: 0 } : {}));
    // 24 snowy hours with no measurable snow: 0.1 a block, so 0.025 an hour.
    expect(liveSnowCover(snowing, T0, options(0))).toBeCloseTo(24 * 0.025, 6);
    const heavy = log(48, (i) => (i >= 24 ? { kind: 'snow', precipMmH: 8 } : {}));
    expect(liveSnowCover(heavy, T0, options(0))).toBe(1); // 0.45 a block: full in 9 hours
  });

  it('melts above freezing, by a quarter of the simulated block, and never below nothing', () => {
    const warm = log(48, () => ({ tempC: 4 }));
    expect(liveSnowCover(warm, T0, options(1))).toBeCloseTo(1 - 47 * 0.012 * 4 * 0.25, 6);
    expect(
      liveSnowCover(
        log(48, () => ({ tempC: 20 })),
        T0,
        options(0.3),
      ),
    ).toBe(0);
  });

  it('counts rain at or below the snow temperature as snow, but not in a summer, and a hole changes nothing', () => {
    const cold = log(48, () => ({ kind: 'rain', tempC: -1, precipMmH: 1 }));
    expect(liveSnowCover(cold, T0, options(0))).toBeGreaterThan(0.5);
    expect(liveSnowCover(cold, T0, { ...options(0), summerAt: () => true })).toBe(0);
    const holes = log(30, () => ({ kind: 'snow', tempC: null, precipMmH: null }));
    expect(liveSnowCover(holes, T0, options(0))).toBeCloseTo(29 * 0.025, 6);
    const none = log(48, () => ({ kind: 'cloudy', tempC: null, precipMmH: null }));
    expect(liveSnowCover(none, T0, options(0.4))).toBeCloseTo(0.4, 10);
  });

  it('reads only the rows up to now: the forecast of the next hours changes nothing', () => {
    const past = log(48);
    const withForecast = [...past, ...log(24, () => ({ kind: 'snow', precipMmH: 8 }), T0 + HOUR)];
    expect(liveSnowCover(withForecast, T0, options(0.1))).toBe(
      liveSnowCover(past, T0, options(0.1)),
    );
    // A minute before the last past hour: that hour is not read either.
    expect(liveSnowCover(withForecast, T0 - 60_000, options(0.1))).toBe(
      liveSnowCover(past.slice(0, -1), T0 - 60_000, options(0.1)),
    );
  });

  it('starts again from the simulated cover after a hole of more than three hours', () => {
    const first = log(30, () => ({ kind: 'snow', precipMmH: 8 }), T0 - 80 * HOUR);
    const second = log(30, () => ({ tempC: -3 }), T0 - 29 * HOUR);
    expect(second[0].ms - first.at(-1).ms).toBe(22 * HOUR);
    const seen = [];
    const cover = liveSnowCover([...first, ...second], T0, {
      seedCover: (ms) => (seen.push(ms), 0.35),
      summerAt: () => false,
    });
    // The stretch is the second one: the first is full of snow and does not count.
    expect(seen).toEqual([second[0].ms]);
    expect(cover).toBeCloseTo(0.35, 10);
    // A hole of exactly three hours still belongs to one stretch.
    const early = log(20, () => ({}), T0 - 60 * HOUR);
    const late = log(30, () => ({}), early.at(-1).ms + MAX_HOLE_MS);
    seen.length = 0;
    liveSnowCover([...early, ...late], late.at(-1).ms, {
      seedCover: (ms) => (seen.push(ms), 0),
      summerAt: () => false,
    });
    expect(seen).toEqual([early[0].ms]);
  });

  it('changes by no more than 0.12 from one hour to the next, and is the same for the same log and clock', () => {
    const wild = log(150, (i) =>
      i % 7 < 3 ? { kind: 'snow', precipMmH: i % 5 } : { tempC: i % 9 },
    );
    let last = null;
    for (let i = 60; i < 150; i++) {
      const cover = liveSnowCover(wild, wild[i].ms, options(0.3));
      expect(cover).toBe(liveSnowCover(wild, wild[i].ms, options(0.3)));
      if (last !== null) expect(Math.abs(cover - last)).toBeLessThanOrEqual(0.12);
      last = cover;
    }
  });

  it('is the same cover at any moment of an hour: it steps at the hour, and the clock inside it changes nothing', () => {
    const rows = log(48, (i) => (i % 3 === 0 ? { kind: 'snow', precipMmH: 1 } : {}));
    const a = liveSnowCover(rows, T0, options());
    for (const minute of [1, 17, 59]) {
      expect(liveSnowCover(rows, T0 + minute * 60_000, options())).toBe(a);
    }
  });
});

describe('a sleep and the seed (the log the connector keeps)', () => {
  const answerAt = (now, past, future = 24) =>
    Array.from({ length: past + future }, (_, i) => ({
      ms: now - (past - 1 - i) * HOUR - 0,
      code: 71,
      tempC: -4,
      precipMmH: 1,
    }));
  const reduce = (rows) =>
    rows.map((r) => ({ ms: r.ms, kind: 'snow', tempC: r.tempC, precipMmH: r.precipMmH }));

  it('uses one limit for "a hole" in the snow cover and for "seed the log again"', () => {
    expect(STALE_AFTER).toBe(MAX_HOLE_MS);
  });

  it('after a sleep of 28 to 48 hours the next answer is seeded and the cover is live again; without the seed it would not be', () => {
    // A first answer (the seed of a new install: 72 past hours and 24 ahead), then a sleep, then the next hourly answer.
    const first = answerAt(T0, 72);
    for (const sleep of [20, 26, 28, 30, 40, 47]) {
      const wake = T0 + sleep * HOUR;
      let log = mergeLog([], first);
      const seeded = needsSeed(log, wake);
      // The answer of the wake carries the past 72 hours when it was asked for, else the current hour and the 24 ahead.
      const next = seeded ? answerAt(wake, 72) : answerAt(wake, 1);
      log = mergeLog(log, next);
      expect(seeded, `${sleep} h`).toBe(sleep > 27);
      expect(liveSnowCover(reduce(log), wake, options(0.2)), `${sleep} h`).not.toBeNull();
    }
    // The cure is needed: the same 30 hour sleep with no seed leaves a hole, and the cover falls back to the simulated one.
    const unseeded = mergeLog(mergeLog([], first), answerAt(T0 + 30 * HOUR, 1));
    expect(liveSnowCover(reduce(unseeded), T0 + 30 * HOUR, options(0.2))).toBeNull();
  });
});

describe('the world with a snow log', () => {
  function make({ snowLog, ms = T0 }) {
    const state = { ms, snowLog };
    const clock = { now: () => state.ms };
    const time = createTime({
      clock,
      readZone: () => 'UTC',
      latitude: () => ATLANTA,
      longitude: () => -84.4,
    });
    const place = {
      get: () => ({ name: 'Test', latitude: ATLANTA, longitude: -84.4, source: 'default' }),
    };
    const world = createWorld({ clock, time, place, seed: 7, snowLog: () => state.snowLog });
    return { world, state };
  }
  const snowy = log(96, () => ({ kind: 'snow', precipMmH: 2, tempC: -4 }));

  it('gives the cover of the log, and the simulated one without a log or with a calendar of its own', () => {
    const { world, state } = make({ snowLog: null });
    const simulated = world.at(T0).snowCover;
    expect(simulated).toBe(
      snowCoverAt(
        7,
        { dayIndex: Math.floor(T0 / 86_400_000), dayOfYear: 10, minuteOfDay: 720 },
        ATLANTA,
      ),
    );
    state.snowLog = snowy;
    expect(world.at(T0).snowCover).toBe(1);
    expect(world.at(T0, { dayOfYear: 10 }).snowCover).toBe(simulated);
    expect(world.now().snowCover).toBe(1);
    state.snowLog = null;
    expect(world.now().snowCover).toBe(simulated); // `now()` knows the log changed by its identity
  });

  it('keeps a pinned snowfall at least half covered, as before', () => {
    const { world } = make({ snowLog: log(48) });
    world.preview.set({ kind: 'snow' });
    expect(world.at(T0).snowCover).toBeGreaterThanOrEqual(0.5);
  });
});

describe('an answer that arrives in the middle of an hour (the risk row of V7: no jump of the scene)', () => {
  const NOON = Date.UTC(2026, 0, 10, 13, 19); // 13:19
  const hourly = (start, count, make = () => ({})) =>
    Array.from({ length: count }, (_, i) => ({
      ms: start + i * HOUR,
      kind: 'rain',
      cloud: 0.8,
      precipMmH: 2,
      windMs: 4,
      windDeg: 200,
      tempC: 6,
      ...make(i),
    }));
  function make({ table, snowLog }) {
    const state = { table, snowLog };
    const clock = { now: () => NOON };
    const time = createTime({
      clock,
      readZone: () => 'UTC',
      latitude: () => ATLANTA,
      longitude: () => -84.4,
    });
    const place = {
      get: () => ({ name: 'Test', latitude: ATLANTA, longitude: -84.4, source: 'default' }),
    };
    const world = createWorld({
      clock,
      time,
      place,
      seed: 7,
      table: () => state.table,
      snowLog: () => state.snowLog,
    });
    return { world, state };
  }
  const first = Date.UTC(2026, 0, 10, 13, 0);

  it('an answer that repeats the hours it already had changes nothing, whatever it adds', () => {
    const before = hourly(first, 24);
    const { world, state } = make({ table: before, snowLog: log(48) });
    const a = world.now();
    // The next answer: new arrays, the same numbers for the same hours, one hour more on both sides.
    state.table = [
      ...hourly(first - HOUR, 1),
      ...structuredClone(before),
      ...hourly(first + 24 * HOUR, 1),
    ];
    state.snowLog = [...structuredClone(state.snowLog)];
    const b = world.now();
    expect(b.weather).toEqual(a.weather);
    expect(b.snowCover).toBe(a.snowCover);
    // (`today` may change: the extra hour makes more of the day live, and that is the point of an answer.)
  });

  it('a revised forecast moves the numbers by no more than the revision, and the kind and the rain fade as they do', () => {
    const { world, state } = make({ table: hourly(first, 24), snowLog: null });
    const a = world.now().weather;
    state.table = hourly(first, 24, () => ({ tempC: 7, precipMmH: 2.5, windMs: 5 }));
    const b = world.now().weather;
    expect(Math.abs(b.tempC - a.tempC)).toBeLessThanOrEqual(1 + 1e-9);
    expect(Math.abs(b.windMs - a.windMs)).toBeLessThanOrEqual(1 + 1e-9);
    expect(b.kind).toBe(a.kind);
    expect(b.source).toBe('live');
    // The rain amount is the 14:00 row's (a unit step at the hour) turned in over the half hour: 19 minutes in, it is 2.5 mm worth.
    expect(Math.abs(b.precipitation - a.precipitation)).toBeLessThan(0.1);
  });
});
