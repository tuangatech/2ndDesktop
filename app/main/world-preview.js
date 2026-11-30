// The "Try it" world preview of the Settings window (docs/platform/01 sections 10.2 and 11.1, v0.3 V6b): the season, the weather
// and the temperature a player pins for the session. The main process holds the value (so it survives a scene switch and a
// reload of the page, and ends with the app), checks every change the Settings window asks for, and sends the result to the
// page, which gives it to `host.world.preview`. Plain Node, unit-tested.
//
// The page has its own copy of the rules (`app/page/world/preview.js`: the page folder is not part of the installed app);
// `tests/host/world-preview.test.js` checks that the two agree and that the lists below match the world's.

/** The seasons and kinds the window offers, in the order it draws them. They are the world's own (a test compares them). */
export const PREVIEW_SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);
export const PREVIEW_KINDS = Object.freeze([
  'clear',
  'partly',
  'cloudy',
  'fog',
  'drizzle',
  'rain',
  'snow',
  'storm',
]);
export const TEMPERATURE_LIMITS = Object.freeze({ min: -30, max: 50 });
/** The temperatures the window offers (degrees C): a list, so a keyboard walks it. */
export const PREVIEW_TEMPERATURES = Object.freeze([-15, -10, -5, 0, 5, 10, 15, 20, 25, 30, 35, 40]);

const FIELDS = ['season', 'kind', 'temperatureC'];
const isWhole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

function checkField(field, value) {
  if (value === null) return { ok: true, value: null };
  if (field === 'kind') return PREVIEW_KINDS.includes(value) ? { ok: true, value } : { ok: false };
  if (field === 'temperatureC') {
    const fine =
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= TEMPERATURE_LIMITS.min &&
      value <= TEMPERATURE_LIMITS.max;
    return fine ? { ok: true, value } : { ok: false };
  }
  if (typeof value === 'string') {
    return PREVIEW_SEASONS.includes(value) ? { ok: true, value } : { ok: false };
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const keys = Object.keys(value);
    if (keys.length === 1 && keys[0] === 'month' && isWhole(value.month, 1, 12)) {
      return { ok: true, value: { month: value.month } };
    }
    if (keys.length === 1 && keys[0] === 'dayOfYear' && isWhole(value.dayOfYear, 1, 365)) {
      return { ok: true, value: { dayOfYear: value.dayOfYear } };
    }
  }
  return { ok: false };
}

/**
 * Checks a patch from the Settings window: only the known fields, each valid or `null` (let go). Nothing else is passed on.
 * @param {unknown} patch
 * @returns {{ok: true, patch: Record<string, unknown>} | {ok: false}}
 */
export function checkPreview(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return { ok: false };
  const out = {};
  for (const key of Object.keys(patch)) {
    if (!FIELDS.includes(key)) return { ok: false };
    if (patch[key] === undefined) continue;
    const checked = checkField(key, patch[key]);
    if (!checked.ok) return { ok: false };
    out[key] = checked.value;
  }
  return { ok: true, patch: out };
}

/** The session's preview: what is pinned now, for the page and for the Settings window. */
export function createWorldPreviewState() {
  let current = {};
  return {
    /** What is pinned: a new plain object (the caller may keep it). */
    get: () => ({ ...current }),
    /**
     * Pins parts of the world; a field set to `null` is let go.
     * @returns {{ok: boolean, changed?: boolean}}
     */
    change(patch) {
      const checked = checkPreview(patch);
      if (!checked.ok) return { ok: false };
      const next = { ...current };
      for (const [key, value] of Object.entries(checked.patch)) {
        if (value === null) delete next[key];
        else next[key] = value;
      }
      const changed = JSON.stringify(next) !== JSON.stringify(current);
      current = next;
      return { ok: true, changed };
    },
    /** Lets go of everything. */
    clear() {
      const changed = Object.keys(current).length > 0;
      current = {};
      return { ok: true, changed };
    },
  };
}
