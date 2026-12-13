import { expect, test } from '@playwright/test';
import { launch } from '../../../tests/e2e/helpers.js';

// The light from the surface (DEC-121) is two shaders, compiled by the graphics driver of the machine: only a run of
// the app can tell that they draw.
test('the light on the sand and the shafts are drawn, and move with the tank', async () => {
  const { page, close } = await launch();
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
    const drawn = () =>
      page.evaluate(
        () => new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(d))),
      );
    const picture = async () => (await page.screenshot()).toString('base64');
    /** Pixels that differ between two pictures, in the upper (water) and lower (sand) part. */
    const differ = (a, b) =>
      page.evaluate(
        async ([a, b]) => {
          const pixels = async (data) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const canvas = new OffscreenCanvas(image.width, image.height);
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            return context.getImageData(0, 0, image.width, image.height);
          };
          const [one, two] = [await pixels(a), await pixels(b)];
          const { sandTop, height } = window.__scene.scene.layout;
          const edge = Math.round((sandTop / height) * one.height);
          const changed = { water: 0, sand: 0 };
          for (let i = 0; i < one.data.length; i += 4) {
            let delta = 0;
            for (let c = 0; c < 3; c++) delta += Math.abs(one.data[i + c] - two.data[i + c]);
            if (delta > 4) changed[i / 4 / one.width < edge ? 'water' : 'sand']++;
          }
          return changed;
        },
        [a, b],
      );
    // The host's ticker is stopped, so that nothing moves but what the test moves.
    await page.evaluate(() => window.__scene.app.ticker.stop());
    const render = () => page.evaluate(() => window.__scene.app.render());
    const show = async (visible) => {
      await page.evaluate((visible) => {
        const { water } = window.__scene.scene;
        water.shafts.visible = visible;
        water.floorLight.visible = visible;
      }, visible);
      await render();
      await drawn();
    };

    await show(true);
    const lit = await picture();
    await show(false);
    const unlit = await differ(lit, await picture());
    expect(unlit.water).toBeGreaterThan(2000);
    expect(unlit.sand).toBeGreaterThan(2000);

    await show(true);
    await page.evaluate(() => window.__scene.scene.light.update(20));
    await render();
    await drawn();
    const later = await differ(lit, await picture());
    expect(later.water).toBeGreaterThan(1000);
    expect(later.sand).toBeGreaterThan(1000);
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test('the light has no jump where its time wraps round', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(() => {
      const { scene, app } = window.__scene;
      app.ticker.stop();
      // Only the light, so that the picture is its own.
      for (const [name, layer] of Object.entries(scene.layers))
        if (name !== 'water') layer.visible = false;
      for (const [name, layer] of Object.entries(scene.water))
        layer.visible = name === 'shafts' || name === 'floorLight';
      const at = (time) => {
        scene.light.update(time);
        app.render();
        return app.canvas.toDataURL();
      };
      const period = 200 * Math.PI;
      return { same: at(3) === at(3 + period), differs: at(3) !== at(9) };
    });
    expect(result).toEqual({ same: true, differs: true });
  } finally {
    await close();
  }
});
