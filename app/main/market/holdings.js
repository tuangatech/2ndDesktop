// The owner's holdings and references: `market.json` in the data folder (DEC-249). The share counts stay on this computer
// (only the symbols are sent), and nothing of the file is logged. A row that cannot be right is left out. Plain Node.
import path from 'node:path';
import { readJson } from '../store.js';

export const HOLDINGS_FILE = 'market.json';
export const MAX_HOLDINGS = 30;
export const DEFAULT_REFERENCES = Object.freeze(['VOO', 'ONEQ']);
const NAMES = Object.freeze({ VOO: 'S&P 500', ONEQ: 'Nasdaq Composite' });
const SYMBOL = /^[A-Z][A-Z0-9]{0,5}(\.[A-Z])?$/;

const symbolOf = (value) => {
  const symbol = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return SYMBOL.test(symbol) ? symbol : null;
};

/**
 * @param {unknown} raw  the file's content, or anything
 * @returns {{holdings: {symbol: string, shares: number, favourite: boolean}[], references: {symbol: string, name: string}[]}}
 */
export function checkHoldings(raw) {
  const holdings = [];
  const seen = new Set();
  for (const row of Array.isArray(raw?.holdings) ? raw.holdings : []) {
    const symbol = symbolOf(row?.symbol);
    const shares = row?.shares;
    if (!symbol || seen.has(symbol) || !Number.isFinite(shares) || shares <= 0 || shares > 1e9) {
      continue;
    }
    if (holdings.length === MAX_HOLDINGS) break;
    seen.add(symbol);
    holdings.push({ symbol, shares, favourite: row.favourite === true });
  }
  // No list: the two usual references. An empty box hides its line.
  const wanted = Array.isArray(raw?.references) ? raw.references : DEFAULT_REFERENCES;
  const references = [...new Set(wanted.slice(0, 2).map(symbolOf).filter(Boolean))].map(
    (symbol) => ({ symbol, name: NAMES[symbol] ?? '' }),
  );
  return { holdings, references };
}

/**
 * What is saved in `dir`; with no file, no holdings and the two references.
 * @param {string} dir
 * @param {() => void} [onDamaged]  the file could not be read and was moved aside
 */
export function readHoldings(dir, onDamaged = () => {}) {
  const read = readJson(path.join(dir, HOLDINGS_FILE));
  if (read.status === 'corrupt') onDamaged();
  return checkHoldings(read.data);
}

/** The symbols to ask for: the holdings and the references, each once. */
export const symbolsOf = ({ holdings, references }) => [
  ...new Set([...holdings, ...references].map((row) => row.symbol)),
];
