import { expect, test } from '@playwright/test';
import { launch } from './helpers.js';

test('first launch: the window opens with 2 fry of different species, 4 floating pellets and an empty stash', async () => {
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
        floating: tank.floatingPellets,
        pelletSprites: scene.floating.active.length,
        fishSprites: scene.fishes.size,
        stash: tank.stash,
        hud: document.getElementById('stash-count').textContent,
      };
    });
    expect(result.species).toHaveLength(2);
    expect(result.species[0]).not.toBe(result.species[1]);
    expect(result.points).toEqual([0, 0]);
    expect(result).toMatchObject({ floating: 4, pelletSprites: 4, fishSprites: 2, stash: 0 });
    expect(result.hud).toBe('0 / 30');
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
    expect(await page.evaluate(() => window.__scene.scene.fishes.size)).toBe(2);
  } finally {
    await close();
  }
});
