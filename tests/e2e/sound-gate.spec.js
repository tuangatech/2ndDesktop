import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { launch, makeDataDir } from './helpers.js';

// The sound rule, held by the main process (DEC-147, app/main/sound-gate.js): the scene's page is muted except for a few
// seconds after a player action that the main process saw (a mouse-down or a key in the window, a tray action), and
// always while Sound is off. The flag read here is the web contents' own (`isAudioMuted`), which Chromium applies to every
// sound of the page, also an `AudioContext` the scene made itself.
const muted = (app) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.isAudioMuted());

test('the scene is muted until the player clicks, and again a few seconds later', async () => {
  const run = await launch();
  try {
    expect(await muted(run.app)).toBe(true);
    // A mouse-down as the window gets it from the system.
    await run.app.evaluate(({ BrowserWindow }) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents;
      contents.sendInputEvent({ type: 'mouseDown', x: 40, y: 40, button: 'left', clickCount: 1 });
      contents.sendInputEvent({ type: 'mouseUp', x: 40, y: 40, button: 'left', clickCount: 1 });
    });
    await expect.poll(() => muted(run.app)).toBe(false);
    // The window is 3 seconds.
    await expect.poll(() => muted(run.app), { timeout: 6000 }).toBe(true);
    // A key opens it too.
    await run.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({
        type: 'keyDown',
        keyCode: 'a',
      }),
    );
    await expect.poll(() => muted(run.app)).toBe(false);
  } finally {
    await run.close();
  }
});

test('with Sound off a click does not unmute the scene', async () => {
  const dir = makeDataDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ sound: false }));
  const run = await launch({ dataDir: dir });
  try {
    await run.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({
        type: 'mouseDown',
        x: 40,
        y: 40,
        button: 'left',
        clickCount: 1,
      }),
    );
    // Give the click time to arrive; the flag must still be set.
    await run.page.waitForTimeout(300);
    expect(await muted(run.app)).toBe(true);
  } finally {
    await run.close();
  }
});
