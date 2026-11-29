// The numeric gate of the refit of the farm house to `host.world` (v0.3, step V5b; the Mac's `Re W-96` point 2): a hash of what the
// farm house works out (`slowAt`, `motionAt`, the sky and the weather rules over them) for a grid of dates, hours, places and
// seeds, in Calendar, Fast (with a fast day that is not the real day), the season preview and the weather preview. It was taken
// BEFORE the refit, and the refit must give the same hashes with only the way `slowAt` is called changed (`view()` below). It
// does not depend on a machine or a graphics card: only numbers go in and a hash comes out. A move that changes one number
// anywhere in the grid changes a hash, and the test says which mode.

import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createTime } from '../../../app/page/time.js';
import { worldGrid } from '../../../tests/host/fixtures/world-grid.js';
import {
  lightningDim,
  cloudStrengths,
  fallingAt,
  fogAt,
  gradeAt,
  skyColours,
  skyKey,
  timeOfDay,
} from '../game/sky.js';
import { wrapDay } from '../game/season.js';
import { motionAt, slowAt } from '../game/view.js';

const MIN = 60_000;
const SEED = 20261127;
const WEATHER_FIELDS = [
  'kind',
  'cloud',
  'precipitation',
  'fog',
  'wind',
  'snowShare',
  'temperature',
];

/** What a mode asks of `slowAt`, given the real day of the year of the case. */
const MODES = {
  calendar: () => ({}),
  fast: (real) => ({ fast: { dayOfYear: wrapDay(real + 120) } }),
  fastBack: (real) => ({ fast: { dayOfYear: wrapDay(real + 245) } }),
  summer: () => ({ previewSeason: 'summer' }),
  winter: () => ({ previewSeason: 'winter' }),
  rain: () => ({ previewKind: 'rain' }),
  snow: () => ({ previewKind: 'snow' }),
  storm: () => ({ previewKind: 'storm' }),
};

/**
 * The only place that knows how the farm house is called: `slowAt` and `motionAt` of a moment of a case.
 * (Before the refit `slowAt` got the seed; after it, a world.)
 */
function view(c, ms, extra) {
  const time = createTime({
    clock: { now: () => ms },
    readZone: () => 'UTC',
    latitude: () => c.latitude,
    longitude: () => c.place.longitude,
  });
  const parts = time.parts();
  const slow = slowAt({
    ms,
    parts,
    sun: time.sun(),
    nightness: time.nightness(),
    latitude: c.latitude,
    seed: SEED,
    ...extra,
  });
  const motion = motionAt(ms, parts, slow, {
    seed: SEED,
    hayStartedAt: ms - 30_000,
    bounds: { xMin: 0.1, xMax: 0.9 },
    barn: { door: [0.2, 0.5] },
  });
  return { parts, slow, motion };
}

/** The numbers of one case, as plain data. */
function record(c, mode) {
  const ms = Date.UTC(c.year, c.month - 1, c.day) + c.when.minuteOfDay * MIN;
  const { parts, slow, motion } = view(c, ms, MODES[mode](c.when.dayOfYear));
  const weather = Object.fromEntries(WEATHER_FIELDS.map((k) => [k, slow.weather[k]]));
  const { tripAllowed, weather: _w, ...rest } = slow;
  const tod = timeOfDay(ms, slow.sun, slow.nightness);
  return {
    parts,
    ...rest,
    weather,
    trips: [0, 1, 2, 3, 4, 5, 6, 7].map((h) => tripAllowed(ms + h * 3_600_000)),
    motion,
    sky: {
      tod,
      colours: skyColours(tod, slow.weather),
      key: skyKey(tod, slow.weather),
      grade: gradeAt(tod, slow.weather),
      gradeDim: gradeAt(tod, slow.weather, 0.5),
      falling: fallingAt(slow.weather, slow.season, slow.snowCover, 0.5),
      clouds: cloudStrengths(slow.weather),
      fog: fogAt(slow.weather),
      lightning: lightningDim(ms, slow.weather, SEED),
    },
  };
}

const sha = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

const GRID = worldGrid();
const hashOf = (mode) => sha(GRID.map((c) => record(c, mode)));

/** The hashes taken before the refit, on the grid of `tests/host/fixtures/world-grid.js` (816 cases). */
const BEFORE = {
  calendar: 'd62344999f2b0f7a',
  fast: '67ece00afda768df',
  fastBack: '6b54b74dbe8ddccc',
  summer: 'ec028086c2d3fc6b',
  winter: 'cdd8c7db1a6dd04c',
  rain: '2538aaba7a275ae1',
  snow: 'f0d64916ddb2b842',
  storm: 'e4e58c61f3c840a1',
};

describe('the farm house gives the same numbers after the refit to host.world (V5b)', () => {
  it('the grid is not blind: Fast and the preview give a weather kind that differs from the real day', () => {
    let fastDiffers = 0;
    let previewDiffers = 0;
    for (const c of GRID) {
      const real = record(c, 'calendar').weather.kind;
      if (record(c, 'fast').weather.kind !== real) fastDiffers++;
      if (record(c, 'winter').weather.kind !== real) previewDiffers++;
    }
    // Fast moves only the season: the kinds are drawn with its weights, so a good share of the cases must differ.
    expect(fastDiffers).toBeGreaterThan(40);
    expect(previewDiffers).toBeGreaterThan(40);
  });

  for (const mode of Object.keys(MODES)) {
    it(`the hash of the ${mode} mode over ${GRID.length} cases did not move`, () => {
      expect(hashOf(mode)).toBe(BEFORE[mode]);
    });
  }
});
