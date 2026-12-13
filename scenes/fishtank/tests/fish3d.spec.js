import { expect, test } from '@playwright/test';
import { launch } from '../../../tests/e2e/helpers.js';

// The 3D fish (DEC-121): their shaders are compiled by the graphics driver of the machine, in the built app with its
// Content-Security-Policy, so only a run of the app can tell that they draw.

const species = ['clownfish'];

/** How many pixels of the window change when the fish are hidden: what the fish draw. */
async function drawnBy(page) {
  const shot = async (visible) => {
    await page.evaluate(async (visible) => {
      window.__scene.scene.water.fish.visible = visible;
      // Two frames: one to draw, one to be sure it is on the screen.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, visible);
    return (await page.screenshot()).toString('base64');
  };
  const [shown, hidden] = [await shot(true), await shot(false)];
  await page.evaluate(() => (window.__scene.scene.water.fish.visible = true));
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

test('with the 3D switch on, the fish are drawn by their shaders, without an error', async () => {
  const { page, close } = await launch({ env: { DESKTOP2_SCENE_OPTIONS: '{"threeD":true}' } });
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
    for (const id of species) {
      const bodies = await page.evaluate((id) => {
        const { scene, repository, fishtank } = window.__scene;
        repository.dev.setFish(
          [0, 1, 2].map((i) => ({ species: id, seed: 6500 + i, points: 450 })),
        );
        for (let i = 0; i < 60; i++) fishtank.update(1 / 30);
        return [...scene.fishes.values()].map((fish) => Boolean(fish.body.mesh));
      }, id);
      expect(bodies, id).toEqual([true, true, true]);
      // Three adult fish cover a good few thousand pixels of the default window.
      expect(await drawnBy(page), id).toBeGreaterThan(900);
    }
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});

test('the switch changes the drawing of the fish that are there, and back', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(() => {
      const { scene, repository, fishtank } = window.__scene;
      repository.dev.setFish([{ species: 'clownfish', seed: 6600, points: 200 }]);
      const fish = [...scene.fishes.values()][0];
      const kinds = [];
      const look = () => {
        fishtank.update(1 / 30);
        kinds.push(Boolean(fish.body.mesh));
      };
      look();
      scene.setThreeD(true);
      look();
      scene.setThreeD(false);
      look();
      return { kinds, children: scene.water.fish.children.length };
    });
    expect(result.kinds).toEqual([false, true, false]);
    expect(result.children).toBe(1);
  } finally {
    await close();
  }
});
