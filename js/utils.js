// ── 3. UTILITY FUNCTIONS ──────────────────────────────────────────────────────

// Find a region object by its id string (e.g. R('roma_cap'))
// Uses a Map index for O(1) lookup. Rebuilds automatically when G.regions is replaced (new game).
let _regionById = null;
let _regionByIdSrc = null;
function R(id) {
  if (_regionById === null || _regionByIdSrc !== G.regions) {
    _regionById = new Map(G.regions.map(r => [r.id, r]));
    _regionByIdSrc = G.regions;
  }
  // Fall through to the sea-zone layer (WATER_SHAPES) so an army at sea — whose
  // locationId is a sea-zone id, NOT a G.regions id — still resolves to a safe
  // neutral pseudo-region instead of null. See seaZoneRegion below.
  return _regionById.get(id) || seaZoneRegion(id) || null;
}

// ── Sea zones (WATER_SHAPES) ──────────────────────────────────────────────────
// Water zones are a static layer, deliberately NOT in G.regions (sea-territories
// D1): everything that iterates G.regions (income, AI, territory render) stays
// blind to the sea. An army "at sea" carries a sea-zone id as its locationId;
// R() returns the lightweight neutral pseudo-region built here (with a centroid
// for the map marker) so the ~15 R(army.locationId) call sites keep working
// without each learning about the sea. Built lazily, cached (WATER_SHAPES is
// static). `isSea:true` is the discriminator UI uses to treat it as transit, not
// an attackable/ownable province.
let _seaZoneReg = null;
function _seaShapesData() {
  if (typeof WATER_SHAPES !== 'undefined' && WATER_SHAPES) return WATER_SHAPES;
  return (typeof window !== 'undefined' && window.WATER_SHAPES) ? window.WATER_SHAPES : null;
}
function _buildSeaZoneRegistry() {
  _seaZoneReg = {};
  const WS = _seaShapesData();
  if (!WS) return _seaZoneReg;
  const NSX = (typeof MAP_NODE_SHIFT_X === 'number') ? MAP_NODE_SHIFT_X : 0;
  const NSY = (typeof MAP_NODE_SHIFT_Y === 'number') ? MAP_NODE_SHIFT_Y : 0;
  const NAMES = (typeof WATER_ZONE_NAMES !== 'undefined' && WATER_ZONE_NAMES) ? WATER_ZONE_NAMES
              : ((typeof window !== 'undefined' && window.WATER_ZONE_NAMES) ? window.WATER_ZONE_NAMES : null);
  for (const id in WS) {
    const raw = WS[id];
    const ring = (raw && raw[0] && Array.isArray(raw[0][0])) ? raw[0] : raw;
    if (!ring || ring.length < 3) continue;
    // The area centroid: the rings trace the coast px by px, so a vertex average leans
    // ashore (the Atlantic's landed in Iberia).
    let a2 = 0, cx = 0, cy = 0;
    for (let i = 0, n = ring.length; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n], c = p[0] * q[1] - q[0] * p[1];
      a2 += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c;
    }
    cx /= 3 * a2; cy /= 3 * a2;
    // nodeXY re-adds MAP_NODE_SHIFT and the baked coords already include it
    // (same space as REGION_SHAPES) — subtract so the marker lands at the centroid.
    _seaZoneReg[id] = {
      id, name: (NAMES && NAMES[id]) || 'Open Sea', owner: 'neutral', isSea: true,
      fx: cx - NSX, fy: cy - NSY,
      fort: 0, troops: 0, lightInf: 0, cavalry: 0, archers: 0,
      capital: false, road: false, income: 0, tier: 0,
      buildings: [],
    };
  }
  return _seaZoneReg;
}
function isSeaZone(id) {
  if (!id) return false;
  if (!_seaZoneReg) _buildSeaZoneRegistry();
  return Object.prototype.hasOwnProperty.call(_seaZoneReg, id);
}
function seaZoneRegion(id) {
  if (!id) return null;
  if (!_seaZoneReg) _buildSeaZoneRegistry();
  return _seaZoneReg[id] || null;
}
window.isSeaZone = isSeaZone;
window.seaZoneRegion = seaZoneRegion;

// ── Income cache ─────────────────────────────────────────────────────────────
// calculateTotalIncome() walks all player regions + generals on every call.
// Mark dirty whenever income-affecting state changes; the next call recomputes
// and caches; subsequent calls within the same logical frame return instantly.
let _incomeDirty = true;
let _incomeCache = 0;
function markIncomeDirty() { _incomeDirty = true; }
window.markIncomeDirty = markIncomeDirty;

