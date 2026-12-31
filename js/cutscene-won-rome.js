// cutscene-won-rome.js — Cutscenes v2: the campaign won, rome's victory.
// Ported from docs/mockups/cutscenes-v2/mock-won-rome.js (the mock-up, kept as the record); played by js/cutscene.js,
// which loads this file on first need. Edit here from now on.
(function () {
  'use strict';
  const Q = II.cutsceneKit, { canvas, px, rng, lerp, INK } = Q, K = II.cutsceneWon.kit;
  const SW = 1000, SH = 562, F = 600, VX = 500, E = 16, HZ = 225;
  const TL = { cut1: 3000, cut2: 6000, end: 10200, close: 10300, loop: 11500 };
  const SHOT_W = { 1: 193, 2: 241, 3: 1000 };
  const sAt = z => F / z, XP = (x, z) => VX + F * x / z, YP = (z, h) => HZ + F * (E - (h || 0)) / z;
  const zOfY = y => F * E / (y - HZ), xOf = (X, z) => (X - VX) * z / F;
  const RX = -21, RW = 3.6, Z0 = 36, ZC = 205;                    // the route's axis and half-width; the lane; the Forum's west end
  const PACE = 0.65;                                              // the procession's pace, m a second
  const INKC = [36, 24, 15];

  // ── colour and a pixel buffer ─────────────────────────────────────────────────────────────────────────────
  const rgb = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const C = c => (typeof c === 'string' ? rgb(c) : c);
  const mixA = (a, b, u) => { const A = C(a), B = C(b); return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u]; };
  const mix = (a, b, u) => hex(mixA(a, b, u));
  const mul = (a, k) => C(a).map(v => v * k);
  const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], dth = (x, y) => (BAY[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  const HAZE = [206, 220, 234];
  const NT = (() => { const R = rng(907), a = new Float32Array(65536); for (let i = 0; i < a.length; i++) a[i] = R(); return a; })();
  function vn(x, y) { const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8, a = NT[y0 | x0], b = NT[y0 | x1], c = NT[y1 | x0], d = NT[y1 | x1];
    return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv; }
  const fbm = (x, y) => vn(x, y) * 0.6 + vn(x * 2.1 + 17, y * 2.1 + 5) * 0.28 + vn(x * 4.3 + 3, y * 4.3 + 31) * 0.12;
  const hazeAt = z => Math.max(0, Math.min(0.5, (z - 50) / 1000));
  const hz = (c, z) => mixA(c, HAZE, hazeAt(z));

  function Buf(w, h) { const d = new Uint8ClampedArray(w * h * 4);
    const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= w || y >= h) return; const o = (y * w + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
    const get = (x, y) => { const o = (y * w + x) * 4; return [d[o], d[o + 1], d[o + 2]]; };
    const darken = (x, y, k) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const o = (y * w + x) * 4; d[o] *= k; d[o + 1] *= k; d[o + 2] *= k; };
    const rect = (x, y, rw, rh, c) => { c = C(c); const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(w, Math.round(x) + Math.round(rw)), y1 = Math.min(h, Math.round(y) + Math.round(rh));
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const o = (yy * w + xx) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; } };
    const box = (X0, Y0, X1, Y1, c) => rect(X0, Y0, X1 - X0, Y1 - Y0, c);   // [X0, X1) × [Y0, Y1)
    const poly = (pts, c) => { c = C(c); const ys = pts.map(p => p[1]); const ya = Math.max(0, Math.floor(Math.min(...ys))), yb = Math.min(h - 1, Math.ceil(Math.max(...ys)));
      for (let y = ya; y <= yb; y++) { const yc = y + 0.5, xs = [];
        for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
        xs.sort((p, q) => p - q); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i] - 0.5); x <= Math.floor(xs[i + 1] - 0.5); x++) set(x, y, c); } };
    const over = S => { const s = S.d; for (let o = 0; o < s.length; o += 4) if (s[o + 3]) { d[o] = s[o]; d[o + 1] = s[o + 1]; d[o + 2] = s[o + 2]; d[o + 3] = 255; } };
    const copy = () => { const B2 = Buf(w, h); B2.d.set(d); return B2; };
    const put = g => { const im = g.createImageData(w, h); im.data.set(d); g.putImageData(im, 0, 0); };
    return { w, h, d, set, get, darken, rect, box, poly, over, copy, put };
  }
  const PX = (x, z) => Math.round(XP(x, z)), PY = (z, h) => Math.round(YP(z, h));
  /** A frontal face (its plane z): x0..x1, h0..h1, filled by fn(X, Y, x, h) → colour (or a colour). */
  function front(B, x0, x1, z, h0, h1, col) {
    const X0 = PX(x0, z), X1 = PX(x1, z), Y0 = PY(z, h1), Y1 = PY(z, h0);
    if (typeof col !== 'function') { B.box(X0, Y0, X1, Y1, hz(col, z)); return; }
    for (let Y = Math.max(0, Y0); Y < Math.min(SH, Y1); Y++) for (let X = Math.max(0, X0); X < Math.min(SW, X1); X++) { const c = col(X, Y, xOf(X + 0.5, z), E - (Y + 0.5 - HZ) * z / F); if (c) B.set(X, Y, hz(c, z)); }
  }
  /** A receding face (its plane x), z0..z1, h0..h1, filled by fn(X, Y, z, h) → colour. */
  function side(B, x, z0, z1, h0, h1, col) {
    const Xa = PX(x, z0), Xb = PX(x, z1), lo = Math.min(Xa, Xb), hi = Math.max(Xa, Xb);
    for (let X = Math.max(0, lo); X <= Math.min(SW - 1, hi); X++) {
      const z = F * x / (X + 0.5 - VX); if (!(z >= z0 - 0.01 && z <= z1 + 0.01)) continue;
      for (let Y = Math.max(0, PY(z, h1)); Y < Math.min(SH, PY(z, h0)); Y++) { const c = typeof col === 'function' ? col(X, Y, z, E - (Y + 0.5 - HZ) * z / F) : col; if (c) B.set(X, Y, hz(c, z)); }
    }
  }

  // ── the palette: a bright day, the sun high over the left shoulder ────────────────────────────────────────────
  const M = { lit: [244, 236, 216], mid: [226, 214, 190], sh: [168, 162, 166], dk: [128, 124, 134], deep: [84, 80, 92],
    tufa: [204, 184, 140], tufaD: [150, 132, 104], tile: [184, 86, 58], tileL: [214, 120, 80], tileD: [120, 56, 44],
    gold: [244, 206, 96], goldL: [255, 240, 170], goldD: [176, 128, 48], red: [178, 44, 38], redD: [120, 30, 28], purple: [106, 38, 104],
    leaf: [84, 130, 62], leafD: [44, 84, 46], pine: [52, 92, 58], pineL: [86, 134, 78], pineD: [30, 60, 44], bronze: [120, 96, 60] };

  // ── the sky ─────────────────────────────────────────────────────────────────────────────────────────────────
  const SKY = [[0, [40, 86, 172]], [0.3, [64, 118, 198]], [0.62, [112, 160, 220]], [0.86, [168, 198, 232]], [1, [206, 220, 234]]];
  function skyAt(y) { const u = Math.max(0, Math.min(1, y / HZ)); let i = 0; while (i < SKY.length - 2 && u > SKY[i + 1][0]) i++;
    const a = SKY[i], b = SKY[i + 1], k = (u - a[0]) / (b[0] - a[0]); return a[1].map((v, j) => v + (b[1][j] - v) * k); }
  function paintSky(B) { for (let y = 0; y <= HZ; y++) { const base = skyAt(y); for (let x = 0; x < SW; x++) { const th = (dth(x, y) - 0.5) * 7; B.set(x, y, base.map(v => Math.round((v + th) / 6) * 6)); } } }
  function cloud(B, cx, cy, w, h, R) {
    const n = 7 + Math.floor(w / 24), blobs = [];
    for (let i = 0; i < n; i++) { const u = i / (n - 1) - 0.5, peak = 1 - Math.abs(u) * 1.5;
      blobs.push({ x: cx + u * w * 0.86 + (R() - 0.5) * 12, y: cy - h * (0.2 + R() * 0.35) * Math.max(0.25, peak), rx: w * (0.08 + R() * 0.06), ry: h * (0.32 + R() * 0.28) * Math.max(0.4, peak) }); }
    const inside = (x, y) => y <= cy && blobs.some(q => ((x - q.x) / q.rx) ** 2 + ((y - q.y) / q.ry) ** 2 <= 1);
    for (let x = Math.floor(cx - w * 0.7); x <= cx + w * 0.7; x++) for (let y = Math.floor(cy - h * 1.8); y <= cy; y++) {
      if (!inside(x, y)) continue;
      let q = null, dd = 9; blobs.forEach(b => { const e = ((x - b.x) / b.rx) ** 2 + ((y - b.y) / b.ry) ** 2; if (e < dd) { dd = e; q = b; } });
      const lit = -(x - q.x) / q.rx * 0.55 - (y - q.y) / q.ry * 0.85 + (dth(x, y) - 0.5) * 0.4, base = cy - y;
      const c = base < 1.5 ? [170, 190, 220] : base < 3 + (dth(x, y) > 0.5 ? 1 : 0) ? [192, 208, 232] : lit > 0.62 ? [255, 255, 255] : lit > 0.18 ? [240, 244, 250] : lit > -0.3 ? [214, 226, 242] : [190, 206, 230];
      B.set(x, y, c);
    }
  }

  // ── the hills ───────────────────────────────────────────────────────────────────────────────────────────────
  const nz = (x, s) => Math.sin(x * 0.043 + s) * 1.3 + Math.sin(x * 0.117 + s * 2.3) * 0.8 + Math.sin(x * 0.31 + s * 3.1) * 0.4;
  function paintFarHills(B) {
    for (let X = 0; X < SW; X++) {
      const top = Math.round(HZ - 8 - 4 * Math.sin(X * 0.007 + 1) - nz(X, 2) * 1.1);
      for (let y = top; y <= HZ; y++) B.set(X, y, mixA([128, 152, 138], HAZE, 0.5 + 0.2 * (y - top) / Math.max(1, HZ - top)));
    }
  }
  const WALLS = [[236, 226, 204], [228, 208, 172], [218, 194, 156], [234, 222, 198], [212, 182, 144], [226, 200, 170]];
  /** A house, its front toward us, standing on its terrace at h: its wall (lit), its roof of red tiles, windows; the
   *  terrace's retaining wall a step in front of it, its coping over the house's feet (we look up at the hills). */
  function house(B, x, z, h, w, ht, R, bare) {
    const wc = WALLS[Math.floor(R() * WALLS.length)], s = sAt(z);
    front(B, x, x + w, z, h, h + ht, wc);
    if (!bare) { const Xr = PX(x + w, z); for (let Y = PY(z, h + ht); Y < PY(z, h); Y++) B.set(Xr - 1, Y, hz(mul(wc, 0.82), z)); }   // its corner away from the sun
    const X0 = PX(x, z), X1 = PX(x + w, z), Yt = PY(z, h + ht), rise = Math.max(1, Math.round(1.5 * s));
    B.poly([[X0 - 1, Yt], [X1, Yt], [X1 - Math.round((X1 - X0) * 0.12), Yt - rise], [X0 + Math.round((X1 - X0) * 0.12), Yt - rise]], hz(R() < 0.7 ? M.tile : M.tileD, z));
    B.rect(X0 - 1, Yt - rise, X1 - X0 + 1, 1, hz(M.tileL, z)); B.rect(X0 - 1, Yt, X1 - X0 + 1, 1, hz(M.tileD, z));
    if (s > 1.2) for (let i = 0; i < Math.floor(w / 3); i++) if (R() < 0.6) B.rect(PX(x + 1 + i * 3, z), PY(z, h + ht * 0.66), Math.max(1, Math.round(s * 0.7)), Math.max(1, Math.round(s * 1.1)), hz([84, 66, 56], z));
    if (!bare) terrace(B, x - 0.9, x + w + 0.9, z - 1.6, h - 3.4, h + 0.4, R);
  }
  /** A retaining wall of tufa blocks, its face toward us: the coping lit, its shadow under it, the courses; its foot lost
   *  in scrub here and there, so that it goes into the hill rather than stopping on it. */
  function terrace(B, x0, x1, z, hBot, hTop, R) {
    front(B, x0, x1, z, hBot, hTop, (X, Y, x, hh) => { if (hh > hTop - 0.28) return M.lit; if (hh > hTop - 0.5) return [134, 118, 92];
      const k = (hh - hBot) / 0.75, row = Math.floor(k), j = ((x / 1.5 + (row % 2) * 0.5) % 1 + 1) % 1 < 0.1 || (k % 1) < 0.14; return j ? M.tufaD : hash(Math.floor(x * 2), row) < 0.2 ? [214, 196, 152] : M.tufa; });
    for (let x = x0 + R() * 2; x < x1; x += 2.5 + R() * 4) if (R() < 0.6) bush(B, x, z - 0.4, hBot + 0.2, 0.7 + R() * 0.8);
  }
  /** A clump of scrub: a dark green dome lit on its upper left. */
  function bush(B, x, z, h, r) {
    const s = sAt(z), X = PX(x, z), Y = PY(z, h), rx = Math.max(1, r * s * 1.2), ry = Math.max(1, r * s * 0.8);
    for (let dy = -Math.ceil(ry); dy <= 0; dy++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2))); for (let i = -w; i <= w; i++) {
      const n = hash(X + i, Y + dy), top = dy < -ry * 0.5; B.set(X + i, Y + dy, hz(top && i < 0 ? (n < 0.5 ? M.pineL : [112, 150, 84]) : n < 0.25 ? M.pineL : dy > -1 ? M.pineD : M.pine, z)); } }
  }
  function pine(B, x, z, h, ht, R) {   // an umbrella pine: a thin trunk, a flat dark crown lit on its top left
    const s = sAt(z), X = PX(x, z), Yb = PY(z, h), Yt = PY(z, h + ht), cw = Math.round(ht * 0.55 * s), chh = Math.max(2, Math.round(ht * 0.22 * s));
    B.rect(X, Yt + chh - 1, Math.max(1, Math.round(0.5 * s)), Yb - Yt - chh + 1, hz([92, 70, 52], z));
    for (let dy = 0; dy < chh; dy++) { const ww = Math.round(cw * (dy === 0 ? 0.6 : dy === 1 ? 0.88 : 1) * (1 - Math.max(0, dy - chh * 0.6) * 0.08));
      for (let i = -ww; i <= ww; i++) { const n = hash(X + i, Yt + dy); B.set(X + i, Yt + dy, hz(dy === 0 || (dy === 1 && i < 0) ? (n < 0.5 ? M.pineL : M.pine) : n < 0.2 ? M.pineL : dy >= chh - 1 ? M.pineD : M.pine, z)); } }
  }
  function cypress(B, x, z, h, ht) {
    const s = sAt(z), X = PX(x, z), Yb = PY(z, h), Yt = PY(z, h + ht), w = Math.max(1, Math.round(1.4 * s));
    for (let Y = Yt; Y < Yb; Y++) { const u = (Y - Yt) / Math.max(1, Yb - Yt), ww = Math.max(0, Math.round(w * Math.min(1, u * 2.6) * (1 - u * 0.25)));
      for (let i = -ww; i <= ww; i++) B.set(X + i, Y, hz(i < 0 ? M.pineL : i > ww / 2 ? M.pineD : M.pine, z)); }
  }
  /** The Palatine at the left: its slope out of the left edge, terraces of houses and gardens, its pines. */
  const palTop = X => lerp(112, HZ + 2, Math.pow(Math.min(1, X / 340), 1.25)) + nz(X * 1.7, 4) * 1.2;
  function paintPalatine(B) {
    const R = rng(51), z = 300, s = sAt(z);   // beyond the Capitol, which stands in front of its foot
    for (let X = 0; X < 345; X++) for (let y = Math.round(palTop(X)); y <= HZ + 30; y++) B.set(X, y, hz(mixA([118, 138, 86], [150, 140, 104], hash(X >> 1, y >> 1) * 0.6), z));
    // terraces from the top down: each a row of houses on its retaining wall; pines and cypresses between
    for (let row = 0; row < 9; row++) {
      const yb = 120 + row * 13;
      for (let X = -10; X < 345;) {
        const w = 5 + R() * 9, Xn = X + w * s * 0.9;
        if (yb > palTop(X + 4) + 6 && R() < 0.82) { const zz = z + row * 2; house(B, xOf(X, zz), zz, E + (HZ - yb) / sAt(zz), w, 4 + R() * 6, R); }
        else if (yb > palTop(X + 4) + 4 && R() < 0.5) { const zz = z + row * 2; R() < 0.6 ? pine(B, xOf(X + 6, zz), zz, E + (HZ - yb) / sAt(zz), 10 + R() * 5, R) : cypress(B, xOf(X + 4, zz), zz, E + (HZ - yb) / sAt(zz), 8 + R() * 5); }
        X = Xn + 2 + R() * 4;
      }
    }
  }
  function paintQuirinal(B) {
    const R = rng(77), z = 520;
    for (let X = 560; X < SW; X++) { const top = Math.round(HZ - 16 - 6 * Math.sin(X * 0.012) - nz(X, 7)); for (let y = top; y <= HZ; y++) B.set(X, y, hz([128, 146, 104], z)); }
    for (let row = 0; row < 5; row++) for (let i = 0; i < 70; i++) { const X = 560 + R() * 440, top = HZ - 16 - 6 * Math.sin(X * 0.012), yb = top + 3 + row * 3.5 + R() * 2; if (yb > HZ) continue;
      house(B, xOf(X, z), z, E + (HZ - yb) / sAt(z), 8 + R() * 12, 6 + R() * 8, R); }
    for (let i = 0; i < 14; i++) { const X = 570 + R() * 420, top = HZ - 16 - 6 * Math.sin(X * 0.012); pine(B, xOf(X, z), z, E + (HZ - top - 1) / sAt(z), 14 + R() * 4, R); }
  }

  /** A block of the city right of us, its front toward us, its left side to the sun: storeys of windows, shops on the
   *  street, a wooden balcony here and there, a roof of red tiles; people at some windows. */
  function block(B, x0, w, z, d, H, R) {
    const wc = WALLS[Math.floor(R() * WALLS.length)], wl = mixA(wc, [255, 250, 236], 0.25), st = 3.1, bal = R() < 0.4 ? 1 + Math.floor(R() * 3) : -1;
    const face = (lit) => (X, Y, xx, h) => { if (h > H - 0.5) return lit ? M.lit : wc;
      const f = Math.floor(h / st), u = (h % st) / st, col = (((xx - x0) / 2.6) % 1 + 1) % 1;
      if (f === 0) return u < 0.72 && col > 0.2 && col < 0.8 ? [96, 72, 56] : lit ? wl : wc;
      if (f === bal && u < 0.18) return [110, 76, 50];
      if (u > 0.3 && u < 0.72 && col > 0.35 && col < 0.68) return hash(Math.floor(xx), f * 7) < 0.12 ? [214, 60, 50] : [70, 58, 54];
      return lit ? wl : wc; };
    const right = x0 + w < 0;
    side(B, right ? x0 + w : x0, z, z + d, 0, H, (X, Y, zz, h) => { const f = Math.floor(h / st), u = (h % st) / st, col = (((zz - z) / 2.8) % 1 + 1) % 1;
      if (h > H - 0.5) return right ? M.mid : M.lit; if (f > 0 && u > 0.3 && u < 0.72 && col > 0.35 && col < 0.68) return right ? [64, 56, 58] : [92, 78, 70]; return right ? mul(wc, 0.74) : mixA(wl, [255, 252, 240], 0.2); });
    front(B, x0, x0 + w, z, 0, H, face(false));
    const X0 = PX(x0, z), X1 = PX(x0 + w, z), Yt = PY(z, H);
    if (H + 1.8 < E - 0.5) { const zr = z + d * 0.5; B.poly([[X0 - 1, Yt], [X1, Yt], [XP(x0 + w, zr), YP(zr, H + 1.8)], [XP(x0, zr), YP(zr, H + 1.8)]], hz(M.tile, z)); B.rect(X0 - 1, Yt - 1, X1 - X0 + 1, 1, hz(M.tileL, z)); }
    else B.rect(X0 - 1, Yt - 1, X1 - X0 + 2, Math.max(1, Math.round(sAt(z) * 0.4)), hz(M.tileD, z));
  }
  function paintCityLeft(B) {
    const R = rng(515);
    for (let z = 230; z >= 64; z -= 9) { const xb = -48 - (z - 60) * 0.12; for (let x = xb - 14 - R() * 6; x > -0.85 * z - 40;) { const w = 8 + R() * 12, H = 8 + R() * 8; block(B, x - w, w, z + R() * 4, 8, H, R); x -= w + (R() < 0.3 ? 3 + R() * 6 : 0.4); } }
  }
  /** The city beyond the Forum on the right: the Argiletum and the Subura in rows of blocks, up to the Quirinal. */
  function paintCityRight(B, near) {
    const R = rng(near ? 313 : 311);
    for (let z = near ? 246 : 640; near ? z >= 64 : z >= 262; z -= near ? (z > 150 ? 11 : 8) : 26) {
      const xa = near ? (z < 200 ? 60 : z < 214 ? 48 : 64) : (z < 300 ? 92 : 40), xb = 520 * z / 600 + 30;
      for (let x = xa + R() * 6; x < xb;) { const w = 9 + R() * 16, H = 9 + R() * (near ? 12 : 9); block(B, x, w, z + R() * 6, 9, H, R); x += w + (R() < 0.25 ? 4 + R() * 8 : 0.4); }
      if (!near) for (let k = 0; k < 3; k++) { const x = xa + R() * (xb - xa); R() < 0.5 ? pine(B, x, z - 1, 0, 12 + R() * 5, R) : cypress(B, x, z - 1, 0, 10 + R() * 6); }
    }
  }

  // ── the Capitol: its hill; the great ramp up its face to Jupiter's terrace; the temple; the Arx; Concord ────────
  const JUP = { x0: -114, x1: -60, z: 238, h: 36.5 };
  const capH = x => Math.max(36 * Math.min(1, Math.max(0, 1 - Math.abs(x + 88) / 80) * 1.8), 31 * Math.min(1, Math.max(0, 1 - Math.abs(x - 34) / 56) * 1.8), 24 * Math.max(0, 1 - Math.abs(x + 22) / 70));
  const STAIR = { x0: -9.2, x1: 0.2, z0: 206.5, z1: 222, h: 21 };   // the great stair up the hill's face, right of the arch
  const RAMP = [[-4, 222.6, 21], [-80, 229, 36]];                 // the ramp from its head, left above the arch, to Jupiter's terrace
  const rampAt = u => [lerp(RAMP[0][0], RAMP[1][0], u), lerp(RAMP[0][1], RAMP[1][1], u), lerp(RAMP[0][2], RAMP[1][2], u)];
  function paintCapitol(B) {
    const z1 = 250;
    for (let X = 0; X < SW; X++) {
      const x = xOf(X, z1), hh = capH(x); if (hh <= 0.5) continue;
      const top = PY(z1, hh), bot = PY(ZC, 0);
      for (let y = top; y <= bot; y++) {
        const u = (y - top) / Math.max(1, bot - top), n = fbm(X / 9, y / 6), rock = fbm(X / 22 + 40, y / 11) > 0.56 && u > 0.08, d = dth(X, y);
        let c = rock ? (n + d * 0.12 < 0.42 ? M.tufaD : n + d * 0.12 > 0.62 ? [222, 204, 160] : M.tufa)
          : n + d * 0.1 < 0.4 ? [64, 92, 56] : n + d * 0.1 < 0.55 ? [86, 116, 66] : n + d * 0.1 < 0.68 ? [112, 138, 78] : [140, 160, 94];
        if (u < 0.03) c = [150, 168, 100];
        B.set(X, y, hz(mixA(c, [126, 114, 92], u * 0.25), z1));
      }
    }
    const R = rng(91);
    for (let i = 0; i < 26; i++) { const x = -165 + R() * 270; if (x > -120 && x < -54) continue; const z = 240 + R() * 16; pine(B, x, z, capH(x) - 2, 11 + R() * 5, R); }
    for (let i = 0; i < 14; i++) { const x = -165 + R() * 270; if (x > -120 && x < -54) continue; const z = 234 + R() * 14; cypress(B, x, z, capH(x) - 4, 9 + R() * 6); }
    paintArx(B);
    paintTabularium(B);
    temple(B, { x0: JUP.x0, x1: JUP.x1, z: JUP.z, zb: JUP.z + 60, hb: JUP.h, pod: 5.5, stair: 6, col: 15, ent: 3.4, ped: 7, n: 6, order: 'tuscan', gilt: true, painted: true, statue: true });
    // the Area Capitolina's retaining wall, in front of the temple: its parapet over the podium's foot, its own foot rising
    // into the hill toward its ends, scrub and rock along it
    const foot = x => 14 + 12 * Math.max(0, Math.min(1, (Math.abs(x + 89) - 18) / 26));
    front(B, -132, -46, 230, 0, 36.7, (X, Y, x, h) => { if (h < foot(x)) return null;
      if (h > 36.1) return h > 36.45 ? M.lit : M.mid; if (h > 35.7) return M.lit; if (h > 35.35) return [134, 118, 92];
      const k = (h - foot(x)) / 1.4, row = Math.floor((h - 14) / 1.4), j = ((x / 2.2 + (row % 2) * 0.5) % 1 + 1) % 1 < 0.1 || ((h - 14) / 1.4 % 1) < 0.1;
      return j ? M.tufaD : k < 0.6 ? [176, 160, 122] : M.tufa; });
    { const R2 = rng(33); for (let x = -133; x < -45; x += 1.6 + R2() * 2.4) bush(B, x, 229.4, foot(x) + 0.2, 0.9 + R2() * 1.4); [-130, -122, -52].forEach(x => cypress(B, x, 228, foot(x) - 1, 8 + R2() * 4)); }
    paintRamp(B);
    temple(B, { x0: 7, x1: 27, z: 204, zb: 222, hb: 0, pod: 5, stair: 5, col: 11, ent: 2.2, ped: 4, n: 6, order: 'corinthian' });   // Concord, at the hill's foot
  }
  function paintTabularium(B) {
    const z = 228, x0 = -36, x1 = 34;
    for (let X = PX(x0, z); X < PX(x1, z); X++) B.set(X, PY(z, 0), hz([110, 96, 76], z));
    front(B, x0, x1, z, 0, 16, (X, Y, x, h) => { const j = Math.floor(h / 1.2) % 2, cut = ((x / 2.4 + j * 0.5) % 1 + 1) % 1 < 0.08 || ((h / 1.2) % 1) < 0.1;
      return h > 15.3 ? M.lit : cut ? M.tufaD : M.tufa; });
    front(B, x0, x1, z, 16, 24, (X, Y, x, h) => { const bay = (((x - x0) / 5.2) % 1 + 1) % 1, open = bay > 0.25 && bay < 0.75 && h < 22.4 - 1.2 * Math.pow((bay - 0.5) / 0.25, 2), col = bay < 0.12 || bay > 0.88;
      return h > 23.2 ? M.lit : open ? (h < 18 ? M.sh : M.dk) : col ? (bay < 0.06 ? M.lit : M.mid) : M.lit; });
  }
  function paintArx(B) {
    const R = rng(21), TOP = 31;
    for (let i = 0; i < 6; i++) { const x = 4 + R() * 60; pine(B, x, 276 + R() * 10, TOP - 1, 11 + R() * 4, R); }
    for (let x = 36; x < 62; x += 7 + R() * 3) house(B, x, 266 + R() * 4, TOP, 6 + R() * 5, 5 + R() * 4, R, true);
    temple(B, { x0: 12, x1: 30, z: 262, zb: 290, hb: TOP, pod: 2.6, stair: 3, col: 9, ent: 2, ped: 3.5, n: 4, order: 'ionic', painted: true });
    for (let x = 34; x < 60; x += 6 + R() * 3) house(B, x, 259 + R() * 2, TOP, 5 + R() * 4, 4 + R() * 3, R, true);
    terrace(B, 4, 63, 255.5, 24, TOP + 0.45, R);
    for (let x = 64; x < 96; x += 7 + R() * 4) { const hh = capH(x + 3) - 0.6; house(B, x, 256 + R() * 6, hh, 5 + R() * 5, 4 + R() * 4, R); }
    [6, 22, 48, 60].forEach(x => cypress(B, x, 252, 22 + R() * 3, 7 + R() * 3));
  }
  /** The great stair up the hill's face (its risers lit, its treads paler, its balustrades), then the ramp running left
   *  above the arch on its arcaded wall to Jupiter's terrace, a low kerb at its edge. */
  function paintRamp(B) {
    const { x0, x1, z0, z1, h } = STAIR, n = 42;
    side(B, x1, z0, z1, 0, h + 1.2, (X, Y, z, hh) => { const top = (z - z0) / (z1 - z0) * h; return hh > top + 1.2 ? null : hh > top + 0.9 ? M.lit : hash(X, Y >> 1) < 0.15 ? M.tufaD : [178, 166, 150]; });
    for (let i = n - 1; i >= 0; i--) { const za = lerp(z0, z1, i / n), zb = lerp(z0, z1, (i + 1) / n), ha = h * i / n, hb = h * (i + 1) / n;
      front(B, x0, x1, za, ha, hb, (X, Y, x) => (x < x0 + 0.6 || x > x1 - 0.6 ? M.mid : i % 2 ? M.lit : [236, 226, 204]));
      for (let Y = PY(zb, hb); Y < PY(za, hb); Y++) B.rect(PX(x0, za), Y, Math.max(1, PX(x1, za) - PX(x0, za)), 1, hz([196, 188, 174], za)); }
    for (let k = 0; k <= 600; k++) { const u = k / 600, [x, z, hh] = rampAt(u), X = PX(x, z), Yr = PY(z, hh), Yb = PY(z, Math.max(0, hh - 5.2 - 0.8 * Math.sin(x * 0.7)));
      for (let Y = Yr + 1; Y <= Yb; Y++) { const hy = E - (Y + 0.5 - HZ) * z / F, a = ((x / 2.6) % 1 + 1) % 1, open = hy < hh - 0.9 && hy > hh - 2.9 && a > 0.3 && a < 0.75;
        B.set(X, Y, hz(open ? M.dk : hash(X, Y >> 1) < 0.18 ? M.tufaD : [212, 196, 160], z)); }
      B.set(X, Yr, hz(M.lit, z)); }
    { const R2 = rng(71); for (let u = 0.02; u < 0.98; u += 0.03 + R2() * 0.04) { const [x, z, hh] = rampAt(u); bush(B, x, z - 0.6, Math.max(0, hh - 5.6), 0.8 + R2() * 1.2); } }
  }

  // ── a temple, its front toward us ─────────────────────────────────────────────────────────────────────────────
  function temple(B, o) {
    const { x0, x1, z, hb, pod, col, ent, ped, n } = o, s = sAt(z), d = (x1 - x0) / (n + 1.6 * (n - 1)), gap = d * 1.6;
    const hP = hb + pod, hC = hP + col, hE = hC + ent, hA = hE + ped;
    // a solid building: a deep porch two bays deep, its sides walls with columns engaged in them, then the cella the full
    // width, its long walls carrying engaged columns to the back; the roof over all of it
    const bay = d + gap, tw = d * 0.55, xi0 = x0 + tw, xi1 = x1 - tw, zp = z + d * 0.5, zc = z + 2 * bay, hCe = hC + ent * 0.55;
    // the flank we see from outside (a temple left of us shows its right side, turned from the sun; right of us, its left,
    // toward it): the podium's side, the wall with its engaged columns, the entablature running back to the rear
    const flank = () => {
      if (!(x1 < 0 || x0 > 0)) return;
      const lit = x0 > 0, xw = lit ? x0 : x1, xpd = lit ? x0 - 1.2 : x1 + 1.2;
      side(B, xpd, z, o.zb, hb, hP, (X, Y, zz, h) => { const u = (h - hb) / pod; if (u > 0.9) return lit ? M.lit : M.mid; if (u > 0.84) return lit ? M.mid : M.dk; if (u < 0.1) return M.dk; return lit ? M.lit : M.sh; });
      side(B, xw, zp, o.zb, hP, hE, (X, Y, zz, h) => {
        if (h > hC) { const u = (h - hC) / ent; return u > 0.85 ? (lit ? M.lit : M.mid) : u < 0.12 ? (lit ? M.mid : M.dk) : u > 0.5 && u < 0.62 ? (lit ? M.mid : [150, 144, 152]) : lit ? M.lit : M.sh; }
        const c = (((zz - z - d * 0.5) / bay) % 1 + 1) % 1, w = d / bay * 0.9;
        if (c < w) { const e = c / w; return lit ? (e < 0.3 ? [252, 246, 230] : e > 0.75 ? M.mid : M.lit) : (e < 0.3 ? [188, 182, 186] : e > 0.75 ? [146, 140, 148] : M.sh); }
        if (h > hC - col * 0.07) return lit ? M.mid : [140, 134, 144];
        return lit ? [232, 222, 200] : [156, 150, 158];
      });
    };
    // what shows between the front columns, all in the porch's shade: the floor (where we look down on it), the coffered
    // ceiling (where we look up at it), the cella's front wall and its bronze doors, the near inner side of the porch with
    // its columns against the wall and the beam over them running back
    const interior = () => {
      if (hP < E) for (let Y = PY(zc, hP); Y < PY(z, hP); Y++) { const zz = F * (E - hP) / (Y + 0.5 - HZ); B.rect(PX(xi0, zz), Y, Math.max(1, PX(xi1, zz) - PX(xi0, zz)), 1, hz((Math.floor(zz / 1.2) % 2) ? [172, 164, 158] : [160, 152, 148], zz)); }
      if (hCe > E) for (let Y = PY(z, hCe); Y <= PY(zc, hCe); Y++) { const zz = F * (hCe - E) / (HZ - Y - 0.5); if (zz < z - 0.01 || zz > zc + 0.5) continue;
        for (let X = PX(xi0, zz); X < PX(xi1, zz); X++) { const cx = (((xOf(X + 0.5, zz) - x0) / (bay / 2)) % 1 + 1) % 1, cz = (((zz - z) / (bay / 2)) % 1 + 1) % 1;
          B.set(X, Y, hz(cx < 0.14 || cz < 0.14 ? [92, 88, 102] : cx > 0.86 || cz > 0.86 ? [130, 124, 136] : [110, 106, 120], zz)); } }
      front(B, xi0, xi1, zc, hP, hCe, (X, Y, x, h) => (h > hC ? [96, 92, 106] : h > hC - col * 0.06 ? [84, 80, 94] : [104, 100, 114]));
      const dw = Math.min(d * 1.1, (xi1 - xi0) * 0.18), mx = (x0 + x1) / 2;
      front(B, mx - dw, mx + dw, zc - 0.05, hP, hP + col * 0.66, (X, Y, x, h) => { const u = (x - mx + dw) / (2 * dw);
        if (h > hP + col * 0.62) return [90, 74, 50]; return o.gilt ? (u < 0.15 ? [176, 138, 66] : Math.abs(u - 0.5) < 0.03 ? [92, 70, 34] : [142, 108, 52]) : (u < 0.15 ? [132, 106, 68] : Math.abs(u - 0.5) < 0.03 ? [70, 54, 34] : [106, 84, 54]); });
      if (x1 < 0 || x0 > 0) side(B, x1 < 0 ? xi0 : xi1, zp, zc, hP, hCe, (X, Y, zz, h) => {
        if (h > hC) return h > hCe - 0.25 ? [104, 100, 114] : [178, 172, 178]; if (h > hC - 0.3) return [96, 92, 104];
        const c = (((zz - z - d * 0.5) / bay) % 1 + 1) % 1, w = d / bay * 0.9; if (c < w) return c / w < 0.35 ? [198, 192, 194] : [170, 164, 170]; return [128, 122, 134]; });
    };
    const px0 = x0 - 1.2, px1 = x1 + 1.2;
    if (hb < 0.5) { const X0 = PX(px0, z), X1 = PX(px1, z), Yg = PY(z, 0);   // its shadow on the paving, cast back and right
      for (let Y = PY(z + 8, 0); Y <= Yg; Y++) { const zz = zOfY(Y + 0.5), xa = XP(px1, zz) + 1, xb = XP(px1 + pod * 0.7, zz); for (let X = Math.round(xa); X <= Math.round(xb); X++) B.darken(X, Y, 0.8); } }
    const podium = () => {   // the podium and its stair
      front(B, px0, px1, z, hb, hP, (X, Y, x, h) => { const u = (h - hb) / pod;
        if (u > 0.9) return h > hP - 0.12 * pod / 1.2 ? M.lit : M.mid; if (u > 0.84) return M.sh;               // the crowning cornice, the shadow under it
        if (u < 0.12) return u < 0.04 ? M.dk : M.mid;                                                         // the moulded base, dark where it meets the ground
        return x > px1 - 0.4 ? M.mid : (((x / 1.8 + (Math.floor(u * 6) % 2) * 0.5) % 1 + 1) % 1 < 0.06) ? [214, 204, 184] : M.lit; });
      if (o.stair && hb < 0.5) { const ns = Math.max(3, Math.round(pod / 0.45)), sx0 = x0 + d * 0.3, sx1 = x1 - d * 0.3;
        for (let i = ns - 1; i >= 0; i--) { const zz = z - o.stair * (1 - i / ns), h0 = hb + pod * i / ns, h1 = hb + pod * (i + 1) / ns;
          front(B, sx0, sx1, zz, hb, h1, (X, Y, x, h) => (h > h1 - (h1 - h0) * 0.45 ? M.lit : M.mid)); } }
      else if (o.stair) { const ns = Math.max(3, Math.round(pod / 0.45)), sx0 = x0 + d * 0.2, sx1 = x1 - d * 0.2;   // seen from below: the risers, one over another
        for (let i = ns - 1; i >= 0; i--) { const zz = z - o.stair * (1 - i / ns), h1 = hb + pod * (i + 1) / ns;
          front(B, sx0, sx1, zz, hb, h1, (X, Y, x, h) => (h > h1 - pod / ns * 0.35 ? M.mid : x > sx1 - 0.5 ? M.mid : M.lit)); } }
    };
    if (hP <= E) podium();
    interior(); flank();
    for (let i = 0; i < n; i++) { const cx0 = x0 + i * (d + gap), cx1 = cx0 + d, X0 = PX(cx0, z), X1 = Math.max(X0 + 1, PX(cx1, z)), w = X1 - X0;
      const Yt = PY(z, hC), Yb = PY(z, hP);
      for (let X = X0; X < X1; X++) { const u = (X - X0) / Math.max(1, w - 1), fl = w >= 6 && ((X - X0) % 2 === 1);
        for (let Y = Yt; Y < Yb; Y++) B.set(X, Y, hz(u < 0.2 ? M.lit : u > 0.78 ? M.sh : fl ? M.mid : [236, 228, 208], z)); }
      const cap = Math.max(1, Math.round(s * (o.order === 'corinthian' ? 1.5 : 0.7)));
      B.rect(X0 - 1, Yt, w + 2, cap, hz(o.order === 'corinthian' ? [214, 204, 170] : M.lit, z)); if (o.order === 'ionic' && w >= 3) { B.set(X0 - 1, Yt + cap, hz(M.sh, z)); B.set(X1, Yt + cap, hz(M.sh, z)); }
      if (o.order === 'corinthian' && cap >= 3) for (let k = 0; k < cap; k++) B.set(X0 - 1 + (k % 2), Yt + k, hz(M.sh, z));
      const bh = Math.max(1, Math.round(s * 0.45)); B.rect(X0 - 1, Yb - bh, w + 2, bh, hz([228, 220, 202], z)); if (hP < E) B.rect(X0 - 1, Yb - 1, w + 2, 1, hz(M.sh, z));   // its base, standing on the podium
    }
    if (hP > E) podium();     // seen from below, the podium's face hides the foot of the cella behind the columns
    if (o.swags) for (let i = 0; i < n - 1; i++) { const a = x0 + i * (d + gap) + d * 0.5, b = a + d + gap, Xa = PX(a, z), Xb = PX(b, z), Y = PY(z, hC - col * 0.12), sag = Math.max(2, Math.round(gap * s * 0.3));
      for (let X = Xa; X <= Xb; X++) { const u = (X - Xa) / Math.max(1, Xb - Xa), yy = Y + Math.round(Math.sin(u * Math.PI) * sag); B.set(X, yy, hz((X % 3) ? M.leaf : [120, 168, 84], z)); B.set(X, yy + 1, hz(M.leafD, z)); if (sag > 3) B.set(X, yy - 1, hz(M.leafD, z)); }
      [Xa, Xb].forEach(X => { B.rect(X, Y - 1, 1, 4, hz(M.red, z)); B.set(X - 1, Y + 3, hz(M.redD, z)); B.set(X + 1, Y + 4, hz(M.red, z)); }); }
    front(B, x0 - 0.4, x1 + 0.4, z, hC, hE, (X, Y, x, h) => { const u = (h - hC) / ent;
      if (u < 0.36) return u < 0.1 ? M.sh : M.lit; if (u < 0.7) return o.gilt && ((x - x0) / 3.2) % 1 < 0.35 ? M.gold : o.painted || o.gilt ? [168, 56, 44] : M.mid; return u > 0.92 ? M.lit : u < 0.78 ? M.dk : M.mid; });
    const X0 = PX(x0 - 0.5, z), X1 = PX(x1 + 0.5, z), Ye = PY(z, hE), Ya = PY(z, hA), mid = (X0 + X1) / 2;
    B.poly([[X0 - 1, Ye], [X1 + 1, Ye], [mid, Ya - 1]], hz(o.gilt ? M.goldD : M.mid, z));
    B.poly([[X0 + 3, Ye - 1], [X1 - 3, Ye - 1], [mid, Ya + 2]], hz(o.painted ? [70, 96, 150] : M.dk, z));
    for (let k = 0; k <= X1 - X0; k++) { const X = X0 + k, u = k / (X1 - X0), Y = Math.round(Ye - (Ye - Ya) * (1 - Math.abs(u - 0.5) * 2)); B.set(X, Y, hz(o.gilt ? (u < 0.5 ? M.goldL : M.gold) : u < 0.5 ? M.lit : M.mid, z)); B.set(X, Y - 1, hz(o.gilt ? M.gold : M.lit, z)); }
    if (o.painted) { const R = rng(3); for (let k = 0; k < (X1 - X0) * 0.7; k++) { const u = R(), X = Math.round(lerp(X0 + 6, X1 - 6, u)), ht = (Ye - Ya - 3) * (1 - Math.abs(u - 0.5) * 2) * 0.8, Y = Math.round(Ye - 2 - R() * ht);
      if (Y > Ya + 2) B.set(X, Y, hz([[236, 200, 120], [200, 80, 60], [240, 230, 210], [244, 206, 96]][Math.floor(R() * 4)], z)); } }
    if (o.statue) {
      const sc = s; B.rect(mid - Math.round(4 * sc), Ya - Math.round(3.6 * sc), Math.round(8 * sc), Math.round(2.2 * sc), hz(M.gold, z));
      for (let i = 0; i < 4; i++) B.rect(mid - Math.round(3.6 * sc) + Math.round(i * 2 * sc), Ya - Math.round(1.6 * sc), 1, Math.round(1.6 * sc), hz(M.goldD, z));
      B.rect(mid + Math.round(1.5 * sc), Ya - Math.round(6.2 * sc), Math.max(2, Math.round(1.2 * sc)), Math.round(2.8 * sc), hz(M.goldL, z));
      [X0 - 1, X1 - 2].forEach(X => B.rect(X, Ye - Math.round(3 * sc), Math.max(2, Math.round(1 * sc)), Math.round(3 * sc), hz(M.gold, z)));
    }
  }

  // ── the Forum's floor ─────────────────────────────────────────────────────────────────────────────────────────
  const onRoute = (x, z) => Math.abs(x - RX) < RW && z > Z0 - 3 && z < ZC + 3;
  const onLane = (x, z) => z > Z0 - 3 && z < Z0 + 6.4 && x > RX - RW;
  function paintGround(B) {
    for (let y = HZ + 1; y < SH; y++) {
      const z = zOfY(y + 0.5), s = sAt(z);
      for (let X = 0; X < SW; X++) {
        const x = xOf(X + 0.5, z); let c;
        if (onRoute(x, z) || onLane(x, z)) { const row = Math.floor(z / 0.9), cell = hash(Math.floor(x / 0.9 + (row % 2) * 0.5), row), edge = Math.abs(((x / 0.9 + (row % 2) * 0.5) % 1 + 1) % 1 - 0.5) > 0.5 - 0.5 / s || ((z / 0.9) % 1) < 1 / (s * 0.45) / 0.9 * 0.5;
          c = edge && s > 5 ? [74, 72, 74] : cell < 0.33 ? [108, 104, 100] : cell < 0.66 ? [118, 114, 108] : [100, 98, 96];
          const pc = hash(Math.floor(X / 2) * 3 + 1, Math.floor(y / 2) * 7 + 2), p = hash(X * 3 + 1, y * 7 + 2); if (pc < 0.012 * Math.min(1, s / 5) * (z > Z0 + 4.6 && z < Z0 + 6.4 ? 5 : z < Z0 - 2.2 ? 3 : 1) || p < 0.004) c = [[214, 64, 86], [238, 146, 166], [250, 232, 232], [90, 140, 62], [226, 96, 110]][Math.floor((pc < 0.012 ? pc : p) * 1777) % 5]; }
        else { const row = Math.floor(z / 1.6), sx = Math.floor(x / 2.4 + (row % 2) * 0.5), edge = s > 3 && ((((x / 2.4 + (row % 2) * 0.5) % 1) + 1) % 1 < 1 / (2.4 * s) || ((z / 1.6) % 1) < 1 / (1.6 * s * 0.42));
          c = edge ? [198, 186, 160] : hash(sx, row) < 0.5 ? [224, 214, 190] : [216, 204, 178]; }
        B.set(X, y, hz(c, z));
      }
    }
  }

  // ── the arch over the Sacred Way ───────────────────────────────────────────────────────────────────────────
  const ZA = 92, ARCH = { x0: RX - 7.2, x1: RX + 7.2, h: 11.6, attic: 2.8, bay: 5.6, bayH: 8.6, dep: 5 };
  function paintArch(B) {
    const z = ZA, { x0, x1 } = ARCH, top = ARCH.h + ARCH.attic, s = sAt(z);
    side(B, x1, z, z + ARCH.dep, 0, top, (X, Y, zz, h) => (h > ARCH.h - 0.6 && h < ARCH.h ? M.mid : h > ARCH.h ? [184, 176, 176] : M.sh));
    side(B, RX - ARCH.bay / 2, z, z + ARCH.dep, 0, ARCH.bayH, (X, Y, zz, h) => (h > ARCH.bayH - 1.4 ? M.dk : M.sh));
    front(B, x0, x1, z, 0, top, (X, Y, x, h) => {
      const dx = x - RX, r = ARCH.bay / 2, spring = ARCH.bayH - r;
      if (Math.abs(dx) < r && (h < spring || (h - spring) ** 2 + dx * dx < r * r)) return null;
      const rr = Math.sqrt(dx * dx + (h - spring) ** 2);
      if (h > spring && rr < r + 0.8) return rr < r + 0.3 ? M.sh : M.lit;
      if (h > ARCH.h + 0.25) { const u = (h - ARCH.h) / ARCH.attic; return u > 0.86 ? M.lit : u < 0.18 ? M.dk : M.mid; }
      if (h > ARCH.h - 1.2) return h > ARCH.h - 0.3 ? M.lit : h < ARCH.h - 0.95 ? M.sh : M.mid;
      const col = [-5.6, -3.9, 3.9, 5.6].find(c => Math.abs(dx - c) < 0.45);
      if (col != null && h > 1.6) return dx - col < -0.2 ? M.lit : dx - col > 0.25 ? M.sh : [238, 230, 212];
      if (h < 1.6) return h > 1.3 ? M.lit : M.mid;
      return hash(Math.floor(x * 2), Math.floor(h * 1.5)) < 0.1 ? M.mid : M.lit;
    });
    letters(B, 'SPQR', PX(RX, z), PY(z, ARCH.h + ARCH.attic * 0.5), Math.round(ARCH.attic * 0.62 * s), hz(M.gold, z), hz(M.goldD, z));
    [-1, 1].forEach(sd => { const cx = PX(RX + sd * 3.3, z), cy = PY(z, ARCH.bayH + 0.9), r = Math.round(1.05 * s);
      for (let a = 0; a < 6.283; a += 0.12) { const X = Math.round(cx + Math.cos(a) * r), Y = Math.round(cy + Math.sin(a) * r); B.set(X, Y, hz(a % 0.5 < 0.25 ? M.leaf : [120, 168, 84], z)); B.set(X + (Math.cos(a) > 0 ? 1 : -1), Y, hz(M.leafD, z)); }
      B.rect(cx - 1, cy + r, 1, 4, hz(M.red, z)); B.rect(cx + 1, cy + r, 1, 3, hz(M.red, z)); });
    { const Xa = PX(ARCH.x0 + 0.3, z), Xb = PX(ARCH.x1 - 0.3, z), Y = PY(z, ARCH.h - 0.2);
      for (let X = Xa; X <= Xb; X++) { const u = ((X - Xa) / Math.max(1, Xb - Xa)) * 3 % 1, yy = Y + Math.round(Math.sin(u * Math.PI) * 3); B.set(X, yy, hz((X % 3) ? M.leaf : [120, 168, 84], z)); B.set(X, yy + 1, hz(M.leafD, z)); } }
    // the gilded four-horse group on top, the horses toward us
    const gy = PY(z, top), gx = PX(RX, z);
    B.rect(gx - Math.round(3.4 * s), gy - 2, Math.round(6.8 * s), 2, hz(M.mid, z)); B.rect(gx - Math.round(3.4 * s), gy - 2, Math.round(6.8 * s), 1, hz(M.lit, z));
    const QG = ['..........ll....', '.........l..l...', '.......l..ll....', '......ggdg......', '......gdd.......', '..dddddddddddd..', '..lgggggggggggd.', '..ggggggggggggd.',
      'l.l.l.l.l.l.l.l.', 'lgd.lgd.lgd.lgd.', '.g...g...g...g..', 'ggd.ggd.ggd.ggd.', 'ggd.ggd.ggd.ggd.', 'g.d.g.d.g.d.g.d.', 'g.d.g.d.g.d.g.d.'];
    const qc = { l: hz(M.goldL, z), g: hz(M.gold, z), d: hz(M.goldD, z) };
    QG.forEach((row, r) => [...row].forEach((ch, c) => { if (qc[ch]) B.set(gx - 8 + c, gy - 2 - QG.length + r, qc[ch]); }));
  }
  const GLYPH = { S: ['0111', '1000', '0110', '0001', '1110'], P: ['1110', '1001', '1110', '1000', '1000'], Q: ['0110', '1001', '1001', '1011', '0111'], R: ['1110', '1001', '1110', '1010', '1001'] };
  function letters(B, txt, cx, cy, ht, col, sh) {
    const k = Math.max(1, Math.floor(ht / 5)), w = txt.length * 5 * k - k, x0 = Math.round(cx - w / 2), y0 = Math.round(cy - 2.5 * k);
    [...txt].forEach((ch, i) => GLYPH[ch].forEach((row, r) => [...row].forEach((v, c) => { if (v === '1') { B.rect(x0 + (i * 5 + c) * k, y0 + r * k, k, k, col); } })));
  }

  // ── the portico across the lane, the Temple of Castor at the left, the Basilica Aemilia along the right ─────────
  const ZP = 44.6, PORT = { x0: -5, x1: 60, h: 6.4, deck: 7.4, d: 8 };
  function paintPorticoBack(B) {
    const z = ZP;
    for (let Y = PY(z + PORT.d, PORT.h); Y < PY(z, PORT.h); Y++) { const zz = F * (E - PORT.h) / (Y + 0.5 - HZ); for (let X = Math.max(0, PX(PORT.x0, zz)); X < SW; X++) B.set(X, Y, (Y & 1) ? [200, 190, 168] : [208, 198, 176]); }
    front(B, PORT.x0, PORT.x1, z + 3.4, 0, PORT.h, (X, Y, x, h) => (h > PORT.h - 0.6 ? M.sh : ((x / 3.6) % 1 + 1) % 1 < 0.62 ? (h < 2.8 ? [96, 70, 56] : [118, 92, 76]) : [150, 140, 136]));
    for (let X = PX(PORT.x0, z); X < SW; X++) for (let Y = PY(z + 3.4, 0); Y < PY(z, 0); Y++) B.set(X, Y, [190, 180, 160]);
  }
  function paintPorticoFront(B) {
    const z = ZP;
    // its step: a kerb along the road, the tread, the colonnade's base
    front(B, PORT.x0 - 0.4, PORT.x1, Z0 + 6.4, 0, 0.3, (X, Y, x, h) => (h > 0.2 ? M.lit : M.mid));
    for (let Y = PY(z, 0.3); Y < PY(Z0 + 6.4, 0.3); Y++) { const zz = F * (E - 0.3) / (Y + 0.5 - HZ); for (let X = Math.max(0, PX(PORT.x0 - 0.4, zz)); X < SW; X++) { const xx = xOf(X + 0.5, zz), e = ((xx / 2.4) % 1 + 1) % 1 < 0.06;
      B.set(X, Y, e ? [206, 194, 168] : [232, 222, 200]); } }
    front(B, PORT.x0, PORT.x1, z, 0, PORT.deck, (X, Y, x, h) => {
      const u = ((x - PORT.x0) / 3.6) % 1;
      if (h > PORT.h) { const v = (h - PORT.h) / (PORT.deck - PORT.h); return v > 0.8 ? M.lit : v < 0.22 ? M.sh : M.mid; }
      if (h > PORT.h - 1.1) return h > PORT.h - 0.3 ? M.lit : h < PORT.h - 0.9 ? M.sh : M.mid;
      if (u < 0.2) return u < 0.06 ? M.lit : u > 0.16 ? M.sh : [236, 228, 208];
      return null;
    });
    // red cloths hung over the parapet, laurel swags between
    for (let x = PORT.x0 + 1.8; x < PORT.x1; x += 7.2) { const X0 = PX(x, z), X1 = PX(x + 2.4, z), Y0 = PY(z, PORT.deck), Y1 = PY(z, PORT.h - 1.6);
      B.box(X0, Y0, X1, Y1, M.red); B.box(X0, Y0, X1, Y0 + 1, M.goldL); B.box(X0, Y1 - 1, X1, Y1, M.gold); for (let X = X0 + 2; X < X1 - 1; X += 3) B.box(X, Y0 + 1, X + 1, Y1 - 1, M.redD); }
    for (let x = PORT.x0 + 4.2; x < PORT.x1; x += 7.2) { const X0 = PX(x, z), X1 = PX(x + 4.8, z), Y = PY(z, PORT.h - 0.4);
      for (let X = X0; X <= X1; X++) { const u = (X - X0) / Math.max(1, X1 - X0), yy = Y + Math.round(Math.sin(u * Math.PI) * 5); B.set(X, yy, (X % 3) ? M.leaf : M.leafD); B.set(X, yy + 1, M.leafD); } }
  }
  function paintCastor(B) { temple(B, { x0: -46, x1: -31, z: 60, zb: 92, hb: 0, pod: 6.5, stair: 8, col: 11.5, ent: 2.4, ped: 4, n: 6, order: 'corinthian', swags: true }); }
  function paintAemilia(B) {
    // its body: the roof over its hall (seen almost edge on), its near end with two storeys of arches toward us
    for (let Y = PY(196, 15.5); Y <= PY(60, 15.5); Y++) { const z = F * (E - 15.5) / (Y + 0.5 - HZ); B.rect(PX(27, z), Y, Math.max(0, PX(58, z) - PX(27, z)), 1, hz((Y & 1) ? M.tile : M.tileD, z)); }
    front(B, 27, 58, 60, 0, 15.5, (X, Y, x, h) => { if (h > 14.6) return M.tileD; if (h > 13.4) return h > 14 ? M.lit : M.mid; if (h > 7 && h < 7.8) return M.mid;
      const bay = (((x - 27) / 5) % 1 + 1) % 1, fl = h < 7 ? 0 : 7.8; if (bay > 0.26 && h > fl + 0.4 && h < fl + 5.6 - 1.2 * Math.pow((bay - 0.63) / 0.37, 2)) return M.sh; return bay < 0.06 ? M.lit : M.mid; });
    for (let x = 27; x < 57; x += 10) { const X0 = PX(x + 1.6, 60), X1 = PX(x + 4.4, 60), Y0 = PY(60, 12.6), Y1 = PY(60, 10.4);
      B.box(X0, Y0, X1, Y1, M.red); B.box(X0, Y0, X1, Y0 + 1, M.goldL); for (let X = X0; X < X1; X += 2) B.set(X, Y1, M.gold); }
    side(B, 27, 60, 196, 0, 15.5, (X, Y, z, h) => {
      const bay = ((z - 60) / 5) % 1, pier = bay < 0.26;
      if (h > 14.6) return M.tileD; if (h > 13.4) return h > 14 ? M.lit : M.mid; if (h > 7 && h < 7.8) return M.mid;
      const fl = h < 7 ? 0 : 7.8;
      if (!pier && h > fl + 0.4 && h < fl + 5.6 - 1.2 * Math.pow((bay - 0.63) / 0.37, 2)) return M.dk;
      return pier && bay < 0.06 ? [252, 246, 230] : M.lit;
    });
    // the Curia, tall and plain, its gable and its bronze doors
    front(B, 28, 46, 200, 0, 20, (X, Y, x, h) => (h > 19.4 ? M.lit : x > 35 && x < 39 && h < 7 ? M.bronze : h < 0.8 ? M.mid : ((h / 0.9) % 1 < 0.12 ? [214, 196, 168] : [226, 210, 180])));
    const X0 = PX(28, 200), X1 = PX(46, 200), Yt = PY(200, 20); B.poly([[X0 - 1, Yt], [X1 + 1, Yt], [(X0 + X1) / 2, Yt - 9]], hz(M.tile, 200)); B.rect(X0 - 1, Yt, X1 - X0 + 2, 1, hz(M.lit, 200));
  }
  /** The temples' and the arch's swags: laurel hung between the columns, red ribbons at the knots. */

  // ── people: a figure of any height, painted into a sprite, cached; light from the left ─────────────────────────
  const _fig = new Map();
  /** sp: { id, kind (toga | tunic | woman | child | elder | bare | soldier), skin, hair, cloth, veil, wreath, stripe, legs, hold }
   *  view: L | R (facing) | F (toward us) | B (away); pose: down | up | both | wave; stride. → { w, h, ox, oy, d (rgba) } */
  function figSprite(sp, H, view, pose, stride) {
    const h = Math.max(2, Math.round(H)), key = sp.id + ':' + h + view + pose + (stride ? 's' : '');
    let S = _fig.get(key); if (S) return S;
    const W = h + 10, HT = h + Math.ceil(h * 0.45) + 4, ox = W >> 1, oy = HT - 2, G = new Array(W * HT).fill(null);
    const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < HT && c) G[y * W + x] = c; };
    const fill = (x0, x1, y0, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c); };
    const top = oy - h + 1, prof = view === 'L' || view === 'R', dir = view === 'L' ? -1 : 1, kind = sp.kind;
    const cl = C(sp.cloth), clL = mixA(cl, [255, 250, 236], 0.3), clD = mul(cl, 0.72), skin = C(sp.skin), skinD = mul(skin, 0.82), hair = C(sp.hair), feet = [74, 52, 36];
    const long = kind === 'toga' || kind === 'woman' || kind === 'elder';
    if (h <= 3) {
      set(ox, top, view === 'B' ? hair : skin); fill(ox, ox, top + 1, oy - (h === 3 ? 1 : 0), cl); if (h === 3) set(ox, oy, long ? cl : clD);
      if (pose !== 'down') set(ox + (view === 'L' ? -1 : 1), top - (h === 3 ? 1 : 0), skin); if (pose === 'both') set(ox - 1, top - 1, skin);
    } else {
      const bw = h < 8 ? 2 : h < 12 ? 3 : Math.max(3, Math.round(h * 0.27)), hw = h < 8 ? 1 : h < 12 ? 2 : Math.max(3, Math.round(h * 0.16)), hh = h < 8 ? 1 : h < 12 ? 2 : Math.max(3, Math.round(h * 0.14));
      const x0 = ox - (bw >> 1), x1 = x0 + bw - 1, neck = h >= 16 ? 1 : 0, tor = Math.max(1, Math.round(h * (kind === 'child' ? 0.32 : 0.3)));
      const hx0 = ox - (hw >> 1) + (prof && h >= 12 ? dir * (bw >= 5 ? 1 : 0) : 0), hx1 = hx0 + hw - 1, yT0 = top + hh + neck, yT1 = yT0 + tor - 1;
      const tone = x => (bw === 1 ? cl : x === x0 ? clL : x === x1 ? clD : cl);
      // the body: a robe to the feet, or a tunic to the knee and the legs below
      if (long) { for (let x = x0; x <= x1; x++) fill(x, x, yT0, oy - 1, tone(x));
        if (h >= 14) { const yw = yT1 + Math.round((oy - yT1) * 0.35); if (prof) fill(dir > 0 ? x0 - 1 : x1 + 1, dir > 0 ? x0 - 1 : x1 + 1, yw, oy - 1, dir > 0 ? clL : clD); else { fill(x0 - 1, x0 - 1, yw, oy - 1, clL); fill(x1 + 1, x1 + 1, yw, oy - 1, clD); } }
        if (kind === 'toga' && h >= 16) for (let i = 0; i <= tor; i++) set(x1 - Math.round(i * (bw - 1) / tor), yT0 + i, clD);   // the toga's fold across the chest
        if (sp.stripe && h >= 9) fill(prof ? (dir > 0 ? x1 - 1 : x0 + 1) : x0 + 1, prof ? (dir > 0 ? x1 - 1 : x0 + 1) : x0 + 1, yT0, oy - 1, C(sp.stripe));
        if (prof) { set(dir > 0 ? x1 : x0, oy, feet); if (stride) set(dir > 0 ? x1 + 1 : x0 - 1, oy, feet); } else { set(x0, oy, feet); set(x1, oy, feet); } }
      else {
        const yK = yT1 + Math.max(1, Math.round((oy - yT1) * (kind === 'bare' ? 0.3 : 0.42)));
        for (let x = x0; x <= x1; x++) fill(x, x, yT0, yK, tone(x));
        if (kind === 'bare' && h >= 8) { for (let x = x0; x <= x1; x++) fill(x, x, yT0, yT1 - 1, x === x0 ? mixA(skin, [255, 240, 220], 0.2) : x === x1 ? skinD : skin); }
        if (h >= 12) fill(x0, x1, yT1, yT1, mul(cl, 0.55));
        const lg = sp.legs ? C(sp.legs) : skin, lgD = mul(lg, 0.82);
        if (prof && stride && h >= 8) { const fx = dir > 0 ? x1 : x0, bx = dir > 0 ? x0 : x1; for (let y = yK + 1; y < oy; y++) { const u = (y - yK) / (oy - yK); set(Math.round(lerp(ox, fx + dir, u)), y, lg); set(Math.round(lerp(ox, bx - dir, u)), y, lgD); } set(fx + dir, oy, feet); set(bx - dir, oy, feet); }
        else if (bw >= 3) { fill(x0, x0, yK + 1, oy - 1, lg); fill(x1, x1, yK + 1, oy - 1, lgD); set(x0, oy, feet); set(x1, oy, feet); }
        else { fill(x0, x1, yK + 1, oy - 1, lg); set(x0, oy, feet); }
      }
      // the head: skin; hair (all of it from behind); a veil; a wreath; the eye and nose in profile
      fill(hx0, hx1, top, top + hh - 1, view === 'B' ? hair : skin);
      if (view !== 'B') { fill(hx0, hx1, top, top, hair); if (prof && hh >= 2) fill(dir > 0 ? hx0 : hx1, dir > 0 ? hx0 : hx1, top, top + hh - 2, hair); if (!prof && h >= 14) { set(hx0, top + 1, hair); set(hx1, top + 1, hair); } }
      if (view !== 'B' && h >= 15) { if (prof) set(dir > 0 ? hx1 - 1 : hx0 + 1, top + (hh >> 1), INKC); else if (hw >= 4) { set(hx0 + 1, top + (hh >> 1), INKC); set(hx1 - 1, top + (hh >> 1), INKC); } }
      if (prof && h >= 12) set(dir > 0 ? hx1 + 1 : hx0 - 1, top + (hh >> 1) + (hh >= 4 ? 1 : 0), skin);
      if (sp.veil) { const v = C(sp.veil); fill(hx0, hx1, top, top, v); if (view === 'B') fill(hx0, hx1, top, top + hh - 1, v); else if (prof) fill(dir > 0 ? hx0 : hx1, dir > 0 ? hx0 : hx1, top, yT0 + 1, v); else { fill(hx0, hx0, top, yT0, v); fill(hx1, hx1, top, yT0, v); } }
      if (sp.wreath && h >= 7) for (let x = hx0; x <= hx1; x++) set(x, top, (x & 1) ? M.leaf : M.leafD);
      if (neck) fill(ox - (prof ? 0 : (hw > 3 ? 1 : 0)), ox, top + hh, top + hh, skin);
      // the arms: at the sides, or raised (one or both), or waving
      const sy = yT0 + (h >= 14 ? 1 : 0), aL = Math.max(2, Math.round(h * 0.33)), yUp = top - Math.max(1, Math.round(h * 0.12));
      const armUp = (ax, out) => { const sl = Math.max(1, Math.round(h * 0.07)); for (let y = yUp; y <= sy; y++) { const u = (sy - y) / Math.max(1, sy - yUp), xx = ax + (pose === 'wave' && u > 0.55 ? out : 0); set(xx, y, y > sy - sl ? (out < 0 ? clL : clD) : u > 0.92 ? skin : out < 0 ? skin : skinD); } return [ax + (pose === 'wave' ? out : 0), yUp]; };
      const armDown = (ax, lit) => { if (h < 9) return; for (let y = sy; y < sy + aL; y++) set(ax, y, y < sy + aL * 0.4 ? (lit ? clL : clD) : lit ? skin : skinD); };
      let hand = null;
      if (prof) { const fx = dir > 0 ? x1 + 1 : x0 - 1; if (pose === 'down') { if (h >= 14) for (let y = sy + 1; y < sy + aL - 1; y++) set(ox + (dir > 0 ? 0 : 0), y, clD); } else hand = armUp(fx, dir); if (pose === 'both') armUp(dir > 0 ? x0 - 1 : x1 + 1, -dir); }
      else { if (pose === 'down') { armDown(x0 - 1, true); armDown(x1 + 1, false); } else { hand = armUp(x1 + 1, 1); if (pose === 'both') armUp(x0 - 1, -1); else armDown(x0 - 1, true); } }
      if (hand && sp.hold === 'branch' && h >= 9) { [[0, -1], [1, -2], [-1, -2], [0, -3], [1, -1]].forEach(([dx, dy]) => set(hand[0] + dx, hand[1] + dy, (dx + dy) & 1 ? M.leaf : M.leafD)); }
      if (hand && sp.hold === 'cloth' && h >= 9) { fill(hand[0] + 1, hand[0] + Math.max(2, Math.round(h * 0.12)), hand[1], hand[1] + Math.max(1, Math.round(h * 0.07)), C(sp.cloth2 || '#c83a2a')); }
    }
    // the outline in ink, for the figures big enough to carry it
    const d = new Uint8ClampedArray(W * HT * 4);
    for (let y = 0; y < HT; y++) for (let x = 0; x < W; x++) {
      let c = G[y * W + x];
      if (!c && h >= 18 && ((x > 0 && G[y * W + x - 1]) || (x < W - 1 && G[y * W + x + 1]) || (y > 0 && G[(y - 1) * W + x]) || (y < HT - 1 && G[(y + 1) * W + x]))) c = INKC;
      if (c) { const o = (y * W + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }
    }
    S = { w: W, h: HT, ox, oy, d }; _fig.set(key, S); return S;
  }
  /** Stamp a sprite into a buffer with its foot at (X, foot), hazed for its depth. */
  function stamp(B, S, X, foot, z, shadeK) {
    const hzf = hazeAt(z), bx = Math.round(X) - S.ox, by = Math.round(foot) - S.oy;
    for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) { const o = (y * S.w + x) * 4; if (!S.d[o + 3]) continue;
      let c = [S.d[o], S.d[o + 1], S.d[o + 2]]; if (hzf) c = mixA(c, HAZE, hzf); if (shadeK) c = mixA(c, [46, 48, 78], shadeK); B.set(bx + x, by + y, c); }
  }
  const _cv = new WeakMap();
  function spriteCanvas(S) { let c = _cv.get(S); if (c) return c; c = canvas(S.w, S.h); const g = c.getContext('2d'), im = g.createImageData(S.w, S.h); im.data.set(S.d); g.putImageData(im, 0, 0); _cv.set(S, c); return c; }
  function drawSprite(g, S, X, foot) { g.drawImage(spriteCanvas(S), Math.round(X) - S.ox, Math.round(foot) - S.oy); }

  // ── the crowd: Rome in its festival whites, its colours; placed so that each shows whole ──────────────────────────
  const F_ = Q.FOLK.rome;
  function folkSpecs() {
    const R = rng(404), out = [];
    for (let i = 0; i < 64; i++) {
      const roll = i / 64, skin = Q.pick(R, F_.skin), hair = Q.pick(R, F_.hair);
      let sp;
      if (roll < 0.38) sp = { kind: R() < 0.7 ? 'toga' : 'tunic', skin, hair, cloth: R() < 0.75 ? Q.pick(R, ['#eee8d8', '#f2ecdc', '#e6dfcc']) : Q.pick(R, F_.tunic), wreath: R() < 0.35 };
      else if (roll < 0.7) sp = { kind: 'woman', skin, hair, cloth: Q.pick(R, F_.palla.concat(['#c8303a', '#e8b84a', '#4a7ab0'])), veil: R() < 0.5 ? Q.pick(R, F_.palla.concat(['#f0ece0'])) : null, wreath: R() < 0.2 };
      else if (roll < 0.86) sp = { kind: 'tunic', skin, hair, cloth: Q.pick(R, F_.tunic.concat(['#b8302a', '#c8a050'])) };
      else if (roll < 0.94) sp = { kind: 'elder', skin, hair: F_.grey, cloth: '#ece6d6', wreath: R() < 0.3 };
      else sp = { kind: 'child', skin, hair, cloth: Q.pick(R, ['#c8303a', '#e8c050', '#5c8ba4', '#eee8d8', '#6a9a4a']) };
      sp.hold = R() < 0.18 ? 'branch' : R() < 0.12 ? 'cloth' : null; sp.cloth2 = Q.pick(R, ['#c83a2a', '#f0ece0', '#e8c050']);
      sp.id = 'f' + i; out.push(sp);
    }
    return out;
  }
  const ROUTINES = [['up', 'wave', 'up', 'wave'], ['both', 'down', 'both', 'down'], ['both', 'both', 'up', 'both'], ['up', 'down', 'up', 'down'], ['down', 'down', 'down', 'up'], ['wave', 'up', 'wave', 'up'], ['down', 'down', 'down', 'down']];
  function Packer() {
    const cells = new Map(), CS = 16, key = (a, b) => a * 10007 + b;
    const each = (r, fn) => { for (let a = Math.floor(r[0] / CS); a <= Math.floor(r[1] / CS); a++) for (let b = Math.floor(r[2] / CS); b <= Math.floor(r[3] / CS); b++) { const L = cells.get(key(a, b)); if (L) for (const e of L) if (fn(e)) return true; } return false; };
    const hit = (A, B) => A[0] <= B[1] && B[0] <= A[1] && A[2] <= B[3] && B[2] <= A[3];
    return {
      fits(e) {   // e farther than all placed: its top must not touch them; its feet may hide only behind their heads
        const top = [e.r[0], e.r[1], e.r[2], e.r[3] - e.ft], feet = [e.r[0], e.r[1], e.r[3] - e.ft + 1, e.r[3]];
        return !each(e.r, o => hit(top, o.r) || hit(feet, [o.r[0], o.r[1], o.r[2] + o.hd, o.r[3]]));
      },
      add(e) { const r = e.r; for (let a = Math.floor(r[0] / CS); a <= Math.floor(r[1] / CS); a++) for (let b = Math.floor(r[2] / CS); b <= Math.floor(r[3] / CS); b++) { const k = key(a, b); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(e); } },
    };
  }
  /** Where the crowd may stand: { x0, x1, z0, z1, h, face(x, z) → view, pass } — pass: the layer it is drawn in. */
  const REGIONS = [
    { name: 'near', x0: -70, x1: 70, z0: 27, z1: 31.2, h: 0, face: () => 'B', pass: 'near' },
    { name: 'leftNear', x0: -80, x1: RX - RW - 0.9, z0: 33, z1: 51, h: 0, face: (x, z) => (z < 40 ? 'R' : 'R'), pass: 9 },
    { name: 'stair', x0: -45.2, x1: -31.8, z0: 52.2, z1: 59.6, h: z => 6.5 * Math.max(0, Math.min(1, (z - 52) / 8)), face: () => 'R', pass: 9 },
    { name: 'leftMid', x0: -30.4, x1: RX - RW - 0.9, z0: 52, z1: 92, h: 0, face: () => 'R', pass: 5 },
    { name: 'leftFar', x0: -56, x1: RX - RW - 0.9, z0: 98, z1: 200, h: 0, face: () => 'R', pass: 1 },
    { name: 'behindCastor', x0: -47, x1: -31.2, z0: 61, z1: 98, h: 0, face: () => 'R', pass: 3 },
    { name: 'gap', x0: RX + RW + 0.9, x1: PORT.x0 - 0.8, z0: 40.5, z1: 58, h: 0, face: () => 'L', pass: 9 },
    { name: 'right', x0: RX + RW + 0.9, x1: 26, z0: 54.6, z1: 200, h: 0, face: (x, z) => (x > 12 && z > 120 ? 'F' : 'L'), pass: z => (z >= 95 ? 1 : 5) },
    { name: 'colonnade', x0: PORT.x0 + 0.6, x1: 70, z0: ZP + 0.8, z1: ZP + 2.8, h: 0, face: () => 'F', pass: 7 },
    { name: 'terrace', x0: PORT.x0 + 0.8, x1: 70, z0: ZP + 1.2, z1: ZP + 7.6, h: PORT.h, face: () => 'F', pass: 7 },
    { name: 'aemilia', x0: 26.4, x1: 26.6, z0: 62, z1: 194, h: z => 0, face: () => 'L', pass: z => (z >= 95 ? 1 : 5), arcade: true },
    { name: 'aemEnd', x0: 28, x1: 57.5, z0: 59.5, z1: 59.6, h: 7.8, face: () => 'F', pass: 5 },
  ];
  /** A figure's painted extent about its foot (as figSprite paints it, over all its poses), without painting it. */
  function figBox(H, view, poses, sp) {
    const h = Math.max(2, Math.round(H)), up = poses.some(p => p !== 'down'), wave = poses.includes('wave'), ink = h >= 18 ? 1 : 0;
    if (h <= 3) return [-1, 1, -h - (up ? 1 : 0), 0];
    const bw = h < 8 ? 2 : h < 12 ? 3 : Math.max(3, Math.round(h * 0.27)), x0 = -(bw >> 1), x1 = x0 + bw - 1;
    const arm = h >= 9 || up ? 1 : 0, top = -h + 1 - (up ? Math.max(1, Math.round(h * 0.12)) : 0) - (sp.hold === 'branch' && up ? 3 : 0);
    const L = x0 - arm - (wave ? 1 : 0) - (h >= 12 ? 1 : 0) - ink, Rr = x1 + arm + (wave ? 1 : 0) + (h >= 12 ? 1 : 0) + ink + (sp.hold === 'cloth' && up ? Math.max(2, Math.round(h * 0.12)) : 0);
    return [L, Rr, top - ink, ink];
  }
  /** The crowd, packed as close as it can be with every figure showing whole: the nearest first, each placed only where
   *  it covers no one already placed (its feet may go behind a nearer head, nothing more). */
  function crowd(S) {
    const R = rng(1201), specs = folkSpecs(), cands = [];
    REGIONS.forEach(rg => {
      const hOf = z => (typeof rg.h === 'function' ? rg.h(z) : rg.h);
      if (rg.arcade) { for (let z = rg.z0; z <= rg.z1; z += 5) [0, 7.8].forEach(st => { if (R() < 0.85) cands.push(mk(26.5, z + 2.5 + (R() - 0.5) * 1.2, st, rg)); }); return; }
      // close rows, many places along each: whatever fits is taken, so the crowd packs as tight as the rule allows
      for (let z = rg.z0; z <= rg.z1;) {
        const hb = hOf(z), H = 1.72 * sAt(z), X0 = PX(rg.x0, z), X1 = PX(rg.x1, z), dX = Math.max(1, Math.round(H * 0.11));
        for (let X = X0 + Math.floor(R() * dX); X <= X1; X += dX) if (R() < 0.94) cands.push(mk(xOf(X, z), z, hb, rg));
        z += Math.max(0.2, 0.24 * 1.72 * z / Math.max(2, E - hb));
      }
    });
    function mk(x, z, hb, rg) {
      const sp = specs[Math.floor(R() * specs.length)], tall = sp.kind === 'child' ? 0.64 : sp.kind === 'woman' ? 0.95 : 1.0;
      return { x, z, hb, sp, tall: tall * (0.96 + R() * 0.08), view: rg.face(x, z), routine: ROUTINES[Math.floor(R() * ROUTINES.length)], ph: Math.floor(R() * 4), rg, pass: typeof rg.pass === 'function' ? rg.pass(z) : rg.pass, hop: R() < 0.2 };
    }
    cands.sort((a, b) => a.z - b.z);
    const P = Packer(), out = [];
    BANNERS.forEach(b => bannerRects(b).forEach(r => P.add({ r, ft: 0, hd: 0 })));
    S.items.filter(it => it.lat).forEach(it => { for (let t = 0; t <= 10.4; t += 0.2) { const r = boxOf(it, it.p0 + PACE * t).map(Math.round); P.add({ r, ft: 0, hd: r[3] - r[2] + 1 }); } });
    cands.forEach(c => {
      if (c.rg.name !== 'colonnade' && c.rg.name !== 'terrace' && !c.rg.arcade && (onRoute(c.x, c.z) || onLane(c.x, c.z) || (c.z > Z0 - 3.4 && c.z < ZP + 0.4 && c.x > RX - RW))) return;
      if (c.rg.name === 'right' && c.x > PORT.x0 - 0.6 && c.z < ZP + PORT.d + 0.6) return;
      const s = sAt(c.z), H = 1.72 * s * c.tall, X = Math.round(XP(c.x, c.z)), foot = Math.round(YP(c.z, c.hb));
      if (foot < 0 || X < -12 || X > SW + 12) return;
      const bb = figBox(H, c.view, c.routine, c.sp), r = [X + bb[0], X + bb[1], foot + bb[2] - (c.hop ? 1 : 0), foot + bb[3]];
      if (hiddenBehind(c, r)) return;
      const e = { r, ft: Math.max(1, Math.round(H * 0.22)), hd: Math.max(1, Math.round(H * 0.32)) };
      if (!P.fits(e)) return;
      P.add(e); c.H = H; c.X = X; c.foot = foot; out.push(c);
    });
    return out;
  }
  /** A candidate wholly hidden by the portico or Castor's temple is left out. */
  function hiddenBehind(c, r) {
    if (c.x > PORT.x0 && c.z > ZP + PORT.d && r[0] >= PX(PORT.x0, ZP) && r[2] >= PY(ZP, PORT.deck)) return true;
    if (c.x < -31 && c.z > 61 && r[1] <= PX(-31, 60) && r[2] >= PY(60, 22)) return true;
    return false;
  }
  function stampCrowd(B, list, frame) {
    for (let i = list.length - 1; i >= 0; i--) { const c = list[i];
      if (c.banner) { vexillum(B, c.x, c.z); continue; }
      const pose = c.routine[(frame + c.ph) % 4], hop = c.hop && pose !== 'down' && (frame + c.ph) % 2 === 0 && c.H > 9 ? 1 : 0;
      const S = figSprite(c.sp, c.H, c.view, pose, false);
      if (c.H > 6 && c.pass !== 7 && c.pass !== 'near') shadowB(B, c.X, c.foot, c.H, c.z);
      stamp(B, S, c.X, c.foot - hop, c.z, c.pass === 'near' ? 0.3 : 0); }
  }
  /** A shadow on the ground from the feet, away from the sun (right, and back into the scene). */
  function shadowB(B, X, foot, H, z) { const n = Math.round(H * 0.42), th = H > 22 ? 2 : 1;
    for (let k = 0; k <= n; k++) for (let j = 0; j < th; j++) B.darken(Math.round(X) + k, Math.round(foot - k * 16 / z) - j, 0.8); }
  function shadowG(g, X, foot, H, z) { const n = Math.round(H * 0.42), th = H > 22 ? 2 : 1; g.fillStyle = 'rgba(52,40,30,0.22)';
    for (let k = 0; k <= n; k++) g.fillRect(Math.round(X) + k, Math.round(foot - k * 16 / z) - th + 1, 1, th); }
  // ── the vexilla along the Sacred Way's left kerb: red, a gilded wreath, gold-fringed, on tall poles ──────────────
  const BANNERS = [47, 57, 68, 81, 112, 131, 153, 178].map(z => ({ banner: true, x: RX - RW - 0.35, z, pass: z >= 95 ? 1 : z >= 54 ? 5 : 9 }));
  function bannerRects(b) { const s = sAt(b.z), X = PX(b.x, b.z), w = Math.max(3, Math.round(1.3 * s));
    return [[X - 1, X + 1, PY(b.z, 7.9), PY(b.z, 0)], [X - (w >> 1) - 1, X - (w >> 1) + w, PY(b.z, 7.3), PY(b.z, 4.8) + 1]]; }
  function vexillum(B, x, z) {
    const s = sAt(z), X = PX(x, z), Yb = PY(z, 0), Yt = PY(z, 7.6), w = Math.max(3, Math.round(1.3 * s)), x0 = X - (w >> 1), Y0 = PY(z, 7.1), Y1 = PY(z, 5.0);
    const H = c => hz(c, z), wood = H([96, 70, 44]), gold = H(M.gold), goldL = H(M.goldL), red = H([188, 40, 36]), redL = H([220, 72, 60]), redD = H([132, 26, 26]);
    B.rect(X, Yt, 1, Yb - Yt, wood); if (s > 9) B.rect(X - 1, Yt, 1, Yb - Yt, H([140, 106, 70]));
    B.rect(x0 - 1, Y0 - 1, w + 2, 1, wood);
    B.rect(X - 1, Yt - 2, 3, 2, gold); B.set(X, Yt - 3, goldL);
    B.rect(x0, Y0, w, Y1 - Y0, red); B.rect(x0, Y0, 1, Y1 - Y0, redL); B.rect(x0 + w - 1, Y0, 1, Y1 - Y0, redD);
    if (w >= 7) for (let c = x0 + 3; c < x0 + w - 2; c += 3) B.rect(c, Y0 + 1, 1, Y1 - Y0 - 1, H([168, 34, 32]));
    B.rect(x0, Y0, w, 1, gold); for (let c = x0; c < x0 + w; c += 2) B.set(c, Y1, gold);
    if (w >= 7) { const cx = X, cy = Math.round((Y0 + Y1) / 2), r = Math.max(1.5, w * 0.24); for (let a = 0; a < 6.283; a += 0.35) B.set(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), a > 3.4 && a < 5.6 ? goldL : gold); }
  }

  // ── the procession: the path it walks (the lane, the bend, the Sacred Way, the foot of the hill, the ramp), all at one pace ─
  const PATH = (() => {
    const pts = [[56, Z0, 0], [RX + 4, Z0, 0]];
    for (let k = 1; k <= 12; k++) { const a = -Math.PI / 2 - k / 12 * Math.PI / 2; pts.push([RX + 4 + 4 * Math.cos(a), Z0 + 4 + 4 * Math.sin(a), 0]); }
    pts.push([RX, ZC - 2, 0], [RX + 3, ZC + 1.5, 0], [-4.5, STAIR.z0, 0], [-4.5, STAIR.z1, STAIR.h], [RAMP[1][0], RAMP[1][1], RAMP[1][2]], [-90, 231, 36], [-120, 233, 36]);
    const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
    return { pts, L, len: L[L.length - 1] };
  })();
  const P_BEND = 56 - (RX + 4), P_ROUTE = P_BEND + Math.PI * 2;      // where the bend starts and ends along the path
  function at(p) {
    const { pts, L } = PATH; let i = 1; while (i < L.length - 1 && L[i] < p) i++;
    const a = pts[i - 1], b = pts[i], u = (p - L[i - 1]) / ((L[i] - L[i - 1]) || 1);
    const dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz) || 1;
    return { x: lerp(a[0], b[0], u), z: lerp(a[1], b[1], u), h: lerp(a[2], b[2], u), dx: dx / n, dz: dz / n };
  }
  const viewOf = q => (Math.abs(q.dx) > 0.7 ? (q.dx < 0 ? 'L' : 'R') : q.dz > 0 ? 'B' : 'F');

  // ── the quadriga, at the lane's own scale (a man 30 px): four white horses, the gilded car, drawn facing right ─────
  const _q = new Map();
  function horseSp(frame, k, near) {
    const key = 'h' + frame + k + (near ? 'n' : ''); if (_q.has(key)) return _q.get(key);
    const D = K.grid(50, 44), coat = mix('#f4f0e8', '#8a8478', k), lo = mix('#cfc8bc', '#6a6458', k), lit = '#fffdf6', mane = mix('#e0d8cc', '#6a6458', k), far = mix('#b4aca0', '#5a5448', k), hoof = '#5a4a3a';
    const o = (c, r) => [c + 1, r + 2];
    const leg = (hx, dx, col) => { D.line(o(hx, 25), o(hx + dx * 0.4, 32), col, 2); D.line(o(hx + dx * 0.4, 32), o(hx + dx, 39), col, 2); D.set(...o(hx + dx, 40), hoof); D.set(...o(hx + dx + 1, 40), hoof); };
    const f = frame ? -1 : 1;
    leg(11, -2 * f, far); leg(29, -3 * f, far);
    D.line(o(8, 17), o(6, 22), mane, 3); D.line(o(6, 22), o(5, 31), mane, 2);
    D.ell(...o(11, 20), 5.5, 6, coat, lo); D.ell(...o(21, 21), 12.5, 6.5, coat, lo); D.ell(...o(31, 20), 5, 6.2, coat, lo);
    D.poly([o(26, 15), o(34, 23), o(40, 13), o(38, 6), o(33, 5)], coat);
    D.poly([o(35, 5), o(38, 3), o(44, 9), o(44, 12), o(40, 12), o(37, 9)], coat);
    D.set(...o(37, 3), coat); D.set(...o(38, 3), lit);
    for (let i = 0; i <= 9; i++) { D.set(...o(35 - i * 0.95, 5 + i * 0.95), mane); D.set(...o(34.4 - i * 0.95, 5.5 + i * 0.95), mane); }
    for (let c = 12; c <= 30; c++) D.set(...o(c, 15), lit);
    for (let r = 8; r <= 20; r++) D.set(...o(39 - (r - 8) * 0.3, r), lit);                       // the chest and throat toward the sun
    leg(14, 2 * f, coat); leg(31, 3 * f, coat);
    D.line(o(31, 12), o(34, 21), '#e0b040', 2); D.line(o(30, 12), o(33, 21), '#a87a24');            // the gilded collar
    for (let i = 0; i < 7; i++) D.set(...o(28 + i * 0.5, 13 + i * 1.2), i % 2 ? '#3a7a34' : '#6aa04a');   // the laurel garland round the neck
    D.line(o(40, 7), o(43, 11), '#e0b040'); D.line(o(37, 9), o(41, 12), '#c8963c');                // the bridle, gilded
    if (k < 0.1) { D.line(o(38, 3), o(37, -2), k ? '#9a2a24' : '#c8302a', 2); D.set(...o(36, -2), k ? '#b83a30' : '#e84a3a'); } else D.line(o(38, 3), o(38, 1), '#9a2a24', 2); D.set(...o(39, 0), '#e0b040');   // the plume
    D.set(...o(40, 8), INK); D.set(...o(43, 11), '#5a4a40');
    if (near) { D.line(o(16, 15), o(26, 15), '#a8302a'); D.line(o(16, 16), o(26, 16), '#e0b040'); for (let c = 17; c <= 25; c += 2) D.set(...o(c, 17), '#e0b040'); }   // the red cloth on his back, its gold fringe
    const cv = D.done(); _q.set(key, cv); return cv;
  }
  /** The triumphal car: a tall rounded front, gilded, a frieze of laurel and a winged Victory on its flank; its wheel. */
  function carSp() {
    if (_q.has('car')) return _q.get('car');
    const D = K.grid(40, 38), g0 = '#d8a840', gL = '#f8dc80', gD = '#9a7228', gDD = '#6a4a1a', red = '#a8302a', ivory = '#f0e6d0';
    D.poly([[4, 19], [27, 19], [27, 29], [5, 29]], g0);                                          // the body, its rim low enough to show him
    D.poly([[25, 13], [29, 12], [33, 14], [34, 29], [26, 29]], g0);                               // the rounded front
    for (let r = 14; r <= 28; r++) { D.set(33, r, gD); D.set(32, r, r < 17 ? gL : g0); D.set(26, r, gD); }
    for (let c = 26; c <= 31; c++) D.set(c, 13, gL);
    for (let c = 4; c <= 27; c++) { D.set(c, 19, gL); D.set(c, 28, gD); }
    for (let c = 5; c <= 33; c++) { D.set(c, 22, red); D.set(c, 23, red); }                          // the red band
    for (let c = 5; c <= 33; c += 2) { D.set(c, 21, '#4a8a3c'); D.set(c + 1, 21, '#6aa04a'); }        // laurel along it
    for (let c = 6; c <= 24; c++) D.set(c, 26, ivory);                                             // an ivory strip
    [[11, 25], [12, 24], [13, 24], [14, 25], [10, 24], [15, 24], [12, 26], [13, 26], [12, 27]].forEach(([c, r]) => D.set(c, r, gDD));   // a winged Victory in relief
    [[29, 16], [30, 15], [30, 17], [29, 18], [31, 19], [28, 15]].forEach(([c, r]) => D.set(c, r, gD));   // an eagle on the front
    const cv = D.done(); _q.set('car', cv); return cv;
  }
  /** The car's wheel, 8 px in radius (half a metre at the lane): dark between its six spokes, so they read; one spoke
   *  painted red, to see it go round; studs where they meet the gilded tyre. ang: how far it has turned (radians), the
   *  way a wheel rolling to the left turns. */
  const WHEEL_R = 8.2;
  function wheel(g, cx, cy, ang) {
    const r = WHEEL_R, dot = (x, y, c) => px(g, Math.round(x), Math.round(y), 1, 1, c);
    g.fillStyle = 'rgba(40,26,14,0.62)'; for (let dy = -7; dy <= 7; dy++) { const w = Math.floor(Math.sqrt(Math.max(0, (r - 1) * (r - 1) - dy * dy))); g.fillRect(cx - w, cy + dy, 2 * w + 1, 1); }
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 - ang; for (let i = 1.4; i <= r - 1.1; i += 0.3) dot(cx + Math.cos(a) * i, cy + Math.sin(a) * i, k === 0 ? '#d8402c' : '#ecc060'); }
    for (let a = 0; a < 6.283; a += 0.03) dot(cx + Math.cos(a) * (r + 0.75), cy + Math.sin(a) * (r + 0.75), INK);
    for (let a = 0; a < 6.283; a += 0.03) { dot(cx + Math.cos(a) * r, cy + Math.sin(a) * r, a > 3.5 && a < 5.3 ? '#f8dc80' : a > 0.4 && a < 2.6 ? '#9a7228' : '#d8a840'); dot(cx + Math.cos(a) * (r - 0.75), cy + Math.sin(a) * (r - 0.75), '#7a5420'); }
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 - ang; dot(cx + Math.cos(a) * (r - 0.75), cy + Math.sin(a) * (r - 0.75), k === 0 ? '#ff6a4a' : '#ffe48a'); }
    px(g, cx - 1, cy - 1, 3, 3, '#e0b040'); px(g, cx - 1, cy - 1, 1, 1, '#fff0a0'); px(g, cx, cy, 1, 1, '#6a4418');
  }
  /** The general: the purple toga worked with gold, the laurel, his face reddened; the slave behind him in plain wool. */
  const GEN = { kind: 'toga', skin: '#c0583e', hair: '#3a2a1e', cloth: '#5e1f60', border: '#e8b848', wreath: '#4a8a3c' };
  const SLAVE = { kind: 'man', skin: '#a87650', hair: '#2a1e16', cloth: '#d8cfba', arms: 'up' };
  function quadriga(g, x, t, step) {
    // x: the horses' noses (scene px) on the lane; they face left. Four abreast: the far one first, each a little higher
    // the far three show their backs, necks and heads over the near one; their heads not quite level, as horses go
    [[3, 4, 0], [2, -4, 1], [1, 8, -1], [0, 0, 0]].forEach(([i, dx, dy]) => { const foot = Math.round(YP(Z0 - 1.05 + i * 0.7, 0)) + dy;
      K.at(g, horseSp((step + (i % 2)) % 2, i * 0.09, i === 0), x + 2 + dx, foot, -1, 46, 42); });
    const cx = x + 70, cfoot = Math.round(YP(Z0, 0));
    px(g, x + 38, cfoot - 15, cx - 18 - (x + 38), 2, '#8a5a28'); px(g, x + 38, cfoot - 16, cx - 18 - (x + 38), 1, '#d8a840');   // the pole to the yoke
    px(g, x + 36, cfoot - 26, 3, 9, '#a87a24'); px(g, x + 36, cfoot - 26, 1, 9, '#f0c850');                                        // the yoke over the middle pair
    const floor = cfoot - 10, gx = cx - 3, sx = cx + 6;
    const slave = Q.person(SLAVE), salute = Math.floor(t / 1700) % 2 === 1;
    const gen = Q.person(Object.assign({}, GEN, { arms: salute ? 'up' : 'forward' }));
    Q.drawPerson(g, slave, sx, floor, -1, 0);
    // the ivory sceptre with its eagle, held upright before him
    px(g, gx - 6, floor - 33, 1, 27, '#f6eedc'); px(g, gx - 5, floor - 33, 1, 27, '#c8bca0');
    px(g, gx - 8, floor - 35, 5, 2, '#e0b040'); px(g, gx - 7, floor - 37, 2, 2, '#f8dc80'); px(g, gx - 9, floor - 36, 1, 1, '#e0b040'); px(g, gx - 4, floor - 36, 1, 1, '#e0b040'); px(g, gx - 8, floor - 37, 1, 1, '#c87830');
    Q.drawPerson(g, gen, gx, floor, -1, 0);
    [[-1, -12], [1, -9], [-2, -6], [0, -15], [2, -13], [-1, -18], [1, -19]].forEach(([dx, dy]) => px(g, gx + dx, floor + dy, 1, 1, '#f0c850'));   // gold stars worked on the purple
    if (salute) { const h = Q.handAt(gen, gx, floor, -1, 0); [[0, -1], [-1, -2], [1, -2], [0, -3], [-1, -1], [1, -4]].forEach(([dx, dy]) => px(g, h[0] + dx, h[1] + dy, 1, 1, (dx + dy) & 1 ? '#6aa04a' : '#3a7a34')); }
    // the golden crown the slave holds over his head, his arm reaching to it
    const sh = Q.handAt(slave, sx, floor, -1, 0), cr = [gx, floor - 25];
    for (let i = 0; i <= 6; i++) px(g, Math.round(sh[0] + (cr[0] + 4 - sh[0]) * i / 6), Math.round(sh[1] + (cr[1] - sh[1]) * i / 6), 1, 1, i < 2 ? '#d8cfba' : '#a87650');
    for (let a = 0; a < 6.283; a += 0.25) px(g, Math.round(cr[0] + Math.cos(a) * 4.4), Math.round(cr[1] + Math.sin(a) * 1.5), 1, 1, a > 3.14 ? '#fff0a0' : '#d8a840');
    px(g, cr[0] - 3, cr[1] - 2, 1, 1, '#e8c050'); px(g, cr[0], cr[1] - 3, 1, 1, '#c8302a'); px(g, cr[0] + 3, cr[1] - 2, 1, 1, '#e8c050');
    K.at(g, carSp(), cx, cfoot + 1, -1, 15, 37);
    wheel(g, cx, cfoot + 1 - 37 + 28, PACE * Math.max(0, t) / 1000 / (WHEEL_R / sAt(Z0)));   // turned by the road covered over its radius
  }
  /** The legion's eagle: gold, its wings raised, a laurel wreath under it, red ribbons; on a pole. (x, top): its foot. */
  function aquila(g, x, top) {
    const E_ = ['l...........l', 'gl.........lg', 'ggl.......lgg', '.ggl.....lgg.', '.gggl...lggg.', '..gggggggggg.', '....ggggg....', '...bgggg.....', '..o.gggg.....', '.....g.g.....'];
    const col = { l: '#fff0a8', g: '#e0b040', b: '#24180f', o: '#c87830' };
    E_.forEach((row, r) => [...row].forEach((ch, c) => { if (col[ch]) px(g, x - 6 + c, top - 10 + r, 1, 1, col[ch]); }));
    for (let a = 0; a < 6.283; a += 0.5) px(g, Math.round(x + Math.cos(a) * 3), Math.round(top + 3 + Math.sin(a) * 3), 1, 1, a > 3.14 ? '#6aa04a' : '#3a7a34');
    px(g, x, top, 1, 38, '#6a4a2a'); px(g, x - 2, top + 1, 1, 6, '#c8302a'); px(g, x + 2, top + 1, 1, 6, '#c8302a');
  }
  /** A standard of the cohorts: discs of gold and silver on the pole, a red flag on a cross-bar, a hand on top. */
  function signum(g, x, top) {
    px(g, x, top, 1, 40, '#6a4a2a'); px(g, x - 1, top - 3, 3, 3, '#e0b040'); px(g, x - 1, top - 5, 1, 2, '#e0b040'); px(g, x + 1, top - 5, 1, 2, '#e0b040');
    [6, 10, 14, 18].forEach((dy, i) => { px(g, x - 2, top + dy, 5, 3, i % 2 ? '#d0d4d4' : '#e0b040'); px(g, x - 1, top + dy, 3, 1, i % 2 ? '#ffffff' : '#fff0a8'); });
    px(g, x - 6, top + 22, 13, 1, '#6a4a2a'); px(g, x - 5, top + 23, 11, 9, '#b8302a'); px(g, x - 5, top + 23, 11, 1, '#e0b040'); px(g, x - 5, top + 31, 11, 1, '#e0b040');
    for (let c = -5; c < 6; c += 2) px(g, x + c, top + 32, 1, 1, '#e0b040');
  }

  // ── the spoils: each thing sized in metres against the men who carry it, painted at its row's scale, cached ──────
  const _ld = new Map();
  /** A sprite painted in metres about the middle of its base (x across, y up): paint gets { R, E, Ln, set, X, Y, sq }. */
  function metreSp(key, s, wM, hM, paint) {
    const sq = Math.max(1, Math.round(s * 2) / 2); key += '@' + sq; if (_ld.has(key)) return _ld.get(key);
    const W = Math.ceil(sq * wM) + 8, H = Math.ceil(sq * hM) + 8, ox = W >> 1, oy = H - 3, G = [];
    const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H && c) G[y * W + x] = C(c); };
    const X = m => ox + m * sq, Y = m => oy - m * sq;
    const R = (x0, y0, x1, y1, c) => { const a = Math.round(X(x0)), b = Math.max(a + 1, Math.round(X(x1))), t = Math.round(Y(y1)), u = Math.max(t + 1, Math.round(Y(y0)));
      for (let y = t; y < u; y++) for (let x = a; x < b; x++) set(x, y, c); };
    const E = (cx, cy, rx, ry, c, cL, cD) => { if (rx * sq < 0.7 || ry * sq < 0.7) { set(X(cx), Y(cy), c); return; }
      for (let y = Math.floor(Y(cy + ry)); y <= Math.ceil(Y(cy - ry)); y++) for (let x = Math.floor(X(cx - rx)); x <= Math.ceil(X(cx + rx)); x++) {
        const mx = (x + 0.5 - ox) / sq, my = (oy - y - 0.5) / sq, u = (mx - cx) / rx, v = (my - cy) / ry; if (u * u + v * v > 1) continue;
        set(x, y, cL && u < -0.45 ? cL : cD && u > 0.45 ? cD : c); } };
    const Ln = (x0, y0, x1, y1, c) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * sq)); for (let i = 0; i <= n; i++) set(X(lerp(x0, x1, i / n)), Y(lerp(y0, y1, i / n)), c); };
    paint({ R, E, Ln, set, X, Y, sq, G, W, H, ox, oy });
    const d = new Uint8ClampedArray(W * H * 4), ink = sq >= 6;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let c = G[y * W + x];
      if (!c && ink && ((x > 0 && G[y * W + x - 1]) || (x < W - 1 && G[y * W + x + 1]) || (y > 0 && G[(y - 1) * W + x]) || (y < H - 1 && G[(y + 1) * W + x]))) c = INKC;
      if (c) { const o = (y * W + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; } }
    const out = { w: W, h: H, ox, oy, d }; _ld.set(key, out); return out;
  }
  const GOLD = [[236, 190, 74], [255, 236, 150], [168, 116, 40]], SILV = [[212, 216, 222], [255, 255, 255], [140, 146, 156]], CLOTH = [150, 34, 38], WOOD = [104, 74, 46];
  const GOD = { id: 'god', kind: 'toga', skin: '#9a7040', hair: '#5a3e22', cloth: '#86603a' };
  /** What each litter carries, its height over the platform (m), and how it is painted. */
  const SPOIL = {
    // the gold and silver plate: a great mixing bowl on a two-stepped stand, an amphora either side, two dishes
    gold: { ht: 0.58, w: 1.2, paint: (P, foe) => { const { R, E } = P;
      R(-0.56, 0, 0.56, 0.09, CLOTH); R(-0.56, 0.07, 0.56, 0.09, GOLD[1]); R(-0.32, 0.09, 0.32, 0.18, CLOTH); R(-0.32, 0.16, 0.32, 0.18, GOLD[1]);
      const amph = (cx, M2) => { R(cx - 0.04, 0.09, cx + 0.04, 0.13, M2[2]); E(cx, 0.28, 0.11, 0.16, M2[0], M2[1], M2[2]); R(cx - 0.035, 0.42, cx + 0.035, 0.5, M2[0]); R(cx - 0.06, 0.5, cx + 0.06, 0.53, M2[1]); R(cx - 0.1, 0.4, cx - 0.07, 0.47, M2[2]); R(cx + 0.07, 0.4, cx + 0.1, 0.47, M2[2]); };
      amph(-0.43, SILV); amph(0.43, GOLD);
      R(-0.07, 0.18, 0.07, 0.22, GOLD[2]); R(-0.035, 0.22, 0.035, 0.27, GOLD[0]);
      for (let y = 0.27; y < 0.52; y += 0.02) { const w = 0.11 + (y - 0.27) * 0.5; R(-w, y, w, y + 0.02, GOLD[0]); R(-w, y, -w + 0.04, y + 0.02, GOLD[1]); R(w - 0.04, y, w, y + 0.02, GOLD[2]); }
      R(-0.25, 0.52, 0.25, 0.56, GOLD[1]); R(-0.17, 0.38, 0.17, 0.42, [196, 64, 50]); R(-0.29, 0.42, -0.25, 0.5, GOLD[2]); R(0.25, 0.42, 0.29, 0.5, GOLD[2]);
      E(-0.2, 0.12, 0.1, 0.03, SILV[0], SILV[1], SILV[2]); E(0.2, 0.12, 0.1, 0.03, SILV[0], SILV[1], SILV[2]); } },
    // the painted panel of the war, a board half again a man's arm wide, framed, on two posts: their city burning by the sea
    panel: { ht: 1.38, w: 1.6, paint: (P) => { const { R, E } = P;
      R(-0.62, 0, -0.57, 0.4, WOOD); R(0.57, 0, 0.62, 0.4, WOOD);
      R(-0.76, 0.36, 0.76, 1.36, GOLD[2]); R(-0.76, 1.32, 0.76, 1.36, GOLD[1]); R(-0.76, 0.36, -0.72, 1.36, GOLD[1]);
      R(-0.69, 0.43, 0.69, 1.29, [128, 176, 222]); R(-0.69, 0.43, 0.69, 0.64, [56, 96, 156]); R(-0.69, 0.6, 0.69, 0.64, [96, 140, 196]);
      R(-0.55, 0.64, 0.15, 0.86, [214, 200, 170]); R(-0.55, 0.86, -0.42, 0.98, [214, 200, 170]); R(0.02, 0.86, 0.15, 0.98, [214, 200, 170]); R(-0.2, 0.64, -0.12, 0.76, [70, 54, 44]);
      R(-0.36, 0.86, -0.04, 1.02, [240, 120, 40]); R(-0.28, 1.0, -0.1, 1.1, [255, 200, 80]); R(-0.4, 1.08, 0.0, 1.24, [96, 90, 96]);
      R(0.3, 0.5, 0.58, 0.56, [92, 60, 40]); R(0.42, 0.56, 0.45, 0.82, [92, 60, 40]); R(0.34, 0.62, 0.52, 0.8, [200, 52, 44]); } },
    // the crowns the cities sent, each a head's width, set out on a three-stepped stand
    crowns: { ht: 0.42, w: 0.9, paint: (P) => { const { R } = P;
      [[0.42, 0, 0.1], [0.28, 0.1, 0.2], [0.14, 0.2, 0.3]].forEach(([w, a, b]) => { R(-w, a, w, b, CLOTH); R(-w, b - 0.02, w, b, GOLD[1]); });
      [[-0.33, 0.1], [0.33, 0.1], [-0.14, 0.2], [0.14, 0.2], [0, 0.3]].forEach(([x, y]) => { R(x - 0.11, y, x + 0.11, y + 0.07, GOLD[0]); R(x - 0.11, y, x - 0.07, y + 0.07, GOLD[1]);
        [-0.09, 0, 0.09].forEach(dx => R(x + dx - 0.02, y + 0.07, x + dx + 0.02, y + 0.11, GOLD[1])); }); } },
    // a god of theirs in bronze, a man's height and more, on his marble base, his spear raised
    statue: { ht: 2.3, w: 0.8, paint: (P) => { const { R, set, X, Y, sq, ox } = P;
      R(-0.27, 0, 0.27, 0.24, [226, 220, 206]); R(-0.27, 0.21, 0.27, 0.24, [246, 242, 232]); R(-0.27, 0, 0.27, 0.03, [168, 160, 150]); R(0.2, 0.03, 0.27, 0.21, [190, 184, 176]);
      const h = Math.round(1.8 * sq), F2 = figSprite(GOD, h, 'F', 'up', false), by = Math.round(Y(0.24)), bx = ox;
      for (let y = 0; y < F2.h; y++) for (let x = 0; x < F2.w; x++) { const o = (y * F2.w + x) * 4; if (F2.d[o + 3]) set(bx - F2.ox + x, by - F2.oy + y, [F2.d[o], F2.d[o + 1], F2.d[o + 2]]); }
      const bw = h < 8 ? 2 : h < 12 ? 3 : Math.max(3, Math.round(h * 0.27)), ax = bx - (bw >> 1) + bw, top = by - h + 1, hy = top - Math.max(1, Math.round(h * 0.12));
      for (let y = hy - Math.round(0.5 * sq); y <= hy + Math.round(0.7 * sq); y++) set(ax, y, [92, 64, 36]);
      set(ax, hy - Math.round(0.5 * sq) - 1, [214, 180, 110]); set(ax, hy - Math.round(0.5 * sq) - 2, [240, 220, 160]); } },
    // ivory: tusks a man's height long, laid across, bound with red cord
    ivory: { ht: 0.4, w: 1.9, paint: (P) => { const { R, E } = P;
      [[0.03, 1, 0], [0.03, -1, 0.06], [0.12, -1, 0], [0.21, 1, 0.03]].forEach(([y0, dir, sh]) => { for (let i = 0; i <= 40; i++) { const u = i / 40, x = (u - 0.5) * 1.7 * dir + sh, th = 0.085 * (1 - u * 0.75), yy = y0 + 0.17 * u * u;
        E(x, yy + th / 2, 0.025, th / 2, u > 0.85 ? [255, 252, 240] : [238, 228, 204], null, [196, 182, 150]); } });
      R(-0.36, 0, -0.32, 0.32, [176, 40, 36]); R(0.32, 0, 0.36, 0.32, [176, 40, 36]); } },
    // their arms on a trophy at a man's height: the post, his crested helmet, his cuirass, two shields, the spears crossed
    trophy: { ht: 2.1, w: 1.3, paint: (P, foe) => { const { R, E, Ln } = P, sd = II.mapHosts.sideOf(foe) || {}, pal = sd.pal || {}, sh = pal.shield ? C(pal.shield) : sd.map || [60, 70, 140], mt = pal.helm ? C(pal.helm) : [200, 170, 90], cr = pal.crestColor ? C(pal.crestColor) : sh;
      R(-0.33, 0.02, -0.3, 2.0, WOOD); R(0.3, 0.02, 0.33, 2.0, WOOD); R(-0.34, 2.0, -0.29, 2.1, [226, 230, 230]); R(0.29, 2.0, 0.34, 2.1, [226, 230, 230]);
      R(-0.035, 0, 0.035, 1.62, WOOD); R(-0.035, 0, -0.01, 1.62, [150, 112, 72]); R(-0.56, 1.32, 0.56, 1.37, WOOD);
      [-0.5, 0.5].forEach(x => { E(x, 1.1, 0.25, 0.25, sh, mixA(sh, [255, 255, 255], 0.35), mul(sh, 0.7)); E(x, 1.1, 0.06, 0.06, GOLD[0]); });
      for (let i = 0; i < 8; i++) R(-0.2 + i * 0.05, 0.7, -0.2 + i * 0.05 + 0.04, 0.87, i % 2 ? mul(mt, 0.8) : [214, 200, 170]);
      R(-0.2, 0.86, 0.2, 1.34, mt); R(-0.2, 0.86, -0.12, 1.34, mixA(mt, [255, 250, 230], 0.4)); R(0.12, 0.86, 0.2, 1.34, mul(mt, 0.72)); R(-0.25, 1.28, 0.25, 1.36, mul(mt, 0.85));
      R(-0.12, 1.42, 0.12, 1.64, mt); R(-0.12, 1.42, -0.06, 1.64, mixA(mt, [255, 250, 230], 0.4)); R(-0.12, 1.42, -0.08, 1.52, mul(mt, 0.7)); R(-0.04, 1.64, 0.04, 1.82, cr); R(-0.14, 1.76, 0.1, 1.82, cr); } },
    // a model of their city taken, little over a metre long: its walls and towers, its gate, the houses, the temple on its height, their flag
    city: { ht: 0.75, w: 1.45, paint: (P, foe) => { const { R } = P, st = [218, 210, 190], stL = [242, 236, 222], stD = [168, 160, 146], fc = (II.mapHosts.sideOf(foe) || {}).map || [60, 70, 140];
      R(-0.7, 0, 0.7, 0.05, WOOD);
      for (let x = -0.46; x < 0.42; x += 0.13) { R(x, 0.28, x + 0.1, 0.37, (Math.round(x * 100) % 2) ? [226, 206, 170] : [214, 194, 160]); R(x, 0.37, x + 0.1, 0.4, [176, 72, 52]); }
      R(-0.15, 0.34, 0.15, 0.4, st); R(-0.12, 0.4, 0.12, 0.52, stL); [-0.08, -0.02, 0.04].forEach(x => R(x, 0.4, x + 0.03, 0.5, stD)); R(-0.15, 0.52, 0.15, 0.56, [176, 72, 52]); R(-0.09, 0.56, 0.09, 0.6, [176, 72, 52]);
      R(0.33, 0.38, 0.35, 0.74, WOOD); R(0.35, 0.6, 0.52, 0.72, fc);
      R(-0.6, 0.05, 0.6, 0.3, st); R(-0.6, 0.27, 0.6, 0.3, stL); for (let x = -0.6; x < 0.58; x += 0.1) R(x, 0.3, x + 0.05, 0.34, st);
      R(-0.07, 0.05, 0.07, 0.19, [70, 54, 44]); R(-0.05, 0.19, 0.05, 0.21, [70, 54, 44]);
      [[-0.68, -0.5], [0.5, 0.68], [-0.31, -0.19], [0.19, 0.31]].forEach(([a, b], i) => { const t = i < 2 ? 0.44 : 0.38; R(a, 0.05, b, t, st); R(a, 0.05, a + 0.03, t, stL); R(b - 0.03, 0.05, b, t, stD); R(a - 0.01, t, b + 0.01, t + 0.03, st); R(a + 0.02, t + 0.03, a + 0.05, t + 0.06, st); R(b - 0.05, t + 0.03, b - 0.02, t + 0.06, st); R((a + b) / 2 - 0.015, t - 0.12, (a + b) / 2 + 0.015, t - 0.07, [70, 54, 44]); }); } },
  };
  function spoilSp(type, s, foe) { const sp = SPOIL[type]; return metreSp(type + foe, s, sp.w + 0.4, sp.ht + 0.4, P => sp.paint(P, foe)); }
  /** The placard carried before the spoils: a whitened board with the names of the peoples conquered, on its pole. */
  function placardSp(s) { return metreSp('placard', s, 1.3, 2.9, P => { const { R } = P;
    R(-0.02, 0.95, 0.02, 1.95, WOOD); R(-0.52, 1.92, 0.52, 2.56, [242, 236, 220]); R(-0.52, 2.52, 0.52, 2.56, [196, 48, 40]); R(-0.52, 1.92, 0.52, 1.96, [196, 48, 40]);
    [2.42, 2.31, 2.2, 2.09].forEach((y, i) => { for (let x = -0.42; x < 0.42; x += 0.09) if ((Math.round(x * 100) + i * 3) % 7) R(x, y, x + 0.06, y + 0.05, [60, 44, 36]); }); }); }
  /** Their standard, carried captive by one of ours: the gilded disc and crescent, their colour hung under it. */
  function captiveStdSp(s, foe) { const fc = (II.mapHosts.sideOf(foe) || {}).map || [60, 70, 140];
    return metreSp('cstd' + foe, s, 0.8, 3.1, P => { const { R, E } = P;
      R(-0.02, 0.95, 0.02, 2.86, WOOD); R(-0.3, 2.42, 0.3, 2.46, WOOD); R(-0.27, 1.98, 0.27, 2.42, fc); R(-0.27, 1.98, -0.23, 2.42, mixA(fc, [255, 255, 255], 0.3));
      for (let x = -0.27; x < 0.27; x += 0.06) R(x, 1.94, x + 0.03, 1.98, GOLD[0]);
      E(0, 2.68, 0.15, 0.15, GOLD[0], GOLD[1], GOLD[2]); E(0, 2.68, 0.08, 0.08, fc); R(-0.13, 2.86, -0.08, 2.92, GOLD[0]); R(0.08, 2.86, 0.13, 2.92, GOLD[0]); R(-0.08, 2.9, 0.08, 2.94, GOLD[0]); }); }
  /** A white bull for the sacrifice, its horns gilded, the red and white bands on it; seen from behind or from the side. */
  function bullSp(s, view) {
    const sq = Math.round(s * 2) / 2, key = 'b' + sq + view; if (_ld.has(key)) return _ld.get(key);
    const W = Math.ceil(sq * 3.6) + 6, H = Math.ceil(sq * 2.4) + 6, ox = W >> 1, oy = H - 2, G = [];
    const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) G[y * W + x] = C(c); };
    const R = (x0, y0, x1, y1, c) => { for (let y = Math.round(oy - y1 * sq); y <= Math.round(oy - y0 * sq); y++) for (let x = Math.round(ox + x0 * sq); x <= Math.round(ox + x1 * sq); x++) set(x, y, c); };
    const wh = [244, 240, 230], whD = [200, 192, 180], gold = [240, 196, 80], red = [190, 50, 44];
    if (view === 'B' || view === 'F') { R(-0.42, 0.55, 0.42, 1.45, wh); R(0.25, 0.55, 0.42, 1.45, whD); R(-0.36, 0, -0.18, 0.6, whD); R(0.18, 0, 0.36, 0.6, whD);
      R(-0.55, 1.5, -0.35, 1.62, gold); R(0.35, 1.5, 0.55, 1.62, gold); R(-0.42, 1.0, 0.42, 1.1, red); if (view === 'B') R(-0.03, 0.6, 0.03, 1.2, whD); }
    else { const d = view === 'L' ? -1 : 1, X = (a, b) => (d > 0 ? [a, b] : [-b, -a]);
      let [a, b] = X(-1.1, 0.9); R(a, 0.55, b, 1.45, wh); R(a, 0.55, b, 0.75, whD);
      [-0.9, -0.6, 0.5, 0.75].forEach(lx => { const [p, q] = X(lx, lx + 0.15); R(p, 0, q, 0.6, whD); });
      [a, b] = X(0.85, 1.25); R(a, 0.9, b, 1.4, wh); [a, b] = X(0.95, 1.2); R(a, 1.4, b, 1.6, gold);
      [a, b] = X(-0.2, 0.1); R(a, 0.55, b, 1.45, red); }
    const d = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = G[y * W + x]; if (c) { const o = (y * W + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; } }
    const out = { w: W, h: H, ox, oy, d }; _ld.set(key, out); return out;
  }
  const SEN = { id: 'sen', kind: 'toga', skin: '#c8946a', hair: '#a8a49c', cloth: '#f0ebdc', stripe: '#7a2a6a' };
  const TUB = { id: 'tub', kind: 'tunic', skin: '#b88358', hair: '#2a1e16', cloth: '#e8e0cc', wreath: true };
  const VIC = { id: 'vic', kind: 'bare', skin: '#c08a60', hair: '#2a1e16', cloth: '#e8dcc0' };
  const LEG = { id: 'leg', kind: 'tunic', skin: '#c08a60', hair: '#3a2a1e', cloth: '#b8302a', wreath: true };
  const BEARERS = [{ id: 'br0', kind: 'tunic', skin: '#c08a60', hair: '#2a1e16', cloth: '#ece4d0', wreath: true }, { id: 'br1', kind: 'tunic', skin: '#b07a52', hair: '#3a2a1e', cloth: '#e4dcc8', wreath: true }];

  // ── the column, head to tail ─────────────────────────────────────────────────────────────────────────────
  const P_Q = 49;                                                  // the horses' noses at t = 0, along the path
  const LIT_STEP = 7.2;                                            // the litters' even step along the way (m)
  function procession(S) {
    const foe = S.foe, lead = Q.leaders(foe).find(l => l.lead).spec, F2 = Q.folkOf(foe), R = rng(57), items = [];
    const folk = kind => { const b = { kind, skin: Q.pick(R, F2.skin), hair: Q.pick(R, F2.hair), cloth: Q.pick(R, F2.tunic) }; return kind === 'woman' ? Object.assign(b, { cloth: Q.pick(R, F2.palla) }, F2.woman(R, F2)) : Object.assign(b, F2.man(R, F2), { kind: b.kind === 'elder' ? 'elder' : 'man', hold: null }); };
    // the lane, by hand: the lictors before the horses, the captives before them, the legion behind
    for (let i = 0; i < 6; i++) items.push({ k: 'lictor', p0: P_Q + 1.9 + i * 1.5 });
    const caps = [Object.assign({}, lead, { hold: null }), folk('man'), folk('woman'), Object.assign(folk('man'), { kind: 'child' }), folk('man'), folk('man')];
    caps.forEach((spec, i) => items.push({ k: 'captive', p0: P_Q + 10.8 + i * 1.35, spec, king: i === 0, front: i === caps.length - 1, lat: 0.4, len: 0.6, ht: 1.85 }));
    items.push({ k: 'quadriga', p0: P_Q });
    for (let r = 0; r < 26; r++) [0, 1].forEach(f => items.push({ k: 'soldier', p0: P_Q - 9.2 - r * 2.0 - f * 1.0, file: f, tier: r % 5 === 0 ? 3 : 2, std: r === 0 && f === 0 ? 'aquila' : r % 6 === 3 && f === 1 ? 'signum' : null }));
    // the Sacred Way and on: the spoils, the captured standards, the bulls, the trumpets, the senate; each set as close
    // behind the one before as it can be without any figure covering more than another's feet
    const ahead = [{ k: 'std', len: 1.8, lat: 0.9, ht: 3.0 }];
    ['city', 'trophy', 'ivory', 'statue', 'crowns', 'panel', 'gold'].forEach(l => ahead.push({ k: 'litter', load: l, len: 2 * LIT.bear + 0.5, lat: Math.max(0.85, SPOIL[l].w / 2), ht: LIT.top + SPOIL[l].ht }));
    ahead.push({ k: 'placard', len: 0.8, lat: 0.6, ht: 2.6 });
    for (let i = 0; i < 4; i++) ahead.push({ k: 'bull', len: 4.4, lat: 0.8, ht: 1.7 });
    for (let i = 0; i < 3; i++) ahead.push({ k: 'tuba', len: 1.4, lat: 0.8, ht: 2.6 });
    for (let i = 0; i < 6; i++) ahead.push({ k: 'senator', len: 1.3, lat: 0.8, ht: 1.8 });
    // their standards just ahead of their king; then the litters one even step apart (more only where the rows recede so
    // far that one would hide the next), so that they go up the Sacred Way as a measured file
    let p = P_Q + 10.8 + 5 * 1.35 + 2.2, prev = null;
    ahead.forEach(it => {
      if (prev) { let gap = it.k === 'litter' && prev.k === 'litter' ? LIT_STEP : (prev.len + it.len) / 2 + 0.6; for (let tries = 0; tries < 300 && clash(prev, it, prev.p0 + gap); tries++) gap += 0.25; p = prev.p0 + gap; }
      it.p0 = p; items.push(it); prev = it;
    });
    return items;
  }
  /** The screen box of an item at path position p: its feet, its top; for the spacing of the column. */
  function boxOf(it, p) {
    const q = at(p), xs = [], ys = [];
    [-1, 1].forEach(a => [-1, 1].forEach(b => { const x = q.x + q.dz * it.lat * a + q.dx * it.len / 2 * b, z = q.z - q.dx * it.lat * a + q.dz * it.len / 2 * b; xs.push(XP(x, z)); ys.push(YP(z, q.h), YP(z, q.h + it.ht)); }));
    return [Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys)];
  }
  /** The screen boxes of an item's parts at path position p: each man, each beast, the load and the poles they carry. */
  function partsOf(it, p) {
    const q = at(p), out = [];
    const man = (a, b, ht, w) => { const x = q.x + q.dz * a + q.dx * b, z = q.z - q.dx * a + q.dz * b, s = sAt(z), X = XP(x, z), Y = YP(z, q.h); out.push([X - w * s / 2 - 1, X + w * s / 2 + 1, Y - ht * s, Y]); };
    if (it.k === 'litter') { [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => man(a * LIT.pole, b * LIT.bear, 1.8, 0.5));
      const z = q.z, s = sAt(z), X = XP(q.x, z), Y = YP(z, q.h + LIT.top), sp = SPOIL[it.load]; out.push([X - sp.w * s / 2 - 1, X + sp.w * s / 2 + 1, Y - sp.ht * s - 1, Y + 1]); }
    else if (it.k === 'std') [[-0.5, 0.45], [0.5, -0.45]].forEach(([a, b]) => man(a, b, 3.0, 0.9));
    else if (it.k === 'placard') man(0, 0, 2.6, 1.1);
    else if (it.k === 'bull') { man(0, 0, 1.7, 1.0); man(0.9, 2.1, 1.8, 0.5); }
    else if (it.k === 'tuba' || it.k === 'senator') { man(-0.5, 0, it.ht, 0.6); man(0.5, 0, it.ht, 0.6); }
    else out.push(boxOf(it, p));
    return out;
  }
  /** Would item b, at pb (ahead of a, so farther), cover any part of a or be covered by it beyond the feet, at any time? */
  function clash(a, b, pb) {
    for (let t = 0; t <= 10.4; t += 0.4) { const A = partsOf(a, a.p0 + PACE * t), B = partsOf(b, pb + PACE * t);
      for (const r of B) { const ft = (r[3] - r[2]) * 0.2; for (const o of A) if (o[0] <= r[1] && r[0] <= o[1] && o[2] <= r[3] - ft && r[2] <= o[3]) return true; } }
    return false;
  }

  // ── a frame: the city and its people (baked, four beats of cheering), the column over it at one pace ─────────────
  function drawProcession(S, g, t) {
    const list = [], dt = PACE * t / 1000, step = Math.floor(t / 230) % 2;
    S.items.forEach(it => { const p = it.p0 + dt; if (p < 0 || p > PATH.len) return; const q = at(p); q.p = p; list.push({ it, q, y: YP(q.z, q.h) + (it.file ? -0.01 : 0) }); });
    list.sort((a, b) => a.y - b.y);
    let archDone = false;
    const archNow = () => { if (!archDone) { g.drawImage(S.archCv, 0, 0); archDone = true; } };
    list.forEach(({ it, q }) => {
      if (q.z < ZA + ARCH.dep * 0.5) archNow();
      drawItem(S, g, it, q, t, step);
    });
    archNow();
  }
  function drawItem(S, g, it, q, t, step) {
    const s = sAt(q.z), view = viewOf(q), X = XP(q.x, q.z), foot = YP(q.z, q.h), walkUp = step ? 1 : 0;
    if (it.k === 'quadriga') { const Xq = Math.round(X); for (let i = 0; i < 4; i++) shadowG(g, Xq + 8 + i * 9, YP(Z0 - 1.05, 0), 30, Z0); shadowG(g, Xq + 66, YP(Z0, 0), 40, Z0); quadriga(g, Xq, t, step); return; }
    if (it.k === 'soldier') {
      const z = Z0 - 1.15 + it.file * 2.3, Xs = Math.round(XP(q.x, z)), fs = Math.round(YP(z, 0)), fr = 'walk' + (((Math.floor(t / 180) + it.file * 2) % 4) + 4) % 4;
      shadowG(g, Xs + 2, fs, 24, z);
      if (it.std === 'aquila') aquila(g, Xs - 6, fs - 54); if (it.std === 'signum') signum(g, Xs - 6, fs - 50);
      Q.soldier(g, S.you, 'heavy', Xs, fs, { tier: it.tier, face: -1, frame: fr });
      return;
    }
    if (it.k === 'lictor' || (it.k === 'captive' && view === 'L')) {
      const P = it.k === 'lictor' ? Q.person({ kind: 'lictor', skin: '#c8946a', hair: '#2a1e16', cloth: '#a8302a', hold: 'fasces', stride: step === 0 }) : Q.person(Object.assign({}, it.spec, { arms: 'forward', stride: step === 0 }));
      const Xr = Math.round(X), fr = Math.round(foot);
      shadowG(g, Xr + 1, fr, 30, Z0);
      Q.drawPerson(g, P, Xr, fr, -1, walkUp);
      if (it.k === 'lictor') { px(g, Xr - 6, fr - 31 - walkUp, 2, 1, '#4a8a3c'); px(g, Xr - 5, fr - 32 - walkUp, 1, 1, '#6aa04a'); }   // the laurel on the fasces
      if (it.k === 'captive') { const h = Q.handAt(P, Xr, fr, -1, walkUp); px(g, h[0] - 1, h[1] - 1, 3, 3, '#5a5a5e'); px(g, h[0], h[1] - 1, 1, 1, '#b8b8bc');
        if (!it.front) { const x1 = Xr - Math.round(1.35 * sAt(Z0)) + 4, y1 = fr - 15, n = h[0] - x1;
          for (let i = 1; i < n; i++) { const yy = Math.round(lerp(h[1], y1, i / n) + Math.sin(i / n * Math.PI) * 2.5); px(g, h[0] - i, yy, 1, 1, i % 2 ? '#6a6a70' : '#c0c0c6'); } } }   // the chain forward to the one ahead
      return;
    }
    if (it.k === 'captive') { const sp = capSpec(it.spec), Hc = 1.72 * s * (it.spec.kind === 'child' ? 0.64 : 1), Sp = figSprite(sp, Hc, view, 'down', step === 0); shadowG(g, X, foot, Hc, q.z); drawSprite(g, Sp, X, foot - walkUp); return; }
    if (it.k === 'litter') { litter(S, g, it, q, s, view, step); return; }
    if (it.k === 'std') { [[-0.5, 0.45], [0.5, -0.45]].map(([a, b]) => { const x = q.x + q.dz * a + q.dx * b, z = q.z - q.dx * a + q.dz * b; return { X: XP(x, z), foot: YP(z, q.h), z }; }).sort((u, v) => v.z - u.z).forEach(m => {
      const ss = sAt(m.z), H = 1.72 * ss, d = view === 'L' ? -1 : 1; shadowG(g, m.X, m.foot, H, m.z);
      drawSprite(g, captiveStdSp(ss, S.foe), m.X + d * Math.round(ss * 0.28), m.foot - walkUp); drawSprite(g, figSprite(LEG, H, view, 'down', step === 0), m.X, m.foot - walkUp); }); return; }
    if (it.k === 'placard') { const H = 1.72 * s; shadowG(g, X, foot, H, q.z); drawSprite(g, placardSp(s), X, foot - walkUp); drawSprite(g, figSprite(BEARERS[0], H, view, 'down', step === 0), X, foot - walkUp); return; }
    if (it.k === 'bull') { const B_ = bullSp(s, view), lead = q.dx * 2.0; drawSprite(g, B_, X, foot);
      const Xv = XP(q.x + q.dx * 2.1 + q.dz * 0.9, q.z + q.dz * 2.1 - q.dx * 0.9), fv = YP(q.z + q.dz * 2.1 - q.dx * 0.9, q.h); drawSprite(g, figSprite(VIC, 1.72 * s, view, 'down', step === 0), Xv, fv); return; }
    if (it.k === 'tuba' || it.k === 'senator') { [-0.5, 0.5].forEach(a => { const x = q.x + q.dz * a, z = q.z - q.dx * a, ss = sAt(z), Xa = Math.round(XP(x, z)), fa = Math.round(YP(z, q.h)), hh = Math.round(1.72 * ss);
      drawSprite(g, figSprite(it.k === 'tuba' ? TUB : SEN, 1.72 * ss, view, 'down', step === 0), Xa, fa);
      if (it.k === 'tuba') { const d = view === 'L' ? -1 : view === 'R' ? 1 : 0, n = Math.max(2, Math.round(ss * 1.3)); for (let i = 0; i < n; i++) px(g, Xa + Math.round(d * i * 0.85), fa - hh + 1 - Math.round(i * (d ? 0.55 : 1)), 1, 1, i > n - 2 ? '#fff0a0' : '#d8a840'); } }); return; }
  }
  function capSpec(sp) {
    const id = 'cap' + JSON.stringify(sp).length + sp.cloth;
    return { id, kind: sp.kind === 'woman' ? 'woman' : sp.kind === 'child' ? 'child' : sp.kind === 'elder' || sp.kind === 'toga' ? 'elder' : 'tunic', skin: sp.skin, hair: sp.hair, cloth: sp.cloth, veil: sp.veil || (sp.hat ? sp.hat[1] : null), legs: sp.legs };
  }
  /** A litter on its four bearers' shoulders: a platform 2 × 1.2 m, red-clothed and gold-edged, on two poles at their
   *  shoulders; its load set square in the middle with its shadow on the cloth; its own shadow on the paving. Every part
   *  is placed in the world and seen from where we stand, along the way it goes; the bearers keep step, and the whole
   *  litter lifts with them. */
  const LIT = { half: 1.0, side: 0.6, pole: 0.55, bear: 1.85, poleH: 1.42, top: 1.54 };
  function litter(S, g, it, q, s, view, step) {
    const bob = step ? 1 : 0;
    const pt = (a, b, h, dx, dz) => { const x = q.x + q.dz * a + q.dx * b + (dx || 0), z = q.z - q.dx * a + q.dz * b + (dz || 0); return [XP(x, z), YP(z, h) - (h > 0 ? bob : 0), z]; };
    fillQuad(g, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => pt(a * LIT.side, b * LIT.half, 0, 0.75, 0.75)), 'rgba(52,40,30,0.2)');   // its shadow, back and right
    const men = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => { const p = pt(a * LIT.pole, b * LIT.bear, 0); return { X: p[0], foot: p[1], z: p[2] }; }).sort((u, v) => v.z - u.z);
    men.forEach(m => shadowG(g, m.X, m.foot, 1.72 * sAt(m.z), m.z));
    const man = (m, k) => drawSprite(g, figSprite(BEARERS[k % 2], 1.72 * sAt(m.z), view, 'down', step === 0), m.X, m.foot - bob);
    man(men[0], 0); man(men[1], 1);
    [-1, 1].forEach(a => { const A = pt(a * LIT.pole, -LIT.bear - 0.3, LIT.poleH), B2 = pt(a * LIT.pole, LIT.bear + 0.3, LIT.poleH), n = Math.ceil(Math.max(Math.abs(B2[0] - A[0]), Math.abs(B2[1] - A[1])));
      for (let i = 0; i <= n; i++) px(g, Math.round(lerp(A[0], B2[0], i / n)), Math.round(lerp(A[1], B2[1], i / n)), 1, s > 12 ? 2 : 1, '#6a4a2a'); });
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => pt(a * LIT.side, b * LIT.half, LIT.top));
    fillQuad(g, c, '#a8302a');
    // the gilded edge and the fringe on the sides that face us, however the litter is turned
    const th = Math.max(1, Math.round(s * 0.12)), area = c.reduce((acc, p, i) => { const q2 = c[(i + 1) % 4]; return acc + p[0] * q2[1] - q2[0] * p[1]; }, 0);
    c.forEach((a, i) => { const b = c[(i + 1) % 4]; if ((area > 0 ? -1 : 1) * (b[0] - a[0]) <= 0) return;
      const n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]))); for (let k = 0; k <= n; k++) { const X = Math.round(lerp(a[0], b[0], k / n)), Y = Math.round(lerp(a[1], b[1], k / n)); px(g, X, Y, 1, th, '#e0b040'); if (k % 2 === 0) px(g, X, Y + th, 1, 1, '#c8963c'); } });
    const ctr = pt(0, 0, LIT.top), ss = sAt(ctr[2]), sp = SPOIL[it.load], half = Math.round(sp.w * ss / 2);
    g.fillStyle = 'rgba(60,14,14,0.4)'; g.fillRect(Math.round(ctr[0]) - Math.round(half * 0.7), Math.round(ctr[1]) - 1, Math.round(half * 1.9), Math.max(1, Math.round(ss * 0.08)) + 1);   // its shadow on the cloth
    drawSprite(g, spoilSp(it.load, ss, S.foe), ctr[0], ctr[1]);
    man(men[2], 2); man(men[3], 3);
  }
  function fillQuad(g, pts, col) {
    g.fillStyle = col; const ys = pts.map(p => p[1]), ya = Math.floor(Math.min(...ys)), yb = Math.ceil(Math.max(...ys));
    for (let y = ya; y <= yb; y++) { const yc = y + 0.5, xs = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) { const x0 = Math.ceil(xs[i] - 0.5), x1 = Math.floor(xs[i + 1] - 0.5); if (x1 >= x0) g.fillRect(x0, y, x1 - x0 + 1, 1); } }
  }

  // ── what moves over it all: the smoke of the sacrifice on the Capitol, the doves, the petals thrown ─────────────────
  const ALTAR = [Math.round(XP(-86, 231)), Math.round(YP(231, 37.2))];
  function smoke(g, t) {
    const n = 44;
    for (let i = n - 1; i >= 0; i--) {
      const u = (((t / 1000) * 0.06 + i / n) % 1 + 1) % 1, x = ALTAR[0] + u * u * 110 + Math.sin(u * 6 + i * 1.7) * (1 + u * 4), y = ALTAR[1] - u * 168, r = 2 + u * 13 + (i % 3);
      g.globalAlpha = 0.5 * Math.pow(1 - u, 1.1) * Math.min(1, u * 10);
      const R = Math.ceil(r);
      for (let dy = -R; dy <= R; dy++) { const w = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy))); if (w <= 0) continue;
        g.fillStyle = dy < -r * 0.2 ? '#f6f4f0' : '#dcdce2'; g.fillRect(Math.round(x - w), Math.round(y + dy), Math.ceil(w * 1.1), 1);
        g.fillStyle = dy < -r * 0.2 ? '#e6e6ea' : '#c4c6d0'; g.fillRect(Math.round(x - w + w * 1.1), Math.round(y + dy), Math.max(1, Math.floor(w * 0.9)), 1); }
    }
    g.globalAlpha = 1;
    const fl = Math.floor(t / 90) % 3; px(g, ALTAR[0] - 1, ALTAR[1] - 2 - fl % 2, 3, 2 + fl % 2, '#ffd060'); px(g, ALTAR[0], ALTAR[1] - 3 - fl, 1, 1, '#fff0a0');
  }
  /** Doves let go over the Forum, wheeling in a loose flock (ambient, on a loop). */
  function doves(g, t) {
    for (let i = 0; i < 16; i++) { const a = (t / 1000) * 0.55 + i * 0.39, rr = 46 + (i % 5) * 9, x = 760 + Math.cos(a) * rr * 1.6 + Math.sin(i * 2.1) * 14, y = 104 + Math.sin(a) * rr * 0.45 + Math.cos(i * 1.3) * 10;
      const flap = Math.floor(t / 110 + i * 1.7) % 2; px(g, Math.round(x), Math.round(y), 2, 1, '#ffffff'); px(g, Math.round(x) - 1, Math.round(y) - (flap ? 1 : 0), 1, 1, '#eef0f4'); px(g, Math.round(x) + 2, Math.round(y) - (flap ? 1 : 0), 1, 1, '#eef0f4'); }
  }
  /** Rose petals thrown from the roofs and the crowd, drifting down at every depth, sized and slowed by it. */
  function petals(S, g, t) {
    if (!S.pet) { const R = rng(88); S.pet = Array.from({ length: 260 }, () => ({ X: R() * SW, z: 30 + Math.pow(R(), 1.6) * 120, y0: R(), ph: R() * 6.28, c: ['#e8607a', '#f4a0b4', '#fbeaec', '#d03048', '#f0c050'][Math.floor(R() * 5)] })); }
    S.pet.forEach(q => { const s = sAt(q.z), top = YP(q.z, 14), bot = YP(q.z, 0), span = bot - top, v = 0.9 * s;
      const y = top + (((q.y0 * span + t / 1000 * v) % span) + span) % span, x = q.X + Math.sin(t / 700 + q.ph) * s * 0.4;
      px(g, Math.round(x), Math.round(y), s > 13 ? 2 : 1, 1, q.c); });
  }

  // ── the scene ───────────────────────────────────────────────────────────────────────────────────────────────
  function build(you, foe) { return { you, foe: foe || 'carthage', cv: canvas(SW, SH) }; }
  async function bake(S) {
    const B = Buf(SW, SH);
    paintSky(B); const R = rng(7); [[150, 74, 160, 34], [560, 42, 230, 36], [880, 96, 180, 28], [400, 132, 110, 14], [640, 190, 150, 12], [760, 196, 120, 9], [90, 186, 120, 10]].forEach(([x, y, w, h]) => cloud(B, x, y, w, h, R));
    paintFarHills(B); paintQuirinal(B); paintPalatine(B); paintGround(B); paintCityRight(B, false); paintCapitol(B); paintCityRight(B, true); paintCityLeft(B); paintAemilia(B);
    const LA = Buf(SW, SH); paintArch(LA); S.archCv = canvas(SW, SH); LA.put(S.archCv.getContext('2d'));
    const LC = Buf(SW, SH); paintCastor(LC);
    const LPB = Buf(SW, SH); paintPorticoBack(LPB);
    const LPF = Buf(SW, SH); paintPorticoFront(LPF);
    S.items = procession(S);
    const people = crowd(S), by = p => people.concat(BANNERS).filter(c => c.pass === p).sort((a, b) => a.z - b.z);
    S.frames = []; S.nearFrames = [];
    for (let f = 0; f < 4; f++) {
      const Fb = B.copy();
      stampCrowd(Fb, by(1), f); Fb.over(LA); stampCrowd(Fb, by(3), f); Fb.over(LC); stampCrowd(Fb, by(5), f); Fb.over(LPB); stampCrowd(Fb, by(7), f); Fb.over(LPF); stampCrowd(Fb, by(9), f);
      const cv = canvas(SW, SH); Fb.put(cv.getContext('2d')); S.frames.push(cv);
      const Nb = Buf(SW, SH); stampCrowd(Nb, by('near'), f); const nc = canvas(SW, SH); Nb.put(nc.getContext('2d')); S.nearFrames.push(nc);
    }
    const L = canvas(SW, SH), lg = L.getContext('2d');
    const sun = lg.createRadialGradient(80, -60, 20, 80, -60, 900); sun.addColorStop(0, 'rgba(255,236,190,0.16)'); sun.addColorStop(0.5, 'rgba(255,226,170,0.06)'); sun.addColorStop(1, 'rgba(255,220,160,0)');
    lg.fillStyle = sun; lg.fillRect(0, 0, SW, SH);
    const vig = lg.createRadialGradient(SW * 0.46, SH * 0.5, 280, SW * 0.46, SH * 0.5, 680); vig.addColorStop(0, 'rgba(40,30,40,0)'); vig.addColorStop(1, 'rgba(40,30,50,0.32)');
    lg.fillStyle = vig; lg.fillRect(0, 0, SW, SH); S.light = L;
  }
  function draw(S, t) {
    const g = S.cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
    const f = ((Math.floor(t / 190) % 4) + 4) % 4;
    g.drawImage(S.frames[f], 0, 0);
    smoke(g, t);
    drawProcession(S, g, Math.max(0, t));
    g.drawImage(S.nearFrames[f], 0, 0);
    doves(g, t); petals(S, g, t);
    g.drawImage(S.light, 0, 0);
    return S.cv;
  }
  const shotAt = t => (t < TL.cut1 ? 1 : t < TL.cut2 ? 2 : 3);
  function camera(S, t, cw, ch) {
    const shot = shotAt(t), floorK = Math.max(cw / SW, ch / SH), k = Math.max(Math.ceil(floorK), Math.round(cw / SHOT_W[shot]));
    const vw = cw / k, vh = ch / k; let x, y;
    if (shot === 1) { x = 642 - vw / 2; y = 464 - vh / 2; }                           // the triumphator, the slave, the white horses
    else if (shot === 2) { x = 284 - vw / 2; y = Math.min(428 - vh / 2, 497 - vh); }  // the spoils going up the Sacred Way, their captives in chains, feet and all
    else { x = vw >= 900 ? (SW - vw) / 2 : 168; y = vh >= 470 ? (SH - vh) / 2 : vh >= 400 ? 88 : 80; }   // Rome: the Capitol, the arch, the column winding to it
    x = Math.max(0, Math.min(SW - vw, x)); y = Math.max(0, Math.min(SH - vh, y));
    return { shot, k, x: Math.round(x * k), y: Math.round(y * k) };
  }
  II.cutsceneWon = Object.assign(II.cutsceneWon || {}, {
    rome: { SW, SH, TL, build, bake, draw, camera, latin: 'Io Triumphe',
      s1: () => 'The general rides in triumph up the Sacred Way.', s2: () => 'Before him go the spoils, and the kings he has beaten, in chains.' },
  });
})();
