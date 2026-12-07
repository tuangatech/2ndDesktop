// How a number is written for the player: by the region of the computer (its language setting), never by the region of a
// place the player looked up. `host.format` gives a scene these; the weather of London is in degrees Celsius for a player
// in Atlanta only when the computer is set to a region that uses them. Pure (the locale is passed in), so it is unit-tested.

// The regions whose usual scale is Fahrenheit (CLDR's temperature preference): the United States and the places that follow it.
const FAHRENHEIT = new Set([
  'US',
  'BS',
  'BZ',
  'KY',
  'PW',
  'LR',
  'FM',
  'MH',
  'PR',
  'GU',
  'VI',
  'AS',
  'MP',
]);

/** The region of a locale: the one written in it ("en-US"), or the likely one of its language ("en" is US, "de" is DE). */
export function regionOf(locale) {
  try {
    return new Intl.Locale(locale).maximize().region ?? null;
  } catch {
    return null;
  }
}

/** True when a computer set to `locale` shows temperatures in degrees Fahrenheit. */
export const usesFahrenheit = (locale) => FAHRENHEIT.has(regionOf(locale));

/**
 * A temperature in degrees Celsius written the way of the computer's region: "48 °F" or "9 °C", rounded to a whole degree.
 * @param {number} celsius
 * @param {string} [locale]
 */
export function formatTemperature(celsius, locale) {
  if (!Number.isFinite(celsius)) return '';
  const fahrenheit = usesFahrenheit(locale);
  const value = Math.round(fahrenheit ? (celsius * 9) / 5 + 32 : celsius);
  return `${value === 0 ? 0 : value} °${fahrenheit ? 'F' : 'C'}`;
}

/** What `host.format` is: functions of the computer's locale, read at each call (the language can change). */
export function createFormat(getLocale = () => globalThis.navigator?.language) {
  return Object.freeze({
    temperature: (celsius) => formatTemperature(celsius, getLocale()),
  });
}
