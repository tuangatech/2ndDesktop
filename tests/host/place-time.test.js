// The time of a chosen city while live weather is on (DEC-105): which zone a scene's clock follows, what is saved with the
// place, and what `host.time` and `host.world` make of it. The computer of these tests is in New York.
import { describe, expect, it } from 'vitest';
import { clockZone, networkView } from '../../app/main/weather/allowance.js';
import { normalizePlace, normalizeZone } from '../../app/main/weather/default-place.js';
import { parseSearch } from '../../app/main/weather/geocode.js';
import { timeThere } from '../../app/page/citySearch.js';
import { createTime, longitudeNoonShiftMinutes } from '../../app/page/time.js';
import { createWorld } from '../../app/page/world.js';

const NY = 'America/New_York';
const LONDON = { name: 'London', latitude: 51.5, longitude: -0.1, zone: 'Europe/London' };
// 15 June 2026, 18:00 UTC: 14:00 in New York, 19:00 in London.
const EVENING = Date.UTC(2026, 5, 15, 18, 0);

const timeFor = (place, { placeZone = null, isOwnPlace } = {}) =>
  createTime({
    clock: { now: () => EVENING },
    readZone: () => NY,
    placeZone,
    isOwnPlace,
    latitude: () => place.latitude,
    longitude: () => place.longitude,
  });
const wall = (time, ms) => {
  const { hour, minute } = time.parts(ms);
  return `${hour}:${String(minute).padStart(2, '0')}`;
};

describe('which zone a scene follows', () => {
  const saved = (extra = {}) => ({ place: LONDON, consent: { weather: true }, ...extra });

  it("is the chosen city's while live weather is on, for a scene with the grant", () => {
    expect(clockZone(saved(), { granted: true })).toBe('Europe/London');
    expect(clockZone({ place: LONDON, network: 'allow' }, { granted: true })).toBe('Europe/London');
    // A development run against a stub counts as the yes, as for the requests.
    expect(clockZone({ place: LONDON }, { stub: true, granted: true })).toBe('Europe/London');
  });

  it("is the computer's otherwise", () => {
    expect(clockZone({ place: LONDON }, { granted: true })).toBeNull(); // no yes
    expect(clockZone(saved({ network: 'never' }), { stub: true, granted: true })).toBeNull();
    expect(clockZone(saved(), { granted: false })).toBeNull(); // a scene without the grant
    expect(clockZone({ network: 'allow' }, { granted: true })).toBeNull(); // the default place
    const { zone, ...old } = LONDON;
    expect(zone).toBeTruthy();
    expect(clockZone(saved({ place: old }), { granted: true })).toBeNull();
  });

  it('is said in "Network and place"', () => {
    const view = (settings) => networkView(settings, { live: false }).placeTime;
    expect(view(saved())).toBe('city');
    expect(view({ place: LONDON })).toBe('computer');
    const old = { name: 'London', latitude: 51.5, longitude: -0.1 };
    expect(view(saved({ place: old }))).toBe('unknown');
    // No yes, no city box: nothing to choose it again in.
    expect(view({ place: old })).toBe('computer');
    expect(view(saved({ place: old, network: 'never' }))).toBe('computer');
    expect(view({ network: 'allow' })).toBeNull(); // the default place says "(the default)"
  });
});

describe('what is saved with the city', () => {
  it('keeps a zone that Intl knows and drops any other', () => {
    expect(normalizeZone('Europe/London')).toBe('Europe/London');
    for (const bad of ['Mars/Olympus', '', 42, null, undefined, 'x'.repeat(80)]) {
      expect(normalizeZone(bad), String(bad)).toBeNull();
    }
    expect(normalizePlace(LONDON)).toEqual(LONDON);
    expect(normalizePlace({ ...LONDON, zone: 'Mars/Olympus' })).not.toHaveProperty('zone');
  });

  it('takes it from the answer of the city search, when there is one', () => {
    const town = (extra) => ({
      name: 'London',
      latitude: 51.5,
      longitude: -0.1,
      feature_code: 'PPLC',
      ...extra,
    });
    const answer = (item) => parseSearch(JSON.stringify({ results: [item] }))[0];
    expect(answer(town({ timezone: 'Europe/London' })).zone).toBe('Europe/London');
    expect(answer(town({}))).not.toHaveProperty('zone');
    expect(answer(town({ timezone: 'nonsense' }))).not.toHaveProperty('zone');
  });
});

