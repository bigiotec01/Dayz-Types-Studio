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

test('json: coma de más y comentarios', () => {
  assert.equal(DIAG.jsonCheck('a.json', '{"a":1}'), null);
  const e = DIAG.jsonCheck('cfggameplay.json', '{\n  "version": 123,\n  "a": [1, 2,],\n}');
  assert.ok(e.line >= 3); assert.match(e.hint, /coma|valores/i);
  assert.match(DIAG.jsonCheck('x.json', '{\n // hola\n "a":1}').hint, /comentarios/);
});

test('log de admin: conexiones, PvP, muertes y bases', () => {
  const adm = [
    'AdminLog started on 2026-12-20 at 10:00:00',
    '10:01:00 | Player "Mony" (id=AAA= pos=<1.0, 2.0, 3.0>) is connected',
    '10:02:00 | Player "Pepe"(id=BBB= pos=<1.0, 2.0, 3.0>) is connected',
    '10:10:00 | Player "Pepe" (DEAD) (id=BBB= pos=<1, 2, 3>) killed by Player "Mony" (id=AAA= pos=<4, 5, 6>) with M4A1 from 120.5 meters',
    '10:11:00 | Player "Mony" (DEAD) (id=AAA= pos=<1, 2, 3>) killed by Player "Juan" (id=CCC= pos=<4, 5, 6>) with SVD from 812.3 meters',
    '10:20:00 | Player "Pepe" (DEAD) (id=BBB= pos=<1, 2, 3>) killed by ZmbM_HermitSkinny_Beige',
    '10:30:00 | Player "Juan" (id=CCC= pos=<1, 2, 3>) dismantled Wall from Fence with Hatchet',
    '10:31:00 | Player "Juan" (id=CCC= pos=<1, 2, 3>) built Wall on Fence with Hammer',
    '10:40:00 | ##### PlayerList log: 3 players',
  ].join('\n');
  const R = DIAG.analyzeAdm(adm);
  assert.equal(R.players.Mony.conn, 1); assert.equal(R.players.Mony.kills, 1); assert.equal(R.players.Mony.deaths, 1);
  assert.equal(R.kills.length, 2); assert.equal(R.suspicious.length, 1); assert.equal(R.suspicious[0].killer, 'Juan');
  assert.equal(R.deaths[0].cause, 'zombi'); assert.equal(R.players.Juan.dismantles, 1); assert.equal(R.players.Juan.builds, 1); assert.equal(R.online, 3);
});

test('loadouts de bots: arma peligrosa, JSON roto y clases sin type', () => {
  const files = {
    'WestLoadout.json': JSON.stringify({ ClassName: '', InventoryAttachments: [{ SlotName: 'Shoulder', Items: [{ ClassName: 'seis_AWM_black', Chance: 0.2 }, { ClassName: 'M4A1', Chance: 1 }] }], InventoryCargo: [{ ClassName: 'RaroInventado', Chance: 1 }] }),
    'Roto.json': '{ "ClassName": "x", }',
  };
  const r = DIAG.loadoutCheck(files, { danger: ['seis_awm_black'], known: n => ['m4a1'].includes(n.toLowerCase()) });
  assert.equal(r.danger.length, 1); assert.match(r.danger[0].path, /InventoryAttachments/); assert.equal(r.danger[0].chance, 0.2);
  assert.equal(r.bad.length, 1); assert.equal(r.bad[0].name, 'Roto.json');
  assert.deepEqual(r.unknown.map(u => u.cls), ['RaroInventado']);
});

