import { describe, expect, it, vi } from 'vitest';
import { createIpGuess, parseFreeIpApi, parseGeoJs } from '../../app/main/weather/ip-guess.js';
import {
  createWeatherFilter,
  FREEIPAPI_HOST,
  FREEIPAPI_PATH,
  GEOJS_HOST,
  GEOJS_PATH,
} from '../../app/main/weather/url.js';

// The guess of the city from the IP address (v0.3, step 5; DEC-110). The fetch is a fake: no test reaches a service.
const freeIpApi = (over = {}) =>
  JSON.stringify({
    ipVersion: 4,
    ipAddress: '203.0.113.9',
    latitude: 59.9139,
    longitude: 10.7522,
    countryName: 'Norway',
    countryCode: 'NO',
    timeZones: ['Europe/Oslo'],
    cityName: 'Oslo',
    regionName: 'Oslo',
    asn: '64500',
    isProxy: false,
    ...over,
  });
const geoJs = (over = {}) =>
  JSON.stringify({
    ip: '203.0.113.9',
    latitude: '59.9139',
    longitude: '10.7522',
    country: 'Norway',
    country_code: 'NO',
    city: 'Oslo',
    region: 'Oslo',
    timezone: 'Europe/Oslo',
    accuracy: 100,
    ...over,
  });

describe('the answer of FreeIPAPI', () => {
  it('gives the town, rounded to 0.1 degree, with its own time zone, and drops the address and the rest', () => {
    const place = parseFreeIpApi(freeIpApi());
    expect(place).toEqual({
      name: 'Oslo, Norway',
      latitude: 59.9,
      longitude: 10.8,
      zone: 'Europe/Oslo',
    });
    expect(JSON.stringify(place)).not.toContain('203.0.113.9');
  });

  it('writes the region when it differs from the town, and a time zone only when Intl knows it', () => {
    const place = parseFreeIpApi(
      freeIpApi({
        cityName: 'Atlanta',
        regionName: 'Georgia',
        countryName: 'United States',
        timeZones: ['Mars/Base'],
      }),
    );
    expect(place.name).toBe('Atlanta, Georgia, United States');
    expect(place).not.toHaveProperty('zone');
  });

  it('takes no time zone from a list of several: the documented example of Sydney lists twelve zones of the country', () => {
    const country = [
      'Antarctica/Macquarie',
      'Australia/Adelaide',
      'Australia/Brisbane',
      'Australia/Broken_Hill',
      'Australia/Darwin',
      'Australia/Eucla',
      'Australia/Hobart',
      'Australia/Lindeman',
      'Australia/Lord_Howe',
      'Australia/Melbourne',
      'Australia/Perth',
      'Australia/Sydney',
    ];
    const place = parseFreeIpApi(
      freeIpApi({
        cityName: 'Sydney',
        regionName: 'New South Wales',
        countryName: 'Australia',
        latitude: -33.87,
        longitude: 151.21,
        timeZones: country,
      }),
    );
    expect(place).toEqual({
      name: 'Sydney, New South Wales, Australia',
      latitude: -33.9,
      longitude: 151.2,
    });
    // An empty list and a list that is not a list give no zone either.
    expect(parseFreeIpApi(freeIpApi({ timeZones: [] }))).not.toHaveProperty('zone');
    expect(parseFreeIpApi(freeIpApi({ timeZones: 'Europe/Oslo' }))).not.toHaveProperty('zone');
  });

  it('gives nothing for an answer without a town or a usable place', () => {
    expect(parseFreeIpApi(freeIpApi({ cityName: '' }))).toBeNull();
    expect(parseFreeIpApi(freeIpApi({ cityName: undefined }))).toBeNull();
    expect(parseFreeIpApi(freeIpApi({ latitude: 91 }))).toBeNull();
    expect(parseFreeIpApi(freeIpApi({ longitude: 'east' }))).toBeNull();
    expect(parseFreeIpApi(freeIpApi({ latitude: 0, longitude: 0 }))).toBeNull();
    expect(parseFreeIpApi('null')).toBeNull();
    expect(() => parseFreeIpApi('<html>')).toThrow(SyntaxError);
  });
});

describe('the answer of GeoJS', () => {
  it('reads the coordinates written as text', () => {
    expect(parseGeoJs(geoJs())).toEqual({
      name: 'Oslo, Norway',
      latitude: 59.9,
      longitude: 10.8,
      zone: 'Europe/Oslo',
    });
  });

  it('gives nothing for a missing town, an empty or non-numeric coordinate, or a place of 0,0', () => {
    expect(parseGeoJs(geoJs({ city: undefined }))).toBeNull();
    expect(parseGeoJs(geoJs({ latitude: '' }))).toBeNull();
    expect(parseGeoJs(geoJs({ longitude: 'x' }))).toBeNull();
    expect(parseGeoJs(geoJs({ latitude: '0', longitude: '0' }))).toBeNull();
  });
});

