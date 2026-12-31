// ─────────────────────────────────────────────────────────────────────────────
// map-water-zones.js — the sea zones (WATER_SHAPES) on the campaign map: their names and
// the interior anchors fleets at sea are drawn at.
//
// The zones' dotted boundary lines (and their sea-terrain colours in the Terrain map
// mode) are drawn on the art grid with the territories (map-regions.js, campaign map v2
// Phase 2); this file draws the names over them.
//
// Dependencies (globals from earlier-loaded files):
//   - WATER_SHAPES, WATER_ZONE_NAMES        (assets/water-shapesv3.js, water-names-v2.js)
//   - mapCtx, mapZoom                       (map.js, on window.*)
//   - imgOffsetX/Y, imgDrawW/H              (map.js, on window.*)
//   - _shapeRings, _regionPathGeomKeyNow    (map-territory.js — top-level functions)
//   - II                                    (namespace.js)
//
// Load order: AFTER map.js and water-shapesv3.js. drawWaterZones() is called
// from map.js _drawMapContent() while the zoom/pan transform is active.
// ─────────────────────────────────────────────────────────────────────────────

window._waterZoneAnchorKey = '';
window._waterZoneLabels    = null;   // [ { name, cx, cy } ] normalised centroids

function _waterShapesData() {
  return (typeof window !== 'undefined' && window.WATER_SHAPES)
    ? window.WATER_SHAPES
    : ((typeof WATER_SHAPES !== 'undefined' && WATER_SHAPES) ? WATER_SHAPES : null);
}

