import { describe, expect, it } from 'vitest';
import { createFormat, formatTemperature, regionOf, usesFahrenheit } from '../../app/page/units.js';

describe('the region of the computer decides the scale', () => {
  it('reads the region of a locale, or the likely one of a bare language', () => {
    expect(regionOf('en-US')).toBe('US');
    expect(regionOf('en-GB')).toBe('GB');
    expect(regionOf('de')).toBe('DE');
    expect(regionOf('en')).toBe('US');
    expect(regionOf('not a locale')).toBeNull();
    expect(regionOf(undefined)).toBeNull();
  });

  it('uses Fahrenheit in the United States and the few regions that follow it, Celsius elsewhere', () => {
    for (const locale of ['en-US', 'en', 'es-US', 'en-BS', 'en-LR']) {
      expect(usesFahrenheit(locale), locale).toBe(true);
    }
    for (const locale of ['en-GB', 'de-DE', 'fr-CA', 'ja-JP', 'pt-BR', '', undefined]) {
      expect(usesFahrenheit(locale), String(locale)).toBe(false);
    }
  });
});

describe('formatTemperature', () => {
  it('writes whole degrees with the unit of the region', () => {
    expect(formatTemperature(9, 'en-GB')).toBe('9 °C');
    expect(formatTemperature(9, 'en-US')).toBe('48 °F');
    expect(formatTemperature(23.6, 'de-DE')).toBe('24 °C');
    expect(formatTemperature(0, 'en-US')).toBe('32 °F');
    expect(formatTemperature(24, 'en-US')).toBe('75 °F');
  });

  it('never writes a negative zero and keeps a real minus', () => {
    expect(formatTemperature(-0.4, 'en-GB')).toBe('0 °C');
    expect(formatTemperature(-5, 'en-GB')).toBe('-5 °C');
    expect(formatTemperature(-18, 'en-US')).toBe('0 °F');
    expect(formatTemperature(-30, 'en-US')).toBe('-22 °F');
  });

  it('writes nothing for a number that is not one', () => {
    for (const value of [NaN, Infinity, undefined, null, '9'])
      expect(formatTemperature(value, 'en-US')).toBe('');
  });
});

describe('host.format', () => {
  it('reads the locale at each call, so a changed language shows at once', () => {
    let locale = 'en-US';
    const format = createFormat(() => locale);
    expect(format.temperature(9)).toBe('48 °F');
    locale = 'fr-FR';
    expect(format.temperature(9)).toBe('9 °C');
  });

  it('is frozen', () => {
    expect(Object.isFrozen(createFormat(() => 'en-US'))).toBe(true);
  });
});
