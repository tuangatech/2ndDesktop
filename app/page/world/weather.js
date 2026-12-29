// The simulated weather of `host.world` (docs/platform/01 section 10.2), moved from the farm house's `game/weather.js` with
// the same numbers: it answers wherever no live data covers a moment (no network, no consent, no grant, a jump of the clock).
// Pure and deterministic: the weather at a moment is a function of the seed, the date and time and the place, never of how
// many frames ran, so two machines show the same sky and a pause or a jump of the clock settles at once. It changes a few
// times a day (a block is 4 hours); the amounts cross-fade over the first 30 minutes of a block, and over the 30 after a
// quick year of the player's changes season (the kinds are drawn by season), so the sky never jumps.
//
// `kinds` are those of the `weather@1` data kind: clear, partly, cloudy, fog, drizzle, rain, snow, storm. The weather carries
// two descriptions of the same sky side by side: the **amounts** (0 to 1: `cloud`, `precipitation`, `fog`, `wind`, `snowShare`)
// that the farm house draws from, and the **units** of `weather@1` (`precipMmH`, `windMs`, `windDeg`, `tempC`) that a street's
// clothes want. One table maps units to amounts (`amountsOf`) and its inverse gives the units of a simulated sky (`unitsOf`).

import { HOME_LATITUDE, YEAR, northernDay, meanTemperature, seasonName } from './season.js';
import { clamp01, lerp, lerpBearing, smooth, unit } from './math.js';

export const BLOCK_HOURS = 4;
const BLOCKS_PER_DAY = 24 / BLOCK_HOURS;
/** The minutes a change of the weather takes, so that the sky never jumps. */
export const FADE_MINUTES = 30;
/** Snow falls only at or below this temperature (degrees C), and never in a summer month. */
export const SNOW_BELOW = 1.5;

// Weights of the kinds of a block, by season of the northern curve: clear, partly, cloudy, fog, drizzle, rain, storm.
const WEIGHTS = {
  winter: [0.3, 0.2, 0.25, 0.05, 0.07, 0.13, 0],
  spring: [0.3, 0.2, 0.15, 0.07, 0.06, 0.15, 0.07],
  summer: [0.4, 0.25, 0.1, 0.02, 0.03, 0.08, 0.12],
  autumn: [0.3, 0.2, 0.2, 0.12, 0.06, 0.1, 0.02],
};
const ORDER = ['clear', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'storm'];
/** How much sky each kind covers, how hard it rains (`rain`), and how windy it is: amounts, 0 to 1, not colours. */
export const LOOK = Object.freeze({
  clear: { cloud: 0.05, rain: 0, fog: 0, wind: 0.25 },
  partly: { cloud: 0.35, rain: 0, fog: 0, wind: 0.35 },
  cloudy: { cloud: 0.8, rain: 0, fog: 0, wind: 0.4 },
  fog: { cloud: 0.7, rain: 0, fog: 1, wind: 0.1 },
  drizzle: { cloud: 0.85, rain: 0.25, fog: 0.2, wind: 0.3 },
  rain: { cloud: 0.95, rain: 0.6, fog: 0.1, wind: 0.45 },
  snow: { cloud: 0.9, rain: 0.5, fog: 0.15, wind: 0.3 },
  storm: { cloud: 1, rain: 1, fog: 0, wind: 0.9 },
});
/** The kinds of weather, in the order of `LOOK`. */
export const KINDS = Object.freeze(Object.keys(LOOK));
/** The kinds that fit a season, for a weather the player holds: those the simulation draws in it, and snow in winter. */
export const seasonKinds = (season) =>
  KINDS.filter((kind) =>
    kind === 'snow' ? season === 'winter' : WEIGHTS[season]?.[ORDER.indexOf(kind)] > 0,
  );
/**
 * The amounts of one kind of weather, as a preview pins them ("Clear", "Rain", "Snow" ...): the look of the kind with no
 * noise, and its storminess. `previewedWeather` makes the weather of a snapshot from it.
 * @param {string} kind  one of `KINDS`
 */
