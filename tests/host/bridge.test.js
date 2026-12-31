import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHANNELS } from '../../app/main/ipc-channels.js';

// The bridge is what a page can call (docs/platform/02 section 4: "a bridge that is harmless when abused"). A new
// function here is a decision, so it has to be added to this list on purpose, with a review.
const BRIDGE = [
  'answerHint', // the first-launch hint only: it can hide it for the rest of the run
  'getAppInfo',
  'getQuotes',
  'getSettings',
  'getWeatherTable',
  'keepRecordCopy',
  'loadRecord',
  'onAction',
  'onDrop',
  'onFrameSlow',
  'onMenuRequest',
  'onPause',
  'onPointer',
  'onQuotes',
  'onSaveAndClose',
  'onScreenChange', // the screen numbers the page can read from `screen` anyway, after a change
  'onSettingsChanged',
  'onWeatherTable',
  'openMenu',
  'reportActivity',
  'reportError',
  'reportFailed', // the scene threw at the start or keeps throwing; it can only get its own page loaded again
  'reportFps',
  'reportNote',
  'reportReady',
  'reportSaved',
  'reportVisibility',
  'saveRecord',
  'windowClose',
  'windowMinimize',
];

// The error report window has a bridge of its own (preload-report.cjs): five calls, and no scene page ever gets it.
const REPORT_BRIDGE = ['build', 'cancel', 'copy', 'copyAddress', 'openIssue'];

// The Settings window has a bridge of its own too (preload-settings.cjs): it can change only what `applySetting`
// lets through (four toggles, "When the desktop is covered" and the switch "Use live weather"), change one option of the running scene (the main process checks the value
// against the manifest) or reset them, ask for a check, copy the diagnostics, open the report window and say that a town of
// the city list has the Escape key (`escapeIsMine`: it only decides whether the next Escape closes the window).
const SETTINGS_BRIDGE = [
  'changeMarket',
  'checkNow',
  'chooseCity',
  'close',
  'copyDiagnostics',
  'escapeIsMine',
  'getState',
  'guessCity',
  'onState',
  'openDownloadPage',
  'openOpenMeteo',
  'removeMarketKey',
  'resetSceneOptions',
  'saveMarketKey',
  'searchCity',
  'sendErrorReport',
  'set',
  'setSceneOption',
];

const root = path.join(import.meta.dirname, '..', '..');
const preload = fs.readFileSync(path.join(root, 'app', 'main', 'preload.cjs'), 'utf8');
const reportPreload = fs.readFileSync(path.join(root, 'app', 'main', 'preload-report.cjs'), 'utf8');
const settingsPreload = fs.readFileSync(
  path.join(root, 'app', 'main', 'preload-settings.cjs'),
  'utf8',
);
const main = fs.readFileSync(path.join(root, 'app', 'main', 'main.js'), 'utf8');
const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);

describe('the bridge between the page and the main process', () => {
  it('exposes exactly the functions of the list, and nothing else', () => {
    expect(all(preload, /^ {2}(\w+):/gm).sort()).toEqual(BRIDGE);
  });

  it('gives the error report window exactly its five calls, under a name of its own', () => {
    expect(all(reportPreload, /^ {2}(\w+):/gm).sort()).toEqual(REPORT_BRIDGE);
    expect(reportPreload).toContain("exposeInMainWorld('desktop2Report'");
    expect(reportPreload).not.toMatch(/^ {2}ipcRenderer:/m);
  });

  it('gives the Settings window exactly its calls, under a name of its own', () => {
    expect(all(settingsPreload, /^ {2}(\w+):/gm).sort()).toEqual(SETTINGS_BRIDGE);
    expect(settingsPreload).toContain("exposeInMainWorld('desktop2Settings'");
    expect(settingsPreload).not.toMatch(/^ {2}ipcRenderer:/m);
  });

  it('never hands the page ipcRenderer, and has no call that names a scene', () => {
    const exposed = preload.slice(preload.indexOf('exposeInMainWorld'));
    expect(exposed).not.toMatch(/^ {2}ipcRenderer:/m);
    expect(BRIDGE.some((name) => /scene/i.test(name))).toBe(false);
  });

  it('uses exactly the channels of the table, each from the window whose bridge has it', () => {
    const channels = /ipcRenderer\.(?:send|invoke)\('([^']+)'/g;
    const fromPage = (source, from) =>
      all(source, channels).map((name) => [
        name,
        CHANNELS[name]?.from === 'sceneWindow' ? 'scene' : CHANNELS[name]?.from,
        from,
      ]);
    const used = [
      ...fromPage(preload, 'scene'),
      ...fromPage(settingsPreload, 'settings'),
      ...fromPage(reportPreload, 'report'),
    ];
    for (const [name, inTable, bridge] of used) expect([name, inTable]).toEqual([name, bridge]);
    expect([...new Set(used.map(([name]) => name))].sort()).toEqual(Object.keys(CHANNELS).sort());
  });

  it('registers no handler of a page call outside the table', () => {
    // The two answers to a request are listened for while main waits (the rows of kind 'reply').
    const inMain = all(main, /ipcMain\.(?:on|handle)\(\s*'([^']+)'/g).sort();
    const replies = Object.keys(CHANNELS).filter((name) => CHANNELS[name].kind === 'reply');
    expect(inMain).toEqual(replies.sort());
    expect(main).toMatch(/registerChannels\(\s*ipcMain,/);
  });

  it('puts every channel that writes a line of text from the page behind the rate limiter', () => {
    // 20 lines a second, 02 section 4. `diag:activity` writes no text (it only counts a minute of use).
    const diag = Object.keys(CHANNELS).filter(
      (name) => name.startsWith('diag:') && name !== 'diag:activity',
    );
    expect(diag.sort()).toEqual(['diag:error', 'diag:fps', 'diag:note', 'diag:visibility']);
    for (const channel of diag)
      expect([channel, CHANNELS[channel].perSecond]).toEqual([channel, 20]);
  });
});
