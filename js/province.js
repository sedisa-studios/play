// ── PROVINCE SYSTEM ───────────────────────────────────────────────────────────
// Each region on the main map is a "province" containing 2–3 towns.
// Clicking a region opens the province view showing individual towns.
// Capital towns use the existing animated battle system.
// Minor towns resolve instantly (quick battle, no animation).
//
// Town types and their bonuses (applied while Rome-owned):
//   capital  — main province seat; must be held to "control" the province
//   port     — +income each turn
//   barracks — +troops or +cavalry each turn
//   mine     — +income each turn
//   farm     — +income each turn
//   temple   — reduces unrest each turn


// ── BUILDING SYSTEM ──────────────────────────────────────────────────────────
// BUILDING_DEFS was removed 2026-08-30: a second, older description table with
// zero readers whose text contradicted BUILDING_CATALOG (it called Temple
// "-5 unrest per turn (global)" against the catalogue's -3/-6/-10 local). The
// catalogue is the only description source; display names and flavour lines are
// read through II.flavour.building (the catalogue under a faction's overrides).
// PV_BUILDING_META, a third table of names and unreachable descs, went 2026-10-23.
// ── §12.6 BUILDINGS — slot calc, init, income bonuses ─────────────────────


function initBuildings() {
  syncProvinceSeats();
  // CITY-AS-REGION model: each region (in G.regions) IS a city. This function:
  //   1. Attaches a `buildings` object to every city-region (capital cities get
  //      starter Barracks + Market Lv1; secondary cities start empty).
  //   2. Sets up the legacy compatibility shim: G.townData (aliased to
  //      G.regions entries by id).
  //   3. Gives faction starting-capitals a pre-built Fort Lv1.
  //
  // All gameplay state (troops, cavalry, owner) lives directly on the region
  // object now. There is no syncing — cities ARE regions.

  G.townData    = {};
  G.townActions = {};

  // [1] Attach buildings to each city-region (flat integer levels — see
  //     city-building.md §1 shape decision). Capital starts with Barracks +
  //     Market Lv1; all catalog ids present at 0.
  for (const region of G.regions) {
    const isCapital = region.capital === true;
    region.buildings = {
      barracks:      isCapital ? 1 : 0,
      stable:        0,
      archery_range: 0,
      market:        isCapital ? 1 : 0,
      granary:       0,
      temple:        0,
    };
    region.construction = [];
    // Legacy shim: G.townData[id] points at the same object as G.regions[id]
    G.townData[region.id] = region;
  }
  // Add every new catalog id at level 0 + normalise.
  if (typeof normalizeCityBuildingState === 'function') normalizeCityBuildingState();

  // [2] Faction starting-capitals get Fort Lv1
  factionHomeProvinces().forEach(pid => {
    const cap = provinceCapital(pid);
    if (cap) cap.fort = 1;
  });

  // [3] All regions the player starts owning already have a Colonia — these
  //     are established Roman (or player-faction) territories, not fresh conquests.
  //     initBuildings runs after seatPlayerFaction in startCampaign(), so the player's
  //     key is known at this point.
  for (const region of G.regions) {
    if (region.owner === II.utils.playerKey()) region._romzColoniaBonus = true;
  }

  // [3b] The ports with a Harbor at the start (data-starts.js START_HARBOURS). Their ships are the campaign's
  //      start (II.starts.seed): this runs on the title's world too, and twice into a new campaign.
  const harbours = (typeof START_HARBOURS !== 'undefined') ? START_HARBOURS : {};
  for (const region of G.regions) {
    if (region && region.buildings && harbours[region.id]) {
      region.buildings.harbor = Math.max(region.buildings.harbor || 0, harbours[region.id]);
    }
  }

  // [3c] …and whatever else the date gives a town (START_BUILDINGS).
  for (const region of G.regions) {
    const own = START_BUILDINGS[region.id];
    for (const b in own) region.buildings[b] = Math.max(region.buildings[b] || 0, own[b]);
  }

  // Stamp the rebalance version on a fresh campaign so a later load of its
  // auto-save doesn't needlessly re-run the one-time tier migration.
  if (typeof reseedCityTiersOnce === 'function') reseedCityTiersOnce();
}

// ── §12.6b CITY-BUILDING (CB-PR1) — flat-level normalize + helpers ─────────
// Lazy migration for BOTH new games (called from initBuildings) and loaded
// saves (called from loadGame): coerce every building value to an integer
// level (old booleans true→1 / false→0), ensure every catalog id exists at
// ≥0, and guarantee region.construction is an array. Idempotent.
function normalizeCityBuildingState() {
  if (typeof G === 'undefined' || !G || !Array.isArray(G.regions)) return;
  const catKeys = (typeof BUILDING_CATALOG !== 'undefined') ? Object.keys(BUILDING_CATALOG) : [];
  for (const region of G.regions) {
    if (!region) continue;
    if (!region.buildings || typeof region.buildings !== 'object') region.buildings = {};
    const b = region.buildings;
    // Coerce existing values to int levels.
    for (const k of Object.keys(b)) {
      const v = b[k];
      if (v === true) b[k] = 1;
      else if (v === false || v == null) b[k] = 0;
      else { const n = Math.floor(Number(v)); b[k] = isNaN(n) || n < 0 ? 0 : n; }
    }
    // Ensure every catalog id is present (default 0).
    for (const k of catKeys) { if (typeof b[k] !== 'number') b[k] = 0; }
    // Construction queue is a sibling array on the region.
    if (!Array.isArray(region.construction)) region.construction = [];
    // CB-PR2: lazy-init tier / population / baseGarrison from the §1.5 heuristic.
    if (typeof region.tier !== 'number' || region.tier < 1 || region.tier > 5) {
      const seed = _cityStartingTierSeed(region);
      region.tier = seed.tier;
      if (typeof region.population !== 'number') region.population = seed.pop;
    }
    if (typeof region.population !== 'number') region.population = 8;
    if (!region.baseGarrison || typeof region.baseGarrison !== 'object') {
      region.baseGarrison = { inf:0, cav:0, arc:0 };
    } else {
      ['inf','cav','arc'].forEach(k => {
        if (typeof region.baseGarrison[k] !== 'number') region.baseGarrison[k] = 0;
      });
    }
    // Keep the legacy townData alias pointing at the region object.
    if (G.townData) G.townData[region.id] = region;
  }
}

