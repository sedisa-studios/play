// ─────────────────────────────────────────────────────────────────────────────
// map-markers.js — army, fleet and general markers: grouping into markers, the
// cache, the draw pass (drawMapMarkers), picking (_markerAt), jumpToGeneral.
// The markers' look and placement live in map-hosts.js (II.mapHosts, campaign
// map v2 Phase 4): pixel hosts beside their towns, fleets at sea, at every zoom.
//
// Split out of map.js (campaign map v2 Phase 0, docs/features/Implemented/campaign-map-v2.md).
// Loads BEFORE map.js, so everything map.js runs at parse time already exists;
// top level here is declarations only. Globals from map.js (mapCanvas, mapCtx, …) are read at call time.
// ─────────────────────────────────────────────────────────────────────────────
// ── Marker cache ─────────────────────────────────────────────────────────────
// _collectArmyMarkers / _collectGeneralMarkers iterate G.armies / G.generals; the
// markers are dressed and placed once per rebuild. Rebuilt only when army/general
// state changes, the selection changes, or the image geometry changes (resize).
window._cachedArmyMarkers    = null;
window._cachedGeneralMarkers = null;
window._markersDirty         = true;
window._markersLastGeomKey   = '';
window._markersLastSelectedArmy = null;
function markMarkersDirty() { _markersDirty = true; }
window.markMarkersDirty = markMarkersDirty;

// Under the 3D map the markers are only read (map3d-view.js hostsNow: who, where, how many); it places its own hosts, so
// the 2D placement — the towns', the land's, the harbours' checks, ~0.5 s as a new campaign's dive came down — waits
// for the 2D map (a rebuild the first time after).
let _markersPlaced = false;
function _ensureMarkersCache() {
  const geomKey  = _regionPathGeomKeyNow(), under3d = !!(II.map3d && II.map3d.inUse && II.map3d.inUse());
  if (_markersDirty || _markersLastGeomKey !== geomKey || _markersLastSelectedArmy !== G.selectedArmy || (!under3d && !_markersPlaced)) {
    // Fog: recompute marker visibility together with the cache — armies moving
    // (even into already-charted land) shift the visibility rings.
    window._fogVisibleSet = null;
    if (II.map.newPaintRound) II.map.newPaintRound();   // the towns' and the land's checks see the new set (map.js)
    _cachedArmyMarkers    = _collectArmyMarkers();
    _cachedGeneralMarkers = _collectGeneralMarkers();
    if (window.II && II.mapHosts) {
      _cachedArmyMarkers.forEach(II.mapHosts.dressMarker);
      _cachedGeneralMarkers.forEach(II.mapHosts.dressMarker);
      if (!under3d) {
        II.mapHosts.place(_cachedArmyMarkers.concat(_cachedGeneralMarkers));
        if (II.mapWar) II.mapWar.hostsPlaced(_cachedArmyMarkers.concat(_cachedGeneralMarkers));
      }
      // the living map: a host, fleet or waiting general that moved since the last rebuild marches (map-fx-moves.js)
      if (II.mapFx && II.mapFx.notifyMarkers) II.mapFx.notifyMarkers(_cachedArmyMarkers.concat(_cachedGeneralMarkers));
    }
    _markersPlaced        = !under3d;
    _markersDirty         = false;
    _markersLastGeomKey   = geomKey;
    _markersLastSelectedArmy = G.selectedArmy;
  }
}

// improved-ai Phase 1 — coarse strength band for an enemy AI host (exact
// composition stays hidden until espionage reveals it; decision Q-c).
function _aiArmySizeBand(army) {
  if ((typeof isNavalArmy === 'function') && isNavalArmy(army)) {
    const s = (army.ships || []).length;
    if (s <= 2) return 'Small flotilla';
    if (s <= 4) return 'War fleet';
    return 'Grand fleet';
  }
  const t = (army.troops || 0) + (army.lightInf || 0) + (army.cavalry || 0) + (army.archers || 0);
  if (t <= 6)  return 'Small force';
  if (t <= 14) return 'War host';
  if (t <= 24) return 'Large host';
  return 'Great army';
}

function _armyMarkerFactionKey(army) {
  if (!army) return 'unknown';
  if (army.faction && army.faction !== II.utils.playerKey()) return army.faction;
  return 'player';
}

function _armyMarkerPower(army) {
  return (army.troops || 0) + (army.lightInf || 0) + (army.cavalry || 0) + (army.archers || 0);
}

function _armyMarkerLabelKey(marker) {
  return marker.locationId + '|' + marker.factionKey + '|' + marker.army.id;
}

// The hover key of any marker (_hoverArmyMarkerKey): a host's place, side and army, a
// waiting general's id.
function _markerHoverKey(marker) {
  return marker.gens ? 'gen|' + marker.gen.id : _armyMarkerLabelKey(marker);
}

function _aiArmyGroupSizeBand(armies) {
  const total = (armies || []).reduce((s, a) => s + _armyMarkerPower(a), 0);
  return _aiArmySizeBand({ troops: total, lightInf: 0, cavalry: 0, archers: 0 });
}

