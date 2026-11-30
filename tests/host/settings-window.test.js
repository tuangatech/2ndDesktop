import { describe, expect, it, vi } from 'vitest';
import {
  LEAVES,
  SECTIONS,
  TOGGLES,
  applySetting,
  checkAnswer,
  settingsView,
} from '../../app/main/settings-window.js';

const input = {
  mode: 'window',
  alwaysOnTop: true,
  launchAtLogin: false,
  canLaunchAtLogin: true,
  sound: true,
  updateCheck: true,
  whenCovered: 'auto',
  version: '0.3.0',
  updateVersion: null,
  dataFolder: '~/records',
};

describe('settingsView', () => {
  it('carries the state the page draws, in plain values', () => {
    const view = settingsView(input);
    expect(view).toMatchObject({
      mode: 'window',
      alwaysOnTop: true,
      launchAtLogin: false,
      canLaunchAtLogin: true,
      sound: true,
      updateCheck: true,
      whenCovered: 'auto',
      version: '0.3.0',
      updateVersion: null,
      dataFolder: '~/records',
    });
    expect(view.sections).toEqual(SECTIONS);
    expect(view.whenCoveredChoices.map((c) => c.word)).toEqual(['always', 'auto', 'never']);
    expect(view.whenCoveredChoices.every((c) => typeof c.label === 'string')).toBe(true);
    // It survives the trip through the bridge (structured clone, no functions).
    expect(structuredClone(view)).toEqual(view);
  });

  it('falls back to the defaults for what is missing or unknown', () => {
    const view = settingsView({ version: '1', whenCovered: 'sometimes', mode: 'odd' });
    expect(view.mode).toBe('window');
    expect(view.whenCovered).toBe('always');
    expect(view.sound).toBe(true);
    expect(view.updateCheck).toBe(true);
    expect(view.alwaysOnTop).toBe(false);
  });

  it('lists only what leaves the computer in this build, and nothing about weather yet', () => {
    expect(LEAVES.map((row) => row.what)).toEqual([
      'A request for the newest version number',
      'An error report',
    ]);
    expect(JSON.stringify(settingsView(input))).not.toMatch(/Open-Meteo|GeoNames/);
  });
});

describe('applySetting', () => {
  const handlers = () => ({ setSetting: vi.fn(), setWhenCovered: vi.fn() });

  it('passes a known toggle with a true or false, and only that', () => {
    for (const key of TOGGLES) {
      const h = handlers();
      expect(applySetting(key, false, h)).toBe(true);
      expect(h.setSetting).toHaveBeenCalledWith(key, false);
      expect(h.setWhenCovered).not.toHaveBeenCalled();
    }
  });

  it('refuses a toggle that is not true or false', () => {
    for (const value of ['true', 1, 0, null, undefined, {}, []]) {
      const h = handlers();
      expect(applySetting('sound', value, h)).toBe(false);
      expect(h.setSetting).not.toHaveBeenCalled();
    }
  });

  it('refuses a key that is not on the list: no display mode, no scene, no path, no prototype key', () => {
    for (const key of [
      'displayMode',
      'activeScene',
      'window',
      '__proto__',
      'constructor',
      '',
      5,
      null,
    ]) {
      const h = handlers();
      expect(applySetting(key, true, h)).toBe(false);
      expect(h.setSetting).not.toHaveBeenCalled();
      expect(h.setWhenCovered).not.toHaveBeenCalled();
    }
  });

  it('passes a known word of "When the desktop is covered" and nothing else', () => {
    for (const word of ['always', 'auto', 'never']) {
      const h = handlers();
      expect(applySetting('whenCovered', word, h)).toBe(true);
      expect(h.setWhenCovered).toHaveBeenCalledWith(word);
    }
    for (const value of ['sometimes', '', true, 5, null, undefined]) {
      const h = handlers();
      expect(applySetting('whenCovered', value, h)).toBe(false);
      expect(h.setWhenCovered).not.toHaveBeenCalled();
    }
  });
});

describe('checkAnswer', () => {
  it('offers the download page only for a newer version', () => {
    expect(checkAnswer({ status: 'newer', version: '0.4.0' }, '0.3.0')).toMatchObject({
      message: 'Version 0.4.0 is available.',
      offerDownload: true,
    });
    expect(checkAnswer({ status: 'current' }, '0.3.0').offerDownload).toBe(false);
    expect(checkAnswer({ status: 'error' }, '0.3.0')).toMatchObject({
      message: 'Could not check for updates.',
      offerDownload: false,
    });
  });
});
