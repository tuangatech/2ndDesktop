// The pure pieces of the market connector: the addresses, the market's days, the table and the holdings file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkHoldings, readStored, symbolsOf } from '../../app/main/market/holdings.js';
import { hasQuotesGrant, maySeeHoldings } from '../../app/main/market/grant.js';
import {
  dayLabel,
  inNewYork,
  newYorkMs,
  parseCalendar,
  sessionAt,
  stepCount,
  stepsBegun,
} from '../../app/main/market/session.js';
import {
  dailyCloses,
  parseBars,
  parseSnapshots,
  quotesTable,
  stepCloses,
} from '../../app/main/market/table.js';
import { barsUrl, createMarketFilter, snapshotsUrl } from '../../app/main/market/url.js';
import { boardModel } from '../../scenes/market/figures.js';

describe('addresses', () => {
  it('reaches Alpaca on three paths and nothing else', () => {
    const allow = createMarketFilter();
    expect(allow(snapshotsUrl(['MSFT', 'BRK.B']))).toBe(true);
    expect(allow('https://paper-api.alpaca.markets/v2/calendar?start=a&end=b')).toBe(true);
    expect(allow('https://paper-api.alpaca.markets/v2/orders')).toBe(false);
    expect(allow('https://api.alpaca.markets/v2/calendar')).toBe(false);
    expect(allow('http://data.alpaca.markets/v2/stocks/bars')).toBe(false);
    expect(allow('https://example.com/v2/stocks/bars')).toBe(false);
    expect(allow('not an address')).toBe(false);
    expect(createMarketFilter('http://127.0.0.1:5000')('http://127.0.0.1:5000/v2/calendar')).toBe(
      true,
    );
  });

  it('asks for split-adjusted bars of the whole market, page by page', () => {
    const url = new URL(
      barsUrl({ symbols: ['A', 'B'], timeframe: '1Day', start: 's', end: 'e', pageToken: 'next' }),
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      symbols: 'A,B',
      timeframe: '1Day',
      start: 's',
      end: 'e',
      feed: 'sip',
      adjustment: 'split',
      limit: '10000',
      page_token: 'next',
    });
  });
});

const sessions = parseCalendar([
  { date: '2026-11-27', open: '09:30', close: '13:00' }, // a half day
  { date: '2026-12-28', open: '09:30', close: '16:00' },
  { date: '2026-12-29', open: '09:30', close: '16:00' },
  { date: '2026-12-30', open: '09:30', close: '16:00' },
]);

describe('the market days', () => {
  it('reads New York time, summer and winter', () => {
    expect(newYorkMs('2026-12-30', '09:30')).toBe(Date.parse('2026-12-30T14:30:00Z'));
    expect(newYorkMs('2026-07-01', '09:30')).toBe(Date.parse('2026-07-01T13:30:00Z'));
    expect(inNewYork(Date.parse('2026-12-31T03:00:00Z'))).toEqual({
      date: '2026-12-30',
      time: '22:00',
    });
    expect(dayLabel('2026-12-01')).toBe('Dec 1');
  });

  it('shows the last session that has begun', () => {
    const at = (time) => sessionAt(sessions, newYorkMs('2026-12-30', time)).date;
    expect(at('09:29')).toBe('2026-12-29');
    expect(at('09:30')).toBe('2026-12-30');
    expect(at('23:00')).toBe('2026-12-30');
  });

  it('counts the steps, fewer on a half day', () => {
    expect(stepCount(sessions[0])).toBe(42);
    expect(stepCount(sessions[3])).toBe(78);
    expect(stepsBegun(sessions[3], sessions[3].openMs)).toBe(1);
    expect(stepsBegun(sessions[3], sessions[3].closeMs + 1)).toBe(78);
  });

  it('refuses what is no calendar', () => {
    expect(parseCalendar({ message: 'no' })).toBeNull();
    expect(parseCalendar([{ date: 'x' }])).toBeNull();
  });
});

describe('answers', () => {
  it('takes only the asked symbols with a price', () => {
    const trade = { p: 10, t: '2026-12-30T15:00:00Z' };
    const json = {
      A: { latestTrade: trade },
      B: { latestTrade: { p: -1 } },
      C: { latestTrade: trade },
    };
    expect(Object.keys(parseSnapshots(json, ['A', 'B', '__proto__']))).toEqual(['A']);
    expect(parseSnapshots(null, ['A'])).toBeNull();
    const bars = parseBars(
      {
        bars: {
          A: [
            { t: trade.t, c: 3 },
            { t: 'x', c: 1 },
          ],
          Z: [],
        },
      },
      ['A'],
    );
    expect(bars).toEqual({ bars: { A: [{ ms: Date.parse(trade.t), close: 3 }] }, token: null });
    expect(parseBars({}, ['A'])).toBeNull();
  });
});

