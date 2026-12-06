// The request of the weather connector (docs/platform/02 section 11, DEC-91): one URL, built here and nowhere else, so what
// leaves the machine is the same text for every player: the rounded coordinates and nothing else. Pure; the network call is made
// by the connector with Electron's `net.fetch` (a later step of V7).

export const FORECAST_HOST = 'api.open-meteo.com';
export const GEOCODING_HOST = 'geocoding-api.open-meteo.com';
/** The two services that guess the city from the IP address (DEC-110): the first, then the backup. */
export const FREEIPAPI_HOST = 'free.freeipapi.com';
export const FREEIPAPI_PATH = '/api/v1/json';
export const GEOJS_HOST = 'get.geojs.io';
export const GEOJS_PATH = '/v1/ip/geo.json';

/** The only addresses the weather session may reach (plan v0.3, decision 5): the forecast, the city search and, for the guess
 * of the city (DEC-110), the two IP services. */
const ALLOWED = Object.freeze([
  Object.freeze({ host: FORECAST_HOST, path: '/v1/forecast' }),
  Object.freeze({ host: GEOCODING_HOST, path: '/v1/search' }),
  Object.freeze({ host: FREEIPAPI_HOST, path: FREEIPAPI_PATH }),
  Object.freeze({ host: GEOJS_HOST, path: GEOJS_PATH }),
]);

/** The six hourly variables, in the order of the request. No `current`, no `daily`, no `timezone` (DEC-91). */
export const HOURLY = Object.freeze([
  'temperature_2m',
  'weather_code',
  'cloud_cover',
  'precipitation',
  'wind_speed_10m',
  'wind_direction_10m',
]);

/** How many hours of the future one answer carries. */
export const FORECAST_HOURS = 24;
/** The hours of the past that seed an empty or old log, asked once (three days). */
export const SEED_HOURS = 72;

/** Coordinates are rounded to 0.1 degree before they leave the machine (about 11 km). */
export const roundCoordinate = (value) => Math.round(value * 10) / 10;

/**
 * The addresses the weather session may reach: the forecast and the city search of the provider, and the two services that guess
 * the city from the IP address (and, for a development or test
 * run that points the connector at a stub server, the same paths on that origin). Every other address is refused, so a redirect
 * or a mistake cannot send the rounded place or the typed letters anywhere else.
 * @param {string|null} [stubOrigin]  for example `http://127.0.0.1:5000`
 * @returns {(url: string) => boolean}
 */
export function createWeatherFilter(stubOrigin = null) {
  const stub = stubOrigin === null ? null : new URL(stubOrigin).origin; // once: a malformed one throws here, not at every request
  return (url) => {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return false;
    }
    if (parsed.username || parsed.password) return false;
    const known = ALLOWED.filter(({ path }) => path === parsed.pathname);
    if (known.length === 0) return false;
    if (parsed.protocol === 'https:' && known.some(({ host }) => parsed.host === host)) return true;
    return stub !== null && parsed.origin === stub;
  };
}

/**
 * The URL of one forecast request.
 * @param {{latitude: number, longitude: number}} place  as saved (already coarse, but rounded again here)
 * @param {{seed?: boolean}} [options]  `seed`: also ask for the past 72 hours, to seed the snow log
 * @returns {string}
 * @throws {TypeError} when a coordinate is not a number in its range: nothing is sent for a place that cannot be right
 */
export function forecastUrl(place, { seed = false } = {}) {
  const { latitude, longitude } = place ?? {};
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new TypeError('the latitude is not a number between -90 and 90');
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new TypeError('the longitude is not a number between -180 and 180');
  }
  // `toFixed(1)` writes "-0.0" for a small negative number that rounds to zero; the place is the same, the text should be too.
  const text = (value) => {
    const rounded = roundCoordinate(value);
    return (Object.is(rounded, -0) ? 0 : rounded).toFixed(1);
  };
  const query = [
    `latitude=${text(latitude)}`,
    `longitude=${text(longitude)}`,
    `hourly=${HOURLY.join(',')}`,
    `forecast_hours=${FORECAST_HOURS}`,
    ...(seed ? [`past_hours=${SEED_HOURS}`] : []),
    'timeformat=unixtime',
    'wind_speed_unit=ms',
  ];
  return `https://${FORECAST_HOST}/v1/forecast?${query.join('&')}`;
}
