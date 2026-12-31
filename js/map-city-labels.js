// ─────────────────────────────────────────────────────────────────────────────
// map-city-labels.js — city name chips and their stable anchors: each chip sits
// under its town (II.mapTowns.labelArt), pushed apart where they would overlap. The
// town's walls, sieges, blockades and envoys are drawn on the town itself (map-towns.js).
//
// Split out of map.js (campaign map v2 Phase 0, docs/features/Implemented/campaign-map-v2.md).
// Loads BEFORE map.js, so everything map.js runs at parse time already exists;
// top level here is declarations only. Globals from map.js (mapCanvas, mapCtx, …) are read at call time.
// ─────────────────────────────────────────────────────────────────────────────
// ── Compact city labels (dark pill chips under the towns) ──

window._regionPolygonLabelMetaCache = null;
window._regionPolygonLabelMetaKey = '';

function _regionPolygonLabelMeta(regionId) {
  const key = _regionPathGeomKeyNow();
  if (!_regionPolygonLabelMetaCache || _regionPolygonLabelMetaKey !== key) {
    _regionPolygonLabelMetaCache = {};
    _regionPolygonLabelMetaKey = key;
    const SH = (typeof REGION_SHAPES !== 'undefined' && REGION_SHAPES) ? REGION_SHAPES : null;
    if (SH) {
      for (const id in SH) {
        const rings = _shapeRings(SH[id]).filter(r => r && r.length >= 3);
        if (!rings.length) continue;
        const ac = _shapeAreaCentroid(rings);
        let minx = 1, maxx = 0, miny = 1, maxy = 0;
        const pts = [];
        rings.forEach(ring => {
          for (let k = 0; k < ring.length; k++) {
            const vx = ring[k][0], vy = ring[k][1];
            pts.push(ring[k]);
            if (vx < minx) minx = vx;
            if (vx > maxx) maxx = vx;
            if (vy < miny) miny = vy;
            if (vy > maxy) maxy = vy;
          }
        });
        const box = _clusterLabelBox(pts, {
          cx: ac.cx, cy: ac.cy, minx, maxx, miny, maxy,
        });
        _regionPolygonLabelMetaCache[id] = {
          rings,
          cxPx: imgOffsetX + box.cx * imgDrawW,
          cyPx: imgOffsetY + box.cy * imgDrawH,
          area: ac.area,
        };
      }
    }
  }
  return _regionPolygonLabelMetaCache[regionId] || null;
}

function _mapLabelRegionName(region, showCities) {
  if (!showCities && region.capital) {
    const provGroup = PROVINCE_GROUPS[region.province];
    return (provGroup && provGroup.name) || region.name;
  }
  return region.name;
}

// City-label metrics. One uniform size for every town; a long name is never
// truncated \u2014 the font shrinks a little (readable floor) so the full name
// always shows. Zoom-independent: labels live in map space, so the anchor/repulsion
// cache stays stable across zoom levels.
const CITY_LABEL_MAX_W = 92;     // map-px cap before a long name shrinks
// Chips are drawn at cityLabelScale() about their anchor: 0.64 on the first art grid (0.85 until the bronze plaque,
// picked at three quarters of that, docs/features/Implemented/map-labels.md), the same size on screen at any art grid.
// On a window narrower than a 1920-px one (the map drawn under CITY_LABEL_REF_W wide) they shrink by the square root of
// how much narrower — about two thirds on a phone, so a chip there covers less of the map, and the layout changes less
// from screen to screen (map-placement.md, rule 3; the user picked it, 2026-11-18). Wider windows keep the full size.
const CITY_LABEL_BASE = 0.64 / MAP_ART_SCALE, CITY_LABEL_REF_W = 1904;
function cityLabelScale() {
  return typeof imgDrawW === 'number' && imgDrawW > 0 && imgDrawW < CITY_LABEL_REF_W ? CITY_LABEL_BASE * Math.sqrt(imgDrawW / CITY_LABEL_REF_W) : CITY_LABEL_BASE;
}
// The chips' face is the realms' names' (Cinzel, bundled; map-labels.js asks for it): until it has
// loaded, Georgia's widths are measured — forget them once it is in.
const CITY_LABEL_FONT = "'Cinzel', Georgia, serif";
if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
  document.fonts.load("700 8px 'Cinzel'").then(() => {
    window._cityLabelMetricsCache = null;
    window._cityLabelAnchorCacheKey = '';
    if (typeof drawMap === 'function') drawMap();
  }).catch(() => {});
}
// measureText is not free and this runs for every visible town every frame
// (twice: marker dodging + the draw) \u2014 at detail zoom that cost made native
// pan repaints stutter. Names are static, so cache by name.
window._cityLabelMetricsCache = null;
function _cityLabelMetrics(ctx, regionName) {
  const text = regionName || '';
  const cache = window._cityLabelMetricsCache || (window._cityLabelMetricsCache = new Map());
  const hit = cache.get(text);
  if (hit) return hit;
  let px = 8;
  ctx.font = '700 ' + px + 'px ' + CITY_LABEL_FONT;
  let w = ctx.measureText(text).width;
  if (w > CITY_LABEL_MAX_W) {
    px = Math.max(6.6, px * CITY_LABEL_MAX_W / w);
    ctx.font = '700 ' + px + 'px ' + CITY_LABEL_FONT;
    w = ctx.measureText(text).width;
  }
  const m = { text, px, w };
  cache.set(text, m);
  return m;
}

