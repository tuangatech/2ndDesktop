// The owner's holdings and references: `market.json` in the data folder (DEC-249). The share counts stay on this computer
// (only the symbols are sent), and nothing of the file is logged. A row that cannot be right is left out. Plain Node.
import path from 'node:path';
import { readJson, writeJsonAtomic } from '../store.js';

export const HOLDINGS_FILE = 'market.json';
export const MAX_HOLDINGS = 30;
export const MAX_FAVOURITES = 12;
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
  const references = boxesOf(raw)
    .filter(Boolean)
    .map((symbol) => ({ symbol, name: NAMES[symbol] ?? '' }));
  return { holdings, references };
}

/** The two reference boxes of Settings. No list: the two usual references. An empty box hides its line. */
function boxesOf(raw) {
  const wanted = Array.isArray(raw?.references) ? raw.references : DEFAULT_REFERENCES;
  const [first, second] = [0, 1].map((i) => symbolOf(wanted[i]) ?? '');
  return [first, second === first ? '' : second];
}

/**
 * What is saved in `dir`, as Settings edits it: the holdings from A to Z and the two reference boxes. With no file, no
 * holdings and the two usual references. `checkHoldings` of it is what the board gets.
 * @param {string} dir
 * @param {() => void} [onDamaged]  the file could not be read and was moved aside
 * @returns {{holdings: {symbol: string, shares: number, favourite: boolean}[], references: string[]}}
 */
export function readStored(dir, onDamaged = () => {}) {
  const read = readJson(path.join(dir, HOLDINGS_FILE));
  if (read.status === 'corrupt') onDamaged();
  return { holdings: byName(checkHoldings(read.data).holdings), references: boxesOf(read.data) };
}

export const writeStored = (dir, stored) => writeJsonAtomic(path.join(dir, HOLDINGS_FILE), stored);

const byName = (rows) => [...rows].sort((a, b) => a.symbol.localeCompare(b.symbol));

/** A share count as typed: digits with at most one point, more than zero. */
function sharesOf(value) {
  const text = String(value ?? '').trim();
  const shares = /^(\d+(\.\d*)?|\.\d+)$/.test(text) ? Number(text) : 0;
  return shares > 0 && shares <= 1e9 ? shares : null;
}

const FULL = `At most ${MAX_HOLDINGS} holdings.`;
const NOT_A_SYMBOL = 'That is not the symbol of a US stock or ETF.';
const NOT_A_NUMBER = 'Shares are a number above zero, such as 15.05.';
/** More than any list of 30 lines. A longer text is refused whole: cut, its last line could be read as a smaller count. */
const PASTE_MAX = 4000;
const PASTE_TOO_LONG = `That list is too long: paste at most ${PASTE_MAX} characters.`;

/** A pasted list, a symbol and its shares on each line. A symbol that is there takes the new count. */
function pasted(holdings, text) {
  const rows = new Map(holdings.map((row) => [row.symbol, row]));
  const wrong = [];
  let added = 0;
  let changed = 0;
  let over = 0;
  text.split('\n').forEach((line, index) => {
    if (!line.trim()) return;
    const parts = line.trim().split(/[\s,;:]+/);
    const symbol = symbolOf(parts[0]);
    const shares = parts.length === 2 ? sharesOf(parts[1]) : null;
    if (!symbol || shares === null) return void wrong.push(index + 1);
    if (rows.has(symbol)) changed++;
    else if (rows.size === MAX_HOLDINGS) return void over++;
    else added++;
    rows.set(symbol, { favourite: false, ...rows.get(symbol), symbol, shares });
  });
  const said = [`Added ${added}, changed ${changed}.`];
  if (wrong.length) said.push(`Not understood: line ${wrong.join(', ')}.`);
  if (over) said.push(`${over} left out: at most ${MAX_HOLDINGS} holdings.`);
  return { holdings: [...rows.values()], message: said.join(' ') };
}

/**
 * One change asked by Settings. The page is not trusted: what does not fit changes nothing and is answered with why.
 * @param {ReturnType<typeof readStored>} stored
 * @param {{action?: string, symbol?: unknown, shares?: unknown, on?: unknown, text?: unknown, index?: unknown}} change
 * @returns {{stored: ReturnType<typeof readStored>, message: string}}  `stored` is the same object when nothing changed
 */
export function changeStored(stored, change) {
  const refused = (message) => ({ stored, message });
  const done = (holdings, message = '') => ({
    stored: { ...stored, holdings: byName(holdings) },
    message,
  });
  const { holdings, references } = stored;
  const symbol = symbolOf(change?.symbol);
  const row = holdings.find((item) => item.symbol === symbol);
  const others = holdings.filter((item) => item !== row);

  switch (change?.action) {
    case 'add': {
      const shares = sharesOf(change.shares);
      if (!symbol) return refused(NOT_A_SYMBOL);
      if (row) return refused(`${symbol} is already in the list: change its shares there.`);
      if (shares === null) return refused(NOT_A_NUMBER);
      if (holdings.length >= MAX_HOLDINGS) return refused(FULL);
      return done([...holdings, { symbol, shares, favourite: false }]);
    }
    case 'shares': {
      const shares = sharesOf(change.shares);
      if (!row) return refused('');
      if (shares === null) return refused(NOT_A_NUMBER);
      return done([...others, { ...row, shares }]);
    }
    case 'favourite': {
      if (!row) return refused('');
      const on = change.on === true;
      if (on && others.filter((item) => item.favourite).length >= MAX_FAVOURITES) {
        return refused(`At most ${MAX_FAVOURITES} favourites: untick one first.`);
      }
      return done([...others, { ...row, favourite: on }]);
    }
    case 'remove':
      return row ? done(others) : refused('');
    case 'paste': {
      const text = String(change.text ?? '');
      if (text.length > PASTE_MAX) return refused(PASTE_TOO_LONG);
      const { holdings: next, message } = pasted(holdings, text);
      return done(next, message);
    }
    case 'reference': {
      const index = change.index === 1 ? 1 : 0;
      const empty = String(change.symbol ?? '').trim() === '';
      if (!empty && !symbol) return refused(NOT_A_SYMBOL);
      if (symbol && references[1 - index] === symbol) {
        return refused(`${symbol} is the other reference already.`);
      }
      const next = [...references];
      next[index] = symbol ?? '';
      return { stored: { ...stored, references: next }, message: '' };
    }
    default:
      return refused('');
  }
}

/** The symbols to ask for: the holdings and the references, each once. */
export const symbolsOf = ({ holdings, references }) => [
  ...new Set([...holdings, ...references].map((row) => row.symbol)),
];
