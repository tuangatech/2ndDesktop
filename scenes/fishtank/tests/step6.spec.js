import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import { launch, makeDataDir } from '../../../tests/e2e/helpers.js';

// Steps the scene by simulated time, so a test does not have to wait for the real clock.
const stepScene = `(seconds) => {
  const { fishtank } = window.__scene;
  for (let t = 0; t < seconds; t += 1 / 30) fishtank.update(1 / 30);
}`;

test.describe('the first-launch hint', () => {
  test('shows on a new tank, goes after the first flake and does not come back', async () => {
    const dataDir = makeDataDir();
    try {
      const first = await launch({ dataDir });
      const hint = first.page.locator('#hint');
      await expect(hint).toHaveClass(/show/);
      await expect(hint).toContainText('Click the water to feed the fish');
      await expect(hint).toContainText('Launch at login');

      // Only a first flake ends it.
      await first.page.evaluate(() => window.__scene.scene.feedFish());
      await expect(hint).not.toHaveClass(/show/);
      await first.close(); // the save is written on quit
      expect(JSON.parse(fs.readFileSync(first.recordFile, 'utf8')).state.tank.hintShown).toBe(true);

      const second = await launch({ dataDir });
      await expect(second.page.locator('#hint')).not.toHaveClass(/show/);
      await second.close();
    } finally {
      try {
        fs.rmSync(dataDir, { recursive: true, force: true });
      } catch {
        // Windows may still hold the folder for a moment; the real error is above.
      }
    }
  });

  test('a flake from the tray ends it too', async () => {
    const { page, close } = await launch();
    try {
      await expect(page.locator('#hint')).toHaveClass(/show/);
      await page.evaluate(() => {
        window.__scene.fishtank.onMenu('feed');
      });
      await expect(page.locator('#hint')).not.toHaveClass(/show/);
    } finally {
      await close();
    }
  });

  test('a hint never blocks a click on the tank', async () => {
    const { page, close } = await launch();
    try {
      const pointerEvents = await page.evaluate(
        () => getComputedStyle(document.getElementById('hint')).pointerEvents,
      );
      expect(pointerEvents).toBe('none');
    } finally {
      await close();
    }
  });
});

test.describe('sounds', () => {
  test('play for the player’s own actions only: one splash for Feed fish, none for a drop that does not fit', async () => {
    const { page, close } = await launch();
    try {
      const result = await page.evaluate(`(async () => {
        const step = ${stepScene};
        const { scene } = window.__scene;
        const plays = [];
        scene.sound = { play: (name) => plays.push(name) };

        // A minute of nothing but the animation: no sound.
        step(60);
        const idle = plays.length;

        scene.feedFish();
        const afterFeed = [...plays];
        // The water is full: nothing drops, so nothing sounds.
        scene.dropAt(scene.layout.width / 2, scene.layout.dropBand.y + 2);
        scene.feedFish();
        const afterFull = plays.length;
        step(40);
        const afterEating = plays.length;
        scene.dropAt(scene.layout.width / 2, scene.layout.dropBand.y + 2);
        return { idle, afterFeed, afterFull, afterEating, afterDrop: plays.length };
      })()`);
      expect(result).toEqual({
        idle: 0,
        afterFeed: ['splash'],
        afterFull: 1,
        afterEating: 1,
        afterDrop: 2,
      });
    } finally {
      await close();
    }
  });

  test('a paused tank is silent and the sound setting reaches the player', async () => {
    const { page, app, close } = await launch();
    try {
      const silent = await page.evaluate(() => {
        const { scene } = window.__scene;
        const plays = [];
        scene.sound = { play: (name) => plays.push(name) };
        scene.setVisible(false); // covered: the flakes wait, without a sound
        scene.feedFish();
        scene.setVisible(true);
        return plays;
      });
      expect(silent).toEqual([]);

      // The main process tells the renderer when Sound is switched in a menu.
      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0].webContents.send('settings:changed', { sound: false });
      });
      await expect.poll(() => page.evaluate(() => window.__scene.sound.enabled)).toBe(false);
    } finally {
      await close();
    }
  });
});
