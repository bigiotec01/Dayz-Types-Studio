const PBO = require('./pbo');
// Conexión FTP al servidor (Pingperfect u otro host). Sin dependencias de Electron para poder probarlo aparte.
const ftp = require('basic-ftp');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Writable } = require('stream');
const SftpClient = require('ssh2-sftp-client');

const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');
const rjoin = (...a) => path.posix.join(...a.map(s => String(s || '').replace(/\\/g, '/')));
const CORE = ['cfgeconomycore.xml', 'cfgeventspawns.xml', 'cfglimitsdefinition.xml', 'cfglimitsdefinitionuser.xml', 'cfgspawnabletypes.xml', 'cfgrandompresets.xml', 'mapgroupproto.xml', 'cfggameplay.json', 'cfgeffectarea.json', 'cfgundergroundtriggers.json', 'init.c'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const transient = e => /ECONNRESET|EPIPE|ETIMEDOUT|timeout|socket hang up|data socket|closed|ECONNABORTED|\b42[156]\b/i.test(String((e && e.code) || '') + ' ' + String(e && e.message || e));

function cleanHost(h) { return String(h || '').trim().replace(/^s?ftps?:\/\//i, '').replace(/\/.*$/, '').replace(/:\d+$/, ''); }

async function connect(cfg) {
  const c = new ftp.Client(30000);
  await c.access({ host: cleanHost(cfg.host), port: +cfg.port || 21, user: cfg.user, password: cfg.password, secure: cfg.secure === 'ftps' });
  return c;
}

// Sesión que se reconecta sola. Algunos FTP (TCAdmin/Pingperfect) cortan la conexión de datos
// de golpe (ECONNRESET) al terminar un archivo o si van muchos seguidos.
function session(cfg) {
  const S = { c: null };
  S.open = async () => { if (S.c && !S.c.closed) return S.c; S.c = await connect(cfg); return S.c; };
  S.reset = () => { try { S.c && S.c.close(); } catch (_) { } S.c = null; };
  S.retry = async fn => {
    let last;
    for (let i = 0; i < 5; i++) {
      try { return await fn(await S.open()); }
      catch (e) { last = e; if (!transient(e)) throw e; S.reset(); await sleep(700 * (i + 1)); }
    }
    throw last;
  };
  S.list = dir => S.retry(c => c.list(dir));
  S.pwd = () => S.retry(c => c.pwd());
  S.ensureDir = dir => S.retry(async c => { await c.ensureDir(dir); await c.cd('/'); });
  S.rename = (a, b) => S.retry(c => c.rename(a, b));
  // Baja un archivo. Si el servidor corta al final pero ya llegó todo (mismo tamaño), se acepta.
  S.read = async (remote, size, startAt = 0) => {
    let last;
    for (let i = 0; i < 5; i++) {
      const chunks = [];
      const w = new Writable({ write(ch, e, cb) { chunks.push(ch); cb(); } });
      try {
        const c = await S.open();
        await c.downloadTo(w, remote, startAt);
        const got = Buffer.concat(chunks);
        // nunca aceptar un archivo cortado: tiene que llegar completo
        if (size != null && got.length !== size - startAt) { const e = new Error(`ECONNRESET: llegó incompleto ${remote} (${got.length} de ${size - startAt} bytes)`); e.code = 'ECONNRESET'; throw e; }
        return got;
      } catch (e) {
        last = e;
        const got = Buffer.concat(chunks);
        if (size != null && got.length > 0 && got.length === size - startAt) { S.reset(); return got; }
        if (!transient(e)) throw e;
        S.reset(); await sleep(700 * (i + 1));
      }
    }
    throw last;
  };
  // solo un pedazo del archivo (para leer el encabezado y la configuración de un PBO sin bajarlo entero)
  S.readRange = async (remote, start, len) => {
    let last;
    for (let i = 0; i < 4; i++) {
      const chunks = []; let got = 0, done = false;
      const c = await S.open();
      const w = new Writable({ write(ch, e, cb) { if (!done) { chunks.push(ch); got += ch.length; if (got >= len) { done = true; try { c.close(); } catch (_) { } } } cb(); } });
      try { await c.downloadTo(w, remote, start); }
      catch (e) { last = e; }
      if (done || (got > 0 && !last)) { S.reset(); return Buffer.concat(chunks).subarray(0, len); }
      if (last && !transient(last)) throw last;
      S.reset(); await sleep(700 * (i + 1));
    }
    throw last || new Error('No pude leer ' + remote);
  };
  S.write = async (local, remote) => {
    const size = fs.statSync(local).size;
    let last;
    for (let i = 0; i < 5; i++) {
      try {
        const c = await S.open(); await c.uploadFrom(local, remote);
        let rs = null; try { rs = await c.size(remote); } catch (_) { }
        if (rs != null && rs !== size) { const e = new Error('ECONNRESET: subida incompleta ' + remote); e.code = 'ECONNRESET'; throw e; }
        return;
      }
      catch (e) {
        last = e;
        if (!transient(e)) throw e;
        S.reset(); await sleep(700 * (i + 1));
        try { const c = await S.open(); if ((await c.size(remote)) === size) return; } catch (_) { S.reset(); }
      }
    }
    throw last;
  };
  return S;
}
// SFTP (puerto 8822 en Pingperfect): todo va cifrado. La primera vez se guarda la huella del servidor
// y después se rechaza la conexión si cambia (protege contra alguien haciéndose pasar por tu servidor).
function sftpSession(cfg) {
  const S = { c: null, hostKey: null };
  S.open = async () => {
    if (S.c) return S.c;
    const c = new SftpClient();
    await c.connect({
      host: cleanHost(cfg.host), port: +cfg.port || 22, username: cfg.user, password: cfg.password, readyTimeout: 30000,
      hostHash: 'sha256',
      hostVerifier: h => { S.hostKey = h; return !cfg.hostKey || cfg.hostKey === h; }
    }).catch(e => {
      if (cfg.hostKey && S.hostKey && S.hostKey !== cfg.hostKey) throw new Error('HOSTKEY: la huella del servidor cambió');
      throw e;
    });
    c.on('error', () => { S.c = null; });
    S.c = c; return c;
  };
  S.reset = () => { const c = S.c; S.c = null; if (c) c.end().catch(() => { }); };
  S.retry = async fn => {
    let last;
    for (let i = 0; i < 4; i++) {
      try { return await fn(await S.open()); }
      catch (e) { last = e; if (/HOSTKEY|auth|password/i.test(String(e.message)) || !transient(e)) throw e; S.reset(); await sleep(700 * (i + 1)); }
    }
    throw last;
  };
  S.list = dir => S.retry(async c => (await c.list(dir)).map(f => ({ name: f.name, isFile: f.type === '-', isDirectory: f.type === 'd', size: f.size, modifiedAt: f.modifyTime ? new Date(f.modifyTime) : null })));
  S.pwd = () => S.retry(c => c.cwd());
  S.read = (remote, size, startAt = 0) => S.retry(async c => {
    let b = await c.get(remote, undefined, startAt ? { readStreamOptions: { start: startAt } } : undefined);
    b = Buffer.isBuffer(b) ? b : Buffer.from(b);
    if (size != null && b.length !== size - startAt) { const e = new Error(`ECONNRESET: llegó incompleto ${remote}`); e.code = 'ECONNRESET'; throw e; }
    return b;
  });
  S.readRange = (remote, start, len) => S.retry(async c => {
    let b = await c.get(remote, undefined, { readStreamOptions: { start, end: start + len - 1 } });
    return Buffer.isBuffer(b) ? b : Buffer.from(b);
  });
  S.write = (local, remote) => S.retry(async c => {
    await c.put(local, remote);
    const st = await c.stat(remote).catch(() => null);
    if (st && st.size !== fs.statSync(local).size) { const e = new Error('ECONNRESET: subida incompleta ' + remote); e.code = 'ECONNRESET'; throw e; }
  });
  S.ensureDir = dir => S.retry(async c => { if (!(await c.exists(dir))) await c.mkdir(dir, true); });
  S.rename = (a, b) => S.retry(c => c.rename(a, b));
  return S;
}
async function withClient(cfg, fn) {
  const S = cfg.secure === 'sftp' ? sftpSession(cfg) : session(cfg);
  await S.open();
  try { const r = await fn(S); if (S.hostKey && r && typeof r === 'object' && !Array.isArray(r)) r.hostKey = S.hostKey; return r; } finally { S.reset(); }
}
async function exists(S, dir, name) {
  try { return (await S.list(dir)).some(f => f.name.toLowerCase() === name.toLowerCase()); } catch (_) { return false; }
}
function niceError(err) {
  const m = String(err && err.message || err);
  if (/HOSTKEY/.test(m)) return '⚠️ La huella de seguridad del servidor cambió. Puede ser que tu hosting cambió de máquina, o alguien intentando hacerse pasar por tu servidor. No me conecté. Si estás seguro de que es tu servidor, toca "Olvidar huella" y prueba otra vez.';
  if (/530|login|auth|All configured authentication methods failed/i.test(m)) return 'Usuario o contraseña incorrectos (' + m + ')';
  if (/ENOTFOUND|EAI_AGAIN/i.test(m)) return 'No se encontró el servidor. Revisa la dirección (host).';
  if (/ECONNREFUSED/i.test(m)) return 'El servidor rechazó la conexión. Revisa el puerto.';
  if (/ECONNRESET|data socket/i.test(m)) return 'El servidor cortó la conexión varias veces seguidas. Cambia a Tipo = SFTP con el puerto 8822 (es más estable y va cifrado). (' + m + ')';
  if (/timeout|ETIMEDOUT/i.test(m)) return 'Se tardó demasiado. Revisa host/puerto o prueba sin FTPS.';
  if (/certificate|self.signed|TLS|SSL/i.test(m)) return 'Error de certificado FTPS. Prueba con "FTP normal". (' + m + ')';
  if (/550|No such file|not found/i.test(m)) return 'No existe esa carpeta o archivo en el servidor. (' + m + ')';
  return m;
}

// Busca sola la carpeta de la misión y la de logs (recorre hasta 6 niveles, máx. ~120 carpetas)
async function discover(cfg) {
  return withClient(cfg, async S => {
    const start = (await S.pwd()) || '/';
    const queue = [{ dir: start, depth: 0 }], seen = new Set(), missions = [], logs = [];
    let n = 0;
    while (queue.length && n < 120) {
      const { dir, depth } = queue.shift();
      if (seen.has(dir)) continue; seen.add(dir); n++;
      let ls; try { ls = await S.list(dir); } catch (_) { continue; }
      if (ls.some(f => f.isFile && f.name.toLowerCase() === 'cfgeconomycore.xml')) missions.push(dir);
      const lg = ls.filter(f => f.isFile && /\.(rpt|adm)$|^script.*\.log$/i.test(f.name));
      if (lg.length) logs.push({ dir, count: lg.length });
      if (depth >= 6) continue;
      for (const f of ls) {
        if (!f.isDirectory || f.name.startsWith('.')) continue;
        const nm = f.name.toLowerCase();
        if (['db', 'storage_1', 'storage_0', 'addons', 'keys', 'battleye', 'dta', 'bliss', 'sakhal', 'env', 'areaflags'].includes(nm) && depth > 0) continue;
        if (/^@/.test(f.name)) continue; // carpetas de mods: pesadas y no tienen misión
        const pri = /mpmission|dayz|profile|config|chernarus|livonia|server|logs?/i.test(f.name);
        const item = { dir: rjoin(dir, f.name), depth: depth + 1 };
        if (pri) queue.unshift(item); else queue.push(item);
      }
    }
    return { missions, logs: logs.sort((a, b) => b.count - a.count).map(l => l.dir) };
  });
}

async function test(cfg) {
  return withClient(cfg, async S => {
    const r = { ok: true, mission: false, logs: false, pwd: await S.pwd() };
    if (cfg.missionPath) r.mission = await exists(S, cfg.missionPath, 'cfgeconomycore.xml');
    if (cfg.logsPath) { try { r.logs = (await S.list(cfg.logsPath)).some(f => /\.(rpt|adm|log)$/i.test(f.name)); } catch (_) { } }
    return r;
  });
}

// Baja la misión a una carpeta local nueva. Devuelve los hashes de lo que había en el servidor.
async function pull(cfg, localDir, onProgress) {
  return withClient(cfg, async S => {
    const root = cfg.missionPath;
    const ls = await S.list(root);
    const ecoEntry = ls.find(f => f.isFile && f.name.toLowerCase() === 'cfgeconomycore.xml');
    if (!ecoEntry) throw new Error('En ' + root + ' no está cfgeconomycore.xml');
    const hashes = {};
    fs.mkdirSync(path.join(localDir, 'db'), { recursive: true });
    const todo = [];
    for (const f of ls) if (f.isFile && CORE.includes(f.name.toLowerCase())) todo.push({ rel: f.name, size: f.size });
    let db = [];
    try { db = await S.list(rjoin(root, 'db')); } catch (_) { }
    for (const f of db) if (f.isFile && /\.xml$/i.test(f.name)) todo.push({ rel: 'db/' + f.name, size: f.size });
    const get = async ({ rel, size }) => {
      if (size > 12 * 1024 * 1024) return;
      const b = await S.read(rjoin(root, rel), size);
      fs.writeFileSync(path.join(localDir, rel), b);
      hashes[rel] = sha1(b);
      if (onProgress) onProgress(Object.keys(hashes).length, todo.length, rel);
    };
    for (const t of todo) await get(t);
    // también los archivos que cfgeconomycore carga de otras carpetas (<ce folder="...">)
    const eco = fs.readFileSync(path.join(localDir, ecoEntry.name), 'utf8');
    for (const ce of eco.matchAll(/<ce\s+folder\s*=\s*"([^"]+)"\s*>([\s\S]*?)<\/ce>/gi)) {
      const folder = ce[1].replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      if (!folder || folder.toLowerCase() === 'db' || folder.includes('..')) continue;
      let fl = []; try { fl = await S.list(rjoin(root, folder)); } catch (_) { continue; }
      fs.mkdirSync(path.join(localDir, folder), { recursive: true });
      for (const f of ce[2].matchAll(/<file[^>]*name\s*=\s*"([^"]+)"/gi)) {
        const e = fl.find(x => x.isFile && x.name.toLowerCase() === f[1].toLowerCase());
        if (e) await get({ rel: folder + '/' + e.name, size: e.size });
      }
    }
    // los .json que cfggameplay.json usa (spawn de jugadores, objetos…) para poder revisarlos
    const gpEntry = ls.find(f => f.isFile && f.name.toLowerCase() === 'cfggameplay.json');
    if (gpEntry) {
      let gp = ''; try { gp = fs.readFileSync(path.join(localDir, gpEntry.name), 'utf8'); } catch (_) { }
      for (const rel of gameplayRefs(gp)) {
        const dir = path.posix.dirname(rel), name = path.posix.basename(rel);
        let fl = []; try { fl = await S.list(dir === '.' ? root : rjoin(root, dir)); } catch (_) { continue; }
        const e = fl.find(x => x.isFile && x.name.toLowerCase() === name.toLowerCase());
        if (e && !hashes[(dir === '.' ? '' : dir + '/') + e.name]) { fs.mkdirSync(path.join(localDir, dir), { recursive: true }); await get({ rel: (dir === '.' ? '' : dir + '/') + e.name, size: e.size }); }
      }
    }
    return { hashes, count: Object.keys(hashes).length };
  });
}
// rutas .json dentro de cfggameplay.json (relativas a la misión, sin salirse de ella)
function gameplayRefs(text) {
  const out = new Set();
  for (const m of String(text || '').matchAll(/"([^"\\]+\.json)"/gi)) {
    const r = m[1].replace(/\\/g, '/').replace(/^\.?\/+/, '');
    if (r && !r.split('/').includes('..') && !/^[a-z]:|^\//i.test(r) && !r.startsWith('$')) out.add(r);
  }
  return [...out].slice(0, 50);
}

// Sube los archivos cambiados. Antes revisa que nadie haya cambiado esos archivos en el servidor desde que se bajaron.
async function push(cfg, localDir, rels, removes, hashes) {
  return withClient(cfg, async S => {
    const root = cfg.missionPath, conflicts = [];
    for (const rel of [...rels, ...removes]) {
      const remote = rjoin(root, rel);
      const dir = path.posix.dirname(remote), name = path.posix.basename(remote);
      let entry = null; try { entry = (await S.list(dir)).find(f => f.name.toLowerCase() === name.toLowerCase()); } catch (_) { }
      if (hashes[rel]) {
        if (!entry) continue; // lo borraron en el servidor: se vuelve a subir
        const now = sha1(await S.read(remote, entry.size));
        if (now !== hashes[rel]) conflicts.push(rel);
      } else if (entry && !removes.includes(rel)) conflicts.push(rel);
    }
    if (conflicts.length) return { ok: false, conflicts };
    const uploaded = [], renamed = [];
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
    for (const rel of rels) {
      const remote = rjoin(root, rel);
      await S.ensureDir(path.posix.dirname(remote));
      await S.write(path.join(localDir, rel), remote);
      uploaded.push(rel);
    }
    for (const rel of removes) {
      const remote = rjoin(root, rel);
      if (await exists(S, path.posix.dirname(remote), path.posix.basename(remote))) {
        await S.rename(remote, remote + '.' + stamp + '.bak');
        renamed.push(rel);
      }
    }
    return { ok: true, uploaded, renamed };
  });
}

// ---------- Fotos de la misión: bajar TODA la misión (menos la persistencia) ----------
// Nunca se toca storage_* (la persistencia: bases, carros, jugadores) ni respaldos .bak ni logs.
const SKIP_DIR = n => /^storage_/i.test(n) || n.startsWith('.');
const SKIP_FILE = n => /\.bak$|\.(rpt|adm|log|mdmp)$/i.test(n);
const SNAP_LIMITS = { file: 64 * 1024 * 1024, total: 600 * 1024 * 1024, count: 5000 };
async function walk(S, root) {
  const files = [], skipped = [];
  const queue = [''];
  while (queue.length) {
    const rel = queue.shift();
    let ls; try { ls = await S.list(rel ? rjoin(root, rel) : root); } catch (e) { if (!rel) throw e; skipped.push(rel + '/ (no se pudo leer)'); continue; }
    for (const f of ls) {
      if (f.name === '.' || f.name === '..') continue;
      const r = rel ? rel + '/' + f.name : f.name;
      if (f.isDirectory) { if (SKIP_DIR(f.name)) skipped.push(r + '/ (persistencia, no se toca)'); else queue.push(r); }
      else if (f.isFile && !SKIP_FILE(f.name)) files.push({ rel: r, size: f.size });
    }
  }
  return { files, skipped };
}
async function pullAll(cfg, localDir, onProgress) {
  return withClient(cfg, async S => {
    const root = cfg.missionPath;
    const { files, skipped } = await walk(S, root);
    if (!files.some(f => f.rel.toLowerCase() === 'cfgeconomycore.xml')) throw new Error('En ' + root + ' no está cfgeconomycore.xml');
    const hashes = {}; let total = 0, n = 0;
    for (const f of files) {
      if (f.size > SNAP_LIMITS.file) { skipped.push(f.rel + ' (muy grande)'); continue; }
      if (total + f.size > SNAP_LIMITS.total || n >= SNAP_LIMITS.count) { skipped.push(f.rel + ' (límite de tamaño)'); continue; }
      const b = await S.read(rjoin(root, f.rel), f.size);
      const dst = path.join(localDir, ...f.rel.split('/'));
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, b);
      hashes[f.rel] = sha1(b); total += b.length; n++;
      if (onProgress) onProgress(n, files.length, f.rel);
    }
    return { hashes, count: n, bytes: total, skipped };
  });
}
// cómo están ahora unos archivos en el servidor (null = no existe)
async function remoteHashes(cfg, rels) {
  return withClient(cfg, async S => {
    const out = {}, dirs = {};
    for (const rel of rels) {
      const remote = rjoin(cfg.missionPath, rel), dir = path.posix.dirname(remote), name = path.posix.basename(remote);
      if (!dirs[dir]) { try { dirs[dir] = await S.list(dir); } catch (_) { dirs[dir] = []; } }
      const e = dirs[dir].find(f => f.isFile && f.name.toLowerCase() === name.toLowerCase());
      out[rel] = e ? sha1(await S.read(remote, e.size)) : null;
    }
    return out;
  });
}

