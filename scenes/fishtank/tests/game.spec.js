import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { HOUR, launch, makeDataDir } from '../../../tests/e2e/helpers.js';

// Steps the scene by simulated time, so a test does not have to wait for the real clock.
const stepScene = `(seconds) => {
  const { fishtank } = window.__scene;
  for (let t = 0; t < seconds; t += 1 / 30) fishtank.update(1 / 30);
}`;

test('a new player feeds all six fish up to their daily limit and is told they have eaten enough', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(`(async () => {
      const step = ${stepScene};
      const { scene, repository } = window.__scene;
      const layout = scene.layout;
      // Twelve clicks on the water feed six fish up to their limit (DEC-71, DEC-122): a fish takes two flakes a day.
      // dropAt, not click: a fish may be at that spot, and a click on a fish only touches it.
      const drops = Array.from({ length: 12 }, (_, i) => scene.dropAt(layout.width * (0.15 + 0.06 * i), layout.height * 0.3).ok);
      step(40);
      const extra = scene.dropAt(layout.width * 0.5, layout.height * 0.3);
      return {
        drops,
        extra,
        toast: document.getElementById('toast').textContent,
        meals: repository.getState().fish.map((f) => f.mealsAt.length),
        points: repository.getState().fish.map((f) => f.growthPoints),
        shown: [...scene.fishes.values()].map((f) => f.points),
        flakes: scene.food.pellets.length,
        summary: scene.getSummary(),
      };
    })()`);
    expect(result.drops).toEqual(Array(12).fill(true));
    expect(result.extra).toMatchObject({ ok: false, reason: 'enough_today' });
    expect(result.toast).toBe('The fish have eaten enough for today. Come back later!');
    expect(result.meals).toEqual(Array(6).fill(2));
    expect(result.points).toEqual(Array(6).fill(40));
    expect(result.shown).toEqual(Array(6).fill(40));
    expect(result.flakes).toBe(0);
    expect(result.summary).toMatchObject({ canFeed: false });
  } finally {
    await close();
  }
});

test('Feed everyone gives each fish one flake a round and never goes over the daily limit', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(`(async () => {
      const step = ${stepScene};
      const { scene, repository, fishtank } = window.__scene;
      const meals = () => repository.getState().fish.map((f) => f.mealsAt.length);
      fishtank.onMenu('feedEveryone');
      const running = scene.getSummary().feeding;
      step(30);
      const first = { running, summary: scene.getSummary(), meals: meals() };
      fishtank.onMenu('feedEveryone'); // a second round: every fish has had one, so each gets a second meal
      step(30);
      const second = { summary: scene.getSummary(), meals: meals() };
      fishtank.onMenu('feedEveryone'); // a third round: nobody may eat any more
      step(30);
      return { first, second, meals: meals(), summary: scene.getSummary() };
    })()`);
    expect(result.first.running).toBe(true);
    expect(result.first.summary).toMatchObject({ feeding: false, canFeed: true });
    expect(result.first.meals).toEqual(Array(6).fill(1)); // one flake for each fish, not two for the first
    expect(result.second.meals).toEqual(Array(6).fill(2));
    expect(result.second.summary).toMatchObject({ canFeed: false });
    expect(result.meals).toEqual(Array(6).fill(2));
  } finally {
    await close();
  }
});

test('a paused tank ends a tray feed with the same numbers as a visible one', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(`(async () => {
      const { scene, repository, fishtank } = window.__scene;
      scene.setVisible(false);
      fishtank.onMenu('feedEveryone');
      const out = {
        summary: scene.getSummary(),
        points: repository.getState().fish.map((f) => f.growthPoints),
        shown: [...scene.fishes.values()].map((f) => f.points),
        flakes: scene.food.pellets.length,
      };
      scene.setVisible(true);
      return out;
    })()`);
    // One flake for each of the six fish; each may still take one more.
    expect(result.summary).toMatchObject({ canFeed: true });
    expect(result.points).toEqual(Array(6).fill(20));
    expect(result.shown).toEqual(Array(6).fill(20));
    expect(result.flakes).toBe(0);
  } finally {
    await close();
  }
});

