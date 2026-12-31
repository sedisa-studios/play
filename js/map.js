// ── 5. MAP RENDERING ──────────────────────────────────────────────────────────
//
// The orchestrator: canvas globals, LOD, nodeXY, _drawMapContent, input, the
// utility rail, init and II.map. Campaign map v2 Phase 0 split the rest into
// map-view.js, map-territory.js, map-city-labels.js and map-markers.js,
// which load BEFORE this file (declarations only at top level), so
// everything this file runs at parse time already exists.
//
// Top-level mutable state in this file is attached to `window.*` (instead of
// `let`) so sibling files (`map-picking.js`, `map-territory.js`, …)
// can read and write the same state. This was a 2026-05 cleanup pass —
// previously the `let` declarations were script-scoped and prevented any
// split. Constants (CITY_*, MAP_*, COUNTRY_*, MAP_ARMY_HELMET_*) stay `const`
// because they are read-only and don't need cross-file sharing.

window.mapCanvas = document.getElementById('mapcanvas');
window.mapCtx    = mapCanvas.getContext('2d');
window.mapW = 0; window.mapH = 0;
window.mapDPR = 1;

// ── Zoom & Pan state ──────────────────────────────────────────────────────────
window.mapZoom  = 1;          // current zoom level (1 = fit, 4 = max)

// One unified LOD breakpoint (201% zoom): below it the map is the EU4-style
// "country view" (owner-merged territories, only exterior owner borders, big
// faction names, no node/army detail); at/above it, the detailed town view
// (per-territory borders, fort badge on name chips, town labels, armies).
const MAP_DETAIL_ZOOM     = 2.01 * MAP_ART_SCALE;

// Country ↔ detail crossfade. Instead of a hard switch at MAP_DETAIL_ZOOM,
// blend over a band of zoom below it: detail (towns, armies, internal borders)
// fades IN as 0→1 while faction names fade OUT as 1→0, so the two views
// dissolve into each other instead of popping.
const MAP_DETAIL_FADE = 0.6 * MAP_ART_SCALE;          // zoom-units of crossfade below the LOD
// Canvas text in the UI's serif (tokens.css --font-serif), read once — as
// battle-render.js does. Country names keep Cinzel (map-labels.js).
let _mapSerif = null;
function mapFontSerif() {
  if (!_mapSerif) _mapSerif = getComputedStyle(document.documentElement).getPropertyValue('--font-serif').trim() || 'Georgia, serif';
  return _mapSerif;
}

// The front door holds the map in the names-only view (II.map.setNamesOnly; title-faction-v2.md §16):
// the realms and their names alone at any zoom, never the crossfade between them and the towns.
let _mapNamesOnly = false;
function mapDetailBlend() {
  if (_mapNamesOnly) return 0;
  const lo = MAP_DETAIL_ZOOM - MAP_DETAIL_FADE;
  let t = (mapZoom - lo) / (MAP_DETAIL_ZOOM - lo);
  t = t <= 0 ? 0 : (t >= 1 ? 1 : t);
  return t * t * (3 - 2 * t);         // smoothstep ease (no abrupt edges)
}

// Zoomed out, the map is the realms and their names alone (map-labels.js): the towns, the war's
// marks, the hosts and their living parts fade in as the names fade out, in every map mode. Not
// while the AI's turn replays its moves; the selected host stays in view at every zoom (map-markers.js).
function mapObjectsAlpha() {
  if (II.aiReplay && II.aiReplay.active && II.aiReplay.active()) return 1;
  return mapDetailBlend();
}

// Single-view model (docs/features/Implemented/3d-campaign-map-eu4-provinces.md): the
// old province ⇄ town zoom views are one always-town view. `showCitiesAtCurrentZoom()`
// is always true; campaign map v2 Phases 3–4 rewrite its call sites and remove it.
function showCitiesAtCurrentZoom() { return true; }

// ── Fog of war (docs/features/fogofwar.md) ──────────────────────────────────
// _fogEnabled/_fogVisCache are owned by map-fog.js (loaded later; both stay
// falsy until a campaign activates fog). Explored test for draw gates:
function _fogExplored(id) {
  return !window._fogEnabled || (window._fogVisCache && window._fogVisCache.has(id));
}

