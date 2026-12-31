// ── 6. SIDEBAR / PANEL ────────────────────────────────────────────────────────

// Faction of an army — armies don't carry an owner field, the home region's
// owner is the source of truth (matches the rest of the codebase).
function _armyFaction(army) {
  if (!army) return 'neutral';
  if (army.faction) return army.faction;            // improved-ai: AI field hosts
  const home = R(army.homeRegionId);
  return (home && home.owner) || 'neutral';
}

// All armies currently stationed (locationId === regionId) at this region
// whose faction matches the supplied owner. Used to add reinforcements to
// the offensive / defensive power totals.
function _armiesAtRegionForOwner(regionId, ownerFid) {
  if (!G || !G.armies || regionId == null) return [];
  return Object.values(G.armies).filter(a =>
    a && a.locationId === regionId && _armyFaction(a) === ownerFid);
}

// Heuristic raw power of a unit-bearing source (region OR army): weights
// light infantry, cavalry and archers (legacy scalar — see unit-depth / quickBattle for stat sums).
function _rawForcePower(src) {
  if (!src) return 0;
  const heavy = Number(src.troops   || 0);
  const light = Number(src.lightInf || 0) * 0.6;
  const cav   = Number(src.cavalry  || 0) * 1.5;
  const arc   = Number(src.archers  || 0) * 0.8;
  return heavy + light + cav + arc;
}

// Offensive value of a region INCLUDING any friendly armies currently
// stationed there (so an army parked in Neapolis counts toward both
// Neapolis' threat projection and its defence).
function _regionAttackPower(r) {
  if (!r) return 0;
  const fid = r.owner || 'neutral';
  let raw = _rawForcePower(r);
  _armiesAtRegionForOwner(r.id, fid).forEach(a => { raw += _rawForcePower(a); });
  return raw;
}

// Defensive value adds the fort damage-reduction multiplier from battle.js
// (1 + fort * 0.18). Friendly armies stationed at the region get the same
// fort bonus because they fight from inside the walls.
function _regionDefensePower(r) {
  if (!r) return 0;
  const fortMult = 1 + Number(r.fort || 0) * 0.18;
  // a subject's army in its liege's city, a liege's in its subject's
  const guests = II.support ? Object.values(G.armies || {}).filter(a => II.support.sideOf(a) !== r.owner && II.support.defends(a, r)).reduce((n, a) => n + _rawForcePower(a), 0) : 0;
  return (_regionAttackPower(r) + guests) * fortMult;
}

// Strongest adjacent enemy region for the given owner. Returns null if there
// is no hostile neighbour (e.g. interior provinces). Its owner's subjects, its liege, and a power bound to you by a pact
// are none.
function _noThreat(myFid, owner) {
  const S = (G.diplomacy && G.diplomacy.subjects) || {};
  if ((S[owner] && S[owner].liege === myFid) || (S[myFid] && S[myFid].liege === owner)) return true;
  const f = II.utils.isPlayerKey(myFid) && G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[owner];
  return !!f && ['nap', 'trade', 'alliance', 'vassal'].indexOf(f.state) >= 0;
}
function _topThreatForRegion(region) {
  if (!region) return null;
  const myFid = region.owner;
  const ids = adj(region.id);
  let best = null;
  let bestPow = 0;
  ids.forEach(id => {
    const r = R(id);
    if (!r || r.owner === myFid || _noThreat(myFid, r.owner)) return;
    const pow = _regionAttackPower(r);
    if (pow > bestPow) { bestPow = pow; best = r; }
  });
  return best ? { region: best, power: bestPow } : null;
}

// The selection's body classes: a region selected, and the city list beside the dock while a city is open in it (an
// army's place is selected too: the list came back with the army's dock closed, as it was turns before). What a
// region is and what you do there is the dock's (city-dock.js, city-dock-card.js).
function updateSidebar() {
  const region = G.selected ? R(G.selected) : null;
  document.body.classList.toggle('map-selected', !!region);
  document.body.classList.toggle('show-popup-overview', !!region && !!II.cityDock && II.cityDock.isOpen());
}

window.setCommandGeneralSort = function(mode) {
  if (mode !== 'level' && mode !== 'location') return;
  window._commandGeneralSort = mode;
  updateSidebar();
};

// ── refresh() — full UI redraw entry point ─────────────────────────────────
//
// `refresh()` is the public-API redraw, called after any state change. It is
// the historical "god function" that re-renders every panel. The 2026-05
// cleanup extracted its body into per-panel routes (`_refreshArmyConsistency`,
// `_refreshTopbarPanels`, `_refreshMap`, `_refreshProvinceView`,
// `_refreshArmyBar`, `_refreshPoliticsPopup`) so a future dirty-flag rework
// can route to a subset of them.
//
// **Current behavior is unchanged from before the extraction** — refresh()
// still calls every route in the same order. That's the "default to
// everything dirty" baseline. Migration plan when ready:
//   1. Add per-route dirty flags here (default true).
//   2. Have actions.* funnels (in economy.js / actions.js / romanization.js /
//      politics.js) flip the specific flag(s) they invalidate.
//   3. refresh() runs only flagged routes, clears them at the end.
//   4. New unmigrated mutation paths keep working because flags default true.
// ──────────────────────────────────────────────────────────────────────────

function _refreshArmyConsistency() {
  if (typeof markMarkersDirty === 'function') markMarkersDirty();
  if (typeof ensureAllArmiesTierComposition === 'function') ensureAllArmiesTierComposition();
  if (typeof ensureArmyStackXp !== 'function') return;
  Object.values(G.armies || {}).forEach(function (a) {
    if (!a) return;
    ensureArmyStackXp(a);
    // veterancy-tier-fusion: reconcile every refresh so slot tier never lags XP.
    if (typeof applyStackPromotionsForArmy === 'function' && typeof armyFidForVeterancy === 'function') {
      applyStackPromotionsForArmy(a, armyFidForVeterancy(a));
    }
  });
}

function _refreshTopbarPanels() {
  updateTopbar();
  updateSidebar();
  updateFactionList();
  try {
    if (typeof updateMissionPanel === 'function') updateMissionPanel();
  } catch (err) {
    console.error('updateMissionPanel:', err);
  }
}

function _refreshMap() { drawMap(); }

function _refreshProvinceView() { refreshProvinceViewIfOpen(); }

function _refreshArmyBar() {
  if (!document.body.classList.contains('show-army-bar') || typeof showArmyBar !== 'function' || !G || !G.selectedArmy) return;
  if (G.armies && G.armies[G.selectedArmy]) showArmyBar(G.selectedArmy);
  // its army is gone (its general dismissed, the army recalled): the dock and the army list close
  else if (typeof hideArmyBar === 'function') hideArmyBar();
}

function _refreshPoliticsPopup() {
  if (window.politicsUi && typeof politicsUi.maybeReopenSenatePopup === 'function') {
    politicsUi.maybeReopenSenatePopup();
  }
}

function refresh() {
  if (II.diplomacy && II.diplomacy.sweepContact) II.diplomacy.sweepContact();   // whatever now touches a power has met it, before the map draws
  _refreshArmyConsistency();
  _refreshTopbarPanels();
  _refreshMap();
  _refreshProvinceView();
  _refreshArmyBar();
  _refreshPoliticsPopup();
  if (II.alerts) II.alerts.refresh();   // the alert rail (alert-rail.js)
}

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.sidebar = Object.assign(II.sidebar || {}, {
  refresh:               refresh,
  updateSidebar:         updateSidebar,
});