test('the tray protocol: the scene menu on request and an action from the menu', async () => {
  const { app, page, close } = await launch();
  try {
    const ask = () =>
      app.evaluate(
        ({ BrowserWindow, ipcMain }) =>
          new Promise((resolve) => {
            ipcMain.once('scene:menu', (_event, menu) => resolve(menu));
            BrowserWindow.getAllWindows()[0].webContents.send('scene:menu-request');
          }),
      );
    const first = await ask();
    expect(first).toMatchObject({
      name: 'Fish Tank',
      line: 'The fish can eat',
    });
    expect(first.diagnostics).toBe('Fish: 6, meals fed in total: 0');
    expect(first.items.map((item) => item.id)).toEqual(['feed', 'feedEveryone']);
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.send('scene:action', 'feed'),
    );
    await page.waitForFunction(() => window.__scene.repository.getState().tank.totalFed === 1);
    expect(await ask()).toMatchObject({ diagnostics: 'Fish: 6, meals fed in total: 1' });
  } finally {
    await close();
  }
});

test('once a day: juvenile on day 3, adult on day 10, an egg every day', async () => {
  const { page, close } = await launch();
  try {
    const days = await page.evaluate(
      ({ HOUR }) => {
        const { scene, repository, clock, fishtank } = window.__scene;
        const original = repository.getState().fish.map((f) => f.id);
        const rows = [];
        scene.setVisible(false); // apply every meal at once
        for (let day = 1; day <= 10; day++) {
          if (day > 1) clock.offset += 24 * HOUR;
          scene.tick();
          // A fish takes two meals a day: one press of Feed everyone gives each fish one, so two give the day's limit.
          fishtank.onMenu('feedEveryone');
          fishtank.onMenu('feedEveryone');
          const state = repository.getState();
          rows.push({
            day,
            points: original.map((id) => state.fish.find((f) => f.id === id).growthPoints),
            eggs: repository.getSummary().eggs,
          });
        }
        scene.setVisible(true);
        return rows;
      },
      { HOUR },
    );
    const at = (day) => days.find((d) => d.day === day);
    expect(at(2).points.every((p) => p < 100)).toBe(true);
    expect(at(3).points.every((p) => p >= 100 && p < 400)).toBe(true);
    expect(at(9).points.every((p) => p < 400)).toBe(true);
    expect(at(10).points.every((p) => p >= 400)).toBe(true);
    // Six fish take 12 meals a day and an egg comes for every 12: one a day.
    expect(at(1).eggs).toBe(1);
    expect(at(2).eggs).toBe(2);
    expect(at(3).eggs).toBe(3);
  } finally {
    await close();
  }
});

test('a click goes to a fish first, then the water, and the sand drops nothing', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(() => {
      const { scene, repository } = window.__scene;
      const fish = [...scene.fishes.values()];
      const total = () => repository.getState().tank.totalFed;
      fish[0].placeAt(scene.layout.width * 0.5, scene.layout.height * 0.35);
      const onFish = scene.click(fish[0].pos.x, fish[0].pos.y);
      const afterFish = total();
      // All fish far from the spot, so the click reaches the water and drops a flake, not touches a fish.
      for (const f of fish) f.placeAt(scene.layout.width, scene.layout.swim.y);
      const water = scene.click(scene.layout.width * 0.6, scene.layout.height * 0.5);
      const afterWater = total();
      // The crabs walk on the sand: put them out of the way so the click is on the bare sand.
      for (const crab of scene.crabs.crabs) crab.view.node.x = -1000;
      const sand = scene.click(scene.layout.width * 0.3, scene.layout.sandTop + 5);
      return { onFish, afterFish, water, afterWater, sand, afterSand: total() };
    });
    expect(result.onFish.touched).toBeTruthy();
    expect(result.afterFish).toBe(0); // touching a fish feeds nothing
    expect(result.water.ok).toBe(true);
    expect(result.water.touched).toBeUndefined(); // the water, not a fish
    expect(result.afterWater).toBe(1);
    // A click on the sand drops nothing.
    expect(result.sand).toMatchObject({ ok: false, reason: 'sand' });
    expect(result.afterSand).toBe(1);
  } finally {
    await close();
  }
});