export function lookOf(kind) {
  const look = LOOK[kind];
  if (!look) throw new Error(`no weather kind "${kind}"`);
  const amounts = {
    kind,
    cloud: look.cloud,
    precipitation: look.rain,
    fog: look.fog,
    wind: look.wind,
    snowShare: kind === 'snow' ? 1 : 0,
  };
  return { ...amounts, storminess: storminess(amounts) };
}

/**
 * The weather a share of the way to another kind, so that kind comes and goes without a step (the snow of the year in 12
 * hours): under a full snowfall the air is below freezing.
 * @param {object} base  a simulated weather
 * @param {string} kind  one of `KINDS`
 * @param {number} share  0 (the weather of `base`) to 1
 * @param {number} seed
 * @param {When} when
 */
export function towards(base, kind, share, seed, when) {
  if (share <= 0) return base;
  const temperature = kind === 'snow' ? Math.min(base.temperature, -1) : base.temperature;
  return blendWeather(base, { ...base, ...lookOf(kind), temperature }, share, seed, when);
}

/** No fog after the early morning, and no summer storm in the morning or the night. */
const noFogAt = (startHour) => startHour < 4 || startHour >= 12;
const noStormAt = (season, startHour) => season === 'summer' && (startHour < 12 || startHour >= 20);

/**
 * The part of the calendar the weather needs; `host.world` makes it from `host.time.parts()`, and a calendar of its own
 * (`at(ms, { dayOfYear })`, used by the tests only) passes another day of the year.
 * @typedef {{dayIndex: number, dayOfYear: number, minuteOfDay: number}} When
 *          `dayIndex` is a number that changes by one each day (days since some fixed date)
 */

/**
 * How much of a storm there is, 0 to 1. It follows the wind, which cross-fades between the blocks, so it goes up and down
 * over the half hour of the change and never as a step (rain's wind is at most 0.55, a storm's at least 0.8).
 * @param {{kind?: string, wind?: number}} weather
 */
export function storminess(weather) {
  const wind = weather.wind ?? (weather.kind === 'storm' ? 0.9 : 0);
  return smooth((wind - 0.6) / 0.25);
}

// --- units and amounts -------------------------------------------------------------------------------------------------

/** Rain in mm per hour and its amount: the usual classes (under 2.5 light, 2.5 to 7.6 moderate, over 7.6 heavy), a line
 *  between the points; the three kinds of the simulation (drizzle, rain, storm) sit on the points. */
const RAIN_POINTS = [
  [0, 0],
  [0.5, 0.25],
  [2.5, 0.6],
  [7.6, 1],
];
/** The wind that counts as a full 1 (m/s), a strong gale for a scene that sways trees. */
export const FULL_WIND_MS = 15;

/** A number that is not finite (a hole in the data, `NaN`, `undefined`, an infinity) counts as 0: the last line of defence. */
const finite = (x) => (Number.isFinite(x) ? x : 0);

/** The amount (0 to 1) of rain of an hourly sum in mm per hour; 7.6 and above are 1, a number that is not finite is 0. */
export function precipitationAmount(mmPerHour) {
  const mm = Math.max(0, finite(mmPerHour));
  for (let i = 1; i < RAIN_POINTS.length; i++) {
    if (mm <= RAIN_POINTS[i][0]) {
      const [x0, y0] = RAIN_POINTS[i - 1];
      const [x1, y1] = RAIN_POINTS[i];
      return lerp(y0, y1, (mm - x0) / (x1 - x0));
    }
  }
  return 1;
}

/** The inverse of `precipitationAmount` (an amount of 1 gives 7.6 mm per hour, the least that is a full 1). */
export function precipitationMm(amount) {
  const a = clamp01(amount);
  for (let i = 1; i < RAIN_POINTS.length; i++) {
    if (a <= RAIN_POINTS[i][1]) {
      const [x0, y0] = RAIN_POINTS[i - 1];
      const [x1, y1] = RAIN_POINTS[i];
      return lerp(x0, x1, (a - y0) / (y1 - y0));
    }
  }
  return RAIN_POINTS.at(-1)[0];
}

/** The wind amount (0 to 1) of a speed in m/s; a number that is not finite is 0. */
export const windAmount = (metresPerSecond) => clamp01(finite(metresPerSecond) / FULL_WIND_MS);

