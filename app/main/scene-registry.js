// The scenes the main process knows: every folder `scenes/<id>/` with a `scene.json` and an `index.js`, read from disk
// without loading any scene code (docs/platform/01 section 8.2, "the host reads manifests without loading any scene
// code"). The page finds the same scenes at build time (app/page/scenes.js, Vite's glob); tests/host/scene-registry.test.js
// checks that both lists agree. Plain Node, so it is unit-tested.
import fs from 'node:fs';
import path from 'node:path';
import { checkOptions } from './scene-options.js';
import { SCENE_ID_PATTERN } from './scene-id.js';

// The id is also the folder name and the name of the scene's record file (docs/platform/01 section 8.2: lowercase and
// dashes, 3 to 32 characters); the rule is in scene-id.js, shared with the record store and the settings.
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const MAX_NAME = 40;
const MAX_SUMMARY = 100;
const MAX_HINT = 100;
const MAX_AUTHORS = 10;

const isPlainText = (value) =>
  typeof value === 'string' &&
  Array.from(value).every((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127);

/**
 * Checks what the host needs of a bundled scene's `scene.json`. Other keys are allowed and ignored (the manifest grows
 * with the contract); only the fields below are checked.
 * `summary` and `authors` are not required (a development scene may leave them out; a test asks for them of every scene of the
 * repository), but when they are there they must have the shape of docs/platform/01 section 8.2.
 * Not checked on purpose, because these scenes are ours and the other rows of that table (apiVersion, minHost,
 * license.assets, reserved ids, thumbnail, budget) are the catalog's checks. For the
 * scene store, also: the exact case of `index.js` as `readdir` returns it (a Mac or Windows disk ignores case, Linux
 * does not) and the bidirectional control characters in a name.
 * @param {unknown} raw  the parsed manifest
 * @param {string} folder  the name of the folder it was read from
 * @returns {{ok: true, manifest: object} | {ok: false, problems: string[]}}
 */
export function checkManifest(raw, folder) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, problems: ['scene.json is not an object'] };
  }
  const problems = [];
  if (typeof raw.id !== 'string' || !SCENE_ID_PATTERN.test(raw.id)) {
    problems.push(
      'id must be 3 to 32 characters: lowercase letters, digits and dashes, a letter first',
    );
  } else if (raw.id !== folder) {
    problems.push(`id "${raw.id}" is not the folder name "${folder}"`);
  }
  // No `&`: the name goes into the tray and menu bar labels, where one `&` is dropped on macOS and makes the next letter
  // an access key on Windows (Mac, Re W-20 addendum). `npm run new-scene` refuses it too.
  if (
    !isPlainText(raw.name) ||
    raw.name.trim() === '' ||
    raw.name.length > MAX_NAME ||
    raw.name.includes('&')
  ) {
    problems.push(`name must be plain text of 1 to ${MAX_NAME} characters, without &`);
  }
  if ('summary' in raw) {
    // One line on the store card (a word of the player's, never markup): the same plain text as the name, but longer.
    if (
      !isPlainText(raw.summary) ||
      raw.summary.trim() === '' ||
      raw.summary.length > MAX_SUMMARY ||
      raw.summary.includes('&')
    ) {
      problems.push(`summary must be plain text of 1 to ${MAX_SUMMARY} characters, without &`);
    }
  }
  // The scene's line of the first-launch hint (app/page/hint.js): shown as text, never as markup.
  if (
    'hint' in raw &&
    (!isPlainText(raw.hint) || raw.hint.trim() === '' || raw.hint.length > MAX_HINT)
  ) {
    problems.push(`hint must be plain text of 1 to ${MAX_HINT} characters`);
  }
  if ('authors' in raw) {
    if (
      !Array.isArray(raw.authors) ||
      raw.authors.length < 1 ||
      raw.authors.length > MAX_AUTHORS ||
      !raw.authors.every((a) => isPlainText(a) && a.trim() !== '' && a.length <= MAX_NAME)
    ) {
      problems.push(
        `authors must be a list of 1 to ${MAX_AUTHORS} names, each plain text of 1 to ${MAX_NAME} characters`,
      );
    }
  }
  if (typeof raw.version !== 'string' || !VERSION_PATTERN.test(raw.version)) {
    problems.push('version must look like 0.1.0');
  }
  if (!Number.isInteger(raw.schema) || raw.schema < 1) {
    problems.push('schema must be a whole number from 1');
  }
  if (typeof raw.license?.code !== 'string' || raw.license.code.trim() === '') {
    problems.push('license.code is required');
  }
  if ('fps' in raw && !(typeof raw.fps === 'number' && raw.fps >= 5 && raw.fps <= 30)) {
    problems.push('fps must be a number from 5 to 30');
  }
  if ('atlas' in raw && raw.atlas !== null && !(typeof raw.atlas === 'string' && raw.atlas)) {
    problems.push('atlas must be a name, or null for a scene drawn in code');
  }
  if ('dev' in raw && typeof raw.dev !== 'boolean') {
    problems.push('dev must be true or false');
  }
  // The scene's options (docs/platform/01 section 11.2): a list that breaks a rule refuses the scene, with every reason.
  if ('options' in raw) problems.push(...checkOptions(raw.options));
  return problems.length ? { ok: false, problems } : { ok: true, manifest: { ...raw } };
}

