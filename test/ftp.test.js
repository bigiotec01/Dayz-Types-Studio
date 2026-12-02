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
