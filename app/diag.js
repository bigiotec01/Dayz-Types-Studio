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
    // items de mods que no van a salir (zona/tier/categoría imposibles)
    const proto = protoSummary(mis.proto);
    for (const s of missionSpawnIssues(files, order, { proto, map: mis.dir })) {
      const worst = s.risks.some(r => r.sev === 'err') ? 'err' : 'warn';
      add({ sev: worst, group: 'Items que no van a salir', name: s.name, title: `${s.name}: ${worst === 'err' ? 'no va a salir nunca' : 'puede que casi no salga'}`, detail: `En ${s.rel}. ${s.risks.map(r => r.msg).join(' ')}`, fix: typeSpawnFix(s.name, files, order, { proto, map: mis.dir }) });
    }
    // .json con errores de formato: DayZ los ignora completos
    for (const [name, text] of Object.entries(mis.jsonFiles || {})) {
      const e = jsonCheck(name, text);
      if (e) add({ sev: 'err', group: 'Archivos JSON con errores', title: `${name}: tiene un error de formato${e.line ? ` en la línea ${e.line}` : ''}`, detail: `El servidor ignora ${name} COMPLETO cuando tiene un error de formato, y usa los valores de fábrica. ${e.hint}${e.near ? '\n' + e.near : ''}` });
    }
    if (mis.jsonFiles && mis.jsonFiles['cfggameplay.json'] && !jsonCheck('cfggameplay.json', mis.jsonFiles['cfggameplay.json']) && !/"version"\s*:/.test(mis.jsonFiles['cfggameplay.json'])) add({ sev: 'warn', group: 'Archivos JSON con errores', title: 'cfggameplay.json: no tiene "version"', detail: 'Sin "version" el juego puede no cargarlo bien. Debe tener "version": 123 (o la que traiga el de vanilla).' });
    // eventos que piden más loot del que cabe en el objeto
    for (const x of eventLootIssues(files, order, protoCaps(mis.proto))) {
      add({ sev: 'warn', group: 'Cajas que piden más loot del que cabe', name: x.child, title: `${x.ev} → ${x.child}: pide ${x.want} y caben ${x.cap}`, detail: `En ${x.rel}, el evento ${x.ev} le pide hasta ${x.want} cosas a ${x.child}, pero ese objeto solo tiene espacio para ${x.cap} (según mapgroupproto.xml). No rompe nada: sale con ${x.cap} y el log se llena de "Sum of container LootMax is lower". Viene así hasta en vanilla.`, fix: eventLootFix(x.ev, x.child, x.cap, files, order) });
    }
    // resumen de lo que se revisó (para que se vea que de verdad leyó todo)
    const nTypes = Object.keys(seen).length, nEv = Object.keys(evDefs).length;
    const nPos = Object.values(spawns).reduce((a, x) => a + x.c, 0);
    const stats = [`${Object.keys(files).length} archivos`, `${order.types.length} archivos de types (${nTypes} items)`, `${nEv} eventos`, `${nPos} posiciones`, proto ? `${proto.groups} edificios (mapgroupproto)` : 'sin mapgroupproto.xml', `${Object.keys(mis.jsonFiles || {}).length} archivos .json`];
    if (!nTypes) add({ sev: 'err', group: 'Archivos que faltan', title: 'No encontré ningún type', detail: 'No pude leer ningún archivo de types (ni db/types.xml). La revisión no sirve así: revisa que la carpeta de la misión sea la correcta.' });
    return { issues, files, order, stats, proto };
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
    { re: /\(([^)]+)\)\s*::\s*Type:\s*(\S+)\s*::\s*!!!\s*Sum of container LootMax is lower than event child LootMax\s*\((\d+)\s*<\s*(\d+)\)/i, sev: 'warn', exact: true, group: 'Cajas que piden más loot del que cabe', title: m => `${m[1]} → ${m[2]}: pide más loot del que cabe`, detail: m => `El evento ${m[1]} le pide hasta ${m[4]} cosas a ${m[2]}, pero ese objeto solo tiene espacio para ${m[3]} (lo dice mapgroupproto.xml). No rompe nada: sale con ${m[3]} y el log se llena de avisos. Se arregla bajando el lootmax de ese modelo en el evento a ${m[3]}.`, name: 2, data: m => ({ ev: m[1], child: m[2], cap: +m[3] }), fixLoot: true },
    { re: /\(([^)]+)\)\s*::\s*Type:\s*(\S+)\s*::\s*!!!\s*Wanting to spawn more loot than possible\s*\((\d+)\s*>\s*(\d+)\)/i, sev: 'warn', exact: true, group: 'Cajas que piden más loot del que cabe', title: m => `${m[1]} → ${m[2]}: pide más loot del que cabe`, detail: m => `El evento ${m[1]} quiso poner ${m[3]} cosas en ${m[2]}, pero solo caben ${m[4]}. No rompe nada, pero llena el log. Se arregla bajando el lootmax de ese modelo en el evento a ${m[4]}.`, name: 2, data: m => ({ ev: m[1], child: m[2], cap: +m[4] }), fixLoot: true },
    { re: /causing search overtime:\s*"([^"]+)"/i, sev: 'warn', exact: true, group: 'Items que no salen', title: m => `${m[1]}: el servidor no encuentra dónde ponerlo`, detail: m => `El servidor intenta poner ${m[1]} en el mapa y no encuentra ningún lugar que sirva (por su zona, tier o categoría), así que no sale, y gasta tiempo buscando una y otra vez. Lo más común: zona contaminada con tier (en vanilla esa zona nunca lleva tier), o una zona/tier que no existe junta en el mapa.`, name: 1, fixSpawn: true },
    { re: /Broken Weapon Config found!\s*(\S+)\s+has ammo in the chamberableFrom/i, sev: 'err', exact: true, group: 'Armas peligrosas', title: m => `${m[1]}: puede tumbar el servidor`, detail: m => `LBmaster avisa que el config del arma ${m[1]} está roto (pide una bala que no existe). Si sale con cargador puesto, el servidor se cae. Hasta que el autor del mod lo arregle, lo seguro es que no salga como loot (nominal 0) y quitarle el cargador en cfgspawnabletypes.`, name: 1, fixZero: true },
    { re: /VehicleRespawner\].*?Respawning:\s*"([^"]+)"\s*-\s*Failed to spawn the requested amount\s*\((\d+)\s*<\s*(\d+)\)/i, sev: 'warn', exact: true, group: 'Vehículos que no salen', title: m => `${m[1]}: no logra sacar sus vehículos`, detail: m => `El servidor intentó sacar ${m[3]} vehículo(s) del evento ${m[1]} y solo logró ${m[2]}.`, name: 1, data: m => ({ ev: m[1], got: +m[2], want: +m[3] }), fixVeh: true },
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
    const vmSeen = new Set(), dist = {};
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
      // GameLabs XMLEditor: cuenta en cuántos lugares puede salir cada item
      { const dm = l.match(/\[XMLEditor\]\[Dist\]\s*type=(\S+)\s+(.*?)'?\s*$/i);
        if (dm) { const o = {}; for (const kv of dm[2].matchAll(/(\w+)=(\d+)/g)) o[kv[1]] = +kv[2]; dist[key(dm[1])] = { name: dm[1], o }; continue; } }
      for (const [re, f] of STATS) { const m = l.match(re); if (m) stats.push(f(m)); }
      for (const r of LOG_RULES) {
        const m = l.match(r.re); if (!m) continue;
        const title = r.title(m, l);
        const k = r.group + '|' + (r.exact ? title : title.replace(/\d+/g, '#'));
        if (!byKey[k]) byKey[k] = { sev: r.sev, group: r.group, title, detail: r.detail(m, l), count: 0, name: r.name ? m[r.name] : null, fixType: r.fixType, fixSpawn: r.fixSpawn, fixZero: r.fixZero, fixLoot: r.fixLoot, fixVeh: r.fixVeh, data: r.data ? r.data(m) : null, sample: l.trim() };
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
    // juntar lo que cuenta XMLEditor con los "search overtime"
    const SPOT = ['b', 'bp', 'bc', 'eo', 'ec', 'iz', 'cl', 'cc', 'dp', 'cp'];
    for (const { name, o } of Object.values(dist)) {
      if (o.ign || o.nom0) continue;
      const places = SPOT.reduce((a, k2) => a + (o[k2] || 0), 0);
      const ot = issues.find(i => i.fixSpawn && i.name && key(i.name) === key(name));
      if (places === 0) {
        const msg = `XMLEditor (GameLabs) contó 0 lugares donde puede salir: ningún edificio ni punto del mapa acepta esa combinación de zona, tier y categoría.`;
        if (ot) { ot.sev = 'err'; ot.title = `${name}: 0 lugares donde salir (no sale nunca)`; ot.detail = msg + ' ' + ot.detail; }
        else issues.push({ sev: 'err', group: 'Items que no salen', title: `${name}: 0 lugares donde salir (no sale nunca)`, detail: msg + ' Revisa su zona (usage) y tier (value).', count: 1, name, fixSpawn: true });
      } else if (ot) ot.detail += ` XMLEditor contó ${o.b || 0} edificio(s) y ${o.bp || 0} punto(s) posibles: hay lugares, pero el servidor no logra ocuparlos (puede ser el tamaño del item o que estén llenos).`;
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

  // ---------- ¿Va a salir este item? ----------
  // mapgroupproto.xml dice qué zonas (usage) tienen edificios y qué categorías/tags acepta cada uno.
  // Resumen pequeño: { usages: { military: { cats: ['weapons',…] | ['*'], tags: [...] } }, groups: n }
  function protoSummary(text) {
    if (!text || !/<group\b/i.test(text)) return null;
    const U = {};
    let groups = 0;
    for (const g of String(text).matchAll(/<group\b[^>]*>([\s\S]*?)<\/group>/gi)) {
      groups++;
      const body = g[1];
      const us = [...body.matchAll(/<usage\s+name\s*=\s*"([^"]+)"/gi)].map(m => key(m[1]));
      if (!us.length) continue;
      for (const c of body.matchAll(/<container\b[^>]*>([\s\S]*?)<\/container>/gi)) {
        const cats = [...c[1].matchAll(/<category\s+name\s*=\s*"([^"]+)"/gi)].map(m => key(m[1]));
        const tags = [...c[1].matchAll(/<tag\s+name\s*=\s*"([^"]+)"/gi)].map(m => key(m[1]));
        for (const u of us) {
          const o = U[u] = U[u] || { cats: new Set(), tags: new Set() };
          (cats.length ? cats : ['*']).forEach(x => o.cats.add(x));
          (tags.length ? tags : ['*']).forEach(x => o.tags.add(x));
        }
      }
    }
    const usages = {};
    for (const [u, o] of Object.entries(U)) usages[u] = { cats: [...o.cats], tags: [...o.tags] };
    return { usages, groups };
  }
  // zonas que no son edificios: las marca el mapa (zona tóxica, parque, castillos). En vanilla NUNCA llevan tier.
  const AREA_USAGES = ['contaminatedarea', 'lunapark', 'historical'];
  const BUILDING_USAGES = ['military', 'police', 'medic', 'firefighter', 'industrial', 'farm', 'coast', 'town', 'village', 'hunting', 'office', 'school', 'prison', 'seasonalevent'];
  const ES = { military: 'Militar', police: 'Policía', medic: 'Médico', firefighter: 'Bomberos', industrial: 'Industrial', farm: 'Granja', coast: 'Costa', town: 'Ciudad', village: 'Pueblo', hunting: 'Caza', office: 'Oficina', school: 'Escuela', prison: 'Prisión', lunapark: 'Parque', seasonalevent: 'Evento temporada', contaminatedarea: 'Zona contaminada', historical: 'Histórico' };
  const esU = u => ES[key(u)] || u;
  // t = { name, nominal, category, usage:[], value:[], tag:[] }  →  [{ sev, msg, fixes:[{id, label}] }]
  function spawnRisk(t, ctx = {}) {
    const out = [];
    if (!t || !(+t.nominal > 0)) return out;
    const usage = (t.usage || []).filter(Boolean), value = (t.value || []).filter(Boolean), tag = (t.tag || []).map(key);
    const uk = usage.map(key);
    const proto = ctx.proto && ctx.proto.usages ? ctx.proto.usages : null;
    const isArea = u => AREA_USAGES.includes(u) && !(proto && proto[u]);
    const areaOnly = uk.length && uk.every(isArea);
    const FIX_NOVALUE = { id: 'novalue', label: 'Quitarle los tiers (como en vanilla)' };
    const FIX_MIL = { id: 'addmil', label: 'Agregarle Militar (Tier3 y Tier4)' };
    if (areaOnly && value.length) {
      out.push({ sev: 'err', msg: `Sale solo en ${usage.map(esU).join(' / ')} pero también le pusiste tier (${value.join(', ')}). Esas zonas las marca el mapa y en vanilla nunca llevan tier: con tier casi siempre queda en 0 lugares y no sale nunca.`, fixes: [FIX_NOVALUE, FIX_MIL] });
    } else if (uk.length && uk.some(isArea) && value.length) {
      out.push({ sev: 'info', msg: `${usage.filter(u => isArea(key(u))).map(esU).join(' / ')} con tier: en esa zona casi no va a salir, solo en las demás.`, fixes: [] });
    }
    if (uk.includes('contaminatedarea') && areaOnly && !value.length && +t.nominal > 3) out.push({ sev: 'info', msg: 'La zona contaminada tiene pocos lugares de loot: con nominal alto no todos van a salir.', fixes: [] });
    const map = key(ctx.map || '');
    if ((!map || map.includes('chernarus')) && uk.length === 1 && uk[0] === 'coast' && value.length && value.every(v => key(v) === 'tier4')) {
      out.push({ sev: 'err', msg: 'En Chernarus no hay costa en Tier4 (Tier4 es el noroeste, tierra adentro). Así no sale nunca.', fixes: [FIX_NOVALUE] });
    }
    if (proto) {
      const bu = uk.filter(u => !isArea(u));
      const unknownU = bu.filter(u => !proto[u]);
      if (unknownU.length) out.push({ sev: unknownU.length === uk.length ? 'err' : 'warn', msg: `Ningún edificio de tu mapa tiene la zona ${unknownU.map(u => `"${esU(u)}"`).join(', ')}. ${unknownU.length === uk.length ? 'Así no sale en ningún lado.' : 'Ahí no va a salir.'}`, fixes: unknownU.length === uk.length ? [FIX_MIL] : [] });
      const known = bu.filter(u => proto[u]);
      const cat = key(t.category || '');
      if (known.length && cat) {
        const okCat = known.filter(u => proto[u].cats.includes('*') || proto[u].cats.includes(cat));
        if (!okCat.length) out.push({ sev: 'err', msg: `Ningún edificio de ${known.map(esU).join(' / ')} acepta la categoría "${t.category}". Así no sale nunca.`, fixes: [FIX_MIL] });
        else if (tag.length) {
          const okTag = okCat.filter(u => proto[u].tags.includes('*') || tag.some(x => proto[u].tags.includes(x)));
          if (!okTag.length) out.push({ sev: 'err', msg: `Los edificios de ${okCat.map(esU).join(' / ')} no tienen lugares con el tag ${tag.join('/')}. Quita el tag o cambia la zona.`, fixes: [] });
        }
      }
    }
    return out;
  }
  // aplica un arreglo de spawnRisk a un objeto type de la app
  function applyRiskFix(t, id) {
    if (id === 'novalue') t.value = [];
    if (id === 'addmil') {
      if (!t.usage.includes('Military')) t.usage.push('Military');
      if (t.value.length) for (const v of ['Tier3', 'Tier4']) if (!t.value.includes(v)) t.value.push(v);
      if (!t.category) t.category = 'weapons';
    }
    if (id === 'nominal0') { t.nominal = 0; t.min = 0; }
  }
  // lee un <type> del XML como objeto simple
  function typeFromBlock(block) {
    const g = tg => { const m = block.match(new RegExp(`<${tg}>\\s*([^<]*)</${tg}>`, 'i')); return m ? m[1].trim() : ''; };
    const attrs = tg => [...block.matchAll(new RegExp(`<${tg}\\s+name\\s*=\\s*"([^"]+)"`, 'gi'))].map(m => m[1]);
    return { name: (block.match(/<type\s+name\s*=\s*"([^"]+)"/i) || [])[1], nominal: +g('nominal') || 0, min: +g('min') || 0, category: attrs('category')[0] || '', usage: attrs('usage'), value: attrs('value'), tag: attrs('tag') };
  }
  // líneas que se quitan / agregan entre dos textos cortos (LCS)
  function lineDiff(a, b) {
    const A = a.split('\n'), B = b.split('\n'), n = A.length, m = B.length;
    const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const del = [], add = [];
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && A[i] === B[j]) { i++; j++; }
      else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) add.push(B[j++]);
      else del.push(A[i++]);
    }
    return { del: del.length ? del.join('\n') + '\n' : '', add: add.length ? add.join('\n') + '\n' : '' };
  }
  // arreglo de texto para un type del servidor: el último archivo que lo define es el que cuenta
  function typeSpawnFix(name, files, order, ctx = {}) {
    const rels = order.types.filter(r => files[r] && new RegExp(`<type\\s+name\\s*=\\s*"${reEsc(name)}"`, 'i').test(files[r]));
    if (!rels.length) return null;
    const rel = rels[rels.length - 1];
    const re = new RegExp(`<type\\s+name\\s*=\\s*"${reEsc(name)}"\\s*>[\\s\\S]*?</type>`, 'i');
    const m = files[rel].match(re); if (!m) return null;
    const t = typeFromBlock(m[0]);
    const risks = spawnRisk(t, ctx);
    const ids = [...new Set(risks.flatMap(r => r.fixes.map(f => f.id)))];
    const opts = [];
    if (ids.includes('novalue') || (t.value.length && t.usage.some(u => AREA_USAGES.includes(key(u))))) opts.push({ v: 'novalue', t: 'Quitarle los tiers (sigue saliendo en las mismas zonas)' });
    opts.push({ v: 'addmil', t: 'Agregarle zona Militar' + (t.value.length ? ' y Tier3/Tier4' : '') });
    opts.push({ v: 'nominal0', t: 'Que no salga (nominal 0)' });
    return {
      label: `Arreglar en ${rel}`, options: opts, pick: opts[0].v, def: false, rel, type: t,
      run: (T, opt) => {
        const cur = T[rel].match(re); if (!cur) return [];
        const blk = cur[0], ind = ((blk.match(/\n([ \t]*)</) || [])[1]) || '\t\t';
        let nb = blk;
        if (opt === 'novalue') nb = blk.replace(/[ \t]*<value\s+name\s*=\s*"[^"]*"\s*\/>[ \t]*\r?\n?/gi, '');
        if (opt === 'nominal0') nb = blk.replace(/<nominal>\s*\d+\s*<\/nominal>/i, '<nominal>0</nominal>').replace(/<min>\s*\d+\s*<\/min>/i, '<min>0</min>');
        if (opt === 'addmil') {
          if (!/<usage\s+name\s*=\s*"Military"/i.test(nb)) {
            const last = [...nb.matchAll(/[ \t]*<(?:usage|category)\s[^>]*\/>[ \t]*\r?\n/gi)].pop();
            const line = `${ind}<usage name="Military"/>\n`;
            nb = last ? nb.slice(0, last.index + last[0].length) + line + nb.slice(last.index + last[0].length) : nb.replace(/([ \t]*)<\/type>/i, `${line}$1</type>`);
          }
          if (/<value\s/i.test(nb)) for (const v of ['Tier3', 'Tier4']) if (!new RegExp(`<value\\s+name\\s*=\\s*"${v}"`, 'i').test(nb)) {
            const last = [...nb.matchAll(/[ \t]*<value\s[^>]*\/>[ \t]*\r?\n/gi)].pop();
            nb = nb.slice(0, last.index + last[0].length) + `${ind}<value name="${v}"/>\n` + nb.slice(last.index + last[0].length);
          }
        }
        if (nb === blk) return [];
        T[rel] = T[rel].replace(blk, nb);
        const d = lineDiff(blk, nb);
        return [{ rel, head: `── ${name}`, del: d.del, add: d.add }];
      }
    };
  }
  // para "armas rotas": que no salgan como loot
  function typeNominalZeroFix(name, files, order) {
    const f = typeSpawnFix(name, files, order);
    if (!f) return null;
    return { label: `Ponerle nominal 0 en ${f.rel}`, def: true, run: T => f.run(T, 'nominal0') };
  }

  // ---------- lootmax de los modelos de un evento vs. el espacio del objeto ----------
  // mapgroupproto: cuánto loot cabe en cada objeto = suma del lootmax de sus contenedores
  function protoCaps(text) {
    if (!text) return null;
    const defC = +((String(text).match(/<default\s+name\s*=\s*"container"[^>]*lootmax\s*=\s*"(\d+)"/i) || [])[1] || 4);
    const caps = {};
    for (const g of String(text).matchAll(/<group\s+name\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/group>/gi)) {
      let sum = 0, n = 0;
      for (const c of g[2].matchAll(/<container\b([^>]*)>/gi)) { n++; const lm = c[1].match(/lootmax\s*=\s*"(\d+)"/i); sum += lm ? +lm[1] : defC; }
      if (n) caps[key(g[1])] = sum;
    }
    return caps;
  }
  // el último archivo de eventos que define el evento es el que vale
  function eventBlock(ev, files, order) {
    const re = new RegExp(`<event\\s+name\\s*=\\s*"${reEsc(ev)}"\\s*>[\\s\\S]*?</event>`, 'i');
    let hit = null;
    for (const rel of order.events) if (files[rel]) { const m = files[rel].replace(/<!--[\s\S]*?-->/g, x => ' '.repeat(x.length)).match(re); if (m) hit = { rel, block: files[rel].slice(m.index, m.index + m[0].length) }; }
    return hit;
  }
  const childAttr = (tag, a) => { const m = tag.match(new RegExp(`\\b${a}\\s*=\\s*"([^"]*)"`, 'i')); return m ? m[1] : null; };
  function eventLootIssues(files, order, caps) {
    const out = [];
    if (!caps) return out;
    const seen = new Set();
    for (const rel of order.events) {
      if (!files[rel]) continue;
      for (const m of files[rel].replace(/<!--[\s\S]*?-->/g, '').matchAll(/<event\s+name\s*=\s*"([^"]+)"\s*>([\s\S]*?)<\/event>/gi)) {
        if (seen.has(key(m[1]))) continue;
        const hit = eventBlock(m[1], files, order); if (!hit || hit.rel !== rel) continue;
        seen.add(key(m[1]));
        for (const c of hit.block.matchAll(/<child\s[^>]*\/>/gi)) {
          const type = childAttr(c[0], 'type'), want = +childAttr(c[0], 'lootmax');
          const cap = type ? caps[key(type)] : undefined;
          if (cap != null && want > cap) out.push({ ev: m[1], child: type, want, cap, rel });
        }
      }
    }
    return out;
  }
  function eventLootFix(ev, child, cap, files, order) {
    const hit = eventBlock(ev, files, order); if (!hit) return null;
    const cre = new RegExp(`<child\\s[^>]*\\btype\\s*=\\s*"${reEsc(child)}"[^>]*/>`, 'i');
    const ct = hit.block.match(cre); if (!ct) return null;
    const want = +childAttr(ct[0], 'lootmax'), lmin = +childAttr(ct[0], 'lootmin') || 0;
    if (!(want > cap)) return null;
    const newMin = Math.min(lmin, Math.max(1, Math.ceil(cap / 2)));
    return {
      label: `Bajar lootmax de ${child} a ${cap}${newMin !== lmin ? ` (y lootmin a ${newMin})` : ''} en ${hit.rel}`, def: true, rel: hit.rel,
      run: T => {
        const cur = eventBlock(ev, T, order); if (!cur) return [];
        const tag = cur.block.match(cre); if (!tag) return [];
        let nt = tag[0].replace(/\blootmax\s*=\s*"[^"]*"/i, `lootmax="${cap}"`);
        if (newMin !== lmin) nt = nt.replace(/\blootmin\s*=\s*"[^"]*"/i, `lootmin="${newMin}"`);
        if (nt === tag[0]) return [];
        const nb = cur.block.replace(tag[0], nt);
        T[cur.rel] = T[cur.rel].replace(cur.block, nb);
        return [{ rel: cur.rel, head: `── ${ev} → ${child}`, del: tag[0].trim() + '\n', add: nt.trim() + '\n' }];
      }
    };
  }

  // revisa todos los types de mods (no el types.xml vanilla) con spawnRisk
  function missionSpawnIssues(files, order, ctx) {
    const out = [];
    const last = {}; // el último archivo que define cada type es el que vale
    for (const rel of order.types) {
      if (!files[rel]) continue;
      for (const m of files[rel].matchAll(/<type\s+name\s*=\s*"([^"]+)"\s*>[\s\S]*?<\/type>/gi)) last[key(m[1])] = { rel, block: m[0] };
    }
    for (const { rel, block } of Object.values(last)) {
      if (key(rel) === 'db/types.xml') continue;
      const t = typeFromBlock(block);
      const rs = spawnRisk(t, ctx).filter(r => r.sev !== 'info');
      if (!rs.length) continue;
      out.push({ name: t.name, rel, risks: rs });
    }
    return out;
  }

  // ---------- 2.4: JSON de la misión (cfggameplay y compañía) ----------
  // DayZ ignora el archivo COMPLETO si tiene un error de formato (una coma de más, una comilla…)
  // validador JSON propio: dice EXACTAMENTE dónde está el error y qué es (V8 no siempre da la posición)
  function jsonLocate(t) {
    let i = 0;
    const ws = () => { while (i < t.length && /\s/.test(t[i])) i++; };
    const fail = (why) => { throw { pos: Math.min(i, t.length), why: i >= t.length && why !== 'quote' ? 'end' : why }; };
    const str = () => { i++; while (i < t.length && t[i] !== '"') { if (t[i] === '\\') i++; else if (t[i] === '\n') fail('quote'); i++; } if (t[i] !== '"') fail('quote'); i++; };
    const val = () => {
      ws();
      if (t[i] === '/' ) fail('comment');
      const c = t[i];
      if (c === '{') { i++; ws(); if (t[i] === '}') { i++; return; } for (;;) { ws(); if (t[i] === '/') fail('comment'); if (t[i] !== '"') fail(t[i] === '}' ? 'trailing' : 'key'); str(); ws(); if (t[i] !== ':') fail('colon'); i++; val(); ws(); if (t[i] === ',') { i++; ws(); if (t[i] === '}') fail('trailing'); continue; } if (t[i] === '}') { i++; return; } if (t[i] === '/') fail('comment'); fail('comma'); } }
      if (c === '[') { i++; ws(); if (t[i] === ']') { i++; return; } for (;;) { val(); ws(); if (t[i] === ',') { i++; ws(); if (t[i] === ']') fail('trailing'); continue; } if (t[i] === ']') { i++; return; } if (t[i] === '/') fail('comment'); fail('comma'); } }
      if (c === '"') return str();
      const m = t.slice(i).match(/^(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null)/);
      if (m) { i += m[0].length; return; }
      fail(i >= t.length ? 'end' : 'value');
    };
    try { val(); ws(); if (i < t.length) fail(t[i] === '/' ? 'comment' : 'extra'); return null; } catch (e) { if (e && e.why) return e; return { pos: i, why: 'value' }; }
  }
  const JSON_HINT = {
    trailing: 'Hay una coma de más antes de cerrar } o ]. Bórrala.',
    comment: 'Los comentarios (// o /* */) no se permiten en JSON. Bórralos.',
    comma: 'Falta una coma entre dos valores (al final de la línea anterior), o sobra algo.',
    key: 'Se esperaba un nombre entre comillas ("nombre": valor).',
    colon: 'Falta los dos puntos ":" entre el nombre y el valor.',
    quote: 'Hay un texto sin cerrar las comillas.',
    end: 'El archivo se corta: falta cerrar alguna } o ].',
    extra: 'Hay algo de más después de la última }.',
    value: 'Hay un valor que no es válido (texto sin comillas, coma doble…).',
  };
  function jsonCheck(name, text) {
    if (text == null) return null;
    const t = String(text).replace(/^\uFEFF/, '');
    try { JSON.parse(t); return null; } catch (e) {
      const loc = jsonLocate(t) || { pos: 0, why: 'value' };
      const before = t.slice(0, loc.pos).split('\n'), line = before.length, col = before[before.length - 1].length + 1;
      const lines = t.split('\n');
      const near = lines.slice(Math.max(0, line - 3), line).map((l, k) => `${Math.max(1, line - 2) + k}: ${l}`).join('\n');
      return { name, line, col, near, hint: JSON_HINT[loc.why] || JSON_HINT.value, why: loc.why, raw: String(e.message || e) };
    }
  }

  // ---------- 2.4: log de admin (.ADM) ----------
  function analyzeAdm(text) {
    const R = { players: {}, kills: [], deaths: [], builds: [], online: 0, lines: 0, days: new Set() };
    const P = n => R.players[n] = R.players[n] || { name: n, conn: 0, kills: 0, deaths: 0, pvpDeaths: 0, builds: 0, dismantles: 0, lastSeen: '' };
    for (const raw of String(text).split(/\r?\n/)) {
      const m = raw.match(/^(\d\d:\d\d:\d\d)\s*\|\s*(.*)$/); if (!m) { const d = raw.match(/AdminLog started on (\S+)/); if (d) R.days.add(d[1]); continue; }
      const t = m[1], l = m[2]; R.lines++;
      let x;
      const pl = l.match(/^Player "([^"]+)"/); if (pl) P(pl[1]).lastSeen = t;
      if ((x = l.match(/^##### PlayerList log: (\d+) player/))) { R.online = Math.max(R.online, +x[1]); continue; }
      if ((x = l.match(/^Player "([^"]+)"\s*(?:\([^)]*\))?\s*is connected/))) { P(x[1]).conn++; continue; }
      if ((x = l.match(/^Player "([^"]+)" \(DEAD\).*?killed by Player "([^"]+)".*?with (.+?) from ([\d.]+) meters/))) {
        const k = { t, victim: x[1], killer: x[2], weapon: x[3], dist: +x[4] };
        R.kills.push(k); P(k.killer).kills++; P(k.victim).deaths++; P(k.victim).pvpDeaths++; continue;
      }
      if ((x = l.match(/^Player "([^"]+)" \(DEAD\).*?killed by Player "([^"]+)"(?:.*?with (.+?))?\s*$/))) {
        const k = { t, victim: x[1], killer: x[2], weapon: x[3] || '?', dist: null };
        R.kills.push(k); P(k.killer).kills++; P(k.victim).deaths++; P(k.victim).pvpDeaths++; continue;
      }
      if ((x = l.match(/^Player "([^"]+)" \(DEAD\).*?killed by (\S+)/))) { R.deaths.push({ t, victim: x[1], cause: /^Zmb|Infected/i.test(x[2]) ? 'zombi' : /^Animal/i.test(x[2]) ? 'animal' : x[2] }); P(x[1]).deaths++; continue; }
      if ((x = l.match(/^Player "([^"]+)" \(DEAD\).*?(committed suicide|bled out|died)/))) { R.deaths.push({ t, victim: x[1], cause: x[2] === 'committed suicide' ? 'suicidio' : x[2] === 'bled out' ? 'desangrado' : 'murió (hambre, sed, caída…)' }); P(x[1]).deaths++; continue; }
      if ((x = l.match(/^Player "([^"]+)".*?\)\s+(placed|built|dismantled|folded|packed)\s+(.+?)(?:\s+with\s+(.+?))?\s*$/i))) {
        const kind = x[2].toLowerCase(), b = { t, who: x[1], kind, what: x[3].replace(/\s+on\s+.*$|\s+from\s+.*$/i, ''), on: (x[3].match(/(?:on|from)\s+(.+)$/i) || [])[1] || '', tool: x[4] || '' };
        R.builds.push(b);
        if (kind === 'dismantled') P(x[1]).dismantles++; else P(x[1]).builds++;
      }
    }
    R.suspicious = R.kills.filter(k => k.dist != null && k.dist > 600);
    return R;
  }

  // ---------- 2.4: loadouts de los bots de Expansion ----------
  // busca cada "ClassName" del JSON (con su ruta) y avisa de armas peligrosas o clases sin type
  function loadoutCheck(files, ctx = {}) {
    const danger = new Set((ctx.danger || []).map(key)), known = ctx.known || null;
    const out = { files: 0, items: 0, bad: [], danger: [], unknown: {}, ok: [] };
    for (const [name, text] of Object.entries(files || {})) {
      out.files++;
      let j; try { j = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (e) { const jc = jsonCheck(name, text); out.bad.push(jc || { name, hint: String(e.message) }); continue; }
      const walk = (o, p) => {
        if (Array.isArray(o)) { o.forEach((v, i) => walk(v, `${p}[${i}]`)); return; }
        if (!o || typeof o !== 'object') return;
        const cn = typeof o.ClassName === 'string' ? o.ClassName : null;
        if (cn) {
          out.items++;
          const chance = o.Chance != null ? +o.Chance : null;
          if (danger.has(key(cn))) out.danger.push({ file: name, cls: cn, path: p || '(raíz)', chance });
          else if (known && !/^[A-Z0-9_]+$/.test(cn) && !known(cn)) (out.unknown[cn] = out.unknown[cn] || new Set()).add(name);
        }
        for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') walk(v, p ? `${p} › ${k}` : k);
      };
      walk(j, '');
      out.ok.push(name);
    }
    out.unknown = Object.entries(out.unknown).map(([cls, s]) => ({ cls, files: [...s] })).sort((a, b) => a.cls.localeCompare(b.cls));
    return out;
  }

  // ---------- 2.4: comparar con vanilla ----------
  function typesMap(text) {
    const out = {};
    for (const m of String(text || '').replace(/<!--[\s\S]*?-->/g, '').matchAll(/<type\s+name\s*=\s*"([^"]+)"\s*>[\s\S]*?<\/type>/gi)) {
      const t = typeFromBlock(m[0]);
      const g = tg => { const x = m[0].match(new RegExp(`<${tg}>\\s*([^<]*)</${tg}>`, 'i')); return x ? +x[1] : null; };
      t.lifetime = g('lifetime'); t.restock = g('restock'); t.quantmin = g('quantmin'); t.quantmax = g('quantmax');
      out[key(t.name)] = t;
    }
    return out;
  }
  function compareVanilla(mine, van) {
    // mine: { key: {…type, rel} } (el que vale de tu misión); van: typesMap del vanilla
    const changed = [], added = [], removed = [], same = [];
    const set = a => [...(a || [])].map(key).sort().join(',');
    for (const [k, t] of Object.entries(mine)) {
      const v = van[k];
      if (!v) { added.push(t); continue; }
      const d = [];
      for (const f of ['nominal', 'min', 'lifetime', 'restock']) if (v[f] != null && t[f] != null && +v[f] !== +t[f]) d.push({ f, a: v[f], b: t[f] });
      if (key(v.category || '') !== key(t.category || '')) d.push({ f: 'category', a: v.category || '—', b: t.category || '—' });
      for (const f of ['usage', 'value', 'tag']) if (set(v[f]) !== set(t[f])) d.push({ f, a: (v[f] || []).join(', ') || '—', b: (t[f] || []).join(', ') || '—' });
      (d.length ? changed : same).push(Object.assign({ diffs: d }, t));
    }
    for (const [k, v] of Object.entries(van)) if (!mine[k]) removed.push(v);
    // totales por categoría (cuántos en el mapa)
    const cats = {};
    const addCat = (c, side, n) => { c = c || 'sin categoría'; cats[c] = cats[c] || { cat: c, van: 0, mine: 0 }; cats[c][side] += n; };
    for (const v of Object.values(van)) addCat(v.category, 'van', +v.nominal || 0);
    for (const t of Object.values(mine)) addCat(t.category, 'mine', +t.nominal || 0);
    return { changed, added, removed, same: same.length, cats: Object.values(cats).sort((a, b) => b.mine - a.mine) };
  }

  // ---------- 2.4: buscar un item en toda la misión ----------
  function findItem(q, files, order) {
    const k = key(q), R = { types: [], spawn: [], events: [], presets: [], limitsUse: [] };
    if (!k) return R;
    const strip = t => String(t || '').replace(/<!--[\s\S]*?-->/g, m => ' '.repeat(m.length));
    for (const rel of order.types) {
      const t = files[rel]; if (!t) continue;
      for (const m of strip(t).matchAll(/<type\s+name\s*=\s*"([^"]+)"\s*>[\s\S]*?<\/type>/gi)) if (key(m[1]) === k) R.types.push(Object.assign(typeFromBlock(t.slice(m.index, m.index + m[0].length)), { rel }));
    }
    for (const rel of order.spawnabletypes) {
      const t = files[rel]; if (!t) continue;
      for (const m of strip(t).matchAll(/<type\s+name\s*=\s*"([^"]+)"\s*>([\s\S]*?)<\/type>/gi)) {
        const own = key(m[1]) === k;
        const inside = [...m[2].matchAll(/<item\s([^>]*)>/gi)].map(x => [x[0], (x[1].match(/name\s*=\s*"([^"]+)"/i) || [])[1] || '', (x[1].match(/chance\s*=\s*"([^"]*)"/i) || [])[1]]).filter(x => key(x[1]) === k);
        const presetRef = [...m[2].matchAll(/<(attachments|cargo)\s+preset\s*=\s*"([^"]+)"/gi)].map(x => x[2]);
        if (own) R.spawn.push({ rel, owner: m[1], role: 'su propio spawnable', presets: presetRef });
        else if (inside.length) R.spawn.push({ rel, owner: m[1], role: `sale puesto/dentro de ${m[1]}`, chance: inside[0][2] });
      }
    }
    for (const rel of order.events) {
      const t = files[rel]; if (!t) continue;
      for (const m of strip(t).matchAll(/<event\s+name\s*=\s*"([^"]+)"\s*>([\s\S]*?)<\/event>/gi)) {
        const c = [...m[2].matchAll(/<child\s([^>]*)\/>/gi)].find(x => key((x[1].match(/type\s*=\s*"([^"]+)"/i) || [])[1] || '') === k);
        if (c || key(m[1]) === k) R.events.push({ rel, name: m[1], active: !/<active>\s*0\s*</i.test(m[2]), nominal: +((m[2].match(/<nominal>\s*(\d+)/i) || [])[1] || 0), child: c ? c[1].trim() : '' });
      }
    }
    for (const rel of ['cfgrandompresets.xml']) {
      const t = files[rel]; if (!t) continue;
      for (const m of strip(t).matchAll(/<(cargo|attachments)\s+[^>]*name\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/\1>/gi)) if ([...m[3].matchAll(/<item\s+name\s*=\s*"([^"]+)"/gi)].some(x => key(x[1]) === k)) R.presets.push({ rel, preset: m[2], kind: m[1] });
    }
    return R;
  }

  // ---------- 2.4.1: ¿por qué no salen los vehículos de un evento? ----------
  function vehicleEventCheck(ev, files, order) {
    const hit = eventBlock(ev, files, order);
    if (!hit) return { msg: `No encontré el evento ${ev} en tu misión (¿lo borraste o se llama distinto?).`, fix: null };
    const b = hit.block, num = tg => +((b.match(new RegExp(`<${tg}>\\s*(\\d+)`, 'i')) || [])[1] || 0);
    const nominal = num('nominal'), mn = num('min'), active = !/<active>\s*0\s*</i.test(b);
    const spawns = String(files['cfgeventspawns.xml'] || '').replace(/<!--[\s\S]*?-->/g, '');
    const em = spawns.match(new RegExp(`<event\\s+name\\s*=\\s*"${reEsc(ev)}"\\s*>([\\s\\S]*?)</event>`, 'i'));
    const pos = em ? (em[1].match(/<pos\b/gi) || []).length : 0;
    const typeNames = new Set();
    for (const rel of order.types) for (const m of String(files[rel] || '').matchAll(/<type\s+name\s*=\s*"([^"]+)"/gi)) typeNames.add(key(m[1]));
    const kids = [...b.matchAll(/<child\s([^>]*)\/>/gi)].map(c => (c[1].match(/type\s*=\s*"([^"]+)"/i) || [])[1]).filter(Boolean);
    const noType = kids.filter(k => !typeNames.has(key(k)));
    const why = [];
    let fix = null;
    if (!active) why.push('El evento está apagado (active 0).');
    if (!pos) why.push(`No tiene ninguna posición en cfgeventspawns.xml: así no puede salir nunca. Agrégale posiciones (con iZurvive, en la pestaña Eventos).`);
    else if (nominal > pos) {
      why.push(`Pide ${nominal} en el mapa pero tiene ${pos} lugar(es) de spawn. Es normal si quieres más en total que lugares: salen ${pos} esperando y, cuando los jugadores se los llevan, salen más hasta ${nominal}. El aviso del log solo dice que en ese momento no cabían todos. Si los quieres todos esperando a la vez, agrega lugares (📍 en Eventos de mi servidor) o baja el número.`);
      fix = { label: `Bajar el máximo de ${ev} a ${pos} (los lugares que tiene) en ${hit.rel}`, def: false, run: T => {
        const cur = eventBlock(ev, T, order); if (!cur) return [];
        let nb = cur.block.replace(/<nominal>\s*\d+\s*<\/nominal>/i, `<nominal>${pos}</nominal>`);
        if (mn > pos) nb = nb.replace(/<min>\s*\d+\s*<\/min>/i, `<min>${pos}</min>`);
        if (nb === cur.block) return [];
        T[cur.rel] = T[cur.rel].replace(cur.block, nb);
        const d = lineDiff(cur.block, nb);
        return [{ rel: cur.rel, head: `── ${ev}`, del: d.del, add: d.add }];
      } };
    }
    if (noType.length) why.push(`${noType.join(', ')} no tiene type en tu misión: el servidor no lo puede sacar. Créale su type (Inicio → Poner un vehículo en el mapa).`);
    if (!why.length) why.push(`Tiene ${pos} posición(es) para ${nominal} vehículo(s), así que la configuración está bien. Lo más común es que la posición esté tapada (un carro, una base o un objeto encima), que el terreno esté muy inclinado, o que el vehículo anterior siga ahí: no sale otro hasta que ese se arruine o desaparezca. Un avión necesita un lugar grande y plano. Si pasa siempre, mueve o agrega posiciones con iZurvive (pestaña Eventos).`);
    return { msg: `En tu misión (${hit.rel}): ${nominal} a la vez, ${pos} posición(es). ` + why.join(' '), fix };
  }
  // qué hacer cuando no hay botón de arreglo (en español simple)
  const HOW = {
    'Errores de script': 'Es un error dentro de un mod, no de tus XML, así que no se arregla desde aquí. Mira qué mod sale en el detalle: si se repite mucho o causa problemas en el juego, actualiza ese mod o avísale a su autor. Si el juego funciona bien, puedes ignorarlo.',
    'Errores de mods': 'Viene de cómo está hecho un mod, no de tus XML. Casi nunca afecta al juego: puedes ignorarlo. Solo actualiza el mod si notas algo raro.',
    'Base de datos': 'No hay nada que arreglar en tus archivos. Si pasa seguido (el servidor se cae o se reinicia a la fuerza), revisa los crashes y pregúntale a tu hosting. La app nunca toca la persistencia.',
    'Persistencia': 'Normal después de cambios en mods o bases: el juego tira esas piezas al piso. No hay que hacer nada; si un jugador perdió algo, devuélveselo con un admin tool.',
    'Economía (CE)': 'Mira el texto del aviso: si nombra un archivo o un item, toca "Revisar misión" para ver si hay algo que arreglar ahí. Si no, suele ser informativo y puedes ignorarlo.',
    'XML roto': 'Toca "Revisar misión": ahí te dice la línea exacta del error y te deja arreglarlo.',
    'Spawnable': 'Revisa ese item en "🔍 Buscar un item": si no tiene type o está con nominal 0 en un archivo que no carga, no sale como accesorio. No rompe nada.',
    'Types que no existen': 'Ese item no existe en el juego (el mod no está o se escribe distinto). No hace daño: el servidor lo salta. Si quieres limpiar, toca "Revisar misión" y bórralo desde ahí.',
    'Eventos': 'Toca "Revisar misión": en el grupo "Restos" te deja quitar esas posiciones con un clic. No hace daño dejarlas.',
    'Items que no salen': 'Toca primero "Revisar misión" y vuelve a leer el log: así te puedo ofrecer el arreglo (quitar tiers o agregar zona).',
    'Vehículos que no salen': 'Toca primero "Revisar misión" y vuelve a leer el log: así reviso las posiciones y el type de ese evento.',
    'Cajas que piden más loot del que cabe': 'Toca primero "Revisar misión" y vuelve a leer el log para poder arreglarlo.',
  };
  function howFor(i) {
    if (i.fix) return '';
    if (/ya está así|ya tiene nominal 0|ya está bajado/i.test(i.detail || '')) return 'No hay que hacer nada: ya está arreglado en tu misión (el aviso se va después del próximo reinicio).';
    if (i.sev === 'info' && !HOW[i.group]) return 'Es solo informativo: no hay que hacer nada.';
    if (/juego base|propio DayZ/i.test((i.title || '') + ' ' + (i.detail || ''))) return 'Es un error del propio DayZ, no de un mod ni de tus XML: no se arregla desde aquí. Casi siempre es inofensivo y lo arregla Bohemia en una actualización. Puedes ignorarlo.';
    return HOW[i.group] || 'No se arregla desde tus XML. Si el juego funciona bien, puedes ignorarlo.';
  }

  // ---- ropa de inicio escrita en el init.c (StartingEquipSetup y parecidas) ----
  // Devuelve los items que el init.c le crea al jugador, con lo necesario para cambiarlos, quitarlos o agregar.
  function codeMask(t) { // marca qué posiciones son código (1), string (2) o comentario (0)
    const m = new Uint8Array(t.length); let i = 0;
    while (i < t.length) {
      if (t[i] === '/' && t[i + 1] === '/') { while (i < t.length && t[i] !== '\n') m[i++] = 0; continue; }
      if (t[i] === '/' && t[i + 1] === '*') { const e = t.indexOf('*/', i + 2); const j = e < 0 ? t.length : e + 2; while (i < j) m[i++] = 0; continue; }
      if (t[i] === '"') { m[i++] = 2; while (i < t.length && t[i] !== '"' && t[i] !== '\n') { if (t[i] === '\\') m[i++] = 2; m[i++] = 2; } if (i < t.length) m[i++] = 2; continue; }
      m[i++] = 1;
    }
    return m;
  }
  function initGear(text, known) {
    const t = String(text || ''); if (!t) return null;
    const mask = codeMask(t), funcs = [];
    const re = /\b(\w+)\s*\(([^()]*)\)\s*\{/g; let m;
    while ((m = re.exec(t))) {
      if (!mask[m.index] || /^(if|for|foreach|while|switch|else|return|class|modded)$/.test(m[1])) continue;
      if (funcs.some(f => m.index > f.open && m.index < f.close)) continue;
      const open = m.index + m[0].length - 1; let d = 0, close = -1;
      for (let i = open; i < t.length; i++) { if (mask[i] !== 1) continue; if (t[i] === '{') d++; else if (t[i] === '}' && !--d) { close = i; break; } }
      if (close < 0) continue;
      funcs.push({ name: m[1], params: m[2], open, close });
    }
    const gearF = funcs.filter(f => f.name === 'StartingEquipSetup' || /CreateInInventory|CreateAttachment/.test(t.slice(f.open, f.close)) && f.name !== 'main');
    if (!gearF.length) return { found: false, funcs: funcs.map(f => f.name) };
    const items = [];
    for (const f of gearF) {
      const sre = /"([A-Za-z][A-Za-z0-9_]{2,})"/g; sre.lastIndex = f.open; let s;
      while ((s = sre.exec(t)) && s.index < f.close) {
        if (mask[s.index] !== 2 || (s.index > 0 && mask[s.index - 1] === 2)) continue;
        const before = t.slice(Math.max(f.open, s.index - 60), s.index);
        const isCreate = /(CreateInInventory|CreateAttachment|CreateInCargo|SpawnEntityOnGroundPos|CreateObject(Ex)?)\s*\(\s*$/.test(before);
        if (/(FindAttachmentBySlotName|GetAttachmentFromSlot|IsKindOf|GetType\(\)\s*==)\s*\(?\s*$/.test(before)) continue;
        if (!isCreate && !(known && known(s[1]))) continue;
        const ls = t.lastIndexOf('\n', s.index) + 1, le0 = t.indexOf('\n', s.index), le = le0 < 0 ? t.length : le0, line = t.slice(ls, le);
        let prev = t.slice(0, ls).replace(/\s+$/, ''); prev = prev.slice(prev.lastIndexOf('\n') + 1).trim();
        const simple = /^\s*(\w+\s*=\s*)?[\w.()]*\.(CreateInInventory|CreateAttachment|CreateInCargo)\(\s*"\w+"\s*\)\s*;\s*(\/\/.*)?$/.test(line) && !/^\s*\w+\s+\w+\s*=/.test(line) && !/\)$/.test(prev) && !/\belse$/.test(prev);
        items.push({ name: s[1], fn: f.name, pos: s.index + 1, len: s[1].length, removable: simple, lineStart: ls, line: line.trim() });
      }
    }
    const main = funcs.find(f => f.name === 'StartingEquipSetup') || gearF[0];
    const pm = String(main.params).match(/PlayerBase\s+(\w+)/);
    return { found: true, funcs: gearF.map(f => f.name), items, addAt: main.close, player: pm ? pm[1] : 'player', removesAll: /RemoveAllItems\s*\(/.test(t.slice(main.open, main.close)) };
  }
  // aplica cambios: {pos -> nuevo nombre}, quitar (pos[]), agregar (nombres[])
  function initGearApply(text, g, { rename = {}, remove = [], add = [] }) {
    let t = String(text), edits = [];
    for (const it of g.items) {
      if (remove.includes(it.pos) && it.removable) edits.push({ at: it.lineStart, del: 0, ins: '//' });
      else if (rename[it.pos] && /^[A-Za-z][A-Za-z0-9_]*$/.test(rename[it.pos])) edits.push({ at: it.pos, del: it.len, ins: rename[it.pos] });
    }
    if (add.length) {
      const ind = (t.slice(t.lastIndexOf('\n', g.addAt) + 1, g.addAt).match(/^\s*/) || [''])[0];
      edits.push({ at: t.lastIndexOf('\n', g.addAt) + 1, del: 0, ins: add.filter(n => /^[A-Za-z][A-Za-z0-9_]*$/.test(n)).map(n => `${ind}\t${g.player}.GetInventory().CreateInInventory("${n}"); // DayZ Types Studio\n`).join('') });
    }
    edits.sort((a, b) => b.at - a.at);
    for (const e of edits) t = t.slice(0, e.at) + e.ins + t.slice(e.at + e.del);
    return t;
  }


  // ---- ¿dónde sale un item? cruza mapgroupproto (qué edificio acepta qué) con mapgrouppos (dónde está cada edificio) ----
  function protoGroups(text) {
    const G = {};
    for (const g of String(text || '').replace(/<!--[\s\S]*?-->/g, '').matchAll(/<group\s+name\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/group>/gi)) {
      const us = new Set([...g[2].matchAll(/<usage\s+name\s*=\s*"([^"]+)"/gi)].map(m => key(m[1])));
      const cont = [];
      for (const c of g[2].matchAll(/<container\b([^>]*)>([\s\S]*?)<\/container>/gi)) {
        if (/lootmax\s*=\s*"0"/i.test(c[1])) continue;
        cont.push({ cats: new Set([...c[2].matchAll(/<category\s+name\s*=\s*"([^"]+)"/gi)].map(m => key(m[1]))), tags: new Set([...c[2].matchAll(/<tag\s+name\s*=\s*"([^"]+)"/gi)].map(m => key(m[1]))) });
      }
      G[key(g[1])] = { name: g[1], us, cont };
    }
    return G;
  }
  function whereSpawns(item, protoText, mgpText, tierAt) {
    const G = protoGroups(protoText), uses = (item.usage || []).map(key), cat = key(item.category || ''), tags = (item.tag || []).map(key), vals = (item.value || []).map(v => +String(v).replace(/\D/g, '')).filter(Boolean);
    const okGroup = {};
    for (const [k, g] of Object.entries(G)) {
      if (!uses.some(u => g.us.has(u))) continue;
      const fit = g.cont.some(c => (!cat || c.cats.has(cat)) && (!tags.length || tags.some(t => c.tags.has(t))));
      if (fit) okGroup[k] = g.name;
    }
    const pts = [], perGroup = {};
    for (const m of String(mgpText || '').matchAll(/<group\s+name\s*=\s*"([^"]+)"[^>]*?\bpos\s*=\s*"\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/gi)) {
      const k = key(m[1]); if (!okGroup[k]) continue;
      const x = +m[2], z = +m[4];
      if (vals.length && tierAt && !vals.includes(tierAt(x, z))) continue;
      pts.push({ x, z, g: okGroup[k] }); perGroup[okGroup[k]] = (perGroup[okGroup[k]] || 0) + 1;
    }
    return { groups: Object.keys(okGroup).length, points: pts, perGroup, why: !uses.length ? 'no tiene ninguna zona (usage)' : !Object.keys(okGroup).length ? 'ningún edificio acepta esa zona + categoría' + (tags.length ? ' + tag' : '') : !pts.length ? 'ningún edificio de esas zonas está en los tiers que tiene' : '' };
  }


  // ---- con qué piezas sale cada vehículo (cfgspawnabletypes: <attachments chance>) ----
  const PART_KINDS = [['wheel', /wheel|rueda/i], ['battery', /battery|bateria/i], ['plug', /sparkplug|glowplug|bujia/i], ['radiator', /radiator/i], ['light', /headlight|h7|halogen|bulb/i], ['door', /door/i], ['hood', /hood/i], ['trunk', /trunk/i]];
  const partKind = n => { for (const [k, re] of PART_KINDS) if (re.test(n)) return k; return 'other'; };
  function vehicleSpawnables(files, order, vehicleNames) {
    const VN = new Set([...(vehicleNames || [])].map(key)), out = {};
    for (const rel of (order.spawnabletypes || [])) {
      const t = String(files[rel] || '');
      for (const m of t.matchAll(/<type\s+name\s*=\s*"([^"]+)"\s*>([\s\S]*?)<\/type>/gi)) {
        const inner = m[2].replace(/<!--[\s\S]*?-->/g, ''), groups = [];
        for (const g of inner.matchAll(/<attachments\b([^>]*)>([\s\S]*?)<\/attachments>/gi)) {
          const gc = g[1].match(/chance\s*=\s*"([\d.]+)"/i), items = [...g[2].matchAll(/<item\s+name\s*=\s*"([^"]+)"(?:[^>]*?chance\s*=\s*"([\d.]+)")?/gi)].map(x => ({ name: x[1], chance: x[2] == null ? 1 : +x[2] }));
          if (!items.length) continue;
          groups.push({ chance: gc ? +gc[1] : 1, items, kind: partKind(items[0].name) });
        }
        const isVeh = VN.has(key(m[1])) || groups.some(g => g.kind === 'wheel') && groups.some(g => ['battery', 'plug', 'radiator'].includes(g.kind));
        if (!isVeh) continue;
        const dm = m[2].match(/<damage\s+min\s*=\s*"([\d.]+)"\s+max\s*=\s*"([\d.]+)"/i);
        out[key(m[1])] = { name: m[1], rel, block: m[0], groups, damage: dm ? { min: +dm[1], max: +dm[2] } : null };
      }
    }
    return Object.values(out).sort((a, b) => a.name.localeCompare(b.name));
  }
  // efectiva de un grupo = chance del grupo × la del item (si tiene uno solo)
  const groupPct = g => Math.round(g.chance * (g.items.length === 1 ? g.items[0].chance : 1) * 100);
  function setVehicleParts(block, pctByKind, damage) {
    const f2 = n => (Math.round(n * 100) / 100).toFixed(2);
    let b = block.replace(/<attachments\b([^>]*)>([\s\S]*?)<\/attachments>/gi, (all, attrs, inner) => {
      const items = [...inner.matchAll(/<item\s+name\s*=\s*"([^"]+)"/gi)]; if (!items.length) return all;
      const k = partKind(items[0][1]); if (pctByKind[k] == null) return all;
      const p = Math.max(0, Math.min(100, +pctByKind[k])) / 100;
      const na = /chance\s*=\s*"/i.test(attrs) ? attrs.replace(/chance\s*=\s*"[\d.]+"/i, `chance="${f2(p)}"`) : ` chance="${f2(p)}"${attrs}`;
      // con un solo item, su chance pasa a 1 para que el % sea exactamente el del grupo
      const ni = items.length === 1 ? inner.replace(/(<item\s+name\s*=\s*"[^"]+"[^>]*?)chance\s*=\s*"[\d.]+"/i, '$1chance="1.00"') : inner;
      return `<attachments${na}>${ni}</attachments>`;
    });
    if (damage) {
      const tag = `<damage min="${f2(damage.min)}" max="${f2(damage.max)}"/>`;
      if (/<damage\b[^>]*\/?>/i.test(b)) b = b.replace(/<damage\b[^>]*\/?>/i, tag);
      else b = b.replace(/(<type\s+name\s*=\s*"[^"]+"\s*>)(\s*)/i, `$1$2${tag}$2`);
    }
    return b;
  }

  window.DIAG = { vehicleSpawnables, setVehicleParts, groupPct, partKind, protoGroups, whereSpawns, initGear, initGearApply, analyzeMission, analyzeLog, missionFiles, loadOrder, typeRemovalFix, typeSpawnFix, typeNominalZeroFix, xmlErr, protoSummary, spawnRisk, applyRiskFix, missionSpawnIssues, lineDiff, protoCaps, eventLootIssues, eventLootFix, eventBlock, typeFromBlock, jsonCheck, analyzeAdm, loadoutCheck, typesMap, compareVanilla, findItem, vehicleEventCheck, howFor, AREA_USAGES, BUILDING_USAGES };
})();
