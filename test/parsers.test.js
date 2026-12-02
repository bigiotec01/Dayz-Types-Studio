// Pruebas de los lectores de PBO / config.cpp / config.bin.  Ejecutar: npm test
const test = require('node:test');
const assert = require('node:assert');
const P = require('../app/parsers.js');

// Arma un PBO sin comprimir con los archivos dados (formato de Bohemia)
function makePbo(files, prefix = 'TestMod') {
  const parts = [];
  const z = s => Buffer.concat([Buffer.from(s, 'latin1'), Buffer.from([0])]);
  const hdr = (name, method, orig, size) => { const b = Buffer.alloc(20); b.writeUInt32LE(method, 0); b.writeUInt32LE(orig, 4); b.writeUInt32LE(size, 16); return Buffer.concat([z(name), b]); };
  parts.push(hdr('', 0x56657273, 0, 0), z('prefix'), z(prefix), z(''));
  for (const [n, d] of Object.entries(files)) parts.push(hdr(n, 0, 0, Buffer.byteLength(d)));
  parts.push(hdr('', 0, 0, 0));
  for (const d of Object.values(files)) parts.push(Buffer.from(d));
  parts.push(Buffer.alloc(21));
  const b = Buffer.concat(parts);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}

const CONFIG = `
class CfgPatches { class TestMod { requiredAddons[] = {"DZ_Data"}; units[] = {}; weapons[] = {}; }; };
class CfgVehicles {
  class Clothing_Base; class Clothing: Clothing_Base {};
  class Inventory_Base; class CarScript;
  class Test_Hoodie: Clothing { scope = 2; displayName = "Hoodie de prueba"; inventorySlot[] = {"Body"}; };
  class Test_Car: CarScript { scope = 2; displayName = "Carro de prueba"; attachments[] = {"Test_Car_Door_1_1"}; };
  class Test_Hidden: Clothing { scope = 0; };
};
class CfgWeapons { class Rifle_Base; class Test_AK: Rifle_Base { scope = 2; displayName = "AK de prueba"; }; };
`;

test('lee items de un PBO con config.cpp', () => {
  const r = P.itemsFromPbo(makePbo({ 'config.cpp': CONFIG }), 'TestMod.pbo');
  const names = r.items.map(i => i.name).sort();
  assert.deepStrictEqual(names, ['Test_AK', 'Test_Car', 'Test_Hoodie']);
  assert.strictEqual(r.prefix, 'TestMod');
});

test('no se queda pegado ni revienta con PBO dañados', () => {
  const good = Buffer.from(makePbo({ 'config.cpp': CONFIG }));
  let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let i = 0; i < 1500; i++) {
    const b = Buffer.from(good);
    if (i % 2) for (let k = 0; k < 15; k++) b[rnd(b.length)] = rnd(256);
    const cut = i % 2 ? b : b.subarray(0, rnd(b.length));
    const t = Date.now();
    try { P.itemsFromPbo(cut.buffer.slice(cut.byteOffset, cut.byteOffset + cut.length), 'x'); } catch (_) { /* error controlado: OK */ }
    assert.ok(Date.now() - t < 2000, 'tardó demasiado en el caso ' + i);
  }
});

test('array mal cerrado en config.cpp no se queda pegado', () => {
  const t = Date.now();
  P.parseConfigCpp('class CfgVehicles { class A { x[] = {1, 2; }; };');
  assert.ok(Date.now() - t < 500);
});

test('adivina bien el tipo por el nombre', () => {
  const T = {
    mymod_offroad_truck: 'vehicle', mymod_offroad_truck_wheel: 'vehiclepart', mymod_truck_door_driver: 'vehiclepart', mymod_truck_hood: 'vehiclepart',
    cessna172n_door_left: 'vehiclepart', mymod_ak74_mag_30rnd: 'magazine', mymod_ak74_black: 'rifle', mymod_hoodie_red: 'clothing',
    vanilla_cargopants: 'clothing', cargocontainer: 'container', barrel_blue: 'container', crowbar: 'tool', laptop: 'tool', wheelbarrow: 'tool',
    mymod_cannedsoup: 'food', waterbottle: 'food', mymod_baseballcap_red: 'clothing', mymod_platecarrier: 'clothing', mymod_bag_black: 'clothing',
    mymod_ammo_545: 'ammo', ammo_762x39: 'ammo', advanced_bandage: 'medical', mymod_glock19: 'pistol', sea_chest: 'container', powerbar: 'food',
    mymod_tent_large: 'container', outdoorlamp: 'tool', capacitor: 'tool'
  };
  for (const [n, k] of Object.entries(T)) assert.strictEqual(P.classifyChain([n], ''), k, n);
});
