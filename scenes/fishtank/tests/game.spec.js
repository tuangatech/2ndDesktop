import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from '../../../tests/e2e/helpers.js';

// Steps the scene by simulated time, so a test does not have to wait for the real clock.
const stepScene = `(seconds) => {
  const { fishtank } = window.__scene;
  for (let t = 0; t < seconds; t += 1 / 30) fishtank.update(1 / 30);
}`;

test('flakes can be dropped any time, never more than 5 in the water, and no number changes (DEC-125)', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(`(async () => {
      const step = ${stepScene};
      const { scene, repository } = window.__scene;
      const layout = scene.layout;
      const before = JSON.stringify(repository.getState().fish);
      // dropAt, not click: a fish may be at that spot, and a click on a fish only touches it.
      const drop = (i) => scene.dropAt(layout.width * (0.15 + 0.1 * i), layout.height * 0.3);
      const rounds = [];
      for (let round = 0; round < 4; round++) {
        const six = [0, 1, 2, 3, 4, 5].map((i) => { const r = drop(i); return r.ok || r.reason; });
        const inWater = scene.food.inWater;
        step(40);
        rounds.push({ six, inWater, left: scene.food.pellets.length });
      }
      return { rounds, same: JSON.stringify(repository.getState().fish) === before };
    })()`);
    for (const round of result.rounds) {
      expect(round).toEqual({ six: [true, true, true, true, true, 'full'], inWater: 5, left: 0 });
    }
    expect(result.same).toBe(true);
  } finally {
    await close();
  }
});

test('Feed fish drops one flake for each fish, as many as fit, spread just under the surface', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(`(async () => {
      const step = ${stepScene};
      const { scene, repository, fishtank } = window.__scene;
      const band = scene.layout.dropBand;
      fishtank.onMenu('feed'); // six fish, room for five
      const first = scene.food.pellets.map((p) => ({ x: (p.x0 - band.x) / band.width, y: (p.y - band.y) / band.height }));
      fishtank.onMenu('feed'); // the water is full
      const again = scene.food.inWater;
      step(30);
      repository.dev.setFish([{ species: 'clownfish' }, { species: 'angelfish' }]);
      fishtank.onMenu('feed');
      const two = scene.food.inWater;
      step(30);
      return { first, again, two, left: scene.food.pellets.length };
    })()`);
    expect(result.first).toHaveLength(5);
    result.first.forEach((flake, i) => {
      // Each in its own fifth of the width, inside the band.
      expect(flake.x).toBeGreaterThanOrEqual(i / 5);
      expect(flake.x).toBeLessThanOrEqual((i + 1) / 5);
      expect(flake.y).toBeGreaterThanOrEqual(0);
      expect(flake.y).toBeLessThanOrEqual(1);
    });
    expect(result.again).toBe(5);
    expect(result.two).toBe(2);
    expect(result.left).toBe(0);
  } finally {
    await close();
  }
});

test('flakes dropped on a tank that is not drawn wait and are eaten when it draws again', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(`(async () => {
      const step = ${stepScene};
      const { scene, fishtank } = window.__scene;
      scene.setVisible(false);
      fishtank.onMenu('feed');
      const hidden = scene.food.inWater;
      scene.setVisible(true);
      step(40);
      return { hidden, left: scene.food.pellets.length };
    })()`);
    expect(result).toEqual({ hidden: 5, left: 0 });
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
    expect(first.name).toBe('Fish Tank');
    expect(first.line ?? null).toBeNull(); // no status line: the tray shows the product name
    expect(first.diagnostics).toBe('Fish: 6');
    expect(first.items.map((item) => item.id)).toEqual(['feed']);
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.send('scene:action', 'feed'),
    );
    await page.waitForFunction(() => window.__scene.repository.getState().tank.hintShown);
  } finally {
    await close();
  }
});

test('a click goes to a fish first, then the water, and the sand drops nothing', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(() => {
      const { scene } = window.__scene;
      const fish = [...scene.fishes.values()];
      const total = () => scene.food.inWater;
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

test.describe('the saved record', () => {
  const readRecord = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

  test('quit and relaunch keeps the fish', async () => {
    const dataDir = makeDataDir();
    try {
      let saved;
      const first = await launch({ dataDir });
      try {
        saved = await first.page.evaluate(() => {
          window.__scene.fishtank.onMenu('feed');
          return window.__scene.repository.getState();
        });
      } finally {
        await first.close();
      }
      const second = await launch({ dataDir });
      try {
        const loaded = await second.page.evaluate(() => ({
          state: window.__scene.repository.getState(),
          status: window.__scene.repository.status,
        }));
        expect(loaded.status).toMatchObject({ source: 'saved', problem: null });
        expect(loaded.state).toEqual(saved);
      } finally {
        await second.close();
      }
    } finally {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });

  // A record of an older build has growth and meals (DEC-125), eggs (DEC-124) and pellets (DEC-120).
  test('a record of an older build loads quietly: its old fields go and the fish stay', async () => {
    const dataDir = makeDataDir();
    try {
      const first = await launch({ dataDir });
      const file = first.recordFile;
      await first.page.evaluate(() => window.__scene.fishtank.onMenu('feed'));
      await first.close();

      const record = readRecord(file);
      const plain = structuredClone(record.state);
      Object.assign(record.state.tank, {
        floatingPellets: 9,
        pelletsUpdatedAt: Date.now(),
        stash: 17,
        eggsClaimed: 1,
        totalFed: 12,
      });
      for (const fish of record.state.fish) {
        Object.assign(fish, { growthPoints: 0, mealsAt: [Date.now()], lastFedAt: Date.now() });
      }
      fs.writeFileSync(file, JSON.stringify(record));
      const second = await launch({ dataDir });
      const loaded = await second.page.evaluate(() => ({
        status: window.__scene.repository.status,
        state: window.__scene.repository.getState(),
        fishSprites: window.__scene.scene.fishes.size,
      }));
      await second.close();
      expect(loaded.status).toMatchObject({ source: 'saved', problem: null });
      expect(loaded.state).toEqual(plain);
      expect(loaded.fishSprites).toBe(6);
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

  test('a record with a damaged value is repaired: the fish stay and the original is kept beside it', async () => {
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
      record.state.fish[0].createdAt = 'long ago'; // not a number
      fs.writeFileSync(file, JSON.stringify(record));
      const loaded = await run(() => ({
        ids: window.__scene.repository.getState().fish.map((f) => f.id),
        status: window.__scene.repository.status,
      }));
      expect(loaded.ids).toEqual(ids);
      expect(loaded.status).toMatchObject({ source: 'saved', problem: 'repaired' });
      const copies = fs.readdirSync(records).filter((f) => f.startsWith('fishtank-damaged-'));
      expect(copies).toHaveLength(1);
      expect(JSON.parse(fs.readFileSync(path.join(records, copies[0]), 'utf8'))).toEqual(record);
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      expect(typeof saved.state.fish[0].createdAt).toBe('number');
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
