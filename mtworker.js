// Hilo aparte para las herramientas de mods (los PBO grandes no congelan la ventana)
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const M = require('./modtools.js');

function backup(files, dir) {
  const moved = [];
  for (const f of files) { if (!fs.existsSync(f)) continue; fs.mkdirSync(dir, { recursive: true }); const to = path.join(dir, path.basename(f)); fs.copyFileSync(f, to); moved.push(to); }
  return moved;
}
const oldSigs = pbo => { try { const d = path.dirname(pbo), b = path.basename(pbo).toLowerCase(); return fs.readdirSync(d).filter(n => n.toLowerCase().startsWith(b + '.') && n.toLowerCase().endsWith('.bisign')).map(n => path.join(d, n)); } catch (_) { return []; } };
function findKeys(pbo) { // busca .bikey en ../Keys o ../keys del mod
  const out = [];
  for (const k of ['Keys', 'keys', 'Key', 'key']) { const d = path.join(path.dirname(pbo), '..', k); try { for (const n of fs.readdirSync(d)) if (/\.bikey$/i.test(n)) out.push(path.join(d, n)); } catch (_) { } }
  return out;
}
function signAndCheck(pbo, keyPath, res) {
  if (!keyPath) return;
  try {
    const s = M.signPbo(pbo, fs.readFileSync(keyPath));
    // quito las firmas viejas de otras claves para ese PBO (ya no sirven): quedan en el respaldo
    for (const f of oldSigs(pbo)) if (f !== s.bisign) fs.unlinkSync(f);
    res.signed = s;
  } catch (e) { res.signError = e.message; res.signCode = e.code || ''; for (const f of oldSigs(pbo)) { try { fs.unlinkSync(f); } catch (_) { } } }
}

const run = {
  summary: ({ pbo }) => Object.assign(M.pboSummary(pbo), { sigs: oldSigs(pbo).map(f => path.basename(f)), keys: findKeys(pbo).map(f => path.basename(f)) }),
  prefix: ({ dir }) => ({ prefix: M.guessPrefix(dir) }),
  pack: ({ dir, out, prefix, keyPath, bakDir }) => {
    const res = { backup: backup([out, ...oldSigs(out)], bakDir) };
    Object.assign(res, M.packFolder(dir, out, prefix));
    signAndCheck(out, keyPath, res); return res;
  },
  add: ({ pbo, dir, asName, keyPath, bakDir }) => {
    const res = { backup: backup([pbo, ...oldSigs(pbo)], bakDir) };
    const tmp = pbo + '.nuevo-dzts';
    Object.assign(res, M.addFolder(pbo, dir, asName, tmp));
    fs.renameSync(tmp, pbo); res.out = pbo;
    signAndCheck(pbo, keyPath, res); return res;
  },
  sign: ({ pbo, keyPath, bakDir }) => { const res = { backup: backup(oldSigs(pbo), bakDir) }; signAndCheck(pbo, keyPath, res); if (res.signError) throw Object.assign(new Error(res.signError), { code: res.signCode }); return res; },
  verify: ({ pbo }) => {
    const sigs = oldSigs(pbo), keys = findKeys(pbo), out = [];
    for (const s of sigs) {
      const name = path.basename(s).slice(path.basename(pbo).length + 1).replace(/\.bisign$/i, '');
      const k = keys.find(x => path.basename(x).replace(/\.bikey$/i, '').toLowerCase() === name.toLowerCase());
      if (!k) { out.push({ sig: path.basename(s), ok: null, why: `No encontré ${name}.bikey en la carpeta Keys del mod.` }); continue; }
      out.push(Object.assign({ sig: path.basename(s) }, M.verifyPbo(pbo, fs.readFileSync(k), fs.readFileSync(s))));
    }
    return { sigs: out, keys: keys.map(f => path.basename(f)) };
  },
  keys: ({ name, dir }) => M.makeKeys(name, dir)
};
try { parentPort.postMessage({ ok: true, r: run[workerData.cmd](workerData.args) }); }
catch (e) { parentPort.postMessage({ ok: false, error: e.message, code: e.code || '' }); }
