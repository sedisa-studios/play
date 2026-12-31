// js/map-fx.js
// ─────────────────────────────────────────────────────────────────────────────
// map-fx.js — the campaign map's overlay canvas (#map-fx) and the living map's loop (campaign map
// v2: Phase 0 the canvas, Phase 6 the living map — docs/features/Implemented/campaign-map-v2.md). II.mapFx.
//
// The canvas sits over #mapcanvas, ignores the pointer, and draws in map space with the base's own
// transform from the same globals; every part is blitted with II.mapTerrain.blit, so it lands on
// the base's art px at any zoom, in the squares and the zoom's picture the map keeps too.
//
// live(feature) is the living map's switch, read by the still layers as they bake: Settings ›
// Graphics (localStorage ii_map_anim, on by default), not reduced motion, a canvas to draw on, a
// source loaded for the feature and its toggle on (the debug panel). While it holds, map-towns.js,
// map-war.js and map-hosts.js hand over their moving parts — a part that changes shape is left out
// of their bake (its px still taken) and drawn here every frame, its frame 0 their still — and the
// map-fx-*.js sources turn those lists into parts. Off, the still layers paint everything as before
// and this canvas is cleared.
//
// A part: { kind (1 recoloured in place, 2 added — nothing at frame 0, 3 cut out of the bake),
// box [x0, y0, x1, y1] (art px it may draw into), frame(t) (a key: unchanged → its last picture is
// reused), paint(put, t) (put(x, y, rgb, alpha) in art px) }. Each is painted into a small canvas
// of its box and blitted; the added extras (kind 2) only from EXTRAS_ZOOM up (faded in just below
// it). A part crossing the map (a march) has its own canvas size and origin(t), fractional, and is
// marked fast: the overlay then redraws every frame. z orders the parts (a change's old look under
// the rest, its dust over it); vector(ctx, t), if any, draws after it in map space (a name chip).
// A part marked batch (the sea's water tiles: a hundred in a view, each new every step) is painted
// with the others so marked into one picture of the view's art px, blitted once where the first of
// them stands in the z order: they share one clock (the first's frame key stands for all), one
// alpha, and lie together in the order, with no origin and no vector.
// afterPaint(), called by map-view.js after each base paint, draws in the same frame, so nothing
// the base leaves to the overlay is ever a frame behind it.
//
// The loop runs only while there are parts and redraws only when a step of the clock (STEPS a
// second), the view or the parts change; between steps, with nothing fast, it sleeps to the next
// (a wake() brings it at once). It pauses — keeping its last frame — while the tab is
// hidden, a battle has the screen, or something covers the map's middle (a modal, the title, a
// cutscene — not a nav panel), checked twice a second; a change of parts while paused is drawn once. It never calls
// drawMap(), and warns once if the base repaints more than 40×/s while it runs.
//
// Acceptance test (from the console):  II.mapFx.debugCrosshair('roma')  (a city name or a region
//   id; it returns the id it found) — the crosshair must sit on Roma's name chip at every pan and
//   zoom. II.mapFx.debugCrosshair(null) removes it.
// Loads after map.js, before the map-fx-*.js sources (index.html, mobile.html — not the headless
// sandboxes); resizeMap() (map-view.js) calls II.mapFx.resize().
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H;
  const STEPS = 12;                 // the idle motion's clock, steps a second; every frame while a
                                    // part crosses the map (a march: part.fast)
  const EXTRAS_ZOOM = 1.6 * MAP_ART_SCALE;          // smoke, sparks, crows… only from here up (an art px ~1 CSS px below)
  const EXTRAS_FADE = 0.15;         // …faded in over this much zoom below it, so a zoom doesn't pop them in
  const TITLE_EXTRAS_ZOOM = 1.6;    // …but from the title's zoom while the front door is up (front-door-camera.js TITLE_Z)
  const extrasFrom = () => (II.frontDoor && II.frontDoor.stage && II.frontDoor.stage() !== 'game' ? TITLE_EXTRAS_ZOOM : EXTRAS_ZOOM);
  const POLL_MS = 500;
  const FADES = ['idle', 'sea', 'caravans'];   // the sources whose parts come and go with the towns
  let _canvas = null;
  let _ctx = null;
  let _raf = 0;
  let _poll = 0;
  let _paused = false;
  let _lastKey = '';
  let _enabled = true;
  try { _enabled = localStorage.getItem('ii_map_anim') !== '0'; } catch (e) { /* storage off: on */ }
  const _off = {};                  // feature → true while off: Settings › Graphics (graphics.js), or the debug toggle
  if (II.graphics) II.graphics.layersOff().forEach(f => { _off[f] = true; });
  const _sources = [];              // { feature, rev(), build(), _rev, _parts }
  let _parts = [];
  let _partsRev = 0;
  let _fast = false;                // a part moving across the map: the fast clock
  let _crosshair = null;            // region id for the acceptance-test crosshair
  // Guard: the overlay must never cost a full map repaint. Repaints per second while the loop
  // runs are counted and a sustained rate is reported once.
  let _paintWindowStart = 0;
  let _paintsAtWindowStart = 0;
  let _warnedRepaints = false;
  const _REPAINT_WARN_PER_SEC = 40;

  function _ensureCanvas() {
    if (_canvas) return _canvas;
    const base = document.getElementById('mapcanvas');
    if (!base || !base.parentNode) return null;
    _canvas = document.createElement('canvas');
    _canvas.id = 'map-fx';
    _canvas.setAttribute('aria-hidden', 'true');
    const under = document.getElementById('map-hover') || base;     // over the hover's canvas
    under.parentNode.insertBefore(_canvas, under.nextSibling);
    _ctx = _canvas.getContext('2d');
    _size();
    return _canvas;
  }

  // Mirrors resizeMap(): the same capped-DPR backing store over the same CSS box.
  function _size() {
    const w = Math.max(1, Math.floor((window.mapW || 0) * (window.mapDPR || 1)));
    const h = Math.max(1, Math.floor((window.mapH || 0) * (window.mapDPR || 1)));
    if (_canvas.width !== w || _canvas.height !== h) {
      _canvas.width = w;
      _canvas.height = h;
    }
  }

  function resize() {
    if (!_canvas) return;
    _size();
    _lastKey = '';
    _wake();
  }

  const _reduced = () => !!(II.utils && II.utils.prefersReducedMotion && II.utils.prefersReducedMotion());

  // The living map's switch for a feature ('idle' …), as the still layers read it while they bake.
  function live(feature) {
    if (!_enabled || _reduced() || (feature && _off[feature])) return false;
    if (feature && !_sources.some(s => s.feature === feature)) return false;
    return !!_ensureCanvas();
  }

  // The switch, a toggle or reduced motion turned over: the still layers re-bake (their keys hold
  // live()), the overlay starts again.
  function _changed() {
    _lastKey = '';
    if (typeof markMarkersDirty === 'function') markMarkersDirty();
    if (typeof drawMap === 'function') drawMap();
    _wake();
  }

  function _clear() {
    if (!_ctx) return;
    _ctx.setTransform(1, 0, 0, 1, 0, 0);
    _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
  }

  // Off: nothing drawn, every source taken afresh when it's back on.
  function _drop() {
    _clear();
    for (const s of _sources) { s._rev = null; s._parts = []; if (s.off) s.off(); }
    _parts = []; _lastKey = '';
  }

  // The parts of every source whose revision moved (every source's tick runs first: one may hold
  // another's parts back). → true when anything changed.
  function _collect() {
    let changed = false;
    const now = performance.now();
    for (const s of _sources) if (s.tick && !_off[s.feature]) s.tick(now);
    if (_under3d()) return false;                                    // nothing of the overlay is drawn there
    for (const s of _sources) {
      if (_off[s.feature]) { if (s._parts.length) { s._parts = []; s._rev = null; changed = true; } continue; }
      const r = s.rev();
      if (r === s._rev) continue;
      s._rev = r;
      s._parts = s.build() || [];
      // The towns', the war's and the hosts' parts fade with them as the map zooms out to the
      // realms' names (II.map.objectsAlpha) — all but the selected host's (keep) — and so do the merchantmen and the
      // caravans between the towns (they stood on the map before the towns came: the user, 2026-12-25).
      if (FADES.includes(s.feature)) for (const p of s._parts) { p.fades = !p.keep; p.sails = s.feature !== 'idle'; }
      changed = true;
    }
    if (changed) {
      _parts = [].concat(...(_sources.map(s => s._parts)));
      // (the dark lifting off new land lies over all of them, but your own hosts on the march: map-fx-veil.js)
      const dark = _parts.some(p => p.veil), zOf = p => (dark && p.overVeil ? 9 : p.z || 0);
      _parts.sort((a, b) => zOf(a) - zOf(b));
      _partsRev++;
    }
    _fast = _parts.some(p => p.fast === true || (typeof p.fast === 'function' && p.fast(now / 1000)));
    return changed;
  }

  // The art px of the name chips the base shows, their outlines included, no margin. The chips are drawn on
  // the base, under this canvas, so no part paints there: the sea, the standards, the trophies run
  // under the names as they do in the still map (the user, 2026-10-25). Below the detail blend only
  // the selected or hovered town's chip shows (map.js). A red city's odds tag, under its chip, is
  // kept clear too (army-orders.js), and while they show, the realms' names (map-labels.js), drawn
  // over everything. Kept while the map's geometry, the towns' shapes, the explored set, the chips
  // shown, the odds and the names hold; _chipsRev counts its rebuilds.
  let _chips = null, _chipsKey = '', _chipsRev = 0;
  function _chipMask() {
    if (typeof _stableCityLabelAnchor !== 'function' || typeof _measureLabelChipForLayout !== 'function') return null;
    const vis = window._fogVisCache, all = mapDetailBlend() > 0.02;
    const hover = typeof _hoverRegionId !== 'undefined' ? _hoverRegionId : null;
    const AO = II.armyOrders;
    const names = II.map.countryNamesShown && II.map.countryNamesShown() ? II.map.countryNamePx() : null;
    const key = _regionPathGeomKeyNow() + '|' + II.mapTowns.shapeRev() + '|' + (window._fogEnabled ? (vis ? vis.size : -1) : 'all') + '|' +
      (all ? 'all' : G.selected + ',' + hover) + '|' + (AO ? AO.oddsKey() : '') + '|' + (names ? names.rev : '-');
    if (key === _chipsKey) return _chips;
    _chipsKey = key;
    _chipsRev++;
    if (!_chips) _chips = new Uint8Array(W * H); else _chips.fill(0);
    const sx = W / imgDrawW, sy = H / imgDrawH, o = cityLabelOutlineOut();
    // a box in map units, its outline round it → every art px it touches
    const clear = (l, t, r_, b) => {
      const x0 = Math.max(0, Math.floor((l - o - imgOffsetX) * sx)), x1 = Math.min(W - 1, Math.ceil((r_ + o - imgOffsetX) * sx) - 1);
      const y0 = Math.max(0, Math.floor((t - o - imgOffsetY) * sy)), y1 = Math.min(H - 1, Math.ceil((b + o - imgOffsetY) * sy) - 1);
      for (let y = y0; y <= y1; y++) _chips.fill(1, y * W + x0, y * W + x1 + 1);
    };
    for (const r of G.regions) {
      const od = AO && r ? AO.chipOdds(r.id) : null;
      if (!r || r.isSea || !_fogExplored(r.id) || !(all || r.id === G.selected || r.id === hover || od)) continue;
      const a = _stableCityLabelAnchor(r.id);
      if (!a) continue;
      const m = _measureLabelChipForLayout(mapCtx, r);
      clear(a.x - m.chipW / 2, a.y - m.chipH / 2, a.x + m.chipW / 2, a.y + m.chipH / 2);
      if (od && typeof _measureOddsTagForLayout === 'function') {
        const t = _measureOddsTagForLayout(mapCtx, r, od.text);
        clear(a.x - t.w / 2, a.y + t.top, a.x + t.w / 2, a.y + t.top + t.h);
      }
    }
    if (names) for (let j = 0; j < names.px.length; j++) _chips[names.px[j]] = 1;
    return _chips;
  }

  // The art px of the hosts, fleets and waiting generals the map shows (II.mapHosts.drawn), 1 px round: no part paints
  // there — the surf, the merchantmen, the gulls, the smoke run behind a standard hanging over the water as behind
  // the men — but their own (overHosts: a standard's fold, the selected ring's pulse, a fleet on the swell, a march).
  // Kept while the drawn markers hold; _hostsRev counts its rebuilds.
  let _hostPx = null, _hostKey = null, _hostsRev = 0, _hostBoxes = [];
  function _hostMask() {
    // (fading out as the map zooms out, the hosts let the overlay over them from half way; the selected and a battle's
    // ringed stay at full strength: kept off)
    const MH = II.mapHosts, shown = !II.map.objectsAlpha || II.map.objectsAlpha() > 0.5;
    const key = MH && MH.drawnRev ? MH.drawnRev() + '|' + shown : null;
    if (key == null) return null;
    if (key === _hostKey) return _hostPx;
    _hostKey = key;
    _hostsRev++;
    if (!_hostPx) _hostPx = new Uint8Array(W * H);
    for (const b of _hostBoxes) for (let y = b[1]; y <= b[3]; y++) _hostPx.fill(0, y * W + b[0], y * W + b[2] + 1);   // the last ones only
    _hostBoxes = [];
    for (const d of MH.drawn()) {
      if (!shown && !d.keep && !d.full) continue;
      const sp = d.sp, x0 = Math.round(d.x0), y0 = Math.round(d.y0);
      // [x0, y0, x1, y1, its feet's row]
      _hostBoxes.push([Math.max(0, x0 - 1), Math.max(0, y0 - 1), Math.min(W - 1, x0 + sp.w), Math.min(H - 1, y0 + sp.h), y0 + sp.ay]);
      for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
        if (!sp.data[(y * sp.w + x) * 4 + 3]) continue;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const X = x0 + x + i, Y = y0 + y + j;
          if (X >= 0 && Y >= 0 && X < W && Y < H) _hostPx[Y * W + X] = 1;
        }
      }
    }
    return _hostPx;
  }
  const _masksRev = () => _chipsRev + ':' + _hostsRev;

  // A part painted into its own small canvas (only when its frame key or the chips moved; the
  // canvas made with its first px — most of the sea's parts are idle most of the time). A part that
  // moves across the map (origin(t): its canvas's top-left, art px, fractional — smooth to the
  // device px) paints into a canvas of its own size [w, h] in its own coordinates; box is then the
  // ground it may cross. Nothing lands on a chip (cm), but for a part that draws chips of its own
  // over it (vector: a change's old look).
  function _paintPart(p, t, cm, hm, mr) {
    const fk = p.frame ? p.frame(t) : 0;
    if (p._img && fk === p._fk && p._cm === mr) return;
    const b = p.origin ? [0, 0, p.size[0] - 1, p.size[1] - 1] : p.box, w = b[2] - b[0] + 1, h = b[3] - b[1] + 1;
    if (!p._img) p._img = _ctx.createImageData(w, h);
    const d = p._img.data;
    d.fill(0);
    let blank = true;
    if (p.vector) cm = null;
    // a host's own part over the hosts — but a march (p.feet) behind those standing lower on the map than its feet
    let front = null;
    if (p.overHosts) {
      if (p.feet && hm) { const fy = p.feet(t); front = _hostBoxes.filter(b => b[4] > fy); if (!front.length) front = null; }
      hm = null;
    }
    const o = (cm || hm || front) && p.origin ? p.origin(t) : null, ox = o ? Math.round(o[0]) : 0, oy = o ? Math.round(o[1]) : 0;
    const L = b[0], T = b[1], masked = !!(cm || hm || front);
    p.paint((x, y, c, a) => {
      const px = x - L, py = y - T;
      if (px < 0 || py < 0 || px >= w || py >= h) return;
      const o = (py * w + px) * 4;
      if (o !== Math.floor(o)) return;                              // between two px (a wake's sides): it shows nowhere, and a write there is thirty times as slow
      if (masked) {
        const X = x + ox, Y = y + oy;
        if (X >= 0 && Y >= 0 && X < W && Y < H) {
          if ((cm && cm[Y * W + X]) || (hm && hm[Y * W + X])) return;
          if (front && _hostPx[Y * W + X] && front.some(b => X >= b[0] && X <= b[2] && Y >= b[1] && Y <= b[3])) return;
        }
      }
      a = a == null ? 1 : (a < 0 ? 0 : (a > 1 ? 1 : a));
      if (!a) return;
      const A = d[o + 3] / 255, out = a + A * (1 - a), was = A * (1 - a);
      d[o] = (c[0] * a + d[o] * was) / out;
      d[o + 1] = (c[1] * a + d[o + 1] * was) / out;
      d[o + 2] = (c[2] * a + d[o + 2] * was) / out;
      d[o + 3] = out * 255;
      blank = false;
    }, t);
    p._blank = blank;                 // nothing to show this frame (a fold between its runs …)
    if (!blank) {
      if (!p._c) { p._c = document.createElement('canvas'); p._c.width = w; p._c.height = h; }
      p._c.getContext('2d').putImageData(p._img, 0, 0);
    }
    p._fk = fk;
    p._cm = mr;
  }

  // The batch parts painted together (see the header) into one buffer over the art px in view, and
  // a margin snapped to BATCH_GRID px so a drag reuses it until the clock steps: each part's px as
  // _paintPart takes them (inside its box, off the chips), over the ones before it. Kept while the
  // step, the parts and the chips hold and it covers the view; while the map moves it is painted BATCH_ROOM of the view
  // larger each way, so a zoom or a swipe goes on in it till the clock's next step (each frame of a pinch had painted all of
  // it anew: nine tenths of the frame, 2026-12-25). → its top-left, or null with nothing to show.
  const BATCH_GRID = 32, BATCH_ROOM = 0.3;
  let _bImg = null, _bCv = null, _bKey = '', _bShown = false, _bBox = null;
  let _bRun = null, _bRunKey = '';                       // the parts' painter together (part.together) for a box, the parts and the masks
  const _batchBox = (ax0, ay0, ax1, ay1) => {
    const g = BATCH_GRID, bx0 = Math.max(0, Math.floor(ax0 / g) * g - 2), by0 = Math.max(0, Math.floor(ay0 / g) * g - 2);
    return [bx0, by0, Math.min(W - 1, Math.ceil(ax1 / g) * g + 2), Math.min(H - 1, Math.ceil(ay1 / g) * g + 2)];
  };
  // first: any of them (one clock for all); shown(p): not faded out; view: the art px in view [x0, y0, x1, y1]
  function _paintBatch(first, shown, t, cm, view, hm) {
    const need = _batchBox(...view), key = (first.frame ? first.frame(t) : 0) + '|' + (shown(first) ? 1 : 0) + '|' + _partsRev + '|' + _masksRev(), h = _bBox;
    if (key === _bKey && h && h[0] <= need[0] && h[1] <= need[1] && h[2] >= need[2] && h[3] >= need[3]) return _bShown ? [h[0], h[1]] : null;
    const rx = II.map.cameraMoving() ? (view[2] - view[0]) * BATCH_ROOM : 0, ry = rx ? (view[3] - view[1]) * BATCH_ROOM : 0;
    const bb = rx ? _batchBox(view[0] - rx, view[1] - ry, view[2] + rx, view[3] + ry) : need;
    const bx0 = bb[0], by0 = bb[1], bw = bb[2] - bx0 + 1, bh = bb[3] - by0 + 1;
    if (bw <= 0 || bh <= 0) return null;
    const rk = first.together ? bb.join() + '|' + (shown(first) ? 1 : 0) + '|' + _partsRev + '|' + _masksRev() + '|' + (first.keep ? first.keep() : '') : '';
    if (!rk || rk !== _bRunKey) {
      const list = _parts.filter(q => q.batch && shown(q) && q.box[2] >= bb[0] && q.box[0] <= bb[2] && q.box[3] >= bb[1] && q.box[1] <= bb[3]);
      _bRun = list.length ? (first.together ? first.together(list, bx0, by0, bw, bh, cm, hm, _masksRev()) : (t, d, put, to) => { for (const p of list) { to(p.box); p.paint(put, t); } return false; }) : null;
      _bRunKey = rk;
    }
    if (!_bRun) return null;
    _bKey = key; _bBox = bb;
    if (!_bImg || _bImg.width !== bw || _bImg.height !== bh) _bImg = _ctx.createImageData(bw, bh);
    const d = _bImg.data;
    d.fill(0);
    let blank = true, box = null;
    const put = (x, y, c, a) => {
      if (x < box[0] || y < box[1] || x > box[2] || y > box[3]) return;
      if (x >= 0 && y >= 0 && x < W && y < H && ((cm && cm[y * W + x]) || (hm && hm[y * W + x]))) return;
      x -= bx0; y -= by0;
      if (x < 0 || y < 0 || x >= bw || y >= bh) return;
      a = a == null ? 1 : (a < 0 ? 0 : (a > 1 ? 1 : a));
      if (!a) return;
      const o = (y * bw + x) * 4, A = d[o + 3] / 255, out = a + A * (1 - a);
      for (let k = 0; k < 3; k++) d[o + k] = (c[k] * a + d[o + k] * A * (1 - a)) / out;
      d[o + 3] = out * 255;
      blank = false;
    };
    if (_bRun(t, d, put, b => { box = b; })) blank = false;
    _bShown = !blank;
    if (blank) return null;
    if (!_bCv) _bCv = document.createElement('canvas');
    if (_bCv.width !== bw || _bCv.height !== bh) { _bCv.width = bw; _bCv.height = bh; }
    _bCv.getContext('2d').putImageData(_bImg, 0, 0);
    return [bx0, by0];
  }

  let _seen = [], _seenKey = '';
  function _draw(t) {
    _clear();
    if (!window.imgDrawW) return;
    const dpr = window.mapDPR || 1;
    _ctx.setTransform(dpr * mapZoom, 0, 0, dpr * mapZoom, dpr * mapPanX, dpr * mapPanY);
    // the art px in view
    const sx = W / imgDrawW, sy = H / imgDrawH;
    const ax0 = (-mapPanX / mapZoom - imgOffsetX) * sx, ax1 = ((mapW - mapPanX) / mapZoom - imgOffsetX) * sx;
    const ay0 = (-mapPanY / mapZoom - imgOffsetY) * sy, ay1 = ((mapH - mapPanY) / mapZoom - imgOffsetY) * sy;
    const extras = Math.min(1, Math.max(0, (mapZoom - extrasFrom()) / EXTRAS_FADE + 1)), cm = _still ? _chips : _chipMask(), hm = _still ? _hostPx : _hostMask();
    // (the title has no towns, and its ships sail all the same)
    const door = !!(II.frontDoor && II.frontDoor.stage && II.frontDoor.stage() !== 'game'), towns = II.map.objectsAlpha ? II.map.objectsAlpha() : 1;
    const fadeOf = p => (p.fades && !(door && p.sails) ? towns : 1);
    const shows = p => {
      const b = p.box;
      if (b[2] < ax0 || b[0] > ax1 || b[3] < ay0 || b[1] > ay1) return false;
      if (p.kind === 2 && extras <= 0.02) return false;
      return fadeOf(p) > 0.02;
    };
    // which of the parts show, kept while the view and the parts do (1,300 of them, a tenth in view, gone through at every step)
    const sk = _view() + '|' + _partsRev + '|' + (extras > 0.02) + '|' + (towns > 0.02) + '|' + door;
    if (sk !== _seenKey) { _seenKey = sk; _seen = _parts.filter(shows); }
    const mr = _masksRev();
    let batched = false;
    for (const p of _seen) {
      if (p.batch) {
        if (batched) continue;
        batched = true;
        const at = _paintBatch(p, q => !(q.kind === 2 && extras <= 0.02) && fadeOf(q) > 0.02, t, cm, [ax0, ay0, ax1, ay1], hm);
        if (!at) continue;
        _ctx.globalAlpha = fadeOf(p) * (p.kind === 2 ? extras : 1);
        II.mapTerrain.blit(_ctx, _bCv, at[0], at[1]);
        _ctx.globalAlpha = 1;
        continue;
      }
      if (p.draw) { p.draw(_ctx, t); continue; }                    // (it lays its own picture)
      const b = p.box;
      _paintPart(p, t, cm, hm, mr);
      if (p._blank) continue;
      const o = p.origin ? p.origin(t) : b;
      _ctx.globalAlpha = fadeOf(p) * (p.kind === 2 ? extras : 1);
      II.mapTerrain.blit(_ctx, p._c, o[0], o[1]);
      _ctx.globalAlpha = 1;
      if (p.vector) p.vector(_ctx, t);
    }
    if (_crosshair != null) _drawCrosshair();
  }

  // The 3D map up over this canvas (PC, map3d-view.js): it lies unseen there — the sources go on (the 3D map reads
  // their marches, changes, caravans and ships), but nothing is painted
  const _under3d = () => !!(II.map3d && II.map3d.inUse && II.map3d.inUse());
  // anything for the loop to do: parts to draw — or, under the 3D map (no parts built), a source's time still running
  // (busy: the changes on the way, map-fx-changes.js), the loop going on as it would for their parts
  const _alive = () => !!_parts.length || _crosshair != null || (_under3d() && _sources.some(s => s.busy && !_off[s.feature] && s.busy()));
  function _tick(now) {
    _raf = 0;
    if (!_ensureCanvas()) return;
    if (!_enabled || _reduced()) { _drop(); return; }                   // off: cleared, no loop
    if (!_still) _collect();
    if (!_alive()) { _clear(); _lastKey = ''; return; }
    if (_paused || _held || _zoomOn) return;                            // the poll wakes it; a zoom's end (afterPaint)
    if (now < _rest && !_fast) { _next(now); return; }
    _checkRepaintRate(now, _view());
    const key = _frameKey(now);
    if (key !== _lastKey) { _lastKey = key; if (!_under3d()) _draw(now / 1000); }
    _next(now);
  }
  // The next tick: the next frame while a part crosses the map; else asleep to the clock's next step,
  // then the first frame on it — not a frame's work 60–120 times a second for 12 steps.
  let _sleep = 0;
  function _next(now) {
    if (_fast) { _raf = requestAnimationFrame(_tick); return; }
    const ms = (Math.floor(now / 1000 * STEPS) + 1) * 1000 / STEPS - performance.now();
    _sleep = setTimeout(() => { _sleep = 0; if (!_raf && !_paused) _raf = requestAnimationFrame(_tick); }, Math.max(0, ms));
  }
  function _stop() {
    if (_raf) { cancelAnimationFrame(_raf); _raf = 0; }
    if (_sleep) { clearTimeout(_sleep); _sleep = 0; }
  }
  const _view = () => mapZoom + '|' + mapPanX + '|' + mapPanY + '|' + _canvas.width + '|' + _canvas.height;
  // What a frame shows: a step of the clock (every frame while something crosses the map), the
  // view, the parts.
  const _frameKey = now => (_fast ? now : Math.floor(now / 1000 * STEPS)) + '|' + _view() + '|' + _partsRev;

  // A zoom's frame (map-view.js): the base is the picture the zoom began on, stretched, and so is this, laid on the same place
  // (x, y, w, h, CSS px), its motion held till the zoom ends and the base is painted (afterPaint). Painted live for a view that
  // changes size every frame it was nine tenths of a pinch's work (2026-12-25).
  let _zoomPic = null, _zoomOn = false;
  function zoomFrame(x, y, w, h) {
    if (!_canvas || !_enabled || _held || _reduced() || _under3d()) return;
    if (!_zoomOn) {
      _zoomOn = true;
      if (!_zoomPic) _zoomPic = document.createElement('canvas');
      if (_zoomPic.width !== _canvas.width || _zoomPic.height !== _canvas.height) { _zoomPic.width = _canvas.width; _zoomPic.height = _canvas.height; }
      const c = _zoomPic.getContext('2d');
      c.clearRect(0, 0, _zoomPic.width, _zoomPic.height);
      c.drawImage(_canvas, 0, 0);
    }
    const d = window.mapDPR || 1;
    _clear();
    _ctx.imageSmoothingEnabled = true;
    _ctx.imageSmoothingQuality = 'low';
    _ctx.drawImage(_zoomPic, x * d, y * d, w * d, h * d);
    _lastKey = '';
  }

  // The base just painted (map-view.js, after each of its paints): draw now, in the same frame, so
  // a part cut out of the base, a march setting off or the view moving never shows a frame behind.
  function afterPaint() {
    _zoomOn = false;
    if (!_canvas || !_enabled || _held || _still || _reduced()) return;
    for (const s of _sources) if (s.afterPaint && !_off[s.feature]) s.afterPaint();
    _collect();
    if (!_parts.length && _crosshair == null) { if (_lastKey) { _clear(); _lastKey = ''; } return; }
    const now = performance.now();
    _lastKey = _frameKey(now);
    if (!_under3d()) _draw(now / 1000);
    _wake();
  }

  // What the next afterPaint() reads and works out, ahead of it, nothing drawn (map.js _LAY_STEPS). → true: there is more.
  function ahead() {
    if (!_canvas || !_enabled || _reduced() || _under3d()) return false;
    let more = false;
    for (const s of _sources) if (s.ahead && !_off[s.feature] && s.ahead()) more = true;
    return more;
  }

  // Does something cover the map's middle (a modal, the title, a cutscene, a battle)? The AI
  // replay's layer doesn't: it is see-through (it only stops the clicks), its card at the side;
  // nor does a pop-up waiting for the map to play a change (.map-fx-waiting — unseen, the same).
  const SEE_THROUGH = '#maparea, #ai-replay-overlay, .map-fx-waiting';
  // A nav panel (Missions, Diplomacy, the Realm, Politics, Events) leaves the map in view around it, and a card that
  // wants an answer leaves it to be looked over (dialogs-move.js):
  // the idle motion goes on under it, but a march or a change still waits for it to close.
  const UNDER_PANEL = SEE_THROUGH + ', .ii-modal:not(.ii-modal--dialog), #eventscreen, #settlement-modal, #pol-overlay';
  function _covered(seeThrough) {
    const mc = window.mapCanvas;
    if (!mc) return true;
    const r = mc.getBoundingClientRect();
    if (!r.width || !r.height) return true;
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !el || !(el === mc || (el.closest && el.closest(seeThrough)));
  }
  // A nav panel or a card that leaves next to nothing of the map in view (at nine places of it, two or fewer): what moves there
  // is seen by no one. (A phone's Diplomacy, the Realm; a card dragged aside sets it going again.)
  const PLACES = [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.8], [0.5, 0.2], [0.15, 0.8], [0.85, 0.8], [0.15, 0.2], [0.85, 0.2]];
  function _hidden() {
    const mc = window.mapCanvas, r = mc && mc.getBoundingClientRect();
    if (!r || !r.width) return false;
    let seen = 0, over = 0;                                       // (the corners first: it is mostly settled after three)
    for (const [x, y] of PLACES) {
      const el = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
      if (el === mc || (el && el.closest && el.closest(SEE_THROUGH))) seen++; else over++;
      if (seen > 2) return false;
      if (over > 6) return true;
    }
    return true;
  }
  // Is the map in view right now (not the poll's last word)? A march or a change waits for it, so
  // nothing plays behind a battle, a modal or a nav panel.
  const showing = () => !!_canvas && !document.hidden && !document.body.classList.contains('battle-fullscreen') && !_covered(SEE_THROUGH);

  // Held: nothing painted and no source read, while the world under it is changed out of sight (front-door.js).
  let _held = false;
  function hold(on) { _held = !!on; if (_held) _stop(); else _wake(); }

  // Still: what was last read goes on moving — the sea, the smoke, the ships — and nothing is read, while the game under it
  // is worked out or the map laid out for it (endturn-pieces.js, map-view.js _mapInSteps).
  let _rest = 0;
  /** No step for ms: a panel is opening (city-dock.js); a march goes on. */
  function rest(ms) { _rest = performance.now() + ms; }
  let _still = false;
  function still(on) { _still = !!on; if (!_still) _wake(); }

  function _pollTick() {
    if (_held || _zoomOn || _still) return;
    const was = _paused;
    _paused = _shut();
    if (_paused) {
      _stop();
      if (_enabled && !_reduced() && _collect() && !_under3d()) _draw(performance.now() / 1000);   // keep the frame true to the map
      return;
    }
    if (was || (!_raf && !_sleep)) _wake();
    if (!_enabled || _reduced() || !_alive()) { clearInterval(_poll); _poll = 0; }
  }

  // Is what moves on the map to stand still: the page hidden, a battle on the screen, or the map covered?
  const _shut = () => document.hidden || document.body.classList.contains('battle-fullscreen') || _covered(UNDER_PANEL) || _hidden();
  // A panel comes or goes at a touch, a key or the game's own word (nav-input.js): looked at in the very frames after it, before
  // each is drawn, so the map stops as the panel comes up and is moving in the first frame it is in view again. (By the poll
  // alone it ran on beside an open panel for up to half a second, and stood still as long after one shut: the user, 2026-12-25.)
  const LOOK_AT = [1, 2, 4, 9, 18];            // (the frames after it: a panel that fades takes a few)
  let _looking = 0, _lookN = 0;
  function look() {
    _lookN = 0;
    if (!_looking) _looking = requestAnimationFrame(_lookFrame);
  }
  function _lookFrame(now) {
    _looking = 0;
    if (LOOK_AT.includes(++_lookN)) _seeNow(now);
    if (_lookN < LOOK_AT[LOOK_AT.length - 1]) _looking = requestAnimationFrame(_lookFrame);
  }
  function _seeNow(now) {
    if (!_canvas || _held || _zoomOn || _still || !_enabled) return;
    const p = _shut();
    if (p === _paused) return;
    _paused = p;
    _stop();
    if (!p) { _rest = 0; _lastKey = ''; _tick(now); }
  }
  ['click', 'keydown'].forEach(t => window.addEventListener(t, look, { capture: true, passive: true }));

  // Something may have something to draw: start the loop (sources call this when their list moves).
  function _wake() {
    if (!_ensureCanvas()) return;
    if (!_poll) _poll = setInterval(_pollTick, POLL_MS);
    if (_raf || _paused || _held) return;
    if (_sleep) { clearTimeout(_sleep); _sleep = 0; }
    _paintWindowStart = 0;
    _raf = requestAnimationFrame(_tick);
  }

  // Counted only while the view holds still (a pan or a zoom repaints the base by itself).
  let _paintWindowView = '';
  function _checkRepaintRate(now, view) {
    if (_warnedRepaints || !(II.map && II.map.corePaints)) return;
    if (!_paintWindowStart || view !== _paintWindowView) { _paintWindowStart = now; _paintWindowView = view; _paintsAtWindowStart = II.map.corePaints(); return; }
    if (now - _paintWindowStart < 1000) return;
    const perSec = (II.map.corePaints() - _paintsAtWindowStart) * 1000 / (now - _paintWindowStart);
    if (perSec > _REPAINT_WARN_PER_SEC) {
      _warnedRepaints = true;
      console.warn('map-fx: the base map repainted ' + Math.round(perSec) + '×/s while the overlay loop ran — overlay effects must never force full repaints.');
    }
    _paintWindowStart = now;
    _paintsAtWindowStart = II.map.corePaints();
  }

  // Acceptance test: a crosshair on the region's name chip (the chip is drawn at this anchor in
  // map space, with no depth lift).
  function _drawCrosshair() {
    const region = typeof R === 'function' ? R(_crosshair) : null;
    if (!region) return;
    const p = (typeof _stableCityLabelAnchor === 'function' && _stableCityLabelAnchor(_crosshair)) || nodeXY(region);
    const arm = 14 / mapZoom, lw = 1.5 / mapZoom;
    _ctx.lineWidth = lw * 3;
    _ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    _strokeCross(p.x, p.y, arm);
    _ctx.lineWidth = lw;
    _ctx.strokeStyle = '#ff3cf0';
    _strokeCross(p.x, p.y, arm);
  }

  function _strokeCross(x, y, arm) {
    _ctx.beginPath();
    _ctx.moveTo(x - arm, y); _ctx.lineTo(x + arm, y);
    _ctx.moveTo(x, y - arm); _ctx.lineTo(x, y + arm);
    _ctx.arc(x, y, arm * 0.45, 0, Math.PI * 2);
    _ctx.stroke();
  }

  // The player's switch (Settings › Graphics), kept in this browser.
  function setEnabled(on) {
    _enabled = !!on;
    try { localStorage.setItem('ii_map_anim', _enabled ? '1' : '0'); } catch (e) { /* not kept */ }
    if (!_enabled) _drop();
    _changed();
  }

  // A feature's toggle (graphics.js, which keeps it; the debug panel, not kept).
  function setFeature(feature, on) {
    _off[feature] = !on;
    if (!on) for (const s of _sources) if (s.feature === feature && s.off) s.off();
    _changed();
  }

  // A source of parts for a feature: rev() changes whenever build() would return other parts;
  // tick(now), if it has one, runs first on each tick of the loop (performance.now() ms): every frame
  // while a part moves fast, else each step of the clock and each wake(); off(), if it has
  // one, when its feature stops being live (it starts afresh when it's back).
  function addSource(src) {
    _sources.push(Object.assign({ _rev: null, _parts: [] }, src));
  }

  // Takes a region id ('roma_cap') or a city name ('Roma', any case).
  function debugCrosshair(regionId) {
    _crosshair = null;
    if (regionId != null) {
      const key = String(regionId);
      const lower = key.toLowerCase();
      const byName = G.regions.find(r => String(r.name || '').toLowerCase() === lower);
      _crosshair = G.regions.some(r => r.id === key) ? key : (byName ? byName.id : null);
      if (_crosshair == null) console.warn('map-fx: no region with id or name "' + key + '"');
    }
    _lastKey = '';
    if (_crosshair == null) _clear();
    _wake();
    return _crosshair;
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) _wake(); });
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.addEventListener) mq.addEventListener('change', () => { if (_reduced()) _drop(); _changed(); });
  }

  II.mapFx = Object.assign(II.mapFx || {}, {
    hold,
    still,
    rest,
    look,
    live,
    wake: _wake,
    afterPaint,
    ahead,
    zoomFrame,
    addSource,
    setEnabled,
    isEnabled: () => _enabled,
    setFeature,
    featureOn: f => !_off[f],
    showing,
    features: () => [...new Set(_sources.map(s => s.feature))],
    resize,
    debugCrosshair,
    parts: () => _parts.length,
  });
})();

