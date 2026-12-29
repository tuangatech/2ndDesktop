// `host.world` (docs/platform/01 section 10.2, DEC-93): the season, the weather and the time of day as one module that every
// scene calls, so a sunny farm and a rainy street never happen to one player. `at(ms)` and `now()` give one frozen snapshot of
// a moment. It reads only what is handed in (the clock, `host.time`, the place, the seed and the live hourly table), has no
// capability of its own, and is a function of `ms`: a jump of the clock or a long gap gives the same snapshot as running
// through it. A scene with no `weather@1` grant is given the default place and no table by the host, and gets the simulated
// world; the host binds the grant in the step of the connector (v0.3, V7), not here.
//
// A snapshot:
//   { ms, local, season, daylight, weather, snowCover, today }
// see the typedef below. Palettes, the rules that use the numbers and every picture stay in the scene.

import { chosenDay, chosenSunDay, halfDayWinter, heldKind, seasonFade } from './world/choice.js';
import { daylightOf } from './world/daylight.js';
import { liveWeatherAt } from './world/live.js';
import { checkPreview, previewDay, previewPlace } from './world/preview.js';
import { seasonOf } from './world/season.js';
import { liveSnowCover } from './world/snow.js';
import {
  blendWeather,
  previewedWeather,
  simulatedWeather,
  snowCoverAt,
  towards,
} from './world/weather.js';

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

/**
 * @typedef {object} Snapshot
 * @property {number} ms  the moment
 * @property {{year: number, month: number, day: number, hour: number, minute: number, minuteOfDay: number,
 *             weekday: number, dayOfYear: number}} local  the wall clock then (`host.time.parts`)
 * @property {{name: string, day: number, position: number, south: boolean, dayOfYear: number}} season  `day` is the northern day,
 *           an exact integer; `dayOfYear` is the calendar day the season was worked out for (the clock's, or a calendar of its
 *           own's, or a preview's)
 * @property {object} daylight  `{phase, polar, nightness, sunrise, noon, sunset, dayLengthMinutes}`
 * @property {object} weather  the farm house's amounts (0 to 1: `cloud`, `precipitation`, `fog`, `wind`, `snowShare`,
 *           `temperature`, `storminess`), the units of `weather@1` (`precipMmH`, `windMs`, `windDeg`, `tempC`), the `kind`
 *           and the `source` (`live`, `simulated` or `preview`)
 * @property {number} snowCover  0 to 1
 * @property {{highC: number, lowC: number, kind: string}} today  the highest and lowest temperature of the local
 *           day and the kind of weather at its noon: what people dress for
 */

/**
 * The seed of the weather of this computer: one for every scene, so that a sunny farm and a rainy street never happen to one
 * player. It is the number the farm house's own weather has always used, so that moving the weather into the host moved no
 * picture (v0.3, V5b).
 */
export const WORLD_SEED = 20_261_127;

/** A day number that changes by one each local day, for the weather's seed. */
export const dayIndexOf = (parts) =>
  Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / DAY);

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

/**
 * Builds `host.world`.
 * @param {object} options
 * @param {{now: () => number}} options.clock
 * @param {{parts: (ms?: number) => object, sun: (ms?: number) => object, nightness: (ms?: number) => number}} options.time  `host.time`
 * @param {{get: () => {latitude: number}}} options.place  `host.place`
 * @param {number} options.seed
 * @param {(place: object|null) => void} [options.pinPlace]  moves `place` (to the given one, or back to its own): given by the page,
 *        which holds the place; without it `preview.set({ place })` throws. The dev kit's panel is its only user
 * @param {() => object[]|null} [options.table]  the live hourly table now (see `world/live.js`), or null: simulated. The
 *        connector gives a NEW array whenever the rows change: `now()` knows a change by the identity of the array
 * @param {() => object[]|null} [options.snowLog]  the hourly log the snow cover is built from (see `world/snow.js`), or null: the
 *        simulated cover. A NEW array whenever it changes, like `table`
 * @param {object|null} [options.choice]  the simulated world the player chose (`world/choice.js`), or null: real time. It
 *        beats the live table and a scene's calendar of its own; a preview beats it. A change of it makes a new world
 */
