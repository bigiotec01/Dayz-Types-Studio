/* DayZ Types Studio - parsers: PBO, config.bin (raP), config.cpp, XML */
(function (root) {
  'use strict';

  // ---------- PBO ----------
  function readAsciiz(u8, pos) {
    let end = pos;
    while (end < u8.length && u8[end] !== 0) end++;
    let s = '';
    for (let i = pos; i < end; i++) s += String.fromCharCode(u8[i]);
    return { str: s, next: end + 1 };
  }

  function lzssDecompress(src, outLen) {
    const out = new Uint8Array(outLen);
    let ip = 0, op = 0;
    while (op < outLen && ip < src.length) {
      const flags = src[ip++];
      for (let b = 0; b < 8 && op < outLen && ip < src.length; b++) {
        if (flags & (1 << b)) {
          out[op++] = src[ip++];
        } else {
          const lo = src[ip++], hi = src[ip++];
          const rpos = op - ((lo | ((hi & 0xf0) << 4)));
          const rlen = (hi & 0x0f) + 3;
          for (let k = 0; k < rlen && op < outLen; k++) {
            const p = rpos + k;
            out[op++] = p < 0 ? 0x20 : out[p];
          }
        }
      }
    }
    return out;
  }

  function parsePbo(buffer) {
    const u8 = new Uint8Array(buffer);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let pos = 0;
    const entries = [];
    const props = {};
    let first = true;
    while (pos < u8.length) {
      const n = readAsciiz(u8, pos); pos = n.next;
      const method = dv.getUint32(pos, true);
      const origSize = dv.getUint32(pos + 4, true);
      const dataSize = dv.getUint32(pos + 16, true);
      pos += 20;
      if (n.str === '') {
        if (first && method === 0x56657273) { // "Vers" header extension
          while (true) {
            const k = readAsciiz(u8, pos); pos = k.next;
            if (k.str === '') break;
            const v = readAsciiz(u8, pos); pos = v.next;
            props[k.str] = v.str;
          }
          first = false;
          continue;
        }
        break; // end of header
      }
      first = false;
      entries.push({ name: n.str.replace(/\\/g, '/'), method, origSize, dataSize });
    }
    const files = {};
    for (const e of entries) {
      const raw = u8.subarray(pos, pos + e.dataSize);
      pos += e.dataSize;
      if (e.method === 0x43707273 && e.origSize && e.origSize !== e.dataSize) {
        // se descomprime solo si se usa (los PBO grandes traen modelos y texturas que no hacen falta)
        let cache = null;
        Object.defineProperty(files, e.name, {
          enumerable: true, configurable: true,
          get() {
            if (!cache) {
              if (e.origSize > 256 * 1024 * 1024) throw new Error('Archivo demasiado grande dentro del PBO: ' + e.name);
              cache = lzssDecompress(raw, e.origSize);
            }
            return cache;
          }
        });
      } else files[e.name] = raw;
    }
    return { props, files, prefix: props.prefix || '' };
  }

  // ---------- raP (config.bin) ----------
  function parseRap(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (!(u8[0] === 0 && u8[1] === 0x72 && u8[2] === 0x61 && u8[3] === 0x50)) throw new Error('No es un config.bin válido (raP)');
    function varint(p) {
      let v = 0, shift = 0, b;
      do { b = u8[p.pos++]; v |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
      return v;
    }
    function asciiz(p) { const r = readAsciiz(u8, p.pos); p.pos = r.next; return r.str; }
    function readArray(p) {
      const count = varint(p);
      const arr = [];
      for (let i = 0; i < count; i++) {
        const t = u8[p.pos++];
        if (t === 0 || t === 4) arr.push(asciiz(p));
        else if (t === 1) { arr.push(dv.getFloat32(p.pos, true)); p.pos += 4; }
        else if (t === 2) { arr.push(dv.getInt32(p.pos, true)); p.pos += 4; }
        else if (t === 3) arr.push(readArray(p));
        else throw new Error('Tipo de array desconocido ' + t);
      }
      return arr;
    }
    function readClass(offset, name) {
      const p = { pos: offset };
      const cls = { name, base: asciiz(p) || null, props: {}, classes: [] };
      const count = varint(p);
      for (let i = 0; i < count; i++) {
        const t = u8[p.pos++];
        if (t === 0) {
          const nm = asciiz(p);
          const off = dv.getUint32(p.pos, true); p.pos += 4;
          cls.classes.push({ nm, off });
        } else if (t === 1) {
          const sub = u8[p.pos++];
          const nm = asciiz(p);
          if (sub === 0 || sub === 4) cls.props[nm.toLowerCase()] = asciiz(p);
          else if (sub === 1) { cls.props[nm.toLowerCase()] = dv.getFloat32(p.pos, true); p.pos += 4; }
          else { cls.props[nm.toLowerCase()] = dv.getInt32(p.pos, true); p.pos += 4; }
        } else if (t === 2) {
          const nm = asciiz(p);
          cls.props[nm.toLowerCase()] = readArray(p);
        } else if (t === 3 || t === 4) {
          asciiz(p); // extern / delete
        } else if (t === 5) {
          p.pos += 4;
          const nm = asciiz(p);
          const a = readArray(p);
          const k = nm.toLowerCase();
          cls.props[k] = (Array.isArray(cls.props[k]) ? cls.props[k] : []).concat(a);
        } else throw new Error('Entrada raP desconocida ' + t);
      }
      cls.classes = cls.classes.map(c => readClass(c.off, c.nm));
      return cls;
    }
    return readClass(16, '');
  }

  // ---------- config.cpp (texto) ----------
  function parseConfigCpp(text) {
    // quitar comentarios y preprocesador
    text = text.replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|[^:"])\/\/.*$/gm, '$1')
      .replace(/^\s*#.*$/gm, ' ');
    let i = 0;
    const n = text.length;
    function ws() { while (i < n && /\s/.test(text[i])) i++; }
    function ident() {
      ws();
      const m = /^[A-Za-z0-9_\.]+/.exec(text.slice(i, i + 256));
      if (!m) return null;
      i += m[0].length;
      return m[0];
    }
    function peek() { ws(); return text[i]; }
    function readString() {
      // i at quote
      const q = text[i++];
      let s = '';
      while (i < n) {
        const c = text[i++];
        if (c === q) {
          if (text[i] === q) { s += q; i++; continue; }
          break;
        }
        s += c;
      }
      return s;
    }
    function readScalar() {
      ws();
      if (text[i] === '"' || text[i] === "'") return readString();
      let s = '';
      while (i < n && text[i] !== ';' && text[i] !== ',' && text[i] !== '}' && text[i] !== '\n') s += text[i++];
      s = s.trim();
      const num = Number(s);
      return s !== '' && !isNaN(num) ? num : s;
    }
    function readArray() {
      // at '{'
      i++;
      const arr = [];
      while (i < n) {
        ws();
        if (text[i] === '}') { i++; break; }
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ';') { i++; break; } // array mal cerrado: se termina aquí
        const at = i;
        if (text[i] === '{') arr.push(readArray());
        else arr.push(readScalar());
        if (i === at) i++; // siempre avanzar (evita quedarse pegado con archivos dañados)
        if (arr.length > 100000) break;
      }
      return arr;
    }
    function skipTo(ch) { while (i < n && text[i] !== ch) i++; if (i < n) i++; }
    function readBody(cls) {
      while (i < n) {
        ws();
        if (i >= n) break;
        if (text[i] === '}') { i++; ws(); if (text[i] === ';') i++; return; }
        if (text[i] === ';') { i++; continue; }
        const word = ident();
        if (!word) { i++; continue; }
        if (word === 'class') {
          const nm = ident();
          let base = null;
          if (peek() === ':') { i++; base = ident(); }
          if (peek() === '{') {
            i++;
            const c = { name: nm, base, props: {}, classes: [] };
            readBody(c);
            cls.classes.push(c);
          } else { skipTo(';'); }
        } else if (word === 'delete') {
          ident(); skipTo(';');
        } else {
          ws();
          let isArr = false, append = false;
          if (text[i] === '[') { isArr = true; skipTo(']'); ws(); }
          if (text[i] === '+' && text[i + 1] === '=') { append = true; i += 2; }
          else if (text[i] === '=') i++;
          else { skipTo(';'); continue; }
          ws();
          const key = word.toLowerCase();
          if (isArr && text[i] === '{') {
            const a = readArray();
            cls.props[key] = append && Array.isArray(cls.props[key]) ? cls.props[key].concat(a) : a;
          } else {
            cls.props[key] = readScalar();
          }
          ws(); if (text[i] === ';') i++;
        }
      }
    }
    const rootCls = { name: '', base: null, props: {}, classes: [] };
    readBody(rootCls);
    return rootCls;
  }

  // ---------- Extraer items de un árbol de config ----------
  const KIND_BASES = [
    // [regex sobre la cadena de herencia, tipo]
    [/^(carscript|offroadhatchback|civiliansedan|hatchback_02|sedan_02|truck_01_base|offroad_02|boatscript|helicopter_base|plane_base|boat_01_base|cessna172|planescript|plane_base|helicopterscript|expansionhelicopterscript|expansionplanebase)$/i, 'vehicle'],
    [/^(carwheel|carwheel_ruined|cardoor|carradiator|carbattery|truckbattery|sparkplug|glowplug|headlighth7|carscriptwheel|.*_wheel|.*_door.*)$/i, 'vehiclepart'],
    [/^(rifle_base|rifleboltfree_base|riflesingleshot_base|riflesingleshotmanual_base|rifleboltlock_base|ak_base|m4a1_base|scout_base|mosin9130_base|cz527_base|winchester70_base|aug_base|fal_base|svd_base|vss_base|m16a2_base|sks_base|izh18_base|repeater_base|mp5k_base|ump_base|cz61_base|pp19_base|shotgun_base|doublebarrel_base|mp133shotgun_base|saiga_base|boltactionrifle_base)$/i, 'rifle'],
    [/^(pistol_base|cz75_base|fnx45_base|glock19_base|makarovij70_base|mkii_base|deagle_base|colt1911_base|longhorn_base|magnum_base|derringer_base)$/i, 'pistol'],
    [/^(launcher_base|archery_base)$/i, 'launcher'],
    [/^(ammunition_base|ammo_base)$/i, 'ammo'],
    [/^(magazine_base)$/i, 'magazine'],
    [/^(itemoptics|itemoptics_base)$/i, 'optic'],
    [/^(itemsuppressor|suppressorbase)$/i, 'weaponattachment'],
    [/^(clothing|clothing_base|top_base|pants_base|shoes_base|gloves_base|headgear_base|helmetbase|mask_base|vest_base|backpack_base|glasses_base|armband_colorbase)$/i, 'clothing'],
    [/^(edible_base|bottlebase|food_canned|snackbar_base|foodbase)$/i, 'food'],
    [/^(container_base|deployablecontainer_base|tentbase|worldcontainer_base|barrel_colorbase|seachest)$/i, 'container'],
    [/^(grenade_base|explosivesbase|claymoremine|landminetrap)$/i, 'explosive'],
    [/^(bandagedressing|medicalitem_base|morphine|epinephrine|salinebag|bloodbagempty|inventoryitemmedical)$/i, 'medical'],
    [/^(toolbase|knifebase|itemmap|transmitterbase|flashlight)$/i, 'tool']
  ];

  function classifyChain(chain, section) {
    for (const b of chain) {
      for (const [re, kind] of KIND_BASES) if (re.test(b)) return kind;
    }
    const s = chain.join(' ');
    const KW = [
      [/(wheel(?!barrow)|_doors?([_ 0-9]|$)|(^|[ _])doors?_|_hood([_ 0-9]|$)|(^|[ _])hood_|trunk|radiator|carbattery|truckbattery|sparkplug|glowplug|propeller|_rotor)/, 'vehiclepart'],
      [/(cessna|piper|airplane|avioneta|helicopter|heli_|_heli|(^| )heli|plane|boat|hidro|carscript|(^|[ _])(sedan|hatchback|offroad|truck|bus|van|bike|motorcycle|v3s|gunter|olga|sarka|ada|humvee|jeep|pickup|suv)([_ 0-9]|$))/, 'vehicle'],
      [/(^|[ _])(mag_|magazine)/, 'magazine'],
      [/(^|[ _])(ammo_|ammobox)/, 'ammo'],
      [/(glock|fnx45|cz75|makarov|deagle|colt1911|magnum|mkii|longhorn|derringer|pistol)/, 'pistol'],
      [/(akm|ak74|aks74|ak101|m4a1|svd|fal|aug|mosin|sks|vss|famas|m16a2|mp5|ump45|cz527|cz550|scout|winchester|repeater|b95|blaze|saiga|mp133|izh|ssg82|pp19|cz61|m14|m79|ar15|rifle|shotgun|smg)/, 'rifle'],
      [/(optic|scope|acog|reflex|kobra|pso)/, 'optic'],
      [/(suppressor|bttstck|hndgrd|buttstock|handguard|bayonet|compensator)/, 'weaponattachment'],
      [/(jacket|pants|jeans|shirt|hoodie|boots|shoes|sneakers|helmet|vest|backpack|(^|[ _])bag([_ 0-9]|$)|gloves|mask|balaclava|(^|[ _])cap([_ 0-9]|$)|baseballcap|(^|[ _])hat([_ 0-9]|$)|beanie|coat|tanktop|(^|[ _])top([_ 0-9]|$)|skirt|dress|tshirt|sweater|cargopants|cargo_pants|camo|ghillie|platecarrier|plate_carrier)/, 'clothing'],
      [/(can_|canned|food|bottle|canteen|(^|[ _])water|soda|meat|fruit|apple|candybar|powerbar|(^|[ _])bar([_ 0-9]|$)|(^|[ _])rice|beans|tuna|sardines|pasta|cereal)/, 'food'],
      [/(tent|barrel|crate|chest|box|case|container)/, 'container'],
      [/(grenade|mine|explosive|c4|plastic_explosive|rpg)/, 'explosive'],
      [/(bandage|morphine|epinephrine|saline|blood|medkit|pills|tetracycline|charcoal|vitamin|firstaid|splint)/, 'medical']
    ];
    for (const [re, k] of KW) if (re.test(s)) return k;
    if (section === 'cfgweapons') return 'rifle';
    if (section === 'cfgmagazines') return 'magazine';
    return 'tool';
  }

  function extractItems(rootCls, sourceName) {
    const items = [];
    const sections = ['cfgvehicles', 'cfgweapons', 'cfgmagazines'];
    for (const sec of rootCls.classes) {
      const secName = sec.name.toLowerCase();
      if (!sections.includes(secName)) continue;
      const byName = {};
      for (const c of sec.classes) byName[c.name.toLowerCase()] = c;
      const isParent = new Set(sec.classes.filter(c => c.base).map(c => c.base.toLowerCase()));
      function chainOf(c) {
        const ch = [c.name.toLowerCase()];
        let cur = c, guard = 0;
        while (cur && cur.base && guard++ < 40) {
          ch.push(cur.base.toLowerCase());
          cur = byName[cur.base.toLowerCase()];
        }
        return ch;
      }
      function inherited(c, key) {
        let cur = c, guard = 0;
        while (cur && guard++ < 40) {
          if (key in cur.props) return cur.props[key];
          cur = cur.base ? byName[cur.base.toLowerCase()] : null;
        }
        return undefined;
      }
      for (const c of sec.classes) {
        const scope = inherited(c, 'scope');
        if (scope !== undefined && Number(scope) < 2) continue;
        const chain = chainOf(c);
        if (/_base$|base$/i.test(c.name) && scope === undefined) continue;
        // clase vacía que solo sirve de padre a otras (ej. "class Clothing: Clothing_Base {};"): no es un item nuevo
        if (scope === undefined && !Object.keys(c.props).length && !c.classes.length && isParent.has(c.name.toLowerCase())) continue;
        const kind = classifyChain(chain.slice(1).concat(chain[0]), secName);
        items.push({
          name: c.name,
          base: c.base,
          chain,
          section: secName,
          kind,
          displayName: String(inherited(c, 'displayname') || ''),
          attachments: (inherited(c, 'attachments') || []).flat ? (inherited(c, 'attachments') || []).flat(3) : [],
          magazines: (inherited(c, 'magazines') || []),
          inventorySlot: [].concat(inherited(c, 'inventoryslot') || []).flat(3),
          source: sourceName || ''
        });
      }
    }
    return items;
  }

  // Registro liviano de clases (para resolver herencia entre varios PBO)
  function collectClasses(rootCls, src) {
    const classes = [], patches = [];
    for (const sec of rootCls.classes) {
      const sn = sec.name.toLowerCase();
      if (sn === 'cfgpatches') {
        for (const p of sec.classes) patches.push({ name: p.name, requiredAddons: [].concat(p.props.requiredaddons || []).flat(3).map(String), units: [].concat(p.props.units || []).flat(3).map(String) });
      }
      if (!['cfgvehicles', 'cfgweapons', 'cfgmagazines'].includes(sn)) continue;
      for (const c of sec.classes) {
        const pr = c.props, o = { name: c.name, base: c.base, section: sn, src: src || '' };
        if ('scope' in pr) o.scope = Number(pr.scope);
        if ('displayname' in pr) o.displayName = String(pr.displayname);
        if ('attachments' in pr) o.attachments = [].concat(pr.attachments).flat(3).map(String);
        if ('inventoryslot' in pr) o.inventorySlot = [].concat(pr.inventoryslot).flat(3).map(String);
        if ('magazines' in pr) o.magazines = [].concat(pr.magazines).flat(3).map(String);
        classes.push(o);
      }
    }
    return { classes, patches };
  }

  function itemsFromPbo(buffer, pboName) {
    const pbo = parsePbo(buffer);
    return itemsFromConfigFiles(pbo.files, pboName, pbo.prefix);
  }
  // entries: [{ name, method, origSize, data }] (solo los config de un PBO, leídos por la app de escritorio)
  function itemsFromConfigEntries(entries, pboName, prefix) {
    const files = {};
    for (const e of entries) files[e.name] = (e.method === 0x43707273 && e.origSize && e.origSize !== e.data.length) ? lzssDecompress(e.data, e.origSize) : e.data;
    return itemsFromConfigFiles(files, pboName, prefix);
  }
  function itemsFromConfigFiles(files, pboName, prefix) {
    const pbo = { files, prefix: prefix || '' };
    const out = [];
    const logs = [];
    const allClasses = [], allPatches = [];
    for (const fname of Object.keys(pbo.files)) {
      const low = fname.toLowerCase();
      if (!/(^|\/)config\.(cpp|bin)$/.test(low)) continue;
      try {
        const data = pbo.files[fname];
        let tree;
        if (low.endsWith('.bin')) tree = parseRap(data);
        else tree = parseConfigCpp(new TextDecoder('utf-8').decode(data));
        const found = extractItems(tree, (pboName || '') + ':' + fname);
        out.push(...found);
        const cc = collectClasses(tree, pboName || fname);
        allClasses.push(...cc.classes); allPatches.push(...cc.patches);
        logs.push(fname + ': ' + found.length + ' clases');
      } catch (e) {
        logs.push(fname + ': ERROR ' + e.message);
      }
    }
    if (!logs.length) logs.push('No se encontró config.cpp ni config.bin en el PBO');
    return { items: out, logs, prefix: pbo.prefix, classes: allClasses, patches: allPatches };
  }

  const api = { parsePbo, parseRap, parseConfigCpp, extractItems, itemsFromPbo, itemsFromConfigEntries, collectClasses, classifyChain, lzssDecompress };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DZParsers = api;
})(this);
