// ── ARMIES — NAVAL (fleets, warships, sea combat) ───────────────────
// Extracted from armies.js (L4 R1, 2026-07) — the naval half of the armies
// system. Loads immediately AFTER armies.js; contributes to the SAME II.armies
// namespace via Object.assign (the ai-battle.js / diplomacy-subjects.js pattern).
// All functions are bare-global declarations, so land code in armies.js keeps
// calling them unchanged. Land-army logic stays in armies.js.

// ── NAVAL (Phase 1): fleets, warship recruitment, fleet upkeep ───────────────
// A "fleet" is just an army positioned on a sea zone whose ships[] holds warship
// records. Warships are sea-only; land units[] ride along as weak marines when the
// army sits on water (see naval-combat.md). Combat itself lands in Phase 2/3.
let _nextShipId = 1;
function syncShipIdCounter() {
  let max = 0;
  const scan = list => (list || []).forEach(s => {
    const n = parseInt(String(s && s.id || '').replace(/^ship_/, ''), 10);
    if (Number.isFinite(n) && n > max) max = n;
  });
  Object.values(G.armies || {}).forEach(a => scan(a && a.ships));   // fleets at sea
  (G.regions || []).forEach(r => scan(r && r.ships));               // docked harbour garrisons
  _nextShipId = max + 1;
}
window.syncShipIdCounter = syncShipIdCounter;

// ── Each people's ships (naval-v2.md §21, NAVAL_NAVIES). A ship's people is its builder's, so a prize keeps theirs; a
// ship with no builder is its owner's. Anyone not one of the seven sails the ships of the people whose hulls they build. ──
function navyOf(owner) {
  owner = owner || II.utils.playerKey();
  if (NAVAL_NAVIES[owner]) return owner;
  const T = NAVAL_NAVY_OF, f = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[owner]) || {};
  return T.factions[owner] || (f.culture && T.cultures[f.culture]) || T.fallback;
}
const navyRules = people => NAVAL_NAVIES[people] || NAVAL_NAVIES[navyOf(people)];
/** A people's words for its ships (data-flavour.js): its class at a tier (Trireme, Oak Ship), and its style (Rams, Oak and sail). */
const shipClassOf = (owner, tier) => II.flavour.t('shipClasses', navyOf(owner))[Math.max(1, Math.min(3, Number(tier) || 1)) - 1];
const navyStyleOf = owner => II.flavour.t('navyStyle', navyOf(owner)) || '';
/** What a people's ships do differently, with its numbers: [{ key, name, glyph, tip }] (NAVAL_TRAIT_INFO). */
function navyTraits(owner) {
  const n = NAVAL_NAVIES[navyOf(owner)], pc = v => Math.round(Math.abs(v - 1) * 100) + ' %', out = [];
  const put = (key, vals) => {
    const T = NAVAL_TRAIT_INFO[key];
    out.push({ key, name: T.name, glyph: T.glyph, tip: T.tip.replace(/\{(\w+)\}/g, (m, k) => vals[k]) });
  };
  if (n.board) put('board', {});
  if (n.sail) put('sail', {});
  else if (n.speed >= 1.05) put('swift', { speed: pc(n.speed), turn: pc(n.turn) });
  else if (n.speed <= 0.92) put('heavy', { speed: pc(n.speed), turn: pc(n.turn) });
  if (n.helm >= 0.2) put('helm', { helm: Math.round(n.helm * 100) + ' %' });
  if (n.range > 1) put('range', { range: pc(n.range) });
  if (n.deck > 1) put('deck', { deck: n.deck });
  if (n.shootFleeing) put('shootFleeing', {});
  if (n.highSides < 1) put('highSides', { highSides: Math.round(n.highSides * 100) + ' %' });
  return out;
}
/** A warship as its people builds it: getWarshipStats with the people's hull, ram, volley, armour, nerve and marines, and its name. */
function warshipStatsFor(type, tier, owner) {
  const b = getWarshipStats(type, tier), people = navyOf(owner), n = NAVAL_NAVIES[people];
  // yours at the price a bundle sets (a historical event's shipwrights: warshipCostMult)
  const m = II.utils.isPlayerKey(owner) && window.politics && politics.activeModifiers ? politics.activeModifiers().warshipCostMult : 1;
  if (m && m !== 1 && b.cost) b.cost = Math.round(b.cost * m);
  return Object.assign(b, {
    people, className: shipClassOf(people, b.tier), name: NAVAL_TYPE_LABEL[b.type] + ' ' + shipClassOf(people, b.tier), hull: Math.round(b.hull * n.hull), ram: Math.round(b.ram * n.ram), volley: Math.round(b.volley * n.volley * (b.type === 'assault' ? n.deck || 1 : 1)),
    hullArmour: Math.min(70, b.hullArmour + n.armour), morale: Math.round(b.morale * n.nerve), marines: Math.round(b.marines * n.marines),
  });
}
/** A hired ship's squadron (NAVAL_SQUADRONS, naval-v2.md §23), or null. */
const squadronOf = sh => (sh && sh.band && typeof NAVAL_SQUADRONS !== 'undefined' && NAVAL_SQUADRONS.find(q => q.id === sh.band)) || null;
/** A ship as its people built it, and a hired one with its squadron's edge: its numbers ×, and `edge` (speed, helm, range) for
 *  the battle (battle-sea-sim.js _ship). */
function shipStatsFor(sh, owner) {
  const b = warshipStatsFor(sh.type, sh.tier, (sh && sh.builder) || owner), q = squadronOf(sh);
  if (!q) return b;
  const e = q.edge || {};
  ['hull', 'ram', 'volley', 'marines'].forEach(k => { if (e[k]) b[k] = Math.round(b[k] * e[k]); });
  return Object.assign(b, { edge: { speed: e.speed || 1, helm: e.helm || 0, range: e.range || 1 }, squadron: q.id });
}
/** A ship's hull out of its people's whole (an old save, or a table refitted): what it had left, kept as a share. */
function fitShipHull(sh, owner) {
  if (!sh) return;
  const full = shipStatsFor(sh, owner).hull;
  if (sh.maxHp === full) return;
  if (sh.hp != null && sh.maxHp) sh.hp = Math.max(1, Math.round(sh.hp / sh.maxHp * full));
  sh.maxHp = full;
}
function fitShipHulls() {
  Object.values(G.armies || {}).forEach(a => (a && Array.isArray(a.ships) ? a.ships : []).forEach(sh => fitShipHull(sh, a.faction)));
  (G.regions || []).forEach(r => (r && Array.isArray(r.ships) ? r.ships : []).forEach(sh => fitShipHull(sh, r.owner)));
}
/** Ships changing hands whole (a town taken, a people joining): each keeps its builder's people. */
function handOverShips(ships, from, to) {
  (ships || []).forEach(sh => { if (!sh) return; if (!sh.builder) sh.builder = from; if (sh.builder === to) delete sh.builder; });
}
II.navies = { of: navyOf, rules: navyRules, stats: warshipStatsFor, shipStats: shipStatsFor, squadronOf, fit: fitShipHull, fitAll: fitShipHulls, handOver: handOverShips,
  className: shipClassOf, style: navyStyleOf, traits: navyTraits };