;
// js/map-fx-idle.js
// ─────────────────────────────────────────────────────────────────────────────
// map-fx-idle.js — the living map at rest (campaign map v2 Phase 6, step 1; the agreed looks are
// round 1 of docs/mockups/campaign-map-v2/phase6-mockups/). A source of parts for II.mapFx,
// feature 'idle', built from what the still layers hand over while it is live —
// II.mapTowns.live(), II.mapWar.live(), II.mapHosts.drawn():
//   • towns: a capital's flag, its fly end lifting and falling; chimney smoke over the cities
//     (tier 4 and up); a dark plume and a roof fire over a town of yours in revolt;
//   • sieges: the onager's 4-s cycle (the stone flies on and lands in chips and dust, the arm is
//     wound down and loaded, then whipped up), the smoke over a crumbling wall boiling and drifting
//     off, the tower's hides stirring, a camp fire, a breach's fire flickering and throwing sparks;
//   • a blockade's picket: its three small boats rowing their loop off the port;
//   • an envoy: the legatus lifting his staff every 4 s, the vexillum rippling;
//   • an agent: the cloaked figure glancing over its shoulder every 5 s;
//   • every standing host's standard rippling, the selected host's ring pulsing; the fleets riding
//     the swell, a shade crossing their sails;
//   • war: a glint on a trophy, crows over a fresh field, the wrecks bobbing and their foam coming
//     and going, a siege line's dashes marching toward the city.
// The parts that change shape (kind 3) are cut out of the still layers' bake; their frame 0 is
// the still they replace. Each part gets its own phase from its place, so nothing moves in step.
// Loads after map-fx.js (index.html, mobile.html); top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W;
  const hash = (...a) => { let h = 2166136261; for (const v of a) { h = Math.imul(h ^ ((v * 73856093) | 0), 16777619); h ^= h >>> 15; } return ((h >>> 0) % 100003) / 100003; };
  const shade = (c, k) => c.map(v => Math.max(0, Math.min(255, Math.round(v * k))));
  const same = (d, o, c) => d[o] === c[0] && d[o + 1] === c[1] && d[o + 2] === c[2];
  const DUST = [[226, 210, 172], [200, 180, 140], [168, 146, 108]], FOAM = [236, 242, 244], CREAM = [244, 234, 208];
  const FIRE = [[255, 214, 80], [240, 128, 32], [216, 92, 28], [255, 240, 150]];
  const SMOKE_LIGHT = [[[214, 210, 204], 0.9], [[192, 188, 182], 0.75], [[172, 168, 162], 0.55], [[156, 152, 148], 0.3]];
  const SMOKE_GREY = [[[200, 194, 186], 0.9], [[170, 164, 156], 0.75], [[148, 142, 134], 0.55], [[132, 126, 120], 0.3]];
  const SMOKE_DARK = [[[96, 88, 80], 0.95], [[80, 74, 68], 0.8], [[66, 62, 58], 0.6], [[58, 54, 52], 0.35]];
  const STEP = t => Math.floor(t * 12);

  // paint(put, t, still): still → the part's frame-0 pose, the still it replaces (the parts that
  // only add to the still, kinds 1 and 2, then paint nothing)
  const part = (kind, what, box, frame, paint) => ({ kind, what, box, frame, paint: kind === 3 ? paint : (put, t, still) => { if (!still) paint(put, t); } });
  function bbox(px) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of px) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    return [x0, y0, x1, y1];
  }
  const grow = (b, n) => [b[0] - n, b[1] - n, b[2] + n, b[3] + n];
  // A glyph's px and its ink ring, the rows anchored at their bottom middle (map-towns.js glyph).
  function glyphPx(rows, cols, x, y) {
    const INKC = II.mapTowns.INKC, w = rows[0].length, h = rows.length, x0 = x - (w >> 1), y0 = y - h + 1, out = [];
    const on = (i, j) => j >= 0 && i >= 0 && j < h && i < w && rows[j][i] !== '.';
    for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
      if (on(i, j)) out.push([x0 + i, y0 + j, cols[rows[j][i]]]);
      else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) out.push([x0 + i, y0 + j, INKC]);
    }
    return out;
  }
  // A sprite's opaque px ({ w, h, data }) with its top-left at (x0, y0): [x, y, rgb, alpha].
  function spritePx(sp, x0, y0) {
    const out = [];
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
      const o = (y * sp.w + x) * 4;
      if (sp.data[o + 3]) out.push([x0 + x, y0 + y, [sp.data[o], sp.data[o + 1], sp.data[o + 2]], sp.data[o + 3] / 255]);
    }
    return out;
  }
  const flipRows = rows => rows.map(r => [...r].reverse().join(''));

  // A plume of 1-px puffs from (x0, y0): one born every `every` s, rising a px every `rise` s,
  // drifting east a px every `drift` s through cols ([rgb, alpha]) over its life; from `wide` s
  // a second px beside it, from `wider` one above.
  function plume(x0, y0, o) {
    const up = Math.ceil(o.life / o.rise) + 2, east = Math.ceil(o.life / o.drift) + 3;
    return part(2, 'smoke', [x0 - 1, y0 - up, x0 + east, y0 + 1], STEP, (put, t) => {
      const first = Math.floor((t - o.life) / o.every) + 1, last = Math.floor(t / o.every);
      for (let b = first; b <= last; b++) {
        const age = t - b * o.every;
        if (age < 0 || age >= o.life) continue;
        const sway = hash(((b % 64) + 64) % 64, x0, y0) < 0.5 ? 0 : 1;
        const x = x0 + Math.floor((age + sway * o.drift * 0.5) / o.drift), y = y0 - Math.floor(age / o.rise);
        const [c, a] = o.cols[Math.min(o.cols.length - 1, Math.floor(age / o.life * o.cols.length))];
        put(x, y, c, a);
        if (o.wide != null && age >= o.wide) put(x + 1, y, c, a * 0.75);
        if (o.wider != null && age >= o.wider) put(x, y - 1, c, a * 0.6);
      }
    });
  }

  // ── towns ──────────────────────────────────────────────────────────────────
  // The capital's flag (cut out): the frames' px that differ from the town without its flag.
  function flagPart(t) {
    const sp = t.sprite, L = sp.look, bare = sp.bare, bx0 = t.x - bare.ax, by0 = t.y - bare.ay, frames = [];
    for (let f = 0; f < II.mapTowns.FLAG_FRAMES; f++) {
      const s = f ? II.mapTowns._sprite(L.style, L.tier, L.fort, L.flag, f) : sp, x0 = t.x - s.ax, y0 = t.y - s.ay, px = [];
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
        const a = (y * s.w + x) * 4;
        if (!s.data[a + 3]) continue;
        const bx = x0 + x - bx0, by = y0 + y - by0, b = (by * bare.w + bx) * 4, c = [s.data[a], s.data[a + 1], s.data[a + 2]];
        if (bx >= 0 && by >= 0 && bx < bare.w && by < bare.h && bare.data[b + 3] && same(bare.data, b, c)) continue;
        px.push([x0 + x, y0 + y, c]);
      }
      frames.push(px);
    }
    const ph = Math.floor(hash(t.x, t.y) * 4), f = tt => (Math.floor(tt * 5) + ph) % frames.length;
    return part(3, 'flag', bbox([].concat(...frames)), f, (put, tt, still) => { for (const [x, y, c] of frames[still ? 0 : f(tt)]) put(x, y, c); });
  }
  function townParts(t, out) {
    const sp = t.sprite, look = sp.look;
    if (sp.bare) out.push(flagPart(t));
    const s = sp.bare || sp, x0 = t.x - s.ax, y0 = t.y - s.ay;
    const topOf = col => { for (let y = 0; y < s.h; y++) if (s.data[(y * s.w + col) * 4 + 3]) return y; return s.h; };
    if (look.tier >= 4 && !(t.siege && t.siege.p >= 60)) {           // chimney smoke over the cities
      const cols = look.tier >= 5 ? [Math.round(s.w * 0.2), Math.round(s.w * 0.8)] : [Math.round(s.w * 0.25)];
      cols.forEach(c => out.push(plume(x0 + c, y0 + topOf(c) - 1, { every: 0.5, life: 2.5, rise: 0.3, drift: 0.9, cols: SMOKE_LIGHT, wide: 1.2 })));
    }
    if (t.revolt) {                                                   // in revolt: a dark plume, fire on a roof
      const c = Math.round(s.w * 0.55), fx = x0 + c, fy = y0 + topOf(c);
      out.push(plume(fx, fy - 1, { every: 0.2, life: 3.2, rise: 0.22, drift: 0.55, cols: SMOKE_DARK, wide: 0.4, wider: 1.2 }));
      out.push(part(2, 'revolt fire', [fx - 1, fy - 1, fx, fy], STEP, (put, tt) => {
        const k = Math.floor(tt * 8);
        put(fx, fy, FIRE[Math.floor(hash(k, fx) * 3)]);
        if (hash(k, fy) < 0.5) put(fx - 1, fy, FIRE[1], 0.9);
        if (hash(k, 7) < 0.3) put(fx, fy - 1, FIRE[0], 0.8);
      }));
    }
  }

  // ── sieges ─────────────────────────────────────────────────────────────────
  // The tower's hides: a fold of light runs across them every 3 s.
  function towerPart(L) {
    const w = L.rows[0].length, x0 = L.x - (w >> 1), y0 = L.y - L.rows.length + 1, hide = [];
    L.rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'r' || ch === 'R') hide.push([x0 + i, y0 + j, i]); }));
    if (!hide.length) return null;
    const cols = hide.map(h => h[2]), c0 = Math.min(...cols), c1 = Math.max(...cols), ph = hash(L.x, L.y) * 3, east = L.rows === II.mapTowns.MK.tower;
    const k = tt => { const v = Math.floor(((tt + ph) % 3) * 10); return v > c1 - c0 ? -1 : v; };
    return part(1, 'tower hides', bbox(hide), k, (put, tt) => {
      const v = k(tt);
      if (v < 0) return;
      const col = east ? c0 + v : c1 - v;
      for (const [x, y, i] of hide) if (i === col) put(x, y, L.fl);
    });
  }
  // The onager (cut out): every 4 s the stone flies on to the wall and lands in chips and dust;
  // the crew winds the arm down and loads it; the arm whips up and the next stone climbs to where
  // the still has it.
  const ONAGER_COLS = { a: [170, 128, 80], u: [104, 72, 40], w: [138, 98, 58], o: [40, 28, 18], s: [110, 106, 98] };
  const ONAGER_UP = ['...a...', '...a...', '...a...', '...a.u.', 'wwwwwww', '.o...o.'];
  const ONAGER_BACK = ['......s', '......a', '....aa.', '...a.u.', 'wwwwwww', '.o...o.'];
  const STONE = [[0, 0, [150, 146, 138]], [1, 0, [110, 106, 98]], [0, 1, [110, 106, 98]], [1, 1, [80, 76, 70]]];
  function onagerPart(L) {
    const flipped = L.rows[0][0] !== 'a';
    const pose = { fwd: L.rows, up: flipped ? flipRows(ONAGER_UP) : ONAGER_UP, back: flipped ? flipRows(ONAGER_BACK) : ONAGER_BACK };
    const t = L.t, sp = t.sprite, col = L.tx - (t.x - sp.ax);
    let ty = t.y - sp.ay;
    for (let y = 0; y < sp.h; y++) if (sp.data[(y * sp.w + col) * 4 + 3]) { ty = t.y - sp.ay + y; break; }
    const Lp = [L.x, L.y - 6], M = [L.mx, L.my], T = [L.tx, ty - 2];
    const C = [2 * M[0] - (Lp[0] + T[0]) / 2, 2 * M[1] - (Lp[1] + T[1]) / 2];
    const at = s => [0, 1].map(k => Math.round((1 - s) * (1 - s) * Lp[k] + 2 * s * (1 - s) * C[k] + s * s * T[k]));
    const ph = hash(L.x, L.y) * 4, pts = [];
    for (const r of [pose.fwd, pose.up, pose.back]) pts.push(...glyphPx(r, ONAGER_COLS, L.x, L.y));
    for (let s = 0; s <= 1.001; s += 0.05) { const p = at(s); pts.push(p, [p[0] + 2, p[1] + 2]); }
    pts.push([M[0] + 4 * L.dir, M[1] + 2], [T[0] - 6, T[1] - 6], [T[0] + 6, T[1] + 6]);
    return part(3, 'onager', bbox(pts), STEP, (put, tt, still) => {
      const u = still ? 0 : (tt + ph) % 4;
      const p = u < 1.2 ? pose.fwd : u < 1.6 ? pose.up : u < 3.6 ? pose.back : u < 3.7 ? pose.up : pose.fwd;
      const rows = (p === pose.back && u < 2) ? p.map(r => r.replace('s', '.')) : p;
      for (const [x, y, c] of glyphPx(rows, ONAGER_COLS, L.x, L.y)) put(x, y, c);
      const s = ((u - 3.65 + 4) % 4) / 0.7;                          // the stone's flight: launched at 3.65 s, landing at 0.35 s
      if (s < 1) {
        const [x, y] = at(s);
        if (Math.abs(s - 0.5) < 1e-9) { put(L.mx + 2 * L.dir, L.my + 1, [200, 196, 188]); put(L.mx + 4 * L.dir, L.my + 2, [170, 166, 158]); }
        else [[0.07, [200, 196, 188]], [0.14, [170, 166, 158]]].forEach(([d, c]) => { if (s - d >= 0) { const q = at(s - d); put(q[0] + 1, q[1] + 1, c); } });
        for (const [dx, dy, c] of STONE) put(x + dx, y + dy, c);
      }
      if (u >= 0.35 && u < 1.05) {                                    // the hit: chips of stone fly out, a puff of earth-brown dust
        const e = u - 0.35, k = Math.floor(e / 0.1);
        [[-1.6, -2.2], [1.4, -2.6], [-0.6, -3.2], [2.2, -1.4]].forEach(([vx, vy], i) => {
          if (e > 0.5 + i * 0.05) return;
          const q = e * 10;
          put(Math.round(T[0] + 1 + vx * q * 0.8), Math.round(T[1] + 1 + vy * q + 0.9 * q * q), i & 1 ? [70, 64, 58] : [120, 114, 104]);
        });
        const r = 1 + k * 0.45;
        for (let dy = -3; dy <= 2; dy++) for (let dx = -4; dx <= 4; dx++) {
          if (Math.hypot(dx, dy * 1.4) > r || hash(dx, dy, k) > 1 - k * 0.12) continue;
          put(T[0] + 1 + dx, T[1] + dy - (k >> 2), dx + dy < 0 ? [196, 172, 134] : [112, 90, 66], 1 - k * 0.13);
        }
      }
    });
  }
  function siegeParts(L, out) {
    if (L.k === 'tower') { const p = towerPart(L); if (p) out.push(p); }
    else if (L.k === 'onager') out.push(onagerPart(L));
    else if (L.k === 'camp') {                                        // a camp fire by the first tent, away from the town
      const [tx, ty] = L.tents[0], fx = tx + (tx < L.cx ? -5 : 5), fy = ty;
      out.push(part(2, 'camp fire', [fx, fy - 1, fx, fy + 1], STEP, (put, tt) => {
        const k = Math.floor(tt * 8);
        put(fx, fy, FIRE[Math.floor(hash(k, fx, 1) * 2)]);
        put(fx, fy + 1, [70, 46, 26]);
        if (hash(k, fy) < 0.4) put(fx, fy - 1, FIRE[1], 0.7);
      }));
      out.push(plume(fx, fy - 2, { every: 1, life: 3, rise: 0.35, drift: 1.1, cols: SMOKE_LIGHT }));
    } else if (L.k === 'fire') {                                      // the fire flickers; sparks fly up
      const px = L.px, top = px.reduce((a, p) => p[1] < a[1] ? p : a);
      out.push(part(1, 'fire', bbox(px), tt => Math.floor(tt * 8), (put, tt) => {
        const k = Math.floor(tt * 8);
        for (const [x, y, i] of px) put(x, y, hash(k, x, y) < 0.55 ? FIRE[i ? 0 : 1] : FIRE[i ? 3 : 2]);
      }));
      out.push(part(2, 'sparks', [top[0], top[1] - 7, top[0] + 2, top[1] - 1], STEP, (put, tt) => {
        for (let b = Math.floor(tt / 0.5) - 1; b <= Math.floor(tt / 0.5); b++) {
          const age = tt - b * 0.5;
          if (age < 0 || age >= 0.4 || hash(b, top[0]) < 0.35) continue;
          put(top[0] + (hash(b, 3) < 0.5 ? 0 : 1) * Math.floor(age / 0.2), top[1] - 1 - Math.floor(age / 0.08), age < 0.2 ? [255, 236, 140] : [255, 168, 60], 1 - age * 1.5);
        }
      }));
    } else if (L.k === 'smoke') {                                     // the smoke boils; wisps drift off its top
      const shapes = [L.puff, ['.aa.', 'aabb', 'bbbc', '.bc.'], ['.ab.', 'aabc', 'bbcc', '.cc.']];
      const ph = L.at.map((a, i) => hash(a[0], a[1], i) * 3), corners = [];
      L.at.forEach(([x, y]) => corners.push([x, y], [x + 3, y + 3]));
      out.push(part(1, 'smoke boil', bbox(corners), tt => L.at.map((a, i) => Math.floor((tt * 3 + ph[i]) % 3)).join(''), (put, tt) => {
        L.at.forEach(([x0, y0], i) => {
          const sh = shapes[Math.floor((tt * 3 + ph[i]) % 3)];
          sh.forEach((row, j) => [...row].forEach((ch, k) => { if (L.pc[ch]) put(x0 + k, y0 + j, L.pc[ch]); }));
        });
      }));
      const top = L.at.reduce((a, p) => p[1] < a[1] ? p : a);
      out.push(plume(top[0] + 2, top[1] - 1, { every: L.heavy ? 0.25 : 0.5, life: 2.4, rise: 0.22, drift: 0.5, cols: SMOKE_GREY, wide: L.heavy ? 0.4 : 1, wider: L.heavy ? 1 : null }));
    }
  }

  // The blockade's picket (map-towns.js compose: the boats are left out of the bake): its three boats rowing their loop
  // off the port, a lap in 46 s, a px up on the swell now and then (II.mapTowns.picketAt).
  function picketPart(L) {
    const at = tt => II.mapTowns.picketAt(L, tt);
    return part(3, 'blockade picket', L.box, tt => at(tt).map(q => q.x0 + ',' + q.y0 + (q.sp === L.w ? 'w' : '')).join('|'), (put, tt, still) => {
      for (const q of at(still ? 0 : tt)) for (const [x, y, c, a] of spritePx(q.sp, q.x0, q.y0)) put(x, y, c, a);
    });
  }
  // A harbour (map-harbours.js): its boats ride the swell (cut out); while they mend, the hammer swings at the first one's
  // bow every 0.75 s, a spark on the blow; its light flickers; its banner stirs.
  function harbourParts(L, out) {
    const HB = II.mapHarbours;
    L.boats.forEach((px, n) => {
      const b = bbox(px), ph = hash(b[0] + n * 7, b[1]) * 2, bob = tt => (((tt + ph) % 2) < 1.4 ? 0 : -1);
      out.push(part(3, 'harbour boat', [b[0], b[1] - 1, b[2], b[3]], tt => bob(tt), (put, tt, still) => {
        const dy = still ? 0 : bob(tt);
        for (const [x, y, c] of px) put(x, y + dy, c);
      }));
      if (n || !L.hammer) return;
      const h = L.hammer, d = h.west ? -1 : 1, ph2 = hash(h.tx, 7) * 0.75;
      const pose = tt => { const u = (tt + ph2) % 0.75; return u < 0.5 ? 0 : u < 0.5 + 1 / 12 ? 2 : u < 0.5 + 2 / 12 ? 3 : 1; };
      out.push(part(1, 'harbour hammer', [h.tx - 7, h.ty - 8, h.tx + 7, h.ty + 2], tt => pose(tt) + ',' + bob(tt), (put, tt) => {
        const p = pose(tt), dy = bob(tt);
        for (const [x, y, c] of HB.hammerPx(p > 0, h, dy)) put(x, y, c);
        if (p === 2) put(h.tx - 3 * d, h.ty + dy, [255, 236, 150]);
        if (p === 3) put(h.tx - 4 * d, h.ty - 2 + dy, [236, 196, 128], 0.8);
      }));
    });
    L.fire.forEach(([fx, fy]) => out.push(part(3, 'harbour light', [fx, fy - 1, fx, fy], STEP, (put, tt, still) => {
      const k = Math.floor(tt * 8);
      put(fx, fy, still ? HB.FIRE[0] : HB.FIRE[hash(k, fx) < 0.5 ? 0 : 2]);
      if (!still && hash(k, fy) < 0.55) put(fx, fy - 1, HB.FIRE[1], 0.9);
    })));
    if (L.banner.length) {
      const k = tt => Math.floor(tt * 4) & 1;
      out.push(part(3, 'harbour banner', bbox(L.banner), k, (put, tt, still) => {
        const swap = !still && k(tt) === 1;
        for (const [x, y, c] of L.banner) put(x, y, (c === 'n') !== swap ? L.cols.n : L.cols.N);
      }));
    }
  }

  // The envoy (cut out): the vexillum ripples; every 4 s the legatus lifts his staff.
  const LEGATUS_RAISED = ['g......', 'k...hh.', 'k..hsh.', 'k..www.', 'kwwwrww', 'k..wrw.', 'k..www.', 'k..w.w.', '...f.f.'];
  function envoyPart(L) {
    const MK = II.mapTowns.MK, vcols = Object.assign({ V: shade(L.vcols.v, 0.72) }, L.vcols), ph = hash(L.x, L.y) * 4;
    const pts = glyphPx(LEGATUS_RAISED, L.man, L.x, L.y).concat(glyphPx(MK.legatus, L.man, L.x, L.y), L.vx == null ? [] : glyphPx(MK.vexillum, vcols, L.vx, L.y));
    const pose = tt => [((tt + ph) % 4) >= 2 && ((tt + ph) % 4) < 2.75 ? 1 : 0, Math.floor(tt * 5) % 5];
    return part(3, 'envoy', bbox(pts), tt => pose(tt).join(','), (put, tt, still) => {
      const [up, k] = still ? [0, 0] : pose(tt);
      for (const [x, y, c] of glyphPx(up ? LEGATUS_RAISED : MK.legatus, L.man, L.x, L.y)) put(x, y, c);
      if (L.vx == null) return;
      const rows = k && k <= 3 ? MK.vexillum.map(r => [...r].map((ch, i) => (i === k && ch === 'v') ? 'V' : ch).join('')) : MK.vexillum;
      for (const [x, y, c] of glyphPx(rows, vcols, L.vx, L.y)) put(x, y, c);
    });
  }

  // An agent (cut out): every 5 s it glances over its shoulder, away from the town.
  function agentPart(L) {
    const rest = II.mapTowns.MK.agent, glance = rest.map((r, j) => (j === 2 ? '..shh..' : r));
    const [A, B] = L.left ? [flipRows(rest), flipRows(glance)] : [rest, glance], ph = hash(L.x, L.y) * 5;
    const pose = tt => (((tt + ph) % 5) >= 3.5 && ((tt + ph) % 5) < 4.3 ? 1 : 0);
    return part(3, 'agent', bbox(glyphPx(A, L.man, L.x, L.y)), pose, (put, tt, still) => {
      for (const [x, y, c] of glyphPx(!still && pose(tt) ? B : A, L.man, L.x, L.y)) put(x, y, c);
    });
  }

  // ── hosts and fleets ───────────────────────────────────────────────────────
  // A standing host's standard: a fold of shade runs out along its cloth.
  function standardPart(d) {
    const sp = d.sp, cloth = sp.cloth.map(([x, y, sh]) => [d.x0 + x, d.y0 + y, sh]), b = bbox(cloth);
    const n = b[2] - b[0] + 3, ph = Math.floor(hash(d.x0, d.y0) * n), V = sp.vV[1], VV = shade(V, 0.78);
    const k = tt => { const v = (Math.floor(tt * 6) + ph) % n; return v && v <= b[2] - b[0] + 1 ? v : 0; };
    return part(1, 'standard', b, k, (put, tt) => {
      const v = k(tt);
      if (v) for (const [x, y, sh] of cloth) if (x === b[0] + v - 1) put(x, y, sh ? VV : V);
    });
  }
  // The selected host's ring pulses.
  const PULSE = [[255, 238, 68], [246, 222, 60], [226, 196, 50], [246, 222, 60]];
  function pulsePart(d) {
    const ring = d.sp.ring.map(([x, y]) => [d.x0 + x, d.y0 + y]), k = tt => Math.floor(tt * 2.5) % 4;
    return part(1, 'selected', bbox(ring), k, (put, tt) => { const c = PULSE[k(tt)]; for (const [x, y] of ring) put(x, y, c); });
  }
  // A fleet (cut out): it rides the swell, a band of shade crosses its sails.
  function fleetPart(d) {
    const px = spritePx(d.sp, d.x0, d.y0), ph = hash(d.x0, d.y0) * 2.5;
    const sail = px.filter(p => same(p[2], 0, CREAM)).map(p => p[0]), s0 = sail.length ? Math.min(...sail) : 0, s1 = sail.length ? Math.max(...sail) : 0;
    const pose = tt => [((tt + ph) % 2.5) < 1.5 ? 0 : -1, sail.length ? s0 + Math.floor((tt * 4) % (s1 - s0 + 6)) : -99];
    const sailShade = shade(CREAM, 0.84), b = bbox(px);
    return part(3, 'fleet', [b[0], b[1] - 1, b[2], b[3]], tt => pose(tt).join(','), (put, tt, still) => {
      const [dy, band] = still ? [0, -99] : pose(tt);
      for (const [x, y, c, a] of px) put(x, y + dy, x === band && same(c, 0, CREAM) ? sailShade : c, a);
    });
  }

  // ── war ────────────────────────────────────────────────────────────────────
  function warParts(L, out) {
    if (L.k === 'wreck') {                                            // cut out: it bobs, its foam comes and goes
      const px = spritePx(L.sp, L.x0, L.y0), ph = hash(L.x0, L.y0) * 2, b = bbox(px);
      const pose = tt => [((tt + ph) % 2) < 1.2 ? 0 : 1, Math.floor(tt * 2)];
      out.push(part(3, 'wreck', [b[0], b[1], b[2], b[3] + 1], tt => pose(tt).join(','), (put, tt, still) => {
        const [dy, k] = still ? [0, 0] : pose(tt);
        for (const [x, y, c, a] of px) if (still || !same(c, 0, FOAM) || hash(k, x, y) < 0.7) put(x, y + dy, c, a);
      }));
    } else if (L.k === 'trophy') {                                    // a glint on its topmost metal now and then
      const INKC = II.mapTowns.INKC, sp = L.sp;
      let g = null;
      for (let y = 0; y < sp.h && !g; y++) for (let x = 0; x < sp.w && !g; x++) { const a = (y * sp.w + x) * 4; if (sp.data[a + 3] === 255 && !same(sp.data, a, INKC)) g = [L.x0 + x, L.y0 + y]; }
      if (!g) return;
      const ph = hash(L.x0, L.y0) * 3, on = tt => ((tt + ph) % 3) < 0.17 ? 1 : 0;
      out.push(part(1, 'trophy glint', [g[0], g[1], g[0], g[1]], on, (put, tt) => { if (on(tt)) put(g[0], g[1], [255, 252, 236]); }));
    } else if (L.k === 'field' && L.age === 1) {                      // crows wheel over a fresh field
      const cx = L.x, cy = L.y - 10;
      out.push(part(2, 'crows', [cx - 9, cy - 5, cx + 9, cy + 4], STEP, (put, tt) => {
        for (let k = 0; k < 2; k++) {
          const th = Math.PI * 2 * (tt / 4 + k / 2), x = Math.round(cx + 7 * Math.cos(th)), y = Math.round(cy + 2.5 * Math.sin(th) - k);
          ((Math.floor(tt * 4) + k) % 2 ? [[-1, -1], [1, -1], [0, 0]] : [[-1, 0], [0, 0], [1, 0]]).forEach(([dx, dy]) => put(x + dx, y + dy, [34, 28, 24]));
        }
      }));
    } else if (L.k === 'line') {                                      // cut out: the dashes march toward the city
      const f = tt => Math.floor(tt * 8) % L.frames.length;
      out.push(part(3, 'siege line', bbox([].concat(...L.frames)), f, (put, tt, still) => { for (const [x, y, c] of L.frames[still ? 0 : f(tt)]) put(x, y, c); }));
    }
  }

  // ── the source ─────────────────────────────────────────────────────────────
  // Held back by a change being played (map-fx-changes.js: 'town:<id>' its old look still shown,
  // 'envoy:<id>' not yet arrived, 'battle:<key>' its mark not yet risen)?
  const held = key => !!(II.mapFx.holding && II.mapFx.holding(key));
  // The parts of the still layers' lists — towns: II.mapTowns.live(), war: II.mapWar.live(),
  // drawn: II.mapHosts.drawn() — less those held back (all: every one, for a change's old look).
  function partsOf(towns, war, drawn, all) {
    const out = [], free = key => all || !held(key);
    for (const L of towns || []) {
      if (L.k === 'town') { if (free('town:' + L.t.id)) townParts(L.t, out); }
      else if (L.k === 'envoy') { if (free('envoy:' + L.id)) out.push(envoyPart(L)); }
      else if (L.k === 'agent') { if (free('town:' + L.id)) out.push(agentPart(L)); }
      else if (!free('town:' + L.id)) continue;
      else if (L.k === 'picket') out.push(picketPart(L));
      else if (L.k === 'harbour') harbourParts(L, out);
      else siegeParts(L, out);
    }
    for (const L of war || []) if (free(L.k === 'line' ? 'town:' + L.cid : 'battle:' + L.key)) warParts(L, out);
    for (const d of drawn || []) {
      const at = out.length;
      if (d.m.kind === 'fleet') out.push(fleetPart(d));
      else if (d.m.kind === 'host' && d.sp.cloth && d.sp.cloth.length) out.push(standardPart(d));
      if (d.sp.ring && d.sp.ring.length) out.push(pulsePart(d));
      for (let i = at; i < out.length; i++) {
        out[i].overHosts = true;                                            // its own: drawn over the hosts' keep-off (map-fx.js)
        if (d.keep) out[i].keep = true;                                     // the selected host: never faded
      }
    }
    return out;
  }
  const build = () => partsOf(II.mapTowns && II.mapTowns.live(), II.mapWar && II.mapWar.live && II.mapWar.live(), II.mapHosts && II.mapHosts.drawn && II.mapHosts.drawn());

  II.mapFx.addSource({
    feature: 'idle',
    rev: () => (II.mapTowns ? II.mapTowns.liveRev() : 0) + ':' + (II.mapWar && II.mapWar.liveRev ? II.mapWar.liveRev() : 0) + ':' + (II.mapHosts && II.mapHosts.drawnRev ? II.mapHosts.drawnRev() : 0) +
      ':' + (II.mapFx.holdRev ? II.mapFx.holdRev() : 0),
    build,
  });
  // for the node replay, and a change's old look (map-fx-changes.js)
  II.mapFx._idle = { build, partsOf };
})();

