const fs = require('fs');
const path = require('path');
function readMission(dir) {
  const read = f => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch (_) { return null; } };
  let dbList = [];
  try { dbList = fs.readdirSync(path.join(dir, 'db')); } catch (_) { }
  const dbFiles = {};
  for (const f of dbList) {
    if (!/\.xml$/i.test(f)) continue;
    try { const st = fs.statSync(path.join(dir, 'db', f)); if (st.size < 12 * 1024 * 1024) dbFiles[f] = fs.readFileSync(path.join(dir, 'db', f), 'utf8'); } catch (_) { }
  }
  const economycore = read('cfgeconomycore.xml') || '';
  const missingRefs = [], extraFiles = {};
  for (const ce of economycore.matchAll(/<ce\s+folder\s*=\s*"([^"]+)"\s*>([\s\S]*?)<\/ce>/gi)) {
    for (const f of ce[2].matchAll(/<file[^>]*name\s*=\s*"([^"]+)"/gi)) {
      const rel = ce[1].replace(/\\/g, '/').replace(/^\/+|\/+$/g, '') + '/' + f[1];
      const p = path.join(dir, rel);
      if (!path.resolve(p).startsWith(path.resolve(dir) + path.sep)) continue; // nunca leer fuera de la misión
      if (!fs.existsSync(p)) missingRefs.push({ folder: ce[1], name: f[1] });
      else if (!/^db\//i.test(rel)) { try { extraFiles[rel] = fs.readFileSync(p, 'utf8'); } catch (_) { } }
    }
  }
  // .json de la misión (cfggameplay y los que usa): se revisan para encontrar errores de formato
  const jsonFiles = {};
  for (const f of ['cfggameplay.json', 'cfgeffectarea.json', 'cfgundergroundtriggers.json']) { const t = read(f); if (t != null) jsonFiles[f] = t; }
  if (jsonFiles['cfggameplay.json']) for (const rel of require('./ftp').gameplayRefs(jsonFiles['cfggameplay.json'])) {
    const p = path.resolve(dir, ...rel.split('/'));
    if (!p.startsWith(path.resolve(dir) + path.sep)) continue;
    try { if (fs.statSync(p).size < 4 * 1024 * 1024) jsonFiles[rel] = fs.readFileSync(p, 'utf8'); } catch (_) { }
  }
  return { ok: true, dir, jsonFiles, initC: read('init.c'), economycore, eventspawns: read('cfgeventspawns.xml'), limits: read('cfglimitsdefinition.xml'), limitsUser: read('cfglimitsdefinitionuser.xml'), spawnRoot: read('cfgspawnabletypes.xml'), presets: read('cfgrandompresets.xml'), proto: read('mapgroupproto.xml'), dbList, dbFiles, extraFiles, missingRefs };
}
module.exports = { readMission };