function _measureCompactCityLabelChip(ctx, region, regionName) {
  const m = _cityLabelMetrics(ctx, regionName);
  return {
    chipW: 5 + m.w + 5,
    chipH: 14,
    displayName: m.text,
    fontPx: m.px,
    nameW: m.w,
  };
}

// Minimum visual gap between label chips when measuring layout (stable placement).
const _LABEL_CHIP_PAD = 3;

window._cityLabelAnchorCache = null;
window._cityLabelAnchorCacheKey = '';


function _labelChipRect(cx, cy, chipW, chipH) {
  return { x: cx - chipW / 2, y: cy - chipH / 2, w: chipW, h: chipH };
}

function _labelRectsOverlap(a, b, pad) {
  const p = pad == null ? _LABEL_CHIP_PAD : pad;
  return !(a.x + a.w + p <= b.x || b.x + b.w + p <= a.x ||
           a.y + a.h + p <= b.y || b.y + b.h + p <= a.y);
}

function _labelCenterInRegion(cx, cy, rings) {
  if (!rings || !rings.length) return false;
  const nx = (cx - imgOffsetX) / imgDrawW;
  const ny = (cy - imgOffsetY) / imgDrawH;
  return _pointInShape(nx, ny, rings);
}


/** Push overlapping labels apart vertically (cache build only — not per frame). */
function _repulseCityLabelPlacements(placed, priorityById) {
  const pad = _LABEL_CHIP_PAD;

  function _pushAway(mv, stay) {
    const vertGap = (stay.chipH + mv.chipH) / 2 + pad;
    const horzGap = (stay.chipW + mv.chipW) / 2 + pad;
    const below = mv.cy >= stay.cy;
    const pushDir = below ? 1 : -1;

    const candidates = [
      { x: mv.cx, y: stay.cy + pushDir * vertGap },
      { x: mv.cx, y: stay.cy - pushDir * vertGap },
      { x: mv.cx, y: stay.cy + pushDir * (vertGap + pad) },
      { x: mv.cx, y: stay.cy - pushDir * (vertGap + pad) },
      { x: stay.cx + (mv.cx >= stay.cx ? horzGap : -horzGap), y: mv.cy },
    ];

    let best = null;
    for (let ci = 0; ci < candidates.length; ci++) {
      const c = candidates[ci];
      if (_labelCenterInRegion(c.x, c.y, mv.rings)) {
        best = c;
        break;
      }
    }
    if (!best) best = candidates[0];
    mv.cx = best.x;
    mv.cy = best.y;
    mv.rect = _labelChipRect(mv.cx, mv.cy, mv.chipW, mv.chipH);
  }

  for (let iter = 0; iter < 30; iter++) {
    let moved = false;
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        if (!_labelRectsOverlap(a.rect, b.rect, pad)) continue;

        const moveIdx = (priorityById[a.regionId] || 0) >= (priorityById[b.regionId] || 0) ? j : i;
        const stay = placed[moveIdx === i ? j : i];
        const mv = placed[moveIdx];

        _pushAway(mv, stay);

        for (let bounce = 0; bounce < 6; bounce++) {
          let stillOverlaps = false;
          for (let k = 0; k < placed.length; k++) {
            if (placed[k] === mv) continue;
            if (_labelRectsOverlap(mv.rect, placed[k].rect, pad)) {
              _pushAway(mv, placed[k]);
              stillOverlaps = true;
              break;
            }
          }
          if (!stillOverlaps) break;
        }

        moved = true;
      }
    }
    if (!moved) break;
  }
}

