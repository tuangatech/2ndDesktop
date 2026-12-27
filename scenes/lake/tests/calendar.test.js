import { describe, expect, it } from 'vitest';
import { CALENDAR, yearOf } from '../game/calendar.js';
import { animalWeight } from '../game/animals.js';

const DRY = { precipitation: 0, storminess: 0, wind: 0.1, cloud: 0.1 };
const snap = { weather: DRY, snowCover: 0 };
const NOON = { night: 0, golden: 0 };
const DAWN = { night: 0, golden: 1 };

// the first day of each month of a year of 365 days
const MONTH = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The middle of each month. */
const MID = MONTH.map((d, i) => d + Math.floor(((MONTH[i + 1] ?? 366) - d) / 2));

describe('the calendar of the animals', () => {
  it('runs from day 1 to day 365 for each animal, in order, with every amount from 0 to 1', () => {
    for (const [name, keys] of Object.entries(CALENDAR)) {
      expect(keys[0][0], name).toBe(1);
      expect(keys.at(-1)[0], name).toBe(365);
      for (let i = 1; i < keys.length; i++)
        expect(keys[i][0], name).toBeGreaterThan(keys[i - 1][0]);
      for (const [, v] of keys) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
      expect(keys[0][1], `${name} starts the year as it ends it`).toBe(keys.at(-1)[1]);
    }
  });

  it('never jumps from one day to the next', () => {
    for (const name of Object.keys(CALENDAR)) {
      for (let day = 2; day <= 365; day++) {
        expect(Math.abs(yearOf(name, day) - yearOf(name, day - 1)), `${name} ${day}`).toBeLessThan(
          0.2,
        );
      }
    }
  });

  it('has the animals of each month that the owner was given (2026-12-27)', () => {
    // [month, animals that are about (a little at least) in the middle of it]
    const about = {
      Jan: ['deer', 'heron', 'ducks', 'geese'],
      Feb: ['deer', 'heron', 'ducks', 'geese'],
      Mar: ['deer', 'heron', 'ducks', 'geese'],
      Apr: ['deer', 'heron', 'ducks', 'geese', 'butterflies', 'dragonflies'],
      May: ['deer', 'heron', 'ducks', 'geese', 'butterflies', 'dragonflies'],
      Jun: ['deer', 'heron', 'ducks', 'butterflies', 'dragonflies'],
      Jul: ['deer', 'heron', 'ducks', 'butterflies', 'dragonflies'],
      Aug: ['deer', 'heron', 'ducks', 'butterflies', 'dragonflies'],
      Sep: ['deer', 'heron', 'ducks', 'geese', 'butterflies', 'dragonflies'],
      Oct: ['deer', 'heron', 'ducks', 'geese', 'butterflies', 'dragonflies'],
      Nov: ['deer', 'heron', 'ducks', 'geese'],
      Dec: ['deer', 'heron', 'ducks', 'geese'],
    };
    MID.forEach((day, i) => {
      const there = Object.keys(CALENDAR).filter((name) => yearOf(name, day) > 0.05);
      expect(there.sort(), NAMES[i]).toEqual([...about[NAMES[i]]].sort());
    });
  });

  it('shows something at every time of the year: no month has fewer than four animals', () => {
    for (const day of MID) {
      expect(
        Object.keys(CALENDAR).filter((n) => yearOf(n, day) > 0.05).length,
      ).toBeGreaterThanOrEqual(4);
    }
  });

  it('puts the winter animals at about a third to a half of their summer chance', () => {
    for (const name of ['heron', 'ducks']) {
      expect(yearOf(name, 15)).toBeGreaterThan(0.3);
      expect(yearOf(name, 15)).toBeLessThan(0.5);
      expect(yearOf(name, 196)).toBe(1);
    }
  });

  it('has a name that has no year at 0', () => {
    expect(yearOf('fish', 100)).toBe(0);
  });
});

describe('the animals by day in the middle of winter', () => {
  it('has a deer at noon in the cold, more than in summer, and a heron and ducks at all', () => {
    expect(animalWeight('deer', snap, NOON, 15)).toBeGreaterThan(
      animalWeight('deer', snap, NOON, 196),
    );
    expect(animalWeight('heron', snap, DAWN, 15)).toBeGreaterThan(0.5);
    expect(animalWeight('ducks', snap, NOON, 15)).toBeGreaterThan(0.3);
  });
});