// The faction *political* home provinces (rows with `homeCapital`, data-world.js §2). The
// capital city of each of these is the faction's one Tier-5 Capital. Every OTHER
// `capital:true` node is just a province ("Regional") capital → Tier 3 City, not Tier 5.
let _homeProvinces = null;
II.startDates.onChange(() => { _homeProvinces = null; });
function factionHomeProvinces() {
  return _homeProvinces || (_homeProvinces = Object.values(FACTION_DATA).filter(f => f.homeCapital).map(f => f.homeProvince));
}

/** True iff `region` is its faction's political home capital. */
function isFactionHomeCapital(region) {
  if (!region || region.capital !== true) return false;
  const pid = region.province || region.provinceId;
  return factionHomeProvinces().indexOf(pid) !== -1;
}
window.isFactionHomeCapital = isFactionHomeCapital;

/** Role label: faction home = "Capital" (Tier 5), other province capital =
 *  "Regional Capital", everything else = its tier name (Village/Town/City/…). */
function pvCityRoleLabel(region) {
  if (!region) return '';
  if ((region.tier || 1) >= 5 || isFactionHomeCapital(region)) return 'Capital';
  if (region.capital === true) return 'Regional Capital';
  return (typeof cityTierName === 'function') ? cityTierName(region) : 'Town';
}
window.pvCityRoleLabel = pvCityRoleLabel;

// §1.5 starting-tier heuristic. `region.startingTier` (from data.js) overrides.
// `region.capital === true` marks a PROVINCE capital (35 of them); only the 7
// faction political homes are Tier-5 Capitals — the rest are Tier-3 "Regional
// Capitals" (faction-owned) or Tier-2 Towns (tribal/independent).
function _cityStartingTierSeed(region) {
  const _popFor = { 1:8, 2:35, 3:80, 4:130, 5:220 };
  if (typeof region.startingTier === 'number') {
    const t = Math.max(1, Math.min(5, region.startingTier));
    return { tier: t, pop: _popFor[t] };
  }
  // §21b history-weighted per-node overrides (single source of truth in data.js).
  const ov = (typeof STARTING_TIER_OVERRIDES !== 'undefined') ? STARTING_TIER_OVERRIDES[region.id] : null;
  if (typeof ov === 'number') {
    const t = Math.max(1, Math.min(5, ov));
    return { tier: t, pop: _popFor[t] };
  }
  if (isFactionHomeCapital(region)) return { tier: 5, pop: 220 };
  const indep = (typeof isIndependentOwner === 'function') && isIndependentOwner(region.owner);
  const isProvCap = region.capital === true;
  if (!indep && region.owner && region.owner !== 'neutral') {
    return isProvCap ? { tier: 3, pop: 80 } : { tier: 2, pop: 40 };
  }
  // independent / tribal / neutral
  return isProvCap ? { tier: 2, pop: 35 } : { tier: 1, pop: 12 };
}

// One-time save migration: older saves (and saves made before the §21b
// rebalance / the all-province-capitals-are-Tier-5 bug fix) carry wrong tiers.
// Re-seed every region from the corrected heuristic + override table exactly
// once per save. Guarded by G._cbTierSeedVersion so it never repeats.
//   • a conquered faction-home keeps the capture rule (T5 → T4 unless it's the
//     player's own political home);
//   • population is only clamped DOWN when a city's tier drops (so an inflated
//     pop from the old bug can't make a Village instantly promotable); a tier
//     that stays/rises keeps its population (no punishment for real growth).
const _CB_TIER_SEED_VERSION = 2;
function reseedCityTiersOnce() {
  if (typeof G === 'undefined' || !G || !Array.isArray(G.regions)) return;
  if (G._cbTierSeedVersion === _CB_TIER_SEED_VERSION) return;
  let homeId = null;
  try {
    const hp = (typeof playerHomeProvinceKey === 'function') ? playerHomeProvinceKey() : 'rome';
    const cap = (typeof provinceCapital === 'function') ? provinceCapital(hp) : null;
    homeId = cap ? cap.id : null;
  } catch (e) {}
  for (const region of G.regions) {
    if (!region) continue;
    const oldTier = (typeof region.tier === 'number') ? region.tier : 1;
    const seed = _cityStartingTierSeed(region);
    let t = seed.tier;
    // A faction-home capital the PLAYER holds but which isn't their own
    // political home was conquered → it can't be a 2nd Capital (T5 → T4).
    if (t === 5 && region.owner === II.utils.playerKey() && region.id !== homeId) t = 4;
    region.tier = t;
    if (typeof markIncomeDirty === 'function') markIncomeDirty();   // tier changes income
    if (t < oldTier) {
      region.population = Math.min(
        (typeof region.population === 'number') ? region.population : seed.pop, seed.pop);
    } else if (typeof region.population !== 'number') {
      region.population = seed.pop;
    }
  }
  G._cbTierSeedVersion = _CB_TIER_SEED_VERSION;
}
window.reseedCityTiersOnce = reseedCityTiersOnce;

