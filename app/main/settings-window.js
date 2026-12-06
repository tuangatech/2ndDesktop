// The Settings window (docs/platform/01 section 11.1, DEC-89, v0.3 V5): what the page is told and what it may change.
// The page (app/page/settings.html) draws what `settingsView` returns and asks the main process for a change through
// `applySetting`; a change applies at once, with no Apply button. Plain Node, so it is unit-tested; the Electron part
// (the window, the bridge, the sender checks) is in main.js.
//
// The preferences left the tray in v0.3 V6d: Sound stays in the tray and the menu bar, and the macOS Window menu has Always
// on top as well, so the window and those items read the same state and a change in one is shown in the other.

import { WHEN_COVERED, WHEN_COVERED_LABELS, normalizeWhenCovered } from './cover-policy.js';
import { answerFor } from './update-check.js';

/** The on/off settings the window may change, and the only ones. */
export const TOGGLES = Object.freeze(['alwaysOnTop', 'launchAtLogin', 'sound', 'updateCheck']);

/** The sections of the window, in order. "This scene" is left out while the running scene has no option (`settingsView`). */
export const SECTIONS = Object.freeze([
  { id: 'general', title: 'General' },
  { id: 'scene', title: 'This scene' },
  { id: 'time', title: 'Time and weather' },
  { id: 'updates', title: 'Updates' },
  { id: 'about', title: 'Privacy and About' },
]);

/**
 * What leaves the computer in this build, in the words of the player (the table of docs/platform/02 section 11 and
 * PRIVACY.md; a row is added with the version that makes the request, so the list never promises what is not there).
 */
export const LEAVES = Object.freeze([
  {
    what: 'Your place, rounded to about 11 km, to ask for the weather',
    to: 'the weather provider (Open-Meteo)',
    when: 'once an hour while the computer is awake and a scene that shows the weather is the selected one, also when it is covered or paused; only if you turned live weather on and chose Real time (Time and weather). It also sees your IP address',
  },
  {
    what: 'The letters you type in the city box',
    to: 'the weather provider’s city search (Open-Meteo)',
    when: 'while you type, in Time and weather and in the dialog “Use live weather”, also before you turn live weather on; not while Simulated is chosen',
  },
  {
    what: 'A request that guesses your city from your IP address (nothing else is sent: the services only see the address)',
    to: 'a free lookup service (FreeIPAPI, or GeoJS when the first does not answer)',
    when: 'once, when you open Time and weather in Real time, have not chosen a city and the selected scene shows the weather; the guess is only a suggestion and is kept only when you turn live weather on; not while Simulated is chosen',
  },
  {
    what: 'A request for the newest version number',
    to: 'this project’s download page (GitHub Pages)',
    when: 'once a day and on “Check now”; “Tell me about updates” turns the daily one off. Only the version number is read',
  },
  {
    what: 'An error report',
    to: 'GitHub (a public issue) or the project’s mailbox',
    when: 'only when you press a button in “Send error report...” and then send it yourself; the window shows the text first',
  },
]);

export const LEAVES_NOTE =
  'Nothing else: no account, no telemetry, no analytics, no crash upload. Every server you reach sees your IP address, like any web server.';

/** Credits of what is in this build (an entry is added with the version that uses the thing). */
export const CREDITS = Object.freeze([
  'Weather data by Open-Meteo.com (CC BY 4.0), interpolated by 2ndDesktop.',
  'Location data based on GeoNames (CC BY 4.0), through the city search of Open-Meteo.',
  'The font is Nunito (SIL Open Font License).',
  'The art is original, drawn with an AI tool, and the sounds are made for this app.',
  '2ndDesktop is open source (MIT license).',
]);

/**
 * @param {object} input
 * @param {'desktop'|'window'|undefined} input.mode
 * @param {boolean} input.alwaysOnTop
 * @param {boolean} input.launchAtLogin  read from the system now, never from a stored copy
 * @param {boolean} input.canLaunchAtLogin
 * @param {boolean} input.sound
 * @param {boolean} input.updateCheck
 * @param {string|undefined} input.whenCovered
 * @param {string} input.version
 * @param {string|null} input.updateVersion  a newer version the last check found
 * @param {string} input.dataFolder  the folder with the saved progress, shown with `~` for the home folder
 * @param {{name: string, options: object[]}} [input.scene]  the running scene's name and its options (`sceneView`)
 * @param {object} [input.network]  the live weather and the place of "Time and weather" (`networkView`,
 *        app/main/weather/allowance.js)
 * @param {object} [input.world]  real time or simulated, in "Time and weather" (`worldView`, app/main/world-choice.js)
 */
