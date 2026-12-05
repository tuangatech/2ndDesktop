import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// The section "This scene" of a scene that reads the world (the farm house) in the Settings window. The window is fixed, so
// the section must fit it: run at 100% display scale (CI) a longer line shows here.
async function start() {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'farmhouse' }));
  const run = await launch({ dataDir: dir });
  const opened = run.app.waitForEvent('window');
  await run.app.evaluate(() => globalThis.__desktop2Test.settings());
  const settings = await opened;
  await settings.waitForLoadState('domcontentloaded');
  await settings.getByRole('button', { name: 'This scene' }).click();
  await expect(settings.locator('h1')).toHaveText('This scene');
  return { run, dir, settings };
}

test('the farm house section has its option and "Reset to defaults", and fits the window without a scroll', async () => {
  const { run, dir, settings } = await start();
  try {
    await expect(settings.locator('[data-key="opt-seasons-calendar"]')).toBeChecked();
    await expect(settings.locator('[data-key="scene-reset"]')).toBeVisible();
    const scrolls = await settings.evaluate(() =>
      [...document.querySelectorAll('*')].some(
        (node) =>
          node.scrollHeight > node.clientHeight + 1 &&
          ['auto', 'scroll'].includes(getComputedStyle(node).overflowY),
      ),
    );
    expect(scrolls).toBe(false);
  } finally {
    await run.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
