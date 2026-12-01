import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CACHE_FILE,
  applyAnswer,
  createWeatherCache,
  emptyCache,
  forPlace,
  liveRows,
  normalizeCache,
  samePlace,
  toFile,
} from '../../app/main/weather/cache.js';
import { LOG_MAX } from '../../app/main/weather/log.js';
import { parseForecast } from '../../app/main/weather/parse.js';
import { KINDS as PAGE_KINDS } from '../../app/page/world/weather.js';
import { KINDS } from '../../app/main/weather/wmo.js';

// The disk cache of the weather connector (v0.3, V7b): the file is not trusted, so every part of it is checked on the way in.
const read = (name) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const reykjavik = { latitude: 64.1, longitude: -21.9 };
const answer24 = parseForecast(read('open-meteo-reykjavik-24h.json'), reykjavik);
const answer96 = parseForecast(read('open-meteo-reykjavik-96h.json'), reykjavik);
const NOW = answer24.rows[2].ms + 20 * 60_000; // 20 minutes past the third hour of the recorded answer

/** What a file holds after a good answer. */
const good = () => toFile(applyAnswer(emptyCache(4 * 60_000), reykjavik, answer96, NOW));
const copy = (value) => structuredClone(value);

const folders = [];
afterEach(() => {
  while (folders.length) fs.rmSync(folders.pop(), { recursive: true, force: true });
});
const tempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'weather-cache-'));
  folders.push(dir);
  return dir;
};

describe('the kinds', () => {
  it('are the kinds of weather@1 that the world knows', () => {
    expect([...KINDS].sort()).toEqual([...PAGE_KINDS].sort());
  });
});

describe('an answer that was kept', () => {
  it('becomes the table, the time, the place and the log, with the offset of the install', () => {
    const state = applyAnswer(
      emptyCache(240_000),
      { latitude: 64.14, longitude: -21.88 },
      answer96,
      NOW,
    );
    expect(state).toMatchObject({ offsetMs: 240_000, fetchedAt: NOW, place: reykjavik });
    expect(state.rows).toEqual(answer96.rows);
    expect(state.log).toHaveLength(96);
  });

  it('adds to the log of the same place, hour by hour, and replaces the hours it has again', () => {
    const first = applyAnswer(emptyCache(), reykjavik, answer96, NOW);
    const second = applyAnswer(first, reykjavik, answer24, NOW + 3_600_000);
    expect(second.log).toHaveLength(96); // the 24 hours of the second answer are inside the 96 of the first
    expect(second.log.at(-1).ms).toBe(answer24.log.at(-1).ms);
    expect(second.rows).toEqual(answer24.rows);
    expect(second.fetchedAt).toBe(NOW + 3_600_000);
  });

  it('keeps at most the 192 rows of the log, the oldest go first', () => {
    const hour = 3_600_000;
    const rows = (from, n) =>
      Array.from({ length: n }, (_, i) => ({
        ms: from + i * hour,
        tempC: 1,
        code: 3,
        precipMmH: 0,
      }));
    const base = answer24.rows[0].ms;
    let state = emptyCache();
    state = applyAnswer(state, reykjavik, { rows: answer24.rows, log: rows(base, 150) }, NOW);
    state = applyAnswer(
      state,
      reykjavik,
      { rows: answer24.rows, log: rows(base + 100 * hour, 150) },
      NOW,
    );
    expect(state.log).toHaveLength(LOG_MAX);
    expect(state.log.at(-1).ms).toBe(base + 249 * hour);
  });

  it('starts the log again when the player chose another place (a snow record of one place is not the next one)', () => {
    const first = applyAnswer(emptyCache(), reykjavik, answer96, NOW);
    const elsewhere = { latitude: 52.5, longitude: 13.4 };
    const second = applyAnswer(first, elsewhere, answer24, NOW + 3_600_000);
    expect(second.log).toHaveLength(24);
    expect(second.place).toEqual(elsewhere);
    expect(second.offsetMs).toBe(first.offsetMs);
  });

  it('does not change what it is given', () => {
    const state = applyAnswer(emptyCache(), reykjavik, answer96, NOW);
    const before = copy(state);
    applyAnswer(state, reykjavik, answer24, NOW + 1);
    expect(state).toEqual(before);
  });
});

