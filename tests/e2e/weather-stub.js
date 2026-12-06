import http from 'node:http';

// A stand-in for the weather provider (v0.3, V7c): an HTTP server on the loopback address that answers `/v1/forecast` the way
// Open-Meteo does, for the place in the query, with the hours of the clock now. The app is pointed at it with
// DESKTOP2_WEATHER_URL (development and test runs only). Nothing here touches the network.
const HOUR_S = 3600;

/** The answer for a query: `hours` hours from the current hour (and the hours before it when the request seeds the log). */
export function forecastAnswer(query, { code = 71, temperature = -4 } = {}) {
  const past = Number(query.get('past_hours') ?? 0);
  const future = Number(query.get('forecast_hours') ?? 24);
  const first = Math.floor(Date.now() / 1000 / HOUR_S) * HOUR_S - past * HOUR_S;
  const count = past + future;
  const column = (value) => Array.from({ length: count }, () => value);
  return {
    latitude: Number(query.get('latitude')),
    longitude: Number(query.get('longitude')),
    timezone: 'GMT',
    hourly: {
      time: Array.from({ length: count }, (_, i) => first + i * HOUR_S),
      temperature_2m: column(temperature),
      weather_code: column(code),
      cloud_cover: column(90),
      precipitation: column(1.2),
      wind_speed_10m: column(3),
      wind_direction_10m: column(200),
    },
  };
}

/** The city search's answer: two towns of the typed name and an airport. */
export function searchAnswer(name) {
  const place = (over) => ({
    name,
    latitude: 59.91273,
    longitude: 10.74609,
    feature_code: 'PPLC',
    admin1: 'Eastland',
    country: 'Testland',
    population: 500000,
    timezone: 'Europe/Oslo',
    ...over,
  });
  return {
    results: [
      place({}),
      place({
        admin1: 'Westland',
        latitude: -33.86,
        longitude: 151.2,
        population: 900,
        timezone: 'Australia/Sydney',
      }),
      place({ name: `${name} Airport`, feature_code: 'AIRP' }),
    ],
  };
}

/**
 * The two IP services' answers (DEC-110), as they send them: FreeIPAPI's list of time zones and numbers, GeoJS's text
 * coordinates. Two different towns, so a test can tell which service gave the guess.
 */
export function guessAnswer(service) {
  if (service === 'freeipapi') {
    return {
      ipAddress: '203.0.113.9',
      latitude: 60.39,
      longitude: 5.32,
      countryName: 'Testland',
      timeZones: ['Europe/Oslo'],
      cityName: 'Bergen',
      regionName: 'Westcoast',
    };
  }
  return {
    ip: '203.0.113.9',
    latitude: '63.43',
    longitude: '10.39',
    country: 'Testland',
    timezone: 'Europe/Oslo',
    city: 'Trondheim',
    region: 'Midland',
  };
}

/**
 * @returns {Promise<{url: string, requests: URL[], guess: {freeipapi: string, geojs: string}, answer: {status: number, code: number, temperature: number}, close: () => Promise<void>}>}
 */
export async function startWeatherStub() {
  // `guess`: what each IP service does ('ok', 'fail' for a 503, 'empty' for an answer with no town).
  const stub = {
    requests: [],
    cookies: [],
    answer: { status: 200, code: 71, temperature: -4 },
    guess: { freeipapi: 'ok', geojs: 'ok' },
  };
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    stub.requests.push(url);
    stub.cookies.push(request.headers.cookie ?? null);
    if (url.pathname === '/v1/search') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(searchAnswer(url.searchParams.get('name'))));
      return;
    }
    const service = { '/api/v1/json': 'freeipapi', '/v1/ip/geo.json': 'geojs' }[url.pathname];
    if (service) {
      const mode = stub.guess[service];
      if (mode === 'fail') {
        response.writeHead(503);
        response.end();
        return;
      }
      const body = guessAnswer(service);
      if (mode === 'empty') delete body[service === 'freeipapi' ? 'cityName' : 'city'];
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
      return;
    }
    if (url.pathname !== '/v1/forecast' || stub.answer.status !== 200) {
      response.writeHead(url.pathname === '/v1/forecast' ? stub.answer.status : 404);
      response.end();
      return;
    }
    // A provider that sets a cookie: the app must neither keep it nor send it back (docs/platform/02 section 2).
    response.writeHead(200, {
      'content-type': 'application/json',
      'set-cookie': 'sid=abc; Path=/',
    });
    response.end(JSON.stringify(forecastAnswer(url.searchParams, stub.answer)));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return Object.assign(stub, {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  });
}
