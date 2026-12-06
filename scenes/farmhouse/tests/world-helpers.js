// What the farm house's tests need of `host.world` (v0.3, step V5b): the season, the weather and the snow cover are the host's
// now, so a test builds a world of its own over the time it already has, and takes the simulation's functions from the host to
// make its inputs. Test code only.

import { createWorld } from '../../../app/page/world.js';
import { seasonOf } from '../../../app/page/world/season.js';
import {
  previewedWeather as previewedWeatherOf,
  storminess,
} from '../../../app/page/world/weather.js';
import { slowAt as slowAtOf } from '../game/view.js';
import { seasonLook } from '../game/season.js';

export { SEASONS, meanTemperature, seasonOf } from '../../../app/page/world/season.js';
export {
  BLOCK_HOURS,
  KINDS,
  SNOW_BELOW,
  snowCoverAt,
  weatherAt,
} from '../../../app/page/world/weather.js';
export { storminess as stormness };

/** The weather's seed of the farm house (the host's `WORLD_SEED`). */
export const WORLD_SEED = 20_261_127;

/**
 * A `host.world` over a `host.time` (`createTime(...)`) and a latitude, with no live table: the simulated world. `choice` is
 * the world the player chose in Settings (`{ season: 'year', weather: 'auto', startedAt }`), or null: real time.
 */
export function worldFor(time, latitude, seed = WORLD_SEED, choice = null) {
  return createWorld({
    clock: { now: () => 0 },
    time,
    place: { get: () => ({ name: 'Test', latitude, longitude: 0, source: 'default' }) },
    seed,
    choice,
  });
}

/** The season as the farm house's view has it: the name and the day of the host and the four looks. */
export function seasonAt(dayOfYear, latitude) {
  const season = seasonOf(dayOfYear, latitude);
  return { name: season.name, day: season.day, ...seasonLook(season.day) };
}

/** The weather a preview pins, as the host makes it (the look of the kind at the given temperature). */
export const previewWeather = (kind, temperature) =>
  previewedWeatherOf({ temperature, tempC: temperature }, { kind }, WORLD_SEED, {
    dayIndex: 0,
    dayOfYear: 1,
    minuteOfDay: 0,
  });

/**
 * `slowAt` with a preview pinned for the one call: what the tray items "Preview season" and "Preview weather" were before
 * `host.world.preview` (v0.3, V6b). `previewSeason` and `previewKind` are pinned on the world, the view is worked out, and the
 * world is let go again.
 */
export function slowAt({ previewSeason = null, previewKind = null, ...input }) {
  const { world } = input;
  world.preview.clear();
  world.preview.set({ season: previewSeason, kind: previewKind });
  try {
    return slowAtOf(input);
  } finally {
    world.preview.clear();
  }
}

/** A weather literal of a test with its `storminess`, as a snapshot of `host.world` has it (the wind decides, as it did). */
export const wx = (weather) => ({ ...weather, storminess: storminess(weather) });
