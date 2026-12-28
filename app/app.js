/* DayZ Types Studio - interfaz */
(function () {
  'use strict';
  const D = window.DZData, X = window.DZXml, P = window.DZParsers;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tt = s => (window.I18N ? I18N.t(s) : s), LOC = () => (window.I18N ? I18N.locale() : 'es');
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const key = n => String(n).toLowerCase();
  const clone = o => JSON.parse(JSON.stringify(o));

  const STORE = 'dzts-project-v1';
  let S = blank();
  let selType = null, selSpawn = null, selEvent = null, exportCur = 'types';
  const checked = new Set();

  function blank() {
    const g = {};
    for (const [n, , v] of D.GLOBALS) g[n] = v;
    return { map: 'chernarus', items: {}, events: [], positions: {}, globals: g, importedTypes: false, imported: {}, classReg: {}, patches: {} };
  }

  // ---------- util ----------
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function log(msg) { const l = $('#log'); l.textContent += msg + '\n'; l.scrollTop = l.scrollHeight; }
  let saveT;
  // ----- Trabajos (cada uno es un proyecto separado) -----
  const JOBS = 'dzts-jobs-v1';
  let jobs = null;
  const jobKey = id => 'dzts-job-' + id;
  function saveJobs() { try { localStorage.setItem(JOBS, JSON.stringify(jobs)); } catch (e) { } }
  function saveNow() {
    clearTimeout(saveT);
    try {
      localStorage.setItem(jobKey(jobs.current), JSON.stringify(S));
      const j = jobs.list.find(x => x.id === jobs.current); if (j) j.updated = Date.now();
      saveJobs();
    } catch (e) { }
  }
  function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 300); }
  function loadJobs() {
    try { jobs = JSON.parse(localStorage.getItem(JOBS)); } catch (e) { jobs = null; }
    if (!jobs || !Array.isArray(jobs.list) || !jobs.list.length) {
      const id = 'j' + Date.now();
      jobs = { current: id, list: [{ id, name: 'Mi trabajo', updated: Date.now() }] };
      const old = localStorage.getItem(STORE);
      if (old) localStorage.setItem(jobKey(id), old);
      saveJobs();
    }
    if (!jobs.list.some(j => j.id === jobs.current)) jobs.current = jobs.list[0].id;
  }
  function loadCurrentJob() {
    S = blank();
    try { const raw = localStorage.getItem(jobKey(jobs.current)); if (raw) S = Object.assign(blank(), JSON.parse(raw)); } catch (e) { }
    S.jobName = (jobs.list.find(j => j.id === jobs.current) || {}).name || '';
    selType = selSpawn = selEvent = null; checked.clear();
    const l = $('#log'); if (l) l.textContent = '';
  }
  function renderJobs() {
    $('#jobSel').innerHTML = jobs.list.map(j => `<option value="${esc(j.id)}" ${j.id === jobs.current ? 'selected' : ''}>${esc(j.name)}</option>`).join('');
  }
  function switchJob(id) {
    saveNow(); jobs.current = id; saveJobs(); loadCurrentJob(); renderJobs();
    $('#mapSel').value = S.map;
    log(`Trabajo: ${S.jobName}. Lo que importes aquí no se mezcla con otros trabajos.`);
    showTab('home');
  }
  function lifetimeLabel(sec) {
    sec = +sec;
    const f = D.LIFETIMES.find(l => l[0] === sec);
    if (f) return f[1];
    if (sec >= 86400) return (sec / 86400).toFixed(1).replace('.0', '') + ' días';
    if (sec >= 3600) return (sec / 3600).toFixed(1).replace('.0', '') + ' h';
    return Math.round(sec / 60) + ' min';
  }
  function ctx() {
    const eventChildren = new Set();
    for (const e of S.events) for (const c of e.children) eventChildren.add(key(c.type));
    return { eventChildren };
  }
  function itemsArr() { return Object.values(S.items).sort((a, b) => a.name.localeCompare(b.name)); }

  function addItem(info, opts = {}) {
    const k = key(info.name);
    const ex = S.items[k];
    if (ex) {
      // completar datos del config sin pisar el type editado
      for (const f of ['kind', 'displayName', 'attachments', 'magazines', 'inventorySlot', 'chain']) if (info[f] && (!ex[f] || (Array.isArray(ex[f]) && !ex[f].length))) ex[f] = info[f];
      if (opts.isNew) ex.isNew = true;
      return ex;
    }
    const it = {
      name: info.name, kind: info.kind || P.classifyChain([key(info.name)], ''), source: info.source || '',
      isNew: !!opts.isNew, displayName: info.displayName || '', attachments: info.attachments || [],
      magazines: info.magazines || [], inventorySlot: info.inventorySlot || [], chain: info.chain || [key(info.name)],
      type: null, spawn: null, notes: []
    };
    if (opts.suggest) applySuggest(it);
    S.items[k] = it;
    return it;
  }
  function applySuggest(it) {
    const s = D.suggestType(it);
    it.type = s.type; it.notes = s.notes;
  }

  // ---------- tabs ----------
  $$('#tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
  function showTab(t) {
    document.body.classList.toggle('onhome', t === 'home');
    $$('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
    $$('.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + t));
    ({ home: renderHome, import: renderSummary, types: renderTypes, spawn: renderSpawn, events: renderEvents, persist: renderPersist, export: renderExport, server: renderServer })[t]();
  }

  // ---------- importar ----------
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(e => drop.addEventListener(e, ev => { ev.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', ev => handleFiles(ev.dataTransfer.files));
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => e.preventDefault());
  $('#btnPick').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = e => { handleFiles(e.target.files); e.target.value = ''; };

  async function handleFiles(fileList) {
    const files = [...fileList];
    for (const f of files) {
      const low = f.name.toLowerCase();
      try {
        if (low.endsWith('.pbo')) {
          const r = P.itemsFromPbo(await f.arrayBuffer(), f.name);
          r.logs.forEach(l => log(f.name + ' → ' + l));
          let n = 0;
          registerClasses(r);
          for (const i of r.items) { addItem(i, { isNew: true, suggest: true }); n++; }
          log(`✔ ${f.name}: ${n} classnames agregados` + (r.prefix ? ` (prefix ${r.prefix})` : ''));
          for (const p of r.patches || []) for (const q of p.requiredAddons || []) if (!/^DZ_/i.test(q)) log(`   · ${p.name} depende de "${q}"`);
        } else if (low.endsWith('.bin')) {
          const tree = P.parseRap(new Uint8Array(await f.arrayBuffer()));
          registerClasses(P.collectClasses(tree, f.name));
          const items = P.extractItems(tree, f.name);
          items.forEach(i => addItem(i, { isNew: true, suggest: true }));
          log(`✔ ${f.name}: ${items.length} classnames`);
        } else if (low.endsWith('.cpp')) {
          const tree = P.parseConfigCpp(await f.text());
          registerClasses(P.collectClasses(tree, f.name));
          const items = P.extractItems(tree, f.name);
          items.forEach(i => addItem(i, { isNew: true, suggest: true }));
          log(`✔ ${f.name}: ${items.length} classnames`);
        } else {
          const text = await f.text();
          const kind = X.detectKind(text);
          if (kind === 'types') {
            const list = X.importTypes(text);
            for (const t of list) {
              const it = addItem({ name: t.name, source: f.name });
              if (!it.isNew || !it.type) it.type = t.type;
            }
            S.importedTypes = true; S.imported.types = true;
            log(`✔ ${f.name}: ${list.length} types importados`);
          } else if (kind === 'spawnable') {
            S.imported.spawnable = true;
            const list = X.importSpawnable(text);
            for (const t of list) addItem({ name: t.name, source: f.name }).spawn = t.spawn;
            log(`✔ ${f.name}: ${list.length} spawnable types`);
          } else if (kind === 'events') {
            S.imported.events = true;
            const list = X.importEvents(text);
            for (const e of list) {
              const i = S.events.findIndex(x => x.name === e.name);
              if (i >= 0) S.events[i] = e; else S.events.push(e);
            }
            log(`✔ ${f.name}: ${list.length} eventos`);
          } else if (kind === 'eventspawns') {
            S.imported.eventspawns = true;
            const pos = X.importEventSpawns(text);
            Object.assign(S.positions, pos);
            log(`✔ ${f.name}: posiciones de ${Object.keys(pos).length} eventos`);
          } else if (kind === 'globals') {
            S.imported.globals = true;
            Object.assign(S.globals, X.importGlobals(text));
            log(`✔ ${f.name}: globals importado`);
          } else {
            // tratar como lista de classnames
            const names = text.split(/[\s,;]+/).filter(s => /^[A-Za-z0-9_]+$/.test(s));
            names.forEach(n => addItem({ name: n, source: f.name }, { isNew: true, suggest: true }));
            log(`✔ ${f.name}: ${names.length} classnames de texto`);
          }
        }
      } catch (e) {
        log(`✖ ${f.name}: ${e.message}`);
      }
    }
    const nre = relinkAll();
    if (nre) log(`↻ ${nre} items reclasificados con la herencia entre PBOs`);
    const md = missingDeps();
    for (const d of md) log(`⚠ Falta el mod base "${d.needs}" (lo pide ${d.mod}). Importa su PBO para detectar todas las piezas.`);
    save(); renderSummary();
    const vNew = Object.values(S.items).filter(i => i.kind === 'vehicle' && i.isNew && !ctx().eventChildren.has(key(i.name)));
    if (vNew.length) log(`🚗 ${vNew.length} vehículo(s) nuevo(s) sin evento: usa el botón "Asistente: vehículo completo".`);
  }

  const kindSel = $('#classKind');
  for (const [k, v] of Object.entries(D.KIND_ES)) kindSel.insertAdjacentHTML('beforeend', `<option value="${esc(k)}">${v}</option>`);
  $('#btnAddClasses').onclick = () => {
    const names = $('#classInput').value.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
    const bad = names.filter(n => !/^[A-Za-z0-9_]+$/.test(n));
    const kind = kindSel.value;
    let n = 0;
    for (const nm of names) {
      if (bad.includes(nm)) continue;
      const it = addItem({ name: nm, source: 'manual', kind: kind === 'auto' ? null : kind }, { isNew: true });
      if (kind !== 'auto') it.kind = kind;
      if (!it.type) applySuggest(it);
      n++;
    }
    if (bad.length) log('Ignorados (caracteres inválidos): ' + bad.join(', '));
    log(`✔ ${n} classnames agregados manualmente`);
    $('#classInput').value = '';
    save(); renderSummary();
  };
  $('#btnSuggestAll').onclick = () => {
    let n = 0;
    for (const it of Object.values(S.items)) if (it.isNew) { applySuggest(it); n++; }
    save(); renderSummary(); toast(`Sugerencias aplicadas a ${n} items nuevos`);
  };
  $('#btnClear').onclick = () => {
    if (!confirm(tt('¿Borrar todo el proyecto?'))) return;
    const jn = S.jobName; S = blank(); S.jobName = jn; selType = selSpawn = selEvent = null; checked.clear(); $('#log').textContent = '';
    save(); renderSummary(); $('#mapSel').value = S.map;
  };

  function renderSummary() {
    const arr = Object.values(S.items);
    const nNew = arr.filter(i => i.isNew).length;
    const c = ctx();
    const nWarn = arr.filter(i => D.validate(i, c).length).length;
    $('#summary').innerHTML = `
      <div><b>${arr.length}</b>items totales</div>
      <div><b>${nNew}</b>nuevos (mods)</div>
      <div><b>${arr.filter(i => i.spawn).length}</b>spawnable</div>
      <div><b>${S.events.length}</b>eventos</div>
      <div><b>${arr.filter(i => i.kind === 'vehicle').length}</b>vehículos</div>
      <div><b style="color:${nWarn ? 'var(--warn)' : 'var(--acc)'}">${nWarn}</b>con avisos</div>`;
    renderDeps();
  }

  // ---------- mapa ----------
  const TIER_COL = ['', '#4caf50', '#c9c33a', '#e08a2c', '#d9443a'];
  function mapSvg(opts) {
    const W = 15360, cell = 480;
    const land = D.CHERNARUS_LAND.map(([x, z]) => `${x},${W - z}`).join(' ');
    let cells = '';
    if (opts.tiers) {
      for (let x = 0; x < W; x += cell) for (let z = 0; z < W; z += cell) {
        const t = D.tierAt(x + cell / 2, z + cell / 2);
        const on = opts.tiers.includes('Tier' + t);
        cells += `<rect x="${x}" y="${W - z - cell}" width="${cell}" height="${cell}" fill="${TIER_COL[t]}" opacity="${on ? 0.75 : 0.16}"/>`;
      }
    }
    let towns = '';
    for (const [n, x, z] of D.CHERNARUS_TOWNS) towns += `<circle cx="${x}" cy="${W - z}" r="110" fill="#fff"/><text x="${x + 160}" y="${W - z + 110}" font-size="330" fill="#fff" stroke="#000" stroke-width="40" paint-order="stroke">${n}</text>`;
    let pts = '';
    for (const p of opts.points || []) pts += `<circle cx="${p.x}" cy="${W - p.z}" r="${p.sel ? 260 : 190}" fill="${p.sel ? '#5aa9e6' : '#ffeb3b'}" stroke="#000" stroke-width="50"/>`;
    return `<svg viewBox="0 0 ${W} ${W}" xmlns="http://www.w3.org/2000/svg" data-map="1">
      <defs><clipPath id="landclip"><polygon points="${land}"/></clipPath></defs>
      <polygon points="${land}" fill="#3d4a33"/>
      <g clip-path="url(#landclip)">${cells}</g>
      <polygon points="${land}" fill="none" stroke="#c9d6b0" stroke-width="60"/>
      ${towns}${pts}</svg>`;
  }
  function svgCoord(svg, ev) {
    const r = svg.getBoundingClientRect();
    const x = (ev.clientX - r.left) / r.width * 15360;
    const z = 15360 - (ev.clientY - r.top) / r.height * 15360;
    return { x: Math.round(x), z: Math.round(z) };
  }

  // ---------- TYPES ----------
  const lifeOpts = D.LIFETIMES.map(([v, l]) => `<option value="${esc(v)}">${l}</option>`).join('');
  $('#bLifetime').insertAdjacentHTML('beforeend', lifeOpts);
  $('#bCategory').insertAdjacentHTML('beforeend', D.CATEGORIES.map(c => `<option>${c}</option>`).join(''));
  const bulkUsage = new Set(), bulkValue = new Set();
  $('#bUsage').innerHTML = '<span class="muted small">Usage:</span>' + D.USAGES.map(u => `<span class="chip" data-v="${u}">${D.USAGE_ES[u]}</span>`).join('');
  $('#bValue').innerHTML = '<span class="muted small">Value:</span>' + D.VALUES.map(u => `<span class="chip ${u}" data-v="${u}">${u}</span>`).join('');
  $('#bUsage').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; toggleSet(bulkUsage, c.dataset.v); c.classList.toggle('on'); };
  $('#bValue').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; toggleSet(bulkValue, c.dataset.v); c.classList.toggle('on'); };
  function toggleSet(s, v) { s.has(v) ? s.delete(v) : s.add(v); }

  $('#typeSearch').oninput = renderTypeList;
  $('#typeFilter').onchange = renderTypeList;
  $('#selAll').onchange = e => {
    for (const it of visibleTypes()) e.target.checked ? checked.add(key(it.name)) : checked.delete(key(it.name));
    renderTypeList();
  };
  const kf = $('#typeFilter');
  for (const [k, v] of Object.entries(D.KIND_ES)) kf.insertAdjacentHTML('beforeend', `<option value="${esc(k)}">${v}</option>`);

  function visibleTypes() {
    const q = key($('#typeSearch').value.trim());
    const f = $('#typeFilter').value;
    const c = ctx();
    return itemsArr().filter(it => {
      if (q && !key(it.name).includes(q) && !key(it.displayName).includes(q)) return false;
      if (f === '__new') return it.isNew;
      if (f === '__warn') return D.validate(it, c).length > 0;
      if (f) return it.kind === f;
      return true;
    });
  }
  function renderTypes() { renderTypeList(); renderTypeEditor(); }
  function renderTypeList() {
    const c = ctx();
    const list = visibleTypes();
    const max = 1500;
    $('#typeList').innerHTML = list.slice(0, max).map(it => {
      const w = D.validate(it, c).length;
      return `<div class="li ${selType === key(it.name) ? 'sel' : ''}" data-k="${esc(key(it.name))}">
        <input type="checkbox" ${checked.has(key(it.name)) ? 'checked' : ''}>
        <span class="nm" title="${esc(it.displayName)}">${esc(it.name)}</span>
        ${it.isNew ? '<span class="badge new">nuevo</span>' : ''}
        ${w ? `<span class="badge warn">⚠ ${w}</span>` : ''}
        ${it.type && itemRisks(it.type).some(r => r.sev === 'err') ? '<span class="badge bad" title="Así no va a salir">⛔ no sale</span>' : ''}
        <span class="badge">${esc(D.KIND_ES[it.kind] || it.kind)}</span></div>`;
    }).join('') + (list.length > max ? `<div class="li muted">… ${list.length - max} más (usa el buscador)</div>` : '') +
      (!list.length ? '<div class="li muted">No hay items. Importa un PBO o agrega classnames.</div>' : '');
    $('#selCount').textContent = checked.size ? `${checked.size} seleccionados` : '';
  }
  $('#typeList').onclick = e => {
    const li = e.target.closest('.li'); if (!li || !li.dataset.k) return;
    if (e.target.type === 'checkbox') { e.target.checked ? checked.add(li.dataset.k) : checked.delete(li.dataset.k); $('#selCount').textContent = checked.size ? `${checked.size} seleccionados` : ''; return; }
    selType = li.dataset.k; renderTypeList(); renderTypeEditor();
  };

  // ---------- 2.2: ¿va a salir? ----------
  const PROTO_KEY = 'dzts-proto';
  function noteMission(mis) {
    if (!mis || !mis.proto) return;
    const p = DIAG.protoSummary(mis.proto);
    if (p) try { localStorage.setItem(PROTO_KEY, JSON.stringify(p)); } catch (_) { }
  }
  function getProto() { try { return JSON.parse(localStorage.getItem(PROTO_KEY)) || null; } catch (_) { return null; } }
  function itemRisks(t) { return DIAG.spawnRisk(t, { proto: getProto(), map: S.map }); }
  function riskHtml(t, name) {
    const rs = itemRisks(t);
    if (!rs.length) return '';
    const bad = rs.some(r => r.sev === 'err');
    return `<div class="${bad ? 'risk' : 'notes'}">${bad ? '⛔ <b>Así no va a salir.</b> ' : ''}${rs.map(r => `${r.sev === 'info' ? 'ℹ️' : r.sev === 'warn' ? '⚠️' : ''} ${esc(r.msg)}${r.fixes.length ? `<div class="rfix">${r.fixes.map(f => `<button data-rfix="${f.id}" data-name="${esc(name || '')}">🛠 ${esc(f.label)}</button>`).join(' ')}</div>` : ''}`).join('<br>')}</div>`;
  }

  function renderTypeEditor() {
    const el = $('#typeEditor');
    const _st = el.scrollTop; requestAnimationFrame(() => { el.scrollTop = _st; });
    const it = S.items[selType];
    if (!it) { el.innerHTML = '<p class="muted">Selecciona un item a la izquierda.</p>'; return; }
    if (!it.type) applySuggest(it);
    const t = it.type;
    const warns = D.validate(it, ctx());
    const isChern = S.map === 'chernarus';
    el.innerHTML = `
      <div class="ed-head"><h2>${esc(it.name)}</h2>
        <select id="eKind">${Object.entries(D.KIND_ES).map(([k, v]) => `<option value="${esc(k)}" ${k === it.kind ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <button id="eSuggest">✨ Sugerir valores</button>
        <button id="eDup">Duplicar como…</button>
      </div>
      ${it.displayName ? `<div class="muted small">displayName: ${esc(it.displayName)}</div>` : ''}
      ${it.source ? `<div class="muted small">origen: ${esc(it.source)}</div>` : ''}
      ${it.notes && it.notes.length ? `<div class="notes">💡 ${it.notes.map(esc).join('<br>💡 ')}</div>` : ''}
      ${warns.length ? `<div class="warns">⚠ ${warns.map(esc).join('<br>⚠ ')}</div>` : ''}
      <div id="eRisk"></div>
      <h3>Cantidad y tiempo</h3>
      <div class="fields">
        <label>Nominal (máximo en mapa)<input type="number" step="any" data-f="nominal" value="${esc(t.nominal)}" min="0"></label>
        <label>Min (reaparece si baja de)<input type="number" step="any" data-f="min" value="${esc(t.min)}" min="0"></label>
        <label>Lifetime (seg) <span id="ltl">${lifetimeLabel(t.lifetime)}</span><input type="number" step="any" data-f="lifetime" value="${esc(t.lifetime)}" min="0"></label>
        <label>Atajos lifetime<select id="eLife"><option value="">—</option>${lifeOpts}</select></label>
        <label>Restock (seg)<input type="number" step="any" data-f="restock" value="${esc(t.restock)}" min="0"></label>
        <label>Quantmin (%)<input type="number" step="any" data-f="quantmin" value="${esc(t.quantmin)}" min="-1" max="100"></label>
        <label>Quantmax (%)<input type="number" step="any" data-f="quantmax" value="${esc(t.quantmax)}" min="-1" max="100"></label>
        <label>Cost (prioridad)<input type="number" step="any" data-f="cost" value="${esc(t.cost)}" min="0"></label>
        <label>Categoría<select data-f="category"><option value="">(ninguna)</option>${D.CATEGORIES.map(c => `<option ${c === t.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      </div>
      <h3>Flags</h3>
      <div class="flags">${D.FLAGS.map(f => `<label><input type="checkbox" data-flag="${f}" ${t.flags[f] ? 'checked' : ''}> ${f}</label>`).join('')}</div>
      <h3>¿Dónde sale? (usage)</h3>
      <div class="chips" id="eUsage">${D.USAGES.map(u => `<span class="chip ${t.usage.includes(u) ? 'on' : ''}" data-v="${u}">${D.USAGE_ES[u]}</span>`).join('')}</div>
      <h3>Zona del mapa (value / tier)</h3>
      <div class="mapwrap">
        ${isChern ? mapSvg({ tiers: t.value }) : '<p class="muted">Vista de mapa disponible para Chernarus. Escoge los tiers abajo.</p>'}
        <div>
          <div class="chips" id="eValue">${D.VALUES.map(u => `<span class="chip ${u} ${t.value.includes(u) ? 'on' : ''}" data-v="${u}">${u}</span>`).join('')}</div>
          <div class="legend small muted">
            <div><span style="background:${TIER_COL[1]}"></span>Tier1: costa (Cherno, Elektro, Berezino)</div>
            <div><span style="background:${TIER_COL[2]}"></span>Tier2: interior (Stary, Gorka, Zeleno)</div>
            <div><span style="background:${TIER_COL[3]}"></span>Tier3: norte (Vybor, Severograd)</div>
            <div><span style="background:${TIER_COL[4]}"></span>Tier4: NWAF, Tisy, Troitskoe</div>
            <div>Unique: lugares especiales</div>
            ${isChern ? '<div>Haz clic en el mapa para activar/quitar un tier. El mapa es aproximado.</div>' : ''}
          </div>
          <h3>Tags</h3>
          <div class="chips" id="eTag">${D.TAGS.map(u => `<span class="chip ${t.tag.includes(u) ? 'on' : ''}" data-v="${u}">${u}</span>`).join('')}</div>
        </div>
      </div>
      <h3>Vista XML</h3>
      <pre class="preview" id="eXml">${esc(X.typeXml(it.name, t))}</pre>`;

    const drawRisk = () => { $('#eRisk').innerHTML = riskHtml(t, it.name); };
    const refresh = () => { it.edited = true; $('#eXml').textContent = X.typeXml(it.name, t); $('#ltl').textContent = lifetimeLabel(t.lifetime); drawRisk(); save(); };
    drawRisk();
    $('#eRisk').onclick = e => { const b = e.target.closest('[data-rfix]'); if (!b) return; DIAG.applyRiskFix(t, b.dataset.rfix); it.edited = true; save(); renderTypeEditor(); debounceList(); toast('Arreglado'); };
    $$('[data-f]', el).forEach(inp => inp.onchange = inp.oninput = () => {
      t[inp.dataset.f] = inp.dataset.f === 'category' ? inp.value : +inp.value;
      refresh();
      if (inp.type !== 'number' || inp.dataset.f === 'nominal' || inp.dataset.f === 'min') debounceList();
    });
    $('#eLife').onchange = e => { if (!e.target.value) return; t.lifetime = +e.target.value; $('[data-f=lifetime]', el).value = t.lifetime; refresh(); };
    $$('[data-flag]', el).forEach(c => c.onchange = () => { t.flags[c.dataset.flag] = c.checked ? 1 : 0; refresh(); });
    const chipArr = (id, arr) => $(id, el).onclick = e => {
      const c = e.target.closest('.chip'); if (!c) return;
      const v = c.dataset.v, i = arr.indexOf(v);
      i >= 0 ? arr.splice(i, 1) : arr.push(v);
      c.classList.toggle('on'); refresh();
      if (id === '#eValue') renderTypeEditor();
    };
    chipArr('#eUsage', t.usage); chipArr('#eValue', t.value); chipArr('#eTag', t.tag);
    const svg = $('svg[data-map]', el);
    if (svg) svg.onclick = ev => {
      const p = svgCoord(svg, ev);
      const tier = 'Tier' + D.tierAt(p.x, p.z);
      const i = t.value.indexOf(tier);
      i >= 0 ? t.value.splice(i, 1) : t.value.push(tier);
      t.value.sort(); refresh(); renderTypeEditor();
    };
    $('#eKind').onchange = e => { it.kind = e.target.value; it.kindManual = true; if (confirm(tt('¿Aplicar sugerencias para este tipo?'))) { applySuggest(it); it.edited = false; } save(); renderTypes(); };
    $('#eSuggest').onclick = () => { applySuggest(it); save(); renderTypes(); toast('Valores sugeridos aplicados'); };
    $('#eDup').onclick = async () => {
      const nm = await promptName('Duplicar item', 'Nuevo classname (ej. AR15_Tan):', it.name + '_2', v => S.items[key(v)] ? 'Ese classname ya existe' : null);
      if (!nm) return;
      const c = clone(it); c.name = nm; c.isNew = true; c.source = 'duplicado de ' + it.name;
      S.items[key(nm)] = c; selType = key(nm); save(); renderTypes();
    };
  }
  let dl; function debounceList() { clearTimeout(dl); dl = setTimeout(renderTypeList, 400); }

  $('#btnBulkApply').onclick = () => {
    if (!checked.size) return toast('No hay seleccionados');
    const nom = $('#bNominal').value, mn = $('#bMin').value, lt = $('#bLifetime').value, cat = $('#bCategory').value, mult = +$('#bMult').value;
    for (const k of checked) {
      const it = S.items[k]; if (!it) continue;
      if (!it.type) applySuggest(it);
      const t = it.type;
      if (nom !== '') t.nominal = +nom;
      if (mn !== '') t.min = +mn;
      if (lt) t.lifetime = +lt;
      if (cat) t.category = cat;
      if (mult > 0) { t.nominal = Math.max(0, Math.round(t.nominal * mult)); t.min = Math.max(0, Math.round(t.min * mult)); }
      if (bulkUsage.size) t.usage = [...bulkUsage];
      if (bulkValue.size) t.value = [...bulkValue];
      it.edited = true;
    }
    save(); renderTypes(); toast(`Aplicado a ${checked.size} items`);
  };
  $('#btnBulkSuggest').onclick = () => { for (const k of checked) if (S.items[k]) applySuggest(S.items[k]); save(); renderTypes(); toast('Sugerencias aplicadas'); };
  $('#btnBulkDelete').onclick = () => {
    if (!checked.size || !confirm(tt(`¿Quitar ${checked.size} items del proyecto?`))) return;
    for (const k of checked) delete S.items[k];
    checked.clear(); save(); renderTypes();
  };

  // ---------- SPAWNABLE ----------
  $('#spawnSearch').oninput = renderSpawnList;
  $('#spawnOnly').onchange = renderSpawnList;
  function renderSpawn() { renderSpawnList(); renderSpawnEditor(); }
  function renderSpawnList() {
    const q = key($('#spawnSearch').value.trim());
    const only = $('#spawnOnly').checked;
    const list = itemsArr().filter(it => (!q || key(it.name).includes(q)) && (!only || it.spawn));
    $('#spawnList').innerHTML = list.slice(0, 1500).map(it => `<div class="li ${selSpawn === key(it.name) ? 'sel' : ''}" data-k="${esc(key(it.name))}">
      <span class="nm">${esc(it.name)}</span>${it.spawn ? '<span class="badge new">spawnable</span>' : ''}<span class="badge">${esc(D.KIND_ES[it.kind] || '')}</span></div>`).join('') ||
      '<div class="li muted">Sin items</div>';
  }
  $('#spawnList').onclick = e => { const li = e.target.closest('.li'); if (!li || !li.dataset.k) return; selSpawn = li.dataset.k; renderSpawn(); };
  $('#btnSpawnAuto').onclick = () => {
    let n = 0;
    for (const it of Object.values(S.items)) {
      if (!it.isNew || it.spawn) continue;
      if (['rifle', 'pistol', 'launcher', 'vehicle', 'container'].includes(it.kind)) {
        const sp = D.suggestSpawnable(it, S.items);
        if (sp.attachments.length || sp.hoarder || it.kind === 'vehicle') { it.spawn = sp; n++; }
      }
    }
    save(); renderSpawn(); toast(`${n} spawnable generados`);
  };

  function groupHtml(kind, g, gi) {
    return `<div class="group" data-kind="${kind}" data-gi="${gi}">
      <div class="gi"><b>${kind === 'attachments' ? 'Accesorios' : 'Cargo'} #${gi + 1}</b>
        ${g.preset ? `<span class="muted">preset: ${esc(g.preset)}</span>` : `
        <label class="small">Probabilidad del grupo <input type="number" step="0.05" min="0" max="1" data-g="chance" value="${esc(g.chance)}"></label>`}
        <button data-act="delg" class="danger">✕</button></div>
      ${g.preset ? '' : g.items.map((i, ii) => `<div class="gi" data-ii="${ii}">
        <input type="text" data-i="name" value="${esc(i.name)}" list="dlItems">
        <input type="number" step="0.05" min="0" max="1" data-i="chance" value="${esc(i.chance)}">
        <button data-act="deli">✕</button></div>`).join('') + `<button data-act="addi">+ item</button>`}
    </div>`;
  }
  function renderSpawnEditor() {
    const el = $('#spawnEditor');
    const _st = el.scrollTop; requestAnimationFrame(() => { el.scrollTop = _st; });
    const it = S.items[selSpawn];
    if (!it) { el.innerHTML = '<p class="muted">Selecciona un item para configurar sus accesorios, cargo y daño al aparecer.</p>'; return; }
    if (!it.spawn) {
      el.innerHTML = `<div class="ed-head"><h2>${esc(it.name)}</h2></div>
        <p class="muted">Este item no tiene entrada en cfgspawnabletypes.xml.</p>
        <div class="row"><button id="spSuggest" class="primary">✨ Crear con sugerencias</button><button id="spEmpty">Crear vacío</button></div>`;
      $('#spSuggest').onclick = () => { it.spawn = D.suggestSpawnable(it, S.items); save(); renderSpawn(); };
      $('#spEmpty').onclick = () => { it.spawn = { damageMin: 0, damageMax: 0.5, hoarder: false, attachments: [], cargo: [] }; save(); renderSpawn(); };
      return;
    }
    const s = it.spawn;
    const dl = [...new Set([...Object.values(S.items).map(i => i.name), ...Object.values(D.SLOT_ITEMS).flat(), ...(it.magazines || [])])];
    el.innerHTML = `
      <div class="ed-head"><h2>${esc(it.name)}</h2>
        <button id="spRe">✨ Re-sugerir</button><button id="spDel" class="danger">Quitar spawnable</button></div>
      ${(it.attachments || []).length ? `<div class="notes">Slots del arma/vehículo (del config): ${it.attachments.map(esc).join(', ')}${(it.magazines || []).length ? '<br>Cargadores compatibles: ' + it.magazines.map(esc).join(', ') : ''}</div>` : ''}
      <div class="fields">
        <label>Daño mínimo (0-1)<input type="number" step="0.05" min="0" max="1" id="spDmin" value="${esc(s.damageMin)}"></label>
        <label>Daño máximo (0-1)<input type="number" step="0.05" min="0" max="1" id="spDmax" value="${esc(s.damageMax)}"></label>
        <label style="flex-direction:row;align-items:center;gap:6px;margin-top:18px"><input type="checkbox" id="spHoard" ${s.hoarder ? 'checked' : ''}> hoarder (guarda loot)</label>
      </div>
      <p class="muted small">Daño 0 = prístino, 0.5 = gastado, 0.7+ = dañado. Cada grupo tiene probabilidad de salir; dentro del grupo se elige UN item según su probabilidad.</p>
      <h3>Accesorios (attachments)</h3>
      <div id="spAtt">${s.attachments.map((g, gi) => groupHtml('attachments', g, gi)).join('')}</div>
      <button data-add="attachments">+ grupo de accesorios</button>
      <h3>Cargo (dentro del inventario)</h3>
      <div id="spCargo">${s.cargo.map((g, gi) => groupHtml('cargo', g, gi)).join('')}</div>
      <button data-add="cargo">+ grupo de cargo</button>
      <datalist id="dlItems">${dl.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <h3>Vista XML</h3>
      <pre class="preview" id="spXml"></pre>`;
    const refresh = () => { $('#spXml').textContent = X.spawnableFile([it]).split('\n').slice(2, -2).join('\n'); save(); };
    refresh();
    $('#spDmin').oninput = e => { s.damageMin = +e.target.value; refresh(); };
    $('#spDmax').oninput = e => { s.damageMax = +e.target.value; refresh(); };
    $('#spHoard').onchange = e => { s.hoarder = e.target.checked; refresh(); };
    $('#spRe').onclick = () => { if (confirm(tt('¿Reemplazar con sugerencias?'))) { it.spawn = D.suggestSpawnable(it, S.items); save(); renderSpawnEditor(); } };
    $('#spDel').onclick = () => { it.spawn = null; save(); renderSpawn(); };
    $$('[data-add]', el).forEach(b => b.onclick = () => { s[b.dataset.add].push({ chance: 0.5, items: [{ name: '', chance: 1 }] }); save(); renderSpawnEditor(); });
    el.oninput = e => {
      const g = e.target.closest('.group'); if (!g) return;
      const grp = s[g.dataset.kind][+g.dataset.gi];
      if (e.target.dataset.g) grp.chance = +e.target.value;
      const row = e.target.closest('[data-ii]');
      if (row && e.target.dataset.i) {
        const itm = grp.items[+row.dataset.ii];
        itm[e.target.dataset.i] = e.target.dataset.i === 'name' ? e.target.value.trim() : +e.target.value;
      }
      refresh();
    };
    el.onclick = e => {
      const act = e.target.dataset.act; if (!act) return;
      const g = e.target.closest('.group'); const arr = s[g.dataset.kind]; const grp = arr[+g.dataset.gi];
      if (act === 'delg') arr.splice(+g.dataset.gi, 1);
      if (act === 'addi') grp.items.push({ name: '', chance: 1 });
      if (act === 'deli') grp.items.splice(+e.target.closest('[data-ii]').dataset.ii, 1);
      save(); renderSpawnEditor();
    };
  }

  // ---------- EVENTOS ----------
  function newEvent(name, children) {
    return {
      name, nominal: 3, min: 1, max: 5, lifetime: 300, restock: 0, saferadius: 500, distanceradius: 500, cleanupradius: 200,
      secondary: '', flags: { deletable: 0, init_random: 0, remove_damaged: 1 }, position: 'fixed', limit: 'mixed', active: 1,
      children: children || []
    };
  }
  $('#btnNewEvent').onclick = async () => {
    const nm = await promptName('Nuevo evento', 'Nombre (ej. VehicleAvionetas, StaticHeliCrash, ItemAirdrop):', 'Vehicle', v => S.events.some(e => e.name === v) ? 'Ya existe un evento con ese nombre' : null);
    if (!nm) return;
    S.events.push(newEvent(nm)); S.positions[nm] = S.positions[nm] || []; selEvent = nm; save(); renderEvents();
  };
  $('#btnVehEvents').onclick = () => openVehicleWizard();
  $('#btnWizard').onclick = () => openVehicleWizard();
  const _oldVeh = () => {
    const c = ctx(); let n = 0;
    for (const it of Object.values(S.items)) {
      if (it.kind !== 'vehicle' || !it.isNew || c.eventChildren.has(key(it.name))) continue;
      const nm = 'Vehicle' + it.name.replace(/[^A-Za-z0-9_]/g, '');
      if (S.events.some(e => e.name === nm)) continue;
      S.events.push(newEvent(nm, [{ type: it.name, min: 1, max: 3, lootmin: 0, lootmax: 0 }]));
      if (!S.positions[nm]) S.positions[nm] = [];
      n++;
    }
    save(); renderEvents();
    toast(n ? `${n} eventos de vehículo creados. Agrega posiciones en el mapa.` : 'No hay vehículos nuevos sin evento');
  };
  function renderEvents() {
    $('#eventList').innerHTML = S.events.map(e => {
      const np = (S.positions[e.name] || []).length;
      const needPos = e.position === 'fixed' && !np && /^vehicle/i.test(e.name);
      return `<div class="li ${selEvent === e.name ? 'sel' : ''}" data-n="${esc(e.name)}">
      <span class="nm">${esc(e.name)}</span>${e.active ? '' : '<span class="badge">inactivo</span>'}
      ${needPos ? '<span class="badge warn">sin posiciones</span>' : ''}<span class="badge">${esc(e.nominal)}</span></div>`;
    }).join('') || '<div class="li muted">Sin eventos. Importa tu events.xml o crea uno.</div>';
    renderEventEditor();
  }
  $('#eventList').onclick = e => { const li = e.target.closest('.li'); if (!li || !li.dataset.n) return; selEvent = li.dataset.n; renderEvents(); };

  function renderEventEditor() {
    const el = $('#eventEditor');
    const _st = el.scrollTop; requestAnimationFrame(() => { el.scrollTop = _st; });
    const ev = S.events.find(e => e.name === selEvent);
    if (!ev) { el.innerHTML = '<p class="muted">Los eventos controlan vehículos, helis caídos, animales, etc. Selecciona o crea uno.</p>'; return; }
    const pos = S.positions[ev.name] || (S.positions[ev.name] = []);
    const vehOpts = [...new Set([...Object.values(S.items).map(i => i.name), ...D.VANILLA_VEHICLES])];
    const numF = (k, label, tip) => `<label title="${esc(tip || '')}">${label}<input type="number" step="any" data-e="${k}" value="${esc(ev[k])}"></label>`;
    el.innerHTML = `
      <div class="ed-head"><h2>${esc(ev.name)}</h2>
        <button id="evRen">Renombrar</button><button id="evDel" class="danger">Borrar</button></div>
      ${(() => { const w = []; const unk = ev.children.filter(c => c.type && !S.items[key(c.type)] && !VANILLA_OK.has(key(c.type))).map(c => c.type);
        if (unk.length) w.push('No encuentro estos classnames en tus PBO ni en tu types.xml: ' + unk.map(esc).join(', ') + '. Si no existen en el servidor no van a salir.');
        if (ev.active && ev.position === 'fixed' && !pos.length) w.push('Sin posiciones: este evento no va a aparecer. Agrégalas abajo con iZurvive.');
        if (pos.length && ev.nominal > pos.length) w.push(`Nominal (${esc(ev.nominal)}) es mayor que las posiciones (${pos.length}): como máximo saldrán ${pos.length}.`);
        if (ev.children.length > 1 && ev.children.some(c => c.min > 0)) w.push('Con varios modelos, pon min = 0 en cada child para que salga uno al azar en cada posición.');
        return w.length ? `<div class="warns">⚠ ${w.join('<br>⚠ ')}</div>` : ''; })()}
      <div class="notes">💡 Vehículos: nominal = cuántos hay en el mapa. Necesitan posiciones (cfgeventspawns.xml) si position = fixed. Para que no aparezcan arruinados deja remove_damaged = 1.</div>
      <div class="fields">
        ${numF('nominal', 'Nominal', 'Cantidad objetivo')}${numF('min', 'Min')}${numF('max', 'Max')}
        ${numF('lifetime', 'Lifetime evento (seg)', 'Tiempo antes de re-evaluar el evento')}${numF('restock', 'Restock (seg)')}
        ${numF('saferadius', 'Safe radius', 'No spawnea cerca de jugadores')}${numF('distanceradius', 'Distance radius', 'Distancia entre spawns')}${numF('cleanupradius', 'Cleanup radius')}
        <label>Position<select data-e="position">${['fixed', 'player', 'uniform'].map(o => `<option ${o === ev.position ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
        <label>Limit<select data-e="limit">${['child', 'mixed', 'custom', 'parent'].map(o => `<option ${o === ev.limit ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
        <label>Secondary<input type="text" data-e="secondary" value="${esc(ev.secondary)}" placeholder="ej. InfectedArmy"></label>
      </div>
      <div class="flags" style="margin-top:8px">
        <label><input type="checkbox" data-ef="deletable" ${ev.flags.deletable ? 'checked' : ''}> deletable</label>
        <label><input type="checkbox" data-ef="init_random" ${ev.flags.init_random ? 'checked' : ''}> init_random</label>
        <label><input type="checkbox" data-ef="remove_damaged" ${ev.flags.remove_damaged ? 'checked' : ''}> remove_damaged</label>
        <label><input type="checkbox" id="evActive" ${ev.active ? 'checked' : ''}> <b>activo</b></label>
      </div>
      <h3>Children (qué spawnea)</h3>
      <table class="pos"><tr><th>type</th><th>min</th><th>max</th><th>lootmin</th><th>lootmax</th><th></th></tr>
      ${ev.children.map((c, i) => `<tr data-ci="${i}"><td><input data-c="type" value="${esc(c.type)}" list="dlVeh" style="width:200px"></td>
        <td><input type="number" step="any" data-c="min" value="${esc(c.min)}"></td><td><input type="number" step="any" data-c="max" value="${esc(c.max)}"></td>
        <td><input type="number" step="any" data-c="lootmin" value="${esc(c.lootmin)}"></td><td><input type="number" step="any" data-c="lootmax" value="${esc(c.lootmax)}"></td>
        <td><button data-cdel="${i}">✕</button></td></tr>`).join('')}</table>
      <button id="evAddChild">+ child</button>
      <datalist id="dlVeh">${vehOpts.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <h3>Posiciones (cfgeventspawns.xml) — ${pos.length}</h3>
      <div class="mapwrap">
        ${S.map === 'chernarus' ? mapSvg({ points: pos }) : '<p class="muted">Mapa visual solo para Chernarus; agrega coordenadas a mano.</p>'}
        <div style="flex:1;min-width:260px">
          <p class="muted small">${S.map === 'chernarus' ? 'Vista rápida (aproximada): clic para agregar. Para coordenadas exactas usa el botón de iZurvive.' : ''}</p>
          <table class="pos"><tr><th>x</th><th>z</th><th>a (ángulo)</th><th></th></tr>
          ${pos.map((p, i) => `<tr data-pi="${i}"><td><input type="number" step="any" data-p="x" value="${esc(p.x)}"></td><td><input type="number" step="any" data-p="z" value="${esc(p.z)}"></td><td><input type="number" step="any" data-p="a" value="${esc(p.a || 0)}"></td><td><button data-pdel="${i}">✕</button></td></tr>`).join('')}
          </table>
          <div class="row"><button id="evIz" class="primary">🗺️ Agregar con iZurvive (coordenadas exactas)</button></div>
          <div class="row"><textarea id="evPaste" rows="2" style="flex:1" placeholder="Pegar coordenadas: 11460/7396 (varias líneas OK)"></textarea><button id="evPasteBtn">Agregar</button></div>
          <div class="row"><button id="evAddPos">+ posición manual</button><button id="evClrPos" class="danger">Borrar todas</button></div>
        </div>
      </div>`;
    const sv = () => { save(); };
    $$('[data-e]', el).forEach(i => i.onchange = () => { ev[i.dataset.e] = i.type === 'number' ? +i.value : i.value; sv(); renderEventsListOnly(); });
    $$('[data-ef]', el).forEach(i => i.onchange = () => { ev.flags[i.dataset.ef] = i.checked ? 1 : 0; sv(); });
    $('#evActive').onchange = e => { ev.active = e.target.checked ? 1 : 0; sv(); renderEventsListOnly(); };
    $$('[data-c]', el).forEach(i => i.onchange = () => { const c = ev.children[+i.closest('tr').dataset.ci]; c[i.dataset.c] = i.dataset.c === 'type' ? i.value.trim() : +i.value; sv(); });
    $$('[data-cdel]', el).forEach(b => b.onclick = () => { ev.children.splice(+b.dataset.cdel, 1); sv(); renderEventEditor(); });
    $('#evAddChild').onclick = () => { ev.children.push({ type: '', min: 1, max: 3, lootmin: 0, lootmax: 0 }); sv(); renderEventEditor(); };
    $$('[data-p]', el).forEach(i => i.onchange = () => { pos[+i.closest('tr').dataset.pi][i.dataset.p] = +i.value; sv(); renderEventEditor(); });
    $$('[data-pdel]', el).forEach(b => b.onclick = () => { pos.splice(+b.dataset.pdel, 1); sv(); renderEvents(); });
    $('#evIz').onclick = () => openIz(ev.name);
    $('#evPasteBtn').onclick = () => {
      const pts = parseCoords($('#evPaste').value);
      if (!pts.length) return toast('No encontré coordenadas. Formato: 11460/7396');
      pts.forEach(p => pos.push(p)); sv(); renderEvents(); toast(`${pts.length} posiciones agregadas`);
    };
    $('#evPaste').onpaste = e => setTimeout(() => $('#evPasteBtn').click(), 0);
    $('#evAddPos').onclick = () => { pos.push({ x: 7500, z: 7500, a: 0 }); sv(); renderEvents(); };
    $('#evClrPos').onclick = () => { if (confirm(tt('¿Borrar todas las posiciones?'))) { pos.length = 0; sv(); renderEvents(); } };
    const svg = $('svg[data-map]', el);
    if (svg) svg.onclick = e2 => { const p = svgCoord(svg, e2); pos.push({ x: p.x, z: p.z, a: 0 }); sv(); renderEvents(); };
    $('#evDel').onclick = () => { if (!confirm(tt('¿Borrar evento?'))) return; S.events = S.events.filter(e => e !== ev); delete S.positions[ev.name]; selEvent = null; sv(); renderEvents(); };
    $('#evRen').onclick = async () => {
      const nm = await promptName('Renombrar evento', 'Nuevo nombre:', ev.name, v => v !== ev.name && S.events.some(e => e.name === v) ? 'Ya existe un evento con ese nombre' : null);
      if (!nm || nm === ev.name) return;
      S.positions[nm] = S.positions[ev.name] || []; delete S.positions[ev.name];
      ev.name = nm; selEvent = nm; sv(); renderEvents();
    };
  }
  function renderEventsListOnly() {
    const keep = selEvent; renderEvents.call(null); selEvent = keep;
  }

  // ---------- iZurvive ----------
  function parseCoords(text) {
    const out = [];
    if (!text) return out;
    const ok = v => isFinite(v) && v >= 0 && v <= 25600;
    for (const m of text.matchAll(/<pos[^>]*x="([\d.]+)"[^>]*z="([\d.]+)"(?:[^>]*a="(-?[\d.]+)")?/gi)) out.push({ x: +m[1], z: +m[2], a: +(m[3] || 0) });
    text = text.replace(/<pos[^>]*>/gi, ' ');
    for (const m of text.matchAll(/location=([\d.]+)[;,]([\d.]+)/gi)) out.push({ x: +m[1], z: +m[2], a: 0 });
    text = text.replace(/\S*location=[^\s]*/gi, ' ');
    for (const line of text.split(/\r?\n/)) {
      const nums = (line.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
      if (nums.length === 2 && ok(nums[0]) && ok(nums[1])) out.push({ x: nums[0], z: nums[1], a: 0 });
      else if (nums.length === 3 && ok(nums[0]) && ok(nums[2])) out.push({ x: nums[0], z: nums[2], a: 0 }); // x y z (y = altura)
    }
    return out.filter(p => ok(p.x) && ok(p.z));
  }
  let izEvent = null;
  function openIz(evName) {
    izEvent = evName;
    $('#izTarget').textContent = evName;
    const panel = $('#izPanel'); panel.hidden = false;
    const mapId = { enoch: 'livonia', sakhal: 'sakhal' }[S.map] || 'chernarusplus';
    $('#izMap').value = mapId;
    loadIz(mapId);
    if (window.dzapi && window.dzapi.clipWatch) {
      window.dzapi.onClip(onClipText);
      window.dzapi.clipWatch($('#izCapture').checked);
    }
  }
  function loadIz(mapId) {
    const url = 'https://www.izurvive.com/' + mapId;
    const body = $('#izBody');
    if (window.dzapi && window.dzapi.hasWebview) {
      body.innerHTML = `<webview src="${url}" partition="persist:izurvive" allowpopups="false"></webview>`;
    } else {
      body.innerHTML = `<div class="fallback"><p>En la versión de navegador no se puede incrustar iZurvive.</p>
        <p><a href="${url}" target="_blank" style="color:var(--acc)">Abrir iZurvive en otra pestaña</a>, presiona Ctrl+C sobre el punto y pega aquí:</p>
        <textarea id="izPaste" rows="4" placeholder="11460/7396"></textarea><button id="izPasteBtn" class="primary">Agregar</button></div>`;
      $('#izPasteBtn').onclick = () => onClipText($('#izPaste').value);
    }
    $('#izStatus').textContent = '';
  }
  function onClipText(text) {
    const pts = parseCoords(text);
    const ev = S.events.find(e => e.name === izEvent);
    if (!pts.length || !ev) return;
    const pos = S.positions[ev.name] || (S.positions[ev.name] = []);
    for (const p of pts) pos.push({ x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, a: p.a || 0 });
    save();
    $('#izStatus').textContent = `✔ ${pts.map(p => p.x + ' / ' + p.z).join(', ')} → ${pos.length} posiciones`;
    $('#izStatus').classList.remove('flash'); void $('#izStatus').offsetWidth; $('#izStatus').classList.add('flash');
    if (selEvent === ev.name && $('#tab-events').classList.contains('active')) renderEvents();
  }
  $('#izMap').onchange = e => loadIz(e.target.value);
  $('#izCapture').onchange = e => { if (window.dzapi && window.dzapi.clipWatch) window.dzapi.clipWatch(e.target.checked); };
  $('#izClose').onclick = () => {
    $('#izPanel').hidden = true; $('#izBody').innerHTML = ''; izEvent = null;
    if (window.dzapi && window.dzapi.clipWatch) window.dzapi.clipWatch(false);
  };

  // ---------- PERSISTENCIA ----------
  function renderPersist() {
    const vehicles = itemsArr().filter(i => i.kind === 'vehicle');
    const DAY = 86400;
    $('#vehPersist').innerHTML = vehicles.length ? vehicles.map(v => {
      if (!v.type) applySuggest(v);
      const d = Math.round(v.type.lifetime / DAY * 10) / 10;
      return `<div class="pers" data-k="${esc(key(v.name))}"><span class="nm">${esc(v.name)} ${v.isNew ? '<span class="badge new">nuevo</span>' : ''}</span>
        <input type="range" min="1" max="60" step="1" value="${esc(Math.min(60, Math.max(1, Math.round(d))))}"><span>${d} días</span></div>`;
    }).join('') + `<div class="row"><label>Todos los vehículos a <input type="number" step="any" id="allVehDays" value="45" min="1" style="width:70px"> días</label><button id="btnAllVeh">Aplicar</button></div>` :
      '<p class="muted">No hay vehículos en el proyecto. Importa tu types.xml o un PBO de vehículo.</p>';
    $$('#vehPersist .pers').forEach(row => {
      const r = $('input', row);
      r.oninput = () => { const it = S.items[row.dataset.k]; it.type.lifetime = +r.value * DAY; $('span:last-child', row).textContent = r.value + ' días'; save(); };
    });
    const b = $('#btnAllVeh');
    if (b) b.onclick = () => { const d = +$('#allVehDays').value; for (const v of vehicles) v.type.lifetime = d * DAY; save(); renderPersist(); toast('Lifetime de vehículos actualizado'); };

    $('#groupPersist').innerHTML = D.PERSIST_GROUPS.map(g => {
      const found = g.names.map(n => S.items[key(n)]).filter(Boolean);
      const cur = found.length ? Math.round(found[0].type.lifetime / DAY) : Math.round(g.def / DAY);
      return `<div class="pers" data-g="${g.id}"><span>${g.label}<br><span class="muted small">${found.length}/${g.names.length} en tu types.xml</span></span>
        <input type="range" min="1" max="60" value="${esc(cur)}"><span>${cur} días</span></div>`;
    }).join('');
    $$('#groupPersist .pers').forEach(row => {
      const g = D.PERSIST_GROUPS.find(x => x.id === row.dataset.g);
      const r = $('input', row);
      r.oninput = () => { $('span:last-child', row).textContent = r.value + ' días'; };
      r.onchange = () => {
        const found = g.names.map(n => S.items[key(n)]).filter(i => i && i.type);
        if (!found.length) { toast('Importa tu types.xml primero para cambiar estos items vanilla'); return; }
        for (const it of found) it.type.lifetime = +r.value * DAY;
        save(); toast(`${found.length} items actualizados a ${r.value} días`);
      };
    });

    $('#globals').innerHTML = D.GLOBALS.map(([n, type, def, desc]) => {
      const v = S.globals[n] ?? def;
      return `<span class="gn">${n}</span><input type="number" step="${type ? 0.01 : 1}" data-gv="${n}" value="${esc(v)}" class="${+v !== +def ? 'changed' : ''}">
        <span class="gd">${esc(desc)} · vanilla: ${def}</span>`;
    }).join('');
    $$('[data-gv]').forEach(i => i.oninput = () => {
      S.globals[i.dataset.gv] = +i.value;
      const def = D.GLOBALS.find(g => g[0] === i.dataset.gv)[2];
      i.classList.toggle('changed', +i.value !== +def); save();
    });
  }
  $('#btnGlobReset').onclick = () => { for (const [n, , v] of D.GLOBALS) S.globals[n] = v; save(); renderPersist(); };

  // ---------- EXPORTAR ----------
  const FILES = [
    ['types', 'types.xml'], ['spawn', 'cfgspawnabletypes.xml'], ['events', 'events.xml'],
    ['eventspawns', 'cfgeventspawns.xml'], ['globals', 'globals.xml']
  ];
  function buildFile(id) {
    const arr = itemsArr();
    const mode = $('input[name=typesMode]:checked').value;
    const filt = mode === 'new' ? arr.filter(i => i.isNew) : arr;
    if (id === 'types') return X.typesFile(filt);
    if (id === 'spawn') return X.spawnableFile(filt);
    const newNames = new Set(arr.filter(i => i.isNew).map(i => key(i.name)));
    const evs = mode === 'new' ? S.events.filter(e => e.children.some(c => newNames.has(key(c.type)))) : S.events;
    if (id === 'events') return X.eventsFile(evs);
    if (id === 'eventspawns') {
      if (mode !== 'new') return X.eventSpawnsFile(S.positions);
      const pos = {}; for (const e of evs) if ((S.positions[e.name] || []).length) pos[e.name] = S.positions[e.name];
      return X.eventSpawnsFile(pos);
    }
    if (id === 'globals') return X.globalsFile(S.globals, D.GLOBALS.map(g => [g[0], g[1]]));
  }
  function fileName(id) {
    const mode = $('input[name=typesMode]:checked').value;
    const base = FILES.find(f => f[0] === id)[1];
    if (mode !== 'new') return base;
    return { types: 'types_mods.xml', spawn: 'cfgspawnabletypes_mods.xml', events: 'mods_events.xml', eventspawns: 'cfgeventspawns_mods.xml', globals: 'globals.xml' }[id];
  }
  // ¿Es seguro reemplazar el archivo del servidor con este?
  function isSafe(id) {
    const mode = $('input[name=typesMode]:checked').value;
    if (mode === 'new') return id !== 'globals' || !!S.imported.globals;
    return !!({ types: S.importedTypes, spawn: S.imported.spawnable, events: S.imported.events, eventspawns: S.imported.eventspawns, globals: S.imported.globals })[id];
  }
  const UNSAFE_MSG = {
    types: 'no importaste tu types.xml: perderías TODO el loot vanilla',
    spawn: 'no importaste tu cfgspawnabletypes.xml: las armas y carros vanilla saldrían sin accesorios',
    events: 'no importaste tu events.xml: desaparecerían los carros, helis y animales vanilla',
    eventspawns: 'no importaste tu cfgeventspawns.xml: los vehículos vanilla se quedarían sin lugar donde aparecer',
    globals: 'no importaste tu globals.xml: se pondrían los valores vanilla'
  };
  function renderExport() {
    const c = ctx();
    const arr = Object.values(S.items);
    const warnItems = arr.filter(i => D.validate(i, c).length);
    const ws = [];
    if (warnItems.length) ws.push(`${warnItems.length} items tienen avisos (revisa en Types → filtro "Con avisos").`);
    const vehNoEv = arr.filter(i => i.kind === 'vehicle' && i.isNew && !c.eventChildren.has(key(i.name)));
    if (vehNoEv.length) ws.push(`Vehículos sin evento: ${vehNoEv.map(v => v.name).join(', ')}`);
    const evNoPos = S.events.filter(e => e.position === 'fixed' && e.active && /^vehicle/i.test(e.name) && !(S.positions[e.name] || []).length);
    if (evNoPos.length) ws.push(`Eventos de vehículo sin posiciones: ${evNoPos.map(e => e.name).join(', ')} (si exportas cfgeventspawns.xml completo, asegúrate de haber importado el tuyo).`);
    const unsafe = FILES.filter(([id]) => !isSafe(id)).map(([id]) => fileName(id));
    if (unsafe.length && $('input[name=typesMode]:checked').value === 'full') ws.push(`No reemplaces en el servidor: ${unsafe.join(', ')}. No importaste los originales, así que solo tendrían lo tuyo. Usa 📦 Paquete de mod (recomendado) o importa primero tus archivos del servidor.`);
    const unk = unknownNames();
    if (unk.length) ws.push(`Classnames que no están en ningún PBO importado ni en tu types.xml: ${unk.slice(0, 15).join(', ')}${unk.length > 15 ? '…' : ''}. Si no existen en el servidor, no van a salir (y dan error en el log).`);
    const md = missingDeps();
    if (md.length) ws.push(`Falta importar el mod base: ${[...new Set(md.map(d => d.needs))].join(', ')} (para detectar todas las piezas de los vehículos).`);
    $('#exportWarn').innerHTML = ws.length ? `<div class="warns">⚠ ${ws.map(esc).join('<br>⚠ ')}</div>` : '<div class="notes">✔ Todo se ve bien.</div>';
    $('#exportTabs').innerHTML = FILES.map(([id, n]) => `<button data-x="${id}" class="${id === exportCur ? 'active' : ''}">${fileName(id)}</button>`).join('');
    $$('#exportTabs button').forEach(b => b.onclick = () => { exportCur = b.dataset.x; renderExport(); });
    const txt = buildFile(exportCur);
    $('#exportPreview').textContent = txt.length > 400000 ? txt.slice(0, 400000) + '\n… (vista recortada, el archivo se guarda completo)' : txt;
    if ($('input[name=typesMode]:checked').value === 'new' && exportCur === 'types') {
      $('#exportWarn').insertAdjacentHTML('beforeend', `<div class="notes">Para usar <b>types_mods.xml</b> como archivo aparte: ponlo en una carpeta (ej. <code>db/latinos</code>) y agrega en <code>cfgeconomycore.xml</code>:<br><code>&lt;ce folder="db/latinos"&gt;&lt;file name="types_mods.xml" type="types" /&gt;&lt;/ce&gt;</code></div>`);
    }
  }
  $$('input[name=typesMode]').forEach(r => r.onchange = renderExport);
  $('#btnCopy').onclick = async () => { try { await navigator.clipboard.writeText(buildFile(exportCur)); toast('Copiado'); } catch (e) { toast('No se pudo copiar'); } };
  $('#btnSaveOne').onclick = async () => {
    if (!isSafe(exportCur)) {
      const b = await modal('⚠ Cuidado', `<p>Este <b>${esc(fileName(exportCur))}</b> solo tiene lo que está en el proyecto: ${esc(UNSAFE_MSG[exportCur])}.</p><p>No lo uses para <b>reemplazar</b> el del servidor. Para agregar tus mods sin riesgo usa <b>📦 Paquete de mod</b>.</p>`, { okText: 'Guardar igual' });
      if (!b) return;
    }
    saveFile(fileName(exportCur), buildFile(exportCur));
  };
  $('#btnSaveAll').onclick = async () => {
    const ok = FILES.filter(([id]) => isSafe(id)), skip = FILES.filter(([id]) => !isSafe(id));
    if (!ok.length) return info('Nada seguro para guardar', `<p>No importaste ningún archivo original del servidor, así que reemplazarlos borraría lo vanilla.</p><p>Usa <b>📦 Paquete de mod</b>: guarda tus items en archivos aparte que no tocan nada del servidor.</p>`);
    if (skip.length) {
      const b = await modal('Algunos archivos no se guardan', `<p>Se guardan: <b>${ok.map(([id]) => esc(fileName(id))).join(', ')}</b></p><p>Se omiten, para no borrar nada del servidor:</p><ul>${skip.map(([id]) => `<li><b>${esc(fileName(id))}</b>: ${esc(UNSAFE_MSG[id])}</li>`).join('')}</ul>`, { okText: 'Guardar los seguros' });
      if (!b) return;
    }
    const files = ok.map(([id]) => ({ name: fileName(id), content: buildFile(id) }));
    if (window.dzapi) {
      const r = await window.dzapi.saveToFolder(files);
      if (r && r.ok) toast(`Guardados ${files.length} archivos en ${r.folder}`);
      else if (r && r.error) info('Error', esc(r.error));
    } else files.forEach(f => saveFile(f.name, f.content));
  };
  $('#btnPack').onclick = () => exportPack();
  async function saveFile(name, content) {
    if (window.dzapi) {
      const r = await window.dzapi.saveFile(name, content);
      if (r && r.ok) toast('Guardado: ' + r.path);
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: 'text/xml' }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- Modal (reemplaza prompt(), que no existe en la app de escritorio) ----------
  let modalGen = 0;
  function modal(title, html, opts = {}) {
    const gen = ++modalGen;
    return new Promise(resolve => {
      const m = $('#modal');
      $('#mTitle').textContent = title;
      $('#mBody').innerHTML = html;
      $('#mOk').textContent = opts.okText || 'Aceptar';
      $('#mCancel').hidden = !!opts.noCancel;
      $('#mCancel').textContent = opts.cancelText || 'Cancelar';
      $('.mbox', m).classList.toggle('wide', !!opts.wide);
      $('.mbox', m).classList.remove('dcwide');
      m.hidden = false;
      const body = $('#mBody');
      if (opts.onOpen) opts.onOpen(body);
      const first = $('input:not([type=checkbox]):not([type=radio]),textarea', body);
      if (first) setTimeout(() => { first.focus(); if (first.select) first.select(); }, 30);
      const close = v => { m.hidden = true; document.removeEventListener('keydown', onKey); setTimeout(() => { if (modalGen === gen) { body.onchange = null; body.oninput = null; body.onclick = null; } }, 0); resolve(v); }; // si ya se abrió otro modal, no se borran sus manejadores
      const ok = () => {
        if (opts.validate) { const err = opts.validate(body); if (err) { $('#mErr').textContent = err; return; } }
        close(body);
      };
      const onKey = e => { if (e.key === 'Escape') close(null); if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); ok(); } };
      document.addEventListener('keydown', onKey);
      $('#mOk').onclick = ok;
      $('#mCancel').onclick = () => close(null);
    });
  }
  async function promptName(title, label, def, extraCheck) {
    const b = await modal(title, `<label class="mlabel">${esc(label)}<input id="mName" value="${esc(def || '')}" spellcheck="false"></label><div id="mErr" class="merr"></div>`, {
      validate: body => {
        const v = $('#mName', body).value.trim();
        if (!/^[A-Za-z0-9_]+$/.test(v)) return 'Solo letras, números y _ (sin espacios).';
        return extraCheck ? extraCheck(v) : null;
      }
    });
    return b ? $('#mName', b).value.trim() : null;
  }
  function info(title, html) { return modal(title, html, { noCancel: true, okText: 'Entendido' }); }

  // ---------- Registro de clases entre PBOs (mod base) ----------
  function registerClasses(r) {
    for (const c of r.classes || []) {
      const k = key(c.name), ex = S.classReg[k];
      S.classReg[k] = ex ? Object.assign(ex, c) : c;
    }
    for (const p of r.patches || []) S.patches[p.name] = { requiredAddons: p.requiredAddons, units: p.units };
  }
  function chainFor(name) {
    const chain = []; let cur = key(name), guard = 0;
    while (cur && guard++ < 40) {
      chain.push(cur);
      const c = S.classReg[cur];
      if (!c || !c.base) break;
      cur = key(c.base);
    }
    return chain;
  }
  function inherited(chain, field) {
    for (const k of chain) { const c = S.classReg[k]; if (c && c[field] !== undefined) return c[field]; }
    return undefined;
  }
  function relinkAll() {
    let changed = 0;
    for (const it of Object.values(S.items)) {
      if (!S.classReg[key(it.name)]) continue;
      const chain = chainFor(it.name);
      if (chain.length > (it.chain || []).length) it.chain = chain;
      for (const f of ['attachments', 'inventorySlot', 'magazines']) { const v = inherited(it.chain, f); if (v && v.length) it[f] = v; }
      if (!it.displayName) it.displayName = inherited(it.chain, 'displayName') || '';
      const sec = (S.classReg[key(it.name)] || {}).section || '';
      const nk = P.classifyChain(it.chain.slice(1).concat(it.chain[0]), sec);
      if (!it.kindManual && nk !== it.kind) { it.kind = nk; if (!it.edited) applySuggest(it); changed++; }
    }
    return changed;
  }
  function missingDeps() {
    const have = new Set(Object.keys(S.patches).map(key));
    const out = [];
    for (const [nm, p] of Object.entries(S.patches)) {
      for (const r of p.requiredAddons || []) {
        if (/^DZ_/i.test(r) || have.has(key(r))) continue;
        out.push({ mod: nm, needs: r });
      }
    }
    return out;
  }
  function renderDeps() {
    const md = missingDeps();
    $('#deps').innerHTML = md.length ? `<div class="warns">⚠ Falta el mod base: ${[...new Set(md.map(d => d.needs))].map(esc).join(', ')}<br><span class="small">Lo piden: ${md.map(d => esc(d.mod)).join(', ')}. Importa también ese PBO para que la app sepa qué piezas lleva el vehículo (ruedas, batería, puertas…).</span></div>` : '';
  }

  // ---------- Piezas de un vehículo ----------
  function findParts(v) {
    const chain = (v.chain && v.chain.length ? v.chain : [key(v.name)]).filter(c => c.length >= 4);
    const att = (v.attachments || []).map(key);
    const best = {};
    for (const p of Object.values(S.items)) {
      if (p.kind !== 'vehiclepart' || p === v) continue;
      const pk = key(p.name);
      let score = 0;
      for (const c of chain) if (pk.startsWith(c) && c.length > score) score = c.length;
      const slots = (p.inventorySlot || []).map(key);
      const slotOk = att.length && slots.some(s => att.includes(s));
      if (att.length && slots.length && !slotOk) continue;      // no cabe en este vehículo
      if (!score && !slotOk) continue;
      if (slotOk) score += 1000;
      const slotKey = slots[0] || pk.replace(chain.find(c => pk.startsWith(c)) || '', '');
      if (!best[slotKey] || best[slotKey].score < score) best[slotKey] = { p, score };
    }
    const parts = Object.values(best).map(b => b.p);
    const covered = new Set(parts.flatMap(p => (p.inventorySlot || []).map(key)));
    const missingSlots = (v.attachments || []).filter(s => !covered.has(key(s)));
    return { parts, missingSlots };
  }

  // ---------- Asistente: vehículo completo ----------
  async function openVehicleWizard(preselect) {
    const vehicles = itemsArr().filter(i => i.kind === 'vehicle');
    if (!vehicles.length) return info('Asistente de vehículos', '<p>No hay vehículos en el proyecto. Importa el PBO del vehículo en la pestaña <b>Importar</b>.</p><p class="muted">Si importaste uno y no sale aquí, ábrelo en <b>Types</b> y cambia su tipo a <b>Vehículo</b>.</p>');
    const c = ctx();
    const pre = new Set((preselect || vehicles.filter(v => v.isNew && !c.eventChildren.has(key(v.name))).map(v => v.name)).map(key));
    if (!pre.size) vehicles.forEach(v => pre.add(key(v.name)));
    const rows = vehicles.map(v => {
      const fp = findParts(v);
      return `<label class="mcheck"><input type="checkbox" data-v="${esc(v.name)}" ${pre.has(key(v.name)) ? 'checked' : ''}>
        <b>${esc(v.name)}</b> <span class="muted small">${esc(v.displayName || '')}</span>
        <span class="small">${fp.parts.length ? '🔩 ' + fp.parts.map(p => esc(p.name)).join(', ') : '<span class="muted">sin piezas detectadas</span>'}</span></label>`;
    }).join('');
    const b = await modal('🚗 Asistente: vehículo completo', `
      <p class="muted small">Crea en un paso: el <b>type</b> (no sale en casas, dura 45 días), el <b>spawnable</b> con sus piezas puestas y el <b>evento</b>. Después solo marcas dónde aparece.</p>
      <div class="mlist">${rows}</div>
      <div class="mgrid">
        <label class="mlabel">¿Cómo salen?
          <select id="wMode"><option value="one">Un solo evento: en cada posición sale uno al azar</option><option value="each">Un evento por cada vehículo</option></select></label>
        <label class="mlabel">Nombre del evento<input id="wName" spellcheck="false"></label>
        <label class="mlabel">¿Cuántos en el mapa a la vez? (por evento)<input id="wNom" type="number" step="1" min="1" value="2"></label>
      </div>
      <label class="mcheck"><input type="checkbox" id="wParts" checked> Que salgan con sus piezas puestas (spawnable)</label>
      <label class="mcheck"><input type="checkbox" id="wSpare" checked> Piezas de repuesto en el mapa (pocas, zonas industriales)</label>
      <div id="mErr" class="merr"></div>`, {
      okText: 'Crear todo',
      onOpen: body => {
        const upd = () => {
          const sel = $$('[data-v]:checked', body).map(i => i.dataset.v);
          const one = $('#wMode', body).value === 'one';
          $('#wName', body).disabled = !one;
          if (one && !$('#wName', body).dataset.touched) $('#wName', body).value = sel.length === 1 ? 'Vehicle' + sel[0] : (sel.every(n => /cessna|plane|avion|piper|cub/i.test(n)) ? 'VehicleAvionetas' : 'VehicleNuevos');
        };
        $('#wName', body).oninput = e => { e.target.dataset.touched = 1; };
        body.onchange = upd; upd();
      },
      validate: body => {
        if (!$$('[data-v]:checked', body).length) return 'Marca al menos un vehículo.';
        if ($('#wMode', body).value === 'one' && !/^[A-Za-z0-9_]+$/.test($('#wName', body).value.trim())) return 'Nombre de evento inválido (solo letras, números y _).';
        if (!(+$('#wNom', body).value >= 1)) return 'La cantidad debe ser 1 o más.';
        return null;
      }
    });
    if (!b) return;
    const sel = $$('[data-v]:checked', b).map(i => S.items[key(i.dataset.v)]);
    const mode = $('#wMode', b).value, nom = Math.round(+$('#wNom', b).value), withParts = $('#wParts', b).checked, spare = $('#wSpare', b).checked;
    const report = [];
    for (const v of sel) {
      v.kind = 'vehicle';
      if (!v.edited || !v.type) applySuggest(v);
      const fp = findParts(v);
      if (withParts) {
        const old = v.spawn || {};
        v.spawn = { damageMin: 0, damageMax: 0.3, hoarder: false, attachments: fp.parts.map(p => ({ chance: 1, items: [{ name: p.name, chance: 1 }] })), cargo: old.cargo || [] };
      }
      for (const p of fp.parts) {
        if (!p.edited || !p.type) applySuggest(p);
        if (!spare) { p.type.nominal = 0; p.type.min = 0; }
      }
      report.push(`<li><b>${esc(v.name)}</b>: ${fp.parts.length} piezas${fp.missingSlots.length ? ` · <span style="color:var(--warn)">sin pieza para: ${fp.missingSlots.map(esc).join(', ')}</span>` : ''}</li>`);
    }
    const mkChild = (n, single) => ({ type: n, min: single ? 1 : 0, max: single ? nom : 1, lootmin: 0, lootmax: 0 });
    const upsert = (name, children) => {
      let ev = S.events.find(e => e.name === name);
      if (!ev) { ev = newEvent(name, []); S.events.push(ev); }
      ev.children = children; ev.nominal = nom; ev.max = nom; ev.min = Math.max(1, Math.min(nom, 1)); ev.active = 1; ev.position = 'fixed'; ev.limit = 'mixed';
      if (!S.positions[name]) S.positions[name] = [];
      return ev;
    };
    let target;
    if (mode === 'one') target = upsert($('#wName', b).value.trim(), sel.map(v => mkChild(v.name, sel.length === 1)));
    else for (const v of sel) target = upsert('Vehicle' + v.name, [mkChild(v.name, true)]);
    save();
    selEvent = target.name;
    showTab('events');
    const np = (S.positions[target.name] || []).length;
    await info('✔ Listo', `<ul>${report.join('')}</ul>
      <p>Evento <b>${esc(target.name)}</b> creado. ${np ? `Ya tiene ${np} posiciones.` : '<b>Falta un paso:</b> marca dónde aparece con el botón verde <b>🗺️ Agregar con iZurvive</b>.'}</p>
      <p class="muted small">Pon al menos ${nom} posiciones (una por avión/carro a la vez). Si las pones en la misma pista, baja "Distance radius" a 50.</p>`);
  }

  // ---------- Paquete de mod ----------
  function leeme(n, files) {
    return [
      `COMO INSTALAR EL PAQUETE "${n}"`, '='.repeat(30), '',
      `1) Sube a  mpmissions/dayzOffline.chernarusplus/db/${n}/ :`,
      ...files.filter(f => !/cfgeventspawns|LEEME/.test(f)).map(f => '     ' + f), '',
      '2) En  mpmissions/dayzOffline.chernarusplus/cfgeconomycore.xml , antes de </economycore>, agrega:', '',
      `    <ce folder="db/${n}">`,
      `        <file name="types_${n}.xml" type="types" />`,
      `        <file name="cfgspawnabletypes_${n}.xml" type="spawnabletypes" />`,
      `        <file name="${n}_events.xml" type="events" />`,
      '    </ce>', '',
      `3) Abre  mpmissions/dayzOffline.chernarusplus/cfgeventspawns.xml  (NO esta dentro de db) y pega el contenido`,
      `   de cfgeventspawns_${n}.xml (los <event> de adentro) antes de la ultima linea </eventposdef>.`,
      '   Si ya existe un <event> con el mismo nombre, reemplazalo.', '',
      '4) Reinicia el servidor. Si un vehiculo viejo ocupa la posicion, no saldra el nuevo hasta que lo borres con admin.',
      ''
    ].join('\r\n');
  }
  async function exportPack() {
    const items = itemsArr().filter(i => i.type || i.spawn);
    const groups = {};
    for (const it of items) { const g = (it.source || 'manual').split(':')[0]; (groups[g] = groups[g] || []).push(it); }
    const gNames = Object.keys(groups).sort();
    if (!gNames.length) return info('Paquete de mod', '<p>No hay items en el proyecto.</p>');
    const b = await modal('📦 Exportar paquete de mod', `
      <p class="muted small">Guarda solo lo tuyo en archivos aparte. <b>No toca</b> los types.xml, events.xml ni cfgeventspawns.xml del servidor, así no se borra nada.</p>
      <label class="mlabel">Nombre del paquete (carpeta en db/)<input id="pName" value="${esc(S.lastPack || 'latinos')}" spellcheck="false"></label>
      <div class="mlist">${gNames.map(g => `<label class="mcheck"><input type="checkbox" data-g="${esc(g)}" ${groups[g].some(i => i.isNew) ? 'checked' : ''}> <b>${esc(g)}</b> <span class="muted small">${groups[g].length} items</span></label>`).join('')}</div>
      <div id="mErr" class="merr"></div>`, {
      okText: 'Elegir carpeta y guardar',
      validate: body => {
        if (!/^[A-Za-z0-9_]+$/.test($('#pName', body).value.trim())) return 'Nombre inválido (solo letras, números y _).';
        if (!$$('[data-g]:checked', body).length) return 'Marca al menos un origen.';
        return null;
      }
    });
    if (!b) return;
    const n = $('#pName', b).value.trim(); S.lastPack = n;
    const chosen = $$('[data-g]:checked', b).flatMap(i => groups[i.dataset.g]);
    const names = new Set(chosen.map(i => key(i.name)));
    const evs = S.events.filter(e => e.children.some(c => names.has(key(c.type))));
    const pos = {}; for (const e of evs) if ((S.positions[e.name] || []).length) pos[e.name] = S.positions[e.name];
    const spawnTxt = X.eventSpawnsFile(pos).split('\n').filter(l => !/^<\?xml|^<\/?eventposdef/.test(l)).join('\n');
    const files = [
      { name: `types_${n}.xml`, content: X.typesFile(chosen) },
      { name: `cfgspawnabletypes_${n}.xml`, content: X.spawnableFile(chosen) },
      { name: `${n}_events.xml`, content: X.eventsFile(evs) },
      { name: `cfgeventspawns_${n}.xml`, content: X.eventSpawnsFile(pos) },
    ];
    files.push({ name: `LEEME_${n}.txt`, content: leeme(n, files.map(f => f.name)) });
    save();
    if (window.dzapi) {
      const r = await window.dzapi.saveToFolder(files);
      if (r && r.ok) info('✔ Paquete guardado', `<p>${files.length} archivos en <code>${esc(r.folder)}</code>:</p><ul>${files.map(f => `<li>${esc(f.name)}</li>`).join('')}</ul><p>Sigue los pasos de <b>LEEME_${esc(n)}.txt</b>.</p>${evs.some(e => !(S.positions[e.name] || []).length) ? '<p style="color:var(--warn)">⚠ Hay eventos sin posiciones: no van a aparecer hasta que les pongas.</p>' : ''}`);
      else if (r && r.error) info('Error', esc(r.error));
    } else files.forEach(f => saveFile(f.name, f.content));
  }

  // ---------- classnames desconocidos ----------
  const VANILLA_OK = new Set([...D.VANILLA_VEHICLES, 'CivilianSedan_Black', 'CivilianSedan_Wine', 'Hatchback_02_Black', 'Hatchback_02_Blue', 'Sedan_02_Red', 'Sedan_02_Grey', 'OffroadHatchback_Blue', 'OffroadHatchback_White', 'Truck_01_Covered_Orange', 'Truck_01_Covered_Blue', 'Offroad_02', 'Boat_01_Black', 'Boat_01_Blue', ...Object.values(D.SLOT_ITEMS).flat()].map(key));
  function unknownNames() {
    const out = new Set();
    const known = n => S.items[key(n)] || VANILLA_OK.has(key(n));
    for (const e of S.events) for (const c of e.children) if (c.type && !known(c.type)) out.add(c.type);
    for (const it of Object.values(S.items)) if (it.spawn) for (const g of [...it.spawn.attachments, ...it.spawn.cargo]) for (const i of g.items || []) if (i.name && !known(i.name)) out.add(i.name);
    return [...out];
  }

  // ---------- Asistente de exportación (3 pasos) ----------
  function patchEconomy(text, entries) {
    const has = n => new RegExp('<file[^>]*name\\s*=\\s*"' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"', 'i').test(text);
    const missing = entries.filter(e => !has(e.name));
    if (!missing.length) return { text, added: [] };
    const lines = missing.map(e => `        <file name="${e.name}" type="${e.type}" />`).join('\n');
    const m = /<ce\s+folder\s*=\s*"db"\s*>/i.exec(text);
    let out;
    if (m) {
      const close = text.indexOf('</ce>', m.index);
      const ls = text.lastIndexOf('\n', close) + 1;
      out = text.slice(0, ls) + lines + '\n' + text.slice(ls);
    } else {
      const end = text.lastIndexOf('</economycore>');
      out = text.slice(0, end) + `    <ce folder="db">\n${lines}\n    </ce>\n` + text.slice(end);
    }
    return { text: out, added: missing, addedText: lines };
  }
  function patchSpawns(text, posMap) {
    let out = text; const changes = []; let addedText = '', removedText = '';
    for (const [name, list] of Object.entries(posMap)) {
      const nm = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const reBlock = new RegExp('[ \\t]*<event\\s+name\\s*=\\s*"' + nm + '"\\s*>[\\s\\S]*?</event>[ \\t]*\\r?\\n?', 'i');
      const reSelf = new RegExp('[ \\t]*<event\\s+name\\s*=\\s*"' + nm + '"\\s*/>[ \\t]*\\r?\\n?', 'i');
      let existed = false, old = '';
      const mb = reBlock.exec(out) || reSelf.exec(out);
      if (mb) { old = mb[0]; out = out.replace(old, ''); existed = true; removedText += old.replace(/\s+$/, '') + '\n'; }
      const block = `\t<event name="${name}">\n` + list.map(p => `\t\t<pos x="${(+p.x).toFixed(3)}" z="${(+p.z).toFixed(3)}" a="${(+(p.a || 0)).toFixed(2)}" />`).join('\n') + `\n\t</event>\n`;
      const end = out.lastIndexOf('</eventposdef>');
      out = out.slice(0, end) + block + out.slice(end);
      addedText += block;
      changes.push({ name, existed, count: list.length });
    }
    return { text: out, changes, addedText, removedText };
  }
  function xmlError(text) {
    const doc = new DOMParser().parseFromString(text.replace(/^\uFEFF/, ''), 'application/xml');
    const e = doc.getElementsByTagName('parsererror')[0];
    return e ? e.textContent.split('\n')[0] : null;
  }
  function stemName(s) { return String(s).replace(/\.(pbo|xml|cpp|bin)$/i, '').replace(/[^A-Za-z0-9_]/g, '_') || 'mods'; }

  async function exportWizard() {
    if (!window.dzapi || !window.dzapi.pickMission) return info('Exportar', '<p>Exportar al servidor necesita la app de escritorio.</p>');
    const items = itemsArr().filter(i => i.type || i.spawn);
    const groups = {};
    for (const it of items) { const g = (it.source || 'manual').split(':')[0]; (groups[g] = groups[g] || []).push(it); }
    const gNames = Object.keys(groups).sort();
    if (!gNames.length && !(S.events || []).length) return info('Exportar', '<p>No hay nada para exportar. Importa un PBO o crea un evento primero.</p>');
    const mis = await getMission('🚀 Exportar');
    if (!mis) return;
    const dbHas = new Set((mis.dbList || []).map(key));
    const evOf = list => { const ns = new Set(list.map(i => key(i.name))); return S.events.filter(e => e.children.some(c => ns.has(key(c.type)))); };
    const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rmEcoFile = (text, name) => {
      const re = new RegExp('[ \\t]*<file[^>]*name\\s*=\\s*"' + reEsc(name) + '"[^>]*/>[ \\t]*\\r?\\n?', 'i');
      const mm = re.exec(text); if (!mm) return { text, line: '' };
      let t = text.replace(mm[0], '');
      t = t.replace(/[ \t]*<ce\s+folder\s*=\s*"[^"]*"\s*>\s*<\/ce>[ \t]*\r?\n?/gi, '');
      return { text: t, line: mm[0].replace(/\s+$/, '') };
    };
    const rmSpawn = (text, name) => {
      const nm = reEsc(name);
      const re = new RegExp('[ \\t]*<event\\s+name\\s*=\\s*"' + nm + '"\\s*>[\\s\\S]*?</event>[ \\t]*\\r?\\n?|[ \\t]*<event\\s+name\\s*=\\s*"' + nm + '"\\s*/>[ \\t]*\\r?\\n?', 'i');
      const mm = re.exec(text); if (!mm) return { text, block: '' };
      return { text: text.replace(mm[0], ''), block: mm[0].replace(/\s+$/, '') };
    };
    // nombre sugerido: el que ya usó este trabajo, o uno que ya exista en db con estos items
    let suggested = S.lastPack || '';
    const cleanOff = new Set(), cleanOn = new Set(); // lo que el usuario desmarcó / marcó
    let plan = null;

    // types y spawnable que ya existen en tu misión (en archivos que no son vanilla): no se vuelven a subir
    const have = { types: {}, spawn: {} };
    {
      const mf = DIAG.missionFiles(mis), lo = DIAG.loadOrder(mf['cfgeconomycore.xml']);
      const idx = (rels, skip, tag) => { const o = {}; for (const rel of rels) { if (key(rel) === skip || !mf[rel]) continue; for (const m of mf[rel].matchAll(new RegExp('<' + tag + '\\s+name\\s*=\\s*"([^"]+)"', 'gi'))) (o[key(m[1])] = o[key(m[1])] || []).push(rel); } return o; };
      have.types = idx(lo.types, 'db/types.xml', 'type');
      have.spawn = idx(lo.spawnabletypes, 'cfgspawnabletypes.xml', 'type');
    }
    let incDup = false;
    const xProto = DIAG.protoSummary(mis.proto) || getProto();
    function compute(selG, fn, selE) {
      const chosen = selG.flatMap(g => groups[g]);
      const mineF = new Set([fn.types, fn.spawn, ...((S.manifest && S.manifest.files) || [])].filter(Boolean).map(f => 'db/' + key(f)));
      const elsewhere = (ix, n) => (ix[key(n)] || []).filter(r => !mineF.has(key(r)));
      const skipped = new Map();
      // los eventos se eligen aparte: se puede subir solo un evento aunque sus types ya estén en el servidor
      const evs = (S.events || []).filter(e => selE.includes(e.name));
      const writes = [], cards = [], warns = [];
      let withType = chosen.filter(i => i.type && !i.skipExport), withSpawn = chosen.filter(i => i.spawn && !i.skipExport);
      for (const i of chosen) if (i.skipExport) skipped.set(i.name, 'marcado como "ya lo tengo"');
      // se detectan siempre; solo se dejan fuera si no marcaste "subirlos igual"
      withType = withType.filter(i => { const e = elsewhere(have.types, i.name); if (e.length) { skipped.set(i.name, e[0]); return incDup; } return true; });
      withSpawn = withSpawn.filter(i => { const e = elsewhere(have.spawn, i.name); if (e.length) { if (!skipped.has(i.name)) skipped.set(i.name, e[0]); return incDup; } return true; });
      const ecoEntries = [], ourFiles = [];
      const addDb = (fname, content, type) => {
        ourFiles.push(fname);
        if (type) ecoEntries.push({ name: fname, type });
        const rep = dbHas.has(key(fname));
        const origName = Object.keys(mis.dbFiles || {}).find(n => key(n) === key(fname));
        if (origName && mis.dbFiles[origName] === content) { cards.push(`<div class="chg"><div class="hd">📄 <b>db/${esc(fname)}</b> <span class="muted small">sin cambios</span></div></div>`); return; }
        writes.push({ rel: 'db/' + fname, content });
        cards.push(`<details class="chg"><summary>📄 <b>db/${esc(fname)}</b> ${rep ? '<span class="tag-rep">se reemplaza</span>' : '<span class="tag-new">nuevo</span>'}</summary><pre class="full">${esc(content)}</pre></details>`);
      };
      if (withType.length && fn.types) addDb(fn.types, X.typesFile(withType), 'types');
      if (withSpawn.length && fn.spawn) addDb(fn.spawn, X.spawnableFile(withSpawn), 'spawnabletypes');
      if (evs.length && fn.events) addDb(fn.events, X.eventsFile(evs), 'events');
      // restos
      const ourNames = new Set(ourFiles.map(key)); // archivos de este trabajo (cambien o no)
      const man = S.manifest || { files: [], events: [] };
      const found = [];
      const formNames = [fn.types, fn.spawn, fn.events].filter(Boolean).map(key);
      for (const f of man.files || []) if (!ourNames.has(key(f)) && !formNames.includes(key(f)) && dbHas.has(key(f))) found.push({ id: 'f:' + f, kind: 'oldfile', name: f, label: `Archivo viejo de este trabajo: <b>db/${esc(f)}</b> → se renombra a .bak y se quita de cfgeconomycore` });
      const evNames = new Set(evs.map(e => key(e.name)));
      for (const e of man.events || []) if (!evNames.has(key(e))) found.push({ id: 'e:' + e, kind: 'oldevent', name: e, label: `Evento que ya no está en este trabajo: <b>${esc(e)}</b> → se quitan sus posiciones` });
      for (const r of mis.missingRefs || []) if (!ourNames.has(key(r.name))) found.push({ id: 'm:' + r.folder + '/' + r.name, kind: 'missingref', name: r.name, label: `cfgeconomycore carga <b>${esc(r.folder + '/' + r.name)}</b> pero no existe → se quita la línea` });
      const defined = new Set(evs.map(e => key(e.name))); let sawEvents = false;
      // eventos definidos en CUALQUIER archivo de la misión (db y otras carpetas que carga cfgeconomycore)
      const allFiles = DIAG.missionFiles(mis);
      for (const [f, txt] of Object.entries(allFiles)) {
        if (!/<events[\s>]/.test(txt || '') || ourNames.has(key(f.replace(/^db\//i, '')))) continue;
        sawEvents = true;
        for (const mm of txt.matchAll(/<event\s+name\s*=\s*"([^"]+)"/gi)) defined.add(key(mm[1]));
      }
      // si falta algún archivo que carga cfgeconomycore, no se puede saber qué eventos existen: no se ofrece borrar posiciones
      const unsure = (mis.missingRefs || []).length > 0;
      if (sawEvents && !unsure && mis.eventspawns) for (const mm of mis.eventspawns.matchAll(/<event\s+name\s*=\s*"([^"]+)"\s*>/gi)) {
        if (!defined.has(key(mm[1])) && !found.some(x => key(x.name) === key(mm[1]))) found.push({ id: 's:' + mm[1], kind: 'orphanspawn', defOff: true, name: mm[1], label: `Posiciones de <b>${esc(mm[1])}</b>: no encontré ese evento en ningún archivo → se quitan (márcalo solo si estás seguro)` });
      }
      // duplicados en otros archivos de db
      const tN = new Set(withType.map(i => key(i.name))), eN = new Set(evs.map(e => key(e.name))), sN = new Set(withSpawn.map(i => key(i.name)));
      const dupT = [], dupE = [];
      for (const [f, txt] of Object.entries(mis.dbFiles || {})) {
        if (ourNames.has(key(f))) continue;
        if (/<types[\s>]/.test(txt)) for (const mm of txt.matchAll(/<type\s+name\s*=\s*"([^"]+)"/gi)) if (tN.has(key(mm[1]))) dupT.push([mm[1], f]);
        if (/<events[\s>]/.test(txt)) for (const mm of txt.matchAll(/<event\s+name\s*=\s*"([^"]+)"/gi)) if (eN.has(key(mm[1]))) dupE.push([mm[1], f]);
        if (/<spawnabletypes[\s>]/.test(txt)) for (const mm of txt.matchAll(/<type\s+name\s*=\s*"([^"]+)"/gi)) if (sN.has(key(mm[1]))) dupT.push([mm[1], f]);
      }
      const dupFiles = [...new Set([...dupT, ...dupE].map(x => x[1]))];
      for (const f of dupFiles) if (!/^(types|events|cfgspawnabletypes)\.xml$/i.test(f) && !found.some(x => x.id === 'f:' + f)) found.push({ id: 'd:' + f, kind: 'dupfile', name: f, defOff: true, label: `<b>db/${esc(f)}</b> tiene los mismos items/eventos que vas a subir → quitarlo (queda .bak) y su línea en cfgeconomycore` });
      let ecoBase = mis.economycore, spBase = mis.eventspawns, ecoRemoved = '', spRemoved = '';
      const isOn = f => f.defOff ? cleanOn.has(f.id) : !cleanOff.has(f.id);
      const removing = new Set();
      for (const f of found) {
        if (!isOn(f)) continue;
        if (f.kind === 'oldfile' || f.kind === 'dupfile') removing.add(key(f.name));
        if (f.kind === 'oldfile' || f.kind === 'missingref' || f.kind === 'dupfile') { const r1 = rmEcoFile(ecoBase, f.name); ecoBase = r1.text; if (r1.line) ecoRemoved += r1.line + '\n'; }
        if (f.kind === 'oldfile' || f.kind === 'dupfile') { writes.push({ rel: 'db/' + f.name, remove: true }); cards.push(`<div class="chg"><div class="hd">🗑️ <b>db/${esc(f.name)}</b> <span class="tag-rep">se quita (queda .bak)</span></div></div>`); }
        if ((f.kind === 'oldevent' || f.kind === 'orphanspawn') && spBase) { const r2 = rmSpawn(spBase, f.name); spBase = r2.text; if (r2.block) spRemoved += r2.block + '\n'; }
      }
      // economycore
      const eco = patchEconomy(ecoBase, ecoEntries);
      if (eco.added.length || ecoRemoved) {
        const err = xmlError(eco.text); if (err) warns.push('cfgeconomycore.xml quedaría inválido: ' + esc(err));
        writes.push({ rel: 'cfgeconomycore.xml', content: eco.text });
        cards.push(`<details class="chg" open><summary>⚙️ <b>cfgeconomycore.xml</b> <span class="tag-mod">se modifica</span></summary><pre class="diff">${ecoRemoved ? `<span class="del">${esc(ecoRemoved)}</span>` : ''}${eco.added.length ? `<span class="add">${esc(eco.addedText)}</span>` : ''}</pre></details>`);
      }
      // eventspawns
      const posMap = {}; for (const e of evs) if ((S.positions[e.name] || []).length) posMap[e.name] = S.positions[e.name];
      for (const e of evs) {
        const np = (S.positions[e.name] || []).length;
        if (e.active && e.position === 'fixed' && !np) warns.push(`<b>${esc(e.name)}</b> no tiene posiciones: no va a aparecer (agrégalas en Eventos).`);
        else if (np && e.nominal > np) warns.push(`<b>${esc(e.name)}</b>: nominal ${esc(e.nominal)} pero ${np} posición(es); saldrán máximo ${np}.`);
        if (!e.children.some(c => c.type)) warns.push(`<b>${esc(e.name)}</b> no tiene ningún modelo en <i>Children</i>: no va a salir nada. Agrégale el vehículo en Eventos.`);
        if (!/^(Vehicle|Static|Item|Loot|Animal|Infected|Ambient|Trajectory)/.test(e.name)) warns.push(`<b>${esc(e.name)}</b>: el nombre debería empezar con <b>Vehicle</b> (ej. Vehicle${esc(e.name)}). DayZ reconoce el tipo de evento por cómo empieza el nombre.`);
      }
      if ((Object.keys(posMap).length || spRemoved) && spBase != null) {
        const sp = patchSpawns(spBase, posMap);
        const err = xmlError(sp.text); if (err) warns.push('cfgeventspawns.xml quedaría inválido: ' + esc(err));
        if (sp.text === mis.eventspawns) cards.push(`<div class="chg"><div class="hd">📍 <b>cfgeventspawns.xml</b> <span class="muted small">sin cambios (las posiciones ya están)</span></div></div>`);
        else {
        writes.push({ rel: 'cfgeventspawns.xml', content: sp.text });
        const del = spRemoved + (sp.removedText || '');
        cards.push(`<details class="chg" open><summary>📍 <b>cfgeventspawns.xml</b> <span class="tag-mod">se modifica</span></summary><pre class="diff">${del ? `<span class="del">${esc(del)}</span>` : ''}${sp.addedText ? `<span class="add">${esc(sp.addedText)}</span>` : ''}</pre></details>`);
        }
      } else if (Object.keys(posMap).length) warns.push('No encontré cfgeventspawns.xml: no puedo poner las posiciones.');
      const leftT = dupT.filter(x => !removing.has(key(x[1]))), leftE = dupE.filter(x => !removing.has(key(x[1])));
      if (leftT.length || leftE.length) {
        const lf = [...new Set([...leftT, ...leftE].map(x => x[1]))];
        warns.push(`Quedarían <b>repetidos</b> con ${lf.map(f => `<b>db/${esc(f)}</b>`).join(', ')} (${[...leftT, ...leftE].slice(0, 5).map(x => esc(x[0])).join(', ')}${leftT.length + leftE.length > 5 ? '…' : ''}). Ponle a tu archivo ese mismo nombre para reemplazarlo, o márcalo en 🧹 Restos para quitarlo.`);
      }
      const blocking = warns.some(w => /inválido/.test(w));
      // resumen en una frase
      const nPos = evs.reduce((a, e) => a + (S.positions[e.name] || []).length, 0);
      const removedL = found.filter(isOn).map(f => f.name);
      const parts = [];
      if (withType.length) parts.push(`${withType.length} type(s)`);
      if (withSpawn.length) parts.push(`${withSpawn.length} spawnable`);
      if (evs.length) parts.push(`${evs.length} evento(s) con ${nPos} posición(es)`);
      const summary = writes.length ? `📝 <b>Vas a agregar:</b> ${parts.join(', ') || 'cambios en la configuración'}. <b>Se quita:</b> ${removedL.length ? removedL.map(esc).join(', ') : 'nada'}.` : '';
      // items que así no van a salir
      const risky = withType.map(i => ({ i, rs: DIAG.spawnRisk(i.type, { proto: xProto, map: S.map }).filter(r => r.sev === 'err') })).filter(x => x.rs.length);
      return { risky, writes, cards, warns, found, blocking, evs, dupFiles, summary, skipped: [...skipped], use: { types: withType.length > 0, spawn: withSpawn.length > 0, events: evs.length > 0 } };
    }

    const b = await modal('🚀 Exportar a mi servidor', `
      <p class="small">Carpeta: <code>${esc(mis.dir)}</code></p>
      <div class="xgrid">
        <div>
          <h3>¿Qué subir?</h3>
          ${gNames.length ? '<div class="muted small">Types y spawnable de:</div>' : ''}
          <div class="mlist" id="xpGroups">${gNames.map(g => `<label class="mcheck"><input type="checkbox" data-g="${esc(g)}" ${groups[g].some(i => i.isNew) ? 'checked' : ''}> <b>${esc(stemName(g))}</b> <span class="muted small">${groups[g].length} items</span></label>`).join('')}</div>
          ${(S.events || []).length ? `<div class="muted small" style="margin-top:6px">Eventos (vehículos y sus posiciones):</div><div class="mlist" id="xpEvents">${S.events.map(e => `<label class="mcheck"><input type="checkbox" data-e="${esc(e.name)}" checked> 🚗 <b>${esc(e.name)}</b> <span class="muted small">${e.children.length} modelo(s)</span></label>`).join('')}</div>` : ''}
          <h3 class="xfnames">Nombres de los archivos</h3>
          <label class="mlabel">Types<input id="xfTypes" spellcheck="false"></label>
          <label class="mlabel">Spawnable<input id="xfSpawn" spellcheck="false"></label>
          <label class="mlabel">Eventos<input id="xfEvents" spellcheck="false"></label>
          <p class="muted small xfnames">Ponles el nombre que quieras (terminado en .xml). Si ya existe un archivo con ese nombre en db, se reemplaza.</p>
          <div id="xpClean"></div>
        </div>
        <div>
          <h3>Qué va a cambiar</h3>
          <div id="xpWarn"></div>
          <div id="xpChanges"></div>
          <p class="muted small">Verde = se agrega · Rojo = se quita. Todo lo que se reemplaza queda guardado como .bak.</p>
        </div>
      </div>
      <div id="mErr" class="merr"></div>`, {
      okText: '💾 Guardar', wide: true,
      onOpen: body => {
        const F = { types: $('#xfTypes', body), spawn: $('#xfSpawn', body), events: $('#xfEvents', body) };
        const selG = () => $$('#xpGroups [data-g]:checked', body).map(i => i.dataset.g);
        const selE = () => $$('#xpEvents [data-e]:checked', body).map(i => i.dataset.e);
        // nombres iniciales: los de la última exportación de ESTE trabajo; si no, según lo elegido
        const prev = (S.manifest && S.manifest.files) || [];
        const pick = (re) => prev.find(f => re.test(f));
        const base = () => { const sg = selG(); return stemName(S.jobName || (sg.length === 1 ? sg[0] : 'Mods')); };
        const defaults = () => ({ types: prev.find(f => /types/i.test(f) && !/spawnable/i.test(f)) || `types_${base()}.xml`, spawn: pick(/spawnable/i) || `cfgspawnabletypes_${base()}.xml`, events: pick(/event/i) || `${base()}_events.xml` });
        const fill = () => { const d = defaults(); for (const k in F) if (!F[k].dataset.touched) F[k].value = d[k] || ''; };
        const names = () => { const o = {}; for (const k in F) { const v = F[k].value.trim(); o[k] = /^[A-Za-z0-9_.\-]+\.xml$/i.test(v) ? v : ''; } return o; };
        const render = () => {
          plan = compute(selG(), names(), selE());
          $('#xpClean', body).innerHTML = plan.found.length ? `<h3>🧹 Restos para limpiar</h3><div class="mlist">${plan.found.map(f => `<label class="mcheck"><input type="checkbox" data-c="${esc(f.id)}" ${(f.defOff ? cleanOn.has(f.id) : !cleanOff.has(f.id)) ? 'checked' : ''}> <span class="small">${f.label}</span></label>`).join('')}</div>` : '<p class="muted small">🧹 No encontré restos viejos.</p>';
          for (const k in F) { const lab = F[k].closest('label'); if (lab) lab.style.display = plan.use[k] ? '' : 'none'; }
          const anyF = Object.values(plan.use).some(Boolean);
          $$('.xfnames', body).forEach(x => { x.style.display = anyF ? '' : 'none'; });
          const sk = plan.skipped.length ? `<div class="notes">ℹ️ <b>Ya los tienes en tu servidor</b>${incDup ? ' (los vas a subir igual)' : ', no los subo de nuevo'}: ${plan.skipped.slice(0, 8).map(([n, f]) => `${esc(n)} <span class="muted small">(${esc(f)})</span>`).join(', ')}${plan.skipped.length > 8 ? '…' : ''}<label class="mcheck" style="margin-top:4px"><input type="checkbox" id="xpIncDup" ${incDup ? 'checked' : ''}> Subirlos igual (quedarían repetidos)</label></div>` : '';
          const rk = plan.risky.length ? `<div class="risk">⛔ <b>${plan.risky.length === 1 ? 'Este item no va a salir' : `Estos ${plan.risky.length} items no van a salir`} así:</b><ul>${plan.risky.map(x => `<li><b>${esc(x.i.name)}</b>: ${esc(x.rs[0].msg)}${x.rs[0].fixes[0] ? ` <span class="muted small">→ ${esc(x.rs[0].fixes[0].label)}</span>` : ''}</li>`).join('')}</ul>${plan.risky.some(x => x.rs[0].fixes.length) ? '<button id="xpRiskFix">🛠 Arreglarlos como se recomienda</button> <span class="muted small">Puedes subir igual si quieres.</span>' : ''}</div>` : '';
          $('#xpWarn', body).innerHTML = (plan.summary ? `<div class="xsum">${plan.summary}</div>` : '') + rk + sk + (plan.warns.length ? `<div class="warns">⚠ ${plan.warns.join('<br>⚠ ')}</div>` : (plan.writes.length ? '<div class="notes">✔ Todo se ve bien.</div>' : '<div class="notes">✔ Tu misión ya tiene todo esto. No hay nada que guardar.</div>'));
          $('#xpChanges', body).innerHTML = plan.cards.join('') || '<p class="muted">Nada que guardar.</p>';
        };
        body.onclick = e => {
          if (e.target.id !== 'xpRiskFix') return;
          for (const x of plan.risky) { const f = x.rs[0].fixes[0]; if (f) { DIAG.applyRiskFix(x.i.type, f.id); x.i.edited = true; } }
          save(); toast('Arreglado'); render();
        };
        for (const k in F) F[k].oninput = () => { F[k].dataset.touched = 1; F[k].classList.toggle('bad', !!F[k].value.trim() && !/^[A-Za-z0-9_.\-]+\.xml$/i.test(F[k].value.trim())); render(); };
        body.onchange = e => {
          if (e.target.type !== 'checkbox') return; // los nombres ya se actualizan al escribir
          if (e.target.id === 'xpIncDup') incDup = e.target.checked;
          if (e.target.dataset.c !== undefined) { const id = e.target.dataset.c; if (e.target.checked) { cleanOff.delete(id); cleanOn.add(id); } else { cleanOff.add(id); cleanOn.delete(id); } }
          if (e.target.dataset.g !== undefined) fill();
          render();
        };
        fill(); render();
      },
      validate: () => {
        if (!plan || !plan.writes.length) return 'Tu misión ya está al día: no hay nada que guardar.';
        const bad = ['#xfTypes', '#xfSpawn', '#xfEvents'].map(id => $(id)).filter(i => i.value.trim() && !/^[A-Za-z0-9_.\-]+\.xml$/i.test(i.value.trim()));
        if (bad.length) return 'Los nombres deben terminar en .xml y no llevar espacios ni acentos.';
        const vals = ['#xfTypes', '#xfSpawn', '#xfEvents'].map(id => key($(id).value.trim())).filter(Boolean);
        if (new Set(vals).size !== vals.length) return 'Dos archivos tienen el mismo nombre.';
        if (vals.some(v => ['types.xml', 'events.xml', 'globals.xml', 'economy.xml', 'messages.xml'].includes(v))) return 'Ese nombre es de un archivo vanilla del servidor; usa otro (ej. types_Avionetas.xml).';
        if (plan.blocking) return 'Un archivo quedaría inválido. No se guardó nada.';
        return null;
      }
    });
    if (!b || !plan) return;
    const r = await window.dzapi.applyMission(mis.dir, plan.writes);
    if (r.ok) S.manifest = { files: plan.writes.filter(w => !w.remove && w.rel.startsWith('db/')).map(w => w.rel.slice(3)), events: plan.evs.map(e => e.name), dir: mis.dir };
    save();
    if (!r.ok) return info('Error al guardar', `<p>${esc(r.error)}</p><p>Se alcanzaron a guardar: ${r.done.map(esc).join(', ') || 'nada'}.</p>`);
    const up = r.done.filter(f => !plan.writes.find(w => w.rel === f && w.remove));
    const rm = plan.writes.filter(w => w.remove).map(w => w.rel);
    if (mis.fromServer) { ANN = [{ t: 'nov', text: `${(S.jobName || 'Mod nuevo').replace(/^Sin type /, '')}: nuevo en el servidor.` }]; return pushToServer(mis, up, rm, `Exportar: ${S.jobName || 'trabajo'}`); }
    await info('✔ Guardado', `<p><b>Sube a tu servidor</b> (dentro de <code>mpmissions/dayzOffline.chernarusplus/</code>):</p>
      <ul>${up.map(f => `<li><code>${esc(f)}</code></li>`).join('')}</ul>
      ${rm.length ? `<p><b>Borra en el servidor</b> (ya no se usan):</p><ul>${rm.map(f => `<li><code>${esc(f)}</code></li>`).join('')}</ul>` : ''}
      <p>Después reinicia el servidor.</p><p class="muted small">Respaldos en tu carpeta: ${r.backups.length} archivo(s) .bak (no los subas).</p>`);
  }
  $('#btnExportWizard').onclick = () => exportWizard();

  // ---------- proyecto ----------
  $('#btnSaveProj').onclick = () => saveFile('proyecto_latinos.dzproj', JSON.stringify(S, null, 1));
  $('#btnLoadProj').onclick = () => $('#projFile').click();
  $('#projFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const o = JSON.parse(await f.text()); const jn = S.jobName; S = Object.assign(blank(), o); S.jobName = jn; $('#mapSel').value = S.map; save(); showTab('import'); toast('Proyecto cargado'); }
    catch (err) { alert(tt('Archivo de proyecto inválido')); }
    e.target.value = '';
  };
  $('#mapSel').onchange = e => { S.map = e.target.value; save(); const a = $('#tabs button.active'); showTab(a.dataset.tab); };

  // ---------- trabajos: botones ----------
  $('#jobSel').onchange = e => switchJob(e.target.value);
  $('#jobNew').onclick = async () => {
    const nm = await promptJobName('Nuevo trabajo', 'Nombre del trabajo (ej. Avionetas, Kar98k, Humvee):', '');
    if (!nm) return;
    const id = 'j' + Date.now();
    jobs.list.push({ id, name: nm, updated: Date.now() }); saveJobs();
    switchJob(id); toast('Trabajo nuevo, empieza vacío');
  };
  $('#jobRen').onclick = async () => {
    const j = jobs.list.find(x => x.id === jobs.current);
    const nm = await promptJobName('Renombrar trabajo', 'Nuevo nombre:', j.name);
    if (!nm) return; j.name = nm; S.jobName = nm; saveJobs(); renderJobs();
  };
  $('#jobDel').onclick = async () => {
    const j = jobs.list.find(x => x.id === jobs.current);
    const b = await modal('Borrar trabajo', `<p>¿Borrar el trabajo <b>${esc(j.name)}</b>? Se pierde lo que tiene en la app (no toca nada de tu servidor).</p><p class="muted small">Si quieres guardarlo antes, usa 💾 Proyecto.</p>`, { okText: 'Borrar' });
    if (!b) return;
    localStorage.removeItem(jobKey(j.id));
    jobs.list = jobs.list.filter(x => x.id !== j.id);
    if (!jobs.list.length) { const id = 'j' + Date.now(); jobs.list.push({ id, name: 'Mi trabajo', updated: Date.now() }); }
    jobs.current = jobs.list[0].id; saveJobs(); loadCurrentJob(); renderJobs(); $('#mapSel').value = S.map; showTab('home');
  };
  async function promptJobName(title, label, def) {
    const b = await modal(title, `<label class="mlabel">${esc(label)}<input id="mName" value="${esc(def || '')}" spellcheck="false" maxlength="40"></label><div id="mErr" class="merr"></div>`, {
      validate: body => { const v = $('#mName', body).value.trim(); if (!v) return 'Escribe un nombre.'; if (jobs.list.some(j => j.name.toLowerCase() === v.toLowerCase() && j.name !== def)) return 'Ya hay un trabajo con ese nombre.'; return null; }
    });
    return b ? $('#mName', b).value.trim() : null;
  }

  // ---------- servidor (FTP) ----------
  let srv = null;
  const hasSrvApi = () => !!(window.dzapi && window.dzapi.srvGet);
  async function loadSrv() { if (hasSrvApi()) srv = await window.dzapi.srvGet(); return srv; }
  const srvReady = () => !!(srv && srv.host && srv.user && srv.hasPass && srv.missionPath);
  function busy(msg) {
    const m = $('#modal'); $('#mTitle').textContent = '⏳ Un momento'; $('#mBody').innerHTML = `<p>${esc(msg)}</p><p id="busyP" class="muted small"></p>`;
    if (window.dzapi && window.dzapi.onProgress) window.dzapi.onProgress(p => { const el = $('#busyP'); if (el) el.textContent = `${p.n} de ${p.t} archivos · ${p.rel}`; });
    $('#mOk').hidden = true; $('#mCancel').hidden = true; m.hidden = false;
    return () => { m.hidden = true; $('#mOk').hidden = false; };
  }
  async function withBusy(msg, fn) { const done = busy(msg); try { return await fn(); } finally { done(); } }
  function fillServerForm(c, withStatus) {
    $('#sHost').value = c.host || ''; $('#sPort').value = c.port || 22; $('#sUser').value = c.user || '';
    $('#sSecure').value = c.secure || 'sftp';
    $('#sForgetKey').hidden = !c.hostKey; $('#sKeyInfo').textContent = c.hostKey ? 'Huella guardada: ' + c.hostKey + '…' : '';
    $('#sMission').value = c.missionPath || ''; $('#sLogs').value = c.logsPath || '';
    $('#sPass').value = ''; $('#sPass').placeholder = c.hasPass ? '•••••• (guardada)' : 'contraseña';
    if (withStatus) srvStatus();
  }
  function renderServer() {
    if (!hasSrvApi()) { $('#sStatus').textContent = 'Esto funciona en la app de escritorio.'; return; }
    loadSrv().then(c => fillServerForm(c, true));
  }
  function srvStatus(txt, ok) {
    const el = $('#sStatus');
    if (txt) { el.textContent = txt; el.style.color = ok === false ? '#f09a95' : ok ? '#9be37a' : ''; return; }
    el.textContent = srvReady() ? '✔ Configurado' : 'Falta configurar'; el.style.color = srvReady() ? '#9be37a' : '';
  }
  async function srvSaveForm(extra = {}) {
    const c = { host: $('#sHost').value, port: $('#sPort').value, user: $('#sUser').value, secure: $('#sSecure').value, missionPath: $('#sMission').value, logsPath: $('#sLogs').value, password: $('#sPass').value };
    await window.dzapi.srvSet(Object.assign(c, extra));
    $('#sPass').value = '';
    fillServerForm(await loadSrv(), false);
  }
  $('#sSave').onclick = async () => {
    await srvSaveForm();
    if (!srv.host || !srv.user || !srv.hasPass) return srvStatus('Escribe host, usuario y contraseña.', false);
    const r = await withBusy('Conectando a tu servidor…', () => window.dzapi.srvTest());
    await loadSrv(); $('#sForgetKey').hidden = !srv.hostKey; $('#sKeyInfo').textContent = srv.hostKey ? 'Huella guardada: ' + srv.hostKey + '…' : '';
    if (!r.ok) return srvStatus('✖ ' + r.error, false);
    if (!srv.missionPath || !srv.logsPath || !r.mission) { srvStatus('✔ Conectó. Ahora busco las carpetas…', true); return $('#sFind').onclick(); }
    srvStatus(`✔ Conectó. Misión: ${r.mission ? 'encontrada' : '✖ no está cfgeconomycore.xml ahí'} · Logs: ${r.logs ? 'encontrados' : '✖ no hay .RPT ahí'}`, r.mission);
  };
  $('#sFind').onclick = async () => {
    await srvSaveForm();
    const r = await withBusy('Buscando tu misión y tus logs en el servidor (puede tardar un poco)…', () => window.dzapi.srvDiscover());
    if (!r.ok) return srvStatus('✖ ' + r.error, false);
    if (!r.missions.length) return srvStatus('No encontré cfgeconomycore.xml. Escribe la carpeta de la misión a mano.', false);
    const pick = async (title, list, cur) => {
      if (list.length === 1) return list[0];
      const b = await modal(title, `<div class="mlist">${list.map((m, i) => `<label class="mcheck"><input type="radio" name="pk" value="${esc(i)}" ${m === cur || (!cur && i === 0) ? 'checked' : ''}> <code>${esc(m)}</code></label>`).join('')}</div>`);
      return b ? list[+$('input[name=pk]:checked', b).value] : null;
    };
    const mp = await pick('¿Cuál es tu misión?', r.missions.filter(m => /chernarus/i.test(m)).concat(r.missions.filter(m => !/chernarus/i.test(m))), srv.missionPath);
    if (mp) $('#sMission').value = mp;
    const lp = r.logs.length ? await pick('¿Dónde están tus logs?', r.logs, srv.logsPath) : null;
    if (lp) $('#sLogs').value = lp;
    await srvSaveForm();
    srvStatus(`✔ Misión: ${srv.missionPath}${srv.logsPath ? ' · Logs: ' + srv.logsPath : ' · (no encontré logs)'}`, true);
  };
  $('#sSecure').onchange = () => { const v = $('#sSecure').value, p = $('#sPort'); if (v === 'sftp' && (p.value === '21' || p.value === '8821')) p.value = p.value === '8821' ? '8822' : '22'; if (v !== 'sftp' && (p.value === '22' || p.value === '8822')) p.value = p.value === '8822' ? '8821' : '21'; };
  $('#sForgetKey').onclick = async () => { await srvSaveForm({ forgetKey: true }); srvStatus('Huella olvidada. Se guarda la nueva al conectar.'); };
  $('#sForget').onclick = async () => { await srvSaveForm({ forget: true, password: '' }); srvStatus('Contraseña borrada de esta PC.'); };

  // baja la misión del servidor o deja elegir una carpeta del PC
  async function getMission(purpose) {
    if (hasSrvApi()) await loadSrv();
    let src = 'pc';
    if (srvReady()) {
      const b = await modal(purpose, `<p>¿De dónde tomo tu misión?</p><div class="mlist">
        <label class="mcheck"><input type="radio" name="src" value="srv" checked> ☁️ <b>Directo de mi servidor</b> (la bajo ahora y luego la subo yo)</label>
        <label class="mcheck"><input type="radio" name="src" value="pc"> 📁 Una carpeta en mi PC</label></div>`, { okText: 'Seguir' });
      if (!b) return null;
      src = $('input[name=src]:checked', b).value;
    }
    if (src === 'srv') {
      const r = await withBusy('Bajando tu misión del servidor…', () => window.dzapi.srvPull());
      if (!r.ok) { await info('No pude bajar la misión', `<p>${esc(r.error)}</p><p class="muted small">Revisa los datos en la pestaña Servidor.</p>`); return null; }
      toast(`Bajé ${r.pulled} archivos del servidor`);
      noteMission(r);
      return r;
    }
    toast('Elige tu carpeta dayzOffline.chernarusplus');
    const r = await window.dzapi.pickMission();
    if (!r || !r.ok) { if (r && r.error) await info('Esa carpeta no sirve', `<p>${esc(r.error)}</p>`); return null; }
    noteMission(r);
    return r;
  }
  // después de guardar en la copia local: subir al servidor
  let ANN = null; // líneas sugeridas para el anuncio de Discord del próximo cambio que se suba
  async function pushToServer(...a) { try { return await pushToServer0(...a); } finally { ANN = null; } }
  async function pushToServer0(mis, rels, removes, label) {
    const b = await modal('⬆️ Subir al servidor', `<p>Listo para subir a <code>${esc(mis.remote)}</code>:</p>
      <ul>${rels.map(f => `<li><code>${esc(f)}</code></li>`).join('')}</ul>
      ${removes.length ? `<p>Y renombrar a <code>.bak</code> en el servidor (ya no se usan):</p><ul>${removes.map(f => `<li><code>${esc(f)}</code></li>`).join('')}</ul>` : ''}
      <p class="muted small">Antes de subir reviso que nadie haya cambiado esos archivos en el servidor desde que los bajé.</p>`, { okText: '⬆️ Subir ahora' });
    if (!b) { await info('No se subió nada', `<p>Los cambios quedaron en tu PC, en <code>${esc(mis.dir)}</code>. Puedes subirlos a mano o volver a exportar.</p>`); return false; }
    const r = await withBusy('Subiendo al servidor…', () => window.dzapi.srvPush(mis.dir, rels, removes));
    if (!r.ok && r.conflicts) { await info('⚠️ Alguien cambió el servidor', `<p>Estos archivos cambiaron en el servidor después de que los bajé, así que no subí nada para no borrar esos cambios:</p><ul>${r.conflicts.map(f => `<li><code>${esc(f)}</code></li>`).join('')}</ul><p>Vuelve a exportar: la app los baja de nuevo con los cambios.</p>`); return false; }
    if (!r.ok) { await info('Error al subir', `<p>${esc(r.error)}</p>`); return false; }
    addHistory({ title: label || 'Cambios subidos', files: [...rels, ...removes].map(f => f.split('/').pop()), undo: r.undo || null, ann: ANN || annFromLabel(label) }); ANN = null;
    await doneAndAnnounce('✔ Subido al servidor', `<p>Subí ${r.uploaded.length} archivo(s)${r.renamed.length ? ` y renombré ${r.renamed.length} a .bak` : ''}.</p><p><b>Reinicia el servidor</b> desde el panel de tu hosting para que cargue los cambios.</p>${r.undo ? '<p class="muted small">🕰️ Guardé cómo estaban esos archivos antes de subir. Si algo sale mal: <b>Inicio → Fotos de mi misión</b> → «Antes de subir…» → Volver.</p>' : ''}`);
    return true;
  }

  // ---------- diagnóstico ----------
  const DG = { mis: null, res: null, log: null };
  const SEV = { err: '⛔', warn: '⚠️', info: 'ℹ️' };
  const myNames = () => { const s = new Set(); for (const it of Object.values(S.items)) s.add(key(it.name)); for (const e of S.events || []) s.add(key(e.name)); return s; };
  function fixHtml(i) {
    const f = i.fix; if (!f) return '';
    const sel = f.options ? `<select data-opt="${i.id}">${f.options.map(o => `<option value="${esc(o.v)}" ${o.v === f.pick ? 'selected' : ''}>${esc(o.t)}</option>`).join('')}</select>` : '';
    return `<div class="dfix"><label><input type="checkbox" data-fix="${i.id}" ${f.def ? 'checked' : ''}> 🛠 ${esc(f.options ? f.label + ':' : f.label)}</label>${sel}</div>`;
  }
  function issueHtml(i) {
    return `<div class="diss ${i.sev}"><div class="dt">${SEV[i.sev]} ${esc(i.title)}${i.count > 1 ? ` <span class="muted small">×${i.count}</span>` : ''}${i.mine ? '<span class="mine">tu trabajo</span>' : ''}</div><div class="dd">${esc(i.detail)}</div>${fixHtml(i)}${(h => h ? `<div class="dhow">🔧 <b>Qué hacer:</b> ${esc(h)}</div>` : '')(DIAG.howFor(i))}</div>`;
  }
  // prueba cada arreglo sin guardar: quita las opciones que no cambian nada (ya está así)
  function pruneFixes(issues, files) {
    for (const i of issues) {
      const f = i.fix; if (!f || !files) continue;
      const works = opt => { try { return (f.run(Object.assign({}, files), opt) || []).length > 0; } catch (_) { return false; } };
      if (f.options) {
        f.options = f.options.filter(o => works(o.v));
        if (!f.options.length) { i.fix = null; i.detail += ' ✔ En tu misión ya está así: no hay nada que cambiar.'; continue; }
        if (!f.options.some(o => o.v === f.pick)) f.pick = f.options[0].v;
        if (f.pick === 'nominal0') f.def = false; // "que no salga" nunca viene marcado solo
        if (i.fixSpawn && !f.options.some(o => o.v !== 'nominal0')) i.detail += ' Ya tiene zona y tier que existen en el mapa: puede ser por el tamaño del item o porque sus lugares ya están llenos. Si no te importa, puedes ignorarlo.';
      } else if (!works(null)) {
        i.fix = null;
        if (i.fixZero) { i.sev = 'info'; i.detail = `✔ ${i.name} ya tiene nominal 0 en tu misión: no sale como loot, así que por ahí estás seguro. LBmaster lo sigue avisando porque revisa el config del mod, no tus XML. Solo puede tumbar el servidor si alguien lo saca con cargador puesto: un admin, un trader o los bots AI (revisa que no esté en sus loadouts).`; }
        else i.detail += ' ✔ En tu misión ya está así: no hay nada que cambiar.';
      }
    }
    return issues;
  }
  function renderDiag(title, issues, extra = '') {
    const out = $('#diagOut');
    const cnt = s => issues.filter(i => i.sev === s).length;
    const groups = {};
    for (const i of issues) (groups[i.group] = groups[i.group] || []).push(i);
    const anyFix = issues.some(i => i.fix);
    out.innerHTML = `<div class="dtitle">${esc(title)}</div>
      <div class="dsum"><span>⛔ ${cnt('err')} errores</span><span>⚠️ ${cnt('warn')} avisos</span><span>ℹ️ ${cnt('info')} info</span>${issues.length ? `<span>🛠 ${issues.filter(i => i.fix).length} con arreglo de un clic</span>` : ''}</div>
      ${!DG.res && issues.some(i => i.fixSpawn || i.fixZero || i.fixLoot || i.fixVeh || i.fixType) ? '<div class="notes">💡 Para que te ofrezca los arreglos, toca primero <b>Revisar misión</b> y luego vuelve a leer el log.</div>' : ''}
      ${extra}
      ${!issues.length ? '<div class="notes">✔ No encontré problemas.</div>' : ''}
      ${Object.entries(groups).map(([g, l]) => `<div class="dgroup"><h3>${esc(g)} <span class="muted small">(${l.length})</span></h3>${l.map(issueHtml).join('')}</div>`).join('')}
      ${anyFix ? `<div class="dbar row"><button id="dFix" class="primary">🛠 Arreglar lo marcado</button><span class="muted small">Primero te enseño los cambios. Nada se guarda sin tu OK.</span></div>` : ''}`;
    if (anyFix) $('#dFix').onclick = () => applyDiagFixes(issues);
  }
  async function applyDiagFixes(issues) {
    const mis = DG.mis; if (!mis) return info('Falta la misión', '<p>Primero revisa la misión.</p>');
    const T = Object.assign({}, DG.res.files), changes = [], noop = [];
    let marked = 0;
    for (const i of issues) {
      if (!i.fix) continue;
      const cb = $(`[data-fix="${i.id}"]`); if (!cb || !cb.checked) continue;
      marked++;
      const opt = i.fix.options ? $(`[data-opt="${i.id}"]`).value : null;
      const cs = i.fix.run(T, opt) || [];
      if (!cs.length) noop.push(i.title);
      for (const c of cs) changes.push(Object.assign({ why: i.title }, c));
    }
    if (!marked) return info('Nada marcado', '<p>Marca al menos un arreglo 🛠 (la casilla al lado de cada arreglo).</p>');
    if (!changes.length) return info('No hay nada que cambiar', `<p>Lo que marcaste ya está así en tu misión, así que no hay nada que guardar:</p><ul>${noop.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="muted small">Si lo arreglaste hace poco, el aviso del log se va después de reiniciar el servidor. Toca <b>Revisar misión</b> otra vez para ver la lista al día.</p>`);
    const ok = await reviewAndSave(mis, DG.res.files, T, changes, '🛠 Revisa los arreglos');
    if (!ok) return;
    DG.mis = null;
    $('#diagOut').innerHTML = '<div class="notes">✔ Arreglos guardados. Vuelve a revisar para confirmar.</div>';
  }
  // enseña los cambios (rojo/verde), guarda con .bak y, si vino del servidor, ofrece subir
  async function reviewAndSave(...a) { try { return await reviewAndSave0(...a); } finally { ANN = null; } }
  async function reviewAndSave0(mis, orig, T, changes, title) {
    const writes = [];
    for (const [rel, t] of Object.entries(T)) if (t !== orig[rel]) writes.push({ rel, content: t });
    for (const c of changes) if (c.remove && !writes.find(w => w.rel === c.rel)) writes.push({ rel: c.rel, remove: true });
    if (!writes.length) { await info('Sin cambios', '<p>No hay nada que guardar.</p>'); return false; }
    const bad = writes.filter(w => !w.remove && (/\.json$/i.test(w.rel) ? (() => { try { JSON.parse(w.content); return null; } catch (e) { return e.message; } })() : /\.xml$/i.test(w.rel) ? DIAG.xmlErr(w.content) : null));
    const byRel = {};
    for (const c of changes) (byRel[c.rel] = byRel[c.rel] || []).push(c);
    const html = `${bad.length ? `<div class="merr">⛔ ${bad.map(w => esc(w.rel)).join(', ')} quedaría con formato inválido. No se puede guardar.</div>` : ''}
      ${Object.entries(byRel).map(([rel, cs]) => `<details class="chg" open><summary>📄 <b>${esc(rel)}</b> ${cs.some(c => c.remove) ? '<span class="tag-rep">se quita (.bak)</span>' : '<span class="tag-mod">se modifica</span>'}</summary>
        <pre class="diff">${cs.filter(c => !c.remove).map(c => `${c.head ? `<span class="muted">${esc(c.head)}</span>\n` : ''}${c.del ? `<span class="del">${esc(c.del)}</span>` : ''}${c.add ? `<span class="add">${esc(c.add)}</span>` : ''}`).join('')}</pre></details>`).join('')}
      <p class="muted small">Se guarda copia .bak de cada archivo antes de cambiarlo.</p><div id="mErr" class="merr"></div>`;
    const b = await modal(title, html, { wide: true, okText: '💾 Guardar', validate: () => bad.length ? 'Hay un archivo inválido.' : null });
    if (!b) return false;
    const r = await window.dzapi.applyMission(mis.dir, writes);
    if (!r.ok) { await info('Error al guardar', `<p>${esc(r.error)}</p>`); return false; }
    if (DG.mis === mis) { DG.mis = null; DG.res = null; }
    if (mis.fromServer) await pushToServer(mis, writes.filter(w => !w.remove).map(w => w.rel), writes.filter(w => w.remove).map(w => w.rel), String(title).replace(/^\W*\s*(Revisa[:\s]*(los|las|el|la)?\s*)?/i, '').replace(/^cambios de /i, '') || 'Cambios');
    else await info('✔ Guardado', `<p>Guardé ${writes.length} archivo(s) en <code>${esc(mis.dir)}</code>:</p><ul>${writes.map(w => `<li><code>${esc(w.rel)}</code>${w.remove ? ' (renombrado a .bak)' : ''}</li>`).join('')}</ul><p>Súbelos a tu servidor y reinicia el servidor.</p>`);
    return true;
  }
  async function runMissionDiag(fromSrv) {
    if (!hasSrvApi()) return info('Diagnóstico', '<p>Esto funciona en la app de escritorio.</p>');
    await loadSrv();
    let mis;
    if (fromSrv) {
      if (!srvReady()) { showTab('server'); return info('Falta configurar', '<p>Pon los datos FTP arriba y toca <b>Guardar y probar</b>.</p>'); }
      mis = await withBusy('Bajando tu misión del servidor…', () => window.dzapi.srvPull());
      if (!mis.ok) return info('No pude bajar la misión', `<p>${esc(mis.error)}</p>`);
    } else {
      mis = await window.dzapi.pickMission();
      if (!mis || !mis.ok) { if (mis && mis.error) info('Esa carpeta no sirve', `<p>${esc(mis.error)}</p>`); return; }
    }
    DG.mis = mis; noteMission(mis);
    DG.res = DIAG.analyzeMission(mis, { known: n => !!S.items[key(n)] || VANILLA_OK.has(key(n)) });
    const mine = myNames();
    for (const i of DG.res.issues) if ([...mine].some(n => key(i.title).includes(n))) i.mine = true;
    pruneFixes(DG.res.issues, DG.res.files);
    setStatus('mission', { err: DG.res.issues.filter(i => i.sev === 'err').length, warn: DG.res.issues.filter(i => i.sev === 'warn').length });
    renderDiag(`Misión: ${mis.fromServer ? mis.remote : mis.dir}`, DG.res.issues, `<div class="notes">📊 Revisé: ${DG.res.stats.map(esc).join(' · ')}</div>`);
  }
  async function runLogDiag(fromSrv) {
    if (!hasSrvApi()) return info('Diagnóstico', '<p>Esto funciona en la app de escritorio.</p>');
    await loadSrv();
    let lg;
    if (fromSrv) {
      if (!srv || !srv.host || !srv.hasPass || !srv.logsPath) { showTab('server'); return info('Falta configurar', '<p>Pon los datos FTP y la carpeta de logs arriba (o toca <b>Buscar las carpetas solas</b>).</p>'); }
      // para poder ofrecer arreglos hace falta la misión: si no está, se baja sola (solo lectura)
      if (!DG.res && srv.missionPath) {
        const m = await withBusy('Bajando tu misión para poder ofrecerte arreglos…', () => window.dzapi.srvPull());
        if (m && m.ok) { DG.mis = m; noteMission(m); DG.res = DIAG.analyzeMission(m, { known: n => !!S.items[key(n)] || VANILLA_OK.has(key(n)) }); }
      }
      const L = await withBusy('Buscando tus logs…', () => window.dzapi.srvLogs());
      if (!L.ok) return info('No pude leer los logs', `<p>${esc(L.error)}</p>`);
      const pick = re => L.files.filter(f => re.test(f.name));
      const rpts = pick(/\.rpt$/i), scripts = pick(/^script.*\.log$/i), crashes = pick(/^crash.*\.log$/i), lbm = pick(/^LBmaster.*\.log$/i);
      if (!rpts.length && !scripts.length) return info('Sin logs', `<p>No hay archivos .RPT ni script.log en <code>${esc(srv.logsPath)}</code>.</p>`);
      // el último arranque: el .RPT, el script.log y el crash.log más nuevos
      const want = [rpts[0], scripts[0], crashes[0], lbm[0]].filter(Boolean);
      let text = '', names = [], fails = [];
      for (const f of want) {
        const g = await withBusy(`Bajando ${f.name}…`, () => window.dzapi.srvLog(f.name));
        if (g.ok) { text += g.text + '\n'; names.push(f.name + (g.cut ? ' (última parte)' : '')); }
        else fails.push(`${f.name}: ${g.error}`);
      }
      if (!names.length) return info('No pude leer los logs', `<p>No se pudo bajar ningún log, así que no puedo decirte si hay errores:</p><ul>${fails.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`);
      if (fails.length) toast('No pude leer: ' + fails.map(x => x.split(':')[0]).join(', '));
      lg = { text, name: names.join(' + ') };
      if (srvReady() && !DG.mis) { const m = await withBusy('Bajando la misión para poder arreglar…', () => window.dzapi.srvPull()); if (m.ok) { DG.mis = m; noteMission(m); DG.res = DIAG.analyzeMission(m); } }
    } else {
      lg = await window.dzapi.pickLog();
      if (!lg || !lg.ok) return;
      if (lg.cut) lg.name += ' (última parte)';
      if (!lg.text || !lg.text.trim()) return info('Log vacío', `<p>${esc(lg.name)} está vacío. Elige otro.</p>`);
    }
    const mine = myNames();
    const watch = [...Object.values(S.items).map(i => i.name), ...(S.events || []).map(e => e.name)];
    const res = DIAG.analyzeLog(lg.text, { watch, mine: n => mine.has(key(n)) });
    addDanger(res.issues.filter(i => i.fixZero && i.name).map(i => i.name));
    if (DG.res) for (const i of res.issues) {
      if (!i.name) continue;
      if (i.fixSpawn) { i.fix = DIAG.typeSpawnFix(i.name, DG.res.files, DG.res.order, { proto: DG.res.proto, map: DG.mis && DG.mis.dir }); if (i.fix) i.fix.def = i.sev === 'err' || i.fix.rel !== 'db/types.xml'; continue; } // los vanilla con pocos avisos no vienen marcados
      if (i.fixZero) { addDanger([i.name]); i.fix = DIAG.typeNominalZeroFix(i.name, DG.res.files, DG.res.order); continue; }
      if (i.fixVeh && i.data) { const r = DIAG.vehicleEventCheck(i.data.ev, DG.res.files, DG.res.order); i.detail += ' ' + r.msg; i.fix = r.fix; continue; }
      if (i.fixLoot && i.data) { i.fix = DIAG.eventLootFix(i.data.ev, i.data.child, i.data.cap, DG.res.files, DG.res.order); if (!i.fix && DIAG.eventBlock(i.data.ev, DG.res.files, DG.res.order)) i.detail += ' ✔ En tu misión ya está bajado: el aviso se va después del próximo reinicio.'; continue; }
      if (!i.fixType) continue;
      const f = DIAG.typeRemovalFix(i.name, DG.res.files, DG.res.order);
      if (f) { i.fix = f; if (DIAG.loadOrder(DG.res.files['cfgeconomycore.xml']).types.filter(r => f.label.includes(r)).every(r => r === 'db/types.xml') && !i.mine) { i.sev = 'info'; i.detail += ' Está solo en el types.xml vanilla: no hace daño.'; } }
    }
    res.issues.forEach((i, n) => i.id = 'l' + n);
    const extra = `${res.stats.length ? `<div class="notes">📊 ${res.stats.map(esc).join(' · ')}</div>` : ''}
      ${res.mentions.length ? `<details class="chg" open><summary>🔎 <b>Lo que dice el log de tu trabajo (${esc(S.jobName)})</b> <span class="muted small">${res.mentions.length} línea(s)</span></summary><div class="mentions">${res.mentions.map(m => esc(m.l)).join('\n')}</div></details>` : (watch.length ? `<div class="notes">🔎 El log no menciona nada de tu trabajo <b>${esc(S.jobName)}</b>.</div>` : '')}
`;
    if (DG.res) pruneFixes(res.issues, DG.res.files);
    renderDiag(`Log: ${lg.name}`, res.issues, extra);
    setStatus('log', { err: res.issues.filter(i => i.sev === 'err').length, warn: res.issues.filter(i => i.sev === 'warn' && !i.fix && !/ya está/i.test(i.detail || '')).length + res.issues.filter(i => i.fix).length });
  }
  $('#dMisSrv').onclick = () => runMissionDiag(true);
  $('#dMisPc').onclick = () => runMissionDiag(false);
  $('#dLogSrv').onclick = () => runLogDiag(true);
  $('#dLogPc').onclick = () => runLogDiag(false);

  // ---------- 2.1: inicio, modo avanzado, poner vehículo, ayuda ----------
  function renderHome() {
    $('#hJob').textContent = S.jobName || '';
    const ni = Object.keys(S.items).length, ne = (S.events || []).length;
    $('#hStats').textContent = `${ni} item(s), ${ne} evento(s)`;
    if (typeof renderPanel === 'function') renderPanel();
  }
  function applyAdv() {
    let on = false; try { on = localStorage.getItem('dzts-adv') === '1'; } catch (_) { }
    $('#advMode').checked = on;
    $$('#tabs [data-adv]').forEach(b => { b.hidden = !on; });
    const cur = $('#tabs button.active');
    if (cur && cur.hidden) showTab('home');
  }
  $('#advMode').onchange = e => { try { localStorage.setItem('dzts-adv', e.target.checked ? '1' : '0'); } catch (_) { } applyAdv(); };
  $('#hMod').onclick = () => showTab('import');
  $('#hVeh').onclick = () => placeVehicle();
  $('#hSrv').onclick = () => showTab('server');
  $('#hGun').onclick = () => addWeapon();
  $('#hEv').onclick = () => openServerEvents();
  $('#hSnap').onclick = () => openSnapshots();
  $('#hSeason').onclick = () => openSeason();
  $('#hExport').onclick = () => { showTab('export'); exportWizard(); };

  // Asistente "Poner un vehículo en el mapa": usa la lista de tu servidor y pregunta si ya tienes el type
  async function placeVehicle() {
    if (!hasSrvApi()) return info('Poner un vehículo', '<p>Esto funciona en la app de escritorio.</p>');
    const mis = await getMission('🚗 Poner un vehículo en el mapa');
    if (!mis) return;
    const files = DIAG.missionFiles(mis), order = DIAG.loadOrder(files['cfgeconomycore.xml']);
    const where = {}, cand = {};
    const evChild = new Set();
    for (const rel of order.events) {
      const t = files[rel]; if (!t) continue;
      for (const m of t.matchAll(/<event\s+name\s*=\s*"(Vehicle[^"]*)"[\s\S]*?<\/event>/gi)) for (const c of m[0].matchAll(/<child[^>]*type\s*=\s*"([^"]+)"/gi)) evChild.add(key(c[1]));
    }
    for (const rel of order.types) {
      const t = files[rel]; if (!t) continue;
      const d = new DOMParser().parseFromString(t, 'text/xml');
      if (d.getElementsByTagName('parsererror')[0]) continue;
      for (const ty of d.getElementsByTagName('type')) {
        const n = ty.getAttribute('name'); if (!n) continue;
        where[key(n)] = { name: n, file: rel };
        const catEl = ty.getElementsByTagName('category')[0];
        const cat = key(catEl ? catEl.getAttribute('name') || '' : '');
        const kind = P.classifyChain([key(n)], '');
        if (kind === 'vehiclepart' || cat === 'vehiclesparts') continue;
        if (cat === 'vehicles' || kind === 'vehicle' || evChild.has(key(n))) cand[key(n)] = n;
      }
    }
    for (const it of itemsArr()) if (it.kind === 'vehicle') cand[key(it.name)] = it.name;
    const list = Object.values(cand).sort((a, b) => a.localeCompare(b));
    const choice = {}; // nombre -> 'have' | 'new'
    // ¿ya sale en el mapa? (evento Vehicle… que ya existe, con sus posiciones)
    const posN = {};
    for (const m of String(mis.eventspawns || '').replace(/<!--[\s\S]*?-->/g, '').matchAll(/<event\s+name\s*=\s*"([^"]+)"\s*>([\s\S]*?)<\/event>/gi)) posN[key(m[1])] = (m[2].match(/<pos\b/gi) || []).length;
    const evOf = {};
    for (const e of Object.values(readEvents(files, order))) if (/^Vehicle/i.test(e.name)) for (const c of e.children) (evOf[key(c.type)] = evOf[key(c.type)] || []).push({ name: e.name, pos: posN[key(e.name)] || 0, nominal: e.nominal, active: e.active });
    let mode = 'existing';
    const b = await modal('🚗 Poner un vehículo en el mapa', `
      <p><b>1.</b> ¿Qué vehículo? <span class="muted small">(de tu servidor y de tu trabajo)</span></p>
      <input id="pvSearch" placeholder="🔎 Buscar… (ej. cessna, sedan, truck)" spellcheck="false" style="width:100%">
      <div class="mlist" id="pvList" style="max-height:200px;overflow:auto;margin-top:6px">${list.map(n => `<label class="mcheck" data-row="${esc(key(n))}"><input type="checkbox" data-pv="${esc(n)}"> <b>${esc(n)}</b> <span class="muted small">${where[key(n)] ? 'type en ' + esc(where[key(n)].file) : 'de tu trabajo'}</span></label>`).join('') || '<div class="muted small">No encontré vehículos. Escribe el classname abajo.</div>'}</div>
      <label class="mlabel">¿No está en la lista? Escribe su classname exacto<input id="pvOther" spellcheck="false" placeholder="ej. Cessna182S_CAP"></label>
      <p style="margin-top:10px"><b>2.</b> ¿Ya tienes el type de ese vehículo?</p>
      <div id="pvTypes" class="muted small">Elige un vehículo arriba.</div>
      <div id="pvMode" hidden style="margin-top:10px"><p><b>3.</b> Ese vehículo <b>ya sale en el mapa</b>. ¿Qué quieres hacer?</p>
        <label class="mcheck"><input type="radio" name="pvMode" value="existing" checked> 📍 <b>Solo cambiar cuántos salen</b> (usa las posiciones que ya tiene, no tienes que marcar nada)</label>
        <label class="mcheck"><input type="radio" name="pvMode" value="new"> ➕ Crear un evento <b>nuevo</b> en otros lugares (tendrás que marcar las posiciones)</label></div>
      <div id="pvNew">
      <p style="margin-top:10px"><b>3.</b> ¿Cuántos y cómo se llama el evento nuevo?</p>
      <div class="mgrid">
        <label class="mlabel">¿Cuántos en el mapa a la vez?<input id="pvNom" type="number" min="1" step="1" value="1"></label>
        <label class="mlabel">Nombre del evento<input id="pvName" spellcheck="false"></label>
      </div>
      <p class="muted small">Sale uno nuevo solo cuando uno se arruina o desaparece. Si eliges varios modelos, en cada posición sale uno al azar.</p></div>
      <div id="mErr" class="merr"></div>`, {
      okText: 'Seguir: marcar dónde sale', wide: true,
      onOpen: body => {
        const sel = () => { const s = $$('[data-pv]:checked', body).map(i => i.dataset.pv); const o = $('#pvOther', body).value.trim(); if (o && !s.some(x => key(x) === key(o))) s.push(o); return s; };
        const draw = () => {
          const s = sel();
          $('#pvTypes', body).innerHTML = s.length ? s.map(n => {
            const w = where[key(n)];
            if (!choice[n]) choice[n] = w ? 'have' : 'new';
            const ex = evOf[key(n)] || [];
            return `<div class="pvq">${w ? `✔ <b>${esc(n)}</b>: ya tienes su type en <code>${esc(w.file)}</code>.` : `🆕 <b>${esc(n)}</b>: no encontré su type en tu servidor.`}
              ${ex.length ? `<br>🗺️ Ya sale en el mapa con ${ex.map(x => `el evento <b>${esc(x.name)}</b> (${x.nominal} a la vez, ${x.pos} posiciones${x.active ? '' : ', apagado'})`).join(' y ')}.` : ''}<br>
              <select data-pt="${esc(n)}"><option value="have" ${choice[n] === 'have' ? 'selected' : ''}>${w ? 'Ya lo tengo: NO crear type (recomendado)' : 'Ya lo tengo en otro lado: no crear type'}</option><option value="new" ${choice[n] === 'new' ? 'selected' : ''}>${w ? 'Crear otro type (quedaría repetido)' : 'Crear su type (recomendado)'}</option></select></div>`;
          }).join('') : 'Elige un vehículo arriba.';
          const nm = $('#pvName', body);
          if (!nm.dataset.touched) nm.value = s.length === 1 ? 'Vehicle' + s[0].replace(/[^A-Za-z0-9_]/g, '') : (s.length ? 'VehicleNuevos' : '');
          const hasEx = s.some(n => evOf[key(n)]);
          $('#pvMode', body).hidden = !hasEx;
          const useEx = hasEx && mode === 'existing';
          $('#pvNew', body).hidden = useEx;
          $('#mOk').textContent = useEx ? 'Seguir: cambiar cuántos salen' : 'Seguir: marcar dónde sale';
        };
        $('#pvSearch', body).oninput = e => { const q = key(e.target.value.trim()); $$('[data-row]', body).forEach(r => { r.style.display = !q || r.dataset.row.includes(q) ? '' : 'none'; }); };
        $('#pvName', body).oninput = e => { e.target.dataset.touched = 1; };
        $('#pvOther', body).oninput = draw;
        body.onchange = e => { if (e.target.name === 'pvMode') { mode = e.target.value; draw(); return; } if (e.target.dataset.pt) { choice[e.target.dataset.pt] = e.target.value; return; } if (e.target.dataset.pv !== undefined) draw(); };
        body._sel = sel;
      },
      validate: body => {
        const s = body._sel();
        if (!s.length) return 'Elige al menos un vehículo.';
        if (s.some(n => evOf[key(n)]) && mode === 'existing') return null;
        let nm = $('#pvName', body).value.trim();
        if (!/^[A-Za-z0-9_]+$/.test(nm)) return 'Nombre de evento inválido (solo letras, números y _).';
        if (!/^Vehicle/.test(nm)) { nm = 'Vehicle' + nm; $('#pvName', body).value = nm; }
        if (!(+$('#pvNom', body).value >= 1)) return 'La cantidad debe ser 1 o más.';
        return null;
      }
    });
    if (!b) return;
    if (b._sel().some(n => evOf[key(n)]) && mode === 'existing') {
      // solo cambiar cuántos: abrir el editor de eventos del servidor con ese evento
      const evs = [...new Set(b._sel().flatMap(n => (evOf[key(n)] || []).map(x => x.name)))];
      return openServerEvents({ mis, q: evs.length === 1 ? evs[0] : b._sel().find(n => evOf[key(n)]) });
    }
    const sel = b._sel(), nom = Math.round(+$('#pvNom', b).value), name = $('#pvName', b).value.trim();
    const created = [], kept = [];
    for (const n of sel) {
      const ch = choice[n] || (where[key(n)] ? 'have' : 'new');
      if (ch === 'new') {
        let it = S.items[key(n)];
        if (!it) it = addItem({ name: n, source: 'manual', kind: 'vehicle' }, { isNew: true, suggest: true });
        it.kind = 'vehicle'; it.skipExport = false;
        if (!it.type) applySuggest(it);
        created.push(n);
      } else {
        const it = S.items[key(n)]; if (it) it.skipExport = true; // ya existe en el servidor: no se vuelve a subir
        kept.push(n);
      }
    }
    let ev = S.events.find(e => e.name === name);
    if (!ev) { ev = newEvent(name, []); S.events.push(ev); }
    ev.children = sel.map(n => ({ type: n, min: 0, max: nom, lootmin: 0, lootmax: 0 }));
    ev.nominal = nom; ev.min = nom; ev.max = nom; ev.active = 1; ev.position = 'fixed'; ev.limit = 'mixed'; ev.flags.remove_damaged = 1;
    if (!S.positions[name]) S.positions[name] = [];
    save();
    selEvent = name;
    showTab('events');
    await info('✔ Evento listo: ahora marca dónde sale', `<ul>
      <li>Evento <b>${esc(name)}</b>: ${nom} a la vez, ${sel.map(esc).join(' / ')}.</li>
      ${kept.length ? `<li>Type que ya tienes (no se crea): ${kept.map(esc).join(', ')}.</li>` : ''}
      ${created.length ? `<li>Type nuevo: ${created.map(esc).join(', ')}.</li>` : ''}</ul>
      <p><b>Ahora:</b> agrega ${nom === 1 ? 'la posición' : `al menos ${nom} posiciones`} con <b>🗺️ Agregar con iZurvive</b> (o pega las coordenadas). Elige un lugar plano y despejado.</p>
      <p>Cuando termines, toca <b>🚀 Exportar</b>.</p>`);
  }

  // ---------- 2.2: Eventos de mi servidor (activar/apagar, cuántos) ----------
  const EV_GROUPS = [
    ['veh', '🚗 Vehículos', n => /^Vehicle/i.test(n)],
    ['static', '💥 Choques y lugares', n => /^Static/i.test(n)],
    ['animal', '🦌 Animales', n => /^(Animal|Ambient)/i.test(n)],
    ['zombie', '🧟 Zombis', n => /^Infected/i.test(n)],
    ['gather', '🌲 Recolección', n => /^(Trajectory|Item)/i.test(n)],
    ['other', '📦 Otros', () => true],
  ];
  const evGroup = n => EV_GROUPS.find(g => g[2](n))[0];
  const evNice = n => n.replace(/^(Vehicle|Static|Animal|Ambient|Infected|Trajectory|Item)/i, '') || n;
  function readEvents(files, order) {
    const evs = {};
    for (const rel of order.events) {
      const t = files[rel]; if (!t) continue;
      const body = t.replace(/<!--[\s\S]*?-->/g, m => ' '.repeat(m.length)); // ignorar los comentados sin mover posiciones
      for (const m of body.matchAll(/<event\s+name\s*=\s*"([^"]+)"\s*>[\s\S]*?<\/event>/gi)) {
        const block = t.slice(m.index, m.index + m[0].length);
        const g = tg => { const x = block.match(new RegExp(`<${tg}>\\s*([^<]*?)\\s*</${tg}>`, 'i')); return x ? x[1] : null; };
        const children = [...block.matchAll(/<child\s([^>]*)\/>/gi)].map(c => { const a = k => (c[1].match(new RegExp(`\\b${k}\\s*=\\s*"([^"]*)"`, 'i')) || [])[1]; return { type: a('type') || '', min: +a('min') || 0, max: +a('max') || 0 }; });
        evs[key(m[1])] = { name: m[1], rel, block, nominal: +g('nominal') || 0, min: +g('min') || 0, max: +g('max') || 0, active: g('active') !== '0', position: g('position') || '', limit: g('limit') || '', children, dup: evs[key(m[1])] ? evs[key(m[1])].rel : null };
      }
    }
    return evs;
  }
  function setTag(block, tg, v) {
    const re = new RegExp(`(<${tg}>)\\s*[^<]*?\\s*(</${tg}>)`, 'i');
    if (re.test(block)) return block.replace(re, `$1${v}$2`);
    const ind = ((block.match(/\n([ \t]*)</) || [])[1]) || '\t\t';
    return block.replace(/([ \t]*)<\/event>/i, `${ind}<${tg}>${v}</${tg}>\n$1</event>`);
  }
  function setChildAttr(block, type, attr, v) {
    return block.replace(new RegExp(`<child\\s[^>]*\\btype\\s*=\\s*"${type.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*/>`, 'i'), tag => tag.replace(new RegExp(`\\b${attr}\\s*=\\s*"[^"]*"`, 'i'), `${attr}="${v}"`));
  }
  // nuevo bloque del evento con lo que cambió; en vehículos ajusta min/max y los modelos para que de verdad salgan "cuántos"
  function eventEdit(ev, ed) {
    let b = ev.block, nom = ed.nominal, mn = ed.min, mx = ed.max;
    const notes = [];
    if (/^Vehicle/i.test(ev.name) && nom !== ev.nominal) {
      if (mn > nom) mn = nom;
      if (mx < nom) mx = nom;
      const k = ev.children.length;
      if (k) {
        const per = Math.ceil(nom / k), sumMax = ev.children.reduce((a, c) => a + c.max, 0), sumMin = ev.children.reduce((a, c) => a + c.min, 0);
        for (const c of ev.children) {
          if (ed.cmax && ed.cmax[c.type] != null && ed.cmax[c.type] !== c.max) continue;
          if (sumMax < nom && c.max < per) { b = setChildAttr(b, c.type, 'max', per); notes.push(`${c.type}: máximo ${c.max} → ${per}`); }
          if (sumMin > nom && c.min > Math.floor(nom / k)) { b = setChildAttr(b, c.type, 'min', Math.floor(nom / k)); notes.push(`${c.type}: mínimo ${c.min} → ${Math.floor(nom / k)}`); }
        }
      }
    }
    for (const c of ev.children) { // máximo por modelo que puso el usuario
      const want = ed.cmax && ed.cmax[c.type]; if (want == null || want === c.max) continue;
      b = setChildAttr(b, c.type, 'max', want); notes.push(`${c.type}: máximo ${c.max} → ${want}`);
      if (c.min > want) { b = setChildAttr(b, c.type, 'min', want); }
    }
    if (nom !== ev.nominal) b = setTag(b, 'nominal', nom);
    if (mn !== ev.min) b = setTag(b, 'min', mn);
    if (mx !== ev.max) b = setTag(b, 'max', mx);
    if (ed.active !== ev.active) b = setTag(b, 'active', ed.active ? 1 : 0);
    if (ed.safe != null && ed.safe !== ed.safe0 && /<saferadius>/i.test(b)) { b = setTag(b, 'saferadius', ed.safe); notes.push(`saferadius ${ed.safe0} → ${ed.safe} m`); }
    return { block: b, notes };
  }
  async function openServerEvents(opts = {}) {
    if (!hasSrvApi()) return info('Eventos de mi servidor', '<p>Esto funciona en la app de escritorio.</p>');
    const mis = opts.mis || await getMission('🎚️ Eventos de mi servidor');
    if (!mis) return;
    const files = DIAG.missionFiles(mis), order = DIAG.loadOrder(files['cfgeconomycore.xml']);
    const evs = readEvents(files, order);
    const list = Object.values(evs).sort((a, b) => a.name.localeCompare(b.name));
    if (!list.length) return info('Sin eventos', '<p>No encontré eventos en tu misión (db/events.xml ni en los archivos que carga cfgeconomycore.xml).</p>');
    // posiciones de cada evento (cfgeventspawns.xml): se pueden agregar y quitar
    const P0 = {}, P = {}, spText = String(mis.eventspawns || '');
    for (const m of spText.replace(/<!--(?:(?!-->)[\s\S])*?\n[\s\S]*?-->/g, '').matchAll(/<event\s+name\s*=\s*"([^"]+)"\s*>([\s\S]*?)<\/event>/gi)) {
      const k = key(m[1]); P0[k] = [];
      for (const q of m[2].matchAll(/<pos\b[^>]*>(?:[ \t]*<!--[^\n]*?-->)?/gi)) { const pre = m[2].slice(m[2].lastIndexOf('\n', q.index) + 1, q.index); if (pre.lastIndexOf('<!--') > pre.lastIndexOf('-->')) continue; const g = n => { const r = q[0].match(new RegExp(`\\b${n}\\s*=\\s*"(-?[\\d.]+)"`, 'i')); return r ? +r[1] : 0; }; P0[k].push({ raw: q[0], x: g('x'), z: g('z'), a: g('a') }); }
    }
    for (const k in P0) P[k] = P0[k].slice();
    const pos = new Proxy({}, { get: (_, k) => (P[k] || []).length });
    const posChanged = e => { const k = key(e.name), a = P[k] || [], b0 = P0[k] || []; return a.length !== b0.length || a.some((p, i) => p !== b0[i]); };
    let lastA = 0;
    const openPos = new Set(), isCh = /chern/i.test(S.map || 'chernarus');
    const E = {}; for (const e of list) E[key(e.name)] = { active: e.active, nominal: e.nominal, min: e.min, max: e.max, cmax: Object.fromEntries(e.children.map(c => [c.type, c.max])) }; for (const e of list) { const m = e.block.match(/<saferadius>\s*(\d+)/i); if (m) E[key(e.name)].safe = E[key(e.name)].safe0 = +m[1]; }
    const isVeh = e => /^Vehicle/i.test(e.name) && e.children.length;
    let filt = opts.q ? 'all' : 'veh', q = opts.q || '';
    const usesPos = e => e.position === 'fixed' && !/^(Animal|Ambient|Infected|Trajectory)/i.test(e.name);
    const changed = e => { const x = E[key(e.name)]; return x.active !== e.active || x.nominal !== e.nominal || x.min !== e.min || x.max !== e.max || e.children.some(c => x.cmax[c.type] !== c.max) || x.safe !== x.safe0 || posChanged(e); };
    const vehHelp = e => {
      const x = E[key(e.name)], n = pos[key(e.name)] || 0, wait = Math.min(n, x.nominal), sumC = e.children.reduce((a, c) => a + (x.cmax[c.type] || 0), 0);
      if (!x.active) return '<div class="evhelp muted">Apagado: no saca vehículos nuevos.</div>';
      if (!n) return '<div class="evhelp bad">Sin lugares de spawn: no sale ninguno. Agrega ubicaciones en 📍.</div>';
      return `<div class="evhelp">🛈 Salen hasta <b>${wait}</b> esperando en sus ${n} lugar(es). Cuando un jugador se lleva uno, sale otro, hasta llegar a <b>${x.nominal}</b> en todo el mapa. Si uno se destruye o se acaba su tiempo de vida, vuelve a salir.${sumC < x.nominal ? ` <span class="bad">⚠ Los máximos por modelo suman ${sumC}: nunca llegará a ${x.nominal}.</span>` : ''}</div>`;
    };
    const posTxt = e => {
      if (!usesPos(e) && !(P[key(e.name)] || []).length) return '<span class="pos">—</span>';
      const n = pos[key(e.name)] || 0, x = E[key(e.name)];
      const lbl = !n ? '⚠ sin lugares' : (n === 1 ? '📍 1 lugar de spawn' : `📍 ${n} lugares de spawn`);
      return `<button class="pos posbtn ${!n ? 'bad' : ''}" data-posopen title="Ver, agregar o quitar ubicaciones">${lbl} ▾</button>`;
    };
    const posPanel = e => {
      const k = key(e.name), L = P[k] || [], b0 = new Set(P0[k] || []);
      const sr = E[k].safe || 0;
      const close = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (Math.hypot(L[i].x - L[j].x, L[i].z - L[j].z) < sr) close.push(`${i + 1}–${j + 1} (${Math.round(Math.hypot(L[i].x - L[j].x, L[i].z - L[j].z))} m)`);
      const closeHtml = close.length ? `<div class="evhelp bad" style="margin-top:4px">⚠ Este evento tiene <b>saferadius ${sr} m</b>: no saca dos vehículos a menos de ${sr} m uno del otro. Están muy cerca: ${close.slice(0, 6).join(', ')}${close.length > 6 ? '…' : ''}. Solo saldrá uno de cada grupo cercano, salvo que bajes la separación en <b>más</b> (por ejemplo a 50).</div>` : '';
      return `<div class="evpos">
        ${isCh ? `<div class="evmap" title="Toca el mapa para agregar una ubicación">${mapSvg({ points: L.map(p => ({ x: p.x, z: p.z, sel: !b0.has(p) })) })}</div>` : ''}
        <div class="evplist"><b class="small">${L.length} ubicación(es) de ${esc(e.name)}</b>${isCh ? '<div class="muted small">Toca el mapa para agregar una. 🟡 las que ya tenías · 🔵 nuevas</div>' : ''}
          <div class="evpl">${L.map((p, i) => `<div class="evp ${b0.has(p) ? '' : 'nw'}"><span>${i + 1}. X <b>${Math.round(p.x)}</b> · Z <b>${Math.round(p.z)}</b>${p.a ? ` · giro ${Math.round(p.a)}°` : ''}</span><button data-posdel="${i}" title="Quitar">×</button></div>`).join('') || '<div class="muted small">Sin ubicaciones: este evento no sale.</div>'}</div>
          ${closeHtml}<div class="row" style="gap:6px;margin-top:6px"><input data-posin placeholder="X / Z  (o pega de iZurvive)" style="flex:1"><label class="small" title="Hacia dónde mira (0-360). En una pista, ponlo en la dirección de la pista.">Giro° <input type="number" data-posa min="0" max="359" step="1" value="${lastA}" style="width:60px"></label><button data-posadd>➕ Agregar</button></div>
          <div class="muted small">En iZurvive: clic derecho en el punto → copiar, y pégalo aquí. Ponlas en suelo plano y despejado, lejos de casas y árboles, o el vehículo no sale.</div></div></div>`;
    };
    const row = e => {
      const x = E[key(e.name)];
      return `<div class="evrow ${x.active ? '' : 'off'} ${changed(e) ? 'chg' : ''}" data-ev="${esc(key(e.name))}">
        <label class="sw" title="Activo / apagado"><input type="checkbox" data-act ${x.active ? 'checked' : ''}><span></span></label>
        <div class="nm"><b>${esc(evNice(e.name))}</b><span>${esc(e.name)} · ${esc(e.rel)}${e.children.length ? ' · ' + esc(e.children.slice(0, 3).map(c => c.type).join(', ')) + (e.children.length > 3 ? '…' : '') : ''}${e.dup ? ` · ⚠ también en ${esc(e.dup)} (vale este)` : ''}</span></div>
        <label class="small">${isVeh(e) ? 'Máximo en el mapa' : 'Cuántos'} <input type="number" min="0" step="1" data-nom value="${x.nominal}"></label>
        ${posTxt(e)}
        <details class="more"><summary class="muted small">más</summary>
          <label>Mínimo <input type="number" min="0" step="1" data-min value="${x.min}"></label>
          <label>Máximo <input type="number" min="0" step="1" data-max value="${x.max}"></label>${x.safe0 != null ? `<label title="Distancia mínima entre dos vehículos de este evento">Separación (saferadius) <input type="number" min="0" step="10" data-safe value="${x.safe}"> m</label>` : ''}
          <span class="muted">${e.children.map(c => `${esc(c.type)} (${c.min}–${c.max})`).join(', ') || 'sin modelos'}</span>
        </details>${isVeh(e) ? `<div class="evmodels">${e.children.map(c => `<label class="small" title="Máximo de este modelo dentro del evento">${esc(c.type)} máx. <input type="number" min="0" step="1" data-cmax="${esc(c.type)}" value="${x.cmax[c.type]}"></label>`).join('')}</div>${vehHelp(e)}` : ''}${openPos.has(key(e.name)) ? posPanel(e) : ''}</div>`;
    };
    const counts = {}; for (const e of list) counts[evGroup(e.name)] = (counts[evGroup(e.name)] || 0) + 1;
    const b = await modal('🎚️ Eventos de mi servidor', `
      <p class="small">Prende o apaga eventos y cambia <b>cuántos</b> quieres en el mapa a la vez. Nada se guarda hasta que revises los cambios.</p>
      <div class="evtools">
        ${EV_GROUPS.filter(g => counts[g[0]]).map(g => `<span class="chip ${g[0] === filt ? 'on' : ''}" data-flt="${g[0]}">${g[1]} <span class="muted small">${counts[g[0]]}</span></span>`).join('')}
        <span class="chip ${filt === 'all' ? 'on' : ''}" data-flt="all">Todos</span>
        <input id="evQ" placeholder="🔎 Buscar…" spellcheck="false" style="flex:1;min-width:140px" value="${esc(q)}">
      </div>
      <div class="evlist" id="evList"></div>
      <div id="evSum" class="muted small" style="margin-top:6px"></div>
      <p class="muted small">Apagar un evento no borra lo que ya está en el mapa: solo deja de sacar nuevos. En vehículos, al cambiar "cuántos" ajusto solo el mínimo, el máximo y los modelos para que de verdad salgan.</p>
      <div id="mErr" class="merr"></div>`, {
      wide: true, okText: 'Revisar cambios',
      onOpen: body => {
        const draw = () => {
          const qq = key(q);
          const vis = list.filter(e => (filt === 'all' || evGroup(e.name) === filt) && (!qq || key(e.name).includes(qq) || e.children.some(c => key(c.type).includes(qq))));
          $('#evList', body).innerHTML = vis.map(row).join('') || '<div class="evrow muted">No hay eventos con ese filtro.</div>';
          const n = list.filter(changed).length;
          $('#evSum', body).textContent = n ? `✏️ ${n} evento(s) cambiado(s)` : 'Sin cambios todavía.';
        };
        const redraw = r => { const ev = evs[r.dataset.ev], open = r.querySelector('details').open; r.outerHTML = row(ev); if (open) $(`[data-ev="${CSS.escape(r.dataset.ev)}"] details`, body).open = true; const n = list.filter(changed).length; $('#evSum', body).textContent = n ? `✏️ ${n} evento(s) cambiado(s)` : 'Sin cambios todavía.'; };
        const addPts = (r, pts) => { const k = r.dataset.ev, ai = $('[data-posa]', r); lastA = ai ? ((Math.round(+ai.value || 0) % 360) + 360) % 360 : 0; P[k] = (P[k] || []).concat(pts.map(p => ({ x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, a: p.a || lastA }))); redraw(r); };
        const posClick = e => {
          const r = e.target.closest('[data-ev]'); if (!r) return false;
          if (e.target.closest('[data-posopen]')) { const k = r.dataset.ev; openPos.has(k) ? openPos.delete(k) : openPos.add(k); redraw(r); return true; }
          const d = e.target.closest('[data-posdel]'); if (d) { const k = r.dataset.ev; P[k] = P[k].filter((_, i) => i !== +d.dataset.posdel); redraw(r); return true; }
          if (e.target.closest('[data-posadd]')) { const inp = $('[data-posin]', r), pts = parseCoords(inp.value); if (!pts.length) { inp.classList.add('err'); inp.placeholder = 'Escribe X / Z, ej. 4580 / 10300'; return true; } addPts(r, pts); return true; }
          const svg = e.target.closest('svg[data-map]'); if (svg && r.querySelector('.evpos')) { addPts(r, [svgCoord(svg, e)]); return true; }
          return false;
        };
        body.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('[data-posin]')) { e.preventDefault(); e.stopPropagation(); $('[data-posadd]', e.target.closest('[data-ev]')).click(); } };
        body.onclick = e => { if (posClick(e)) return; const c = e.target.closest('[data-flt]'); if (!c) return; filt = c.dataset.flt; $$('[data-flt]', body).forEach(x => x.classList.toggle('on', x === c)); draw(); };
        $('#evQ', body).oninput = e => { q = e.target.value.trim(); if (q && filt !== 'all') { filt = 'all'; $$('[data-flt]', body).forEach(x => x.classList.toggle('on', x.dataset.flt === 'all')); } draw(); };
        const take = e => {
          const r = e.target.closest('[data-ev]'); if (!r) return null;
          const x = E[r.dataset.ev], v = Math.max(0, Math.round(+e.target.value || 0));
          if (e.target.dataset.act !== undefined) x.active = e.target.checked;
          else if (e.target.dataset.nom !== undefined) x.nominal = v;
          else if (e.target.dataset.min !== undefined) x.min = v;
          else if (e.target.dataset.max !== undefined) x.max = v;
          else if (e.target.dataset.cmax !== undefined) x.cmax[e.target.dataset.cmax] = v;
          else if (e.target.dataset.safe !== undefined) x.safe = v;
          return r;
        };
        body.oninput = e => { if (e.target.id !== 'evQ' && !e.target.matches('[data-posin],[data-posa]')) take(e); };
        body.onchange = e => {
          if (e.target.matches('[data-posin],[data-posa]')) return;
          const r = take(e); if (!r) return;
          const ev = evs[r.dataset.ev], open = r.querySelector('details').open;
          r.outerHTML = row(ev);
          if (open) $(`[data-ev="${CSS.escape(r.dataset.ev)}"] details`, body).open = true;
          const n = list.filter(changed).length;
          $('#evSum', body).textContent = n ? `✏️ ${n} evento(s) cambiado(s)` : 'Sin cambios todavía.';
        };
        draw();
      },
      validate: () => list.some(changed) ? null : 'No cambiaste nada todavía.'
    });
    if (!b) return;
    const T = Object.assign({}, files), changes = [];
    // ubicaciones nuevas / quitadas → cfgeventspawns.xml
    const posEv = list.filter(posChanged);
    if (posEv.length) {
      if (T['cfgeventspawns.xml'] == null) return info('Falta cfgeventspawns.xml', '<p>No encontré <code>cfgeventspawns.xml</code> en tu misión, así que no puedo guardar ubicaciones.</p>');
      let sp = T['cfgeventspawns.xml'];
      for (const e of posEv) {
        const k = key(e.name), L = P[k], b0 = new Set(P0[k] || []);
        const reB = new RegExp(`([ \\t]*)<event\\s+name\\s*=\\s*"${e.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*>[\\s\\S]*?<\\/event>`, 'i');
        const m = sp.match(reB), ind = m ? m[1] : '\t', nl = /\r\n/.test(sp) ? '\r\n' : '\n';
        const newL = L.filter(p => !b0.has(p)).map(p => `${ind}\t<pos x="${p.x}" z="${p.z}" a="${p.a || 0}" />${nl}`).join('');
        let blk;
        if (m) { // solo quito las líneas quitadas y agrego las nuevas: lo demás (comentarios, orden) se queda igual
          blk = m[0];
          for (const p of (P0[k] || []).filter(p => !L.includes(p))) { const i = blk.indexOf(p.raw); if (i < 0) continue; const ls = blk.lastIndexOf('\n', i) + 1, le = blk.indexOf('\n', i); blk = blk.slice(0, ls) + (le < 0 ? '' : blk.slice(le + 1)); }
          blk = blk.replace(/([ \t]*)<\/event>$/i, (all) => newL + all);
        } else blk = `${ind}<event name="${e.name}">${nl}${newL}${ind}</event>`;
        const before = m ? m[0] : '';
        if (m) sp = sp.replace(m[0], blk); else sp = sp.replace(/<\/eventposdef>\s*$/i, `${blk}${nl}</eventposdef>${nl}`);
        const added = L.filter(p => !b0.has(p)).length, gone = (P0[k] || []).filter(p => !L.includes(p)).length;
        const d = DIAG.lineDiff(before, blk);
        changes.push({ rel: 'cfgeventspawns.xml', head: `── ${e.name}: ${added ? `+${added} ubicación(es)` : ''}${added && gone ? ', ' : ''}${gone ? `−${gone} quitada(s)` : ''}${m ? '' : ' (evento nuevo en el archivo)'}`, del: d.del, add: d.add });
      }
      T['cfgeventspawns.xml'] = sp;
    }
    for (const e of list.filter(changed)) {
      const x = E[key(e.name)];
      const r = eventEdit(e, x);
      if (r.block === e.block) continue;
      T[e.rel] = T[e.rel].replace(e.block, r.block);
      const d = DIAG.lineDiff(e.block, r.block);
      const what = [];
      if (x.active !== e.active) what.push(x.active ? 'se prende' : 'se apaga');
      if (x.nominal !== e.nominal) what.push(`${/^Vehicle/i.test(e.name) ? 'máximo en el mapa' : 'cuántos'} ${e.nominal} → ${x.nominal}`);
      changes.push({ rel: e.rel, head: `── ${e.name}: ${what.join(', ') || 'mín/máx'}${r.notes.length ? ' (' + r.notes.join('; ') + ')' : ''}`, del: d.del, add: d.add });
    }
    const evName = n => n.replace(/^(Vehicle|Static|Item|Animal|Infected)/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
    ANN = list.filter(changed).map(e => { const x = E[key(e.name)], k = key(e.name), add = (P[k] || []).filter(p => !(P0[k] || []).includes(p)).length, bits = [];
      if (x.active !== e.active) return { t: x.active ? 'nov' : 'cam', text: `${evName(e.name)}: ${x.active ? 'ahora salen en el servidor' : 'ya no salen por ahora'}.` };
      if (x.nominal > e.nominal) bits.push(`ahora puede haber hasta ${x.nominal} en el mapa`); else if (x.nominal < e.nominal) bits.push(`ahora hay menos (máximo ${x.nominal})`);
      if (add) bits.push(`${add} lugar(es) nuevo(s) donde salen`);
      return { t: 'cam', text: `${evName(e.name)}: ${bits.join(' y ') || 'ajustes en cómo salen'}.` }; });
    await reviewAndSave(mis, files, T, changes, '🎚️ Revisa los cambios de eventos');
  }

  // ---------- 2.2: Agregar un arma nueva ----------
  const isGun = i => ['rifle', 'pistol', 'launcher'].includes(i.kind);
  const SLOT_ES = [[/optic/i, '🔭 Mira'], [/muzzle|suppress/i, '🔇 Supresor / boca'], [/buttstock/i, '🪵 Culata'], [/handguard/i, '✋ Guardamano'], [/flashlight|light/i, '🔦 Linterna'], [/bayonet/i, '🗡️ Bayoneta'], [/wrap/i, '🎨 Camuflaje']];
  const slotEs = s => (SLOT_ES.find(x => x[0].test(s)) || [0, '🔧 ' + s])[1];
  const CHANCES = [[0, 'Nunca'], [0.15, 'A veces (15%)'], [0.3, 'Seguido (30%)'], [0.7, 'Casi siempre (70%)'], [1, 'Siempre']];
  const RARITY = [[1, 1, 'Muy rara (1 en el mapa)'], [2, 1, 'Rara (2)'], [4, 2, 'Normal (4)'], [8, 4, 'Común (8)']];
  const nearChance = c => CHANCES.reduce((a, x) => Math.abs(x[0] - c) < Math.abs(a[0] - c) ? x : a)[0];
  function slotCandidates(slot) {
    const s = key(slot), list = (D.SLOT_ITEMS[s] || []).slice();
    for (const o of Object.values(S.items)) if ((o.inventorySlot || []).some(x => key(x) === s) && !list.some(n => key(n) === key(o.name))) list.unshift(o.name);
    return list;
  }
  async function pickGunPbo() {
    const b = await modal('🔫 Agregar un arma nueva', `<p>Primero dame el <b>PBO del arma</b> (el archivo .pbo del mod). La app lee sus cargadores y accesorios.</p>
      <p><button id="wzPick" class="primary">📁 Elegir el PBO</button><input type="file" id="wzFile" accept=".pbo,.cpp,.bin" multiple hidden></p>
      <div id="wzMsg" class="muted small"></div><div id="mErr" class="merr"></div>`, {
      okText: 'Seguir',
      onOpen: body => {
        $('#wzPick', body).onclick = () => $('#wzFile', body).click();
        $('#wzFile', body).onchange = async e => {
          $('#wzMsg', body).textContent = 'Leyendo…';
          await handleFiles(e.target.files); e.target.value = '';
          const g = itemsArr().filter(isGun);
          $('#wzMsg', body).innerHTML = g.length ? `✔ Encontré: <b>${g.map(i => esc(i.name)).join(', ')}</b>. Toca <b>Seguir</b>.` : 'No encontré armas en ese archivo. ¿Es el PBO correcto?';
        };
      },
      validate: () => itemsArr().some(isGun) ? null : 'Elige el PBO del arma.'
    });
    return !!b;
  }
  async function addWeapon(preselect) {
    if (!itemsArr().some(isGun) && !(await pickGunPbo())) return;
    const guns = itemsArr().filter(isGun);
    let gun = guns.find(g => key(g.name) === key(preselect || '')) || guns.find(g => g.isNew) || guns[0];
    let W;
    const initW = it => {
      if (!it.type) applySuggest(it);
      const t = it.type, sp = it.spawn || D.suggestSpawnable(it, S.items);
      const mags = (it.magazines || []).filter(m => typeof m === 'string');
      const magGrp = (sp.attachments || []).find(g => g.items.some(x => mags.some(m => key(m) === key(x.name))));
      const slots = {};
      for (const sl of (it.attachments || []).filter(x => !/mag/i.test(x))) {
        const cand = slotCandidates(sl);
        if (!cand.length) continue;
        const g = (sp.attachments || []).find(gg => gg !== magGrp && gg.items.some(x => cand.some(c => key(c) === key(x.name))));
        slots[sl] = { cand, chance: g ? nearChance(g.chance) : 0, items: new Set(g ? g.items.map(x => x.name) : cand.slice(0, 2)) };
      }
      const r = RARITY.find(x => x[0] === +t.nominal);
      W = {
        usage: new Set(t.usage), value: new Set(t.value), nominal: +t.nominal || 4, min: +t.min || 1, rarityCustom: !r,
        mags, magChance: magGrp ? nearChance(magGrp.chance) : (mags.length ? 0.7 : 0), magSel: new Set(magGrp ? magGrp.items.map(x => x.name) : mags.slice(0, 1)),
        loose: mags.some(m => S.items[key(m)]), slots, note: ''
      };
    };
    initW(gun);
    const tObj = () => ({ name: gun.name, nominal: W.nominal, category: 'weapons', usage: [...W.usage], value: [...W.value], tag: [] });
    const body0 = () => `
      <p><b>1.</b> Arma <select id="wzGun">${guns.map(g => `<option value="${esc(key(g.name))}" ${g === gun ? 'selected' : ''}>${esc(g.name)}${g.displayName ? ' — ' + esc(g.displayName) : ''}</option>`).join('')}</select></p>
      <div id="wzBody"></div><div id="mErr" class="merr"></div>`;
    const draw = body => {
      const unknownMags = W.mags.filter(m => !S.items[key(m)]);
      $('#wzBody', body).innerHTML = `
        <h3>2. ¿Dónde sale?</h3>
        <div class="chips" id="wzUsage">${D.USAGES.map(u => `<span class="chip ${W.usage.has(u) ? 'on' : ''}" data-v="${u}">${D.USAGE_ES[u]}</span>`).join('')}</div>
        <div class="chips" id="wzValue" style="margin-top:6px">${D.VALUES.map(v => `<span class="chip ${v} ${W.value.has(v) ? 'on' : ''}" data-v="${v}">${v}</span>`).join('')}</div>
        <div class="muted small">Tier1 costa · Tier2 interior · Tier3 norte · Tier4 NWAF/Tisy. Sin tier = sale en todo el mapa. Zona contaminada, Parque e Histórico van <b>sin tier</b>.</div>
        ${W.note ? `<div class="notes">ℹ️ ${esc(W.note)}</div>` : ''}
        <div id="wzRisk">${riskHtml(tObj(), gun.name)}</div>
        <h3>3. ¿Qué tan seguido?</h3>
        <select id="wzRare">${RARITY.map(r => `<option value="${r[0]}" ${!W.rarityCustom && W.nominal === r[0] ? 'selected' : ''}>${r[2]}</option>`).join('')}${W.rarityCustom ? `<option value="c" selected>Como está (${W.nominal})</option>` : ''}</select>
        <h3>4. Cargador puesto</h3>
        ${W.mags.length ? `<div class="wzslot"><div class="hd"><b>🔋 Cargador</b><select data-mc>${CHANCES.map(c => `<option value="${c[0]}" ${c[0] === W.magChance ? 'selected' : ''}>${c[1]}</option>`).join('')}</select></div>
          <div class="its">${W.mags.map(m => `<label><input type="checkbox" data-mag="${esc(m)}" ${W.magSel.has(m) ? 'checked' : ''}> ${esc(m)}</label>`).join('')}</div></div>
          <label class="mcheck small"><input type="checkbox" id="wzLoose" ${W.loose ? 'checked' : ''}> Que los cargadores del mod también salgan sueltos en el loot (mismas zonas)</label>
          ${unknownMags.length ? `<div class="muted small">${unknownMags.map(esc).join(', ')} no vienen en este mod: ya deberías tener su type (vanilla u otro mod).</div>` : ''}`
        : '<p class="muted small">El config del arma no dice qué cargadores usa.</p>'}
        <h3>5. Accesorios</h3>
        ${Object.keys(W.slots).length ? Object.entries(W.slots).map(([sl, o]) => `<div class="wzslot"><div class="hd"><b>${esc(slotEs(sl))}</b> <span class="muted small">${esc(sl)}</span><select data-sc="${esc(sl)}">${CHANCES.map(c => `<option value="${c[0]}" ${c[0] === o.chance ? 'selected' : ''}>${c[1]}</option>`).join('')}</select></div>
          <div class="its">${o.cand.map(n => `<label><input type="checkbox" data-si="${esc(sl)}" data-n="${esc(n)}" ${o.items.has(n) ? 'checked' : ''}> ${esc(n)}</label>`).join('')}</div></div>`).join('')
        : '<p class="muted small">No conozco accesorios para los slots de esta arma.</p>'}
        ${(gun.attachments || []).filter(x => !/mag/i.test(x) && !W.slots[x]).length ? `<div class="muted small">Slots sin accesorios conocidos: ${(gun.attachments || []).filter(x => !/mag/i.test(x) && !W.slots[x]).map(esc).join(', ')}</div>` : ''}`;
    };
    const drawRisk = body => { const el = $('#wzRisk', body); if (el) el.innerHTML = riskHtml(tObj(), gun.name); };
    const b = await modal('🔫 Agregar un arma nueva', body0(), {
      wide: true, okText: '💾 Listo → Exportar',
      onOpen: body => {
        draw(body);
        body.onclick = e => {
          const rf = e.target.closest('[data-rfix]');
          if (rf) { const t = tObj(); DIAG.applyRiskFix(t, rf.dataset.rfix); W.usage = new Set(t.usage); W.value = new Set(t.value); W.note = ''; draw(body); return; }
          const c = e.target.closest('.chip'); if (!c) return;
          const set = c.closest('#wzUsage') ? W.usage : c.closest('#wzValue') ? W.value : null; if (!set) return;
          set.has(c.dataset.v) ? set.delete(c.dataset.v) : set.add(c.dataset.v);
          W.note = '';
          // si solo quedan zonas del mapa (contaminada, parque, histórico), quitar los tiers como en vanilla
          const u = [...W.usage].map(key);
          if (set === W.usage && u.length && u.every(x => DIAG.AREA_USAGES.includes(x)) && W.value.size) { W.value.clear(); W.note = 'Quité los tiers: la zona contaminada, el parque y lo histórico no los usan (con tier no saldría nunca).'; }
          draw(body);
        };
        body.onchange = e => {
          const el = e.target;
          if (el.id === 'wzGun') { gun = guns.find(g => key(g.name) === el.value); initW(gun); draw(body); return; }
          if (el.id === 'wzRare') { if (el.value !== 'c') { const r = RARITY.find(x => x[0] === +el.value); W.nominal = r[0]; W.min = r[1]; W.rarityCustom = false; } drawRisk(body); return; }
          if (el.id === 'wzLoose') { W.loose = el.checked; return; }
          if (el.dataset.mc !== undefined) W.magChance = +el.value;
          if (el.dataset.mag) el.checked ? W.magSel.add(el.dataset.mag) : W.magSel.delete(el.dataset.mag);
          if (el.dataset.sc) W.slots[el.dataset.sc].chance = +el.value;
          if (el.dataset.si) { const o = W.slots[el.dataset.si]; el.checked ? o.items.add(el.dataset.n) : o.items.delete(el.dataset.n); }
        };
      },
      validate: () => {
        if (!W.usage.size && !W.value.size) return 'Elige al menos una zona o un tier (si no, saldría en todo el mapa).';
        if (W.magChance > 0 && !W.magSel.size) return 'Marca qué cargador sale puesto, o pon "Nunca".';
        for (const [sl, o] of Object.entries(W.slots)) if (o.chance > 0 && !o.items.size) return `${slotEs(sl)}: marca al menos un accesorio o pon "Nunca".`;
        return null;
      }
    });
    if (!b) return;
    // guardar en el trabajo
    const t = gun.type;
    Object.assign(t, { nominal: W.nominal, min: Math.min(W.min, W.nominal), category: 'weapons', usage: [...W.usage], value: [...W.value] });
    Object.assign(gun, { edited: true, isNew: true, skipExport: false });
    const groupsOut = [];
    const grp = (chance, names) => { const l = [...names]; if (chance > 0 && l.length) groupsOut.push({ chance, items: l.map(n => ({ name: n, chance: +(1 / l.length).toFixed(2) })) }); };
    grp(W.magChance, W.magSel);
    for (const o of Object.values(W.slots)) grp(o.chance, o.items);
    const old = gun.spawn || D.suggestSpawnable(gun, S.items);
    gun.spawn = { damageMin: old.damageMin != null ? old.damageMin : 0, damageMax: old.damageMax != null ? old.damageMax : 0.5, hoarder: false, cargo: old.cargo || [], attachments: groupsOut };
    const looseMags = [];
    for (const m of W.mags) {
      const mi = S.items[key(m)]; if (!mi) continue;
      if (W.loose) {
        if (!mi.type) applySuggest(mi);
        Object.assign(mi.type, { nominal: Math.max(2, W.nominal * 3), min: Math.max(1, W.nominal), category: 'weapons', usage: [...W.usage], value: [...W.value] });
        Object.assign(mi, { edited: true, isNew: true, skipExport: false });
        looseMags.push(m);
      } else if (mi.type) { mi.type.nominal = 0; mi.type.min = 0; mi.edited = true; }
    }
    save(); selType = key(gun.name);
    toast(`✔ ${gun.name} listo${looseMags.length ? ' + ' + looseMags.length + ' cargador(es)' : ''}`);
    await exportWizard();
  }

  // ---------- 2.3: Fotos de mi misión (volver atrás) ----------
  const fmtMB = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const fmtDate = t => new Date(t).toLocaleString(LOC(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  async function openSnapshots() {
    if (!(window.dzapi && window.dzapi.snapList)) return info('Fotos de mi misión', '<p>Esto funciona en la app de escritorio.</p>');
    for (;;) {
      const L = await window.dzapi.snapList();
      if (!L.ok) return info('Error', `<p>${esc(L.error)}</p>`);
      let act = null;
      const icon = x => x.kind === 'subida' ? '⬆️' : x.auto ? '🛟' : '📸';
      const b = await modal('🕰️ Fotos de mi misión', `
        <p class="small">Una <b>foto</b> es una copia completa de tu misión (types, eventos, cfggameplay, clima…) para <b>volver a como estaba</b> cuando quieras. Ejemplo: saca una antes del invierno y en enero vuelves a ella.</p>
        <p class="small muted">La persistencia (<code>storage_1</code>: bases, carros, jugadores) <b>nunca</b> se copia ni se toca.</p>
        <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
          <input id="snName" placeholder="Nombre de la foto (ej: Antes del invierno)" style="flex:1;min-width:220px" spellcheck="false">
          <button id="snSrv" class="primary" ${srvReady() ? '' : 'disabled title="Configura el servidor en la pestaña 7"'}>📸 Foto del servidor</button>
          <button id="snPc">📸 Foto de una carpeta</button>
        </div>
        <div class="evlist" style="margin-top:10px">${L.list.length ? L.list.map(x => `<div class="evrow" style="grid-template-columns:1fr auto" data-snap="${esc(x.id)}">
          <div class="nm"><b>${icon(x)} ${esc(x.name)}</b><span>${esc(fmtDate(x.date))} · ${x.source === 'pc' ? 'carpeta de tu PC' : 'servidor'} · ${x.count} archivo(s)${x.created ? ` + ${x.created} nuevo(s)` : ''} · ${fmtMB(x.bytes)}${x.skipped ? ` · ${x.skipped} saltado(s)` : ''}</span></div>
          <div class="row" style="gap:4px"><button data-do="srv" ${srvReady() ? '' : 'disabled'}>↩️ Volver (servidor)</button><button data-do="pc">↩️ Volver (carpeta)</button><button data-do="del" title="Borrar esta foto">🗑</button></div>
        </div>`).join('') : '<div class="evrow muted" style="grid-template-columns:1fr">Todavía no tienes fotos. Saca una antes de cualquier cambio grande.</div>'}</div>
        <p class="muted small">📸 tus fotos · ⬆️ automáticas antes de cada subida · 🛟 automáticas antes de volver (se guardan las últimas 30 automáticas). Están en Documentos\\DayZ Types Studio\\fotos.</p><div id="mErr" class="merr"></div>`, {
        wide: true, okText: 'Cerrar', noCancel: true,
        onOpen: body => {
          $('#snName', body).value = 'Foto del ' + new Date().toLocaleDateString(LOC(), { day: 'numeric', month: 'long' });
          body.onclick = e => {
            const t = e.target.closest('button'); if (!t) return;
            const row = t.closest('[data-snap]');
            if (t.id === 'snSrv' || t.id === 'snPc') act = { kind: 'new', src: t.id === 'snSrv' ? 'srv' : 'pc', name: $('#snName', body).value.trim() };
            else if (row && t.dataset.do) act = { kind: t.dataset.do, id: row.dataset.snap, name: (L.list.find(x => x.id === row.dataset.snap) || {}).name };
            else return;
            $('#mOk').click();
          };
        }
      });
      if (!b || !act) return;
      if (act.kind === 'new') {
        const r = await withBusy(act.src === 'srv' ? 'Bajando toda la misión del servidor (puede tardar 1–3 minutos)…' : 'Copiando la carpeta…', () => window.dzapi.snapCreate(act.src, act.name));
        if (r && r.ok) await info('✔ Foto guardada', `<p>«${esc(act.name)}»: ${r.count} archivo(s), ${fmtMB(r.bytes)}.</p>${r.skipped && r.skipped.length ? `<details><summary class="muted small">No se copió (${r.skipped.length})</summary><ul class="small">${r.skipped.slice(0, 40).map(x => `<li><code>${esc(x)}</code></li>`).join('')}</ul></details>` : ''}`);
        else if (r && r.error) await info('No se pudo sacar la foto', `<p>${esc(r.error)}</p>`);
        continue;
      }
      if (act.kind === 'del') {
        const ok = await modal('🗑 Borrar foto', `<p>¿Borrar la foto «${esc(act.name)}»? No se puede deshacer. Tu servidor no se toca.</p>`, { okText: 'Borrar' });
        if (ok) await window.dzapi.snapDelete(act.id);
        continue;
      }
      await restoreSnapshot(act.id, act.kind);
    }
  }
  async function restoreSnapshot(id, target) {
    const P = await withBusy(target === 'srv' ? 'Primero guardo una foto de cómo está tu servidor ahora (por si quieres volver), y comparo…' : 'Comparando…', () => window.dzapi.snapPlan(id, target === 'srv' ? 'srv' : 'pc'));
    if (!P || !P.ok) { if (P && P.error) await info('No se pudo comparar', `<p>${esc(P.error)}</p>`); return; }
    const list = (arr, k, txt) => arr.length ? `<h3>${txt} (${arr.length})</h3><div class="its small" style="max-height:28vh;overflow:auto">${arr.map(r => `<label style="display:block"><input type="checkbox" data-${k}="${esc(r)}" checked> <code>${esc(r)}</code></label>`).join('')}</div>` : '';
    if (!P.changed.length && !P.missing.length && !P.removes.length) return info('Ya está igual', `<p>${target === 'srv' ? 'Tu servidor' : 'Esa carpeta'} ya está igual que la foto «${esc(P.name)}». No hay nada que cambiar.</p>`);
    const b = await modal(`↩️ Volver a «${P.name}»`, `
      <p>${target === 'srv' ? 'En tu <b>servidor</b>' : 'En esa <b>carpeta</b>'} se ponen los archivos como estaban en la foto. Desmarca lo que no quieras.</p>
      ${list(P.changed, 'rel', '✏️ Se ponen como estaban')}
      ${list(P.missing, 'rel', '➕ Ya no existen y se vuelven a poner')}
      ${list(P.removes, 'rm', '📦 Se crearon en esa subida: se renombran a .bak')}
      <p class="muted small">${P.same} archivo(s) ya están iguales.${P.extra.length ? ` ${P.extra.length} archivo(s) que agregaste después de la foto <b>no se tocan</b> (no se borra nada).` : ''}</p>
      ${P.safety ? '<p class="small">🛟 Ya guardé una foto de cómo estaba el servidor justo ahora, por si quieres regresar.</p>' : '<p class="small">Cada archivo que se cambia queda con copia <code>.bak</code>.</p>'}
      <p class="small"><b>La persistencia no se toca.</b> Después <b>reinicia el servidor</b>. Lo que ya está tirado en el mapa (loot, eventos) se va solo cuando se le acaba el tiempo.</p><div id="mErr" class="merr"></div>`, {
      wide: true, okText: target === 'srv' ? '⬆️ Volver ahora' : '💾 Volver ahora',
      validate: body => $$('[data-rel]:checked,[data-rm]:checked', body).length ? null : 'Marca al menos un archivo.'
    });
    if (!b) return;
    const rels = $$('[data-rel]:checked', b).map(x => x.dataset.rel), rms = $$('[data-rm]:checked', b).map(x => x.dataset.rm);
    const r = await withBusy(target === 'srv' ? 'Subiendo al servidor…' : 'Copiando…', () => window.dzapi.snapRestore(id, rels, rms));
    if (!r.ok && r.conflicts) return info('⚠️ Alguien cambió el servidor', `<p>Estos archivos cambiaron en el servidor mientras revisabas, así que no subí nada:</p><ul>${r.conflicts.map(f => `<li><code>${esc(f)}</code></li>`).join('')}</ul><p>Vuelve a intentarlo.</p>`);
    if (!r.ok) return info('Error', `<p>${esc(r.error)}</p>`);
    DG.mis = null;
    await info('✔ Listo', `<p>Volví ${r.uploaded.length} archivo(s) a como estaban en «${esc(P.name)}»${r.renamed && r.renamed.length ? ` y renombré ${r.renamed.length} a .bak` : ''}.</p>${target === 'srv' ? '<p><b>Reinicia el servidor</b> desde el panel de tu hosting.</p>' : '<p>Súbelos a tu servidor y reinícialo.</p>'}`);
  }

  // ---------- 2.3: Temporada (Navidad / normal) ----------
  const SEASON_KEY = 'dzts-season';
  const SEASON_RE = /xmas|christmas|santa|gift|candy_?cane|gingerbread|snowman|ornament|tinsel|garland|navidad|reindeer/i;
  const SEASON_EV_RE = /christmas|xmas|santa|halloween|easter|navidad/i;
  function loadSeason() { try { return Object.assign({ types: {}, events: {}, off: [] }, JSON.parse(localStorage.getItem(SEASON_KEY)) || {}); } catch (_) { return { types: {}, events: {}, off: [] }; } }
  function lastTypes(files, order) {
    const out = {};
    for (const rel of order.types) {
      if (!files[rel]) continue;
      const t = files[rel], body = t.replace(/<!--[\s\S]*?-->/g, m => ' '.repeat(m.length));
      for (const m of body.matchAll(/<type\s+name\s*=\s*"([^"]+)"\s*>[\s\S]*?<\/type>/gi)) {
        const block = t.slice(m.index, m.index + m[0].length);
        out[key(m[1])] = Object.assign(DIAG.typeFromBlock(block), { rel, block });
      }
    }
    return out;
  }
  const setTypeTag = (block, tg, v) => block.replace(new RegExp(`(<${tg}>)\\s*[^<]*?\\s*(</${tg}>)`, 'i'), `$1${v}$2`);
  async function openSeason() {
    if (!hasSrvApi()) return info('Temporada', '<p>Esto funciona en la app de escritorio.</p>');
    const mis = await getMission('🎄 Temporada');
    if (!mis) return;
    const files = DIAG.missionFiles(mis), order = DIAG.loadOrder(files['cfgeconomycore.xml']);
    const TY = lastTypes(files, order), EV = readEvents(files, order);
    const saved = loadSeason(), off = new Set((saved.off || []).map(key));
    const rows = new Map(); // key → fila
    const addType = (t, inc) => { if (rows.has('t:' + key(t.name))) return; const sv = saved.types[t.name] || saved.types[key(t.name)]; rows.set('t:' + key(t.name), { k: 't', name: t.name, t, inc, on: sv ? sv.nominal : (t.nominal > 0 ? t.nominal : 2), onMin: sv ? sv.min : (t.nominal > 0 ? t.min : 1) }); };
    const addEv = (e, inc) => { if (rows.has('e:' + key(e.name))) return; rows.set('e:' + key(e.name), { k: 'e', name: e.name, e, inc }); };
    for (const n of Object.keys(saved.types)) if (TY[key(n)]) addType(TY[key(n)], !off.has(key(n)));
    for (const n of Object.keys(saved.events)) if (EV[key(n)]) addEv(EV[key(n)], !off.has(key(n)));
    for (const t of Object.values(TY)) if (SEASON_RE.test(t.name)) addType(t, !off.has(key(t.name)));
    // los de "SeasonalEvent" pueden ser de otra temporada (aniversario, Halloween): salen sin marcar
    for (const t of Object.values(TY)) if (t.usage.some(u => key(u) === 'seasonalevent')) addType(t, Object.keys(saved.types).some(n => key(n) === key(t.name)) && !off.has(key(t.name)));
    for (const e of Object.values(EV)) if (SEASON_EV_RE.test(e.name)) addEv(e, !off.has(key(e.name)));
    const isOn = r => r.k === 't' ? r.t.nominal > 0 : r.e.active;
    const incl = () => [...rows.values()].filter(r => r.inc);
    let mode = incl().filter(isOn).length >= incl().length / 2 && incl().length ? 'off' : 'on';
    const allNames = [...Object.values(TY).map(t => t.name), ...Object.values(EV).map(e => e.name)];
    const rowHtml = (id, r) => `<div class="evrow ${r.inc ? '' : 'off'}" data-r="${esc(id)}" style="grid-template-columns:30px 1fr 150px 130px">
      <input type="checkbox" data-inc ${r.inc ? 'checked' : ''} title="Incluir en la temporada">
      <div class="nm"><b>${r.k === 'e' ? '🎪 ' : ''}${esc(r.name)}</b><span>${r.k === 'e' ? 'evento' : esc(r.t.category || 'item')} · ${esc(r.k === 'e' ? r.e.rel : r.t.rel)}</span></div>
      <span class="small">Ahora: ${r.k === 'e' ? (r.e.active ? '🟢 prendido' : '⚫ apagado') : (r.t.nominal > 0 ? `🟢 ${r.t.nominal} en el mapa` : '⚫ 0 (no sale)')}</span>
      ${r.k === 't' ? `<label class="small">Prendido: <input type="number" min="1" step="1" data-on value="${r.on}" style="width:60px"></label>` : '<span></span>'}
    </div>`;
    const b = await modal('🎄 Temporada (Navidad / normal)', `
      <p class="small">Prende o apaga de un solo golpe los items y eventos de temporada. <b>Apagar</b> = nominal 0 (no salen más) y el evento apagado. <b>Prender</b> = vuelven con la cantidad de "Prendido".</p>
      <div class="row" style="gap:16px;margin:6px 0"><label class="mcheck"><input type="radio" name="snMode" value="on" ${mode === 'on' ? 'checked' : ''}> 🎄 <b>Prender temporada</b></label><label class="mcheck"><input type="radio" name="snMode" value="off" ${mode === 'off' ? 'checked' : ''}> ⛔ <b>Apagar temporada</b> (volver a normal)</label></div>
      <div class="row" style="gap:6px"><input id="seAdd" list="seList" placeholder="➕ Agregar otro item o evento (ej: ropa blanca de invierno)…" style="flex:1" spellcheck="false"><datalist id="seList">${allNames.slice(0, 6000).map(n => `<option value="${esc(n)}">`).join('')}</datalist><button id="seAddB">Agregar</button></div>
      <div class="evlist" id="seRows" style="margin-top:8px"></div>
      <div id="seSum" class="muted small" style="margin-top:6px"></div>
      <p class="muted small">Lo que ya está tirado en el mapa no desaparece al apagar: se va cuando se le acaba el lifetime. El <b>frío del mod de invierno</b> no se controla aquí: para eso usa <b>Fotos de mi misión</b> y vuelve a la foto de antes del invierno.</p>
      <div id="mErr" class="merr"></div>`, {
      wide: true, okText: 'Revisar cambios',
      onOpen: body => {
        const draw = () => {
          $('#seRows', body).innerHTML = rows.size ? [...rows].map(([id, r]) => rowHtml(id, r)).join('') : '<div class="evrow muted" style="grid-template-columns:1fr">No encontré items de temporada en tu misión. Agrégalos con el buscador de arriba.</div>';
          const n = incl().length; $('#seSum', body).textContent = `${n} incluido(s): ${incl().filter(r => r.k === 't').length} item(s), ${incl().filter(r => r.k === 'e').length} evento(s).`;
        };
        const addOne = () => {
          const v = key($('#seAdd', body).value.trim()); if (!v) return;
          if (TY[v]) addType(TY[v], true); else if (EV[v]) addEv(EV[v], true); else { $('#mErr', body).textContent = 'No existe ese item o evento en tu misión.'; return; }
          $('#mErr', body).textContent = ''; $('#seAdd', body).value = ''; draw();
        };
        body.onclick = e => { if (e.target.id === 'seAddB') addOne(); };
        $('#seAdd', body).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); addOne(); } };
        body.onchange = e => {
          if (e.target.name === 'snMode') { mode = e.target.value; return; }
          const rr = e.target.closest('[data-r]'); if (!rr) return;
          const r = rows.get(rr.dataset.r);
          if (e.target.dataset.inc !== undefined) { r.inc = e.target.checked; rr.classList.toggle('off', !r.inc); }
          if (e.target.dataset.on !== undefined) { r.on = Math.max(1, Math.round(+e.target.value || 1)); r.onMin = Math.max(1, Math.ceil(r.on / 2)); }
          draw();
        };
        draw();
      },
      validate: () => incl().length ? null : 'Incluye al menos un item o evento.'
    });
    if (!b) return;
    // recordar la temporada para la próxima vez
    const sv = { types: {}, events: {}, off: [...rows.values()].filter(r => !r.inc).map(r => r.name) };
    for (const r of rows.values()) { if (r.k === 't') sv.types[r.name] = { nominal: r.on, min: Math.min(r.onMin, r.on) }; else sv.events[r.name] = true; }
    try { localStorage.setItem(SEASON_KEY, JSON.stringify(sv)); } catch (_) { }
    const T = Object.assign({}, files), changes = [];
    for (const r of incl()) {
      if (r.k === 't') {
        const nom = mode === 'on' ? r.on : 0, mn = mode === 'on' ? Math.min(r.onMin, r.on) : 0;
        let nb = setTypeTag(setTypeTag(r.t.block, 'nominal', nom), 'min', mn);
        if (nb === r.t.block) continue;
        T[r.t.rel] = T[r.t.rel].replace(r.t.block, nb);
        const d = DIAG.lineDiff(r.t.block, nb);
        changes.push({ rel: r.t.rel, head: `── ${r.name}: ${mode === 'on' ? `prender (${nom})` : 'apagar (0)'}`, del: d.del, add: d.add });
      } else {
        const want = mode === 'on';
        if (r.e.active === want) continue;
        const nb = setTag(r.e.block, 'active', want ? 1 : 0);
        T[r.e.rel] = T[r.e.rel].replace(r.e.block, nb);
        const d = DIAG.lineDiff(r.e.block, nb);
        changes.push({ rel: r.e.rel, head: `── evento ${r.name}: ${want ? 'prender' : 'apagar'}`, del: d.del, add: d.add });
      }
    }
    if (!changes.length) return info('Ya está así', `<p>Todo lo incluido ya está ${mode === 'on' ? 'prendido' : 'apagado'}. No hay nada que cambiar.</p>`);
    await reviewAndSave(mis, files, T, changes, mode === 'on' ? '🎄 Revisa: prender temporada' : '⛔ Revisa: apagar temporada');
  }

  // ---------- 2.4: herramientas de la pestaña Servidor ----------
  async function toolMission(purpose) {
    if (DG.mis && DG.res) return { mis: DG.mis, files: DG.res.files, order: DG.res.order };
    const mis = await getMission(purpose);
    if (!mis) return null;
    DG.mis = mis; noteMission(mis);
    DG.res = DIAG.analyzeMission(mis, { known: n => !!S.items[key(n)] || VANILLA_OK.has(key(n)) });
    return { mis, files: DG.res.files, order: DG.res.order };
  }
  const nf = n => (+n || 0).toLocaleString(LOC());
  const table = (head, rows) => `<div class="tblw"><table class="tbl"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;

  // 🔍 buscar un item en toda la misión
  async function toolFind(q0) {
    if (!hasSrvApi()) return info('Buscar', '<p>Esto funciona en la app de escritorio.</p>');
    const M = await toolMission('🔍 Buscar un item en mi misión');
    if (!M) return;
    const names = new Set();
    for (const rel of M.order.types) for (const m of String(M.files[rel] || '').matchAll(/<type\s+name\s*=\s*"([^"]+)"/gi)) names.add(m[1]);
    const render = q => {
      const R = DIAG.findItem(q, M.files, M.order);
      if (!q.trim()) return '<p class="muted small">Escribe un classname (ej. LZ_G36, M4A1, CivilianSedan).</p>';
      const T = R.types;
      const last = T[T.length - 1];
      const fmtT = t => `<b>nominal ${t.nominal}</b> (mín ${t.min}) · ${esc(t.category || 'sin categoría')} · ${t.usage.length ? esc(t.usage.join(', ')) : 'todas las zonas'} · ${t.value.length ? esc(t.value.join(', ')) : 'todos los tiers'}`;
      const risk = last ? itemRisks(last) : [];
      return `<h3>📄 Type ${T.length > 1 ? `<span class="badge warn">⚠ está ${T.length} veces: vale el último</span>` : ''}</h3>
        ${T.length ? `<ul>${T.map((t, i) => `<li${i < T.length - 1 ? ' class="muted"' : ''}><code>${esc(t.rel)}</code>: ${fmtT(t)}${i === T.length - 1 && T.length > 1 ? ' ← <b>este es el que vale</b>' : ''}</li>`).join('')}</ul>` : '<p class="risk">⛔ No tiene type en tu misión: no sale como loot (ni lo carga la economía).</p>'}
        ${risk.length ? riskHtml(last, last.name) : ''}
        <h3>🎒 Spawnable (con qué sale / dónde sale puesto)</h3>
        ${R.spawn.length ? `<ul>${R.spawn.map(x => `<li><code>${esc(x.rel)}</code>: ${esc(x.role)}${x.chance != null ? ` (chance ${esc(x.chance)})` : ''}${x.presets && x.presets.length ? ` · usa presets ${esc(x.presets.join(', '))}` : ''}</li>`).join('')}</ul>` : '<p class="muted small">No aparece en cfgspawnabletypes.</p>'}
        ${R.presets.length ? `<h3>🎲 Presets</h3><ul>${R.presets.map(x => `<li><code>${esc(x.rel)}</code>: está en el preset <b>${esc(x.preset)}</b> (${esc(x.kind)})</li>`).join('')}</ul>` : ''}
        <h3>🎪 Eventos</h3>
        ${R.events.length ? `<ul>${R.events.map(x => `<li><code>${esc(x.rel)}</code>: <b>${esc(x.name)}</b> ${x.active ? '🟢' : '⚫ apagado'} · nominal ${x.nominal}${x.child ? ` · <span class="muted small">${esc(x.child)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="muted small">No sale en ningún evento.</p>'}`;
    };
    await modal('🔍 Buscar un item en mi misión', `
      <input id="fdQ" list="fdList" placeholder="Classname… (ej. LZ_G36)" spellcheck="false" style="width:100%"><datalist id="fdList">${[...names].sort().slice(0, 8000).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <div id="fdOut" style="margin-top:8px;max-height:60vh;overflow:auto"></div>`, {
      wide: true, okText: 'Cerrar', noCancel: true,
      onOpen: body => { let tm; const go = () => { $('#fdOut', body).innerHTML = render($('#fdQ', body).value.trim()); }; $('#fdQ', body).oninput = () => { clearTimeout(tm); tm = setTimeout(go, 200); }; $('#fdQ', body).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(); } }; if (q0) $('#fdQ', body).value = q0; go(); }
    });
  }

  // 🤖 loadouts de los bots de Expansion
  const DANGER_KEY = 'dzts-danger';
  const getDanger = () => { try { return JSON.parse(localStorage.getItem(DANGER_KEY)) || []; } catch (_) { return []; } };
  const addDanger = names => { const s = new Set(getDanger()); names.forEach(n => s.add(n)); try { localStorage.setItem(DANGER_KEY, JSON.stringify([...s].slice(0, 200))); } catch (_) { } };
  async function toolBots() {
    if (!hasSrvApi()) return info('Bots', '<p>Esto funciona en la app de escritorio.</p>');
    await loadSrv();
    const canSrv = srvReady() && srv.logsPath;
    const b = await modal('🤖 Revisar los bots de Expansion', `
      <p class="small">Reviso los <b>loadouts</b> de los bots (lo que llevan puesto y en la mochila) y te aviso si tienen un arma peligrosa, un archivo roto o cosas que no existen en tu misión.</p>
      <label class="mlabel">Armas peligrosas a buscar (separadas por coma)<input id="btDanger" spellcheck="false" value="${esc(getDanger().join(', '))}" placeholder="ej. seis_AWM, seis_AWM_black"></label>
      <p class="muted small">Las que el diagnóstico de logs marca como "puede tumbar el servidor" se agregan solas a esta lista.</p>
      <div class="mlist"><label class="mcheck"><input type="radio" name="btSrc" value="srv" ${canSrv ? 'checked' : 'disabled'}> ☁️ Del servidor (<code>${esc((srv && srv.logsPath) || 'profiles')}/ExpansionMod/Loadouts</code>)</label>
      <label class="mcheck"><input type="radio" name="btSrc" value="pc" ${canSrv ? '' : 'checked'}> 📁 Una carpeta Loadouts de mi PC</label></div><div id="mErr" class="merr"></div>`, { okText: 'Revisar' });
    if (!b) return;
    const danger = $('#btDanger', b).value.split(/[,\s]+/).map(x => x.trim()).filter(Boolean);
    addDanger(danger);
    const src = $('input[name=btSrc]:checked', b).value;
    const r = src === 'srv' ? await withBusy('Bajando los loadouts de los bots…', () => window.dzapi.srvLoadouts()) : await window.dzapi.pickJsonFolder();
    if (!r || !r.ok) { if (r && r.error) await info('No pude leer los loadouts', `<p>${esc(r.error)}</p>`); return; }
    if (!r.found || !Object.keys(r.files).length) return info('Sin loadouts', `<p>No encontré archivos .json de loadouts en <code>${esc(r.dir || 'ExpansionMod/Loadouts')}</code>. ¿Tienes Expansion AI instalado? Revisa la carpeta de logs/profiles en la pestaña 7.</p>`);
    let known = null;
    if (DG.res) { const all = new Set(); for (const rel of DG.res.order.types) for (const m of String(DG.res.files[rel] || '').matchAll(/<type\s+name\s*=\s*"([^"]+)"/gi)) all.add(key(m[1])); known = n => all.has(key(n)) || VANILLA_OK.has(key(n)) || !!S.items[key(n)]; }
    const R = DIAG.loadoutCheck(r.files, { danger, known });
    const out = $('#diagOut');
    out.innerHTML = `<div class="dtitle">🤖 Bots de Expansion: ${esc(r.dir || '')}</div>
      <div class="dsum"><span>📄 ${R.files} loadouts</span><span>🎒 ${nf(R.items)} cosas revisadas</span><span>⛔ ${R.danger.length} armas peligrosas</span><span>⛔ ${R.bad.length} archivos rotos</span></div>
      ${!danger.length ? '<div class="notes">ℹ️ No me diste armas peligrosas para buscar: solo revisé archivos rotos y clases desconocidas.</div>' : ''}
      ${R.danger.length ? `<div class="dgroup"><h3>Armas peligrosas en los bots (${R.danger.length})</h3>${R.danger.map(d => `<div class="diss err"><div class="dt">⛔ ${esc(d.cls)} en ${esc(d.file)}${d.chance != null ? ` <span class="muted small">chance ${d.chance}</span>` : ''}</div><div class="dd">Está en: ${esc(d.path)}. Si un bot sale con esta arma y su cargador, el servidor se puede caer. Abre ese archivo y quita ese bloque, o cámbialo por otra arma (o pon su "Chance" en 0).</div></div>`).join('')}</div>` : (danger.length ? '<div class="notes">✔ Ningún bot lleva las armas peligrosas que me diste.</div>' : '')}
      ${R.bad.length ? `<div class="dgroup"><h3>Archivos rotos (${R.bad.length})</h3>${R.bad.map(e => `<div class="diss err"><div class="dt">⛔ ${esc(e.name)}${e.line ? `: error en la línea ${e.line}` : ''}</div><div class="dd">Expansion no puede leer este archivo, así que esos bots salen sin su equipo (o no salen). ${esc(e.hint)}${e.near ? `<pre class="diff">${esc(e.near)}</pre>` : ''}</div></div>`).join('')}</div>` : ''}
      ${known ? (R.unknown.length ? `<details class="chg"><summary>ℹ️ <b>${R.unknown.length} clases que no tienen type en tu misión</b> <span class="muted small">puede ser normal (accesorios de mods), o un nombre mal escrito</span></summary><ul class="small">${R.unknown.slice(0, 300).map(u => `<li><code>${esc(u.cls)}</code> <span class="muted">en ${esc(u.files.slice(0, 3).join(', '))}${u.files.length > 3 ? '…' : ''}</span></li>`).join('')}</ul></details>` : '<div class="notes">✔ Todo lo que llevan los bots tiene type en tu misión.</div>') : '<p class="muted small">Para revisar también los nombres mal escritos, toca primero <b>Revisar misión</b> y vuelve a revisar los bots.</p>'}`;
  }

  // 🧾 log de admin
  async function toolAdm() {
    if (!hasSrvApi()) return info('Log de admin', '<p>Esto funciona en la app de escritorio.</p>');
    await loadSrv();
    let lg;
    if (srvReady() && srv.logsPath) {
      const L = await withBusy('Buscando el log de admin…', () => window.dzapi.srvLogs());
      if (!L.ok) return info('No pude leer los logs', `<p>${esc(L.error)}</p>`);
      const adms = L.files.filter(f => /\.adm$/i.test(f.name));
      if (!adms.length) return info('Sin log de admin', `<p>No hay archivos .ADM en <code>${esc(srv.logsPath)}</code>. Puedes abrir uno de tu PC con <b>📁 Abrir logs de mi PC</b>.</p>`);
      const g = await withBusy(`Bajando ${adms[0].name}…`, () => window.dzapi.srvLog(adms[0].name));
      if (!g.ok) return info('No pude bajar el log', `<p>${esc(g.error)}</p>`);
      lg = { text: g.text, name: adms[0].name + (g.cut ? ' (última parte)' : '') };
    } else {
      lg = await window.dzapi.pickLog(); if (!lg || !lg.ok) return;
    }
    const R = DIAG.analyzeAdm(lg.text);
    if (!R.lines) return info('Ese no es un log de admin', '<p>No encontré líneas del log de admin (.ADM). Elige el archivo .ADM de tu servidor.</p>');
    const P = Object.values(R.players).sort((a, b) => b.kills - a.kills || b.conn - a.conn);
    const causes = {}; for (const d of R.deaths) causes[d.cause] = (causes[d.cause] || 0) + 1;
    const dis = R.builds.filter(x => x.kind === 'dismantled');
    $('#diagOut').innerHTML = `<div class="dtitle">🧾 Log de admin: ${esc(lg.name)}</div>
      <div class="dsum"><span>👥 ${P.length} jugadores</span><span>🔌 ${nf(P.reduce((a, p) => a + p.conn, 0))} conexiones</span><span>🔫 ${R.kills.length} muertes PvP</span><span>💀 ${R.deaths.length} otras muertes</span><span>🔨 ${dis.length} desarmes</span>${R.online ? `<span>📈 máx. ${R.online} conectados</span>` : ''}</div>
      ${R.suspicious.length ? `<div class="dgroup"><h3>Muertes a mucha distancia (más de 600 m) (${R.suspicious.length})</h3><p class="muted small">No quiere decir que sea trampa (un buen tirador con mira puede), pero vale la pena mirarlas.</p>${table(['Hora', 'Quién mató', 'A quién', 'Con', 'Distancia'], R.suspicious.map(k => `<tr><td>${k.t}</td><td><b>${esc(k.killer)}</b></td><td>${esc(k.victim)}</td><td>${esc(k.weapon)}</td><td class="bad">${Math.round(k.dist)} m</td></tr>`))}</div>` : ''}
      <div class="dgroup"><h3>Jugadores (${P.length})</h3>${table(['Jugador', 'Conexiones', 'Mató', 'Murió (PvP)', 'Murió (otras)', 'Construyó', 'Desarmó', 'Última vez'], P.map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${p.conn}</td><td>${p.kills}</td><td>${p.pvpDeaths}</td><td>${p.deaths - p.pvpDeaths}</td><td>${p.builds}</td><td>${p.dismantles ? `<b>${p.dismantles}</b>` : 0}</td><td>${p.lastSeen}</td></tr>`))}</div>
      ${R.kills.length ? `<div class="dgroup"><h3>Muertes PvP (${R.kills.length})</h3>${table(['Hora', 'Quién mató', 'A quién', 'Con', 'Distancia'], R.kills.slice(-300).reverse().map(k => `<tr><td>${k.t}</td><td><b>${esc(k.killer)}</b></td><td>${esc(k.victim)}</td><td>${esc(k.weapon)}</td><td${k.dist > 600 ? ' class="bad"' : ''}>${k.dist != null ? Math.round(k.dist) + ' m' : '—'}</td></tr>`))}</div>` : ''}
      ${Object.keys(causes).length ? `<div class="dgroup"><h3>Otras muertes</h3><p>${Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${esc(c)}: <b>${n}</b>`).join(' · ')}</p></div>` : ''}
      ${dis.length ? `<div class="dgroup"><h3>Desarmes de bases (${dis.length})</h3><p class="muted small">Desarmar no siempre es raid (los dueños también desarman lo suyo), pero si ves a alguien desarmando mucho, revisa.</p>${table(['Hora', 'Jugador', 'Qué', 'De', 'Con'], dis.slice(-200).reverse().map(x => `<tr><td>${x.t}</td><td><b>${esc(x.who)}</b></td><td>${esc(x.what)}</td><td>${esc(x.on)}</td><td>${esc(x.tool)}</td></tr>`))}</div>` : ''}`;
  }

  // ⚖️ comparar con vanilla
  async function toolVanilla() {
    if (!hasSrvApi()) return info('Comparar', '<p>Esto funciona en la app de escritorio.</p>');
    const M = await toolMission('⚖️ Comparar con vanilla');
    if (!M) return;
    const V = await withBusy('Bajando el types.xml vanilla de Bohemia (GitHub)…', () => window.dzapi.vanillaTypes(S.map));
    if (!V || !V.ok) return info('No pude bajar el vanilla', `<p>${esc((V && V.error) || 'Error')}</p><p class="muted small">Necesita internet (github.com).</p>`);
    const van = DIAG.typesMap(V.text), mine = {};
    for (const rel of M.order.types) for (const [k, t] of Object.entries(DIAG.typesMap(M.files[rel]))) mine[k] = Object.assign(t, { rel });
    const C = DIAG.compareVanilla(mine, van);
    const FN = { nominal: 'cuántos', min: 'mínimo', lifetime: 'tiempo de vida', restock: 'restock', category: 'categoría', usage: 'zonas', value: 'tiers', tag: 'tags' };
    const big = t => t.diffs.some(d => d.f === 'nominal' && (+d.b >= +d.a * 2 || +d.b <= +d.a / 2));
    let tab = 'changed', q = '';
    const rowsFor = () => {
      const qq = key(q), f = x => !qq || key(x.name).includes(qq);
      if (tab === 'changed') return table(['Item', 'Archivo', 'Qué cambió'], C.changed.filter(f).slice(0, 500).map(t => `<tr><td><b>${esc(t.name)}</b>${big(t) ? ' <span class="badge warn" title="El doble o la mitad que vanilla">⚠</span>' : ''}</td><td class="muted small">${esc(t.rel)}</td><td class="small">${t.diffs.map(d => `${FN[d.f]}: <span class="muted">${esc(String(d.a))}</span> → <b>${esc(String(d.b))}</b>`).join(' · ')}</td></tr>`));
      if (tab === 'added') return table(['Item', 'Archivo', 'Cuántos', 'Categoría'], C.added.filter(f).slice(0, 500).map(t => `<tr><td><b>${esc(t.name)}</b></td><td class="muted small">${esc(t.rel)}</td><td>${t.nominal}</td><td>${esc(t.category || '—')}</td></tr>`));
      if (tab === 'removed') return table(['Item vanilla que no está en tu misión', 'Cuántos en vanilla', 'Categoría'], C.removed.filter(f).slice(0, 500).map(t => `<tr><td><b>${esc(t.name)}</b></td><td>${t.nominal}</td><td>${esc(t.category || '—')}</td></tr>`));
      return table(['Categoría', 'Vanilla (en el mapa)', 'Tu servidor', 'Diferencia'], C.cats.map(c => { const p = c.van ? Math.round((c.mine - c.van) / c.van * 100) : null; return `<tr><td><b>${esc(c.cat)}</b></td><td>${nf(c.van)}</td><td>${nf(c.mine)}</td><td${p != null && Math.abs(p) >= 50 ? ' class="bad"' : ''}>${p == null ? 'nuevo' : (p > 0 ? '+' : '') + p + '%'}</td></tr>`; }));
    };
    await modal('⚖️ Tu economía comparada con vanilla', `
      <p class="small">Comparo tus types (el que vale de cada item) con el <code>types.xml</code> original de Bohemia para <b>${esc(V.folder)}</b>${V.cached ? ' <span class="muted">(guardado)</span>' : ''}. ${C.same} items están igual que vanilla.</p>
      <div class="evtools">
        <span class="chip on" data-tb="changed">✏️ Cambiados <span class="muted small">${C.changed.length}</span></span>
        <span class="chip" data-tb="added">🆕 De mods <span class="muted small">${C.added.length}</span></span>
        <span class="chip" data-tb="removed">➖ Vanilla que no tienes <span class="muted small">${C.removed.length}</span></span>
        <span class="chip" data-tb="cats">📊 Por categoría</span>
        <input id="cvQ" placeholder="🔎 Buscar…" spellcheck="false" style="flex:1;min-width:140px">
      </div>
      <div id="cvOut" style="max-height:58vh;overflow:auto"></div>`, {
      wide: true, okText: 'Cerrar', noCancel: true,
      onOpen: body => {
        const draw = () => { $('#cvOut', body).innerHTML = rowsFor(); };
        body.onclick = e => { const c = e.target.closest('[data-tb]'); if (!c) return; tab = c.dataset.tb; $$('[data-tb]', body).forEach(x => x.classList.toggle('on', x === c)); draw(); };
        $('#cvQ', body).oninput = e => { q = e.target.value.trim(); draw(); };
        draw();
      }
    });
  }

  // 🧩 items de mis mods que no tienen type
  const NON_LOOT_BASE = /^(house|housenodestruct|building|buildingsuper|dz_lightai|animalbase|animal_base|dayzanimal|zombiebase|dayzinfected|survivorbase|man|dayzplayer|static|staticobject|crashbase|inventory_base_hidden)$/i;
  const NON_LOOT_NAME = /^(land_|static_|staticobj_|wreck_|proxy|plant_|tree_|bush_)|(_ruined|_destroyed|_hologram|_preview|_placing|_proxy|_dummy|_base)$/i;
  async function toolMissingTypes() {
    if (!(window.dzapi && window.dzapi.scanMods)) return info('Items sin type', '<p>Esto funciona en la app de escritorio.</p>');
    const M = await toolMission('🧩 Items sin type: primero tu misión');
    if (!M) return;
    await loadSrv();
    const canSrv = srvReady() && srv.missionPath && window.dzapi.srvMods;
    const b0 = await modal('🧩 ¿Dónde están tus mods?', `
      <p class="small">Leo los PBO de tus mods (solo la parte de configuración, sin bajar modelos ni texturas) y busco los items que no tienen type en tu misión. No se cambia nada.</p>
      <div class="mlist"><label class="mcheck"><input type="radio" name="mtSrc" value="srv" ${canSrv ? 'checked' : 'disabled'}> ☁️ <b>En mi servidor</b> (las carpetas @… junto a mpmissions)</label>
      <label class="mcheck"><input type="radio" name="mtSrc" value="pc" ${canSrv ? '' : 'checked'}> 📁 En una carpeta de mi PC (ej. @LatinosZ)</label></div>`, { okText: 'Seguir' });
    if (!b0) return;
    let r;
    if ($('input[name=mtSrc]:checked', b0).value === 'srv') {
      const L = await withBusy('Buscando los mods de tu servidor…', () => window.dzapi.srvMods());
      if (!L || !L.ok) return info('No pude ver los mods', `<p>${esc((L && L.error) || 'Error')}</p>`);
      if (!L.mods.length) return info('Sin mods', `<p>No encontré carpetas <code>@…</code> en <code>${esc(L.root)}</code>.</p>`);
      const mine = m => /latin|^@lz/i.test(m.name);
      const bm = await modal('☁️ ¿Qué mods reviso?', `
        <p class="small">Estos son los mods de tu servidor (<code>${esc(L.root)}</code>). Marca los que quieres revisar. Los tuyos ya vienen marcados; los mods grandes del Workshop (Expansion, etc.) normalmente ya traen sus types.</p>
        <div class="evlist" style="max-height:46vh">${L.mods.map(m => `<label class="evrow" style="grid-template-columns:30px 1fr 160px;cursor:pointer"><input type="checkbox" data-mod="${esc(m.name)}" ${m.pbos && (mine(m) || L.mods.length <= 3) ? 'checked' : ''} ${m.pbos ? '' : 'disabled'}><b>${esc(m.name)}</b><span class="small muted">${m.pbos ? `${m.pbos} PBO · ${fmtMB(m.bytes)}` : 'sin addons'}</span></label>`).join('')}</div>
        <p class="muted small">Solo bajo el encabezado y el config de cada PBO: unos pocos KB por archivo aunque el mod pese GB.</p><div id="mErr" class="merr"></div>`, {
        wide: true, okText: 'Revisar',
        validate: body => $$('[data-mod]:checked', body).length ? null : 'Marca al menos un mod.'
      });
      if (!bm) return;
      const pick = $$('[data-mod]:checked', bm).map(x => x.dataset.mod);
      r = await withBusy('Leyendo la configuración de los PBO en tu servidor…', () => window.dzapi.srvScanMods(pick));
    } else {
      r = await withBusy('Leyendo los PBO de tus mods…', () => window.dzapi.scanMods());
    }
    if (!r || !r.ok) { if (r && r.error) await info('No pude leer los mods', `<p>${esc(r.error)}</p>`); return; }
    if (!r.pbos.length) return info('Sin PBO', `<p>No encontré archivos .pbo en <code>${esc(r.root)}</code>. Elige la carpeta del mod (la que tiene <code>addons</code> adentro).</p>`);
    const known = new Set();
    for (const rel of M.order.types) for (const m of String(M.files[rel] || '').matchAll(/<type\s+name\s*=\s*"([^"]+)"/gi)) known.add(key(m[1]));
    const all = {}, logs = [...(r.errors || [])];
    for (const p of r.pbos) {
      let res; try { res = P.itemsFromConfigEntries(p.entries, p.pbo, p.prefix); } catch (e) { logs.push(p.pbo + ': ' + e.message); continue; }
      for (const it of res.items) if (!all[key(it.name)]) all[key(it.name)] = Object.assign(it, { pbo: p.pbo });
    }
    const items = Object.values(all);
    const isLoot = it => !NON_LOOT_NAME.test(it.name) && !(it.chain || []).some(c => NON_LOOT_BASE.test(c));
    const missing = items.filter(it => isLoot(it) && !known.has(key(it.name))).sort((a, b) => a.pbo.localeCompare(b.pbo) || a.name.localeCompare(b.name));
    const withType = items.filter(it => isLoot(it) && known.has(key(it.name))).length;
    setStatus('missing', { count: missing.length });
    if (!missing.length) return info('✔ Todo tiene type', `<p>Revisé <b>${r.pbos.length} PBO</b> de <code>${esc(r.root)}</code>: ${items.length} clases, ${withType} items de loot, y <b>todos ya tienen type</b> en tu misión.</p>${logs.length ? `<details><summary class="muted small">Avisos (${logs.length})</summary><ul class="small">${logs.map(l => `<li>${esc(l)}</li>`).join('')}</ul></details>` : ''}`);
    const sug = it => { try { return D.suggestType(it).type; } catch (_) { return null; } };
    const byPbo = {};
    for (const it of missing) (byPbo[it.pbo] = byPbo[it.pbo] || []).push(it);
    const sel = new Set(missing.map(it => key(it.name)));
    const b = await modal('🧩 Items de tus mods sin type', `
      <p class="small">Revisé <b>${r.pbos.length} PBO</b> de <code>${esc(r.root)}</code>. <b>${missing.length} item(s) no tienen type</b> en tu misión, así que <b>nunca salen</b> como loot (ni los puede manejar la economía). ${withType} ya tienen.</p>
      <p class="small">Marca los que quieres y te creo sus types con valores sugeridos según lo que son (los puedes cambiar después en la pestaña 2. Types). Se hace un trabajo nuevo y luego eliges en Exportar el archivo de <code>db/</code> y se registra en <code>cfgeconomycore.xml</code>. Antes de subir te enseño todo.</p>
      <div class="row" style="gap:6px;margin:4px 0"><button id="mtAll" class="small">Marcar todos</button><button id="mtNone" class="small">Ninguno</button></div>
      <div class="evlist" style="max-height:48vh">${Object.entries(byPbo).map(([pb, l]) => `<div class="evrow" style="grid-template-columns:1fr;background:var(--panel2)"><b>📦 ${esc(pb)}</b></div>${l.map(it => { const t = sug(it); return `<label class="evrow" style="grid-template-columns:30px 1fr 220px;cursor:pointer"><input type="checkbox" data-mt="${esc(key(it.name))}" checked><div class="nm"><b>${esc(it.name)}</b><span>${esc(D.KIND_ES[it.kind] || it.kind)}${it.displayName && !/^[$#]/.test(it.displayName) ? ' · ' + esc(it.displayName) : ''}</span></div><span class="small muted">${t ? `${esc(t.category || '—')} · ${t.nominal} en el mapa · ${t.usage.length ? esc(t.usage.map(u => D.USAGE_ES[u] || u).join(', ')) : 'todas las zonas'}` : ''}</span></label>`; }).join('')}`).join('')}</div>
      ${logs.length ? `<details><summary class="muted small">Avisos al leer (${logs.length})</summary><ul class="small">${logs.slice(0, 50).map(l => `<li>${esc(l)}</li>`).join('')}</ul></details>` : ''}
      <div id="mErr" class="merr"></div>`, {
      wide: true, okText: 'Crear sus types →',
      onOpen: body => {
        body.onchange = e => { const k = e.target.dataset.mt; if (k) e.target.checked ? sel.add(k) : sel.delete(k); };
        body.onclick = e => {
          if (e.target.id === 'mtAll' || e.target.id === 'mtNone') { const on = e.target.id === 'mtAll'; $$('[data-mt]', body).forEach(c => { c.checked = on; on ? sel.add(c.dataset.mt) : sel.delete(c.dataset.mt); }); }
        };
      },
      validate: () => sel.size ? null : 'Marca al menos un item.'
    });
    if (!b) return;
    // trabajo nuevo, para no mezclar con otros
    const folder = (r.root.split(/[\\/]/).filter(Boolean).pop() || 'mods').replace(/^@+/, '').replace(/[^A-Za-z0-9_ -]+/g, '') || 'mods';
    let name = 'Sin type ' + folder, n = 2;
    while (jobs.list.some(j => j.name === name)) name = `Sin type ${folder} (${n++})`;
    const id = 'j' + Date.now();
    jobs.list.push({ id, name, updated: Date.now() }); saveJobs();
    switchJob(id);
    for (const it of missing) if (sel.has(key(it.name))) addItem(it, { isNew: true, suggest: true });
    save();
    log(`🧩 ${sel.size} item(s) sin type agregados con valores sugeridos (de ${folder}).`);
    toast(`Trabajo "${name}" con ${sel.size} item(s)`);
    await exportWizard();
  }

  // ⏱️ vigilar el servidor
  const WATCH = { on: false, timer: null, rpt: null, crash: null, seen: null, last: null, busy: false };
  async function watchTick() {
    if (!WATCH.on || WATCH.busy) return;
    WATCH.busy = true;
    const st = $('#watchSt');
    try {
      await loadSrv();
      if (!srvReady() || !srv.logsPath) { st.textContent = '⏱️ Falta configurar el servidor y la carpeta de logs.'; return; }
      const L = await window.dzapi.srvLogs();
      if (!L.ok) { st.textContent = `⏱️ ${new Date().toLocaleTimeString(LOC())}: no pude leer los logs (${L.error}). Lo intento otra vez en 5 min.`; return; }
      const rpt = L.files.find(f => /\.rpt$/i.test(f.name)), crash = L.files.find(f => /^crash.*\.log$/i.test(f.name));
      const first = WATCH.seen === null, news = [];
      if (!first && rpt && WATCH.rpt && rpt.name !== WATCH.rpt) news.push('🔄 El servidor se reinició (hay un log nuevo).'); // los errores que ya conocías no se vuelven a avisar
      if (!first && crash && (!WATCH.crash || crash.name !== WATCH.crash || crash.size !== WATCH.crashSize)) news.push(`💥 Hubo un crash nuevo (${crash.name}). Toca "Leer el último log" para verlo.`);
      WATCH.rpt = rpt && rpt.name; WATCH.crash = crash && crash.name; WATCH.crashSize = crash && crash.size;
      let errs = 0;
      if (rpt) {
        const g = await window.dzapi.srvLog(rpt.name, 2);
        if (g.ok) {
          const res = DIAG.analyzeLog(g.text, {});
          const bad = res.issues.filter(i => i.sev === 'err');
          errs = bad.length;
          if (!WATCH.seen) WATCH.seen = new Set();
          const fresh = bad.filter(i => !WATCH.seen.has(i.group + '|' + i.title));
          bad.forEach(i => WATCH.seen.add(i.group + '|' + i.title));
          if (!first) fresh.slice(0, 3).forEach(i => news.push('⛔ Error nuevo: ' + i.title));
        }
      }
      if (WATCH.seen === null) WATCH.seen = new Set();
      if (news.length) { toast(news.join(' · ')); news.slice(0, 4).forEach(n => { try { new Notification('DayZ Types Studio', { body: n }); } catch (_) { } }); }
      st.textContent = `⏱️ Última revisión: ${new Date().toLocaleTimeString(LOC())} · ${rpt ? rpt.name : 'sin .RPT'} · ${errs} error(es) en el log${first ? ' (desde ahora te aviso solo de lo nuevo)' : news.length ? ` · ${news.length} aviso(s) nuevo(s)` : ' · nada nuevo'}`;
    } catch (e) { st.textContent = '⏱️ Error al vigilar: ' + (e.message || e); }
    finally { WATCH.busy = false; }
  }
  function setWatch(on) {
    WATCH.on = on; clearInterval(WATCH.timer); WATCH.seen = null; WATCH.rpt = WATCH.crash = null;
    try { localStorage.setItem('dzts-watch', on ? '1' : ''); } catch (_) { }
    if (on) { WATCH.timer = setInterval(watchTick, 5 * 60 * 1000); watchTick(); }
    else $('#watchSt').textContent = '';
  }
  $('#tFind').onclick = () => toolFind();
  $('#tMissing').onclick = () => toolMissingTypes();
  $('#tBots').onclick = () => toolBots();
  $('#tAdm').onclick = () => toolAdm();
  $('#tVan').onclick = () => toolVanilla();
  $('#tWatch').onchange = e => setWatch(e.target.checked);
  if (hasSrvApi() && localStorage.getItem('dzts-watch')) { $('#tWatch').checked = true; setTimeout(() => setWatch(true), 4000); }

  // ---------- 2.6: ⚖️ ajustar el loot en grupo ----------
  const CAT_ES = { weapons: '🔫 Armas', food: '🥫 Comida', clothes: '👕 Ropa', tools: '🔧 Herramientas', containers: '📦 Contenedores', explosives: '💣 Explosivos', lootdispatch: '🎁 Lootdispatch (eventos)', vehiclesparts: '⚙️ Piezas de vehículo', '': '❔ Sin categoría' };
  async function openLootBulk() {
    if (!hasSrvApi()) return info('Loot', '<p>Esto funciona en la app de escritorio.</p>');
    const M = await toolMission('⚖️ Ajustar el loot en grupo');
    if (!M) return;
    const TY = Object.values(lastTypes(M.files, M.order)).map(t => Object.assign(t, { nominal: +t.nominal || 0, min: +t.min || 0 }));
    const usages = [...new Set(TY.flatMap(t => t.usage))].sort(), tiers = [...new Set(TY.flatMap(t => t.value))].sort();
    const cats = [...new Set(TY.filter(t => t.nominal > 0).map(t => key(t.category || '')))].sort((a, b) => (CAT_ES[a] ? 0 : 1) - (CAT_ES[b] ? 0 : 1) || a.localeCompare(b));
    const pct = {}; cats.forEach(c => pct[c] = 0);
    let fU = '', fT = '', fMods = true;
    const sel = t => t.nominal > 0 && (!fU || t.usage.includes(fU)) && (!fT || t.value.includes(fT)) && (fMods || key(t.rel) === 'db/types.xml');
    const newNom = (t, p) => p ? Math.max(1, Math.round(t.nominal * (1 + p / 100))) : t.nominal;
    const rows = () => cats.map(c => {
      const L = TY.filter(t => sel(t) && key(t.category || '') === c), now = L.reduce((a, t) => a + t.nominal, 0), aft = L.reduce((a, t) => a + newNom(t, pct[c]), 0);
      return `<div class="evrow" style="grid-template-columns:190px 1fr 70px 170px"><b>${esc(CAT_ES[c] || c)}</b>
        <input type="range" min="-90" max="200" step="10" value="${pct[c]}" data-cat="${esc(c)}" ${L.length ? '' : 'disabled'}>
        <b class="${pct[c] > 0 ? 'okc' : pct[c] < 0 ? 'bad' : 'muted'}">${pct[c] > 0 ? '+' : ''}${pct[c]}%</b>
        <span class="small">${L.length} item(s) · ${nf(now)} → <b>${nf(aft)}</b> en el mapa</span></div>`;
    }).join('');
    const b = await modal('⚖️ Ajustar el loot en grupo', `
      <p class="small">Mueve cada barra para tener <b>más o menos</b> de esa categoría en el mapa. Cambia el <b>nominal</b> (cuántos hay) y el <b>min</b> de cada item en el mismo porcentaje. Los items con nominal 0 no se tocan.</p>
      <div class="row" style="gap:10px;flex-wrap:wrap;margin:6px 0">
        <label class="small">Solo en la zona <select id="lbU"><option value="">Todas las zonas</option>${usages.map(u => `<option value="${esc(u)}">${esc(D.USAGE_ES[u] || u)}</option>`).join('')}</select></label>
        <label class="small">Solo en <select id="lbT"><option value="">Todos los tiers</option>${tiers.map(v => `<option>${esc(v)}</option>`).join('')}</select></label>
        <label class="mcheck small"><input type="checkbox" id="lbMods" checked> Incluir items de mods</label>
      </div>
      <div class="evlist" id="lbRows" style="max-height:50vh"></div>
      <p class="muted small">Ejemplo: Comida +20% y Zona = Costa → toda la comida que sale en la costa sube un 20%. Antes de guardar te enseño cada archivo que cambia.</p><div id="mErr" class="merr"></div>`, {
      wide: true, okText: 'Revisar cambios',
      onOpen: body => {
        const draw = () => { $('#lbRows', body).innerHTML = rows(); };
        body.oninput = e => { const c = e.target.dataset.cat; if (c != null) { pct[c] = +e.target.value; const r = e.target.closest('.evrow'); r.outerHTML = rows().split('<div class="evrow"').filter(Boolean)[cats.indexOf(c)].replace(/^/, '<div class="evrow"'); $(`[data-cat="${CSS.escape(c)}"]`, body).focus(); } };
        body.onchange = e => { if (e.target.id === 'lbU') fU = e.target.value; else if (e.target.id === 'lbT') fT = e.target.value; else if (e.target.id === 'lbMods') fMods = e.target.checked; else return; draw(); };
        draw();
      },
      validate: () => cats.some(c => pct[c]) ? null : 'Mueve al menos una barra.'
    });
    if (!b) return;
    const T = Object.assign({}, M.files), byRel = {};
    for (const t of TY) {
      const p = pct[key(t.category || '')]; if (!p || !sel(t)) continue;
      const n = newNom(t, p), mn = Math.min(n, Math.max(t.min ? 1 : 0, Math.round(t.min * (1 + p / 100))));
      if (n === t.nominal && mn === t.min) continue;
      const nb = setTypeTag(setTypeTag(t.block, 'nominal', n), 'min', mn);
      T[t.rel] = T[t.rel].replace(t.block, nb);
      (byRel[t.rel] = byRel[t.rel] || []).push(`${t.name}: ${t.nominal} → ${n}  (mín ${t.min} → ${mn})`);
    }
    const changes = Object.entries(byRel).map(([rel, l]) => ({ rel, head: `── ${l.length} item(s)`, add: l.slice(0, 300).join('\n') + (l.length > 300 ? `\n… y ${l.length - 300} más` : '') + '\n' }));
    if (!changes.length) return info('Sin cambios', '<p>Con esos filtros no hay items que cambiar.</p>');
    const up = cats.filter(c => pct[c] > 0), dn = cats.filter(c => pct[c] < 0), cn = c => String(CAT_ES[c] || c).replace(/^\S+\s/, '').toLowerCase();
    ANN = [{ t: 'cam', text: `Loot${fU ? ' en ' + (D.USAGE_ES[fU] || fU) : ''}: ${[up.length ? 'más ' + up.map(cn).join(', ') : '', dn.length ? 'menos ' + dn.map(cn).join(', ') : ''].filter(Boolean).join(' y ')}.` }];
    await reviewAndSave(M.mis, M.files, T, changes, '⚖️ Revisa: loot en grupo');
  }

  // ---------- 2.6: 🎒 equipo inicial (cfggameplay.json → spawnGearPresetFiles) ----------
  const GEAR_SLOT_ES = { Body: '👕 Torso', Legs: '👖 Piernas', Feet: '👟 Pies', Headgear: '🧢 Cabeza', Back: '🎒 Espalda', Vest: '🦺 Chaleco', Gloves: '🧤 Guantes', Mask: '😷 Máscara', Eyewear: '🕶️ Lentes', Hips: '🩳 Cinturón', Hands: '✋ En la mano', Armband: '🎗️ Brazalete' };
  const gearItem = (t, w = 1) => ({ itemType: t, spawnWeight: w, attributes: { healthMin: 1.0, healthMax: 1.0, quantityMin: 1.0, quantityMax: 1.0 }, quickBarSlot: -1, simpleChildrenUseDefaultAttributes: false, simpleChildrenTypes: [], complexChildrenTypes: [] });
  function gearTemplate() {
    return { spawnWeight: 1, name: 'Latinos Z', characterTypes: [],
      attachmentSlotItemSets: [{ slotName: 'Body', discreteItemSets: [gearItem('TShirt_Black')] }, { slotName: 'Legs', discreteItemSets: [gearItem('Jeans_Blue')] }, { slotName: 'Feet', discreteItemSets: [gearItem('AthleticShoes_Black')] }],
      discreteUnsortedItemSets: [{ name: 'Bolsillos', spawnWeight: 1, attributes: { healthMin: 1.0, healthMax: 1.0, quantityMin: 1.0, quantityMax: 1.0 }, complexChildrenTypes: [], simpleChildrenUseDefaultAttributes: true, simpleChildrenTypes: ['BandageDressing', 'Chemlight_White', 'Apple'] }] };
  }
  // ---- loadout de Expansion (profiles/ExpansionMod/Loadouts/*.json) ----
  function expLoadoutNames(j) {
    let use = null; const names = [];
    const walk = o => { if (Array.isArray(o)) return o.forEach(walk); if (!o || typeof o !== 'object') return;
      for (const [k, v] of Object.entries(o)) { if (k === 'UseLoadouts') use = !!+v; else if (/^(Male|Female)Loadouts$/.test(k) && Array.isArray(v)) v.forEach(x => { const n = x && (x.Loadout || x.Name); if (typeof n === 'string' && (x.Chance == null || +x.Chance > 0)) names.push(n); }); else if (typeof v === 'object') walk(v); } };
    walk(j); return { use, names: [...new Set(names)] };
  }
  async function openExpLoadouts(exp, known) {
    const L = await withBusy('Bajando tus loadouts de Expansion…', () => window.dzapi.srvLoadouts());
    if (!L || !L.ok || !L.found) return info('Loadout de Expansion', `<p>Tu Expansion usa loadouts (${exp.loadouts.map(esc).join(', ')}), pero no pude leer la carpeta <code>ExpansionMod/Loadouts</code>${L && L.error ? `: ${esc(L.error)}` : ''}.</p>`);
    const byKey = {}; for (const n of Object.keys(L.files)) byKey[key(n.replace(/\.json$/i, ''))] = n;
    const files = exp.loadouts.map(n => byKey[key(n)]).filter(Boolean), missing = exp.loadouts.filter(n => !byKey[key(n)]);
    if (!files.length) return info('Loadout de Expansion', `<p>Tu SpawnSettings usa ${exp.loadouts.map(n => `<code>${esc(n)}</code>`).join(', ')}, pero no encontré esos archivos en <code>${esc(L.dir)}</code>.</p>`);
    const data = {}, orig = {}, bad = [];
    for (const f of files) { orig[f] = L.files[f]; try { data[f] = JSON.parse(L.files[f].replace(/^\uFEFF/, '')); } catch (e) { bad.push(f); } }
    if (!Object.keys(data).length) return info('Loadout con errores', `<p>${bad.map(esc).join(', ')} tiene un error de formato. Ábrelo en <b>🧰 Herramientas → Revisar .json</b>.</p>`);
    let sample = null; const findS = o => { if (sample || !o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(findS); if (typeof o.ClassName === 'string' && o.ClassName) sample = o; else Object.values(o).forEach(findS); };
    Object.values(data).forEach(j => (j.InventoryAttachments || []).forEach(s => findS(s.Items)));
    const newItem = n => { const x = sample ? JSON.parse(JSON.stringify(sample)) : { ClassName: '', Include: '', Chance: 1, Quantity: { Min: 0, Max: 0 }, Health: [], InventoryAttachments: [], InventoryCargo: [], ConstructionPartsBuilt: [], Sets: [] };
      x.ClassName = n; if ('Include' in x) x.Include = ''; x.Chance = 1; for (const k of ['InventoryAttachments', 'InventoryCargo', 'ConstructionPartsBuilt', 'Sets']) if (Array.isArray(x[k])) x[k] = []; return x; };
    let conts = [];
    const chips = arr => { const c = conts.push(arr) - 1; return arr.map((it, i) => it && typeof it.ClassName === 'string' ? `<span class="gchip ${known(it.ClassName) ? '' : 'unk'}"><input class="gren" data-c="${c}" data-i="${i}" value="${esc(it.ClassName)}" size="${Math.max(6, it.ClassName.length)}">${it.Chance != null && +it.Chance < 1 ? `<span class="muted small">${Math.round(it.Chance * 100)}%</span>` : ''}${it.Include ? `<span class="muted small" title="Incluye otro loadout">+${esc(it.Include)}</span>` : ''}<button data-rc="${c}" data-ri="${i}" title="Quitar">×</button></span>` : '').join('') + `<input class="gadd" list="gList" placeholder="+ agregar" data-addc="${c}">`; };
    const draw = () => { conts = []; return Object.entries(data).map(([f, j]) => `<div class="wzslot"><div class="hd"><b>📄 ${esc(f)}</b><span class="muted small">${j.ClassName ? 'personaje: ' + esc(j.ClassName) : ''}</span></div>
      ${(j.InventoryAttachments || []).map(s => `<div class="grow"><span class="gslot">${esc(GEAR_SLOT_ES[s.SlotName] || s.SlotName)}${(s.Items || []).length > 1 ? '<br><span class="muted small">sale uno</span>' : ''}</span><div class="gitems">${chips(s.Items = s.Items || [])}</div></div>
        ${(s.Items || []).filter(it => it && it.ClassName && Array.isArray(it.InventoryCargo) && /^(Body|Legs|Back|Vest|Hips)$/i.test(s.SlotName)).map(it => `<div class="grow"><span class="gslot muted small">↳ dentro de ${esc(it.ClassName)}</span><div class="gitems">${chips(it.InventoryCargo)}</div></div>`).join('')}`).join('')}
      ${Array.isArray(j.InventoryCargo) ? `<div class="grow"><span class="gslot">🎒 Inventario</span><div class="gitems">${chips(j.InventoryCargo)}</div></div>` : ''}</div>`).join(''); };
    const b = await modal('🎒 Equipo inicial (loadout de Expansion)', `
      <p class="small">Tu servidor da la ropa de inicio con el <b>loadout de Expansion</b>. Esto es lo que tiene ahora: cambia un nombre para cambiar el item, × para quitarlo, o agrega. En cada parte del cuerpo con varios items sale uno; el % es la probabilidad.</p>
      ${missing.length ? `<div class="notes">⚠️ No encontré: ${missing.map(esc).join(', ')}</div>` : ''}${bad.length ? `<div class="merr">Con errores de formato (no se muestran): ${bad.map(esc).join(', ')}</div>` : ''}
      <datalist id="gList">${[...known.all].slice(0, 9000).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <div id="gOut" style="max-height:54vh;overflow:auto"></div>
      <p class="muted small">En rojo: no tiene type en tu misión (revisa el nombre). Antes de subir te enseño los cambios y dejo una copia .bak en el servidor. Se ve en personajes nuevos después de reiniciar.</p><div id="mErr" class="merr"></div>`, {
      wide: true, okText: 'Revisar cambios',
      onOpen: body => {
        const re = () => { $('#gOut', body).innerHTML = draw(); };
        body.onclick = e => { const r = e.target.closest('[data-rc]'); if (r) { conts[+r.dataset.rc].splice(+r.dataset.ri, 1); re(); } };
        body.onchange = e => { if (e.target.classList.contains('gren')) { const v = e.target.value.trim(); if (/^[A-Za-z][A-Za-z0-9_]*$/.test(v)) conts[+e.target.dataset.c][+e.target.dataset.i].ClassName = v; re(); } };
        body.onkeydown = e => { if (e.key !== 'Enter') return; const t = e.target; if (t.dataset.addc != null) { e.preventDefault(); e.stopPropagation(); const v = t.value.trim(); if (/^[A-Za-z][A-Za-z0-9_]*$/.test(v)) { const c = +t.dataset.addc; conts[c].push(newItem(v)); re(); const n = $$(`[data-addc]`, body)[c]; if (n) n.focus(); } } else if (t.classList.contains('gren')) { e.preventDefault(); e.stopPropagation(); t.blur(); } };
        re();
      }
    });
    if (!b) return;
    const ch = [];
    for (const [f, j] of Object.entries(data)) { const ind = /\n\t/.test(orig[f]) ? '\t' : 4; let txt = JSON.stringify(j, null, ind) + '\n'; if (/": -?\d+\.0\b/.test(orig[f])) txt = txt.replace(/("(?:Chance|Min|Max|Health|Quantity)": -?\d+)(?=[,\n\r])/g, '$1.0'); if (/\r\n/.test(orig[f])) txt = txt.replace(/\n/g, '\r\n'); if (JSON.stringify(j) !== JSON.stringify(JSON.parse(orig[f].replace(/^\uFEFF/, '')))) ch.push({ f, txt, d: DIAG.lineDiff(orig[f], txt) }); }
    if (!ch.length) return info('Sin cambios', '<p>No cambiaste nada.</p>');
    const ok = await modal('🎒 Revisa: loadout de Expansion', ch.map(c => `<details class="chg" open><summary>📄 <b>ExpansionMod/Loadouts/${esc(c.f)}</b> <span class="tag-mod">se modifica</span></summary><pre class="diff">${c.d.del ? `<span class="del">${esc(c.d.del)}</span>` : ''}${c.d.add ? `<span class="add">${esc(c.d.add)}</span>` : ''}</pre></details>`).join('') + '<p class="muted small">Antes de cambiarlo dejo una copia <code>.bak</code> al lado en el servidor.</p>', { wide: true, okText: '☁️ Guardar y subir' });
    if (!ok) return;
    const done = [];
    for (const c of ch) { const r = await withBusy(`Subiendo ${c.f}…`, () => window.dzapi.srvPutProfile('ExpansionMod/Loadouts/' + c.f, c.txt)); if (!r || !r.ok) return info('No se pudo subir', `<p>${esc((r && r.error) || 'Error')}</p>${done.length ? `<p>Sí se subió: ${done.map(esc).join(', ')}</p>` : ''}`); done.push(c.f); addHistory({ title: 'Loadout de Expansion', ann: [{ t: 'cam', text: 'Equipo inicial: cambió la ropa con la que aparecen los jugadores nuevos.' }], files: [c.f], undoProfile: { rel: 'ExpansionMod/Loadouts/' + c.f, content: orig[c.f] } }); }
    renderPanel();
    await doneAndAnnounce('✔ Subido', `<p>Subí ${done.map(f => `<code>${esc(f)}</code>`).join(', ')} con copia .bak al lado. Los personajes nuevos lo tendrán después de reiniciar.</p>`);
  }
  // ropa de inicio que pone Expansion (profiles/ExpansionMod/Settings/SpawnSettings.json)
  async function expansionGear() {
    if (!(window.dzapi.srvExpansionSpawn && srv.logsPath)) return null;
    try {
      const r = await window.dzapi.srvExpansionSpawn(); if (!r || !r.ok || !r.found) return null;
      const j = JSON.parse(r.text.replace(/^\uFEFF/, '')), out = { path: r.path, clothing: false, gear: false, items: [] };
      const sc = j.StartingClothing || {}, sg = j.StartingGear || {};
      out.clothing = !!+sc.EnableCustomClothing; out.gear = !!+sg.EnableStartingGear;
      const lo = expLoadoutNames(j); out.loadouts = lo.use !== false ? lo.names : []; if (lo.use) out.useLoadouts = true;
      const walk = (o, label) => { if (Array.isArray(o)) o.forEach(x => typeof x === 'string' ? out.items.push([label, x]) : walk(x, label)); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'ClassName' && typeof v === 'string') out.items.push([label, v]); else if (typeof v === 'object') walk(v, /^(Enable|Set)/.test(k) ? label : k); } };
      if (out.clothing) walk(sc, 'Ropa'); if (out.gear) walk(sg, 'Equipo');
      return out;
    } catch (_) { return null; }
  }
  const expHtml = x => x && (x.clothing || x.gear) ? `<div class="notes">🧩 <b>Expansion también pone ropa/equipo de inicio</b> (${x.clothing ? 'ropa' : ''}${x.clothing && x.gear ? ' y ' : ''}${x.gear ? 'equipo' : ''} activados) y eso se aplica encima: ${[...new Set(x.items.map(i => i[1]))].slice(0, 30).map(n => `<code>${esc(n)}</code>`).join(' ')}<br><span class="muted small">Eso se cambia en <code>${esc(x.path)}</code> (StartingClothing / StartingGear).</span></div>` : '';
  async function openInitGear(M, ig, known, exp, presetNames) {
    const initC = M.mis.initC, rename = {}, remove = new Set(), add = [];
    const arrPos = new Set(ig.items.filter(i => !/CreateIn|CreateAtt|SpawnEntity|CreateObject/.test(i.line)).map(i => i.pos));
    const chip = it => { const cur = rename[it.pos] || it.name, gone = remove.has(it.pos);
      return `<span class="gchip ${gone ? 'gone' : known(cur) ? '' : 'unk'}" title="${esc(it.line)}"><input class="gren" data-pos="${it.pos}" value="${esc(cur)}" size="${Math.max(6, cur.length)}" ${gone ? 'disabled' : ''}>${arrPos.has(it.pos) ? '<span class="muted small">al azar</span>' : ''}${it.removable ? `<button data-rmi="${it.pos}" title="${gone ? 'Volver a poner' : 'Quitar'}">${gone ? '↺' : '×'}</button>` : ''}</span>`; };
    const draw = () => `<div class="wzslot"><div class="hd"><b>📄 init.c</b><span class="muted small">${esc(ig.funcs.join(', '))}${ig.removesAll ? ' · le quita todo y pone lo de abajo' : ''}</span></div>
      <div class="grow"><span class="gslot">🎽 Lo que le da</span><div class="gitems">${ig.items.map(chip).join('')}</div></div>
      <div class="grow"><span class="gslot">➕ Agregar</span><div class="gitems">${add.map((n, i) => `<span class="gchip ${known(n) ? '' : 'unk'}">${esc(n)}<button data-rma="${i}">×</button></span>`).join('')}<input class="gadd" id="igAdd" list="gList" placeholder="+ agregar"></div></div></div>`;
    const b = await modal('🎒 Equipo inicial (lo pone tu init.c)', `
      <p class="small">Tu ropa de inicio está escrita en el <b>init.c</b> de la misión. Aquí ves lo que le da al jugador: cambia un nombre para cambiar el item, toca × para quitarlo, o agrega items nuevos (van al inventario).</p>
      ${expHtml(exp)}${presetNames.length ? `<div class="notes">⚠️ También tienes presets en <code>cfggameplay.json</code> (${presetNames.map(esc).join(', ')}). El init.c se aplica después, así que lo que manda es lo de aquí.</div>` : ''}
      <datalist id="gList">${[...known.all].slice(0, 9000).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <div id="gOut" style="max-height:52vh;overflow:auto"></div>
      <p class="muted small">"al azar": sale uno de esa lista. Lo que no tiene × está dentro de código más complicado: puedes cambiarle el nombre pero no quitarlo desde aquí. Los cambios se ven al reiniciar, en personajes nuevos.</p><div id="mErr" class="merr"></div>`, {
      wide: true, okText: 'Revisar cambios',
      onOpen: body => {
        const re = () => { $('#gOut', body).innerHTML = draw(); };
        body.onclick = e => { const r = e.target.closest('[data-rmi]'); if (r) { const p = +r.dataset.rmi; remove.has(p) ? remove.delete(p) : remove.add(p); re(); return; } const a = e.target.closest('[data-rma]'); if (a) { add.splice(+a.dataset.rma, 1); re(); } };
        body.onchange = e => { if (e.target.classList.contains('gren')) { const v = e.target.value.trim(), it = ig.items.find(i => i.pos === +e.target.dataset.pos); if (/^[A-Za-z][A-Za-z0-9_]*$/.test(v) && v !== it.name) rename[it.pos] = v; else delete rename[it.pos]; re(); } };
        body.onkeydown = e => { if (e.key !== 'Enter') return; if (e.target.id === 'igAdd') { e.preventDefault(); e.stopPropagation(); const v = e.target.value.trim(); if (/^[A-Za-z][A-Za-z0-9_]*$/.test(v)) { add.push(v); re(); const n = $('#igAdd', body); if (n) n.focus(); } } else if (e.target.classList.contains('gren')) { e.preventDefault(); e.stopPropagation(); e.target.blur(); } };
        re();
      }
    });
    if (!b) return;
    if (!Object.keys(rename).length && !remove.size && !add.length) return info('Sin cambios', '<p>No cambiaste nada.</p>');
    const txt = DIAG.initGearApply(initC, ig, { rename, remove: [...remove], add });
    const d = DIAG.lineDiff(initC, txt);
    await reviewAndSave(M.mis, { 'init.c': initC }, { 'init.c': txt }, [{ rel: 'init.c', head: '── ropa de inicio', del: d.del, add: d.add }], '🎒 Revisa: equipo inicial (init.c)');
  }
  async function openSpawnGear() {
    if (!hasSrvApi()) return info('Equipo inicial', '<p>Esto funciona en la app de escritorio.</p>');
    const M = await toolMission('🎒 Equipo inicial');
    if (!M) return;
    const J = M.mis.jsonFiles || {};
    const knownSet = new Set(); for (const rel of M.order.types) for (const m of String(M.files[rel] || '').matchAll(/<type\s+name\s*=\s*"([^"]+)"/gi)) knownSet.add(key(m[1]));
    const knownFn = n => knownSet.has(key(n)) || VANILLA_OK.has(key(n)); knownFn.all = knownSet;
    const exp = await withBusy('Revisando de dónde sale la ropa de inicio…', () => expansionGear());
    const ig = M.mis.initC ? DIAG.initGear(M.mis.initC, knownFn) : null;
    let gpNames = []; try { gpNames = (JSON.parse(String(J['cfggameplay.json'] || '{}').replace(/^\uFEFF/, '')).PlayerData || {}).spawnGearPresetFiles || []; } catch (_) { }
    if (exp && exp.loadouts && exp.loadouts.length && (exp.useLoadouts || !(ig && ig.found && ig.items.length))) return openExpLoadouts(exp, knownFn);
    if (ig && ig.found && ig.items.length) return openInitGear(M, ig, knownFn, exp, gpNames);
    if (exp && (exp.clothing || exp.gear)) return info('🎒 Equipo inicial (lo pone Expansion)', expHtml(exp) + '<p class="small">Tu init.c y tu cfggameplay.json no ponen ropa propia; la pone Expansion.</p>');
    if (!J['cfggameplay.json']) return info('Sin cfggameplay.json', '<p>Tu misión no tiene <code>cfggameplay.json</code>, así que DayZ usa el equipo de fábrica (ropa civil al azar, una luz química y una fruta).</p><p class="muted small">Para usar equipo propio hace falta ese archivo y <code>enableCfgGameplayFile = 1;</code> en el serverDZ.cfg de tu hosting.</p>');
    let gp; try { gp = JSON.parse(J['cfggameplay.json'].replace(/^\uFEFF/, '')); } catch (_) { return info('cfggameplay.json con errores', '<p>Tu <code>cfggameplay.json</code> tiene un error de formato. Toca <b>Revisar misión</b>: te dice la línea exacta.</p>'); }
    gp.PlayerData = gp.PlayerData || {};
    let files = (gp.PlayerData.spawnGearPresetFiles || []).filter(f => typeof f === 'string');
    const presets = {}, bad = [];
    for (const f of files) { const t = J[f.replace(/\\/g, '/').replace(/^\.?\//, '')]; if (t == null) { bad.push(f + ' (no lo encontré)'); continue; } try { presets[f] = JSON.parse(t.replace(/^\uFEFF/, '')); } catch (_) { bad.push(f + ' (tiene un error de formato)'); } }
    let created = null;
    if (!Object.keys(presets).length) {
      const ok = await modal('🎒 Equipo inicial', `<p>Ahora tu servidor usa el <b>equipo de fábrica</b> de DayZ (ropa civil al azar, una luz química y una fruta).${bad.length ? ` <span class="bad">Tus presets no se pudieron leer: ${esc(bad.join(', '))}.</span>` : ''}</p><p>¿Creo un equipo propio para que lo edites? Lo guardo en <code>custom/spawn_gear_latinosz.json</code> y lo agrego en <code>cfggameplay.json</code>.</p><p class="muted small">Necesita <code>enableCfgGameplayFile = 1;</code> en el serverDZ.cfg (en Pingperfect suele estar en la configuración del servidor).</p>`, { okText: 'Crear equipo propio' });
      if (!ok) return;
      created = 'custom/spawn_gear_latinosz.json';
      presets[created] = gearTemplate();
      files = [created];
    }
    const known = new Set(); for (const rel of M.order.types) for (const m of String(M.files[rel] || '').matchAll(/<type\s+name\s*=\s*"([^"]+)"/gi)) known.add(key(m[1]));
    const chip = (t, path) => `<span class="gchip ${known.has(key(t)) || VANILLA_OK.has(key(t)) ? '' : 'unk'}" title="${known.has(key(t)) ? '' : 'No tiene type en tu misión: revisa el nombre'}">${esc(t)}<button data-rm='${esc(JSON.stringify(path))}' title="Quitar">×</button></span>`;
    const draw = () => Object.entries(presets).map(([f, p]) => `<div class="wzslot"><div class="hd"><b>📄 ${esc(p.name || f)}</b><span class="muted small">${esc(f)} · peso ${p.spawnWeight != null ? p.spawnWeight : 1}</span></div>
      ${(p.attachmentSlotItemSets || []).map((s, si) => `<div class="grow"><span class="gslot">${esc(GEAR_SLOT_ES[s.slotName] || s.slotName)}</span><div class="gitems">${(s.discreteItemSets || []).map((d, di) => chip(d.itemType, [f, 'slot', si, di])).join('')}<input class="gadd" list="gList" placeholder="+ agregar" data-add='${esc(JSON.stringify([f, 'slot', si]))}'></div></div>`).join('')}
      ${(p.discreteUnsortedItemSets || []).map((s, si) => `<div class="grow"><span class="gslot">🎒 ${esc(s.name || 'Inventario')}</span><div class="gitems">${(s.simpleChildrenTypes || []).map((t, ti) => chip(t, [f, 'cargo', si, ti])).join('')}<input class="gadd" list="gList" placeholder="+ agregar" data-add='${esc(JSON.stringify([f, 'cargo', si]))}'></div></div>`).join('')}
      <div class="row" style="gap:6px;margin-top:4px"><select class="gnew" data-f="${esc(f)}"><option value="">+ agregar parte del cuerpo…</option>${Object.keys(GEAR_SLOT_ES).filter(k => !(p.attachmentSlotItemSets || []).some(s => s.slotName === k)).map(k => `<option value="${k}">${esc(GEAR_SLOT_ES[k])}</option>`).join('')}</select></div></div>`).join('');
    const b = await modal('🎒 Equipo inicial de los jugadores', `
      <p class="small">Esto es lo que lleva un jugador nuevo al aparecer. Si en una parte pones varios items, sale <b>uno al azar</b>. Lo del inventario sale todo.${bad.length ? `<br><span class="bad">No pude leer: ${esc(bad.join(', '))}</span>` : ''}</p>
      <datalist id="gList">${[...known].slice(0, 9000).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <div id="gOut" style="max-height:56vh;overflow:auto"></div>
      <p class="muted small">En rojo: no tiene type en tu misión (puede estar mal escrito). Escribe el nombre exacto y presiona Enter para agregar.</p><div id="mErr" class="merr"></div>`, {
      wide: true, okText: 'Revisar cambios',
      onOpen: body => {
        const re = () => { $('#gOut', body).innerHTML = draw(); };
        const at = path => { const [f, kind, si, i] = path, p = presets[f]; return kind === 'slot' ? [p.attachmentSlotItemSets[si].discreteItemSets, i] : [p.discreteUnsortedItemSets[si].simpleChildrenTypes, i]; };
        body.onclick = e => { const r = e.target.closest('[data-rm]'); if (!r) return; const [arr, i] = at(JSON.parse(r.dataset.rm)); arr.splice(i, 1); re(); };
        body.onkeydown = e => {
          if (e.key !== 'Enter' || !e.target.dataset.add) return;
          e.preventDefault(); e.stopPropagation();
          const v = e.target.value.trim(); if (!/^[A-Za-z0-9_]+$/.test(v)) return;
          const [f, kind, si] = JSON.parse(e.target.dataset.add), p = presets[f];
          if (kind === 'slot') p.attachmentSlotItemSets[si].discreteItemSets.push(gearItem(v)); else p.discreteUnsortedItemSets[si].simpleChildrenTypes.push(v);
          re(); const nx = $(`[data-add='${CSS.escape(e.target.dataset.add)}']`, body); if (nx) nx.focus();
        };
        body.onchange = e => { if (!e.target.classList.contains('gnew') || !e.target.value) return; const p = presets[e.target.dataset.f]; (p.attachmentSlotItemSets = p.attachmentSlotItemSets || []).push({ slotName: e.target.value, discreteItemSets: [] }); re(); };
        re();
      }
    });
    if (!b) return;
    const orig = Object.assign({}, J), T = Object.assign({}, J), changes = [];
    for (const [f, p] of Object.entries(presets)) {
      // quitar partes vacías (DayZ no las necesita)
      p.attachmentSlotItemSets = (p.attachmentSlotItemSets || []).filter(s => (s.discreteItemSets || []).length);
      const rel = f.replace(/\\/g, '/').replace(/^\.?\//, ''), txt = JSON.stringify(p, null, 4) + '\n';
      if (T[rel] !== txt) { T[rel] = txt; const d = DIAG.lineDiff(orig[rel] || '', txt); changes.push({ rel, head: orig[rel] == null ? '── archivo nuevo' : '', del: d.del, add: d.add }); }
    }
    if (created) {
      gp.PlayerData.spawnGearPresetFiles = [created];
      const txt = JSON.stringify(gp, null, 4) + '\n';
      T['cfggameplay.json'] = txt; changes.push({ rel: 'cfggameplay.json', head: '── se agrega el equipo propio en PlayerData.spawnGearPresetFiles', add: `"spawnGearPresetFiles": ["${created}"]\n` });
    }
    if (!changes.length) return info('Sin cambios', '<p>No cambiaste nada.</p>');
    await reviewAndSave(M.mis, orig, T, changes, '🎒 Revisa: equipo inicial');
  }

  // ---------- 2.6: 📢 mensajes del servidor (db/messages.xml) ----------
  function parseMessages(text) {
    const out = [];
    for (const m of String(text || '').replace(/<!--[\s\S]*?-->/g, '').matchAll(/<message>([\s\S]*?)<\/message>/gi)) {
      const g = t => { const x = m[1].match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`, 'i')); return x ? x[1].trim() : ''; };
      out.push({ text: g('text').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'), delay: +g('delay') || 0, repeat: +g('repeat') || 0, deadline: +g('deadline') || 0, onconnect: g('onconnect') === '1', shutdown: g('shutdown') === '1' });
    }
    return out;
  }
  function messagesXml(list) {
    const e = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<messages>\n' + list.map(m => '\t<message>\n' +
      (m.delay ? `\t\t<delay>${m.delay}</delay>\n` : '') + (m.repeat ? `\t\t<repeat>${m.repeat}</repeat>\n` : '') + (m.deadline ? `\t\t<deadline>${m.deadline}</deadline>\n` : '') +
      (m.onconnect ? '\t\t<onconnect>1</onconnect>\n' : '') + (m.shutdown ? '\t\t<shutdown>1</shutdown>\n' : '') + `\t\t<text>${e(m.text)}</text>\n\t</message>\n`).join('') + '</messages>\n';
  }
  async function openMessages() {
    if (!hasSrvApi()) return info('Mensajes', '<p>Esto funciona en la app de escritorio.</p>');
    const M = await toolMission('📢 Mensajes del servidor');
    if (!M) return;
    const rel = Object.keys(M.files).find(r => key(r) === 'db/messages.xml') || 'db/messages.xml';
    const list = parseMessages(M.files[rel]);
    const kind = m => m.deadline ? 'dead' : m.onconnect ? 'conn' : 'rep';
    const row = (m, i) => `<div class="wzslot" data-i="${i}"><div class="hd"><select data-k="kind"><option value="conn" ${kind(m) === 'conn' ? 'selected' : ''}>👋 Al conectarse</option><option value="rep" ${kind(m) === 'rep' ? 'selected' : ''}>🔁 Cada cierto tiempo</option><option value="dead" ${kind(m) === 'dead' ? 'selected' : ''}>⏳ Cuenta regresiva</option></select><button data-del="${i}" title="Borrar">🗑</button></div>
      <input data-k="text" value="${esc(m.text)}" style="width:100%;margin:4px 0" placeholder="Texto del mensaje">
      <div class="row small" style="gap:12px;flex-wrap:wrap;align-items:center">
        ${kind(m) === 'rep' ? `<label>Primera vez a los <input type="number" min="0" data-k="delay" value="${m.delay}" style="width:60px"> min</label><label>Repetir cada <input type="number" min="0" data-k="repeat" value="${m.repeat}" style="width:60px"> min</label>` : ''}
        ${kind(m) === 'conn' ? `<label>Esperar <input type="number" min="0" data-k="delay" value="${m.delay}" style="width:60px"> min después de conectarse</label>` : ''}
        ${kind(m) === 'dead' ? `<label>Cuenta desde <input type="number" min="1" data-k="deadline" value="${m.deadline || 30}" style="width:60px"> min</label><label class="mcheck"><input type="checkbox" data-k="shutdown" ${m.shutdown ? 'checked' : ''}> <b>Apagar el servidor</b> al llegar a 0</label>` : ''}
      </div></div>`;
    const b = await modal('📢 Mensajes del servidor', `
      <p class="small">Mensajes que ven los jugadores en el chat. Puedes usar <code>#name</code> (nombre del servidor) y, en la cuenta regresiva, <code>#tmin</code> (minutos que faltan).</p>
      <div id="msgList" style="max-height:52vh;overflow:auto"></div>
      <button id="msgAdd">➕ Agregar mensaje</button>
      <p class="muted small">⚠️ <b>Apagar el servidor al llegar a 0</b> de verdad lo apaga. Si tu hosting ya reinicia solo (Pingperfect tiene reinicios programados), déjalo sin marcar y usa la cuenta regresiva solo como aviso, o mejor usa los avisos de reinicio del panel de tu hosting.</p><div id="mErr" class="merr"></div>`, {
      wide: true, okText: 'Revisar cambios',
      onOpen: body => {
        const draw = () => { $('#msgList', body).innerHTML = list.length ? list.map(row).join('') : '<p class="muted">No tienes mensajes. Agrega uno, por ejemplo la bienvenida.</p>'; };
        body.onclick = e => {
          if (e.target.id === 'msgAdd') { list.push({ text: 'Bienvenido a #name. Lee las reglas en nuestro Discord.', delay: 1, repeat: 0, deadline: 0, onconnect: true, shutdown: false }); draw(); return; }
          const d = e.target.closest('[data-del]'); if (d) { list.splice(+d.dataset.del, 1); draw(); }
        };
        const take = e => {
          const r = e.target.closest('[data-i]'); if (!r) return null; const m = list[+r.dataset.i], k = e.target.dataset.k;
          if (k === 'text') m.text = e.target.value; else if (k === 'shutdown') m.shutdown = e.target.checked; else if (k === 'kind') { m.onconnect = e.target.value === 'conn'; if (e.target.value !== 'dead') { m.deadline = 0; m.shutdown = false; } else m.deadline = m.deadline || 30; if (e.target.value !== 'rep') m.repeat = 0; else m.repeat = m.repeat || 30; return 'redraw'; }
          else if (k) m[k] = Math.max(0, Math.round(+e.target.value || 0));
          return 'ok';
        };
        body.oninput = e => { if (e.target.dataset.k !== 'kind') take(e); };
        body.onchange = e => { if (take(e) === 'redraw') draw(); };
        draw();
      },
      validate: () => list.some(m => !m.text.trim()) ? 'Hay un mensaje sin texto.' : null
    });
    if (!b) return;
    const txt = messagesXml(list), T = Object.assign({}, M.files);
    if (T[rel] === txt) return info('Sin cambios', '<p>No cambiaste nada.</p>');
    T[rel] = txt;
    const d = DIAG.lineDiff(M.files[rel] || '', txt);
    await reviewAndSave(M.mis, M.files, T, [{ rel, head: M.files[rel] == null ? '── archivo nuevo' : '', del: d.del, add: d.add }], '📢 Revisa: mensajes del servidor');
  }

  // ---------- 2.6: ☣️ zonas contaminadas (cfgeffectarea.json) ----------
  async function openZones() {
    if (!hasSrvApi()) return info('Zonas', '<p>Esto funciona en la app de escritorio.</p>');
    const M = await toolMission('☣️ Zonas contaminadas');
    if (!M) return;
    const J = M.mis.jsonFiles || {}, rel = 'cfgeffectarea.json';
    if (J[rel] == null) return info('Sin zonas', '<p>Tu misión no tiene <code>cfgeffectarea.json</code>, así que no hay zonas contaminadas fijas.</p>');
    let Z; try { Z = JSON.parse(J[rel].replace(/^\uFEFF/, '')); } catch (_) { return info('Archivo con errores', '<p><code>cfgeffectarea.json</code> tiene un error de formato. Toca <b>Revisar misión</b> para ver la línea.</p>'); }
    Z.Areas = Z.Areas || [];
    const W = /livonia|enoch/i.test(S.map) ? 12800 : 15360;
    let selI = 0;
    let zoom = false, moveMode = false;
    const svg = () => {
      const sx = x => x / W * 600, sy = z => 600 - z / W * 600;
      const cur = Z.Areas[selI], cp = cur && cur.Data && cur.Data.Pos;
      const vb = zoom && cp ? (() => { const s = 45, x = Math.min(600 - s, Math.max(0, sx(cp[0]) - s / 2)), y = Math.min(600 - s, Math.max(0, sy(cp[2]) - s / 2)); return [x, y, s, s]; })() : [0, 0, 600, 600];
      const k = vb[2] / 600; // en zoom todo se dibuja más fino
      const isCh = /chern/i.test(S.map || 'chernarus');
      const land = isCh ? `<polygon points="${D.CHERNARUS_LAND.map(([x, z]) => `${sx(x)},${sy(z)}`).join(' ')}" fill="#26331f" stroke="#3d5230" stroke-width="${k}"/>` : '';
      const towns = isCh ? D.CHERNARUS_TOWNS.map(([n, x, z]) => `<circle cx="${sx(x)}" cy="${sy(z)}" r="${2 * k}" fill="#aaa"/><text x="${sx(x) + 4 * k}" y="${sy(z) + 3 * k}" font-size="${9 * k}" fill="#999">${esc(n)}</text>`).join('') : '';
      const safe = (Z.SafePositions || []).map(p => `<circle cx="${sx(p[0])}" cy="${sy(p[1])}" r="${1.6 * k}" fill="#5fd068" pointer-events="none"/>`).join('');
      const areas = Z.Areas.map((a, i) => { const p = (a.Data && a.Data.Pos) || [0, 0, 0], r = Math.max(5 * k, ((a.Data && a.Data.Radius) || 100) / W * 600), on = i === selI;
        return `<g data-z="${i}" style="cursor:pointer"><circle cx="${sx(p[0])}" cy="${sy(p[2])}" r="${Math.max(r, 11 * k)}" fill="transparent"/><circle cx="${sx(p[0])}" cy="${sy(p[2])}" r="${r}" fill="${on ? 'rgba(255,215,40,.5)' : 'rgba(200,220,40,.28)'}" stroke="${on ? '#ffe14a' : '#b8c82a'}" stroke-width="${(on ? 2.5 : 1.2) * k}"/>${on || zoom ? `<text x="${sx(p[0]) + r + 3 * k}" y="${sy(p[2]) + 3 * k}" font-size="${(zoom ? 8 : 10) * k}" fill="#ffe14a" pointer-events="none">${esc(a.AreaName || 'Zona ' + (i + 1))}</text>` : ''}<title>${esc(a.AreaName || 'Zona ' + (i + 1))}</title></g>`; }).join('');
      return `<svg id="zSvg" viewBox="${vb.join(' ')}" style="width:100%;max-width:520px;background:#1a2433;border-radius:6px;cursor:${moveMode ? 'crosshair' : 'default'}">${land}${towns}${safe}${areas}</svg>
        <div class="row small" style="gap:10px;margin-top:6px;flex-wrap:wrap;align-items:center"><button id="zZoom">${zoom ? '🔎 Ver todo el mapa' : '🔍 Acercar a la zona elegida'}</button><label class="mcheck"><input type="checkbox" id="zMove" ${moveMode ? 'checked' : ''}> Mover la zona elegida tocando el mapa</label></div>
        <div class="muted small" style="margin-top:4px">🟡 zonas contaminadas (toca una para elegirla) · 🟢 lugares seguros a donde el juego manda a los jugadores (no se editan aquí)</div>`;
    };
    const form = () => { const a = Z.Areas[selI]; if (!a) return '<p class="muted">No hay zonas. Agrega una.</p>'; a.Data = a.Data || {}; const p = a.Data.Pos || [0, 0, 0];
      return `<div class="wzslot"><div class="hd"><b>☣️ ${esc(a.AreaName || 'Zona ' + (selI + 1))}</b><button id="zDel">🗑 Quitar esta zona</button></div>
        <div class="mgrid small"><label>Nombre<input data-zk="AreaName" value="${esc(a.AreaName || '')}"></label>
        <label>X<input type="number" data-zk="x" value="${Math.round(p[0])}"></label><label>Z<input type="number" data-zk="z" value="${Math.round(p[2])}"></label>
        <label>Radio (metros)<input type="number" min="10" data-zk="Radius" value="${Math.round(a.Data.Radius || 100)}"></label></div>
        <p class="muted small">Tipo: ${esc(a.Type || '—')}. La altura y las partículas se quedan como están.</p></div>`; };
    const b = await modal('☣️ Zonas contaminadas', `
      <div class="row" style="gap:14px;align-items:flex-start;flex-wrap:wrap"><div id="zMap" style="flex:1;min-width:300px"></div>
      <div style="flex:1;min-width:280px"><div class="small" style="margin-bottom:6px">${Z.Areas.length} zona(s). Elige una en la lista o tocando su círculo en el mapa.</div>
      <select id="zSel" style="width:100%">${Z.Areas.map((a, i) => `<option value="${i}">${esc(a.AreaName || 'Zona ' + (i + 1))}</option>`).join('')}</select><div id="zForm" style="margin-top:8px"></div>
      <button id="zAdd">➕ Copiar esta zona en otro lugar</button></div></div>
      <p class="muted small">Copia los valores de X y Z desde iZurvive (pestaña Eventos) o desde el juego. Los cambios se ven después de reiniciar.</p><div id="mErr" class="merr"></div>`, {
      wide: true, okText: 'Revisar cambios',
      onOpen: body => {
        const draw = () => { $('#zMap', body).innerHTML = svg(); $('#zForm', body).innerHTML = form(); const s = $('#zSel', body); s.innerHTML = Z.Areas.map((a, i) => `<option value="${i}" ${i === selI ? 'selected' : ''}>${esc(a.AreaName || 'Zona ' + (i + 1))}</option>`).join(''); };
        body.onclick = e => {
          if (e.target.id === 'zZoom') { zoom = !zoom; draw(); return; }
          const c = e.target.closest('[data-z]'); if (c && !moveMode) { selI = +c.dataset.z; draw(); return; }
          const sv = e.target.closest('#zSvg');
          if (sv && moveMode && Z.Areas[selI]) { const pt = sv.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(sv.getScreenCTM().inverse()); const a = Z.Areas[selI]; a.Data.Pos = a.Data.Pos || [0, 0, 0]; a.Data.Pos[0] = Math.round(q.x / 600 * W); a.Data.Pos[2] = Math.round((600 - q.y) / 600 * W); draw(); return; }
          if (e.target.id === 'zDel' && Z.Areas[selI]) { Z.Areas.splice(selI, 1); selI = Math.max(0, selI - 1); draw(); }
          if (e.target.id === 'zAdd' && Z.Areas[selI]) { const cp = JSON.parse(JSON.stringify(Z.Areas[selI])); cp.AreaName = (cp.AreaName || 'Zona') + ' (copia)'; cp.Data.Pos = [cp.Data.Pos[0] + 500, cp.Data.Pos[1], cp.Data.Pos[2] + 500]; Z.Areas.push(cp); selI = Z.Areas.length - 1; draw(); }
        };
        body.onchange = e => {
          if (e.target.id === 'zSel') { selI = +e.target.value; draw(); return; }
          if (e.target.id === 'zMove') { moveMode = e.target.checked; draw(); return; }
          const k = e.target.dataset.zk, a = Z.Areas[selI]; if (!k || !a) return;
          if (k === 'AreaName') a.AreaName = e.target.value;
          else if (k === 'x') a.Data.Pos[0] = +e.target.value || 0; else if (k === 'z') a.Data.Pos[2] = +e.target.value || 0;
          else if (k === 'Radius') a.Data.Radius = Math.max(10, +e.target.value || 10);
          draw();
        };
        draw();
      }
    });
    if (!b) return;
    const txt = JSON.stringify(Z, null, 4) + '\n';
    if (txt.replace(/\s/g, '') === J[rel].replace(/^\uFEFF/, '').replace(/\s/g, '')) return info('Sin cambios', '<p>No cambiaste nada.</p>');
    const orig = Object.assign({}, J), T = Object.assign({}, J, { [rel]: txt });
    const d = DIAG.lineDiff(J[rel], txt);
    await reviewAndSave(M.mis, orig, T, [{ rel, del: d.del, add: d.add }], '☣️ Revisa: zonas contaminadas');
  }

  // ---------- 2.6: ✅ revisión antes de reiniciar ----------
  async function preRestartCheck() {
    if (!hasSrvApi()) return info('Revisión', '<p>Esto funciona en la app de escritorio.</p>');
    await loadSrv();
    if (!srvReady()) { showTab('server'); return info('Falta configurar', '<p>Pon los datos de tu servidor en la pestaña <b>Servidor</b> y toca <b>Guardar y probar</b>.</p>'); }
    const R = [];
    const mis = await withBusy('1/4 · Bajando y revisando tu misión…', () => window.dzapi.srvPull());
    if (!mis || !mis.ok) return info('No pude bajar la misión', `<p>${esc((mis && mis.error) || 'Error')}</p>`);
    DG.mis = mis; noteMission(mis);
    DG.res = DIAG.analyzeMission(mis, { known: n => !!S.items[key(n)] || VANILLA_OK.has(key(n)) });
    pruneFixes(DG.res.issues, DG.res.files);
    const me = DG.res.issues.filter(i => i.sev === 'err'), mw = DG.res.issues.filter(i => i.sev === 'warn');
    const je = me.filter(i => i.group === 'Archivos JSON con errores');
    setStatus('mission', { err: me.length, warn: mw.length });
    R.push({ ok: !me.length ? (mw.length ? 'warn' : 'ok') : 'bad', t: '🩺 Misión (XML)', v: me.length ? `${me.length} error(es): ${me.slice(0, 3).map(i => i.title).join(' · ')}` : mw.length ? `${mw.length} aviso(s), sin errores` : 'Sin errores', go: 'mis' });
    R.push({ ok: je.length ? 'bad' : 'ok', t: '📋 Archivos .json', v: je.length ? je.map(i => i.title).join(' · ') : `${Object.keys(mis.jsonFiles || {}).length} archivo(s) bien escritos`, go: 'mis' });
    if (srv.logsPath) {
      const L = await withBusy('2/4 · Leyendo el último log…', () => window.dzapi.srvLogs());
      const rpt = L && L.ok && L.files.find(f => /\.rpt$/i.test(f.name));
      if (rpt) {
        const g = await withBusy('2/4 · Leyendo el último log…', () => window.dzapi.srvLog(rpt.name, 6));
        if (g.ok) {
          const res = DIAG.analyzeLog(g.text, {}); const le = res.issues.filter(i => i.sev === 'err');
          setStatus('log', { err: le.length, warn: res.issues.filter(i => i.sev === 'warn').length });
          R.push({ ok: le.length ? 'warn' : 'ok', t: '📜 Último log', v: le.length ? `${le.length} error(es) en el log actual (revísalos: algunos son de mods)` : 'Sin errores', go: 'log' });
        }
      }
      const crash = L && L.ok && L.files.find(f => /^crash.*\.log$/i.test(f.name));
      if (crash && crash.modifiedAt && Date.now() - new Date(crash.modifiedAt).getTime() < 864e5) R.push({ ok: 'warn', t: '💥 Crash', v: `Hubo un crash en las últimas 24 h (${crash.name})`, go: 'log' });
    }
    if (window.dzapi.srvMods && srv.missionPath) {
      const L = await withBusy('3/4 · Buscando tus mods en el servidor…', () => window.dzapi.srvMods());
      const own = L && L.ok ? L.mods.filter(m => m.pbos && /latin|^@lz/i.test(m.name)).map(m => m.name) : [];
      if (own.length) {
        const r = await withBusy(`3/4 · Revisando items sin type en ${own.join(', ')}…`, () => window.dzapi.srvScanMods(own));
        if (r && r.ok) {
          const known = new Set(); for (const rel of DG.res.order.types) for (const m of String(DG.res.files[rel] || '').matchAll(/<type\s+name\s*=\s*"([^"]+)"/gi)) known.add(key(m[1]));
          const miss = [];
          for (const p of r.pbos) { try { for (const it of P.itemsFromConfigEntries(p.entries, p.pbo, p.prefix).items) if (!NON_LOOT_NAME.test(it.name) && !(it.chain || []).some(c => NON_LOOT_BASE.test(c)) && !known.has(key(it.name))) miss.push(it.name); } catch (_) { } }
          setStatus('missing', { count: miss.length });
          R.push({ ok: miss.length ? 'warn' : 'ok', t: '🧩 Items sin type', v: miss.length ? `${miss.length} sin type: ${[...new Set(miss)].slice(0, 5).join(', ')}${miss.length > 5 ? '…' : ''}` : `Todo lo de ${own.join(', ')} tiene type`, go: 'miss' });
        }
      }
    }
    const SL = await window.dzapi.snapList();
    const last = SL && SL.ok ? SL.list[0] : null;
    R.push({ ok: !last ? 'warn' : Date.now() - last.date > 7 * 864e5 ? 'warn' : 'ok', t: '🕰️ Foto de la misión', v: last ? `Última: ${last.name} (${ago(last.date)})` : 'No tienes ninguna foto', go: 'snap' });
    const bad = R.some(r => r.ok === 'bad'), warn = R.some(r => r.ok === 'warn');
    const b = await modal(bad ? '⛔ Antes de reiniciar, arregla esto' : warn ? '⚠️ Puedes reiniciar (revisa los avisos)' : '✅ Listo para reiniciar', `
      ${R.map(r => `<div class="htile ${r.ok}" style="margin:6px 0;min-height:0"><span class="ht">${esc(r.t)}</span><span class="hv">${r.ok === 'ok' ? '✔' : r.ok === 'bad' ? '⛔' : '⚠️'} ${esc(r.v)}</span>${r.ok !== 'ok' ? `<button data-go="${r.go}">Ver / arreglar</button>` : ''}</div>`).join('')}
      <p class="muted small">${bad ? 'Con errores en los XML o .json, el servidor puede ignorar esos archivos.' : 'Recuerda: los cambios que subiste se cargan al reiniciar.'}</p>`, {
      okText: 'Cerrar', noCancel: true,
      onOpen: body => { body.onclick = e => { const g = e.target.closest('[data-go]'); if (!g) return; $('#mOk').click(); const k = g.dataset.go; setTimeout(() => { if (k === 'mis') { showTab('server'); renderDiag(`Misión: ${mis.remote || mis.dir}`, DG.res.issues, ''); } else if (k === 'log') { showTab('server'); runLogDiag(true); } else if (k === 'miss') toolMissingTypes(); else if (k === 'snap') openSnapshots(); }, 50); }; }
    });
    renderPanel();
  }

  // ---------- 2.6.3: 🔢 cuántos hay en el mapa (mod de servidor @LZ_Conteo) ----------
  // conteo.txt v2: tipo, suelo, jugadores, guardado. v1 (viejo): tipo, total
  function parseConteo(text) {
    const out = {}; let ok = false, v2 = false;
    for (const ln of String(text || '').split(/\r?\n/)) {
      if (ln.startsWith('#')) { if (/^#(LZ_Conteo|fin)/.test(ln)) ok = true; if (/^#LZ_Conteo v2/.test(ln)) v2 = true; continue; }
      const c = ln.split('\t'); if (c.length < 2 || !c[0]) continue;
      const n = c.slice(1).map(x => +x || 0);
      out[c[0]] = c.length >= 4 ? { suelo: n[0], jug: n[1], guard: n[2] } : { suelo: null, jug: null, guard: null, total: n[0] };
    }
    if (!ok) return null;
    for (const v of Object.values(out)) if (v.total == null) v.total = v.suelo + v.jug + v.guard;
    out.__v2 = v2; return out;
  }
  async function conteoInstallInfo(why) {
    const b = await modal('🔢 Cuántos hay en el mapa', `
      <p>${why}</p>
      <p>DayZ no guarda en ningún archivo cuántos items hay ahora mismo. Para saberlo, el servidor tiene que contarlos. Para eso está <b>@LZ_Conteo</b>, un mod pequeño <b>solo de servidor</b> (los jugadores no lo descargan): cuenta cada item y vehículo cuando aparece o desaparece, y cada 2 minutos deja la lista en <code>profiles/LZ_Conteo/conteo.txt</code>, que es lo que lee este botón.</p>
      <ol class="small">
        <li>Toca <b>Subir @LZ_Conteo a mi servidor</b> (lo pongo al lado de tus otros mods).</li>
        <li>En el panel de Pingperfect, en los parámetros de arranque, agrega <code>@LZ_Conteo</code> a <b>-serverMod=</b> (como hiciste con @RaidControl). Ej.: <code>-serverMod=@RaidControl;@LZ_Conteo</code></li>
        <li>Reinicia. A los 2 minutos de arrancar ya puedes buscar aquí.</li>
      </ol>
      <p class="muted small">Recomendado: pruébalo primero en tu servidor local. Cuenta lo que existe en el servidor: en el suelo, en bases y lo que llevan los jugadores (incluye los guardados). No cambia nada del juego.</p>`, { okText: '☁️ Subir @LZ_Conteo a mi servidor' });
    if (!b) return;
    const r = await withBusy('Subiendo @LZ_Conteo…', () => window.dzapi.srvInstallConteo());
    if (!r || !r.ok) return info('No se pudo subir', `<p>${esc((r && r.error) || 'Error')}</p>`);
    addHistory({ title: 'Subí el mod @LZ_Conteo', files: ['@LZ_Conteo'] }); renderPanel();
    await info('✔ Subido', `<p>Quedó en <code>${esc(r.remote)}</code>.</p><p>Ahora agrega <code>@LZ_Conteo</code> a <b>-serverMod=</b> en Pingperfect y reinicia.</p>`);
  }
  async function openConteo(q0) {
    if (!hasSrvApi()) return info('Cuántos hay', '<p>Esto funciona en la app de escritorio.</p>');
    await loadSrv();
    if (!srvReady()) { showTab('server'); return info('Falta configurar', '<p>Pon los datos de tu servidor en la pestaña <b>Servidor</b>.</p>'); }
    if (!srv.logsPath) return info('Falta la carpeta de logs', '<p>En <b>Servidor</b> pon la carpeta de logs/profiles (ej. <code>/192.169.89.52_2302/profiles</code>). Ahí deja su lista el mod.</p>');
    const r = await withBusy('Leyendo el conteo del servidor…', () => window.dzapi.srvConteo());
    if (!r || !r.ok) return info('No pude leer', `<p>${esc((r && r.error) || 'Error')}</p>`);
    const C = r.found ? parseConteo(r.text) : null;
    const V2 = C && C.__v2; if (C) delete C.__v2;
    if (C) saveConteoHist(C, r.date);
    if (!C) return conteoInstallInfo(r.found ? 'El archivo del conteo está vacío o a medias. Espera 2 minutos y vuelve a intentar.' : 'Todavía no encuentro el conteo en tu servidor.');
    // nominal/min de tu misión para comparar (si ya la bajé)
    const NOM = {};
    try { if (DG.res) for (const t of Object.values(lastTypes(DG.res.files, DG.res.order))) NOM[key(t.name)] = t; } catch (_) { }
    const names = Object.keys(C).sort((a, b) => a.localeCompare(b));
    const main = v => V2 ? v.suelo : v.total, total = Object.values(C).reduce((a, v) => a + main(v), 0);
    const age = r.date ? Date.now() - r.date : null;
    const old = age != null && age > 10 * 60e3;
    const render = q => {
      const k = key(q.trim()); if (!k) return '<p class="muted small">Escribe un nombre, por ejemplo <code>AKM</code>, <code>AK</code>, <code>Cessna</code> o <code>LZ_G36</code>.</p>';
      const exact = names.filter(n => key(n) === k), part = names.filter(n => key(n) !== k && key(n).includes(k)).sort((a, b) => main(C[b]) - main(C[a]));
      const L = exact.concat(part).slice(0, 80);
      if (!L.length) return `<p>No hay ninguno de <b>${esc(q)}</b> en el servidor ahora mismo.</p><p class="muted small">Si estás seguro del nombre, es que hay 0. Revisa el nombre exacto con 🔎 Buscar item.</p>`;
      const sum = L.reduce((a, n) => a + main(C[n]), 0);
      const nomCell = n => { const t = NOM[key(n)]; return t ? `${+t.nominal || 0} (${+t.min || 0})` : '<span class="muted small">—</span>'; };
      return `${L.length > 1 ? `<p><b>${nf(sum)}</b> ${V2 ? 'en el mundo' : 'en total'} entre ${L.length} tipo(s) que contienen "${esc(q)}".</p>` : ''}
        <table class="ctab"><tr><th>Item</th>${V2 ? '<th>🌍 En el mundo</th><th class="muted">Jugadores</th><th class="muted">Guardado</th>' : '<th>Hay ahora</th>'}<th>Nominal (mín)</th></tr>${L.map(n => { const v = C[n];
          return `<tr data-ctn="${esc(n)}" style="cursor:pointer" title="Ver gráfica"><td><code>${esc(n)}</code></td>${V2 ? `<td><b class="big">${nf(v.suelo)}</b></td><td class="muted">${nf(v.jug)}</td><td class="muted">${nf(v.guard)}</td>` : `<td><b class="big">${nf(v.total)}</b></td>`}<td>${nomCell(n)}</td></tr>`; }).join('')}</table>
        ${part.length + exact.length > 80 ? '<p class="muted small">Muestro los primeros 80; escribe algo más exacto.</p>' : ''}`;
    };
    await modal('🔢 Cuántos hay en el mapa', `
      <div class="row" style="gap:8px"><input id="ctQ" list="ctList" placeholder="Escribe el item, ej. AKM" style="flex:1" value="${esc(q0 || '')}"><datalist id="ctList">${names.slice(0, 9000).map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>
      <p class="small ${old ? 'bad' : 'muted'}" style="margin:6px 0">Conteo del servidor ${age != null ? ago(r.date) : ''} · ${nf(names.length)} tipos · ${nf(total)} objetos ${V2 ? 'en el mundo' : ''}. Se actualiza cada 2 minutos.${old ? ' ⚠ Es viejo: ¿el servidor está apagado o se quitó @LZ_Conteo?' : ''}</p>
      <div id="ctOut"></div>
      <p class="muted small">${V2 ? '🌍 <b>En el mundo</b>: lo que está suelto ahora mismo (loot en el suelo y vehículos). <b>Jugadores</b>: lo que llevan encima (también desconectados). <b>Guardado</b>: dentro de carpas, barriles, carros o puesto en puertas.' : '⚠ Tu servidor tiene el conteo viejo (todo junto). Actualiza LZ_Pack para ver separado lo que está en el mundo.'} ${Object.keys(NOM).length ? '' : 'Para ver el nominal al lado, toca antes "Revisar misión".'}</p>`, {
      wide: true, okText: 'Cerrar', noCancel: true,
      onOpen: body => { const q = $('#ctQ', body), out = $('#ctOut', body); const go = () => { out.innerHTML = render(q.value); const rows = $$('[data-ctn]', out); if (rows.length) out.insertAdjacentHTML('beforeend', `<div id="ctChart">${conteoChart(rows[0].dataset.ctn)}</div>`); }; out.onclick = e => { const r = e.target.closest('[data-ctn]'); if (r && $('#ctChart', out)) $('#ctChart', out).innerHTML = conteoChart(r.dataset.ctn); }; q.oninput = go; q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(); } }; go(); setTimeout(() => q.focus(), 30); }
    });
  }

  // ---------- 2.7: 📦 Mis mods: armar PBO y firmar ----------
  const MODKEY = 'dzts-modkey';
  const getModKey = () => { try { return localStorage.getItem(MODKEY) || ''; } catch (_) { return ''; } };
  const setModKey = p => { try { localStorage.setItem(MODKEY, p || ''); } catch (_) { } };
  const baseName = p => String(p || '').split(/[\\/]/).pop();
  const dirName = p => String(p || '').replace(/[\\/][^\\/]*$/, '');
  const mtRes = r => {
    const lines = [];
    if (r.signed) lines.push(`✔ Firmado con <b>${esc(r.signed.key)}</b>: <code>${esc(baseName(r.signed.bisign))}</code>`);
    if (r.signError) lines.push(`<span class="bad">⚠ No se firmó: ${esc(r.signError)}</span>`);
    if (r.warn && r.warn.length) lines.push(...r.warn.map(w => `<span class="bad">⚠ ${esc(w)}</span>`));
    if (r.backup && r.backup.length) lines.push(`<span class="muted small">Respaldo del anterior: <code>${esc(dirName(r.backup[0]))}</code></span>`);
    return lines.map(l => `<p>${l}</p>`).join('');
  };
  async function keyField(body) {
    const k = getModKey();
    $('#mkKey', body).textContent = k ? baseName(k) : 'sin clave (no se firma)';
    $('#mkPick', body).onclick = async () => { const p = await window.dzapi.mtPick('key', k || undefined); if (p) { setModKey(p); $('#mkKey', body).textContent = baseName(p); } };
    $('#mkNone', body).onclick = () => { setModKey(''); $('#mkKey', body).textContent = 'sin clave (no se firma)'; };
  }
  const keyRow = `<div class="row small" style="gap:8px;align-items:center;margin:8px 0">🔑 Firmar con: <b id="mkKey"></b><button id="mkPick">Elegir clave…</button><button id="mkNone" title="No firmar">✕</button></div>`;

  async function openModTools() {
    if (!window.dzapi || !window.dzapi.mt) return info('Mis mods', '<p>Esto funciona en la app de escritorio.</p>');
    const k = getModKey();
    const pick = await modal('📦 Mis mods: armar PBO y firmar', `
      <p class="small">Para tus mods (como LZ_Pack). Antes de cambiar un PBO se guarda una copia en <code>Documentos\\DayZ Types Studio\\respaldos_pbo</code>.</p>
      <div class="hgrid">
        <button class="homecard" data-mt="add"><span class="hi">➕</span><b>Meter una carpeta en un PBO</b><span>Ej. meter <code>Conteo</code> dentro de LZ_Pack. Si ya existe, la reemplaza.</span></button>
        <button class="homecard" data-mt="pack"><span class="hi">📦</span><b>Armar un PBO de una carpeta</b><span>Tu mod sin empaquetar → <code>.pbo</code> listo para Addons.</span></button>
        <button class="homecard" data-mt="sign"><span class="hi">✍️</span><b>Firmar un PBO</b><span>Crea el <code>.bisign</code> con tu clave para que no boten a los jugadores.</span></button>
        <button class="homecard" data-mt="verify"><span class="hi">🔍</span><b>Revisar firmas</b><span>Te dice si el <code>.bisign</code> de un PBO sirve con las claves de tu mod.</span></button>
        <button class="homecard" data-mt="keys"><span class="hi">🔑</span><b>Crear clave nueva</b><span>Hace un par <code>.bikey</code> (para el servidor) y <code>.biprivatekey</code> (solo tuya).</span></button>
      </div>
      <p class="muted small">Clave para firmar: <b>${k ? esc(baseName(k)) : 'todavía no elegida'}</b>. Los modelos y texturas tienen que estar ya convertidos (.p3d, .paa) como siempre.</p>`, {
      wide: true, okText: 'Cerrar', noCancel: true,
      onOpen: body => { body.onclick = e => { const b = e.target.closest('[data-mt]'); if (!b) return; const c = b.dataset.mt; $('#mOk').click(); setTimeout(() => ({ add: mtAdd, pack: mtPack, sign: mtSign, verify: mtVerify, keys: mtKeys })[c](), 60); }; }
    });
  }
  async function mtAdd() {
    const pbo = await window.dzapi.mtPick('pbo'); if (!pbo) return;
    const S0 = await withBusy('Leyendo el PBO…', () => window.dzapi.mt('summary', { pbo }));
    if (!S0.ok) return info('No pude leer el PBO', `<p>${esc(S0.error)}</p>`);
    let dir = null, asName = '';
    const ok = await modal(`➕ Meter una carpeta en ${esc(baseName(pbo))}`, `
      <p class="small">Prefijo <code>${esc(S0.prefix)}</code> · ${S0.files} archivos · carpetas: ${S0.folders.map(f => `<code>${esc(f.name)}</code>`).join(' ')}</p>
      <div class="row" style="gap:8px;align-items:center"><button id="maDir">📁 Elegir la carpeta…</button><span id="maDirTxt" class="muted small">ninguna</span></div>
      <label class="small" style="display:block;margin-top:8px">Nombre dentro del PBO <input id="maAs" placeholder="ej. Conteo"></label>
      <p class="muted small" id="maNote">Si ya hay una carpeta con ese nombre adentro, se reemplaza completa.</p>
      ${keyRow}<div id="mErr" class="merr"></div>`, {
      okText: 'Meter y firmar',
      onOpen: body => { keyField(body); $('#maDir', body).onclick = async () => { const d = await window.dzapi.mtPick('folder'); if (!d) return; dir = d; $('#maDirTxt', body).textContent = d; if (!$('#maAs', body).value) $('#maAs', body).value = baseName(d); };
        $('#maAs', body).oninput = () => { const v = $('#maAs', body).value.trim().toLowerCase(); const hit = S0.folders.find(f => f.name.toLowerCase() === v); $('#maNote', body).innerHTML = hit ? `<span class="bad">Ya existe <b>${esc(hit.name)}</b> (${hit.n} archivos): se va a reemplazar.</span>` : 'Se agrega como carpeta nueva.'; }; },
      validate: body => { asName = $('#maAs', body).value.trim(); return !dir ? 'Elige la carpeta.' : !/^[\w .\\/-]+$/.test(asName) ? 'Pon un nombre válido.' : null; }
    });
    if (!ok) return;
    const r = await withBusy(`Metiendo ${asName} en ${baseName(pbo)}…`, () => window.dzapi.mt('add', { pbo, dir, asName, keyPath: getModKey() }));
    if (!r.ok) return info('No se pudo', `<p>${esc(r.error)}</p>`);
    addHistory({ title: `Metí ${asName} en ${baseName(pbo)}`, files: [baseName(pbo)] }); renderPanel();
    await info('✔ Listo', `<p>${r.replaced ? `Reemplacé <b>${esc(r.inside)}</b> (${r.replaced} archivos viejos) con` : 'Agregué'} ${r.added} archivo(s) en <code>${esc(baseName(pbo))}</code>.</p>${mtRes(r)}<p class="muted small">Súbelo al Workshop y al servidor como siempre.</p><p><button onclick="window.dzapi.openPath(${esc(JSON.stringify(pbo))})">📂 Abrir carpeta</button></p>`);
  }
  async function mtPack() {
    const dir = await window.dzapi.mtPick('folder'); if (!dir) return;
    const pf = await window.dzapi.mt('prefix', { dir });
    let out = null, prefix = '';
    const ok = await modal(`📦 Armar PBO de ${esc(baseName(dir))}`, `
      <label class="small" style="display:block">Prefijo (ruta interna del mod) <input id="mpPre" value="${esc(pf.prefix || baseName(dir))}"></label>
      <div class="row" style="gap:8px;align-items:center;margin-top:8px"><button id="mpOut">💾 Dónde guardarlo…</button><span id="mpOutTxt" class="muted small">elige (normalmente la carpeta Addons de tu mod)</span></div>
      ${keyRow}<p class="muted small">Si ya existe un PBO con ese nombre, se guarda copia antes de reemplazarlo. El prefijo sale del archivo <code>$PBOPREFIX$</code> si la carpeta lo tiene.</p><div id="mErr" class="merr"></div>`, {
      okText: 'Armar y firmar',
      onOpen: body => { keyField(body); $('#mpOut', body).onclick = async () => { const p = await window.dzapi.mtPick('save', baseName(dir) + '.pbo'); if (p) { out = p; $('#mpOutTxt', body).textContent = p; } }; },
      validate: body => { prefix = $('#mpPre', body).value.trim(); return !out ? 'Elige dónde guardar el PBO.' : !prefix ? 'Falta el prefijo.' : null; }
    });
    if (!ok) return;
    const r = await withBusy('Armando el PBO…', () => window.dzapi.mt('pack', { dir, out, prefix, keyPath: getModKey() }));
    if (!r.ok) return info('No se pudo', `<p>${esc(r.error)}</p>`);
    addHistory({ title: `Armé ${baseName(out)}`, files: [baseName(out)] }); renderPanel();
    await info('✔ PBO listo', `<p><code>${esc(baseName(out))}</code>: ${r.files} archivo(s), prefijo <code>${esc(r.prefix)}</code>, ${nf(Math.round(r.bytes / 1024))} KB.</p>${mtRes(r)}<p><button onclick="window.dzapi.openPath(${esc(JSON.stringify(out))})">📂 Abrir carpeta</button></p>`);
  }
  async function mtSign() {
    const pbo = await window.dzapi.mtPick('pbo'); if (!pbo) return;
    const ok = await modal(`✍️ Firmar ${esc(baseName(pbo))}`, `<p class="small">Se crea <code>${esc(baseName(pbo))}.&lt;clave&gt;.bisign</code> al lado del PBO. Las firmas viejas de ese PBO se guardan en el respaldo y se quitan.</p>${keyRow}<p class="muted small">El servidor tiene que tener la <code>.bikey</code> de esa clave en su carpeta <code>keys</code>.</p><div id="mErr" class="merr"></div>`, { okText: 'Firmar', onOpen: body => keyField(body), validate: () => getModKey() ? null : 'Elige tu clave (.biprivatekey).' });
    if (!ok) return;
    const r = await withBusy('Firmando…', () => window.dzapi.mt('sign', { pbo, keyPath: getModKey() }));
    if (!r.ok) return info(r.code === 'NOSCRIPTS' ? 'Fírmalo con DS Utils' : 'No se pudo', `<p>${esc(r.error)}</p>`);
    await info('✔ Firmado', mtRes(r));
  }
  async function mtVerify() {
    const pbo = await window.dzapi.mtPick('pbo'); if (!pbo) return;
    const r = await withBusy('Revisando firmas…', () => window.dzapi.mt('verify', { pbo }));
    if (!r.ok) return info('No se pudo', `<p>${esc(r.error)}</p>`);
    await info(`🔍 Firmas de ${esc(baseName(pbo))}`, (r.sigs.length ? r.sigs.map(s => `<p>${s.ok ? '✔' : s.ok === null ? '❔' : '⛔'} <code>${esc(s.sig)}</code> ${s.ok ? `válida con <b>${esc(s.key)}.bikey</b>` : esc(s.why || '')}</p>`).join('') : '<p class="bad">⛔ Este PBO no tiene ninguna firma (.bisign) al lado: si el servidor revisa firmas, va a botar a los jugadores.</p>') + `<p class="muted small">Claves en la carpeta Keys del mod: ${r.keys.length ? r.keys.map(k => `<code>${esc(k)}</code>`).join(' ') : 'ninguna'}</p>`);
  }
  async function mtKeys() {
    let dir = null, kname = '';
    const ok = await modal('🔑 Crear clave nueva', `
      <label class="small" style="display:block">Nombre <input id="mkName" placeholder="ej. LatinosZ" maxlength="40"></label>
      <div class="row" style="gap:8px;align-items:center;margin-top:8px"><button id="mkDir">📁 Dónde guardarla…</button><span id="mkDirTxt" class="muted small">elige</span></div>
      <p class="muted small">⚠ Guarda la <b>.biprivatekey</b> en un lugar seguro y no la subas a ningún lado (ni dentro del mod). La <b>.bikey</b> va en la carpeta <code>Keys</code> de tu mod y en <code>keys</code> del servidor.</p><div id="mErr" class="merr"></div>`, {
      okText: 'Crear', onOpen: body => { $('#mkDir', body).onclick = async () => { const d = await window.dzapi.mtPick('dir'); if (d) { dir = d; $('#mkDirTxt', body).textContent = d; } }; },
      validate: body => { kname = $('#mkName', body).value.trim(); return !/^[A-Za-z0-9_-]{1,40}$/.test(kname) ? 'Nombre: solo letras, números, - y _.' : !dir ? 'Elige la carpeta.' : null; }
    });
    if (!ok) return;
    const r = await window.dzapi.mt('keys', { name: kname, dir });
    if (!r.ok) return info('No se pudo', `<p>${esc(r.error)}</p>`);
    setModKey(r.biprivatekey);
    await info('✔ Clave creada', `<p><code>${esc(baseName(r.bikey))}</code> y <code>${esc(baseName(r.biprivatekey))}</code> en <code>${esc(dir)}</code>.</p><p>La dejé elegida para firmar.</p>`);
  }

  // ---------- 2.7: 🔄 actualización automática ----------
  let UPD = null;
  async function checkUpdate(manual) {
    if (!window.dzapi || !window.dzapi.updCheck) return;
    const r = await (manual ? withBusy('Buscando actualización…', () => window.dzapi.updCheck()) : window.dzapi.updCheck());
    if (!r || !r.ok) { if (manual) info('No pude revisar', `<p>${esc((r && r.error) || 'Error')}</p>`); return; }
    UPD = r.newer && r.url ? r : null;
    const bar = $('#hUpd');
    if (bar) { bar.hidden = !UPD; if (UPD) bar.innerHTML = `🔄 <b>Hay versión nueva: ${esc(r.latest)}</b> (tienes ${esc(r.current)}). <button id="hUpdGo">Actualizar ahora</button>`; }
    if (manual && !UPD && r.newer) return info('Se está preparando', `<p>La versión <b>${esc(r.latest)}</b> ya está publicada, pero GitHub todavía está armando el instalador (tarda unos 10 minutos). Prueba otra vez en un rato.</p>`);
    if (manual && !UPD) info('Estás al día', `<p>Tienes la versión <b>${esc(r.current)}</b>, que es la más nueva publicada${r.latest ? ` (${esc(r.latest)})` : ''}.</p>`);
    if (manual && UPD) installUpdate();
  }
  async function installUpdate() {
    if (!UPD) return;
    const ok = await modal(`🔄 Actualizar a ${esc(UPD.latest)}`, `<p>Bajo el instalador (${nf(Math.round(UPD.size / 1048576))} MB), cierro la app, se instala solo y se vuelve a abrir. Windows te va a pedir permiso: dile que sí.</p>${UPD.notes ? `<details><summary class="small">Qué trae</summary><pre class="small" style="white-space:pre-wrap;max-height:240px;overflow:auto">${esc(UPD.notes)}</pre></details>` : ''}<p class="muted small">Tus datos (servidor, fotos, historial) no se tocan.</p><div id="updProg" class="small"></div>`, { okText: 'Actualizar' });
    if (!ok) return;
    window.dzapi.onUpdProgress(p => { const el = $('#busyP'); if (el) el.textContent = `${p.total ? Math.round(p.got / p.total * 100) + '%' : nf(Math.round(p.got / 1048576)) + ' MB'}`; });
    const r = await withBusy('Bajando la actualización…', () => window.dzapi.updInstall(UPD.url, UPD.name));
    if (!r || !r.ok) return info('No se pudo actualizar', `<p>${esc((r && r.error) || 'Error')}</p><p class="small">Puedes bajarla a mano: <code>${esc(UPD.page || '')}</code></p>`);
  }
  document.addEventListener('click', e => { if (e.target.id === 'hUpdGo') installUpdate(); });
  setTimeout(() => checkUpdate(false), 4000);


  // ---------- 2.7: 📢 anuncio para Discord (formato Latinos Z) ----------
  const annFromLabel = l => { const t = String(l || '').replace(/^[^\wÁÉÍÓÚÑáéíóúñ]+/, '').replace(/^Revisa:?\s*/i, '').trim(); return t && !/^(los arreglos|Exportar)/i.test(t) ? [{ t: 'cam', text: t[0].toUpperCase() + t.slice(1) + '.' }] : []; };
  const ANN_ICON = { nov: '🔵', cam: '🟡', cor: '🟢', avi: '🔴' };
  // ---------- 2.10: 📣 publicar en Discord ----------
  // Después de subir algo: "¿Quieres hacer tu anuncio?" → abre el publicador con lo que acabas de subir.
  const DC_ASK = 'dzts-ann-ask', DC_LAST = 'dzts-dc-last', DC_TPL = 'dzts-dc-tpl';
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { } };
  async function doneAndAnnounce(title, html) {
    const ask = lsGet(DC_ASK, true) !== false && !!(window.dzapi && window.dzapi.dcSend);
    if (!ask) return info(title, html);
    let noAsk = false;
    const go = await modal(title, html + `<div class="annask"><b>📣 ¿Quieres hacer tu anuncio para Discord?</b><span class="muted small">Lo armo con lo que acabas de subir y lo mandas desde aquí.</span><label class="mcheck small"><input type="checkbox" id="annNoAsk"> No me preguntes más (se puede volver a prender en el anuncio)</label></div>`,
      { okText: '📣 Hacer el anuncio', cancelText: 'Ahora no', onOpen: b => { $('#annNoAsk', b).onchange = e => { noAsk = e.target.checked; }; } });
    if (noAsk) lsSet(DC_ASK, false);
    if (go) await openAnnounce({ fresh: true });
  }
  const DC_COLORS = [['#3BA55D', 'Verde'], ['#5865F2', 'Azul'], ['#FEE75C', 'Amarillo'], ['#ED4245', 'Rojo'], ['#EB459E', 'Rosa'], ['#F0832A', 'Naranja'], ['#FFFFFF', 'Blanco'], ['#2B2D31', 'Negro']];
  // Discord markdown → HTML sencillo para la vista previa
  function dcMd(t) {
    let h = esc(t || '');
    h = h.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/__([^_\n]+)__/g, '<u>$1</u>').replace(/~~([^~\n]+)~~/g, '<s>$1</s>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>').replace(/(^|\W)_([^_\n]+)_(?=\W|$)/g, '$1<i>$2</i>')
      .replace(/@(everyone|here)/g, '<span class="dcment">@$1</span>');
    return h.split('\n').map(l => /^### /.test(l) ? `<div class="dch3">${l.slice(4)}</div>` : /^## /.test(l) ? `<div class="dch2">${l.slice(3)}</div>` : /^# /.test(l) ? `<div class="dch1">${l.slice(2)}</div>` : /^&gt; /.test(l) ? `<div class="dcq">${l.slice(5)}</div>` : l).join('<br>').replace(/(<\/div>)<br>/g, '$1');
  }
  async function openAnnounce(opt = {}) {
    if (!(window.dzapi && window.dzapi.dcSend)) return info('📣 Discord', '<p>Esto funciona en la app de escritorio.</p>');
    const st = getStatus(), since = st.lastAnn || 0;
    const L = [];
    for (const h of (st.history || []).filter(h => h.date > since).reverse()) for (const a of (h.ann || [])) L.push({ t: a.t, text: a.text, on: true });
    const d = new Date(), fecha = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    const SECS = [['nov', '🆕 NOVEDADES'], ['cam', '🔧 CAMBIOS'], ['cor', '🛠️ CORRECCIONES'], ['avi', '⚠️ AVISO IMPORTANTE']];
    const lines = t => L.filter(x => x.on && x.t === t && x.text.trim()).map(x => `${ANN_ICON[t]} ${x.text.trim()}`);
    const updText = () => SECS.map(([t, head]) => { const it = lines(t); return it.length ? `${tt(head)}\n\n${it.join('\n\n')}` : ''; }).filter(Boolean).join('\n\n');
    const updCard = () => SECS.map(([t, head]) => { const it = lines(t); return it.length ? `**${tt(head)}**\n${it.join('\n')}` : ''; }).filter(Boolean).join('\n\n');
    const TPL0 = [
      { id: 'upd', name: '🚀 Actualización (lo que cambiaste)', mode: 'text', mention: 'everyone' },
      { id: 'restart', name: '🔄 Reinicio', mode: 'card', mention: 'here', title: '🔄 Reinicio del servidor', desc: 'El servidor se reinicia en **10 minutos**.\nGuarden sus cosas y busquen un lugar seguro. 🙏', color: '#FEE75C' },
      { id: 'maint', name: '🛠️ Mantenimiento', mode: 'card', mention: 'everyone', title: '🛠️ Mantenimiento', desc: 'El servidor va a estar apagado un rato para hacer mejoras.\nLes avisamos cuando vuelva. ⏳', color: '#F0832A' },
      { id: 'event', name: '🎉 Evento', mode: 'card', mention: 'everyone', title: '🎉 EVENTO', desc: '**¿Dónde?** \n**¿Cuándo?** \n**Premio:** \n\n¡Los esperamos!', color: '#EB459E' },
      { id: 'wipe', name: '🧹 Wipe', mode: 'card', mention: 'everyone', title: '🧹 WIPE', desc: 'El **' + fecha + '** se hace wipe del servidor.\nSe borran bases, vehículos y personajes.', color: '#ED4245' },
      { id: 'free', name: '✏️ Mensaje libre', mode: 'text', mention: 'none' }
    ];
    const userTpl = () => lsGet(DC_TPL, []);
    const last = lsGet(DC_LAST, {});
    const A = Object.assign({ hook: '', mode: 'text', mention: 'everyone', text: '', above: '', title: '', url: '', color: '#3BA55D', fields: [], imgUrl: '', thumb: '', footer: 'LATAM LATINOS Z', ts: false, author: '', avatar: '', tpl: 'upd' }, last);
    A.img = null; // la imagen de la PC no se recuerda entre veces
    let hooks = [];
    const applyTpl = id => {
      const t = TPL0.concat(userTpl()).find(x => x.id === id); if (!t) return;
      A.tpl = id;
      if (id === 'upd') {
        A.mode = A.mode || 'text'; A.mention = 'everyone';
        A.title = `🚀 ${tt('ACTUALIZACIÓN')} — ${fecha}`; A.text = A.mode === 'card' ? updCard() : `🚀 ${tt('ACTUALIZACIÓN')} — ${fecha}\n\n${updText()}`;
        A.color = L.some(x => x.on && x.t === 'avi') ? '#ED4245' : '#3BA55D'; A.fields = [];
        return;
      }
      for (const k of ['mode', 'mention', 'title', 'url', 'color', 'thumb', 'footer', 'ts', 'above', 'author', 'avatar', 'imgUrl']) if (t[k] != null) A[k] = t[k];
      A.text = t.text != null ? t.text : (t.desc || ''); A.fields = JSON.parse(JSON.stringify(t.fields || []));
    };
    if (opt.fresh || !last.text) applyTpl(L.length ? 'upd' : (last.tpl && last.tpl !== 'upd' ? last.tpl : 'free'));
    const rowH = (x, i) => `<div class="annrow ${x.on ? '' : 'off'}"><input type="checkbox" data-aon="${i}" ${x.on ? 'checked' : ''} title="Incluir"><select data-at="${i}">${Object.entries({ nov: '🔵 Novedad', cam: '🟡 Cambio', cor: '🟢 Corrección', avi: '🔴 Aviso' }).map(([k, v]) => `<option value="${k}" ${x.t === k ? 'selected' : ''}>${v}</option>`).join('')}</select><input data-atx="${i}" value="${esc(x.text)}" placeholder="Nombre: qué cambió"><button data-adel="${i}" title="Quitar">×</button></div>`;
    const fieldH = (f, i) => `<div class="dcfield"><input data-fn="${i}" value="${esc(f.n)}" placeholder="Título del campo"><textarea data-fv="${i}" rows="2" placeholder="${esc(tt('Lo que dice'))}">${esc(f.v)}</textarea><label class="mcheck small"><input type="checkbox" data-fi="${i}" ${f.inline ? 'checked' : ''}> Al lado</label><button data-fdel="${i}" title="Quitar">×</button></div>`;
    const html = `
      <div class="dcgrid"><div class="dcform">
        <div class="dcsec"><label class="mlabel">📢 Canal de Discord</label>
          <div class="row" style="gap:6px"><select id="dcHook" style="flex:1"></select><button id="dcAddB" title="Agregar un canal nuevo">➕ Canal</button><button id="dcRenB" title="Cambiar el nombre">✏️</button><button id="dcDelB" title="Borrar este canal de la app">🗑️</button></div>
          <div id="dcAddBox" class="dcbox" hidden>
            <p class="small">En Discord: entra al canal → ⚙️ <b>Editar canal</b> → <b>Integraciones</b> → <b>Webhooks</b> → <b>Nuevo webhook</b> → <b>Copiar URL</b>. Pégalo aquí. Se guarda cifrado en esta PC.</p>
            <label class="mlabel">Nombre para reconocerlo<input id="dcAddName" placeholder="Ej: #anuncios"></label>
            <label class="mlabel">Link del webhook<input id="dcAddUrl" placeholder="https://discord.com/api/webhooks/…" spellcheck="false" data-noi18n></label>
            <div class="row" style="gap:6px"><button id="dcAddOk" class="primary">💾 Guardar canal</button><button id="dcAddNo">Cancelar</button></div>
          </div>
          <div id="dcRenBox" class="dcbox" hidden><label class="mlabel">Nuevo nombre<input id="dcRenName"></label><div class="row" style="gap:6px"><button id="dcRenOk" class="primary">Guardar</button><button id="dcRenNo">Cancelar</button></div></div>
        </div>
        <div class="dcsec"><label class="mlabel">🧩 Plantilla</label>
          <div class="row" style="gap:6px"><select id="dcTpl" style="flex:1"></select><button id="dcTplSave" title="Guardar lo que tienes como plantilla">💾</button><button id="dcTplDel" title="Borrar esta plantilla">🗑️</button></div>
          <div id="dcTplBox" class="dcbox" hidden><label class="mlabel">Nombre de la plantilla<input id="dcTplName" placeholder="Ej: Evento del castillo"></label><div class="row" style="gap:6px"><button id="dcTplOk" class="primary">Guardar</button><button id="dcTplNo">Cancelar</button></div></div>
        </div>
        <div class="dcsec row" style="gap:14px;flex-wrap:wrap">
          <div><label class="mlabel">Cómo sale</label><div class="seg"><button data-mode="text">💬 Texto normal</button><button data-mode="card">🃏 Tarjeta</button></div></div>
          <div><label class="mlabel">Avisar a</label><div class="seg"><button data-men="none">Nadie</button><button data-men="everyone">@everyone</button><button data-men="here">@here</button></div></div>
        </div>
        <details class="dcsec" id="dcChg" ${L.length ? 'open' : ''}><summary>📋 Lo que cambiaste <span class="muted small">(${L.length})</span></summary>
          <p class="muted small">Cada línea: el nombre, dos puntos y qué cambió. Agrega cómo se consigue (donación, evento) si aplica. El 🔴 aviso va al final.</p>
          <div id="annRows"></div><div class="row" style="gap:6px"><button id="annAdd">➕ Agregar línea</button><button id="annPut" class="primary">⬇️ Poner en el mensaje</button></div>
        </details>
        <div class="dcsec" data-card><label class="mlabel">Título<input id="dcTitle" maxlength="256"></label></div>
        <div class="dcsec"><label class="mlabel"><span id="dcTextLbl">Mensaje</span> <span id="dcCount" class="muted small"></span></label>
          <textarea id="dcText" rows="9" style="width:100%;font-family:inherit"></textarea>
          <div class="muted small">**negrita** · *cursiva* · __subrayado__ · ~~tachado~~ · # Título grande · &gt; cita</div></div>
        <div data-card>
          <div class="dcsec"><label class="mlabel">🎨 Color de la tarjeta</label><div class="row" style="gap:5px;flex-wrap:wrap;align-items:center">${DC_COLORS.map(([c, n]) => `<button class="dcsw" data-col="${c}" title="${n}" style="background:${c}"></button>`).join('')}<input type="color" id="dcColor"></div></div>
          <div class="dcsec"><label class="mlabel">📑 Campos <span class="muted small">(cuadritos dentro de la tarjeta, opcional)</span></label><div id="dcFields"></div><button id="dcFAdd">➕ Agregar campo</button></div>
        </div>
        <div class="dcsec"><label class="mlabel">🖼️ Imagen grande <span class="muted small">(opcional)</span></label>
          <div class="row" style="gap:6px"><input id="dcImgUrl" placeholder="Link de una imagen (https://…)" style="flex:1" spellcheck="false"><button id="dcImgPc">📁 De mi PC</button></div>
          <div id="dcImgFile" class="muted small"></div></div>
        <details class="dcsec"><summary>⚙️ Más opciones</summary>
          <div data-card>
            <label class="mlabel">🔗 Link al tocar el título<input id="dcUrl" placeholder="https://…" spellcheck="false"></label>
            <label class="mlabel">🖼️ Imagen pequeña a la derecha (link)<input id="dcThumb" placeholder="https://…" spellcheck="false"></label>
            <label class="mlabel">Texto de abajo<input id="dcFooter" maxlength="2048"></label>
            <label class="mcheck small"><input type="checkbox" id="dcTs"> Poner la fecha y hora abajo</label>
            <label class="mlabel">Texto arriba de la tarjeta (fuera de ella)<input id="dcAbove"></label>
          </div>
          <label class="mlabel">Nombre de quien publica <span class="muted small">(vacío = el del webhook)</span><input id="dcAuthor" maxlength="80" placeholder="Ej: Latinos Z"></label>
          <label class="mlabel">Foto de quien publica (link)<input id="dcAvatar" placeholder="https://…" spellcheck="false"></label>
          <label class="mcheck small"><input type="checkbox" id="dcAsk"> Preguntarme por el anuncio cada vez que suba algo</label>
        </details>
      </div>
      <div class="dcside"><div class="muted small" style="margin-bottom:4px">👀 Así se va a ver en Discord</div><div id="dcPrev" class="dcprev"></div></div></div>
      <div class="row dcact"><button id="dcSend" class="primary">🚀 Publicar en Discord</button><button id="dcCopy">📋 Copiar texto</button><button id="dcDone" title="Los próximos anuncios empiezan desde aquí">✔ Ya lo publiqué</button><span id="dcMsg" class="small"></span></div>`;
    await modal('📣 Publicar en Discord', html, {
      wide: true, okText: 'Cerrar', noCancel: true,
      onOpen: async body => {
        body.closest('.mbox').classList.add('dcwide');
        const q = s => $(s, body), msg = (t, bad) => { q('#dcMsg').textContent = t; q('#dcMsg').className = 'small ' + (bad ? 'bad' : 'ok'); };
        const mention = () => A.mention === 'everyone' ? '@everyone' : A.mention === 'here' ? '@here' : '';
        const payload = () => {
          const p = { allowed_mentions: { parse: A.mention === 'none' ? [] : ['everyone'] } };
          if (A.author.trim()) p.username = A.author.trim().slice(0, 80);
          if (/^https?:\/\//.test(A.avatar.trim())) p.avatar_url = A.avatar.trim();
          const imgUrl = A.img ? 'attachment://' + A.img.name.replace(/[^\w.-]/g, '_') : (/^https?:\/\//.test(A.imgUrl.trim()) ? A.imgUrl.trim() : '');
          if (A.mode === 'text') {
            p.content = [mention(), A.text.trim()].filter(Boolean).join('\n\n');
            if (imgUrl && !A.img) p.embeds = [{ image: { url: imgUrl } }];
          } else {
            const e = {};
            if (A.title.trim()) e.title = A.title.trim().slice(0, 256);
            if (/^https?:\/\//.test(A.url.trim()) && e.title) e.url = A.url.trim();
            if (A.text.trim()) e.description = A.text.trim();
            e.color = parseInt((A.color || '#3BA55D').slice(1), 16);
            const fs = A.fields.filter(f => f.n.trim() || f.v.trim()).slice(0, 25).map(f => ({ name: (f.n.trim() || '\u200b').slice(0, 256), value: (f.v.trim() || '\u200b').slice(0, 1024), inline: !!f.inline }));
            if (fs.length) e.fields = fs;
            if (imgUrl) e.image = { url: imgUrl };
            if (/^https?:\/\//.test(A.thumb.trim())) e.thumbnail = { url: A.thumb.trim() };
            if (A.footer.trim()) e.footer = { text: A.footer.trim().slice(0, 2048) };
            if (A.ts) e.timestamp = new Date().toISOString();
            p.embeds = [e];
            const top = [mention(), A.above.trim()].filter(Boolean).join(' ');
            if (top) p.content = top;
          }
          return p;
        };
        const problem = () => {
          const p = payload(), e = (p.embeds || [])[0];
          if (!A.hook) return hooks.length ? 'Elige a qué canal mandarlo.' : 'Primero agrega un canal con ➕ Canal.';
          if ((p.content || '').length > 2000) return `El mensaje tiene ${(p.content || '').length} letras y Discord deja máximo 2000. Usa 🃏 Tarjeta (deja 4096) o acórtalo.`;
          if (A.mode === 'card') {
            if (!e.title && !e.description && !e.fields && !e.image) return 'La tarjeta está vacía: ponle un título o un texto.';
            if ((e.description || '').length > 4096) return 'El texto de la tarjeta pasa de 4096 letras. Acórtalo.';
            const tot = (e.title || '').length + (e.description || '').length + (e.footer ? e.footer.text.length : 0) + (e.fields || []).reduce((s, f) => s + f.name.length + f.value.length, 0);
            if (tot > 6000) return 'La tarjeta pasa de 6000 letras en total. Acórtala.';
          } else if (!(p.content || '').trim() && !A.img && !p.embeds) return 'Escribe el mensaje.';
          return null;
        };
        const prev = () => {
          const p = payload(), e = (p.embeds || [])[0], hk = hooks.find(h => h.id === A.hook);
          const name = p.username || (hk && hk.hookName) || 'Webhook';
          const imgSrc = A.img ? A.img.preview : (e && e.image ? e.image.url : '');
          const img = imgSrc ? `<img class="dcimg" src="${esc(imgSrc)}" data-alt="🖼️ ${esc(A.img ? A.img.name : tt('No pude cargar esa imagen (revisa el link)'))}">` : '';
          let card = '';
          if (A.mode === 'card' && e) card = `<div class="dcemb" style="border-left-color:${esc(A.color || '#3BA55D')}">${e.thumbnail ? `<img class="dcth" src="${esc(e.thumbnail.url)}" data-alt="">` : ''}${e.title ? `<div class="dcet">${e.url ? `<a>${dcMd(e.title)}</a>` : dcMd(e.title)}</div>` : ''}${e.description ? `<div class="dced">${dcMd(e.description)}</div>` : ''}${e.fields ? `<div class="dcef">${e.fields.map(f => `<div class="${f.inline ? 'inl' : ''}"><b>${dcMd(f.name)}</b><div>${dcMd(f.value)}</div></div>`).join('')}</div>` : ''}${img}${e.footer || e.timestamp ? `<div class="dcfoot">${e.footer ? esc(e.footer.text) : ''}${e.footer && e.timestamp ? ' • ' : ''}${e.timestamp ? 'Hoy a las ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</div>` : ''}</div>`;
          q('#dcPrev').innerHTML = `<div class="dchd">${/^https?:/.test(p.avatar_url || '') ? `<img class="dcav" src="${esc(p.avatar_url)}" data-alt="🧟">` : '<span class="dcav">🧟</span>'}<b>${esc(name)}</b><span class="dcbot">BOT</span><span class="muted small">hoy</span></div>${p.content ? `<div class="dcct">${dcMd(p.content)}</div>` : ''}${card}${A.mode === 'text' ? img : ''}`;
          $$('img[data-alt]', q('#dcPrev')).forEach(im => { im.onerror = () => { if (!im.dataset.alt) return im.remove(); im.replaceWith(Object.assign(document.createElement(im.classList.contains('dcav') ? 'span' : 'div'), { className: im.classList.contains('dcav') ? 'dcav' : 'muted small', textContent: im.dataset.alt })); }; });
          const cs = $('#dcChg .muted', body); if (cs) cs.textContent = `(${L.length})`;
          const n = A.mode === 'text' ? (p.content || '').length : (e && e.description ? e.description.length : 0), max = A.mode === 'text' ? 2000 : 4096;
          q('#dcCount').textContent = `${n}/${max}`; q('#dcCount').className = 'small ' + (n > max ? 'bad' : 'muted');
          lsSet(DC_LAST, Object.assign({}, A, { img: null }));
        };
        const sync = () => {
          $$('[data-mode]', body).forEach(b => b.classList.toggle('on', b.dataset.mode === A.mode));
          $$('[data-men]', body).forEach(b => b.classList.toggle('on', b.dataset.men === A.mention));
          $$('[data-card]', body).forEach(x => { x.hidden = A.mode !== 'card'; });
          q('#dcTextLbl').textContent = tt(A.mode === 'card' ? 'Texto de la tarjeta' : 'Mensaje');
          q('#dcTitle').value = A.title; q('#dcText').value = A.text; q('#dcUrl').value = A.url; q('#dcThumb').value = A.thumb; q('#dcFooter').value = A.footer; q('#dcTs').checked = !!A.ts;
          q('#dcAbove').value = A.above; q('#dcAuthor').value = A.author; q('#dcAvatar').value = A.avatar; q('#dcImgUrl').value = A.imgUrl; q('#dcColor').value = /^#[0-9a-f]{6}$/i.test(A.color) ? A.color : '#3ba55d';
          $$('.dcsw', body).forEach(b => b.classList.toggle('on', b.dataset.col.toLowerCase() === String(A.color).toLowerCase()));
          q('#dcImgFile').innerHTML = A.img ? `📎 ${esc(A.img.name)} (${(A.img.size / 1048576).toFixed(1)} MB) <button class="linkbtn" id="dcImgX">quitar</button>` : '';
          q('#dcImgUrl').disabled = !!A.img;
          q('#dcFields').innerHTML = A.fields.map(fieldH).join('');
          q('#annRows').innerHTML = L.map(rowH).join('');
          q('#dcAsk').checked = lsGet(DC_ASK, true) !== false;
          prev();
        };
        const fillHooks = () => {
          if (!hooks.find(h => h.id === A.hook)) A.hook = hooks.length ? hooks[0].id : '';
          q('#dcHook').innerHTML = hooks.length ? hooks.map(h => `<option value="${h.id}" ${h.id === A.hook ? 'selected' : ''}>${esc(h.name)}${h.hookName && h.hookName !== h.name ? ` (${esc(h.hookName)})` : ''}</option>`).join('') : `<option value="">${esc(tt('— Agrega un canal con ➕ Canal —'))}</option>`;
          q('#dcRenB').disabled = q('#dcDelB').disabled = !hooks.length;
          if (!hooks.length) q('#dcAddBox').hidden = false;
        };
        const fillTpl = () => {
          const u = userTpl();
          q('#dcTpl').innerHTML = `<option value="">${esc(tt('— Elige una para empezar —'))}</option>` + TPL0.map(t => `<option value="${t.id}" ${A.tpl === t.id ? 'selected' : ''}>${esc(tt(t.name))}</option>`).join('') + (u.length ? `<optgroup label="${esc(tt('Mis plantillas'))}">${u.map(t => `<option value="${t.id}" ${A.tpl === t.id ? 'selected' : ''}>⭐ ${esc(t.name)}</option>`).join('')}</optgroup>` : '');
          q('#dcTplDel').disabled = !u.find(t => t.id === A.tpl);
        };
        const TXT = { dcTitle: 'title', dcText: 'text', dcUrl: 'url', dcThumb: 'thumb', dcFooter: 'footer', dcAbove: 'above', dcAuthor: 'author', dcAvatar: 'avatar', dcImgUrl: 'imgUrl' };
        body.oninput = e => {
          const t = e.target;
          if (TXT[t.id]) { A[TXT[t.id]] = t.value; prev(); }
          else if (t.id === 'dcColor') { A.color = t.value; $$('.dcsw', body).forEach(b => b.classList.toggle('on', b.dataset.col.toLowerCase() === t.value.toLowerCase())); prev(); }
          else if (t.dataset.atx != null) L[+t.dataset.atx].text = t.value;
          else if (t.dataset.fn != null) { A.fields[+t.dataset.fn].n = t.value; prev(); }
          else if (t.dataset.fv != null) { A.fields[+t.dataset.fv].v = t.value; prev(); }
        };
        body.onchange = e => {
          const t = e.target;
          if (t.id === 'dcHook') { A.hook = t.value; prev(); }
          else if (t.id === 'dcTpl') { if (t.value) { applyTpl(t.value); sync(); fillTpl(); } }
          else if (t.id === 'dcTs') { A.ts = t.checked; prev(); }
          else if (t.id === 'dcAsk') lsSet(DC_ASK, t.checked);
          else if (t.dataset.aon != null) { L[+t.dataset.aon].on = t.checked; t.closest('.annrow').classList.toggle('off', !t.checked); }
          else if (t.dataset.at != null) L[+t.dataset.at].t = t.value;
          else if (t.dataset.fi != null) { A.fields[+t.dataset.fi].inline = t.checked; prev(); }
        };
        body.onclick = async e => {
          const t = e.target.closest('button'); if (!t) return;
          const id = t.id;
          if (t.dataset.mode) { const was = A.mode; A.mode = t.dataset.mode; if (A.tpl === 'upd' && was !== A.mode) applyTpl('upd'); sync(); }
          else if (t.dataset.men) { A.mention = t.dataset.men; sync(); }
          else if (t.dataset.col) { A.color = t.dataset.col; sync(); }
          else if (t.dataset.adel != null) { L.splice(+t.dataset.adel, 1); sync(); }
          else if (t.dataset.fdel != null) { A.fields.splice(+t.dataset.fdel, 1); sync(); }
          else if (id === 'dcFAdd') { A.fields.push({ n: '', v: '', inline: true }); sync(); const f = $$('[data-fn]', body); f[f.length - 1].focus(); }
          else if (id === 'annAdd') { L.push({ t: 'nov', text: '', on: true }); sync(); const ins = $$('[data-atx]', body); ins[ins.length - 1].focus(); }
          else if (id === 'annPut') { applyTpl('upd'); sync(); fillTpl(); msg('✔ Listo, ya está en el mensaje.'); }
          else if (id === 'dcAddB') { q('#dcAddBox').hidden = !q('#dcAddBox').hidden; if (!q('#dcAddBox').hidden) q('#dcAddName').focus(); }
          else if (id === 'dcAddNo') q('#dcAddBox').hidden = true;
          else if (id === 'dcAddOk') {
            t.disabled = true; msg('Probando el webhook con Discord…');
            const r = await window.dzapi.dcHookAdd(q('#dcAddName').value, q('#dcAddUrl').value);
            t.disabled = false;
            if (!r.ok) return msg('⛔ ' + r.error, true);
            hooks = r.hooks; A.hook = r.id; q('#dcAddUrl').value = ''; q('#dcAddName').value = ''; q('#dcAddBox').hidden = true; fillHooks(); prev(); msg('✔ Canal guardado.');
          }
          else if (id === 'dcRenB') { const h = hooks.find(x => x.id === A.hook); q('#dcRenName').value = h ? h.name : ''; q('#dcRenBox').hidden = false; q('#dcRenName').focus(); }
          else if (id === 'dcRenNo') q('#dcRenBox').hidden = true;
          else if (id === 'dcRenOk') { const r = await window.dzapi.dcHookRename(A.hook, q('#dcRenName').value); hooks = r.hooks; q('#dcRenBox').hidden = true; fillHooks(); }
          else if (id === 'dcDelB') {
            if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = tt('¿Borrar? Toca otra vez'); setTimeout(() => { t.dataset.sure = ''; t.textContent = '🗑️'; }, 4000); return; }
            const r = await window.dzapi.dcHookDel(A.hook); hooks = r.hooks; t.dataset.sure = ''; t.textContent = '🗑️'; fillHooks(); prev(); msg('Canal borrado de la app (el webhook sigue en Discord hasta que lo borres allá).');
          }
          else if (id === 'dcTplSave') { q('#dcTplBox').hidden = !q('#dcTplBox').hidden; if (!q('#dcTplBox').hidden) q('#dcTplName').focus(); }
          else if (id === 'dcTplNo') q('#dcTplBox').hidden = true;
          else if (id === 'dcTplOk') {
            const n = q('#dcTplName').value.trim(); if (!n) return q('#dcTplName').focus();
            const u = userTpl().filter(x => x.name !== n), tid = 'u' + Date.now().toString(36);
            u.push({ id: tid, name: n, mode: A.mode, mention: A.mention, title: A.title, text: A.text, url: A.url, color: A.color, fields: A.fields, thumb: A.thumb, footer: A.footer, ts: A.ts, above: A.above, author: A.author, avatar: A.avatar, imgUrl: A.imgUrl });
            lsSet(DC_TPL, u); A.tpl = tid; q('#dcTplBox').hidden = true; q('#dcTplName').value = ''; fillTpl(); msg('✔ Plantilla guardada.');
          }
          else if (id === 'dcTplDel') {
            if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = tt('¿Borrar? Toca otra vez'); setTimeout(() => { t.dataset.sure = ''; t.textContent = '🗑️'; }, 4000); return; }
            lsSet(DC_TPL, userTpl().filter(x => x.id !== A.tpl)); A.tpl = ''; t.dataset.sure = ''; t.textContent = '🗑️'; fillTpl();
          }
          else if (id === 'dcImgPc') { const r = await window.dzapi.dcPickImage(); if (r && r.ok) { A.img = r; sync(); } else if (r && r.error) msg('⛔ ' + r.error, true); }
          else if (id === 'dcImgX') { A.img = null; sync(); }
          else if (id === 'dcCopy') {
            const p = payload(), e = (p.embeds || [])[0];
            const txt = A.mode === 'text' ? p.content || '' : [p.content, e && e.title ? `**${e.title}**` : '', e && e.description, ...((e && e.fields) || []).map(f => `**${f.name}**\n${f.value}`)].filter(Boolean).join('\n\n');
            try { await navigator.clipboard.writeText(txt); } catch (_) { const ta = Object.assign(document.createElement('textarea'), { value: txt }); body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
            msg('✔ Copiado. Pégalo en Discord.');
          }
          else if (id === 'dcDone') { const s2 = getStatus(); s2.lastAnn = Date.now(); try { localStorage.setItem(STATUS_KEY, JSON.stringify(s2)); } catch (_) { } msg('✔ Listo: el próximo anuncio empieza desde aquí.'); }
          else if (id === 'dcSend') {
            const err = problem(); if (err) return msg('⛔ ' + err, true);
            const hk = hooks.find(h => h.id === A.hook);
            if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = tt('¿Mandar a {}? Toca otra vez').replace('{}', hk ? hk.name : ''); setTimeout(() => { t.dataset.sure = ''; t.textContent = tt('🚀 Publicar en Discord'); }, 5000); return; }
            t.dataset.sure = ''; t.disabled = true; t.textContent = tt('Mandando…');
            const r = await window.dzapi.dcSend(A.hook, payload(), A.img ? A.img.path : null);
            t.disabled = false; t.textContent = tt('🚀 Publicar en Discord');
            if (!r.ok) return msg('⛔ ' + r.error, true);
            if (A.tpl === 'upd') { const s2 = getStatus(); s2.lastAnn = Date.now(); try { localStorage.setItem(STATUS_KEY, JSON.stringify(s2)); } catch (_) { } }
            addHistory({ title: `Anuncio en Discord (${hk ? hk.name : ''})`, files: [] });
            msg(`✔ Publicado en ${hk ? hk.name : 'Discord'}.`);
          }
        };
        try { const r = await window.dzapi.dcHooks(); hooks = (r && r.hooks) || []; } catch (_) { }
        fillHooks(); fillTpl(); sync();
      }
    });
  }
  // ---------- 2.7: 🗺️ ¿dónde sale este item? ----------
  async function openWhere(q0) {
    if (!hasSrvApi()) return info('Dónde sale', '<p>Esto funciona en la app de escritorio.</p>');
    const M = await toolMission('🗺️ Dónde sale un item');
    if (!M) return;
    if (!M.mis.proto) return info('Falta mapgroupproto.xml', '<p>Tu misión no tiene <code>mapgroupproto.xml</code>, así que no sé qué edificios dan loot.</p>');
    if (!M.mis.fromServer) return info('Dónde sale', '<p>Para esto necesito leer <code>mapgrouppos.xml</code> del servidor: elige la misión del servidor.</p>');
    const P = await withBusy('Bajando la lista de edificios del mapa (mapgrouppos.xml, la primera vez tarda un poco)…', () => window.dzapi.srvMapGroupPos());
    if (!P || !P.ok || !P.found) return info('Falta mapgrouppos.xml', `<p>No encontré <code>mapgrouppos.xml</code> en la misión del servidor${P && P.error ? `: ${esc(P.error)}` : ''}.</p>`);
    const TY = lastTypes(M.files, M.order), names = Object.values(TY).map(t => t.name).sort();
    const isCh = /chern/i.test(S.map || 'chernarus');
    const render = q => {
      const t = TY[key(q.trim())];
      if (!q.trim()) return '<p class="muted small">Escribe el nombre exacto del item, ej. <code>LZ_G36</code>.</p>';
      if (!t) return `<p>No encontré <b>${esc(q)}</b> en tus types.</p>`;
      if (!t.nominal) return `<p>⛔ <b>${esc(t.name)}</b> tiene nominal 0: no sale como loot.</p>`;
      const r = DIAG.whereSpawns(t, M.mis.proto, P.text, D.tierAt);
      const near = {}; for (const p of r.points) { let best = null, bd = 1e9; for (const [n, x, z] of D.CHERNARUS_TOWNS) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = n; } } if (best && bd < 1500) near[best] = (near[best] || 0) + 1; }
      const top = Object.entries(near).sort((a, b) => b[1] - a[1]).slice(0, 10);
      return `<p><b>${esc(t.name)}</b> · zonas: ${t.usage.map(u => `<code>${esc(D.USAGE_ES[u] || u)}</code>`).join(' ') || '—'} · tiers: ${t.value.map(esc).join(', ') || 'todos'} · categoría: <code>${esc(t.category || '—')}</code>${t.tag.length ? ` · tag: ${t.tag.map(esc).join(', ')}` : ''}</p>
        ${r.points.length ? `<p>✔ Puede salir en <b>${nf(r.points.length)}</b> edificio(s) de ${r.groups} tipo(s). Nominal ${t.nominal}.</p>` : `<p class="bad">⛔ No tiene dónde salir: ${esc(r.why)}.</p>`}
        <div class="row" style="gap:14px;align-items:flex-start;flex-wrap:wrap">${isCh ? `<div class="evmap" style="width:380px">${mapSvg({ points: r.points.slice(0, 3000).map(p => ({ x: p.x, z: p.z })), small: true })}</div>` : ''}
        <div style="flex:1;min-width:220px">${top.length ? `<b class="small">Cerca de:</b><table class="ctab">${top.map(([n, c]) => `<tr><td>${esc(n)}</td><td>${c}</td></tr>`).join('')}</table>` : ''}
        ${Object.keys(r.perGroup).length ? `<details class="small" style="margin-top:6px"><summary>Edificios</summary>${Object.entries(r.perGroup).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([g, c]) => `<div><code>${esc(g)}</code> ${c}</div>`).join('')}</details>` : ''}</div></div>
        <p class="muted small">Los tiers del mapa son aproximados. Eventos (helicrash, avionetas, cajas) no salen aquí: esos los manda el evento.</p>`;
    };
    await modal('🗺️ ¿Dónde sale este item?', `<div class="row" style="gap:8px"><input id="whQ" list="whList" placeholder="Escribe el item, ej. LZ_G36" style="flex:1" value="${esc(q0 || '')}"><datalist id="whList">${names.slice(0, 9000).map(n => `<option value="${esc(n)}">`).join('')}</datalist></div><div id="whOut" style="margin-top:8px"></div>`, {
      wide: true, okText: 'Cerrar', noCancel: true,
      onOpen: body => { const q = $('#whQ', body), out = $('#whOut', body); let t; const go = () => { out.innerHTML = render(q.value); }; q.oninput = () => { clearTimeout(t); t = setTimeout(go, 250); }; q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(); } }; go(); setTimeout(() => q.focus(), 30); }
    });
  }

  // ---------- 2.7: 📈 historial del conteo (se guarda solo cuando la app lo lee, y cada hora con la app abierta) ----------
  const CH_KEY = 'dzts-conteo-hist';
  const dayKey = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  function saveConteoHist(C, date) {
    try {
      const H = JSON.parse(localStorage.getItem(CH_KEY) || '{}'), day = dayKey(date || Date.now()), row = {};
      for (const [n, v] of Object.entries(C)) { const m = v.suelo != null ? v.suelo : v.total; if (m) row[n] = m; }
      H[day] = row;
      const days = Object.keys(H).sort(); for (const d of days.slice(0, Math.max(0, days.length - 45))) delete H[d];
      localStorage.setItem(CH_KEY, JSON.stringify(H));
    } catch (_) { }
  }
  function conteoChart(name) {
    let H = {}; try { H = JSON.parse(localStorage.getItem(CH_KEY) || '{}'); } catch (_) { }
    const days = Object.keys(H).sort().slice(-30); if (days.length < 2) return '<p class="muted small">📈 La gráfica sale cuando haya conteos de 2 días o más (se guarda uno por día cuando abres esto, o cada hora con la app abierta).</p>';
    const vals = days.map(d => H[d][name] || 0), mx = Math.max(1, ...vals), W = 420, Hh = 90, step = W / (days.length - 1);
    const pts = vals.map((v, i) => `${(i * step).toFixed(1)},${(Hh - v / mx * (Hh - 10) - 4).toFixed(1)}`).join(' ');
    return `<div class="small" style="margin-top:8px"><b>📈 ${esc(name)} en el mundo, últimos ${days.length} días</b> (máx. ${nf(mx)}, hoy ${nf(vals[vals.length - 1])})
      <svg viewBox="0 0 ${W} ${Hh}" style="width:100%;max-width:${W}px;height:${Hh}px;background:var(--panel2);border-radius:6px;display:block;margin-top:4px"><polyline points="${pts}" fill="none" stroke="#5aa9e6" stroke-width="2"/>${vals.map((v, i) => `<circle cx="${(i * step).toFixed(1)}" cy="${(Hh - v / mx * (Hh - 10) - 4).toFixed(1)}" r="2.5" fill="#5aa9e6"><title>${days[i]}: ${v}</title></circle>`).join('')}</svg>
      <div class="muted" style="display:flex;justify-content:space-between;max-width:${W}px"><span>${days[0]}</span><span>${days[days.length - 1]}</span></div></div>`;
  }
  async function conteoTick() {
    try {
      if (!window.dzapi || !window.dzapi.srvConteo) return;
      await loadSrv(); if (!srvReady() || !srv.logsPath) return;
      const r = await window.dzapi.srvConteo(); if (!r || !r.ok || !r.found) return;
      const C = parseConteo(r.text); if (!C) return; delete C.__v2; saveConteoHist(C, r.date);
    } catch (_) { }
  }
  // ---------- 2.7: 💾 respaldo diario automático (una foto de la misión al día, con la app abierta) ----------
  async function dailyTick() {
    try {
      if (!window.dzapi || !window.dzapi.snapDaily) return;
      await loadSrv(); if (!srvReady()) return;
      const r = await window.dzapi.snapDaily();
      if (r && r.ok && r.id) { setStatus('snap', { date: Date.now() }); addHistory({ title: 'Respaldo diario de la misión', files: [] }); renderPanel(); }
    } catch (_) { }
  }
  setTimeout(conteoTick, 25000); setInterval(conteoTick, 60 * 60e3);
  setTimeout(dailyTick, 90000); setInterval(dailyTick, 3 * 60 * 60e3);

  // ---------- 2.9: 🔧 con qué piezas sale cada vehículo ----------
  const PART_ES = { wheel: '🛞 Llantas', battery: '🔋 Batería', plug: '⚡ Bujía', radiator: '💧 Radiador', light: '💡 Focos', door: '🚪 Puertas', hood: '🔧 Capó', trunk: '🧳 Maletero', other: '🔩 Otras piezas' };
  const PART_ORDER = ['battery', 'plug', 'radiator', 'wheel', 'light', 'door', 'hood', 'trunk', 'other'];
  async function openVehicleParts() {
    if (!hasSrvApi()) return info('Piezas', '<p>Esto funciona en la app de escritorio.</p>');
    const M = await toolMission('🔧 Con qué sale cada vehículo');
    if (!M) return;
    if (!(M.order.spawnabletypes || []).some(r => M.files[r] != null)) return info('Falta cfgspawnabletypes.xml', '<p>Tu misión no tiene <code>cfgspawnabletypes.xml</code>, que es donde se dice con qué piezas sale cada vehículo.</p>');
    const vnames = new Set();
    for (const rel of M.order.events) for (const m of String(M.files[rel] || '').matchAll(/<event\s+name\s*=\s*"Vehicle[^"]*"\s*>([\s\S]*?)<\/event>/gi)) for (const c of m[1].matchAll(/type\s*=\s*"([^"]+)"/gi)) vnames.add(c[1]);
    const V = DIAG.vehicleSpawnables(M.files, M.order, vnames);
    if (!V.length) return info('Sin vehículos', '<p>No encontré vehículos en tu <code>cfgspawnabletypes.xml</code>.</p>');
    let target = 'ALL';
    const touched = {}, val = {}; let dmgTouched = false, dmg = { min: 0, max: 0 };
    const list = () => target === 'ALL' ? V : V.filter(v => v.name === target);
    const stats = () => { const S2 = {}; for (const v of list()) for (const g of v.groups) (S2[g.kind] = S2[g.kind] || []).push(DIAG.groupPct(g)); return S2; };
    const draw = () => {
      const S2 = stats(), kinds = PART_ORDER.filter(k => S2[k]);
      const ds = list().map(v => v.damage).filter(Boolean);
      if (!dmgTouched) dmg = ds.length ? { min: Math.round(Math.min(...ds.map(d => d.min)) * 100), max: Math.round(Math.max(...ds.map(d => d.max)) * 100) } : { min: 0, max: 0 };
      return kinds.map(k => { const arr = S2[k], lo = Math.min(...arr), hi = Math.max(...arr), cur = touched[k] ? val[k] : Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
        return `<div class="prow"><b>${esc(PART_ES[k])}</b><input type="range" min="0" max="100" step="5" value="${cur}" data-pk="${k}"><span class="pval ${touched[k] ? 'okc' : ''}">${cur}%</span><span class="muted small">${touched[k] ? `antes: ${lo === hi ? lo + '%' : lo + '–' + hi + '%'}` : lo === hi ? '' : `ahora varía: ${lo}–${hi}%`}</span></div>`; }).join('')
        + `<div class="prow"><b>🩹 Daño al salir</b><span class="small">entre <input type="number" min="0" max="100" step="5" value="${dmg.min}" data-dm="min" style="width:58px">% y <input type="number" min="0" max="100" step="5" value="${dmg.max}" data-dm="max" style="width:58px">%</span><span class="muted small">${ds.length ? '' : 'ahora: sin daño fijo'}</span></div>`;
    };
    const b = await modal('🔧 Con qué sale cada vehículo', `
      <p class="small">Mueve cada barra para decir <b>qué tan seguido</b> sale el vehículo con esa pieza puesta. 100% = siempre, 0% = nunca (hay que encontrarla). Solo se cambia lo que toques.</p>
      <label class="small">Vehículo <select id="vpSel"><option value="ALL">🚗 Todos los vehículos (${V.length})</option>${V.map(v => `<option value="${esc(v.name)}">${esc(v.name)}</option>`).join('')}</select></label>
      <div id="vpRows" style="margin-top:10px"></div>
      <p class="muted small">Ejemplo: Batería 30% → de cada 10 carros que salen, unos 3 traen batería. Daño 0% = como nuevo, 100% = arruinado (no pases de 70% o salen arruinados). Se ve en los vehículos que salgan después de reiniciar.</p><div id="mErr" class="merr"></div>`, {
      wide: true, okText: 'Revisar cambios',
      onOpen: body => {
        const re = () => { $('#vpRows', body).innerHTML = draw(); };
        body.oninput = e => { const k = e.target.dataset.pk; if (k) { touched[k] = true; val[k] = +e.target.value; const r = e.target.closest('.prow'); r.querySelector('.pval').textContent = val[k] + '%'; r.querySelector('.pval').classList.add('okc'); } };
        body.onchange = e => { if (e.target.id === 'vpSel') { target = e.target.value; re(); } else if (e.target.dataset.dm) { dmgTouched = true; dmg[e.target.dataset.dm] = Math.max(0, Math.min(100, +e.target.value || 0)); } else if (e.target.dataset.pk) re(); };
        re();
      },
      validate: () => !Object.keys(touched).length && !dmgTouched ? 'Mueve al menos una barra o cambia el daño.' : dmgTouched && dmg.min > dmg.max ? 'El daño mínimo no puede ser más que el máximo.' : null
    });
    if (!b) return;
    const pct = {}; for (const k of Object.keys(touched)) pct[k] = val[k];
    const T = Object.assign({}, M.files), byRel = {};
    for (const v of list()) {
      const nb = DIAG.setVehicleParts(v.block, pct, dmgTouched ? { min: dmg.min / 100, max: dmg.max / 100 } : null);
      if (nb === v.block) continue;
      T[v.rel] = T[v.rel].replace(v.block, nb);
      const what = Object.keys(pct).filter(k => v.groups.some(g => g.kind === k)).map(k => { const old = [...new Set(v.groups.filter(g => g.kind === k).map(DIAG.groupPct))].join('/'); return `${PART_ES[k].replace(/^\S+\s/, '')} ${old}% → ${pct[k]}%`; });
      if (dmgTouched) what.push(`daño ${v.damage ? Math.round(v.damage.min * 100) + '–' + Math.round(v.damage.max * 100) : '—'}% → ${dmg.min}–${dmg.max}%`);
      (byRel[v.rel] = byRel[v.rel] || []).push(`${v.name}: ${what.join(', ')}`);
    }
    const changes = Object.entries(byRel).map(([rel, l]) => ({ rel, head: `── ${l.length} vehículo(s)`, add: l.join('\n') + '\n' }));
    if (!changes.length) return info('Sin cambios', '<p>Ya estaba así: no hay nada que cambiar.</p>');
    ANN = [{ t: 'cam', text: `${target === 'ALL' ? 'Vehículos' : target}: ahora salen con ${Object.keys(pct).map(k => `${PART_ES[k].replace(/^\S+\s/, '').toLowerCase()} ${pct[k]}%`).join(', ')}${dmgTouched ? `${Object.keys(pct).length ? ' y ' : ''}daño entre ${dmg.min}% y ${dmg.max}%` : ''}.` }];
    await reviewAndSave(M.mis, M.files, T, changes, '🔧 Revisa: piezas de los vehículos');
  }

  // ---------- 2.6: panel de inicio, buscador e historial ----------
  const STATUS_KEY = 'dzts-status';
  const getStatus = () => { try { return JSON.parse(localStorage.getItem(STATUS_KEY)) || {}; } catch (_) { return {}; } };
  function setStatus(k, v) { const s = getStatus(); s[k] = Object.assign({ date: Date.now() }, v); try { localStorage.setItem(STATUS_KEY, JSON.stringify(s)); } catch (_) { } if ($('#tab-home').classList.contains('active')) renderPanel(); }
  function addHistory(entry) { const s = getStatus(); if (entry.title) entry.title = entry.title[0].toUpperCase() + entry.title.slice(1); s.history = [Object.assign({ date: Date.now() }, entry)].concat(s.history || []).slice(0, 25); try { localStorage.setItem(STATUS_KEY, JSON.stringify(s)); } catch (_) { } }
  function ago(t) {
    if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'ahora'; if (m < 60) return `hace ${m} min`;
    const h = Math.round(m / 60); if (h < 24) return `hace ${h} h`;
    const d = Math.round(h / 24); return `hace ${d} día${d > 1 ? 's' : ''}`;
  }
  async function renderPanel() {
    const P0 = $('#hPanel'); if (!P0) return;
    const st = getStatus();
    let snap = null;
    try { if (window.dzapi && window.dzapi.snapList) { const L = await window.dzapi.snapList(); if (L.ok) snap = L.list[0] || null; } } catch (_) { }
    const chip = (cls, label, tip, id) => `<button class="hchip ${cls}" data-hp="${id}" title="${esc(tip)}">${label}</button>`;
    const m = st.mission, l = st.log, mt = st.missing;
    const mark = x => x.err ? '⛔' : x.warn ? '⚠️' : '✔';
    P0.innerHTML = [
      m ? chip(m.err ? 'bad' : m.warn ? 'warn' : 'ok', `🩺 Misión ${mark(m)}`, `${m.err ? m.err + ' error(es)' : m.warn ? m.warn + ' aviso(s)' : 'Sin errores'} · ${ago(m.date)}. Toca para revisar otra vez.`, 'mis') : chip('none', '🩺 Misión', 'Sin revisar todavía. Toca para revisar.', 'mis'),
      l ? chip(l.err ? 'bad' : l.warn ? 'warn' : 'ok', `📜 Log ${mark(l)}`, `${l.err ? l.err + ' error(es)' : l.warn ? l.warn + ' aviso(s)' : 'Sin errores'} · ${ago(l.date)}. Toca para leer otra vez.`, 'log') : chip('none', '📜 Log', 'Sin leer todavía. Toca para leer el log del servidor.', 'log'),
      snap ? chip(Date.now() - snap.date > 7 * 864e5 ? 'warn' : 'ok', `🕰️ Foto ${ago(snap.date)}`, snap.name, 'snap') : chip('warn', '🕰️ Sin fotos', 'No tienes ninguna foto de la misión. Toca para sacar una.', 'snap'),
      mt ? chip(mt.count ? 'warn' : 'ok', `🧩 ${mt.count ? mt.count + ' sin type' : 'Types ✔'}`, `Items de tus mods sin type · ${ago(mt.date)}`, 'miss') : '',
      WATCH.on ? chip('ok', '⏱️ Vigilando', 'La vigilancia está prendida.', 'watch') : '',
    ].join('');
    const H = st.history || [];
    $('#hHistBox').hidden = !H.length; $('#hHist').innerHTML = H.length ? `<div class="hhist">${H.slice(0, 6).map((h, i) => `<div class="hrow"><div class="hw">${esc(h.title)}<span>${esc(new Date(h.date).toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))} · ${esc((h.files || []).join(', '))}</span></div>${h.undo || h.undoProfile ? `<button data-undo="${i}" title="Vuelve esos archivos a como estaban antes de esta subida">↩️ Deshacer</button>` : ''}</div>`).join('')}</div>` : '';
  }
  // idioma
  { const ls = $('#langSel'); if (ls) { ls.value = window.I18N ? I18N.lang : 'es'; ls.onchange = () => window.I18N && I18N.set(ls.value); } if (window.dzapi && window.dzapi.setLang) window.dzapi.setLang(window.I18N ? I18N.lang : 'es'); }
  const HG_KEY = 'dzts-homegroup';
  function setHomeGroup(g) { $$('.htabs [data-hg]').forEach(b => b.classList.toggle('on', b.dataset.hg === g)); $$('.hgroup').forEach(d => d.hidden = d.dataset.g !== g); try { localStorage.setItem(HG_KEY, g); } catch (_) { } }
  $('.htabs').onclick = e => { const b = e.target.closest('[data-hg]'); if (b) setHomeGroup(b.dataset.hg); };
  try { const g = localStorage.getItem(HG_KEY); if (g && $(`.hgroup[data-g="${g}"]`)) setHomeGroup(g); } catch (_) { }
  $('#hPanel').onclick = e => {
    const b = e.target.closest('[data-hp]'); if (!b) return;
    const k = b.dataset.hp;
    if (k === 'mis') { showTab('server'); runMissionDiag(true); }
    else if (k === 'log') { showTab('server'); runLogDiag(true); }
    else if (k === 'snap') openSnapshots();
    else if (k === 'watch') { showTab('server'); $('#tWatch').checked = true; setWatch(true); }
    else if (k === 'miss') toolMissingTypes();
  };
  $('#hHist').onclick = async e => {
    const b = e.target.closest('[data-undo]'); if (!b) return;
    const h = (getStatus().history || [])[+b.dataset.undo]; if (!h) return;
    if (h.undoProfile) {
      const ok = await modal('↩️ Deshacer', `<p>Vuelvo a subir <code>${esc(h.undoProfile.rel)}</code> como estaba antes de ese cambio (dejo copia .bak de cómo está ahora).</p>`, { okText: 'Deshacer' });
      if (!ok) return;
      const r = await withBusy('Subiendo…', () => window.dzapi.srvPutProfile(h.undoProfile.rel, h.undoProfile.content));
      if (!r || !r.ok) return info('No se pudo', `<p>${esc((r && r.error) || 'Error')}</p>`);
      addHistory({ title: 'Deshacer: ' + h.title, files: h.files });
      renderPanel(); return info('✔ Listo', '<p>Quedó como antes. Se ve después de reiniciar.</p>');
    }
    const L = await window.dzapi.snapList();
    if (!L.ok || !L.list.some(x => x.id === h.undo)) return info('Ya no se puede deshacer', '<p>La copia de esa subida ya no está (se guardan las últimas 30 automáticas). Puedes volver a una foto más vieja en <b>Fotos de mi misión</b>.</p>');
    await restoreSnapshot(h.undo, 'srv');
    renderPanel();
  };
  // buscador de tareas
  const TASKS = [
    ['🔧 Con qué sale cada vehículo', 'piezas bateria bujia llantas ruedas radiador puertas vehiculo carro sale con porcentaje daño', () => openVehicleParts()],
    ['🗺️ ¿Dónde sale este item?', 'donde sale spawnea aparece item arma mapa edificios pueblos', () => openWhere()],
    ['🧰 Mis mods: PBO y firma', 'pbo firmar firma bisign clave key empaquetar meter carpeta lz_pack mod', () => openModTools()],
    ['📣 Publicar en Discord', 'anuncio discord actualizacion publicar jugadores avisar webhook tarjeta mensaje reinicio evento wipe', () => openAnnounce()],
    ['🔄 Buscar actualización de la app', 'actualizar actualizacion version nueva app instalar', () => checkUpdate(true)],
    ['💾 Respaldo de la misión', 'respaldo backup copia foto diaria', () => openSnapshots()],
    ['🔢 Cuántos hay en el mapa', 'cuantos hay mapa contar conteo cantidad existen ahora spawneados spawneadas exponiadas cuantas', () => openConteo()],
    ['📦 Agregar un mod nuevo', 'agregar mod nuevo pbo importar', () => showTab('import')],
    ['🔫 Agregar un arma nueva', 'arma nueva rifle pistola agregar pbo cargador mira supresor', () => addWeapon()],
    ['🚗 Poner un vehículo en el mapa', 'vehiculo carro auto camion avion avioneta helicoptero bote poner mapa posiciones', () => placeVehicle()],
    ['🧩 Items de mis mods sin type', 'sin type items mods falta faltan crear types', () => toolMissingTypes()],
    ['⚖️ Ajustar el loot en grupo', 'loot mas menos comida armas municion ropa medicina balancear porcentaje cantidad categoria zona', () => openLootBulk()],
    ['🎚️ Eventos de mi servidor', 'eventos apagar prender helicrash heli crash tren policia animales zombis carros cuantos', () => openServerEvents()],
    ['🎒 Equipo inicial de los jugadores', 'equipo inicial spawn ropa jugador nuevo aparece loadout gear', () => openSpawnGear()],
    ['📢 Mensajes del servidor', 'mensajes bienvenida reglas aviso reinicio motd messages', () => openMessages()],
    ['☣️ Zonas contaminadas', 'zona contaminada toxica gas quimica effectarea', () => openZones()],
    ['🎄 Temporada (Navidad / normal)', 'temporada navidad invierno arbol regalos santa', () => openSeason()],
    ['✅ Revisión antes de reiniciar', 'revision reiniciar reinicio checklist listo antes', () => preRestartCheck()],
    ['🩺 Revisar la misión del servidor', 'revisar mision errores diagnostico', () => { showTab('server'); runMissionDiag(true); }],
    ['📜 Leer el último log del servidor', 'log rpt errores crash leer ultimo', () => { showTab('server'); runLogDiag(true); }],
    ['🕰️ Fotos de mi misión (volver atrás)', 'foto backup copia respaldo volver deshacer restaurar', () => openSnapshots()],
    ['🤖 Revisar los bots de Expansion', 'bots ai expansion loadouts', () => toolBots()],
    ['🧾 Leer el log de admin', 'admin adm muertes kills raid desarmes jugadores conexiones', () => toolAdm()],
    ['⚖️ Comparar con vanilla', 'comparar vanilla original economia diferencias', () => toolVanilla()],
    ['⏱️ Vigilar el servidor', 'vigilar avisos notificaciones monitor', () => { showTab('server'); $('#tWatch').checked = true; setWatch(true); }],
    ['🚀 Exportar lo que hice', 'exportar subir guardar trabajo', () => { showTab('export'); exportWizard(); }],
  ];
  const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let hsSel = 0;
  function searchTasks(q) {
    const words = norm(q).split(/\s+/).filter(w => w.length > 1);
    if (!words.length) return [];
    const res = TASKS.map(t => ({ t, s: words.reduce((a, w) => a + (norm(t[0] + ' ' + t[1] + ' ' + tt(t[0]) + ' ' + tt(t[1])).includes(w) ? 1 : 0), 0) })).filter(x => x.s).sort((a, b) => b.s - a.s).map(x => x.t).slice(0, 6);
    // parece un classname: buscarlo en la misión
    if (/^[A-Za-z][\w]{2,}$/.test(q.trim()) && /[_A-Z0-9]/.test(q.trim().slice(1))) res.unshift([`🔍 Buscar «${q.trim()}» en mi misión`, '', () => toolFind(q.trim())]);
    return res;
  }
  const hsDraw = () => {
    const out = $('#hSearchOut'), r = searchTasks($('#hSearch').value);
    out._r = r; hsSel = 0;
    out.innerHTML = r.length ? r.map((t, i) => `<button data-hs="${i}" class="${i === 0 ? 'sel' : ''}">${esc(t[0])}</button>`).join('') : ($('#hSearch').value.trim().length > 1 ? '<div class="muted small" style="padding:9px 12px">No encontré esa tarea. Prueba con otras palabras.</div>' : '');
    out.classList.toggle('on', !!out.innerHTML);
  };
  const hsRun = i => { const t = ($('#hSearchOut')._r || [])[i]; if (!t) return; $('#hSearch').value = ''; $('#hSearchOut').classList.remove('on'); t[2](); };
  $('#hSearch').oninput = hsDraw;
  $('#hSearch').onkeydown = e => {
    const n = ($('#hSearchOut')._r || []).length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hsSel = (hsSel + (e.key === 'ArrowDown' ? 1 : n - 1)) % Math.max(1, n); $$('#hSearchOut [data-hs]').forEach((b, i) => b.classList.toggle('sel', i === hsSel)); }
    if (e.key === 'Enter') { e.preventDefault(); hsRun(hsSel); }
    if (e.key === 'Escape') $('#hSearchOut').classList.remove('on');
  };
  $('#hSearchOut').onclick = e => { const b = e.target.closest('[data-hs]'); if (b) hsRun(+b.dataset.hs); };
  document.addEventListener('click', e => { if (!e.target.closest('.hsearch')) $('#hSearchOut').classList.remove('on'); });
  $('#hMissing').onclick = () => toolMissingTypes();
  $('#hLoot').onclick = () => openLootBulk();
  $('#hGear').onclick = () => openSpawnGear();
  $('#hMsg').onclick = () => openMessages();
  $('#hZones').onclick = () => openZones();
  $('#hPre').onclick = () => preRestartCheck();
  $('#hCount').onclick = () => openConteo();
  $('#hWhere').onclick = () => openWhere();
  $('#hParts').onclick = () => openVehicleParts();
  $('#hModTools').onclick = () => openModTools();
  $('#hAnn').onclick = () => openAnnounce();
  $('#hUpdCheck').onclick = () => checkUpdate(true);

  // Ayuda ❓ en lenguaje simple
  const HELP = {
    'e:nominal': 'Cuántos de este evento quieres en el mapa al mismo tiempo.',
    'e:min': 'Si hay menos que este número, el servidor pone más (hasta el nominal).',
    'e:max': 'Lo máximo que puede haber de este evento a la vez.',
    'e:lifetime': 'Cada cuántos segundos el servidor revisa este evento.',
    'e:restock': 'Segundos de espera antes de reponer. 0 = sin espera.',
    'e:saferadius': 'No aparece si hay un jugador a menos de esta distancia (metros).',
    'e:distanceradius': 'Distancia mínima entre dos del mismo evento (metros).',
    'e:cleanupradius': 'Radio en que se limpian restos del evento (metros).',
    'e:position': 'fixed = solo en las posiciones que marcas (lo normal para vehículos).',
    'e:limit': 'mixed = cuenta todos los modelos juntos (lo normal para vehículos).',
    'e:secondary': 'Evento extra que sale junto a este (ej. zombis). Normalmente vacío.',
    'ef:deletable': 'Si se puede borrar al limpiar el área. Normalmente apagado.',
    'ef:init_random': 'Reparte al azar al arrancar. Normalmente apagado.',
    'ef:remove_damaged': 'Si el vehículo se arruina, se borra y sale uno nuevo. Déjalo marcado.',
    'f:nominal': 'Cuántos de este item quieres en el mapa a la vez. 0 = no sale como loot.',
    'f:min': 'Si hay menos que esto, el servidor repone hasta el nominal.',
    'f:lifetime': 'Segundos que dura tirado en el suelo antes de desaparecer.',
    'f:restock': 'Segundos de espera antes de reponer. 0 = sin espera.',
    'f:quantmin': 'Cantidad mínima con que aparece (balas, agua…). -1 = normal.',
    'f:quantmax': 'Cantidad máxima con que aparece. -1 = normal.',
    'f:cost': 'Prioridad al spawnear. Normalmente 100.',
    'f:category': 'Qué tipo de cosa es (armas, ropa, comida…). Tiene que existir en cfglimitsdefinition.xml.',
  };
  function addHelp(root) {
    if (!root) return;
    for (const el of root.querySelectorAll('[data-e],[data-ef],[data-f]')) {
      const k = el.dataset.e !== undefined ? 'e:' + el.dataset.e : el.dataset.ef !== undefined ? 'ef:' + el.dataset.ef : 'f:' + el.dataset.f;
      const tip = HELP[k]; if (!tip) continue;
      const lab = el.closest('label'); if (!lab || lab.querySelector('.help')) continue;
      const h = document.createElement('span'); h.className = 'help'; h.textContent = '❓'; h.title = tip;
      if (el.type === 'checkbox') lab.appendChild(h); else lab.insertBefore(h, el);
      lab.title = tip;
    }
  }
  new MutationObserver(() => { addHelp($('#eventEditor')); addHelp($('#typeEditor')); }).observe(document.body, { childList: true, subtree: true });

  // ---------- inicio ----------
  loadJobs(); loadCurrentJob(); renderJobs();
  $('#mapSel').value = S.map;
  log(`Trabajo: ${S.jobName}. Arrastra tus PBO o XML, o pega classnames.`);
  loadSrv();
  applyAdv(); renderHome();
  renderSummary();
})();
