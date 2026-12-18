// The player's settings, kept in `settings.json` in the user data folder. Plain Node, so it is unit-tested.
// Only the booleans below are changed through `set`; other keys in the file are kept. `activeScene` is read by
// app/main/scene-registry.js (`chooseActiveScene`, which falls back for anything it does not know) and written by `setActiveScene`.
import { WHEN_COVERED } from './cover-policy.js';
import { CHOICES as DISPLAY_CHOICES } from './display-mode.js';
import { normalizeWindowBounds } from './placement.js';
import { isSceneId } from './scene-id.js';
import { OPTION_ID_PATTERN } from './scene-options.js';
import { readJson, writeJsonAtomic } from './store.js';
import { normalizePlace } from './weather/default-place.js';
import { changedWorld, normalizeWorld } from './world-choice.js';

// The settings that are one of a few known words: the display mode and the desktop attempt, and
// "When the desktop is covered" (a missing value means the default, `always`; see cover-policy.js).
const CHOICES = Object.freeze({
  ...DISPLAY_CHOICES,
  whenCovered: WHEN_COVERED,
});

// `updateCheck` is "Tell me about updates" (docs/platform/03 section 3.5): on until the player turns it off.
// `placeLabelAlways` keeps the label of the city, its time and its weather on the desktop (DEC-161): off until the player turns it on.
export const DEFAULTS = Object.freeze({
  alwaysOnTop: false,
  sound: true,
  updateCheck: true,
  placeLabelAlways: false,
});
const BOOLEAN_KEYS = Object.keys(DEFAULTS);

/**
 * The raw file content with every known setting a boolean (the default when it is missing or of a wrong type).
 * `window` (the remembered window rectangle) is kept only when it is a valid rectangle; `displayMode`, `desktopAttempt` and `whenCovered` only when they are known words.
 */
export function normalizeSettings(raw) {
  const data = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const out = { ...data };
  for (const key of BOOLEAN_KEYS) {
    out[key] = typeof data[key] === 'boolean' ? data[key] : DEFAULTS[key];
  }
  // The choices (display mode, desktop attempt, when covered): only a known word is kept.
  for (const [key, allowed] of Object.entries(CHOICES)) {
    if (!allowed.includes(data[key])) delete out[key];
  }
  // The values of the scenes' options (`sceneOptions.<sceneId>.<optionId>`, docs/platform/01 section 11.2): only plain values
  // under a valid scene id and option id are kept. Whether a value still fits its option is decided when the scene starts.
  const sceneOptions = normalizeSceneOptions(data.sceneOptions);
  if (sceneOptions) out.sceneOptions = sceneOptions;
  else delete out.sceneOptions;
  // `consent` holds the player's answers to the questions of the host (v0.3: `weather`, true or false; missing: not asked yet).
  if (typeof data.consent?.weather === 'boolean') out.consent = { weather: data.consent.weather };
  else delete out.consent;
  // The city the player chose (V8b), rounded; without one the default place is used.
  const place = normalizePlace(data.place);
  if (place) out.place = place;
  else delete out.place;
  // Real time or a simulated world (DEC-108); without it the world is real.
  const world = normalizeWorld(data.world);
  if (world) out.world = world;
  else delete out.world;
  const windowBounds = normalizeWindowBounds(data.window);
  if (windowBounds) out.window = windowBounds;
  else delete out.window;
  // The display desktop mode is on (DEC-139): the id the operating system gave it; without one, the main display.
  if (Number.isSafeInteger(data.desktopDisplay)) out.desktopDisplay = data.desktopDisplay;
  else delete out.desktopDisplay;
  return out;
}

const MAX_SAVED_TEXT = 60;
const isSavedValue = (value) =>
  typeof value === 'boolean' ||
  Number.isFinite(value) ||
  (typeof value === 'string' && value.length <= MAX_SAVED_TEXT);