// ── Label anchoring ──────────────────────────────────────────────────────────
// A vertex-average centroid lands on LAND for concave / wrapping sea zones (the
// label drifts onto Germania, the Egyptian desert, …). Instead anchor at the
// pole of inaccessibility — the interior point farthest from any edge — which is
// always inside the water and sits in the most open part of the zone. Its
// distance-to-edge (`r`) also tells us how much room there is, so we can size the
// label to fit. Grid search (good enough for ~32 zones, computed once + cached).
function _wzPointInRing(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
// (under: the farthest found so far — once this point is seen to be no farther, the rest of the ring can't matter)
function _wzDistToRing(px, py, ring, under) {
  const stop = under > 0 ? under * under * (1 - 1e-12) : -1;
  let min = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ax = ring[j][0], ay = ring[j][1], bx = ring[i][0], by = ring[i][1];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = 0;
    if (l2 > 0) { t = ((px - ax) * dx + (py - ay) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; }
    const ex = px - (ax + t * dx), ey = py - (ay + t * dy), d = ex * ex + ey * ey;
    if (d < min) { min = d; if (min <= stop) break; }
  }
  return Math.sqrt(min);
}
function _waterLabelAnchor(rings) {
  const outer = rings[0];
  if (!outer || outer.length < 3) return null;
  let minx = 1, miny = 1, maxx = 0, maxy = 0;
  for (const p of outer) {
    if (p[0] < minx) minx = p[0]; if (p[0] > maxx) maxx = p[0];
    if (p[1] < miny) miny = p[1]; if (p[1] > maxy) maxy = p[1];
  }
  const N = 32, sx = (maxx - minx) / N, sy = (maxy - miny) / N;
  let best = null, bestD = -1;
  for (let gx = 0; gx <= N; gx++) for (let gy = 0; gy <= N; gy++) {
    const px = minx + gx * sx, py = miny + gy * sy;
    if (!_wzPointInRing(px, py, outer)) continue;
    let inHole = false;
    for (let h = 1; h < rings.length; h++) { if (_wzPointInRing(px, py, rings[h])) { inHole = true; break; } }
    if (inHole) continue;
    let d = _wzDistToRing(px, py, outer, bestD);
    for (let h = 1; h < rings.length; h++) { const dh = _wzDistToRing(px, py, rings[h], bestD); if (dh < d) d = dh; }
    if (d > bestD) { bestD = d; best = { x: px, y: py, r: d }; }
  }
  return best;
}

// One interior anchor per sea zone (labels for the named ones, fleet markers for all). Normalised, from the zones'
// shapes alone: made once (was again at each change of the map's drawn size, ~0.2 s as a new campaign's dive came
// down, 2026-12-04), and ahead — a zone at a time in the browser's idle time (the warm below).
let _wzJob = null;
function* _waterZoneSteps(WS, NAMES) {
  const labels = [], cents = {};
  for (const id in WS) {
    const rings = _shapeRings(WS[id]).filter(r => r && r.length >= 3);
    const hasRing = rings.length > 0;
    // Pole of inaccessibility — interior anchor, used for both the label (named
    // zones) and the fleet marker (all zones).
    let anchor = hasRing ? _waterLabelAnchor(rings) : null;
    if (hasRing && !anchor) {
      const o = rings[0];
      let cx = 0, cy = 0;
      for (const p of o) { cx += p[0]; cy += p[1]; }
      anchor = { x: cx / o.length, y: cy / o.length, r: 0.02 };
    }
    if (anchor) cents[id] = { cx: anchor.x, cy: anchor.y };
    const name = NAMES && NAMES[id];
    if (hasRing && name && anchor) labels.push({ name, cx: anchor.x, cy: anchor.y, r: anchor.r });
    yield;
  }
  return { labels, cents };
}
function _waterZoneNames() {
  return (typeof window !== 'undefined' && window.WATER_ZONE_NAMES) ? window.WATER_ZONE_NAMES
    : ((typeof WATER_ZONE_NAMES !== 'undefined' && WATER_ZONE_NAMES) ? WATER_ZONE_NAMES : null);
}
function _waterZoneDone(WS, out) {
  _waterZoneLabels = out.labels;
  window._waterZoneCentroids = out.cents;   // naval-combat: marker anchors for fleets at sea
  _waterZoneAnchorKey = WS;
}
function buildWaterZoneAnchors() {
  const WS = _waterShapesData();
  if (!WS) { _waterZoneLabels = []; window._waterZoneCentroids = {}; _waterZoneAnchorKey = null; return; }
  const it = _wzJob && _wzJob.ws === WS ? _wzJob.it : _waterZoneSteps(WS, _waterZoneNames());
  _wzJob = null;
  let r; do r = it.next(); while (!r.done);
  _waterZoneDone(WS, r.value);
}

function ensureWaterZoneAnchors() {
  if (!_waterZoneLabels || _waterZoneAnchorKey !== _waterShapesData()) buildWaterZoneAnchors();
}
(function warmWaterZoneAnchors() {
  const later = () => (typeof requestIdleCallback === 'function' ? requestIdleCallback(warmWaterZoneAnchors, { timeout: 3000 }) : setTimeout(warmWaterZoneAnchors, 500));
  const WS = _waterShapesData();
  if (_waterZoneLabels && _waterZoneAnchorKey === WS) return;
  if (!WS || typeof _shapeRings !== 'function') { later(); return; }
  const job = _wzJob = { ws: WS, it: _waterZoneSteps(WS, _waterZoneNames()) };
  const idle = fn => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(() => fn(null), 50));
  const step = deadline => {
    if (_wzJob !== job) return;                                       // taken over (ensureWaterZoneAnchors)
    const end = performance.now() + (deadline && !deadline.didTimeout ? Math.max(2, Math.min(8, deadline.timeRemaining() - 1)) : 4);
    let r;
    do r = job.it.next(); while (!r.done && performance.now() < end);
    if (r.done) { _wzJob = null; _waterZoneDone(WS, r.value); } else idle(step);
  };
  idle(step);
})();

// The sea names (the zone lines themselves are on the art grid — map-regions.js).
function drawWaterZones() {
  if (!_waterShapesData() || (typeof MAP_DETAIL_ZOOM === 'number' && mapZoom < MAP_DETAIL_ZOOM)) return;   // (no name shows: their places are left to the warm above)
  ensureWaterZoneAnchors();
  drawWaterZoneLabels();
}

