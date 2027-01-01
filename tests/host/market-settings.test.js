// The market board's part of Settings (DEC-249): the encrypted key, the changes of the holdings and what the window is told.
// safeStorage is a stand-in that only turns the bytes around, which is enough to see that the key is not written as typed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeStored, readStored } from '../../app/main/market/holdings.js';
import { checkKey, createKeyStore, KEY_FILE } from '../../app/main/market/key-store.js';
import { createMarketSettings } from '../../app/main/market/settings.js';

const turned = (bytes) => Buffer.from(bytes.map((byte) => byte ^ 0x5a));
const fakeStorage = (available = true) => ({
  isEncryptionAvailable: () => available,
  encryptString: vi.fn((text) => turned(Buffer.from(text))),
  decryptString: vi.fn((bytes) => turned(bytes).toString()),
});

const ID = 'PKTESTKEYID1234';
const SECRET = 'testSecret/0123456789+abcdef';

let dir;
beforeEach(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'market-'))));
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const onDisk = () =>
  fs
    .readdirSync(dir)
    .map((name) => fs.readFileSync(path.join(dir, name), 'utf8'))
    .join('\n');

describe('the key', () => {
  it('has two parts that can go in a header', () => {
    expect(checkKey(` ${ID}\n`, SECRET)).toEqual({ id: ID, secret: SECRET });
    expect(checkKey(ID, '')).toBeNull();
    expect(checkKey(ID, 'two words here')).toBeNull();
    expect(checkKey(ID, 'line\nbreak-inside')).toBeNull();
    expect(checkKey(ID, 'zero\u200bwidth-space')).toBeNull();
    expect(checkKey(undefined, SECRET)).toBeNull();
  });

  it('is written encrypted, read back, and removed with every copy', () => {
    const storage = fakeStorage();
    const store = createKeyStore({ dir, safeStorage: storage });
    expect(store.saved()).toBe(false);
    expect(store.read()).toBeNull();
    expect(storage.decryptString).not.toHaveBeenCalled(); // with no file the Keychain is not asked

    expect(store.save({ id: ID, secret: SECRET })).toBe(true);
    expect(store.save({ id: `${ID}B`, secret: SECRET })).toBe(true);
    expect(fs.readdirSync(dir)).toEqual([KEY_FILE]); // no backup keeps the key before
    expect(onDisk()).not.toContain(ID);
    expect(onDisk()).not.toContain(SECRET);
    expect(createKeyStore({ dir, safeStorage: storage }).read()).toEqual({
      id: `${ID}B`,
      secret: SECRET,
    });

    expect(store.remove()).toBe(true);
    expect(fs.readdirSync(dir)).toEqual([]);
    expect(store.read()).toBeNull();
  });

  it('is never written when it cannot be encrypted', () => {
    const store = createKeyStore({ dir, safeStorage: fakeStorage(false) });
    expect(store.save({ id: ID, secret: SECRET })).toBe(false);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('lets go of the key in memory and reads the file again when it is asked for', () => {
    const storage = fakeStorage();
    const store = createKeyStore({ dir, safeStorage: storage });
    store.save({ id: ID, secret: SECRET });
    expect(store.read()).toEqual({ id: ID, secret: SECRET });
    expect(store.read()).toEqual({ id: ID, secret: SECRET });
    expect(storage.decryptString).not.toHaveBeenCalled(); // saved now: still in memory

    store.forget();
    expect(storage.decryptString).not.toHaveBeenCalled(); // letting go asks nothing of the Keychain
    expect(store.read()).toEqual({ id: ID, secret: SECRET });
    expect(store.read()).toEqual({ id: ID, secret: SECRET });
    expect(storage.decryptString).toHaveBeenCalledTimes(1); // one read, then kept again
    expect(store.saved()).toBe(true); // the file stays

    store.remove();
    store.forget();
    expect(store.read()).toBeNull();
  });

  it('tells whether a key could be read without reading it', () => {
    fs.writeFileSync(path.join(dir, KEY_FILE), '{"data":"bm90IGEga2V5"}');
    const storage = fakeStorage();
    const store = createKeyStore({ dir, safeStorage: storage });
    expect(store.readable()).toBe(true); // nothing has shown otherwise yet
    expect(storage.decryptString).not.toHaveBeenCalled();
    expect(store.read()).toBeNull();
    expect(store.readable()).toBe(false);
    store.forget();
    expect(store.readable()).toBe(false); // what the last read found stays, with no new read
    expect(store.save({ id: ID, secret: SECRET })).toBe(true);
    expect(store.readable()).toBe(true);
  });

  it('says in fixed words that a saved key cannot be read', () => {
    fs.writeFileSync(path.join(dir, KEY_FILE), '{"data":"bm90IGEga2V5"}');
    const log = vi.fn();
    const store = createKeyStore({ dir, safeStorage: fakeStorage(), log });
    expect(store.saved()).toBe(true);
    expect(store.read()).toBeNull();
    expect(store.read()).toBeNull();
    expect(log.mock.calls).toEqual([['market: the saved key cannot be read']]);
  });
});

describe('a change of the holdings', () => {
  const start = () => ({ holdings: [], references: ['VOO', 'ONEQ'] });
  const apply = (stored, change) => changeStored(stored, change).stored;
  const add = (stored, symbol, shares = '1') => apply(stored, { action: 'add', symbol, shares });
  const many = (count) =>
    Array.from({ length: count }, (_, i) => `S${String(i).padStart(2, '0')}`).reduce(
      (stored, symbol) => add(stored, symbol),
      start(),
    );

  it('adds, changes and removes rows, from A to Z', () => {
    let stored = add(add(start(), 'smh', '55'), ' msft ', '15.05');
    expect(stored.holdings).toEqual([
      { symbol: 'MSFT', shares: 15.05, favourite: false },
      { symbol: 'SMH', shares: 55, favourite: false },
    ]);
    stored = apply(stored, { action: 'shares', symbol: 'SMH', shares: '.5' });
    stored = apply(stored, { action: 'favourite', symbol: 'SMH', on: true });
    expect(stored.holdings[1]).toEqual({ symbol: 'SMH', shares: 0.5, favourite: true });
    expect(apply(stored, { action: 'remove', symbol: 'MSFT' }).holdings).toHaveLength(1);
  });

  it('refuses what does not fit, with why, and changes nothing', () => {
    const stored = add(start(), 'MSFT');
    for (const [change, why] of [
      [{ action: 'add', symbol: 'no good', shares: '1' }, /symbol/],
      [{ action: 'add', symbol: 'MSFT', shares: '1' }, /already/],
      [{ action: 'add', symbol: 'KO', shares: '-1' }, /above zero/],
      [{ action: 'add', symbol: 'KO', shares: '1,000' }, /above zero/],
      [{ action: 'shares', symbol: 'MSFT', shares: '0' }, /above zero/],
      // Shown as 1e-7, a count "Undo" could not hand back.
      [{ action: 'shares', symbol: 'MSFT', shares: '0.0000001' }, /above zero/],
      [{ action: 'reference', index: 0, symbol: '???' }, /symbol/],
      [{ action: 'reference', index: 1, symbol: 'voo' }, /other reference/],
      [{ action: 'remove', symbol: 'KO' }, /^$/],
      [{ action: 'other' }, /^$/],
      [null, /^$/],
    ]) {
      const result = changeStored(stored, change);
      expect(result.stored, JSON.stringify(change)).toBe(stored);
      expect(result.message).toMatch(why);
    }
  });

  it('holds 30 rows and 12 favourites', () => {
    let stored = many(30);
    expect(changeStored(stored, { action: 'add', symbol: 'KO', shares: '1' }).message).toMatch(
      /At most 30/,
    );
    for (const row of stored.holdings.slice(0, 12)) {
      stored = apply(stored, { action: 'favourite', symbol: row.symbol, on: true });
    }
    const one = { action: 'favourite', symbol: stored.holdings[12].symbol, on: true };
    expect(changeStored(stored, one).message).toMatch(/At most 12/);
  });

  it('empties and fills a reference box, and keeps the other in its place', () => {
    const emptied = apply(start(), { action: 'reference', index: 0, symbol: ' ' });
    expect(emptied.references).toEqual(['', 'ONEQ']);
    expect(apply(emptied, { action: 'reference', index: 0, symbol: 'qqq' }).references).toEqual([
      'QQQ',
      'ONEQ',
    ]);
  });

  // "Undo" after a removal asks for the row as it was.
  it('adds a row with its star, unless all the stars are taken', () => {
    const back = { action: 'add', symbol: 'KO', shares: 3, favourite: true };
    expect(apply(start(), back).holdings).toEqual([{ symbol: 'KO', shares: 3, favourite: true }]);

    let stored = many(12);
    for (const row of stored.holdings) {
      stored = apply(stored, { action: 'favourite', symbol: row.symbol, on: true });
    }
    expect(apply(stored, back).holdings[0]).toEqual({ symbol: 'KO', shares: 3, favourite: false });
  });
});

describe('the market board in Settings', () => {
  const answer = (status) => vi.fn(async () => new Response('[]', { status }));
  const make = ({ fetch = answer(200), stub = false } = {}) => {
    const onSymbols = vi.fn();
    const onHoldings = vi.fn();
    const settings = createMarketSettings({
      dir,
      safeStorage: fakeStorage(),
      fetch,
      stub,
      onSymbols,
      onHoldings,
    });
    return { settings, onSymbols, onHoldings, fetch };
  };
  const sent = (fetch) => fetch.mock.calls[0][1].headers['APCA-API-KEY-ID'];

  it('saves a key that Alpaca takes, and never tells it back', async () => {
    const { settings, onSymbols, fetch } = make();
    expect(settings.key()).toBeNull();
    expect(await settings.saveKey(ID, SECRET)).toEqual({
      ok: true,
      message: 'Saved. Alpaca accepted the key.',
    });
    expect(sent(fetch)).toBe(ID);
    expect(settings.key()).toEqual({ id: ID, secret: SECRET });
    expect(settings.keyState()).toEqual({ keySaved: true, keyUnreadable: false });
    expect(onSymbols).toHaveBeenCalledTimes(1);
    expect(onSymbols).toHaveBeenCalledWith({ newKey: true });
    expect(settings.view().key).toEqual({ saved: true, readable: true });
    expect(settings.view([], { refused: true }).key).toEqual({
      saved: true,
      readable: true,
      refused: true,
    });
    expect(JSON.stringify(settings.view())).not.toContain(SECRET);
    expect(JSON.stringify(settings.view())).not.toContain(ID);

    expect(settings.removeKey().ok).toBe(true);
    expect(settings.key()).toBeNull();
    expect(settings.keyState()).toEqual({ keySaved: false, keyUnreadable: false });
    // Nothing is said of a key that is not there.
    expect(settings.view([], { refused: true }).key).toEqual({ saved: false, readable: true });
  });

  it("lets go of the key with the scene's going, and Settings does not read it to say how it is", async () => {
    const storage = fakeStorage();
    const settings = createMarketSettings({
      dir,
      safeStorage: storage,
      fetch: answer(200),
      stub: false,
      onSymbols: vi.fn(),
      onHoldings: vi.fn(),
    });
    await settings.saveKey(ID, SECRET);
    settings.forgetKey();
    expect(settings.view().key).toEqual({ saved: true, readable: true });
    expect(storage.decryptString).not.toHaveBeenCalled();
    expect(settings.key()).toEqual({ id: ID, secret: SECRET }); // read again when the board is back
    expect(storage.decryptString).toHaveBeenCalledTimes(1);
  });

  it('tells the board that a key is saved which cannot be read', () => {
    fs.writeFileSync(path.join(dir, KEY_FILE), '{"data":"bm90IGEga2V5"}');
    const { settings } = make();
    expect(settings.keyState()).toEqual({ keySaved: false, keyUnreadable: true });
  });

  it('does not save a key that Alpaca refuses, or words that cannot be a key', async () => {
    const { settings, fetch } = make({ fetch: answer(401) });
    expect((await settings.saveKey(ID, SECRET)).message).toMatch(/refused.*Nothing was saved/);
    expect((await settings.saveKey('', SECRET)).ok).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('saves a key that cannot be tested', async () => {
    const fetch = vi.fn(async () => {
      throw new Error('net::ERR_INTERNET_DISCONNECTED');
    });
    const { settings } = make({ fetch });
    expect((await settings.saveKey(ID, SECRET)).message).toMatch(/could not be reached/);
    expect(settings.view().key.saved).toBe(true);
  });

  it('never sends a typed or saved key to the stub server', async () => {
    const { settings, fetch } = make({ stub: true });
    await settings.saveKey(ID, SECRET);
    expect(sent(fetch)).toBe('stub-key');
    expect(settings.key()).toEqual({ id: 'stub-key', secret: 'stub-secret' });
  });

  it('writes a change, and says whether the symbols changed', () => {
    const { settings, onSymbols, onHoldings } = make();
    expect(settings.change({ action: 'add', symbol: 'MSFT', shares: '2' }).ok).toBe(true);
    expect([onSymbols.mock.calls.length, onHoldings.mock.calls.length]).toEqual([1, 0]);
    settings.change({ action: 'shares', symbol: 'MSFT', shares: '3' });
    settings.change({ action: 'favourite', symbol: 'MSFT', on: true });
    expect([onSymbols.mock.calls.length, onHoldings.mock.calls.length]).toEqual([1, 2]);
    expect(settings.change({ action: 'remove', symbol: 'KO' })).toEqual({ ok: false, message: '' });

    expect(settings.board().holdings).toEqual([{ symbol: 'MSFT', shares: 3, favourite: true }]);
    expect(settings.symbols()).toEqual(['MSFT', 'VOO', 'ONEQ']);
    expect(readStored(dir).holdings).toEqual(settings.board().holdings);
  });

  it('marks a symbol the provider does not know', () => {
    const { settings } = make();
    settings.change({ action: 'add', symbol: 'ZZZZ', shares: '1' });
    const view = settings.view(['ZZZZ', 'ONEQ']);
    expect(view.holdings[0].unknown).toBe(true);
    expect(view.references).toEqual([
      { symbol: 'VOO', unknown: false },
      { symbol: 'ONEQ', unknown: true },
    ]);
  });
});