;
// js/map-fx-moves.js
// ─────────────────────────────────────────────────────────────────────────────
// map-fx-moves.js — marches on the living map (campaign map v2 Phase 6, step 2). A source of parts
// for II.mapFx, feature 'moves', with II.mapFx.notifyMarkers, II.mapFx.isMoving, II.mapFx.arrival and
// II.mapFx.marching (the marches held or on their way, read-only — the caravans give way to them, map-fx-roads.js).
//
// No hooks at the move sites: map-markers.js hands over each rebuild's placed markers
// (notifyMarkers), and against the last rebuild, army by army (and each waiting general of yours, who rides):
//   • moved to a neighbouring place (adj()) → the marker marches there — the ranks out of step,
//     the standard bobbing, dust behind; a fleet rides the swell, its wake behind — facing the way
//     it goes, along its road or by open water (the way a march goes, below), a host in about
//     HOST_MS on the first grid at a steady pace (longer roads longer, a larger grid as much longer
//     — lengthMs), a fleet in about MARCH_MS (its long leg up to FLEET_MAX_MS), its place smooth to
//     the device px (the overlay redraws every frame meanwhile); a host turning to face the other way
//     turns where it stands;
//   • moved further (a retreat, a rescue, a landing) → it is simply there;
//   • a general or admiral just appointed (II.generals.arriving) → he rises from the ground
//     at his place (w.rise s, nothing of him before; under the 3D map he rides out of his town);
//   • an army just raised (II.armies.raised) → its general rears his horse at its place (REAR_S), then his men stand there;
//   • a fleet just launched (II.armies.launched) → it sails out of its harbour to its place (w.launch), coming into sight
//     over FADE_S;
//   • the same place, a new spot beside its town, or missing either side (fog, raised, destroyed)
//     → nothing.
// A marker whose armies all came from one place marches whole, the base skipping it meanwhile
// (isMoving); armies joining a stack that was already there march as themselves.
// The AI's moves, made before its replay, wait at their old place until their faction's card
// shows (II.aiReplay.current()), then march; when the replay ends or is skipped the rest land at
// once; if no replay comes within HOLD_MS (nor is on its way: II.aiReplay.coming()) they march. Yours set off once the map is in view
// (II.mapFx.showing() — not behind a battle or a modal). A change at the place a march heads for
// (map-fx-changes.js) waits for it to arrive (arrival).
// A march that arrives (or lands) is still drawn, standing, until the base has painted it there
// (afterPaint), so no frame shows it twice or not at all.
// Loads after map-fx.js (index.html, mobile.html); top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const MARCH_MS = 1000, HOST_MS = 1100, FLEET_MAX_MS = 1900, HOLD_MS = 800, MAX_MARCHES = 12;
  const LAND_MAX_ART = 160 * MAP_ART_SCALE, SEA_MAX_ART = 400 * MAP_ART_SCALE;      // neighbouring towns; neighbouring sea zones' middles (up to ~350 apart)
  const DUST = [[226, 210, 172], [200, 180, 140], [168, 146, 108]], FOAM = [236, 242, 244];
  // a walker's own canvas, its anchor (the feet / the waterline's middle) at (LX, LY)
  const LW = 84, LH = 62, LX = 42, LY = 52;
  const hash = (...a) => { let h = 2166136261; for (const v of a) { h = Math.imul(h ^ ((v * 73856093) | 0), 16777619); h ^= h >>> 15; } return ((h >>> 0) % 100003) / 100003; };
  const ease = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  // A host's pace: it sets off and halts over RAMP s, steady between — so a bend in the middle of its road is walked
  // as fast as the rest (an ease over the whole march ran its middle, where the bends are, at twice the mean). A
  // fleet eases all the way. u the share of the march's time (T s) gone → the share of its way.
  const RAMP = 0.35;
  const steady = (u, T) => {
    const r = Math.min(0.25, RAMP / T), v = 1 / (1 - r);
    return u < r ? v * u * u / (2 * r) : u > 1 - r ? 1 - v * (1 - u) * (1 - u) / (2 * r) : v * (u - r / 2);
  };
  // a waiting general's marker is his alone (two may wait in one town); a host's is its place's and its side's
  const markerKey = m => m.gens ? 'gen|' + m.gens.map(g => g.id).join(',') : m.locationId + '|' + m.factionKey + '|' + (m.army ? m.army.id : '');
  // what moves in a marker: its armies, or its waiting generals (keyed apart from the armies)
  const moversOf = m => m.armies ? m.armies.map(a => ({ id: a.id, o: a })) : m.gens ? m.gens.map(g => ({ id: 'gen:' + g.id, o: g })) : [];

  // ── the way a march goes ─────────────────────────────────────────────────────
  // A land march keeps to the road between its two towns: the route ROAD_ROUTES holds for every land
  // link, the one the roads are drawn on, built or not (it crosses a river once, at a ford, and a range
  // only by its pass). It steps onto the road where the road passes nearest its spot, if nothing but
  // land lies between (else at the town), follows it, and steps off the same way to its new spot. A link
  // with no route (a strait) goes the cheapest way over the ground, crossing water only where it must;
  // a hidden route (the long side of a triangle of neighbours, scripts/road-routes.js) runs on the two drawn roads
  // round by the third town, and a march joins and leaves it only within its own town's region, so it is seen to
  // take those roads;
  // a fleet by open water only, keeping off the shore. A way is a list of art px points; none found:
  // the straight line.
  const W = MAP_ART_W, H = MAP_ART_H, N = W * H;
  const SEARCH_PAD = 60 * MAP_ART_SCALE, SEARCH_MAX = 400000 * MAP_ART_SCALE * MAP_ART_SCALE;      // the search's box round the two ends; the px it may weigh
  const isSeaLoc = loc => /^sea_/.test(String(loc));
  let _routes = null, _river = null, _shore = null;
  function routeOf(a, b) {
    if (typeof ROAD_ROUTES === 'undefined') return null;
    if (!_routes) { _routes = new Map(); for (const r of ROAD_ROUTES) _routes.set(r[0] + '|' + r[1], r); }
    const pts = r => { const f = r[5], o = []; for (let k = 0; k < f.length; k += 2) o.push([f[k], f[k + 1]]); o.hidden = !!r[6]; return o; };
    const f = _routes.get(a + '|' + b);
    if (f) return pts(f);
    const r = _routes.get(b + '|' + a);
    if (!r) return null;
    const o = pts(r).reverse();
    o.hidden = !!r[6];
    return o;
  }
  // How far along a route (pts, from its first point) it stays in region id's land, every 2 px (Infinity: no grid).
  function inRegion(pts, id) {
    const g = II.mapRegions && II.mapRegions.grid(), k = g && g.index[id];
    if (!k) return Infinity;
    let run = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let s = 0; s <= l; s += 2) {
        const x = Math.round(a[0] + (b[0] - a[0]) * (l ? s / l : 0)), y = Math.round(a[1] + (b[1] - a[1]) * (l ? s / l : 0)), m = g.map[y * W + x];
        if (m && m !== k) return run + s;
      }
      run += l;
    }
    return run;
  }
  // the ground's river px, as the bake draws them (map-terrain.js: Bresenham, w px across)
  function rivers() {
    if (_river) return _river;
    _river = new Uint8Array(N);
    const MG = typeof MAP_GROUND !== 'undefined' ? MAP_GROUND : null, cls = II.mapTerrain && II.mapTerrain.classes();
    if (!MG || !MG.rivers || !cls) return _river;
    const plot = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H && cls[y * W + x] !== 0) _river[y * W + x] = 1; };
    for (const r of MG.rivers) {
      const p = r.pts, lo = -((r.w - 1) >> 1), hi = r.w >> 1;
      for (let k = 2; k < p.length; k += 2) {
        let x0 = p[k - 2], y0 = p[k - 1];
        const x1 = p[k], y1 = p[k + 1], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, steep = dx < -dy;
        let err = dx + dy;
        for (;;) {
          for (let d = lo; d <= hi; d++) { if (steep) plot(x0 + d, y0); else plot(x0, y0 + d); }
          if (x0 === x1 && y0 === y1) break;
          const e2 = 2 * err;
          if (e2 >= dy) { err += dy; x0 += sx; }
          if (e2 <= dx) { err += dx; y0 += sy; }
        }
      }
    }
    return _river;
  }
  // water within 2 px of land: a fleet's search keeps off it where it can
  function shore() {
    if (_shore) return _shore;
    const cls = II.mapTerrain.classes(), across = new Uint8Array(N);
    _shore = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {        // land, grown 2 px across…
      let on = 0;
      for (let dx = -2; dx <= 2 && !on; dx++) { const X = x + dx; if (X >= 0 && X < W && cls[y * W + X] !== 0) on = 1; }
      across[y * W + x] = on;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {        // …and 2 px up and down: the water it covers
      const i = y * W + x;
      if (cls[i] !== 0) continue;
      for (let dy = -2; dy <= 2; dy++) { const Y = y + dy; if (Y >= 0 && Y < H && across[Y * W + x]) { _shore[i] = 1; break; } }
    }
    return _shore;
  }
  // the px on the straight line from a to b (art px points), each once
  function linePx(a, b) {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2)), out = [];
    let last = -1;
    for (let s = 0; s <= n; s++) {
      const x = Math.floor(a[0] + (b[0] - a[0]) * s / n), y = Math.floor(a[1] + (b[1] - a[1]) * s / n), k = y * W + x;
      if (k !== last && x >= 0 && y >= 0 && x < W && y < H) { out.push(k); last = k; }
    }
    return out;
  }
  // nothing but dry land between a and b (no water, no river, no range)?
  function dry(a, b) {
    const cls = II.mapTerrain.classes(), riv = rivers();
    return linePx(a, b).every(k => cls[k] !== 0 && cls[k] !== 2 && !riv[k]);
  }
  // nothing of a town (its sprite and its marks: II.mapTowns.taken) between a and b?
  function offTowns(a, b) {
    const taken = II.mapTowns && II.mapTowns.taken && II.mapTowns.taken();
    return !taken || linePx(a, b).every(k => !taken[k]);
  }
  // The way from a spot round a town's box (grown by 2) to a point beyond it, by the shorter side: the corners passed.
  function roundBox(spot, p, tb) {
    const G = [tb[0] - 2, tb[1] - 2, tb[2] + 2, tb[3] + 2], w = G[2] - G[0], h = G[3] - G[1], P = 2 * (w + h);
    const corners = [[G[0], G[1]], [G[2], G[1]], [G[2], G[3]], [G[0], G[3]]];
    // a point's place along the box's edge, clockwise from its top-left corner (its nearest point on the edge)
    const at = q => {
      const x = Math.max(G[0], Math.min(G[2], q[0])), y = Math.max(G[1], Math.min(G[3], q[1]));
      const d = [y - G[1], G[2] - x, G[3] - y, x - G[0]], s = d.indexOf(Math.min(...d));
      return s === 0 ? x - G[0] : s === 1 ? w + (y - G[1]) : s === 2 ? w + h + (G[2] - x) : 2 * w + h + (G[3] - y);
    };
    const a = at(spot), b = at(p), cw = (b - a + P) % P, pos = [0, w, w + h, 2 * w + h];
    const out = [];
    if (cw <= P / 2) { for (let k = 0; k < 4; k++) { const c = (pos[k] - a + P) % P; if (c > 0 && c < cw) out.push([c, corners[k]]); } }
    else { for (let k = 0; k < 4; k++) { const c = (a - pos[k] + P) % P; if (c > 0 && c < P - cw) out.push([c, corners[k]]); } }
    return out.sort((u, v) => u[0] - v[0]).map(u => u[1]);
  }
  // From a spot onto the route (pts, from its first point) — the nearest point of its first half the spot reaches
  // dry-shod without crossing a town (map-placement.md, rule 5: a march never goes through a town), else of the whole
  // route; else round the town's box (tb) to where the road leaves it; else of its first half dry-shod; else its first
  // point (the town): [index of the segment it joins, the point, the corners passed on the way to it]. upTo: how far
  // along it may join at most (a hidden route: its own town's region; not then the whole route).
  function joinRoute(pts, spot, tb, upTo) {
    let len = 0;
    const seg = [];
    for (let k = 1; k < pts.length; k++) { const l = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); seg.push(l); len += l; }
    // the nearest point, of the road's points every 2 px and each stretch's point nearest the spot, up to upTo along it
    const nearest = (upTo, ok) => {
      let best = null, bd = Infinity, run = 0;
      for (let k = 1; k < pts.length && run <= upTo; k++) {
        const a = pts[k - 1], b = pts[k], l = seg[k - 1];
        const u0 = l ? Math.max(0, Math.min(1, ((spot[0] - a[0]) * (b[0] - a[0]) + (spot[1] - a[1]) * (b[1] - a[1])) / (l * l))) : 0;
        const us = [u0];
        for (let s = 0; s <= l; s += 2) us.push(l ? s / l : 0);
        for (const u of us) {
          const p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], d = Math.hypot(p[0] - spot[0], p[1] - spot[1]);
          if (d < bd && ok(p)) { bd = d; best = [k - 1, p]; }
        }
        run += l;
      }
      return best;
    };
    const clear = p => dry(spot, p) && offTowns(spot, p);
    const straight = upTo != null ? nearest(Math.min(len / 2, upTo), clear) : nearest(len / 2, clear) || nearest(len, clear);
    if (straight) return straight.concat([[]]);
    if (tb) {                                                // where the road leaves the town's box, and round to it
      const outside = q => q[0] < tb[0] - 2 || q[0] > tb[2] + 2 || q[1] < tb[1] - 2 || q[1] > tb[3] + 2;
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1], b = pts[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let s = 0; s <= l; s++) {
          const q = [a[0] + (b[0] - a[0]) * (l ? s / l : 0), a[1] + (b[1] - a[1]) * (l ? s / l : 0)];
          if (outside(q)) return [k - 1, q, roundBox(spot, q, tb)];
        }
      }
    }
    return (nearest(len / 2, p => dry(spot, p)) || [0, pts[0]]).concat([[]]);
  }
  // fromBox, toBox: the two towns' boxes (II.mapTowns.box), for going round them; fromId, toId: the towns
  function roadWay(route, from, to, fromBox, toBox, fromId, toId) {
    const back = route.slice().reverse(), hid = route.hidden;
    const [i, a, viaA] = joinRoute(route, from, fromBox, hid ? inRegion(route, fromId) : null);
    const [j, b, viaB] = joinRoute(back, to, toBox, hid ? inRegion(back, toId) : null), jj = route.length - 2 - j;   // b lies on segment jj
    const tail = [b].concat(viaB.slice().reverse(), [to]);
    if (jj < i) return [from].concat(viaA, [a], tail);       // both join the same stretch of road
    return [from].concat(viaA, [a], route.slice(i + 1, jj + 1), tail);
  }
  // The cheapest way between two art px (A*, 8 ways, in a box round them): step(k) the cost of entering
  // px k (Infinity: never); then pulled straight wherever the straight line costs no more than the way.
  function search(from, to, step) {
    const x0 = Math.max(0, Math.floor(Math.min(from[0], to[0])) - SEARCH_PAD), y0 = Math.max(0, Math.floor(Math.min(from[1], to[1])) - SEARCH_PAD);
    const x1 = Math.min(W - 1, Math.ceil(Math.max(from[0], to[0])) + SEARCH_PAD), y1 = Math.min(H - 1, Math.ceil(Math.max(from[1], to[1])) + SEARCH_PAD);
    const bw = x1 - x0 + 1, bn = bw * (y1 - y0 + 1);
    const local = p => (Math.floor(p[1]) - y0) * bw + Math.floor(p[0]) - x0;
    const s = local(from), goal = local(to);
    if (s < 0 || goal < 0 || s >= bn || goal >= bn) return null;
    const g = new Float32Array(bn).fill(Infinity), prev = new Int32Array(bn).fill(-1), closed = new Uint8Array(bn);
    const heap = [], hk = [];
    const push = (f, n) => { heap.push(f); hk.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p] <= heap[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [hk[p], hk[i]] = [hk[i], hk[p]]; i = p; } };
    const pop = () => {
      const top = hk[0], lf = heap.pop(), lk = hk.pop();
      if (heap.length) { heap[0] = lf; hk[0] = lk; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l] < heap[m]) m = l; if (r < heap.length && heap[r] < heap[m]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; [hk[m], hk[i]] = [hk[i], hk[m]]; i = m; } }
      return top;
    };
    const gx = goal % bw, gy = (goal / bw) | 0, guess = (x, y) => { const dx = Math.abs(x - gx), dy = Math.abs(y - gy); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    g[s] = 0; push(guess(s % bw, (s / bw) | 0), s);
    let weighed = 0;
    while (heap.length) {
      const n = pop();
      if (closed[n]) continue;
      closed[n] = 1;
      if (n === goal || ++weighed > SEARCH_MAX) break;
      const x = n % bw, y = (n / bw) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= bw || Y > y1 - y0) continue;
        const m = Y * bw + X;
        if (closed[m]) continue;
        const c = step((Y + y0) * W + X + x0);
        if (c === Infinity) continue;
        const nc = g[n] + (dx && dy ? 1.414 : 1) * c;
        if (nc < g[m]) { g[m] = nc; prev[m] = n; push(nc + guess(X, Y), m); }
      }
    }
    if (!closed[goal]) return null;
    const px = [];
    for (let n = goal; n >= 0; n = prev[n]) { px.push([n % bw + x0 + 0.5, ((n / bw) | 0) + y0 + 0.5]); if (n === s) break; }
    px.reverse();
    // pulled straight: from each corner, the farthest px the straight line reaches meeting no more of the
    // dear ground (water, shore, river: a step's cost over 1) than the way does
    const extra = k => step(k) - 1, pk = px.map(p => Math.floor(p[1]) * W + Math.floor(p[0]));
    const pre = [0];
    for (let k = 0; k < pk.length; k++) pre.push(pre[k] + extra(pk[k]));
    const way = [from];
    for (let i = 0; i < px.length - 1;) {
      let j = i + 1;
      for (let k = i + 2; k < px.length; k++) {
        if (linePx(px[i], px[k]).reduce((t, q) => t + extra(q), 0) > pre[k + 1] - pre[i] + 0.5) break;
        j = k;
      }
      way.push(px[j]); i = j;
    }
    way[way.length - 1] = to;
    return way;
  }
  // the ground for an army off the roads: water 8 (a crossing), a town (its sprite and marks) 8, a river px 6, a
  // range never — so a march neither cuts through a town nor rounds a corner over one (rule 5)
  function overLand(k) {
    const c = II.mapTerrain.classes()[k], taken = II.mapTowns && II.mapTowns.taken && II.mapTowns.taken();
    return c === 2 ? Infinity : c === 0 ? 8 : taken && taken[k] ? 8 : rivers()[k] ? 6 : 1;
  }
  // the water for a fleet: open water 1, the shore's 2 px 3, land never
  function overSea(k) {
    return II.mapTerrain.classes()[k] !== 0 ? Infinity : shore()[k] ? 3 : 1;
  }
  // a spot on land moved to the nearest sea within 20 px of the first grid (a fleet setting out from its port), else
  // as is — water joined to a sea, never a lake (II.mapRegions.seaWaterBits)
  function toWater(p) {
    const cls = II.mapTerrain.classes(), x = Math.floor(p[0]), y = Math.floor(p[1]);
    const sw = II.mapRegions && II.mapRegions.seaWaterBits ? II.mapRegions.seaWaterBits() : null;
    const sea = k => cls[k] === 0 && (!sw || ((sw[k >> 3] >> (k & 7)) & 1) === 1);
    if (sea(y * W + x)) return p;
    for (let r = 1; r <= 20 * MAP_ART_SCALE; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < W && Y < H && sea(Y * W + X)) return [X + 0.5, Y + 0.5];
    }
    return p;
  }
  // A way with its corners rounded, so a march bends instead of turning on the spot: each corner becomes a
  // curve from ROUND px before it to ROUND px after (at most half the shorter leg), a point every ~1.5 px.
  // A curve that would meet more dear ground than the corner does (water, a river, the shore; ground that is
  // never crossed at all) tries half as wide, then keeps the corner.
  const ROUND = 8 * MAP_ART_SCALE, NUB = 3 * MAP_ART_SCALE;
  function rounded(way, step) {
    if (way.length < 3) return way;
    const extra = pts => { let t = 0; for (let k = 1; k < pts.length; k++) for (const q of linePx(pts[k - 1], pts[k])) t += step(q) - 1; return t; };
    // first the nubs: a point under NUB px from the last one kept (or from the way's end) goes, unless the
    // shortcut meets more dear ground
    const clean = [way[0]], end = way[way.length - 1];
    for (let k = 1; k < way.length - 1; k++) {
      const last = clean[clean.length - 1], v = way[k], q = way[k + 1];
      const near = Math.hypot(v[0] - last[0], v[1] - last[1]) < NUB || Math.hypot(v[0] - end[0], v[1] - end[1]) < NUB;
      if (near && extra([last, q]) <= extra([last, v, q]) + 0.5) continue;
      clean.push(v);
    }
    clean.push(way[way.length - 1]);
    way = clean;
    if (way.length < 3) return way;
    const out = [way[0]];
    for (let k = 1; k < way.length - 1; k++) {
      const p = way[k - 1], v = way[k], q = way[k + 1];
      const l1 = Math.hypot(v[0] - p[0], v[1] - p[1]), l2 = Math.hypot(q[0] - v[0], q[1] - v[1]);
      let curve = null;
      for (let r = Math.min(ROUND, l1 / 2, l2 / 2); r >= 1.5 && !curve; r /= 2) {
        const a = [v[0] + (p[0] - v[0]) * r / l1, v[1] + (p[1] - v[1]) * r / l1], b = [v[0] + (q[0] - v[0]) * r / l2, v[1] + (q[1] - v[1]) * r / l2];
        const n = Math.max(2, Math.ceil(r / 1.5)), pts = [];
        for (let s = 0; s <= n; s++) { const t = s / n, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * v[0] + t * t * b[0], u * u * a[1] + 2 * u * t * v[1] + t * t * b[1]]); }
        if (extra(pts) <= extra([a, v, b]) + 0.5) curve = pts;
      }
      for (const c of curve || [v]) { const l = out[out.length - 1]; if (Math.hypot(c[0] - l[0], c[1] - l[1]) > 0.3) out.push(c); }
    }
    out.push(way[way.length - 1]);
    return out;
  }
  const _ways = new Map();
  function wayOf(fromLoc, toLoc, from, to, fleet) {
    const key = fromLoc + '>' + toLoc + '|' + from.map(Math.round) + '|' + to.map(Math.round) + (fleet ? '|f' : '');
    if (_ways.has(key)) return _ways.get(key);
    let way = null;
    if (II.mapTerrain && II.mapTerrain.classes()) {
      if (fleet || isSeaLoc(fromLoc) || isSeaLoc(toLoc)) {
        const a = toWater(from), b = toWater(to), mid = search(a, b, overSea);
        if (mid) way = (a === from ? [] : [from]).concat(rounded(mid, overSea), b === to ? [] : [to]);
      } else {
        const route = routeOf(String(fromLoc), String(toLoc));
        const box = id => (II.mapTowns && II.mapTowns.box ? II.mapTowns.box(String(id)) : null);
        way = route && route.length > 1 ? roadWay(route, from, to, box(fromLoc), box(toLoc), String(fromLoc), String(toLoc)) : search(from, to, overLand);
        if (way) way = rounded(way, overLand);
      }
    }
    if (!way || way.length < 2) way = [from, to];
    if (_ways.size > 300) _ways.clear();
    _ways.set(key, way);
    return way;
  }
  // a way's length, and the point and heading u (0–1) of the way along
  function measure(way) {
    const at = [0];
    for (let k = 1; k < way.length; k++) at.push(at[k - 1] + Math.hypot(way[k][0] - way[k - 1][0], way[k][1] - way[k - 1][1]));
    return at;
  }
  function along(way, at, u) {
    const L = at[at.length - 1], s = u * L;
    let k = 1;
    while (k < at.length - 1 && at[k] < s) k++;
    const a = way[k - 1], b = way[k], l = at[k] - at[k - 1] || 1, f = Math.max(0, Math.min(1, (s - at[k - 1]) / l));
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dx: (b[0] - a[0]) / l, dy: (b[1] - a[1]) / l };
  }
  // a march's length: a host about HOST_MS for a neighbour's road on the first grid, longer roads longer, and on a
  // larger art grid as many times longer — the map is drawn that much larger, the same road that much longer on the
  // screen, so a host keeps its pace there (on the 2× map 2–3.5 s, a middling road ~2.6 s); a fleet about MARCH_MS,
  // its long leg longer, as long at any grid — L in art px read on the first grid
  const lengthMs = (L, fleet) => {
    const l = L / MAP_ART_SCALE;
    return fleet ? Math.min(FLEET_MAX_MS, MARCH_MS + Math.max(0, l - 140) * 3.6) : HOST_MS * MAP_ART_SCALE * Math.max(0.9, Math.min(1.6, l / 70));
  };

  const BEAT_S = 0.25, RISE_S = 0.5, FADE_S = 0.35, OUT_MS = 1500, REAR_S = 1.05;   // a man appointed: a beat, then his rising (s); a fleet launched

  let _prev = null, _prevRegions = null;
  // { key (the marker it heads for), loc (its place), whole, ids, m (its look), from, to (art px
  //   anchors), owner, ai, ms (its length), t0 (s; null until it sets off), heldAt, sawReplay,
  //   landing (arrived: drawn standing until the base shows it) }
  let _marches = [];
  let _rev = 0;

  let _warm = false;
  function notifyMarkers(markers) {
    // under the 3D map (its hosts march themselves), nothing: and no march on the way back for what moved meanwhile
    if (II.map3d && II.map3d.inUse && II.map3d.inUse()) { _prev = null; if (_marches.length) { _marches = []; _rev++; } return; }
    // the rivers' and the shore's px are built while the browser is idle, before the first march needs them
    if (!_warm && II.mapTerrain && II.mapTerrain.classes()) {
      _warm = true;
      const warm = () => { rivers(); shore(); };
      if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 4000 }); else setTimeout(warm, 1500);
    }
    const regions = (typeof G !== 'undefined' && G) ? G.regions : null;
    const snap = new Map();
    for (const m of markers) if (m.box) for (const v of moversOf(m)) snap.set(v.id, { loc: String(m.locationId), ax: m.ax, ay: m.ay });
    const prev = _prev, sameGame = !!regions && _prevRegions === regions;   // a load or a new campaign: a fresh start
    _prev = snap; _prevRegions = regions;
    if (!II.mapFx.live('moves')) { if (_marches.length) { _marches = []; _rev++; } return; }
    let changed = false;
    // (one appointed and gone aboard, a fleet sunk or laid up, before it was seen: no ghost of it)
    const there = _marches.length;
    _marches = _marches.filter(w => !(w.rise || w.launch) || markers.some(q => markerKey(q) === w.key));
    if (_marches.length !== there) changed = true;
    for (const w of _marches) {                                     // a marker re-placed: its march follows it
      if (w.landing) continue;
      const m = markers.find(q => q.box && markerKey(q) === w.key);
      if (m && (m.ax !== w.to[0] || m.ay !== w.to[1])) {
        w.to = [m.ax, m.ay]; if (w.whole) w.m = m;
        if (w.rise) { w.from = w.to; w.way = [w.to, w.to]; }
        else { w.way = wayOf(w.fromLoc, w.loc, w.from, w.to, m.kind === 'fleet'); w.at = measure(w.way); }
        changed = true;
      }
    }
    if (prev && sameGame) {
      const t = performance.now() / 1000;
      for (const m of markers) {
        if (!m.box) continue;
        const all = moversOf(m);
        if (m.gens && m.gens.length === 1 && !prev.has(all[0].id) && II.generals.arriving(m.gens[0].id) && !II.utils.prefersReducedMotion()) {
          const at = [m.ax, m.ay], loc = String(m.locationId);
          _marches.push({ key: markerKey(m), loc, fromLoc: loc, whole: true, ids: [all[0].id], m, from: at, to: at, way: [at, at], at: [0, 0], owner: m.owner, ai: false,
            rise: BEAT_S + RISE_S, ms: 0, t0: null, heldAt: t, sawReplay: false, landing: false });
          changed = true;
          continue;
        }
        if (m.kind === 'host' && m.armies.length === 1 && m.armies[0].generalId && !prev.has(m.armies[0].id) && II.armies.raised(m.armies[0].id) && !II.utils.prefersReducedMotion()) {
          const at = [m.ax, m.ay], loc = String(m.locationId);
          _marches.push({ key: markerKey(m), loc, fromLoc: loc, whole: true, ids: [m.armies[0].id], m, from: at, to: at, way: [at, at], at: [0, 0], owner: m.owner, ai: false,
            rise: REAR_S, rear: Object.assign({}, m, { kind: 'general', band: 1, mercs: [] }), ms: 0, t0: null, heldAt: t, sawReplay: false, landing: false });
          changed = true;
          continue;
        }
        if (m.kind === 'fleet' && m.armies.length === 1 && !prev.has(m.armies[0].id) && II.armies.launched(m.armies[0].id) && !II.utils.prefersReducedMotion()) {
          const port = II.mapHarbours && II.mapHarbours.boxOf(m.armies[0].homeRegionId), loc = String(m.locationId);
          if (port) {
            const [x0, y0, x1, y1] = port.box, from = toWater([(x0 + x1) / 2, (y0 + y1) / 2]);
            const way = wayOf(loc, loc, from, [m.ax, m.ay], true), at = measure(way);
            _marches.push({ key: markerKey(m), loc, fromLoc: loc, whole: true, ids: [m.armies[0].id], m, from, to: [m.ax, m.ay], way, at, owner: m.owner, ai: false,
              launch: true, ms: Math.max(OUT_MS, lengthMs(at[at.length - 1], true)), t0: null, heldAt: t, sawReplay: false, landing: false });
            changed = true;
          }
          continue;
        }
        const to = String(m.locationId), moved = all.filter(v => { const p = prev.get(v.id); return p && p.loc !== to; });
        if (!moved.length) continue;
        const from = prev.get(moved[0].id), fleet = m.kind === 'fleet', d = Math.hypot(m.ax - from.ax, m.ay - from.ay);
        if (moved.some(v => prev.get(v.id).loc !== from.loc)) continue;                     // gathered from several places
        if (!(typeof adj === 'function' && adj(from.loc).map(String).includes(to))) continue;   // not a neighbour: a jump
        if (d > (fleet ? SEA_MAX_ART : LAND_MAX_ART) || _marches.length >= MAX_MARCHES) continue;
        const ids = moved.map(v => v.id), whole = moved.length === all.length, armies = moved.map(v => v.o);
        // (a general's marker is his alone: always whole)
        const look = whole ? m : II.mapHosts.dressMarker({ army: armies[0], armies, grouped: armies.length > 1, count: armies.length, locationId: m.locationId, factionKey: m.factionKey });
        const held = !II.utils.isPlayerKey(m.owner);
        const way = wayOf(from.loc, to, [from.ax, from.ay], [m.ax, m.ay], fleet), at = measure(way);
        _marches = _marches.filter(q => !q.ids.some(id => ids.includes(id)));
        _marches.push({ key: markerKey(m), loc: to, fromLoc: from.loc, whole, ids, m: look, from: [from.ax, from.ay], to: [m.ax, m.ay], way, at,
          owner: m.owner, ai: held, ms: lengthMs(at[at.length - 1], fleet), t0: null, heldAt: t, sawReplay: false, landing: false });
        changed = true;
      }
    }
    if (changed) { _rev++; II.mapFx.wake(); }
  }

  // Is this marker on the march, or held for its card (the base leaves it to the overlay)?
  function isMoving(m) {
    if (!_marches.length || !m || !(m.armies || m.gens)) return false;
    const k = markerKey(m);
    return _marches.some(w => w.whole && !w.landing && w.key === k);
  }

  // Every frame: yours set off once the map shows, the AI's held moves released by their card (or
  // landed when the replay is over), the marches that arrived set landing — and the base asked to
  // paint them standing.
  function tick(ms) {
    if (!_marches.length) return;
    const t = ms / 1000, rep = II.aiReplay, active = !!(rep && rep.active && rep.active()), cur = active && rep.current ? rep.current() : null;
    const coming = !!(rep && rep.coming && rep.coming());
    let changed = false, land = false;
    for (const w of _marches) {
      if (w.landing) continue;
      if (w.t0 == null && !w.ai) { if (II.mapFx.showing() && !active && !coming) { w.t0 = t; changed = true; } }
      else if (w.t0 == null) {
        if (active) w.sawReplay = true;
        if (cur && w.owner === cur) { w.t0 = t; changed = true; }                                   // its card: it marches
        else if (!active && w.sawReplay) { w.landing = 'held'; changed = land = true; }             // the replay over or skipped: it lands
        else if (!active && !coming && t - w.heldAt > HOLD_MS / 1000) { w.t0 = t; changed = true; } // no replay came
      } else if (t - w.t0 >= w.ms / 1000 + (w.rise || 0)) { w.landing = 'there'; changed = land = true; }
    }
    if (changed) _rev++;
    if (land && typeof drawMap === 'function') drawMap();
  }

  // After a base paint (before this frame's tick): the marches that had landed are on the base
  // now — drop them.
  function afterPaint() {
    const n = _marches.length;
    _marches = _marches.filter(w => !w.landing);
    if (_marches.length !== n) _rev++;
  }

  // When a march of owner's reaches loc (s, performance time); 'held' while it hasn't set off; null
  // with none on the way.
  function arrival(loc, owner) {
    if (II.map3d && II.map3d.active && II.map3d.active() && typeof M3 !== 'undefined' && M3.life && M3.life.arrival) return M3.life.arrival(loc, owner);
    for (const w of _marches) if (!w.landing && w.loc === String(loc) && w.owner === owner) return w.t0 == null ? 'held' : w.t0 + (w.rise || 0) + w.ms / 1000;
    return null;
  }

  const blitSp = (put, sp, ax, ay) => {
    const x0 = ax - sp.ax, y0 = ay - sp.ay;
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
      const o = (y * sp.w + x) * 4;
      if (sp.data[o + 3]) put(x0 + x, y0 + y, [sp.data[o], sp.data[o + 1], sp.data[o + 2]], sp.data[o + 3] / 255);
    }
  };

  function build() {
    return _marches.map(w => {
      const m = w.m, fleet = m.kind === 'fleet', way = w.way || [w.from, w.to], at = w.at || measure(way);
      const sel = typeof G !== 'undefined' && !!G.selectedArmy && w.ids.includes(G.selectedArmy);
      const standing = II.mapHosts.walkSprite(m, sel, null, false);
      const looks = [false, true].map(west => ({ going: II.mapHosts.walkSprite(m, sel, null, west), steps: [0, 1].map(s => II.mapHosts.walkSprite(m, sel, s, west)) }));
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of way) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
      const box = [x0 - LX, y0 - LY, x1 + LW - LX, y1 + LH - LY];
      const u = t => w.t0 == null ? 0 : Math.max(0, Math.min(1, (t - w.t0) / (w.ms / 1000)));
      const onTheWay = t => w.t0 != null && !w.rise && !w.landing && t >= w.t0 && u(t) < 1;
      // a man appointed: how many of his rows are still under the ground
      const under = t => !w.rise || w.rear || w.landing ? 0 : w.t0 == null ? standing.h : Math.round(standing.h * Math.pow(1 - Math.max(0, Math.min(1, (t - w.t0 - BEAT_S) / RISE_S)), 2));
      // an army raised: its general's pose now — null standing, 2 and 3 rearing —, or -1 once his men come
      const rearing = t => { const s = w.t0 == null ? 0 : t - w.t0; return s >= REAR_S ? -1 : s > 0.25 && s < 0.85 ? 2 + Math.floor(s * 7) % 2 : null; };
      const bob = t => fleet && onTheWay(t) && Math.floor(t * 3) % 2 ? -1 : 0;
      // where it is on its way at t, and which of 8 headings it takes there (0 east, 2 south …); it faces
      // west on the westward three, and straight up or down the way the whole march goes
      const here = t => along(way, at, fleet ? ease(u(t)) : steady(u(t), w.ms / 1000));
      const eastAx = looks[0].going.ax;
      const heading = h => (Math.round(Math.atan2(h.dy, h.dx) / (Math.PI / 4)) + 8) % 8;
      const westward = w.to[0] < w.from[0] - 2;
      const facesWest = hd => (hd === 3 || hd === 4 || hd === 5) || ((hd === 2 || hd === 6) && westward);
      return {
        kind: 3, what: 'march', overHosts: true, overVeil: !w.ai, fast: w.t0 != null && !w.landing, box, size: [LW, LH],
        // its feet's row now (map-fx.js: it passes behind the hosts standing lower on the map, before those higher)
        feet: t => (w.t0 == null || w.rise || w.landing === 'held') ? w.from[1] : w.landing ? w.to[1] : here(t).y,
        // where it stands now: held at its old place, landing at its new one, else on the way (smooth)
        origin: t => {
          if (w.t0 == null || w.rise || w.landing === 'held') return [w.from[0] - LX, w.from[1] - LY];
          if (w.landing) return [w.to[0] - LX, w.to[1] - LY];
          const h = here(t);
          return [h.x - LX, h.y - LY + bob(t)];
        },
        frame: t => {
          if (!onTheWay(t) && w.rear && !w.landing && rearing(t) !== -1) return 'rear:' + rearing(t);
          if (!onTheWay(t)) return 'still:' + under(t) + (w.launch && w.t0 == null ? ':off' : '');
          const hd = heading(here(t));
          return fleet ? 'go:' + hd + ':' + Math.floor(t * 8) + (w.launch && t - w.t0 < FADE_S + 0.1 ? ':' + Math.floor(t * 30) : '') : Math.floor((t - w.t0) * 8) % 2 + ':' + hd + ':' + Math.floor(t * 10);
        },
        paint(put1, t) {
          const vis = !w.launch || w.landing ? 1 : w.t0 == null ? 0 : Math.max(0, Math.min(1, (t - w.t0) / FADE_S));
          if (!vis) return;
          const put = vis < 1 ? (x, y, c, a) => put1(x, y, c, a * vis) : put1;
          if (!onTheWay(t)) {
            if (w.rear && !w.landing && rearing(t) !== -1) { blitSp(put, II.mapHosts.walkSprite(w.rear, sel, rearing(t), false), LX, LY); return; }
            const s = under(t);
            blitSp(s ? (x, y, c, a) => { if (y + s <= LY) put(x, y + s, c, a); } : put, standing, LX, LY);
            if (s && s < standing.h) for (let k = 0; k < 6; k++) put(LX - 8 + k * 3 + (hash(k, Math.floor(t * 10)) < 0.5 ? 0 : 1), LY - (hash(k, 7, Math.floor(t * 10)) < 0.4 ? 1 : 0), DUST[k % 3], 0.85);
            return;
          }
          const hd = heading(here(t)), west = facesWest(hd), { going, steps } = looks[west ? 1 : 0];
          const bx = -Math.cos(hd * Math.PI / 4), by = -Math.sin(hd * Math.PI / 4);   // behind it
          if (fleet) {                                             // it rides the swell, its wake off the stern
            blitSp(put, going, LX, LY);
            const sx = LX + (west ? 1 : -1) * ((going.w >> 1) - 3);
            for (let k = 0; k < 6; k++) {
              const r = 1 + k * 2, j = hash(k, Math.floor(t * 8)) < 0.5 ? 0 : 1;
              put(Math.round(sx + bx * r) + j, Math.round(LY + by * r * 0.6) + (k & 1), FOAM, 0.95 - k * 0.14);
            }
            return;
          }
          // turning to face the other way it turns where it stands: its box kept (the mirror's anchor would swing
          // the whole host its width less twice its feet's place across in a frame)
          const sp = steps[Math.floor((t - w.t0) * 8) % 2];
          blitSp(put, sp, LX + (west ? sp.ax - eastAx : 0), LY);
          for (let k = 1; k <= 3; k++) {                           // dust kicked up behind
            const r = 7 + 2 * k, j = hash(k, Math.floor(t * 10)) < 0.5 ? 0 : 1;
            put(Math.round(LX + bx * r) + j, Math.round(LY + by * r * 0.5) - (k > 1 ? 1 : 0), DUST[Math.min(2, k - 1)], 0.85 - k * 0.2);
          }
        },
      };
    });
  }

  II.mapFx.addSource({ feature: 'moves', tick, afterPaint, rev: () => _rev, build });
  // (_marchWay: the way a march takes, a pure piece for the node mock-ups)
  Object.assign(II.mapFx, { notifyMarkers, isMoving, arrival, marching: () => _marches, _marchWay: wayOf,
    // a march's length in ms by its way's length in art px (the 3D map's marches keep the same time, map3d-life.js)
    marchMs: lengthMs });
})();

;
// js/map-fx-veil.js
// ─────────────────────────────────────────────────────────────────────────────
// map-fx-veil.js — the dark lifting off land just come into sight, on the 2D map. II.mapFx._veil, for map-fx-changes.js
// ('reveal'). docs/features/performance-checks-2d.md, check 18.
//
// The still map shows new land the moment it is explored. The veil is the picture of it as it was, dark, laid over ALL else the
// living map draws, and let go px by px from your nearest host outward: whatever stands or moves there — a town, its name, its
// smoke, another's host, a battle's trophy — comes out from under it, and nothing has to know of it. (It had lain under the
// parts, each to be held back by name: the trophies, the dust and the names were not; the user, 2026-12-25.) Over it go only your own hosts on
// the march (part.overVeil), and what belongs to land seen before keeps its px: a name chip, a host.
//   • the px: those the shroud covered and no longer does — read off the squares of it that are others than before
//     (II.mapTiles), not off the map; the borders and buildings that changed at its edge; and what belongs to the new land but
//     stands out over the sea or a neighbour's (its name, its hosts, its harbour, a battle's mark), which waits with its town;
//   • drawn from one canvas: a step lets go of its own px alone.
// Loads after map-fx.js and map-tiles.js, before map-fx-changes.js (index.html, mobile.html); top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, STEPS = 12;         // the overlay's clock (map-fx.js)
  const EDGE = 3;                                         // a border's reach into land that was lit
  const DARK = 1, RIM = 2, THING = 3;                     // in the mask; THING + n: of the new land's place n
  const LATE = 0.05;                                      // a thing whole, just after its foot is clear
  const word = (t, o) => (t ? (t.d32 ? t.d32[o] : t.u) : 0);

  /** o: { fresh (ids), places [[x, y]…] by them, from [x, y], speed (art px a second), dither(x, y), old, now: { shroud, terr, prov, towns, war,
   *  road, land, up } (tiles; null: nothing), things [{ n (its place), box, px [[x, y]…] (none: all the box) }], keep [boxes] }.
   *  → the veil, or null with nothing dark to lift. In steps: it yields a square at a time. */
  function* make(o) {
    const MT = II.mapTiles, T = MT.T, SH = MT.SH, a = o.old.shroud, z = o.now.shroud, tw = a.tw, squares = [];
    for (let k = 0; k < a.tiles.length; k++) if (a.tiles[k] !== z.tiles[k] && a.tiles[k]) squares.push(k);
    if (!squares.length) return null;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    const take = b => { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); };
    for (const k of squares) { const x = (k % tw) << SH, y = ((k / tw) | 0) << SH; take([x - EDGE, y - EDGE, x + T + EDGE - 1, y + T + EDGE - 1]); }
    for (const t of o.things) take(t.box);
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W - 1, x1); y1 = Math.min(H - 1, y1);
    const w = x1 - x0 + 1, h = y1 - y0 + 1, mask = new Uint8Array(w * h), fx = o.from[0], fy = o.from[1];
    let near = Infinity, any = false;
    for (const k of squares) {
      yield;
      const p = a.tiles[k], q = z.tiles[k], sx = (k % tw) << SH, sy = ((k / tw) | 0) << SH, mx = Math.min(T, W - sx), my = Math.min(T, H - sy);
      for (let y = 0; y < my; y++) for (let x = 0, i = y << SH, m = (sy + y - y0) * w + sx - x0; x < mx; x++, i++, m++) {
        if (word(p, i) >>> 24 <= word(q, i) >>> 24) continue;
        mask[m] = DARK; any = true;
        const d = (sx + x - fx) * (sx + x - fx) + (sy + y - fy) * (sy + y - fy);
        if (d < near) near = d;
      }
    }
    if (!any) return null;
    near = Math.sqrt(near);
    // at its edge, on land seen before: the borders drawn anew against the new land, and a building new there, whole
    const byDark = (x, y) => {
      for (let j = Math.max(0, y - EDGE), e = Math.min(h - 1, y + EDGE); j <= e; j++) for (let i = Math.max(0, x - EDGE), f = Math.min(w - 1, x + EDGE); i <= f; i++) if (mask[j * w + i] === DARK) return true;
      return false;
    };
    for (const L of ['terr', 'prov', 'up']) {
      const p = o.old[L], q = o.now[L];
      if ((!p && !q) || p === q) continue;
      const seeds = [];
      for (let ty = y0 >> SH; ty <= y1 >> SH; ty++) for (let tx = x0 >> SH; tx <= x1 >> SH; tx++) {
        const k = ty * tw + tx, A = p ? p.tiles[k] : null, B = q ? q.tiles[k] : null;
        if (A === B) continue;
        yield;
        for (let y = Math.max(y0, ty << SH), ye = Math.min(y1, (ty << SH) + T - 1); y <= ye; y++) for (let x = Math.max(x0, tx << SH), xe = Math.min(x1, (tx << SH) + T - 1); x <= xe; x++) {
          const m = (y - y0) * w + x - x0, i = ((y & (T - 1)) << SH) + (x & (T - 1));
          if (mask[m] || word(A, i) === word(B, i) || !byDark(x - x0, y - y0)) continue;
          mask[m] = RIM;
          if (L === 'up') seeds.push(x, y);
        }
      }
      for (let n = 0; n < seeds.length && n < 8000; n += 2) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = seeds[n] + i, y = seeds[n + 1] + j;
        if (x < x0 || y < y0 || x > x1 || y > y1 || mask[(y - y0) * w + x - x0] || !MT.differs(p, q, x, y)) continue;
        mask[(y - y0) * w + x - x0] = RIM; seeds.push(x, y);
      }
    }
    for (const t of o.things) {
      const set = (x, y) => { if (x < x0 || y < y0 || x > x1 || y > y1) return; const m = (y - y0) * w + x - x0; if (!mask[m]) mask[m] = Math.min(255, THING + t.n); };
      if (t.px) for (const [x, y] of t.px) set(x, y);
      else for (let y = t.box[1]; y <= t.box[3]; y++) for (let x = t.box[0]; x <= t.box[2]; x++) set(x, y);
    }
    for (const b of o.keep) for (let y = Math.max(y0, b[1]); y <= Math.min(y1, b[3]); y++) for (let x = Math.max(x0, b[0]); x <= Math.min(x1, b[2]); x++) mask[(y - y0) * w + x - x0] = 0;
    yield;
    // each px's step of the clock, and the px in the order they go
    const lift = (x, y) => Math.max(0, (Math.hypot(x - fx, y - fy) - near + (o.dither(x, y) - 0.5) * 8) / o.speed);
    const whole = o.places.map(p => lift(p[0], p[1]) + LATE), step = new Uint16Array(w * h);
    let n = 0, last = 0;
    for (let y = 0, m = 0; y < h; y++) {
      if (!(y & 31)) yield;
      for (let x = 0; x < w; x++, m++) {
        const v = mask[m];
        if (!v) continue;
        const s = Math.ceil((v < THING ? lift(x + x0, y + y0) : whole[Math.min(whole.length - 1, v - THING)]) * STEPS);
        step[m] = s; n++;
        if (s > last) last = s;
      }
    }
    const from = new Int32Array(last + 2), order = new Int32Array(n);
    for (let m = 0; m < mask.length; m++) if (mask[m]) from[step[m] + 1]++;
    for (let s = 1; s < from.length; s++) from[s] += from[s - 1];
    const at = from.slice();
    for (let m = 0; m < mask.length; m++) if (mask[m]) order[at[step[m]]++] = m;
    return { x0, y0, w, h, mask, step, from, order, n, last, end: (last + 1) / STEPS, old: o.old, warNow: o.now.war, fresh: new Set(o.fresh),
      img: null, filled: 0, key: '', gone: 0, cv: null, hosts: null, hostRev: null };
  }

  /** When (s after it sets off) the veil v is off the art px (x, y); null: it doesn't lie there. */
  function clearAt(v, x, y) {
    x = Math.round(x) - v.x0; y = Math.round(y) - v.y0;
    if (x < 0 || y < 0 || x >= v.w || y >= v.h) return null;
    const m = y * v.w + x;
    return v.mask[m] ? v.step[m] / STEPS : null;
  }

  /** Was the art px (x, y) in the dark? */
  function dark(v, x, y) {
    x -= v.x0; y -= v.y0;
    return x >= 0 && y >= 0 && x < v.w && y < v.h && v.mask[y * v.w + x] === DARK;
  }

  const provAlpha = () => { const a = Math.max(0, Math.min(1, (mapDetailBlend() - 0.5) * 2)); return a <= 0.02 ? 0 : a; };
  /** The old picture's colours worked out, in steps: the base's own stack (map-fx-changes.js stackAt) with every layer as it was. */
  function* fill(v) {
    const g = II.mapTerrain.pixels(), pa = provAlpha(), ra = II.mapRoads ? II.mapRoads.alpha() : 0, key = pa.toFixed(2) + '|' + ra.toFixed(2), N = v.mask.length, MT = II.mapTiles, SH = MT.SH, M = MT.T - 1, tw = v.old.shroud.tw;
    if (!g || (v.img && v.ground === g && v.key === key && v.filled >= N)) return;
    if (!v.img) v.img = new ImageData(v.w, v.h);
    if (v.ground !== g || v.key !== key) { v.ground = g; v.key = key; v.filled = 0; v.all = true; }
    const d = v.img.data, old = v.old;
    const stack = [[old.land, 1], [old.terr, 1], [old.road, ra], [old.prov, pa], [old.shroud, 1], [old.up, 1], [old.towns, 1], [v.warNow, 1]].filter(l => l[0] && l[1]);
    let sq = -1, tiles = null, war = null;
    for (let m = v.filled, k = 0; m < N; m++) {
      if (!v.mask[m]) continue;
      if (!(++k & 1023)) { v.filled = m; yield; }
      const x = m % v.w + v.x0, y = ((m / v.w) | 0) + v.y0, q = (y >> SH) * tw + (x >> SH), i = ((y & M) << SH) + (x & M);
      if (q !== sq) {                                             // (the square's layers: under the dark most have nothing)
        sq = q; tiles = []; war = null;
        for (const [set, al] of stack) { const t = set.tiles[q]; if (t) { const e = [t.d || t.u4, t.d ? 1 : 0, al / 255]; tiles.push(e); if (set === v.warNow) war = e; } }
      }
      const o = (y * W + x) * 4;
      let r = g[o], gr = g[o + 1], b = g[o + 2];
      for (const t of tiles) {
        if (t === war && v.mask[m] !== RIM) continue;             // (a mark on the new land was not there)
        const p = t[1] ? i << 2 : 0, c = t[0], al = c[p + 3] * t[2];
        if (al) { r += (c[p] - r) * al; gr += (c[p + 1] - gr) * al; b += (c[p + 2] - b) * al; }
      }
      const e = m * 4;
      d[e] = (r + 0.5) | 0; d[e + 1] = (gr + 0.5) | 0; d[e + 2] = (b + 0.5) | 0;
    }
    v.filled = N;
  }

  // The hosts whose px it leaves alone: yours, and any on land seen before.
  function hostPx(v) {
    const px = [];
    for (const h of II.mapHosts && II.mapHosts.drawn ? II.mapHosts.drawn() : []) {
      const m = h.m, sp = h.sp, hx = Math.round(h.x0) - v.x0, hy = Math.round(h.y0) - v.y0;
      if (hx >= v.w || hy >= v.h || hx + sp.w <= 0 || hy + sp.h <= 0) continue;
      if (v.fresh.has(m.locationId) && !mine(m)) continue;
      for (let y = Math.max(0, -hy); y < sp.h && y + hy < v.h; y++) for (let x = Math.max(0, -hx); x < sp.w && x + hx < v.w; x++) if (sp.data[(y * sp.w + x) * 4 + 3]) px.push((y + hy) * v.w + x + hx);
    }
    return px;
  }
  const mine = m => !!m.gens || !m.factionKey || II.utils.isPlayerKey(m.factionKey);

  /** The veil's part (map-fx.js): it draws itself, over the rest. startOf(): when it set off (s), null: not yet; shown(): is the old look drawn at this zoom. */
  function part(v, order, startOf, shown) {
    return {
      kind: 3, what: 'veil', veil: true, z: 8 - order * 1e-3, box: [v.x0, v.y0, v.x0 + v.w - 1, v.y0 + v.h - 1],
      draw(ctx, t) {
        const s = startOf(), k = s == null || t < s ? -1 : Math.floor((t - s) * STEPS + 1e-6);
        if (!shown() || k > v.last) return;
        for (const _ of fill(v)) { /* what is left of it, at once */ }
        const d = v.img.data;
        let a = v.w, b = v.h, c = -1, e = -1;
        const touch = m => { const x = m % v.w, y = (m / v.w) | 0; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; };
        if (v.all) { v.all = false; v.gone = 0; v.hostRev = null; for (let j = 0; j < v.n; j++) d[v.order[j] * 4 + 3] = 255; a = b = 0; c = v.w - 1; e = v.h - 1; }
        const upTo = v.from[Math.min(v.last, k) + 1];              // (k −1: none)
        for (; v.gone < upTo; v.gone++) { const m = v.order[v.gone]; d[m * 4 + 3] = 0; touch(m); }
        const rev = II.mapHosts && II.mapHosts.drawnRev ? II.mapHosts.drawnRev() : 0;
        if (rev !== v.hostRev) {
          for (const m of v.hosts || []) if (v.mask[m] && v.step[m] > k) { d[m * 4 + 3] = 255; touch(m); }
          v.hosts = hostPx(v); v.hostRev = rev;
          for (const m of v.hosts) if (d[m * 4 + 3]) { d[m * 4 + 3] = 0; touch(m); }
        }
        if (!v.cv) { v.cv = document.createElement('canvas'); v.cv.width = v.w; v.cv.height = v.h; a = b = 0; c = v.w - 1; e = v.h - 1; }
        if (c >= a) v.cv.getContext('2d').putImageData(v.img, 0, 0, a, b, c - a + 1, e - b + 1);
        II.mapTerrain.blit(ctx, v.cv, v.x0, v.y0);
      },
    };
  }

  II.mapFx._veil = { make, fill, part, clearAt, dark, mine };
})();

