// ─────────────────────────────────────────────────────────────────────────────
// map-territory.js — territory geometry for picking, city labels and markers (REGION_SHAPES
// rings, centroids) and drawTerritoryLayer.
//
// Split out of map.js (campaign map v2 Phase 0, docs/features/Implemented/campaign-map-v2.md). Since
// Phase 2 the fills, borders and outlines are drawn on the art grid by map-regions.js
// (II.mapRegions), and the country names are laid out there too (map-labels.js); the
// polygons here only serve picking, the city labels and markers.
// Loads BEFORE map.js, so everything map.js runs at parse time already exists;
// top level here is declarations only. Globals from map.js (mapCanvas, mapCtx, …) are read at call time.
// ─────────────────────────────────────────────────────────────────────────────
// REGION_SHAPES (assets/region-shapesv9.js) is static, offline-baked: one or more
// rings per region id, traced from the art grid by scripts/map-bake/bake-2x.js,
// in source-image fraction space — the SAME space nodeXY maps from.


// ── Province-capital lookup Map ───────────────────────────────────────────────
// Replaces G.regions.find(r => r.capital && r.province === x) in _collectGeneralMarkers.
window._provinceCapitalMap = null;
window._provinceCapitalSrc = null;
function _getProvinceCapital(province) {
  if (!_provinceCapitalMap || _provinceCapitalSrc !== G.regions) {
    _provinceCapitalMap = new Map();
    G.regions.forEach(r => { if (r && r.capital) _provinceCapitalMap.set(r.province, r); });
    _provinceCapitalSrc = G.regions;
  }
  return _provinceCapitalMap.get(province) || null;
}

function _shapeRings(shape) {
  if (!shape || !shape.length) return [];
  return (Array.isArray(shape[0]) && Array.isArray(shape[0][0])) ? shape : [shape];
}

function _regionPathGeomKeyNow() {
  return imgOffsetX + ':' + imgOffsetY + ':' + imgDrawW + ':' + imgDrawH;
}

function _pointInShape(px, py, rings) {
  for (let i = 0; i < rings.length; i++) {
    if (_pointInRing(px, py, rings[i])) return true;
  }
  return false;
}

// Shoelace area + centroid of a normalised-space ring (the city labels' anchors).
function _polyAreaCentroid(ring) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    const cross = xj * yi - xi * yj;
    a += cross; cx += (xi + xj) * cross; cy += (yi + yj) * cross;
  }
  a *= 0.5;
  if (Math.abs(a) < 1e-9) {                       // degenerate → vertex mean
    let mx = 0, my = 0;
    for (let k = 0; k < ring.length; k++) { mx += ring[k][0]; my += ring[k][1]; }
    return { area: 0, cx: mx / ring.length, cy: my / ring.length };
  }
  return { area: Math.abs(a), cx: cx / (6 * a), cy: cy / (6 * a) };
}

function _shapeAreaCentroid(rings) {
  let area = 0, cxSum = 0, cySum = 0;
  rings.forEach(ring => {
    const ac = _polyAreaCentroid(ring);
    area += ac.area;
    cxSum += ac.cx * ac.area;
    cySum += ac.cy * ac.area;
  });
  if (area <= 1e-9 && rings.length) return _polyAreaCentroid(rings[0]);
  return { area, cx: cxSum / Math.max(area, 1e-9), cy: cySum / Math.max(area, 1e-9) };
}


// The territory layer on the art grid (map-regions.js): owner fills, 2-px country borders
// and the sea-zone lines in one blit; the roads (map-roads.js); dotted province
// lines fading in over the second half of the country ↔ detail crossfade; then the
// orders' lit places and the selection's outline. The country names are drawn later, over the
// hosts (map.js → map-labels.js).
// Heatmap and category modes recolour the same layer (map-modes.js).
let _litNow = null, _litRound = -1;
function drawTerritoryLayer() {
  // Load-order guard: a draw can be scheduled in the gap between map.js and
  // map-modes.js parsing. Skip the frame — a real draw always follows once
  // every script is in.
  if (typeof mapModeMerges !== 'function') return;
  // Let the active map mode precompute per-frame state (e.g. value modes scan
  // regions once to set their normalization max) before the fills are read.
  if (typeof mapModePrepare === 'function') mapModePrepare();
  const MR = II.mapRegions;
  if (!MR || !MR.drawTerritory(mapCtx)) return;
  // The roads the towns have built (map-roads.js), over the land's colours.
  if (II.mapRoads) II.mapRoads.draw(mapCtx);

  const _intA = Math.max(0, Math.min(1, (mapDetailBlend() - 0.5) * 2));
  if (_intA > 0.02) MR.drawProvinceLines(mapCtx, _intA);

  // Orders on the map (army-orders.js): with your army or fleet selected and free to act, the
  // places it can go are lit.
  // Once a paint's round: a strip of the map (map-near.js) has the places as they were found for its last paint.
  const _round = II.map.offView() ? -1 : II.map.paintRound();
  if (_round < 0 || _round !== _litRound) { _litNow = II.armyOrders ? II.armyOrders.prepare() : null; _litRound = _round; }
  const _lit = _litNow;
  if (_lit) for (const id in _lit) {
    if (!(typeof isSeaZone === 'function' && isSeaZone(id)) && !_fogExplored(id)) continue;
    MR.drawMark(mapCtx, id, _lit[id]);
  }

  // The selection's outline — a city's, or a sea zone's — none inside the shroud. The hover
  // outline is map-hover.js's, on its own canvas; it skips a region marked here.
  const _marked = new Set(_lit ? Object.keys(_lit) : []);
  const _sel = G.selected;
  if (_sel != null) {
    // a sea zone's while it is the sea that is selected (a fleet of yours there has its orders instead)
    if (typeof isSeaZone === 'function' && isSeaZone(_sel)) { if (!G.selectedArmy) MR.drawMark(mapCtx, _sel, 'sel'); }
    else if (_fogExplored(_sel) && G.regions.some(r => r.id === _sel)) { MR.drawMark(mapCtx, _sel, 'sel'); _marked.add(_sel); }
  }
  if (II.mapHover && !(II.map.offView && II.map.offView())) II.mapHover.setMarked(_marked);
}

// ── PR3 — point-in-polygon picking ───────────────────────────────────────────
// Standard even-odd ray cast. `ring` is the normalised-source-space polygon
// straight from REGION_SHAPES; px/py are in that same space.
function _pointInRing(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if (((yi > py) !== (yj > py)) &&
        (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

// `regionAtPoint` moved to map-picking.js in the 2026-05 cleanup.
// All call sites still reach it as a bare global, since map-picking.js
// declares it as a top-level function.