describe('the place', () => {
  it('is the same at the precision that leaves the machine, 0.1 degree', () => {
    expect(samePlace(reykjavik, { latitude: 64.12, longitude: -21.9 })).toBe(true);
    expect(samePlace(reykjavik, { latitude: 64.2, longitude: -21.9 })).toBe(false);
    expect(samePlace(reykjavik, null)).toBe(false);
    expect(samePlace({ latitude: 'x', longitude: 1 }, reykjavik)).toBe(false);
  });

  it('is the same across the date line (180 and -180 are one meridian, as in parseForecast)', () => {
    expect(samePlace({ latitude: 0, longitude: 179.96 }, { latitude: 0, longitude: -179.96 })).toBe(
      true,
    );
    expect(samePlace({ latitude: 0, longitude: 179.9 }, { latitude: 0, longitude: -179.9 })).toBe(
      false,
    );
  });

  it('keeps only the offset of a cache that is for another place', () => {
    const state = applyAnswer(emptyCache(77), reykjavik, answer96, NOW);
    expect(forPlace(state, reykjavik)).toBe(state);
    expect(forPlace(state, { latitude: 0, longitude: 0 })).toEqual(emptyCache(77));
  });
});

describe('the table for the world', () => {
  const state = applyAnswer(emptyCache(), reykjavik, answer24, NOW);

  it('is the rows while the table is live and for this place', () => {
    expect(liveRows(state, reykjavik, NOW)).toBe(state.rows);
    expect(liveRows(state, reykjavik, NOW + 24 * 3_600_000)).toBe(state.rows);
  });

  it('is null (simulated) when the table is more than a day old, from the future, for another place, or missing', () => {
    expect(liveRows(state, reykjavik, NOW + 24 * 3_600_000 + 1)).toBeNull();
    expect(liveRows(state, reykjavik, NOW - 3_600_000)).toBeNull();
    expect(liveRows(state, { latitude: 0, longitude: 0 }, NOW)).toBeNull();
    expect(liveRows(emptyCache(), reykjavik, NOW)).toBeNull();
  });
});

