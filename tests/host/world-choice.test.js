import { describe, expect, it } from 'vitest';
import { createTime } from '../../app/page/time.js';
import { createWorld } from '../../app/page/world.js';
import {
  chosenDay,
  chosenSunDay,
  halfDayElapsed,
  halfDayWinter,
  heldKind,
  seasonFade,
} from '../../app/page/world/choice.js';
import { previewDay } from '../../app/page/world/preview.js';
import { northernDay } from '../../shared/year.js';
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
const halfday = { season: 'halfday', weather: 'auto', startedAt: null };
/** A moment on this computer's own wall clock (the year in 12 hours follows it). */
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

describe('the year in 12 hours (DEC-230)', () => {
  const HALF = 12 * HOUR;

  it("starts on 1 January at 6 and again at 18 o'clock, a month about every hour", () => {
    for (const start of [local(2026, 11, 20, 6), local(2026, 11, 20, 18)]) {
      expect(halfDayElapsed(start)).toBe(0);
      expect(chosenDay(halfday, start + MINUTE, ATLANTA)).toBe(1);
      expect(halfDayElapsed(start + HALF / 2)).toBeCloseTo(182.5, 6);
      // The first day of each month is about an hour after the one before: 1 February at about 7, 1 July just before 12.
      const firstOf = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
      for (const day of firstOf) {
        const ms = start + ((day - 1) / 365) * HALF + 1;
        expect(chosenDay(halfday, ms, ATLANTA)).toBe(day);
      }
      expect(chosenDay(halfday, start - MINUTE, ATLANTA)).toBe(365);
    }
    expect(chosenDay(halfday, local(2026, 11, 20, 7, 2), ATLANTA)).toBe(32); // February at 7
  });

  it('counts the hours after midnight as the night that began the evening before', () => {
    expect(halfDayElapsed(local(2026, 11, 21, 0, 0))).toBeCloseTo(182.5, 6);
    expect(halfDayElapsed(local(2026, 11, 21, 5, 59))).toBeGreaterThan(364);
    // The same on every real day, and the same whatever happened before.
    expect(chosenDay(halfday, local(2027, 3, 3, 15), ATLANTA)).toBe(
      chosenDay(halfday, local(2026, 11, 20, 15), ATLANTA),
    );
    expect(chosenDay(halfday, local(2026, 11, 20, 3), ATLANTA)).toBe(
      chosenDay(halfday, local(2026, 11, 20, 15), ATLANTA),
    );
  });

  it('shows the season of the hour: spring in the morning, summer at midday, autumn in the afternoon', () => {
    const at = (h) => make({ choice: halfday, ms: local(2026, 11, 20, h) }).world.now().season.name;
    expect([at(6), at(9), at(12), at(15), at(17)]).toEqual([
      'winter',
      'spring',
      'summer',
      'autumn',
      'winter',
    ]);
  });

  it('has no step in the sun at any minute, and none where the year starts again', () => {
    const { time } = make({ choice: halfday });
    const evening = local(2026, 11, 20, 18);
    const length = (ms) => time.sun(ms).dayLengthMinutes;
    // A day of the year passes in two minutes here, so the day length changes most at the equinoxes (about a minute and a
    // half for each real minute); a step would be many times that.
    let last = length(evening - HALF);
    let widest = 0;
    for (let m = 1; m <= 24 * 60; m++) {
      const next = length(evening - HALF + m * MINUTE);
      widest = Math.max(widest, Math.abs(next - last));
      last = next;
    }
    expect(widest).toBeLessThan(2);
    expect(Math.abs(length(evening + 1) - length(evening - 1))).toBeLessThan(0.01);
    expect(chosenSunDay(halfday, local(2026, 11, 20, 9), ATLANTA)).toBeCloseTo(92.25, 6);
  });

  it('counts a night of 11 or 13 hours (the clocks changing) as one year with no step in it', () => {
    // The nights the clocks change in the computer's zone (a zone with no change gives two ordinary nights).
    for (const [y, mo, d] of [
      [2026, 3, 7],
      [2026, 10, 31],
    ]) {
      const from = local(y, mo, d, 18);
      const to = local(y, mo, d + 1, 6);
      let last = halfDayElapsed(from);
      for (let ms = from + 10 * MINUTE; ms < to; ms += 10 * MINUTE) {
        const here = halfDayElapsed(ms);
        expect(here - last).toBeLessThan(365 / 20); // never more than a twentieth of a year in 10 minutes
        expect(here).toBeGreaterThanOrEqual(last);
        last = here;
      }
      expect(halfDayElapsed(to - 1)).toBeGreaterThan(364.9);
    }
  });

  it('holds no weather: it is simulated by the season showing', () => {
    expect(heldKind(halfday, 'summer')).toBeNull();
  });
});