/** `sceneOptions` of the file as `{ sceneId: { optionId: value } }`, or null when nothing in it is usable. */
function normalizeSceneOptions(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const [sceneId, values] of Object.entries(raw)) {
    if (!isSceneId(sceneId) || !values || typeof values !== 'object' || Array.isArray(values))
      continue;
    const kept = Object.fromEntries(
      Object.entries(values).filter(
        ([id, value]) => OPTION_ID_PATTERN.test(id) && isSavedValue(value),
      ),
    );
    if (Object.keys(kept).length > 0) out[sceneId] = kept;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** @param {{file: string}} options */
export function createSettingsStore({ file }) {
  let cache = null;
  const load = () => {
    const read = readJson(file);
    cache = normalizeSettings(read.status === 'ok' ? read.data : null);
    return cache;
  };
  const save = (next) => {
    try {
      writeJsonAtomic(file, next);
    } catch {
      return false;
    }
    cache = next;
    return true;
  };
  return {
    get() {
      return cache ?? load();
    },
    /** Sets one known boolean setting and saves. Returns false for an unknown key or a value that is not a boolean. */
    set(key, value) {
      if (!BOOLEAN_KEYS.includes(key) || typeof value !== 'boolean') return false;
      return save({ ...(cache ?? load()), [key]: value });
    },
    /**
     * Sets known words such as { displayMode: 'desktop', desktopAttempt: 'trying' } or { whenCovered: 'auto' } in one write.
     * Returns false (and writes nothing) if a key is unknown or a value is not one of its words.
     */
    setChoices(patch) {
      const entries = Object.entries(patch ?? {});
      if (entries.length === 0) return false;
      if (!entries.every(([key, value]) => CHOICES[key]?.includes(value))) return false;
      const current = cache ?? load();
      if (entries.every(([key, value]) => current[key] === value)) return true;
      return save({ ...current, ...Object.fromEntries(entries) });
    },
    /** Remembers the scene that runs (`activeScene`). Returns false for anything that is not a scene id, or when the file cannot be written. */
    setActiveScene(id) {
      if (!isSceneId(id)) return false;
      const current = cache ?? load();
      if (current.activeScene === id) return true;
      return save({ ...current, activeScene: id });
    },
    /**
     * Saves one option of a scene. The caller has checked the value against the scene's manifest (`validValue`); here only
     * the shape is checked: a scene id, an option id and a plain value. Returns false for anything else.
     */
    setSceneOption(sceneId, optionId, value) {
      if (!isSceneId(sceneId) || !OPTION_ID_PATTERN.test(optionId) || !isSavedValue(value))
        return false;
      const current = cache ?? load();
      const mine = current.sceneOptions?.[sceneId] ?? {};
      if (mine[optionId] === value) return true;
      return save({
        ...current,
        sceneOptions: { ...current.sceneOptions, [sceneId]: { ...mine, [optionId]: value } },
      });
    },
    /** Forgets every saved option of a scene ("Reset to defaults"). Returns true when nothing was saved or it is done. */
    clearSceneOptions(sceneId) {
      if (!isSceneId(sceneId)) return false;
      const current = cache ?? load();
      if (!current.sceneOptions?.[sceneId]) return true;
      const rest = { ...current.sceneOptions };
      delete rest[sceneId];
      const next = { ...current };
      if (Object.keys(rest).length > 0) next.sceneOptions = rest;
      else delete next.sceneOptions;
      return save(next);
    },
    /**
     * The player's answer to "Use live weather" (`consent.weather`). Returns false for anything that is not a boolean, or when the
     * file cannot be written.
     */
    setWeatherConsent(value) {
      if (typeof value !== 'boolean') return false;
      const current = cache ?? load();
      if (current.consent?.weather === value) return true;
      return save({ ...current, consent: { ...current.consent, weather: value } });
    },
    /**
     * The city the player chose, or null for the default place. The answer to "Use live weather" is kept: with the switch on,
     * the connector asks for the new place (DEC-115). Returns false for anything that is not a place, or when the file cannot
     * be written.
     */
    setPlace(raw) {
      const place = raw === null ? null : normalizePlace(raw);
      if (raw !== null && !place) return false;
      const current = cache ?? load();
      const next = { ...current };
      if (place) next.place = place;
      else delete next.place;
      return save(next);
    },
    /**
     * Changes the world the player chose: any of `mode`, `season` and `weather` (world-choice.js); `now` starts the year in
     * 12 days. Returns false for anything else, or when the file cannot be written.
     */
    setWorld(patch, now) {
      const current = cache ?? load();
      const world = changedWorld(current.world, patch, now);
      if (!world) return false;
      const old = current.world;
      if (old && Object.keys(world).every((key) => old[key] === world[key])) return true;
      return save({ ...current, world });
    },
    /** Remembers the window rectangle (x, y, width, height). Returns false for anything that is not a rectangle. */
    setWindow(bounds) {
      const window = normalizeWindowBounds(bounds);
      if (!window) return false;
      const current = cache ?? load();
      const old = current.window;
      if (old && ['x', 'y', 'width', 'height'].every((k) => old[k] === window[k])) return true;
      return save({ ...current, window });
    },
    /** Remembers the display desktop mode is on (`Display.id`). Returns false for anything that is not an id. */
    setDesktopDisplay(id) {
      if (!Number.isSafeInteger(id)) return false;
      const current = cache ?? load();
      if (current.desktopDisplay === id) return true;
      return save({ ...current, desktopDisplay: id });
    },
  };
}