/**
 * The one function that maps `weather@1` (units) to the farm house's amounts. A number that is not finite counts as 0, so a hole
 * can never draw a downpour or spread a `NaN`; the connector still must reject a row with a missing value, so that the hole
 * shows as "simulated" and not as a calm 0. Fog and snow come from the kind alone (a table has no fog or snow-fall amount),
 * so a live drizzle hour has `fog: 0` where the simulated drizzle has 0.2 and a live rain hour 0 where the simulation has 0.1:
 * the farm house is a little clearer in live rain than in simulated rain, on purpose.
 * @param {{kind: string, cloud: number, precipMmH: number, windMs: number, tempC: number}} units
 *        `cloud` is already 0 to 1 (the connector divides the percent)
 * @returns {{cloud: number, precipitation: number, fog: number, wind: number, snowShare: number, temperature: number}}
 */
export function amountsOf(units) {
  return {
    cloud: clamp01(finite(units.cloud)),
    precipitation: precipitationAmount(units.precipMmH),
    fog: units.kind === 'fog' ? 1 : 0,
    wind: windAmount(units.windMs),
    snowShare: units.kind === 'snow' ? 1 : 0,
    temperature: units.tempC,
  };
}

/**
 * The units of a simulated sky: the inverse of `amountsOf` for the rain, the wind and the temperature, and a wind direction
 * that is a deterministic function of the seed and the block (the same on every machine). Like the amounts, the direction
 * turns the short way from the block before over the first 30 minutes of a block, so it never snaps.
 * @param {{precipitation: number, wind: number, temperature: number}} amounts
 * @param {number} seed
 * @param {When} when
 */
export function unitsOf(amounts, seed, when) {
  return {
    precipMmH: precipitationMm(amounts.precipitation),
    windMs: amounts.wind * FULL_WIND_MS,
    windDeg: windDegAt(seed, when),
    tempC: amounts.temperature,
  };
}

/** The bearing of a block (degrees, a whole number). */
const blockBearing = (seed, dayIndex, block) => Math.floor(unit(seed, dayIndex, block, 5) * 360);

/** The simulated wind direction: the block's own, turning from the block before's over the fade (as the amounts do). */
function windDegAt(seed, when) {
  const block = Math.floor(when.minuteOfDay / (BLOCK_HOURS * 60));
  const now = blockBearing(seed, when.dayIndex, block);
  const into = when.minuteOfDay - block * BLOCK_HOURS * 60;
  if (into >= FADE_MINUTES) return now;
  const before =
    block > 0
      ? blockBearing(seed, when.dayIndex, block - 1)
      : blockBearing(seed, when.dayIndex - 1, BLOCKS_PER_DAY - 1);
  return lerpBearing(before, now, smooth(into / FADE_MINUTES));
}

// --- the simulation ----------------------------------------------------------------------------------------------------

/** The temperature (degrees C) at a time: the day's mean, a daily swing (coldest 06:00, warmest 15:00), a few degrees of
 *  variation from one day to the next (smooth through the day) and a little less under cloud. */
function temperatureAt(seed, when, latitude, cloud) {
  const anomaly = (dayIndex) => (unit(seed, dayIndex, 77) - 0.5) * 9;
  const t = when.minuteOfDay / 1440;
  const variation = lerp(anomaly(when.dayIndex), anomaly(when.dayIndex + 1), smooth(t));
  const swing = Math.cos(((when.minuteOfDay / 60 - 15) * Math.PI) / 12) * 5.5 * (1 - 0.4 * cloud);
  return meanTemperature(when.dayOfYear, latitude) + variation + swing;
}

