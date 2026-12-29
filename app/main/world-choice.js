// Real time or a simulated world: the player's saved choice (DEC-108, docs/platform/01 section 10.2), kept as `world` in
// settings.json. Pure. The page does what the choice says (app/page/world/choice.js); it trusts what it is given, so only
// the words below leave this module. `app/page/` is not packaged, so the lists are written here too; a test keeps them
// the same as the page's.

export const MODES = Object.freeze(['real', 'simulated']);
/** 'halfday' is a year in 12 hours (DEC-228), 'year' a year in 12 days; the others are one season held. */
export const SEASONS = Object.freeze(['halfday', 'year', 'spring', 'summer', 'autumn', 'winter']);
const KINDS = ['clear', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'snow', 'storm'];

/**
 * What "Weather" may be for a season: 'auto' (it changes by itself) and, for a held season, the kinds that fit it.
 * @param {string} season  one of `SEASONS`
 * @returns {string[]}
 */
export function weathersOf(season) {
  if (isQuickYear(season)) return ['auto'];
  const fits = (kind) => (season === 'winter' ? kind !== 'storm' : kind !== 'snow');
  return ['auto', ...KINDS.filter(fits)];
}

/** A year that runs by itself (no season held): in 12 hours or in 12 days. Its weather is always simulated. */
const isQuickYear = (season) => season === 'halfday' || season === 'year';
/** The year in 12 days is the one that starts at the moment it comes on (a year in 12 hours starts at 6 and at 18 o'clock). */
const quickYear = (world) => world.mode === 'simulated' && world.season === 'year';

/**
 * `world` of the file as `{ mode, season, weather, yearStartedAt }`, or null when nothing was chosen. The season and the
 * weather are kept while the mode is real, for the next time.
 */
export function normalizeWorld(raw) {
  if (!raw || typeof raw !== 'object' || !MODES.includes(raw.mode)) return null;
  // 'yearday' was a year in a day, which the year in 12 hours replaced (DEC-228).
  const saved = raw.season === 'yearday' ? 'halfday' : raw.season;
  const season = SEASONS.includes(saved) ? saved : 'halfday';
  const world = {
    mode: raw.mode,
    season,
    weather: weathersOf(season).includes(raw.weather) ? raw.weather : 'auto',
  };
  const started = Number.isFinite(raw.yearStartedAt) && raw.yearStartedAt >= 0;
  return { ...world, yearStartedAt: quickYear(world) && started ? raw.yearStartedAt : null };
}

const NOTHING_CHOSEN = Object.freeze({ mode: 'real', season: 'halfday', weather: 'auto' });
/** What a new install starts with (DEC-228); everyone else keeps what they have. */
export const NEW_INSTALL_WORLD = Object.freeze({ mode: 'simulated', season: 'halfday' });

/**
 * The choice after the player changed `mode`, `season` or `weather`, or null for anything else. A held weather that does
 * not fit a new season goes back to 'auto'. The year in 12 days starts (on its first of January) when it comes on.
 * @param {object|undefined} saved  `settings.world`
 * @param {{mode?: string, season?: string, weather?: string}} patch
 * @param {number} now  epoch ms
 */
export function changedWorld(saved, patch, now) {
  const entries = Object.entries(patch ?? {});
  const before = normalizeWorld(saved) ?? { ...NOTHING_CHOSEN, yearStartedAt: null };
  const next = { ...before };
  for (const [key, value] of entries) {
    if (!Object.hasOwn(NOTHING_CHOSEN, key) || typeof value !== 'string') return null;
    next[key] = value;
  }
  if (entries.length === 0 || !MODES.includes(next.mode) || !SEASONS.includes(next.season)) {
    return null;
  }
  if (!weathersOf(next.season).includes(next.weather)) {
    if (Object.hasOwn(patch, 'weather')) return null;
    next.weather = 'auto';
  }
  const running = quickYear(before) ? before.yearStartedAt : null;
  next.yearStartedAt = quickYear(next) ? (running ?? Math.floor(now)) : null;
  return next;
}

const SEASON_LABELS = {
  halfday: 'A year in 12 hours',
  year: 'A year in 12 days',
  spring: 'Spring',
  summer: 'Summer',
  autumn: 'Autumn',
  winter: 'Winter',
};
const WEATHER_LABELS = {
  auto: 'Changes by itself',
  clear: 'Clear',
  partly: 'Partly cloudy',
  cloudy: 'Cloudy',
  fog: 'Fog',
  drizzle: 'Drizzle',
  rain: 'Rain',
  snow: 'Snow',
  storm: 'Storm',
};
const labelled = (values, labels) => values.map((value) => ({ value, label: labels[value] }));

/**
 * What the section "Time and weather" of the Settings window draws: the saved choice and what may be chosen. A year in
 * 12 hours and a year in 12 days have no weather to pick (`weathers` is empty).
 * @param {object|undefined} saved  `settings.world`
 * @param {{shows?: boolean}} [options]  the scene selected now shows the season and the weather
 */
export function worldView(saved, { shows = true } = {}) {
  const { mode, season, weather } = normalizeWorld(saved) ?? NOTHING_CHOSEN;
  return {
    mode,
    season,
    weather,
    seasons: labelled(SEASONS, SEASON_LABELS),
    weathers: isQuickYear(season) ? [] : labelled(weathersOf(season), WEATHER_LABELS),
    shows,
  };
}

/** True when the player chose a simulated world: the city is not used and nothing is asked of the provider. */
export const isSimulated = (settings) => settings?.world?.mode === 'simulated';

/** What the page is given: `{ season, weather, startedAt }`, or null for real time. */
export function pageWorld(settings) {
  if (!isSimulated(settings)) return null;
  const { season, weather, yearStartedAt } = settings.world;
  return { season, weather, startedAt: yearStartedAt };
}