/** Display name for a region's tier (e.g. "City"). */
function cityTierName(region) {
  const t = (region && region.tier) || 1;
  return (typeof TIER_NAMES !== 'undefined' && TIER_NAMES[t]) || ('Tier ' + t);
}
window.cityTierName = cityTierName;

/** Population needed to promote into the next tier, or null at max tier. */
function nextTierThreshold(region) {
  const t = (region && region.tier) || 1;
  if (t >= 5) return null;
  return (typeof TIER_POP_THRESHOLDS !== 'undefined' && TIER_POP_THRESHOLDS[t + 1]) || null;
}
window.nextTierThreshold = nextTierThreshold;

/** Base-garrison cap object {inf,cav,arc} for a region's current tier. */
function tierGarrisonCap(region) {
  const t = (region && region.tier) || 1;
  const tbl = (typeof TIER_GARRISON_CAP !== 'undefined') ? TIER_GARRISON_CAP : null;
  return (tbl && tbl[t]) || { inf:0, cav:0, arc:0 };
}
window.tierGarrisonCap = tierGarrisonCap;

// Per-turn population delta for a player-owned region (§1.5 modifiers).
function cityPopulationDelta(region) {
  if (!region || region.owner !== II.utils.playerKey()) return 0;
  const b = workingBuildings(region);
  let d = 1; // base (peace, player-owned)
  if (b.granary > 0) d += 1;
  if (b.farm > 0)    d += (b.farm >= 2 ? 2 : 1);
  if (b.aqueduct > 0) d += 2;
  if (b.market >= 2) d += 1;
  if (b.temple >= 1) d += 0.5;
  const rt = (typeof REGION_TRAITS !== 'undefined') ? REGION_TRAITS : {};
  const pid = region.province || region.provinceId;
  const tHere = (rt[region.id] && rt[region.id].type) || null;
  const tProv = (pid && rt[pid] && rt[pid].type) || null;
  if (tHere === 'fertile' || tProv === 'fertile') d += 1;
  if (typeof G !== 'undefined' && G) {
    if (G.sieges && G.sieges[region.id]) d -= 3;
    if ((G.warExhaustion || 0) > 30) d -= 1;
  }
  if ((region.romanization || 0) >= 60) d += 0.5;
  if (typeof region._romzPostRebellionUntilTurn === 'number'
      && G && (G.turn || 0) < region._romzPostRebellionUntilTurn) d -= 1;
  return d;
}
window.cityPopulationDelta = cityPopulationDelta;

// End-of-turn: grow population (no auto-promote — promotion is manual, CB-PR3).
function tickPopulationEndOfTurn(region) {
  if (!region || region.owner !== II.utils.playerKey()) return;
  if (typeof regionIsPacifying === 'function' && regionIsPacifying(region)) return;
  const d = cityPopulationDelta(region);
  region.population = Math.max(0, (region.population || 0) + d);
}
window.tickPopulationEndOfTurn = tickPopulationEndOfTurn;

// End-of-turn: auto base-garrison. Increments the region's REAL garrison
// counts (so it is defensively meaningful in every battle path with no
// battle.js change — see city-building.md §1.5 reconciliation), tracking the
// cumulative auto-contribution per tenure in region.baseGarrison up to the
// tier cap. Paused while pacifying or besieged; reset on capture.
// CB-PR3: eligibility for the manual Promote City action.
// Returns { ok, reason, nextTier, cost, threshold }.
function canPromote(region) {
  const out = { ok:false, reason:'', nextTier:null, cost:0, threshold:0 };
  if (!region) { out.reason = 'No city'; return out; }
  const t = region.tier || 1;
  if (region.owner !== II.utils.playerKey()) { out.reason = 'Not your city'; return out; }
  if (t >= 5) { out.reason = 'Already at the highest tier'; return out; }
  const next = t + 1;
  out.nextTier = next;
  out.threshold = (typeof TIER_POP_THRESHOLDS !== 'undefined' && TIER_POP_THRESHOLDS[next]) || 0;
  out.cost = (typeof TIER_PROMOTE_COST !== 'undefined' && TIER_PROMOTE_COST[next]) || 0;
  // Tier 5 (political Capital) is exclusive to the faction's capital city.
  if (next === 5 && region.capital !== true) {
    out.reason = 'Only the faction capital can become a Capital (Tier V)';
    return out;
  }
  if (typeof regionIsPacifying === 'function' && regionIsPacifying(region)) {
    out.reason = 'City is locked'; return out;
  }
  if (G.townActions && G.townActions[region.id]) {
    out.reason = 'City has already acted this turn'; return out;
  }
  if ((region.population || 0) < out.threshold) {
    out.reason = 'Population ' + Math.floor(region.population || 0) + ' / ' + out.threshold + ' needed';
    return out;
  }
  if ((G.gold || 0) < out.cost) {
    out.reason = 'Need ' + out.cost + ' Au'; return out;
  }
  out.ok = true;
  return out;
}
window.canPromote = canPromote;

// CB-PR3: player-triggered tier-up. Spends gold, bumps tier, consumes the
// city's per-turn action slot. Returns true on success.
window.promoteCity = function (regionId) {
  const region = R(regionId);
  if (!region) return false;
  const c = canPromote(region);
  if (!c.ok) { II.topbar.hint(region.name + ': ' + c.reason + '.'); return false; }
  actions.spendGold(c.cost, 'promote_city');
  region.tier = c.nextTier;
  if (typeof markIncomeDirty === 'function') markIncomeDirty();   // tier changes income
  if (!G.townActions) G.townActions = {};
  G.townActions[regionId] = true;
  const nm = (typeof TIER_NAMES !== 'undefined' && TIER_NAMES[region.tier]) || ('Tier ' + region.tier);
  if (typeof SFX !== 'undefined' && SFX.build) SFX.build();
  if (typeof log === 'function') log(region.name + ' promoted to ' + nm + ' (Tier ' + region.tier + ')!', 'go');
  if (typeof updateTopbar === 'function') updateTopbar();
  if (typeof refresh === 'function') refresh();
  return true;
};

