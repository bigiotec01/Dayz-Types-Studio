// Herramientas de mods: armar PBO, meter una carpeta en un PBO existente, firmar (.bisign v3) y crear claves.
// Probado contra las firmas reales de LZ_Pack (Zephyr). Lee y escribe por partes: sirve con PBO de cientos de MB.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VERS = 0x56657273;
const CHUNK = 8 << 20;
// archivos que entran en el 3er hash de la firma (v3 de DayZ: incluye los .c)
let hashes_noScripts = false;
const V3_EXT = new Set(['sqf', 'inc', 'bikb', 'ext', 'fsm', 'sqm', 'hpp', 'cfg', 'sqs', 'h', 'sqfc', 'c']);

// ---------- leer PBO ----------
function readHeader(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    for (let len = Math.min(size, 1 << 20); ; len = Math.min(size, len * 4)) {
      const buf = Buffer.alloc(len); fs.readSync(fd, buf, 0, len, 0);
      try { return parseHeaderBuf(buf, size); }
      catch (e) { if (e.message !== 'more') throw e; if (len >= size) throw new Error('El PBO está incompleto o dañado.'); }
    }
  } finally { fs.closeSync(fd); }
}
function parseHeaderBuf(buf, size) {
  let pos = 0;
  const cstr = () => { const i = buf.indexOf(0, pos); if (i < 0) throw new Error('more'); const s = buf.toString('latin1', pos, i); pos = i + 1; return s; };
  const u5 = () => { if (pos + 20 > buf.length) throw new Error('more'); const v = [0, 1, 2, 3, 4].map(i => buf.readUInt32LE(pos + i * 4)); pos += 20; return v; };
  const props = {}, entries = []; let first = true;
  for (;;) {
    const name = cstr(), [mime, orig, , ts, dsize] = u5();
    if (first && name === '' && mime === VERS) { for (;;) { const k = cstr(); if (!k) break; props[k] = cstr(); } first = false; continue; }
    first = false;
    if (name === '') break;
    entries.push({ name, mime, orig, ts, size: dsize });
  }
  let off = pos;
  for (const e of entries) { e.off = off; off += e.size; }
  if (off > size) throw new Error('El PBO está incompleto o dañado.');
  return { props, entries, dataEnd: off, fileSize: size };
}

function headerBuffer(props, list) {
  const parts = [Buffer.from([0]), u32(VERS, 0, 0, 0, 0)];
  for (const [k, v] of Object.entries(props)) parts.push(Buffer.from(k + '\0' + v + '\0', 'latin1'));
  parts.push(Buffer.from([0]));
  for (const e of list) parts.push(Buffer.from(e.name + '\0', 'latin1'), u32(e.mime || 0, e.orig || 0, 0, e.ts || 0, e.size));
  parts.push(Buffer.from([0]), u32(0, 0, 0, 0, 0));
  return Buffer.concat(parts);
}
function u32(...v) { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x >>> 0, i * 4)); return b; }

// escribe un PBO: list = [{name, size, mime, orig, ts, src:{file, off} | data:Buffer}]
function writePbo(out, props, list) {
  const tmp = out + '.tmp-dzts';
  const fd = fs.openSync(tmp, 'w'), sha = crypto.createHash('sha1');
  const w = b => { sha.update(b); fs.writeSync(fd, b); };
  const fds = {};
  try {
    w(headerBuffer(props, list));
    const buf = Buffer.alloc(CHUNK);
    for (const e of list) {
      if (e.data) { w(e.data); continue; }
      const sfd = fds[e.src.file] || (fds[e.src.file] = fs.openSync(e.src.file, 'r'));
      let left = e.size, at = e.src.off;
      while (left > 0) { const n = fs.readSync(sfd, buf, 0, Math.min(left, CHUNK), at); if (!n) throw new Error('No pude leer ' + e.name); w(n === buf.length ? buf : buf.subarray(0, n)); left -= n; at += n; }
    }
    fs.writeSync(fd, Buffer.concat([Buffer.from([0]), sha.digest()]));
  } finally { fs.closeSync(fd); for (const x of Object.values(fds)) fs.closeSync(x); }
  fs.renameSync(tmp, out);
  return fs.statSync(out).size;
}