// One marker per army, each its own host (as the 3D map stands them, map3d-view.js): a place's armies of one side
// strongest first, so the first stands where a lone host would and the rest beside it (map-hosts.js place). The
// player's own first, so they take the first place.
function _collectArmyMarkers() {
  const byLoc = {};
  Object.values(G.armies || {}).forEach(army => {
    if (!army || !army.locationId) return;
    const fk = _armyMarkerFactionKey(army);
    if (!byLoc[army.locationId]) byLoc[army.locationId] = {};
    if (!byLoc[army.locationId][fk]) byLoc[army.locationId][fk] = [];
    byLoc[army.locationId][fk].push(army);
  });

  const markers = [];
  // Fog: unexplored regions show no markers at all; AI hosts additionally need
  // live visibility (territory/army ring or fresh intel) even in explored land.
  const _fogVis = (window.II && II.fog && II.fog.active && II.fog.active()) ? II.fog.isVisible : null;
  Object.entries(byLoc).forEach(([locId, facGroups]) => {
    if (!_fogExplored(locId)) return;
    if (!R(locId)) return;
    Object.keys(facGroups).forEach(fk => {
      if (fk !== 'player' && _fogVis && !_fogVis(locId)) return;
      facGroups[fk].slice().sort((p, q) => _armyMarkerPower(q) - _armyMarkerPower(p) || String(p.id).localeCompare(String(q.id)))
        .forEach(army => markers.push({ army, armies: [army], grouped: false, count: 1, locationId: locId, factionKey: fk }));
    });
  });
  return markers.sort((a, b) => (a.factionKey === 'player' ? 0 : 1) - (b.factionKey === 'player' ? 0 : 1));
}

// The player's generals without a host: one mounted officer each, at their home town.
function _collectGeneralMarkers() {
  const markers = [];
  Object.values(G.generals || {}).forEach(gen => {
    if (!gen || gen.armyId) return; // only undeployed generals get their own map marker
    // …and only the PLAYER's. G.generals is the global roster: an AI commander
    // whose host died is unassigned too, and used to litter the map with enemy
    // markers (playtest BUG5) — an intel leak as well as visual noise.
    if (gen.faction) return;
    const homeId = gen.homeRegionId || gen.regionId;
    if (!homeId || !R(homeId)) return;
    if (!_fogExplored(homeId)) return;   // fog: no marker in the shroud
    markers.push({ gen, gens: [gen], regionId: homeId, locationId: homeId, grouped: false });
  });
  return markers;
}

// The marker under a map-space point (its sprite's box, grown to a 44-px touch
// target on the touch build; the nearest of overlapping ones), or null. Zoomed out, only the
// selected host is on the map (drawMapMarkers).
function _markerAt(markers, x, y) {
  if (!(window.II && II.mapHosts)) return null;
  return II.mapHosts.markerAt(mapObjectsAlpha() > 0.02 ? markers : markers.filter(_markerSelected), x, y);
}

// The selected army's marker.
function _markerSelected(m) {
  return !m.gens && G.selectedArmy === m.army.id;
}

window.jumpToGeneral = function (generalId) {
  const gen = G.generals ? G.generals[generalId] : null;
  if (!gen) return;
  const army = gen.armyId ? G.armies[gen.armyId] : null;
  const targetRegionId = (army && army.locationId) || gen.homeRegionId || gen.regionId;
  const targetRegion = targetRegionId ? R(targetRegionId) : null;
  if (!targetRegion) return;

  II.map.centreOn(targetRegion);   // the 2D map's view or the 3D map's (map-view.js)
  if (army) {
    G.selectedArmy = army.id;
    G.selected = army.locationId;
  } else {
    G.selectedArmy = null;
    if (typeof hideArmyBar === 'function') hideArmyBar();
    G.selected = gen.homeRegionId || gen.regionId;
  }
  updateSidebar();
  _clearUtilityPopupClasses();
  if (army) {
    if (typeof showArmyBar === 'function') showArmyBar(army.id);
  } else {
    if (typeof showGeneralDeployBar === 'function') {
      showGeneralDeployBar(gen.id);
    } else {
      if (typeof openProvinceViewForRegion === 'function') openProvinceViewForRegion(G.selected);
    }
  }
  requestAnimationFrame(updateCampaignPanelLayout);
  drawMap();
};

// The general and army markers: pixel sprites on the art grid (map-hosts.js), the selected host
// outlined in yellow (the hovered host or general's pale ring is map-hover.js's; a fleet the living
// map rides on the swell keeps its ring in its sprite, so the overlay draws it). They fade out with the towns as the
// map zooms out to the realms' names (mapObjectsAlpha) — all but the selected host, kept in view
// with its orders.
// A fleet the living map draws (it rides the swell): its hover ring can't go on map-hover.js's
// still canvas, so hovering it repaints the map as before.
function _markerOnOverlay(m) {
  return !!(m && m.kind === 'fleet' && II.mapFx && II.mapFx.live && II.mapFx.live('idle'));
}

function drawMapMarkers() {
  _ensureMarkersCache();
  if (!(window.II && II.mapHosts)) return;
  const fade = mapObjectsAlpha();
  // In the battle the map is narrowed to (army-orders.js): those in ringed as the selected host, those that
  // could come as the hovered.
  const ring = m => (!m.gens && II.armyOrders && II.armyOrders.ringOf ? II.armyOrders.ringOf(m.armies) : null);
  II.mapHosts.draw(mapCtx, _cachedArmyMarkers.concat(_cachedGeneralMarkers), m => {
    const r = ring(m);
    return { selected: _markerSelected(m) || r === 'in', hovered: r === 'could' || (_markerOnOverlay(m) && _hoverArmyMarkerKey === _markerHoverKey(m)) };
  }, m => (_markerSelected(m) || ring(m) ? 1 : fade));
}
