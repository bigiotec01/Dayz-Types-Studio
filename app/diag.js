// Diagnóstico: revisa la misión (XML) y lee logs del servidor. Explica en español y propone arreglos.
(function () {
  const key = n => String(n).toLowerCase();
  const VANILLA_DB = ['types.xml', 'events.xml', 'globals.xml', 'economy.xml', 'messages.xml'];
  const reEsc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parse = t => { try { const d = new DOMParser().parseFromString(t, 'text/xml'); return d.getElementsByTagName('parsererror')[0] ? null : d; } catch (_) { return null; } };
  const xmlErr = t => { const d = new DOMParser().parseFromString(t, 'text/xml'); const e = d.getElementsByTagName('parsererror')[0]; return e ? e.textContent.split('\n').filter(Boolean).slice(0, 2).join(' ') : null; };
  function lev(a, b) {
    a = key(a); b = key(b); const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  const closest = (v, list) => { let best = null, bd = 99; for (const x of list) { const dd = lev(v, x); if (dd < bd) { bd = dd; best = x; } } return bd <= Math.max(2, Math.floor(v.length / 3)) ? best : null; };

  // ---------- archivos de la misión ----------
  function missionFiles(mis) {
    const files = {}; // rel -> texto
    for (const [n, t] of Object.entries(mis.dbFiles || {})) files['db/' + n] = t;
    for (const [n, t] of Object.entries(mis.extraFiles || {})) files[n] = t;
    if (mis.economycore) files['cfgeconomycore.xml'] = mis.economycore;
    if (mis.eventspawns != null) files['cfgeventspawns.xml'] = mis.eventspawns;
    if (mis.limits != null) files['cfglimitsdefinition.xml'] = mis.limits;
    if (mis.limitsUser != null) files['cfglimitsdefinitionuser.xml'] = mis.limitsUser;
    if (mis.spawnRoot != null) files['cfgspawnabletypes.xml'] = mis.spawnRoot;
    if (mis.presets != null) files['cfgrandompresets.xml'] = mis.presets;
    return files;
  }
  function loadOrder(eco) {
    const out = { types: ['db/types.xml'], events: ['db/events.xml'], spawnabletypes: ['cfgspawnabletypes.xml'], other: [] };
    for (const ce of String(eco || '').matchAll(/<ce\s+folder\s*=\s*"([^"]+)"\s*>([\s\S]*?)<\/ce>/gi)) {
      const folder = ce[1].replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      // quitar comentarios antes de leer las líneas <file>
      const body = ce[2].replace(/<!--[\s\S]*?-->/g, '');
      for (const f of body.matchAll(/<file\s+([^>]*)\/?>/gi)) {
        const nm = (f[1].match(/name\s*=\s*"([^"]+)"/i) || [])[1], ty = key((f[1].match(/type\s*=\s*"([^"]+)"/i) || [])[1] || '');
        if (!nm) continue;
        const rel = folder + '/' + nm;
        (out[ty] || out.other).push(rel);
      }
    }
    return out;
  }
  function limitsSets(files) {
    const L = { category: new Set(), usage: new Set(), value: new Set(), tag: new Set(), usageUser: new Set(), valueUser: new Set() };
    const d = parse(files['cfglimitsdefinition.xml'] || '');
    if (d) {
      for (const [sec, k] of [['categories', 'category'], ['usageflags', 'usage'], ['valueflags', 'value'], ['tags', 'tag']]) {
        const s = d.getElementsByTagName(sec)[0];
        if (s) for (const e of s.getElementsByTagName(k)) L[k].add(e.getAttribute('name'));
      }
    }
    const u = parse(files['cfglimitsdefinitionuser.xml'] || '');
    if (u) {
      const uf = u.getElementsByTagName('usageflags')[0], vf = u.getElementsByTagName('valueflags')[0];
      if (uf) for (const e of uf.getElementsByTagName('user')) L.usageUser.add(e.getAttribute('name'));
      if (vf) for (const e of vf.getElementsByTagName('user')) L.valueUser.add(e.getAttribute('name'));
    }
    return L;
  }

  // ---------- operaciones de texto para los arreglos ----------
  function removeTypeBlocks(text, name, keepFirst, tag = 'type') {
    const re = new RegExp(`[ \\t]*<${tag}\\s+name\\s*=\\s*"${reEsc(name)}"\\s*(?:/>|>[\\s\\S]*?</${tag}>)[ \\t]*\\r?\\n?`, 'gi');
    const ms = [...text.matchAll(re)];
    const kill = keepFirst ? ms.slice(1) : ms;
    let out = text, del = [];
    for (const m of kill.reverse()) { out = out.slice(0, m.index) + out.slice(m.index + m[0].length); del.unshift(m[0].trimEnd()); }
    return { text: out, del: del.join('\n') };
  }
  function insertBefore(text, closeTag, line) {
    const i = text.search(new RegExp(`^([ \\t]*)</${closeTag}>`, 'mi'));
    if (i < 0) return null;
    const before = text.slice(0, i).replace(/\r?\n$/, '');
    const prev = before.slice(before.lastIndexOf('\n') + 1);
    const close = (text.slice(i).match(/^[ \t]*/) || [''])[0];
    const indent = /<\w/.test(prev) ? (prev.match(/^[ \t]*/) || [''])[0] : close + '\t';
    const add = indent + line + '\n';
    return { text: text.slice(0, i) + add + text.slice(i), add: add.trimEnd() };
  }
  function replaceAttr(text, tag, from, to) {
    const re = new RegExp(`(<${tag}\\s+name\\s*=\\s*")${reEsc(from)}(")`, 'g');
    const n = (text.match(re) || []).length;
    return { text: text.replace(re, `$1${to}$2`), n };
  }
  function removeAttrLines(text, tag, name) {
    const re = new RegExp(`[ \\t]*<${tag}\\s+name\\s*=\\s*"${reEsc(name)}"\\s*/>[ \\t]*\\r?\\n?`, 'g');
    const del = (text.match(re) || []).map(s => s.trimEnd());
    return { text: text.replace(re, ''), del: del.join('\n') };
  }

  // ---------- análisis de la misión ----------
  function analyzeMission(mis, ctx = {}) {
    const files = missionFiles(mis), issues = [];
    const add = o => issues.push(Object.assign({ id: 'i' + issues.length }, o));
    const order = loadOrder(files['cfgeconomycore.xml']);

    // XML roto
    for (const [rel, t] of Object.entries(files)) {
      if (!t || !t.trim()) continue;
      const e = xmlErr(t);
      if (e) add({ sev: 'err', group: 'XML roto', title: `${rel} tiene un error de XML`, detail: `El servidor no puede leer este archivo, así que todo lo que tiene se ignora. Detalle: ${e}` });
    }
    // archivos que no existen
    for (const m of mis.missingRefs || []) add({ sev: 'err', group: 'Archivos que faltan', title: `cfgeconomycore pide ${m.folder}/${m.name} y no existe`, detail: 'Sube ese archivo o quita esa línea de cfgeconomycore.xml.', fix: { label: 'Quitar la línea de cfgeconomycore.xml', def: false, run: T => { const r = new RegExp(`[ \\t]*<file\\s+name\\s*=\\s*"${reEsc(m.name)}"[^>]*/>[ \\t]*\\r?\\n?`, 'i'); const t = T['cfgeconomycore.xml']; const mm = t.match(r); if (!mm) return []; T['cfgeconomycore.xml'] = t.replace(r, ''); return [{ rel: 'cfgeconomycore.xml', del: mm[0].trimEnd() }]; } } });

    // archivos sueltos en db que no se cargan
    const loaded = new Set([...order.types, ...order.events, ...order.spawnabletypes, ...order.other].map(key));
    for (const rel of Object.keys(files)) {
      if (!rel.startsWith('db/') || VANILLA_DB.includes(key(rel.slice(3))) || loaded.has(key(rel))) continue;
      if (!/<(types|events|spawnabletypes)\b/i.test(files[rel])) continue;
      add({ sev: 'info', group: 'Restos', title: `${rel} no se carga`, detail: 'Está en la carpeta db pero no aparece en cfgeconomycore.xml, así que el servidor lo ignora. Si es un resto viejo, se puede quitar (se renombra a .bak).', fix: { label: 'Quitar (renombrar a .bak)', def: false, run: T => { delete T[rel]; return [{ rel, remove: true }]; } } });
    }

    // types: duplicados y límites
    const L = limitsSets(files);
    const hasLimits = L.category.size > 0;
    if (!hasLimits) add({ sev: 'warn', group: 'Archivos que faltan', title: 'No pude leer cfglimitsdefinition.xml', detail: 'Sin ese archivo no puedo revisar si las categorías, zonas y tiers existen. Esa parte de la revisión se saltó.' });
    if (!files['cfgeventspawns.xml']) add({ sev: 'warn', group: 'Archivos que faltan', title: 'No pude leer cfgeventspawns.xml', detail: 'Sin ese archivo no puedo revisar las posiciones de los eventos. Esa parte de la revisión se saltó.' });
    const seen = {}; // name -> [rel]
    const missing = { category: {}, usage: {}, value: {}, tag: {} }; // val -> Set(rel)
    for (const rel of order.types) {
      const d = parse(files[rel] || ''); if (!d) continue;
      const counts = {};
      for (const ty of d.getElementsByTagName('type')) {
        const n = ty.getAttribute('name'); if (!n) continue;
        counts[key(n)] = (counts[key(n)] || { n, c: 0 }); counts[key(n)].c++;
        if (hasLimits) {
          for (const k of ['category', 'usage', 'value', 'tag']) for (const e of ty.getElementsByTagName(k)) {
            const v = e.getAttribute('name'), u = e.getAttribute('user');
            if (v && !L[k].has(v)) ((missing[k][v] = missing[k][v] || new Set())).add(rel);
            if (u && k === 'usage' && !L.usageUser.has(u)) ((missing.usage['user:' + u] = missing.usage['user:' + u] || new Set())).add(rel);
            if (u && k === 'value' && !L.valueUser.has(u)) ((missing.value['user:' + u] = missing.value['user:' + u] || new Set())).add(rel);
          }
        }
      }
      for (const { n, c } of Object.values(counts)) {
        (seen[key(n)] = seen[key(n)] || { n, rels: [] }).rels.push(rel);
        if (c > 1) add({ sev: 'warn', group: 'Types repetidos', title: `${n} está ${c} veces en ${rel}`, detail: 'Dentro del mismo archivo solo cuenta una. Se deja la primera y se quitan las copias.', fix: { label: 'Quitar las copias', def: true, run: T => { const r = removeTypeBlocks(T[rel], n, true); T[rel] = r.text; return [{ rel, del: r.del }]; } } });
      }
    }
    for (const { n, rels } of Object.values(seen)) {
      if (rels.length < 2) continue;
      const mods = rels.filter(r => key(r) !== 'db/types.xml');
      add({
        sev: 'warn', group: 'Types repetidos', title: `${n} está en ${rels.length} archivos`, detail: `Archivos: ${rels.join(', ')}. El servidor usa el último que carga (${rels[rels.length - 1]}). Si no fue a propósito, quita las copias que sobran.`,
        fix: mods.length ? { label: 'Quitar de', options: rels.map(r => ({ v: r, t: r })), def: false, run: (T, opt) => { const r = removeTypeBlocks(T[opt], n, false); T[opt] = r.text; return [{ rel: opt, del: r.del }]; } } : null
      });
    }
    const SEC = { category: 'categories', usage: 'usageflags', value: 'valueflags', tag: 'tags' };
    const NAME = { category: 'categoría', usage: 'usage (zona)', value: 'value (tier)', tag: 'tag' };
    for (const k of Object.keys(missing)) for (const [v, rs] of Object.entries(missing[k])) {
      const rels = [...rs];
      if (v.startsWith('user:')) {
        add({ sev: 'warn', group: 'Categorías / zonas', title: `Grupo "${v.slice(5)}" no existe en cfglimitsdefinitionuser.xml`, detail: `Se usa en ${rels.join(', ')}. Esos items no van a salir en esas zonas.` });
        continue;
      }
      const near = closest(v, [...L[k]]);
      const opts = [{ v: 'add', t: `Agregar "${v}" a cfglimitsdefinition.xml` }];
      if (near) opts.push({ v: 'rep:' + near, t: `Cambiar por "${near}" en el archivo` });
      if (k !== 'category') opts.push({ v: 'del', t: 'Quitar esa línea de los items' });
      add({
        sev: 'err', group: 'Categorías / zonas', title: `La ${NAME[k]} "${v}" no existe`, detail: `Se usa en ${rels.join(', ')}, pero no está definida en cfglimitsdefinition.xml. El servidor la ignora y esos items pueden no salir.${near ? ` ¿Quisiste decir "${near}"?` : ''}`,
        fix: {
          label: 'Arreglo', options: opts, def: true, pick: near && lev(v, near) <= 1 ? 'rep:' + near : 'add',
          run: (T, opt) => {
            if (opt === 'add') { const r = insertBefore(T['cfglimitsdefinition.xml'], SEC[k], `<${k} name="${v}"/>`); if (!r) return []; T['cfglimitsdefinition.xml'] = r.text; return [{ rel: 'cfglimitsdefinition.xml', add: r.add }]; }
            const ch = [];
            for (const rel of rels) {
              if (opt === 'del') { const r = removeAttrLines(T[rel], k, v); T[rel] = r.text; ch.push({ rel, del: r.del }); }
              else { const to = opt.slice(4); const r = replaceAttr(T[rel], k, v, to); T[rel] = r.text; ch.push({ rel, del: `<${k} name="${v}"/>  ×${r.n}`, add: `<${k} name="${to}"/>  ×${r.n}` }); }
            }
            return ch;
          }
        }
      });
    }

    // eventos y posiciones
    const evDefs = {}; // name -> {rel, nominal, position, children:[]}
    for (const rel of order.events) {
      const d = parse(files[rel] || ''); if (!d) continue;
      for (const ev of d.getElementsByTagName('event')) {
        const n = ev.getAttribute('name'); if (!n) continue;
        const g = t => { const e = ev.getElementsByTagName(t)[0]; return e ? e.textContent.trim() : ''; };
        evDefs[key(n)] = { n, rel, nominal: +g('nominal') || 0, position: g('position'), active: g('active'), children: [...ev.getElementsByTagName('child')].map(c => c.getAttribute('type')).filter(Boolean) };
      }
    }
    const spawns = {}; // name -> count
    const sd = parse(files['cfgeventspawns.xml'] || '');
    if (sd) for (const ev of sd.getElementsByTagName('event')) spawns[key(ev.getAttribute('name'))] = { n: ev.getAttribute('name'), c: ev.getElementsByTagName('pos').length };
    const typeKnown = n => !!seen[key(n)];
    for (const e of Object.values(evDefs)) {
      if (e.active === '0' || /^(Animal|Ambient|Infected|Inf[A-Z])/.test(e.n)) continue; // animales usan territorios, no cfgeventspawns
      const sp = spawns[key(e.n)];
      if (e.position === 'fixed' && e.nominal > 0 && !sp) add({ sev: 'err', group: 'Eventos', title: `${e.n} no tiene posiciones`, detail: `Está activo en ${e.rel} pero no tiene ninguna posición en cfgeventspawns.xml, así que nunca va a salir. Ponle posiciones en la pestaña Eventos.` });
      else if (e.position === 'fixed' && sp && e.nominal > sp.c) add({ sev: 'warn', group: 'Eventos', title: `${e.n}: pide ${e.nominal} pero solo hay ${sp.c} posiciones`, detail: 'Solo van a salir tantos como posiciones haya. Agrega más posiciones o baja el nominal.' });
      const unk = e.children.filter(c => !typeKnown(c));
      if (unk.length && !key(e.rel).startsWith('db/events')) add({ sev: 'warn', group: 'Eventos', title: `${e.n}: ${unk.length} modelo(s) sin type`, detail: `${unk.join(', ')} no están en ningún archivo de types. Si el vehículo no tiene type, el servidor lo puede ignorar.` });
    }
    for (const s of Object.values(spawns)) {
      if (evDefs[key(s.n)]) continue;
      add({ sev: 'info', group: 'Restos', title: `Posiciones de ${s.n} sin evento`, detail: `cfgeventspawns.xml tiene ${s.c} posición(es) para ${s.n}, pero ese evento no existe. El servidor las salta (sale como "Skipping entry for non-existing event"). No hace daño.`, fix: { label: 'Quitar esas posiciones', def: false, run: T => { const r = removeTypeBlocks(T['cfgeventspawns.xml'], s.n, false, 'event'); T['cfgeventspawns.xml'] = r.text; return [{ rel: 'cfgeventspawns.xml', del: r.del.split('\n').slice(0, 3).join('\n') + (r.del.split('\n').length > 3 ? `\n… (${s.c} posiciones)` : '') }]; } } });
    }

    // spawnable: items que no tienen type
    for (const rel of order.spawnabletypes) {
      if (key(rel) === 'cfgspawnabletypes.xml') continue;
      const d = parse(files[rel] || ''); if (!d) continue;
      for (const ty of d.getElementsByTagName('type')) {
        const n = ty.getAttribute('name');
        if (n && !typeKnown(n) && !(ctx.known && ctx.known(n))) add({ sev: 'info', group: 'Spawnable', title: `${n} está en ${rel} pero no tiene type`, detail: 'Si es un vehículo de evento está bien. Si es un item de loot, sin type no va a salir.' });
      }
    }
    // resumen de lo que se revisó (para que se vea que de verdad leyó todo)
    const nTypes = Object.keys(seen).length, nEv = Object.keys(evDefs).length;
    const nPos = Object.values(spawns).reduce((a, x) => a + x.c, 0);
    const stats = [`${Object.keys(files).length} archivos`, `${order.types.length} archivos de types (${nTypes} items)`, `${nEv} eventos`, `${nPos} posiciones`];
    if (!nTypes) add({ sev: 'err', group: 'Archivos que faltan', title: 'No encontré ningún type', detail: 'No pude leer ningún archivo de types (ni db/types.xml). La revisión no sirve así: revisa que la carpeta de la misión sea la correcta.' });
    return { issues, files, order, stats };
  }

  // ---------- lectura de logs ----------
  const LOG_RULES = [
    { re: /Type '([^']+)' will be ignored\. \(Type does not exist/i, sev: 'warn', group: 'Types que no existen', title: m => `${m[1]}: el item no existe en el servidor`, detail: () => 'Está en tus types pero el juego no tiene esa clase: falta el mod, el mod no cargó o el nombre está mal escrito.', name: 1, fixType: true },
    { re: /Type '([^']+)' will be ignored\. \(Not spawnable/i, sev: 'info', group: 'Types que no existen', title: m => `${m[1]}: no se puede spawnear (scope)`, detail: () => 'La clase existe pero el mod la marcó como no pública (scope). Esa entrada de types no sirve.', name: 1, fixType: true },
    { re: /Skipping entry for non-existing event '([^']+)'/i, sev: 'info', group: 'Eventos', title: m => `${m[1]}: tiene posiciones pero no existe el evento`, detail: () => 'cfgeventspawns.xml tiene posiciones para un evento que no está en ningún events. No hace daño. Si quieres limpiarlo, usa Revisar misión.', name: 1 },
    { re: /could not load preset item '([^']+)' because it is ignored/i, sev: 'warn', group: 'Spawnable', title: m => `${m[1]}: no sale como accesorio`, detail: (m, l) => `Un spawnable intenta poner ${m[1]}, pero ese type se ignoró (mira "Types que no existen"). Línea: ${l.trim()}`, name: 1 },
    { re: /Preset \(cargo\) with name '([^']+)' was not found|Preset "([^"]+)" is EMPTY/i, sev: 'info', group: 'Spawnable', title: m => `Preset ${m[1] || m[2]} vacío o no encontrado`, detail: () => 'Un cfgspawnabletypes usa un preset que no existe o no tiene nada en cfgrandompresets.xml. Normalmente es de eventos vanilla (Navidad) y no afecta.' },
    { re: /Type '([^']+)' must be inherited from class '([^']+)'/i, sev: 'info', group: 'Errores de mods', title: m => `${m[2]}: clase mal configurada en un mod`, detail: m => `El juego avisa que ${m[2]} está mal armada en el config de un mod (espera heredar de ${m[1]}). Es un problema del mod, no de tus XML; normalmente no afecta.` },
    { re: /\[Inputs\].*Cannot read inputs[^"]*"([^"]+)"/i, sev: 'info', group: 'Errores de mods', title: m => `No se pudo leer ${m[1].split(/[\\/]/).pop()} (controles)`, detail: m => `Es un archivo de teclas/controles (${m[1]}) que el servidor no usa. No afecta a tu servidor.` },
    { re: /Failed to read \[Storage\]|valid:NO/i, sev: 'warn', group: 'Base de datos', title: () => 'Un archivo de storage estaba dañado', detail: (m, l) => `El servidor no pudo leer un archivo de storage (persistencia) y lo restauró del respaldo. Si se repite, avisa a tu hosting. ${l.trim().slice(0, 160)}` },
    { re: /Item "([^"]+)" with parent "([^"]+)" dropped at \[([\d.]+),\s*([\d.]+)\] because of invalid location/i, sev: 'warn', group: 'Persistencia', title: m => `${m[2]}: se le cayeron piezas al cargar`, detail: m => `Al arrancar, el servidor no pudo volver a ponerle ${m[1]} a ${m[2]} (queda tirada en ${m[3]} / ${m[4]}). "Invalid location" se refiere al espacio (slot) de la pieza en el vehículo, no al terreno: el slot ya estaba ocupado o no acepta esa pieza. Pasa cuando un mod o script le pone piezas nuevas al vehículo al cargar, o cuando el mod cambió sus slots. Revisa si se acumulan piezas tiradas.`, name: 2 },
    { re: /No Shutdown message present/i, sev: 'info', group: 'Base de datos', title: () => 'El servidor no se apagó bien la última vez', detail: () => 'Se cerró sin guardar (crash o reinicio forzado). Puede perderse lo último que construyeron o guardaron los jugadores.' },
    { re: /SCRIPT\s+\(E\):\s*(?!Virtual Machine Exception)(.*)/i, sev: 'err', group: 'Errores de script', title: m => `Error de script: ${m[1].slice(0, 90)}`, detail: (m, l) => `Error en el código de un mod. ${l.trim().slice(0, 220)}` },
    { re: /NULL pointer to instance/i, sev: 'warn', group: 'Errores de script', title: () => 'NULL pointer en un script', detail: (m, l) => `Un mod intentó usar algo que no existe. ${l.trim().slice(0, 220)}` },
    { re: /\[CE\].*(?:error|failed(?!:\s*0\b)|invalid|unknown)/i, sev: 'warn', group: 'Economía (CE)', title: (m, l) => l.replace(/^[\s\d:.!]+/, '').slice(0, 100), detail: (m, l) => l.trim() },
    { re: /([\w.-]+\.xml).*(?:parse|syntax|unexpected|malformed)|(?:parse|syntax) error.*?([\w.-]+\.xml)/i, sev: 'err', group: 'XML roto', title: m => `Error leyendo ${m[1] || m[2]}`, detail: (m, l) => l.trim() },
  ];
  const STATS = [
    [/Loaded (\d+) dynamic events (\d+) total types/i, m => `${m[1]} eventos y ${m[2]} types cargados`],
    [/\[DE\]\[SPAWNS\] :: Total positions: (\d+)/i, m => `${m[1]} posiciones de eventos`],
    [/Initially \(re\)spawned:(\d+), Nominal:(\d+), Total in Map: (\d+)/i, m => `Loot inicial: ${m[1]} items (nominal ${m[2]}, en mapa ${m[3]})`],
    [/Init sequence finished/i, () => 'La economía arrancó bien (Init sequence finished)'],
  ];
  function analyzeLog(text, ctx = {}) {
    const lines = String(text).split(/\r?\n/);
    const byKey = {}, stats = [], mentions = [];
    const watch = (ctx.watch || []).filter(w => w && w.length > 3).map(w => ({ w, re: new RegExp(`\\b${reEsc(w)}\\b`, 'i') }));
    const vmSeen = new Set();
    for (let li = 0; li < lines.length; li++) {
      const l = lines[li];
      if (!l.trim()) continue;
      // Errores de script (Virtual Machine Exception): bloque de varias líneas con el mod que falló
      if (/Virtual Machine Exception/i.test(l)) {
        const blk = lines.slice(li, li + 30);
        const get = re => { for (const x of blk) { const m = x.match(re); if (m) return m[1].trim(); } return ''; };
        const reason = get(/^\s*Reason:\s*(.*)/i), cls = get(/^\s*Class:\s*'?([^']*)'?/i), fn = get(/^\s*Function:\s*'?([^']*)'?/i);
        let stack = ''; const si = blk.findIndex(x => /Stack trace:/i.test(x)); if (si >= 0) stack = (blk[si + 1] || '').trim();
        const mod = (stack.split(/[\\/]/)[0] || '').trim() || 'un mod';
        const back = lines.slice(Math.max(0, li - 4), li + 1).join(' ');
        const times = back.match(/\d\d:\d\d:\d\d/g) || [];
        const time = times[times.length - 1] || '';
        const dk = time + '|' + reason;
        if (!vmSeen.has(dk)) {
          vmSeen.add(dk);
          const short = reason.replace(/\.?\s*Variable.*$/i, '').slice(0, 80) || 'error';
          const vanilla = /^scripts$/i.test(mod); // "scripts/..." es el código base de DayZ, no un mod
          const who = vanilla ? 'DayZ (juego base)' : mod;
          const title = `Error de script en ${who}: ${short}`;
          const k = 'Errores de script|' + title + '|' + cls + fn;
          const why = vanilla
            ? `Es un error del código del propio DayZ${cls ? ` (pasó con ${cls})` : ''}, no de un mod ni de tus XML. Casi siempre es inofensivo y lo arregla Bohemia en una actualización.`
            : `Es un error del código del mod ${mod}, no de tus XML. Si se repite, actualiza el mod o avísale a su autor.`;
          if (!byKey[k]) byKey[k] = { sev: vanilla ? 'warn' : 'err', group: 'Errores de script', title, detail: `${reason}${cls ? ` — en ${cls}.${fn}` : ''}. ${why} Línea: ${stack.slice(0, 160)}`, count: 0, sample: l.trim() };
          byKey[k].count++;
        }
        li += 2; continue;
      }
      if (/^\s*(Reason|Class|Function|Stack trace)\s*:/i.test(l)) continue;
      for (const [re, f] of STATS) { const m = l.match(re); if (m) stats.push(f(m)); }
      for (const r of LOG_RULES) {
        const m = l.match(r.re); if (!m) continue;
        const title = r.title(m, l);
        const k = r.group + '|' + title.replace(/\d+/g, '#');
        if (!byKey[k]) byKey[k] = { sev: r.sev, group: r.group, title, detail: r.detail(m, l), count: 0, name: r.name ? m[r.name] : null, fixType: r.fixType, sample: l.trim() };
        byKey[k].count++;
        break;
      }
      if (watch.length && mentions.length < 60) for (const { w, re } of watch) if (re.test(l)) { mentions.push({ w, l: l.trim().slice(0, 240) }); break; }
    }
    let issues = Object.values(byKey);
    // juntar los avisos de "clase mal configurada" en uno solo (son muchos y casi nunca afectan)
    const cfgW = issues.filter(i => / clase mal configurada en un mod$/.test(i.title));
    if (cfgW.length > 1) {
      issues = issues.filter(i => !cfgW.includes(i));
      const tot = cfgW.reduce((a, i) => a + i.count, 0);
      issues.push({ sev: 'info', group: 'Errores de mods', title: `${cfgW.length} clases mal configuradas en mods`, count: tot, detail: `El juego avisa que estas clases de mods no heredan de lo que espera: ${cfgW.sort((a, b) => b.count - a.count).map(i => i.title.split(':')[0]).join(', ')}. Es normal con muchos mods y casi nunca afecta. No es de tus XML.` });
    }
    for (const i of issues) if (ctx.mine && i.name && ctx.mine(i.name)) { i.mine = true; if (i.sev === 'info') i.sev = 'warn'; }
    const order = { err: 0, warn: 1, info: 2 };
    issues.sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || order[a.sev] - order[b.sev] || a.group.localeCompare(b.group));
    return { issues, stats: [...new Set(stats)], mentions, lines: lines.length };
  }

  // para "Types que no existen": arreglo que los quita de los archivos de types que se cargan
  function typeRemovalFix(name, files, order) {
    const rels = order.types.filter(r => files[r] && new RegExp(`<type\\s+name\\s*=\\s*"${reEsc(name)}"`, 'i').test(files[r]));
    if (!rels.length) return null;
    return { label: `Quitar de ${rels.join(', ')}`, def: false, run: T => rels.map(rel => { const r = removeTypeBlocks(T[rel], name, false); T[rel] = r.text; return { rel, del: r.del }; }) };
  }

  window.DIAG = { analyzeMission, analyzeLog, missionFiles, loadOrder, typeRemovalFix, xmlErr };
})();