function refillBaseGarrisonEndOfTurn(region) {
  if (!region || region.owner !== II.utils.playerKey()) return;
  if (typeof regionIsPacifying === 'function' && regionIsPacifying(region)) return;
  if (typeof G !== 'undefined' && G && G.sieges && G.sieges[region.id]) return;
  if (!region.baseGarrison) region.baseGarrison = { inf:0, cav:0, arc:0 };
  const cap = tierGarrisonCap(region);
  const bg = region.baseGarrison;
  // Grow base garrison toward tier cap (1 per type per turn)
  if (bg.inf < cap.inf) { bg.inf++; region.troops  = (region.troops  || 0) + 1; }
  if (bg.cav < cap.cav) { bg.cav++; region.cavalry = (region.cavalry || 0) + 1; }
  if (bg.arc < cap.arc) { bg.arc++; region.archers = (region.archers || 0) + 1; }
  // Replenish actual garrison if troops were pulled below the base level (1 per type per turn)
  if ((region.troops  || 0) < bg.inf) region.troops   = Math.min(bg.inf,  (region.troops  || 0) + 1);
  if ((region.cavalry || 0) < bg.cav) region.cavalry  = Math.min(bg.cav,  (region.cavalry || 0) + 1);
  if ((region.archers || 0) < bg.arc) region.archers  = Math.min(bg.arc,  (region.archers || 0) + 1);
}
window.refillBaseGarrisonEndOfTurn = refillBaseGarrisonEndOfTurn;
window.normalizeCityBuildingState = normalizeCityBuildingState;

/** Built level of `buildingId` in `region` (0 = not built). */
function buildingLevel(region, buildingId) {
  return (region && region.buildings && Number(region.buildings[buildingId])) || 0;
}
window.buildingLevel = buildingLevel;

/** A building out for repair (an event's fire or quake): it stands, keeps its level and its slot, and
 *  gives nothing until the turn it was hit ends. */
function buildingRepairing(region, buildingId) {
  const t = region && region.repairs && region.repairs[buildingId];
  return t != null && t >= (G.turn || 0) && buildingLevel(region, buildingId) > 0;
}

/** The buildings at work in a city: its built levels, less those out for repair. What a building yields
 *  (income, unrest, growth, romanization, recruits) reads this, not region.buildings. */
function workingBuildings(region) {
  const b = (region && region.buildings) || {};
  if (!region || !region.repairs) return b;
  const out = {};
  for (const id in b) if (!buildingRepairing(region, id)) out[id] = b[id];
  return out;
}
II.province = Object.assign(II.province || {}, { buildingRepairing, workingBuildings });

/** A building's level moved by `n` (an event's fire or quake), never over its top and never under 1:
 *  a fall that would take it lower puts it out for repair for the rest of the turn instead. Returns the
 *  change in level. */
actions.shiftBuilding = function (regionId, buildingId, n) {
  const r = R(regionId), def = BUILDING_CATALOG[buildingId];
  const lv = buildingLevel(r, buildingId);
  if (!r || !def || !n || !lv) return 0;
  const to = Math.max(1, Math.min(def.maxLevel || def.tiers.length, lv + n));
  r.buildings[buildingId] = to;
  if (lv + n < 1) {
    r.repairs = r.repairs || {};
    Object.keys(r.repairs).forEach(id => { if (!buildingRepairing(r, id)) delete r.repairs[id]; });
    r.repairs[buildingId] = G.turn || 0;
  }
  if (typeof markIncomeDirty === 'function') markIncomeDirty();
  return to - lv;
};

/** One level of a building for free, as a council's reward gives it: the first where there is none and a slot is free.
 *  The rules of building hold (canBuildHere). Returns the levels given. */
actions.giveBuilding = function (regionId, buildingId) {
  const r = R(regionId);
  if (!canBuildHere(r, buildingId).ok) return 0;
  r.buildings[buildingId] = buildingLevel(r, buildingId) + 1;
  if (typeof markIncomeDirty === 'function') markIncomeDirty();
  return 1;
};

/** A town's walls set to `level` (0–3), as a scenario's start wants them (Tutorial mode takes its first
 *  battle's town's walls down, tutorial.js). Returns the change. */
actions.setWalls = function (regionId, level) {
  const r = R(regionId);
  if (!r) return 0;
  const was = r.fort || 0;
  r.fort = Math.max(0, Math.min(3, Math.round(level) || 0));
  return r.fort - was;
};
/** …and its garrison: { troops, lightInf, cavalry, archers } (a class left out stays). */
actions.setGarrison = function (regionId, men) {
  const r = R(regionId);
  if (r) ['troops', 'lightInf', 'cavalry', 'archers'].forEach(k => { if (men[k] != null) r[k] = Math.max(0, Math.round(men[k])); });
};

/** Active construction projects for a region (always an array). */
function buildingsInConstruction(region) {
  return (region && Array.isArray(region.construction)) ? region.construction : [];
}
window.buildingsInConstruction = buildingsInConstruction;

/** Building-slot cap for a city. Tier-driven once CB-PR2 sets region.tier;
 *  falls back to the legacy capital(6)/regular(4) split until then. */
function citySlotCap(region) {
  if (!region) return 4;
  if (typeof region.tier === 'number' && typeof TIER_SLOT_CAP !== 'undefined' && TIER_SLOT_CAP[region.tier] != null) {
    return TIER_SLOT_CAP[region.tier];
  }
  return region.capital === true ? 6 : 4;
}
window.citySlotCap = citySlotCap;

