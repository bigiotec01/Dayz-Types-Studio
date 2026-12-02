/* DayZ Types Studio - generar / importar XML */
(function (root) {
  'use strict';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const num = v => { const n = +v; if (!Number.isFinite(n)) return '0'; return Number.isInteger(n) ? String(n) : n.toFixed(2); };

  function typeXml(name, t) {
    const L = [];
    L.push(`    <type name="${esc(name)}">`);
    L.push(`        <nominal>${num(t.nominal)}</nominal>`);
    L.push(`        <lifetime>${num(t.lifetime)}</lifetime>`);
    L.push(`        <restock>${num(t.restock)}</restock>`);
    L.push(`        <min>${num(t.min)}</min>`);
    L.push(`        <quantmin>${num(t.quantmin)}</quantmin>`);
    L.push(`        <quantmax>${num(t.quantmax)}</quantmax>`);
    L.push(`        <cost>${num(t.cost)}</cost>`);
    const f = t.flags || {};
    L.push(`        <flags count_in_cargo="${+!!f.count_in_cargo}" count_in_hoarder="${+!!f.count_in_hoarder}" count_in_map="${+!!f.count_in_map}" count_in_player="${+!!f.count_in_player}" crafted="${+!!f.crafted}" deloot="${+!!f.deloot}"/>`);
    if (t.category) L.push(`        <category name="${esc(t.category)}"/>`);
    for (const x of t.tag || []) L.push(`        <tag name="${esc(x)}"/>`);
    for (const x of t.usage || []) L.push(`        <usage name="${esc(x)}"/>`);
    for (const x of t.value || []) L.push(`        <value name="${esc(x)}"/>`);
    L.push('    </type>');
    return L.join('\n');
  }

  function typesFile(items, onlyNames) {
    const out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', '<types>'];
    for (const it of items) {
      if (!it.type) continue;
      if (onlyNames && !onlyNames.has(it.name)) continue;
      out.push(typeXml(it.name, it.type));
    }
    out.push('</types>');
    return out.join('\n') + '\n';
  }

  function spawnableFile(items) {
    const out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', '<spawnabletypes>'];
    for (const it of items) {
      const s = it.spawn;
      if (!s) continue;
      out.push(`    <type name="${esc(it.name)}">`);
      if (s.hoarder) out.push('        <hoarder />');
      if (s.damageMin !== '' && s.damageMin != null && s.damageMax !== '' && s.damageMax != null) out.push(`        <damage min="${(+s.damageMin).toFixed(2)}" max="${(+s.damageMax).toFixed(2)}" />`);
      for (const g of s.attachments || []) {
        if (g.preset) { out.push(`        <attachments preset="${esc(g.preset)}" />`); continue; }
        if (!g.items.length) continue;
        out.push(`        <attachments chance="${(+g.chance).toFixed(2)}">`);
        for (const i of g.items) out.push(`            <item name="${esc(i.name)}" chance="${(+i.chance).toFixed(2)}" />`);
        out.push('        </attachments>');
      }
      for (const g of s.cargo || []) {
        if (g.preset) { out.push(`        <cargo preset="${esc(g.preset)}" />`); continue; }
        if (!g.items.length) continue;
        out.push(`        <cargo chance="${(+g.chance).toFixed(2)}">`);
        for (const i of g.items) out.push(`            <item name="${esc(i.name)}" chance="${(+i.chance).toFixed(2)}" />`);
        out.push('        </cargo>');
      }
      out.push('    </type>');
    }
    out.push('</spawnabletypes>');
    return out.join('\n') + '\n';
  }

  function eventsFile(events) {
    const out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', '<events>'];
    for (const e of events) {
      out.push(`    <event name="${esc(e.name)}">`);
      for (const k of ['nominal', 'min', 'max', 'lifetime', 'restock', 'saferadius', 'distanceradius', 'cleanupradius']) out.push(`        <${k}>${num(e[k])}</${k}>`);
      if (e.secondary) out.push(`        <secondary>${esc(e.secondary)}</secondary>`);
      out.push(`        <flags deletable="${+!!e.flags.deletable}" init_random="${+!!e.flags.init_random}" remove_damaged="${+!!e.flags.remove_damaged}"/>`);
      out.push(`        <position>${esc(e.position)}</position>`);
      out.push(`        <limit>${esc(e.limit)}</limit>`);
      out.push(`        <active>${+!!e.active}</active>`);
      out.push('        <children>');
      for (const c of e.children) out.push(`            <child lootmax="${num(c.lootmax)}" lootmin="${num(c.lootmin)}" max="${num(c.max)}" min="${num(c.min)}" type="${esc(c.type)}"/>`);
      out.push('        </children>');
      out.push('    </event>');
    }
    out.push('</events>');
    return out.join('\n') + '\n';
  }

  function eventSpawnsFile(positions) {
    const out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', '<eventposdef>'];
    for (const [name, list] of Object.entries(positions)) {
      if (!list.length) continue;
      out.push(`    <event name="${esc(name)}">`);
      for (const p of list) out.push(`        <pos x="${(+p.x).toFixed(1)}" z="${(+p.z).toFixed(1)}" a="${(+(p.a || 0)).toFixed(1)}" />`);
      out.push('    </event>');
    }
    out.push('</eventposdef>');
    return out.join('\n') + '\n';
  }

  function globalsFile(globals, defs) {
    const out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', '<variables>'];
    for (const [name, type] of defs) {
      const v = globals[name];
      out.push(`    <var name="${name}" type="${type}" value="${type === 1 ? (+v).toFixed(2) : Math.round(+v)}"/>`);
    }
    out.push('</variables>');
    return out.join('\n') + '\n';
  }

  // ----- Importar -----
  function parseXml(text) {
    // quitar comentarios mal formados y BOM
    text = text.replace(/^﻿/, '');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const err = doc.getElementsByTagName('parsererror')[0];
    if (err) throw new Error('XML inválido: ' + err.textContent.split('\n')[0]);
    return doc;
  }
  const childText = (el, tag, d) => { const c = el.getElementsByTagName(tag)[0]; return c ? Number(c.textContent.trim()) : d; };

  function importTypes(text) {
    const doc = parseXml(text);
    const res = [];
    for (const el of doc.getElementsByTagName('type')) {
      const fl = el.getElementsByTagName('flags')[0];
      const flags = {};
      for (const f of ['count_in_cargo', 'count_in_hoarder', 'count_in_map', 'count_in_player', 'crafted', 'deloot']) flags[f] = fl ? +(fl.getAttribute(f) || 0) : 0;
      const names = tag => [...el.getElementsByTagName(tag)].map(x => x.getAttribute('name')).filter(Boolean);
      res.push({
        name: el.getAttribute('name'),
        type: {
          nominal: childText(el, 'nominal', 0), lifetime: childText(el, 'lifetime', 3600), restock: childText(el, 'restock', 0),
          min: childText(el, 'min', 0), quantmin: childText(el, 'quantmin', -1), quantmax: childText(el, 'quantmax', -1),
          cost: childText(el, 'cost', 100), flags, category: (names('category')[0] || ''),
          usage: names('usage'), value: names('value'), tag: names('tag')
        }
      });
    }
    return res;
  }

  function importSpawnable(text) {
    const doc = parseXml(text);
    const res = [];
    for (const el of doc.getElementsByTagName('type')) {
      const dmg = el.getElementsByTagName('damage')[0];
      const grp = tag => [...el.getElementsByTagName(tag)].map(g => ({
        chance: +(g.getAttribute('chance') || 1),
        preset: g.getAttribute('preset') || '',
        items: [...g.getElementsByTagName('item')].map(i => ({ name: i.getAttribute('name'), chance: +(i.getAttribute('chance') || 1) }))
      }));
      res.push({
        name: el.getAttribute('name'),
        spawn: {
          damageMin: dmg ? +dmg.getAttribute('min') : '', damageMax: dmg ? +dmg.getAttribute('max') : '',
          hoarder: el.getElementsByTagName('hoarder').length > 0,
          attachments: grp('attachments'), cargo: grp('cargo')
        }
      });
    }
    return res;
  }

  function importEvents(text) {
    const doc = parseXml(text);
    const res = [];
    for (const el of doc.getElementsByTagName('event')) {
      const fl = el.getElementsByTagName('flags')[0];
      const tx = tag => { const c = el.getElementsByTagName(tag)[0]; return c ? c.textContent.trim() : ''; };
      res.push({
        name: el.getAttribute('name'),
        nominal: childText(el, 'nominal', 0), min: childText(el, 'min', 0), max: childText(el, 'max', 0),
        lifetime: childText(el, 'lifetime', 300), restock: childText(el, 'restock', 0),
        saferadius: childText(el, 'saferadius', 500), distanceradius: childText(el, 'distanceradius', 500), cleanupradius: childText(el, 'cleanupradius', 200),
        secondary: tx('secondary'),
        flags: { deletable: fl ? +fl.getAttribute('deletable') : 0, init_random: fl ? +fl.getAttribute('init_random') : 0, remove_damaged: fl ? +fl.getAttribute('remove_damaged') : 1 },
        position: tx('position') || 'fixed', limit: tx('limit') || 'mixed', active: +(tx('active') || 1),
        children: [...el.getElementsByTagName('child')].map(c => ({
          type: c.getAttribute('type'), min: +(c.getAttribute('min') || 0), max: +(c.getAttribute('max') || 0),
          lootmin: +(c.getAttribute('lootmin') || 0), lootmax: +(c.getAttribute('lootmax') || 0)
        }))
      });
    }
    return res;
  }

  function importEventSpawns(text) {
    const doc = parseXml(text);
    const res = {};
    for (const el of doc.getElementsByTagName('event')) {
      res[el.getAttribute('name')] = [...el.getElementsByTagName('pos')].map(p => ({ x: +p.getAttribute('x'), z: +p.getAttribute('z'), a: +(p.getAttribute('a') || 0) }));
    }
    return res;
  }

  function importGlobals(text) {
    const doc = parseXml(text);
    const res = {};
    for (const el of doc.getElementsByTagName('var')) res[el.getAttribute('name')] = +el.getAttribute('value');
    return res;
  }

  function detectKind(text) {
    if (/<types[\s>]/.test(text)) return 'types';
    if (/<spawnabletypes[\s>]/.test(text)) return 'spawnable';
    if (/<eventposdef[\s>]/.test(text)) return 'eventspawns';
    if (/<events[\s>]/.test(text)) return 'events';
    if (/<variables[\s>]/.test(text)) return 'globals';
    return null;
  }

  const api = { typeXml, typesFile, spawnableFile, eventsFile, eventSpawnsFile, globalsFile, importTypes, importSpawnable, importEvents, importEventSpawns, importGlobals, detectKind };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DZXml = api;
})(this);
