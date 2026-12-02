import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createWeatherFilter, forecastUrl, roundCoordinate } from '../../app/main/weather/url.js';
import { kindOfCode, knownCode } from '../../app/main/weather/wmo.js';
import { MAX_BYTES, MAX_ROWS, parseForecast } from '../../app/main/weather/parse.js';
import { LOG_MAX, mergeLog, needsSeed } from '../../app/main/weather/log.js';
import { liveWeatherAt } from '../../app/page/world/live.js';
import { KINDS } from '../../app/page/world/weather.js';

// The weather connector's pure half (v0.3, V7a): the request, the WMO table, the checks and the snow log. The answers are
// recorded real answers of the provider (Reykjavik, 24 hours and 96 hours), so no test needs the network.
const read = (name) => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const answer24 = read('open-meteo-reykjavik-24h.json');
const answer96 = read('open-meteo-reykjavik-96h.json');
const asked = { latitude: 64.1, longitude: -21.9 };

/** A small valid answer to break on purpose. */
function sample(hours = 3) {
  const time = Array.from({ length: hours }, (_, i) => 1_796_065_200 + i * 3600);
  const column = (value) => time.map(() => value);
  return {
    latitude: 64.1,
    longitude: -21.9,
    hourly: {
      time,
      temperature_2m: column(1.5),
      weather_code: column(3),
      cloud_cover: column(100),
      precipitation: column(0.2),
      wind_speed_10m: column(4),
      wind_direction_10m: column(180),
    },
  };
}

describe('forecastUrl', () => {
  it('is the request of DEC-91: six hourly values, 24 hours, unix time, metres a second, no current or daily', () => {
    expect(forecastUrl(asked)).toBe(
      'https://api.open-meteo.com/v1/forecast?latitude=64.1&longitude=-21.9' +
        '&hourly=temperature_2m,weather_code,cloud_cover,precipitation,wind_speed_10m,wind_direction_10m' +
        '&forecast_hours=24&timeformat=unixtime&wind_speed_unit=ms',
    );
  });

  it('adds past_hours=72 once, to seed the log, and only then', () => {
    expect(forecastUrl(asked, { seed: true })).toContain(
      '&forecast_hours=24&past_hours=72&timeformat',
    );
    expect(forecastUrl(asked)).not.toContain('past_');
  });

  it('rounds the coordinates to 0.1 degree, so a finer place never leaves the machine', () => {
    const url = forecastUrl({ latitude: 64.09088, longitude: -21.90741 });
    expect(url).toContain('latitude=64.1&longitude=-21.9&');
    expect(roundCoordinate(51.5072)).toBe(51.5);
    expect(forecastUrl({ latitude: 0.04, longitude: -0.04 })).toContain(
      'latitude=0.0&longitude=0.0&',
    );
  });

  it('has only the fixed host and no other text of the place', () => {
    const url = new URL(forecastUrl({ latitude: -33.87, longitude: 151.21 }));
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe('api.open-meteo.com');
    expect([...url.searchParams.keys()]).toEqual([
      'latitude',
      'longitude',
      'hourly',
      'forecast_hours',
      'timeformat',
      'wind_speed_unit',
    ]);
  });

  it('refuses a place that cannot be right, and sends nothing for it', () => {
    for (const place of [
      null,
      {},
      { latitude: NaN, longitude: 0 },
      { latitude: 91, longitude: 0 },
      { latitude: 0, longitude: 181 },
      { latitude: '64.1', longitude: -21.9 },
    ]) {
      expect(() => forecastUrl(place)).toThrow(TypeError);
    }
  });
});

describe('the WMO table', () => {
  it('gives only the kinds of weather@1, for every code the provider documents', () => {
    const codes = [
      0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85,
      86, 95, 96, 99,
    ];
    for (const code of codes) {
      expect(knownCode(code)).toBe(true);
      expect(KINDS).toContain(kindOfCode(code));
    }
  });

  it('maps the main codes as the plan says', () => {
    expect(kindOfCode(0)).toBe('clear');
    expect(kindOfCode(2)).toBe('partly');
    expect(kindOfCode(3)).toBe('cloudy');
    expect(kindOfCode(45)).toBe('fog');
    expect(kindOfCode(53)).toBe('drizzle');
    expect(kindOfCode(63)).toBe('rain');
    expect(kindOfCode(73)).toBe('snow');
    expect(kindOfCode(95)).toBe('storm');
  });

  it('keeps the freezing codes as drizzle and rain: the world makes them snow from the temperature, in one place', () => {
    expect(kindOfCode(56)).toBe('drizzle');
    expect(kindOfCode(57)).toBe('drizzle');
    expect(kindOfCode(66)).toBe('rain');
    expect(kindOfCode(67)).toBe('rain');
  });

  it('tolerates a code it does not know: the kind follows the cloud cover', () => {
    expect(knownCode(42)).toBe(false);
    expect(kindOfCode(42, 5)).toBe('clear');
    expect(kindOfCode(42, 40)).toBe('partly');
    expect(kindOfCode(42, 90)).toBe('cloudy');
    expect(kindOfCode(null)).toBe('cloudy');
    expect(kindOfCode('x', 10)).toBe('clear');
  });
});