// Converts a region's fractional position (fx, fy) into canvas pixel coordinates.
// fx/fy are 0–1 fractions of the source image size, not the canvas size.
function nodeXY(region) {
  const sx = typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0;
  const sy = typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0;
  return {
    x: imgOffsetX + (region.fx + sx) * imgDrawW,
    y: imgOffsetY + (region.fy + sy) * imgDrawH
  };
}

// One paint of the map is one round of the layers' change checks (map-towns.js, map-land.js sync):
// each runs once in it, not at every layer that asks. A rebuild of the hosts' markers in it (which
// refreshes the fog's visible set) starts a new round. Outside a paint there is no round.
let _mapPaintRound = 0, _mapRounds = 0, _mapPaintDepth = 0;
// A strip of the map (same: map-near.js) goes on in the round of the map's own last paint (_mapContentRound), though the
// hover's canvas had one of its own between.
function _inMapPaint(fn, same) {
  if (!_mapPaintDepth) _mapPaintRound = same && _mapContentRound ? _mapContentRound : ++_mapRounds;
  _mapPaintDepth++;
  try { return fn(); } finally { _mapPaintDepth--; }
}
function mapPaintRound() { return _mapPaintDepth ? _mapPaintRound : -1; }
function newMapPaintRound() { if (_mapPaintDepth) _mapPaintRound = ++_mapRounds; }

