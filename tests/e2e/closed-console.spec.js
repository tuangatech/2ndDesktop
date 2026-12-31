// The app's console is a pipe to whoever started it. When a test run or a terminal is stopped, the pipe breaks and the
// app stays: it once logged "EPIPE" in a loop for 14 hours, and its tray icon answered nothing.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './helpers.js';

test('goes on quietly when the console it was started with is gone', async () => {
  const run = await launch();
  try {
    const child = run.app.process();
    child.stdout.destroy();
    child.stderr.destroy();
    await run.app.evaluate(() => console.log('a line nobody reads'));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const log = fs.readFileSync(path.join(run.dir, 'desktop-spike.log'), 'utf8');
    expect(log).not.toContain('EPIPE');
  } finally {
    await run.close();
  }
});
