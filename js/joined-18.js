// js/battle-light.js
/* ============================================================================
 * battle-light.js — Battle V3's men in the battle's light (docs/features/battle-men-light.md): how each picture on the
 * battle's sheet is rounded, and what it is made of, worked out once as the sheet is made (unit-sprites.js
 * buildBattleAtlas). The painted men are not touched: every px keeps its place and its colour's hue.
 *   - 'map' (3D): a light map written into each picture's white silhouette on the sheet, whose colours nothing reads in 3D
 *     (its alpha is the rim's, battle-rts-3d.js): red how far the px faces right, green how far up, blue what it is (32 ×
 *     STUFF). The men's shader lights each px by it from the battle's own sun (battle-rts-3d-men.js). No extra memory.
 *   - 'paint' (2D): the light painted into the pictures themselves, from the upper left, as the 2D field's trees are lit. A
 *     man seen from the side is drawn mirrored for one of the two armies, so he is lit from above only; the fallen, laid
 *     over by a quarter turn as they are drawn, evenly. No cost a frame.
 * A px's facing: the whole man rounded across each row, and each part of one stuff in it (a shield, a helmet) rounded too.
 * II.battleLight: on (F6 in a battle shows it without: battle-rts-keys.js), bake, STUFF, KEY, SKY, CALM.
 * ==========================================================================*/
(function () {
  'use strict';

  const STUFF = { cloth: 1, skin: 2, metal: 3, leather: 4, hair: 5 };
  // the light: the shade's own colour, the sun's on top of it, how much of the strongest colours' strength is taken down
  const SKY = [0.70, 0.71, 0.76], KEY = [0.52, 0.484, 0.406], CALM = 0.3;
  const GLINT = 0.16;                                       // (2D: metal facing the light)
  const FROM = { front: [-0.52, 0.62, 0.59], side: [0, 0.62, 0.785], fallen: [0, 0, 1] };

  const _hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  // What a colour of a people's men is: the nearest of their palette's and the painters' own woods, hides, hair and steel,
  // at any strength between a deep shade and a bright light of it.
  const _known = new Map();
  // (hide: a beast's own, the elephant's grey else taken for steel)
  const HIDE = ['#7a6f64', '#4b433c', '#93877a', '#aa9e8f', '#6b6056', '#b8935a', '#9a7644'];
  function _stuffs(pal, hide) {
    const key = (hide ? 'h' : '') + [pal.skin, pal.tunic, pal.cloak, pal.shield, pal.crestColor, pal.armor, pal.helm, pal.accent, pal.leather, pal.hair].join();
    let k = _known.get(key);
    if (k) return k;
    const list = [], add = (h, id) => { if (/^#[0-9a-f]{6}$/i.test(h || '')) { const c = _hex(h); list.push([c, c[0] * c[0] + c[1] * c[1] + c[2] * c[2] || 1, id]); } };
    add(pal.skin, STUFF.skin);
    [pal.tunic, pal.cloak, pal.shield, pal.crestColor, '#e8e0cc'].forEach(h => add(h, STUFF.cloth));
    [pal.armor, pal.helm, pal.accent, '#cccccc', '#8a8a8a'].forEach(h => add(h, STUFF.metal));
    [pal.leather, '#6b4a20', '#7a5020', '#8a6020', '#5a3010'].forEach(h => add(h, STUFF.leather));
    if (hide) HIDE.forEach(h => add(h, STUFF.leather));
    [pal.hair, '#3a2010', '#2a1808', '#1a0e04'].forEach(h => add(h, STUFF.hair));
    _known.set(key, k = { list, memo: new Map() });
    return k;
  }
  function _stuffOf(K, r, g, b) {
    const key = r << 16 | g << 8 | b;
    let v = K.memo.get(key);
    if (v !== undefined) return v;
    let best = Infinity;
    for (const [c, cc, id] of K.list) {
      const s = Math.max(0.55, Math.min(1.45, (r * c[0] + g * c[1] + b * c[2]) / cc));
      const d = Math.abs(r - c[0] * s) + Math.abs(g - c[1] * s) + Math.abs(b - c[2] * s) + Math.abs(s - 1) * 40;
      if (d < best) { best = d; v = id; }
    }
    K.memo.set(key, v);
    return v;
  }

  // One picture (w × h at x0, y0 on the sheet, W wide; D32 its px whole): each px of the man → put(his place in the sheet,
  // facing right, facing up, stuff). (Read once a battle, half a million px of men among six million: the empty rows are
  // passed over, and a colour looked up only where it changes.)
  const ACROSS = 7;
  let _id = new Uint8Array(4096), _l = new Uint8Array(64), _r = new Uint8Array(64), _pl = new Uint8Array(64), _pr = new Uint8Array(64);
  function _facings(D32, W, x0, y0, w, h, K, put) {
    const n = w * (h + 4);                                    // (two empty rows above and below: no edge to ask after)
    if (_id.length < n) _id = new Uint8Array(n);
    if (_l.length < w + 2) { _l = new Uint8Array(w + 2); _r = new Uint8Array(w + 2); _pl = new Uint8Array(w + 2); _pr = new Uint8Array(w + 2); }
    _id.fill(0, 0, n);
    let top = h, bottom = -1, last = 0, lastId = 0;
    for (let y = 0; y < h; y++) {
      let i = (y0 + y) * W + x0, q = (y + 2) * w;
      for (let x = 0; x < w; x++, i++, q++) {
        const c = D32[i];
        if (c >>> 24 < 128) continue;
        if (c !== last) { last = c; lastId = _stuffOf(K, c & 255, c >>> 8 & 255, c >>> 16 & 255); }
        _id[q] = lastId;
        if (y < top) top = y;
        bottom = y;
      }
    }
    for (let y = top; y <= bottom; y++) {
      const o = (y + 2) * w;
      // how many px of him, and of the same stuff, on either side in the row
      let l = 0, pl = 0, b = 0;
      for (let x = 0; x < w; x++) { const a = _id[o + x]; l = a && b ? (l < ACROSS ? l + 1 : l) : 0; pl = a && a === b ? (pl < ACROSS ? pl + 1 : pl) : 0; _l[x] = l; _pl[x] = pl; b = a; }
      l = pl = b = 0;
      for (let x = w - 1; x >= 0; x--) { const a = _id[o + x]; l = a && b ? (l < ACROSS ? l + 1 : l) : 0; pl = a && a === b ? (pl < ACROSS ? pl + 1 : pl) : 0; _r[x] = l; _pr[x] = pl; b = a; }
      const row = (y0 + y) * W + x0;
      for (let x = 0; x < w; x++) {
        const q = o + x, id = _id[q];
        if (!id) continue;
        const nx = 0.69 * (_l[x] - _r[x]) / (_l[x] + _r[x] + 1) + 0.46 * (_pl[x] - _pr[x]) / (_pl[x] + _pr[x] + 1);
        const u = _id[q - w] !== id ? 0.55 : _id[q - 2 * w] !== id ? 0.25 : 0, d = _id[q + w] !== id ? 0.5 : _id[q + 2 * w] !== id ? 0.2 : 0;
        put(row + x, nx, u - d, id);
      }
    }
  }

  /** The sheet's pictures in the light. I: the sheet's pixels, an ImageData; slots: [{ sx, sy, wx, w, h, pal, view, fallen, hide }]; mode: 'map' or 'paint'. */
  function bake(I, slots, mode) {
    const W = I.width, D = I.data, D32 = new Uint32Array(D.buffer);
    let to = 0, S = null;
    const map = (i, nx, ny, id) => {
      if (D32[i + to] >>> 24) D32[i + to] = (D32[i + to] & 0xff000000 | id * 32 << 16 | Math.round((ny * 0.5 + 0.5) * 255) << 8 | Math.round((Math.max(-1, Math.min(1, nx)) * 0.5 + 0.5) * 255)) >>> 0;
    };
    const paint = (p, nx, ny, id) => {
      const i = p * 4, nn = nx * nx + ny * ny, z = Math.sqrt(nn < 1 ? 1 - nn : 0) + 0.25, df = (nx * S[0] + ny * S[1] + z * S[2]) / Math.sqrt(nn + z * z), k = df > -0.25 ? df * 0.8 + 0.2 : 0;
      const r = D[i], b = D[i + 1], c = D[i + 2], y0 = r * 0.3 + b * 0.55 + c * 0.15;
      let t = ((r > b ? (r > c ? r : c) : b > c ? b : c) - (r < b ? (r < c ? r : c) : b < c ? b : c)) / 255;
      t = t < 0.35 ? 0 : t > 0.8 ? 1 : (t - 0.35) / 0.45;
      const sat = 1 - CALM * t * t * (3 - 2 * t), glint = id === STUFF.metal && df > 0.9 ? GLINT * 255 : 0;   // (D's bytes stop at 255 by themselves)
      D[i] = (y0 + (r - y0) * sat) * (SKY[0] + KEY[0] * k) + glint;
      D[i + 1] = (y0 + (b - y0) * sat) * (SKY[1] + KEY[1] * k) + glint;
      D[i + 2] = (y0 + (c - y0) * sat) * (SKY[2] + KEY[2] * k) + glint;
    };
    for (const s of slots) {
      to = s.wx - s.sx;
      S = s.fallen ? FROM.fallen : s.view ? FROM.front : FROM.side;
      _facings(D32, W, s.sx, s.sy, s.w, s.h, _stuffs(s.pal, s.hide), mode === 'map' ? map : paint);
    }
  }

  II.battleLight = Object.assign(II.battleLight || {}, { on: true, bake, STUFF, KEY, SKY, CALM });
})();

;
// js/unit-sprites-views.js
/* ============================================================================
 * unit-sprites-views.js — the men seen from the front and from behind (II.spriteViews;
 * docs/features/battle-v3.md §13, "After the first look": decision 2 reversed, 2026-11-23).
 *
 * The side painters (unit-sprites-parts*.js) draw a man in profile, mirrored for the other side.
 * A Battle V3 block faces any way, so a man is also drawn from the front (a block coming down the
 * field, toward you) and from behind (going up it, away): four directions in all, a facing in
 * between showing the nearest. A figure variant's `view` ('front' | 'back') asks for one;
 * unit-sprites.js drawImproved sends it here. Engine v2 never asks: its battles are untouched.
 *
 * Painted the game's own way: whole art pixels, fillRect only (px, pxOval, pxSeg, pxArc), the
 * people's palette, the side view's head and body rows, the same cells and baselines, the same
 * frame names. Each class's body is painted here (legs, torso, arms, the face or the back of the
 * head, the horse head on or from behind) with its tier's dressing; the kit's parts come from
 * the per-class tables the view files add (unit-sprites-views-heavy / -light / -cav.js), each part
 * a painter for each view:
 *
 *   { front(ctx, p, x, y, f), back(ctx, p, x, y, f), frontUnder?, backUnder?, legs?, body? }
 *
 * `front` / `back` paint over the body; `frontUnder` / `backUnder` before it (a cloak behind the
 * shoulders seen from the front; a shield held before him seen from behind); `legs: true` paints with
 * the legs (trousers); `body: true` with the body, before his head and the tier's cloak down his back
 * (armour, a tunic, a robe, a bare chest — which would otherwise hide that cloak from behind). (x, y) is the class's anchor, as the side painters'; `f` the view pose (VPOSE):
 *   view 'front' | 'back'; arm 'down' | 'up' | 'thrust' | 'none' (none: routing, his arms bare);
 *   up the body's bob (rows); lift [left leg, right leg] rows; shd [dx, dy] the shield's shift;
 *   bow 'drawn' | 'rest' (archers); gal [left, right] a horse's legs' lift; ride the horse's bob.
 * Unit sprites v2 (docs/features/unit-sprites-v2.md; UnitSprites.v2 on): the fight from these sides gets poses of its own
 * (VPOSE's v_*: on guard, wound up, the blow brought down across him, the thrust, the block, struck, brandishing, pressing,
 * the beat on the shield, the march with the weapon up), the foot's fight frames mapped to them (V2) instead of the nearest
 * of today's three arms; and the foot grown (unit-sprites-parts.js GROW): raised T, the legs reaching the ground, the body
 * B rows longer, the belt at the waist. With v2 off every picture is today's.
 * hand(cls, f) gives where the weapon hand is. The weapon is held in the right hand — the viewer's left
 * from the front, his right from behind — the shield on the other arm. A part with no view painted is
 * left off (the contact sheet shows it missing: docs/mockups/battle-v3/views/sheet.html).
 * ==========================================================================*/
(function () {
  'use strict';

  const BELT = '#5a3010';
  const sh = (c, k) => lighten(c, k);
  const hairOf = p => p.hair || '#3a2010';

  // ── The view poses, by the side frames' names ──────────────────────────────────────────────────────────
  const VPOSE = {
    stand: { arm: 'down', bow: 'drawn' },
    ease:  { arm: 'down', shd: [0, 1] },
    rest:  { arm: 'down', bow: 'rest' }, hb_rest: { arm: 'down', bow: 'rest' },
    walk0: { lift: [1, 0], arm: 'down', bow: 'rest' },
    walk1: { up: -1, arm: 'down', bow: 'rest' },
    walk2: { lift: [0, 1], arm: 'down', bow: 'rest' },
    walk3: { up: -1, arm: 'down', bow: 'rest' },
    atk0:  { arm: 'up', shd: [0, -1] },
    atk1:  { lift: [1, 0], up: 1, arm: 'thrust', shd: [-1, 0] },
    hit:   { up: 1, arm: 'down', shd: [1, 1], bow: 'rest' },
    run0:  { lift: [2, 0], up: -1, arm: 'none' },
    run1:  { lift: [0, 2], arm: 'none' },
    kneel: { arm: 'down' },
    gal0:  { gal: [1, 0], arm: 'down' },
    gal1:  { gal: [0, 0], ride: -1, arm: 'down' },
    gal2:  { gal: [0, 1], arm: 'down' },
    gal3:  { gal: [0, 0], ride: -1, arm: 'down' },
    flee0: { gal: [1, 0], arm: 'none' },
    flee1: { gal: [0, 1], ride: -1, arm: 'none' },
    flee0b: { arm: 'none' }, flee1b: { arm: 'none' },
    // Battle V3's missile men (§21i), from the front and behind as the nearest of these poses: the bow drawn or not, the
    // sling whirled, the javelin levelled or cast at you; the dagger (the bow slung); a shield raised under fire.
    b_nock: { arm: 'down', bow: 'drawn' }, b_draw: { arm: 'down', bow: 'drawn' }, b_loose: { arm: 'down', bow: 'rest' }, b_rest: { arm: 'down', bow: 'rest' },
    s_whirl0: { arm: 'down', bow: 'drawn' }, s_whirl1: { arm: 'down', bow: 'drawn' }, s_whirl2: { arm: 'down', bow: 'drawn' }, s_whirl3: { arm: 'down', bow: 'drawn' },
    s_throw: { arm: 'thrust', bow: 'rest' }, s_rest: { arm: 'down', bow: 'rest' },
    j_aim: { lift: [1, 0], arm: 'down', bow: 'drawn' }, j_cast: { arm: 'thrust', bow: 'rest' }, j_follow: { lift: [0, 1], up: 1, arm: 'down', bow: 'rest' }, j_rest: { arm: 'down', bow: 'rest' },
    d_ready: { arm: 'down', dagger: true }, d_atk0: { arm: 'up', dagger: true }, d_atk1: { lift: [1, 0], up: 1, arm: 'thrust', dagger: true },
    cover: { arm: 'down', shd: [0, -3] },
    // ── Unit sprites v2: the fight seen from the front and behind, its own poses (used when UnitSprites.v2 is on) ──
    // sx: the upper body's sway sideways; spread: the feet set apart; arm 'guard' (the hand before the chest, the weapon
    // up), 'raise' (high beside the head), 'cut' (low across the body), 'stab' (forward at the chest)
    v_guard:   { lift: [0, 0], spread: 1, arm: 'guard' },
    v_guard2:  { lift: [0, 0], spread: 1, arm: 'guard', sx: 1, shd: [0, -1] },
    v_wind:    { lift: [0, 0], spread: 1, up: -1, arm: 'raise', sx: -1, shd: [0, -1] },
    v_blow:    { lift: [0, 0], spread: 1, up: 1, arm: 'cut', sx: 1, shd: [-1, 0] },
    v_stab:    { lift: [0, 0], spread: 1, up: 1, arm: 'stab', sx: 1, shd: [-1, 0] },
    v_block:   { lift: [0, 0], spread: 1, up: 1, arm: 'guard', sx: -1, shd: [-1, -3] },
    v_struck:  { lift: [0, 1], spread: 0, up: 1, arm: 'raise', sx: -1, shd: [1, 1] },
    v_brand0:  { lift: [0, 0], spread: 1, up: -1, arm: 'up' },
    v_brand1:  { lift: [0, 0], spread: 1, arm: 'raise', sx: 1 },
    v_press:   { lift: [0, 0], spread: 1, up: 1, arm: 'guard', sx: 1, shd: [-1, -1] },
    v_bang:    { lift: [0, 0], spread: 1, arm: 'cut', shd: [0, -1] },
    v_walk0:   { lift: [1, 0], arm: 'guard', sx: -1 },
    v_walk1:   { lift: [0, 0], up: -1, arm: 'guard' },
    v_walk2:   { lift: [0, 1], arm: 'guard', sx: 1 },
    v_walk3:   { lift: [0, 0], up: -1, arm: 'guard' },
    v_run0:    { lift: [2, 0], up: -1, arm: 'guard', sx: -1, shd: [0, -1] },
    v_run1:    { lift: [0, 2], up: -1, arm: 'guard', sx: 1, shd: [0, -1] },
    // (the blow's in-betweens: the arm rising before the wind-up, the follow-through after the blow)
    v_rise:    { lift: [0, 0], spread: 1, arm: 'up', sx: -1, shd: [0, -1] },
    v_follow:  { lift: [0, 0], spread: 1, up: 1, arm: 'cut', sx: 0, shd: [-1, 1] },
    v_ready:   { arm: 'guard' },                                       // (at rest, his sword or axe up before his shoulder, as from the side)
    v_carry:   { lift: [0, 0], spread: 1, arm: 'stab', shd: [-1, 0] },   // (a thrust drawn back out)
    v_draw:    { lift: [0, 0], spread: 1, up: -1, arm: 'raise', sx: -1, shd: [0, -1] },
  };
  // The men's art pass (docs/features/battle-v3-unit-art.md §6, the user's way (b)): its new frames are painted from the
  // side only; seen from the front or behind each is the nearest pose the views already have — the guard, the brandish,
  // weapons up and the call the raised weapon; the press, the beat on the shield, the charge and the riders' couched lance
  // the thrust; the block, the fall and the rise the struck man's; the rear the gallop's. The battle's sheet holds no view
  // of them: its frame table points at these (battle-render.js _buildAtlas).
  const NEAREST = {};
  [['atk0', 'sw_ready sw_ready2 sp_ready sp_ready2 ch_ready ch_ready2 sw_brandish0 sw_brandish1 sp_brandish0 sp_brandish1 ch_brandish0 ch_brandish1 sw_wind sp_draw ch_raise cv_up cv_call'],
    ['atk1', 'sw_press sp_press ch_press sw_bang sp_bang ch_bang mf_run0 mf_run1 sw_strike sp_thrust ch_chop sp_brace cv_gc0 cv_gc1 cv_gc2 cv_gc3'],
    ['hit', 'sw_block sp_block ch_block mf_fall mf_rise sw_hit sp_hit ch_hit'], ['gal1', 'cv_rear']]
    .forEach(([to, list]) => list.split(' ').forEach(f => { NEAREST[f] = to; VPOSE[f] = VPOSE[to]; }));
  // Unit sprites v2: the foot's fight and march frames from the front and behind, each its own pose (a melee man's; the
  // archers and riders keep today's). The battle's sheet then holds these views too (battle-render.js _buildAtlas, nearest).
  const V2 = {};
  [['v_guard', 'sw_ready sp_ready ch_ready'], ['v_guard2', 'sw_ready2 sp_ready2 ch_ready2'], ['v_wind', 'sw_wind ch_raise'],
    ['v_draw', 'sp_draw'], ['v_blow', 'sw_strike ch_chop'], ['v_stab', 'sp_thrust'], ['v_block', 'sw_block sp_block ch_block sp_brace mf_rise'],
    ['v_struck', 'sw_hit sp_hit ch_hit mf_fall'], ['v_brand0', 'sw_brandish0 sp_brandish0 ch_brandish0'], ['v_brand1', 'sw_brandish1 sp_brandish1 ch_brandish1'],
    ['v_bang', 'sw_bang sp_bang ch_bang'], ['v_press', 'sw_press sp_press ch_press'], ['v_run0', 'mf_run0'], ['v_run1', 'mf_run1'],
    ['v_walk0', 'walk0'], ['v_walk1', 'walk1'], ['v_walk2', 'walk2'], ['v_walk3', 'walk3']]
    .forEach(([to, list]) => list.split(' ').forEach(f => { V2[f] = to; }));
  // The walk's and the run's pictures, each foot in its turn (unit-sprites-gait.js): the melee men's their guard up, the
  // archers' and the routers' as they carry themselves.
  const WAS = Object.assign({}, VPOSE);                  // (today's, for the men not grown)
  if (II.spriteGait) {
    const GT = II.spriteGait, set = (name, base, kind, i) => { const s = GT.step(kind, i); VPOSE[name] = Object.assign({}, VPOSE[base], { lift: [s[0], s[1]], up: s[2], sx: s[3] }); };
    GT.WALK8.forEach((f, i) => { V2[f] = 'v_' + f; set('v_' + f, 'v_walk1', 'walk', i); set(f, 'walk1', 'walk', i); });
    GT.RUN6.forEach((f, i) => { V2[f] = 'v_' + f; set('v_' + f, 'v_run0', 'run', i); set(f, 'atk1', 'run', i); });
    GT.ROUT6.forEach((f, i) => { VPOSE[f] = Object.assign({}, VPOSE[f.slice(0, 4)]); set(f, 'run0', 'run', i); });
    GT.RUN6.forEach(f => { NEAREST[f] = NEAREST.mf_run0; });
  }
  // (a rider's: the walk's and the gallop's in-betweens, and the charge at the gallop, his lance down — unit-sprites-horse.js)
  for (let i = 0; i < 4; i++) ['', 'b'].map(b => 'cv_gc' + i + b).forEach(f => { NEAREST[f] = 'atk1'; VPOSE[f] = { arm: 'thrust', shd: [-1, 0] }; });
  // A blow's frames as the battle asks for them (battle-rts-dress.js _pairStep), whatever he holds: seen square on, a sword
  // or an axe is swung (v_wind, v_blow), a spear drawn back and thrust. (A man whose spear the battle draws in his hand —
  // the phalanx variant — keeps the plain poses it is set by.)
  VPOSE.mf_draw = VPOSE.atk0; VPOSE.mf_follow = VPOSE.atk1;
  const SWING = { cut: { mf_draw: 'v_rise', atk0: 'v_wind', atk1: 'v_blow', mf_follow: 'v_follow', hit: 'v_struck' }, stab: { mf_draw: 'v_guard2', atk0: 'v_draw', atk1: 'v_stab', mf_follow: 'v_carry', hit: 'v_struck' } };
  function _swung(fac, cls, v) {
    const f = v.frame;
    const rest = !f || f === 'stand' || f === 'ease';
    if (!_v2() || !V2_CLS[cls] || v.phalanx || !(rest || SWING.cut[f])) return f;
    const M = _meleeOf(fac, cls === 'triarius' ? 'heavy' : cls, cls === 'triarius' ? { look: 'uu_triarius' } : v);
    if (rest) return M && (M.kind === 'sword' || M.kind === 'chop') ? 'v_ready' : f;
    return M ? SWING[M.kind === 'spear' || M.kind === 'pike' ? 'stab' : 'cut'][f] : f;
  }
  const V2_CLS = { heavy: 1, light: 1, triarius: 1 };
  const _v2 = () => !!(window.UnitSprites && UnitSprites.v2);
  const _poses = {};
  /** A frame of its own from the front and behind (unit-sprites-specials.js): the view pose it stands on (null: none)
   *  and what it has of its own. */
  function own(frame, base, over) {
    if (!base) { VPOSE[frame] = Object.assign({}, over); return; }
    V2[frame] = 'v_' + frame; VPOSE['v_' + frame] = Object.assign({}, VPOSE[base], over); VPOSE[frame] = VPOSE['v_' + frame];
  }
  function pose(frame, view, cls) {
    const Q = II.spriteQuarter && II.spriteQuarter.TURN[view];
    if (Q) { const kq = view + cls + frame; return _poses[kq] || (_poses[kq] = Object.assign({}, pose(frame, Q.at, cls), { q: Q })); }     // (turned: unit-sprites-views-quarter.js)
    const to = _v2() && V2_CLS[cls] && V2[frame], name = to || frame || 'stand', horse = cls === 'cav' && _grownHorse(), k = view + (horse ? '~' : _v2() ? '' : '-') + name;
    return _poses[k] || (_poses[k] = Object.assign({ view, lift: [0, 0], up: 0, shd: [0, 0], arm: 'down', bow: 'rest', gal: [0, 0], ride: 0 },
      (!_v2() && WAS[name]) || VPOSE[name] || VPOSE.stand, horse && II.spriteHorse.viewPose(name)));   // (the horsemen grown: their horse's own gait)
  }
  /** The frame a man of cls seen from the front or behind borrows (today's nearest pose), or null if it has its own
   *  picture (v2: the foot's fight frames). */
  function nearest(frame, cls) { return _v2() && (V2_CLS[cls] ? V2[frame] : cls === 'elephant' || cls === 'camel' ? II.spriteBeasts : cls === 'cav' && /^cv_gc/.test(frame)) ? null : NEAREST[frame] || null; }

  // ── Where the hands are ────────────────────────────────────────────────────────────────────────────────
  // Each class's arms: the column of each arm (the weapon arm's and the shield arm's, from the front;
  // behind, mirrored about the man), and the rows of the hand at rest and raised. Foot and riders alike.
  const ARMS = {
    heavy: { wpn: -5, shd: 4, top: -4, hand: 0, upHand: -8 },
    light: { wpn: -4, shd: 3, top: -2, hand: 1, upHand: -5 },
    arc:   { wpn: -4, shd: 3, top: -2, hand: 1, upHand: -5 },
    cav:   { wpn: -4, shd: 4, top: -5, hand: -2, upHand: -7 },
  };
  ARMS.triarius = ARMS.heavy; ARMS.bellybow = ARMS.arc;
  /** The weapon hand of a man of `cls` in pose f, from his anchor: { x, y } (dx, dy), and `out`, the way
   *  out from his body on the screen (−1 the viewer's left, 1 his right). Thrust from the front: the hand
   *  before his chest; from behind it is hidden by him (`hidden`). */
  function hand(cls, f) {
    const A = cls === 'cav' && _grownHorse() && !f.mount ? ARMS.heavy : ARMS[cls] || ARMS.heavy, back = f.view === 'back', out = back ? 1 : -1;
    const col = back ? -A.wpn - 1 : A.wpn;
    if (f.q && cls === 'cav' && _grownHorse()) { const low = f.arm === 'thrust', q = II.spriteQuarter.reinHand(f.q, low); return { x: f.q.seat + q[0], y: q[1], out }; }
    if (f.q) {                                             // (turned: the near arm before his body, the hand along his way)
      const q = f.q.hand[/^spin/.test(f.arm) ? 'guard' : f.arm] || f.q.hand.down, high = f.arm === 'raise' || f.arm === 'up';
      return { x: q[0], y: (high ? A.upHand : f.arm === 'down' || f.arm === 'none' ? A.hand : A.top) + q[1], out: f.arm === 'up' || f.arm === 'down' ? out : 1, line: f.arm !== 'up' && f.arm !== 'down' && f.arm !== 'none' };
    }
    // (v2's holds: the hand before the chest on guard, high beside the head wound up, low across the body after the
    // blow, forward at the chest in the thrust — the weapon then drawn along its way, _lineBlade / _lineShaft)
    if (f.arm === 'guard') return { x: col, y: A.top + 3, out, line: true };
    if (f.arm === 'raise') return { x: col + out, y: A.upHand - 1, out, line: true };
    if (f.arm === 'cut') return { x: col - out * 4, y: A.hand + 1, out, line: true };
    if (f.arm === 'stab') return { x: col - out * 2, y: A.top + 2, out, line: true };
    if (f.arm === 'salute') return { x: col - out * 3, y: A.top + 1, out, line: true };          // (the specials', unit-sprites-specials.js)
    if (/^spin/.test(f.arm)) return { x: col + out, y: A.top - 1, out, line: true };
    if (f.arm === 'up') return { x: col, y: A.upHand, out };
    if (f.arm === 'thrust') return back ? { x: col, y: A.top, out, hidden: true } : { x: A.wpn + 2, y: A.top + 2, out };
    return { x: col, y: A.hand, out };
  }
  /** The shield arm's column: before his body from the front (the viewer's right), beyond his left side
   *  from behind. */
  function shieldArm(cls, f) {
    const A = ARMS[cls] || ARMS.heavy;
    return f.view === 'back' ? -A.shd - 1 : A.shd;
  }

  // ── Holding things: the helpers every kit's weapons and shields use ──────────────────────────────────────
  // A short blade (sword, falcata, sica, knife) in the weapon hand: point down at his side at rest, up past
  // his head raised, and thrust at you from the front — the point a light square before his chest (from
  // behind the thrust is hidden by him: only the hilt shows). len: the blade's rows; hilt its colour.
  // (v2) a blade or a shaft along a line from the hand: (dx, dy) its way on the screen (a weapon pointed at you
  // runs down the screen, short; pointed away, up it), n its pixels; the steel lit along one edge.
  const _BLADE_WAY = {
    guard: o => [o * 0.12, -1, 1], raise: o => [o * 0.75, -0.65, 1], salute: () => [0, -1, 1], cut: o => [-o * 0.85, 0.55, 1],
    stab: (o, back) => (back ? [-o * 0.15, -1, 0.8] : [-o * 0.25, 1, 0.55]),
  };
  // (two px across: its edge in the light, its back; the guard across it, the pommel behind the hand)
  function _lineBlade(ctx, hx, hy, w, len, steel, hilt, bend) {
    const m = Math.hypot(w[0], w[1]), ux = w[0] / m, uy = w[1] / m, n = Math.max(3, Math.round((len + 2) * w[2])), up = Math.abs(uy) > 0.6, lit = _tiered ? _MC.blL : lighten(steel, 0.25);
    px(ctx, hx, hy, 1, 1, hilt); px(ctx, Math.round(hx - ux), Math.round(hy - uy), 1, 1, _MC.hiltD);
    for (let i = 1; i <= n; i++) {
      const o = bend && i > n * 0.6 ? bend : 0, X = Math.round(hx + ux * i) + (up ? o : 0), Y = Math.round(hy + uy * i) + (up ? 0 : o);
      px(ctx, X, Y, 1, 1, lit);
      if (i > 1 && i < n) px(ctx, X + (up ? 1 : 0), Y + (up ? 0 : 1), 1, 1, lighten(steel, -0.24));
    }
    px(ctx, Math.round(hx + ux) - (up ? 1 : 0), Math.round(hy + uy) - (up ? 0 : 1), up ? 4 : 1, up ? 1 : 4, hilt);
  }
  const _SPUN = (x, y) => o => [[o * x, y], 0.45, [-o * x, -y], 0.4];
  const _SHAFT_WAY = {   // [tip way, tip px, butt way, butt px] — front (at you) / back (away)
    salute: () => [[0, -1], 0.6, [0, 1], 3], spin0: _SPUN(0.35, -1), spin1: _SPUN(1, -0.3), spin2: _SPUN(0.8, 0.75), spin3: _SPUN(-0.7, 0.8),
    guard: (o, b) => (b ? [[o * 0.35, -1], 0.55, [-o * 0.15, 1], 3] : [[o * 0.3, -1], 0.6, [-o * 0.1, 1], 3]),
    raise: (o, b) => (b ? [[o * 0.45, -1], 0.6, [-o * 0.2, 1], 3] : [[o * 0.1, 1], 0.26, [o * 0.5, -1], 0.6]),
    stab: (o, b) => (b ? [[o * 0.2, -1], 0.8, [-o * 0.1, 1], 2] : [[o * 0.05, 1], 0.36, [o * 0.3, -1], 0.45]),
    cut: (o, b) => (b ? [[o * 0.2, -1], 0.8, [-o * 0.1, 1], 2] : [[o * 0.05, 1], 0.36, [o * 0.3, -1], 0.45]),
  };
  function _lineShaft(ctx, hx, hy, way, len, wood, tip) {
    const [tw, tk, bw, bk] = way, tm = Math.hypot(tw[0], tw[1]), bm = Math.hypot(bw[0], bw[1]);
    const tn = Math.max(3, Math.round(len * tk)), bn = Math.max(1, Math.round(typeof bk === 'number' && bk < 1.5 ? len * bk : bk));
    const tx = Math.round(hx + tw[0] / tm * tn), ty = Math.round(hy + tw[1] / tm * tn);
    pxSeg(ctx, Math.round(hx + bw[0] / bm * bn), Math.round(hy + bw[1] / bm * bn), tx, ty, wood);
    const ux = Math.sign(Math.round(tw[0] / tm * 2)), uy = Math.sign(Math.round(tw[1] / tm * 2));
    px(ctx, tx, ty, 1, 1, lighten(tip, 0.3)); px(ctx, tx - ux, ty - uy, 1, 1, tip);
    px(ctx, tx - ux + (uy ? 1 : 0), ty - uy + (uy ? 0 : 1), 1, 1, lighten(tip, -0.3)); px(ctx, tx - ux - (uy ? 1 : 0), ty - uy - (uy ? 0 : 1), 1, 1, lighten(tip, 0.15));
    return [tx, ty];
  }
  // bend: a curved blade's, a px to its edge (1) or its back (-1) past the middle.
  function blade(ctx, x, y, f, cls, len, steel, hilt, bend) {
    if (f.arm === 'none') return;
    steel = _armsInk(steel); hilt = _armsInk(hilt);
    const h = hand(cls, f), hx = x + h.x, hy = y + h.y;
    if (h.line) { _lineBlade(ctx, hx, hy, f.q && f.q.blade[f.arm] || _BLADE_WAY[f.arm](h.out, f.view === 'back'), len + 2, steel, hilt, bend ? bend * h.out : 0); return; }
    if (f.arm === 'up' && _tiered) { _lineBlade(ctx, hx, hy, [0, -1, 1], len + 2, steel, hilt, bend ? bend * h.out : 0); return; }
    if (f.arm === 'up') { px(ctx, hx, hy - len, 1, len, steel); px(ctx, hx - 1, hy, 3, 1, hilt); return; }
    if (f.arm === 'thrust') {
      if (h.hidden) { px(ctx, hx, hy - 1, 1, 1, hilt); return; }
      px(ctx, hx, hy, 2, 2, steel); px(ctx, hx, hy, 1, 1, lighten(steel, 0.3)); px(ctx, hx - 1, hy + 1, 1, 1, hilt);
      return;
    }
    px(ctx, hx - 1, hy + 1, 3, 1, hilt); px(ctx, hx, hy + 2, 1, len, steel);
  }
  // A shaft (spear, javelin, pike, lance, hasta): upright in the hand at rest, its butt by his foot; raised
  // overhead, point up; levelled at you from the front — the point before his chest; from behind, levelled
  // away, only the butt end over his shoulder. len: rows above the hand; tip: the head's colour and rows.
  function shaft(ctx, x, y, f, cls, len, wood, tip, tipLen, below) {
    if (f.arm === 'none') return;
    tip = _armsInk(tip);
    const h = hand(cls, f), hx = x + h.x, hy = y + h.y, b = below != null ? below : 4;
    // (v2's holds: the shaft along its way; its end returned, for a hafted weapon's head — views-heavy.js hafted)
    if (h.line) return _lineShaft(ctx, hx, hy, f.q && f.q.shaft[f.arm] || _SHAFT_WAY[f.arm](h.out, f.view === 'back'), Math.min(len + 4, 22), wood, tip);
    if (f.arm === 'thrust') {
      if (h.hidden) { px(ctx, hx, hy - 3, 1, 3, wood); return; }
      px(ctx, hx, hy, 1, 2, wood); px(ctx, hx + 1, hy - 1, 1, 1, tip); px(ctx, hx, hy - 1, 1, 1, lighten(tip, 0.3));
      return;
    }
    const cap = _v2() && f.arm === 'up' && tipLen > 0 && len > 7;   // (a long spear raised overhead held lower in the hand; a short haft — an axe's — as before)
    const top = hy - (f.arm === 'up' ? (cap ? 7 : len + 3) : len);
    px(ctx, hx, top + tipLen, 1, hy + b + (cap ? 3 : 0) - top - tipLen, wood);
    if (tipLen > 0) head(ctx, hx, top, tipLen, tip);
  }
  // A shaft's head pointing up, its top row `top`, `n` rows (one more above when n is 1): its point a pixel, under it a
  // leaf three across (lit on the left, dark on the right), narrowing again over the socket — a spearhead, not a cap.
  function head(ctx, hx, top, n, tip) {
    const t = n < 2 ? top - 1 : top, rows = n < 2 ? 2 : n, lit = lighten(tip, 0.3), dark = lighten(tip, -0.3);
    px(ctx, hx, t, 1, 1, lit);
    for (let r = 1; r < rows; r++) {
      px(ctx, hx, t + r, 1, 1, tip);
      if (r < rows - 1 || rows === 2) { px(ctx, hx - 1, t + r, 1, 1, lit); px(ctx, hx + 1, t + r, 1, 1, dark); }
    }
  }
  // Where a shield of w × h stands, its top-left from his anchor: from the front its face before his shield
  // arm (the viewer's right), from behind the same shield before him — beyond his left side its rim shows,
  // the rest hidden by his body (paint it in backUnder, a shade darker).
  const SHIELD_ROW = { heavy: -1, triarius: -1, light: 0, arc: 0, bellybow: 0, cav: -2 };
  function shieldBox(cls, f, w, h) {
    const A = ARMS[cls] || ARMS.heavy, cx = f.view === 'back' ? -A.shd - 1 : A.shd - 1, cy = SHIELD_ROW[cls] != null ? SHIELD_ROW[cls] : -1;
    return { x: cx - (w >> 1) + f.shd[0], y: cy - (h >> 1) + f.shd[1] };
  }

  // ── The parts ──────────────────────────────────────────────────────────────────────────────────────────
  const PARTS = { heavy: {}, light: {}, arc: {}, cav: {} };
  // (an archer wears the light foot's parts it has none of its own for, as its side table borrows them)
  const LOOKUP = { heavy: ['heavy'], light: ['light'], arc: ['arc', 'light'], cav: ['cav'], triarius: ['heavy'], bellybow: ['arc', 'light'] };
  const BODIES = {};
  function addParts(cls, table) { Object.assign(PARTS[cls], table); }
  function addBody(cls, fn) { BODIES[cls] = fn; }
  function part(cls, name) {
    const L = LOOKUP[cls] || [cls];
    for (let i = 0; i < L.length; i++) { const e = PARTS[L[i]][name]; if (e) return e; }
    return null;
  }
  const _FACE = { shield_oval_spine: [7, 13, -7], shield_round: [9, 9, -4], shield_round_small: [7, 7, -3], shield_bronze: [9, 9, -4], shield_aspis: [10, 10, -6], shield_silver: [10, 10, -6],
    shield_slung: [6, 6, -5], shield_long: [7, 12, -6], shield_board: [7, 12, -6], shield_plank: [7, 9, -4], shield_oblong: [7, 16, -7], shield_full: [8, 18, -7],
    shield_parma: [5, 5, -2], shield_caetra: [7, 7, -3], shield_narrow: [3, 8, -3], shield_hide: [3, 7, -2], shield_pelta: [7, 7, -2] };
  const _FACE_L = { shield_board: [5, 8, -4], shield_hide_round: [6, 6, -3] }, _FACE_H = { shield_hide_round: [9, 9, -5] };
  function _device(cls, name, ctx, p, x, y, f) {
    const s = (cls === 'light' ? _FACE_L : _FACE_H)[name] || _FACE[name];
    if (!s || f.view !== 'front' || f.arm === 'none') return;
    const b = shieldBox(cls, f, s[0], s[1]);
    II.spriteTouches.emblem(ctx, p, name, x + b.x + (s[0] >> 1), y + s[2] + f.shd[1] + (s[1] >> 1), s[1]);
  }
  function _parts(cls, list, layer, ctx, p, x, y, f, fac, v) {
    const dev = fac && II.spriteTouches && II.spriteTouches.shieldPainted(fac.id, cls, (v && v.tier) || 1);
    for (let i = 0; i < list.length; i++) {
      const e = part(cls, list[i]);
      if (!e) continue;
      if (layer === 'legs') { if (e.legs && e[f.view]) e[f.view](ctx, p, x, y, f); continue; }
      if (e.legs) continue;
      if (layer === 'body') { if (e.body && e[f.view]) e[f.view](ctx, p, x, y, f); continue; }
      if (e.body && layer === 'over') continue;
      const fn = layer === 'under' ? e[f.view + 'Under'] : e[f.view];
      if (fn) fn(ctx, p, x, y, f);
      if (dev && /^shield_/.test(list[i])) _device(cls, list[i], ctx, p, x, y, f);
    }
  }

  // Two legs seen square on: the viewer's left at x-3, the right at x+1, two px each, `footH` rows of foot
  // (darker); a lifted leg ends higher, its foot raised. From behind, the heel's line.
  // (round 3, grown: G rows further down — the man above raised as much; f.spread: the feet set apart for a fighting
  // stance; a lifted leg's shin and foot come in under him, as a stepping leg does seen square on)
  function legs(ctx, x, top, bottom, footH, leg, foot, f) {
    const G = _legGrow;
    if (G) { top += G.B; bottom += G.T; }
    const s = f.spread || 0;
    for (let i = 0; i < 2; i++) {
      const lx = (i ? x + 1 + s : x - 3 - s), l = f.lift[i];
      px(ctx, lx, top, 2, bottom - top + 1 - l, leg);
      px(ctx, lx, bottom - footH + 1 - l, 2, footH, foot);
      if (f.view === 'back') px(ctx, lx, bottom - footH - l, 2, 1, sh(leg, -0.2));
      if (_shins) { px(ctx, lx, bottom - footH - 2 - l, 2, 3, _shins.mid); px(ctx, lx, bottom - footH - 2 - l, f.view === 'back' ? 2 : 1, f.view === 'back' ? 1 : 3, _shins.lit); }
    }
  }
  let _shins = null;     // (his greaves, unit-sprites-tiers.js, likewise)
  let _legGrow = null;   // (the body painter's growth while it paints his legs)
  // v2, grown: his canvas raised T (returned, to put back), his legs reaching the ground, trousers on a bare-chested man
  function _grownStart(ctx, cls, list) {
    const G = _growOf(cls);
    _legGrow = G;
    if (!G) return 0;
    ctx.translate(0, -G.T);
    return G.T;
  }
  function _grownLegs(list, p, skin) { return _legGrow && list.includes('torso_bare') ? _trousersOf(p) : skin; }
  // the body's new rows (grown): the tunic, or a bare-chested man's trousers, B rows below where it ended
  function _grownHem(ctx, cls, list, p, x, y0, w) {
    const G = _growOf(cls);
    if (!G) return;
    px(ctx, x, y0, w, G.B + 1, list.includes('torso_bare') ? _trousersOf(p) : p.tunic);   // (a row more, over the legs' top)
  }
  const _touch = (at, fac, cls, ctx, x, y, v, f, list) => { if (II.spriteTouches) II.spriteTouches.paint(at, f.view, fac.id, cls, (v && v.tier) || 1, ctx, fac.pal, x, y, { f, list }); };
  const _greaves = (fac, cls, v) => (II.spriteTouches ? II.spriteTouches.greaves(fac.id, cls, (v && v.tier) || 1) : null);
  const _wears = (fac, cls, v, name) => !!II.spriteTouches && _v2() && II.spriteTouches.worn(fac.id, cls, (v && v.tier) || 1).chest.includes(name);
  // a cloak down his back, its border gilded on an elite's
  function _backCloak(ctx, p, x, y, w, len, gilt) {
    px(ctx, x, y, w, len, p.cloak); px(ctx, x, y, 1, len, sh(p.cloak, -0.25)); px(ctx, x + w - 1, y, 1, len, sh(p.cloak, -0.25));
    if (_v2()) { px(ctx, x + (w >> 1), y + 2, 1, len - 2, sh(p.cloak, -0.15)); if (gilt) px(ctx, x, y + len - 1, w, 1, GOLD); }
  }
  const _beltDown = cls => { const G = _growOf(cls); return G && cls !== 'heavy' && cls !== 'triarius' ? G.B : 0; };
  // An arm in column ax from row `top`: down at his side to the hand, raised above the shoulder, or (from
  // the front) thrust forward — the hand before the chest.
  function arm(ctx, ax, y, top, len, sleeve, skin, state) {
    if (state === 'up') { px(ctx, ax, y + top - 3, 1, 4, sleeve); px(ctx, ax, y + top - 4, 1, 1, skin); return; }
    if (state === 'thrust') { px(ctx, ax, y + top, 1, 2, sleeve); return; }
    px(ctx, ax, y + top, 1, len, sleeve);
    px(ctx, ax, y + top + len, 1, 1, skin);
  }

  // ── The bodies ─────────────────────────────────────────────────────────────────────────────────────────
  // The heavy foot: legs to y+9, the tunic's skirt, the body armour, the arms, the head y-10..y-6.
  function heavy(ctx, fac, x, y, v, f, cls) {
    const p = fac.pal, back = f.view === 'back', list = _partsFor(fac, 'heavy', v), tier = (v && v.tier) || 1;
    const GG = _grownStart(ctx, cls, list);
    _shins = _greaves(fac, cls, v);
    const kn = f.knee && II.spriteSpecials;                 // (the Triarii on one knee: he sinks, his shoulders by six rows)
    if (kn) { ctx.translate(0, GG ? 6 : 3); kn.kneeling(ctx, x, y + (GG ? 6 : 6), p.leather, sh(p.leather, -0.35), back); if (f.dip) ctx.translate(0, 1); }
    else { legs(ctx, x, y + 3, y + 9, 2, p.legs || p.leather, sh(p.leather, -0.3), f); _parts(cls, list, 'legs', ctx, p, x, y, f); }
    _legGrow = _shins = null;
    ctx.translate(f.sx || 0, f.up);
    _grownHem(ctx, cls, list, p, x - 4, y + 4, 8);
    if (back && tier >= 2) { /* the cloak is over his back: painted after the body */ }
    else if (tier >= 2) { px(ctx, x - 5, y - 5, 1, 9, p.cloak); px(ctx, x + 4, y - 5, 1, 9, sh(p.cloak, -0.25)); }   // its edges behind his shoulders
    _parts(cls, list, 'under', ctx, p, x, y, f);
    px(ctx, x - 4, y + 1, 8, 3, p.tunic);
    px(ctx, x - 4, y - 4, 8, 5, p.armor);
    px(ctx, x - 4, y - 3, 8, 1, sh(p.armor, back ? 0.05 : 0.15));
    px(ctx, x - 4, y + 1, 8, 1, BELT);
    const sleeve = sh(p.armor, -0.1), wa = hand(cls, f), sa = shieldArm(cls, f);
    arm(ctx, x + sa, y, -4, 4, sleeve, p.skin, 'down');
    if (wa.line) { const sc = x + (back ? -(ARMS[cls] || ARMS.heavy).wpn - 1 : (ARMS[cls] || ARMS.heavy).wpn); pxSeg(ctx, sc, y - 4, x + wa.x, y + wa.y - 1, sleeve); px(ctx, x + wa.x, y + wa.y, 1, 1, p.skin); }
    else if (f.arm !== 'thrust' || !back) arm(ctx, x + wa.x, y, -4, 4, sleeve, p.skin, f.arm === 'none' ? 'down' : f.arm);
    else arm(ctx, x + wa.x, y, -4, 2, sleeve, p.skin, 'thrust');
    _touch('cloth', fac, cls, ctx, x, y, v, f, list);
    _parts(cls, list, 'body', ctx, p, x, y, f);
    _touch('chest', fac, cls, ctx, x, y, v, f, list);
    px(ctx, x - 1, y - 5, 3, 1, p.skin);
    if (back) { px(ctx, x - 2, y - 10, 5, 4, hairOf(p)); px(ctx, x - 1, y - 6, 3, 1, p.skin); }
    else { px(ctx, x - 2, y - 10, 5, 5, p.skin); px(ctx, x - 1, y - 8, 1, 1, EYE); px(ctx, x + 1, y - 8, 1, 1, EYE); }
    _touch('face', fac, cls, ctx, x, y, v, f, list);
    // the cloak down his back (v2: a veteran's to the belt, an elite's to the hem)
    if (back && tier >= 2 && !_wears(fac, cls, v, 'pelt')) _backCloak(ctx, p, x - 4, y - 5, 8, tier > 2 ? 11 : _v2() ? 6 : 9, tier > 2);
    _parts(cls, list, 'over', ctx, p, x, y, f, fac, v);
    _touch('over', fac, cls, ctx, x, y, v, f, list);
    if (tier >= 3 && !_v2()) { px(ctx, x - 4, y + 1, 8, 1, GOLD); if (!back) { px(ctx, x - 1, y - 5, 3, 1, GOLD); } }
    if (kn) ctx.translate(0, -(GG ? 6 : 3) - (f.dip ? 1 : 0));
    ctx.translate(-(f.sx || 0), -f.up);
    if (GG) ctx.translate(0, GG);
  }

  // The light foot (the archers alike): bare legs to y+7 (y+8), the tunic, bare arms, the head y-7..y-3.
  function light(ctx, fac, x, y, v, f, cls) {
    const p = fac.pal, back = f.view === 'back', archer = cls === 'arc' || cls === 'bellybow';
    const list = _partsFor(fac, archer ? 'arc' : 'light', v), tier = (v && v.tier) || 1;
    const GG = _grownStart(ctx, cls, list), pelt = _wears(fac, cls, v, 'pelt');
    _shins = _greaves(fac, cls, v);
    legs(ctx, x, y + (archer ? 3 : 2), y + (archer ? 8 : 7), GG ? 2 : 1, _grownLegs(list, p, p.skin), sh(p.leather, -0.3), f);
    _parts(cls, list, 'legs', ctx, p, x, y, f);
    _legGrow = _shins = null;
    ctx.translate(f.sx || 0, f.up);
    _grownHem(ctx, cls, list, p, x - 3, y + 3, 6);
    if (tier >= (_v2() ? 3 : 2) && !back && !pelt) { px(ctx, x - 4, y - 3, 1, 7, p.cloak); px(ctx, x + 3, y - 3, 1, 7, sh(p.cloak, -0.25)); }
    _parts(cls, list, 'under', ctx, p, x, y, f);
    px(ctx, x - 3, y - 2, 6, 5, p.tunic);
    px(ctx, x - 3, y - 2, 6, 1, sh(p.tunic, back ? 0.05 : 0.18));
    const bd = _beltDown(cls);
    px(ctx, x - 3, (archer ? y + 2 + (bd ? 1 : 0) : y + 1) + bd, 6, 1, archer ? p.accent : BELT);
    const wa = hand(cls, f), sa = shieldArm(cls, f);
    if (!(archer && f.arm !== 'none' && f.bow === 'drawn')) {
      px(ctx, x + sa, y - 2, 1, 3, p.skin);
      if (wa.line) { const sc = x + (back ? -(ARMS[cls] || ARMS.light).wpn - 1 : (ARMS[cls] || ARMS.light).wpn); pxSeg(ctx, sc, y - 2, x + wa.x, y + wa.y, p.skin); }
      else if (f.arm === 'up') px(ctx, x + wa.x, y - 5, 1, 3, p.skin);
      else if (f.arm !== 'thrust') px(ctx, x + wa.x, y - 2, 1, 3, p.skin);
      else if (!back) px(ctx, x + wa.x, y - 3, 1, 1, p.skin);
    }
    _touch('cloth', fac, cls, ctx, x, y, v, f, list);
    _parts(cls, list, 'body', ctx, p, x, y, f);
    _touch('chest', fac, cls, ctx, x, y, v, f, list);
    if (back) { px(ctx, x - 2, y - 7, 5, 4, hairOf(p)); px(ctx, x - 1, y - 3, 3, 1, p.skin); if (_v2()) { px(ctx, x - 2, y - 4, 1, 1, p.skin); px(ctx, x + 2, y - 4, 1, 1, p.skin); } }
    else { px(ctx, x - 2, y - 7, 5, 5, p.skin); px(ctx, x - 1, y - 5, 1, 1, EYE); px(ctx, x + 1, y - 5, 1, 1, EYE); }
    _touch('face', fac, cls, ctx, x, y, v, f, list);
    if (_v2()) { if (tier > 2 && back && !pelt) _backCloak(ctx, p, x - 3, y - 2, 6, 8, true); }
    else if (tier >= 2 && back) { px(ctx, x - 3, y - 2, 6, tier > 2 ? 8 : 6, p.cloak); px(ctx, x - 3, y - 2, 1, tier > 2 ? 8 : 6, sh(p.cloak, -0.25)); }
    const bowman = archer && cls === 'arc' && !list.includes('sling') && !list.includes('javelin_throw');
    if (bowman && back && !list.includes('gorytos')) quiver(ctx, p, x, y);
    if (f.dagger && cls === 'arc') {
      // (the dagger, §21i: the bow, or the sling or the javelins, put by; the blade in the hand, the bow across the back)
      if (_v2()) _parts(cls, list.filter(n => n !== 'sling' && n !== 'javelin_throw'), 'over', ctx, p, x, y, f, fac, v);   // (his cap or helmet kept on)
      if (bowman) pxSeg(ctx, x - 4, y - 6, x + 3, y + 3, sh(_kitFor(fac).bow, back ? 0 : -0.25));
      blade(ctx, x, y, f, cls, 2, '#d8d8d8', '#5a3818');
    } else {
    _parts(cls, list, 'over', ctx, p, x, y, f, fac, v);
    if (bowman && f.arm !== 'none') bow(ctx, p, x, y, f, _kitFor(fac).bow);
    }
    _touch('over', fac, cls, ctx, x, y, v, f, list);
    if (cls === 'bellybow' && f.arm !== 'none') { if (!f.span) gastraphetes(ctx, x, y, f); if ((f.span || f.lay) && II.spriteSpecials) II.spriteSpecials.bow(ctx, x, y, f, y + 9 + (GG || 0) - f.up); }
    if (tier >= 3 && !_v2()) px(ctx, x - 3, archer ? y + 2 : y + 1, 6, 1, GOLD);
    ctx.translate(-(f.sx || 0), -f.up);
    if (GG) ctx.translate(0, GG);
  }
  // A bowman's quiver across his back, seen from behind: the case, its fletchings over his shoulder (a people's
  // gorytos is its own part, at his hip).
  function quiver(ctx, p, x, y) {
    if (_v2()) {   // (slung low across his back, from the right shoulder to the left hip: its mouth's dark rim, the feathers' ends just over it)
      const c = sh(p.leather, 0.1), d = sh(p.leather, -0.22);
      for (let r = 0; r < 6; r++) { const X = x + 1 - (r >> 1); px(ctx, X, y - 1 + r, 2, 1, c); px(ctx, X + 1, y - 1 + r, 1, 1, d); }
      px(ctx, x - 1, y + 5, 2, 1, sh(p.leather, -0.4)); px(ctx, x + 1, y - 1, 2, 1, sh(p.leather, -0.45));
      px(ctx, x + 1, y - 2, 1, 1, '#b8ac94'); px(ctx, x + 2, y - 2, 1, 1, sh(p.accent, -0.15));
      pxSeg(ctx, x - 3, y - 2, x - 1, y, sh(p.tunic, -0.3));               // (its strap, dark on his cloth: the case alone reads)
      return;
    }
    px(ctx, x, y - 4, 2, 6, p.leather); px(ctx, x, y - 4, 1, 6, sh(p.leather, 0.15));
    px(ctx, x, y - 6, 1, 2, '#e8e0cc'); px(ctx, x + 1, y - 5, 1, 1, '#e8e0cc'); px(ctx, x + 1, y - 6, 1, 1, p.accent);
  }
  // The bow, in the left hand: from the front upright before his left side, drawn at you (its head a point
  // of steel) or at rest low; from behind its ends past his left side, the string drawn to his cheek.
  function bow(ctx, p, x, y, f, color) {
    const back = f.view === 'back', bx = back ? x - 5 : x + 4;
    if (_v2()) px(ctx, back ? bx : bx - 1, f.bow === 'drawn' ? y - 3 : y + 1, 2, 1, p.skin);   // (his fist on its grip, joined to his arm)
    if (f.bow === 'drawn') {
      const hx = back ? x + 3 : x - 3;
      px(ctx, back ? x - 4 : x + 3, y - 3, 1, 1, p.skin);                 // the bow hand
      px(ctx, hx, y - 5, 1, 2, p.skin);                                    // the drawing hand at the cheek
      if (!back) {
        pxSeg(ctx, bx, y - 9, bx + 1, y - 4, color); pxSeg(ctx, bx + 1, y - 4, bx, y + 1, color);
        px(ctx, bx - 1, y - 4, 1, 1, '#cccccc');
      } else if (_v2()) {                                                   // (the whole bow, past his left hand)
        pxSeg(ctx, bx, y - 9, bx - 1, y - 4, color); pxSeg(ctx, bx - 1, y - 4, bx, y + 1, color);
        pxSeg(ctx, hx, y - 4, bx + 1, y - 4, '#ddc090');
      } else {
        px(ctx, bx, y - 9, 1, 3, color); px(ctx, bx, y + 1, 1, 3, color);
        pxSeg(ctx, hx, y - 4, bx + 1, y - 4, '#ddc090');
      }
    } else if (!back || _v2()) {
      const o = back ? -1 : 1;
      pxSeg(ctx, bx, y - 3, bx + o, y + 1, color); pxSeg(ctx, bx + o, y + 1, bx, y + 5, color);
    } else {
      px(ctx, bx, y - 2, 1, 2, color); px(ctx, bx, y + 3, 1, 2, color);
    }
  }
  // The belly-bow: held level at his belt, its prod across him (from the front its stock end-on, a dark
  // square; from behind the stock's butt against his belly hidden, the prod's ends beyond him).
  function gastraphetes(ctx, x, y, f) {
    const back = f.view === 'back';
    px(ctx, x - 5, y + 1, 11, 1, '#6a4418');
    if (!back) { px(ctx, x - 1, y, 2, 2, '#4a2a10'); px(ctx, x - 5, y, 1, 1, '#ddc090'); px(ctx, x + 5, y, 1, 1, '#ddc090'); }
  }

  // The horse and its rider. From the front the horse's breast and forelegs, its head before the rider (the
  // rider's body above it, his legs either side); from behind its quarters, hind legs and tail, the rider's
  // back over them. The barding and the rider's kit are the cav parts.
  function cav(ctx, fac, x, y, v, f) {
    if (_grownHorse()) { II.spriteHorse.view(ctx, fac, x, y, v, f); return; }
    const p = fac.pal, back = f.view === 'back', look = v && v.look && UNIT_LOOKS[v.look], tier = (v && v.tier) || 1;
    const coat = (look && look.horse) || _kitFor(fac).horse, mane = sh(coat, -0.4), leg = sh(coat, -0.15), hoof = '#1a0a00';
    const list = _partsFor(fac, 'cav', v), g = f.gal;
    for (let i = 0; i < 2; i++) {
      px(ctx, i ? x + 2 : x - 3, y + 5, 1, 5 - g[i], sh(coat, -0.35));      // the far pair, darker, between
      px(ctx, i ? x + 2 : x - 4, y + 5, 2, 6 - g[i], leg);
      px(ctx, i ? x + 2 : x - 4, y + 11 - g[i], 2, 1, hoof);
    }
    ctx.translate(0, f.ride);
    _parts('cav', list, 'under', ctx, p, x, y, f);
    if (!back) {
      pxOval(ctx, x - 5, y - 1, 11, 8, coat);
      px(ctx, x - 4, y, 9, 1, sh(coat, 0.15));
      px(ctx, x - 6, y - 1, 1, 4, p.leather); px(ctx, x + 6, y - 1, 1, 4, p.leather);   // his legs either side
      px(ctx, x - 3, y - 6, 7, 5, p.tunic); px(ctx, x - 3, y - 3, 7, 1, p.accent);
      _parts('cav', list, 'body', ctx, p, x, y, f);
      if (tier >= 2) { px(ctx, x - 4, y - 6, 1, tier > 2 ? 5 : 3, p.cloak); px(ctx, x + 4, y - 6, 1, tier > 2 ? 5 : 3, sh(p.cloak, -0.25)); }
      px(ctx, x - 1, y - 9, 3, 3, p.skin); px(ctx, x - 1, y - 8, 1, 1, EYE); px(ctx, x + 1, y - 8, 1, 1, EYE);
      px(ctx, x - 2, y - 11, 5, 2, p.helm); px(ctx, x - 2, y - 9, 1, 1, sh(p.helm, -0.15)); px(ctx, x + 2, y - 9, 1, 1, sh(p.helm, -0.15));
      // the horse's head before him: the face, ears, eyes either side, the forelock, the muzzle, the bridle
      const hy = g[0] || g[1] ? 0 : 1;
      px(ctx, x - 1, y - 3 + hy, 3, 6, coat); px(ctx, x - 1, y + 2 + hy, 3, 1, sh(coat, -0.3));
      px(ctx, x - 2, y - 2 + hy, 1, 2, coat); px(ctx, x + 2, y - 2 + hy, 1, 2, coat);
      px(ctx, x - 2, y - 4 + hy, 1, 1, mane); px(ctx, x + 2, y - 4 + hy, 1, 1, mane);
      px(ctx, x - 2, y - 2 + hy, 1, 1, hoof); px(ctx, x + 2, y - 2 + hy, 1, 1, hoof);
      px(ctx, x, y - 3 + hy, 1, 1, mane);
      px(ctx, x - 1, y - 1 + hy, 3, 1, p.accent);
    } else {
      pxOval(ctx, x - 6, y - 1, 13, 9, coat);
      px(ctx, x - 4, y - 1, 9, 1, sh(coat, 0.15));
      px(ctx, x, y + 1, 1, 6, sh(coat, -0.25));
      const sw = g[0] ? -1 : g[1] ? 1 : 0;                                   // the tail swings at the gallop
      px(ctx, x + sw, y - 1, 1, 2, mane); px(ctx, x - 1 + sw, y + 1, 2, 5, mane); px(ctx, x - 1 + sw * 2, y + 6, 2, 2, mane);
      px(ctx, x - 7, y - 2, 1, 4, p.leather); px(ctx, x + 7, y - 2, 1, 4, p.leather);
      px(ctx, x - 3, y - 7, 7, 5, p.tunic); px(ctx, x - 3, y - 4, 7, 1, p.accent);
      _parts('cav', list, 'body', ctx, p, x, y, f);
      if (tier >= 2) { px(ctx, x - 2, y - 6, 5, tier > 2 ? 9 : 7, p.cloak); px(ctx, x - 2, y - 6, 1, tier > 2 ? 9 : 7, sh(p.cloak, -0.25)); }
      px(ctx, x - 1, y - 9, 3, 2, hairOf(p)); px(ctx, x - 1, y - 8, 3, 1, p.skin);
      px(ctx, x - 2, y - 11, 5, 2, p.helm); px(ctx, x - 2, y - 9, 5, 1, sh(p.helm, -0.2));
    }
    // the rider's arms: the weapon arm out to its side, the other on the reins
    const wa = hand('cav', f);
    if (f.arm !== 'thrust' || !back) px(ctx, x + wa.x, y + (f.arm === 'up' ? -9 : -6), 1, f.arm === 'up' ? 4 : 4, p.tunic);
    _parts('cav', list, 'over', ctx, p, x, y, f);
    if (tier >= 3) { px(ctx, x - 1, y - 6, 2, 1, GOLD); px(ctx, x - 1, back ? y - 1 : y + 1, 3, 1, GOLD); }
    ctx.translate(0, -f.ride);
  }

  addBody('heavy', (ctx, fac, x, y, v, f) => heavy(ctx, fac, x, y, v, f, 'heavy'));
  addBody('triarius', (ctx, fac, x, y, v, f) => heavy(ctx, fac, x, y, Object.assign({}, v, { look: 'uu_triarius' }), f, 'triarius'));
  addBody('light', (ctx, fac, x, y, v, f) => light(ctx, fac, x, y, v, f, 'light'));
  addBody('arc', (ctx, fac, x, y, v, f) => light(ctx, fac, x, y, v, f, 'arc'));
  addBody('bellybow', (ctx, fac, x, y, v, f) => light(ctx, fac, x, y, Object.assign({}, v, { look: 'uu_bellybow' }), f, 'bellybow'));
  addBody('cav', cav);

  /** A man of draw class `unitKey` seen from `v.view` ('front' | 'back'), his anchor at (x, y) (the side
   *  painter's): true if painted, false if the class has no body for the view yet (the caller paints the
   *  side). */
  function draw(ctx, fac, unitKey, x, y, v) {
    const Q = II.spriteQuarter && II.spriteQuarter.TURN[v.view];
    if (Q) {                                               // (turned: unit-sprites-views-quarter.js)
      const w = Q.at, q = Object.assign({}, v, { view: w });
      return II.spriteQuarter.draw(ctx, fac, unitKey, x, y, v, pose(_swung(fac, unitKey, q), w, unitKey));
    }
    const body = BODIES[unitKey];
    if (!body) return false;
    body(ctx, fac, x, y, v, pose(_swung(fac, unitKey, v), v.view, unitKey));
    return true;
  }

  II.spriteViews = Object.assign(II.spriteViews || {}, { draw, addParts, addBody, own, part, pose, nearest, hand, shieldArm, shieldBox, blade, shaft, legs, VPOSE, PARTS, NEAREST });
})();

;
// js/unit-sprites-views-heavy.js
/* ============================================================================
 * unit-sprites-views-heavy.js — the heavy foot's parts seen from the front and from behind
 * (II.spriteViews.addParts('heavy', …); the contract: unit-sprites-views.js).
 *
 * One entry per HEAVY_PARTS name (unit-sprites-parts.js), the same rows as its side painter — a
 * helmet's bowl, a crest's height, a beard's place — drawn square on: from the front what faces you
 * (the face's guards, a shield's face, a weapon in the right hand: the viewer's left), from behind
 * what is on his back (a neck guard, hair, a cloak, a shield's rim beyond his left side, the weapon in
 * the viewer's right). Weapons and shields through the shared helpers (blade, shaft, shieldBox), so every
 * kit holds them alike.
 * ==========================================================================*/
(function () {
  'use strict';

  const V = II.spriteViews, sh = (c, k) => lighten(c, k);
  const BRONZE = '#b07a2a', BRONZE_L = '#dcac58', BRONZE_D = '#7a5018', STEEL = '#cccccc', HILT = '#8a6020';
  const hairOf = p => p.hair || '#3a2010';

  // A shield of w × h where V.shieldBox stands it, its top on the side painter's row `top`.
  function sbox(f, w, h, top) { const b = V.shieldBox('heavy', f, w, h); return { x: b.x, y: b.y + top + 1 + (h >> 1) }; }
  // A pole too long for the shaft's overhead lift (a pike, the hasta): upright, `top` rows above his hand and
  // `butt` below; raised he lifts it `raise` rows; levelled at you (or away) as V.shaft levels any shaft.
  function pole(ctx, x, y, f, top, butt, raise, wood, tip, tipLen) {
    const hy = V.hand('heavy', f).y, up = f.arm === 'up';
    V.shaft(ctx, x, y, f, 'heavy', top + (up ? raise - 3 : 0) + hy, wood, tip, tipLen, butt - (up ? raise : 0) - hy);
  }
  // A hafted weapon (axe, sagaris, falx): the haft as a shaft, `head(hx, row, out)` at its top; swung at you from
  // the front, `swing(hx, hy)` before his chest; from behind only the haft's end over his shoulder.
  function hafted(ctx, x, y, f, top, butt, wood, head, swing) {
    if (f.arm === 'none') return;
    const h = V.hand('heavy', f), hx = x + h.x, hy = y + h.y;
    if (f.arm === 'thrust' && !h.hidden) { px(ctx, hx, hy, 1, 2, wood); swing(hx, hy); return; }
    const end = V.shaft(ctx, x, y, f, 'heavy', top, wood, wood, 0, butt);
    if (end) { head(end[0], end[1], h.out); return; }   // (unit sprites v2's holds: the head where the slanted haft ends)
    if (f.arm !== 'thrust') head(hx, hy - (f.arm === 'up' ? top + 3 : top), h.out);
  }
  // The body's arms again in colour c, over a torso part that recoloured the body (sleeves of its stuff).
  function arms(ctx, x, y, f, c) {
    const w = V.hand('heavy', f);
    px(ctx, x + V.shieldArm('heavy', f), y - 4, 1, 4, c);
    if (f.arm === 'up') px(ctx, x + w.x, y - 7, 1, 4, c);
    else px(ctx, x + w.x, y - 4, 1, f.arm === 'thrust' ? 2 : 4, c);
  }

  // The rows a shield to the feet takes on for a grown man, its foot on the ground as he crouches or falls back.
  const _toGround = f => (UnitSprites.v2 ? GROW.heavy.T - 1 : 0) - Math.max(0, f.up || 0) - Math.max(0, f.shd[1]);

  V.addParts('heavy', {
    // Rome's Legionnaire ─────────────────────────────────────────────────────
    // (on his body, under a cloak down his back)
    mail_rings: {
      get body() { return UnitSprites.v2; },
      front(ctx, p, x, y) { for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) px(ctx, x - 4 + c * 2 + (r & 1), y - 3 + r, 1, 1, sh(p.armor, -0.25)); },
      back(ctx, p, x, y) { for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) px(ctx, x - 4 + c * 2 + (r & 1), y - 3 + r, 1, 1, sh(p.armor, -0.25)); },
    },
    // the bronze Montefortino: the bowl lit from the left, the brim, the knob; from the front the cheek
    // guards down either side of the face, from behind the neck guard across the nape
    helm_montefortino_bronze: {
      front(ctx, p, x, y) {
        px(ctx, x - 3, y - 9, 1, 3, BRONZE); px(ctx, x + 3, y - 9, 1, 3, BRONZE);
        px(ctx, x - 3, y - 12, 7, 3, BRONZE); px(ctx, x - 2, y - 12, 3, 1, BRONZE_L); px(ctx, x - 3, y - 11, 1, 1, BRONZE_L);
        px(ctx, x - 3, y - 10, 7, 1, BRONZE_D); px(ctx, x - 1, y - 13, 3, 1, BRONZE); px(ctx, x, y - 14, 1, 1, BRONZE_L);
      },
      back(ctx, p, x, y) {
        px(ctx, x - 3, y - 12, 7, 3, BRONZE); px(ctx, x - 2, y - 12, 3, 1, BRONZE_L); px(ctx, x - 3, y - 11, 1, 1, BRONZE_L);
        px(ctx, x - 3, y - 10, 7, 1, BRONZE_D); px(ctx, x - 1, y - 13, 3, 1, BRONZE); px(ctx, x, y - 14, 1, 1, BRONZE_L);
        px(ctx, x - 3, y - 9, 7, 1, BRONZE_D);
      },
    },
    plumes_hastati: {
      front(ctx, p, x, y) { const c = p.crestColor || p.cloak; px(ctx, x - 2, y - 16, 1, 2, c); px(ctx, x, y - 17, 1, 3, c); px(ctx, x + 2, y - 16, 1, 2, c); },
      back(ctx, p, x, y) { const c = p.crestColor || p.cloak; px(ctx, x - 2, y - 16, 1, 2, c); px(ctx, x, y - 17, 1, 3, c); px(ctx, x + 2, y - 16, 1, 2, c); },
    },
    // the oval scutum: its face from the front, its spine and boss; from behind its rim beyond his left side
    shield_oval_spine: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = V.shieldBox('heavy', f, 7, 13), X = x + b.x, Y = y + b.y;
        pxOval(ctx, X, Y, 7, 13, p.shield);
        px(ctx, X + 1, Y + 1, 1, 11, sh(p.shield, 0.15));
        px(ctx, X + 3, Y + 1, 1, 11, sh(p.shield, -0.3));
        pxOval(ctx, X + 2, Y + 5, 3, 3, p.accent);
      },
      backUnder(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = V.shieldBox('heavy', f, 7, 13);
        pxOval(ctx, x + b.x, y + b.y, 7, 13, sh(p.shield, -0.35));
      },
      back() {},
    },
    sword_gladius: {
      front(ctx, p, x, y, f) { V.blade(ctx, x, y, f, 'heavy', 4, STEEL, HILT); },
      back(ctx, p, x, y, f) { V.blade(ctx, x, y, f, 'heavy', 4, STEEL, HILT); },
    },

    // ── Helmets, caps, hair ───────────────────────────────────────────────────
    // the Attic helmet: the stepped bowl; from the front the cheek pieces, from behind its flare over the nape
    helm_attic: {
      front(ctx, p, x, y) { attic(ctx, p, x, y); px(ctx, x - 3, y - 10, 1, 2, p.helm); px(ctx, x + 3, y - 10, 1, 2, p.helm); },
      back(ctx, p, x, y) { attic(ctx, p, x, y); px(ctx, x - 3, y - 10, 7, 1, p.helm); px(ctx, x - 3, y - 9, 1, 2, p.helm); px(ctx, x + 3, y - 9, 1, 2, p.helm); },
    },
    // the iron Montefortino: Rome's bronze one in the people's metal, unlit
    helm_montefortino: {
      front(ctx, p, x, y) { monte(ctx, p, x, y); px(ctx, x - 3, y - 9, 1, 3, p.helm); px(ctx, x + 3, y - 9, 1, 3, p.helm); },
      back(ctx, p, x, y) { monte(ctx, p, x, y); px(ctx, x - 3, y - 9, 7, 1, sh(p.helm, -0.25)); },
    },
    // the Phrygian helmet: the bowl, the brim wider than the head
    helm_phrygian: {
      front(ctx, p, x, y) { phrygian(ctx, p, x, y); },
      back(ctx, p, x, y) { phrygian(ctx, p, x, y); },
    },
    helm_phrygian_high: {
      front(ctx, p, x, y) { phrygian(ctx, p, x, y - 1); },
      back(ctx, p, x, y) { phrygian(ctx, p, x, y - 1); },
    },
    // the spangenhelm: a cone of plates, its finial
    helm_spangen: {
      front(ctx, p, x, y) { spangen(ctx, p, x, y); },
      back(ctx, p, x, y) { spangen(ctx, p, x, y); },
    },
    // the plain cap and its knob
    helm_cap: {
      front(ctx, p, x, y) { px(ctx, x - 3, y - 11, 7, 2, p.helm); px(ctx, x, y - 12, 1, 1, '#3a2010'); },
      back(ctx, p, x, y) { px(ctx, x - 3, y - 11, 7, 2, p.helm); px(ctx, x, y - 12, 1, 1, '#3a2010'); },
    },
    // the soft tiara: its top nodding forward; from the front the flaps either side of the face and over the
    // chin, from behind the flap over the nape
    cap_tiara: {
      front(ctx, p, x, y) {
        px(ctx, x - 3, y - 12, 7, 3, p.helm); px(ctx, x - 1, y - 13, 3, 1, p.helm);
        px(ctx, x - 3, y - 9, 1, 4, p.helm); px(ctx, x + 3, y - 9, 1, 4, p.helm); px(ctx, x - 2, y - 6, 5, 1, p.helm);
      },
      back(ctx, p, x, y) { px(ctx, x - 3, y - 12, 7, 3, p.helm); px(ctx, x - 1, y - 13, 3, 1, p.helm); px(ctx, x - 3, y - 9, 7, 4, p.helm); },
    },
    // the Iberian helmet and its horsehair crest, falling down his back
    helm_crest_hair: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 12, 5, 1, p.helm); px(ctx, x - 3, y - 11, 7, 2, p.helm); px(ctx, x - 1, y - 14, 3, 2, p.crestColor); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 12, 5, 1, p.helm); px(ctx, x - 3, y - 11, 7, 2, p.helm); px(ctx, x - 1, y - 14, 3, 4, p.crestColor); px(ctx, x, y - 10, 1, 2, p.crestColor); },
    },
    // the Illyrian helmet: the twin ridges and the crest between them; from the front the cheek guards, from
    // behind the long neck guard
    helm_illyrian: {
      front(ctx, p, x, y) { illyrian(ctx, p, x, y); px(ctx, x - 3, y - 9, 1, 2, p.helm); px(ctx, x + 3, y - 9, 1, 2, p.helm); },
      back(ctx, p, x, y) { illyrian(ctx, p, x, y); px(ctx, x - 3, y - 9, 7, 2, p.helm); px(ctx, x - 3, y - 7, 1, 2, p.helm); px(ctx, x + 3, y - 7, 1, 2, p.helm); },
    },
    // the felt pileus: its tip bent forward (from the front the fold's underside)
    cap_pileus: {
      front(ctx, p, x, y) { pileus(ctx, p, x, y); px(ctx, x - 1, y - 14, 3, 1, sh(p.helm, -0.2)); },
      back(ctx, p, x, y) { pileus(ctx, p, x, y); px(ctx, x - 1, y - 14, 3, 1, p.helm); },
    },
    // the headcloth bound with its cord; from the front its ends beside the face, from behind down to his
    // shoulders
    headcloth: {
      front(ctx, p, x, y) { px(ctx, x - 3, y - 11, 7, 3, p.helm); px(ctx, x - 3, y - 10, 7, 1, '#2a1808'); px(ctx, x - 3, y - 9, 1, 5, p.helm); px(ctx, x + 3, y - 9, 1, 5, p.helm); },
      back(ctx, p, x, y) { px(ctx, x - 3, y - 11, 7, 7, p.helm); px(ctx, x - 3, y - 10, 7, 1, '#2a1808'); },
    },
    // the steppe's pointed felt hood: the cone, the lappets over the ears; from behind the flap down the nape
    hood_pointed: {
      front(ctx, p, x, y) { const d = sh(p.helm, -0.28); hood(ctx, p, x, y); px(ctx, x - 3, y - 9, 1, 4, d); px(ctx, x + 3, y - 9, 1, 4, d); },
      back(ctx, p, x, y) { const d = sh(p.helm, -0.28); hood(ctx, p, x, y); px(ctx, x - 2, y - 9, 5, 5, p.helm); px(ctx, x - 3, y - 9, 1, 4, d); px(ctx, x + 3, y - 9, 1, 4, d); },
    },
    // the beast's-hide helmet: the mottled cap, its rough edge over the brow; from behind the hide over the
    // nape and the beast's tail
    helm_hide: {
      front(ctx, p, x, y) { hide(ctx, p, x, y); },
      back(ctx, p, x, y) {
        hide(ctx, p, x, y); px(ctx, x - 2, y - 9, 5, 3, p.helm);
        px(ctx, x, y - 10, 1, 5, sh(p.helm, -0.32)); px(ctx, x, y - 5, 1, 1, sh(p.helm, 0.22));
      },
    },
    // the Suebian knot over his right temple (the viewer's left from the front, his right from behind)
    hair_suebian: {
      front(ctx, p, x, y) { const c = hairOf(p); px(ctx, x - 2, y - 11, 5, 2, c); px(ctx, x - 3, y - 10, 1, 3, c); px(ctx, x + 3, y - 10, 1, 3, c); px(ctx, x - 4, y - 12, 2, 2, c); },
      back(ctx, p, x, y) { const c = hairOf(p); px(ctx, x - 2, y - 11, 5, 1, c); px(ctx, x - 3, y - 10, 1, 3, c); px(ctx, x + 3, y - 10, 1, 3, c); px(ctx, x + 3, y - 12, 2, 2, c); },
    },
    // the limed hair stiffened up in spikes
    hair_limed: {
      front(ctx, p, x, y) { limed(ctx, x, y); },
      back(ctx, p, x, y) { limed(ctx, x, y); },
    },
    // braids either side of the head, a gold bead at their ends
    hair_braided: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 11, 5, 2, hairOf(p)); braids(ctx, p, x, y); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 11, 5, 1, hairOf(p)); braids(ctx, p, x, y); },
    },
    // the Arabs' long hair bound with the red cord, falling to the shoulders
    hair_bound: {
      front(ctx, p, x, y) { const c = hairOf(p); px(ctx, x - 2, y - 11, 5, 1, c); px(ctx, x - 3, y - 10, 1, 6, c); px(ctx, x + 3, y - 10, 1, 6, c); px(ctx, x - 2, y - 10, 5, 1, CORD); },
      back(ctx, p, x, y) { const c = hairOf(p); px(ctx, x - 2, y - 11, 5, 1, c); px(ctx, x - 3, y - 10, 7, 6, c); px(ctx, x - 2, y - 4, 5, 1, c); px(ctx, x - 2, y - 10, 5, 1, CORD); },
    },
    // Egypt's wig, down either side of the face, from behind over the back of the head; the broad collar
    wig: {
      front(ctx, p, x, y) { const w = '#1a0e04'; px(ctx, x - 2, y - 11, 5, 2, w); px(ctx, x - 3, y - 10, 1, 5, w); px(ctx, x + 3, y - 10, 1, 5, w); },
      back(ctx, p, x, y) { const w = '#1a0e04'; px(ctx, x - 2, y - 11, 5, 1, w); px(ctx, x - 3, y - 10, 7, 5, w); },
    },
    collar: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 5, 5, 1, p.helm); px(ctx, x - 1, y - 4, 3, 1, p.accent); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 5, 5, 1, p.helm); },
    },
    beard: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 7, 5, 2, hairOf(p)); px(ctx, x - 1, y - 5, 3, 1, hairOf(p)); },
      back() {},
    },
    // the triarius's grey beard: the jaw's shade either side, the mouth
    beard_grey: {
      front(ctx, p, x, y) {
        px(ctx, x - 2, y - 7, 5, 2, '#cfcac0'); px(ctx, x - 1, y - 5, 3, 1, '#cfcac0');
        px(ctx, x - 2, y - 6, 1, 1, '#9e998f'); px(ctx, x + 2, y - 6, 1, 1, '#9e998f'); px(ctx, x - 1, y - 7, 3, 1, '#9e998f');
      },
      back() {},
    },
    moustache: {
      front(ctx, p, x, y) { px(ctx, x - 1, y - 7, 3, 1, hairOf(p)); },
      back() {},
    },
    torc: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 5, 5, 1, GOLD); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 5, 5, 1, GOLD); },
    },

    // ── Crests and plumes ─────────────────────────────────────────────────────
    crest_plume: {
      front(ctx, p, x, y) { plume(ctx, p, x, y); },
      back(ctx, p, x, y) { plume(ctx, p, x, y); },
    },
    crest_plume_high: {
      front(ctx, p, x, y) { plume(ctx, p, x, y - 1); },
      back(ctx, p, x, y) { plume(ctx, p, x, y - 1); },
    },
    // the hoplite's crest on its holder, end on from the front; from behind its tail down the helmet
    crest_hoplite: {
      front(ctx, p, x, y) { px(ctx, x, y - 13, 1, 1, '#3a2010'); px(ctx, x - 1, y - 15, 3, 2, p.crestColor); },
      back(ctx, p, x, y) { px(ctx, x - 1, y - 15, 3, 2, p.crestColor); px(ctx, x, y - 13, 1, 2, p.crestColor); },
    },
    // two white feathers either side of the helmet
    plumes_feather: {
      front(ctx, p, x, y) { feathers(ctx, x, y); },
      back(ctx, p, x, y) { feathers(ctx, x, y); },
    },

    // ── The body: armour, tunics, robes, the fur ───────────────────────────────
    // the scale coat to his thighs
    armour_scale: {
      body: true,
      front(ctx, p, x, y, f) { scale(ctx, p, x, y, f); },
      back(ctx, p, x, y, f) { scale(ctx, p, x, y, f); },
    },
    // the bronze corselet and its bronze strips over the skirt
    armour_bronze: {
      body: true,
      front(ctx, p, x, y, f) { bronze(ctx, p, x, y, f, 0.2); },
      back(ctx, p, x, y, f) { bronze(ctx, p, x, y, f, 0.05); },
    },
    // the muscled cuirass: the chest from the front, the white pteruges below it
    armour_muscle: {
      body: true,
      front(ctx, p, x, y, f) { muscle(ctx, p, x, y, f); px(ctx, x - 3, y - 2, 2, 1, sh(p.armor, -0.25)); px(ctx, x + 1, y - 2, 2, 1, sh(p.armor, -0.25)); },
      back(ctx, p, x, y, f) { muscle(ctx, p, x, y, f); },
    },
    // the triple-disc cuirass, its plates before and behind
    armour_discs: {
      body: true,
      front(ctx, p, x, y, f) { discs(ctx, p, x, y, f); },
      back(ctx, p, x, y, f) { discs(ctx, p, x, y, f); },
    },
    torso_bare: {
      body: true,
      front(ctx, p, x, y, f) { bare(ctx, p, x, y, f); },
      back(ctx, p, x, y, f) { bare(ctx, p, x, y, f); },
    },
    tunic_white: {
      body: true,
      front(ctx, p, x, y) { tunicWhite(ctx, p, x, y); },
      back(ctx, p, x, y) { tunicWhite(ctx, p, x, y); },
    },
    tunic_long: {
      body: true,
      front(ctx, p, x, y, f) { tunicLong(ctx, p, x, y, f); },
      back(ctx, p, x, y, f) { tunicLong(ctx, p, x, y, f); },
    },
    // the long robe to his shins, its sash
    robe_long: {
      body: true,
      front(ctx, p, x, y, f) { robe(ctx, p, x, y, f); },
      back(ctx, p, x, y, f) { robe(ctx, p, x, y, f); },
    },
    // the fur over his shoulders
    cloak_fur: {
      body: true,
      front(ctx, p, x, y) { fur(ctx, x, y); },
      back(ctx, p, x, y) { fur(ctx, x, y); },
    },

    // ── Shields ───────────────────────────────────────────────────────────────
    // (from behind each is the same shield before him, its rim beyond his left side a shade darker)
    shield_round: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 9, 9, -4), X = x + b.x, Y = y + b.y;
        pxOval(ctx, X, Y, 9, 9, sh(p.shield, -0.2)); pxOval(ctx, X + 1, Y + 1, 7, 7, p.shield); pxOval(ctx, X + 3, Y + 3, 3, 3, p.accent);
      },
      backUnder(ctx, p, x, y, f) { rim(ctx, x, y, f, 9, 9, -4, sh(p.shield, -0.35), true); },
      back() {},
    },
    shield_round_small: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 7, 7, -3), X = x + b.x, Y = y + b.y;
        pxOval(ctx, X, Y, 7, 7, p.shield); px(ctx, X + 3, Y + 3, 1, 1, p.accent);
      },
      backUnder(ctx, p, x, y, f) { rim(ctx, x, y, f, 7, 7, -3, sh(p.shield, -0.35), true); },
      back() {},
    },
    shield_hide_round: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 9, 9, -5), X = x + b.x, Y = y + b.y;
        pxOval(ctx, X, Y, 9, 9, '#5a3a20'); pxOval(ctx, X + 1, Y + 1, 7, 7, p.shield); px(ctx, X + 4, Y + 4, 1, 1, p.accent);
      },
      backUnder(ctx, p, x, y, f) { rim(ctx, x, y, f, 9, 9, -5, sh('#5a3a20', -0.35), true); },
      back() {},
    },
    // the bronze-faced shield, lit from the left, its gold boss
    shield_bronze: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 9, 9, -4), X = x + b.x, Y = y + b.y;
        pxOval(ctx, X, Y, 9, 9, '#8a5e10'); pxOval(ctx, X + 1, Y + 1, 7, 7, '#c8922a');
        pxOval(ctx, X + 1, Y + 1, 4, 4, 'rgba(255,220,120,0.30)'); pxOval(ctx, X + 3, Y + 3, 3, 3, '#f0d060');
      },
      backUnder(ctx, p, x, y, f) { rim(ctx, x, y, f, 9, 9, -4, sh('#8a5e10', -0.35), true); },
      back() {},
    },
    // the aspis: its bronze rim, the face, the device
    shield_aspis: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 10, 10, -6), X = x + b.x, Y = y + b.y;
        pxOval(ctx, X, Y, 10, 10, '#a87a30'); pxOval(ctx, X + 1, Y + 1, 8, 8, p.shield); px(ctx, X + 4, Y + 4, 2, 2, p.accent);
      },
      backUnder(ctx, p, x, y, f) { rim(ctx, x, y, f, 10, 10, -6, sh('#a87a30', -0.35), true); },
      back() {},
    },
    // the Silver Shields' aspis
    shield_silver: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 10, 10, -6), X = x + b.x, Y = y + b.y;
        pxOval(ctx, X, Y, 10, 10, '#8a8a90'); pxOval(ctx, X + 1, Y + 1, 8, 8, '#d8dce4'); pxOval(ctx, X + 2, Y + 2, 4, 4, '#f4f6fa');
        px(ctx, X + 4, Y + 4, 2, 2, p.accent);
      },
      backUnder(ctx, p, x, y, f) { rim(ctx, x, y, f, 10, 10, -6, sh('#8a8a90', -0.35), true); },
      back() {},
    },
    // the phalangite's small shield slung from his left shoulder
    shield_slung: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 6, 6, -5), X = x + b.x, Y = y + b.y;
        pxOval(ctx, X, Y, 6, 6, p.shield); px(ctx, X + 2, Y + 2, 2, 2, p.accent);
      },
      backUnder(ctx, p, x, y, f) { rim(ctx, x, y, f, 6, 6, -5, sh(p.shield, -0.35), true); },
      back() {},
    },
    // the Gauls' long shield, its spine
    shield_long: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 7, 12, -6), X = x + b.x, Y = y + b.y;
        px(ctx, X, Y, 7, 12, p.shield); px(ctx, X + 3, Y, 1, 12, p.accent);
      },
      backUnder(ctx, p, x, y, f) { rim(ctx, x, y, f, 7, 12, -6, sh(p.shield, -0.35)); },
      back() {},
    },
    // the board shield and its iron boss
    shield_board: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 7, 12, -6), X = x + b.x, Y = y + b.y;
        pxOval(ctx, X, Y, 7, 12, p.shield); pxOval(ctx, X + 2, Y + 5, 3, 3, '#8a8a8a');
      },
      backUnder(ctx, p, x, y, f) { rim(ctx, x, y, f, 7, 12, -6, sh(p.shield, -0.35), true); },
      back() {},
    },
    // the plank shield, a seam across it
    shield_plank: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 7, 9, -4), X = x + b.x, Y = y + b.y;
        px(ctx, X, Y, 7, 9, p.shield); pxSeg(ctx, X + 3, Y + 2, X + 4, Y + 7, '#3a2818');
      },
      backUnder(ctx, p, x, y, f) { rim(ctx, x, y, f, 7, 9, -4, sh(p.shield, -0.35)); },
      back() {},
    },
    // the spara: wicker, its bands, the hide over its edges
    shield_spara: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 7, 15, -8), X = x + b.x, Y = y + b.y;
        px(ctx, X, Y, 7, 15, '#b09058');
        for (let r = 0; r < 7; r++) px(ctx, X, Y + 1 + r * 2, 7, 1, '#7a6030');
        px(ctx, X, Y, 1, 15, p.shield); px(ctx, X + 6, Y, 1, 15, p.shield);
      },
      backUnder(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = sbox(f, 7, 15, -8), X = x + b.x, Y = y + b.y;
        px(ctx, X, Y, 7, 15, sh('#b09058', -0.35));
        for (let r = 0; r < 7; r++) px(ctx, X, Y + 1 + r * 2, 7, 1, sh('#7a6030', -0.35));
      },
      back() {},
    },
    // the Caucasus' oblong shield: rounded ends, lit edge and shaded, the spine, the boss
    shield_oblong: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const s = p.shield, b = sbox(f, 7, 16, -7), X = x + b.x, Y = y + b.y;
        px(ctx, X, Y + 1, 7, 14, s); px(ctx, X + 1, Y, 5, 1, s); px(ctx, X + 1, Y + 15, 5, 1, s);
        px(ctx, X, Y + 1, 1, 14, sh(s, 0.2)); px(ctx, X + 6, Y + 1, 1, 14, sh(s, -0.3)); px(ctx, X + 3, Y + 1, 1, 14, sh(s, -0.3));
        px(ctx, X + 2, Y + 7, 3, 2, p.accent);
      },
      backUnder(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const c = sh(p.shield, -0.35), b = sbox(f, 7, 16, -7), X = x + b.x, Y = y + b.y;
        px(ctx, X, Y + 1, 7, 14, c); px(ctx, X + 1, Y, 5, 1, c); px(ctx, X + 1, Y + 15, 5, 1, c);
      },
      back() {},
    },

    // Egypt's shield to the feet: the hide with its pale patches, its binding, round at the top
    shield_full: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const h = '#8a5a30', l = '#d8c094', b = sbox(f, 8, 18, -7), X = x + b.x, Y = y + b.y;
        const g = _toGround(f);
        px(ctx, X + 2, Y, 4, 1, p.accent); px(ctx, X, Y + 1, 8, 17 + g, p.accent);
        px(ctx, X + 1, Y + 1, 6, 16 + g, h); px(ctx, X + 6, Y + 1, 1, 16 + g, sh(h, -0.28));
        px(ctx, X + 2, Y + 3, 2, 3, l); px(ctx, X + 4, Y + 8, 2, 2, l); px(ctx, X + 1, Y + 12, 2, 3, l);
      },
      backUnder(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const c = sh('#8a5a30', -0.35), b = sbox(f, 8, 18, -7), X = x + b.x, Y = y + b.y;
        // (its inside: the bare hide in its frame, the stave down it and the bar he holds it by)
        const n = 17 + _toGround(f), d = sh(c, -0.3), l = sh(c, 0.22);
        px(ctx, X + 2, Y, 4, 1, d); px(ctx, X, Y + 1, 8, n, d); px(ctx, X + 1, Y + 1, 6, n - 1, c);
        px(ctx, X + 1, Y + 2, 1, n - 3, l); px(ctx, X + 3, Y + 1, 1, n - 1, d); px(ctx, X + 1, Y + 7, 6, 1, l); px(ctx, X + 1, Y + 8, 6, 1, d);
      },
      back() {},
    },

    // ── Weapons ───────────────────────────────────────────────────────────────
    spear_short: {
      front(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'heavy', 2, STEEL, STEEL, 1, 3); },
      back(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'heavy', 2, STEEL, STEEL, 1, 3); },
    },
    spear_lance: {
      front(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'heavy', 3, '#8a6020', STEEL, 1, 4); },
      back(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'heavy', 3, '#8a6020', STEEL, 1, 4); },
    },
    spear_framea: {
      front(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'heavy', 11, '#6b4a20', '#aaaaaa', 2, 5); },
      back(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'heavy', 11, '#6b4a20', '#aaaaaa', 2, 5); },
    },
    // the hoplite's spear, upright, its butt by his foot
    spear_hoplite: {
      front(ctx, p, x, y, f) { pole(ctx, x, y, f, 12, 8, 4, '#7a5020', STEEL, 2); },
      back(ctx, p, x, y, f) { pole(ctx, x, y, f, 12, 8, 4, '#7a5020', STEEL, 2); },
    },
    // the triarius's hasta, upright at his side
    hasta_upright: {
      front(ctx, p, x, y, f) { pole(ctx, x, y, f, 16, 8, f.knee ? 2 : 4, '#7a5020', STEEL, 2); },
      back(ctx, p, x, y, f) { pole(ctx, x, y, f, 16, 8, f.knee ? 2 : 4, '#7a5020', STEEL, 2); },
    },
    // the sarissa: upright at rest, levelled at you (from behind, away) in the thrust
    pike_sarissa: {
      front(ctx, p, x, y, f) { pole(ctx, x, y, f, 19, 8, 4, '#8a6020', STEEL, 3); },
      back(ctx, p, x, y, f) { pole(ctx, x, y, f, 19, 8, 4, '#8a6020', STEEL, 3); },
    },
    pike_sarissa_long: {
      front(ctx, p, x, y, f) { pole(ctx, x, y, f, 20, 8, 4, '#7a5020', '#d4d4d4', 3); },
      back(ctx, p, x, y, f) { pole(ctx, x, y, f, 20, 8, 4, '#7a5020', '#d4d4d4', 3); },
    },
    sword_long: {
      front(ctx, p, x, y, f) { V.blade(ctx, x, y, f, 'heavy', 7, STEEL, HILT); },
      back(ctx, p, x, y, f) { V.blade(ctx, x, y, f, 'heavy', 7, STEEL, HILT); },
    },
    // the falcata: its blade swelling forward to the point
    sword_falcata: {
      front(ctx, p, x, y, f) { curved(ctx, x, y, f, 4, 1); },
      back(ctx, p, x, y, f) { curved(ctx, x, y, f, 4, 1); },
    },
    // the sica: its point hooked back
    sword_sica: {
      front(ctx, p, x, y, f) { curved(ctx, x, y, f, 3, -1); },
      back(ctx, p, x, y, f) { curved(ctx, x, y, f, 3, -1); },
    },
    // the axe: its head out from his side; swung, before his chest
    axe: {
      front(ctx, p, x, y, f) { axe(ctx, x, y, f); },
      back(ctx, p, x, y, f) { axe(ctx, x, y, f); },
    },
    // the sagaris: a long thin haft, the narrow blade out from his side, the spike in
    axe_sagaris: {
      front(ctx, p, x, y, f) { sagaris(ctx, x, y, f); },
      back(ctx, p, x, y, f) { sagaris(ctx, x, y, f); },
    },
    // the falx: two-handed, its long hooked blade over the haft
    falx: {
      front(ctx, p, x, y, f) { falx(ctx, x, y, f); },
      back(ctx, p, x, y, f) { falx(ctx, x, y, f); },
    },
  });

  // ── The painters the entries share ───────────────────────────────────────────────────────────────────────
  function attic(ctx, p, x, y) { px(ctx, x - 3, y - 12, 7, 2, p.helm); px(ctx, x - 2, y - 13, 5, 1, p.helm); px(ctx, x - 1, y - 14, 3, 1, p.helm); }
  function monte(ctx, p, x, y) {
    px(ctx, x - 3, y - 12, 7, 3, p.helm); px(ctx, x - 3, y - 10, 7, 1, sh(p.helm, -0.25));
    px(ctx, x - 1, y - 13, 3, 1, p.helm); px(ctx, x, y - 14, 1, 1, sh(p.helm, 0.25));
  }
  function phrygian(ctx, p, x, y) { px(ctx, x - 3, y - 12, 7, 3, p.helm); px(ctx, x - 4, y - 10, 9, 1, sh(p.helm, -0.15)); }
  function spangen(ctx, p, x, y) { px(ctx, x - 3, y - 12, 7, 3, p.helm); px(ctx, x - 2, y - 14, 5, 2, p.helm); px(ctx, x, y - 15, 1, 1, p.accent); }
  function illyrian(ctx, p, x, y) {
    px(ctx, x - 3, y - 12, 7, 3, p.helm); px(ctx, x - 2, y - 13, 1, 1, p.helm); px(ctx, x + 2, y - 13, 1, 1, p.helm);
    px(ctx, x - 1, y - 14, 3, 2, p.crestColor);
  }
  function pileus(ctx, p, x, y) { px(ctx, x - 3, y - 11, 7, 2, p.helm); px(ctx, x - 2, y - 13, 5, 2, p.helm); }
  function hood(ctx, p, x, y) {
    const h = p.helm, l = sh(h, 0.18);
    px(ctx, x - 3, y - 11, 7, 2, h); px(ctx, x - 2, y - 13, 5, 2, h); px(ctx, x - 1, y - 15, 3, 2, h); px(ctx, x, y - 16, 1, 1, h);
    px(ctx, x - 1, y - 14, 1, 2, l); px(ctx, x - 2, y - 11, 2, 1, l);
  }
  function hide(ctx, p, x, y) {
    const h = p.helm, l = sh(h, 0.22);
    px(ctx, x - 2, y - 12, 5, 1, h); px(ctx, x - 3, y - 11, 7, 1, h); px(ctx, x - 3, y - 10, 7, 1, sh(h, -0.32));
    px(ctx, x - 1, y - 12, 1, 1, l); px(ctx, x - 2, y - 11, 1, 1, l); px(ctx, x + 1, y - 11, 1, 1, l);
  }
  function limed(ctx, x, y) {
    const c = '#e8d8a0';
    px(ctx, x - 2, y - 11, 5, 1, c); px(ctx, x - 2, y - 12, 1, 1, c); px(ctx, x, y - 13, 1, 2, c); px(ctx, x + 2, y - 12, 1, 1, c);
    px(ctx, x - 3, y - 10, 1, 2, c); px(ctx, x + 3, y - 10, 1, 2, c);
  }
  function braids(ctx, p, x, y) {
    px(ctx, x - 3, y - 10, 1, 4, hairOf(p)); px(ctx, x + 3, y - 10, 1, 4, hairOf(p));
    px(ctx, x - 3, y - 6, 1, 1, GOLD); px(ctx, x + 3, y - 6, 1, 1, GOLD);
  }
  function plume(ctx, p, x, y) { px(ctx, x, y - 14, 1, 1, p.tunic); px(ctx, x - 1, y - 13, 3, 2, p.tunic); }
  function feathers(ctx, x, y) {
    const c = '#f0f0e8';
    px(ctx, x - 3, y - 16, 1, 4, c); px(ctx, x + 3, y - 16, 1, 4, c); px(ctx, x - 4, y - 17, 1, 1, c); px(ctx, x + 4, y - 17, 1, 1, c);
  }
  function scale(ctx, p, x, y, f) {
    px(ctx, x - 4, y - 4, 8, 12, p.armor);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) px(ctx, x - 3 + c * 2, y - 3 + r * 2, 1, 1, sh(p.armor, 0.3));
    arms(ctx, x, y, f, sh(p.armor, -0.1));
  }
  function bronze(ctx, p, x, y, f, lit) {
    px(ctx, x - 4, y - 4, 8, 5, p.armor); px(ctx, x - 4, y - 3, 8, 1, sh(p.armor, lit));
    for (let i = -3; i <= 3; i += 2) px(ctx, x + i, y + 1, 1, 3, '#b87820');
    arms(ctx, x, y, f, sh(p.armor, -0.1));
  }
  function muscle(ctx, p, x, y, f) {
    px(ctx, x - 4, y - 4, 8, 5, p.armor); px(ctx, x - 4, y - 4, 8, 1, sh(p.armor, 0.25));
    for (let i = -4; i <= 2; i += 2) px(ctx, x + i, y + 1, 1, 2, '#e8e0c8');
    arms(ctx, x, y, f, sh(p.armor, -0.1));
  }
  function discs(ctx, p, x, y, f) {
    const base = sh(p.tunic, -0.35);
    px(ctx, x - 4, y - 4, 8, 5, base);
    px(ctx, x - 3, y - 3, 2, 2, p.armor); px(ctx, x + 1, y - 3, 2, 2, p.armor); px(ctx, x - 1, y - 1, 2, 2, p.armor);
    arms(ctx, x, y, f, sh(base, -0.1));
  }
  function bare(ctx, p, x, y, f) { px(ctx, x - 4, y - 4, 8, 5, p.skin); px(ctx, x - 1, y - 3, 1, 2, sh(p.skin, -0.15)); arms(ctx, x, y, f, sh(p.skin, -0.1)); }
  function tunicWhite(ctx, p, x, y) { px(ctx, x - 4, y + 1, 8, 3, '#e0d8c4'); px(ctx, x - 4, y + 3, 8, 1, p.tunic); px(ctx, x - 4, y + 1, 8, 1, '#5a3010'); }
  function tunicLong(ctx, p, x, y, f) {
    px(ctx, x - 4, y - 4, 8, 5, p.tunic); px(ctx, x - 4, y - 1, 8, 1, '#5a3010'); px(ctx, x - 4, y + 3, 8, 1, sh(p.tunic, -0.2));
    arms(ctx, x, y, f, sh(p.tunic, -0.1));
  }
  function robe(ctx, p, x, y, f) {
    px(ctx, x - 4, y - 4, 8, 11, p.tunic); px(ctx, x - 4, y, 8, 1, p.accent); px(ctx, x - 4, y + 6, 8, 1, sh(p.tunic, -0.25));
    arms(ctx, x, y, f, sh(p.tunic, -0.1));
  }
  function fur(ctx, x, y) {
    const c = '#7a6040';
    px(ctx, x - 5, y - 5, 10, 2, c);
    for (let i = -5; i < 5; i += 2) px(ctx, x + i, y - 3, 1, 1, c);
    px(ctx, x - 4, y - 5, 8, 1, sh(c, 0.2));
  }
  // a shield's back where it stands, in colour c (its rim beyond his left side: the body hides the rest)
  function rim(ctx, x, y, f, w, h, top, c, oval) {
    if (f.arm === 'none') return;
    const b = sbox(f, w, h, top);
    (oval ? pxOval : px)(ctx, x + b.x, y + b.y, w, h, c);
  }
  // a sword with a curved blade: V.blade's, its point swelling out beside it (falcata, bend 1) or hooked back
  // in past it (sica, bend -1)
  function curved(ctx, x, y, f, len, bend) {
    V.blade(ctx, x, y, f, 'heavy', len, STEEL, HILT, bend);
    if (f.arm === 'none' || f.arm === 'thrust' || V.hand('heavy', f).line || (f.arm === 'up' && _tiered)) return;
    const h = V.hand('heavy', f), hx = x + h.x + h.out * bend, hy = y + h.y, past = bend < 0 ? 1 : 0;
    if (f.arm === 'up') px(ctx, hx, hy - len - past, 1, 1, _armsInk(STEEL));
    else px(ctx, hx, hy + 1 + len + past, 1, 1, _armsInk(STEEL));
  }
  function axe(ctx, x, y, f) {
    hafted(ctx, x, y, f, 3, 4, '#6b4a20',
      (hx, t, o) => px(ctx, o < 0 ? hx - 2 : hx, t, 3, 2, '#aaaaaa'),
      (hx, hy) => px(ctx, hx - 1, hy - 2, 3, 2, '#aaaaaa'));
  }
  function sagaris(ctx, x, y, f) {
    hafted(ctx, x, y, f, 6, 4, '#5a3a18',
      (hx, t, o) => { px(ctx, o < 0 ? hx - 2 : hx + 1, t, 2, 1, '#b8b8b8'); px(ctx, hx + o * 3, t - 1, 1, 3, '#dcdcdc'); px(ctx, o < 0 ? hx + 1 : hx - 2, t, 2, 1, '#8a8a8a'); },
      (hx, hy) => { px(ctx, hx - 1, hy - 1, 3, 1, '#b8b8b8'); px(ctx, hx, hy - 2, 1, 1, '#dcdcdc'); });
  }
  function falx(ctx, x, y, f) {
    hafted(ctx, x, y, f, 9, 1, '#6b4a20',
      (hx, t, o) => { px(ctx, hx, t - 2, 1, 2, _armsInk(STEEL)); px(ctx, hx + o, t - 3, 1, 1, _armsInk(STEEL)); px(ctx, hx + o * 2, t - 3, 1, 1, _armsInk(STEEL)); px(ctx, hx + o * 3, t - 2, 1, 1, _armsInk(STEEL)); px(ctx, hx + o * 4, t - 1, 1, 2, _armsInk(STEEL)); },
      (hx, hy) => { px(ctx, hx - 1, hy - 2, 3, 1, _armsInk(STEEL)); px(ctx, hx - 1, hy - 1, 1, 1, _armsInk(STEEL)); });
  }
})();

;
// js/unit-sprites-views-light.js
/* ============================================================================
 * unit-sprites-views-light.js — the light foot's and the archers' parts seen from the front and from
 * behind (II.spriteViews.addParts('light' | 'arc', …); the contract: unit-sprites-views.js).
 *
 * One entry per LIGHT_PARTS name, and per ARC_PARTS name the archers have of their own (the rest they
 * borrow from the light foot's, as the side tables do); the same rows as each side painter, drawn square
 * on. Weapons and shields through the shared helpers (blade, shaft, shieldBox). The bow is the archer's
 * body's (unit-sprites-views.js); a sling or a thrown javelin is a part.
 * ==========================================================================*/
(function () {
  'use strict';

  const V = II.spriteViews, sh = (c, k) => lighten(c, k);
  const CAP = '#7a5018', STEEL = '#cccccc', WOOD = '#8a6020';
  const BAND = '#3a2010', HIDE = '#7a5018', BELT = '#5a3010', SKIN_SHADE = '#9a7858';
  // a part the same from either side
  const both = fn => ({ front: fn, back: fn });
  // a torso part, alike from either side, painted with the body (under the tier's cloak down his back)
  const torso = fn => ({ body: true, front: fn, back: fn });
  // where a shield of w × h stands (V.shieldBox), on the side painter's first row `top`
  function at(f, x, y, w, h, top) { const b = V.shieldBox('light', f, w, h); return { X: x + b.x, Y: y + top + f.shd[1] }; }
  // a round shield: its face from the front (face(ctx, X, Y)), from behind its rim beyond his left side, a shade darker
  function roundShield(w, h, top, face, color) {
    return {
      front(ctx, p, x, y, f) { if (f.arm === 'none') return; const s = at(f, x, y, w, h, top); face(ctx, p, s.X, s.Y); },
      backUnder(ctx, p, x, y, f) { if (f.arm === 'none') return; const s = at(f, x, y, w, h, top); pxOval(ctx, s.X, s.Y, w, h, sh(color(p), -0.35)); },
      back() {},
    };
  }
  // a narrow or hide shield, square-cornered as its side painter's
  function flatShield(w, h, top, color) {
    return {
      front(ctx, p, x, y, f) { if (f.arm === 'none') return; const s = at(f, x, y, w, h, top); px(ctx, s.X, s.Y, w, h, color(p)); },
      backUnder(ctx, p, x, y, f) { if (f.arm === 'none') return; const s = at(f, x, y, w, h, top); px(ctx, s.X, s.Y, w, h, sh(color(p), -0.35)); },
      back() {},
    };
  }
  // a spear or javelin in the weapon hand (V.shaft), alike from either side
  const shafted = (len, wood, tip, tipLen, below) => both((ctx, p, x, y, f) => V.shaft(ctx, x, y, f, 'light', len, wood, tip, tipLen, below));
  // the second javelin of a pair, slung across his back (unit-sprites-parts.js _slungJavelin): behind him coming, over his back going
  const _turnOf = f => (f.q ? f.q.turn : f.view === 'back' ? 180 : 0), _lefty = f => !!(f.q && f.q.left);
  const SLUNG = {
    frontUnder(ctx, p, x, y, f) { _slungJavelin(ctx, p, x, y - 2, _turnOf(f), _lefty(f)); },
    front(ctx, p, x, y, f) { if (_turnOf(f) < 60) _slungStrap(ctx, p, x - (f.q ? f.q.head : 0), y - 2, _lefty(f)); },
    back(ctx, p, x, y, f) { _slungJavelin(ctx, p, x - (f.q ? f.q.head : 0), y - 2, _turnOf(f), _lefty(f)); },
  };
  // a curved blade (V.blade), its point turned out from his body: a sica's hook beyond the point, a falcata's swell beside it
  function curved(ctx, x, y, f, len, steel, hilt, swell) {
    V.blade(ctx, x, y, f, 'light', len, steel, hilt, swell ? 1 : -1);
    if (f.arm === 'none' || f.arm === 'thrust' || V.hand('light', f).line || (f.arm === 'up' && _tiered)) return;
    const h = V.hand('light', f), hx = x + h.x + h.out, hy = y + h.y, k = swell ? 0 : 1;
    if (f.arm === 'up') px(ctx, hx, hy - len - k, 1, 1, steel);
    else px(ctx, hx, hy + 1 + len + k, 1, 1, steel);
  }
  // the row of a shaft's head (V.shaft's `top`)
  const shaftTop = (f, len) => V.hand('light', f).y - (f.arm === 'up' ? len + 3 : len);

  V.addParts('light', {
    // Rome's Auxilia ──────────────────────────────────────────────────────────
    cap_leather: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 9, 5, 2, CAP); px(ctx, x - 3, y - 8, 1, 2, CAP); px(ctx, x + 3, y - 8, 1, 2, CAP); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 9, 5, 2, CAP); px(ctx, x - 3, y - 8, 1, 2, CAP); px(ctx, x + 3, y - 8, 1, 2, CAP); px(ctx, x - 2, y - 7, 5, 1, sh(CAP, -0.2)); },
    },
    shield_parma: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = V.shieldBox('light', f, 5, 5);
        pxOval(ctx, x + b.x, y + b.y, 5, 5, p.shield); px(ctx, x + b.x + 2, y + b.y + 2, 1, 1, p.accent);
      },
      backUnder(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const b = V.shieldBox('light', f, 5, 5);
        pxOval(ctx, x + b.x, y + b.y, 5, 5, sh(p.shield, -0.35));
      },
      back() {},
    },
    // a javelin upright in the hand (raised to throw, or at you as it flies), the pair's other across his back
    javelins_pair: shafted(8, WOOD, STEEL, 1, 1),
    slung_javelin: SLUNG,

    // Heads ───────────────────────────────────────────────────────────────────
    headband: both((ctx, p, x, y) => { px(ctx, x - 2, y - 8, 5, 1, BAND); }),
    // the limed hair stiff in spikes; from behind the back of the head limed alike
    hair_limed: {
      front(ctx, p, x, y) { limed(ctx, x, y); },
      back(ctx, p, x, y) { limed(ctx, x, y); px(ctx, x - 2, y - 7, 5, 1, '#cc6622'); },
    },
    // Egypt's wig: down either side of the face; from behind over the whole back of the head
    wig: {
      front(ctx, p, x, y) { const w = '#1a0e04'; px(ctx, x - 2, y - 8, 5, 2, w); px(ctx, x - 3, y - 7, 1, 4, w); px(ctx, x + 3, y - 7, 1, 4, w); },
      back(ctx, p, x, y) { const w = '#1a0e04'; px(ctx, x - 2, y - 8, 5, 1, w); px(ctx, x - 3, y - 7, 7, 4, w); },
    },
    // the broad collar on the chest; from behind its band round the neck
    collar: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 3, 5, 1, p.helm); px(ctx, x - 1, y - 2, 3, 1, p.accent); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 3, 5, 1, p.helm); },
    },
    hat_petasos: both((ctx, p, x, y) => { px(ctx, x - 4, y - 8, 9, 1, p.leather); px(ctx, x - 2, y - 10, 5, 2, p.leather); }),
    helm_conical: both((ctx, p, x, y) => { px(ctx, x - 2, y - 8, 5, 2, p.helm); px(ctx, x - 1, y - 10, 3, 2, p.helm); px(ctx, x, y - 11, 1, 1, p.helm); }),
    // the bearded face, darker than the body's; from behind the beard's ends beside the neck
    face_bearded: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 7, 5, 4, '#b08060'); px(ctx, x - 2, y - 4, 5, 2, '#2a1808'); px(ctx, x - 1, y - 6, 1, 1, EYE); px(ctx, x + 1, y - 6, 1, 1, EYE); },
      back(ctx, p, x, y) { px(ctx, x - 1, y - 3, 3, 1, '#b08060'); px(ctx, x - 2, y - 3, 1, 1, '#2a1808'); px(ctx, x + 2, y - 3, 1, 1, '#2a1808'); },
    },
    helm_iron: both((ctx, p, x, y) => { const c = '#4a4a4a'; px(ctx, x - 2, y - 8, 5, 2, c); px(ctx, x - 3, y - 7, 1, 1, c); px(ctx, x + 3, y - 7, 1, 1, c); }),
    // the hooded cloak over all of him (the face below paints its opening)
    // (v2: the hood its own shape on the shoulders, the cloak open over his tunic, its folds down the back)
    cloak_hooded: {
      front(ctx, p, x, y) {
        if (!UnitSprites.v2) { px(ctx, x - 3, y - 9, 7, 1, p.cloak); px(ctx, x - 4, y - 8, 9, 12, p.cloak); return; }
        const d = lighten(p.cloak, -0.28), l = lighten(p.cloak, 0.16);
        px(ctx, x - 2, y - 9, 5, 1, l); px(ctx, x - 3, y - 8, 7, 5, p.cloak); px(ctx, x - 2, y - 7, 5, 4, d);
        px(ctx, x - 4, y - 3, 9, 1, l); px(ctx, x - 4, y - 2, 3, 5, p.cloak); px(ctx, x + 2, y - 2, 3, 5, p.cloak);
        px(ctx, x - 2, y - 1, 1, 4, d); px(ctx, x + 2, y - 1, 1, 4, d); px(ctx, x, y - 3, 1, 1, '#b07a2a');
      },
      back(ctx, p, x, y) {
        if (!UnitSprites.v2) { px(ctx, x - 3, y - 9, 7, 1, p.cloak); px(ctx, x - 4, y - 8, 9, 12, p.cloak); return; }
        const d = lighten(p.cloak, -0.28), l = lighten(p.cloak, 0.16);
        px(ctx, x - 2, y - 9, 5, 1, l); px(ctx, x - 3, y - 8, 7, 5, p.cloak); px(ctx, x, y - 8, 1, 4, d);
        px(ctx, x - 3, y - 4, 7, 1, d); px(ctx, x - 4, y - 3, 9, 7, p.cloak);
        px(ctx, x - 2, y - 2, 1, 6, d); px(ctx, x + 2, y - 2, 1, 6, d); px(ctx, x - 4, y + 3, 9, 1, d);
      },
    },
    face_hooded: {
      front(ctx, p, x, y) { px(ctx, x - 1, y - 6, 3, 2, SKIN_SHADE); px(ctx, x - 1, y - 6, 1, 1, EYE); px(ctx, x + 1, y - 6, 1, 1, EYE); },
      back() {},
    },
    // the headcloth: the dark cord round the brow, the cloth down either cheek; from behind over the nape
    headcloth: {
      front(ctx, p, x, y) { px(ctx, x - 3, y - 8, 7, 2, p.helm); px(ctx, x - 3, y - 7, 7, 1, '#2a1808'); px(ctx, x - 3, y - 6, 1, 4, p.helm); px(ctx, x + 3, y - 6, 1, 4, p.helm); },
      back(ctx, p, x, y) { px(ctx, x - 3, y - 8, 7, 2, p.helm); px(ctx, x - 3, y - 7, 7, 1, '#2a1808'); px(ctx, x - 3, y - 6, 7, 4, p.helm); },
    },
    cap_pilos: both((ctx, p, x, y) => { px(ctx, x - 2, y - 8, 5, 1, p.helm); px(ctx, x - 1, y - 9, 3, 1, p.helm); px(ctx, x, y - 10, 1, 1, p.helm); }),
    // the Dacian cap: its tip folded forward, so its crown rounds over the top
    cap_pileus: both((ctx, p, x, y) => { px(ctx, x - 2, y - 8, 5, 2, p.helm); px(ctx, x - 1, y - 11, 3, 3, p.helm); }),
    // the tiara: the crown, its flaps down either cheek, the band over the chin; from behind over the head and nape
    cap_tiara: {
      front(ctx, p, x, y) {
        px(ctx, x - 2, y - 9, 5, 2, p.helm); px(ctx, x - 1, y - 10, 3, 1, p.helm);
        px(ctx, x - 3, y - 8, 1, 4, p.helm); px(ctx, x + 3, y - 8, 1, 4, p.helm); px(ctx, x - 2, y - 3, 5, 1, p.helm);
      },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 9, 5, 1, p.helm); px(ctx, x - 1, y - 10, 3, 1, p.helm); px(ctx, x - 3, y - 8, 7, 4, p.helm); px(ctx, x - 2, y - 4, 5, 2, sh(p.helm, -0.2)); },
    },
    moustache: {
      front(ctx, p, x, y) { px(ctx, x - 1, y - 4, 3, 1, p.hair || '#3a2010'); },
      back() {},
    },
    // long hair down either side of the face; from behind to the shoulders
    hair_long: {
      front(ctx, p, x, y) { const h = p.hair || '#3a2010'; px(ctx, x - 2, y - 8, 5, 2, h); px(ctx, x - 3, y - 7, 1, 5, h); px(ctx, x + 3, y - 7, 1, 5, h); },
      back(ctx, p, x, y) { const h = p.hair || '#3a2010'; px(ctx, x - 2, y - 8, 5, 1, h); px(ctx, x - 3, y - 7, 7, 5, h); },
    },
    cap_sinew: both((ctx, p, x, y) => {
      px(ctx, x - 2, y - 8, 5, 2, p.helm); px(ctx, x - 1, y - 9, 3, 1, p.helm);
      px(ctx, x - 2, y - 7, 5, 1, sh(p.helm, -0.25)); px(ctx, x, y - 10, 1, 1, p.crestColor);
    }),
    // the Suebian knot over his right temple (the viewer's left from the front, his right from behind)
    hair_knot: {
      front(ctx, p, x, y) { const h = p.hair || '#3a2010'; px(ctx, x - 2, y - 8, 5, 2, h); px(ctx, x - 3, y - 7, 1, 2, h); px(ctx, x + 3, y - 7, 1, 2, h); px(ctx, x - 4, y - 9, 2, 2, h); },
      back(ctx, p, x, y) { const h = p.hair || '#3a2010'; px(ctx, x - 2, y - 8, 5, 1, h); px(ctx, x - 3, y - 7, 7, 2, h); px(ctx, x + 3, y - 9, 2, 2, h); },
    },
    // a braid down either side, a gold bead at its end
    hair_braided: both((ctx, p, x, y) => {
      const h = p.hair || '#3a2010';
      px(ctx, x - 2, y - 8, 5, 2, h); px(ctx, x - 3, y - 7, 1, 4, h); px(ctx, x + 3, y - 7, 1, 4, h);
      px(ctx, x - 3, y - 3, 1, 1, GOLD); px(ctx, x + 3, y - 3, 1, 1, GOLD);
    }),
    cap_illyrian: both((ctx, p, x, y) => { px(ctx, x - 2, y - 9, 5, 1, p.helm); px(ctx, x - 3, y - 8, 7, 2, p.helm); }),
    // a full beard over the jaw; from behind its ends beside the neck
    beard: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 4, 5, 2, p.hair || '#3a2010'); },
      back(ctx, p, x, y) { const h = p.hair || '#3a2010'; px(ctx, x - 2, y - 3, 1, 1, h); px(ctx, x + 2, y - 3, 1, 1, h); },
    },
    // the steppe's pointed hood: the tall cone, the lappets down either cheek; from behind its flap over the nape
    hood_pointed: {
      front(ctx, p, x, y) {
        const h = p.helm, d = sh(h, -0.28), l = sh(h, 0.18);
        hoodCone(ctx, x, y, h, l);
        px(ctx, x - 1, y - 8, 3, 1, l);
        px(ctx, x - 3, y - 6, 1, 4, h); px(ctx, x + 3, y - 6, 1, 4, h); px(ctx, x - 3, y - 3, 1, 1, d); px(ctx, x + 3, y - 3, 1, 1, d);
      },
      back(ctx, p, x, y) {
        const h = p.helm, d = sh(h, -0.28), l = sh(h, 0.18);
        hoodCone(ctx, x, y, h, l);
        px(ctx, x - 2, y - 6, 5, 4, h); px(ctx, x - 3, y - 6, 1, 4, d); px(ctx, x + 3, y - 6, 1, 4, d); px(ctx, x - 2, y - 2, 5, 1, d);
      },
    },
    // the beast's hide: the rounded cap, mottled, its rough edge over the brow; from behind down the nape, the tail hanging
    helm_hide: {
      front(ctx, p, x, y) { const h = p.helm, d = sh(h, -0.32), l = sh(h, 0.22); hideCap(ctx, x, y, h, d, l); px(ctx, x - 3, y - 6, 1, 3, h); px(ctx, x + 3, y - 6, 1, 3, h); },
      back(ctx, p, x, y) {
        const h = p.helm, d = sh(h, -0.32), l = sh(h, 0.22);
        hideCap(ctx, x, y, h, d, l); px(ctx, x - 3, y - 6, 7, 4, h);
        px(ctx, x, y - 6, 1, 5, d); px(ctx, x, y - 1, 1, 1, l);
      },
    },
    // long hair bound with the red cord; down either cheek from the front, down his back from behind
    hair_bound: {
      front(ctx, p, x, y) { const h = p.hair || '#3a2010'; px(ctx, x - 2, y - 8, 5, 1, h); px(ctx, x - 2, y - 7, 5, 1, CORD); px(ctx, x - 3, y - 7, 1, 6, h); px(ctx, x + 3, y - 7, 1, 6, h); },
      back(ctx, p, x, y) { const h = p.hair || '#3a2010'; px(ctx, x - 2, y - 8, 5, 1, h); px(ctx, x - 3, y - 7, 7, 5, h); px(ctx, x - 2, y - 7, 5, 1, CORD); px(ctx, x - 2, y - 2, 5, 2, h); },
    },
    // the Agrianian's fox-skin cap: the crown, the fox's head tipped toward you, the flaps down either cheek;
    // from behind the brush hanging down his back, its white tip
    cap_fox: {
      front(ctx, p, x, y) { foxCap(ctx, x, y); px(ctx, x, y - 12, 1, 1, '#7a4218'); },
      back(ctx, p, x, y) { foxCap(ctx, x, y); px(ctx, x - 2, y - 7, 5, 3, '#7a4218'); px(ctx, x, y - 7, 1, 5, '#b06a2a'); px(ctx, x, y - 2, 1, 1, '#ece2d0'); },
    },

    // Bodies ──────────────────────────────────────────────────────────────────
    torso_bare: torso((ctx, p, x, y) => { px(ctx, x - 3, y - 2, 6, 5, p.skin); }),
    // woad: spots on the chest and the cheeks; from behind on his arms (the tier's cloak covers his back)
    woad: {
      front(ctx, p, x, y) { for (const s of [[-2, 0], [1, 1], [-1, 2], [2, 3], [-2, -4], [2, -4]]) px(ctx, x + s[0], y + s[1], 1, 1, '#3a6080'); },
      back(ctx, p, x, y, f) {
        px(ctx, x - 4, y - 1, 1, 1, '#3a6080');
        if (f.arm === 'up') px(ctx, x + 3, y - 4, 1, 1, '#3a6080');
        else if (f.arm !== 'thrust') px(ctx, x + 3, y, 1, 1, '#3a6080');
      },
    },
    armour_mail: torso((ctx, p, x, y) => {
      px(ctx, x - 3, y - 2, 6, 5, '#4a3828'); px(ctx, x - 3, y - 2, 6, 3, '#5a5a5a'); px(ctx, x - 3, y - 1, 6, 1, '#3a3a3a');
      px(ctx, x - 2, y - 1, 1, 1, '#8a8a8a'); px(ctx, x, y - 1, 1, 1, '#8a8a8a'); px(ctx, x + 2, y - 1, 1, 1, '#8a8a8a');
    }),
    tunic_white: torso((ctx, p, x, y) => { px(ctx, x - 3, y - 2, 6, 5, '#e0d8c4'); px(ctx, x - 3, y + 2, 6, 1, p.tunic); px(ctx, x - 3, y + 1, 6, 1, BELT); }),
    // the zeira, the long banded Thracian cloak: from the front its edges behind his shoulders, from behind down his back
    cloak_zeira: {
      frontUnder(ctx, p, x, y) {
        const w = '#c8b088';
        px(ctx, x - 4, y - 4, 9, 1, w); px(ctx, x - 5, y - 3, 2, 9, w); px(ctx, x + 3, y - 3, 2, 9, w);
        for (let r = 0; r < 9; r += 3) { px(ctx, x - 5, y - 2 + r, 2, 1, p.tunic); px(ctx, x + 3, y - 2 + r, 2, 1, p.tunic); }
        px(ctx, x - 5, y - 3, 1, 9, sh(w, -0.2)); px(ctx, x + 4, y - 3, 1, 9, sh(w, -0.2));
      },
      front() {},
      back(ctx, p, x, y) {
        const w = '#c8b088';
        px(ctx, x - 3, y - 3, 6, 9, w);
        for (let r = 0; r < 9; r += 3) px(ctx, x - 3, y - 2 + r, 6, 1, p.tunic);
        px(ctx, x - 3, y - 3, 1, 9, sh(w, -0.2));
      },
    },
    // trousers, painted with the legs: checked
    trousers_check: {
      legs: true,
      front(ctx, p, x, y, f) { trousers(ctx, p.cloak, x, y, f); checks(ctx, p, x, y); },
      back(ctx, p, x, y, f) { trousers(ctx, p.cloak, x, y, f); checks(ctx, p, x, y); },
    },
    trousers_plain: {
      legs: true,
      front(ctx, p, x, y, f) { trousers(ctx, p.leather, x, y, f); },
      back(ctx, p, x, y, f) { trousers(ctx, p.leather, x, y, f); },
    },

    // Shields ─────────────────────────────────────────────────────────────────
    shield_caetra: roundShield(7, 7, -3, (ctx, p, X, Y) => {
      pxOval(ctx, X, Y, 7, 7, sh(p.shield, -0.35)); pxOval(ctx, X + 1, Y + 1, 5, 5, p.shield); px(ctx, X + 3, Y + 3, 1, 1, STEEL);
    }, p => p.shield),
    shield_narrow: flatShield(3, 8, -3, p => p.shield),
    shield_hide: flatShield(3, 7, -2, () => HIDE),
    // the pelta: the crescent's notch dark at its top
    shield_pelta: roundShield(7, 7, -2, (ctx, p, X, Y) => {
      pxOval(ctx, X, Y, 7, 7, p.shield); pxOval(ctx, X + 2, Y - 1, 3, 3, sh(p.shield, -0.5));
    }, p => p.shield),
    shield_buckler_wood: roundShield(4, 4, 0, (ctx, p, X, Y) => { pxOval(ctx, X, Y, 4, 4, '#7a5828'); }, () => '#7a5828'),
    shield_buckler: roundShield(4, 4, 0, (ctx, p, X, Y) => { pxOval(ctx, X, Y, 4, 4, p.armor); }, p => p.armor),
    shield_board: roundShield(5, 8, -4, (ctx, p, X, Y) => { pxOval(ctx, X, Y, 5, 8, p.shield); px(ctx, X + 2, Y + 3, 1, 2, '#8a8a8a'); }, p => p.shield),
    shield_hide_round: roundShield(6, 6, -3, (ctx, p, X, Y) => { pxOval(ctx, X, Y, 6, 6, '#5a3a20'); pxOval(ctx, X + 1, Y + 1, 4, 4, p.shield); }, () => '#5a3a20'),

    // Weapons ─────────────────────────────────────────────────────────────────
    spear_light: shafted(10, '#5a3a18', STEEL, 1, 2),
    javelin: shafted(6, '#7a5020', STEEL, 1, 1),
    // the heavy iron javelin: a short shaft, a long iron head lit at its point
    javelin_iron: both((ctx, p, x, y, f) => {
      V.shaft(ctx, x, y, f, 'light', 3, '#5a3818', '#8a8a8a', 2, 2);
      if (f.arm === 'down' || f.arm === 'up') { const h = V.hand('light', f); px(ctx, x + h.x, y + shaftTop(f, 3), 1, 1, STEEL); }
    }),
    // the rhomphaia: a long haft, a long blade
    rhomphaia: shafted(12, '#6b4a20', STEEL, 8, 2),
    blade_bronze: both((ctx, p, x, y, f) => { V.blade(ctx, x, y, f, 'light', 4, p.helm, sh(p.helm, -0.4)); }),
    blade_curved: both((ctx, p, x, y, f) => { curved(ctx, x, y, f, 3, STEEL, WOOD, false); }),
    sword_falcata: both((ctx, p, x, y, f) => { curved(ctx, x, y, f, 3, STEEL, WOOD, true); }),
    // the club: the grip in the hand, the knotted head hanging below it (raised: over his head; swung: at you)
    club: both((ctx, p, x, y, f) => {
      if (f.arm === 'none') return;
      const h = V.hand('light', f), hx = x + h.x, hy = y + h.y, wood = '#5a3818', head = '#3a2010';
      if (f.arm === 'up') { px(ctx, hx, hy - 3, 1, 4, wood); px(ctx, hx - 1, hy - 5, 3, 2, head); return; }
      if (f.arm === 'thrust') { if (h.hidden) px(ctx, hx, hy - 1, 1, 1, wood); else px(ctx, hx, hy, 2, 2, head); return; }
      px(ctx, hx, hy - 3, 1, 4, wood); px(ctx, hx - 1, hy + 1, 3, 2, head);
    }),
  });

  function limed(ctx, x, y) {
    const c = '#cc6622';
    px(ctx, x - 2, y - 9, 5, 2, c); px(ctx, x - 2, y - 10, 1, 1, c); px(ctx, x, y - 10, 1, 1, c); px(ctx, x + 2, y - 10, 1, 1, c);
  }
  function hoodCone(ctx, x, y, h, l) {
    px(ctx, x - 3, y - 8, 7, 2, h); px(ctx, x - 2, y - 10, 5, 2, h); px(ctx, x - 1, y - 12, 3, 2, h); px(ctx, x, y - 13, 1, 1, h);
    px(ctx, x - 1, y - 11, 1, 2, l);
  }
  function hideCap(ctx, x, y, h, d, l) {
    px(ctx, x - 2, y - 9, 5, 1, h); px(ctx, x - 3, y - 8, 7, 1, h); px(ctx, x - 3, y - 7, 7, 1, d);
    px(ctx, x - 1, y - 9, 1, 1, l); px(ctx, x - 2, y - 8, 1, 1, l); px(ctx, x + 1, y - 8, 1, 1, l);
  }
  function foxCap(ctx, x, y) {
    const f = '#b06a2a', d = '#7a4218', l = sh(f, 0.22);
    px(ctx, x - 2, y - 9, 5, 2, f); px(ctx, x - 1, y - 12, 3, 3, f);
    px(ctx, x - 1, y - 11, 2, 1, l); px(ctx, x - 2, y - 9, 2, 1, l);
    px(ctx, x - 3, y - 8, 1, 4, d); px(ctx, x + 3, y - 8, 1, 4, d);
  }
  // trousers on the legs (V.legs' columns), to the shin as the side's
  function trousers(ctx, c, x, y, f) { V.legs(ctx, x, y + 2, y + 6, 0, c, c, f); }
  function checks(ctx, p, x, y) { for (const s of [[-3, 3], [-2, 4], [1, 4], [2, 3]]) px(ctx, x + s[0], y + s[1], 1, 1, p.accent); }

  // ── The archers ──────────────────────────────────────────────────────────────
  // The thrown javelin (in place of the bow): cast (the bow's 'drawn'), the throwing arm raised, the javelin over
  // his shoulder at the foe; at rest upright in the hand. (His other one is across his back: SLUNG.)
  function throwJavelin(ctx, p, x, y, f) {
    if (f.arm === 'none') return;
    const shaft = '#7a5020', back = f.view === 'back', wx = back ? x + 3 : x - 4, ox = back ? x - 4 : x + 3;
    if (f.bow === 'drawn') {
      px(ctx, ox, y - 2, 1, 3, p.skin);                              // (the body leaves an archer's arms to his bow)
      px(ctx, wx, y - 8, 1, 7, p.skin);
      px(ctx, wx, y - 11, 1, 3, shaft); px(ctx, wx, y - 12, 1, 1, STEEL);
    } else V.shaft(ctx, x, y, f, 'arc', 13, shaft, STEEL, 1, 2);
  }
  // The sling (in place of the bow): loosing, the sling arm raised and the cords whirled over his head to the
  // pouch, the off hand out at the foe; at rest hanging from the hand; the stone bag at his left hip.
  function sling(ctx, p, x, y, f) {
    if (f.arm === 'none') return;
    const cord = '#d0b478', pouch = '#4a3a2a', back = f.view === 'back', m = c => back ? -1 - c : c;
    if (f.bow === 'drawn') {
      px(ctx, x + m(-4), y - 9, 1, 8, p.skin); px(ctx, x + m(-4), y - 10, 1, 1, sh(p.skin, -0.2));
      pxSeg(ctx, x + m(-4), y - 11, x + m(-1), y - 13, cord); px(ctx, x - 1, y - 15, 2, 2, pouch);
      px(ctx, x + m(3), y - 2, 1, 2, p.skin); if (!back) px(ctx, x + 2, y - 1, 1, 1, p.skin);
    } else {
      const h = V.hand('arc', f), hx = x + h.x, hy = y + h.y;
      px(ctx, hx, hy, 1, 1, sh(p.skin, -0.18)); px(ctx, hx, hy + 1, 1, 3, cord); px(ctx, back ? hx : hx - 1, hy + 4, 2, 2, pouch);   // (his fist, the cords, the pouch at their end)
    }
    px(ctx, x + (back ? -5 : 3), y + 1, 2, 2, p.leather);
  }

  V.addParts('arc', {
    // Rome's Sagittarii: the iron band round the head
    helm_band: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 9, 5, 1, p.helm); px(ctx, x - 2, y - 8, 5, 1, sh(p.helm, -0.2)); },
      // (the quiver on his back is every bowman's: unit-sprites-views.js)
      back(ctx, p, x, y) { px(ctx, x - 2, y - 9, 5, 1, p.helm); px(ctx, x - 2, y - 8, 5, 1, sh(p.helm, -0.2)); },
    },
    headband: both((ctx, p, x, y) => { px(ctx, x - 2, y - 8, 5, 1, BAND); }),
    // the hood over the head (the face below paints its opening)
    hood: both((ctx, p, x, y) => { px(ctx, x - 3, y - 9, 7, 5, p.cloak); }),
    face_open: {
      front(ctx, p, x, y) { px(ctx, x - 1, y - 7, 3, 2, SKIN_SHADE); px(ctx, x - 1, y - 7, 1, 1, EYE); px(ctx, x + 1, y - 7, 1, 1, EYE); },
      back() {},
    },
    face_shadowed: {
      front(ctx, p, x, y) { px(ctx, x - 1, y - 7, 3, 2, SKIN_SHADE); },
      back() {},
    },
    // Egypt's short wig over the darker face; from behind over the back of the head
    wig_short: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 7, 5, 4, '#7a4818'); px(ctx, x - 2, y - 8, 5, 1, BAND); px(ctx, x - 1, y - 5, 1, 1, EYE); px(ctx, x + 1, y - 5, 1, 1, EYE); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 8, 5, 5, BAND); px(ctx, x - 1, y - 3, 3, 1, '#7a4818'); },
    },
    cap_leather: both((ctx, p, x, y) => { px(ctx, x - 2, y - 9, 5, 2, p.leather); px(ctx, x - 2, y - 7, 5, 1, sh(p.leather, -0.3)); }),
    helm_conical: both((ctx, p, x, y) => { px(ctx, x - 2, y - 9, 5, 2, p.helm); px(ctx, x - 1, y - 11, 3, 2, p.helm); px(ctx, x, y - 12, 1, 1, p.accent); }),
    scale_glints: torso((ctx, p, x, y) => { for (let i = 0; i < 3; i++) px(ctx, x - 2 + i * 2, y - 1, 1, 1, sh(p.armor, 0.3)); }),
    armour_linen: torso((ctx, p, x, y) => { px(ctx, x - 3, y - 2, 6, 5, '#c8b888'); px(ctx, x - 3, y - 2, 6, 1, p.tunic); px(ctx, x - 3, y + 2, 6, 1, p.tunic); }),
    cap_phrygian: both((ctx, p, x, y) => { px(ctx, x - 2, y - 9, 5, 2, p.tunic); px(ctx, x - 1, y - 10, 3, 1, p.tunic); px(ctx, x, y - 11, 1, 1, p.tunic); }),
    javelin_throw: both(throwJavelin), slung_javelin: SLUNG,
    sling: both(sling),
    // the steppe's gorytos at his left hip: from the front its edge beyond his hip, from behind its face and gold plaque
    gorytos: {
      front(ctx, p, x, y) { const c = sh(p.leather, 0.1); px(ctx, x + 3, y - 1, 2, 5, c); px(ctx, x + 3, y - 1, 2, 1, sh(c, 0.2)); px(ctx, x + 5, y - 2, 1, 2, '#5a3818'); },
      back(ctx, p, x, y) {
        const c = sh(p.leather, 0.1);
        px(ctx, x - 6, y - 1, 3, 5, c); px(ctx, x - 6, y - 1, 3, 1, sh(c, 0.2));
        px(ctx, x - 5, y + 1, 1, 2, '#d8b040'); px(ctx, x - 7, y - 2, 1, 2, '#5a3818');
      },
    },
  });
})();

;
// js/unit-sprites-views-cav.js
/* ============================================================================
 * unit-sprites-views-cav.js — the horsemen's parts and the beasts seen from the front and from behind
 * (II.spriteViews.addParts('cav', …), addBody('elephant' | 'camel', …); the contract:
 * unit-sprites-views.js).
 *
 * One entry per CAV_PARTS name (unit-sprites-parts-cav.js), the same rows as its side painter, drawn
 * square on: the rider's helmet, crest and cloak, his weapon (the shared helpers), the horse's barding.
 * The horse and its rider's body are unit-sprites-views.js's; the elephant and the camel are painted here
 * whole, front and back, as unit-sprites-parts-beasts.js paints them in profile.
 *
 * A shirt over his tunic is painted with his body (`body: true`), so the tier's cloak and the horse's head
 * go over it. From the front the horse's head (the camel's) stands before the rider's belly and the
 * breast: a part painted over them (a shield, the barding) leaves the head's cells to it (`behind`); from
 * behind the barding leaves the tail and the croup under his cloak the same way.
 * ==========================================================================*/
(function () {
  'use strict';

  const V = II.spriteViews, sh = (c, k) => lighten(c, k);
  const STEEL = '#cccccc', WOOD = '#7a5020', LINEN = '#c8a870', BOW = '#5a3818', STRING = '#ddc090';

  // ── What stands before a part ────────────────────────────────────────────────────────────────────────
  // The cells of the mount's head before the rider, from the front, from the rider's anchor (dx, r): the
  // horse's as unit-sprites-views.js paints it (lower when its forefeet are down), the camel's as the camel
  // below paints it (`f.mount`).
  function headAt(f, dx, r) {
    if (f.view !== 'front') return false;
    const a = dx < 0 ? -dx : dx;
    if (f.mount === 'camel') return r === -5 ? a === 2 : r === -4 ? a <= 1 : r <= -2 ? r > -5 && a <= 2 : a <= 1;
    const hy = f.gal[0] || f.gal[1] ? 0 : 1;
    if (a <= 1) return r >= -3 + hy && r <= 2 + hy;
    return a === 2 && (r === -4 + hy || r === -2 + hy || r === -1 + hy);
  }
  // From behind, the horse's tail over its quarters (swung at the gallop), and the croup under the rider's
  // cloak where a tier's cloak falls onto it (unit-sprites-views.js): the barding leaves both.
  function tailAt(f, dx, r) {
    if (f.view !== 'back' || f.mount) return false;
    if (r >= 0 && r <= 2 && dx >= -2 && dx <= 2) return true;
    const sw = f.gal[0] ? -1 : f.gal[1] ? 1 : 0;
    if (r >= -1 && r <= 0) return dx === sw;
    if (r >= 1 && r <= 5) return dx === sw - 1 || dx === sw;
    if (r >= 6 && r <= 7) return dx === sw * 2 - 1 || dx === sw * 2;
    return false;
  }
  // A rect from the anchor (dx, r, w × h), less the cells the head or the tail is in, as row runs.
  function behind(ctx, x, y, f, dx, r, w, h, col) {
    for (let j = 0; j < h; j++) {
      let run = -1;
      for (let i = 0; i <= w; i++) {
        const free = i < w && !headAt(f, dx + i, r + j) && !tailAt(f, dx + i, r + j);
        if (free && run < 0) run = i;
        else if (!free && run >= 0) { px(ctx, x + dx + run, y + r + j, i - run, 1, col); run = -1; }
      }
    }
  }
  const dot = (ctx, x, y, f, dx, r, col) => { if (!headAt(f, dx, r) && !tailAt(f, dx, r)) px(ctx, x + dx, y + r, 1, 1, col); };

  // A lance: upright at rest, raised as high as the cell's margin lets it (its butt then lower), the point
  // at you when he strikes.
  function lance(ctx, x, y, f, len, below, wood, tip, tipLen) {
    if (f.arm !== 'up') { V.shaft(ctx, x, y, f, 'cav', len, wood, tip, tipLen, below); return; }
    const L = Math.min(len, 9);
    V.shaft(ctx, x, y, f, 'cav', L, wood, tip, tipLen, Math.max(1, len + below - L - 3));
  }
  // The horseman's shield on his left arm: from the front its face out at his side, beside the horse's head
  // (the head before it), from behind its rim beyond his left side, a shade darker.
  function shieldFront(ctx, p, x, y, f, w, h, boss) {
    if (f.arm === 'none') return;
    const b = V.shieldBox('cav', f, w, h), bx = b.x + 1;
    for (let j = 0; j < h; j++) {
      const t = (j + 0.5) / h * 2 - 1, inset = Math.round(w / 2 * (1 - Math.sqrt(1 - t * t)));
      behind(ctx, x, y, f, bx + inset, b.y + j, w - inset * 2, 1, p.shield);
    }
    boss(bx, b.y);
  }
  function shieldBack(ctx, p, x, y, f, w, h) {
    if (f.arm === 'none') return;
    const b = V.shieldBox('cav', f, w, h);
    pxOval(ctx, x + b.x, y + b.y, w, h, sh(p.shield, -0.35));
  }
  // The breast's rows (unit-sprites-views.js's oval), and the quarters'.
  const BREAST = { '-1': 2, 0: 4, 1: 5, 2: 5, 3: 5, 4: 5, 5: 4, 6: 2 };
  const QUARTERS = { '-1': 2, 0: 4, 1: 5, 2: 6, 3: 6, 4: 6, 5: 5, 6: 4, 7: 2 };
  // Scales in staggered rows, as the side's barding_full has them.
  const scaleHi = (dx, r) => ((dx + 30 - ((r + 30) & 1)) % 3) === 0;

  V.addParts('cav', {
    // Rome's Equites ──────────────────────────────────────────────────────────
    // the ridge crest along the helmet: end on from the front and from behind, a short upright
    crest_ridge: {
      front(ctx, p, x, y) { px(ctx, x, y - 13, 1, 2, p.cloak); px(ctx, x - 1, y - 12, 3, 1, p.cloak); },
      back(ctx, p, x, y) { px(ctx, x, y - 13, 1, 2, p.cloak); px(ctx, x - 1, y - 12, 3, 1, p.cloak); },
    },
    // the cloak: from the front its ends over his shoulders, from behind down his back onto the horse
    cloak_flowing: {
      front(ctx, p, x, y) { px(ctx, x - 4, y - 6, 1, 3, p.cloak); px(ctx, x + 4, y - 6, 1, 3, sh(p.cloak, -0.25)); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 6, 5, 8, p.cloak); px(ctx, x - 2, y - 6, 1, 8, sh(p.cloak, -0.25)); },
    },
    // the spear held up past his shoulder; levelled at you when he strikes
    spear_raised: {
      front(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 8, WOOD, STEEL, 2, 3); },
      back(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 8, WOOD, STEEL, 2, 3); },
    },

    // The heads ──────────────────────────────────────────────────────────────
    // a dark band round the top of the cap
    headband: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 11, 5, 1, '#3a2010'); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 11, 5, 1, '#3a2010'); },
    },
    // the knob on the helmet's crown
    helm_finial: {
      front(ctx, p, x, y) { px(ctx, x, y - 12, 1, 1, p.accent); },
      back(ctx, p, x, y) { px(ctx, x, y - 12, 1, 1, p.accent); },
    },
    // a thin upright plume of the helmet's colour
    helm_plume: {
      front(ctx, p, x, y) { px(ctx, x, y - 13, 1, 2, p.helm); },
      back(ctx, p, x, y) { px(ctx, x, y - 13, 1, 2, p.helm); },
    },
    // the plume fanned over the helmet: its stem and its spread
    crest_plume: {
      front(ctx, p, x, y) { px(ctx, x, y - 12, 1, 1, p.tunic); px(ctx, x - 1, y - 13, 3, 1, p.tunic); },
      back(ctx, p, x, y) { px(ctx, x, y - 12, 1, 1, p.tunic); px(ctx, x - 1, y - 13, 3, 1, p.tunic); },
    },
    // the leather cap and its crown
    cap_leather: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 11, 5, 2, '#5a3020'); px(ctx, x - 1, y - 12, 3, 1, '#5a3020'); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 11, 5, 2, '#5a3020'); px(ctx, x - 1, y - 12, 3, 1, '#5a3020'); },
    },
    // the Boeotian helmet: the bowl, the wide brim round it
    helm_boeotian: {
      front(ctx, p, x, y) { px(ctx, x - 3, y - 10, 7, 1, p.helm); px(ctx, x - 2, y - 12, 5, 2, p.helm); },
      back(ctx, p, x, y) { px(ctx, x - 3, y - 10, 7, 1, p.helm); px(ctx, x - 2, y - 12, 5, 2, p.helm); },
    },
    // the tall felt cap, its tip bent forward (at you from the front, away from behind: over the crown)
    cap_pileus: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 11, 5, 2, p.helm); px(ctx, x - 1, y - 13, 3, 2, p.helm); px(ctx, x, y - 14, 1, 1, p.helm); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 11, 5, 2, p.helm); px(ctx, x - 1, y - 13, 3, 2, p.helm); px(ctx, x, y - 14, 1, 1, p.helm); },
    },
    // the soft tiara: its top bent forward, the flap at the nape (from the front its edges by his cheeks,
    // from behind over his neck)
    cap_tiara: {
      front(ctx, p, x, y) {
        px(ctx, x - 2, y - 11, 5, 2, p.helm); px(ctx, x - 1, y - 12, 3, 1, p.helm);
        px(ctx, x - 2, y - 9, 1, 2, p.helm); px(ctx, x + 2, y - 9, 1, 2, sh(p.helm, -0.15));
      },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 11, 5, 2, p.helm); px(ctx, x - 1, y - 12, 3, 1, p.helm); px(ctx, x - 1, y - 10, 3, 3, p.helm); },
    },
    // the crown of points over a coloured band
    tiara_points: {
      front(ctx, p, x, y) { px(ctx, x - 2, y - 11, 5, 2, p.helm); px(ctx, x - 2, y - 11, 5, 1, p.accent); for (let i = -2; i <= 2; i += 2) px(ctx, x + i, y - 12, 1, 1, p.helm); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 11, 5, 2, p.helm); px(ctx, x - 2, y - 11, 5, 1, p.accent); for (let i = -2; i <= 2; i += 2) px(ctx, x + i, y - 12, 1, 1, p.helm); },
    },
    // curls over the crown and down by his cheeks; from behind over his nape
    hair_curly: {
      front(ctx, p, x, y) { const h = _hair(p); px(ctx, x - 2, y - 11, 5, 2, h); px(ctx, x - 2, y - 9, 1, 2, h); px(ctx, x + 2, y - 9, 1, 2, h); },
      back(ctx, p, x, y) { const h = _hair(p); px(ctx, x - 2, y - 11, 5, 3, h); px(ctx, x - 2, y - 8, 1, 1, h); px(ctx, x + 2, y - 8, 1, 1, h); },
    },
    // the headcloth under its cord: from the front its sides down by his face, from behind down his neck
    headcloth: {
      front(ctx, p, x, y) {
        px(ctx, x - 2, y - 11, 5, 2, p.helm); px(ctx, x - 2, y - 10, 5, 1, '#2a1808');
        px(ctx, x - 2, y - 9, 1, 3, p.helm); px(ctx, x + 2, y - 9, 1, 3, sh(p.helm, -0.15));
      },
      back(ctx, p, x, y) {
        px(ctx, x - 2, y - 11, 5, 2, p.helm); px(ctx, x - 2, y - 10, 5, 1, '#2a1808');
        px(ctx, x - 2, y - 9, 5, 3, p.helm); px(ctx, x + 2, y - 9, 1, 3, sh(p.helm, -0.15));
      },
    },
    // the pointed hood (the steppe's): the point leaning back over the crown, the flaps by his face to his
    // shoulders; from behind down his neck
    hood_pointed: {
      front(ctx, p, x, y) {
        const h = p.helm, d = sh(h, -0.28), l = sh(h, 0.18);
        px(ctx, x - 2, y - 13, 5, 2, h); px(ctx, x - 1, y - 14, 2, 1, h); px(ctx, x - 1, y - 15, 1, 1, h);
        px(ctx, x - 1, y - 13, 1, 1, l);
        px(ctx, x - 2, y - 9, 1, 4, h); px(ctx, x + 2, y - 9, 1, 4, d);
      },
      back(ctx, p, x, y) {
        const h = p.helm, d = sh(h, -0.28), l = sh(h, 0.18);
        px(ctx, x - 2, y - 13, 5, 2, h); px(ctx, x - 1, y - 14, 2, 1, h); px(ctx, x - 1, y - 15, 1, 1, h);
        px(ctx, x - 1, y - 13, 1, 1, l);
        px(ctx, x - 2, y - 9, 5, 3, h); px(ctx, x - 2, y - 9, 1, 3, d);
      },
    },
    // the hide cap: its crown, the hide hanging behind (from the front past his cheeks, from behind down
    // his neck)
    helm_hide: {
      front(ctx, p, x, y) {
        const h = p.helm, d = sh(h, -0.32), l = sh(h, 0.22);
        px(ctx, x - 1, y - 12, 3, 1, h); px(ctx, x, y - 12, 1, 1, l); px(ctx, x - 1, y - 11, 1, 1, l);
        px(ctx, x - 2, y - 9, 1, 2, h); px(ctx, x + 2, y - 9, 1, 2, h);
        px(ctx, x - 3, y - 10, 1, 4, d); px(ctx, x + 3, y - 10, 1, 4, d); px(ctx, x - 3, y - 6, 1, 1, l);
      },
      back(ctx, p, x, y) {
        const h = p.helm, d = sh(h, -0.32), l = sh(h, 0.22);
        px(ctx, x - 1, y - 12, 3, 1, h); px(ctx, x, y - 12, 1, 1, l); px(ctx, x - 1, y - 11, 1, 1, l);
        px(ctx, x - 2, y - 10, 5, 4, d); px(ctx, x - 2, y - 6, 1, 1, l);
      },
    },
    // the Arabs' long hair under the red cord: from the front down by his face, from behind down his back
    hair_bound: {
      front(ctx, p, x, y) { const h = _hair(p); px(ctx, x - 2, y - 9, 1, 4, h); px(ctx, x + 2, y - 9, 1, 4, h); px(ctx, x - 2, y - 10, 5, 1, CORD); },
      back(ctx, p, x, y) { const h = _hair(p); px(ctx, x - 2, y - 9, 5, 4, h); px(ctx, x - 2, y - 10, 5, 1, CORD); },
    },
    // the tall helmet with the face mask: the eye slits, the mail at the cheeks (from behind over the nape),
    // the finial
    helm_mask: {
      front(ctx, p, x, y) {
        const a = sh(p.armor, 0.2), m = sh(p.armor, 0.4), lo = sh(p.armor, -0.25);
        px(ctx, x - 2, y - 11, 5, 3, a); px(ctx, x - 1, y - 13, 3, 2, a); px(ctx, x, y - 14, 1, 1, a);
        px(ctx, x - 1, y - 13, 1, 2, m);
        px(ctx, x - 1, y - 9, 3, 3, m); px(ctx, x - 1, y - 8, 1, 1, '#1a1008'); px(ctx, x + 1, y - 8, 1, 1, '#1a1008');
        px(ctx, x - 2, y - 8, 1, 2, lo); px(ctx, x + 2, y - 8, 1, 2, lo);
        px(ctx, x, y - 15, 1, 1, p.accent);
      },
      back(ctx, p, x, y) {
        const a = sh(p.armor, 0.2), m = sh(p.armor, 0.4), lo = sh(p.armor, -0.25);
        px(ctx, x - 2, y - 11, 5, 3, a); px(ctx, x - 1, y - 13, 3, 2, a); px(ctx, x, y - 14, 1, 1, a);
        px(ctx, x - 1, y - 13, 1, 2, m);
        px(ctx, x - 2, y - 8, 5, 1, lo);
        px(ctx, x, y - 15, 1, 1, p.accent);
      },
    },

    // The cloaks ─────────────────────────────────────────────────────────────
    // the long cloak: its ends lower over his shoulders; from behind down his back over the horse's croup
    cloak_flowing_long: {
      front(ctx, p, x, y) { px(ctx, x - 4, y - 6, 1, 4, p.cloak); px(ctx, x + 4, y - 6, 1, 4, sh(p.cloak, -0.25)); },
      back(ctx, p, x, y) { px(ctx, x - 2, y - 6, 5, 10, p.cloak); px(ctx, x - 2, y - 6, 1, 10, sh(p.cloak, -0.25)); px(ctx, x - 3, y + 1, 1, 3, sh(p.cloak, -0.25)); },
    },
    // the short cape: from the front its ends on his shoulders, from behind over his back
    cloak_short: {
      front(ctx, p, x, y) { px(ctx, x - 4, y - 6, 1, 2, p.cloak); px(ctx, x + 4, y - 6, 1, 2, sh(p.cloak, -0.25)); },
      back(ctx, p, x, y) { px(ctx, x - 3, y - 6, 7, 5, p.cloak); px(ctx, x - 3, y - 6, 1, 5, sh(p.cloak, -0.25)); px(ctx, x + 3, y - 6, 1, 5, sh(p.cloak, -0.25)); },
    },

    // The rider's armour (painted with his body: the cloak and the horse's head go over it) ─────────────
    // the linen corselet over the tunic, its shoulder band and its girdle band in the tunic's colour
    armour_linen: {
      body: true,
      front(ctx, p, x, y) { px(ctx, x - 3, y - 6, 7, 5, LINEN); px(ctx, x - 3, y - 6, 7, 1, p.tunic); px(ctx, x - 3, y - 3, 7, 1, p.tunic); },
      back(ctx, p, x, y) { px(ctx, x - 3, y - 7, 7, 5, LINEN); px(ctx, x - 3, y - 7, 7, 1, p.tunic); px(ctx, x - 3, y - 4, 7, 1, p.tunic); },
    },
    // the scale shirt, its scales catching the light
    armour_scale_cav: {
      body: true,
      front(ctx, p, x, y) {
        px(ctx, x - 3, y - 6, 7, 5, p.armor);
        for (let r = -5; r <= -3; r += 2) for (let c = -2; c <= 2; c += 2) px(ctx, x + c, y + r, 1, 1, sh(p.armor, 0.3));
      },
      back(ctx, p, x, y) {
        px(ctx, x - 3, y - 7, 7, 5, p.armor);
        for (let r = -6; r <= -4; r += 2) for (let c = -2; c <= 2; c += 2) px(ctx, x + c, y + r, 1, 1, sh(p.armor, 0.3));
      },
    },

    // The horse's armour ─────────────────────────────────────────────────────
    // scale over the breast (the head before it), from behind over the quarters either side of the tail;
    // the rider's legs left clear
    barding_scale: {
      front(ctx, p, x, y, f) {
        for (let r = -1; r <= 5; r++) { const a = BREAST[r]; behind(ctx, x, y, f, -a, r, a * 2 + 1, 1, p.armor); }
        [[-4, 1], [-2, 2], [-4, 3], [3, 1], [4, 3], [2, 4], [-3, 5]].forEach(([c, r]) => dot(ctx, x, y, f, c, r, sh(p.armor, 0.3)));
      },
      back(ctx, p, x, y, f) {
        for (let r = 1; r <= 5; r++) { const a = QUARTERS[r]; behind(ctx, x, y, f, -a, r, a * 2 + 1, 1, p.armor); }
        [[-5, 2], [-3, 3], [-5, 4], [4, 2], [5, 4], [3, 5]].forEach(([c, r]) => dot(ctx, x, y, f, c, r, sh(p.armor, 0.3)));
      },
    },
    // the grivpanvar's horse armoured whole: the breast to below the knees and the chanfron on its head;
    // from behind the quarters, the skirt's dark hem over the hocks
    barding_full: {
      front(ctx, p, x, y, f) {
        const a = p.armor, hi = sh(a, 0.16), lo = sh(a, -0.3);
        for (let r = -1; r <= 6; r++) {
          const w = r <= 0 ? BREAST[r] : 5;
          behind(ctx, x, y, f, -w, r, w * 2 + 1, 1, a);
          for (let c = -w; c <= w; c++) if (scaleHi(c, r)) dot(ctx, x, y, f, c, r, hi);
        }
        behind(ctx, x, y, f, -5, 7, 11, 1, lo);
        const hy = f.gal[0] || f.gal[1] ? 0 : 1;                       // the chanfron
        px(ctx, x - 1, y - 3 + hy, 3, 4, a); px(ctx, x - 1, y - 3 + hy, 3, 1, sh(a, 0.3));
        for (let r = -2; r <= 0; r++) for (let c = -1; c <= 1; c++) if (scaleHi(c, r)) px(ctx, x + c, y + r + hy, 1, 1, hi);
      },
      back(ctx, p, x, y, f) {
        const a = p.armor, hi = sh(a, 0.16), lo = sh(a, -0.3);
        for (let r = 0; r <= 6; r++) {
          const w = QUARTERS[r];
          behind(ctx, x, y, f, -w, r, w * 2 + 1, 1, r === 0 ? sh(a, 0.3) : a);
          if (r) for (let c = -w; c <= w; c++) if (scaleHi(c, r)) dot(ctx, x, y, f, c, r, hi);
        }
        behind(ctx, x, y, f, -5, 7, 11, 1, lo);
      },
    },

    // The shields ───────────────────────────────────────────────────────────
    shield_cav_oval: {
      front(ctx, p, x, y, f) { shieldFront(ctx, p, x, y, f, 4, 7, (bx, by) => behind(ctx, x, y, f, bx + 1, by + 3, 2, 1, p.accent)); },
      backUnder(ctx, p, x, y, f) { shieldBack(ctx, p, x, y, f, 4, 7); },
      back() {},
    },
    shield_cav_round: {
      front(ctx, p, x, y, f) { shieldFront(ctx, p, x, y, f, 5, 5, (bx, by) => dot(ctx, x, y, f, bx + 2, by + 2, p.accent)); },
      backUnder(ctx, p, x, y, f) { shieldBack(ctx, p, x, y, f, 5, 5); },
      back() {},
    },

    // The weapons ───────────────────────────────────────────────────────────
    spear_low: {
      front(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 8, WOOD, STEEL, 1, 3); },
      back(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 8, WOOD, STEEL, 1, 3); },
    },
    spear_heavy: {
      front(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 8, WOOD, STEEL, 2, 4); },
      back(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 8, WOOD, STEEL, 2, 4); },
    },
    spear_short: {
      front(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 6, WOOD, STEEL, 1, 3); },
      back(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 6, WOOD, STEEL, 1, 3); },
    },
    spear_plain: {
      front(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 6, BOW, STEEL, 1, 3); },
      back(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 6, BOW, STEEL, 1, 3); },
    },
    // a javelin in the hand (raised to throw, or at you as it flies); the other across his back
    javelins_cav: {
      front(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 7, WOOD, STEEL, 1, 2); },
      back(ctx, p, x, y, f) { V.shaft(ctx, x, y, f, 'cav', 7, WOOD, STEEL, 1, 2); },
    },
    // the lances: long shafts upright at rest, the point at you when he charges
    lance_long: {
      front(ctx, p, x, y, f) { lance(ctx, x, y, f, 11, 4, WOOD, STEEL, 2); },
      back(ctx, p, x, y, f) { lance(ctx, x, y, f, 11, 4, WOOD, STEEL, 2); },
    },
    lance_xyston: {
      front(ctx, p, x, y, f) { lance(ctx, x, y, f, 12, 5, WOOD, STEEL, 2); },
      back(ctx, p, x, y, f) { lance(ctx, x, y, f, 12, 5, WOOD, STEEL, 2); },
    },
    // the kontos, the longest: its butt well below his hand
    kontos: {
      front(ctx, p, x, y, f) { lance(ctx, x, y, f, 14, 7, '#6a4418', '#d8d8d8', 2); },
      back(ctx, p, x, y, f) { lance(ctx, x, y, f, 14, 7, '#6a4418', '#d8d8d8', 2); },
    },
    // the horse archer's bow in his left hand, out on the viewer's right from the front (drawn: the arrow's
    // head at you, his right hand at his cheek), its stave past his left side from behind (drawn: the string
    // back to his cheek); raised with his arm when he strikes, dropped when he flees
    bow_horse: {
      front(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const dy = f.arm === 'up' ? -2 : 0, bx = x + 5, Y = y + dy;
        px(ctx, x + 4, Y - 6, 1, 1 - dy, p.tunic);
        pxSeg(ctx, bx, Y - 10, bx + 1, Y - 5, BOW); pxSeg(ctx, bx + 1, Y - 5, bx, Y, BOW);
        px(ctx, bx + 1, Y - 4, 1, 1, p.skin);
        if (f.bow === 'drawn') { px(ctx, bx, Y - 5, 1, 1, STEEL); px(ctx, x - 3, y - 7, 1, 1, p.tunic); px(ctx, x - 2, y - 8, 1, 2, p.skin); }
      },
      back(ctx, p, x, y, f) {
        if (f.arm === 'none') return;
        const dy = f.arm === 'up' ? -2 : 0, bx = x - 6, Y = y + dy;
        pxSeg(ctx, bx + 1, Y - 10, bx, Y - 5, BOW); pxSeg(ctx, bx, Y - 5, bx + 1, Y, BOW);
        px(ctx, x - 4, Y - 6, 1, 1 - dy, p.tunic); px(ctx, bx, Y - 4, 1, 1, p.skin);
        if (f.bow === 'drawn') { pxSeg(ctx, x + 2, y - 6, bx + 1, y - 6, STRING); px(ctx, x + 2, y - 8, 1, 2, p.skin); }
      },
    },
    // the bow case at his left hip, the bow's end out of it: from the front past his leg, from behind on
    // the horse's flank
    gorytos: {
      front(ctx, p, x, y) {
        const c = sh(p.leather, 0.1);
        px(ctx, x + 7, y, 1, 4, c); px(ctx, x + 7, y, 1, 1, sh(c, 0.2)); px(ctx, x + 7, y - 1, 1, 1, BOW);
      },
      back(ctx, p, x, y) {
        const c = sh(p.leather, 0.1);
        px(ctx, x - 6, y + 1, 3, 4, c); px(ctx, x - 6, y + 1, 3, 1, sh(c, 0.2));
        px(ctx, x - 5, y + 2, 1, 2, '#d8b040');
        px(ctx, x - 6, y, 1, 1, BOW);
      },
    },
  });

  // ── The beasts ───────────────────────────────────────────────────────────────────────────────────────────
  // (x, G): the side painter's anchor, the body's middle and the ground row the feet stand on. The legs stand
  // still and the body rides on `f.ride`, as in profile; a lifted foot (f.gal) ends a row higher.

  // An elephant's leg square on: a pillar `w` wide from row `top`, lit on its left, the foot a darker row
  // with its toenails from the front.
  function eleLeg(ctx, lx, G, top, w, col, lift, nails) {
    const h = -top - lift;
    px(ctx, lx, G + top, w, h, col);
    px(ctx, lx, G + top, 1, h, sh(col, 0.1)); px(ctx, lx + w - 1, G + top, 1, h, sh(col, -0.15));
    px(ctx, lx, G - 1 - lift, w, 1, sh(col, -0.2));
    if (nails) { px(ctx, lx + 1, G - 1 - lift, 1, 1, ELEPHANT.nail); px(ctx, lx + w - 2, G - 1 - lift, 1, 1, ELEPHANT.nail); }
  }
  // The rows of each side's span mirrored: [r, a, b] → [r, -b, -a].
  const mirror = rows => rows.map(([r, a, b]) => [r, -b, -a]);
  const EAR = [[-24, -12, -7], [-23, -14, -7], [-22, -15, -7], [-21, -15, -7], [-20, -15, -7], [-19, -15, -7], [-18, -15, -7],
    [-17, -15, -7], [-16, -14, -7], [-15, -14, -7], [-14, -13, -7], [-13, -11, -8], [-12, -10, -8]];
  const ELE_HEAD = [[-28, -3, 3], [-27, -5, 5], [-26, -6, 6], [-25, -6, 6], [-24, -6, 6], [-23, -6, 6], [-22, -6, 6], [-21, -6, 6],
    [-20, -6, 6], [-19, -6, 6], [-18, -6, 6], [-17, -5, 5], [-16, -5, 5], [-15, -4, 4], [-14, -3, 3], [-13, -2, 2]];

  // The war elephant. From the front: the hind legs behind the forelegs, the shoulders behind the head (the
  // cloth on its back showing over the ears), the mahout sitting behind the crown, the ears spread, the head,
  // the tusks either side of the trunk. From behind: the hind legs, the rump with its cleft and tail, the
  // cloth over the back (its hem fringed at II, gilt at III), the ears' edges past its sides, the mahout's back.
  function elephant(ctx, fac, x, G, v, f) {
    if (_grownBeasts()) { II.spriteBeasts.view(ctx, fac, x, G, v, f); return; }
    const p = fac.pal, E = ELEPHANT, tier = (v && v.tier) || 1, g = f.gal, goad = f.arm !== 'none';
    if (f.view === 'front') {
      eleLeg(ctx, x - 6, G, -11, 4, E.dark, g[1], false); eleLeg(ctx, x + 3, G, -11, 4, E.dark, g[0], false);
      ctx.translate(0, f.ride);
      _eleSpans(ctx, x, G, [[-26, -10, 10], [-25, -11, 11], [-24, -12, 12], [-23, -12, 12], [-22, -12, 12], [-21, -12, 12], [-20, -12, 12],
        [-19, -12, 12], [-18, -12, 12], [-17, -12, 12], [-16, -12, 12], [-15, -12, 12], [-14, -11, 11], [-13, -10, 10], [-12, -8, 8], [-11, -7, 7]],
        r => r >= -13 ? E.shade : E.base);
      px(ctx, x - 10, G - 26, 21, 1, sh(p.cloak, 0.2)); px(ctx, x - 11, G - 25, 23, 1, p.cloak);      // the cloth on its back
      ctx.translate(0, -f.ride);
      eleLeg(ctx, x - 9, G, -14, 5, E.base, g[0], true); eleLeg(ctx, x + 5, G, -14, 5, E.base, g[1], true);
      ctx.translate(0, f.ride);
      // the mahout behind the crown, his goad raised in his right hand
      px(ctx, x - 2, G - 31, 5, 5, p.tunic); px(ctx, x - 2, G - 31, 5, 1, sh(p.tunic, 0.18)); px(ctx, x - 2, G - 27, 5, 1, '#5a3010');
      px(ctx, x - 2, G - 35, 5, 4, p.skin); px(ctx, x - 2, G - 35, 5, 1, '#3a2010');
      px(ctx, x - 1, G - 33, 1, 1, EYE); px(ctx, x + 1, G - 33, 1, 1, EYE);
      if (goad) { pxSeg(ctx, x - 3, G - 29, x - 4, G - 32, '#6b4a20'); px(ctx, x - 4, G - 33, 1, 1, STEEL); }
      // the ears spread, their tops and outer edges lit on the left, shaded on the right
      _eleSpans(ctx, x, G, EAR, () => E.ear); _eleSpans(ctx, x, G, mirror(EAR), () => E.ear);
      EAR.forEach(([r, a]) => { px(ctx, x + a, G + r, 1, 1, E.earLit); px(ctx, x - a, G + r, 1, 1, E.shade); });
      px(ctx, x - 12, G - 24, 6, 1, E.earLit); px(ctx, x + 7, G - 24, 6, 1, E.earLit);
      px(ctx, x - 11, G - 20, 2, 1, E.shade); px(ctx, x - 12, G - 17, 2, 1, E.shade); px(ctx, x + 9, G - 20, 2, 1, E.shade); px(ctx, x + 10, G - 17, 2, 1, E.shade);
      // the head: the crown lit, the right cheek shaded, the eyes under their brows
      _eleSpans(ctx, x, G, ELE_HEAD, r => r <= -27 ? E.lit : E.base);
      px(ctx, x + 6, G - 25, 1, 8, E.shade); px(ctx, x + 5, G - 17, 1, 2, E.shade); px(ctx, x + 4, G - 15, 1, 1, E.shade);
      px(ctx, x - 2, G - 28, 2, 1, E.hi);
      px(ctx, x - 6, G - 22, 2, 1, E.shade); px(ctx, x + 5, G - 22, 2, 1, E.shade);
      px(ctx, x - 5, G - 21, 1, 1, '#1a1008'); px(ctx, x + 5, G - 21, 1, 1, '#1a1008');
      // the tusks either side of the trunk, curving out and up at their points
      [[-1, E.tusk], [1, E.tuskSh]].forEach(([s, c]) => {
        px(ctx, x + 2 * s, G - 12, 1, 1, E.tusk); px(ctx, x + 3 * s, G - 11, 1, 1, c);
        px(ctx, x + 4 * s, G - 11, 1, 1, E.tuskSh); px(ctx, x + 5 * s, G - 12, 1, 1, E.tusk);
      });
      // the trunk hanging down to its curled tip, ringed every other row
      for (let r = -12; r <= -4; r++) {
        px(ctx, x - 1, G + r, 3, 1, E.base); px(ctx, x + 1, G + r, 1, 1, E.shade);
        if (r % 2 === 0) px(ctx, x - 1, G + r, 2, 1, E.shade);
      }
      px(ctx, x - 1, G - 3, 3, 1, E.base); px(ctx, x, G - 2, 2, 1, E.shade);
      ctx.translate(0, -f.ride);
      return;
    }
    eleLeg(ctx, x - 7, G, -11, 4, E.dark, g[0], false); eleLeg(ctx, x + 4, G, -11, 4, E.dark, g[1], false);
    eleLeg(ctx, x - 9, G, -13, 5, E.base, g[1], false); eleLeg(ctx, x + 5, G, -13, 5, E.base, g[0], false);
    ctx.translate(0, f.ride);
    // the ears' edges past its sides, the crown over its back
    const earBack = EAR.filter(([r]) => r >= -23 && r <= -13).map(([r, a]) => [r, a, -11]);
    _eleSpans(ctx, x, G, earBack, () => E.ear); _eleSpans(ctx, x, G, mirror(earBack), () => E.shade);
    px(ctx, x - 4, G - 28, 9, 1, E.lit); px(ctx, x - 5, G - 27, 11, 1, E.base);
    // the body: the back's line, the two haunches round below, lit on the left, the belly shaded
    const RUMP = [[-26, -7, 7], [-25, -10, 10], [-24, -11, 11], [-23, -12, 12], [-22, -12, 12], [-21, -12, 12], [-20, -12, 12],
      [-19, -12, 12], [-18, -12, 12], [-17, -12, 12], [-16, -12, 12], [-15, -11, 11], [-14, -11, 11], [-13, -10, 10], [-12, -9, 9],
      [-11, -7, 7], [-10, -4, 4]];
    _eleSpans(ctx, x, G, RUMP, r => r <= -25 ? E.lit : r >= -12 ? E.shade : E.base);
    RUMP.forEach(([r, a, b]) => { if (r > -25 && r < -12) { px(ctx, x + a, G + r, 1, 1, E.lit); px(ctx, x + b, G + r, 1, 1, E.shade); } });
    px(ctx, x, G - 18, 1, 8, E.shade); px(ctx, x - 1, G - 11, 3, 1, E.dark);          // the cleft between the haunches
    px(ctx, x - 8, G - 14, 3, 1, E.shade); px(ctx, x + 6, G - 14, 3, 1, E.shade);
    px(ctx, x - 8, G - 18, 2, 1, E.hi); px(ctx, x + 6, G - 18, 1, 1, E.hi);
    // the cloth over its back in the people's colours: its hem fringed at II, gilt at III
    px(ctx, x - 6, G - 26, 13, 1, sh(p.cloak, 0.2));
    px(ctx, x - 10, G - 25, 21, 5, p.cloak); px(ctx, x - 10, G - 25, 21, 1, sh(p.cloak, 0.2));
    px(ctx, x - 10, G - 20, 21, 1, tier >= 3 ? GOLD : p.accent);
    if (tier >= 2) for (let i = -10; i <= 10; i += 2) px(ctx, x + i, G - 19, 1, 1, tier >= 3 ? GOLD : p.accent);
    // the tail from the rump's top, its tuft, swung at the charge
    const sw = g[0] ? -1 : g[1] ? 1 : 0;
    px(ctx, x + sw, G - 20, 1, 7, E.dark); px(ctx, x - 1 + sw * 2, G - 13, 2, 2, E.line);
    // the mahout's back: his legs either side of its neck, his goad raised in his right hand
    px(ctx, x - 3, G - 27, 1, 3, p.skin); px(ctx, x + 3, G - 27, 1, 3, p.skin);
    px(ctx, x - 2, G - 31, 5, 5, p.tunic); px(ctx, x - 2, G - 31, 5, 1, sh(p.tunic, 0.05)); px(ctx, x - 2, G - 27, 5, 1, '#5a3010');
    px(ctx, x - 2, G - 35, 5, 3, '#3a2010'); px(ctx, x - 1, G - 32, 3, 1, p.skin);
    if (goad) { pxSeg(ctx, x + 3, G - 29, x + 4, G - 32, '#6b4a20'); px(ctx, x + 4, G - 33, 1, 1, STEEL); }
    ctx.translate(0, -f.ride);
  }

  // A camel's leg square on: the upper leg from the belly, the knee, the lower leg, the pad (a lifted foot
  // ends higher).
  function camelLeg(ctx, lx, G, w, col, lift) {
    px(ctx, lx, G - 11, w, 5, col);
    px(ctx, lx, G - 6, w, 1, sh(col, -0.15));
    px(ctx, lx, G - 5, w, 4 - lift, col);
    px(ctx, lx - 1, G - 1 - lift, w + 2, 1, CAMEL.pad);
  }
  // The rider's kit on the camel: the cav parts by layer (as unit-sprites-views.js paints them on a horse),
  // with the pose marked so a part leaves the camel's head before him.
  const _onCamel = new Map();
  function camelPose(f) { let m = _onCamel.get(f); if (!m) _onCamel.set(f, m = Object.assign({}, f, { mount: 'camel' })); return m; }
  function riderParts(list, layer, ctx, p, x, y, f) {
    for (let i = 0; i < list.length; i++) {
      const e = V.part('cav', list[i]);
      if (!e || e.legs) continue;
      if (layer === 'body') { if (e.body && e[f.view]) e[f.view](ctx, p, x, y, f); continue; }
      if (e.body && layer === 'over') continue;
      const fn = layer === 'under' ? e[f.view + 'Under'] : e[f.view];
      if (fn) fn(ctx, p, x, y, f);
    }
  }

  // The camel and its rider on the hump, as a horseman sits (unit-sprites-views.js cav): from the front the
  // deep body under the hump, the saddle cloth down either flank with its tassels, the rider, and before him
  // the long neck up to the head (its ears, its eyes either side, the halter, the drooping lip, the red
  // tassel); from behind the rump and its tufted tail, the saddle cloth, the rider's back.
  function camel(ctx, fac, x, G, v, f0) {
    if (_grownBeasts()) { II.spriteBeasts.camelView(ctx, fac, x, G, v, f0); return; }
    const p = fac.pal, C = CAMEL, tier = (v && v.tier) || 1, g = f0.gal, f = camelPose(f0), back = f.view === 'back';
    const list = _partsFor(fac, 'cav', v), ry = G - 19, hem = tier >= 3 ? GOLD : p.accent;
    camelLeg(ctx, x - 3, G, 1, C.dark, g[1]); camelLeg(ctx, x + 2, G, 1, C.dark, g[0]);
    camelLeg(ctx, x - 4, G, 2, C.shade, g[0]); camelLeg(ctx, x + 2, G, 2, C.shade, g[1]);
    ctx.translate(0, f.ride);
    riderParts(list, 'under', ctx, p, x, ry, f);
    const t = back ? -1 : 0;                                                      // (from behind he sits a row higher)
    if (!back) {
      pxOval(ctx, x - 5, G - 17, 11, 7, C.base);
      px(ctx, x - 5, G - 15, 1, 3, C.lit); px(ctx, x - 4, G - 12, 9, 1, C.shade); px(ctx, x - 2, G - 11, 5, 1, C.shade);
    } else {
      pxOval(ctx, x - 6, G - 17, 13, 7, C.base);
      px(ctx, x - 6, G - 15, 1, 3, C.lit); px(ctx, x - 5, G - 12, 11, 1, C.shade); px(ctx, x - 3, G - 11, 7, 1, C.shade);
      const sw = g[0] ? -1 : g[1] ? 1 : 0;
      px(ctx, x + sw, G - 16, 1, 3, C.shade); px(ctx, x - 1 + sw, G - 13, 2, 2, C.line);
    }
    // the hump, the saddle cloth over it and down either flank, its hem and tassels
    px(ctx, x - 1, G - 20, 3, 1, C.lit); px(ctx, x - 2, G - 19, 5, 1, C.base); px(ctx, x - 3, G - 18, 7, 1, C.base);
    px(ctx, x - 5, G - 20 + t, 11, 1, tier >= 2 ? sh(p.cloak, 0.25) : p.cloak);
    for (const s of [-1, 1]) {
      const cx = s < 0 ? x - 5 : x + 3;
      px(ctx, cx, G - 19 + t, 3, 3, p.cloak); px(ctx, cx, G - 16 + t, 3, 1, hem);
      px(ctx, cx, G - 15 + t, 1, 1, CORD); px(ctx, cx + 2, G - 15 + t, 1, 1, CORD);
    }
    // the rider: his legs either side, his body, the tier's cloak, his head
    px(ctx, x - 6, ry - 1 + t, 1, 4, p.leather); px(ctx, x + 6, ry - 1 + t, 1, 4, p.leather);
    px(ctx, x - 3, ry - 6 + t, 7, 5, p.tunic); px(ctx, x - 3, ry - 3 + t, 7, 1, p.accent);
    riderParts(list, 'body', ctx, p, x, ry, f);
    if (!back) {
      if (tier >= 2) { px(ctx, x - 4, ry - 6, 1, tier > 2 ? 5 : 3, p.cloak); px(ctx, x + 4, ry - 6, 1, tier > 2 ? 5 : 3, sh(p.cloak, -0.25)); }
      px(ctx, x - 1, ry - 9, 3, 3, p.skin); px(ctx, x - 1, ry - 8, 1, 1, EYE); px(ctx, x + 1, ry - 8, 1, 1, EYE);
      px(ctx, x - 2, ry - 11, 5, 2, p.helm); px(ctx, x - 2, ry - 9, 1, 1, sh(p.helm, -0.15)); px(ctx, x + 2, ry - 9, 1, 1, sh(p.helm, -0.15));
      // the neck up from the chest and the head before him
      px(ctx, x - 1, G - 18, 3, 6, C.base); px(ctx, x - 1, G - 18, 1, 6, C.lit); px(ctx, x + 1, G - 18, 1, 6, C.shade);
      px(ctx, x - 1, G - 12, 3, 1, C.dark);                                       // the chest pad
      px(ctx, x - 2, G - 24, 1, 1, C.dark); px(ctx, x + 2, G - 24, 1, 1, C.dark);  // the ears
      px(ctx, x - 1, G - 23, 3, 1, C.lit); px(ctx, x - 2, G - 22, 5, 2, C.base); px(ctx, x - 2, G - 22, 1, 2, C.lit);
      px(ctx, x - 2, G - 22, 1, 1, '#1a1008'); px(ctx, x + 2, G - 22, 1, 1, '#1a1008');   // the eyes
      px(ctx, x - 1, G - 20, 3, 2, C.base); px(ctx, x - 1, G - 19, 3, 1, C.shade);  // the muzzle, the drooping lip
      px(ctx, x - 2, G - 21, 1, 1, C.pad); px(ctx, x + 2, G - 21, 1, 1, C.pad); px(ctx, x - 1, G - 20, 3, 1, C.pad);   // the halter
      px(ctx, x, G - 18, 1, 1, CORD);                                              // its tassel
    } else {
      if (tier >= 2) { px(ctx, x - 2, ry - 6, 5, tier > 2 ? 9 : 7, p.cloak); px(ctx, x - 2, ry - 6, 1, tier > 2 ? 9 : 7, sh(p.cloak, -0.25)); }
      px(ctx, x - 1, ry - 9, 3, 2, _hair(p)); px(ctx, x - 1, ry - 8, 3, 1, p.skin);
      px(ctx, x - 2, ry - 11, 5, 2, p.helm); px(ctx, x - 2, ry - 9, 5, 1, sh(p.helm, -0.2));
    }
    const wa = V.hand('cav', f);
    if (f.arm !== 'thrust' || !back) px(ctx, x + wa.x, ry + (f.arm === 'up' ? -9 : -6), 1, 4, p.tunic);
    riderParts(list, 'over', ctx, p, x, ry, f);
    if (tier >= 3) px(ctx, x - 1, ry - 6, 2, 1, GOLD);
    ctx.translate(0, -f.ride);
  }

  V.addBody('elephant', elephant);
  V.addBody('camel', camel);
})();

;
// js/unit-sprites-horse.js
/* ============================================================================
 * unit-sprites-horse.js — the horsemen grown (II.spriteHorse; docs/features/unit-sprites-v2.md, "The horsemen").
 *
 * A rider with the foot's own body (unit-sprites-parts.js drawHeavy, grown: the head five px across, the torso eight)
 * on a horse that can carry him: a deep barrel on short straight legs, an arched neck. From the side, the front and
 * behind, and as they fall. What he wears is his kit's (UNIT_DRAW_KITS cav): the heads are the kit's own parts let out
 * a px here and there (`wide`), the cloaks, corselets, shields and the horse's armour painted here at the new size, the
 * weapons his arms' (unit-sprites-parts-cav.js _riderArms) and the views' (unit-sprites-views.js), risen with him.
 * His tier shows as the heavy foot's does (data-unit-tiers.js), and on the horse: a veteran's breast-strap and its
 * discs, an elite's gilded and a plume on its brow.
 *
 * The horse's legs are worked out, not listed: each foot goes back along the ground and forward through the air in its
 * own time (`GAITS`), so a walk and a gallop of eight frames each run without a jump.
 *
 * Used when UnitSprites.v2 is on (drawCav, drawCavFallen and the views' cav hand over to it); off, the horsemen before.
 * Load order: after unit-sprites-parts-cav.js and unit-sprites-views-cav.js.
 * ==========================================================================*/
(function () {
  'use strict';

  const sh = (c, k) => lighten(c, k);
  const RISE = 5;                          // the rider's rows over the old one's: his arms and what they hold
  GROW.cav = { T: RISE, B: 0, top: 9 };    // (top: the raster's margin above, for his crest)
  const SEAT = -3;                         // the horse's back, from the rider's anchor

  // ── The gaits ────────────────────────────────────────────────────────────────────────────────────────
  // Each leg [near hind, far hind, far fore, near fore]: when in the stride its foot comes down (at), how much of the
  // stride it is on the ground (duty), how far it reaches either way (reach), how high it is carried forward (lift).
  const GAITS = {
    gallop: { at: [0, 0.12, 0.44, 0.56], duty: 0.3, reach: [5, 5, 5, 5], lift: [2.4, 2.4, 3, 3],
      ride: [0, 0, 0, -1, -1, -1, -2, -1], nod: [0, 1, 1, 1, 0, 0, -1, 0], stretch: 1 },
    walk: { at: [0, 0.5, 0.25, 0.75], duty: 0.62, reach: [2.4, 2.4, 2.4, 2.4], lift: [1, 1, 1.4, 1.4],
      ride: [0, 0, -1, -1, 0, 0, -1, -1], nod: [0, 1, 1, 0, 0, 1, 1, 0], stretch: 0 },
    // a horse in iron doesn't gallop: it comes on at a heavy trot, its legs in pairs, corner to corner, its trapper
    // swinging (its rise the gallop's: what is placed by a rider's rows keeps its place)
    trot: { at: [0, 0.5, 0, 0.5], duty: 0.44, reach: [4, 4, 4, 4], lift: [2, 2, 3, 3],
      ride: [0, 0, 0, -1, -1, -1, -2, -1], nod: [0, 0, 1, 1, 0, 0, 1, 1], stretch: 0 },
  };
  function _foot(G, i, ph) {
    const u = ((ph - G.at[i]) % 1 + 1) % 1, A = G.reach[i];
    if (u < G.duty) return [A - 2 * A * u / G.duty, 0];
    const s = (u - G.duty) / (1 - G.duty), e = s * s * (3 - 2 * s);
    return [-A + 2 * A * e, G.lift[i] * Math.sin(Math.PI * Math.min(1, s * 1.05))];
  }
  // A frame's horse: { legs [[dx, lift] × 4], ride, nod, stretch, fly (0 hangs, 1 streams: the tail, the cloak), ph }.
  const GALLOPS = ['gal', 'cv_gc'], _S = {};
  function _still(legs, o) { return Object.assign({ legs: legs || [[0, 0], [0, 0], [0, 0], [0, 0]], ride: 0, nod: 0, stretch: 0, fly: 0, ph: 0 }, o); }
  function _gait(name, ph, fly) {
    const G = GAITS[name], k = Math.round(ph * 8) % 8;
    return { legs: [0, 1, 2, 3].map(i => _foot(G, i, ph)), ride: G.ride[k], nod: G.nod[k], stretch: G.stretch, fly, ph };
  }
  for (let i = 0; i < 4; i++) {
    GALLOPS.forEach(n => { _S[n + i] = _gait('gallop', i / 4, 1); _S[n + i + 'b'] = _gait('gallop', i / 4 + 0.125, 1); });
    ['hb_g', 'hb_b'].forEach(n => { _S[n + i] = _S['gal' + i]; });
    _S['hw' + i] = _gait('walk', i / 4, 0.25); _S['hw' + i + 'b'] = _gait('walk', i / 4 + 0.125, 0.25);
  }
  _S.flee0 = _S.gal1; _S.flee0b = _S.gal2; _S.flee1 = _S.gal3; _S.flee1b = _S.gal0;
  _S.cv_rear = _S.cv_call = _still([[0, 0], [0, 0], [3, 4], [4, 5]], { nod: -1 });
  _S.hit = _still(null, { nod: -1 });
  _S.stand = _still();
  const _T = {};
  Object.keys(_S).forEach(k => { const s = _S[k]; if (s.stretch) _T[k] = _gait('trot', s.ph, 0.6); });
  /** A frame's horse; barded, the gallop's a trot. */
  const stateOf = (v, barded) => { const f = (v && v.frame) || 'stand'; return (barded && _T[f]) || _S[f] || _S.stand; };
  // A look's own metal (UNIT_LOOKS iron: the Grivpanvar's steel among bronze): his people's colours with it.
  const _ironed = new Map();
  function _facOf(fac, look) {
    if (!look || !look.iron) return fac;
    let f = _ironed.get(fac);
    if (!f || f.of !== fac.pal) _ironed.set(fac, f = Object.assign({}, fac, { of: fac.pal, pal: Object.assign({}, fac.pal, look.iron) }));
    return f;
  }

  // The new frames' poses, for all that reads them by name: the walk's and the gallop's in-betweens.
  for (let i = 0; i < 4; i++) {
    POSES['gal' + i + 'b'] = Object.assign({}, POSES['gal' + i]);
    POSES['cv_gc' + i + 'b'] = Object.assign({ rA: 'charge' }, POSES['gal' + i]);
    ['hw' + i, 'hw' + i + 'b'].forEach(f => { POSES[f] = {}; });
    ['gal' + i + 'b', 'hw' + i, 'hw' + i + 'b'].forEach(f => { _RIDER_STD[f] = 'carry'; });
  }
  ['0b', '1b'].forEach(n => { POSES['flee' + n] = Object.assign({}, POSES['flee' + n[0]]); });
  const WALK8 = ['hw0', 'hw0b', 'hw1', 'hw1b', 'hw2', 'hw2b', 'hw3', 'hw3b'];
  const eight = n => [0, 1, 2, 3].reduce((a, i) => a.concat(n + i, n + i + 'b'), []);
  FRAMES_V3.horse = FRAMES_V3.horse.concat([0, 1, 2, 3].map(i => 'cv_gc' + i + 'b'));
  FRAMES_V3.gaits = [0, 1, 2, 3].map(i => 'gal' + i + 'b').concat(WALK8, ['flee0b', 'flee1b']);

  // ── The kit's heads, let out ─────────────────────────────────────────────────────────────────────────
  // A part painted for the old head (three px across, three rows) onto the new one (five by five): some of its columns
  // and rows doubled, the pixels whole. COL, ROW: where an old column or row now begins (rows from the side's; the
  // front's heads stand a row higher).
  const COL = c => (c <= -1 ? c - 1 : c >= 2 ? c + 1 : c);
  const ROW = r => (r >= -5 ? r - 5 : r === -6 ? -12 : r === -7 ? -13 : r === -8 ? -15 : r === -9 ? -16 : r === -10 ? -18 : r === -11 ? -19 : r - 8);
  function wide(ctx, X, Y, down) {
    return {
      set fillStyle(c) { ctx.fillStyle = c; }, get fillStyle() { return ctx.fillStyle; },
      fillRect(x, y, w, h) { const a = COL(x), b = COL(x + w), t = ROW(y + down), u = ROW(y + down + h); ctx.fillRect(X + a, Y + t, b - a, u - t); },
    };
  }
  const HEAD = /^(crest_|cap_|helm_|hair_|head|tiara_|hood_)/;
  const WPN = /^(spear_|lance_|javelins_|kontos$|bow_horse$)/;

  // ── The rider ────────────────────────────────────────────────────────────────────────────────────────
  // His body as the heavy foot's from the belt up, at (x, y - RISE) the heavy's anchor.
  const LINEN = '#c8a870', BARD = /^barding/, barded = list => list.some(n => BARD.test(n));
  function _torso(ctx, fac, x, y, list, view) {
    const p = fac.pal, Y = y - RISE, back = view === 'back';
    const scale = list.includes('armour_scale_cav'), linen = list.includes('armour_linen'), c = scale ? p.armor : linen ? LINEN : p.tunic;
    px(ctx, x - 4, Y + 1, 8, 4, p.tunic);
    px(ctx, x - 4, Y - 4, 8, 5, c);
    px(ctx, x - 4, Y - 3, 8, 1, sh(c, back ? 0.05 : 0.15));
    if (scale) for (let r = 0; r < 5; r++) for (let i = r % 2; i < 8; i += 2) px(ctx, x - 4 + i, Y - 4 + r, 1, 1, sh(c, r % 2 ? 0.28 : -0.22));
    if (linen) { px(ctx, x - 4, Y - 4, 8, 1, p.tunic); for (let i = 0; i < 8; i += 2) px(ctx, x - 4 + i, Y + 2, 1, 2, sh(LINEN, 0.1)); }
    px(ctx, x - 4, Y + 1, 8, 1, linen || scale ? '#5a3010' : p.accent);
  }
  function _touch(at, view, fac, v, ctx, x, y, list, f) {
    if (window.II && II.spriteTouches) II.spriteTouches.paint(at, view, fac.id, 'cav', _tierOf(v), ctx, fac.pal, x, y - RISE, { list, f });
  }
  function _head(ctx, fac, x, y, view) {
    const p = fac.pal, Y = y - RISE;
    px(ctx, x - 1, Y - 5, 3, 1, sh(p.skin, -0.12));
    if (view === 'back') { px(ctx, x - 2, Y - 10, 5, 4, _hair(p)); px(ctx, x - 1, Y - 6, 3, 1, p.skin); }
    else {
      px(ctx, x - 2, Y - 10, 5, 5, p.skin);
      px(ctx, x + 1, Y - 8, 1, 1, EYE);
      if (view === 'front') px(ctx, x - 1, Y - 8, 1, 1, EYE);
      else { px(ctx, x - 2, Y - 9, 1, 3, _hair(p)); px(ctx, x + 2, Y - 6, 1, 1, sh(p.skin, -0.1)); }
    }
  }
  // a cataphract's curtain of mail, hung from his helmet round his jaw and over his shoulders: only his eyes to be seen
  function _aventail(ctx, p, x, y, view, mask) {
    const Y = y - RISE, m = sh(p.armor, -0.26), at = (c, r) => px(ctx, x + c, Y + r, 1, 1, (c + r) & 1 ? sh(m, 0.24) : sh(m, -0.2));
    for (let r = mask ? -5 : -8; r < -3; r++) for (let c = -3; c < 4; c++) if (r > -7 || view === 'back' || c < (view === 'side' ? 0 : -1) || (view === 'front' && c > 2)) at(c, r);
    for (let c = -4; c < 5; c++) px(ctx, x + c, Y - 3, 1, 1, sh(p.armor, -0.45));
  }
  // the plain cap or helmet every rider has under his kit's own
  function _helm(ctx, p, x, y, view) {
    const Y = y - RISE;
    px(ctx, x - 2, Y - 13, 5, 1, p.helm); px(ctx, x - 3, Y - 12, 7, 2, p.helm); px(ctx, x - 1, Y - 13, 2, 1, sh(p.helm, 0.25));
    px(ctx, x - 3, Y - 10, 7, 1, sh(p.helm, -0.2));
    if (view === 'back') px(ctx, x - 2, Y - 9, 5, 1, sh(p.helm, -0.3));
    else px(ctx, x - 3, Y - 9, 1, 2, sh(p.helm, -0.15));
    if (view === 'front') px(ctx, x + 3, Y - 9, 1, 2, sh(p.helm, -0.25));
  }

  // ── From the side ────────────────────────────────────────────────────────────────────────────────────
  // The horse without its legs, row by row from its back: [row, first column, last].
  const BARREL = [[-3, -8, 6], [-2, -9, 7], [-1, -10, 7], [0, -10, 8], [1, -10, 8], [2, -10, 8], [3, -10, 7], [4, -9, 6], [5, -4, 1]];
  // Its neck and head at rest, from the poll down; the mane's column before each.
  const NECK = [[-9, 6, 8], [-8, 5, 9], [-7, 5, 11], [-6, 4, 12], [-5, 4, 12], [-4, 3, 8], [-3, 3, 8], [-2, 3, 7]];
  const _GROUND = 11;
  function _leg(ctx, x, y, hx, fore, foot, col, dark, w, ride) {
    const dx = Math.round(foot[0]), up = Math.round(foot[1]), top = y + (fore ? 4 : 3) + ride, ax = x + hx + dx, ay = y + _GROUND - 1 - up;
    // the knee: a fore leg's bends forward as it is carried, a hind leg's hock stands back
    const kx = x + hx + (fore ? Math.round(dx * 0.5 + (up ? 1 : 0)) : Math.round(dx * 0.5) - (up || Math.abs(dx) > 2 ? 1 : 0)), ky = y + 7 - (up > 2 ? 1 : 0);
    for (let k = 0; k < w; k++) { pxSeg(ctx, x + hx + k, top, kx + k, ky, col); pxSeg(ctx, kx + k, ky, ax + k, ay, col); }
    if (w > 1) { pxSeg(ctx, x + hx, top, kx, ky, dark); pxSeg(ctx, kx, ky, ax, ay, dark); }
    if (w > 1 && col !== dark && _dark(col)) px(ctx, ax, ay - 1, w, 2, '#a89c8c');
    px(ctx, ax, ay + 1, w, 1, _HOOF);
  }
  function _neckAt(st) {   // the neck and head as they are carried: each row shifted by its height, the head all one
    return NECK.map(([r, a, b], i) => { const k = Math.min(1, (NECK.length - 1 - i) / 4), s = Math.round(st.stretch * k), d = Math.round((st.nod + st.stretch) * (i < 5 ? 1 : 0)); return [r + d, a + s, b + s, i]; });
  }
  function _horseSide(ctx, x, y, st, coat, o) {
    const mane = sh(coat, -0.45), lit = sh(coat, 0.16), dk = sh(coat, -0.14), belly = sh(coat, -0.28), far = sh(coat, -0.42), L = st.legs;
    const near = sh(coat, -0.04), nearD = sh(coat, -0.2);
    _leg(ctx, x, y, -6, false, L[1], far, far, 2, st.ride); _leg(ctx, x, y, 2, true, L[2], far, far, 2, st.ride);
    ctx.translate(0, st.ride);
    // the tail: hanging, or streaming behind at a gallop
    const T = st.fly > 0.5 ? [[-11, -2, 2], [-13, -2, 3], [-15, -1, 3], [-16, 0, 3], [-17, 1 + (st.ph < 0.5 ? 0 : -1), 2]] : [[-11, -2, 2], [-12, -1, 2], [-12, 0, 2], [-12, 1, 2], [-12, 2, 2], [-12 - (st.ph > 0.4 && st.ph < 0.9 ? 1 : 0), 3, 2], [-12 - (st.ph > 0.4 && st.ph < 0.9 ? 1 : 0), 4, 2], [-11, 5, 1]];
    T.forEach(([c, r, w], i) => { px(ctx, x + c, y + r, w, st.fly > 0.5 ? 2 : 1, mane); if (i && w > 1) px(ctx, x + c + 1, y + r, 1, 1, sh(coat, -0.3)); });
    // the barrel: lit along the back and the rump, its belly in shade
    BARREL.forEach(([r, a, b]) => px(ctx, x + a, y + r, b - a + 1, 1, r === 5 ? belly : r === 4 ? sh(coat, -0.18) : r === 3 ? dk : coat));
    px(ctx, x - 8, y - 3, 4, 1, lit); px(ctx, x - 9, y - 2, 3, 1, lit); px(ctx, x - 9, y - 1, 1, 2, lit);
    px(ctx, x - 6, y + 1, 1, 2, dk); px(ctx, x - 7, y + 3, 1, 1, belly);                                    // the haunch's edge
    // the neck and the head
    const N = _neckAt(st);
    N.forEach(([r, a, b, i]) => { px(ctx, x + a, y + r, b - a + 1, 1, coat); });
    const at = i => N[i], h = at(2), hs = at(1);
    px(ctx, x + at(0)[1] + 1, y + at(0)[0] - 1, 1, 1, coat);                                                 // the ear
    px(ctx, x + hs[1] + 1, y + hs[0], 3, 1, lit);
    px(ctx, x + at(4)[1] + 5, y + at(4)[0], 4, 1, dk); px(ctx, x + at(4)[2], y + at(4)[0], 1, 1, sh(coat, -0.4));      // the jaw, the nostril
    px(ctx, x + at(3)[2], y + at(3)[0], 1, 1, dk);
    px(ctx, x + h[1] + 3, y + h[0], 1, 1, _HOOF);                                                            // the eye
    px(ctx, x + at(5)[2] - 1, y + at(5)[0], 2, 1, dk); px(ctx, x + 6, y - 1, 2, 3, sh(coat, 0.07));           // under the jaw; the breast
    N.forEach(([r, a, b, i]) => { px(ctx, x + a - 1, y + r, i > 1 && i < 6 ? 2 : 1, 1, mane); });            // the mane down the neck
    px(ctx, x + at(0)[1], y + at(0)[0], 1, 1, mane);
    if (o.bard) o.bard(N);
    ctx.translate(0, -st.ride);
    _leg(ctx, x, y, -9, false, L[0], near, nearD, 2, st.ride); _leg(ctx, x, y, 5, true, L[3], near, nearD, 2, st.ride);
    ctx.translate(0, st.ride);
    // (the legs' tops into the haunch and the shoulder)
    px(ctx, x - 9, y + 3, 4, 1, coat); px(ctx, x - 9, y + 4, 3, 1, dk); px(ctx, x + 4, y + 3, 3, 1, coat); px(ctx, x + 4, y + 4, 3, 1, dk);
    if (o.bard) o.bard(null);
    // the bridle, and the breast-strap
    const g = o.tier > 2 ? GOLD : o.tier > 1 ? '#b8bcc0' : null, strap = sh(o.p.leather, -0.15);
    px(ctx, x + at(3)[1] + 6, y + at(3)[0], 1, 2, o.tier > 2 ? GOLD : strap); px(ctx, x + h[1] + 4, y + h[0], 1, 1, strap);
    if (!o.bard) {
      px(ctx, x + 2, y - 1, 3, 1, strap); px(ctx, x + 5, y, 4, 1, strap);
      if (g) { px(ctx, x + 4, y, 1, 1, g); px(ctx, x + 6, y + 1, 1, 1, g); px(ctx, x + 8, y + 1, 1, 1, g); }
      if (o.tier > 1) { px(ctx, x - 10, y, 4, 1, strap); if (g) px(ctx, x - 8, y + 1, 1, 1, g); }                 // the crupper
    }
    if (o.tier > 2) { const e = at(0); px(ctx, x + e[1] + 1, y + e[0] - 4, 1, 3, o.p.crestColor || o.p.cloak); px(ctx, x + e[1], y + e[0] - 4, 1, 2, o.p.crestColor || o.p.cloak); }
    ctx.translate(0, -st.ride);
    return N;
  }
  // Scales: rows laid over each other half a scale over, each lit on its rounded middle, the gap to the next dark.
  function _scales(ctx, x, y, r, a, b, col) { for (let c = a; c <= b; c++) { const k = (c + 60 + (r & 1) * 2) & 3; px(ctx, x + c, y + r, 1, 1, k === 1 ? sh(col, 0.3) : k === 3 ? sh(col, -0.26) : r & 1 ? sh(col, -0.06) : sh(col, 0.06)); } }
  // The horse's armour from the side, neck, breast, barrel and rump under one trapper of scale to its knees, a felt edge
  // to it in its rider's colours, and a plate down its face; whole (`barding_full`), to its fetlocks, a crest of iron
  // along its neck. As it goes the trapper swings: its hem a step behind the horse, then before it.
  function _barding(ctx, p, x, y, list, st) {
    const full = list.includes('barding_full');
    if (!full && !list.includes('barding_scale')) return null;
    const last = full ? 8 : 6, sw = st.fly > 0.1 ? Math.round(Math.sin(st.ph * 2 * Math.PI) * (st.fly > 0.5 ? 1.4 : 0.8)) : 0, back = st.fly > 0.5 ? -1 : 0;
    return N => {
      if (N) {
        // (the neck; the face's plate, its eye's hole and its edge, the ears free)
        N.forEach(([r, a, b, i]) => { if (i > 2) _scales(ctx, x, y, r, a, i > 4 ? b : a + 4, p.armor); });
        const h = N[2], n = N[1], plate = sh(p.armor, 0.16);
        px(ctx, x + n[1] + 1, y + n[0], 4, 1, sh(plate, 0.25)); px(ctx, x + h[1] + 2, y + h[0], 5, 1, plate); px(ctx, x + N[3][1] + 4, y + N[3][0], 5, 1, plate); px(ctx, x + N[3][1] + 4, y + N[3][0], 2, 1, sh(plate, -0.25));
        px(ctx, x + h[1] + 3, y + h[0], 1, 1, '#120804'); px(ctx, x + h[1] + 2, y + h[0], 1, 1, sh(plate, -0.2));
        if (full) N.forEach(([r, a, b, i]) => { if (i > 1 && i < 7) { px(ctx, x + a - 1, y + r, 1, 1, sh(p.armor, i & 1 ? 0.32 : -0.1)); } });
        return;
      }
      const hem = sh(p.cloak, 0.12);
      for (let r = -3; r <= last; r++) {
        const R = BARREL.find(b => b[0] === r), low = r > 3, o = r > 5 ? sw + back : r > 3 ? Math.round((sw + back) / 2) : 0;
        const a = low ? (full ? -11 : -10) + (r > 5 ? 0 : 1) + o : R[1], b = low ? 8 - (r > 6 ? 0 : 0) + o : R[2];
        _scales(ctx, x, y, r, a, b, r > 5 ? sh(p.armor, -0.08) : p.armor);
        px(ctx, x + a, y + r, 1, 1, sh(p.armor, -0.3)); px(ctx, x + b, y + r, 1, 1, sh(p.armor, -0.34));
      }
      px(ctx, x - 9, y - 3, 4, 1, sh(p.armor, 0.36)); px(ctx, x - 10, y - 2, 2, 1, sh(p.armor, 0.3));
      const h0 = (full ? -11 : -10) + sw + back;
      px(ctx, x + h0, y + last + 1, 20, 1, hem); for (let c = 0; c < 20; c += 2) px(ctx, x + h0 + c, y + last + 1, 1, 1, sh(hem, -0.3));
      // (its slit before the haunch, and where its fore part is laced over the breast)
      for (let r = 4; r <= last; r++) px(ctx, x - 3 + (r > 5 ? sw + back : 0), y + r, 1, 1, sh(p.armor, -0.48));
      px(ctx, x + 3, y - 1, 1, 5, sh(p.armor, -0.3));
    };
  }
  // His cloak from the side: from his shoulders down over the horse's rump, streaming at a gallop.
  function _cloakSide(ctx, col, x, y, len, st, hem, short) {
    const f = st.fly, w = short ? 3 : 4, wave = f > 0.5 ? (st.ph < 0.5 ? 0 : 1) : 0;
    for (let i = 0; i < len; i++) {
      const t = i / len, off = f > 0.5 ? Math.round(i * 1.15) : Math.round(i * (0.3 + f * 0.3)), r = f > 0.5 ? Math.round(i * 0.62) + (i > len / 2 ? wave : 0) : i, W = w - (i < 2 ? 1 : 0);
      px(ctx, x - 3 - off - (W - 2), y - 9 + r, W, f > 0.5 ? 2 : 1, i === len - 1 && hem ? hem : col);
      if (i < len - 1 || !hem) { px(ctx, x - 3 - off - (W - 2), y - 9 + r, 1, 1, sh(col, -0.28)); if (t > 0.25) px(ctx, x - 3 - off, y - 9 + r, 1, 1, sh(col, -0.14)); }
    }
  }
  const CLOAKS = { cloak_flowing: 9, cloak_flowing_long: 11, cloak_short: 6 };
  function _cloakOf(list, tier) {   // the kit's own; or a tier's short cape, longer on an elite
    const k = list.find(n => CLOAKS[n]);
    return k ? { len: CLOAKS[k], hem: tier > 2 ? GOLD : null, short: k === 'cloak_short' } : tier > 1 ? { len: tier > 2 ? 8 : 5, hem: tier > 2 ? GOLD : null, short: true } : null;
  }
  function _saddle(ctx, p, x, y, tier) {
    const c = p.cloak, e = tier > 2 ? GOLD : p.accent;
    px(ctx, x - 5, y - 3, 7, 5, c); px(ctx, x - 5, y - 3, 7, 1, sh(c, 0.2));
    px(ctx, x - 5, y + 2, 7, 1, e); if (tier > 1) { px(ctx, x - 5, y - 2, 1, 4, e); for (let i = 0; i < 7; i += 2) px(ctx, x - 5 + i, y + 3, 1, 1, e); }
  }
  function _legSide(ctx, p, x, y, list, fac) {
    const L = _legCols(p, fac, list), boot = sh(p.leather, -0.25);
    px(ctx, x - 1, y - 4, 4, 2, p.tunic); px(ctx, x, y - 3, 4, 2, L.c); px(ctx, x + 1, y - 3, 3, 1, L.l);
    px(ctx, x + 2, y - 1, 2, 3, L.c); px(ctx, x + 2, y - 1, 1, 3, L.d); px(ctx, x + 2, y + 2, 2, 2, p.leather); px(ctx, x + 3, y + 2, 1, 2, sh(p.leather, 0.16)); px(ctx, x + 2, y + 4, 3, 1, boot);
    if (L.scale) { for (let r = -4; r < 4; r++) for (let c = 0; c < (r < -1 ? 4 : 2); c++) px(ctx, x + (r < -1 ? 0 : 2) + c, y + r, 1, 1, (c + r) & 1 ? L.l : r & 1 ? L.d : L.c); px(ctx, x + 2, y + 3, 2, 1, L.d); }
  }
  // His legs' cloth: trousers on a people that wears them (their foot do), else bare above his boots.
  function _legCols(p, fac, list) {
    const K = _kitFor(fac), t = list.includes('armour_scale_cav') || list.includes('hood_pointed') || ['heavy', 'light', 'arc'].some(c => (K[c] || []).some(n => /^trousers_/.test(n)));
    const c = t ? sh(p.leather, 0.2) : p.skin;
    if (barded(list)) return { c: p.armor, l: sh(p.armor, 0.26), d: sh(p.armor, -0.2), scale: true };   // (in scale to the foot)
    return { c, l: sh(c, 0.1), d: sh(c, -0.18) };
  }
  const SHIELDS = { shield_cav_oval: [5, 9], shield_cav_round: [7, 7] };

  function side(ctx, fac, x, y, v) {
    const look = v && v.look && UNIT_LOOKS[v.look]; fac = _facOf(fac, look);
    const p = fac.pal, kit = _kitFor(fac), tier = _tierOf(v), pose = _poseOf(v), list = _partsFor(fac, 'cav', v), mt = v && v.mount, st = mt ? mt.state(v) : stateOf(v, barded(list)), frame = (v && v.frame) || 'stand';   // (mount: another beast under him, unit-sprites-beasts.js)
    const coat = (look && look.horse) || kit.horse, R = _riderOf(fac, v);
    const rA = pose.bare ? null : pose.rA === 'rally' ? 'rally' : R ? (pose.rA || _RIDER_STD[frame]) : null;
    const X = x - 1, mask = list.includes('helm_mask'), cloak = _cloakOf(list, tier);
    if (mt) mt.side(ctx, x, y + mt.H, st, p, tier); else _horseSide(ctx, x, y, st, coat, { tier, p, bard: _barding(ctx, p, x, y, list, st) });
    const left = !!(v && v.left) && !list.includes('bow_horse');                // (going left: his spear beyond him, his shield near — unit-sprites-parts.js _nearShield)
    ctx.translate(0, st.ride);
    if (left && rA) _riderArms(ctx, p, R, rA, X + 1, y - RISE, x * 2 + 7, -8 - 9 - st.ride);
    _saddle(ctx, p, X, y, tier);
    if (list.includes('gorytos')) { const c = sh(p.leather, 0.12); px(ctx, X - 6, y - 1, 3, 5, c); px(ctx, X - 6, y - 1, 3, 1, sh(c, 0.25)); px(ctx, X - 5, y, 1, 3, '#d8b040'); px(ctx, X - 7, y - 3, 1, 2, '#5a3818'); px(ctx, X - 6, y - 2, 1, 1, '#5a3818'); }
    // the rein, and the hand that holds it
    const N = mt ? mt.rein(st) : _neckAt(st)[4];
    if (!pose.draw || !list.includes('bow_horse')) { pxSeg(ctx, X + 6, y - 5, x + N[1] + 5, y + N[0], sh(p.leather, -0.3)); pxSeg(ctx, X + 3, y - 8, X + 5, y - 5, sh(p.skin, -0.2)); }
    _torso(ctx, fac, X, y, list, 'side');
    _touch('cloth', 'side', fac, v, ctx, X, y, list);
    _legSide(ctx, p, X, y, list, fac);
    _head(ctx, fac, X, y, 'side');
    _touch('face', 'side', fac, v, ctx, X, y, list);
    _touch('chest', 'side', fac, v, ctx, X, y, list);
    if (cloak) _cloakSide(ctx, p.cloak, X, y, cloak.len, st, cloak.hem, cloak.short);
    if (list.includes('slung_javelin')) _slungJavelin(ctx, p, X, y - RISE - 4, 90);
    if (!mask) _helm(ctx, p, X, y, 'side');
    if (barded(list)) _aventail(ctx, p, X, y, 'side', mask);
    list.forEach(n => {
      if (HEAD.test(n)) { CAV_PARTS[n](wide(ctx, X, y, 0), p, 0, 0, pose); return; }
      const s = !pose.bare && SHIELDS[n];
      if (s) {
        const d = pose.shd || [0, 0], a = X + (left ? -3 : 1) + d[0], b = y - 9 + d[1] + (n === 'shield_cav_round' ? 1 : 0);
        pxOval(ctx, a, b, s[0], s[1], p.shield); px(ctx, a + 1, b + 1, 1, s[1] - 3, sh(p.shield, 0.16));
        px(ctx, a + (s[0] >> 1), b + (s[1] >> 1), n === 'shield_cav_round' ? 1 : 2, n === 'shield_cav_round' ? 1 : 2, p.accent);
        if (tier > 1 && n === 'shield_cav_round') [[-2, 0], [2, 0], [0, -2], [0, 2]].forEach(o => px(ctx, a + 3 + o[0], b + 3 + o[1], 1, 1, tier > 2 ? GOLD : p.accent));
      }
    });
    _touch('over', 'side', fac, v, ctx, X, y, list);
    const w = list.find(n => WPN.test(n));
    if (w && !pose.bare && !(rA && (R || rA === 'rally'))) {
      const o = pose.wpn || [0, 0];
      ctx.translate(o[0], o[1] - RISE); CAV_PARTS[w](ctx, p, X, y, pose); ctx.translate(-o[0], RISE - o[1]);
      if (w === 'bow_horse') {   // his arms on the bow
        const by = y - RISE - 4 + o[1], b = pose.back ? X - 5 : X + 7;
        pxSeg(ctx, X + (pose.back ? -3 : 2), y - 8, b + o[0], by, p.skin); if (pose.draw) pxSeg(ctx, X + (pose.back ? 1 : -1), y - 8, X + 1 + o[0], by, sh(p.skin, -0.15));
      }
    }
    if (rA && !left) _riderArms(ctx, p, R, rA, X, y - RISE, x * 2 + 7, -8 - 9 - st.ride);
    ctx.translate(0, -st.ride);
  }

  // ── From the front and from behind ───────────────────────────────────────────────────────────────────
  // The horse square on, row by row: the breast (front) and the quarters (behind), half its width either side.
  const BREAST = { '-3': 3, '-2': 4, '-1': 5, 0: 5, 1: 6, 2: 6, 3: 6, 4: 5, 5: 5, 6: 4 };
  const QUARTERS = { '-3': 3, '-2': 5, '-1': 6, 0: 6, 1: 7, 2: 7, 3: 7, 4: 6, 5: 6, 6: 5 };
  // A dark horse's tail, a shade lighter than its coat, and its white socks — a light one's tail darker —: else its
  // quarters are one lump from behind.
  const _dark = c => { const m = /^#(..)(..)(..)/.exec(c); return !m || (parseInt(m[1], 16) * 3 + parseInt(m[2], 16) * 6 + parseInt(m[3], 16)) / 10 < 62; };
  function _legsSquare(ctx, x, y, st, coat, back) {
    const L = st.legs, near = back ? [L[1], L[0]] : [L[2], L[3]], far = back ? [L[2], L[3]] : [L[1], L[0]], fc = sh(coat, -0.45), nc = sh(coat, -0.12);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, fl = Math.round(far[i][1]), nl = Math.round(near[i][1]), fx = i ? x + 1 : x - 2, nx = i ? x + 3 : x - 5;
      px(ctx, fx, y + 5, 2, 5 - fl, fc); px(ctx, fx, y + 10 - fl, 2, 1, _HOOF);
      // (a foot carried forward comes in and up; behind, its sole shows)
      px(ctx, nx - (nl ? s : 0), y + 5, 3, 3, nc); px(ctx, nx + (i ? 0 : 1) - (nl ? s : 0), y + 7, 2, 4 - nl, nc); px(ctx, nx + (i ? 1 : 1) - (nl ? s : 0), y + 7, 1, 4 - nl, sh(coat, -0.26));
      px(ctx, nx + (i ? 0 : 1) - (nl ? s : 0), y + 9 - nl, 2, 2, _dark(coat) ? '#a89c8c' : sh(coat, 0.2));
      px(ctx, nx + (i ? 0 : 1) - (nl ? s : 0), y + 11 - nl, 2, 1, nl && back ? sh(_HOOF, 0.25) : _HOOF);
    }
  }
  function _oval(ctx, x, y, T, col) { for (const r in T) px(ctx, x - T[r], y + +r, T[r] * 2 + 1, 1, col); }
  // The horse's head before its rider: its rows from the poll, half a width each.
  const FACE = [[-8, 2], [-7, 2], [-6, 2], [-5, 2], [-4, 1], [-3, 1], [-2, 1], [-1, 2], [0, 1]];
  function _riderLegs(ctx, p, x, y, back, list, fac) {
    const L = _legCols(p, fac, list);
    for (const s of [-1, 1]) {
      const a = s < 0 ? x - 7 : x + 6;
      px(ctx, s < 0 ? x - 6 : x + 4, y - 4, 3, 2, p.tunic);
      px(ctx, a, y - 3, 2, 2, L.scale ? L.c : back ? sh(p.tunic, -0.12) : p.tunic); px(ctx, a, y - 1, 2, 2, L.c); px(ctx, s < 0 ? a + 1 : a, y - 1, 1, 2, L.d); px(ctx, a, y + 1, 2, 3, p.leather); px(ctx, s < 0 ? a : a + 1, y + 1, 1, 3, sh(p.leather, s < 0 ? 0.16 : -0.14)); px(ctx, a, y + 4, 2, 1, sh(p.leather, -0.3));
      if (L.scale) for (let r = -3; r < 3; r++) for (let c = 0; c < 2; c++) px(ctx, a + c, y + r, 1, 1, (c + r) & 1 ? L.l : r & 1 ? L.d : L.c);
    }
  }
  // A horse archer's bow, held out at his left: his arm to it, and drawn, the string and his other hand at his cheek.
  function _bowSquare(ctx, p, x, Y, back, f, sleeve) {
    const X = c => (back ? x - 1 - c : x + c), up = f.arm === 'up' ? -3 : 0, b = 7, h = Y - 4 + up, drawn = f.bow === 'drawn';
    px(ctx, X(4), Y - 4 + up, 1, 2 - up, sleeve); px(ctx, X(5), h, 1, 1, sleeve); px(ctx, X(6), h, 1, 1, p.skin);
    pxSeg(ctx, X(b - 1), h - 6, X(b), h - 2, '#7a4a22'); px(ctx, X(b), h - 1, 1, 3, '#5a3214'); pxSeg(ctx, X(b), h + 2, X(b - 1), h + 6, '#7a4a22');
    if (drawn) {
      px(ctx, X(-5), Y - 5, 1, 3, sleeve); px(ctx, X(-4), Y - 6, 2, 1, p.skin);
      if (back) pxSeg(ctx, X(-3), Y - 6, X(b - 1), h, '#ddc090');
      else { px(ctx, X(b - 1), h, 1, 1, '#e4e4dc'); px(ctx, X(b - 1), h - 1, 1, 1, '#ddc090'); }
    } else { px(ctx, X(-5), Y - 4, 1, 3, sleeve); px(ctx, X(-5), Y - 1, 1, 2, p.skin); }
  }
  function view(ctx, fac, x, y, v, f) {
    const look = v && v.look && UNIT_LOOKS[v.look]; fac = _facOf(fac, look);
    const p = fac.pal, back = f.view === 'back', tier = _tierOf(v), list = _partsFor(fac, 'cav', v), mt = v && v.mount, st = mt ? mt.state(v) : stateOf(v, barded(list)), V = II.spriteViews;
    const coat = (look && look.horse) || _kitFor(fac).horse, mane = sh(coat, -0.45), cloak = _cloakOf(list, tier), vw = f.view;
    const full = list.includes('barding_full'), bard = full || list.includes('barding_scale'), g = tier > 2 ? GOLD : tier > 1 ? '#b8bcc0' : null, strap = sh(p.leather, -0.15);
    const w = list.find(n => WPN.test(n)), S = !f.arm || f.arm !== 'none' ? list.find(n => SHIELDS[n]) : null, sw = back && st.fly > 0.5 ? (st.ph < 0.5 ? -1 : 1) : 0;
    if (mt) mt.legs(ctx, x, y + mt.H, st, back); else _legsSquare(ctx, x, y, st, coat, back);
    ctx.translate(0, f.ride);
    // his shield from behind: beyond his left side, its back to us
    if (S && back) { const d = SHIELDS[S]; pxOval(ctx, x - 8 + f.shd[0], y - 9 + f.shd[1], d[0], d[1], sh(p.shield, -0.35)); }
    if (mt) mt.body(ctx, x, y + mt.H, st, back, p, tier);
    else {
    const T = back ? QUARTERS : BREAST;
    _oval(ctx, x, y, T, coat);
    px(ctx, x - 5, y - 1, 1, 4, sh(coat, 0.14)); px(ctx, x + 5, y - 1, 1, 6, sh(coat, -0.18));
    px(ctx, x - (back ? 6 : 5), y + 5, back ? 13 : 11, 1, sh(coat, -0.18)); px(ctx, x - 4, y + 6, 9, 1, sh(coat, -0.3));
    if (bard) {
      const last = full ? 8 : 6, hem = sh(p.cloak, 0.12), o = st.fly > 0.1 ? Math.round(Math.sin(st.ph * 2 * Math.PI)) : 0;
      for (let r = back ? -1 : -2; r <= last; r++) {
        const h = r > 3 ? 7 : Math.max(T[r], 5), s = r > 5 ? o : 0;
        _scales(ctx, x, y, r, -h + s, h + s, r > 5 ? sh(p.armor, -0.08) : p.armor);
        px(ctx, x - h + s, y + r, 1, 1, sh(p.armor, 0.16)); px(ctx, x + h + s, y + r, 1, 1, sh(p.armor, -0.36)); px(ctx, x + h - 1 + s, y + r, 1, 1, sh(p.armor, -0.2));
      }
      px(ctx, x - 7 + o, y + last + 1, 15, 1, hem); for (let c = -7; c < 8; c += 2) px(ctx, x + c + o, y + last + 1, 1, 1, sh(hem, -0.3));
      if (back) for (let r = 2; r <= last; r++) px(ctx, x + (r > 5 ? o : 0), y + r, 1, 1, sh(p.armor, -0.5));       // (split behind, for the tail)
    } else if (!back) { px(ctx, x - 5, y + 1, 11, 1, strap); if (g) { px(ctx, x - 4, y + 2, 1, 1, g); px(ctx, x, y + 2, 1, 1, g); px(ctx, x + 4, y + 2, 1, 1, g); } }
    else px(ctx, x, y, 1, 6, sh(coat, -0.25));
    if (back) {
      // the saddle cloth over the croup, its hem and fringe where the other views have them, the tail
      const hem = tier > 2 ? GOLD : p.accent;
      if (!bard) for (const s of [-1, 1]) { px(ctx, x + s * 4 - 1, y + 2, 3, 1, sh(coat, 0.26)); px(ctx, x + s * 4 - (s < 0 ? 1 : 0), y + 3, 2, 2, sh(coat, 0.16)); }   // the quarters, round to the light
      px(ctx, x - 5, y - 3, 11, 4, p.cloak); px(ctx, x + 5, y - 3, 1, 4, sh(p.cloak, -0.2)); px(ctx, x - 5, y + 1, 11, 1, hem); if (tier > 1) for (let c = -5; c < 6; c += 2) px(ctx, x + c, y + 2, 1, 1, hem);
      const tail = _dark(coat) ? sh(coat, 0.22) : mane;
      px(ctx, x - 2 + sw, y, 5, 6, sh(coat, -0.34));
      px(ctx, x - 1 + sw, y, 3, 5, tail); px(ctx, x - 1 + sw * 2, y + 5, 3, 3, tail); px(ctx, x + sw * 2, y + 8, 2, 2, tail); px(ctx, x + 1 + sw, y + 1, 1, 6, sh(tail, -0.25));
    }
    }
    _riderLegs(ctx, p, x, y, back, list, fac);
    if (!back) { px(ctx, x - 5, y - 3, 1, 4, p.cloak); px(ctx, x + 5, y - 3, 1, 4, p.cloak); }
    if (cloak && !back) { const n = Math.min(cloak.len, 7); px(ctx, x - 6, y - 9, 1, n, p.cloak); px(ctx, x + 5, y - 9, 1, n, sh(p.cloak, -0.25)); }
    const slung = list.includes('slung_javelin');
    if (slung && !back) _slungJavelin(ctx, p, x, y - RISE - 4, 0);
    _torso(ctx, fac, x, y, list, vw);
    _touch('cloth', vw, fac, v, ctx, x, y, list, f);
    // the arms: the shield's or the rein's, and his weapon's
    const wa = V.hand('cav', f), c = list.includes('armour_scale_cav') ? sh(p.armor, -0.12) : sh(p.tunic, -0.12), Y = y - RISE, bow = w === 'bow_horse';
    const far = back ? x - 5 : x + 4;
    if (!bow || f.arm === 'none') { px(ctx, far, Y - 4, 1, 3, c); px(ctx, far, Y - 1, 1, 2, p.skin); }
    _touch('chest', vw, fac, v, ctx, x, y, list, f);
    _head(ctx, fac, x, y, vw);
    _touch('face', vw, fac, v, ctx, x, y, list, f);
    if (cloak && back) {
      const n = cloak.len + 1, C = p.cloak;
      for (let i = 0; i < n; i++) { const o = i > 5 ? sw : 0, h = i > 1 ? 4 : 3; px(ctx, x - h + o, y - 9 + i, h * 2, 1, i === n - 1 && cloak.hem ? cloak.hem : C); if (i < n - 1 || !cloak.hem) { px(ctx, x - h + o, y - 9 + i, 1, 1, sh(C, -0.25)); px(ctx, x + h - 1 + o, y - 9 + i, 1, 1, sh(C, -0.25)); if (i > 2) px(ctx, x + o, y - 9 + i, 1, 1, sh(C, -0.16)); } }
    }
    if (slung && back) _slungJavelin(ctx, p, x, y - RISE - 4, 180);
    if (!list.includes('helm_mask')) _helm(ctx, p, x, y, vw);
    if (bard) _aventail(ctx, p, x, y, vw, list.includes('helm_mask'));
    list.forEach(n => { if (HEAD.test(n)) { const e = V.part('cav', n); if (e && e[vw]) e[vw](wide(ctx, x, y, 1), p, 0, 0, f); } });
    _touch('over', vw, fac, v, ctx, x, y, list, f);
    if (list.includes('gorytos')) { const q = sh(p.leather, 0.12), gx = back ? x - 8 : x + 7; px(ctx, gx, y - 1, 2, 5, q); px(ctx, gx, y - 1, 2, 1, sh(q, 0.25)); px(ctx, gx, y - 3, 1, 2, '#5a3818'); }
    if (!back && mt) mt.head(ctx, x, y + mt.H, st);
    else if (!back) {
      // the horse's head before him
      const n = 2 + Math.round(st.nod + st.stretch), m = sh(coat, 0.22), hc = sh(coat, 0.08);
      for (let r = -4 + n; r < 4; r++) px(ctx, x - 2, y + r, 5, 1, r & 1 && bard ? sh(p.armor, 0.05) : bard ? sh(p.armor, -0.1) : sh(coat, -0.22));       // the neck
      px(ctx, x - 2, y - 9 + n, 1, 1, hc); px(ctx, x + 2, y - 9 + n, 1, 1, hc);                                  // the ears
      if (bard) FACE.forEach(([r, h]) => px(ctx, x - h - 1, y + r + n, h * 2 + 3, 1, sh(p.armor, -0.5)));                 // (its head clear of the scale behind it)
      FACE.forEach(([r, h]) => px(ctx, x - h, y + r + n, h * 2 + 1, 1, bard && r < -2 ? sh(p.armor, 0.1) : hc));
      px(ctx, x - 1, y - 8 + n, 3, 1, mane); px(ctx, x, y - 7 + n, 1, 1, mane);                                       // the forelock
      px(ctx, x, y - 6 + n, 1, 5, bard ? sh(p.armor, 0.42) : m); if (bard) { px(ctx, x - 1, y - 8 + n, 3, 2, sh(p.armor, 0.24)); px(ctx, x - 1, y - 6 + n, 1, 3, sh(p.armor, 0.12)); px(ctx, x + 1, y - 6 + n, 1, 3, sh(p.armor, -0.1)); } px(ctx, x - 2, y - 6 + n, 1, 1, _HOOF); px(ctx, x + 2, y - 6 + n, 1, 1, _HOOF);
      px(ctx, x - 1, y - 3 + n, 3, 1, tier > 2 ? GOLD : strap);                                                       // the noseband
      px(ctx, x - 2, y - 1 + n, 5, 1, sh(coat, bard ? 0.02 : -0.22)); px(ctx, x - 1, y + n, 3, 1, sh(coat, bard ? -0.1 : -0.4)); px(ctx, x - 2, y - 1 + n, 1, 1, _HOOF); px(ctx, x + 2, y - 1 + n, 1, 1, _HOOF);
      if (tier > 2) { const k = p.crestColor || p.cloak; px(ctx, x - 1, y - 9 + n, 3, 1, k); px(ctx, x, y - 10 + n, 1, 1, k); }
    }
    // his weapon arm, over the horse's neck
    if (!bow || f.arm === 'none') {
      const sx = x + (back ? 4 : -5);
      if (f.arm === 'up') { px(ctx, sx, Y - 7, 1, 4, c); px(ctx, sx, Y - 8, 1, 1, p.skin); }
      else if (f.arm === 'thrust') { px(ctx, sx, Y - 4, 1, 3, c); if (!back) pxSeg(ctx, sx, Y - 2, x + wa.x, Y + wa.y, p.skin); }
      else { px(ctx, sx, Y - 4, 1, 3, c); px(ctx, sx, Y - 1, 1, 2, p.skin); }
    }
    if (S && !back) {
      const d = SHIELDS[S], a = x + 3 + f.shd[0], b = y - 9 + f.shd[1];
      pxOval(ctx, a, b, d[0], d[1], p.shield); px(ctx, a + 1, b + 2, 1, d[1] - 4, sh(p.shield, 0.16)); px(ctx, a + (d[0] >> 1), b + (d[1] >> 1), 1, 1, p.accent);
      if (tier > 1) [[-2, 0], [2, 0], [0, -2], [0, 2]].forEach(o => px(ctx, a + (d[0] >> 1) + (d[0] < 6 ? Math.sign(o[0]) : o[0]), b + (d[1] >> 1) + o[1], 1, 1, tier > 2 ? GOLD : p.accent));
    }
    if (bow && f.arm !== 'none') _bowSquare(ctx, p, x, Y, back, f, c);
    else if (w && f.arm !== 'none') { const e = V.part('cav', w); ctx.translate(0, -RISE); e[vw](ctx, p, x, y, f); ctx.translate(0, RISE); }
    ctx.translate(0, -f.ride);
  }
  // ── As they fall ─────────────────────────────────────────────────────────────────────────────────────
  // The horse on its side along the ground: the rump and the shoulder rounded, the lit flank up, the saddle cloth on it,
  // the neck and head out flat ahead, the legs stretched from the belly ('dead0') or folded under it ('dead1'); its rider
  // thrown clear beyond it, on his back.
  const LYING = [[1, -6, 3], [2, -9, 6], [3, -10, 7], [4, -11, 8], [5, -11, 8], [6, -11, 8], [7, -10, 7], [8, -9, 6], [9, -7, 4]];
  function fallen(ctx, fac, x, y, v) {
    const look = v && v.look && UNIT_LOOKS[v.look]; fac = _facOf(fac, look);
    const p = fac.pal, coat = (look && look.horse) || _kitFor(fac).horse, list = _partsFor(fac, 'cav', v), L = _legCols(p, fac, list);
    const mane = sh(coat, -0.45), lit = sh(coat, 0.18), belly = sh(coat, -0.22), far = sh(coat, -0.42), fold = !!(v && v.frame === 'dead1'), bard = barded(list), top = list.includes('armour_scale_cav') ? p.armor : list.includes('armour_linen') ? LINEN : p.tunic;
    // the rider: his legs, his body, an arm flung out, his head; his helmet off beside him
    const rx = fold ? x + 1 : x - 9, d = fold ? 1 : -1, R = (a, r, w, h, c) => px(ctx, d > 0 ? rx + a : rx - a - w + 1, y + r, w, h, c);
    R(-9, -1, 5, 1, L.c); R(-9, 0, 5, 1, L.d); R(-11, -1, 2, 2, p.leather);
    R(-4, -2, 3, 3, p.tunic); R(-1, -2, 5, 3, top); R(-1, -2, 5, 1, sh(top, 0.15)); R(-1, 0, 5, 1, sh(top, -0.18)); R(-1, -2, 1, 3, p.accent);
    R(3, -4, 1, 2, p.skin); R(4, -5, 1, 1, p.skin); R(5, -2, 3, 3, p.skin); R(8, -2, 1, 3, _hair(p)); R(7, -1, 1, 1, EYE); R(10, -1, 3, 2, p.helm); R(10, -1, 3, 1, sh(p.helm, 0.2));
    const leg = (o, dx, c) => { for (let k = 0; k < 2; k++) pxSeg(ctx, x + o + k, y + 8, x + o + dx + k, y + 10, c); px(ctx, x + o + dx + (dx < 0 ? -1 : 1), y + 11, 2, 1, _HOOF); px(ctx, x + o + dx, y + 11, 1, 1, _HOOF); };
    if (fold) { leg(-6, 1, far); leg(3, -1, far); } else { leg(-6, -4, far); leg(5, 5, far); }
    px(ctx, x - 13, y + 5, 2, 1, mane); px(ctx, x - 15, y + 6, 4, 2, mane); px(ctx, x - 17, y + 8, 4, 1, mane); px(ctx, x - 14, y + 6, 2, 1, sh(coat, -0.3));
    LYING.forEach(([r, a, b]) => { if (bard) _scales(ctx, x, y, r, a, b, r > 6 ? sh(p.armor, -0.2) : p.armor); else px(ctx, x + a, y + r, b - a + 1, 1, r < 3 ? lit : r > 7 ? sh(coat, -0.3) : r > 6 ? belly : coat); });
    if (!bard) px(ctx, x - 10, y + 3, 3, 1, lit);
    px(ctx, x - 5, y + 1, 7, 5, p.cloak); px(ctx, x - 5, y + 1, 7, 1, sh(p.cloak, 0.2)); px(ctx, x - 5, y + 6, 7, 1, _tierOf(v) > 2 ? GOLD : p.accent);
    // the neck and the head flat on the ground
    px(ctx, x + 7, y + 3, 3, 5, coat); px(ctx, x + 9, y + 5, 3, 4, coat); px(ctx, x + 11, y + 6, 4, 4, coat); px(ctx, x + 15, y + 7, 2, 3, coat); px(ctx, x + 17, y + 8, 1, 2, sh(coat, -0.3)); px(ctx, x + 11, y + 9, 5, 1, belly);
    if (bard) { for (let r = 3; r < 8; r++) _scales(ctx, x, y, r, 7 + (r > 4 ? 2 : 0), r > 4 ? 12 : 9, p.armor); px(ctx, x + 12, y + 6, 4, 1, sh(p.armor, 0.3)); px(ctx, x + 12, y + 7, 4, 2, sh(p.armor, 0.12)); }
    px(ctx, x + 6, y + 2, 3, 1, mane); px(ctx, x + 8, y + 3, 2, 1, mane); px(ctx, x + 10, y + 4, 2, 1, mane); px(ctx, x + 12, y + 5, 1, 1, mane); px(ctx, x + 13, y + 7, 1, 1, _HOOF); px(ctx, x + 15, y + 7, 1, 2, p.leather);
    if (fold) { leg(-9, 2, belly); leg(5, -2, belly); } else { leg(-9, -5, belly); leg(3, 5, belly); }
  }

  /** What a frame's horse does to a view's pose (unit-sprites-views.js pose): its rise. */
  function viewPose(frame) { const s = _S[frame]; return s ? { ride: s.ride } : null; }

  II.spriteHorse = Object.assign(II.spriteHorse || {}, { side, view, fallen, FLEE4: ['flee0', 'flee0b', 'flee1', 'flee1b'], viewPose, stateOf, eight, WALK8, GAL8: eight('gal'), GC8: eight('cv_gc'), RISE, kit: { helm: _helm, wide, HEAD, WPN, SHIELDS, barded, facOf: _facOf, scales: _scales, aventail: _aventail, legCols: _legCols, cloakOf: _cloakOf, dark: _dark } });
})();

;
// js/unit-sprites-beasts.js
/* ============================================================================
 * unit-sprites-beasts.js — the war elephant grown (II.spriteBeasts; docs/features/unit-sprites-v2.md, "The specials").
 *
 * An African war elephant half as tall again as a horseman: a high shoulder and rump with the back's dip between them,
 * four pillars of legs, the great fan of an ear, tusks, and a trunk that is never still. A mahout of the grown foot's size
 * rides its neck. Its tier shows as the men's does: at I a cloth and a girth; at II a fringed one, a frontlet on its brow
 * and bronze on its tusks; at III a gilded housing to its knees, a plume, scale on its breast and its mahout helmeted.
 *
 * Every frame is a state (_state): where its feet are (worked out by a gait, as the horses': unit-sprites-horse.js), the
 * head's place, how far the ears stand out, the way the trunk hangs (TRUNKS, a curve that it is drawn along), the tail.
 * The side, the front and the back paint the same state. Its frames, chosen by battle-rts-dress.js (_beastFrame):
 *   e_i0–3 standing: the weight shifted, ears and trunk swung;  hw0–3b the walk;  gal0–3b the charge: ears wide, head up,
 *   trunk tucked;  e_g0–5 its fight: the head down, the lunge, the toss, the trunk brought down, the stamp;
 *   e_t0–1 trumpeting;  e_a0–7 amok, its mahout thrown;  cv_rear at the spears;  hit;  dead0 on its side, dead1 sunk on
 *   its knees.
 *
 * And the hired camel: its body here, its rider the horseman's (unit-sprites-horse.js).
 *
 * Used when UnitSprites.v2 is on (drawElephant, drawCamel, their fallen and the views' bodies hand over to it).
 * Load order: after unit-sprites-parts-beasts.js, unit-sprites-views-cav.js and unit-sprites-horse.js.
 * ==========================================================================*/
(function () {
  'use strict';

  const sh = (c, k) => lighten(c, k), R = Math.round;
  const E = { line: '#26211e', deep: '#3b342f', dark: '#4b433c', shade: '#61574e', base: '#7a6f64', lit: '#93877a', hi: '#aa9e8f', ear: '#6b6056', earIn: '#54483f', nail: '#d8cebb', tusk: '#f2ead4', tuskSh: '#c2b594', eye: '#140c06' };
  const BRONZE = '#b98a3c', ROPE = '#5a3a18';
  GROW.elephant = { T: 0, B: 0, top: 26, side: 12 };    // (only the raster's margins: its mahout and its trunk raised, the trunk thrown out)
  const OX = -4;                              // the cell's middle to the body's: its head and tusks go far ahead

  // ── The states ───────────────────────────────────────────────────────────────────────────────────────
  // The trunk from its root: points along it, in px, forward and down.
  const TRUNKS = {
    rest: [[0, 0], [1, 5], [1, 10], [0, 14], [2, 18], [4, 17]],
    tuck: [[0, 0], [3, 5], [4, 10], [2, 14], [-2, 13]],
    raise: [[0, 0], [4, 1], [8, -3], [8, -9], [5, -13], [6, -17]],
    reach: [[0, 0], [3, 6], [7, 11], [12, 12], [15, 9]],
    high: [[0, 0], [5, 1], [10, -2], [12, -8], [9, -12]],
    slap: [[0, 0], [5, 3], [9, 8], [11, 14], [10, 18]],
    whip: [[0, 0], [2, 6], [6, 10], [10, 8], [13, 3]],
  };
  // The gaits: each leg [near hind, far hind, far fore, near fore] in its own time; three feet down at a walk, never all
  // off the ground.
  const GAIT = {
    walk: { at: [0, 0.5, 0.75, 0.25], duty: 0.62, reach: 5.6, lift: 2.8 },
    run: { at: [0, 0.5, 0.7, 0.2], duty: 0.5, reach: 7, lift: 4 },
  };
  function _legs(G, ph) {
    return G.at.map(at => {
      const u = ((ph - at) % 1 + 1) % 1;
      if (u < G.duty) return [G.reach - 2 * G.reach * u / G.duty, 0];
      const s = (u - G.duty) / (1 - G.duty), e = s * s * (3 - 2 * s);
      return [-G.reach + 2 * G.reach * e, G.lift * Math.sin(Math.PI * s)];
    });
  }
  const STILL = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const state = o => Object.assign({ legs: STILL, ride: 0, hx: 0, hy: 0, ear: 0, trunk: 'rest', sway: 0, tail: 0, tusk: 0, man: 'sit', ph: 0, turn: 0 }, o);
  const _state = {}, eight = (n, i) => n + (i >> 1) + (i & 1 ? 'b' : '');
  for (let i = 0; i < 8; i++) {
    const ph = i / 8, w = Math.sin(2 * Math.PI * ph), w2 = Math.sin(4 * Math.PI * ph);
    _state[eight('hw', i)] = state({ legs: _legs(GAIT.walk, ph), ride: w2 > 0.5 ? -1 : 0, hy: w2 < -0.5 ? 1 : 0, sway: 2.6 * Math.sin(2 * Math.PI * (ph - 0.15)), ear: w > 0.6 ? 1 : 0, tail: w, ph, turn: w });
    _state[eight('gal', i)] = state({ legs: _legs(GAIT.run, ph), ride: w2 > 0.2 ? -2 : w2 > -0.6 ? -1 : 0, hx: 1, hy: -2 + (w2 < -0.2 ? 1 : 0), trunk: 'tuck', sway: 1.6 * w, ear: 2, tail: 2, tusk: 1, man: 'on', ph, turn: w });
    _state['e_a' + i] = state({ legs: _legs(GAIT.run, ph), ride: w2 > 0.2 ? -2 : w2 > -0.6 ? -1 : 0, hx: i & 1 ? 1 : 0, hy: [-3, -4, -3, 0, 2, 3, 1, -1][i], trunk: ['raise', 'raise', 'high', 'whip', 'slap', 'slap', 'whip', 'high'][i], sway: 2 * w, ear: i & 2 ? 0 : 2, tail: 2, tusk: 1, man: 'gone', ph, turn: w * 1.6 });
  }
  for (let i = 0; i < 4; i++) _state['e_i' + i] = state({ hy: i === 1 ? 1 : 0, sway: [0, 2.6, 0, -2.6][i], ear: [0, 1, 2, 1][i], tail: [0, 1, 0, -1][i], ph: i / 4, turn: [0, 0.6, 0, -0.6][i] });
  _state.stand = _state.e_i0;
  // Its fight: gathered, the lunge low, the tusks brought up through them, the trunk high, brought down, the fore foot
  // stamped.
  _state.e_g0 = state({ hx: -1, hy: 3, trunk: 'tuck', ear: 1, tusk: -1, legs: [[-1, 0], [0, 0], [0, 0], [1, 0]], turn: -0.5 });
  _state.e_g1 = state({ hx: 3, hy: 7, trunk: 'reach', ear: 2, tusk: 0, man: 'on', legs: [[-2, 0], [-1, 0], [2, 0], [3, 0]], turn: 0 });
  _state.e_g2 = state({ hx: 3, hy: 0, trunk: 'high', ear: 2, tusk: 2, man: 'on', legs: [[-2, 0], [-1, 0], [2, 0], [3, 0]], turn: 1 });
  _state.e_g3 = state({ hx: 2, hy: -4, ride: -1, trunk: 'raise', ear: 2, tusk: 3, man: 'on', legs: [[-2, 0], [-1, 0], [1, 0], [4, 6]], turn: 1 });
  _state.e_g4 = state({ hx: 3, hy: 2, trunk: 'slap', ear: 1, tusk: 0, man: 'on', legs: [[-2, 0], [-1, 0], [1, 0], [4, 0]], turn: -1 });
  _state.e_g5 = state({ hx: 1, hy: 1, trunk: 'rest', sway: 3, ear: 0, legs: [[-1, 0], [0, 0], [0, 0], [2, 0]], turn: 0 });
  _state.e_t0 = state({ hy: -4, trunk: 'raise', ear: 2, tusk: 3, tail: 2, man: 'on', legs: [[0, 0], [0, 0], [0, 0], [3, 4]] });
  _state.e_t1 = state({ hy: -5, hx: 1, trunk: 'raise', sway: 2, ear: 1, tusk: 3, tail: 2, man: 'on', legs: [[0, 0], [0, 0], [0, 0], [3, 5]] });
  _state.cv_rear = state({ hy: -4, trunk: 'raise', ear: 2, tusk: 3, tail: 2, legs: [[0, 0], [0, 0], [4, 5], [5, 7]] });
  _state.hit = state({ hx: -2, hy: 3, trunk: 'tuck', sway: -2, ear: 2, tail: 1, legs: [[1, 0], [1, 0], [0, 0], [0, 0]], turn: -1.5 });
  _state.atk0 = _state.e_g3; _state.atk1 = _state.e_g1;
  const FLEE = ['flee0', 'flee0b', 'flee1', 'flee1b'];
  FLEE.forEach((f, i) => { _state[f] = _state['e_a' + i * 2]; });
  const stateOf = v => _state[(v && v.frame) || 'stand'] || _state.stand;
  const W8 = [0, 1, 2, 3, 4, 5, 6, 7].map(i => eight('hw', i)), R8 = W8.map(f => f.replace('hw', 'gal'));
  const FRAME = { IDLE: ['e_i0', 'e_i1', 'e_i2', 'e_i3'], GORE: ['e_g0', 'e_g1', 'e_g2', 'e_g3', 'e_g4', 'e_g5'], CALL: ['e_t0', 'e_t1'], AMOK: [0, 1, 2, 3, 4, 5, 6, 7].map(i => 'e_a' + i), WALK: W8, RUN: R8 };
  const EXTRA = [].concat(FRAME.IDLE, FRAME.GORE, FRAME.CALL, FRAME.AMOK, W8, R8.filter(f => /b$/.test(f)), ['cv_rear']);
  EXTRA.forEach(f => { if (!POSES[f]) POSES[f] = {}; });

  // ── The pieces ───────────────────────────────────────────────────────────────────────────────────────
  const spans = (ctx, x, y, rows, col) => rows.forEach(([r, a, b]) => px(ctx, x + a, y + r, b - a + 1, 1, typeof col === 'function' ? col(r) : col));
  // A curve through points (a Catmull–Rom), as places along it a px apart or less.
  function _along(P, n) {
    const out = [];
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
      for (let k = 0; k < n; k++) {
        const t = k / n, q = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
        out.push([q(0), q(1), (i + t) / (P.length - 1)]);
      }
    }
    out.push([P[P.length - 1][0], P[P.length - 1][1], 1]);
    return out;
  }
  // The trunk from (x, y): thick at its root, a finger's breadth at its tip, lit on its near side, ringed.
  function _trunk(ctx, x, y, P, w0, w1) {
    const L = _along(P, 9), w = t => Math.max(w1, R(w0 + (w1 - w0) * t));
    L.forEach(([a, b, t]) => { const k = w(t); px(ctx, R(x + a - k / 2), R(y + b - k / 2), k, k, E.shade); });
    L.forEach(([a, b, t]) => { const k = w(t); if (k > 1) px(ctx, R(x + a - k / 2), R(y + b - k / 2), k - 1, k - 1, E.base); });
    L.forEach(([a, b, t]) => { const k = w(t); if (k > 2) px(ctx, R(x + a - k / 2), R(y + b - k / 2), 1, 1, E.lit); });
    L.forEach(([a, b, t], i) => { const k = w(t); if (i % 5 === 3 && k > 2) px(ctx, R(x + a - k / 2) + 1, R(y + b), k - 1, 1, E.shade); });
    const e = L[L.length - 1]; px(ctx, R(x + e[0]), R(y + e[1]), 1, 1, E.dark);
  }
  const _trunkOf = (st, dir) => TRUNKS[st.trunk].map(([a, b], i, P) => [a * (dir || 1) + st.sway * Math.pow(i / (P.length - 1), 1.4), b]);

  // A leg from the side, its hip at (x, y): a pillar bending at the knee, the foot broad, its nails before.
  function _leg(ctx, x, top, G, foot, w, col) {
    const dx = foot[0], up = foot[1], H = G - top, kn = up > 0 ? Math.min(3, up * 0.8) : 0, lit = sh(col, 0.13), dk = sh(col, -0.17);
    for (let r = 0; r < H - R(up); r++) {
      const t = r / (H - 1), c = t < 0.5 ? dx * t * 0.7 + kn * t * 2 : dx * (0.35 + (t - 0.5) * 1.3) + kn * (1 - t) * 2, a = R(x + c), wide = r > H - R(up) - 4 ? w + 1 : t > 0.35 && t < 0.62 ? w - 1 : w;
      px(ctx, a, top + r, wide, 1, col); px(ctx, a, top + r, 1, 1, lit); px(ctx, a + wide - 2, top + r, 2, 1, dk);
      if (r === R(H * 0.5) || r === R(H * 0.5) + 2) px(ctx, a + 1, top + r, wide - 3, 1, dk);
    }
    const a = R(x + dx), b = G - R(up) - 1;
    px(ctx, a, b, w + 1, 1, sh(col, -0.3));
    [w - 0, w - 2, w - 4].forEach(k => px(ctx, a + k, b - 1, 1, 2, k === w ? E.nail : sh(E.nail, -0.14)));
  }
  // A mahout, his seat at (x, y): his body, his head, the goad in his hand; from the side, the front or behind.
  function _mahout(ctx, p, x, y, view, tier, act, sway) {
    const s = sway || 0, X = x + s, skin = p.skin, sk = sh(skin, -0.16), t = p.tunic, two = view !== 'side', a = two ? -3 : -2, w = two ? 7 : 6;
    if (tier > 2 && view !== 'front') { const c = p.cloak; for (let i = 0; i < 9; i++) px(ctx, X + (view === 'side' ? -3 - (i >> 2) : -3), y - 8 + i, view === 'side' ? 3 : 7, 1, i === 8 ? GOLD : i & 1 && view === 'side' ? c : sh(c, view === 'back' && i < 2 ? 0.12 : 0)); }
    if (!(tier > 2 && view === 'back')) {
      px(ctx, X + a, y - 7, w, 7, t); px(ctx, X + a, y - 7, w, 1, sh(t, 0.2)); px(ctx, X + a + w - 1, y - 6, 1, 6, sh(t, -0.18)); px(ctx, X + a, y - 2, w, 1, tier > 2 ? GOLD : ROPE);
      if (tier > 1) for (let r = -6; r < -2; r++) for (let c = r & 1; c < w - 1; c += 2) px(ctx, X + a + c, y + r, 1, 1, sh(p.armor, 0.1));
    }
    // (the head)
    const h = X + (two ? -2 : -1);
    px(ctx, h + 1, y - 8, 3, 1, sk); px(ctx, h, y - 13, 5, 5, skin);
    if (view === 'back') px(ctx, h, y - 13, 5, 4, _hair(p)); else { px(ctx, h, y - 13, 5, 1, _hair(p)); px(ctx, h + 3, y - 11, 1, 1, EYE); if (view === 'front') px(ctx, h + 1, y - 11, 1, 1, EYE); else { px(ctx, h, y - 12, 1, 3, _hair(p)); px(ctx, h + 4, y - 9, 1, 1, sk); } }
    if (tier === 1) { px(ctx, h, y - 12, 5, 1, p.accent); }                                                  // (a band round his hair)
    else { px(ctx, h, y - 15, 5, 1, p.helm); px(ctx, h - 1, y - 14, 7, 2, p.helm); px(ctx, h + 1, y - 15, 2, 1, sh(p.helm, 0.3)); px(ctx, h - 1, y - 12, 7, 1, tier > 2 ? GOLD : sh(p.helm, -0.25)); if (view === 'back') px(ctx, h, y - 11, 5, 1, sh(p.helm, -0.3)); }
    if (tier > 2) { const c = p.crestColor || p.cloak; if (view === 'side') { px(ctx, h - 1, y - 17, 6, 2, c); px(ctx, h - 2, y - 16, 1, 4, c); px(ctx, h, y - 17, 4, 1, sh(c, 0.25)); } else { px(ctx, h + 1, y - 18, 3, 3, c); px(ctx, h + 1, y - 18, 1, 3, sh(c, 0.25)); } }
    // (his arm and the goad: across his knees, or raised and urging it on)
    const d = view === 'back' ? 1 : view === 'front' ? -1 : 1, ax = view === 'side' ? X + 2 : X + d * 4 - (d < 0 ? 0 : 0);
    if (act === 'on') { pxSeg(ctx, ax, y - 6, ax + d * 2, y - 9, skin); pxSeg(ctx, ax + d * 2, y - 9, ax + d * 5, y - 14, '#7a5426'); px(ctx, ax + d * 5, y - 15, 1, 1, '#e8e8e0'); px(ctx, ax + d * 6, y - 14, 1, 1, '#c0c0bc'); }
    else { pxSeg(ctx, ax, y - 5, ax + d * 2, y - 4, skin); pxSeg(ctx, ax + d, y - 3, ax + d * 4, y - 9, '#7a5426'); px(ctx, ax + d * 4, y - 10, 1, 1, '#e8e8e0'); px(ctx, ax + d * 5, y - 9, 1, 1, '#c0c0bc'); }
  }
  const _scaleAt = (ctx, x, y, col, c, r) => { const k = (c + 60 + (r & 1) * 2) & 3; px(ctx, x, y, 1, 1, k === 1 ? sh(col, 0.3) : k === 3 ? sh(col, -0.26) : col); };

  // ── From the side ────────────────────────────────────────────────────────────────────────────────────
  // The body, row by row: its first and last column; two rises, the rump and the shoulder, over the back's dip.
  const BODY = [[-29, -20, 12], [-28, -21, 13], [-27, -22, 13], [-26, -22, 14], [-25, -22, 14], [-24, -22, 14], [-23, -22, 14], [-22, -22, 14], [-21, -22, 14], [-20, -21, 14],
    [-19, -21, 13], [-18, -20, 13], [-17, -19, 12], [-16, -17, 11], [-15, -14, 9], [-14, -11, 6]];
  const SKULL = [[-10, 2, 6], [-9, 0, 8], [-8, -1, 9], [-7, -2, 10], [-6, -2, 10], [-5, -2, 11], [-4, -2, 11], [-3, -2, 11], [-2, -2, 11], [-1, -1, 11], [0, 0, 11], [1, 1, 11], [2, 2, 10], [3, 3, 8], [4, 3, 6]];
  const EARS = [   // laid back along the neck, half out, wide
    [[-9, -4, 1], [-8, -6, 2], [-7, -7, 2], [-6, -8, 2], [-5, -8, 2], [-4, -8, 2], [-3, -8, 2], [-2, -8, 2], [-1, -8, 2], [0, -8, 1], [1, -8, 1], [2, -7, 1], [3, -7, 0], [4, -6, 0], [5, -6, -1], [6, -5, -2], [7, -5, -3]],
    [[-10, -3, 2], [-9, -5, 2], [-8, -6, 3], [-7, -7, 3], [-6, -7, 3], [-5, -7, 3], [-4, -7, 3], [-3, -7, 2], [-2, -7, 2], [-1, -7, 2], [0, -7, 1], [1, -7, 1], [2, -6, 1], [3, -6, 0], [4, -5, 0], [5, -5, -1], [6, -4, -2]],
    [[-13, -6, 0], [-12, -8, 2], [-11, -10, 3], [-10, -11, 3], [-9, -11, 3], [-8, -11, 3], [-7, -11, 3], [-6, -11, 3], [-5, -11, 2], [-4, -10, 2], [-3, -10, 2], [-2, -9, 1], [-1, -9, 1], [0, -8, 0], [1, -7, 0], [2, -6, -1], [3, -5, -2]],
  ];
  function side(ctx, fac, x0, G, v) {
    const p = fac.pal, st = stateOf(v), t = _tierOf(v), x = x0 + OX, L = st.legs, y = G + st.ride, hem = t > 2 ? GOLD : p.accent;
    const hx = x + 15 + st.hx, hy = y - 23 + st.hy;
    // the tail behind, the far legs, the far tusk and ear's edge
    const T = st.tail > 1.5 ? [[-22, -26], [-25, -26], [-28, -24], [-29, -21]] : [[-22, -26], [-24, -21], [-24 - st.tail, -16], [-24 - st.tail * 2, -12]];
    for (let i = 0; i < 3; i++) pxSeg(ctx, R(x + T[i][0]), y + T[i][1], R(x + T[i + 1][0]), y + T[i + 1][1], E.dark);
    px(ctx, R(x + T[3][0]) - 1, y + T[3][1], 2, 3, E.line);
    _leg(ctx, x - 12, y - 16, G, L[1], 6, E.dark); _leg(ctx, x + 3, y - 16, G, L[2], 6, E.dark);
    pxSeg(ctx, hx + 9, hy + 3, hx + 13, hy + 3 - st.tusk, E.tuskSh); px(ctx, hx + 14, hy + 2 - st.tusk, 1, 1, E.tuskSh);
    // the body: its back and rump in the light, its flank, the belly in shade
    spans(ctx, x, y, [[-31, -17, -9], [-30, -19, -6], [-31, 2, 9], [-30, 0, 11]], E.lit);
    spans(ctx, x, y, BODY, r => (r >= -15 ? E.dark : r >= -17 ? E.shade : E.base));
    px(ctx, x - 16, y - 31, 6, 1, E.hi); px(ctx, x + 3, y - 31, 5, 1, E.hi); px(ctx, x - 20, y - 29, 3, 1, E.lit); px(ctx, x - 21, y - 28, 2, 2, E.lit); px(ctx, x - 22, y - 26, 1, 5, E.lit);
    [[-19, -23, 3], [-16, -20, 4], [-8, -19, 4], [-3, -17, 3], [-20, -18, 3], [5, -18, 4]].forEach(([a, r, w]) => px(ctx, x + a, y + r, w, 1, E.shade));
    px(ctx, x - 12, y - 24, 1, 6, E.shade); px(ctx, x - 13, y - 18, 1, 3, E.shade);                       // the haunch's fold
    // the near legs, out of the haunch and the shoulder
    _leg(ctx, x - 20, y - 17, G, L[0], 7, E.base); _leg(ctx, x + 5, y - 17, G, L[3], 7, E.base);
    // its housing: a cloth over its back, longer and richer by its tier, and what holds it
    const low = t > 2 ? -13 : t > 1 ? -18 : -21, a0 = t > 2 ? -16 : t > 1 ? -14 : -12, w = t > 2 ? 21 : t > 1 ? 18 : 15, c = p.cloak, cl = sh(c, 0.18), f = R(st.sway / 3);
    px(ctx, x - 6, y + low, 1, -14 - low, ROPE); px(ctx, x - 3, y + low, 1, -14 - low, ROPE);
    pxSeg(ctx, x + a0, y - 27, x - 22, y - 24, ROPE);
    for (let r = -31; r <= low; r++) { const o = r > low - 4 ? f : 0; px(ctx, x + a0 + o, y + r, w, 1, r < -29 ? cl : c); if (r > -30) { px(ctx, x + a0 + o, y + r, 1, 1, hem); px(ctx, x + a0 + w - 1 + o, y + r, 1, 1, sh(hem, -0.2)); } }
    [3, 7, 12, 16].forEach(k => { if (k < w - 2) px(ctx, x + a0 + k, y - 28, 1, low + 27, sh(c, -0.16)); });
    px(ctx, x + a0 + f, y + low, w, 1, hem);
    if (t > 1) { px(ctx, x + a0 + f, y + low - 2, w, 1, sh(hem, t > 2 ? -0.15 : -0.25)); for (let i = 0; i < w; i += 2) px(ctx, x + a0 + i + f, y + low + 1, 1, t > 2 ? 2 : 1, hem); }
    if (t > 2) { const m = x + a0 + 10; pxOval(ctx, m - 4, y - 26, 8, 8, GOLD); pxOval(ctx, m - 3, y - 25, 6, 6, p.tunic); px(ctx, m - 1, y - 23, 2, 2, GOLD); }
    // his leg behind the ear; the skull, the brow, the cheek
    const mx = x + 9 + R(st.hx / 2), my = y - 31 + Math.min(0, R(st.hy / 2));
    spans(ctx, hx, hy, SKULL, r => (r <= -8 ? E.lit : r >= 2 ? E.shade : E.base));
    px(ctx, hx + 3, hy - 10, 3, 1, E.hi); px(ctx, hx + 9, hy - 6, 1, 4, E.lit); px(ctx, hx + 5, hy - 2, 4, 1, E.shade); px(ctx, hx + 6, hy + 1, 3, 1, E.shade);
    // the trunk, the near tusk over it, the mouth
    _trunk(ctx, hx + 9, hy + 1, _trunkOf(st), 6, 2);
    px(ctx, hx + 4, hy + 4, 4, 1, E.deep);
    const tk = st.tusk, tx = hx + 7, ty = hy + 4, TK = [[0, 0], [3, 1], [6, 1 - tk * 0.6], [9, -1 - tk * 1.4]];
    _along(TK, 5).forEach(([a, b, k]) => { px(ctx, R(tx + a), R(ty + b), 1, k < 0.6 ? 2 : 1, E.tusk); if (k < 0.6) px(ctx, R(tx + a), R(ty + b) + 1, 1, 1, E.tuskSh); });
    if (t > 1) { px(ctx, tx + 2, ty, 1, 3, t > 2 ? GOLD : BRONZE); if (t > 2) { px(ctx, tx + 4, ty, 1, 3, GOLD); const e = TK[3]; px(ctx, R(tx + e[0]), R(ty + e[1]), 1, 1, GOLD); } }
    // the eye under its brow; the frontlet on it
    px(ctx, hx + 5, hy - 3, 3, 1, E.dark); px(ctx, hx + 6, hy - 2, 1, 1, E.eye); px(ctx, hx + 7, hy - 2, 1, 1, E.lit);
    if (t > 1) {
      const m = t > 2 ? GOLD : BRONZE;
      spans(ctx, hx, hy, [[-10, 3, 6], [-9, 4, 8], [-8, 5, 9], [-7, 6, 10], [-6, 7, 10], [-5, 8, 11]], t > 2 ? sh(p.armor, 0.05) : c);
      px(ctx, hx + 8, hy - 8, 1, 1, m); px(ctx, hx + 10, hy - 6, 1, 1, m); px(ctx, hx + 11, hy - 4, 1, 1, m); pxSeg(ctx, hx + 3, hy - 9, hx + 7, hy - 5, m);
      if (t > 2) { const k = p.crestColor || p.cloak; px(ctx, hx + 4, hy - 15, 2, 5, k); px(ctx, hx + 3, hy - 14, 1, 3, sh(k, 0.25)); px(ctx, hx + 6, hy - 14, 1, 2, sh(k, -0.2)); }
    }
    // scale on its breast at III, the bells round its neck at II
    if (t > 2) for (let r = -21; r < -14; r++) for (let q = 8; q < 14; q++) if (r < -17 || q < 12) _scaleAt(ctx, x + q, y + r, p.armor, q, r);
    if (st.man !== 'gone') { px(ctx, mx, my - 1, 3, 6, p.skin); px(ctx, mx + 2, my - 1, 1, 6, sh(p.skin, -0.16)); px(ctx, mx - 1, my - 2, 4, 2, p.tunic); }
    // the ear: a fan of hide veined and ragged at its edge, thrown back or out
    const ES = EARS[R(st.ear)], out = st.ear > 1.5;
    spans(ctx, hx, hy, ES, E.ear);
    ES.forEach(([r, a, b], i) => { px(ctx, hx + a, hy + r, 1, 1, out ? E.lit : E.shade); px(ctx, hx + b, hy + r, 1, 1, E.lit); if (i && a > ES[i - 1][1]) px(ctx, hx + a, hy + r, 1, 1, E.dark); if (i > 2 && i < ES.length - 3) px(ctx, hx + a + 2 + (i % 3), hy + r, 1, 1, E.earIn); });
    { const r = ES[0]; px(ctx, hx + r[1], hy + r[0], r[2] - r[1] + 1, 1, E.lit); const e = ES[ES.length - 1]; px(ctx, hx + e[1], hy + e[0] + 1, e[2] - e[1] + 1, 1, E.deep); px(ctx, hx + ES[6][2] - 3, hy + ES[6][0], 1, 6, E.earIn); }
    if (t > 1) { px(ctx, hx - 1, hy + 8, 2, 2, t > 2 ? GOLD : BRONZE); px(ctx, hx, hy + 6, 1, 2, ROPE); }
    if (st.man !== 'gone') _mahout(ctx, p, mx, my, 'side', t, st.man, st.man === 'on' ? 1 : 0);
  }

  // ── From the front and from behind ───────────────────────────────────────────────────────────────────
  function _pillar(ctx, x, top, G, w, col, foot, nails) {
    const up = R(foot[1]), b = G - up, lit = sh(col, 0.13), dk = sh(col, -0.17);
    px(ctx, x, top, w, b - top, col); px(ctx, x, top, 1, b - top, lit); px(ctx, x + w - 2, top, 2, b - top, dk);
    px(ctx, x + 1, b - 7, w - 3, 1, dk); px(ctx, x + 1, b - 9, w - 3, 1, dk);
    px(ctx, x - 1, b - 3, w + 2, 3, col); px(ctx, x - 1, b - 3, 1, 3, lit); px(ctx, x + w - 1, b - 3, 2, 3, dk); px(ctx, x - 1, b - 1, w + 2, 1, sh(col, -0.3));
    if (nails) for (let i = 0; i < w; i += 2) px(ctx, x + i, b - 2, 1, 2, i > w - 3 ? sh(E.nail, -0.2) : E.nail);
    else if (up > 1) px(ctx, x, b - 1, w, 1, E.ear);                                                        // (the sole)
  }
  const both = (ctx, x, y, rows, col) => rows.forEach(([r, h]) => px(ctx, x - h, y + r, h * 2 + 1, 1, typeof col === 'function' ? col(r) : col));
  const BARREL = [[-31, 6], [-30, 9], [-29, 11], [-28, 12], [-27, 13], [-26, 13], [-25, 14], [-24, 14], [-23, 14], [-22, 14], [-21, 14], [-20, 14], [-19, 14], [-18, 13], [-17, 13], [-16, 12], [-15, 11], [-14, 9]];
  const FACE = [[-12, 3], [-11, 5], [-10, 6], [-9, 7], [-8, 7], [-7, 7], [-6, 7], [-5, 7], [-4, 7], [-3, 7], [-2, 6], [-1, 6], [0, 5], [1, 5], [2, 4], [3, 3]];
  // An ear from the front, out from the skull: [row, inner, outer].
  const FAN = [
    [[-9, 6, 10], [-8, 6, 12], [-7, 6, 13], [-6, 6, 14], [-5, 6, 14], [-4, 6, 14], [-3, 6, 14], [-2, 6, 14], [-1, 6, 13], [0, 6, 13], [1, 6, 12], [2, 6, 12], [3, 7, 11], [4, 7, 11], [5, 8, 10], [6, 8, 9]],
    [[-10, 6, 12], [-9, 6, 15], [-8, 6, 16], [-7, 6, 17], [-6, 6, 17], [-5, 6, 17], [-4, 6, 17], [-3, 6, 17], [-2, 6, 16], [-1, 6, 16], [0, 6, 15], [1, 6, 15], [2, 6, 14], [3, 7, 13], [4, 7, 12], [5, 8, 11], [6, 9, 10]],
    [[-13, 8, 14], [-12, 6, 17], [-11, 6, 19], [-10, 6, 20], [-9, 6, 21], [-8, 6, 21], [-7, 6, 21], [-6, 6, 21], [-5, 6, 21], [-4, 6, 20], [-3, 6, 20], [-2, 6, 19], [-1, 6, 18], [0, 6, 17], [1, 6, 16], [2, 6, 14], [3, 7, 12], [4, 8, 10]],
  ];
  const FTRUNK = {
    rest: [[0, 0], [0, 5], [0, 10], [0, 15], [1, 19]], tuck: [[0, 0], [1, 4], [2, 8], [0, 11], [-2, 9]], raise: [[0, 0], [3, -2], [4, -8], [2, -14], [3, -19]], reach: [[0, 0], [0, 6], [-1, 12], [-2, 15]],
    high: [[0, 0], [3, 1], [6, -3], [6, -9], [3, -13]], slap: [[0, 0], [-2, 6], [-4, 12], [-6, 17]], whip: [[0, 0], [3, 5], [7, 8], [10, 5]],
  };
  function _cover(ctx, p, x, y, t, back, sway) {
    const c = p.cloak, hem = t > 2 ? GOLD : p.accent, low = t > 2 ? -13 : t > 1 ? -18 : -21;
    both(ctx, x, y, [[-32, 7], [-31, 10], [-30, 12], [-29, 13]], r => (r < -30 ? sh(c, 0.2) : c));
    for (let r = -28; r <= low; r++) { px(ctx, x - 15, y + r, back ? 31 : 4, 1, c); if (!back) px(ctx, x + 12, y + r, 4, 1, sh(c, -0.18)); else px(ctx, x + 13, y + r, 3, 1, sh(c, -0.18)); }
    const row = (r, col) => { if (back) px(ctx, x - 15, y + r, 31, 1, col); else { px(ctx, x - 15, y + r, 4, 1, col); px(ctx, x + 12, y + r, 4, 1, sh(col, -0.15)); } };
    row(low, hem); if (t > 1) row(low - 2, sh(hem, -0.2));
    if (t > 1) for (let i = -15; i < 16; i += 2) if (back || i < -11 || i > 11) px(ctx, x + i, y + low + 1, 1, t > 2 ? 2 : 1, hem);
    if (back) { [-9, -4, 5, 10].forEach(k => px(ctx, x + k, y - 29, 1, low + 28, sh(c, -0.15))); if (t > 2) { pxOval(ctx, x - 4, y - 27, 9, 8, GOLD); pxOval(ctx, x - 3, y - 26, 7, 6, p.tunic); px(ctx, x, y - 24, 1, 2, GOLD); } }
  }
  // (by: px its head is further round, seen all but square on)
  function view(ctx, fac, x0, G, v, f, by) {
    const p = fac.pal, st = stateOf(v), t = _tierOf(v), back = f.view === 'back', L = st.legs, y = G + st.ride, tw = R(st.turn) + (by || 0), x = x0;
    const fan = (hx, hy, s, dark) => FAN[R(st.ear)].forEach(([r, a, b], i, A) => {
      const l = s < 0 ? hx - b : hx + a, w = b - a + 1;
      px(ctx, l, hy + r, w, 1, dark ? sh(E.ear, s < 0 ? 0.04 : -0.12) : s < 0 ? E.ear : sh(E.ear, -0.06));
      px(ctx, s < 0 ? l : l + w - 1, hy + r, 1, 1, s < 0 ? E.lit : E.shade);
      if (!i) px(ctx, l, hy + r, w, 1, E.lit);
      if (!dark && i > 2 && i < A.length - 3) px(ctx, hx + s * (a + 3 + (i % 4)), hy + r, 1, 1, E.earIn);
      if (i === A.length - 1) px(ctx, l, hy + r + 1, w, 1, E.deep);
    });
    if (!back) {
      const hx = x + tw, hy = y - 24 + st.hy + (st.hy > 4 ? 1 : 0), far = [L[1], L[0]], near = [L[2], L[3]];
      _pillar(ctx, x - 7, y - 15, G, 6, E.deep, far[0]); _pillar(ctx, x + 2, y - 15, G, 6, E.deep, far[1]);
      both(ctx, x, y, BARREL, r => (r >= -16 ? E.dark : E.shade));
      _cover(ctx, p, x, y, t, false, st.sway);
      _pillar(ctx, x - 12, y - 19, G, 7, E.base, near[0], true); _pillar(ctx, x + 6, y - 19, G, 7, E.base, near[1], true);
      if (t > 2) for (let r = -21; r < -13; r++) for (let q = -10; q < 11; q++) if (Math.abs(q) < 11 - Math.max(0, r + 17) * 2) _scaleAt(ctx, x + q, y + r, p.armor, q, r);
      if (st.man !== 'gone') { const mx = x + R(tw / 2), my = y - 33 + Math.min(0, R(st.hy / 2)); px(ctx, mx - 6, my - 1, 3, 4, p.skin); px(ctx, mx + 4, my - 1, 3, 4, sh(p.skin, -0.12)); _mahout(ctx, p, mx, my, 'front', t, st.man, 0); }
      fan(hx, hy, -1); fan(hx, hy, 1);
      // the skull: two domes, the brow, the hollow over each eye, the cheeks
      both(ctx, hx, hy, FACE, r => (r <= -10 ? E.lit : r >= 1 ? E.shade : E.base));
      px(ctx, hx - 4, hy - 12, 3, 1, E.hi); px(ctx, hx + 2, hy - 12, 2, 1, E.lit); px(ctx, hx, hy - 12, 1, 3, E.base);
      FACE.forEach(([r, h]) => { if (r > -10 && r < 2) { px(ctx, hx - h, hy + r, 1, 1, E.lit); px(ctx, hx + h - 1, hy + r, 2, 1, E.shade); } });
      [-1, 1].forEach(s => { px(ctx, hx + s * 5 - 1, hy - 5, 3, 1, E.dark); px(ctx, hx + s * 5, hy - 4, 1, 1, E.eye); px(ctx, hx + s * 5 - 1, hy - 3, 2, 1, E.shade); });
      if (t > 1) {
        const m = t > 2 ? GOLD : BRONZE, c = t > 2 ? sh(p.armor, 0.05) : p.cloak;
        [[-12, 3], [-11, 4], [-10, 4], [-9, 4], [-8, 3], [-7, 3], [-6, 3], [-5, 2], [-4, 2], [-3, 1]].forEach(([r, h]) => { px(ctx, hx - h, hy + r, h * 2 + 1, 1, c); px(ctx, hx - h, hy + r, 1, 1, m); px(ctx, hx + h, hy + r, 1, 1, sh(m, -0.15)); });
        px(ctx, hx, hy - 9, 1, 1, m); px(ctx, hx, hy - 6, 1, 1, m); px(ctx, hx, hy - 2, 1, 1, m);
      }
      // the tusks out and forward either side, the trunk between them
      const up = st.tusk;
      const tusk = s => _along([[3 * s, 2], [5 * s, 5], [7 * s, 6 - up * 0.6], [8 * s, 3 - up * 1.2]], 5).forEach(([a, b, k]) => { px(ctx, R(hx + a), R(hy + b), k < 0.5 ? 2 : 1, k < 0.6 ? 2 : 1, s < 0 ? E.tusk : sh(E.tusk, -0.08)); if (k < 0.5) px(ctx, R(hx + a), R(hy + b) + 1, 2, 1, E.tuskSh); });
      tusk(-1); tusk(1);
      if (t > 1) [-1, 1].forEach(s => { px(ctx, hx + (s < 0 ? -6 : 5), hy + 4, 2, 2, t > 2 ? GOLD : BRONZE); if (t > 2) px(ctx, hx + 8 * s, R(hy + 3 - up * 1.2), 1, 1, GOLD); });
      px(ctx, hx - 2, hy - 1, 5, 3, E.base); px(ctx, hx - 2, hy - 1, 1, 3, E.lit); px(ctx, hx + 2, hy - 1, 1, 3, E.shade);
      _trunk(ctx, hx + 0.5, hy + 1, FTRUNK[st.trunk].map(([a, b], i, P) => [a + st.sway * Math.pow(i / (P.length - 1), 1.4), b]), 5, 2);
      if (t > 2) { const k = p.crestColor || p.cloak; if (st.trunk !== 'raise') { px(ctx, hx - 1, hy - 17, 3, 5, k); px(ctx, hx - 1, hy - 17, 1, 5, sh(k, 0.25)); px(ctx, hx - 2, hy - 16, 5, 2, k); } }
      return;
    }
    const near = [L[0], L[1]], far = [L[3], L[2]], hx = x + tw, hy = y - 25 + st.hy;
    if (st.ear > 0.5 || st.hy < -1) { fan(hx, hy, -1, true); fan(hx, hy, 1, true); }
    else FAN[0].forEach(([r, a, b]) => { px(ctx, hx - b - 1, hy + r, 4, 1, E.ear); px(ctx, hx + b - 2, hy + r, 4, 1, E.shade); });
    for (let r = hy - 6; r <= y - 31; r++) px(ctx, hx - 7, r, 15, 1, E.shade);                                 // (the neck, from its nape down to its shoulders)
    if (st.trunk === 'raise') _trunk(ctx, hx + 3, hy - 8, [[0, 0], [2, -5], [0, -11], [2, -16]], 4, 2);
    both(ctx, hx, hy - 1, [[-12, 3], [-11, 5], [-10, 6], [-9, 6], [-8, 6], [-7, 6]], r => (r < -10 ? E.lit : E.base));
    if (t > 2) { const k = p.crestColor || p.cloak; px(ctx, hx - 1, hy - 18, 3, 5, k); px(ctx, hx - 1, hy - 18, 1, 5, sh(k, 0.25)); }
    _pillar(ctx, x - 8, y - 15, G, 6, E.deep, far[0]); _pillar(ctx, x + 3, y - 15, G, 6, E.deep, far[1]);
    // the quarters: two great haunches, the hollow between them
    both(ctx, x, y, BARREL, r => (r >= -15 ? E.dark : E.base));
    BARREL.forEach(([r, h]) => { if (r > -30 && r < -14) { px(ctx, x - h, y + r, 2, 1, E.lit); px(ctx, x + h - 2, y + r, 3, 1, E.shade); } });
    _pillar(ctx, x - 12, y - 20, G, 8, E.base, near[0]); _pillar(ctx, x + 5, y - 20, G, 8, E.base, near[1]);
    px(ctx, x - 4, y - 20, 9, 7, E.shade); px(ctx, x - 3, y - 14, 7, 3, E.deep); px(ctx, x, y - 21, 1, 8, E.dark);
    [[-9, -19], [-10, -16], [7, -19], [8, -16]].forEach(([a, r]) => px(ctx, x + a, y + r, 3, 1, E.shade));
    _cover(ctx, p, x, y, t, true, st.sway);
    const s = st.tail, hi = s > 1.5, q = hi ? R(st.turn * 2) : R(s * 2), top = y + (t > 2 ? -25 : -22);
    if (hi) { pxSeg(ctx, x, top, x + 3 + q, top + 4, E.deep); pxSeg(ctx, x + 1, top, x + 4 + q, top + 4, E.dark); px(ctx, x + 3 + q, top + 5, 3, 4, E.line); }
    else { pxSeg(ctx, x, top, x + q, y - 11, E.deep); pxSeg(ctx, x + 1, top, x + 1 + q, y - 11, E.dark); px(ctx, x - 1 + q, y - 11, 3, 4, E.line); }
    if (st.man !== 'gone') { const mx = x + R(tw / 2), my = y - 33 + Math.min(0, R(st.hy / 2)); px(ctx, mx - 6, my - 1, 3, 3, p.skin); px(ctx, mx + 4, my - 1, 3, 3, sh(p.skin, -0.12)); _mahout(ctx, p, mx, my, 'back', t, st.man, 0); }
  }

  // ── As it falls ──────────────────────────────────────────────────────────────────────────────────────
  // On its side along the ground, a hill of a back to us, the legs out before it, the trunk flat ahead ('dead0'); or sunk
  // on its knees where it stood, the head down on the ground ('dead1'). Its mahout lies thrown clear.
  function fallen(ctx, fac, x0, G, v) {
    const p = fac.pal, t = _tierOf(v), x = x0 + OX, c = p.cloak, hem = t > 2 ? GOLD : p.accent, sunk = !!(v && v.frame === 'dead1');
    const man = (a, d) => { const m = (o, r, w, h, k) => px(ctx, d > 0 ? x + a + o : x + a - o - w + 1, G + r, w, h, k), top = t > 1 ? p.armor : p.tunic; m(-8, -2, 5, 1, p.skin); m(-8, -1, 5, 1, sh(p.skin, -0.18)); m(-3, -3, 7, 3, top); m(-3, -3, 7, 1, sh(top, 0.16)); m(-3, -3, 1, 3, p.accent); m(3, -5, 1, 2, p.skin); m(4, -3, 4, 3, p.skin); m(7, -3, 1, 3, _hair(p)); };
    if (!sunk) {
      const leg = (a, d, k) => { for (let i = 0; i < 6; i++) pxSeg(ctx, x + a + i, G - 6, x + a + d + i, G - 1, i < 1 ? sh(k, 0.12) : i > 3 ? sh(k, -0.18) : k); px(ctx, x + a + d, G - 1, 7, 1, sh(k, -0.3)); px(ctx, x + a + d + 2, G - 2, 1, 1, E.nail); px(ctx, x + a + d + 4, G - 2, 1, 1, E.nail); };
      leg(-15, -5, E.dark); leg(7, 4, E.dark);
      spans(ctx, x, G, [[-16, -12, 3], [-15, -16, 7], [-14, -18, 9], [-13, -20, 11], [-12, -21, 12], [-11, -22, 13], [-10, -22, 13], [-9, -22, 13], [-8, -22, 13], [-7, -21, 13], [-6, -20, 12], [-5, -18, 11], [-4, -15, 9]], r => (r < -14 ? E.hi : r < -12 ? E.lit : r > -7 ? E.shade : E.base));
      for (let r = -15; r < -6; r++) px(ctx, x - 11, G + r, 14, 1, r > -8 ? hem : r < -13 ? sh(c, 0.18) : c);
      if (t > 1) for (let i = 0; i < 14; i += 2) px(ctx, x - 11 + i, G - 6, 1, 1, hem);
      leg(-9, -5, E.base); leg(2, 5, E.base);
      spans(ctx, x + 14, G, [[-12, 0, 6], [-11, -1, 8], [-10, -1, 9], [-9, -1, 10], [-8, -1, 11], [-7, -1, 11], [-6, 0, 11], [-5, 0, 11], [-4, 1, 11], [-3, 2, 10], [-2, 3, 9], [-1, 4, 8]], r => (r < -10 ? E.lit : r > -4 ? E.shade : E.base));
      spans(ctx, x + 13, G, [[-14, -5, 1], [-13, -6, 2], [-12, -6, 3], [-11, -6, 3], [-10, -5, 3], [-9, -4, 3], [-8, -3, 2], [-7, -2, 1]], r => (r < -13 ? E.lit : E.ear));
      px(ctx, x + 21, G - 7, 2, 1, E.eye); _trunk(ctx, x + 24, G - 4, [[0, 0], [4, 1], [7, 2], [9, 1]], 5, 2); pxSeg(ctx, x + 20, G - 2, x + 27, G - 1, E.tusk);
      man(-24, -1);
      return;
    }
    for (const [a, w] of [[-21, 9], [2, 9]]) { px(ctx, x + a, G - 5, w, 5, E.shade); px(ctx, x + a, G - 5, w, 1, E.base); px(ctx, x + a + w, G - 3, 4, 3, E.dark); px(ctx, x + a + w + 2, G - 2, 1, 2, E.nail); }
    spans(ctx, x, G, [[-19, -17, -8], [-18, -19, 8], [-17, -20, 11], [-16, -21, 12], [-15, -22, 13], [-14, -22, 13], [-13, -22, 13], [-12, -22, 13], [-11, -22, 13], [-10, -22, 13], [-9, -22, 13], [-8, -21, 12], [-7, -20, 12], [-6, -18, 11], [-5, -16, 9], [-4, -14, 7]], r => (r < -17 ? E.hi : r < -15 ? E.lit : r > -8 ? E.shade : E.base));
    for (let r = -19; r < -9; r++) px(ctx, x - 13, G + r, 16, 1, r > -11 ? hem : r < -17 ? sh(c, 0.18) : c);
    if (t > 1) for (let i = 0; i < 16; i += 2) px(ctx, x - 13 + i, G - 9, 1, 1, hem);
    const hx = x + 14, hy = G - 6;
    spans(ctx, hx, hy, SKULL.filter(s => s[0] > -9 && s[0] < 5), r => (r < -6 ? E.lit : r > 1 ? E.shade : E.base));
    px(ctx, hx + 5, hy - 2, 3, 1, E.eye); _trunk(ctx, hx + 9, hy + 1, [[0, 0], [3, 3], [7, 4], [10, 3]], 5, 2); pxSeg(ctx, hx + 7, hy + 4, hx + 13, hy + 3, E.tusk);
    spans(ctx, hx, hy, EARS[0].filter(s => s[0] < 5), E.ear); px(ctx, hx - 4, hy - 9, 6, 1, E.lit);
    man(-26, -1);
  }

  // ── The camel ────────────────────────────────────────────────────────────────────────────────────────
  // A hired band's mount, taller than a horse: the long legs that go two on a side together (it paces), a deep body, the
  // hump behind its rider, the neck down out of the chest and up to a small proud head. The horseman's own rider sits it
  // (unit-sprites-horse.js, `mount`), three rows higher.
  GROW.camel = { T: 0, B: 0, top: 24, side: 4 };
  const C = CAMEL, PACE = { walk: { at: [0, 0.5, 0.56, 0.06], duty: 0.6, reach: 4.4, lift: 2 }, run: { at: [0, 0.5, 0.58, 0.08], duty: 0.42, reach: 6.4, lift: 3.6 } };
  const _camel = { stand: { legs: STILL, ride: 0, nod: 0, sway: 0, fly: 0, ph: 0 } };
  for (let i = 0; i < 8; i++) {
    const ph = i / 8, w = Math.sin(2 * Math.PI * ph), w2 = Math.sin(4 * Math.PI * ph);
    _camel[eight('hw', i)] = { legs: _legs(PACE.walk, ph), ride: w2 > 0.5 ? -1 : 0, nod: R(w), sway: R(w), fly: 0.3, ph };
    _camel[eight('gal', i)] = { legs: _legs(PACE.run, ph), ride: w2 > 0.2 ? -2 : w2 > -0.6 ? -1 : 0, nod: 1 + R(w), sway: R(w), fly: 1, ph };
  }
  _camel.flee0 = _camel.gal0; _camel.flee1 = _camel.gal2;
  const camelLeg = (ctx, x, top, G, f, col, w) => {
    const dx = f[0], up = R(f[1]), H = G - top - up, kn = up ? 1.6 : 0;
    for (let r = 0; r < H; r++) { const t = r / (H - 1), a = R(x + (t < 0.5 ? dx * t * 0.8 + kn * t * 2 : dx * (0.4 + (t - 0.5) * 1.2) + kn * (1 - t) * 2)), q = t < 0.35 ? w + 1 : w; px(ctx, a, top + r, q, 1, t > 0.44 && t < 0.6 ? sh(col, -0.16) : col); if (q > 1) px(ctx, a, top + r, 1, 1, sh(col, 0.1)); }
    px(ctx, R(x + dx) - 1, G - 1 - up, w + 2, 1, C.pad);
  };
  const HUMP = [[-20, -7, 5], [-19, -10, 7], [-18, -11, 8], [-17, -11, 8], [-16, -11, 8], [-15, -11, 8], [-14, -10, 8], [-13, -8, 7], [-12, -4, 6]];
  const camel = {
    H: 14, state: v => _camel[(v && v.frame) || 'stand'] || _camel.stand, rein: st => [-14 + st.nod, 9],
    side(ctx, x, G, st, p, tier) {
      camelLeg(ctx, x - 7, G - 14, G, st.legs[1], C.dark, 2); camelLeg(ctx, x + 3, G - 14, G, st.legs[2], C.dark, 2);
      const y = G + st.ride, n = st.nod;
      px(ctx, x - 12, y - 18, 1, 5, C.shade); px(ctx, x - 13 - (st.fly > 0.5 ? 1 : 0), y - 13, 2, 3, C.line);
      const neck = _along([[6, -16], [10, -14], [12, -18 + n], [12, -23 + n], [13, -28 + n]], 7);
      neck.forEach(([a, b, k]) => { const w = k < 0.4 ? 4 : 3; px(ctx, R(x + a) - 1, R(y + b) - 1, w, 3, C.shade); });
      neck.forEach(([a, b, k]) => { px(ctx, R(x + a) - 1, R(y + b) - 1, k < 0.4 ? 3 : 2, 2, C.base); });
      neck.forEach(([a, b, k]) => { if (k > 0.45) px(ctx, R(x + a) - 1, R(y + b) - 1, 1, 1, C.lit); });
      spans(ctx, x, y, [[-24, -8, -5], [-23, -10, -4], [-22, -11, -3], [-21, -11, 3]], r => (r < -23 ? C.hi : r < -21 ? C.lit : C.base));     // the hump behind him
      spans(ctx, x, y, HUMP, r => (r < -18 ? C.lit : r > -14 ? C.shade : C.base));
      px(ctx, x - 11, y - 17, 1, 3, C.lit); px(ctx, x - 7, y - 15, 1, 3, C.shade); px(ctx, x + 6, y - 12, 2, 1, C.pad);
      // the head: its ears back, the heavy lid, the split lip hanging, the halter
      const h = x + 12, r = y - 31 + n;
      px(ctx, h - 1, r - 1, 1, 2, C.dark); px(ctx, h, r, 5, 2, C.base); px(ctx, h, r, 4, 1, C.lit); px(ctx, h + 1, r + 2, 7, 2, C.base); px(ctx, h + 5, r + 2, 3, 1, C.lit); px(ctx, h + 6, r + 4, 2, 1, C.shade); px(ctx, h + 1, r + 4, 4, 1, C.shade);
      px(ctx, h + 3, r + 1, 1, 1, '#1a1008'); px(ctx, h + 7, r + 2, 1, 1, C.dark);
      px(ctx, h + 5, r + 1, 1, 4, C.pad); px(ctx, h + 1, r + 3, 4, 1, C.pad); px(ctx, h + 1, r + 4, 1, tier > 1 ? 3 : 1, CORD);
      if (tier > 1) [[8, -14], [10, -13], [12, -15]].forEach(([a, b]) => px(ctx, x + a, y + b, 1, 2, tier > 2 ? GOLD : CORD));      // (its breast-strap's tassels)
      camelLeg(ctx, x - 10, G - 15, G, st.legs[0], C.shade, 2); camelLeg(ctx, x + 5, G - 15, G, st.legs[3], C.shade, 2);
    },
    legs(ctx, x, G, st, back) {
      const L = st.legs, near = back ? [L[1], L[0]] : [L[2], L[3]], far = back ? [L[2], L[3]] : [L[1], L[0]], lift = f => [0, f[1]];
      camelLeg(ctx, x - 2, G - 13, G, lift(far[0]), C.dark, 1); camelLeg(ctx, x + 2, G - 13, G, lift(far[1]), C.dark, 1);
      camelLeg(ctx, x - 5, G - 14, G, lift(near[0]), C.shade, 2); camelLeg(ctx, x + 3, G - 14, G, lift(near[1]), C.shade, 2);
    },
    body(ctx, x, G, st, back, p, tier) {
      both(ctx, x, G, [[-21, 4], [-20, 5], [-19, 6], [-18, 6], [-17, 6], [-16, 6], [-15, 6], [-14, 5], [-13, 4]], r => (r < -19 ? C.lit : r > -15 ? C.shade : C.base));
      px(ctx, x - 6, G - 19, 1, 5, C.lit); px(ctx, x + 6, G - 19, 1, 5, C.shade);
      for (const s of [-1, 1]) { const a = s < 0 ? x - 7 : x + 4; px(ctx, a, G - 18, 4, 5, p.cloak); px(ctx, a, G - 13, 4, 1, tier > 2 ? GOLD : p.accent); px(ctx, a, G - 12, 1, 2, CORD); px(ctx, a + 3, G - 12, 1, 2, CORD); }
      if (back) { const s = st.sway; px(ctx, x - 3, G - 18, 7, 1, tier > 2 ? GOLD : p.accent); px(ctx, x, G - 17, 1, 4, C.dark); px(ctx, x + s, G - 13, 1, 2, C.dark); px(ctx, x - 1 + s, G - 11, 3, 3, C.line); }
    },
    head(ctx, x, G, st) {
      const y = G + st.nod;
      px(ctx, x - 2, y - 18, 5, 6, C.base); px(ctx, x - 2, y - 18, 1, 6, C.lit); px(ctx, x + 2, y - 18, 1, 6, C.shade); px(ctx, x - 1, y - 12, 3, 1, C.pad);
      px(ctx, x - 3, y - 25, 1, 2, C.dark); px(ctx, x + 3, y - 25, 1, 2, C.dark);
      px(ctx, x - 1, y - 26, 3, 1, C.dark); px(ctx, x - 2, y - 25, 5, 3, C.base); px(ctx, x - 2, y - 25, 4, 1, C.lit); px(ctx, x - 2, y - 24, 1, 1, '#1a1008'); px(ctx, x + 2, y - 24, 1, 1, '#1a1008');
      px(ctx, x - 1, y - 22, 3, 3, C.lit); px(ctx, x + 1, y - 22, 1, 3, C.base); px(ctx, x - 1, y - 21, 1, 1, C.dark); px(ctx, x + 1, y - 21, 1, 1, C.dark); px(ctx, x - 1, y - 19, 3, 1, C.dark);
      px(ctx, x - 2, y - 22, 5, 1, C.pad); px(ctx, x, y - 17, 1, 2, CORD);
    },
  };
  const camelSide = (ctx, fac, x, G, v) => II.spriteHorse.side(ctx, fac, x, G - camel.H, Object.assign({}, v, { mount: camel }));
  const camelView = (ctx, fac, x, G, v, f) => II.spriteHorse.view(ctx, fac, x, G - camel.H, Object.assign({}, v, { mount: camel }), Object.assign({}, f, { ride: camel.state(v).ride }));
  function camelFallen(ctx, fac, x, G, v) {
    const p = fac.pal, fold = !!(v && v.frame === 'dead1'), t = _tierOf(v);
    if (!fold) [[-8, -5, C.dark], [-5, -4, C.shade], [3, 4, C.dark], [6, 5, C.shade]].forEach(([a, d, c]) => { pxSeg(ctx, x + a, G - 4, x + a + d, G - 1, c); pxSeg(ctx, x + a + 1, G - 4, x + a + d + 1, G - 1, c); px(ctx, x + a + d, G - 1, 2, 1, C.pad); });
    else { px(ctx, x - 10, G - 2, 8, 2, C.dark); px(ctx, x + 2, G - 2, 8, 2, C.dark); }
    spans(ctx, x, G, [[-13, -5, -1], [-12, -7, 1], [-11, -8, 3], [-10, -11, 6], [-9, -12, 8], [-8, -12, 9], [-7, -12, 9], [-6, -12, 9], [-5, -11, 8], [-4, -10, 7], [-3, -8, 5]], r => (r < -11 ? C.hi : r < -8 ? C.lit : r > -5 ? C.shade : C.base));
    px(ctx, x - 5, G - 11, 9, 5, p.cloak); px(ctx, x - 5, G - 6, 9, 1, t > 2 ? GOLD : p.accent);
    pxSeg(ctx, x + 8, G - 6, x + 15, G - 3, C.base); pxSeg(ctx, x + 8, G - 5, x + 15, G - 2, C.shade); pxSeg(ctx, x + 8, G - 7, x + 15, G - 4, C.lit);
    px(ctx, x + 15, G - 5, 5, 2, C.lit); px(ctx, x + 16, G - 3, 5, 2, C.base); px(ctx, x + 17, G - 4, 1, 1, '#1a1008'); px(ctx, x + 18, G - 5, 1, 4, C.pad);
    const m = (o, r, w, h, k) => px(ctx, x - 24 + o, G + r, w, h, k); m(0, -3, 4, 3, p.skin); m(0, -4, 3, 1, p.helm); m(-1, -3, 1, 3, p.helm); m(4, -3, 7, 3, p.tunic); m(4, -3, 7, 1, sh(p.tunic, 0.16)); m(11, -2, 4, 1, p.skin); m(11, -1, 4, 1, sh(p.skin, -0.18)); m(5, -5, 1, 2, p.skin);
  }

  // ── On the diagonal (unit-sprites-views-quarter.js) ──────────────────────────────────────────────────
  // The elephant coming and to the right ('fq') or going and to the right ('bq'): the end nearer us low and broad, the other
  // up behind it. Rows [row, first, last]; its legs [near hind, far hind, far fore, near fore], each [column, row of its foot].
  const HULL = {
    fq: [[-32, -14, -4], [-31, -17, 2], [-30, -19, 6], [-29, -20, 8], [-28, -21, 10], [-27, -21, 11], [-26, -21, 12], [-25, -21, 12], [-24, -21, 13], [-23, -21, 13], [-22, -21, 13], [-21, -20, 13], [-20, -20, 13], [-19, -19, 13], [-18, -18, 13], [-17, -16, 13], [-16, -13, 12], [-15, -9, 11], [-14, -4, 9]],
    bq: [[-34, 2, 10], [-33, -4, 13], [-32, -9, 15], [-31, -13, 16], [-30, -15, 17], [-29, -17, 17], [-28, -18, 18], [-27, -19, 18], [-26, -19, 18], [-25, -20, 18], [-24, -20, 18], [-23, -20, 18], [-22, -20, 18], [-21, -20, 17], [-20, -20, 17], [-19, -19, 16], [-18, -19, 14], [-17, -18, 10], [-16, -17, 6], [-15, -15, 2]],
  };
  const FEET = { fq: [[-19, -3], [-12, -4], [6, -1], [-3, 0]], bq: [[-3, 0], [-17, -1], [4, -4], [11, -3]] };
  // Its side a little turned: narrower, the end further from us a row or three up the field (steps clear of the mahout and of the cloth's sun).
  // (half: as little again, one step alone)
  function _slant(ctx, cx, going, half) {
    return _bent(ctx, cx, half ? 0.97 : 0.93, half ? c => (c < cx - 3 ? (going ? 0 : -1) : going ? -1 : 0) : c => { const k = c < cx - 17 ? 3 : c < cx - 3 ? 2 : c < cx + 14 ? 1 : 0; return going ? k - 3 : -k; });
  }
  // What is painted, narrowed or drawn out about column cx, each column c moved up(c).
  function _bent(ctx, cx, by, up) {
    const M = c => cx + R((c - cx) * by);
    return { set fillStyle(c) { ctx.fillStyle = c; }, get fillStyle() { return ctx.fillStyle; }, set globalAlpha(a) { ctx.globalAlpha = a; }, get globalAlpha() { return ctx.globalAlpha; }, translate(a, b) { ctx.translate(a, b); },
      fillRect(x, y, w, h) { const a = M(x), b = Math.max(a + 1, M(x + w)); for (let c = a; c < b;) { const u = up(c); let e = c + 1; while (e < b && up(e) === u) e++; ctx.fillRect(c, y + u, e - c, h); c = e; } } };
  }
  function _quarterElephant(ctx, fac, x, G, v, f) {
    const kind = f.q.like, mid = v.view !== kind;           // (one between: that nearest it, a little more or less turned)
    if (kind === 'fs' || kind === 'bs') { side(_slant(ctx, x, kind === 'bs', mid), fac, x, G, v); return; }
    if (mid && (kind === 'fq' || kind === 'bq')) { ctx = _bent(ctx, x, v.view[1] === '3' ? 1.07 : 0.88, () => 0); v = Object.assign({}, v, { view: kind }); }
    if (kind === 'ff' || kind === 'bb') {              // (all but square on: the rest of its body beyond, to one side)
      const s0 = stateOf(v), y = G + s0.ride - 3, ff = kind === 'ff', s = ff ? -1 : 1, t = _tierOf(v), c = fac.pal.cloak, X = x + s * (mid ? 3 : 6);
      _legQ(ctx, X + (ff ? -12 : 5), y - 17, G - 3, s0.legs[ff ? 0 : 3][1], 7, E.shade);
      both(ctx, X, y, BARREL, r => (r >= -16 ? E.dark : r < -29 ? E.lit : ff ? E.base : E.shade)); if (ff) BARREL.forEach(([r, h]) => { if (r > -30 && r < -16) px(ctx, X - h, y + r, 1, 1, E.lit); });
      const low = t > 2 ? -13 : t > 1 ? -18 : -21, hem = t > 2 ? GOLD : fac.pal.accent;
      for (let r = -31; r <= low; r++) { const q = BARREL.find(z => z[0] === r), h = Math.min(14, (q && r < -24 ? q[1] : 14)); px(ctx, ff ? X - h : X + 8, y + r, Math.max(1, h - 7), 1, r < -28 ? sh(c, 0.18) : c); } px(ctx, ff ? X - 14 : X + 8, y + low, 7, 1, hem); if (t > 1) for (let i = 0; i < 7; i += 2) px(ctx, (ff ? X - 14 : X + 8) + i, y + low + 1, 1, t > 2 ? 2 : 1, hem);
      view(ctx, fac, x - s * (mid ? 1 : 2), G, v, Object.assign({}, f, { view: ff ? 'front' : 'back' }), mid ? 2 : ff ? 3 : 5);
      return;
    }
    const p = fac.pal, st = stateOf(v), t = _tierOf(v), id = v.view, back = id === 'bq', L = st.legs, y = G + st.ride, F = FEET[id], S = f.q.step, c = p.cloak, hem = t > 2 ? GOLD : p.accent;
    const leg = (i, w, col, nails) => _legQ(ctx, x + F[i][0] + R(L[i][0] * S[0]), y - (back && i === 3 ? 24 : 17), G + F[i][1] + R(Math.max(-3, Math.min(0, L[i][0] * S[1] * 0.6))), L[i][1], w, col, nails);
    const ear = (hx, hy, side, k, dark) => FAN[R(st.ear)].forEach(([r, a, b], i, A) => {      // (side: -1 to the left; k: narrowed)
      const a1 = 5 + (a - 5) * k, w = Math.max(1, R((b - a + 1) * k)), l = R(side < 0 ? hx - a1 - w + 1 : hx + a1);
      px(ctx, l, hy + r, w, 1, dark ? sh(E.ear, -0.16) : E.ear); px(ctx, side < 0 ? l : l + w - 1, hy + r, 1, 1, dark ? E.dark : E.lit); if (!i) px(ctx, l, hy + r, w, 1, E.lit);
      if (!dark && i > 2 && i < A.length - 3) px(ctx, l + (side < 0 ? 2 : w - 3) + (i % 3), hy + r, 1, 1, E.earIn);
      if (i === A.length - 1) px(ctx, l, hy + r + 1, w, 1, E.deep);
    });
    const cover = (a0, a1, top, low) => {
      const H = HULL[id], w0 = R(st.sway / 3);
      for (let r = top; r <= low; r++) { const q = H.find(h => h[0] === r) || H[H.length - 1], a = Math.max(a0, q[1] - (r > top + 4 ? 1 : 0)), o = r > low - 4 ? w0 : 0; if (a1 < a) continue; px(ctx, x + a + o, y + r, a1 - a + 1, 1, r < top + 3 ? sh(c, 0.18) : c); px(ctx, x + a1 + o, y + r, 1, 1, sh(hem, -0.2)); }
      for (let k = a0 + 5; k < a1; k += 5) px(ctx, x + k, y + top + 4, 1, low - top - 5, sh(c, -0.15));
      px(ctx, x + a0 + w0, y + low, a1 - a0 + 1, 1, hem); if (t > 1) { px(ctx, x + a0 + w0, y + low - 2, a1 - a0 + 1, 1, sh(hem, -0.2)); for (let i = a0; i <= a1; i += 2) px(ctx, x + i + w0, y + low + 1, 1, t > 2 ? 2 : 1, hem); }
      if (t > 2) { const m = x + ((a0 + a1) >> 1); pxOval(ctx, m - 3, y + top + 6, 7, 8, GOLD); pxOval(ctx, m - 2, y + top + 7, 5, 6, p.tunic); px(ctx, m, y + top + 9, 1, 2, GOLD); }
    };
    const low = t > 2 ? -14 : t > 1 ? -18 : -21;
    if (!back) {
      const hx = x + 9 + R(st.turn * 0.6) + R(st.hx / 2), hy = y - 23 + st.hy;
      // the tail, the far legs, the trunk of the body, the near legs
      const T = st.tail > 1.5; pxSeg(ctx, x - 20, y - 27, x - (T ? 25 : 23), y - (T ? 26 : 18), E.dark); px(ctx, x - (T ? 27 : 24), y - (T ? 27 : 18), 2, 3, E.line);
      leg(1, 6, E.deep); leg(2, 6, E.dark, true);
      spans(ctx, x, y, HULL.fq, r => (r >= -15 ? E.dark : r >= -17 ? E.shade : r < -30 ? E.lit : E.base));
      px(ctx, x - 20, y - 28, 2, 6, E.lit); px(ctx, x - 17, y - 31, 6, 1, E.hi); [[-18, -21, 3], [-13, -18, 4], [-19, -24, 3]].forEach(([a, r, w]) => px(ctx, x + a, y + r, w, 1, E.shade)); spans(ctx, x, y, HULL.fq.filter(h => h[0] > -29 && h[0] < -15).map(([r, a, b]) => [r, b - 5, b]), E.shade);
      cover(-17, 0, -32, low);
      leg(0, 7, E.base, true); leg(3, 8, E.base, true);
      if (t > 2) for (let r = -20; r < -13; r++) for (let q = 0; q < 13; q++) if (q - r > 14 || r < -16) _scaleAt(ctx, x + q, y + r, p.armor, q, r);
      if (st.man !== 'gone') { const mx = x + 5 + R(st.hx / 2), my = y - 33 + Math.min(0, R(st.hy / 2)); ear(hx, hy, 1, 0.5, true); px(ctx, mx - 5, my - 1, 3, 5, p.skin); _mahout(ctx, p, mx, my, 'front', t, st.man, 0); } else ear(hx, hy, 1, 0.5, true);
      ear(hx - 1, hy, -1, 0.92);
      // the head turned: its near cheek broad, the far eye at its edge
      both(ctx, hx, hy, FACE, r => (r <= -10 ? E.lit : r >= 1 ? E.shade : E.base));
      px(ctx, hx - 3, hy - 12, 3, 1, E.hi); px(ctx, hx + 3, hy - 12, 1, 1, E.lit); FACE.forEach(([r, h]) => { if (r > -10 && r < 2) { px(ctx, hx - h, hy + r, 1, 1, E.lit); px(ctx, hx + h - 2, hy + r, 3, 1, E.shade); } });
      [[-1, 0], [6, 0]].forEach(([a]) => { px(ctx, hx + a - 1, hy - 5, a > 0 ? 2 : 3, 1, E.dark); px(ctx, hx + a, hy - 4, 1, 1, E.eye); });
      if (t > 1) { const m = t > 2 ? GOLD : BRONZE, k = t > 2 ? sh(p.armor, 0.05) : c; [[-12, 0, 5], [-11, 0, 6], [-10, 0, 7], [-9, 0, 7], [-8, 1, 7], [-7, 1, 7], [-6, 2, 7], [-5, 2, 6], [-4, 3, 6], [-3, 4, 5]].forEach(([r, a, b]) => { px(ctx, hx + a, hy + r, b - a + 1, 1, k); px(ctx, hx + a, hy + r, 1, 1, m); px(ctx, hx + b, hy + r, 1, 1, sh(m, -0.15)); }); px(ctx, hx + 4, hy - 9, 1, 1, m); px(ctx, hx + 4, hy - 6, 1, 1, m); }
      const up = st.tusk, tusk = (a, k) => _along([[a, 2], [a + 3, 5], [a + 6, 6 - up * 0.6], [a + 9, 3 - up * 1.3]], 5).forEach(([q, r, u]) => { px(ctx, R(hx + q), R(hy + r), u < 0.5 ? 2 : 1, u < 0.6 ? 2 : 1, k ? sh(E.tusk, -0.14) : E.tusk); if (u < 0.5) px(ctx, R(hx + q), R(hy + r) + 1, 1, 1, E.tuskSh); });
      tusk(5, 1);
      px(ctx, hx + 1, hy - 1, 5, 3, E.base);
      const A = TRUNKS[st.trunk], B = FTRUNK[st.trunk]; _trunk(ctx, hx + 3.5, hy + 1, _along(A, 4).map(([a, b, u], i, P) => { const q = _along(B, 4), z = q[Math.min(q.length - 1, R(u * (q.length - 1)))]; return [(a + z[0]) / 2 + st.sway * Math.pow(u, 1.4), (b + z[1]) / 2]; }).filter((_, i) => i % 4 === 0), 5, 2);
      tusk(-1);
      if (t > 1) { px(ctx, hx + 1, hy + 4, 2, 2, t > 2 ? GOLD : BRONZE); if (t > 2) px(ctx, hx + 8, R(hy + 3 - up * 1.3), 1, 1, GOLD); }
      if (t > 2 && st.trunk !== 'raise') { const k = p.crestColor || c; px(ctx, hx + 2, hy - 17, 3, 5, k); px(ctx, hx + 2, hy - 17, 1, 5, sh(k, 0.25)); }
      return;
    }
    const hx = x + 14 + R(st.turn * 0.6), hy = y - 27 + st.hy;
    leg(2, 6, E.deep);
    if (st.trunk === 'raise' || st.trunk === 'high') _trunk(ctx, hx + 6, hy - 5, [[0, 0], [4, -4], [5, -10], [3, -15]], 4, 2); else _trunk(ctx, hx + 7, hy + 1, [[0, 0], [2, 5], [2, 10], [3, 14]], 4, 2);
    _along([[5, 3], [8, 4], [10, 3], [11, 1]], 4).forEach(([a, b]) => px(ctx, R(hx + a), R(hy + b), 1, 1, E.tusk));
    ear(hx - 2, hy - 1, -1, 0.35, true);
    both(ctx, hx, hy, [[-12, 3], [-11, 5], [-10, 6], [-9, 7], [-8, 7], [-7, 7], [-6, 7], [-5, 7], [-4, 7], [-3, 7], [-2, 7], [-1, 6], [0, 6]], r => (r < -10 ? E.lit : r > -3 ? E.shade : E.base)); px(ctx, hx - 2, hy - 12, 3, 1, E.hi);
    if (t > 2) { const k = p.crestColor || c; px(ctx, hx + 1, hy - 17, 3, 5, k); px(ctx, hx + 1, hy - 17, 1, 5, sh(k, 0.25)); }
    leg(3, 7, E.shade);
    spans(ctx, x, y, HULL.bq, r => (r >= -17 ? E.dark : E.base)); HULL.bq.forEach(([r, a, b]) => { if (r > -31 && r < -16) { px(ctx, x + a, y + r, 2, 1, E.lit); px(ctx, x + b - 3, y + r, 4, 1, E.shade); } });
    ear(hx - 1, hy + 1, 1, 0.55);
    leg(1, 8, E.base); leg(0, 8, E.base);
    px(ctx, x - 9, y - 20, 6, 6, E.shade); px(ctx, x - 9, y - 15, 6, 3, E.deep); px(ctx, x + 5, y - 22, 1, 7, E.shade);
    cover(-17, 11, -33, low);
    const s = st.tail, hi = s > 1.5, tx = x - 7, q = R(s * 2), top = y + (t > 2 ? -25 : -22);
    if (hi) { pxSeg(ctx, tx, top, tx - 4, top + 3, E.deep); px(ctx, tx - 6, top + 3, 3, 4, E.line); } else { pxSeg(ctx, tx, top, tx + q, y - 11, E.deep); pxSeg(ctx, tx + 1, top, tx + 1 + q, y - 11, E.dark); px(ctx, tx - 1 + q, y - 11, 3, 4, E.line); }
    if (st.man !== 'gone') { const mx = x + 8 + R(st.hx / 2), my = y - 35 + Math.min(0, R(st.hy / 2)); px(ctx, mx + 3, my - 1, 3, 4, p.skin); _mahout(ctx, p, mx, my, 'back', t, st.man, 0); }
  }
  // An elephant's leg on the diagonal: a pillar from the hip at (x, top) to its foot on row `ground`, raised by `up`.
  function _legQ(ctx, x, top, ground, up, w, col, nails) {
    const b = ground - R(up), lit = sh(col, 0.13), dk = sh(col, -0.17);
    px(ctx, x, top, w, b - top, col); px(ctx, x, top, 1, b - top, lit); px(ctx, x + w - 2, top, 2, b - top, dk); px(ctx, x + 1, b - 7, w - 3, 1, dk); px(ctx, x + 1, b - 9, w - 3, 1, dk);
    px(ctx, x - 1, b - 3, w + 2, 3, col); px(ctx, x - 1, b - 3, 1, 3, lit); px(ctx, x + w - 1, b - 3, 2, 3, dk); px(ctx, x - 1, b - 1, w + 2, 1, sh(col, -0.3));
    if (nails) for (let i = 1; i < w + 1; i += 2) px(ctx, x + i, b - 2, 1, 2, i > w - 2 ? sh(E.nail, -0.2) : E.nail); else if (up > 1) px(ctx, x, b - 1, w, 1, E.ear);
  }
  // The camel on the diagonal, as a mount for the horseman's rider.
  const CTRUNK = { fq: [[-21, -8, -2], [-20, -10, 2], [-19, -11, 5], [-18, -11, 7], [-17, -11, 8], [-16, -11, 8], [-15, -10, 8], [-14, -9, 8], [-13, -6, 7], [-12, -1, 6]], bq: [[-21, -2, 6], [-20, -7, 8], [-19, -9, 8], [-18, -10, 8], [-17, -10, 8], [-16, -10, 8], [-15, -10, 7], [-14, -10, 5], [-13, -9, 2], [-12, -7, -2]] };
  const CSIDE = [[-21, -11, 3], [-20, -10, 5], [-19, -10, 7], [-18, -11, 8], [-17, -11, 8], [-16, -11, 8], [-15, -11, 8], [-14, -10, 8], [-13, -8, 7], [-12, -4, 6]];
  const CFRONT = [[-21, -4, 4], [-20, -5, 5], [-19, -6, 6], [-18, -6, 6], [-17, -6, 6], [-16, -6, 6], [-15, -6, 6], [-14, -5, 5], [-13, -4, 4], [-12, -3, 3]];
  const _halfway = (A, B) => A.map(([r, a, b], i) => [r, R((a + B[i][1]) / 2), R((b + B[i][2]) / 2)]);
  CTRUNK.fs = _halfway(CSIDE, CTRUNK.fq); CTRUNK.ff = _halfway(CTRUNK.fq, CFRONT); CTRUNK.bs = _halfway(CSIDE, CTRUNK.bq); CTRUNK.bb = _halfway(CTRUNK.bq, CFRONT);
  ['f', 'b'].forEach(w => { const a = CTRUNK[w + 's'], q = CTRUNK[w + 'q'], e = CTRUNK[w + w] || CTRUNK.bb; CTRUNK[w + 1] = _halfway(CSIDE, a); CTRUNK[w + 3] = _halfway(a, q); CTRUNK[w + 5] = _halfway(q, e); CTRUNK[w + 7] = _halfway(e, CFRONT); });
  const CFEET = { fq: [[-9, -2], [-5, -3], [6, -1], [2, 0]], bq: [[-4, 0], [-9, -1], [3, -3], [6, -2]],
    fs: [[-10, -1], [-6, -2], [5, -1], [4, 0]], ff: [[-6, -2], [-2, -3], [3, -1], [-2, 0]], bs: [[-8, 0], [-9, -1], [4, -2], [5, -1]], bb: [[1, 0], [-6, 0], [1, -3], [4, -2]] };
  const CNECK = { fq: [[5, -15], [8, -13], [9, -18], [10, -26]], bq: [[5, -18], [8, -19], [9, -23], [10, -30]],
    fs: [[6, -16], [9, -13], [11, -18], [12, -27]], ff: [[1, -15], [4, -13], [5, -18], [5, -26]], bs: [[6, -18], [10, -19], [11, -23], [12, -30]], bb: [[2, -18], [4, -20], [5, -24], [5, -30]] };
  // (those between: unit-sprites-views-quarter.js fill, once it is there)
  const _feet = id => (CFEET[id] || II.spriteQuarter.fill(CFEET, 0)[id]), _neckOf = id => (CNECK[id] || II.spriteQuarter.fill(CNECK)[id]);
  const camelQuarter = {
    state: v => camel.state(v),
    under(ctx, o) {
      const { x, st, id, back, Q, p, tier } = o, G = o.y + camel.H, y = G + st.ride, F = _feet(id);
      const leg = (i, col, w) => { const L = st.legs[i]; camelLeg(ctx, x + F[i][0], G - 14, G + F[i][1], [L[0] * Q.step[0], L[1]], col, w); };
      if (back) { ctx.translate(0, st.ride); this.neck(ctx, o); ctx.translate(0, -st.ride); }
      leg(back ? 2 : 1, C.dark, 2); leg(back ? 3 : 2, C.dark, 2);
      if (!back) { px(ctx, x + CTRUNK[id][4][1] - 1, y - 18, 1, 5, C.shade); px(ctx, x + CTRUNK[id][4][1] - 2, y - 13, 2, 3, C.line); }
      spans(ctx, x, y, (Q.like === 'ff' || Q.like === 'bb' ? [[-24, -5, -2], [-23, -6, 0], [-22, -7, 2]] : [[-25, -7, -4], [-24, -9, -3], [-23, -10, -2], [-22, -10, 1]]), r => (r < -24 ? C.hi : r < -22 ? C.lit : C.base));
      spans(ctx, x, y, CTRUNK[id], r => (r < -18 ? C.lit : r > -15 ? C.shade : C.base)); px(ctx, x + CTRUNK[id][4][1], y - 18, 1, 4, C.lit); px(ctx, x + CTRUNK[id][4][2] - 2, y - 18, 3, 4, C.shade);
      if (back) { const q = x + (Q.like === 'bb' ? -3 : Q.like === 'bs' ? -11 : -8); px(ctx, q, y - 18, 1, 5, C.dark); px(ctx, q + st.sway, y - 13, 1, 2, C.dark); px(ctx, q - 1 + st.sway, y - 11, 3, 3, C.line); }
      else if (tier > 1) [[2, -14], [4, -13], [7, -14]].forEach(([a, b]) => px(ctx, x + a - (Q.like === 'ff' ? 3 : 0), y + b, 1, 2, tier > 2 ? GOLD : CORD));
      leg(back ? 1 : 0, C.shade, 2); leg(back ? 0 : 3, C.shade, 2);
      ctx.translate(0, st.ride);
    },
    over(ctx, o) { if (!o.back) this.neck(ctx, o); },
    neck(ctx, o) {
      const { x, st, back, tier } = o, y = o.y + camel.H, n = st.nod, P = _neckOf(o.id).map(([a, b], i) => [a, i > 1 ? b + n : b]), N = _along(P, 7);
      N.forEach(([a, b]) => px(ctx, R(x + a) - 1, R(y + b) - 1, 4, 3, C.shade)); N.forEach(([a, b]) => px(ctx, R(x + a) - 1, R(y + b) - 1, 3, 2, C.base)); N.forEach(([a, b]) => px(ctx, R(x + a) - 1, R(y + b) - 1, 1, 1, back ? C.dark : C.lit));
      const h = x + P[3][0] - 1, r = y + P[3][1] - (back ? 3 : 4) + n;
      px(ctx, h - 1, r - 1, 1, 2, C.dark); px(ctx, h + 3, r - 1, 1, 2, C.dark); px(ctx, h - 1, r, 5, 3, C.base); px(ctx, h - 1, r, 4, 1, C.lit);
      if (back) { px(ctx, h + 3, r + 2, 3, 2, C.base); px(ctx, h + 5, r + 3, 1, 2, C.shade); px(ctx, h + 3, r + 1, 1, 2, C.pad); return; }
      px(ctx, h, r + 3, 5, 3, C.lit); px(ctx, h + 1, r + 6, 4, 1, C.shade); px(ctx, h + 1, r + 7, 2, 1, C.shade); px(ctx, h, r + 1, 1, 1, '#1a1008'); px(ctx, h + 3, r + 2, 1, 1, '#1a1008'); px(ctx, h + 4, r + 4, 1, 1, C.dark); px(ctx, h, r + 3, 5, 1, C.pad); px(ctx, h, r + 4, 1, tier > 1 ? 3 : 1, CORD);
    },
  };
  /** A beast turned, v.view one of unit-sprites-views-quarter.js TURN. rider: unit-sprites-views-quarter.js's, who sits the camel. */
  function quarter(ctx, fac, cls, x, G, v, f, rider) { if (cls === 'elephant') _quarterElephant(ctx, fac, x, G, v, f); else rider(ctx, fac, x, G - camel.H, v, f, camelQuarter); }

  const CAMEL_X = W8.concat(R8.filter(f => /b$/.test(f)));
  /** The frames a beast rasters for V3 beside its class's own. */
  const frames = cls => (cls === 'camel' ? CAMEL_X : EXTRA);
  II.spriteBeasts = Object.assign(II.spriteBeasts || {}, { side, view, quarter, fallen, camelSide, camelView, camelFallen, frames, stateOf, FRAME });
})();

;
// js/unit-sprites-specials.js
/* ============================================================================
 * unit-sprites-specials.js — the specials' own frames (II.spriteSpecials; docs/features/unit-sprites-v2.md, "The specials").
 *
 * What a people's special does that no line soldier does, each a frame of the same painters (unit-sprites-parts.js poses,
 * unit-sprites-views.js view poses): the Triarii at rest on one knee; the sworn men's salute and their great overhead cut;
 * the wild men's (Bastarnae, Gaesatae, hired axemen) roar and leaping run, the weapon over their heads; the Agrianians'
 * crouched run, their dance on their toes and the javelin twirled; the belly-bowman's stock planted, leant on, the bolt
 * laid, the kick. Rastered only for the men who have them (`frames`), chosen by battle-rts-dress-specials.js.
 *
 * Load order: after unit-sprites-gait.js and unit-sprites-views*.js, before the battle's files.
 * ==========================================================================*/
(function () {
  'use strict';

  const V = II.spriteViews, GT = II.spriteGait, sh = (c, k) => lighten(c, k);
  const half = v => (v === 0 ? 0 : Math.sign(v) * Math.max(1, Math.floor(Math.abs(v) / 2)));
  // A foot frame: P its pose from the side; `base` the view pose it stands on from the front and behind, `over` its own.
  function _frame(name, P, base, over) {
    const L = P.legs || [0, 0, 0, 0];
    P.L = Object.assign({}, P, { legs: [half(L[0]), half(L[1]), L[2], L[3]], up: P.up > 0 ? P.up - 1 : P.up || 0, lean: Math.abs(P.lean || 0) >= 3 ? Math.sign(P.lean) * 2 : P.lean || 0 });
    POSES[name] = P;
    V.own(name, base, over);
    return name;
  }
  const six = n => ['0', '0b', '0c', '1', '1b', '1c'].map(k => n + k);

  // The wild men: a run that leaves the ground, the weapon shaken over the head; the roar, chest and shield thrown open.
  GT.GAITS.leap = { n: 6, duty: 0.26, reach: 5.6, lift: 5.5, up: [0, -3, -3, 0, -3, -3] };
  GT.GAITS.prowl = { n: 6, duty: 0.44, reach: 5.6, lift: 2.6, up: [1, 0, 0, 1, 0, 0] };
  const LEAP = six('wl_run').map((f, i) => _frame(f, { gait: { kind: 'leap', ph: i / 6 }, up: GT.GAITS.leap.up[i], lean: 2, shd: [2, -2], mel: i % 3 ? 'brandish0' : 'brandish1' },
    i % 3 ? 'v_brand0' : 'v_brand1', { lift: [[0, 2], [2, 5], [3, 5], [2, 0], [5, 2], [5, 3]][i], spread: 0, up: [0, -2, -3, 0, -2, -3][i], sx: i < 3 ? -1 : 1, shd: [1, -1] }));
  const ROAR = [
    _frame('wl_roar0', { legs: [-3, 2, 0, 0], lean: -2, up: -1, shd: [-2, -3], mel: 'brandish1' }, 'v_brand1', { up: -1, sx: -1, shd: [2, -2] }),
    _frame('wl_roar1', { legs: [-3, 2, 0, 0], lean: -1, up: 0, shd: [1, -2], mel: 'brandish0' }, 'v_brand0', { up: 0, sx: 1, shd: [3, -1] }),
    _frame('wl_roar2', { legs: [-3, 3, 0, 1], lean: 2, up: 1, shd: [2, -1], mel: 'bang' }, 'v_bang', { up: 1, sx: 0, shd: [0, -2] })];

  // The sworn men: the sword straight up before the face; the cut from far back over the shoulder, the whole body in it.
  const SWORN = [
    _frame('so_salute', { legs: [0, 0, 0, 0], up: -1, shd: [-1, 1], mel: 'salute' }, 'v_guard', { arm: 'salute', spread: 0, up: -1 }),
    _frame('so_wind', { legs: [-3, 1, 0, 2], lean: -3, up: -2, shd: [2, -1], mel: 'wind' }, 'v_wind', { lift: [0, 2], up: -2, sx: -2, shd: [-1, -2] }),
    _frame('so_blow', { legs: [-4, 4, 0, 0], lean: 4, up: 2, shd: [-3, 1], mel: 'strike' }, 'v_blow', { up: 2, sx: 2, shd: [2, 0] })];

  // The Agrianians: low over the ground, the javelin trailed; on their toes; the javelin spun through the fingers.
  const PROWL = six('ag_run').map((f, i) => _frame(f, { gait: { kind: 'prowl', ph: i / 6 }, up: GT.GAITS.prowl.up[i], lean: 3, shd: [1, 0], mel: 'press' },
    'v_run0', { lift: [[0, 1], [1, 3], [1, 2], [1, 0], [3, 1], [2, 1]][i], up: 1 + GT.GAITS.prowl.up[i], sx: i < 3 ? -1 : 1, shd: [0, 0] }));
  const DANCE = [
    _frame('ag_hop0', { legs: [-2, 2, 0, 0], lean: 1, up: 1, mel: 'ready' }, 'v_guard', { up: 1 }),
    _frame('ag_hop1', { legs: [-1, 1, 1, 1], lean: 0, up: -2, shd: [0, -1], mel: 'ready2' }, 'v_guard2', { up: -2, lift: [1, 1], spread: 0 })];
  const SPIN = [0, 1, 2, 3].map(i => _frame('ag_spin' + i, { legs: [-1, 1, 0, 0], up: i & 1 ? -1 : 0, mel: 'spin' + i }, 'v_guard', { arm: 'spin' + i, up: i & 1 ? -1 : 0 }));

  // The Triarii: a breath taken on the knee (unit-sprites-parts.js drawTriarius).
  POSES.tr_kneel = {};
  V.own('kneel', null, { knee: 1, arm: 'down' }); V.own('tr_kneel', null, { knee: 1, arm: 'down', dip: 1 });

  // The belly-bowmen (drawBellyBow; from the front and behind, gastraphetes): the stock set on the ground, his weight on it
  // and more, the bolt laid in its groove, the kick as it goes.
  Object.assign(POSES, { bb_plant: { span: true, up: 0 }, bb_push: { lean: 2, up: 3, span: true, legs: [-1, 0, 1, 0] }, bb_lay: { lay: true, lean: 1, up: 1 }, bb_kick: { lean: -2, kick: true, legs: [-1, 1, 0, 0] } });
  [['bb_plant', { span: 1 }], ['span', { span: 1, up: 1 }], ['bb_push', { span: 1, up: 3, sx: 1 }], ['bb_lay', { lay: 1, up: 1 }], ['bb_kick', { up: -1, sx: -1 }]]
    .forEach(([f, o]) => V.own(f, null, Object.assign({ arm: 'down', bow: 'rest' }, o)));

  const WILD = LEAP.concat(ROAR);
  const OWN = { uu_bastarna: WILD, gaesatus: WILD, axeman: WILD, uu_soldurius: SWORN, uu_agrianian: PROWL.concat(DANCE, SPIN), uu_triarius: ['tr_kneel'], uu_bellybow: ['bb_plant', 'bb_push', 'bb_lay', 'bb_kick'] };
  /** The frames a look has beside its class's (unit-sprites.js framesV3). */
  const frames = (cls, look) => OWN[cls === 'triarius' ? 'uu_triarius' : cls === 'bellybow' ? 'uu_bellybow' : look] || [];

  // ── Painted for the views ────────────────────────────────────────────────────────────────────────────
  /** A heavy man's legs, on one knee: from the front the raised knee toward you and the other's shin gone behind it; from
   *  behind the sole of the foot he kneels on. (x, y): his anchor, ground his feet's row. */
  function kneeling(ctx, x, ground, col, foot, back) {
    const dk = sh(col, -0.22), lit = sh(col, 0.12);
    if (back) {
      px(ctx, x - 4, ground - 4, 4, 3, col); px(ctx, x - 4, ground - 2, 4, 2, sh(foot, 0.2)); px(ctx, x - 4, ground, 4, 1, foot);   // (the knee down, its foot's sole)
      px(ctx, x + 1, ground - 4, 4, 2, col); px(ctx, x + 3, ground - 2, 2, 2, dk); px(ctx, x + 2, ground, 3, 1, foot);
      return;
    }
    px(ctx, x - 4, ground - 4, 4, 4, dk); px(ctx, x - 4, ground, 4, 1, foot);                                // (the knee on the ground)
    px(ctx, x, ground - 5, 4, 3, lit); px(ctx, x + 1, ground - 2, 3, 2, col); px(ctx, x, ground, 5, 1, foot);   // (the raised knee, its shin)
  }
  /** The belly-bow set on the ground before him, or a bolt laid in it, seen from the front or behind. */
  function bow(ctx, x, y, f, ground) {
    const back = f.view === 'back', wood = '#7a5020', horn = '#3a2010', str = '#ddc090', skin = '#c89060', k = f.up > 1 ? 1 : 0;
    if (f.span) {
      if (back) { px(ctx, x - 6, ground, 3, 1, horn); px(ctx, x + 4, ground, 3, 1, horn); return; }          // (its horns past his legs)
      px(ctx, x - 2, y - 2, 5, 1, '#4a2c10');                                                              // (the rest at his belly)
      px(ctx, x, y - 1, 1, ground - y + 1, wood); px(ctx, x + 1, y - 1, 1, ground - y + 1, sh(wood, -0.2));
      px(ctx, x - 5, ground - 1, 12, 1, horn); px(ctx, x - 6, ground - 2 - k, 1, 1, horn); px(ctx, x + 7, ground - 2 - k, 1, 1, horn);
      pxSeg(ctx, x - 5, ground - 2 - k, x, ground - 4 - k * 2, str); pxSeg(ctx, x + 1, ground - 4 - k * 2, x + 6, ground - 2 - k, str);
      px(ctx, x - 1, y + 1 + k, 1, 2, skin); px(ctx, x + 2, y + 1 + k, 1, 2, skin);
      return;
    }
    if (!back) { px(ctx, x, y - 2, 1, 4, '#cccccc'); px(ctx, x - 1, y - 1, 1, 1, skin); }                    // (laying the bolt)
  }

  II.spriteSpecials = Object.assign(II.spriteSpecials || {}, { frames, kneeling, bow, LEAP, ROAR, PROWL, DANCE, SPIN });
})();

;
// js/unit-sprites-views-quarter.js
/* ============================================================================
 * unit-sprites-views-quarter.js — the men seen on the diagonal (II.spriteQuarter; docs/features/Implemented/unit-diagonals.md).
 *
 * The views between the side and the front or back, for the ways a 3D battle's men are drawn from: eight on a phone, on a PC
 * sixteen for men on foot and thirty-two for the ridden (UnitSprites.ways, waysRidden). Of eight: 'fq', coming toward you and
 * to the right, and 'bq', going away and to the right. Of sixteen also those either side of each, nearer the side ('fs', 'bs')
 * and nearer the front or back ('ff', 'bb'). Of thirty-two also those between, 'f1' 'f3' 'f5' 'f7' and 'b1' to 'b7' from the
 * side round. Mirrored, the ones to the left. What each is: TURN. The 2D field, whose camera never turns, keeps four
 * (battle-rts-view.js _waysOf).
 *
 * A man on the diagonal is his front (or back) turned: his head a pixel round with the far eye at its edge, his chest
 * lit on the near side, the arm that holds his weapon before his body, his shield narrower and ahead of him, one foot
 * nearer you than the other, his weapon along his way. His kit is the front and back parts of unit-sprites-views-*.js,
 * set so (their hands and ways by V.hand and V.blade / V.shaft, which know f.q). A horse is its own drawing: the body
 * foreshortened, the end nearer you lower and larger.
 *
 * Load order: after unit-sprites-views*.js and unit-sprites-horse.js.
 * ==========================================================================*/
(function () {
  'use strict';

  const V = II.spriteViews, sh = (c, k) => lighten(c, k), R = Math.round, BELT = '#5a3010';
  const HEAD = /^(helm_|cap_|crest_|plumes_|hair_|hood_|tiara_|wig|headband|beard|moustache|face_|torc|headcloth|kausia|hat_)/;
  const GEO = {   // the class's rows: its torso's first row and first column, width; belt; legs from, to, feet; its head's first row
    heavy: { t: -4, x0: -4, w: 8, belt: 1, hem: 4, l0: 3, l1: 9, fh: 2, hd: -10 },
    light: { t: -2, x0: -3, w: 6, belt: 1, hem: 3, l0: 2, l1: 7, fh: 1, hd: -7 },
    arc: { t: -2, x0: -3, w: 6, belt: 2, hem: 3, l0: 3, l1: 8, fh: 1, hd: -7 },
  };
  GEO.triarius = GEO.heavy; GEO.bellybow = GEO.arc;

  // The turns. turn: how far round from facing you, in degrees. at: 'front' | 'back', the view whose parts it is made of. For a man: head, the px his head is round; fan, half
  // a cross-crest's width; eyes, their columns on it; hair, the columns of it at his temple; cheek, those of his face seen from behind; shade, the columns of
  // his chest turned from the light; slim, how much narrower his trunk; edge, his cloak's width behind him; back, where his
  // cloak hangs [shift, less width]; shield [narrowed to, shifted], under (from behind) the same; arm, his near shoulder in
  // from his side; step [along, down the field] his feet go; hand, blade, shaft: by the hold (unit-sprites-views.js); bow
  // [ahead, down]. For a horse: trunk (TRUNK), foot (FOOT), head [column, row], seat (the rider's column), rein (his weapon hand from it, his weapon carried and lowered), leg (his near
  // leg's), cloth [first column, width], lance [couched, carried].
  const hold = (guard, raise, cut, up, down) => ({ guard, salute: guard, raise, cut, stab: cut, thrust: cut, up, down });
  const way3 = (guard, raise, cut) => ({ guard, raise, cut, stab: cut, thrust: cut });
  const pole = (g, r, c) => way3([[g[0], g[1]], 0.62, [-g[0], -g[1]], 0.3], [[r[0], r[1]], 0.52, [-r[0], -r[1]], 0.36], [[c[0], c[1]], c[2], [-c[0], -c[1]], 0.3]);
  const TURN = {
    fs: { turn: 67.5, fan: 1, at: 'front', head: 1, eyes: [1], hair: 2, shade: 3, slim: 1, edge: 3, shield: [0.5, 3], arm: 2, step: [0.92, 0.18], bow: [8, 0],
      hand: hold([2, 3], [-4, 0], [5, 2], [-2, 0], [-2, 0]), blade: way3([0.7, -1, 1], [-1, -0.35, 1], [1, 0.18, 1]), shaft: pole([1, -0.24], [1, 0.05], [1, 0.18, 0.62]),
      headAt: [10, -9], seat: -1, rein: [2, 3], leg: -2, cloth: [-6, 9], lance: [[13, 2], [8, -10]] },
    fq: { turn: 45, fan: 2, at: 'front', head: 1, eyes: [0, 2], hair: 1, shade: 2, slim: 0, edge: 2, shield: [0.72, 2], arm: 1, step: [0.75, 0.45], bow: [7, 1],
      hand: hold([-4, 3], [-4, 0], [4, 3], [-3, 0], [-3, 0]), blade: way3([-0.05, -1, 1], [-1, -0.45, 1], [1, 0.4, 1]), shaft: pole([1, -0.3], [1, 0.15], [1, 0.4, 0.62]),
      headAt: [9, -9], seat: -2, rein: [-5, 1], leg: -2, cloth: [-6, 8], lance: [[12, 5], [6, -11]] },
    ff: { turn: 22.5, fan: 3, at: 'front', head: 0, eyes: [0, 2], hair: 1, shade: 1, slim: 0, edge: 1, shield: [0.86, 1], arm: 0, step: [0.4, 0.7], bow: [5, 2],
      hand: hold([-5, 3], [-5, 0], [2, 3], [-4, 0], [-4, 0]), blade: way3([-0.12, -1, 1], [-0.95, -0.6, 1], [0.75, 0.75, 0.75]), shaft: pole([0.12, -1], [0.6, 0.6], [0.75, 0.8, 0.42]),
      headAt: [5, -7], seat: -1, rein: [-6, -3], leg: -5, cloth: [-7, 5], lance: [[7, 8], [3, -12]] },
    bs: { turn: 112.5, fan: 1, at: 'back', head: 1, cheek: 2, hair: 3, shade: 3, slim: 1, back: [-2, 2], under: [0.45, 3], arm: 2, step: [0.92, -0.18], bow: [8, -2],
      hand: hold([4, 3], [0, 0], [6, 1], [1, 0], [1, 0]), blade: way3([0.7, -1, 1], [-0.9, -0.6, 1], [1, -0.2, 1]), shaft: pole([1, -0.45], [1, -0.18], [1, -0.2, 0.62]),
      headAt: [9, -11], seat: -1, rein: [4, 3], leg: -2, cloth: [-5, 9], lance: [[13, -2], [8, -11]] },
    bq: { turn: 135, fan: 2, at: 'back', head: 1, cheek: 1, hair: 4, shade: 2, slim: 0, back: [-1, 1], under: [0.75, 1], arm: 1, step: [0.75, -0.45], bow: [7, -1],
      hand: hold([4, 3], [1, 0], [6, 1], [2, 0], [2, 0]), blade: way3([0.4, -1, 1], [-0.8, -0.8, 1], [1, -0.45, 1]), shaft: pole([1, -0.7], [1, -0.35], [1, -0.45, 0.62]),
      headAt: [8, -12], seat: 0, rein: [4, 3], leg: -2, cloth: [-4, 8], lance: [[12, -5], [6, -11]] },
    bb: { turn: 157.5, fan: 3, at: 'back', head: 0, cheek: 1, hair: 4, shade: 1, slim: 0, back: [0, 0], under: [0.88, 0], arm: 0, step: [0.4, -0.7], bow: [5, -3],
      hand: hold([4, 3], [3, 0], [5, 0], [4, 0], [4, 0]), blade: way3([0.2, -1, 1], [-0.4, -1, 1], [0.7, -0.9, 0.9]), shaft: pole([0.6, -1], [0.6, -0.7], [0.7, -0.9, 0.6]),
      headAt: [4, -12], seat: 0, rein: [4, 3], leg: 3, cloth: [-6, 12], lance: [[7, -9], [3, -13]] },
  };

  // The ones between: half way from one to the next, or as far again past the last. like: the one of the six it is drawn as,
  // where the six differ in kind.
  const SMOOTH = { turn: 1, step: 1, blade: 1, shaft: 1 };
  const _mix = (a, b, t, soft) => (Array.isArray(a) ? a.map((v, i) => _mix(v, b[i], t, soft)) : typeof a === 'number' ? (soft ? a + (b - a) * t : R(a + (b - a) * t)) : a && typeof a === 'object' ? Object.fromEntries(Object.keys(a).map(k => [k, _mix(a[k], b[k], t, soft || SMOOTH[k])])) : a);
  function _between(A, B, t, like) {
    const a = TURN[A], b = TURN[B], q = {};
    for (const k in a) q[k] = k === 'eyes' ? TURN[like].eyes : k === 'shield' || k === 'under' ? [a[k][0] + (b[k][0] - a[k][0]) * t, R(a[k][1] + (b[k][1] - a[k][1]) * t)] : t < 0 && (k === 'hand' || SMOOTH[k] && k !== 'step') ? a[k] : _mix(a[k], b[k], t, SMOOTH[k]);
    return Object.assign(q, { like, hair: Math.min(q.hair, TURN[like].hair), shade: Math.min(q.shade, 3) });
  }
  ['f', 'b'].forEach(w => {
    const [s, q, e] = [w + 's', w + 'q', w === 'f' ? 'ff' : 'bb'];
    [s, q, e].forEach(n => { TURN[n].like = n; });
    TURN[w + 1] = _between(s, q, -0.5, s); TURN[w + 3] = _between(s, q, 0.5, q); TURN[w + 5] = _between(q, e, 0.5, q); TURN[w + 7] = _between(e, q, -0.5, e);
  });

  // The same turns for a man going to the left (TURN.fqL …; docs/features/Implemented/weapons-in-pixels.md, "In his right hand"). His picture
  // is mirrored, so here he is painted left-handed: mirrored, he holds his weapon in his right hand again. His weapon arm is
  // the far one, painted before his body, his weapon ahead of him or past his shoulder; his shield is on the near arm, over
  // his body, seen from its face. shield, from behind too [narrowed to, shifted from its place in the front view]; under: at
  // his back's far edge, almost square on; seat's shieldAt and hand [carried, lowered]: a rider's.
  const LEFT = {
    fs: { hand: hold([5, 3], [-1, -1], [7, 2], [2, 0], [3, 0]), shield: [0.95, -2], shieldAt: -3, rein: [5, 6], blade: { guard: [0.5, -1, 1] } },
    fq: { hand: hold([5, 3], [3, -1], [7, 3], [3, 0], [4, 0]), shield: [0.92, -4], shieldAt: -4, rein: [5, 6], blade: { raise: [-0.35, -1, 1], guard: [0.2, -1, 1] } },
    ff: { hand: hold([4, 3], [4, 0], [5, 3], [4, 0], [4, 0]), shield: [0.95, -6], shieldAt: -6, rein: [4, 4], blade: { raise: [0.25, -1, 1], guard: [0.12, -1, 1] } },
    bs: { hand: hold([6, 2], [-1, -1], [7, 1], [1, 0], [3, 0]), shield: [0.8, -2], shieldAt: 0, rein: [5, 6] },
    bq: { hand: hold([3, 0], [-4, 0], [5, -1], [-4, 0], [-5, 0]), shield: [0.6, 0], shieldAt: 2, rein: [2, 4], blade: { raise: [-0.3, -1, 1] } },
    bb: { hand: hold([-6, 2], [-6, 0], [-6, 1], [-6, 0], [-6, 0]), shield: [0.6, 1], under: [0.88, 7], shieldAt: 3, rein: [-5, -5], blade: { raise: [-0.25, -1, 1], guard: [-0.2, -1, 1], cut: [-0.2, -1, 1] }, shaft: pole([-0.15, -1], [-0.3, -1], [-0.15, -1, 0.6]) },
  };
  Object.keys(TURN).forEach(k => {
    const w = k[0], [s, q, e] = [w + 's', w + 'q', w + w], [A, B, t] = { 1: [s, q, -0.5], 3: [s, q, 0.5], 5: [q, e, 0.5], 7: [e, q, -0.5] }[k[1]] || [k, k, 0], a = LEFT[A], b = LEFT[B], T = TURN[k], q0 = LEFT[T.like], n = x => t < 0 ? a[x] : _mix(a[x], b[x], t);
    TURN[k + 'L'] = Object.assign({}, T, { left: true, hand: n('hand'), rein: n('rein'), shieldAt: n('shieldAt'), under: q0.under || T.under, shield: [a.shield[0] + (b.shield[0] - a.shield[0]) * t, R(a.shield[1] + (b.shield[1] - a.shield[1]) * t)],
      blade: Object.assign({}, T.blade, q0.blade), shaft: q0.shaft || T.shaft });
  });

  // A part painted shifted by dx, or narrowed about column cx (a round or long shield turned edge on).
  const shifted = (ctx, dx, fn) => { ctx.translate(dx, 0); fn(ctx); ctx.translate(-dx, 0); };
  function narrow(ctx, cx, k) {
    const M = c => { const d = c - cx; return cx + (d < 0 ? -R(-d * k) : R(d * k)); };
    return { set fillStyle(c) { ctx.fillStyle = c; }, get fillStyle() { return ctx.fillStyle; }, set globalAlpha(a) { ctx.globalAlpha = a; }, get globalAlpha() { return ctx.globalAlpha; },
      translate(a, b) { ctx.translate(a, b); }, fillRect(x, y, w, h) { const a = M(x), b = M(x + w); if (b > a) ctx.fillRect(a, y, b - a, h); } };
  }

  // Where each foot is: [ahead of him, off the ground], near then far, by the side's own gait or pose.
  function _feet(frame, light) {
    let P = POSES[frame] || POSES.stand;
    if (light && P.L) P = P.L;
    if (P.gait && II.spriteGait) {
      const G = II.spriteGait.GAITS[P.gait.kind], foot = u => { u = (u % 1 + 1) % 1; if (u < G.duty) return [G.reach * (1 - 2 * u / G.duty), 0]; const s = (u - G.duty) / (1 - G.duty), e = s * s * (3 - 2 * s); return [G.reach * (2 * e - 1), G.lift * Math.sin(Math.PI * s)]; };
      return [foot(P.gait.ph), foot(P.gait.ph + 0.5)];
    }
    const L = P.legs || [0, 0, 0, 0];
    return [[L[1] * 1.2, L[3]], [L[0] * 1.2, L[2]]];
  }
  // His legs' own columns: how far apart his hips stand across the picture, and how much of his stride goes across it. Near
  // the side they pass each other, as in the side view; on the diagonal and nearer the front or back they keep each to its
  // own column and the stride shows down the field and in the lift, never one leg laid on the other. (Hips 3 px apart with three quarters of the stride
  // across: one step laid both legs on each other, the next swung them wide — they swelled and shrank as he marched.)
  const GAP = { s: [1, 0.92], q: [4, 0.3], f: [4, 0.14], b: [4, 0.14] };
  function _legs(ctx, x, top, bottom, fh, leg, foot, frame, Q, light, shins) {
    const F = _feet(frame, light), way = Q.step[1], [gap, along] = GAP[Q.like[1]], h0 = x - 1 - R(gap / 2);
    // (the far leg first, a row up the field; the near one over it)
    [1, 0].forEach(i => {
      const f = F[i], hx = h0 + (i ? gap : 0), a0 = R(f[0] * along), ax = hx + (gap < 3 ? a0 : i ? Math.max(0, a0) : Math.min(0, a0)), dy = R(f[0] * way) - (i ? 1 : 0), end = bottom + Math.min(1, dy) - R(f[1]), c = i ? sh(leg, -0.26) : leg, fc = i ? sh(foot, -0.26) : foot;
      const n = Math.max(1, end - fh - top);
      for (let r = 0; r <= n; r++) { const a = R(hx + (ax - hx) * r / n); px(ctx, a, top + r, 2, 1, c); if (!i) px(ctx, a, top + r, 1, 1, sh(c, 0.12)); }
      if (shins) px(ctx, ax, end - fh - 2, 2, 3, i ? sh(shins.mid, -0.15) : shins.lit);
      px(ctx, ax, end - fh + 1, gap < 3 || i ? 3 : 2, fh, fc);
    });
  }

  // The body, head and kit of a man of draw class cls, his anchor at (x, y). mounted: his seat, no legs.
  function _man(ctx, fac, cls, x, y, v, f, list, o) {
    const p = fac.pal, back = f.view === 'back', vw = f.view, g = GEO[cls] || GEO.heavy, tier = _tierOf(v), T = II.spriteTouches, heavy = g === GEO.heavy, c = heavy ? p.armor : p.tunic, Q = f.q, H = Q.head, x0 = g.x0 + Q.slim;
    const e = { f, list }, touch = (at, X) => T && T.paint(at, vw, fac.id, o && o.cls || cls, tier, ctx, p, X != null ? X : x, y, e), pc = heavy ? 'heavy' : cls === 'light' ? 'light' : 'arc';
    const parts = (test, fn) => list.forEach(n => { const q = V.part(pc, n); if (q && !q.legs && test(n, q)) fn(n, q); });
    const isShield = n => /^shield_/.test(n), isWpn = n => /^(sword|spear|pike|axe|club|javelin|blade|falx|rhomphaia|lance|hasta|sling|kopis)/.test(n);
    const cloak = tier > 1 && !(T && T.worn(fac.id, cls, tier).chest.includes('pelt')) && (heavy || tier > 2);
    const armed = !(cls === 'bellybow' || (cls === 'arc' && !list.includes('sling') && !list.includes('javelin_throw') && !f.dagger)), square = Q.like === 'bb';
    if (Q.left && armed && f.arm !== 'none') weapon();
    // what is behind him: the shield's back, a cloak's far edge
    if (back && (!Q.left || square)) parts(isShield, (n, q) => { if (q.backUnder) q.backUnder(narrow(ctx, x - 4, Q.under[0]), p, x + Q.under[1], y, f); });
    else if (!back && cloak) { px(ctx, x + x0 - Q.edge, y + g.t, Q.edge, tier > 2 ? 12 : 8, p.cloak); px(ctx, x + x0 - Q.edge, y + g.t, 1, tier > 2 ? 12 : 8, sh(p.cloak, -0.25)); }
    parts((n, q) => !q.body && !isShield(n) && !isWpn(n), (n, q) => { const u = q[vw + 'Under']; if (u) u(ctx, p, x, y, f); });
    // the trunk: its near side in the light, the far one turned from it
    const w = g.w - Q.slim;
    px(ctx, x + x0, y + (heavy ? 1 : g.t), w, heavy ? 3 : 5, p.tunic);
    if (heavy) { px(ctx, x + x0, y + g.t, w, 5, c); }
    px(ctx, x + x0, y + g.t + (heavy ? 1 : 0), w - Q.shade, 1, sh(c, back ? 0.05 : 0.16));
    touch('cloth');
    parts((n, q) => q.body || (heavy && !HEAD.test(n) && !isShield(n) && !isWpn(n) && !/^cloak/.test(n)), (n, q) => { if (q[vw]) q[vw](ctx, p, x, y, f); });
    px(ctx, x + x0, y + g.belt, w, 1, heavy ? BELT : cls === 'light' ? BELT : p.accent);
    for (let i = 0; i < Q.shade; i++) px(ctx, x + x0 + w - 1 - i, y + g.t + (i ? 1 : 0), 1, g.hem - g.t - (i ? 2 : 0), sh(c, [-0.32, -0.14, -0.08][i]));
    touch('chest');
    // the head, turned a pixel round
    const hx = x + H, hy = y + g.hd;
    px(ctx, hx - 1, y + g.hd + 5, 3, 1, sh(p.skin, -0.14));
    px(ctx, hx - 2, hy, 5, 5, p.skin);
    if (back) { px(ctx, hx - 2, hy, 5 - Q.cheek, 4, _hair(p)); px(ctx, hx - 2, hy, 5, 1, _hair(p)); px(ctx, hx - 2, hy + 4, 1, 1, sh(p.skin, -0.1)); }
    else { px(ctx, hx - 2, hy, Q.hair, Q.head ? 4 : 2, _hair(p)); Q.eyes.forEach(a => px(ctx, hx + a, hy + 2, 1, 1, EYE)); px(ctx, hx + 1, hy + 3, 1, 1, sh(p.skin, -0.14)); px(ctx, hx - 1, hy + 4, 1, 1, sh(p.skin, -0.12)); }
    touch('face', hx);
    if (cloak && back) { const n = tier > 2 ? 11 : 7, k = p.cloak, a = x + g.x0 + Q.back[0], b = g.w - Q.back[1]; px(ctx, a, y + g.t - 1, b, n, k); px(ctx, a, y + g.t - 1, 1, n, sh(k, 0.14)); px(ctx, a + b - 1, y + g.t - 1, 1, n, sh(k, -0.28)); px(ctx, a + 3, y + g.t + 1, 1, n - 2, sh(k, -0.15)); if (tier > 2) px(ctx, a, y + g.t + n - 2, b, 1, GOLD); }
    parts((n, q) => /^cloak/.test(n) && !q.body, (n, q) => { if (q[vw]) shifted(ctx, /hooded/.test(n) ? H : back ? Q.back[0] : 0, () => q[vw](ctx, p, x, y, f)); });      // (a hood, then the face in it)
    // (his head's kit, and what the light foot have besides: a hood, a collar, woad)
    parts((n, q) => !q.body && !/^cloak/.test(n) && (HEAD.test(n) || (!heavy && !isShield(n) && !isWpn(n))), (n, q) => { if (q[vw]) shifted(ctx, H, () => q[vw](ctx, p, x, y, f)); });
    touch('over', hx);
    // the shield before him, narrower; then the near arm and what it holds
    if (Q.left && f.arm !== 'none') { const c0 = x + (back ? -g.x0 - 1 - Q.arm : g.x0 + Q.arm); px(ctx, c0, y + g.t, 1, 3, heavy ? sh(p.armor, -0.12) : p.skin); }   // (the near arm, his shield on it)
    if ((back ? Q.left && !square : true) && f.arm !== 'none') parts(isShield, (n, q) => {
      const cx = x + 3 + Q.shield[1], s = Q.shield[1]; if (q.front) q.front(narrow(ctx, cx, Q.shield[0]), p, x + s, y, back ? Object.assign({}, f, { view: 'front' }) : f);
      if (T && T.shieldPainted(fac.id, cls, tier)) { const b = V.shieldBox(cls, Object.assign({}, f, { view: 'front' }), 5, 9); px(ctx, x + s + b.x + 2, y + b.y + 1, 1, 1, GOLD); px(ctx, x + s + b.x + 2, y + b.y + 7, 1, 1, GOLD); }
    });
    if (cls === 'bellybow') { if (f.arm !== 'none') _bellyBow(ctx, x, y, back, f, p); return; }
    if (cls === 'arc' && !list.includes('sling') && !list.includes('javelin_throw') && f.arm !== 'none' && !f.dagger) { _bow(ctx, fac, x, y, back, f); return; }
    if (Q.left && f.arm !== 'none') return;
    weapon();
    function weapon() {
      const h = V.hand(o && o.cls === 'cav' ? 'cav' : cls, f), far = Q.left ? (back ? g.x0 : -g.x0 - 1 - Q.slim) : 0, sx = Q.left ? x + far : x + (back ? -g.x0 - 1 - Q.arm : g.x0 + Q.arm), hxx = x + h.x, hyy = y + h.y, sl = heavy ? sh(p.armor, -0.12) : p.skin;
      if (f.arm === 'none' || f.arm === 'down') { px(ctx, sx, y + g.t, 1, 3, sl); px(ctx, sx, y + g.t + 3, 1, 2, p.skin); }
      else { const mx = R((sx + hxx) / 2), my = R((y + g.t + hyy) / 2); pxSeg(ctx, sx, y + g.t, mx, my, sl); pxSeg(ctx, mx, my, hxx, hyy, p.skin); }
      parts(isWpn, (n, q) => { if (q[vw]) q[vw](ctx, p, x, y, f); });
      if (h.line) px(ctx, hxx, hyy, 1, 1, sh(p.skin, -0.1));
    }
  }
  // The archer's bow, held out along his way: drawn, the string at his cheek and the arrow along his arm; else low.
  function _bow(ctx, fac, x, y, back, f) {
    const p = fac.pal, col = _kitFor(fac).bow, s = f.q.bow, drawn = f.bow === 'drawn';
    if (drawn) {
      const ax = x + s[0], ay = y - 2 + s[1];
      pxSeg(ctx, x + 1, y - 2, ax - 1, ay, p.skin); pxSeg(ctx, x - 2, y - 2, x - 4, y - 3, p.skin); px(ctx, x - 1, y - 4, 1, 1, p.skin); pxSeg(ctx, x - 3, y - 3, x - 1, y - 4, sh(p.skin, -0.12));
      pxSeg(ctx, ax - 1, ay - 7, ax + 1, ay - 3, col); px(ctx, ax + 1, ay - 2, 1, 4, sh(col, -0.15)); pxSeg(ctx, ax + 1, ay + 3, ax - 1, ay + 7, col);
      pxSeg(ctx, ax - 2, ay - 7, x - 1, y - 4, '#ddc090'); pxSeg(ctx, ax - 2, ay + 7, x - 1, y - 4, '#c8b080');
      pxSeg(ctx, x - 1, y - 4, ax + 2, ay, '#b8a070'); px(ctx, ax + 3, ay, 1, 1, '#e8e8e0');
      return;
    }
    const ax = x + Math.min(5, s[0] - 1), ay = y + 1;
    pxSeg(ctx, x + 2, y - 2, ax - 1, ay, p.skin); px(ctx, x - 3, y - 2, 1, 4, p.skin);
    pxSeg(ctx, ax - 1, ay - 6, ax + 1, ay - 2, col); px(ctx, ax + 1, ay - 2, 1, 4, sh(col, -0.15)); pxSeg(ctx, ax + 1, ay + 2, ax - 1, ay + 6, col); px(ctx, ax - 1, ay - 5, 1, 11, '#c8b080');
  }
  // The belly-bow on the diagonal: held level along his way, or its stock set on the ground before his feet and leant on.
  function _bellyBow(ctx, x, y, back, f, p) {
    const Q = f.q, s = R(Q.step[1] * 2.2), wood = '#7a5020', horn = '#3a2010', str = '#ddc090', hand = sh(p.skin, -0.15);
    if (f.span) {
      const gy = y + 9 + GROW.bellybow.T - f.up - (back ? 3 : 0), gx = x + 7, k = f.up > 1 ? 1 : 0;
      px(ctx, x + 1, y - 1, 1, 4, '#4a2c10'); pxSeg(ctx, x + 2, y + 1, gx, gy - 1, wood); pxSeg(ctx, x + 3, y + 1, gx + 1, gy - 1, sh(wood, 0.2));
      px(ctx, gx - 4, gy, 10, 1, horn); px(ctx, gx - 5, gy - 1 - k, 1, 1, horn); px(ctx, gx + 6, gy - 1 - k, 1, 1, horn); pxSeg(ctx, gx - 4, gy - 1, gx, gy - 3 - k, str); pxSeg(ctx, gx, gy - 3 - k, gx + 5, gy - 1, str);
      pxSeg(ctx, x - 1, y - 1, x + 3, y + 3, p.skin); px(ctx, x + 4, y + 4, 1, 1, hand);
      return;
    }
    const ex = x + 2 + Q.bow[0], ey = y + 1 + R(Q.step[1] * 6.5);
    px(ctx, x - 1, y - 1, 1, 4, '#4a2c10'); pxSeg(ctx, x, y + 1, ex, ey, wood); pxSeg(ctx, x, y, ex, ey - 1, sh(wood, 0.2));
    pxSeg(ctx, ex - 1, ey - 4, ex + 1, ey, horn); pxSeg(ctx, ex + 1, ey, ex - 1, ey + 4, horn);
    pxSeg(ctx, ex - 1, ey - 4, x + 4, y + s, str); pxSeg(ctx, x + 4, y + s, ex - 1, ey + 4, str);
    if (f.bow === 'drawn' || f.lay) { pxSeg(ctx, x + 4, y - 1 + s, ex + 2, ey - 1, '#cccccc'); }
    pxSeg(ctx, x - 2, y - 2, x + 1, y + 1, p.skin); px(ctx, x + 1, y + 1, 1, 1, hand); px(ctx, x + 5, y + 2 + s, 1, 1, hand);
  }
  function foot(ctx, fac, cls, x, y, v, f) {
    const p = fac.pal, g = GEO[cls], G = GROW[cls], back = f.view === 'back', heavy = g === GEO.heavy, look = cls === 'triarius' ? { look: 'uu_triarius' } : cls === 'bellybow' ? { look: 'uu_bellybow' } : null;
    v = look ? Object.assign({}, v, look) : v;
    const list = _partsFor(fac, heavy ? 'heavy' : cls === 'light' ? 'light' : 'arc', v), T = II.spriteTouches, fr = (v && v.frame) || 'stand';
    ctx.translate(0, -G.T);
    if (f.knee && II.spriteSpecials) { ctx.translate(0, 6); II.spriteSpecials.kneeling(ctx, x, y + 6, p.leather, sh(p.leather, -0.35), back); if (f.dip) ctx.translate(0, 1); }
    else _legs(ctx, x, y + g.l0 + G.B, y + g.l1 + G.T, g.fh, heavy ? p.legs || p.leather : list.includes('trousers_plain') ? p.leather : list.includes('trousers_check') ? p.cloak : list.includes('torso_bare') ? _trousersOf(p) : p.skin, sh(p.leather, -0.3), fr, f.q, !heavy, T && T.greaves(fac.id, cls, _tierOf(v)));
    const dx = f.arm === 'stab' || f.arm === 'cut' ? 1 : f.arm === 'raise' ? -1 : 0, up = f.knee ? 0 : f.up;
    ctx.translate(dx, up);
    const hem = !heavy && list.includes('torso_bare') ? _trousersOf(p) : p.tunic;
    px(ctx, x + g.x0 + f.q.slim, y + g.hem, g.w - f.q.slim, G.B + 1, hem); px(ctx, x + g.x0 + g.w - 1, y + g.hem, 1, G.B + 1, sh(hem, -0.25));
    _man(ctx, fac, cls, x, y, v, f, list);
    ctx.translate(-dx, -up);
    if (f.knee) ctx.translate(0, -6 - (f.dip ? 1 : 0));
    ctx.translate(0, G.T);
  }

  // ── The horse and its rider ──────────────────────────────────────────────────────────────────────────
  // Rows [row, first, last] of a horse's trunk: coming, the breast low and near at the right, the rump up behind it; going,
  // the quarters low and near at the left, the shoulder up beyond.
  const TRUNK = {
    side: [[-3, -8, 6], [-2, -9, 7], [-1, -10, 8], [0, -10, 8], [1, -10, 8], [2, -10, 8], [3, -10, 7], [4, -9, 6], [5, -4, 1]],
    chest: [[-3, -3, 3], [-2, -4, 4], [-1, -5, 5], [0, -5, 5], [1, -6, 6], [2, -6, 6], [3, -6, 6], [4, -5, 5], [5, -5, 5], [6, -4, 4]],
    rump: [[-4, -3, 3], [-3, -5, 5], [-2, -6, 6], [-1, -7, 7], [0, -7, 7], [1, -7, 7], [2, -7, 7], [3, -7, 7], [4, -6, 6], [5, -6, 6], [6, -5, 5]],
    fq: [[-5, -7, -3], [-4, -9, -1], [-3, -10, 2], [-2, -10, 5], [-1, -10, 7], [0, -10, 8], [1, -9, 8], [2, -9, 8], [3, -8, 8], [4, -6, 8], [5, -3, 7], [6, 0, 6]],
    bq: [[-5, 0, 6], [-4, -5, 7], [-3, -8, 8], [-2, -10, 8], [-1, -11, 8], [0, -11, 8], [1, -11, 8], [2, -11, 7], [3, -11, 6], [4, -10, 3], [5, -9, -2]],
  };
  // (half way between two of them, row by row)
  function half(A, B) {
    const out = [], of = (T, r) => T.find(q => q[0] === r), lo = Math.min(A[0][0], B[0][0]), hi = Math.max(A[A.length - 1][0], B[B.length - 1][0]);
    for (let r = lo; r <= hi; r++) { const a = of(A, r), b = of(B, r); if (a && b) out.push([r, R((a[1] + b[1]) / 2), R((a[2] + b[2]) / 2)]); else if (a || b) { const c = a || b, m = (c[2] - c[1]) >> 2; if (c[2] - c[1] > 4) out.push([r, c[1] + m, c[2] - m]); } }
    return out;
  }
  TRUNK.fs = half(TRUNK.side, TRUNK.fq); TRUNK.ff = half(TRUNK.fq, TRUNK.chest); TRUNK.bs = half(TRUNK.side, TRUNK.bq); TRUNK.bb = half(TRUNK.bq, TRUNK.rump);
  TRUNK.f1 = half(TRUNK.side, TRUNK.fs); TRUNK.f3 = half(TRUNK.fs, TRUNK.fq); TRUNK.f5 = half(TRUNK.fq, TRUNK.ff); TRUNK.f7 = half(TRUNK.ff, TRUNK.chest);
  TRUNK.b1 = half(TRUNK.side, TRUNK.bs); TRUNK.b3 = half(TRUNK.bs, TRUNK.bq); TRUNK.b5 = half(TRUNK.bq, TRUNK.bb); TRUNK.b7 = half(TRUNK.bb, TRUNK.rump);
  const FOOT = { fq: [[-8, 9], [-4, 8], [6, 10], [2, 11]], bq: [[-8, 11], [-3, 10], [6, 8], [3, 9]],
    fs: [[-9, 10], [-5, 9], [5, 10], [3, 11]], ff: [[-5, 9], [-1, 8], [4, 10], [-2, 11]], bs: [[-9, 11], [-5, 10], [4, 9], [5, 10]], bb: [[-6, 11], [1, 11], [4, 8], [0, 8]] };   // (near hind, far hind, far fore, near fore: column, the row it stands on)
  /** A table of the six filled in for the ones between ([…] of numbers each); low: the lowest row a foot may stand on. */
  function fill(T, low) { ['f', 'b'].forEach(w => { const s = T[w + 's'], q = T[w + 'q'], e = T[w === 'f' ? 'ff' : 'bb']; T[w + 1] = _mix(s, q, -0.5); T[w + 3] = _mix(s, q, 0.5); T[w + 5] = _mix(q, e, 0.5); T[w + 7] = _mix(e, q, -0.5); if (low != null) [1, 3, 5, 7].forEach(k => T[w + k].forEach(f => { f[1] = Math.min(low, f[1]); })); }); return T; }
  fill(FOOT, 11);
  const HOOF = '#1a120c';
  // One leg of a beast on the diagonal: from (x + c, top) to its foot on row `row` of y, its step taken along his way.
  function _legAt(ctx, x, top, c, row, L, Q, col, w, foot, knee) {
    const ax = R(x + c + L[0] * Q.step[0]), ay = row + R(Math.max(-2, Math.min(0, L[0] * Q.step[1] * 0.9))) - R(L[1]), kx = R(x + c + L[0] * 0.35 + (L[1] > 1 ? knee || 1 : 0)), ky = R((top + ay) / 2);
    for (let k = 0; k < w; k++) { const q = k === 0 ? col : k === w - 1 ? sh(col, -0.14) : sh(col, -0.05); pxSeg(ctx, x + c + k, top, kx + k, ky, q); pxSeg(ctx, kx + k, ky, ax + k, ay - 1, q); }
    foot(ax, ay);
  }
  // The horse as a mount: `under` what is drawn before its rider, `over` what stands before him (coming, its neck and head).
  const HORSE = {
    seat: 0, state: (v, list) => II.spriteHorse.stateOf(v, II.spriteHorse.kit.barded(list)),
    under(ctx, o) {
      const { x, y, st, Q, id, back, p, coat, bard, full } = o, lit = sh(coat, 0.16), dk = sh(coat, -0.18), belly = sh(coat, -0.3), mane = sh(coat, -0.45), K = II.spriteHorse.kit, F = FOOT[id], T0 = TRUNK[id], rump = Math.min(...T0.map(t => t[1])), front = Math.max(...T0.map(t => t[2])), ch = front - 8, tx = Q.like === 'bb' ? x - 4 : x + rump;
      const leg = i => { const near = i === 0 || i === 3, top = y + (back && i > 1 ? 1 : 4) + st.ride, col = near ? sh(coat, -0.06) : sh(coat, -0.36); _legAt(ctx, x, top, F[i][0], y + F[i][1], st.legs[i], Q, col, 2, (a, b) => { if (near && K.dark(coat)) px(ctx, a, b - 2, 2, 2, '#a89c8c'); px(ctx, a, b, 2, 1, HOOF); }); if (near) px(ctx, x + F[i][0] - 1, top - 1, 3, 3, coat); };
      leg(1); leg(2); if (back) leg(3); else leg(0);
      ctx.translate(0, st.ride);
      if (back) this.neck(ctx, o);
      TRUNK[id].forEach(([r, a, b]) => { px(ctx, x + a, y + r, b - a + 1, 1, r > 4 ? belly : r > 2 ? dk : coat); px(ctx, x + b - 1, y + r, 2, 1, r > 2 ? belly : dk); });
      const s = st.fly > 0.5 ? (st.ph < 0.5 ? -1 : 0) : 0, tl = K.dark(coat) ? sh(coat, 0.2) : sh(coat, -0.5), tail = () => { px(ctx, tx + s, y - 1, 2, 3, tl); px(ctx, tx - 1 + s, y + 1, 3, 5, tl); px(ctx, tx - 1 + s * 2, y + 6, 2, 3, tl); px(ctx, tx + s, y + 1, 1, 4, sh(tl, 0.14)); };
      ctx.translate(0, -st.ride);
      if (back) { ctx.translate(0, st.ride); px(ctx, x + rump + 1, y - 2, 4, 1, lit); px(ctx, x + rump, y - 1, 3, 3, lit); if (Q.like !== 'bb') px(ctx, x + rump + 6, y + 1, 1, 4, dk); ctx.translate(0, -st.ride); leg(0); ctx.translate(0, st.ride); }
      else { ctx.translate(0, st.ride); px(ctx, x + rump + 1, y - 4, 5, 1, lit); px(ctx, x + rump, y - 3, 2, 2, lit); px(ctx, x + rump - 2, y - 2, 2, 3, tl); px(ctx, x + rump - 2, y + 1, 1, 3, tl); px(ctx, x + 2 + ch, y - 1, 5, 2, sh(coat, 0.1)); px(ctx, x + 1 + ch, y + 1, 1, 4, dk); ctx.translate(0, -st.ride); leg(3); ctx.translate(0, st.ride); }
      if (bard) {
        // its trapper: over the trunk and down to its knees (or its hooves), its hem along the ground as the horse stands
        const last = full ? 9 : 7, sw = st.fly > 0.1 ? R(Math.sin(st.ph * 2 * Math.PI)) : 0, T = {}; TRUNK[id].forEach(([r, a, b]) => { for (let c = a; c <= b; c++) if (T[c] == null) T[c] = r; });
        const a0 = rump - (back ? 0 : 1), a1 = front + 1, wide = a1 - a0, rise = 2.2 * Math.abs(Q.step[1]) / 0.45 * Math.min(1, wide / 20);
        for (let c = a0; c <= a1; c++) {
          const from = T[c] != null ? T[c] : T[c < 0 ? rump : front] + 2, end = last - R(Math.min(2.4, rise) * (back ? c - a0 : a1 - c) / wide);
          for (let r = from; r <= end; r++) K.scales(ctx, x + (r > 5 ? sw : 0), y, r, c, c, c === a1 || r > 5 ? sh(p.armor, -0.1) : p.armor);
          px(ctx, x + sw + c, y + end + 1, 1, 1, c & 1 ? sh(p.cloak, 0.12) : sh(p.cloak, -0.15));
          if (c === a0) for (let r = from; r <= end; r++) px(ctx, x + c + (r > 5 ? sw : 0), y + r, 1, 1, sh(p.armor, 0.18)); if (c === a1) for (let r = from; r <= end; r++) px(ctx, x + c + (r > 5 ? sw : 0), y + r, 1, 1, sh(p.armor, -0.36));
        }
        const e = back ? (Q.like === 'bb' ? 5 : Q.like === 'bs' ? -7 : -4) : Q.like === 'ff' ? -4 : Q.like === 'fs' ? 4 : 1; for (let r = 1; r <= last - 1; r++) px(ctx, x + e + (r > 5 ? sw : 0), y + r, 1, 1, sh(p.armor, -0.42));      // (the corner of it, side to breast or quarters)
      }
      if (back) tail();
      if (!back && !bard) { px(ctx, x + 2 + ch, y + 2, 7, 1, sh(p.leather, -0.15)); if (o.tier > 1) { const g = o.tier > 2 ? GOLD : '#b8bcc0'; px(ctx, x + 4 + ch, y + 3, 1, 1, g); px(ctx, x + 7 + ch, y + 3, 1, 1, g); } }
    },
    over(ctx, o) { if (!o.back) this.neck(ctx, o); },
    // its neck and head: beyond the rider going away, before him coming
    neck(ctx, o) {
      const { x, y, st, Q, back, p, coat, bard, tier } = o, n = R(st.nod + st.stretch * 0.6), hd = [Q.headAt[0], Q.headAt[1] + n], by = back ? -4 : -3, mane = sh(coat, -0.45), dk = sh(coat, -0.18), lit = sh(coat, 0.16), K = II.spriteHorse.kit, strap = sh(p.leather, -0.15), square = o.Q.like === 'ff' || o.Q.like === 'bb', nx = square ? 1 : 4;
      for (let i = 0; i <= 5; i++) { const a = R(x + nx + (hd[0] - nx - 1) * i / 5), b = R(y + by + (hd[1] + 2 - by) * i / 5), w = back ? 4 : 5; for (let j = 0; j < 2; j++) if (bard) K.scales(ctx, x, y, b + j - y, a - 1 - x, a + w - 2 - x, p.armor); else px(ctx, a - 1, b + j, w, 1, coat); px(ctx, a - 1, b, 1, 2, bard ? sh(p.armor, 0.3) : back ? sh(coat, -0.2) : mane); if (!back) px(ctx, a + 3, b, 1, 2, bard ? sh(p.armor, -0.3) : dk); }
      const X = x + hd[0], Y = y + hd[1], pl = sh(p.armor, 0.16);
      px(ctx, X - 1, Y - 2, 1, 2, coat); px(ctx, X + 2, Y - 2, 1, 2, sh(coat, -0.15));
      if (back) { px(ctx, X - 1, Y, 4, 3, bard ? p.armor : coat); px(ctx, X - 1, Y, 2, 3, bard ? pl : mane); px(ctx, X + 2, Y + 1, 3, 2, bard ? sh(p.armor, -0.1) : sh(coat, 0.05)); px(ctx, X + 5, Y + 2, 1, 2, dk); px(ctx, X + 3, Y + 1, 1, 1, tier > 2 ? GOLD : strap); }
      else if (square) {                                    // (its face, all but square on)
        const c = bard ? pl : sh(coat, 0.06);
        px(ctx, X - 1, Y, 5, 5, c); px(ctx, X, Y + 5, 4, 3, c); px(ctx, X, Y + 8, 4, 2, sh(coat, -0.14)); px(ctx, X + 1, Y + 2, 1, 5, bard ? sh(p.armor, 0.4) : lit); px(ctx, X, Y - 1, 3, 2, bard ? sh(p.armor, 0.3) : mane);
        px(ctx, X - 1, Y + 2, 1, 1, HOOF); px(ctx, X + 3, Y + 2, 1, 1, HOOF); px(ctx, X + 1, Y + 8, 1, 1, HOOF); px(ctx, X + 3, Y + 8, 1, 1, HOOF); px(ctx, X, Y + 6, 4, 1, tier > 2 ? GOLD : strap); if (tier > 2) px(ctx, X + 1, Y - 4, 1, 3, p.crestColor || p.cloak);
      } else {
        const c = bard ? pl : sh(coat, 0.06);
        px(ctx, X - 1, Y, 4, 3, c); px(ctx, X, Y + 3, 4, 2, c); px(ctx, X + 1, Y + 5, 4, 2, sh(coat, -0.12)); px(ctx, X + 1, Y + 1, 1, 4, bard ? sh(p.armor, 0.4) : lit); px(ctx, X + 2, Y + 5, 1, 1, sh(coat, -0.02));
        px(ctx, X, Y + 1, 1, 1, HOOF); px(ctx, X + 3, Y + 2, 1, 1, HOOF); px(ctx, X + 4, Y + 6, 1, 1, HOOF); px(ctx, X - 1, Y - 1, 3, 1, bard ? sh(p.armor, 0.3) : mane);
        px(ctx, X, Y + 4, 5, 1, tier > 2 ? GOLD : strap); if (tier > 2) px(ctx, X, Y - 4, 1, 3, p.crestColor || p.cloak);
      }
    },
  };
  // A rider and what he rides (M, a mount as HORSE): his near leg down its side, his body, his kit's head and shield, and his
  // spear, or his bow, along his way.
  function rider(ctx, fac0, x, y, v, f, M) {
    const HS = II.spriteHorse, K = HS.kit, look = v && v.look && UNIT_LOOKS[v.look], fac = K.facOf(fac0, look), p = fac.pal, back = f.view === 'back', vw = f.view, tier = _tierOf(v), list = _partsFor(fac, 'cav', v), Q = f.q, st = M.state(v, list), T = II.spriteTouches;
    const coat = (look && look.horse) || _kitFor(fac).horse, bard = K.barded(list) && M === HORSE, o = { x, y, st, Q, id: v.view.slice(0, 2), back, p, tier, coat, bard, full: list.includes('barding_full'), fac };
    M.under(ctx, o);                                                           // (left moved by its rise, st.ride)
    const cl = p.cloak, hem = tier > 2 ? GOLD : p.accent, cx = x + Q.cloth[0], cw = Q.cloth[1], L = K.legCols(p, fac, list);
    px(ctx, cx, y - 5, cw, 6, cl); px(ctx, cx, y - 5, cw, 1, sh(cl, 0.2)); px(ctx, cx + cw - 1, y - 4, 1, 5, sh(cl, -0.2)); px(ctx, cx, y + 1, cw, 1, hem); if (tier > 1) for (let i = 0; i < cw; i += 2) px(ctx, cx + i, y + 2, 1, 1, hem);
    const X = x + Q.seat, Y = y - HS.RISE, lx = X + Q.leg, hh = X + Q.head, armour = list.includes('armour_scale_cav') ? p.armor : list.includes('armour_linen') ? '#c8a870' : p.tunic, cloak = K.cloakOf(list, tier), len = cloak ? Math.min(cloak.len, 11) : 0, shield = f.arm !== 'none' && list.find(n => K.SHIELDS[n]);
    if (list.includes('gorytos')) { const q = sh(p.leather, 0.12); px(ctx, X - 5, y - 1, 3, 5, q); px(ctx, X - 5, y - 1, 3, 1, sh(q, 0.25)); px(ctx, X - 5, y - 3, 1, 2, '#5a3818'); }
    const bow = list.some(q => q === 'bow_horse'), left = Q.left && !bow;
    if (shield && back && (!left || Q.like === 'bb')) { const d = K.SHIELDS[shield]; pxOval(ctx, left ? X + Q.shieldAt : X - 8, y - 9, d[0] - 1, d[1], sh(p.shield, -0.35)); }
    px(ctx, lx - 1, y - 4, 4, 3, L.scale ? p.armor : p.tunic); px(ctx, lx, y - 1, 3, 3, L.c); px(ctx, lx, y - 1, 1, 3, L.l); px(ctx, lx + 1, y + 2, 2, 3, p.leather); px(ctx, lx + 1, y + 5, 3, 1, sh(p.leather, -0.3));
    if (L.scale) for (let r = -4; r < 2; r++) for (let c = 0; c < 3; c++) px(ctx, lx + c, y + r, 1, 1, (c + r) & 1 ? L.l : r & 1 ? L.d : L.c);
    if (!back && len) { px(ctx, X - 6, Y - 4, 2, len, cl); px(ctx, X - 7 - (st.fly > 0.5 ? 1 : 0), Y - 1, 2, Math.max(1, len - 3), sh(cl, -0.2)); if (cloak.hem) px(ctx, X - 7, Y - 4 + len - 1, 3, 1, cloak.hem); }
    const slung = list.includes('slung_javelin');
    if (slung && !back) _slungJavelin(ctx, p, X, Y - 4, Q.turn, left);
    if (left) arms();                                                          // (his weapon arm the far one)
    _man(ctx, Object.assign({}, fac, { pal: Object.assign({}, p, { armor: armour }) }), 'heavy', X, Y, Object.assign({}, v, { tier: 1 }), Object.assign({}, f, { arm: 'none' }), list.filter(n => /beard|moustache|torc/.test(n)), { cls: 'cav' });      // (his cloak and helmet the rider's, here)
    if (list.includes('armour_scale_cav')) for (let r = 0; r < 5; r++) for (let i = r % 2; i < 7; i += 2) px(ctx, X - 4 + i, Y - 4 + r, 1, 1, sh(p.armor, r % 2 ? 0.28 : -0.22));
    if (back && len) { const a = X - 4 + Q.back[0], b = 8 - Q.back[1]; px(ctx, a, Y - 5, b, len, cl); px(ctx, a, Y - 5, 1, len, sh(cl, 0.14)); px(ctx, a + b - 1, Y - 5, 1, len, sh(cl, -0.28)); if (cloak.hem) px(ctx, a, Y + len - 6, b, 1, cloak.hem); }
    if (slung && back) _slungJavelin(ctx, p, X, Y - 4, Q.turn, left);
    const mask = list.includes('helm_mask');
    if (!mask) K.helm(ctx, p, hh, y, vw);
    if (bard) K.aventail(ctx, p, hh, y, vw, mask);
    list.forEach(q => { if (K.HEAD.test(q)) { const e = V.part('cav', q); if (e && e[vw]) e[vw](K.wide(ctx, hh, y, 1), p, 0, 0, f); } });
    if (T) T.paint('over', vw, fac.id, 'cav', tier, ctx, p, hh, Y, { f, list });
    M.over(ctx, o);
    if (shield && (left ? Q.like !== 'bb' : !back)) { const d = K.SHIELDS[shield], a = left ? X + Q.shieldAt : X + 3; pxOval(ctx, a, y - 9, d[0] - 1, d[1], p.shield); px(ctx, a + 1, y - 7, 1, d[1] - 4, sh(p.shield, 0.16)); px(ctx, a + 2, y - 9 + (d[1] >> 1), 1, 1, p.accent); if (tier > 1) { const g = tier > 2 ? GOLD : p.accent; px(ctx, a + 2, y - 7, 1, 1, g); px(ctx, a + 2, y - 11 + d[1], 1, 1, g); } }
    if (!left) arms();
    function arms() {
      if (f.arm === 'none') return;
      const fr = (v && v.frame) || 'stand', low = /^cv_gc|atk1/.test(fr), hx = X + reinHand(Q, low)[0], hy = Y + (low ? 1 : 0), sl = sh(armour, -0.1), w = list.find(q => K.WPN.test(q));
      if (w === 'bow_horse') _bow(ctx, fac, X, Y + 1, back, f);
      else {
        const ax = X + (back === !left ? 3 : -3);
        if (left) { pxSeg(ctx, ax, Y - 4, ax, Y - 2, sl); pxSeg(ctx, ax, Y - 1, hx, hy, p.skin); } else if (back) { px(ctx, ax, Y - 4, 1, 3, sl); pxSeg(ctx, ax, Y - 1, hx + 1, hy, p.skin); } else { pxSeg(ctx, ax, Y - 4, ax + 1, Y - 1, sl); pxSeg(ctx, ax + 1, Y - 1, hx, hy, p.skin); }
        if (w && !(v && v.phalanx)) { const d = Q.lance[low ? 0 : 1], b = [R(-d[0] * 0.55), R(-d[1] * 0.55)]; pxSeg(ctx, hx + b[0], hy + b[1], hx + d[0], hy + d[1], '#6a4418'); px(ctx, hx + d[0], hy + d[1], 1, 1, '#e8e8e0'); px(ctx, hx + d[0] - (low ? 1 : 0), hy + d[1] + (low ? 0 : 1), 1, 1, '#c0c0b8'); px(ctx, hx, hy, 1, 1, sh(p.skin, -0.15)); }
      }
    }
    ctx.translate(0, -st.ride);
  }

  // A rider's weapon hand from his seat: [column, row], his weapon lowered or carried.
  const reinHand = (Q, low) => [Q.rein[low ? 1 : 0], low ? 1 : 0];

  /** A man of draw class cls on the diagonal, v.view one of TURN; false: no picture of it (the caller's nearest view). */
  function draw(ctx, fac, cls, x, y, v, pose) {
    if (!has(cls)) return false;
    const f = Object.assign({}, pose, { q: TURN[v.view] });
    if (cls === 'cav') rider(ctx, fac, x, y, v, f, HORSE);
    else if (cls === 'elephant' || cls === 'camel') II.spriteBeasts.quarter(ctx, fac, cls, x, y, v, f, rider);
    else foot(ctx, fac, cls, x, y, v, f);
    return true;
  }
  /** Whether draw class cls is drawn on the diagonal: every one is, grown (unit sprites v2). */
  const has = cls => UnitSprites.v2 && (cls === 'cav' || !!GEO[cls] || (!!II.spriteBeasts && (cls === 'elephant' || cls === 'camel')));
  // The ways a man may look on the screen, round from his right by way of the front. A turned one's name is its view and the
  // side it goes to; of: { view, dir, four } by name (four: the nearest of the four, where a picture is missing).
  const _QUARTER = ['1', 's', '3', 'q', '5', 'e', '7'], _round = (w, d) => _QUARTER.map(c => w + (c === 'e' ? w : c) + d);
  const WAYS = ['right', ..._round('f', 'r'), 'front', ..._round('f', 'l').reverse(), 'left', ..._round('b', 'l'), 'back', ..._round('b', 'r').reverse()], HOLD = 0.16;
  const OF = {};
  WAYS.forEach(w => { if (w.length === 3) { const r = w[2] === 'r'; OF[w] = { view: w.slice(0, 2), dir: r ? 1 : -1, four: /[fb57]/.test(w[1]) ? (w[0] === 'f' ? 'front' : 'back') : r ? 'right' : 'left' }; } });
  /** The way he looks of n (8, 16 or 32), by the way he faces: right (a) and toward you (b). The one he had is kept till another
   *  is clearly nearer. */
  function way(m, a, b, n) {
    const t = Math.atan2(b, a) / (2 * Math.PI) * n, was = m._way8, k = 32 / n;
    if (was != null) { let d = t - was; d -= n * Math.round(d / n); if (Math.abs(d) < 0.5 + HOLD) return WAYS[was * k]; }
    return WAYS[(m._way8 = ((Math.round(t) % n) + n) % n) * k];
  }

  /** Whether a man of draw class cls is painted anew going left, for his weapon to stay in his right hand (TURN's …L): the foot
   *  and the riders, not the archers, who hold the bow before them, nor the beasts. */
  const handed = cls => cls === 'heavy' || cls === 'light' || cls === 'triarius' || cls === 'cav';

  II.spriteQuarter = Object.assign(II.spriteQuarter || {}, { handed, reinHand, draw, way, OF, TURN, has, fill });
})();

;
// js/unit-sprites-shelf.js
/* ============================================================================
 * unit-sprites-shelf.js — the men's pictures in a 3D battle, on a shelf of a set size (II.spriteShelf;
 * docs/features/Implemented/unit-diagonals.md, "The shelf").
 *
 * A battle has some ten thousand pictures of its men: every appearance, from every way, in every frame. It shows one or two
 * thousand of them in any few seconds. So a 3D battle holds no sheet of them all: a texture of one size, on which a
 * picture is painted when a man first needs it, a few ms' worth a frame, in the place of one long unseen. Until his picture
 * is there a man keeps the last he was drawn with (battle-render.js _onShelf). How many ways the men are drawn from does
 * not change what it takes. The 2D field draws from a sheet made whole (unit-sprites.js _buildBattleAtlas).
 *
 * create({ w, h, light }) → a shelf, asked as a sheet is: get(fid, unitKey, rasterScale, fallen, variant) → the picture's
 * entry, a sheet's entry whose place is filled in once it has one (on). Besides:
 *   pin(e)       an entry kept for good (what a man falls back on, the fallen)
 *   attach(gl)   its texture, for the 3D view that reads it: every picture is painted anew
 *   begin()      a frame begins;  use(e) → e if it is there, and it is seen this frame, else null, and it is asked for
 *   work(ms)     paints what was asked for, that long at most → how many are still waiting
 *   close()
 * It is divided into blocks, each given to pictures of about one size; a block whose pictures are all long unseen is given
 * to another size.
 *
 * Load order: after unit-sprites.js.
 * ==========================================================================*/
(function () {
  'use strict';

  const BW = 256, BH = 128, GAP = 2;                        // a block; the px between two pictures (a shrunk copy reads past its edge)
  const KEEP = 4;                                           // the frames a picture unseen is safe
  const up = (v, k) => Math.ceil(v / k) * k;

  function create(o) {
    const US = window.UnitSprites, entries = new Map(), pinned = [], sizes = new Map(), blocks = [], easels = new Map();
    let asked = [], tick = 1, gl = null, tex = null, dirty = false;
    const image = { width: o.w, height: o.h, shelf: null };
    const stats = { entries: 0, width: o.w, height: o.h, approxBytes: o.w * o.h * 4, buildMs: 0, painted: 0, waiting: 0 };

    function reset() {
      sizes.clear(); blocks.length = 0; asked = [];
      for (let y = 0; y + BH <= o.h; y += BH) for (let x = 0; x + BW <= o.w; x += BW) blocks.push({ x, y, size: null, slots: [] });
      entries.forEach(e => { e.on = e.asked = false; });
    }
    const age = s => (s.e ? s.e.t : 0);
    const off = s => { if (s.e) { s.e.on = false; s.e = null; } };
    function give(b, Z) {
      b.slots.forEach(off);
      if (b.size) b.size.slots = b.size.slots.filter(s => s.b !== b);
      b.size = Z; b.slots = [];
      for (let y = 0; y + Z.H <= BH; y += Z.H) for (let x = 0; x + Z.W <= BW; x += Z.W) b.slots.push({ b, x: b.x + x, y: b.y + y, e: null });
      Z.slots.push(...b.slots);
      return b.slots[0];
    }
    // A place for a picture W × H (its art and its light map side by side): one free of its size, a free block, or what is
    // longest unseen, a picture of its size or a whole block; null while all of them are in use.
    function place(W, H) {
      const key = W << 10 | H;
      let Z = sizes.get(key), old = null, b = null, bt = Infinity;
      if (!Z) sizes.set(key, Z = { W, H, slots: [] });
      for (const s of Z.slots) { if (!s.e) return s; if (!old || age(s) < age(old)) old = s; }
      for (const q of blocks) {
        if (!q.size) return give(q, Z);
        let t = 0;
        for (const s of q.slots) if (age(s) > t) t = age(s);
        if (t < bt) { b = q; bt = t; }
      }
      const limit = tick - KEEP;
      if (bt < limit && (!old || bt <= age(old))) return give(b, Z);
      if (old && age(old) < limit) { off(old); return old; }
      return bt < limit ? give(b, Z) : null;
    }
    // One picture painted and put in its place. False: no place for it now.
    function paint(e) {
      const r = e.of, a = _artOf(r);
      if (!a) { e.none = true; return true; }
      const w = a.width, h = a.height, to = w + GAP, W = up(to * 2, 16), H = up(h + GAP, 8);   // (to: its light map, GAP px on from it — battle-rts-3d.js keep)
      if (W > BW || H > BH) { console.warn('[men] a picture too large for the shelf:', r.unitKey, w, h); e.none = true; return true; }
      const s = place(W, H);
      if (!s) return false;
      let I = easels.get(W << 10 | H);
      if (!I) easels.set(W << 10 | H, I = new ImageData(W, H));
      const D = new Uint32Array(I.data.buffer);
      D.fill(0);
      for (let y = 0, i = 0; y < h; y++) {
        for (let x = 0, t = (y + 1) * W + 1; x < w; x++, i++, t++) if (a.px[i]) { D[t] = a.px[i]; if (a.white[i]) D[t + to] = (a.white[i] << 24 | 0xffffff) >>> 0; }
      }
      if (o.light) {
        II.battleLight.bake(I, [{ sx: 1, sy: 1, wx: to + 1, w, h, pal: US.mergeFaction(r.fid).pal, view: (r.variant && r.variant.view) || null, fallen: r.fallen,
          hide: r.unitKey === 'elephant' || r.unitKey === 'camel' }], o.light);
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, s.x, s.y, gl.RGBA, gl.UNSIGNED_BYTE, I);
      s.e = e; e.on = true;
      if (e.t !== Infinity) e.t = tick;
      e.cell = a.cell; e.pad = a.pad; e.scale = a.scale; e.dx = a.dx; e.dy = a.dy; e.dw = a.dw; e.dh = a.dh;
      e.width = e.sw = w; e.height = e.sh = h; e.sx = s.x + 1; e.sy = s.y + 1; e.white.sx = s.x + to + 1; e.white.sy = s.y + 1;
      stats.painted++; dirty = true;
      return true;
    }
    function painting(fn) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      fn();
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (dirty) gl.generateMipmap(gl.TEXTURE_2D);
      dirty = false;
    }

    const shelf = image.shelf = {
      image, stats,
      cold: true,                                           // (only what is pinned is there: the 3D view fills it before its first frame)
      get(fid, unitKey, rasterScale, fallen, variant) {
        const of = { fid, unitKey, rasterScale, fallen: !!fallen, variant }, key = _keyOfRequest(of);
        let e = entries.get(key);
        if (!e) {
          entries.set(key, e = { of, image, on: false, asked: false, none: false, t: 0, cell: null, pad: 0, scale: 1, width: 0, height: 0,
            sx: 0, sy: 0, sw: 0, sh: 0, dx: 0, dy: 0, dw: 0, dh: 0, white: { sx: 0, sy: 0 } });
          stats.entries++;
        }
        return e;
      },
      pin(e) { if (e && e.t !== Infinity) { e.t = Infinity; pinned.push(e); } },
      attach(g) {
        gl = g;
        tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA8, o.w, o.h);
        reset();
        const t0 = performance.now();
        painting(() => pinned.forEach(paint));
        stats.buildMs = Math.round(performance.now() - t0);
        shelf.cold = true;
        return tex;
      },
      begin() { tick++; },
      use(e) {
        if (!e || e.none) return null;
        if (e.on) { if (e.t < tick) e.t = tick; return e; }
        if (!e.asked && gl) { e.asked = true; asked.push(e); }
        return null;
      },
      work(ms) {
        const list = asked, end = performance.now() + ms;
        let i = 0;
        asked = [];
        if (list.length) painting(() => { while (i < list.length && performance.now() < end && (list[i].on || paint(list[i]))) i++; });
        list.forEach(e => { e.asked = false; });            // (those it had no time or room for are asked for again by whoever still wants them)
        return (stats.waiting = list.length - i);
      },
      close() { entries.forEach(e => { e.on = false; }); if (gl) gl.deleteTexture(tex); gl = tex = null; asked = []; },
    };
    return shelf;
  }

  II.spriteShelf = Object.assign(II.spriteShelf || {}, { create });
})();

;
// js/unit-sprites-card.js
// ── The unit card's picture (docs/features/Implemented/unit-cards-v2.md, D) ─────────────────────────────────
// The dock's card at its art size, 34 × 50 px, shown at 2×:
//   - the people's own sky and land (TERRAIN, unit-sprites.js) in pixels: far hills, tufts in the grass
//   - their men by tier: one, a file of two, three under their standard (the battle's own sprites)
//   - the plate along the foot, the tier's numeral cut into it (the card writes its count beside it)
//   - the frame in the tier's metal: I bronze, II silver with rivets, III gold with a gem in its crest
// The warship's card the same way, its bow on the sea (paintShipCard); a card you haven't counted
// face down (paintBack). Pixels only (fillRect on whole pixels). II.unitSprites.paintCard,
// paintShipCard, paintBack. Loaded after unit-sprites.js; the ship comes from naval-ship.js.
(function () {
  const W = 34, H = 50, PLATE = 39, HZ = 24;   // the card, the plate's top row, the horizon
  // Each tier's metal, darkest to brightest.
  const METAL = {
    1: ['#24160a', '#5a3a1c', '#8a5a2c', '#b8844a', '#e0b47a'],
    2: ['#1c2026', '#4a525c', '#7e8892', '#b8c2cc', '#eef3f8'],
    3: ['#2a1a00', '#6e4a06', '#b07e10', '#e2b434', '#fff0a8'],
  };
  // A hired unit's iron, whatever its tier (docs/features/Implemented/mercenaries-v2.md), and the coin in its crest.
  const IRON = ['#0a0a0c', '#232428', '#3a3c41', '#56595f', '#7c8087'];   // blackened, apart from II's silver
  const COIN = ['#5a3c06', '#b8860b', '#f0c850', '#fff2b0'];
  // A special's royal porphyry, every people's alike (docs/features/Implemented/unique-units.md §4a), the gold
  // star in its crest at every tier, and the ruby III sets in it.
  const PORPHYRY = ['#1c0612', '#46102a', '#741e44', '#a43c64', '#d47a9c'];
  const STAR = ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'];
  const POLE = '#4a2c12', GEM = ['#5a0a0a', '#c02020', '#ff8070'];
  const SHADE = { 2: [0.38], 3: [0.45, 0.45] };   // the men behind, darkened

  const px = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const rgb = h => { const n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)); };
  const BAYER = [[0, 0.5], [0.75, 0.25]];
  const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const seedOf = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h >>> 0; };
  // A ramp of colours down a span of rows, the steps dithered into each other.
  function band(g, x0, x1, y0, y1, ramp) {
    for (let y = y0; y <= y1; y++) {
      const f = (y - y0) / Math.max(1, y1 - y0) * (ramp.length - 1), i = Math.floor(f), t = f - i;
      for (let x = x0; x <= x1; x++) px(g, x, y, 1, 1, ramp[Math.min(ramp.length - 1, t > BAYER[y & 1][x & 1] ? i + 1 : i)]);
    }
  }

  // The ground. A minor takes the land of a great power of its culture; anyone else (a hired
  // band's kit) a plain sky over the neutral land, both tinted with its colours.
  const SKY = ['#3a5470', '#5e86a4', '#86aac0'];
  function landOf(key) {
    if (TERRAIN[key]) return TERRAIN[key];
    const FD = (typeof FACTION_DATA !== 'undefined') ? FACTION_DATA : {}, cult = FD[key] && FD[key].culture;
    if (cult) for (const k in TERRAIN) if (FD[k] && FD[k].culture === cult) return TERRAIN[k];
    return null;
  }
  function ground(g, key, dot, light) {
    let T = landOf(key);
    if (!T) {
      const l = light || '#aa8844', d = dot || '#554422';
      T = { sky: SKY.map(c => mix(c, l, 0.15)), gnd: TERRAIN.neutral.gnd.map(c => mix(c, d, 0.25)) };
    }
    const s = seedOf(String(key));
    band(g, 2, W - 3, 2, HZ - 1, T.sky);
    band(g, 2, W - 3, HZ, PLATE - 1, T.gnd);
    const hill = mix(T.gnd[0], T.sky[2], 0.45);
    for (let x = 2; x < W - 2; x++) {
      const h = 1 + Math.round(2.5 + 2 * Math.sin(x * 0.45 + (s % 7)) + hash(x, 0, s) * 1.2);
      px(g, x, HZ - h, 1, h, hill);
    }
    for (let i = 0; i < 26; i++) {
      const x = 2 + Math.floor(hash(i, 1, s) * (W - 4)), y = HZ + 2 + Math.floor(hash(i, 2, s) * (PLATE - HZ - 3));
      px(g, x, y, 1, 1, hash(i, 3, s) > 0.5 ? mix(T.gnd[0], '#ffffff', 0.18) : mix(T.gnd[2], '#000000', 0.3));
    }
  }

  // The frame: an outline, a bevel lit from the top left; II adds rivets, III a gem in the crest.
  // A hired unit's frame is iron, its crest a coin at every tier. `ramp`: another rim (a card's back).
  // `cw`: the card's width (a slim card's, SLIM; the crest kept in its middle).
  function frame(g, tier, hired, ramp, cw) {
    const m = ramp || (hired ? IRON : METAL[tier]), w = cw || W, d = (w - W) / 2;
    px(g, 0, 0, w, 1, m[0]); px(g, 0, H - 1, w, 1, m[0]); px(g, 0, 0, 1, H, m[0]); px(g, w - 1, 0, 1, H, m[0]);
    px(g, 1, 1, w - 2, 1, m[3]); px(g, 1, 1, 1, H - 2, m[3]);
    px(g, 1, H - 2, w - 2, 1, m[1]); px(g, w - 2, 1, 1, H - 2, m[1]);
    px(g, 1, 1, 1, 1, m[4]);
    if (tier >= 2) [[3, 3], [w - 4, 3]].forEach(([x, y]) => { px(g, x, y, 1, 1, m[4]); px(g, x + 1, y + 1, 1, 1, m[1]); });
    if (hired) {
      px(g, 13 + d, 0, 8, 5, m[0]); px(g, 14 + d, 0, 6, 4, m[2]);
      px(g, 16 + d, 0, 2, 1, COIN[2]); px(g, 15 + d, 1, 4, 2, COIN[1]); px(g, 16 + d, 3, 2, 1, COIN[0]);
      px(g, 16 + d, 1, 1, 1, COIN[3]); px(g, 15 + d, 1, 1, 1, COIN[2]); px(g, 17 + d, 2, 1, 1, COIN[0]);
    } else if (tier >= 3) {
      px(g, 13 + d, 0, 8, 4, m[0]); px(g, 14 + d, 0, 6, 3, m[2]); px(g, 14 + d, 0, 6, 1, m[4]);
      px(g, 16 + d, 1, 2, 2, GEM[1]); px(g, 16 + d, 1, 1, 1, GEM[2]); px(g, 17 + d, 2, 1, 1, GEM[0]);
    }
  }

  // A special's frame: the porphyry rim, II's rivets in gold, the star on a boss in the crest.
  function specialFrame(g, tier, cw) {
    const m = PORPHYRY, G = METAL[3], w = cw || W, d = (w - W) / 2;
    px(g, 0, 0, w, 1, m[0]); px(g, 0, H - 1, w, 1, m[0]); px(g, 0, 0, 1, H, m[0]); px(g, w - 1, 0, 1, H, m[0]);
    px(g, 1, 1, w - 2, 1, m[3]); px(g, 1, 1, 1, H - 2, m[3]);
    px(g, 1, H - 2, w - 2, 1, m[1]); px(g, w - 2, 1, 1, H - 2, m[1]);
    px(g, 1, 1, 1, 1, m[4]);
    if (tier >= 2) [[3, 3], [w - 4, 3]].forEach(([x, y]) => { px(g, x, y, 1, 1, G[4]); px(g, x + 1, y + 1, 1, 1, G[1]); });
    px(g, 12 + d, 0, 10, 8, m[0]);
    STAR.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '#') px(g, 14 + d + x, y, 1, 1, y >= 5 ? G[2] : (y < 3 || x < 3) ? G[4] : G[3]);
    }));
    if (tier >= 3) { px(g, 17 + d, 3, 1, 1, GEM[1]); px(g, 17 + d, 2, 1, 1, GEM[2]); }
  }

  // The plate along the foot, the tier's numeral cut into its left end (iron for a hired unit,
  // porphyry for a special); a general's card has a star cut there instead (GSTAR), in the numeral's box.
  const GSTAR = ['..#..', '#####', '.###.', '.#.#.'];
  function plate(g, tier, hired, special, star, cw) {
    const m = special ? PORPHYRY : hired ? IRON : METAL[tier], pw = cw || W;
    px(g, 2, PLATE, pw - 4, 1, m[0]);
    px(g, 2, PLATE + 1, pw - 4, 1, m[3]);
    px(g, 2, PLATE + 2, pw - 4, H - PLATE - 4, m[2]);
    px(g, 2, H - 3, pw - 4, 1, m[1]);
    const x0 = 4, y0 = PLATE + 3, w = star ? GSTAR[0].length : tier * 2 + 1;
    if (star) GSTAR.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') px(g, x0 + x, y0 + y, 1, 1, m[0]); }));
    else {
      px(g, x0, y0, w, 1, m[0]); px(g, x0, y0 + 3, w, 1, m[0]);
      for (let i = 0; i < tier; i++) px(g, x0 + 1 + i * 2, y0 + 1, 1, 2, m[0]);
    }
    px(g, x0, y0 + 4, w, 1, m[3]);
  }

  // The man, kept per look; those behind him, darkened.
  const _men = new Map();
  function man(fid, art, cls, tier, shade) {
    const US = window.UnitSprites, f = US.cardFigure(fid, cls, tier);
    const key = [art, f.drawKey, f.variant.tier, f.variant.look || '', shade || 0, US.v2 ? 'v2' : ''].join('|');
    let c = _men.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = f.cell.w; c.height = f.cell.h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    if (shade) {
      g.drawImage(man(fid, art, cls, tier, 0), 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(12,8,4,' + shade + ')';
      g.fillRect(0, 0, c.width, c.height);
    } else {
      US.drawImproved(g, US.mergeFaction(art), f.drawKey, { shadows: true, variant: f.variant });
    }
    _men.set(key, c);
    return c;
  }
  // The unit's standard behind its men: a pole, its cloth in the people's colour, a gilt finial.
  function standard(g, x, light) {
    const cl = light || '#c8a050', dk = mix(cl, '#000000', 0.45);
    px(g, x, 7, 1, PLATE - 9, POLE);
    px(g, x, 6, 1, 1, METAL[3][4]);
    px(g, x + 1, 8, 6, 5, dk); px(g, x + 1, 8, 5, 4, cl); px(g, x + 1, 8, 5, 1, mix(cl, '#ffffff', 0.3));
  }
  function men(g, fid, art, cls, tier, light) {
    const m = man(fid, art, cls, tier, 0), x0 = Math.round((W - m.width) / 2), y0 = PLATE - m.height;
    g.save();
    g.beginPath(); g.rect(2, 2, W - 4, PLATE - 2); g.clip();
    if (tier >= 3) {
      standard(g, x0 + (cls === 'cav' ? 2 : 1), light);
      g.drawImage(man(fid, art, cls, tier, SHADE[3][0]), x0 - 5, y0 - 3);
      g.drawImage(man(fid, art, cls, tier, SHADE[3][1]), x0 + 6, y0 - 3);
    } else if (tier === 2) {
      g.drawImage(man(fid, art, cls, tier, SHADE[2][0]), x0 + 5, y0 - 2);
    }
    g.drawImage(m, tier === 2 ? x0 - 2 : x0, y0);
    g.restore();
  }

  // A special's figure, kept per body, tier and shade (its own painter for a beast, its column's with
  // its look for a man).
  const _specials = new Map();
  function specialFig(sp, art, tier, shade) {
    const US = window.UnitSprites, drawKey = US.specialDrawClass(sp);
    const key = [sp.id, art, tier, shade || 0].join('|');
    let c = _specials.get(key);
    if (c) return c;
    const cell = US.cellFor(drawKey);
    c = document.createElement('canvas');
    c.width = cell.w; c.height = cell.h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    if (shade) {
      g.drawImage(specialFig(sp, art, tier, 0), 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(12,8,4,' + shade + ')';
      g.fillRect(0, 0, c.width, c.height);
    } else {
      US.drawImproved(g, US.mergeFaction(art), drawKey, { shadows: true, variant: { tier, look: sp.look || null } });
    }
    _specials.set(key, c);
    return c;
  }
  // A beast is longer than the card: it stands in it as a warship does, its front in the frame. Men
  // stand by tier as on every card.
  const BEAST_FRONT = { elephant: 17 };
  function specialMen(g, sp, art, tier, light) {
    const US = window.UnitSprites, drawKey = US.specialDrawClass(sp);
    g.save();
    g.beginPath(); g.rect(2, 2, W - 4, PLATE - 2); g.clip();
    if (BEAST_FRONT[drawKey] != null) {
      const e = US.getBattleSprite(art, drawKey, { shadows: true, rasterScale: 1, variant: { tier, look: sp.look || null } });
      if (e) g.drawImage(e.image, e.sx, e.sy, e.sw, e.sh, W - 3 - BEAST_FRONT[drawKey] - (US.cellFor(drawKey).w >> 1) + e.dx, PLATE - 1 - US.BASELINE[drawKey] + e.dy, e.dw, e.dh);
    } else {
      const m = specialFig(sp, art, tier, 0), x0 = Math.round((W - m.width) / 2), y0 = PLATE - m.height;
      if (tier >= 3) {
        standard(g, x0 + (drawKey === 'cav' ? 2 : 1), light);
        g.drawImage(specialFig(sp, art, tier, SHADE[3][0]), x0 - 5, y0 - 3);
        g.drawImage(specialFig(sp, art, tier, SHADE[3][1]), x0 + 6, y0 - 3);
      } else if (tier === 2) {
        g.drawImage(specialFig(sp, art, tier, SHADE[2][0]), x0 + 5, y0 - 2);
      }
      g.drawImage(m, tier === 2 ? x0 - 2 : x0, y0);
    }
    g.restore();
  }

  /** Paint a unit card's picture on a 34 × 50 canvas. `fid` keys the troop's look (its tree);
   *  `art` the people it is drawn as (its colours and its land, `fid` when absent); `dot` and
   *  `light` colour a people without a land of its own; `hired`: a hired unit's iron and coin;
   *  `band`: a hired unit's band (its line's own figure); `figure`: that figure itself, when the
   *  caller has it and not the band (the battle's men carry their look); `special`: a special's id
   *  (SPECIAL_UNITS) — its own figure, the porphyry frame and the star. The hand-placed card
   *  (unit-sprites-card-art.js, docs/features/Implemented/unit-cards-v3.md) paints it when it has the
   *  figure; this painter, the battle's own sprite on the people's land, otherwise. */
  function paintCard(ctx, o) {
    if (II.unitCardArt && II.unitCardArt.paint(ctx, o)) return;   // the hand-placed card (unit-sprites-card-art.js)
    const tier = Math.max(1, Math.min(3, Number(o.tier) || 1)), art = o.art || o.fid;
    const light = o.light || ((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[art]) || {}).light;
    const sp = o.special && II.armies && II.armies.specialById ? II.armies.specialById(o.special) : null;
    ctx.imageSmoothingEnabled = false;
    ground(ctx, art, o.dot, light);
    if (sp) {
      specialMen(ctx, sp, art, tier, light);
      plate(ctx, tier, false, true);
      specialFrame(ctx, tier);
      return;
    }
    men(ctx, o.fid, art, o.cls, tier, light);
    plate(ctx, tier, o.hired);
    frame(ctx, tier, o.hired);
  }

  /** Paint a general's card on a 34 × 50 canvas (docs/features/battle-v3-ui.md §11i): the cards' tier III frame and
   *  plate, a star cut where a unit has its numeral, and his bust (general-portraits.js, 40 × 48) in the picture, one
   *  art px each, so his head's middle (`mid`, the bust's column: II.portraits.headMiddle) is the card's — the land of
   *  `art` under it until the bust is drawn. */
  function paintGeneralCard(ctx, o) {
    ctx.imageSmoothingEnabled = false;
    ground(ctx, o.art || o.fid, o.dot, o.light);
    if (o.bust) {
      const sx = Math.max(0, Math.min(40 - (W - 4), Math.round((o.mid || 20) - (W / 2 - 2))));
      ctx.drawImage(o.bust, sx, 0, W - 4, PLATE - 2, 2, 2, W - 4, PLATE - 2);
    }
    plate(ctx, 3, false, false, true);
    frame(ctx, 3, false);
  }

  /** Paint a battle dock's slim card (docs/features/battle-v3-ui.md §13) on a SLIM × 50 canvas from a card already
   *  painted (`src`, 34 × 50: paintCard or paintGeneralCard): its picture with the outer two columns each side trimmed,
   *  its plate and frame drawn again at the slimmer width. `o`: as the card was painted — tier, hired, special, and
   *  `star` for a general's. Pixels only, one art px each: the dock shows it a whole number of device px an art px. */
  const SLIM = W - 4;
  function paintSlimCard(ctx, src, o) {
    const tier = Math.max(1, Math.min(3, Number(o.tier) || 1)), special = !!o.special && !o.star;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, SLIM, H);
    ctx.drawImage(src, 4, 2, SLIM - 4, PLATE - 2, 2, 2, SLIM - 4, PLATE - 2);
    plate(ctx, o.star ? 3 : tier, !!o.hired && !o.star, special, !!o.star, SLIM);
    if (special) specialFrame(ctx, tier, SLIM); else frame(ctx, o.star ? 3 : tier, !!o.hired && !o.star, null, SLIM);
  }

  // ── The warship's card (unit-cards-v2.md §8, A): its bow on the sea ────────────────────────────
  // A pale sky over the navy's people's far coast in the haze, the sea dithered with its crests; the
  // ship at the card's own pixel size, its bow in the frame, its stern past it.
  const SEA_SKY = ['#5a7894', '#88a8c0', '#b4cad6'], SEA = ['#3a6a88', '#2a5674', '#1c425c', '#143448'];
  const SEA_HZ = 27, BOW_X = -5, BOW_Y = 35;   // the horizon; the ship's middle and its waterline
  function sea(g, key) {
    const T = landOf(key) || TERRAIN.neutral, s = seedOf(String(key));
    band(g, 2, W - 3, 2, SEA_HZ - 1, SEA_SKY);
    const coast = mix(T.gnd[0], SEA_SKY[2], 0.55), coastDk = mix(T.gnd[1], SEA_SKY[1], 0.4);
    for (let x = 2; x < W - 2; x++) {
      const h = Math.max(0, Math.round(1.2 + 1.6 * Math.sin(x * 0.38 + (s % 5)) + hash(x, 0, s)));
      if (h) { px(g, x, SEA_HZ - h, 1, h, coast); px(g, x, SEA_HZ - 1, 1, 1, coastDk); }
    }
    band(g, 2, W - 3, SEA_HZ, PLATE - 1, SEA);
    for (let i = 0; i < 16; i++) {
      const x = 2 + Math.floor(hash(i, 1, s) * (W - 6)), y = SEA_HZ + 2 + Math.floor(hash(i, 2, s) * (PLATE - SEA_HZ - 3));
      px(g, x, y, 2, 1, mix(SEA[0], '#ffffff', 0.3));
    }
  }
  /** Paint a warship's card picture on a 34 × 50 canvas: `fid` its navy (its ship's family and
   *  colours, its coast), `type` 'assault' | 'missile', `tier` its hull. The card writes its hull's
   *  points on the plate; its veterancy is in the stat panel. Without the ship painter
   *  (naval-ship.js), the sea alone. */
  function paintShipCard(ctx, o) {
    const tier = Math.max(1, Math.min(3, Number(o.tier) || 1)), N = window.NAVAL;
    ctx.imageSmoothingEnabled = false;
    sea(ctx, o.fid);
    if (N && N.ship && N.kitFor) {
      ctx.save();
      ctx.beginPath(); ctx.rect(2, 2, W - 4, PLATE - 2); ctx.clip();
      N.ship(ctx, BOW_X, BOW_Y, 1, true, N.kitFor(o.fid, o.builder), { type: o.type, tier, frame: 40, bob: 0 });
      ctx.restore();
    }
    plate(ctx, tier, !!o.hired);   // a hired ship's iron and coin, as a hired unit's (naval-v2.md §23)
    frame(ctx, tier, !!o.hired);
  }

  // ── A card you haven't counted (§8, B): face down ──────────────────────────────────────────────
  const QMARK = ['###', '..#', '.##', '...', '.#.'];
  /** Paint a card's back on a 34 × 50 canvas, in its owner's colours (`dot`, `light`): a lattice, a
   *  bronze seal with a "?", a rim of the same colours (no metal: its tier isn't known). */
  function paintBack(ctx, o) {
    const d = o.dot || '#5a4020', l = o.light || '#c8a060', line = mix(d, l, 0.35);
    ctx.imageSmoothingEnabled = false;
    px(ctx, 2, 2, W - 4, H - 4, mix(d, '#000000', 0.45));
    for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) if ((x + y) % 6 === 0 || (x - y + 60) % 6 === 0) px(ctx, x, y, 1, 1, line);
    px(ctx, 4, 4, W - 8, 1, l); px(ctx, 4, H - 5, W - 8, 1, l); px(ctx, 4, 4, 1, H - 8, l); px(ctx, W - 5, 4, 1, H - 8, l);
    const cx = 17, cy = 25, r = 8, B = METAL[1];
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const q = x * x + y * y;
      if (q > r * r + 2) continue;
      px(ctx, cx + x, cy + y, 1, 1, q > (r - 1) * (r - 1) ? B[0] : x + y < -3 ? B[4] : x + y > 4 ? B[2] : B[3]);
    }
    QMARK.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') px(ctx, cx - 3 + x * 2, cy - 5 + y * 2, 2, 2, B[0]); }));
    frame(ctx, 1, false, [mix(d, '#000000', 0.8), mix(d, '#000000', 0.55), mix(d, '#000000', 0.3), mix(d, l, 0.4), mix(l, '#ffffff', 0.3)]);
  }

  window.II = window.II || {};
  II.unitSprites = Object.assign(II.unitSprites || window.UnitSprites || {}, { paintCard, paintGeneralCard, paintSlimCard, paintShipCard, paintBack, CARD_W: W, CARD_H: H, SLIM_W: SLIM });
})();

;
