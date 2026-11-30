import { expect, test } from '@playwright/test';
import os from 'node:os';
import { launch } from './helpers.js';

// "Send error report..." (v0.3 V3b): a host window that shows the exact text and lets the player copy it or open a
// pre-filled GitHub issue. The browser is not opened in a test run (the address is recorded), and nothing is sent.
const reportWindows = (run) =>
  run.app.evaluate(
    ({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().filter((w) => w.getTitle() === 'Send error report').length,
  );

async function openReport(run) {
  const opened = run.app.waitForEvent('window');
  await run.app.evaluate(() => globalThis.__desktop2Test.errorReport());
  const report = await opened;
  await report.waitForLoadState('domcontentloaded');
  await expect(report.locator('#report')).toHaveValue(/2ndDesktop error report/);
  return report;
}

test('the report window shows the text, which follows what the player types', async () => {
  const run = await launch();
  try {
    const report = await openReport(run);
    const text = await report.locator('#report').inputValue();
    expect(text).toMatch(/^Version: \d+\.\d+\.\d+/m);
    expect(text).toContain('What happened:\n(not written)');
    expect(text).toMatch(/Scene: .*\(fishtank\)/);
    expect(text).toContain('Recent log (');

    await report.locator('#what').fill('The fish froze when I clicked.');
    await expect(report.locator('#report')).toHaveValue(
      /What happened:\nThe fish froze when I clicked\.\n/,
    );
    // It says what it is, and the warning that an issue is public.
    await expect(report.locator('body')).toContainText('visible to everyone');
    // The support line for a player with no GitHub account (DEC-97), and the click copies the address.
    await expect(report.locator('#address')).toHaveText(/@/);
    await report.locator('#address').click();
    await expect(report.locator('#note')).toHaveText('Address copied.');
    expect(await run.app.evaluate(({ clipboard }) => clipboard.readText())).toMatch(/^\S+@\S+$/);
    // The home folder is not in the text the window shows.
    const shown = await report.locator('#report').inputValue();
    expect(shown).not.toContain(os.homedir());
  } finally {
    await run.close();
  }
});

test('Copy report puts the text on the clipboard, and Open GitHub issue opens a github.com form with the short facts', async () => {
  const run = await launch();
  try {
    const report = await openReport(run);
    await report.locator('#what').fill('It stopped.');
    await expect(report.locator('#report')).toHaveValue(/It stopped\./);
    const shown = await report.locator('#report').inputValue();

    await report.locator('#copy').click();
    await expect(report.locator('#note')).toHaveText('Copied.');
    const copied = await run.app.evaluate(({ clipboard }) => clipboard.readText());
    expect(copied).toBe(shown);

    await run.app.evaluate(({ clipboard }) => clipboard.writeText('something else'));
    await report.locator('#issue').click();
    await expect(report.locator('#note')).toContainText('on your clipboard');
    // The whole report is on the clipboard again, to be pasted into the form.
    expect(await run.app.evaluate(({ clipboard }) => clipboard.readText())).toBe(shown);

    const urls = await run.app.evaluate(() => globalThis.__desktop2Test.openedUrls());
    expect(urls).toHaveLength(1);
    const url = new URL(urls[0]);
    expect(`${url.origin}${url.pathname}`).toBe(
      'https://github.com/tuangatech/2ndDesktop/issues/new',
    );
    expect(url.searchParams.get('template')).toBe('error-report.yml');
    expect(url.searchParams.get('what-happened')).toBe('It stopped.');
    expect(url.searchParams.get('version')).toMatch(/^\d+\.\d+\.\d+/);
    expect(url.searchParams.get('scene')).toMatch(/fishtank/);
    expect(urls[0].length).toBeLessThan(2000);
    // The log is never in the address.
    expect(urls[0]).not.toContain('Recent%20log');
  } finally {
    await run.close();
  }
});

test('Cancel closes the window, Escape does not, and a second request brings the same window forward', async () => {
  const run = await launch();
  try {
    const report = await openReport(run);
    await run.app.evaluate(() => globalThis.__desktop2Test.errorReport());
    await run.app.evaluate(() => globalThis.__desktop2Test.errorReport());
    expect(await reportWindows(run)).toBe(1);

    // A player who types a long account must not lose it to a stray Escape: only Cancel closes the window.
    await run.app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Send error report');
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    });
    await report.waitForTimeout(300);
    expect(await reportWindows(run)).toBe(1);

    const closed = report.waitForEvent('close');
    await report.locator('#cancel').click();
    await closed;
    await expect.poll(() => reportWindows(run), { timeout: 20_000 }).toBe(0);
    expect(await run.app.evaluate(() => globalThis.__desktop2Test.openedUrls())).toEqual([]);
  } finally {
    await run.close();
  }
});

test('the page cannot reach anything else: no network, no scene bridge', async () => {
  const run = await launch();
  try {
    const report = await openReport(run);
    expect(await report.evaluate(() => typeof window.desktop2)).toBe('undefined');
    expect(await report.evaluate(() => Object.keys(window.desktop2Report).sort())).toEqual([
      'build',
      'cancel',
      'copy',
      'copyAddress',
      'openIssue',
    ]);
    const blocked = await report.evaluate(() =>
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
