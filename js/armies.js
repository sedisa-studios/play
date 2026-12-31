// ── ARMIES (game rules) ──────────────────────────────────────────────────────
//
// Army actions and the tier composition helpers that back recruiting/upgrading.
// All functions here change game state (move, attack, recruit, etc.) — they do
// not render HTML. UI rendering lives in army-ui.js; modal lifecycle lives in
// modals.js.
//
// Sections:
//   1. Levy/reinforce gates       — _ensureArmyRecruitLevyClasses,
//                                   _armyRecruitLevyGate,
//                                   armyCanReinforceOnRomanTile
//   2. Tier composition helpers   — _emptyTierComp, _zeroArmyTierComp,
//                                   _sumTierCompLine, _armyTierCompTotals,
//                                   _takeFromTierLine, _addToTierLine,
//                                   ensureArmyTierComposition,
//                                   ensureAllArmiesTierComposition
//   3. Army actions               — confirmDeployArmy, confirmTransfer,
//                                   hireMercenaries, recallArmy, moveArmy,
//                                   armyBesiege, armyAttack, resolveArmyBattle,
//                                   recruitArmyTierUnit, upgradeArmyTierUnit
//
// External callers (runtime only):
//   modals.js, army-ui.js, sidebar.js, action buttons (HTML onclick)
//
// Dependencies (resolved at runtime):
//   data.js     : FACTION_DATA, MERC_POOL, TROOP_TREES, FACTION_UNITS
//   utils.js    : R, adj, fac, playerCampaignFactionId
//   state.js    : G
//   generals.js : armyGeneral, awardGeneralXP, getGeneralForBattle
//   sidebar/topbar : refresh, log, updateSidebar, updateTopbar, drawMap
// ─────────────────────────────────────────────────────────────────────────────
function _ensureArmyRecruitLevyClasses(army) {
  if (!army || typeof army !== 'object') return [];
  if (!Array.isArray(army.recruitLevyClasses)) army.recruitLevyClasses = [];
  return army.recruitLevyClasses;
}

function _armyRecruitLevyGate(army, classKey) {
  const levy = _ensureArmyRecruitLevyClasses(army);
  if (levy.includes(classKey)) {
    return { blocked: true, msg: 'This branch was already levied this turn.' };
  }
  if (levy.length >= ARMY_RECRUIT_BRANCHES_PER_TURN) {
    return { blocked: true, msg: 'Levy quota for this turn (' + ARMY_RECRUIT_BRANCHES_PER_TURN + ' branches).' };
  }
  return { blocked: false };
}

/** True if army may recruit / upgrade / hire merc on its current tile (player faction territory). */
function armyCanReinforceOnRomanTile(army) {
  if (!army || army.locationId == null) return false;
  const r = R(army.locationId);
  return regionOwnedByPlayer(r);
}
window.armyCanReinforceOnRomanTile = armyCanReinforceOnRomanTile;

function _emptyTierComp() {
  return { t1: 0, t2: 0, t3: 0 };
}

function _zeroArmyTierComp() {
  return { heavy: _emptyTierComp(), light: _emptyTierComp(), cav: _emptyTierComp(), arc: _emptyTierComp() };
}

function _sumTierCompLine(line) {
  if (!line) return 0;
  return (line.t1 || 0) + (line.t2 || 0) + (line.t3 || 0);
}

function _armyTierCompTotals(comp) {
  return {
    troops: _sumTierCompLine(comp.heavy),
    lightInf: _sumTierCompLine(comp.light),
    cavalry: _sumTierCompLine(comp.cav),
    archers: _sumTierCompLine(comp.arc),
  };
}

function _takeFromTierLine(line, count) {
  let left = Math.max(0, Number(count || 0));
  ['t3', 't2', 't1'].forEach(tk => {
    if (left <= 0) return;
    const have = Math.max(0, Number(line[tk] || 0));
    const use = Math.min(have, left);
    line[tk] = have - use;
    left -= use;
  });
  return left;
}

function _addToTierLine(line, tier, count) {
  const t = Math.max(1, Math.min(3, Number(tier || 1)));
  const key = 't' + t;
  line[key] = Math.max(0, Number(line[key] || 0) + Math.max(0, Number(count || 0)));
}

function ensureArmyTierComposition(army) {
  if (!army) return _zeroArmyTierComp();
  if (!army.comp || typeof army.comp !== 'object') army.comp = _zeroArmyTierComp();
  TROOP_TREE_CLASS_ORDER.forEach(cls => {
    if (!army.comp[cls] || typeof army.comp[cls] !== 'object') army.comp[cls] = _emptyTierComp();
    ['t1', 't2', 't3'].forEach(tk => {
      army.comp[cls][tk] = Math.max(0, Number(army.comp[cls][tk] || 0));
    });
  });
  const totals = _armyTierCompTotals(army.comp);
  const oldTotals = {
    troops: Math.max(0, Number(army.troops || 0)),
    lightInf: Math.max(0, Number(army.lightInf || 0)),
    cavalry: Math.max(0, Number(army.cavalry || 0)),
    archers: Math.max(0, Number(army.archers || 0)),
  };
  // If comp is empty but legacy totals exist, seed all to tier 1.
  if ((totals.troops + totals.lightInf + totals.cavalry + totals.archers) === 0 &&
      (oldTotals.troops + oldTotals.lightInf + oldTotals.cavalry + oldTotals.archers) > 0) {
    army.comp.heavy.t1 = oldTotals.troops;
    army.comp.light.t1 = oldTotals.lightInf;
    army.comp.cav.t1 = oldTotals.cavalry;
    army.comp.arc.t1 = oldTotals.archers;
  }
  const synced = _armyTierCompTotals(army.comp);
  army.troops = synced.troops;
  army.lightInf = synced.lightInf;
  army.cavalry = synced.cavalry;
  army.archers = synced.archers;
  return army.comp;
}
window.ensureArmyTierComposition = ensureArmyTierComposition;

function ensureAllArmiesTierComposition() {
  Object.values(G.armies || {}).forEach(ensureArmyTierComposition);
}
window.ensureAllArmiesTierComposition = ensureAllArmiesTierComposition;

// ── INDIVIDUAL UNITS (docs/features/individual-units.md) — PR 1 helpers ──────
// Helpers defined here BEFORE PR 2 wires them. No behavioural change in PR 1:
// callers still use army.comp / army.stackXp; these helpers exist for the
// migration to follow. See the feature doc for the full PR-by-PR cut-list.

function unitFigureScale() {
  return (typeof UNIT_FIGURE_SCALE !== 'undefined' && Number(UNIT_FIGURE_SCALE) > 0)
    ? Number(UNIT_FIGURE_SCALE)
    : 10;
}
window.unitFigureScale = unitFigureScale;

/**
 * Synthesises the legacy `army.comp` shape from `army.units[]`. Read-only.
 * Callers ported to the units model use armyComp(army) instead of army.comp.
 * Falls back to the existing army.comp when units[] is not yet populated
 * (i.e. pre-PR-3 state), so this is safe to call anywhere from PR 1 onward.
 */
function armyComp(army) {
  if (!army) return _zeroArmyTierComp();
  if (Array.isArray(army.units) && army.units.length > 0) {
    const out = _zeroArmyTierComp();
    army.units.forEach(u => {
      if (!u || !out[u.cls]) return;
      const t = Math.max(1, Math.min(3, Number(u.tier) || 1));
      out[u.cls]['t' + t] = (out[u.cls]['t' + t] || 0) + 1;
    });
    return out;
  }
  // Fallback to legacy storage so pre-PR-3 reads keep working.
  return army.comp || _zeroArmyTierComp();
}
window.armyComp = armyComp;

/**
 * Rebuild army.troops / lightInf / cavalry / archers from army.units.
 * Once units[] is the source of truth (PR 3+), call this after any mutation.
 * Pre-PR-3, ensureArmyTierComposition keeps the same fields in sync from comp.
 */
function ensureArmyDerivedTotals(army) {
  if (!army || !Array.isArray(army.units)) return;
  let h = 0, l = 0, c = 0, a = 0;
  army.units.forEach(u => {
    if (!u) return;
    if (u.cls === 'heavy')      h++;
    else if (u.cls === 'light') l++;
    else if (u.cls === 'cav')   c++;
    else if (u.cls === 'arc')   a++;
  });
  army.troops   = h;
  army.lightInf = l;
  army.cavalry  = c;
  army.archers  = a;
}
window.ensureArmyDerivedTotals = ensureArmyDerivedTotals;

/**
 * Allocate the next unit id. Counter is re-derived from existing units on load
 * via syncUnitIdCounter() so old saves don't collide with newly-minted ids.
 */
function _allocUnitId() {
  if (typeof G._nextUnitId !== 'number' || !isFinite(G._nextUnitId) || G._nextUnitId < 1) {
    G._nextUnitId = 1;
  }
  return 'u_' + (G._nextUnitId++);
}
window._allocUnitId = _allocUnitId;

/**
 * Walk every army's units and bump G._nextUnitId past the highest existing id.
 * Mirrors the syncGeneralAndArmyIdCounters pattern from generals.js.
 * Called after load in endturn.js (wired in PR 2).
 */
function syncUnitIdCounter() {
  let maxId = 0;
  Object.values(G.armies || {}).forEach(a => {
    if (!a || !Array.isArray(a.units)) return;
    a.units.forEach(u => {
      if (!u || typeof u.id !== 'string') return;
      const m = u.id.match(/^u_(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxId) maxId = n;
      }
    });
  });
  G._nextUnitId = maxId + 1;
}
window.syncUnitIdCounter = syncUnitIdCounter;

/**
 * Upgrade existing saves / in-memory armies from the original 3-figure unit
 * representation to the current battle scale. A wounded 2/3 unit becomes
 * 7/10, 1/3 becomes 4/10. Newly-created armies mark their scale immediately.
 */
