import { describe, expect, it } from 'vitest';
import { createWorld } from '../../app/page/world.js';
import { createTime } from '../../app/page/time.js';
import {
  MONTH_DAY,
  PREVIEW_DAY,
  PREVIEW_PLACES,
  PREVIEW_TEMPERATURES as PAGE_TEMPERATURES,
  TEMPERATURE_LIMITS,
  checkPreview,
  previewDay,
  previewPlace,
} from '../../app/page/world/preview.js';
import { SEASONS } from '../../app/page/world/season.js';
import { KINDS } from '../../app/page/world/weather.js';
import {
  PREVIEW_KINDS,
  PREVIEW_SEASONS,
  PREVIEW_TEMPERATURES,
  TEMPERATURE_LIMITS as MAIN_LIMITS,
  checkPreview as mainCheck,
  createWorldPreviewState,
} from '../../app/main/world-preview.js';

const ATLANTA = 33.7;
const SYDNEY = -33.9;
// 20 November 2026, noon UTC: autumn in Atlanta, and a day in which the simulation is not a snowfall.
const NOON = Date.UTC(2026, 10, 20, 12, 0);

function make({ latitude = ATLANTA, ms = NOON } = {}) {
  const state = { now: ms, latitude };
  const clock = { now: () => state.now };
  const time = createTime({
    clock,
    readZone: () => 'UTC',
    latitude: () => state.latitude,
    longitude: () => -84.4,
  });
  const place = {
    get: () => ({ name: 'Test', latitude: state.latitude, longitude: -84.4, source: 'default' }),
  };
  return { world: createWorld({ clock, time, place, seed: 20_261_127 }), state };
}

describe('host.world.preview', () => {
  it('is empty at the start and a world with no preview says live or simulated, never preview', () => {
    const { world } = make();
    expect(world.preview.active).toBeNull();
    expect(world.now().weather.source).toBe('simulated');
  });

  it('pins a named season to its middle on either hemisphere, and the snapshot says so', () => {
    for (const latitude of [ATLANTA, SYDNEY]) {
      const { world } = make({ latitude });
      for (const name of SEASONS) {
        world.preview.set({ season: name });
        const s = world.now();
        expect(s.season.name).toBe(name);
        expect(s.season.dayOfYear).toBe(previewDay(name, latitude));
        expect(s.weather.source).toBe('preview');
      }
    }
  });

  it('pins a month or a day of the year as the calendar has it', () => {
    const { world } = make();
    world.preview.set({ season: { month: 7 } });
    expect(world.now().season.dayOfYear).toBe(MONTH_DAY[6]);
    expect(world.now().season.name).toBe('summer');
    world.preview.set({ season: { dayOfYear: 20 } });
    expect(world.now().season.dayOfYear).toBe(20);
    expect(world.now().season.name).toBe('winter');
  });

  it('pins a kind of weather with its own look, its units and its storminess, and a snowfall puts snow on the ground', () => {
    const { world } = make();
    const plain = world.now();
    world.preview.set({ kind: 'storm' });
    const storm = world.now().weather;
    expect(storm).toMatchObject({ kind: 'storm', source: 'preview', cloud: 1, precipitation: 1 });
    expect(storm.storminess).toBeGreaterThan(0.95);
    expect(storm.windMs).toBeCloseTo(0.9 * 15, 6);
    expect(storm.tempC).toBe(storm.temperature);
    // The temperature is the moment's own when none is pinned.
    expect(storm.temperature).toBe(plain.weather.temperature);
    world.preview.set({ kind: 'snow' });
    const snow = world.now();
    expect(snow.weather.snowShare).toBe(1);
    expect(snow.weather.temperature).toBeLessThanOrEqual(0);
    expect(snow.snowCover).toBeGreaterThanOrEqual(0.5);
    world.preview.set({ kind: 'clear' });
    expect(world.now().snowCover).toBe(plain.snowCover);
  });

  it('pins a temperature on its own or with a kind, and a pinned temperature is kept even for snow', () => {
    const { world } = make();
    const plain = world.now().weather;
    world.preview.set({ temperatureC: 31 });
    const hot = world.now().weather;
    expect(hot).toMatchObject({ temperature: 31, tempC: 31, source: 'preview', kind: plain.kind });
    expect(hot.cloud).toBe(plain.cloud);
    world.preview.set({ kind: 'snow' });
    expect(world.now().weather.temperature).toBe(31);
  });

  it('a previewed season beats the calendar of its own of a scene, and a field set to null is let go', () => {
    const { world } = make();
    const fast = world.at(NOON, { dayOfYear: 196 });
    expect(fast.season.name).toBe('summer');
    world.preview.set({ season: 'winter', kind: 'fog' });
    expect(world.at(NOON, { dayOfYear: 196 }).season.name).toBe('winter');
    world.preview.set({ season: null });
    expect(world.at(NOON, { dayOfYear: 196 }).season.name).toBe('summer');
    expect(world.preview.active).toEqual({ kind: 'fog' });
    world.preview.set({ kind: null });
    expect(world.preview.active).toBeNull();
  });

  it('`active` is a frozen object that is new at each change, so `===` tells a change', () => {
    const { world } = make();
    world.preview.set({ season: 'summer' });
    const first = world.preview.active;
    expect(Object.isFrozen(first)).toBe(true);
    world.preview.set({ season: 'summer' }); // the same: no change
    expect(world.preview.active).toBe(first);
    world.preview.set({ kind: 'rain' });
    expect(world.preview.active).not.toBe(first);
    world.preview.clear();
    expect(world.preview.active).toBeNull();
    world.preview.clear();
    expect(world.preview.active).toBeNull();
  });

  it('now() is new when the preview changes and clear() returns the world as it was', () => {
    const { world } = make();
    const before = JSON.stringify(world.now());
    const same = world.now();
    expect(world.now()).toBe(same);
    world.preview.set({ season: 'spring', kind: 'rain', temperatureC: 4 });
    const pinned = world.now();
    expect(pinned).not.toBe(same);
    expect(pinned.weather).toMatchObject({ kind: 'rain', temperature: 4, source: 'preview' });
    world.preview.clear();
    expect(JSON.stringify(world.now())).toBe(before);
  });

  it('refuses a patch that does not fit and changes nothing', () => {
    const { world } = make();
    world.preview.set({ season: 'autumn' });
    const kept = world.preview.active;
    for (const bad of [
      null,
      'summer',
      [],
      { season: 'monsoon' },
      { season: { month: 13 } },
      { season: { month: 6, dayOfYear: 3 } },
      { season: 3 },
      { kind: 'hail' },
      { temperatureC: 99 },
      { temperatureC: Number.NaN },
      { temperatureC: '20' },
      { mood: 'happy' },
    ]) {
      expect(() => world.preview.set(bad)).toThrow(TypeError);
    }
    expect(world.preview.active).toBe(kept);
  });

  it('leaves the time of day, the local time and the live data alone', () => {
    const { world } = make();
    const plain = world.now();
    world.preview.set({ season: 'winter', kind: 'fog', temperatureC: -10 });
    const pinned = world.now();
    expect(pinned.local).toEqual(plain.local);
    expect(pinned.daylight).toEqual(plain.daylight);
    expect(pinned.ms).toBe(plain.ms);
  });
});

