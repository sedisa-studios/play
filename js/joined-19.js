// js/unit-sprites-card-art.js
// ── The unit card's picture, hand-placed (docs/features/Implemented/unit-cards-v3.md) ──────────────────────────
// One man a card, every pixel placed by hand: the figures are pixel grids (data-unit-cards.js, baked
// from scripts/unit-card-art/), each character a material and a light level, each
// material a ramp of six colours. A great power's own units wear their hand-made ramps; a culture's
// kit names its colours from the palette (pal.tunic, pal.shield …), so every minor wears its kit in
// its own map colours, as in battle (unit-sprites.js paletteFor). Around the man: his kit's land, the
// plate with the tier's numeral, the frame in the tier's metal (I bronze, II silver with rivets, III
// gold with a ruby in its crest; a special porphyry with a gold star; a hired unit iron with a coin).
// II.unitCardArt.paint(ctx, o) takes paintCard's options and answers whether it painted; paintCard
// keeps its own painter for a unit without a figure here, for the warships and the card's back.
(function () {
  const A = window.UNIT_CARD_ART;
  if (!A) return;
  const W = 34, H = 50, PLATE = 39, HZ = 24;
  const WIN = { x0: 2, y0: 2, x1: W - 3, y1: PLATE - 1 };
  const inWin = (x, y) => x >= WIN.x0 && x <= WIN.x1 && y >= WIN.y0 && y <= WIN.y1;
  const KIND = { none: 0, sky: 1, far: 2, ground: 4, fig: 6 };
  // The sprites' legend: a character → [material, level] (k, the outline, is ink at level 0).
  const LEGEND = {
    k: ['ink', 0],
    S: ['skin', 4], s: ['skin', 3], z: ['skin', 2],
    C: ['cloth', 4], c: ['cloth', 3], x: ['cloth', 2], X: ['cloth', 1],
    D: ['cloth2', 4], d: ['cloth2', 3], e: ['cloth2', 2], E: ['cloth2', 1],
    A: ['armour', 4], a: ['armour', 3], b: ['armour', 2], B: ['armour', 1],
    Y: ['metal', 5], M: ['metal', 4], m: ['metal', 3], n: ['metal', 2], N: ['metal', 1],
    P: ['field', 4], p: ['field', 3], q: ['field', 2], Q: ['field', 1],
    W: ['wood', 4], w: ['wood', 3], v: ['wood', 2], V: ['wood', 1],
    I: ['iron', 5], i: ['iron', 4], j: ['iron', 2],
    H: ['hair', 3], h: ['hair', 2],
    R: ['crest', 4], r: ['crest', 3], t: ['crest', 2], T: ['crest', 1],
    G: ['gilt', 5], g: ['gilt', 4], f: ['gilt', 3], F: ['gilt', 2],
    L: ['linen', 5], l: ['linen', 4],
    O: ['coat', 4], o: ['coat', 3], u: ['coat', 2], U: ['coat', 1],
  };
  const METAL = { 1: 'card.bronze', 2: 'card.silver', 3: 'card.gold' };
  const PORPHYRY = 'card.porphyry', GOLD = 'card.gold', RUBY = 'card.ruby', IRON = 'card.iron', COIN = 'card.coin';
  const STAR = ['...##...', '...##...', '########', '.######.', '..####..', '.##..##.', '.#....#.'];

  // A grain in [0, 1), the same every run (the trial's tool/pixel.js hash, so the land matches its bake).
  function hash(a, b, c) {
    let n = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul((c | 0) + 7, 83492791);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  const rgb = h => { const n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)); };
  // Six levels about one colour (as the bake's scripts/unit-card-art/pal.js): the shade cools, the light warms.
  const rampFromHex = c => [mix(c, '#140c1c', 0.76), mix(c, '#140c1c', 0.52), mix(c, '#140c1c', 0.26), c, mix(c, '#fff2c8', 0.24), mix(c, '#fff2c8', 0.5)];
  const PAL_KEYS = ['tunic', 'shield', 'cloak', 'armor', 'helm', 'accent', 'crestColor', 'skin', 'hair', 'leather'];
  // The palette's ramps for a people drawn in a kit: pal.<key>, kit.horse, kit.bow.
  const _palRamps = new Map();
  function palRamps(art, kit) {
    const key = art + '|' + kit;
    let R = _palRamps.get(key);
    if (R) return R;
    const US = window.UnitSprites, pal = Object.assign({ hair: '#3a2010' }, US && US.mergeFaction ? US.mergeFaction(art).pal : {});
    const K = (typeof UNIT_DRAW_KITS !== 'undefined' && (UNIT_DRAW_KITS[kit] || UNIT_DRAW_KITS.neutral)) || {};
    R = {};
    PAL_KEYS.forEach(k => { if (pal[k]) R['pal.' + k] = rampFromHex(pal[k]); });
    R['kit.horse'] = rampFromHex(K.horse || '#6a4828');
    R['kit.bow'] = rampFromHex(K.bow || '#7a4818');
    _palRamps.set(key, R);
    return R;
  }

  // ── the picture: each pixel a ramp's name, a level on it, and what it is ─────────────────────────
  function picture() {
    const r = new Array(W * H).fill(null), l = new Int8Array(W * H), k = new Uint8Array(W * H);
    const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    return {
      r, l, k,
      set(x, y, ramp, lvl, kind) { if (!inb(x, y)) return; const i = y * W + x; r[i] = ramp; l[i] = lvl; if (kind != null) k[i] = kind; },
      shade(x, y, d) { if (inb(x, y) && r[y * W + x]) l[y * W + x] += d; },
      kind(x, y) { return inb(x, y) ? k[y * W + x] : 0; },
      rect(x, y, w, h, ramp, lvl) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, ramp, lvl); },
    };
  }

  // ── the land, the shadow under his feet ───────────────────────────────────────────────────────────
  function land(pic, L) {
    L = L || {};
    const sky = L.sky || 'sky', far = L.far || 'far', ground = L.ground || 'grass';
    [[9, 1], [16, 2], [HZ, 3]].reduce((y0, [until, lvl]) => { for (let y = y0; y < until; y++) for (let x = 0; x < W; x++) pic.set(x, y, sky, lvl, KIND.sky); return until; }, 0);
    const ph = (L.seed || 3) * 0.7, farLvl = L.farLvl == null ? 2 : L.farLvl;
    for (let x = 0; x < W; x++) {
      const top = Math.max(0, Math.round(HZ - (3.5 + 2 * Math.sin(x * 0.21 + ph) + Math.sin(x * 0.53 + ph * 2))));
      for (let y = top; y < HZ; y++) pic.set(x, y, far, farLvl, KIND.far);
    }
    for (let y = HZ; y < PLATE; y++) for (let x = 0; x < W; x++) {
      const n = hash(Math.floor((x + hash(y, 3) * 7) / 4), y, 11);
      pic.set(x, y, ground, y < HZ + 2 ? 2 : n < 0.16 ? 2 : 3, KIND.ground);
    }
    if (L.skyline) skyline(pic, L.skyline, sky, far, farLvl);
  }
  // A kit's far shape over its ridge (land.skyline; the bake's scripts/unit-card-art/land.js): 'kurgan' the open steppe,
  // a flat horizon, a broad barrow with a stone warrior on it; 'peaks' snowy peaks over the valley, the rock and the
  // snow lit on the left; 'mesa' flat-topped cliffs of red sandstone.
  function skyline(pic, shape, sky, far, lvl) {
    const put = (x, y, l) => { if (inWin(x, y)) pic.set(x, y, far, l, KIND.far); };
    if (shape === 'kurgan') {
      for (let y = HZ - 8; y < HZ - 2; y++) for (let x = 0; x < W; x++) if (inWin(x, y)) pic.set(x, y, sky, 3, KIND.sky);
      for (let y = HZ - 2; y < HZ; y++) for (let x = 0; x < W; x++) put(x, y, lvl);
      for (let x = 3; x <= 19; x++) { const top = HZ - 2 - Math.round(5.5 * Math.sin(Math.PI * (x - 3) / 16)); for (let y = top; y < HZ - 1; y++) put(x, y, x < 11 ? lvl + 1 : lvl - 1); }
      for (let y = HZ - 11; y <= HZ - 8; y++) put(11, y, lvl - 2);
      put(10, HZ - 10, lvl - 2); put(12, HZ - 10, lvl - 2);
    } else if (shape === 'peaks') {
      for (const [cx, top, half] of [[6, HZ - 14, 10], [20, HZ - 19, 13], [31, HZ - 12, 9]]) for (let y = top; y < HZ; y++) {
        const w = Math.round((y - top) * half / (HZ - top)), snow = (y - top) < (HZ - top) * 0.38 + ((y * 7) % 3 === 0 ? 1 : 0);
        for (let x = cx - w; x <= cx + w; x++) put(x, y, snow ? (x <= cx ? 5 : 4) : (x <= cx ? lvl : lvl - 1));
      }
    } else if (shape === 'mesa') {
      for (const [x0, x1, top] of [[2, 12, HZ - 9], [20, 31, HZ - 7]]) for (let x = x0; x <= x1; x++) {
        for (let y = top + (x === x0 || x === x1 ? 1 : 0); y < HZ; y++) put(x, y, x > x1 - 3 ? lvl - 1 : (y === top ? lvl + 2 : lvl + 1));
      }
    }
  }
  function footShadow(pic, cx, foot, rx) {
    for (let y = foot - 1; y <= foot + 1; y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - foot) / 1.5) ** 2;
      if (d <= 1 && pic.kind(x, y) === KIND.ground && inWin(x, y)) pic.shade(x, y, -1);
    }
  }
  // the man: his rows, each character its material's ramp at its level
  function stamp(pic, rows, x0, y0, map) {
    for (let j = 0; j < rows.length; j++) {
      const row = A.rows[rows[j]];
      for (let i = 0; i < row.length; i++) {
        const e = LEGEND[row[i]], X = x0 + i, Y = y0 + j;
        if (!e || !inWin(X, Y)) continue;
        pic.set(X, Y, map[e[0]], e[1], KIND.fig);
      }
    }
  }

  // ── the frame's shadow on the picture, the plate, the frame (the trial's cards2/shell.js) ─────────
  function frameShadow(pic) {
    for (let x = WIN.x0; x <= WIN.x1; x++) pic.shade(x, WIN.y0, -1);
    for (let y = WIN.y0 + 1; y <= WIN.y1; y++) pic.shade(WIN.x0, y, -1);
  }
  function plate(pic, tier, m) {
    pic.rect(2, PLATE, W - 4, 1, m, 0);
    pic.rect(2, PLATE + 1, W - 4, 1, m, 4);
    pic.rect(2, PLATE + 2, W - 4, H - PLATE - 5, m, 3);
    pic.rect(2, H - 3, W - 4, 1, m, 1);
    pic.set(2, PLATE + 1, m, 5);
    const x0 = 4, y0 = PLATE + 3, w = tier * 2 + 1;
    pic.rect(x0, y0, w, 1, m, 1); pic.rect(x0, y0 + 3, w, 1, m, 1);
    for (let i = 0; i < tier; i++) pic.rect(x0 + 1 + i * 2, y0 + 1, 1, 2, m, 0);
    pic.rect(x0, y0 + 4, w, 1, m, 5);
  }
  function rim(pic, m) {
    pic.rect(0, 0, W, 1, m, 0); pic.rect(0, H - 1, W, 1, m, 0); pic.rect(0, 0, 1, H, m, 0); pic.rect(W - 1, 0, 1, H, m, 0);
    pic.rect(1, 1, W - 2, 1, m, 4); pic.rect(1, 1, 1, H - 2, m, 4);
    pic.rect(1, H - 2, W - 2, 1, m, 1); pic.rect(W - 2, 1, 1, H - 2, m, 1);
    pic.set(1, 1, m, 5); pic.set(W - 2, 1, m, 3); pic.set(1, H - 2, m, 3);
  }
  function rivets(pic, m) { [[3, 3], [W - 5, 3]].forEach(([x, y]) => { pic.set(x, y, m, 5); pic.set(x + 1, y, m, 3); pic.set(x, y + 1, m, 3); pic.set(x + 1, y + 1, m, 1); }); }
  function frame(pic, tier, special, hired) {
    if (special) {
      rim(pic, PORPHYRY);
      if (tier >= 2) rivets(pic, GOLD);
      pic.rect(12, 0, 10, 8, PORPHYRY, 0); pic.rect(13, 0, 8, 7, PORPHYRY, 1);
      STAR.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') pic.set(13 + x, y, GOLD, y >= 5 ? 2 : (y < 3 || x < 4) ? 5 : 3); }));
      if (tier >= 3) { pic.set(16, 3, RUBY, 5); pic.set(17, 3, RUBY, 3); }
      return;
    }
    const m = hired ? IRON : METAL[tier];
    rim(pic, m);
    if (tier >= 2) rivets(pic, m);
    if (hired) {                                  // a hired unit's coin, at every tier
      pic.rect(13, 0, 8, 5, IRON, 0); pic.rect(14, 0, 6, 4, IRON, 2);
      pic.rect(16, 0, 2, 1, COIN, 4); pic.rect(15, 1, 4, 2, COIN, 2); pic.rect(16, 3, 2, 1, COIN, 1);
      pic.set(16, 1, COIN, 5); pic.set(15, 1, COIN, 4); pic.set(17, 2, COIN, 1);
    } else if (tier >= 3) {
      pic.rect(13, 0, 8, 4, m, 0); pic.rect(14, 0, 6, 3, m, 3); pic.rect(14, 0, 6, 1, m, 4); pic.set(14, 1, m, 4);
      pic.rect(16, 1, 2, 2, RUBY, 3); pic.set(16, 1, RUBY, 5); pic.set(17, 2, RUBY, 1);
    }
  }

  // ── which figure: a special's own; a hired line's own figure in its band's kit; else its kit's man ──
  const _owner = {};   // a special's id → its people
  function specialPeople(id) {
    if (!(id in _owner)) {
      const S = typeof SPECIAL_UNITS !== 'undefined' ? SPECIAL_UNITS : {};
      const k = Object.keys(S).find(x => S[x] && S[x].id === id);
      if (!k) return null;   // (a second special of another date's: not here yet, so not remembered)
      _owner[id] = S[k].of || k;
    }
    return _owner[id];
  }
  /** The people whose placed figure a second special borrows (its `card`: 218's royal elephants, Carthage's), or null. */
  const lentCard = id => ((II.armies && II.armies.specialById && II.armies.specialById(id)) || {}).card || null;
  function bandFigure(band, cls) {
    const b = band && typeof MERC_POOL !== 'undefined' ? MERC_POOL.find(p => p.id === band) : null;
    const line = b && (b.units || []).find(l => l.cls === cls && l.figure);
    return line ? line.figure : null;
  }
  function figureKey(o, tier) {
    if (o.special) {
      const p = lentCard(o.special) || specialPeople(o.special);
      return p && A.figures[p + '|special|' + tier] ? p + '|special|' + tier : null;
    }
    const art = o.art || o.fid, kit = typeof resolveBattleSpriteId === 'function' ? resolveBattleSpriteId(art) : art;
    const US = window.UnitSprites, look = o.figure || bandFigure(o.band, o.cls) || (US && US.unitLook ? US.unitLook(o.fid, o.cls) : null);
    const tries = (look && look !== 'own' ? [kit + '|fig:' + look + '|' + tier] : []).concat(kit + '|' + o.cls + '|' + tier);
    return tries.find(k => A.figures[k]) || null;
  }

  // ── the card, painted once a look and kept ─────────────────────────────────────────────────────────
  const _cards = new Map(), CACHE_MAX = 400;
  function render(o, tier, key) {
    const F = A.figures[key], lent = o.special && lentCard(o.special), kit = lent ? specialPeople(o.special) : key.split('|')[0], art = o.special ? kit : (o.art || o.fid);
    const pic = picture(), rows = F.r, w = A.rows[rows[0]].length, h = rows.length;
    land(pic, A.lands[kit] || A.lands.neutral);
    const cx = 17 + F.x;
    footShadow(pic, cx, 37 + F.y, F.w ? 11 : 7);
    stamp(pic, rows, Math.round(cx - w / 2), 38 + F.y - h, A.maps[F.m]);
    frameShadow(pic);
    plate(pic, tier, o.special ? PORPHYRY : o.hired ? IRON : METAL[tier]);
    frame(pic, tier, !!o.special, !!o.hired && !o.special);
    const pal = palRamps(art, kit);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    for (let y = 0; y < H; y++) {
      let run = null, x0 = 0;
      for (let x = 0; x <= W; x++) {
        let c = null;
        if (x < W) {
          const i = y * W + x, name = pic.r[i];
          const R = name && (A.ramps[name] || pal[name]);
          if (R) c = R[Math.max(0, Math.min(R.length - 1, pic.l[i]))];
        }
        if (c !== run) {
          if (run) { g.fillStyle = run; g.fillRect(x0, y, x - x0, 1); }
          run = c; x0 = x;
        }
      }
    }
    return cv;
  }
  /** Paint a unit card's picture (paintCard's options) on a 34 × 50 canvas; false when there is no hand-placed figure
   *  for it (paintCard then paints it as before). */
  function paint(ctx, o) {
    const tier = Math.max(1, Math.min(3, Number(o.tier) || 1)), key = figureKey(o, tier);
    if (!key) return false;
    const ck = [key, o.special ? (lentCard(o.special) ? o.special : '') : (o.art || o.fid), o.hired ? 'h' : '', o.special ? 's' : ''].join('|');
    let cv = _cards.get(ck);
    if (!cv) {
      cv = render(o, tier, key);
      _cards.set(ck, cv);
      if (_cards.size > CACHE_MAX) _cards.delete(_cards.keys().next().value);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, 0, 0);
    return true;
  }

  window.II = window.II || {};
  II.unitCardArt = { paint, figureKey };
})();

