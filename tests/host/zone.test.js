import { describe, expect, it } from 'vitest';
import { zoneOffsetMinutes } from '../../shared/zone.js';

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