describe('the winter of the year in 12 hours (DEC-231)', () => {
  const halfday = { season: 'halfday', weather: 'auto', startedAt: null };
  const now = (h, mi = 0) => make({ choice: halfday, ms: local(2026, 11, 20, h, mi) }).world.now();

  it('snows at the start and the end of each year, lies through January and is gone before March', () => {
    for (const hour of [6, 18]) {
      expect(now(hour)).toMatchObject({ snowCover: 1, weather: { kind: 'snow' } });
      expect(now(hour).weather.precipitation).toBeGreaterThan(0);
      expect(now(hour).weather.temperature).toBeLessThan(0);
    }
    expect(now(7).snowCover).toBe(1); // February at 7: the snow begins to melt
    expect(now(7, 30).snowCover).toBeGreaterThan(0.2);
    expect(now(7, 30).snowCover).toBeLessThan(0.8);
    for (const hour of [8, 12, 15]) expect(now(hour).snowCover).toBe(0);
    expect(now(17, 45).snowCover).toBeGreaterThan(0.9); // late December
  });

  it('comes and goes without a step, at any minute of the day', () => {
    const { world, state } = make({ choice: halfday, ms: local(2026, 11, 20, 0, 0) });
    let last = world.now();
    for (let m = 1; m <= 24 * 60; m++) {
      state.now = local(2026, 11, 20, 0, 0) + m * MINUTE;
      const here = world.now();
      expect(Math.abs(here.snowCover - last.snowCover)).toBeLessThan(0.08);
      last = here;
    }
    // The snowfall itself, over the minutes it fades in (early December, about 17:00 to 17:40).
    for (let day = 340; day < 348; day += 0.5) {
      const step = halfDayWinter(day + 0.5, ATLANTA).falling - halfDayWinter(day, ATLANTA).falling;
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThan(0.1);
    }
  });

  it('is in the summary of today too, for the whole of a winter day shown', () => {
    const { today } = now(6, 10);
    expect(today.lowC).toBeLessThanOrEqual(-1);
    expect(today.highC).toBeLessThanOrEqual(-1);
  });

  it('is not in the summary of a day shown in another season', () => {
    // The real day runs through two shown years, so its hours hold winters; a summer day shown has none.
    for (const hour of [9, 13, 15]) expect(now(hour).today.lowC).toBeGreaterThan(0);
  });

  it('is half a year later in the south', () => {
    expect(halfDayWinter(195, -33.9)).toEqual(halfDayWinter(northernDay(195, -33.9), 33.9));
    expect(halfDayWinter(195, -33.9).cover).toBe(1);
    expect(halfDayWinter(13, -33.9)).toEqual({ falling: 0, cover: 0 });
  });

  it('is of the year in 12 hours only, and gives way to a season the dev kit pins', () => {
    const at = local(2026, 11, 20, 6, 0);
    const other = make({ choice: { season: 'year', weather: 'auto', startedAt: at }, ms: at });
    const pinned = make({ choice: halfday, ms: at });
    pinned.world.preview.set({ season: 'summer' });
    expect(pinned.world.now().snowCover).toBe(0);
    expect(pinned.world.now().weather.kind).not.toBe('snow');
    // The year in 12 days starts on the same day of January and keeps the weather the simulation draws.
    expect(other.world.now().snowCover).toBe(0);
  });
});

describe('the weather where a quick year changes season (DEC-230)', () => {
  const halfday = { season: 'halfday', weather: 'auto', startedAt: null };

  it('never jumps from one minute to the next', () => {
    const { world, state } = make({ choice: halfday });
    const worst = { cloud: 0, precipitation: 0 };
    let last = null;
    const from = local(2026, 11, 1);
    for (let m = 0; m <= 10 * 24 * 60; m++) {
      state.now = from + m * MINUTE;
      const { weather } = world.now();
      for (const name of Object.keys(worst)) {
        if (last) worst[name] = Math.max(worst[name], Math.abs(weather[name] - last[name]));
      }
      last = weather;
    }
    expect(worst.cloud).toBeLessThan(0.1);
    expect(worst.precipitation).toBeLessThan(0.1);
  });

  it('fades for half an hour after a season starts, in either quick year', () => {
    // Spring starts on day 60: in the year in 12 hours just before 8 o'clock, in the year in 12 days on the second day.
    const spring = local(2026, 11, 20, 6) + (59 / 365) * 12 * HOUR;
    expect(seasonFade(halfday, spring - MINUTE, ATLANTA)).toBeNull();
    expect(seasonFade(halfday, spring + MINUTE, ATLANTA)).toMatchObject({ day: 59 });
    expect(seasonFade(halfday, spring + 31 * MINUTE, ATLANTA)).toBeNull();
    const slow = NOON + (59 / (365 / 12)) * DAY;
    expect(seasonFade(year(), slow + 15 * MINUTE, ATLANTA).share).toBeCloseTo(0.5, 1);
    expect(seasonFade(year(), slow + 31 * MINUTE, ATLANTA)).toBeNull();
    expect(seasonFade(held('spring'), spring, ATLANTA)).toBeNull();
  });
});
