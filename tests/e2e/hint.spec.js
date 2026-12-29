import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { launch, makeDataDir } from './helpers.js';

const inDataDir = async (activeScene, run, env = {}) => {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene }));
  const ctx = await launch({ dataDir: dir, env });
  try {
    await run(ctx);
  } finally {
    await ctx.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
};
const clickTheScene = (page) =>
  page.locator('#stage canvas').click({ position: { x: 60, y: 120 } });

test.describe('the first-launch hint', () => {
  test('the fish tank shows its line and the tray words, until the first click', async () => {
    await inDataDir('fishtank', async ({ page }) => {
      const hint = page.locator('#hint');
      await expect(hint).toHaveClass(/show/);
      await expect(hint).toContainText('Click the water to feed the fish. Find the “2” icon');
      await expect(hint).toContainText('Launch at login');
      // It never takes a click from the scene.
      expect(await hint.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');

      await clickTheScene(page);
      await expect(hint).not.toHaveClass(/show/);
    });
  });

  test('a scene without a line shows the tray words, and an answered hint stays away after a switch', async () => {
    await inDataDir('farmhouse', async ({ app, page }) => {
      const hint = page.locator('#hint');
      await expect(hint).toHaveClass(/show/);
      await expect(hint).toHaveText(/^Find the “2” icon/);

      await clickTheScene(page);
      await expect(hint).not.toHaveClass(/show/);

      await app.evaluate(() => globalThis.__desktop2Test.switchScene('fishtank'));
      await page.waitForFunction(
        () => window.__ready === true && document.documentElement.classList.contains('switched'),
      );
      await expect(hint).toContainText('Click the water');
      await expect(hint).not.toHaveClass(/show/);
    });
  });

  test('it stands above the label of a city, not under it', async () => {
    await inDataDir('farmhouse', async ({ page }) => {
      await page.evaluate(() => {
        const label = document.getElementById('place-label');
        label.textContent = 'London 11:02 PM · Clear, 9 °C';
        label.classList.add('shown', 'always');
      });
      const label = await page.locator('#place-label').boundingBox();
      const hint = await page.locator('#hint').boundingBox();
      expect(hint.y + hint.height).toBeLessThanOrEqual(label.y);
    });
  });

  test('desktop mode shows none', async () => {
    await inDataDir(
      'fishtank',
      async ({ page }) => {
        const hint = page.locator('#hint');
        await expect(hint).toBeHidden();
        await expect(hint).toHaveText('');
      },
      { DESKTOP2_TEST_RENDER_MODE: 'desktop' },
    );
  });
});