function normalizeArmyUnitFigureScale(army) {
  if (!army || !Array.isArray(army.units) || army.units.length === 0) return;
  const target = unitFigureScale();
  if (army._unitFigureScale === target) return;
  const maxSeen = army.units.reduce((m, u) => Math.max(m, Math.max(0, Number(u && u.figureCount) || 0)), 0);
  const source = Number(army._unitFigureScale) > 0
    ? Number(army._unitFigureScale)
    : (maxSeen <= 3 ? 3 : target);
  if (source > 0 && source !== target) {
    army.units.forEach(u => {
      if (!u || u.special) return;   // a special keeps its own count (armies-special.js)
      const current = Math.max(0, Number(u.figureCount) || 0);
      u.figureCount = current <= 0 ? 0 : Math.max(1, Math.min(target, Math.ceil(current * target / source)));
    });
  }
  army._unitFigureScale = target;
  if (typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(army);
}
window.normalizeArmyUnitFigureScale = normalizeArmyUnitFigureScale;

/**
 * One-shot migration: army's legacy { comp, stackXp } → army.units[].
 * Idempotent (returns early if army.units already exists). Each existing
 * stack-array entry becomes one Unit record with `figureCount` set to the
 * current battle scale. Legacy merc markers (stackXp[...] === null)
 * become isMerc: true units at XP 0.
 *
 * Wired into endturn.js load path in PR 2.
 */
function migrateStacksToUnits(army) {
  if (!army) return;
  if (Array.isArray(army.units) && army.units.length > 0) return; // already migrated
  ensureArmyTierComposition(army);
  const list = [];
  const classes = (typeof TROOP_TREE_CLASS_ORDER !== 'undefined')
    ? TROOP_TREE_CLASS_ORDER
    : ['heavy', 'light', 'cav', 'arc'];
  classes.forEach(cls => {
    [1, 2, 3].forEach(tier => {
      const tk = 't' + tier;
      const count = Math.max(0, Number((army.comp && army.comp[cls] && army.comp[cls][tk]) || 0));
      const xpArr = (army.stackXp && army.stackXp[cls] && Array.isArray(army.stackXp[cls][tk]))
        ? army.stackXp[cls][tk]
        : [];
      for (let i = 0; i < count; i++) {
        const rawXp = xpArr[i];
        const isMerc = rawXp === null;
        list.push({
          id:          _allocUnitId(),
          cls:         cls,
          tier:        tier,
          xp:          isMerc ? 0 : Math.max(0, Number(rawXp) || 0),
          figureCount: unitFigureScale(),
          name:        null,
          isMerc:      !!isMerc,
        });
      }
    });
  });
  army.units = list;
  const _capStacks = getArmyMaxUnitStacks();
  if (army.units.length > _capStacks) army.units.length = _capStacks;
  army._unitFigureScale = unitFigureScale();
  ensureArmyDerivedTotals(army);
  // NOTE: we deliberately do NOT delete army.comp / army.stackXp in PR 1.
  // PR 3 swaps source of truth — comp/stackXp become derived shadows kept
  // in sync by rebuildLegacyShadowsFromUnits below.
  rebuildLegacyShadowsFromUnits(army);
}
window.migrateStacksToUnits = migrateStacksToUnits;

/** Hard cap on `army.units.length` (one stack = one tray card, mercs included). */
function getArmyMaxUnitStacks() {
  const raw = (typeof COMBAT_CONSTANTS !== 'undefined' && COMBAT_CONSTANTS && COMBAT_CONSTANTS.maxUnitStacksPerArmy != null)
    ? Number(COMBAT_CONSTANTS.maxUnitStacksPerArmy)
    : 20;
  return Math.max(1, Math.min(100, raw > 0 ? raw : 20));
}
window.getArmyMaxUnitStacks = getArmyMaxUnitStacks;

function countArmyUnitStacks(army) {
  if (!army) return 0;
  if (Array.isArray(army.units) && army.units.length > 0) return army.units.length;
  if (typeof ensureArmyTierComposition === 'function') ensureArmyTierComposition(army);
  const c = army.comp || {};
  const order = (typeof TROOP_TREE_CLASS_ORDER !== 'undefined')
    ? TROOP_TREE_CLASS_ORDER
    : ['heavy', 'light', 'cav', 'arc'];
  let n = 0;
  order.forEach(function (k) {
    const line = c[k] || {};
    n += (line.t1 || 0) + (line.t2 || 0) + (line.t3 || 0);
  });
  return n;
}
window.countArmyUnitStacks = countArmyUnitStacks;

function armyUnitStackCapacityRemaining(army) {
  return Math.max(0, getArmyMaxUnitStacks() - countArmyUnitStacks(army));
}
window.armyUnitStackCapacityRemaining = armyUnitStackCapacityRemaining;

/**
 * Transfer a single unit by id from one army to another.
 * Caller must ensure both armies are co-located; this does not move the army.
 * Returns true on success, false if unit not found or destination is full.
 */
function transferUnitById(fromArmyId, unitId, toArmyId) {
  const from = G.armies && G.armies[fromArmyId];
  const to   = G.armies && G.armies[toArmyId];
  if (!from || !to || !Array.isArray(from.units)) return false;
  if (armyUnitStackCapacityRemaining(to) <= 0) return false;
  const idx = from.units.findIndex(u => u && u.id === unitId);
  if (idx < 0) return false;
  // a people's special: no more in one army than its cap (armies-special.js)
  const sp = II.armies.specialOfUnit ? II.armies.specialOfUnit(from.units[idx]) : null;
  if (sp && II.armies.armySpecialCount(to, sp.id) >= sp.recruit.perArmy) return false;
  const unit = from.units.splice(idx, 1)[0];
  rebuildLegacyShadowsFromUnits(from);
  if (!Array.isArray(to.units)) to.units = [];
  to.units.push(unit);
  to._unitFigureScale = unitFigureScale();
  rebuildLegacyShadowsFromUnits(to);
  return true;
}
window.transferUnitById = transferUnitById;

/** All player-faction armies currently stationed at a region (public). */
function playerArmiesAtRegion(regionId) {
  if (!G || !G.armies || regionId == null) return [];
  return Object.values(G.armies).filter(a =>
    a && a.locationId === regionId && (!a.faction || II.utils.isPlayerKey(a.faction))
  );
}
window.playerArmiesAtRegion = playerArmiesAtRegion;

/**
 * Create a bare empty army at the general's home region and link the general to it.
 * Used when the player wants to reorganize units from a co-located army into a new
 * army for this general, bypassing the garrison deploy modal.
 * Returns the new army id, or null if the general already has an army.
 */
function createEmptyArmyForGeneral(generalId) {
  const gen = G.generals && G.generals[generalId];
  if (!gen || gen.armyId) return null;
  const id = 'army_' + (_nextArmyId++);
  G.armies[id] = {
    id,
    troops: 0, lightInf: 0, cavalry: 0, archers: 0,
    homeRegionId: gen.homeRegionId,
    locationId: gen.homeRegionId,
    generalId: gen.id,
    faction: II.utils.playerKey(),
    mercHiredThisTurn: false,
    units: [],
    ships: [],   // naval-combat: warship records (sea-only); empty for land armies
  };
  gen.armyId = id;
  return id;
}
window.createEmptyArmyForGeneral = createEmptyArmyForGeneral;

/** Trim excess stacks (e.g. legacy saves). Returns true if anything was removed. */
function clampArmyUnitStacksToCap(army) {
  if (!army || !Array.isArray(army.units)) return false;
  const max = getArmyMaxUnitStacks();
  if (army.units.length <= max) return false;
  army.units.length = max;
  army._unitFigureScale = unitFigureScale();
  rebuildLegacyShadowsFromUnits(army);
  return true;
}
window.clampArmyUnitStacksToCap = clampArmyUnitStacksToCap;

// ── INDIVIDUAL UNITS PR 3 — units[] becomes source of truth ─────────────────
// army.comp and army.stackXp are now derived caches; rebuilt from army.units
// after every mutation so the dozens of existing readers (ai.js, army-bar,
// army-ui, veterancy) keep working without per-call changes.

/**
 * Rebuilds army.comp and army.stackXp from army.units. Call after any mutation
 * to the unit list (recruit, transfer, promotion, casualty). Cheap — one pass
 * over units.
 */
function rebuildLegacyShadowsFromUnits(army) {
  if (!army || !Array.isArray(army.units)) return;
  const comp    = _zeroArmyTierComp();
  const stackXp = { heavy: { t1: [], t2: [], t3: [] }, light: { t1: [], t2: [], t3: [] },
                    cav:   { t1: [], t2: [], t3: [] }, arc:   { t1: [], t2: [], t3: [] } };
  army.units.forEach(u => {
    if (!u || !comp[u.cls]) return;
    const t = Math.max(1, Math.min(3, Number(u.tier) || 1));
    const tk = 't' + t;
    comp[u.cls][tk] = (comp[u.cls][tk] || 0) + 1;
    stackXp[u.cls][tk].push(u.isMerc ? null : Math.max(0, Number(u.xp) || 0));
  });
  army.comp    = comp;
  army.stackXp = stackXp;
  ensureArmyDerivedTotals(army);
}
window.rebuildLegacyShadowsFromUnits = rebuildLegacyShadowsFromUnits;

/**
 * Add one unit to an army. Pushes onto army.units, then refreshes legacy
 * shadows so existing readers see the change. Returns the new Unit record.
 *   opts:
 *     xp          — starting XP (default 0)
 *     isMerc      — true marks the unit as a merc slot (no XP, no promotion)
 *     spriteFaction — a hired unit's troop tree (its battle stats)
 *     look        — a hired unit's kit and colours (MERC_POOL look; looks only)
 *     band        — a hired unit's band (MERC_POOL id: its line's name and edge)
 *     name        — optional flavour name (default null)
 *     figureCount — default unitFigureScale() battle figures
 */
/**
 * Add N units of the same class+tier in one batch. One shadow-rebuild at the
 * end, not N. Use this for bulk transfers / levies that produce multiple
 * units of the same kind in a single action.
 */
function addUnitsToArmy(army, cls, tier, count, opts) {
  if (!army) return;
  count = Math.max(0, Math.floor(Number(count) || 0));
  if (count <= 0) return;
  if (!Array.isArray(army.units) || army.units.length === 0) {
    const compHasTroops = army.comp && (
      (army.comp.heavy && (army.comp.heavy.t1 + army.comp.heavy.t2 + army.comp.heavy.t3) > 0) ||
      (army.comp.light && (army.comp.light.t1 + army.comp.light.t2 + army.comp.light.t3) > 0) ||
      (army.comp.cav   && (army.comp.cav.t1   + army.comp.cav.t2   + army.comp.cav.t3)   > 0) ||
      (army.comp.arc   && (army.comp.arc.t1   + army.comp.arc.t2   + army.comp.arc.t3)   > 0)
    );
    if (compHasTroops) migrateStacksToUnits(army);
    else if (!Array.isArray(army.units)) army.units = [];
  }
  opts = opts || {};
  const tNorm = Math.max(1, Math.min(3, Number(tier) || 1));
  const xp = Math.max(0, Number(opts.xp) || 0);
  const fc = Math.max(1, Number(opts.figureCount) || unitFigureScale());
  const nm = opts.name || null;
  const mr = !!opts.isMerc;
  const sf = opts.spriteFaction || null;
  const rem = armyUnitStackCapacityRemaining(army);
  if (rem <= 0) return;
  count = Math.min(count, rem);
  for (let i = 0; i < count; i++) {
    const u = { id: _allocUnitId(), cls, tier: tNorm, xp, figureCount: fc, name: nm, isMerc: mr, spriteFaction: sf };
    if (opts.look) u.look = opts.look;
    if (opts.band) u.band = opts.band;
    if (opts.special) u.special = opts.special;   // a people's special (armies-special.js)
    army.units.push(u);
  }
  army._unitFigureScale = unitFigureScale();
  rebuildLegacyShadowsFromUnits(army);
}
window.addUnitsToArmy = addUnitsToArmy;

function addUnitToArmy(army, cls, tier, opts) {
  if (!army) return null;
  // Lazy migration: a freshly-deployed army has comp populated but no units[]
  // until the first add/remove touches it. Migrate now so we don't wipe legacy
  // troops when rebuildLegacyShadowsFromUnits runs.
  if (!Array.isArray(army.units) || army.units.length === 0) {
    const compHasTroops = army.comp && (
      (army.comp.heavy && (army.comp.heavy.t1 + army.comp.heavy.t2 + army.comp.heavy.t3) > 0) ||
      (army.comp.light && (army.comp.light.t1 + army.comp.light.t2 + army.comp.light.t3) > 0) ||
      (army.comp.cav   && (army.comp.cav.t1   + army.comp.cav.t2   + army.comp.cav.t3)   > 0) ||
      (army.comp.arc   && (army.comp.arc.t1   + army.comp.arc.t2   + army.comp.arc.t3)   > 0)
    );
    if (compHasTroops) migrateStacksToUnits(army);
    else if (!Array.isArray(army.units)) army.units = [];
  }
  if (armyUnitStackCapacityRemaining(army) <= 0) return null;
  opts = opts || {};
  const u = {
    id:          _allocUnitId(),
    cls:         cls,
    tier:        Math.max(1, Math.min(3, Number(tier) || 1)),
    xp:          Math.max(0, Number(opts.xp) || 0),
    figureCount: Math.max(1, Number(opts.figureCount) || unitFigureScale()),
    name:        opts.name || null,
    isMerc:      !!opts.isMerc,
    spriteFaction: opts.spriteFaction || null,
  };
  army.units.push(u);
  army._unitFigureScale = unitFigureScale();
  rebuildLegacyShadowsFromUnits(army);
  return u;
}
window.addUnitToArmy = addUnitToArmy;

/**
 * Remove up to `count` units of the given class. Tier preference for removal:
 *   - 'low'  (default): take from t1 first, then t2, then t3 (preserve elites)
 *   - 'high': take from t3 first (used for losses that target the front line)
 * Merc-marked units are removed last regardless (they're "spent" with the band), and a people's
 * specials after them (they move by their own row — armies-special.js).
 * Returns the actual number removed.
 */
function removeUnitsByCount(army, cls, count, opts) {
  if (!army || count <= 0) return 0;
  // Lazy migration parity with addUnitToArmy.
  if (!Array.isArray(army.units) || army.units.length === 0) {
    const compHasTroops = army.comp && (
      (army.comp.heavy && (army.comp.heavy.t1 + army.comp.heavy.t2 + army.comp.heavy.t3) > 0) ||
      (army.comp.light && (army.comp.light.t1 + army.comp.light.t2 + army.comp.light.t3) > 0) ||
      (army.comp.cav   && (army.comp.cav.t1   + army.comp.cav.t2   + army.comp.cav.t3)   > 0) ||
      (army.comp.arc   && (army.comp.arc.t1   + army.comp.arc.t2   + army.comp.arc.t3)   > 0)
    );
    if (compHasTroops) migrateStacksToUnits(army);
    else return 0;
  }
  const preference = (opts && opts.tierPriority) || 'low';
  // Sort selection: most-preferred-to-remove first
  const indexed = army.units
    .map((u, i) => ({ u, i }))
    .filter(p => p.u && p.u.cls === cls);
  indexed.sort((a, b) => {
    if (!!a.u.special !== !!b.u.special) return a.u.special ? 1 : -1;
    // Mercs go last (kept until non-mercs of the same class are exhausted)
    if (!!a.u.isMerc !== !!b.u.isMerc) return a.u.isMerc ? 1 : -1;
    if (preference === 'high') return b.u.tier - a.u.tier;
    return a.u.tier - b.u.tier;
  });
  let removed = 0;
  const removeIdx = new Set();
  for (let k = 0; k < indexed.length && removed < count; k++) {
    removeIdx.add(indexed[k].i);
    removed++;
  }
  army.units = army.units.filter((_, i) => !removeIdx.has(i));
  rebuildLegacyShadowsFromUnits(army);
  return removed;
}
window.removeUnitsByCount = removeUnitsByCount;

/**
 * individual-units PR 4e: tier-weighted loss distribution for quickBattle results.
 * Picks `stacksLost` units of the given class to destroy, weighted so lower
 * tiers fall first (T1 = 1.0, T2 = 0.7, T3 = 0.45). Each pick removes ONE unit
 * (figureCount → 0 → filtered out); does not decrement partial figures.
 * Returns the actual count removed.
 *
 * Differs from removeUnitsByCount(cls, n, { tierPriority: 'high' }) in that
 * losses are SPREAD across tiers (with elites surviving disproportionately),
 * rather than crushed onto the highest-tier units first.
 */
function distributeQuickBattleLossesToUnits(army, cls, stacksLost) {
  if (!army || !Array.isArray(army.units) || stacksLost <= 0) return 0;
  const tierWeight = { 1: 1.0, 2: 0.7, 3: 0.45 };
  const removedIdx = new Set();
  let need = Math.floor(stacksLost);
  while (need > 0) {
    const candidates = army.units
      .map((u, i) => ({ u, i }))
      .filter(p => p.u && p.u.cls === cls && !removedIdx.has(p.i));
    if (!candidates.length) break;
    const totalW = candidates.reduce((s, p) => s + (tierWeight[p.u.tier] || 1), 0);
    if (totalW <= 0) break;
    let r = Math.random() * totalW;
    let pick = candidates[candidates.length - 1];
    for (const p of candidates) {
      r -= (tierWeight[p.u.tier] || 1);
      if (r <= 0) { pick = p; break; }
    }
    removedIdx.add(pick.i);
    need--;
  }
  const removed = removedIdx.size;
  if (removed > 0) {
    army.units = army.units.filter((_, i) => !removedIdx.has(i));
    rebuildLegacyShadowsFromUnits(army);
  }
  return removed;
}
window.distributeQuickBattleLossesToUnits = distributeQuickBattleLossesToUnits;

/** Tier-3 treasury strain: each player home army may lose one random stack — a hired unit
 *  first, if it has one (mercenaries-v2.md: unpaid bands desert first). */
function treasuryStrainApplyTier3Disband() {
  if (typeof treasuryStrain !== 'function' || typeof TROOP_TREE_CLASS_ORDER === 'undefined') return;
  const st = treasuryStrain(G.gold);
  if (G.gold >= 0 || st.tier < 3 || !st.disbandChance) return;
  Object.values(G.armies || {}).forEach(function (army) {
    if (!army) return;
    const home = R(army.homeRegionId);
    if (!home || home.owner !== II.utils.playerKey()) return;
    if (Math.random() >= st.disbandChance) return;
    // a fleet's hired ships first (armies-naval-hired.js): one of its squadron's sails away
    const hiredShips = Array.isArray(army.ships) ? army.ships.filter(sh => sh && sh.band) : [];
    if (hiredShips.length) {
      const gone = hiredShips[Math.floor(Math.random() * hiredShips.length)], q = II.navies.squadronOf(gone);
      army.ships = army.ships.filter(sh => sh !== gone);
      log('Treasury collapse — unpaid, a ship of the ' + (q ? q.name : 'hired squadron') + ' sails away from your fleet.', 'ba');
      return;
    }
    const who = _armyDesertOne(army);
    if (who === 'own') log('Treasury collapse — one stack deserts from an army.', 'ba');
    else if (who) log('Treasury collapse — unpaid, ' + who + ' desert an army.', 'ba');
  });
}
window.treasuryStrainApplyTier3Disband = treasuryStrainApplyTier3Disband;

/** One stack of a land army walks off unpaid: a hired unit first (mercenaries-v2.md), else one of its own
 *  at random, the lowest tier. The band's name, 'own', or '' when none could go. */
function _armyDesertOne(army) {
  const hired = Array.isArray(army.units) ? army.units.filter(u => u && u.isMerc) : [];
  if (hired.length) {
    const gone = hired[Math.floor(Math.random() * hired.length)];
    army.units = army.units.filter(u => u !== gone);
    rebuildLegacyShadowsFromUnits(army);
    const band = mercBand(gone.band);
    return band ? band.name : 'hired men';
  }
  ensureArmyTierComposition(army);
  const picks = [];
  TROOP_TREE_CLASS_ORDER.forEach(function (cls) {
    const line = army.comp[cls];
    if (!line) return;
    for (let ti = 3; ti >= 1; ti--) {
      const n = line['t' + ti] || 0;
      if (n > 0) picks.push({ cls: cls, ti: ti });
    }
  });
  if (!picks.length) return '';
  const p = picks[Math.floor(Math.random() * picks.length)];
  // individual-units PR 3: remove via the unit pipeline. Shadow rebuild handles
  // comp + army.troops/etc.
  removeUnitsByCount(army, p.cls, 1, { tierPriority: 'low' });
  return 'own';
}

/** The army unpaid (an event's `desert`, events-v2.md §8.3): n stacks leave your land armies, those with
 *  hired bands first, then the largest; an army keeps its last stack. `dry` only counts. Returns how many. */
actions.desertStacks = function (n, dry) {
  const pk = II.utils.playerKey();
  const mine = Object.values(G.armies || {}).filter(a => a && (a.faction || pk) === pk && !(typeof isNavalArmy === 'function' && isNavalArmy(a)));
  if (dry) return Math.min(n, mine.reduce((s, a) => s + Math.max(0, countArmyUnitStacks(a) - 1), 0));
  let went = 0;
  for (; went < n; went++) {
    const hiredIn = a => (a.units || []).some(u => u && u.isMerc);
    const a = mine.filter(x => countArmyUnitStacks(x) > 1)
      .sort((x, y) => (hiredIn(y) - hiredIn(x)) || countArmyUnitStacks(y) - countArmyUnitStacks(x))[0];
    if (!a) break;
    const who = _armyDesertOne(a);
    if (!who) break;
    const g = typeof armyGeneral === 'function' ? armyGeneral(a) : null;
    log((who === 'own' ? 'Unpaid, a stack deserts' : 'Unpaid, ' + who + ' desert') + (g ? ' ' + g.name + '\'s army' : ' an army') + '.', 'ba');
  }
  return went;
};

/** A plague's toll (an event's `thin`, a stage's cost; events-crises.js): every land army of yours loses pct% of
 *  its men, each unit at least one figure while it has more than one, none below one; `only`, that army alone (the
 *  Hard March's, events-catalogue). `dry` only counts. Returns the figures lost. */
actions.thinArmies = function (pct, dry, only) {
  const pk = II.utils.playerKey();
  let lost = 0;
  Object.values(G.armies || {}).forEach(a => {
    if (!a || (a.faction || pk) !== pk || (typeof isNavalArmy === 'function' && isNavalArmy(a)) || !Array.isArray(a.units)) return;
    if (only && a.id !== only) return;
    let hit = false;
    a.units.forEach(u => {
      const fc = Math.max(0, Number(u && u.figureCount) || 0);
      if (fc <= 1) return;
      const n = Math.min(fc - 1, Math.max(1, Math.round(fc * pct / 100)));
      lost += n;
      if (!dry) { u.figureCount = fc - n; hit = true; }
    });
    if (hit) rebuildLegacyShadowsFromUnits(a);
  });
  if (!dry && lost) log(only ? 'The march costs the army ' + lost + ' men.' : 'Sickness thins the ranks: ' + lost + ' men lost across your armies.', 'ba');
  return lost;
};

// The armies raised a moment ago, by id: the map's general rears his horse at it (map3d-life.js, map-fx-moves.js).
const _raisedAt = new Map();
const armyJustRaised = id => performance.now() - (_raisedAt.get(String(id)) || -Infinity) < 3000;

window.confirmDeployArmy = function() {
  syncGeneralAndArmyIdCounters();
  const regionId = window._deployRegionId;
  const region   = R(regionId);
  if (!region) return;
  let light = parseInt(document.getElementById('deploy-light').value) || 0;
  let inf = parseInt(document.getElementById('deploy-inf').value) || 0;
  let cav = parseInt(document.getElementById('deploy-cav').value) || 0;
  let arc = parseInt(document.getElementById('deploy-arc').value) || 0;
  // a people's special: its own row (modals.js), out of the garrison's own count (armies-special.js)
  const spEl = document.getElementById('deploy-sp'), spRow = document.getElementById('dep-sp-row');
  let sp = spEl && spRow && !spRow.hidden ? (parseInt(spEl.value) || 0) : 0;
  const maxStacks = getArmyMaxUnitStacks();
  if (light + inf + cav + arc + sp > maxStacks) {
    let rem = maxStacks;
    light = Math.min(light, rem); rem -= light;
    inf = Math.min(inf, rem); rem -= inf;
    cav = Math.min(cav, rem); rem -= cav;
    arc = Math.min(arc, rem); rem -= arc;
    sp = Math.min(sp, rem);
    II.topbar.hint('An army can field at most ' + maxStacks + ' unit stacks — deployment was reduced.');
  }
  if (light + inf + cav + arc + sp === 0) { II.topbar.hint('Select at least one unit to deploy.'); return; }
  region.lightInf = Math.max(0, (region.lightInf||0) - light);
  region.troops  -= inf;
  region.cavalry -= cav;
  region.archers  = Math.max(0, (region.archers||0) - arc);
  // Mirror the deduction to the capital town so per-town state stays consistent
  const _cap = provinceCapital(regionId);
  if (_cap) {
    _cap.troops  = Math.max(0, _cap.troops  - inf);
    _cap.cavalry = Math.max(0, _cap.cavalry - cav);
    _cap.archers = Math.max(0, _cap.archers - arc);
    syncProvinceAggregate(regionId);
  }
  const gen = getGeneralAtRegion(regionId);
  const id  = 'army_' + (_nextArmyId++);
  G.armies[id] = { id, troops:0, lightInf:0, cavalry:0, archers:0,
    homeRegionId:regionId, locationId:regionId, generalId:gen ? gen.id : null,
    faction:II.utils.playerKey(),
    mercHiredThisTurn: false, units: [], ships: [] };
  G.armies[id]._raisedOnTurn = G.turn || 1;
  _raisedAt.set(id, performance.now());
  // individual-units PR 3: deploy emits fresh tier-1 units, XP 0. Shadow rebuild
  // syncs army.comp + stackXp + army.troops/cavalry/archers in one pass.
  addUnitsToArmy(G.armies[id], 'light', 1, light);
  addUnitsToArmy(G.armies[id], 'heavy', 1, inf);
  addUnitsToArmy(G.armies[id], 'cav',   1, cav);
  addUnitsToArmy(G.armies[id], 'arc',   1, arc);
  if (sp && II.armies.transferSpecials) II.armies.transferSpecials('city_to_army', regionId, id, sp);
  const _deployedComp = formatForceShort({ troops: inf, lightInf: light, cavalry: cav, archers: arc });
  if (gen) { gen.armyId = id; log(gen.name+' deploys from '+region.name+': '+_deployedComp+'.','go'); }
  else     { log('Army from '+region.name+': '+_deployedComp+'.','go'); }
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  II.audio.play('armyDeploy');
  closeDeployModal(); updateTopbar(); updateSidebar();
  if (typeof showArmyBar === 'function') {
    G.selectedArmy = id;
    G.selected = regionId;
    showArmyBar(id);
  }
  drawMap();
};

window._txState = null;

window.confirmTransfer = function() {
  const s = window._txState; if (!s) return;
  const light = parseInt(document.getElementById('tx-light').value)||0;
  const inf   = parseInt(document.getElementById('tx-inf').value)||0;
  const cav   = parseInt(document.getElementById('tx-cav').value)||0;
  const arc   = parseInt(document.getElementById('tx-arc').value)||0;
  // a people's special: its own row (modals.js adds it), moved by armies-special.js
  const spEl  = document.getElementById('tx-sp'), sp = spEl ? (parseInt(spEl.value)||0) : 0;
  const moveSp = () => { if (sp && II.armies.transferSpecials) II.armies.transferSpecials(s.mode, s.srcId, s.dstId, sp); };
  if (light+inf+cav+arc+sp === 0) { II.topbar.hint('Choose at least one unit to transfer.'); return; }
  if (s.mode === 'army_to_city') {
    const army = G.armies[s.srcId], home = R(s.dstId);
    if (!army || !home) { closeTransferModal(); return; }
    moveSp();
    ensureArmyTierComposition(army);
    // individual-units PR 3: route through unit pipeline. Preserves the legacy
    // "high tier first" loss semantics for transfers out of an army.
    removeUnitsByCount(army, 'light', light, { tierPriority: 'high' });
    removeUnitsByCount(army, 'heavy', inf,   { tierPriority: 'high' });
    removeUnitsByCount(army, 'cav',   cav,   { tierPriority: 'high' });
    removeUnitsByCount(army, 'arc',   arc,   { tierPriority: 'high' });
    home.lightInf = Math.min((home.lightInf||0)+light, GARRISON_CAPS.lightInf);
    home.troops  = Math.min(home.troops+inf, GARRISON_CAPS.troops);
    home.cavalry = Math.min(home.cavalry+cav, GARRISON_CAPS.cavalry);
    home.archers = Math.min((home.archers||0)+arc, GARRISON_CAPS.archers);
    if (((army.lightInf||0)+army.troops+army.cavalry+(army.archers||0)) <= 0) {
      const gen = armyGeneral(army);
      if (gen) gen.armyId = null;
      delete G.armies[s.srcId];
      log('Army absorbed into '+home.name+'.','go');
    } else {
      log('Transferred ' + formatForceShort({ troops: inf, lightInf: light, cavalry: cav, archers: arc }) + ' from army to '+home.name+'.','go');
    }
  } else if (s.mode === 'city_to_city') {
    const from = R(s.srcId), to = R(s.dstId);
    if (!from || !to) { closeTransferModal(); return; }
    moveSp();
    from.lightInf = Math.max(0,(from.lightInf||0)-light);
    from.troops -= inf; from.cavalry -= cav;
    from.archers = Math.max(0,(from.archers||0)-arc);
    to.lightInf = Math.min((to.lightInf||0)+light, GARRISON_CAPS.lightInf);
    to.troops  = Math.min(to.troops+inf, GARRISON_CAPS.troops);
    to.cavalry = Math.min(to.cavalry+cav, GARRISON_CAPS.cavalry);
    to.archers = Math.min((to.archers||0)+arc, GARRISON_CAPS.archers);
    log('Reinforced '+to.name+' with ' + formatForceDetailed({ troops: inf, lightInf: light, cavalry: cav, archers: arc }) + '.','go');
  } else if (s.mode === 'city_to_army') {
    const from = R(s.srcId);
    const army = G.armies[s.dstId];
    if (!from || !army) { closeTransferModal(); return; }
    if (typeof regionIsPacifying === 'function' && regionIsPacifying(from)) {
      II.topbar.hint(from.name + ' is locked: hold more of its resistance before drawing on its garrison.');
      return;
    }
    moveSp();
    let uL = light;
    let uI = inf;
    let uC = cav;
    let uA = arc;
    const rem0 = armyUnitStackCapacityRemaining(army);
    if (uL + uI + uC + uA > rem0) {
      let rem = rem0;
      uL = Math.min(uL, rem); rem -= uL;
      uI = Math.min(uI, rem); rem -= uI;
      uC = Math.min(uC, rem); rem -= uC;
      uA = Math.min(uA, rem);
      if (uL + uI + uC + uA < light + inf + cav + arc) {
        II.topbar.hint('Army roster almost full — only part of the garrison pull fits (' + getArmyMaxUnitStacks() + ' stacks max).');
      }
    }
    from.lightInf = Math.max(0,(from.lightInf||0)-uL);
    from.troops  -= uI; from.cavalry -= uC;
    from.archers  = Math.max(0,(from.archers||0)-uA);
    // individual-units PR 3: route through unit pipeline. New units arrive at
    // tier 1, XP 0 (fresh from the city garrison — the asymmetric garrison-XP rule).
    addUnitsToArmy(army, 'light', 1, uL);
    addUnitsToArmy(army, 'heavy', 1, uI);
    addUnitsToArmy(army, 'cav',   1, uC);
    addUnitsToArmy(army, 'arc',   1, uA);
    log('Pulled ' + formatForceDetailed({ troops: uI, lightInf: uL, cavalry: uC, archers: uA }) + ' from '+from.name+'.','go');
  }
  closeTransferModal();
  refresh();
};

/** The player's rule for hiring (FACTION_FLAVOUR mercs: unrest, costMult, kinCostMult) and whether
 *  this band is of their own people (its look's culture). Every faction used to pay Rome's +3. */
function mercHireRule(merc) {
  const pf = II.utils.playerKey();
  const rule = II.flavour.of(pf).mercs || {};
  const look = merc && (merc.look || merc.spriteFaction);
  const people = look && (FACTION_FLAVOUR.cultures[look] ? look : (FACTION_DATA[look] && FACTION_DATA[look].culture));
  const own = FACTION_DATA[pf] && FACTION_DATA[pf].culture;
  return { unrest: rule.unrest || 0, costMult: (rule.costMult || 1) * (people && people === own ? (rule.kinCostMult || 1) : 1) };
}

/** What a band costs to hire today: its price under the politics and mission modifiers. */
function mercHireCost(merc) {
  let cost = Math.round(merc.cost * mercHireRule(merc).costMult);
  if (merc.client) cost = Math.round(cost * DIPLOMACY_CONSTANTS.clientBandPriceMult);   // your client's band (diplomacy-v3.md §10.2)
  if (window.politics && typeof politics.activeModifiers === 'function') {
    const _mm = politics.activeModifiers().mercCostMult;
    if (typeof _mm === 'number' && _mm !== 1) cost = Math.round(cost * _mm);
  }
  if (typeof missionUnlockEcon === 'function') {
    const _umm = missionUnlockEcon().mercMult;
    if (typeof _umm === 'number' && _umm !== 1) cost = Math.round(cost * _umm);
  }
  if (typeof getMissionBuffValue === 'function') {
    const _mcb = getMissionBuffValue('merc_cost_pct') || 0;
    if (_mcb !== 0) cost = Math.max(1, Math.round(cost * (1 + _mcb)));
  }
  return cost;
}

window.hireMercenaries = function(armyId, mercId) {

  const army = G.armies[armyId] || G.armies[String(armyId)];
  if (!army) return;
  const here = R(army.locationId);
  const pf = playerCampaignFactionId();
  if (!here || !(regionOwnedByPlayer(here) || II.diplomacy.clientLandOf(here))) {   // a client's land: its own band only (army-ui.js)
    II.topbar.hint('Hire mercenaries only on your faction\'s territory or a client\'s.');
    return;
  }
  const _mercOffers = (typeof window.getMercMarketOffersForTurn === 'function')
    ? window.getMercMarketOffersForTurn(army.locationId)
    : (window._mercPicks || []);
  const merc = _mercOffers.find(m => (m.key || m.id) === mercId);   // a client's band has its own key (army-ui.js)
  if (!merc) return;
  if (army.mercHiredThisTurn) {
    II.topbar.hint('Already hired a mercenary band this turn for this army.');
    return;
  }
  const _mercCost = mercHireCost(merc);
  if (G.gold < _mercCost) { II.topbar.hint('Not enough gold.'); return; }

  const lines = merc.units || [];
  const mercStacks = lines.reduce((s, l) => s + (l.n || 0), 0);
  const stackRem = armyUnitStackCapacityRemaining(army);
  if (mercStacks > stackRem) {
    II.topbar.hint('Not enough roster space for this band (' + mercStacks + ' stacks; ' + stackRem + ' free).');
    return;
  }

  actions.spendGold(_mercCost, 'merc_hire');
  II.audio.play('coins');
  // Every hired unit carries its band; all come at the tier the offer rolled (they never earn XP).
  const tier = Math.max(1, Math.min(3, Number(merc.tier) || 1));
  const hired = { isMerc: true, spriteFaction: merc.spriteFaction || 'neutral', look: merc.look || null, band: merc.id };
  lines.forEach(l => addUnitsToArmy(army, l.cls, tier, l.n || 0, hired));
  army.mercHiredThisTurn = true;
  const _unrest = merc.client ? 0 : mercHireRule(merc).unrest;    // a client's own men are no hirelings
  if (_unrest) actions.addUnrest(_unrest, 'mercenary_hire');

  if (typeof window.closeMercPicker === 'function') window.closeMercPicker();

  const gen = armyGeneral(army);
  const n = cls => lines.filter(l => l.cls === cls).reduce((s, l) => s + (l.n || 0), 0);
  const comp = formatForceDetailed({ troops: n('heavy'), lightInf: n('light'), cavalry: n('cav'), archers: n('arc') });
  log(merc.name + ' hired for ' + _mercCost + ' Au. ' + comp + ' added to ' +
    (gen ? gen.name + "'s army" : 'army') + '.' + (_unrest ? ' (+' + _unrest + ' unrest — ' + II.flavour.t('councilDisapproves') + ')' : ''), 'go');
  refresh();
};

// ── Hired bands (docs/features/Implemented/mercenaries-v2.md): every hired unit carries its band (a MERC_POOL
// id) beside isMerc; the band's line for its class gives its name and its edge. ──
function mercBand(bandId) {
  return (bandId && typeof MERC_POOL !== 'undefined' && MERC_POOL.find(b => b.id === bandId)) || null;
}
/** A hired unit's line in its band: its class's, else the band's first (a unit hired before the
 *  band's lines changed). */
function mercLine(bandId, cls) {
  const b = mercBand(bandId);
  return b && b.units ? (b.units.find(l => l.cls === cls) || b.units[0] || null) : null;
}
/** A hired unit's stats: `base` (its people's unit of its class, at its tier) with its band's edge. */
function mercUnitStats(bandId, cls, base) {
  const line = mercLine(bandId, cls), edge = line && line.edge;
  if (!edge || !base) return base;
  const st = Object.assign({}, base);
  Object.keys(edge).forEach(k => { st[k] = Math.max(0, (Number(st[k]) || 0) + edge[k]); });
  return st;
}

// A hired band's kit and colours (MERC_POOL look), else its stats faction's. Looks only.
function mercBandLook(bandId) {
  const b = mercBand(bandId);
  return b ? (b.look || b.spriteFaction) : null;
}

// unit id → the kit a hired unit wears: its own, else its band's.
function mercUnitLooks(army) {
  const out = {};
  if (!army || !Array.isArray(army.units)) return out;
  army.units.forEach(u => {
    if (u && u.isMerc) out[u.id] = u.look || mercBandLook(u.band) || u.spriteFaction || 'neutral';
  });
  return out;
}

/** Old saves: a hired unit takes its band from the army's band records (matched by troop tree and
 *  class, in hiring order); then the records go. Idempotent. */
function migrateMercBands(army) {
  if (!army || !Array.isArray(army.mercenaryBands)) return;
  const left = army.mercenaryBands.map(b => ({ id: b.id, sf: b.spriteFaction, light: b.inf || 0, cav: b.cav || 0, arc: b.arc || 0 }));
  (Array.isArray(army.units) ? army.units : []).forEach(u => {
    if (!u || !u.isMerc || u.band) return;
    const k = u.cls === 'cav' || u.cls === 'arc' ? u.cls : 'light';
    const b = left.find(x => x.sf === u.spriteFaction && x[k] > 0);
    if (!b) return;
    b[k]--;
    u.band = b.id;
    if (!u.look) u.look = mercBandLook(b.id);
  });
  delete army.mercenaryBands;
}

window.recallArmy = function(armyId) {
  const army = G.armies[armyId];
  if (!army) return;
  // Siege lock: pull out of the siege before disbanding home.
  const _rcSiege = (typeof armyActiveSiegeCityId === 'function') ? armyActiveSiegeCityId(armyId) : null;
  if (_rcSiege) {
    const _rc = R(_rcSiege);
    II.topbar.hint('This army is locked in the siege of ' + (_rc ? _rc.name : _rcSiege)
      + ' — pull out of the siege before recalling it.');
    return;
  }
  ensureArmyTierComposition(army);
  // Its men join the home garrison up to what a garrison holds (GARRISON_CAPS); the rest are
  // released, and said so — they used to vanish without a word.
  const homeRegion = R(army.homeRegionId);
  // its specials first, into the garrison's own count of them (armies-special.js)
  let released = II.armies.specialsHome ? II.armies.specialsHome(army, homeRegion) : 0;
  if (homeRegion) {
    ['troops', 'lightInf', 'cavalry', 'archers'].forEach(k => {
      const n = Math.min(army[k] || 0, Math.max(0, GARRISON_CAPS[k] - (homeRegion[k] || 0)));
      homeRegion[k] = (homeRegion[k] || 0) + n;
      released += (army[k] || 0) - n;
    });
  }
  const gen = armyGeneral(army);
  if (gen) { gen.armyId = null; }
  const loc = R(army.locationId);
  log('Army recalled to ' + (homeRegion ? homeRegion.name : 'home') + ' from ' + (loc ? loc.name : '?') + '.'
    + (released && homeRegion ? ' ' + released + ' more than ' + homeRegion.name + ' can hold are released.' : ''), 'go');
  delete G.armies[armyId];
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  updateTopbar(); updateSidebar(); drawMap();
};

// diplomacy-subjugation §5: the ONE march-target list — own land, subject land,
// allied/trade-partner land, and land under an unexpired passage grant (all via
// diploCanTransit). Replaces the duplicated inline filters in army-ui.js.
window.getMarchTargets = function (army) {
  if (!army || II.generals.armyHeals(army)) return [];
  const fleet = (typeof isNavalArmy === 'function') && isNavalArmy(army);
  const sea = (typeof isSeaZone === 'function') ? isSeaZone : function () { return false; };
  return adj(army.locationId).filter(id => {
    const r = R(id);
    if (!r || id === army.locationId) return false;
    if (fleet) return sea(id);
    if (sea(id)) return false;
    if (regionOwnedByPlayer(r)) return true;
    return (typeof diploCanTransit === 'function') && diploCanTransit(r.owner, r);
  });
};

window.moveArmy = function(armyId, targetRegionId) {
  const army = G.armies[armyId];
  if (!army) return;
  // Siege lock: a besieging army holds its position until it pulls out.
  const _mvSiege = armyActiveSiegeCityId(armyId);
  if (_mvSiege) {
    const _mc = R(_mvSiege);
    II.topbar.hint('This army is locked in the siege of ' + (_mc ? _mc.name : _mvSiege)
      + ' — pull out of the siege to march.');
    return;
  }
  // A wounded general heals: his army holds where it stands (generals.js).
  if (II.generals.armyHeals(army)) {
    const _g = armyGeneral(army), _n = II.generals.woundTurns(_g), _at = R(army.locationId);
    II.topbar.hint(_g.name + ' is healing — his ' + II.flavour.t('army') + ' holds at ' + (_at ? _at.name : army.locationId)
      + ' ' + _n + ' more turn' + (_n === 1 ? '' : 's') + '.');
    return;
  }
  const tid = targetRegionId != null ? String(targetRegionId) : '';
  const fromRegion = R(army.locationId);
  const toRegion = R(tid);
  if (!toRegion || !fromRegion) return;
  const neighbors = adj(army.locationId);
  if (!neighbors.some(n => String(n) === tid)) {
    II.topbar.hint('That region is not adjacent.'); return;
  }
  // ── Sea travel (sea-territories Phase 3) ──────────────────────────────────
  const _isSea = (typeof isSeaZone === 'function') ? isSeaZone : () => false;
  const fromSea = _isSea(army.locationId);
  const toSea   = _isSea(tid);
  // diplomacy-subjugation §5: land transit is a RULE, not a dropdown filter —
  // player armies may only enter foreign land they hold transit rights over.
  if (!toSea && toRegion && !regionOwnedByPlayer(toRegion)
      && (!army.faction || army.faction === II.utils.playerKey())
      && typeof diploCanTransit === 'function' && !diploCanTransit(toRegion.owner, toRegion)) {
    II.topbar.hint('No right of passage through ' + toRegion.name + ' — negotiate passage, ally, or subjugate.');
    return;
  }
  // ── Sea movement (naval-combat) ──────────────────────────────────────────
  // Only fleets (naval armies) move on water; land armies cross by boarding a
  // fleet. Fleets stay at sea and unload via disembark, never marching onto land.
  if (toSea && !isNavalArmy(army)) {
    II.topbar.hint('Land armies cannot sail on their own — board a fleet at the coast to cross water.');
    return;
  }
  if (!toSea && isNavalArmy(army)) {
    // a harbour of its own on its sea: it puts in (naval-v2.md §19)
    if (typeof fleetPorts === 'function' && fleetPorts(army).indexOf(tid) >= 0) { putInFleet(armyId, tid); return; }
    II.topbar.hint('Fleets stay at sea — disembark your troops onto the coast, or put into a harbour of yours.');
    return;
  }
  if (toSea) {
    // Free movement at sea: fleets of factions NOT at war coexist in a zone.
    // Only sailing into a zone held by a fleet we are AT WAR with triggers a
    // naval battle — movement is never a declaration of war (declare via the
    // diplomacy panel or by attacking their land).
    const hostileFleet = Object.values(G.armies || {}).find(a =>
      a && a.id !== armyId && String(a.locationId) === String(tid) && a.faction && a.faction !== army.faction
      && (typeof diploAtWar === 'function') && diploAtWar(army.faction, a.faction));
    if (hostileFleet) {
      army.marchCount = (army.marchCount || 0) + 1;
      army.acted = true;
      if (typeof resolveNavalEncounter === 'function') resolveNavalEncounter(army, hostileFleet, String(tid));
      if (typeof refresh === 'function') refresh();
      else { updateTopbar(); updateSidebar(); drawMap(); }
      return;
    }
  }
  army.marchCount = (army.marchCount || 0) + 1;
  const gen = armyGeneral(army);
  // Free first march per turn. Land legates get it from Quick March (tact_t1);
  // admirals get the same from Swift Oars (pilot_t1) — fleets march through this
  // very function, so the naval skill needed no new movement system, only its own
  // key here. (pilot_t1 advertised this for a long time without implementing it.)
  const _isFleet = (typeof isNavalArmy === 'function') && isNavalArmy(army);
  const _marchSkill = _isFleet ? 'pilot_t1' : 'tact_t1';
  const _freeMarch = gen && Array.isArray(gen.skills) && gen.skills.includes(_marchSkill) && army.marchCount === 1;
  if (!_freeMarch) army.acted = true;
  army.locationId = tid;
  // Fog of war: a marching player army charts its destination + 1 adj ring.
  if ((!army.faction || army.faction === II.utils.playerKey()) && window.II && II.fog) II.fog.reveal(tid);
  const genName = gen ? gen.name + ' ' : '';
  log(genName + 'army marches to ' + toRegion.name + (_freeMarch ? (_isFleet ? ' (Swift Oars — action preserved).' : ' (Quick March — action preserved).') : '.'), 'go');
  if (typeof refresh === 'function') refresh();
  else { updateTopbar(); updateSidebar(); drawMap(); }
};

// ── Siege context (improved-siege Phase 0/1) ────────────────────────────────
// One door for "what is this siege doing?". Every siege-aware read — the army's UI,
// the storm (its walls' arrows) and its auto-resolve — speaks in terms of the values
// this returns instead of recomputing effective fort inline.

// Normalise a raw G.sieges record (legacy or expanded) into a stable read shape.
// Legacy records are { armyId, fortReduction }; new fields default safely so old
// saves read without being mutated. Returns null for a missing record.
window.normalizeSiegeRecord = function(raw) {
  if (!raw) return null;
  return {
    armyId: raw.armyId,
    turns: Math.max(1, Number(raw.turns || 1)),
    fortReduction: Math.max(0, Number(raw.fortReduction || 0)),
    breachProgress: Math.max(0, Number(raw.breachProgress || 0)),
    breached: !!raw.breached || Number(raw.breachProgress || 0) >= 100,
    defenderMoralePenalty: Math.max(0, Number(raw.defenderMoralePenalty || 0)),
    garrisonStart: raw.garrisonStart != null ? Math.max(0, Number(raw.garrisonStart)) : null,
    garrisonAttritionAppliedTurn: raw.garrisonAttritionAppliedTurn || null,
    attackerAttritionAppliedTurn: raw.attackerAttritionAppliedTurn || null,
    // its works (siege.js) — null on a record from before them
    fronts: raw.fronts || null,
    battery: raw.battery || null,
  };
};

// Resolve the effective-fort picture for an assault on `cityId`.
//   baseFort       — the city's raw fort level (region.fort)
//   fortReduction  — the active siege's reduction, clamped to baseFort
//   effectiveFort  — baseFort - fortReduction (used by UI, melee, quick battle)
//   wallFireFort   — like effectiveFort, but a defending general with state_t3a
//                    (Fortress Commander) negates the reduction. Kept separate so
//                    wall-fire and melee/quick math can never silently drift.
//   wallDamage     — what the battery has knocked off the walls (0..1), as their arrows
//                    feel it (II.siegeSim.wallFire); the same general negates it.
window.getSiegeContext = function(cityId, attackerArmyId) {
  const city = R(cityId);
  const siege = normalizeSiegeRecord(G.sieges && G.sieges[cityId]);
  const baseFort = Math.max(0, Number((city && city.fort) || 0));
  const fortReduction = Math.min(baseFort, siege ? siege.fortReduction : 0);
  const effectiveFort = Math.max(0, baseFort - fortReduction);

  let wallFireReduction = fortReduction, wallDamage = siege ? Math.min(1, siege.breachProgress / 100) : 0;
  if ((wallFireReduction > 0 || wallDamage > 0) && typeof getGeneralAtRegion === 'function') {
    const defGen = getGeneralAtRegion(cityId);
    if (defGen && Array.isArray(defGen.skills) && defGen.skills.includes('state_t3a')) {
      wallFireReduction = 0;
      wallDamage = 0;
    }
  }
  // the battery's ballistae sweep the walls: fewer arrows from them (siege.js, SIEGE_RULES)
  const SR = window.SIEGE_RULES, balls = siege && siege.battery ? siege.battery.ballistae || 0 : 0;
  const sweep = SR ? Math.min(SR.sweepMax, balls * SR.sweepPerBallista) : 0;
  const wallFireFort = Math.max(0, baseFort - wallFireReduction - sweep);

  return {
    cityId,
    attackerArmyId: attackerArmyId || (siege ? siege.armyId : null),
    active: !!siege,
    turns: siege ? siege.turns : 0,
    baseFort,
    fortReduction,
    effectiveFort,
    wallFireFort,
    wallDamage,
    breachProgress: siege ? siege.breachProgress : 0,
    breached: siege ? siege.breached : false,
    defenderMoralePenalty: siege ? siege.defenderMoralePenalty : 0,
  };
};

// The city id this army is actively besieging, or null. A besieging army is
// LOCKED to its siege: it may only storm that city; moving, attacking elsewhere
// or recalling requires pulling out first (armyPullOutSiege).
window.armyActiveSiegeCityId = function(armyId) {
  if (!G.sieges) return null;
  const hit = Object.entries(G.sieges).find(([, s]) => s && s.armyId === armyId);
  return hit ? hit[0] : null;
};

// Abandon an active siege — frees the army for other orders. Deliberately does
// NOT consume the army's action: pulling out is a release, not a manoeuvre.
window.armyPullOutSiege = function(armyId, cityId) {
  const army = G.armies[armyId];
  if (!army) return;
  const cid = cityId || armyActiveSiegeCityId(armyId);
  if (!cid || !G.sieges[cid] || G.sieges[cid].armyId !== armyId) {
    II.topbar.hint('This army is not conducting a siege.'); return;
  }
  const city = R(cid);
  delete G.sieges[cid];
  const gen = armyGeneral(army);
  log((gen ? gen.name + "'s army" : 'Your army') + ' pulls out from the siege of '
    + (city ? city.name : cid) + '. The siege works are abandoned.', 'wa');
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  refresh();
};

// The sieges the player's armies could begin now, by armyBesiege's own tests (the war's gate too): their scenes
// are made at the end of the turn, before they are asked for (endturn.js → cutscene.js prepareTurn). Each town once.
function likelySieges() {
  const pk = II.utils.playerKey(), out = [], seen = new Set();
  Object.values(G.armies || {}).forEach(army => {
    if (!army || army.acted || (army.faction && army.faction !== pk) || armyActiveSiegeCityId(army.id)) return;
    if (typeof isNavalArmy === 'function' && isNavalArmy(army)) return;
    if ((army.troops || 0) + (army.lightInf || 0) + (army.cavalry || 0) + (army.archers || 0) < 5) return;
    adj(army.locationId).forEach(id => {
      const t = R(id);
      if (!t || seen.has(t.id) || !(t.fort > 0) || !t.owner || t.owner === pk || (G.sieges && G.sieges[t.id])) return;
      if (typeof canWage === 'function' && !canWage(pk, t)) return;
      seen.add(t.id);
      out.push({ you: pk, them: t.owner, town: t.id });   // (as armyBesiege plays it: the same keys, in order)
    });
  });
  return out;
}

// Begin a siege of a fortified city. Costs the army's turn.
// The siege flag reduces the fort modifier in the following assault.
window.armyBesiege = function(armyId, targetRegionId) {
  const army = G.armies[armyId];
  if (!army) return;
  if (army.acted) { II.topbar.hint('This army has already acted this turn.'); return; }
  const target = R(targetRegionId);
  if (!target || target.fort <= 0) { II.topbar.hint('No fortifications to besiege.'); return; }
  if (!adj(army.locationId).includes(targetRegionId)) {
    II.topbar.hint('Target not adjacent to army position.'); return;
  }
  // (every unit counts, its light infantry too — as the order that offers the siege counts them, army-orders.js)
  const totalStrength = (army.troops||0) + (army.lightInf||0) + (army.cavalry||0) + (army.archers||0);
  if (totalStrength < 5) { II.topbar.hint('Need at least 5 units to conduct a siege.'); return; }

  if (G.sieges[targetRegionId]) { II.topbar.hint('That city is already under siege.'); return; }
  // One siege per army — a committed army can't invest a second city at once.
  const _busy = Object.entries(G.sieges).find(([cid, s]) => s && s.armyId === armyId);
  if (_busy) {
    const _bc = R(_busy[0]);
    II.topbar.hint('This army is already besieging ' + (_bc ? _bc.name : 'another city') + '.');
    return;
  }
  // punic-opening: a siege of Syracusae summons Hiero's envoys first, as an attack does (armyAttack).
  if (typeof openingInterceptAttack === 'function' && openingInterceptAttack(targetRegionId)) return;
  // diplomacy-refinement R3: a siege is an act of war — the same gate as
  // armyAttack, or you could invest a peace-state power and let the auto-
  // breakthrough storm them war-free. Last, so a truce is never broken for a siege refused above.
  if (typeof canWage === 'function' && !canWage(II.utils.playerKey(), target)) {
    const _foe = II.diplomacy.warPartyOf(target.owner);   // (an AI power's client: its liege — C45)
    const _bf = (G.diplomacy && G.diplomacy.factions) ? G.diplomacy.factions[_foe] : null;
    // a truce can be broken, as armyAttack's: its card shows the bill, and on confirm the siege re-enters at war
    if (_bf && _bf.contact && _bf.state === 'truce') {
      II.diplomacyCards.breakTruce(_foe, function () {
        diploBreakTruce(_foe);
        armyBesiege(armyId, targetRegionId);
      });
      return;
    }
    const _bn = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[_foe] && FACTION_DATA[_foe].name) || _foe;
    if (_bf && (_bf.state === 'peace' || _bf.state === 'cold_war')) {
      II.topbar.hint('You are not at war with ' + _bn + ' — declare war in the Diplomacy panel first.');
    } else {
      II.topbar.hint('You cannot besiege ' + (target.name || 'that city') + ' — a treaty or truce protects it.');
    }
    return;
  }

  army.acted = true;

  // Besieging COMMITS the army: it holds its position while its works go up turn by turn on three
  // fronts and the battery (siege.js; siege-v2.md §10), and the siege lifts if it moves away.
  II.siege.lay(army, target);

  const gen = armyGeneral(army);
  const who = gen ? gen.name + "'s army" : 'Your army';
  log(who + ' invests ' + target.name + ' and lays siege.', 'go');
  // the scene, after the siege is committed (cutscene.js; invalid attempts return above and never reach this)
  if (II.cutscene) II.cutscene.play('siege', { you: II.utils.playerKey(), them: target.owner, town: target.id });
  refresh();
  // its works are set in the army's Siege tab, opened once the scene has closed (laid out under the card, it held
  // the card back; with scenes off, at once)
  G.selectedArmy = armyId;
  const siegeTab = () => {
    if (typeof showArmyBar === 'function') showArmyBar(armyId);
    if (II.ui && II.ui.armyBar && II.ui.armyBar.tab) II.ui.armyBar.tab('siege');
  };
  if (II.cutscene) II.cutscene.whenDone(siegeTab); else siegeTab();
};