;
// js/general-portraits.js
// ── General portraits — code-drawn pixel busts ────────────────────────────────
// docs/features/Implemented/faction-flavour.md §9 F2c (a little more detail in 2026-10: hair in strands, folds, a belt,
// crest strands, the dome's light, rivets; a distant ridge, clouds, sun and moon). A 40×48 logical-px bust painted into a
// pixel buffer, outlined, and handed out as a cached data URL (the frames in
// army-bar.css / generals.css / strategy-modal.css scale it up, pixelated).
//
// Who a bust looks like: the general's faction — its culture picks the parts
// (headgear, hair, beard), its battle palette (FACTION_PAL / paletteFor) the colours,
// and the general's id one of the culture's variants and a face: which way he looks
// (three-quarter view, left or right), his gaze, brows and mouth, the nose, a scar.
// His level band dresses him: a tunic, then his people's armour, shoulder guards and
// trim, then gilding (ARMOUR; the bands are the rank titles'). His age greys him in four steps, from 40
// (II.generals.age; docs/features/generals-and-late-game.md §3). Behind him: a dusk, day
// or night sky, his people's horizon and his faction's standard (HOST_STANDARDS,
// painted from map-hosts.js STANDARDS). A faction's flavour
// can name a general to a bust of its own (FACTION_FLAVOUR namedPortraits — Caesar).