/** The kind of a block before snow is decided (a heavier draw of the same weights, with some persistence). */
function drawKind(seed, dayIndex, block, dayOfYear, latitude) {
  const draw = (b, d) => {
    const season = seasonName(northernDay(dayOfYear, latitude));
    const weights = [...WEIGHTS[season]];
    // Fog forms in the early morning only; a summer storm comes in the afternoon and evening.
    const start = (((b % BLOCKS_PER_DAY) + BLOCKS_PER_DAY) % BLOCKS_PER_DAY) * BLOCK_HOURS;
    if (noFogAt(start)) {
      weights[2] += weights[3];
      weights[3] = 0;
    }
    if (noStormAt(season, start)) {
      weights[1] += weights[6];
      weights[6] = 0;
    }
    let pick = unit(seed, d, b, 1) * weights.reduce((a, w) => a + w, 0);
    for (let i = 0; i < weights.length; i++) {
      pick -= weights[i];
      if (pick < 0) return ORDER[i];
    }
    return 'clear';
  };
  const previous = block === 0 ? [dayIndex - 1, BLOCKS_PER_DAY - 1] : [dayIndex, block - 1];
  const fresh = draw(block, dayIndex);
  if (unit(seed, dayIndex, block, 9) >= 0.35) return fresh;
  // The weather of the block before goes on, unless it cannot happen at this hour (fog in the afternoon, a summer
  // storm in the morning).
  const kept = draw(previous[1], previous[0]);
  const start = block * BLOCK_HOURS;
  const season = seasonName(northernDay(dayOfYear, latitude));
  if (kept === 'fog' && noFogAt(start)) return fresh;
  if (kept === 'storm' && noStormAt(season, start)) return fresh;
  return kept;
}

/** A block's weather, with the temperature of the block's middle deciding rain or snow. */
function blockWeather(seed, dayIndex, block, dayOfYear, latitude) {
  let kind = drawKind(seed, dayIndex, block, dayOfYear, latitude);
  const middle = { dayIndex, dayOfYear, minuteOfDay: (block + 0.5) * BLOCK_HOURS * 60 };
  const temperature = temperatureAt(seed, middle, latitude, LOOK[kind].cloud);
  const summer = seasonName(northernDay(dayOfYear, latitude)) === 'summer';
  if (
    (kind === 'rain' || kind === 'drizzle' || kind === 'storm') &&
    temperature <= SNOW_BELOW &&
    !summer
  ) {
    kind = 'snow';
  }
  const look = LOOK[kind];
  const noise = (n) => (unit(seed, dayIndex, block, n) - 0.5) * 0.2;
  return {
    kind,
    cloud: clamp01(look.cloud + noise(2)),
    precipitation: look.rain === 0 ? 0 : Math.max(0.1, Math.min(1, look.rain * (1 + noise(3) * 2))),
    fog: clamp01(look.fog),
    wind: clamp01(look.wind + noise(4)),
  };
}

/**
 * The simulated weather at a moment, as amounts.
 * @param {number} seed
 * @param {When} when
 * @param {number} latitude
 * @returns {{kind: string, cloud: number, precipitation: number, fog: number, wind: number, snowShare: number,
 *            temperature: number}}
 *          `snowShare` (0 to 1) is how much of the precipitation falls as snow, cross-faded with the amounts; `kind` is the
 *          block's; the four amounts (0 to 1) cross-fade from the block before over its first 30 minutes
 */
export function weatherAt(seed, when, latitude = HOME_LATITUDE) {
  const block = Math.floor(when.minuteOfDay / (BLOCK_HOURS * 60));
  const now = blockWeather(seed, when.dayIndex, block, when.dayOfYear, latitude);
  const into = when.minuteOfDay - block * BLOCK_HOURS * 60;
  let mix = { ...now, snowShare: now.kind === 'snow' ? 1 : 0 };
  if (into < FADE_MINUTES) {
    // The block before: the previous one of the same day, or the last of the day before (its own day of the year).
    const before =
      block > 0
        ? blockWeather(seed, when.dayIndex, block - 1, when.dayOfYear, latitude)
        : blockWeather(
            seed,
            when.dayIndex - 1,
            BLOCKS_PER_DAY - 1,
            when.dayOfYear === 1 ? YEAR : when.dayOfYear - 1,
            latitude,
          );
    const t = smooth(into / FADE_MINUTES);
    mix = {
      kind: now.kind,
      snowShare: lerp(before.kind === 'snow' ? 1 : 0, now.kind === 'snow' ? 1 : 0, t),
      cloud: lerp(before.cloud, now.cloud, t),
      precipitation: lerp(before.precipitation, now.precipitation, t),
      fog: lerp(before.fog, now.fog, t),
      wind: lerp(before.wind, now.wind, t),
    };
  }
  return { ...mix, temperature: temperatureAt(seed, when, latitude, mix.cloud) };
}

