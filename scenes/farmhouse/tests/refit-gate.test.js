// The numeric gate of the refit of the farm house to `host.world` (v0.3, step V5b; the Mac's `Re W-96` point 2): a hash of what the
// farm house works out (`slowAt`, `motionAt`, the sky and the weather rules over them) for a grid of dates, hours, places and
// seeds, in Calendar, the season preview and the weather preview. It was taken
// BEFORE the refit, and the refit must give the same hashes with only the way `slowAt` is called changed (`view()` below). It
// does not depend on a machine or a graphics card: only numbers go in and a hash comes out. A move that changes one number
// anywhere in the grid changes a hash, and the test says which mode.

import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
// The hashes below leave the animals out, so they are not worked out here: over the 4896 cases they were nine tenths of
// this file's time. `motionAt` still runs, with an empty herd.
vi.mock('../game/animals.js', async (original) => ({ ...(await original()), animalsAt: () => [] }));
import { createTime } from '../../../app/page/time.js';
import { slowAt, worldFor } from './world-helpers.js';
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
import { motionAt } from '../game/view.js';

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

/** What a mode asks of `slowAt`, given the real day of the year of the case (Fast mode went with DEC-108; its two hashes with it). */
const MODES = {
  calendar: () => ({}),
  summer: () => ({ previewSeason: 'summer' }),
  winter: () => ({ previewSeason: 'winter' }),
  rain: () => ({ previewKind: 'rain' }),
  snow: () => ({ previewKind: 'snow' }),
  storm: () => ({ previewKind: 'storm' }),
};

/** One time and one world for each place, kept for the whole run (the world keeps the highs and lows of a day it has made). */
const fixtures = new Map();
function fixture(c) {
  if (!fixtures.has(c.place.name)) {
    const time = createTime({
      clock: { now: () => 0 },
      readZone: () => 'UTC',
      latitude: () => c.latitude,
      longitude: () => c.place.longitude,
    });
    fixtures.set(c.place.name, { time, world: worldFor(time, c.latitude) });
  }
  return fixtures.get(c.place.name);
}

/**
 * The only place that knows how the farm house is called: `slowAt` and `motionAt` of a moment of a case.
 * (Before the refit `slowAt` got the seed; after it, a world.)
 */
function view(c, ms, extra) {
  const { time, world } = fixture(c);
  const parts = time.parts(ms);
  const slow = slowAt({
    ms,
    parts,
    sun: time.sun(ms),
    nightness: time.nightness(ms),
    latitude: c.latitude,
    seed: SEED,
    world,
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
  const { tripAllowed } = slow;
  // Hay is allowed later into the dusk than before the refit: the record keeps the old rule (`barn.test.js` holds the new
  // one), so that the hashes still show that no other number moved.
  const rest = { ...slow, hayAllowed: slow.shelter < 0.02 };
  delete rest.tripAllowed;
  delete rest.weather;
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
/** The records of every case in a mode, made once (the grid is the same for every test that asks). */
const made = new Map();
const recordsOf = (mode) => {
  if (!made.has(mode))
    made.set(
      mode,
      GRID.map((c) => record(c, mode)),
    );
  return made.get(mode);
};
// Without `motion.animals`: Scatter hay changed what the animals do while the hay is out (DEC-112) and the record is taken 30 s into a
// use, so their numbers moved on purpose; `animals-hay.test.js` holds them. Every other number of the record is the one taken
// before the refit (the hashes below were re-taken on the code before DEC-112, with the animals left out, and are the same
// on the code after it).
const hashOf = (mode) =>
  sha(recordsOf(mode).map((r) => ({ ...r, motion: { ...r.motion, animals: null } })));

// Re-taken when the redbud and the peach left the yard: the old code, cut down to the cherry and the dogwood and without
// the `fruit` number that left with the peach, gives these same six hashes, so no other number moved.
/** The hashes taken before the refit (without the animals, see above), on the grid of `tests/host/fixtures/world-grid.js` (816 cases). */
const BEFORE = {
  calendar: '4dd1903e1d71e248',
  summer: 'ce6c9c15e79de97c',
  winter: 'ba5eee9a7d596ce8',
  rain: '3c35c45c4b36d6db',
  snow: 'a331a16444f88cae',
  storm: '0b75423d5a39b03f',
};

describe('the farm house gives the same numbers after the refit to host.world (V5b)', () => {
  it(
    'the grid is not blind: the preview gives a weather kind that differs from the real day',
    { timeout: 60_000 },
    () => {
      let previewDiffers = 0;
      const real = recordsOf('calendar');
      const winter = recordsOf('winter');
      for (let i = 0; i < GRID.length; i++) {
        if (winter[i].weather.kind !== real[i].weather.kind) previewDiffers++;
      }
      // The preview moves the season: the kinds are drawn with its weights, so a good share of the cases must differ.
      expect(previewDiffers).toBeGreaterThan(40);
    },
  );

  for (const mode of Object.keys(MODES)) {
    it(`the hash of the ${mode} mode over ${GRID.length} cases did not move`, () => {
      expect(hashOf(mode)).toBe(BEFORE[mode]);
    });
  }
});
