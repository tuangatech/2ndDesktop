import { describe, expect, it } from 'vitest';
import { wallClock, zoneDateTime, zoneMoment, zoneOffsetMinutes } from '../../shared/zone.js';

const WINTER = Date.UTC(2026, 0, 15, 12, 0, 0);
const SUMMER = Date.UTC(2026, 6, 15, 12, 0, 0);

describe('zoneOffsetMinutes', () => {
  it('is east positive and follows daylight saving', () => {
    expect(zoneOffsetMinutes('America/New_York', WINTER)).toBe(-300);
    expect(zoneOffsetMinutes('America/New_York', SUMMER)).toBe(-240);
    expect(zoneOffsetMinutes('Europe/London', WINTER)).toBe(0);
    expect(zoneOffsetMinutes('Asia/Kolkata', WINTER)).toBe(330);
  });

  it('gives the same answer for any second of the minute', () => {
    expect(zoneOffsetMinutes('Asia/Kolkata', WINTER + 59_999)).toBe(330);
    expect(zoneOffsetMinutes('UTC', WINTER + 1)).toBe(0);
  });
});

describe('wallClock, zoneDateTime and zoneMoment', () => {
  it('reads the wall clock of a zone', () => {
    expect(wallClock('America/New_York', WINTER)).toEqual({
      year: 2026,
      month: 1,
      day: 15,
      hour: 7,
      minute: 0,
      second: 0,
    });
    expect(wallClock('Asia/Kolkata', WINTER + 5_000).second).toBe(5);
  });

  it('writes the date and the time with their zeros, midnight as 00', () => {
    expect(zoneDateTime('America/New_York', Date.UTC(2026, 0, 5, 5, 3))).toEqual({
      date: '2026-01-05',
      time: '00:03',
    });
    expect(zoneDateTime('Asia/Tokyo', Date.UTC(2026, 11, 31, 20, 0))).toEqual({
      date: '2027-01-01',
      time: '05:00',
    });
  });

  it('turns a wall clock back into the moment, in winter and in summer', () => {
    expect(zoneMoment('America/New_York', '2026-12-30', '09:30')).toBe(
      Date.parse('2026-12-30T14:30:00Z'),
    );
    expect(zoneMoment('America/New_York', '2026-07-01', '09:30')).toBe(
      Date.parse('2026-07-01T13:30:00Z'),
    );
    expect(zoneMoment('Asia/Kolkata', '2026-01-15', '17:30')).toBe(
      Date.parse('2026-01-15T12:00:00Z'),
    );
  });

  it('round-trips every half hour of a day that has a clock change, except the hours around the change', () => {
    const start = Date.UTC(2026, 2, 8, 0, 0); // New York springs forward on 8 March, at 02:00 local
    for (let i = 0; i < 48; i++) {
      const ms = start + i * 30 * 60_000;
      const { date, time } = zoneDateTime('America/New_York', ms);
      if (date === '2026-03-08' && time >= '01:00' && time < '07:00') continue;
      expect(zoneMoment('America/New_York', date, time)).toBe(ms);
    }
  });
});
