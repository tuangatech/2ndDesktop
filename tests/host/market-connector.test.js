// The market connector with a fake provider (the answers of tests/e2e/market-stub.js), fake timers and a fake clock.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COVER_LIMIT_MS,
  createMarketConnector,
  RELOAD_WAIT_MS,
} from '../../app/main/market/connector.js';
import { newYorkMs } from '../../app/main/market/session.js';
import { basePrice, marketAnswer } from '../e2e/market-stub.js';

const MINUTE = 60_000;
const WEDNESDAY = '2026-12-30';

let connector;
let asked;
let context;
let answer;
let logged;
let tables;
let online;

function start(time, date = WEDNESDAY) {
  vi.setSystemTime(newYorkMs(date, time));
  connector = createMarketConnector({
    fetch: async (url, init) => {
      const parsed = new URL(url);
      asked.push({ path: parsed.pathname.split('/').at(-1), query: parsed.searchParams, init });
      new Headers(init.headers); // a real fetch refuses a header it cannot send, in words that quote it
      const { status, body, headers } = answer(parsed);
      return new Response(JSON.stringify(body), { status, headers });
    },
    isOnline: () => online,
    getContext: () => context,
    onChange: (table) => tables.push(table),
    log: (line) => logged.push(line),
  });
  connector.start();
  return vi.advanceTimersByTimeAsync(0);
}

const wait = (ms) => vi.advanceTimersByTimeAsync(ms);
const paths = () => asked.splice(0).map((request) => request.path);
// 'newest': the bars of the one exchange, for the steps the whole market's do not reach yet.
const kinds = () =>
  asked.splice(0).map((r) => {
    if (r.path !== 'bars') return r.path;
    return r.query.get('feed') === 'iex' ? 'newest' : r.query.get('timeframe');
  });

beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
  logged = [];
  tables = [];
  online = true;
  context = { pace: 'normal', key: { id: 'id', secret: 'hidden' }, symbols: ['MSFT', 'VOO'] };
  answer = (url) => marketAnswer(url, Date.now());
});

afterEach(() => {
  connector.stop();
  vi.useRealTimers();
});

describe('a session', () => {
  it('asks for everything at the start, then for the prices every 30 seconds', async () => {
    await start('11:00');
    expect(asked[0].init.headers).toEqual({
      'APCA-API-KEY-ID': 'id',
      'APCA-API-SECRET-KEY': 'hidden',
    });
    expect(asked.every((r) => !r.query.toString().includes('hidden'))).toBe(true);
    expect(kinds()).toEqual(['calendar', '1Day', '5Min', 'newest', 'snapshots']);
    expect(connector.quotes()).toMatchObject({ open: true, time: '11:00', steps: 78 });
    expect(connector.quotes().symbols.MSFT.today).toHaveLength(19);

    await wait(30_000);
    expect(paths()).toEqual(['snapshots']);
    await wait(30_000);
    expect(paths()).toEqual(['snapshots']);
    expect(tables.length).toBe(3);
  });

  it('asks for the bars again after 15 minutes', async () => {
    await start('11:00');
    kinds();
    await wait(15 * MINUTE);
    expect(kinds().filter((kind) => kind !== 'snapshots')).toEqual(['5Min', 'newest']);
  });

  it('asks the full market for nothing younger than 15 minutes', async () => {
    await start('11:00');
    const bars = asked.find((r) => r.query.get('timeframe') === '5Min');
    expect(Date.parse(bars.query.get('end'))).toBeLessThanOrEqual(Date.now() - 15 * MINUTE);
  });

  it('has a first step at the open, before the full market has a bar', async () => {
    await start('09:31');
    expect(kinds()).toEqual(['calendar', '1Day', 'newest', 'snapshots']);
    expect(connector.quotes().symbols.MSFT.today).toHaveLength(1);
  });

  it('asks every 3 minutes while the desktop is covered', async () => {
    context.pace = 'slow';
    await start('11:00');
    paths();
    await wait(2 * MINUTE);
    expect(paths()).toEqual([]);
    await wait(MINUTE);
    expect(paths()).toEqual(['snapshots']);
  });

  it('after the close asks once more for the whole day, then nothing until the next open', async () => {
    await start('15:59');
    paths();
    await wait(40 * MINUTE);
    const after = kinds();
    expect(after.filter((kind) => kind === '1Day')).toHaveLength(1);
    expect(after.at(-1)).toBe('5Min'); // the whole session, so nothing newest is left to ask
    expect(connector.quotes()).toMatchObject({ open: false, time: '16:00' });

    await wait(6 * 60 * MINUTE); // still Wednesday evening
    expect(paths()).toEqual([]);
    await wait(newYorkMs('2026-12-31', '09:31') - Date.now());
    expect(kinds()).toContain('snapshots');
    expect(connector.quotes()).toMatchObject({ open: true, day: 'Dec 31' });
  });

  it('shows the last close on a weekend', async () => {
    await start('12:00', '2027-01-02');
    expect(kinds()).toEqual(['calendar', '1Day', '5Min']);
    expect(connector.quotes()).toMatchObject({ open: false, day: 'Jan 1' });
    await wait(6 * 60 * MINUTE);
    expect(paths()).toEqual([]);
  });
});