test('comparar con vanilla y buscar un item', () => {
  const van = DIAG.typesMap('<types><type name="M4A1"><nominal>2</nominal><min>1</min><lifetime>28800</lifetime><category name="weapons"/><usage name="Military"/><value name="Tier4"/></type><type name="Apple"><nominal>40</nominal><category name="food"/></type></types>');
  const mineT = DIAG.typesMap('<types><type name="M4A1"><nominal>6</nominal><min>1</min><lifetime>28800</lifetime><category name="weapons"/><usage name="Military"/><value name="Tier3"/><value name="Tier4"/></type><type name="LZ_G36"><nominal>2</nominal><category name="weapons"/></type></types>');
  const c = DIAG.compareVanilla(mineT, van);
  assert.equal(c.changed.length, 1); assert.deepEqual(c.changed[0].diffs.map(d => d.f), ['nominal', 'value']);
  assert.equal(c.added[0].name, 'LZ_G36'); assert.equal(c.removed[0].name, 'Apple');
  assert.equal(c.cats.find(x => x.cat === 'weapons').mine, 8);
  const files = { 'cfgeconomycore.xml': '<economycore><ce folder="db"><file name="types_g36.xml" type="types"/><file name="ev.xml" type="events"/></ce></economycore>', 'db/types.xml': '<types><type name="M4A1"><nominal>2</nominal></type></types>', 'db/types_g36.xml': '<types><type name="M4A1"><nominal>6</nominal></type></types>', 'cfgspawnabletypes.xml': '<spawnabletypes><type name="Truck_01_Covered"><cargo chance="0.3"><item name="M4A1" chance="0.5"/></cargo></type></spawnabletypes>', 'db/ev.xml': '<events><event name="StaticX"><nominal>3</nominal><active>1</active><children><child lootmax="0" max="1" type="M4A1"/></children></event></events>' };
  const R = DIAG.findItem('m4a1', files, DIAG.loadOrder(files['cfgeconomycore.xml']));
  assert.equal(R.types.length, 2); assert.equal(R.types[1].rel, 'db/types_g36.xml');
  assert.equal(R.spawn[0].owner, 'Truck_01_Covered'); assert.equal(R.spawn[0].chance, '0.5');
  assert.equal(R.events[0].name, 'StaticX');
});

test('vehículos que no salen: pocas posiciones → bajar cuántos; sin type → avisa', () => {
  const files = {
    'cfgeconomycore.xml': '<economycore><ce folder="db"><file name="av.xml" type="events"/><file name="types_av.xml" type="types"/></ce></economycore>',
    'db/av.xml': '<events>\n\t<event name="VehicleAvionetas">\n\t\t<nominal>3</nominal>\n\t\t<min>3</min>\n\t\t<active>1</active>\n\t\t<children>\n\t\t\t<child max="3" min="1" type="Cessna182S_CAP"/>\n\t\t\t<child max="3" min="1" type="CessnaSinType"/>\n\t\t</children>\n\t</event>\n</events>',
    'db/types_av.xml': '<types><type name="Cessna182S_CAP"><nominal>0</nominal></type></types>',
    'cfgeventspawns.xml': '<eventposdef><event name="VehicleAvionetas"><pos x="1" z="2" a="0"/><pos x="3" z="4" a="0"/></event></eventposdef>',
  };
  const order = DIAG.loadOrder(files['cfgeconomycore.xml']);
  const r = DIAG.vehicleEventCheck('VehicleAvionetas', files, order);
  assert.match(r.msg, /tiene 2 lugar/); assert.match(r.msg, /CessnaSinType no tiene type/);
  const T = Object.assign({}, files); r.fix.run(T);
  assert.match(T['db/av.xml'], /<nominal>2<\/nominal>/); assert.match(T['db/av.xml'], /<min>2<\/min>/);
  const L = DIAG.analyzeLog('12:25:12.872 !!! [CE][VehicleRespawner] (PRIAvionetas) :: Respawning: "VehicleAvionetas" - Failed to spawn the requested amount (0 < 1) within 3 attempts.');
  assert.equal(L.issues[0].group, 'Vehículos que no salen'); assert.ok(L.issues[0].fixVeh);
  assert.match(DIAG.howFor({ group: 'Errores de script', sev: 'err', detail: '' }), /mod/);
  assert.equal(DIAG.loadoutCheck({ a: '{"ClassName":"WEAPON","Items":[{"ClassName":"Nada"}]}' }, { known: () => false }).unknown.map(u => u.cls).join(), 'Nada');
});

test('init.c: lee la ropa de inicio y la cambia sin romper el código', () => {
  const t = fs.readFileSync(path.join(__dirname, 'init_sample.c'), 'utf8');
  const known = n => ['Apple', 'Pear', 'Plum', 'BandageDressing', 'BakedBeansCan', 'BomberJacket_Black', 'Jeans_Black'].includes(n);
  const g = DIAG.initGear(t, known);
  assert.ok(g.found);
  assert.deepEqual(g.items.map(i => i.name), ['BomberJacket_Black', 'Jeans_Black', 'BandageDressing', 'Apple', 'Pear', 'Plum', 'BakedBeansCan']);
  assert.ok(!g.items.some(i => i.name === 'M4A1'), 'lo comentado no cuenta');
  assert.ok(!g.items.find(i => i.name === 'Apple').removable, 'lo de una lista no se quita');
  const jeans = g.items.find(i => i.name === 'Jeans_Black'), pear = g.items.find(i => i.name === 'Pear');
  const out = DIAG.initGearApply(t, g, { rename: { [pear.pos]: 'Orange' }, remove: [jeans.pos], add: ['Canteen'] });
  assert.match(out, /\{"Apple", "Orange", "Plum"\}/);
  assert.match(out, /^\/\/\t\tplayer\.GetInventory\(\)\.CreateInInventory\("Jeans_Black"\);/m);
  assert.match(out, /player\.GetInventory\(\)\.CreateInInventory\("Canteen"\); \/\/ DayZ Types Studio\n\t\}/);
  const g2 = DIAG.initGear(out, known);
  assert.equal(g2.items.filter(i => i.name === 'Jeans_Black').length, 0);
  assert.equal((out.match(/\{/g) || []).length, (out.match(/\}/g) || []).length);
});

