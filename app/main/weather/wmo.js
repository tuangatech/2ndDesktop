// WMO weather codes (the `weather_code` of Open-Meteo) to the kinds of `weather@1`: clear, partly, cloudy, fog, drizzle, rain,
// snow, storm (docs/platform/02 section 11). Pure. The table lists the codes the provider documents; a code that is not in it
// is tolerated: the kind then follows the cloud cover, so a new code never breaks a table (a risk row of the v0.3 plan).
//
// A rain or drizzle that falls at or below the snow temperature is turned into snow later, by the world (`world/live.js`),
// from the temperature, so the freezing codes (56, 57, 66, 67) stay drizzle and rain here: the rule is in one place only, and a
// row whose temperature is a hole never shows snow from its code alone (the test of the WMO table holds this).

/** The kinds of `weather@1` that this table gives. */
export const KINDS = Object.freeze([
  'clear',
  'partly',
  'cloudy',
  'fog',
  'drizzle',
  'rain',
  'snow',
  'storm',
]);

const TABLE = new Map([
  [0, 'clear'], // clear sky
  [1, 'clear'], // mainly clear
  [2, 'partly'], // partly cloudy
  [3, 'cloudy'], // overcast
  [45, 'fog'],
  [48, 'fog'], // depositing rime fog
  [51, 'drizzle'],
  [53, 'drizzle'],
  [55, 'drizzle'],
  [56, 'drizzle'], // freezing drizzle
  [57, 'drizzle'],
  [61, 'rain'],
  [63, 'rain'],
  [65, 'rain'],
  [66, 'rain'], // freezing rain
  [67, 'rain'],
  [71, 'snow'],
  [73, 'snow'],
  [75, 'snow'],
  [77, 'snow'], // snow grains
  [80, 'rain'], // rain showers
  [81, 'rain'],
  [82, 'rain'],
  [85, 'snow'], // snow showers
  [86, 'snow'],
  [95, 'storm'], // thunderstorm
  [96, 'storm'], // with slight hail
  [99, 'storm'], // with heavy hail
]);

/** The kind that a cloud cover (0 to 100) alone suggests, for a code that is missing or unknown. */
function kindFromCloud(cloud) {
  if (!Number.isFinite(cloud)) return 'cloudy';
  if (cloud < 20) return 'clear';
  if (cloud < 60) return 'partly';
  return 'cloudy';
}

/** Whether the code is one the table knows. */
export const knownCode = (code) => TABLE.has(code);

/**
 * The kind of weather for a WMO code.
 * @param {unknown} code
 * @param {number} [cloud]  the cloud cover in percent, used only when the code is missing or unknown
 * @returns {string}
 */
export function kindOfCode(code, cloud) {
  return TABLE.get(/** @type {number} */ (code)) ?? kindFromCloud(cloud);
}