// Map-space content (base image → city/army markers). Uses the global mapCtx so it
// can be redirected to an offscreen picture (map-near.js, map-view.js) via a window.mapCtx swap without
// touching any of the draw helpers it calls.
function _drawMapContent(same) {
  const rev = _mapContentRev;
  _inMapPaint(_drawMapContentNow, same);
  if (!_mapPaintDepth) _mapContentRound = rev === _mapContentRev ? _mapPaintRound : 0;
}
// The layers on the art grid laid together (II.mapTiles.group); the zoom's small picture of the whole map too, filtered.
function _drawMapContentNow() { II.mapTiles.group(mapCtx, _drawMapLayers, _mapOffView); }
// The opening world on the title and the peoples' screen, all of it charted: the towns, the hosts and the war's marks don't show
// there, nor the fields at that height; laying them out was a third of the launch and more (2026-12-25). A save's world on the title
// the same: its land is laid out a little a frame while the title stands (front-door.js layAhead). From Begin or Continue on (the
// dive) the world is laid out as it is painted, so the fall into the map has them ready.
const _DOOR_STILL = ['loading', 'title', 'select', 'leaving'];
const _realmsAlone = () => _mapNamesOnly && (!(II.fog && II.fog.active()) || !!(II.frontDoor && II.frontDoor.stage && _DOOR_STILL.includes(II.frontDoor.stage())));
// All a painted map lays out — the towns, the land, the hosts' places — with nothing painted: behind a cover, before a dive.
function _layOutMap() { _inMapPaint(() => { if (II.mapTowns) II.mapTowns.sync(); if (II.mapLand) II.mapLand.sync(); _ensureMarkersCache(); }); }
// The same in steps, one a frame, in the order a paint asks for them: after a turn the AI's captures, a new season and the wars
// had all of it laid out in the frame the turn ended in (map-view.js _mapInSteps).
// First the season's ground (the land is laid out by the season shown); last what the living map shows of it all, the old
// season's colours a slice a frame (true: once more): they were the hitch the season's fade began with.
const _LAY_STEPS = [
  () => (II.mapTerrain ? II.mapTerrain.followSome(8) : false),     // (true: once more)
  () => { if (II.mapTowns) II.mapTowns.sync(); },
  () => { if (II.mapLand) II.mapLand.sync(); },
  () => { if (typeof mapModePrepare === 'function') mapModePrepare(); if (II.mapRegions) II.mapRegions.layers(); },
  () => { if (typeof fogActive === 'function' && fogActive()) _fogShroudCanvas(); },
  () => { _ensureMarkersCache(); if (II.mapWar) II.mapWar.sync(); },
  () => II.mapNear.ahead(),                                        // the squares in view painted out of sight, a few rows a frame
  () => (II.mapFx && II.mapFx.ahead ? II.mapFx.ahead() : false),
];
// The same for a world just put on the board and not shown yet (Begin): laid out a step a frame, then done(). The picture stands
// as it was meanwhile, what moves on it going on; at once where no frames come.
function _layOutSoon(done) {
  const steps = _LAY_STEPS.slice(0, 6), fx = II.mapFx && II.mapFx.still;   // (not the view's squares, nor what a turn changed: there is neither)
  let i = 0, over = false;
  const end = () => { if (over) return; over = true; clearTimeout(late); if (fx) II.mapFx.still(false); done(); };
  const late = setTimeout(end, 4000);
  if (fx) II.mapFx.still(true);
  requestAnimationFrame(function step() {
    if (over) return;
    let more = false;
    try { more = _inMapPaint(steps[i]) === true; } catch (e) { console.error('the map laid out', e); }
    if (more || ++i < steps.length) requestAnimationFrame(step); else end();
  });
}
function _drawMapLayers() {
  const bare = _realmsAlone();
  // The general's table the map lies on (map-table.js), seen past the map's edge.
  if (II.map.table) II.map.table.draw(mapCtx);

  // The ground: pixel terrain baked from data (map-terrain.js). The old painting
  // fallback retired with mapImage (Phase 7) — if the bake can't run, the dark
  // fill below is what shows.
  mapCtx.fillStyle = '#0a0600';
  mapCtx.fillRect(0, 0, mapW, mapH);
  if (II.mapTerrain) II.mapTerrain.draw(mapCtx);
  // The land round the towns worked — fields, hedges, canals, tracks (map-land.js): in the ground, under the fills.
  if (II.mapLand && !bare) II.mapLand.draw(mapCtx);

  // Territories, country borders and sea-zone lines on the art grid (map-regions.js).
  drawTerritoryLayer();

  // Sea names, over the sea-zone lines.
  if (typeof drawWaterZones === 'function') drawWaterZones();

  // Fog of war: dark shroud over unexplored provinces, painted after the
  // territory layer (covers any faction name straddling the lit/dark seam)
  // and before city/army overlays. No-op until a campaign activates fog.
  if (typeof drawFogShroud === 'function') drawFogShroud();

  // The towns' roads are drawn with the territory layer (map-territory.js → map-roads.js), along
  // routes baked over the land (scripts/road-routes.js).

  // Sea crossings are no longer drawn as dashed SEA_ROUTES lines — they're
  // retired from the movement graph (sea-territories Phase 3). The baked water
  // zones (drawWaterZones) now carry sea connectivity, and armies sail through
  // them after buying boats.

  // The marker cache first: it refreshes the fog visible set the siege marks read.
  if (bare) { _drawMapTop(null); return; }
  _ensureMarkersCache();

  // The towns, the war's marks and the hosts fade in as the realms' names fade out (mapObjectsAlpha);
  // drawn even when nil, so their bakes and the hosts' places stay current.
  mapCtx.save();
  mapCtx.globalAlpha = mapObjectsAlpha();

  // The towns on the art grid — size by tier, builders by owner, walls by fort level —
  // with their sieges, blockades and envoys drawn on them (map-towns.js).
  // The land's buildings and beasts (map-land.js), just under the towns.
  if (II.mapLand) II.mapLand.drawUp(mapCtx);
  if (II.mapTowns) II.mapTowns.draw(mapCtx);

  // War on the map (map-war.js): this round's battles, the scars of the last three turns, a
  // besieging host's line to the city — laid round the placed hosts, drawn under them.
  if (II.mapWar) II.mapWar.draw(mapCtx);
  mapCtx.restore();

  // Orders on the map (army-orders.js): a dashed route from the selected army to each lit city — under the
  // hosts, so it passes behind a standard as a road does (the user, 2026-12-14: banners crossed by lines).
  if (II.armyOrders) II.armyOrders.drawRoutes(mapCtx);

  // Armies, fleets and generals beside their towns (map-hosts.js) — the selected one at every zoom —
  // before the names, so a town's name stays readable over a host's feet.
  drawMapMarkers();
  _drawMapTop(null);
}

