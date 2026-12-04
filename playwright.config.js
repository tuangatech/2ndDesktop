import { defineConfig } from '@playwright/test';
import os from 'node:os';

// Every test starts its own app with its own data folder, so most files can run side by side: three workers (fewer on a
// computer with fewer cores) take the suite from about eight minutes to about three on a CI runner.
// A test that cannot share the machine is tagged `@alone` in its title (`{ tag: '@alone' }`): the `alone` project runs
// first with one worker, and the `parallel` project (everything else) starts when it has passed. Tag a test when it
//   - measures time on the machine (the frame budget of the scene contract, the page watchdog's timers, the diagnostics clock), or
//   - is about the real focus or front window (a test that launches with `DESKTOP2_TEST_QUIET: '0'`): another app taking
//     the focus at the same moment would be a failure that is not the test's.
// A new test folder must be matched by `testMatch` below, or its tests silently do not run (`CLAUDE.md`, "Layout").
const testMatch = ['tests/e2e/**/*.spec.js', 'scenes/*/tests/**/*.spec.js'];

export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  workers: Math.min(3, os.availableParallelism()),
  reporter: 'list',
  projects: [
    { name: 'alone', testMatch, grep: /@alone/, workers: 1 },
    { name: 'parallel', testMatch, grepInvert: /@alone/, dependencies: ['alone'] },
  ],
});