describe('what is read from the disk is not trusted', () => {
  it('comes back whole when it is good, and a good state written again reads the same', () => {
    const file = good();
    const state = normalizeCache(JSON.parse(JSON.stringify(file)));
    expect(state).toMatchObject({ offsetMs: 240_000, fetchedAt: NOW, place: reykjavik });
    expect(state.rows).toEqual(answer96.rows);
    expect(toFile(state)).toEqual(file);
  });

  it('is an empty cache for anything that is not a cache of this version', () => {
    for (const bad of [
      null,
      undefined,
      'text',
      5,
      [],
      {},
      { version: 2 },
      { ...good(), version: '1' },
    ]) {
      expect(normalizeCache(bad)).toEqual(emptyCache());
    }
  });

  it('drops the table and the log when the place is missing or wrong, and keeps a good offset', () => {
    for (const place of [
      undefined,
      null,
      'Reykjavik',
      { latitude: 99, longitude: 0 },
      { latitude: 1 },
    ]) {
      expect(normalizeCache({ ...good(), place })).toEqual(emptyCache(240_000));
    }
  });

  it('drops an offset that is out of range or no number', () => {
    for (const offsetMs of [-1, 600_000, 1e12, NaN, '5', null]) {
      expect(normalizeCache({ ...good(), offsetMs }).offsetMs).toBeNull(); // none picked yet, not 0
    }
  });

  it('drops the table, with its time, when one row is wrong, and keeps the log if it is good', () => {
    const breaks = [
      (row) => (row.kind = 'hail'),
      (row) => (row.ms += 1),
      (row) => (row.ms = 5),
      (row) => (row.cloud = 1.5),
      (row) => (row.tempC = 99),
      (row) => (row.windMs = -1),
      (row) => (row.windDeg = 400),
      (row) => (row.precipMmH = '2'),
      (row) => (row.tempC = NaN),
    ];
    for (const spoil of breaks) {
      const file = copy(good());
      spoil(file.rows[5]);
      const state = normalizeCache(file);
      expect(state.rows).toEqual([]);
      expect(state.fetchedAt).toBeNull();
      expect(state.log).toHaveLength(96);
    }
  });

  it('drops the log, and keeps the table, when one row of the log is wrong', () => {
    const breaks = [
      (row) => (row.code = 5000),
      (row) => (row.code = 1.5),
      (row) => (row.tempC = -200),
      (row) => (row.ms = 'x'),
      (row) => (row.precipMmH = 900),
    ];
    for (const spoil of breaks) {
      const file = copy(good());
      spoil(file.log[10]);
      const state = normalizeCache(file);
      expect(state.log).toEqual([]);
      expect(state.rows).toHaveLength(96);
    }
  });

  it('refuses rows that are out of order, repeated, too many, or not lists', () => {
    const swapped = copy(good());
    [swapped.rows[3], swapped.rows[4]] = [swapped.rows[4], swapped.rows[3]];
    expect(normalizeCache(swapped).rows).toEqual([]);
    const repeated = copy(good());
    repeated.rows[4] = { ...repeated.rows[3] };
    expect(normalizeCache(repeated).rows).toEqual([]);
    const long = copy(good());
    long.log = Array.from({ length: LOG_MAX + 1 }, (_, i) => ({
      ms: answer24.rows[0].ms + i * 3_600_000,
      tempC: 0,
      code: 0,
      precipMmH: 0,
    }));
    expect(normalizeCache(long).log).toEqual([]);
    for (const rows of ['rows', {}, 5, null])
      expect(normalizeCache({ ...good(), rows }).rows).toEqual([]);
  });

  it('refuses a table with a gap between two hours (the log may have gaps, the table may not)', () => {
    const gappy = copy(good());
    gappy.rows.splice(5, 1);
    const state = normalizeCache(gappy);
    expect(state.rows).toEqual([]);
    expect(state.fetchedAt).toBeNull();
    const sleepy = copy(good());
    sleepy.log.splice(5, 1);
    expect(normalizeCache(sleepy).log).toHaveLength(sleepy.log.length);
  });

  it('keeps no key that it does not know (a bad part is dropped, never repaired, and nothing extra goes on)', () => {
    const extra = copy(good());
    extra.rows[0].evil = 'x'.repeat(1000);
    extra.log[0].extra = { deep: [1, 2, 3] };
    const state = normalizeCache(extra);
    expect(Object.keys(state.rows[0]).sort()).toEqual(Object.keys(good().rows[1]).sort());
    expect(state.log[0]).not.toHaveProperty('extra');
    expect(JSON.stringify(state)).not.toContain('evil');
  });

  it('takes holes (null values) as they are: the world simulates over them', () => {
    const file = copy(good());
    Object.assign(file.rows[7], {
      cloud: null,
      precipMmH: null,
      windMs: null,
      windDeg: null,
      tempC: null,
    });
    Object.assign(file.log[7], { tempC: null, code: null, precipMmH: null });
    const state = normalizeCache(file);
    expect(state.rows).toHaveLength(96);
    expect(state.log).toHaveLength(96);
  });

  it('needs a time for the table, and no time means no table', () => {
    for (const fetchedAt of [null, 0, -5, NaN, '5', undefined]) {
      const state = normalizeCache({ ...good(), fetchedAt });
      expect(state.rows).toEqual([]);
      expect(state.fetchedAt).toBeNull();
    }
  });

  it('does not share its rows with the data it was given', () => {
    const file = good();
    const state = normalizeCache(file);
    state.rows[0].tempC = 123;
    expect(file.rows[0].tempC).not.toBe(123);
  });

  it('survives a fuzz of damaged files without throwing, and every number that comes out is finite or null', () => {
    const values = [null, NaN, Infinity, 'x', {}, [], 1e308, -1e308, true, '__proto__', undefined];
    let seed = 7;
    const next = (n) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    const text = JSON.stringify(good());
    let bad = 0;
    for (let round = 0; round < 1000; round++) {
      const file = JSON.parse(text);
      const target = [file, file.place, file.rows[next(96)], file.log[next(96)]][next(4)];
      const keys = Object.keys(target);
      target[keys[next(keys.length)]] = values[next(values.length)];
      const state = normalizeCache(JSON.parse(JSON.stringify(file)));
      for (const row of [...state.rows, ...state.log]) {
        for (const [key, value] of Object.entries(row)) {
          if (key !== 'kind' && value !== null && !Number.isFinite(value)) bad++;
        }
      }
    }
    expect(bad).toBe(0);
  });
});

