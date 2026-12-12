const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { DOMParser } = require('@xmldom/xmldom');

// diag.js es código del navegador: se carga con un window falso
const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../app/diag.js'), 'utf8'), { window: win, DOMParser, console });
const DIAG = win.DIAG;

const PROTO = `<prototype><group name="Land_Mil_Barracks1"><usage name="Military"/><container name="lootFloor"><category name="weapons"/><tag name="floor"/></container></group>
<group name="Land_Shed"><usage name="Farm"/><container name="lootFloor"><category name="tools"/><tag name="floor"/></container></group></prototype>`;

test('zona contaminada con tier: no sale nunca, se arregla quitando el tier', () => {
  const r = DIAG.spawnRisk({ name: 'LZ_G36', nominal: 2, category: 'weapons', usage: ['ContaminatedArea'], value: ['Tier4'], tag: [] }, {});
  assert.equal(r[0].sev, 'err');
  assert.equal(r[0].fixes[0].id, 'novalue');
  const t = { usage: ['ContaminatedArea'], value: ['Tier4'], category: 'weapons' };
  DIAG.applyRiskFix(t, 'novalue');
  assert.deepEqual(t.value, []);
  assert.equal(DIAG.spawnRisk(Object.assign({ nominal: 2 }, t), {}).filter(x => x.sev === 'err').length, 0);
});

test('como en vanilla (M4A1 contaminado sin tier) no da error', () => {
  assert.equal(DIAG.spawnRisk({ name: 'M4A1', nominal: 1, category: 'weapons', usage: ['ContaminatedArea'], value: [], tag: [] }, {}).length, 0);
});

test('nominal 0 no se revisa', () => {
  assert.equal(DIAG.spawnRisk({ nominal: 0, usage: ['ContaminatedArea'], value: ['Tier4'] }, {}).length, 0);
});

test('con mapgroupproto: categoría que ningún edificio acepta y zona sin edificios', () => {
  const proto = DIAG.protoSummary(PROTO);
  assert.equal(proto.groups, 2);
  const a = DIAG.spawnRisk({ nominal: 3, category: 'weapons', usage: ['Farm'], value: [], tag: [] }, { proto });
  assert.equal(a[0].sev, 'err'); assert.match(a[0].msg, /categoría/);
  const b = DIAG.spawnRisk({ nominal: 3, category: 'weapons', usage: ['Police'], value: [], tag: [] }, { proto });
  assert.equal(b[0].sev, 'err'); assert.match(b[0].msg, /Policía/);
  const c = DIAG.spawnRisk({ nominal: 3, category: 'weapons', usage: ['Military'], value: ['Tier4'], tag: ['shelves'] }, { proto });
  assert.match(c[0].msg, /tag/);
  assert.equal(DIAG.spawnRisk({ nominal: 3, category: 'weapons', usage: ['Military'], value: ['Tier4'], tag: [] }, { proto }).length, 0);
});

test('costa en Tier4 en Chernarus', () => {
  assert.equal(DIAG.spawnRisk({ nominal: 3, usage: ['Coast'], value: ['Tier4'] }, { map: 'chernarus' })[0].sev, 'err');
});

test('logs: search overtime + XMLEditor 0 lugares + arma rota de LBmaster', () => {
  const log = [
    ' 9:57:57.930 [CE][LootRespawner] (PRIDummy) :: Item [0] causing search overtime: "Mag_G36_30Rnd"',
    ' 9:57:59.32  [CE][LootRespawner] (PRIDummy) :: Item [1] causing search overtime: "LZ_G36"',
    ' 9:58:52.11  [CE][LootRespawner] (PRIDummy) :: Item [1] causing search overtime: "LZ_G36"',
    "10:24:09.954 SCRIPT       : string line = '[XMLEditor][Dist] type=LZ_G36 af=1 b=0 bt=0 bp=0 bc=0 eo=0 ec=0 iz=0 cl=0 cc=0 dp=0 cp=0 nom0=0 ign=0 dl=0'",
    "10:24:15.870 SCRIPT       : string line = '[XMLEditor][Dist] type=Mag_G36_30Rnd af=1 b=125 bt=48 bp=1764 bc=39 eo=16 ec=0 iz=0 cl=0 cc=0 dp=0 cp=1 nom0=0 ign=0 dl=0'",
    '09:55:57 [FATAL] [Core] Broken Weapon Config found! seis_AWM has ammo in the chamberableFrom list in the config.cpp, which does not exist. Spawning this weapon with a mag will crash the server!',
  ].join('\n');
  const r = DIAG.analyzeLog(log);
  const g36 = r.issues.find(i => i.name === 'LZ_G36');
  assert.equal(g36.sev, 'err'); assert.equal(g36.count, 2); assert.ok(g36.fixSpawn); assert.match(g36.title, /0 lugares/);
  const mag = r.issues.find(i => i.name === 'Mag_G36_30Rnd');
  assert.equal(mag.sev, 'warn'); assert.match(mag.detail, /125 edificio/);
  const awm = r.issues.find(i => i.name === 'seis_AWM');
  assert.equal(awm.sev, 'err'); assert.ok(awm.fixZero);
});