describe('parseForecast: a recorded real answer', () => {
  it('reads 24 hours into rows in the units of weather@1, oldest first, one for each hour', () => {
    const result = parseForecast(answer24, asked);
    expect(result.ok).toBe(true);
    expect(result.rows).toHaveLength(24);
    for (const [i, row] of result.rows.entries()) {
      expect(Object.keys(row)).toEqual([
        'ms',
        'kind',
        'cloud',
        'precipMmH',
        'windMs',
        'windDeg',
        'tempC',
      ]);
      expect(row.ms % 3_600_000).toBe(0);
      if (i > 0) expect(row.ms - result.rows[i - 1].ms).toBe(3_600_000);
      expect(KINDS).toContain(row.kind);
      expect(row.cloud).toBeGreaterThanOrEqual(0);
      expect(row.cloud).toBeLessThanOrEqual(1);
    }
    const raw = JSON.parse(answer24).hourly;
    expect(result.rows[0]).toEqual({
      ms: raw.time[0] * 1000,
      kind: kindOfCode(raw.weather_code[0], raw.cloud_cover[0]),
      cloud: raw.cloud_cover[0] / 100,
      precipMmH: raw.precipitation[0],
      windMs: raw.wind_speed_10m[0],
      windDeg: raw.wind_direction_10m[0],
      tempC: raw.temperature_2m[0],
    });
  });

  it('reads the 96-hour answer of the first request (72 past hours and 24 ahead)', () => {
    const result = parseForecast(answer96, asked);
    expect(result.ok).toBe(true);
    expect(result.rows).toHaveLength(96);
    expect(result.log).toHaveLength(96);
    expect(new Set(result.rows.map((row) => row.kind)).size).toBeGreaterThan(2);
  });

  it('also takes the parsed JSON, and gives the log rows the snow cover is built from', () => {
    const result = parseForecast(JSON.parse(answer24), asked);
    expect(result.ok).toBe(true);
    const raw = JSON.parse(answer24).hourly;
    expect(result.log[3]).toEqual({
      ms: raw.time[3] * 1000,
      tempC: raw.temperature_2m[3],
      code: raw.weather_code[3],
      precipMmH: raw.precipitation[3],
    });
  });

  it('is a function of the answer: the same text gives the same rows', () => {
    expect(parseForecast(answer24, asked)).toEqual(parseForecast(answer24, asked));
  });

  it('gives the world a table whose rain at 13:19 is the 14:00 row, the sum of the hour that ends then', () => {
    const { rows } = parseForecast(answer96, asked);
    // Hours 5 and 6 of the answer: 1.0 mm and 3.7 mm. A moment between them is the later row's number, as it is.
    const between = rows[5].ms + 19 * 60_000;
    const live = liveWeatherAt(rows, between, false);
    expect(live.source).toBe('live');
    expect(live.precipMmH).toBe(rows[6].precipMmH);
    expect(live.precipMmH).toBe(3.7);
    // Outside the table the world simulates.
    expect(liveWeatherAt(rows, rows[0].ms - 1, false)).toBeNull();
    expect(liveWeatherAt(rows, rows.at(-1).ms, false)).toBeNull();
  });

  it('gives a table that changes the scene continuously: a new table with the same hours gives the same moment', () => {
    const first = parseForecast(answer96, asked).rows;
    const second = parseForecast(answer24, asked).rows;
    // The two answers were made a moment apart, so the hours they share are within what the provider changed in between: the
    // moment is blended between the same two hours, and no number jumps by more than a fraction of the table's own steps.
    const at = second[10].ms + 20 * 60_000;
    const a = liveWeatherAt(first, at, false);
    const b = liveWeatherAt(second, at, false);
    expect(Math.abs(a.tempC - b.tempC)).toBeLessThan(2);
    expect(a.kind).toBe(b.kind);
  });
});