// ── Region adjacency graph ───────────────────────────────────────────────────
// Two ids (regions and sea zones) border where their territories share a border on the map’s
// art grid: REGION_BORDERS (assets/region-borders-v2.js), baked by
// scripts/map-bake/regions.js from the very grid the map draws — 3 px of edge or more,
// so corners that only meet don’t count, and a narrow range between two regions does. LAND_LINKS
// (data-world.js) adds the crossings the map can’t draw (straits, roads); BLOCKED_LINKS takes out
// the barriers it can’t see; LANDLOCKED_REGIONS strips coasts a city never sees. Built once,
// lazily, and cached — adjacency never changes at runtime. Without the table
// (battle-sandbox.html) only LAND_LINKS apply.
let _REGION_ADJ = null;

function buildRegionAdjacency() {
  const m = {};
  const add = (x, y) => {
    if (!x || !y || x === y) return;
    (m[x] || (m[x] = new Set())).add(y);
    (m[y] || (m[y] = new Set())).add(x);
  };
  if (typeof LAND_LINKS !== 'undefined') {
    for (let i = 0; i < LAND_LINKS.length; i++) add(LAND_LINKS[i][0], LAND_LINKS[i][1]);
  }
  if (typeof SEA_LINKS !== 'undefined') {   // the straits ships sail (data-world.js)
    for (let i = 0; i < SEA_LINKS.length; i++) add(SEA_LINKS[i][0], SEA_LINKS[i][1]);
  }
  const RB = (typeof REGION_BORDERS !== 'undefined' && REGION_BORDERS) ? REGION_BORDERS : null;
  if (RB) {
    for (const a in RB) for (let i = 0; i < RB[a].length; i++) add(a, RB[a][i]);
    _REGION_ADJ = m;            // cache only once the table is loaded
  }
  // Blocks go LAST so they beat the table and LAND_LINKS alike. m is the same
  // object _REGION_ADJ points at, so mutating here is what gets cached.
  if (typeof BLOCKED_LINKS !== 'undefined') {
    for (let i = 0; i < BLOCKED_LINKS.length; i++) {
      const x = BLOCKED_LINKS[i][0], y = BLOCKED_LINKS[i][1];
      if (m[x]) m[x].delete(y);
      if (m[y]) m[y].delete(x);
    }
  }
  // Region-level rather than pair-level: a landlocked city's cell can reach more
  // than one zone (Avaricum touches two), and a re-bake could add another.
  if (typeof LANDLOCKED_REGIONS !== 'undefined') {
    for (let i = 0; i < LANDLOCKED_REGIONS.length; i++) {
      const id = LANDLOCKED_REGIONS[i];
      if (!m[id]) continue;
      for (const n of Array.from(m[id])) {
        if (isSeaZone(n)) { m[id].delete(n); if (m[n]) m[n].delete(id); }
      }
    }
  }
  return m;
}

// Return an array of region ids that share a border (land touch OR sea route)
function adj(id) {
  const g = _REGION_ADJ || buildRegionAdjacency();
  const s = g[id];
  return s ? Array.from(s) : [];
}

/** Can this region host a Harbor? True iff it borders a sea zone.
 *  Replaces the province-level COASTAL_PROVINCES set, which could never be right:
 *  a port is a property of a CITY, and 'gaul' contained both Massilia and Alesia.
 *  It also disagreed with the map in both directions — 'galatia' was flagged
 *  coastal with no coastline, while Massilia, Naro, Tergeste, Burdigala,
 *  Darioritum and the British ports could be reached by fleet yet not build a
 *  Harbor. LANDLOCKED_REGIONS already strips the cells that reach water their
 *  city never sees, so the geometry is the whole answer. */
function regionIsCoastal(region) {
  const id = region && (region.id || (typeof region === 'string' ? region : null));
  if (!id) return false;
  return adj(id).some(n => isSeaZone(n));
}
window.regionIsCoastal = regionIsCoastal;

// Get faction display data (colours, name) for an owner string
// Falls back to neutral styling if the owner key isn't found
function fac(owner) { return FACTION_DATA[owner] || FACTION_DATA.neutral; }

/** True for legacy `neutral` or any FACTION_DATA row marked independent (tribal minors). */
function isIndependentOwner(owner) {
  if (!owner || owner === 'neutral') return true;
  const d = FACTION_DATA[owner];
  return !!(d && d.independent);
}

/** Is this region outside its power's home province? */
function builtAbroad(owner, region) {
  const f = FACTION_DATA[owner];
  return !!(region && region.province && f && f.homeProvince && f.homeProvince !== region.province);
}
/** The style a town is built in (TOWN_CULTURES): its owner's own entry (or how it builds abroad), then its culture's. */
function townStyleOf(owner, region) {
  const T = window.TOWN_CULTURES, f = FACTION_DATA[owner];
  return (builtAbroad(owner, region) && T.abroad[owner]) || T.factions[owner] || (f && f.culture && T.cultures[f.culture]) || T.fallback;
}