describe('after a start in the middle of a session', () => {
  // The stub's closes: the previous one is the price of the date, a step is +1 from the whole market and +1.5 from the one
  // exchange, and the last trade is +2.
  const steps = () => {
    const price = basePrice('MSFT');
    return connector.quotes().symbols.MSFT.today.map((value) => value - price);
  };

  it('draws the last 16 minutes from the newest bars, not flat and then jumped', async () => {
    await start('11:02');
    // Steps 0 to 14 (to 10:45) are whole in the full market; 10:45 is still being made at 10:46, so it is not taken.
    expect(steps()).toEqual([...Array(15).fill(1), 1.5, 1.5, 1.5, 2]); // the step now running has the last trade
    const newest = asked.find((r) => r.query.get('feed') === 'iex').query;
    expect(newest.get('start')).toBe(new Date(newYorkMs(WEDNESDAY, '10:45')).toISOString());
    expect(newest.get('end')).toBe(new Date(newYorkMs(WEDNESDAY, '11:02')).toISOString());
  });

  it('lets a price seen at the time win over a bar that was still being made', async () => {
    await start('10:56');
    await wait(15 * MINUTE);
    // At 11:11 the bars are asked up to 10:55, and the stub gives one that starts then. It is not whole, so what was seen
    // at 10:56 stays: the last trade.
    expect(steps()[17]).toBe(2);
  });

  it('still has its prices when the newest bars are not given', async () => {
    answer = (url) =>
      url.searchParams.get('feed') === 'iex' && url.pathname.endsWith('/bars')
        ? { status: 403, body: { message: 'no' } }
        : marketAnswer(url, Date.now());
    await start('11:02');
    expect(connector.quotes().symbols.MSFT.price).toBe(basePrice('MSFT') + 2);
    expect(connector.health()).toMatchObject({ updated: { time: '11:02' } });
    expect(logged).toEqual(['market: the newest bars were not given']);
  });
});