/** Slots used = built buildings (slotCost each) + in-progress projects. */
function citySlotsUsed(region) {
  if (!region || !region.buildings) return 0;
  const cat = (typeof BUILDING_CATALOG !== 'undefined') ? BUILDING_CATALOG : null;
  let used = 0;
  for (const [id, lvl] of Object.entries(region.buildings)) {
    if (!(Number(lvl) > 0)) continue;
    const def = cat && cat[id];
    used += def ? (def.slotCost || 1) : 1;
  }
  used += buildingsInConstruction(region).filter(p => buildingLevel(region, p.buildingId) <= 0).length;
  return used;
}
window.citySlotsUsed = citySlotsUsed;

/** A building's site (BUILDING_CATALOG prereq.site): the town is one of them — a mining town ('mine',
 *  its NODES type) or hill country ('hill', its ground in REGION_TERRAIN). The AI's builder asks it too. */
function buildingSiteFits(region, sites) {
  return sites.includes(region.type) || sites.includes(regionTerrainKey(region));
}

/** Can `buildingId` be built/upgraded in `region` right now?
 *  Returns { ok:bool, reason:string }. Pure check — no state mutation. */
function canBuildHere(region, buildingId) {
  if (!region) return { ok:false, reason:'No city selected' };
  const cat = (typeof BUILDING_CATALOG !== 'undefined') ? BUILDING_CATALOG : null;
  const def = cat && cat[buildingId];
  if (!def) return { ok:false, reason:'Unknown building' };
  if (region.owner !== II.utils.playerKey()) return { ok:false, reason:'Not your city' };
  if (typeof regionIsPacifying === 'function' && regionIsPacifying(region)) {
    return { ok:false, reason:'City is locked' };
  }
  if (buildingRepairing(region, buildingId)) return { ok:false, reason:'Under repair' };
  const cur = buildingLevel(region, buildingId);
  const max = def.maxLevel || (def.tiers ? def.tiers.length : 1);
  if (cur >= max) return { ok:false, reason:'Already at max level' };
  // Already queued?
  if (buildingsInConstruction(region).some(p => p.buildingId === buildingId)) {
    return { ok:false, reason:'Already under construction' };
  }
  // Slot check (upgrades of an already-built building don't consume a new slot).
  const isUpgrade = cur > 0;
  if (!isUpgrade && citySlotsUsed(region) >= citySlotCap(region)) {
    return { ok:false, reason:'No free building slots' };
  }
  // Prereqs.
  const pr = def.prereq || {};
  if (pr.tier && (region.tier || (region.capital ? 5 : 1)) < pr.tier) {
    return { ok:false, reason:'Requires city tier ' + pr.tier };
  }
  if (pr.building) {
    for (const [bid, lvl] of Object.entries(pr.building)) {
      if (buildingLevel(region, bid) < lvl) {
        return { ok:false, reason:'Requires ' + II.flavour.building(bid).name + ' Lv ' + lvl };
      }
    }
  }
  if (pr.coastal && !(typeof regionIsCoastal === 'function' && regionIsCoastal(region))) {
    return { ok:false, reason:'Requires a coastal city' };
  }
  if (pr.road && !region.road) return { ok:false, reason:'Requires a road' };
  if (Array.isArray(pr.site) && !buildingSiteFits(region, pr.site)) {
    return { ok:false, reason:'Needs a mining town or hill country' };
  }
  if (pr.unlock && !(typeof hasMissionUnlock === 'function' && hasMissionUnlock(pr.unlock))) {
    return { ok:false, reason:'Locked — mission reward required' };
  }
  return { ok:true, reason:'' };
}
window.canBuildHere = canBuildHere;

// CB-PR4 + city-building.md §6.5 mission coupling — THE single build-cost door.
// Combines, as ONE clamped multiplier:
//   • mission reward buff  G.missions.buffs.building_cost_pct  (negative = cheaper)
//   • capital Forum         −10% empire-wide (catalog forum.effect.buildCostPctEmpire)
// Both feed the same multiplier (never two independent discounts). Floor ×0.5.
function _empireHasForum() {
  if (typeof G === 'undefined' || !G || !Array.isArray(G.regions)) return false;
  for (const r of G.regions) {
    if (r && r.owner === II.utils.playerKey() && (workingBuildings(r).forum || 0) > 0) return true;
  }
  return false;
}
function effectiveBuildCost(region, baseCost) {
  let mult = 1;
  if (typeof getMissionBuffValue === 'function') {
    const b = getMissionBuffValue('building_cost_pct') || 0; // e.g. -0.10
    if (b) mult *= (1 + b);
  }
  if (_empireHasForum()) {
    const cat = (typeof BUILDING_CATALOG !== 'undefined') ? BUILDING_CATALOG : null;
    const fpct = (cat && cat.forum && cat.forum.effect && cat.forum.effect.buildCostPctEmpire) || -0.10;
    mult *= (1 + fpct);
  }
  if (mult < 0.5) mult = 0.5; // clamp total discount
  return Math.max(1, Math.round((baseCost || 0) * mult));
}
window.effectiveBuildCost = effectiveBuildCost;

/** A city of yours with nothing going up, and something you can build or upgrade there and pay for now: what the alert
 *  rail, Tab and the city list call "can build". */
function cityCanBuild(region) {
  if (!region || buildingsInConstruction(region).length) return false;
  return Object.keys(BUILDING_CATALOG).some(id => {
    if (!canBuildHere(region, id).ok) return false;
    const nb = nextBuildTier(region, id);
    return !!nb && G.gold >= effectiveBuildCost(region, nb.tier.cost);
  });
}

