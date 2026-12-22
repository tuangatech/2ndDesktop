import { expect, test } from '@playwright/test';
import { launch } from '../../../tests/e2e/helpers.js';

// The 3D rock (DEC-123): its shaders are compiled by the graphics driver of the machine, in the built app with its
// Content-Security-Policy, so only a run of the app can tell that they draw. It is on unless the scene option says false.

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
          bubbles: scene.bubbles.mesh,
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

test('with the option off there is no 3D rock, and the flat decor is drawn', async () => {
  const { page, close } = await launch({ env: { DESKTOP2_SCENE_OPTIONS: '{"rock3d":false}' } });
  try {
    const state = await page.evaluate(() => {
      const { scene } = window.__scene;
      return { reef: scene.reef, decor: scene.water.backDecor.children.length };
    });
    expect(state.reef).toBeNull();
    expect(state.decor).toBeGreaterThan(0);
    // A resize builds the decor again: the swaying planes it drops take their geometry with them (DEC-162).
    const freed = await page.evaluate(() => {
      const { scene } = window.__scene;
      const plane = scene.sway[0].mesh;
      const geometry = plane.geometry;
      const { width, height } = scene.layout;
      scene.resize(width - 40, height - 20);
      return { before: scene.sway.length > 0, gone: geometry.buffers === null };
    });
    expect(freed).toEqual({ before: true, gone: true });
  } finally {
    await close();
  }
});

const SIZES = [
  [1280, 720],
  [1200, 800],
  [1680, 720],
];

test('with the rock the fish swim round it: they are almost never in the stone', async () => {
  test.setTimeout(180_000);
  const { page, close } = await launch({ env: on });
  try {
    const result = await page.evaluate(
      ([sizes]) => {
        const { scene, tank, fishtank } = window.__scene;
        const species = Object.keys(scene.art.species);
        let frames = 0;
        let inside = 0;
        let behind = 0;
        let before = 0;
        let deep = 0;
        let pairs = 0;
        let through = 0;
        for (const [width, height] of sizes) {
          scene.resize(width, height);
          for (let set = 0; set < 4; set++) {
            tank.dev.setFish(
              Array.from({ length: 6 }, (_, i) => ({
                species: species[(set + i) % species.length],
                seed: 9100 + set * 17 + i,
              })),
            );
            for (let frame = 0; frame < 30 * 50; frame++) {
              fishtank.update(1 / 30);
              for (const fish of scene.fishes.values()) {
                frames++;
                const z = fish.heading.z;
                // A little smaller than the balls: touching the edge of the stone is not being in it.
                if (
                  scene.reef.balls.some(
                    (b) =>
                      Math.hypot(fish.pos.x - b.x, fish.pos.y - b.y) < b.r * 0.85 &&
                      Math.abs(z - b.z) < b.rz * 0.85,
                  )
                )
                  inside++;
                // Well into a ball: the middle of the stone (DEC-177).
                if (
                  scene.reef.balls.some(
                    (b) =>
                      Math.hypot(fish.pos.x - b.x, fish.pos.y - b.y) < b.r * 0.5 &&
                      Math.abs(z - b.z) < b.rz * 0.5,
                  )
                )
                  deep++;
                if (z < -0.2) behind++;
                if (z > 0.2) before++;
              }
              // Two fish whose bodies cover each other on the screen at about one depth look like one swimming
              // through the other (DEC-177); at another depth one passes in front of the other.
              const list = [...scene.fishes.values()];
              for (let i = 0; i < list.length; i++) {
                for (let j = i + 1; j < list.length; j++) {
                  const [a, b] = [list[i], list[j]];
                  const along = (a.lengthPx + b.lengthPx) * 0.5;
                  const covers =
                    Math.hypot((a.pos.x - b.pos.x) / along, (a.pos.y - b.pos.y) / (along * 0.5)) <
                    1;
                  pairs++;
                  if (covers && Math.abs(a.heading.z - b.heading.z) < 0.15) through++;
                }
              }
            }
          }
        }
        return { frames, inside, behind, before, deep, pairs, through };
      },
      [SIZES],
    );
    // The plan's gate is 2% of their time (measured 0.8%; with no going round 15%).
    expect(result.inside / result.frames).toBeLessThan(0.02);
    // None gets into the middle of the stone (DEC-177).
    expect(result.deep / result.frames).toBeLessThan(0.0005);
    // And two fish keep apart in depth when they cover each other (DEC-177; measured 0.6% of the pairs' time, which is mostly one fish just clear of the other).
    expect(result.through / result.pairs).toBeLessThan(0.01);
    // And they are not all hidden behind the rock, nor all in front of it.
    expect(result.behind / result.frames).toBeLessThan(0.6);
    expect(result.before / result.frames).toBeGreaterThan(0.15);
  } finally {
    await close();
  }
});