describe('the place of a preview (the dev kit)', () => {
  function withPlace() {
    let moved = null;
    const clock = { now: () => NOON };
    const place = {
      get: () =>
        moved ?? { name: 'Atlanta, GA', latitude: ATLANTA, longitude: -84.4, source: 'default' },
    };
    const time = createTime({
      clock,
      readZone: () => 'UTC',
      latitude: () => place.get().latitude,
      longitude: () => place.get().longitude,
    });
    const world = createWorld({
      clock,
      time,
      place,
      seed: 20_261_127,
      pinPlace: (to) => {
        moved = to;
      },
    });
    return { world, place };
  }

  it('moves the place of the world, and the seasons of a southern place come half a year later', () => {
    const { world, place } = withPlace();
    expect(world.now().season.name).toBe('autumn');
    world.preview.set({ place: 'sydney' });
    expect(place.get()).toMatchObject({ name: 'Sydney', latitude: -33.9, source: 'preview' });
    expect(world.now().season.name).toBe('spring');
    expect(world.preview.active).toEqual({ place: 'sydney' });
    expect(world.now().weather.source).toBe('preview');
    world.preview.set({ place: null });
    expect(place.get().source).toBe('default');
    expect(world.now().season.name).toBe('autumn');
    expect(world.preview.active).toBeNull();
  });

  it('a new place is a new snapshot with its own length of day, and the clock is not moved', () => {
    const { world } = withPlace();
    const before = world.now();
    world.preview.set({ place: 'reykjavik' });
    const north = world.now();
    expect(north).not.toBe(before);
    expect(north.daylight).not.toEqual(before.daylight);
    expect(north.local).toEqual(before.local);
    expect(north.ms).toBe(before.ms);
  });

  it('clear() lets go of the place with the rest, and a place needs a world that can move it', () => {
    const { world, place } = withPlace();
    world.preview.set({ place: 'london', kind: 'fog' });
    expect(place.get().name).toBe('London');
    world.preview.clear();
    expect(place.get().source).toBe('default');
    expect(world.preview.active).toBeNull();
    expect(() => world.preview.set({ place: 'atlantis' })).toThrow(TypeError);
    expect(() => world.preview.set({ place: 3 })).toThrow(TypeError);
    expect(place.get().source).toBe('default');
    // The world of a scene's own test (no `pinPlace`) has no place preview.
    expect(() => make().world.preview.set({ place: 'sydney' })).toThrow(TypeError);
  });

  it('the places of the list: ids that are different, coordinates to 0.1 degree, a southern one among them', () => {
    expect(new Set(PREVIEW_PLACES.map((p) => p.id)).size).toBe(PREVIEW_PLACES.length);
    for (const place of PREVIEW_PLACES) {
      expect(previewPlace(place.id)).toMatchObject({ latitude: place.latitude, source: 'preview' });
      expect(Math.round(place.latitude * 10) / 10).toBe(place.latitude);
      expect(Math.round(place.longitude * 10) / 10).toBe(place.longitude);
    }
    expect(PREVIEW_PLACES.some((p) => p.latitude < 0)).toBe(true);
    expect(previewPlace('atlantis')).toBeUndefined();
  });
});

