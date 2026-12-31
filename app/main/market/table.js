// Alpaca's answers, and the `quotes@1` table made from them (pure). The table is what the board draws
// (scenes/market/figures.js): for each symbol the previous close, the price, the 5-minute closes of the session and one close
// for each of the past days. Every symbol has the same number of each: a gap is filled here.
import { dayLabel, daysBefore, inNewYork, stepAt, stepCount, stepsBegun } from './session.js';

/** The days of the 30-day chart. */
export const MONTH_DAYS = 30;

const price = (value) => (Number.isFinite(value) && value > 0 ? value : null);

/** The last trade of each asked symbol: `{symbol: {price, ms}}`. A symbol with none is left out. */
export function parseSnapshots(json, symbols) {
  const map = json?.snapshots ?? json;
  if (!map || typeof map !== 'object') return null;
  const trades = {};
  for (const symbol of symbols) {
    const trade = Object.hasOwn(map, symbol) ? map[symbol]?.latestTrade : null;
    const at = Date.parse(trade?.t);
    if (price(trade?.p) && Number.isFinite(at)) trades[symbol] = { price: trade.p, ms: at };
  }
  return trades;
}

/** One page of bars: `{bars: {symbol: [{ms, close}]}, token}`, or null when the answer is not bars. */
export function parseBars(json, symbols) {
  if (!json || typeof json !== 'object' || typeof json.bars !== 'object') return null;
  const bars = {};
  for (const symbol of symbols) {
    const list = json.bars && Object.hasOwn(json.bars, symbol) ? json.bars[symbol] : null;
    if (!Array.isArray(list)) continue;
    bars[symbol] = list
      .map((bar) => ({ ms: Date.parse(bar?.t), close: price(bar?.c) }))
      .filter((bar) => Number.isFinite(bar.ms) && bar.close);
  }
  const token = typeof json.next_page_token === 'string' ? json.next_page_token : null;
  return { bars, token };
}

/** Daily bars as `{symbol: {date: close}}`, by New York's date. */
export const dailyCloses = (bars) =>
  Object.fromEntries(
    Object.entries(bars).map(([symbol, list]) => [
      symbol,
      Object.fromEntries(list.map((bar) => [inNewYork(bar.ms).date, bar.close])),
    ]),
  );

/** The session's bars as `{symbol: {step: close}}`; bars before the open or after the close are left out. */
export const stepCloses = (bars, session) =>
  Object.fromEntries(
    Object.entries(bars).map(([symbol, list]) => [
      symbol,
      Object.fromEntries(
        list.map((bar) => [stepAt(session, bar.ms), bar.close]).filter(([step]) => step >= 0),
      ),
    ]),
  );

/**
 * One close for each date. A date with none takes the close before it (also one from before the dates), and a symbol
 * listed during the month starts with its first close. Null for a symbol with no close before the session.
 */
function month(closes, dates, sessionDate) {
  const known = Object.keys(closes ?? {})
    .filter((date) => date < sessionDate)
    .sort();
  if (!known.length) return null;
  return dates.map((date) => closes[known.findLast((day) => day <= date) ?? known[0]]);
}

/**
 * @param {object} data
 * @param {{date: string, openMs: number, closeMs: number}[]} data.sessions
 * @param {{date: string, openMs: number, closeMs: number}} data.session  the one shown
 * @param {string[]} data.symbols
 * @param {Record<string, Record<string, number>>} data.daily  closes by date
 * @param {boolean} data.final  the daily closes were fetched late enough to hold the session's own close
 * @param {Record<string, Record<number, number>>} data.bars  the whole market's closes by step, 15 minutes late
 * @param {Record<string, Record<number, number>>} data.live  the prices seen by step
 * @param {Record<string, {price: number, ms: number}>} data.trades  the last trade of each
 * @param {number} data.now
 */
export function quotesTable(data) {
  const { sessions, session, symbols, daily, final, bars, live, trades, now } = data;
  const from = daysBefore(session.openMs, MONTH_DAYS);
  const past = sessions.filter((day) => day.date >= from && day.date < session.date);
  const dates = past.map((day) => day.date);
  const open = now < session.closeMs;
  const length = open ? stepsBegun(session, now) : stepCount(session);
  const table = {};
  for (const symbol of symbols) {
    const days = month(daily[symbol], dates, session.date);
    if (!days?.length) continue;
    const previousClose = days.at(-1);
    const today = Array.from(
      { length },
      (_, step) => bars[symbol]?.[step] ?? live[symbol]?.[step] ?? null,
    );
    const trade = trades[symbol];
    const traded = trade && trade.ms >= session.openMs ? trade.price : null;
    const last = today.findLast((value) => value !== null) ?? null;
    table[symbol] = {
      previousClose,
      // While open, the last trade; after the close, the day's close as soon as the daily bar has it. (A daily bar fetched
      // during the session holds an unfinished day: it is never the price.)
      price:
        (open
          ? (traded ?? last)
          : ((final ? daily[symbol][session.date] : null) ?? traded ?? last)) ?? previousClose,
      today,
      daily: days,
    };
  }
  return {
    updatedAt: now,
    time: inNewYork(Math.min(now, session.closeMs)).time,
    open,
    day: dayLabel(session.date),
    // False outside a trading day and before its open: the board then names the day.
    isToday: session.date === inNewYork(now).date,
    hours: { open: inNewYork(session.openMs).time, close: inNewYork(session.closeMs).time },
    steps: stepCount(session),
    dates: dates.map(dayLabel),
    symbols: table,
  };
}