// What lies over the hosts: the realms' names, the name chips, the table's
// edge. Also drawn by map-hover.js over the hover (near: a map-space box [x0, y0, x1, y1] — only
// the chips round it).
function _drawMapTop(near) {
  II.mapTiles.flush(mapCtx);                         // (the names are drawn over what is laid so far)
  const _showCities = showCitiesAtCurrentZoom();

  // The realms' names (map-labels.js), fading out toward the detail view where the towns and their
  // own chips take over.
  if (II.map.drawCountryNames) II.map.drawCountryNames();


  // Name chips under the towns, in the detail view only (the country view stays clean):
  // they crossfade in with the country ↔ detail blend; the selected or hovered town's
  // chip always shows, so it stays inspectable at any zoom. A lit city's chip (the orders
  // on the map) shows too, in the order's colour, with the odds under a city to attack.
  // On the screen's own canvas only those in view, a chip's breadth round it, and in a strip of the kept squares those
  // that reach into it (map-near.js; the other pictures and the title's camera paint the whole map): off
  // screen, each still cost its plaque and three texts.
  const strip = !near && II.mapNear ? II.mapNear.box(mapCtx) : null, at = strip && mapCtx.getTransform();
  const box = near || (mapCtx.canvas === mapCanvas ? [-mapPanX / mapZoom, -mapPanY / mapZoom, (mapW - mapPanX) / mapZoom, (mapH - mapPanY) / mapZoom]
    : strip ? [(strip.x0 - at.e) / at.a, (strip.y0 - at.f) / at.d, (strip.x1 - at.e) / at.a, (strip.y1 - at.f) / at.d] : null);
  const onScreen = !!box, CHIP_REACH = strip ? 50 : 150;
  const vx0 = onScreen ? box[0] - CHIP_REACH : 0, vx1 = onScreen ? box[2] + CHIP_REACH : 0;
  const vy0 = onScreen ? box[1] - CHIP_REACH : 0, vy1 = onScreen ? box[3] + CHIP_REACH : 0;
  G.regions.forEach(region => {
    if (!_fogExplored(region.id)) return;            // fog: nothing in the shroud
    if (II.armyOrders && II.armyOrders.openId() === region.id) return;   // its chip is open as an order
    const isSelected = G.selected === region.id;
    const lit = II.armyOrders ? II.armyOrders.kindOf(region.id) : null;
    const alpha = (isSelected || lit || _hoverRegionId === region.id) ? 1 : mapDetailBlend();
    if (alpha <= 0.02) return;
    const labelAnchor = _stableCityLabelAnchor(region.id);
    if (!labelAnchor) return;
    if (onScreen && (labelAnchor.x < vx0 || labelAnchor.x > vx1 || labelAnchor.y < vy0 || labelAnchor.y > vy1)) return;
    drawCompactCityLabel(mapCtx, region, labelAnchor.x, labelAnchor.y, {
      displayFac: fac(region.owner),
      regionName: _mapLabelRegionName(region, _showCities),
      alpha,
      isSelected,
      lit,
      odds: lit === 'attack' ? II.armyOrders.chipOdds(region.id) : null,
    });
  });

  // The things lying across the sheet's edge, over all of it (map-table.js).
  if (II.map.table) II.map.table.over(mapCtx);
}

