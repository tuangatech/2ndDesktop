// The parity tests below compare the module with the farm house's own files in `scenes/farmhouse/game/`. They exist only while
// both copies do: the refit of the farm house (v0.3, step V5b) deletes them with its copy, and the hash of its `view()` output
// over the same grid takes their place.
import { describe, expect, it } from 'vitest';
import {
  FULL_WIND_MS,
  KINDS,
  SNOW_BELOW,
  amountsOf,
  precipitationAmount,
  precipitationMm,
  simulatedWeather,
  snowCoverAt,
  storminess,
  unitsOf,
  weatherAt,
  windAmount,
} from '../../app/page/world/weather.js';
import { meanTemperature, northernDay, seasonOf, wrapDay } from '../../app/page/world/season.js';
import { seasonAt } from '../../scenes/farmhouse/game/season.js';
import * as farm from '../../scenes/farmhouse/game/weather.js';
import { worldGrid } from './fixtures/world-grid.js';

const GRID = worldGrid();

describe('host.world simulation equals the farm house (v0.3, step V5a, until the refit)', () => {
  it('the weather, the snow cover, the mean temperature and the storminess are the farm houses, exactly', () => {
    for (const c of GRID) {
      expect(weatherAt(c.seed, c.when, c.latitude)).toEqual(
        farm.weatherAt(c.seed, c.when, c.latitude),
      );
      expect(snowCoverAt(c.seed, c.when, c.latitude)).toBe(
        farm.snowCoverAt(c.seed, c.when, c.latitude),
      );
      expect(meanTemperature(c.when.dayOfYear, c.latitude)).toBe(
        farm.meanTemperature(c.when.dayOfYear, c.latitude),
      );
      const weather = farm.weatherAt(c.seed, c.when, c.latitude);
      expect(storminess(weather)).toBe(farm.stormness(weather));
    }
    expect(GRID.length).toBeGreaterThan(400);
  });

  it('the season name and the day on the northern curve are the farm houses, and the day is an exact integer', () => {
    for (const c of GRID) {
      const mine = seasonOf(c.when.dayOfYear, c.latitude);
      const theirs = seasonAt(c.when.dayOfYear, c.latitude);
      expect(mine.name).toBe(theirs.name);
      expect(mine.day).toBe(theirs.day);
      expect(Number.isInteger(mine.day)).toBe(true);
      expect(mine.south).toBe(c.latitude < 0);
      expect(mine.position).toBeGreaterThanOrEqual(0);
      expect(mine.position).toBeLessThan(1);
    }
  });

  it('the kinds are those of the farm house, in the same order', () => {
    expect(KINDS).toEqual(farm.KINDS);
    for (const kind of KINDS) expect(farm.previewWeather(kind, 10).cloud).toBeDefined();
  });
});

describe('amounts and units', () => {
  it('the rain table is pinned at its points', () => {
    expect(precipitationAmount(0)).toBe(0);
    expect(precipitationAmount(0.5)).toBe(0.25);
    expect(precipitationAmount(2.5)).toBe(0.6);
    expect(precipitationAmount(7.6)).toBe(1);
    expect(precipitationAmount(30)).toBe(1);
    expect(precipitationAmount(-1)).toBe(0);
    expect(precipitationAmount(1.5)).toBeCloseTo(0.425, 12);
  });

  it('the wind is the speed over 15 m/s, at most 1', () => {
    expect(windAmount(0)).toBe(0);
    expect(windAmount(7.5)).toBe(0.5);
    expect(windAmount(FULL_WIND_MS)).toBe(1);
    expect(windAmount(40)).toBe(1);
  });

  it('amountsOf maps weather@1 to the amounts, and fog and snow come from the kind', () => {
    const base = { cloud: 0.4, precipMmH: 2.5, windMs: 3, tempC: 4 };
    expect(amountsOf({ ...base, kind: 'rain' })).toEqual({
      cloud: 0.4,
      precipitation: 0.6,
      fog: 0,
      wind: 0.2,
      snowShare: 0,
      temperature: 4,
    });
    expect(amountsOf({ ...base, kind: 'fog' }).fog).toBe(1);
    expect(amountsOf({ ...base, kind: 'snow' }).snowShare).toBe(1);
    expect(amountsOf({ ...base, kind: 'snow', cloud: 7 }).cloud).toBe(1);
  });

  it('a hole in the data is a calm 0 and never a downpour or a NaN (the last line of defence)', () => {
    for (const bad of [NaN, undefined, null, Infinity, -Infinity]) {
      const a = amountsOf({ kind: 'rain', cloud: bad, precipMmH: bad, windMs: bad, tempC: 5 });
      expect(a.precipitation).toBe(0);
      expect(a.wind).toBe(0);
      expect(a.cloud).toBe(0);
      expect(precipitationAmount(bad)).toBe(0);
      expect(windAmount(bad)).toBe(0);
    }
    expect(amountsOf({ kind: 'rain' })).toMatchObject({ cloud: 0, precipitation: 0, wind: 0 });
  });

  it('units and amounts are inverse of each other (within one rounding step) below the full values', () => {
    for (let mm = 0; mm <= 7.6; mm += 0.1) {
      expect(precipitationMm(precipitationAmount(mm))).toBeCloseTo(mm, 9);
    }
    for (let a = 0; a <= 1; a += 0.01) {
      expect(precipitationAmount(precipitationMm(a))).toBeCloseTo(a, 9);
      expect(
        windAmount(unitsOf({ precipitation: 0, wind: a, temperature: 0 }, 1, GRID[0].when).windMs),
      ).toBeCloseTo(a, 9);
    }
  });

  it('a simulated snapshot weather carries both, tied by the same table, with the source and the storminess', () => {
    for (const c of GRID.filter((_, i) => i % 7 === 0)) {
      const w = simulatedWeather(c.seed, c.when, c.latitude);
      const plain = weatherAt(c.seed, c.when, c.latitude);
      expect(w.source).toBe('simulated');
      expect(w).toMatchObject(plain);
      expect(w.tempC).toBe(w.temperature);
      expect(w.precipMmH).toBeCloseTo(precipitationMm(w.precipitation), 12);
      expect(w.windMs).toBeCloseTo(w.wind * FULL_WIND_MS, 12);
      expect(Number.isFinite(w.windDeg) && w.windDeg >= 0 && w.windDeg < 360).toBe(true);
      expect(w.storminess).toBe(storminess(plain));
      // The units give the same amounts back (the rain within one rounding step).
      const back = amountsOf({
        kind: w.kind,
        cloud: w.cloud,
        precipMmH: w.precipMmH,
        windMs: w.windMs,
        tempC: w.tempC,
      });
      expect(back.precipitation).toBeCloseTo(plain.precipitation, 9);
      expect(back.wind).toBeCloseTo(plain.wind, 9);
    }
  });
});

