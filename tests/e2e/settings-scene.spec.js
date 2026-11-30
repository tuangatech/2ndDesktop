import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, makeDataDir } from './helpers.js';

// The section "This scene" of the Settings window (v0.3 V6, docs/platform/01 section 11.1 and 11.2): the host draws the
// options of the running scene from its manifest, a change applies at once through the main process (which checks it),
// a control that is not at its default has a mark, and "Reset to defaults" returns them. The empty scene declares one
// option of each type, a session one (Try it) and one that reloads, and remembers what it heard.
async function start(extra = {}) {
  const dir = makeDataDir();
  fs.writeFileSync(
    path.join(dir, 'settings.json'),
    JSON.stringify({ activeScene: 'empty', ...extra }),
  );
  const run = await launch({ dataDir: dir });
  const opened = run.app.waitForEvent('window');
  await run.app.evaluate(() => globalThis.__desktop2Test.settings());
  const settings = await opened;
  await settings.waitForLoadState('domcontentloaded');
  await settings.getByRole('button', { name: 'This scene' }).click();
  await expect(settings.locator('h1')).toHaveText('This scene');
  return { run, dir, settings, file: path.join(dir, 'settings.json') };
}
const finish = async ({ run, dir }) => {
  await run.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};
const heard = ({ run }) => run.page.evaluate(() => window.__scene.heard());
const saved = ({ file }) => JSON.parse(fs.readFileSync(file, 'utf8')).sceneOptions;
const marks = ({ settings }) => settings.getByRole('img', { name: 'Not at the default' });
const key = ({ settings }, name) => settings.locator(`[data-key="${name}"]`);

test('the section draws a control for every option of the scene, at its default', async () => {
  const ctx = await start();
  try {
    const { settings } = ctx;
    await expect(settings.getByText('Empty', { exact: true })).toBeVisible();
    await expect(key(ctx, 'opt-sparkle')).toBeChecked();
    await expect(key(ctx, 'opt-shade-day')).toBeChecked(); // a choice of 3: radio buttons
    await expect(settings.getByLabel('Night (dark)')).not.toBeChecked();
    await expect(key(ctx, 'opt-count')).toHaveValue('6'); // a number with limits: a slider
    await expect(settings.getByText('6 things')).toBeVisible();
    await expect(key(ctx, 'opt-crowd-8')).toBeChecked(); // a number with a list: 4 values, radio buttons
    await expect(settings.getByLabel('Off', { exact: true }).first()).toBeVisible();
    await expect(key(ctx, 'opt-greeting')).toHaveValue('');
    await expect(key(ctx, 'opt-greeting')).toHaveAttribute('spellcheck', 'false');
    await expect(settings.getByText('A choice of a fixed list.')).toBeVisible();
    // Two options of the empty scene reload it (Layout and Title): each says so.
    await expect(settings.getByText('Changing this loads the scene again.')).toHaveCount(2);
    await expect(settings.getByRole('heading', { name: 'Try it' })).toBeVisible();
    await expect(key(ctx, 'opt-previewShade-off')).toBeChecked();
    await expect(marks(ctx)).toHaveCount(0);
    await expect(settings.getByRole('button', { name: 'Reset to defaults' })).toBeDisabled();
  } finally {
    await finish(ctx);
  }
});

test('a change applies at once: the scene hears it, it is saved, and the control gets a mark', async () => {
  const ctx = await start();
  try {
    const { settings } = ctx;
    await key(ctx, 'opt-sparkle').uncheck();
    await expect.poll(() => heard(ctx)).toEqual([['sparkle', false]]);
    await expect(marks(ctx)).toHaveCount(1);
    await settings.getByLabel('Night (dark)').check();
    await key(ctx, 'opt-count').fill('9');
    await key(ctx, 'opt-crowd-12').check();
    await key(ctx, 'opt-greeting').fill('Welcome');
    await key(ctx, 'opt-greeting').blur();
    await expect.poll(() => heard(ctx).then((list) => list.length)).toBe(5);
    expect(await heard(ctx)).toEqual([
      ['sparkle', false],
      ['shade', 'night'],
      ['count', 9],
      ['crowd', 12],
      ['greeting', 'Welcome'],
    ]);
    expect(saved(ctx).empty).toEqual({
      sparkle: false,
      shade: 'night',
      count: 9,
      crowd: 12,
      greeting: 'Welcome',
    });
    await expect(marks(ctx)).toHaveCount(5);
    await expect(settings.getByRole('button', { name: 'Reset to defaults' })).toBeEnabled();
  } finally {
    await finish(ctx);
  }
});

