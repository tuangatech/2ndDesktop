// The market board in the main process (v0.5, DEC-249; scenes/market/DESIGN.md), as main.js had it: the session of the
// connector, the key and the holdings of Settings, what the board is given, and the three channels of Settings. It moved here
// whole, with nothing changed (a move of its own, step 4 of the review of the market board). Electron and the rest of the
// host are given, so a fake of each is enough for a test.
import { createMarketConnector } from './connector.js';
import { hasQuotesGrant, maySeeHoldings } from './grant.js';
import { createMarketSettings } from './settings.js';
import { createMarketFilter } from './url.js';
import { atStub } from '../provider-fetch.js';
import { restrictedFetch } from '../restricted-session.js';

/**
 * It asks only while the active scene declares `quotes@1`, there is a key (saved in Settings), and the computer is neither
 * asleep nor locked; every 3 minutes instead of 30 seconds while the scene is paused. A run with DESKTOP2_MARKET_URL asks a
 * stub server instead, with a made-up key (an installed release removes that variable, dev-switches.js).
 * @param {object} deps
 * @param {string|null} deps.stub  the stub server's address (`DESKTOP2_MARKET_URL`), or null
 * @param {(partition: string) => any} deps.fromPartition  `session.fromPartition`
 * @param {string} deps.userAgent
 * @param {string} deps.dir  the data folder
 * @param {object} deps.safeStorage
 * @param {() => boolean} deps.isOnline  `net.isOnline`
 * @param {(id: string) => object|undefined} deps.manifestOf
 * @param {() => string} deps.chosenScene
 * @param {(webContents: any) => string|undefined} deps.sceneOfPage  the scene assigned to a page
 * @param {() => any} deps.getController  the desktop controller (null until it is made)
 * @param {() => void} deps.pushSettingsState  tells an open Settings window
 * @param {() => object} deps.settingsState  the state of Settings as it is now
 * @param {(message: string) => void} deps.log
 */
export function createMarketWiring({
  stub,
  fromPartition,
  userAgent,
  dir,
  safeStorage,
  isOnline,
  manifestOf,
  chosenScene,
  sceneOfPage,
  getController,
  pushSettingsState,
  settingsState,
  log,
}) {
  const fetchOfSession = restrictedFetch({
    fromPartition,
    partition: 'market',
    userAgent,
    allow: createMarketFilter(stub),
  });
  const request = atStub(fetchOfSession, stub);
  const sendQuotes = () => {
    const win = getController()?.getWindow();
    if (win && !win.isDestroyed()) win.webContents.send('quotes:table', quotesFor(win.webContents));
  };
  /** What Settings was last told of the prices: the symbols the provider does not know, and how the key is doing. */
  let told = JSON.stringify([[], {}]);
  const settings = createMarketSettings({
    dir,
    safeStorage,
    fetch: request,
    stub: stub !== null,
    onSymbols: ({ newKey = false } = {}) => {
      connector.reload({ keepTable: !newKey });
      sendQuotes(); // also with no table yet: the board learns of a saved or removed key
    },
    onHoldings: sendQuotes,
    log,
  });
  const pace = () => {
    const controller = getController();
    if (!hasQuotesGrant(manifestOf(chosenScene()))) return 'stop';
    if (controller?.hasPauseReason('locked') || controller?.hasPauseReason('asleep')) return 'stop';
    return controller?.isPaused() ? 'slow' : 'normal';
  };
  /**
   * What the board is given: `{ keySaved, keyUnreadable, keyRefused, quotes, holdings, references }` (`quotes` null: nothing fetched).
   * Null for any other page: the bundled board alone gets `quotes@1` (grant.js).
   */
  const quotesFor = (webContents) => {
    const id = (webContents && sceneOfPage(webContents)) ?? chosenScene();
    if (!hasQuotesGrant(manifestOf(id)) || !maySeeHoldings(id)) return null;
    return {
      ...settings.keyState(),
      keyRefused: connector.health().refused === true,
      quotes: connector.quotes(),
      ...settings.board(),
    };
  };
  const connector = createMarketConnector({
    fetch: request,
    isOnline,
    getContext: () => {
      const now = pace();
      // The key is read only when it is about to be used: on a Mac that may ask for the Keychain.
      const key = now === 'stop' ? null : settings.key();
      return { pace: now, key, symbols: settings.symbols() };
    },
    onChange: () => {
      sendQuotes();
      // The time it shows changes at most once a minute, so an open window is not drawn again with every answer.
      const now = JSON.stringify([connector.unknown(), connector.health()]);
      if (now !== told) {
        told = now;
        pushSettingsState();
      }
    },
    log,
  });

  return {
    quotesFor,
    start: () => connector.start(),
    stop: () => connector.stop(),
    /** The computer woke up or was unlocked. */
    resumed: () => connector.resumed(),
    /** The pace may have changed (the scene was covered or uncovered). */
    poke: () => connector.poke(),
    /**
     * The active scene is `id` now. The decrypted key is not kept while another scene is the active one (a Mac may ask for the
     * Keychain when it is read again).
     */
    sceneChosen(id) {
      if (!hasQuotesGrant(manifestOf(id))) settings.forgetKey();
      connector.poke();
    },
    /** The market part of the state of Settings: null unless the active scene is given the prices. */
    settingsView: (scene) =>
      hasQuotesGrant(manifestOf(scene))
        ? settings.view(connector.unknown(), connector.health())
        : null,
    /** The handlers of the three channels of Settings (ipc-channels.js): the answer says what was done, with the state as it is now. */
    handlers: {
      'settings-window:market-key': async (_event, id, secret) => {
        const result = await settings.saveKey(id, secret);
        return { ...result, state: settingsState() };
      },
      'settings-window:market-key-remove': () => {
        const result = settings.removeKey();
        return { ...result, state: settingsState() };
      },
      'settings-window:market-change': (_event, change) => {
        const result = settings.change(change);
        return { ...result, state: settingsState() };
      },
    },
  };
}