test('with the rock the fish still catch the flakes before the sand', async () => {
  test.setTimeout(180_000);
  const { page, close } = await launch({ env: on });
  try {
    const result = await page.evaluate(
      ([sizes]) => {
        const { scene, tank, fishtank } = window.__scene;
        const species = Object.keys(scene.art.species);
        const step = (times) => {
          for (let k = 0; k < times; k++) fishtank.update(1 / 30);
        };
        let dropped = 0;
        let landed = 0;
        let left = 0;
        for (const [width, height] of sizes) {
          scene.resize(width, height);
          const layout = scene.layout;
          let s = 777 + width;
          const at = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
          for (let no = 0; no < 6; no++) {
            tank.dev.setFish(
              Array.from({ length: 4 }, (_, i) => ({
                species: species[(no + i) % species.length],
                seed: 8300 + no * 10 + i,
              })),
            );
            for (let round = 0; round < 6; round++) {
              for (let i = 0; i < 1 + (round % 4); i++) {
                const x = layout.width * (0.04 + 0.92 * at());
                const high = layout.dropBand.y + 2;
                const y = round % 3 === 2 ? high + at() * layout.height * 0.35 : high;
                if (scene.dropAt(x, y).ok) dropped++;
                step(8);
              }
              const resting = new Set();
              for (let t = 0; scene.food.pellets.length > 0 && t < 20; t += 1 / 30) {
                step(1);
                for (const p of scene.food.pellets) if (p.state === 'resting') resting.add(p);
              }
              landed += resting.size;
              left += scene.food.pellets.length;
              step(90);
            }
          }
        }
        return { dropped, landed, left };
      },
      [SIZES],
    );
    expect(result.dropped).toBeGreaterThan(200);
    expect(result.left).toBe(0);
    // 3 to 5% of 234 flakes (the same before DEC-177 over other seeds: 2 to 4%); the gate is 6% because one seed sits near it.
    expect(result.landed / result.dropped).toBeLessThan(0.06);
  } finally {
    await close();
  }
});

test('the bubbles have depth: the rock hides one behind it and one in front of it is seen', async () => {
  const { page, close } = await launch({ env: on });
  try {
    const bubbleAt = async (z) => {
      await page.evaluate((z) => {
        const { scene } = window.__scene;
        // No chains of their own: only the one bubble, in the middle of the rock where the stone is thick.
        scene.emitters.length = 0;
        scene.bubbles.clear();
        const ball = scene.reef.balls.reduce((best, b) => (b.r > best.r ? b : best));
        scene.bubbles.emit(ball.x, ball.y, ball.r * 0.9, z);
        scene.bubbles.update(0);
      }, z);
      return drawnBy(page, 'bubbles');
    };
    const front = await bubbleAt(0.95);
    const behind = await bubbleAt(-0.95);
    expect(front).toBeGreaterThan(600);
    expect(behind).toBeLessThan(front / 5);
  } finally {
    await close();
  }
});
