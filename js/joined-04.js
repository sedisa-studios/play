// js/map-list.js
// ─────────────────────────────────────────────────────────────────────────────
// map-list.js — what the map shows, as a list, and where two of them differ (docs/features/performance-checks-2d.md, check 3).
// II.mapList.
//
// drawMap() is called for anything that may have changed: a town picked, a panel's refresh, a capture, End Turn. To repaint only
// what did change, the map is "painted" into a list first — by its own drawing code, on a stand-in for a canvas context that
// draws nothing and writes down each thing drawn: a layer (II.mapTiles: its tiles, the very same ones where nothing changed), a
// picture on the art grid (II.mapTerrain.blit), or a line, a fill, a text, with its look and its box. Two lists set side by side
// give the boxes to paint again. Nothing has to say what it changed, and nothing drawn can be forgotten.
//   • make() — the list of the map as it stands, at the view's zoom (the whole map; it runs the layers' own checks);
//   • differ(a, b) — the boxes [x0, y0, x1, y1] in map units where they differ, null: all of it.
// A canvas painted over in place says so by its rev (map-terrain.js: the season's ground; map-table.js).
// Loads after map-tiles.js and map-terrain.js, before map-near.js; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const STYLE = { globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
    lineJoin: 'miter', lineCap: 'butt', shadowColor: '', shadowBlur: 0, letterSpacing: '0px', globalCompositeOperation: 'source-over', imageSmoothingEnabled: true, imageSmoothingQuality: 'low' };
  const KEYS = Object.keys(STYLE);
  const _ids = new WeakMap(); let _idN = 0;
  const idOf = o => { let i = _ids.get(o); if (!i) _ids.set(o, i = ++_idN); return i + '.' + (o.rev || 0); };
  const _px = new Map();                                          // a font's size by its string
  const fontPx = f => { let v = _px.get(f); if (v === undefined) { const m = /([\d.]+)px/.exec(f); _px.set(f, v = m ? +m[1] : 10); } return v; };
  const r2 = v => Math.round(v * 100) / 100;

  class List {
    constructor(per) {                                            // per: device px to a map unit (a shadow's blur counts in those)
      Object.assign(this, STYLE);
      this.list = true; this.per = per; this.canvas = { width: 0, height: 0 };
      this.layers = {}; this.items = new Map();
      this.t = [1, 0, 0, 1, 0, 0]; this.stack = []; this.dash = ''; this.path = ''; this.pts = []; this.boxes = null;
    }
    // ── what is drawn ──
    layer(set, name) { this.layers[name] = { set, a: this.globalAlpha }; }
    picture(c, ax, ay, s) {
      if (!this.globalAlpha) return;
      const kx = imgDrawW / MAP_ART_W, ky = imgDrawH / MAP_ART_H, x = imgOffsetX + ax * kx, y = imgOffsetY + ay * ky;
      this.add('p' + idOf(c) + '|' + ax + ',' + ay + ',' + s + '|' + this.globalAlpha, [[x, y, x + c.width * s * kx, y + c.height * s * ky]]);
    }
    add(sig, boxes) { const e = this.items.get(sig); if (e) e.n++; else this.items.set(sig, { n: 1, boxes }); }
    // ── the context's own calls ──
    save() { const o = { t: this.t, dash: this.dash }; for (const k of KEYS) o[k] = this[k]; this.stack.push(o); }
    restore() { const o = this.stack.pop(); if (o) Object.assign(this, o); }
    getTransform() { const t = this.t; return { a: t[0], b: t[1], c: t[2], d: t[3], e: t[4], f: t[5] }; }
    setTransform(a, b, c, d, e, f) { this.t = [a, b, c, d, e, f]; }
    transform(a, b, c, d, e, f) { const t = this.t; this.t = [t[0] * a + t[2] * b, t[1] * a + t[3] * b, t[0] * c + t[2] * d, t[1] * c + t[3] * d, t[0] * e + t[2] * f + t[4], t[1] * e + t[3] * f + t[5]]; }
    translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
    scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
    rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.transform(c, s, -s, c, 0, 0); }
    setLineDash(d) { this.dash = d.map(r2).join(); }
    at(x, y) { const t = this.t; return [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]]; }
    beginPath() { this.path = ''; this.pts = []; this.boxes = null; }
    mark(x, y, r) { const p = this.at(x, y), q = r ? r * Math.hypot(this.t[0], this.t[1]) : 0; this.path += r2(p[0]) + ',' + r2(p[1]) + (r ? 'r' + r2(q) : '') + ' '; if (q) this.pts.push([p[0] - q, p[1] - q], [p[0] + q, p[1] + q]); else this.pts.push(p); this.pen = p; }
    moveTo(x, y) { this.path += 'M'; this.mark(x, y); }
    lineTo(x, y) { this.path += 'L'; this.mark(x, y); }
    rect(x, y, w, h) { this.path += 'R'; this.mark(x, y); this.mark(x + w, y + h); }
    closePath() { this.path += 'Z'; }
    arc(x, y, r, a, b) { this.path += 'A' + r2(a) + ',' + r2(b); this.mark(x, y, r); }
    arcTo(x1, y1, x2, y2, r) { this.path += 'T' + r2(r); this.mark(x1, y1); this.mark(x2, y2); }
    // (a route right across the map: a box for each bit of it, not one round all of it)
    quadraticCurveTo(cx, cy, x, y) {
      const p = this.pen || this.at(cx, cy), c = this.at(cx, cy), q = this.at(x, y), N = 10; let was = p;
      this.boxes = this.boxes || [];
      for (let i = 1; i <= N; i++) { const k = i / N, m = 1 - k, n = [m * m * p[0] + 2 * m * k * c[0] + k * k * q[0], m * m * p[1] + 2 * m * k * c[1] + k * k * q[1]]; this.boxes.push([Math.min(was[0], n[0]), Math.min(was[1], n[1]), Math.max(was[0], n[0]), Math.max(was[1], n[1])]); was = n; }
      this.path += 'Q' + r2(c[0]) + ',' + r2(c[1]) + ' ' + r2(q[0]) + ',' + r2(q[1]) + ' '; this.pen = q;
    }
    done(kind, col, wide) {
      if (!this.globalAlpha) return;
      const k = Math.hypot(this.t[0], this.t[1]), pad = wide * k + (this.shadowBlur ? this.shadowBlur * 1.5 / this.per : 0) + 1 / this.per;
      let b = this.boxes;
      if (!b) {
        // a long line (a march's way): a box for every few points of it
        b = [];
        for (let i = 0; i < this.pts.length; i += 12) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let j = i; j < Math.min(this.pts.length, i + 13); j++) { const p = this.pts[j]; x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } b.push([x0, y0, x1, y1]); }
      }
      this.add(kind + this.path + '|' + col + '|' + this.globalAlpha + '|' + r2(wide * k) + '|' + this.dash + '|' + this.shadowBlur + this.shadowColor, b.map(q => [q[0] - pad, q[1] - pad, q[2] + pad, q[3] + pad]));
    }
    fill() { this.done('F', this.fillStyle, 0); }
    stroke() { this.done('S', this.strokeStyle, this.lineWidth / 2); }
    fillRect(x, y, w, h) { const was = [this.path, this.pts, this.boxes]; this.beginPath(); this.rect(x, y, w, h); this.fill(); [this.path, this.pts, this.boxes] = was; }
    clearRect() {}
    clip() {}
    text(kind, s, x, y, col, wide) {
      const px = fontPx(this.font), w = String(s).length * px, was = [this.path, this.pts, this.boxes];   // (wider than any text is)
      this.beginPath(); this.path = this.font + this.textAlign + this.textBaseline + s + '\u0001'; this.mark(x, y);
      this.pts = [this.at(x - w / 2, y - px), this.at(x + w / 2, y + px)].concat(this.textAlign === 'center' ? [] : [this.at(x - w, y), this.at(x + w, y)]);
      this.done(kind, col, wide); [this.path, this.pts, this.boxes] = was;
    }
    fillText(s, x, y) { this.text('t', s, x, y, this.fillStyle, 0); }
    strokeText(s, x, y) { this.text('u', s, x, y, this.strokeStyle, this.lineWidth / 2); }
    drawImage(c, ...a) {
      const [x, y, w, h] = a.length > 4 ? a.slice(4) : a.length > 2 ? a : [a[0], a[1], c.width, c.height], p = [this.at(x, y), this.at(x + w, y), this.at(x, y + h), this.at(x + w, y + h)];
      if (this.globalAlpha) this.add('i' + idOf(c) + '|' + a.map(r2).join() + '|' + this.t.map(r2).join() + '|' + this.globalAlpha, [[Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))]]);
    }
    createLinearGradient(...a) { let s = 'g' + a.map(r2).join(); return { addColorStop(o, c) { s += '|' + o + c; }, toString: () => s }; }
    measureText(s) { const c = mapCanvas.getContext('2d'), was = c.font; c.font = this.font; const m = c.measureText(s); c.font = was; return m; }
  }

  // The map as it stands. zoomed: what the zoom's small picture shows that the view may not: the realms' names.
  function make() {
    const l = new List(mapDPR * mapZoom), real = window.mapCtx;
    window.mapCtx = l;
    try { _drawMapContent(); } finally { window.mapCtx = real; }
    l.names = _lblLayout;
    return l;
  }

  function differ(a, b) {
    const out = [], kx = imgDrawW / MAP_ART_W, ky = imgDrawH / MAP_ART_H, T = II.mapTiles.T;
    for (const name of new Set([...Object.keys(a.layers), ...Object.keys(b.layers)])) {
      const p = a.layers[name], q = b.layers[name];
      if (p && q && p.a !== q.a) return null;                      // (fading: all of it)
      if (p && q && p.set === q.set) continue;
      const P = p && p.set.tiles, Q = q && q.set.tiles, tw = (p || q).set.tw;
      for (let k = 0; k < (P || Q).length; k++) {
        if ((P ? P[k] : null) === (Q ? Q[k] : null)) continue;
        const x = imgOffsetX + (k % tw) * T * kx, y = imgOffsetY + Math.floor(k / tw) * T * ky;
        out.push([x, y, x + T * kx, y + T * ky]);
      }
    }
    for (const [sig, e] of a.items) { const f = b.items.get(sig); if (!f || f.n !== e.n) out.push(...e.boxes); }
    for (const [sig, e] of b.items) if (!a.items.has(sig)) out.push(...e.boxes);
    return out;
  }

  II.mapList = Object.assign(II.mapList || {}, { make, differ });
})();

