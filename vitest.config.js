import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: import.meta.dirname,
  test: {
    include: ['tests/host/**/*.test.js', 'scenes/*/tests/**/*.test.js'],
    // The farm house tests walk the herd through hours of simulated time (2 to 6 seconds on a fast machine, more than
    // the default 5 on a loaded CI runner while other test files run beside them).
    testTimeout: 30_000,
  },
});