test('an egg hatches into a new fish; a full tank keeps the egg', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(`(async () => {
      const step = ${stepScene};
      const { scene, repository } = window.__scene;
      repository.dev.addFed(12);
      const egg = scene.eggs.resting[0];
      const eggsBefore = scene.eggs.resting.length;
      const hit = scene.eggs.hit(egg.sprite.x, egg.sprite.y - 8 * scene.layout.unit);
      const clicked = scene.click(egg.sprite.x, egg.sprite.y - 8 * scene.layout.unit);
      step(2);
      const afterHatch = { fish: repository.getState().fish.length, eggs: scene.eggs.entities.length, sprites: scene.fishes.size };

      // A tank of 8 fish: the egg waits.
      repository.dev.setFish(Array.from({ length: 8 }, () => ({ species: 'clownfish', points: 150 })));
      repository.dev.addFed(12);
      const waiting = scene.eggs.resting[0];
      const refused = scene.click(waiting.sprite.x, waiting.sprite.y - 8 * scene.layout.unit);
      step(2);
      return { eggsBefore, hit: Boolean(hit), clicked, afterHatch, refused, toast: document.getElementById('toast').textContent, stillThere: scene.eggs.resting.length, fish: repository.getState().fish.length };
    })()`);
    expect(result.eggsBefore).toBe(1);
    expect(result.hit).toBe(true);
    expect(result.clicked.ok).toBe(true);
    expect(result.afterHatch).toEqual({ fish: 7, eggs: 0, sprites: 7 });
    expect(result.refused).toMatchObject({ ok: false, reason: 'tank_full' });
    expect(result.toast).toBe('The tank is full');
    expect(result.stillThere).toBe(1);
    expect(result.fish).toBe(8);
  } finally {
    await close();
  }
});

test('touching a fish only makes it wiggle: no label, no name', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(() => {
      const { scene, repository } = window.__scene;
      const fish = [...scene.fishes.values()][0];
      fish.placeAt(scene.layout.width * 0.5, scene.layout.height * 0.4);
      const before = JSON.stringify(repository.getState());
      const clicked = scene.click(fish.pos.x, fish.pos.y);
      return {
        clicked,
        id: fish.id,
        wiggling: fish.wiggleTimer > 0,
        unchanged: JSON.stringify(repository.getState()) === before,
        hasName: 'name' in fish || repository.getState().fish.some((f) => 'name' in f),
      };
    });
    expect(result.clicked).toMatchObject({ ok: true, touched: result.id });
    expect(result.wiggling).toBe(true);
    expect(result.unchanged).toBe(true);
    expect(result.hasName).toBe(false);
    await expect(page.locator('#label')).toHaveCount(0);
  } finally {
    await close();
  }
});

test('a curious fish comes over to a moving pointer and a shy fish swims away', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(`(async () => {
      const step = ${stepScene};
      const { scene, repository } = window.__scene;
      // Find one seed of each personality.
      const seeds = { curious: null, shy: null };
      for (let seed = 1; seed < 60 && (!seeds.curious || !seeds.shy); seed++) {
        repository.dev.setFish([{ species: 'clownfish', seed, points: 150 }]);
        seeds[[...scene.fishes.values()][0].personality] ??= seed;
      }
      const trial = (seed) => {
        repository.dev.setFish([{ species: 'clownfish', seed, points: 150 }]);
        const fish = [...scene.fishes.values()][0];
        const c = { x: scene.layout.width * 0.5, y: scene.layout.height * 0.4 };
        fish.placeAt(c.x, c.y);
        fish.vel = { x: 0, y: 0 };
        const pointer = { x: c.x + 70 * scene.layout.unit, y: c.y };
        const before = Math.hypot(pointer.x - fish.pos.x, pointer.y - fish.pos.y);
        for (let t = 0; t < 2.5; t += 1 / 30) {
          // The pointer wiggles a little, so it counts as moving.
          scene.setPointer(pointer.x + Math.sin(t * 6) * 3, pointer.y);
          window.__scene.fishtank.update(1 / 30);
        }
        const after = Math.hypot(pointer.x - fish.pos.x, pointer.y - fish.pos.y);
        const state = fish.reaction.state;
        scene.clearPointer();
        return { before, after, state };
      };
      return { seeds, curious: trial(seeds.curious), shy: trial(seeds.shy) };
    })()`);
    expect(result.seeds.curious).not.toBeNull();
    expect(result.seeds.shy).not.toBeNull();
    expect(result.curious.after).toBeLessThan(result.curious.before - 10);
    expect(['approach', 'follow']).toContain(result.curious.state);
    expect(result.shy.after).toBeGreaterThan(result.shy.before + 10);
    expect(result.shy.state).toBe('flee');
  } finally {
    await close();
  }
});