;
// js/map-fx-season.js
// ─────────────────────────────────────────────────────────────────────────────
// map-fx-season.js — the last season dissolving into the new one on the 2D map (campaign map v2 Phase 6, step 4): the picture
// of the map as it stood on the last season's ground, let go through an ordered dither in a second. II.mapFx._season, for
// map-fx-changes.js (the year turning). docs/features/performance-checks-2d.md, check 21.
//
// The new ground is on the still map at once; over it lies the old picture: the base's own stack (the ground, the land's works, the
// territory, the roads, the province lines, the marks, the shroud, the buildings, the towns, the war's marks: map.js) on the last
// season's ground, where the two seasons differ, off the hosts, the name chips and the zoom read-out, which the base keeps.
//   • kept in the squares of II.mapTiles: one is worked out when it comes into view, and again only when a layer's square there
//     is another than it was. (One picture for the view it had been, all of it thrown away at any change of a layer — a battle's
//     mark ringed for the replay's card — and each px asked again at each step: 0.1 s and more of a phone's, 2026-12-25)
//   • the dither lets go of a sixteenth of the px at a step: those alone are touched.
// Loads after map-tiles.js and map-fx.js, before map-fx-changes.js (index.html, mobile.html); top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, MT = II.mapTiles, T = MT.T, SH = MT.SH, M = T - 1, TW = Math.ceil(W / T), TH = Math.ceil(H / T);
  const LEVELS = 16;
  const same = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  const tileOf = (set, k) => (set ? set.tiles[k] : null);

  /** The year turned: old the last season's ground (RGBA), oldLand the land's works on it (tiles; null: none).
   *  look: what map-fx-changes.js knows — env(), marksOf(E, k), hostMask(box), keepOver(box, mask), detail(), view() → [x0, y0, x1, y1],
   *  bay(x, y) → 0…1. */
  function make(old, oldLand, look) {
    return { old, oldLand, look, s: null, part: null, sq: new Map(), set: { W, H, tw: TW, th: TH, tiles: new Array(TW * TH).fill(null), n: 1 }, keep: null, keepKey: '' };
  }

  // Square k's px: the old picture's colours, and where the seasons differ. Worked out again if a layer's square there is another.
  function square(Y, E, k, marks) {
    let q = Y.sq.get(k);
    const lands = E.land ? [tileOf(Y.oldLand || E.land.ground, k), tileOf(E.land.ground, k)] : [null, null];
    const refs = [E.ground, lands[0], lands[1], tileOf(E.now[0], k), tileOf(E.roads, k), tileOf(E.now[1], k), tileOf(E.now[2], k), E.land ? tileOf(E.land.up, k) : null, tileOf(E.now[3], k), tileOf(E.now[4], k),
      E.k[1], E.roadsK, marks];
    if (q && same(q.refs, refs)) return q;
    const x0 = (k % TW) << SH, y0 = ((k / TW) | 0) << SH, w = Math.min(T, W - x0), h = Math.min(T, H - y0);
    if (!q) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      q = { x0, y0, w, h, img: new ImageData(T, T), diff: new Uint8Array(T * T), tile: { d: true, c, x: x0, y: y0, w, h }, refs: null, level: -1, keep: '' };
      Y.sq.set(k, q);
    }
    q.refs = refs; q.level = -1;
    const old = Y.old, now = E.ground, d = q.img.data, diff = q.diff, was = refs[1], is = refs[2];
    const layer = (t, a) => (t && a ? { d: t.d || t.u4, one: !t.d, a, war: false } : null);
    const under = [layer(refs[1], 1), layer(refs[3], 1), layer(refs[4], E.roadsK), layer(refs[5], E.k[1])].filter(Boolean), over = [layer(refs[6], 1), layer(refs[7], 1), layer(refs[8], 1), layer(refs[9], 1)].filter(Boolean);
    const px = (t, p) => (t ? (t.d32 ? t.d32[p] : t.u) : 0);
    let kWas = -1, mark = null;
    for (let y = 0; y < h; y++) for (let x = 0, p = y << SH, i = (y0 + y) * W + x0; x < w; x++, p++, i++) {
      const o = i * 4;
      if (old[o] === now[o] && old[o + 1] === now[o + 1] && old[o + 2] === now[o + 2] && (!Y.oldLand || was === is || px(was, p) === px(is, p))) { diff[p] = 0; continue; }
      diff[p] = 1;
      let r = old[o], g = old[o + 1], b = old[o + 2];
      for (let n = 0; n < under.length; n++) {
        const l = under[n], j = l.one ? 0 : p << 2, al = l.d[j + 3] / 255 * l.a;
        if (al) { r += (l.d[j] - r) * al; g += (l.d[j + 1] - g) * al; b += (l.d[j + 2] - b) * al; }
      }
      if (marks) {                                                  // the region mark, over the province lines
        const kr = E.g.map[i];
        if (kr !== kWas) { kWas = kr; mark = kr ? Y.look.marksOf(E, kr).top : null; }
        if (mark) {
          const mx = x0 + x - mark.x, my = y0 + y - mark.y;
          if (mx >= 0 && my >= 0 && mx < mark.w && my < mark.h) {
            const j = (my * mark.w + mx) * 4, al = mark.data[j + 3] / 255;
            if (al) { r += (mark.data[j] - r) * al; g += (mark.data[j + 1] - g) * al; b += (mark.data[j + 2] - b) * al; }
          }
        }
      }
      for (let n = 0; n < over.length; n++) {
        const l = over[n], j = l.one ? 0 : p << 2, al = l.d[j + 3] / 255 * l.a;
        if (al) { r += (l.d[j] - r) * al; g += (l.d[j + 1] - g) * al; b += (l.d[j + 2] - b) * al; }
      }
      const e = p << 2;
      d[e] = (r + 0.5) | 0; d[e + 1] = (g + 0.5) | 0; d[e + 2] = (b + 0.5) | 0;
    }
    return q;
  }
  const inView = v => { const out = []; if (v[2] < v[0] || v[3] < v[1]) return out; for (let ty = v[1] >> SH; ty <= v[3] >> SH; ty++) for (let tx = v[0] >> SH; tx <= v[2] >> SH; tx++) out.push(ty * TW + tx); return out; };
  // the selection's outline and the orders' lit places: a key, '' with none
  function marksKey() {
    const AO = II.armyOrders, lit = AO && AO.kindOf ? G.regions.filter(r => r && AO.kindOf(r.id)).map(r => r.id + AO.kindOf(r.id)).join() : '';
    return (G.selected == null || G.selected === '' ? '' : G.selected) + lit;
  }

  /** The squares in view worked out ahead of the paint that shows them, a square a step. */
  function* ahead(Y) {
    const E = Y.look.env(), marks = marksKey();
    for (const k of inView(Y.look.view())) { yield; square(Y, E, k, marks); }
  }

  // The px of the view the base keeps over the old picture, a byte a px over box b.
  function keepOf(Y, b) {
    const key = b.join() + '|' + (II.mapHosts && II.mapHosts.drawnRev ? II.mapHosts.drawnRev() : 0) + '|' + G.selected + '|' + (typeof _hoverRegionId !== 'undefined' ? _hoverRegionId : '') + '|' + mapZoom + '|' + (window._fogVisCache ? window._fogVisCache.size : '');
    if (Y.keep && Y.keepKey === key) return Y.keep;
    const m = Y.look.hostMask(b);
    Y.look.keepOver(b, m);
    Y.keepKey = key;
    return (Y.keep = { b, m, w: b[2] - b[0] + 1, key });
  }

  const at = [];                                         // level → [x, y] in a 4 × 4 cell of the px let go at it
  function part(Y, SEASON) {
    if (!at.length) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) at[Math.floor(Y.look.bay(x, y) * LEVELS)] = [x, y];
    return {
      kind: 3, what: 'the season', z: -2, box: [0, 0, W - 1, H - 1],
      fast: t => Y.s != null && t < Y.s + SEASON,
      draw(ctx, t) {
        const level = Y.s == null || t < Y.s ? 0 : Math.floor((t - Y.s) / SEASON * LEVELS + 0.5);   // (of the 16, how many are gone)
        if (!Y.look.detail() || level >= LEVELS) return;
        const E = Y.look.env(), ks = inView(Y.look.view());
        if (!ks.length) return;
        const marks = marksKey(), a = ks[0], z = ks[ks.length - 1];
        const K = keepOf(Y, [(a % TW) << SH, ((a / TW) | 0) << SH, Math.min(W, ((z % TW) + 1) << SH) - 1, Math.min(H, (((z / TW) | 0) + 1) << SH) - 1]);
        Y.set.tiles.fill(null);
        for (const k of ks) {
          const q = square(Y, E, k, marks), d = q.img.data;
          Y.set.tiles[k] = q.tile;
          if (q.level === level && q.keep === K.key) continue;
          if (q.level < 0 || q.keep !== K.key || level < q.level) {
            const bay = Y.look.bay, from = level / LEVELS;
            for (let y = 0; y < q.h; y++) for (let x = 0, p = y << SH, m = (q.y0 + y - K.b[1]) * K.w + q.x0 - K.b[0]; x < q.w; x++, p++, m++) d[(p << 2) + 3] = q.diff[p] && !K.m[m] && bay(x, y) >= from ? 255 : 0;
          } else for (let v = q.level; v < level; v++) {
            const [ax, ay] = at[v];
            for (let y = ay; y < q.h; y += 4) for (let x = ax; x < q.w; x += 4) d[(((y << SH) + x) << 2) + 3] = 0;
          }
          q.level = level; q.keep = K.key;
          q.tile.c.getContext('2d').putImageData(q.img, 0, 0);
        }
        MT.draw(ctx, Y.set, 'the last season');
      },
    };
  }

  II.mapFx._season = { make, ahead, part };
})();