/** Dock ships in a harbour garrison with no gold cost and no build-quota use —
 *  for seeding a starting squadron. Deliberately routes through warshipStatsFor()
 *  and _nextShipId, exactly as buildWarship() does, so a seeded ship is identical
 *  to a built one (hull, name and tier all follow the Harbor level and the owner). */
function seedHarbourShips(region, counts) {
  if (!region || !counts) return 0;
  if (!Array.isArray(region.ships)) region.ships = [];
  const lvl = Math.max(1, (typeof buildingLevel === 'function') ? buildingLevel(region, 'harbor') : 1);
  let made = 0;
  ['assault', 'missile'].forEach(ty => {
    for (let i = 0; i < (counts[ty] || 0); i++) {
      const node = warshipStatsFor(ty, lvl, region.owner);
      region.ships.push({
        id: 'ship_' + (_nextShipId++), type: ty, tier: node.tier,
        hp: node.hull, maxHp: node.hull, name: node.name,
      });
      made++;
    }
  });
  return made;
}
window.seedHarbourShips = seedHarbourShips;

/** True when an army's land troops are currently at sea (carried as marines). */
function armyIsEmbarked(army) {
  if (!army) return false;
  const sea = (typeof isSeaZone === 'function') && isSeaZone(army.locationId);
  return !!sea && Array.isArray(army.units) && army.units.length > 0;
}
window.armyIsEmbarked = armyIsEmbarked;

/** Count of warships in an army's fleet. */
function fleetShipCount(army) { return army && Array.isArray(army.ships) ? army.ships.length : 0; }
window.fleetShipCount = fleetShipCount;

/** A fleet carries warships (true sea combatants), distinct from a mere embarked army. */
function armyHasFleet(army) { return fleetShipCount(army) > 0; }
window.armyHasFleet = armyHasFleet;

/** Gold/turn for an army's warships — not subject to the land free-retinue. */
function computeFleetUpkeepGold(army) {
  if (!army || !Array.isArray(army.ships) || !army.ships.length) return 0;
  if (typeof getWarshipStats !== 'function') return 0;
  const mult = (typeof NAVAL_CONSTANTS !== 'undefined' && NAVAL_CONSTANTS.warshipUpkeepMult) || 1;
  return army.ships.reduce((s, sh) => {
    if (sh.band) return s;   // a hired squadron is paid once, when hired
    const node = getWarshipStats(sh.type, sh.tier);
    return s + Math.round((node.upkeep || 0) * mult);
  }, 0);
}
window.computeFleetUpkeepGold = computeFleetUpkeepGold;

/** Gold/turn for an owner's docked warships (each harbour's ships[]): laid up, at
 *  NAVAL_CONSTANTS.dockedUpkeepMult of a fleet's rate — they used to cost nothing. */
function computeDockedUpkeepGold(owner) {
  if (typeof getWarshipStats !== 'function' || typeof G === 'undefined' || !G || !G.regions) return 0;
  const NC = (typeof NAVAL_CONSTANTS !== 'undefined') ? NAVAL_CONSTANTS : {};
  const mult = (NC.warshipUpkeepMult || 1) * (NC.dockedUpkeepMult != null ? NC.dockedUpkeepMult : 1);
  let sum = 0;
  G.regions.forEach(r => {
    if (r && r.owner === owner && Array.isArray(r.ships)) r.ships.forEach(sh => { if (!sh.band) sum += (getWarshipStats(sh.type, sh.tier).upkeep || 0) * mult; });
  });
  return Math.round(sum);
}
window.computeDockedUpkeepGold = computeDockedUpkeepGold;

/**
 * Build a warship at a coastal Harbor city. `type` is 'assault' | 'missile';
 * tier is capped by the city's Harbor level (1→Bireme, 2→Trireme, 3→Quinquereme).
 * The ship joins (or forms) a player fleet on an adjacent sea zone. Returns the
 * fleet army id, or null.
 */
function recruitWarship(regionId, type, tier) {
  const region = R(regionId);
  if (!region) return null;
  if (typeof regionOwnedByPlayer === 'function' && !regionOwnedByPlayer(region)) {
    II.topbar.hint('You can only build ships in your own ports.'); return null;
  }
  const harborLvl = (typeof buildingLevel === 'function') ? buildingLevel(region, 'harbor') : 0;
  if (harborLvl <= 0) { II.topbar.hint(region.name + ' has no ' + II.flavour.building('harbor').name + ' — build one to construct ships.'); return null; }
  if (II.province.buildingRepairing(region, 'harbor')) { II.topbar.hint(region.name + ': the ' + II.flavour.building('harbor').name + ' is under repair this turn.'); return null; }
  if (typeof regionBlockaded === 'function' && regionBlockaded(region)) {
    II.topbar.hint(region.name + ' is blockaded by an enemy fleet — the shipyard is cut off.'); return null;
  }
  // Per-turn shipyard build cap (raised by a Quartermaster admiral homed here).
  if (!G.townShipBuilds) G.townShipBuilds = {};
  const _builtThisTurn = G.townShipBuilds[region.id] || 0;
  const _cap = (typeof harborBuildCap === 'function') ? harborBuildCap(region) : 1;
  if (_builtThisTurn >= _cap) {
    II.topbar.hint(region.name + ' shipyard has built its quota this turn (' + _cap + '). A Quartermaster admiral raises it.'); return null;
  }
  const ty = (type === 'missile') ? 'missile' : 'assault';
  const t = Math.max(1, Math.min(harborLvl, Number(tier) || harborLvl));
  const node = warshipStatsFor(ty, t, II.utils.playerKey());
  const cost = node.cost || 160;
  // actions.spendGold does NOT gate on affordability (it returns undefined), so
  // check the treasury here before spending — mirrors the province recruit cards.
  if ((G.gold || 0) < cost) {
    II.topbar.hint('Need ' + cost + 'g to build ' + II.flavour.article(node.name) + '.'); return null;
  }
  actions.spendGold(cost, 'warship');
  // Built ships DOCK in the harbour garrison (region.ships[]), exactly like recruited
  // troops join the city garrison. An admiral later launches them as a fleet.
  if (!Array.isArray(region.ships)) region.ships = [];
  region.ships.push({ id: 'ship_' + (_nextShipId++), type: ty, tier: t, hp: node.hull, maxHp: node.hull, name: node.name });
  G.townShipBuilds[region.id] = _builtThisTurn + 1;
  log(II.flavour.article(node.name).replace(/^a/, 'A') + ' is built and docks at ' + region.name + ' (' + cost + 'g). Appoint an admiral to put it to sea.', 'go');
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  if (typeof refresh === 'function') refresh();
  return region.id;
}