describe('a change of the symbols or the key', () => {
  // The symbols each request of the kind was for.
  const symbolsOf = (kind) =>
    asked
      .filter((r) => r.path === kind)
      .map((r) => r.query.get('symbols'))
      .sort();

  it('keeps the last table until the new one when only the symbols changed', async () => {
    await start('11:00');
    tables.length = 0;
    context.symbols = ['MSFT', 'SMH'];
    connector.reload({ keepTable: true });
    expect(Object.keys(connector.quotes().symbols)).toEqual(['MSFT', 'VOO']);
    expect(connector.unknown()).toEqual([]);
    await wait(RELOAD_WAIT_MS);
    expect(tables).toHaveLength(1); // no empty one in between
    expect(Object.keys(connector.quotes().symbols)).toEqual(['MSFT', 'SMH']);
  });

  it('waits for the next change, and asks once for all of them', async () => {
    await start('11:00');
    asked.length = 0;
    context.symbols = ['MSFT', 'VOO', 'SMH'];
    connector.reload({ keepTable: true });
    await wait(RELOAD_WAIT_MS - 1000);
    context.symbols = ['MSFT', 'VOO', 'SMH', 'AAPL'];
    connector.reload({ keepTable: true });
    await wait(RELOAD_WAIT_MS - 1);
    expect(asked).toEqual([]);
    await wait(1);
    expect(symbolsOf('snapshots')).toEqual(['MSFT,VOO,SMH,AAPL']);
    expect(Object.keys(connector.quotes().symbols)).toHaveLength(4);
  });

  it('asks for the market days and the symbols it has already only as it did before', async () => {
    await start('11:00');
    asked.length = 0;
    context.symbols = ['MSFT', 'VOO', 'SMH'];
    connector.reload({ keepTable: true });
    await wait(RELOAD_WAIT_MS);
    // No calendar; the bars of the new symbol alone; the prices of all.
    expect(asked.map((r) => r.path)).not.toContain('calendar');
    expect(symbolsOf('bars')).toEqual(['SMH', 'SMH', 'SMH']);
    expect(symbolsOf('snapshots')).toEqual(['MSFT,VOO,SMH']);
    const table = connector.quotes().symbols;
    expect(table.SMH.daily).toHaveLength(table.MSFT.daily.length);
    expect(table.SMH.today).toHaveLength(table.MSFT.today.length);
  });

  it('asks for the prices only when a symbol is taken away', async () => {
    await start('11:00');
    asked.length = 0;
    context.symbols = ['MSFT'];
    connector.reload({ keepTable: true });
    await wait(RELOAD_WAIT_MS);
    expect(kinds()).toEqual(['snapshots']);
    expect(Object.keys(connector.quotes().symbols)).toEqual(['MSFT']);
  });

  it('asks again for everything but the market days with another key', async () => {
    await start('11:00');
    asked.length = 0;
    connector.reload();
    await wait(0);
    expect(kinds()).toEqual(['1Day', '5Min', 'newest', 'snapshots']);
  });

  it('drops the table with another key', async () => {
    await start('11:00');
    tables.length = 0;
    connector.reload();
    expect(tables).toEqual([null]);
    expect(connector.quotes()).toBeNull();
  });

  it('drops the kept table when there is nothing left to ask for', async () => {
    await start('11:00');
    context.symbols = [];
    connector.reload({ keepTable: true });
    await wait(RELOAD_WAIT_MS);
    expect(connector.quotes()).toBeNull();
    expect(tables.at(-1)).toBeNull();
  });
});

describe('a desktop that stays covered', () => {
  it('stops asking after half an hour, and asks at once when it is uncovered', async () => {
    context.pace = 'slow';
    await start('11:00');
    await wait(COVER_LIMIT_MS - 2 * MINUTE);
    asked.length = 0;
    await wait(5 * MINUTE);
    expect(asked).toEqual([]);
    await wait(60 * MINUTE);
    expect(asked).toEqual([]);
    context.pace = 'normal';
    connector.poke();
    await wait(0);
    // The bars are old by now too.
    expect(kinds()).toEqual(['5Min', 'newest', 'snapshots']);
  });

  it('asks for a new symbol or a new key, and counts the half hour again', async () => {
    context.pace = 'slow';
    await start('11:00');
    await wait(COVER_LIMIT_MS + 5 * MINUTE);
    asked.length = 0;
    context.symbols = ['MSFT', 'VOO', 'SMH'];
    connector.reload({ keepTable: true });
    await wait(RELOAD_WAIT_MS);
    expect(Object.keys(connector.quotes().symbols)).toContain('SMH');
    await wait(COVER_LIMIT_MS + 5 * MINUTE);
    asked.length = 0;
    connector.reload();
    await wait(0);
    expect(kinds()).toContain('snapshots');
  });

  it('counts the half hour from the cover, not from the start', async () => {
    await start('11:00');
    await wait(40 * MINUTE);
    context.pace = 'slow';
    connector.poke();
    await wait(29 * MINUTE);
    expect(asked.length).toBeGreaterThan(0);
    await wait(2 * MINUTE);
    asked.length = 0;
    await wait(30 * MINUTE);
    expect(asked).toEqual([]);
  });
});

