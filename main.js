const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWin = null;
// solo se abren en el navegador enlaces web normales (nunca archivos ni otros protocolos)
function openSafe(url) { try { const u = new URL(url); if (u.protocol === 'https:' || u.protocol === 'http:') shell.openExternal(u.href); } catch (_) { } }
// carpetas donde la app puede escribir: las que el usuario eligió en esta sesión y la última bajada del servidor
const allowedDirs = new Set();
function checkDir(dir) {
  const d = path.resolve(String(dir || ''));
  const ok = allowedDirs.has(d) || (lastPull && path.resolve(lastPull.dir) === d);
  if (!ok || !fs.existsSync(d)) throw new Error('La misión cambió o ya no existe. Vuelve a revisarla o a exportar para bajarla otra vez.');
  return d;
}
function createWindow() {
  const win = mainWin = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1000, minHeight: 650,
    backgroundColor: '#121513', title: 'DayZ Types Studio',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: true }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { openSafe(url); return { action: 'deny' }; });
  // la ventana principal nunca navega fuera de la app (protege el acceso a archivos que tiene la app)
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); openSafe(url); } });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });
}

ipcMain.handle('save-file', async (e, name, content) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showSaveDialog(win, { defaultPath: name, filters: [{ name: 'Archivos', extensions: [path.extname(name).slice(1) || 'xml'] }] });
  if (r.canceled || !r.filePath) return { ok: false };
  if (fs.existsSync(r.filePath)) fs.copyFileSync(r.filePath, r.filePath + '.bak');
  fs.writeFileSync(r.filePath, content, 'utf8');
  return { ok: true, path: r.filePath };
});

ipcMain.handle('save-folder', async (e, files) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { title: 'Elige la carpeta db de tu misión', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  const dir = r.filePaths[0];
  try {
    for (const f of files) {
      const safe = path.basename(f.name);
      const p = path.join(dir, safe);
      if (fs.existsSync(p)) fs.copyFileSync(p, p + '.bak');
      fs.writeFileSync(p, f.content, 'utf8');
    }
    return { ok: true, folder: dir };
  } catch (err) { return { ok: false, error: err.message }; }
});