// ── Ship veterancy (P2c) — XP → rank (1 Green / 2 Veteran / 3 Elite), separate
// from the build tier. Each rank scales hull/ram/volley in battle. ──────────────
function _navalVet() { return (typeof NAVAL_CONSTANTS !== 'undefined' && NAVAL_CONSTANTS.veterancy) || {}; }
function shipVetRank(ship) {
  const v = _navalVet();
  const xp = Math.max(0, (ship && ship.xp) || 0);
  if (xp >= (v.xpToRank3 || 200)) return 3;
  if (xp >= (v.xpToRank2 || 60))  return 2;
  return 1;
}
function shipVetMult(ship) {
  const arr = _navalVet().mult || [1, 1.15, 1.30];
  return arr[shipVetRank(ship) - 1] || 1;
}
/** A surviving ship gains battle XP and may promote a veterancy rank. */
function awardShipXp(ship, won) {
  if (!ship || ship.band) return;   // a hired ship keeps the veterancy it came with

  const v = _navalVet();
  const cap = v.xpCap || 240;
  ship.xp = Math.min(cap, ((ship.xp || 0) + (won ? (v.xpWin || 40) : (v.xpLoss || 16))));
  ship.vet = shipVetRank(ship);
}
window.shipVetRank = shipVetRank;
window.shipVetMult = shipVetMult;
window.awardShipXp = awardShipXp;

/** AI helper (P5): dock a freshly-built warship in a harbour garrison (gold is
 *  handled by the caller). Keeps the ship-id counter inside this module. */
function aiDockWarship(region, type, tier) {
  if (!region || typeof getWarshipStats !== 'function') return null;
  const ty = (type === 'missile') ? 'missile' : 'assault';
  const t = Math.max(1, Math.min(3, Number(tier) || 1));
  const node = warshipStatsFor(ty, t, region.owner);
  if (!Array.isArray(region.ships)) region.ships = [];
  const ship = { id: 'ship_' + (_nextShipId++), type: ty, tier: t, hp: node.hull, maxHp: node.hull, name: node.name };
  region.ships.push(ship);
  return ship;
}
window.aiDockWarship = aiDockWarship;

/** Per-turn warship build cap at a harbour: base 3, +1 if a homed admiral has
 *  Shipwrights (quar_t2a), +1 if one has Naval Arsenal (quar_t3a). */
function harborBuildCap(region) {
  let shipwrights = false, arsenal = false;
  if (region && G.generals) {
    Object.values(G.generals).forEach(g => {
      if (g && g.command === 'sea' && !g.faction && String(g.homeRegionId) === String(region.id)) {
        const sk = g.skills || [];
        if (sk.indexOf('quar_t2a') >= 0) shipwrights = true;
        if (sk.indexOf('quar_t3a') >= 0) arsenal = true;
      }
    });
  }
  return 3 + (shipwrights ? 1 : 0) + (arsenal ? 1 : 0);
}
window.harborBuildCap = harborBuildCap;

/** naval-combat (P4c): a coastal region is BLOCKADED when a hostile fleet (at war
 *  with the owner) sits on an adjacent sea zone — unless a Naval Arsenal admiral
 *  (quar_t3a) homed here resists it. Throttles income + blocks build/launch. */
function regionBlockaded(region) {
  return regionBlockader(region) != null;
}
window.regionBlockaded = regionBlockaded;

/** The faction of the first fleet blockading `region`, or null. */
function regionBlockader(region) {
  const b = regionBlockade(region);
  return b ? b.by : null;
}

/** The first fleet blockading `region` — { by (its faction), zone (the sea it holds) } — or null. */
function regionBlockade(region) {
  return regionBlockades(region)[0] || null;
}
/** Every sea a fleet blockades `region` from, one each — [{ by, zone }]. A region's land can reach seas its town is far
 *  from; the map draws a galley in each (bug list V6: two fleets in two seas showed one). */
function regionBlockades(region) {
  if (!region || !region.owner || typeof adj !== 'function' || typeof isSeaZone !== 'function') return null;
  const seaAdj = adj(region.id).filter(id => isSeaZone(id)).map(String);
  if (!seaAdj.length) return [];
  if (G.generals && Object.values(G.generals).some(g => g && g.command === 'sea' && !g.faction
      && String(g.homeRegionId) === String(region.id) && (g.skills || []).indexOf('quar_t3a') >= 0)) return [];
  const out = [];
  Object.values(G.armies || {}).filter(a => {
    if (!a || !isNavalArmy(a) || !(a.ships && a.ships.length)) return false;
    if (a.faction === region.owner) return false;
    if (seaAdj.indexOf(String(a.locationId)) < 0) return false;
    // Only a fleet AT WAR with the owner blockades — a neutral fleet offshore
    // is just passing through (free sea movement).
    return (typeof diploAtWar === 'function') && diploAtWar(a.faction, region.owner);
  }).forEach(f => {
    if (!out.some(b => b.zone === String(f.locationId))) out.push({ by: f.faction || II.utils.playerKey(), zone: String(f.locationId) });
  });
  return out;
}

/** Ships docked in a harbour garrison that can sail now, split by role; mending: those laid up this turn. */
function harborShipCounts(region) {
  const ships = (region && Array.isArray(region.ships)) ? region.ships : [];
  let assault = 0, missile = 0, mending = 0;
  ships.forEach(s => { if (!s) return; if (shipMending(s)) mending++; else if (s.type === 'missile') missile++; else assault++; });
  return { assault, missile, total: assault + missile, mending };
}
window.harborShipCounts = harborShipCounts;

// The fleets launched a moment ago, by id: the maps have such a one sail out of its harbour (map3d-life.js putOut,
// map-fx-moves.js), as a man just appointed comes out of his town (generals.js arriving).
const _launchedAt = new Map();
const fleetLaunched = id => performance.now() - (_launchedAt.get(String(id)) || -Infinity) < 3000;

/**
 * An admiral puts to sea: pull `assaultN` + `missileN` ships from the harbour
 * garrison (region.ships[]) and form/extend the admiral's fleet on `zone`, one of
 * the seas the harbour borders (the first, if none is given). Mirrors deployArmy
 * taking troops from the city garrison.
 */