describe('how the key is doing', () => {
  it('is connected while prices arrive, and says nothing before them', async () => {
    context.pace = 'stop';
    await start('11:00');
    expect(connector.health()).toEqual({});
    context.pace = 'normal';
    connector.poke();
    await wait(0);
    expect(connector.health()).toEqual({ updated: { open: true, time: '11:00', day: 'Dec 30' } });
  });

  it('says nothing while the rounds fail, or with a table grown old', async () => {
    await start('11:00');
    context.pace = 'stop';
    await wait(11 * MINUTE);
    expect(connector.health()).toEqual({});
    context.pace = 'normal';
    answer = () => ({ status: 500, body: {} });
    connector.poke();
    await wait(0);
    expect(connector.health()).toEqual({});
  });

  it.each([
    ['the rounds fail', () => (answer = () => ({ status: 500, body: {} }))],
    ['the network is gone', () => (online = false)],
  ])('tells once that the prices stopped when %s, and again when they are back', async (_, cut) => {
    await start('11:00');
    tables.length = 0;
    cut();
    await wait(5 * MINUTE);
    expect(connector.health()).toEqual({});
    expect(tables).toEqual([connector.quotes()]); // the same table, so that Settings looks again
    online = true;
    answer = (url) => marketAnswer(url, Date.now());
    await wait(10 * MINUTE);
    expect(connector.health()).toMatchObject({ updated: { open: true } });
    expect(tables.length).toBeGreaterThan(1);
  });

  it('does not take a 403 about the plan for a refused key', async () => {
    const body = { message: 'subscription does not permit querying recent SIP data' };
    answer = () => ({ status: 403, body });
    await start('11:00');
    expect(connector.health()).toEqual({});
    expect(logged).toEqual([
      'market: the provider answered with status 403 (error 1, next try in 30 s)',
    ]);
  });

  it('tells a refusal once, and keeps it until a round succeeds or the key changes', async () => {
    await start('11:00');
    tables.length = 0;
    answer = () => ({ status: 401, body: { message: 'forbidden' } });
    await wait(30_000);
    expect(connector.health()).toEqual({ refused: true });
    expect(tables).toHaveLength(1); // the same table, so that Settings looks again
    expect(tables[0]).toBe(connector.quotes());
    connector.reload({ keepTable: true });
    await wait(0);
    expect(connector.health()).toEqual({ refused: true });
    expect(tables).toHaveLength(1);

    answer = (url) => marketAnswer(url, Date.now());
    connector.reload();
    await wait(0);
    expect(connector.health()).toMatchObject({ updated: { time: '11:00' } });
  });
});

describe('when nothing may be asked', () => {
  it.each([
    ['without a key', { key: null }],
    ['while stopped', { pace: 'stop' }],
  ])('asks nothing %s', async (_, over) => {
    Object.assign(context, over);
    await start('11:00');
    await wait(5 * MINUTE);
    expect(asked).toEqual([]);
    expect(connector.quotes()).toBeNull();
  });

  it('stops in the middle of a session and goes on when allowed again', async () => {
    await start('11:00');
    paths();
    context.pace = 'stop';
    await wait(5 * MINUTE);
    expect(paths()).toEqual([]);
    context.pace = 'normal';
    connector.poke();
    await wait(0);
    expect(paths()).toEqual(['snapshots']);
  });

  it('asks nothing without a symbol', async () => {
    context.symbols = [];
    await start('11:00');
    expect(paths()).toEqual(['calendar']);
  });
});