describe('the clock of a chosen city', () => {
  it("shows the city's hour and day, and gives the computer's back without it", () => {
    expect(wall(timeFor(LONDON, { placeZone: 'Europe/London' }), EVENING)).toBe('19:00');
    expect(wall(timeFor(LONDON), EVENING)).toBe('14:00');
    // Half past eight in the evening in New York is already the next day in London.
    const late = Date.UTC(2026, 5, 16, 0, 30);
    expect(timeFor(LONDON, { placeZone: 'Europe/London' }).parts(late).day).toBe(16);
    expect(timeFor(LONDON).parts(late).day).toBe(15);
  });

  it('keeps the computer’s clock for a zone it does not know', () => {
    expect(wall(timeFor(LONDON, { placeZone: 'Mars/Olympus' }), EVENING)).toBe('14:00');
  });

  it('puts solar noon by the longitude however far the city is from the meridian of its zone', () => {
    const noon = (place, zone) => {
      const time = timeFor(place, { placeZone: zone });
      return wall(time, time.sun(EVENING).noon);
    };
    // Astronomical noon on 15 June: Madrid 14:15, Chengdu 13:04. Under the 15-degree limit of DEC-64 they were 13:00 and 12:00.
    expect(noon({ latitude: 40.4, longitude: -3.7 }, 'Europe/Madrid')).toMatch(/^14:1[3-7]$/);
    expect(noon({ latitude: 30.7, longitude: 104.1 }, 'Asia/Shanghai')).toMatch(/^13:0[2-6]$/);
    // A city the dev kit moved the place to is not the zone's own: the limit holds again.
    const moved = timeFor(
      { latitude: 40.4, longitude: -3.7 },
      { placeZone: 'Europe/Madrid', isOwnPlace: () => false },
    );
    expect(wall(moved, moved.sun(EVENING).noon)).toMatch(/^(12:5\d|13:0\d)$/);
  });

  it('takes the short way round the date line', () => {
    // Kiritimati is UTC+14 (meridian 210 degrees east) at 157.4 degrees west: 7.4 degrees, not 367.4.
    expect(longitudeNoonShiftMinutes(-157.4, 14 * 60, true)).toBeCloseTo(29.6, 5);
    expect(longitudeNoonShiftMinutes(-3.7, 60, true)).toBeCloseTo(74.8, 5);
    expect(longitudeNoonShiftMinutes(-3.7, 60)).toBe(0);
  });

  it('moves the date and the day of the world, and Fast and Try it leave the clock alone', () => {
    const time = timeFor(LONDON, { placeZone: 'Europe/London' });
    const world = createWorld({
      clock: { now: () => EVENING },
      time,
      place: { get: () => LONDON },
      seed: 1,
    });
    const now = world.now();
    expect(now.local.hour).toBe(19);
    expect(Number.isFinite(now.today.highC)).toBe(true);
    expect(world.at(EVENING, { dayOfYear: 20 }).local.hour).toBe(19);
    world.preview.set({ season: 'winter', kind: 'snow' });
    expect(world.now().local.hour).toBe(19);
    expect(world.now().local.month).toBe(6);
  });
});

describe('the time said next to a city', () => {
  it('is said only when it differs from the computer’s', () => {
    expect(timeThere('Europe/London', EVENING, NY)).toMatch(/^ \(.*(7|19).00.* there\)$/);
    expect(timeThere(NY, EVENING, NY)).toBe('');
    expect(timeThere('America/Toronto', EVENING, NY)).toBe('');
    expect(timeThere(null, EVENING, NY)).toBe('');
    expect(timeThere(undefined, EVENING, NY)).toBe('');
  });
});

// A summer sunset in the north can come near midnight or after it, the more so with the late noon of a city's own zone.
describe('a northern summer night', () => {
  const cities = [
    // [name, zone, latitude, longitude, the zone is the place's own]
    ['Reykjavik', 'Atlantic/Reykjavik', 64.1, -21.9, true],
    ['Akureyri', 'Atlantic/Reykjavik', 65.7, -18.1, true],
    ['Nome', 'America/Nome', 64.5, -165.4, true],
    // The computer's own clock, as before DEC-105.
    ['Fairbanks', 'America/Anchorage', 64.8, -147.7, false],
  ];
  const north = ([, zone, latitude, longitude, own]) =>
    createTime({
      clock: { now: () => 0 },
      placeZone: zone,
      isOwnPlace: () => own,
      latitude: () => latitude,
      longitude: () => longitude,
    });
  /** The local midnight near `ms`. */
  const midnightOf = (time, ms) => ms - time.parts(ms).minuteOfDay * 60_000;

  it('does not step at midnight on any night of the year', () => {
    for (const city of cities) {
      const time = north(city);
      for (let day = 0; day < 365; day++) {
        const midnight = midnightOf(time, Date.UTC(2027, 0, 1, 12) + day * 86_400_000);
        const step = Math.abs(time.nightness(midnight) - time.nightness(midnight - 60_000));
        expect(step, `${city[0]}, day ${day}`).toBeLessThan(0.05);
      }
    }
  });

  it('gets dark and light again without a step anywhere in the night', () => {
    for (const city of cities) {
      const time = north(city);
      for (const [month, day] of [
        [5, 20],
        [6, 11],
        [6, 24],
      ]) {
        const from = midnightOf(time, Date.UTC(2027, month - 1, day, 12)) + 18 * 3_600_000;
        let last = time.nightness(from);
        for (let ms = from + 120_000; ms <= from + 14 * 3_600_000; ms += 120_000) {
          const now = time.nightness(ms);
          expect(
            Math.abs(now - last),
            `${city[0]} ${month}-${day}, ${time.parts(ms).hour} h`,
          ).toBeLessThan(0.06);
          last = now;
        }
      }
    }
  });
});