/** Canonical tribal owner for this region (per-node map, then province fallback). Used by rebellion + save migration. */
function nativeIndependentOwnerForRegion(region) {
  if (!region || !region.province) return 'neutral';
  const byRegion =
    typeof TRIBE_OWNER_BY_REGION_ID !== 'undefined' && region.id
      ? TRIBE_OWNER_BY_REGION_ID[region.id]
      : undefined;
  if (byRegion) return byRegion;
  const prov = typeof TRIBE_OWNER_BY_PROVINCE !== 'undefined' ? TRIBE_OWNER_BY_PROVINCE : {};
  return prov[region.province] || 'neutral';
}

/** Who a town of the player's rises to: its own people, or no one when its own people are the player
 *  (Rome's Capua, under a Roman player). A rising that handed the town back to you would change nothing. */
function rebelOwnerForRegion(region) {
  const nat = nativeIndependentOwnerForRegion(region);
  return II.utils.isPlayerKey(nat) ? 'neutral' : nat;
}
window.rebelOwnerForRegion = rebelOwnerForRegion;

/** A loaded save's `neutral` towns -> their tribal owner. (The old province-wide tribe keys went with the 1.8 break:
 *  one of them, the Lusitani, is a living people, and the remap handed its conquests away on every load — bug list W1.) */
function migrateNeutralOwnersOnLoadedSave() {
  if (!G.regions) return;
  for (const region of G.regions) {
    if (region.owner === 'neutral') region.owner = rebelOwnerForRegion(region);   // a town risen against the player stays risen
  }
  if (typeof syncTownOwnership === 'function') syncTownOwnership();
}

// ── Player identity helpers ─────────────────────────────────────────────────
// The player's owner key is the faction they chose: playing Parthia, the player's
// regions, armies, subjects and diplomacy records are keyed 'parthia', and AI Rome
// is 'rome'. An owner key is also the faction's identity — the key into every
// static per-faction table. Test "is this the player" with isPlayerKey(key) /
// regionOwnedByPlayer(region), never with a literal. docs/features/Implemented/faction-identity.md

/** The player's owner key — the campaign faction chosen at the intro. */
function playerKey() {
  return (typeof G !== 'undefined' && G && G.playerCampaignFaction) || 'rome';
}
/** True when an owner / faction / liege key is the player's. */
function isPlayerKey(key) { return !!key && key === playerKey(); }

/** An AI great power's doctrine by owner key — null for the player (whose faction has
 *  a doctrine too, read only when an AI plays it) and for minors. */
function aiDoctrineFor(key) {
  if (!key || isPlayerKey(key) || typeof AI_DOCTRINES === 'undefined') return null;
  return AI_DOCTRINES[key] || null;
}
/** Owner keys of the AI great powers: every doctrine but the player's faction. */
function aiGreatPowerKeys() {
  return (typeof AI_DOCTRINES === 'undefined') ? [] : Object.keys(AI_DOCTRINES).filter(k => !isPlayerKey(k));
}

/** Playable campaign faction key (intro selection); the same value as playerKey(). */
function playerCampaignFactionId() { return playerKey(); }
window.playerCampaignFactionId = playerCampaignFactionId;

/** True when the user prefers reduced motion — gates shake, flash and spin effects. */
// The query kept (its .matches is live): built afresh on every call, it cost the map's loop a
// matchMedia a frame.
let _reducedMotionQuery = null;
function prefersReducedMotion() {
  if (!_reducedMotionQuery && window.matchMedia) _reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  return !!(_reducedMotionQuery && _reducedMotionQuery.matches);
}

/** Home province id of a faction: its row's `homeProvince`, else the province of its first
 *  capital node; null for an identity with neither. */
function factionHomeProvinceKey(fid) {
  const fd = (typeof FACTION_DATA !== 'undefined') && FACTION_DATA[fid];
  if (fd && fd.homeProvince) return fd.homeProvince;
  const node = (typeof NODES !== 'undefined') && NODES.find(n => n.capital && n.owner === fid);
  return node ? node.province : null;
}
window.factionHomeProvinceKey = factionHomeProvinceKey;

/** The faction's SEAT — its capital city region.
 *  Not the same as `region.capital`, which flags a PROVINCE capital: a faction
 *  holding several provinces has several of those, so picking the first by NODES
 *  order gave Carthage "Caralis" (Sardinia) and Egypt "Knossos" (Crete). */
function factionCapitalRegion(fid) {
  // (homeSeat: a seat that isn't its home province's — two kings in one, start-dates.js)
  const own = FACTION_DATA[fid] && FACTION_DATA[fid].homeSeat && R(FACTION_DATA[fid].homeSeat);
  if (own && own.owner === fid) return own;
  const prov = (typeof PROVINCE_GROUPS !== 'undefined') && PROVINCE_GROUPS[factionHomeProvinceKey(fid)];
  const seat = prov && prov.capitalId && (typeof R === 'function') && R(prov.capitalId);
  if (seat && seat.owner === fid) return seat;
  const owned = (typeof G !== 'undefined' && G.regions) ? G.regions.filter(r => r.owner === fid) : [];
  return owned.find(r => r.capital) || owned[0] || null;   // fallback: conquered seat
}
window.factionCapitalRegion = factionCapitalRegion;

