// Whether the player has allowed live weather, and what the tray and the Settings window say about it (v0.3, V8; DEC-88,
// docs/platform/02 section 5). Pure: the settings go in, a word comes out.
//
// The network setting has three choices, `ask` by default:
//   - Ask first: nothing is requested until the player has said yes to "Use live weather" (`consent.weather`);
//   - Allow: the bundled scenes use what they declare without asking;
//   - Never: nothing is requested, whatever else is set.
// A development or test run that points the connector at a stub server (`DESKTOP2_WEATHER_URL`) counts as the consent for that run,
// but not against Never: a test of "Never" must see no request.

import { placeOf } from './default-place.js';

export const NETWORK_CHOICES = Object.freeze(['ask', 'allow', 'never']);

/** The words of the Settings window for the three choices. */
export const NETWORK_LABELS = Object.freeze({
  ask: 'Ask first',
  allow: 'Allow',
  never: 'Never',
});

const NETWORK_HINTS = Object.freeze({
  ask: 'The weather is not asked for until you say yes. A city typed in the “Use live weather” dialog is sent as you type.',
  allow: 'The scenes that come with the app use the weather without asking.',
  never:
    'Nothing is sent by any scene. The weather is simulated. “Tell me about updates” is a separate setting.',
});

/** @param {{network?: string}|null|undefined} settings */
export const networkOf = (settings) =>
  NETWORK_CHOICES.includes(settings?.network) ? settings.network : 'ask';

/**
 * Whether a request for the weather may be made now (the player's side of it; the scene's grant is checked by `grant.js`).
 * @param {{network?: string, consent?: {weather?: boolean}}|null|undefined} settings
 * @param {{stub?: boolean}} [options]  the connector points at a stub server: a development or test run
 * @returns {boolean}
 */
export function weatherAllowed(settings, { stub = false } = {}) {
  const network = networkOf(settings);
  if (network === 'never') return false;
  if (network === 'allow' || stub) return true;
  return settings?.consent?.weather === true;
}

/**
 * The time zone the clock of a scene follows (DEC-105): the chosen city's own while live weather is on, for a scene with the
 * weather grant. Null means the computer's clock: live weather off, the default place, a place saved without a zone, or no
 * grant. The setting decides, not whether an answer has come, so an outage never moves the clock.
 * @param {object} settings
 * @param {{stub?: boolean, granted: boolean}} options
 * @returns {string|null}
 */
export function clockZone(settings, { stub = false, granted }) {
  if (!granted || !weatherAllowed(settings, { stub })) return null;
  return placeOf(settings).zone ?? null;
}

/** Whose time "Network and place" says the scenes show for a chosen city; null for the default place. */
function placeTime(settings, stub) {
  if (!settings?.place) return null;
  // Without the yes there is no city box either, so a missing zone is not worth a word.
  if (!weatherAllowed(settings, { stub })) return 'computer';
  return placeOf(settings).zone ? 'city' : 'unknown';
}

/**
 * What the tray says about the weather of a scene that reads it.
 * @param {{network?: string, consent?: {weather?: boolean}}|null|undefined} settings
 * @param {{stub?: boolean, live: boolean}} state  `live`: the world shows a table from the provider now
 * @returns {'live'|'waiting'|'simulated'|'never'}
 *   live: a table is shown; waiting: allowed, no answer yet (or it failed); simulated: not allowed, the player may ask for it; never
 */
export function weatherState(settings, { stub = false, live }) {
  if (networkOf(settings) === 'never') return 'never';
  if (!weatherAllowed(settings, { stub })) return 'simulated';
  return live ? 'live' : 'waiting';
}

/**
 * The section "Network and place" of the Settings window (docs/platform/01 section 11.1).
 * @param {{network?: string, consent?: {weather?: boolean}}|null|undefined} settings
 * @param {{stub?: boolean, live: boolean, shows?: boolean}} state  `shows`: the scene selected now has the weather grant
 */
export function networkView(settings, { stub = false, live, shows = true }) {
  const network = networkOf(settings);
  // A scene without the grant is given no table and nothing is asked for it, whatever the cache holds.
  const state = shows ? weatherState(settings, { stub, live }) : 'other';
  return {
    network,
    choices: NETWORK_CHOICES.map((word) => ({
      word,
      label: NETWORK_LABELS[word],
      hint: NETWORK_HINTS[word],
    })),
    // The switch "Use live weather": the player's own yes under Ask first; implied by Allow; off under Never.
    liveWeather: network === 'allow' || (network === 'ask' && settings?.consent?.weather === true),
    liveWeatherLocked: network === 'ask' ? null : network,
    state,
    place: placeOf(settings).name,
    placeSaved: Boolean(settings?.place),
    placeTime: placeTime(settings, stub),
    // The city box of this section sends what is typed to the provider, so it needs the same yes as the weather
    // (`weatherAllowed`). The dialog "Use live weather" has its own rule (ask.js, DEC-103).
    search: network === 'never' ? 'never' : weatherAllowed(settings, { stub }) ? 'on' : 'off',
  };
}

/**
 * The lines of the tray for a scene that reads the weather: one disabled line saying what the scene shows, or the one item that
 * asks for the live weather.
 * @param {'live'|'waiting'|'simulated'|'never'} state
 * @param {string} placeName
 * @param {() => void} [onAsk]  chosen "Use live weather..."
 */
export function weatherMenuItems(state, placeName, onAsk) {
  if (state === 'simulated') return [{ label: 'Use live weather...', click: () => onAsk?.() }];
  const label =
    state === 'live'
      ? `Live weather for ${placeName}`
      : state === 'waiting'
        ? 'Live weather is on, no answer yet'
        : 'Simulated weather (the network is set to Never)';
  return [{ label: label.slice(0, 60), enabled: false }];
}
