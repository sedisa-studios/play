// ─────────────────────────────────────────────────────────────────────────────
// map-picking.js — hit-testing helpers (region picking from screen coords).
//
// Extracted from map.js in the 2026-05 follow-up so future map-* siblings have
// a clear home for hit-testing. State accessed here (`imgDrawW`, `imgDrawH`,
// `imgOffsetX`, `imgOffsetY`, region paths cache) was hoisted onto `window.*`
// in the same pass so this file can read it without `let`-shadowing.
//
// Dependencies (all globals from earlier-loaded files):
//   - II.mapRegions                       (map-regions.js — the region id-map)
//   - REGION_SHAPES                       (assets/region-shapesv9.js)
//   - G, R                                (state.js, utils.js)
//   - imgDrawW, imgDrawH, imgOffsetX/Y   (map.js, on window.*)
//   - _shapeRings, _pointInShape         (map-territory.js — top-level functions)
//   - nodeXY, showCitiesAtCurrentZoom    (map.js — top-level functions)
//
// Load order: AFTER map.js. The bare globals listed above resolve at runtime,
// so parse-time order doesn't matter.
// ─────────────────────────────────────────────────────────────────────────────

// clickX/clickY are in map-pixel space (screenToMap output — the same space
// nodeXY returns). Returns a region id or null. Reads the region drawn under the
// point from the id-map on the art grid (campaign map v2 Phase 2), so a click
// lands on exactly the territory the player sees; until that grid is built, tests
// the territory polygons. Falls back to the nearest node within a radius so a
// click can never dead-zone (the sea beside a city, a mountain range).
function regionAtPoint(clickX, clickY) {
  // a town's harbour picks its town, over land or sea (map-harbours.js)
  const harbour = II.mapHarbours && II.mapHarbours.at(clickX, clickY);
  if (harbour && R(harbour)) return harbour;
  const art = II.mapRegions ? II.mapRegions.regionAt(clickX, clickY) : undefined;
  if (art && R(art)) return art;
  const SH = (typeof REGION_SHAPES !== 'undefined' && REGION_SHAPES) ? REGION_SHAPES : null;
  if (art === undefined && SH && imgDrawW > 0 && imgDrawH > 0) {
    const nx = (clickX - imgOffsetX) / imgDrawW;
    const ny = (clickY - imgOffsetY) / imgDrawH;
    let hit = null, hitDist = Infinity;
    for (let i = 0; i < G.regions.length; i++) {
      const region = G.regions[i];
      const rings = _shapeRings(SH[region.id]).filter(r => r && r.length >= 3);
      if (!rings.length) continue;
      if (_pointInShape(nx, ny, rings)) {
        // RDP can let a polygon nick a neighbour — tie-break by node proximity.
        const p = nodeXY(region);
        const d = (clickX - p.x) ** 2 + (clickY - p.y) ** 2;
        if (d < hitDist) { hitDist = d; hit = region.id; }
      }
    }
    if (hit) return hit;
  }
  // Fallback: nearest node within radius (pre-PR2 behaviour, no dead clicks).
  let best = null, bestDist = 36;
  G.regions.forEach(region => {
    if (!showCitiesAtCurrentZoom() && !region.capital) return;
    const { x, y } = nodeXY(region);
    const d = Math.hypot(clickX - x, clickY - y);
    if (d < bestDist) { bestDist = d; best = region.id; }
  });
  return best;
}

// ── Public II.* surface (additive) ─────────────────────────────────────────
II.map = Object.assign(II.map || {}, {
  regionAtPoint: regionAtPoint,
});
