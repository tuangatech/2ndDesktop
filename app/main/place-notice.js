// The little label at the bottom left of the desktop or the window that tells where the player has just moved the scenes to:
// "London 11:02 PM", and "London 11:02 PM · Clear, 9 °C" once live weather is on and its answer is in (DEC-114). It is shown
// for one minute after the player chooses a city or turns "Use live weather" on, whatever scene runs. The main process holds
// it (the page loads again when a city changes, so the page cannot), builds the words, and the page only draws them.
//
// Pure apart from the clock that is passed in. The time is the city's own at the moment of the change and does not tick;
// the temperature and the time are written the way of the computer's region (DEC-113).

import { formatTemperature } from '../../shared/units.js';
import { isSimulated } from './world-choice.js';
import { placeOf } from './weather/default-place.js';

/** How long the label stays after a change. */
export const NOTICE_MS = 60_000;

const KIND_WORDS = Object.freeze({ partly: 'Partly cloudy' });
/** "Clear", "Partly cloudy", "Rain": the kind of the live row in words. */
export const kindWords = (kind) =>
  KIND_WORDS[kind] ??
  (typeof kind === 'string' && kind ? kind[0].toUpperCase() + kind.slice(1) : '');

/**
 * The row of an hourly table that holds `ms`, with the temperature worked out between it and the next row, or null when the
 * table does not reach `ms`. Rows are `{ms, kind, tempC, ...}`, one an hour, in time order.
 */
export function rowAt(rows, ms) {
  if (!Array.isArray(rows)) return null;
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (!(row.ms <= ms)) continue;
    const next = rows[i + 1];
    const span = next ? next.ms - row.ms : 0;
    if (!next && ms - row.ms >= 3_600_000) return null;
    const along = span > 0 ? Math.min(1, (ms - row.ms) / span) : 0;
    // An hour may have no temperature (null in the table): then none is given, never one worked out from a null.
    const here = Number.isFinite(row.tempC) ? row.tempC : null;
    const tempC =
      here !== null && next && Number.isFinite(next.tempC)
        ? here + (next.tempC - here) * along
        : here;
    return { kind: row.kind, tempC };
  }
  return null;
}

/** The city's own time written for `locale`, or null when the place has no usable zone. */
function timeIn(zone, ms, locale) {
  if (!zone) return null;
  try {
    return new Intl.DateTimeFormat(locale || [], {
      timeZone: zone,
      hour: 'numeric',
      minute: '2-digit',
    }).format(ms);
  } catch {
    return null;
  }
}

/**
 * @param {{ttlMs?: number, now?: () => number}} [options]
 */
export function createPlaceNotice({ ttlMs = NOTICE_MS, now = Date.now } = {}) {
  /** @type {{since: number, head: string}|null} */
  let state = null;

  /**
   * The player has chosen a city or turned live weather on: start the minute. Nothing is shown for the default place (it is
   * never shown, DEC-110) or in a simulated world.
   * @returns {boolean} whether a label began
   */
  function show(settings, { locale } = {}) {
    if (!settings?.place || isSimulated(settings)) return false;
    const place = placeOf(settings);
    const city = place.name.split(',')[0].trim();
    const since = now();
    const time = timeIn(place.zone, since, locale);
    state = { since, head: time ? `${city} ${time}` : city };
    return true;
  }

  function clear() {
    state = null;
  }

  /**
   * What to draw now, or null when nothing is due.
   * @param {object} settings
   * @param {{rows?: object[]|null, live?: boolean, locale?: string}} [now_]  `live`: the world holds a table from the provider
   * @returns {{text: string, until: number}|null}  `until` is the end of the minute (epoch ms)
   */
  function get(settings, { rows = null, live = false, locale } = {}) {
    if (!state) return null;
    if (!settings?.place || isSimulated(settings) || now() >= state.since + ttlMs) {
      state = null;
      return null;
    }
    const row = live ? rowAt(rows, now()) : null;
    // The pieces that exist, so that a missing kind or temperature leaves no dangling ", ".
    const weather = row
      ? [kindWords(row.kind), formatTemperature(row.tempC, locale)].filter(Boolean).join(', ')
      : '';
    return {
      text: weather ? `${state.head} · ${weather}` : state.head,
      until: state.since + ttlMs,
    };
  }

  return { show, clear, get };
}