function launchFleet(harborRegionId, admiralId, assaultN, missileN, zone) {
  const region = R(harborRegionId);
  if (!region || (typeof regionOwnedByPlayer === 'function' && !regionOwnedByPlayer(region))) return null;
  if (typeof regionBlockaded === 'function' && regionBlockaded(region)) {
    II.topbar.hint(region.name + ' is blockaded — clear the enemy fleet before launching.'); return null;
  }
  const adm = (admiralId && G.generals) ? G.generals[admiralId] : null;
  const ships = Array.isArray(region.ships) ? region.ships : [];
  const seaZones = adj(harborRegionId).filter(id => (typeof isSeaZone === 'function') && isSeaZone(id)).map(String);
  if (!seaZones.length) { II.topbar.hint(region.name + ' does not border open water.'); return null; }
  const zoneId = seaZones.indexOf(String(zone)) >= 0 ? String(zone) : seaZones[0];
  // Take the requested ships (assault first, then missile) out of the garrison.
  const pick = [];
  let na = Math.max(0, assaultN | 0), nm = Math.max(0, missileN | 0);
  ships.forEach(s => {
    if (shipMending(s)) return;                               // laid up this turn: it sails from the next
    if (s.type !== 'missile' && na > 0) { pick.push(s); na--; }
    else if (s.type === 'missile' && nm > 0) { pick.push(s); nm--; }
  });
  if (!pick.length) { II.topbar.hint('Select at least one ship to launch.'); return null; }
  region.ships = ships.filter(s => pick.indexOf(s) < 0);
  // Use the admiral's existing fleet on that zone, else an admiral-less fleet there, else a new one.
  let fleet = (adm && adm.armyId) ? G.armies[adm.armyId] : null;
  if (!fleet || String(fleet.locationId) !== zoneId) {
    fleet = Object.values(G.armies || {}).find(a => a && a.faction === II.utils.playerKey() && isNavalArmy(a)
      && String(a.locationId) === zoneId && (!a.generalId || a.generalId === admiralId)) || null;
  }
  if (!fleet) {
    const id = 'army_' + (_nextArmyId++);
    fleet = G.armies[id] = {
      id, troops: 0, lightInf: 0, cavalry: 0, archers: 0,
      homeRegionId: harborRegionId, locationId: zoneId, generalId: null,
      faction: II.utils.playerKey(), mercHiredThisTurn: false, units: [], ships: [], naval: true,
    };
    fleet._raisedOnTurn = G.turn || 1;
    _launchedAt.set(id, performance.now());
  }
  fleet.naval = true;
  if (!Array.isArray(fleet.ships)) fleet.ships = [];
  pick.forEach(s => fleet.ships.push(s));
  if (adm && !fleet.generalId) { fleet.generalId = adm.id; adm.armyId = fleet.id; }
  if (window.II && II.fog && typeof II.fog.reveal === 'function') II.fog.reveal(zoneId);
  G.selectedArmy = fleet.id;
  log((adm ? adm.name + ' puts to sea from ' : 'A fleet sails from ') + region.name + '.', 'go');
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  if (typeof refresh === 'function') refresh();
  return fleet.id;
}
window.launchFleet = launchFleet;

/** Move one warship between two co-located fleets (the reorganize modal's ship twin). */
function transferShipById(fromId, shipId, toId) {
  const from = G.armies[fromId], to = G.armies[toId];
  if (!from || !to || !isNavalArmy(from) || !isNavalArmy(to)) return false;
  const idx = (from.ships || []).findIndex(s => s && s.id === shipId);
  if (idx < 0) return false;
  const sh = from.ships.splice(idx, 1)[0];
  if (!Array.isArray(to.ships)) to.ships = [];
  to.ships.push(sh);
  return true;
}
window.transferShipById = transferShipById;

/** Disband a fleet: ships return to an adjacent owned harbour garrison (else are
 *  scuttled); the admiral and any passenger generals are freed. Mirrors recallArmy. */
function disbandFleet(fleetId) {
  const fleet = G.armies[fleetId];
  if (!fleet || !isNavalArmy(fleet)) return false;
  if (Array.isArray(fleet.units) && fleet.units.length) {
    II.topbar.hint('Disembark the troops aboard before disbanding the fleet.'); return false;
  }
  const ships = Array.isArray(fleet.ships) ? fleet.ships : [];
  const harborId = adj(fleet.locationId).find(id => {
    const r = R(id);
    return r && (typeof regionOwnedByPlayer === 'function') && regionOwnedByPlayer(r)
      && ((typeof buildingLevel === 'function') ? buildingLevel(r, 'harbor') : 0) > 0;
  });
  if (ships.length && harborId) {
    const reg = R(harborId);
    if (!Array.isArray(reg.ships)) reg.ships = [];
    ships.forEach(s => reg.ships.push(s));
    log(ships.length + ' ship(s) laid up in the harbour at ' + reg.name + '.', 'go');
  } else if (ships.length) {
    log(ships.length + ' ship(s) scuttled — no friendly harbour adjacent.', 'wa');
  }
  const adm = armyGeneral(fleet); if (adm) adm.armyId = null;
  (fleet.passengerGenerals || []).forEach(pid => { const pg = G.generals[pid]; if (pg) pg.armyId = null; });
  if (G.selectedArmy === fleetId) G.selectedArmy = null;
  delete G.armies[fleetId];
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  if (typeof refresh === 'function') refresh();
  return true;
}
window.disbandFleet = disbandFleet;

/** End-turn: every ship laid up in a harbour (built there, or put in by its fleet) is made whole and takes on the
 *  marines it's missing, paid for; those that came in this turn may sail from the next (naval-v2.md §18–19). Nothing
 *  mends at sea: a fleet puts into port for it (putInFleet). Every faction's. */
function repairFleetsAtPort() {
  const short = {};   // owner → its ships in port short of marines
  G.regions.forEach(r => {
    if (!r || !Array.isArray(r.ships)) return;
    r.ships.forEach(sh => {
      delete sh.inPortTurn;
      if (sh.band) return;   // a hired ship is never mended or re-manned (naval-v2.md §23)
      if (sh.maxHp) sh.hp = sh.maxHp;
      if (sh.marines != null) (short[r.owner] = short[r.owner] || []).push(sh);
    });
  });
  Object.keys(short).forEach(owner => _takeOnMarines(owner, short[owner]));
}

/** The towns a fleet can put into from its sea: its owner's, with a Harbor, on that sea, not blockaded. → [region id] */
function fleetPorts(fleet) {
  if (!fleet || !isNavalArmy(fleet) || typeof isSeaZone !== 'function' || !isSeaZone(fleet.locationId)) return [];
  const owner = fleet.faction || II.utils.playerKey();
  return adj(fleet.locationId).map(String).filter(id => {
    const r = R(id);
    return r && !isSeaZone(id) && r.owner === owner && buildingLevel(r, 'harbor') > 0 && !regionBlockaded(r);
  });
}
window.fleetPorts = fleetPorts;

/** A ship laid up this turn, still mending: it sails from the next. */
const shipMending = sh => !!sh && sh.inPortTurn === (G.turn || 1);
window.shipMending = shipMending;

/** A fleet puts into one of its harbours (its move): its ships are laid up there beside any built there, mended at the
 *  end of the turn (their marines taken on, paid for) and free to sail from the next; its admiral waits on the quay (an
 *  AI's goes, as when his fleet is sunk). Troops aboard must land first. → true when it went in. */
function putInFleet(fleetId, portId) {
  const fleet = G.armies[fleetId], r = R(portId);
  if (!fleet || !r || fleetPorts(fleet).indexOf(String(portId)) < 0) return false;
  if (_landFigureTotal(fleet) > 0 || (Array.isArray(fleet.units) && fleet.units.length)) {
    if (II.utils.isPlayerKey(fleet.faction)) II.topbar.hint('Land the troops aboard before putting into ' + r.name + '.');
    return false;
  }
  if (!Array.isArray(r.ships)) r.ships = [];
  (fleet.ships || []).forEach(sh => { sh.inPortTurn = G.turn || 1; r.ships.push(sh); });
  const adm = armyGeneral(fleet);
  if (adm) { adm.armyId = null; adm.homeRegionId = r.id; if (adm.faction) delete G.generals[adm.id]; }
  (fleet.passengerGenerals || []).forEach(pid => { const pg = G.generals && G.generals[pid]; if (pg) pg.armyId = null; });
  delete G.armies[fleetId];
  if (G.selectedArmy === fleetId) G.selectedArmy = null;
  if (II.utils.isPlayerKey(fleet.faction)) log((adm ? adm.name + ' puts into ' : 'The fleet puts into ') + r.name + ': its ships mend this turn and sail from the next.', 'go');
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  if (II.utils.isPlayerKey(fleet.faction) && typeof refresh === 'function') refresh();
  return true;
}
window.putInFleet = putInFleet;