/** The next-level tier record for `buildingId` in `region`, or null if maxed. */
function nextBuildTier(region, buildingId) {
  const cat = (typeof BUILDING_CATALOG !== 'undefined') ? BUILDING_CATALOG : null;
  const def = cat && cat[buildingId];
  if (!def || !Array.isArray(def.tiers)) return null;
  const cur = buildingLevel(region, buildingId);
  if (cur >= def.tiers.length) return null;
  return { def, level: cur + 1, tier: def.tiers[cur] }; // tiers[] is 0-indexed by level-1
}
window.nextBuildTier = nextBuildTier;

// CB-PR4: end-of-turn construction tick. Completed projects flip the flat
// building level; War Exhaustion > 40 slows everything by +1 turn.
function tickConstructionEndOfTurn(region) {
  if (!region || !Array.isArray(region.construction) || !region.construction.length) return;
  const turn = (typeof G !== 'undefined' && G) ? (G.turn || 0) : 0;
  const slow = (typeof G !== 'undefined' && G && (G.warExhaustion || 0) > 40);
  const keep = [];
  for (const proj of region.construction) {
    if (slow) proj.completesTurn = (proj.completesTurn || turn) + 1;
    if ((proj.completesTurn || 0) <= turn + 1) {
      region.buildings[proj.buildingId] = Math.max(
        buildingLevel(region, proj.buildingId), proj.targetLevel || 1);
      if (typeof log === 'function') {
        log((region.name || 'A city') + ': ' + II.flavour.building(proj.buildingId).name + ' construction complete.', 'go');
      }
    } else {
      keep.push(proj);
    }
  }
  region.construction = keep;
  if (typeof markIncomeDirty === 'function') markIncomeDirty();
}
window.tickConstructionEndOfTurn = tickConstructionEndOfTurn;

// CB-PR4: cancel an in-progress project, 50% gold refund, slot freed.
window.cancelConstruction = function (regionId, buildingId) {
  const region = R(regionId);
  if (!region || !Array.isArray(region.construction)) return false;
  const idx = region.construction.findIndex(p => p.buildingId === buildingId);
  if (idx < 0) return false;
  const proj = region.construction[idx];
  region.construction.splice(idx, 1);
  const refund = Math.floor((proj.paidCost || 0) * 0.5);
  if (refund > 0) actions.gainGold(refund, 'cancel_construction');
  if (typeof log === 'function') log((region.name || 'City') + ': ' + II.flavour.building(buildingId).name + ' cancelled (+' + refund + ' Au).', 'wa');
  if (typeof refresh === 'function') refresh();
  return true;
};

// ── §12.7 PER-TOWN HELPERS — townsInProvince, syncProvinceAggregate ──────

// ── Per-town helpers ──────────────────────────────────────────────────────────
function townsInProvince(provinceId) {
  // CITY-AS-REGION model: each "town" is now a full G.regions entry.
  // Bridges province grouping (PROVINCE_GROUPS) → gameplay regions (G.regions).
  const group = PROVINCE_GROUPS[provinceId];
  if (!group) return [];
  return group.cityIds.map(cid => R(cid)).filter(Boolean);
}


/** Your cities in a province, summed: { cities, incomePct (buildings and tiers over the land's
 *  income), growth (people a turn), assimilation (a turn) } — the city card's province row (city-dock-card.js). */
function provinceModifiers(provinceId) {
  const mine = townsInProvince(provinceId).filter(t => t.owner === II.utils.playerKey());
  let land = 0, bld = 0, growth = 0, assimilation = 0;
  mine.forEach(t => {
    land += t.income || 0;
    bld += townIncomeBonus(t) + ((typeof TIER_INCOME !== 'undefined' && TIER_INCOME[t.tier]) || 0);
    growth += cityPopulationDelta(t);
    assimilation += romanizationDeltaForRegion(t);
  });
  return { cities: mine.length, incomePct: land > 0 ? Math.round(bld / land * 100) : 0, growth, assimilation };
}
window.provinceModifiers = provinceModifiers;

function provinceCapital(provinceId) {
  const group = PROVINCE_GROUPS[provinceId];
  if (!group) return null;
  return R(group.capitalId) || R(group.cityIds[0]);
}

/** The provinces' seats as this campaign began: a save keeps the seat it was begun with where the map's has moved
 *  since (Pontus's, from Sinope to Amisus, 2026-12-23). On a load and on a new campaign. */
const _PROVINCE_SEATS = Object.fromEntries(Object.keys(PROVINCE_GROUPS).map(pid => [pid, PROVINCE_GROUPS[pid].capitalId]));
// …and who held each town as it began (NODES), for how native it is to you: a Pontus of before that day began with five.
const _OLD_START_OWNERS = { sinope: { province: 'pontus', towns: { sinope: 'pontic', panticapaeum: 'pontic', phanagoria: 'pontic', phasis: 'pontic' } } };
let _startOwners = null;
II.startDates.onChange(() => { _startOwners = null; });
function startOwnerOf(regionId) {
  if (!_startOwners) _startOwners = new Map(NODES.map(n => [n.id, n.owner]));
  if (II.startDates.now() === II.startDates.FIRST) for (const seat in _OLD_START_OWNERS) {
    const o = _OLD_START_OWNERS[seat];
    if (o.towns[regionId] && PROVINCE_GROUPS[o.province].capitalId === seat) return o.towns[regionId];
  }
  return _startOwners.get(regionId) || null;
}
/** Whose town it was to begin with, for how native it is to its holder: its holder's on turn 1, or its own people's where
 *  that holder ruled strangers (START_FOREIGN). */