// Sea names — deliberately distinct from the gold land labels: italic serif,
// pale blue-white with a soft dark outline, semi-transparent so they read as
// "water" and sit quietly under the map detail. Constant on-screen size.
function drawWaterZoneLabels() {
  if (!_waterZoneLabels || !_waterZoneLabels.length) return;
  // Only in the detailed (zoomed-in) view — the country/zoomed-out view stays
  // clean, matching where town/land labels appear (MAP_DETAIL_ZOOM).
  if (typeof MAP_DETAIL_ZOOM === 'number' && mapZoom < MAP_DETAIL_ZOOM) return;
  const z = mapZoom || 1;
  const strip = II.mapNear ? II.mapNear.box(mapCtx) : null, at = strip && mapCtx.getTransform();   // (a strip of the map: the names that reach into it)
  let first = true;
  mapCtx.save();
  mapCtx.textAlign = 'center';
  mapCtx.textBaseline = 'middle';
  mapCtx.lineJoin = 'round';
  for (let i = 0; i < _waterZoneLabels.length; i++) {
    const L = _waterZoneLabels[i];
    const x = imgOffsetX + L.cx * imgDrawW;
    const y = imgOffsetY + L.cy * imgDrawH;
    // Size to the open water available (pole radius), constant on-screen per zone:
    // big basins read large, narrow straits stay small. /z keeps it screen-stable.
    const fontPx = Math.max(7, Math.min(16, L.r * imgDrawW * 0.55));
    if (strip) {
      const sx = x * at.a + at.e, sy = y * at.d + at.f, w = L.name.length * fontPx * mapDPR, h = fontPx * 2 * mapDPR;   // (a wide guess: no letter is as wide as it is high)
      if (sx + w < strip.x0 || sx - w > strip.x1 || sy + h < strip.y0 || sy - h > strip.y1) continue;
    }
    if (first) { first = false; II.mapTiles.flush(mapCtx); }
    mapCtx.font = 'italic ' + (fontPx / z) + 'px ' + mapFontSerif();
    mapCtx.lineWidth = Math.max(2, fontPx * 0.22) / z;
    mapCtx.strokeStyle = 'rgba(8,18,30,0.55)';
    mapCtx.strokeText(L.name, x, y);
    mapCtx.fillStyle = 'rgba(208,234,255,0.85)';
    mapCtx.fillText(L.name, x, y);
  }
  mapCtx.restore();
}

// naval-combat: pixel position of a sea zone's interior anchor, for fleet markers.
function zoneCentroidPx(id) {
  ensureWaterZoneAnchors();
  const c = window._waterZoneCentroids && window._waterZoneCentroids[id];
  if (!c) return null;
  return { x: imgOffsetX + c.cx * imgDrawW, y: imgOffsetY + c.cy * imgDrawH };
}

// The sea names on the art grid, each [x0, y0, x1, y1] as big as it is drawn at the zoom it first shows at
// (MAP_DETAIL_ZOOM; nearer in, a name covers less): what fleets and wrecks keep off (map-placement.md, rule 6).
let _wzNameBoxes = null, _wzNameKey = '';
function waterZoneNameBoxes() {
  ensureWaterZoneAnchors();
  if (!_waterZoneLabels || !imgDrawW || typeof MAP_ART_W !== 'number') return [];
  const key = imgDrawW + 'x' + imgDrawH + '|' + _waterZoneLabels.length;
  if (_wzNameBoxes && key === _wzNameKey) return _wzNameBoxes;
  const z = typeof MAP_DETAIL_ZOOM === 'number' ? MAP_DETAIL_ZOOM : 1, perArt = z * imgDrawW / MAP_ART_W;   // screen px per art px
  mapCtx.save();
  _wzNameBoxes = _waterZoneLabels.map(L => {
    const fontPx = Math.max(7, Math.min(16, L.r * imgDrawW * 0.55));
    mapCtx.font = 'italic ' + fontPx + 'px ' + mapFontSerif();
    const hw = (mapCtx.measureText(L.name).width / 2 + fontPx * 0.2) / perArt, hh = fontPx * 0.7 / perArt;
    const x = L.cx * MAP_ART_W, y = L.cy * MAP_ART_H;
    return [Math.floor(x - hw), Math.floor(y - hh), Math.ceil(x + hw), Math.ceil(y + hh)];
  });
  mapCtx.restore();
  _wzNameKey = key;
  return _wzNameBoxes;
}

II.mapWaterZones = Object.assign(II.mapWaterZones || {}, {
  draw: drawWaterZones,
  drawLabels: drawWaterZoneLabels,
  rebuild: buildWaterZoneAnchors,
  zoneCentroidPx: zoneCentroidPx,
  nameBoxes: waterZoneNameBoxes,
});
window.zoneCentroidPx = zoneCentroidPx;
