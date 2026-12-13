import { expect, test } from '@playwright/test';
import { seededRandomScript } from '../../../scripts/seeded-random.mjs';
import { launch } from '../../../tests/e2e/helpers.js';

// The 3D fish (DEC-121): their shaders are compiled by the graphics driver of the machine, in the built app with its
// Content-Security-Policy, so only a run of the app can tell that they draw.

const species = ['clownfish', 'bluetang', 'angelfish'];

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

test('3D fish catch flakes dropped anywhere, in quick succession, as surely as flat ones', async () => {
  const { page, close } = await launch({ env: { DESKTOP2_SCENE_OPTIONS: '{"threeD":true}' } });
  try {
    // Seeded before the page starts, as in the golden test: the bubble chains draw from the same generator.
    await page.addInitScript(seededRandomScript());
    await page.reload();
    await page.waitForFunction(() => window.__ready === true);
    const result = await page.evaluate((species) => {
      const { scene, repository, clock, fishtank } = window.__scene;
      const layout = scene.layout;
      const step = (times) => {
        for (let k = 0; k < times; k++) fishtank.update(1 / 30);
      };
      let dropped = 0;
      let landed = 0;
      let left = 0;
      for (let seed = 1; seed <= 4; seed++) {
        // The places of the flakes have a generator of their own.
        let s = 12345 * seed;
        const at = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
        for (let tank = 0; tank < 12; tank++) {
          repository.dev.setFish(
            Array.from({ length: 4 }, (_, i) => ({
              species: species[(tank + i) % species.length],
              seed: 6700 + tank * 10 + i + seed * 1000,
              points: (tank * 37 + i * 90) % 450,
            })),
          );
          for (let round = 0; round < 6; round++) {
            // One to four flakes, anywhere across the tank, high or low, in quick succession.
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
            clock.offset += 24 * 60 * 60 * 1000;
            scene.tick();
          }
        }
      }
      return { dropped, landed, left };
    }, species);
    expect(result.dropped).toBeGreaterThan(500);
    expect(result.left).toBe(0);
    // Harsher than anything a player does: flat fish let 9 of 624 reach the sand here, 3D fish 8.
    expect(result.landed / result.dropped).toBeLessThan(0.02);
  } finally {
    await close();
  }
});

test('3D fish stay in the tank, swim up and down, and are mostly seen from the side', async () => {
  const { page, close } = await launch({ env: { DESKTOP2_SCENE_OPTIONS: '{"threeD":true}' } });
  try {
    const result = await page.evaluate((species) => {
      const { scene, repository } = window.__scene;
      repository.dev.setFish(
        Array.from({ length: 6 }, (_, i) => ({
          species: species[i % species.length],
          seed: 5100 + i,
          points: 100 + i * 60,
        })),
      );
      const layout = scene.layout;
      const swim = layout.swim;
      const fishList = [...scene.fishes.values()];
      const env = { layout, others: fishList, restY: scene.food.restY, eat: () => {} };
      let outside = 0;
      let sideOn = 0;
      let frames = 0;
      let turns = 0;
      let maxPitch = 0;
      const facing = fishList.map((f) => f.faceSign);
      const diagonal = { 'up-left': 0, 'up-right': 0, 'down-left': 0, 'down-right': 0 };
      for (let t = 0; t < 180; t += 1 / 30) {
        fishList.forEach((fish, i) => {
          fish.update(1 / 30, env);
          frames++;
          if (Math.abs(Math.cos(fish.heading.yaw)) > 0.7) sideOn++;
          if (fish.faceSign !== facing[i]) turns++;
          facing[i] = fish.faceSign;
          maxPitch = Math.max(maxPitch, Math.abs(fish.pitch));
          if (Math.abs(fish.vel.y) > 0.3 * Math.abs(fish.vel.x) && Math.abs(fish.vel.x) > 2) {
            diagonal[`${fish.vel.y < 0 ? 'up' : 'down'}-${fish.vel.x < 0 ? 'left' : 'right'}`]++;
          }
          const { x, y } = fish.pos;
          if (x < swim.x - 0.01 || x > swim.x + swim.width + 0.01) outside++;
          if (y < swim.y - 0.01 || y > swim.y + swim.height + 0.01) outside++;
        });
      }
      return {
        outside,
        sideOn: sideOn / frames,
        // Turns per fish and minute.
        turns: turns / fishList.length / 3,
        maxPitch: (maxPitch * 180) / Math.PI,
        diagonal,
      };
    }, species);
    expect(result.outside).toBe(0);
    expect(result.maxPitch).toBeLessThanOrEqual(25.01);
    expect(result.sideOn).toBeGreaterThan(0.85);
    expect(result.turns).toBeGreaterThan(2);
    expect(result.turns).toBeLessThan(20);
    for (const [direction, count] of Object.entries(result.diagonal)) {
      expect(count, direction).toBeGreaterThan(150);
    }
  } finally {
    await close();
  }
});

test('the 3D switch brings a stingray that takes off when clicked and changes no game number', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(async () => {
      const { scene, repository, fishtank } = window.__scene;
      const record = () => JSON.stringify(repository.getState());
      const without = Boolean(scene.ray);
      scene.setThreeD(true);
      // The fish are moved out of the way of the click.
      repository.dev.setFish([]);
      fishtank.update(1 / 30);
      const before = record();
      const { x, y } = scene.ray.mesh;
      const touched = scene.click(x, y).touched;
      for (let i = 0; i < 45; i++) fishtank.update(1 / 30);
      const moved = Math.abs(scene.ray.mesh.x - x);
      const lifted = y - scene.ray.mesh.y;
      const same = record() === before;
      scene.setThreeD(false);
      return { without, touched, moved, lifted, same, left: Boolean(scene.ray) };
    });
    expect(result).toMatchObject({ without: false, touched: 'stingray', same: true, left: false });
    expect(result.moved).toBeGreaterThan(20);
    expect(result.lifted).toBeGreaterThan(5);
  } finally {
    await close();
  }
});
