import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: ['tests/e2e/**/*.spec.js', 'scenes/*/tests/**/*.spec.js'],
  // Skips what .gitignore names, the worktrees under .claude/ most of all: without it their specs run too, or nothing
  // starts when one has its own node_modules (Playwright is then loaded twice). Off by default once `testDir` is set.
  respectGitIgnore: true,
  timeout: 60_000,
  workers: 1,
  // On CI a failed test is tried once more: a window that is slow to start has timed out different tests on both runners with
  // no change in the code (M-32). A test that fails and then passes is listed as "flaky", not lost. Locally there is no retry,
  // so a real failure is seen at once.
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
});
