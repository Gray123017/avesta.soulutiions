// preload.js — the only bridge between the UI and the main process
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mc', {
  load: () => ipcRenderer.invoke('store:load'),
  save: (data) => ipcRenderer.invoke('store:save', data),
  setSecret: (value) => ipcRenderer.invoke('secret:set', value),
  hasSecret: () => ipcRenderer.invoke('secret:has'),
  ask: (req) => ipcRenderer.invoke('ai:ask', req),
  openText: (opts) => ipcRenderer.invoke('file:open-text', opts),
  saveText: (opts) => ipcRenderer.invoke('file:save-text', opts),
  copy: (text) => ipcRenderer.invoke('clipboard:write', text),
  openUrl: (url) => ipcRenderer.invoke('shell:open', url),
  info: () => ipcRenderer.invoke('app:info')
});
