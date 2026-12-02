/* DayZ Types Studio - datos de referencia y motor de sugerencias */
(function (root) {
  'use strict';

  const CATEGORIES = ['weapons', 'clothes', 'containers', 'food', 'tools', 'explosives', 'books', 'lootdispatch'];
  const USAGES = ['Military', 'Police', 'Medic', 'Firefighter', 'Industrial', 'Farm', 'Coast', 'Town', 'Village', 'Hunting', 'Office', 'School', 'Prison', 'Lunapark', 'SeasonalEvent', 'ContaminatedArea', 'Historical'];
  const VALUES = ['Tier1', 'Tier2', 'Tier3', 'Tier4', 'Unique'];
  const TAGS = ['floor', 'shelves', 'ground'];
  const FLAGS = ['count_in_cargo', 'count_in_hoarder', 'count_in_map', 'count_in_player', 'crafted', 'deloot'];

  const USAGE_ES = {
    Military: 'Militar', Police: 'Policía', Medic: 'Médico', Firefighter: 'Bomberos', Industrial: 'Industrial',
    Farm: 'Granja', Coast: 'Costa', Town: 'Ciudad', Village: 'Pueblo', Hunting: 'Caza', Office: 'Oficina',
    School: 'Escuela', Prison: 'Prisión', Lunapark: 'Parque', SeasonalEvent: 'Evento temporada',
    ContaminatedArea: 'Zona contaminada', Historical: 'Histórico'
  };

  const KIND_ES = {
    rifle: 'Rifle', pistol: 'Pistola', launcher: 'Lanzador', magazine: 'Cargador', ammo: 'Munición',
    optic: 'Mira', weaponattachment: 'Accesorio arma', clothing: 'Ropa', food: 'Comida/Bebida',
    container: 'Contenedor/Tienda', explosive: 'Explosivo', medical: 'Médico', vehicle: 'Vehículo',
    vehiclepart: 'Pieza vehículo', tool: 'Herramienta/Otro'
  };

  const LIFETIMES = [
    [600, '10 min'], [1800, '30 min'], [3600, '1 hora'], [7200, '2 horas'], [14400, '4 horas'],
    [28800, '8 horas'], [86400, '1 día'], [259200, '3 días'], [604800, '7 días'],
    [1209600, '14 días'], [2592000, '30 días'], [3888000, '45 días']
  ];

  // Ítems vanilla por slot, para sugerir accesorios en cfgspawnabletypes
  const SLOT_ITEMS = {
    weaponopticsm4: ['M68Optic', 'M4_T3NRDSOptic', 'ReflexOptic', 'ACOGOptic'],
    weaponoptics: ['M68Optic', 'M4_T3NRDSOptic', 'ReflexOptic', 'ACOGOptic', 'KashtanOptic'],
    weaponopticsak: ['PSO1Optic', 'KobraOptic', 'KashtanOptic'],
    weaponbuttstockm4: ['M4_OEBttstck', 'M4_MPBttstck', 'M4_CQBBttstck'],
    weaponhandguardm4: ['M4_PlasticHndgrd', 'M4_RISHndgrd', 'M4_MPHndgrd'],
    weaponmuzzlem4: ['M4_Suppressor'],
    weaponbuttstockak: ['AK_WoodBttstck', 'AK_FoldingBttstck', 'AK_PlasticBttstck'],
    weaponhandguardak: ['AK_WoodHndgrd', 'AK_RailHndgrd', 'AK_PlasticHndgrd'],
    weaponmuzzleak: ['AK_Suppressor'],
    weaponmuzzlemp5: ['MP5_Compensator'],
    weaponflashlight: ['UniversalLight'],
    pistolflashlight: ['TLRLight'],
    pistolmuzzle: ['PistolSuppressor'],
    weaponbayonet: ['M9A1_Bayonet'],
    weaponbayonetak: ['AK_Bayonet']
  };

  const MAIN_SLOTS = /buttstock|handguard/; // estas casi siempre vienen puestas

  const VANILLA_VEHICLES = [
    'CivilianSedan', 'OffroadHatchback', 'Hatchback_02', 'Sedan_02', 'Truck_01_Covered', 'Offroad_02', 'Boat_01_Orange'
  ];

  const PERSIST_GROUPS = [
    { id: 'tents', label: 'Tiendas de campaña', names: ['TentMedium', 'LargeTent', 'CarTent', 'PartyTent', 'MediumTent'], def: 3888000 },
    { id: 'storage', label: 'Barriles y cajas', names: ['Barrel_Blue', 'Barrel_Green', 'Barrel_Red', 'Barrel_Yellow', 'SeaChest', 'WoodenCrate'], def: 3888000 },
    { id: 'base', label: 'Construcción de base', names: ['Fence', 'Watchtower', 'TerritoryFlag', 'ShelterFabric', 'ShelterLeather', 'ShelterStick', 'FenceKit', 'WatchtowerKit'], def: 3888000 },
    { id: 'stash', label: 'Escondites (stash)', names: ['UndergroundStash'], def: 3888000 }
  ];

  const GLOBALS = [
    ['AnimalMaxCount', 0, 200, 'Máximo de animales en el mapa'],
    ['CleanupAvoidance', 0, 100, 'Distancia (m) a jugadores donde no se limpian objetos'],
    ['CleanupLifetimeDeadAnimal', 0, 1200, 'Segundos que dura un animal muerto'],
    ['CleanupLifetimeDeadInfected', 0, 330, 'Segundos que dura un zombie muerto'],
    ['CleanupLifetimeDeadPlayer', 0, 3600, 'Segundos que dura el cuerpo de un jugador'],
    ['CleanupLifetimeDefault', 0, 45, 'Vida por defecto de objetos sin lifetime'],
    ['CleanupLifetimeLimit', 0, 50, 'Objetos que se limpian por ciclo'],
    ['CleanupLifetimeRuined', 0, 330, 'Segundos que dura un objeto arruinado'],
    ['FlagRefreshFrequency', 0, 432000, 'Cada cuánto hay que refrescar la bandera (seg). 432000 = 5 días'],
    ['FlagRefreshMaxDuration', 0, 3456000, 'Duración máxima de la bandera (seg). 3456000 = 40 días'],
    ['FoodDecay', 0, 1, 'Comida se pudre (1 sí / 0 no)'],
    ['IdleModeCountdown', 0, 60, 'Segundos sin jugadores antes del modo inactivo'],
    ['IdleModeStartup', 0, 1, 'Iniciar en modo inactivo'],
    ['InitialSpawn', 0, 100, '% del loot que aparece al iniciar'],
    ['LootDamageMax', 1, 0.82, 'Daño máximo del loot (0 a 1)'],
    ['LootDamageMin', 1, 0.0, 'Daño mínimo del loot (0 a 1)'],
    ['LootProxyPlacement', 0, 1, 'Colocar loot en proxies de edificios'],
    ['LootSpawnAvoidance', 0, 100, 'Distancia (m) a jugadores donde no reaparece loot'],
    ['RespawnAttempt', 0, 2, 'Intentos de respawn por ciclo'],
    ['RespawnLimit', 0, 20, 'Límite de respawns por ciclo'],
    ['RespawnTypes', 0, 12, 'Tipos distintos que reaparecen por ciclo'],
    ['RestartSpawn', 0, 0, 'Re-spawnear loot al reiniciar'],
    ['SpawnInitial', 0, 1200, 'Objetos iniciales por ciclo'],
    ['TimeHopping', 0, 60, 'Penalización (seg) por saltar de servidor'],
    ['TimeLogin', 0, 15, 'Segundos de espera al entrar'],
    ['TimeLogout', 0, 15, 'Segundos de espera al salir'],
    ['TimePenalty', 0, 20, 'Penalización extra al salir en combate'],
    ['WorldWetTempUpdate', 0, 1, 'Actualizar humedad/temperatura de objetos'],
    ['ZombieMaxCount', 0, 1000, 'Máximo de zombies en el mapa'],
    ['ZoneSpawnDist', 0, 300, 'Distancia de spawn de zonas dinámicas']
  ];

  // ----- Mapa de Chernarus (aproximado, coordenadas del juego 0..15360) -----
  const CHERNARUS_LAND = [
    [0, 15360], [14500, 15360], [14200, 13500], [13800, 12600], [13300, 10500], [13100, 9300], [13700, 7800],
    [13600, 6000], [13500, 4500], [12400, 3600], [11000, 2600], [10000, 1900], [8000, 2000], [6800, 2200],
    [5000, 1800], [3500, 1900], [2000, 1800], [0, 1500]
  ];
  const CHERNARUS_TOWNS = [
    ['Chernogorsk', 6700, 2500], ['Elektrozavodsk', 10300, 2200], ['Balota', 4500, 2400], ['Kamenka', 1900, 2200],
    ['Solnichniy', 13300, 6200], ['Berezino', 12700, 9500], ['Zelenogorsk', 2700, 5200], ['Stary Sobor', 6100, 7700],
    ['Vybor', 3800, 8900], ['NWAF', 4600, 10200], ['Severograd', 8000, 12700], ['Tisy', 1600, 14000],
    ['Novodmitrovsk', 11400, 14300], ['Krasnostav', 11200, 12300], ['Gorka', 9500, 8800], ['Green Mtn', 3700, 6000],
    ['Polana', 10700, 8000], ['Troitskoe', 7900, 14600]
  ];
  const T4 = [[4600, 10200, 1500], [1600, 14000, 1200], [7900, 14600, 900]];
  function tierAt(x, z) {
    for (const [cx, cz, r] of T4) if (Math.hypot(x - cx, z - cz) < r) return 4;
    if (z > 11000 || (x < 5000 && z > 8000)) return 3;
    if (z < 4200 || (x > 12000 && z < 10500)) return 1;
    return 2;
  }

  function baseType() {
    return {
      nominal: 5, lifetime: 28800, restock: 0, min: 2, quantmin: -1, quantmax: -1, cost: 100,
      flags: { count_in_cargo: 0, count_in_hoarder: 0, count_in_map: 1, count_in_player: 0, crafted: 0, deloot: 0 },
      category: 'tools', usage: [], value: [], tag: []
    };
  }

  // Devuelve { type, notes[] }
  function suggestType(item) {
    const t = baseType();
    const n = (item.name + ' ' + (item.chain || []).join(' ')).toLowerCase();
    const notes = [];
    const set = (o) => Object.assign(t, o);
    switch (item.kind) {
      case 'rifle':
        set({ nominal: 4, min: 2, category: 'weapons', usage: ['Military'], value: ['Tier3', 'Tier4'] });
        if (/(svd|vss|m14|scout|sniper|dmr|ssg|vsd|awm|m200|barrett)/.test(n)) {
          set({ nominal: 2, min: 1, value: ['Tier4'] });
          notes.push('Parece francotirador: poca cantidad y solo Tier4.');
        } else if (/(mosin|cz527|cz550|winchester|blaze|repeater|sks|izh|b95|crossbow)/.test(n)) {
          set({ nominal: 6, min: 3, usage: ['Hunting', 'Village'], value: ['Tier2', 'Tier3'] });
          notes.push('Parece arma de caza: zonas de caza y pueblos, Tier2-3.');
        } else if (/(mp5|ump|pp19|cz61|smg|vector)/.test(n)) {
          set({ nominal: 5, min: 3, usage: ['Police', 'Military'], value: ['Tier2', 'Tier3'] });
          notes.push('Parece subfusil: policía y militar, Tier2-3.');
        } else if (/(mp133|saiga|shotgun|izh43|doublebarrel)/.test(n)) {
          set({ nominal: 6, min: 3, usage: ['Police', 'Hunting', 'Village'], value: ['Tier1', 'Tier2', 'Tier3'] });
        } else notes.push('Rifle de asalto: militar Tier3-4. Para un server PvP puedes subir nominal a 6-8.');
        break;
      case 'pistol':
        set({ nominal: 8, min: 4, category: 'weapons', usage: ['Police', 'Military', 'Town'], value: ['Tier1', 'Tier2', 'Tier3'] });
        if (/(deagle|magnum)/.test(n)) set({ nominal: 3, min: 1, value: ['Tier3', 'Tier4'] });
        break;
      case 'launcher':
        set({ nominal: 1, min: 0, category: 'weapons', usage: ['Military'], value: ['Tier4'] });
        notes.push('Arma muy fuerte: 1 en el mapa como máximo.');
        break;
      case 'magazine':
        set({ nominal: 12, min: 6, category: 'weapons', usage: ['Military'], value: ['Tier2', 'Tier3', 'Tier4'] });
        if (/(drum|cmag|60rnd|75rnd|100rnd)/.test(n)) set({ nominal: 4, min: 2, value: ['Tier4'] });
        if (/(glock|fnx|cz75|1911|makarov|mkii|deagle|pistol)/.test(n)) set({ usage: ['Police', 'Military', 'Town'], value: ['Tier1', 'Tier2', 'Tier3'] });
        break;
      case 'ammo':
        set({ nominal: 15, min: 8, quantmin: 30, quantmax: 80, category: 'weapons', usage: ['Military', 'Police'], value: ['Tier2', 'Tier3', 'Tier4'] });
        if (/(ammobox|box)/.test(n)) set({ nominal: 6, min: 3, quantmin: -1, quantmax: -1 });
        if (/(12ga|22|308win|357|380|9x19|45acp)/.test(n)) set({ usage: ['Police', 'Hunting', 'Town', 'Village'], value: ['Tier1', 'Tier2', 'Tier3'] });
        notes.push('quantmin/quantmax = % de balas en la caja (30-80%).');
        break;
      case 'optic':
        set({ nominal: 6, min: 3, category: 'weapons', usage: ['Military'], value: ['Tier3', 'Tier4'] });
        break;
      case 'weaponattachment':
        set({ nominal: 8, min: 4, category: 'weapons', usage: ['Military'], value: ['Tier2', 'Tier3', 'Tier4'] });
        if (/suppressor/.test(n)) set({ nominal: 3, min: 1, value: ['Tier3', 'Tier4'] });
        break;
      case 'clothing':
        set({ nominal: 10, min: 5, category: 'clothes', usage: ['Town', 'Village'], value: ['Tier1', 'Tier2', 'Tier3'] });
        if (/(tactical|plate|ballistic|ghillie|nbc|gorka|ttsko|bdu|combat|military|helmet|assault|usmc|press|ukassvest|smersh)/.test(n)) {
          set({ nominal: 6, min: 3, usage: ['Military'], value: ['Tier3', 'Tier4'] });
          notes.push('Ropa militar/protección: Tier3-4.');
        }
        if (/(medic|scrubs)/.test(n)) set({ usage: ['Medic'] });
        if (/(police|riot)/.test(n)) set({ usage: ['Police'] });
        if (/(firefighter|fireman)/.test(n)) set({ usage: ['Firefighter'] });
        break;
      case 'food':
        set({ nominal: 12, min: 8, lifetime: 14400, category: 'food', usage: ['Town', 'Village', 'Farm'], value: ['Tier1', 'Tier2', 'Tier3'] });
        if (/(bottle|canteen|water|soda|jug)/.test(n)) { set({ quantmin: 10, quantmax: 80 }); notes.push('Líquido: quantmin/max = % lleno.'); }
        break;
      case 'container':
        set({ nominal: 3, min: 1, lifetime: 3888000, category: 'containers', usage: ['Village', 'Farm', 'Industrial'], value: ['Tier1', 'Tier2', 'Tier3'] });
        t.flags.count_in_hoarder = 1;
        notes.push('Contenedor: lifetime 45 días para que no se borren las cosas guardadas.');
        break;
      case 'explosive':
        set({ nominal: 2, min: 1, category: 'explosives', usage: ['Military'], value: ['Tier4'] });
        break;
      case 'medical':
        set({ nominal: 10, min: 5, category: 'tools', usage: ['Medic', 'Town'], value: ['Tier1', 'Tier2', 'Tier3', 'Tier4'] });
        break;
      case 'vehicle':
        set({ nominal: 0, min: 0, lifetime: 3888000, category: '', usage: [], value: [] });
        t.flags.count_in_map = 1; t.flags.count_in_hoarder = 0;
        notes.push('Los vehículos se spawnean con events.xml, no con nominal. Crea un evento en la pestaña Eventos.');
        break;
      case 'vehiclepart':
        set({ nominal: 2, min: 1, category: 'tools', usage: ['Industrial'], value: ['Tier2', 'Tier3', 'Tier4'] });
        if (/(wheel|battery|sparkplug|glowplug|radiator)/.test(n) && !/(cessna|plane|heli|boat)/.test(n)) set({ nominal: 6, min: 3, usage: ['Industrial', 'Town'], value: ['Tier1', 'Tier2', 'Tier3'] });
        notes.push('Pieza de repuesto: tambien sale puesta en el vehiculo si la agregas en Spawnable (el boton Vehiculo completo lo hace solo).');
        break;
      default:
        set({ nominal: 8, min: 4, category: 'tools', usage: ['Town', 'Village', 'Industrial'], value: ['Tier1', 'Tier2', 'Tier3'] });
    }
    return { type: t, notes };
  }

  // Sugerencia de cfgspawnabletypes
  function suggestSpawnable(item, allItems) {
    const sp = { damageMin: 0.0, damageMax: 0.5, hoarder: false, attachments: [], cargo: [] };
    const k = item.kind;
    if (['rifle', 'pistol', 'launcher'].includes(k)) {
      const mags = (item.magazines || []).filter(m => typeof m === 'string');
      if (mags.length) sp.attachments.push({ chance: 0.3, items: mags.slice(0, 4).map(m => ({ name: m, chance: +(1 / Math.min(mags.length, 4)).toFixed(2) })) });
      for (const slot of (item.attachments || [])) {
        const s = String(slot).toLowerCase();
        let list = (SLOT_ITEMS[s] || []).slice();
        for (const other of Object.values(allItems || {})) {
          if ((other.inventorySlot || []).some(x => String(x).toLowerCase() === s) && !list.includes(other.name)) list.unshift(other.name);
        }
        if (!list.length) continue;
        const ch = MAIN_SLOTS.test(s) ? 1.0 : /optic/.test(s) ? 0.2 : /muzzle/.test(s) ? 0.1 : 0.15;
        list = list.slice(0, 4);
        sp.attachments.push({ chance: ch, items: list.map(nm => ({ name: nm, chance: +(1 / list.length).toFixed(2) })) });
      }
    } else if (k === 'vehicle') {
      sp.damageMax = 0.3;
      for (const slot of (item.attachments || [])) {
        const s = String(slot).toLowerCase();
        const parts = Object.values(allItems || {}).filter(o => (o.inventorySlot || []).some(x => String(x).toLowerCase() === s));
        if (parts.length) sp.attachments.push({ chance: 0.6, items: [{ name: parts[0].name, chance: 1.0 }] });
      }
    } else if (k === 'container') {
      sp.hoarder = true;
    } else if (k === 'clothing') {
      sp.damageMax = 0.6;
    }
    return sp;
  }

  function validate(item, ctx) {
    const w = [];
    const t = item.type;
    if (!t) return w;
    if (t.min > t.nominal) w.push('min es mayor que nominal');
    if (item.kind === 'vehicle') {
      if (t.nominal > 0) w.push('Vehículo con nominal > 0: puede spawnear dentro de edificios. Usa events.xml.');
      if (ctx && item.isNew && !ctx.eventChildren.has(item.name.toLowerCase())) w.push('Vehículo sin evento en events.xml: no va a aparecer.');
      if (t.lifetime < 86400) w.push('Lifetime bajo para vehículo: se borrará pronto.');
    } else {
      if (t.nominal > 0 && !t.usage.length && !t.value.length) w.push('Sin usage ni value: puede no aparecer en el mapa.');
      if (t.nominal > 0 && !t.category) w.push('Sin categoría');
      if (t.lifetime < 600) w.push('Lifetime menor de 10 minutos');
      if (item.kind === 'container' && t.lifetime < 604800) w.push('Contenedor con lifetime bajo: se puede perder el loot guardado.');
      if (t.nominal >= 50) w.push('Nominal muy alto: puede llenar el mapa y afectar rendimiento.');
    }
    if (t.quantmin > t.quantmax) w.push('quantmin mayor que quantmax');
    return w;
  }

  const api = {
    CATEGORIES, USAGES, VALUES, TAGS, FLAGS, USAGE_ES, KIND_ES, LIFETIMES, SLOT_ITEMS, VANILLA_VEHICLES,
    PERSIST_GROUPS, GLOBALS, CHERNARUS_LAND, CHERNARUS_TOWNS, tierAt, baseType, suggestType, suggestSpawnable, validate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DZData = api;
})(this);
