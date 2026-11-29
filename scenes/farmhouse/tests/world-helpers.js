// What the farm house's tests need of `host.world` (v0.3, step V5b): the season, the weather and the snow cover are the host's
// now, so a test builds a world of its own over the time it already has, and takes the simulation's functions from the host to
// make its inputs. Test code only.

import { createWorld } from '../../../app/page/world.js';
import { seasonOf } from '../../../app/page/world/season.js';
import { storminess } from '../../../app/page/world/weather.js';
import { previewWeather as previewWeatherOf } from '../game/view.js';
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

/** A `host.world` over a `host.time` (`createTime(...)`) and a latitude, with no live table: the simulated world. */
export function worldFor(time, latitude, seed = WORLD_SEED) {
  return createWorld({
    clock: { now: () => 0 },
    time,
    place: { get: () => ({ name: 'Test', latitude, longitude: 0, source: 'default' }) },
    seed,
  });
}

/** The season as the farm house's view has it: the name and the day of the host and the four looks. */
export function seasonAt(dayOfYear, latitude) {
  const season = seasonOf(dayOfYear, latitude);
  return { name: season.name, day: season.day, ...seasonLook(season.day) };
}

/** The weather a preview pins, as the view makes it (the look of the kind with the given temperature). */
export const previewWeather = (kind, temperature) =>
  previewWeatherOf(worldFor(null, 0).look(kind), temperature);

/** A weather literal of a test with its `storminess`, as a snapshot of `host.world` has it (the wind decides, as it did). */
export const wx = (weather) => ({ ...weather, storminess: storminess(weather) });
