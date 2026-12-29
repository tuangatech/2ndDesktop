import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from '../../../tests/e2e/helpers.js';

// The lake in the real page (the contract test, tests/e2e/contract.spec.js, already runs it through create, resize, updates,
// pause and resume, serialize and dispose): the scene is chosen by the main process, shows its layers in order and keeps
// no record.
const lakeDir = () => {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'lake' }));
  return dir;
};

test.describe('the lake scene', () => {
  test('runs with its layers in order, a status line, no tray items and no record', async () => {
    const dir = lakeDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const info = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank; // the active scene, whatever its name (the key is older than the scenes)
        return {
          id: scene.id,
          layers: scene.root.children[0].children.map((c) => c.label),
          menu: scene.menuItems(),
          status: scene.status(),
          state: scene.serialize(),
        };
      });
      expect(info.id).toBe('lake');
      expect(info.layers).toEqual(
        [
          'sky',
          'stars',
          'sun-moon',
          'clouds',
          'mountains',
          'ridge',
          'forest',
          'mist',
          'water',
          'banks-back',
          'trees-back',
          'trees-front',
          'banks',
          'litter',
          'foreground',
          'falling',
        ].map((name) => `layer-${name}`),
      );
      expect(info.menu).toEqual([]);
      expect(info.status.line).toMatch(
        /^Lake: (spring|summer|autumn|winter) (morning|afternoon|evening|night|dawn|dusk), [a-z ,]+$/,
      );
      expect(info.state).toEqual({});
      expect(fs.existsSync(path.join(dir, 'records', 'lake.json'))).toBe(false);
    } finally {
      await run?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('keeps the whole design on the screen at 16:9, 4:3, 21:9 and a portrait window', async () => {
    const dir = lakeDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const fits = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        const out = {};
        for (const [name, w, h] of [
          ['wide', 1920, 1080],
          ['four-three', 1440, 1080],
          ['ultrawide', 2560, 1080],
          ['portrait', 800, 1200],
        ]) {
          scene.resize(w, h);
          out[name] = { ...scene.debug.fit(), world: scene.root.children[0].scale.x };
        }
        return out;
      });
      expect(fits.wide).toMatchObject({ scale: 1, width: 1920, top: 0, world: 1 });
      expect(fits['four-three']).toMatchObject({ scale: 1, width: 1440, top: 0 });
      expect(fits.ultrawide.width).toBeCloseTo(2560, 6);
      expect(fits.portrait.scale).toBeCloseTo(800 / 1440, 6);
      expect(fits.portrait.top).toBeGreaterThan(0);
      expect(fits.portrait.world).toBeCloseTo(800 / 1440, 6);
    } finally {
      await run?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('draws the land again only when the width it shows changes', async () => {
    const dir = lakeDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const counts = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        scene.resize(1920, 1080);
        const first = scene.debug.redraws();
        scene.resize(3840, 2160); // the same shape: the same width in units
        const same = scene.debug.redraws();
        scene.resize(2560, 1080); // wider
        const wider = scene.debug.redraws();
        return { first, same, wider };
      });
      expect(counts.same).toBe(counts.first);
      expect(counts.wider).toBe(counts.first + 1);
    } finally {
      await run?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  test('draws the reflection about once a second, and slides its rows with the clock', async () => {
    const dir = lakeDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const out = await run.page.evaluate(async () => {
        const scene = window.__scene.fishtank;
        scene.resize(1920, 1080);
        const first = scene.debug.water();
        scene.resize(1920, 1080); // the same size: nothing is built again
        const same = scene.debug.water();
        scene.update(0.5);
        const half = scene.debug.water().reflections;
        scene.update(0.6);
        const later = scene.debug.water();
        scene.resize(1440, 1080); // a new width: a new reflection
        const narrow = scene.debug.water();
        scene.resize(1920, 1080);
        const before = scene.debug.water().offsets;
        await new Promise((r) => setTimeout(r, 400));
        scene.update(0.01);
        const after = scene.debug.water().offsets;
        return {
          first,
          same,
          half,
          later,
          narrow,
          moved: before.some((x, i) => x !== after[i]),
        };
      });
      const n = out.first.reflections; // the page's own sizes came first
      expect(out.first.rows).toBeGreaterThan(80);
      expect(out.same.reflections).toBe(n); // the same size: nothing drawn again
      expect(out.half).toBe(n); // half a second: not yet
      expect(out.later.reflections).toBe(n + 1); // a second: drawn again
      expect(out.narrow.size[0]).toBeLessThan(out.first.size[0]);
      expect(out.narrow.reflections).toBe(n + 2); // a new width: a new reflection
      expect(out.moved).toBe(true); // the rows slid with the clock
    } finally {
      await run?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  test('shows the light of the day: one sky, the sun or the moon, the sky drawn again only when its look moves', async () => {
    const dir = lakeDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const out = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        scene.resize(1920, 1080);
        const first = scene.debug.light();
        scene.update(2.1); // the light is read again: the same minute gives the same sky
        scene.update(2.1);
        const later = scene.debug.light();
        scene.resize(2560, 1080); // a wider screen draws the stars again, not the sky
        return {
          first,
          later,
          wide: scene.debug.light(),
          shade: scene.debug.year().winter.shade, // the litter and the ice are in the light of the banks
        };
      });
      expect(out.later.skyRedraws).toBe(out.first.skyRedraws);
      expect(out.wide.skyRedraws).toBe(out.first.skyRedraws);
      expect(out.first.sun === null || out.first.moon === null).toBe(true);
      expect(out.first.grade).toMatch(/^#[0-9a-f]{6}$/);
      expect(out.shade).toBe(parseInt(out.first.grade.slice(1), 16));
    } finally {
      await run?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('reads the world at once after a jump of the clock', async () => {
    const dir = lakeDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const night = await run.page.evaluate(() => {
        const { clock, fishtank: scene } = window.__scene;
        const at = (hour) => {
          const d = new Date(clock.now());
          d.setHours(hour, 0, 0, 0);
          clock.set(d.getTime());
          scene.resume();
          return scene.debug.light().tod.night;
        };
        return { noon: at(12), midnight: at(0) };
      });
      expect(night.noon).toBeLessThan(0.1);
      expect(night.midnight).toBeGreaterThan(0.9);
    } finally {
      await run?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('shows every tree in the look of the day, with nothing left to paint, and frees what it shows no more', async () => {
    const dir = lakeDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      // The test sets the clock itself, so it gives the same answer at any hour. A scene of its own is made at each moment
      // (the page's own was made at the hour of the run): what it shows is its first look.
      const out = await run.page.evaluate(async () => {
        const { clock, host, create } = window.__scene;
        clock.setSpeed(0);
        const sun = host.time.sun(new Date(2026, 9, 20, 12).getTime()); // an October day, no snow
        const open = async (at) => {
          clock.set(at);
          const scene = await create(host);
          scene.resize(1920, 1080);
          return scene;
        };
        const step = (scene) => {
          for (let i = 0; i < 40; i++) scene.update(0.07); // more frames than there are trees
          return scene.debug.year();
        };

        const noonScene = await open(sun.noon);
        const noon = { first: noonScene.debug.year(), later: step(noonScene) };
        const trees = noonScene.debug.trees().length;
        noonScene.dispose();

        const lowScene = await open(sun.sunset - 10 * 60_000); // a low sun: the trees have a rim
        const low = { first: lowScene.debug.year(), later: step(lowScene) };
        clock.set(sun.noon); // the rims go, a tree in a frame
        lowScene.resume();
        low.atNoon = step(lowScene);
        lowScene.dispose();
        return { noon, low, trees };
      });
      for (const { first, later } of [out.noon, out.low]) {
        expect(first.looks).toHaveLength(out.trees);
        expect(first.pending).toBe(0);
        expect(later.pending).toBe(0);
        // a trunk or a conifer, a crown and a rim: never more textures than that (a crown of the same look is shared)
        expect(first.textures).toBeLessThanOrEqual(out.trees * 3);
        expect(first.winter.leaves).toBeGreaterThan(100);
        expect(later.textures).toBe(first.textures);
      }
      expect(out.low.first.textures).toBeGreaterThan(out.noon.first.textures); // the rims are there
      expect(out.low.atNoon.pending).toBe(0);
      expect(out.low.atNoon.textures).toBe(out.noon.first.textures); // and are freed when the sun is high
    } finally {
      await run?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('moves with the weather and the wind, and stands still with reduced motion', async () => {
    const dir = lakeDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const out = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        scene.resize(1920, 1080);
        for (let i = 0; i < 10; i++) scene.update(0.07);
        const moving = {
          weather: scene.debug.weather(),
          trees: scene.debug.trees().map((t) => t.skew),
        };
        scene.onSettings({ reducedMotion: true });
        scene.update(0.07);
        const still = {
          weather: scene.debug.weather(),
          trees: scene.debug.trees().map((t) => t.skew),
        };
        scene.onSettings({ reducedMotion: false });
        return { moving, still };
      });
      const { moving, still } = out;
      expect(moving.weather.kinds).toEqual([
        'fish',
        'flock',
        'heron',
        'deer',
        'fardeer',
        'ducks',
        'dragonflies',
        'nearfly',
        'butterflies',
        'nearwings',
        'geese',
        'meteor',
        'flurry',
      ]);
      expect(moving.weather.reduced).toBe(false);
      for (const n of Object.values(moving.weather.counts)) expect(n).toBeGreaterThanOrEqual(0);
      expect(moving.weather.fall.made).toBeLessThanOrEqual(420 + 360 + 36 + 50 + 26);
      expect(moving.trees.every(Number.isFinite)).toBe(true);
      expect(moving.trees.some((v) => v !== 0)).toBe(true); // the wind moves them
      expect(still.weather.reduced).toBe(true);
      expect(still.trees.every((v) => v === 0)).toBe(true);
      expect(still.weather.visitors).toEqual({
        fish: false,
        flock: false,
        heron: false,
        deer: false,
        fardeer: false,
        ducks: false,
        dragonflies: false,
        nearfly: false,
        butterflies: false,
        nearwings: false,
        geese: false,
        meteor: false,
        flurry: false,
      });
    } finally {
      await run?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('comes lively, and hears the choice of calm (DEC-234)', async () => {
    const dir = lakeDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const out = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        const odds = () => scene.debug.weather().odds;
        const first = odds();
        scene.onOption('animals', 'calm');
        const calm = odds();
        scene.onOption('animals', 'lively');
        return { first, calm, back: odds() };
      });
      expect(out).toEqual({ first: 3.5, calm: 1, back: 3.5 });
    } finally {
      await run?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('holds each tree to its bank when the screen is wider', async () => {
    const dir = lakeDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const out = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        scene.resize(1920, 1080);
        const wide = scene.debug.trees();
        scene.resize(2560, 1080); // 640 units wider
        return { wide, wider: scene.debug.trees() };
      });
      expect(out.wide.length).toBeGreaterThanOrEqual(16);
      out.wide.forEach((t, i) => {
        const dx = out.wider[i].x - t.x;
        expect(dx).toBeCloseTo(t.anchor === 'left' ? 0 : 640, 6); // a bank's trees move with its edge
        expect(out.wider[i].y).toBe(t.y);
        expect(t.y).toBeGreaterThan(600); // on a bank or its mound
        expect(t.y).toBeLessThan(740);
      });
    } finally {
      await run?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('skips a pebble where the water is clicked, three at most, and nothing elsewhere', async () => {
    const dir = lakeDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      /** Sets the clock `ms` after a fixed moment, draws a frame and reads what the pebble shows. */
      const frame = (ms) =>
        run.page.evaluate((after) => {
          const { clock, fishtank: scene } = window.__scene;
          clock.setSpeed(0);
          clock.set(new Date(2026, 9, 20, 12).getTime() + after);
          scene.update(0);
          return scene.debug.pebble();
        }, ms);
      /** A point of the design on the screen. */
      const screen = (x, y) =>
        run.page.evaluate(
          ([dx, dy]) => {
            const f = window.__scene.fishtank.debug.fit();
            return [f.x + dx * f.scale, f.y + dy * f.scale];
          },
          [x, y],
        );
      await frame(0);
      await run.page.mouse.click(...(await screen(600, 300))); // the sky
      expect((await frame(0)).throws).toBe(0);
      const wide = await run.page.evaluate(() => window.__scene.fishtank.debug.fit().width);
      await run.page.mouse.click(...(await screen(wide - 160, 1010))); // the flower bank of the corner
      expect((await frame(0)).throws).toBe(0);
      await run.page.mouse.click(...(await screen(600, 850))); // the water
      expect(await frame(300)).toMatchObject({ throws: 1, stones: 1 });
      expect((await frame(1000)).drops).toBeGreaterThan(0);
      // a double click on the bare desktop comes in as `drop`; a fourth stone at once is not thrown
      for (const x of [300, 500, 700]) {
        const [px, py] = await screen(x, 900);
        await run.page.evaluate(([a, b]) => window.__scene.fishtank.drop(a, b), [px, py]);
      }
      expect((await frame(1100)).throws).toBe(3);
      expect(await frame(20_000)).toMatchObject({ throws: 0, stones: 0, drops: 0 });
    } finally {
      await run?.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