function _measureLabelChipForLayout(ctx, region) {
  const m = _measureCompactCityLabelChip(ctx, region, region.name || '');
  return { chipW: m.chipW * cityLabelScale(), chipH: m.chipH * cityLabelScale() };   // as drawn
}

function _rebuildCityLabelAnchorCache() {
  _cityLabelAnchorCache = {};
  if (!mapCtx) return;

  const SH = (typeof REGION_SHAPES !== 'undefined' && REGION_SHAPES) ? REGION_SHAPES : null;
  if (!SH) return;

  const placed = [];
  const priorityById = {};

  const T = window.II && II.mapTowns;
  for (const id in SH) {
    const poly = _regionPolygonLabelMeta(id);
    if (!poly) continue;
    const region = (typeof R === 'function') ? R(id) : null;
    if (!region) continue;

    // Under the town: its node's column, the chip's (drawn) top on the first free art row
    // under the town and its siege bar. Before the towns exist, the polygon's centre.
    const chip = _measureLabelChipForLayout(mapCtx, region);
    const at = T && T.labelArt(id);
    const cx = at ? imgOffsetX + at[0] * imgDrawW / MAP_ART_W : poly.cxPx;     // on the art grid
    const cy = at ? imgOffsetY + at[1] * imgDrawH / MAP_ART_H + chip.chipH / 2 : poly.cyPx;
    // the bigger town keeps its place; a province capital before its peers
    priorityById[id] = (region.tier || 1) * 1e3 + (region.capital ? 500 : 0) + (poly.area || 0);

    placed.push({
      regionId: id,
      rings: poly.rings,
      cx,
      cy,
      chipW: chip.chipW,
      chipH: chip.chipH,
      rect: _labelChipRect(cx, cy, chip.chipW, chip.chipH),
    });
  }

  _repulseCityLabelPlacements(placed, priorityById);

  for (let i = 0; i < placed.length; i++) {
    const p = placed[i];
    _cityLabelAnchorCache[p.regionId] = { x: p.cx, y: p.cy };
  }
}

/** Anchor per region, under its town (rebuilt when the map geometry or a town's size changes). */
function _stableCityLabelAnchor(regionId) {
  const key = _regionPathGeomKeyNow() + '|' + ((window.II && II.mapTowns) ? II.mapTowns.shapeRev() : 0);
  if (!_cityLabelAnchorCache || _cityLabelAnchorCacheKey !== key) {
    _cityLabelAnchorCacheKey = key;
    _rebuildCityLabelAnchorCache();
  }
  return _cityLabelAnchorCache[regionId] || null;
}


// Helper: draws a rounded rectangle path (used for label chips)
function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

// A city the selected army can go to (army-orders.js): its chip's border in the order's colour,
// glowing; a city it can attack also carries its chance of winning, in a tag under the name.
const _LIT_CHIP = { march: '#ffd25a', board: '#ffd25a', attack: '#ec543a', land: '#82d670', gated: '#b0a69a', port: '#80ccf0' };
const _ODDS_TONE = { good: '#9ae488', even: '#ffc070', bad: '#ff8a6a', unknown: '#b0a69a' };   // unknown: their men not counted
// How far a chip's outline reaches past its box, map units: half the widest (a lit chip's), as drawn.
function cityLabelOutlineOut() { return 1.3 / 2 * cityLabelScale(); }

/** The odds tag's box under a chip, in the chip's own (unscaled) units: its font px, width,
 *  height, and its top below the anchor. One measure for the drawing and for the living map's
 *  chip mask (map-fx.js), which keeps the overlay off the tag as it does off the names. */