describe('asking for the guess', () => {
  const respond = (body, status = 200) => new Response(body, { status });
  const make = ({ answers, allowed = () => true } = {}) => {
    const fetch = vi.fn(async (url) => {
      const next = answers.shift();
      if (next instanceof Error) throw next;
      return next(url);
    });
    const log = vi.fn();
    return { fetch, log, guess: createIpGuess({ fetch, allowed, log }) };
  };

  it('asks FreeIPAPI at its one address, and the backup only when it did not give a town', async () => {
    const one = make({ answers: [() => respond(freeIpApi())] });
    expect((await one.guess.guess()).name).toBe('Oslo, Norway');
    expect(one.fetch).toHaveBeenCalledTimes(1);
    expect(one.fetch.mock.calls[0][0]).toBe(`https://${FREEIPAPI_HOST}${FREEIPAPI_PATH}`);

    const failing = [
      [() => respond('', 503)],
      [new TypeError('offline')],
      [() => respond('<html>')],
      [() => respond(freeIpApi({ cityName: '' }))],
    ];
    for (const first of failing) {
      const two = make({ answers: [...first, () => respond(geoJs())] });
      expect((await two.guess.guess()).name).toBe('Oslo, Norway');
      expect(two.fetch).toHaveBeenCalledTimes(2);
      expect(two.fetch.mock.calls[1][0]).toBe(`https://${GEOJS_HOST}${GEOJS_PATH}`);
    }
  });

  it('gives null when both fail, and logs the kind of the failure and never an answer', async () => {
    const made = make({ answers: [() => respond('secret-1', 500), () => respond('secret-2')] });
    expect(await made.guess.guess()).toBeNull();
    const written = made.log.mock.calls.flat().join('\n');
    expect(written).toContain('freeipapi failed');
    expect(written).toContain('geojs failed (not JSON)');
    expect(written).not.toMatch(/secret|203\.0\.113|Oslo/);
    // A failure is not kept: the next window asks again.
    expect(made.guess.current()).toBeNull();
  });

  it('keeps a good guess for the run, shares a request that is on its way, and forgets on request', async () => {
    let release;
    const made = make({
      answers: [() => new Promise((resolve) => (release = () => resolve(respond(freeIpApi()))))],
    });
    const first = made.guess.guess();
    const second = made.guess.guess();
    release();
    expect(await first).toEqual(await second);
    expect(made.fetch).toHaveBeenCalledTimes(1);
    expect(await made.guess.guess()).toBe(made.guess.current());
    expect(made.fetch).toHaveBeenCalledTimes(1);
    made.guess.forget();
    expect(made.guess.current()).toBeNull();
  });

  it('sends nothing, and keeps nothing, when it is not allowed', async () => {
    const off = make({ answers: [], allowed: () => false });
    expect(await off.guess.guess()).toBeNull();
    expect(off.fetch).not.toHaveBeenCalled();
    // Allowed when asked, not allowed when the answer comes (a simulated world was chosen meanwhile).
    let on = true;
    const late = make({ answers: [() => respond(freeIpApi())], allowed: () => on });
    const pending = late.guess.guess();
    on = false;
    expect(await pending).toBeNull();
    expect(late.guess.current()).toBeNull();
  });
});

describe('the weather session lets the two services through, and nothing else of theirs', () => {
  const allowed = createWeatherFilter();
  it('allows the two addresses over https', () => {
    expect(allowed(`https://${FREEIPAPI_HOST}${FREEIPAPI_PATH}`)).toBe(true);
    expect(allowed(`https://${GEOJS_HOST}${GEOJS_PATH}`)).toBe(true);
  });
  it('refuses another path, a plain http address, a swapped host and a logged-in address', () => {
    expect(allowed(`https://${FREEIPAPI_HOST}/api/v1/json/8.8.8.8`)).toBe(false);
    expect(allowed(`http://${FREEIPAPI_HOST}${FREEIPAPI_PATH}`)).toBe(false);
    expect(allowed(`https://${GEOJS_HOST}${FREEIPAPI_PATH}`)).toBe(false);
    expect(allowed(`https://user:pw@${GEOJS_HOST}${GEOJS_PATH}`)).toBe(false);
  });
  it('lets a stub server answer the same paths in a development run', () => {
    const stub = createWeatherFilter('http://127.0.0.1:5000');
    expect(stub(`http://127.0.0.1:5000${FREEIPAPI_PATH}`)).toBe(true);
    expect(stub(`http://127.0.0.1:5000${GEOJS_PATH}`)).toBe(true);
  });
});