/** Province id for the player's capital city (differs from `"rome"` when playing a non-Roman faction). */
function playerHomeProvinceKey() {
  return factionHomeProvinceKey(playerCampaignFactionId());
}
window.playerHomeProvinceKey = playerHomeProvinceKey;

/** True when the player owns this region. */
function regionOwnedByPlayer(region) {
  return !!(region && isPlayerKey(region.owner));
}
window.regionOwnedByPlayer = regionOwnedByPlayer;

// Normalized unit breakdown for regions/armies.
function unitBreakdown(source) {
  const heavy = source && source.troops   ? source.troops   : 0;
  const light = source && source.lightInf ? source.lightInf : 0;
  const cav   = source && source.cavalry  ? source.cavalry  : 0;
  const arc   = source && source.archers  ? source.archers  : 0;
  return { heavy, light, inf: heavy + light, cav, arc };
}

// Compact force string for UI labels.
function formatForceShort(source) {
  const u = unitBreakdown(source);
  return u.inf + 'i ' + u.cav + 'c ' + u.arc + 'a';
}

// Detailed force string when heavy/light split should be explicit.
function formatForceDetailed(source) {
  const u = unitBreakdown(source);
  return 'Inf ' + u.inf + ' (' + u.heavy + 'H/' + u.light + 'L) · Cav ' + u.cav + ' · Arc ' + u.arc;
}

// Current season name based on turn number (cycles every 4 turns)
function season() { return SEASONS[(G.turn - 1) % 4]; }

// The calendar (docs/features/generals-and-late-game.md §2): a turn is a season, from Spring of
// the campaign's start date (start-dates.js). A year is a number of years BCE, counting down; past 1 BCE it runs on into CE.
function yearOf(turn) { return II.startDates.year() - Math.floor((Math.max(1, turn || 1) - 1) / 4); }
function yearLabel(year) { return year > 0 ? year + ' BCE' : (1 - year) + ' CE'; }
/** A turn's date: { season, year, label } — "Spring 272 BCE". Today's when no turn is given. */
function dateOf(turn) {
  const t = Math.max(1, turn || (typeof G !== 'undefined' && G.turn) || 1), year = yearOf(t), s = SEASONS[(t - 1) % 4];
  return { season: s, year, label: s + ' ' + yearLabel(year) };
}

// All regions currently owned by the player
// Cached — rebuilds when ownership changes (markOwnershipDirty), G.regions is replaced
// or the player's key changes (a new campaign, a load, a sandbox battle).
let _playerRegionsCache = null;
let _playerRegionsSrc   = null;
let _playerRegionsKey   = null;
let _playerRegionsDirty = true;
function playerRegions() {
  const pk = playerKey();
  if (_playerRegionsDirty || _playerRegionsSrc !== G.regions || _playerRegionsKey !== pk) {
    _playerRegionsCache = G.regions.filter(r => r.owner === pk);
    _playerRegionsSrc   = G.regions;
    _playerRegionsKey   = pk;
    _playerRegionsDirty = false;
  }
  return _playerRegionsCache;
}
// Bumped whenever region ownership changes — map.js border/label caches key off this
// so they can invalidate in O(1) instead of O(n) string concat every frame.
let _mapStateVersion = 0;
function markOwnershipDirty() {
  _playerRegionsDirty = true;
  _incomeDirty = true;  // ownership change always affects income
  _mapStateVersion++;
  if (typeof window.markMarkersDirty === 'function') window.markMarkersDirty();
}
window.markOwnershipDirty = markOwnershipDirty;

// REGION_TRAITS income_bonus: city traits apply per city; province-keyed bonuses once per province/turn.
function traitIncomeBonusForRegion(region, provinceBonusCounted) {
  let add = 0;
  const cityT = REGION_TRAITS[region.id];
  if (cityT && cityT.type === 'income_bonus') add += cityT.value;
  const provT = REGION_TRAITS[region.province];
  if (provT && provT.type === 'income_bonus' && !provinceBonusCounted.has(region.province)) {
    add += provT.value;
    provinceBonusCounted.add(region.province);
  }
  return add;
}

/** Sum of army upkeep (Au/turn) for armies whose home region is player-owned, and the garrisons' in cities still
 *  foreign (resistance v2, settlement.js garrisonUpkeepGold). Matches end-turn charging. */
