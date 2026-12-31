// ─────────────────────────────────────────────────────────────────────────────
// map-hover.js — what the cursor is over, on a canvas of its own (#map-hover, between the map
// and the living map's overlay): the hovered region's 1-px pale outline and the hovered host's or
// general's pale ring. A hover used to repaint the whole map (and drop the zoom's cached picture);
// now it repaints this canvas alone.
//
// It must look as when the map drew it: there the outline lay under the towns, the war's marks,
// the hosts and the name chips, and a host's ring under the hosts in front of it and the chips. So
// the hosts are cut out of what this canvas draws, and the rest drawn again over it, on its px
// alone. The base map (map-territory.js, map-markers.js) no longer draws either; after each of its
// paints it calls paint() so this follows the view.
//
// What it draws is kept as a picture of its own box: a moved map slides it, a zoom stretches it with the map's frame, and it is
// drawn again when the hover, the map or the zoom at rest is another (every frame had drawn the towns, the land and the chips
// over it anew: nine tenths of a wheel's zoom, 2026-12-25).
//
// Loads before map.js; top level is declarations only.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H;   // the art grid (map-regions.js, map-towns.js)
  let _canvas = null, _ctx = null;
  let _marked = new Set();          // regions with a mark of their own this paint (selected, lit)

  function _ensureCanvas() {
    if (_canvas) return _canvas;
    const base = document.getElementById('mapcanvas');
    if (!base || !base.parentNode) return null;
    _canvas = document.createElement('canvas');
    _canvas.id = 'map-hover';
    _canvas.setAttribute('aria-hidden', 'true');
    base.parentNode.insertBefore(_canvas, base.nextSibling);   // under #map-fx (map-fx.js goes after this)
    _ctx = _canvas.getContext('2d');
    return _canvas;
  }
  function _size() {
    const w = Math.max(1, Math.floor((window.mapW || 0) * (window.mapDPR || 1)));
    const h = Math.max(1, Math.floor((window.mapH || 0) * (window.mapDPR || 1)));
    if (_canvas.width !== w || _canvas.height !== h) { _canvas.width = w; _canvas.height = h; }
  }

  // An RGBA buffer w × h as a canvas, for blit.
  function _toCanvas(d, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const cx = c.getContext('2d'), img = cx.createImageData(w, h);
    img.data.set(d);
    cx.putImageData(img, 0, 0);
    return c;
  }

  // The hosts as the map's canvas last showed them, back to front, each with the sprite it was drawn with.
  const _placed = () => (II.mapHosts && II.mapHosts.blitted ? II.mapHosts.blitted() : []);
  const _opaqueAt = (p, X, Y) => {
    const x = X - p.x0, y = Y - p.y0;
    return x >= 0 && y >= 0 && x < p.sp.w && y < p.sp.h && p.sp.data[(y * p.sp.w + x) * 4 + 3] > 0;
  };

  // The hovered region's outline, minus the hosts over it. → { canvas, x, y, w, h } | null
  function _regionLayer(placed) {
    const id = window._hoverRegionId;
    if (id == null || _marked.has(id) || !_fogExplored(id)) return null;
    const mk = II.mapRegions && II.mapRegions._mark && II.mapRegions._mark(id, 'hov');
    if (!mk) return null;
    const hosts = placed.filter(p => p.x0 <= mk.x + mk.w && p.y0 <= mk.y + mk.h && p.x0 + p.sp.w >= mk.x && p.y0 + p.sp.h >= mk.y);
    const d = new Uint8ClampedArray(mk.data);
    if (hosts.length) for (let y = 0; y < mk.h; y++) for (let x = 0; x < mk.w; x++) {
      const o = (y * mk.w + x) * 4;
      if (d[o + 3] && hosts.some(p => _opaqueAt(p, x + mk.x, y + mk.y))) d[o + 3] = 0;
    }
    return { canvas: _toCanvas(d, mk.w, mk.h), x: mk.x, y: mk.y, w: mk.w, h: mk.h };
  }

  // The hovered host's or general's ring (its hovered sprite's px past its plain one), minus the
  // hosts in front of it. → { canvas, x, y, w, h } | null
  function _markerLayer(placed) {
    const key = window._hoverArmyMarkerKey;
    if (key == null) return null;
    const at = placed.findIndex(p => _markerHoverKey(p.m) === key);
    if (at < 0) return null;
    const p = placed[at];
    if (p.st && (p.st.selected || p.st.hovered)) return null;                       // its own ring already shows
    const sh = II.mapHosts.spriteOf(p.m, { selected: false, hovered: true });
    const x0 = p.m.ax - sh.ax, y0 = p.m.ay - sh.ay;
    const front = placed.slice(at + 1);
    const d = new Uint8ClampedArray(sh.w * sh.h * 4);
    let any = false;
    for (let y = 0; y < sh.h; y++) for (let x = 0; x < sh.w; x++) {
      const o = (y * sh.w + x) * 4;
      if (!sh.data[o + 3]) continue;
      const X = x + x0, Y = y + y0;
      if (_opaqueAt(p, X, Y) || front.some(q => _opaqueAt(q, X, Y))) continue;   // the hosts, drawn by the map
      d[o] = sh.data[o]; d[o + 1] = sh.data[o + 1]; d[o + 2] = sh.data[o + 2]; d[o + 3] = sh.data[o + 3];
      any = true;
    }
    return any ? { canvas: _toCanvas(d, sh.w, sh.h), x: x0, y: y0, w: sh.w, h: sh.h } : null;
  }

  function clear() {
    if (!_ctx) return;
    _ctx.setTransform(1, 0, 0, 1, 0, 0);
    _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
  }

  // Draw the hover for the view as it is now: after a hover change, and after each paint of the map.
  // The outline, then — on its px alone (source-atop) — the towns and the war's marks over it; the
  // ring; then on both, what lies over the hosts (map.js _drawMapTop: the chips, the realms' names …).
  function paint() { if (II.map.inPaint) II.map.inPaint(paintNow); else paintNow(); }
  let _pic = null, _px = null, _key = '', _at = null;     // the picture, its context, what it shows, its box in map units (null: nothing)
  const PIC_MAX = 5e6;                                    // px: a larger one (a wide region close in) is drawn on the canvas itself
  function paintNow() {
    if (!_ensureCanvas() || !window.imgDrawW) return;
    _size();
    clear();
    if (window._hoverRegionId == null && window._hoverArmyMarkerKey == null) { _key = ''; return; }
    const what = window._hoverRegionId + '|' + window._hoverArmyMarkerKey + '|' + _mapContentRev + ',' + _mapContentRound + '|' + imgDrawW + '|' + mapDPR;
    const key = what + '|' + mapZoom, zooming = _mapZoomPreview && _key.startsWith(what + '|');
    if (_key !== key && !zooming) { _key = key; if (!draw()) _key = ''; }
    if (!_at || !_key) return;
    _ctx.setTransform(mapDPR * mapZoom, 0, 0, mapDPR * mapZoom, mapDPR * mapPanX, mapDPR * mapPanY);
    const p = _ctx.getTransform().transformPoint({ x: _at.x, y: _at.y }), s = mapZoom / _at.zoom;
    _ctx.setTransform(1, 0, 0, 1, 0, 0);
    _ctx.imageSmoothingEnabled = s !== 1;
    _ctx.drawImage(_pic, 0, 0, _at.w, _at.h, s === 1 ? Math.round(p.x) : p.x, s === 1 ? Math.round(p.y) : p.y, _at.w * s, _at.h * s);
  }
  // The hover drawn into its picture. → false: too large for one, drawn on the canvas as the view stands
  function draw() {
    _at = null;
    const placed = _placed();
    const rl = _regionLayer(placed), ml = _markerLayer(placed);
    if (!rl && !ml) return true;
    const objA = mapObjectsAlpha();
    if (!rl && objA <= 0.02) return true;
    const ls = [rl, ml].filter(Boolean);
    const ax0 = Math.min(...ls.map(l => l.x)), ay0 = Math.min(...ls.map(l => l.y));
    const ax1 = Math.max(...ls.map(l => l.x + l.w)), ay1 = Math.max(...ls.map(l => l.y + l.h));
    const kx = imgDrawW / W, ky = imgDrawH / H;
    const near = [imgOffsetX + ax0 * kx, imgOffsetY + ay0 * ky, imgOffsetX + ax1 * kx, imgOffsetY + ay1 * ky];
    // its box in device px from the map image's corner, whole ones: the map's own px grid at any pan
    const s = mapDPR * mapZoom, X = Math.floor((near[0] - 2 - imgOffsetX) * s), Y = Math.floor((near[1] - 2 - imgOffsetY) * s);
    const w = Math.ceil((near[2] + 2 - imgOffsetX) * s) - X, h = Math.ceil((near[3] + 2 - imgOffsetY) * s) - Y, kept = w * h <= PIC_MAX;
    let to = _ctx;
    if (kept) {
      if (!_pic) { _pic = document.createElement('canvas'); _px = _pic.getContext('2d'); }
      if (_pic.width < w || _pic.height < h || _pic.width > w * 3 || _pic.height > h * 3) { _pic.width = w; _pic.height = h; }
      to = _px;
      to.setTransform(1, 0, 0, 1, 0, 0);
      to.clearRect(0, 0, _pic.width, _pic.height);
      _at = { x: imgOffsetX + X / s, y: imgOffsetY + Y / s, w, h, zoom: mapZoom };
    }
    to.save();
    if (kept) to.setTransform(s, 0, 0, s, -imgOffsetX * s - X, -imgOffsetY * s - Y);
    else to.setTransform(s, 0, 0, s, mapDPR * mapPanX, mapDPR * mapPanY);
    to.beginPath();
    to.rect(near[0] - 2, near[1] - 2, near[2] - near[0] + 4, near[3] - near[1] + 4);
    to.clip();                                                          // the redraws below stay to the hover's box
    if (rl) {
      II.mapTerrain.blit(to, rl.canvas, rl.x, rl.y);
      to.globalCompositeOperation = 'source-atop';
      to.globalAlpha = objA;
      if (II.mapLand) II.mapLand.drawUp(to);
      if (II.mapTowns) II.mapTowns.draw(to);
      if (II.mapWar) II.mapWar.draw(to);
      to.globalAlpha = 1;
      to.globalCompositeOperation = 'source-over';
    }
    if (ml && objA > 0.02) {
      to.globalAlpha = objA;
      II.mapTerrain.blit(to, ml.canvas, ml.x, ml.y);
      to.globalAlpha = 1;
    }
    to.globalCompositeOperation = 'source-atop';
    const real = window.mapCtx;
    window.mapCtx = to;
    try { _drawMapTop(near); } finally { window.mapCtx = real; }
    to.restore();
    return kept;
  }

  II.mapHover = Object.assign(II.mapHover || {}, {
    paint,
    // the territory layer's own marks this paint (map-territory.js): a region so marked shows no hover
    setMarked: ids => { _marked = ids; },
  });
})();
