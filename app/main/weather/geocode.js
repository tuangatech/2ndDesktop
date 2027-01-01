// The city search (v0.3, V8b; docs/platform/02 section 11): the typed letters go to Open-Meteo's geocoding, which answers with
// places from GeoNames. Only towns and cities are kept, five are shown, and their coordinates are rounded to 0.1 degree before
// anything else sees them. What was typed and what came back are never logged. Plain Node: the fetch is given by the caller.

import { fetchText } from '../provider-fetch.js';
import { TIMEOUT_MS, TOO_LONG } from './connector.js';
import { MAX_BYTES } from './parse.js';
import { normalizeZone } from './default-place.js';
import { GEOCODING_HOST, roundCoordinate } from './url.js';

/** The search starts here: one letter finds nothing at the provider, two only an exact name. */
export const MIN_LETTERS = 3;
export const MAX_LETTERS = 60;
export const SHOWN = 5;
const MAX_NAME = 60;

/** The typed text as it is sent: no control characters, single spaces, not longer than a city name can be. */
export function cleanQuery(text) {
  if (typeof text !== 'string') return '';
  const clean = text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...clean].slice(0, MAX_LETTERS).join('').trim();
}

export const searchUrl = (query) =>
  `https://${GEOCODING_HOST}/v1/search?name=${encodeURIComponent(query)}&count=10&language=en`;

const text = (value) => (typeof value === 'string' ? cleanQuery(value) : '');
const coordinate = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit;

/**
 * The towns and cities of an answer, at most five. The provider's order is kept, but places of the same name are ranked by
 * their population ("Springfield").
 * @param {string} answer  the body of the response
 * @returns {{id: number, name: string, latitude: number, longitude: number, zone?: string}[]}  `name`: city, region,
 *          country; `zone`: the city's own time zone, when the answer has a usable one
 * @throws {Error} when the answer is not what the provider sends
 */
export function parseSearch(answer) {
  const body = JSON.parse(answer);
  if (!body || typeof body !== 'object' || body.error) throw new Error('not a search answer');
  const list = body.results ?? []; // nothing found: the answer has no `results`
  if (!Array.isArray(list)) throw new Error('the results are not a list');
  const found = [];
  for (const item of list) {
    const city = text(item?.name);
    if (!city || !String(item.feature_code ?? '').startsWith('PPL')) continue;
    if (!coordinate(item.latitude, 90) || !coordinate(item.longitude, 180)) continue;
    const parts = [city, text(item.admin1), text(item.country)];
    found.push({
      city: city.toLowerCase(),
      population: Number.isFinite(item.population) ? item.population : 0,
      name: parts
        .filter((part, at) => part && parts.indexOf(part) === at)
        .join(', ')
        .slice(0, MAX_NAME),
      latitude: roundCoordinate(item.latitude),
      longitude: roundCoordinate(item.longitude),
      zone: normalizeZone(item.timezone),
    });
  }
  const order = new Map();
  for (const { city } of found) if (!order.has(city)) order.set(city, order.size);
  found.sort((a, b) => order.get(a.city) - order.get(b.city) || b.population - a.population);
  return found.slice(0, SHOWN).map(({ name, latitude, longitude, zone }, id) => ({
    id,
    name,
    latitude,
    longitude,
    ...(zone && { zone }),
  }));
}

/**
 * One search at a time: a newer one gives up the one before. The main process keeps the results, and a choice is made by the
 * number of one of them, so the page can never save a place of its own making. A number is never used twice, and the results
 * on show stay choosable until a newer answer replaces them, so a click can never save another town than the one clicked.
 * @param {object} options
 * @param {(url: string, init: object) => Promise<Response>} options.fetch
 * @param {() => boolean} options.allowed  asked before the request and again before the answer is used
 * @param {(line: string) => void} [options.log]
 */
export function createCitySearch({ fetch, allowed, log = () => {} }) {
  let current = null;
  let results = [];
  let nextId = 0;

  const giveUp = () => {
    current?.abort();
    current = null;
  };
  const forget = () => {
    giveUp();
    results = [];
  };

  return {
    /**
     * @param {unknown} typed
     * @returns {Promise<{status: 'ok'|'short'|'off'|'failed'|'stale', results: {id: number, name: string}[]}>}
     */
    async search(typed) {
      giveUp();
      // The page shows no result after these, so none is kept (a stale answer leaves the newer search's alone).
      const none = (status) => {
        if (status !== 'stale') results = [];
        return { status, results: [] };
      };
      if (!allowed()) return none('off');
      const query = cleanQuery(typed);
      if ([...query].length < MIN_LETTERS) return none('short');
      const controller = new AbortController();
      current = controller;
      try {
        const { response, text } = await fetchText(fetch, searchUrl(query), {
          signal: controller.signal,
          timeoutMs: TIMEOUT_MS,
          maxBytes: MAX_BYTES,
          tooLong: TOO_LONG,
        });
        if (!response.ok) throw new Error(`status ${response.status}`);
        const parsed = parseSearch(text);
        if (current !== controller) return none('stale');
        if (!allowed()) return none('off');
        results = parsed.map((item) => ({ ...item, id: nextId++ }));
        return { status: 'ok', results: results.map(({ id, name }) => ({ id, name })) };
      } catch (error) {
        if (current !== controller) return none('stale');
        // A parse error quotes the body: only the kind of the error is written down.
        log(`city search: failed (${error instanceof SyntaxError ? 'not JSON' : error?.name})`);
        return none('failed');
      }
    },
    /** The place of a result of the last search, or null. */
    pick(id) {
      const found = results.find((item) => item.id === id);
      if (!found) return null;
      const { name, latitude, longitude, zone } = found;
      return { name, latitude, longitude, ...(zone && { zone }) };
    },
    forget,
  };
}
