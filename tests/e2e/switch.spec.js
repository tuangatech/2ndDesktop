import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// Switching the scene (work package 7.4): the main process asks the page to save, writes the records, remembers the
// scene and loads the page again. The tests choose the scene through a hook that exists only when DESKTOP2_TEST=1
// (the tray menu calls the same function); the menu itself is checked through the template the tray would show.
const records = (dir) => path.join(dir, 'records');
const tankRecord = (dir) => path.join(records(dir), 'fishtank.json'); // the tank no longer writes it (DEC-131)
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const switchTo = (run, id) =>
  run.app.evaluate((_electron, wanted) => globalThis.__desktop2Test.switchScene(wanted), id);

/** The labels of the tray menu, and its radio items (the scenes) with their checked state. */
const trayShape = (run) =>
  run.app.evaluate(async () => {
    const template = await globalThis.__desktop2Test.menuTemplate();
    return {
      labels: template.map((item) => item.label).filter(Boolean),
      scenes: template
        .filter((item) => item.type === 'radio')
        .map((item) => [item.label, item.type, item.checked]),
    };
  });

const activeScene = (run) =>
  run.page.evaluate(async () => (await window.desktop2.getAppInfo()).activeScene);

// The page that was loaded again is a new document: it is ready when its own boot has finished.
const ready = (run) => run.page.waitForFunction(() => window.__ready === true);

test.describe('switching the scene', () => {
  test('lists both scenes in the tray menu with the running one checked', async () => {
    const run = await launch();
    try {
      const shape = await trayShape(run);
      expect(shape.labels).toContain('Lake');
      expect(shape.scenes).toEqual([
        ['Empty', 'radio', false],
        ['Farm house', 'radio', false],
        ['Fish Tank', 'radio', true],
        ['Lake', 'radio', false],
        ['Market board', 'radio', false],
        ['Plain', 'radio', false],
      ]);
    } finally {
      await run.close();
    }
  });

  test("lists a scene's action only where no double click does it (DEC-244)", async () => {
    const run = await launch();
    try {
      expect(await switchTo(run, 'farmhouse')).toEqual({ ok: true });
      await ready(run);
      const { labels } = await trayShape(run);
      expect(labels.some((label) => /weather\)$/.test(label))).toBe(false); // its status line is not in the tray (DEC-254)
      expect(labels.some((label) => label.startsWith('Scatter hay'))).toBe(
        process.platform !== 'win32',
      );
    } finally {
      await run.close();
    }
  });

  test('shows the other scene, keeps its record, and comes back to the tank (which keeps none)', async () => {
    const dir = makeDataDir();
    try {
      const run = await launch({ dataDir: dir });
      expect(await activeScene(run)).toBe('fishtank');
      // A first start has no fade: the class belongs to a page that was loaded again for a switch.
      expect(
        await run.page.evaluate(() => document.documentElement.classList.contains('switched')),
      ).toBe(false);

      expect(await switchTo(run, 'empty')).toEqual({ ok: true });
      await ready(run);
      expect(await activeScene(run)).toBe('empty');
      expect(
        await run.page.evaluate(() => document.documentElement.classList.contains('switched')),
      ).toBe(true);
      expect((await trayShape(run)).scenes).toEqual([
        ['Empty', 'radio', true],
        ['Farm house', 'radio', false],
        ['Fish Tank', 'radio', false],
        ['Lake', 'radio', false],
        ['Market board', 'radio', false],
        ['Plain', 'radio', false],
      ]);
      expect(readJson(path.join(dir, 'settings.json')).activeScene).toBe('empty');
      await expect.poll(() => fs.existsSync(path.join(records(dir), 'empty.json'))).toBe(true);
      expect(readJson(path.join(records(dir), 'empty.json')).opened).toBe(1);

      expect(await switchTo(run, 'fishtank')).toEqual({ ok: true });
      await ready(run);
      expect(await activeScene(run)).toBe('fishtank');
      expect(readJson(path.join(dir, 'settings.json')).activeScene).toBe('fishtank');
      await run.close();
      // The tank saves nothing (DEC-131): only the empty scene has a record.
      expect(fs.existsSync(tankRecord(dir))).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('a record call after a switch reaches the new scene only', async () => {
    const dir = makeDataDir();
    try {
      const run = await launch({ dataDir: dir });
      expect(await switchTo(run, 'empty')).toEqual({ ok: true });
      await ready(run);
      await run.page.evaluate(() => window.desktop2.saveRecord({ schema: 1, opened: 41 }));
      await run.close();
      expect(readJson(path.join(records(dir), 'empty.json')).opened).toBe(41);
      expect(fs.existsSync(tankRecord(dir))).toBe(false); // the tank has no record to receive it
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('the next start runs the scene that was chosen last', async () => {
    const dir = makeDataDir();
    try {
      const first = await launch({ dataDir: dir });
      expect(await switchTo(first, 'empty')).toEqual({ ok: true });
      await ready(first);
      await first.close();
      const second = await launch({ dataDir: dir });
      expect(await activeScene(second)).toBe('empty');
      await second.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('refuses an unknown scene and the scene that already runs, and changes nothing', async () => {
    const dir = makeDataDir();
    try {
      const run = await launch({ dataDir: dir });
      expect(await switchTo(run, 'nope')).toEqual({ ok: false, reason: 'unknown' });
      expect(await switchTo(run, '../fishtank')).toEqual({ ok: false, reason: 'unknown' });
      expect(await switchTo(run, 'fishtank')).toEqual({ ok: false, reason: 'same' });
      expect(await activeScene(run)).toBe('fishtank');
      const file = path.join(dir, 'settings.json');
      expect(fs.existsSync(file) ? readJson(file).activeScene : undefined).toBeUndefined();
      await run.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('keeps the old picture behind the page while the new scene loads, then lets it go', async () => {
    const run = await launch();
    try {
      await ready(run);
      const held = () =>
        run.page.evaluate(() =>
          getComputedStyle(document.documentElement).backgroundImage.startsWith(
            'url("data:image/jpeg',
          ),
        );
      // The switch is not awaited: the picture is put in place when the new page has loaded its document, and the test
      // looks at it from the new page (a page that was loaded again is the same Playwright page).
      const switching = switchTo(run, 'plain');
      await run.page.waitForFunction(
        () =>
          getComputedStyle(document.documentElement).backgroundImage.startsWith(
            'url("data:image/jpeg',
          ),
        undefined,
        { polling: 'raf', timeout: 15_000 },
      );
      expect(await switching).toEqual({ ok: true });
      await ready(run);
      // A moment after the scene is ready the picture is taken away and the page blue is the background again.
      await expect.poll(held, { timeout: 10_000 }).toBe(false);
      expect(await activeScene(run)).toBe('plain');
    } finally {
      await run.close();
    }
  });
});
