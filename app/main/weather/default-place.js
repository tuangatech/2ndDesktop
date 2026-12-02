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
 * A saved place, checked and rounded to 0.1 degree, or null when it is not usable.
 * @param {unknown} raw
 * @returns {{name: string, latitude: number, longitude: number}|null}
 */
export function normalizePlace(raw) {
  const { name, latitude, longitude } = /** @type {any} */ (raw) ?? {};
  if (typeof name !== 'string' || name.trim() === '') return null;
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) return null;
  if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return {
    name: name.trim().slice(0, 60),
    latitude: roundCoordinate(latitude),
    longitude: roundCoordinate(longitude),
  };
}

/** @param {{place?: unknown}|null|undefined} settings */
export const placeOf = (settings) => normalizePlace(settings?.place) ?? DEFAULT_PLACE;
