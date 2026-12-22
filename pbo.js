'use strict';
// Lee el encabezado de un PBO (lista de archivos). Si el buffer se queda corto lanza Error('more').
function parseHeader(b) {
  let pos = 0, first = true; const entries = [], props = {};
  const z = () => { const e = b.indexOf(0, pos); if (e < 0) throw new Error('more'); const s = b.toString('latin1', pos, e); pos = e + 1; return s; };
  for (;;) {
    const name = z(); if (pos + 20 > b.length) throw new Error('more');
    const method = b.readUInt32LE(pos), orig = b.readUInt32LE(pos + 4), dsize = b.readUInt32LE(pos + 16); pos += 20;
    if (name === '') {
      if (first && method === 0x56657273) { for (;;) { const k = z(); if (k === '') break; props[k] = z(); } first = false; continue; }
      return { entries, props, dataStart: pos };
    }
    first = false; entries.push({ name: name.replace(/\\/g, '/'), method, orig, dsize });
    if (entries.length > 200000) throw new Error('Encabezado del PBO inválido');
  }
}
// readAt(offset, length) → Promise<Buffer> | Buffer.  Solo se leen el encabezado y los config.bin/config.cpp.
async function configsFrom(size, readAt) {
  let len = Math.min(size, 256 * 1024), h;
  for (;;) {
    const buf = await readAt(0, len);
    try { h = parseHeader(buf); break; } catch (e) { if (e.message !== 'more') throw e; }
    if (len >= size || len >= 32 << 20) throw new Error('Encabezado del PBO inválido');
    len = Math.min(size, len * 4);
  }
  let off = h.dataStart; const out = [];
  for (const e of h.entries) {
    if (/(^|\/)config\.(bin|cpp)$/i.test(e.name) && e.dsize < 64 << 20 && off + e.dsize <= size) {
      const d = await readAt(off, e.dsize);
      out.push({ name: e.name, method: e.method, origSize: e.orig, data: new Uint8Array(d) });
    }
    off += e.dsize;
  }
  return { prefix: h.props.prefix || '', entries: out };
}
module.exports = { parseHeader, configsFrom };