test('arreglo en texto: quitar tiers / agregar Militar / nominal 0', () => {
  const files = { 'db/types_g36.xml': `<types>\n\t<type name="LZ_G36">\n\t\t<nominal>2</nominal>\n\t\t<min>1</min>\n\t\t<category name="weapons"/>\n\t\t<usage name="ContaminatedArea"/>\n\t\t<value name="Tier4"/>\n\t</type>\n</types>\n`, 'cfgeconomycore.xml': '<economycore><ce folder="db"><file name="types_g36.xml" type="types"/></ce></economycore>' };
  const order = DIAG.loadOrder(files['cfgeconomycore.xml']);
  const f = DIAG.typeSpawnFix('LZ_G36', files, order, {});
  assert.equal(f.pick, 'novalue');
  let T = Object.assign({}, files); f.run(T, 'novalue');
  assert.doesNotMatch(T['db/types_g36.xml'], /<value/); assert.match(T['db/types_g36.xml'], /ContaminatedArea/);
  T = Object.assign({}, files); f.run(T, 'addmil');
  assert.match(T['db/types_g36.xml'], /<usage name="ContaminatedArea"\/>\n\t\t<usage name="Military"\/>/);
  assert.match(T['db/types_g36.xml'], /<value name="Tier3"\/>/);
  T = Object.assign({}, files); f.run(T, 'nominal0');
  assert.match(T['db/types_g36.xml'], /<nominal>0<\/nominal>/);
  for (const x of Object.values(T)) assert.ok(new DOMParser().parseFromString(x, 'text/xml'));
});

test('lootmax: SupplyBox pide 8 y caben 4 (vanilla), se arregla en events.xml', () => {
  const proto = `<prototype><defaults><default name="container" lootmax="4" /></defaults>
<group name="StaticObj_Misc_SupplyBox1_DE" lootmax="8"><usage name="Military"/><container name="lootFloor"><category name="food"/></container></group>
<group name="Wreck_UH1Y"><container name="a" lootmax="10"/><container name="b" lootmax="5"/></group></prototype>`;
  const caps = DIAG.protoCaps(proto);
  assert.equal(caps['staticobj_misc_supplybox1_de'], 4); assert.equal(caps['wreck_uh1y'], 15);
  const files = { 'cfgeconomycore.xml': '<economycore></economycore>', 'db/events.xml': `<events>\n\t<event name="StaticAirplaneCrate">\n\t\t<nominal>9</nominal>\n\t\t<children>\n\t\t\t<child lootmax="8" lootmin="4" max="0" min="0" type="StaticObj_Misc_SupplyBox1_DE"/>\n\t\t</children>\n\t</event>\n\t<event name="StaticHeliCrash">\n\t\t<children>\n\t\t\t<child lootmax="15" lootmin="10" max="3" min="1" type="Wreck_UH1Y"/>\n\t\t</children>\n\t</event>\n</events>\n` };
  const order = DIAG.loadOrder(files['cfgeconomycore.xml']);
  const iss = DIAG.eventLootIssues(files, order, caps);
  assert.equal(iss.length, 1); assert.equal(iss[0].want, 8); assert.equal(iss[0].cap, 4);
  const f = DIAG.eventLootFix('StaticAirplaneCrate', 'StaticObj_Misc_SupplyBox1_DE', 4, files, order);
  const T = Object.assign({}, files); const ch = f.run(T);
  assert.match(T['db/events.xml'], /<child lootmax="4" lootmin="2" max="0" min="0" type="StaticObj_Misc_SupplyBox1_DE"\/>/);
  assert.match(T['db/events.xml'], /lootmax="15" lootmin="10"/);
  assert.equal(ch.length, 1);
  assert.equal(DIAG.eventLootFix('StaticAirplaneCrate', 'StaticObj_Misc_SupplyBox1_DE', 4, T, order), null); // ya arreglado
  const r = DIAG.analyzeLog('[CE][SpawnRandomLoot] (StaticAirplaneCrate) :: Type: StaticObj_Misc_SupplyBox1_DE :: !!! Sum of container LootMax is lower than event child LootMax (4 < 8)\n[CE][SpawnRandomLoot] (StaticAirplaneCrate) :: Type: StaticObj_Misc_SupplyBox1_DE :: !!! Wanting to spawn more loot than possible (7 > 4)');
  const i = r.issues.filter(x => x.fixLoot);
  assert.equal(i.length, 1); assert.equal(i[0].count, 2); assert.deepEqual(i[0].data, { ev: 'StaticAirplaneCrate', child: 'StaticObj_Misc_SupplyBox1_DE', cap: 4 });
});
