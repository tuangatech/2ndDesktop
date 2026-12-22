import { describe, expect, it } from 'vitest';
import { multiply } from '../../shared/colour.js';
import { GRADE, SKY, blend, gradeAt, skyColours, timeOfDay } from '../../shared/sky.js';

const DAY = 86_400_000;
const SUN = { sunrise: 6 * 3_600_000, sunset: 18 * 3_600_000, polar: null };
const CLEAR = { kind: 'clear', cloud: 0, storminess: 0, precipitation: 0 };

describe('shared/sky.js: the sky of a scene with a sky', () => {
  it('the sun and the moon cross the sky once each, and a polar day or night keeps one overhead', () => {
    expect(timeOfDay(12 * 3_600_000, SUN, 0).sun).toBeCloseTo(0.5, 5);
    expect(timeOfDay(12 * 3_600_000, SUN, 0).moon).toBeNull();
    expect(timeOfDay(24 * 3_600_000, SUN, 1).moon).toBeCloseTo(0.5, 5);
    expect(timeOfDay(DAY / 2, { sunrise: null, sunset: null, polar: 'day' }, 0).sun).toBe(0.5);
    expect(timeOfDay(DAY / 2, { sunrise: null, sunset: null, polar: 'night' }, 1).moon).toBe(0.5);
  });

  it('the farm house palette is the default, and a scene can pass its own', () => {
    const day = timeOfDay(12 * 3_600_000, SUN, 0);
    expect(skyColours(day, CLEAR)).toEqual({ top: SKY.day[0], bottom: SKY.day[1] });
    const lake = { ...SKY, day: ['#112233', '#445566'] };
    expect(skyColours(day, CLEAR, lake)).toEqual({ top: '#112233', bottom: '#445566' });
    const night = timeOfDay(0, SUN, 1);
    expect(skyColours(night, CLEAR)).toEqual({ top: SKY.night[0], bottom: SKY.night[1] });
  });

  it('the grade is white in clear daylight, and takes its colours from the scene', () => {
    const day = timeOfDay(12 * 3_600_000, SUN, 0);
    expect(gradeAt(day, CLEAR)).toEqual({ multiply: '#ffffff', haze: 0 });
    const night = timeOfDay(0, SUN, 1);
    expect(gradeAt(night, CLEAR).multiply).toBe(GRADE.night);
    expect(gradeAt(night, CLEAR, 0, { ...GRADE, night: '#808080' }).multiply).toBe('#808080');
  });

  it('blend holds t between 0 and 1, and multiply is channel by channel', () => {
    expect(blend('#000000', '#ffffff', 2)).toBe('#ffffff');
    expect(blend('#000000', '#ffffff', -1)).toBe('#000000');
    expect(blend('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(multiply('#ffffff', '#336699')).toBe('#336699');
    expect(multiply('#808080', '#808080')).toBe('#404040');
  });
});