// Map click — what is under the point (II.map.pick: a host's marker, a general's, the region, the sea) chosen
mapCanvas.addEventListener('click', function (e) {
  if (_didPan) { _didPan = false; return; } // ignore click at end of a pan drag
  const bounds = mapCanvas.getBoundingClientRect();
  const rawX = (e.clientX - bounds.left) * (mapW / bounds.width);
  const rawY = (e.clientY - bounds.top)  * (mapH / bounds.height);
  _mapClickAt(_mapPick(rawX, rawY), e);
});
// A click on the map, by what is under it (a pick: the 2D view's _mapPick, or the 3D view's, map3d-view.js).
function _mapClickAt(p, e) {
  // Zoomed-out country view is purely for admiring the map / faction sizes —
  // clicking a territory there does NOT select it or open the province view.
  // (Same threshold as hover; pan & double-click-reset are separate handlers.)
  if (!II.map.detail()) {
    const zoomWord = document.body.classList.contains('is-touch-build') ? 'Pinch' : 'Scroll';
    if (II.topbar && II.topbar.hint) II.topbar.hint(II.map3d && II.map3d.active() ? 'Scroll in to select cities.' : zoomWord + ' to zoom in past ' + Math.round(MAP_DETAIL_ZOOM) * 100 + '% to select cities.');
    return;
  }
  _lastClickedRegionId = null;
  const clickX = p.x, clickY = p.y;
  // Marker priority: army > undeployed general > region
  // Orders on the map (army-orders.js): with your army selected, a lit place takes the click
  // (another of your armies still selects that army, unless it's a fleet alongside to board; a waiting general, him).
  if (II.armyOrders && clickX != null) {
    const _ordHit = p.army;
    const _ordGen = !_ordHit && p.general;
    if (II.armyOrders.click(clickX, clickY, _ordHit && _ordHit.army, !!_ordGen)) { drawMap(); return; }
  }
  let _armyHit = null;
  let _enemyHostHit = null;
  const _armyMarkerHit = p.army;
  if (_armyMarkerHit) {
    const army = _armyMarkerHit.army;
    // improved-ai: enemy AI hosts aren't commandable — clicking scouts them.
    if (army && army.faction && army.faction !== II.utils.playerKey()) {
      _enemyHostHit = army;
    } else {
      _armyHit = army;
    }
  }
  if (_enemyHostHit) {
    const scoutTarget = _enemyHostHit;   // each army its own host (map-markers.js): no stack to cycle through
    window._scoutedEnemyArmyId = scoutTarget.id;
    G.selectedArmy = null;
    G.selected = scoutTarget.locationId;
    SFX.mapSelect();
    updateSidebar();
    _clearUtilityPopupClasses();
    if (typeof showScoutBar === 'function') showScoutBar(scoutTarget.id);
    requestAnimationFrame(updateCampaignPanelLayout);
    drawMap();
    return;
  }
  if (_armyHit) {
    window._scoutedEnemyArmyId = null;
    G.selectedArmy = (G.selectedArmy === _armyHit.id) ? null : _armyHit.id;
    // a second click on the selected host clears the map
    G.selected     = G.selectedArmy ? _armyHit.locationId : null;
    SFX.mapSelect();
    if (II.map.drawAfter) II.map.drawAfter(2);
    if (II.mapFx && II.mapFx.rest) II.mapFx.rest(120);
    updateSidebar();
    _clearUtilityPopupClasses();
    if (G.selectedArmy) {
      if (typeof showArmyBar === 'function') showArmyBar(G.selectedArmy);
    }
    else {
      if (typeof hideArmyBar === 'function') hideArmyBar();
    }
    requestAnimationFrame(updateCampaignPanelLayout);
    drawMap();
    return;
  }

  const _generalMarkerHit = p.general;
  const _generalHit = _generalMarkerHit && _generalMarkerHit.gen;
  if (_generalHit) {
    window.jumpToGeneral(_generalHit.id);
    SFX.mapSelect();
    return;
  }
  const _hostShown = !!(G.selectedArmy || window._scoutedEnemyArmyId);
  window._scoutedEnemyArmyId = null;
  G.selectedArmy = null;
  if (typeof hideArmyBar === 'function') hideArmyBar();
  // PR3: pick the territory polygon under the cursor (nearest-node fallback).
  // On open water, its sea zone (the dock shows its card: its name and coasts).
  let clickedRegionId = p.region || p.sea || null;
  // A second click on the selected city or sea clears the map, as a click on the empty map does,
  // however quick (not while a host's dock shows there: then the click opens the city).
  if (clickedRegionId && String(clickedRegionId) === String(G.selected) && !_hostShown) clickedRegionId = null;
  // Fog: an uncharted region is selectable; the dock shows its card alone — there is nothing more
  // to inspect in the dark (city-dock.js).
  if (clickedRegionId && !_fogExplored(clickedRegionId)) {
    SFX.mapSelect();
    G.selected = clickedRegionId;
    _lastClickedRegionId = clickedRegionId;
    _clearUtilityPopupClasses();
    openProvinceViewForRegion(clickedRegionId);
    requestAnimationFrame(updateCampaignPanelLayout);
    drawMap();
    return;
  }
  if (clickedRegionId) SFX.mapSelect();
  G.selected = clickedRegionId;
  _lastClickedRegionId = clickedRegionId;
  _clearUtilityPopupClasses();
  if (!clickedRegionId && typeof closeProvinceView === 'function') {
    closeProvinceView();
  }
  if (!e.shiftKey) {
    if (clickedRegionId && typeof openProvinceViewForRegion === 'function') {
      openProvinceViewForRegion(clickedRegionId);
    }
    updateSidebar();
    requestAnimationFrame(updateCampaignPanelLayout);
  }
  drawMap();
}
// The pointer over the map — a drag pans it; else the place under it is lit (map-hover.js)
mapCanvas.addEventListener('mousemove', function (e) {
  // ── Pan dragging ──────────────────────────────────────────────────────────
  if (_isPanning) {
    cancelMapZoomAnimation();
    const dx = e.clientX - _panLastX;
    const dy = e.clientY - _panLastY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) _didPan = true;
    mapPanX += dx; mapPanY += dy;
    clampPan();
    syncMapViewTargets();
    _panLastX = e.clientX; _panLastY = e.clientY;
    drawMapPan(); return;   // view-only: a copy of the kept squares (map-near.js)
  }
  const bounds = mapCanvas.getBoundingClientRect();
  const rawX = (e.clientX - bounds.left) * (mapW / bounds.width);
  const rawY = (e.clientY - bounds.top)  * (mapH / bounds.height);
  const { x: mouseX, y: mouseY } = screenToMap(rawX, rawY);
  // Per-province hover glow only in the detailed zoom-in view — the same
  // threshold at which towns/labels/tiers are shown. Nothing on the map has a
  // hover tooltip.
  if (mapZoom < MAP_DETAIL_ZOOM) {
    let _needsRedraw = false;
    if (_hoverRegionId !== null) { _hoverRegionId = null; _needsRedraw = true; }
    const _fleet = _hoverOnOverlay();
    if (_hoverArmyMarkerKey !== null) { _hoverArmyMarkerKey = null; _needsRedraw = true; }
    if (_needsRedraw) { if (_fleet) drawMap(); else II.mapHover.paint(); }
    return;
  }
  _ensureMarkersCache();
  const hoveredGeneralMarker = _markerAt(_cachedGeneralMarkers, mouseX, mouseY);
  const hoveredArmyMarker = hoveredGeneralMarker ? null : _markerAt(_cachedArmyMarkers, mouseX, mouseY);
  const _hoveredMarker = hoveredGeneralMarker || hoveredArmyMarker;
  const _nextArmyHoverKey = _hoveredMarker ? _markerHoverKey(_hoveredMarker) : null;
  // PR3: hovered region = territory polygon under the cursor (matches click).
  const _hovId = regionAtPoint(mouseX, mouseY);
  // PR4: the hover's canvas repainted when what's under the cursor changes (the region's outline,
  // the marker's ring; map-hover.js) — the map itself is not.
  if (_hoverRegionId !== _hovId || _hoverArmyMarkerKey !== _nextArmyHoverKey) {
    const _wasOnOverlay = _hoverArmyMarkerKey !== _nextArmyHoverKey && _hoverOnOverlay();
    _hoverRegionId = _hovId;
    _hoverArmyMarkerKey = _nextArmyHoverKey;
    if (_wasOnOverlay || (_hoveredMarker !== null && _markerOnOverlay(_hoveredMarker) && _hoverArmyMarkerKey !== null)) drawMap();
    else II.mapHover.paint();
  }
});
// Is the hovered marker a fleet the living map draws (its ring needs the map repainted)?
function _hoverOnOverlay() {
  return _hoverArmyMarkerKey !== null && (_cachedArmyMarkers || []).some(m => _markerOnOverlay(m) && _markerHoverKey(m) === _hoverArmyMarkerKey);
}
mapCanvas.addEventListener('mouseleave', () => {
  _isPanning = false;
  if (_hoverRegionId !== null || _hoverArmyMarkerKey !== null) {
    const _fleet = _hoverOnOverlay();
    _hoverRegionId = null;
    _hoverArmyMarkerKey = null;
    if (_fleet) drawMap(); else II.mapHover.paint();
  }
});