// --- Asistente de exportación: leer y escribir en la carpeta de la misión ---
const { readMission } = require('./mission');
let lastPull = null;
ipcMain.handle('pick-mission', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { title: 'Elige tu carpeta dayzOffline.chernarusplus (la misión)', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  const dir = r.filePaths[0];
  if (!fs.existsSync(path.join(dir, 'cfgeconomycore.xml'))) return { ok: false, error: 'En esa carpeta no está cfgeconomycore.xml. Elige la carpeta de la misión (dayzOffline.chernarusplus), no la carpeta db.' };
  allowedDirs.add(path.resolve(dir));
  return readMission(dir);
});
ipcMain.handle('apply-mission', async (e, dir, writes) => {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const done = [], backups = [];
  try {
    dir = checkDir(dir);
    if (!Array.isArray(writes)) throw new Error('Datos inválidos');
    for (const w of writes) {
      if (!w || typeof w.rel !== 'string' || (!w.remove && typeof w.content !== 'string')) throw new Error('Datos inválidos');
      const target = path.resolve(dir, w.rel);
      if (!target.startsWith(path.resolve(dir) + path.sep)) throw new Error('Ruta inválida: ' + w.rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      if (w.remove) {
        if (fs.existsSync(target)) { const b = target + '.' + stamp + '.bak'; fs.renameSync(target, b); backups.push(path.relative(dir, b)); }
        done.push(w.rel); continue;
      }
      if (fs.existsSync(target)) { const b = target + '.' + stamp + '.bak'; fs.copyFileSync(target, b); backups.push(path.relative(dir, b)); }
      fs.writeFileSync(target, w.content, 'utf8');
      done.push(w.rel);
    }
    return { ok: true, done, backups };
  } catch (err) { return { ok: false, error: err.message, done, backups }; }
});

// --- Servidor por SFTP / FTP ---
const FTP = require('./ftp');
const { safeStorage } = require('electron');
const cfgPath = () => path.join(app.getPath('userData'), 'servidor.json');
let memPass = null;
function loadSrv() { try { return JSON.parse(fs.readFileSync(cfgPath(), 'utf8')); } catch (_) { return {}; } }
function srvWithPass() {
  const c = loadSrv();
  let pw = memPass;
  if (!pw && c.passEnc && safeStorage.isEncryptionAvailable()) { try { pw = safeStorage.decryptString(Buffer.from(c.passEnc, 'base64')); } catch (_) { } }
  if (!c.host || !pw) throw new Error('Falta configurar el servidor (host, usuario y contraseña) en la pestaña Servidor.');
  return Object.assign({}, c, { password: pw });
}
function rememberKey(r) {
  if (r && r.hostKey) { const c = loadSrv(); if (!c.hostKey && c.secure === 'sftp') { c.hostKey = r.hostKey; fs.writeFileSync(cfgPath(), JSON.stringify(c, null, 1)); } delete r.hostKey; }
  return r;
}
const wrap = fn => async (...a) => { try { return rememberKey(await fn(...a)); } catch (err) { return { ok: false, error: FTP.niceError(err) }; } };
ipcMain.handle('srv-get', () => { const c = loadSrv(); const has = !!(memPass || c.passEnc); delete c.passEnc; const hk = c.hostKey; delete c.hostKey; return Object.assign(c, { hasPass: has, hostKey: hk ? hk.slice(0, 16) : '' }); });
ipcMain.handle('srv-set', (e, c) => {
  const cur = loadSrv();
  const out = { host: String(c.host || '').trim(), port: +c.port || 21, user: String(c.user || '').trim(), secure: ['ftps', 'sftp'].includes(c.secure) ? c.secure : 'ftp', missionPath: String(c.missionPath || '').trim(), logsPath: String(c.logsPath || '').trim(), passEnc: cur.passEnc, hostKey: cur.hostKey };
  if (FTP.cleanHost(out.host) !== FTP.cleanHost(cur.host || '') || out.port !== cur.port || c.forgetKey) delete out.hostKey;
  out.host = FTP.cleanHost(out.host);
  if (c.password) {
    memPass = c.password;
    if (safeStorage.isEncryptionAvailable()) out.passEnc = safeStorage.encryptString(c.password).toString('base64');
  }
  if (c.forget) { memPass = null; delete out.passEnc; }
  fs.mkdirSync(path.dirname(cfgPath()), { recursive: true });
  fs.writeFileSync(cfgPath(), JSON.stringify(out, null, 1));
  return { ok: true, saved: !!out.passEnc };
});
ipcMain.handle('srv-test', wrap(async () => FTP.test(srvWithPass())));
ipcMain.handle('srv-discover', wrap(async () => Object.assign({ ok: true }, await FTP.discover(srvWithPass()))));
ipcMain.handle('srv-pull', wrap(async () => {
  const cfg = srvWithPass();
  if (!cfg.missionPath) throw new Error('Falta la carpeta de la misión en el servidor.');
  const base = path.join(app.getPath('documents'), 'DayZ Types Studio', 'servidor');
  const name = (path.posix.basename(cfg.missionPath.replace(/\/+$/, '')) || 'mision').replace(/[^\w.-]/g, '_');
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  // cada bajada va a su propia carpeta (copia exacta de cómo estaba el servidor); se guardan las últimas 10
  const dir = path.join(base, name + '_' + stamp);
  fs.mkdirSync(base, { recursive: true });
  try {
    const old = fs.readdirSync(base).filter(f => f.startsWith(name + '_')).sort();
    for (const o of old.slice(0, Math.max(0, old.length - 9))) fs.rmSync(path.join(base, o), { recursive: true, force: true });
  } catch (_) { }
  let r;
  try { r = await FTP.pull(cfg, dir); }
  catch (err) { fs.rmSync(dir, { recursive: true, force: true }); throw err; } // no dejar copias a medias
  lastPull = { dir, hashes: r.hashes };
  return Object.assign(readMission(dir), { fromServer: true, remote: cfg.missionPath, pulled: r.count });
}));
ipcMain.handle('srv-push', wrap(async (e, dir, rels, removes) => {
  if (!lastPull || path.resolve(String(dir || '')) !== path.resolve(lastPull.dir)) throw new Error('La misión cambió desde que la revisaste (se bajó otra copia). Vuelve a revisar o a exportar.');
  if (!Array.isArray(rels) || !Array.isArray(removes)) throw new Error('Datos inválidos');
  const ok = r => typeof r === 'string' && r && !r.split(/[\\/]/).includes('..') && !path.isAbsolute(r) && !/^[\\/]/.test(r);
  if (![...rels, ...removes].every(ok)) throw new Error('Ruta inválida');
  const r = await FTP.push(srvWithPass(), lastPull.dir, rels, removes, lastPull.hashes);
  if (r.ok) lastPull = null; // después de subir hay que volver a bajar para el siguiente cambio
  return r;
}));
ipcMain.handle('srv-logs', wrap(async () => { const cfg = srvWithPass(); if (!cfg.logsPath) throw new Error('Falta la carpeta de logs en el servidor.'); return { ok: true, files: await FTP.listLogs(cfg) }; }));
ipcMain.handle('srv-log', wrap(async (e, name) => Object.assign({ ok: true, name }, await FTP.getLog(srvWithPass(), name))));
ipcMain.handle('pick-log', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { title: 'Elige tus logs del servidor (.RPT, script.log, LBmaster… puedes elegir varios)', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Logs', extensions: ['rpt', 'RPT', 'adm', 'ADM', 'log', 'txt'] }] });
  if (r.canceled || !r.filePaths.length) return { ok: false };
  // máximo 24 MB en total, repartido entre los archivos (se lee la última parte de cada uno)
  const paths = r.filePaths.slice(0, 8), per = Math.floor(24 * 1024 * 1024 / paths.length);
  let text = '', cut = false, size = 0; const names = [];
  for (const p of paths) {
    const sz = fs.statSync(p).size, len = Math.min(sz, per), b = Buffer.alloc(len);
    const fd = fs.openSync(p, 'r'); fs.readSync(fd, b, 0, len, sz - len); fs.closeSync(fd);
    text += b.toString('utf8') + '\n'; size += sz;
    if (sz > per) cut = true;
    names.push(path.basename(p) + (sz > per ? ' (última parte)' : ''));
  }
  return { ok: true, name: names.join(' + '), text, cut: false, anyCut: cut, size };
});

// --- captura de coordenadas desde el portapapeles (iZurvive Ctrl+C) ---
const { clipboard } = require('electron');
let clipTimer = null, lastClip = '';
ipcMain.handle('clip-watch', (e, on) => {
  clearInterval(clipTimer); clipTimer = null;
  if (!on) return true;
  lastClip = clipboard.readText();
  const sender = e.sender;
  clipTimer = setInterval(() => {
    if (sender.isDestroyed()) { clearInterval(clipTimer); return; }
    const t = clipboard.readText();
    if (t !== lastClip) { lastClip = t; sender.send('clip', t); }
  }, 300);
  return true;
});
app.on('web-contents-created', (e, wc) => {
  if (wc.getType() === 'webview') {
    wc.setWindowOpenHandler(({ url }) => { openSafe(url); return { action: 'deny' }; });
  }
});
app.on('web-contents-created', (e, wc) => {
  wc.on('will-attach-webview', (ev, prefs, params) => {
    delete prefs.preload; prefs.nodeIntegration = false; prefs.contextIsolation = true;
    if (!/^https:\/\/([a-z0-9-]+\.)*(izurvive\.com|ginfo\.gg)\//i.test(params.src)) ev.preventDefault();
  });
});

// Una sola ventana: si abren la app otra vez, se trae al frente la que ya está abierta
if (!app.requestSingleInstanceLock()) { app.quit(); }
else {
  app.on('second-instance', () => {
    if (mainWin) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.show(); mainWin.focus(); }
  });
  app.whenReady().then(() => {
    // permisos del navegador: solo se permite copiar al portapapeles (iZurvive usa Ctrl+C para coordenadas)
    const { session } = require('electron');
    const allow = p => p === 'clipboard-sanitized-write';
    for (const ses of [session.defaultSession, session.fromPartition('persist:izurvive')]) {
      ses.setPermissionRequestHandler((wc, perm, cb) => cb(allow(perm)));
      ses.setPermissionCheckHandler((wc, perm) => allow(perm));
    }
    createWindow();
  });
}
app.on('window-all-closed', () => app.quit());
