import { describe, expect, it } from 'vitest';
import {
  NOTICE_MS,
  createPlaceNotice,
  kindWords,
  msToNextMinute,
  rowAt,
} from '../../app/main/place-notice.js';

const HOUR = 3_600_000;
// 23:02 in London (UTC+0 in winter) on a December day.
const T0 = Date.UTC(2026, 11, 6, 23, 2, 0);
const london = {
  name: 'London, England, United Kingdom',
  latitude: 51.5,
  longitude: -0.1,
  zone: 'Europe/London',
};
const withPlace = (place, rest = {}) => ({ place, consent: { weather: true }, ...rest });
const hour = (ms, kind, tempC) => ({
  ms,
  kind,
  tempC,
  cloud: 0,
  precipMmH: 0,
  windMs: 0,
  windDeg: 0,
});
const US = { locale: 'en-US' };

function clock(start = T0) {
  let ms = start;
  return { now: () => ms, tick: (by) => (ms += by) };
}

describe('the words of the label', () => {
  it('names the city and writes its own time the way of the computer', () => {
    const c = clock();
    const notice = createPlaceNotice({ now: c.now });
    expect(notice.show(withPlace(london), US)).toBe(true);
    expect(notice.get(withPlace(london), US)?.text).toBe('London 11:02 PM');
    const german = createPlaceNotice({ now: c.now });
    german.show(withPlace(london), { locale: 'de-DE' });
    expect(german.get(withPlace(london), { locale: 'de-DE' })?.text).toBe('London 23:02');
  });

  it('uses the zone of the city, not the zone of the computer', () => {
    const tokyo = { name: 'Tokyo, Japan', latitude: 35.7, longitude: 139.7, zone: 'Asia/Tokyo' };
    const notice = createPlaceNotice({ now: clock().now });
    notice.show(withPlace(tokyo), US);
    expect(notice.get(withPlace(tokyo), US)?.text).toBe('Tokyo 8:02 AM');
  });

  it('gives the name alone when the city has no usable zone', () => {
    const notice = createPlaceNotice({ now: clock().now });
    const nowhere = { ...london, zone: undefined };
    notice.show(withPlace(nowhere), US);
    expect(notice.get(withPlace(nowhere), US)?.text).toBe('London');
  });

  it('does not tick: the time is the one of the change, later calls give the same words', () => {
    const c = clock();
    const notice = createPlaceNotice({ now: c.now });
    notice.show(withPlace(london), US);
    c.tick(45_000); // the clock of the city is at 11:02 PM and 45 seconds, and the label still says 11:02 PM
    expect(notice.get(withPlace(london), US)?.text).toBe('London 11:02 PM');
    c.tick(14_000); // past the next minute of the city's own clock
    expect(notice.get(withPlace(london), US)?.text).toBe('London 11:02 PM');
  });

  it('adds the weather of the live table, with the temperature of the computer’s region', () => {
    const notice = createPlaceNotice({ now: clock().now });
    notice.show(withPlace(london), US);
    const rows = [
      hour(T0 - 2 * HOUR, 'cloudy', 8),
      hour(T0 - HOUR, 'clear', 9),
      hour(T0, 'partly', 9),
      hour(T0 + HOUR, 'rain', 9),
    ];
    expect(notice.get(withPlace(london), { rows, live: true, ...US })?.text).toBe(
      'London 11:02 PM · Partly cloudy, 48 °F',
    );
    // The temperature is written at each call in the locale given (the time was written once, at the change).
    expect(notice.get(withPlace(london), { rows, live: true, locale: 'de-DE' })?.text).toBe(
      'London 11:02 PM · Partly cloudy, 9 °C',
    );
  });

  it('never invents a temperature or leaves a dangling comma when an hour has none (null in the table)', () => {
    const words = (rows) => {
      const notice = createPlaceNotice({ now: clock().now });
      notice.show(withPlace(london), US);
      return notice.get(withPlace(london), { rows, live: true, ...US })?.text;
    };
    // No temperature now: the kind alone, even when the next hour has one.
    expect(words([hour(T0 - HOUR, 'clear', null), hour(T0 + HOUR, 'clear', 5)])).toBe(
      'London 11:02 PM · Clear',
    );
    expect(words([hour(T0, 'clear', null)])).toBe('London 11:02 PM · Clear');
    // No temperature in the next hour: this hour's own.
    expect(words([hour(T0, 'clear', 5), hour(T0 + HOUR, 'clear', null)])).toBe(
      'London 11:02 PM · Clear, 41 °F',
    );
    // No kind: the temperature alone.
    expect(words([hour(T0, undefined, 5)])).toBe('London 11:02 PM · 41 °F');
    // Neither: no weather part at all.
    expect(words([hour(T0, undefined, null)])).toBe('London 11:02 PM');
  });

  it('adds no weather while the table is not live, or does not reach the moment', () => {
    const notice = createPlaceNotice({ now: clock().now });
    notice.show(withPlace(london), US);
    const rows = [hour(T0 - HOUR, 'clear', 9)];
    expect(notice.get(withPlace(london), { rows, live: false, ...US })?.text).toBe(
      'London 11:02 PM',
    );
    expect(notice.get(withPlace(london), { rows: null, live: true, ...US })?.text).toBe(
      'London 11:02 PM',
    );
    const old = [hour(T0 - 3 * HOUR, 'clear', 9)];
    expect(notice.get(withPlace(london), { rows: old, live: true, ...US })?.text).toBe(
      'London 11:02 PM',
    );
  });
});