/** An admiral whose fleet is gone waits at a harbour of yours: the one it sailed from if it's still yours, else the
 *  nearest of yours with a Harbor (left where he was if you have none). */
function _homeAdmiral(gen, fleet) {
  if (!gen || gen.faction || !isAdmiral(gen)) return;
  const own = r => r && regionOwnedByPlayer(r) && buildingLevel(r, 'harbor') > 0;
  const from = fleet && R(fleet.homeRegionId);
  if (own(from)) { gen.homeRegionId = from.id; return; }
  const at = R(gen.homeRegionId) || from;
  let best = null, bd = Infinity;
  G.regions.forEach(r => {
    if (!own(r)) return;
    const d = at ? (r.fx - at.fx) ** 2 + (r.fy - at.fy) ** 2 : 0;
    if (d < bd) { bd = d; best = r; }
  });
  if (best) gen.homeRegionId = best.id;
}

/** A ship's marines: the field, or a full company when it has none (every ship built, and every old save's). */
function shipMarines(sh, owner) {
  const full = shipStatsFor(sh, owner).marines;
  return sh.marines != null ? Math.min(full, sh.marines) : full;
}
window.shipMarines = shipMarines;

/** Fill the owner's ships with marines at NAVAL_CONSTANTS.marineGold a man, as far as its treasury goes: the
 *  player's, or an AI's G.aiGold (a people with none keeps no purse and pays nothing). */
function _takeOnMarines(owner, ships) {
  const price = NAVAL_CONSTANTS.marineGold, player = II.utils.isPlayerKey(owner);
  const aiPurse = !player && G.aiGold && typeof G.aiGold[owner] === 'number';
  let can = player ? Math.floor(G.gold / price) : aiPurse ? Math.floor(G.aiGold[owner] / price) : Infinity;
  let men = 0, left = 0;
  ships.forEach(sh => {
    const full = shipStatsFor(sh, owner).marines, n = Math.max(0, Math.min(full - sh.marines, can));
    sh.marines += n; can -= n; men += n; left += Math.max(0, full - sh.marines);
    if (sh.marines >= full) delete sh.marines;
  });
  if (!men) return;
  if (player) {
    actions.spendGold(men * price, 'marines');
    log(men + ' marines join your ships (' + men * price + ' Au)' + (left ? '; ' + left + ' places stay empty for want of gold' : '') + '.', 'go');
  } else if (aiPurse) G.aiGold[owner] -= men * price;
}
window.repairFleetsAtPort = repairFleetsAtPort;
window.recruitWarship = recruitWarship;

/** Land-figure total (embarked marines) for a fleet/army. */
function _landFigureTotal(army) {
  return (army.troops || 0) + (army.lightInf || 0) + (army.cavalry || 0) + (army.archers || 0);
}

/** A fleet/army is wiped when it has no warships AND no land troops left. */
function fleetWiped(army) { return fleetShipCount(army) === 0 && _landFigureTotal(army) === 0; }
window.fleetWiped = fleetWiped;

/** What a sea battle did to one fleet (II.seaBattle.sim.result's fates): its ships sunk or taken leave it, the rest keep the hull
 *  and the marines they came out with, and an army aboard loses the share its carriers' marines lost. */