function startNativeOf(regionId) {
  if (!(regionId in START_FOREIGN)) return startOwnerOf(regionId);
  return TOWN_PEOPLES[regionId] || nativeIndependentOwnerForRegion(NODES.find(n => n.id === regionId));
}
function syncProvinceSeats() {
  const own = II.startDates.record().provinces || {};     // (the date's own seats)
  Object.keys(PROVINCE_GROUPS).forEach(pid => {
    const now = NODES.find(n => n.province === pid && n.capital), then = G.regions.find(r => r.province === pid && r.capital === true);
    PROVINCE_GROUPS[pid].capitalId = now && then && then.id !== now.id ? then.id : (own[pid] && own[pid].capitalId) || _PROVINCE_SEATS[pid];
  });
}

// Recompute region.troops / cavalry / archers / buildings aggregate from towns.
// Keep region.fort / region.road in sync with the CAPITAL town (province headline).
function syncProvinceAggregate(_id) {
  // CITY-AS-REGION model: cities ARE regions. Nothing to aggregate up —
  // region.troops/cavalry/etc. ARE the city's values directly. No-op for
  // backward compatibility with legacy call sites.
}

function townSlotsUsed(town) {
  if (!town || !town.buildings) return 0;
  const b = town.buildings;
  return (b.barracks?1:0)+(b.stable?1:0)+(b.archery_range?1:0)+(b.market>0?1:0)+(b.granary?1:0)+(b.temple?1:0);
}

// Your towns with a road beside this one over land (utils.js adj; bug list C18: it read an ADJ nothing defined, so 0).
function roadLinkedOwnedNeighborCount(town) {
  if (!town || !town.road) return 0;
  let n = 0;
  II.utils.adj(town.id).forEach(id => {
    const other = R(id);
    if (other && other.owner === town.owner && other.road) n++;
  });
  return n;
}
window.roadLinkedOwnedNeighborCount = roadLinkedOwnedNeighborCount;

/* City building synergies (surfaced 2026-08-30). These were four if-blocks
   that tested and described in the same breath, so the only question they could
   answer was "what is active here" — which is why nothing could ever tell the
   player a pair existed before they stumbled into it. One table now drives both
   that question and "what would completing this building turn on".
   Each def: active(buildings, town) is the predicate; value(buildings, town)
   returns the bonus fields merged into the result. Output shape and order are
   unchanged, so cityIncomeSynergyBonus / cityRomanizationSynergyMult are
   untouched. */
const CITY_SYNERGY_DEFS = [
  {
    key: 'granary_market',
    get label() { return II.flavour.building('granary').name + ' + ' + II.flavour.building('market').name; },
    desc: '+20% market income in this city',
    active: (b) => (Math.max(0, Number(b.market) || 0)) > 0 && (b.granary || 0) > 0,
    value: (b) => {
      const m = (typeof BUILDING_INCOME !== 'undefined' && BUILDING_INCOME && BUILDING_INCOME.market) ? BUILDING_INCOME.market : [0,20,38,64];
      const marketLvl = Math.max(0, Number(b.market) || 0);
      const marketBase = m[Math.max(0, Math.min(m.length - 1, marketLvl))] || 0;
      return { incomeBonus: Math.round(marketBase * 0.20) };
    },
  },
  {
    key: 'mine_road',
    label: 'Mine + Road',
    desc: '+10 Au / turn from connected extraction',
    active: (b, town) => (b.mine || 0) > 0 && !!town.road,
    value: () => ({ incomeBonus: 10 }),
  },
  {
    key: 'harbor_trade_post',
    get label() { return II.flavour.building('harbor').name + ' + ' + II.flavour.building('trade_post').name; },
    desc: '+5 Au / turn per road-linked same-owner neighbour',
    active: (b) => (b.trade_post || 0) > 0 && (b.harbor || 0) > 0,
    value: (b, town) => ({ incomeBonus: roadLinkedOwnedNeighborCount(town) * 5 }),
  },
  {
    key: 'aqueduct_temple',
    get label() { return II.flavour.building('aqueduct').name + ' + ' + II.flavour.building('temple').name; },
    get desc() { return '+5% local ' + II.flavour.t('assimilation.noun').toLowerCase() + ' rate'; },
    active: (b) => (b.aqueduct || 0) > 0 && (Number(b.temple) || 0) >= 2,
    value: () => ({ romanizationMult: 0.05 }),
  },
];
window.CITY_SYNERGY_DEFS = CITY_SYNERGY_DEFS;

function cityBuildingSynergies(town) {
  const out = [];
  if (!town || !town.buildings) return out;
  const b = workingBuildings(town);
  for (const def of CITY_SYNERGY_DEFS) {
    if (!def.active(b, town)) continue;
    out.push(Object.assign({ key: def.key, label: def.label, desc: def.desc }, def.value(b, town)));
  }
  return out;
}
window.cityBuildingSynergies = cityBuildingSynergies;

/**
 * Which not-yet-active synergy would raising `buildingId` to `level` switch on?
 * Runs the SAME active() predicates against a scratch copy of the city's
 * buildings rather than re-declaring each pair's requirements, so a picker hint
 * can never promise a bonus the city would not actually get. Returns the def or
 * null. Requirements that are not a building choice (Mine + Road needs a road)
 * simply never flip, because the probe leaves the town untouched.
 */
function citySynergyOnBuild(town, buildingId, level) {
  if (!town || !town.buildings || !buildingId) return null;
  const b = town.buildings;
  const probe = Object.assign({}, b);
  probe[buildingId] = Math.max(Number(b[buildingId]) || 0, Number(level) || 1);
  for (const def of CITY_SYNERGY_DEFS) {
    if (def.active(b, town)) continue;
    if (def.active(probe, town)) return def;
  }
  return null;
}
window.citySynergyOnBuild = citySynergyOnBuild;