;
// js/map-fx-changes.js
// ─────────────────────────────────────────────────────────────────────────────
// map-fx-changes.js — the map's changes played once (campaign map v2 Phase 6, step 3; the agreed
// looks are round 2 of docs/mockups/campaign-map-v2/phase6-mockups/). A source of parts for
// II.mapFx, feature 'changes', with II.mapFx.holding and II.mapFx.holdRev.
//
// Read, never hooked: after each base paint the still layers' last bake is set against the one
// before it — II.mapTowns.fxData() town by town, II.mapRegions.fxData() (the territory, the
// province lines, the shroud), II.mapWar.laid() (the battles' marks), G.fog.explored. Played:
//   • a town changing hands, by any road — a cloud of dust over it, the new owner's town under it as
//     it clears, the land wiping to the new colour from the town outward; a capital's flag comes
//     down the pole first and the new one runs up after the dust;
//   • a town a tier up — scaffolding where it changes, the new town under a puff of dust, the
//     scaffolding down; walls raised — a fence of scaffolding round the new walls; a harbour
//     built (or grown a level) — the same over its stone and buildings;
//   • a road built (map-roads.js) — the stone runs out from the town along each half and on into a
//     neighbour's it now meets, dust kicked up behind it;
//   • a breach — the wall gives in a burst of stone and dust (then its fire, map-fx-idle.js);
//     Terrae Motus (a fort a level down in that event's turn) — the town shakes, dust bursts along
//     its walls, stones fall, and it settles a level lower;
//   • an envoy posted — a rider in from your capital's side, the legatus plants the vexillum;
//     recalled — he pulls it up and rides off;
//   • the fog lifting — the shroud dissolving outward from your nearest host, over everything else on the map; what plays
//     on the land under it waits till it is off (map-fx-veil.js; clearFor);
//   • a battle's mark — dust low on the ground (spray at sea), a flash in the winner's colour, the
//     trophy (the wreck) rising out of it;
//   • the year turning (step 4) — the new season's ground (II.mapTerrain.pixels(), a new array) and the land's
//     works on it (map-land.js) dissolving in over the last ones through an ordered dither, in view, at once;
//   • anything else about a town (a siege's progress, a blockade…) simply changes in its turn.
// Until then a change's old look holds: at the px it touches the overlay redraws the base's own
// stack — the ground, the land's works, the territory, the roads, the region marks, the province lines, the shroud, the
// land's buildings, the towns,
// the war marks — each layer as it was where the change still holds it (off the hosts standing
// there now, except under the old shroud), the name chips over it (the changed town's as it was),
// and the town's own parts (its flag, its siege) still; it lets each px go as the effect reaches
// it. The new town's parts on the overlay wait meanwhile (holding).
// Whose turn: yours play at once (once the map is in view); an AI's wait for its faction's replay
// card (II.aiReplay.current()) — a capture or a battle after the march that brings it
// (II.mapFx.arrival) — those on no card play when the replay ends, a skip lands them all, and with
// no replay within HOLD_MS (nor one on its way: II.aiReplay.coming()) they play. Changes read together that play apart (another faction's,
// another town's) never hold the same px: each goes to the one it belongs to (share). A pop-up
// after a capture waits for yours to play (whenPlayed — settlement.js). Only in the detail view:
// with the country names up the old look isn't drawn (the change is simply there), and the dust
// only from the overlay's extras zoom.
// Loads after map-fx-moves.js (index.html, mobile.html); top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H;
  const HOLD_MS = 800, CARD_LEAD = 0.3, FPS = 30, WAIT_MS = 4000;
  const SEASON = 1;                       // the new season dissolving in: s
  const REACH = 30 * MAP_ART_SCALE;       // a town's marks (its siege, its galley) reach this far round it
  const WIPE = 60 * MAP_ART_SCALE, LIFT = 110 * MAP_ART_SCALE;   // the land changing hands, the fog lifting: art px a second
  const ROAD = 32 * MAP_ART_SCALE, ROAD_LEAD = 0.15, ROAD_DUST = 0.45;   // a road laid: art px a second, its start, a puff's life (s)
  const DETAIL = 0.98;                    // mapDetailBlend() from which the country names are gone
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const bay = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  const hash = (...a) => { let h = 2166136261; for (const v of a) { h = Math.imul(h ^ ((v * 73856093) | 0), 16777619); h ^= h >>> 15; } return ((h >>> 0) % 100003) / 100003; };
  const ease = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  const lighten = (c, k) => c.map(v => Math.min(255, Math.round(v + (255 - v) * k)));
  const DUST = [[228, 212, 178], [196, 174, 136], [154, 132, 102]], SPRAY = [[244, 248, 250], [206, 226, 236], [150, 184, 206]];
  const STONE = [[132, 126, 116], [80, 76, 70]], POLE = [92, 58, 28], PLANK = [170, 120, 62];
  const LAYERS = ['terr', 'prov', 'shroud', 'towns', 'war'];
  const HELD = LAYERS.concat('road', 'land', 'landUp');   // …and the roads (map-roads.js), held apart: bit 64; the land's
  // works (map-land.js) on the ground (128) and its buildings before the towns (256)
  const SHARED = LAYERS.concat('land', 'landUp');
  let _LD = null;                          // the land's layers as read after this paint (afterPaint)
  const QUAKE = '_ev_terrae_motus';

  const union = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  const grow = (b, n) => [b[0] - n, b[1] - n, b[2] + n, b[3] + n];
  const meets = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  const inBox = (b, x, y) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
  const boxOf = (sp, x0, y0) => [x0, y0, x0 + sp.w - 1, y0 + sp.h - 1];
  const townBox = t => boxOf(t.sprite, t.x - t.sprite.ax, t.y - t.sprite.ay);
  function bsearch(a, v) {
    let lo = 0, hi = a.length - 1;
    while (lo <= hi) { const m = (lo + hi) >> 1, x = a[m]; if (x === v) return m; if (x < v) lo = m + 1; else hi = m - 1; }
    return -1;
  }
  // A sprite's opaque px ({ w, h, data }) with its top-left at (x0, y0): [x, y, rgb, alpha].
  function spritePx(sp, x0, y0) {
    const out = [];
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
      const o = (y * sp.w + x) * 4;
      if (sp.data[o + 3]) out.push([x0 + x, y0 + y, [sp.data[o], sp.data[o + 1], sp.data[o + 2]], sp.data[o + 3] / 255]);
    }
    return out;
  }
  function mirror(sp) {
    const data = new Uint8ClampedArray(sp.data.length);
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
      const a = (y * sp.w + x) * 4, b = (y * sp.w + sp.w - 1 - x) * 4;
      for (let k = 0; k < 4; k++) data[b + k] = sp.data[a + k];
    }
    return { w: sp.w, h: sp.h, ax: sp.w - 1 - sp.ax, ay: sp.ay, data };
  }
  const toArt = (mx, my) => [Math.round((mx - imgOffsetX) * W / imgDrawW), Math.round((my - imgOffsetY) * H / imgDrawH)];
  function nodeArt(id) {
    const r = typeof R === 'function' ? R(id) : null;
    if (!r || r.isSea || typeof r.fx !== 'number') return null;
    const sx = typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0, sy = typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0;
    return [Math.round((r.fx + sx) * W), Math.round((r.fy + sy) * H)];
  }
  function placeArt(id) {
    const n = nodeArt(id);
    if (n) return n;
    const c = id && typeof zoneCentroidPx === 'function' && imgDrawW ? zoneCentroidPx(id) : null;
    return c ? toArt(c.x, c.y) : null;
  }

  // ── the effects (as round 2's mock-ups) ────────────────────────────────────
  // A cloud of dust over box b, k its life 0–1: a few billowing puffs that swell to cover the box
  // by k 0.25, hold, then thin out through an ordered dither (the rims first) as they drift up;
  // each puff lit from the top left. cols: dust, or spray at sea.
  function dust(put, b, k, seed, big, size, cols) {
    if (!(k >= 0 && k < 1)) return;
    const C = cols || DUST;
    const w = b[2] - b[0] + 1, h = b[3] - b[1] + 1, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, n = big ? 7 : 5, m = Math.max(w, h) * (size || 1);
    const puffs = [[cx, cy + 1, m * 0.42 + 2]];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + hash(i, seed) * 0.9;
      puffs.push([cx + Math.cos(a) * (w * 0.32 + 1), cy + Math.sin(a) * (h * 0.26 + 1), m * (0.24 + hash(i, seed, 1) * 0.1) + 1.5]);
    }
    const g = Math.min(1, 0.35 + k / 0.25 * 0.65), thin = Math.max(0, (k - 0.42) / 0.58), lift = Math.round(k * 4);
    const x0 = Math.floor(cx - m), x1 = Math.ceil(cx + m), y0 = Math.floor(cy - m), y1 = Math.ceil(cy + m);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let best = null, bd = 0;
      for (const p of puffs) { const r = p[2] * g, d = r - Math.hypot(x - p[0], (y - p[1]) * 1.15); if (d > bd) { bd = d; best = p; } }
      if (!best) continue;
      const rim = 1 - bd / (best[2] * g);
      if (bay(x, y) < thin * (0.7 + rim * 0.8)) continue;
      const l = ((x - best[0]) + (y - best[1])) / best[2];
      put(x, y - lift, l < -0.45 ? C[0] : l < 0.35 ? C[1] : C[2]);
    }
  }
  // the box a cloud over b may reach
  const dustReach = (b, size) => {
    const m = Math.max(b[2] - b[0] + 1, b[3] - b[1] + 1) * (size || 1), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    return [Math.floor(cx - m), Math.floor(cy - m - 4), Math.ceil(cx + m), Math.ceil(cy + m)];
  };
  // A ring flashing out in a side's colour, k 0–1.
  function flash(put, cx, cy, k, rgb) {
    if (!(k >= 0 && k < 1)) return;
    const r = 2 + k * 6, c = lighten(rgb, 0.45);
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      const d = Math.hypot(x - cx, (y - cy) * 1.4);
      if (Math.abs(d - r) < 0.75 && hash(x, y, 5) < 0.85) put(x, y, k < 0.3 ? [255, 250, 230] : c, 1 - k);
    }
  }
  // Chips of stone thrown from (x0, y0), e s after.
  function stones(put, x0, y0, e, n, seed, spread) {
    if (!(e >= 0 && e <= 0.7)) return;
    for (let i = 0; i < n; i++) {
      const vx = (hash(i, seed) - 0.5) * spread, vy = -(1 + hash(i, seed, 2) * 2), s = e * 10;
      put(Math.round(x0 + vx * s), Math.round(y0 + vy * s + 0.5 * s * s), STONE[i & 1]);
    }
  }
  // Scaffolding over px M: poles every third column, planks every third row; built from the bottom
  // (up 0–1), taken down from the top (down 0–1); b the town's box.
  function scaffold(put, M, b, up, down) {
    const h = b[3] - b[1] + 1;
    for (const [x, y] of M) {
      const pole = (x - b[0]) % 3 === 0, plank = (b[3] - y) % 3 === 0;
      if (!pole && !plank) continue;
      if (b[3] - y > up * h || y - b[1] < down * h) continue;
      put(x, y, pole ? POLE : PLANK);
    }
  }
  // A capital's flag in pieces: the pole, the cloth (what the flag adds to the pole), the pole's foot.
  function flagOf(t) {
    const sp = t.sprite, L = sp.look;
    if (!L || !L.flag || !sp.bare) return null;
    const poleS = II.mapTowns._sprite(L.style, L.tier, L.fort, L.flag, 'pole');
    const diff = (s, ref) => {
      const x0 = t.x - s.ax, y0 = t.y - s.ay, rx = t.x - ref.ax, ry = t.y - ref.ay, out = [];
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
        const a = (y * s.w + x) * 4;
        if (!s.data[a + 3]) continue;
        const bx = x0 + x - rx, by = y0 + y - ry, b = (by * ref.w + bx) * 4;
        if (bx >= 0 && by >= 0 && bx < ref.w && by < ref.h && ref.data[b + 3] && ref.data[b] === s.data[a] && ref.data[b + 1] === s.data[a + 1] && ref.data[b + 2] === s.data[a + 2]) continue;
        out.push([x0 + x, y0 + y, [s.data[a], s.data[a + 1], s.data[a + 2]]]);
      }
      return out;
    };
    const pole = diff(poleS, sp.bare);
    return pole.length ? { pole, cloth: diff(sp, poleS), foot: Math.max(...pole.map(p => p[1])) } : null;
  }
  // The flag k px down its pole (k > 2: the pole alone).
  function flagAt(put, F, k) {
    for (const [x, y, c] of F.pole) put(x, y, c);
    if (k <= 2) for (const [x, y, c] of F.cloth) if (y + k < F.foot - 1) put(x, y + k, c);
  }
  // A glyph (map-towns.js MK rows) and its ink ring, anchored at its bottom middle.
  function glyph(put, rows, cols, x, y) {
    const INKC = II.mapTowns.INKC, w = rows[0].length, h = rows.length, x0 = x - (w >> 1), y0 = y - h + 1;
    const on = (i, j) => j >= 0 && i >= 0 && j < h && i < w && rows[j][i] !== '.';
    for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
      if (on(i, j)) put(x0 + i, y0 + j, cols[rows[j][i]]);
      else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) put(x0 + i, y0 + j, INKC);
    }
  }

  // ── the changes ────────────────────────────────────────────────────────────
  // { id, kind, actor, at (its place), ai, heldAt, sawReplay, after (s after the march that brings
  //   it; null: none awaited), s (set off, performance s; null: not yet), end (s after s),
  //   L: { layer: { idx (art px, ascending), old (their RGBA as they were), rel (s after s each is
  //   let go) } }, px (every px of its old look, ascending), own (per layer, each px's place in its
  //   idx), last (each px's last rel), cover (the name chips' px), chips, box, swap (s after s: the
  //   town as it is now), idle ([{ key, rel }]: parts held back), oldParts, … its effects' needs }
  let _changes = [], _rev = 0, _holdRev = 0, _seq = 0;
  let _live = false, _regions = null, _townsRev = -1, _battles = null, _laid = null, _ex = null, _warRev = 0;
  // the ground last read and its turn; the year turning: { old (the last season's px), s, memo, part, size }
  let _ground = null, _groundTurn = 0, _year = null;

  function reset() {
    if (_changes.length) { _changes = []; _rev++; _holdRev++; }
    if (_year) { _year = null; _rev++; }
    _ground = null;
    _townsRev = -1; _battles = null; _laid = null; _ex = null;
  }
  // moment: a wall breached by you or at your town, kept for the camera's visit (map-fx-moments.js)
  function change(kind, actor, at, o) {
    const moment = kind === 'breach' && !!(II.mapFx.moments && o && o.n) && (II.utils.isPlayerKey(actor) || II.utils.isPlayerKey(o.n.owner));
    return Object.assign({ id: ++_seq, kind, actor, at, ai: !II.utils.isPlayerKey(actor), heldAt: performance.now() / 1000, sawReplay: false,
      after: null, s: null, end: 0, L: {}, cover: null, chips: [], swap: 0, idle: [], oldParts: [], before: [], moment }, o || {});
  }
  // The layers' px are tiles (II.mapTiles): a px's alpha in set s (null: nothing drawn).
  const alphaAt = (s, i) => { const d = s && II.mapTiles.at(s, i); return d ? d[II.mapTiles.O[0] + 3] : 0; };
  // Layer L's px idx (ascending) as they were (before, a layer's tiles; null: nothing there), each let go
  // rel(x, y) s after the change sets off.
  function claim(c, L, idx, before, rel) {
    const n = idx.length, old = new Uint8ClampedArray(n * 4), r = new Float32Array(n), MT = II.mapTiles;
    for (let j = 0; j < n; j++) {
      const i = idx[j], d = before && MT.at(before, i);
      if (d) { const p = MT.O[0]; for (let k = 0; k < 4; k++) old[j * 4 + k] = d[p + k]; }
      r[j] = rel(i % W, (i / W) | 0);
    }
    c.L[L] = { idx: Int32Array.from(idx), old, rel: r };
  }
  // The px of box b where any of the [before, now] pairs of layers (tiles; null: nothing drawn) differ (ascending).
  function diffPx(b, pairs) {
    const out = [], x0 = Math.max(0, b[0]), x1 = Math.min(W - 1, b[2]), y0 = Math.max(0, b[1]), y1 = Math.min(H - 1, b[3]);
    const ps = pairs.filter(([a, z]) => a || z), differs = II.mapTiles.differs;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      for (const [a, z] of ps) if (differs(a, z, x, y)) { out.push(y * W + x); break; }
    }
    return out;
  }
  // The name chips over the change's px: their px covered by its old look and the chips drawn over
  // it as the base draws them (a town still to change hands in its old owner's colour).
  function chipsOver(c) {
    if (!chipsDrawn() || typeof drawCompactCityLabel !== 'function') return;
    let b = null;
    for (const L of HELD) if (c.L[L] && c.L[L].idx.length) b = b ? union(b, pxBox(c.L[L].idx)) : pxBox(c.L[L].idx);
    if (!b) return;
    const px = new Set(), near = grow(b, 60);
    for (const r of G.regions) {
      const rect = chipRect(r, near);
      if (!rect || !meets(rect, b)) continue;
      c.chips.push(r);
      for (let y = rect[1]; y <= rect[3]; y++) for (let x = rect[0]; x <= rect[2]; x++) px.add(y * W + x);
    }
    if (px.size) c.cover = Int32Array.from([...px].sort((p, q) => p - q));
  }
  const chipsDrawn = () => typeof _stableCityLabelAnchor === 'function' && typeof _measureLabelChipForLayout === 'function';
  // Region r's name chip as the base draws it, in art px [x0, y0, x1, y1] with a px of margin —
  // if r has one (explored, not a sea) anchored in box near; else null.
  function chipRect(r, near) {
    if (!r || r.isSea || !_fogExplored(r.id)) return null;
    const a = _stableCityLabelAnchor(r.id), aa = a && toArt(a.x, a.y);
    if (!a || !inBox(near, aa[0], aa[1])) return null;
    const m = _measureLabelChipForLayout(mapCtx, r), p0 = toArt(a.x - m.chipW / 2, a.y - m.chipH / 2), p1 = toArt(a.x + m.chipW / 2, a.y + m.chipH / 2);
    return [Math.max(0, p0[0] - 1), Math.max(0, p0[1] - 1), Math.min(W - 1, p1[0] + 1), Math.min(H - 1, p1[1] + 1)];
  }
  // The bounding box of art px idx.
  function pxBox(idx) {
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let j = 0; j < idx.length; j++) {
      const i = idx[j], x = i % W, y = (i / W) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return [x0, y0, x1, y1];
  }
  // Ties up a change: every px of its old look, its box, and per layer (by number, LAYERS' order;
  // the roads apart, c.road) its px's rel (−1: not held) and old RGBA laid along them, each px's last rel.
  function finish(c) {
    const lists = (c.cover ? [c.cover] : []).concat(HELD.filter(L => c.L[L]).map(L => c.L[L].idx)), all = new Int32Array(lists.reduce((s, l) => s + l.length, 0));
    let m = 0;
    for (const l of lists) { all.set(l, m); m += l.length; }
    all.sort();
    m = 0;
    for (let j = 0; j < all.length; j++) if (!j || all[j] !== all[j - 1]) all[m++] = all[j];
    c.px = all.slice(0, m);
    let b = c.lookBox || null;
    if (c.px.length) b = b ? union(b, pxBox(c.px)) : pxBox(c.px);
    for (const p of c.oldParts) b = b ? union(b, p.box) : p.box;
    c.box = b ? grow(b, 2) : null;
    const n = c.px.length;
    c.last = new Float32Array(n);
    const lay = L => {
      if (!c.L[L]) return null;
      const { idx, rel, old } = c.L[L], r = new Float32Array(n).fill(-1), o = new Uint8ClampedArray(n * 4);
      for (let j = 0, k = 0; j < n && k < idx.length; j++) {
        if (c.px[j] !== idx[k]) continue;
        r[j] = rel[k]; o.set(old.subarray(k * 4, k * 4 + 4), j * 4); c.last[j] = Math.max(c.last[j], rel[k]);
        k++;
      }
      for (let k = 0; k < rel.length; k++) c.end = Math.max(c.end, rel[k] + 0.05);
      return { rel: r, old: o };
    };
    c.lay = LAYERS.map(lay);
    c.road = lay('road');
    c.land = lay('land');
    c.landUp = lay('landUp');
    c.parts = null;
    return c;
  }

  // Changes read from one bake that play apart — another faction's (another card), another town's
  // (another march) — don't hold the same px of a layer: else one's land would wait for the
  // other's turn. Each px they both claim goes to the change it belongs to (fit); one faction's at
  // one town (a capture, its envoy) play together and share.
  const together = (a, b) => a.actor === b.actor && a.at === b.at;
  function* share(out) {
    if (out.length < 2) return;
    const g = II.mapRegions.grid();
    for (const L of SHARED) {
      const by = new Map(), give = new Map(), cs = out.filter(c => c.L[L] && c.L[L].idx.length), both = new Set();
      // (the px two that play apart both claim, off their sorted lists; a turn's changes are mostly far from each other)
      const box = cs.map(c => pxBox(c.L[L].idx));
      for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
        if (together(cs[a], cs[b]) || !meets(box[a], box[b])) continue;
        yield;
        const p = cs[a].L[L].idx, q = cs[b].L[L].idx;
        for (let i = 0, j = 0; i < p.length && j < q.length;) { if (p[i] < q[j]) i++; else if (p[i] > q[j]) j++; else { both.add(p[i]); i++; j++; } }
      }
      if (!both.size) continue;
      for (const c of cs) { yield; for (const i of c.L[L].idx) if (both.has(i)) { const a = by.get(i); if (a) a.push(c); else by.set(i, [c]); } }
      let n = 0;
      for (const [i, cs] of by) {
        if (!(++n & 255)) yield;
        if (cs.length < 2 || cs.every(c => together(c, cs[0]))) continue;
        let best = cs[0], bf = fit(best, L, i, g);
        for (let q = 1; q < cs.length; q++) { const f = fit(cs[q], L, i, g); if (f < bf) { best = cs[q]; bf = f; } }
        for (const c of cs) if (!together(c, best)) { let s = give.get(c); if (!s) give.set(c, s = new Set()); s.add(i); }
      }
      for (const [c, s] of give) {
        yield;
        unclaim(c, L, i => s.has(i));
      }
    }
  }
  // Change c no longer holds layer L's px for which gone(i).
  function unclaim(c, L, gone) {
    const { idx, old, rel } = c.L[L], keep = [];
    for (let j = 0; j < idx.length; j++) if (!gone(idx[j])) keep.push(j);
    if (keep.length === idx.length) return;
    const o = new Uint8ClampedArray(keep.length * 4);
    keep.forEach((j, n) => o.set(old.subarray(j * 4, j * 4 + 4), n * 4));
    c.L[L] = { idx: Int32Array.from(keep, j => idx[j]), old: o, rel: Float32Array.from(keep, j => rel[j]) };
  }
  // How far px i of layer L lies from change c (the least keeps it): the land from the region
  // taken (0 in it; else its px within a border's reach, else its town), the rest from the town or
  // the mark.
  function fit(c, L, i, g) {
    const x = i % W, y = (i / W) | 0;
    if (c.k && g && (L === 'terr' || L === 'prov' || L === 'land' || L === 'landUp')) {
      if (g.map[i] === c.k) return 0;
      let d = 9;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const X = x + dx, Y = y + dy;
        if (X >= 0 && Y >= 0 && X < W && Y < H && g.map[Y * W + X] === c.k) d = Math.min(d, Math.hypot(dx, dy));
      }
      if (d < 9) return d;
    }
    const b = c.mb || c.tb;
    if (!b) return 1e8;
    return 10 + Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));
  }

  // ── reading the still layers ───────────────────────────────────────────────
  const sigS = t => t.siege ? t.siege.p + ',' + t.siege.rgb : '';
  function sameLook(o, n) {
    const a = o.sprite.look, b = n.sprite.look;
    return a.style === b.style && a.tier === b.tier && a.fort === b.fort && String(a.flag) === String(b.flag) &&
      sigS(o) === sigS(n) && (o.blockadeBy || '') === (n.blockadeBy || '') && !!o.revolt === !!n.revolt;
  }
  const quakeNow = () => { const e = G.eventLog && G.eventLog[G.eventLog.length - 1]; return !!e && e.id === QUAKE && e.turn === G.turn; };
  const partsFor = (live, id) => (live || []).filter(L => (L.k === 'town' ? L.t.id : L.id) === id);
  // the old town's own parts on the overlay (its flag, its onager, its galley…), still
  const oldPartsOf = (T, id, flag) => II.mapFx._idle.partsOf(partsFor(T.prevLive, id).filter(L => L.k !== 'envoy'), [], [], true).filter(p => p.kind === 3 && (flag || p.what !== 'flag'));

  // The land's px in box b that changed since the last read (map-land.js): its works let go at rel(x, y), its
  // buildings at relUp(x, y).
  function landClaims(c, b, rel, relUp) {
    if (!_LD || _LD.prev === undefined) return;
    const P = diffPx(grow(b, 3), [[_LD.prev, _LD.ground]]), Q = diffPx(grow(b, 3), [[_LD.prevUp, _LD.up]]);
    if (P.length) claim(c, 'land', P, _LD.prev, rel);
    if (Q.length) claim(c, 'landUp', Q, _LD.prevUp, relUp);
  }

  function* townChanges(T, Rd, out) {
    const before = new Map(T.prevTowns.map(o => [o.id, o])), quake = quakeNow(), g = II.mapRegions.grid();
    for (const n of T.towns) {
      const o = before.get(n.id);
      if (!o || !o.seen || !n.seen || (o.owner === n.owner && o.sig === n.sig)) continue;   // the newly seen: the fog lifting plays them
      yield;
      const lo = o.sprite.look, ln = n.sprite.look, tb = union(townBox(o), townBox(n));
      let main = null;
      if (o.owner !== n.owner || !sameLook(o, n)) {
        let kind = 'plain', actor = n.owner;
        if (o.owner !== n.owner) kind = (lo.flag || ln.flag) ? 'capital' : 'capture';
        else if (ln.tier > lo.tier) kind = 'grow';
        else if (ln.fort > lo.fort) kind = 'walls';
        else if (ln.fort < lo.fort && quake) kind = 'quake';
        else if (n.siege && n.siege.p >= 100 && !(o.siege && o.siege.p >= 100)) { kind = 'breach'; actor = n.siege.by || n.owner; }
        else if (sigS(o) !== sigS(n)) actor = (n.siege || o.siege).by || n.owner;
        else if ((o.blockadeBy || '') !== (n.blockadeBy || '')) actor = n.blockadeBy || o.blockadeBy;
        const c = change(kind, actor, n.id, { o, n, tb, node: [n.x, n.y] });
        const D = diffPx(grow(tb, REACH), [[T.prev, T.data]]);
        if (kind === 'capture' || kind === 'capital') capture(c, D, T, Rd, g);
        else townLook(c, D, T);
        if (kind !== 'plain' || (c.ai && c.L.towns.idx.length)) { out.push(c); main = c; }    // yours, plain: simply there
      }
      if (!!o.envoy !== !!n.envoy) out.push(envoy(n.envoy ? 'posted' : 'recalled', main ? main.actor : II.utils.playerKey(), o, n, T, tb));
      // a harbour built, or a level up that changes its look (map-harbours.js)
      const hlo = o.harbour ? o.harbour.level : 0, hln = n.harbour ? n.harbour.level : 0, ho = o.harbourSite, hn = n.harbourSite;
      if (o.owner === n.owner && hln > hlo && hn && !(ho && ho.A === hn.A && ho.x0 === hn.x0 && ho.y0 === hn.y0)) out.push(harbourBuilt(o, n, T));
    }
  }

  // A town changing hands: the dust, the town under it, the land wiping over, a capital's flags.
  function capture(c, D, T, Rd, g) {
    const capital = c.kind === 'capital', t0 = capital ? 0.45 : 0, swap = t0 + 0.4;
    c.swap = swap; c.after = 0.5;
    c.idle.push({ key: 'town:' + c.at, rel: capital ? swap + 1 : swap });
    claim(c, 'towns', D, T.prev, () => swap);
    const k = g && g.index[c.at];
    if (k && Rd.prevLayer && Rd.layer && Rd.prevProv && Rd.prov) {
      const [nx, ny] = c.node, P = diffPx(grow(g.box[k], 3), [[Rd.prevLayer, Rd.layer], [Rd.prevProv, Rd.prov]]);
      const wipe = (x, y) => swap + Math.max(0, Math.hypot(x - nx, y - ny) + (bay(x, y) - 0.5) * 8) / WIPE;
      claim(c, 'terr', P, Rd.prevLayer, wipe);
      claim(c, 'prov', P, Rd.prevProv, wipe);
      c.k = k;
      landClaims(c, g.box[k], wipe, () => swap);
    }
    c.chipsOn = true;
    c.oldParts = oldPartsOf(T, c.at, false);
    if (capital && II.mapFx.live('idle')) { c.flagOld = flagOf(c.o); c.flagNew = flagOf(c.n); }   // (the flags cut out of the bake)
    c.dust = { box: c.tb, from: t0, life: 1.4, big: capital };
    c.fxBox = dustReach(c.tb);
    c.end = Math.max(c.end, t0 + 1.4, capital ? swap + 1 : 0);
  }
  // A town's look changing in its place: a tier up, walls raised, a breach, the quake, the rest.
  function townLook(c, D, T) {
    const tb = c.tb, inTown = D.filter(i => inBox(tb, i % W, (i / W) | 0));
    const at = { grow: 1, walls: 1, quake: 0.45 }[c.kind] || 0;
    c.swap = at;
    c.idle.push({ key: 'town:' + c.at, rel: at });
    claim(c, 'towns', D, T.prev, () => at);
    if (c.kind === 'grow' || c.kind === 'walls') { const g = II.mapRegions.grid(), k = g && g.index[c.at]; if (k) landClaims(c, g.box[k], () => at, () => at); }
    c.chipsOn = true;
    c.oldParts = oldPartsOf(T, c.at, true);
    if (c.kind === 'grow' || c.kind === 'walls') {
      let M = [];
      if (c.kind === 'walls') {                                     // a fence hugging the new walls
        const s = new Set();
        for (const i of inTown) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) s.add(i + j * W + k);
        M = [...s].map(i => [i % W, (i / W) | 0]);
      } else if (inTown.length) {                                   // a lattice over the part that changes
        const xs = inTown.map(i => i % W), ys = inTown.map(i => (i / W) | 0);
        const b = [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys)];
        for (let y = b[1]; y <= b[3]; y++) for (let x = b[0]; x <= b[2]; x++) M.push([x, y]);
      }
      c.scaffold = M;
      c.dust = { box: tb, from: 0.75, life: 1.1 };
      c.fxBox = union(grow(tb, 2), dustReach(tb));
      c.end = Math.max(c.end, 2.0);
    } else if (c.kind === 'breach') {                               // where the wall gives
      const low = inTown.filter(i => ((i / W) | 0) > tb[1] + 4), pts = low.length ? low : inTown;
      c.burst = pts.length ? [Math.round(pts.reduce((s, i) => s + i % W, 0) / pts.length), Math.round(pts.reduce((s, i) => s + ((i / W) | 0), 0) / pts.length)] : [c.node[0], tb[3] - 2];
      const [gx, gy] = c.burst;
      c.fxBox = [gx - 12, gy - 14, gx + 12, gy + 10];
      c.end = Math.max(c.end, 1.6);
    } else if (c.kind === 'quake') {
      c.lookBox = grow(tb, 2);                                      // the town shakes a px either way
      c.fxBox = grow(tb, 8);
      c.end = Math.max(c.end, 1.3);
    }
  }
  // A harbour built or grown at town n (o as it was), as a town a tier up: scaffolding up over its shape (the basin
  // too), the new harbour under a puff of dust, the scaffolding down; the old one (if any) held till then.
  function harbourBuilt(o, n, T) {
    const boxOfSite = s => [s.x0, s.y0, s.x0 + s.A.rows[0].length - 1, s.y0 + s.A.rows.length - 1];
    const s = n.harbourSite, hb = boxOfSite(s), at = 1;
    let b = hb;
    if (o.harbourSite) b = union(b, boxOfSite(o.harbourSite));
    const c = change('harbour', n.owner, n.id, { o, n, tb: hb, node: [(hb[0] + hb[2]) >> 1, (hb[1] + hb[3]) >> 1] });
    c.swap = at;
    c.idle.push({ key: 'town:' + n.id, rel: at });
    claim(c, 'towns', diffPx(grow(b, 2), [[T.prev, T.data]]), T.prev, () => at);
    c.chipsOn = true;
    c.oldParts = oldPartsOf(T, n.id, true);
    c.scaffold = s.A.cells.map(([i, j]) => [s.x0 + i, s.y0 + j]);
    c.dust = { box: hb, from: 0.75, life: 1.1 };
    c.fxBox = union(grow(hb, 2), dustReach(hb));
    c.end = Math.max(c.end, 2.0);
    return c;
  }
  // An envoy posted or recalled at town n (o as it was); actor: whose turn (the town's change's).
  function envoy(kind, actor, o, n, T, tb) {
    const pk = II.utils.playerKey(), c = change(kind, actor, n.id, { o, n, tb, node: [n.x, n.y] });
    const rec = partsFor(kind === 'posted' ? T.live : T.prevLive, n.id).find(L => L.k === 'envoy') || null;
    const there = kind === 'posted' ? 1.2 : 0.25;
    c.swap = there; c.rec = rec;
    if (kind === 'posted') c.idle.push({ key: 'envoy:' + n.id, rel: 1.5 });
    const E = rec ? [rec.x, rec.y] : [tb[0] - 9, tb[3]];
    claim(c, 'towns', diffPx([E[0] - 12, E[1] - 12, E[0] + 12, E[1] + 2], [[T.prev, T.data]]), T.prev, () => there);
    c.chipsOn = true;
    // the rider: in from (out to) your capital's side, up to 34 art px out, on land
    const cap = typeof window.factionCapitalRegion === 'function' ? window.factionCapitalRegion(pk) : null;
    const cn = cap && nodeArt(cap.id), cls = II.mapTerrain.classes();
    let ux = -1, uy = 0;
    if (cn && (cn[0] !== n.x || cn[1] !== n.y)) { const l = Math.hypot(n.x - cn[0], n.y - cn[1]); ux = (n.x - cn[0]) / l; uy = (n.y - cn[1]) / l; }
    let dist = 34;
    while (dist > 8 && cls && cls[Math.round(E[1] - uy * dist) * W + Math.round(E[0] - ux * dist)] === 0) dist -= 2;
    const side = II.mapHosts.sideOf(pk), rider = II.mapHosts._general(side.pal, side.map, {});
    const S = [E[0] - ux * dist, E[1] - uy * dist];
    c.ride = { E, start: S, east: ux > 0, rider, riderW: mirror(rider) };
    c.rideBox = grow([Math.floor(Math.min(S[0], E[0])) - rider.w, Math.floor(Math.min(S[1], E[1])) - rider.h, Math.ceil(Math.max(S[0], E[0])) + rider.w, Math.ceil(Math.max(S[1], E[1])) + 4], 2);
    c.end = Math.max(c.end, kind === 'posted' ? 1.55 : 1.3);
    return c;
  }

  // The fog lifting: what was shrouded comes out of it, from your nearest host outward — all of it under the veil (map-fx-veil.js), a
  // picture of the land as it was laid over everything else; none of the layers is claimed.
  function* reveal(fresh, T, Rd, Rf, townsFresh, out) {
    if (!Rd.prevShroud || !Rd.shroud) return;
    const ids = fresh.filter(id => placeArt(id)), places = ids.map(placeArt), land = fresh.map(nodeArt).filter(Boolean), isNew = new Set(fresh);
    if (!land.length) return;
    const cx = land.reduce((s, p) => s + p[0], 0) / land.length, cy = land.reduce((s, p) => s + p[1], 0) / land.length;
    let from = [cx, cy], loc = null, bd = 1e9;
    for (const id in (G.armies || {})) {
      const a = G.armies[id];
      if (!a || (a.faction && !II.utils.isPlayerKey(a.faction))) continue;
      const p = placeArt(a.locationId), d = p ? Math.hypot(p[0] - cx, p[1] - cy) : 1e9;
      if (d < bd) { bd = d; from = [p[0], p[1] - 6]; loc = a.locationId; }
    }
    // what belongs to the new land and may stand out over the sea, or land seen before
    const things = [], add = (id, box, px) => { const n = ids.indexOf(id); if (n >= 0 && box) things.push({ n, box: box.map(Math.round), px }); };
    const all = [0, 0, W - 1, H - 1], opaque = (sp, x0, y0, r) => {
      const px = [];
      for (const [x, y] of spritePx(sp, x0, y0)) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) px.push([x + i, y + j]);
      return px;
    };
    if (townsFresh) for (const t of T.towns) if (isNew.has(t.id) && t.sprite) {
      let b = townBox(t);
      const hs = t.harbourSite;
      if (hs) b = union(b, [hs.x0, hs.y0, hs.x0 + hs.A.rows[0].length - 1, hs.y0 + hs.A.rows.length - 1]);
      add(t.id, b, diffPx(b, [[T.prev, T.data]]).map(i => [i % W, (i / W) | 0]));
    }
    for (const d of II.mapHosts && II.mapHosts.drawn ? II.mapHosts.drawn() : []) if (isNew.has(d.m.locationId) && !II.mapFx._veil.mine(d.m)) {
      const x0 = Math.round(d.x0), y0 = Math.round(d.y0);
      add(d.m.locationId, grow(boxOf(d.sp, x0, y0), 1), opaque(d.sp, x0, y0, 1));
    }
    for (const l of II.mapWar && II.mapWar.laid ? II.mapWar.laid() : []) if (isNew.has(l.b.at)) add(l.b.at, grow(boxOf(l.sp, l.x0, l.y0), 2), opaque(l.sp, l.x0, l.y0, 2));
    const keep = [];
    if (chipsDrawn()) for (const r of G.regions) {
      const rect = chipRect(r, all);
      if (rect) { if (isNew.has(r.id)) add(r.id, rect); else keep.push(rect); }
    }
    const was = (a, z) => (a === undefined ? z : a), LD = _LD || {};
    const now = { shroud: Rd.shroud, terr: Rd.layer, prov: Rd.prov, towns: T.data, war: II.mapWar && II.mapWar.data ? II.mapWar.data() : null, up: LD.up || null };
    const old = { shroud: Rd.prevShroud, terr: Rd.prevLayer || Rd.layer, prov: Rd.prevProv || Rd.prov, towns: townsFresh ? T.prev : T.data, up: was(LD.prevUp, LD.up) || null,
      land: was(LD.prev, LD.ground) || null, road: Rf ? was(Rf.prev, Rf.data) || null : null };
    const v = yield* II.mapFx._veil.make({ fresh, places, from, speed: LIFT, dither: bay, old, now, things, keep });
    if (!v) return;
    const c = change('reveal', II.utils.playerKey(), loc, { after: loc != null ? 0 : null, veil: v, end: v.end });
    ids.forEach((id, n) => { const p = places[n]; c.idle.push({ key: 'town:' + id, rel: II.mapFx._veil.clearAt(v, p[0], p[1]) || 0 }); });
    // the land it lifts off had no look before: a town taken beside it, whose land is held in the box round it, leaves it be
    // (it stood there without its colours, in a square, till the wipe came by)
    for (const q of out) for (const L of SHARED) if (q.L[L]) { yield; unclaim(q, L, i => II.mapFx._veil.dark(v, i % W, (i / W) | 0)); }
    out.push(c);
  }
  // When a change under a veil may be seen: s after which the dark is off its place; null: still to set off; 0: none lies there.
  function clearFor(c) {
    const b = c.mb || c.tb, at = [c.node, b && [(b[0] + b[2]) / 2, b[3]], !c.node && !b ? placeArt(c.at) : null].filter(Boolean);
    let s = 0;
    for (const q of _changes) {
      if (!q.veil || q === c) continue;
      for (const p of at) {
        const r = II.mapFx._veil.clearAt(q.veil, p[0], p[1]);
        if (r == null) continue;
        if (q.s == null) return null;
        s = Math.max(s, q.s + r + 0.15);
      }
    }
    return s;
  }

  // A battle's fresh mark: dust (spray), a flash in the winner's colour, the mark rising out of it.
  function battle(l, out) {
    const b = l.b, win = b.win === 'att' ? b.att : b.def;
    const c = change('battle', b.att || win, b.at, { after: 0, mark: l, win });
    const box = boxOf(l.sp, l.x0, l.y0), h = l.sp.h, rise = 0.15;
    // the mark's px and the 2 round them: the replay's ring (map-war.js), laid round it on its faction's card, rises
    // with it rather than showing at once round empty ground
    const held = new Set();
    for (const [x, y] of spritePx(l.sp, l.x0, l.y0)) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < W && Y < H) held.add(Y * W + X);
    }
    const px = [...held].sort((p, q) => p - q);
    claim(c, 'war', px, null, () => rise + 0.5);
    c.idle.push({ key: 'battle:' + l.key, rel: rise + 0.5 });
    c.rise = y => rise + (box[3] - y) / h * 0.5;
    c.mb = box;
    const cx = (box[0] + box[2]) >> 1;
    c.fxBox = union(dustReach([box[0] + 1, box[3] - 3, box[2] - 1, box[3] + 1], 0.55), [cx - 10, box[3] - 16, cx + 10, box[3] + 4]);
    c.end = Math.max(c.end, 1.25);
    out.push(c);
  }

  // A road built (map-roads.js): the stone runs out from its town along each half, and on into a
  // neighbour's half it now meets, ROAD px a second, a little dust kicked up behind it. The new px
  // are walked from the builders' towns (8 ways, over the new stone only), each going to the nearest;
  // a kerb goes with the stone beside it. Towns newly seen with a road: the fog lifting plays them.
  function roadChanges(Rf, out) {
    const now = Rf.data, prev = Rf.prev;
    if (!now) return;
    const fresh = i => alphaAt(now, i) === 255 && alphaAt(prev, i) !== 255;   // stone that wasn't
    const steps = new Map(), by = new Map(), queue = [];
    for (const id of Rf.fresh) {
      const p = nodeArt(id), i = p ? p[1] * W + p[0] : -1;
      if (i < 0 || !fresh(i) || steps.has(i)) continue;
      steps.set(i, 0); by.set(i, id); queue.push(i);
    }
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q], x = i % W, s = steps.get(i) + 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = i + dy * W + dx;
        if ((!dx && !dy) || x + dx < 0 || x + dx >= W || j < 0 || j >= W * H || steps.has(j) || !fresh(j)) continue;
        steps.set(j, s); by.set(j, by.get(i)); queue.push(j);
      }
    }
    if (!queue.length) return;
    const b = grow(pxBox(queue), 1), D = diffPx(b, [[prev || null, now]]);
    const per = new Map();                                          // builder → { idx, rel }
    for (const i of D) {
      let s = steps.get(i), id = by.get(i);
      if (s == null) {                                              // a kerb: as the stone beside it
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const j = i + dy * W + dx, sj = steps.get(j);
          if (sj != null && (s == null || sj < s)) { s = sj; id = by.get(j); }
        }
      }
      if (s == null) continue;                                      // not a builder's (a town newly seen)
      let e = per.get(id);
      if (!e) per.set(id, e = { idx: [], rel: new Map() });
      e.idx.push(i); e.rel.set(i, ROAD_LEAD + s / ROAD);
    }
    for (const [id, e] of per) {
      const r = R(id), c = change('road', r ? r.owner : II.utils.playerKey(), id, { node: nodeArt(id) });
      claim(c, 'road', e.idx, prev, (x, y) => e.rel.get(y * W + x));
      c.chipsOn = true;
      c.trail = [];                                                 // the dust: every 4th px of new stone, off the town
      for (const i of e.idx) { const s = steps.get(i); if (s != null && s > 6 && s % 4 === 0) c.trail.push([i % W, (i / W) | 0, e.rel.get(i)]); }
      c.fxBox = grow(pxBox(e.idx), 10);
      for (const t of c.trail) c.end = Math.max(c.end, t[2] + ROAD_DUST);
      out.push(c);
    }
  }

  // After each base paint (map-view.js → II.mapFx.afterPaint): what changed since the last bake.
  function afterPaint() {
    unread();
    for (const _ of read()) { /* at once */ }
  }
  // A reading begun ahead (ahead, below) and not ended: what it had noted put back, for the next to read it all.
  let _was = null;
  function unread() {
    _todo = null;
    if (_was && _live) ({ _ground, _groundTurn, _year, _townsRev, _ex, _laid, _battles } = _was);
    _was = null;
  }
  // The reading itself, yielding between a town and the next: played a piece a frame ahead of a turn's paint, else at once.
  function* read() {
    if (_mode === 'data') { _mode = '2d'; _live = false; }          // back from the 3D map's reads: a fresh start
    const MR = II.mapRegions, MT = II.mapTowns;
    if (!II.mapFx.live('changes') || typeof G === 'undefined' || !G || !MR || !MR.fxData || !MT || !MT.fxData) {
      if (_live) { _live = false; reset(); }
      return;
    }
    const T = MT.fxData(), Rd = MR.fxData(), war = II.mapWar && II.mapWar.laid ? II.mapWar.laid() : [];
    const RD = II.mapRoads && II.mapRoads.fxData ? II.mapRoads : null, Rf = RD ? RD.fxData() : null;
    const ex = window._fogEnabled && G.fog && G.fog.explored instanceof Set ? G.fog.explored : null;
    const gd = II.mapTerrain.pixels();
    const LDsrc = II.mapLand && II.mapLand.fxData ? II.mapLand : null;
    _LD = LDsrc ? LDsrc.fxData() : null;
    if (!_live || G.regions !== _regions) {                          // a load, a new campaign: a fresh start
      _live = true; _regions = G.regions; reset();
      _townsRev = T.rev; _laid = war; _battles = new Set(war.filter(l => !l.age).map(l => l.key)); _ex = ex ? new Set(ex) : null;
      _ground = gd; _groundTurn = G.turn;
      MR.dropPrev();
      if (RD) RD.dropPrev();
      if (MT.dropPrev) MT.dropPrev();
      if (LDsrc) LDsrc.dropPrev();
      return;
    }
    if (gd !== _ground) {                                            // the year turned: the new season dissolves in
      if (_ground && gd && G.turn !== _groundTurn) {
        const oldLand = _LD ? (_LD.prev !== undefined ? _LD.prev : _LD.ground) : null;
        _year = II.mapFx._season.make(_ground, oldLand, look); _rev++; II.mapFx.wake();
      }
      _ground = gd; _groundTurn = G.turn;
    }
    const ready = !!(gd && Rd.layer && Rd.prov && T.data), out = [];
    const townsFresh = T.rev !== _townsRev && !!T.prev && !!T.prevTowns;
    if (ready && townsFresh && T.prevTowns.length) yield* townChanges(T, Rd, out);
    _townsRev = T.rev;
    if (ex && _ex && ex.size !== _ex.size && ready) yield* reveal([...ex].filter(id => !_ex.has(id)), T, Rd, Rf, townsFresh, out);
    _ex = ex ? new Set(ex) : null;
    if (war !== _laid) {
      _laid = war; _warRev++;
      for (const l of war) if (!l.age && !_battles.has(l.key)) { _battles.add(l.key); if (ready) battle(l, out); }
    }
    if (ready && Rf && Rf.prev !== undefined && Rf.fresh.length) roadChanges(Rf, out);
    yield;
    yield* share(out);
    for (const c of out) { yield; if (c.veil) continue; if (c.chipsOn) chipsOver(c); finish(c); }
    MR.dropPrev();
    if (RD) RD.dropPrev();
    if (MT.dropPrev) MT.dropPrev();
    if (LDsrc) LDsrc.dropPrev();
    if (out.length) { _changes.push(...out); _rev++; _holdRev++; II.mapFx.wake(); restSoon(); }
  }

  // ── their turn ─────────────────────────────────────────────────────────────
  // Sets a change off at t + lead — after the march that brings it, if one is on its way.
  function start(c, t, lead) {
    let s = t + lead;
    if (c.after != null && II.mapFx.arrival) {
      const a = II.mapFx.arrival(c.at, c.actor);
      if (a === 'held') return false;
      if (a != null) s = Math.max(t, a) + c.after;
    }
    if (!c.veil) {                                                   // nothing plays in the dark: once it is off its place
      const clear = clearFor(c);
      if (clear == null) return false;
      s = Math.max(s, clear);
    }
    c.s = s;
    // a town of yours lost: its sound as the dust rises over it (a town you take has its battle's card); one you gave —
    // restored to its people, granted to a subject — is good news
    if ((c.kind === 'capture' || c.kind === 'capital') && !c.heard && c.o && II.utils.isPlayerKey(c.o.owner) && !II.utils.isPlayerKey(c.n.owner)) {
      c.heard = true;
      const cue = (R(c.at) || {})._given ? 'townGiven' : 'townLost';
      setTimeout(() => II.audio.play(cue), Math.max(0, (s - t) * 1000));
    }
    return true;
  }
  function tick(ms) {
    if (_year) {                                                     // the year: at once, once the map is in view
      const Y = _year;
      if (Y.s == null) { if (II.mapFx.showing()) { Y.s = ms / 1000; _rev++; } }
      else if (ms / 1000 >= Y.s + SEASON) { _year = null; _rev++; }
    }
    if (!_changes.length) return;
    const t = ms / 1000, rep = II.aiReplay, active = !!(rep && rep.active && rep.active()), cur = active && rep.current ? rep.current() : null;
    const coming = !!(rep && rep.coming && rep.coming());
    let changed = false, holds = false;
    for (const c of _changes.slice()) {
      if (c.s == null) {
        if (c.moment) { if (II.mapFx.moments.holds(c, t)) continue; c.moment = false; }   // its visit's, or where it is
        if (!c.ai) { if (II.mapFx.showing() && start(c, t, 0)) changed = true; continue; }
        if (active) c.sawReplay = true;
        if (cur === c.actor) { if (start(c, t, CARD_LEAD)) changed = true; }
        else if (!active && c.sawReplay) {
          if (rep.skipped && rep.skipped()) { _changes.splice(_changes.indexOf(c), 1); changed = true; }   // skipped: it lands
          else if (start(c, t, 0)) changed = true;
        } else if (!active && !coming && t - c.heldAt > HOLD_MS / 1000 && start(c, t, 0)) changed = true;
      } else if (t >= c.s + c.end) { _changes.splice(_changes.indexOf(c), 1); changed = true; }
      else for (const h of c.idle) if (!h.done && t >= c.s + h.rel) { h.done = true; holds = true; }
    }
    if (changed) { _rev++; _holdRev++; }
    else if (holds) _holdRev++;
  }

  // Is a part of the overlay held back by a change ('town:<id>', 'envoy:<id>', 'battle:<key>')?
  function holding(key) {
    if (!_changes.length) return false;
    const t = performance.now() / 1000;
    for (const c of _changes) for (const h of c.idle) if (h.key === key && (c.s == null || t < c.s + h.rel)) return true;
    return false;
  }

  // Calls cb once your changes on the map have played — a pop-up after a capture waits for them
  // (settlement.js): from the next base paint read, capped at WAIT_MS; at once with them off.
  function whenPlayed(cb) {
    if (!II.mapFx.live('changes')) { cb(); return; }
    const t0 = performance.now();
    const poll = () => {
      const now = performance.now(), t = now / 1000;
      const busy = II.mapFx.live('changes') && _changes.some(c => !c.ai && !c.moment && (c.s == null || t < c.s + c.end));
      if (busy && now - t0 < WAIT_MS) setTimeout(poll, 100); else cb();
    };
    setTimeout(poll, 200);
  }

  // ── the old look ───────────────────────────────────────────────────────────
  // This frame's stack: the layers' px as the base draws them now, the region marks, the province
  // lines' alpha.
  function env() {
    // (the shroud as last painted: asked for here, that of land just come into sight was made at once, in the midst of the map's steps for it)
    const MR = II.mapRegions, Rd = MR.fxData(), shroudOn = typeof fogActive === 'function' && fogActive() && !!Rd.shroud;
    let provA = Math.max(0, Math.min(1, (mapDetailBlend() - 0.5) * 2));
    if (provA <= 0.02) provA = 0;
    const RD = II.mapRoads, roadsA = RD ? RD.alpha() : 0;
    return { ground: II.mapTerrain.pixels(), year: _year, g: MR.grid(), marks: new Map(),
      now: [Rd.layer, provA ? Rd.prov : null, shroudOn ? Rd.shroud : null, II.mapTowns.fxData().data, II.mapWar && II.mapWar.data ? II.mapWar.data() : null],
      k: [1, provA, 1, 1, 1], roads: roadsA > 0 && RD ? RD.pixels() : null, roadsK: roadsA,
      land: II.mapLand && II.mapLand.layers ? II.mapLand.layers() : null };
  }
  // The region mark over region k as drawTerritoryLayer draws it: the
  // orders' lit place or the selection's outline (the hover's is map-hover.js's, over the map).
  function marksOf(E, k) {
    let m = E.marks.get(k);
    if (m) return m;
    const id = E.g.ids[k], region = id != null && R(id), MR = II.mapRegions;
    m = { top: null };
    if (region && _fogExplored(id)) {
      const lit = II.armyOrders && II.armyOrders.kindOf(id);
      const sel = G.selected === id;
      if (lit && !sel) m.top = MR._mark(id, lit);
      else if (sel) m.top = MR._mark(id, 'sel');
    }
    E.marks.set(k, m);
    return m;
  }
  // Does the year turning still show the last season's ground at art px i (x, y) at t — and is it
  // other than the season's there (gd)?
  const _LDnow = () => (II.mapLand && II.mapLand.layers ? II.mapLand.layers().ground : null);
  function yearHolds(Y, gd, i, x, y, t) {
    const o = i * 4;
    return (Y.s == null || t < Y.s + bay(x, y) * SEASON) && (Y.old[o] !== gd[o] || Y.old[o + 1] !== gd[o + 1] || Y.old[o + 2] !== gd[o + 2] ||
      (!!Y.oldLand && II.mapTiles.differs(Y.oldLand, _LDnow(), x, y)));
  }
  // The colour at art px i (x, y; c's px j, or -1) as the map shows it at t — the base's stack, on
  // the ground as the year turning still holds it, each layer as an earlier change overlapping c
  // still holds it, else as c does, else as now — into rgb. → what is held (bits by LAYERS' order;
  // 4: the shroud; 32: the last season's ground; 64: a road still to be laid; 128, 256: the land's works and buildings
  // as they were). E.now: the layers now (null: not drawn), E.k:
  // their alphas.
  function stackAt(E, c, j, i, x, y, t, rgb) {
    const o = i * 4, bf = c.before, last = !!E.year && yearHolds(E.year, E.ground, i, x, y, t), gd = last ? E.year.old : E.ground;
    let r = gd[o], g = gd[o + 1], b = gd[o + 2], held = last ? 32 : 0;
    const k = E.g.map[i], mk = k ? marksOf(E, k) : null, MT = II.mapTiles;
    // the land (map-land.js): name 'land' or 'landUp', bit, now → its px over r, g, b as a change holds it, else as now
    const land = (name, bit, now) => {
      let src = now ? MT.atXY(now, x, y) : null, p = MT.O[0];
      for (let q = 0; q < bf.length; q++) {
        const ch = bf[q], lq = ch[name];
        if (!lq || !inBox(ch.box, x, y)) continue;
        const kk = bsearch(ch.px, i);
        if (kk >= 0 && lq.rel[kk] >= 0 && (ch.s == null || t < ch.s + lq.rel[kk])) { src = lq.old; p = kk * 4; held |= bit; break; }
      }
      if (!(held & bit) && j >= 0 && c[name] && c[name].rel[j] >= 0 && (c.s == null || t < c.s + c[name].rel[j])) { src = c[name].old; p = j * 4; held |= bit; }
      const al = src ? src[p + 3] / 255 : 0;
      if (al) { r += (src[p] - r) * al; g += (src[p + 1] - g) * al; b += (src[p + 2] - b) * al; }
    };
    if (E.land) land('land', 128, last && E.year.oldLand ? E.year.oldLand : E.land.ground);
    for (let n = 0; n < 5; n++) {
      if (n === 1 && E.roads) {                                      // the roads (map-roads.js): over the territory, as a road
        let src = MT.atXY(E.roads, x, y), p = MT.O[0];               // still being laid holds them, else as now (tiles)
        for (let q = 0; q < bf.length; q++) {
          const ch = bf[q], lq = ch.road;
          if (!lq || !inBox(ch.box, x, y)) continue;
          const kk = bsearch(ch.px, i);
          if (kk >= 0 && lq.rel[kk] >= 0 && (ch.s == null || t < ch.s + lq.rel[kk])) { src = lq.old; p = kk * 4; held |= 64; break; }
        }
        if (!(held & 64) && j >= 0 && c.road && c.road.rel[j] >= 0 && (c.s == null || t < c.s + c.road.rel[j])) { src = c.road.old; p = j * 4; held |= 64; }
        const al = src ? src[p + 3] / 255 * E.roadsK : 0;
        if (al) { r += (src[p] - r) * al; g += (src[p + 1] - g) * al; b += (src[p + 2] - b) * al; }
      }
      if (mk && n === 2) {                                           // the region mark, over the province lines
        const m = mk.top;
        if (m) {
          const mx = x - m.x, my = y - m.y;
          if (mx >= 0 && my >= 0 && mx < m.w && my < m.h) {
            const p = (my * m.w + mx) * 4, al = m.data[p + 3] / 255;
            if (al) { r += (m.data[p] - r) * al; g += (m.data[p + 1] - g) * al; b += (m.data[p + 2] - b) * al; }
          }
        }
      }
      if (n === 3 && E.land) land('landUp', 256, E.land.up);      // the land's buildings, just before the towns
      const now = E.now[n];
      if (!now && n !== 4) continue;                                 // (a layer not drawn; the war marks may be held while none is)
      let src = now ? MT.atXY(now, x, y) : null, p = MT.O[0], hold = false;   // the layer now (tiles)
      for (let q = 0; q < bf.length; q++) {
        const ch = bf[q], lq = ch.lay[n];
        if (!lq || !inBox(ch.box, x, y)) continue;
        const kk = bsearch(ch.px, i);
        if (kk >= 0 && lq.rel[kk] >= 0 && (ch.s == null || t < ch.s + lq.rel[kk])) { src = lq.old; p = kk * 4; hold = true; break; }
      }
      if (!hold && j >= 0) {
        const lc = c.lay[n];
        if (lc && lc.rel[j] >= 0 && (c.s == null || t < c.s + lc.rel[j])) { src = lc.old; p = j * 4; hold = true; }
      }
      if (hold) held |= 1 << n;
      if (!src) continue;
      const al = src[p + 3] / 255 * E.k[n];
      if (al) { r += (src[p] - r) * al; g += (src[p + 1] - g) * al; b += (src[p + 2] - b) * al; }
    }
    rgb[0] = (r + 0.5) | 0; rgb[1] = (g + 0.5) | 0; rgb[2] = (b + 0.5) | 0;
    return held;
  }
  const detail = () => mapDetailBlend() >= DETAIL;
  // The hosts standing in box b now (II.mapHosts.drawn()): a mask of their opaque px.
  function hostMask(b) {
    const w = b[2] - b[0] + 1, h = b[3] - b[1] + 1, m = new Uint8Array(w * h);
    for (const d of (II.mapHosts && II.mapHosts.drawn ? II.mapHosts.drawn() : [])) {
      const sp = d.sp;
      if (d.x0 > b[2] || d.y0 > b[3] || d.x0 + sp.w <= b[0] || d.y0 + sp.h <= b[1]) continue;
      for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
        const X = d.x0 + x - b[0], Y = d.y0 + y - b[1];
        if (X >= 0 && Y >= 0 && X < w && Y < h && sp.data[(y * sp.w + x) * 4 + 3]) m[Y * w + X] = 1;
      }
    }
    return m;
  }
  // what else the old look is drawn from: the selection, the zoom's fade, the layers'
  // bakes, the hosts' places
  const stackKey = () => { const Rd = II.mapRegions.fxData(); return [G.selected, Math.round(mapDetailBlend() * 50),
    Rd.rev, Rd.shroudRev, II.mapTowns.fxData().rev, _warRev, II.mapRoads ? II.mapRoads.rev() : 0].join(','); };   // (the stack alone, without the hosts)
  const envKey = () => stackKey() + ',' + (II.mapHosts && II.mapHosts.drawnRev ? II.mapHosts.drawnRev() : 0);
  const playing = (c, t) => c.s != null && t >= c.s - 0.05 && t < c.s + c.end;
  const pre = (c, t) => c.s == null || t < c.s + c.swap;            // the town still as it was
  const chipAlpha = id => (G.selected === id || (typeof _hoverRegionId !== 'undefined' && _hoverRegionId === id)) ? 1 : mapDetailBlend();
  // whose region r's chip shows at t: its old owner's while a change of hands there is to come
  function ownerAt(r, t) {
    for (const c of _changes) if ((c.kind === 'capture' || c.kind === 'capital') && c.at === r.id && pre(c, t)) return c.o.owner;
    return r.owner;
  }

  // Which of c's own layers hold its px j at t, and the last season's ground (the bits stackAt
  // returns, with no earlier change over it).
  function ownHeld(E, c, j, t) {
    let held = 0;
    for (let n = 0; n < 5; n++) {
      const lc = c.lay[n];
      if (lc && lc.rel[j] >= 0 && (E.now[n] || n === 4) && (c.s == null || t < c.s + lc.rel[j])) held |= 1 << n;
    }
    if (c.road && c.road.rel[j] >= 0 && E.roads && (c.s == null || t < c.s + c.road.rel[j])) held |= 64;
    if (c.land && c.land.rel[j] >= 0 && E.land && (c.s == null || t < c.s + c.land.rel[j])) held |= 128;
    if (c.landUp && c.landUp.rel[j] >= 0 && E.land && (c.s == null || t < c.s + c.landUp.rel[j])) held |= 256;
    if (E.year) { const i = c.px[j]; if (yearHolds(E.year, E.ground, i, i % W, (i / W) | 0, t)) held |= 32; }
    return held;
  }

  // Change c's px colours, kept while the stack under it stays the same: the layers' squares its box lies on, by a number each
  // (a layer made anew keeps the squares nothing changed in; by the layers' own counters a battle's ring for the replay's card,
  // far off, had them all worked out again).
  const _nums = new WeakMap();
  let _num = 0;
  const numOf = o => { if (!o) return 0; let n = _nums.get(o); if (!n) _nums.set(o, n = ++_num); return n; };
  function stackIn(E, b) {
    const SH = II.mapTiles.SH, sets = E.now.concat(E.roads, E.land ? [E.land.ground, E.land.up] : []), out = [G.selected, Math.round(mapDetailBlend() * 50), E.k[1], E.roadsK, numOf(E.year)];
    for (const s of sets) if (s) for (let ty = Math.max(0, b[1]) >> SH; ty <= Math.min(H - 1, b[3]) >> SH; ty++) for (let tx = Math.max(0, b[0]) >> SH; tx <= Math.min(W - 1, b[2]) >> SH; tx++) out.push(numOf(s.tiles[ty * s.tw + tx])); else out.push('-');
    return out.join();
  }
  function memoOf(c, E) {
    const key = stackIn(E, c.box), n = c.px.length;
    if (!c.memo || c.memo.key !== key) c.memo = { key, held: new Int16Array(n).fill(-1), rgb: new Uint8Array(n * 3) };
    return c.memo;
  }
  // The changes before c whose old look may lie over c's, and which of c's px they hold too (a byte a px; null: none). Two towns taken
  // side by side had each px of both worked out anew every frame, all for the few they share (2026-12-25).
  const NONE = [];
  function beforeOf(c) { const at = _changes.indexOf(c); return at <= 0 ? NONE : _changes.slice(0, at).filter(q => q.box && q.px && meets(q.box, c.box)); }
  // → { any: a byte a px of c's, 1 where one of `before` holds it too (null: none), at: by each of `before`, c's px in its list, -1 not there }
  function overOf(c, before) {
    const key = before.map(q => q.id).join();
    if (c.overKey === key) return c.over;
    const n = c.px.length, at = before.map(() => null);
    let any = null;
    before.forEach((q, b) => {
      for (let i = 0, j = 0; i < n && j < q.px.length;) {
        if (c.px[i] < q.px[j]) i++;
        else if (c.px[i] > q.px[j]) j++;
        else {
          if (!at[b]) at[b] = new Int32Array(n).fill(-1);
          at[b][i] = j; (any = any || new Uint8Array(n))[i] = 1; i++; j++;
        }
      }
    });
    c.overKey = key;
    return (c.over = { any, at });
  }
  // The colours of c's px todo[from … to) (numbers in c.px, ascending) into m.rgb, what is held of each into its return, as stackAt works
  // out one: the same layers the same way, but each layer's square looked up once for all its px, and no px sought in another change's
  // list. A px of stackAt's cost 1 µs of a phone's, and a turn's changes hold up to 0.1 million (2026-12-25).
  const _heldNow = new Int16Array(4096);
  function colourAll(E, c, m, todo, from, to, before, over, t) {
    const SH = II.mapTiles.SH, M = II.mapTiles.T - 1, tw = E.now[0] ? E.now[0].tw : Math.ceil(W / II.mapTiles.T), Y = E.year;
    // the layers in the base's order; own, and those of the earlier changes: { rel, old, at (null: c's own numbers), s (when it set off) }
    const lays = [], add = (bit, now, k, of) => {
      const holds = [];
      if (over && over.any) before.forEach((q, b) => { const l = of(q); if (l && over.at[b]) holds.push({ rel: l.rel, old: l.old, at: over.at[b], s: q.s }); });
      const l = of(c);
      if (l) holds.push({ rel: l.rel, old: l.old, at: null, s: c.s });
      lays.push({ bit, now, k, holds, d: null, one: false, alt: null });
    };
    if (E.land) add(128, E.land.ground, 1, q => q.land);
    if (E.now[0]) add(1, E.now[0], E.k[0], q => q.lay[0]);
    if (E.roads) add(64, E.roads, E.roadsK, q => q.road);
    if (E.now[1]) add(2, E.now[1], E.k[1], q => q.lay[1]);
    const markAt = lays.length;
    if (E.now[2]) add(4, E.now[2], E.k[2], q => q.lay[2]);
    if (E.land) add(256, E.land.up, 1, q => q.landUp);
    if (E.now[3]) add(8, E.now[3], E.k[3], q => q.lay[3]);
    add(16, E.now[4], E.k[4], q => q.lay[4]);
    const g = E.ground, map = E.g.map, rgb = m.rgb, L = lays.length;
    let sq = -1, kWas = -1, mark = null;
    for (let u = from; u < to; u++) {
      const j = todo[u], i = c.px[j], x = i % W, y = (i / W) | 0, k = (y >> SH) * tw + (x >> SH), p = ((y & M) << SH) + (x & M);
      if (k !== sq) {
        sq = k;
        for (let n = 0; n < L; n++) { const l = lays[n], q = l.now ? l.now.tiles[k] : null; l.d = q ? q.d || q.u4 : null; l.one = !!q && !q.d; }
        if (E.land && Y && Y.oldLand) { const q = Y.oldLand.tiles[k]; lays[0].alt = q ? { d: q.d || q.u4, one: !q.d } : { d: null, one: false }; }
      }
      const last = !!Y && yearHolds(Y, g, i, x, y, t), gd = last ? Y.old : g, o = i * 4;
      let r = gd[o], gr = gd[o + 1], b = gd[o + 2], held = last ? 32 : 0;
      for (let n = 0; n < L; n++) {
        if (n === markAt) {                                         // the region mark, over the province lines
          const kr = map[i];
          if (kr !== kWas) { kWas = kr; mark = kr ? marksOf(E, kr).top : null; }
          if (mark) {
            const mx = x - mark.x, my = y - mark.y;
            if (mx >= 0 && my >= 0 && mx < mark.w && my < mark.h) {
              const e = (my * mark.w + mx) * 4, al = mark.data[e + 3] / 255;
              if (al) { r += (mark.data[e] - r) * al; gr += (mark.data[e + 1] - gr) * al; b += (mark.data[e + 2] - b) * al; }
            }
          }
        }
        const l = lays[n], hs = l.holds;
        let src = l.d, e = l.one ? 0 : p << 2;
        if (n === 0 && last && l.alt && l.bit === 128) { src = l.alt.d; e = l.alt.one ? 0 : p << 2; }
        for (let h = 0; h < hs.length; h++) {
          const q = hs[h], kk = q.at ? q.at[j] : j;
          if (kk >= 0 && q.rel[kk] >= 0 && (q.s == null || t < q.s + q.rel[kk])) { src = q.old; e = kk << 2; held |= l.bit; break; }
        }
        if (!src) continue;
        const al = src[e + 3] / 255 * l.k;
        if (al) { r += (src[e] - r) * al; gr += (src[e + 1] - gr) * al; b += (src[e + 2] - b) * al; }
      }
      const e = j * 3;
      rgb[e] = (r + 0.5) | 0; rgb[e + 1] = (gr + 0.5) | 0; rgb[e + 2] = (b + 0.5) | 0;
      _heldNow[u - from] = held;
    }
  }
  // Change c's colours worked out before it is drawn, in steps.
  const LOOK_STEP = 1024;
  function* lookAhead(c) {
    const E = env(), m = memoOf(c, E), over = overOf(c, beforeOf(c)), t = performance.now() / 1000, todo = [];
    for (let j = 0; j < c.px.length; j++) if (m.held[j] === -1 && !(over.any && over.any[j])) todo.push(j);
    for (let a = 0; a < todo.length; a += LOOK_STEP) {
      yield;
      const z = Math.min(todo.length, a + LOOK_STEP);
      colourAll(E, c, m, todo, a, z, NONE, null, t);
      for (let u = a; u < z; u++) m.held[todo[u]] = _heldNow[u - a];
    }
  }
  // …those still to play, wherever they are, a few ms a frame while the map stands: the replay's camera comes to them one by one, and
  // each was worked out as it came into view.
  const REST_MS = 4;
  let _rest = 0;
  function restSoon() {
    if (_rest) return;
    const it = (function* () { for (const c of _changes.slice()) if (c.s == null && _changes.includes(c)) { if (c.veil) yield* II.mapFx._veil.fill(c.veil); else if (c.px && c.box) yield* lookAhead(c); } })();
    const step = () => {
      _rest = 0;
      if (!_live || !_changes.length || !detail()) return;
      if (!II.map.cameraMoving()) {
        const end = performance.now() + REST_MS;
        let r;
        do r = it.next(); while (!r.done && performance.now() < end);
        if (r.done) return;
      }
      _rest = requestAnimationFrame(step);
    };
    _rest = requestAnimationFrame(step);
  }
  function oldLookPart(c) {
    return {
      kind: 3, what: 'old look', z: -1, box: c.box, overHosts: true,   // (it keeps off the hosts itself, exactly: hostMask)
      fast: t => playing(c, t),
      frame: t => (detail() ? 1 : 0) + '|' + (c.s == null ? 'held' : playing(c, t) ? Math.floor(t * FPS) : 'done') + '|' + envKey(),
      paint(put, t) {
        if (!detail() || (c.s != null && t >= c.s + c.end)) return;
        const E = env(), b = c.box, w = b[2] - b[0] + 1, hosts = hostMask(b), rgb = [0, 0, 0], n = c.px.length;
        const before = beforeOf(c), over = overOf(c, before);
        // each px's colour kept while its held layers and the stack under it stay the same — but where an earlier change holds it too
        const memo = memoOf(c, E), any = over.any, todo = [];
        if (c.cover && !c.covered) { c.covered = new Uint8Array(n); for (let i = 0, j = 0; i < n && j < c.cover.length;) { if (c.px[i] < c.cover[j]) i++; else if (c.px[i] > c.cover[j]) j++; else { c.covered[i] = 1; i++; j++; } } }
        const cover = c.covered, held = c.heldBy && c.heldBy.length === n ? c.heldBy : (c.heldBy = new Int16Array(n));
        for (let j = 0; j < n; j++) {
          const alone = !any || !any[j];
          held[j] = 0;
          if (alone && c.s != null && t >= c.s + c.last[j] && !(cover && cover[j])) continue;   // let go
          held[j] = alone ? ownHeld(E, c, j, t) : -1;
          if (!alone || ((held[j] || (cover && cover[j])) && memo.held[j] !== held[j])) todo.push(j);
        }
        for (let a = 0; a < todo.length; a += LOOK_STEP) {
          const z = Math.min(todo.length, a + LOOK_STEP);
          colourAll(E, c, memo, todo, a, z, before, over, t);
          for (let u = a; u < z; u++) { const j = todo[u]; held[j] = _heldNow[u - a]; if (!any || !any[j]) memo.held[j] = held[j]; }
        }
        for (let j = 0; j < n; j++) {
          const h = held[j];
          if (!h && !(cover && cover[j])) continue;
          const i = c.px[j], x = i % W, y = (i / W) | 0;
          if (hosts[(y - b[1]) * w + x - b[0]] && !(h & 4)) continue;         // a host standing there now (not under the old shroud)
          rgb[0] = memo.rgb[j * 3]; rgb[1] = memo.rgb[j * 3 + 1]; rgb[2] = memo.rgb[j * 3 + 2];
          put(x, y, rgb);
        }
        c.before = before;
        if (pre(c, t)) for (const p of c.oldParts) p.paint(put, t, true);
        if (c.kind === 'quake' && c.s != null && t >= c.s && t < c.s + 0.65) {   // the town shakes
          const dx = Math.floor(t * 16) % 2 ? 1 : -1, tb = grow(c.tb, 1);
          for (let y = tb[1]; y <= tb[3]; y++) for (let x = tb[0]; x <= tb[2]; x++) {
            const i = y * W + x, X = x + dx;
            if (X < b[0] || X > b[2] || hosts[(y - b[1]) * w + X - b[0]]) continue;
            stackAt(E, c, bsearch(c.px, i), i, x, y, t, rgb);
            put(X, y, rgb);
          }
        }
        c.before = [];
      },
      // the name chips over it, as the base draws them (a town still to change hands in its old colour)
      vector(ctx, t) {
        if (!c.chips.length || !detail() || (c.s != null && t >= c.s + c.end)) return;
        for (const r of c.chips) {
          const a = _stableCityLabelAnchor(r.id), al = chipAlpha(r.id);
          if (!a || al <= 0.02) continue;
          drawCompactCityLabel(ctx, r, a.x, a.y, { displayFac: fac(ownerAt(r, t)), regionName: _mapLabelRegionName(r, showCitiesAtCurrentZoom()), alpha: al, isSelected: G.selected === r.id });
        }
      },
    };
  }

  // ── the effects ────────────────────────────────────────────────────────────
  // Dust, flashes, stones, scaffolding (added: from the extras zoom).
  function effectsPart(c) {
    if (!c.fxBox) return null;
    return {
      kind: 2, what: c.kind, z: 1, box: c.fxBox,
      fast: t => playing(c, t),
      frame: t => playing(c, t) ? Math.floor((t - c.s) * FPS) : 'x',
      paint(put, t) {
        if (!playing(c, t)) return;
        const e = t - c.s;
        if (c.dust) dust(put, c.dust.box, (e - c.dust.from) / c.dust.life, c.id, c.dust.big);
        if (c.scaffold) scaffold(put, c.scaffold, c.tb, Math.min(1, e / 0.5), Math.max(0, (e - 1.5) / 0.5));
        if (c.trail) for (const [x, y, r] of c.trail) dust(put, [x - 1, y - 1, x + 1, y + 1], (e - r) / ROAD_DUST, c.id * 31 + x * 7 + y, false, 0.55);
        if (c.kind === 'breach') {
          const [gx, gy] = c.burst;
          flash(put, gx, gy, e / 0.3, [255, 200, 120]);
          stones(put, gx, gy - 2, e, 7, c.id, 3);
          dust(put, [gx - 5, gy - 4, gx + 5, gy + 2], e / 1.6, c.id + 1);
        } else if (c.kind === 'quake') {
          const tb = c.tb;
          [[tb[0] + 2, tb[3] - 3], [tb[2] - 2, tb[3] - 3], [(tb[0] + tb[2]) >> 1, tb[3] - 1]].forEach(([x, y], i) => dust(put, [x - 3, y - 3, x + 3, y + 1], (e - i * 0.12) / 1.1, c.id + i, false, 0.55));
          stones(put, tb[0] + 3, tb[3] - 4, e - 0.1, 3, c.id, 1.5); stones(put, tb[2] - 3, tb[3] - 4, e - 0.2, 3, c.id + 1, 1.5);
        } else if (c.kind === 'battle') {
          const b = c.mb;
          dust(put, [b[0] + 1, b[3] - 3, b[2] - 1, b[3] + 1], e / 1.2, c.id, true, 0.55, c.mark.wreck ? SPRAY : DUST);
          flash(put, (b[0] + b[2]) >> 1, b[3] - 6, e / 0.45, II.mapHosts.sideOf(c.win).map);
        }
      },
    };
  }
  // What moves on its own: a capital's flags, the envoy's rider and the legatus, a mark rising.
  function spritesPart(c) {
    const box = c.kind === 'battle' ? c.mb : c.ride ? c.rideBox : (c.flagOld || c.flagNew) ? grow(c.tb, 2) : null;
    if (!box) return null;
    return {
      kind: 3, what: c.kind, z: 0.5, box,
      fast: t => playing(c, t),
      frame: t => (detail() ? 1 : 0) + '|' + (c.s == null ? 'held' : playing(c, t) ? Math.floor((t - c.s) * FPS) : 'x'),
      paint(put, t) {
        const e = c.s == null ? -1 : t - c.s;
        if (c.s != null && e >= c.end) return;
        if (c.kind === 'capital') {
          if (e < 0.85) { if (c.flagOld && detail()) flagAt(put, c.flagOld, e < 0 ? 0 : e < 0.45 ? Math.floor(e / 0.15) : 9); }
          else if (c.flagNew && e < 1.85) flagAt(put, c.flagNew, e < 1.4 ? 9 : 2 - Math.floor((e - 1.4) / 0.15));
        } else if (c.ride) rideOf(c, put, e);
        else if (c.kind === 'battle' && e >= 0) {
          const l = c.mark;
          for (const [x, y, rgb, al] of spritePx(l.sp, l.x0, l.y0)) if (e >= c.rise(y)) put(x, y, rgb, al);
        }
      },
    };
  }
  // The envoy: posted — the rider in to his place (1.2 s), then the legatus and the vexillum planted
  // bottom row first; recalled — the vexillum pulled up top row first, the legatus mounts and rides
  // off, fading as he goes.
  function rideOf(c, put, e) {
    const { E, start: S, east, rider, riderW } = c.ride, rec = c.rec, MK = II.mapTowns.MK, n = MK.vexillum.length;
    const riderAt = (u, toward, fade) => {
      const k = ease(u), ax = Math.round(S[0] + (E[0] - 6 * (east ? 1 : -1) - S[0]) * k), ay = Math.round(S[1] + (E[1] - S[1]) * k);
      const sp = toward === east ? rider : riderW, bob = Math.floor(e * 8) % 2 ? -1 : 0;
      for (const [x, y, rgb, al] of spritePx(sp, ax - sp.ax, ay - sp.ay + bob)) put(x, y, rgb, al * fade);
    };
    const legatus = () => { if (rec) glyph(put, MK.legatus, rec.man, rec.x, rec.y); };
    const vex = rows => { if (rec && rec.vx != null) glyph(put, rows, rec.vcols, rec.vx, rec.y); };
    const blank = row => row.replace(/./g, '.');
    if (c.kind === 'posted') {
      if (e < 0) return;
      if (e < 1.2) riderAt(e / 1.2, true, 1);
      else if (e < 1.5) { legatus(); vex(MK.vexillum.map((row, j) => (j >= n - Math.ceil((e - 1.2) / 0.3 * n) ? row : blank(row)))); }
      return;
    }
    if (e < 0.25) { legatus(); vex(e < 0 ? MK.vexillum : MK.vexillum.map((row, j) => (j < Math.floor(e / 0.25 * n) ? blank(row) : row))); }
    else if (e < 1.25) riderAt(1 - (e - 0.25), false, e >= 0.95 ? (1.25 - e) / 0.3 : 1);
  }

  // ── the year turning ───────────────────────────────────────────────────────
  // The new season's ground dissolves in over the last one through an ordered dither in SEASON s
  // (round 4's mock-ups): in view, where the two differ and the px is still the last season's, the
  // overlay redraws the base's stack on the last season's ground (stackAt) — off the hosts, the
  // name chips and the zoom read-out, which the base keeps. It lies under the changes' old looks,
  // which take their ground from it (E.year) while it holds. Its canvas is the view's (origin, size).
  const viewOrigin = () => [Math.floor((-mapPanX / mapZoom - imgOffsetX) * W / imgDrawW) - 1, Math.floor((-mapPanY / mapZoom - imgOffsetY) * H / imgDrawH) - 1];
  const viewSize = () => [Math.ceil(mapW / mapZoom * W / imgDrawW / 32) * 32 + 3, Math.ceil(mapH / mapZoom * H / imgDrawH / 32) * 32 + 3];
  // Marks into m (over box b) what the base keeps over an old look: the name chips (shown, their
  // anchor near b) and the zoom read-out (desktop; screen space — map.js).
  function keepOver(b, m) {
    const w = b[2] - b[0] + 1;
    const fill = r => { for (let y = Math.max(b[1], r[1]); y <= Math.min(b[3], r[3]); y++) for (let x = Math.max(b[0], r[0]); x <= Math.min(b[2], r[2]); x++) m[(y - b[1]) * w + x - b[0]] = 1; };
    if (chipsDrawn()) {
      const near = grow(b, 60);
      for (const r of G.regions) { const rect = r && chipAlpha(r.id) > 0.02 ? chipRect(r, near) : null; if (rect) fill(rect); }
    }
    if (mapZoom > 1.01 && !document.body.classList.contains('is-touch-build')) {
      const p0 = toArt((8 - mapPanX) / mapZoom, (mapH - 28 - mapPanY) / mapZoom), p1 = toArt((174 - mapPanX) / mapZoom, (mapH - 8 - mapPanY) / mapZoom);
      fill([p0[0] - 1, p0[1] - 1, p1[0] + 1, p1[1] + 1]);
    }
  }
  const yearBox = (o, size) => [Math.max(0, o[0]), Math.max(0, o[1]), Math.min(W - 1, o[0] + size[0] - 1), Math.min(H - 1, o[1] + size[1] - 1)];

  // Ahead of the paint that shows a turn's changes (II.mapFx.ahead), AHEAD_MS a frame: they are read, then the colours of the old
  // looks in view and of the last season's ground worked out, for the first frame that draws them. → true: there is more.
  const AHEAD_MS = 8;
  let _todo = null;
  function ahead() {
    if (!_todo) { unread(); _todo = readAhead(); }
    const end = performance.now() + AHEAD_MS;
    let r;
    do r = _todo.next(); while (!r.done && performance.now() < end);
    if (r.done) _todo = null;
    return !r.done;
  }
  function* readAhead() {
    _was = { _ground, _groundTurn, _year, _townsRev, _ex, _laid, _battles: _battles && new Set(_battles) };
    yield* read();
    _was = null;
    yield* colours();
  }
  function* colours() {
    if (!_live || !detail()) return;
    const view = yearBox(viewOrigin(), viewSize());
    if (view[2] < view[0] || view[3] < view[1]) return;
    for (const c of _changes) if (c.veil && c.s == null) yield* II.mapFx._veil.fill(c.veil);
    for (const c of _changes) {
      if (c.px && c.box && c.s == null && meets(c.box, view)) yield* lookAhead(c);
    }
    if (_year && _year.s == null) yield* II.mapFx._season.ahead(_year);
  }

  const look = { env, marksOf, hostMask, keepOver, detail, bay, view: () => yearBox(viewOrigin(), viewSize()) };   // (for the season's: map-fx-season.js)

  function build() {
    const out = [];
    if (_year) out.push(_year.part || (_year.part = II.mapFx._season.part(_year, SEASON)));
    for (const c of _changes) {
      if (c.veil) { if (!c.parts) c.parts = [II.mapFx._veil.part(c.veil, c.id % 1000, () => c.s, detail)]; out.push(...c.parts); continue; }
      if (!c.px) continue;                                          // read from the game, for the 3D map: none on the 2D
      if (!c.parts) c.parts = [c.px.length && c.box ? oldLookPart(c) : null, effectsPart(c), spritesPart(c)].filter(Boolean);
      out.push(...c.parts);
    }
    return out;
  }

  // switched off: what was read is dropped, and the next paint read once it's back is a fresh start
  const off = () => { if (_live) { _live = false; reset(); } };
  II.mapFx.addSource({ feature: 'changes', tick, afterPaint, ahead, off, rev: () => _rev, build, busy: () => _changes.length > 0 });
  Object.assign(II.mapFx, { holding, holdRev: () => _holdRev, whenPlayed,
    // the changes now on the way or playing (read only; the 3D map plays each as it starts, map3d-view.js)
    changes: () => _changes,
    // a moment's change let go: it plays as the others do (map-fx-moments.js, its visit come)
    letGo: c => { if (c && c.moment) { c.moment = false; _rev++; } } });
  // the changes read from the game while the 3D map is up (map-fx-changes-data.js): its reads take turns with this
  // file's own (afterPaint), the first of either after the other's a fresh start; its changes go in the one list
  let _mode = '2d';
  II.mapFx._changesData = {
    change,
    add(out) { if (out.length) { _changes.push(...out); _rev++; _holdRev++; II.mapFx.wake(); } },
    enter() { if (_mode === 'data' && _live) return false; _mode = 'data'; reset(); _live = true; return true; },
  };
  // for the node tests
  II.mapFx._changes = { list: () => _changes, year: () => _year, stackAt, env, oldLookPart };
})();

