// Launches the app through Playwright and saves a screenshot of its window, so the look can be reviewed
// without a person at the keyboard.
// The picture is reproducible: a fixed seed, the manual clock and a seeded Math.random, and the scene is stepped by
// <seconds> of simulated time (30 steps a second) before the picture, so two runs of the same code give the same
// fish, bubbles and pellets (on the same machine and graphics card). Set SHOT_LIVE=1 to get the old behaviour: real
// time, real random numbers, and <seconds> of waiting.
// Usage: npm run shot -- <name> [WIDTHxHEIGHT] [window|desktop] [seconds]
//   npm run shot -- tank 480x320
//   npm run shot -- tank-1080p 1920x1080 desktop 6
//   npm run shot -- angelfish 480x320 window 4 "__scene.tank.dev.setFish([{ species: 'angelfish' }])"
// Another scene, at a chosen moment (environment variables, the tank is the default and nothing else changes):
//   SHOT_SCENE=farmhouse SHOT_AT=2026-10-20T18:30 npm run shot -- farmhouse-dusk 1600x900 window 2
// SHOT_SCENE is a scene id (written to the shot's own settings.json); SHOT_AT is a local time the manual clock is set to
// and frozen at (the scene settles as after a jump of the dev kit: resume(gap) and an update). With SHOT_SCENE the
// picture is without the first-launch hint.
import { _electron as electron } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { seededRandomScript } from './seeded-random.mjs';

const [name = 'shot', size = '480x320', renderMode = 'window', seconds = '4', script = ''] =
  process.argv.slice(2);
const root = path.join(import.meta.dirname, '..');
const outDir = path.join(root, 'shots');
fs.mkdirSync(outDir, { recursive: true });

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fishtank-shot-'));
const live = process.env.SHOT_LIVE === '1';
const shotScene = process.env.SHOT_SCENE ?? '';
const shotAt = process.env.SHOT_AT ?? '';
if (shotScene && !/^[a-z][a-z0-9-]{2,31}$/.test(shotScene))
  throw new Error('SHOT_SCENE is not a scene id');
if (shotAt && !Number.isFinite(Date.parse(shotAt)))
  throw new Error('SHOT_AT is not a date and time');
if (shotScene)
  fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify({ activeScene: shotScene }));

const app = await electron.launch({
  args: [root],
  env: {
    ...env,
    DESKTOP2_USER_DATA: dataDir,
    DESKTOP2_MODE: 'window',
    DESKTOP2_TEST: '1',
    DESKTOP2_WINDOW_SIZE: size,
    DESKTOP2_TEST_RENDER_MODE: renderMode,
    DESKTOP2_DEBUG: '1',
    ...(live ? {} : { DESKTOP2_SEED: '20261121', DESKTOP2_MANUAL_TIME: '1' }),
    // The first window of a run was coloured differently from the later ones on the Mac (colour management of the
    // display); a fixed colour profile makes the pictures comparable.
    ...(live || process.env.DESKTOP2_CHROMIUM_FLAGS
      ? {}
      : { DESKTOP2_CHROMIUM_FLAGS: 'force-color-profile=srgb' }),
  },
});
try {
  const page = await app.firstWindow();
  page.on('pageerror', (error) => console.log('page error:', error.message));
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type()))
      console.log(`page ${message.type()}:`, message.text());
  });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30_000 });
  if (!live) {
    // The seeded random numbers must be there before the page starts, so the page is started again.
    await page.addInitScript(seededRandomScript());
    await page.reload();
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 30_000 });
  }
  if (shotAt) {
    // Freeze the clock at that moment (speed 0), then settle the scene as after a jump of the dev kit.
    await page.evaluate((at) => {
      const { clock, fishtank: scene } = window.__scene;
      const before = clock.now();
      clock.set(at);
      clock.setSpeed(0);
      if (at > before) scene.resume?.(at - before);
      scene.update(0);
    }, Date.parse(shotAt));
  }
  // A picture of a chosen scene is for looking at its art: the first-launch hint would lie over its lower middle. The
  // two baseline pictures choose no scene and keep it.
  if (shotScene)
    await page.evaluate(() => document.getElementById('hint').classList.remove('show'));
  // An optional script runs in the page first, for example: "__scene.tank.dev.setFish([{ species: 'angelfish' }])"
  if (script) {
    const result = await page.evaluate(script);
    if (result !== undefined) console.log(result);
  }
  if (live) {
    await page.waitForTimeout(Number(seconds) * 1000);
  } else {
    const steps = Math.round(Number(seconds) * 30);
    await page.evaluate((n) => {
      for (let i = 0; i < n; i++) window.__scene.fishtank.update(1 / 30);
      // The debug label (the only Text on the stage) shows the frame rate, which differs from run to run.
      for (const child of window.__scene.app.stage.children) {
        if ('text' in child) child.visible = false;
      }
    }, steps);
    await page.waitForTimeout(1500); // a drawn frame, and the first-launch hint finishes its fade-in
  }
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file });
  console.log(`saved ${path.relative(root, file)} (${size}, ${renderMode} scene)`);
} finally {
  await app.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
