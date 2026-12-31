// ─────────────────────────────────────────────────────────────────────────────
// map-view.js — the campaign map view: zoom ladder and animation, pan, the cover-fit
// (resizeMap), the zoom-preview cache, and the repaint pipeline
// (drawMap → _drawMapCore → _paintMapFrame → map.js _drawMapContent).
//
// Split out of map.js (campaign map v2 Phase 0, docs/features/Implemented/campaign-map-v2.md).
// Loads BEFORE map.js, so everything map.js runs at parse time already exists;
// top level here is declarations only. Globals from map.js (mapCanvas, mapCtx, …) are read at call time.
// ─────────────────────────────────────────────────────────────────────────────
// The canvas's size, set by map.js and resizeMap: declared here too, so a call before map.js has run reads 0, not
// "mapW is not defined" (bug list P5).
window.mapW = window.mapW || 0;
window.mapH = window.mapH || 0;
window.mapPanX  = 0;          // canvas pan offset X (pixels)
window.mapPanY  = 0;          // canvas pan offset Y (pixels)
window.mapZoomTarget = 1;     // animated zoom target (wheel accumulates here)
window.mapPanXTarget = 0;
window.mapPanYTarget = 0;
window._mapZoomAnimRAF = null;
window._mapZoomPreview = false;   // true while CSS transform carries zoom/pan
window._mapPaintZoom = 1;       // zoom level baked into the canvas bitmap
window._mapPaintPanX = 0;
window._mapPaintPanY = 0;
window._mapZoomFocalX = 0;
window._mapZoomFocalY = 0;
window._mapWheelAccum = 0;
window._mapZoomLastTs = 0;
window._isPanning   = false;  // true while middle/right mouse is held
window._panLastX    = 0;
window._panLastY    = 0;
window._didPan      = false;  // distinguishes a pan drag from a plain click
window._lastClickedRegionId = null;
window._hoverRegionId = null; // PR4: region whose territory the cursor is over
window._hoverArmyMarkerKey = null; // marker under cursor: an army (locationId|factionKey|armyId) or a general (gen|id)
const MAP_MIN_ZOOM = 1;
const MAP_MAX_ZOOM = 5 * MAP_ART_SCALE;          // the zoom ladder follows the art grid (data-world.js): the same sizes on screen
const MAP_ZOOM_LEVEL_COUNT = Math.round(1 + 55 * Math.log(MAP_MAX_ZOOM) / Math.log(5));   // 56 to 5×: a step the same ratio at any grid
const MAP_ZOOM_SMOOTH_RATE = 11;       // exponential ease toward target (per second)
const MAP_WHEEL_STEP_THRESHOLD = 72;   // wheel delta accum before one ladder step
const MAP_ZOOM_PREVIEW_REPLOT = 1.38; // re-paint canvas if CSS scale exceeds this ratio

/** Geometric zoom ladder — many small steps between fit and max for smooth wheel zoom. */
const MAP_ZOOM_LEVELS = (function () {
  const levels = [];
  const ratio = MAP_MAX_ZOOM / MAP_MIN_ZOOM;
  for (let i = 0; i < MAP_ZOOM_LEVEL_COUNT; i++) {
    const t = i / (MAP_ZOOM_LEVEL_COUNT - 1);
    levels.push(MAP_MIN_ZOOM * Math.pow(ratio, t));
  }
  return levels;
})();