async function listLogs(cfg) {
  return withClient(cfg, async S => {
    const ls = await S.list(cfg.logsPath);
    return ls.filter(f => f.isFile && /\.(rpt|adm|log)$/i.test(f.name))
      .map(f => ({ name: f.name, size: f.size, date: f.modifiedAt ? f.modifiedAt.getTime() : 0, raw: f.rawModifiedAt || '' }))
      .sort((a, b) => (b.date - a.date) || b.name.localeCompare(a.name));
  });
}
async function getLog(cfg, name, maxBytes = 24 * 1024 * 1024) {
  if (/[\\/]/.test(name)) throw new Error('Nombre inválido');
  return withClient(cfg, async S => {
    const remote = rjoin(cfg.logsPath, name);
    let size = null;
    try { const e = (await S.list(cfg.logsPath)).find(f => f.name === name); if (e) size = e.size; } catch (_) { }
    const start = size > maxBytes ? size - maxBytes : 0;
    // los logs crecen mientras el servidor escribe: no se exige el tamaño exacto
    const b = await S.read(remote, null, start);
    return { text: b.toString('utf8'), cut: start > 0, size };
  });
}

// ---------- mods del servidor (carpetas @… junto a mpmissions) ----------
function serverRoot(cfg) {
  const mp = String(cfg.missionPath || ''), i = mp.toLowerCase().lastIndexOf('/mpmissions');
  return i > 0 ? mp.slice(0, i) : (i === 0 ? '/' : null);
}
// sube el mod de servidor @LZ_Conteo (viene dentro de la app) a la raíz del servidor
async function installConteo(cfg, localDir) {
  const root = serverRoot(cfg); if (!root) throw new Error('No sé dónde está la raíz del servidor (revisa la carpeta de la misión).');
  return withClient(cfg, async S => {
    const base = rjoin(root, '@LZ_Conteo');
    await S.ensureDir(rjoin(base, 'addons'));
    await S.write(path.join(localDir, 'mod.cpp'), rjoin(base, 'mod.cpp'));
    await S.write(path.join(localDir, 'addons', 'LZ_Conteo.pbo'), rjoin(base, 'addons/LZ_Conteo.pbo'));
    return { ok: true, remote: base };
  });
}
async function listMods(cfg) {
  const root = serverRoot(cfg);
  if (!root) throw new Error('No sé dónde está la carpeta del servidor: la carpeta de la misión debe estar dentro de "mpmissions".');
  return withClient(cfg, async S => {
    const mods = [];
    for (const d of (await S.list(root)).filter(f => f.isDirectory && f.name.startsWith('@')).slice(0, 100)) {
      let ad = null; try { ad = (await S.list(rjoin(root, d.name))).find(f => f.isDirectory && f.name.toLowerCase() === 'addons'); } catch (_) { }
      let pbos = [];
      if (ad) try { pbos = (await S.list(rjoin(root, d.name, ad.name))).filter(f => f.isFile && /\.pbo$/i.test(f.name)); } catch (_) { }
      mods.push({ name: d.name, addons: ad ? ad.name : null, pbos: pbos.length, bytes: pbos.reduce((a, f) => a + (f.size || 0), 0) });
    }
    return { root, mods };
  });
}
async function scanMods(cfg, names, onProgress) {
  const root = serverRoot(cfg);
  return withClient(cfg, async S => {
    const list = [], pbos = [], errors = [];
    for (const m of names) {
      try {
        const ad = (await S.list(rjoin(root, m))).find(f => f.isDirectory && f.name.toLowerCase() === 'addons');
        if (!ad) { errors.push(m + ': no tiene carpeta addons'); continue; }
        for (const f of (await S.list(rjoin(root, m, ad.name))).filter(f => f.isFile && /\.pbo$/i.test(f.name))) list.push({ rel: m + '/' + ad.name + '/' + f.name, size: f.size });
      } catch (e) { errors.push(m + ': ' + e.message); }
    }
    for (let i = 0; i < list.length && i < 600; i++) {
      const f = list[i];
      try { pbos.push(Object.assign({ pbo: f.rel }, await PBO.configsFrom(f.size, (off, len) => S.readRange(rjoin(root, f.rel), off, len)))); }
      catch (e) { errors.push(f.rel.split('/').pop() + ': ' + e.message); }
      if (onProgress) onProgress(i + 1, list.length, f.rel.split('/').pop());
    }
    return { root: root + ' (' + names.join(', ') + ')', pbos, errors };
  });
}