describe('the file in the data folder', () => {
  it('reads nothing as an empty cache, writes a state and reads the same state again', () => {
    const dir = tempDir();
    const cache = createWeatherCache({ dir, now: () => NOW });
    expect(cache.load()).toEqual(emptyCache());
    const state = applyAnswer(emptyCache(99), reykjavik, answer96, NOW);
    cache.save(state);
    expect(cache.load()).toEqual(state); // the newest state that is not on the disk yet
    expect(cache.flush()).toBe(true);
    expect(fs.existsSync(path.join(dir, CACHE_FILE))).toBe(true);
    const again = createWeatherCache({ dir, now: () => NOW });
    expect(again.load()).toEqual(state);
  });

  it('holds only the cache: the rounded place, no name and no address', () => {
    const dir = tempDir();
    const cache = createWeatherCache({ dir, now: () => NOW });
    cache.save(
      applyAnswer(emptyCache(), { latitude: 64.1357, longitude: -21.8951 }, answer24, NOW),
    );
    cache.flush();
    const file = JSON.parse(fs.readFileSync(path.join(dir, CACHE_FILE), 'utf8'));
    expect(Object.keys(file).sort()).toEqual([
      'fetchedAt',
      'log',
      'offsetMs',
      'place',
      'rows',
      'version',
    ]);
    expect(file.place).toEqual(reykjavik);
  });

  it('starts empty from a damaged file (and moves it aside), and from text that is JSON but no cache', () => {
    const dir = tempDir();
    fs.writeFileSync(path.join(dir, CACHE_FILE), '{"version":1,"rows":[{"ms":');
    expect(createWeatherCache({ dir, now: () => NOW }).load()).toEqual(emptyCache());
    fs.writeFileSync(path.join(dir, CACHE_FILE), JSON.stringify({ hello: 'world' }));
    expect(createWeatherCache({ dir, now: () => NOW }).load()).toEqual(emptyCache());
  });

  it('keeps going when a write fails: it never throws, it reports, and the state is still the newest', () => {
    const dir = tempDir();
    const blocked = path.join(dir, 'a-file');
    fs.writeFileSync(blocked, 'x'); // a folder cannot be made under a file
    const errors = [];
    const cache = createWeatherCache({
      dir: path.join(blocked, 'sub'),
      now: () => NOW,
      onError: (e) => errors.push(e),
    });
    const state = applyAnswer(emptyCache(), reykjavik, answer24, NOW);
    cache.save(state);
    expect(() => cache.flush()).not.toThrow();
    expect(errors).toHaveLength(1);
    expect(cache.load()).toEqual(state);
  });
});
