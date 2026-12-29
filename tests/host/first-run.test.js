import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isFirstRun, LEFT_BY_A_RUN } from '../../app/main/first-run.js';
import { createSettingsStore } from '../../app/main/settings.js';
import { NEW_INSTALL_WORLD, pageWorld } from '../../app/main/world-choice.js';

describe('a first start (DEC-228)', () => {
  let dir;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fishtank-first-'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('is a data folder with nothing an earlier run would have left, whatever else is in it', () => {
    fs.writeFileSync(path.join(dir, 'Preferences'), '{}'); // Electron's own files are there before the app looks
    expect(isFirstRun(dir)).toBe(true);
    for (const name of LEFT_BY_A_RUN) {
      fs.writeFileSync(path.join(dir, name), '{}');
      expect(isFirstRun(dir)).toBe(false);
      fs.rmSync(path.join(dir, name));
    }
  });

  it('gives a new install the year in 12 hours, which is saved and so is still there at the next start', () => {
    const file = path.join(dir, 'settings.json');
    expect(createSettingsStore({ file }).setWorld(NEW_INSTALL_WORLD, 1_800_000_000_000)).toBe(true);
    expect(isFirstRun(dir)).toBe(false);
    expect(pageWorld(createSettingsStore({ file }).get())).toEqual({
      season: 'halfday',
      weather: 'auto',
      startedAt: null,
    });
  });
});