describe('parseForecast: broken answers are refused whole, with a reason', () => {
  const refused = (value, place = asked) => {
    const result = parseForecast(value, place);
    expect(result.ok).toBe(false);
    expect(result.reason).toEqual(expect.any(String));
    return result.reason;
  };

  it('refuses what is not an answer', () => {
    refused('');
    refused('not json');
    refused('"a string"');
    refused('[1, 2, 3]');
    refused('null');
    refused('42');
    refused(null);
    refused([]);
    refused({});
    refused({ hourly: 'rain' });
    refused({ hourly: [] });
  });

  it('refuses an answer that is too long', () => {
    refused(`{"x":"${'a'.repeat(MAX_BYTES)}"}`);
  });

  it("refuses the provider's own error answer, with a reason", () => {
    refused(
      '{"error":true,"reason":"Cannot initialize WeatherVariable from invalid String value x."}',
    );
  });

  it('refuses a short array, and a column of the wrong kind', () => {
    const short = sample();
    short.hourly.temperature_2m.pop();
    refused(short);
    const wrong = sample();
    wrong.hourly.cloud_cover = 'cloudy';
    refused(wrong);
    const missing = sample();
    delete missing.hourly.wind_speed_10m;
    refused(missing);
  });

  it('refuses a value that is a string, not finite or out of its range', () => {
    for (const [name, value] of [
      ['temperature_2m', '1.5'],
      ['temperature_2m', 61],
      ['temperature_2m', -91],
      ['cloud_cover', 101],
      ['precipitation', -0.1],
      ['precipitation', 501],
      ['wind_speed_10m', 121],
      ['wind_direction_10m', 361],
      ['weather_code', 1000],
      ['weather_code', Infinity],
      ['weather_code', 3.5], // a code is a whole number
    ]) {
      const broken = sample();
      broken.hourly[name][1] = value;
      refused(broken);
    }
  });

  it('refuses hours that are not whole hours, not in order or not one after the other', () => {
    const odd = sample();
    odd.hourly.time[1] += 60;
    refused(odd);
    const gap = sample();
    gap.hourly.time[2] += 3600;
    refused(gap);
    const backwards = sample();
    backwards.hourly.time.reverse();
    refused(backwards);
    const text = sample();
    text.hourly.time[0] = '1796065200';
    refused(text);
    const old = sample();
    old.hourly.time = old.hourly.time.map((t) => t - 1_796_065_200 + 3600);
    refused(old);
  });

  it('refuses no hours and too many', () => {
    refused(sample(0));
    refused(sample(MAX_ROWS + 1));
    expect(parseForecast(sample(MAX_ROWS), asked).ok).toBe(true);
  });

  it("refuses an answer for another place than the one asked for, but takes the provider's own grid point", () => {
    const elsewhere = sample();
    elsewhere.latitude = 51.5;
    refused(elsewhere);
    refused(sample(), { latitude: 64.1, longitude: 10 });
    expect(parseForecast(JSON.parse(answer24), asked).ok).toBe(true);
    // The place asked for is required: a call that forgets it is refused, not waved through.
    expect(parseForecast(sample()).ok).toBe(false);
    expect(parseForecast(sample(), {}).ok).toBe(false);
    expect(parseForecast(sample(), null).ok).toBe(false);
    // Longitudes are compared round the globe.
    const edge = sample();
    edge.longitude = 179.9;
    expect(parseForecast(edge, { latitude: asked.latitude, longitude: -179.9 }).ok).toBe(true);
    expect(parseForecast(edge, { latitude: asked.latitude, longitude: -177.9 }).ok).toBe(false);
    const noPlace = sample();
    delete noPlace.latitude;
    refused(noPlace);
  });
});

describe('parseForecast: a gap is a hole, not a refusal', () => {
  it('turns null values into holes (null) that the world simulates over, and keeps the other fields', () => {
    const gappy = sample();
    gappy.hourly.temperature_2m[1] = null;
    gappy.hourly.weather_code[1] = null;
    const { ok, rows, log } = parseForecast(gappy, asked);
    expect(ok).toBe(true);
    expect(rows[1].tempC).toBeNull();
    expect(rows[1].kind).toBe('cloudy');
    expect(rows[1].windMs).toBe(4);
    expect(log[1].tempC).toBeNull();
    expect(log[1].code).toBeNull();
    // The world does not use a moment next to a hole.
    expect(liveWeatherAt(rows, rows[1].ms + 60_000, false)).toBeNull();
    expect(liveWeatherAt(rows, rows[0].ms + 60_000, false)).toBeNull();
  });
});

