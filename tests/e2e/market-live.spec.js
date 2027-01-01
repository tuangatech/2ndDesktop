import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';
import { startMarketStub } from './market-stub.js';

// The market connector in the app (DEC-249), against the stub server: what the page of the market board is given, and that
// no other scene's page is given it or causes a request. The connector's own rules are tests/host/market-connector.test.js.

const dataDir = (scene) => {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: scene }));
  fs.writeFileSync(
    path.join(dir, 'market.json'),
    JSON.stringify({ holdings: [{ symbol: 'MSFT', shares: 15.05, favourite: true }] }),
  );
  return dir;
};

const quotes = (run) => run.page.evaluate(() => window.desktop2.getQuotes());

test.describe('the market connector', () => {
  let stub;
  test.beforeAll(async () => (stub = await startMarketStub()));
  test.afterAll(() => stub.close());
  test.beforeEach(() => stub.requests.splice(0));

  test('gives the market board the prices with the holdings', async () => {
    const run = await launch({
      dataDir: dataDir('market'),
      env: { DESKTOP2_MARKET_URL: stub.url },
    });
    try {
      await expect.poll(async () => (await quotes(run))?.quotes ?? null).not.toBeNull();
      const given = await quotes(run);
      expect(given.keySaved).toBe(true);
      expect(given.holdings).toEqual([{ symbol: 'MSFT', shares: 15.05, favourite: true }]);
      expect(given.references.map((r) => r.symbol)).toEqual(['VOO', 'ONEQ']);
      expect(Object.keys(given.quotes.symbols).sort()).toEqual(['MSFT', 'ONEQ', 'VOO']);
      for (const quote of Object.values(given.quotes.symbols)) {
        expect(quote.daily).toHaveLength(given.quotes.dates.length);
      }
      // Only the symbols leave the computer, with the key in a header.
      expect(stub.requests.every((request) => request.key === 'stub-key')).toBe(true);
      expect(stub.requests.map((request) => request.symbols).join()).not.toContain('15.05');
      expect(stub.requests.map((request) => request.path)).toContain('/v2/stocks/bars');
      // The board draws it: one tile, no sample.
      const texts = () => run.page.evaluate(() => window.__scene.fishtank.debug.texts());
      await expect
        .poll(async () => (await texts()).join('|'))
        .toMatch(/Market (open|closed) .*Alpaca/);
      const shown = await texts();
      expect(shown).toContain('MSFT');
      expect(shown).not.toContain('TSLA');
      expect(shown.join()).not.toMatch(/sample/i);
      // The tray menu says nothing of the board: it has no status line.
      const menu = await run.app.evaluate(async () =>
        (await globalThis.__desktop2Test.menuTemplate()).map((item) => item.label ?? ''),
      );
      expect(menu).toContain('Market board'); // the scene in the list
      expect(menu.filter((label) => label.startsWith('Market board:'))).toEqual([]);
    } finally {
      await run.close();
    }
  });

  test('tells the board when Alpaca refuses the key, instead of waiting for prices', async () => {
    stub.refuse = true;
    const run = await launch({
      dataDir: dataDir('market'),
      env: { DESKTOP2_MARKET_URL: stub.url },
    });
    try {
      await expect.poll(async () => (await quotes(run))?.keyRefused).toBe(true);
      const texts = () => run.page.evaluate(() => window.__scene.fishtank.debug.texts());
      await expect
        .poll(async () => (await texts()).join('|'))
        .toContain('Alpaca refuses the saved key');
    } finally {
      stub.refuse = false;
      await run.close();
    }
  });

  test('asks nothing and gives nothing while another scene is shown', async () => {
    const run = await launch({
      dataDir: dataDir('fishtank'),
      env: { DESKTOP2_MARKET_URL: stub.url },
    });
    try {
      expect(await quotes(run)).toBeNull();
      expect(stub.requests).toEqual([]);
    } finally {
      await run.close();
    }
  });
});
