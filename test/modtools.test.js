const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const M = require('../modtools.js');
const FX = path.join(__dirname, 'fixtures');

const HAS_FX = fs.existsSync(path.join(FX, 'Zephyr.bikey'));
test('firma: reconoce las firmas reales de Zephyr (hechas con DS Utils)', { skip: !HAS_FX && 'sin PBO de prueba' }, () => {
  const key = fs.readFileSync(path.join(FX, 'Zephyr.bikey'));
  for (const p of ['0_InventoryFixSolo', 'Cessna172_Hidro']) {
    const r = M.verifyPbo(path.join(FX, p + '.pbo'), key, fs.readFileSync(path.join(FX, p + '.pbo.Zephyr.bisign')));
    assert.ok(r.ok, p + ' ' + JSON.stringify(r.parts));
  }
});

test('armar PBO, firmar con clave nueva y verificar; meter carpeta en PBO existente', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-'));
  const src = path.join(tmp, 'MiMod'); fs.mkdirSync(path.join(src, 'scripts', '4_World'), { recursive: true });
  fs.writeFileSync(path.join(src, 'config.cpp'), 'class CfgPatches { class MiMod { units[]={}; weapons[]={}; requiredAddons[]={}; }; };\n');
  fs.writeFileSync(path.join(src, 'scripts', '4_World', 'a.c'), 'class A {}\n');
  fs.writeFileSync(path.join(src, '$PBOPREFIX$'), 'LZ\\MiMod\n');
  const out = path.join(tmp, 'MiMod.pbo');
  const r = M.packFolder(src, out);
  assert.equal(r.prefix, 'LZ\\MiMod'); assert.equal(r.files, 2);
  const H = M.readHeader(out); assert.deepEqual(H.entries.map(e => e.name).sort(), ['config.cpp', 'scripts\\4_World\\a.c']);
  const k = M.makeKeys('Prueba', tmp);
  const s = M.signPbo(out, fs.readFileSync(k.biprivatekey));
  assert.ok(fs.existsSync(s.bisign) && s.bisign.endsWith('MiMod.pbo.Prueba.bisign'));
  assert.ok(M.verifyPbo(out, fs.readFileSync(k.bikey), fs.readFileSync(s.bisign)).ok);
  // la firma de Zephyr no sirve para este PBO
  if (HAS_FX) assert.equal(M.verifyPbo(out, fs.readFileSync(path.join(FX, 'Zephyr.bikey')), fs.readFileSync(s.bisign)).ok, false);
  // meter otra carpeta (y reemplazar si ya está)
  const extra = path.join(tmp, 'Conteo'); fs.mkdirSync(extra); fs.writeFileSync(path.join(extra, 'config.cpp'), 'class CfgPatches {};\n'); fs.writeFileSync(path.join(extra, 'b.c'), 'x');
  const out2 = path.join(tmp, 'MiMod2.pbo');
  const a = M.addFolder(out, extra, 'Conteo', out2); assert.equal(a.added, 2); assert.equal(a.replaced, 0);
  fs.writeFileSync(path.join(extra, 'b.c'), 'version 2');
  const out3 = path.join(tmp, 'MiMod3.pbo');
  const a2 = M.addFolder(out2, extra, 'Conteo', out3); assert.equal(a2.replaced, 2);
  const H3 = M.readHeader(out3); assert.equal(H3.props.prefix, 'LZ\\MiMod');
  const e = H3.entries.find(x => x.name === 'Conteo\\b.c'); const buf = fs.readFileSync(out3);
  assert.equal(buf.toString('latin1', e.off, e.off + e.size), 'version 2');
  assert.equal(H3.entries.length, 4);
  // un PBO modificado ya no pasa la firma vieja
  assert.equal(M.verifyPbo(out3, fs.readFileSync(k.bikey), fs.readFileSync(s.bisign)).ok, false);
  // PBO sin scripts: no se firma (DS Utils usa otra regla)
  const ns = path.join(tmp, 'SoloConfig'); fs.mkdirSync(ns); fs.writeFileSync(path.join(ns, 'config.cpp'), 'class CfgPatches {};\n');
  const nsOut = path.join(tmp, 'SoloConfig.pbo'); M.packFolder(ns, nsOut);
  assert.throws(() => M.signPbo(nsOut, fs.readFileSync(k.biprivatekey), tmp), /DS Utils/);
});