(function () {
  const W = 40, H = 48, CX = 20;

  // Variants per culture: head (bare / galea / boeotian / phrygian / tiara / cone /
  // hood / laurel), crest, hair colour (null → the palette's, else the culture default),
  // hair style (short / curly / long / spiky / ringlets / receding), beard (none /
  // stubble / short / full / moustache), torc, band (a cord of its own colour, else the
  // accent), skin shift (− darker, + lighter).
  const SETS = {
    italic: [
      { head: 'galea', crest: true,  hair: '#3a2010', style: 'short', beard: 'none' },
      { head: 'galea', crest: true,  hair: '#2a1808', style: 'short', beard: 'stubble', skin: -0.06 },
      { head: 'galea', crest: false, hair: '#5a3418', style: 'short', beard: 'short' },
      { head: 'bare',  hair: '#2a1808', style: 'short', beard: 'none' },
      { head: 'bare',  hair: '#a09488', style: 'receding', beard: 'stubble', skin: 0.04 },
      { head: 'bare',  hair: '#4a2a14', style: 'curly', beard: 'none', skin: -0.04 },
    ],
    greek: [
      { head: 'boeotian', hair: '#3a2010', style: 'curly', beard: 'short' },
      { head: 'phrygian', crest: true, hair: '#2a1808', style: 'curly', beard: 'full' },
      { head: 'bare', hair: '#4a2a14', style: 'curly', beard: 'full', skin: -0.04 },
      { head: 'boeotian', hair: '#1a0e04', style: 'short', beard: 'none' },
      { head: 'phrygian', crest: false, hair: '#8a8078', style: 'curly', beard: 'full', skin: 0.03 },
      { head: 'bare', hair: '#2a1808', style: 'short', beard: 'none' },
    ],
    celtic: [
      { head: 'bare', hair: '#d0a050', style: 'long', beard: 'moustache', torc: true },
      { head: 'galea', crest: false, hair: '#b06828', style: 'long', beard: 'moustache', torc: true },
      { head: 'bare', hair: '#a8481c', style: 'long', beard: 'full', torc: true, skin: 0.03 },
      { head: 'bare', hair: '#e0c890', style: 'spiky', beard: 'moustache', torc: true },
      { head: 'bare', hair: '#5a3418', style: 'long', beard: 'full', torc: false },
    ],
    eastern: [
      { head: 'tiara', hair: '#1a0e04', style: 'curly', beard: 'full' },
      { head: 'tiara', tiara: 'accent', hair: '#2a1808', style: 'curly', beard: 'full', skin: -0.05 },
      { head: 'bare', hair: '#1a0e04', style: 'long', beard: 'full', band: true },
      { head: 'tiara', hair: '#8a8078', style: 'curly', beard: 'full', skin: 0.02 },
      { head: 'bare', hair: '#2a1808', style: 'curly', beard: 'short', band: true },
    ],
    punic: [
      { head: 'cone', hair: '#1a0e04', style: 'ringlets', beard: 'full' },
      { head: 'bare', hair: '#2a1808', style: 'ringlets', beard: 'full', skin: -0.05 },
      { head: 'cone', hair: '#2a1808', style: 'ringlets', beard: 'short' },
      { head: 'boeotian', hair: '#1a0e04', style: 'curly', beard: 'full' },
      { head: 'bare', hair: '#6a5a50', style: 'ringlets', beard: 'full', skin: 0.02 },
    ],
    // the steppe: the pointed felt hood, some dyed; long hair, full beards, gold torcs
    steppe: [
      { head: 'hood', hair: '#5a3418', style: 'long', beard: 'full', torc: true },
      { head: 'hood', hood: 'tunic', hair: '#3a2010', style: 'long', beard: 'full' },
      { head: 'bare', hair: '#7a4a22', style: 'long', beard: 'full', band: true, torc: true },
      { head: 'hood', hair: '#8a8078', style: 'long', beard: 'full', skin: 0.02 },
      { head: 'hood', hood: 'tunic', hair: '#a8702c', style: 'long', beard: 'moustache', torc: true, skin: 0.03 },
    ],
    // the Arabs: bare-headed, the long hair bound with a cord, red or undyed
    arab: [
      { head: 'bare', hair: '#1a0e04', style: 'long', beard: 'full', band: true, cord: '#9a2a1a' },
      { head: 'bare', hair: '#24160c', style: 'long', beard: 'short', band: true, cord: '#9a2a1a', skin: -0.05 },
      { head: 'bare', hair: '#1a0e04', style: 'ringlets', beard: 'full', band: true, cord: '#e8dcc0' },
      { head: 'bare', hair: '#6a5a50', style: 'long', beard: 'full', band: true, cord: '#9a2a1a', skin: 0.02 },
      { head: 'bare', hair: '#2a1808', style: 'long', beard: 'stubble', band: true, cord: '#e8dcc0', skin: -0.04 },
    ],
    // the Nile's: shaven chins under the black wig, some with a band round it
    egyptian: [
      { head: 'bare', hair: '#140c08', style: 'long', beard: 'none', skin: -0.05 },
      { head: 'bare', hair: '#140c08', style: 'ringlets', beard: 'none', band: true, cord: '#e0b040', skin: -0.08 },
      { head: 'bare', hair: '#1a0e04', style: 'short', beard: 'none', skin: -0.05 },
      { head: 'bare', hair: '#140c08', style: 'long', beard: 'none', band: true, cord: '#2ea8bc', skin: -0.04 },
    ],
    neutral: [
      { head: 'bare', hair: '#3a2010', style: 'short', beard: 'short' },
      { head: 'bare', hair: '#1a0e04', style: 'curly', beard: 'full' },
      { head: 'bare', hair: '#8a5a2a', style: 'long', beard: 'none' },
      { head: 'bare', hair: '#7a7068', style: 'receding', beard: 'full' },
    ],
  };
  // Cultures without a set of their own borrow the nearest one.
  const BORROW = { iberian: 'punic', numidian: 'punic', germanic: 'celtic', dacian: 'celtic', illyrian: 'greek',
    caucasian: 'eastern' };
  // Named busts (FACTION_FLAVOUR namedPortraits → id).
  const NAMED = {
    caesar: { set: 'italic', head: 'laurel', hair: '#3a2a18', style: 'receding', beard: 'none', skin: 0.02,
              face: { facing: 'left', gaze: 'ahead', brow: 'level', mouth: 'smirk', nose: 'long' } },
  };
  // Faces, picked by the general's id (one slot each, independently).
  const FACES = {
    facing: ['left', 'right'],
    gaze:   ['ahead', 'ahead', 'viewer', 'narrow'],
    brow:   ['level', 'stern', 'stern', 'raised'],
    mouth:  ['line', 'frown', 'smirk', 'grim', 'line', 'open'],
    nose:   ['', 'long', 'small', ''],
  };
  // His age, in four steps (docs/features/generals-and-late-game.md §3): under 40, his 40s, his 50s, 60 and over.
  const ageStep = age => age >= 60 ? 3 : age >= 50 ? 2 : age >= 40 ? 1 : 0;
  // Grey for each tone of the hair [lit, mid, shadow]: greying (40s, 50s), then grey to white (60 and over).
  const GREY = [['#e0dcd4', '#b4aea6', '#7c766e'], ['#f0ece4', '#d2cec6', '#9e9890']];
  // The looks drawn grey-haired: a dark head of hair instead, greyed by his years like any other.
  const GREY_LOOKS = ['#a09488', '#8a8078', '#7a7068', '#6a5a50'];
  // His people's armour, from Lv 3 (below that, a tunic).
  const ARMOUR = { italic: 'muscle', greek: 'muscle', illyrian: 'muscle', celtic: 'mail', germanic: 'mail',
    dacian: 'mail', iberian: 'mail', eastern: 'scale', punic: 'linen', numidian: 'linen',
    steppe: 'scale', caucasian: 'scale', arab: 'linen', egyptian: 'linen' };
  // Skies: top, middle, horizon.
  const SKIES = [
    ['#1c2638', '#4a4a58', '#8a6a58'],   // dusk
    ['#24344a', '#4a5a6a', '#7a7a70'],   // a hazy day
    ['#0e1626', '#1c2840', '#34405a'],   // night
  ];
  // The horizon behind the bust, by culture.
  const HORIZON = { italic: 'temple', greek: 'temple', illyrian: 'temple', celtic: 'pines', germanic: 'pines',
    dacian: 'pines', eastern: 'dunes', punic: 'sea', numidian: 'dunes', iberian: 'hills',
    steppe: 'kurgan', caucasian: 'peaks', arab: 'rocks', egyptian: 'dunes' };

  // ── colour helpers ──
  const _rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const _hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const shade = (h, f) => _hex(_rgb(h).map(v => f < 0 ? v * (1 + f) : v + (255 - v) * f));

  // ── the pixel buffer ──
  function buffer() {
    const px = new Array(W * H).fill(null);
    const set = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H && c) px[y * W + x] = c; };
    const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };
    const row = (y, x0, x1, c) => { for (let x = x0; x <= x1; x++) set(x, y, c); };
    return { px, set, rect, row, get: (x, y) => (x >= 0 && x < W && y >= 0 && y < H) ? px[y * W + x] : null };
  }

  // The head in three-quarter view, looking left: per row from y = 13 (crown) to 31
  // (chin), its left edge (the face — brow, nose, chin) and right edge (the back of
  // the skull), inclusive.
  const HEAD_Y0 = 13;
  const HEAD_L = [17, 15, 14, 13, 13, 13, 13, 13, 13, 13, 13, 12, 13, 13, 13, 14, 14, 15, 16];
  const HEAD_R = [23, 25, 26, 27, 27, 28, 28, 28, 28, 28, 28, 27, 27, 27, 26, 26, 25, 24, 23];
  const headL = y => HEAD_L[Math.max(0, y - HEAD_Y0)], headR = y => HEAD_R[Math.max(0, y - HEAD_Y0)];
  const EAR = 23;   // the near ear's column; hair and beard stop short of it

  function paint(v, pal, f) {
    const B = buffer();
    const skin = shade(pal.skin || '#d8a878', v.skin || 0), skinD = shade(skin, -0.18), skinL = shade(skin, 0.12);
    const hair0 = v.hair || pal.hair || '#3a2010';
    const hair = GREY_LOOKS.indexOf(hair0) >= 0 ? '#3a2a1c' : hair0, hairD = shade(hair, -0.3), hairL = shade(hair, 0.2);
    const cloak = pal.cloak, metal = pal.helm || '#c0c0c0', metalD = shade(metal, -0.3), metalL = shade(metal, 0.35);
    const accent = pal.accent || '#e0c060';
    const lip = shade(skin, -0.32);

    // shoulders and chest: the cloak, then what his rank has earned him
    const gold = '#e0b040', goldD = '#a07818', rank = f.rank || 0;
    for (let y = 36; y < H; y++) {
      const w = Math.round(9 + (y - 36) * 1.0);
      B.row(y, CX - w, CX + w - 1, cloak);
      B.set(CX - w, y, rank >= 3 ? gold : shade(cloak, -0.25));
      if (rank >= 3) B.set(CX + w - 1, y, goldD);                      // a gold-bordered cloak
    }
    const kit = rank === 0 ? 'tunic' : (f.armour || 'linen');
    const plate = kit === 'tunic' ? pal.tunic : kit === 'linen' ? '#d8ccb0' : kit === 'mail' ? '#8a8a90'
      : rank >= 3 ? shade(gold, -0.1) : (pal.armor || pal.tunic);
    for (let y = 38; y < H; y++) {
      const w = Math.round(5 + (y - 38) * 0.6);
      for (let x = CX - w; x <= CX + w - 1; x++) {
        let c = plate;
        if (kit === 'mail') c = (x + y) & 1 ? plate : shade(plate, -0.25);
        else if (kit === 'scale') c = (x + (y >> 1)) % 3 === 0 ? shade(plate, -0.3) : plate;
        else if (kit === 'muscle' && ((y === 41 && x !== CX - 1 && x !== CX) || (x === CX - 1 && y > 42))) c = shade(plate, -0.22);   // pectorals, the line of the belly
        else if (kit === 'linen' && (x === CX - 3 || x === CX + 2)) c = shade(plate, -0.25);   // shoulder straps
        B.set(x, y, c);
      }
    }
    if (kit === 'tunic') { B.row(45, CX - 9, CX + 8, shade(plate, -0.4)); B.set(CX - 2, 45, accent); }     // a belt and its buckle
    if (kit === 'linen') B.row(45, CX - 9, CX + 8, shade(plate, -0.35));                        // the girdle
    if (kit === 'muscle') { B.set(CX - 4, 40, shade(plate, 0.3)); B.set(CX - 3, 40, shade(plate, 0.3)); }   // the light on the near breast
    B.row(38, CX - 5, CX + 4, rank >= 3 ? gold : rank >= 2 ? accent : shade(plate, 0.2));   // the neckline, trimmed with rank
    if (rank >= 2) {                                                                          // shoulder guards
      B.rect(CX - 10, 37, 3, 3, shade(plate, -0.05)); B.rect(CX + 7, 37, 3, 3, shade(plate, -0.25));
      B.row(40, CX - 10, CX - 8, rank >= 3 ? gold : accent); B.row(40, CX + 7, CX + 9, rank >= 3 ? goldD : accent);
    }
    if (rank >= 3) [[-2, 43], [1, 43], [-2, 46], [1, 46]].forEach(([dx, y]) => B.set(CX + dx, y, '#f4d870'));   // phalerae
    for (let y = 37; y <= 46; y++) {                                                          // two folds in the cloak
      B.set(CX - 12 + Math.floor((y - 37) / 3), y + 3, shade(cloak, -0.22));
      B.set(CX + 11 + Math.floor((y - 37) / 3), y + 2, shade(cloak, -0.3));
    }
    B.rect(CX - 8, 37, 2, 2, rank >= 3 ? gold : accent);                                     // the brooch
    B.set(CX - 8, 37, rank >= 3 ? '#f4d870' : shade(accent, 0.35));
    // neck, set back under the jaw
    B.rect(18, 31, 7, 6, skin);
    B.row(31, 18, 21, skinD); B.rect(18, 32, 1, 3, skinD);
    if (v.torc) {
      B.row(34, 16, 25, '#e0b040'); B.row(35, 17, 24, '#a07818');
      B.rect(16, 34, 1, 2, '#f0d070');
    }
    // long hair falls down the back
    if (v.style === 'long' || v.style === 'ringlets') {
      for (let y = 18; y < (v.style === 'long' ? 38 : 33); y++) {
        const r = Math.min(29, 27 + Math.floor((y - 18) / 6));
        for (let x = 24; x <= r; x++) B.set(x, y, x === r ? hairD : (v.style === 'ringlets' ? (x + (y >> 1)) % 2 : x % 2) ? hair : hairD);
      }
    }
    // head
    for (let y = HEAD_Y0; y <= 31; y++) {
      const l = headL(y), r = headR(y);
      B.row(y, l, r, skin);
      B.set(r, y, skinD); B.set(r - 1, y, skinD);
      if (y > 16 && y < 27) B.set(l, y, skinL);
    }
    B.row(24, 11, 12, skin); B.set(13, 25, skinD);                   // the nose, past the far cheek
    B.rect(14, 21, 1, 3, skinD);                                      // its bridge
    B.rect(EAR, 21, 2, 4, skin); B.rect(EAR, 22, 1, 2, skinD);       // the near ear
    B.rect(20, 25, 2, 2, skinD);                                      // cheekbone shadow
    if (f.nose === 'long') { B.set(10, 24, skin); B.set(11, 23, skin); }   // a long, hooked nose
    if (f.nose === 'small') B.set(11, 24, null);
    // beard
    const jaw = y => Math.min(headR(y), EAR - 1);
    if (v.beard === 'stubble') for (let y = 29; y <= 31; y++) for (let x = headL(y); x <= jaw(y); x += 2) B.set(x + (y & 1), y, shade(skin, -0.14));
    if (v.beard === 'short' || v.beard === 'full') {
      const y1 = v.beard === 'full' ? 34 : 31;
      for (let y = 26; y <= y1; y++) {
        if (y <= 31) B.row(y, headL(y), jaw(y), y < 27 ? hairD : hair);
        else B.row(y, 14 + (y - 31), 21 - (y - 31), hair);
      }
      B.rect(EAR - 1, 21, 1, 5, hairD);                               // sideburn
      for (let y = 27; y <= Math.min(31, y1); y++) B.set(headL(y), y, hairL);   // lit along the face's edge
      if (y1 > 31) B.row(y1, 14 + (y1 - 31), 21 - (y1 - 31), hairD);  // its hem
      if (v.style === 'ringlets' || v.style === 'curly') for (let y = 29; y <= y1; y += 2) for (let x = 15; x < 22; x += 3) B.set(x + (y & 2 ? 1 : 0), y, hairL);
    }
    if (v.beard === 'moustache') {
      B.row(27, 13, 17, hair); B.rect(13, 28, 1, 3, hair); B.rect(17, 28, 1, 2, hairD);
    }
    // the face: brows, eyes (the far one a pupil), mouth, and what a life has left on it
    const ink = '#1a1008', brow = hairD;
    if (f.brow === 'stern') { B.set(13, 20, brow); B.set(14, 21, brow); B.row(21, 16, 17, brow); B.row(20, 18, 19, brow); }
    else if (f.brow === 'raised') { B.row(19, 13, 14, brow); B.set(16, 20, brow); B.row(19, 17, 18, brow); B.set(19, 20, brow); }
    else { B.row(20, 13, 14, brow); B.row(20, 16, 19, brow); }
    B.set(14, 22, ink);
    if (f.gaze === 'viewer') { B.set(17, 22, '#f4ecd8'); B.set(18, 22, ink); }
    else if (f.gaze === 'narrow') { B.row(22, 17, 18, ink); B.row(21, 17, 18, skinD); }
    else { B.set(17, 22, ink); B.set(18, 22, '#f4ecd8'); }
    if (f.mouth === 'frown') { B.set(14, 29, lip); B.set(15, 28, lip); B.set(16, 29, lip); }
    else if (f.mouth === 'smirk') { B.row(28, 14, 15, lip); B.set(16, 27, lip); }
    else if (f.mouth === 'grim') B.row(28, 13, 17, shade(skin, -0.45));
    else if (f.mouth === 'open') { B.row(28, 14, 16, '#3a1010'); B.set(15, 29, '#3a1010'); B.row(27, 14, 16, lip); }
    else B.row(28, 14, 16, lip);
    if (f.scar) { B.set(19, 23, '#e8c0a8'); B.set(20, 24, '#e8c0a8'); B.set(21, 25, '#c89078'); }
    if (f.woad) B.row(25, 17, 21, '#3a5ab0');
    if (f.earring) B.set(EAR, 25, '#f0c040');
    // hair: the crown, and the back of the head behind the ear
    const crown = (y0, y1) => { for (let y = y0; y <= y1; y++) for (let x = y < HEAD_Y0 ? 18 : headL(y); x <= (y < HEAD_Y0 ? 23 : headR(y)); x++) B.set(x, y, y === y0 || (y === y0 + 1 && x % 3 === 0 && x < 24) ? hairL : hair); };
    // (above the ear the hair runs from the sideburn back; below it, only behind the ear)
    const back = y1 => { for (let y = 16; y <= y1; y++) for (let x = y <= 20 ? EAR - 1 : EAR + 2; x <= headR(Math.min(31, y)); x++) B.set(x, y, x === headR(Math.min(31, y)) || (x + (y >> 1)) % 3 === 0 ? hairD : hair); };
    if (v.head === 'bare' || v.head === 'laurel') {
      if (v.style === 'receding') { crown(13, 14); B.row(15, 20, headR(15), hair); back(22); }
      else if (v.style === 'spiky') { crown(12, 16); for (let x = 15; x < 27; x += 2) B.rect(x, 8 + (x & 2 ? 1 : 0), 1, 4, hairL); back(24); }
      else { crown(12, v.style === 'short' ? 15 : 16); back(v.style === 'short' ? 23 : 26); }
      if (v.style === 'curly' || v.style === 'ringlets') for (let x = 16; x < 27; x += 2) B.set(x, 12, hairL);
      if (v.band) { const cord = v.cord || accent; B.row(16, 13, 28, cord); B.rect(28, 17, 1, 3, cord); }
    } else if (v.style === 'long' || v.style === 'ringlets') {
      back(26);
    }
    if (v.head === 'laurel') {
      for (let x = 13; x <= 27; x++) B.set(x, 14 + (x < 16 ? 1 : 0), (x & 1) ? '#4a8a30' : '#70b048');
      B.set(13, 16, '#4a8a30'); B.set(27, 15, '#70b048');
    }
    // headgear — the cheek guard on the near side, the neck guard behind
    const dome = (y0, y1, col) => { for (let y = y0; y <= y1; y++) { const l = Math.max(12, 17 - (y - y0) * 2), r = Math.min(28, 23 + (y - y0) * 2); B.row(y, l, r, col); B.set(l + 1, y, metalL); B.set(r, y, metalD); } };
    if (v.head === 'galea') {
      dome(9, 17, metal);
      B.row(17, 12, 28, metalD); B.row(18, 12, 28, accent);
      B.rect(20, 19, 4, 8, metal); B.rect(23, 19, 1, 8, metalD);      // cheek guard
      B.rect(25, 19, 5, 3, metalD); B.row(19, 25, 29, metal);          // neck guard
      B.rect(20, 7, 2, 2, metalD);                                      // crest knob
      B.set(15, 11, shade(metal, 0.6)); B.set(16, 10, shade(metal, 0.6));   // the light on the dome
      B.set(21, 20, metalL); B.set(21, 24, metalL);                     // rivets on the cheek guard
      if (v.crest) for (let y = 3; y <= 8; y++) for (let x = 17 - Math.min(1, y - 3); x <= 25 + Math.min(1, y - 3); x++) B.set(x, y, y < 5 ? shade(pal.crestColor, 0.2) : x % 2 ? pal.crestColor : shade(pal.crestColor, -0.2));
    } else if (v.head === 'boeotian') {
      dome(9, 15, metal);
      B.set(15, 11, shade(metal, 0.6)); B.set(16, 10, shade(metal, 0.6));   // the light on the dome
      B.row(16, 8, 31, metalD); B.row(17, 10, 30, metal); B.row(16, 9, 15, metalL);
    } else if (v.head === 'phrygian') {
      dome(9, 17, metal);
      for (let y = 5; y <= 9; y++) B.row(y, 11 + (y - 5), 14 + (y - 5) * 2, y === 5 ? metalL : metal);   // the forward-curling peak
      B.row(17, 12, 28, accent);
      B.rect(20, 18, 4, 7, metal); B.rect(23, 18, 1, 7, metalD);
      B.set(21, 19, metalL); B.set(21, 23, metalL);                     // rivets on the cheek guard
      if (v.crest) for (let y = 6; y <= 9; y++) B.row(y, 22, 25, pal.crestColor);
    } else if (v.head === 'tiara') {
      const cap = v.tiara === 'accent' ? accent : pal.tunic, capD = shade(cap, -0.3);
      const TL = [18, 17, 16, 15, 15, 15, 14, 14, 14, 14, 14, 13, 13, 13], TR = [22, 23, 24, 26, 26, 26, 27, 27, 27, 27, 27, 28, 28, 28];
      for (let y = 4; y <= 17; y++) { B.row(y, TL[y - 4], TR[y - 4], cap); B.set(TR[y - 4], y, capD); }
      B.row(15, 13, 28, accent); B.row(16, 13, 28, shade(accent, -0.25));
      for (let x = 15; x < 27; x += 3) B.set(x, 10, accent);           // stitched studs
      B.rect(23, 17, 6, 10, cap); B.rect(28, 17, 1, 10, capD);          // the flap over ear and nape
    } else if (v.head === 'hood') {
      // the steppe's pointed felt hood: a tall cone, its tip falling back, gold plaques sewn on it, a trimmed edge over
      // the brow, the lappet down over the ear and cheek to the jaw
      const cap = v.hood === 'tunic' ? pal.tunic : (pal.helm || '#d6c49a'), capD = shade(cap, -0.28), capL = shade(cap, 0.18);
      const HL = [25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 13, 13], HR = [26, 27, 27, 27, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
      for (let y = 2; y <= 16; y++) { B.row(y, HL[y - 2], HR[y - 2], cap); B.set(HL[y - 2], y, capL); B.set(HR[y - 2], y, capD); }
      B.row(15, 13, 28, accent); B.row(16, 13, 28, shade(accent, -0.25));
      [[23, 5], [21, 8], [25, 8], [19, 11], [23, 11], [27, 11]].forEach(([x, y]) => B.set(x, y, gold));
      B.rect(23, 17, 6, 12, cap); B.rect(28, 17, 1, 12, capD); B.rect(23, 17, 1, 12, capL);
      B.row(28, 23, 28, shade(accent, -0.25));
    } else if (v.head === 'cone') {
      const cap = pal.tunic, capD = shade(cap, -0.3);
      for (let y = 8; y <= 16; y++) { const w = Math.min(7, Math.max(2, Math.round(2 + (y - 8) * 0.75))); B.row(y, 21 - w, 21 + w, cap); B.set(21 + w, y, capD); }
      B.row(16, 13, 28, accent);
    }

    // His years (f.age, 0–3), over whatever he wears: in his 40s grey at the temples and flecks in the beard;
    // in his 50s hair and beard half grey, a lined brow; from 60 grey to white, the hairline back (bare-headed),
    // a second line on the brow, lines round the eyes. A helmet hides what it covers.
    const step = f.age || 0;
    if (step) {
      const tone = new Map([[hairL, 0], [hair, 1], [hairD, 2]]), stub = shade(skin, -0.14);
      const g = GREY[step >= 3 ? 1 : 0];
      const mix = (a, b, t) => _hex(_rgb(a).map((c, i) => c + (_rgb(b)[i] - c) * t));
      // a grey hair here or not: the same for him every time, different from man to man
      const fleck = (x, y) => { let n = Math.imul(x * 73856093 ^ y * 19349663 ^ (f.seed || 0), 1274126177); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
      const bare = v.head === 'bare' || v.head === 'laurel', recede = bare && step >= 3 && v.style !== 'receding' && v.style !== 'spiky';
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const c = B.get(x, y), r = fleck(x, y);
        if (c === stub) { if (step >= 3 || (step === 2 && r < 0.5)) B.set(x, y, mix(c, g[1], 0.7)); continue; }
        if (!tone.has(c)) continue;
        if (y >= 19 && y <= 21 && x <= 19) { if (step >= 3) B.set(x, y, '#8a847c'); continue; }   // the brows grey last
        if (recede && y <= 16 && x <= (y < HEAD_Y0 ? 20 : headL(y) + 3)) { B.px[y * W + x] = y < HEAD_Y0 ? null : skin; continue; }
        const grey = g[tone.get(c)], temple = (x === EAR - 1 || x === EAR) && y >= 16 && y <= 24;
        let t = 0;
        if (step >= 3) t = r < 0.2 ? 0.8 : 1;                                   // grey to white, a few darker
        else if (step === 2) t = temple ? 1 : r < 0.4 ? 0.85 : 0.35;           // half grey
        else if (temple) t = r < 0.6 ? 0.9 : 0.4;                              // the 40s: the temples,
        else if (y >= 26 && r < 0.18) t = 0.65;                                 // and flecks in the beard
        if (t) B.set(x, y, mix(c, grey, t));
      }
      const line = shade(skin, -0.2), onSkin = (x, y) => { const c = B.get(x, y); if (c === skin || c === skinL || c === skinD) B.set(x, y, line); };
      if (step >= 2) for (let x = 15; x <= 18; x++) onSkin(x, 18);                       // a line on the brow
      if (step >= 3) {
        for (let x = 14; x <= 16; x++) onSkin(x, 16);                                     // a second, higher
        onSkin(19, 21); onSkin(19, 23); onSkin(17, 23);                                   // crow's feet, the eye's pouch
      }
    }

    // outline: every empty cell beside the figure
    const out = buffer();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (B.get(x, y)) { out.set(x, y, B.get(x, y)); continue; }
      if (B.get(x - 1, y) || B.get(x + 1, y) || B.get(x, y - 1) || B.get(x, y + 1)) out.set(x, y, '#140a04');
    }
    return out.px;
  }

  // The bust's backdrop: a sky (dusk, day or night), dark ground, the culture's horizon,
  // and the faction's standard planted behind the shoulder he turns from — all low in
  // contrast, so the figure carries the colour.
  function backdrop(fid, culture, pal, skyIdx, seedH, gen) {
    const B = buffer(), fd = FACTION_DATA[fid] || {};
    const [top, mid, low] = SKIES[skyIdx];
    const mix = (a, b, t) => _hex(_rgb(a).map((v, i) => v + (_rgb(b)[i] - v) * t));
    for (let y = 0; y < H; y++) B.row(y, 0, W - 1, y < 18 ? mix(top, mid, y / 18) : y < 31 ? mix(mid, low, (y - 18) / 13) : mix('#2a2620', '#16130f', (y - 31) / 16));
    if (skyIdx === 2) for (let y = 1; y < 22; y += 4) for (let x = (y * 7) % 6; x < W; x += 11) B.set(x, y, '#8a92a8');   // stars
    const far = shade(low, -0.55), near = shade(low, -0.68);
    if (skyIdx === 0) { B.rect(0, 26, 4, 3, '#e8a868'); B.row(25, 1, 2, '#e8a868'); B.row(26, 1, 2, '#f4c890'); }   // the sun, going down
    if (skyIdx === 2) { B.rect(5, 4, 3, 3, '#d8dce8'); B.set(7, 4, mix(top, mid, 0.2)); B.set(7, 5, mix(top, mid, 0.2)); }   // the moon
    const cloud = mix(mid, skyIdx === 0 ? '#d8a080' : '#c8ccd8', 0.35), seed = (seedH || 0) % 7;
    if (skyIdx !== 2) [[7 + seed % 3, 3 + seed, 9], [9 + seed % 3, 6 + seed, 6], [13 - seed % 2, 22 - seed, 8]].forEach(([y, x, w]) => B.row(y, x, x + w, cloud));   // cloud streaks
    for (let x = 0; x < W; x++) { const t = 27 + Math.round(2 * Math.sin(x / 6 + seed) + Math.sin(x / 3.3)); for (let y = t; y < 31; y++) B.set(x, y, mix(low, far, 0.45)); }   // a distant ridge
    const h = HORIZON[culture];
    if (h === 'temple') {
      B.row(31, 0, W - 1, far);
      for (let x = 2; x <= 12; x += 2) B.rect(x, 25, 1, 6, far);       // the colonnade
      B.row(24, 1, 13, far); B.row(23, 2, 12, far); B.row(22, 4, 10, far); B.row(21, 6, 8, far);   // pediment
    } else if (h === 'pines') {
      for (let k = 0; k < 6; k++) { const x0 = 1 + k * 7, top = 22 + (k * 5) % 6; for (let y = top; y < 32; y++) B.row(y, x0 - Math.floor((y - top) / 2), x0 + Math.floor((y - top) / 2), k & 1 ? far : near); }
    } else if (h === 'dunes') {
      for (let x = 0; x < W; x++) { const top = 28 + Math.round(2 * Math.sin(x / 5)); for (let y = top; y < 33; y++) B.set(x, y, (x + y) & 1 ? far : near); }
      B.rect(5, 22, 6, 6, far); B.rect(6, 20, 4, 2, far); B.rect(7, 18, 2, 2, far);   // a stepped tower
    } else if (h === 'sea') {
      B.row(29, 0, W - 1, far);
      for (let y = 30; y < 34; y++) for (let x = (y & 1) * 2; x < W; x += 4) B.set(x, y, near);
      B.rect(6, 22, 1, 7, far); B.row(22, 3, 9, far); B.row(23, 4, 8, far);           // a sail
    } else if (h === 'hills') {
      for (let x = 0; x < W; x++) { const top = 26 + Math.round(3 * Math.abs(Math.sin(x / 7))); for (let y = top; y < 33; y++) B.set(x, y, far); }
    } else if (h === 'kurgan') {                                        // the open steppe, a king's barrow
      B.row(31, 0, W - 1, far);
      for (let x = 2; x <= 18; x++) { const t = 31 - Math.round(5 * Math.sin(Math.PI * (x - 2) / 16)); for (let y = t; y < 31; y++) B.set(x, y, far); }
      B.rect(10, 22, 1, 4, near); B.set(9, 23, near);                  // the stone warrior on its crown
    } else if (h === 'peaks') {                                         // the Caucasus' snowy peaks
      [[5, 16], [15, 21], [35, 18]].forEach(([cx, top]) => { for (let y = top; y < 32; y++) B.row(y, cx - (y - top), cx + (y - top), y - top < 2 ? mix(far, '#d8dce4', 0.4) : far); });
    } else if (h === 'rocks') {                                         // red sandstone cliffs
      for (let x = 0; x < W; x++) { const top = 21 + (x < 8 ? 0 : x < 14 ? 3 : x < 26 ? 5 : 2) + ((x * 7) % 3 === 0 ? 1 : 0); for (let y = top; y < 33; y++) B.set(x, y, far); }
      B.rect(3, 25, 3, 5, near); B.row(24, 2, 6, near);                // a doorway cut in them
    }
    // the standard, behind the far (back) shoulder: his own, with his mark (standards.js; docs/features/general-emblems.md),
    // dimmed as the people's below is
    if (gen && II.standards) {
      const P = II.standards.pixels(gen), x0 = 23, y0 = 3, dim = c => shade(c, -0.45);
      for (let y = y0 + 3; y < H; y++) { B.set(x0 + 7, y, dim('#6a4a2a')); B.set(x0 + 8, y, dim('#6a4a2a')); }
      P.forEach((row, j) => row.forEach((c, i) => { if (c) B.set(x0 + i, y0 + j, dim(c)); }));
      return B.px;
    }
    const ST = II.mapHosts && II.mapHosts.STANDARDS;
    const HS = window.HOST_STANDARDS || { factions: {}, cultures: {} };
    const S = ST && ST[HS.factions[fid] || HS.cultures[culture] || 'pennant'];
    if (S) {
      const mute = c => shade(c, -0.45);
      const C = { y: mute('#e0b040'), Y: mute('#a07818'), p: mute('#6a4a2a'), v: mute(fd.dot || pal.tunic), V: mute(shade(fd.dot || pal.tunic, -0.3)),
                  f: mute('#e0b040'), m: mute('#c8c8d0'), M: mute('#7a7a84'), x: mute('#d8c8a0'), b: mute('#3a6aa0'), u: mute('#f0d060') };
      const x0 = 27, y0 = 4, sc = 2;
      for (let y = y0 + 2; y < H; y++) { B.set(x0 + S.pole * sc, y, C.p); B.set(x0 + S.pole * sc + 1, y, C.p); }
      S.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.' && C[r[i]]) B.rect(x0 + i * sc, y0 + j * sc, sc, sc, C[r[i]]); });
    }
    return B.px;
  }

  function toDataUrl(bg, px, mirror) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    // kept in memory, not on the graphics chip: toDataURL then reads no frame back (a portrait's first paint
    // stalled 0.2–0.3 s, a first-time card's advisor among them); the px and the PNG are the same
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const img = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const sx = mirror ? W - 1 - x : x;
      const col = px[y * W + sx] || bg[y * W + sx];
      const [r, g, b] = _rgb(col);
      img.data.set([r, g, b, 255], (y * W + x) * 4);
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }

  function _hash(id) {
    const s = String(id || 'gen_0');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // The face a general's id gives him: one pick per FACES list, from separate bits.
  function _face(h, v, culture) {
    const pick = (list, shift) => list[(h >>> shift) % list.length];
    return {
      sky: (h >>> 28) % SKIES.length, armour: ARMOUR[culture] || 'linen',
      facing: pick(FACES.facing, 3), gaze: pick(FACES.gaze, 5), brow: pick(FACES.brow, 8),
      mouth: pick(FACES.mouth, 11), nose: pick(FACES.nose, 15),
      scar: ((h >>> 18) & 7) === 0,
      woad: culture === 'celtic' && ((h >>> 24) & 3) === 0,
      earring: (culture === 'eastern' || culture === 'punic') && ((h >>> 26) & 1) === 1,
    };
  }

  const _cache = new Map();
  /** A general's portrait as a data URL: their faction's culture and colours, a variant and
   *  a face by id. */
  function portraitSrc(gen) {
    if (!gen) return null;
    const fid = gen.faction || II.utils.playerKey();
    const named = II.flavour.of(fid).namedPortraits[String(gen.name || '').toLowerCase().replace(/\s+/g, ' ').trim()];
    const fd = FACTION_DATA[fid] || {};
    const cult = SETS[fd.culture] ? fd.culture : (BORROW[fd.culture] || 'neutral');
    const h = _hash(gen.id);
    const rank = Math.min(3, Math.floor((Math.max(1, gen.level || 1) - 1) / 2));   // the rank titles' bands
    const age = ageStep(II.generals.age(gen));
    const std = II.standards ? II.standards.of(gen) : null;
    const key = fid + '|' + (named || h) + '|' + rank + '|' + age + '|' + (std ? std.device + '.' + std.dye : '');
    if (!_cache.has(key)) {
      const v = (named && NAMED[named]) || SETS[cult][h % SETS[cult].length];
      const f = Object.assign({}, _face(h, v, fd.culture || cult), named && NAMED[named].face, { rank, age, seed: h });
      const pal = paletteFor(fid, resolveBattleSpriteId(fid));
      _cache.set(key, toDataUrl(backdrop(fid, fd.culture || cult, pal, f.sky, h, std ? gen : null), paint(v, pal, f), f.facing === 'right'));
    }
    return _cache.get(key);
  }

  // His head's middle column in the bust, the nose not counted: at its widest rows the head and its outline span
  // columns 12–29 (HEAD_L, HEAD_R), so 21; a bust looking right is drawn mirrored (toDataUrl), so 19. The battle's
  // card centres it (unit-sprites-card.js paintGeneralCard; docs/features/battle-v3-ui.md §11i).
  const HEAD_MID = 21;
  function headMiddle(gen) {
    if (!gen) return HEAD_MID;
    const fid = gen.faction || II.utils.playerKey();
    const named = II.flavour.of(fid).namedPortraits[String(gen.name || '').toLowerCase().replace(/\s+/g, ' ').trim()];
    const fd = FACTION_DATA[fid] || {};
    const cult = SETS[fd.culture] ? fd.culture : (BORROW[fd.culture] || 'neutral');
    const h = _hash(gen.id), v = (named && NAMED[named]) || SETS[cult][h % SETS[cult].length];
    const f = Object.assign({}, _face(h, v, fd.culture || cult), named && NAMED[named].face);
    return f.facing === 'right' ? W - HEAD_MID : HEAD_MID;
  }

  II.portraits = Object.assign(II.portraits || {}, {
    src: portraitSrc,
    headMiddle,
  });
})();

;