function _oddsTagBox(ctx, chip, text) {
  const px = Math.round(chip.fontPx * 0.78);
  ctx.save();
  ctx.font = '700 ' + px + 'px ' + mapFontSerif();
  const ow = ctx.measureText(text).width + 8;
  ctx.restore();
  return { px, ow, oh: px + 4, oy: chip.chipH / 2 + 1.5 };
}
/** The same box as drawn (cityLabelScale() applied): { w, h, top } from the chip's anchor. */
function _measureOddsTagForLayout(ctx, region, text) {
  const t = _oddsTagBox(ctx, _measureCompactCityLabelChip(ctx, region, region.name || ''), text), S = cityLabelScale();
  return { w: t.ow * S, h: t.oh * S, top: t.oy * S };
}

// The bronze plaque (the user's pick, docs/features/Implemented/map-labels.md round 3): bronze shading top to
// foot, a bevel inside its rim, the rim in its owner's colour (gold when selected), and the name
// engraved as the realms' are — its shadow down and to the right, a thin dark edge, cream (gold
// when selected).
const CITY_PLAQUE_TOP = '#4a3418', CITY_PLAQUE_FOOT = '#22160a', CITY_PLAQUE_RIM = '#8b6914';
const CITY_PLAQUE_LIT = 'rgba(255,226,170,0.22)', CITY_PLAQUE_DARK = 'rgba(0,0,0,0.35)';
const CITY_NAME_CREAM = '#f4ead2', CITY_NAME_GOLD = '#ffd060';
const CITY_NAME_SHADOW = 'rgba(0,0,0,0.85)', CITY_NAME_EDGE = 'rgba(16,10,4,0.55)';

/** A town's name on its bronze plaque. opts.lit / opts.odds: the orders on the map. */
function drawCompactCityLabel(ctx, region, anchorX, anchorY, opts) {
  const { displayFac, regionName, alpha, isSelected, lit, odds } = opts;
  if (alpha <= 0.02) return;

  const chip = _measureCompactCityLabelChip(ctx, region, regionName);

  const S = cityLabelScale();

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(anchorX, anchorY);
  ctx.scale(S, S);

  const chipX = -chip.chipW / 2;
  const chipY = -chip.chipH / 2;

  const litCol = lit && _LIT_CHIP[lit];
  const bronze = ctx.createLinearGradient(0, chipY, 0, chipY + chip.chipH);
  bronze.addColorStop(0, CITY_PLAQUE_TOP);
  bronze.addColorStop(1, CITY_PLAQUE_FOOT);
  ctx.fillStyle = bronze;
  ctx.strokeStyle = litCol || (isSelected ? CITY_NAME_GOLD : ((displayFac && displayFac.border) || CITY_PLAQUE_RIM));
  ctx.lineWidth = litCol ? 1.3 : isSelected ? 1.1 : 0.8;
  drawRoundedRect(ctx, chipX, chipY, chip.chipW, chip.chipH, 2.5);
  ctx.fill();
  if (litCol) { ctx.shadowColor = litCol; ctx.shadowBlur = 6; }
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = CITY_PLAQUE_LIT;
  ctx.fillRect(chipX + 1.5, chipY + 0.9, chip.chipW - 3, 0.7);
  ctx.fillStyle = CITY_PLAQUE_DARK;
  ctx.fillRect(chipX + 1.5, chipY + chip.chipH - 1.6, chip.chipW - 3, 0.7);

  ctx.font = '700 ' + chip.fontPx + 'px ' + CITY_LABEL_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.fillStyle = CITY_NAME_SHADOW;
  ctx.fillText(chip.displayName, chip.fontPx * 0.08, chip.fontPx * 0.1);
  ctx.strokeStyle = CITY_NAME_EDGE;
  ctx.lineWidth = 0.6;
  ctx.strokeText(chip.displayName, 0, 0);
  ctx.fillStyle = isSelected ? CITY_NAME_GOLD : CITY_NAME_CREAM;
  ctx.fillText(chip.displayName, 0, 0);

  if (odds && odds.text) {
    const tone = _ODDS_TONE[odds.tone] || _ODDS_TONE.even;
    const { px, ow, oh, oy } = _oddsTagBox(ctx, chip, odds.text);
    ctx.font = '700 ' + px + 'px ' + mapFontSerif();
    ctx.fillStyle = 'rgba(8,4,0,0.94)';
    ctx.strokeStyle = tone;
    ctx.lineWidth = 0.6;
    drawRoundedRect(ctx, -ow / 2, oy, ow, oh, oh / 2);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = tone;
    ctx.fillText(odds.text, 0, oy + oh / 2);
  }

  ctx.restore();
}