;
// js/map-fx-changes-data.js
// ─────────────────────────────────────────────────────────────────────────────
// map-fx-changes-data.js — the map's changes read from the game itself, for the 3D map (PC;
// docs/features/Implemented/campaign-map-3d-port.md). Under the 3D map the 2D map isn't painted, so the bakes
// map-fx-changes.js reads a change from aren't made; this reads the same changes from the game's state — each town's
// owner, size, walls, siege, harbour and road, the fog, the war's record — each made as that file makes it (its
// change(): kind, whose, where, what it was), timed as the 3D map plays it (the swap, the holds, the end), into the
// same list: their turn (yours at once, an AI's on its card in the replay, after the march that brings it), the holds
// and whenPlayed stay that file's. II.mapFx.afterData: map3d-view.js calls it while the 3D map is up, before it reads
// the world. Loads after map-fx-changes.js.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H;
  const QUAKE = '_ev_terrae_motus';
  const LIFT_PX = 900, LIFT_S = 2.4;          // the 3D fog's lift: the art px it reaches in its time (map3d-life.js liftFog)
  const WIPE_S = 2.4;                          // a capture's colour wipe at its longest (map3d-life.js startWipe)
  const ROAD_S = 2.4;                          // a road built out from its town (map3d-life.js ROAD_MS)
  let _prev = null, _ex = null, _battles = null, _regions = null;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function nodeArt(id) {
    const r = typeof R === 'function' ? R(id) : null;
    if (!r || r.isSea || typeof r.fx !== 'number') return null;
    const sx = typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0, sy = typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0;
    return [Math.round((r.fx + sx) * W), Math.round((r.fy + sy) * H)];
  }
  function placeArt(id) {
    const n = nodeArt(id);
    if (n) return n;
    const c = id != null && window._waterZoneCentroids && window._waterZoneCentroids[id];
    return c ? [Math.round(c.cx * W), Math.round(c.cy * H)] : null;
  }
  const quakeNow = () => { const e = G.eventLog && G.eventLog[G.eventLog.length - 1]; return !!e && e.id === QUAKE && e.turn === G.turn; };

  // each town as the changes read it (map-towns.js syncNow's record, its look as o.sprite.look)
  function townsNow() {
    const out = new Map(), visible = II.fog && II.fog.isVisible ? II.fog.isVisible : null;
    for (const r of G.regions) {
      if (!r || r.isSea || typeof r.fx !== 'number') continue;
      const tier = clamp(r.tier || 1, 1, 5), fort = clamp(r.fort || 0, 0, 3), seen = _fogExplored(r.id);
      let siege = null;
      if (seen && G.sieges && G.sieges[r.id] && (!visible || visible(r.id))) {
        const sc = typeof getSiegeContext === 'function' ? getSiegeContext(r.id, null) : null;
        const s = typeof normalizeSiegeRecord === 'function' ? normalizeSiegeRecord(G.sieges[r.id]) : null, army = s && G.armies && G.armies[s.armyId];
        siege = { p: sc ? (sc.breached ? 100 : clamp(Math.round(sc.breachProgress), 0, 99)) : 0, by: army ? army.faction || II.utils.playerKey() : null };
      }
      const harbour = seen && II.mapHarbours && II.mapHarbours.stateOf ? II.mapHarbours.stateOf(r) : null;
      out.set(r.id, { id: r.id, owner: r.owner, seen, siege, road: !!r.road, harbour: harbour ? harbour.level : 0,
        sprite: { look: { tier, fort, flag: tier >= 5 } } });
    }
    return out;
  }
  // the battles the war's marks show (map-war.js sync): this round's and the scars', where they are in sight
  function battlesNow() {
    const fog = II.fog, explored = id => !fog || fog.isExplored(id), visible = id => !fog || fog.isVisible(id), out = [];
    if (!II.warRecord) return out;
    for (const b of II.warRecord.battles()) {
      const age = II.warRecord.ageOf(b);
      if (age < 0 || age > II.warRecord.SCAR_TURNS) continue;
      if (!(b.you ? explored(b.at) : visible(b.at))) continue;
      out.push({ b, age, key: [b.t, b.at, b.att, b.def].join(',') });
    }
    return out;
  }
  const exploredNow = () => (window._fogEnabled && G.fog && G.fog.explored instanceof Set ? new Set(G.fog.explored) : null);

  function afterData() {
    const API = II.mapFx && II.mapFx._changesData;
    if (!API || !II.mapFx.live('changes') || typeof G === 'undefined' || !G || !Array.isArray(G.regions)) { _prev = null; return; }
    const towns = townsNow(), ex = exploredNow(), battles = battlesNow();
    // a fresh start: the first read, a load, a new campaign, or back from the 2D map (its own reads were the last)
    if (API.enter() || !_prev || G.regions !== _regions) {
      _prev = towns; _ex = ex; _regions = G.regions; _battles = new Set(battles.filter(l => !l.age).map(l => l.key));
      return;
    }
    const out = [], quake = quakeNow();
    for (const [id, n] of towns) {
      const o = _prev.get(id);
      if (!o || !o.seen || !n.seen) continue;                        // the newly seen: the fog lifting plays them
      const lo = o.sprite.look, ln = n.sprite.look;
      let kind = null, actor = n.owner;
      if (o.owner !== n.owner) kind = (lo.flag || ln.flag) ? 'capital' : 'capture';
      else if (ln.tier > lo.tier) kind = 'grow';
      else if (ln.fort > lo.fort) kind = 'walls';
      else if (ln.fort < lo.fort && quake) kind = 'quake';
      else if (n.siege && n.siege.p >= 100 && !(o.siege && o.siege.p >= 100)) { kind = 'breach'; actor = n.siege.by || n.owner; }
      if (kind) out.push(townChange(API, kind, actor, o, n));
      if (o.owner === n.owner && n.harbour > o.harbour) out.push(timed(API.change('harbour', n.owner, id, { o, n }), 1, 2.0));
      if (!o.road && n.road) out.push(Object.assign(API.change('road', n.owner, id, { o, n }), { end: ROAD_S + 0.2 }));
    }
    if (ex && _ex && ex.size !== _ex.size) { const c = reveal([...ex].filter(id => !_ex.has(id)), API); if (c) out.push(c); }
    for (const l of battles) if (!l.age && !_battles.has(l.key)) {
      _battles.add(l.key);
      const b = l.b, win = b.win === 'att' ? b.att : b.def;
      out.push(Object.assign(API.change('battle', b.att || win, b.at, { after: 0, win, mark: { key: l.key, b } }), { end: 1.25, idle: [{ key: 'battle:' + l.key, rel: 0.65 }] }));
    }
    _prev = towns; _ex = ex;
    API.add(out);
  }
  // a town's look changing: its old look held to the swap (the 3D map shows it as it was, map3d-life.js shownRegions)
  function timed(c, swap, end) {
    c.swap = swap; c.end = end;
    c.idle.push({ key: 'town:' + c.at, rel: swap });
    return c;
  }
  function townChange(API, kind, actor, o, n) {
    const c = API.change(kind, actor, n.id, { o, n });
    if (kind === 'capture' || kind === 'capital') {
      const capital = kind === 'capital', swap = (capital ? 0.45 : 0) + 0.4;
      c.after = 0.5;
      return timed(c, swap, Math.max(swap + WIPE_S, capital ? swap + 1 : 0));
    }
    if (kind === 'grow' || kind === 'walls') return timed(c, 1, 2.0);
    if (kind === 'quake') return timed(c, 0.45, 1.3);
    return timed(c, 0, 1.6);                                         // a breach
  }
  // the fog lifting from your host nearest what comes out of it, a town let go as the lift reaches it
  function reveal(fresh, API) {
    const nodes = fresh.map(nodeArt).filter(Boolean);
    if (!nodes.length) return null;
    const cx = nodes.reduce((s, p) => s + p[0], 0) / nodes.length, cy = nodes.reduce((s, p) => s + p[1], 0) / nodes.length;
    let from = [cx, cy], loc = null, bd = 1e9;
    for (const id in (G.armies || {})) {
      const a = G.armies[id];
      if (!a || (a.faction && !II.utils.isPlayerKey(a.faction))) continue;
      const p = placeArt(a.locationId), d = p ? Math.hypot(p[0] - cx, p[1] - cy) : 1e9;
      if (d < bd) { bd = d; from = p; loc = a.locationId; }
    }
    const c = API.change('reveal', II.utils.playerKey(), loc, { after: loc != null ? 0 : null });
    let last = 0;
    for (const id of fresh) {
      const p = nodeArt(id);
      if (!p) continue;
      const rel = Math.min(LIFT_S, Math.hypot(p[0] - from[0], p[1] - from[1]) / LIFT_PX * LIFT_S);
      c.idle.push({ key: 'town:' + id, rel });
      last = Math.max(last, rel);
    }
    c.end = Math.max(last, LIFT_S) + 0.1;
    return c;
  }

  II.mapFx.afterData = afterData;
  // the next read a fresh start: a battle's own outcome isn't played again on the way back (its card has told it, and the
  // choice of what to do with the town would wait ~3 s for it)
  II.mapFx.freshData = () => { _prev = null; };
})();

;
// js/map-fx-moments.js
// ─────────────────────────────────────────────────────────────────────────────
// map-fx-moments.js — the turn's moments shown where they happen (the user, 2026-12-04: "you will see the event pop up,
// but you won't see the earthquake happening … So then you see the animation of the earthquake, and then you get the
// event pop up … And the same thing for the breach wall"). A moment is a change the player should see, not catch out of
// the corner of an eye: the camera goes to its town, it plays there, then what tells of it shows.
//   · a wall breached — your siege's, or an enemy's at your town: its change (map-fx-changes.js, `moment`) waits for the
//     visit.
//   · a host revealed (an answer's `intel { reveal }`, events-catalogue.js: the Guide's Parthian army, historical-events.md
//     §6 3): once the card is closed the camera goes to where it stands and holds there, then the cards that waited come.
//   · the earth shaking (an event record's `moment`, data-events.js): the camera goes to the town and the ground shakes
//     (the 3D map's; the 2D map plays its change as the walls go down, once the card is read), then its card.
// The turn's moments come first at its start (the user, 2026-12-04: "happens at the start of the turn, and everything
// else comes after that" — a council's sitting, diplomacy's proposals): endturn.js's first step visits the breaches,
// then the quake, and puts its card up; its other pop-ups wait behind them. A card with a moment shown outside the
// turn's start (fired on its own) has its moment just before it (before).
// The camera is put there at once, not glided (the user: "just teleport the camera"), and the moment plays a beat after.
// Both maps: the 3D map's camera and moments (map3d-view.js cutToMoment / playMoment), else the 2D map's centreOn.
// Loads after map-fx-changes-data.js; random-events.js, decisions.js and endturn.js ask it when it is there.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const SETTLE_MS = 450;                          // after the cut, before it plays: the eye finds the place
  const HOLD_MS = { breach: 3200, quake: 1500, reveal: 1800 };   // the moment on screen once the camera is there, before what comes next
  const QUIET_S = 8;                               // a breach no visit came for this long after the turn's end: plays where it is
  const MOST = 3;                                  // breaches visited in one turn; the rest play where they are
  let _busy = 0, _defAt = 0;

  const fx = () => II.mapFx;
  const v3 = () => (II.map3d && II.map3d.active && II.map3d.active() ? II.map3d : null);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const seen = id => typeof _fogExplored !== 'function' || _fogExplored(id);
  // the map in view, its changes on, the town known
  const ready = id => !!(fx() && fx().showing && fx().showing() && fx().live && fx().live('changes') && II.map && II.map.centreOn && id != null && seen(id));

  // the camera put on the town, close in (the 2D map: to a battle's zoom at least)
  function cut(id, kind) {
    const m3 = v3();
    if (m3 && m3.cutToMoment && m3.cutToMoment(id, kind)) return;
    II.map.centreOn(id, { atLeast: 'battle' });
  }
  // one visit: there, the moment, its hold
  async function visit(kind, id, changes) {
    cut(id, kind);
    await wait(SETTLE_MS);
    const m3 = v3();
    if (kind === 'quake' && m3 && m3.playMoment) m3.playMoment(id, kind);
    (changes || []).forEach(c => fx().letGo(c));
    await wait(HOLD_MS[kind] || 1500);
  }

  // the breaches waiting for a visit
  const waiting = () => (fx() && fx().changes ? fx().changes().filter(c => c.moment && c.s == null) : []);

  /** The turn's start (endturn.js, the first of its steps): each breach of the end of the turn visited in turn, then
   *  the turn's event with a moment (held with the pop-ups, random-events.js) — its moment and its card, ahead of the
   *  rest. True while they play (playing()) — the steps after wait for them and for that card. */
  function playTurn() {
    const list = waiting(), q = window._eventQueue || [];
    const ev = q.find(e => e && e.moment && !e.momentShown && ready(e.moment.at));
    const g = G;
    const go = list.filter(c => ready(c.at)).slice(0, MOST);
    list.filter(c => go.indexOf(c) < 0).forEach(c => fx().letGo(c));
    if (!go.length && !ev) return false;
    if (ev) q.splice(q.indexOf(ev), 1);
    const gone = () => G !== g || G.phase !== 'campaign';
    _busy++;
    (async () => {
      try {
        for (const c of go) { if (gone()) break; await visit(c.kind, c.at, [c]); }
        if (ev && !gone()) await visit(ev.moment.kind, ev.moment.at);
      } catch (e) { console.error('moment', e); }
      finally {
        go.forEach(c => { if (c.moment) fx().letGo(c); });
        _busy--;
        if (ev && G === g && typeof showEventPopup === 'function') showEventPopup(Object.assign(ev, { momentShown: true }));
      }
    })();
    return true;
  }

  /** An event's card with a moment (random-events.js showEventPopup): the moment first, then show() puts the card up.
   *  False when it can't be shown now (the card shows at once). */
  function before(event, show) {
    const m = event && event.moment;
    if (!m || !ready(m.at)) return false;
    const g = G;
    _busy++;
    visit(m.kind, m.at).catch(e => console.error('moment', e)).then(() => { _busy--; if (G === g) show(); });
    return true;
  }

  /** A host revealed by an answer (events-catalogue.js intel): a beat for its card to close, the camera there, its hold;
   *  the cards held meanwhile come after. Where fog hides it too: the answer is what showed it. False when the map can't. */
  function reveal(id) {
    if (!(fx() && fx().showing && fx().showing() && II.map && II.map.centreOn && id != null)) return false;
    const g = G;
    _busy++;
    (async () => {
      try {
        await wait(700);   // the card closed, and the ground just charted laid out (the 3D map's)
        if (G === g && G.phase === 'campaign') await visit('reveal', id);
      } catch (e) { console.error('moment', e); }
      finally {
        _busy--;
        if (G === g && typeof drainDeferredEvents === 'function') drainDeferredEvents();
      }
    })();
    return true;
  }

  /** Does a breach's change wait for its visit (map-fx-changes.js tick)? While the turn's end is in flight and a little
   *  past it (the turn's start comes to it), or while a visit plays. t: s. */
  function holds(c, t) {
    if (window._eventsDeferred) { _defAt = t; return true; }
    return _busy > 0 || t - Math.max(_defAt, c.heldAt || 0) < QUIET_S;
  }

  II.mapFx = Object.assign(II.mapFx || {}, {
    moments: { playTurn, before, reveal, holds, playing: () => _busy > 0 },
  });
})();

