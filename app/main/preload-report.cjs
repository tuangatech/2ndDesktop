'use strict';
// CommonJS on purpose: sandboxed preload scripts cannot be ES modules.
// The bridge of the "Send error report..." window (v0.3 V3b): five calls, each carrying at most the text of the box.
// The main process builds the report, checks who is asking, and does the copying and the opening of the browser.
const { contextBridge, ipcRenderer } = require('electron');

const text = (value) => String(value ?? '').slice(0, 4000);

contextBridge.exposeInMainWorld('desktop2Report', {
  build: (what) => ipcRenderer.invoke('report:build', text(what)),
  copy: (what) => ipcRenderer.invoke('report:copy', text(what)),
  openIssue: (what) => ipcRenderer.invoke('report:issue', text(what)),
  copyAddress: () => ipcRenderer.invoke('report:copy-address'),
  cancel: () => ipcRenderer.send('report:cancel'),
});
