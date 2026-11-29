import { describe, expect, it } from 'vitest';
import { daylightOf, phaseAt } from '../../app/page/world/daylight.js';
import { nightnessAt, sunTimes } from '../../app/page/time.js';

const MIN = 60_000;
const EDT = { offsetMinutes: -240, standardOffsetMinutes: -300 };
const midnight = (y, m, d, offset) => Date.UTC(y, m - 1, d) - offset * MIN;

describe('the phase of the day', () => {
  const day = midnight(2026, 10, 20, -240);
  const sun = sunTimes(day + 12 * 60 * MIN, 33.7, EDT, -84.4);

  it('goes night, dawn, golden, day, golden, dusk, night in order through a day', () => {
    const order = [];
    for (let m = 0; m < 1440; m += 5) {
      const phase = phaseAt(day + m * MIN, sun);
      if (order.at(-1) !== phase) order.push(phase);
    }
    expect(order).toEqual(['night', 'dawn', 'golden', 'day', 'golden', 'dusk', 'night']);
  });

  it('puts the edges where the smooth nightness of host.time is 1: night is exactly the dark', () => {
    for (let m = 0; m < 1440; m += 3) {
      const ms = day + m * MIN;
      const dark = nightnessAt(ms, sun) === 1;
      expect(phaseAt(ms, sun) === 'night').toBe(dark);
    }
  });

  it('dawn holds sunrise and dusk holds sunset', () => {
    expect(phaseAt(sun.sunrise, sun)).toBe('dawn');
    expect(phaseAt(sun.sunset, sun)).toBe('dusk');
    expect(phaseAt(sun.noon, sun)).toBe('day');
  });

  it('is day all day in a polar day and night all day in a polar night', () => {
    const june = midnight(2026, 6, 21, 120);
    const december = midnight(2026, 12, 21, 60);
    const north = { offsetMinutes: 120, standardOffsetMinutes: 60 };
    const polarDay = sunTimes(june + 12 * 60 * MIN, 69.6, north, 18.9);
    const polarNight = sunTimes(
      december + 12 * 60 * MIN,
      69.6,
      { offsetMinutes: 60, standardOffsetMinutes: 60 },
      18.9,
    );
    expect(polarDay.polar).toBe('day');
    expect(polarNight.polar).toBe('night');
    for (let m = 0; m < 1440; m += 60) {
      expect(phaseAt(june + m * MIN, polarDay)).toBe('day');
      expect(phaseAt(december + m * MIN, polarNight)).toBe('night');
    }
  });
});

describe('the daylight part of a snapshot', () => {
  it('holds the phase, the polar flag, the nightness and the sun times of host.time, null at the poles', () => {
    const june = midnight(2026, 6, 21, 120);
    const sun = sunTimes(
      june + 12 * 60 * MIN,
      69.6,
      { offsetMinutes: 120, standardOffsetMinutes: 60 },
      18.9,
    );
    expect(daylightOf(june + 12 * 60 * MIN, sun, 0)).toEqual({
      phase: 'day',
      polar: 'day',
      nightness: 0,
      sunrise: null,
      noon: sun.noon,
      sunset: null,
      dayLengthMinutes: 1440,
    });
    const day = midnight(2026, 3, 20, -240);
    const normal = sunTimes(day + 12 * 60 * MIN, 33.7, EDT, -84.4);
    const d = daylightOf(normal.noon, normal, 0);
    expect(d.polar).toBeNull();
    expect(d.sunrise).toBe(normal.sunrise);
    expect(Math.abs(d.dayLengthMinutes - 12 * 60)).toBeLessThan(10);
  });
});