test.describe('the saved record', () => {
  const readRecord = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

  test('quit and relaunch keeps the fish, the growth and the eggs', async () => {
    const dataDir = makeDataDir();
    try {
      let saved;
      const first = await launch({ dataDir });
      try {
        saved = await first.page.evaluate(`(async () => {
          const step = ${stepScene};
          const { scene, repository, fishtank } = window.__scene;
          fishtank.onMenu('feed');
          fishtank.onMenu('feed');
          step(20);
          repository.dev.addFed(12);
          return repository.getState();
        })()`);
      } finally {
        await first.close();
      }
      const second = await launch({ dataDir });
      try {
        const loaded = await second.page.evaluate(() => ({
          state: window.__scene.repository.getState(),
          status: window.__scene.repository.status,
          eggs: window.__scene.scene.eggs.resting.length,
          shown: [...window.__scene.scene.fishes.values()].map((f) => f.points),
        }));
        expect(loaded.status).toMatchObject({ source: 'saved', problem: null });
        expect(loaded.state.fish).toEqual(saved.fish);
        expect(loaded.state.tank.totalFed).toBe(saved.tank.totalFed);
        expect(loaded.state.tank.decorSeed).toBe(saved.tank.decorSeed);
        expect(loaded.eggs).toBe(1);
        expect(loaded.shown.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
      } finally {
        await second.close();
      }
    } finally {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });

  // DEC-120: food is no longer collected. A record of an older build has floatingPellets, pelletsUpdatedAt and a stash.
  test('a record from before DEC-120 loads quietly: the pellet fields go and the fish and their growth stay', async () => {
    const dataDir = makeDataDir();
    try {
      const first = await launch({ dataDir });
      const file = first.recordFile;
      await first.page.evaluate(() => window.__scene.fishtank.onMenu('feed'));
      await first.close();

      const record = readRecord(file);
      Object.assign(record.state.tank, {
        floatingPellets: 9,
        pelletsUpdatedAt: Date.now(),
        stash: 17,
      });
      fs.writeFileSync(file, JSON.stringify(record));
      const second = await launch({ dataDir });
      const loaded = await second.page.evaluate(() => ({
        status: window.__scene.repository.status,
        tank: window.__scene.repository.getState().tank,
        fish: window.__scene.repository.getState().fish,
      }));
      await second.close();
      expect(loaded.status).toMatchObject({ source: 'saved', problem: null });
      expect(loaded.fish).toEqual(record.state.fish);
      for (const gone of ['floatingPellets', 'pelletsUpdatedAt', 'stash']) {
        expect(loaded.tank).not.toHaveProperty(gone);
      }
      expect(loaded.tank.totalFed).toBe(record.state.tank.totalFed);
    } finally {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });

  // Falling back to the backup when only the main file is damaged is covered by store.test.js.
  test('two damaged files start a new tank, say so, and keep the bad file', async () => {
    const dataDir = makeDataDir();
    try {
      // A different seed for the second run, so a new tank is told apart from the old one by its fish ids.
      const run = async (action, seed = '20261121') => {
        const app = await launch({ dataDir, env: { DESKTOP2_SEED: seed } });
        try {
          return await app.page.evaluate(action);
        } finally {
          await app.close();
        }
      };
      const ids = await run(() => window.__scene.repository.getState().fish.map((f) => f.id));
      const recordFile = path.join(dataDir, 'records', 'fishtank.json');
      fs.writeFileSync(recordFile, 'garbage');
      fs.writeFileSync(path.join(dataDir, 'records', 'fishtank.backup.json'), 'garbage too');
      const fresh = await run(
        () => ({
          ids: window.__scene.repository.getState().fish.map((f) => f.id),
          problem: window.__scene.repository.status.problem,
          toast: document.getElementById('toast').textContent,
        }),
        '777',
      );
      expect(fresh.problem).toBe('damaged');
      expect(fresh.ids).not.toEqual(ids);
      expect(fresh.toast).toMatch(/damaged/);
      const kept = fs
        .readdirSync(path.join(dataDir, 'records'))
        .filter((f) => f.includes('.corrupt-'));
      expect(kept).toHaveLength(1);
    } finally {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });

  test('a record with a damaged count is repaired: the fish stay and the original is kept beside it', async () => {
    const dataDir = makeDataDir();
    try {
      // A different seed for the second run, so a new tank is told apart from the old one by its fish ids.
      const run = async (action, seed = '20261121') => {
        const app = await launch({ dataDir, env: { DESKTOP2_SEED: seed } });
        try {
          return await app.page.evaluate(action);
        } finally {
          await app.close();
        }
      };
      const ids = await run(() => window.__scene.repository.getState().fish.map((f) => f.id));
      const records = path.join(dataDir, 'records');
      const file = path.join(records, 'fishtank.json');
      const record = JSON.parse(fs.readFileSync(file, 'utf8'));
      record.state.tank.eggsClaimed = 'many'; // not a number
      fs.writeFileSync(file, JSON.stringify(record));
      const loaded = await run(() => ({
        ids: window.__scene.repository.getState().fish.map((f) => f.id),
        status: window.__scene.repository.status,
        eggsClaimed: window.__scene.repository.getState().tank.eggsClaimed,
      }));
      expect(loaded.ids).toEqual(ids);
      expect(loaded.status).toMatchObject({ source: 'saved', problem: 'repaired' });
      expect(loaded.eggsClaimed).toBe(0);
      const copies = fs.readdirSync(records).filter((f) => f.startsWith('fishtank-damaged-'));
      expect(copies).toHaveLength(1);
      expect(JSON.parse(fs.readFileSync(path.join(records, copies[0]), 'utf8'))).toEqual(record);
      expect(JSON.parse(fs.readFileSync(file, 'utf8')).state.tank.eggsClaimed).toBe(0);
    } finally {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });

  test('a record from a newer version is left alone', async () => {
    const dataDir = makeDataDir();
    try {
      fs.mkdirSync(path.join(dataDir, 'records'), { recursive: true });
      const file = path.join(dataDir, 'records', 'fishtank.json');
      const newer = JSON.stringify({ schemaVersion: 99, state: { from: 'the future' } });
      fs.writeFileSync(file, newer);
      const app = await launch({ dataDir });
      try {
        const result = await app.page.evaluate(() => {
          window.__scene.fishtank.onMenu('feed');
          return window.__scene.repository.status.problem;
        });
        expect(result).toBe('newer');
      } finally {
        await app.close();
      }
      expect(fs.readFileSync(file, 'utf8')).toBe(newer);
    } finally {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });
});

test('the reef has a crab on the sand; a click on it makes it scuttle away and changes no game number (DEC-120)', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(`(async () => {
      const { fishtank, scene, repository } = window.__scene;
      const before = JSON.stringify(repository.getState().tank);
      const crab = scene.crabs.crabs[0];
      const start = crab.view.node.x;
      const still = crab.view.shape.positions.slice();
      const hit = scene.crabs.hit(crab.view.node.x, crab.view.node.y - 3);
      const click = scene.click(crab.view.node.x, crab.view.node.y - 3);
      // Looked at while it runs: standing still, its legs are where they were.
      for (let t = 0; t < 0.3; t += 1 / 30) fishtank.update(1 / 30);
      const legsMoved = crab.view.shape.positions.some((v, i) => Math.abs(v - still[i]) > 0.05);
      for (let t = 0; t < 2.2; t += 1 / 30) fishtank.update(1 / 30);
      return {
        count: scene.crabs.crabs.length,
        hit: hit === crab,
        click,
        moved: Math.abs(crab.view.node.x - start),
        tankSame: JSON.stringify(repository.getState().tank) === before,
        legsMoved,
        onSand: crab.view.node.y > scene.layout.sandTop,
      };
    })()`);
    expect([1, 2]).toContain(result.count);
    expect(result.hit).toBe(true);
    expect(result.click).toMatchObject({ ok: true, touched: 'crab' });
    expect(result.moved).toBeGreaterThan(10);
    expect(result.tankSame).toBe(true);
    expect(result.onSand).toBe(true);
    expect(result.legsMoved).toBe(true);
  } finally {
    await close();
  }
});