// Scroll wheel → smooth zoom centred on cursor
mapCanvas.addEventListener('wheel', function (e) {
  e.preventDefault();
  const bounds = mapCanvas.getBoundingClientRect();
  const rawX = (e.clientX - bounds.left) * (mapW / bounds.width);
  const rawY = (e.clientY - bounds.top)  * (mapH / bounds.height);
  bumpZoomAtScreen(rawX, rawY, e.deltaY, e.deltaMode);
}, { passive: false });

// A touchpad's pinch zooms the map, never the page: over a card, a panel or the bars the browser took it for itself and the
// whole game stood enlarged, its edges off the screen (the user, 2026-12-25, a town just taken). It comes as a wheel with
// Ctrl told as held; Ctrl really held (the browser's own zoom) is left alone, and so is a pinch back out of an enlarged page.
(function () {
  let ctrl = false;
  const key = e => { if (e.key === 'Control') ctrl = e.type === 'keydown'; };
  window.addEventListener('keydown', key, true);
  window.addEventListener('keyup', key, true);
  window.addEventListener('blur', () => { ctrl = false; });
  window.addEventListener('wheel', e => {
    const big = window.visualViewport && window.visualViewport.scale > 1.01;
    if (e.ctrlKey && !ctrl && !(big && e.deltaY > 0)) e.preventDefault();
  }, { capture: true, passive: false });
})();