test('"Reset to defaults" returns every option, tells the scene and forgets the saved values', async () => {
  const ctx = await start();
  try {
    const { settings } = ctx;
    await key(ctx, 'opt-sparkle').uncheck();
    await key(ctx, 'opt-count').fill('12');
    await key(ctx, 'opt-previewShade-dusk').check();
    await expect.poll(() => heard(ctx).then((list) => list.length)).toBe(3);
    await settings.getByRole('button', { name: 'Reset to defaults' }).click();
    await expect(marks(ctx)).toHaveCount(0);
    await expect(key(ctx, 'opt-sparkle')).toBeChecked();
    await expect(key(ctx, 'opt-count')).toHaveValue('6');
    await expect(key(ctx, 'opt-previewShade-off')).toBeChecked();
    await expect.poll(() => heard(ctx).then((list) => list.length)).toBe(6);
    expect(saved(ctx)).toBeUndefined();
    await expect(settings.getByRole('button', { name: 'Reset to defaults' })).toBeDisabled();
  } finally {
    await finish(ctx);
  }
});

test('a text that is typed is kept after a short pause, without leaving the box or moving the caret', async () => {
  const ctx = await start();
  try {
    const box = key(ctx, 'opt-greeting');
    await box.click();
    await box.pressSequentially('Good morning ', { delay: 20 });
    // The box sends after 400 ms without a key. A runner that stalls for longer in the middle of the typing makes the host
    // hear a part of the word first ("Goo"), which is what it should do; so the test reads the last thing heard, and every
    // earlier one must be a start of the text.
    await expect
      .poll(() => heard(ctx).then((all) => all.at(-1)))
      .toEqual(['greeting', 'Good morning']); // the host keeps it trimmed
    for (const [id, value] of await heard(ctx)) {
      expect(id).toBe('greeting');
      expect('Good morning'.startsWith(value)).toBe(true);
    }
    await expect.poll(() => saved(ctx).empty.greeting).toBe('Good morning');
    // The box was not drawn again under the typing: it still has the focus and the text as typed.
    await expect(box).toBeFocused();
    await expect(box).toHaveValue('Good morning ');
    await box.pressSequentially('Tuan');
    await box.press('Enter');
    await expect.poll(() => saved(ctx).empty.greeting).toBe('Good morning Tuan');
  } finally {
    await finish(ctx);
  }
});

test('a text that is typed is not lost when the window is closed by Esc or by its close button', async () => {
  for (const how of ['Escape', 'close']) {
    const ctx = await start();
    try {
      const box = key(ctx, 'opt-greeting');
      await box.click();
      await box.fill(`Hello ${how}`);
      if (how === 'Escape') await ctx.settings.keyboard.press('Escape');
      else {
        // What the close button of the title bar does: the window is closed by the main process.
        await ctx.run.app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()
            .find((w) => w.getTitle() === 'Settings')
            ?.close(),
        );
      }
      await expect.poll(() => saved(ctx)?.empty?.greeting).toBe(`Hello ${how}`);
    } finally {
      await finish(ctx);
    }
  }
});