// lee un archivo grande de la misión que no se baja siempre (ej. mapgrouppos.xml)
async function getMissionFile(cfg, rel) {
  if (!/^[\w.-]+\.xml$/i.test(rel)) throw new Error('Archivo inválido');
  return withClient(cfg, async S => {
    const ls = await S.list(cfg.missionPath), f = ls.find(x => x.isFile && x.name.toLowerCase() === rel.toLowerCase());
    if (!f) return { found: false };
    return { found: true, size: f.size, text: (await S.read(rjoin(cfg.missionPath, f.name), f.size)).toString('utf8') };
  });
}

// lee un solo archivo de la carpeta de logs/profiles (ej. ExpansionMod/Settings/SpawnSettings.json)
async function getProfileFile(cfg, rel) {
  if (!/^[\w./ -]+$/.test(rel) || rel.split('/').includes('..')) throw new Error('Ruta inválida');
  return withClient(cfg, async S => {
    const dir = rjoin(cfg.logsPath, path.posix.dirname(rel)), name = path.posix.basename(rel);
    let ls; try { ls = await S.list(dir); } catch (_) { return { found: false }; }
    const f = ls.find(x => x.isFile && x.name.toLowerCase() === name.toLowerCase());
    if (!f || f.size > 4 * 1024 * 1024) return { found: false };
    return { found: true, path: rjoin(dir, f.name), date: f.modifiedAt ? new Date(f.modifiedAt).getTime() : null, text: (await S.read(rjoin(dir, f.name), f.size)).toString('utf8') };
  });
}