// Middle mouse or right-click drag → pan
mapCanvas.addEventListener('mousedown', function (e) {
  if (e.button === 0) _didPan = false;           // (a right-button drag before it had this click ignored)
  if (e.button === 1 || e.button === 2) {
    e.preventDefault();
    cancelMapZoomAnimation();
    _isPanning = true; _didPan = false;
    _panLastX = e.clientX; _panLastY = e.clientY;
    mapCanvas.style.cursor = 'grabbing';
  }
});
window.addEventListener('mouseup', function (e) {
  if (e.button === 1 || e.button === 2) {
    _isPanning = false;
    mapCanvas.style.cursor = 'crosshair';
  }
});
mapCanvas.addEventListener('contextmenu', e => e.preventDefault());

// Double-click: zoom in to clicked point when in country view; reset when already in detail view,
// on empty ground only — on a city, the sea or a host its two clicks select and clear it.
mapCanvas.addEventListener('dblclick', function (e) {
  if (mapZoomTarget >= MAP_DETAIL_ZOOM) {
    const b = mapCanvas.getBoundingClientRect();
    const { x, y } = screenToMap((e.clientX - b.left) * (mapW / b.width), (e.clientY - b.top) * (mapH / b.height));
    _ensureMarkersCache();
    if (_markerAt(_cachedArmyMarkers, x, y) || _markerAt(_cachedGeneralMarkers, x, y) || regionAtPoint(x, y)
        || (II.mapRegions && II.mapRegions.seaAt(x, y))) return;
  }
  if (mapZoomTarget < MAP_DETAIL_ZOOM) {
    const bounds = mapCanvas.getBoundingClientRect();
    const sx = (e.clientX - bounds.left) * (mapW / bounds.width);
    const sy = (e.clientY - bounds.top)  * (mapH / bounds.height);
    const mapX = (sx - mapPanX) / mapZoom;
    const mapY = (sy - mapPanY) / mapZoom;
    const newZoom = snapZoomToLevel(Math.max(MAP_DETAIL_ZOOM + 0.5 * MAP_ART_SCALE, mapZoomTarget));
    _mapZoomFocalX = sx;
    _mapZoomFocalY = sy;
    mapZoomTarget = newZoom;
    mapPanXTarget = sx - mapX * newZoom;
    mapPanYTarget = sy - mapY * newZoom;
    clampPanTargets();
    ensureMapZoomAnimation();
  } else {
    resetMapViewAnimated();
  }
});

// Bake the pixel ground and the region id-maps while the browser is idle, so the first campaign
// frame doesn't wait on them. Not where the page opens on the front door: there the studio card
// has the idle time, and the front door's first picture bakes them after it (front-door.js
// paintWorld).
if (!document.body.classList.contains('at-title-screen')) {
  if (II.mapTerrain) II.mapTerrain.prebake();
  if (II.mapRegions) II.mapRegions.prebake();
}