function zoomLevelIndex(z) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < MAP_ZOOM_LEVELS.length; i++) {
    const d = Math.abs(MAP_ZOOM_LEVELS[i] - z);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

function zoomAtLevelIndex(i) {
  const idx = Math.max(0, Math.min(MAP_ZOOM_LEVELS.length - 1, i));
  return MAP_ZOOM_LEVELS[idx];
}

function snapZoomToLevel(z) {
  return zoomAtLevelIndex(zoomLevelIndex(z));
}

function stepZoomFromLevel(z, deltaSteps) {
  if (!deltaSteps) return z;
  return zoomAtLevelIndex(zoomLevelIndex(z) + deltaSteps);
}

function syncMapViewTargets() {
  mapZoomTarget = mapZoom;
  mapPanXTarget = mapPanX;
  mapPanYTarget = mapPanY;
}

function cancelMapZoomAnimation() {
  if (_mapZoomAnimRAF) {
    cancelAnimationFrame(_mapZoomAnimRAF);
    _mapZoomAnimRAF = null;
  }
  _mapZoomLastTs = 0;
  _mapWheelAccum = 0;
  if (_mapZoomPreview) finishMapZoomPreview(true);
  syncMapViewTargets();
}

function clearMapPreviewTransform() {
  const layer = document.getElementById('map-zoom-layer');
  if (layer) {
    layer.style.transform = '';
    layer.style.transformOrigin = '';
    layer.style.willChange = '';
  }
  mapCanvas.style.transform = '';
  mapCanvas.style.transformOrigin = '';
  mapCanvas.style.willChange = '';
}

// A zoom's anchor: the map point under the focal when the target last moved, held under the focal
// as the zoom eases; the share of the pan the target's clamp adds is eased in with the zoom, so the
// pan lands on the clamped target with no jump. Taken afresh from the live view whenever the target
// moves, so a new focal mid-zoom (a wheel under a moving mouse, a pinch's moving centre) carries on
// from where the map is. (It was the focal with the preview's first view: a moved focal jumped.)
let _mapZoomAnchorX = 0, _mapZoomAnchorY = 0;
let _mapZoomClampX = 0, _mapZoomClampY = 0;
let _mapZoomFromZoom = 1;
function _anchorMapZoom() {
  if (!mapZoom) return;
  _mapZoomAnchorX = (_mapZoomFocalX - mapPanX) / mapZoom;
  _mapZoomAnchorY = (_mapZoomFocalY - mapPanY) / mapZoom;
  _mapZoomClampX = mapPanXTarget - (_mapZoomFocalX - _mapZoomAnchorX * mapZoomTarget);
  _mapZoomClampY = mapPanYTarget - (_mapZoomFocalY - _mapZoomAnchorY * mapZoomTarget);
  _mapZoomFromZoom = mapZoom;
}

function syncPreviewPanFromZoom() {
  const span = mapZoomTarget - _mapZoomFromZoom;
  const k = Math.abs(span) < 1e-9 ? 1 : Math.min(1, Math.max(0, (mapZoom - _mapZoomFromZoom) / span));
  mapPanX = _mapZoomFocalX - _mapZoomAnchorX * mapZoom + _mapZoomClampX * k;
  mapPanY = _mapZoomFocalY - _mapZoomAnchorY * mapZoom + _mapZoomClampY * k;
}


function beginMapZoomPreview() {
  if (!_mapZoomPreview) {
    _dropMapZoomFade();
    _mapZoomPreview = true;
    _mapPaintZoom = mapZoom;
    _mapPaintPanX = mapPanX;
    _mapPaintPanY = mapPanY;
    _captureZoomSnapshot();   // keep the centre crisp during the preview
    if (!_mapZoomFocalX && !_mapZoomFocalY && mapW) {
      _mapZoomFocalX = mapW * 0.5;
      _mapZoomFocalY = mapH * 0.5;
    }
  }
}


function finishMapZoomPreview(repaint) {
  clearMapPreviewTransform();
  _mapZoomPreview = false;
  if (repaint) _paintMapFrame();
  _mapPaintZoom = mapZoom;
  _mapPaintPanX = mapPanX;
  _mapPaintPanY = mapPanY;
  if (repaint) _warmMapCaches();
}

// A zoom's end: its last preview frame (the old frame, scaled, the living map on it) is held over the native one and
// faded out, so the crisp frame, and the towns and names its zoom shows, come in softly rather
// than at once. Dropped when the view moves again.
let _mapZoomFade = null;
function _holdMapZoomFrame() {
  if (II.utils && II.utils.prefersReducedMotion && II.utils.prefersReducedMotion()) return;
  if (!_mapZoomFade) {
    _mapZoomFade = document.createElement('canvas');
    _mapZoomFade.id = 'map-zoom-fade';
    _mapZoomFade.setAttribute('aria-hidden', 'true');
    // over the living map's overlay too: its flags and ships come in with the towns, not before them
    const fx = document.getElementById('map-fx');
    mapCanvas.parentNode.insertBefore(_mapZoomFade, (fx && fx.parentNode === mapCanvas.parentNode ? fx : mapCanvas).nextSibling);
    _mapZoomFade.addEventListener('transitionend', _dropMapZoomFade);
  }
  if (_mapZoomFade.width !== mapCanvas.width || _mapZoomFade.height !== mapCanvas.height) {
    _mapZoomFade.width = mapCanvas.width;
    _mapZoomFade.height = mapCanvas.height;
  }
  const fctx = _mapZoomFade.getContext('2d');
  fctx.clearRect(0, 0, _mapZoomFade.width, _mapZoomFade.height);
  fctx.drawImage(mapCanvas, 0, 0);
  const live = document.getElementById('map-fx');
  if (live && live.width) fctx.drawImage(live, 0, 0);
  _mapZoomFade.classList.remove('is-fading');
  _mapZoomFade.classList.add('is-held');
  requestAnimationFrame(function () {
    if (!_mapZoomFade.classList.contains('is-held')) return;
    _mapZoomFade.classList.replace('is-held', 'is-fading');
  });
}
function _dropMapZoomFade() {
  if (_mapZoomFade) _mapZoomFade.classList.remove('is-held', 'is-fading');
}

// How far past the map the view may run: onto the general's table round it (map-table.js), in map
// units at zoom 1.
const _mapTableMargin = () => (II.map && II.map.table ? II.map.table.margin() : { x: 0, y: 0 });

function clampPanTargets() {
  const m = _mapTableMargin();
  mapPanXTarget = clampPanAxis(mapPanXTarget, imgOffsetX - m.x, imgDrawW + 2 * m.x, mapW, mapZoomTarget);
  mapPanYTarget = clampPanAxis(mapPanYTarget, imgOffsetY - m.y, imgDrawH + 2 * m.y, mapH, mapZoomTarget);
}

function normalizeWheelDelta(deltaY, deltaMode) {
  if (deltaMode === 1) return deltaY * 18;
  if (deltaMode === 2) return deltaY * (mapH || 600);
  return deltaY;
}

/** Step zoom along the discrete ladder; pan eases so the point under (sx,sy) stays fixed. */
function bumpZoomAtScreen(sx, sy, deltaY, deltaMode) {
  const norm = normalizeWheelDelta(deltaY, deltaMode);
  if (!norm) return;
  _mapWheelAccum += norm;
  const steps = Math.trunc(_mapWheelAccum / MAP_WHEEL_STEP_THRESHOLD);
  if (!steps) return;
  _mapWheelAccum -= steps * MAP_WHEEL_STEP_THRESHOLD;

  const baseZoom = mapZoomTarget;
  const newTarget = stepZoomFromLevel(baseZoom, -steps);
  if (Math.abs(newTarget - baseZoom) < 1e-6) return;

  const mapX = (sx - mapPanX) / mapZoom;
  const mapY = (sy - mapPanY) / mapZoom;
  _mapZoomFocalX = sx;
  _mapZoomFocalY = sy;
  mapZoomTarget = newTarget;
  mapPanXTarget = sx - mapX * mapZoomTarget;
  mapPanYTarget = sy - mapY * mapZoomTarget;
  clampPanTargets();
  ensureMapZoomAnimation();
}

function ensureMapZoomAnimation() {
  _anchorMapZoom();   // every caller has just set the focal and the targets
  if (_mapZoomAnimRAF) return;
  _mapZoomLastTs = 0;
  _mapZoomAnimRAF = requestAnimationFrame(tickMapZoomAnimation);
}

function tickMapZoomAnimation(ts) {
  _mapZoomAnimRAF = null;
  const dz = mapZoomTarget - mapZoom;
  const done = Math.abs(dz) < 0.0004;

  if (done) {
    mapZoom = mapZoomTarget;
    mapPanX = mapPanXTarget;
    mapPanY = mapPanYTarget;
    clampPan();
    syncMapViewTargets();
    if (_mapZoomPreview) _holdMapZoomFrame();
    finishMapZoomPreview(true);
    _mapZoomLastTs = 0;
    return;
  }

  if (!_mapZoomLastTs) _mapZoomLastTs = ts;
  const dt = Math.min(0.05, (ts - _mapZoomLastTs) / 1000);
  _mapZoomLastTs = ts;
  const ease = 1 - Math.exp(-MAP_ZOOM_SMOOTH_RATE * dt);

  beginMapZoomPreview();
  mapZoom += dz * ease;
  syncPreviewPanFromZoom();
  _blitMapZoomPreview();   // crisp snapshot centre + country-LOD backdrop at the live view
  _mapZoomAnimRAF = requestAnimationFrame(tickMapZoomAnimation);
}

function resetMapViewAnimated() {
  _mapZoomFocalX = mapW * 0.5;
  _mapZoomFocalY = mapH * 0.5;
  mapZoomTarget = MAP_MIN_ZOOM;
  mapPanXTarget = 0;
  mapPanYTarget = 0;
  clampPanTargets();
  ensureMapZoomAnimation();
}

function clampPanAxis(pan, contentStart, contentSize, viewportSize, zoom) {
  const z = zoom !== undefined ? zoom : mapZoom;
  const scaledStart = contentStart * z;
  const scaledSize = contentSize * z;
  const scaledEnd = scaledStart + scaledSize;

  if (scaledSize <= viewportSize) {
    return (viewportSize - scaledSize) / 2 - scaledStart;
  }

  return Math.min(-scaledStart, Math.max(viewportSize - scaledEnd, pan));
}

// Clamp pan to the actual map image and the table round it, not the letterboxed canvas shell — and
// land it on whole device px: the map's art then sits on the same px grid at every pan, so a drag
// moves it rigidly (at a fractional pan the nearest-px art re-samples every frame and shimmers), and
// a native paint, a pan-cache blit and the living map's overlay agree to the px.
function clampPan() {
  const m = _mapTableMargin();
  mapPanX = clampPanAxis(mapPanX, imgOffsetX - m.x, imgDrawW + 2 * m.x, mapW, mapZoom);
  mapPanY = clampPanAxis(mapPanY, imgOffsetY - m.y, imgDrawH + 2 * m.y, mapH, mapZoom);
  const d = mapDPR || 1, ox = imgOffsetX * mapZoom, oy = imgOffsetY * mapZoom;
  mapPanX = Math.round((mapPanX + ox) * d) / d - ox;
  mapPanY = Math.round((mapPanY + oy) * d) / d - oy;
}

// Convert a screen-space canvas point → untransformed map space (orthographic zoom/pan only).
// Depth cues use lifted marker draws, not shear — no inverse needed beyond scale/pan.
function screenToMap(sx, sy) {
  return { x: (sx - mapPanX) / mapZoom, y: (sy - mapPanY) / mapZoom };
}

// Source image dimensions (fallback until the map image finishes loading).
window.sourceImgW = MAP_ART_W; window.sourceImgH = MAP_ART_H;
// Computed draw area within the canvas (updated in resizeMap)
window.imgOffsetX = 0; window.imgOffsetY = 0; window.imgDrawW = 0; window.imgDrawH = 0;

// The place in the middle of the view, as its share of the map image: a window that changes size (fullscreen and back)
// changes the image's size under the same pan, and the view had jumped elsewhere (bug list DF4). Kept while #maparea is
// hidden (a battle), where the canvas has no size.
let _mapMiddle = null;

// Recalculates how the map image fits inside the canvas area (cover mode).
// Called on resize and before the first draw.
function resizeMap() {
  const mapArea = document.getElementById('maparea');
  if (mapW && mapH && imgDrawW && mapZoom) {
    _mapMiddle = { fx: ((mapW / 2 - mapPanX) / mapZoom - imgOffsetX) / imgDrawW, fy: ((mapH / 2 - mapPanY) / mapZoom - imgOffsetY) / imgDrawH };
  }
  mapW = mapArea.clientWidth;
  mapH = mapArea.clientHeight;
  // Cap the backing-store DPR. The fixed width=1800 layout already gives the
  // canvas a high logical resolution; multiplying by a phone's devicePixelRatio
  // (often 2.5–3) makes a 4000–5000px-wide buffer that's only downscaled to fit
  // the screen — pure overdraw. Touch build: 1. Desktop: up to 2.
  const _dprCap = document.body.classList.contains('is-touch-build') ? 1 : 2;
  mapDPR = Math.max(1, Math.min(_dprCap, window.devicePixelRatio || 1));
  mapCanvas.width = Math.floor(mapW * mapDPR);
  mapCanvas.height = Math.floor(mapH * mapDPR);
  mapCanvas.style.width = mapW + 'px';
  mapCanvas.style.height = mapH + 'px';
  mapCtx.imageSmoothingEnabled = true;
  if (typeof mapCtx.imageSmoothingQuality !== 'undefined') mapCtx.imageSmoothingQuality = 'high';
  // COVER fit (max, not min): the map fills the whole viewport so a window wider
  // (or taller) than the 16:9 source shows no black letterbox bars. The overflow
  // is cropped from the croppable edges — open ocean at the top, empty Sahara at
  // the bottom — so no region is lost; clampPanAxis lets you pan to the overflow.
  const scale = Math.max(mapW / sourceImgW, mapH / sourceImgH);
  imgDrawW  = sourceImgW * scale;
  imgDrawH  = sourceImgH * scale;
  imgOffsetX = (mapW - imgDrawW) / 2;
  imgOffsetY = (mapH - imgDrawH) / 2;
  _zoomCacheChanged(null);      // geometry changed — what is kept is stale
  if (II.mapNear) II.mapNear.stale();
  mapZoom = Math.max(MAP_MIN_ZOOM, Math.min(MAP_MAX_ZOOM, mapZoom));
  if (_mapMiddle && mapW && mapH) {
    mapPanX = mapW / 2 - (imgOffsetX + _mapMiddle.fx * imgDrawW) * mapZoom;
    mapPanY = mapH / 2 - (imgOffsetY + _mapMiddle.fy * imgDrawH) * mapZoom;
    _mapMiddle = null;
  }
  clampPan();
  if (_mapZoomPreview) finishMapZoomPreview(true);
  syncMapViewTargets();
  if (II.mapFx) II.mapFx.resize();   // the overlay canvas mirrors this sizing
}

function centerMapAt(mapX, mapY) {
  cancelMapZoomAnimation();
  mapPanX = mapW / 2 - mapX * mapZoom;
  mapPanY = mapH / 2 - mapY * mapZoom;
  clampPan();
  syncMapViewTargets();
}

// Draws the full campaign map: background image, roads, connection lines, region markers
// Multiple calls within the same frame are collapsed into one via requestAnimationFrame.
window._drawMapPending = false;
// ── A moved map ──────────────────────────────────────────────────────────────
// Panning changes nothing on the map, only the view of it: the squares round the view are kept at the zoom in use
// (map-near.js), a frame copies the view out of them and paints only those that came into view — the px a native paint
// would draw there, so nothing blurs as it moves nor pops as it stops. drawMap() (every change of the map) ends them and
// paints the view natively; drawMapPan() (the drag handlers) and the pan keys use them.
let _drawMapPanPending = false;
let _mapPannedAt = -1e9;               // when it last moved: a finger's drag counts as the camera moving, and the moment between two
const _MAP_PAN_STILL_MS = 500;
let _mapContentRev = 0;                // drawMap() calls
let _mapContentRound = 0;              // the round (map.js) of the map's last paint; 0 once drawMap() says it changed
let _mapNearRAF = 0, _mapNearWait = 0;
function _paintMapFrameNear() {
  _mapStepsOver();
  if (!II.mapNear || !II.mapNear.frame()) return false;
  _mapPaintZoom = mapZoom;
  _mapPaintPanX = mapPanX;
  _mapPaintPanY = mapPanY;
  if (II.mapFx && II.mapFx.afterPaint) II.mapFx.afterPaint();   // the overlay, in the same frame
  if (II.mapHover) II.mapHover.paint();                          // the hover, on its own canvas
  return true;
}
// Nothing else has the map or the screen: the pictures of it may be made ahead.
const _mapIdle = () => !(_mapZoomPreview || _mapZoomAnimRAF || _drawMapPending || _mapHeld || _mapLate || !mapW || document.hidden
  || (II.map3d && II.map3d.inUse && II.map3d.inUse())            // the 2D map unseen
  || document.body.classList.contains('at-title-screen')         // the front door drags and zooms nothing
  || document.getElementById('ai-replay-overlay'));
// The squares round the view, a strip a frame, then the zoom's whole map, from a moment after the map's last paint, while
// may() holds.
const _MAP_NEAR_REST_MS = 120;
function _fillMapNear(may) {
  if (!II.mapNear) return;
  clearTimeout(_mapNearWait);
  cancelAnimationFrame(_mapNearRAF);
  _mapNearWait = setTimeout(function step() {
    _mapNearRAF = 0;
    if ((may || _mapIdle)() && (II.mapNear.fill(true) || _zoomCacheStep() || II.mapRegions.ahead())) _mapNearRAF = requestAnimationFrame(step);
  }, _MAP_NEAR_REST_MS);
}

function _paintMapFramePanned() {
  if (!mapW) resizeMap();
  _mapPannedAt = performance.now();
  if (!_paintMapFrameNear()) _paintMapFrame();
  _warmMapCaches();                    // once it rests: the squares round the view
}

// The table round the map (map-table.js) beneath a frame made from the caches, which hold the map
// alone: it shows past the map's edge.
function _paintMapTableUnder() {
  if (!II.map.table) return;
  mapCtx.save();
  mapCtx.setTransform(mapDPR * mapZoom, 0, 0, mapDPR * mapZoom, mapDPR * mapPanX, mapDPR * mapPanY);
  mapCtx.globalCompositeOperation = 'destination-over';
  II.map.table.under(mapCtx);
  mapCtx.restore();
}

// View-only redraw for active panning — blits the cache instead of re-rendering.
function drawMapPan() {
  _dropMapZoomFade();
  if (_drawMapPanPending) return;
  _drawMapPanPending = true;
  requestAnimationFrame(function () {
    _drawMapPanPending = false;
    _paintMapFramePanned();
    syncMapViewTargets();
  });
}

// ── The pan keys ─────────────────────────────────────────────────────────────
// A held W A S D pans at a steady speed every frame, not by the key's own repeat (which waits half a
// second, then jumps). Its frames are a drag's.
const MAP_KEY_PAN_SPEED = 1400;       // screen px a second
const _mapPanKeys = new Set();
let _mapKeyPanRAF = 0, _mapKeyPanLastTs = 0;
function holdMapPanKey(k) {
  _mapPanKeys.add(k);
  if (_mapKeyPanRAF) return;
  cancelMapZoomAnimation();
  _mapKeyPanLastTs = 0;
  _mapKeyPanRAF = requestAnimationFrame(_tickMapKeyPan);
}
function releaseMapPanKey(k) {
  if (k) _mapPanKeys.delete(k); else _mapPanKeys.clear();
}
function _tickMapKeyPan(ts) {
  _mapKeyPanRAF = 0;
  if (!_mapPanKeys.size) { _mapKeyPanLastTs = 0; return; }
  const sp = _mapKeyPanLastTs ? MAP_KEY_PAN_SPEED * Math.min(0.05, (ts - _mapKeyPanLastTs) / 1000) : 0;
  _mapKeyPanLastTs = ts;
  const dx = (_mapPanKeys.has('a') ? sp : 0) - (_mapPanKeys.has('d') ? sp : 0);
  const dy = (_mapPanKeys.has('w') ? sp : 0) - (_mapPanKeys.has('s') ? sp : 0);
  if (dx || dy) {
    mapPanX += dx; mapPanY += dy;
    clampPan();
    syncMapViewTargets();
    _dropMapZoomFade();
    _paintMapFramePanned();
  }
  _mapKeyPanRAF = requestAnimationFrame(_tickMapKeyPan);
}

// What a drag or a zoom will want, made while the map is idle after a paint, a little a frame: the squares round the view,
// then the zoom's whole map. (A hover repaints only its own canvas, map-hover.js, so a resting map is made for once; the AI's
// replay repaints each step and is left alone.)
const _warmMapCaches = () => _fillMapNear();

// ── Zoom preview cache (full-map blit) ───────────────────────────────────────
// During a pinch/wheel zoom the map isn't re-rendered each frame; the old path
// CSS-scaled the last frame, which on zoom-OUT shrank the viewport-sized canvas
// and exposed black where there was no content. Instead we render the WHOLE map
// once at base zoom (country LOD) into this offscreen, then blit it at the live
// zoom/pan every preview frame — the full map fills the view at any scale, so no
// black. One drawImage per frame; the cache is rebuilt only on content change.
let _mapZoomCache = null;
let _mapZoomCacheValid = false;
let _zoomSnapshot = null;   // crisp copy of the pre-zoom frame (kept sharp at centre)
// True while the cache paints the map at a view that isn't the player's: what follows the live
// view (the orders on the map, army-orders.js) neither shows in it nor changes for it.
let _mapOffView = false;

// Made a part at a time as the map rests (_zoomCacheStep): a zoom out that comes before it is done shows the parts still to be
// made as they were, past the edge of the frame it began on, till it ends. Made whole only where there is none of this
// campaign in this map mode yet (another's would show land this one hasn't charted).
// device px a part's side, one a frame: 4 ms of them a frame were 50-100 ms for a phone's graphics chip, as each turn's new season
// ends them all and they are made anew once the replay is over (2026-12-25)
const _MAP_ZOOM_PART = 128;
let _mapZoomCacheLeft = null;                      // the parts to make, 1 each
// The map changed at these boxes (map units; null: anywhere): the parts they touch are to make again.
function _zoomCacheChanged(boxes) {
  if (boxes && !boxes.length) return;
  const p = _zoomCacheParts(), S = _MAP_ZOOM_PART;
  if (!boxes || !_mapZoomCacheLeft) _mapZoomCacheLeft.fill(1);
  else for (const b of boxes) {
    const q = [(b[0] - imgOffsetX) * mapDPR - 2, (b[1] - imgOffsetY) * mapDPR - 2, (b[2] - imgOffsetX) * mapDPR + 2, (b[3] - imgOffsetY) * mapDPR + 2].map(v => Math.floor(v / S));
    for (let y = Math.max(0, q[1]); y <= Math.min(p.ny - 1, q[3]); y++) for (let x = Math.max(0, q[0]); x <= Math.min(p.nx - 1, q[2]); x++) _mapZoomCacheLeft[y * p.nx + x] = 1;
  }
  _mapZoomCacheValid = false;
}
let _mapZoomCacheOf = null, _mapZoomCacheWhole = false;   // whose map it holds; all of it made once
const _zoomCacheOfNow = () => [G.regions, window.mapMode, _mapNamesOnly, imgDrawW, mapDPR];
const _zoomCacheHolds = () => { const now = _zoomCacheOfNow(); return !!_mapZoomCacheOf && now.every((v, i) => v === _mapZoomCacheOf[i]); };
function _zoomCacheParts() {
  const cw = Math.max(1, Math.ceil(imgDrawW * mapDPR)), ch = Math.max(1, Math.ceil(imgDrawH * mapDPR));
  if (!_mapZoomCache) _mapZoomCache = document.createElement('canvas');
  if (_mapZoomCache.width !== cw || _mapZoomCache.height !== ch) { _mapZoomCache.width = cw; _mapZoomCache.height = ch; _mapZoomCacheLeft = null; _mapZoomCacheOf = null; }
  const nx = Math.ceil(cw / _MAP_ZOOM_PART), ny = Math.ceil(ch / _MAP_ZOOM_PART);
  if (!_mapZoomCacheLeft) { _mapZoomCacheLeft = new Uint8Array(nx * ny).fill(1); _mapZoomCacheValid = false; }
  return { cw, ch, nx, ny };
}
// The full map at base zoom (country LOD), its px x0..x1, y0..y1, by temporarily neutralising the view.
function _paintZoomCache(x0, y0, x1, y1) {
  const _rz = mapZoom, _rpx = mapPanX, _rpy = mapPanY;
  mapZoom = 1; mapPanX = 0; mapPanY = 0;
  _mapOffView = true;
  try { II.mapNear.within(_mapZoomCache.getContext('2d'), x0, y0, x1, y1, [mapDPR, 0, 0, mapDPR, -imgOffsetX * mapDPR, -imgOffsetY * mapDPR], () => _drawMapContent(true)); }
  finally { _mapOffView = false; mapZoom = _rz; mapPanX = _rpx; mapPanY = _rpy; }
}
function _renderMapZoomCache() {
  const p = _zoomCacheParts();
  _paintZoomCache(0, 0, p.cw, p.ch);
  _mapZoomCacheLeft.fill(0);
  _mapZoomCacheOf = _zoomCacheOfNow();
  _mapZoomCacheWhole = _mapZoomCacheValid = true;
}
// → was there a part to make?
function _zoomCacheStep() {
  const p = _zoomCacheParts(), rev = _mapContentRev, S = _MAP_ZOOM_PART;
  if (!_zoomCacheHolds()) { _mapZoomCacheLeft.fill(1); _mapZoomCacheValid = false; _mapZoomCacheOf = _zoomCacheOfNow(); _mapZoomCacheWhole = false; }   // (another campaign's, another mode's)
  if (_mapZoomCacheValid) return false;
  const at = _mapZoomCacheLeft.indexOf(1);
  if (at < 0) { _mapZoomCacheWhole = true; _mapZoomCacheValid = true; return true; }
  const x = (at % p.nx) * S, y = Math.floor(at / p.nx) * S;
  _paintZoomCache(x, y, Math.min(p.cw, x + S), Math.min(p.ch, y + S));
  if (rev === _mapContentRev) _mapZoomCacheLeft[at] = 0;
  return true;
}

// Snapshot the crisp pre-zoom frame so the centre stays sharp + fully detailed
// while previewing. Taken when a gesture begins (mapCanvas still holds the last
// native render).
function _captureZoomSnapshot() {
  if (!mapCanvas.width || !mapCanvas.height) { _zoomSnapshot = null; return; }
  if (!_zoomSnapshot) _zoomSnapshot = document.createElement('canvas');
  if (_zoomSnapshot.width !== mapCanvas.width || _zoomSnapshot.height !== mapCanvas.height) {
    _zoomSnapshot.width = mapCanvas.width;
    _zoomSnapshot.height = mapCanvas.height;
  }
  const sctx = _zoomSnapshot.getContext('2d');
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.clearRect(0, 0, _zoomSnapshot.width, _zoomSnapshot.height);
  sctx.drawImage(mapCanvas, 0, 0);
}

// Paint one zoom-preview frame: a country-LOD full-map BACKDROP at the live view
// (fills the margins a zoom-out would otherwise leave black), then the crisp
// pre-zoom snapshot scaled to the live view over the CENTRE — so the area you're
// looking at keeps full detail and sharpness; only the newly-revealed outer ring
// falls back to the lower-detail backdrop.
function _blitMapZoomPreview() {
  if (!mapW) return;
  clearMapPreviewTransform();              // we paint the canvas, no CSS scaling
  const s = mapZoom / (_mapPaintZoom || mapZoom);
  const haveSnap = !!_zoomSnapshot;
  // Backdrop only needed where the snapshot doesn't cover: zoom-OUT (s < 1) exposes
  // margins; zoom-IN the snapshot fills the frame, so skip the cache (no build hitch).
  const needBackdrop = !haveSnap || s < 1;
  if (II.mapNear) II.mapNear.took(false);

  mapCtx.setTransform(mapDPR, 0, 0, mapDPR, 0, 0);
  mapCtx.clearRect(0, 0, mapW, mapH);   // #maparea's --bg-main shows through, as under a native frame

  // Bilinear for preview-frame blits: these run every animation tick, and
  // 'high' resampling of full-canvas sources is ~80ms/frame in software
  // raster (DPR-2 PCs, mobile). The gesture-end frame repaints crisp.
  if (typeof mapCtx.imageSmoothingQuality !== 'undefined') mapCtx.imageSmoothingQuality = 'low';

  if (needBackdrop) {
    if (!_mapZoomCacheWhole || !_zoomCacheHolds()) _renderMapZoomCache();
    mapCtx.save();
    mapCtx.setTransform(mapDPR * mapZoom, 0, 0, mapDPR * mapZoom, mapDPR * mapPanX, mapDPR * mapPanY);
    if (typeof mapCtx.imageSmoothingQuality !== 'undefined') mapCtx.imageSmoothingQuality = 'low';
    mapCtx.drawImage(_mapZoomCache, imgOffsetX, imgOffsetY, imgDrawW, imgDrawH);
    mapCtx.restore();
  }

  // Crisp centre — the pre-zoom frame, scaled to the live view (same focal math
  // the CSS preview used). Opaque, so it covers the backdrop wherever it lands.
  if (haveSnap) {
    mapCtx.setTransform(mapDPR, 0, 0, mapDPR, 0, 0);
    mapCtx.drawImage(_zoomSnapshot,
      mapPanX - _mapPaintPanX * s, mapPanY - _mapPaintPanY * s, mapW * s, mapH * s);
  }
  if (typeof mapCtx.imageSmoothingQuality !== 'undefined') mapCtx.imageSmoothingQuality = 'high';
  _paintMapTableUnder();   // where a zoom out uncovers past the map's edge

  mapCtx.setTransform(mapDPR, 0, 0, mapDPR, 0, 0);
  // the overlay, stretched with the frame it was drawn over
  if (II.mapFx && II.mapFx.zoomFrame) II.mapFx.zoomFrame(mapPanX - _mapPaintPanX * s, mapPanY - _mapPaintPanY * s, mapW * s, mapH * s);
  if (II.mapHover) II.mapHover.paint();                          // the hover, on its own canvas
}

// The front door's camera paints the map itself while it moves (front-door-camera.js): a repaint
// asked for meanwhile would put one crisp frame among its smoothed ones — a jitter. It is dropped
// (the caches still go stale); the camera ends each move on a frame of its own.
// A page that opens on the front door (body.at-title-screen) starts held: its camera paints the
// map's first picture (front-door.js paintWorld), after the studio card. A repaint asked for while
// the page loads (a face loaded, the table's wood) would bake it all mid-load, and hold up the card.
let _mapHeld = document.body.classList.contains('at-title-screen');
function holdMapRepaints(on) { _mapHeld = !!on; if (II.mapNear) II.mapNear.took(false); }

// A panel is opening (a tap on a town, on an army): the map is painted once, so many frames later, not in the panel's own frame
// and again after it. All who ask meanwhile are served by that one.
let _mapLate = 0;
function _drawMapAfter(frames) {
  const on = _mapLate > 0;
  _mapLate = Math.max(_mapLate, frames);
  if (!on) requestAnimationFrame(function f() { if (--_mapLate > 0) requestAnimationFrame(f); else drawMap(); });
}
function drawMap() {
  if (II.mapNear) II.mapNear.changed();   // content may have changed: what is kept is set beside it when next used
  _mapContentRev++;
  _mapContentRound = 0;
  if (_mapHeld || _mapLate || _drawMapPending) return;
  // under the 3D map it lies unseen: nothing of it is painted (the 3D map reads the game itself: map-fx-changes-data.js,
  // map3d-view.js); a paint ~0.5 s as a new campaign's dive came down, a share of every refresh (2026-12-04); asleep in a
  // battle too (inUse: its end had painted all of it, M27)
  if (II.map3d && II.map3d.inUse && II.map3d.inUse()) { II.map3d.changed(); return; }
  _drawMapPending = true;
  if (_mapNews) { _mapNews = false; _mapInSteps(); }
  requestAnimationFrame(function go() {
    if (_mapLate && _mapStep < 0) { _drawMapPending = false; return; }   // (asked for just before the panel: its paint serves)
    if (_mapStep >= 0 && _mapStep < _LAY_STEPS.length) {
      let more = !_mapStep && !_mapStepSeen;                         // (the first frame)
      if (!more) more = _inMapPaint(_LAY_STEPS[_mapStep]) === true;
      if (!more) _mapStep++;
      _mapStepSeen = true;
      requestAnimationFrame(go);
      return;
    }
    _drawMapPending = false;
    _drawMapCore();
  });
}
// The turn has ended (endturn.js): the next paint lays the map's layers out a frame each, the first frame left to the closed
// card and the bars, while the map stands as it was, its living layer going on with what it last read; then it is painted, all of it at once. Anything
// that has the map painted sooner — a drag, the replay's camera — ends the steps, and that paint does the rest.
let _mapStep = -1, _mapStepSeen = false;
// Land come into sight (map-fog.js fogReveal): its colours, fields and towns are laid out the same way, a frame each, not all in the
// paint that shows it (0.2-0.3 s of a phone's in one frame, 2026-12-25).
let _mapNews = false;
function _mapNewLand() { if (_drawMapPending) _mapInSteps(); else _mapNews = true; }
function _mapInSteps() {
  if (!_drawMapPending || !mapW || !II.mapNear || !II.mapNear.warm()) return;   // (no picture kept to show meanwhile)
  _mapStep = 0; _mapStepSeen = false;
  if (II.mapFx && II.mapFx.still) II.mapFx.still(true);
}
function _mapStepsOver() {
  if (_mapStep < 0) return;
  _mapStep = -1;
  if (II.mapFx && II.mapFx.still) II.mapFx.still(false);
}
function _drawMapCore() {
  if (_mapZoomAnimRAF) {
    cancelAnimationFrame(_mapZoomAnimRAF);
    _mapZoomAnimRAF = null;
  }
  if (_mapZoomPreview) clearMapPreviewTransform();
  _mapZoomPreview = false;
  if (!mapW) resizeMap();
  // what changed alone, over the squares kept; painted whole where there are none yet (another zoom, the first)
  if (!(II.mapNear && II.mapNear.warm() && _paintMapFrameNear())) _paintMapFrame();
  _mapPaintZoom = mapZoom;
  _mapPaintPanX = mapPanX;
  _mapPaintPanY = mapPanY;
  syncMapViewTargets();
  _warmMapCaches();
}
// Full native repaints so far — map-fx.js warns if they run hot while its loop does.
let _mapCorePaints = 0;
function _paintMapFrame() {
  _mapStepsOver();
  _mapCorePaints++;
  if (!mapW) resizeMap();
  mapCtx.setTransform(mapDPR, 0, 0, mapDPR, 0, 0);
  mapCtx.clearRect(0, 0, mapW, mapH);

  // Apply zoom/pan transform — everything drawn after this is in map-space
  mapCtx.save();
  mapCtx.setTransform(
    mapDPR * mapZoom, 0,
    0, mapDPR * mapZoom,
    mapDPR * mapPanX, mapDPR * mapPanY
  );
  _drawMapContent();
  mapCtx.restore();              // ends zoom/pan transform
  if (II.mapNear) II.mapNear.took(!_mapHeld);
  mapCtx.setTransform(mapDPR, 0, 0, mapDPR, 0, 0);
  if (II.mapFx && II.mapFx.afterPaint) II.mapFx.afterPaint();   // the overlay, in the same frame
  if (II.mapHover) II.mapHover.paint();                          // the hover, on its own canvas
}

// ── A view kept, and a glide back to it ──────────────────────────────────────
// Kept as the map point at the screen's centre and the zoom, so a resize in between still finds it.
// The glide eases the centre and the zoom together; a hand on the map (a drag, a wheel, a pinch) or
// anything else moving it stops the glide where it is. The AI's replay keeps your view as the turn
// ends and glides back to it after (ai-replay.js).
let _mapGlideRAF = 0;
function _mapViewNow() {
  return mapW && mapZoom ? { x: (mapW / 2 - mapPanX) / mapZoom, y: (mapH / 2 - mapPanY) / mapZoom, zoom: mapZoom } : null;
}
// v: a view ({ x, y, zoom }) or any place (_mapPlaceXY), the zoom kept when it gives none. → a promise, kept when the
// glide ends or is stopped (the tutorial waits on it).
function _glideMapView(v, ms) {
  const p = v && v.zoom != null ? v : _mapPlaceXY(v);
  if (!p || !mapW) return Promise.resolve();
  const to = { x: p.x, y: p.y, zoom: v.zoom != null ? v.zoom : mapZoom };
  cancelAnimationFrame(_mapGlideRAF);
  cancelMapZoomAnimation();
  if (II.utils.prefersReducedMotion()) { mapZoom = to.zoom; centerMapAt(to.x, to.y); drawMap(); return Promise.resolve(); }
  const from = _mapViewNow(), t0 = performance.now();
  ms = ms || 700;
  let atZ = mapZoom, atX = mapPanX, atY = mapPanY;
  return new Promise(done => (function step(now) {
    _mapGlideRAF = 0;
    if (_isPanning || _mapZoomAnimRAF || mapZoom !== atZ || mapPanX !== atX || mapPanY !== atY) { done(); return; }
    const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const cx = from.x + (to.x - from.x) * e, cy = from.y + (to.y - from.y) * e;
    mapZoom = from.zoom * Math.pow(to.zoom / from.zoom, e);
    mapPanX = mapW / 2 - cx * mapZoom;
    mapPanY = mapH / 2 - cy * mapZoom;
    clampPan();
    syncMapViewTargets();
    atZ = mapZoom; atX = mapPanX; atY = mapPanY;
    if (k < 1 && to.zoom === from.zoom) drawMapPan(); else drawMap();   // (the view alone moves: slid as a drag is)
    if (k < 1) _mapGlideRAF = requestAnimationFrame(step); else done();
  })(t0));
}

// ── The view's API (2026-12-02; docs/features/Implemented/campaign-map-3d-port.md §2.1) ─────────────────
// What the rest of the game asks of the map's camera — where a place is on the screen, which map point and what is
// under a screen point, whether the view is in the towns, the camera onto a place —, so that a second view (the PC's
// 3D map) can answer the same questions and nothing outside the map does the 2D view's sums itself. A place: a region
// (or its id), a map point { x, y } in the map's px (nodeXY's), or a point by its share of the map { fx, fy }. A screen
// point: px in #maparea.
function _mapPlaceXY(place) {
  if (place == null) return null;
  if (typeof place !== 'object') { const r = typeof R === 'function' ? R(place) : null; return r ? nodeXY(r) : null; }
  if (place.id != null && place.fx != null) return nodeXY(place);
  if (place.x != null && place.y != null) return { x: place.x, y: place.y };
  if (place.fx != null && place.fy != null) return { x: place.fx * imgDrawW + imgOffsetX, y: place.fy * imgDrawH + imgOffsetY };
  return null;
}
function _mapToScreen(place) {
  const p = _mapPlaceXY(place);
  return p ? { x: mapPanX + p.x * mapZoom, y: mapPanY + p.y * mapZoom } : null;
}
// What is under a screen point, by the map click's own order: a host's marker, a general's, the land (its realm, the
// nearest town's as a fallback), the sea.
function _mapPick(sx, sy) {
  if (typeof _ensureMarkersCache === 'function') _ensureMarkersCache();
  const p = screenToMap(sx, sy), mk = (list, x, y) => (list && typeof _markerAt === 'function' ? _markerAt(list, x, y) || null : null);
  return {
    x: p.x, y: p.y,
    army: mk(window._cachedArmyMarkers, p.x, p.y),
    general: mk(window._cachedGeneralMarkers, p.x, p.y),
    region: typeof regionAtPoint === 'function' ? regionAtPoint(p.x, p.y) || null : null,
    sea: II.mapRegions && II.mapRegions.seaAt ? II.mapRegions.seaAt(p.x, p.y) || null : null,
  };
}
// 1 from the zoom the towns' chips and the orders show at, 0 short of it (the country view)
const _mapDetail = () => (typeof MAP_DETAIL_ZOOM !== 'number' || mapZoom >= MAP_DETAIL_ZOOM ? 1 : 0);
// The camera onto a place, not gliding (the caller draws). o.atLeast, how far in it must be: 'towns' (under the towns'
// view, the ladder's first step into it) or 'battle' (a little further in, a battle's places to read).
function _mapCentreOn(place, o) {
  const p = _mapPlaceXY(place);
  if (!p) return false;
  const want = o && o.atLeast;
  if (want === 'towns' && mapZoom < MAP_DETAIL_ZOOM) mapZoom = MAP_ZOOM_LEVELS.find(z => z >= MAP_DETAIL_ZOOM) || MAP_DETAIL_ZOOM;
  else if (want === 'battle' && mapZoom < MAP_DETAIL_ZOOM + 0.3 * MAP_ART_SCALE) mapZoom = MAP_DETAIL_ZOOM + 0.3 * MAP_ART_SCALE;
  centerMapAt(p.x, p.y);
  return true;
}

// A town's name chip on the screen: its middle and its half height (the order card stands in its place, army-orders.js).
function _mapChipScreen(id) {
  const a = typeof _stableCityLabelAnchor === 'function' ? _stableCityLabelAnchor(id) : null;
  if (!a) return null;
  const s = _mapToScreen(a);
  return { x: s.x, y: s.y, half: 7 * (typeof cityLabelScale === 'function' ? cityLabelScale() : 1) * mapZoom };
}
// Where a host's marker stands, for a card that hangs under it (army-orders-sea.js): its foot's map point, or null.
function _mapMarkerPoint(m) {
  const b = m && II.mapHosts && II.mapHosts.mapBox ? II.mapHosts.mapBox(m) : null;
  return b ? { x: (b.x0 + b.x1) / 2, y: b.y1 } : null;
}

// The view the player sees: the PC's 3D map while it is up (map3d-view.js, behind its switch during the port), else
// this 2D one. The view's API and the pan keys ask it; the 2D view's own sums stay as they are for its own drawing.
const _view3d = () => (II.map3d && II.map3d.active && II.map3d.active() ? II.map3d : null);

// ── Public II.* surface (additive; map.js adds the rest) ─────────────────────
II.map = Object.assign(II.map || {}, {
  paintInSteps:       _mapInSteps,
  newLand:            _mapNewLand,
  drawAfter:          _drawMapAfter,
  inSteps:            () => _mapStep >= 0,
  corePaints: () => _mapCorePaints,
  holdPanKey: k => { const v = _view3d(); if (v) v.key(k, true); else if ('wasd'.includes(k)) holdMapPanKey(k); },   // (Q/E turn the 3D view only)
  releasePanKey: k => { if (II.map3d && II.map3d.key) II.map3d.key(k, false); releaseMapPanKey(k); },
  // The faction stage's hand on its held map (front-door-camera.js): a drag frame, and the squares
  // round it made ahead while the stage rests (may(): it still does).
  panFrame: _paintMapFramePanned,
  warmPan: may => _fillMapNear(() => mapW && may()),
  hold: holdMapRepaints,
  offView: () => _mapOffView,
  // What a card standing on the map is placed by: the view, the map's size and its content (drawMap calls). The cards
  // that follow the map (army-orders.js, live-defence*.js) place themselves again only when it changes.
  viewKey: () => (_view3d() ? II.map3d.viewKey() + '|' : '') + mapZoom + '|' + mapPanX + '|' + mapPanY + '|' + mapW + '|' + mapH + '|' + _mapContentRev,
  // The camera on the move (a zoom, a glide, a drag, the front door's glides; not the title's drift), or the studio
  // card at launch where a stall would show (splash.js calm: its march): the idle bakes (map-terrain.js, map-fx-sea.js,
  // the 3D map's laying) wait for it, as a step of theirs can outlast a frame.
  moving: () => II.map.cameraMoving() || !!(II.splash && II.splash.calm && !II.splash.calm()),
  // the camera alone (the 3D map's towns lay on in short slices while the card isn't calm: map3d-towns.js buildIn)
  cameraMoving: () => !!(_mapZoomAnimRAF || _mapGlideRAF || _mapKeyPanRAF || window._isPanning || performance.now() - _mapPannedAt < _MAP_PAN_STILL_MS
    || (II.frontDoor && II.frontDoor.camera && II.frontDoor.camera.moving && II.frontDoor.camera.moving())
    || (II.map3d && II.map3d.moving && II.map3d.moving())),
  view: () => { const v = _view3d(); return v ? v.view() : _mapViewNow(); },
  glideTo: (p, ms) => { const v = _view3d(); return v ? v.glideTo(p, ms) : _glideMapView(p, ms); },
  // the view's API (above): what the rest of the game asks of the camera
  toScreen: p => { const v = _view3d(); return v ? v.toScreen(p) : _mapToScreen(p); },
  toMap: (x, y) => { const v = _view3d(); return v ? v.toMap(x, y) : screenToMap(x, y); },
  pick: (x, y) => { const v = _view3d(); return v ? v.pick(x, y) : _mapPick(x, y); },
  // The share of the view over the sea, 0–1, for the map's sound (AUDIO_MAP_SEA): twelve points across the screen, none in
  // its top quarter (a tilted 3D view's sky); null before the sea's grid is built.
  seaShare: () => {
    const MR = II.mapRegions;
    if (!MR || !MR.seaAt || !mapW || !mapH) return null;
    let sea = 0;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const p = II.map.toMap(mapW * (i + 0.5) / 4, mapH * (0.3 + j * 0.3)), s = p && MR.seaAt(p.x, p.y);
      if (s === undefined) return null;
      if (s) sea++;
    }
    return sea / 12;
  },
  detail: () => { const v = _view3d(); return v ? v.detail() : _mapDetail(); },
  centreOn: (p, o) => { const v = _view3d(); return v ? v.centreOn(p, o) : _mapCentreOn(p, o); },
  // where the view will go next, or null: the 3D map paints its land meanwhile (the 2D map's is one picture)
  ahead: p => { const v = _view3d(); if (v) v.ahead(p); },
  chipScreen: id => { const v = _view3d(); return v ? v.chipScreen(id) : _mapChipScreen(id); },
  markerPoint: m => { const v = _view3d(); return v ? v.hostPoint((m.armies || [m.army]).filter(Boolean).map(a => a.id)) : _mapMarkerPoint(m); },
});
