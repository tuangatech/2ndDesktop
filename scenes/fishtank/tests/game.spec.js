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
      const { scene, tank } = window.__scene;
      const layout = scene.layout;
      const before = JSON.stringify(tank.getFish());
      // dropAt, not click: a fish may be at that spot, and a click on a fish only touches it.
      const drop = (i) => scene.dropAt(layout.width * (0.15 + 0.1 * i), layout.height * 0.3);
      const rounds = [];
      for (let round = 0; round < 4; round++) {
        const six = [0, 1, 2, 3, 4, 5].map((i) => { const r = drop(i); return r.ok || r.reason; });
        const inWater = scene.food.inWater;
        step(40);
        rounds.push({ six, inWater, left: scene.food.pellets.length });
      }
      return { rounds, same: JSON.stringify(tank.getFish()) === before };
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
      const { scene, tank, fishtank } = window.__scene;
      const band = scene.layout.dropBand;
      fishtank.onMenu('feed'); // six fish, room for five
      const first = scene.food.pellets.map((p) => ({ x: (p.x0 - band.x) / band.width, y: (p.y - band.y) / band.height }));
      fishtank.onMenu('feed'); // the water is full
      const again = scene.food.inWater;
      step(30);
      tank.dev.setFish([{ species: 'clownfish' }, { species: 'angelfish' }]);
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
    // The tray's action reached the host too: it answers the first-launch hint.
    await expect(page.locator('#hint')).not.toHaveClass(/show/);
  } finally {
    await close();
  }
});

// DEC-227: every fish comes to a click on the water or a double click on the desktop.
test('every fish comes to a click on the water, and to a double click on the desktop', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(() => {
      const { scene, fishtank, clock } = window.__scene;
      clock.setSpeed(0);
      const { width, height } = scene.layout;
      const spot = { x: width * 0.5, y: height * 0.4 };
      const visits = (bring) => {
        for (const crab of scene.crabs.crabs) crab.view.node.x = -1000;
        const fish = [...scene.fishes.values()];
        fish.forEach((f, i) => f.placeAt(i % 2 ? width * 0.05 : width * 0.95, height * 0.6));
        bring();
        const called = fish.filter((f) => f.guest).length;
        const near = new Set();
        for (let t = 0; t < 30; t += 1 / 30) {
          fishtank.update(1 / 30);
          for (const f of fish)
            if (Math.hypot(f.pos.x - spot.x, f.pos.y - spot.y) < 110 * scene.layout.unit)
              near.add(f.id);
        }
        return { called, came: near.size, stillThere: fish.filter((f) => f.guest).length };
      };
      return {
        click: visits(() => fishtank.click(spot.x, spot.y)),
        double: visits(() => fishtank.drop(spot.x, spot.y)),
      };
    });
    const all = { called: 6, came: 6, stillThere: 0 };
    expect(result).toEqual({ click: all, double: all });
  } finally {
    await close();
  }
});

// DEC-229: on the desktop the tank is told what the taskbar or Dock covers, and its floor stands on it.
test('on the desktop the sea floor stands on the taskbar or Dock', async () => {
  const { page, close } = await launch({ env: { DESKTOP2_MODE: 'desktop' } });
  try {
    await expect
      .poll(() =>
        page.evaluate(() => {
          const { scene, host } = window.__scene;
          const { floor, height } = scene.layout;
          return Math.abs(height - host.safeArea.get().bottom - floor);
        }),
      )
      .toBeLessThan(1);
    // What the run saw, so a report shows whether there was anything to stand on.
    console.log(
      'safe area:',
      await page.evaluate(() => JSON.stringify(window.__scene.host.safeArea.get())),
    );
  } finally {
    await close();
  }
});

// DEC-227: the fish meet inside the water they can swim in, not in a corner they never all reach.
test('a click low in a corner calls the fish a little inside it', async () => {
  const { page, close } = await launch();
  try {
    const off = await page.evaluate(() => {
      const { scene, fishtank, clock } = window.__scene;
      clock.setSpeed(0);
      const { width, height, swim, unit } = scene.layout;
      fishtank.drop(width - 1, height - 1);
      const inset = 40 * unit;
      return {
        x: scene.gathering.x - (swim.x + swim.width - inset),
        y: scene.gathering.y - (swim.y + swim.height - inset),
      };
    });
    expect(off).toEqual({ x: 0, y: 0 });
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

test('the tank is the same on every launch, and nothing is saved (DEC-131)', async () => {
  const look = () => {
    const { scene, tank } = window.__scene;
    return {
      fish: tank.getFish(),
      seed: tank.seed,
      sprites: scene.fishes.size,
      crabs: scene.crabs.crabs.length,
    };
  };
  const dataDir = makeDataDir();
  try {
    // Two launches with different random seeds: the fish, their seeds and the scenery do not depend on them.
    const first = await launch({ dataDir, env: { DESKTOP2_SEED: '1' } });
    let one;
    try {
      await first.page.evaluate(() => window.__scene.fishtank.onMenu('feed'));
      one = await first.page.evaluate(look);
    } finally {
      await first.close();
    }
    const second = await launch({ dataDir, env: { DESKTOP2_SEED: '2' } });
    let two;
    try {
      two = await second.page.evaluate(look);
    } finally {
      await second.close();
    }
    expect(one.fish).toHaveLength(6);
    expect(two).toEqual(one);
    // The tank writes no record: a folder without one stays without.
    expect(fs.existsSync(path.join(dataDir, 'records', 'fishtank.json'))).toBe(false);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('a record left by an older build is ignored and left alone (DEC-131)', async () => {
  const dataDir = makeDataDir();
  try {
    const records = path.join(dataDir, 'records');
    fs.mkdirSync(records, { recursive: true });
    const file = path.join(records, 'fishtank.json');
    const old = JSON.stringify({
      schemaVersion: 1,
      state: {
        tank: { decorSeed: 5, hintShown: true },
        fish: [{ id: 'x', species: 'clownfish', seed: 5 }],
      },
    });
    fs.writeFileSync(file, old);
    const app = await launch({ dataDir });
    try {
      const result = await app.page.evaluate(() => {
        window.__scene.fishtank.onMenu('feed');
        const { tank } = window.__scene;
        return {
          count: tank.getFish().length,
          seed: tank.seed,
          ids: tank.getFish().map((f) => f.id),
        };
      });
      expect(result.count).toBe(6);
      expect(result.seed).not.toBe(5);
      expect(result.ids).not.toContain('x');
    } finally {
      await app.close();
    }
    expect(fs.readFileSync(file, 'utf8')).toBe(old);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('the reef has a crab on the sand; a click on it makes it scuttle away and changes no game number (DEC-120)', async () => {
  const { page, close } = await launch();
  try {
    const result = await page.evaluate(`(async () => {
      const { fishtank, scene, tank } = window.__scene;
      const before = JSON.stringify(tank.getFish());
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
        tankSame: JSON.stringify(tank.getFish()) === before,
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