const _btnChronicle = document.getElementById('btn-ui-chronicle');

function _clearUtilityPopupClasses() {
  [
    'show-popup-overview',
    'show-popup-chronicle',
  ].forEach(c => document.body.classList.remove(c));
}

// The chronicle's Esc layer, one of the topbar's panels (another opening closes it). Closing it
// closes the chronicle and nothing else: an army selected under it stays selected, its navigator
// comes back (style.css, the right-nav lane), and a selected city keeps its dock.
function _registerChronicleLayer() {
  if (II.nav) II.nav.registerLayer('map:log-drawer', {
    priority: II.nav.NAV_PRI.UTILITY_RAIL,
    group: 'panel',
    isOpen: () => document.body.classList.contains('show-popup-chronicle'),
    close: _closeChronicle,
    label: 'Log drawer',
  });
}
function _closeChronicle() {
  document.body.classList.remove('show-popup-chronicle');
  if (II.nav) II.nav.unregisterLayer('map:log-drawer');
  requestAnimationFrame(updateCampaignPanelLayout);
}

function _toggleUtilityPopupClass(cls) {
  const on = document.body.classList.contains(cls);
  _clearUtilityPopupClasses();
  if (!on) {
    II.chronicle.show();
    document.body.classList.add(cls);
    _registerChronicleLayer();
  } else {
    if (II.nav) II.nav.unregisterLayer('map:log-drawer');
  }
  requestAnimationFrame(updateCampaignPanelLayout);
}

window.dismissCampaignUtilityRail = function () {
  _clearUtilityPopupClasses();
  if (typeof hideArmyBar === 'function') hideArmyBar();
  if (II.nav) II.nav.unregisterLayer('map:log-drawer');
  requestAnimationFrame(updateCampaignPanelLayout);
};

/** Open the chronicle log rail (newest turn entries are at the top). */
window.openChroniclePopup = function () {
  if (typeof G !== 'undefined' && G.phase !== 'campaign') return;
  const endscreen = document.getElementById('endscreen');
  if (endscreen && getComputedStyle(endscreen).display === 'flex') return;
  _clearUtilityPopupClasses();
  II.chronicle.show();
  document.body.classList.add('show-popup-chronicle');
  _registerChronicleLayer();   // so Esc closes the auto-opened chronicle too
  requestAnimationFrame(function () {
    updateCampaignPanelLayout();
    const logEl = document.getElementById('log');
    const loglines = document.getElementById('loglines');
    if (logEl) logEl.scrollTop = 0;
    if (loglines) loglines.scrollTop = 0;
  });
};


function updateCampaignPanelLayout() {
  const gameEl = document.getElementById('game');
  const logEl = document.getElementById('log');
  if (!gameEl) return;

  if (logEl) {
    logEl.style.maxHeight = '';
  }
}

window.updateCampaignPanelLayout = updateCampaignPanelLayout;

if (_btnChronicle) _btnChronicle.addEventListener('click', () => _toggleUtilityPopupClass('show-popup-chronicle'));

updateCampaignPanelLayout();
window.addEventListener('resize', updateCampaignPanelLayout);

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.map = Object.assign(II.map || {}, {
  draw:               drawMap,
  objectsAlpha:       mapObjectsAlpha,
  inPaint:            _inMapPaint,
  layOut:             _layOutMap,
  layOutSoon:         _layOutSoon,
  paintRound:         mapPaintRound,
  newPaintRound:      newMapPaintRound,
  setNamesOnly:       on => { if (_mapNamesOnly === !!on) return; _mapNamesOnly = !!on; drawMap(); },
  markMarkersDirty:   markMarkersDirty,
  jumpToGeneral:      window.jumpToGeneral,
  openChroniclePopup: window.openChroniclePopup,
  closeChronicle:     _closeChronicle,
  dismissCampaignUtilityRail: window.dismissCampaignUtilityRail,
  updateCampaignPanelLayout: updateCampaignPanelLayout,
  // a click on the map by what is under it (an II.map.pick answer; the 3D view's clicks, map3d-view.js)
  clickAt:            _mapClickAt,
});