test('a short choice is drawn in one row, a long one in a column, and nothing overflows', async () => {
  const ctx = await start();
  try {
    const top = (name) => key(ctx, name).evaluate((node) => node.getBoundingClientRect().top);
    // Shade (Day, Dusk, Night (dark)) and Crowd (Off, 4, 8, 12) are short: the radios share a line.
    const shade = [
      await top('opt-shade-day'),
      await top('opt-shade-dusk'),
      await top('opt-shade-night'),
    ];
    expect(new Set(shade).size).toBe(1);
    const crowd = await Promise.all(['0', '4', '8', '12'].map((v) => top(`opt-crowd-${v}`)));
    expect(new Set(crowd).size).toBe(1);
    // Mood has three labels of about 25 characters: a column, each radio below the one before.
    const mood = [
      await top('opt-mood-calm'),
      await top('opt-mood-lively'),
      await top('opt-mood-festive'),
    ];
    expect(mood[0]).toBeLessThan(mood[1]);
    expect(mood[1]).toBeLessThan(mood[2]);
    // The row and the column are the same radio group: the arrow keys move inside it, in a row too.
    await key(ctx, 'opt-shade-day').focus();
    await ctx.settings.keyboard.press('ArrowRight');
    await expect.poll(() => heard(ctx)).toEqual([['shade', 'dusk']]);
    // The content never scrolls sideways.
    const overflow = await ctx.settings.evaluate(() => {
      const main = document.getElementById('content');
      return main.scrollWidth - main.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(0);
  } finally {
    await finish(ctx);
  }
});

test('a text that reloads the scene is sent when the box is left or Enter is pressed, not at every pause', async () => {
  const ctx = await start();
  try {
    let loads = 0;
    ctx.run.page.on('load', () => (loads += 1));
    const box = key(ctx, 'opt-title');
    await box.click();
    await box.pressSequentially('Half a wor', { delay: 30 });
    await ctx.settings.waitForTimeout(1200); // longer than the pause that sends a live text
    expect(loads).toBe(0);
    expect(saved(ctx)).toBeUndefined();
    await box.pressSequentially('d');
    await box.press('Enter');
    await expect.poll(() => saved(ctx)?.empty?.title, { timeout: 15_000 }).toBe('Half a word');
    await expect.poll(() => loads, { timeout: 15_000 }).toBe(1);
  } finally {
    await finish(ctx);
  }
});

test('a Try it option reaches the scene and is not saved', async () => {
  const ctx = await start();
  try {
    await key(ctx, 'opt-previewShade-night').check();
    await expect.poll(() => heard(ctx)).toEqual([['previewShade', 'night']]);
    await expect(marks(ctx)).toHaveCount(1);
    expect(saved(ctx)).toBeUndefined();
  } finally {
    await finish(ctx);
  }
});

test('an option that reloads the scene keeps the window open and shows the new value', async () => {
  const ctx = await start();
  try {
    await ctx.run.page.evaluate(() => (window.__beforeReload = true));
    await key(ctx, 'opt-layout-tall').check();
    await expect
      .poll(
        () =>
          ctx.run.page
            .evaluate(() => window.__beforeReload === undefined && window.__ready === true)
            .catch(() => false),
        { timeout: 20_000 },
      )
      .toBe(true);
    await expect(key(ctx, 'opt-layout-tall')).toBeChecked();
    expect(saved(ctx).empty.layout).toBe('tall');
    // The scene was made again with the value: it read it in create() and was not told by onOption.
    expect(await heard(ctx)).toEqual([]);
  } finally {
    await finish(ctx);
  }
});

test('the window cannot make the host keep a value that does not fit the manifest', async () => {
  const ctx = await start();
  try {
    const state = await ctx.settings.evaluate(async () => {
      const api = window.desktop2Settings;
      await api.setSceneOption('count', 4); // off the step
      await api.setSceneOption('shade', 'purple'); // not in the list
      await api.setSceneOption('nothing', true); // not declared
      await api.setSceneOption('sparkle', 'yes'); // not a boolean
      return api.getState();
    });
    expect(state.scene.options.every((option) => option.atDefault)).toBe(true);
    expect(await heard(ctx)).toEqual([]);
    expect(saved(ctx)).toBeUndefined();
  } finally {
    await finish(ctx);
  }
});

test('a scene with no options says so, and the section follows a scene switch', async () => {
  const ctx = await start();
  try {
    await ctx.run.app.evaluate(() => globalThis.__desktop2Test.switchScene('plain'));
    await expect(ctx.settings.getByText('This scene has no options.')).toBeVisible({
      timeout: 15_000,
    });
    await expect(ctx.settings.getByRole('button', { name: 'Reset to defaults' })).toHaveCount(0);
  } finally {
    await finish(ctx);
  }
});

test('the fish tank has the Bubbles choice: it applies at once and "Reset to defaults" brings Normal back', async () => {
  const ctx = await start({ activeScene: 'fishtank' });
  try {
    const { settings } = ctx;
    const level = () => ctx.run.page.evaluate(() => window.__scene.scene.bubbles.level);
    await expect(settings.getByText('This scene has no options.')).toHaveCount(0);
    await expect(settings.getByText('Rising from the rocks and corals.')).toBeVisible();
    await expect(key(ctx, 'opt-bubbles-normal')).toBeChecked();
    expect(await level()).toBe(1);
    await key(ctx, 'opt-bubbles-off').check();
    await expect.poll(level).toBe(0);
    await expect(marks(ctx)).toHaveCount(1);
    expect(saved(ctx)).toEqual({ fishtank: { bubbles: 'off' } });
    await expect(
      settings.getByText('Some fish come to look at the pointer; shy ones swim away.'),
    ).toBeVisible();
    const follows = () => ctx.run.page.evaluate(() => window.__scene.scene.followPointer);
    await expect(key(ctx, 'opt-followPointer')).toBeChecked();
    await key(ctx, 'opt-followPointer').uncheck();
    await expect.poll(follows).toBe(false);
    await expect(marks(ctx)).toHaveCount(2);
    await settings.getByRole('button', { name: 'Reset to defaults' }).click();
    await expect(marks(ctx)).toHaveCount(0);
    await expect(key(ctx, 'opt-bubbles-normal')).toBeChecked();
    await expect(key(ctx, 'opt-followPointer')).toBeChecked();
    await expect.poll(follows).toBe(true);
    await expect.poll(level).toBe(1);
    expect(saved(ctx)).toBeUndefined();
  } finally {
    await finish(ctx);
  }
});

test('the keyboard reaches every control of the section in order', async () => {
  const ctx = await start();
  try {
    const { settings } = ctx;
    await key(ctx, 'opt-sparkle').focus();
    await settings.keyboard.press('Space');
    await expect.poll(() => heard(ctx)).toEqual([['sparkle', false]]);
    await expect(key(ctx, 'opt-sparkle')).toBeFocused(); // the focus stays on the control after it is drawn again
    await settings.keyboard.press('Tab');
    expect(await settings.evaluate(() => document.activeElement?.name)).toBe('opt-shade');
  } finally {
    await finish(ctx);
  }
});
