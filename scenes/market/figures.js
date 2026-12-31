// The figures of the market board (pure). `quotes` is the table a connector will hand the scene (`quotes@1`; today the
// sample of sample.js):
//   { time: '14:10', open: true, day: 'Dec 30', isToday: true, hours: { open: '09:30', close: '16:00' }, updatedAt,
//     steps: 78, dates: ['Nov 30', ...],
//     symbols: { MSFT: { previousClose, price, today: [5-minute closes so far, null for none], daily: [closes] } } }
// `daily` ends with the previous close and has one entry for each of `dates`. All changes are in percent.

export const FAVOURITES = 12;

const percent = (value, base) => (value / base - 1) * 100;

/** The bars with each gap filled by the price before it (a thinly traded symbol has no bar in some steps). */
export function filled(bars, start) {
  let last = start;
  return bars.map((bar) => (last = Number.isFinite(bar) ? bar : last));
}

/** The symbols of the tiles: the ticked ones, else all of them; from A to Z, at most 12. */
export function favourites(holdings) {
  const ticked = holdings.filter((holding) => holding.favourite);
  return (ticked.length ? ticked : holdings)
    .map((holding) => holding.symbol)
    .sort()
    .slice(0, FAVOURITES);
}

/** A symbol's day: the line from the previous close to now, and the change. Null for an unknown symbol. */
export function day(quote) {
  if (!quote) return null;
  const { previousClose, price, today } = quote;
  const values = [previousClose, ...filled(today, previousClose), price];
  return {
    values: values.map((value) => percent(value, previousClose)),
    change: percent(price, previousClose),
  };
}

/** The holdings together, today and over the days of the table. Unknown symbols are left out; null with none known. */
export function portfolio(holdings, symbols) {
  const known = holdings.filter((holding) => symbols[holding.symbol]);
  if (!known.length) return null;
  const rows = known.map(({ symbol, shares }) => {
    const quote = symbols[symbol];
    return { shares, quote, bars: filled(quote.today, quote.previousClose) };
  });
  const total = (of) => rows.reduce((sum, row) => sum + row.shares * of(row), 0);
  const before = total((row) => row.quote.previousClose);
  const value = total((row) => row.quote.price);
  const steps = rows[0].bars.length;
  const today = Array.from({ length: steps }, (_, i) =>
    total((row) => row.bars[i] ?? row.quote.price),
  );
  const days = rows[0].quote.daily.map((_, d) => total((row) => row.quote.daily[d]));
  return {
    count: known.length,
    value,
    today: {
      values: [before, ...today, value].map((v) => percent(v, before)),
      change: percent(value, before),
      gain: value - before,
    },
    month: {
      values: [...days, value].map((v) => percent(v, days[0])),
      change: percent(value, days[0]),
      gain: value - days[0],
    },
  };
}

const MARKS = ['10:00', '12:00', '14:00'];
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** The labels under today's chart as `[share of the width, text]`: the open, the close, and the hours between with room. */
export function hourMarks({ open, close }) {
  const span = minutes(close) - minutes(open);
  const text = (time) => time.replace(/^0/, '');
  const between = MARKS.map((time) => [(minutes(time) - minutes(open)) / span, text(time)]);
  return [
    [0, text(open)],
    ...between.filter(([share]) => share > 0.06 && share < 0.94),
    [1, text(close)],
  ];
}

/** Everything the board draws. */
export function boardModel(quotes, holdings, references) {
  const own = portfolio(holdings, quotes.symbols);
  const shares = new Map(holdings.map((holding) => [holding.symbol, holding.shares]));
  return {
    time: quotes.time,
    open: quotes.open,
    day: quotes.day,
    isToday: quotes.isToday,
    hours: quotes.hours,
    // How much of the session the lines cover.
    share: Math.min(1, (Object.values(quotes.symbols)[0]?.today.length ?? 0) / quotes.steps),
    dates: quotes.dates,
    portfolio: own,
    references: references.flatMap(({ symbol, name }) => {
      const line = day(quotes.symbols[symbol]);
      return line ? [{ symbol, name, ...line }] : [];
    }),
    tiles: favourites(holdings).map((symbol) => {
      const quote = quotes.symbols[symbol];
      const line = day(quote);
      if (!line) return { symbol, missing: true };
      const count = shares.get(symbol);
      return {
        symbol,
        ...line,
        value: count * quote.price,
        gain: count * (quote.price - quote.previousClose),
      };
    }),
  };
}

// A change that rounds to 0.00 is neither up nor down.
export const direction = (change) => (change >= 0.005 ? 1 : change <= -0.005 ? -1 : 0);
const sign = (value) => ['−', '', '+'][value + 1];

export const signedPercent = (change, digits = 2) =>
  `${sign(direction(change))}${Math.abs(change).toFixed(digits)}%`;

export const arrowPercent = (change) =>
  `${['▼', '•', '▲'][direction(change) + 1]} ${signedPercent(change)}`;

const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
export const money = (value) => dollars.format(value);
export const signedMoney = (value) =>
  `${sign(Math.sign(Math.round(value)))}${dollars.format(Math.abs(value))}`;
