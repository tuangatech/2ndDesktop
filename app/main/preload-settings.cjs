'use strict';
// CommonJS on purpose: sandboxed preload scripts cannot be ES modules.
// The bridge of the Settings window (v0.3 V5): a fixed list of calls. The page asks; the main process checks who asks,
// what is asked, and does it. The page never gets ipcRenderer itself.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop2Settings', {
  getState: () => ipcRenderer.invoke('settings-window:state'),
  set: (key, value) => ipcRenderer.invoke('settings-window:set', String(key), value),
  // The running scene's options (the section "This scene"): the main process checks the value against the manifest.
  setSceneOption: (id, value) =>
    ipcRenderer.invoke('settings-window:scene-option', String(id), value),
  resetSceneOptions: () => ipcRenderer.invoke('settings-window:scene-reset'),
  // The "Try it" world group: a patch of the season, the weather and the temperature, or null to let go of all of it.
  setWorldPreview: (patch) => ipcRenderer.invoke('settings-window:world', patch),
  checkNow: () => ipcRenderer.invoke('settings-window:check'),
  openDownloadPage: () => ipcRenderer.send('settings-window:download'),
  openOpenMeteo: () => ipcRenderer.send('settings-window:open-meteo'),
  // The city box: the main process searches, keeps the results, and saves the one whose number the page gives.
  searchCity: (text) => ipcRenderer.invoke('settings-window:city-search', String(text)),
  chooseCity: (id) => ipcRenderer.invoke('settings-window:city', Number(id)),
  useDefaultPlace: () => ipcRenderer.invoke('settings-window:city-default'),
  copyDiagnostics: () => ipcRenderer.invoke('settings-window:diagnostics'),
  sendErrorReport: () => ipcRenderer.send('settings-window:report'),
  close: () => ipcRenderer.send('settings-window:close'),
  // The state again, when something changed outside the window (the tray, the system's login item, a new mode).
  // A section to show now (the tray item "Use live weather..." while the window is already open).
  onSection: (callback) => {
    ipcRenderer.on('settings-window:section', (_event, id) => callback(String(id)));
  },
  onState: (callback) => {
    ipcRenderer.on('settings-window:changed', (_event, state) => callback(state));
  },
});
