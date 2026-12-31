import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { launch } from './helpers.js';

// The Settings window (v0.3 V5, docs/platform/01 section 11.1): a host page with a bridge of its own. A change applies
// at once and is saved; the tray holds none of these settings (DEC-244); a change made from the tray shows in the window;
// a second request focuses the one window; Escape closes it.
const settingsWindows = (run) =>
  run.app.evaluate(
    ({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().filter((w) => w.getTitle() === 'Settings').length,
  );

async function openSettings(run) {
  const opened = run.app.waitForEvent('window');
  await run.app.evaluate(() => globalThis.__desktop2Test.settings());
  const page = await opened;
  await page.waitForLoadState('domcontentloaded');
  await expect(page.locator('h1')).toHaveText('General');
  return page;
}

const savedSettings = (run) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(run.dir, 'settings.json'), 'utf8'));
  } catch {
    return {}; // nothing saved yet
  }
};

test('a change in the window applies at once and is saved, and the tray holds no setting', async () => {
  const run = await launch();
  try {
    const page = await openSettings(run);
    const sound = page.getByLabel('Sound');
    await expect(sound).toBeChecked();
    // Window mode: Always on top is here; "When the desktop is covered" is for the desktop mode only.
    await expect(page.getByLabel('Always on top')).not.toBeChecked();
    await expect(page.getByText('When the desktop is covered')).toHaveCount(0);

    await sound.uncheck();
    await expect(sound).not.toBeChecked();
    await expect.poll(() => savedSettings(run).sound).toBe(false);

    await page.getByLabel('Always on top').check();
    await expect.poll(() => savedSettings(run).alwaysOnTop).toBe(true);

    // Neither is in the tray menu (Always on top is in the Window menu of the macOS menu bar, built on the Mac only).
    const items = await run.app.evaluate(async () =>
      (await globalThis.__desktop2Test.menuTemplate())
        .filter((item) => item.label === 'Sound' || item.label === 'Always on top')
        .map((item) => item.label),
    );
    expect(items).toEqual([]);
  } finally {
    await run.close();
  }
});

test('every on or off setting is a switch', async () => {
  const run = await launch();
  try {
    const page = await openSettings(run);
    for (const name of ['General', 'This scene', 'Time and weather', 'Updates']) {
      await page.getByRole('button', { name, exact: true }).click();
      await expect(page.getByRole('switch').first()).toBeVisible();
      await expect(page.locator('#content input[type=checkbox]:not([role=switch])')).toHaveCount(0);
    }
  } finally {
    await run.close();
  }
});

test('a change in the tray shows in the open window', async () => {
  const run = await launch();
  try {
    const page = await openSettings(run);
    await expect(page.getByLabel('Always on top')).toBeVisible(); // window mode
    await run.app.evaluate(async () => {
      const items = await globalThis.__desktop2Test.menuTemplate();
      items.find((item) => item.label === 'Show on desktop').click();
    });
    await expect(page.getByText('When the desktop is covered')).toBeVisible();
    await expect(page.getByLabel('Always on top')).toHaveCount(0);
  } finally {
    await run.close();
  }
});

test('a second request focuses the one window, and Escape closes it', async () => {
  // Active on purpose: focusing is what this test is about, which a quiet run (the default on the owner's machine) skips.
  const run = await launch({ env: { DESKTOP2_TEST_QUIET: '0' } });
  try {
    const page = await openSettings(run);
    await run.app.evaluate(() => globalThis.__desktop2Test.settings());
    await run.app.evaluate(() => globalThis.__desktop2Test.settings());
    expect(await settingsWindows(run)).toBe(1);

    const closed = page.waitForEvent('close');
    await run.app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Settings');
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    });
    await closed;
    await expect.poll(() => settingsWindows(run)).toBe(0);

    // It is made again on the next request (and nothing is kept while it is shut).
    const again = run.app.waitForEvent('window');
    await run.app.evaluate(() => globalThis.__desktop2Test.settings());
    await again;
    expect(await settingsWindows(run)).toBe(1);
  } finally {
    await run.close();
  }
});