;
// js/map-fx-sea.js
// ─────────────────────────────────────────────────────────────────────────────
// map-fx-sea.js — the sea and the wildlife on the living map (campaign map v2 Phase 6, step 4; the
// agreed looks are round 3 of docs/mockups/campaign-map-v2/phase6-mockups/). Two sources of parts
// for II.mapFx:
//   • 'sea' — merchantmen (a corbita: a square sail of undyed linen, a small foresail, a round hull,
//     the swan's-neck stern; no oars, no colours) between neighbouring ports — coastal towns on one
//     sea zone or two that meet, each with its PARTNERS nearest — along a lane found once over the
//     water, off the coast, SPEED art px a second, putting out and coming in with a quick fade; now
//     one way, now the other, a rest between; a port with a Harbor sends one more. None from a port
//     you haven't explored or one blockaded, none through water you haven't explored, none on a lane
//     over a fleet, a wreck or a blockade's picket; in Winter one sailing in four (the sailing season
//     closed).
//     A merchantman trails a wake: it follows the LANE astern, so it marks the water the ship has
//     been through and bends where the lane bends, rather than sliding along with the hull.
//   • 'wildlife' — now and then a flock of gulls crossing the coast; in the detail view only, never
//     over the shroud. (A fishing boat off each port went with it until Phase 7b: at campaign zoom
//     a 10 × 8 hull with its ink outline read as a brown dot, not a boat — the user, 2026-10-24.)
//   • 'water' (Phase 7b) — the surf and the currents. The ground's bake draws a still foam line at
//     the shore; here it breathes outward a px at a time, in slow waves travelling along the coast,
//     and faint arcs drift in the deep, well away from any land. EDGE-LOCAL by design: a
//     full-surface shimmer and cloud shadows were both turned down in Phase 1, and the overlay
//     draws parts with boxes, so a map-wide water layer would be one enormous part a frame. The
//     shore px and the arcs are found once while the browser is idle and kept in TILE-px tiles —
//     one part each, so only the tiles in view are ever painted.
// All of it is added on the overlay (kind 2, from EXTRAS_ZOOM up): the baked water itself never
// moves. The ports, lanes and water tiles are worked out once, while the browser is idle.
// Loads after map-fx-changes.js (index.html, mobile.html); top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, N = W * H;
  const SPEED = 8 * MAP_ART_SCALE, FADE = 0.5;            // art px a second along a lane; putting out, coming in: s
  const REST = [30, 60];                  // a route's rest between sailings: at least, and up to this more (s) —
                                          // ~13 at sea over the whole map, ~2 in a play-zoom view (the user: sparse)
  const MAX_LEG = 260 * MAP_ART_SCALE, PARTNERS = 2;      // the furthest two ports trade (art px), each port's partners
  const WINTER = 0.25;                    // the share of sailings in Winter
  const GULLS = [40, 0.3, 6];             // a flock's window (s), its share, the flight (s)
  const DETAIL = 0.98;                    // mapDetailBlend() from which the country names are gone
  // The water (Phase 7b), at the strength the user took (2026-10-24, round 3 of phase7b-mockups).
  const TILE = 48;                        // the water's parts: one per TILE × TILE art px
  const SURF = { cover: 0.16, a1: 0.95, a2: 0.62, a3: 0.36, speed: 1.1, waves: 4 };
  const CUR = { stepX: 14, stepY: 11, alpha: 0.46, len: 8, speed: 0.06 };
  const CLOCK = 12;                       // map-fx.js STEPS: the overlay's own clock, a frame key
  // A shore px's outward normal, by which side the land is on (8 ways round).
  const DIRS = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
  function dirIdx(sx, sy) {
    if (sy === 0) return sx > 0 ? 0 : 4;
    if (sx === 0) return sy > 0 ? 2 : 6;
    if (sy > 0) return sx > 0 ? 1 : 3;
    return sx > 0 ? 7 : 5;
  }
  const hash = (...a) => { let h = 2166136261; for (const v of a) { h = Math.imul(h ^ ((v * 73856093) | 0), 16777619); h ^= h >>> 15; } return ((h >>> 0) % 100003) / 100003; };
  const FOAM = [236, 242, 244], FOAM_D = [196, 220, 228], GULL = [246, 246, 238], GULL_D = [150, 150, 146];
  const detail = () => mapDetailBlend() >= DETAIL;
  const meets = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

  // a merchantman, facing east (the hosts' painter kit)
  const MERCH = ['....m.....', '..yyyyy...', '..sssss.y.', '..sSsss.s.', '..sssss.m.', 't...m...m.', 'thhhhhhhh.', '.hHHHHHh..'];
  const MERCH_COLS = { m: [70, 46, 26], y: [96, 64, 34], s: [226, 210, 176], S: [198, 176, 136], t: [150, 100, 52], h: [170, 118, 66], H: [112, 74, 40] };
  function mirror(sp) {
    const data = new Uint8ClampedArray(sp.data.length);
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
      const a = (y * sp.w + x) * 4, b = (y * sp.w + sp.w - 1 - x) * 4;
      for (let k = 0; k < 4; k++) data[b + k] = sp.data[a + k];
    }
    return { w: sp.w, h: sp.h, ax: sp.w - 1 - sp.ax, ay: sp.ay, data };
  }
  let _sprites = null;
  function sprites() {
    if (_sprites) return _sprites;
    const MH = II.mapHosts;
    const make = (w, h, rows, x, y, cols, ax, ay) => { const g = MH._grid(w, h); MH._stamp(g, t => MH._rows(t, rows, x, y, cols)); return MH._finish(g, ax, ay, null); };
    const ship = make(16, 12, MERCH, 3, 2, MERCH_COLS, 7, 9);
    return (_sprites = { ship, shipW: mirror(ship) });
  }
  // sprite sp with its anchor at (x, y), at alpha al
  function blitSp(put, sp, x, y, al) {
    const x0 = x - sp.ax, y0 = y - sp.ay;
    for (let j = 0; j < sp.h; j++) for (let i = 0; i < sp.w; i++) {
      const o = (j * sp.w + i) * 4;
      if (sp.data[o + 3]) put(x0 + i, y0 + j, [sp.data[o], sp.data[o + 1], sp.data[o + 2]], sp.data[o + 3] / 255 * al);
    }
  }

  // ── the ports and the lanes (once) ─────────────────────────────────────────
  function nodeArt(r) {
    if (!r || r.isSea || typeof r.fx !== 'number') return null;
    const sx = typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0, sy = typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0;
    return [Math.round((r.fx + sx) * W), Math.round((r.fy + sy) * H)];
  }
  // Water px → its distance to land: 1–3 (4-connected), 255 further out; 0 on land.
  function coastDistance(cls) {
    const d = new Uint8Array(N).fill(255), q = [];
    for (let i = 0; i < N; i++) {
      if (cls[i] === 0) continue;
      d[i] = 0;
      const x = i % W;
      if ((x > 0 && cls[i - 1] === 0) || (x < W - 1 && cls[i + 1] === 0) || (i >= W && cls[i - W] === 0) || (i < N - W && cls[i + W] === 0)) q.push(i);
    }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % W, v = d[i];
      if (v >= 3) continue;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && d[j] === 255) { d[j] = v + 1; q.push(j); }
    }
    return d;
  }
  // Where a merchantman's whole sprite falls on water (Phase 7b). The lane only ever guaranteed the
  // px under the hull was sea, but the sprite is 17 wide and stands 9 px ABOVE that px, so a lane
  // hugging the shore beached the sail — a ship in a field (the user, 2026-10-24). This is the water
  // eroded by the sprite's box, two sliding-window passes (land counted in the window, O(N)); off the
  // map counts as land, so nothing sails half over the edge either.
  const SX = 8, SY_UP = 9, SY_DN = 2;     // the ship's reach from its hull px: aside, above, below
  function footprintClear(cls) {
    const row = new Uint8Array(N), out = new Uint8Array(N);
    for (let y = 0; y < H; y++) {
      const o = y * W;
      let land = 0;
      for (let x = 0; x <= SX && x < W; x++) if (cls[o + x] !== 0) land++;
      for (let x = 0; x < W; x++) {
        row[o + x] = (land === 0 && x >= SX && x < W - SX) ? 1 : 0;
        const rem = x - SX, add = x + 1 + SX;
        if (rem >= 0 && cls[o + rem] !== 0) land--;
        if (add < W && cls[o + add] !== 0) land++;
      }
    }
    for (let x = 0; x < W; x++) {
      let bad = 0;
      for (let y = 0; y <= SY_DN && y < H; y++) if (!row[y * W + x]) bad++;
      for (let y = 0; y < H; y++) {
        out[y * W + x] = (bad === 0 && y >= SY_UP && y < H - SY_DN) ? 1 : 0;
        const rem = y - SY_UP, add = y + 1 + SY_DN;
        if (rem >= 0 && !row[rem * W + x]) bad--;
        if (add < H && !row[add * W + x]) bad++;
      }
    }
    return out;
  }
  // A town's anchorage: the nearest water px with 3 px of sea round it, within 26 of its node on the first grid —
  // water joined to a sea, never a lake (II.mapRegions.seaWaterBits).
  function anchorage(n, cls, dc) {
    let best = null, bd = 1e9;
    const R = 26 * MAP_ART_SCALE, sw = II.mapRegions && II.mapRegions.seaWaterBits ? II.mapRegions.seaWaterBits() : null;
    for (let y = Math.max(0, n[1] - R); y <= Math.min(H - 1, n[1] + R); y++) for (let x = Math.max(0, n[0] - R); x <= Math.min(W - 1, n[0] + R); x++) {
      const k = y * W + x;
      if (cls[k] !== 0 || dc[k] < 3 || (sw && !((sw[k >> 3] >> (k & 7)) & 1))) continue;
      const d = Math.hypot(x - n[0], y - n[1]);
      if (d < bd) { bd = d; best = [x, y]; }
    }
    return best;
  }
  // A sea lane from a to b (art px): the cheapest 8-connected way over the water (a corner √2), off
  // the coast (a px within 2 of land costs 5×), within 80 px (first grid) of the two ends' box — round 3's lane,
  // found by A* (the straight-line guess). → Int32Array of px from a to b, or null. A generator
  // (it yields every few thousand px weighed); lane() runs it whole.
  // With `fit` (Phase 7b) a px that can't carry the whole sprite on water costs BEACH× — a lane will
  // go a long way round rather than beach the sail. A cost, not a wall: an anchorage is only 3 px off
  // the shore, so a wall would leave every ship unable to put to sea, and the narrow straits (Messina)
  // would lose their trade. The few px left are at the ends, where the ship is fading in or out.
  const BEACH = 30;
  const runSteps = it => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
  const lane = (a, b, cls, dc, fit) => runSteps(laneSteps(a, b, cls, dc, fit));
  function* laneSteps(a, b, cls, dc, fit) {
    const P = 80 * MAP_ART_SCALE;
    const x0 = Math.max(0, Math.min(a[0], b[0]) - P), x1 = Math.min(W - 1, Math.max(a[0], b[0]) + P);
    const y0 = Math.max(0, Math.min(a[1], b[1]) - P), y1 = Math.min(H - 1, Math.max(a[1], b[1]) + P);
    const bw = x1 - x0 + 1, M = bw * (y1 - y0 + 1), g = new Float64Array(M).fill(Infinity), prev = new Int32Array(M).fill(-1), closed = new Uint8Array(M);
    const guess = (x, y) => { const dx = Math.abs(x - b[0]), dy = Math.abs(y - b[1]); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    const hk = [], hv = [];
    const push = (k, v) => {
      let i = hk.length; hk.push(k); hv.push(v);
      while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; }
      hk[i] = k; hv[i] = v;
    };
    const pop = () => {
      const top = hv[0], lk = hk.pop(), lv = hv.pop(), n = hk.length;
      if (n) {
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = -1, mk = lk;
          if (l < n && hk[l] < mk) { m = l; mk = hk[l]; }
          if (r < n && hk[r] < mk) { m = r; mk = hk[r]; }
          if (m < 0) break;
          hk[i] = hk[m]; hv[i] = hv[m]; i = m;
        }
        hk[i] = lk; hv[i] = lv;
      }
      return top;
    };
    const s = (a[1] - y0) * bw + a[0] - x0, goal = (b[1] - y0) * bw + b[0] - x0;
    g[s] = 0; push(guess(a[0], a[1]), s);
    let weighed = 0;
    while (hk.length) {
      const n = pop();
      if (closed[n]) continue;
      closed[n] = 1;
      if (n === goal) break;
      if (!(++weighed & 4095)) yield;
      const x = x0 + n % bw, y = y0 + ((n / bw) | 0), gn = g[n];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy;
        if (X < x0 || Y < y0 || X > x1 || Y > y1) continue;
        const k = Y * W + X, m = (Y - y0) * bw + X - x0;
        if (closed[m] || cls[k] !== 0) continue;
        const c = gn + (dx && dy ? 1.414 : 1) * (dc[k] < 3 ? 5 : 1) * (fit && !fit[k] ? BEACH : 1);
        if (c < g[m]) { g[m] = c; prev[m] = n; push(c + guess(X, Y), m); }
      }
    }
    if (!closed[goal]) return null;
    const path = [];
    for (let n = goal; n >= 0; n = prev[n]) { path.push((y0 + ((n / bw) | 0)) * W + x0 + n % bw); if (n === s) break; }
    return Int32Array.from(path.reverse());
  }

  // ── the water's tiles (Phase 7b) ───────────────────────────────────────────
  // The shore px and the currents' arcs, cut into TILE × TILE tiles so each becomes one small part
  // and only the tiles in view are ever painted. A shore px is water with land 4-connected — where
  // the ground's bake puts its foam line — kept as three bytes (x, y in the tile; which way the
  // land lies, and how many of its three foam px out are water: in a strait, an inlet, round an
  // islet they would land on the far shore, white specks on the shroud), the wave's phase read
  // back from its place. An arc sits on a coarse grid in water with 10 px of sea all round it, so
  // the currents stay well off the coast.
  function* waterTiles(cls, dc) {
    const tiles = new Map();
    const tileOf = (x, y) => {
      const tx = (x / TILE) | 0, ty = (y / TILE) | 0, key = ty * 1024 + tx;
      let t = tiles.get(key);
      if (!t) tiles.set(key, t = { x0: tx * TILE, y0: ty * TILE, shore: [], arcs: [] });
      return t;
    };
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const k = y * W + x;
        if (cls[k] !== 0) continue;
        let lx = 0, ly = 0;
        if (cls[k - 1] !== 0) lx += 1;
        if (cls[k + 1] !== 0) lx -= 1;
        if (cls[k - W] !== 0) ly += 1;
        if (cls[k + W] !== 0) ly -= 1;
        if (!lx && !ly) continue;
        const di = dirIdx(Math.sign(lx), Math.sign(ly)), d = DIRS[di];
        let reach = 0;
        for (; reach < 3; reach++) {
          const fx = Math.round(x + d[0] * (reach + 1)), fy = Math.round(y + d[1] * (reach + 1));
          if (fx < 0 || fy < 0 || fx >= W || fy >= H || cls[fy * W + fx] !== 0) break;
        }
        if (!reach) continue;
        const t = tileOf(x, y);
        t.shore.push(x - t.x0, y - t.y0, di | reach << 3);
      }
      if (!(y & 31)) yield;
    }
    for (let y = 12; y < H - 12; y += CUR.stepY) {
      for (let x = 12; x < W - 12; x += CUR.stepX) {
        if (cls[y * W + x] !== 0 || dc[y * W + x] < 3) continue;
        let open = true;
        for (let j = -10; j <= 10 && open; j += 5) for (let i = -10; i <= 10; i += 5) {
          if (cls[(y + j) * W + x + i] !== 0) { open = false; break; }
        }
        if (!open) continue;
        const t = tileOf(x, y);
        t.arcs.push(x - t.x0, y - t.y0);
      }
      yield;
    }
    const out = [];
    for (const t of tiles.values()) {
      if (!t.shore.length && !t.arcs.length) continue;
      out.push({ x0: t.x0, y0: t.y0, shore: Uint8Array.from(t.shore), arcs: Uint8Array.from(t.arcs) });
    }
    return out;
  }

  // What the surf and currents keep off: the ships drawn on the water (the fleets, the wrecks, a blockade's picket,
  // 1 px round), so they ride over the foam, not under it (map-placement.md, rule 6).
  let _shipKey = '', _ships = [];
  function ships() {
    const key = (II.mapHosts.drawnRev ? II.mapHosts.drawnRev() : 0) + '|' + (II.mapWar && II.mapWar.liveRev ? II.mapWar.liveRev() : 0) + '|' +
      (II.mapTowns.liveRev ? II.mapTowns.liveRev() : 0) + '|' + (II.mapWar && II.mapWar.laid ? II.mapWar.laid().length : 0);
    if (key !== _shipKey) { _shipKey = key; _ships = obstacles().map(b => [b[0] + 2, b[1] + 2, b[2] - 2, b[3] - 2]); }
    return _ships;
  }

  // One part per tile: its surf, then its currents. Both ride the overlay's own clock.
  function tilePart(t) {
    const sh = t.shore, ar = t.arcs;
    const x1 = t.x0 + TILE - 1, y1 = t.y0 + TILE - 1;
    return {
      kind: 2, what: 'water', batch: true, box: [t.x0 - 3, t.y0 - 3, x1 + 3, y1 + 3],
      frame: t2 => Math.floor(t2 * CLOCK),
      tile: t, together, keep: () => { ships(); return _shipKey; },
      paint(put0, t2) {
        const sb = ships().filter(b => meets(b, [t.x0 - 3, t.y0 - 3, x1 + 3, y1 + 3]));
        const put = !sb.length ? put0 : (x, y, c, a) => { for (const b of sb) if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return; put0(x, y, c, a); };
        for (let i = 0; i < sh.length; i += 3) {
          const x = t.x0 + sh[i], y = t.y0 + sh[i + 1], d = DIRS[sh[i + 2] & 7], reach = sh[i + 2] >> 3;
          const ph = ((x * 7 + y * 13) % 1000) / 1000;
          const u = Math.sin(ph * Math.PI * SURF.waves - t2 * SURF.speed) * 0.5 + 0.5;
          if (u < SURF.cover) continue;
          const k = (u - SURF.cover) / (1 - SURF.cover);
          put(Math.round(x + d[0]), Math.round(y + d[1]), FOAM, SURF.a1 * k);
          if (k > 0.5 && reach > 1) put(Math.round(x + d[0] * 2), Math.round(y + d[1] * 2), FOAM, SURF.a2 * (k - 0.5) * 2);
          if (k > 0.78 && reach > 2) put(Math.round(x + d[0] * 3), Math.round(y + d[1] * 3), FOAM_D, SURF.a3 * (k - 0.78) / 0.22);
        }
        for (let i = 0; i < ar.length; i += 2) {
          const x = t.x0 + ar[i], y = t.y0 + ar[i + 1];
          const u = (t2 * CUR.speed + ((x * 31 + y * 17) % 100) / 100) % 1;
          const dx = Math.round(u * 10 - 5), al = Math.sin(u * Math.PI) * CUR.alpha;
          for (let j = 0; j < CUR.len; j++) put(x + dx + j, y + ((j >> 1) & 1), FOAM_D, al);
        }
      },
    };
  }
  // The tiles in view (parts) painted together into one picture of w x h art px from (x0, y0), as paint above does them one by
  // one: the same px, for a tenth of the work. Where each bit of a tile's foam lies, and what keeps it off (the masks cm and hm,
  // mr their count; the ships), holds while those do: worked out once a tile (places), wherever the view goes. What changes is
  // the wave, and it has a thousand places (ph): its alphas are worked out once a step. → paint(t, d: the picture's RGBA): did it paint anything?
  const _lut = [0, 1, 2].map(() => ({ a: new Float64Array(1000), px: new Uint32Array(1000) })), _byte = new Uint8ClampedArray(1);
  const _cur = { dx: new Int8Array(100), a: new Float64Array(100), px: new Uint32Array(100) };
  const _rgb = [FOAM, FOAM, FOAM_D].map(c => c[0] | c[1] << 8 | c[2] << 16), _DRGB = FOAM_D[0] | FOAM_D[1] << 8 | FOAM_D[2] << 16;
  const tone = (L, i, a, rgb) => { L.a[i] = a; if (a > 0) { _byte[0] = a * 255; L.px[i] = (rgb | _byte[0] << 24) >>> 0; } else L.px[i] = 0; };
  function waves(t) {
    for (let i = 0; i < 1000; i++) {
      const u = Math.sin(i / 1000 * Math.PI * SURF.waves - t * SURF.speed) * 0.5 + 0.5, k = u < SURF.cover ? 0 : (u - SURF.cover) / (1 - SURF.cover);
      const a1 = u < SURF.cover ? 0 : SURF.a1 * k, a2 = k > 0.5 ? SURF.a2 * (k - 0.5) * 2 : 0, a3 = k > 0.78 ? SURF.a3 * (k - 0.78) / 0.22 : 0;
      tone(_lut[0], i, a1, _rgb[0]); tone(_lut[1], i, a2, _rgb[1]); tone(_lut[2], i, a3, _rgb[2]);
    }
  }
  function places(t, key, cm, hm) {
    const box = [t.x0 - 3, t.y0 - 3, t.x0 + TILE + 2, t.y0 + TILE + 2], sb = ships().filter(b => meets(b, box)), foam = [], cur = [];
    const free = (x, y) => {
      for (const b of sb) if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return false;
      return !(x >= 0 && y >= 0 && x < W && y < H && ((cm && cm[y * W + x]) || (hm && hm[y * W + x])));
    };
    for (let i = 0; i < t.shore.length; i += 3) {                      // (ph, which of the three, its place)
      const x = t.x0 + t.shore[i], y = t.y0 + t.shore[i + 1], d = DIRS[t.shore[i + 2] & 7], reach = Math.max(1, t.shore[i + 2] >> 3), ph = (x * 7 + y * 13) % 1000;
      for (let j = 1; j <= Math.min(3, reach); j++) { const X = Math.round(x + d[0] * j), Y = Math.round(y + d[1] * j); if (free(X, Y)) foam.push(ph, j - 1, X, Y); }
    }
    // the currents: (ph of a hundred, its place at dx 0, and the px of its two rows it may take, -5 to 12 across, a bit each)
    for (let i = 0; i < t.arcs.length; i += 2) {
      const x = t.x0 + t.arcs[i], y = t.y0 + t.arcs[i + 1], may = [0, 0];
      for (let r = 0; r < 2; r++) for (let c = -5; c < 5 + CUR.len; c++) if (x + c >= box[0] && x + c <= box[2] && free(x + c, y + r)) may[r] |= 1 << (c + 5);
      if (may[0] || may[1]) cur.push((x * 31 + y * 17) % 100, x, y, may[0], may[1]);
    }
    return { key, foam: Int32Array.from(foam), cur: Int32Array.from(cur) };
  }
  function together(parts, x0, y0, w, h, cm, hm, mr) {
    ships();
    const key = mr + '|' + _shipKey;
    const runs = parts.map(({ tile: t }) => {
      if (!t.at || t.at.key !== key) t.at = places(t, key, cm, hm);
      // (whole: all of it in the picture, no px to be looked at)
      return { foam: t.at.foam, cur: t.at.cur, whole: t.x0 - 3 >= x0 && t.y0 - 3 >= y0 && t.x0 + TILE + 2 < x0 + w && t.y0 + TILE + 2 < y0 + h };
    });
    return (now, d) => {
      const d32 = new Uint32Array(d.buffer);
      let some = false;
      const over = (o, a, rgb) => {                                   // (over what lies there, as map-fx.js put)
        const q = o * 4, A = d[q + 3] / 255, out = a + A * (1 - a);
        for (let k = 0; k < 3; k++) d[q + k] = (((rgb >> (k * 8)) & 255) * a + d[q + k] * A * (1 - a)) / out;
        d[q + 3] = out * 255;
      };
      waves(now);
      for (let i = 0; i < 100; i++) {
        const u = (now * CUR.speed + i / 100) % 1, al = Math.sin(u * Math.PI) * CUR.alpha;
        _byte[0] = al * 255;
        _cur.dx[i] = Math.round(u * 10 - 5); _cur.a[i] = al; _cur.px[i] = al > 0 ? (_DRGB | _byte[0] << 24) >>> 0 : 0;
      }
      for (const { foam, cur, whole } of runs) {
        for (let i = 0; i < foam.length; i += 4) {
          const L = _lut[foam[i + 1]], px = L.px[foam[i]];
          if (!px) continue;
          const x = foam[i + 2] - x0, y = foam[i + 3] - y0, o = y * w + x;
          if (!whole && (x < 0 || y < 0 || x >= w || y >= h)) continue;
          some = true;
          if (d32[o]) over(o, L.a[foam[i]], _rgb[foam[i + 1]]); else d32[o] = px;
        }
        for (let i = 0; i < cur.length; i += 5) {
          const ph = cur[i], px = _cur.px[ph], c = _cur.dx[ph] + 5, x = cur[i + 1] + c - 5 - x0, y = cur[i + 2] - y0;
          if (!px) continue;
          for (let j = 0; j < CUR.len; j++) {
            const r = (j >> 1) & 1, X = x + j, Y = y + r;
            if (!(cur[i + 3 + r] >> (c + j) & 1) || (!whole && (X < 0 || Y < 0 || X >= w || Y >= h))) continue;
            const o = Y * w + X;
            some = true;
            if (d32[o]) over(o, _cur.a[ph], _DRGB); else d32[o] = px;
          }
        }
      }
      return some;
    };
  }
  function waterRev() {
    plan();
    return _tiles ? 'w' + _planRev : '';
  }
  function waterBuild() {
    if (!_tiles) return [];
    if (!_tileParts) _tileParts = _tiles.map(tilePart);
    return _tileParts;
  }

  // The plan: { ports: [{ id, k, node, at (its anchorage), out (unit, node → sea), zones }], routes:
  // [{ a, b, k, lane, box, zones }] } — the routes' lanes filled in a few at a time.
  let _plan = null, _planRev = 0, _planning = null, _tiles = null, _tileParts = null;
  // The lanes found ahead (js/data-map-lanes.js, scripts/map-bake/bake-lanes.js): the coasts and the towns are the same in every
  // campaign, and to find them took a phone 1.3 s and more of a campaign's first seconds. A lane is its steps, a digit each
  // (STEPS8), from the one anchorage to the other. Used only while the file's key is the map's: else, and where a pair isn't in
  // it, found here as before. → px from a to b; null: there is none; undefined: not in the file.
  const LANE_REV = 1;          // the way a lane is found (laneSteps, footprintClear, anchorage): bump it with any change to them, then run bake-lanes.js
  const STEPS8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const lanesKey = () => II.mapTerrain.groundKey() + '.' + LANE_REV;
  function laneKept(a, b) {
    const F = window.MAP_LANES_BAKED, s = F && F.key === lanesKey() ? F.lanes[a.join() + '>' + b.join()] : undefined;
    if (s === undefined) return undefined;
    if (!s) return null;
    const L = new Int32Array(s.length + 1);
    let x = a[0], y = a[1];
    L[0] = y * W + x;
    for (let i = 0; i < s.length; i++) { const d = STEPS8[s.charCodeAt(i) - 48]; x += d[0]; y += d[1]; L[i + 1] = y * W + x; }
    return x === b[0] && y === b[1] ? L : undefined;
  }
  // For the bake: every pair's lane as the file has it, once the plan is whole.
  function lanesOut() {
    if (!_plan || !_planned) return null;
    const lanes = {};
    for (const { a, b, lane: L } of _plan.routes) {
      let s = '';
      if (L) for (let i = 1; i < L.length; i++) { const dx = L[i] % W - L[i - 1] % W, dy = ((L[i] / W) | 0) - ((L[i - 1] / W) | 0); s += STEPS8.findIndex(d => d[0] === dx && d[1] === dy); }
      lanes[a.at.join() + '>' + b.at.join()] = s;
    }
    return { key: lanesKey(), lanes };
  }
  let _planned = false;
  function* planning() {
    const cls = II.mapTerrain.classes(), g = II.mapRegions.grid();
    const dc = coastDistance(cls);
    yield;
    const fit = footprintClear(cls);
    yield;
    // The water's tiles first: one O(N) pass, so the surf is up long before the lanes are found.
    _tiles = yield* waterTiles(cls, dc);
    _tileParts = null;
    _planRev++;
    yield;
    const ports = [];
    for (const r of G.regions) {
      if (!r || r.isSea || !regionIsCoastal(r)) continue;
      const n = nodeArt(r), at = n && anchorage(n, cls, dc);
      if (!at) continue;
      const l = Math.hypot(at[0] - n[0], at[1] - n[1]) || 1;
      // paired by the sea its ships leave from — its anchorage's — not every sea its region borders (bug list V7: Ariminum's
      // anchorage is on the Adriatic, yet it could pair with Ligurian ports); the region's seas when the grid can't say
      const ai = at[1] * W + at[0], own = g && g.sea && g.sea[ai] ? g.seaIds[g.sea[ai]] : null;
      ports.push({ id: r.id, k: ports.length + 1, node: n, at, out: [(at[0] - n[0]) / l, (at[1] - n[1]) / l], zones: own ? [String(own)] : adj(r.id).filter(isSeaZone) });
    }
    const linked = (p, q) => p.zones.some(z => q.zones.includes(z) || adj(z).some(y => q.zones.includes(y)));
    const pairs = new Map();
    for (const p of ports) {
      const near = ports.filter(q => q !== p && Math.hypot(q.at[0] - p.at[0], q.at[1] - p.at[1]) <= MAX_LEG && linked(p, q))
        .sort((q, u) => Math.hypot(q.at[0] - p.at[0], q.at[1] - p.at[1]) - Math.hypot(u.at[0] - p.at[0], u.at[1] - p.at[1]));
      for (const q of near.slice(0, PARTNERS)) { const [a, b] = p.k < q.k ? [p, q] : [q, p]; pairs.set(a.k + ':' + b.k, [a, b]); }
    }
    const routes = [...pairs.values()].map(([a, b]) => ({ a, b, k: a.k * 1000 + b.k, lane: null, box: null, zones: null }));
    _plan = { ports, routes, dc, fit };
    _planRev++;
    yield;
    for (const r of routes) {
      const kept = laneKept(r.a.at, r.b.at), L = kept !== undefined ? kept : yield* laneSteps(r.a.at, r.b.at, cls, dc, fit);
      if (L && L.length > 2) {
        let x0 = W, y0 = H, x1 = 0, y1 = 0;
        const zones = new Set();
        for (const i of L) {
          const x = i % W, y = (i / W) | 0;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          if (g && g.sea[i]) zones.add(g.seaIds[g.sea[i]]);
        }
        Object.assign(r, { lane: L, box: [x0, y0, x1, y1], zones: [...zones] });
      }
      yield r;
    }
  }
  // Runs the plan while the browser is idle; the parts are built again after each slice that
  // brings lanes.
  function plan() {
    if (_planning || typeof G === 'undefined' || !G || !G.regions || !G.regions.length || !II.mapTerrain.classes() || !II.mapRegions.grid()) return;
    // not under the 3D map (map3d-traffic.js sails its own; a step of this, ~0.2 s, came as a new campaign began): made
    // when the 2D map shows
    if (II.map3d && II.map3d.inUse && II.map3d.inUse()) return;
    const it = _planning = planning();
    const idle = fn => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(() => fn({ timeRemaining: () => 8, didTimeout: false }), 40));
    const step = deadline => {
      // not while the camera moves (II.map.moving): a step of the plan can outlast a frame
      if (II.map && II.map.moving && II.map.moving()) { setTimeout(() => idle(step), 300); return; }
      const end = performance.now() + Math.max(deadline.timeRemaining() - 2, deadline.didTimeout ? 6 : 1);
      let r, lanes = false;
      try {
        do { r = it.next(); if (r.value) lanes = true; } while (!r.done && performance.now() < end);
      } catch (e) {
        console.warn('map-fx-sea: the sea lanes failed', e);
        return;
      }
      if (lanes || r.done) { _planRev++; II.mapFx.wake(); }
      if (!r.done) idle(step); else _planned = true;
    };
    idle(step);
  }

  // ── what sails now ─────────────────────────────────────────────────────────
  // What a lane keeps off: the fleets riding at sea, the wrecks, a blockade's picket (boxes, 3 px round).
  function obstacles() {
    const out = [], box = (x0, y0, sp) => [x0 - 3, y0 - 3, x0 + sp.w + 2, y0 + sp.h + 2];
    for (const d of (II.mapHosts.drawn ? II.mapHosts.drawn() : [])) if (d.m.kind === 'fleet') out.push(box(d.x0, d.y0, d.sp));
    for (const l of (II.mapWar && II.mapWar.laid ? II.mapWar.laid() : [])) if (l.wreck) out.push(box(l.x0, l.y0, l.sp));
    for (const L of (II.mapTowns.live ? II.mapTowns.live() : [])) if (L.k === 'picket') out.push([L.box[0] - 3, L.box[1] - 3, L.box[2] + 3, L.box[3] + 3]);
    return out;
  }
  function crosses(r, boxes) {
    for (const b of boxes) {
      if (!meets(b, r.box)) continue;
      for (const i of r.lane) { const x = i % W, y = (i / W) | 0; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return true; }
    }
    return false;
  }
  // The ports that may put out now: explored, not blockaded (the towns' last bake).
  function openPorts() {
    const blockaded = new Set();
    for (const t of (II.mapTowns.fxData().towns || [])) if (t.blockadeBy) blockaded.add(t.id);
    return p => _fogExplored(p.id) && !blockaded.has(p.id);
  }
  const harbor = id => typeof buildingLevel === 'function' && buildingLevel(R(id), 'harbor') > 0;

  // A merchantman's part: sailing `slot` of route r. Its sailings come round every P s (the lane's
  // time and a rest); sailing k goes a → b or back by turns; in Winter only one in four puts out.
  // The ship's place in its own canvas. Square and wide enough for the whole wake, which reaches
  // WAKE_N × 2 + 2 px astern along the lane — any way the lane runs.
  const WAKE_N = 11, LX = 24, LY = 24;
  function shipPart(r, slot, winter) {
    const L = r.lane, n = L.length, T = n / SPEED, P = T + REST[0] + REST[1] * hash(r.k, slot, 1), phase = hash(r.k, slot, 2) * P;
    const pt = (back, s) => { const i = L[back ? n - 1 - s : s]; return [i % W, (i / W) | 0]; };
    const at = t => {
      const q = t + phase, k = Math.floor(q / P), u = q - k * P;
      if (u >= T || (winter && hash(r.k, slot, k, 3) >= WINTER)) return null;
      const s = Math.min(n - 1, Math.floor(u * SPEED)), back = (k + slot) & 1;
      return { k, u, s, back, al: Math.min(1, u / FADE, (T - u) / FADE), bob: Math.floor((u + phase) / 1.2) % 2 ? -1 : 0 };
    };
    return {
      kind: 2, what: 'merchantman', box: [r.box[0] - LX, r.box[1] - LY, r.box[2] + LX, r.box[3] + LY], size: [2 * LX + 1, 2 * LY + 1],
      origin: t => { const a = at(t), p = a ? pt(a.back, a.s) : pt(0, 0); return [p[0] - LX, p[1] - LY]; },
      frame: t => { const a = at(t); return a ? a.k + ':' + a.s + ':' + a.bob + ':' + Math.round(a.al * 4) : 'x'; },
      paint(put, t) {
        const a = at(t);
        if (!a) return;
        const [x, y] = pt(a.back, a.s), ahead = pt(a.back, Math.min(n - 1, a.s + 8)), behind = pt(a.back, Math.max(0, a.s - 8));
        const west = ahead[0] < behind[0], S = sprites();
        // The wake, before the hull so the ship covers its first px: it follows the lane astern, so
        // it marks the water the ship has been through and bends where the lane bends. (A line held
        // behind the hull was tried in the mock-ups and slid along with the ship — wrong: a wake
        // stays with the water. The user, 2026-10-24.)
        for (let i = 0; i < WAKE_N; i++) {
          const s2 = a.s - (2 + i * 2);
          if (s2 < 0) break;
          const [wx, wy] = pt(a.back, s2), [bx, by] = pt(a.back, Math.max(0, s2 - 4));
          const hx = wx - bx, hy = wy - by, hl = Math.hypot(hx, hy) || 1, nx = -hy / hl, ny = hx / hl;
          const fade = (1 - i / (WAKE_N + 1)) * 0.5 * a.al;
          put(LX + wx - x, LY + wy - y + 1 + a.bob, FOAM, fade);
          if (i > 2) {
            put(LX + wx - x + nx, LY + wy - y + ny + 1 + a.bob, FOAM_D, fade * 0.4);
            put(LX + wx - x - nx, LY + wy - y - ny + 1 + a.bob, FOAM_D, fade * 0.4);
          }
        }
        blitSp(put, west ? S.shipW : S.ship, LX, LY + a.bob, a.al);
      },
    };
  }

  let _warSeen = null, _warN = 0;
  function seaRev() {
    plan();
    const laid = II.mapWar && II.mapWar.laid ? II.mapWar.laid() : null;
    if (laid !== _warSeen) { _warSeen = laid; _warN++; }
    const vis = window._fogVisCache;
    return [_planRev, typeof G !== 'undefined' && G ? G.turn : 0, vis ? vis.size : -1, II.mapTowns.liveRev ? II.mapTowns.liveRev() : 0,
      II.mapHosts.drawnRev ? II.mapHosts.drawnRev() : 0, _warN].join('|');
  }
  function seaBuild() {
    if (!_plan) return [];
    const open = openPorts(), boxes = obstacles(), winter = typeof season === 'function' && season() === 'Winter', out = [];
    for (const r of _plan.routes) {
      if (!r.lane || !open(r.a) || !open(r.b) || !r.zones.every(z => _fogExplored(z)) || crosses(r, boxes)) continue;
      const slots = harbor(r.a.id) || harbor(r.b.id) ? 2 : 1, key = slots + (winter ? 'w' : '');
      if (r.key !== key) { r.key = key; r.parts = []; for (let s = 0; s < slots; s++) r.parts.push(shipPart(r, s, winter)); }
      out.push(...r.parts);
    }
    return out;
  }

  // ── the wildlife ───────────────────────────────────────────────────────────
  // A flock of five gulls crossing the coast at port p, from out at sea along the shore and in, in
  // a window now and then.
  function flight(p) {
    const [px, py] = p.at, [ux, uy] = p.out, vx = -uy, vy = ux;
    return [[px + ux * 10 - vx * 26, py + uy * 10 - vy * 26], [px - ux * 6 + vx * 26, py - uy * 6 + vy * 26]];
  }
  function gullsPart(p) {
    const [from, to] = flight(p), ph = hash(p.k, 5) * GULLS[0];
    const u = t => {
      const q = t + ph, k = Math.floor(q / GULLS[0]), e = (q - k * GULLS[0]) / GULLS[2];
      return e < 1 && hash(p.k, k, 6) < GULLS[1] ? e : null;
    };
    return {
      kind: 2, what: 'gulls', box: [Math.floor(Math.min(from[0], to[0])) - 8, Math.floor(Math.min(from[1], to[1])) - 6, Math.ceil(Math.max(from[0], to[0])) + 12, Math.ceil(Math.max(from[1], to[1])) + 8],
      frame: t => (detail() && u(t) != null ? Math.floor(t * 12) : 'x'),
      paint(put, t) {
        const e = detail() ? u(t) : null;
        if (e == null) return;
        [[0, 0], [4, -2], [8, 1], [-4, 3], [2, 4]].forEach(([ox, oy], i) => {
          const x = Math.round(from[0] + (to[0] - from[0]) * e + ox + Math.sin(t * 2 + i) * 1.2), y = Math.round(from[1] + (to[1] - from[1]) * e + oy + Math.cos(t * 1.6 + i));
          const up = (Math.floor(t * 4) + i + p.k) % 3 === 0, a = Math.min(1, e * 6, (1 - e) * 6);
          (up ? [[-1, -1], [1, -1]] : [[-1, 0], [1, 0]]).forEach(([dx, dy]) => put(x + dx, y + dy, GULL, a));
          put(x, y, GULL_D, a);
        });
      },
    };
  }
  function wildRev() {
    plan();
    const vis = window._fogVisCache;
    return [_planRev, vis ? vis.size : -1, II.mapTowns.liveRev ? II.mapTowns.liveRev() : 0].join('|');
  }
  function wildBuild() {
    if (!_plan) return [];
    const open = openPorts(), lit = II.mapRegions.lit(), out = [];
    const clear = pts => !lit || pts.every(([x, y]) => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < W && y < H && lit[y * W + x] === 255; });
    for (const p of _plan.ports) {
      if (!open(p)) continue;
      if (!p.wild) p.wild = { gulls: gullsPart(p) };
      if (clear(flight(p))) out.push(p.wild.gulls);
    }
    return out;
  }

  II.mapFx.addSource({ feature: 'sea', rev: seaRev, build: seaBuild });
  II.mapFx.addSource({ feature: 'wildlife', rev: wildRev, build: wildBuild });
  II.mapFx.addSource({ feature: 'water', rev: waterRev, build: waterBuild });
  // for the node tests and the mock-ups
  II.mapFx._sea = { sprites, lane, coastDistance, footprintClear, anchorage, waterTiles, tilePart, plan: () => _plan, tiles: () => _tiles, lanesKey, lanesOut };
})();

