import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULTS, createSettingsStore, normalizeSettings } from '../../app/main/settings.js';

describe('normalizeSettings', () => {
  it('fills in the defaults and keeps unknown keys', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULTS);
    expect(normalizeSettings({ activeScene: 'fishtank' })).toEqual({
      ...DEFAULTS,
      activeScene: 'fishtank',
    });
  });

  it('ignores a value of the wrong type', () => {
    expect(normalizeSettings({ sound: 'no', alwaysOnTop: 1 })).toEqual(DEFAULTS);
    expect(normalizeSettings([1, 2])).toEqual(DEFAULTS);
  });

  it('starts with sound on, Always on top off and the update notice on', () => {
    expect(DEFAULTS).toEqual({
      alwaysOnTop: false,
      sound: true,
      updateCheck: true,
      placeLabelAlways: false,
    });
  });
});

describe('createSettingsStore', () => {
  let dir;
  let file;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fishtank-settings-'));
    file = path.join(dir, 'settings.json');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('saves a change and reads it back in a new store', () => {
    const store = createSettingsStore({ file });
    expect(store.get().sound).toBe(true);
    expect(store.set('sound', false)).toBe(true);
    expect(createSettingsStore({ file }).get().sound).toBe(false);
  });

  it('keeps the other keys of the file, such as the active scene', () => {
    fs.writeFileSync(file, JSON.stringify({ activeScene: 'fishtank', note: 1 }));
    const store = createSettingsStore({ file });
    store.set('alwaysOnTop', true);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toMatchObject({
      activeScene: 'fishtank',
      note: 1,
      alwaysOnTop: true,
    });
  });

  it('refuses an unknown key or a value that is not a boolean', () => {
    const store = createSettingsStore({ file });
    expect(store.set('volume', true)).toBe(false);
    expect(store.set('sound', 'yes')).toBe(false);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('remembers the window rectangle and reads it back', () => {
    const store = createSettingsStore({ file });
    expect(store.get().window).toBeUndefined();
    expect(store.setWindow({ x: 10, y: 20, width: 480, height: 320 })).toBe(true);
    expect(createSettingsStore({ file }).get().window).toEqual({
      x: 10,
      y: 20,
      width: 480,
      height: 320,
    });
  });

  it('does not write the file again for a window rectangle that did not change', () => {
    const store = createSettingsStore({ file });
    store.setWindow({ x: 1, y: 2, width: 480, height: 320 });
    const before = fs.statSync(file).mtimeMs;
    fs.rmSync(file);
    expect(store.setWindow({ x: 1, y: 2, width: 480, height: 320 })).toBe(true);
    expect(fs.existsSync(file)).toBe(false);
    expect(before).toBeGreaterThan(0);
  });

  it('refuses a window rectangle that is not one, and drops a damaged one from the file', () => {
    const store = createSettingsStore({ file });
    expect(store.setWindow({ x: 1, y: 2, width: 'wide', height: 3 })).toBe(false);
    expect(store.setWindow(null)).toBe(false);
    fs.writeFileSync(file, JSON.stringify({ sound: false, window: { x: 'a' } }));
    const fresh = createSettingsStore({ file }).get();
    expect(fresh.window).toBeUndefined();
    expect(fresh.sound).toBe(false);
  });

  it('keeps the display mode and the desktop attempt as known words, in one write', () => {
    const store = createSettingsStore({ file });
    expect(store.setChoices({ displayMode: 'desktop', desktopAttempt: 'trying' })).toBe(true);
    expect(createSettingsStore({ file }).get()).toMatchObject({
      displayMode: 'desktop',
      desktopAttempt: 'trying',
    });
    expect(store.setChoices({ desktopAttempt: 'ok' })).toBe(true);
    expect(createSettingsStore({ file }).get()).toMatchObject({
      displayMode: 'desktop',
      desktopAttempt: 'ok',
    });
  });

  it('refuses a word it does not know, and writes nothing then', () => {
    const store = createSettingsStore({ file });
    expect(store.setChoices({ displayMode: 'fullscreen' })).toBe(false);
    expect(store.setChoices({ displayMode: 'window', desktopAttempt: 'maybe' })).toBe(false);
    expect(store.setChoices({ sound: 'window' })).toBe(false);
    expect(store.setChoices({})).toBe(false);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('drops an unknown word found in the file', () => {
    fs.writeFileSync(file, JSON.stringify({ displayMode: 'sideways', desktopAttempt: 'ok' }));
    const read = createSettingsStore({ file }).get();
    expect(read.displayMode).toBeUndefined();
    expect(read.desktopAttempt).toBe('ok');
  });

  it('remembers "When the desktop is covered" as one of its three words, and has none stored at first', () => {
    const store = createSettingsStore({ file });
    expect(store.get().whenCovered).toBeUndefined(); // a missing value means the default, `always`
    for (const word of ['auto', 'never', 'always']) {
      expect(store.setChoices({ whenCovered: word })).toBe(true);
      expect(createSettingsStore({ file }).get().whenCovered).toBe(word);
    }
    expect(store.setChoices({ whenCovered: 'battery' })).toBe(false);
    expect(createSettingsStore({ file }).get().whenCovered).toBe('always');
  });

  it('has no network setting to remember', () => {
    const store = createSettingsStore({ file });
    expect(store.setChoices({ network: 'allow' })).toBe(false);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('remembers the answer to "Use live weather", and only a true or a false', () => {
    const store = createSettingsStore({ file });
    expect(store.get().consent).toBeUndefined(); // not asked yet
    expect(store.setWeatherConsent(true)).toBe(true);
    expect(createSettingsStore({ file }).get().consent).toEqual({ weather: true });
    expect(store.setWeatherConsent(false)).toBe(true);
    expect(createSettingsStore({ file }).get().consent).toEqual({ weather: false });
    for (const bad of ['yes', 1, null, undefined]) expect(store.setWeatherConsent(bad)).toBe(false);
    expect(createSettingsStore({ file }).get().consent).toEqual({ weather: false });
  });

  it('does not write the file again for an answer that is already saved', () => {
    const store = createSettingsStore({ file });
    store.setWeatherConsent(true);
    fs.rmSync(file);
    expect(store.setWeatherConsent(true)).toBe(true);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('keeps from a hand-edited file only a consent that is a real answer', () => {
    fs.writeFileSync(
      file,
      JSON.stringify({
        consent: { weather: 'yes', other: true },
        sound: false,
      }),
    );
    const read = createSettingsStore({ file }).get();
    expect(read.consent).toBeUndefined();
    expect(read.sound).toBe(false);
    fs.writeFileSync(file, JSON.stringify({ consent: { weather: false, other: true } }));
    expect(createSettingsStore({ file }).get().consent).toEqual({ weather: false });
  });

  it('drops an unknown word for it found in the file, and keeps the other keys', () => {
    fs.writeFileSync(file, JSON.stringify({ whenCovered: 'sometimes', sound: false }));
    const read = createSettingsStore({ file }).get();
    expect(read.whenCovered).toBeUndefined();
    expect(read.sound).toBe(false);
  });

  it('remembers the active scene, keeps the other keys, and refuses what is not a scene id', () => {
    const store = createSettingsStore({ file });
    expect(store.set('sound', false)).toBe(true);
    expect(store.setActiveScene('empty')).toBe(true);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toMatchObject({
      activeScene: 'empty',
      sound: false,
    });
    expect(createSettingsStore({ file }).get().activeScene).toBe('empty');
    for (const bad of ['../x', 'A', 'ab', '', null, 7, {}]) {
      expect(store.setActiveScene(bad)).toBe(false);
    }
    expect(store.get().activeScene).toBe('empty');
  });

  it('does not write the file again for the scene that is already active', () => {
    const store = createSettingsStore({ file });
    store.setActiveScene('empty');
    fs.utimesSync(file, new Date(1000), new Date(1000));
    expect(store.setActiveScene('empty')).toBe(true);
    expect(fs.statSync(file).mtimeMs).toBe(1000);
  });

  it('saves the options of a scene under sceneOptions.<scene>.<option> and reads them back', () => {
    const store = createSettingsStore({ file });
    expect(store.setSceneOption('farmhouse', 'seasons', 'fast')).toBe(true);
    expect(store.setSceneOption('farmhouse', 'birds', false)).toBe(true);
    expect(store.setSceneOption('empty', 'count', 9)).toBe(true);
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).sceneOptions).toEqual({
      farmhouse: { seasons: 'fast', birds: false },
      empty: { count: 9 },
    });
    expect(createSettingsStore({ file }).get().sceneOptions.farmhouse.seasons).toBe('fast');
  });

  it('refuses an option of a bad scene id, a bad option id or a value that is not a plain value', () => {
    const store = createSettingsStore({ file });
    for (const [scene, id, value] of [
      ['../x', 'a', 1],
      ['A', 'a', 1],
      ['farmhouse', 'bad-id', 1],
      ['farmhouse', '__proto__', 1],
      ['farmhouse', 'a', {}],
      ['farmhouse', 'a', [1]],
      ['farmhouse', 'a', null],
      ['farmhouse', 'a', NaN],
      ['farmhouse', 'a', 'x'.repeat(61)],
    ]) {
      expect(store.setSceneOption(scene, id, value), `${scene} ${id} ${String(value)}`).toBe(false);
    }
    expect(fs.existsSync(file)).toBe(false);
  });

  it('does not write the file again for the value that is already saved', () => {
    const store = createSettingsStore({ file });
    store.setSceneOption('empty', 'count', 9);
    fs.utimesSync(file, new Date(1000), new Date(1000));
    expect(store.setSceneOption('empty', 'count', 9)).toBe(true);
    expect(fs.statSync(file).mtimeMs).toBe(1000);
  });

  it('forgets the options of one scene and keeps the others and the other settings', () => {
    const store = createSettingsStore({ file });
    store.set('sound', false);
    store.setSceneOption('farmhouse', 'seasons', 'fast');
    store.setSceneOption('empty', 'count', 9);
    expect(store.clearSceneOptions('farmhouse')).toBe(true);
    expect(store.get().sceneOptions).toEqual({ empty: { count: 9 } });
    expect(store.clearSceneOptions('farmhouse')).toBe(true); // nothing left to forget
    expect(store.clearSceneOptions('empty')).toBe(true);
    expect(store.get().sceneOptions).toBeUndefined();
    expect(store.get().sound).toBe(false);
    expect(store.clearSceneOptions('../x')).toBe(false);
  });

  it('keeps from a hand-edited file only the options that have the shape of a value', () => {
    const edited = {
      sceneOptions: {
        farmhouse: {
          seasons: 'fast',
          'bad-id': 1,
          nested: { a: 1 },
          list: [1],
          nothing: null,
          big: 'x'.repeat(61),
        },
        'Bad Scene': { a: 1 },
        empty: 'not an object',
        shop: { a: Infinity },
      },
    };
    expect(normalizeSettings(edited).sceneOptions).toEqual({ farmhouse: { seasons: 'fast' } });
    expect(normalizeSettings({ sceneOptions: 'x' }).sceneOptions).toBeUndefined();
    expect(normalizeSettings({ sceneOptions: [1] }).sceneOptions).toBeUndefined();
    expect(normalizeSettings({}).sceneOptions).toBeUndefined();
  });

  it('starts with the defaults when the file is damaged', () => {
    fs.writeFileSync(file, '{not json');
    expect(createSettingsStore({ file }).get()).toEqual(DEFAULTS);
  });
});

describe('the saved place', () => {
  const OSLO = { name: 'Oslo, Norway', latitude: 59.91273, longitude: 10.74609 };

  function store(settings) {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'place-')), 'settings.json');
    if (settings) fs.writeFileSync(file, JSON.stringify(settings));
    return { file, saved: () => JSON.parse(fs.readFileSync(file, 'utf8')) };
  }

  it('is kept rounded to 0.1 degree, and dropped when it is no place', () => {
    expect(normalizeSettings({ place: OSLO }).place).toEqual({
      name: 'Oslo, Norway',
      latitude: 59.9,
      longitude: 10.7,
    });
    for (const place of [
      'Oslo',
      null,
      { name: '', latitude: 1, longitude: 1 },
      { name: 'x', latitude: 91, longitude: 1 },
      { name: 'x', latitude: 1, longitude: '1' },
    ]) {
      expect(normalizeSettings({ place })).not.toHaveProperty('place');
    }
  });

  it('keeps the answer to live weather when the place changes (DEC-115): a yes stays a yes, a no stays a no', () => {
    const { file, saved } = store({ consent: { weather: true } });
    const settings = createSettingsStore({ file });
    expect(settings.setPlace(OSLO)).toBe(true);
    expect(saved().place.latitude).toBe(59.9);
    expect(saved().consent).toEqual({ weather: true });

    expect(settings.setPlace({ ...OSLO, name: 'Oslo sentrum' })).toBe(true); // the same coordinates
    expect(saved().consent).toEqual({ weather: true });

    expect(settings.setPlace(null)).toBe(true); // back to the default place
    expect(saved()).not.toHaveProperty('place');
    expect(saved().consent).toEqual({ weather: true });

    settings.setWeatherConsent(false);
    settings.setPlace(OSLO);
    expect(saved().consent).toEqual({ weather: false });
  });

  it('keeps the yes when the chosen city is where the default is, and refuses what is no place', () => {
    const { file, saved } = store({ consent: { weather: true } });
    const settings = createSettingsStore({ file });
    expect(
      settings.setPlace({ name: 'Atlanta, Georgia', latitude: 33.749, longitude: -84.388 }),
    ).toBe(true);
    expect(saved().consent).toEqual({ weather: true });
    expect(settings.setPlace({ name: 'x' })).toBe(false);
    expect(settings.setPlace(undefined)).toBe(false);
    expect(saved().place.name).toBe('Atlanta, Georgia');
  });
});

describe('the display of desktop mode (DEC-139)', () => {
  it('keeps a display id and drops anything else', () => {
    expect(normalizeSettings({ desktopDisplay: 2 }).desktopDisplay).toBe(2);
    expect(normalizeSettings({ desktopDisplay: '2' })).toEqual(DEFAULTS);
    expect(normalizeSettings({ desktopDisplay: 1.5 })).toEqual(DEFAULTS);
    expect(normalizeSettings({ desktopDisplay: null })).toEqual(DEFAULTS);
  });

  it('saves the id and refuses what is not one', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fishtank-settings-'));
    const file = path.join(dir, 'settings.json');
    const store = createSettingsStore({ file });
    expect(store.setDesktopDisplay('2')).toBe(false);
    expect(store.setDesktopDisplay(2)).toBe(true);
    expect(store.get().desktopDisplay).toBe(2);
    expect(createSettingsStore({ file }).get().desktopDisplay).toBe(2);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
