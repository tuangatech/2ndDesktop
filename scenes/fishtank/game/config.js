// Tunable numbers of the game rules. Nothing else in the code base holds game numbers
// (plan section 5). Visual numbers (bubbles, sway, decor) are in scenes/fishtank/view/visualConfig.js and are never
// needed by a server. Times are in milliseconds.

const HOUR = 60 * 60 * 1000;

export const config = {
  growth: {
    pointsPerPellet: 20, // points a fish gets for each meal (a flake of food)
    juvenileAt: 100, // points at which a fry becomes a juvenile
    adultAt: 400, // points at which a juvenile becomes an adult
    fryScale: 0.5, // a fry is this fraction of the adult size
  },
  meals: {
    perFishPerDay: 2, // a fish takes at most this many meals in any `windowMs` (DEC-71, DEC-120; there is no fullness)
    windowMs: 24 * HOUR,
  },
  drowsy: {
    afterMs: 36 * HOUR, // no food for this long makes a fish drowsy
  },
  eggs: {
    pelletsPerEgg: 12, // one egg for every 12 meals fed in total
    maxFish: 8,
  },
  start: {
    fish: 4, // a new tank starts with 4 fry (DEC-120): the first of a random species, the others not of the first
  },
};

// The numbers a test build may change through tuning.json, each with a sane range.
// Anything not listed here, or outside its range, is ignored.
const TUNABLE = {
  'growth.pointsPerPellet': [1, 200],
  'growth.juvenileAt': [10, 1000],
  'growth.adultAt': [20, 5000],
  'meals.perFishPerDay': [1, 20],
  'meals.windowMs': [60 * 1000, 7 * 24 * HOUR],
  'drowsy.afterMs': [60 * 1000, 14 * 24 * HOUR],
  'eggs.pelletsPerEgg': [1, 100],
  'eggs.maxFish': [1, 12],
};

/**
 * Merges a tuning object such as `{ "meals.perFishPerDay": 3 }` into a copy of the config.
 * Returns the new config and which keys were applied or ignored (for the diagnostics text).
 * @param {typeof config} base
 * @param {Record<string, unknown>} [override]
 */
export function applyTuning(base, override) {
  const merged = structuredClone(base);
  const applied = [];
  const ignored = [];
  for (const [key, value] of Object.entries(override ?? {})) {
    const range = TUNABLE[key];
    if (!range || typeof value !== 'number' || !Number.isFinite(value)) {
      ignored.push(key);
      continue;
    }
    if (value < range[0] || value > range[1]) {
      ignored.push(key);
      continue;
    }
    const [group, name] = key.split('.');
    merged[group][name] = value;
    applied.push(key);
  }
  return { config: merged, applied, ignored };
}