/**
 * Reads every scene folder under `scenesDir`. A folder that is not a scene (no `scene.json`) is skipped; a scene whose
 * manifest does not pass `checkManifest`, or that has no `index.js`, is left out and reported in `rejected`.
 * @param {string} scenesDir
 * @param {{requireIndex?: boolean}} [options]  `requireIndex: false` for an installed app, which ships the manifests
 *        but not the scenes' source (Vite has bundled it into the page)
 * @returns {{scenes: object[], rejected: {folder: string, problems: string[]}[]}}  scenes sorted by id
 */
export function readSceneManifests(scenesDir, { requireIndex = true } = {}) {
  const scenes = [];
  const rejected = [];
  let entries;
  try {
    entries = fs.readdirSync(scenesDir, { withFileTypes: true });
  } catch {
    return { scenes, rejected };
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(scenesDir, entry.name);
    const manifestFile = path.join(dir, 'scene.json');
    if (!fs.existsSync(manifestFile)) continue;
    let raw;
    try {
      raw = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    } catch {
      rejected.push({ folder: entry.name, problems: ['scene.json is not valid JSON'] });
      continue;
    }
    const checked = checkManifest(raw, entry.name);
    if (!checked.ok) {
      rejected.push({ folder: entry.name, problems: checked.problems });
    } else if (requireIndex && !fs.existsSync(path.join(dir, 'index.js'))) {
      rejected.push({ folder: entry.name, problems: ['index.js is missing'] });
    } else {
      scenes.push(checked.manifest);
    }
  }
  scenes.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { scenes, rejected };
}

/**
 * The scenes a player may choose. A scene marked `dev: true` (the empty scene, used for baselines and tests) is listed
 * only in a development or test build; an installed release never shows it.
 * @param {object[]} scenes
 * @param {{dev: boolean}} options
 */
export function listedScenes(scenes, { dev }) {
  return scenes.filter((scene) => dev || scene.dev !== true);
}

/**
 * The scene to run: the one the settings name, if it is a scene the player may have in this build, otherwise the
 * fallback (the tank). The main process decides this, never the page. A hand-edited `settings.json` cannot start a
 * `dev: true` scene in a release build, and an unknown or malformed id falls back.
 * @param {unknown} wanted  `activeScene` from settings.json
 * @param {object[]} scenes  from `readSceneManifests`
 * @param {{dev: boolean, fallback: string}} options
 * @returns {string}
 */
export function chooseActiveScene(wanted, scenes, { dev, fallback }) {
  if (typeof wanted !== 'string') return fallback;
  return listedScenes(scenes, { dev }).some((scene) => scene.id === wanted) ? wanted : fallback;
}