export function createWorld({
  clock,
  time,
  place,
  seed,
  table = () => null,
  snowLog = () => null,
  pinPlace = null,
  choice = null,
}) {
  let lastNow = null;
  let lastNowMs = null;
  let lastNowRows = null;
  let lastNowLog = null;
  // The live snow cover is worked out again only when a new hour of the log has passed (it walks up to a week of rows).
  let lastSnow = null;
  let lastSnowKey = null;
  let lastSnowLog = null;
  let lastNowPlace = null;
  let lastNowPreview = null;
  let lastToday = null;
  let lastTodayKey = null;
  let lastTodayRows = null;
  // What a player or the dev kit pins for the session (`preview`): a frozen object, new at every change, or null.
  let pinned = null;

  /**
   * The weather at `ms`: live where the table covers it and no calendar of its own is asked for, simulated elsewhere; a
   * weather the player holds is that kind's own look. `winter` (the year in 12 hours, else null) snows into it.
   */
  function weatherFor(ms, parts, when, latitude, season, rows, own, winter) {
    const summer = season.name === 'summer';
    const weather =
      (!own && liveWeatherAt(rows, ms, summer)) || simulatedWeather(seed, when, latitude);
    const held = heldKind(choice, season.name);
    if (held) {
      return { ...previewedWeather(weather, { kind: held }, seed, when), source: 'simulated' };
    }
    return winter ? towards(weather, 'snow', winter.falling, seed, when) : weather;
  }

  /** Whether there is a winter of the year in 12 hours (DEC-231): not under another choice, nor a season the dev kit pins. */
  const hasWinter = () => choice?.season === 'halfday' && pinned?.season === undefined;

  /** The simulated snow cover at a moment (the start of a stretch of the log, and the fallback). */
  function simulatedCover(ms, latitude) {
    const p = time.parts(ms);
    return snowCoverAt(
      seed,
      { dayIndex: dayIndexOf(p), dayOfYear: p.dayOfYear, minuteOfDay: p.minuteOfDay },
      latitude,
    );
  }

  /** The snow cover from the log at `ms`, or null when the log cannot say (the caller uses the simulated cover). */
  function liveCover(ms, latitude, log) {
    if (!log) return null;
    // One hour of the clock gives one answer, so the walk is made once an hour (a frame asks as often as it likes).
    const key = `${Math.floor(ms / HOUR)}|${latitude}`;
    if (lastSnowLog === log && lastSnowKey === key) return lastSnow;
    lastSnow = liveSnowCover(log, ms, {
      seedCover: (at) => simulatedCover(at, latitude),
      summerAt: (at) => seasonOf(time.parts(at).dayOfYear, latitude).name === 'summer',
    });
    lastSnowKey = key;
    lastSnowLog = log;
    return lastSnow;
  }

  /** The highest and lowest temperature of the local day of `parts`, and the kind at its noon. */
  function todayOf(ms, parts, dayOfYear, latitude, rows, own) {
    const key = `${dayIndexOf(parts)}|${dayOfYear}|${own}|${latitude}|${pinned?.season}`;
    if (lastTodayKey === key && lastTodayRows === rows) return lastToday;
    // The hours of the local day by their wall date, not by an offset from `ms`: a day with a time change has 23 or 25 hours
    // and `minuteOfDay` counts wall minutes, so the walk starts early enough for either (an hour before the midnight at the
    // earliest, and 26 hours reach the end of the longest day) and keeps the hours of this date.
    const first = ms - (parts.minuteOfDay + 60) * MIN;
    let highC = -Infinity;
    let lowC = Infinity;
    let kind = 'clear';
    let noonSeen = false;
    // The winter of the day shown, for all its hours: the hours of a real day run through two years of the year in 12 hours.
    const winter = hasWinter() ? halfDayWinter(dayOfYear, latitude) : null;
    for (let hour = 0; hour < 26; hour++) {
      const at = first + hour * HOUR;
      const p = time.parts(at);
      if (p.year !== parts.year || p.month !== parts.month || p.day !== parts.day) continue;
      const when = {
        dayIndex: dayIndexOf(p),
        dayOfYear: own ? dayOfYear : p.dayOfYear,
        minuteOfDay: p.minuteOfDay,
      };
      const season = seasonOf(when.dayOfYear, latitude);
      const w = weatherFor(at, p, when, latitude, season, rows, own, winter);
      highC = Math.max(highC, w.tempC);
      lowC = Math.min(lowC, w.tempC);
      if (p.hour === 12 && !noonSeen) {
        kind = w.kind;
        noonSeen = true;
      }
    }
    lastTodayKey = key;
    lastTodayRows = rows;
    lastToday = { highC, lowC, kind };
    return lastToday;
  }

  /**
   * The snapshot of a moment.
   * @param {number} ms
   * @param {{dayOfYear?: number}} [options]  a calendar of its own (no bundled scene asks for it; the tests do): the season, the mean temperature
   *        and so the snow follow that day of the year; the weather keeps the real day's seed and its four-hour blocks, is
   *        simulated, and its kinds follow the season of the day asked for
   * @returns {Snapshot}
   */
  function at(ms, options = {}) {
    const parts = time.parts(ms);
    const latitude = place.get().latitude;
    // A previewed season beats the player's chosen world, and that beats a scene's calendar of its own.
    const calendar = choice ? chosenDay(choice, ms, latitude) : options.dayOfYear;
    const ownDay = pinned?.season === undefined ? calendar : previewDay(pinned.season, latitude);
    const own = ownDay !== undefined;
    const dayOfYear = own ? ownDay : parts.dayOfYear;
    const when = { dayIndex: dayIndexOf(parts), dayOfYear, minuteOfDay: parts.minuteOfDay };
    const season = seasonOf(dayOfYear, latitude);
    const rows = table();
    const winter = hasWinter() ? halfDayWinter(chosenSunDay(choice, ms, latitude), latitude) : null;
    let weather = weatherFor(ms, parts, when, latitude, season, rows, own, winter);
    // Where a quick year has just changed season, the weather is still on its way from the last one's.
    const fade = choice && pinned?.season === undefined ? seasonFade(choice, ms, latitude) : null;
    if (fade) {
      const last = { ...when, dayOfYear: fade.day };
      const lastSeason = seasonOf(fade.day, latitude);
      const before = weatherFor(ms, parts, last, latitude, lastSeason, rows, own, winter);
      weather = blendWeather(before, weather, fade.share, seed, when);
    }
    // A calendar of its own keeps the simulated cover, as it keeps the simulated weather; the winter of the year in 12 hours
    // takes the place of both.
    let snowCover =
      winter?.cover ??
      (own ? null : liveCover(ms, latitude, snowLog())) ??
      snowCoverAt(seed, when, latitude);
    if (pinned) {
      weather = previewedWeather(weather, pinned, seed, when);
    }
    // A snowfall that was previewed or is held also puts snow on the ground, so the picture shows it.
    if ((pinned?.kind ?? heldKind(choice, season.name)) === 'snow') {
      snowCover = Math.max(snowCover, 0.5);
    }
    const snapshot = {
      ms,
      local: {
        year: parts.year,
        month: parts.month,
        day: parts.day,
        hour: parts.hour,
        minute: parts.minute,
        minuteOfDay: parts.minuteOfDay,
        weekday: parts.weekday,
        dayOfYear: parts.dayOfYear,
      },
      season: { ...season, dayOfYear },
      daylight: daylightOf(ms, time.sun(ms), time.nightness(ms)),
      weather,
      snowCover,
    };
    // `today` takes a day of hours to work out (a time zone lookup for each), so it is made the first time a scene reads it:
    // the farm house never does, and a frame that asks for `now()` pays nothing for it.
    let today = null;
    Object.defineProperty(snapshot, 'today', {
      enumerable: true,
      get: () => (today ??= deepFreeze({ ...todayOf(ms, parts, dayOfYear, latitude, rows, own) })),
    });
    for (const key of ['local', 'season', 'daylight', 'weather']) deepFreeze(snapshot[key]);
    return Object.freeze(snapshot);
  }

  /**
   * The override behind the dev kit's World panel and the tests (section 10.2): the season (a name, a
   * month or a day of the year), the weather (a kind) and the temperature. Not saved. A snapshot made under it says
   * `source: "preview"`; `clear()` returns the live or simulated world.
   */
  const preview = {
    /** Pins parts of the world; a field set to `null` is let go. A value that does not fit throws and changes nothing. */
    set(patch) {
      const checked = checkPreview(patch, { place: pinPlace !== null });
      if (!checked.ok) throw new TypeError(checked.reason);
      const next = { ...pinned };
      for (const [key, value] of Object.entries(checked.patch)) {
        if (value === null) delete next[key];
        else next[key] = value;
      }
      if (JSON.stringify(next) === JSON.stringify(pinned ?? {})) return;
      pinned = Object.keys(next).length > 0 ? deepFreeze(next) : null;
      // The place is the host's (`host.place`), so it is moved there; everything else is read from `pinned` as it is asked.
      if ('place' in checked.patch) pinPlace?.((next.place && previewPlace(next.place)) || null);
    },
    /** Lets go of every pin, the place included. */
    clear() {
      if (pinned?.place) pinPlace?.(null);
      pinned = null;
    },
    /** What is pinned now (frozen; a new object at each change, so `===` tells a change), or null. */
    get active() {
      return pinned;
    },
  };

  return {
    at,
    preview,
    /** The snapshot of the clock's now, made once for each moment, table and place: a frame asks as often as it likes. */
    now() {
      const ms = clock.now();
      const rows = table();
      const log = snowLog();
      const { latitude, longitude } = place.get();
      const here = `${latitude}|${longitude}`;
      if (
        lastNowMs !== ms ||
        lastNowRows !== rows ||
        lastNowLog !== log ||
        lastNowPlace !== here ||
        lastNowPreview !== pinned
      ) {
        lastNow = at(ms);
        lastNowMs = ms;
        lastNowRows = rows;
        lastNowLog = log;
        lastNowPlace = here;
        lastNowPreview = pinned;
      }
      return lastNow;
    },
  };
}
