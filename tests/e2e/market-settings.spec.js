import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';
import { startMarketStub } from './market-stub.js';

// The key and the holdings of the market board in Settings, "This scene" (DEC-249), against the stub server. The rules of
// each change are tests/host/market-settings.test.js; here it is the window, the bridge and the board's page.

const ID = 'PKTESTKEYID1234';
const SECRET = 'testSecret0123456789abcdef';

async function openScene(run) {
  const opened = run.app.waitForEvent('window');
  await run.app.evaluate(() => globalThis.__desktop2Test.settings());
  const page = await opened;
  await page.getByRole('button', { name: 'This scene' }).click();
  await expect(page.locator('h1')).toHaveText('This scene');
  return page;
}

const read = (dir, name) => {
  try {
    return fs.readFileSync(path.join(dir, name), 'utf8');
  } catch {
    return '';
  }
};

test('the key is saved encrypted and the holdings are what the board is given', async () => {
  const stub = await startMarketStub();
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'market' }));
  const run = await launch({ dataDir: dir, env: { DESKTOP2_MARKET_URL: stub.url } });
  const given = () => run.page.evaluate(() => window.desktop2.getQuotes());
  try {
    const page = await openScene(run);

    // A key that is refused is not saved, and what was typed stays to be put right.
    stub.refuse = true;
    await page.getByLabel('Key ID').fill(ID);
    await page.getByLabel('Secret').fill(SECRET);
    await page.getByRole('button', { name: 'Save and test' }).click();
    await expect(page.getByRole('status').first()).toContainText('Nothing was saved');
    await expect(page.getByLabel('Secret')).toHaveValue(SECRET);
    expect(read(dir, 'market-key.json')).toBe('');

    stub.refuse = false;
    await page.getByRole('button', { name: 'Save and test' }).click();
    // The first prices have come: the key's line says so, with the time of them or the day of the close.
    await expect(
      page.getByText(/^Connected · (updated \d\d:\d\d ET|\w+ \d+ close)$/),
    ).toBeVisible();

    // The minute that passes changes the words alone: a section drawn again would close an open list.
    const remove = page.getByRole('button', { name: 'Remove key' });
    await remove.evaluate((node) => (node.dataset.kept = '1'));
    const later = await page.evaluate(() => window.desktop2Settings.getState());
    later.market.key.updated = { open: true, time: '03:33', day: 'Dec 31' };
    await run.app.evaluate(({ BrowserWindow }, state) => {
      const all = BrowserWindow.getAllWindows();
      const win = all.find((w) => w.webContents.getURL().includes('settings.html'));
      win.webContents.send('settings-window:changed', state);
    }, later);
    await expect(page.getByText('Connected · updated 03:33 ET')).toBeVisible();
    await expect(remove).toHaveAttribute('data-kept', '1');
    await expect(page.getByLabel('Secret')).toHaveCount(0);
    const file = read(dir, 'market-key.json');
    expect(file).not.toBe('');
    expect(file).not.toContain(ID);
    expect(file).not.toContain(SECRET);

    // Enter after the symbol goes on to the shares, and says nothing is wrong.
    await page.getByLabel('Symbol', { exact: true }).fill('msft');
    await page.getByLabel('Symbol', { exact: true }).press('Enter');
    await expect(page.getByLabel('Shares', { exact: true })).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: 'Shares are' })).toHaveCount(0);
    await page.getByLabel('Shares', { exact: true }).fill('15.05');
    await page.getByLabel('Shares', { exact: true }).press('Enter');
    await expect(page.getByLabel('Shares of MSFT')).toHaveValue('15.05');
    for (const [name, count] of [
      ['SMH', '55'],
      ['ZZZZ', '1'],
    ]) {
      await page.getByLabel('Symbol', { exact: true }).fill(name);
      await page.getByLabel('Shares', { exact: true }).fill(count);
      await page.getByRole('button', { name: 'Add', exact: true }).click();
      await expect(page.getByLabel(`Shares of ${name}`)).toHaveValue(count);
    }
    await page.getByLabel('SMH is a favourite').check();

    // Saved without Enter: leaving the box is enough.
    await page.getByLabel('Shares of MSFT').fill('20');
    await page.getByLabel('Symbol', { exact: true }).focus();
    await expect
      .poll(async () => (await given())?.holdings)
      .toEqual([
        { symbol: 'MSFT', shares: 20, favourite: false },
        { symbol: 'SMH', shares: 55, favourite: true },
        { symbol: 'ZZZZ', shares: 1, favourite: false },
      ]);
    // The stub does not know a symbol that starts with ZZ; it answers without it, and the row says so.
    expect(Object.keys((await given()).quotes.symbols)).not.toContain('ZZZZ');
    await expect(page.getByText('no prices found')).toHaveCount(1);

    // A removed row is offered back in its place, star and all.
    await page.getByRole('button', { name: 'Remove SMH' }).click();
    await expect(page.getByText('Removed SMH (55 shares).')).toBeVisible();
    await page.getByRole('button', { name: 'Undo removing SMH' }).click();
    await expect(page.getByLabel('SMH is a favourite')).toBeChecked();
    await expect(page.getByLabel('Shares of SMH')).toHaveValue('55');
    await expect(page.getByText('Removed SMH')).toHaveCount(0);

    await page.getByRole('button', { name: 'Remove ZZZZ' }).click();
    await expect(page.getByLabel('Shares of ZZZZ')).toHaveCount(0);
    await page.getByLabel('Reference 1').fill('');
    await page.getByLabel('Reference 1').press('Enter');
    await expect
      .poll(async () => (await given())?.references.map((r) => r.symbol))
      .toEqual(['ONEQ']);

    expect(JSON.parse(read(dir, 'market.json'))).toEqual({
      holdings: [
        { symbol: 'MSFT', shares: 20, favourite: false },
        { symbol: 'SMH', shares: 55, favourite: true },
      ],
      references: ['', 'ONEQ'],
    });
    // The settings the scene is handed hold neither, and the stub saw neither the typed key nor a share count.
    expect(read(dir, 'settings.json')).not.toMatch(/MSFT|PKTEST/);
    expect(stub.requests.every((request) => request.key === 'stub-key')).toBe(true);
    expect(read(dir, 'desktop-spike.log')).not.toMatch(/PKTEST|testSecret|MSFT/);

    // Alpaca stops taking the saved key: the open window says so by itself, and the key's group comes first.
    stub.refuse = true;
    await page.getByLabel('Symbol', { exact: true }).fill('KO');
    await page.getByLabel('Shares', { exact: true }).fill('1');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByText('Alpaca refuses the saved key.')).toBeVisible();
    await expect(page.locator('section.group').first()).toContainText('Alpaca key');

    await page.getByRole('button', { name: 'Remove key' }).click();
    await expect(page.getByLabel('Secret')).toBeVisible();
    expect(read(dir, 'market-key.json')).toBe('');
  } finally {
    await run.close();
    await stub.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('the window catches up while a box has the focus, and no click is lost', async () => {
  const stub = await startMarketStub();
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'market' }));
  const run = await launch({ dataDir: dir, env: { DESKTOP2_MARKET_URL: stub.url } });
  try {
    const page = await openScene(run);
    const symbol = page.getByLabel('Symbol', { exact: true });
    const add = async (name) => {
      await symbol.fill(name);
      await page.getByLabel('Shares', { exact: true }).fill('1');
      await page.getByLabel('Shares', { exact: true }).press('Enter');
      await expect(page.getByLabel(`Shares of ${name}`)).toHaveValue('1');
      await expect(symbol).toBeFocused();
    };
    await add('MSFT');
    // The focus is back in the empty Symbol box, and the prices that miss the symbol arrive later.
    await add('ZZZQ');
    await expect(page.getByText('no prices found')).toHaveCount(1);
    await expect(symbol).toBeFocused();

    // A reference that was typed is saved by the press on "Remove", and the click still lands.
    const first = page.getByLabel('Reference 1');
    await first.fill('qqq');
    await page.getByRole('button', { name: 'Remove MSFT' }).click({ delay: 150 });
    await expect(page.getByLabel('Shares of MSFT')).toHaveCount(0);
    await expect(first).toHaveValue('QQQ');

    // Tab selects the next box's symbol, and it stays selected when the section is drawn again: typing replaces it.
    await first.fill('spy');
    await first.press('Tab');
    await expect(first).toHaveValue('SPY');
    const second = page.getByLabel('Reference 2');
    await expect(second).toBeFocused();
    await page.keyboard.type('vt');
    await page.keyboard.press('Enter');
    await expect(second).toHaveValue('VT');
  } finally {
    await run.close();
    await stub.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

/** This scene of the market board, with these holdings saved before the start. */
async function withHoldings(symbols, check) {
  const stub = await startMarketStub();
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'market' }));
  const holdings = symbols.map((symbol) => ({ symbol, shares: 1 }));
  fs.writeFileSync(path.join(dir, 'market.json'), JSON.stringify({ holdings }));
  const run = await launch({ dataDir: dir, env: { DESKTOP2_MARKET_URL: stub.url } });
  try {
    await check(await openScene(run));
  } finally {
    await run.close();
    await stub.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

const addOne = async (page, symbol) => {
  await page.getByLabel('Symbol', { exact: true }).fill(symbol);
  await page.getByLabel('Shares', { exact: true }).fill('1');
  await page.getByLabel('Shares', { exact: true }).press('Enter');
};

test('the answer to the key is in view, though the group moves', async () => {
  const symbols = ['AMD', 'COST', 'JPM', 'KO', 'MSFT', 'SMH', 'VT', 'VXUS'];
  await withHoldings(symbols, async (page) => {
    await page.getByLabel('Key ID').fill(ID);
    await page.getByLabel('Secret').fill(SECRET);
    await page.getByRole('button', { name: 'Save and test' }).click();
    await expect(page.getByText('Saved. Alpaca accepted the key.')).toBeInViewport();
    await page.getByRole('button', { name: 'Remove key' }).click();
    await expect(page.getByText('The key is removed.')).toBeInViewport();
  });
});

test('a removal leaves the rows under the pointer alone', async () => {
  await withHoldings(['AMD', 'COST', 'JPM', 'KO'], async (page) => {
    // A refusal stands above the list; it goes with the next change, and the rows move up.
    await addOne(page, 'ko');
    await expect(page.getByText('already in the list')).toBeVisible();
    const box = await page.getByRole('button', { name: 'Remove AMD' }).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByText('Removed AMD (1 share).')).toBeVisible();
    // The second click of a slow double click.
    await page.mouse.down({ clickCount: 2 });
    await page.mouse.up({ clickCount: 2 });
    await page.waitForTimeout(300);
    await expect(page.getByLabel('Shares of COST')).toHaveCount(1);

    // Every removed row keeps its line, so the rows under a later removal stay where they are.
    const before = await page.getByRole('button', { name: 'Remove KO' }).boundingBox();
    await page.getByRole('button', { name: 'Remove JPM' }).click();
    await expect(page.getByText('Removed JPM')).toBeVisible();
    await expect(page.getByText('Removed AMD')).toBeVisible();
    expect(await page.getByRole('button', { name: 'Remove KO' }).boundingBox()).toEqual(before);

    // "Undo" leaves a keyboard user at the row that is back.
    await page.getByRole('button', { name: 'Undo removing AMD' }).press('Enter');
    await expect(page.getByLabel('AMD is a favourite')).toBeFocused();
    await expect(page.getByText('Removed JPM')).toBeVisible();

    await page.getByRole('button', { name: 'General' }).click();
    await page.getByRole('button', { name: 'This scene' }).click();
    await expect(page.getByLabel('Shares of AMD')).toHaveCount(1);
    await expect(page.getByText('Removed JPM')).toHaveCount(0);
  });
});

test('a refusal goes with the next good change', async () => {
  await withHoldings(['COST', 'KO'], async (page) => {
    await addOne(page, 'ko');
    await expect(page.getByText('already in the list')).toBeVisible();
    await page.getByLabel('Shares of COST').fill('9');
    await page.getByLabel('Shares of COST').press('Enter');
    await expect(page.getByText('already in the list')).toHaveCount(0);
  });
});

test('the rows are only there for the market board', async () => {
  const run = await launch();
  try {
    const opened = run.app.waitForEvent('window');
    await run.app.evaluate(() => globalThis.__desktop2Test.settings());
    const page = await opened;
    await page.getByRole('button', { name: 'This scene' }).click();
    await expect(page.getByRole('button', { name: 'Reset to defaults' })).toBeVisible();
    await expect(page.getByText('Connect Alpaca')).toHaveCount(0);
  } finally {
    await run.close();
  }
});