;
// js/map-fx-roads.js
// ─────────────────────────────────────────────────────────────────────────────
// map-fx-roads.js — caravans on the roads, the land's merchantmen (docs/features/Implemented/land-caravans.md; the
// mock-up's source is docs/mockups/land-caravans/scripts/caravans.js). A source of parts for II.mapFx, feature
// 'caravans':
//   • a caravan walks one road route (ROAD_ROUTES) between two towns: out of one with a quick fade, along the road at
//     SPEED art px a second, into the other; a rest; then back — now one way, now the other, as a merchantman sails;
//   • only between explored towns — on every route, the built roads and the tracks alike —, never between two owners
//     at war, never to or from a town under siege; a trade post at either end sends one more; in Winter one walk in
//     three;
//   • it keeps clear of the armies: never on a road where it would touch a host standing by it, nor on one a march goes
//     along (held for its card or on its way) — a road that closes, its caravan fades where it is; one that opens, the
//     next walk sets out from a town (none appears mid-road); drawn under the marches and the standards;
//   • two caravans that meet (passing on a road, side by side out of a town) stand as the hosts do: the one lower on
//     the map in front, the other hidden behind it;
//   • its look by the people it sets out from (the town's style, map-towns.js): an ox cart (Rome, Carthage, the Gauls,
//     the Germans), a string of mules or donkeys with their driver (the Greeks, Macedon, Pontus, the Illyrians and
//     Iberians, the Caucasus, the Dacians, Egypt), camels (Parthia, Arabia, the Numidians), a felt-covered wagon (the
//     steppe); outlined in ink as the hosts and the merchantmen are (the hosts' painter kit), no colours of its own;
//   • its legs pace (two frames), and it kicks up a little dust behind it along the road — the land's wake.
// Added on the overlay (kind 2, from EXTRAS_ZOOM up), off the name chips (map-fx.js's chip mask). Nothing saved.
// Loads after map-fx-sea.js (index.html, mobile.html — not the headless sandboxes); top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, S = MAP_ART_SCALE;
  const SPEED = 4 * S, FADE = 0.6, PACE = 0.28;          // art px a second; fading in and out (s); a pace (s)
  const REST = [40, 80];                                    // a route's rest between walks: at least, and up to this more (s)
  const WINTER = 1 / 3;
  const OFF_TOWN = 1;                                       // a walk starts and ends with the caravan this far clear of the towns' boxes
  const GIVE_WAY = 0.3;                                     // a caravan on a road that closes fades in this (s)
  const HOST_REACH = [12, 24];                              // a marching host round its feet: either side, up (art px)
  const hash = (...a) => { let h = 2166136261; for (const v of a) { h = Math.imul(h ^ ((v * 73856093) | 0), 16777619); h ^= h >>> 15; } return ((h >>> 0) % 100003) / 100003; };
  const DUST = [214, 198, 160], DUST_D = [180, 160, 122];

  // ── the looks: the beasts 6–8 px tall (the hosts' horse 9), each part its own ink outline, back to front;
  // eight facings — e (side-on), se (going down the road: the side view with its fore half a row lower, its near legs
  // the longer), s (head-on, coming), n (from behind, going), ne (going up: its fore half a row higher); w, sw, nw their
  // mirrors —; two paces (the legs). On a slant the string steps down (or up) the road a row or two a part, so it
  // follows the road and stays as short as on the flat. A part: [rows, colours, x, foot row].
  const LOOK_BY_STYLE = { roman: 'cart', punic: 'cart', gallic: 'cart', germanic: 'cart', hellenistic: 'mules', macedonian: 'mules',
    pontic: 'mules', illyrian: 'mules', iberian: 'mules', caucasian: 'mules', dacian: 'mules', egyptian: 'mules',
    parthian: 'camels', arab: 'camels', numidian: 'camels', steppe: 'wagon' };
  const OXC = { o: [222, 216, 200], O: [180, 172, 154], d: [150, 140, 124], q: [62, 48, 36], e: [70, 56, 44], h: [206, 198, 180] };
  const MULEC = { m: [132, 104, 80], M: [100, 78, 60], e: [80, 60, 44], p: [218, 196, 150], P: [178, 154, 110], q: [52, 38, 28], t: [70, 52, 38] };
  const CAMELC = { c: [210, 172, 116], C: [172, 136, 88], n: [196, 158, 104], b: [176, 70, 50], B: [130, 50, 40], l: [222, 204, 156] };
  const CARTC = { s: [224, 206, 158], S: [184, 164, 118], a: [200, 116, 74], A: [150, 82, 52], w: [156, 108, 60], W: [108, 74, 40], k: [72, 50, 30], K: [140, 100, 58], y: [118, 82, 46] };
  const FELT = { f: [234, 228, 212], F: [202, 194, 176], d: [74, 56, 38], w: [146, 102, 56], W: [104, 72, 40], k: [72, 50, 30], K: [140, 100, 58], y: [118, 82, 46] };
  const MAN = { h: [92, 66, 42], k: [214, 168, 124], c: [178, 150, 110], C: [142, 116, 84], l: [160, 120, 84], f: [62, 44, 28] };
  const P2 = (pace, a, b) => (pace ? b : a);
  // a side view on a slant: the columns from `at` on a row lower (dir 1, going down) or higher (dir -1, going up)
  function slant(rows, at, dir) {
    const n = rows.length, out = [];
    for (let k = 0; k <= n; k++) {
      const l = dir > 0 ? rows[k] : rows[k - 1], r = dir > 0 ? rows[k - 1] : rows[k];
      out.push((l ? l.slice(0, at) : '.'.repeat(at)) + (r ? r.slice(at) : '.'.repeat(rows[0].length - at)));
    }
    while (out.length && !/[^.]/.test(out[0])) out.shift();
    while (out.length && !/[^.]/.test(out[out.length - 1])) out.pop();
    return out;
  }
  const OX = {
    e: p => ['......q.', '.oooooh.', 'oooooohh', 'Ooooood.', P2(p, '.d.d..d.', '..d.d..d'), P2(p, '.q.q..q.', '..q.q..q')],
    se: p => slant(OX.e(p), 4, 1),
    s: p => ['q...q', 'qoooq', 'ooooO', '.oOO.', P2(p, '.d.d.', '.d..d'), P2(p, '.q.q.', '.q..q')],
    n: () => ['q...q', '.ooo.'],
    ne: p => slant(OX.e(p), 4, -1),
  };
  const DRIVER = {
    e: p => ['hk', 'cc', 'cC', 'cC', P2(p, 'll', '.l'), P2(p, 'ff', '.f')],
    s: p => ['hh', 'kk', 'cC', 'cC', P2(p, 'll', 'l.'), P2(p, 'ff', 'f.')],
    n: p => ['hh', 'hh', 'cC', 'cC', P2(p, 'll', '.l'), P2(p, 'ff', '.f')],
  };
  DRIVER.se = DRIVER.e; DRIVER.ne = DRIVER.n;
  const CART = {
    e: () => ['.ss.a.', 'sSSsaA', 'wwwwwW', '.kkk.y', '.kKk..', '.kkk..'],
    s: () => ['.ssaa.', 'sSSaAa', 'kwwwwk', 'k....k', 'k....k'],
    n: () => ['.ssaa.', 'sSSaAa', 'kWWWWk', 'k....k', 'k....k'],
  };
  CART.se = CART.ne = CART.e;
  const WAGON = {
    e: () => ['.fff...', 'fFFFf..', 'fFFFFf.', 'wwwwwWy', 'kk..kk.', 'kk..kk.'],
    s: () => ['.fff.', 'fFFFf', 'fdddF', 'fdddF', 'wwwwW', 'k...k'],
    n: () => ['.fff.', 'fFFFf', 'fFdFF', 'fdddF', 'WWWWW', 'k...k'],
  };
  WAGON.se = WAGON.ne = WAGON.e;
  const MULE = {
    e: p => ['.....e.', '.pp..mm', 'pPPpmm.', 'mmmmmm.', P2(p, '.m..m..', '..mm...'), P2(p, '.q..q..', '..qq...')],
    se: p => slant(MULE.e(p), 4, 1),
    s: p => ['.e.e.', 'pmmmp', 'pmmMp', '.mMM.', P2(p, '.m.m.', '.m..m'), P2(p, '.q.q.', '.q..q')],
    n: p => ['.e.e.', 'pmmmp', 'pPmPp', '.mtm.', P2(p, '.m.m.', '.m..m'), P2(p, '.q.q.', '.q..q')],
    ne: p => slant(MULE.e(p), 4, -1),
  };
  const CAMEL = {
    e: p => ['.....nn', '.....n.', '.ll..n.', 'bBBb.n.', 'cccccn.', 'Ccccc..', P2(p, '.c..c..', '..cc...'), P2(p, '.c..c..', '.c..c..')],
    se: p => slant(CAMEL.e(p), 3, 1),
    s: p => ['.nn..', '.n...', '.lll.', 'bBBBb', 'ccccC', '.cCc.', P2(p, '.c.c.', '..cc.'), P2(p, '.c.c.', '.c.c.')],
    n: p => ['..n..', '.lll.', 'bBBBb', 'ccccC', '.cCC.', P2(p, '.c.c.', '..cc.'), P2(p, '.c.c.', '.c.c.')],
    ne: p => slant(CAMEL.e(p), 3, -1),
  };
  // the caravans, by facing: each part [rows, colours, x, foot row], drawn back to front
  const LOOKS = {
    cart: (p, f) => ({
      e: [[CART.e(), CARTC, 0, 5], [OX.e(p), OXC, 6, 5], [DRIVER.e(p), MAN, 15, 5]],
      se: [[CART.se(), CARTC, 0, 5], [OX.se(p), OXC, 6, 7], [DRIVER.se(p), MAN, 15, 9]],
      s: [[CART.s(), CARTC, 1, 4], [OX.s(p), OXC, 1, 9], [DRIVER.s(p), MAN, 7, 9]],
      n: [[OX.n(p), OXC, 1, 1], [CART.n(), CARTC, 1, 5], [DRIVER.n(p), MAN, 8, 5]],
      ne: [[DRIVER.ne(p), MAN, 15, 5], [OX.ne(p), OXC, 6, 7], [CART.ne(), CARTC, 0, 9]],
    })[f],
    mules: (p, f) => ({
      e: [[MULE.e(1 - p), MULEC, 0, 5], [MULE.e(p), MULEC, 8, 5], [DRIVER.e(p), MAN, 16, 5]],
      se: [[MULE.se(1 - p), MULEC, 0, 6], [MULE.se(p), MULEC, 8, 8], [DRIVER.se(p), MAN, 16, 9]],
      s: [[MULE.s(1 - p), MULEC, 4, 5], [MULE.s(p), MULEC, 1, 8], [DRIVER.s(p), MAN, 7, 10]],
      n: [[DRIVER.n(p), MAN, 0, 5], [MULE.n(1 - p), MULEC, 4, 6], [MULE.n(p), MULEC, 1, 9]],
      ne: [[DRIVER.ne(p), MAN, 16, 5], [MULE.ne(1 - p), MULEC, 8, 7], [MULE.ne(p), MULEC, 0, 9]],
    })[f],
    camels: (p, f) => ({
      e: [[CAMEL.e(1 - p), CAMELC, 0, 7], [CAMEL.e(p), CAMELC, 8, 7], [DRIVER.e(p), MAN, 16, 7]],
      se: [[CAMEL.se(1 - p), CAMELC, 0, 8], [CAMEL.se(p), CAMELC, 8, 10], [DRIVER.se(p), MAN, 16, 11]],
      s: [[CAMEL.s(1 - p), CAMELC, 4, 7], [CAMEL.s(p), CAMELC, 1, 10], [DRIVER.s(p), MAN, 7, 10]],
      n: [[DRIVER.n(p), MAN, 0, 5], [CAMEL.n(1 - p), CAMELC, 4, 6], [CAMEL.n(p), CAMELC, 1, 9]],
      ne: [[DRIVER.ne(p), MAN, 16, 7], [CAMEL.ne(1 - p), CAMELC, 8, 9], [CAMEL.ne(p), CAMELC, 0, 11]],
    })[f],
    wagon: (p, f) => ({
      e: [[WAGON.e(), FELT, 0, 5], [OX.e(p), OXC, 7, 5]],
      se: [[WAGON.se(), FELT, 0, 5], [OX.se(p), OXC, 7, 7]],
      s: [[WAGON.s(), FELT, 1, 5], [OX.s(p), OXC, 1, 9]],
      n: [[OX.n(p), OXC, 1, 1], [WAGON.n(), FELT, 1, 6]],
      ne: [[OX.ne(p), OXC, 7, 7], [WAGON.ne(), FELT, 0, 9]],
    })[f],
  };
  function mirror(sp) {
    const data = new Uint8ClampedArray(sp.data.length);
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
      const a = (y * sp.w + x) * 4, b = (y * sp.w + sp.w - 1 - x) * 4;
      for (let k = 0; k < 4; k++) data[b + k] = sp.data[a + k];
    }
    return { w: sp.w, h: sp.h, ax: sp.w - 1 - sp.ax, ay: sp.ay, data };
  }
  const _sprites = {};
  const MIRROR = { e: 'w', se: 'sw', ne: 'nw' };
  // look → { e, se, s, sw, w, nw, n, ne: [pace 0, pace 1] } sprites, each anchored at the middle of its foot row
  function spriteOf(look) {
    if (_sprites[look]) return _sprites[look];
    const MH = II.mapHosts, out = { e: [], se: [], s: [], sw: [], w: [], nw: [], n: [], ne: [] };
    for (const f of ['e', 'se', 's', 'n', 'ne']) for (let pace = 0; pace < 2; pace++) {
      let parts = LOOKS[look](pace, f).map(([rows, cols, x, foot]) => [rows, cols, x, foot - rows.length + 1]);
      const top = Math.min(...parts.map(q => q[3]));
      parts = parts.map(([rows, cols, x, y]) => [rows, cols, x, y - top]);
      let w = 0, h = 0;
      for (const [rows, , x, y] of parts) { w = Math.max(w, x + rows[0].length); h = Math.max(h, y + rows.length); }
      const g = MH._grid(w + 2, h + 2);
      for (const [rows, cols, x, y] of parts) MH._stamp(g, t => MH._rows(t, rows, x + 1, y + 1, cols));
      const sp = MH._finish(g, (w >> 1) + 1, h, null);
      out[f].push(sp);
      if (MIRROR[f]) out[MIRROR[f]].push(mirror(sp));
    }
    return (_sprites[look] = out);
  }
  // the facing for a step along the road (dx, dy over a few px): the nearest of the eight, each taking 45°
  const FACINGS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
  const facingOf = (dx, dy) => FACINGS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];

  // ── the routes (once): each ROAD_ROUTES route as its px from a to b, trimmed where the caravan would touch a town ──
  let _routes = null, _townKey = '';
  function routes() {
    const key = II.mapTowns.shapeRev ? String(II.mapTowns.shapeRev()) : '';
    if (_routes && key === _townKey) return _routes;
    _townKey = key;
    _routes = [];
    if (typeof ROAD_ROUTES === 'undefined') return _routes;
    ROAD_ROUTES.forEach((rt, n) => {
      if (rt[6]) return;                                        // a hidden route: no road drawn, no caravan
      const f = rt[5], px = [];
      for (let i = 2; i < f.length; i += 2) {
        let x0 = f[i - 2], y0 = f[i - 1]; const x1 = f[i], y1 = f[i + 1];
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        let err = dx + dy;
        for (;;) {
          if (!px.length || px[px.length - 1][0] !== x0 || px[px.length - 1][1] !== y0) px.push([x0, y0]);
          if (x0 === x1 && y0 === y1) break;
          const e2 = 2 * err;
          if (e2 >= dy) { err += dy; x0 += sx; }
          if (e2 <= dx) { err += dx; y0 += sy; }
        }
      }
      const [rx, ru, rd] = reach(), g = OFF_TOWN;
      const off = b => b ? ([x, y]) => x + rx < b[0] - g || x - rx > b[2] + g || y + rd < b[1] - g || y - ru > b[3] + g : () => true;
      const outA = off(II.mapTowns.box(rt[0])), outB = off(II.mapTowns.box(rt[1]));
      let i0 = 0, i1 = px.length - 1;
      while (i0 < i1 && !outA(px[i0])) i0++;
      while (i1 > i0 && !outB(px[i1])) i1--;
      const path = px.slice(i0, i1 + 1);
      if (path.length < 12) return;
      let x0 = W, y0 = H, x1 = 0, y1 = 0;
      for (const [x, y] of path) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
      _routes.push({ k: n + 1, a: rt[0], b: rt[1], path, box: [x0, y0, x1, y1] });
    });
    return _routes;
  }

  // ── what walks now ──
  const atWar = (a, b) => !!(a && b && a !== b && typeof diploWarBetween === 'function' && diploWarBetween(a, b));
  const tradePost = id => typeof buildingLevel === 'function' && buildingLevel(R(id), 'trade_post') > 0;
  // ── the armies: where a caravan's feet may not be ──
  // A caravan's reach round its feet (its widest look and facing): either side, up, down.
  let _reach = null;
  function reach() {
    if (_reach) return _reach;
    let x = 0, up = 0, down = 0;
    for (const look of Object.keys(LOOKS)) for (const f of FACINGS) for (const sp of spriteOf(look)[f]) {
      x = Math.max(x, sp.ax, sp.w - 1 - sp.ax); up = Math.max(up, sp.ay); down = Math.max(down, sp.h - 1 - sp.ay);
    }
    return (_reach = [x, up, down]);
  }
  // The map in cells of CELL art px, a cell marked where a caravan's feet would bring it onto a host: one standing (the
  // base's sprite, 2 px round) or one marching — its way, from where it is held to where it lands, every 3 px.
  const CELL = 4, CW = Math.ceil(W / CELL), CH = Math.ceil(H / CELL);
  // (hosts: [x0, y0, x1, y1] art px boxes, ways: [[x, y], …] art px — the 3D map's, map3d-traffic.js; none: the 2D map's)
  function keptOff(hosts, ways) {
    const [rx, ru, rd] = reach(), mask = new Uint8Array(CW * CH);
    let any = false;
    const mark = (x0, y0, x1, y1) => {
      const cx0 = Math.max(0, Math.floor(x0 / CELL)), cy0 = Math.max(0, Math.floor(y0 / CELL));
      const cx1 = Math.min(CW - 1, Math.floor(x1 / CELL)), cy1 = Math.min(CH - 1, Math.floor(y1 / CELL));
      for (let cy = cy0; cy <= cy1; cy++) mask.fill(1, cy * CW + cx0, cy * CW + cx1 + 1);
      any = true;
    };
    // a caravan with its feet at (x, y) spans [x - rx, y - ru] … [x + rx, y + rd]: it meets the box [x0, y0, x1, y1] when
    // its feet are in this one
    const onto = (x0, y0, x1, y1) => mark(x0 - rx, y0 - rd, x1 + rx, y1 + ru);
    if (hosts) {
      for (const b of hosts) onto(b[0], b[1], b[2], b[3]);
      for (const way of ways || []) for (const [x, y] of way) onto(x - HOST_REACH[0], y - HOST_REACH[1], x + HOST_REACH[0], y + 1);
      return any ? mask : null;
    }
    for (const d of (II.mapHosts.drawn ? II.mapHosts.drawn() : [])) {
      if (d.m.kind !== 'fleet') onto(d.x0 - 2, d.y0 - 2, d.x0 + d.sp.w + 1, d.y0 + d.sp.h + 1);
    }
    for (const w of (II.mapFx.marching ? II.mapFx.marching() : [])) {
      if (w.landing || (w.m && w.m.kind === 'fleet')) continue;
      const way = w.way || [w.from, w.to];
      for (let k = 1; k < way.length; k++) {
        const [ax, ay] = way[k - 1], [bx, by] = way[k], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 3));
        for (let i = 0; i <= n; i++) {
          const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n;
          onto(x - HOST_REACH[0], y - HOST_REACH[1], x + HOST_REACH[0], y + 1);
        }
      }
    }
    return any ? mask : null;
  }
  function kept(r, mask) {
    if (!mask) return false;
    for (const [x, y] of r.path) if (mask[((y / CELL) | 0) * CW + ((x / CELL) | 0)]) return true;
    return false;
  }

  // A caravan's part: walk `slot` of route r. Its walks come round every P s (the road's time and a rest); walk k goes
  // a → b or back by turns; its look is the people's it sets out from. Since its road opened (r.since), only the walks
  // that set out after; since it closed, the walk on it fading out.
  const LX = 18, LY = 16;
  function caravanPart(r, slot, winter) {
    const L = r.path, n = L.length, T = n / SPEED, P = T + REST[0] + REST[1] * hash(r.k, slot, 1), phase = hash(r.k, slot, 2) * P;
    const pt = (back, s) => L[back ? n - 1 - s : s];
    const at = t => {
      const q = t + phase, k = Math.floor(q / P), u = q - k * P;
      if (u >= T || (winter && hash(r.k, slot, k, 3) >= WINTER)) return null;
      let al = Math.min(1, u / FADE, (T - u) / FADE);
      if (r.open && t - u < r.since) return null;
      if (!r.open && (al *= 1 - (t - r.since) / GIVE_WAY) <= 0) return null;
      const s = Math.min(n - 1, Math.floor(u * SPEED)), back = (k + slot) & 1;
      return { k, u, s, back, al, pace: Math.floor((u + phase) / PACE) % 2 };
    };
    const lookOf = back => {
      const from = R(back ? r.b : r.a), st = from && II.mapTowns ? townStyleOf(from.owner, from) : 'roman';
      return LOOK_BY_STYLE[st] || 'cart';
    };
    // where it is at t: its feet, its sprite (the facing the road's way over the next few px decides)
    const where = t => {
      const a = at(t);
      if (!a) return null;
      const [x, y] = pt(a.back, a.s), ahead = pt(a.back, Math.min(n - 1, a.s + 6)), behind = pt(a.back, Math.max(0, a.s - 6));
      return { a, x, y, sp: spriteOf(lookOf(a.back))[facingOf(ahead[0] - behind[0], ahead[1] - behind[1])][a.pace] };
    };
    const part = {
      kind: 2, what: 'caravan', z: -0.5, box: [r.box[0] - LX, r.box[1] - LY, r.box[2] + LX, r.box[3] + LY], size: [2 * LX + 1, 2 * LY + 1],
      where,
      origin: t => { const a = at(t), p = a ? pt(a.back, a.s) : pt(0, 0); return [p[0] - LX, p[1] - LY]; },
      frame: t => {
        const w = where(t);
        return w ? w.a.k + ':' + w.a.s + ':' + w.a.pace + ':' + Math.round(w.a.al * 4) + infront(part, w, t).map(o => '|' + o.x + ',' + o.y).join('') : 'x';
      },
      paint(put, t) {
        const w = where(t);
        if (!w) return;
        const { a, x, y, sp } = w, front = infront(part, w, t);
        // the dust: kicked up along the road behind it, settling
        for (let i = 0; i < 6; i++) {
          const s2 = a.s - (9 + i * 2);
          if (s2 < 0) break;
          const [dx, dy] = pt(a.back, s2), fade = (1 - i / 7) * 0.45 * a.al;
          put(LX + dx - x, LY + dy - y, i < 2 ? DUST : DUST_D, fade);
          if (i < 3) put(LX + dx - x, LY + dy - y - 1, DUST, fade * 0.5);
        }
        for (let j = 0; j < sp.h; j++) for (let i = 0; i < sp.w; i++) {
          const o = (j * sp.w + i) * 4;
          if (!sp.data[o + 3]) continue;
          const mx = x - sp.ax + i, my = y - sp.ay + j;
          if (front.some(f => covers(f, mx, my))) continue;                    // behind a caravan nearer the eye
          put(LX - sp.ax + i, LY - sp.ay + j, [sp.data[o], sp.data[o + 1], sp.data[o + 2]], sp.data[o + 3] / 255 * a.al);
        }
      },
    };
    return part;
  }
  // The caravans on the map at t (one look a frame), and those standing in front of one: lower on the map (or as low,
  // later in the list), their sprites meeting its own.
  let _all = [], _atT = null, _at = [];
  function onMap(t) {
    if (_atT === t) return _at;
    _atT = t; _at = [];
    _all.forEach((p, i) => { const w = p.where(t); if (w) _at.push({ p, i, x: w.x, y: w.y, sp: w.sp }); });
    return _at;
  }
  function infront(part, w, t) {
    const all = onMap(t), me = all.find(o => o.p === part);
    if (!me) return [];
    const x0 = w.x - w.sp.ax, y0 = w.y - w.sp.ay, x1 = x0 + w.sp.w, y1 = y0 + w.sp.h;
    return all.filter(o => o !== me && (o.y > me.y || (o.y === me.y && o.i > me.i)) &&
      o.x - o.sp.ax < x1 && o.x - o.sp.ax + o.sp.w > x0 && o.y - o.sp.ay < y1 && o.y - o.sp.ay + o.sp.h > y0);
  }
  const covers = (o, mx, my) => {
    const i = mx - (o.x - o.sp.ax), j = my - (o.y - o.sp.ay);
    return i >= 0 && j >= 0 && i < o.sp.w && j < o.sp.h && o.sp.data[(j * o.sp.w + i) * 4 + 3] > 0;
  };

  function rev() {
    const vis = window._fogVisCache;
    return [_townKey, typeof G !== 'undefined' && G ? G.turn : 0, vis ? vis.size : -1, II.mapHosts.drawnRev ? II.mapHosts.drawnRev() : 0,
      II.mapRoads && II.mapRoads.rev ? II.mapRoads.rev() : 0, Object.keys((typeof G !== 'undefined' && G && G.sieges) || {}).length,
      (II.mapFx.marching ? II.mapFx.marching() : []).map(w => w.key + (w.landing ? '.' : '')).join(',')].join('|');
  }
  let _built = false;
  function build() {
    if (typeof G === 'undefined' || !G || !G.regions || !II.mapTowns) return [];
    const mask = keptOff(), winter = typeof season === 'function' && season() === 'Winter', now = performance.now() / 1000, out = [];
    for (const r of routes()) {
      const A = R(r.a), B = R(r.b);
      const open = !!(A && B && _fogExplored(r.a) && _fogExplored(r.b)) &&      // every route: the built roads and the tracks
        !atWar(A.owner, B.owner) && !(G.sieges && (G.sieges[r.a] || G.sieges[r.b])) && !kept(r, mask);
      if (open !== !!r.open) { r.open = open; r.since = _built ? now : -Infinity; }
      if (!open && !(r.parts && now - r.since < GIVE_WAY)) continue;         // closed: kept only while its caravan fades
      if (open) {
        const slots = tradePost(r.a) || tradePost(r.b) ? 2 : 1, key = slots + (winter ? 'w' : '') + A.owner + B.owner;
        if (r.key !== key) { r.key = key; r.parts = []; for (let s = 0; s < slots; s++) r.parts.push(caravanPart(r, s, winter)); }
      }
      out.push(...r.parts);
    }
    _built = true; _all = out; _atT = null;
    return out;
  }

  II.mapFx.addSource({ feature: 'caravans', rev, build });
  II.mapFx._roads = { routes, spriteOf, LOOKS, LOOK_BY_STYLE, facingOf, keptOff, kept, reach };
})();

;
// js/map-table.js
// ─────────────────────────────────────────────────────────────────────────────
// map-table.js — the general's table under the campaign map (docs/features/Implemented/title-faction-v2.md §17, B1).
// The map lies on its sheet on a walnut table, lit by an oil lamp and a candle, the player's people's
// things round it — their cloak, cup, coins, crown, desk, blade and counters (TABLE_ART, baked by
// scripts/table-art/bake.js into img/table/). II.map.table.
//
//   • draw(ctx) — under the map's ground (map.js, first in _drawMapContent): the planks and the sheet
//     with the people's things on them, laid once per people into one picture on the art grid and
//     blitted as the ground is (II.mapTerrain.blit), so its px are the map's at any zoom.
//   • over(ctx) — the things lying across the sheet's edge (the dividers, the stones on its corners,
//     the blade, counters), over everything on the map (last in _drawMapContent).
//   • under(ctx) — both, beneath what a drag's or a zoom's frame has drawn (map-view.js): the pan and
//     zoom caches hold the map alone.
//   • margin() — how far past the map the camera may look, in map units at zoom 1: 0.9 of the
//     table's margin, so its own edge never shows (map-view.js clampPan); none until it has loaded.
//   • faction(key) — whose table, when it isn't the player's (the front door's faction stage); null
//     gives it back. prefetch(key) fetches one ahead; whenReady(fn) calls fn once the table to show
//     has come in (or failed to).
//   • The flames flicker and their glow breathes on the living map's overlay (a map-fx source,
//     'table'). With the living map off or reduced motion the lamp and the candle stand unlit; the
//     glow stays, baked into the planks.
// Loads after map-fx.js (its source); the map draws it from its first paint.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  if (typeof TABLE_ART === 'undefined') return;
  const T = TABLE_ART, AW = MAP_ART_W, AH = MAP_ART_H, RIM = 0.9;
  const TS = MAP_ART_SCALE;                             // art px per table px: the table as at the first art grid
  const ax = x => (x - T.mapX) * TS, ay = y => (y - T.mapY) * TS;   // table px → the map's art px

  function load(src, then, done) {
    const img = new Image();
    img.onload = () => { then(img); if (done) done(); };
    img.onerror = () => { console.warn('map-table: no ' + src); if (done) done(); };
    img.src = src;
    return img;
  }
  const redraw = () => { if (typeof drawMap === 'function') drawMap(); };
  // The 3D map in use (PC, map3d-view.js): this table lies unseen under it, so its pictures are neither fetched nor
  // decoded (1.5 s of the page's time as the title lifts, each people's sheet again on the faction stage). Were the 3D
  // map to fail, the 2D map fetches them as it draws.
  const off3d = () => !!(II.map3d && II.map3d.wanted && II.map3d.wanted() && II.map3d.supported() && !II.map3d.failed());

  // Who waits for the table (whenReady): called once the planks and the people's things are in, or
  // have failed to come (then the map shows without them).
  const _waiting = [];
  function settle() {
    const s = _sets[want()];
    if (_woodDone && s && s.done) _waiting.splice(0).forEach(fn => fn());
  }

  // The planks and the sheet, the same under every people.
  let _wood = null, _woodReady = false, _woodDone = false;
  function wood() {
    if (!_wood) _wood = load('img/table/wood.png', () => { _woodReady = true; redraw(); }, () => { _woodDone = true; settle(); });
  }

  // A people's things: their sheet of pictures, and once it's in, the ones over the sheet's edge cut
  // out of it (each blitted on its own).
  let _for = null;
  const _sets = {};
  const want = () => {
    const k = _for || (II.utils && II.utils.playerKey ? II.utils.playerKey() : 'rome');
    return T.things[k] ? k : 'rome';
  };
  function set(fac) {
    let s = _sets[fac];
    if (s) return s;
    s = _sets[fac] = { ready: false, done: false, over: [] };
    load('img/table/' + fac + '.png', img => {
      s.img = img;
      s.over = T.things[fac].filter(t => t[0] === 1).map(([, sx, sy, w, h, x, y]) => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, sx, sy, w, h, 0, 0, w, h);
        return { c, x: ax(x), y: ay(y) };
      });
      s.ready = true;
      if (fac === want()) redraw();
    }, () => { s.done = true; settle(); });
    return s;
  }

  // The table with its people's things, laid once per people. Until a people's things are in, the
  // last table stays (or the bare planks, the first time).
  let _pic = null, _picKey = '', _shown = null;
  function picture() {
    wood();
    const fac = want(), s = set(fac), key = fac + (s.ready ? '' : '?');
    // in a campaign only the player's people's things are wanted: the others, fetched for the faction stage (and
    // again whenever the front door shows), let go — 8 decoded sheets were ~50 MB kept all game
    if (!_for && !document.body.classList.contains('at-title-screen')) for (const k in _sets) if (k !== fac && _sets[k].done) delete _sets[k];
    if (_woodReady && key !== _picKey && (s.ready || !_pic)) {
      if (!_pic) { _pic = document.createElement('canvas'); _pic.width = T.w; _pic.height = T.h; }
      const c = _pic.getContext('2d');
      c.clearRect(0, 0, T.w, T.h);
      c.drawImage(_wood, 0, 0);
      if (s.ready) for (const [layer, sx, sy, w, h, x, y] of T.things[fac]) if (!layer) c.drawImage(s.img, sx, sy, w, h, x, y, w, h);
      _pic.rev = (_pic.rev || 0) + 1;                 // (painted over in place: map-list.js)
      _picKey = key;
      _shown = s.ready ? s : _shown;
    }
    return _woodReady ? _pic : null;
  }

  function draw(ctx) {
    if (off3d()) return;
    const pic = picture();
    if (pic && II.mapTerrain) II.mapTerrain.blit(ctx, pic, -T.mapX * TS, -T.mapY * TS, TS);
  }
  function over(ctx) {
    if (!_shown || !II.mapTerrain || off3d()) return;
    for (const o of _shown.over) II.mapTerrain.blit(ctx, o.c, o.x, o.y, TS);
  }
  // Under a frame already drawn ('destination-over', set by the caller): the things over the sheet's
  // edge first, then the table beneath them.
  function under(ctx) {
    over(ctx);
    draw(ctx);
  }
  function margin() {
    if (!_woodReady || !window.imgDrawW) return { x: 0, y: 0 };
    return { x: T.mapX * TS * RIM * imgDrawW / AW, y: T.mapY * TS * RIM * imgDrawH / AH };
  }
  function faction(key) {
    const k = key && T.things[key] ? key : null;
    if (k === _for) return;
    _for = k;
    if (off3d()) return;
    set(want());
    redraw();
  }
  /** Fetch a people's things ahead (the faction stage: a pick then lands on its table at once). */
  function prefetch(key) { if (T.things[key] && !off3d()) set(key); }
  /** fn() once the table to show has come in (the front door paints its first pictures after). */
  function whenReady(fn) { if (off3d()) { fn(); return; } wood(); set(want()); _waiting.push(fn); settle(); }

  // ── the flames, on the living map's overlay ──────────────────────────────────────────────
  // Each light a part: its flame's frame picked about nine times a second (mostly the still one),
  // painted px by px (its px are data: a picture from the game's folder can't be read back); its
  // glow drawn after it, in map space, a warm light that breathes with it.
  const F = T.flames;
  const pal = F.palette.map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const _frames = F.frames.map(rows => {
    const px = [];
    rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') px.push(x, y, pal[row.charCodeAt(x) - 97]); });
    return px;
  });
  const hash = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 7, 0xc2b2ae35); h ^= h >>> 13; return ((h >>> 0) % 10007) / 10007; };
  const flick = (t, i) => Math.floor(t * 9) * 2 + i;
  function flameParts() {
    return F.lights.map((L, i) => ({
      kind: 1, what: 'flame', z: 9,
      box: [ax(L.x), ay(L.y), ax(L.x) + F.w * TS - 1, ay(L.y) + F.h * TS - 1],
      frame: t => flick(t, i),
      paint(put, t) {
        const r = hash(flick(t, i), 1), px = _frames[r < 0.45 ? 0 : r < 0.65 ? 1 : r < 0.85 ? 2 : 3];
        for (let k = 0; k < px.length; k += 3) for (let dy = 0; dy < TS; dy++) for (let dx = 0; dx < TS; dx++) put(ax(L.x) + px[k] * TS + dx, ay(L.y) + px[k + 1] * TS + dy, px[k + 2], 1);
      },
      vector(ctx, t) {
        const s = imgDrawW / AW, gx = imgOffsetX + ax(L.gx) * s, gy = imgOffsetY + ay(L.gy) * s, gr = L.r * TS * s;
        const a = 0.17 + hash(flick(t, i), 2) * 0.07;
        const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
        g.addColorStop(0, 'rgba(255,200,110,' + a + ')');
        g.addColorStop(0.35, 'rgba(255,170,80,' + a * 0.45 + ')');
        g.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g;
        ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
        ctx.restore();
      },
    }));
  }
  if (II.mapFx && II.mapFx.addSource) II.mapFx.addSource({ feature: 'table', rev: () => 'flames', build: flameParts });

  // whose things the table shows now (the faction stage's pick, else the player's people's): the 3D map's table follows it
  II.map = Object.assign(II.map || {}, { table: { draw, over, under, margin, faction, prefetch, whenReady, who: want } });
})();

;
