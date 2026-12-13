import { expect, test } from '@playwright/test';
import { launch } from './helpers.js';

test('first launch: the window opens with 6 fry, no pellets and no stash (DEC-122)', async () => {
  const { page, close } = await launch();
  try {
    await page.waitForSelector('canvas');
    const info = await page.evaluate(() => window.desktop2.getAppInfo());
    expect(info.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(info.mode).toBe('window');

    // Window mode shows the strip; the renderer got its mode from the URL.
    await expect(page.locator('#strip')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.dataset.mode)).toBe('window');

    const result = await page.evaluate(() => {
      const { scene, repository } = window.__scene;
      const { fish, tank } = repository.getState();
      return {
        species: fish.map((f) => f.species),
        points: fish.map((f) => f.growthPoints),
        tankKeys: Object.keys(tank).sort(),
        fishSprites: scene.fishes.size,
        stashCounter: document.getElementById('stash'),
        crabs: scene.crabs.crabs.length,
      };
    });
    expect(result.species).toHaveLength(6);
    expect(result.species[1]).not.toBe(result.species[0]);
    expect(result.points).toEqual(Array(6).fill(0));
    expect(result.tankKeys).toEqual(['decorSeed', 'eggsClaimed', 'hintShown', 'totalFed']);
    expect(result).toMatchObject({ fishSprites: 6, stashCounter: null });
    expect(result.crabs).toBeGreaterThanOrEqual(1);
  } finally {
    await close();
  }
});

// The decoded atlas image is closed once it is on the graphics card (scenes/fishtank/view/textures.js), so a lost graphics
// context has to start the page again instead of drawing from an image that is gone.
test('a lost graphics context reloads the page, and the tank draws again', async () => {
  const { page, close } = await launch();
  try {
    expect(
      await page.evaluate(
        () =>
          window.__scene.app.renderer.texture.managedTextures.find((t) =>
            /fishtank-.*png/.test(t.label),
          ).resource?.width,
      ),
    ).toBe(0); // the atlas image was closed after the upload
    await page.evaluate(() => {
      window.__beforeReload = true;
      window.__scene.app.renderer.gl.getExtension('WEBGL_lose_context').loseContext();
    });
    await page.waitForFunction(
      () => window.__ready === true && window.__beforeReload === undefined,
    );
    expect(await page.evaluate(() => window.__scene.scene.fishes.size)).toBe(6);
  } finally {
    await close();
  }
});
