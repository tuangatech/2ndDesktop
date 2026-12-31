import { expect, test } from '@playwright/test';
import { launch } from './helpers.js';

/** How far the fish tank's floor is from standing on what covers the bottom of the screen, and how much covers it. */
const floorGap = (page) =>
  page.evaluate(() => {
    const { scene, host } = window.__scene;
    const { bottom } = host.safeArea.get();
    return { bottom, gap: Math.abs(scene.layout.height - bottom - scene.layout.floor) };
  });

// DEC-245: only a real window on a real Mac shows where the system puts it (the menu bar pushed it down).
test('on a Mac the desktop window stands exactly on its screen, under the menu bar too', async () => {
  test.skip(process.platform !== 'darwin', 'only macOS moves a window below its menu bar');
  const { app, close } = await launch({ env: { DESKTOP2_MODE: 'desktop' } });
  try {
    const screen = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().bounds);
    // The system moves a window when it shows it, and the page is ready before that: both are asked for at once.
    const read = () =>
      app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        return { shown: win?.isVisible(), bounds: win?.getBounds() };
      });
    await expect.poll(read).toEqual({ shown: true, bounds: screen });
  } finally {
    await close();
  }
});

// DEC-240: a Dock or taskbar shown or made larger while the scene runs changes the screen's work area and not its bounds,
// so the window keeps its size. The test cannot move the system's own, so the main process is given a screen that says it.
test('on the desktop the sea floor moves up when the taskbar or Dock grows', async () => {
  const { app, page, close } = await launch({ env: { DESKTOP2_MODE: 'desktop' } });
  try {
    // The window starts small and grows to the screen when it is attached, and the page can be ready before that.
    const height = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().bounds.height);
    await expect.poll(() => page.evaluate(() => innerHeight)).toBeGreaterThan(height - 5);
    await expect.poll(async () => (await floorGap(page)).gap).toBeLessThan(1);
    const before = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    // A fifth of the screen covered at the bottom, whatever this computer covers. A share and not a number of units: the
    // tank's floor rises by a quarter of the height at most (DEC-229), and the screens of the CI runners are small.
    const covered = await app.evaluate(({ screen }) => {
      const real = screen.getPrimaryDisplay();
      const { x, y, width, height } = real.bounds;
      const hidden = Math.round(height * 0.2);
      const fake = {
        id: real.id,
        bounds: real.bounds,
        workArea: { x, y, width, height: height - hidden },
      };
      screen.getAllDisplays = () => [fake];
      screen.getPrimaryDisplay = () => fake;
      screen.emit('display-metrics-changed', {}, fake, ['workArea']);
      return { share: hidden / height };
    });
    const bottom = Math.round(covered.share * before.height);
    await expect.poll(async () => (await floorGap(page)).bottom).toBe(bottom);
    await expect.poll(async () => (await floorGap(page)).gap).toBeLessThan(1);
    expect(await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))).toEqual(before);
  } finally {
    await close();
  }
});
