// The market board's part of the Settings window (DEC-249; DESIGN.md, "Settings"): the key and the holdings. Neither may be a
// scene option, because options are saved in settings.json and handed to the scene. The page is told whether a key is saved,
// never the key. Plain Node, so it is unit-tested; main.js gives it safeStorage and the fetch of the market session.
import { testKey } from './connector.js';
import {
  changeStored,
  checkHoldings,
  MAX_FAVOURITES,
  MAX_HOLDINGS,
  readStored,
  symbolsOf,
  writeStored,
} from './holdings.js';
import { checkKey, createKeyStore } from './key-store.js';

/** A run against the stub server has this key and no other: the saved or typed one is never sent to it. */
const STUB_KEY = Object.freeze({ id: 'stub-key', secret: 'stub-secret' });

/**
 * @param {object} deps
 * @param {string} deps.dir  the data folder
 * @param {Parameters<typeof createKeyStore>[0]['safeStorage']} deps.safeStorage
 * @param {(url: string, init: object) => Promise<Response>} deps.fetch
 * @param {boolean} deps.stub  a test run that points at the stub server
 * @param {(changed?: {newKey: boolean}) => void} deps.onSymbols  the key or the symbols changed: everything is to be
 *   fetched again
 * @param {() => void} deps.onHoldings  only the share counts or the favourites changed
 * @param {(message: string) => void} [deps.log]
 */
export function createMarketSettings({
  dir,
  safeStorage,
  fetch,
  stub,
  onSymbols,
  onHoldings,
  log = () => {},
}) {
  const keys = createKeyStore({ dir, safeStorage, log });
  // The owner's own file: nothing of it is logged, only that it could not be read or written.
  let stored = readStored(dir, () => log('market: market.json is damaged, set aside'));
  let board = checkHoldings(stored);

  return {
    /** @returns {{id: string, secret: string}|null} */
    key: () => (stub ? STUB_KEY : keys.read()),
    /** Lets go of the key in memory (the scene that uses it is not the active one): the next `key()` reads the file again. */
    forgetKey: () => keys.forget(),
    /** What the page of the board is given beside the prices. */
    board: () => board,
    /**
     * For the board: whether there is a key to ask with (without one it shows its sample day), and whether one is saved
     * that cannot be read.
     */
    keyState() {
      if (stub) return { keySaved: true, keyUnreadable: false };
      const saved = keys.saved();
      const readable = saved && keys.read() !== null;
      return { keySaved: readable, keyUnreadable: saved && !readable };
    },
    symbols: () => symbolsOf(board),

    /**
     * @param {string[]} unknown  the symbols the provider does not know
     * @param {{refused?: boolean, updated?: object}} [health]  how the saved key is doing (the connector's `health`)
     */
    view(unknown = [], health = {}) {
      const saved = keys.saved();
      return {
        key: { saved, readable: !saved || keys.readable(), ...(saved ? health : {}) },
        holdings: stored.holdings.map((row) => ({ ...row, unknown: unknown.includes(row.symbol) })),
        references: stored.references.map((symbol) => ({
          symbol,
          unknown: unknown.includes(symbol),
        })),
        maxHoldings: MAX_HOLDINGS,
        maxFavourites: MAX_FAVOURITES,
      };
    },

    /**
     * "Save and test". A key that Alpaca refuses is not saved, and the one before stays.
     * @returns {Promise<{ok: boolean, message: string}>}
     */
    async saveKey(id, secret) {
      const failed = (message) => ({ ok: false, message });
      const key = checkKey(id, secret);
      if (!key) return failed('Enter the key ID and the secret, as Alpaca shows them.');
      if (!keys.available()) {
        return failed('This computer cannot encrypt the key, so it is not saved.');
      }
      const answer = await testKey({ fetch, key: stub ? STUB_KEY : key });
      if (answer === 'refused') {
        return failed('Alpaca refused this key. It must be of a paper account. Nothing was saved.');
      }
      if (!keys.save(key)) return failed('The key could not be saved.');
      onSymbols({ newKey: true });
      return {
        ok: true,
        message:
          answer === 'ok'
            ? 'Saved. Alpaca accepted the key.'
            : 'Saved. Alpaca could not be reached to test it.',
      };
    },

    /** @returns {{ok: boolean, message: string}} */
    removeKey() {
      const ok = keys.remove();
      onSymbols({ newKey: true });
      return { ok, message: ok ? 'The key is removed.' : 'The key could not be removed.' };
    },

    /** One change of the holdings or the references (`changeStored`). @returns {{ok: boolean, message: string}} */
    change(asked) {
      const { stored: next, message } = changeStored(stored, asked);
      if (next === stored) return { ok: false, message };
      try {
        writeStored(dir, next);
      } catch {
        log('market: market.json could not be written');
        return { ok: false, message: 'The list could not be saved.' };
      }
      const before = symbolsOf(board).sort().join();
      stored = next;
      board = checkHoldings(stored);
      if (symbolsOf(board).sort().join() === before) onHoldings();
      else onSymbols();
      return { ok: true, message };
    },
  };
}
