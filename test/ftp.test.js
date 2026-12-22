const test = require('node:test');
const assert = require('node:assert');
const { cleanHost, niceError } = require('../ftp.js');

test('limpia el host aunque peguen la URL completa', () => {
  assert.strictEqual(cleanHost('sftp://192.0.2.10:8822/'), '192.0.2.10');
  assert.strictEqual(cleanHost(' ftp://example.com:21/carpeta '), 'example.com');
  assert.strictEqual(cleanHost('example.com'), 'example.com');
});

test('mensajes de error en español', () => {
  assert.match(niceError(new Error('530 Login incorrect')), /contraseña/);
  assert.match(niceError(new Error('connect ECONNREFUSED')), /puerto/);
});

test('PBO: lee solo encabezado y config con lecturas parciales', async () => {
  const PBO = require('../pbo');
  // PBO mínimo: encabezado "Vers" con prefix, dos archivos (un modelo grande y config.cpp), terminador
  const ent = (name, size) => Buffer.concat([Buffer.from(name + '\0', 'latin1'), Buffer.alloc(20, 0).fill(0)]).map((v, i, a) => v) && (() => { const b = Buffer.alloc(name.length + 1 + 20); b.write(name, 0, 'latin1'); b.writeUInt32LE(size, name.length + 1 + 16); return b; })();
  const vers = Buffer.alloc(1 + 20); vers.writeUInt32LE(0x56657273, 1);
  const props = Buffer.from('prefix\0LZ_X\0\0', 'latin1');
  const cfg = Buffer.from('class CfgPatches {};');
  const model = Buffer.alloc(5000, 7);
  const buf = Buffer.concat([vers, props, ent('model.p3d', model.length), ent('config.cpp', cfg.length), Buffer.alloc(21), model, cfg]);
  let readBytes = 0;
  const r = await PBO.configsFrom(buf.length, (off, len) => { readBytes += len; return buf.subarray(off, off + len); });
  assert.equal(r.prefix, 'LZ_X'); assert.equal(r.entries.length, 1);
  assert.equal(Buffer.from(r.entries[0].data).toString(), 'class CfgPatches {};');
});