function walk(dir, base = dir) {
  const out = [];
  for (const d of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) out.push(...walk(p, base));
    else if (d.isFile()) out.push({ rel: path.relative(base, p).split(path.sep).join('\\'), file: p });
  }
  return out;
}
const SKIP = /(^|\\)(\$PBOPREFIX\$(\.txt)?|\.git(\\|$)|thumbs\.db$|desktop\.ini$)|\.(bak|tmp|psd|blend|blend1|tga|xcf)$/i;

// prefijo: archivo $PBOPREFIX$ dentro de la carpeta, o el nombre de la carpeta
function guessPrefix(dir) {
  for (const n of ['$PBOPREFIX$', '$PBOPREFIX$.txt']) { const p = path.join(dir, n); if (fs.existsSync(p)) { const t = fs.readFileSync(p, 'utf8').trim().split(/\r?\n/)[0].replace(/^prefix\s*=\s*/i, '').trim(); if (t) return t; } }
  return path.basename(dir);
}

// ---------- armar PBO desde una carpeta ----------
function packFolder(dir, out, prefix) {
  const ts = Math.floor(Date.now() / 1000);
  const files = walk(dir).filter(f => !SKIP.test(f.rel));
  if (!files.length) throw new Error('La carpeta está vacía.');
  const warn = [];
  if (!files.some(f => /^config\.(cpp|bin)$/i.test(f.rel)) && !files.some(f => /\\config\.(cpp|bin)$/i.test(f.rel))) warn.push('No tiene config.cpp: DayZ no lo va a cargar como mod.');
  const raw = files.filter(f => /\.(fbx|obj|png|jpg|jpeg)$/i.test(f.rel)).map(f => f.rel);
  if (raw.length) warn.push(`Hay ${raw.length} archivo(s) sin convertir (${raw.slice(0, 3).join(', ')}…): los modelos y texturas tienen que ir como .p3d y .paa.`);
  const list = files.map(f => { const size = fs.statSync(f.file).size; return { name: f.rel, size, ts, src: { file: f.file, off: 0 } }; });
  const bytes = writePbo(out, { product: 'dayz ugc', prefix: prefix || guessPrefix(dir) }, list);
  return { out, bytes, files: list.length, prefix: prefix || guessPrefix(dir), warn };
}

