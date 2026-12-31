// cutscene-annex.js — Cutscenes v2: a client annexed, by diplomacy: the old boundary stone comes up.
// Ported from docs/mockups/cutscenes-v2/mock-annex.js (the mock-up, kept as the record); played by js/cutscene.js,
// which loads this file on first need. Edit here from now on.
(function () {
  'use strict';
  const Q = II.cutsceneKit, { SW, SH, canvas, px, rng, lerp, ease, shade, INK } = Q;
  const HZ = 128, VP = { x: 372, y: HZ + 6 };                   // the horizon; where the road runs into their town
  const FOOT = { cx: 110, half: 44 };                            // the road at the picture's foot: its middle, half-width
  const LINE = 252, NEAR = 262;                                  // the border's row (the stone's foot); the row people are drawn true at
  const TL = { cut1: 3000, lever: 3500, fall: 4500, fell: 4950, cut2: 6000, end: 10200, close: 10300, loop: 11500 };
  const SHOT_W = { 1: 220, 2: 150, 3: 480 };                    // each shot's width in scene px, at a whole-number zoom
  const WORDS = {
    title: n => n.T + (n.many ? ' Join ' : ' Joins ') + n.y,
    s1: n => 'At the old boundary stone, ' + n.y + ' receives the elders of ' + n.t + '.',
    s2: n => 'The stone comes up: no border lies between ' + n.Y + ' and ' + n.t + ' now.',
    s3: n => 'The road runs on, and ' + n.t + (n.many ? ' are ' : ' is ') + n.adj + ' now.',
  };
  // each people's road: paved in its own stone, or gravelled between kerbs
  const ROADS = {
    rome:     { paved: true, stone: ['#868890', '#7a7c84', '#92949a', '#80828a'], joint: '#4e5058', kerb: '#b4b0a6' },   // basalt
    carthage: { paved: true, stone: ['#c4a272', '#b89666', '#cfae7e', '#bc9a6a'], joint: '#7e5e3a', kerb: '#dcc496' },   // sandstone
    egypt:    { paved: true, stone: ['#dccfae', '#d0c3a2', '#e6dabc', '#d6c9a8'], joint: '#a0906a', kerb: '#eee4ca' },   // limestone
    macedon:  { paved: true, stone: ['#b4ac9c', '#a8a090', '#c0b8a8', '#aea696'], joint: '#726a5a', kerb: '#d6cebe' },
    pontic:   { paved: true, stone: ['#aaa494', '#9e9888', '#b6b0a0', '#a49e8e'], joint: '#6a6454', kerb: '#ccc6b4' },
    gaul:     { paved: false, grit: ['#b0a080', '#a09070', '#c0b090', '#988866'], kerb: '#6a5034' },                        // gravel in timber
    parthia:  { paved: false, grit: ['#ccb890', '#bca880', '#d8c49c', '#b4a078'], kerb: '#a89068' },                        // the royal road
  };
  const EARTH = ['#9a7c56', '#927450', '#a2845c', '#8a6c48'];
  const ROUGH = ['celtic', 'germanic', 'iberian', 'illyrian', 'dacian', 'numidian'];   // a rough standing stone; the rest dress it

  // ── the road in perspective: its middle and half-width at a row; u runs 0 at the horizon to 1 at the foot ─────────
  const roadAt = y => { const u = Math.max(0, (y - VP.y) / (SH - VP.y)); return { cx: VP.x + (FOOT.cx - VP.x) * u, half: 1 + u * (FOOT.half - 1), u }; };
  const scaleAt = y => (y - VP.y) / (NEAR - VP.y);              // a figure's size at a row, against the true-size row
  const yOfD = d => VP.y + (SH - VP.y) / (1 + 0.62 * d);         // the row a distance d along the road lies on (0: the foot)
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  /** The road from the horizon to the foot: the old track beyond `front` (a row), your road nearer it. */
  function road(g, you, front) {
    const M = ROADS[you] || ROADS.rome;
    for (let y = VP.y; y < SH; y++) {
      const r = roadAt(y), x0 = Math.round(r.cx - r.half), x1 = Math.round(r.cx + r.half);
      if (y < front) {                                          // the track: earth, two ruts, grass on its crown, ragged edges
        for (let x = x0; x <= x1; x++) {
          const f = (x - r.cx) / Math.max(1, r.half), h = hash(x, y);
          if (Math.abs(f) > 0.9 && h < 0.45) continue;
          let c = EARTH[Math.floor(h * 4)];
          if (Math.abs(Math.abs(f) - 0.42) < Math.max(0.06, 0.6 / r.half) && hash(y, x) > 0.25) c = '#6e5638';
          else if (Math.abs(f) < 0.14 && h < 0.5) c = h < 0.25 ? '#6e8a3e' : '#7e9446';
          px(g, x, y, 1, 1, c);
        }
        continue;
      }
      if (!M.paved) for (let x = x0; x <= x1; x++) px(g, x, y, 1, 1, M.grit[Math.floor(hash(x, y) * 4)]);   // gravel
      const kw = Math.max(1, Math.round(r.u * 3));                                                             // the kerbs
      px(g, x0 - kw, y, kw, 1, M.kerb); px(g, x1 + 1, y, kw, 1, M.kerb);
      px(g, x0 - kw - 1, y, 1, 1, '#4a3a24'); px(g, x1 + kw + 1, y, 1, 1, '#4a3a24');
    }
    if (!M.paved) return;
    // the paving: courses that deepen as they come nearer, five stones across, every course half a stone off the one
    // behind, each stone its own tone, lit on its top and left edges, a pit here and there; seams run toward the
    // vanishing point
    for (let y = front, k = 0; y < SH; k++) {
      if (roadAt(y).u < 0.3) {                                  // far off, too small to lay one by one: the stones' tones mixed
        const r = roadAt(y), x0 = Math.round(r.cx - r.half), x1 = Math.round(r.cx + r.half);
        for (let x = x0; x <= x1; x++) { const h = hash(x, y); px(g, x, y, 1, 1, h < 0.14 ? M.joint : h > 0.9 ? M.kerb : M.stone[Math.floor(h * 4)]); }
        y++; continue;
      }
      const u = roadAt(y).u, h = Math.max(1, Math.round(16 * u * u * (0.8 + 0.4 * hash(k, 5))));
      for (let j = 0; j < h && y + j < SH; j++) {
        const r = roadAt(y + j), x0 = Math.round(r.cx - r.half), w = Math.round(r.half * 2), sw = w / 5;
        for (let x = x0; x <= x0 + w; x++) {
          const f = (x - x0) / Math.max(1, sw) + (k % 2) * 0.5 + (hash(k, 11) - 0.5) * 0.3, b = Math.floor(f), fr = (f - b) * sw;
          const c = M.stone[Math.floor(hash(k, b) * 4)];
          px(g, x, y + j, 1, 1, j === 0 || fr < 1 ? M.joint : (j === 1 && h > 3) || fr < 2 ? M.kerb : hash(x, y + j) < 0.03 ? M.joint : c);
        }
      }
      y += h;
    }
  }
  /** A people's own ground ({ key, cover }): its seat's, or for a free people without one, its home region's. */
  const landOf = fid => {
    const seat = factionCapitalRegion(fid);
    if (seat) return II.terrain.of(seat);
    const T = typeof TRIBE_OWNER_BY_REGION_ID !== 'undefined' ? TRIBE_OWNER_BY_REGION_ID : {}, id = Object.keys(T).find(k => T[k] === fid);
    return II.terrain.of(id ? { id } : null);
  };
  /** Their town on the horizon where the road runs in: the vignette kit's town by their builders. */
  function farTown(g, them) {
    const k = II.battleFortArt.kit, V = II.vignetteArt, side = II.mapHosts.sideOf(them);
    const terrain = II.terrain.themeOf(landOf(them).cover);
    const look = II.battleFortArt.look(II.battleFort.family(them), 2, terrain), r = k.raster(0, 0, 90, 46);
    V.town(r, look, 2, 45, 40, 5, { banner: [V.pack(side.map), k.hex('#e8c860')] });
    const c = canvas(90, 46); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.px.buffer), 90, 46), 0, 0);
    g.drawImage(c, Math.round(VP.x - 45), Math.round(VP.y - 41));
  }

  // ── the stone: upright, leaning, falling, lying (it falls away from the lever); the milestone ─────────────────────
  function stone(g, x, foot, p, rough) {
    const m = rough ? '#a4a294' : '#cec6ae', d = rough ? '#7c7a6e' : '#a49c86', l = rough ? '#c0beb0' : '#e6dec6', cut = rough ? '#6a8a4a' : '#847c68';
    const W = 8, H = 17, lean = p <= 0 ? 0 : p < 0.35 ? 0.2 : p < 0.7 ? 0.75 : -1;
    if (lean >= 0) {
      for (let i = 0; i < H; i++) {                            // row i from the foot up; a lean shears it away from the lever
        const dx = Math.round(i * lean), y = foot - 1 - i, top = i === H - 1;
        const w0 = rough ? (i === H - 1 ? 4 : i === H - 2 ? 6 : W - (hash(i, 3) < 0.3 ? 1 : 0)) : top ? W - 2 : W;
        const xl = x - (w0 >> 1) + dx;
        px(g, xl, y, w0, 1, m); px(g, xl, y, 1, 1, l); px(g, xl + w0 - 1, y, 1, 1, d);
        if (!rough && (i === 11 || i === 8 || i === 5)) px(g, xl + 2, y, w0 - 4, 1, cut);       // its lines cut
        if (rough && hash(i, 7) < 0.22) px(g, xl + 1 + Math.floor(hash(i, 9) * (w0 - 2)), y, 1, 1, cut);   // lichen
      }
      px(g, x - 5, foot, 11, 1, 'rgba(20,14,8,0.5)');
      return;
    }
    px(g, x, foot - 7, H, 7, m); px(g, x, foot - 7, H, 1, l); px(g, x, foot - 1, H, 1, d); px(g, x + H, foot - 6, 1, 5, d);   // lying
    if (!rough) [4, 7, 10].forEach(dx => px(g, x + dx, foot - 5, 1, 3, cut));
  }
  function milestone(g, x, foot, you) {
    const M = ROADS[you] || ROADS.rome, c = M.kerb, d = M.paved ? M.joint : '#7a6a4a';
    px(g, x - 5, foot - 3, 11, 3, d); px(g, x - 4, foot - 4, 9, 1, c);
    px(g, x - 3, foot - 22, 7, 18, c); px(g, x - 3, foot - 22, 1, 18, '#f2ecdc'); px(g, x + 3, foot - 22, 1, 18, d);
    px(g, x - 2, foot - 23, 5, 1, c);
    [foot - 18, foot - 15, foot - 12].forEach(y => px(g, x - 2, y, 5, 1, d));
    px(g, x - 6, foot, 13, 1, 'rgba(20,14,8,0.5)');
  }
  /** The roadside trees by the ground of their land (II.terrain cover): leafy green on grass and in the forest; on
   *  scrub, low dusty olive-like trees, broader than tall; on sand, date palms. */
  const TREES = { green: { h: 2.6, rx: 0.3, ry: 0.36, th: 0.34, c: ['#7a9a44', '#6a8a3c', '#2e4824', '#56763a', '#4a6a30'] },
    dry: { h: 1.9, rx: 0.38, ry: 0.24, th: 0.42, c: ['#a8ac84', '#98a078', '#55603e', '#80886a', '#727a5a'] } };
  const treeKind = cover => (cover === 'sand' ? 'palm' : cover === 'scrub' ? 'dry' : 'green');
  /** A roadside tree, its height by its row: trunk, a ragged crown lit from the low sun on the left, its shadow to
   *  the right. */
  function tree(g, x, foot, H, seed, kind) {
    const T = TREES[kind] || TREES.green, C = T.c;
    H = Math.max(6, Math.round(H));
    const tw = Math.max(1, Math.round(H / 22)), th = Math.round(H * T.th), rx = H * T.rx, ry = H * T.ry, cy = foot - th - ry + 2;
    for (let i = 0; i < Math.round(H * 0.7); i++) px(g, x + tw + i, foot - (i % 3 === 0 ? 1 : 0), 1, 1, 'rgba(20,14,8,0.22)');
    px(g, x - (tw >> 1), foot - th, tw, th, '#4a3a26'); px(g, x - (tw >> 1), foot - th, 1, th, '#6a5236');
    for (let j = -Math.ceil(ry); j <= Math.ceil(ry); j++) for (let i = -Math.ceil(rx); i <= Math.ceil(rx); i++) {
      const d = (i / rx) ** 2 + (j / ry) ** 2, h = hash(seed * 97 + i, j);
      if (d > 1 || (d > 0.7 && h < 0.4)) continue;
      const lit = (i / rx) + (j / ry) < -0.35, dark = (i / rx) + (j / ry) > 0.55;
      px(g, x + i, Math.round(cy + j), 1, 1, lit ? (h < 0.5 ? C[0] : C[1]) : dark ? C[2] : h < 0.2 ? C[3] : C[4]);
    }
  }
  /** A date palm, its height by its row: a ringed trunk leaning a little, a crown of fronds arching out and drooping,
   *  feathered beneath, lit on the left; dates under the crown; its shadow to the right. */
  function palm(g, x, foot, H, seed) {
    H = Math.max(8, Math.round(H));
    const tw = Math.max(1, Math.round(H / 26)), top = Math.round(H * 0.74), lean = (hash(seed, 3) - 0.5) * H * 0.14;
    for (let i = 0; i < Math.round(H * 0.8); i++) px(g, x + tw + i, foot - (i % 3 === 0 ? 1 : 0), 1, 1, 'rgba(20,14,8,0.22)');
    for (let j = 0; j < top; j++) {                              // the trunk, ringed, bending toward its lean as it rises
      const t = j / top, cx = Math.round(x + lean * t * t);
      px(g, cx - (tw >> 1), foot - 1 - j, tw, 1, j % 3 === 0 ? '#5e4630' : '#866848'); px(g, cx - (tw >> 1), foot - 1 - j, 1, 1, j % 3 === 0 ? '#6e5438' : '#a08060');
    }
    const C = [Math.round(x + lean), foot - top], L = H * 0.4, n = Math.max(6, Math.round(L * 1.2));
    [0.15, 0.55, 1.0, 1.45, 1.9, 2.35, 2.75, 3.0, -0.25, 3.4].forEach((a, k) => {
      const lit = Math.cos(a) < -0.2, col = lit ? '#8a9c48' : '#5e7434', dk = '#3e5226', len = L * (0.8 + 0.3 * hash(seed, k));
      for (let i = 1; i <= n; i++) {
        const t = i / n, fx = Math.round(C[0] + Math.cos(a) * len * t), fy = Math.round(C[1] - Math.sin(a) * len * t * 0.55 + len * 0.62 * t * t);
        px(g, fx, fy, 1, 1, col);
        if (i % 2 === 0 && t > 0.2 && t < 0.92) px(g, fx, fy + 1, 1, 1, dk);   // the leaflets beneath
      }
    });
    px(g, C[0] - 1, C[1] + 1, 3, Math.max(1, Math.round(H / 24)), '#c07a30'); px(g, C[0], C[1] + 1, 1, 1, '#e09a48');   // dates
  }
  /** The ox cart, built of boxes, wheels and jars in metres and seen as the road is: across it level, along it up
   *  the road's own slant toward the town, so it heads where the road goes. Model axes: x across (right of its way),
   *  y up, z along its way; the origin the ground under its axle. dir 1 goes up the road (seen from behind), -1 comes
   *  down it (seen from the front). The faces toward the camera only, far to near; the low sun on the left lights
   *  the left faces; inked round like the people. Its goods by people: amphorae; sacks for Egypt, barrels for the
   *  Celts, bales of cloth for the East. */
  const TOCAM = [0.5, 0.6, -0.62];                              // toward the camera: right of the road, above, behind
  const ALONG = [0.823, -0.568];                                 // the road's slant on screen, toward the town
  const WOOD = ['#b08050', '#a87848', '#8a6038', '#5e4026'];    // lit side, top, end, shaded side
  const OXEN = { white: ['#f6f2e8', '#f0eadc', '#d8d0c0', '#a8a090'], brown: ['#b08458', '#a47a50', '#8a6440', '#5e4228'], dun: ['#d4ac7c', '#cca474', '#b48c5c', '#806040'] };
  function cartModel(goods, ox, frame) {
    const P = [], box = (x0, x1, y0, y1, z0, z1, col) => P.push({ box: [x0, x1, y0, y1, z0, z1], col });
    const line = (a, b, col, bias) => P.push({ line: [a, b], col, bias: bias || 0 });
    // the bed: its floor, its four boards, the axle; the wheels either side, their spokes turned an eighth each frame
    box(-0.6, 0.6, 0.48, 0.6, -1, 1, WOOD);
    box(-0.6, -0.54, 0.6, 1, -1, 1, WOOD); box(0.54, 0.6, 0.6, 1, -1, 1, WOOD);
    box(-0.6, 0.6, 0.6, 1, 0.94, 1, WOOD); box(-0.6, 0.6, 0.6, 1, -1, -0.94, WOOD);
    [[0.6, 0.8, -1], [-0.6, 0.8, -1]].forEach(([x, y]) => line([x, y, -1], [x, y, 1], '#5e4026', -0.02));
    line([-0.6, 0.8, -1], [0.6, 0.8, -1], '#5e4026', -0.02);
    box(-0.74, 0.74, 0.5, 0.58, -0.05, 0.05, ['#4a3018', '#4a3018', '#4a3018', '#3a2410']);
    [-0.74, 0.74].forEach(x => P.push({ wheel: { x, yc: 0.55, zc: 0, r: 0.55, a: frame * Math.PI / 4 } }));   // (drawn after the board beside it: it stands outside it)
    // the goods, in the bed
    const jar = (x, z, kind, h, r) => P.push({ jar: { x, z, y0: 0.6, h, r, kind } });
    if (goods === 'amphorae') [-0.28, 0.28].forEach(x => [-0.62, 0, 0.62].forEach(z => jar(x, z, 'amphora', 0.78, 0.16)));
    if (goods === 'barrels') [-0.28, 0.28].forEach(x => [-0.5, 0.5].forEach(z => jar(x, z, 'barrel', 0.62, 0.24)));
    if (goods === 'sacks') [-0.28, 0.28].forEach(x => [-0.6, 0, 0.6].forEach(z => jar(x, z, 'sack', 0.5, 0.23)));
    if (goods === 'bales') [['#8a2a4a', -0.55, -0.02, -0.92, -0.04], ['#2a4a8a', 0.02, 0.55, -0.92, -0.04], ['#c89038', -0.55, -0.02, 0.04, 0.92], ['#3a7a5a', 0.02, 0.55, 0.04, 0.92]]
      .forEach(([c, x0, x1, z0, z1]) => box(x0, x1, 0.6, 1.08, z0, z1, [shade(c, 1.25), shade(c, 1.12), c, shade(c, 0.72)]));
    // the shafts out to the yoke; the ox: its body and withers, its head and muzzle, its horns, its tail, its legs in step
    [-1, 1].forEach(sd => line([sd * 0.42, 0.8, 1], [sd * 0.3, 1.32, 3.78], '#6a4a28'));
    box(-0.33, 0.33, 0.72, 1.22, 2.1, 3.8, ox); box(-0.24, 0.24, 1.22, 1.36, 2.14, 3.78, ox); box(-0.12, 0.12, 1.36, 1.46, 3.1, 3.72, ox);   // the barrel of its body, its back, the withers
    box(-0.16, 0.16, 0.86, 1.3, 3.8, 4.28, ox); box(-0.13, 0.13, 0.84, 1.04, 4.28, 4.42, ['#5a4a3e', '#5a4a3e', '#4a3a30', '#3a2c22']);
    box(-0.46, 0.46, 1.3, 1.4, 3.74, 3.84, WOOD);
    [-1, 1].forEach(sd => { line([sd * 0.16, 1.3, 3.95], [sd * 0.36, 1.42, 3.95], '#ece4cc', -0.05); line([sd * 0.36, 1.42, 3.95], [sd * 0.4, 1.58, 4.02], '#ece4cc', -0.05); });
    line([0, 1.36, 2.08], [0.04, 0.76, 2.04], ox[3], -0.05); line([0.04, 0.76, 2.04], [0.04, 0.66, 2.04], '#2a1e14', -0.05);
    [[-0.22, 2.24, 1], [0.22, 2.24, -1], [-0.22, 3.64, -1], [0.22, 3.64, 1]].forEach(([x, z, ph]) => {
      const dz = (frame ? 0.12 : -0.12) * ph;
      box(x - 0.07, x + 0.07, 0.08, 0.74, z + dz - 0.07, z + dz + 0.07, ox);
      box(x - 0.07, x + 0.07, 0, 0.08, z + dz - 0.07, z + dz + 0.07, ['#2a1e14', '#2a1e14', '#2a1e14', '#2a1e14']);
    });
    return P;
  }
  const _carts = new Map();
  const proj = (s, dir, x, y, z) => [x * dir * s + z * dir * ALONG[0] * 0.41 * s, -y * s + z * dir * ALONG[1] * 0.41 * s];   // a model point's offset, px
  function cartSprite(goods, oxKey, frame, s, dir) {
    const key = [goods, oxKey, frame, s, dir].join('|');
    if (_carts.has(key)) return _carts.get(key);
    const CW = 130, CH = 110, OX = 65, OY = 64, G = Array.from({ length: CH }, () => Array(CW).fill(null));
    const k = 0.41 * s;
    const pr = ([x, y, z]) => [OX + x * dir * s + z * dir * ALONG[0] * k, OY - y * s + z * dir * ALONG[1] * k];
    const depth = ([x, y, z]) => -(x * dir * TOCAM[0] + y * TOCAM[1] + z * dir * TOCAM[2]);
    const put = (c, r, col) => { c = Math.floor(c); r = Math.floor(r); if (c >= 0 && c < CW && r >= 0 && r < CH) G[r][c] = col; };
    const poly = (pts, col) => {                                // a convex polygon, by pixel centres
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      for (let r = Math.floor(Math.min(...ys)); r <= Math.ceil(Math.max(...ys)); r++) for (let c = Math.floor(Math.min(...xs)); c <= Math.ceil(Math.max(...xs)); c++) {
        let pos = 0, neg = 0;
        for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], cr = (b[0] - a[0]) * (r + 0.5 - a[1]) - (b[1] - a[1]) * (c + 0.5 - a[0]); if (cr > 1e-6) pos++; else if (cr < -1e-6) neg++; }
        if (!pos || !neg) put(c, r, col);
      }
    };
    const seg = (a, b, col) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])))); for (let i = 0; i <= n; i++) put(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, col); };
    const D = [];                                               // what to draw, each with its depth
    cartModel(goods, OXEN[oxKey], frame).forEach(p => {
      if (p.box) {
        const [x0, x1, y0, y1, z0, z1] = p.box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
        [[[1, 0, 0], [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
          [[0, 1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]], [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
          [[0, 0, -1], [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]]].forEach(([n, q]) => {
          const nw = [n[0] * dir, n[1], n[2] * dir];
          if (nw[0] * TOCAM[0] + nw[1] * TOCAM[1] + nw[2] * TOCAM[2] <= 0.02) return;
          const col = nw[1] > 0.5 ? p.col[1] : nw[0] < -0.5 ? p.col[0] : nw[0] > 0.5 ? p.col[3] : p.col[2];
          const fc = [cx + n[0] * (x1 - x0) / 2, cy + n[1] * (y1 - y0) / 2, cz + n[2] * (z1 - z0) / 2];
          D.push({ d: depth(fc), f: () => poly(q.map(pr), col) });
        });
      } else if (p.line) D.push({ d: depth(p.line[0].map((v, i) => (v + p.line[1][i]) / 2)) + p.bias, f: () => seg(pr(p.line[0]), pr(p.line[1]), p.col) });
      else if (p.wheel) {
        const w = p.wheel, at = (r, a) => pr([w.x, w.yc + r * Math.sin(a), w.zc + r * Math.cos(a)]);
        D.push({ d: depth([w.x, w.yc, w.zc]) - 0.25, f: () => {
          for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; put(...at(w.r, a), '#4a3018'); put(...at(w.r * 0.9, a), '#4a3018'); }
          for (let i = 0; i < 4; i++) seg(at(0.06, w.a + i * Math.PI / 2), at(w.r * 0.85, w.a + i * Math.PI / 2), '#7a5a34');
          put(...at(0, 0), '#2a1a0a');
        } });
      } else if (p.jar) {
        const j = p.jar, base = pr([j.x, j.y0, j.z]), H = Math.max(3, Math.round(j.h * s)), Wd = Math.max(2, Math.round(2 * j.r * s));
        const C = { amphora: ['#d08a5a', '#b8704a', '#8a4e30'], barrel: ['#b8844c', '#9a6a3a', '#6a4628'], sack: ['#f0e6cc', '#e0d4b0', '#b8ac88'] }[j.kind];
        const prof = t => j.kind === 'amphora' ? (t < 0.1 ? 0.6 : t < 0.26 ? 0.3 : t < 0.36 ? 0.8 : t < 0.8 ? 1 : t < 0.92 ? 0.6 : 0.3)
          : j.kind === 'barrel' ? (t < 0.12 || t > 0.88 ? 0.86 : 1) : (t < 0.14 ? 0.34 : t < 0.26 ? 0.8 : 1);
        D.push({ d: depth([j.x, j.y0 + j.h / 2, j.z]), f: () => {     // edged in a dark of its own, so each reads apart from the next
          const cells = new Map();
          for (let i = 0; i < H; i++) {
            const t = i / (H - 1), w = Math.max(1, Math.round(Wd * prof(t))), x0 = Math.round(base[0] - w / 2), y = Math.round(base[1]) - H + i;
            const hoop = j.kind === 'barrel' && (Math.abs(t - 0.22) < 0.07 || Math.abs(t - 0.78) < 0.07);
            for (let c = 0; c < w; c++) cells.set((x0 + c) + ',' + y, hoop ? '#3a2c1e' : c === 0 && w > 2 ? C[0] : c === w - 1 && w > 2 ? C[2] : C[1]);
          }
          const edge = shade(C[2], 0.62);
          cells.forEach((col, key) => { const [cx, cy] = key.split(',').map(Number); [[1, 0], [-1, 0], [0, -1]].forEach(([ex, ey]) => { if (!cells.has((cx + ex) + ',' + (cy + ey))) put(cx + ex, cy + ey, edge); }); });
          cells.forEach((col, key) => { const [cx, cy] = key.split(',').map(Number); put(cx, cy, col); });
        } });
      }
    });
    D.sort((a, b) => b.d - a.d).forEach(o => o.f());
    // inked round
    const O = G.map(row => row.slice());
    for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) {
      if (G[r][c]) continue;
      if ((r > 0 && G[r - 1][c]) || (r < CH - 1 && G[r + 1][c]) || (c > 0 && G[r][c - 1]) || (c < CW - 1 && G[r][c + 1])) O[r][c] = INK;
    }
    const cv = canvas(CW, CH), cg = cv.getContext('2d');
    O.forEach((row, r) => row.forEach((col, c) => { if (col) px(cg, c, r, 1, 1, col); }));
    const out = { cv, OX, OY, pr: m => { const q = pr(m); return [q[0] - OX, q[1] - OY]; } };
    _carts.set(key, out);
    return out;
  }
  /** The cart at a spot on the road: its shadow cast right by the low sun, then the cart. s: px a metre. */
  function cart(g, x, foot, s, frame, owner, dir) {
    const k = Q.PEOPLES[owner] ? owner : (Q.SET(owner).like || 'gaul');
    const goods = { egypt: 'sacks', gaul: 'barrels', parthia: 'bales' }[k] || 'amphorae';
    const sp = cartSprite(goods, k === 'rome' ? 'white' : k === 'parthia' || k === 'egypt' ? 'dun' : 'brown', frame, s, dir);
    [[-0.6, 0.6, -1, 1], [-0.33, 0.33, 2.1, 4.4]].forEach(([x0, x1, z0, z1]) => {     // the shadow: its bed and its ox, laid off to the right
      const q = [[x0 + 0.5, 0, z0], [x1 + 0.9, 0, z0], [x1 + 0.9, 0, z1], [x0 + 0.5, 0, z1]].map(m => sp.pr(m));
      const ys = q.map(p => p[1]), xs = q.map(p => p[0]);
      for (let r = Math.floor(Math.min(...ys)); r <= Math.ceil(Math.max(...ys)); r++) for (let c = Math.floor(Math.min(...xs)); c <= Math.ceil(Math.max(...xs)); c++) {
        let pos = 0, neg = 0;
        for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], cr = (b[0] - a[0]) * (r + 0.5 - a[1]) - (b[1] - a[1]) * (c + 0.5 - a[0]); if (cr > 0) pos++; else if (cr < 0) neg++; }
        if (!pos || !neg) px(g, Math.round(x) + c, Math.round(foot) + r, 1, 1, 'rgba(20,14,8,0.22)');
      }
    });
    g.drawImage(sp.cv, Math.round(x) - sp.OX, Math.round(foot) - sp.OY);
    return sp;
  }
  // ── the movers on the road in the wide shot: walkers (true size near, small far) and carts ──────────────────────
  const PACE = { 1: 0.05, '-1': 0.06 };                         // one pace a lane (d a second), so no one ever overtakes
  const SHOT3 = 5.6;                                            // how long the wide shot runs, s, to the loop
  const moverAt = (m, tau) => { const d = Math.max(-1.4, m.d0 + m.dir * PACE[m.dir] * tau), y = Math.round(yOfD(d)), r = roadAt(y); return { y, x: Math.round(r.cx + m.lane * r.half) }; };
  const cartScale = (m, y) => m.s || Math.max(5, Math.round(17 * scaleAt(y)));
  const DRIVER_Z = 6.2;                                          // the driver walks this far ahead of the axle, leading the ox
  /** What a mover covers on screen at a moment: boxes [x0, y0, x1, y1]. */
  function cover(m, tau) {
    const p = moverAt(m, tau);
    if (m.kind === 'person') return [[p.x - 4, p.y - 31, p.x + 4, p.y]];                    // the body and arms, not the sprite's box
    if (m.kind === 'tiny') { const h = 30 * scaleAt(p.y), w = Math.max(1, h * 0.13); return [[p.x - w, p.y - h - 1, p.x + w, p.y]]; }
    // the cart and the ox in short lengths, so their slant along the road is followed, not boxed whole
    const sc = cartScale(m, p.y), out = [[-0.74, 0.74, 0, 1.45, -1, -0.3], [-0.74, 0.74, 0, 1.45, -0.3, 0.4], [-0.74, 0.74, 0, 1.45, 0.4, 1],
      [-0.42, 0.42, 0, 1.62, 2, 2.8], [-0.42, 0.42, 0, 1.62, 2.8, 3.6], [-0.42, 0.42, 0, 1.62, 3.6, 4.45]].map(([x0, x1, y0, y1, z0, z1]) => {
      const q = [];
      [x0, x1].forEach(x => [y0, y1].forEach(y => [z0, z1].forEach(z => q.push(proj(sc, m.dir, x, y, z)))));
      return [p.x + Math.min(...q.map(v => v[0])), p.y + Math.min(...q.map(v => v[1])), p.x + Math.max(...q.map(v => v[0])), p.y + Math.max(...q.map(v => v[1]))];
    });
    if (m.driver) { const v = proj(sc, m.dir, 0, 0, DRIVER_Z), x = p.x + v[0], y = p.y + v[1]; out.push([x - 4, y - 31, x + 4, y]); }
    return out;
  }
  /** Do two movers ever get in each other's way? One may stand behind another as long as the one behind shows from
   *  the front one's shoulders up (only its feet hidden, as in any crowd seen from above); never more, so no one ever
   *  walks through anyone. A cart and anyone coming the other way never meet at all. */
  const clash = (a, b) => {
    const passing = a.dir !== b.dir && (a.kind === 'cart' || b.kind === 'cart');
    for (let tau = 0; tau <= SHOT3; tau += 0.1) {
      const A = cover(a, tau), B = cover(b, tau);
      for (const p of A) for (const q of B) {
        if (!(p[0] < q[2] + 1 && q[0] < p[2] + 1 && p[1] < q[3] + 1 && q[1] < p[3] + 1)) continue;
        if (passing) return true;
        const [n, m] = p[3] >= q[3] ? [p, q] : [q, p];                     // the nearer, the farther
        if (m[3] > n[3] - 0.7 * (n[3] - n[1])) return true;
      }
    }
    return false;
  };
  /** Set a mover on the road where it never touches one already there, through the whole shot: moved up the road
   *  until clear (a near walker pushed far enough becomes a far one); left out if no place is found. */
  function place(m, placed) {
    for (let k = 0; k < 40; k++) {
      if (m.kind === 'person' && m.d0 > 1.2) { m.kind = 'tiny'; m.c = { skin: m.spec.skin, hair: m.spec.hair, cloth: m.spec.cloth, legs: m.spec.legs || '#4a3a2a' }; }
      if (!placed.some(o => clash(m, o))) { placed.push(m); return; }
      m.d0 += 0.07;
    }
  }
  /** A far figure, its height by its row: head, body, legs, a step when it walks. */
  function tiny(g, x, foot, h, c, step) {
    h = Math.max(4, Math.round(h));
    const lh = Math.max(2, Math.round(h * 0.42)), bh = Math.max(1, Math.round(h * 0.4)), bw = Math.max(2, Math.round(h * 0.24)), hh = Math.max(1, Math.round(h * 0.16));
    const s = step ? 1 : 0;
    px(g, x - 1, foot - lh, 1, lh - s, c.legs); px(g, x + (bw > 2 ? 1 : 0), foot - lh + s, 1, lh - s, c.legs);
    px(g, x - (bw >> 1), foot - lh - bh, bw, bh, c.cloth);
    px(g, x - (hh >> 1), foot - lh - bh - hh, hh, hh, c.skin); px(g, x - (hh >> 1), foot - lh - bh - hh, hh, 1, c.hair);
    px(g, x, foot, Math.round(h * 0.5), 1, 'rgba(20,14,8,0.3)');
  }

  // ── the people ────────────────────────────────────────────────────────────────────────────────────────────────
  function party(fid) { const L = Q.leaders(fid); return { lead: L.find(l => l.lead), att: L.find(l => !l.lead && !l.soldier && !l.carnyx && !l.drum && !l.fan) || null }; }
  function folk(fid, R, kind) {
    const F = Q.folkOf(fid), base = { kind, skin: Q.pick(R, F.skin), hair: Q.pick(R, F.hair), cloth: Q.pick(R, F.tunic) };
    return kind === 'woman' ? Object.assign(base, { cloth: Q.pick(R, F.palla) }, F.woman(R, F)) : Object.assign(base, F.man(R, F), { kind: 'man', hold: null });
  }
  const look = (fid, R) => { const F = Q.folkOf(fid); return { skin: Q.pick(R, F.skin), hair: Q.pick(R, F.hair), cloth: Q.pick(R, R() < 0.5 ? F.tunic : F.palla), legs: '#4a3a2a' }; };
  function build(you, them) {
    const R = rng(29), sx = Math.round(roadAt(LINE).cx), cult = ((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[them]) || {}).culture;
    const cover = landOf(them).cover, ground = II.terrain.themeOf(cover);
    const keepOut = [];                                         // nothing set down on the road, its verges or where the people stand
    for (let y = HZ + 4; y < SH; y += 6) { const r = roadAt(y), m = 26 + 90 * r.u; keepOut.push({ x0: Math.floor(r.cx - r.half - m), y0: y, x1: Math.ceil(r.cx + r.half + m), y1: y + 6 }); }
    const opts = { width: SW, height: SH, terrainType: ground === 'med' ? 'plain' : ground, sceneTerrain: ground, season: 'Summer', light: 'dawn',
      seed: 13, horizonY: HZ, fieldTop: HZ + 16, fieldBottom: SH - 10, keepOut };
    // the road in the wide shot: both peoples walking it, out toward their town on the left of it, back toward you on
    // the right; an ox cart of your goods going in, its driver leading the ox; a cart of theirs coming down far off.
    // d is the distance along the road (yOfD). Each is set where it never touches another.
    const movers = [
      { kind: 'cart', dir: 1, d0: 0.62, lane: -0.28, s: 17, owner: you, driver: Object.assign(folk(you, R, 'man'), { hold: null, arms: 'down' }) },
      { kind: 'cart', dir: -1, d0: 3.1, lane: 0.48, owner: them }];
    // two lanes each way: out on the left (-0.66, -0.34), back on the right (0.34, 0.66)
    [[you, -0.66, 0.04], [them, -0.34, 0.12], [you, -0.66, 0.32], [them, -0.66, 1.0], [you, -0.34, 1.1],
      [them, 0.66, 0.02], [you, 0.34, 0.1], [them, 0.66, 0.2], [you, 0.34, 0.9], [them, 0.66, 1.05]]
      .forEach(([fid, lane, d0]) => place({ kind: 'person', dir: lane < 0 ? 1 : -1, d0, lane, spec: folk(fid, R, R() < 0.4 ? 'woman' : 'man'), phase: R() }, movers));
    // farther up each lane, a walker every so often: wider apart the farther off, as the road's depth closes up
    [-0.66, -0.34, 0.34, 0.66].forEach((lane, li) => {
      for (let d = 1.25 + li * 0.2, i = 0; d < 9; d += 0.32 * (1 + 0.62 * d) * (1 + R() * 0.6), i++)
        place({ kind: 'tiny', dir: lane < 0 ? 1 : -1, d0: d, lane, c: look((i + li) % 3 ? them : you, R), phase: R() }, movers);
    });
    // trees along the old track, evenly spaced on the ground, so nearer ones stand farther apart; of their land's kind
    const trees = [], tk = treeKind(cover);
    for (let i = 2; i < 14; i++) {
      const y = Math.round(yOfD(i)), r = roadAt(y);
      [-1, 1].forEach(s => { if (R() < 0.82) trees.push({ y, x: Math.round(r.cx + s * (r.half + 4 + 22 * r.u)), seed: i * 2 + (s > 0 ? 1 : 0), kind: tk }); });
    }
    return { you, them, opts, sx, rough: ROUGH.includes(cult), P: { you: party(you), them: party(them) }, movers, trees,
      work: [folk(you, R, 'man'), folk(you, R, 'man')] };
  }
  async function bake(S) {
    II.scene.prebake(S.opts);
    await II.cutsceneKit.frame();            // a frame for the card to paint; the backdrop is drawn below, at once
    const bg = canvas(SW, SH), g = bg.getContext('2d');
    g.imageSmoothingEnabled = false;
    II.scene.drawBackdrop(g, S.opts);
    farTown(g, S.them);
    S.bg = bg; S.cv = canvas(SW, SH);
  }

  function draw(S, t) {
    const g = S.cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.globalCompositeOperation = 'source-over';
    g.drawImage(S.bg, 0, 0);
    const wide = t >= TL.cut2;
    road(g, S.you, wide ? VP.y : LINE);                                              // by the wide shot it runs all the way
    const sx = S.sx, figs = [], at = (y, fn) => figs.push({ y, draw: fn });
    S.trees.forEach(tr => at(tr.y, () => (tr.kind === 'palm' ? palm(g, tr.x, tr.y, 2.9 * 30 * scaleAt(tr.y), tr.seed) : tree(g, tr.x, tr.y, TREES[tr.kind].h * 30 * scaleAt(tr.y), tr.seed, tr.kind))));
    const shadow = (x, y) => px(g, x - 2, y, 12, 1, 'rgba(20,14,8,0.28)');           // the dawn sun low on the left: shadows run right
    const man = (spec, x, y, face, o) => { shadow(x, y); Q.drawPerson(g, Q.person(Object.assign({}, spec, o)), x, y, face, 0); };
    // the stone: up, rocking on the lever, falling, down; in the wide shot dragged to the verge, the milestone in its place
    const fallP = t < TL.fall ? 0 : Math.min(1, (t - TL.fall) / (TL.fell - TL.fall));
    if (!wide) at(LINE, () => stone(g, sx, LINE, t >= TL.lever && t < TL.fall ? 0.1 * (Math.floor(t / 320) % 2) : fallP, S.rough));
    else {
      const r = roadAt(LINE), mx = Math.round(r.cx + r.half + 10);
      at(LINE, () => milestone(g, mx, LINE, S.you));
      at(LINE - 8, () => stone(g, mx + 4, LINE - 8, 1, S.rough));
    }
    if (t >= TL.fell - 100 && t < TL.fell + 800) at(LINE + 1, () => {                // the dust as it lands, in whole pixels
      const a = Math.min(1, (TL.fell + 800 - t) / 800), sp = 1 - a;
      for (let i = 0; i < 14; i++) {
        const dx = Math.round((hash(i, 1) - 0.5) * (14 + sp * 18)) + 9, dy = Math.round(hash(i, 2) * (2 + sp * 7));
        px(g, sx + dx, LINE - 2 - dy, 2, 2, 'rgba(196,176,136,' + (0.55 * a).toFixed(2) + ')');
      }
    });
    // your magistrate and his man on your road; their elders beyond the stone; they speak in turn, then the arm goes up
    const talk = n => (t < TL.cut1 && Math.floor(t / 1500) % 2 === n ? (Math.floor(t / 420) % 3 === 2 ? 'half' : 'forward') : 'down');
    // (in the stone's shot your two step back for the workmen)
    const Y = S.P.you, T = S.P.them, fallen = t >= TL.fell, yx = t >= TL.cut1 ? sx - 50 : sx - 34;
    if (!wide) {
      at(264, () => man(Y.lead.spec, yx, 264, 1, { arms: fallen ? 'up' : talk(0), hold: null }));
      if (Y.att) at(270, () => man(Y.att.spec, yx - 16, 270, 1, { arms: 'down' }));
      at(244, () => man(T.lead.spec, sx + 22, 244, -1, { arms: fallen ? 'forward' : talk(1), hold: null }));
      if (T.att) at(240, () => man(T.att.spec, sx + 38, 240, -1, { arms: 'down' }));
    }
    // the workmen: two bearing down on a long lever over a rock, its tip under the stone's foot
    if (t >= TL.cut1 && !wide) {
      const bear = t >= TL.lever && t < TL.fall && Math.floor(t / 320) % 2 === 1;
      const arms = t < TL.fall ? (bear ? 'half' : 'forward') : 'up', W = [[sx - 16, 256], [sx - 27, 259]];
      W.forEach(([x, y], i) => at(y, () => { shadow(x, y); Q.drawPerson(g, Q.person(Object.assign({}, S.work[i], { arms })), x, y, 1, 0); }));
      if (t < TL.fall + 150) at(260, () => {
        const h = Q.handAt(Q.person(Object.assign({}, S.work[1], { arms })), W[1][0], W[1][1], 1, 0);
        const tip = [sx - 3, LINE - 1], end = [h[0] - 5, h[1] - 2], n = Math.ceil(tip[0] - end[0]);
        px(g, sx - 10, LINE - 2, 4, 3, '#8a8676'); px(g, sx - 10, LINE - 2, 4, 1, '#aaa696');            // the rock it turns on
        for (let k = 0; k <= n; k++) { const x = Math.round(end[0] + k), y = Math.round(end[1] + (tip[1] - end[1]) * k / n); px(g, x, y, 1, 1, '#8a6034'); px(g, x, y + 1, 1, 1, '#4a3018'); }
      });
    }
    // the wide shot: both peoples walking the road, a step and a lift in turn; the carts; the driver ahead of the ox,
    // the rope from his hand back to its muzzle
    if (wide) {
      const tau = (t - TL.cut2) / 1000, frame = Math.floor(t / 220) % 2;
      S.movers.forEach(m => {
        const p = moverAt(m, tau), step = Math.floor(t / 190 + (m.phase || 0) * 4) % 2 === 0;
        if (m.kind === 'person') at(p.y, () => { shadow(p.x, p.y); Q.drawPerson(g, Q.person(Object.assign({}, m.spec, { stride: step })), p.x, p.y, m.dir, step ? 0 : 1); });
        else if (m.kind === 'tiny') at(p.y, () => tiny(g, p.x, p.y, 30 * scaleAt(p.y), m.c, step));
        else {
          const sc = cartScale(m, p.y);
          at(p.y, () => cart(g, p.x, p.y, sc, frame, m.owner, m.dir));
          if (m.driver) at(p.y + 1, () => {
            const v = proj(sc, m.dir, 0, 0, DRIVER_Z), x = p.x + Math.round(v[0]), y = p.y + Math.round(v[1]), lift = frame ? 1 : 0;
            const P = Q.person(Object.assign({}, m.driver, { stride: frame === 0 })), h = Q.handAt(P, x, y, 1, lift), mz = proj(sc, m.dir, 0, 0.95, 4.42);
            const e = [p.x + mz[0], p.y + mz[1]], n = Math.ceil(Math.max(Math.abs(e[0] - h[0]), Math.abs(e[1] - h[1])));
            for (let i = 0; i <= n; i++) px(g, Math.round(h[0] + (e[0] - h[0]) * i / n), Math.round(h[1] + (e[1] - h[1]) * i / n + Math.sin(i / n * Math.PI) * 1.5), 1, 1, '#c8b48a');
            shadow(x, y); Q.drawPerson(g, P, x, y, 1, lift);
          });
        }
      });
    }
    figs.sort((a, b) => a.y - b.y).forEach(f => f.draw());
    const wl = II.scene.weatherLook('clear', 'none');
    II.scene.drawAtmosphere(g, { width: SW, height: SH, horizonY: HZ, sky: wl.sky, light: 'dawn', ambient: wl.ambient });
    return S.cv;
  }

  // ── the camera: each shot at one whole-number zoom; the meeting and the stone hold still, the road drifts up a little
  const shotAt = t => (t < TL.cut1 ? 1 : t < TL.cut2 ? 2 : 3);
  function camera(S, t, cw, ch) {
    const shot = shotAt(t), floorK = Math.max(cw / SW, ch / SH);
    const k = Math.max(Math.ceil(floorK), Math.round(cw / SHOT_W[shot]));
    const vw = cw / k, vh = ch / k;
    let x, y;
    if (shot === 1) { x = S.sx - 6 - vw / 2; y = LINE - 12 - vh / 2; }
    else if (shot === 2) { x = S.sx - 4 - vw / 2; y = LINE - 10 - vh / 2; }
    else { const u = ease((t - TL.cut2) / (TL.end - TL.cut2)); x = 250 - vw / 2; y = lerp(SH - vh, SH - vh - 16, u); }
    x = Math.max(0, Math.min(SW - vw, x)); y = Math.max(0, Math.min(SH - vh, y));
    return { shot, k, x: Math.round(x * k), y: Math.round(y * k) };
  }

  II.cutsceneKit.annex = { SW, SH, TL, build, bake, draw, camera, WORDS };
})();
