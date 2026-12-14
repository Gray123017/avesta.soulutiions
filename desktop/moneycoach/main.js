// main.js — Electron main process for Avesta MoneyCoach
'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, clipboard, Menu, net } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const DATA_FILE = () => path.join(app.getPath('userData'), 'moneycoach-data.json');
const SECRET_FILE = () => path.join(app.getPath('userData'), 'moneycoach-secret.bin');
const API_VERSION = '2026-10-21';
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#F7F3EC',
    title: 'Avesta MoneyCoach',
    icon: path.join(__dirname, 'build', 'icon.png'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
  // Links never open inside the app window
  win.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); openExternal(url); } });
}

function openExternal(url) {
  if (/^(https?:|mailto:)/i.test(String(url))) shell.openExternal(url);
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
  fs.renameSync(tmp, file);
}

ipcMain.handle('store:load', () => {
  const data = readJson(DATA_FILE(), null);
  if (data) return data;
  return readJson(DATA_FILE() + '.bak', null);
});

ipcMain.handle('store:save', (_e, data) => {
  writeAtomic(DATA_FILE(), JSON.stringify(data, null, 2));
  return true;
});

ipcMain.handle('secret:set', (_e, value) => {
  const file = SECRET_FILE();
  if (!value) { try { fs.unlinkSync(file); } catch { /* already gone */ } return { ok: true, encrypted: false }; }
  if (safeStorage.isEncryptionAvailable()) {
    fs.writeFileSync(file, safeStorage.encryptString(String(value)));
    return { ok: true, encrypted: true };
  }
  // Fallback when the OS keyring is unavailable: base64 only, and the UI says so.
  fs.writeFileSync(file, 'b64:' + Buffer.from(String(value)).toString('base64'));
  return { ok: true, encrypted: false };
});

function readSecret() {
  try {
    const buf = fs.readFileSync(SECRET_FILE());
    if (buf.slice(0, 4).toString() === 'b64:') return Buffer.from(buf.slice(4).toString(), 'base64').toString();
    return safeStorage.decryptString(buf);
  } catch { return ''; }
}

ipcMain.handle('secret:has', () => !!readSecret());

ipcMain.handle('ai:ask', async (_e, req) => {
  const key = readSecret();
  if (!key) return { ok: false, error: 'No Claude API key saved. Add one in Settings.' };
  const headers = { 'content-type': 'application/json', 'anthropic-version': API_VERSION, 'x-api-key': key };
  if (req.workspaceId) headers['anthropic-workspace-id'] = req.workspaceId;
  const body = {
    model: req.model || 'claude-sonnet-5-5',
    max_tokens: req.maxTokens || 3000,
    system: [{ type: 'text', text: req.system || '' }],
    messages: [{ role: 'user', content: req.prompt }]
  };
  try {
    const res = await net.fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (json && json.error && json.error.message) || `HTTP ${res.status}`;
      return { ok: false, error: msg, status: res.status };
    }
    const text = (json.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n\n');
    return { ok: true, text, model: json.model, usage: json.usage };
  } catch (err) {
    return { ok: false, error: 'Could not reach the Claude API. Check your internet connection. (' + err.message + ')' };
  }
});

ipcMain.handle('file:open-text', async (_e, opts) => {
  const r = await dialog.showOpenDialog(win, {
    title: (opts && opts.title) || 'Open file',
    properties: ['openFile'],
    filters: (opts && opts.filters) || [{ name: 'Statements', extensions: ['csv', 'txt', 'tsv'] }, { name: 'All files', extensions: ['*'] }]
  });
  if (r.canceled || !r.filePaths.length) return null;
  const file = r.filePaths[0];
  const stat = fs.statSync(file);
  if (stat.size > 20 * 1024 * 1024) return { error: 'That file is over 20 MB. Export a shorter date range.' };
  return { name: path.basename(file), text: fs.readFileSync(file, 'utf8') };
});

ipcMain.handle('file:save-text', async (_e, { defaultName, text, filters }) => {
  const r = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('documents'), defaultName || 'export.csv'),
    filters: filters || [{ name: 'CSV', extensions: ['csv'] }]
  });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, text, 'utf8');
  return r.filePath;
});

ipcMain.handle('clipboard:write', (_e, text) => { clipboard.writeText(String(text || '')); return true; });
ipcMain.handle('shell:open', (_e, url) => { openExternal(url); return true; });
ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, dataFile: DATA_FILE() }));

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [{ role: 'quit' }] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { label: 'Help', submenu: [{ label: 'Avesta website', click: () => openExternal('https://avesta.solutions') }] }
  ]));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
