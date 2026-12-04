// The place the weather and the season are for (v0.3, V8; DEC-60): the city the player chose, saved in settings.json, or the
// default place until then. The default has the same numbers and name as `app/page/place.js` (a test holds them equal; the
// installed app does not ship the page's source, so the main process keeps its own copy).

import { roundCoordinate } from './url.js';

export const DEFAULT_PLACE = Object.freeze({
  name: 'Atlanta, GA',
  latitude: 33.7,
  longitude: -84.4,
});

/**
 * A time zone name that `Intl` knows ("Europe/London"), or null. A name it does not know would throw in every use.
 * @param {unknown} name
 * @returns {string|null}
 */
export function normalizeZone(name) {
  if (typeof name !== 'string' || name === '' || name.length > 64) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return name;
  } catch {
    return null;
  }
}

/**
 * A saved place, checked and rounded to 0.1 degree, or null when it is not usable. `zone` is there only when the city search
 * gave a usable one (DEC-105): a place without it keeps the computer's clock.
 * @param {unknown} raw
 * @returns {{name: string, latitude: number, longitude: number, zone?: string}|null}
 */
export function normalizePlace(raw) {
  const { name, latitude, longitude, zone: given } = /** @type {any} */ (raw) ?? {};
  if (typeof name !== 'string' || name.trim() === '') return null;
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) return null;
  if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  const zone = normalizeZone(given);
  return {
    name: name.trim().slice(0, 60),
    latitude: roundCoordinate(latitude),
    longitude: roundCoordinate(longitude),
    ...(zone && { zone }),
  };
}

/** @param {{place?: unknown}|null|undefined} settings */
export const placeOf = (settings) => normalizePlace(settings?.place) ?? DEFAULT_PLACE;