test('the sections: Updates checks now, Privacy and About lists what leaves and copies diagnostics', async () => {
  const server = http.createServer((_request, response) => response.end('version: 9.9.9\n'));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/latest.yml`;
  const run = await launch({
    env: { DESKTOP2_UPDATE_URL: url, DESKTOP2_UPDATE_DELAY_MS: '600000' },
  });
  try {
    const page = await openSettings(run);
    await page.getByRole('button', { name: 'Updates' }).click();
    await expect(page.locator('h1')).toHaveText('Updates');
    await expect(page.getByLabel('Tell me about updates')).toBeChecked();
    await page.getByRole('button', { name: 'Check now' }).click();
    await expect(page.getByRole('status')).toContainText('Version 9.9.9 is available.');
    await expect(
      page.getByRole('button', { name: 'Open the download page' }).first(),
    ).toBeVisible();

    await page.getByLabel('Tell me about updates').uncheck();
    await expect.poll(() => savedSettings(run).updateCheck).toBe(false);

    await page.getByRole('button', { name: 'Privacy and About' }).click();
    await expect(page.locator('h1')).toHaveText('Privacy and About');
    // A short list (DEC-116): the place for the weather, the guess of the city, the market board and the daily count; the
    // rest is in PRIVACY.md.
    await expect(page.locator('tbody tr')).toHaveCount(4);
    await expect(page.locator('body')).toContainText('No account, no ads');
    await expect(page.locator('table')).not.toContainText(
      /error report|version number|letters you type/i,
    );
    await page.getByRole('button', { name: 'Copy diagnostics' }).click();
    await expect(page.getByRole('status')).toHaveText('Copied to the clipboard.');
    expect(await run.app.evaluate(({ clipboard }) => clipboard.readText())).toContain('2ndDesktop');

    const report = run.app.waitForEvent('window');
    await page.getByRole('button', { name: 'Send error report...' }).click();
    const reportPage = await report;
    await reportPage.waitForLoadState('domcontentloaded');
    await expect(reportPage.locator('h1')).toHaveText('Send error report');
  } finally {
    await run.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('"Check now" is one request at a time, however often it is pressed', async () => {
  let requests = 0;
  const server = http.createServer((_request, response) => {
    requests += 1;
    setTimeout(() => response.end('version: 9.9.9\n'), 400);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/latest.yml`;
  const run = await launch({
    env: { DESKTOP2_UPDATE_URL: url, DESKTOP2_UPDATE_DELAY_MS: '600000' },
  });
  try {
    const page = await openSettings(run);
    await page.getByRole('button', { name: 'Updates' }).click();
    const check = page.getByRole('button', { name: 'Check now' });
    await check.dblclick();
    // The button that is drawn while the check is out is disabled (the new one, not a discarded old one).
    await expect(check).toBeDisabled();
    await expect(page.getByRole('status')).toContainText('Version 9.9.9 is available.');
    await expect(check).toBeEnabled();
    expect(requests).toBe(1);
    // The main process does not rely on the page: two calls at once are one request and the same answer.
    const answers = await page.evaluate(() =>
      Promise.all([window.desktop2Settings.checkNow(), window.desktop2Settings.checkNow()]),
    );
    expect(answers[0]).toEqual(answers[1]);
    expect(requests).toBe(2);
  } finally {
    await run.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('the header stays while the section scrolls under it, also from the keyboard', async () => {
  const run = await launch();
  try {
    const page = await openSettings(run);
    await page.getByRole('button', { name: 'Privacy and About' }).click();
    await expect(page.locator('h1')).toHaveText('Privacy and About');
    const content = page.locator('#content');
    await expect(content).toBeFocused();
    const top = () => page.locator('h1').evaluate((node) => node.getBoundingClientRect().top);
    const before = await top();
    await page.keyboard.press('End');
    await expect.poll(() => content.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    expect(await top()).toBe(before);
  } finally {
    await run.close();
  }
});

test('the Settings page may open no connection: its policy says connect-src none', async () => {
  const run = await launch();
  try {
    const page = await openSettings(run);
    const policy = await page.evaluate(
      () => document.querySelector('meta[http-equiv="Content-Security-Policy"]').content,
    );
    expect(policy).toContain("connect-src 'none'");
    expect(policy).not.toContain('__CONNECT_SRC__');
  } finally {
    await run.close();
  }
});

test('the page can ask for nothing but its own few things', async () => {
  const run = await launch();
  try {
    const page = await openSettings(run);
    expect(await page.evaluate(() => typeof window.desktop2)).toBe('undefined');
    expect(await page.evaluate(() => Object.keys(window.desktop2Settings).sort())).toEqual([
      'changeMarket',
      'checkNow',
      'chooseCity',
      'close',
      'copyDiagnostics',
      'escapeIsMine',
      'getState',
      'guessCity',
      'onState',
      'openDownloadPage',
      'openOpenMeteo',
      'removeMarketKey',
      'resetSceneOptions',
      'saveMarketKey',
      'searchCity',
      'sendErrorReport',
      'set',
      'setSceneOption',
    ]);
    // A key that is not a setting of this window changes nothing and gets the state back.
    const before = savedSettings(run);
    await page.evaluate(() => window.desktop2Settings.set('activeScene', 'farmhouse'));
    await page.evaluate(() => window.desktop2Settings.set('sound', 'no'));
    await page.evaluate(() => window.desktop2Settings.set('whenCovered', 'sometimes'));
    expect(savedSettings(run)).toEqual(before);
    // A word of the choice "When the desktop is covered" is saved.
    await page.evaluate(() => window.desktop2Settings.set('whenCovered', 'auto'));
    await expect.poll(() => savedSettings(run).whenCovered).toBe('auto');
    // No request leaves the page.
    const blocked = await page.evaluate(() =>
      fetch('https://example.org/').then(
        () => false,
        () => true,
      ),
    );
    expect(blocked).toBe(true);
  } finally {
    await run.close();
  }
});