function sumPlayerArmyUpkeepGold() {
  let sum = (II.settlement && II.settlement.garrisonUpkeep) ? II.settlement.garrisonUpkeep() : 0;
  if (typeof computeArmyUpkeepGold !== 'function' || typeof G === 'undefined' || !G || !G.armies) return 0;
  Object.values(G.armies).forEach(army => {
    if (!army) return;
    const home = R(army.homeRegionId);
    if (!home || home.owner !== playerKey()) return;
    sum += computeArmyUpkeepGold(army);
  });
  if (typeof computeDockedUpkeepGold === 'function') sum += computeDockedUpkeepGold(playerKey());   // ships laid up
  const m = (II.missions && II.missions.upkeepMult) ? II.missions.upkeepMult() : 1;   // the missions' upkeep reward
  return m === 1 ? sum : Math.round(sum * m);
}

/**
 * One region's income contribution this turn: base × winter/road, plus trait,
 * building, romanization, tier bonuses, then a pacification cut. The player-only
 * development bonuses (buildings/romanization/tier/pacify) apply to owned land
 * (the player's regions); other owners contribute base + trait + road only — enough
 * for the Economy map mode to shade the whole map honestly.
 *
 * @param {object} region
 * @param {Set} [provinceTraitCounted] shared set for the empire total's
 *   once-per-province trait dedup; omit for a standalone per-region figure.
 */
function regionNetIncome(region, provinceTraitCounted) {
  return regionIncomeParts(region, provinceTraitCounted).total;
}
window.regionNetIncome = regionNetIncome;

/** The same sum with its parts, in its order — { total, parts: [{ key, value }] }: land, winter (a
 *  cut), road, trait, buildings, romanized, tier, pacifying and blockaded (cuts). The city's card (city-dock-card.js)
 *  shows them; regionNetIncome is this total, so the two can't disagree. Zero parts are left out. */
function regionIncomeParts(region, provinceTraitCounted) {
  const parts = [];
  if (!region) return { total: 0, parts };
  const add = (key, value) => { if (value) parts.push({ key, value }); };
  let inc = region.income || 0;
  add('land', inc);
  if (season() === 'Winter') { const w = Math.floor(inc * 0.7); add('winter', w - inc); inc = w; } // [TWEAK] winter income fraction
  if (region.road) { const r = Math.floor(inc * 1.2); add('road', r - inc); inc = r; }          // [TWEAK] road income bonus
  const trait = traitIncomeBonusForRegion(region, provinceTraitCounted || new Set());
  add('trait', trait);
  inc += trait;
  if (region.owner === playerKey()) {
    const bld = typeof townIncomeBonus === 'function' ? townIncomeBonus(region) : 0;
    add('buildings', bld);
    inc += bld;
    const rz = typeof romanizationIncomeBonus === 'function' ? romanizationIncomeBonus(region) : 0;
    add('romanized', rz);
    inc += rz;
    if (typeof TIER_INCOME !== 'undefined' && region.tier && TIER_INCOME[region.tier] != null) {
      add('tier', TIER_INCOME[region.tier]); // city-building.md §1.5 tier base income
      inc += TIER_INCOME[region.tier];
    }
    const _keep = (II.settlement && II.settlement.incomeKeep) ? II.settlement.incomeKeep(region) : 1;
    if (_keep < 1) {
      const p = Math.floor(inc * _keep);
      add('pacifying', p - inc);
      inc = p;
    }
    // naval-combat: an enemy fleet blockading the port halves its income.
    if (typeof regionBlockaded === 'function' && regionBlockaded(region)) { const bl = Math.floor(inc * 0.5); add('blockaded', bl - inc); inc = bl; }
  }
  return { total: inc, parts };
}
window.regionIncomeParts = regionIncomeParts;

// naval-combat (P4): Quartermaster "Harbour Dues" (quar_t1) — +10 Au/turn while the
// admiral's fleet is docked at an owned port (adjacent to an owned Harbor).
function _admiralHarbourDues(gen) {
  if (!gen || !Array.isArray(gen.skills) || gen.skills.indexOf('quar_t1') < 0) return 0;
  const fleet = gen.armyId && G.armies && G.armies[gen.armyId];
  if (!fleet || !((typeof isNavalArmy === 'function') && isNavalArmy(fleet)) || typeof adj !== 'function') return 0;
  const docked = adj(fleet.locationId).some(id => {
    const rr = R(id);
    return rr && rr.owner === playerKey() && (typeof buildingLevel === 'function') && buildingLevel(rr, 'harbor') > 0;
  });
  return docked ? 10 : 0;
}

// Gross income the player receives this turn — roads, winter, buildings, tiers,
// stipend, romanization, traits, exhaustion, generals, missions, politics,
// mission unlocks and the difficulty dial. Army upkeep is NOT deducted here;
// callers subtract it (see endturn.js and topbar.js).
//
// Derived from calculateIncomeBreakdown() rather than reimplementing the chain.
// The two used to be independent walks of the same data and drifted repeatedly —
// most recently the tooltip showed politics while this did not. One chain now,
// so the topbar and the tooltip cannot disagree.
function calculateTotalIncome() {
  return incomeBreakdownCached().gross;
}

