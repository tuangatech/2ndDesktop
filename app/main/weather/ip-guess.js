// The guess of the city from the IP address (v0.3, step 5; DEC-110, docs/platform/02 section 11): when the player opens "Time and
// weather" in Real time and has not chosen a city, the city box is filled with the town the IP address points to, so the player
// can keep it with one click on the switch or type another. Two services, one after the other: FreeIPAPI first, GeoJS when the
// first does not answer or answers nothing usable. The guess is only a suggestion: nothing is saved until the player keeps it,
// and it is never sent anywhere. What the service sees is the IP address, which every request shows anyway. The answer is read
// for the town, the region, the country, the coordinates (rounded to 0.1 degree at once) and the time zone, and dropped.
// Plain Node: the fetch is given by the caller.

import { readCapped, TIMEOUT_MS } from './connector.js';
import { normalizeZone } from './default-place.js';
import { cleanQuery } from './geocode.js';
import { FREEIPAPI_HOST, FREEIPAPI_PATH, GEOJS_HOST, GEOJS_PATH, roundCoordinate } from './url.js';

const MAX_NAME = 60;
/** A name as the city search writes it: no control characters, single spaces, not longer than a place name can be. */
const word = cleanQuery;
const inRange = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit;

/** The place of one answer, or null when it has no town or no usable coordinates (the service then counts as not answering). */
function placeOf({ city, region, country, latitude, longitude, zone }) {
  const town = word(city);
  if (!town || !inRange(latitude, 90) || !inRange(longitude, 180)) return null;
  // 0,0 is what a service gives for an address it cannot place.
  if (latitude === 0 && longitude === 0) return null;
  const parts = [town, word(region), word(country)];
  const name = parts
    .filter((part, at) => part && parts.indexOf(part) === at)
    .join(', ')
    .slice(0, MAX_NAME);
  const own = normalizeZone(zone);
  return {
    name,
    latitude: roundCoordinate(latitude),
    longitude: roundCoordinate(longitude),
    ...(own && { zone: own }),
  };
}

/**
 * FreeIPAPI: `cityName`, `regionName`, `countryName`, numbers for the coordinates and a list `timeZones`. The list is the zones of
 * the whole country in its documented example (Sydney comes with twelve, the first of them in Antarctica), so a zone is taken from
 * it only when it holds exactly one: a place without a zone keeps the computer's clock (DEC-105) and never another country's.
 */
export function parseFreeIpApi(answer) {
  const body = JSON.parse(answer);
  if (!body || typeof body !== 'object') return null;
  return placeOf({
    city: body.cityName,
    region: body.regionName,
    country: body.countryName,
    latitude: body.latitude,
    longitude: body.longitude,
    zone:
      Array.isArray(body.timeZones) && body.timeZones.length === 1 ? body.timeZones[0] : undefined,
  });
}

/** GeoJS: `city`, `region`, `country`, the coordinates as text and one `timezone`. */
export function parseGeoJs(answer) {
  const body = JSON.parse(answer);
  if (!body || typeof body !== 'object') return null;
  const number = (value) =>
    typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return placeOf({
    city: body.city,
    region: body.region,
    country: body.country,
    latitude: number(body.latitude),
    longitude: number(body.longitude),
    zone: body.timezone,
  });
}

/** The two services, in the order they are asked. */
const SERVICES = Object.freeze([
  { name: 'freeipapi', url: `https://${FREEIPAPI_HOST}${FREEIPAPI_PATH}`, parse: parseFreeIpApi },
  { name: 'geojs', url: `https://${GEOJS_HOST}${GEOJS_PATH}`, parse: parseGeoJs },
]);

/**
 * One guess at a time; a good answer is kept until the app ends (a window opened again does not ask again), a failure is not
 * (the next opening tries again).
 * @param {object} options
 * @param {(url: string, init: object) => Promise<Response>} options.fetch
 * @param {() => boolean} options.allowed  asked before each request: false in a simulated world, and in a test run with no stub
 * @param {(line: string) => void} [options.log]
 */
export function createIpGuess({ fetch, allowed, log = () => {} }) {
  let kept = null;
  let running = null;

  async function ask() {
    for (const service of SERVICES) {
      if (!allowed()) return null;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const response = await fetch(service.url, { signal: controller.signal });
        if (!response.ok) throw new Error(`status ${response.status}`);
        const place = service.parse(await readCapped(response));
        if (place) return place;
        log(`ip guess: ${service.name} gave no town`);
      } catch (error) {
        // A parse error quotes the body: only the kind of the error is written down.
        log(
          `ip guess: ${service.name} failed (${error instanceof SyntaxError ? 'not JSON' : error?.name})`,
        );
      } finally {
        clearTimeout(timeout);
      }
    }
    return null;
  }

  return {
    /** The guessed place `{name, latitude, longitude, zone?}`, or null: no answer, nothing usable, or not allowed. */
    async guess() {
      if (kept) return kept;
      running ??= ask()
        .then((place) => {
          if (place && allowed()) kept = place;
          return kept;
        })
        .finally(() => {
          running = null;
        });
      return running;
    },
    /** The guess made so far, or null. Never asks. */
    current: () => kept,
    /** Drops the guess (the player chose a city, or the world became simulated). */
    forget() {
      kept = null;
    },
  };
}
