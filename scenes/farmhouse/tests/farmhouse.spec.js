import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from '../../../tests/e2e/helpers.js';

// The farm house in the real page (the contract test, tests/e2e/contract.spec.js, already runs it through create, resize,
// updates, pause and resume, serialize and dispose): the scene is chosen by the main process, it saves its record, it
// shows its layers in order, and a switch to the tank and back keeps the record.
const switchTo = (run, id) =>
  run.app.evaluate((_electron, wanted) => globalThis.__desktop2Test.switchScene(wanted), id);
const ready = (run) => run.page.waitForFunction(() => window.__ready === true);
const recordOf = (dir) => path.join(dir, 'records', 'farmhouse.json');
// The scene is a function of the clock, so a test that needs a known moment shows it with `debug.setTime` (and a clear sky
// with `debug.preview`), whatever the time and the weather of the day it runs: at night the animals are in the barn.
const NOON = `(() => {
  const scene = window.__scene.fishtank;
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  scene.debug.preview({ kind: 'clear' });
  scene.debug.setTime(d.getTime());
})()`;
const farmhouseDir = () => {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'farmhouse' }));
  return dir;
};

test.describe('the farm house scene', () => {
  test('runs with its layers in order, a status line and the Scatter hay item', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const built = await run.page.evaluate(() => window.__scene.fishtank.debug.art().builds);
      await run.page.evaluate(NOON);
      const info = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        const view = scene.debug.view();
        return {
          id: scene.id,
          layers: scene.root.children[0].children.map((c) => c.label),
          menu: scene.menuItems(),
          status: scene.status(),
          season: view.slow.season.name,
          animals: view.motion.animals.length,
          art: scene.debug.art(),
          shown: scene.debug.shown(),
          view,
        };
      });
      expect(info.id).toBe('farmhouse');
      expect(info.layers).toEqual([
        'layer-sky',
        'layer-ridges',
        'layer-forest',
        'layer-lawn',
        'layer-trees-back',
        'layer-house',
        'layer-trees-front',
        'layer-drive-truck',
        'layer-field',
        'layer-fence',
        'layer-animals',
        'layer-weather',
        'layer-grade',
      ]);
      // The previews of the season and the weather are the host's (`host.world.preview`), not tray items.
      expect(info.menu.map((item) => item.id)).toEqual(['hay']);
      expect(info.menu[0]).toEqual({ id: 'hay', label: 'Scatter hay', enabled: true });
      // The line names where the weather comes from (the host's `host.world`): the test pins a time and a weather, so it is a preview.
      expect(info.status.line).toMatch(/\((simulated|preview) weather\)$/);
      // The temperature is written the way of the computer's region (`host.format`), whatever the place.
      expect(info.status.line).toMatch(/, -?\d+ °[CF] \(/);
      expect(['spring', 'summer', 'autumn', 'winter']).toContain(info.season);
      expect(info.animals).toBe(7);
      // The pictures are drawn once: sky, far ridge, drive, truck, mid ridge, hill, lawn, house, barn, field, fence (11) and eight trees.
      expect(built).toBe(19 + 1); // and the hay; the animals are 3D meshes, no coat is drawn (DEC-138)
      // What is on show follows the view: each window's light, the smoke and the truck.
      for (const [id, light] of Object.entries(info.view.slow.lights)) {
        expect(info.shown.lights[id]).toBeCloseTo(light > 0.01 ? light : 0, 5);
      }
      // The seven animals are on show where the view puts them, bigger when nearer, and the hay is not out.
      expect(info.shown.animals).toHaveLength(7);
      for (const a of info.shown.animals) {
        const want = info.view.motion.animals.find((m) => m.id === a.id);
        expect(a.x).toBeCloseTo(want.x * 2100, 3);
        expect(a.scale).toBeCloseTo(want.scale, 5);
      }
      expect(info.shown.hay).toBe(0);
      expect(info.shown.truck.visible).toBe(info.view.motion.truck.visible);
      await expect.poll(() => fs.existsSync(recordOf(dir)), { timeout: 10_000 }).toBe(true);
      const saved = JSON.parse(fs.readFileSync(recordOf(dir), 'utf8'));
      expect(saved).toMatchObject({ opened: 1 });
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('Scatter hay works once and then asks to wait (R12)', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      await run.page.evaluate(NOON);
      const result = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        scene.onMenu('hay');
        scene.update(0);
        return { after: scene.menuItems()[0], started: scene.debug.hay().startedAt !== null };
      });
      expect(result.started).toBe(true);
      // A few seconds in, the three that come are walking to the hay and it is on show (the others go on with their day, DEC-112).
      await run.page.waitForTimeout(3000);
      const later = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        scene.update(0);
        return {
          hay: scene.debug.shown().hay,
          poses: scene.debug.view().motion.animals.map((a) => a.pose),
        };
      });
      expect(later.hay).toBeGreaterThan(0);
      expect(later.poses.filter((pose) => pose === 'walk').length).toBeGreaterThanOrEqual(3);
      expect(result.after).toEqual({
        id: 'hay',
        label: 'Scatter hay (wait a moment)',
        enabled: false,
      });
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('a click in the window scatters hay, which Windows has no tray item for (DEC-244)', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      await run.page.evaluate(NOON);
      const hayStarted = () =>
        run.page.evaluate(() => window.__scene.fishtank.debug.hay().startedAt !== null);
      expect(await hayStarted()).toBe(false);
      const size = await run.page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
      await run.page.mouse.click(size.width / 2, size.height * 0.75);
      await expect.poll(hayStarted).toBe(true);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('a preview of rain, snow, fog and a storm shows the weather; letting go brings the simulation back', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const shown = (next) =>
        run.page.evaluate(async (preview) => {
          const scene = window.__scene.fishtank;
          await scene.debug.preview(preview);
          scene.update(0.05);
          return { status: scene.status().line, weather: scene.debug.shown().weather };
        }, next);
      const rain = await shown({ kind: 'rain' });
      expect(rain.weather.rain).toBeGreaterThan(50);
      expect(rain.weather.clouds).toBeGreaterThan(5);
      expect(rain.weather.snow).toBe(0);
      const snow = await shown({ kind: 'snow' });
      expect(snow.weather.snow).toBeGreaterThan(50);
      expect(snow.weather.rain).toBe(0);
      const storm = await shown({ kind: 'storm' });
      expect(storm.weather.rain).toBeGreaterThan(200);
      // The pools grow to what the weather asked for and keep it (DEC-162): the snow's sprites are still there in the storm.
      expect(storm.weather.made).toBeGreaterThanOrEqual(storm.weather.rain + snow.weather.snow);
      expect(storm.weather.made).toBeLessThanOrEqual(866);
      const fog = await shown({ kind: 'fog' });
      expect(fog.weather.made).toBeGreaterThanOrEqual(storm.weather.made);
      expect(fog.weather.fog.every((alpha) => alpha > 0)).toBe(true);
      const winter = await shown({ season: 'winter', kind: 'snow' });
      expect(winter.status).toMatch(/^Winter, snow/);
      // The simulation is back when the preview is let go.
      const back = await shown({});
      expect(back.status).toMatch(/\(simulated weather\)$/);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('keeps the textures of what is hidden for long on the graphics card (the animals in the barn all night)', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      await ready(run);
      // Pixi unloads a texture that nothing has drawn for a minute and uploads it again from its image, which our textures
      // no longer have: they would come back empty (the animals as shadows only, DEC-82).
      const gc = await run.page.evaluate(() => window.__scene.app.renderer.gc.enabled);
      expect(gc).toBe(false);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('shows the tulips of spring at their size, and the holly berries of winter', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      await ready(run);
      const garden = (season) =>
        run.page.evaluate(async (wanted) => {
          const scene = window.__scene.fishtank;
          await scene.debug.preview({ season: wanted, kind: 'clear' });
          scene.update(0.05);
          return scene.debug.shown().garden;
        }, season);
      const spring = await garden('spring');
      expect(spring.tulips).toBeGreaterThan(5);
      expect(spring.open).toBeGreaterThan(5);
      // A flower is a few units wide (a cup of about 12 on a stem of 20), not as wide as the bed's spacing.
      expect(spring.flowerWidth).toBeGreaterThan(8);
      expect(spring.flowerWidth).toBeLessThan(20);
      expect(spring.berries).toBe(0);
      const winter = await garden('winter');
      expect(winter.tulips).toBe(0);
      expect(winter.berries).toBe(3);
      const summer = await garden('summer');
      expect(summer.tulips + summer.berries).toBe(0);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('every season with every kind of weather draws without an error and shows the weather it should', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const errors = [];
      run.page.on('pageerror', (error) => errors.push(error.message));
      run.page.on(
        'console',
        (message) => message.type() === 'error' && errors.push(message.text()),
      );
      const result = await run.page.evaluate(async () => {
        const scene = window.__scene.fishtank;
        const rows = [];
        for (const season of ['spring', 'summer', 'autumn', 'winter']) {
          for (const kind of ['clear', 'cloudy', 'fog', 'rain', 'snow', 'storm']) {
            await scene.debug.preview({ season, kind });
            scene.update(0.05);
            const shown = scene.debug.shown().weather;
            rows.push({ season, kind, status: scene.status().line, shown });
          }
        }
        await scene.debug.preview({});
        return { rows, art: scene.debug.art() };
      });
      expect(result.rows).toHaveLength(24);
      for (const { season, kind, status, shown } of result.rows) {
        expect(status.toLowerCase(), `${season} ${kind}`).toContain(season);
        expect(status, `${season} ${kind}`).toContain(kind);
        if (kind === 'rain' || kind === 'storm') expect(shown.rain).toBeGreaterThan(50);
        if (kind === 'snow') expect(shown.snow).toBeGreaterThan(50);
        if (kind === 'clear' || kind === 'cloudy' || kind === 'fog') {
          expect(shown.rain + shown.snow).toBe(0);
        }
        if (kind === 'fog') expect(shown.fog.every((alpha) => alpha > 0)).toBe(true);
      }
      expect(errors).toEqual([]);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('a preview of the season and the weather changes the view through a dip', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      // Runs the dip to its end by stepping the scene the way the host does: a world preview is seen by the scene at its next update.
      const settle = () =>
        run.page.evaluate(async () => {
          const scene = window.__scene.fishtank;
          let peak = 0;
          for (let i = 0; i < 400; i++) {
            scene.update(0.1);
            peak = Math.max(peak, scene.debug.dip().alpha);
            if (scene.debug.dip().phase === 'idle') break;
            await new Promise((resolve) => setTimeout(resolve, 15));
          }
          return {
            peak,
            dip: scene.debug.dip(),
            status: scene.status().line,
            labels: scene.menuItems().map((m) => m.label),
          };
        });
      const pin = async (patch) => {
        await run.page.evaluate((wanted) => window.__scene.host.world.preview.set(wanted), patch);
        return settle();
      };
      const season = await pin({ season: 'spring' });
      expect(season.peak).toBeGreaterThan(0.95); // a dip, as a change of the setting
      expect(season.dip.phase).toBe('idle');
      expect(season.status).toMatch(/^Spring/);
      expect(season.labels).toHaveLength(1); // no tray item for it (the weather lines are the host's)
      const kind = await pin({ season: 'spring', kind: 'clear' });
      expect(kind.status).toMatch(/^Spring, clear/);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('an old Seasons option and the old Fast fields of the record are ignored: the farm house shows the real date', async () => {
    const dir = makeDataDir();
    fs.writeFileSync(
      path.join(dir, 'settings.json'),
      JSON.stringify({
        activeScene: 'farmhouse',
        sceneOptions: { farmhouse: { seasons: 'fast' } },
      }),
    );
    fs.mkdirSync(path.dirname(recordOf(dir)), { recursive: true });
    fs.writeFileSync(
      recordOf(dir),
      JSON.stringify({
        schema: 1,
        opened: 3,
        seasonMode: 'fast',
        fastStartedAt: 1_700_000_000_000,
      }),
    );
    let run;
    try {
      run = await launch({ dataDir: dir });
      expect(await run.page.evaluate(() => window.__scene.fishtank.status().line)).not.toMatch(
        /Fast/,
      );
      // The record is saved again without the old fields (it keeps the count of starts).
      await expect
        .poll(() => JSON.parse(fs.readFileSync(recordOf(dir), 'utf8')).opened, { timeout: 10_000 })
        .toBe(4);
      const saved = JSON.parse(fs.readFileSync(recordOf(dir), 'utf8'));
      expect(saved).not.toHaveProperty('seasonMode');
      expect(saved).not.toHaveProperty('fastStartedAt');
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('at night and in a storm the animals are in the barn and Scatter hay is greyed; by day they are out (R12, R13)', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const look = (hour, kind) =>
        run.page.evaluate(
          ([h, k]) => {
            const scene = window.__scene.fishtank;
            const d = new Date();
            d.setHours(h, 0, 0, 0);
            scene.debug.preview({ kind: k });
            scene.debug.setTime(d.getTime());
            scene.update(0);
            const shown = scene.debug.shown();
            return {
              hay: scene.menuItems()[0],
              alphas: shown.animals.map((a) => a.alpha),
              barn: shown.barn,
              count: shown.animals.length,
              skinned: scene.debug.herd().map((a) => a.skinned),
            };
          },
          [hour, kind],
        );
      const day = await look(12, 'clear');
      expect(day.count).toBe(7);
      expect(day.alphas.every((a) => a === 1)).toBe(true);
      expect(day.hay).toEqual({ id: 'hay', label: 'Scatter hay', enabled: true });
      expect(day.barn.glow).toBe(0);
      const night = await look(2, 'clear');
      expect(night.count).toBe(7); // still seven: they are in the barn
      expect(night.alphas.every((a) => a === 0)).toBe(true);
      expect(night.hay).toEqual({
        id: 'hay',
        label: 'Scatter hay (it is barn time)',
        enabled: false,
      });
      expect(night.barn.glow).toBeGreaterThan(0.5); // the door lamp is lit all night
      // An animal in the barn is not drawn, so it is not skinned either; one that comes out is again (a settled pose).
      const again = await look(2, 'clear');
      expect(again.skinned).toEqual(night.skinned);
      const morning = await look(12, 'clear');
      expect(morning.skinned.every((n, i) => n > night.skinned[i])).toBe(true);
      // The light of the open door is under the animals, so one in front of the door hides it (DEC-136).
      expect(night.barn.lightUnderAnimals).toBe(true);
      expect(day.barn.lightUnderAnimals).toBe(true);
      const storm = await look(12, 'storm');
      expect(storm.alphas.every((a) => a < 0.05)).toBe(true);
      expect(storm.hay.enabled).toBe(false);
      const back = await look(12, 'clear');
      expect(back.alphas.every((a) => a === 1)).toBe(true);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('the owl comes on clear nights, the weathervane turns and the animals breathe in the cold (R16 to R18)', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const result = await run.page.evaluate(async () => {
        const scene = window.__scene.fishtank;
        const at = (h, m, s = 0) => {
          const d = new Date();
          d.setHours(h, m, s, 0);
          return d.getTime();
        };
        // Every half hour of the night with a clear sky: the owl is there in some and not in others.
        scene.debug.preview({ kind: 'clear' });
        const owls = [];
        for (let h = 0; h < 4; h++) {
          for (const m of [5, 35]) {
            scene.debug.setTime(at(h, m));
            owls.push(scene.debug.shown().extras.owl);
          }
        }
        scene.debug.setTime(at(12, 0));
        const noonOwl = scene.debug.shown().extras.owl;
        // The vane: its arrow's width changes over time in a calm.
        const widths = new Set();
        for (let s = 0; s < 40; s += 4) {
          scene.debug.setTime(at(12, 0, s));
          widths.add(Math.round(scene.debug.shown().extras.vane * 100));
        }
        // Breath: in a snowfall (cold) some puffs show over half a minute; in clear mild weather none.
        scene.debug.preview({ kind: 'snow' });
        let cold = 0;
        for (let s = 0; s < 30; s += 2) {
          scene.debug.setTime(at(12, 0, s) + 500);
          cold = Math.max(cold, scene.debug.shown().extras.breath);
        }
        scene.debug.preview({ kind: 'clear', season: 'summer' });
        let mild = 0;
        for (let s = 0; s < 30; s += 5) {
          scene.debug.setTime(at(12, 0, s));
          mild = Math.max(mild, scene.debug.shown().extras.breath);
        }
        await scene.debug.settle(); // let the pictures finish before the app closes
        return { owls, noonOwl, widths: widths.size, cold, mild };
      });
      expect(Math.max(...result.owls)).toBeGreaterThan(0.9);
      expect(Math.min(...result.owls)).toBe(0);
      expect(result.noonOwl).toBe(0);
      expect(result.widths).toBeGreaterThan(4);
      expect(result.cold).toBeGreaterThan(0);
      expect(result.mild).toBe(0);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('a switch to the tank and back keeps the farm house record', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      await expect.poll(() => fs.existsSync(recordOf(dir)), { timeout: 10_000 }).toBe(true);
      await switchTo(run, 'fishtank');
      await ready(run);
      expect(
        await run.page.evaluate(async () => (await window.desktop2.getAppInfo()).activeScene),
      ).toBe('fishtank');
      await switchTo(run, 'farmhouse');
      await ready(run);
      expect(await run.page.evaluate(() => window.__scene.fishtank.id)).toBe('farmhouse');
      await expect
        .poll(() => JSON.parse(fs.readFileSync(recordOf(dir), 'utf8')).opened, {
          timeout: 10_000,
        })
        .toBe(2);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('after a jump of the clock, in either direction, the animals start from their pose: a moment looks the same whatever came before', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      // The legs add up the ground the animals cover from frame to frame; a jump must not leave that history in the picture.
      const looks = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        const at = (y, m, d, h) => new Date(y, m, d, h, 10).getTime();
        const A = at(2026, 5, 1, 8);
        const B = at(2026, 8, 4, 12);
        const phases = () =>
          scene.debug.herd().map((a) => [a.id, a.phase, a.swing, a.down, a.tilt]);
        const frames = (n) => {
          for (let k = 0; k < n; k++) scene.update(1 / 30);
        };
        window.__scene.clock.setSpeed(0); // frozen, so that the only thing that moves is what the test sets
        scene.debug.preview({ kind: 'clear' });
        // Reach A by a jump from where the page started, then again from B (a jump back), and once more from A+10 minutes
        // with frames in between: the three must be the same.
        scene.debug.setTime(A);
        frames(3);
        const first = phases();
        scene.debug.setTime(B);
        frames(20);
        scene.debug.setTime(A);
        frames(3);
        const second = phases();
        scene.debug.setTime(A + 10 * 60_000);
        frames(60);
        scene.debug.setTime(A);
        frames(3);
        return { first, second, third: phases() };
      });
      expect(looks.second).toEqual(looks.first);
      expect(looks.third).toEqual(looks.first);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  // Two rules read the same four minutes of the herd at noon, 3600 steps of the real scene, so they share one start of the
  // app and one loop (each used to start the app and run its own: 16 s each on a runner).
  // The loop is one call that blocks the page: about 10 s, but 40 to 60 s when the computer is busy with other work. The
  // app asks its page a question every 10 s and ends the renderer after three it does not answer (app/main/page-watch.js,
  // DEC-74), which the test saw as "Target crashed". So this app asks every few minutes instead, and the test has longer.
  test('the animals look the way they will go before the body comes round, and a standing one looks aside for a few seconds (DEC-157 to DEC-159)', async () => {
    test.slow();
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir, env: { DESKTOP2_TEST_WATCH_MS: '180000' } });
      const errors = [];
      run.page.on('pageerror', (e) => errors.push(e.message));
      const seen = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        window.__scene.clock.setSpeed(0);
        scene.debug.preview({ kind: 'clear' });
        const d = new Date();
        d.setHours(12, 0, 0, 0);
        let most = 0;
        let turned = 0; // animal-frames with the head clearly off the body
        let finite = true;
        const was = new Map();
        const aside = new Map(); // frames in a row with the head aside and the body still
        const lengths = [];
        for (let k = 0; k < 4 * 60 * 15; k++) {
          scene.debug.setTime(d.getTime() + (k * 1000) / 15);
          scene.update(1 / 15);
          scene.debug.herd().forEach((a, i) => {
            if (!Number.isFinite(a.headYaw)) finite = false;
            most = Math.max(most, Math.abs(a.headYaw));
            if (Math.abs(a.headYaw) > 0.2) turned++;
            const still = a.swing < 0.05 && Math.abs(a.heading - (was.get(i) ?? a.heading)) < 1e-4;
            was.set(i, a.heading);
            if (still && Math.abs(a.headYaw) > 0.25) aside.set(i, (aside.get(i) ?? 0) + 1);
            else if (aside.get(i)) {
              lengths.push(aside.get(i) / 15);
              aside.set(i, 0);
            }
          });
        }
        return { most, turned, finite, lengths };
      });
      // DEC-157: the head looks the way the animal will go
      expect(seen.finite).toBe(true);
      expect(seen.most).toBeGreaterThan(0.3); // a head did turn off its body
      expect(seen.most).toBeLessThanOrEqual(1.3 + 1e-6); // and never past the sheep's reach in a glance
      expect(seen.turned).toBeGreaterThan(20);
      // DEC-158, DEC-159: a standing animal looks aside at a noise for a few seconds
      const { lengths } = seen;
      expect(lengths.length).toBeGreaterThan(10); // in four minutes, among seven animals
      expect(Math.max(...lengths)).toBeLessThan(5);
      expect(lengths.filter((v) => v >= 1.5 && v <= 4.2).length).toBeGreaterThan(
        lengths.length * 0.6,
      );
      expect(errors).toEqual([]);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('the animals are 3D meshes with depth that stand and walk on the field (DEC-127, DEC-138)', async () => {
    const dir = farmhouseDir();
    let run;
    try {
      run = await launch({ dataDir: dir });
      const errors = [];
      run.page.on('pageerror', (e) => errors.push(e.message));
      await run.page.evaluate(NOON);
      const info = await run.page.evaluate(() => {
        const scene = window.__scene.fishtank;
        for (let k = 0; k < 30; k++) scene.update(1 / 15);
        const layer = scene.root.children[0].children.find((c) => c.label === 'layer-animals');
        const isMesh = (m) => m.geometry && m.state?.depthTest;
        // An animal's box holds a body (the shadow and the mesh); the hay's box holds its shadow and its mesh.
        const meshOf = (box) =>
          box.children.find(isMesh) ??
          box.children.find((c) => c.children?.some(isMesh))?.children.find(isMesh);
        const boxes = layer.children.filter((c) => c.children && meshOf(c));
        const hayBoxes = boxes.filter((c) => c.children.some(isMesh));
        const meshes = boxes.filter((c) => !c.children.some(isMesh));
        const mesh = meshOf(meshes[0]);
        const position = mesh.geometry.getBuffer('aPosition').data;
        return {
          meshes: meshes.length,
          finite: position.every((v) => Number.isFinite(v)),
          vertices: position.length / 3,
          hay3d: hayBoxes.length,
          yaws: meshes.map((m) => meshOf(m).shader.resources.animal.uniforms.uYaw),
          herd: scene.debug.herd().length,
          shown: scene.debug.shown().animals.length,
        };
      });
      expect(info.meshes).toBe(7); // all seven animals
      expect(info.hay3d).toBe(1); // and the hay, as one 3D heap (DEC-129)
      expect(info.finite).toBe(true);
      expect(info.vertices).toBeGreaterThan(1000);
      // Each animal faces the way it walks on the ground: any angle, always a finite one in (-pi, pi].
      for (const yaw of info.yaws) {
        expect(Number.isFinite(yaw)).toBe(true);
        expect(Math.abs(yaw)).toBeLessThanOrEqual(Math.PI + 1e-6);
      }
      expect(info.herd).toBe(7);
      expect(info.shown).toBe(7);
      expect(errors).toEqual([]);
    } finally {
      await run?.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
