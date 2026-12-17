import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// Reduce motion (docs/platform/01 section 7.4, DEC-134): the page follows the system's `prefers-reduced-motion`. While it
// is on, the frame cap is two thirds (never below 10) and the scene is told, at the start and on every change. The test
// emulates the media feature in the page; the real system settings (Windows "Show animations", macOS "Reduce motion")
// are a hand check on each system.
test('reduce motion lowers the frame cap and tells the scene', async () => {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ activeScene: 'empty' }));
  const run = await launch({ dataDir: dir });
  try {
    const read = () =>
      run.page.evaluate(() => {
        const { app, host, fishtank } = window.__scene;
        return {
          maxFPS: app.ticker.maxFPS,
          atStart: host.settings.reducedMotion,
          heard: fishtank.debug.settingsHeard(),
        };
      });
    const before = await read();
    expect(before.atStart).toBe(false);
    expect(before.maxFPS).toBe(60); // a window, and the empty scene asks for no fps of its own
    expect(before.heard).toEqual([]);

    await run.page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(async () => (await read()).maxFPS).toBe(40);
    expect((await read()).heard).toEqual([{ reducedMotion: true }]);

    await run.page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(async () => (await read()).maxFPS).toBe(60);
    expect((await read()).heard).toEqual([{ reducedMotion: true }, { reducedMotion: false }]);
  } finally {
    await run.close();
  }
});