describe('the simulation as a curve', () => {
  const when = (dayIndex, dayOfYear, minuteOfDay) => ({ dayIndex, dayOfYear, minuteOfDay });

  it('the wind direction turns the short way over the first 30 minutes of a block and never snaps', () => {
    const jump = (a, b) => Math.abs(((b - a + 540) % 360) - 180);
    let biggest = 0;
    const settled = new Set();
    for (const seed of [1, 20_261_129]) {
      for (let day = 0; day < 6; day++) {
        let last = null;
        for (let minute = 0; minute < 1440; minute += 1) {
          const dayIndex = 20_000 + day + Math.floor(minute / 1440);
          const m = minute % 1440;
          const w = simulatedWeather(seed, when(dayIndex, 100 + day, m), 33.7);
          if (last !== null) biggest = Math.max(biggest, jump(last, w.windDeg));
          if (m % 240 === 100) settled.add(w.windDeg);
          last = w.windDeg;
        }
      }
    }
    // One minute moves at most the steepest part of the S curve over the longest turn: 180 degrees in 30 minutes, 1.5 x 6.
    expect(biggest).toBeLessThan(15);
    expect(settled.size).toBeGreaterThan(10);
    // Across midnight too (the block before is the last one of the day before).
    const before = simulatedWeather(7, when(20_000, 100, 1439), 33.7).windDeg;
    const after = simulatedWeather(7, when(20_001, 101, 0), 33.7).windDeg;
    expect(jump(before, after)).toBeLessThan(15);
  });

  it('the same inputs give the same weather, and another seed gives another year', () => {
    const a = when(20_000, 100, 700);
    expect(weatherAt(5, a, 33.7)).toEqual(weatherAt(5, a, 33.7));
    let differs = false;
    for (let d = 0; d < 60 && !differs; d++) {
      differs =
        weatherAt(5, when(20_000 + d, 100 + d, 700), 33.7).kind !==
        weatherAt(6, when(20_000 + d, 100 + d, 700), 33.7).kind;
    }
    expect(differs).toBe(true);
  });

  it('the day and the year boundaries have no jump in the position or the temperature', () => {
    expect(Math.abs(seasonOf(365, 33.7).position - seasonOf(1, 33.7).position)).toBeGreaterThan(
      0.9,
    );
    // position wraps from just below 1 to 0 (a year), but the numbers a scene draws from it are continuous: the mean temperature
    expect(meanTemperature(365, 33.7)).toBe(meanTemperature(1, 33.7));
    const end = weatherAt(3, when(20_453, 365, 1439.5), 33.7);
    const start = weatherAt(3, when(20_454, 1, 0), 33.7);
    expect(Math.abs(end.temperature - start.temperature)).toBeLessThan(0.3);
    for (const minute of [239.5, 479.5, 1199.5]) {
      const before = weatherAt(3, when(20_000, 100, minute), 33.7);
      const after = weatherAt(3, when(20_000, 100, minute + 1), 33.7);
      expect(Math.abs(before.temperature - after.temperature)).toBeLessThan(0.3);
      expect(Math.abs(before.cloud - after.cloud)).toBeLessThan(0.1);
    }
  });

  it('the southern hemisphere is the same curve half a year later', () => {
    for (let day = 1; day <= 365; day += 17) {
      expect(northernDay(day, -33.9)).toBe(wrapDay(day + 183));
      expect(meanTemperature(day, -33.7)).toBeCloseTo(
        meanTemperature(wrapDay(day + 183), 33.7),
        12,
      );
    }
    expect(seasonOf(15, -33.9).name).toBe('summer');
    expect(seasonOf(15, 33.7).name).toBe('winter');
  });

  it('every weather kind is reachable, and snow is never chosen in summer or above the snow temperature', () => {
    const seen = new Set();
    for (let dayIndex = 20_000; dayIndex < 20_000 + 3 * 365; dayIndex++) {
      const dayOfYear = ((dayIndex - 20_000) % 365) + 1;
      for (let block = 0; block < 6; block++) {
        const w = weatherAt(11, when(dayIndex, dayOfYear, block * 240 + 120), 40);
        seen.add(w.kind);
        if (w.kind === 'snow') {
          expect(seasonOf(dayOfYear, 40).name).not.toBe('summer');
          expect(w.temperature).toBeLessThanOrEqual(SNOW_BELOW + 0.25);
        }
      }
    }
    expect([...seen].sort()).toEqual([...KINDS].sort());
  });
});