// ── COMBINED STACK ATTACK ────────────────────────────────────────────────────
// docs/features/combined-stack-attack.md. Co-located armies already defend
// together (effectiveDefender); these let them ATTACK together too.

/** Player armies stacked with `army` that are free to join its assault. */
function armyCoLocatedAllies(army) {
  if (!army || !G.armies) return [];
  return Object.values(G.armies).filter(a => {
    if (!a || a.id === army.id) return false;
    if (String(a.locationId) !== String(army.locationId)) return false;
    if (a.faction && a.faction !== II.utils.playerKey()) return false;           // player stacks only
    if (typeof isNavalArmy === 'function' && isNavalArmy(a)) return false;
    if (a.acted) return false;
    // Locked into a siege of its own → it may only storm that city.
    if (typeof armyActiveSiegeCityId === 'function' && armyActiveSiegeCityId(a.id)) return false;
    if (II.generals.armyHeals(a)) return false;                                  // its general heals: it holds
    return (Array.isArray(a.units) ? a.units.length : 0) > 0;
  });
}
window.armyCoLocatedAllies = armyCoLocatedAllies;

/**
 * Flat per-figure list for the whole attacking force, ordered to match battle.js's
 * spawn order (per class: mercs first, then levy tier 1→3) so every spawned figure
 * can be stamped with its parentUnitId.
 *
 * Rendered figures are capped per class by BATTLE_FIGURE_CAPS — the same ceiling
 * the DEFENDER respects via _scaledBattleFigures, stretched by the number of
 * participating armies (see II.battleSpawn.figureCaps) so a combined assault
 * fields more figures rather than squeezing them into one army's budget. A single
 * 20-stack army never reached the base cap, so the attacker's uncapped path was
 * invisible; a combined force would blow past it. When a class is over the cap
 * every unit in it renders
 * proportionally fewer figures, and `figureMap` records rendered↔real per unit so
 * resolveArmyBattle can scale survivors back up (otherwise units would shrink
 * permanently — figureCount is written straight from the survivor count).
 *
 * @returns {{list:Object, figureMap:Object, scaled:boolean}|null}
 */