describe('the table', () => {
  const session = sessions[3];
  const bar = (date, close) => ({ ms: Date.parse(`${date}T05:00:00Z`), close });
  const daily = dailyCloses({
    OLD: [
      bar('2026-11-27', 80),
      bar('2026-12-28', 90),
      bar('2026-12-29', 100),
      bar('2026-12-30', 111),
    ],
    NEW: [bar('2026-12-29', 20)], // listed the day before
    GAP: [bar('2026-11-20', 5), bar('2026-12-29', 6)],
  });
  const bars = stepCloses(
    {
      OLD: [
        { ms: session.openMs - 60_000, close: 1 }, // before the open
        { ms: session.openMs, close: 101 },
        { ms: session.openMs + 10 * 60_000, close: 103 },
      ],
    },
    session,
  );
  const make = (over) =>
    quotesTable({
      sessions,
      session,
      symbols: ['OLD', 'NEW', 'GAP', 'NONE'],
      daily,
      final: false,
      bars,
      live: { OLD: { 1: 102, 2: 999 } },
      trades: { OLD: { price: 105, ms: session.openMs + 1000 } },
      now: session.openMs + 16 * 60_000,
      ...over,
    });

  it('gives every symbol as many days and steps, and leaves out the unknown one', () => {
    const table = make();
    expect(table.dates).toEqual(['Dec 28', 'Dec 29']);
    expect(table).toMatchObject({ open: true, time: '09:46', day: 'Dec 30', steps: 78 });
    expect(table).toMatchObject({ isToday: true, hours: { open: '09:30', close: '16:00' } });
    expect(Object.keys(table.symbols)).toEqual(['OLD', 'NEW', 'GAP']);
    expect(table.symbols.OLD).toEqual({
      previousClose: 100,
      price: 105,
      today: [101, 102, 103, null], // the bar, then the price seen; the bar wins where both are
      daily: [90, 100],
    });
    expect(table.symbols.NEW.daily).toEqual([20, 20]);
    expect(table.symbols.GAP.daily).toEqual([5, 6]); // a day with no close takes the one before
  });

  it('never takes an unfinished daily bar as the price', () => {
    const closed = session.closeMs + 60_000;
    expect(make({ now: closed }).symbols.OLD.price).toBe(105);
    expect(make({ now: closed, final: true }).symbols.OLD.price).toBe(111);
    expect(make({ now: closed, final: true })).toMatchObject({ open: false, time: '16:00' });
    expect(make({ now: closed }).symbols.OLD.today).toHaveLength(78);
  });

  it('says when the session shown is not of today', () => {
    expect(make({ now: session.closeMs + 24 * 60 * 60_000 }).isToday).toBe(false);
  });

  it('ignores a trade from before the open', () => {
    const table = make({ trades: { NEW: { price: 7, ms: session.openMs - 1 } } });
    expect(table.symbols.NEW.price).toBe(20);
  });

  it('is what the board draws, also with a short history', () => {
    const holdings = [
      { symbol: 'NEW', shares: 1, favourite: true },
      { symbol: 'OLD', shares: 2, favourite: true },
    ];
    const model = boardModel(make(), holdings, [{ symbol: 'GAP', name: '' }]);
    const numbers = [
      ...model.portfolio.today.values,
      ...model.portfolio.month.values,
      ...model.references[0].values,
    ];
    expect(numbers.every(Number.isFinite)).toBe(true);
    expect(model.share).toBeCloseTo(4 / 78);
  });
});

describe('the holdings file', () => {
  it('keeps the rows that can be right', () => {
    const { holdings, references } = checkHoldings({
      holdings: [
        { symbol: ' msft ', shares: 15.05, favourite: true },
        { symbol: 'MSFT', shares: 1 },
        { symbol: 'BAD SYMBOL', shares: 1 },
        { symbol: 'SMH', shares: 0 },
        { symbol: 'KO', shares: '3' },
        { symbol: 'BRK.B', shares: 2 },
      ],
      references: ['', 'qqq'],
    });
    expect(holdings).toEqual([
      { symbol: 'MSFT', shares: 15.05, favourite: true },
      { symbol: 'BRK.B', shares: 2, favourite: false },
    ]);
    expect(references).toEqual([{ symbol: 'QQQ', name: '' }]);
    expect(symbolsOf({ holdings, references })).toEqual(['MSFT', 'BRK.B', 'QQQ']);
  });

  it('has the two references and at most 30 holdings', () => {
    expect(checkHoldings(undefined).references.map((r) => r.symbol)).toEqual(['VOO', 'ONEQ']);
    const many = Array.from({ length: 40 }, (_, i) => ({ symbol: `A${i}`, shares: 1 }));
    expect(checkHoldings({ holdings: many }).holdings).toHaveLength(30);
  });

  it('says when the file cannot be read, and not when there is none', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'market-'));
    let damaged = 0;
    try {
      expect(readStored(dir, () => damaged++).holdings).toEqual([]);
      expect(damaged).toBe(0);
      fs.writeFileSync(path.join(dir, 'market.json'), '{"holdings": [,]}');
      expect(readStored(dir, () => damaged++).holdings).toEqual([]);
      expect(damaged).toBe(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('is granted by the manifest only', () => {
    expect(hasQuotesGrant({ capabilities: { data: ['quotes@1'] } })).toBe(true);
    expect(hasQuotesGrant({ capabilities: { data: ['weather@1'] } })).toBe(false);
    expect(hasQuotesGrant(undefined)).toBe(false);
  });

  it('gives the share counts to the bundled board only', () => {
    expect(maySeeHoldings('market')).toBe(true);
    expect(maySeeHoldings('someone-elses-board')).toBe(false);
  });
});