describe('the rules of a preview', () => {
  it('names the seasons by their middles, as the farm house always did', () => {
    expect(PREVIEW_DAY).toEqual({ spring: 95, summer: 196, autumn: 293, winter: 15 });
    expect(MONTH_DAY).toHaveLength(12);
    expect(() => previewDay('monsoon', ATLANTA)).toThrow();
  });

  it('the main process and the page agree on what a patch may hold and on the lists', () => {
    expect(PREVIEW_SEASONS).toEqual(SEASONS);
    expect(PREVIEW_KINDS).toEqual(KINDS);
    expect(MAIN_LIMITS).toEqual(TEMPERATURE_LIMITS);
    expect(PREVIEW_TEMPERATURES).toEqual(PAGE_TEMPERATURES);
    for (const t of PREVIEW_TEMPERATURES) {
      expect(t).toBeGreaterThanOrEqual(TEMPERATURE_LIMITS.min);
      expect(t).toBeLessThanOrEqual(TEMPERATURE_LIMITS.max);
    }
    const cases = [
      {},
      { season: 'winter' },
      { season: null, kind: null, temperatureC: null },
      { season: { month: 12 } },
      { season: { dayOfYear: 365 } },
      { season: { dayOfYear: 366 } },
      { season: { month: 0 } },
      { season: 'Winter' },
      { kind: 'storm' },
      { kind: 'hail' },
      { kind: 3 },
      { temperatureC: -30 },
      { temperatureC: 50 },
      { temperatureC: 50.5 },
      { temperatureC: Number.POSITIVE_INFINITY },
      { season: 'summer', extra: 1 },
      null,
      undefined,
      'x',
      [],
      { season: { month: 5, extra: 1 } },
    ];
    for (const patch of cases) {
      expect(mainCheck(patch).ok, JSON.stringify(patch)).toBe(checkPreview(patch).ok);
    }
  });
});

describe('the session value in the main process', () => {
  it('keeps what is pinned, lets go of a field with null and of everything with clear', () => {
    const state = createWorldPreviewState();
    expect(state.get()).toEqual({});
    expect(state.change({ season: 'summer', kind: 'rain' })).toEqual({ ok: true, changed: true });
    expect(state.change({ season: 'summer' })).toEqual({ ok: true, changed: false });
    expect(state.change({ kind: null })).toEqual({ ok: true, changed: true });
    expect(state.get()).toEqual({ season: 'summer' });
    expect(state.clear()).toEqual({ ok: true, changed: true });
    expect(state.clear()).toEqual({ ok: true, changed: false });
    expect(state.get()).toEqual({});
  });

  it('refuses what does not fit and keeps what it had; the copy it gives is its own', () => {
    const state = createWorldPreviewState();
    state.change({ kind: 'fog' });
    expect(state.change({ kind: 'hail' })).toEqual({ ok: false });
    expect(state.change('rain')).toEqual({ ok: false });
    expect(state.change({ season: 'summer', temperatureC: 400 })).toEqual({ ok: false });
    expect(state.get()).toEqual({ kind: 'fog' });
    state.get().kind = 'storm';
    expect(state.get()).toEqual({ kind: 'fog' });
  });
});