function cityIncomeSynergyBonus(town) {
  return cityBuildingSynergies(town).reduce((sum, syn) => sum + (syn.incomeBonus || 0), 0);
}
window.cityIncomeSynergyBonus = cityIncomeSynergyBonus;

function empireForumBasilicaUnrestReduction() {
  if (typeof G === 'undefined' || !G || !Array.isArray(G.regions) || !(typeof _empireHasForum === 'function' && _empireHasForum())) return 0;
  let n = 0;
  G.regions.forEach(r => {
    if (r && r.owner === II.utils.playerKey() && (workingBuildings(r).basilica || 0) > 0) n++;
  });
  return n * 2;
}
window.empireForumBasilicaUnrestReduction = empireForumBasilicaUnrestReduction;

function cityRomanizationSynergyMult(town) {
  return cityBuildingSynergies(town).reduce((m, syn) => m + (syn.romanizationMult || 0), 0);
}
window.cityRomanizationSynergyMult = cityRomanizationSynergyMult;

function cityUnrestReductionPerTurn(town) {
  if (!town || !town.buildings) return 0;
  const b = workingBuildings(town);
  const templeLvl = Math.max(0, Number(b.temple) || 0);
  const templeTable = (((typeof BUILDING_CATALOG !== 'undefined') && BUILDING_CATALOG.temple && BUILDING_CATALOG.temple.effect && BUILDING_CATALOG.temple.effect.unrestByLevel) || [0,3,6,10]);
  const templeReduction = templeLvl > 0 ? (templeTable[templeLvl - 1] || 0) : 0;
  const basilicaReduction = (b.basilica || 0) > 0 ? ((((typeof BUILDING_CATALOG !== 'undefined') && BUILDING_CATALOG.basilica && BUILDING_CATALOG.basilica.effect && BUILDING_CATALOG.basilica.effect.unrestFlat) || 2)) : 0;
  return templeReduction + basilicaReduction;
}
window.cityUnrestReductionPerTurn = cityUnrestReductionPerTurn;

function townIncomeBonus(town) {
  if (!town || !town.buildings) return 0;
  const b = workingBuildings(town);
  const bi = (typeof BUILDING_INCOME !== 'undefined' && BUILDING_INCOME) ? BUILDING_INCOME : { market: [0, 20, 38, 64], granary: 5 };
  let bonus = 0;
  const marketTable = bi.market || [0, 20, 38, 64];
  const marketLvl = Math.max(0, Math.min(marketTable.length - 1, Number(b.market) || 0));
  if (marketLvl > 0) bonus += marketTable[marketLvl] || 0;
  if ((b.granary || 0) > 0) bonus += (bi.granary || 5);
  if ((b.mine || 0) > 0) bonus += 20;
  if ((b.farm || 0) > 0) bonus += [0, 10, 22][Math.max(0, Math.min(2, Number(b.farm) || 0))] || 0;
  if ((b.aqueduct || 0) > 0) bonus += 5;
  if ((b.basilica || 0) > 0) bonus += 6;
  if ((b.harbor || 0) > 0) {
    // incomeByLevel is indexed by level-1 (level 1 -> 12, 2 -> 25, 3 -> 40).
    const harborTable = (((typeof BUILDING_CATALOG !== 'undefined') && BUILDING_CATALOG.harbor
      && BUILDING_CATALOG.harbor.effect && BUILDING_CATALOG.harbor.effect.incomeByLevel) || [12, 25, 40]);
    const hIdx = Math.max(0, Math.min(harborTable.length - 1, (Number(b.harbor) || 0) - 1));
    bonus += harborTable[hIdx] || 0;
  }
  if ((b.trade_post || 0) > 0) {
    bonus += Math.min(20, roadLinkedOwnedNeighborCount(town) * 4);
  }
  bonus += cityIncomeSynergyBonus(town);
  return bonus;
}


// Province state — town ownership lives in G.towns
// ── §12.8 TOWN OWNERSHIP — init & province-wide ownership flips ───────────

// Initialise all towns to match their parent region's starting owner
function initTownOwnership() {
  // CITY-AS-REGION model: G.towns is now a thin view over R(cityId).owner.
  // Kept as an object for backward-compat with code that reads G.towns[id].
  // Writes to G.towns are mirrored to R(id).owner via syncTownOwnership().
  G.towns = {};
  for (const region of G.regions) {
    G.towns[region.id] = region.owner;
  }
}

// Keep G.towns in sync with R(id).owner. Cheap to call after any flip.
function syncTownOwnership() {
  if (!G.towns) G.towns = {};
  for (const region of G.regions) {
    G.towns[region.id] = region.owner;
  }
}

// Set a city's owner (canonical write path). Updates both R(cityId).owner
// and the G.towns mirror. Use this instead of mutating G.towns directly.
function setTownOwner(cityId, newOwner) {
  const region = R(cityId);
  if (!region) return false;
  region.owner = newOwner;
  if (G.towns) G.towns[cityId] = newOwner;
  if (typeof markOwnershipDirty === 'function') markOwnershipDirty();
  return true;
}


// Sync all towns in a province to a new owner.
// Call this whenever a region changes owner on the main map.
function syncProvinceTowns(provinceId, newOwner) {
  // Buildings survive conquest — no sync needed. Stub kept for call-site compat.
}

// Get bonus income a province's towns contribute to its region
// (duplicate townIncomeBonus(provinceId) removed — was shadowing the town-object version)


// Province control: player "controls" a province if they own the capital town

// ── Province view UI extracted to province-ui.js in the 2026-05 cleanup ───
// (Phase 6). The II.province.* attachment lives there now; this file holds
// only the building system, per-town helpers, and town-ownership logic.