export function settingsView(input) {
  const scene = input.scene ?? { name: '', options: [] };
  return {
    sections: SECTIONS.filter(({ id }) => id !== 'scene' || scene.options.length > 0),
    mode: input.mode === 'desktop' ? 'desktop' : 'window',
    alwaysOnTop: Boolean(input.alwaysOnTop),
    launchAtLogin: Boolean(input.launchAtLogin),
    canLaunchAtLogin: input.canLaunchAtLogin !== false,
    sound: input.sound !== false,
    updateCheck: input.updateCheck !== false,
    whenCovered: normalizeWhenCovered(input.whenCovered),
    whenCoveredChoices: WHEN_COVERED.map((word) => ({ word, label: WHEN_COVERED_LABELS[word] })),
    version: String(input.version),
    updateVersion: input.updateVersion ?? null,
    dataFolder: String(input.dataFolder ?? ''),
    scene,
    network: input.network ?? null,
    world: input.world ?? null,
    leaves: LEAVES,
    leavesNote: LEAVES_NOTE,
    credits: CREDITS,
  };
}

/**
 * The section "This scene" (docs/platform/01 section 11.1): the scene's declared options, each with the value it has now and
 * whether that is its default (the window draws a small mark on one that is not). The host draws the controls; a scene
 * never builds a settings screen.
 * @param {string} name  the scene's name
 * @param {object[]} described  `describeOptions(manifest.options)` (app/main/scene-options.js)
 * @param {Record<string, boolean|number|string>} values  `sceneOptions.values(sceneId)`: the full set a scene sees
 */
export function sceneView(name, described, values) {
  return {
    name: String(name ?? ''),
    options: described.map((option) => {
      const value = Object.hasOwn(values, option.id) ? values[option.id] : option.default;
      return { ...option, value, atDefault: value === option.default };
    }),
  };
}

/**
 * The content height of the Settings window: 620, or less on a display whose work area is short (a 1366 x 768 laptop at
 * 125% scaling has about 614), so the window, which cannot be resized or moved above the screen, is never taller than
 * the display and the page scrolls inside it instead. 60 leaves room for the title bar and a margin; never below 320.
 * @param {number} wanted
 * @param {number} workAreaHeight  the height of the display's work area, in the same units as the window
 */
export function settingsHeight(wanted, workAreaHeight) {
  if (!Number.isFinite(workAreaHeight) || workAreaHeight <= 0) return wanted;
  return Math.max(320, Math.min(wanted, Math.floor(workAreaHeight) - 60));
}

/** The controls of the world in "Time and weather", and what each changes (`changedWorld` checks the word). */
const WORLD_KEYS = Object.freeze({
  worldMode: 'mode',
  worldSeason: 'season',
  worldWeather: 'weather',
});

/**
 * One change asked by the page. Only a known toggle with a true or false, a known word of "When the desktop is covered", the
 * switch "Use live weather" with a true or false, or a word for a control of the world, is passed on; anything else is
 * refused (the page is not trusted with more).
 * @param {unknown} key
 * @param {unknown} value
 * @param {{setSetting: (key: string, value: boolean) => void, setWhenCovered: (word: string) => void,
 *          setWeatherConsent?: (value: boolean) => void, setWorld?: (patch: object) => void}} handlers
 * @returns {boolean} true when the change was passed on
 */
export function applySetting(key, value, handlers) {
  if (typeof key !== 'string') return false;
  if (Object.hasOwn(WORLD_KEYS, key)) {
    if (typeof value !== 'string') return false;
    handlers.setWorld?.({ [WORLD_KEYS[key]]: value });
    return true;
  }
  if (key === 'liveWeather') {
    if (typeof value !== 'boolean') return false;
    handlers.setWeatherConsent?.(value);
    return true;
  }
  if (TOGGLES.includes(key)) {
    if (typeof value !== 'boolean') return false;
    handlers.setSetting(key, value);
    return true;
  }
  if (key === 'whenCovered') {
    if (typeof value !== 'string' || !WHEN_COVERED.includes(value)) return false;
    handlers.setWhenCovered(value);
    return true;
  }
  return false;
}

/**
 * The answer of "Check now" for the page: a line, a second line, and whether the download page is offered.
 * @param {{status: string, version?: string}} result  what `updates.checkNow()` returned
 * @param {string} current
 */
export function checkAnswer(result, current) {
  const { message, detail } = answerFor(result, current);
  return { message, detail, offerDownload: result.status === 'newer' };
}
