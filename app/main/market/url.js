// The requests of the market connector (DEC-249, scenes/market/DESIGN.md): every address is built here and nowhere else, so
// what leaves the machine is the symbols and the dates. The key goes in two headers, never in an address. Pure.

export const DATA_HOST = 'data.alpaca.markets';
export const TRADING_HOST = 'paper-api.alpaca.markets';

const SNAPSHOTS = '/v2/stocks/snapshots';
const BARS = '/v2/stocks/bars';
const CALENDAR = '/v2/calendar';

const ALLOWED = Object.freeze([
  Object.freeze({ host: DATA_HOST, path: SNAPSHOTS }),
  Object.freeze({ host: DATA_HOST, path: BARS }),
  Object.freeze({ host: TRADING_HOST, path: CALENDAR }),
]);

/**
 * The only addresses the market session may reach (and the same paths on the stub server of a test run).
 * @param {string|null} [stubOrigin]
 * @returns {(url: string) => boolean}
 */
export function createMarketFilter(stubOrigin = null) {
  const stub = stubOrigin === null ? null : new URL(stubOrigin).origin;
  return (url) => {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return false;
    }
    if (parsed.username || parsed.password) return false;
    const known = ALLOWED.find(({ path }) => path === parsed.pathname);
    if (!known) return false;
    if (parsed.protocol === 'https:' && parsed.host === known.host) return true;
    return parsed.origin === stub;
  };
}

/** The headers that carry the key. */
export const keyHeaders = ({ id, secret }) => ({
  'APCA-API-KEY-ID': id,
  'APCA-API-SECRET-KEY': secret,
});

const address = (host, path, params) => `https://${host}${path}?${new URLSearchParams(params)}`;

/** The market's days and hours from `start` to `end` (YYYY-MM-DD). */
export const calendarUrl = (start, end) => address(TRADING_HOST, CALENDAR, { start, end });

/** The last trade of each symbol, from the one exchange whose live prices are free. */
export const snapshotsUrl = (symbols) =>
  address(DATA_HOST, SNAPSHOTS, { symbols: symbols.join(','), feed: 'iex' });

/**
 * Bars, adjusted for splits: of the whole market (`sip`, free once they are 15 minutes old), or of the one exchange whose
 * newest prices are free (`iex`).
 * @param {{symbols: string[], timeframe: '5Min'|'1Day', start: string, end: string, feed?: 'sip'|'iex',
 *          pageToken?: string|null}} request
 */
export const barsUrl = ({ symbols, timeframe, start, end, feed = 'sip', pageToken = null }) =>
  address(DATA_HOST, BARS, {
    symbols: symbols.join(','),
    timeframe,
    start,
    end,
    feed,
    adjustment: 'split',
    limit: '10000',
    ...(pageToken ? { page_token: pageToken } : {}),
  });