// ---------- meter (o reemplazar) una carpeta dentro de un PBO que ya existe ----------
function addFolder(pbo, dir, asName, out) {
  const H = readHeader(pbo), ts = Math.floor(Date.now() / 1000);
  const inside = String(asName || path.basename(dir)).replace(/[\\/]+$/, '').replace(/\//g, '\\');
  const low = inside.toLowerCase() + '\\';
  const kept = H.entries.filter(e => !e.name.toLowerCase().startsWith(low));
  const replaced = H.entries.length - kept.length;
  const files = walk(dir).filter(f => !SKIP.test(f.rel));
  if (!files.length) throw new Error('La carpeta está vacía.');
  const list = kept.map(e => ({ name: e.name, mime: e.mime, orig: e.orig, ts: e.ts, size: e.size, src: { file: pbo, off: e.off } }))
    .concat(files.map(f => ({ name: inside + '\\' + f.rel, size: fs.statSync(f.file).size, ts, src: { file: f.file, off: 0 } })));
  const bytes = writePbo(out, H.props, list);
  return { out, bytes, added: files.length, replaced, inside, prefix: H.props.prefix || '' };
}

// lista de carpetas de primer nivel dentro de un PBO (para mostrar qué tiene)
function pboSummary(pbo) {
  const H = readHeader(pbo), top = {};
  for (const e of H.entries) { const k = e.name.includes('\\') ? e.name.split('\\')[0] : '(raíz)'; top[k] = (top[k] || 0) + 1; }
  return { prefix: H.props.prefix || '', files: H.entries.length, size: H.fileSize, folders: Object.entries(top).map(([name, n]) => ({ name, n })).sort((a, b) => a.name.localeCompare(b.name)) };
}

// ---------- firmas ----------
const leInt = b => BigInt('0x' + (Buffer.from(b).reverse().toString('hex') || '0'));
const intLe = (n, len) => { let h = n.toString(16); if (h.length % 2) h = '0' + h; const b = Buffer.from(h.padStart(len * 2, '0'), 'hex'); return b.reverse(); };
const modPow = (b, e, m) => { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; };
function cstrAt(b, i) { const j = b.indexOf(0, i); return [b.toString('latin1', i, j), j + 1]; }
function keyBlob(b, i) {
  const ln = b.readUInt32LE(i); i += 4; const blob = b.subarray(i, i + ln); i += ln;
  const bits = blob.readUInt32LE(12), e = blob.readUInt32LE(16);
  return [{ bits, e: BigInt(e), n: leInt(blob.subarray(20, 20 + bits / 8)), blob }, i];
}
function parseBikey(buf) { const [name, i] = cstrAt(buf, 0); const [k] = keyBlob(buf, i); return Object.assign(k, { name }); }
function parsePrivate(buf) {
  const [name, i0] = cstrAt(buf, 0); let i = i0; const ln = buf.readUInt32LE(i); i += 4; const blob = buf.subarray(i, i + ln);
  if (blob.toString('latin1', 8, 12) !== 'RSA2') throw new Error('Eso no es una clave privada (.biprivatekey).');
  const bits = blob.readUInt32LE(12), e = BigInt(blob.readUInt32LE(16)), nb = bits / 8, hb = nb / 2; let o = 20;
  const n = leInt(blob.subarray(o, o + nb)); o += nb + hb * 5;
  return { name, bits, e, n, d: leInt(blob.subarray(o, o + nb)) };
}
function parseBisign(buf) {
  const [name, i0] = cstrAt(buf, 0); let [k, i] = keyBlob(buf, i0); const sigs = [];
  let l = buf.readUInt32LE(i); i += 4; sigs.push(leInt(buf.subarray(i, i + l))); i += l;
  const version = buf.readUInt32LE(i); i += 4;
  for (let j = 0; j < 2; j++) { l = buf.readUInt32LE(i); i += 4; sigs.push(leInt(buf.subarray(i, i + l))); i += l; }
  return { name, key: k, version, sigs };
}
function pboHashes(pbo) {
  const H = readHeader(pbo), fd = fs.openSync(pbo, 'r');
  try {
    const tail = Buffer.alloc(21); fs.readSync(fd, tail, 0, 21, H.dataEnd);
    if (tail[0] !== 0) throw new Error('El PBO no tiene el cierre normal (¿está incompleto?).');
    const h1 = tail.subarray(1, 21);
    const E = H.entries.filter(e => e.size > 0);
    const names = E.map(e => e.name.toLowerCase()).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const nh = crypto.createHash('sha1').update(Buffer.from(names.join(''), 'latin1')).digest();
    const fh = crypto.createHash('sha1'); let any = false; const buf = Buffer.alloc(CHUNK);
    for (const e of E) {
      const base = e.name.split('\\').pop().toLowerCase(), ext = base.includes('.') ? base.split('.').pop() : '';
      if (!V3_EXT.has(ext)) continue;
      any = true; let left = e.size, at = e.off;
      while (left > 0) { const n = fs.readSync(fd, buf, 0, Math.min(left, CHUNK), at); fh.update(n === buf.length ? buf : buf.subarray(0, n)); left -= n; at += n; }
    }
    if (!any) fh.update('gnaboot'); // (DS Utils usa otra regla aquí: signPbo no firma esos PBO)
    hashes_noScripts = !any;
    let pre = H.props.prefix || ''; if (pre && !pre.endsWith('\\')) pre += '\\';
    const preB = Buffer.from(pre, 'latin1'), fhd = fh.digest();
    return [h1, crypto.createHash('sha1').update(Buffer.concat([h1, nh, preB])).digest(), crypto.createHash('sha1').update(Buffer.concat([fhd, nh, preB])).digest()];
  } finally { fs.closeSync(fd); }
}
function pad(h, nb) {
  const di = Buffer.concat([Buffer.from('3021300906052b0e03021a05000414', 'hex'), h]);
  return BigInt('0x' + Buffer.concat([Buffer.from([0, 1]), Buffer.alloc(nb - 3 - di.length, 0xff), Buffer.from([0]), di]).toString('hex'));
}
function signPbo(pbo, privBuf, outDir) {
  const k = parsePrivate(privBuf), nb = k.bits / 8, h = pboHashes(pbo);
  if (hashes_noScripts) { const e = new Error('Este PBO no tiene scripts (.c). Para esos, DS Utils firma de otra forma que no puedo copiar todavía: fírmalo con DayZ Tools → DS Utils para no arriesgar que boten a los jugadores.'); e.code = 'NOSCRIPTS'; throw e; }
  const s = h.map(x => modPow(pad(x, nb), k.d, k.n));
  s.forEach((x, i) => { if (modPow(x, k.e, k.n) !== pad(h[i], nb)) throw new Error('La firma no salió bien (¿clave dañada?).'); });
  const blob = Buffer.concat([Buffer.from([6, 2, 0, 0]), u32(0x2400), Buffer.from('RSA1'), u32(k.bits, Number(k.e)), intLe(k.n, nb)]);
  const sg = x => Buffer.concat([u32(nb), intLe(x, nb)]);
  const data = Buffer.concat([Buffer.from(k.name + '\0', 'latin1'), u32(blob.length), blob, sg(s[0]), u32(3), sg(s[1]), sg(s[2])]);
  const out = path.join(outDir || path.dirname(pbo), path.basename(pbo) + '.' + k.name + '.bisign');
  fs.writeFileSync(out, data);
  return { bisign: out, key: k.name };
}
function verifyPbo(pbo, bikeyBuf, bisignBuf) {
  const k = parseBikey(bikeyBuf), s = parseBisign(bisignBuf), nb = k.bits / 8;
  if (s.key.n !== k.n) return { ok: false, why: `La firma es de la clave "${s.name}", no de "${k.name}".` };
  const h = pboHashes(pbo), parts = [0, 1, 2].map(i => modPow(s.sigs[i], k.e, k.n) === pad(h[i], nb));
  return { ok: parts.every(Boolean), parts, key: k.name, version: s.version, why: parts.every(Boolean) ? '' : 'El PBO cambió después de firmarlo: hay que volver a firmarlo.' };
}
function makeKeys(name, dir) {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(name)) throw new Error('Nombre de clave: solo letras, números, - y _.');
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 1024, publicExponent: 65537 });
  const j = privateKey.export({ format: 'jwk' }), B = s => Buffer.from(s, 'base64url');
  const nb = 128, hb = 64, le = (b, len) => { const r = Buffer.alloc(len); Buffer.from(b).reverse().copy(r); return r; };
  const pub = Buffer.concat([Buffer.from([6, 2, 0, 0]), u32(0x2400), Buffer.from('RSA1'), u32(1024, 65537), le(B(j.n), nb)]);
  const prv = Buffer.concat([Buffer.from([7, 2, 0, 0]), u32(0x2400), Buffer.from('RSA2'), u32(1024, 65537), le(B(j.n), nb), le(B(j.p), hb), le(B(j.q), hb), le(B(j.dp), hb), le(B(j.dq), hb), le(B(j.qi), hb), le(B(j.d), nb)]);
  const nm = Buffer.from(name + '\0', 'latin1');
  const bikey = path.join(dir, name + '.bikey'), biprivatekey = path.join(dir, name + '.biprivatekey');
  if (fs.existsSync(bikey) || fs.existsSync(biprivatekey)) throw new Error('Ya hay una clave con ese nombre en esa carpeta.');
  fs.writeFileSync(bikey, Buffer.concat([nm, u32(pub.length), pub]));
  fs.writeFileSync(biprivatekey, Buffer.concat([nm, u32(prv.length), prv]));
  return { bikey, biprivatekey };
}

module.exports = { readHeader, packFolder, addFolder, pboSummary, guessPrefix, pboHashes, signPbo, verifyPbo, makeKeys, parseBikey, parsePrivate, parseBisign };
