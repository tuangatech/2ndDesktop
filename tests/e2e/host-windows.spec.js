import { expect, test } from '@playwright/test';
import { launch } from './helpers.js';

// The one helper that opens every host window (app/main/host-windows.js): About is the first window on it. The
// focus part of the helper (raising the app, giving the front back) is macOS in desktop mode and is checked by hand
// on the Mac; here the single instance and Escape are checked on every system, through the hook that exists only
// when DESKTOP2_TEST=1 (the tray and the macOS menu call the same function).
const aboutWindows = (run) =>
  run.app.evaluate(
    ({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().filter((w) => w.getTitle().startsWith('About')).length,
  );

test('About opens one window, a second request brings it forward, and Escape closes it', async () => {
  // Active on purpose: bringing a window forward is the focus path, which a quiet run (the default on the owner's machine) skips.
  const run = await launch({ env: { DESKTOP2_TEST_QUIET: '0' } });
  try {
    const opened = run.app.waitForEvent('window');
    await run.app.evaluate(() => globalThis.__desktop2Test.about());
    const about = await opened;
    await about.waitForLoadState('domcontentloaded');
    await expect(about.locator('h1')).toHaveText('2ndDesktop');
    // The credit of the weather data (CC BY 4.0) and what live weather sends are said here too (docs/platform/02 section 11).
    await expect(about.locator('body')).toContainText('Weather data by Open-Meteo.com');
    await expect(about.locator('body')).toContainText('rounded to about 11 km');
    await expect
      .poll(() =>
        run.app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows().some(
            (w) => w.getTitle().startsWith('About') && w.isVisible(),
          ),
        ),
      )
      .toBe(true);

    await run.app.evaluate(() => globalThis.__desktop2Test.about());
    await run.app.evaluate(() => globalThis.__desktop2Test.about());
    expect(await aboutWindows(run)).toBe(1);

    const closed = about.waitForEvent('close');
    // Playwright's own key press goes round Electron's input hook, so the key is sent from the main process.
    await run.app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.getTitle().startsWith('About'));
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    });
    await closed;
    // A slow CI runner needs longer than the default 5 seconds for the window to be gone (PR 135, 2026-11-30).
    await expect.poll(() => aboutWindows(run), { timeout: 20_000 }).toBe(0);

    // After it was closed, a new request makes a new window.
    const again = run.app.waitForEvent('window');
    await run.app.evaluate(() => globalThis.__desktop2Test.about());
    await again;
    expect(await aboutWindows(run)).toBe(1);
  } finally {
    await run.close();
  }
});

test('About and the error report go nowhere else', async () => {
  const run = await launch();
  try {
    for (const [hook, title] of [
      ['about', 'About'],
      ['errorReport', 'Send error report'],
    ]) {
      const opened = run.app.waitForEvent('window');
      await run.app.evaluate((_, hook) => globalThis.__desktop2Test[hook](), hook);
      const page = await opened;
      await page.waitForLoadState('domcontentloaded');
      // Listens after the window's own rule, so it sees what that rule did with the navigation.
      await run.app.evaluate(({ BrowserWindow }, title) => {
        const win = BrowserWindow.getAllWindows().find((w) => w.getTitle().startsWith(title));
        win.webContents.on('will-navigate', (event) => {
          globalThis.stopped = event.defaultPrevented;
        });
        globalThis.stopped = null;
      }, title);
      await page.evaluate(() => {
        location.href = 'https://example.invalid/';
      });
      await expect.poll(() => run.app.evaluate(() => globalThis.stopped)).toBe(true);
    }
  } finally {
    await run.close();
  }
});
