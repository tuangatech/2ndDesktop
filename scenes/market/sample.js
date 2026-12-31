// An invented day for the board until it has a key: made-up prices from a fixed seed, so every run draws the same.
import { makeRng } from '../../shared/rng.js';

export const REFERENCES = [
  { symbol: 'VOO', name: 'S&P 500' },
  { symbol: 'ONEQ', name: 'Nasdaq Composite' },
];

// Symbol, price, shares, favourite.
const HOLDINGS = [
  ['AAPL', 340, 20, true],
  ['AMZN', 272, 15, true],
  ['AVGO', 395, 8, true],
  ['BND', 71, 90, true],
  ['COST', 1055, 4, true],
  ['GOOGL', 282, 18, true],
  ['META', 610, 6, true],
  ['MSFT', 455, 12.5, true],
  ['NVDA', 190, 40, true],
  ['SCHD', 28, 200, true],
  ['SMH', 330, 15.05, true],
  ['TSLA', 420, 7, true],
  ['JPM', 308, 10, false],
  ['KO', 94, 30, false],
  ['VXUS', 76, 60, false],
  ['XLE', 92, 25, false],
];

// The day's change of the two references, in percent.
const REFERENCE_DAY = { VOO: [610, 0.47], ONEQ: [88, -0.62] };

const STEPS = 78; // 5-minute steps from 9:30 to 16:00
const NOW = 56; // 14:10
const DATES = [
  'Nov 30',
  'Dec 1',
  'Dec 2',
  'Dec 3',
  'Dec 4',
  'Dec 7',
  'Dec 8',
  'Dec 9',
  'Dec 10',
  'Dec 11',
  'Dec 14',
  'Dec 15',
  'Dec 16',
  'Dec 17',
  'Dec 18',
  'Dec 21',
  'Dec 22',
  'Dec 23',
  'Dec 24',
  'Dec 28',
  'Dec 29',
];

/** A made-up path of `count` steps from `from` to `to`. */
function walk(rng, count, from, to, wobble) {
  let drift = 0;
  return Array.from({ length: count }, (_, i) => {
    drift = drift * 0.82 + rng.range(-wobble, wobble);
    const last = i === count - 1;
    return last ? to : from + ((to - from) * (i + 1)) / count + from * drift;
  });
}

export function sampleBoard() {
  const rng = makeRng(20261230);
  const quote = (previousClose, change) => {
    const price = previousClose * (1 + change / 100);
    const month = previousClose * (1 - rng.range(-0.03, 0.09));
    return {
      previousClose,
      price,
      today: walk(rng, NOW, previousClose, price, 0.0009),
      daily: walk(rng, DATES.length, month, previousClose, 0.006),
    };
  };
  const symbols = {};
  for (const [symbol, price] of HOLDINGS) symbols[symbol] = quote(price, rng.range(-1, 2.6));
  for (const [symbol, [price, change]] of Object.entries(REFERENCE_DAY)) {
    symbols[symbol] = quote(price, change);
  }
  return {
    quotes: {
      time: '14:10',
      open: true,
      day: 'Dec 30',
      isToday: true,
      hours: { open: '09:30', close: '16:00' },
      steps: STEPS,
      dates: DATES,
      symbols,
    },
    holdings: HOLDINGS.map(([symbol, , shares, favourite]) => ({ symbol, shares, favourite })),
    references: REFERENCES,
  };
}
