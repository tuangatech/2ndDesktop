import { describe, expect, it } from 'vitest';
import { createTime } from '../../app/page/time.js';
import { createWorld } from '../../app/page/world.js';
import { chosenDay, chosenSunDay, heldKind } from '../../app/page/world/choice.js';
import { previewDay } from '../../app/page/world/preview.js';
import { SEASONS } from '../../app/page/world/season.js';
import { seasonKinds } from '../../app/page/world/weather.js';

const ATLANTA = 33.7;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const MINUTE = 60_000;
// 20 November 2026, noon UTC: autumn in Atlanta.
const NOON = Date.UTC(2026, 10, 20, 12, 0);

const year = (startedAt = NOON) => ({ season: 'year', weather: 'auto', startedAt });
const held = (season, weather = 'auto') => ({ season, weather, startedAt: null });

function make({ choice = null, ms = NOON, rows = null } = {}) {
  const state = { now: ms };
  const clock = { now: () => state.now };
  const time = createTime({
    clock,
    readZone: () => 'UTC',
    latitude: () => ATLANTA,
    longitude: () => -84.4,
    sunDay: choice ? (at) => chosenSunDay(choice, at, ATLANTA) : undefined,
  });
  const place = { get: () => ({ latitude: ATLANTA, longitude: -84.4 }) };
  const world = createWorld({
    clock,
    time,
    place,
    seed: 20_261_127,
    table: () => rows,
    choice,
  });
  return { world, time, state };
}

/** A live table around NOON that no simulation of a held season would give. */
const liveRows = [-1, 0, 1, 2].map((h) => ({
  ms: NOON + h * HOUR,
  kind: 'fog',
  cloud: 1,
  precipMmH: 0,
  windMs: 1,
  windDeg: 90,
  tempC: 41,
}));

describe('the chosen season and weather', () => {
  it('offers the kinds that fit a season: no storm in winter, snow in winter only', () => {
    expect(seasonKinds('winter')).toEqual([
      'clear',
      'partly',
      'cloudy',
      'fog',
      'drizzle',
      'rain',
      'snow',
    ]);
    for (const season of ['spring', 'summer', 'autumn']) {
      expect(seasonKinds(season)).toEqual([
        'clear',
        'partly',
        'cloudy',
        'fog',
        'drizzle',
        'rain',
        'storm',
      ]);
    }
  });

  it('holds a weather only in a held season that it fits', () => {
    expect(heldKind(null, 'winter')).toBeNull();
    expect(heldKind(held('winter'), 'winter')).toBeNull();
    expect(heldKind(held('winter', 'snow'), 'winter')).toBe('snow');
    expect(heldKind(held('summer', 'snow'), 'summer')).toBeNull();
    expect(heldKind(held('winter', 'storm'), 'winter')).toBeNull();
    expect(heldKind({ season: 'year', weather: 'rain', startedAt: 0 }, 'summer')).toBeNull();
  });

  it('runs the year in 12 days from the first of January, as the farm house did', () => {
    // A twelfth of a year (365/12 days) passes in each real day, counted from the moment it was switched on.
    const quick = (ms) => 1 + (Math.floor(((Math.max(0, ms - NOON) / DAY) * 365) / 12) % 365);
    expect(chosenDay(year(), NOON, ATLANTA)).toBe(1);
    expect(chosenDay(year(), NOON - DAY, ATLANTA)).toBe(1); // a clock set back
    for (let h = 0; h <= 13 * 24; h++) {
      const ms = NOON + h * HOUR;
      expect(chosenDay(year(), ms, ATLANTA)).toBe(quick(ms));
    }
    expect(make({ choice: year(), ms: NOON + 6.5 * DAY }).world.now().season.name).toBe('summer');
  });
});

describe('host.world in a simulated world', () => {
  it('shows a held season on the real date and clock, and never the live table', () => {
    for (const season of SEASONS) {
      const s = make({ choice: held(season), rows: liveRows }).world.now();
      expect(s.season.name).toBe(season);
      expect(s.season.dayOfYear).toBe(previewDay(season, ATLANTA));
      expect(s.local).toMatchObject({ month: 11, day: 20, hour: 12 });
      expect(s.weather.source).toBe('simulated');
      expect(s.weather.temperature).toBeLessThan(40);
    }
    expect(make({ rows: liveRows }).world.now().weather.source).toBe('live');
  });

  it('keeps a held weather at every hour, and "today" says the same', () => {
    const { world } = make({ choice: held('summer', 'rain') });
    for (let h = 0; h < 72; h += 3) {
      const s = world.at(NOON + h * HOUR);
      expect(s.weather).toMatchObject({ kind: 'rain', source: 'simulated' });
      expect(s.today.kind).toBe('rain');
    }
  });

  it('snows only at or below freezing, with snow on the ground', () => {
    const { world } = make({ choice: held('winter', 'snow') });
    for (let h = 0; h < 72; h += 3) {
      const s = world.at(NOON + h * HOUR);
      expect(s.weather.kind).toBe('snow');
      expect(s.weather.temperature).toBeLessThanOrEqual(0);
      expect(s.snowCover).toBeGreaterThanOrEqual(0.5);
      expect(s.today.highC).toBeLessThanOrEqual(0);
    }
  });

  it('beats a calendar of a scene, and a preview beats it', () => {
    const { world } = make({ choice: held('winter', 'snow') });
    expect(world.at(NOON, { dayOfYear: 196 }).season.name).toBe('winter');
    world.preview.set({ season: 'summer' });
    // The held snow does not fit the previewed summer, so the summer's own weather shows.
    expect(world.now().season.name).toBe('summer');
    expect(world.now().weather.kind).not.toBe('snow');
    world.preview.set({ kind: 'fog' });
    expect(world.now().weather).toMatchObject({ kind: 'fog', source: 'preview' });
  });

  it('gives the day the length of the shown season, on the clock of the real date', () => {
    const minutes = (choice) => make({ choice }).world.now().daylight.dayLengthMinutes;
    expect(minutes(held('summer'))).toBeGreaterThan(14 * 60);
    expect(minutes(held('winter'))).toBeLessThan(10.5 * 60);
    expect(minutes(null)).toBeLessThan(10.5 * 60); // the real November day
    const { world } = make({ choice: held('summer') });
    expect(new Date(world.now().daylight.sunset).getUTCDate()).toBe(20);
  });

  it('moves the sun without a step through the year in 12 days, the turn of the year included', () => {
    const { time } = make({ choice: year() });
    // The day length now, minute by minute, across the real day in which the shown year starts again.
    let last = time.sun(NOON + 12 * DAY - 6 * HOUR).dayLengthMinutes;
    let widest = 0;
    for (let m = 1; m <= 12 * 60; m++) {
      const next = time.sun(NOON + 12 * DAY - 6 * HOUR + m * MINUTE).dayLengthMinutes;
      widest = Math.max(widest, Math.abs(next - last));
      last = next;
    }
    expect(widest).toBeLessThan(0.1);
  });
});