describe('errors', () => {
  const failing =
    (status, body = { message: 'no' }, headers) =>
    () => ({ status, body, headers });

  it('waits longer each time and logs no symbol or key', async () => {
    answer = failing(500);
    await start('11:00');
    await wait(29_000);
    expect(asked).toHaveLength(1);
    await wait(1000);
    expect(asked).toHaveLength(2);
    await wait(59_000);
    expect(asked).toHaveLength(2);
    await wait(1000);
    expect(asked).toHaveLength(3);
    expect(logged.join()).not.toMatch(/MSFT|hidden|alpaca/i);
  });

  it('waits an hour for a refused key, and starts over with a new one', async () => {
    answer = failing(403);
    await start('11:00');
    await wait(30 * MINUTE);
    expect(asked).toHaveLength(1);
    answer = (url) => marketAnswer(url, Date.now());
    connector.reload();
    await wait(0);
    expect(connector.quotes().symbols.MSFT).toBeDefined();
  });

  it('keeps the last table through an error', async () => {
    await start('11:00');
    answer = failing(429, {}, { 'retry-after': '120' });
    await wait(30_000);
    asked.length = 0;
    await wait(119_000);
    expect(asked).toEqual([]);
    expect(connector.quotes().symbols.MSFT).toBeDefined();
  });

  it('keeps the key out of the log when a request cannot be made', async () => {
    context.key = { id: 'id', secret: 'hid\nden' };
    await start('11:00');
    expect(logged).toEqual(['market: the request failed (error 1, next try in 30 s)']);
  });

  it('logs the network code of a failed request, and nothing else of it', async () => {
    answer = () => {
      throw new Error('net::ERR_NAME_NOT_RESOLVED at https://data.alpaca.markets/?symbols=MSFT');
    };
    await start('11:00');
    expect(logged).toEqual(['market: net::ERR_NAME_NOT_RESOLVED (error 1, next try in 30 s)']);
  });

  it.each([
    ['in a session', 200],
    ['while an error waits', 500],
  ])('goes on when the clock is set back, %s', async (_, status) => {
    if (status !== 200) answer = failing(status);
    await start('11:00');
    asked.length = 0;
    vi.setSystemTime(Date.now() - 60 * MINUTE);
    await wait(30_000);
    expect(asked.length).toBeGreaterThan(0);
  });

  it('leaves out a symbol the provider refuses', async () => {
    context.symbols = ['MSFT', 'QQQQ'];
    answer = (url) =>
      url.searchParams.get('symbols')?.includes('QQQQ')
        ? { status: 400, body: { message: 'invalid symbol: QQQQ' } }
        : marketAnswer(url, Date.now());
    await start('11:00');
    await wait(0);
    expect(Object.keys(connector.quotes().symbols)).toEqual(['MSFT']);
    expect(connector.unknown()).toEqual(['QQQQ']);
    expect(logged).toHaveLength(1);
  });

  it('names a symbol the provider leaves out of its answers', async () => {
    context.symbols = ['MSFT', 'ZZZZ'];
    await start('11:00');
    expect(connector.unknown()).toEqual(['ZZZZ']);
  });
});

// The stub's `live` session is for reading the board's memory at any hour (scripts/measure-switch.mjs).
it('the stub has the bars of a live session late in the New York day, when UTC is on the next one', () => {
  const url = new URL(
    'http://stub/v2/stocks/bars?symbols=MSFT&timeframe=5Min&start=2027-01-01T00:30:00Z&end=2027-01-01T00:46:00Z',
  );
  const { body } = marketAnswer(url, Date.parse('2027-01-01T00:46:00Z'), {
    open: '17:25',
    close: '23:55',
  });
  expect(body.bars.MSFT).toHaveLength(4);
});
