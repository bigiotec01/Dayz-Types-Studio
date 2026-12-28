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
    backgroundColor: '#121513', title: T('DayZ Types Studio'),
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
  const r = await dialog.showSaveDialog(win, { defaultPath: name, filters: [{ name: T('Archivos'), extensions: [path.extname(name).slice(1) || 'xml'] }] });
  if (r.canceled || !r.filePath) return { ok: false };
  if (fs.existsSync(r.filePath)) fs.copyFileSync(r.filePath, r.filePath + '.bak');
  fs.writeFileSync(r.filePath, content, 'utf8');
  return { ok: true, path: r.filePath };
});

ipcMain.handle('save-folder', async (e, files) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { title: T('Elige la carpeta db de tu misión'), properties: ['openDirectory', 'createDirectory'] });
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
  const r = await dialog.showOpenDialog(win, { title: T('Elige tu carpeta dayzOffline.chernarusplus (la misión)'), properties: ['openDirectory'] });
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
// idioma de los cuadros de Windows (elegir carpeta, guardar…): lo manda la ventana
let LANG = 'es'; let EN = {}; try { EN = require('./app/i18n-en.js'); } catch (_) { }
const T = s => (LANG === 'en' && EN[s]) || s;
ipcMain.handle('set-lang', (e, l) => { LANG = l === 'en' ? 'en' : 'es'; return true; });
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
  const snap = snapBeforeUpload(rels, removes);
  const r = await FTP.push(srvWithPass(), lastPull.dir, rels, removes, lastPull.hashes);
  if (r.ok) { lastPull = null; if (snap) r.undo = snap.id; } // después de subir hay que volver a bajar para el siguiente cambio
  else if (snap) fs.rmSync(snap.dir, { recursive: true, force: true });
  return r;
}));
// ---------- Fotos de la misión (para volver atrás) ----------
// Documentos\DayZ Types Studio\fotos\<id>\foto.json + archivos\...  Nunca incluyen la persistencia (storage_*).
const crypto = require('crypto');
const snapBase = () => path.join(app.getPath('documents'), 'DayZ Types Studio', 'fotos');
const SNAP_ID = /^\d{14}_[a-f0-9]{6}$/;
function snapDir(id) {
  if (!SNAP_ID.test(String(id))) throw new Error('Foto inválida');
  const d = path.join(snapBase(), id);
  if (!fs.existsSync(path.join(d, 'foto.json'))) throw new Error('Esa foto ya no existe');
  return d;
}
const snapMeta = id => JSON.parse(fs.readFileSync(path.join(snapDir(id), 'foto.json'), 'utf8'));
function newSnap(meta) {
  const id = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '_' + crypto.randomBytes(3).toString('hex');
  const d = path.join(snapBase(), id);
  fs.mkdirSync(path.join(d, 'archivos'), { recursive: true });
  return { id, dir: d, files: path.join(d, 'archivos'), save: m => fs.writeFileSync(path.join(d, 'foto.json'), JSON.stringify(Object.assign({ id, date: Date.now() }, meta, m), null, 1)) };
}
const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');
// recorre una carpeta local igual que el servidor (sin storage_*, .bak ni logs)
function hashLocal(root) {
  const out = {}, stack = [''];
  while (stack.length) {
    const rel = stack.pop();
    for (const f of fs.readdirSync(path.join(root, ...rel.split('/').filter(Boolean)), { withFileTypes: true })) {
      const r = rel ? rel + '/' + f.name : f.name;
      if (f.isDirectory()) { if (!FTP.SKIP_DIR(f.name)) stack.push(r); }
      else if (f.isFile() && !FTP.SKIP_FILE(f.name)) out[r] = sha1(fs.readFileSync(path.join(root, ...r.split('/'))));
    }
  }
  return out;
}
const safeRel = r => typeof r === 'string' && r && !r.split(/[\\/]/).includes('..') && !path.isAbsolute(r) && !/^[\\/]/.test(r);
const progress = e => (n, t, rel) => { try { e.sender.send('progress', { n, t, rel }); } catch (_) { } };
function pruneAuto() { // se guardan las últimas 30 fotos automáticas
  try {
    const auto = fs.readdirSync(snapBase()).filter(id => SNAP_ID.test(id)).map(id => { try { return snapMeta(id); } catch (_) { return null; } }).filter(m => m && m.auto).sort((a, b) => b.date - a.date);
    for (const m of auto.slice(30)) fs.rmSync(path.join(snapBase(), m.id), { recursive: true, force: true });
  } catch (_) { }
}
ipcMain.handle('snap-list', async () => {
  try {
    if (!fs.existsSync(snapBase())) return { ok: true, list: [] };
    const list = fs.readdirSync(snapBase()).filter(id => SNAP_ID.test(id)).map(id => { try { const m = snapMeta(id); return { id: m.id, name: m.name, date: m.date, source: m.source, kind: m.kind, auto: !!m.auto, count: Object.keys(m.files || {}).length, created: (m.created || []).length, bytes: m.bytes || 0, skipped: (m.skipped || []).length }; } catch (_) { return null; } }).filter(Boolean).sort((a, b) => b.date - a.date);
    return { ok: true, list };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('snap-create', wrap(async (e, src, name) => {
  name = String(name || '').trim().slice(0, 80) || 'Foto';
  let pickDir = null;
  if (src === 'pc') {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, { title: T('Elige la carpeta de tu misión (dayzOffline.chernarusplus)'), properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    pickDir = r.filePaths[0];
    if (!fs.existsSync(path.join(pickDir, 'cfgeconomycore.xml'))) throw new Error('En esa carpeta no está cfgeconomycore.xml. Elige la carpeta de la misión.');
  }
  const S = newSnap({ name, kind: 'full', source: src === 'pc' ? 'pc' : 'servidor' });
  try {
    if (src === 'pc') {
      const files = hashLocal(pickDir); let bytes = 0;
      for (const rel of Object.keys(files)) { const dst = path.join(S.files, ...rel.split('/')); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(path.join(pickDir, ...rel.split('/')), dst); bytes += fs.statSync(dst).size; }
      S.save({ files, bytes, from: pickDir, skipped: [] });
      return { ok: true, id: S.id, count: Object.keys(files).length, bytes };
    }
    const cfg = srvWithPass();
    if (!cfg.missionPath) throw new Error('Falta la carpeta de la misión en el servidor.');
    const r = await FTP.pullAll(cfg, S.files, progress(e));
    S.save({ files: r.hashes, bytes: r.bytes, from: cfg.missionPath, skipped: r.skipped });
    return { ok: true, id: S.id, count: r.count, bytes: r.bytes, skipped: r.skipped };
  } catch (err) { fs.rmSync(S.dir, { recursive: true, force: true }); throw err; }
}));
ipcMain.handle('snap-delete', async (e, id) => { try { fs.rmSync(snapDir(id), { recursive: true, force: true }); return { ok: true }; } catch (err) { return { ok: false, error: err.message }; } });
// compara la foto con cómo está ahora (el servidor o una carpeta) — antes de volver se saca una foto de seguridad
let pendingRestore = null;
ipcMain.handle('snap-plan', wrap(async (e, id, target) => {
  const meta = snapMeta(id);
  let cur, dir = null, safety = null;
  if (target === 'pc') {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, { title: T('Elige la carpeta de la misión donde quieres volver a la foto'), properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    dir = r.filePaths[0];
    if (!fs.existsSync(path.join(dir, 'cfgeconomycore.xml'))) throw new Error('En esa carpeta no está cfgeconomycore.xml. Elige la carpeta de la misión.');
    cur = hashLocal(dir);
  } else {
    const cfg = srvWithPass();
    const S = newSnap({ name: 'Antes de volver a «' + meta.name + '»', kind: 'full', source: 'servidor', auto: true });
    try { const r = await FTP.pullAll(cfg, S.files, progress(e)); S.save({ files: r.hashes, bytes: r.bytes, from: cfg.missionPath, skipped: r.skipped }); cur = r.hashes; safety = S.id; }
    catch (err) { fs.rmSync(S.dir, { recursive: true, force: true }); throw err; }
    pruneAuto();
  }
  const files = meta.files || {}, changed = [], missing = [], removes = [];
  let same = 0;
  for (const [rel, h] of Object.entries(files)) { if (!(rel in cur)) missing.push(rel); else if (cur[rel] !== h) changed.push(rel); else same++; }
  for (const rel of meta.created || []) if (rel in cur) removes.push(rel);
  const extra = meta.kind === 'full' ? Object.keys(cur).filter(r => !(r in files)) : [];
  pendingRestore = { id, target: target === 'pc' ? 'pc' : 'srv', dir, cur };
  return { ok: true, name: meta.name, changed, missing, removes, same, extra, safety };
}));
ipcMain.handle('snap-restore', wrap(async (e, id, rels, removes) => {
  const P = pendingRestore;
  if (!P || P.id !== id) throw new Error('Vuelve a abrir la foto (cambió algo).');
  if (!Array.isArray(rels) || !Array.isArray(removes) || ![...rels, ...removes].every(safeRel)) throw new Error('Ruta inválida');
  const meta = snapMeta(id), src = path.join(snapDir(id), 'archivos');
  if (!rels.every(r => r in (meta.files || {})) || !removes.every(r => (meta.created || []).includes(r))) throw new Error('Datos inválidos');
  pendingRestore = null;
  if (P.target === 'pc') {
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12), done = [];
    for (const rel of rels) {
      const t = path.resolve(P.dir, ...rel.split('/')); if (!t.startsWith(path.resolve(P.dir) + path.sep)) throw new Error('Ruta inválida');
      fs.mkdirSync(path.dirname(t), { recursive: true });
      if (fs.existsSync(t)) fs.copyFileSync(t, t + '.' + stamp + '.bak');
      fs.copyFileSync(path.join(src, ...rel.split('/')), t); done.push(rel);
    }
    for (const rel of removes) { const t = path.resolve(P.dir, ...rel.split('/')); if (t.startsWith(path.resolve(P.dir) + path.sep) && fs.existsSync(t)) { fs.renameSync(t, t + '.' + stamp + '.bak'); done.push(rel); } }
    return { ok: true, uploaded: rels, renamed: removes, dir: P.dir };
  }
  const hashes = {}; for (const r of [...rels, ...removes]) if (P.cur[r]) hashes[r] = P.cur[r];
  const r = await FTP.push(srvWithPass(), src, rels, removes, hashes);
  lastPull = null;
  return r;
}));
// antes de subir: guardar cómo estaban en el servidor los archivos que se van a reemplazar (para deshacer)
function snapBeforeUpload(rels, removes) {
  try {
    const files = {}, created = [], S = newSnap({ kind: 'subida', source: 'servidor', auto: true });
    let bytes = 0;
    for (const rel of [...rels, ...removes]) {
      const h = lastPull.hashes[rel];
      if (!h) { created.push(rel); continue; }
      const local = path.join(lastPull.dir, ...rel.split('/'));
      const dir = path.dirname(local), base = path.basename(local);
      // el original es el .bak más viejo que dejó la app; si no hay, el archivo no se cambió
      const baks = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.startsWith(base + '.') && /\.\d{12}\.bak$/.test(f)).sort() : [];
      const cands = [...baks.map(b => path.join(dir, b)), local].filter(f => fs.existsSync(f));
      const orig = cands.find(f => sha1(fs.readFileSync(f)) === h);
      if (!orig) continue;
      const dst = path.join(S.files, ...rel.split('/')); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(orig, dst);
      files[rel] = h; bytes += fs.statSync(dst).size;
    }
    if (!Object.keys(files).length && !created.length) { fs.rmSync(S.dir, { recursive: true, force: true }); return null; }
    const names = [...rels, ...removes].map(r => r.split('/').pop());
    S.save({ name: 'Antes de subir: ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ` y ${names.length - 3} más` : ''), files, created, bytes });
    pruneAuto();
    return S;
  } catch (_) { return null; }
}

ipcMain.handle('srv-logs', wrap(async () => { const cfg = srvWithPass(); if (!cfg.logsPath) throw new Error('Falta la carpeta de logs en el servidor.'); return { ok: true, files: await FTP.listLogs(cfg) }; }));
ipcMain.handle('srv-log', wrap(async (e, name, maxMB) => Object.assign({ ok: true, name }, await FTP.getLog(srvWithPass(), name, maxMB ? Math.min(24, Math.max(1, +maxMB)) * 1024 * 1024 : undefined))));
ipcMain.handle('srv-expansion-spawn', wrap(async () => { const cfg = srvWithPass(); if (!cfg.logsPath) return { ok: true, found: false }; return Object.assign({ ok: true }, await FTP.getProfileFile(cfg, 'ExpansionMod/Settings/SpawnSettings.json')); }));
ipcMain.handle('srv-put-profile', wrap(async (e, rel, content) => { const cfg = srvWithPass(); if (!cfg.logsPath) throw new Error('Falta la carpeta de logs/profiles en el servidor.'); if (!/^ExpansionMod\/Loadouts\/[\w .-]+\.json$/i.test(String(rel))) throw new Error('Solo se pueden cambiar loadouts de Expansion.'); JSON.parse(String(content)); return FTP.putProfileFile(cfg, rel, String(content)); }));
ipcMain.handle('srv-conteo', wrap(async () => { const cfg = srvWithPass(); if (!cfg.logsPath) return { ok: true, found: false, noLogs: true }; return Object.assign({ ok: true }, await FTP.getProfileFile(cfg, 'LZ_Conteo/conteo.txt')); }));
ipcMain.handle('srv-install-conteo', wrap(async () => {
  // dentro del instalador los archivos están en app.asar: los copio a una carpeta temporal para subirlos
  const src = path.join(__dirname, 'extras', '@LZ_Conteo'), tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'lzc-'));
  try {
    fs.mkdirSync(path.join(tmp, 'addons'));
    fs.writeFileSync(path.join(tmp, 'mod.cpp'), fs.readFileSync(path.join(src, 'mod.cpp')));
    fs.writeFileSync(path.join(tmp, 'addons', 'LZ_Conteo.pbo'), fs.readFileSync(path.join(src, 'addons', 'LZ_Conteo.pbo')));
    return await FTP.installConteo(srvWithPass(), tmp);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}));
ipcMain.handle('srv-loadouts', wrap(async () => { const cfg = srvWithPass(); if (!cfg.logsPath) throw new Error('Falta la carpeta de logs/profiles en el servidor.'); return Object.assign({ ok: true }, await FTP.getProfileJson(cfg, 'ExpansionMod/Loadouts')); }));
ipcMain.handle('pick-json-folder', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { title: T('Elige la carpeta Loadouts de Expansion (profiles\\ExpansionMod\\Loadouts)'), properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  const files = {};
  for (const f of fs.readdirSync(r.filePaths[0]).filter(n => /\.json$/i.test(n)).slice(0, 300)) { const p = path.join(r.filePaths[0], f); if (fs.statSync(p).size < 4 * 1024 * 1024) files[f] = fs.readFileSync(p, 'utf8'); }
  return { ok: true, found: true, dir: r.filePaths[0], files };
});
// ---------- Items sin type: leer solo los config.bin/config.cpp de los PBO de una carpeta de mods ----------
// No se lee el PBO entero (pueden pesar cientos de MB): solo su encabezado y los configs.
const PBO = require('./pbo');
async function pboConfigs(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    return await PBO.configsFrom(size, (off, len) => { const b = Buffer.alloc(len); const n = fs.readSync(fd, b, 0, len, off); return b.subarray(0, n); });
  } finally { fs.closeSync(fd); }
}
ipcMain.handle('scan-mods', async (e) => {
  try {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, { title: T('Elige la carpeta de tus mods (ej. @LatinosZ) — se leen todos sus PBO'), properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    const root = r.filePaths[0], pbos = [], stack = [[root, 0]];
    while (stack.length && pbos.length < 400) {
      const [d, depth] = stack.pop();
      let ls = []; try { ls = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { continue; }
      for (const f of ls) {
        const p = path.join(d, f.name);
        if (f.isDirectory() && depth < 4 && !/^(storage_|\.)/i.test(f.name)) stack.push([p, depth + 1]);
        else if (f.isFile() && /\.pbo$/i.test(f.name)) pbos.push(p);
      }
    }
    const out = [], errors = [];
    for (let i = 0; i < pbos.length; i++) {
      const p = pbos[i];
      try { out.push(Object.assign({ pbo: path.relative(root, p).replace(/\\/g, '/') }, await pboConfigs(p))); }
      catch (err) { errors.push(path.basename(p) + ': ' + err.message); }
      try { e.sender.send('progress', { n: i + 1, t: pbos.length, rel: path.basename(p) }); } catch (_) { }
    }
    return { ok: true, root, pbos: out, errors };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('srv-mods', wrap(async () => Object.assign({ ok: true }, await FTP.listMods(srvWithPass()))));
ipcMain.handle('srv-scan-mods', wrap(async (e, mods) => {
  if (!Array.isArray(mods) || !mods.length || !mods.every(m => typeof m === 'string' && /^@[^\\/]+$/.test(m))) throw new Error('Elige al menos un mod');
  return Object.assign({ ok: true }, await FTP.scanMods(srvWithPass(), mods, (n, t, rel) => { try { e.sender.send('progress', { n, t, rel }); } catch (_) { } }));
}));
// types.xml vanilla de Bohemia (para comparar). Solo se baja de esta dirección fija y se guarda 7 días.
const VANILLA_MAPS = { chernarus: 'dayzOffline.chernarusplus', livonia: 'dayzOffline.enoch', sakhal: 'dayzOffline.sakhal' };
ipcMain.handle('vanilla-types', async (e, map) => { try {
  const folder = VANILLA_MAPS[String(map || '').toLowerCase()] || VANILLA_MAPS.chernarus;
  const cache = path.join(app.getPath('userData'), 'vanilla', folder + '-types.xml');
  try { const st = fs.statSync(cache); if (Date.now() - st.mtimeMs < 7 * 864e5) return { ok: true, folder, text: fs.readFileSync(cache, 'utf8'), cached: true }; } catch (_) { }
  const url = `https://raw.githubusercontent.com/BohemiaInteractive/DayZ-Central-Economy/master/${folder}/db/types.xml`;
  const { net } = require('electron');
  const res = await net.fetch(url);
  if (!res.ok) throw new Error('No pude bajar el types.xml vanilla de GitHub (HTTP ' + res.status + ').');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 8 * 1024 * 1024 || !/<types>/i.test(buf.toString('utf8', 0, 4000))) throw new Error('Lo que bajé no parece un types.xml.');
  fs.mkdirSync(path.dirname(cache), { recursive: true }); fs.writeFileSync(cache, buf);
  return { ok: true, folder, text: buf.toString('utf8') };
} catch (err) { return { ok: false, error: /^No pude|^Lo que/.test(err.message) ? err.message : 'No pude conectar con GitHub (' + err.message + ').' }; } });
ipcMain.handle('pick-log', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { title: T('Elige tus logs del servidor (.RPT, script.log, LBmaster… puedes elegir varios)'), properties: ['openFile', 'multiSelections'], filters: [{ name: T('Logs'), extensions: ['rpt', 'RPT', 'adm', 'ADM', 'log', 'txt'] }] });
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
    // y la app (no iZurvive) puede mostrar avisos de Windows cuando vigila el servidor
    if (process.platform === 'win32') app.setAppUserModelId('com.latinosz.typesstudio');
    const allow = (p, app) => p === 'clipboard-sanitized-write' || (app && p === 'notifications');
    for (const [ses, isApp] of [[session.defaultSession, true], [session.fromPartition('persist:izurvive'), false]]) {
      ses.setPermissionRequestHandler((wc, perm, cb) => cb(allow(perm, isApp)));
      ses.setPermissionCheckHandler((wc, perm) => allow(perm, isApp));
    }
    createWindow();
  });
}
app.on('window-all-closed', () => app.quit());

// ---------- 2.7: herramientas de mods (PBO y firmas) ----------
const mtBak = () => path.join(app.getPath('documents'), 'DayZ Types Studio', 'respaldos_pbo', new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16));
function mtRun(cmd, args) {
  const { Worker } = require('worker_threads');
  return new Promise(res => {
    const w = new Worker(path.join(__dirname.replace(/app\.asar$/, 'app.asar.unpacked'), 'mtworker.js'), { workerData: { cmd, args } });
    w.once('message', m => res(m)); w.once('error', e => res({ ok: false, error: e.message }));
  });
}
ipcMain.handle('mt', async (e, cmd, args = {}) => {
  if (!['summary', 'prefix', 'pack', 'add', 'sign', 'verify', 'keys'].includes(cmd)) return { ok: false, error: 'Comando inválido' };
  if (['pack', 'add', 'sign'].includes(cmd)) args = Object.assign({}, args, { bakDir: mtBak() });
  const m = await mtRun(cmd, args);
  return m.ok ? Object.assign({ ok: true }, m.r) : m;
});
ipcMain.handle('mt-pick', async (e, kind, def) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const o = {
    folder: { title: T('Elige la carpeta (sin empaquetar)'), properties: ['openDirectory'] },
    pbo: { title: T('Elige el PBO'), properties: ['openFile'], filters: [{ name: 'PBO', extensions: ['pbo'] }] },
    key: { title: T('Elige tu clave privada (.biprivatekey)'), properties: ['openFile'], filters: [{ name: T('Clave privada'), extensions: ['biprivatekey'] }] },
    dir: { title: T('Elige la carpeta donde guardar las claves'), properties: ['openDirectory', 'createDirectory'] }
  }[kind];
  if (kind === 'save') {
    const r = await dialog.showSaveDialog(win, { title: T('Guardar el PBO como…'), defaultPath: def || 'mod.pbo', filters: [{ name: 'PBO', extensions: ['pbo'] }] });
    return r.canceled ? null : r.filePath;
  }
  if (!o) return null;
  if (def) o.defaultPath = def;
  const r = await dialog.showOpenDialog(win, o);
  return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
});
ipcMain.handle('open-path', async (e, p) => { if (typeof p === 'string' && fs.existsSync(p)) shell.showItemInFolder(p); return true; });

// ---------- 2.7: actualización automática (releases de GitHub) ----------
const UPD_API = 'https://api.github.com/repos/bigiotec01/Dayz-Types-Studio/releases/latest';
const verNum = v => String(v || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
const newer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
ipcMain.handle('upd-check', async () => {
  try {
    const { net } = require('electron');
    const r = await net.fetch(UPD_API, { headers: { 'User-Agent': 'DayZTypesStudio', Accept: 'application/vnd.github+json' } });
    if (!r.ok) return { ok: false, error: 'GitHub respondió ' + r.status };
    const j = await r.json(), asset = (j.assets || []).find(a => /Setup.*\.exe$/i.test(a.name));
    return { ok: true, current: app.getVersion(), latest: String(j.tag_name || '').replace(/^v/i, ''), newer: newer(j.tag_name, app.getVersion()), notes: String(j.body || '').slice(0, 4000), url: asset ? asset.browser_download_url : null, size: asset ? asset.size : 0, name: asset ? asset.name : '', page: j.html_url };
  } catch (e) { return { ok: false, error: 'Sin conexión con GitHub: ' + e.message }; }
});
ipcMain.handle('upd-install', async (e, url, name) => {
  if (!/^https:\/\/github\.com\/bigiotec01\/Dayz-Types-Studio\/releases\/download\//i.test(String(url)) || !/^DayZTypesStudio-Setup-[\d.]+\.exe$/i.test(String(name))) return { ok: false, error: 'Enlace de actualización inválido.' };
  const { net } = require('electron');
  const out = path.join(app.getPath('temp'), name);
  try {
    const r = await net.fetch(url, { headers: { 'User-Agent': 'DayZTypesStudio' } });
    if (!r.ok) return { ok: false, error: 'No se pudo bajar: ' + r.status };
    const total = +r.headers.get('content-length') || 0, reader = r.body.getReader(), fd = fs.openSync(out, 'w'); let got = 0, last = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; fs.writeSync(fd, Buffer.from(value)); got += value.length; if (Date.now() - last > 300) { last = Date.now(); e.sender.send('upd-progress', { got, total }); } }
    fs.closeSync(fd);
    if (total && fs.statSync(out).size !== total) return { ok: false, error: 'La descarga quedó incompleta. Intenta otra vez.' };
    // corre el instalador en modo silencioso (pide permiso de Windows), y este se encarga de abrir la app nueva
    // el instalador pide permiso de administrador: hay que abrirlo con Start-Process -Verb RunAs (spawn directo da EACCES)
    const ok = await new Promise(res => {
      const ps = require('child_process').spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command',
        `Start-Process -FilePath '${out.replace(/'/g, "''")}' -ArgumentList '/S' -Verb RunAs`], { windowsHide: true, stdio: 'ignore' });
      ps.on('error', () => res(false));
      ps.on('exit', code => res(code === 0));
    });
    if (!ok) { shell.showItemInFolder(out); return { ok: false, error: 'Windows no dejó abrir el instalador (¿le dijiste que No al permiso?). Te abrí la carpeta: ábrelo tú con doble clic: ' + out }; }
    setTimeout(() => app.quit(), 800);
    return { ok: true };
  } catch (err) { return { ok: false, error: err.message }; }
});

// ---------- 2.7: respaldo diario automático y archivos grandes de la misión ----------
ipcMain.handle('snap-daily', wrap(async e => {
  let last = 0;
  try { for (const id of fs.readdirSync(snapBase()).filter(x => SNAP_ID.test(x))) { try { const m = snapMeta(id); if (m.daily && m.date > last) last = m.date; } catch (_) { } } } catch (_) { }
  if (Date.now() - last < 22 * 3600e3) return { ok: true, skipped: true, last };
  const cfg = srvWithPass();
  if (!cfg.host || !cfg.missionPath) return { ok: true, skipped: true, noServer: true };
  const S = newSnap({ name: 'Respaldo diario', kind: 'full', source: 'servidor', auto: true, daily: true });
  try {
    const r = await FTP.pullAll(cfg, S.files, () => { });
    S.save({ files: r.hashes, bytes: r.bytes, from: cfg.missionPath, skipped: r.skipped });
    pruneAuto();
    return { ok: true, id: S.id, count: r.count, bytes: r.bytes };
  } catch (err) { fs.rmSync(S.dir, { recursive: true, force: true }); throw err; }
}));
const mgpCache = path.join(app.getPath('userData'), 'mapgrouppos-cache.json');
ipcMain.handle('srv-mapgrouppos', wrap(async () => {
  const cfg = srvWithPass();
  try { const c = JSON.parse(fs.readFileSync(mgpCache, 'utf8')); if (c.mission === cfg.missionPath && Date.now() - c.date < 7 * 864e5) return { ok: true, found: true, text: c.text, cached: true }; } catch (_) { }
  const r = await FTP.getMissionFile(cfg, 'mapgrouppos.xml');
  if (r.found) try { fs.writeFileSync(mgpCache, JSON.stringify({ mission: cfg.missionPath, date: Date.now(), text: r.text })); } catch (_) { }
  return Object.assign({ ok: true }, r);
}));

// ---------- 2.10: 📣 publicar en Discord (webhooks) ----------
// Los links de webhook se guardan cifrados con la cuenta de Windows (safeStorage) y nunca vuelven a la ventana.
const DC_RE = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d{5,25}\/[\w-]{20,120}$/;
const DC_TEST = process.env.DZTS_TEST_DISCORD || ''; // solo para pruebas automáticas (http://127.0.0.1:puerto)
const dcOk = u => DC_RE.test(u) || (DC_TEST && u.startsWith(DC_TEST + '/api/webhooks/'));
const dcPath = () => path.join(app.getPath('userData'), 'discord.json');
function dcLoad() { try { const j = JSON.parse(fs.readFileSync(dcPath(), 'utf8')); return Array.isArray(j.hooks) ? j : { hooks: [] }; } catch (_) { return { hooks: [] }; } }
function dcSave(j) { fs.mkdirSync(path.dirname(dcPath()), { recursive: true }); fs.writeFileSync(dcPath(), JSON.stringify(j, null, 1)); }
function dcUrl(h) {
  if (h.enc && safeStorage.isEncryptionAvailable()) return safeStorage.decryptString(Buffer.from(h.enc, 'base64'));
  if (h.plain) return Buffer.from(h.plain, 'base64').toString('utf8');
  throw new Error('No pude leer ese webhook. Bórralo y agrégalo otra vez.');
}
const dcPub = j => j.hooks.map(h => ({ id: h.id, name: h.name, channel: h.channel || '', hookName: h.hookName || '', tail: h.tail || '' }));
function dcErr(status, body) {
  let msg = ''; try { const j = JSON.parse(body); msg = j.message || ''; if (j.errors) msg += ' ' + JSON.stringify(j.errors).slice(0, 300); } catch (_) { msg = String(body || '').slice(0, 200); }
  if (status === 401 || status === 404) return 'Discord dice que ese webhook ya no existe (lo borraron o lo cambiaron). Crea uno nuevo en el canal y agrégalo otra vez.';
  if (status === 429) return 'Discord pide esperar un momento (mandaste muchos mensajes seguidos). Prueba en unos segundos.';
  if (status === 413) return 'La imagen es muy grande para Discord (máximo 10 MB sin Nitro en el servidor).';
  if (/username/i.test(msg)) return 'Discord no acepta ese nombre de quien publica (no puede tener la palabra "discord" ni "clyde"). Cámbialo o déjalo vacío.';
  return `Discord no lo aceptó (${status}). ${msg}`.trim();
}
ipcMain.handle('dc-hooks', () => ({ ok: true, hooks: dcPub(dcLoad()) }));
ipcMain.handle('dc-hook-add', async (e, name, url) => {
  try {
    url = String(url || '').trim().replace(/\?.*$/, '');
    if (!dcOk(url)) return { ok: false, error: 'Ese no parece un link de webhook de Discord. Tiene que empezar con https://discord.com/api/webhooks/…' };
    const r = await require('electron').net.fetch(url, { headers: { 'User-Agent': 'DayZTypesStudio' } });
    const txt = await r.text();
    if (!r.ok) return { ok: false, error: dcErr(r.status, txt) };
    let info = {}; try { info = JSON.parse(txt); } catch (_) { }
    const j = dcLoad();
    const h = { id: crypto.randomBytes(6).toString('hex'), name: String(name || '').trim().slice(0, 60) || info.name || 'Canal', hookName: String(info.name || '').slice(0, 80), channel: String(info.channel_id || ''), tail: url.slice(-4) };
    if (safeStorage.isEncryptionAvailable()) h.enc = safeStorage.encryptString(url).toString('base64'); else h.plain = Buffer.from(url).toString('base64');
    j.hooks = j.hooks.filter(x => { try { return dcUrl(x) !== url; } catch (_) { return true; } });
    j.hooks.push(h); dcSave(j);
    return { ok: true, id: h.id, hooks: dcPub(j) };
  } catch (err) { return { ok: false, error: 'No pude hablar con Discord: ' + err.message }; }
});
ipcMain.handle('dc-hook-rename', (e, id, name) => { const j = dcLoad(); const h = j.hooks.find(x => x.id === id); if (h && String(name || '').trim()) { h.name = String(name).trim().slice(0, 60); dcSave(j); } return { ok: true, hooks: dcPub(j) }; });
ipcMain.handle('dc-hook-del', (e, id) => { const j = dcLoad(); j.hooks = j.hooks.filter(x => x.id !== id); dcSave(j); return { ok: true, hooks: dcPub(j) }; });
ipcMain.handle('dc-pick-image', async () => {
  const r = await dialog.showOpenDialog(mainWin, { title: T('Elige una imagen para el anuncio'), properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  const p = r.filePaths[0], st = fs.statSync(p);
  if (st.size > 10 * 1024 * 1024) return { ok: false, error: 'Esa imagen pesa más de 10 MB y Discord no la acepta. Usa una más pequeña.' };
  allowedImg.add(p);
  const ext = path.extname(p).toLowerCase(), mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' }[ext] || 'application/octet-stream';
  return { ok: true, path: p, name: path.basename(p), size: st.size, preview: st.size < 4 * 1024 * 1024 ? `data:${mime};base64,${fs.readFileSync(p).toString('base64')}` : '' };
});
const allowedImg = new Set(DC_TEST && process.env.DZTS_TEST_IMG ? [process.env.DZTS_TEST_IMG] : []);
ipcMain.handle('dc-send', async (e, id, payload, imgPath) => {
  try {
    const h = dcLoad().hooks.find(x => x.id === id);
    if (!h) return { ok: false, error: 'Elige a qué canal mandarlo.' };
    const url = dcUrl(h);
    if (!dcOk(url)) return { ok: false, error: 'Ese webhook guardado no es válido. Bórralo y agrégalo otra vez.' };
    const p = Object.assign({}, payload);
    let opts;
    if (imgPath) {
      if (!allowedImg.has(imgPath) || !fs.existsSync(imgPath)) return { ok: false, error: 'No encuentro la imagen. Elígela otra vez.' };
      const name = path.basename(imgPath).replace(/[^\w.-]/g, '_');
      const bd = '----dzts' + crypto.randomBytes(12).toString('hex');
      const body = Buffer.concat([
        Buffer.from(`--${bd}\r\nContent-Disposition: form-data; name="payload_json"\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(p)}\r\n--${bd}\r\nContent-Disposition: form-data; name="files[0]"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`),
        fs.readFileSync(imgPath), Buffer.from(`\r\n--${bd}--\r\n`)]);
      opts = { method: 'POST', body, headers: { 'Content-Type': 'multipart/form-data; boundary=' + bd, 'User-Agent': 'DayZTypesStudio' } };
    } else opts = { method: 'POST', body: JSON.stringify(p), headers: { 'Content-Type': 'application/json', 'User-Agent': 'DayZTypesStudio' } };
    const r = await require('electron').net.fetch(url + '?wait=true', opts);
    const txt = await r.text();
    if (!r.ok) return { ok: false, error: dcErr(r.status, txt) };
    let m = {}; try { m = JSON.parse(txt); } catch (_) { }
    return { ok: true, messageId: m.id || '', channel: m.channel_id || h.channel, guild: m.guild_id || '' };
  } catch (err) { return { ok: false, error: 'No pude mandarlo a Discord: ' + err.message }; }
});