describe('the snow log', () => {
  const row = (hour, tempC = 0) => ({ ms: hour * 3_600_000, tempC, code: 0, precipMmH: 0 });
  const hours = (from, to) => Array.from({ length: to - from }, (_, i) => row(from + i));

  it('adds the hours of an answer, sorted, one for each hour, and a later answer replaces the same hour', () => {
    const merged = mergeLog([row(5, 1), row(3, 1)], [row(4, 2), row(5, 9)]);
    expect(merged.map((r) => r.ms / 3_600_000)).toEqual([3, 4, 5]);
    expect(merged.find((r) => r.ms === 5 * 3_600_000).tempC).toBe(9);
  });

  it('keeps at most 192 rows, the newest', () => {
    const merged = mergeLog(hours(0, 150), hours(100, 300));
    expect(merged).toHaveLength(LOG_MAX);
    expect(merged.at(-1).ms).toBe(299 * 3_600_000);
    expect(merged[0].ms).toBe((300 - LOG_MAX) * 3_600_000);
  });

  it('changes neither argument, and starts from no log', () => {
    const log = hours(0, 3);
    const rows = hours(2, 5);
    mergeLog(log, rows);
    expect(log).toHaveLength(3);
    expect(rows).toHaveLength(3);
    expect(mergeLog(null, rows)).toHaveLength(3);
  });

  it('asks for the past 72 hours when there is no log, a short one or an old one, and not otherwise', () => {
    const now = 1000 * 3_600_000;
    expect(needsSeed(null, now)).toBe(true);
    expect(needsSeed([], now)).toBe(true);
    expect(needsSeed(hours(980, 1001), now)).toBe(true); // 21 past hours: short
    expect(needsSeed(hours(940, 1001), now)).toBe(false); // 61 past hours up to now
    expect(needsSeed(hours(940, 960), now)).toBe(true); // the newest past hour is 40 hours old
    expect(needsSeed(hours(900, 997), now)).toBe(true); // the newest past hour is 4 hours old: a hole
    expect(needsSeed(hours(900, 999), now)).toBe(false); // 2 hours: the answer of the hour before is late
    expect(needsSeed(hours(900, 1000).concat(hours(1001, 1025)), now)).toBe(false); // the forecast hours do not count
  });

  it('reads the real 96-hour answer as a log that needs no new seed', () => {
    const { log, rows } = parseForecast(answer96, asked);
    const now = rows[75].ms + 10 * 60_000; // inside the 24 forecast hours, 76 past rows behind
    expect(needsSeed(log, now)).toBe(false);
    expect(needsSeed(log.slice(60), now)).toBe(true);
  });
});

describe('the addresses the weather session may reach', () => {
  const place = { latitude: 64.1, longitude: -21.9 };

  it('are the forecast of the provider, as forecastUrl builds it, and its city search', () => {
    const allowed = createWeatherFilter();
    expect(allowed('https://geocoding-api.open-meteo.com/v1/search?name=oslo')).toBe(true);
    expect(allowed(forecastUrl(place))).toBe(true);
    expect(allowed(forecastUrl(place, { seed: true }))).toBe(true);
  });

  it('refuses every other address, host, scheme, path and address with a login', () => {
    const allowed = createWeatherFilter();
    for (const url of [
      'http://api.open-meteo.com/v1/forecast?latitude=1&longitude=1',
      'https://api.open-meteo.com/v1/archive?latitude=1&longitude=1',
      'https://geocoding-api.open-meteo.com/v1/forecast',
      'https://api.open-meteo.com/v1/search?name=oslo',
      'https://geocoding-api.open-meteo.com/v1/get?id=1',
      'http://geocoding-api.open-meteo.com/v1/search?name=oslo',
      'https://api.open-meteo.com.example.com/v1/forecast',
      'https://user:pass@api.open-meteo.com/v1/forecast',
      'https://example.com/v1/forecast',
      'file:///v1/forecast',
      'not a url',
      '',
    ])
      expect(allowed(url), url).toBe(false);
  });

  it('refuses a stub address that is no address when the filter is made, not at every request', () => {
    expect(() => createWeatherFilter('not an address')).toThrow();
  });

  it('lets a stub server of a development run through, on its path only', () => {
    const allowed = createWeatherFilter('http://127.0.0.1:5000/');
    expect(allowed('http://127.0.0.1:5000/v1/forecast?latitude=1')).toBe(true);
    expect(allowed('http://127.0.0.1:5000/other')).toBe(false);
    expect(allowed('http://127.0.0.1:5001/v1/forecast')).toBe(false);
    expect(allowed(forecastUrl(place))).toBe(true);
  });
});