function buildAttackerFigureList(armies) {
  const list = armies.filter(a => a && Array.isArray(a.units));
  if (!list.length) return null;
  // The ceiling stretches with the number of participating armies, so a combined
  // assault renders a visibly bigger force instead of compressing everyone into a
  // single army's budget. II.battleSpawn.figureCaps owns the rule (and the bound).
  const caps = (II.battleSpawn && II.battleSpawn.figureCaps)
    ? II.battleSpawn.figureCaps(list.length)
    : ((typeof BATTLE_FIGURE_CAPS !== 'undefined' && BATTLE_FIGURE_CAPS)
        ? BATTLE_FIGURE_CAPS : { heavy: 200, light: 200, cav: 200, arc: 200 });
  const figureMap = {};
  let scaled = false;

  function buildList(cls) {
    // Units of this class across every participant, initiator-first.
    const units = [];
    list.forEach(a => {
      const looks = mercUnitLooks(a);
      // An ally's men under your command fight and look as their own people, as a hired band's do (armies-support.js).
      const side = a.faction || a.owner, ally = II.support && side && !II.utils.isPlayerKey(side) ? side : null;
      (a.units || []).forEach(u => {
        if (!u || u.cls !== cls) return;
        const raw = Number(u.figureCount);
        const fc = Number.isFinite(raw) ? Math.max(0, raw) : unitFigureScale();
        if (fc > 0) units.push({ u, fc, look: looks[u.id] || null, ally });
      });
    });
    if (!units.length) return [];

    const total = units.reduce((s, x) => s + x.fc, 0);
    const cap = Math.max(1, Number(caps[cls]) || 200);
    // Downscale only when the force exceeds what the battle can render. Every
    // unit keeps at least one figure so no stack silently vanishes from the field.
    const ratio = total > cap ? cap / total : 1;
    if (ratio < 1) scaled = true;

    // Largest-remainder allocation: per-unit rounding alone overshoots the cap
    // (30 units × round(10 × 0.667) = 210 > 200). Floor everything, then hand the
    // leftover figures to the largest fractional parts, so the class total lands
    // on the cap exactly — the budget is the point of this whole mechanism.
    const renderedByIdx = [];
    if (ratio < 1) {
      let used = 0;
      const rema = [];
      units.forEach(({ fc }, i) => {
        const exact = fc * ratio;
        const base  = Math.max(1, Math.floor(exact));
        renderedByIdx[i] = base;
        used += base;
        rema.push({ i: i, frac: exact - Math.floor(exact) });
      });
      let spare = cap - used;                       // may be negative if units > cap
      if (spare > 0) {
        rema.sort((a, b) => b.frac - a.frac);
        for (let k = 0; k < rema.length && spare > 0; k++, spare--) renderedByIdx[rema[k].i]++;
      }
    }

    const mercs = [];
    const levy  = [[], [], []];
    units.forEach(({ u, fc, look, ally }, idx) => {
      const rendered = ratio < 1 ? renderedByIdx[idx] : fc;
      figureMap[u.id] = { rendered: rendered, real: fc };
      const entry = {
        unitId: u.id, cls: u.cls, tier: u.tier,
        isMerc: !!u.isMerc || !!ally, spriteFaction: u.spriteFaction || ally || null, look, band: u.band || null,
        special: u.special || null,
      };
      if (u.isMerc) {
        for (let i = 0; i < rendered; i++) mercs.push(entry);
      } else {
        const t = Math.max(1, Math.min(3, Number(u.tier) || 1)) - 1;
        for (let i = 0; i < rendered; i++) levy[t].push(entry);
      }
    });
    return mercs.concat(levy[0], levy[1], levy[2]);
  }

  return {
    list: { heavy: buildList('heavy'), light: buildList('light'),
            cav: buildList('cav'),     arc: buildList('arc') },
    figureMap: figureMap,
    scaled: scaled,
  };
}
window.buildAttackerFigureList = buildAttackerFigureList;