/** The breakdown, memoised on the same _incomeDirty flag the topbar uses. Both
 *  the topbar and the income tooltip read THIS, so they cannot show different
 *  numbers even if the flag is stale — they are stale together or fresh together. */
let _breakdownCache = null;
function incomeBreakdownCached() {
  if (!_incomeDirty && _breakdownCache) return _breakdownCache;
  _breakdownCache = calculateIncomeBreakdown();
  _incomeCache = _breakdownCache.gross;
  _incomeDirty = false;
  return _breakdownCache;
}
window.incomeBreakdownCached = incomeBreakdownCached;

// Compute a categorised breakdown of income for the hover tooltip.
// Returns { rows: [{label, value, kind}], total }
function calculateIncomeBreakdown() {
  let baseTotal      = 0;  // sum of region.income over owned cities (raw)
  let roadBonus      = 0;  // gain from road multiplier
  let buildingsBonus = 0;  // sum of townIncomeBonus per owned city
  let synergyBonus   = 0;  // subset of building income that comes from synergy pairs
  let traitBonus     = 0;  // REGION_TRAITS income bonuses
  let winterPenalty  = 0;  // negative: winter cuts income
  let pacificationPenalty = 0;
  let tierIncomeBonus = 0; // city-building.md §1.5 per-tier base income
  const inWinter = season() === 'Winter';

  const provTraitOnce = new Set();
  playerRegions().forEach(region => {
    const baseRaw   = region.income;
    let   regional  = baseRaw;
    baseTotal += baseRaw;
    if (inWinter) {
      const afterWinter = Math.floor(regional * 0.7);
      winterPenalty -= (regional - afterWinter);
      regional = afterWinter;
    }
    if (region.road) {
      const afterRoad = Math.floor(regional * 1.2);
      roadBonus += (afterRoad - regional);
      regional = afterRoad;
    }
    traitBonus += traitIncomeBonusForRegion(region, provTraitOnce);
    if (typeof townIncomeBonus === 'function') {
      let bBonus = townIncomeBonus(region);
      let sBonus = (typeof cityIncomeSynergyBonus === 'function') ? cityIncomeSynergyBonus(region) : 0;
      const _keepB = (II.settlement && II.settlement.incomeKeep) ? II.settlement.incomeKeep(region) : 1;
      if (_keepB < 1) {
        const b0 = bBonus;
        bBonus = Math.floor(bBonus * _keepB);
        sBonus = Math.floor(sBonus * _keepB);
        pacificationPenalty -= b0 - bBonus;
      }
      buildingsBonus += (bBonus - sBonus);
      synergyBonus += sBonus;
    }
    if (typeof TIER_INCOME !== 'undefined' && region.tier && TIER_INCOME[region.tier] != null) {
      let tBonus = TIER_INCOME[region.tier];
      const _keepT = (II.settlement && II.settlement.incomeKeep) ? II.settlement.incomeKeep(region) : 1;
      if (_keepT < 1) {
        const t0 = tBonus;
        tBonus = Math.floor(tBonus * _keepT);
        pacificationPenalty -= t0 - tBonus;
      }
      tierIncomeBonus += tBonus;
    }
    const _keepR = (II.settlement && II.settlement.incomeKeep) ? II.settlement.incomeKeep(region) : 1;
    if (_keepR < 1) {
      const pacCut = Math.floor(regional * (1 - _keepR));
      if (pacCut > 0) {
        pacificationPenalty -= pacCut;
        regional -= pacCut;
      }
    }
  });

  // Romanization trickle: +N Au/turn per region at/above the integration threshold.
  let romanizationBonus = 0;
  if (typeof romanizationIncomeBonus === 'function') {
    playerRegions().forEach(region => {
      let rz = romanizationIncomeBonus(region);
      const _keepZ = (II.settlement && II.settlement.incomeKeep) ? II.settlement.incomeKeep(region) : 1;
      if (_keepZ < 1) {
        const z0 = rz;
        rz = Math.floor(rz * _keepZ);
        pacificationPenalty -= z0 - rz;
      }
      romanizationBonus += rz;
    });
  }

  const _econBr = (typeof window !== 'undefined' && window.ECON_CONSTANTS) || { perCityStipend: 15 };
  const cityCount = playerRegions().length;
  const civicStipend = cityCount * (_econBr.perCityStipend || 0);

  // Pre-exhaustion subtotal
  const subtotal = baseTotal + winterPenalty + pacificationPenalty + roadBonus + traitBonus + buildingsBonus + tierIncomeBonus + romanizationBonus + civicStipend;

  // War exhaustion penalty (applied to subtotal)
  const exhaustMult = (1 - G.warExhaustion * 0.003);
  const afterExhaust = Math.floor(subtotal * exhaustMult);
  const exhaustPenalty = afterExhaust - subtotal; // negative

  // General Statesman income skill: Tax Collector (state_t1) +10 Au/turn
  let generalBonus = 0;
  for (const gen of Object.values(G.generals)) {
    if (!gen || !Array.isArray(gen.skills)) continue;
    if (gen.faction) continue;   // the player's generals only (G.generals is global): an enemy's home you took paid you
    const r = R(gen.homeRegionId);
    if (!r || r.owner !== playerKey()) continue;
    if (gen.skills.includes('state_t1')) generalBonus += 10;
    generalBonus += _admiralHarbourDues(gen);
  }

  const total = afterExhaust + generalBonus;
  const _missionIncomeBuff = (typeof getMissionBuffValue === 'function') ? getMissionBuffValue('global_income') : 0;
  const missionIncomeBonus = _missionIncomeBuff > 0 ? Math.floor(total * _missionIncomeBuff) : 0;

  // Politics: Consul / Caesar / interregnum income multiplier (one row).
  let politicsDelta = 0;
  if (window.politics && typeof politics.activeModifiers === 'function') {
    const _pm = politics.activeModifiers().cityIncomeMult;
    if (typeof _pm === 'number' && _pm !== 1) {
      politicsDelta = Math.floor((total + missionIncomeBonus) * _pm) - (total + missionIncomeBonus);
    }
  }

  // Missions: mechanic-unlock income multiplier (one row).
  let unlockDelta = 0;
  if (typeof missionUnlockEcon === 'function') {
    const _um = missionUnlockEcon().incomeMult;
    if (typeof _um === 'number' && _um !== 1) {
      const baseForUnlock = total + missionIncomeBonus + politicsDelta;
      unlockDelta = Math.floor(baseForUnlock * _um) - baseForUnlock;
    }
  }

  // Difficulty: the player income dial (Easy +15% / Normal 1.0 / Hard -20%).
  // calculateTotalIncome() applies this last, after missions/politics/unlocks —
  // the breakdown omitted it, so on Hard the tooltip over-stated the real net by
  // exactly the dial (e.g. 707 gross -> tooltip +464 vs topbar +322).
  let difficultyDelta = 0;
  const _dmBr = (window.II && II.difficulty && typeof II.difficulty.player === 'function')
    ? II.difficulty.player().incomeMult : 1;
  if (_dmBr !== 1) {
    const baseForDiff = total + missionIncomeBonus + politicsDelta + unlockDelta;
    difficultyDelta = Math.floor(baseForDiff * _dmBr) - baseForDiff;
  }

  const armyUpkeep = sumPlayerArmyUpkeepGold();
  const grandTotal = total + missionIncomeBonus + politicsDelta + unlockDelta
    + difficultyDelta - armyUpkeep;

  const rows = [];
  rows.push({ label: 'Base (cities)', value: baseTotal,       kind: 'pos' });
  if (winterPenalty   < 0) rows.push({ label: 'Winter penalty', value: winterPenalty, kind: 'neg' });
  if (pacificationPenalty < 0) rows.push({ label: 'Resistance', value: pacificationPenalty, kind: 'neg' });
  if (roadBonus       > 0) rows.push({ label: 'Roads',          value: roadBonus,     kind: 'pos' });
  if (buildingsBonus  > 0) rows.push({ label: 'Buildings',      value: buildingsBonus, kind: 'pos' });
  if (synergyBonus    > 0) rows.push({ label: 'City synergies', value: synergyBonus, kind: 'pos' });
  if (tierIncomeBonus > 0) rows.push({ label: 'City tiers',     value: tierIncomeBonus, kind: 'pos' });
  if (civicStipend    > 0) rows.push({ label: 'Civic stipend',  value: civicStipend,   kind: 'pos' });
  if (romanizationBonus > 0) {
    const _rzLab = romanizationLabels().noun;
    rows.push({ label: _rzLab, value: romanizationBonus, kind: 'pos' });
  }
  if (traitBonus      > 0) rows.push({ label: 'Trait bonuses',  value: traitBonus,    kind: 'pos' });
  if (exhaustPenalty  < 0) rows.push({ label: 'War exhaustion', value: exhaustPenalty, kind: 'neg' });
  if (generalBonus    > 0) rows.push({ label: 'Generals',       value: generalBonus,  kind: 'pos' });
  if (missionIncomeBonus > 0) rows.push({ label: 'Missions', value: missionIncomeBonus, kind: 'pos' });
  if (politicsDelta !== 0) {
    const _inter = !!(window.politics && G.politics && politics.vacancyActive());
    rows.push({ label: _inter ? 'Politics / ' + politics.say('vacancyName') : 'Politics', value: politicsDelta, kind: politicsDelta < 0 ? 'neg' : 'pos' });
  }
  if (unlockDelta !== 0) rows.push({ label: 'Mission unlocks', value: unlockDelta, kind: unlockDelta < 0 ? 'neg' : 'pos' });
  if (difficultyDelta !== 0) {
    const _lvl = (typeof G !== 'undefined' && G && G.difficulty) || 'normal';
    rows.push({ label: 'Difficulty (' + _lvl.charAt(0).toUpperCase() + _lvl.slice(1) + ')',
                value: difficultyDelta, kind: difficultyDelta < 0 ? 'neg' : 'pos' });
  }
  const _gMult = (II.missions && II.missions.upkeepMult) ? II.missions.upkeepMult() : 1;   // as the upkeep's sum has it
  const garrisonUpkeep = (II.settlement && II.settlement.garrisonUpkeep) ? Math.min(armyUpkeep, Math.round(II.settlement.garrisonUpkeep() * _gMult)) : 0;
  if (armyUpkeep - garrisonUpkeep > 0) rows.push({ label: 'Army upkeep', value: -(armyUpkeep - garrisonUpkeep), kind: 'neg' });
  if (garrisonUpkeep > 0) rows.push({ label: 'Garrisons', value: -garrisonUpkeep, kind: 'neg' });
  return { rows, total: grandTotal, gross: grandTotal + armyUpkeep };
}

