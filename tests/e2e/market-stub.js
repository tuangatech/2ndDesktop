import http from 'node:http';
import { inNewYork, newYorkMs } from '../../app/main/market/session.js';

// A stand-in for Alpaca (DEC-249): the calendar, the bars and the last trades for whatever symbols are asked, with made-up
// prices, every weekday a full session. The app is pointed at it with DESKTOP2_MARKET_URL (development and test runs only),
// and the unit tests call `marketAnswer` directly. A symbol that starts with ZZ is unknown: it is left out of every answer.
const DAY_MS = 86_400_000;
const STEP_MS = 5 * 60_000;

const weekdays = (from, to, weekends = false) => {
  const dates = [];
  for (
    let ms = Date.parse(`${from}T12:00:00Z`);
    ms <= Date.parse(`${to}T12:00:00Z`);
    ms += DAY_MS
  ) {
    const day = new Date(ms).getUTCDay();
    if (weekends || (day !== 0 && day !== 6)) dates.push(new Date(ms).toISOString().slice(0, 10));
  }
  return dates;
};

/** A price that depends on the symbol only, so a test knows it. */
export const basePrice = (symbol) =>
  50 + ([...symbol].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 400);

/**
 * The answer to one request, as `{status, body}`.
 * @param {URL} url  only its path and its query are read
 * @param {number} [now]
 * @param {{open: string, close: string}|null} [live]  a session with these hours on every day, weekends too, and prices
 *   that move: for a reading of live updates at any hour (scripts/measure-switch.mjs)
 */
export function marketAnswer(url, now = Date.now(), live = null) {
  const open = live?.open ?? '09:30';
  const close = live?.close ?? '16:00';
  const steps = (newYorkMs('2026-01-02', close) - newYorkMs('2026-01-02', open)) / STEP_MS;
  const move = (symbol, x) => (live ? Math.sin(x + basePrice(symbol)) : 0);
  const query = url.searchParams;
  const symbols = (query.get('symbols') ?? '').split(',').filter((s) => s && !s.startsWith('ZZ'));
  if (url.pathname === '/v2/calendar') {
    const days = weekdays(query.get('start'), query.get('end'), live !== null);
    return { status: 200, body: days.map((date) => ({ date, open, close })) };
  }
  if (url.pathname === '/v2/stocks/snapshots') {
    const t = new Date(now - 1000).toISOString();
    return {
      status: 200,
      body: Object.fromEntries(
        symbols.map((s) => [
          s,
          { latestTrade: { p: basePrice(s) + 2 + move(s, now / 45_000), t } },
        ]),
      ),
    };
  }
  if (url.pathname === '/v2/stocks/bars') {
    const start = Date.parse(query.get('start'));
    const end = Date.parse(query.get('end'));
    // New York's dates, as the sessions are: late in its day, UTC is already on the next one.
    const dates = weekdays(inNewYork(start).date, inNewYork(end).date, live !== null);
    const times =
      query.get('timeframe') === '1Day'
        ? dates.map((date) => Date.parse(`${date}T05:00:00Z`))
        : dates.flatMap((date) =>
            Array.from({ length: steps }, (_, i) => newYorkMs(date, open) + i * STEP_MS),
          );
    const inside = times.filter((ms) => ms >= start && ms <= end);
    const bars = Object.fromEntries(
      symbols.map((s) => [
        s,
        inside.map((ms) => ({
          t: new Date(ms).toISOString(),
          // A day's close by its date, a step's close by its feed: enough to tell them apart.
          c:
            basePrice(s) +
            (query.get('timeframe') === '1Day'
              ? new Date(ms).getUTCDate() / 100
              : (query.get('feed') === 'iex' ? 1.5 : 1) + move(s, ms / 2_700_000)),
        })),
      ]),
    );
    return { status: 200, body: { bars, next_page_token: null } };
  }
  return { status: 404, body: { message: 'not found' } };
}

/**
 * Starts the stub: `{url, requests, refuse, close}`; each request is noted with its path, query and the key it carried.
 * While `refuse` is true every request is answered 401, as for a key Alpaca does not take. `live`: see `marketAnswer`.
 */
export async function startMarketStub({ live = null } = {}) {
  const requests = [];
  const stub = { requests, refuse: false };
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    requests.push({
      path: url.pathname,
      symbols: url.searchParams.get('symbols'),
      key: request.headers['apca-api-key-id'],
    });
    const { status, body } = stub.refuse
      ? { status: 401, body: { message: 'forbidden' } }
      : marketAnswer(url, Date.now(), live);
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return Object.assign(stub, {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  });
}
