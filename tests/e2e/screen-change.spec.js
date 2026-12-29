import { expect, test } from '@playwright/test';
import { launch } from './helpers.js';

/** How far the fish tank's floor is from standing on what covers the bottom of the screen, and how much covers it. */
const floorGap = (page) =>
  page.evaluate(() => {
    const { scene, host } = window.__scene;
    const { bottom } = host.safeArea.get();
    return { bottom, gap: Math.abs(scene.layout.height - bottom - scene.layout.floor) };
  });

// DEC-240: a Dock or taskbar shown or made larger while the scene runs changes the screen's work area and not its bounds,
// so the window keeps its size. The test cannot move the system's own, so the main process is given a screen that says it.
test('on the desktop the sea floor moves up when the taskbar or Dock grows', async () => {
  const { app, page, close } = await launch({ env: { DESKTOP2_MODE: 'desktop' } });
  try {
    await expect.poll(async () => (await floorGap(page)).gap).toBeLessThan(1);
    const before = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    // 200 of the screen's units covered at the bottom, whatever this computer covers.
    await app.evaluate(({ screen }) => {
      const real = screen.getPrimaryDisplay();
      const { x, y, width, height } = real.bounds;
      const fake = {
        id: real.id,
        bounds: real.bounds,
        workArea: { x, y, width, height: height - 200 },
      };
      screen.getAllDisplays = () => [fake];
      screen.getPrimaryDisplay = () => fake;
      screen.emit('display-metrics-changed', {}, fake, ['workArea']);
    });
    await expect.poll(async () => (await floorGap(page)).bottom).toBeGreaterThan(100);
    await expect.poll(async () => (await floorGap(page)).gap).toBeLessThan(1);
    expect(await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))).toEqual(before);
  } finally {
    await close();
  }
});