// escribe un archivo de profiles (ej. ExpansionMod/Loadouts/X.json); antes deja una copia .bak en el servidor
async function putProfileFile(cfg, rel, content) {
  if (!/^[\w./ -]+\.json$/i.test(rel) || rel.split('/').includes('..')) throw new Error('Ruta inválida');
  const os = require('os'), stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  return withClient(cfg, async S => {
    const remote = rjoin(cfg.logsPath, rel), dir = path.posix.dirname(remote), name = path.posix.basename(remote);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dzts-')), tNew = path.join(tmp, 'new.json'), tOld = path.join(tmp, 'old.json');
    try {
      let backup = null;
      const ls = await S.list(dir).catch(() => []), cur = ls.find(x => x.isFile && x.name === name);
      if (cur) { fs.writeFileSync(tOld, await S.read(remote, cur.size)); backup = name + '.' + stamp + '.bak'; await S.write(tOld, rjoin(dir, backup)); }
      fs.writeFileSync(tNew, content, 'utf8');
      await S.write(tNew, remote);
      return { ok: true, remote, backup };
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
}

// lee los .json de una carpeta dentro de la carpeta de logs/profiles (ej. ExpansionMod/Loadouts)
async function getProfileJson(cfg, sub) {
  if (!/^[\w./ -]+$/.test(sub) || sub.split('/').includes('..')) throw new Error('Ruta inválida');
  return withClient(cfg, async S => {
    const dir = rjoin(cfg.logsPath, sub);
    let ls; try { ls = await S.list(dir); } catch (_) { return { found: false, files: {} }; }
    const files = {};
    for (const f of ls.filter(x => x.isFile && /\.json$/i.test(x.name)).slice(0, 300)) {
      if (f.size > 4 * 1024 * 1024) continue;
      files[f.name] = (await S.read(rjoin(dir, f.name), f.size)).toString('utf8');
    }
    return { found: true, dir, files };
  });
}

module.exports = { getMissionFile, installConteo, putProfileFile, getProfileFile, listMods, scanMods, serverRoot, gameplayRefs, getProfileJson, discover, test, pull, push, pullAll, remoteHashes, listLogs, getLog, niceError, CORE, cleanHost, SKIP_DIR, SKIP_FILE };