;
// js/map-near.js
// ─────────────────────────────────────────────────────────────────────────────
// map-near.js — the kept picture a drag moves over, zoomed in (docs/features/performance-checks-2d.md). II.mapNear.
//
// The view and about half a view round it, at the zoom in use, in squares of SQ device px. A drag frame copies the view out of
// it, 1:1 at whole device px, and paints only the squares that came into view, with a strip ahead of the way it moves; once the
// map rests the squares round the view are painted a few a frame (fill). It was one picture made whole at rest: a drag past its
// edge painted the whole map every frame, and every change of the map made all of it again in one go.
//
// The squares lie in a ring: the map's square (x, y) at (x mod NX, y mod NY), so moving on never copies or repaints what is
// kept; a square painted takes the place of one a whole ring behind. The ring is cut into blocks of BL × BL squares, a canvas
// each, and a strip is painted on a small canvas of its own and copied in: the browser copies a canvas whole when it is drawn
// to after being drawn from, and one canvas for all of it was 24 MB copied for every strip. The squares count from the map image's corner in device
// px, which clampPan keeps on whole px, so they are the px a native paint draws there.
// A square is painted by map.js's own _drawMapContent, clipped to it (box: what the layers and the name chips are cut to).
// drawMap() — anything on the map may have changed (changed) — ends only the squares where the map's list (map-list.js) differs
// from the one they were painted by; another size of the window ends them all (stale). A native paint of the view is taken in
// as it stands (took, adopt), so a drag after it paints nothing twice.
// Loads after map-view.js, before map.js; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const SQ = 128;                        // a square's side, device px
  const MARGIN = 0.5;                    // of the view, kept round it each way …
  const PX_BUDGET = 8e6;                 // … within this many device px (32 MB), and never under a square each way
  const BL = 4;                          // a block's side, squares
  const AHEAD = 3;                       // squares painted ahead of a drag
  const SLICE = 8;                       // squares a strip painted at once holds, but for those in view now
  let NX = 0, NY = 0, _blocks = [];                        // the blocks' contexts, each made with its first square
  let _strip = null;                                       // the strip's canvas, its context
  let _sx = null, _sy = null, _sg = null;                  // per place in the ring: the square it holds, and of which making
  let _gen = 1, _rev = 1, _key = '';                      // a making of the squares; the map as it stands (stale)
  let _took = null;                                        // the map's canvas holds a native frame: { key, x, y, rev }
  let _dirty = true, _list = null, _listKey = '';         // drawMap() came since; what the squares show (map-list.js), at which view key
  let _box = null;                                         // the squares being painted: { ctx, x0, y0, x1, y1 } (px of ctx's canvas)
  let _lastX = 0, _lastY = 0, _wayX = 0, _wayY = 0;
  const _n = { frames: 0, squares: 0, strips: 0, adopted: 0, updates: 0, whole: 0, ended: 0 };     // (for the benchmark)

  const mod = (a, n) => ((a % n) + n) % n;
  const viewKey = () => mapZoom + '|' + mapDPR + '|' + mapCanvas.width + '|' + mapCanvas.height + '|' + imgDrawW + '|' + imgDrawH;
  // Where the map image's corner lies on the screen, device px; null off the whole-px grid (a view clampPan hasn't had).
  function corner() {
    const fx = mapDPR * (mapPanX + imgOffsetX * mapZoom), fy = mapDPR * (mapPanY + imgOffsetY * mapZoom), x = Math.round(fx), y = Math.round(fy);
    return Math.abs(fx - x) > 0.01 || Math.abs(fy - y) > 0.01 ? null : { x, y };
  }

  // The ring for the view's size and zoom (another zoom: the same canvas, its squares ended).
  function ready() {
    const key = viewKey();
    if (key === _key) return;
    const vw = mapCanvas.width, vh = mapCanvas.height;
    const m = Math.max(0, Math.min(MARGIN, (Math.sqrt(PX_BUDGET / (vw * vh)) - 1) / 2));
    const count = v => Math.max(Math.ceil((Math.ceil(v / SQ) + 2) / BL), Math.floor(v * (1 + 2 * m) / SQ / BL)) * BL, nx = count(vw), ny = count(vh);
    if (nx !== NX || ny !== NY) {
      NX = nx; NY = ny;
      _blocks.forEach(b => { b.canvas.width = b.canvas.height = 0; });
      _blocks = [];
      _sx = new Int32Array(nx * ny); _sy = new Int32Array(nx * ny); _sg = new Uint32Array(nx * ny);
    }
    _gen++;
    _key = key;
  }
  const has = (x, y) => { const k = mod(y, NY) * NX + mod(x, NX); return _sg[k] === _gen && _sx[k] === x && _sy[k] === y; };
  const mark = (x, y) => { const k = mod(y, NY) * NX + mod(x, NX); _sx[k] = x; _sy[k] = y; _sg[k] = _gen; };
  // The squares the view touches [x0, y0, x1, y1]
  const inView = c => [Math.floor(-c.x / SQ), Math.floor(-c.y / SQ), Math.floor((mapCanvas.width - 1 - c.x) / SQ), Math.floor((mapCanvas.height - 1 - c.y) / SQ)];

  // The px w × h from (X, Y) of the map in the ring, block by block: f(the block's context (null: none there), px in it, px from (X, Y), size)
  function blocks(X, Y, w, h, make, f) {
    const B = BL * SQ, bx = NX / BL, by = NY / BL;
    for (let dy = 0; dy < h;) {
      const y = mod(Y + dy, NY * SQ), ph = Math.min(h - dy, B - y % B);
      for (let dx = 0; dx < w;) {
        const x = mod(X + dx, NX * SQ), pw = Math.min(w - dx, B - x % B), k = ((y / B) | 0) * bx + ((x / B) | 0);
        if (!_blocks[k] && make) { const c = document.createElement('canvas'); c.width = c.height = B; _blocks[k] = c.getContext('2d'); }
        if (_blocks[k]) f(_blocks[k], x % B, y % B, dx, dy, pw, ph);
        dx += pw;
      }
      dy += ph;
    }
  }
  // The px w × h at (x, y) of a canvas, laid in the ring as the map's px from (X, Y).
  function lay(from, x, y, X, Y, w, h) {
    blocks(X, Y, w, h, true, (b, bx, by, dx, dy, pw, ph) => { b.clearRect(bx, by, pw, ph); b.drawImage(from, x + dx, y + dy, pw, ph, bx, by, pw, ph); });
  }

  // f() with the map's drawing sent to ctx, cut to the px x0..x1, y0..y1 of its canvas; t: its transform there.
  function within(ctx, x0, y0, x1, y1, t, f) {
    const real = window.mapCtx, was = _box;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(x0, y0, x1 - x0, y1 - y0);                  // (before the clip: a canvas cleared whole isn't copied first)
    ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    ctx.setTransform(...t);
    ctx.imageSmoothingEnabled = true;
    if (typeof ctx.imageSmoothingQuality !== 'undefined') ctx.imageSmoothingQuality = 'high';
    _box = { ctx, x0, y0, x1, y1 };
    window.mapCtx = ctx;
    try { f(); } finally { window.mapCtx = real; _box = was; ctx.restore(); }
  }
  // The squares x0..x1, y0..y1 painted afresh.
  function paint(x0, y0, x1, y1) {
    const s = mapDPR * mapZoom, gen = _gen;
    const w = (x1 - x0 + 1) * SQ, h = (y1 - y0 + 1) * SQ;
    if (!_strip) _strip = document.createElement('canvas').getContext('2d');
    const cw = Math.max(w, 2 * SQ);                            // (one square's own would be off the graphics chip: map-tiles.js viewCanvas)
    if (_strip.canvas.width !== cw || _strip.canvas.height !== h) { _strip.canvas.width = cw; _strip.canvas.height = h; }
    within(_strip, 0, 0, w, h, [s, 0, 0, s, -x0 * SQ - imgOffsetX * s, -y0 * SQ - imgOffsetY * s], () => _drawMapContent(true));
    lay(_strip.canvas, 0, 0, x0 * SQ, y0 * SQ, w, h);
    _n.strips++; _n.squares += (x1 - x0 + 1) * (y1 - y0 + 1);
    if (gen === _gen) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mark(x, y);   // (a change came while it was painted: left ended)
  }
  // The missing squares of a stretch, as few strips as they fall into (a drag's: a column, a row, or both).
  function missing(x0, y0, x1, y1) {
    const out = [], w = x1 - x0 + 1, seen = new Uint8Array(w * (y1 - y0 + 1)), open = (x, y) => !seen[(y - y0) * w + x - x0] && !has(x, y);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!open(x, y)) continue;
      let xe = x, ye = y;
      while (xe < x1 && open(xe + 1, y)) xe++;
      const row = yy => { for (let k = x; k <= xe; k++) if (!open(k, yy)) return false; return true; };
      while (ye < y1 && row(ye + 1)) ye++;
      for (let yy = y; yy <= ye; yy++) for (let k = x; k <= xe; k++) seen[(yy - y0) * w + k - x0] = 1;
      out.push([x, y, xe, ye]);
    }
    return out;
  }

  // The map's canvas holds a native frame of this view (map-view.js, after its paints); it holds something else (a zoom's preview,
  // a scaled copy): took(false).
  function took(on) {
    const c = on ? corner() : null;
    _took = c ? { key: viewKey(), x: c.x, y: c.y, rev: _rev } : null;
  }
  // The squares wholly in that frame, copied out of it.
  function adopt() {
    const t = _took;
    if (!t || t.rev !== _rev || t.key !== _key) return;
    const x0 = Math.ceil(-t.x / SQ), y0 = Math.ceil(-t.y / SQ), x1 = Math.floor((mapCanvas.width - t.x) / SQ) - 1, y1 = Math.floor((mapCanvas.height - t.y) / SQ) - 1;
    _took = null;
    if (x1 < x0 || y1 < y0) return;
    let all = true;
    for (let y = y0; y <= y1 && all; y++) for (let x = x0; x <= x1; x++) if (!has(x, y)) { all = false; break; }
    if (all) return;
    lay(mapCanvas, x0 * SQ + t.x, y0 * SQ + t.y, x0 * SQ, y0 * SQ, (x1 - x0 + 1) * SQ, (y1 - y0 + 1) * SQ);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mark(x, y);
    _n.adopted++;
  }

  // The view as it is now, on the map's canvas, and a strip ahead when nothing was open; false when it can't be (off the
  // whole-px grid): the caller paints it.
  function frame() {
    const c = corner();
    if (!c || !mapCanvas.width || !mapCanvas.height) return false;
    ready();
    update();
    adopt();
    const [x0, y0, x1, y1] = inView(c);
    const open = missing(x0, y0, x1, y1);
    open.forEach(q => paint(...q));
    if (c.x !== _lastX || c.y !== _lastY) { _wayX = Math.sign(_lastX - c.x); _wayY = Math.sign(_lastY - c.y); _lastX = c.x; _lastY = c.y; }
    mapCtx.setTransform(1, 0, 0, 1, 0, 0);
    mapCtx.imageSmoothingEnabled = false;
    mapCtx.clearRect(0, 0, mapCanvas.width, mapCanvas.height);
    blocks(-c.x, -c.y, mapCanvas.width, mapCanvas.height, false, (b, bx, by, dx, dy, pw, ph) => mapCtx.drawImage(b.canvas, bx, by, pw, ph, dx, dy, pw, ph));
    mapCtx.imageSmoothingEnabled = true;
    mapCtx.setTransform(mapDPR, 0, 0, mapDPR, 0, 0);
    _took = null;                                             // (all of it is kept already)
    _n.frames++;
    if (!open.length) fill(false);
    return true;
  }

  // One strip more of what lies ahead of a drag; at rest (all), of what lies round the view, the nearest first. → was there one?
  function fill(all) {
    const c = corner();
    if (!c || !mapCanvas.width || !mapCanvas.height) return false;
    if (all) {
      ready(); update(); adopt();
      if (_listKey !== _key) { _list = II.mapList.make(); _listKey = _key; return true; }   // (another zoom: its list, for the next change)
    }
    const [x0, y0, x1, y1] = inView(c), spareX = NX - (x1 - x0 + 1), spareY = NY - (y1 - y0 + 1);
    const strip = (a, b, d, e) => { const m = missing(a, b, d, e)[0]; if (!m) return false;
      if (m[2] - m[0] > m[3] - m[1]) { m[2] = Math.min(m[2], m[0] + SLICE - 1); m[3] = m[1]; } else { m[3] = Math.min(m[3], m[1] + SLICE - 1); m[2] = m[0]; }
      paint(...m); return true; };
    if (!all) {
      for (let k = 1; k <= AHEAD; k++) {
        if (_wayX && k <= spareX) { const x = _wayX > 0 ? x1 + k : x0 - k; if (strip(x, y0, x, y1)) return true; }
        if (_wayY && k <= spareY) { const y = _wayY > 0 ? y1 + k : y0 - k; if (strip(x0, y, x1, y)) return true; }
      }
      return false;
    }
    const l = spareX >> 1, r = spareX - l, u = spareY >> 1, d = spareY - u;
    for (let k = 0; k <= Math.max(r, d); k++) {
      const a = x0 - Math.min(k, l), b = y0 - Math.min(k, u), e = x1 + Math.min(k, r), f = y1 + Math.min(k, d);
      if (strip(a, b, e, f)) return true;
    }
    return false;
  }

  // The view's own squares painted AHEAD_ROWS rows of them at a time, out of sight, before the paint that shows them (map.js
  // _LAY_STEPS): a new season ends them all, and painted in one frame they held the graphics chip for 0.1-0.2 s. → true: more.
  const AHEAD_ROWS = 2;
  function ahead() {
    const c = corner();
    if (!c || !warm()) return false;
    update();
    const [x0, y0, x1, y1] = inView(c), m = missing(x0, y0, x1, y1)[0];
    if (!m) return false;
    paint(m[0], m[1], m[2], Math.min(m[3], m[1] + AHEAD_ROWS - 1));
    return true;
  }

  // Every square is ended (the canvases stay).
  function stale() { _gen++; _rev++; _took = null; _list = null; _dirty = true; }
  // The map may have changed: seen to when next a square is asked for.
  function changed() { _rev++; _took = null; _dirty = true; }
  function update() {
    if (!_dirty) return;
    const rev = _mapContentRev, was = _list && _listKey === _key ? _list : null, now = II.mapList.make(), d = was ? II.mapList.differ(was, now) : null;
    if (d) end(d); else _gen++;
    // (a name moved ended the zoom's whole picture, right after the season had: only what lies under it)
    _zoomCacheChanged(d && was.names !== now.names ? d.concat(II.mapLabels.differ(was.names, now.names)) : d);
    _list = now; _listKey = _key;
    _n.updates++; if (!d) _n.whole++;
    if (rev === _mapContentRev) _dirty = false;                // (one more came while the list was made: once more)
  }
  // The squares a box touches ended (boxes: map units), 2 px round each.
  function end(list) {
    if (!list.length) return;
    const s = mapDPR * mapZoom, b = list.map(q => [((q[0] - imgOffsetX) * s - 2) / SQ, ((q[1] - imgOffsetY) * s - 2) / SQ, ((q[2] - imgOffsetX) * s + 2) / SQ, ((q[3] - imgOffsetY) * s + 2) / SQ]);
    for (let k = 0; k < _sg.length; k++) {
      if (_sg[k] !== _gen) continue;
      const x = _sx[k], y = _sy[k];
      if (b.some(q => q[0] < x + 1 && q[2] > x && q[1] < y + 1 && q[3] > y)) { _sg[k] = 0; _n.ended++; }
    }
  }
  // Holds squares of the view as it is, and knows what they show: a change needs no native paint.
  const warm = () => !!_list && _listKey === viewKey() && _key === _listKey;

  II.mapNear = Object.assign(II.mapNear || {}, {
    frame, fill, ahead, took, stale, changed, warm, within,
    // the px of ctx's canvas being painted ({ x0, y0, x1, y1 }), null: all of it
    box: ctx => (_box && _box.ctx === ctx ? _box : null),
    counts: () => Object.assign({}, _n),
  });
})();

;