/**
 * @param {string[]} [joinerIds] co-located armies joining a combined assault.
 *   Omitted/empty → the classic solo attack, byte-identical to before.
 * @param {{ auto?: boolean }} [opts] auto: decided at once (armies-autoresolve.js) — every gate
 *   below the same, the battle not opened (battle-engine-v2.md §20, the order's Auto-resolve).
 */
window.armyAttack = function(armyId, targetRegionId, joinerIds, opts) {
  const army = G.armies[armyId];
  if (!army) return;
  // Siege lock: a besieging army may only storm the city it besieges.
  const _siegedCid = armyActiveSiegeCityId(armyId);
  if (_siegedCid && String(targetRegionId) !== String(_siegedCid)) {
    const _sc = R(_siegedCid);
    II.topbar.hint('This army is locked in the siege of ' + (_sc ? _sc.name : _siegedCid)
      + ' — pull out of the siege to attack elsewhere.');
    return;
  }
  // A wounded general heals: his army holds — no attack (generals.js).
  if (II.generals.armyHeals(army)) {
    const _g = armyGeneral(army), _n = II.generals.woundTurns(_g);
    II.topbar.hint(_g.name + ' is healing — his ' + II.flavour.t('army') + ' cannot attack for ' + _n + ' more turn' + (_n === 1 ? '' : 's') + '.');
    return;
  }
  const targetRegion = R(targetRegionId);
  if (!targetRegion) return;
  if (!adj(army.locationId).includes(targetRegionId)) {
    II.topbar.hint('Target not adjacent to army position.'); return;
  }
  if (army.acted) {
    II.topbar.hint('This army has already acted this turn.'); return;
  }
  // punic-opening: an approach on Syracusae summons Hiero's envoys rather than
  // deleting the arc. Interrupts once — refuse his terms and the next attack goes
  // through. Inert outside a Rome campaign (G.opening absent).
  if (typeof openingInterceptAttack === 'function' && openingInterceptAttack(targetRegionId)) return;
  if (targetRegion.owner === II.utils.playerKey()) {
    II.topbar.hint('Cannot attack ' + II.flavour.adj('a') + ' region.'); return;
  }
  // Phase 4: the diplomacy state machine is the single war gate. Truce / NAP /
  // trade / alliance / not-yet-met all hard-refuse the attack.
  if (typeof canWage === 'function' && !canWage(II.utils.playerKey(), targetRegion)) {
    const foe = II.diplomacy.warPartyOf(targetRegion.owner);   // (an AI power's client: its liege — C45)
    const f = (G.diplomacy && G.diplomacy.factions) ? G.diplomacy.factions[foe] : null;
    // diplomacy-subjugation §10: a truce CAN be broken — knowingly, at a price. Its card (diplomacy-cards.js)
    // shows the bill; on confirm diploBreakTruce applies it (opinion hits, oathbreaker brand, no_cb war) and the
    // attack re-enters legally.
    if (f && f.contact && f.state === 'truce') {
      II.diplomacyCards.breakTruce(foe, function () {
        diploBreakTruce(foe);
        armyAttack(armyId, targetRegionId, joinerIds, opts);   // re-enter — now legally at war
      });
      return;
    }
    let why = 'You cannot attack there.';
    if (f) {
      const _nm = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[foe] && FACTION_DATA[foe].name) || foe;
      if (!f.contact)              why = 'You have not made contact with this faction.';
      else if (f.state === 'truce')    why = 'Truce in effect' + (typeof f.stateUntil === 'number' ? ' until turn ' + f.stateUntil : '') + '.';
      else if (f.state === 'nap')      why = 'A non-aggression pact is in effect.';
      else if (f.state === 'alliance') why = 'You are allied with this faction.';
      // diplomacy-refinement R3: no more sliding into war by attacking (a trade ends with the declaration).
      else if (f.state === 'peace' || f.state === 'cold_war' || f.state === 'trade') {
        why = 'You are not at war with ' + _nm + ' — declare war in the Diplomacy panel first.';
      }
    }
    II.topbar.hint(why);
    return;
  }
  // R3: war against contacted great powers starts ONLY via the formal
  // declaration (canWage blocks the peace-state attack above) — the old
  // implicit attack→war slide is gone.

  // Naval invasion (L6): an embarked fleet on a sea zone storming an adjacent
  // coastal city. Requires embarked land troops (warships alone can blockade/clear
  // sea but never capture). Rather than the old silent quickBattle, this now falls
  // through to the shared animated startBattle path below, tagged with a 'shore'
  // terrain + naval-invasion backdrop. The "landing penalty" is baked into
  // TERRAIN_TABLE.shore (no bespoke combat code); resolveArmyBattle disembarks the
  // survivors onto the captured city on a win (the fleet's ships stay at sea).
  // AI coastal assaults keep their own quick-resolve path in ai.js.
  let _navalInvasion = false;
  if (typeof isSeaZone === 'function' && isSeaZone(army.locationId)) {
    const NC = (typeof NAVAL_CONSTANTS !== 'undefined') ? NAVAL_CONSTANTS : {};
    const landAboard = (army.troops || 0) + (army.lightInf || 0) + (army.cavalry || 0) + (army.archers || 0);
    if (NC.assaultRequiresLand !== false && landAboard <= 0) {
      II.topbar.hint('Warships cannot storm a city — embark land troops to assault from the sea.');
      return;
    }
    _navalInvasion = true;
  }
  // The order given: every check above has passed. Auto-resolved, the result card follows at once
  // and its sound is the moment's (the two had sounded together).
  if (!(opts && opts.auto)) II.audio.play('attack');

  // combined-stack-attack: resolve + re-validate the joiners here (never trust the
  // caller's list — the chooser may be stale, and the AI passes ids directly).
  // A naval assault stays solo: the landing is bounded by the fleet's own hold.
  // Armies from next door come by the same list (armies-support.js).
  const _joiners = (!_navalInvasion && Array.isArray(joinerIds) && joinerIds.length)
    ? (function () {
        const sup = II.support ? II.support.forAttack(army, targetRegion) : null;
        const eligible = new Set((sup ? sup.here.concat(sup.next) : armyCoLocatedAllies(army)).map(a => a.id));
        return joinerIds.filter(id => eligible.has(id)).map(id => G.armies[id]).filter(Boolean);
      })()
    : [];

  // An assault from the sea is made by the parties sent (joinerIds: armies-aboard.js); the others stay aboard, set
  // aside until it is over (resolveArmyBattle).
  if (_navalInvasion) II.aboard.setOut(army, joinerIds);
  // Build a pseudo-attacker region using army stats + general (a landing's: the general aboard who leads it)
  const gen = II.generals.battleCommander(army);
  // combined-stack-attack: the force is the initiator plus any joiners the player
  // picked (or the AI selected). Solo attacks pass no joiners and behave exactly
  // as before. _combatants is initiator-first so the per-class figure cap trims
  // joiners, never the army you clicked.
  const _combatants = [army].concat(_joiners);
  const _sum = (k) => _combatants.reduce((s, a) => s + (Number(a[k]) || 0), 0);
  const pseudoAttacker = {
    id:army.homeRegionId,
    name: _combatants.length > 1
      ? ((gen ? gen.name + "'s" : II.flavour.adj('Cap')) + ' Combined Army')
      : (gen ? gen.name + "'s Army" : II.flavour.adj('Cap') + ' Army'),
    owner:II.utils.playerKey(), troops:_sum('troops'), lightInf:_sum('lightInf'),
    cavalry:_sum('cavalry'), archers:_sum('archers'),
    fort:0, income:0, road:false,
  };
  // individual-units PR 4: build a flat figure list so battle.js can attribute
  // every spawned figure back to a specific army.units[] record. Each unit
  // contributes `figureCount` entries, in the same order battle.js spawns from
  // troops / lightInf / cavalry / archers (class buckets, low tier first).
  const _figBuild = buildAttackerFigureList(_combatants);
  pseudoAttacker._unitFigureList = _figBuild ? _figBuild.list : null;
  // The defender's cap has to stretch by the same factor as the attacker's, or a
  // big garrison would be clipped while the assault is not — which would distort
  // the fought ratio in the attacker's favour instead of just rendering more men.
  pseudoAttacker._assaultArmyCount = _combatants.length;

  // Every participant spends its turn; those of yours standing with the initiator advance on a win,
  // those from next door stay home (armies-support.js), and an ally's army has had its move. The
  // initiator also carries the roster + the rendered↔real figure map so resolveArmyBattle can
  // route survivors back to the right army at the right scale.
  _combatants.forEach(a => {
    a.acted = true;
    if (a.faction && !II.utils.isPlayerKey(a.faction)) a._aiLentTurn = G.turn || 1;
    else if (String(a.locationId) === String(army.locationId)) a._attackTarget = targetRegionId;
  });
  if (II.support) II.support.mark(_combatants);
  // Your subjects with you in it: taken, the city may be granted to one (settlement.js Grant, subjects-bond.js).
  const _yours = diploSubjectsOf(II.utils.playerKey());
  targetRegion._fellows = { turn: G.turn || 1, sids: _yours.filter(f => _combatants.some(a => a.faction === f)) };
  if (_combatants.length > 1) army._combinedParticipants = _combatants.map(a => a.id);
  if (_figBuild && _figBuild.scaled) army._combinedFigureMap = _figBuild.figureMap;

  // Register a battle-end callback to update army after battle
  window._pendingArmyBattleId = armyId;

  // An assault on walls (any fort > 0) is a storm, fought in its own battle (siege-battle.js): the
  // siege's picture and what the siege of one of these armies built against them (siege.js stormOf;
  // none laid: ladders and axes). A target without walls is a field battle.
  const _isFortAssault = (Number(targetRegion.fort || 0) > 0);
  const _battleCtx = _isFortAssault
    ? { type: 'land_siege',
        siege: (typeof getSiegeContext === 'function') ? getSiegeContext(targetRegionId, armyId) : null }
    : { type: 'field' };
  if (_isFortAssault) {
    const _rec = G.sieges && G.sieges[targetRegionId];
    _battleCtx.storm = II.siege.stormOf(_rec && _combatants.some(a => a.id === _rec.armyId) ? _rec : null, targetRegionId);
  }
  // L6: a coastal assault forces the 'shore' terrain (landing penalty via
  // TERRAIN_TABLE.shore) + the naval-invasion backdrop; against walls it opens as a landing, then storms.
  if (_navalInvasion) { _battleCtx.terrain = 'shore'; _battleCtx.navalInvasion = true; }
  // campaign-terrain.md: the ground — the town's own, or the move's (a strait is a landing, a mountain
  // pass a hill, a river on the march a river crossing); an assault on walls is fought at them.
  const _ground = II.terrain.forBattle(targetRegion, _navalInvasion ? null : army.locationId, { walls: _isFortAssault });
  _battleCtx.cover = _ground.cover;
  if (!_navalInvasion) {
    _battleCtx.terrain = _ground.terrain;
    if (_ground.river) { _battleCtx.river = _ground.river; _battleCtx.frozen = _ground.frozen; }
    if (_ground.landing) _battleCtx.navalInvasion = true;   // a strait is crossed by boat: the landing's picture
  }
  // The enemy's hosts from next door (armies-support.js): a field battle's defenders too, the caps
  // stretched by the larger side's armies; none into a storm, nor on a landing.
  const _defHelp = (!_isFortAssault && !_navalInvasion && II.support) ? II.support.aiDefenders(targetRegion, II.utils.playerKey()) : [];
  if (_defHelp.length) {
    _battleCtx.hosts = Object.values(G.armies).filter(a => a && a.faction && II.support.defends(a, targetRegion))
      .concat(_defHelp).map(a => a.id);
    II.support.mark(_defHelp);
    pseudoAttacker._assaultArmyCount = Math.max(_combatants.length, _defHelp.length + 1);
  }
  // Engine v2: the enemy's plan and stratagems are shown when you know its defence — an agent in the
  // city, or a host on it scouted (espionage.js; the attack card counts them so).
  // Auto-resolve: decided here, the battle never opened (armies-autoresolve.js).
  if (opts && opts.auto && II.armies.resolveAttack) {
    II.armies.resolveAttack({ army, combatants: _combatants, pseudo: pseudoAttacker, target: targetRegion, ctx: _battleCtx, helpers: _defHelp });
    return;
  }
  if (II.battleSim) {
    II.battleSim.options.scouted = !!(II.espionage && (II.espionage.knows(targetRegion)
      || Object.values(G.armies || {}).some(h => h && String(h.locationId) === String(targetRegion.id)
        && !II.utils.isPlayerKey(h.faction) && II.espionage.isHostScouted(h))));
  }
  startBattle(pseudoAttacker, targetRegion, { battleContext: _battleCtx });
};

