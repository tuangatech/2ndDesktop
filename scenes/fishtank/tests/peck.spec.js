import { expect, test } from '@playwright/test';
import { launch } from '../../../tests/e2e/helpers.js';

// Feeding on the sand (DEC-197): in the running tank one fish at a time goes down, tips its head and raises the sand;
// it keeps out of the stone, and a flake stops it at once.

test('a fish at a time pecks at the sand, out of the stone, and leaves it for a flake', async () => {
  const { page, close } = await launch();
  try {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.evaluate(() => window.__scene.clock.setSpeed(0));
    const result = await page.evaluate(() => {
      const { fishtank, scene } = window.__scene;
      const u = scene.layout.unit;
      const last = new Map();
      const seen = new Set();
      let together = 0;
      let inStone = 0;
      let longestStep = 0;
      let puffs = 0;
      const step = () => {
        fishtank.update(1 / 30);
        let pecking = 0;
        for (const fish of scene.fishes.values()) {
          const before = last.get(fish);
          if (before)
            longestStep = Math.max(
              longestStep,
              Math.hypot(fish.pos.x - before.x, fish.pos.y - before.y) / u,
            );
          last.set(fish, { x: fish.pos.x, y: fish.pos.y });
          if (!fish.peck) continue;
          pecking++;
          if (fish.peck.phase !== 'peck') continue;
          seen.add(fish.peck);
          const at = { x: fish.pos.x, y: fish.pos.y, z: fish.depth, radius: fish.lengthPx * 0.3 };
          if (scene.reef && scene.reef.stoneExit(at) !== null) inStone++;
        }
        if (pecking > 1) together++;
        puffs = Math.max(puffs, scene.puffs.grains.filter((grain) => grain.life > 0).length);
      };
      for (let i = 0; i < 240 * 30; i++) step();
      const pecks = seen.size;
      // Until one is head down again, then a flake right over it.
      let fish = null;
      for (let i = 0; i < 90 * 30 && !fish; i++) {
        step();
        if (scene.forager.fish?.peck?.phase === 'peck') fish = scene.forager.fish;
      }
      const below = fish.pos.y;
      const dropped = scene.dropAt(fish.pos.x, scene.layout.dropBand.y + 2);
      const eater = scene.fishes.get(dropped.fish);
      // The flake is queued for the nearest fish; the pecking one gets it too, if that is another.
      if (eater !== fish) fish.foodQueue.push(scene.food.pellets.at(-1));
      step();
      const stopped = fish.peck === null;
      for (let i = 0; i < 8 * 30; i++) step();
      return {
        pecks,
        together,
        inStone,
        longestStep,
        puffs,
        stopped,
        rose: below - fish.pos.y,
        left: scene.food.pellets.length,
      };
    });
    expect(result.pecks).toBeGreaterThanOrEqual(3);
    expect(result.together).toBe(0);
    expect(result.inStone).toBe(0);
    expect(result.puffs).toBeGreaterThan(5);
    expect(result.stopped).toBe(true);
    expect(result.rose).toBeGreaterThan(0);
    expect(result.left).toBe(0);
    // No jump, from the sand or anywhere: a fish at its very fastest moves about 3 units a frame.
    expect(result.longestStep).toBeLessThan(4);
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
});
