// Whether the player has allowed live weather, and what the tray and the Settings window say about it (v0.3, V8; DEC-107,
// docs/platform/02 section 5). Pure: the settings go in, a word comes out.
//
// There is one answer, "Use live weather" (`consent.weather`): nothing is requested until the player has said yes.
// A development or test run that points the connector at a stub server (`DESKTOP2_WEATHER_URL`) counts as the yes for that run,
// but not against a no: a test that turns live weather off must see no request.

import { placeOf } from './default-place.js';

/**
 * Whether a request for the weather may be made now (the player's side of it; the scene's grant is checked by `grant.js`).
 * @param {{consent?: {weather?: boolean}}|null|undefined} settings
 * @param {{stub?: boolean}} [options]  the connector points at a stub server: a development or test run
 * @returns {boolean}
 */
export function weatherAllowed(settings, { stub = false } = {}) {
  const answer = settings?.consent?.weather;
  return answer === true || (stub && answer !== false);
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
 * @param {{consent?: {weather?: boolean}}|null|undefined} settings
 * @param {{stub?: boolean, live: boolean}} state  `live`: the world shows a table from the provider now
 * @returns {'live'|'waiting'|'simulated'}
 *   live: a table is shown; waiting: allowed, no answer yet (or it failed); simulated: not allowed, the player may ask for it
 */
export function weatherState(settings, { stub = false, live }) {
  if (!weatherAllowed(settings, { stub })) return 'simulated';
  return live ? 'live' : 'waiting';
}

/** What "Try it" pins, in words; the kinds are the world's own (`world-preview.js`). */
const TRYING_KINDS = {
  clear: 'a clear sky',
  partly: 'a partly cloudy sky',
  cloudy: 'a cloudy sky',
  fog: 'fog',
  drizzle: 'drizzle',
  rain: 'rain',
  snow: 'snow',
  storm: 'a storm',
};

function tryingText({ season, kind, temperatureC } = {}) {
  return [
    typeof season === 'string' ? season : season ? 'another season' : null,
    TRYING_KINDS[kind],
    temperatureC === undefined ? null : `${temperatureC} °C`,
  ]
    .filter(Boolean)
    .join(', ');
}

/** The minutes the wall clock of `zone` is ahead of UTC at `ms`. */
function offsetMinutes(zone, ms) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(ms);
  const of = (type) => Number(parts.find((part) => part.type === type).value);
  const wall = Date.UTC(of('year'), of('month') - 1, of('day'), of('hour'), of('minute'));
  return (wall - Math.floor(ms / 60_000) * 60_000) / 60_000;
}

const counted = (n, word) => (n ? `${n} ${word}${n === 1 ? '' : 's'}` : null);