// Wire the hover behaviour. Call once at startup.
function _initIncomeTooltip() {
  const stat = document.getElementById('treasury-stat');
  const tip  = document.getElementById('income-breakdown-tip');
  const rows = document.getElementById('income-breakdown-rows');
  if (!stat || !tip || !rows) return;
  const refresh = () => {
    const { rows: items, total } = incomeBreakdownCached();
    let html = '';
    items.forEach(r => {
      const sign = r.value > 0 ? '+' : '';
      html += '<div class="tb-tip__row"><span>' + r.label + '</span><span class="tb-tip__v--' +
              (r.kind === 'neg' ? 'neg' : 'pos') + '">' + sign + r.value + ' Au</span></div>';
    });
    const netSign = total >= 0 ? '+' : '';
    html += '<div class="tb-tip__row tb-tip__total' + (total >= 0 ? '' : ' tb-tip__total--neg') + '">' +
            '<span>Total / turn</span><span>' + netSign + total + ' Au</span></div>';
    rows.innerHTML = html;
  };
  stat.addEventListener('mouseenter', () => { refresh(); tip.hidden = false; });
  stat.addEventListener('mouseleave', () => { tip.hidden = true; });
}

// ── Small math + string helpers (Phase 7 consolidation) ───────────────────
// Promoted to utils.js from inline use across many files so future code has
// one canonical home. Existing inline `Math.max(min, Math.min(val, max))` /
// `Math.hypot(dx, dy)` patterns keep working unchanged — these are additive.