describe('the minute', () => {
  it('lasts a minute from the change, with its end in the answer', () => {
    const c = clock();
    const notice = createPlaceNotice({ now: c.now });
    notice.show(withPlace(london), US);
    expect(notice.get(withPlace(london), US)?.until).toBe(T0 + NOTICE_MS);
    c.tick(NOTICE_MS - 1);
    expect(notice.get(withPlace(london), US)).not.toBeNull();
    c.tick(1);
    expect(notice.get(withPlace(london), US)).toBeNull();
    // Gone for good, not back when asked again.
    c.tick(-5);
    expect(notice.get(withPlace(london), US)).toBeNull();
  });

  it('starts again at a second change', () => {
    const c = clock();
    const notice = createPlaceNotice({ now: c.now });
    notice.show(withPlace(london), US);
    c.tick(50_000);
    notice.show(withPlace(london), US);
    c.tick(50_000);
    expect(notice.get(withPlace(london), US)?.until).toBe(T0 + 50_000 + NOTICE_MS);
  });

  it('can be shorter, for a test', () => {
    const c = clock();
    const notice = createPlaceNotice({ ttlMs: 1500, now: c.now });
    notice.show(withPlace(london), US);
    c.tick(1500);
    expect(notice.get(withPlace(london), US)).toBeNull();
  });
});

describe('when nothing is shown', () => {
  it('shows nothing for the default place (no city chosen): it is never shown, DEC-110', () => {
    const notice = createPlaceNotice({ now: clock().now });
    expect(notice.show({ consent: { weather: true } }, US)).toBe(false);
    expect(notice.get({ consent: { weather: true } })).toBeNull();
  });

  it('shows nothing in a simulated world, and drops a label that was waiting', () => {
    const notice = createPlaceNotice({ now: clock().now });
    const simulated = withPlace(london, {
      world: { mode: 'simulated', season: 'summer', weather: 'auto' },
    });
    expect(notice.show(simulated, US)).toBe(false);
    notice.show(withPlace(london), US);
    expect(notice.get(simulated, US)).toBeNull();
    expect(notice.get(withPlace(london), US)).toBeNull();
  });

  it('is gone after clear()', () => {
    const notice = createPlaceNotice({ now: clock().now });
    notice.show(withPlace(london), US);
    notice.clear();
    expect(notice.get(withPlace(london), US)).toBeNull();
  });
});

describe('rowAt and kindWords', () => {
  it('works the temperature out between the hour and the next', () => {
    const rows = [hour(0, 'clear', 10), hour(HOUR, 'rain', 20)];
    expect(rowAt(rows, 0)).toEqual({ kind: 'clear', tempC: 10 });
    expect(rowAt(rows, HOUR / 2)).toEqual({ kind: 'clear', tempC: 15 });
    expect(rowAt(rows, HOUR)).toEqual({ kind: 'rain', tempC: 20 });
  });

  it('gives no temperature for an hour without one, and works none out from it', () => {
    expect(rowAt([hour(0, 'clear', null), hour(HOUR, 'clear', 20)], HOUR / 2)).toEqual({
      kind: 'clear',
      tempC: null,
    });
    expect(rowAt([hour(0, 'clear', 10), hour(HOUR, 'clear', null)], HOUR / 2)).toEqual({
      kind: 'clear',
      tempC: 10,
    });
  });

  it('is null before the table, after its last hour, or for no table', () => {
    const rows = [hour(HOUR, 'clear', 10), hour(2 * HOUR, 'rain', 20)];
    expect(rowAt(rows, 0)).toBeNull();
    expect(rowAt(rows, 3 * HOUR)).toBeNull();
    expect(rowAt(null, 0)).toBeNull();
    expect(rowAt([], 0)).toBeNull();
  });

  it('writes a kind in words', () => {
    expect(kindWords('clear')).toBe('Clear');
    expect(kindWords('partly')).toBe('Partly cloudy');
    expect(kindWords('storm')).toBe('Storm');
    expect(kindWords(undefined)).toBe('');
  });
});

describe('the label the player keeps on (DEC-161)', () => {
  const live = (c) => [hour(c.now(), 'snow', -3)];

  it('is there with no change before, and ticks with the minute of the city', () => {
    const c = clock();
    const notice = createPlaceNotice({ now: c.now });
    const first = notice.get(withPlace(london), { ...US, always: true });
    expect(first).toMatchObject({ text: 'London 11:02 PM', always: true });
    c.tick(60_000);
    expect(notice.get(withPlace(london), { ...US, always: true })?.text).toBe('London 11:03 PM');
    c.tick(NOTICE_MS * 100); // it has no end
    expect(notice.get(withPlace(london), { ...US, always: true })).not.toBeNull();
  });

  it('adds the weather only when the table is live', () => {
    const c = clock();
    const notice = createPlaceNotice({ now: c.now });
    const place = withPlace(london);
    expect(notice.get(place, { ...US, always: true, rows: live(c), live: false })?.text).toBe(
      'London 11:02 PM',
    );
    expect(notice.get(place, { ...US, always: true, rows: live(c), live: true })?.text).toBe(
      'London 11:02 PM · Snow, 27 °F',
    );
  });

  it('shows nothing for the default place or a simulated world', () => {
    const notice = createPlaceNotice({ now: clock().now });
    expect(notice.get({ consent: { weather: true } }, { ...US, always: true })).toBeNull();
    expect(
      notice.get(withPlace(london, { world: { mode: 'simulated', season: 'winter' } }), {
        ...US,
        always: true,
      }),
    ).toBeNull();
  });

  it('is not the minute notice: without `always` nothing shows until a change', () => {
    const notice = createPlaceNotice({ now: clock().now });
    expect(notice.get(withPlace(london), US)).toBeNull();
  });

  it('asks again soon after the next full minute', () => {
    expect(msToNextMinute(T0)).toBe(60_250);
    expect(msToNextMinute(T0 + 59_000)).toBe(1_250);
  });
});
