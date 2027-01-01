'use strict';
// CommonJS on purpose: sandboxed preload scripts cannot be ES modules.
// Only a fixed list of functions is exposed. The renderer never gets ipcRenderer itself.
const { contextBridge, ipcRenderer } = require('electron');

// The generation of the page load (the main process puts it in the URL): record calls carry it, so that a late save of
// the old scene at a switch is not taken for the new one (app/main/scene-binding.js).
const generation = Number(new URLSearchParams(globalThis.location?.search ?? '').get('gen'));

// WebRTC is not governed by the page's content policy, and a scene must not reach the network at all (docs/platform/05, section 12). The
// page's own constructors are removed before any of its scripts run (`executeInMainWorld` is synchronous). This is one layer
// of three: a page can still get the constructors from a frame it makes, which the window's WebRTC policy and the session's
// proxy (app/main/session-policy.js) close (DEC-168).
const removeWebRtc = () => {
  for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel']) {
    try {
      delete globalThis[name];
    } catch {
      /* a missing name is the goal */
    }
  }
};
contextBridge.executeInMainWorld({ func: removeWebRtc });

contextBridge.exposeInMainWorld('desktop2', {
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowClose: () => ipcRenderer.send('window:close'),
  openMenu: () => ipcRenderer.send('menu:open'),
  reportVisibility: (state) => ipcRenderer.send('diag:visibility', String(state)),
  reportFps: (fps) => ipcRenderer.send('diag:fps', Number(fps)),
  reportError: (text) => ipcRenderer.send('diag:error', String(text).slice(0, 2000)),
  // The tank is built and running; the main process counts 10 stable seconds before it trusts a desktop attach.
  reportReady: (info) => ipcRenderer.send('scene:ready', { name: String(info?.name ?? '') }),
  // The scene could not start, or keeps failing: the main process loads the page again (page-recovery.js).
  reportFailed: () => ipcRenderer.send('scene:failed', generation),
  // A click or key press in the window (the usage log counts minutes with activity).
  reportActivity: () => ipcRenderer.send('diag:activity'),
  // The player used a scene: the first-launch hint is not shown again in this run (app/page/hint.js).
  answerHint: () => ipcRenderer.send('hint:answered'),
  reportNote: (text) => ipcRenderer.send('diag:note', String(text).slice(0, 2000)),
  // The saved progress of the scene, one record per scene id. No call carries an
  // id: the records are always those of the scene the main process assigned to this page (docs/platform/02 section 4).
  loadRecord: () => ipcRenderer.invoke('record:load', generation),
  saveRecord: (record) => ipcRenderer.send('record:save', record, generation),
  // Keeps a record that had to be repaired or replaced next to it (the main process names the file).
  keepRecordCopy: (record) => ipcRenderer.send('record:keep-copy', record, generation),
  // Tray menu: the main process asks for the scene's lines and items before it opens the menu, and forwards the chosen id.
  onMenuRequest: (callback) => {
    ipcRenderer.on('scene:menu-request', () => ipcRenderer.send('scene:menu', callback()));
  },
  // Desktop mode: the pointer position in tank coordinates, or null when it is not over the tank.
  onPointer: (callback) => {
    ipcRenderer.on('pointer:pos', (_event, point) => callback(point));
  },
  // Desktop mode: a double click on the bare desktop, in tank coordinates (DEC-188).
  onDrop: (callback) => {
    ipcRenderer.on('pointer:drop', (_event, point) => callback(point));
  },
  onAction: (callback) => {
    ipcRenderer.on('scene:action', (_event, id) => callback(String(id)));
  },
  // The settings the renderer needs (the sound switch); the menus in the main process change them.
  getSettings: () => ipcRenderer.invoke('settings:get'),
  onSettingsChanged: (callback) => {
    ipcRenderer.on('settings:changed', (_event, settings) => callback(settings));
  },
  // A scene switch (docs/platform/01 section 4): the main process asks for a last save, and the page says it is done.
  onSaveAndClose: (callback) => {
    ipcRenderer.on('scene:save-and-close', () => callback());
  },
  reportSaved: () => ipcRenderer.send('scene:saved'),
  // The hourly table of the weather (rows, or null: the world is simulated). Only a page whose scene declares `weather@1` and
  // `place: "coarse"` is given one (app/main/weather/grant.js); the page never asks the provider itself.
  getWeatherTable: () => ipcRenderer.invoke('weather:table'),
  onWeatherTable: (callback) => {
    ipcRenderer.on('weather:table', (_event, rows) => callback(rows));
  },
  // The market's prices with the holdings (`{ keySaved, keyUnreadable, keyRefused, quotes, holdings, references }`, or null). Only the
  // bundled board is given them (app/main/market/grant.js); the key stays in the main process.
  getQuotes: () => ipcRenderer.invoke('quotes:table'),
  onQuotes: (callback) => {
    ipcRenderer.on('quotes:table', (_event, given) => callback(given));
  },
  // Desktop mode: the display, its taskbar or its Dock changed (DEC-240). The numbers are what `screen` gives a page.
  onScreenChange: (callback) => {
    ipcRenderer.on('scene:screen-changed', (_event, numbers) => callback(numbers));
  },
  onPause: (callback) => {
    ipcRenderer.on('scene:pause', (_event, paused) => callback(Boolean(paused)));
  },
  // The frame watchdog of the main process halved (true) or gave back (false) the frame cap (DEC-163).
  onFrameSlow: (callback) => {
    ipcRenderer.on('scene:frame-slow', (_event, slowed) => callback(Boolean(slowed)));
  },
});