/** Clamp `v` to the inclusive range [min, max]. */
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/** Linear interpolate between a and b by t (0..1). No clamping on t. */
function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Euclidean distance between (x1,y1) and (x2,y2). */
function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

/** HTML-safe-escape a string for insertion into innerHTML. Promoted from
 *  missions-ui.js in the 2026-05 cleanup so it's available to every module. */
function escapeHtml(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Device px per CSS px as the screen shows them. A phone reports its own density (~2.6), but
 *  the touch build lays out 1,800 px wide and is shrunk to fit the screen, so a canvas sized by
 *  devicePixelRatio alone holds 2–4× the pixels the screen has and is scaled down again. */
function screenDpr() {
  const dpr = window.devicePixelRatio || 1;
  if (!(document.body && document.body.classList.contains('is-touch-build'))) return dpr;
  return Math.max(1, dpr * Math.min(1, Math.max(screen.width, screen.height) / (window.innerWidth || 1800)));
}

window.clamp = clamp;
window.lerp = lerp;
window.dist = dist;
window.escapeHtml = escapeHtml;

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.utils = Object.assign(II.utils || {}, {
  // Lookups
  R: window.R, adj: window.adj, fac: window.fac, season: window.season,
  // The calendar
  yearOf, yearLabel, dateOf,
  // Player / region identity
  playerCampaignFactionId: window.playerCampaignFactionId,
  playerKey:               playerKey,
  isPlayerKey:             isPlayerKey,
  aiDoctrineFor:           aiDoctrineFor,
  aiGreatPowerKeys:        aiGreatPowerKeys,
  prefersReducedMotion:    prefersReducedMotion,
  playerHomeProvinceKey:   window.playerHomeProvinceKey,
  regionOwnedByPlayer:     window.regionOwnedByPlayer,
  // Income
  calculateTotalIncome:    window.calculateTotalIncome,
  regionNetIncome:         regionNetIncome,
  regionIncomeParts:       regionIncomeParts,
  markIncomeDirty:         window.markIncomeDirty,
  markOwnershipDirty:      window.markOwnershipDirty,
  // Math + string helpers (Phase 7)
  clamp:                   clamp,
  lerp:                    lerp,
  dist:                    dist,
  escapeHtml:              escapeHtml,
  screenDpr:               screenDpr,
  // Save migration
});

