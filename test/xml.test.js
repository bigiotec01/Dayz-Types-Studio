const test = require('node:test');
const assert = require('node:assert');
const X = require('../app/xml.js');
const D = require('../app/data.js');

test('types.xml completo con encabezado y valores válidos', () => {
  const t = Object.assign({}, D.suggestType({ name: 'Test_AK', kind: 'rifle' }).type);
  t.nominal = 'abc'; // un valor malo nunca debe salir como NaN
  const xml = X.typesFile([{ name: 'Test_AK', type: t }]);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8" standalone="yes"\?>/);
  assert.match(xml, /<type name="Test_AK">/);
  assert.doesNotMatch(xml, /NaN/);
});

test('escapa nombres raros', () => {
  const t = Object.assign({}, D.suggestType({ name: 'x', kind: 'rifle' }).type);
  const xml = X.typesFile([{ name: 'A"<b>', type: t }]);
  assert.match(xml, /name="A&quot;&lt;b&gt;"/);
});