/** The time in `zone` and how far it is from the computer's, or null when both clocks show the same. */
function timeThere(zone, { ms, computerZone, locale }) {
  const ahead = offsetMinutes(zone, ms) - offsetMinutes(computerZone, ms);
  if (ahead === 0) return null;
  const size = Math.abs(ahead);
  const length = [counted(Math.floor(size / 60), 'hour'), counted(size % 60, 'minute')]
    .filter(Boolean)
    .join(' ');
  const time = new Intl.DateTimeFormat(locale || [], {
    timeZone: zone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(ms);
  return { time, difference: `${length} ${ahead > 0 ? 'ahead of' : 'behind'} this computer` };
}

/**
 * What a scene with the weather grant shows now (M-29): the words of the tray and of "Network and place" say this, not only
 * whether a table exists. While the weather is allowed, a pin of "Try it" comes first, then a calendar of the scene's own.
 * @param {object} settings
 * @param {object} now
 * @param {boolean} [now.stub]
 * @param {boolean} now.live  the world holds a table from the provider
 * @param {{season?: string|object, kind?: string, temperatureC?: number}} [now.preview]  what "Try it" pins
 * @param {{label: string, value: string}|null} [now.calendar]  the option that gives the scene a calendar of its own (DEC-106)
 * @param {number} [now.ms]
 * @param {string} [now.computerZone]
 * @param {string} [now.locale]  how a time is written (12 or 24 hours)
 */
export function shownWeather(settings, now) {
  const state = weatherState(settings, now);
  const place = placeOf(settings).name;
  if (state === 'simulated') return { state, place };
  const { preview, calendar = null, ms = Date.now(), locale } = now;
  const trying = tryingText(preview);
  if (trying) return { state: 'trying', place, trying, calendar };
  if (calendar) return { state: 'fast', place, calendar };
  const zone = state === 'live' ? clockZone(settings, { stub: now.stub, granted: true }) : null;
  if (!zone) return { state, place };
  const computerZone = now.computerZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const there = timeThere(zone, { ms, computerZone, locale });
  return { state, place, city: place.split(',')[0], there };
}

/** The line under the switch "Use live weather". */
function statusText({ state, trying, calendar, city, there }) {
  switch (state) {
    case 'live': {
      if (!city) return 'The scene shows live weather now.';
      const time = there ? ` (${there.time}, ${there.difference})` : '';
      return `The scene shows the live weather and the time in ${city}${time}.`;
    }
    case 'waiting':
      return 'Live weather is on. No answer has come yet; the scene shows simulated weather until one does.';
    case 'fast':
      return `${calendar.label} is ${calendar.value} in This scene, so it shows simulated weather.`;
    case 'trying': {
      const after = calendar
        ? `${calendar.label} is ${calendar.value} too, so stopping shows simulated weather.`
        : 'Stop trying to see the live weather again.';
      return `You are trying ${trying} in This scene. ${after}`;
    }
    case 'simulated':
      return 'The scene shows simulated weather.';
    default:
      return 'The scene selected now does not show the weather, so nothing is asked for it.';
  }
}

/**
 * The section "Network and place" of the Settings window (docs/platform/01 section 11.1).
 * @param {{consent?: {weather?: boolean}}|null|undefined} settings
 * @param {Parameters<typeof shownWeather>[1] & {shows?: boolean}} now  `shows`: the scene selected now has the weather grant
 */
export function networkView(settings, { shows = true, ...now }) {
  const { stub = false } = now;
  // A scene without the grant is given no table and nothing is asked for it, whatever the cache holds.
  const shown = shows ? shownWeather(settings, { ...now, stub }) : { state: 'other' };
  return {
    // The switch "Use live weather": the player's own yes.
    liveWeather: settings?.consent?.weather === true,
    state: shown.state,
    status: statusText(shown),
    place: placeOf(settings).name,
    placeSaved: Boolean(settings?.place),
    placeTime: placeTime(settings, stub),
    // The city box of this section sends what is typed to the provider, so it needs the same yes as the weather
    // (`weatherAllowed`). The dialog "Use live weather" has its own rule (ask.js, DEC-103).
    search: weatherAllowed(settings, { stub }) ? 'on' : 'off',
  };
}

/**
 * The lines of the tray for a scene that reads the weather: one disabled line saying what the scene shows, or the one item that
 * asks for the live weather.
 * @param {ReturnType<typeof shownWeather>} shown
 * @param {() => void} [onAsk]  chosen "Use live weather..."
 */
export function weatherMenuItems(shown, onAsk) {
  if (shown.state === 'simulated') {
    return [{ label: 'Use live weather...', click: () => onAsk?.() }];
  }
  return [{ label: trayLine(shown).slice(0, 60), enabled: false }];
}

function trayLine({ state, place, trying, calendar, city, there }) {
  if (state === 'live') {
    return there ? `Live weather for ${city}, ${there.time} there` : `Live weather for ${place}`;
  }
  if (state === 'trying') return `Trying ${trying}`;
  if (state === 'fast') return `Simulated weather (${calendar.label} is ${calendar.value})`;
  return 'Live weather is on, no answer yet';
}