/**
 * The simulated weather at a moment with its units and its storminess: what a snapshot of `host.world` holds.
 * @param {number} seed
 * @param {When} when
 * @param {number} latitude
 */
export function simulatedWeather(seed, when, latitude = HOME_LATITUDE) {
  const amounts = weatherAt(seed, when, latitude);
  return {
    ...amounts,
    ...unitsOf(amounts, seed, when),
    storminess: storminess(amounts),
    source: 'simulated',
  };
}

/**
 * The weather a share of the way from one weather to another, so that the change has no step.
 * @param {object} from  a simulated weather
 * @param {object} to  another; what is not an amount (its source) is taken from it
 * @param {number} share  0 (the weather of `from`) to 1
 * @param {number} seed
 * @param {When} when
 */
export function blendWeather(from, to, share, seed, when) {
  const mix = (name) => lerp(from[name], to[name], share);
  const amounts = {
    kind: share >= 0.5 ? to.kind : from.kind,
    cloud: mix('cloud'),
    precipitation: mix('precipitation'),
    fog: mix('fog'),
    wind: mix('wind'),
    snowShare: mix('snowShare'),
    temperature: mix('temperature'),
  };
  return {
    ...to,
    ...amounts,
    ...unitsOf(amounts, seed, when),
    storminess: storminess(amounts),
  };
}

/**
 * The weather a preview pins (docs/platform/01 section 10.2): the kind the player chose with its own look and no noise (or the
 * weather the moment has, when only a temperature is pinned), at the temperature chosen or, failing that, the one the moment
 * had; a snowfall with no temperature chosen is at most freezing. The units follow the amounts by the same table as a simulated
 * sky. `source` says `preview`.
 * @param {object} base  the weather the moment would have had (live or simulated)
 * @param {{kind?: string, temperatureC?: number}} preview
 * @param {number} seed
 * @param {When} when
 */
export function previewedWeather(base, preview, seed, when) {
  const pinned = preview.temperatureC;
  if (!preview.kind) {
    return {
      ...base,
      temperature: pinned ?? base.temperature,
      tempC: pinned ?? base.tempC,
      source: 'preview',
    };
  }
  const look = lookOf(preview.kind);
  const temperature =
    pinned ?? (preview.kind === 'snow' ? Math.min(base.temperature, 0) : base.temperature);
  const amounts = {
    kind: look.kind,
    cloud: look.cloud,
    precipitation: look.precipitation,
    fog: look.fog,
    wind: look.wind,
    snowShare: look.snowShare,
    temperature,
  };
  return {
    ...amounts,
    ...unitsOf(amounts, seed, when),
    storminess: look.storminess,
    source: 'preview',
  };
}

/**
 * How much of the ground is covered with snow, 0 to 1: it builds up while it snows and melts above freezing. A function
 * of the time too: it looks back over the last eight days, block by block, so no state is kept.
 * @param {number} seed
 * @param {When} when
 * @param {number} latitude
 */
export function snowCoverAt(seed, when, latitude = HOME_LATITUDE) {
  const DAYS = 8;
  let cover = 0;
  const nowBlock =
    when.dayIndex * BLOCKS_PER_DAY + Math.floor(when.minuteOfDay / (BLOCK_HOURS * 60));
  for (let b = nowBlock - DAYS * BLOCKS_PER_DAY; b <= nowBlock; b++) {
    const dayIndex = Math.floor(b / BLOCKS_PER_DAY);
    const block = b - dayIndex * BLOCKS_PER_DAY;
    const dayOfYear = ((((when.dayOfYear - 1 - (when.dayIndex - dayIndex)) % 365) + 365) % 365) + 1;
    const weather = weatherAt(
      seed,
      { dayIndex, dayOfYear, minuteOfDay: (block + 0.5) * BLOCK_HOURS * 60 },
      latitude,
    );
    if (weather.kind === 'snow') cover += 0.35 * weather.precipitation + 0.1;
    else if (weather.temperature > 0) cover -= 0.012 * weather.temperature;
    cover = clamp01(cover);
  }
  return cover;
}