test('dónde sale: cruza mapgroupproto con mapgrouppos y respeta zona, categoría y tier', () => {
  const proto = `<prototype><group name="Land_Mil_Barracks1" lootmax="10"><usage name="Military"/><container name="lootFloor"><category name="weapons"/><category name="clothes"/><tag name="floor"/></container></group>
  <group name="Land_House_1W01" lootmax="5"><usage name="Town"/><container name="lootFloor"><category name="food"/></container></group>
  <group name="Land_Mil_Tent"><usage name="Military"/><container name="lootFloor" lootmax="0"><category name="weapons"/></container></group></prototype>`;
  const mgp = `<map><group name="Land_Mil_Barracks1" pos="4500 300 10300" rpy="0 0 0" a="0"/><group name="Land_Mil_Barracks1" pos="12000 10 2000" a="0"/><group name="Land_House_1W01" pos="3000 10 2000"/><group name="Land_Mil_Tent" pos="4600 300 10300"/></map>`;
  const tierAt = (x, z) => (z > 8000 ? 4 : 1);
  const g36 = { usage: ['Military'], category: 'weapons', value: ['Tier4'] };
  const r = DIAG.whereSpawns(g36, proto, mgp, tierAt);
  assert.equal(r.points.length, 1); assert.equal(r.points[0].x, 4500); assert.equal(r.perGroup.Land_Mil_Barracks1, 1);
  assert.equal(DIAG.whereSpawns({ usage: ['Military'], category: 'weapons', value: [] }, proto, mgp, tierAt).points.length, 2);
  assert.match(DIAG.whereSpawns({ usage: ['ContaminatedArea'], category: 'weapons', value: ['Tier4'] }, proto, mgp, tierAt).why, /ningún edificio/);
  assert.equal(DIAG.whereSpawns({ usage: ['Military'], category: 'food' }, proto, mgp, tierAt).points.length, 0);
});

test('piezas de vehículos: lee y cambia el % de batería, bujía y llantas sin tocar lo demás', () => {
  const sp = `<spawnabletypes>
	<type name="CivilianSedan">
		<attachments chance="1.00"><item name="CivSedanWheel" chance="1.00" /></attachments>
		<attachments chance="1.00"><item name="CivSedanWheel" chance="1.00" /></attachments>
		<attachments chance="0.70"><item name="CarBattery" chance="1.00" /></attachments>
		<attachments chance="1.00"><item name="SparkPlug" chance="0.50" /></attachments>
		<attachments chance="0.80"><item name="CivSedanDoors_Driver" chance="0.50" /><item name="CivSedanDoors_Driver_Black" chance="0.50" /></attachments>
	</type>
	<type name="AKM"><attachments chance="0.3"><item name="AK_WoodBttstck" chance="1"/></attachments></type>
</spawnabletypes>`;
  const V = DIAG.vehicleSpawnables({ 'cfgspawnabletypes.xml': sp }, { spawnabletypes: ['cfgspawnabletypes.xml'] }, []);
  assert.equal(V.length, 1); assert.equal(V[0].name, 'CivilianSedan');
  const pct = k => V[0].groups.filter(g => g.kind === k).map(DIAG.groupPct);
  assert.deepEqual(pct('wheel'), [100, 100]); assert.deepEqual(pct('battery'), [70]); assert.deepEqual(pct('plug'), [50]); assert.deepEqual(pct('door'), [80]);
  const nb = DIAG.setVehicleParts(V[0].block, { battery: 30, plug: 25 }, { min: 0.2, max: 0.6 });
  assert.match(nb, /<attachments chance="0\.30"><item name="CarBattery" chance="1\.00" \/>/);
  assert.match(nb, /<attachments chance="0\.25"><item name="SparkPlug" chance="1\.00" \/>/);
  assert.match(nb, /<attachments chance="1\.00"><item name="CivSedanWheel"/);
  assert.match(nb, /<attachments chance="0\.80"><item name="CivSedanDoors_Driver" chance="0\.50"/);
  assert.match(nb, /<type name="CivilianSedan">\s*<damage min="0\.20" max="0\.60"\/>/);
});
