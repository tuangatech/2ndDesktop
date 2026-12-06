import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The bridge is what a page can call (docs/platform/02 section 4: "a bridge that is harmless when abused"). A new
// function here is a decision, so it has to be added to this list on purpose, with a review.
const BRIDGE = [
  'getAppInfo',
  'getSettings',
  'getWeatherTable',
  'keepRecordCopy',
  'loadRecord',
  'onAction',
  'onMenuRequest',
  'onPause',
  'onPointer',
  'onSaveAndClose',
  'onSettingsChanged',
  'onWeatherTable',
  'openMenu',
  'reportActivity',
  'reportError',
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
  'checkNow',
  'chooseCity',
  'close',
  'copyDiagnostics',
  'escapeIsMine',
  'getState',
  'guessCity',
  'onSection',
  'onState',
  'openDownloadPage',
  'openOpenMeteo',
  'resetSceneOptions',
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

  it('uses exactly the channels that the main process answers', () => {
    const channels = /ipcRenderer\.(?:send|invoke)\('([^']+)'/g;
    const fromPage = [
      ...new Set(
        [preload, reportPreload, settingsPreload].flatMap((source) => all(source, channels)),
      ),
    ];
    const inMain = [...new Set(all(main, /ipcMain\.(?:on|handle)\(\s*'([^']+)'/g))];
    expect(inMain.sort()).toEqual(fromPage.sort());
  });

  it('puts every channel that writes a line of text from the page behind the rate limiter', () => {
    // 20 lines a second, 02 section 4. `diag:activity` writes no text (it only counts a minute of use).
    const lines = ['diag:error', 'diag:fps', 'diag:note', 'diag:visibility'];
    const diag = all(main, /ipcMain\.on\(\s*'(diag:[^']+)'/g).filter(
      (name) => name !== 'diag:activity',
    );
    expect(diag.sort()).toEqual(lines);
    for (const channel of lines) {
      expect(main).toMatch(new RegExp(`ipcMain\\.on\\(\\s*'${channel}',\\s*limited\\(`));
    }
  });
});
