import { describe, expect, it, vi } from 'vitest';
import { describeOptions } from '../../app/main/scene-options.js';
import {
  LEAVES,
  SECTIONS,
  TOGGLES,
  applySetting,
  checkAnswer,
  sceneView,
  settingsHeight,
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
    // A scene with no option has no "This scene" (the input has none); a scene with options has it, in its place.
    expect(view.sections.map((section) => section.id)).toEqual([
      'general',
      'time',
      'updates',
      'about',
    ]);
    const withOptions = settingsView({
      ...input,
      scene: { name: 'Fish tank', options: [{ id: 'birds' }] },
    });
    expect(withOptions.sections).toEqual(SECTIONS);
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

  it('lists what leaves the computer in this build: the weather (rounded place, if allowed), the version, an error report', () => {
    expect(LEAVES.map((row) => row.what)).toEqual([
      'Your place, rounded to about 11 km, to ask for the weather',
      'The letters you type in the city box',
      'A request that guesses your city from your IP address (nothing else is sent: the services only see the address)',
      'A request for the newest version number',
      'An error report',
    ]);
    // The consent words: asked while the scene is the selected one (covered too), by the switch only.
    expect(LEAVES[0].when).toMatch(/selected one, also when it is covered or paused/);
    expect(LEAVES[0].when).toMatch(
      /only if you turned live weather on and chose Real time \(Time and weather\)/,
    );
    expect(JSON.stringify(LEAVES)).not.toMatch(/Allow|Never/);
    expect(LEAVES[0].when).not.toMatch(/on screen/);
    // The guess of the city (DEC-110) is listed with its two services; the city search (V8b): what is typed is listed, its data credited.
    expect(LEAVES[2].to).toMatch(/FreeIPAPI.*GeoJS/);
    expect(LEAVES[2].when).toMatch(/only a suggestion/);
    expect(JSON.stringify(settingsView(input).credits)).toMatch(/GeoNames/);
  });

  it('carries the section "Time and weather" when it is given, and none when it is not', () => {
    expect(settingsView(input).network).toBeNull();
    const network = { liveWeather: false, state: 'simulated' };
    expect(settingsView({ ...input, network }).network).toEqual(network);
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

describe('applySetting: "Use live weather"', () => {
  const handlers = () => ({
    setSetting: vi.fn(),
    setWhenCovered: vi.fn(),
    setWeatherConsent: vi.fn(),
  });

  it('knows no network setting any more', () => {
    const h = handlers();
    expect(applySetting('network', 'allow', h)).toBe(false);
    for (const handler of Object.values(h)) expect(handler).not.toHaveBeenCalled();
  });

  it('passes the switch only as a true or a false', () => {
    for (const value of [true, false]) {
      const h = handlers();
      expect(applySetting('liveWeather', value, h)).toBe(true);
      expect(h.setWeatherConsent).toHaveBeenCalledWith(value);
    }
    for (const bad of ['true', 1, null, undefined]) {
      const h = handlers();
      expect(applySetting('liveWeather', bad, h)).toBe(false);
      expect(h.setWeatherConsent).not.toHaveBeenCalled();
    }
  });

  it('is not a way to set a toggle by another name', () => {
    expect(TOGGLES).not.toContain('liveWeather');
    expect(TOGGLES).not.toContain('network');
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

describe('the controls of the world', () => {
  it('passes a word for the mode, the season or the weather, and nothing else', () => {
    const setWorld = vi.fn();
    expect(applySetting('worldMode', 'simulated', { setWorld })).toBe(true);
    expect(applySetting('worldSeason', 'winter', { setWorld })).toBe(true);
    expect(applySetting('worldWeather', 'snow', { setWorld })).toBe(true);
    expect(setWorld.mock.calls).toEqual([
      [{ mode: 'simulated' }],
      [{ season: 'winter' }],
      [{ weather: 'snow' }],
    ]);
    for (const [key, value] of [
      ['worldMode', true],
      ['worldSeason', null],
      ['worldYearStartedAt', '0'],
      ['world', 'simulated'],
    ]) {
      expect(applySetting(key, value, { setWorld })).toBe(false);
    }
    expect(setWorld).toHaveBeenCalledTimes(3);
  });
});

describe('the section "This scene"', () => {
  const described = describeOptions([
    { id: 'birds', type: 'toggle', label: 'Birds', default: true },
    { id: 'fish', type: 'number', label: 'Fish', min: 3, max: 12, default: 6 },
    {
      id: 'preview',
      type: 'choice',
      label: 'Preview',
      values: ['off', 'night'],
      default: 'off',
    },
  ]);

  it('is the second section, after General', () => {
    expect(SECTIONS.map((section) => section.id)).toEqual([
      'general',
      'scene',
      'time',
      'updates',
      'about',
    ]);
    expect(SECTIONS[1].title).toBe('This scene');
  });

  it('gives every option its value and whether it is at the default', () => {
    const view = sceneView('Farm house', described, { birds: false, fish: 6, preview: 'off' });
    expect(view.name).toBe('Farm house');
    expect(view.options.map((o) => [o.id, o.value, o.atDefault])).toEqual([
      ['birds', false, false],
      ['fish', 6, true],
      ['preview', 'off', true],
    ]);
    expect(structuredClone(view)).toEqual(view);
  });

  it('uses the default for a value that is missing, and gives an empty list for a scene without options', () => {
    expect(sceneView('x', described, {}).options.every((o) => o.atDefault)).toBe(true);
    expect(sceneView(undefined, [], {})).toEqual({ name: '', options: [] });
    expect(settingsView(input).scene).toEqual({ name: '', options: [] });
    const scene = sceneView('Farm house', described, {});
    expect(settingsView({ ...input, scene }).scene).toEqual(scene);
  });
});

describe('settingsHeight', () => {
  it('keeps the wanted height on a tall display', () => {
    expect(settingsHeight(620, 1040)).toBe(620);
    expect(settingsHeight(620, 680)).toBe(620);
  });

  it('is shorter than a short work area, with room for the title bar', () => {
    expect(settingsHeight(620, 614)).toBe(554);
    expect(settingsHeight(620, 600)).toBe(540);
  });

  it('never goes below 320, and ignores a work area it cannot read', () => {
    expect(settingsHeight(620, 300)).toBe(320);
    expect(settingsHeight(620, NaN)).toBe(620);
    expect(settingsHeight(620, 0)).toBe(620);
  });
});
