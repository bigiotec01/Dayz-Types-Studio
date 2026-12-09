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
  return { ok: true, dir, economycore, eventspawns: read('cfgeventspawns.xml'), limits: read('cfglimitsdefinition.xml'), limitsUser: read('cfglimitsdefinitionuser.xml'), spawnRoot: read('cfgspawnabletypes.xml'), presets: read('cfgrandompresets.xml'), proto: read('mapgroupproto.xml'), dbList, dbFiles, extraFiles, missingRefs };
}
module.exports = { readMission };
