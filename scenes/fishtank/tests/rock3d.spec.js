import { expect, test } from '@playwright/test';
import { launch } from '../../../tests/e2e/helpers.js';

// The 3D rock (DEC-123): its shaders are compiled by the graphics driver of the machine, in the built app with its
// Content-Security-Policy, so only a run of the app can tell that they draw. It is off unless the scene option is set.

const on = { DESKTOP2_SCENE_OPTIONS: '{"rock3d":true}', DESKTOP2_WINDOW_SIZE: '1280x720' };

/** How many pixels of the window change when `part` is hidden: what that part draws. */
async function drawnBy(page, part) {
  const set = (visible) =>
    page.evaluate(
      async ([part, visible]) => {
        const { scene } = window.__scene;
        const targets = {
          main: scene.reef.parts.main.mesh,
          side: scene.reef.parts.side.mesh,
          far: scene.layers.background.children.at(-1),
        };
        targets[part].visible = visible;
        // Two frames: one to draw, one to be sure it is on the screen.
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      },
      [part, visible],
    );
  await set(true);
  const shown = (await page.screenshot()).toString('base64');
  await set(false);
  const hidden = (await page.screenshot()).toString('base64');
  await set(true);
  return page.evaluate(
    async ([a, b]) => {
      const pixels = async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height).data;
      };
      const [one, two] = [await pixels(a), await pixels(b)];
      let changed = 0;
      for (let i = 0; i < one.length; i += 4) {
        if (Math.abs(one[i] - two[i]) + Math.abs(one[i + 1] - two[i + 1]) > 24) changed++;
      }
      return changed;
    },
    [shown, hidden],
  );
}

test('with the option on, the rocks and the far rocks are drawn, without an error', async () => {
  const { page, close } = await launch({ env: on });
  try {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      // The driver's note that reading the pixels back for a screenshot is slow is not about the app.
      if (
        ['error', 'warning'].includes(message.type()) &&
        !/GL Driver Message \(OpenGL, Performance/.test(message.text())
      )
        errors.push(message.text());
    });
    await page.evaluate(() => {
      for (let i = 0; i < 60; i++) window.__scene.fishtank.update(1 / 30);
    });
    // The window is asked to be 16:9, which shows both rocks, but a small screen (a CI runner) can make it smaller: the
    // side rock is there from 1.6 wide to high on, and then it must be drawn.
    const wide = await page.evaluate(() => window.innerWidth / window.innerHeight >= 1.6);
    expect(await page.evaluate(() => window.__scene.scene.reef.parts.side.mesh.visible)).toBe(wide);
    expect(await drawnBy(page, 'main')).toBeGreaterThan(150_000);
    if (wide) expect(await drawnBy(page, 'side')).toBeGreaterThan(20_000);
    expect(await drawnBy(page, 'far')).toBeGreaterThan(50_000);
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test('without the option there is no 3D rock, and the flat decor is drawn', async () => {
  const { page, close } = await launch();
  try {
    const state = await page.evaluate(() => {
      const { scene } = window.__scene;
      return { reef: scene.reef, decor: scene.water.backDecor.children.length };
    });
    expect(state.reef).toBeNull();
    expect(state.decor).toBeGreaterThan(0);
  } finally {
    await close();
  }
});
