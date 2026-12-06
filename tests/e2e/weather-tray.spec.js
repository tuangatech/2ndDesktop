import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// The tray item "Use live weather..." (v0.3, step 5b; DEC-111): it opens the Settings window at "Time and weather", where the
// City box and the switch are. There is no dialog of its own. No stub server: nothing here reaches the provider.
async function start() {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'farmhouse' }));
  const run = await launch({ dataDir: dir });
  return { run, dir };
}
const finish = async ({ run, dir }) => {
  await run.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};
const titles = ({ run }) =>
  run.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.getTitle()));
const chooseTrayItem = ({ run }) =>
  run.app.evaluate(async () => {
    const items = await globalThis.__desktop2Test.menuTemplate();
    items.find((item) => item.label === 'Use live weather...').click();
  });

test('the tray item opens Settings at "Time and weather", brings it forward again, and makes no dialog', async () => {
  const ctx = await start();
  try {
    const opened = ctx.run.app.waitForEvent('window');
    await chooseTrayItem(ctx);
    const page = await opened;
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toHaveText('Time and weather');
    await expect(page.locator('[data-key="liveWeather"]')).not.toBeChecked();
    await expect(page.locator('[data-key="city"]')).toBeVisible();
    expect(await titles(ctx)).not.toContain('Use live weather');

    // The window is open at another section: the item brings "Time and weather" forward, in the same window.
    await page.locator('[data-key="section-general"]').click();
    await expect(page.locator('h1')).toHaveText('General');
    await chooseTrayItem(ctx);
    await expect(page.locator('h1')).toHaveText('Time and weather');
    expect((await titles(ctx)).filter((title) => title === 'Settings')).toHaveLength(1);
  } finally {
    await finish(ctx);
  }
});
