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
  // The market board's key and holdings. The key goes one way: the page is only told whether one is saved. Each answers
  // `{ state, ok, message }`.
  saveMarketKey: (id, secret) =>
    ipcRenderer.invoke('settings-window:market-key', String(id), String(secret)),
  removeMarketKey: () => ipcRenderer.invoke('settings-window:market-key-remove'),
  changeMarket: (change) => ipcRenderer.invoke('settings-window:market-change', change),
  checkNow: () => ipcRenderer.invoke('settings-window:check'),
  openDownloadPage: () => ipcRenderer.send('settings-window:download'),
  openOpenMeteo: () => ipcRenderer.send('settings-window:open-meteo'),
  // The city box: the main process searches, keeps the results, and saves the one whose number the page gives.
  searchCity: (text) => ipcRenderer.invoke('settings-window:city-search', String(text)),
  chooseCity: (id) => ipcRenderer.invoke('settings-window:city', Number(id)),
  guessCity: () => ipcRenderer.invoke('settings-window:city-guess'),
  copyDiagnostics: () => ipcRenderer.invoke('settings-window:diagnostics'),
  sendErrorReport: () => ipcRenderer.send('settings-window:report'),
  close: () => ipcRenderer.send('settings-window:close'),
  // The page uses the Escape key itself while a town of the city list has the focus (it goes back to the box): the window stays.
  escapeIsMine: (yes) => ipcRenderer.send('settings-window:escape-mine', yes === true),
  // The state again, when something changed outside the window (the tray, the system's login item, a new mode).
  onState: (callback) => {
    ipcRenderer.on('settings-window:changed', (_event, state) => callback(state));
  },
});