function applyNavalLosses(army, res, side) {
  if (!army) return;
  const fate = new Map(res.fates.map(f => [f.rec, f]));
  if (Array.isArray(army.ships)) {
    army.ships = army.ships.filter(sh => { const f = fate.get(sh); return !f || (f.end !== 'sunk' && f.end !== 'taken'); });
    army.ships.forEach(sh => {
      const f = fate.get(sh); if (!f) return;
      sh.hp = Math.min(sh.maxHp || f.hp, f.hp);
      sh.marines = f.marines;
    });
  }
  const keep = res.aboardKeep[side];
  if (keep < 1) {
    if (Array.isArray(army.units) && army.units.length) {
      army.units.forEach(u => { if (u && typeof u.figureCount === 'number') u.figureCount = Math.round(u.figureCount * keep); });
      army.units = army.units.filter(u => u && (u.figureCount || 0) > 0);
      if (typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(army);
    } else {
      ['troops', 'lightInf', 'cavalry', 'archers'].forEach(k => { army[k] = Math.round((army[k] || 0) * keep); });
    }
  }
}
window.applyNavalLosses = applyNavalLosses;

/** Fall a beaten (but not wiped) fleet back from a contested zone; destroy if stuck. */
function fleetRetreat(army, fromZoneId) {
  // A fleet retreats by sea: adj() is one land-and-water graph, and a sea zone's neighbours include
  // its coast, where a beaten fleet used to come ashore (the ownership test it passed there was a
  // land test — every sea zone is 'neutral'). Any water with no enemy fleet in it.
  const options = adj(army.locationId).filter(id => String(id) !== String(fromZoneId) && isSeaZone(id));
  const safe = options.find(id => !Object.values(G.armies || {}).some(a => a && a.id !== army.id
    && String(a.locationId) === String(id) && a.faction !== army.faction));
  if (safe != null) { army.locationId = String(safe); return true; }
  return false;
}

/**
 * Resolve a fleet-vs-fleet encounter on a sea zone (Phase 2: silent auto-resolve).
 * `attacker` is the mover sailing into `zoneId`, `defender` already holds it.
 */
/**
 * Campaign weight of a naval battle, mirroring land `startBattle`: the side that
 * *wages* it (the player attacker) gains war-exhaustion + unrest; the player's
 * win/loss tally updates whenever the player is involved. AI-vs-AI is free.
 */
function applyNavalCampaignEffects(opts) {
  if (!opts || !opts.playerInvolved) return;
  if (opts.playerAttacker) {
    G.warExhaustion = Math.min(50, (G.warExhaustion || 0) + 4);   // [TWEAK] matches land battle_start
    if (typeof actions !== 'undefined' && actions.addUnrest) actions.addUnrest(3, 'naval_battle_start');
  }
  if (G.stats) {
    if (opts.playerWon) {
      G.stats.battlesWon = (G.stats.battlesWon || 0) + 1;
      if (typeof recordMilestoneOnce === 'function') recordMilestoneOnce('firstVictory', 'First victory in the field', 3);   // L3 chronicle
      if (typeof bumpMissionCounter === 'function') bumpMissionCounter('navalWins', 1);   // a deed counts sea victories, fought or auto-resolved (C20)
    } else {
      G.stats.battlesLost = (G.stats.battlesLost || 0) + 1;
    }
  }
}
window.applyNavalCampaignEffects = applyNavalCampaignEffects;

/**
 * Sea `effectiveDefender`: build a throwaway combined defender from co-located
 * same-faction fleets. ships[]/units[] hold shared references; `_constituents`
 * lets applyNavalOutcome distribute losses back to the real fleets.
 */
function buildCombinedDefender(fleets) {
  const primary = fleets[0];
  const ships = [], units = [];
  let troops = 0, lightInf = 0, cavalry = 0, archers = 0;
  fleets.forEach(f => {
    (f.ships || []).forEach(s => ships.push(s));
    (f.units || []).forEach(u => units.push(u));
    troops += f.troops || 0; lightInf += f.lightInf || 0; cavalry += f.cavalry || 0; archers += f.archers || 0;
  });
  return {
    id: '__combined_naval_def', faction: primary.faction, naval: true,
    locationId: primary.locationId, homeRegionId: primary.homeRegionId,
    generalId: (fleets.find(f => f.generalId) || {}).generalId || null, ships: ships, units: units,   // (the first admiral among them commands)
    troops: troops, lightInf: lightInf, cavalry: cavalry, archers: archers, _constituents: fleets,
  };
}
window.buildCombinedDefender = buildCombinedDefender;

/** The ships the winner took by boarding sail on with it (naval-v2.md §18): each joins the fleet whose ship took it, else the
 *  first of the winner's still afloat, with the hull it was taken with, a prize crew, its veterancy started again, and its
 *  builder's hull under its new colours. Returns how many. */
function _takePrizes(res, fleets, from) {
  let n = 0;
  res.fates.forEach(f => {
    if (f.end !== 'taken') return;
    const fleet = fleets.find(x => (x.ships || []).indexOf(f.captor) >= 0) || fleets.find(x => (x.ships || []).length);
    if (!fleet) return;
    const sh = f.rec;
    delete sh.band;   // a hired ship taken serves its captor as any prize
    if (!sh.builder) sh.builder = from;
    if (sh.builder === fleet.faction) delete sh.builder;
    sh.hp = f.hp;
    sh.marines = Math.round(shipStatsFor(sh, fleet.faction).marines * NAVAL_CONSTANTS.prizeCrew);
    sh.xp = 0; sh.vet = 1;
    fleet.ships.push(sh);
    n++;
  });
  return n;
}

/** Apply a resolved naval result (silent or animated) to both fleets + the map.
 *  opts.ai: fought in the AI's phase (the battle's mark on the map, war-record.js). */
function applyNavalOutcome(attacker, defender, zoneId, res, opts) {
  if (typeof actions !== 'undefined' && actions.recordBattle) {
    actions.recordBattle({ ai: !!(opts && opts.ai), at: zoneId, from: attacker.locationId, win: res.win ? 'att' : 'def',
      att: attacker.faction || II.utils.playerKey(), def: defender.faction || II.utils.playerKey() });
  }
  const _pa = !!(attacker && attacker.faction === II.utils.playerKey());
  const _pd = !!(defender && defender.faction === II.utils.playerKey());
  applyNavalCampaignEffects({
    playerAttacker: _pa,
    playerInvolved: _pa || _pd,
    playerWon: (_pa && res.win) || (_pd && !res.win),
  });
  // Either side may be a combined force (fleets lying together, buildCombinedDefender): each real fleet takes its own ships' fates.
  const atkFleets = attacker._constituents || [attacker], defFleets = defender._constituents || [defender];
  const _ships = L => L.reduce((s, f) => s + ((f && f.ships) || []).length, 0), _a0 = _ships(atkFleets), _d0 = _ships(defFleets);
  atkFleets.forEach(a => applyNavalLosses(a, res, 'atk'));
  defFleets.forEach(d => applyNavalLosses(d, res, 'def'));
  // The reactions' (events-reactions.js): a sea battle of yours, your ships lost a share of those you brought.
  const _you = f => !f.faction || II.utils.isPlayerKey(f.faction);
  if (II.reactions && (_you(attacker) || _you(defender))) {
    const pa = _you(attacker), m0 = pa ? _a0 : _d0, m1 = _ships(pa ? atkFleets : defFleets), t0 = pa ? _d0 : _a0;
    const lead = (pa ? atkFleets : defFleets).map(f => armyGeneral(f)).find(Boolean);
    II.reactions.battle({ at: zoneId, att: attacker.faction || II.utils.playerKey(), def: defender.faction || II.utils.playerKey(), win: res.win ? 'att' : 'def' },
      { gen: lead ? lead.id : null, share: m0 ? Math.max(0, m0 - m1) / m0 : 0, odds: m0 ? t0 / m0 : 1, sea: true, now: !(opts && opts.ai) });
  }

  // Admirals gain XP from the engagement (before any wiped fleet is removed).
  if (typeof awardAdmiralXP === 'function') {
    atkFleets.forEach(a => { const g = armyGeneral(a); if (g) awardAdmiralXP(g, res.win); });
    defFleets.forEach(d => { const g = armyGeneral(d); if (g) awardAdmiralXP(g, !res.win); });
  }
  // Surviving ships gain veterancy XP (sunk ships were already removed by losses).
  if (typeof awardShipXp === 'function') {
    atkFleets.forEach(a => (a.ships || []).forEach(s => awardShipXp(s, res.win)));
    defFleets.forEach(d => (d.ships || []).forEach(s => awardShipXp(s, !res.win)));
  }
  const prizes = res.win ? _takePrizes(res, atkFleets, defender.faction) : _takePrizes(res, defFleets, attacker.faction);
  const _prizeWords = prizes ? ' and takes ' + prizes + (prizes === 1 ? ' ship' : ' ships') : '';

  const _name = a => (a && a.faction === II.utils.playerKey()) ? 'Your fleet'
    : ((typeof fac === 'function' && a && fac(a.faction) && fac(a.faction).name) ? fac(a.faction).name + ' fleet' : 'An enemy fleet');
  const _many = list => (list.length > 1 ? ' (' + list.length + ' fleets)' : '');
  const aName = _name(attacker) + _many(atkFleets), dName = _name(defender) + _many(defFleets);
  const _inLine = name => name.replace(/^(Your|An) /, m => m.toLowerCase());   // (a people's name keeps its capital)
  const playerInvolved = _pa || _pd;
  const tone = (won) => playerInvolved ? (won ? 'go' : 'ba') : 'ev';
  const say = (msg, won) => { if (playerInvolved || II.fog.isVisible(String(zoneId))) log(msg, tone(won), playerInvolved ? 'war' : 'world'); };
  // playtest BUG5: a commander who goes down with his fleet. The PLAYER's admiral
  // is unlinked and returns to the pool (re-appointable); an AI commander has no
  // re-appointment flow, so keeping the record orphaned him forever — the same
  // leak that littered the map with undeployed markers.
  const _releaseCommander = (gen, f) => {
    if (!gen) return;
    gen.armyId = null;
    if (gen.faction) delete G.generals[gen.id];
    else _homeAdmiral(gen, f);
  };
  const _sinkFleet = (f) => {
    _releaseCommander(armyGeneral(f), f);
    (f.passengerGenerals || []).forEach(pid => _releaseCommander(G.generals && G.generals[pid]));
    delete G.armies[f.id];
  };
  const _killOrRetreat = (d, retreat) => {
    if (retreat && !fleetWiped(d) && fleetRetreat(d, zoneId)) return;
    _sinkFleet(d);
  };
  if (res.win) {
    // Attacker prevails — clear or repel every defending fleet, then occupy the zone.
    defFleets.forEach(d => _killOrRetreat(d, true));
    atkFleets.forEach(a => { if (fleetWiped(a)) _sinkFleet(a); else a.locationId = String(zoneId); });
    say(aName + ' defeats ' + _inLine(dName) + ' at sea' + _prizeWords + '.', attacker.faction === II.utils.playerKey());
  } else {
    // Attacker repelled — it does not enter the zone (defenders hold station).
    atkFleets.forEach(a => { if (fleetWiped(a)) _sinkFleet(a); });
    defFleets.forEach(d => { if (fleetWiped(d)) _sinkFleet(d); });   // (one of several can go down in a battle they won)
    say(dName + ' repels ' + _inLine(aName) + ' at sea' + _prizeWords + '.', _pd);
  }
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
}
window.applyNavalOutcome = applyNavalOutcome;

/** A people's fleets lying in a sea zone (exc: one to leave out). */
const fleetsAt = (zoneId, faction, exc) => Object.values(G.armies || {}).filter(a => a && a !== exc && a.faction === faction
  && String(a.locationId) === String(zoneId) && isNavalArmy(a));
/** A zone's sea terrain (WATER_ZONE_TERRAIN), deep sea by default. */
const seaTerrainOf = z => (window.WATER_ZONE_TERRAIN && window.WATER_ZONE_TERRAIN[String(z)])
  || ((typeof NAVAL_CONSTANTS !== 'undefined' && NAVAL_CONSTANTS.defaultSeaTerrain) || 'deep');
/** Fleets lying together fight as one (parity with land): one fleet, or their combined force. */
const fleetsAsOne = (fleets, id) => (fleets.length > 1 ? Object.assign(buildCombinedDefender(fleets), id ? { id } : {}) : fleets[0] || null);

function resolveNavalEncounter(attacker, primaryEnemy, zoneId) {
  const z = String(zoneId);
  // Sea effectiveDefender: ALL of the enemy's co-located fleets at the zone defend together.
  const defender = fleetsAsOne(fleetsAt(z, primaryEnemy && primaryEnemy.faction, attacker)) || primaryEnemy;
  const terr = seaTerrainOf(z);
  // Player-facing encounters play the animated real-time sim (battle-naval.js);
  // it applies the outcome itself on completion. AI-vs-AI resolves silently.
  const playerInvolved = (attacker && attacker.faction === II.utils.playerKey()) || (defender && defender.faction === II.utils.playerKey());
  if (playerInvolved && typeof startNavalBattle === 'function') {
    startNavalBattle(attacker, defender, { zoneId: z, terrain: terr });
    return;
  }
  if (typeof navalQuickBattle !== 'function') return;
  applyNavalOutcome(attacker, defender, z, navalQuickBattle(attacker, defender, { terrain: terr, zone: z }));
}
window.resolveNavalEncounter = resolveNavalEncounter;

/** The enemy a fleet of `faction` meets in a sea zone: the first people there at war with it, and all its fleets in the zone
 *  → { faction, fleets } | null. Movement never declares war, so a people at peace is no enemy. */
function seaFoeAt(zoneId, faction) {
  const z = String(zoneId);
  const first = Object.values(G.armies || {}).find(a => a && a.faction && a.faction !== faction && String(a.locationId) === z
    && isNavalArmy(a) && typeof diploAtWar === 'function' && diploAtWar(faction, a.faction));
  return first ? { faction: first.faction, fleets: fleetsAt(z, first.faction) } : null;
}

/** Your fleet's attack on the enemy's fleets in its own sea zone or one beside it (the order card at sea, army-orders-sea.js),
 *  with your fleets lying beside it (joinIds): fought (the sea battle), or auto-resolved (opts.auto: its result card over the
 *  map, then opts.done). Each spends its turn. → true when it went ahead. */
function fleetAttack(fleetId, zoneId, joinIds, opts) {
  opts = opts || {};
  const lead = G.armies[fleetId], z = String(zoneId);
  if (!lead || !isNavalArmy(lead) || lead.acted || !II.utils.isPlayerKey(lead.faction) || !(lead.ships || []).length) return false;
  if (String(lead.locationId) !== z && adj(lead.locationId).map(String).indexOf(z) < 0) return false;
  const foe = seaFoeAt(z, lead.faction);
  if (!foe || !foe.fleets.length) return false;
  const mine = [lead].concat((joinIds || []).map(id => G.armies[id]).filter(a => a && a !== lead && !a.acted && a.faction === lead.faction
    && isNavalArmy(a) && String(a.locationId) === String(lead.locationId)));
  mine.forEach(a => { a.marchCount = (a.marchCount || 0) + 1; a.acted = true; });
  const attacker = fleetsAsOne(mine, '__combined_naval_atk'), defender = fleetsAsOne(foe.fleets), terr = seaTerrainOf(z);
  if (!opts.auto && typeof startNavalBattle === 'function') { startNavalBattle(attacker, defender, { zoneId: z, terrain: terr }); return true; }
  const res = navalQuickBattle(attacker, defender, { terrain: terr, zone: z });
  applyNavalOutcome(attacker, defender, z, res);
  if (typeof refresh === 'function') refresh();
  II.naval.autoResult(attacker, defender, res, z, opts.done);
  return true;
}

/** A fleet entity: an army that lives on the sea (flagged naval, or carrying warships). */
function isNavalArmy(army) {
  return !!(army && (army.naval || (Array.isArray(army.ships) && army.ships.length > 0)));
}
window.isNavalArmy = isNavalArmy;

/** Marine (passenger) capacity of a fleet = sum of its warships' marineSlots. */
function fleetMarineCapacity(army) {
  if (!army || !Array.isArray(army.ships) || typeof getWarshipStats !== 'function') return 0;
  return army.ships.reduce((s, sh) => s + (getWarshipStats(sh.type, sh.tier).marineSlots || 0), 0);
}
window.fleetMarineCapacity = fleetMarineCapacity;

/** Board a coastal land army onto an adjacent fleet — its units become passengers. */
function boardFleet(landArmyId, fleetId) {
  const land = G.armies[landArmyId], fleet = G.armies[fleetId];
  if (!land || !fleet) return false;
  if (!isNavalArmy(fleet)) { II.topbar.hint('That is not a fleet.'); return false; }
  if (isNavalArmy(land))   { II.topbar.hint('A fleet cannot board another fleet.'); return false; }
  if (land.acted) { II.topbar.hint('This army has already acted this turn.'); return false; }
  if (!adj(land.locationId).map(String).includes(String(fleet.locationId))) {
    II.topbar.hint('The army must be on a coast next to the fleet to board.'); return false;
  }
  const current = Array.isArray(fleet.units) ? fleet.units.length : 0;
  const room = Math.max(0, fleetMarineCapacity(fleet) - current);
  if (room <= 0) { II.topbar.hint('The fleet is full — build more warships to carry these troops.'); return false; }
  const landUnits = Array.isArray(land.units) ? land.units : [];
  if (!landUnits.length) { II.topbar.hint('That army has no troops to board.'); return false; }
  const boarding  = landUnits.slice(0, room);
  const remaining = landUnits.slice(room);
  II.aboard.mark(fleet);
  fleet.units = (fleet.units || []).concat(boarding);
  fleet.acted = true;

  // The general ALWAYS sails with the expedition — including a partial load,
  // where the overflow stays ashore generalless (playtest BUG4; he used to stay
  // behind with the remnant). He rides as a PASSENGER, not the admiral — a
  // fleet's admiral is appointed at a harbour — and resumes command of the land
  // army formed on disembark. armyId points at the fleet so he reads as
  // "occupied" and can't be used to raise a duplicate army ashore.
  const landGen = (typeof armyGeneral === 'function') ? armyGeneral(land) : null;
  II.aboard.board(boarding, landGen);   // his men stay his aboard (armies-aboard.js)
  if (landGen) {
    fleet.passengerGenerals = fleet.passengerGenerals || [];
    fleet.passengerGenerals.push(landGen.id);
    landGen.armyId = fleet.id;
    land.generalId = null;
  }

  if (remaining.length) {
    // Partial load — the overflow holds the coast without a commander.
    land.units = remaining;
    if (typeof rebuildLegacyShadowsFromUnits === 'function') { rebuildLegacyShadowsFromUnits(fleet); rebuildLegacyShadowsFromUnits(land); }
    log(boarding.length + ' unit(s) board the fleet' + (landGen ? ' with ' + landGen.name : '') +
        '; ' + remaining.length + ' remain ashore without a commander.', 'go');
  } else {
    if (typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(fleet);
    delete G.armies[land.id];
    if (G.selectedArmy === land.id) G.selectedArmy = fleet.id;
    log('Troops board the fleet.', 'go');
  }
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  if (typeof refresh === 'function') refresh();
  return true;
}
window.boardFleet = boardFleet;

/** Disembark a fleet's passengers onto an adjacent friendly/empty coast: each party sent (ids: armies-aboard.js; none
 *  given, all of them) lands as its own army under its own general; the others stay aboard. opts.fought: they took the
 *  town from the sea, and have had their move (bug list C62). */
function disembarkFleet(fleetId, coastRegionId, ids, opts) {
  const fleet = G.armies[fleetId];
  if (!fleet || !isNavalArmy(fleet)) return false;
  const coast = R(coastRegionId);
  if (!coast || ((typeof isSeaZone === 'function') && isSeaZone(coastRegionId))) {
    II.topbar.hint('Pick a coastal land tile to disembark onto.'); return false;
  }
  if (!adj(fleet.locationId).map(String).includes(String(coastRegionId))) {
    II.topbar.hint('That coast is not next to the fleet.'); return false;
  }
  if (coast.owner && coast.owner !== fleet.faction && !(fleet.faction === II.utils.playerKey() && coast.owner === II.utils.playerKey())) {
    II.topbar.hint('Enemy-held coast — assault it instead of disembarking.'); return false;
  }
  const passengers = Array.isArray(fleet.units) ? fleet.units : [];
  if (!passengers.length) { II.topbar.hint('No troops aboard to disembark.'); return false; }

  II.aboard.mark(fleet);
  const sent = II.aboard.chosen(fleet, ids);
  // Landing respects the LAND stack cap: men with no general (or more than one army holds) form further armies.
  const capPerArmy = (typeof getArmyMaxUnitStacks === 'function') ? getArmyMaxUnitStacks() : 20;
  const newArmy = () => {
    const id = 'army_' + (_nextArmyId++);
    const a = G.armies[id] = {
      id, troops: 0, lightInf: 0, cavalry: 0, archers: 0,
      homeRegionId: coastRegionId, locationId: String(coastRegionId), generalId: null,
      faction: fleet.faction, mercHiredThisTurn: false, units: [], ships: [],
    };
    a._raisedOnTurn = G.turn || 1;
    return a;
  };

  const landed = [], queue = [];
  sent.forEach(p => {
    const units = II.aboard.land(p.units.slice());
    if (p.gen) {
      const a = newArmy();
      a.units = units.splice(0, capPerArmy);
      a.generalId = p.gen.id; p.gen.armyId = a.id; p.gen.homeRegionId = String(coastRegionId);
      landed.push(a);
    }
    queue.push(...units);
  });

  // Men without a general top up an army of yours already holding the coast first — but only to the cap.
  const existing = Object.values(G.armies || {}).find(a =>
    a && a.faction === fleet.faction && String(a.locationId) === String(coastRegionId) && !isNavalArmy(a) && landed.indexOf(a) < 0);
  if (existing && queue.length) {
    const room = (typeof armyUnitStackCapacityRemaining === 'function')
      ? armyUnitStackCapacityRemaining(existing) : Math.max(0, capPerArmy - (existing.units || []).length);
    if (room > 0) {
      existing.units = (existing.units || []).concat(queue.splice(0, room));
      landed.push(existing);
    }
  }
  // Everything else forms fresh armies, each at most one cap's worth.
  while (queue.length) {
    const a = newArmy();
    a.units = queue.splice(0, capPerArmy);
    landed.push(a);
  }

  landed.forEach(a => { if (typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(a); });
  if (opts && opts.fought) landed.forEach(a => { a.acted = true; });

  const gone = new Set([].concat(...sent.map(p => p.units)));
  fleet.units = passengers.filter(u => !gone.has(u));
  fleet.passengerGenerals = (fleet.passengerGenerals || []).filter(id => !sent.some(p => p.id === id));   // the others stay aboard
  if (typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(fleet);
  fleet.acted = true;
  if ((!fleet.faction || fleet.faction === II.utils.playerKey()) && window.II && II.fog && typeof II.fog.reveal === 'function') II.fog.reveal(String(coastRegionId));
  log('Troops disembark at ' + coast.name
    + (landed.length > 1 ? ' — ' + landed.length + ' armies form ashore.' : '.'), 'go');
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  if (typeof refresh === 'function') refresh();
  return true;
}
window.disembarkFleet = disembarkFleet;

// ── Public II.armies naval surface (extends the land surface set in armies.js).
// This runs after armies.js, so window.recruitWarship etc. are already defined. ──
II.armies = Object.assign(II.armies || {}, {
  recruitWarship:         window.recruitWarship,
  computeFleetUpkeepGold: window.computeFleetUpkeepGold,
  fleetShipCount:         window.fleetShipCount,
  hasFleet:               window.armyHasFleet,
  isEmbarked:             window.armyIsEmbarked,
  launched:               fleetLaunched,
  isNaval:                window.isNavalArmy,
  fleetMarineCapacity:    window.fleetMarineCapacity,
  board:                  window.boardFleet,
  disembark:              window.disembarkFleet,
  resolveNavalEncounter:  window.resolveNavalEncounter,
  // the sea's battles (naval-v2.md §22): the enemy in a zone, a people's fleets there, as one force, your attack
  seaFoeAt, fleetsAt, fleetsAsOne, seaTerrainOf, fleetAttack,
  syncShipIdCounter:      window.syncShipIdCounter,
  blockader:              regionBlockader,
  blockade:               regionBlockade,
  blockades:              regionBlockades,
});