// Called after army battle resolves — updates army troops or removes it
//   unitAttribution (PR 4): { survivorsByUnitId, routedUnitIds }
//   When present, per-unit figureCount is decremented from the survivor map and
//   units that hit 0 figures are removed. Falls back to legacy bulk trim when
//   absent (region-attack path that has no per-unit attribution).
window.resolveArmyBattle = function(armyId, survivingInf, survivingCav, won, unitAttribution) {
  const army = G.armies[armyId];
  if (!army) return;

  // ── combined-stack-attack: fan the one battle result out to every participant ──
  // Attribution is keyed by globally-unique unit id, so each army only ever picks
  // up its OWN units below — the routing is simply "run this per participant".
  const _participants = army._combinedParticipants;
  const _figureMap    = army._combinedFigureMap;
  delete army._combinedParticipants;
  delete army._combinedFigureMap;
  if (_figureMap && unitAttribution && unitAttribution.survivorsByUnitId) {
    // Undo the render downscale: a unit that fought at half figures reports half
    // its survivors, and figureCount is written straight from that number.
    const scaled = {};
    Object.keys(unitAttribution.survivorsByUnitId).forEach(uid => {
      const s = Math.max(0, Number(unitAttribution.survivorsByUnitId[uid]) || 0);
      const m = _figureMap[uid];
      scaled[uid] = (m && m.rendered > 0 && m.real > m.rendered)
        ? Math.min(m.real, Math.round(s * m.real / m.rendered))
        : s;
    });
    unitAttribution = { survivorsByUnitId: scaled, routedUnitIds: unitAttribution.routedUnitIds };
  }
  if (Array.isArray(_participants) && _participants.length > 1) {
    _participants.forEach(pid => {
      if (pid === armyId) return;
      // Each joiner resolves through this same funnel: advance/destruction, unit
      // casualties, veterancy and general XP all reuse the single-army path.
      const _j = G.armies[pid];
      if (_j) _j._combinedSubordinate = true;      // reduced general XP (he joined, didn't lead)
      window.resolveArmyBattle(pid, 0, 0, won, unitAttribution);
    });
  }
  const _isSubordinate = !!army._combinedSubordinate;
  delete army._combinedSubordinate;
  // nothing fought (a retreat before the charge, battle.js: B27): no experience, no battle for the general
  const _noFight = !!(unitAttribution && unitAttribution.noFight);

  // Apply location update from attack (was stored before battle started).
  // L6: a naval attacker (amphibious invasion) does NOT move its fleet onto land —
  // its surviving troops disembark onto the captured city at the end instead, and
  // the ships stay on the sea zone. Captured below via disembarkFleet.
  const _navalAttacker = (typeof isNavalArmy === 'function') && isNavalArmy(army);
  if (won && army._attackTarget && !_navalAttacker) {
    army.locationId = army._attackTarget;
    // Fog of war: advancing after a won battle charts the new position's ring.
    if ((!army.faction || army.faction === II.utils.playerKey()) && window.II && II.fog) {
      II.fog.reveal(army.locationId);
    }
  }
  const _navalWinTarget = (won && _navalAttacker && army._attackTarget) ? army._attackTarget : null;
  delete army._attackTarget;

  const hasUnitAttribution = unitAttribution && Array.isArray(army.units) &&
    (unitAttribution.survivorsByUnitId || unitAttribution.routedUnitIds);
  // Scoped to THIS army's units: with a combined attack the survivor map covers
  // every participant, so an unscoped check would keep a wiped army alive on a
  // different army's survivors. (Identical behaviour for a solo attack.)
  const hasAttributedSurvivors = hasUnitAttribution && army.units
    .some(u => u && Math.max(0, Number((unitAttribution.survivorsByUnitId || {})[u.id]) || 0) > 0);

  // Who led it: the army's general — a landing's is the general aboard (battleCommander); the
  // admiral who carried them earns the sea's XP for the crossing, as in a sea battle.
  const commander = II.generals.battleCommander(army);
  // A landing's other generals fought under him, as armies joining an attack do: half his experience, his risks.
  const _led = commander ? [commander].concat(_navalAttacker ? II.aboard.parties(army).map(p => p.gen).filter(g => g && g !== commander) : []) : [];
  if (_navalAttacker && armyGeneral(army) && !_noFight) awardAdmiralXP(armyGeneral(army), won);

  if (!hasAttributedSurvivors && survivingInf <= 0 && survivingCav <= 0) {
    // Army destroyed — 50/50 the general survives or is killed. A landing wiped on the shore loses
    // its troops, not the fleet: the ships and the admiral stay at sea, and the general who led
    // them, if he lives, is back aboard.
    _led.forEach((gen, i) => {
      awardGeneralXP(gen, false, _isSubordinate || i > 0);
      if (Math.random() < 0.5) {
        if (_navalAttacker) {
          log(gen.name + ' escapes the beach and is back aboard the fleet.', 'wa');
        } else {
          // General escapes — becomes unassigned at homeRegionId, ready to lead a new army
          gen.armyId = null;
          const home = R(army.homeRegionId);
          log(gen.name + ' escapes the destruction of his army and returns to '
            + (home ? home.name : 'home') + '.', 'wa');
        }
      } else {
        // General is killed or captured
        log(gen.name + ' is lost in battle.', 'ba');
        if (_navalAttacker) army.passengerGenerals = (army.passengerGenerals || []).filter(id => id !== gen.id);
        if (!gen.faction && II.reactions) II.reactions.died(gen, army.locationId);   // his death, its card (events-reactions.js)
        delete G.generals[gen.id];
      }
    });
    if (!_led.length) log(_navalAttacker ? 'The landing is thrown back into the sea.' : 'Army destroyed.', 'wa');
    if (_navalAttacker) {
      army.units = [];
      rebuildLegacyShadowsFromUnits(army);
    } else {
      delete G.armies[armyId];
    }
  } else {
    ensureArmyTierComposition(army);
    if (typeof ensureArmyStackXp === 'function') ensureArmyStackXp(army);
    const _levyBefore = typeof countLevySlots === 'function' ? countLevySlots(army) : 0;
    if (hasUnitAttribution) {
      // individual-units PR 4c: per-unit casualty resolution. Each unit gets its
      // figureCount set to the count of its surviving figures (0 = destroyed).
      const surv = unitAttribution.survivorsByUnitId || {};
      const routedSet = new Set(unitAttribution.routedUnitIds || []);
      army.units.forEach(u => {
        if (!u) return;
        u.figureCount = Math.max(0, Number(surv[u.id] || 0));
        // PR 4d: mark routed units so grantArmyBattleExperience can apply the
        // routed-share multiplier. Cleared after the XP grant runs.
        if (routedSet.has(u.id)) u._wasRouted = true;
      });
      army.units = army.units.filter(u => u && u.figureCount > 0);
      rebuildLegacyShadowsFromUnits(army);
    } else {
      // Region-attack path (no army identity) — legacy bulk trim, high tier first.
      const infToTrim = Math.max(0, (army.troops || 0) - Math.max(0, survivingInf));
      const cavToTrim = Math.max(0, (army.cavalry || 0) - Math.max(0, survivingCav));
      if (infToTrim > 0) removeUnitsByCount(army, 'heavy', infToTrim, { tierPriority: 'high' });
      if (cavToTrim > 0) removeUnitsByCount(army, 'cav',   cavToTrim, { tierPriority: 'high' });
    }
    const _levyAfter = typeof countLevySlots === 'function' ? countLevySlots(army) : 0;
    const _stacksLost = Math.max(0, _levyBefore - _levyAfter);
    const _fid = typeof armyFidForVeterancy === 'function' ? armyFidForVeterancy(army) : playerCampaignFactionId();
    if (typeof grantArmyBattleExperience === 'function' && !_noFight) {
      const _promo = grantArmyBattleExperience(army, _fid, { won: !!won, stacksLost: _stacksLost });
      if (_promo && _promo.length) {
        log('Battle experience: promoted to ' + _promo.filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ') + '.', 'go');
      }
    }

    // Award XP — general stays with the army, no home relocation (awardGeneralXP records battle wins when won)
    if (!_noFight) _led.forEach((gen, i) => {
      const levelled = awardGeneralXP(gen, won, _isSubordinate || i > 0);
      // (no sound of its own: the battle's result card, shown with it, sounds the moment)
      if (levelled && !gen.faction) { log(gen.name + ' reaches level ' + gen.level + '! ('
        + (won ? 'Battle-hardened' : 'Hardened by defeat') + ')', 'ev'); }
    });

    // army.acted stays true — armyAttack() already spent this army's action for the battle.
  }
  // L6 naval invasion win: the battle already captured the coastal city (battle.js)
  // to the player; the surviving embarked troops now land and hold it while the fleet's
  // ships remain on their sea zone — if any troops survived the beach.
  if (_navalWinTarget && G.armies[armyId] && (G.armies[armyId].units || []).length && typeof disembarkFleet === 'function'
      && disembarkFleet(armyId, _navalWinTarget, null, { fought: true })) {
    log('The landing holds — ' + ((R(_navalWinTarget) && R(_navalWinTarget).name) || 'the coast') + ' is taken from the sea!', 'go');
  }
  if (_navalAttacker) II.aboard.back(army);   // those who stayed aboard, in the hold again
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  updateTopbar(); updateSidebar(); drawMap();
};


// What a levy costs an army today: the branch's base, the troop line's price, then the politics
// and mission multipliers — the price the dock's Recruit shelf shows is the price charged.
const ARMY_LEVY_BASE = { heavy: 52, light: 32, cav: 64, arc: 55 };
function armyLevyCost(classId, fid) {
  const node = getTroopTree(fid || playerCampaignFactionId())[classId][0];
  let unitCost = Math.round((ARMY_LEVY_BASE[classId] || 40) * (node.recruitMult || 1));
  if (window.politics && typeof politics.activeModifiers === 'function') {
    const _rm = politics.activeModifiers().recruitGoldMult;
    if (typeof _rm === 'number' && _rm !== 1) unitCost = Math.round(unitCost * _rm);
  }
  if (typeof missionUnlockEcon === 'function') {
    const _urm = missionUnlockEcon().recruitMult;
    if (typeof _urm === 'number' && _urm !== 1) unitCost = Math.round(unitCost * _urm);
  }
  if (typeof getMissionBuffValue === 'function') {
    const _rcb = getMissionBuffValue('recruit_cost_pct') || 0;
    if (_rcb !== 0) unitCost = Math.max(1, Math.round(unitCost * (1 + _rcb)));
  }
  return unitCost;
}
window.armyLevyCost = armyLevyCost;

window.recruitArmyTierUnit = function(armyId, classId, tier, qty) {
  // `tier` is ignored — new levies are always tier I (0 XP); tree unlocks cap veterancy only.
  if (typeof treasuryStrain === 'function' && !treasuryStrain(G.gold).canRecruit) {
    II.topbar.hint('Treasury too strained to recruit.');
    return;
  }
  const classMap = { heavy: { key: 'heavy', label: 'heavy infantry' }, light: { key: 'light', label: 'light infantry' }, cav: { key: 'cav', label: 'cavalry' }, arc: { key: 'arc', label: 'archers' } };
  const cls = classMap[classId];
  if (!cls) return;
  const pf = playerCampaignFactionId();
  const maxSteps = Math.max(1, Math.min(5, Number(qty) || 1));
  let totalDone = 0;
  let totalGold = 0;
  let lastNodeName = '';
  let lastTr = 1;
  for (let step = 0; step < maxSteps; step++) {
    const army = G.armies[armyId] || G.armies[String(armyId)];
    if (!army) return;
    const here = R(army.locationId);
    if (!here || !regionOwnedByPlayer(here)) {
      if (totalDone === 0 && step === 0) II.topbar.hint('Recruit only on your faction\'s territory.');
      break;
    }
    const levyGate = _armyRecruitLevyGate(army, cls.key);
    if (levyGate.blocked) {
      if (totalDone === 0 && step === 0) II.topbar.hint(levyGate.msg || 'Cannot levy this branch.');
      break;
    }
    if (armyUnitStackCapacityRemaining(army) <= 0) {
      if (totalDone === 0 && step === 0) II.topbar.hint('Army roster is full (' + getArmyMaxUnitStacks() + ' stacks).');
      break;
    }
    const unlocked = getFactionUnitStats(pf, cls.key).tier;
    if (unlocked < 1) {
      if (totalDone === 0 && step === 0) II.topbar.hint('That unit line is not available.');
      break;
    }
    // Fresh levies always start at tier I with 0 XP; tree unlocks cap promotion only.
    const recruitTier = 1;
    const node = getTroopTree(pf)[cls.key][recruitTier - 1];
    const unitCost = armyLevyCost(cls.key, pf);
    if (G.gold < unitCost) {
      if (totalDone === 0) II.topbar.hint('Need ' + unitCost + ' Au to recruit.');
      break;
    }
    actions.spendGold(unitCost, 'army_recruit');
    const _addedU = addUnitToArmy(army, cls.key, recruitTier);
    if (!_addedU) {
      actions.gainGold(unitCost, 'army_recruit_refund');
      if (totalDone === 0 && step === 0) II.topbar.hint('Army roster is full (' + getArmyMaxUnitStacks() + ' stacks).');
      break;
    }
    _ensureArmyRecruitLevyClasses(army).push(cls.key);
    if (typeof bumpMissionCounter === 'function') bumpMissionCounter('unitsRecruitedTotal', 1);
    totalDone++;
    totalGold += unitCost;
    lastNodeName = node.name;
    lastTr = recruitTier;
  }
  if (totalDone === 0) return;
  if (window.politics && politics.promise) politics.promise.note('unit', totalDone);   // a promise to raise units
  II.audio.play('coins');
  const army = G.armies[armyId] || G.armies[String(armyId)];
  if (!army) return;
  if (totalDone === 1) {
    log('Recruited ' + lastNodeName + ' (T' + lastTr + ') into the army. (' + totalGold + ' Au)', 'go');
  } else {
    log('Recruited ' + totalDone + ' × ' + lastNodeName + ' (T' + lastTr + '). (' + totalGold + ' Au)', 'go');
  }
  refresh();
};

/** In a client's land the Recruit tab raises its men only (diplomacy-v3.md §10.2): one of its band's line of class
 *  `cls`, at your levy price for that branch, under the same branches a turn, at the client's stage, as its people's
 *  man (a hired unit: no upkeep, no experience). */
function recruitClientUnit(armyId, cls) {
  const army = G.armies[armyId] || G.armies[String(armyId)];
  const sid = army && II.diplomacy.clientLandOf(R(army.locationId));
  const band = sid && II.diplomacy.peopleBand(sid);
  const line = band && band.units.find(l => l.cls === cls);
  if (!line) return;
  if (typeof treasuryStrain === 'function' && !treasuryStrain(G.gold).canRecruit) { II.topbar.hint('Treasury too strained to recruit.'); return; }
  const gate = _armyRecruitLevyGate(army, cls);
  if (gate.blocked) { II.topbar.hint(gate.msg); return; }
  const cost = armyLevyCost(cls, playerCampaignFactionId());
  if (G.gold < cost) { II.topbar.hint('Need ' + cost + ' Au to recruit.'); return; }
  const hired = { isMerc: true, spriteFaction: band.spriteFaction || 'neutral', look: band.look || null, band: band.id };
  if (armyUnitStackCapacityRemaining(army) < 1) { II.topbar.hint('Army roster is full (' + getArmyMaxUnitStacks() + ' stacks).'); return; }
  addUnitsToArmy(army, cls, II.diplomacy.clientTier(sid), 1, hired);   // (addUnitToArmy keeps no band or look)
  actions.spendGold(cost, 'army_recruit');
  _ensureArmyRecruitLevyClasses(army).push(cls);
  if (typeof bumpMissionCounter === 'function') bumpMissionCounter('unitsRecruitedTotal', 1);
  II.audio.play('coins');
  log('Raised ' + line.name + ' among the ' + ((FACTION_DATA[sid] || {}).name || sid) + ' (' + cost + ' Au).', 'go');
  refresh();
}

window.upgradeArmyTierUnit = function(armyId, classId, fromTier, upgradeCount) {
  II.topbar.hint('Units earn higher tiers through battle experience — use the army in combat to promote stacks.');
};

/** Gold per turn for levy/upgraded stacks (hired units exempt — paid upfront). */
function computeArmyUpkeepGold(army) {
  if (!army || typeof getUnitStats !== 'function' || typeof TROOP_TREE_CLASS_ORDER === 'undefined') return 0;
  if (typeof ensureArmyTierComposition === 'function') ensureArmyTierComposition(army);
  const home = R(army.homeRegionId);
  const owner = home && home.owner;
  const fid = owner || 'neutral';
  // the hired units in each class's tier line, which pay nothing more; the specials, which pay their
  // own upkeep (armies-special.js unitStats), not their class's
  const hired = {}, entries = [];
  (Array.isArray(army.units) ? army.units : []).forEach(u => {
    if (u && (u.isMerc || u.special)) { const k = u.cls + (u.tier || 1); hired[k] = (hired[k] || 0) + 1; }
    if (u && u.special && !u.isMerc && II.armies.unitStats) entries.push({ count: 1, perStack: II.armies.unitStats(u, fid).upkeep || 0 });
  });
  // v1.1 balance — free retinue: the cheapest N stacks per army are exempt
  // (default 4 via COMBAT_CONSTANTS.freeStacksPerArmy). A starter army of all
  // tier-1 stacks pays roughly zero; growth costs only marginal stacks beyond.
  TROOP_TREE_CLASS_ORDER.forEach(cls => {
    const line = army.comp && army.comp[cls];
    if (!line) return;
    for (let ti = 1; ti <= 3; ti++) {
      const n = Math.max(0, (Number(line['t' + ti]) || 0) - (hired[cls + ti] || 0));
      if (n <= 0) continue;
      const node = getUnitStats(fid, cls, ti);
      entries.push({ count: n, perStack: node.upkeep || 0 });
    }
  });
  entries.sort((a, b) => a.perStack - b.perStack);
  let freeRemaining = (typeof COMBAT_CONSTANTS !== 'undefined' && COMBAT_CONSTANTS.freeStacksPerArmy != null)
    ? COMBAT_CONSTANTS.freeStacksPerArmy : 4;
  let sum = 0;
  for (const e of entries) {
    const free = Math.min(e.count, freeRemaining);
    const charged = e.count - free;
    freeRemaining -= free;
    sum += charged * e.perStack;
  }
  // naval-combat: warships pay full upkeep (no land free-retinue).
  sum += computeFleetUpkeepGold(army);
  return sum;
}
window.computeArmyUpkeepGold = computeArmyUpkeepGold;

// Merge damaged same-type same-tier unit stacks to free up slots.
// Units of the same cls+tier are sorted largest-first; overflow figures from
// smaller units fill the larger ones up to max figureCount, then the emptied
// units are removed. Hired units are left out: they never refill (mercenaries-v2.md).
window.consolidateArmy = function(armyId) {
  const army = G.armies[armyId];
  if (!army || !Array.isArray(army.units) || army.units.length === 0) return;
  const groups = {};
  army.units.forEach(u => {
    if (!u || u.isMerc) return;
    const key = u.cls + '_' + u.tier + '_' + (u.special || '');   // a special merges only with its own kind
    if (!groups[key]) groups[key] = [];
    groups[key].push(u);
  });
  let changed = false;
  Object.values(groups).forEach(units => {
    if (units.length < 2) return;
    const maxFigs = II.armies.unitFullFigures ? II.armies.unitFullFigures(units[0]) : ((typeof unitFigureScale === 'function') ? unitFigureScale() : 10);
    units.sort((a, b) => (b.figureCount || 0) - (a.figureCount || 0));
    for (let i = 0; i < units.length - 1; i++) {
      const big = units[i];
      if ((big.figureCount || 0) >= maxFigs) continue;
      for (let j = units.length - 1; j > i; j--) {
        const small = units[j];
        if ((small.figureCount || 0) <= 0) continue;
        const space = maxFigs - (big.figureCount || 0);
        const give  = Math.min(space, small.figureCount || 0);
        if (give <= 0) continue;
        big.figureCount   = (big.figureCount   || 0) + give;
        small.figureCount = (small.figureCount || 0) - give;
        changed = true;
        if (big.figureCount >= maxFigs) break;
      }
    }
  });
  if (!changed) { II.topbar.hint('No units to consolidate.'); return; }
  army.units = army.units.filter(u => u && (u.isMerc || (u.figureCount || 0) > 0));
  if (typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(army);
  log('Units consolidated.', 'go');
  if (typeof refresh === 'function') refresh();
};

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.armies = Object.assign(II.armies || {}, {
  // Composition
  armyComp:               window.armyComp,
  ensureTierComposition:  window.ensureArmyTierComposition,
  // Player commands
  move:                   window.moveArmy,
  attack:                 window.armyAttack,
  besiege:                window.armyBesiege,
  pullOutSiege:           window.armyPullOutSiege,
  activeSiegeCityId:      window.armyActiveSiegeCityId,
  likelySieges,
  getSiegeContext:        window.getSiegeContext,
  normalizeSiegeRecord:   window.normalizeSiegeRecord,
  recall:                 window.recallArmy,
  // Recruit / upgrade
  recruitTierUnit:        window.recruitArmyTierUnit,
  recruitClientUnit,
  upgradeTierUnit:        window.upgradeArmyTierUnit,
  hireMercenaries:        window.hireMercenaries,
  mercBand,
  mercLine,
  mercUnitStats,
  mercBandLook,
  mercUnitLooks,
  migrateMercBands,
  // Deploy / transfer
  confirmDeploy:          window.confirmDeployArmy,
  raised:                 armyJustRaised,
  confirmTransfer:        window.confirmTransfer,
  transferUnitById:         window.transferUnitById,
  playerArmiesAtRegion:     window.playerArmiesAtRegion,
  createEmptyArmyForGeneral: window.createEmptyArmyForGeneral,
  // Resolve / upkeep
  resolveBattle:          window.resolveArmyBattle,
  computeUpkeepGold:      window.computeArmyUpkeepGold,
  consolidate:            window.consolidateArmy,
  mercHireCost:           mercHireCost,
  mercHireRule:           mercHireRule,

  // Naval surface (recruitWarship, board, disembark, isNaval, …) is attached
  // by js/armies-naval.js, which loads right after this file.
});

