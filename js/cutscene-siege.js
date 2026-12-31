// cutscene-siege.js — Cutscenes v2: Siege begun, the camp and the works out of bowshot of their town.
// Ported from docs/mockups/cutscenes-v2/mock-siege.js (the mock-up, kept as the record); played by js/cutscene.js,
// which loads this file on first need. Edit here from now on.
(function () {
  'use strict';
  const Q = II.cutsceneKit, { canvas, px, rng, shade } = Q;
  const SW = 1000, SH = 562, HZ = 84, N = 3, VPX = SW / 2, FOCAL = 866;   // the scene; its horizon; the town shrunk by N; the lens
  const TL = { cut1: 3000, cut2: 6000, end: 10200, close: 10300, loop: 11500, haul: [300, 9800] };
  const SHOT_W = { 1: 480, 2: 480, 3: 1000 };                    // each shot's width in scene px, at a whole-number zoom
  const WORDS = {
    title: n => 'The Siege of ' + n.town,
    s1: n => n.Y + (n.many ? ' come' : ' comes') + ' before ' + n.town + '. The general rides out to look at its walls.',
    s2: n => 'Out of bowshot, the towers, the engines and the ladders go up.',
    s3: n => 'The camp is dug in and the works rise: ' + n.town + ' is under siege.',
  };
  const TENTS = { rome: ['ridge', '#a88a5a'], carthage: ['ridge', '#d8ccae'], gaul: ['ridge', '#8a6a48'], egypt: ['ridge', '#e4dcc4'],
    macedon: ['ridge', '#d8d0b8'], parthia: ['round', '#b84a3a'], pontic: ['round', '#c8b890'] };
  const tentOf = fid => TENTS[fid] || TENTS[Q.SET(fid).like] || TENTS.gaul;
  const WOOD = ['#d8c098', '#b89868', '#8a6a44', '#5e4026'], INK = '#241a10', ROPE = '#d8c8a0';
  const WOODS = ['#c09060', '#a87848', '#8a6038', '#5e4026'];     // a timber's faces: lit, top, toward us, shaded
  /** A colour warmed by the low sun (a: 0–1). */
  const warm = (c, a) => { const n = parseInt(c.slice(1), 16), m = (v, w) => Math.round(v + (w - v) * a); return '#' + [m(n >> 16, 255), m((n >> 8) & 255, 196), m(n & 255, 120)].map(v => v.toString(16).padStart(2, '0')).join(''); };

  // ── their town, far off ─────────────────────────────────────────────────────────────────────────────────────
  function townOf(fid) {
    const Nd = typeof NODES !== 'undefined' ? NODES : [], seat = factionCapitalRegion(fid), own = seat && Nd.find(n => n.id === seat.id);
    return own || seat || Nd.find(n => n.owner === fid && n.capital) || Nd.find(n => n.owner === fid) || null;
  }
  function farTown(them, node) {
    const W = SW * N, H = SH, cam = II.siegeScene.build({ width: W, height: H, town: II.siegeScene.townOf(them), flag: them, seed: 11,
      lvl: Math.max(1, Math.min(3, (node && node.fort) || 1)), land: II.siegeScene.landOf(node), atmo: { season: 'Summer', weather: 'clear', light: 'dusk' },
      works: 'none', stage: 'before', near: 1000 }, 'one');
    const big = canvas(W, H);
    II.siegeScene.draw(big.getContext('2d'), cam, 0);
    const cut = cam.WY + 24, src = big.getContext('2d').getImageData(0, 0, W, cut).data, w = Math.floor(W / N), h = Math.floor(cut / N), img = new ImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = ((y * N + j) * W + x * N + i) * 4, al = src[k + 3]; r += src[k] * al; g += src[k + 1] * al; b += src[k + 2] * al; a += al; }
      if (a < 255 * N * N * 0.5) continue;
      const o = (y * w + x) * 4; img.data[o] = r / a; img.data[o + 1] = g / a; img.data[o + 2] = b / a; img.data[o + 3] = 255;
    }
    const cv = canvas(w, h); cv.getContext('2d').putImageData(img, 0, 0);
    const top = Math.round(HZ - cam.HZ / N), foot = top + cam.WY / N;
    return { cv, top, foot, pxm: II.siegeScene.PX / N };
  }

  // ── the field's perspective: px a metre at a row; a point carried L metres deeper toward the vanishing point ─────
  let K = 0.04;                                                  // px a metre across, a row below the horizon (set by the town)
  const pxm = y => K * (y - HZ);
  const deeper = (p, yGround, L) => { const Z = FOCAL / K / (yGround - HZ), c = Z / (Z + L); return [VPX + (p[0] - VPX) * c, HZ + (p[1] - HZ) * c]; };
  /** A convex polygon, filled by pixel centres (crisp). */
  function poly(g, pts, col) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    g.fillStyle = col;
    for (let r = Math.floor(Math.min(...ys)); r <= Math.ceil(Math.max(...ys)); r++) {
      let lo = Infinity, hi = -Infinity;
      for (let c = Math.floor(Math.min(...xs)); c <= Math.ceil(Math.max(...xs)); c++) {
        let pos = 0, neg = 0;
        for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], cr = (b[0] - a[0]) * (r + 0.5 - a[1]) - (b[1] - a[1]) * (c + 0.5 - a[0]); if (cr > 1e-6) pos++; else if (cr < -1e-6) neg++; }
        if (!pos || !neg) { lo = Math.min(lo, c); hi = Math.max(hi, c); }
      }
      if (hi >= lo) g.fillRect(lo, r, hi - lo + 1, 1);
    }
  }
  function line(g, a, b, col) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])))); for (let i = 0; i <= n; i++) px(g, Math.round(a[0] + (b[0] - a[0]) * i / n), Math.round(a[1] + (b[1] - a[1]) * i / n), 1, 1, col); }
  /** The low sun's shadow of a footprint (ground points), laid toward us and to the left. */
  function hull(P) {                                            // the convex hull of points (monotone chain)
    const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    p.forEach(q => { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); });
    p.slice().reverse().forEach(q => { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); });
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function shadowOf(g, pts, len) { poly(g, hull(pts.concat(pts.map(p => [p[0] - len, p[1] + len * 0.3]))), 'rgba(24,16,10,0.26)'); }
  const manShadow = (g, x, y) => { px(g, x - 9, y + 1, 10, 1, 'rgba(24,16,10,0.26)'); px(g, x - 4, y, 7, 1, 'rgba(24,16,10,0.3)'); };

  // ── what stands on the field ────────────────────────────────────────────────────────────────────────────────
  function stake(g, x, y) { const s = pxm(y), h = 1.5 * s, w = Math.max(1, Math.round(0.14 * s)); px(g, x, Math.round(y - h), w, Math.round(h), '#8a6a44'); px(g, x + w - 1, Math.round(y - h), 1, Math.round(h), warm('#b89868', 0.3)); }
  /** A tent seen as it stands: its gable toward us (in shade, the sun being ahead), its ridge running deep toward the
   *  vanishing point, the roof's slopes (the one toward the sun warm and bright, the other dark), the door open, the
   *  edges inked; a ridge tent, or a round pavilion. */
  function tent(g, x, y, kind, col, big) {
    const s = pxm(y), W = (big ? 2.2 : 1.6) * s, H = (big ? 2.8 : 2.1) * s, L = big ? 4.6 : 3.6;
    const eL = [x - W, y], eR = [x + W, y], ap = [x, y - H], b = p => deeper(p, y, L), eLb = b(eL), eRb = b(eR), apb = b(ap);
    const lit = warm(shade(col, 1.06), 0.32), dark = shade(col, 0.56), front = shade(col, 0.74);
    if (kind === 'round') {
      shadowOf(g, [[x - W, y], [x + W, y]], H * 0.9);
      const e = W * 0.42;                                         // its round foot, foreshortened
      for (let r = 0; r <= H + e; r++) {
        const yy = Math.round(y - H + r), wr = r <= H ? W * (r / H) : W * Math.sqrt(Math.max(0, 1 - ((r - H) / e) ** 2));
        for (let c = Math.round(x - wr); c <= Math.round(x + wr); c++) { const u = (c - x) / Math.max(1, wr); px(g, c, yy - Math.round(r > H ? 0 : 0), 1, 1, u > 0.25 ? lit : u < -0.45 ? dark : front); }
        px(g, Math.round(x - wr) - 1, yy, 1, 1, INK); px(g, Math.round(x + wr) + 1, yy, 1, 1, INK);
      }
      px(g, Math.round(x), Math.round(y - H - 0.6 * s), 1, Math.round(0.6 * s), INK); px(g, Math.round(x) + 1, Math.round(y - H - 0.6 * s), Math.round(0.5 * s), Math.round(0.3 * s), lit);
      px(g, Math.round(x - 0.3 * s), Math.round(y - 0.9 * s + e * 0.6), Math.round(0.6 * s), Math.round(0.9 * s), '#2a1e14');
      return;
    }
    shadowOf(g, [eL, eR, eRb, eLb], H * 0.9);
    poly(g, [ap, eL, eLb, apb], dark); poly(g, [ap, eR, eRb, apb], lit);
    poly(g, [ap, eL, eR], front);
    poly(g, [[x - 0.32 * s, y], [x, y - H * 0.62], [x + 0.32 * s, y]], '#2a1e14');           // the door, open
    line(g, ap, eL, INK); line(g, ap, eR, warm(lit, 0.4)); line(g, eL, eR, INK); line(g, ap, apb, warm(lit, 0.5));
    line(g, eL, eLb, INK); line(g, eR, eRb, INK); line(g, apb, eRb, shade(lit, 0.8));
    [[eL, -1], [eR, 1]].forEach(([e, sd]) => { const peg = [e[0] + sd * 0.5 * s, e[1] + 0.15 * s]; line(g, [e[0] + (ap[0] - e[0]) * 0.35, e[1] + (ap[1] - e[1]) * 0.35], peg, 'rgba(70,56,40,0.8)'); });
  }
  function fire(g, x, y, t, seed) {
    for (let a = 0; a < 8; a++) px(g, Math.round(x + Math.cos(a * 0.785) * 5), Math.round(y + Math.sin(a * 0.785) * 2), 2, 1, '#6a6458');
    Q.flames(g, x, y - 1, t, true);
    for (let i = 0; i < 6; i++) {
      const age = ((t / 2400 + i / 6 + seed) % 1), r = 1 + Math.round(age * 4), sx = Math.round(x - age * 18 + Math.sin(age * 5 + i) * 2), sy = Math.round(y - 8 - age * 60);
      for (let j = -r; j <= r; j++) { const half = Math.floor(Math.sqrt(r * r - j * j)); px(g, sx - half, sy + j, half * 2 + 1, 1, 'rgba(120,112,104,' + ((1 - age) * 0.3).toFixed(3) + ')'); }
    }
  }
  /** A timber box seen as it stands: its face toward us, its right side running deep (x left of the vanishing point)
   *  or its left (x right of it), its top; the faces shaded by the sun. */
  function block(g, x0, x1, y, h, d, cols) {
    const s = pxm(y), A = [x0, y], B = [x1, y], At = [x0, y - h * s], Bt = [x1, y - h * s], side = x0 > VPX ? [A, At] : [B, Bt];
    const sb = side.map(p => deeper(p, y, d));
    poly(g, [side[0], side[1], sb[1], sb[0]], x0 > VPX ? cols[3] : cols[0]);
    poly(g, [At, Bt, deeper(Bt, y, d), deeper(At, y, d)], cols[1]);
    poly(g, [A, B, Bt, At], cols[2]);
    [[A, B], [A, At], [B, Bt], [At, Bt], [side[1], sb[1]], [sb[0], sb[1]], [At, deeper(At, y, d)], [deeper(At, y, d), deeper(Bt, y, d)]].forEach(([p, q]) => line(g, p, q, INK));
  }
  /** The siege tower going up: its lower storeys planked and hung with hides (the face toward us in shade, the side
   *  toward the sun lit), the bare frame of the upper ones (posts and their deep twins, beams, a brace), wheels, a jib
   *  with its pulley; the beam on its rope going up its side (lift 0–1, once); the rope down to the haulers. */
  function tower(g, x, y, lift, rope) {
    const s = pxm(y), W = 2 * s, D = 4, clad = 3.4 * s, H = 9 * s, post = Math.max(2, Math.round(0.2 * s));
    shadowOf(g, [[x - W, y], [x + W, y], deeper([x + W, y], y, D), deeper([x - W, y], y, D)], H * 0.55);
    // the bare frame first, its deep posts behind, then the near ones
    [[x - W, 0], [x + W - post, 0]].forEach(([px0]) => { const b0 = deeper([px0, y - clad], y, D), b1 = deeper([px0, y - H], y, D); px(g, Math.round(b0[0]), Math.round(b1[1]), post, Math.round(b0[1] - b1[1]), '#5e4026'); });
    block(g, x - W, x + W, y, 3.4, D, [warm('#a87848', 0.35), warm('#b08858', 0.2), '#6a4a2c', '#4a321c']);
    poly(g, [[x - W + 0.25 * s, y - clad + 0.25 * s], [x + W - 0.25 * s, y - clad + 0.25 * s], [x + W - 0.25 * s, y - clad + 1.7 * s], [x - W + 0.25 * s, y - clad + 1.7 * s]], '#8a7050');   // the hides
    for (let j = 0.5 * s; j < clad; j += 0.5 * s) line(g, [x - W, y - j], [x + W, y - j], '#5a3c22');
    [-1, 1].forEach(sd => { const cx = x + sd * (W - 0.7 * s); poly(g, [[cx - 0.5 * s, y], [cx + 0.5 * s, y], [cx + 0.5 * s, y - s], [cx - 0.5 * s, y - s]], '#3a2614'); px(g, Math.round(cx) - 1, Math.round(y - 0.55 * s), 2, 2, '#8a6a44'); });
    [-W, -W / 3, W / 3 - post, W - post].forEach(dx => { px(g, Math.round(x + dx), Math.round(y - H), post, Math.round(H - clad), '#6a4a2c'); px(g, Math.round(x + dx + post - 1), Math.round(y - H), 1, Math.round(H - clad), warm('#8a6038', 0.5)); });
    for (let j = clad + 1.8 * s; j < H + 1; j += 1.8 * s) { const a = [x - W, y - j], b = [x + W, y - j]; line(g, a, deeper(a, y, D), '#5e4026'); line(g, b, deeper(b, y, D), warm('#8a6038', 0.4)); px(g, Math.round(x - W), Math.round(y - j), Math.round(2 * W), post, '#7a5634'); px(g, Math.round(x - W), Math.round(y - j), Math.round(2 * W), 1, warm('#a87848', 0.45)); }
    line(g, [x - W, y - clad], [x + W, y - H], '#5e4026');
    const top = [x + W + 0.9 * s, y - H - 0.4 * s];
    px(g, Math.round(x + W - post), Math.round(y - H - 0.5 * s), Math.round(1.4 * s), post, '#6a4a2c'); px(g, Math.round(top[0]) - 2, Math.round(top[1]) - 1, 4, 4, '#3a2614');
    const by = y - clad * 0.6 - lift * (H - clad * 0.6 - 0.9 * s);
    line(g, [top[0], top[1] + 2], [top[0], by], ROPE);
    poly(g, [[x + W - 1.4 * s, by], [x + W + 1.8 * s, by], [x + W + 1.8 * s, by + 0.3 * s], [x + W - 1.4 * s, by + 0.3 * s]], '#8a6038'); line(g, [x + W - 1.4 * s, by], [x + W + 1.8 * s, by], warm('#b08858', 0.5));
    if (rope) line(g, top, rope, ROPE);
  }
  /** A ladder being made, lying on its trestles and running deep toward the vanishing point: two rails, a rung every
   *  0.4 m (closer and shorter as they go), the trestles' legs; rungs past `done` not in yet. */
  /** A ladder being made, lying on its trestles at a slant across the ground (ang: its line against the across,
   *  rising to the right): two rails, a rung every 0.4 m (closer and shorter as they go deeper), the trestles' legs;
   *  rungs past `done` not in yet. */
  function ladderLying(g, x, y, len, ang, done) {
    const s = pxm(y), ca = Math.cos(ang), sa = Math.sin(ang), P = (u, side, h) => deeper([x + (u * ca - side * sa) * s, y - h * s], y, u * sa + side * ca);
    [0.8, len - 0.9].forEach(u => [-1, 1].forEach(sd => line(g, P(u, sd * 0.42, 0.7), P(u, sd * 0.5, 0), '#5e4026')));
    shadowOf(g, [P(0, -0.3, 0), P(len, -0.3, 0), P(len, 0.3, 0), P(0, 0.3, 0)], 0.5 * s);
    line(g, P(0, 0.28, 0.7), P(len, 0.28, 0.7), '#6a4a2c');
    for (let u = 0.3; u < Math.min(len, done); u += 0.4) line(g, P(u, -0.28, 0.72), P(u, 0.28, 0.72), warm('#b89868', 0.3));
    line(g, P(0, -0.28, 0.7), P(len, -0.28, 0.7), '#7a5634'); line(g, P(0, -0.28, 0.76), P(len, -0.28, 0.76), warm('#a87848', 0.45));
    [[0, 0.28], [0, -0.28], [len, 0.28], [len, -0.28]].forEach(([u, sd]) => px(g, Math.round(P(u, sd, 0.7)[0]), Math.round(P(u, sd, 0.7)[1]), 1, 2, '#4a3018'));
  }
  /** Finished ladders on their rack: two posts and a crossbar a metre behind; the ladders' feet toward us, their tops
   *  leaning back onto the bar, rungs across. */
  function ladderRack(g, x, y) {
    const s = pxm(y), hgt = 4 * s, bar = p => deeper(p, y, 1.1);
    [-1.9, 1.9].forEach(dx => { const b = bar([x + dx * s, y]), t = bar([x + dx * s, y - hgt]); px(g, Math.round(b[0]), Math.round(t[1]), 2, Math.round(b[1] - t[1]), '#5e4026'); });
    const bl = bar([x - 2.1 * s, y - hgt]), br = bar([x + 2.1 * s, y - hgt]); px(g, Math.round(bl[0]), Math.round(bl[1]), Math.round(br[0] - bl[0]), 2, '#6a4a2c');
    [-1.2, 0, 1.2].forEach(dx => {
      const fL = [x + (dx - 0.27) * s, y], fR = [x + (dx + 0.27) * s, y], tL = bar([x + (dx - 0.27) * s, y - hgt + 0.2 * s]), tR = bar([x + (dx + 0.27) * s, y - hgt + 0.2 * s]);
      line(g, fL, tL, '#7a5634'); line(g, fR, tR, warm('#a87848', 0.4));
      for (let k = 0.08; k < 1; k += 0.09) line(g, [fL[0] + (tL[0] - fL[0]) * k, fL[1] + (tL[1] - fL[1]) * k], [fR[0] + (tR[0] - fR[0]) * k, fR[1] + (tR[1] - fR[1]) * k], '#9a7448');
    });
    shadowOf(g, [[x - 2 * s, y], [x + 2 * s, y]], 1.4 * s);
  }
  /** An onager being framed from its parts, side on as the storm draws them: its two base beams (the far one first),
   *  the skein of twisted rope between them, the uprights of its frame (near and far) and the cap across their tops,
   *  the arm just set in its skein, its sling hanging empty, a coil of rope. */
  function onagerFrame(g, x, y) {
    const s = pxm(y), at = (dx, dep, h) => deeper([x + dx * s, y - h * s], y, dep), cols = [warm('#a87848', 0.35), warm('#b08858', 0.3), '#6a4a2c', '#4a321c'];
    const box = (dx0, dx1, dep, h, d) => { const a = at(dx0, dep, 0), b = at(dx1, dep, 0); block(g, a[0], b[0], a[1], h, d, cols); };
    shadowOf(g, [at(-2, 0, 0), at(2, 0, 0), at(2, 1.3, 0), at(-2, 1.3, 0)], 1.3 * s);
    box(-2, 2, 1.0, 0.45, 0.3);                                  // the far beam
    [-1.4, 0.2, 1.4].forEach(dx => line(g, at(dx, 0.3, 0.3), at(dx, 1.0, 0.3), '#5e4026'));   // its cross-pieces
    box(0.35, 0.6, 1.05, 2.3, 0.22);                             // the far upright
    const k0 = at(0.5, 0.3, 0.42), k1 = at(0.5, 1.0, 0.42);      // the skein, twisted rope from beam to beam
    for (let i = -1; i <= 1; i++) line(g, [k0[0], k0[1] + i], [k1[0], k1[1] + i], i ? '#a89470' : '#d8c8a0');
    for (let u = 0.1; u < 1; u += 0.2) px(g, Math.round(k0[0] + (k1[0] - k0[0]) * u), Math.round(k0[1] + (k1[1] - k0[1]) * u) - 1, 1, 3, '#7a6a4a');
    box(-2, 2, 0, 0.45, 0.3);                                    // the near beam
    box(0.35, 0.6, -0.05, 2.3, 0.22);                            // the near upright
    poly(g, [at(0.25, -0.05, 2.3), at(0.7, -0.05, 2.3), at(0.7, 1.3, 2.3), at(0.25, 1.3, 2.3)], cols[1]);   // the cap across them
    line(g, at(0.25, -0.05, 2.3), at(0.7, -0.05, 2.3), INK); line(g, at(0.25, -0.05, 2.3), at(0.25, 1.3, 2.3), INK);
    const a0 = at(0.5, 0.65, 0.45), a1 = at(-1.9, 0.65, 1.35);    // the arm, just set in its skein, back at rest as the storm's onagers carry it
    for (let i = -1; i <= 1; i++) line(g, [a0[0], a0[1] + i], [a1[0], a1[1] + i], i < 0 ? warm('#a87848', 0.45) : i ? '#4a321c' : '#7a5634');
    line(g, a1, [a1[0] - 1, a1[1] + 0.7 * s], ROPE); px(g, Math.round(a1[0]) - 3, Math.round(a1[1] + 0.7 * s), 5, 2, '#6a5236');   // its sling, empty
    for (let k = 0; k < 3; k++) px(g, Math.round(at(2.4, -0.4, 0)[0]) - 3 + k, Math.round(at(2.4, -0.4, 0)[1]) - 2 - k, 7 - 2 * k, 1, k % 2 ? '#c8b48a' : '#a89470');   // a coil of rope
  }
  function mallet(g, hand, face, down) {
    const head = down ? [hand[0] + face * 5, hand[1] + 3] : [hand[0] - face * 2, hand[1] - 7];
    line(g, hand, head, '#6a4a2a');
    px(g, head[0] - 2, head[1] - 1, 4, 3, '#4a3018'); px(g, head[0] - 2, head[1] - 1, 4, 1, warm('#8a6038', 0.4));
  }

  // ── the scene for a people and a town ───────────────────────────────────────────────────────────────────────
  function build(you, them, townId) {      // townId: the town besieged (else their capital)
    const Nd = typeof NODES !== 'undefined' ? NODES : [], node = (townId && Nd.find(n => n.id === townId)) || townOf(them), far = farTown(them, node), k = far.pxm / (far.foot - HZ);
    const ground = II.terrain.themeOf(II.terrain.of(node).cover);
    const opts = { width: SW, height: SH, terrainType: ground === 'med' ? 'plain' : ground, sceneTerrain: ground, season: 'Summer', light: 'dusk', seed: 13,
      horizonY: HZ, fieldTop: HZ + 10, fieldBottom: SH - 10, keepOut: [{ x0: 0, y0: Math.round(far.foot) - 4, x1: SW, y1: SH }] };
    const R = rng(37), F = Q.folkOf(you), work = () => Object.assign({ kind: 'man', skin: Q.pick(R, F.skin), hair: Q.pick(R, F.hair), cloth: Q.pick(R, F.tunic) }, F.man(R, F), { hold: null });
    const roster = Q.unitsOf(you).foot, rank = (x0, y, n, gap) => Array.from({ length: n }, (_, i) => Object.assign({ x: x0 + i * gap, y }, Q.weighted(R, roster)));
    return { you, them, opts, far, k, town: node ? node.name : Q.nameIn(them, true), tent: tentOf(you),
      work: Array.from({ length: 9 }, work), ranks: rank(520, 413, 6, 22).concat(rank(905, 415, 4, 22)), cv: canvas(SW, SH),
      wl: II.scene.weatherLook('clear', 'none') };
  }
  async function bake(S) {
    K = S.k;
    II.scene.prebake(S.opts);
    await II.cutsceneKit.frame();            // a frame for the card to paint; the backdrop is drawn below, at once
    const bg = canvas(SW, SH), g = bg.getContext('2d');
    g.imageSmoothingEnabled = false;
    II.scene.drawBackdrop(g, S.opts);
    g.drawImage(S.far.cv, 0, S.far.top);
    for (let x = -2; x < SW; x += 6) stake(g, x, 372);                                 // the stake line, before the camp, facing the town
    S.bg = bg;
  }

  function draw(S, t) {
    K = S.k;
    const g = S.cv.getContext('2d'), wide = t >= TL.cut2, A = II.siegeArt;
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
    g.drawImage(S.bg, 0, 0);
    const items = [], at = (y, fn) => items.push({ y, fn }), glows = [];
    const man = (spec, x, y, face, o) => at(y, () => { manShadow(g, x, y); Q.drawPerson(g, Q.person(Object.assign({}, spec, o)), x, y, face, 0); });
    const sol = (u, x, y, face, o) => at(y, () => Q.soldier(g, S.you, u.cls, x, y, Object.assign({ tier: u.tier, look: u.look, face }, o)));
    const engine = (sp, x, y) => at(y, () => { shadowOf(g, [[x - 2, y], [x + 60, y]], 16); g.drawImage(sp.cv, Math.round(x + sp.ox), Math.round(y + sp.oy)); });
    // the camp: far tents, the engines before them (the storm's own, finished), the general under his standard, the
    // ranks; near tents; fires
    [[40, 388], [112, 384], [186, 389], [262, 384], [338, 388], [560, 384], [636, 389], [712, 384], [790, 388], [866, 384], [944, 389]]
      .forEach(([x, y]) => at(y, () => tent(g, x, y, S.tent[0], S.tent[1])));
    engine(A.catapult(true), 70, 404); engine(A.ballista(true), 262, 406); engine(A.ballista(true), 724, 406); engine(A.catapult(true), 800, 404);
    sol({ cls: 'cav', tier: 3, look: 'general' }, 448, 407, 1, {});
    sol({ cls: 'heavy', tier: 3 }, 422, 405, 1, { std: 'command' });
    sol({ cls: 'heavy', tier: 3 }, 398, 409, 1, {});
    S.ranks.forEach(u => sol(u, u.x, u.y, -1, { frame: 'ease' }));
    [[60, 444, 1], [300, 448], [612, 444], [756, 448], [930, 446]].forEach(([x, y, big]) => at(y, () => tent(g, x, y, S.tent[0], S.tent[1], big)));
    [[350, 428, 0.1], [670, 432, 0.6]].forEach(([x, y, sd]) => { at(y, () => fire(g, x, y, t, sd)); glows.push([x, y - 6, 26, 0.34]); });
    [[60, 436, 12, 0.34], [112, 380, 7, 0.3], [338, 384, 7, 0.3], [636, 385, 7, 0.3], [866, 380, 7, 0.3], [612, 438, 8, 0.3]].forEach(l => glows.push(l));   // lamps at the tents' doors, the general's brightest
    // the yard: the tower going up, its beam hauled up once by two men on the rope; one at work on its top; a ladder
    // made on its trestles; an onager framed; finished ladders on their rack; two men bringing a beam
    const ty = 548, beat = Math.floor(t / 450) % 2, lift = Math.max(0, Math.min(1, (t - TL.haul[0]) / (TL.haul[1] - TL.haul[0]))), hauling = lift < 1;
    const haul = [[244, 541], [270, 543]];
    at(ty, () => {
      const P1 = Q.person(Object.assign({}, S.work[0], { arms: hauling && beat ? 'up' : 'half' }));
      tower(g, 150, ty, lift, Q.handAt(P1, haul[0][0], haul[0][1], -1, 0));
    });
    haul.forEach(([x, y], i) => man(S.work[i], x, y, -1, { arms: hauling && (beat + i) % 2 ? 'up' : 'half' }));
    at(ty - 3.4 * pxm(ty) - 1, () => { const y = Math.round(ty - 3.4 * pxm(ty)), P2 = Q.person(Object.assign({}, S.work[2], { arms: beat ? 'up' : 'forward' })), h = Q.handAt(P2, 132, y, 1, 0); Q.drawPerson(g, P2, 132, y, 1, 0); mallet(g, h, 1, !beat); });
    const rungs = 1.2 + Math.floor(t / 900) * 0.4;                                    // the rungs going in, one a blow or two
    at(552, () => ladderLying(g, 300, 552, 5.6, 0.42, rungs));
    man(S.work[3], 340, 558, 1, { arms: 'forward', kneel: true });
    at(536, () => { const x = 416, y = 536, P3 = Q.person(Object.assign({}, S.work[4], { arms: beat ? 'up' : 'forward' })), h = Q.handAt(P3, x, y, -1, 0); manShadow(g, x, y); Q.drawPerson(g, P3, x, y, -1, 0); mallet(g, h, -1, !beat); });
    at(530, () => onagerFrame(g, 640, 530));
    man(S.work[5], 668, 552, -1, { arms: 'forward', kneel: true });
    at(528, () => { const x = 690, y = 528, P4 = Q.person(Object.assign({}, S.work[6], { arms: beat ? 'forward' : 'up' })), h = Q.handAt(P4, x, y, -1, 0); manShadow(g, x, y); Q.drawPerson(g, P4, x, y, -1, 0); mallet(g, h, -1, beat); });
    at(522, () => ladderRack(g, 830, 522));
    if (wide) {
      const bx = 990 - ((t - TL.cut2) / 1000) * 13;
      man(S.work[7], bx, 492, -1, { arms: 'half', stride: Math.floor(t / 200) % 2 === 0 });
      man(S.work[8], bx + 40, 494, -1, { arms: 'half', stride: Math.floor(t / 200) % 2 === 1 });
      at(495, () => line(g, [bx - 6, 492 - 19], [bx + 48, 494 - 19], '#a87848'));
    }
    items.sort((a, b) => a.y - b.y).forEach(it => it.fn());
    II.scene.drawAtmosphere(g, { width: SW, height: SH, horizonY: HZ, sky: S.wl.sky, light: 'dusk', ambient: S.wl.ambient });
    const sun = g.createLinearGradient(SW, 0, 0, 0);               // the low sun's warmth from the right, cooling to the left
    sun.addColorStop(0, 'rgba(255,170,90,0.12)'); sun.addColorStop(0.6, 'rgba(255,170,90,0.03)'); sun.addColorStop(1, 'rgba(60,70,110,0.08)');
    g.fillStyle = sun; g.fillRect(0, HZ, SW, SH - HZ);
    glows.forEach(([x, y, r, a]) => Q.glow(g, x, y, r, a * (0.85 + 0.15 * Math.sin(t / 130 + x))));
    return S.cv;
  }

  // ── the camera: each shot one whole-number zoom, held still ─────────────────────────────────────────────────
  const shotAt = t => (t < TL.cut1 ? 1 : t < TL.cut2 ? 2 : 3);
  function camera(S, t, cw, ch) {
    // shot 1 needs the walls and the general in one window (about 265 px tall), so it never zooms closer than that
    // allows; the wide frames from the town down (at a card a little over 1000 device px its zoom is 2, and a window
    // hung from the scene's foot lost the town)
    const shot = shotAt(t), floorK = Math.max(cw / SW, ch / SH), near = Math.round(cw / SHOT_W[shot]);
    const k = Math.max(Math.ceil(floorK), shot === 1 ? Math.min(near, Math.floor(ch / 265)) : near);
    const vw = cw / k, vh = ch / k;
    let x, y;
    if (shot === 1) {                                                 // down from their town to the general and the camp about him
      const end = 420 - vh, top = Math.min(end, S.far.top - 8);
      x = 440 - vw * 0.45; y = Q.lerp(top, end, Q.ease((t - 250) / 2450));
    }
    else if (shot === 2) { x = 92; y = SH - vh; }                     // the yard: the tower, the ladder, the onager
    else { x = (SW - vw) / 2; y = Math.min(SH - vh, Math.max(S.far.top - 8, 430 - vh)); }   // their town at the top, the camp under it (a short window: its walls and the camp)
    x = Math.max(0, Math.min(SW - vw, x)); y = Math.max(0, Math.min(SH - vh, y));
    return { shot, k, x: Math.round(x * k), y: Math.round(y * k) };
  }

  II.cutsceneKit.siege = { SW, SH, TL, build, bake, draw, camera, WORDS };
})();
