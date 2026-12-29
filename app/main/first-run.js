// Tells a first start apart from every later one, so a new default can be for new installs only (DEC-230).

import fs from 'node:fs';
import path from 'node:path';

/** What an earlier run leaves in the data folder; a run writes at least one of them. */
export const LEFT_BY_A_RUN = Object.freeze([
  'settings.json',
  'diagnostics.json',
  'records',
  'update.json',
  'ping.json',
]);

/** @param {string} userData  the app's data folder, asked before this run has written to it */
export const isFirstRun = (userData, exists = fs.existsSync) =>
  !LEFT_BY_A_RUN.some((name) => exists(path.join(userData, name)));
