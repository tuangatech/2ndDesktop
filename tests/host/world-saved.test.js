import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSettingsStore, normalizeSettings } from '../../app/main/settings.js';
import {
  clockZone,
  networkView,
  shownWeather,
  weatherAllowed,
  weatherMenuItems,
} from '../../app/main/weather/allowance.js';
import {
  changedWorld,
  pageWorld,
  SEASONS,
  weathersOf,
  worldView,
} from '../../app/main/world-choice.js';
import { SEASONS as PAGE_SEASONS } from '../../app/page/world/season.js';
import { seasonKinds } from '../../app/page/world/weather.js';

// The saved world of the player (DEC-108; the plan's step 3b): what is kept, what the page is given, and that a simulated
// world asks for nothing.

const NOW = 1_800_000_000_000;
const simulated = (season = 'halfday', weather = 'auto', yearStartedAt = null) => ({
  mode: 'simulated',
  season,
  weather,
  yearStartedAt,
});

describe('the lists of the main process', () => {
  it('are those of the page, which trusts what it is given', () => {
    expect(SEASONS).toEqual(['halfday', 'year', ...PAGE_SEASONS]);
    for (const season of PAGE_SEASONS) {
      expect(weathersOf(season)).toEqual(['auto', ...seasonKinds(season)]);
    }
    expect(weathersOf('year')).toEqual(['auto']);
    expect(weathersOf('halfday')).toEqual(['auto']);
  });
});

describe('changedWorld', () => {
  it('starts at the year in 12 hours, which keeps no start moment', () => {
    expect(changedWorld(undefined, { mode: 'simulated' }, NOW + 0.5)).toEqual(simulated());
  });

  it('starts the year in 12 days from the moment it comes on', () => {
    expect(changedWorld(undefined, { mode: 'simulated', season: 'year' }, NOW + 0.5)).toEqual(
      simulated('year', 'auto', NOW),
    );
  });

  it('keeps the start while the year runs, and starts it again after real time or a held season', () => {
    const running = simulated('year', 'auto', NOW);
    expect(changedWorld(running, { season: 'year' }, NOW + 5000).yearStartedAt).toBe(NOW);
    for (const away of [{ mode: 'real' }, { season: 'summer' }]) {
      const left = changedWorld(running, away, NOW + 1000);
      expect(left.yearStartedAt).toBeNull();
      const back = changedWorld(left, { mode: 'simulated', season: 'year' }, NOW + 9000);
      expect(back.yearStartedAt).toBe(NOW + 9000);
    }
  });

  it('remembers season and weather through real time, and drops a weather a new season does not fit', () => {
    const snowing = simulated('winter', 'snow');
    const real = changedWorld(snowing, { mode: 'real' }, NOW);
    expect(real).toMatchObject({ mode: 'real', season: 'winter', weather: 'snow' });
    expect(changedWorld(real, { mode: 'simulated' }, NOW)).toEqual(snowing);
    expect(changedWorld(snowing, { season: 'summer' }, NOW).weather).toBe('auto');
  });

  it('refuses what it does not know, or a weather that does not fit', () => {
    for (const patch of [
      {},
      null,
      { mode: 'dream' },
      { season: 'monsoon' },
      { season: 3 },
      { yearStartedAt: 0 },
      { season: 'summer', weather: 'snow' },
      { season: 'year', weather: 'rain' },
    ]) {
      expect(changedWorld(simulated('summer'), patch, NOW)).toBeNull();
    }
  });
});

describe('worldView', () => {
  it('offers every season, and the weather of a held one only, each with its words', () => {
    const fresh = worldView(undefined);
    expect(fresh).toMatchObject({ mode: 'real', season: 'halfday', weather: 'auto', shows: true });
    expect(fresh.seasons.map((choice) => choice.value)).toEqual(SEASONS);
    expect(fresh.weathers).toEqual([]);
    for (const season of PAGE_SEASONS) {
      const { weathers } = worldView(simulated(season), { shows: false });
      expect(weathers.map((choice) => choice.value)).toEqual(weathersOf(season));
      expect(weathers.every((choice) => choice.label.length > 0)).toBe(true);
    }
    expect(fresh.seasons[0].label).toBe('A year in 12 hours');
    expect(fresh.seasons[1].label).toBe('A year in 12 days');
    expect(structuredClone(fresh)).toEqual(fresh);
  });
});

describe('the saved world', () => {
  let dir;
  let file;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fishtank-world-'));
    file = path.join(dir, 'settings.json');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('is real until the player chooses, and is read back by a new store', () => {
    const store = createSettingsStore({ file });
    expect(pageWorld(store.get())).toBeNull();
    expect(store.setWorld({ season: 'dream' }, NOW)).toBe(false);
    expect(fs.existsSync(file)).toBe(false);
    expect(store.setWorld({ mode: 'simulated', season: 'winter', weather: 'snow' }, NOW)).toBe(
      true,
    );
    expect(pageWorld(createSettingsStore({ file }).get())).toEqual({
      season: 'winter',
      weather: 'snow',
      startedAt: null,
    });
  });

  it('keeps only known words of a file edited by hand', () => {
    expect(normalizeSettings({ world: 'simulated' })).not.toHaveProperty('world');
    expect(normalizeSettings({ world: { mode: 'dream' } })).not.toHaveProperty('world');
    const odd = { mode: 'simulated', season: 'monsoon', weather: 'snow', yearStartedAt: 'now' };
    expect(normalizeSettings({ world: odd }).world).toEqual(simulated());
  });

  it('moves a saved year in a day to the year in 12 hours, and leaves every other choice (DEC-230)', () => {
    const old = { mode: 'simulated', season: 'yearday', weather: 'auto' };
    expect(normalizeSettings({ world: old }).world).toEqual(simulated('halfday'));
    expect(normalizeSettings({ world: { ...old, season: 'year' } }).world.season).toBe('year');
    expect(normalizeSettings({ world: { ...old, mode: 'real' } }).world.mode).toBe('real');
    expect(normalizeSettings({})).not.toHaveProperty('world');
  });
});

describe('a simulated world and the weather', () => {
  const place = { name: 'Oslo, Norway', latitude: 59.9, longitude: 10.7, zone: 'Europe/Oslo' };
  const settings = { consent: { weather: true }, place, world: simulated('summer') };

  it('asks for nothing and moves no clock, whatever the player or a stub said before', () => {
    expect(weatherAllowed(settings)).toBe(false);
    expect(weatherAllowed(settings, { stub: true })).toBe(false);
    expect(clockZone(settings, { granted: true })).toBeNull();
    const real = { ...settings, world: { ...settings.world, mode: 'real' } };
    expect(weatherAllowed(real)).toBe(true);
    expect(clockZone(real, { granted: true })).toBe('Europe/Oslo');
  });

  it('says so in the tray and in Settings, and offers no live weather there', () => {
    const shown = shownWeather(settings, { live: true });
    expect(shown.state).toBe('chosen');
    expect(weatherMenuItems(shown)).toEqual([]); // nothing to say in the tray (DEC-216)
    expect(networkView(settings, { live: true })).toMatchObject({
      status: 'Time and weather are simulated, so nothing is asked.',
      liveWeather: true, // the player's yes is kept for real time
    });
  });
});
