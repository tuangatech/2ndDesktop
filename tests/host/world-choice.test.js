import { describe, expect, it } from 'vitest';
import { createTime } from '../../app/page/time.js';
import { createWorld } from '../../app/page/world.js';
import { chosenDay, chosenSunDay, dayYearElapsed, heldKind } from '../../app/page/world/choice.js';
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
const yearday = { season: 'yearday', weather: 'auto', startedAt: null };
/** A moment on this computer's own wall clock (the year in a day follows it). */
const local = (y, mo, d, h = 0, mi = 0, s = 0) => new Date(y, mo - 1, d, h, mi, s).getTime();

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

describe('the year in a day (DEC-119)', () => {
  it('starts on 1 January at midnight, changes month about every two hours and is bare winter again at the next midnight', () => {
    expect(dayYearElapsed(local(2026, 11, 20, 0, 0))).toBe(0);
    expect(chosenDay(yearday, local(2026, 11, 20, 0, 1), ATLANTA)).toBe(1);
    expect(dayYearElapsed(local(2026, 11, 20, 12, 0))).toBeCloseTo(182.5, 6);
    // The first day of each month is on the real clock about two hours apart: 1 February at about 2:02, 1 July at about 11:54.
    const firstOf = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
    firstOf.forEach((day, month) => {
      const ms = local(2026, 11, 20, 0, 0) + ((day - 1) / 365) * DAY + 1;
      expect(chosenDay(yearday, ms, ATLANTA)).toBe(day);
      expect(month).toBeGreaterThanOrEqual(0);
    });
    expect(chosenDay(yearday, local(2026, 11, 20, 23, 59), ATLANTA)).toBe(365);
    expect(chosenDay(yearday, local(2026, 11, 21, 0, 1), ATLANTA)).toBe(1);
    // The same on every real day, and the same whatever happened before.
    expect(chosenDay(yearday, local(2027, 3, 3, 15, 0), ATLANTA)).toBe(
      chosenDay(yearday, local(2026, 11, 20, 15, 0), ATLANTA),
    );
  });

  it('shows the season of the real hour: winter at night, spring in the morning, summer at noon, autumn at dusk', () => {
    const at = (h) =>
      make({ choice: yearday, ms: local(2026, 11, 20, h, 0) }).world.now().season.name;
    expect([at(1), at(7), at(13), at(19), at(23)]).toEqual([
      'winter',
      'spring',
      'summer',
      'autumn',
      'winter',
    ]);
  });

  it('has no step in the sun at any minute of the day, and none at midnight where the year starts again', () => {
    const { time } = make({ choice: yearday });
    const midnight = local(2026, 11, 21, 0, 0);
    const length = (ms) => time.sun(ms).dayLengthMinutes;
    // A day passes in five minutes here, so the day length changes most at the equinoxes (about half a minute of day length for each
    // real minute); a step would be many times that.
    let last = length(midnight - 12 * 60 * MINUTE);
    let widest = 0;
    for (let m = 1; m <= 24 * 60; m++) {
      const next = length(midnight - 12 * 60 * MINUTE + m * MINUTE);
      widest = Math.max(widest, Math.abs(next - last));
      last = next;
    }
    expect(widest).toBeLessThan(0.7);
    // At the turn of the year, the solstice, the day length is nearly flat: no step where the year starts again.
    expect(Math.abs(length(midnight + 1) - length(midnight - 1))).toBeLessThan(0.01);
    expect(chosenSunDay(yearday, local(2026, 11, 20, 6, 0), ATLANTA)).toBeCloseTo(92.25, 6);
  });

  it('counts a day of 23 or 25 hours (the clocks changing) as one year with no step in it', () => {
    // The days the clocks change in the computer's zone (a zone with no change gives two ordinary days: the test is the same).
    for (const [y, mo, d] of [
      [2026, 3, 8],
      [2026, 11, 1],
    ]) {
      const midnight = local(y, mo, d);
      const next = local(y, mo, d + 1);
      let last = dayYearElapsed(midnight);
      for (let ms = midnight + 10 * MINUTE; ms < next; ms += 10 * MINUTE) {
        const here = dayYearElapsed(ms);
        expect(here - last).toBeLessThan(365 / 20); // never more than a twentieth of a year in 10 minutes
        expect(here).toBeGreaterThanOrEqual(last);
        last = here;
      }
      expect(dayYearElapsed(next - 1)).toBeGreaterThan(364.9);
    }
  });

  it('holds no weather: it is simulated by the season showing', () => {
    expect(heldKind(yearday, 'summer')).toBeNull();
  });
});
