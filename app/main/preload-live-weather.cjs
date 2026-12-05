'use strict';
// CommonJS on purpose: sandboxed preload scripts cannot be ES modules.
// The bridge of the dialog "Use live weather" (v0.3 V8c): a fixed list of calls, checked by the main process.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop2LiveWeather', {
  getState: () => ipcRenderer.invoke('live-weather:state'),
  // The main process searches, keeps the results, and takes the one whose number the page gives.
  searchCity: (text) => ipcRenderer.invoke('live-weather:search', String(text)),
  chooseCity: (id) => ipcRenderer.invoke('live-weather:choose', Number(id)),
  // The yes. True when it is saved (the window then closes).
  allow: () => ipcRenderer.invoke('live-weather:allow'),
  close: () => ipcRenderer.send('live-weather:close'),
  // The switch "Use live weather" or the saved city changed while this window is open.
  onState: (callback) => {
    ipcRenderer.on('live-weather:changed', (_event, state) => callback(state));
  },
});
