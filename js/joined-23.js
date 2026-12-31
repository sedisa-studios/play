// js/omen-camp.js
// ── Omen camp — the battle opens in the army's camp (F6) ─────────────────────
// docs/features/Implemented/omen-visuals.md §2c (the storyboard: omen-visuals/storyboard.html). A field
// battle by a people with a camp of its own opens there, painted over the battle's stage in
// the battle's own light: the rite is laid out beside the general's tent, the men watch it,
// answer the sign, hear the general's line and answer him, then file out of the gate, and
// the battle (battle-march.js) takes the field through a dip in the haze. When the general
// does not consult the gods, he waves the rite away in the same camp.
//
// The contract every rite keeps (§2): the twelve signs all visible in twelve equal places;
// the roll unchanged (showOmenWheel rolls, the rite only shows it landing); a tick as the
// moving thing passes a sign, a sound on landing; the landed sign lit and named, then the
// same result card; reduced motion lands at once; a click skips the beat; a
// hidden tab never holds the battle up (the beats run on timers). The opening's Skip
// (battle-march.js) ends the scene at once.
// Painters: omen-rites-art.js (the rites), omen-camp-art.js (the camps). Visual only:
// nothing here touches G. Its sound: the scene's bed while it is up (data-audio.js).
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const RITES = {};
  const CARD_DELAY_MS = 900;      // the landing's moment before the card
  const LINE_MS = 400;            // the general's line before the men answer
  const ANSWER_MS = 1500;         // their answer
  const FILE_MS = 900;            // filing to the gate
  const DIP_MS = 280;             // the haze closing over the camp
  const LINES = {                 // a people without lines of its own (data-flavour.js omenLines)
    good: 'The gods are with us. To the line!',
    bad: 'Then we make our own luck. To the line!',
    weird: 'Make of it what you will. To the line!',
    none: 'We need no sign today. The line is ready.',
  };
  const WALL_LINES = {            // on its walls, a people without walls' lines of its own
    good: 'The gods are with us. To the walls!',
    bad: 'Then we hold them without the gods. To the walls!',
    weird: 'Make of it what you will. To the walls!',
    none: 'We need no sign today. Man the walls.',
  };
  const ANSWERS = { good: 'roar', bad: 'rally', weird: 'salute', none: 'roar' };
  const SIGN_ANSWERS = { good: 'cheer', bad: 'murmur', weird: 'turn' };

  function register(id, rite) { RITES[id] = rite; }

  /** The rite the player's people perform, or null (the wheel stays): at sea the same rite. */
  function riteFor(domain) {
    const id = window.II && II.flavour && II.flavour.of().omenRite;
    return (id && RITES[id]) || null;
  }
  /** Where the player's people consult: the camp a field battle opens in; at sea the flagship's
   *  deck, or the shore before sailing (flavour seaCamp: 'beach'). Null: the wheel. */
  function campId(domain) {
    return domain === 'sea' ? (II.flavour.of().seaCamp || 'deck') : II.flavour.of().camp;
  }
  function campFor(domain) {
    if (!riteFor(domain)) return null;
    const id = campId(domain);
    return (id && II.omenCampArt && II.omenCampArt[id]) || null;
  }
  function available(domain) { return !!campFor(domain || 'land'); }
  /** Whether the player's people open drawn up on the line (no march: the battle sweeps in). */
  function drawnUp() { const c = campFor('land'); return !!(c && c.drawnUp); }

  const _sfx = name => { try { if (typeof SFX !== 'undefined' && SFX[name]) SFX[name](); } catch (e) {} };
  const reducedMotion = () => !!(II.utils && II.utils.prefersReducedMotion && II.utils.prefersReducedMotion());
  const raster = (w, h) => ({ x0: 0, y0: 0, w: w, h: h, px: new Uint32Array(w * h) });
  function rasterCanvas(r, cv) {
    cv = cv || document.createElement('canvas');
    if (cv.width !== r.w || cv.height !== r.h) { cv.width = r.w; cv.height = r.h; }
    cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.px.buffer), r.w, r.h), 0, 0);
    return cv;
  }
  // A raster laid over another with its alpha (the rite's clearing is translucent).
  function over(dst, src, ox, oy) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const c = src.px[y * src.w + x];
      if (!c) continue;
      const X = ox + x - dst.x0, Y = oy + y - dst.y0;
      if (X < 0 || Y < 0 || X >= dst.w || Y >= dst.h) continue;
      const a = (c >>> 24) / 255, d = dst.px[Y * dst.w + X] || c;
      let out = 0xff000000;
      for (let s = 0; s < 24; s += 8) {
        const sv = (c >>> s) & 255, dv = (d >>> s) & 255;
        out |= Math.round(dv + (sv - dv) * a) << s;
      }
      dst.px[Y * dst.w + X] = out >>> 0;
    }
  }

  // ── The scene ───────────────────────────────────────────────────────────────
  /**
   * Paint the camp over the battle's stage, before the stage is revealed; play() or
   * refuse() then runs the scene on it. stage: { canvas, renderState, area, gen, opening }.
   */
  function prepare(stage) {
    const domain = stage.domain === 'sea' ? 'sea' : 'land', camp = campFor(domain);
    if (!camp) return null;
    const now = performance.now();
    // A landing has no camp: the ships drawn up on the beach. Holding your walls, none outside them
    // either: the rite in the town's square (omen-camp-walls.js).
    const beach = domain === 'land' && stage.opening && stage.opening.kind === 'beach' && II.omenCampArt.beach;
    const walls = domain === 'land' && stage.opening && stage.opening.kind === 'walls' && II.omenCampArt.walls;
    const S = {
      stage, camp: beach || walls || camp, rite: riteFor(domain), side: II.mapHosts.sideOf(II.utils.playerKey()),
      st: { crowd: 'watch', general: 'stand', tc: 0, roster: stage.roster || null }, crowdAt: now, birth: now,
      plan: null, startedAt: 0, dipAt: 0, closed: false, timers: [], chrome: null,
    };
    stage.campScene = S;
    if (stage.area) stage.area.classList.remove('battle-augury');   // the camp covers the field
    build(S);
    draw(S, now);
    S.raf = requestAnimationFrame(t => frame(S, t));
    return S;
  }

  // The stage under the camp, the camp's rasters and where they stand on the canvas: a
  // whole number of device px per art px, the camp ~340 art px across, its horizon on the
  // battle's.
  function build(S) {
    const cv = S.stage.canvas, RS = S.stage.renderState, so = RS.sceneOptions || {};
    S.snap = document.createElement('canvas');
    S.snap.width = cv.width; S.snap.height = cv.height;
    S.snap.getContext('2d').drawImage(cv, 0, 0);
    S.cw = cv.width; S.ch = cv.height;
    let hzDev = Math.round(RS.horizonY * cv.height / RS.height);
    // A camp may want its horizon lower than the stage's (camp.horizon: a share of the screen's height —
    // the town on its walls, opened over the storm's high camera, keeps a sky for the rite): the stage's
    // sky colours carried down to it (its gradient read off in steps, not its picture: the clouds drift
    // over it live), its last band (the far hills, the haze) moved down whole; the camp covers all below.
    // The scene dissolves into the storm, so the two needn't share a horizon.
    const want = S.camp.horizon ? Math.round(S.camp.horizon * cv.height) : 0;
    if (want > hzDev + 4) {
      const sc = S.snap.getContext('2d'), band = Math.min(hzDev, Math.round(cv.height * 0.03)), top = hzDev - band;
      const hills = sc.getImageData(0, top, cv.width, band), N = 8, cols = [];
      for (let i = 0; i <= N; i++) {
        const d = sc.getImageData(0, Math.min(top - 1, Math.round(i * (top - 1) / N)), cv.width, 1).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let x = 0; x < d.length; x += 16) { r += d[x]; g += d[x + 1]; b += d[x + 2]; n++; }
        cols.push('rgb(' + Math.round(r / n) + ',' + Math.round(g / n) + ',' + Math.round(b / n) + ')');
      }
      const grad = sc.createLinearGradient(0, 0, 0, want - band);
      cols.forEach((c, i) => grad.addColorStop(i / N, c));
      sc.fillStyle = grad;
      sc.fillRect(0, 0, cv.width, want - band);
      sc.putImageData(hills, 0, want - band);
      hzDev = want;
    }
    const k = Math.max(2, Math.min(Math.round(cv.width / 340), Math.floor((cv.height - hzDev) / 118)));
    const aw = Math.ceil(cv.width / k), ah = Math.ceil((cv.height - hzDev) / k);
    const L = S.camp.layout(aw, ah, S.rite);
    L.sun = RS.atmosphereOpts && RS.atmosphereOpts.light === 'dawn' ? -1 : 1;   // shadows fall away from it
    L.skyRows = Math.floor(hzDev / k);                  // (the sky the screen shows over the horizon, in art px)
    L.k = k;
    // A camp that stands up into the sky (the town on its walls) settles first, so a rite read in the
    // sky can set its signs over it (L.skyFloor).
    if (S.camp.settle) { try { S.camp.settle(L, S.stage); } catch (e) {} }
    // A rite with signs in the sky places them by the layout and the sky the screen shows.
    if (S.rite && S.rite.place) { try { S.rite.place(L, Math.floor(hzDev / k), k); } catch (e) {} }
    const P0 = II.battleFortArt.look(S.camp.family, 2, so.sceneTerrain).P;
    const P = S.stage.domain === 'sea' ? P0 : groundPalette(P0, RS, so);
    const seed = (so.seed >>> 0) || 7;
    const ground = II.battleFortArt.kit.raster(0, 0, aw, L.h);
    ground.depth = new Int16Array(aw * L.h).fill(-1);   // the ground row a raised pixel stands on
    S.ox = Math.round((cv.width - aw * k) / 2);
    // The stage's own colour just above the horizon, column by column, smoothed across (a far
    // bush or a gap in the trees would streak the haze): the haze the camp dips into, and what
    // a distant town fades toward.
    const cw = cv.width, BAND = 4, SPREAD = 48;
    const band = S.snap.getContext('2d').getImageData(0, Math.max(0, hzDev - BAND), cw, BAND).data;
    const sums = [0, 1, 2].map(c => {
      const p = new Float64Array(cw + 1);
      for (let x = 0; x < cw; x++) { let s = 0; for (let j = 0; j < BAND; j++) s += band[(j * cw + x) * 4 + c]; p[x + 1] = p[x] + s / BAND; }
      return p;
    });
    const skyAt = x => {
      const i = Math.max(0, Math.min(cw - 1, Math.round(S.ox + (x + 0.5) * k))), a = Math.max(0, i - SPREAD), b = Math.min(cw, i + SPREAD + 1);
      return sums.map(p => Math.round((p[b] - p[a]) / (b - a)));
    };
    // An assault: the town on the horizon, built by its defenders, flying their colours.
    let town = null;
    const tw = S.stage.town;
    if (tw) {
      const dp = window.UnitSprites ? UnitSprites.mergeFaction(tw.owner).pal : null, hex = II.battleFortArt.kit.hex;
      const lv = Math.max(1, Math.min(3, tw.lv || 1));
      town = { look: II.battleFortArt.look(tw.family, lv, so.sceneTerrain), lv, family: tw.family, skyAt,
        banner: [hex((dp && dp.shield) || '#9a1a1a'), hex((dp && dp.accent) || '#c9a030')] };
    }
    // The enemy's colours, for a camp that shows them drawn up far off.
    let enemy = null;
    if (!town && S.stage.enemy && window.UnitSprites) {
      const ep = UnitSprites.mergeFaction(S.stage.enemy).pal, hex = II.battleFortArt.kit.hex;
      enemy = { cloth: hex(ep.shield || '#9a1a1a'), trim: hex(ep.accent || '#c9a030') };
    }
    try {
      S.camp.paintGround(ground, L, P, so.season || 'Summer', seed, S.side, town, enemy, S.stage);
      if (S.rite) {
        const still = raster(S.rite.w, S.rite.h);
        // (planks, or a town's paving: no worn ground under the rite)
        still.bare = S.camp === II.omenCampArt.deck || !!(S.camp.paved && S.camp.paved(S.stage));
        S.rite.paintStatic(still, S.side);
        over(ground, still, L.rite.x, L.rite.y);
      }
    } catch (e) { /* a painter bug never blocks the battle */ }
    S.groundCv = rasterCanvas(ground);
    S.hazeCv = hazeMask(ground, L, skyAt);
    if (S.rite) {                                       // (rite.pad: room round it its motion may need)
      const p = S.rite.pad || 0;
      S.riteLive = Object.assign(raster(S.rite.w + 2 * p, S.rite.h + 2 * p), { x0: -p, y0: -p });
      S.riteCv = document.createElement('canvas');
      const g = S.rite.paintGlow && S.rite.glow;        // (what gives light: rite.glow its bounds)
      if (g) { S.riteGlow = Object.assign(raster(g.w, g.h), { x0: g.x0, y0: g.y0 }); S.riteGlowCv = document.createElement('canvas'); }
    }
    S.sea = S.sea || (S.stage.sea && II.omenSea ? II.omenSea.create(S) : null);      // at sea the stage is alive (omen-camp-sea.js)
    S.night = !!(S.rite && S.rite.night);
    L.night = S.night;                                  // (the cook fires light the ground about them before dawn)
    S.nightCv = S.night ? (S.sea ? nightOver(cv.width, cv.height, hzDev, k, seed) : nightSky(S.snap, hzDev, k, seed)) : null;
    S.k = k; S.L = L; S.hzDev = hzDev;
    S.oy = hzDev - L.top * k;
    S.haze = skyAt(aw / 2);
    if (S.stage.opening) S.stage.opening.veilColor = 'rgb(' + S.haze.join(',') + ')';
  }

  // Before dawn (a rite read in the night sky: rite.night): the stage's sky darkened to night
  // over its far hills, deep blue overhead, a first grey-rose glow low in the east, and the
  // stars — whole art px, none low over the hills.
  function nightSky(snap, hzDev, k, seed) {
    const c = document.createElement('canvas');
    c.width = snap.width; c.height = snap.height;
    const x = c.getContext('2d'), W = c.width;
    x.drawImage(snap, 0, 0);
    x.globalCompositeOperation = 'multiply';
    x.fillStyle = 'rgb(58,66,108)';
    x.fillRect(0, 0, W, hzDev + 2);
    x.globalCompositeOperation = 'source-over';
    x.drawImage(nightOver(W, c.height, hzDev, k, seed), 0, 0);
    // the stage's own ground in the dark blue too (a camp covers it; the sea shows through a deck)
    x.globalCompositeOperation = 'multiply';
    x.fillStyle = 'rgb(98,110,164)';
    x.fillRect(0, hzDev + 2, W, c.height - hzDev - 2);
    x.globalCompositeOperation = 'source-over';
    return c;
  }
  // What lies over the darkened sky: the blue, the glow in the east, the stars.
  function nightOver(W, H, hzDev, k, seed) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, hzDev);
    g.addColorStop(0, 'rgba(6,10,30,0.82)');
    g.addColorStop(0.7, 'rgba(14,20,48,0.5)');
    g.addColorStop(1, 'rgba(30,32,62,0.15)');
    x.fillStyle = g;
    x.fillRect(0, 0, W, hzDev + 2);
    const dawn = x.createRadialGradient(W * 0.92, hzDev, 4, W * 0.92, hzDev, hzDev * 1.3);
    dawn.addColorStop(0, 'rgba(150,104,112,0.42)');
    dawn.addColorStop(1, 'rgba(150,104,112,0)');
    x.fillStyle = dawn;
    x.fillRect(0, 0, W, hzDev + 2);
    let h = (seed * 2654435761) >>> 0;
    const rnd = () => ((h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
    for (let i = 0, n = Math.round(W * hzDev / (k * k * 90)); i < n; i++) {
      const sx = Math.floor(rnd() * W / k) * k, sy = Math.floor(rnd() * hzDev * 0.62 / k) * k, b = rnd();
      x.fillStyle = 'rgba(' + (b > 0.85 ? '255,244,214' : '214,226,255') + ',' + (0.25 + b * 0.6).toFixed(2) + ')';
      x.fillRect(sx, sy, k, k);
    }
    return c;
  }

  // The haze over the camp's far ground, as a layer laid over it once it is lit: each pixel
  // takes the sky's own colour just above the horizon (the column's) by how far off the ground
  // it stands on is — the farthest third of the camp, up to half way into the haze at the
  // horizon; a tall thing near us is not hazed for reaching up there. The ground's top rows
  // melt almost wholly into it, so the camp meets the stage's horizon without an edge.
  const HORIZON_ROWS = 12;
  function hazeMask(r, L, skyAt) {
    const out = raster(r.w, r.h), d = r.depth, sky = Array.from({ length: r.w }, (_, x) => { const c = skyAt(x); return ((c[2] << 16) | (c[1] << 8) | c[0]) >>> 0; });   // (a column's colour once: at each px it had been 0.1–0.2 s)
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      const i = y * r.w + x;
      if (!r.px[i] || (r.clear && r.clear[i])) continue;
      const raised = d && d[i] >= 0, row = raised ? d[i] : y, s = L.S(row);
      const far = 0.5 * Math.pow(Math.max(0, Math.min(1, (0.34 - s) / 0.28)), 1.3);
      const a = raised ? far : Math.max(far, 0.9 * Math.min(1, Math.max(0, 1 - (y - L.top) / HORIZON_ROWS)));
      if (a < 0.02) continue;
      out.px[i] = ((Math.round(a * 255) << 24) | sky[x]) >>> 0;
    }
    return rasterCanvas(out);
  }

  // The camp's grass in the colour of the battle's own ground (unlit: the light comes after),
  // so the camp and the field it marches onto are one country: the season's own grass first, as the
  // field's (II.sceneArt.seasons — gold in autumn, the dull turf of winter; the rampart's sods with it),
  // then toward the field's mean.
  function groundPalette(P, RS, so) {
    const SE = II.sceneArt && II.sceneArt.seasons && II.sceneArt.seasons[so.season];
    if (SE && !P.desert && so.cover !== 'scrub') { const g = SE.grass.map(II.battleFortArt.kit.hex); P = Object.assign({}, P, { grass: g, turf: g }); }
    const field = fieldColour(RS, so), V = II.vignetteArt;
    if (!field) return P;
    const ramp = P.desert ? P.sand : P.grass, base = [1, 2, 3].map(i => V.unpack(ramp[Math.min(i, ramp.length - 1)]));
    // (part-way: all the way, grass went the khaki of the field's mean, earth and hide with it)
    const gain = [0, 1, 2].map(k => 1 + 0.55 * (Math.max(0.55, Math.min(1.5, field[k] / Math.max(1, (base[0][k] + base[1][k] + base[2][k]) / 3))) - 1));
    const tint = r => r.map(c => V.pack(V.unpack(c).map((v, k) => Math.min(255, Math.round(v * gain[k])))));
    const Q = Object.assign({}, P);
    ['grass', 'turf', 'sand'].forEach(key => { if (Q[key]) Q[key] = tint(Q[key]); });
    return Q;
  }
  // The mean colour of the stage's ground below its horizon haze, from its backdrop alone.
  function fieldColour(RS, so) {
    if (!II.scene || !II.scene.drawBackdrop) return null;
    const kept = II.scene.groundMean && II.scene.groundMean(so);   // (worked out as the ground was painted: no reading back from the GPU)
    if (kept) return kept;
    const n = 64, c = document.createElement('canvas');
    c.width = n; c.height = n;
    const x = c.getContext('2d');
    x.setTransform(n / RS.width, 0, 0, n / RS.height, 0, 0);
    if (!II.scene.drawBackdrop(x, so)) return null;
    const made = II.scene.groundMean && II.scene.groundMean(so);   // (just painted, for this)
    if (made) return made;
    const y0 = Math.ceil((RS.horizonY + (RS.height - RS.horizonY) * 0.2) * n / RS.height);
    const d = x.getImageData(0, y0, n, n - y0).data;
    let r = 0, g = 0, b = 0, k = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; r += d[i]; g += d[i + 1]; b += d[i + 2]; k++; }
    return k ? [r / k, g / k, b / k] : null;
  }

  function setCrowd(S, crowd) { S.st.crowd = crowd; S.crowdAt = performance.now(); }
  function later(S, ms, fn) { S.timers.push(setTimeout(function () { if (!S.closed) fn(); }, ms)); }

  function frame(S, now) {
    if (S.closed) return;
    S.raf = requestAnimationFrame(t => frame(S, t));
    if (S.stage.canvas.width !== S.cw || S.stage.canvas.height !== S.ch) { build(S); placeChrome(S); }
    // The weather's clock and the clouds' drift run on in the camp (battle-weather.md §8).
    const RS = S.stage.renderState;
    if (RS.weatherFx) RS.weatherFx.tick(now);
    if (S.stage.domain !== 'sea' && II.scene && II.scene.tickAtmosphere) II.scene.tickAtmosphere(RS.atmosphereOpts);
    draw(S, now);
  }

  // The camp is drawn on a layer of its own and lit as a whole (the battle's light, without
  // its sky wash: every pixel of the camp, the oak's crown above the horizon as much as its
  // trunk), masked to its own pixels, then hazed by distance, then laid over the stage (whose
  // sky is already lit).
  function layers(S, cv) {
    const mk = () => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; return c; };
    if (!S.layer || S.layer.width !== cv.width || S.layer.height !== cv.height) { S.layer = mk(); S.lit = mk(); }
    return [S.layer, S.lit];
  }
  function draw(S, now) {
    const cv = S.stage.canvas, main = cv.getContext('2d'), RS = S.stage.renderState, k = S.k, L = S.L;
    const [layer, lit] = layers(S, cv), ctx = layer.getContext('2d');
    S.st.tc = now - S.crowdAt;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(S.groundCv, S.ox, S.oy, L.w * k, L.h * k);
    if (S.camp.afloat) { try { S.camp.afloat(ctx, S, now - S.birth); } catch (e) {} }
    let res = { cursor: null };
    let live = [];
    try {
      const pp = S.camp.people(L, S.st, now - S.birth);
      drawFigures(S, ctx, pp.figs);
      live = pp.live;
    } catch (e) {}
    // (live[i][6]: it gives light — a flame — and at night is drawn after the dark has fallen)
    const rects = (c2, emit) => {
      for (let i = 0; i < live.length; i++) {
        const q = live[i], c = q[4];
        if ((q[5] != null && q[5] <= 0) || (S.night && !!q[6] !== emit)) continue;
        c2.globalAlpha = q[5] == null ? 1 : q[5];
        c2.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
        c2.fillRect(S.ox + q[0] * k, S.oy + q[1] * k, q[2] * k, q[3] * k);
      }
      c2.globalAlpha = 1;
    };
    rects(ctx, false);
    // The rite's live layer, over the men: it stands nearer than they do, and they file out behind it.
    if (S.rite) {
      const R = S.riteLive;
      R.px.fill(0);
      try { res = S.rite.paintLive(R, S.plan, S.plan ? now - S.startedAt : -1, now - S.birth) || res; } catch (e) {}
      rasterCanvas(R, S.riteCv);
      ctx.drawImage(S.riteCv, S.ox + (L.rite.x + R.x0) * k, S.oy + (L.rite.y + R.y0) * k, R.w * k, R.h * k);
    }
    const lc = lit.getContext('2d');
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, lit.width, lit.height);
    lc.drawImage(layer, 0, 0);
    const light = !S.night && RS.atmosphereOpts && RS.atmosphereOpts.light;
    if (light && light !== 'day' && II.scene && II.scene.paintLight) {
      lc.save();
      lc.setTransform(cv.width / RS.width, 0, 0, cv.height / RS.height, 0, 0);
      II.scene.paintLight(lc, light, RS.width, RS.height, RS.horizonY, true);
      lc.restore();
      lc.globalCompositeOperation = 'destination-in';     // the light only where the camp is
      lc.drawImage(layer, 0, 0);
      lc.globalCompositeOperation = 'source-over';
    }
    lc.imageSmoothingEnabled = false;
    lc.drawImage(S.hazeCv, S.ox, S.oy, L.w * k, L.h * k);
    if (S.night) {                                      // before dawn: the camp in the dark blue
      lc.globalCompositeOperation = 'multiply';
      lc.fillStyle = 'rgb(98,110,164)';
      lc.fillRect(0, 0, lit.width, lit.height);
      lc.globalCompositeOperation = 'destination-in';
      lc.drawImage(layer, 0, 0);
      lc.globalCompositeOperation = 'source-over';
      rects(lc, true);
    }
    if (S.riteGlow) {                                   // what gives light, unlit: stars, a comet, a fire
      const G = S.riteGlow;
      G.px.fill(0);
      try {
        const g = S.rite.paintGlow(G, S.plan, S.plan ? now - S.startedAt : -1, now - S.birth);
        if (g && g.cursor !== undefined) res = g;
      } catch (e) {}
      rasterCanvas(G, S.riteGlowCv);
      lc.drawImage(S.riteGlowCv, S.ox + (L.rite.x + G.x0) * k, S.oy + (L.rite.y + G.y0) * k, G.w * k, G.h * k);
    }
    main.setTransform(1, 0, 0, 1, 0, 0);
    main.globalAlpha = 1;
    if (S.sea) { try { S.sea.paint(main, now); } catch (e) { S.sea = null; main.setTransform(1, 0, 0, 1, 0, 0); main.globalAlpha = 1; } }      // (a painter bug never blocks the battle)
    if (S.sea) {
      if (S.night) {                                    // (the live sea before dawn: as nightSky has a still stage)
        main.globalCompositeOperation = 'multiply';
        main.fillStyle = 'rgb(58,66,108)'; main.fillRect(0, 0, cv.width, S.hzDev + 2);
        main.fillStyle = 'rgb(98,110,164)'; main.fillRect(0, S.hzDev + 2, cv.width, cv.height - S.hzDev - 2);
        main.globalCompositeOperation = 'source-over';
        main.drawImage(S.nightCv, 0, 0);
      }
    } else main.drawImage(S.stage.sea ? S.snap : S.nightCv || S.snap, 0, 0);
    // The clouds, live, behind the camp's tents and trees (the stage was snapped without them; at
    // sea the sea's own clouds are in the snap; before dawn there are none to see); then the camp;
    // then the weather in front of it all, in the battle's own px (weather-fx.js).
    const toField = () => main.setTransform(cv.width / RS.width, 0, 0, cv.height / RS.height, 0, 0);
    if (S.stage.domain !== 'sea' && !S.night && II.scene && II.scene.drawClouds) { toField(); II.scene.drawClouds(main); main.setTransform(1, 0, 0, 1, 0, 0); }
    // The weather's grade over the camp, by day, turning over 2.5 s when the sign turns the weather — on land as the
    // battle has it over the field, at sea the sea battle's wash for the mood the sign brings (bug list V4: the deck's
    // sky never turned); the march's sweep then finds the field graded alike.
    const wash = S.stage.domain === 'sea' ? (window.NAVAL_SCENE && NAVAL_SCENE.paintWash) : (II.scene && II.scene.paintWeatherGrade);
    const sky = (RS.atmosphereOpts && RS.atmosphereOpts.sky) || 'none';
    if (!S.grade) S.grade = { sky, from: 'none', at: -1e9 };
    else if (sky !== S.grade.sky) S.grade = { sky, from: S.grade.sky, at: now };
    const gradeRows = (a, b) => {                       // over rows a..b of the whole frame (the stage under the camp too)
      if (S.night || !wash) return;
      const g = Math.min(1, (now - S.grade.at) / 2500);
      main.save(); main.beginPath(); main.rect(0, a, cv.width, b - a); main.clip();
      if (g < 1) { main.globalAlpha = 1 - g; wash(main, S.grade.from, cv.width, cv.height); }
      main.globalAlpha = g; wash(main, S.grade.sky, cv.width, cv.height);
      main.restore();
    };
    // The camp a slice at a time, the weather's depth bands between (V4: the rain fell over the whole camp): what lands
    // behind a row is drawn before that row, as the men stand in front of the rain that lands behind them on the field.
    const W = RS.weatherFx, fy = cv.height / RS.height;
    let top = 0;
    const slice = y => {
      const b = Math.max(top, Math.min(cv.height, Math.round(y)));
      if (b <= top) return;
      main.drawImage(lit, 0, top, cv.width, b - top, 0, top, cv.width, b - top);
      gradeRows(top, b);
      top = b;
    };
    if (W) { toField(); W.frame(null, k * RS.width / cv.width); main.setTransform(1, 0, 0, 1, 0, 0); }
    if (W && W.bands) for (let i = 0; i < W.bands.length - 1; i++) {
      const by = W.bands[i].y;
      slice(by * fy);
      toField(); W.upTo(main, by); main.setTransform(1, 0, 0, 1, 0, 0);
    }
    slice(cv.height);
    if (W) { toField(); W.finish(main); main.setTransform(1, 0, 0, 1, 0, 0); }
    if (S.dipAt) {
      main.globalAlpha = Math.min(1, (now - S.dipAt) / DIP_MS);
      main.fillStyle = 'rgb(' + S.haze.join(',') + ')';
      main.fillRect(0, 0, cv.width, cv.height);
      main.globalAlpha = 1;
    }
    if (S.onCursor) S.onCursor(res.cursor, now);
  }

  // The men: the battle's own figures (UnitSprites), at the camp's art px, feet on their
  // row, nearest last; standards over their bearers.
  function drawFigures(S, ctx, figs) {
    const US = window.UnitSprites;
    if (!US || !figs) return;
    const own = II.utils.playerKey(), k = S.k;
    S.facs = S.facs || {};
    figs.slice().sort((a, b) => a.b - b.b).forEach(function (f) {
      const fid = f.fid || own;
      const fac = S.facs[fid] || (S.facs[fid] = US.mergeFaction(fid));
      const e = US.getBattleSprite(fid, f.cls, { shadows: true, rasterScale: 1, variant: { tier: f.tier, look: f.look, frame: f.frame } });
      if (!e) return;
      // (A people's beast, the elephant: its own cell, on its ground row, and no standard.)
      const cav = f.cls === 'cav', beast = f.cls === 'elephant', cell = US.cellFor(f.cls);
      ctx.setTransform(k * f.face, 0, 0, k, S.ox + f.x * k, S.oy + (f.b - (f.up || 0)) * k);
      ctx.translate(-cell.w / 2, beast ? -US.BASELINE.elephant : cav ? -22 : -27);
      ctx.drawImage(e.image, e.sx, e.sy, e.sw, e.sh, e.dx, e.dy, e.dw, e.dh);
      if (f.std && !beast) US.paintStandard(ctx, fac, f.cls, f.std === 'command');
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ── The chrome: heading, buttons, the sign tablets, the general's line (the result,
  // written in the sky, joins it on the landing) ──
  function openChrome(S, root, head) {
    root.className = 'omen-rite-overlay omen-camp' + (S.waits ? ' is-waiting' : '');
    root.innerHTML = '';
    const signs = document.createElement('div');
    signs.className = 'omen-rite-signs';
    const say = document.createElement('div');
    say.className = 'omen-camp-say';
    say.hidden = true;
    root.appendChild(signs);
    root.appendChild(head);
    root.appendChild(say);
    S.chrome = { root, head, signs, say, tablets: [] };
    II.omens.openRoot(root, 'omen-modal-title');
    opened(S, function () { root.classList.remove('is-waiting'); root.classList.add('omen-wheel-visible'); });
  }
  // What is done as the words come up: with the next frame — or, where the scene has them made before it is seen and opens
  // them itself (S.waits, omen-3d.js), then; nothing but Skip is heard till then.
  function opened(S, fn) { if (S.waits) S.waits.push(fn); else requestAnimationFrame(fn); }
  function toScreen(S, x, y) {
    const cv = S.stage.canvas, rect = cv.getBoundingClientRect();
    return [rect.left + (S.ox + x * S.k) * rect.width / cv.width, rect.top + (S.oy + y * S.k) * rect.height / cv.height];
  }
  function placeChrome(S) {
    const C = S.chrome;
    if (!C || S.placed) return;                         // (placed by the 3D scene: omen-3d.js placeWords)
    // The tablets as large as the heaps' usual spacing allows (38 px at most; the two
    // at each end of the arc may touch), the icon at a whole 1× or 2× of its 16 art px.
    if (S.rite) {
      const sg = S.rite.signs, cv = S.stage.canvas, px = S.k * cv.getBoundingClientRect().width / cv.width;
      const gaps = [];
      for (let i = 1; i < sg.length; i++) gaps.push(Math.hypot(sg[i][0] - sg[i - 1][0], sg[i][1] - sg[i - 1][1]));
      gaps.sort((a, b) => a - b);
      const size = Math.max(18, Math.min(38, Math.floor(gaps[gaps.length >> 1] * px * 0.8)));
      C.root.style.setProperty('--sign-size', size + 'px');
      C.root.style.setProperty('--sign-icon', (size >= 34 ? 32 : 16) + 'px');
    }
    if (S.rite) S.rite.signs.forEach(function (p, i) {
      const t = C.tablets[i];
      if (!t) return;
      const q = toScreen(S, S.L.rite.x + p[0], S.L.rite.y + p[1]);
      t.style.setProperty('--x', q[0].toFixed(1) + 'px');
      t.style.setProperty('--y', q[1].toFixed(1) + 'px');
    });
    // The heading and the result stand just above the watching men's heads.
    const heads = Math.min.apply(null, S.L.watchers.map(function (w) { return w.b; })) - 28;
    C.root.style.setProperty('--camp-heads-y', Math.round(toScreen(S, 0, heads)[1] - 8) + 'px');
    // The general's line over his head, reaching left over his tent (clear of the men).
    const q = toScreen(S, S.L.general.x + 2, S.L.general.b - 30);
    C.say.style.setProperty('--x', q[0].toFixed(1) + 'px');
    C.say.style.setProperty('--y', q[1].toFixed(1) + 'px');
    C.say.style.setProperty('--room', Math.max(160, Math.round(q[0] - 12)) + 'px');
  }
  function sayLine(S, sev) {
    const f = II.flavour.of();                          // (at sea, a people's sea lines over its land ones; on its walls, its walls' lines)
    const onWalls = S.stage.opening && S.stage.opening.kind === 'walls';
    const lines = Object.assign({}, LINES, f.omenLines || {}, S.stage.domain === 'sea' ? f.seaOmenLines || {} : {},
      onWalls ? Object.assign({}, WALL_LINES, f.wallOmenLines || {}) : {});
    const gen = S.stage.gen, who = (gen && gen.name) || 'The general';
    const C = S.chrome;
    C.say.textContent = '';
    const b = document.createElement('b');
    b.textContent = who + ':';
    C.say.appendChild(b);
    C.say.appendChild(document.createTextNode(' ' + (lines[sev] || LINES[sev])));
    C.say.hidden = false;
    placeChrome(S);
    requestAnimationFrame(function () { C.say.classList.add('is-on'); });
  }

  // The result written in the sky (design D, omen-visuals/card-options.html): the sign's
  // icon and name as a title, its line under it, then its effects as boxes in a centred
  // row, each saying whom it touches. → { el, acceptBtn }; shown by adding .is-on.
  function skyResult(rolled, stage) {
    const el = document.createElement('div');
    el.className = 'omen-sky';
    el.dataset.sev = rolled.severity || 'weird';
    const title = document.createElement('div');
    title.className = 'omen-sky__title';
    const ic = document.createElement('span');
    ic.className = 'omen-ico omen-sky__ico ' + (rolled.iconClass || '');
    const icWrap = document.createElement('span');                 // carries the outline (a mask can't)
    icWrap.className = 'omen-sky__ico-wrap';
    icWrap.appendChild(ic);
    const name = document.createElement('h3');
    name.textContent = rolled.label || '';
    name.style.setProperty('--len', String(Math.max(8, (rolled.label || '').length)));   // a long name sets smaller
    title.appendChild(icWrap);
    title.appendChild(name);
    const line = document.createElement('p');
    line.className = 'omen-sky__line';
    line.textContent = rolled.flavour || '';
    const rule = document.createElement('div');
    rule.className = 'omen-sky__rule';
    const fx = document.createElement('div');
    fx.className = 'omen-sky__fx';
    II.omens.effects(rolled, { storm: !!(stage && stage.storm) }).forEach(function (e) {
      const box = document.createElement('div');
      box.className = 'omen-sky__eff omen-sky__eff--' + (e.good ? 'good' : 'bad');
      const who = document.createElement('small');
      who.textContent = e.who === 'enemy' ? 'The enemy' : 'Your ' + II.flavour.t('army').toLowerCase();
      const row = document.createElement('span');
      const fi = document.createElement('i');
      fi.className = 'omen-fx-ico omen-fx-ico--' + e.icon;
      row.appendChild(fi);
      row.appendChild(document.createTextNode(e.pre));
      if (e.num) { const b = document.createElement('b'); b.textContent = e.num; row.appendChild(b); }
      if (e.post) row.appendChild(document.createTextNode(e.post));
      box.appendChild(who);
      box.appendChild(row);
      fx.appendChild(box);
    });
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'omen-sky__go';
    go.textContent = 'Accept the will of the gods ▸';
    el.appendChild(title);
    el.appendChild(line);
    el.appendChild(rule);
    if (fx.childNodes.length) el.appendChild(fx);
    el.appendChild(go);
    return { el: el, acceptBtn: go };
  }

  // After the card (or the refusal): the general's line, the men's answer, the file to the gate,
  // the dip — then the battle. `sev`: the omen's severity, or 'none'. (No horn here: the one horn is
  // yours, at Order the charge — data-audio.js orderCharge.)
  // A people drawn up on the line holds its ground for a beat after the answer, and the battle
  // sweeps in over the scene (battle-march.js): the scene's last frame stays as its cover.
  const HOLD_MS = 500;
  // The field the camp gives way to not made yet (stage.ready: battle.js): the camp goes on — its fire, its men, the sky —
  // till it is, HOLD_MOST ms at most. (The page had stood still instead while the rest was made.)
  const HOLD_MOST = 20000;
  function whenReady(S, fn) {
    const t0 = performance.now();
    (function ask() {
      if (S.closed) return;
      if (!S.stage.ready || S.stage.ready() || performance.now() - t0 > HOLD_MOST) { fn(); return; }
      later(S, 50, ask);
    })();
  }
  function march(S, sev, done) {
    const reduced = reducedMotion(), op = S.stage.opening, camp = S.camp;
    const answers = Object.assign({}, ANSWERS, camp.answers);
    S.st.general = sev === 'none' ? 'wave' : 'order';
    sayLine(S, sev);
    if (!camp.drawnUp) setCrowd(S, 'turn');
    later(S, reduced ? 0 : LINE_MS, function () {
      setCrowd(S, answers[sev] || 'roar');
      if ((camp.cheer || ['good', 'bad', 'none']).indexOf(sev) >= 0) _sfx('armyCheer');
      later(S, reduced ? 900 : ANSWER_MS, function () {
        if (S.chrome) S.chrome.say.classList.remove('is-on');
        if (camp.drawnUp) {
          later(S, reduced ? 0 : HOLD_MS, () => whenReady(S, function () {
            if (op && !reduced) {
              const cv = S.stage.canvas, snap = document.createElement('canvas');
              snap.width = cv.width; snap.height = cv.height;
              snap.getContext('2d').drawImage(cv, 0, 0);
              op.cover = snap;
            }
            done();
          }));
          return;
        }
        if (!reduced) setCrowd(S, 'file');
        later(S, reduced ? 0 : FILE_MS, () => whenReady(S, function () {
          // (before a storm, no haze: the camp holds while the storm makes ready, then gives way to it —
          // siege-battle.js dissolves its last frame into the storm. Out to a field battle of V3's, the same: the camp's
          // last frame holds however long the field takes to make, and battle-rts-march.js crosses it into the field's
          // first — never a flat colour, docs/features/loading-and-transitions.md T1)
          if ((S.stage.storm || (op && op.kind === 'field' && II.rtsView && II.rtsView.wanted())) && op && !reduced) {
            const cv = S.stage.canvas, snap = document.createElement('canvas');
            snap.width = cv.width; snap.height = cv.height;
            snap.getContext('2d').drawImage(cv, 0, 0);
            op.cover = snap;
            done();
            return;
          }
          S.dipAt = performance.now();
          later(S, DIP_MS, done);
        }));
      });
    });
  }

  function close(S) {
    if (S.closed) return;
    S.closed = true;
    II.audio.stopBed('cheer', 1.5);   // the men's answer dies away as they file out
    cancelAnimationFrame(S.raf);
    S.timers.forEach(clearTimeout);
    (S.off || []).forEach(function (f) { f(); });
    const C = S.chrome;
    if (C) {
      C.root.innerHTML = '';
      C.root.className = '';
      C.root.style.removeProperty('--sign-size');
      C.root.style.removeProperty('--camp-heads-y');
      C.root.style.removeProperty('--sign-icon');
      II.omens.closeRoot(C.root);
    }
    if (S.stage.opening) S.stage.opening.camped = true;
  }
  // Clicks on the field and the keys, for the scene's lifetime.
  function listen(S, onAct) {
    const cv = S.stage.canvas, root = S.chrome.root;
    const act = onAct;
    onAct = function (how) { return S.waits && how !== 'skip' ? false : act(how); };
    const onKey = function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { if (onAct(e.key)) e.preventDefault(); }
    };
    const onClick = function (e) {
      if (e.target.closest && e.target.closest('button')) return;
      onAct('click');
    };
    document.addEventListener('keydown', onKey);
    root.addEventListener('click', onClick);
    cv.addEventListener('click', onClick);
    S.off = [
      function () { document.removeEventListener('keydown', onKey); },
      function () { root.removeEventListener('click', onClick); },
      function () { cv.removeEventListener('click', onClick); },
    ];
    const op = S.stage.opening;
    if (op && op.onSkip) op.onSkip(function () { onAct('skip'); });
  }

  /**
   * The augury in the camp. o: { stage (prepared), domain, rolled, OM, ORDER, root }.
   * Resolves to the rolled omen once it is accepted and the army has marched out.
   */
  function play(o) {
    return new Promise(function (resolve) {
      const S = o.stage.campScene, rite = S.rite, OM = o.OM, ORDER = o.ORDER, rolled = o.rolled;
      const winIdx = Math.max(0, ORDER.indexOf(rolled.id)), sev = rolled.severity || 'weird';
      const reduced = reducedMotion();

      const head = document.createElement('div');
      head.className = 'omen-rite-head';
      head.appendChild(II.omens.head(o.domain, rite.subtitle()));
      const controls = document.createElement('div');
      controls.className = 'omen-rite-controls';
      const consultBtn = document.createElement('button');
      consultBtn.type = 'button';
      consultBtn.className = 'btn omen-btn-active';
      consultBtn.textContent = rite.verb;
      controls.appendChild(consultBtn);
      head.appendChild(controls);
      openChrome(S, o.root, head);
      const C = S.chrome;
      C.tablets = ORDER.map(function (id) {
        const om = OM[id] || {};
        const t = document.createElement('div');
        t.className = 'omen-rite-sign';
        t.dataset.sev = om.severity || 'weird';
        t.title = om.label || '';
        const ic = document.createElement('span');
        ic.className = 'omen-ico omen-ico--32 ' + (om.iconClass || '');
        const name = document.createElement('em');
        name.textContent = om.label || '';
        t.appendChild(ic);
        t.appendChild(name);
        C.signs.appendChild(t);
        return t;
      });
      placeChrome(S);
      const rc = skyResult(rolled, S.stage), ahead = !!S.waits;
      if (ahead) { rc.el.inert = true; C.root.appendChild(rc.el); }   // (laid out and drawn while the words are read, unseen)

      let landed = false, acceptArmed = false, accepted = false, lastCursor = null, lastTick = 0;
      function begin() {
        if (S.plan) return;
        S.plan = rite.plan(winIdx, sev, Math.random);
        S.startedAt = performance.now();
        consultBtn.disabled = true;
        head.classList.add('is-consulting');
        _sfx('click');
        if (reduced) S.startedAt -= S.plan.motionMs;           // straight to the landing
        later(S, S.plan.motionMs + 400, land);                 // a hidden tab stops rAF
      }
      function land() {
        if (landed) return;
        landed = true;
        if (S.stage.onSign) S.stage.onSign(rolled);   // the weather turns the omen's way (battle-weather.md §5)
        if (performance.now() - S.startedAt < S.plan.motionMs) S.startedAt = performance.now() - S.plan.motionMs;
        _sfx('wheelLand');
        C.tablets.forEach(function (t, i) { t.classList.toggle('is-landed', i === winIdx); t.classList.remove('is-near'); });
        head.classList.add('is-landed');
        setCrowd(S, Object.assign({}, SIGN_ANSWERS, S.camp.signAnswers)[sev] || 'turn');   // the camp answers the sign
        later(S, reduced ? 0 : CARD_DELAY_MS, function () {
          if (ahead) rc.el.inert = false; else C.root.appendChild(rc.el);
          requestAnimationFrame(function () { rc.el.classList.add('is-on'); });
          later(S, 380, function () { acceptArmed = true; rc.acceptBtn.focus(); });
        });
      }
      function accept() {
        if (!acceptArmed || accepted) return;
        accepted = true;
        _sfx('click');
        rc.el.classList.remove('is-on');
        C.signs.classList.add('is-done');
        march(S, sev, finish);
      }
      function finish() { close(S); resolve(rolled); }
      S.onCursor = function (cursor, now) {
        if (!S.plan || landed) return;
        if (now - S.startedAt >= S.plan.motionMs) { land(); return; }
        if (cursor == null) return;
        const c = Math.round(cursor);
        if (c === lastCursor) return;
        if (lastCursor != null && now - lastTick > 45) { _sfx('wheelTick'); lastTick = now; }
        C.tablets.forEach(function (tb, i) { tb.classList.toggle('is-near', i === c); });
        lastCursor = c;
      };
      listen(S, function (how) {
        if (how === 'skip') { S.chrome.root.classList.add('is-leaving'); whenReady(S, finish); return true; }
        if (acceptArmed && !accepted) { accept(); return true; }
        if (accepted) return false;
        if (how === 'Escape') return false;
        if (!S.plan) { begin(); return true; }
        if (!landed) { S.startedAt = performance.now() - S.plan.motionMs; land(); return true; }
        return false;
      });
      consultBtn.addEventListener('click', function (e) { e.stopPropagation(); begin(); });
      rc.acceptBtn.addEventListener('click', function (e) { e.stopPropagation(); accept(); });
      opened(S, function () { consultBtn.focus(); });
    });
  }

  /**
   * No augury: the general waves the rite away in the camp, the men roar, the army
   * marches out. o: { stage (prepared), root, domain }. Resolves when the field is the battle's.
   */
  function refuse(o) {
    return new Promise(function (resolve) {
      const S = o.stage.campScene;
      const head = document.createElement('div');
      head.className = 'omen-rite-head omen-camp-refuse';
      const h = II.omens.head(o.domain, II.flavour.tCap('seer') + ' is not summoned. The ' +
        II.flavour.t('army').toLowerCase() + ' relies on steel and order alone.');
      const title = h.querySelector('.omen-wheel-title');
      if (title) title.textContent = 'No ' + II.flavour.t('augury');
      head.appendChild(h);
      const note = document.createElement('p');
      note.className = 'omen-camp-note';
      note.textContent = 'This battle receives no divine favour or ill omen.';
      head.appendChild(note);
      const controls = document.createElement('div');
      controls.className = 'omen-rite-controls';
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'btn omen-btn-active';
      go.textContent = S.stage.opening && S.stage.opening.kind === 'walls' ? 'To the walls — man the parapet' : 'To the line — sound the advance';
      controls.appendChild(go);
      head.appendChild(controls);
      openChrome(S, o.root, head);
      S.st.general = 'wave';
      sayLine(S, 'none');

      let gone = false;
      function proceed() {
        if (gone) return;
        gone = true;
        _sfx('click');
        head.classList.add('is-landed');
        march(S, 'none', finish);
      }
      function finish() { close(S); resolve(); }
      listen(S, function (how) {
        if (how === 'skip') { S.chrome.root.classList.add('is-leaving'); whenReady(S, finish); return true; }
        if (gone) return false;
        proceed();
        return true;
      });
      go.addEventListener('click', function (e) { e.stopPropagation(); proceed(); });
      opened(S, function () { go.focus(); });
    });
  }

  II.omenCamp = Object.assign(II.omenCamp || {}, {
    register: register,
    riteFor: riteFor,
    available: available,
    drawnUp: drawnUp,
    prepare: prepare,
    play: play,
    refuse: refuse,
  });
})();

;
// js/omen-rites-art.js
// ── Omen rites — the painters (F6) ────────────────────────────────────────────
// docs/features/Implemented/omen-visuals.md §3. Each people's rite as pixel art drawn in code, in the
// cutscenes' manner (vignette-art.js): pure painters writing into pixel rasters
// ({ x0, y0, w, h, px: Uint32Array }, the battle-fort kit's format), so the node mock-ups
// can run them. omen-camp.js owns the stage, the clock, the sounds and the cards; a rite
// only says where its twelve signs stand and paints itself at a time t.
//
// A rite: { w, h (art px), verb, subtitle(), signs: [[x, y]] (the twelve sign anchors),
//   paintStatic(r, side), plan(winIdx, sev, rnd) → { motionMs, … },
//   paintLive(r, plan, t, idleT) → { cursor } (the sign the moving thing is at, or null),
//   pad? (art px of room round it its motion may paint into), place?(L, skyRows, k) (given
//   the camp's layout, the rows of sky the screen shows and device px per art px, before it is
//   painted: signs set in the sky),
//   paintGlow?(r, plan, t, idleT) with glow { x0, y0, w, h } (what gives light, drawn unlit
//   after the scene's light: a comet, stars, a flame), night? (it is read before dawn) }.
// t < 0: before the consult (idleT runs); 0…motionMs: the motion; beyond: the landing.
// The static layer lies in the ground, under the men; the live layer goes over them. Whatever
// stands tall enough to reach their feet (the nearest stand on the rite's row 15) is painted
// live, or they walk across it when they file out.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const pack = (c, a) => ((((a == null ? 255 : a) & 255) << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  function put(r, x, y, c, a) {
    x = Math.round(x) - r.x0; y = Math.round(y) - r.y0;
    if (x >= 0 && y >= 0 && x < r.w && y < r.h) r.px[y * r.w + x] = pack(c, a);
  }
  /** A sprite from rows of palette letters ('.' clear); mirror flips it left-right. */
  function stamp(r, rows, pal, x0, y0, mirror) {
    const w = rows[0].length;
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < w; x++) {
      const k = rows[y][mirror ? w - 1 - x : x];
      if (k !== '.' && pal[k]) put(r, x0 + x, y0 + y, pal[k]);
    }
  }
  /** '#rrggbb' or 'rgb(…)' → [r, g, b] (a side's palette strings); fallback if unreadable. */
  function rgbOf(v, fb) {
    const t = String(v || '');
    let m = t.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    if (m) return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
    m = t.match(/rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/i);
    return m ? [+m[1], +m[2], +m[3]] : fb;
  }
  const shade = (c, k) => [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k)];
  const hash = n => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
  const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);

  // A people's own seer (its culture's seerLook, data-flavour.js; omen-visuals.md §20): the rite's figure
  // with its head (and a row or two) redrawn and colours of its own, for a people that borrows the rite.
  function dressed(rows, pal, looks) {
    const id = window.II && II.flavour && II.flavour.of().seerLook, l = id && looks && looks[id];
    if (!l) return [rows, pal];
    const out = rows.slice();
    Object.keys(l.rows).forEach(i => { out[+i] = l.rows[i]; });
    return [out, Object.assign({}, pal, l.pal)];
  }

  // The ground a rite is laid out on (the art pass, omen-visuals.md §16): not a stamped oval but
  // a patch worn into the camp's own ground. Its outline lobed, ordered-dithered into the grass
  // as the game's ground tones are; a darker ring inside its edge, where the watching men stand
  // and the turf is trodden to earth; the middle packed paler; pebbles lit on top with a shadow
  // under them, and a few footprints. Translucent, so the camp's season shows through. Kept
  // inside the raster: an edge that would leave it is pulled in. None on a deck or paving (r.bare, omen-camp.js). o: { cx, cy, rx, ry, col (the
  // earth), alpha, seed, speck(x, y, n) → a colour for a speck there (n: 0…1), or null }.
  function worn(r, o) {
    if (r.bare) return;                                    // on a ship's deck or a paved square: as they are
    const k = II.battleFortArt.kit, a0 = o.alpha || 150, seed = o.seed || 17, col = o.col;
    const ramp = [0.72, 0.86, 1, 1.12].map(f => shade(col, f).map(v => Math.min(255, v)));
    const ry = Math.min(o.ry, o.cy - r.y0 - 1, r.y0 + r.h - 2 - o.cy), rx = Math.min(o.rx, o.cx - r.x0 - 1, r.x0 + r.w - 2 - o.cx);
    const at = (x, y) => Math.hypot((x - o.cx) / rx, (y - o.cy) / ry) + (k.vn(x, y * 2, 9, seed) - 0.5) * 0.24;
    for (let y = Math.ceil(o.cy - ry); y <= o.cy + ry; y++) for (let x = Math.ceil(o.cx - rx); x <= o.cx + rx; x++) {
      const d = at(x, y);
      if (d >= 1 || (d > 0.8 && !k.dith(x, y, (1 - d) / 0.2))) continue;
      const v = Math.max(0, Math.min(3, 2 + (k.vn(x, y * 2, 6, seed + 3) - 0.5) * 1.2
        - 1.4 * Math.exp(-(((d - 0.76) / 0.11) ** 2)) + (d < 0.42 ? 0.5 * (1 - d / 0.42) : 0)));
      const i = Math.floor(v), n = hash(x * 7 + y * 131 + seed);
      const sp = o.speck && d < 0.9 ? o.speck(x, y, n) : null;
      put(r, x, y, sp || (i < 3 && k.dith(x, y, v - i) ? ramp[i + 1] : ramp[i]), sp ? 255 : a0 + (d > 0.62 && d < 0.9 ? 30 : 0));
    }
    const pebble = shade(col.map(v => (v * 3 + 140) / 4), 1.28).map(v => Math.min(255, v)), under = shade(col, 0.52);
    for (let y = Math.ceil(o.cy - ry); y <= o.cy + ry; y += 2) for (let x = Math.ceil(o.cx - rx); x <= o.cx + rx; x += 3) {
      const h = hash(x * 73 + y * 389 + seed * 7);
      if (h > 0.04) continue;
      const px = x + Math.floor(hash(x + y * 17 + seed) * 3), d = at(px, y);
      if (d > 0.84) continue;
      if (h < 0.022) {                                     // a pebble: its lit top, its shadow
        put(r, px, y, pebble);
        if (h < 0.006) put(r, px + 1, y, shade(pebble, 0.86));
        put(r, px - 1, y + 1, under, 190); put(r, px, y + 1, under, 190);
      } else if (d < 0.7) {                                // a footprint: heel and toe
        put(r, px, y, shade(col, 0.62), 200); put(r, px + 1, y, shade(col, 0.62), 200); put(r, px + 2, y - 1, shade(col, 0.68), 180);
      }
    }
  }

  // ── Rome — the sacred chickens (auspicia ex tripudiis) ──────────────────────
  // The keeper kneels by the open cage; twelve heaps of grain in an arc, each a sign. The
  // hen comes out, pecks here and there, and settles at one heap: eats greedily, the grain
  // spilling from her beak (good — the tripudium); refuses, turns away and flaps (bad);
  // takes one grain and stands looking about (weird).
  const CH = (function () {
    const W = 176, H = 66, CX = 88, CY = 30, RX = 72, RY = 16, N = 12;
    const P = {
      o: [58, 46, 34], w: [242, 236, 220], s: [198, 186, 162], t: [168, 154, 128],
      r: [200, 46, 34], R: [150, 30, 24], y: [234, 170, 44], k: [20, 14, 10],
    };
    // The hen, facing right, in parts: body (feet line at row 6), head, legs.
    const BODY = [
      'o.........',
      'to..ooo...',
      'ttoowwwwo.',
      'otwwwwwwwo',
      '.owwssswwo',
      '..owwwwwo.',
    ];
    const WING_UP = [
      '.oo.',
      'owwo',
      'osso',
    ];
    const HEAD = [
      '.rr..',
      'orro.',
      'owkwy',
      'owwwo',
      '.oR..',
    ];
    const LEGS = [['.y...y..', 'yy..yy..'], ['..y.y...', '.yy.yy..']];
    // Where the head sits on the body (top-left of HEAD, from the body's top-left), by pose.
    const HEAD_AT = { stand: [6, -3], peck: [8, 3], look: [5, -3] };

    function hen(r, x, y, face, pose, step) {
      // (x, y): the feet's middle on the ground. The body is 10 wide, 6 tall, legs 2 below.
      const left = face < 0;
      const bx = Math.round(x) - 5, by = Math.round(y) - 8;
      stamp(r, BODY, P, bx, by, left);
      const legs = LEGS[step & 1];
      stamp(r, [legs[0]], P, bx + 1, by + 6, left);
      stamp(r, [legs[1]], P, bx + 1, by + 7, left);
      if (pose === 'flap') stamp(r, WING_UP, P, left ? bx + 4 : bx + 2, by - 2, left);
      const hp = HEAD_AT[pose] || HEAD_AT.stand;
      const hx = left ? bx + 10 - hp[0] - 5 : bx + hp[0];
      stamp(r, HEAD, P, hx, by + hp[1], left);
    }
    // The beak's tip when pecking (for the spilled grain).
    function beak(x, y, face) { return [Math.round(x) + face * 8, Math.round(y) - 3]; }

    function signAt(u) {
      const th = Math.PI * (1.12 + 0.76 * (u / (N - 1)));
      return [CX + RX * Math.cos(th), CY + 6 - RY * Math.sin(th)];
    }
    const signs = [];
    for (let i = 0; i < N; i++) { const p = signAt(i); signs.push([p[0], p[1] - 5]); }
    // Where she stands at heap u: on its outer side, facing the arc's middle, her beak at its
    // foot and the heap in plain view; between heaps she walks the line through those places.
    const REACH = 8;
    const henAt = u => { const p = signAt(u); return [p[0] - REACH * Math.max(-1, Math.min(1, (5.5 - u) * 2)), p[1] + 3]; };

    const HEAP = [
      '...ggg...',
      '..gGgGg..',
      '.gGgggGg.',
      'dgggggggd',
    ];
    const HP = { g: [212, 166, 66], G: [244, 210, 118], d: [140, 102, 44] };

    // The cage: wicker, a dome of bars; the door is the front's middle bars.
    function cage(r, open, part) {
      const x0 = CX - 8, y0 = CY - 13, wood = [150, 102, 52], dark = [92, 60, 28], floor = [118, 84, 44];
      if (part !== 'front') {
        for (let x = 1; x < 16; x++) put(r, x0 + x, y0 + 12, floor);
        for (let x = 3; x < 14; x++) put(r, x0 + x, y0, dark);
        for (let x = 1; x < 16; x++) put(r, x0 + x, y0 + 1, dark);
      }
      if (part !== 'back') {
        for (let x = 0; x <= 16; x += 2) {
          const door = x >= 6 && x <= 10;
          if (door && open) continue;
          const top = (x <= 1 || x >= 15) ? 3 : x <= 3 || x >= 13 ? 2 : 1;
          for (let y = top; y <= 12; y++) put(r, x0 + x, y0 + y, (x % 4 === 0) ? wood : dark);
        }
        for (let x = 0; x <= 16; x++) { put(r, x0 + x, y0 + 12, dark); if (x >= 2 && x <= 14) put(r, x0 + x, y0 + 6, wood); }
        if (open) for (let y = 7; y <= 12; y++) put(r, x0 + 11 + Math.round((y - 7) / 2), y0 + y, wood);   // the door, swung out
      }
    }
    const CAGE_FLOOR = [CX, CY - 2];

    // The keeper (pullarius), standing by the cage with a hand out to its door — at the
    // height of the battle's own figures that watch him in the camp, a cloak over his left
    // shoulder, lit from the left, in his army's colours (the side's battle palette).
    const KEEPER = [
      '....ooo.....',
      '...ohhho....',
      '..ohhhsso...',
      '..ohssko....',
      '..ohsssSo...',
      '...osSSo....',
      '...oSSo.....',
      '..oCtTTo....',
      '.oCCtTTTo...',
      '.oCctTTTsso.',
      '.oCcTTTTo...',
      '.oCcTTTDo...',
      '.oCcBBBBo...',
      '.oCcTTTDo...',
      '..oCtTTDo...',
      '..oCtTTDo...',
      '..otTTTDDo..',
      '..oTTTTDDo..',
      '...oLLoLLo..',
      '...oLSoLSo..',
      '...oLSoLSo..',
      '...oLSoLSo..',
      '..oFFo.oFFo.',
    ];
    function keeper(r, x, y, side) {
      const pal = (side && side.pal) || {};
      const T = rgbOf(pal.tunic, [168, 44, 34]), skin = rgbOf(pal.skin, [214, 164, 118]), C = rgbOf(pal.cloak, [122, 26, 8]);
      const K = { o: [40, 30, 22], h: [64, 42, 24], s: skin, S: shade(skin, 0.82), k: [24, 16, 10], L: shade(skin, 0.94),
        T: T, t: T.map(v => Math.min(255, Math.round(v * 1.18))), D: shade(T, 0.72),
        C: C, c: shade(C, 0.7), B: rgbOf(pal.leather, [107, 58, 20]), F: [106, 70, 38] };
      stamp(r, KEEPER, K, Math.round(x) - 6, Math.round(y) - KEEPER.length);
    }
    let SIDE = null;                                       // the army's colours, from paintStatic

    function paintStatic(r, side) {
      SIDE = side;
      // The trampled clearing under the rite, grain strewn about the heaps.
      const strewn = (x, y, n) => n > 0.965 && signs.some(([sx, sy]) => Math.abs(x - sx) < 7 && Math.abs(y - sy - 5) < 4) ? HP.g : null;
      worn(r, { cx: CX, cy: CY + 7, rx: RX + 14, ry: RY + 12, col: [78, 60, 40], seed: 11, speck: strewn });
      for (let x = -9; x <= 9; x++) { put(r, CX + x, CY, [46, 34, 22], 150); if (Math.abs(x) < 8) put(r, CX + x - 1, CY + 1, [46, 34, 22], 110); }   // the cage's shadow
      for (let i = 0; i < N; i++) {
        const p = signAt(i), hx = Math.round(p[0]), hy = Math.round(p[1]);
        for (let x = -4; x <= 5; x++) put(r, hx + x - 1, hy + 1, [52, 38, 24], Math.abs(x) > 3 ? 110 : 170);   // the heap's shadow
        stamp(r, HEAP, HP, hx - 4, hy - 3);
      }
    }

    /** The hen's walk: out of the cage to the arc, then from heap to heap, slowing, to winIdx. */
    function plan(winIdx, sev, rnd) {
      const clamp = u => Math.max(0, Math.min(N - 1, u));
      const sgn = rnd() < 0.5 ? -1 : 1;
      const s3 = clamp(winIdx + sgn * (1 + Math.floor(rnd() * 2)));
      const s2 = clamp(s3 - sgn * (2 + Math.floor(rnd() * 3)));
      const s1 = clamp(s2 + sgn * (3 + Math.floor(rnd() * 3)));
      const stops = [s1, s2, s3, winIdx].filter((s, i, a) => i === 0 || s !== a[i - 1]);
      const segs = [];
      let t = 620, u = 5.5;
      const speeds = [0.0080, 0.0060, 0.0044, 0.0032];   // heaps per ms, slowing
      stops.forEach((s, i) => {
        const d = Math.abs(s - u);
        const dur = Math.max(260, d / speeds[Math.min(i, speeds.length - 1)]);
        segs.push({ u0: u, u1: s, t0: t, t1: t + dur });
        t += dur;
        u = s;
        if (i < stops.length - 1) { segs.push({ u0: u, u1: u, t0: t, t1: t + 320, peck: true }); t += 320; }
      });
      return { winIdx: winIdx, sev: sev, segs: segs, motionMs: t, seed: Math.floor(rnd() * 1e6) };
    }

    function paintLive(r, pl, t, idleT) {
      keeper(r, CX - 15, CY, SIDE);
      // Before the consult: the hen inside the cage, now and then pecking at its floor.
      if (t < 0 || !pl) {
        cage(r, false, 'back');
        const ph = Math.floor(idleT / 160);
        hen(r, CAGE_FLOOR[0], CAGE_FLOOR[1], (Math.floor(idleT / 2400) % 2) ? -1 : 1, (ph % 9 === 0 || ph % 9 === 2) ? 'peck' : 'stand', 0);
        cage(r, false, 'front');
        return { cursor: null };
      }
      const open = t > 140;
      const out = 620;
      if (t < out) {                                   // stepping out of the cage to the arc
        cage(r, open, 'back');
        const u = smooth(Math.max(0, (t - 160) / (out - 160)));
        const a = CAGE_FLOOR, b = henAt(5.5);
        const x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
        const inside = u < 0.35;
        if (!inside) cage(r, open, 'front');
        hen(r, x, y, 1, 'stand', Math.floor(t / 110));
        if (inside) cage(r, open, 'front');
        return { cursor: null };
      }
      cage(r, true, 'back'); cage(r, true, 'front');
      if (t < pl.motionMs) {
        let seg = pl.segs[pl.segs.length - 1];
        for (const s of pl.segs) if (t >= s.t0 && t < s.t1) { seg = s; break; }
        const k = (t - seg.t0) / (seg.t1 - seg.t0);
        const u = seg.peck ? seg.u0 : seg.u0 + (seg.u1 - seg.u0) * smooth(k);
        const p = henAt(u);
        const face = seg.peck ? (seg.u0 >= 5.5 ? -1 : 1) : (seg.u1 >= seg.u0 ? 1 : -1);
        const pose = seg.peck ? (Math.floor((t - seg.t0) / 90) % 2 ? 'stand' : 'peck') : 'stand';
        hen(r, p[0], p[1], face, pose, Math.floor(t / 100));
        return { cursor: u };
      }
      // The landing.
      const L = t - pl.motionMs, [hx, hy] = henAt(pl.winIdx);
      const face0 = pl.winIdx >= 5.5 ? -1 : 1;
      if (pl.sev === 'good') {
        const greedy = L < 1100;
        const pose = Math.floor(L / (greedy ? 110 : 520)) % 2 ? 'stand' : 'peck';
        hen(r, hx, hy, face0, pose, 0);
        const bk = beak(hx, hy, face0);
        for (let g = 0; g < 14; g++) {                 // the grain falling from her beak
          const tg = L - g * 85;
          if (tg < 0 || tg > 520) continue;
          const q = tg / 520, sx = (hash(pl.seed + g) - 0.5) * 10;
          put(r, bk[0] + sx * q, bk[1] + 2 + q * 5 - Math.sin(q * Math.PI) * 4, [244, 210, 118]);
        }
      } else if (pl.sev === 'bad') {
        const turned = L > 380;
        const face = turned ? -face0 : face0;
        const pose = L < 200 ? 'peck' : (L > 420 && L < 1500 && Math.floor(L / 120) % 2) ? 'flap' : 'stand';
        hen(r, hx - (turned ? face0 * 3 : 0), hy, face, pose, 0);
        for (let f = 0; f < 4; f++) {                  // a feather or two, drifting down
          const tf = L - 500 - f * 230;
          if (tf < 0 || tf > 1400) continue;
          const q = tf / 1400;
          put(r, hx + (hash(pl.seed + f * 7) - 0.5) * 14 + Math.sin(q * 9 + f) * 2, hy - 12 + q * 12, [236, 230, 214]);
        }
      } else {
        const pose = L < 220 ? 'peck' : 'look';
        const face = L < 900 ? face0 : (Math.floor((L - 900) / 800) % 2 ? face0 : -face0);
        hen(r, hx, hy, face, pose, 0);
        if (L > 120 && L < 700) put(r, beak(hx, hy, face0)[0], beak(hx, hy, face0)[1] - 1, [244, 210, 118]);   // the one grain
      }
      return { cursor: pl.winIdx };
    }

    return {
      w: W, h: H, signs: signs,
      verb: 'Open the cage',
      subtitle: () => 'The keeper opens the cage. If the sacred chickens eat, the gods approve.',
      paintStatic: paintStatic, plan: plan, paintLive: paintLive,
    };
  })();

  // ── Macedon — the sphagia ───────────────────────────────────────────────────
  // Before the line, the seer kills the victim over a fan-shaped stone cut with twelve
  // runnels, each ending in a cup at the rim; each sign's marker stands out along its
  // runnel's line (the stone is an altar stone, some 5 m across, at the men's scale — the
  // markers keep their room on a wider arc). The blood fills the basin, wavers along the
  // runnels' heads and runs down one: full and bright to its cup (good), creeping and
  // clotting halfway (bad), or splitting into two (weird). Stylised: a dark trickle, no gore.
  // Greek armies sacrificed at the line and the seer read the victim (Xenophon, Anab. 6.5.8).
  const SPH = (function () {
    const W = 176, H = 68, CX = 88, CY = 17, N = 12;
    const RX = 30, RY = 13;                                // the stone's runnels
    const TX = 74, TY = 34;                                // the signs' markers, on the same rays
    const STONE = [[128, 118, 100], [168, 158, 136], [196, 186, 164], [216, 208, 188]];
    const GROOVE = [96, 86, 72], BLOOD = [118, 20, 16], BLOOD_HI = [164, 36, 26], BLOOD_DK = [74, 12, 10];
    const dirOf = u => { const f = Math.PI * (0.1 + 0.8 * u / (N - 1)); return [-Math.cos(f), Math.sin(f)]; };
    const headOf = u => { const d = dirOf(u); return [CX + 7 * d[0], CY + 3 + 3 * d[1]]; };
    const endOf = u => { const d = dirOf(u); return [CX + RX * d[0], CY + RY * d[1]]; };
    const signs = [];
    for (let i = 0; i < N; i++) { const d = dirOf(i); signs.push([CX + TX * d[0], CY + TY * d[1] + 8]); }

    // A runnel as its pixels, head to end.
    function runnel(u) {
      const a = headOf(u), b = endOf(u), n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])), pts = [];
      for (let s = 0; s <= n; s++) {
        const x = Math.round(a[0] + (b[0] - a[0]) * s / n), y = Math.round(a[1] + (b[1] - a[1]) * s / n);
        const l = pts[pts.length - 1];
        if (!l || l[0] !== x || l[1] !== y) pts.push([x, y]);
      }
      return pts;
    }
    const RUNNELS = [];
    for (let i = 0; i < N; i++) RUNNELS.push(runnel(i));

    // The seer (mantis), kneeling, facing right: a wreath, a white chiton with a border in
    // his army's colour. His knife arm is drawn on its own, by pose.
    const SEER = [
      '...gGgg....',
      '..ghhhhg...',
      '..hhssso...',
      '..hhsks....',
      '..hssss....',
      '...bbbo....',
      '..oWWWo....',
      '.oWWWWWo...',
      '.oWwWWWo...',
      '.oWwWWWo...',
      '.oWwWWWo...',
      '.oTTTTTo...',
      '.oWwWWWWWo.',
      '.oWwWWWWWWo',
      '..owwWWWWWo',
      '..osoooooso',
    ];
    const SEER_LOOKS = {
      iberian: { rows: { 0: '...DDDD....', 1: '..DDDDDD...', 2: '..DDssso...', 3: '..DDsks....', 4: '..Dssss....', 5: '..DDbbo....' }, pal: { D: [46, 42, 40] } },   // a hood of the dark wool sagum, no wreath
    };
    // The victim, a white ram: standing, held by the horn; then fallen across the basin.
    const RAM = [
      '.hh...........',
      'hhkh..........',
      'hkkkwwwwwwww..',
      '.kkwWwWwWwWwww',
      '..wwwwwwwwwwww',
      '..wWwWwWwWwWww',
      '...wwwwwwwwww.',
      '...l.l....l.l.',
      '...l.l....l.l.',
      '...d.d....d.d.',
    ];
    const RAM_DOWN = [
      '.hh............',
      'hkkwwwwwwwwww..',
      '.kwWwWwWwWwWww.',
      '..wwwwwwwwwwwww',
      '...ll.....ll...',
    ];
    const RP = { h: [196, 168, 112], k: [64, 52, 44], w: [236, 230, 214], W: [206, 198, 180], l: [180, 170, 150], d: [60, 48, 40] };
    let SIDE = null;                                       // the army's colours, from paintStatic

    function seer(r, side, arm) {
      const pal = (side && side.pal) || {};
      const skin = rgbOf(pal.skin, [214, 164, 118]);
      const K = { o: [40, 30, 22], g: [70, 120, 52], G: [110, 160, 70], h: [90, 70, 52], s: skin, k: [24, 16, 10], b: [120, 104, 90],
        W: [232, 226, 210], w: [196, 188, 170], T: rgbOf(pal.tunic, [130, 40, 130]) };
      const x0 = CX - 17, y0 = CY + 3 - SEER.length, [rows, KK] = dressed(SEER, K, SEER_LOOKS);
      stamp(r, rows, KK, x0, y0);
      const sx = x0 + 6, sy = y0 + 8;                      // the shoulder
      const knife = [210, 214, 220];
      if (arm === 'up') {                                  // the knife raised
        for (let j = 0; j < 5; j++) put(r, sx + 1, sy - j, skin);
        for (let j = 0; j < 3; j++) put(r, sx + 1, sy - 5 - j, knife);
      } else if (arm === 'down') {                         // the stroke
        for (let j = 0; j < 5; j++) put(r, sx + 1 + j, sy + Math.round(j * 0.6), skin);
        put(r, sx + 6, sy + 3, knife); put(r, sx + 7, sy + 4, knife);
      } else {                                             // a hand on the victim's horn
        for (let j = 0; j < 5; j++) put(r, sx + 1 + j, sy, skin);
        if (arm === 'low') { put(r, sx + 1, sy + 2, knife); put(r, sx + 1, sy + 3, knife); }
      }
    }

    function paintStatic(r, side) {
      SIDE = side;
      // The trampled ground before the line, the stone on it (it was a band cut flat by the
      // raster's top and foot: the patch now lies wholly inside).
      worn(r, { cx: CX, cy: CY + 13, rx: TX + 12, ry: TY + 6, col: [80, 66, 44], alpha: 140, seed: 23 });
      // A peg where each marker stands, on its runnel's line.
      for (let i = 0; i < N; i++) { const d = dirOf(i); put(r, CX + TX * d[0], CY + TY * d[1] + 1, [92, 70, 44]); }
      // The stone: a fan below its top edge, pale and worn in calm patches (not per-pixel
      // grain), its back rim catching the light, its front face in shade, its shadow on the ground.
      const k = II.battleFortArt.kit, inStone = (x, y) => ((x - CX) / (RX + 7)) ** 2 + ((y - CY) / (RY + 6)) ** 2 < 1 && y >= CY - 9;
      for (let x = CX - RX - 8; x <= CX + RX + 8; x++) {
        let foot = -1;
        for (let y = CY - 9; y < H; y++) if (inStone(x, y)) foot = y;
        if (foot >= 0) { put(r, x - 1, foot + 1, [50, 40, 28], 170); put(r, x - 2, foot + 2, [50, 40, 28], 90); }
      }
      for (let y = CY - 9; y < H; y++) for (let x = 0; x < W; x++) {
        if (!inStone(x, y)) continue;
        const edge = !inStone(x, y + 2);                  // the last rows before the rim: its face
        const v = 2 + (k.vn(x, y * 2, 5, 77) - 0.5) * 1.3 + (hash(x * 31 + y * 17) > 0.96 ? -0.8 : 0);
        const tone = edge ? 0 : !inStone(x, y - 1) ? 3 : Math.max(1, Math.min(3, Math.floor(v) + (k.dith(x, y, v - Math.floor(v)) ? 1 : 0)));
        put(r, x, y, STONE[tone]);
      }
      // The basin, and the twelve runnels with their cups.
      for (let y = -2; y <= 2; y++) for (let x = -6; x <= 6; x++) {
        if ((x / 6.5) ** 2 + (y / 2.6) ** 2 < 1) put(r, CX + x, CY + 3 + y, y < 0 ? STONE[0] : GROOVE);
      }
      RUNNELS.forEach(pts => pts.forEach(([x, y], s) => {
        if (s < 1) return;
        put(r, x, y, GROOVE);
        put(r, x, y - 1, STONE[3]);
      }));
      for (let i = 0; i < N; i++) {
        const [ex, ey] = endOf(i);
        for (let x = -1; x <= 1; x++) put(r, ex + x, ey, GROOVE);
        put(r, ex, ey + 1, STONE[0]);
      }
    }

    /** The blood's wandering: the stroke, the basin filling, then from runnel to runnel,
     *  slowing, to winIdx. */
    function plan(winIdx, sev, rnd) {
      const clamp = u => Math.max(0, Math.min(N - 1, u));
      const sgn = rnd() < 0.5 ? -1 : 1;
      const s3 = clamp(winIdx + sgn * (1 + Math.floor(rnd() * 2)));
      const s2 = clamp(s3 - sgn * (2 + Math.floor(rnd() * 3)));
      const s1 = clamp(s2 + sgn * (3 + Math.floor(rnd() * 3)));
      const stops = [s1, s2, s3, winIdx].filter((s, i, a) => i === 0 || s !== a[i - 1]);
      const segs = [];
      let t = 1050, u = 5.5;
      const speeds = [0.0085, 0.0062, 0.0045, 0.0032];
      stops.forEach((s, i) => {
        const dur = Math.max(240, Math.abs(s - u) / speeds[Math.min(i, speeds.length - 1)]);
        segs.push({ u0: u, u1: s, t0: t, t1: t + dur });
        t += dur;
        u = s;
        if (i < stops.length - 1) { segs.push({ u0: u, u1: u, t0: t, t1: t + 300, hold: true }); t += 300; }
      });
      return { winIdx: winIdx, sev: sev, segs: segs, motionMs: t, seed: Math.floor(rnd() * 1e6) };
    }

    function blood(r, u, frac, dark) {
      const pts = RUNNELS[Math.round(u)], n = Math.max(1, Math.round(pts.length * frac));
      for (let s = 0; s < n; s++) put(r, pts[s][0], pts[s][1], s === n - 1 && !dark ? BLOOD_HI : dark ? BLOOD_DK : BLOOD);
    }

    function paintLive(r, pl, t, idleT) {
      if (t < 0 || !pl) {                                  // before: the victim held at the stone
        const step = Math.floor(idleT / 900) % 5 === 0 ? 1 : 0;
        stamp(r, RAM, RP, CX + 1 + step, CY + 1 - RAM.length);
        seer(r, SIDE, 'hold');
        return { cursor: null };
      }
      const fallen = t >= 420;
      if (fallen) stamp(r, RAM_DOWN, RP, CX - 2, CY + 2 - RAM_DOWN.length);
      else stamp(r, RAM, RP, CX + 1, CY + 1 - RAM.length);
      seer(r, SIDE, t < 260 ? 'up' : t < 420 ? 'down' : 'low');
      // The basin fills.
      const fill = Math.max(0, Math.min(1, (t - 420) / 560));
      for (let y = 0; y <= 2; y++) for (let x = -5; x <= 5; x++) {
        if ((x / (5.5 * fill + 0.01)) ** 2 + (y / 2) ** 2 < 1) put(r, CX + x, CY + 3 + y, y === 0 ? BLOOD_HI : BLOOD);
      }
      if (t < 1050) return { cursor: null };
      if (t < pl.motionMs) {                               // wavering at the runnels' heads
        let seg = pl.segs[pl.segs.length - 1];
        for (const s of pl.segs) if (t >= s.t0 && t < s.t1) { seg = s; break; }
        const k = (t - seg.t0) / (seg.t1 - seg.t0);
        const u = seg.hold ? seg.u0 : seg.u0 + (seg.u1 - seg.u0) * smooth(k);
        const h = headOf(u);
        put(r, h[0], h[1], BLOOD_HI); put(r, h[0] + 1, h[1], BLOOD);
        if (seg.hold) blood(r, u, 0.06 + 0.08 * Math.sin(k * Math.PI), false);   // a tongue, tasting
        return { cursor: u };
      }
      const L = t - pl.motionMs, w = pl.winIdx;
      if (pl.sev === 'good') {
        blood(r, w, Math.min(1, L / 650), false);
        if (L > 650) { const e = endOf(w); put(r, e[0] - 1, e[1], BLOOD); put(r, e[0], e[1], (Math.floor(L / 260) % 2) ? BLOOD_HI : BLOOD); put(r, e[0] + 1, e[1], BLOOD); }
      } else if (pl.sev === 'bad') {
        const f = Math.min(0.5, L / 1500);
        blood(r, w, f, L > 900);
      } else {
        blood(r, w, Math.min(1, L / 800), false);
        const v = w + (w >= N - 1 ? -1 : 1);
        blood(r, v, Math.min(0.75, L / 900), false);
      }
      return { cursor: w };
    }

    return {
      w: W, h: H, signs: signs,
      verb: 'Make the sacrifice',
      subtitle: () => 'The seer kills the victim before the line. Where its blood runs, the gods have spoken.',
      figures: { seer, ram: (r, down) => stamp(r, down ? RAM_DOWN : RAM, RP, CX + 1, CY + 1 - (down ? RAM_DOWN : RAM).length) },   // (each on its own: omen-3d-macedon.js)
      paintStatic: paintStatic, plan: plan, paintLive: paintLive,
    };
  })();

  // ── Carthage — the smoke over the stelae ────────────────────────────────────
  // The priest of Baal lights the incense on a stepped altar; twelve small stelae stand in a
  // crescent before it, each carved with its sign as the stelae of the tophet were. The
  // smoke rises, leans, drifts from stele to stele and comes to hang over one: rising straight
  // and white above it (good), going dark and sinking to the ground there (bad), or parting
  // in two (weird). The stelae of the tophet carry Tanit's sign; incense was burnt to Baal.
  const SMOKE = (function () {
    const W = 176, H = 66, CX = 88, CY = 30, RX = 72, RY = 16, N = 12;
    const STONE = [[150, 132, 100], [184, 166, 128], [212, 196, 160], [232, 220, 190]];
    const LIT_AT = 650;                                    // the fire caught
    function signAt(u) {
      const th = Math.PI * (1.12 + 0.76 * (u / (N - 1)));
      return [CX + RX * Math.cos(th), CY + 6 - RY * Math.sin(th)];
    }
    const signs = [];
    for (let i = 0; i < N; i++) { const p = signAt(i); signs.push([p[0], p[1] - 10]); }
    const SRC = [CX, CY - 13];                             // the bowl on the altar

    // The priest, shaven-headed, in white linen with a band in his army's colour, a torch in
    // his hand until the fire is lit.
    const PRIEST = [
      '....sss.....',
      '...sssss....',
      '..ssssso....',
      '..ssssko....',
      '..osssss....',
      '...osSSo....',
      '...oSSo.....',
      '..oWWWWo....',
      '.oWWWWWWo...',
      '.oWwWWWWsso.',
      '.oWwWWWWo...',
      '.oWwWWWWo...',
      '.oTTTTTTo...',
      '.oWwWWWWo...',
      '..oWwWWWo...',
      '..oWwWWWo...',
      '..oWwWWWWo..',
      '..oWwWWWWo..',
      '..oWwWWWWWo.',
      '..owwwwwwwo.',
      '...oSo.oSo..',
      '..oFFo.oFFo.',
    ];
    const PRIEST_LOOKS = {
      numidian: { rows: { 0: '....hhh.....', 1: '...hhhhh....', 2: '..hhssso....', 3: '..hhssko....', 4: '..ohssss....', 5: '...obbbo....', 6: '...obbo.....' }, pal: { h: [40, 28, 20], b: [44, 30, 22] } },   // dark curls and a beard, not the shaven Punic head
      kahin: { rows: { 0: '...KKKK.....', 1: '..KKKKKK....', 2: '..AAAAAA....', 3: '..Kssskoo...', 4: '..Kbbbbo....', 5: '..KobbSo....', 6: '..KoSSo.....' }, pal: { K: [222, 214, 196], A: [52, 38, 28], b: [44, 30, 22] } },   // a headcloth held by a cord, a beard
    };
    let SIDE = null;
    function priest(r, side, torch) {
      const pal = (side && side.pal) || {};
      const skin = rgbOf(pal.skin, [200, 152, 104]);
      const K = { o: [40, 30, 22], s: skin, S: shade(skin, 0.82), k: [24, 16, 10], W: [236, 230, 214], w: [200, 192, 172],
        T: rgbOf(pal.tunic, [40, 70, 190]), F: [106, 70, 38] };
      const x0 = CX - 21, y0 = CY + 1 - PRIEST.length, [rows, KK] = dressed(PRIEST, K, PRIEST_LOOKS);
      stamp(r, rows, KK, x0, y0);
      if (torch) {                                         // the torch held out to the altar
        const tx = x0 + 11, ty = y0 + 8;
        for (let j = 0; j < 4; j++) put(r, tx + j, ty - j, [110, 72, 38]);
        put(r, tx + 4, ty - 5, [255, 200, 90]); put(r, tx + 4, ty - 6, [240, 130, 40]); put(r, tx + 5, ty - 5, [240, 130, 40]);
      }
    }

    function altar(r) {
      // a stepped stone altar: a broad base, the body, the top slab, the bowl
      const rows = [[CY, 16, 0], [CY - 1, 16, 0], [CY - 2, 14, 1], [CY - 3, 12, 1], [CY - 4, 12, 2], [CY - 5, 12, 2], [CY - 6, 12, 2],
        [CY - 7, 12, 2], [CY - 8, 12, 2], [CY - 9, 14, 3], [CY - 10, 14, 3], [CY - 11, 8, 1], [CY - 12, 8, 0]];
      rows.forEach(([y, w, tone]) => {
        const x0 = CX - (w >> 1);
        for (let x = 0; x < w; x++) put(r, x0 + x, y, x === 0 ? STONE[Math.min(3, tone + 1)] : x === w - 1 ? STONE[Math.max(0, tone - 1)] : STONE[tone]);
      });
      for (let x = -2; x <= 2; x++) put(r, CX + x, CY - 6, STONE[0]);           // a carved band
    }

    function stele(r, i) {
      const [x, y] = signAt(i), x0 = Math.round(x) - 2, y1 = Math.round(y);
      for (let j = 0; j < 9; j++) for (let k = 0; k < 5; k++) {
        if (j === 0 && (k === 0 || k === 4)) continue;    // the rounded top
        put(r, x0 + k, y1 - 8 + j, k === 0 ? STONE[3] : k === 4 ? STONE[0] : STONE[j < 2 ? 2 : 1]);
      }
      put(r, x0 + 2, y1 - 6, [92, 76, 52]);                // the sign of Tanit, carved
      put(r, x0 + 1, y1 - 5, [92, 76, 52]); put(r, x0 + 2, y1 - 5, [92, 76, 52]); put(r, x0 + 3, y1 - 5, [92, 76, 52]);
      put(r, x0 + 2, y1 - 4, [92, 76, 52]); put(r, x0 + 1, y1 - 3, [92, 76, 52]); put(r, x0 + 3, y1 - 3, [92, 76, 52]);
      for (let k = -1; k <= 5; k++) put(r, x0 + k, y1 + 1, [60, 46, 30], 120);   // its shadow
    }

    function paintStatic(r, side) {
      SIDE = side;
      worn(r, { cx: CX, cy: CY + 7, rx: RX + 14, ry: RY + 12, col: [100, 84, 58], seed: 31 });   // sandy, swept
      for (let i = 0; i < N; i++) stele(r, i);
      for (let x = -9; x <= 8; x++) put(r, CX + x, CY + 1, [60, 46, 30], Math.abs(x) > 7 ? 100 : 150);   // the altar's shadow
      altar(r);
    }

    function plan(winIdx, sev, rnd) {
      const clamp = u => Math.max(0, Math.min(N - 1, u));
      const sgn = rnd() < 0.5 ? -1 : 1;
      const s3 = clamp(winIdx + sgn * (1 + Math.floor(rnd() * 2)));
      const s2 = clamp(s3 - sgn * (2 + Math.floor(rnd() * 3)));
      const s1 = clamp(s2 + sgn * (3 + Math.floor(rnd() * 3)));
      const stops = [s1, s2, s3, winIdx].filter((s, i, a) => i === 0 || s !== a[i - 1]);
      const segs = [];
      let t = LIT_AT + 450, u = 5.5;
      const speeds = [0.0060, 0.0046, 0.0034, 0.0025];     // smoke is slow
      stops.forEach((s, i) => {
        const dur = Math.max(320, Math.abs(s - u) / speeds[Math.min(i, speeds.length - 1)]);
        segs.push({ u0: u, u1: s, t0: t, t1: t + dur });
        t += dur;
        u = s;
        if (i < stops.length - 1) { segs.push({ u0: u, u1: u, t0: t, t1: t + 340, hold: true }); t += 340; }
      });
      return { winIdx: winIdx, sev: sev, segs: segs, motionMs: t, seed: Math.floor(rnd() * 1e6) };
    }

    function fire(r, t, size) {
      for (let i = 0; i < 6; i++) {
        const x = CX - 3 + i, h = Math.round(size * (1 + 0.7 * Math.sin(t * 0.02 + i * 1.9)));
        for (let j = 0; j < h; j++) put(r, x, SRC[1] - 1 - j, j >= h - 1 ? [255, 214, 110] : j > 1 ? [244, 140, 44] : [204, 70, 28]);
      }
    }
    // The plume: puffs rising from the bowl along a curve to (tx, ty), drifting as they go.
    function plume(r, t, tx, ty, col, n, spread) {
      const cx = SRC[0] + (tx - SRC[0]) * 0.15, cy = Math.min(SRC[1], ty) - 14;
      for (let i = 0; i < n; i++) {
        const s = ((i / n) + t * 0.00055) % 1, q = 1 - s;
        const x = q * q * SRC[0] + 2 * q * s * cx + s * s * tx + Math.sin(t * 0.003 + i * 2.3) * (1 + s * spread);
        const y = q * q * SRC[1] + 2 * q * s * cy + s * s * ty;
        const w = 2 + Math.round(s * 3), a = Math.round(240 * (0.5 + 0.5 * (1 - s * 0.55)));
        for (let k = 0; k < w; k++) for (let j = 0; j < w; j++) if (!(k === 0 && j === 0 && w > 2)) put(r, x + k - (w >> 1), y + j - (w >> 1), col, a);
      }
    }

    function paintLive(r, pl, t, idleT) {
      const pale = [222, 216, 206];
      if (t < 0 || !pl) {                                  // before: embers, a thread of smoke
        for (let i = 0; i < 4; i++) if ((Math.floor(idleT / 230) + i) % 3) put(r, CX - 2 + i, SRC[1] - 1, [170, 60, 30]);
        for (let j = 0; j < 7; j++) put(r, SRC[0] + Math.round(Math.sin(idleT * 0.002 + j * 0.7)), SRC[1] - 3 - j * 2, pale, 120 - j * 12);
        priest(r, SIDE, true);
        return { cursor: null };
      }
      priest(r, SIDE, t < LIT_AT);
      const grow = Math.min(1, Math.max(0, (t - LIT_AT + 250) / 400));
      if (grow > 0) fire(r, t, 1 + grow * 2.5);
      if (t < LIT_AT + 450) {                              // the smoke rising straight as it catches
        plume(r, t, SRC[0], SRC[1] - 30, pale, Math.round(6 + 10 * grow), 1);
        return { cursor: null };
      }
      const over = u => { const p = signAt(u); return [p[0], p[1] - 24]; };
      if (t < pl.motionMs) {                               // drifting from stele to stele
        let seg = pl.segs[pl.segs.length - 1];
        for (const s of pl.segs) if (t >= s.t0 && t < s.t1) { seg = s; break; }
        const k = (t - seg.t0) / (seg.t1 - seg.t0);
        const u = seg.hold ? seg.u0 + Math.sin(k * Math.PI * 2) * 0.12 : seg.u0 + (seg.u1 - seg.u0) * smooth(k);
        const o = over(u);
        plume(r, t, o[0], o[1], pale, 26, 2);
        return { cursor: u };
      }
      const L = t - pl.motionMs, w = pl.winIdx, o = over(w), base = signAt(w);
      if (pl.sev === 'good') {                             // a tall white column over the stele
        plume(r, t, o[0], o[1], [244, 242, 236], 18, 1.5);
        const hgt = Math.min(22, L / 40);
        for (let j = 0; j < hgt; j++) {
          const x = o[0] + Math.round(Math.sin(t * 0.004 + j * 0.5) * 0.8);
          put(r, x, o[1] - j, [248, 246, 240], 230 - j * 6); put(r, x + 1, o[1] - j, [232, 228, 220], 200 - j * 6);
        }
      } else if (pl.sev === 'bad') {                       // dark, sinking, creeping on the ground
        const f = Math.min(1, L / 900), dark = pale.map(v => Math.round(v - (v - 64) * f));
        const ty = o[1] + (base[1] - 3 - o[1]) * f;
        plume(r, t, o[0], ty, dark, 18, 2);
        const sp = Math.round(f * 12);
        for (let k = -sp; k <= sp; k++) if ((k + Math.floor(t / 120)) % 3) put(r, base[0] + k, base[1] - 2 + (k & 1), dark, 170 - Math.abs(k) * 8);
      } else {                                             // parting in two
        const v = w + (w >= N - 1 ? -1 : 1), ov = over(v), f = Math.min(1, L / 700);
        plume(r, t, o[0], o[1], pale, 14, 2);
        plume(r, t + 900, o[0] + (ov[0] - o[0]) * f, o[1] + (ov[1] - o[1]) * f, pale, 12, 2);
      }
      return { cursor: w };
    }

    return {
      w: W, h: H, signs: signs,
      verb: 'Light the altar',
      subtitle: () => 'The priest lights the incense. Where its smoke comes to rest, the gods have spoken.',
      figures: { priest },                                 // (on his own: omen-3d-carthage.js)
      paintStatic: paintStatic, plan: plan, paintLive: paintLive,
    };
  })();

  // ── The Arverni — the hare ──────────────────────────────────────────────────
  // At the edge of the oak grove, twelve standing stones in a ring, each carved with its
  // sign. The druid holds a hare inside his cloak; he lets it go, it darts from stone to stone
  // and bolts out of the ring past one: away clean with the sun (good), against the sun,
  // doubling back (bad), or it stops dead at the stone and sits up, ears high (weird).
  // A hare let go from a cloak to read the war is Boudica's (Dio 62.6); the labels already
  // have it running sunwise and widdershins.
  const HARE = (function () {
    const W = 176, H = 66, CX = 88, CY = 30, RX = 72, RY = 16, N = 12;
    const STONE = [[96, 98, 96], [128, 130, 126], [156, 158, 150], [184, 186, 178]];
    const OUT = 520;                                       // the hare let go
    function signAt(u) {
      const th = Math.PI * (1.12 + 0.76 * (u / (N - 1)));
      return [CX + RX * Math.cos(th), CY + 6 - RY * Math.sin(th)];
    }
    const signs = [];
    for (let i = 0; i < N; i++) { const p = signAt(i); signs.push([p[0], p[1] - 10]); }

    // The hare, side on, facing right: running (two frames) and sitting up.
    const RUN = [
      ['......#.#.', '.....####.', '.###.#####', '########..', '.####.....', '#....#....'],
      ['......#.#.', '.....####.', '.########.', '#######...', '..##..#...', '.#.....#..'],
    ];
    const SIT = ['...#.#', '...#.#', '..####', '..####', '.####.', '#####.', '.####.', '.#.##.'];
    const HP = { '#': [190, 156, 112] };                    // sandy brown, to show on the clearing
    function hare(r, x, y, face, frame) {
      const rows = frame === 'sit' ? SIT : RUN[frame & 1], w = rows[0].length;
      stamp(r, rows, HP, Math.round(x) - (w >> 1), Math.round(y) - rows.length, face < 0);
      put(r, Math.round(x) + (face > 0 ? (frame === 'sit' ? 1 : 3) : -(frame === 'sit' ? 1 : 3)), Math.round(y) - rows.length + (frame === 'sit' ? 3 : 2), [24, 16, 10]);
    }

    // The druid: long white robe, an oak-leaf wreath, a grey beard, his cloak in his army's
    // colour (the hare held in its fold until it goes).
    const DRUID = [
      '...gGgg.....',
      '..ghhhhg....',
      '..hsssso....',
      '..hsksso....',
      '..hbbbbo....',
      '..obbbb.....',
      '..oCbbWo....',
      '.oCCWWWWo...',
      '.oCcWWWWsso.',
      '.oCcWWWWo...',
      '.oCcWwWWo...',
      '.oCcWwWWo...',
      '.oCcWwWWo...',
      '..oCWwWWo...',
      '..oCWwWWWo..',
      '..oCWwWWWo..',
      '..oCWwWWWWo.',
      '..oCWwWWWWo.',
      '..oWWwWWWWWo',
      '..owwwwwwwwo',
      '...oSo.oSo..',
      '..oFFo.oFFo.',
    ];
    const DRUID_LOOKS = {
      seeress: { rows: { 0: '............', 1: '...hhhh.....', 2: '..hhhhhh....', 3: '..hsksso....', 4: '..hsssso....', 5: '..hhsSh.....', 6: '..oChhWo....', 12: '.oCcBBBBo...' }, pal: { B: [176, 128, 60] } },   // grey-haired, in white, a bronze belt: the Cimbri's priestesses (Strabo 7.2.3); no wreath, no beard
    };
    let SIDE = null;
    function druid(r, side, holding) {
      const pal = (side && side.pal) || {};
      const skin = rgbOf(pal.skin, [224, 176, 136]);
      const K = { o: [40, 30, 22], g: [70, 110, 52], G: [110, 150, 70], h: [196, 192, 184], s: skin, k: [24, 16, 10],
        b: [206, 204, 196], W: [236, 232, 220], w: [200, 196, 184], C: rgbOf(pal.cloak, [58, 96, 32]),
        c: shade(rgbOf(pal.cloak, [58, 96, 32]), 0.7), S: shade(skin, 0.82), F: [106, 70, 38] };
      const x0 = CX - 6, y0 = CY - DRUID.length, [rows, KK] = dressed(DRUID, K, DRUID_LOOKS);
      stamp(r, rows, KK, x0, y0);
      if (holding) {                                       // the hare's head out of the cloak's fold
        put(r, x0 + 9, y0 + 9, HP['#']); put(r, x0 + 10, y0 + 9, HP['#']); put(r, x0 + 10, y0 + 7, HP['#']); put(r, x0 + 10, y0 + 8, HP['#']);
      }
    }

    function standing(r, i) {
      const [x, y] = signAt(i), x0 = Math.round(x) - 2, y1 = Math.round(y), h = 9 + (i % 3 === 1 ? 1 : 0);
      for (let j = 0; j < h; j++) for (let k = 0; k < 5; k++) {
        if (j < 2 && (k === 0 || k === 4)) continue;
        put(r, x0 + k, y1 - h + 1 + j, k === 0 ? STONE[3] : k === 4 ? STONE[0] : STONE[j < 3 ? 2 : 1]);
      }
      put(r, x0 + 2, y1 - h + 4, [70, 72, 70]); put(r, x0 + 1, y1 - h + 5, [70, 72, 70]); put(r, x0 + 3, y1 - h + 5, [70, 72, 70]);   // the carving
      put(r, x0 + 1, y1 - h + 3, [92, 120, 70]); put(r, x0 + 3, y1 - 2, [92, 120, 70]);                                            // moss
      for (let k = -1; k <= 5; k++) put(r, x0 + k, y1 + 1, [50, 46, 30], 110);
    }

    function paintStatic(r, side) {
      SIDE = side;
      const litter = (x, y, n) => n > 0.955 ? (n > 0.985 ? [150, 96, 40] : [118, 86, 44]) : null;   // oak leaves, last year's
      worn(r, { cx: CX, cy: CY + 7, rx: RX + 14, ry: RY + 12, col: [86, 72, 44], seed: 41, speck: litter });   // the trodden clearing
      for (let i = 0; i < N; i++) standing(r, i);
    }

    function plan(winIdx, sev, rnd) {
      const clamp = u => Math.max(0, Math.min(N - 1, u));
      const sgn = rnd() < 0.5 ? -1 : 1;
      const s3 = clamp(winIdx + sgn * (1 + Math.floor(rnd() * 2)));
      const s2 = clamp(s3 - sgn * (2 + Math.floor(rnd() * 3)));
      const s1 = clamp(s2 + sgn * (3 + Math.floor(rnd() * 3)));
      const stops = [s1, s2, s3, winIdx].filter((s, i, a) => i === 0 || s !== a[i - 1]);
      const segs = [];
      let t = OUT + 380, u = 5.5;
      const speeds = [0.0110, 0.0085, 0.0062, 0.0045];     // a hare is quick
      stops.forEach((s, i) => {
        const dur = Math.max(200, Math.abs(s - u) / speeds[Math.min(i, speeds.length - 1)]);
        segs.push({ u0: u, u1: s, t0: t, t1: t + dur });
        t += dur;
        u = s;
        if (i < stops.length - 1) { segs.push({ u0: u, u1: u, t0: t, t1: t + 260, hold: true }); t += 260; }
      });
      return { winIdx: winIdx, sev: sev, segs: segs, motionMs: t, seed: Math.floor(rnd() * 1e6) };
    }

    function paintLive(r, pl, t, idleT) {
      if (t < 0 || !pl) { druid(r, SIDE, true); return { cursor: null }; }
      druid(r, SIDE, t < OUT);
      const at = u => { const p = signAt(u); return [p[0], p[1] + 4]; };      // the hare runs just inside the ring
      if (t < OUT) return { cursor: null };
      if (t < OUT + 380) {                                 // out of the cloak to the ring's middle
        const q = smooth((t - OUT) / 380), a = [CX + 6, CY - 6], b = at(5.5);
        hare(r, a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, 1, Math.floor(t / 70));
        return { cursor: null };
      }
      if (t < pl.motionMs) {
        let seg = pl.segs[pl.segs.length - 1];
        for (const s of pl.segs) if (t >= s.t0 && t < s.t1) { seg = s; break; }
        const k = (t - seg.t0) / (seg.t1 - seg.t0);
        const u = seg.hold ? seg.u0 : seg.u0 + (seg.u1 - seg.u0) * smooth(k);
        const p = at(u), face = seg.hold ? (seg.u0 >= 5.5 ? 1 : -1) : (seg.u1 >= seg.u0 ? 1 : -1);
        hare(r, p[0], p[1], face, seg.hold ? (Math.floor(t / 300) % 2 ? 'sit' : 0) : Math.floor(t / 60));
        return { cursor: u };
      }
      const L = t - pl.motionMs, w = pl.winIdx, p = at(w);
      if (pl.sev === 'good') {                             // out past the stone, away with the sun
        const q = Math.min(1, L / 900), x = p[0] + q * 70, y = p[1] + q * 22;
        if (q < 1) hare(r, x, y, 1, Math.floor(t / 55));
        for (let i = 1; i < 5; i++) if (q > i * 0.05) put(r, x - i * 5, y - 1, [160, 136, 96], 160 - i * 30);   // its dust
      } else if (pl.sev === 'bad') {                       // out, then round against the sun and back
        const q = Math.min(1, L / 1300);
        const x = p[0] + Math.sin(q * Math.PI) * 30 - q * 12, y = p[1] + Math.sin(q * Math.PI) * 16;
        hare(r, x, y, q < 0.5 ? 1 : -1, Math.floor(t / 60));
      } else {                                             // it stops dead at the stone and sits up
        hare(r, p[0] + 4, p[1], -1, 'sit');
        if (Math.floor(L / 700) % 2) put(r, p[0] + 2, p[1] - 9, [138, 104, 70]);   // an ear flicks
      }
      return { cursor: w };
    }

    return {
      w: W, h: H, signs: signs,
      verb: 'Let the hare go',
      // (its seer in the people's own word: the Arverni's druid, a Germanic people's seeress — omen-visuals.md §19)
      subtitle: () => II.flavour.tCap('seer') + ' lets the hare go inside the stones. Where it leaves the ring, the gods have spoken.',
      figures: { druid, hare },                            // (each on its own: omen-3d-gaul.js)
      paintStatic: paintStatic, plan: plan, paintLive: paintLive,
    };
  })();

  if (window.II && II.omenCamp) {
    II.omenCamp.register('chickens', CH);
    II.omenCamp.register('sphagia', SPH);
    II.omenCamp.register('smoke', SMOKE);
    II.omenCamp.register('hare', HARE);
  }
  II.omenRiteArt = Object.assign(II.omenRiteArt || {}, { chickens: CH, sphagia: SPH, smoke: SMOKE, hare: HARE, _put: put, _stamp: stamp,
    // for the rites kept in files of their own (omen-rites-egypt.js)
    _kit: { put, stamp, rgbOf, shade, hash, smooth, worn, dressed } });
})();

;
// js/omen-rites-egypt.js
// ── Omen rites — Egypt's: the barque of Amun (F6) ─────────────────────────────
// docs/features/Implemented/omen-visuals.md §12. A rite as omen-rites-art.js describes them (its kit
// borrowed): twelve ostraca on the ground in an arc, each painted with its sign; the god's
// gilded barque on its carrying poles, on the shoulders of eight priests, the prophet by with
// his censer. Consulted, the priests carry it along the sherds; it sways, stops, moves on as
// the god wills, and halts over one: bowing over it (good), driving its bearers back from it
// (bad), or swinging between it and the next, undecided (weird). Alexander asked Amun at Siwa,
// where priests carried the god in a gilded boat and it moved as he willed (Diodorus 17.50;
// Curtius 4.7.23); petitions on ostraca laid before the god are attested.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const kit = II.omenRiteArt && II.omenRiteArt._kit;
  if (!kit) return;
  const { put, stamp, rgbOf, shade, hash, smooth } = kit;

  const BARQUE = (function () {
    const W = 176, H = 66, CX = 88, CY = 30, RX = 72, RY = 16, N = 12;
    const LIFT = 500, STEP = 800;                          // taken up; carried forward to the sherds
    const REST = [CX, CY + 2];                             // where the bearers wait, the god on their shoulders
    function signAt(u) {
      const th = Math.PI * (1.12 + 0.76 * (u / (N - 1)));
      return [CX + RX * Math.cos(th), CY + 6 - RY * Math.sin(th)];
    }
    const signs = [];
    for (let i = 0; i < N; i++) { const p = signAt(i); signs.push([p[0], p[1] - 7]); }
    const pathAt = u => { const p = signAt(u); return [p[0], p[1] - 14]; };  // just behind the sherds' tablets

    // A bearer, side on, facing right: shaven, bare to the waist, a white linen kilt; the pole
    // lies on his shoulder (row 6). Legs: standing, and two strides.
    const BODY = [
      '....sss...',
      '...sssss..',
      '...ssssss.',
      '...sSsks..',
      '...sssss..',
      '....sss...',
      '..sssssss.',
      '..sSsssss.',
      '..sSssss..',
      '..sSsss...',
      '..sSsss...',
      '..WWWWW...',
      '..WWWWWW..',
      '..WwWWWWW.',
      '..WwWWWWWW',
      '..WwWWWW..',
    ];
    const LEGS = {
      stand: ['...SS.ss..', '...SS.ss..', '...SS.ss..', '...SS.ss..', '...SS.ss..', '...SSFssF.'],
      a: ['...SSss...', '..SS..ss..', '..SS...ss.', '.SS....ss.', '.SS.....ss', 'FF......FF'],
      b: ['...ssSS...', '..ss..SS..', '..ss...SS.', '.ss....SS.', '.ss.....SS', 'FF......FF'],
    };
    let SIDE = null, PAL = null;
    function palette(side) {
      const pal = (side && side.pal) || {}, skin = rgbOf(pal.skin, [168, 112, 64]);
      return { s: skin, S: shade(skin, 0.8), k: [24, 16, 10], W: [238, 232, 216], w: [204, 196, 176], F: [96, 64, 36],
        o: [40, 30, 22], L: [196, 150, 70], l: [70, 44, 20], T: rgbOf(pal.tunic, [40, 70, 190]) };
    }
    function bearer(r, cx, feet, face, legs, far) {
      const K = far ? Object.fromEntries(Object.entries(PAL).map(([c, v]) => [c, shade(v, 0.74)])) : PAL;
      const x0 = Math.round(cx) - 5, y0 = Math.round(feet) - 21;
      stamp(r, BODY, K, x0, y0, face < 0);
      stamp(r, LEGS[legs], K, x0, y0 + 16, face < 0);
    }

    // The barque, prow toward `face`: a long gilded hull painted with a band along it, its ends
    // swept up to rams' heads on broad collars, crowned with the sun; the cabin (naos) veiled in
    // linen under a banded cornice and a frieze of uraei; struts down to the carrying poles.
    // tilt: the prow down (+) or up (−), as a shear, a px in 1/tilt along it.
    const G = { o: [92, 60, 20], d: [168, 122, 40], g: [214, 170, 62], G: [244, 210, 110] };
    const SUN_DISC = [206, 58, 36], BLUE = [40, 70, 150], WOOD = [[112, 78, 40], [150, 106, 56]];
    const HULL = 25, POLE = 29;                            // half the hull's length, the poles'
    const DECK = { g: [214, 170, 62], G: [244, 210, 110], b: [40, 70, 150], W: [240, 236, 224], w: [196, 190, 176] };
    function procession(r, cx, feet, face, o) {
      const tilt = o.tilt || 0, dy = lx => Math.round(tilt * lx), X = lx => Math.round(cx + lx * face);
      const nearFeet = feet + 2, farFeet = feet + 1, nearPole = nearFeet - 15, farPole = farFeet - 15;
      const ky = Math.round((nearPole + farPole) / 2) - 5;
      const legs = i => o.legs === 'stand' ? 'stand' : ((o.step + i) & 1) ? 'a' : 'b';
      [-14, 0, 14].forEach((lx, i) => bearer(r, X(lx), farFeet + dy(lx), face, legs(i + 1), true));
      for (let lx = -POLE; lx <= POLE; lx++) put(r, X(lx), farPole + dy(lx), shade(WOOD[0], 0.8));
      [-12, 12].forEach(lx => { for (let y = ky + dy(lx); y <= nearPole + dy(lx); y++) put(r, X(lx), y, G.d); });
      for (let lx = -HULL; lx <= HULL; lx++) {             // the hull, its ends curving up over their last 8 px
        const q = Math.max(0, Math.abs(lx) - (HULL - 8)) / 8, e = Math.round(11 * q * q);
        const yb = ky - Math.round(5 * q * q) + dy(lx), yt = ky - 4 - e + dy(lx);
        for (let y = yt; y <= yb; y++) {
          let c = y === yt ? G.G : y === yb ? G.d : G.g;
          if (!e && y === ky - 2 + dy(lx)) c = (lx >> 1) & 1 ? BLUE : SUN_DISC;   // the painted band
          put(r, X(lx), y, c);
        }
        put(r, X(lx), yb + 1, G.o);
      }
      [-HULL, HULL].forEach(lx => {                        // the rams' heads on their collars, the sun on them
        const s = Math.sign(lx) * face, x = X(lx), yt = ky - 16 + dy(lx);
        for (let j = -2; j <= 2; j++) { put(r, x + j, yt, G.G); put(r, x + j, yt + 1, BLUE); if (Math.abs(j) < 2) put(r, x + j, yt + 2, G.g); }
        put(r, x, yt - 1, G.g); put(r, x + s, yt - 1, G.g); put(r, x, yt - 2, G.G); put(r, x + s, yt - 2, G.g);
        put(r, x + 2 * s, yt - 1, G.d); put(r, x - s, yt - 2, G.d);                   // the muzzle, the horn
        put(r, x, yt - 3, SUN_DISC); put(r, x, yt - 4, SUN_DISC); put(r, x - 1, yt - 4, SUN_DISC); put(r, x + 1, yt - 4, SUN_DISC);
      });
      const deck = ky - 5, on = (rows, lx0, base) => rows.forEach((row, j) => [...row].forEach((ch, i) => {
        if (ch !== '.') put(r, X(lx0 + i), (base == null ? deck : base) - rows.length + 1 + j + dy(lx0 + i), DECK[ch]);
      }));
      [-11, 11].forEach(lx => {                            // the fans on their poles, behind the naos
        for (let y = deck; y > deck - 15; y--) put(r, X(lx), y + dy(lx), G.d);
        on(['.WWW.', 'WWWWW', 'wWWWw', '..g..'], lx - 2, deck - 14);
      });
      on(['.bb.', '.gG.', 'gggG', '.gg.', 'ggg.', 'gggg'], -16);   // the king, kneeling toward the prow
      on(['....b', '...gG', 'ggggg', 'g.g.g'], 12);                // a sphinx
      for (let lx = -8; lx <= 8; lx++) for (let z = 0; z < 12; z++) {   // the naos, veiled
        const c = lx === -8 || lx === 8 ? G.d : z === 11 ? G.G : z >= 9 ? [BLUE, G.G, SUN_DISC][(lx + 8) % 3]
          : (lx + 8) % 3 === 0 ? [206, 200, 184] : [238, 234, 222];
        put(r, X(lx), deck - z + dy(lx), c);
      }
      for (let lx = -7; lx <= 7; lx += 2) put(r, X(lx), deck - 12 + dy(lx), lx % 4 === 1 || lx % 4 === -3 ? SUN_DISC : G.G);   // the uraei
      if (o.glint != null) put(r, X(o.glint), ky - 4 + dy(o.glint), [255, 248, 220]);
      [-21, -7, 7, 21].forEach((lx, i) => bearer(r, X(lx), nearFeet + dy(lx), face, legs(i)));
      for (let lx = -POLE; lx <= POLE; lx++) put(r, X(lx), nearPole + dy(lx), Math.abs(lx) === POLE ? WOOD[0] : WOOD[1]);
    }

    // The prophet, who puts the question: shaven, in white linen, a leopard skin over his
    // shoulder, the censer held out on its long arm, its smoke rising.
    const PROPHET = [
      '....sss.....',
      '...sssss....',
      '..ssssso....',
      '..ssssko....',
      '..osssss....',
      '...osSSo....',
      '...oSSo.....',
      '..oLLWWo....',
      '.oLlLWWWo...',
      '.oLLlWWWsso.',
      '.oWLLWWWo...',
      '.oWwLlWWo...',
      '.oWwLLWWo...',
      '.oWwWWWWo...',
      '..oWwWWWo...',
      '..oWwWWWo...',
      '..oWwWWWWo..',
      '..oWwWWWWo..',
      '..oWwWWWWWo.',
      '..owwwwwwwo.',
      '...oSo.oSo..',
      '..oFFo.oFFo.',
    ];
    function prophet(r, t) {
      const x0 = CX - 56, y0 = CY + 4 - PROPHET.length;
      stamp(r, PROPHET, PAL, x0, y0);
      const hx = x0 + 11, hy = y0 + 9;
      for (let j = 0; j < 4; j++) put(r, hx + j, hy, G.d);                  // the censer's arm
      put(r, hx + 4, hy - 1, G.g); put(r, hx + 4, hy, G.g); put(r, hx + 5, hy - 1, [220, 90, 40]);
      for (let j = 0; j < 6; j++) {
        const q = ((j / 6) + t * 0.0004) % 1;
        put(r, hx + 5 + Math.round(Math.sin(t * 0.003 + j * 1.3) * 0.8 - q * 2), hy - 3 - Math.round(q * 12), [226, 220, 210], Math.round(170 * (1 - q)));
      }
    }

    // An ostracon: a broken piece of a pot on the ground, angular, its pale inner face up with
    // the sign painted on it in black, the broken edges and the red outer skin showing.
    const SHERDS = [
      ['...hhh.', '.hCCCCe', 'hCkCCCe', 'eCCkCe.', '.eeee..'],
      ['.hhhh..', 'hCCkCe.', 'eCCCkCe', '.eCCCCe', '..eee..'],
      ['..hhh..', '.hCCkCe', 'hCCkCCe', '.eCCCe.', '..ee...'],
    ];
    const SHERD_PAL = { h: [232, 160, 108], C: [204, 120, 72], e: [128, 62, 38], k: [34, 24, 18] };
    function sherd(r, i) {
      const [x, y] = signAt(i), x0 = Math.round(x) - 3, y0 = Math.round(y) - 3;
      for (let k = 0; k <= 7; k++) put(r, x0 + k, y0 + 5, [60, 46, 30], 110);
      stamp(r, SHERDS[i % 3], SHERD_PAL, x0, y0, i % 2 === 1);
    }

    function paintStatic(r, side) {
      SIDE = side; PAL = palette(side);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {             // the court, swept, flagged
        const dx = (x - CX) / (RX + 14), dy = (y - CY - 7) / (RY + 12), d = dx * dx + dy * dy;
        if (!(d < 0.78 || (d < 1 && hash(x * 131 + y * 7) < (1 - d) * 4.5))) continue;
        const joint = y % 6 === 0 || (x + (Math.floor(y / 6) % 2) * 5) % 10 === 0;
        put(r, x, y, joint ? [150, 132, 98] : [184, 166, 128], 150);
      }
      for (let i = 0; i < N; i++) sherd(r, i);
    }

    function plan(winIdx, sev, rnd) {
      const clamp = u => Math.max(0, Math.min(N - 1, u));
      const sgn = rnd() < 0.5 ? -1 : 1;
      const s3 = clamp(winIdx + sgn * (1 + Math.floor(rnd() * 2)));
      const s2 = clamp(s3 - sgn * (2 + Math.floor(rnd() * 3)));
      const s1 = clamp(s2 + sgn * (3 + Math.floor(rnd() * 3)));
      const stops = [s1, s2, s3, winIdx].filter((s, i, a) => i === 0 || s !== a[i - 1]);
      const segs = [];
      let t = LIFT + STEP, u = 5.5;
      const speeds = [0.0044, 0.0036, 0.0029, 0.0023];     // a god is carried slowly
      stops.forEach((s, i) => {
        const dur = Math.max(360, Math.abs(s - u) / speeds[Math.min(i, speeds.length - 1)]);
        segs.push({ u0: u, u1: s, t0: t, t1: t + dur });
        t += dur;
        u = s;
        if (i < stops.length - 1) { segs.push({ u0: u, u1: u, t0: t, t1: t + 520, hold: true }); t += 520; }
      });
      return { winIdx: winIdx, sev: sev, segs: segs, motionMs: t, seed: Math.floor(rnd() * 1e6) };
    }

    // The barque halts with its prow over the sherd the god chooses. Its facing at t, and how far
    // its middle stands behind the prow: at a turn it turns about its middle, then is walked on
    // till its prow is over the sherd again (eased).
    const PROW = 20, TURN = 450;
    function heading(pl, t) {
      let face = 1, prev = 1, at = -Infinity;
      for (const s of pl.segs) {
        if (s.t0 > t) break;
        if (s.hold || s.u1 === s.u0) continue;
        const f = s.u1 > s.u0 ? 1 : -1;
        if (f !== face) { prev = face; face = f; at = s.t0; }
      }
      const k = smooth(Math.min(1, (t - at) / TURN));
      return { face: face, off: PROW * (prev + (face - prev) * k) };
    }

    function paintLive(r, pl, t, idleT) {
      if (!PAL) PAL = palette(SIDE);
      prophet(r, t < 0 ? idleT : t);
      if (t < 0 || !pl) {                                  // waiting, the god on their shoulders
        procession(r, REST[0], REST[1], 1, { legs: 'stand', tilt: 0.012 * Math.sin(idleT * 0.002) });
        return { cursor: null };
      }
      const step = Math.floor(t / 210);
      if (t < LIFT) {                                      // taken up: a lift, the poles settle
        procession(r, REST[0], REST[1] - Math.round(Math.sin(t / LIFT * Math.PI) * 2), 1, { legs: 'stand' });
        return { cursor: null };
      }
      if (t < LIFT + STEP) {                               // carried forward to the sherds
        const q = smooth((t - LIFT) / STEP), b = pathAt(5.5);
        procession(r, REST[0] + (b[0] - PROW - REST[0]) * q, REST[1] + (b[1] - REST[1]) * q, 1, { step, tilt: 0.02 * Math.sin(t * 0.012) });
        return { cursor: null };
      }
      if (t < pl.motionMs) {                               // along the sherds, as the god wills
        let seg = pl.segs[pl.segs.length - 1];
        for (const s of pl.segs) if (t >= s.t0 && t < s.t1) { seg = s; break; }
        const k = (t - seg.t0) / (seg.t1 - seg.t0);
        const u = seg.hold ? seg.u0 : seg.u0 + (seg.u1 - seg.u0) * smooth(k);
        const h = heading(pl, t), p = pathAt(u);
        procession(r, p[0] - h.off, p[1], h.face, seg.hold
          ? { legs: 'stand', tilt: 0.07 * Math.sin(k * Math.PI * 2) }      // it sways where it stops
          : { step, tilt: 0.025 * Math.sin(t * 0.011) });
        return { cursor: u };
      }
      const L = t - pl.motionMs, w = pl.winIdx, p = pathAt(w), F = heading(pl, pl.motionMs).face;
      if (pl.sev === 'good') {                             // it bows over the sherd, twice: yes
        const nod = L < 1800 ? Math.max(0, Math.sin(L / 900 * Math.PI * 2)) : 0;
        procession(r, p[0] - F * PROW, p[1], F, { legs: 'stand', tilt: 0.11 * nod, glint: Math.round(-HULL + ((L * 0.03) % (2 * HULL))) });
      } else if (pl.sev === 'bad') {                       // it drives its bearers back from it: no
        const q = Math.min(1, L / 900);
        procession(r, p[0] - F * (PROW + Math.round(smooth(q) * 14)), p[1], F,
          q < 1 ? { step: Math.floor(t / 150), tilt: -0.08 * smooth(q) } : { legs: 'stand', tilt: -0.08 });
      } else {                                             // it goes to and fro between it and the next, undecided
        const v = w + (w >= N - 1 ? -1 : 1), u = w + (v - w) * (0.5 - 0.5 * Math.cos(L * 0.004)), q = pathAt(u);
        procession(r, q[0] - F * PROW, q[1], F, { step: Math.floor(t / 260), tilt: 0.06 * Math.sin(L * 0.004) });
      }
      return { cursor: w };
    }

    return {
      w: W, h: H, signs: signs, pad: 46,
      verb: 'Consult the god',
      subtitle: () => 'The priests carry Amun’s barque past the sherds. Where it stops, the god has spoken.',
      figures: { bearer, prophet, heading, dress(side) { PAL = palette(side); } },   // (each on its own: omen-3d-egypt.js)
      paintStatic: paintStatic, plan: plan, paintLive: paintLive,
    };
  })();

  if (window.II && II.omenCamp) II.omenCamp.register('barque', BARQUE);
  II.omenRiteArt.barque = BARQUE;
})();

;
// js/omen-rites-parthia.js
// ── Omen rites — Parthia's: the sacred fire (F6) ──────────────────────────────
// docs/features/Implemented/omen-visuals.md §13. A rite as omen-rites-art.js describes them (its kit
// borrowed): the fire altar on its stepped plinth, the magus veiled lest his breath defile the
// flame, the barsom in his hand; twelve bronze fire-bowls on tripods in an arc before it, each
// with its sign on the plaque at its foot. He wakes the fire; it leaps to the bowls and walks
// from bowl to bowl, and settles in one: blazing up tall and bright (good), guttering out in
// black smoke (bad), or leaping to and fro between it and the next (weird). Magi tending the
// sacred fire with the barsom (Strabo 15.3.14–15).
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const kit = II.omenRiteArt && II.omenRiteArt._kit;
  if (!kit) return;
  const { put, stamp, rgbOf, shade, hash, smooth, worn, dressed } = kit;

  const FIRE = (function () {
    const W = 176, H = 66, CX = 88, CY = 30, RX = 72, RY = 16, N = 12;
    const WAKE = 700, LEAP = 450;                          // the altar's fire roused; it leaps to the bowls
    function signAt(u) {
      const th = Math.PI * (1.12 + 0.76 * (u / (N - 1)));
      return [CX + RX * Math.cos(th), CY + 6 - RY * Math.sin(th)];
    }
    const signs = [];
    for (let i = 0; i < N; i++) { const p = signAt(i); signs.push([p[0], p[1] + 7]); }   // the plaque at its foot
    const STAND = 8;                                       // a brazier's tripod, px (0.6 m)
    const bowlAt = u => { const p = signAt(u); return [p[0], p[1] - STAND - 2]; };   // its rim

    const STONE = [[150, 136, 112], [184, 170, 142], [212, 200, 172], [234, 224, 200]];
    const BRONZE = [[92, 58, 26], [138, 92, 40], [184, 132, 58], [222, 176, 92]];
    const FLAME = [[150, 30, 20], [214, 70, 24], [244, 132, 36], [255, 196, 80], [255, 240, 176]];

    // The altar: a stepped base, the shaft, the stepped top, the bowl of the fire.
    const ALTAR_TOP = CY - 21;
    function altar(r) {
      const rows = [[0, 16], [1, 16], [2, 14], [3, 14], [4, 12], [5, 12]];
      for (let j = 6; j < 13; j++) rows.push([j, 8]);
      rows.push([13, 12], [14, 12], [15, 14], [16, 14], [17, 16], [18, 16], [19, 12], [20, 10]);
      rows.forEach(([j, w]) => {
        const y = CY - j, x0 = CX - (w >> 1);
        for (let x = 0; x < w; x++) put(r, x0 + x, y, x === 0 ? STONE[1] : x === w - 1 ? STONE[3] : j === 13 || j === 17 || j === 5 ? STONE[0] : STONE[2]);
      });
      for (let x = -4; x <= 3; x++) put(r, CX + x, ALTAR_TOP + 1, BRONZE[1]);   // the bowl's rim, bronze
    }

    // A flame of w px across and h high, its foot at (cx, by), flickering with t.
    function flame(r, cx, by, w, h, t, seed) {
      if (h < 1) return;
      for (let i = 0; i < w; i++) {
        const off = i - (w - 1) / 2, edge = Math.abs(off) / Math.max(1, w / 2);
        const hh = Math.max(1, Math.round(h * (1 - edge * 0.55) * (0.82 + 0.18 * Math.sin(t * 0.021 + i * 1.7 + seed))));
        for (let j = 0; j < hh; j++) {
          const q = j / hh, core = edge < 0.4 && q < 0.6;
          put(r, Math.round(cx + off + Math.sin(t * 0.009 + j * 0.6 + seed) * q * 0.9), by - j, FLAME[core ? 4 - (q > 0.4 ? 1 : 0) : q > 0.75 ? 1 : q > 0.4 ? 2 : 3]);
        }
      }
    }
    function smoke(r, cx, by, n, t, dark, seed) {
      for (let i = 0; i < n; i++) {
        const q = ((i / n) + t * 0.0005 + seed * 0.13) % 1;
        const x = cx + Math.sin(t * 0.0025 + i * 2.1) * (1 + q * 3) - q * 4, y = by - q * 22, w = 2 + Math.round(q * 2);
        const c = dark ? [54, 46, 44] : [196, 188, 176];
        for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) if (!(a === 0 && b === 0)) put(r, x + a - (w >> 1), y + b, c, Math.round(200 * (1 - q)));
      }
    }

    // A brazier: a wide bronze bowl, its rim lit, its belly narrowing, on a tripod whose legs
    // splay to the ground with a ring between them (the third leg behind).
    function bowl(r, i) {
      const [x, y] = signAt(i), cx = Math.round(x), fy = Math.round(y), top = fy - STAND;
      for (let j = 0; j <= STAND; j++) {
        const spread = 1 + Math.round(j * 2.2 / STAND);
        put(r, cx - spread, top + j, BRONZE[1]); put(r, cx + spread, top + j, BRONZE[2]);
        if (j > 1) put(r, cx, top + j, BRONZE[0]);
      }
      for (let dx = -2; dx <= 2; dx++) put(r, cx + dx, top + 4, BRONZE[1]);                  // the ring
      for (let dx = -4; dx <= 4; dx++) put(r, cx + dx, top - 2, Math.abs(dx) === 4 ? BRONZE[2] : BRONZE[3]);   // the rim
      for (let dx = -3; dx <= 3; dx++) put(r, cx + dx, top - 1, dx < -1 ? BRONZE[1] : BRONZE[2]);
      for (let dx = -2; dx <= 2; dx++) put(r, cx + dx, top, BRONZE[0]);
      for (let k = -3; k <= 5; k++) put(r, cx + k, fy + 1, [60, 46, 30], 100);              // its shadow
    }

    // The magus: a tall felt cap with its flaps, the white veil over his mouth, white robes, the
    // belt in his army's colour; the barsom — a bundle of thin rods — held out, or raised.
    const MAGUS = [
      '...CCCC.....',
      '..CCCCCC....',
      '..CCCCCC....',
      '..CsssCC....',
      '..CskssC....',
      '..CVVVVC....',
      '..CVVVV.....',
      '...oVVo.....',
      '..oWWWWo....',
      '.oWWWWWWo...',
      '.oWwWWWWsso.',
      '.oWwWWWWo...',
      '.oWwWWWWo...',
      '.oTTTTTTo...',
      '.oWwWWWWo...',
      '..oWwWWWo...',
      '..oWwWWWo...',
      '..oWwWWWWo..',
      '..oWwWWWWo..',
      '..oWwWWWWWo.',
      '..owwwwwwwo.',
      '...oSo.oSo..',
    ];
    const LOOKS = {
      soothsayer: { rows: { 0: '....PP......', 1: '...PPPP.....', 2: '..PPPPPP....', 3: '..PsssPP....', 4: '..PskssP....', 5: '..PbbbbP....', 6: '..PbbbP.....', 7: '...obbo.....' }, pal: { P: [92, 70, 50], b: [96, 66, 40], W: [160, 120, 76], w: [126, 92, 58] } },   // the Scythian's pointed felt hood and a leather kaftan; the bundle of rods his (Herodotus 4.67)
    };
    function palette(side) {
      const pal = (side && side.pal) || {}, skin = rgbOf(pal.skin, [176, 136, 88]);
      return { o: [40, 30, 22], C: [232, 226, 210], s: skin, k: [24, 16, 10], V: [242, 238, 228], W: [238, 232, 216], w: [200, 192, 172],
        T: rgbOf(pal.tunic, [40, 140, 130]), S: shade(skin, 0.8) };
    }
    let PAL = palette(null);
    function magus(r, raised) {
      const x0 = CX - 26, y0 = CY + 2 - MAGUS.length;
      { const [rows, KK] = dressed(MAGUS, PAL, LOOKS); stamp(r, rows, KK, x0, y0); }
      const hx = x0 + 10, hy = y0 + 10, rod = [176, 140, 70];
      for (let j = 0; j < 7; j++) {                        // the barsom
        for (let q = 0; q < 3; q++) put(r, raised ? hx + q - 1 : hx + 1 + j, raised ? hy - 1 - j : hy - j + q - 1, q === 1 ? shade(rod, 1.15) : rod);
      }
    }

    function paintStatic(r, side) {
      PAL = palette(side);
      const ash = (x, y, n) => n > 0.94 ? (n > 0.985 ? [150, 144, 134] : [120, 112, 100]) : null;
      worn(r, { cx: CX, cy: CY + 7, rx: RX + 14, ry: RY + 12, col: [104, 88, 64], seed: 53, speck: ash });   // the swept ground, ash in it
      for (let x = -10; x <= 8; x++) { put(r, CX + x, CY + 1, [60, 46, 30], Math.abs(x + 1) > 7 ? 100 : 160); if (x < 6) put(r, CX + x - 1, CY + 2, [60, 46, 30], 90); }   // the altar's shadow
      for (let i = 0; i < N; i++) bowl(r, i);
    }

    function plan(winIdx, sev, rnd) {
      const clamp = u => Math.max(0, Math.min(N - 1, u));
      const sgn = rnd() < 0.5 ? -1 : 1;
      const s3 = clamp(winIdx + sgn * (1 + Math.floor(rnd() * 2)));
      const s2 = clamp(s3 - sgn * (2 + Math.floor(rnd() * 3)));
      const s1 = clamp(s2 + sgn * (3 + Math.floor(rnd() * 3)));
      const stops = [s1, s2, s3, winIdx].filter((s, i, a) => i === 0 || s !== a[i - 1]);
      const segs = [];
      let t = WAKE + LEAP, u = 5.5;
      const speeds = [0.0080, 0.0062, 0.0046, 0.0034];     // a fire runs
      stops.forEach((s, i) => {
        const dur = Math.max(260, Math.abs(s - u) / speeds[Math.min(i, speeds.length - 1)]);
        segs.push({ u0: u, u1: s, t0: t, t1: t + dur });
        t += dur;
        u = s;
        if (i < stops.length - 1) { segs.push({ u0: u, u1: u, t0: t, t1: t + 380, hold: true }); t += 380; }
      });
      return { winIdx: winIdx, sev: sev, segs: segs, motionMs: t, seed: Math.floor(rnd() * 1e6) };
    }

    // Every bowl keeps an ember; the walking fire burns in the bowls nearest it.
    function bowls(r, t, u, boost, scale) {
      for (let i = 0; i < N; i++) {
        const [bx, by] = bowlAt(i), near = u == null ? 0 : Math.max(0, 1 - Math.abs(u - i) / 0.9);
        const h = Math.round(near * 9 * (scale == null ? 1 : scale) + (boost && boost[i] || 0));
        for (let dx = -3; dx <= 3; dx++) put(r, bx + dx, by, FLAME[(Math.floor(t / 260 + dx * 1.7 + i) & 3) ? 0 : 1]);   // the coals
        if (h > 0) flame(r, bx, by - 1, 5, h, t, i);
      }
    }
    // Sparks thrown from (a) to (b) along an arc, q of the way.
    function leap(r, a, b, q, t) {
      for (let i = 0; i < 8; i++) {
        const s = Math.max(0, Math.min(1, q - i * 0.05)), x = a[0] + (b[0] - a[0]) * s, y = a[1] + (b[1] - a[1]) * s - Math.sin(s * Math.PI) * 14;
        put(r, x + Math.sin(t * 0.03 + i) * 0.6, y, FLAME[3 + (i & 1)], 255 - i * 22);
      }
    }

    function paintLive(r, pl, t, idleT) {
      altar(r);
      const altarFlame = h => flame(r, CX, ALTAR_TOP, 8, h, t < 0 ? idleT : t, 3);
      if (t < 0 || !pl) {                                  // the fire at rest, the bowls in embers
        magus(r, false);
        altarFlame(8);
        bowls(r, idleT, null);
        return { cursor: null };
      }
      magus(r, t < WAKE + LEAP);
      if (t < WAKE + LEAP) {                               // roused, it leaps to the bowls
        altarFlame(8 + Math.round(smooth(Math.min(1, t / WAKE)) * 7));
        bowls(r, t, null);
        if (t >= WAKE) leap(r, [CX, ALTAR_TOP - 12], bowlAt(5.5), (t - WAKE) / LEAP, t);
        return { cursor: null };
      }
      if (t < pl.motionMs) {                               // it walks the bowls
        let seg = pl.segs[pl.segs.length - 1];
        for (const s of pl.segs) if (t >= s.t0 && t < s.t1) { seg = s; break; }
        const k = (t - seg.t0) / (seg.t1 - seg.t0);
        const u = seg.hold ? seg.u0 + Math.sin(k * Math.PI * 2) * 0.15 : seg.u0 + (seg.u1 - seg.u0) * smooth(k);
        altarFlame(10);
        bowls(r, t, u);
        return { cursor: u };
      }
      const L = t - pl.motionMs, w = pl.winIdx, [bx, by] = bowlAt(w), boost = [];
      if (pl.sev === 'good') {                             // it blazes up, tall and bright; the altar answers
        boost[w] = Math.round(Math.min(1, L / 600) * 12);
        altarFlame(14);
        bowls(r, t, w, boost);
        for (let i = 0; i < 5; i++) { const q = ((L * 0.0011 + i * 0.2) % 1); put(r, bx + Math.sin(i * 2.3 + L * 0.004) * 2, by - 18 - q * 14, FLAME[4], Math.round(255 * (1 - q))); }
      } else if (pl.sev === 'bad') {                       // it gutters out in black smoke; the altar sinks low
        const f = Math.max(0, 1 - L / 900);
        altarFlame(Math.round(4 + 4 * f));
        bowls(r, t, w, null, f);
        if (f <= 0) put(r, bx, by - 1, FLAME[0]);
        smoke(r, bx, by - 3, 14, t, true, w);
      } else {                                             // it leaps to and fro between it and the next
        const v = w + (w >= N - 1 ? -1 : 1), on = Math.floor(L / 420) % 2 ? v : w;
        boost[on] = 6;
        altarFlame(10);
        bowls(r, t, on, boost);
        leap(r, bowlAt(on === w ? v : w).map((c, i) => c - (i ? 4 : 0)), [bowlAt(on)[0], bowlAt(on)[1] - 4], (L % 420) / 420, t);
      }
      return { cursor: w };
    }

    return {
      w: W, h: H, signs: signs, pad: 18,
      verb: 'Wake the fire',
      // (its seer in the people's own word: the magus, a steppe people's soothsayer — omen-visuals.md §19)
      subtitle: () => II.flavour.tCap('seer') + ' wakes the sacred fire. In the bowl where it comes to rest, the gods have spoken.',
      figures: { magus, dress(side) { PAL = palette(side); } },   // (on his own: omen-3d-parthia.js)
      paintStatic: paintStatic, plan: plan, paintLive: paintLive,
    };
  })();

  if (window.II && II.omenCamp) II.omenCamp.register('fire', FIRE);
  II.omenRiteArt.fire = FIRE;
})();

;
// js/omen-rites-pontus.js
// ── Omen rites — Pontus's: the falling stars (F6) ─────────────────────────────
// docs/features/Implemented/omen-visuals.md §14. A rite as omen-rites-art.js describes them (its kit
// borrowed), read before dawn: the magus by Mithra's fire on the open ground; over the camp
// twelve stars in an arc, each a sign. He raises his hand to the sky; stars begin to fall,
// streaking down toward the horizon, thicker and thicker, past the signs; then the rain thins
// and one last falling star, a golden fireball, comes down on one: it bursts into gold (good),
// it turns the star blood-red and its embers drip toward the earth (bad), or it splits in two
// and strikes it and its neighbour (weird). Comets blazed at Mithridates' birth and at his
// accession (Justin 37.2); his magi read the sky.
// The rite places its stars by the camp's layout and the sky the screen shows (place).
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const kit = II.omenRiteArt && II.omenRiteArt._kit;
  if (!kit) return;
  const { put, stamp, rgbOf, shade, hash, smooth, worn, dressed } = kit;

  const COMET = (function () {
    const W = 176, H = 66, CX = 88, CY = 30, N = 12;
    const APPEAR = 350, RAIN = 3000, FALL = 950;           // the rain begins; it falls; the last star comes down
    const ALTAR_X = CX + 12;
    const D = (() => { const l = Math.hypot(0.48, 1); return [-0.48 / l, 1 / l]; })();   // the way they fall: down, westward
    // The sky's geometry, in the rite's art px (set by place): the stars' arc, the horizon and
    // the sky's top, and the glow layer's bounds.
    let RXs = 130, yBase = -84, RYs = 28, HZ = -70, TOP = -126;
    const STARS = [], signs = [], glow = { x0: 0, y0: 0, w: 1, h: 1 };
    // the stars evenly across the sky (the tablets under them keep one gap), on a shallow arch
    const arcAt = u => [CX - RXs + 2 * RXs * u / (N - 1), yBase - RYs * Math.sin(Math.PI * (0.08 + 0.84 * u / (N - 1)))];
    function place(L, skyRows, k) {
      const sky = Math.max(16, skyRows), hz = L.top - L.rite.y;   // the horizon, in the rite's rows
      RXs = Math.max(60, Math.min(150, CX + L.rite.x - 14, L.w - L.rite.x - CX - 14));
      // the tablet just under its star, clear of it even when raised for the sign (it is ~48
      // screen px tall then, whatever the art px)
      const under = Math.ceil(52 / (k || 4)) + 1;
      // over what the camp raises into the sky (a town's roofs and towers: L.skyFloor, omen-camp-walls.js),
      // the arc flatter to keep under the top of the screen
      yBase = hz - Math.max(Math.round(sky * 0.3), Math.min((L.skyFloor || 0) + under + 2, sky - 7));
      RYs = Math.max(3, Math.min(Math.round(sky * 0.46), yBase - (hz - sky + 4)));
      for (let i = 0; i < N; i++) {
        STARS[i] = arcAt(i).map(Math.round);
        signs[i] = [STARS[i][0], STARS[i][1] + under];
      }
      const x0 = Math.max(-L.rite.x, Math.floor(CX - RXs - 34)), x1 = Math.min(L.w - L.rite.x, Math.ceil(CX + RXs + 44));
      const y0 = Math.floor(hz - sky - 2);
      Object.assign(glow, { x0, y0, w: x1 - x0, h: H - y0 });
      HZ = hz; TOP = y0 + 2;
    }
    place({ top: 0, rite: { x: 120, y: 70 }, w: 420 }, 56, 4);   // (until a camp places it)

    // The magus: the white felt tiara with its flaps, a dark beard, white robes, the sash in his
    // army's colour; his hand held out to the fire, or raised to the sky.
    const MAGUS = [
      '....CC......',
      '...CCCC.....',
      '...CCCC.....',
      '..CCCCCC....',
      '..CsssCC....',
      '..CskssC....',
      '..CbbbbC....',
      '...bbbb.....',
      '...oWWo.....',
      '..oWWWWo....',
      '.oWWWWWWo...',
      '.oWwWWWWo...',
      '.oWwWWWWo...',
      '.oTTTTTTo...',
      '.oWwWWWWo...',
      '..oWwWWWo...',
      '..oWwWWWo...',
      '..oWwWWWWo..',
      '..oWwWWWWo..',
      '..oWwWWWWWo.',
      '..owwwwwwwo.',
      '...oSo.oSo..',
    ];
    const LOOKS = {
      dacian: { rows: { 0: '............', 1: '...PPPP.....', 2: '..PPPPPP....', 3: '..hsssPP....', 4: '..hskssh....', 5: '..hbbbbh....', 6: '..hbbbbh....', 7: '...bbbb.....' }, pal: { P: [128, 96, 66], h: [58, 42, 30], b: [64, 46, 32] } },   // the felt cap (pileus) of the Dacian priest and noble, a dark beard
    };
    let PAL = palette(null);
    function palette(side) {
      const pal = (side && side.pal) || {}, skin = rgbOf(pal.skin, [216, 168, 120]);
      return { o: [40, 30, 22], C: [234, 228, 212], s: skin, k: [24, 16, 10], b: [62, 44, 32], W: [238, 232, 216], w: [200, 192, 172],
        T: rgbOf(pal.tunic, [26, 90, 154]), S: shade(skin, 0.8) };
    }
    function magus(r, raised) {
      const x0 = CX - 22, y0 = CY + 2 - MAGUS.length;
      { const [rows, KK] = dressed(MAGUS, PAL, LOOKS); stamp(r, rows, KK, x0, y0); }
      if (raised) {                                        // the arm up toward the stars
        for (let j = 0; j < 6; j++) put(r, x0 + 8 + (j >> 1), y0 + 9 - j, j < 5 ? PAL.W : PAL.s);
        put(r, x0 + 11, y0 + 3, PAL.s);
      } else {                                             // the hand held out to the fire
        for (let j = 0; j < 4; j++) put(r, x0 + 8 + j, y0 + 11, j < 3 ? PAL.W : PAL.s);
      }
    }

    const STONE = [[120, 112, 104], [152, 144, 132], [182, 174, 160], [208, 200, 186]];
    function altar(r) {                                    // a small stepped fire altar
      [[0, 10], [1, 10], [2, 8], [3, 6], [4, 6], [5, 6], [6, 6], [7, 8], [8, 10], [9, 10]].forEach(([j, w]) => {
        const y = CY - j, xa = ALTAR_X - (w >> 1);
        for (let x = 0; x < w; x++) put(r, xa + x, y, x === 0 ? STONE[1] : x === w - 1 ? STONE[3] : j === 8 || j === 1 ? STONE[0] : STONE[2]);
      });
      for (let x = -3; x <= 2; x++) put(r, ALTAR_X + x, CY - 10, [70, 60, 52]);   // the bowl
    }

    function paintStatic(r, side) {
      PAL = palette(side);
      worn(r, { cx: CX, cy: CY + 4, rx: 56, ry: 18, col: [92, 78, 58], seed: 61 });   // the trodden ground
      for (let x = -6; x <= 5; x++) put(r, ALTAR_X + x, CY + 1, [40, 32, 24], 150);       // the altar's foot
      altar(r);
    }

    // The fire's light, drawn after the dark has fallen: a warm pool on the ground about the
    // altar, fading out into the night in dithered steps, breathing with the flame — on the ground
    // only (the glow layer lies over everything: the altar and the magus are left out of it); the
    // altar's top and the magus's side toward the fire caught by it.
    const ALTAR_W = [10, 10, 8, 6, 6, 6, 6, 8, 10, 10];
    const inAltar = (x, y) => { const j = CY - y; return j >= 0 && j <= 10 && Math.abs(x - ALTAR_X + 0.5) <= (j === 10 ? 6 : ALTAR_W[j]) / 2 + 0.5; };
    const inMagus = (x, y) => { const row = MAGUS[y - (CY + 2 - MAGUS.length)]; const c = row && row[x - (CX - 22)]; return !!c && c !== '.'; };
    function firelight(r, now) {
      const k = II.battleFortArt.kit, fl = 0.92 + 0.06 * Math.sin(now * 0.011) + 0.03 * Math.sin(now * 0.029);
      const cx = ALTAR_X, cy = CY + 1, rx = 42 * fl, ry = 12 * fl, A = [0, 12, 22, 34];
      for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
        const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
        if (d >= 1 || inAltar(x, y) || inMagus(x, y)) continue;
        const v = Math.pow(1 - d, 0.8) * 3, i = Math.floor(v), step = Math.min(3, i + (k.dith(x, y, v - i) ? 1 : 0));
        if (step) put(r, x, y, [255, 172, 92], A[step]);
      }
      [[-4, 9], [-3, 9], [-2, 9], [2, 9], [3, 9]].forEach(([dx, j]) => put(r, ALTAR_X + dx, CY - j, [255, 196, 120], 70));   // its top lip
      const x0 = CX - 22, y0 = CY + 2 - MAGUS.length;      // his edge toward the fire, below the cap
      MAGUS.forEach((row, j) => {
        if (j < 4) return;
        const e = row.replace(/\.+$/, '').length - 2;
        if (e > 0) put(r, x0 + e, y0 + j, [255, 166, 84], 200);
      });
    }

    // The rain: falling stars from all over the sky, each streaking down into the horizon; then
    // the last one, from the top of the sky to the sign.
    function meteor(rnd, t0) {
      const x0 = glow.x0 + 18 + rnd() * (glow.w - 22), y0 = TOP + rnd() * (HZ - TOP) * 0.7;
      const dist = Math.max(8, (HZ - 1 - y0) / D[1]) * (0.75 + 0.25 * rnd());
      return { t0, x0, y0, dist, dur: 380 + rnd() * 420, len: 10 + rnd() * 12, b: rnd() };
    }
    function plan(winIdx, sev, rnd) {
      const mets = [];
      // thickening to the middle of the rain, thinning before the last star falls
      for (let i = 0, n = 64; i < n; i++) { const q = (i + rnd()) / n; mets.push(meteor(rnd, APPEAR + RAIN * 0.9 * (q - Math.sin(2 * Math.PI * q) / (2 * Math.PI) * 0.6))); }
      const st = STARS[winIdx], dist = Math.max(20, (st[1] - TOP) / D[1]);
      const fall = { t0: APPEAR + RAIN, x0: st[0] - D[0] * dist, y0: st[1] - D[1] * dist, dist };
      return { winIdx: winIdx, sev: sev, mets: mets, fall: fall, motionMs: APPEAR + RAIN + FALL, seed: Math.floor(rnd() * 1e6) };
    }

    function paintLive(r, pl, t) {
      magus(r, !!pl && t >= 0);
    }

    // ── what gives light ──
    const FIRE = [[150, 30, 20], [214, 70, 24], [244, 132, 36], [255, 196, 80], [255, 240, 176]];
    function fire(r, t) {
      for (let i = 0; i < 5; i++) {
        const off = i - 2, hh = Math.max(1, Math.round((5 - Math.abs(off) * 1.4) * (0.8 + 0.2 * Math.sin(t * 0.02 + i * 1.9))));
        for (let j = 0; j < hh; j++) put(r, ALTAR_X + off, CY - 11 - j, FIRE[Math.abs(off) < 1 && j < hh - 1 ? 4 - (j > 2 ? 1 : 0) : j > hh * 0.6 ? 1 : 2]);
      }
    }
    // A star: a point, a cross of light round the bright ones; f its brightness 0…1.5.
    function star(r, x, y, f, col) {
      col = col || [236, 240, 255];
      const a = Math.max(0, Math.min(255, Math.round(150 + 105 * f)));
      put(r, x, y, col, a);
      if (f > 0.5) { const b = Math.round(a * 0.45); put(r, x - 1, y, col, b); put(r, x + 1, y, col, b); put(r, x, y - 1, col, b); put(r, x, y + 1, col, b); }
      if (f > 1.1) { const b = Math.round(a * 0.3); put(r, x - 2, y, col, b); put(r, x + 2, y, col, b); put(r, x, y - 2, col, b); put(r, x, y + 2, col, b); }
    }
    // A falling star at (x, y): its tail back along the way it came, len px, fading from the
    // head's white to a cold blue (or tint); a second tail beside it (split).
    function comet(r, x, y, len, o) {
      o = o || {};
      const dx = -D[0], dy = -D[1];
      const tails = o.split ? [-0.42, 0.42] : [0];
      const tint = o.tint || [176, 200, 255];
      tails.forEach(rot => {
        const cs = Math.cos(rot), sn = Math.sin(rot), tx = dx * cs - dy * sn, ty = dx * sn + dy * cs;
        for (let j = Math.round(len); j >= 1; j--) {
          const q = j / len, w = 0.9 + j * 0.13, cx = x + tx * j, cy = y + ty * j;
          const col = [0, 1, 2].map(n => Math.round(255 + (tint[n] - 255) * Math.min(1, q * 1.3)));
          for (let s = -Math.ceil(w); s <= Math.ceil(w); s++) {
            const a = Math.round(250 * Math.pow(1 - q, 0.7) * Math.max(0, 1 - Math.abs(s) / (w + 0.8)));
            if (a > 12) put(r, cx - ty * s, cy + tx * s, col, a);
          }
        }
      });
      const hs = 1.3 * (o.head || 1), head = o.headCol || [255, 252, 236];
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {   // the head and its coma
        const rr = Math.hypot(a, b);
        if (rr <= 0.6 * hs + 0.4) put(r, x + a, y + b, head, 255);
        else if (rr <= 1.6 * hs) put(r, x + a, y + b, head, Math.round(150 / rr));
      }
    }

    // A falling star of the rain, q of the way down (a thin streak, faded in and out).
    function streak(r, m, q) {
      const hx = m.x0 + D[0] * m.dist * q, hy = m.y0 + D[1] * m.dist * q;
      const fade = Math.min(1, q * 5, (1 - q) * 3), len = m.len * Math.min(1, q * 3);
      for (let j = 0; j <= len; j++) {
        const a = Math.round((170 + 85 * m.b) * fade * Math.pow(1 - j / (len + 1), 1.1));
        if (a <= 10) continue;
        put(r, hx - D[0] * j, hy - D[1] * j, j ? [214, 228, 255] : [255, 255, 250], a);
        if (m.b > 0.6 && j < len * 0.6) put(r, hx - D[0] * j + 1, hy - D[1] * j, [190, 210, 255], Math.round(a * 0.55));   // the bright ones broader
      }
      return [hx, hy];
    }
    const FIREBALL = { head: 1.7, headCol: [255, 246, 214], tint: [255, 160, 64] };
    function ring(r, x, y, rad, col, a) {                  // the flash where it strikes
      for (let n = 0; n < 24; n++) { const th = n / 24 * Math.PI * 2; put(r, x + Math.cos(th) * rad, y + Math.sin(th) * rad * 0.8, col, a); }
    }

    function paintGlow(r, pl, t, idleT) {
      const now = t < 0 || !pl ? idleT : t;
      firelight(r, now);
      fire(r, now);
      const twinkle = i => 0.35 + 0.35 * Math.sin(now * 0.0021 + i * 2.7) + (hash(i * 31 + 7) > 0.6 ? 0.3 : 0);
      if (t < 0 || !pl) {                                  // the sky at rest; now and then a star falls
        STARS.forEach(([x, y], i) => star(r, x, y, twinkle(i)));
        const n = Math.floor(idleT / 4200), q = (idleT % 4200) / 600;
        if (q < 1) { let h = n * 7919 + 13; const rnd = () => ((h = (Math.imul(h, 48271) + 11) >>> 0) % 10007) / 10007; streak(r, meteor(rnd, 0), q); }
        return { cursor: null };
      }
      STARS.forEach(([x, y], i) => { if (t < pl.motionMs || (i !== pl.winIdx && !(pl.sev === 'weird' && i === pair(pl.winIdx)))) star(r, x, y, twinkle(i)); });
      // the rain, and the sign the newest of them is passing
      let cursor = null, newest = -1;
      pl.mets.forEach(m => {
        const q = (t - m.t0) / m.dur;
        if (q < 0 || q >= 1) return;
        const [hx, hy] = streak(r, m, q);
        if (m.t0 > newest) {
          const i = STARS.findIndex(([x, y]) => Math.abs(x - hx) < 9 && Math.abs(y - hy) < 9);
          if (i >= 0) { cursor = i; newest = m.t0; }
        }
      });
      const f = pl.fall, w = pl.winIdx;
      if (t < pl.motionMs) {                               // the last one comes down
        if (t >= f.t0) {
          const k = Math.min(1, (t - f.t0) / FALL), q = k * k;   // gathering speed
          const x = f.x0 + D[0] * f.dist * q, y = f.y0 + D[1] * f.dist * q, len = 10 + 30 * Math.min(1, k * 2);
          if (pl.sev === 'weird' && k > 0.7) {             // it breaks in two over the signs
            const v = STARS[pair(w)], s2 = (k - 0.7) / 0.3, st = STARS[w];
            comet(r, x, y, len * 0.8, FIREBALL);
            comet(r, x + (v[0] - st[0]) * s2, y + (v[1] - st[1]) * s2, len * 0.8, FIREBALL);
          } else comet(r, x, y, len, FIREBALL);
          if (k > 0.6) cursor = w;
        }
        return { cursor: cursor };
      }
      const L = t - pl.motionMs, [sx, sy] = STARS[w];
      if (L < 500) ring(r, sx, sy, 2 + L / 45, [255, 236, 190], Math.round(220 * (1 - L / 500)));
      if (pl.sev === 'good') {                             // it bursts into gold; sparks rise from it
        star(r, sx, sy, 1.5 + 0.2 * Math.sin(L * 0.006), [255, 226, 140]);
        for (let j = 1; j <= 4; j++) { put(r, sx - j - 1, sy, [255, 226, 140], 180 - j * 35); put(r, sx + j + 1, sy, [255, 226, 140], 180 - j * 35); put(r, sx, sy - j - 1, [255, 226, 140], 180 - j * 35); }
        for (let i = 0; i < 6; i++) { const q = ((L * 0.0007 + i / 6) % 1); put(r, sx + Math.sin(i * 2.1 + L * 0.003) * 3, sy - 2 - q * 14, [255, 214, 120], Math.round(230 * (1 - q))); }
      } else if (pl.sev === 'bad') {                       // the star turns blood-red; its embers drip toward the earth
        star(r, sx, sy, 0.6 + 0.3 * Math.sin(L * 0.01), [214, 58, 44]);
        for (let i = 0; i < 6; i++) { const q = ((L * 0.0005 + i / 6) % 1); put(r, sx + (i - 2.5) * 1.2, sy + 2 + q * Math.min(18, HZ - sy - 2), [200, 54, 36], Math.round(220 * (1 - q))); }
      } else {                                             // it struck two: they flicker, white and violet
        const v = pair(w), on = Math.floor(L / 260) % 2;
        if (L < 500) ring(r, STARS[v][0], STARS[v][1], 2 + L / 45, [255, 236, 190], Math.round(220 * (1 - L / 500)));
        star(r, sx, sy, on ? 1.4 : 0.6, on ? [255, 255, 250] : [196, 170, 255]);
        star(r, STARS[v][0], STARS[v][1], on ? 0.6 : 1.4, on ? [196, 170, 255] : [255, 255, 250]);
      }
      return { cursor: w };
    }
    const pair = w => (w >= N - 1 ? w - 1 : w + 1);      // the sign beside it (a split star strikes both)

    return {
      w: W, h: H, signs: signs, glow: glow, night: true,
      verb: 'Read the sky',
      // (its seer in the people's own word: the magus, the Dacians' priest of Zalmoxis — omen-visuals.md §19)
      subtitle: () => 'Before dawn ' + II.flavour.t('seer') + ' reads the sky. On the star where the last falling star comes down, the gods have spoken.',
      place: place, paintStatic: paintStatic, plan: plan, paintLive: paintLive, paintGlow: paintGlow,
    };
  })();

  if (window.II && II.omenCamp) II.omenCamp.register('comet', COMET);
  II.omenRiteArt.comet = COMET;
})();

;
// js/omen-camp-art.js
// ── Omen camp — the camp painters (F6) ────────────────────────────────────────
// docs/features/Implemented/omen-visuals.md §2c. The camp a battle opens in, as pixel art drawn in
// code into battle-fort rasters: the ground with the cutscenes' kit (vignette-art.js), and
// everything raised — tents, the praetorium, towers, the palisade — as heightfields with the
// siege battles' own renderer and materials (II.battleFortArt.kit: renderHF, tex, season), so
// the camp is lit and shaded as the forts are. The men are the battle's own figures: the
// camp only says who stands where and in what pose; omen-camp.js draws them with
// UnitSprites, owns the stage, the clock and the light, and lays the battle's light over all.
//
// A camp: { family (fort family: palette), layout(aw, ah, rite) → L,
//   paintGround(r, L, P, season, seed, side, town), people(L, st, t) → { figs, live } }.
//   town (an assault): { look (II.battleFortArt.look), lv, banner: [cloth, trim] } — the
//   besieged town on the horizon, the way the army will march.
//   The raster may carry depth (the ground row each raised pixel stands on) and clear (pixels
//   the distance haze leaves alone: the sea paints its own, the ships stand clear of it).
//   afloat?(ctx, S, t): what moves on the camp's own water, over its ground and under its men (the beach's
//   ships and waves). aboard, railTop(L): a ship's deck, the sea live beyond its rail (omen-camp-sea.js).
//   figs: [{ x, b (feet row), cls, tier, look, fid (else the player's), frame, face (1 right /
//   -1 left), std, up }];
//   live: rects [x, y, w, h, [r, g, b], alpha, glow (a flame: lit by itself at night)]; st: { crowd, tc (ms in that state), general,
//   roster (the attacking army's figures as they will look, battle.js; pickFrom samples it) }.
// Raster rows 0…L.top-1 lie above the horizon (towers, pennants); the horizon is row L.top.
// Visual only: nothing here touches G.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const K = () => II.battleFortArt.kit;
  const V = () => II.vignetteArt;
  function rgbOf(v, fb) {
    if (Array.isArray(v)) return v;
    const m = String(v || '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : fb;
  }

  // The ground row a raised pixel stands on, in r.depth when the engine keeps one (omen-camp.js:
  // the haze goes by it — a tall thing near us is not hazed for reaching up to the horizon).
  function setDepth(r, x, y, row) {
    if (!r.depth) return;
    x = Math.round(x) - r.x0; y = Math.round(y) - r.y0;
    if (x >= 0 && y >= 0 && x < r.w && y < r.h) r.depth[y * r.w + x] = row;
  }
  // A heightfield piece stamped into the raster (its own raster, offset).
  function raise(r, el) {
    const k = K(), src = k.renderHF(el, 2);
    for (let j = 0; j < src.h; j++) for (let i = 0; i < src.w; i++) {
      const c = src.px[j * src.w + i];
      if (c) { k.put(r, src.x0 + i, src.y0 + j, c); setDepth(r, src.x0 + i, src.y0 + j, el.y1 - 1); }
    }
    return src;
  }
  const dark = (c, f) => K().scale(c, f);
  // The sun's side (1: the right, -1: the left — dawn), set by the camp being painted
  // (L.sun, from the battle's light); shadows fall away from it.
  let SUN = 1;
  // A soft shadow on what is already painted: an ellipse darkened, its edge dithered.
  function shadow(r, cx, cy, rx, ry, f) {
    const k = K();
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d > 1 || (d > 0.65 && k.h2(x, y, 5) < (d - 0.65) / 0.35)) continue;
      const X = x - r.x0, Y = y - r.y0;
      if (X < 0 || Y < 0 || X >= r.w || Y >= r.h) continue;
      const c = r.px[Y * r.w + X];
      if (c) r.px[Y * r.w + X] = k.scale(c, f);
    }
  }

  // The army's own men for n places in a scene (user, 2026-10-24: the omen scenes show the
  // units of that army, its hired bands only when it has them). roster: [{ type (heavy |
  // light | cav | arc), fid (draw kit), cls, tier, look, merc }]. Every appearance it fields
  // gets places in proportion to its numbers, and one at least while places last — a hired
  // band or a handful of veterans is seen. Foot only, unless it has no foot. opt.ordered:
  // like stands with like, heavy first, veterans first, hired bands after the army's own
  // (a formation, front first); else mixed (a crowd). → [{ fid, cls, tier, look }] or null.
  function pickFrom(roster, n, opt) {
    if (!roster || !roster.length || n <= 0) return null;
    const ordered = !!(opt && opt.ordered), key = n + (ordered ? 'o' : 'c');
    const memo = roster._picks || (roster._picks = {});
    if (memo[key]) return memo[key];
    const mounted = f => f.type === 'cav' || !!(f.look && typeof UNIT_LOOKS !== 'undefined' && UNIT_LOOKS[f.look] && UNIT_LOOKS[f.look].drawAs === 'cav');
    let pool = roster.filter(f => !mounted(f));       // (horse archers ride: Parthia's)
    if (!pool.length) pool = roster;
    const groups = new Map();
    pool.forEach(f => {
      const k = f.fid + '|' + f.cls + '|' + f.tier + '|' + (f.look || '');
      if (!groups.has(k)) groups.set(k, { f, n: 0 });
      groups.get(k).n++;
    });
    const seats = Array.from(groups.values()).sort((a, b) => b.n - a.n).map(g => ({ g, s: 0, want: g.n * n / pool.length }));
    seats.forEach((x, i) => { if (i < n) x.s = 1; });
    for (let left = n - Math.min(n, seats.length); left > 0; left--) {
      let best = seats[0];
      seats.forEach(x => { if (x.want - x.s > best.want - best.s) best = x; });
      best.s++;
    }
    const RANK = { heavy: 0, light: 1, arc: 2, cav: 3 }, out = [];
    const pick = x => ({ fid: x.g.f.fid, cls: x.g.f.cls, tier: x.g.f.tier, look: x.g.f.look });
    if (ordered) {
      seats.slice().sort((a, b) => (RANK[a.g.f.type] - RANK[b.g.f.type]) || ((a.g.f.merc ? 1 : 0) - (b.g.f.merc ? 1 : 0)) || (b.g.f.tier - a.g.f.tier))
        .forEach(x => { for (let i = 0; i < x.s; i++) out.push(pick(x)); });
    } else {
      for (let round = 0; out.length < n; round++) seats.forEach(x => { if (round < x.s && out.length < n) out.push(pick(x)); });
    }
    return (memo[key] = out);
  }

  // The cook fires: of each group of places (the likeliest first), the first where nothing
  // stands on it or just before it (r.depth: a tent, wagon, tree, bank or ship nearer than the
  // fire hides it) and clear of the men, its smoke too; three at most, 40 px apart. A group
  // with no free place has no fire.
  function placeFires(r, L, groups) {
    const d = r.depth, M = 13, F = 0.35, S = L.S;
    if (!d) return [];
    const men = L.watchers.map(w => [w.x, w.b]).concat([[L.general.x, L.general.b], [L.signifer.x, L.signifer.b]]);
    const free = (fx, fy) => {
      const near = fy - Math.round(0.8 * M * F * S(fy)), up = Math.round(1.2 * M * S(fy));
      for (let y = fy - up; y <= fy + 1; y++) for (let x = fx - 3; x <= fx + 3; x++) {
        if (x < 0 || y < 0 || x >= r.w || y >= r.h || d[y * r.w + x] >= near) return false;
      }
      // the flame and its smoke, drifting west, against each man standing before it
      return !men.some(([mx, mb]) => { const s = S(mb); return fx + 2 > mx - M * s && fx - 12 < mx + M * s && fy > mb - 2.8 * M * s && fy - 20 < mb; });
    };
    const out = [];
    groups.forEach(places => {
      if (out.length >= 3) return;
      const p = places.find(([fx, fy]) => free(fx, fy) && out.every(([x]) => Math.abs(x - fx) > 40));
      if (p) out.push(p);
    });
    out.forEach(([fx, fy], i) => hearth(r, fx, fy, S(fy), i));
    return out;
  }

  // A cook fire's hearth on the ground, about a metre across at its row: a ring of stones round a
  // bed of ash and embers, two logs crossed in it. The flame, its sparks, its smoke and its light are
  // live (fireLive).
  function hearth(r, fx, fy, s, seed) {
    const k = K(), rx = Math.max(2, Math.round(0.55 * 13 * s)), ry = Math.max(1, Math.round(rx * 0.4));
    const ash = [[46, 40, 36], [70, 62, 56], [96, 50, 30]], stone = [[150, 144, 132], [112, 106, 98], [72, 68, 62]];
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const d = (x / rx) ** 2 + (y / ry) ** 2;
      if (d > 1.05) continue;
      if (d > 0.55) {                                     // the stones: lit on top, a shade under each
        const n = k.h2(fx + x, fy + y, seed + 7);
        k.put(r, fx + x, fy + y, k.hex('#' + (y < 0 || n > 0.6 ? stone[0] : n > 0.25 ? stone[1] : stone[2]).map(v => v.toString(16).padStart(2, '0')).join('')));
      } else {
        const c = (x + y) & 1 ? ash[0] : k.h2(fx + x, fy + y, seed) > 0.7 ? ash[2] : ash[1];
        k.put(r, fx + x, fy + y, k.hex('#' + c.map(v => v.toString(16).padStart(2, '0')).join('')));
      }
    }
    const log = k.hex('#4a3020'), lit = k.hex('#6e4a2c');
    for (let i = -rx + 1; i < rx; i++) {                  // two logs across, one over the other
      k.put(r, fx + i, fy + Math.round(i * 0.35), i < 0 ? log : lit);
      k.put(r, fx + i, fy - Math.round(i * 0.35) - 1, i > 0 ? log : lit);
    }
  }

  // A cook fire, live, at (fx, fy) at scale s: the flame (red at its edges, yellow inside, a white
  // heart at its foot), its tongues and height flickering on the fire's own clock; now and then a
  // spark rising; the smoke widening and paling as it rises and drifts west; before dawn (night) its
  // light on the ground about it. Rects for the camp's live layer (omen-camp.js: [x, y, w, h, rgb,
  // alpha, glow]): all of it gives light, so it shows over the dark.
  function fireLive(live, fx, fy, s, t, j, night) {
    const w = Math.max(2, Math.round(0.42 * 13 * s)), ph = t * 0.011 + j * 2.3;
    const h = Math.max(3, Math.round(0.85 * 13 * s * (0.86 + 0.1 * Math.sin(ph) + 0.06 * Math.sin(ph * 2.7))));
    if (night) {                                          // its light on the ground and the stones
      const rx = Math.max(4, Math.round(1.6 * 13 * s));
      [[1, 0.06], [0.68, 0.08], [0.38, 0.12]].forEach(([f, a]) => {   // (an oval, row by row, in three rings)
        const R = rx * f, hh = Math.max(1, Math.round(R * 0.35));
        for (let y = -hh; y <= hh; y++) {
          const hw = Math.round(R * Math.sqrt(Math.max(0, 1 - (y / (hh + 0.5)) ** 2)));
          if (hw > 0) live.push([fx - hw, fy + y, 2 * hw + 1, 1, [255, 160, 70], a * (0.9 + 0.1 * Math.sin(ph * 1.3)), 1]);
        }
      });
    }
    const base = fy - 1;
    for (let i = 0; i < h; i++) {
      const u = i / h, ww = Math.max(1, Math.round(w * Math.pow(1 - u, 0.75)));
      const sway = i > h * 0.45 ? Math.round(Math.sin(ph * 1.7 + i) * (u > 0.7 ? 1 : 0.5)) : 0;
      const x0 = fx - (ww >> 1) + sway;
      live.push([x0, base - i, ww, 1, u > 0.65 ? [236, 112, 34] : [214, 70, 24], 1, 1]);
      if (ww >= 3 && u < 0.6) live.push([x0 + 1, base - i, ww - 2, 1, u < 0.25 ? [255, 236, 170] : [255, 182, 64], 1, 1]);
      else if (ww === 2 && u < 0.5) live.push([x0 + (Math.floor(t / 90 + j) & 1), base - i, 1, 1, [255, 200, 90], 1, 1]);
    }
    if (Math.floor(t / 110 + j * 3) % 4) live.push([fx + Math.round(Math.sin(ph * 3)), base - h, 1, 1, [255, 214, 120], 0.8, 1]);   // the tip, licking up
    for (let i = 0; i < 2; i++) {                         // sparks
      const q = ((t * 0.0011 + i * 0.5 + j * 0.37) % 1);
      if (q > 0.6) continue;
      live.push([fx + Math.round(Math.sin(q * 9 + i * 4) * 2), Math.round(base - h - q * 14 * Math.max(0.6, s)), 1, 1, [255, 190, 90], 0.9 * (1 - q / 0.6), 1]);
    }
    for (let i = 0; i < 9; i++) {                         // smoke, widening and paling as it drifts west
      const q = ((i + t * 0.0014 + j * 0.3) % 9) / 9, sz = 1 + Math.round(q * 2.5);
      const g = Math.round(150 + 50 * q);
      live.push([fx - Math.round(q * 14) - (sz >> 1), Math.round(base - h - 1 - q * 22), sz, sz, [g, g - 6, g - 16], 0.42 * (1 - q) * (q < 0.08 ? q / 0.08 : 1)]);
    }
  }

  // ── Pieces ─────────────────────────────────────────────────────────────────
  // A tent (papilio), its gable to the street, seen from the front and above: the gable with
  // the doorway open (its flaps lighter), the roof running back in two slopes, the lit one
  // and the shaded one, guy ropes to pegs. o: { ridge (the gable's rise), depth (its ground
  // rows), eave (wall height under it), trim (a band on that wall), closed (we see its back:
  // no doorway, a seam) }.
  function tent(r, P, cx, by, w, seed, season, o) {
    o = o || {};
    const k = K(), eave = o.eave || 0, ridge = o.ridge || Math.max(3, Math.round(w * 0.7)), d = Math.max(2, o.depth || Math.round(w * 0.35));
    const x0 = Math.round(cx - w / 2), x1 = x0 + w, y1 = by, y0 = by - d, mid = x0 + (w - 1) / 2;
    const roof = x => Math.max(0, Math.round(ridge * (1 - Math.abs(x - mid) / (w / 2 + 0.4))));
    const doorTop = Math.round(eave + ridge * 0.62);
    shadow(r, cx - SUN * w * 0.3, by - d * 0.2, w * 0.62, d * 0.7 + 1, 0.7);
    raise(r, {
      x0, y0, x1, y1,
      hAt: x => eave + Math.max(1, roof(x)),
      paint(x, y, z, h, kind, lit) {
        let c = k.tex(P, 'canvas', x, kind ? z : y, kind, lit, x, seed);
        const off = Math.abs(x - mid);
        if (!kind) {
          if (off < 0.6) c = dark(c, 0.82);                        // the ridge pole
        } else if (y === y1 - 1) {                                 // the gable facing us
          const open = (doorTop - z) * 0.45 + 0.6;                  // the doorway, wider at the foot
          if (z === h - 1 && z >= eave) c = dark(c, 0.8);           // the roof's edge
          if (o.closed) { if (off < 0.6 && z < h - 1) c = dark(c, 0.8); }                 // its back seam
          else if (z < doorTop && off < open) c = dark(c, 0.28);
          else if (z < doorTop && off < open + 1) c = dark(c, 1.14); // the flaps tied back
          else if (o.trim && z >= eave - 3 && z < eave - 1) c = o.trim;   // a band under the eave
        }
        return k.season(P, season, c, x, y, z, kind, lit, h);
      },
    });
    if (w >= 14) {                                                // guy ropes and pegs
      const rope = dark(P.canvas[0], 0.7), top = by - 1 - eave - Math.round(ridge * 0.45);
      for (let i = 0; i < 4; i++) {
        const y = Math.round(top + (by - 1 - top) * i / 3);
        k.put(r, x0 - 1 - i, y, rope); k.put(r, x1 + i, y, rope);
      }
      k.put(r, x0 - 5, by, P.timber[1]); k.put(r, x1 + 4, by, P.timber[1]);
    }
  }

  // A besieged town far off on the horizon, as it looks from a few kilometres at eye level:
  // a low rise, the wall with its towers, roofs and a citadel showing over it, smoke from a
  // fire — a skyline, small, sunk in the haze (each column faded toward the sky behind it,
  // town.skyAt), lit from the sun's side. Its builders' materials (fort family) and level;
  // its colours on the gate tower. (The cutscenes' town is drawn from close and above.)
  function skyline(r, L, town, cx, seed) {
    const k = K(), P = town.look.P, lv = town.lv, fam = town.family;
    const base = L.top + 2, put = (x, y, c, f) => {
      const s = town.skyAt(x), u = V().unpack(c);
      k.put(r, x, y, V().pack(u.map((v, i) => Math.round(v + (s[i] - v) * f))));
    };
    const wallMat = fam === 'gallic' ? P.timber : fam === 'punic' ? P.plaster : P.stone;
    const roofMat = fam === 'gallic' ? P.thatch : fam === 'punic' ? P.plaster : P.tile;
    const half = 22 + lv * 6, wallH = 3 + lv, rnd = i => k.h2(i, 7, seed + 51);
    // the rise it stands on
    for (let x = cx - half - 14; x <= cx + half + 14; x++) {
      const h = Math.round(3 * Math.cos(Math.min(1, Math.abs(x - cx) / (half + 14)) * Math.PI / 2));
      for (let y = base - h; y <= base; y++) put(x, y, P.earth[2], 0.62);
    }
    const top = base - 3;
    // roofs and the citadel over the wall
    for (let i = 0; i < 9 + lv * 2; i++) {
      const w = 3 + Math.floor(rnd(i) * 5), x0 = Math.round(cx - half + 3 + rnd(i + 20) * (2 * half - 6 - w)), h = 1 + Math.floor(rnd(i + 40) * 3);
      for (let x = x0; x < x0 + w; x++) for (let y = top - wallH - h; y < top - wallH + 1; y++) {
        put(x, y, roofMat[x === x0 ? 1 : x === x0 + w - 1 ? 3 : 2], 0.5);
      }
    }
    if (lv >= 2) {                                          // the citadel, or a temple
      const w = 9 + lv * 2, x0 = cx - (w >> 1) + 4, h = 4 + lv;
      for (let x = x0; x < x0 + w; x++) for (let y = top - wallH - h; y < top - wallH + 1; y++) put(x, y, wallMat[x === x0 ? 1 : 3], 0.48);
      for (let x = x0 - 1; x <= x0 + w; x++) put(x, top - wallH - h - 1, roofMat[2], 0.48);
    }
    // the wall, its parapet, the gate
    for (let x = cx - half; x <= cx + half; x++) {
      const crenel = fam === 'gallic' ? (x % 2 ? 0 : 1) : (x % 3 === 0 ? 0 : 1);
      for (let y = top - wallH - crenel + 1; y <= top; y++) put(x, y, wallMat[y === top - wallH - crenel + 1 ? 3 : 2], 0.45);
      if (Math.abs(x - cx) <= 1) for (let y = top - 2; y <= top; y++) put(x, y, [40, 30, 22], 0.5);
    }
    // the towers, lit from the sun's side (the right)
    const towers = [-half, Math.round(-half / 2), 0, Math.round(half / 2), half];
    towers.forEach((dx, i) => {
      if (lv < 2 && (i === 1 || i === 3)) return;
      const x0 = cx + dx - 2, th = wallH + 3 + (i === 2 ? 2 : 0);
      for (let x = x0; x < x0 + 4; x++) {
        for (let y = top - th; y <= top; y++) put(x, y, wallMat[x === x0 ? 1 : x === x0 + 3 ? 4 : 2], 0.45);
        if (fam !== 'gallic' && (x - x0) % 2 === 0) put(x, top - th - 1, wallMat[2], 0.45);
      }
      if (fam === 'gallic') for (let x = x0; x < x0 + 4; x++) put(x, top - th - 1, roofMat[2], 0.48);
      if (i === 2) {                                        // the defenders' colours over the gate
        for (let y = top - th - 5; y < top - th; y++) put(x0 + 1, y, [40, 30, 22], 0.5);
        put(x0 + 2, top - th - 5, town.banner[0], 0.3); put(x0 + 3, top - th - 5, town.banner[0], 0.3);
        put(x0 + 2, top - th - 4, town.banner[1], 0.3); put(x0 + 3, top - th - 4, town.banner[0], 0.3);
      }
    });
    // smoke from a fire inside: puffs widening and thinning as they rise, leaning with the wind
    for (let j = 0; j < 16; j++) {
      const w = 1 + (j >> 2), x0 = cx - Math.round(half * 0.4) - Math.round(j * 0.7) - (w >> 1), y = top - wallH - 2 - j;
      for (let i = 0; i < w; i++) {
        if ((i + j) % 3 === 2 && j > 3) continue;
        put(x0 + i, y, [168, 160, 150], 0.4 + j * 0.035);
      }
    }
  }

  // A round tent of hides on poles, its cone foreshortened by the view (fx: depth over width),
  // a dark doorway at its foot — one opening on the screen, whatever faces of the cone it falls on
  // (painted on the side faces alone it showed as bars); o.pennant: the side's colour flying from
  // the pole (the chief's).
  function cone(r, P, cx, by, rad, hgt, seed, season, fx, o) {
    o = o || {};
    const k = K(), ry = Math.max(2, Math.round(rad * fx)), cy = by - ry, x0 = Math.round(cx - rad), x1 = Math.round(cx + rad) + 1;
    shadow(r, cx - SUN * rad * 0.55, cy + ry * 0.3, rad * 1.15, ry + 1, 0.7);
    raise(r, {
      x0, y0: cy - ry, x1, y1: by + 1,
      hAt: (x, y) => {
        const d = Math.hypot((x - cx) / rad, (y - cy) / ry);
        return d > 1 ? -1 : Math.max(1, Math.round(hgt * (1 - d)));
      },
      slopeAt: () => true,
      paint(x, y, z, h, kind, lit) {
        const n = o.stripes ? o.stripes.length : 0, Q = n ? o.stripes[((Math.floor((x - cx) / 2) % n) + n) % n] : P;
        let c = k.tex(Q, 'canvas', x, kind ? z : y, kind, lit, x, seed);
        if (!kind && !n && (x - Math.round(cx)) % 3 === 0) c = dark(c, 0.85);      // the seams of the hides
        const dw = Math.max(1, rad * 0.18), off = Math.abs(x - cx);
        if (y >= cy && off < dw && by - (y - z) < hgt * 0.42) c = dark(c, off > dw - 1 ? 0.5 : 0.28);   // the doorway, its edge a shade lighter
        return k.season(P, season, c, x, y, z, kind, lit, h);
      },
    });
    for (let j = 1; j <= 2; j++) k.put(r, Math.round(cx) + (j & 1 ? 1 : -1), Math.round(cy - hgt + 1 - j), P.timber[2]);   // the pole ends
    if (o.pennant) {                                       // the chief's colours from his pole, streaming west
      const px = Math.round(cx) - 1, py = Math.round(cy - hgt - 1);
      for (let j = 0; j < 4; j++) { k.put(r, px, py - j, P.timber[1]); setDepth(r, px, py - j, by); }
      for (let i = 1; i <= 4; i++) for (let j = 0; j < (i < 3 ? 2 : 1); j++) { k.put(r, px - i, py - 3 + j, o.pennant); setDepth(r, px - i, py - 3 + j, by); }
    }
  }

  // A wagon, its bed of planks on two pairs of wheels; along: its length runs into the
  // view (seen end-on) or across it (side-on: the ring's back line, and its east side staggered
  // like a laager's chain). cover: a hide tilt on hoops over the bed, the hoops showing as seams.
  // Side-on, its bed rides at the axles: the ground open under it (its near face left out below the
  // bed: the heightfield stands on the ground), the far wheels showing through, the axle under it,
  // the pole to the front lowered to the ground, and the near wheels beside the box, as tall as it.
  function wagon(r, P, cx, by, sc, M, F, along, seed, season, cover) {
    const wr = Math.max(1.5, 0.55 * M * sc), clear = along ? 0 : Math.max(1, Math.round(wr * 0.9));
    const k = K(), len = 4 * M * sc, wid = 1.8 * M * sc, bed = clear + Math.max(2, Math.round(0.3 * M * sc)), side = Math.max(1, Math.round(0.3 * M * sc));
    const w = Math.max(3, Math.round(along ? wid : len)), d = Math.max(2, Math.round((along ? len : wid) * F));
    const x0 = Math.round(cx - w / 2), x1 = x0 + w, y1 = by + 1, y0 = y1 - d;
    const tilt = cover && !along ? Math.max(2, Math.round(1.1 * M * sc)) : 0, yc = (y0 + y1 - 1) / 2, hide = Object.assign({}, P, { canvas: ['#6e6650', '#8e8668', '#aea684', '#cac2a0', '#e0d8b8'].map(K().hex) });   // (undyed wool: the tilt shows against the wood)
    const inset = Math.max(1, Math.round(w * 0.08)), under = x => tilt > 0 && x > x0 + inset && x < x1 - 1 - inset;
    const arch = y => Math.round(tilt * Math.sqrt(Math.max(0, 1 - ((y - yc) / (d / 2 + 0.6)) ** 2)));
    shadow(r, cx - SUN * w * 0.25, by - d * 0.3, w * 0.62, d * 0.6 + 1, 0.7);
    // (a wheel to read against the shade under the bed: a light felloe, its inner edge dark, spokes, a light hub)
    const rim = P.timber[3], spoke = P.timber[2], hub = P.timber[4] || P.timber[3], inner = dark(P.timber[0], 0.9);
    const wheelXs = along ? [] : [x0 + Math.round(w * 0.22), x1 - 1 - Math.round(w * 0.22)];
    const wheel = (wx, wy, c, h2) => {
      const cy = wy - wr;
      for (let j = -Math.floor(wr) + 1; j < wr; j++) { k.put(r, wx + j, Math.round(cy), spoke); k.put(r, wx, Math.round(cy + j), spoke); }
      for (let a = 0; a < 40; a++) {
        const t = a / 40 * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
        k.put(r, Math.round(wx + cs * wr), Math.round(cy + sn * wr), c);
        if (wr >= 2.5) k.put(r, Math.round(wx + cs * (wr - 1)), Math.round(cy + sn * (wr - 1)), inner);
      }
      k.put(r, wx, Math.round(cy), h2);
    };
    if (clear) {                                          // under the bed: its shade, the far wheels, the axle
      shadow(r, cx, by - d * 0.5, w * 0.5, d * 0.5 + 1, 0.62);
      wheelXs.forEach(wx => wheel(wx, y0, dark(rim, 0.62), dark(hub, 0.6)));
      for (let x = wheelXs[0]; x <= wheelXs[1]; x++) k.put(r, x, by - clear + 1, dark(P.timber[0], 0.9));
    }
    raise(r, {
      x0, y0, x1, y1,
      hAt: (x, y) => bed + ((x === x0 || x === x1 - 1 || y === y0 || y === y1 - 1) ? side : 0) + (under(x) ? side + arch(y) : 0),
      slopeAt: x => under(x),
      paint(x, y, z, h, kind, lit) {
        if (kind && z < clear) return 0;                                          // (open under the bed)
        let c;
        if (under(x) && z >= bed + side) {                                        // the tilt, its hoops
          c = k.tex(hide, 'canvas', x, kind ? z : y, kind, lit, x, seed + 3);
          if ((x - x0) % Math.max(3, Math.round(w / 5)) === 0) c = dark(c, 0.78);
        } else c = kind ? k.tex(P, 'plank', x, z, 1, lit, x, seed) : k.tex(P, 'deck', x, y, 0, lit, x, seed);
        return k.season(P, season, kind && z < clear + 1 ? dark(c, 0.55) : c, x, y, z, kind, lit, h);
      },
    });
    // the near wheels: dark rims, spokes, a hub; the pole out of the front, resting on the ground
    if (along) {
      [[x0 - 1, by], [x0 - 1, by - Math.round(d * 0.7)]].forEach(([wx, wy]) => {      // (seen edge-on along the line)
        for (let a = 0; a < 28; a++) { const t = a / 28 * Math.PI * 2; k.put(r, Math.round(wx + Math.cos(t) * wr * 0.4), Math.round(wy - wr + Math.sin(t) * wr), rim); }
        k.put(r, wx, Math.round(wy - wr), hub);
      });
      return;
    }
    wheelXs.forEach(wx => wheel(wx, by, rim, hub));
    const pl = Math.max(3, Math.round(1.6 * M * sc)), dir = SUN > 0 ? -1 : 1, px0 = dir < 0 ? x0 - 1 : x1;
    for (let i = 0; i < pl; i++) k.put(r, px0 + dir * i, Math.round(by - clear + 1 + (clear - 1) * i / pl), P.timber[1]);
  }

  // An oak: a stout trunk, a broad crown of leaf in clumps lit from the sun's side (the right).
  // An oak, in its own deep greens (not the grass's, so it stands off the meadow): a trunk lit
  // on the sun's side with a flared foot, a crown of clumps lit from above on the sun's side,
  // a dark rim along its shaded underside, sunlit tips, its shadow on the ground. Bare in
  // winter, gold in autumn.
  const LEAF = {
    Summer: ['#12200d', '#1a3112', '#244518', '#30591d', '#3e6e23', '#53852b', '#6e9c36'],
    Spring: ['#16260f', '#213a15', '#2e521b', '#3d6b22', '#4f852a', '#689e34', '#88b442'],
    Autumn: ['#2a1407', '#46220b', '#66340f', '#884c15', '#a8661c', '#c48428', '#daa43c'],
  };
  function oak(r, P, cx, by, sc, M, seed, season) {
    const k = Object.assign({}, K(), { put: (rr, x, y, c) => { K().put(rr, x, y, c); setDepth(rr, x, y, by); } }), hgt = Math.round(6.5 * M * sc), crown = Math.max(4, Math.round(2.6 * M * sc)), trunkW = Math.max(2, Math.round(0.55 * M * sc));
    const ccy = by - hgt + crown, sun = SUN;
    shadow(r, cx - sun * crown * 0.6, by - 1, crown * 1.3, Math.max(2, crown * 0.34), 0.62);
    // the trunk, and two limbs into the crown
    const bark = P.timber, tTop = Math.round(ccy + crown * 0.3);
    for (let y = tTop; y <= by; y++) {
      const flare = y > by - 2 ? 1 : 0;
      for (let i = -flare; i < trunkW + flare; i++) {
        const lit = sun > 0 ? i >= trunkW - 1 : i <= 0;
        k.put(r, cx - (trunkW >> 1) + i, y, lit ? bark[3] : (sun > 0 ? i <= 0 : i >= trunkW - 1) ? bark[0] : bark[1]);
      }
    }
    for (let j = 0; j < Math.round(crown * 0.7); j++) {
      k.put(r, cx - 1 - j, tTop - j, bark[1]); k.put(r, cx + trunkW + j - 1, tTop - Math.round(j * 0.8), bark[1]);
    }
    if (season === 'Winter') {                             // bare: the branches, a little snow on them
      for (let n = 0; n < 7; n++) {
        const a = Math.PI * (1.1 + 0.8 * n / 6), len = crown * (0.9 + 0.4 * k.h2(n, 3, seed));
        for (let j = 0; j < len; j++) {
          const x = Math.round(cx + Math.cos(a) * j * 1.2), y = Math.round(tTop + Math.sin(a) * j);
          k.put(r, x, y, bark[1]);
          if (j > len * 0.6 && k.h2(x, y, seed) > 0.6) k.put(r, x, y - 1, P.snow[3]);
        }
      }
      return;
    }
    const ramp = (LEAF[season] || LEAF.Summer).map(k.hex), top = ramp.length - 1;
    const clumps = [[cx, ccy, crown * 0.72]];
    for (let n = 0; n < 6; n++) {
      const a = n / 6 * Math.PI * 2 + k.h2(n, 3, seed) * 0.6;
      clumps.push([cx + Math.cos(a) * crown * 0.68, ccy + Math.sin(a) * crown * 0.42, crown * (0.46 + 0.14 * k.h2(n, 7, seed))]);
    }
    const inC = (x, y) => clumps.some(c => (x - c[0]) ** 2 + (y - c[1]) ** 2 <= c[2] * c[2]);
    for (let y = Math.floor(ccy - crown * 1.3); y <= ccy + crown * 1.1; y++) {
      for (let x = Math.floor(cx - crown * 1.8); x <= cx + crown * 1.8; x++) {
        if (!inC(x, y)) continue;
        let best = clumps[0], bd = Infinity;               // the clump this pixel is most inside
        clumps.forEach(c => { const d = Math.hypot(x - c[0], y - c[1]) / c[2]; if (d < bd) { bd = d; best = c; } });
        const [bx, byy, cr] = best;
        let lit = 2.6 + ((x - bx) * sun - (y - byy)) / cr * 1.6 - (y - ccy) / crown * 0.9 + (k.h2(x >> 1, y >> 1, seed + 11) - 0.5) * 0.9;
        let c = k.tone(ramp, lit, x, y);
        if (!inC(x - sun, y + 1)) c = ramp[0];                       // the shaded rim
        else if (!inC(x + sun, y - 1) && lit > 3) c = ramp[top];     // sunlit tips
        else if (k.h2(x, y, seed + 13) > 0.965) c = ramp[1];         // a gap in the leaves
        k.put(r, x, y, c);
      }
    }
  }

  // The land's tree at (cx, by): a date palm where it is dry (L.arid; omen-camp-egypt.js paints it),
  // else an oak.
  function tree(r, P, L, cx, by, sc, seed, season) {
    const palm = II.omenCampArt._kit && II.omenCampArt._kit.palm;
    if (L.arid && palm) palm(r, cx, by, sc, seed, season);
    else oak(r, P, cx, by, sc, 13, seed, season);
  }
  // A tree on the camp's east side, clear of what bounds it there (the wagon ring, the bank and its
  // ditch: L.edgeL / L.edgeR, the reach of that edge either side of its line at a row): where it was
  // asked, if its crown and the edge's things nearer it never meet on the screen; else outside the
  // edge, if it is still on the screen; else none.
  function stand(r, P, L, x, by, sc, seed, season) {
    if (!L.edgeL) { tree(r, P, L, x, by, sc, seed, season); return; }
    const palm = L.arid && II.omenCampArt._kit && II.omenCampArt._kit.palm;
    const hw = Math.round((palm ? 3.1 : 4.9) * 13 * sc) + 2, ht = Math.round((palm ? 8.2 : 7.6) * 13 * sc);
    const rows = [];
    for (let y = Math.max(L.back + 1, by - ht); y <= Math.min(L.h - 1, by + Math.round(3 * 13 * sc)); y++) rows.push(y);
    if (rows.every(y => x + hw < L.edgeL(y))) { tree(r, P, L, x, by, sc, seed, season); return; }
    const xo = Math.max.apply(null, rows.map(y => L.edgeR(y))) + hw + 4;
    if (xo < L.w + hw * 0.4) tree(r, P, L, xo, by, sc, seed, season);
  }

  // ── Rome — the castra ──────────────────────────────────────────────────────
  // A marching camp (castra aestiva): an earth bank with a palisade of stakes on it and a
  // ditch outside, no towers; rows of tents; the east gate, a gap in the bank covered by a
  // short outer bank (titulum), facing the enemy; the general's tent (the praetorium) at the
  // front with the rite laid out beside it — the place Hyginus calls the auguratorium.
  // The rite and the men keep the storyboard's places at the foot of the screen (a 340-px-
  // wide design, its rows mapped by Y()).
  //
  // One scale for everything. The men are the battle's figures, a legionary ~24 px for
  // ~1.85 m: M = 13 px a metre where they stand. The ground is seen in perspective from
  // above: the scale at a row, S(y), falls to nothing at the horizon, ground depth is
  // foreshortened by F, and lines running away from us (the east rampart) run to the
  // vanishing point. Every piece is sized in metres at its row: a tent 3 m wide, 3 m deep,
  // its ridge 2.1 m; the praetorium 5.2 m, walled; the bank 1 m with 1.6 m stakes.
  //
  // The tents as a camp was laid out (Polybius, Hyginus), not a carpet of them: in pairs of
  // rows back to back, each row facing its street (so of the far row of a pair we see the
  // closed back), in blocks of four — a century's — with cross streets between that run to
  // the vanishing point, and an open band (the intervallum) inside the rampart all round.
  //
  // castra(opt) builds it; another people's camp is a castra with options:
  //   family (fort family: palette), quarters (tent cloth ramps by block, 5 hexes each, a
  //   people to a quarter), loose (pitched less tidily, more gaps), crowd ([{ fid, cls, look }]
  //   for the watchers with no roster), wagons (a ring of wagons for a rampart: no bank, no
  //   ditch, a gap for the gate), cones (round hide tents), oaks (a grove round the rite),
  //   grove(r, P, L, seed, season) (a grove of another people's, painted where the oaks stand),
  //   shrine ({ span(L, by) → [x0, x1], paint(r, P, L, by, seed, season, cloth) }: a shrine in
  //   the front row behind the rite, the row's tents kept off its place), edge ({ side(r, P, L,
  //   y0, y1, seed, season), back(r, P, L, seed, season) }: what bounds the camp instead of the
  //   bank — no ditch, no titulum), pavilion(r, P, L, seed, season, cloth) (the general's tent).
  function castra(opt) {
    opt = opt || {};
    // Where the watchers stand behind the heaps: [x from the rite's left, the design's row,
    // facing]. Left of the middle they face right, right of it left.
    const WATCHERS = [[24, 134, 1], [38, 131, 1], [52, 135, 1], [122, 133, -1], [136, 130, -1], [150, 134, -1], [164, 131, -1]];
    const FIRES = [[150, 98], [244, 82], [104, 116]];
    const M = 13, F = 0.35;
    const TENT = { w: 3, d: 3, ridge: 2.1, lane: 1.4 };
    const VIA = 6, BACK_TO_BACK = 0.8, STREET = 5, INTERVAL = 7, BLOCK = 4, CROSS = 5;
    const BANK = 1.0, STAKES = 1.6, BANK_W = 2.6;

    function layout(aw, ah, rite) {
      // (the rows above the horizon: room for all that stands up into the sky — a palm's or an
      // oak's crown, a pennant; about as many as the screen shows there)
      const top = 50, h = top + ah, foot = h;
      // The design's rows (horizon 44, foot 190) onto this screen's.
      const Y = my => Math.round(my <= 62 ? top + (my - 44)
        : my >= 120 ? foot - (190 - my)
        : top + 18 + (my - 62) * ((foot - 70) - (top + 18)) / 58);
      const watch = Y(132);
      const S = y => Math.max(0.06, (y - top) / Math.max(1, watch - top));
      const rw = rite ? rite.w : 176;
      const rx = Math.max(60, Math.min(84 + Math.round((aw - 340) / 2), aw - rw - 76));
      // The east rampart's line: at the watchers' row a little right of the rite, running to
      // the vanishing point on the horizon.
      const vp = aw * 0.42, xw = Math.min(aw - 18, rx + rw + 52) - vp;
      const WALL = y => Math.round(vp + xw * S(y));
      // The tent rows, front to back: the front row behind the rite, the via principalis,
      // two pairs of rows back to back with a street between them, the intervallum, the back
      // rampart. { y, closed (we see its back), front }.
      const step = (y, m) => y - m * M * F * S(y);
      const rows = [{ y: Y(112), front: true }];
      let y = step(Y(112), TENT.d + VIA);
      for (let pair = 0; pair < 2; pair++) {
        rows.push({ y: Math.round(y) });
        y = step(y, TENT.d + BACK_TO_BACK);
        rows.push({ y: Math.round(y), closed: true });
        y = step(y, TENT.d + (pair ? INTERVAL : STREET));
      }
      const back = Math.round(y);
      // The streets between them (ground rows): the via, the street between the pairs.
      const dOf = yy => TENT.d * M * F * S(yy);
      const streets = [[rows[1].y + 1, rows[0].y - dOf(rows[0].y) - 1], [rows[3].y + 1, rows[2].y - dOf(rows[2].y) - 1]];
      const gy = Y(132), gh = Math.round(3.2 * M * F * S(gy));
      // A screen px → the ground plane, in metres: across from the vanishing line, and in depth
      // from the men's row (negative: farther) — the ground's texture lies on it, so it shrinks
      // with distance as the camp does.
      const span = Math.max(1, watch - top);
      const gp = (x, y) => { const sc = Math.max(0.05, S(y)); return [(x - vp) / (M * sc), Math.log(sc) * span / (M * F)]; };
      return {
        top, w: aw, h, Y, S, M, WALL, vp, xw, rows, streets, back, gp,
        rite: { x: rx, y: Y(120), w: rw },
        gate: [gy - gh, gy + gh],
        general: { x: rx - 10, b: Y(148) },
        signifer: { x: rx - 28, b: Y(140) },
        // (kept whole on the screen: 5.2 m at its row, half of it left of its middle)
        praetorium: { x: Math.max(rx - 50, Math.ceil(2.6 * M * S(Y(128))) + 3), b: Y(128) },
        watchers: WATCHERS.map(([dx, my, f]) => ({ x: rx + dx, b: Y(my), face: f })),
        fires: FIRES.map(([fx, fy]) => [Math.round(fx * (aw - 48) / 292), Y(fy)]),
      };
    }

    // A stretch of rampart along a line, rows y0…y1-1: the bank rising to its crest at
    // xc(y), half a base wide; the stakes on the crest; nothing in the gate. Far off the line
    // runs nearly across the screen, a row's crest px from the next one's: each row's crest
    // spans the gap to the next row's (span), so the stakes stand as one wall, never as posts.
    function rampart(r, P, L, y0, y1, xc, seed, season, gap) {
      const k = K(), S = L.S;
      const half = y => Math.max(1, BANK_W / 2 * M * S(y)), stake = y => Math.max(0.6, 0.18 * M * S(y));
      const span = (x, y) => { const a = xc(y), b = xc(y - 1), lo = Math.min(a, b), hi = Math.max(a, b); return x < lo ? lo - x : x > hi ? x - hi : 0; };
      let x0 = Infinity, x1 = -Infinity;
      for (let y = y0; y < y1; y++) { x0 = Math.min(x0, xc(y) - half(y) - 1); x1 = Math.max(x1, xc(y) + half(y) + 2); }
      if (!(x1 > x0)) return;
      raise(r, {
        x0: Math.floor(x0), y0, x1: Math.ceil(x1), y1,
        hAt: (x, y) => {
          if (gap && gap(y)) return -1;
          const d = span(x, y), hw = half(y);
          if (d > hw) return -1;
          const bank = Math.max(1, Math.round(BANK * M * S(y) * (1 - Math.pow(d / hw, 2))));
          if (d > stake(y)) return bank;
          return Math.round((BANK + STAKES) * M * S(y)) + ((x + y) % 3 === 0 ? 1 : 0);
        },
        slopeAt: (x, y) => span(x, y) > stake(y),
        paint(x, y, z, h, kind, lit) {
          const top = Math.round(BANK * M * S(y));
          const c = (z >= top || (h > top + 1 && !kind))
            ? k.tex(P, 'stake', x, kind ? z : y, kind, lit, x, seed)
            : k.tex(P, 'turf', x, kind ? z : y, kind, lit, x, seed + 1);
          return k.season(P, season, c, x, y, z, kind, lit, h);
        },
      });
    }

    // The bare country: fields to the horizon (vignette-art.js), then the ground, painted on the
    // ground plane (L.gp) so its patches shrink with distance: calm patches of grass in two
    // octaves, stilled where a metre is under a few px; grass tufts lit at the tips and a few
    // muted flowers on a 0.8-m lattice; drifts of snow in winter; sand and dry scrub in the
    // desert.
    function paintBare(r, L, P, season, seed) {
      const k = K(), v = V(), { put } = k;
      SUN = L.sun || 1;
      const winter = season === 'Winter';
      const snow = (x, y, cover) => winter && k.vn(x, y, 12, 41) * 0.8 + k.h2(x >> 1, y >> 1, 42) * 0.2 < cover + 0.12;
      v.fields(r, P, L.top + 3, L.back + 2, seed, season, winter ? snow : null);   // (fields begins 3 rows over its horizon)
      // winter's grass between the drifts is dead: the dull turf, a step darker
      const g = P.desert ? P.sand : winter ? P.turf : P.grass, lift = winter ? -0.55 : 0;
      for (let y = L.back; y < L.h; y++) {
        const sc = L.S(y), amp = Math.min(1, M * sc / 3);
        for (let x = 0; x < L.w; x++) {
          const [u, D] = L.gp(x, y);
          const n1 = k.vn(u * 8, D * 8, 36, seed + 61), n2 = k.vn(u * 8, D * 8, 11, seed + 63);
          let c = k.tone(g, 2.15 + lift + ((n1 - 0.5) * 1.7 + (n2 - 0.5) * 0.6) * amp - (1 - Math.min(1, sc)) * 0.2, x, y);
          if (winter && k.vn(u * 8, D * 8, 26, seed + 71) < 0.6) c = k.tone(P.snow, 2.5 + (n2 - 0.5) * 0.8, x, y);
          put(r, x, y, c);
        }
      }
      // tufts and flowers, one place in each 0.8-m cell of the ground plane
      const [, Dfar] = L.gp(0, L.back), [, Dnear] = L.gp(0, L.h - 1), CELL = 0.8;
      for (let dj = Math.floor(Dfar / CELL); dj <= Math.ceil(Dnear / CELL); dj++) {
        const D = (dj + 0.5) * CELL, sc = Math.exp(D * M * F / Math.max(1, L.Y(132) - L.top));
        const y = Math.round(L.top + sc * (L.Y(132) - L.top));
        if (y < L.back || y >= L.h || sc < 0.3) continue;
        const ui0 = Math.floor(((0 - (L.vp || 0)) / (M * sc)) / CELL), ui1 = Math.ceil(((L.w - (L.vp || 0)) / (M * sc)) / CELL);
        for (let ui = ui0; ui <= ui1; ui++) {
          const hsh = k.h2(ui, dj, seed + 81);
          const x = Math.round((L.vp || 0) + (ui + 0.2 + 0.6 * k.h2(ui, dj, seed + 83)) * CELL * M * sc);
          if (x < 1 || x >= L.w - 1) continue;
          if (winter && hsh < 0.5) continue;
          if (hsh < (P.desert ? 0.06 : 0.17)) {            // a tuft: three blades
            const ht = Math.max(1, Math.round(2.6 * sc)), tip = P.desert ? P.thatch[3] : g[4], foot = P.desert ? P.thatch[1] : g[1];
            for (let j = 0; j < ht; j++) put(r, x, y - j, j === ht - 1 ? tip : foot);
            for (let j = 0; j < ht - 1; j++) { put(r, x - 1 - (j >> 1), y - j, j === ht - 2 ? g[3] : foot); put(r, x + 1 + (j >> 1), y - j, j === ht - 2 ? g[3] : foot); }
          } else if (hsh > 0.992 && sc > 0.55 && !P.desert) {   // a flower
            put(r, x, y - 1, k.hex(['#d8cc7a', '#cdb0c4', '#e4e2d4'][Math.floor(k.h2(ui, dj, seed + 85) * 3)]));
          }
        }
      }
    }

    function paintGround(r, L, P, season, seed, side, town, enemy, stage) {
      const k = K(), { put } = k, Y = L.Y, S = L.S, WALL = L.WALL;
      // The land's trees: date palms only where it is dry (the battle's climate, or desert ground),
      // the oak anywhere else — a people's grove grows what grows there, not what grows at home.
      L.arid = !!(stage && stage.arid) || !!P.desert;
      // each quarter's cloth (opt.quarters), else the family's canvas
      const quarters = (opt.quarters || []).map(ramp => Object.assign({}, P, { canvas: ramp.map(k.hex) }));
      const clothOf = b => quarters.length ? quarters[b % quarters.length] : P;
      paintBare(r, L, P, season, seed);
      // An assault: the town on the horizon out beyond the east gate (the cutscenes' town,
      // at about its size a couple of hundred metres off), a haze of smoke over it.
      if (town) skyline(r, L, town, Math.round((WALL(L.back) + L.w) / 2 + 10), seed);
      // the trampled streets: the via principalis and the street between the pairs, the
      // way round inside the rampart, the way to the gate
      const gateWay = [L.gate[0] + 1, L.gate[1] - 1];
      const inner = y => WALL(y) - Math.round((BANK_W / 2 + 3) * M * S(y));
      for (let y = L.back; y < L.h; y++) for (let x = 0; x < WALL(y); x++) {
        const street = L.streets.some(st => y >= st[0] && y <= st[1]) || x >= inner(y)
          || (y >= gateWay[0] && y <= gateWay[1] && x > L.rite.x + 150);
        if (!street) continue;
        const [u, D] = L.gp(x, y);
        if (k.vn(u * 8, D * 8, 14, seed + 5) > 0.72) continue;                                // grass creeping in
        put(r, x, y, k.tone(P.earth, 2.25 + (k.vn(u * 8, D * 8, 22, seed + 7) - 0.5) * 1.1, x, y));
      }
      // the ditch outside the east rampart, and outside the back one (no ditch round wagons)
      for (let y = L.back; y < L.h && !opt.wagons && !opt.edge; y++) {
        if (y >= L.gate[0] && y <= L.gate[1]) continue;
        const dx = WALL(y) + Math.round((BANK_W / 2 + 0.8) * M * S(y)), dw = Math.max(1, Math.round(1.4 * M * S(y)));
        for (let i = 0; i < dw; i++) put(r, dx + i, y, k.tone(P.earth, i === 0 ? 0.7 : 1.3, dx + i, y));
      }
      // back to front: the back rampart, then each tent row with the stretch of the east
      // rampart behind it, so nearer things cover farther ones
      const cloth = side ? V().pack(rgbOf(side.map, [180, 40, 20])) : null;
      const back = L.back;
      if (opt.edge) opt.edge.back(r, P, L, seed, season);
      else if (opt.wagons) {                               // the back of the ring: wagons side-on
        const sb = S(back), step = Math.round(4.6 * M * sb);
        for (let x = Math.round(step / 2) + 2; x < WALL(back) - step / 2; x += step) wagon(r, P, x, back, sb, M, F, false, seed + x, season, true);
      } else raise(r, {
        x0: 0, y0: back - 1, x1: WALL(back) + 2, y1: back + 1,
        hAt: (x, y) => y === back - 1 ? Math.round((BANK + STAKES) * M * S(back)) + (x % 3 === 1 ? 1 : 0) : Math.max(1, Math.round(BANK * M * S(back))),
        paint(x, y, z, h, kind, lit) {
          const c = z >= Math.round(BANK * M * S(back)) ? k.tex(P, 'stake', x, kind ? z : y, kind, lit, x, seed)
            : k.tex(P, 'turf', x, kind ? z : y, kind, lit, x, seed + 1);
          return k.season(P, season, c, x, y, z, kind, lit, h);
        },
      });
      const inGate = y => y >= L.gate[0] && y <= L.gate[1];
      // how far the east edge reaches either side of its line at a row: the wagons (2 m each way, and
      // stepped out 0.9 m), else the bank — and its ditch outside (trees keep clear of it: stand)
      L.edgeL = y => WALL(y) - Math.round((opt.wagons ? 2.6 : opt.edge ? 2.5 : BANK_W / 2) * M * S(y)) - 2;
      L.edgeR = y => WALL(y) + Math.round((opt.wagons ? 3 : opt.edge ? 2.5 : BANK_W / 2 + 2.4) * M * S(y)) + 2;
      // the ring's east side: a wagon every 2.4 m of depth, side-on, stepped out from the line by turns
      // (a laager's chain: each one's tail behind the next one's head), drawn with the rows as the bank is
      const wagonRows = [];
      if (opt.wagons) for (let y = L.h - 1, m = 0; y > back; y--) {
        m += 1 / (M * F * S(y));
        if (m >= 2.4) { m = 0; if (!inGate(y) && !inGate(y - 2)) wagonRows.push(y); }
      }
      const wall = (y0, y1) => opt.edge ? opt.edge.side(r, P, L, y0, y1, seed, season) : opt.wagons
        ? wagonRows.filter(y => y >= y0 && y < y1).sort((a, b) => a - b).forEach(y => wagon(r, P, WALL(y) + Math.round((wagonRows.indexOf(y) % 2 ? 0.9 : -0.5) * M * S(y)), y, S(y), M, F, false, seed + y, season, true))
        : rampart(r, P, L, y0, y1, WALL, seed, season, inGate);
      const rows = L.rows.slice().sort((a, b) => a.y - b.y);
      let from = back;
      // Where the tents stand across, in px at the men's scale from the vanishing point
      // (so the cross streets line up toward it): from the intervallum west, blocks of four.
      const across = [];
      for (let X = L.xw - (BANK_W / 2 + INTERVAL + TENT.w / 2) * M, b = 0; X > -40 * M; b++) {
        for (let j = 0; j < BLOCK; j++) across.push({ X: X - j * (TENT.w + TENT.lane) * M, b, j });
        X -= (BLOCK * TENT.w + (BLOCK - 1) * TENT.lane + CROSS) * M;
      }
      rows.forEach((row, ri) => {
        const by = row.y, d = Math.round(TENT.d * M * F * S(by));
        wall(from, by - d);
        from = by - d;
        const sc = S(by), w = Math.max(3, Math.round(TENT.w * M * sc));
        const kept = row.front && opt.shrine ? opt.shrine.span(L, by) : null;
        across.forEach(a => {
          let x = Math.round(L.vp + a.X * sc);
          if (opt.loose) x += Math.round((k.h2(a.b * 13 + a.j, ri, seed + 17) - 0.5) * w * 0.6);
          if (x + w / 2 < 0 || x - w / 2 > L.w) return;
          if (row.front && x - w / 2 < L.rite.x + 8) return;
          if (kept && x + w / 2 + 2 > kept[0] && x - w / 2 - 2 < kept[1]) return;
          if (!row.front && k.h2(a.b * 7 + a.j, ri, seed + 9) < (opt.loose ? 0.16 : 0.06)) return;   // a pitch left empty
          if (opt.cones) cone(r, clothOf(a.b), x, by, w * 0.55, Math.round(2.6 * M * sc), seed + ri, season, F);
          else tent(r, clothOf(a.b), x, by, w, seed + ri, season, { ridge: Math.round(TENT.ridge * M * sc), depth: d, closed: !!row.closed });
        });
        if (kept) opt.shrine.paint(r, P, L, by, seed, season, cloth);
      });
      // the praetorium, 5.2 m, walled, a band in the side's colour
      const sp = S(L.praetorium.b), pd = Math.round(5 * M * F * sp);
      wall(from, L.praetorium.b - pd);
      from = L.praetorium.b - pd;
      // a grove round the rite: oaks behind it on either hand (or the people's own)
      if (opt.grove) opt.grove(r, P, L, seed, season);
      else if (opt.oaks) [[L.rite.x - 4, Y(117)], [L.rite.x + 182, Y(115)]].forEach(([ox, oy], i) => {
        if (ox > 4) stand(r, P, L, ox, oy, S(oy), seed + 30 + i, season);
      });
      if (opt.pavilion) opt.pavilion(r, P, L, seed, season, cloth);
      else if (opt.cones) cone(r, clothOf(0), L.praetorium.x, L.praetorium.b, 2.8 * M * sp, Math.round(3.6 * M * sp), seed + 4, season, F, { pennant: cloth });
      else tent(r, P, L.praetorium.x, L.praetorium.b, Math.round(5.2 * M * sp), seed + 4, season,
        { eave: Math.round(1.3 * M * sp), ridge: Math.round(1.6 * M * sp), depth: pd, trim: cloth });
      wall(from, L.h);
      L.fires = openFires(r, L);
      if (opt.wagons || opt.edge) return;
      // the titulum: a short bank across the gate's front, a few paces out
      const tx = y => WALL(y) + Math.round(5 * M * S(y));
      raise(r, {
        x0: tx(L.gate[1]) - 30, y0: L.gate[0] - 2, x1: tx(L.gate[1]) + 30, y1: L.gate[1] + 3,
        hAt: (x, y) => {
          const d = Math.abs(x - tx(y)), hw = BANK_W / 2 * M * S(y);
          return d > hw ? -1 : Math.max(1, Math.round(BANK * M * S(y) * (1 - Math.pow(d / hw, 2))));
        },
        slopeAt: () => true,
        paint: (x, y, z, h, kind, lit) => k.season(P, season, k.tex(P, 'turf', x, kind ? z : y, kind, lit, x, seed + 2), x, y, z, kind, lit, h),
      });
    }

    // The cook fires: in the streets, inside the rampart, each tried at a few places along
    // its street ([street, how far across the camp], the likeliest first).
    function openFires(r, L) {
      const inner = y => L.WALL(y) - (BANK_W / 2 + 3) * M * L.S(y);
      return placeFires(r, L, [[0, 0.5], [1, 0.72], [0, 0.22], [0, 0.85], [1, 0.4], [1, 0.95]].map(([si, f]) => {
        const st = L.streets[si], places = [];
        if (st) for (const dy of [0.5, 0.75, 0.25]) {
          const fy = Math.round(st[0] + (st[1] - st[0]) * dy);
          for (const df of [0, 0.05, -0.05, 0.1, -0.1, 0.15, -0.15]) places.push([Math.round((f + df) * inner(fy)), fy]);
        }
        return places;
      }));
    }

    // How man i stands in a crowd state, tc ms into it: the battle figure's frame, facing,
    // and a lift for a cheer.
    function pose(i, w, st) {
      const tc = st.tc, f = w.face, o = { face: f, frame: 'stand', up: 0 };
      const easing = (tc * 0.0012 + i * 0.37) % 4.2 < 0.9;
      switch (st.crowd) {
        case 'watch': o.frame = easing ? 'ease' : 'stand'; break;
        case 'cheer': o.frame = 'atk0'; o.up = Math.floor(tc / 170 + i) % 2; break;
        case 'murmur': if (i % 3 === 1) o.face = -f; o.frame = (i === 4 || i % 3 === 1) ? 'ease' : 'stand'; break;
        case 'turn': o.face = -1; break;
        case 'roar': o.face = -1; o.frame = Math.floor(tc / 220 + i) % 2 ? 'atk0' : 'atk1'; o.up = Math.floor(tc / 150 + i) % 2; break;
        case 'rally':
          o.face = -1;
          if (tc < 450) break;
          if (i === 4) o.frame = 'ease';
          else if (i % 3 === 1) o.face = f;
          else { o.frame = 'atk0'; o.up = Math.floor(tc / 190 + i) % 2; }
          break;
        case 'salute':                                   // a beat of silence, then drummed shields
          o.face = -1;
          if (tc >= 600) o.frame = Math.floor(tc / 160 + i * 0.5) % 2 ? 'atk0' : 'ease';
          break;
        case 'file': o.face = 1; o.frame = ['walk0', 'walk1', 'walk2', 'walk3'][Math.floor(tc / 100 + i) & 3]; break;
        default: break;
      }
      return o;
    }

    function people(L, st, t) {
      const figs = [], live = [];
      L.watchers.forEach((w, i) => {
        const p = pose(i, w, st);
        const x = st.crowd === 'file' ? w.x + Math.round(st.tc * 0.026 * (1 + i * 0.04)) : w.x;
        const army = pickFrom(st.roster, L.watchers.length);
        const who = army ? army[i] : opt.crowd ? opt.crowd[i % opt.crowd.length] : null;
        figs.push({ x, b: w.b, cls: who ? who.cls : 'heavy', fid: who ? who.fid : null, look: who ? who.look || null : null,
          tier: who && who.tier ? who.tier : (i % 3 === 0 ? 2 : 1), frame: p.frame, face: p.face, up: p.up });
      });
      // the signifer with the cohort's standard, and the general on his horse with the eagle
      figs.push({ x: L.signifer.x, b: L.signifer.b, cls: 'heavy', tier: 2, look: null, frame: 'stand', face: 1, std: 'unit' });
      const order = st.general === 'order' || st.general === 'wave';
      figs.push({ x: L.general.x, b: L.general.b, cls: 'cav', tier: 3, look: 'general', face: 1, std: 'command',
        frame: order ? (Math.floor(t / 600) % 2 ? 'atk0' : 'stand') : 'stand' });
      // the cook fires on their hearths (placeFires), their smoke drifting west on the wind off the field
      L.fires.forEach(([fx, fy], j) => fireLive(live, fx, fy, L.S(fy), t, j, L.night));
      return { figs, live };
    }

    return { family: opt.family || 'roman', layout, paintGround, paintBare, people };
  }
  const CASTRA = castra({});

  // ── Carthage — a camp of many peoples ────────────────────────────────────────
  // A Punic army's camp: the same bank and ditch, but its quarters pitched by people —
  // Libyans and Punic citizens in linen, Iberians in red-brown wool, Gauls in hide — less
  // tidily than a Roman camp. The watchers are the army's own men (pickFrom), its hired bands
  // among them when it has them; with no roster (a mock-up), Carthage's own units.
  const PUNIC = castra({
    family: 'punic',
    loose: true,
    quarters: [
      ['#6a6452', '#8a846e', '#aaa48c', '#c8c2aa', '#e2dcc6'],          // linen
      ['#4a2c22', '#64402e', '#7e563e', '#987052', '#b28a68'],          // wool
      ['#3a2e20', '#52422e', '#6a583e', '#827052', '#9a8866'],          // hide
    ],
    crowd: [
      { fid: 'carthage', cls: 'heavy', look: 'sacred_band' },
      { fid: 'carthage', cls: 'light' },
      { fid: 'carthage', cls: 'arc' },
    ],
  });

  // ── The Arverni — a ring of wagons in the oak country ────────────────────────
  // A Gallic host on the march camps inside a ring of its wagons, not behind a bank: round
  // tents of hide and wool pitched loosely by clan, the chief's larger, and the rite at the
  // edge of an oak grove. The watchers are the army's own men (pickFrom); with no roster,
  // the chieftain's guard and the warbands.
  const WAGONS = castra({
    family: 'gallic',
    loose: true,
    wagons: true,
    cones: true,
    oaks: true,
    quarters: [
      ['#3a2e20', '#52422e', '#6a583e', '#827052', '#9a8866'],          // hide
      ['#4a3a24', '#64502e', '#7e6a3e', '#988452', '#b29e6a'],          // tanned hide
      ['#3e3a2c', '#56503c', '#6e684e', '#888062', '#a29a7a'],          // undyed wool
    ],
    crowd: [
      { fid: 'gaul', cls: 'heavy' },
      { fid: 'gaul', cls: 'light' },
      { fid: 'gaul', cls: 'light' },
    ],
  });

  // ── Macedon — the phalanx on the line ───────────────────────────────────────
  // No camp: the army is already drawn up (the sphagia were made at the line, in view of
  // the enemy). The phalanx stands on the left in its ranks, the battle's own figures, its
  // sarissas raised; before its front lies the stone of the rite; the general rides before
  // the line, facing his men; far off on the horizon the enemy stand in their lines (or,
  // for an assault, their town). It does not march: the battle slides in beside it
  // (battle-march.js), both armies already in their places.
  // Its men react to a good sign, and much less to a bad one (user, 2026-10-24).
  const LINE = (function () {
    const RANKS = 12, RANK_ROWS = 5, FILE = 9;

    function layout(aw, ah, rite) {
      const base = CASTRA.layout(aw, ah, rite), Y = base.Y;
      const rw = rite ? rite.w : 176;
      const rx = Math.round(Math.min(aw - rw - 24, aw * 0.42));
      const front = b => Math.round(rx - 4 - (Y(186) - b) * 0.8);
      const rows = [];
      for (let r = 0; r < RANKS; r++) {
        const b = Y(186) - r * RANK_ROWS, xs = [];
        for (let x = front(b); x > -8; x -= FILE) xs.push(x);
        rows.push({ b, xs });
      }
      const far = rows[RANKS - 1].b;
      return {
        top: base.top, w: aw, h: base.h, Y, S: base.S, M: base.M, back: base.top + 30, rows, gp: base.gp, vp: base.vp,
        rite: { x: rx, y: Y(120), w: rw },
        general: { x: Math.min(aw - 14, rx + rw + 4), b: Y(152) },
        watchers: [{ x: front(far), b: far, face: 1 }],
      };
    }

    function paintGround(r, L, P, season, seed, side, town, enemy) {
      const k = K(), { put, hex } = k;
      CASTRA.paintBare(r, L, P, season, seed);
      if (town) {                                          // an assault: the town before us
        skyline(r, L, town, Math.round((L.rite.x + L.w) / 2 + 20), seed);
        return;
      }
      if (!enemy) return;
      // The enemy, drawn up far off: two ranks of tiny figures, spear points, standards.
      const x0 = L.rite.x + 40, x1 = L.w - 4, ink = hex('#2a2018'), steel = hex('#c8ccd0');
      for (let row = 0; row < 2; row++) {
        const y = L.top + 6 + row * 3;
        for (let x = x0 + row; x < x1; x += 2) {
          if (k.h2(x, row, seed + 41) < 0.08) continue;
          put(r, x, y - 2, enemy.cloth); put(r, x, y - 1, enemy.cloth); put(r, x, y, ink);
          if ((x + row) % 4 === 0) put(r, x, y - 3, steel);
        }
      }
      for (let x = x0 + 14; x < x1 - 4; x += 38) {
        for (let j = 2; j < 9; j++) put(r, x, L.top + 6 - j, ink);
        put(r, x + 1, L.top - 2, enemy.trim); put(r, x + 2, L.top - 2, enemy.trim); put(r, x + 1, L.top - 1, enemy.cloth); put(r, x + 2, L.top - 1, enemy.cloth);
      }
    }

    // Man j of rank ri (j 0: the front of the phalanx, by the stone), tc ms into a crowd
    // state: his battle frame and a lift for a cheer.
    function pose(ri, j, st) {
      const tc = st.tc, sd = ri * 7 + j * 13, o = { frame: 'stand', up: 0 };
      switch (st.crowd) {
        case 'watch': o.frame = (tc * 0.0012 + sd * 0.37) % 4.2 < 0.9 ? 'ease' : 'stand'; break;
        case 'cheer': if (j < 3) { o.frame = 'atk0'; o.up = Math.floor(tc / 170 + sd) % 2; } break;   // the nearest see it and shout
        case 'murmur': if (sd % 5 === 0) o.frame = 'ease'; break;                                     // a stir, no more
        case 'roar': o.frame = Math.floor(tc / 220 + sd) % 2 ? 'atk0' : 'atk1'; o.up = Math.floor(tc / 150 + sd) % 2; break;
        case 'steady': if (j === 0 && tc > 300) o.frame = 'atk0'; break;                               // the front rank, grim
        case 'salute': if (tc >= 600) o.frame = Math.floor(tc / 160 + ri * 0.5) % 2 ? 'atk0' : 'stand'; break;   // sarissas on shields
        default: break;
      }
      return o;
    }

    function people(L, st, t) {
      const figs = [];
      // the army's foot in its places, like with like, the heaviest and the veterans in front
      const slots = [];
      L.rows.forEach((row, ri) => row.xs.forEach((x, j) => slots.push({ x, b: row.b, ri, j })));
      const front = slots.slice().sort((a, b) => (a.j - b.j) || (a.ri - b.ri));
      const army = pickFrom(st.roster, front.length, { ordered: true });
      front.forEach((s, i) => { s.who = army ? army[i] : null; });
      slots.forEach(s => {
        const p = pose(s.ri, s.j, st), who = s.who;
        figs.push({ x: s.x, b: s.b, cls: who ? who.cls : 'heavy', fid: who ? who.fid : null, look: who ? who.look : null,
          tier: who ? who.tier : (s.j === 0 ? 2 : 1), frame: p.frame, face: 1, up: p.up });
      });
      const order = st.general === 'order' || st.general === 'wave';
      figs.push({ x: L.general.x, b: L.general.b, cls: 'cav', tier: 3, look: 'general', face: -1, std: 'command',
        frame: order ? (Math.floor(t / 600) % 2 ? 'atk0' : 'stand') : 'stand' });
      return { figs, live: [] };
    }

    return {
      family: 'hellenistic', drawnUp: true, layout, paintGround, people,
      // how the men take the sign, and the general's line (omen-camp.js), and which get the cheer
      signAnswers: { good: 'cheer', bad: 'murmur', weird: 'watch' },
      answers: { good: 'roar', bad: 'steady', weird: 'salute', none: 'roar' },
      cheer: ['good', 'none'],
    };
  })();

  II.omenCampArt = Object.assign(II.omenCampArt || {}, { castra: CASTRA, punic: PUNIC, wagons: WAGONS, line: LINE, pickFrom,
    // for the camps kept in files of their own (omen-camp-egypt.js): the builder and its pieces
    _kit: { castra, raise, setDepth, shadow, cone, placeFires, tree, stand, sun: () => SUN } });
})();

;
// js/omen-camp-beach.js
// ── Omen camp — the landing (F6) ──────────────────────────────────────────────
// docs/features/Implemented/omen-visuals.md §7e, §13b. No camp: the army's ships drawn up on the beach,
// the rite on the sand (omen-camp.js picks it for a landing, any people). The castra's layout,
// ground and people, and the kit's pieces (omen-camp-art.js `_kit`).
// Visual only: nothing here touches G.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const kit = II.omenCampArt && II.omenCampArt._kit;
  if (!kit) return;
  const K = () => II.battleFortArt.kit;
  const V = () => II.vignetteArt;
  const CASTRA = () => II.omenCampArt.castra;
  const { setDepth, placeFires } = kit;

  // ── A landing — the ships drawn up on the beach ─────────────────────────────
  // No camp: the sea on the left, its shore running away to the vanishing point, the
  // army's own ships (window.NAVAL, the landing battle's painter) — one run up bow-first on
  // the sand, at the camp's own pixel, the rest riding at anchor out in the bay, at the size the
  // sea battle has them — the rite on the sand, the grass
  // inland, the way the army will march; the crews' fires on the sand by the beached ship.
  // The men and the rite stand where they do in the castra (its layout and people).
  const BEACH = (function () {
    const M = 13, SAND = 20;                              // the beach, metres wide
    const SEA = ['#3a86a6', '#2b7c9e', '#247291', '#1e6788', '#195a79', '#14506b', '#0f435f'];
    const FAR_SEA = [184, 210, 214];                      // the sea far off, paled by the air
    const shore = (L, y) => Math.round(L.vp + (20 - L.vp) * L.S(y));    // the waterline at a row
    const BEACHED = { at: 0.16, in: 8 };                  // the ship run up on the sand: the scale at its row, how far past the shore
    // The rest of the fleet, riding at anchor out in the bay: [across (of the width), down the water, bigger or smaller].
    const ANCHORED = [[0.15, 0.235, 1], [0.045, 0.115, 0], [0.165, 0.045, -1], [0.105, 0.03, -1]];

    function paintGround(r, L, P, season, seed, side, town, enemy, stage) {
      const live = !!(stage && stage.sea);                // before a sea battle its own sea shows in the bay (omen-camp-sea.js)
      CASTRA().paintBare(r, L, P, season, seed);
      const k = K(), { hex, put } = k, S = L.S;
      const sea = SEA.map(hex), V_ = V();
      r.clear = new Uint8Array(r.w * r.h);
      for (let y = live ? L.top : L.top - 3; y < L.h; y++) {                       // (over the stage's own far fields)
        const wl = shore(L, y), t = Math.max(0, (y - L.top) / Math.max(1, L.h - L.top));
        const sand = wl + Math.round(SAND * M * S(y)), wet = wl + Math.max(1, Math.round(1.6 * M * S(y)));
        // the sea's own distance: paler toward the horizon, so the haze leaves it alone
        const pale = 0.6 * Math.pow(Math.max(0, Math.min(1, (0.3 - S(y)) / 0.3)), 1.2);
        for (let x = 0; x < L.w; x++) {
          if (x < wl) {
            if (live) { r.px[y * r.w + x] = 0; continue; }
            let c = sea[Math.min(sea.length - 1, Math.floor(t * sea.length))];
            if (k.h2(x >> 2, y, seed + 31) > 0.93) c = k.scale(c, 1.25);                // a glint
            if (pale > 0) { const u = V_.unpack(c); c = V_.pack(u.map((v, i) => Math.round(v + (FAR_SEA[i] - v) * pale))); }
            put(r, x, y, c);
            r.clear[y * r.w + x] = 1;
          } else if (x < wet) put(r, x, y, k.tone(P.sand, 1.2 + k.h2(x, y, seed) * 0.5, x, y));
          else if (x < sand) put(r, x, y, k.tone(P.sand, 2.6 + (k.vn(x, y, 6, seed + 33) - 0.5) * 0.9, x, y));
          else if (x < sand + 3 && k.h2(x, y, seed + 35) > 0.55) put(r, x, y, k.tone(P.grass, 1.2, x, y));   // dune grass
        }
      }
      const beached = ships(r, L, seed);
      L.fires = fires(r, L, beached);
    }

    // The ship run up bow-first on the sand, stamped into the ground (lit and covered as the camp is; the haze leaves it
    // clear): drawn on a canvas of its own, whole in the view. → its box.
    function ships(r, L, seed) {
      const NV = window.NAVAL;
      if (!NV || !NV.ship || typeof document === 'undefined') return null;
      const kit = NV.kitFor(II.utils.playerKey()), k = K(), PAD = 160, cw = L.w + 2 * PAD;      // (room off either edge, to measure it whole)
      const cv = document.createElement('canvas');
      cv.width = cw; cv.height = L.h;
      const ctx = cv.getContext('2d', { willReadFrequently: true }), y = Math.round(L.top + BEACHED.at * (L.Y(132) - L.top)), wl = shore(L, y);
      let cx = wl + BEACHED.in - 24, d = null;
      const draw = () => {
        ctx.clearRect(0, 0, cw, L.h);
        NV.ship(ctx, cx + PAD, y, 1, true, kit, { type: 'missile', tier: 3, frame: 0, sb: 3.9, beached: true, bob: 0, crewFrac: 0.2 });
        d = ctx.getImageData(0, 0, cw, L.h).data;
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity;
        for (let i = 3; i < d.length; i += 4) if (d[i]) { const p = (i - 3) >> 2, x = p % cw - PAD, yy = (p / cw) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, yy); }
        return { x0, x1, y0 };
      };
      let b = draw();
      if (b.x0 < 2) { cx += 2 - b.x0; b = draw(); }
      L.shipCover = new Uint8Array(L.w * L.h);
      const under = y + 2;                                              // its waterline (the hull's grid)
      for (let yy = b.y0; yy < L.h; yy++) for (let x = b.x0; x <= Math.min(b.x1, L.w - 1); x++) {
        const j = (yy * cw + x + PAD) * 4, a = d[j + 3];
        if (!a || (yy > under && x < shore(L, yy))) continue;           // under the water
        const q = yy * r.w + x, src = [d[j], d[j + 1], d[j + 2]];
        const c = a >= 250 || !r.px[q] ? V().pack(src) : V().pack(V().unpack(r.px[q]).map((v, n) => Math.round(v + (src[n] - v) * a / 255)));
        k.put(r, x, yy, c);
        setDepth(r, x, yy, y);
        r.clear[q] = 1;
        L.shipCover[q] = 1;
      }
      const foam = k.hex('#e6f0f0');                                    // the water round its hull
      for (let x = b.x0 + 2; x <= b.x1 - 2; x++) if (x < shore(L, under + 1) && L.shipCover[under * r.w + x] && x % 3) k.put(r, x, under + 1, foam);
      return { x0: b.x0, x1: b.x1, y };
    }

    // The bay, live. Before a land battle its own waves, running in toward the sand, longer and wider apart the nearer they
    // are (at sea the battle's water shows here). On it the fleet at anchor, sails furled, rising and falling, far to near, at the
    // size the sea battle has them.
    function afloat(ctx, S, t) {
      const L = S.L, k = S.k, still = II.utils.prefersReducedMotion && II.utils.prefersReducedMotion(), h2 = K().h2;
      if (still) t = 0;
      if (!S.stage.sea) {
        const rect = (x, y, w, c) => { ctx.fillStyle = c; ctx.fillRect(S.ox + x * k, S.oy + y * k, w * k, k); };
        for (let y = L.top + 2, n = 0; y < L.h; n++) {
          const s = L.S(y), wl = shore(L, y), gap = 14 + Math.round(60 * s), len = Math.max(2, Math.round(9 * s + 1)), run = t * 0.004 * (0.4 + 2.2 * s);
          for (let i = 0; i * gap < wl + gap; i++) {
            const h = h2(i - Math.floor(run / gap), n, 17); if (h > 0.62) continue;
            const x = Math.round(i * gap + (run % gap) - gap + h * gap * 0.8), lift = Math.sin(t * 0.0016 + h * 9 + n) * 0.5 + 0.5, w = Math.round(len * (0.5 + lift * 0.6)); if (x + w > wl - 1 || x + w < 0) continue;
            ctx.globalAlpha = (0.2 + 0.45 * lift) * Math.min(1, 0.45 + s * 2); rect(x, y, w, h < 0.2 ? '#eef6f5' : '#8fc3cf');
            ctx.globalAlpha *= 0.7; rect(x + 1, y + 1, w, '#0d3d50');
          }
          y += Math.max(2, Math.round(1.5 + 7 * s));
        }
        ctx.globalAlpha = 1;
      }
      const NV = window.NAVAL; if (!NV || !NV.ship) return;
      const kit = NV.kitFor(II.utils.playerKey()), d = Math.max(1, Math.round(k / 3)), top = S.hzDev, deep = S.ch - top, fleet = S.stage.sea ? S.stage.sea.fleet : [['assault', 3], ['missile', 2], ['assault', 2], ['assault', 1]].map(([type, tier]) => ({ type, tier }));
      fleet.slice(0, ANCHORED.length).map((q, i) => [q, ANCHORED[i], i]).sort((a, b) => a[1][1] - b[1][1]).forEach(([q, [fx, fy, big], i]) => {
        const px = Math.max(1, d + (big > 0 ? Math.ceil(d / 2) : big < 0 ? -Math.ceil(d / 2) : 0)), x = S.cw * fx, wl = Math.round((top + deep * fy) / px) * px, hw = 32 * px;
        if (x + hw > S.ox + shore(L, (wl - S.oy) / k) * k - 4 * px) return;                 // (no room in the bay there)
        const bob = Math.round(Math.sin(t * 0.0017 + i * 2.1) * 1.3) * px;
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, S.cw, wl); ctx.clip();                   // (cut at its waterline)
        NV.ship(ctx, x, wl - 3 * px + bob, px, true, kit, { type: q.type, tier: q.tier, frame: t * 0.06, sb: i * 1.3, beached: true, crewFrac: 0.5 });
        ctx.restore();
        ctx.fillStyle = 'rgba(236,246,246,0.7)';
        const n = Math.floor(hw * 1.5 / (4 * px));
        for (let j = 0; j < n; j++) if (h2(j + Math.floor(t * 0.0012), i, 5) > 0.35) ctx.fillRect(Math.round(x - hw * 0.75) + j * 4 * px, wl, 3 * px, px);
      });
    }

    // The crews' fires on the sand: by the beached ship's bow, and farther along the beach
    // toward us; each at a few places along its row, the likeliest first.
    function fires(r, L, beached) {
      const S = L.S, mid = y => Math.round(shore(L, y) + 0.55 * SAND * M * S(y));
      const along = (fy, xs) => xs.map(fx => [Math.round(fx), fy]);
      const groups = [];
      if (beached) {
        const fy = beached.y + Math.round(2 * M * 0.35 * S(beached.y));
        groups.push(along(fy, [0, 4, 8, 12, 16].map(dx => Math.max(beached.x1 + 4, shore(L, fy) + 1.8 * M * S(fy)) + dx)));
      }
      [L.Y(96), L.Y(104)].forEach(fy => groups.push(along(fy, [0, 0.2, -0.2, 0.4].map(f => mid(fy) + f * SAND * M * S(fy)))));
      return placeFires(r, L, groups).slice(0, 2);
    }

    function people(L, st, t) {
      const pp = CASTRA().people(L, st, t), cover = L.shipCover;
      for (let y = L.top; y < L.h; y += 2) {                // the surf running up the sand (not over a hull)
        const x = shore(L, y) + Math.round(Math.sin(t * 0.0021 + y * 0.31) * 2 + 1);
        if (cover && cover[y * L.w + x]) continue;
        pp.live.push([x, y, Math.max(1, Math.round(2 * L.S(y))), 1, [236, 244, 244], 0.55 + 0.3 * Math.sin(t * 0.004 + y)]);
      }
      return pp;
    }

    return { family: 'roman', layout: CASTRA().layout, paintGround, afloat, people };
  })();

  II.omenCampArt.beach = BEACH;
})();

;
// js/omen-camp-deck.js
// ── Omen camp — the flagship's deck (F6) ──────────────────────────────────────
// docs/features/Implemented/omen-visuals.md §15. At sea a people consults its gods on the flagship's
// deck, seen across it: the planks running along the ship, the far bulwark hung with the
// marines' shields, the mast with the sail furled on its yard and a pennant at the masthead,
// the admiral's awning on the stern; beyond the rail the battle's own sea (the stage shows
// through), live, with both fleets on it (omen-camp-sea.js). The rite
// stands on the deck; the watchers are the fleet's own marines; the admiral is on foot.
// The castra's layout and people, and the kit's pieces (omen-camp-art.js `_kit`).
// Visual only: nothing here touches G.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const kit = II.omenCampArt && II.omenCampArt._kit;
  if (!kit) return;
  const K = () => II.battleFortArt.kit;
  const V = () => II.vignetteArt;
  const CASTRA = () => II.omenCampArt.castra;
  const { setDepth, shadow } = kit;
  const M = 13, F = 0.35;
  const RAIL = 104;                                        // the far bulwark's foot (a design row, castra's Y)
  const DECK = ['#3e2e1e', '#56412a', '#6d5436', '#866a44', '#9e8256', '#b49a6c'];

  function paintGround(r, L, P, season, seed, side) {
    const k = K(), S = L.S, Y = L.Y, player = II.utils.playerKey();
    const NV = window.NAVAL, ship = NV && NV.kitFor ? NV.kitFor(player) : {};
    const hx = (v, fb) => k.hex(v || fb);
    r.clear = new Uint8Array(r.w * r.h);
    L.fires = [];
    const yr = Y(RAIL), sr = S(yr);

    // the deck: planks running along the ship, tarred seams, butt joints staggered
    const wood = DECK.map(k.hex), seam = k.hex('#2e2216');
    for (let y = yr; y < L.h; y++) {
      const sy = S(y), pi = Math.floor(L.gp(0, y)[1] / 0.45), edge = y === yr || Math.floor(L.gp(0, y - 1)[1] / 0.45) !== pi;
      for (let x = 0; x < L.w; x++) {
        const u = L.gp(x, y)[0];
        let c;
        if (edge) c = seam;
        else {
          const ub = u + pi * 1.37, run = Math.floor(ub / 3.6);
          if (((ub % 3.6) + 3.6) % 3.6 < 1 / (M * sy)) c = seam;
          else {
            const lit = 2.6 + (k.h2(pi, run, seed + 7) - 0.5) * 1.1 + (k.vn(u * 1.6, pi * 3.1, 6, seed + 9) - 0.5) * 0.7;
            c = k.tone(wood, lit, x, y);
          }
        }
        if (y - yr < 3) c = k.scale(c, 0.7 + 0.1 * (y - yr));          // in the bulwark's shade
        k.put(r, x, y, c);
      }
    }

    // the far bulwark, its inner face toward us, the marines' shields hung along it
    const hb = Math.max(4, Math.round(1.1 * M * sr)), top = yr - hb;
    const face = [hx(ship.hullDk, '#2a1709'), hx(ship.hull, '#4a2e16'), hx(ship.hullLt, '#6e4524'), hx(ship.strake, '#8a6132')];
    const step = Math.max(4, Math.round(1.2 * M * sr));
    for (let y = top; y < yr; y++) for (let x = 0; x < L.w; x++) {
      const z = yr - y;
      let c = y <= top + 1 ? face[3] : y === top + 2 ? face[0] : x % step === 0 ? face[0] : face[1 + ((k.h2(x >> 2, y, seed) > 0.7) ? 1 : 0)];
      if (z <= 1) c = face[0];
      k.put(r, x, y, c);
      setDepth(r, x, y, yr);
    }
    const sh = [hx(ship.shield, '#9a1a1a'), hx(ship.shieldRim, '#c9a030')], rad = Math.max(2, Math.round(0.36 * M * sr));
    const scy = Math.round(top + hb * 0.55), gap = Math.max(2 * rad + 3, Math.round(1.4 * M * sr));
    for (let cx = Math.round(gap / 2); cx < L.w; cx += gap) {
      for (let y = scy - rad; y <= scy + rad; y++) for (let x = cx - rad; x <= cx + rad; x++) {
        const d = Math.hypot(x - cx, (y - scy) * 1.1);
        if (d > rad + 0.3) continue;
        const c = d > rad - 0.9 ? sh[1] : d < 1.1 ? sh[1] : (x - cx) + (scy - y) > rad * 0.4 ? k.scale(sh[0], 1.15) : sh[0];
        k.put(r, x, y, c);
        setDepth(r, x, y, yr);
      }
    }

    // the mast amidships, the sail furled on its yard, stays to the bulwark
    const my = Y(117), mx = Math.round(L.w * 0.88), ms = S(my), mw = Math.max(3, Math.round(0.45 * M * ms));
    const head = Math.max(0, L.top - 44), yardY = L.top - 30, sun = kit.sun();
    const timber = [hx(ship.hullDk, '#2a1709'), hx(ship.hull, '#4a2e16'), hx(ship.hullLt, '#6e4524')];
    const line = (x0, y0, x1, y1, c, row) => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); k.put(r, x, y, c); setDepth(r, x, y, row); }
    };
    line(mx, head + 2, Math.round(mx - L.w * 0.5), top, timber[0], my);                // the backstay
    line(mx, head + 2, Math.round(mx + L.w * 0.3), top, timber[0], my);                // the forestay
    shadow(r, mx - sun * mw * 1.6, my, mw * 2.2, Math.max(2, mw * 0.5), 0.7);
    for (let y = head; y <= my; y++) for (let i = 0; i < mw; i++) {
      const lit = sun > 0 ? i === mw - 1 : i === 0;
      k.put(r, mx - (mw >> 1) + i, y, lit ? timber[2] : i === 0 || i === mw - 1 ? timber[0] : timber[1]);
      setDepth(r, mx - (mw >> 1) + i, y, my);
    }
    for (let i = -mw; i <= mw; i++) { k.put(r, mx + i, my, timber[0]); k.put(r, mx + i, my - 1, timber[1]); }   // its partners
    const yw = Math.round(7 * M * ms), cloth = [hx(ship.sailLt, '#ecdcbc'), hx(ship.sailHi, '#fff4dc'), hx(ship.sailDk, '#b3301b')];
    for (let x = mx - yw; x <= mx + yw; x++) {
      k.put(r, x, yardY, timber[0]); setDepth(r, x, yardY, my);
      const sag = Math.round(Math.abs(x - mx) / yw * 1.5), deep = 4 - sag;            // the furled sail under it
      for (let j = 1; j <= deep; j++) {
        const c = (x - mx) % 7 === 0 ? cloth[2] : j === 1 ? cloth[1] : (j === deep ? k.scale(cloth[0], 0.8) : cloth[0]);
        k.put(r, x, yardY + j, c); setDepth(r, x, yardY + j, my);
      }
    }
    L.mast = { x: mx, head, w: mw };

    // the admiral's awning on the stern: four posts, a striped canopy, a fringed valance
    const ab = L.praetorium.b, as = S(ab), aw = Math.round(5.2 * M * as), ad = Math.round(3 * M * F * as), ah = Math.round(2.3 * M * as);
    const ax0 = Math.round(L.praetorium.x - aw / 2), ax1 = ax0 + aw, stripe = Math.max(2, Math.round(0.5 * M * as));
    const sideCloth = side ? V().pack(rgbOf(side.map)) : cloth[2];
    shadow(r, (ax0 + ax1) / 2 - sun * aw * 0.15, ab - ad / 2, aw * 0.55, ad * 0.7 + 1, 0.72);
    [[ax0 + 1, ab - ad], [ax1 - 2, ab - ad]].forEach(([x, b]) => { for (let y = b - ah; y <= b; y++) { k.put(r, x, y, timber[0]); setDepth(r, x, y, b); } });
    for (let y = ab - ah - ad; y <= ab - ah; y++) for (let x = ax0; x <= ax1; x++) {   // the canopy, seen from a little above
      const c = Math.floor((x - ax0) / stripe) % 2 ? cloth[0] : sideCloth;
      k.put(r, x, y, k.scale(c, 0.92)); setDepth(r, x, y, ab);
    }
    for (let x = ax0; x <= ax1; x++) for (let j = 1; j <= 2 + ((x >> 1) & 1); j++) {   // the valance, scalloped
      const c = Math.floor((x - ax0) / stripe) % 2 ? cloth[0] : sideCloth;
      k.put(r, x, ab - ah + j, j === 1 ? k.scale(c, 0.8) : c); setDepth(r, x, ab - ah + j, ab);
    }
    L.awning = { x0: ax0, x1: ax1, y: ab - ah, stripe, cloth: [V().unpack(cloth[0]), V().unpack(sideCloth)] };
    [[ax0 + 1, ab], [ax1 - 2, ab]].forEach(([x, b]) => { for (let y = b - ah + 2; y <= b; y++) { k.put(r, x, y, timber[0]); setDepth(r, x, y, b); } });
  }

  function rgbOf(v) {
    if (Array.isArray(v)) return v;
    const m = String(v || '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [180, 40, 20];
  }

  // The rail's top row: the sea shows over it (omen-camp-sea.js).
  const railTop = L => L.Y(RAIL) - Math.max(4, Math.round(1.1 * M * L.S(L.Y(RAIL))));

  // The marines on the deck, as in the camp; the admiral on foot; the masthead pennant.
  function people(L, st, t) {
    const pp = CASTRA().people(L, st, t);
    pp.figs.forEach(f => { if (f.look === 'general') Object.assign(f, { cls: 'heavy', look: null, tier: 3 }); });   // (his look rides a horse)
    const m = L.mast, side = II.mapHosts && II.mapHosts.sideOf ? II.mapHosts.sideOf(II.utils.playerKey()) : null;
    if (m) {
      const c = rgbOf(side && side.map), len = 9;
      for (let j = 0; j < len; j++) {
        const y = m.head + 1 + Math.round(Math.sin(t * 0.006 - j * 0.8) * (j / len) * 1.6);
        pp.live.push([m.x - 1 - j, y, 1, j < len - 3 ? 2 : 1, c, 1]);
      }
    }
    const A = L.awning;                                    // the valance lifting in the wind, a ripple running along it
    if (A) for (let x = A.x0; x <= A.x1; x++) {
      const w = Math.sin(t * 0.0042 - x * 0.21) + 0.5 * Math.sin(t * 0.0071 - x * 0.09), n = w > 0.75 ? 2 : w > 0 ? 1 : 0;
      if (n) pp.live.push([x, A.y + 3 + ((x >> 1) & 1), 1, n, A.cloth[Math.floor((x - A.x0) / A.stripe) % 2 ? 0 : 1], 1]);
    }
    return pp;
  }

  II.omenCampArt.deck = { family: 'roman', layout: CASTRA().layout, paintGround, aboard: true, railTop, people };
})();

;
// js/omen-camp-sea.js
// ── Omen camp — the sea under way ─────────────────────────────────────────────
// docs/features/Implemented/omen-visuals.md §15b. At sea the rite's stage is alive: the battle's own
// sea running past (battle-naval-scene.js: its waves, clouds, surf, glitter, lightning), the sky and
// the water turning to the sign's weather, the fleet rowing at its stations beside the flagship with
// the swell under it, the enemy's sails coming up over the horizon, gulls, spray off the hull. The
// horizon rises and falls past the rail, the more the rougher the sea: the deck is what holds still.
// From the shore (omen-camp-beach.js) the same sky and sea, level, without the fleet.
// omen-camp.js draws it each frame in place of the stage's still picture:
//   create(S) → { paint(main, now) }; S.stage.sea: { terrain, px, seed, light, shoals, rs(), mood (the
//   weather's; to: the sign's, set by the stage), fleet, foes: [{ type, tier }] (the flagship not among them) }.
// Visual only: nothing here touches G.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const TURN_MS = 2500;                                    // the weather's turning, as omen-camp.js grades the deck
  // By the sea's mood: how far the horizon heaves (of the screen's height), the hulls' bob (their px),
  // how fast the water runs, a wave bursting along the hull every so many ms and how high (art px).
  const STATE = {
    calm:     { heave: 0.003, bob: 0.8, run: 0.5, every: 0, high: 0 },
    fog:      { heave: 0.004, bob: 0.8, run: 0.6, every: 0, high: 0 },
    rain:     { heave: 0.012, bob: 1.8, run: 1.1, every: 3800, high: 13 },
    storm:    { heave: 0.024, bob: 2.8, run: 1.6, every: 1700, high: 24 },
    overcast: { heave: 0.009, bob: 1.5, run: 1, every: 6500, high: 9 },
    clear:    { heave: 0.006, bob: 1.2, run: 0.9, every: 8000, high: 7 },
  };
  // The fleet's stations, the first filled first: [across (of the width), down the water from the horizon
  // to the rail, bigger or smaller than the middle ones]. No two stand behind one another.
  const STATIONS = [[0.3, 0.6, 1], [0.12, 0.36, 0], [0.71, 0.56, 1], [0.575, 0.33, 0], [0.205, 0.17, -1], [0.4, 0.15, -1], [0.5, 0.18, -1]];
  const FOES = 7;
  const mix = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

  function create(S) {
    const N = window.NAVAL_SCENE, NV = window.NAVAL, sea = S.stage.sea;
    if (!N || !NV || !sea) return null;
    const own = NV.kitFor(II.utils.playerKey()), foe = S.stage.enemy ? NV.kitFor(S.stage.enemy) : null;
    const still = II.utils.prefersReducedMotion && II.utils.prefersReducedMotion();
    let strip = null;
    // the air over the horizon, unlit (the hour's light is laid over it all after)
    const air = m => { const c = (N.palette.SKY[m] || N.palette.SKY.day)[1], n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
    const stateOf = m => STATE[m] || STATE.clear;

    // The horizon's heave at t: two long swells, never the same twice running; only ever up, so that no
    // gap opens over the sky (what it leaves below, the deck covers).
    const heave = (t, h) => -h * (0.5 + 0.5 * (0.68 * Math.sin(t * 0.00105) + 0.32 * Math.sin(t * 0.00061 + 1.3)));

    function paint(main, now) {
      const cv = S.stage.canvas, RS = S.stage.renderState, W = RS.width, H = RS.height, t = still ? 0 : now - S.birth, f = t * 0.06;
      const deck = !!S.camp.aboard;                        // (aboard, not ashore)
      if (sea.to && sea.to !== sea.mood && !sea.at) sea.at = now;
      const g = sea.at ? Math.min(1, (now - sea.at) / TURN_MS) : 0, A = stateOf(sea.mood), B = g ? stateOf(sea.to) : A, st = k => mix(A[k], B[k], g);
      const dy = deck && !still ? Math.round(heave(t, st('heave') * cv.height)) : 0;
      const field = () => main.setTransform(cv.width / W, 0, 0, cv.height / H, 0, dy);
      const o = { W, H, terrain: sea.terrain, px: sea.px, seed: sea.seed, rs: sea.rs(), light: sea.light, shoals: sea.shoals, frame: f, wind: deck ? -st('run') : 0.4 };
      field();
      // (the sign's weather comes in over the old; its wash is omen-camp.js's, laid over sea and deck alike)
      if (g < 1) N.draw(main, Object.assign({}, o, { mood: sea.mood, plain: sea.washed }));
      if (g > 0) { main.globalAlpha = g; N.draw(main, Object.assign({}, o, { mood: sea.to, plain: true })); main.globalAlpha = 1; }
      main.setTransform(1, 0, 0, 1, 0, 0);
      if (deck) afloat(main, t, dy, st, g ? sea.to : sea.mood, g ? air(sea.mood).map((v, i) => Math.round(mix(v, air(sea.to)[i], g))) : air(sea.mood));
      gulls(main, t, dy, g > 0.5 ? sea.to : sea.mood);
      field();
      if (!S.night) N.drawLight(main, { W, H, light: sea.light });
      if (!still) N.drawForeground(main, { W, H, mood: g > 0.5 ? sea.to : sea.mood, frame: f });
      main.setTransform(1, 0, 0, 1, 0, 0);
      if (g >= 1) { sea.mood = sea.to; sea.washed = true; sea.at = 0; }
    }

    // ── The ships ──
    function afloat(main, t, dy, st, mood, haze) {
      const cv = S.stage.canvas, k = S.k, L = S.L, d = Math.max(1, Math.round(k / 3)), rail = S.oy + S.camp.railTop(L) * k, band = rail - S.hzDev, hz = S.hzDev + dy;
      const bob = st('bob'), run = st('run'), f = t * 0.06, rough = mood === 'storm' || mood === 'rain', wet = rough;
      main.imageSmoothingEnabled = false;
      // the enemy on the horizon, hazed into the sky: hull down at first, then coming up over it as the two fleets close
      const foes = (sea.foes || []).slice(0, Math.min(FOES, Math.floor(cv.width * 0.32 / 66)));      // (no more than lie side by side)
      if (foe && foes.length) {
        const h = 60 * d, up = 1 - Math.exp(-t / 26000), y = h - 12 * d + Math.round((1 - up) * 5), w = Math.ceil(cv.width * 0.4);
        if (!strip) strip = document.createElement('canvas');
        if (strip.width !== w || strip.height !== h) { strip.width = w; strip.height = h; }
        const s = strip.getContext('2d');
        s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, w, h); s.imageSmoothingEnabled = false;
        foes.forEach((q, i) => NV.ship(s, w * (0.12 + 0.8 * (i + 0.5) / foes.length) - up * w * 0.05 + (rnd(i, 3) - 0.5) * 20, y + (i % 2) * 2, 1, false, foe, { type: q.type, tier: q.tier, frame: f * 0.8 + i * 13, sb: i * 1.9, bob: Math.min(1.4, bob), crewFrac: 0.6, wet }));
        s.globalCompositeOperation = 'source-atop';
        s.fillStyle = 'rgba(' + haze.join(',') + ',' + ({ fog: 0.82, storm: 0.66, rain: 0.66, overcast: 0.56 }[mood] || 0.46) + ')';
        s.fillRect(0, 0, w, h);
        main.drawImage(strip, Math.round(cv.width * 0.6), hz - (h - 12 * d) + Math.max(2, Math.round(band * 0.035)));
      }
      // your own at their stations, far to near, each gaining and losing a little on the flagship
      const l = (sea.fleet || []).slice(0, STATIONS.length).map((q, i) => ({ q, i, at: STATIONS[i] })).sort((a, b) => a.at[1] - b.at[1]);
      l.forEach(({ q, i, at }) => {
        const px = Math.max(1, d + (at[2] > 0 ? Math.ceil(d / 2) : at[2] < 0 ? -Math.ceil(d / 2) : 0)), sb = i * 1.7 + 0.4;
        const x = cv.width * (at[0] + 0.011 * Math.sin(t * 0.00009 + i * 2.1) + 0.004 * Math.sin(t * 0.00031 + i)), y = hz + band * at[1];
        const wl = Math.round(y / px) * px + 3 * px, hw = 30 * px;
        wake(main, x, wl, hw, px, t, run, sb);
        const a = { fog: 0.5, storm: 0.22, rain: 0.2 }[mood] || 0.08, far = 1 - a * (1.25 - at[1]);      // (the air between)
        main.globalAlpha = far;
        NV.ship(main, x, y, px, true, own, { type: q.type, tier: q.tier, frame: f, sb, bob, crewFrac: 0.8, wet });
        main.globalAlpha = 0.5; main.fillStyle = '#15536e'; main.fillRect(Math.round(x - hw * 0.9), wl, Math.round(hw * 1.8), 2 * px);
        main.globalAlpha = 1;
        hullFoam(main, x, wl, hw, px, t, run, i, rough);
      });
      if (st('every') > 0 && t > 0) spray(main, t, rail, st, k);
    }
    // the water it leaves behind it, running astern
    function wake(main, x, wl, hw, px, t, run, sb) {
      for (let i = 0; i < 26; i++) {
        const u = (i / 26 + t * 0.00009 * run) % 1, a = (1 - u) * 0.75; if (rnd(i, sb) > 0.8 - u * 0.3) continue;
        const X = x - hw * (0.8 + u * 1.7), Y = wl + ((i % 3) - 1) * px * (1 + Math.round(u * 2));
        main.fillStyle = 'rgba(232,244,245,' + a.toFixed(2) + ')';
        main.fillRect(Math.round(X / px) * px, Y, px * (2 + (i % 3)), px);
      }
    }
    // the foam along it, and the bow shouldering the sea aside
    function hullFoam(main, x, wl, hw, px, t, run, i, rough) {
      main.fillStyle = 'rgba(236,246,246,0.62)';
      const n = Math.floor(hw * 1.9 / (4 * px)), off = Math.floor(t * 0.012 * run) % 4;
      for (let j = 0; j < n; j++) if (rnd(j, i + Math.floor(t * 0.003 * run)) > 0.3) main.fillRect(Math.round(x - hw * 0.95) + (j * 4 + 3 - off) * px, wl, 2 * px, px);
      const b = 0.5 + 0.5 * Math.sin(t * 0.0026 + i * 1.7), m = (rough ? 5 : 3) * b;
      for (let j = 0; j < (rough ? 9 : 6); j++) { const q = rnd(j, i + 7); main.fillRect(Math.round(x + hw * 0.97) + Math.round((q * 5 - 3) * b) * px, wl - Math.round(q * m) * px, px, px); }
    }
    // a sea bursting along the flagship's own side, thrown up over the rail and falling back
    function spray(main, t, rail, st, k) {
      const every = st('every'), high = st('high'), cv = S.stage.canvas;
      [0, 0.46].forEach((ph, w) => {
        const q = t / every + ph, n = Math.floor(q), u = (q - n) * every / 1100; if (u > 1 || n < 1) return;
        const x0 = cv.width * rnd(n, w + 1), c = high * (0.6 + 0.6 * rnd(n, w + 2));
        for (let j = 0; j < 44; j++) {
          const a = rnd(j, n), b = rnd(j + 50, n), late = b * 0.25, v = Math.max(0, Math.min(1, (u - late) / 0.75)); if (!v) continue;
          const X = x0 + (a - 0.5) * 34 * k * (0.5 + v) - v * 12 * k, Y = rail + 3 * k - Math.sin(Math.PI * v) * c * (0.35 + 0.65 * b) * k * (1 - Math.abs(a - 0.5) * 1.1);
          main.fillStyle = j % 3 ? '#e8f3f4' : '#b4d2d8';
          const s = k * (j % 7 === 0 ? 2 : 1) * (v > 0.6 ? 0.5 : 1); main.fillRect(Math.round(X / k) * k, Math.round(Y / k) * k, Math.max(2, Math.round(s)), Math.max(2, Math.round(s)));
        }
      });
    }
    // A few gulls over the water in fair weather: gliding, now and then beating their wings.
    const WING = [[[-4, -1], [-3, -2], [-2, -1], [-1, 0], [0, 0], [1, 0], [2, -1], [3, -2], [4, -1]], [[-3, 1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 1]], [[-3, -3], [-2, -2], [-1, -1], [0, 0], [1, -1], [2, -2], [3, -3]]];
    function gulls(main, t, dy, mood) {
      if (S.night || mood === 'storm' || mood === 'rain' || mood === 'fog') return;
      const cv = S.stage.canvas, p = Math.max(1, Math.round(S.k / 3)), hz = S.hzDev;
      for (let i = 0; i < 4; i++) {
        const s = 1 + 0.25 * rnd(i, 4), w = cv.width * 1.3, x = ((rnd(i, 1) * w + t * 0.022 * p * s * (i % 2 ? 1 : -1)) % w + w) % w - cv.width * 0.15;
        const y = hz * (0.42 + 0.14 * i) + Math.sin(t * 0.0007 * s + i * 2) * hz * 0.07 + dy, beat = Math.sin(t * 0.0009 + i * 1.9) > 0.35, W1 = WING[beat ? [1, 0, 2, 0][Math.floor(t / 110 + i) & 3] : 0];
        W1.forEach(([a, b]) => { main.fillStyle = Math.abs(a) > 2 ? '#59636b' : a === 0 ? '#ffffff' : '#e4e9ea'; main.fillRect(Math.round(x) + a * p, Math.round(y) + b * p, p, p); });
      }
    }
    return { paint };
  }

  II.omenSea = { create };
})();

;
// js/omen-camp-egypt.js
// ── Omen camp — Egypt's (F6) ──────────────────────────────────────────────────
// docs/features/Implemented/omen-visuals.md §12. The Ptolemaic army's camp: the castra's bank, ditch
// and one scale (omen-camp-art.js, whose builder and pieces this borrows), the quarters
// pitched in linen, date palms round the rite, and behind it the god's shrine-tent, out of
// which the priests have brought Amun's barque (the rite: omen-rites-egypt.js).
// Visual only: nothing here touches G.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const kit = II.omenCampArt && II.omenCampArt._kit;
  if (!kit) return;
  const K = () => II.battleFortArt.kit;
  const M = 13;                                            // px a metre where the men stand

  // A date palm, some 7 m: a slender trunk curving up, ringed where the old fronds were cut,
  // lit on the sun's side; a crown of fronds arching out and down, their leaflets hanging, the
  // back ones darker; dates under the crown in summer and autumn; its shadow on the ground.
  const FROND = ['#18230f', '#243417', '#32461d', '#425b23', '#557228', '#6c8a2f', '#88a43c'];
  const TRUNK = ['#3a3024', '#52442f', '#6b5a40', '#867252'];
  function palm(r, cx, by, sc, seed, season) {
    const k = K(), sun = kit.sun();
    const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); k.put(r, x, y, c); kit.setDepth(r, x, y, by); };
    const hgt = Math.round(7 * M * sc), tw = Math.max(2, Math.round(0.42 * M * sc)), fl = 2.9 * M * sc;
    const lean = (k.h2(3, 5, seed) < 0.5 ? -1 : 1) * (0.1 + 0.12 * k.h2(5, 3, seed)) * hgt;
    const tx = Math.round(cx + lean), ty = by - hgt;
    kit.shadow(r, cx - sun * fl * 0.5, by - 1, fl * 0.95, Math.max(2, fl * 0.26), 0.66);
    const bark = TRUNK.map(k.hex);
    for (let y = by; y >= ty; y--) {
      const t = (by - y) / hgt, wd = Math.max(2, Math.round(tw * (1 - 0.3 * t))), x0 = Math.round(cx + lean * t * t - wd / 2);
      for (let i = 0; i < wd; i++) {
        const lit = sun > 0 ? i === wd - 1 : i === 0, shaded = sun > 0 ? i === 0 : i === wd - 1;
        put(x0 + i, y, lit ? bark[3] : shaded || (by - y) % 3 === 0 ? bark[1] : bark[2]);
      }
    }
    const ramp = FROND.map(k.hex), n = 14, fronds = [];
    for (let i = 0; i < n; i++) {
      fronds.push({
        a: -Math.PI - 0.55 + (Math.PI + 1.1) * (i + 0.5) / n + (k.h2(i, 9, seed) - 0.5) * 0.25,
        len: fl * (0.8 + 0.3 * k.h2(i, 4, seed)), back: i % 2,
      });
    }
    fronds.sort((p, q) => q.back - p.back);
    fronds.forEach(f => {
      const steps = Math.ceil(f.len * 1.3), up = -Math.sin(f.a);
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const x = tx + Math.cos(f.a) * u * f.len, y = ty + Math.sin(f.a) * u * f.len * 0.8 + 0.55 * u * u * f.len;
        const lit = 3.6 + up * 1.4 + Math.cos(f.a) * sun * 0.6 - u * 0.8 - f.back * 1.3;
        put(x, y, k.tone(ramp, lit, Math.round(x), Math.round(y)));
        if (u < 0.12) continue;
        // the leaflets hang off both sides of the midrib
        const dx = Math.cos(f.a), dy = Math.sin(f.a) * 0.8 + 1.1 * u, d = Math.hypot(dx, dy) || 1;
        const ll = Math.max(1, Math.round((1 - u) * 3.2 * sc + 1));
        for (const side of [-1, 1]) for (let j = 1; j <= ll; j++) {
          const px = x - dy / d * side * j * 0.8, py = y + (dx / d * side * 0.8 + 0.6) * j;
          put(px, py, k.tone(ramp, lit - 0.5 - j / ll - (side * sun < 0 ? 0.4 : 0), Math.round(px), Math.round(py)));
        }
      }
    });
    put(tx, ty, ramp[0]); put(tx - 1, ty + 1, ramp[0]); put(tx + 1, ty + 1, ramp[0]);
    if (season === 'Summer' || season === 'Autumn') {     // the dates
      const date = k.hex('#b46a28'), ripe = k.hex('#7e3c1c');
      for (let i = 0; i < 7; i++) put(tx - 2 + (i % 4) + (i > 3 ? 1 : 0), ty + 2 + (i > 3 ? 1 : 0) + (i % 2), i % 3 ? date : ripe);
    }
  }

  // The god's shrine-tent: a pavilion of bleached linen, square and flat-roofed like a little
  // temple, its face crowned with a cornice painted in bands of blue, gold and red over a torus,
  // the doorway open on the dark where the barque was kept, a band in the side's colour along
  // its foot; two flagstaffs before it as before a pylon, their pennants streaming west.
  const LINEN = ['#7a7462', '#9c9682', '#bcb6a0', '#dad4bc', '#f0ead4'];
  const CORNICE = ['#2c4c96', '#d6b248', '#a63428', '#d6b248'];
  const shrineSize = (L, by) => {
    const s = L.S(by), w = Math.round(4.6 * M * s), cx = Math.round(L.rite.x + (L.rite.w || 176) / 2);
    return { s, w, cx, x0: cx - (w >> 1) };
  };
  function shrineSpan(L, by) {
    const z = shrineSize(L, by);
    return [z.x0 - 4, z.x0 + z.w + 4];
  }
  function shrine(r, P, L, by, seed, season, cloth) {
    const k = K(), { s, w, cx, x0 } = shrineSize(L, by), x1 = x0 + w, mid = x0 + (w - 1) / 2;
    const d = Math.max(3, Math.round(3.2 * M * 0.35 * s)), wallH = Math.round(2.4 * M * s), corn = Math.max(3, Math.round(0.75 * M * s));
    const wing = Math.max(3, Math.round(w * 0.3)), sunY = Math.round(wallH * 0.64) + 3;   // the winged sun over the door
    const doorH = Math.round(wallH * 0.64), door = Math.max(2, Math.round(w * 0.13)), foot = Math.max(1, Math.round(0.3 * M * s));
    const Q = Object.assign({}, P, { canvas: LINEN.map(k.hex) }), band = CORNICE.map(k.hex), torus = k.hex('#e8dcb0'), inside = k.hex('#3a1c16');
    kit.shadow(r, cx - kit.sun() * w * 0.28, by - d * 0.2, w * 0.62, d * 0.7 + 1, 0.7);
    kit.raise(r, {
      x0, y0: by - d, x1, y1: by,
      hAt: () => wallH + corn,
      paint(x, y, z, h, kind, lit) {
        let c = k.tex(Q, 'canvas', x, kind ? z : y, kind, lit, x, seed);
        if (!kind) c = k.scale(c, 0.78);                                       // the roof
        else if (y === by - 1) {                                                // the face toward us
          const off = Math.abs(x - mid), stripe = band[((x - x0) >> 1) % band.length];
          if (z >= wallH) c = z === h - 1 ? k.scale(stripe, 0.62) : z === wallH ? k.scale(stripe, 0.8) : stripe;   // the cornice, banded
          else if (z === wallH - 1) c = torus;                                  // the torus under it
          else if (z === sunY && off < 2) c = band[2];                          // the sun's disc …
          else if ((z === sunY && off < wing) || (z === sunY + 1 && off > 1 && off < wing - 1)) c = z === sunY ? band[0] : band[1];   // … and its wings
          else if (z < doorH && off < door) c = inside;                        // the doorway, the dark within
          else if (z < doorH && off < door + 1.2) c = band[2];                 // its red curtains drawn back
          else if (cloth && z >= 1 && z <= foot) c = cloth;                     // a band in the side's colour
        } else if (z >= wallH) c = k.scale(band[(x + z) % band.length], 0.8);
        return k.season(Q, season, c, x, y, z, kind, lit, h);
      },
    });
    const mastH = Math.round(5.8 * M * s), pole = k.hex('#6a4a2a'), white = k.hex('#efe8d6'), red = cloth || k.hex('#b0282a');
    const len = Math.max(4, Math.round(1.7 * M * s));
    [x0 - 3, x1 + 2].forEach((mx, i) => {
      for (let y = by; y > by - mastH; y--) { k.put(r, mx, y, pole); kit.setDepth(r, mx, y, by); }
      for (let j = 0; j < len; j++) {                    // the pennant, streaming west on the wind
        const y = by - mastH + 1 + Math.round(Math.sin(j * 0.7 + i * 2 + seed) * 0.8) + (j > len * 0.6 ? 1 : 0);
        for (let q = 0; q < (j < len * 0.5 ? 2 : 1); q++) {
          k.put(r, mx - 1 - j, y + q, Math.floor(j / 2) % 2 ? white : red);
          kit.setDepth(r, mx - 1 - j, y + q, by);
        }
      }
    });
  }

  // ── Egypt — the camp, the shrine, the palms ─────────────────────────────────
  // The Ptolemaic army's quarters in bleached linen, natural flax and red-ochre canvas,
  // pitched in good order; palms in pairs on either hand of the rite; the shrine-tent in the
  // front row behind it. The watchers are the army's own men (pickFrom); with no roster, the
  // king's phalanx, the machimoi and the archers.
  const SHRINE = kit.castra({
    family: 'hellenistic',
    quarters: [
      LINEN,                                                              // bleached linen
      ['#6a5a3a', '#86744e', '#a28e64', '#bca87c', '#d4c296'],           // natural flax
      ['#5c2e1e', '#7a402a', '#98563a', '#b06e4c', '#c48a64'],           // red-ochre canvas
    ],
    grove(r, P, L, seed, season) {
      const Y = L.Y, rw = L.rite.w || 176;
      [[L.rite.x - 8, Y(118)], [L.rite.x - 24, Y(115)], [L.rite.x + rw + 6, Y(117)], [L.rite.x + rw + 22, Y(114)]]
        .map((p, i) => p.concat(i)).filter(p => L.arid || p[2] % 2 === 0)   // (an oak's crown is broader: one on each hand)
        .sort((a, b) => a[1] - b[1])                                      // the farther first
        .forEach(([x, y, i]) => { if (x > 4) kit.stand(r, P, L, x, y, L.S(y), seed + 40 + i, season); });   // (palms where it is dry; clear of the bank)
    },
    shrine: { span: shrineSpan, paint: shrine },
    crowd: [
      { fid: 'egypt', cls: 'heavy' },
      { fid: 'egypt', cls: 'light' },
      { fid: 'egypt', cls: 'arc' },
    ],
  });

  II.omenCampArt.shrine = SHRINE;
  kit.palm = palm;                                         // (the land's tree where it is dry: omen-camp-art.js tree)
})();

;
// js/omen-camp-parthia.js
// ── Omen camp — Parthia's (F6) ────────────────────────────────────────────────
// docs/features/Implemented/omen-visuals.md §13. A host of horsemen camps in the open: no bank and no
// ditch, round tents of felt pitched loosely, the king's striped pavilion, and the horse lines
// where a Roman camp has its rampart — the horses tethered in a long line running off toward
// the vanishing point. The castra's builder, scale and pieces (omen-camp-art.js `_kit`).
// Visual only: nothing here touches G.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const kit = II.omenCampArt && II.omenCampArt._kit;
  if (!kit) return;
  const K = () => II.battleFortArt.kit;
  const M = 13, F = 0.35;                                  // px a metre where the men stand; depth foreshortening

  // A horse side on, at s px a metre, facing `face`: a body with chest and rump, the neck up to
  // the head (or down, grazing), four legs (the far pair darker), mane, tail, a dark hoof;
  // shapes in metres from the ground under the middle of its body. Coats vary by seed.
  const COATS = [
    ['#2a1a10', '#4a2c18', '#6e4426', '#8e5a32'],          // bay
    ['#3a2412', '#6a3e1c', '#9a5e2a', '#bc7a3a'],          // chestnut
    ['#5a5650', '#8a8680', '#b4b0a8', '#d8d4cc'],          // grey
    ['#2c2420', '#4a3e36', '#6a5e54', '#8c8076'],          // dun
    ['#141010', '#241c18', '#3a302a', '#544840'],          // black
  ];
  const seg = (u, v, a, b, w) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(u - a[0] - t * dx, v - a[1] - t * dy) <= w;
  };
  function horse(r, cx, by, s, face, seed) {
    const k = K(), coat = COATS[Math.floor(k.h2(seed, 3, 7) * COATS.length)].map(k.hex), mane = k.hex('#1a1210');
    const put = (x, y, c) => { k.put(r, x, y, c); kit.setDepth(r, x, y, by); };
    const graze = k.h2(seed, 5, 9) < 0.3, half = 0.5 / s;   // (half a px, in metres: keeps legs a px wide)
    const neck = graze ? [[0.6, 1.3], [1.0, 0.6]] : [[0.6, 1.4], [0.95, 1.9]];
    const head = graze ? [[1.0, 0.6], [1.12, 0.14]] : [[0.95, 1.92], [1.3, 1.62]];
    const body = (u, v) => (u / 0.8) ** 2 + ((v - 1.22) / 0.32) ** 2 <= 1 || (u - 0.55) ** 2 + (v - 1.28) ** 2 <= 0.09 || (u + 0.6) ** 2 + (v - 1.3) ** 2 <= 0.09;
    kit.shadow(r, cx - kit.sun() * 0.3 * s, by, 1.05 * s, Math.max(1, 0.2 * s), 0.7);
    for (let y = Math.floor(by - 2.15 * s); y <= by; y++) for (let x = Math.floor(cx - 1.5 * s); x <= Math.ceil(cx + 1.5 * s); x++) {
      const u = (x + 0.5 - cx) / s * face, v = (by - y + 0.5) / s;
      let c = null;
      if (seg(u, v, [neck[0][0] - 0.06, neck[0][1] + 0.12], [neck[1][0] - 0.06, neck[1][1] + 0.1], 0.05 + half)) c = mane;
      else if (seg(u, v, head[0], head[1], 0.11 + half * 0.5)) c = coat[2];
      else if (seg(u, v, neck[0], neck[1], 0.16)) c = coat[2];
      else if (body(u, v)) c = coat[v > 1.4 ? 3 : v > 1.2 ? 2 : 1];
      else if (seg(u, v, [-0.8, 1.38], [-0.94, 0.55], 0.06 + half)) c = mane;
      else {
        const leg = [0.5, -0.52, 0.36, -0.66].findIndex(lx => Math.abs(u - lx) <= 0.05 + half && v <= 1.05);
        if (leg >= 0) c = v < 0.1 ? mane : coat[leg < 2 ? 1 : 0];
      }
      if (c != null) put(x, y, c);
    }
    if (s >= 9 && !graze) put(Math.round(cx + face * 1.05 * s), Math.round(by - 1.85 * s), mane);   // the eye
  }

  // The horse lines: a horse every 2 m of depth along the east line, the gate left clear for
  // the way out, none nearer than the men (in a short window that line comes to the screen's
  // foot, where a horse would stand three men high); drawn with the tent rows, as the bank is,
  // so nearer things cover farther ones.
  function lineRows(L) {
    if (L._horseRows) return L._horseRows;
    const out = [], nearest = L.Y(130);
    for (let y = nearest, m = 0; y > L.back; y--) {
      m += 1 / (M * F * L.S(y));
      if (m >= 2) { m = 0; if (y < L.gate[0] - 2 || y > L.gate[1] + 2) out.push(y); }
    }
    return (L._horseRows = out);
  }
  const EDGE = {
    side(r, P, L, y0, y1, seed) {
      lineRows(L).filter(y => y >= y0 && y < y1).sort((a, b) => a - b)
        .forEach(y => horse(r, L.WALL(y), y, M * L.S(y), K().h2(y, 2, seed) < 0.75 ? -1 : 1, seed + y * 7));
    },
    back(r, P, L, seed) {                                   // across the back, a line of them side on
      const s = M * L.S(L.back), step = Math.max(6, Math.round(2.6 * s));
      for (let x = Math.round(step / 2); x < L.WALL(L.back) - step; x += step) horse(r, x, L.back, s, (x / step) & 1 ? 1 : -1, seed + x * 3);
    },
  };

  // The king's pavilion: a great round tent striped red and cream, banded in the side's colour
  // at its foot, a gilded finial and the king's banner on a pole above it.
  const RED = ['#4a1410', '#6a1c16', '#8a2a1e', '#a83a28', '#c24e34'];
  const CREAM = ['#7a7060', '#9a907a', '#bab096', '#d8cfb4', '#ece4cc'];
  function pavilion(r, P, L, seed, season, cloth) {
    const k = K(), sp = L.S(L.praetorium.b), rad = 3.1 * M * sp, hgt = Math.round(4.4 * M * sp);
    const stripes = [RED, CREAM].map(ramp => Object.assign({}, P, { canvas: ramp.map(k.hex) }));
    kit.cone(r, P, L.praetorium.x, L.praetorium.b, rad, hgt, seed + 4, season, F, { stripes, trim: cloth });
    const ry = Math.max(2, Math.round(rad * F)), x = Math.round(L.praetorium.x), top = L.praetorium.b - ry - hgt;
    const pole = k.hex('#6a4a2a'), gold = k.hex('#e0b850'), flag = cloth || k.hex('#b0282a');
    const mast = Math.round(1.6 * M * sp), len = Math.max(4, Math.round(1.4 * M * sp));
    for (let y = top; y > top - mast; y--) { k.put(r, x, y, pole); kit.setDepth(r, x, y, L.praetorium.b); }
    k.put(r, x, top - mast, gold); k.put(r, x - 1, top - mast + 1, gold); k.put(r, x + 1, top - mast + 1, gold);
    for (let j = 0; j < len; j++) for (let q = 0; q < Math.max(2, Math.round(len * 0.45)) - (j > len * 0.6 ? 1 : 0); q++) {
      const y = top - mast + 2 + q + Math.round(Math.sin(j * 0.8 + seed) * 0.7);
      k.put(r, x - 1 - j, y, q === 0 ? gold : flag);       // the banner, streaming west, a gilded hem
      kit.setDepth(r, x - 1 - j, y, L.praetorium.b);
    }
  }

  // ── Parthia — the horse lines ───────────────────────────────────────────────
  // Round tents of white, grey and brown felt pitched loosely by clan; the king's pavilion; the
  // horse lines along the east side and across the back. The watchers are the army's own men
  // (its foot, its horse archers if it has no foot); with no roster, its own archers and foot.
  const HORSELINES = kit.castra({
    family: 'punic',
    loose: true,
    cones: true,
    quarters: [
      ['#7c7468', '#9e968a', '#bcb4a6', '#d8d0c0', '#ece6d8'],          // white felt
      ['#4a4842', '#64625a', '#7e7c72', '#98968a', '#b2b0a2'],          // grey felt
      ['#3e2c1e', '#56402c', '#6e563c', '#886e50', '#a28866'],          // brown felt
    ],
    edge: EDGE,
    pavilion,
    crowd: [
      { fid: 'parthia', cls: 'arc' },
      { fid: 'parthia', cls: 'light' },
      { fid: 'parthia', cls: 'heavy' },
    ],
  });

  II.omenCampArt.horselines = HORSELINES;
  kit.horse = horse;                                       // (one tethered horse: omen-3d-parthia.js)
})();

;
// js/omen-camp-pontus.js
// ── Omen camp — Pontus's (F6) ─────────────────────────────────────────────────
// docs/features/Implemented/omen-visuals.md §14. The king's army camps as the Macedonians taught the
// East: the castra's bank, ditch and one scale (omen-camp-art.js `_kit`), its quarters pitched
// in good order in linen, the king's blue wool and undyed wool. The night over it is the rite's
// (the comet, read before dawn: omen-rites-pontus.js).
// Visual only: nothing here touches G.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const kit = II.omenCampArt && II.omenCampArt._kit;
  if (!kit) return;

  // The watchers are the army's own men (pickFrom); with no roster, the bronze shields, the
  // Chalybes and the archers.
  II.omenCampArt.euxine = kit.castra({
    family: 'hellenistic',
    quarters: [
      ['#6e6a5e', '#8e8a7c', '#aeaa9a', '#ccc8b6', '#e6e2d0'],          // linen
      ['#16304e', '#1e4268', '#285684', '#346ca0', '#4a84b8'],          // the king's blue wool
      ['#4a4438', '#625a4a', '#7a725e', '#948a74', '#aea48c'],          // undyed wool
    ],
    crowd: [
      { fid: 'pontic', cls: 'heavy' },
      { fid: 'pontic', cls: 'light' },
      { fid: 'pontic', cls: 'arc' },
    ],
  });
})();

;
// js/omen-camp-walls.js
// ── Omen camp — within the walls (F6) ──────────────────────────────────────────
// docs/features/Implemented/omen-visuals.md §17. Holding your walls against a storm (live defence),
// there is no camp of yours outside: the camp out there is the attacker's. Your people read the
// signs in the town itself, in the square inside the gate: the rite laid out on its paving (or its
// trodden earth), the garrison watching, the general on his horse before the temple; across the
// square a row of the town's houses, the main street running back to the shut gate, the wall and
// its towers flying your colours above the roofs, and over the wall the smoke of the enemy's camp.
// The town is the storm's own (siege-town.js plan and buildings, siege-art.js wall, towers, gate),
// in your people's look and at your walls' level, painted at the camp's one scale (13 px a metre at
// the men, falling to the horizon): the scene the storm then dissolves into is the same town.
// Visual only: nothing here touches G.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const kit = II.omenCampArt && II.omenCampArt._kit;
  if (!kit) return;
  const K = () => II.battleFortArt.kit;
  const CASTRA = II.omenCampArt.castra;
  const M = 13, F = 0.35, PD = 8;                          // the camp's px a metre at the men; the storm's deep
  const STREET = 4.5;                                      // half the main street's width (m)

  // A storm sprite (its foot at (0, 0): ox, oy) into the raster at scale s, its foot at (fx, fy):
  // the nearest pixel, laid over by its alpha (its painted shadow darkens the ground under it), its
  // solid pixels standing on ground row `row` (the distance haze goes by it).
  function stamp(r, sp, fx, fy, s, row) {
    const W = sp.cv.width, H = sp.cv.height, src = sp.cv.getContext('2d').getImageData(0, 0, W, H).data;
    const w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s));
    const X0 = Math.round(fx + sp.ox * s), Y0 = Math.round(fy + sp.oy * s);
    for (let j = 0; j < h; j++) {
      const sy = Math.min(H - 1, Math.floor((j + 0.5) / s)), Y = Y0 + j - r.y0;
      if (Y < 0 || Y >= r.h) continue;
      for (let i = 0; i < w; i++) {
        const sx = Math.min(W - 1, Math.floor((i + 0.5) / s)), o = (sy * W + sx) * 4, a = src[o + 3];
        if (!a) continue;
        const X = X0 + i - r.x0;
        if (X < 0 || X >= r.w) continue;
        const at = Y * r.w + X, d = r.px[at];
        let c = ((255 << 24) | (src[o + 2] << 16) | (src[o + 1] << 8) | src[o]) >>> 0;
        if (a < 250 && d) {
          const f = a / 255;
          c = 0xff000000;
          for (let q = 0; q < 24; q += 8) c |= Math.round(((d >>> q) & 255) * (1 - f) + src[o + (q >> 3)] * f) << q;
          c >>>= 0;
        }
        r.px[at] = c;
        if (a >= 128) kit.setDepth(r, X0 + i, Y0 + j, row);
      }
    }
  }

  // The town's rows, front to back: the square (some 14 m deep behind the rite), the houses across
  // it with the temple among them on the left, the ring road behind them, the wall — its towers over
  // the roofs, its gate at the end of the main street.
  function layout(aw, ah, rite) {
    const L = CASTRA.layout(aw, ah, rite), Y = L.Y, S = L.S;
    const step = (y, m) => Math.round(y - m * M * F * S(y));
    const h0 = step(Y(112), 7), wall = step(h0, 8 + 4);
    L.town = { h0, wall };                              // (settled against the sky in paintGround: settle)
    L.fires = [];
    L.smoke = [];
    return L;
  }

  // The town's plan (the storm's), and where it stands, so that none of it rises over the lower part of
  // the sky the screen shows (L.skyRows): a rite read in the sky (the falling stars) has all over the
  // lowest ~40% to itself (and sets its stars over the roofs: L.skyFloor, omen-rites-pontus.js place);
  // any other keeps the top third open. A thing H m tall at row y reaches H·M·S(y) rows up, S growing with
  // y from the horizon: the taller, the farther back it must stand to stay under. Run before the rite is
  // placed (omen-camp.js build); paintGround settles it itself if not.
  function settle(L, stage) {
    const w = (stage && stage.walls) || {}, fid = w.owner || II.utils.playerKey();
    const plan = L.plan = II.siegeTown.plan(w.town || II.siegeScene.townOf(fid), (w.seed || 7) >>> 0, w.lv || 2);
    const S = L.S, step = (y, m) => Math.round(y - m * M * F * S(y)), span = Math.max(1, L.Y(132) - L.top);
    const rite = stage && stage.campScene && stage.campScene.rite, sky = L.skyRows || 60;
    // (a sky rite's stars, and the tablets hung ~52 screen px under them, must still fit over the roofs)
    const starRoom = sky - Math.ceil(52 / (L.k || 4)) - 5;
    const room = Math.max(3, rite && (rite.night || rite.place) ? Math.min(Math.round(sky * 0.4), starRoom) : Math.round(sky * 0.66));
    const far = H => { const q = H * M / span - 1; return q > 0 ? L.top + Math.floor(room / q) : Infinity; };
    const h0 = Math.min(step(L.Y(112), 7), far(10.5));             // (the temple, the tallest house)
    L.town = { h0, wall: Math.min(step(h0, 12), far(plan.THm + 1), h0 - 3) };
    L.skyFloor = room;
  }

  // The square's furniture, the town's own forum pieces (siege-town.js forumProps) — the market stalls
  // under their awnings, the trough, a flat-roofed town's palms — and a cart, set out in the open ground
  // between the garrison and the houses, so the square is a square and not a floor: the stalls along
  // its right and two on its left, the trough and the cart by the right, the palms at its corners; in a
  // Gallic market the oak behind the left of the rite.
  function furnish(r, L, plan, seed, P, season) {
    const props = II.siegeTown.forumProps(plan, c => c).map(p => p.sp);
    const by = h => props.filter(sp => sp.cv.height === h);
    const stalls = by(70), centre = props.filter(sp => sp.cv.height === 130 || sp.cv.height === 140)[0], trough = by(50)[0], palms = by(120);
    const near = L.Y(115), sn = L.S(near), h0 = L.town.h0;
    const put = (sp, x, y, s) => stamp(r, sp, x, y, s, y);
    // the first row in front of the houses where a thing `top` px tall (at full scale) stands wholly below
    // their footing on the screen: nothing of the market rises over a house front
    // (as far forward as the row behind the garrison: the men stand in front of a stall, never a stall over a house)
    const front = L.Y(126);
    const clearRow = top => { for (let y = h0 + 2; y <= front; y++) if (y - top * L.S(y) >= h0 + 1) return y; return null; };
    const mid = clearRow(stalls.length ? stalls[0].top + 2 : 40) || Math.round((h0 * 0.45 + L.Y(113) * 0.55)), sm = L.S(mid);
    palms.forEach((sp, i) => put(sp, i ? L.w - 30 * sm : 10, mid - 2, sm));
    let xEnd = Math.round(L.w * 0.66);                    // (where the right-hand row of stalls ends)
    if (clearRow(stalls.length ? stalls[0].top + 2 : 40)) {
      for (let i = 0; i < stalls.length && xEnd < L.w - 40 * sm; i++, xEnd += Math.round(40 * sm) + 3) put(stalls[i], xEnd, mid, sm);
      for (let i = 0; i < 2 && stalls.length > 4; i++) put(stalls[stalls.length - 1 - i], Math.round(L.w * 0.03) + i * (Math.round(40 * sm) + 3), mid, sm);
    }
    // the cart at the end of that row, clear of the stalls, if there is room on the screen for it
    const T = II.siegeTown.kit, cart = T.sprite(60, 30, g => T.cart(g, 2, 0, c => c));
    if (xEnd + 62 * sm < L.w) put(cart, xEnd + 2, mid, sm);
    // (a Gallic market's oak: the camps' own, not the storm's little one)
    if (centre && centre.cv.height === 140 && II.omenCampArt._kit.tree) II.omenCampArt._kit.tree(r, P, L, Math.round(L.general.x + 90), mid + 2, sm, seed + 5, season);
    // (the storm's statue reads as a green post at this size: left out)
    if (trough) put(trough, Math.round(L.w * 0.9), near, sn);
  }

  // x on the screen of a place `xm` metres across from the main street, at row y.
  const across = (L, xm, y) => L.vp + xm * M * L.S(y);

  // The square and the streets: the town's paving in flags laid on the ground plane (smaller with
  // distance, the joints dropped where a flag would be under a few px), or the trodden earth of a
  // Gallic oppidum; snow lying in winter.
  function paintStreets(r, L, P, C, season, seed) {
    const k = K(), T = II.siegeTown.kit, dirt = C.style === 'gal' || C.style === 'est';
    const ramp = (dirt ? T.ramp(C.fam, 'yard') : T.ramp(C.fam, 'road')).map(k.hex);
    const winter = season === 'Winter';
    for (let y = L.town.wall - 2; y < L.h; y++) {
      const sc = L.S(y), deep = M * F * sc, wide = M * sc;
      for (let x = 0; x < L.w; x++) {
        const [u, D] = L.gp(x, y);
        let v = 2.2 + (k.vn(u * 8, D * 8, 16, seed + 91) - 0.5) * 1.1;
        if (!dirt && deep * 1.3 >= 4) {                     // the flags: courses 1.3 m deep (foreshortened near square), stones 0.9 m, staggered
          const row = Math.floor(D / 1.3), fu = (u + (row & 1) * 0.45 + k.h2(row, 3, seed) * 0.3) / 0.9;
          if ((D / 1.3 - row) * 1.3 * deep < 1 || (fu - Math.floor(fu)) * 0.9 * wide < 1) v -= 0.8;
          else v += (k.h2(Math.floor(fu), row, seed + 5) - 0.5) * 0.8;
        }
        let c = k.tone(ramp, v, x, y);
        // (swept: the snow lies in patches between the trodden ways, as the camps' drifts do, edges dithered)
        const sn = winter ? k.vn(x, y * 2, 12, seed + 97) * 0.8 + k.h2(x >> 1, y >> 1, 42) * 0.2 : 1;
        if (sn < 0.3 || (sn < 0.38 && k.dith(x, y, (0.38 - sn) / 0.08))) c = k.tone(P.snow, 2.4 + (k.vn(x, y, 7, seed) - 0.5), x, y);
        k.put(r, x, y, c);
      }
    }
  }

  // A row of the town's houses at row y, from the left edge to the right, the main street left
  // open: its people's buildings for the quarter by the gate, each lot as the storm would lay it.
  function houses(r, L, S, y, seed, snowK, kinds, kept) {
    const T = II.siegeTown, s = L.S(y), lots = window.SIEGE_LOTS, rnd = T.kit.rng(seed);
    const xm0 = (0 - L.vp) / (M * s) - 4, xm1 = (L.w - L.vp) / (M * s) + 4;
    const id = c => c;
    const put = (xm, w) => {
      const type = kinds[Math.floor(rnd() * kinds.length)], lot = lots[type] || [8, 12, 7, 9];
      const lw = Math.min(w, lot[0] + rnd() * (lot[1] - lot[0])), dep = (lot[2] + rnd() * (lot[3] - lot[2])) * (M * F) / PD;
      const x0 = across(L, xm, y), x1 = across(L, xm + lw, y);
      if (kept && x1 > kept[0] && x0 < kept[1]) return lw;            // (the temple's place)
      const sp = II.siegeTown.BLD[type]({ w: lw, dep, r: rnd(), x: xm, d: 10, dist: 'gate' }, S.C, id);
      if (snowK) II.siegeArt.snowRoof(sp, snowK);
      stamp(r, sp, across(L, xm, y), y, s, y);
      return lw;
    };
    // outward from the street on each side, so the street's edges are the houses' own
    for (let xm = STREET; xm < xm1;) xm += put(xm, 30) + (rnd() < 0.3 ? 1 + rnd() * 2 : 0.4);
    const left = [];
    for (let xm = -STREET; xm > xm0;) { const w = 7 + rnd() * 8; left.push(xm - w); xm -= w + (rnd() < 0.3 ? 1 + rnd() * 2 : 0.4); }
    left.forEach((xm, i) => put(xm, (i ? left[i - 1] : -STREET) - xm));
  }

  function paintGround(r, L, P, season, seed, side, town, enemy, stage) {
    const k = K(), w = (stage && stage.walls) || {};
    const fid = w.owner || II.utils.playerKey();
    if (!L.plan) settle(L, stage);
    L.arid = !!(stage && stage.arid) || !!P.desert;                // (the land's trees: omen-camp-art.js tree)
    const S = L.plan, C = S.C, A = II.siegeArt;
    const snowK = season === 'Winter' && C.style !== 'egy' && C.style !== 'est' ? 0.7 : 0;
    CASTRA.paintBare(r, L, P, season, seed);
    paintStreets(r, L, P, C, season, seed);
    const D = window.SIEGE_DISTRICTS[C.style] || window.SIEGE_DISTRICTS.med;
    // (the low buildings by the gate: a warehouse or a block of flats would stand over the wall)
    const LOW = ['house', 'shops', 'tavern', 'stable', 'smithy', 'potter', 'mudhouse', 'round', 'longhouse', 'granary', 'dovecote', 'domehouse', 'tannery'];
    const kinds = D.gate.concat(D.res).map(p => p[0]).filter(t => II.siegeTown.BLD[t] && LOW.indexOf(t) >= 0);
    // the wall across the back, its towers every 37 m, the gate at the main street's end, shut
    const wy = L.town.wall, ws = L.S(wy);
    const wallPx = Math.ceil((L.w + 80) / ws);                    // (edge to edge of the screen)
    stamp(r, A.wallPiece(S, wallPx), -40, wy, ws, wy);
    const tp = A.towerPiece(S, fid);
    if (snowK) A.snowRoof(tp, snowK);
    S.towers.forEach(tx => stamp(r, tp, across(L, tx - S.TWm / 2, wy), wy, ws, wy));
    stamp(r, A.gatePiece(S, false), across(L, -S.GWm / 2, wy), wy, ws, wy);
    // the smoke of the enemy's camp over the wall, where the wall is the skyline
    const top = Math.round(wy - (S.WHm + 1) * M * ws), d = r.depth;
    const free = x => { for (let y = top - 26; y <= top + 2; y++) for (let i = -22; i <= 2; i++) { const X = x + i; if (y >= 0 && X >= 0 && X < r.w && d[y * r.w + X] > (y < top ? -1 : wy)) return false; } return true; };
    // the houses across the square, the temple among them behind the general
    const h0 = L.town.h0, s0 = L.S(h0), gal = C.style === 'gal', tw = gal ? 12 : 10;
    const tx = Math.max(Math.round(tw * M * s0 / 2) - 6, L.general.x + 6), kept = [tx - tw * M * s0 / 2 - 2, tx + tw * M * s0 / 2 + 2];
    houses(r, L, S, h0, seed * 31 + 11, snowK, kinds, kept);
    furnish(r, L, S, seed, P, season);
    for (let n = 0, x = Math.round(L.w * 0.12); x < L.w * 0.95 && L.smoke.length < 3; x += Math.round(L.w * 0.11), n++) {
      const xx = x + Math.round((k.h2(n, 5, seed) - 0.5) * 30);
      if (free(xx) && L.smoke.every(([sx]) => Math.abs(sx - xx) > L.w * 0.18)) L.smoke.push([xx, top - 2]);
    }
    const sp = II.siegeTown.BLD[gal ? 'bigRound' : 'shrine']({ w: tw, dep: 4 * (M * F) / PD, r: 0.3, x: 0, d: 30, dist: 'civic' }, C, c => c);
    if (snowK) A.snowRoof(sp, snowK);
    stamp(r, sp, tx - tw * M * s0 / 2, h0, s0, h0);
  }

  // The garrison and the general as the camp has them; over the wall, the enemy's smoke drifting west.
  function people(L, st, t) {
    const out = CASTRA.people(L, st, t);
    L.smoke.forEach(([sx, sy], j) => {
      for (let i = 0; i < 12; i++) {
        const q = ((i + t * 0.0009 + j * 0.41) % 12) / 12, wd = 2 + Math.round(q * 4);
        out.live.push([sx - Math.round(q * 18) - (wd >> 1), Math.round(sy - q * 40), wd, 2 + Math.round(q * 2), [96, 90, 84], 0.62 * (1 - q)]);
      }
    });
    return out;
  }

  II.omenCampArt.walls = {
    get family() { return II.battleFort.family(II.utils.playerKey()); },
    horizon: 0.27,                                         // (the storm's camera looks down from high: a sky for the rite — omen-camp.js build)
    layout, settle, paintGround, people,
    // the square paved (no worn earth under the rite), but in a Gallic or a Parthian town
    paved: stage => { const t = window.SIEGE_TOWN_LOOKS[(stage && stage.walls && stage.walls.town) || 'roman']; return !t || (t.style !== 'gal' && t.style !== 'est'); },
  };
})();

;
// js/omen-3d-stage.js
// ── The omens in 3D: a camp and its ground (docs/features/Implemented/omens-3d.md) ───────
// What every people's camp is made and drawn with, in the 3D battle's own field (battle-rts-3d.js): the mesher and its
// materials, the pieces a camp is set out from (tents, the bank, towers, stores), the trodden ground from above with its
// shadows, the men's pictures, and the drawing — `solids` what stands still, `moving` the men, the fires, the smoke.
// Places are (u, w): u px to the right of the rite as its camera sees it, w px toward the enemy; 13 px a metre, a man
// about 29 px. More pieces: omen-3d-things.js; a people's own camp and rite: omen-3d-<people>.js; the sea's places:
// omen-3d-sea.js; the scene: omen-3d.js. II.omen3d.stage.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const terrain = () => II.rts.terrain;
  const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
  const hash = n => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };

  // ── What it is made of ─────────────────────────────────────────────────────
  const MAT = { canvas: 0, turf: 1, stake: 2, dark: 3, red: 4, gold: 5, wicker: 6, earth: 7, stone: 8, rope: 9, grain: 10, leather: 11, jar: 12, cloth2: 13, cloth3: 14, bronze: 15, marble: 16, lamp: 17, planks: 18, hull: 19, trim: 20, felt: 21, stripe: 22, sand: 23, paving: 24, moss: 25, blood: 26 }, NM = 27;
  const HEX = {
    canvas: ['#5a4c34', '#76664a', '#928260', '#ad9e7a', '#c8ba96'], turf: null, stake: ['#33261a', '#4a3826', '#5f4a32', '#775f42', '#8f7654'],
    dark: ['#120e0a', '#18120c', '#1e1610', '#241a12', '#2a2016'], red: ['#5c140e', '#7a1c12', '#9a2618', '#b43220', '#c8452e'],
    gold: ['#6a4a16', '#8f6a22', '#b48a30', '#d4aa48', '#ecca74'], wicker: ['#4c3018', '#684424', '#865c32', '#a27442', '#bc9058'],
    earth: ['#4a3a28', '#5e4b34', '#735d42', '#887052', '#9c8464'], stone: ['#4e4a44', '#66625a', '#807a70', '#9a9488', '#b2aca0'],
    rope: ['#4a3f2c', '#5c4f38', '#6e6046', '#807154', '#928364'], grain: ['#8c662c', '#ac8238', '#d4a642', '#e8c060', '#f4d276'],
    jar: ['#6a3218', '#8a4522', '#a8592e', '#c0703e', '#d48a54'],
    cloth2: ['#14304e', '#1d4570', '#285c90', '#3674ac', '#528cbe'], cloth3: ['#4a4438', '#625a4a', '#7a725e', '#948a74', '#aea48c'],
    bronze: ['#4e3212', '#74501e', '#9c7030', '#c49448', '#e4be74'], marble: ['#6a6258', '#8a8276', '#aaa294', '#c4bcac', '#dcd6c8'], lamp: ['#120e0a', '#18120c', '#1e1610', '#241a12', '#2a2016'],
    leather: ['#3e2a18', '#543a22', '#6b4b2c', '#836038', '#9a7446'],
    planks: ['#4a3826', '#665036', '#826a48', '#9c845c', '#b49c72'], hull: ['#2a1a0e', '#3c2614', '#54381e', '#6e4c2a', '#8a6238'], trim: ['#5c3c1c', '#7a542a', '#98703a', '#b48c4e', '#cca868'],
    felt: ['#6a6254', '#8a8272', '#aaa290', '#c6beac', '#ded6c4'], stripe: ['#4a1410', '#6a1c16', '#8a2a1e', '#a83a28', '#c24e34'], sand: ['#8a7650', '#a48e64', '#bca67a', '#d2be92', '#e4d4ac'],
    paving: ['#6e6454', '#887c68', '#a2967e', '#bab096', '#d0c6ae'], moss: ['#3c4434', '#545c48', '#70766a', '#8e9286', '#aaaca0'], blood: ['#4a0c0a', '#5e100c', '#761410', '#921e16', '#a4241a'],
  };
  // Five tones of one colour (a people's own, a ship's), dark to light.
  const tones = h => [0.5, 0.72, 0.92, 1.08, 1.26].map(k => '#' + [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join(''));
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const VS = `#version 300 es
in vec3 aP; in vec3 aN; in vec2 aUv; in vec2 aM; uniform mat4 uVP; uniform vec4 uMv; uniform vec2 uMt;
out vec3 vW; out vec3 vN; out vec2 vUv; out float vV; flat out int vM;
// (uMv.w: a thing that moves, made about its own middle — tipped by uMt.y along itself, turned by uMt.x, put at uMv.xyz)
vec3 put(vec3 p) { float ct = cos(uMt.y), st = sin(uMt.y), c = cos(uMt.x), s = sin(uMt.x), a = p.z * ct - p.y * st, y = p.z * st + p.y * ct; return vec3(a * s + p.x * c, y, a * c - p.x * s); }
void main() { vW = uMv.w > 0.5 ? put(aP) + uMv.xyz : aP; vN = uMv.w > 0.5 ? put(aN) : aN; vUv = aUv; vV = aM.y; vM = int(aM.x + 0.5); gl_Position = uVP * vec4(vW, 1.0); }`;
  const FS = `#version 300 es
precision highp float; precision highp int;
in vec3 vW; in vec3 vN; in vec2 vUv; in float vV; flat in int vM; out vec4 o;
uniform vec3 uEye, uHaze, uSun, uLight, uR[135]; uniform vec4 uF[12]; uniform vec3 uFc; uniform int uNF; uniform float uNight; uniform vec4 uHz; uniform float uHzK;
float h2(ivec2 q, int s) { uint h = uint(q.x + 1048576) * 374761393u + uint(q.y + 1048576) * 668265263u + uint(s) * 1274126177u; h = (h ^ (h >> 13u)) * 1103515245u; return float(h ^ (h >> 16u)) / 4294967296.0; }
float vn(vec2 p, int s) { vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f); ivec2 q = ivec2(i); return mix(mix(h2(q, s), h2(q + ivec2(1, 0), s), u.x), mix(h2(q + ivec2(0, 1), s), h2(q + ivec2(1, 1), s), u.x), u.y); }
vec3 ramp(int m, float v) { v = clamp(v, 0.0, 3.999); int i = int(v); return mix(uR[m * 5 + i], uR[m * 5 + i + 1], fract(v)); }
void main() {
  float fw = max(fwidth(vUv.x), fwidth(vUv.y)), L = exp2(max(0.0, floor(log2(max(fw * 0.75, 1e-4)) + 0.5)));
  vec2 cell = floor(vUv / L), p = (cell + 0.5) * L; ivec2 q = ivec2(cell);
  int sd = int(vV * 97.0 + 50.0); float n = h2(q, 15 + sd) - 0.5, v = 1.8 + vV;
  if (vM == 0 || vM == 13 || vM == 14 || vM == 21 || vM == 22) {                                   // hides sewn in strips, folds falling from the ridge
    v += (vn(p / vec2(6.0, 30.0), sd) - 0.5) * 1.5 + (vn(p / vec2(15.0, 11.0), sd + 3) - 0.5) * 0.9 + n * 0.25;
    if (L < 2.0 && mod(p.x + 400.0, 13.0) < 1.0) v -= 0.9; else if (L < 2.0 && mod(p.x + 400.0, 13.0) < 2.0) v += 0.35;
  } else if (vM == 1) v += (vn(p / 7.0, sd) - 0.5) * 1.8 + n * 1.0;
  else if (vM == 2 || vM == 11) v += (vn(p / vec2(2.0, 14.0), sd) - 0.5) * 1.6 + n * 0.5;
  else if (vM == 6) v += mod(cell.x + cell.y, 2.0) < 1.0 ? 0.6 : -0.6;
  else if (vM == 18) {                                                     // a deck's planks, along the ship, butted here and there
    float row = floor(p.x / 6.0), at = p.y + h2(ivec2(int(row), 3), 7) * 96.0; v += (h2(ivec2(int(row), int(floor(at / 96.0))), 5) - 0.5) * 1.5 + (vn(vec2(p.x / 1.5, p.y / 17.0), 61) - 0.5) * 1.1;
    if (L < 2.5) { if (mod(p.x, 6.0) < 1.0) v -= 1.3; if (mod(at, 96.0) < 1.0) v -= 1.1; }
  } else if (vM == 24) { float row = floor(p.x / 15.0), at = p.y + mod(row, 2.0) * 13.0; v += (h2(ivec2(int(row), int(floor(at / 26.0))), 5) - 0.5) * 1.3 + n * 0.5; if (L < 2.5 && (mod(p.x, 15.0) < 1.0 || mod(at, 26.0) < 1.0)) v -= 1.2; }
  else if (vM == 23) { vec2 s = (floor(vW.xz / L) + 0.5) * L; v += (vn(s / 74.0, 31) - 0.5) * 1.5 + (vn(s / vec2(9.0, 30.0), 32) - 0.5) * 0.9 + (h2(ivec2(floor(vW.xz / L)), 33) - 0.5) * 0.7; }   // (by its place: a beach of many faces is one)
  else if (vM == 25) v += (vn(p / vec2(5.0, 9.0), sd) - 0.5) * 2.2 + n * 0.8;
  else if (vM == 4) v += (vn(p / vec2(4.0, 16.0), sd) - 0.5) * 1.3;
  else v += n * 1.3;
  vec3 N = normalize(vN), c = ramp(vM, v);
  float lit = clamp(dot(N, uSun) * 0.66 + 0.4 + N.y * 0.1, 0.0, 1.0);
  if (vM != 3) c *= 0.5 + 0.64 * lit;
  float D = distance(vW, uEye), f = min(1.0, (1.0 - exp(-max(0.0, D - uHz.x) / uHz.y)) / uHz.w) * uHzK;
  // (at night: the fires' light, by how far off each is and how the face is turned to it; a lamp behind a door)
  vec3 li = uLight;
  for (int i = 0; i < uNF; i++) { vec3 e = uF[i].xyz - vW; float d = length(e), a = max(0.0, 1.0 - d / uF[i].w); if (a > 0.0) li += uFc * a * a * (0.3 + 0.7 * max(0.0, dot(N, e / d))); }
  c *= li * min(1.0, 1.25 / max(li.r, max(li.g, li.b))); if (vM == 17) c += vec3(0.86, 0.5, 0.2) * uNight * (0.8 - 0.35 * clamp(vUv.y / 26.0, 0.0, 1.0));
  o = vec4(mix(c, uHaze, f), 1.0);
}`;
  const ATTR = [['aP', 3, 0], ['aN', 3, 3], ['aUv', 2, 6], ['aM', 2, 8]], NF = 10;
  // The trodden ground: a picture of the camp from above (a px a world px), its shadows and all, laid on the field's own.
  const GVS = `#version 300 es
in vec3 aP; in vec2 aUv; uniform mat4 uVP; out vec2 vUv; out vec3 vW; void main() { vUv = aUv; vW = aP; gl_Position = uVP * vec4(aP, 1.0); }`;
  const GFS = `#version 300 es
precision highp float; in vec2 vUv; in vec3 vW; uniform sampler2D uT; uniform vec3 uLight, uHaze, uEye; uniform vec4 uHz; uniform float uHzK; out vec4 o;
void main() { vec2 sz = vec2(textureSize(uT, 0)), px = vUv * sz, w = fwidth(px); float L = exp2(max(0.0, floor(log2(max(mix(min(w.x, w.y), max(w.x, w.y), 0.6) * 0.8, 1e-4)) + 0.5))); vec4 t = textureLod(uT, (floor(px / L) + 0.5) * L / sz, log2(L)); if (t.a < 0.01) discard; float D = distance(vW, uEye), f = min(1.0, (1.0 - exp(-max(0.0, D - uHz.x) / uHz.y)) / uHz.w) * uHzK; o = vec4(mix(t.rgb / t.a * uLight, uHaze, f), t.a); }`;
  // The fires' light on the ground, over all that is laid there: how much brighter it makes it (laid on twice: what is there × (1 + s), so s the root).
  const LFS = `#version 300 es
precision highp float; in vec2 vUv; in vec3 vW; uniform vec4 uF[12]; uniform vec3 uFc, uLight; uniform int uNF; out vec4 o;
void main() { float s = 0.0; for (int i = 0; i < uNF; i++) { vec3 e = uF[i].xyz - vW; float d = length(e), a = max(0.0, 1.0 - d / uF[i].w); s += a * a * (0.35 + 0.65 * e.y / d); } if (s < 0.004) discard; vec3 l = uLight + uFc * s; l *= min(1.0, 1.15 / max(l.r, max(l.g, l.b))); o = vec4(sqrt(max(vec3(1.0), l / uLight)) - 1.0, 0.0); }`;
  // A man's shadow on the ground: a soft oval.
  const BVS = `#version 300 es
in vec3 aP; in vec2 aQ; in float aA; uniform mat4 uVP; out vec2 vQ; out float vA; void main() { vQ = aQ; vA = aA; gl_Position = uVP * vec4(aP, 1.0); }`;
  const BFS = `#version 300 es
precision highp float; in vec2 vQ; in float vA; out vec4 o; void main() { float d = length(vQ); if (d > 1.0) discard; o = vec4(0.05, 0.04, 0.02, vA * (1.0 - smoothstep(0.55, 1.0, d))); }`;

  // Smoke: rounds facing the eye, thin and blended.
  const SFS = `#version 300 es
precision highp float; in vec2 vQ; in float vA; uniform vec3 uLight; out vec4 o; void main() { vec2 q = (floor(vQ * 6.0) + 0.5) / 6.0; float d = length(q), t = floor(vA * 0.5 + 0.01), a = vA - t * 2.0; if (d > 1.0) discard;
  vec3 lo = t < 0.5 ? vec3(0.66, 0.63, 0.58) : t < 1.5 ? vec3(0.86, 0.85, 0.82) : vec3(0.2, 0.17, 0.16), hi = t < 0.5 ? vec3(0.8, 0.78, 0.73) : t < 1.5 ? vec3(1.0, 0.99, 0.96) : vec3(0.32, 0.28, 0.26);
  o = vec4(mix(lo, hi, q.y * 0.5 + 0.5) * uLight, a * (1.0 - 0.6 * smoothstep(0.3, 1.0, d))); }`;

  const PROGS = [[VS, FS], [GVS, GFS], [BVS, BFS], [BVS, SFS], [GVS, LFS]];

  // ── The builder ────────────────────────────────────────────────────────────
  function mesher(C) {
    const v = [], shapes = [];                       // (shapes: the triangles that throw a shadow, in (u, w, up))
    let mat = 0, vary = 0, cast = true;
    const P = (u, y, w) => { const [x, z] = C.at(u, w); return [x, y, z]; };
    const N3 = (a, b, c) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
    // a flat face, turned away from o (o null: as its corners run); its picture's px laid along it from its first corner
    const face = (o, m, ...p) => {
      let n = N3(p[0], p[1], p[2]);
      if (o && n[0] * (p[0][0] - o[0]) + n[1] * (p[0][1] - o[1]) + n[2] * (p[0][2] - o[2]) < 0) { n = [-n[0], -n[1], -n[2]]; }
      let t = Math.abs(n[1]) > 0.98 ? [1, 0, 0] : [n[2], 0, -n[0]]; const tl = Math.hypot(...t); t = t.map(q => q / tl);
      const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
      const uv = q => { const d = [q[0] - p[0][0], q[1] - p[0][1], q[2] - p[0][2]]; return [d[0] * t[0] + d[1] * t[1] + d[2] * t[2], d[0] * b[0] + d[1] * b[1] + d[2] * b[2]]; };
      for (let i = 1; i < p.length - 1; i++) [p[0], p[i], p[i + 1]].forEach(q => { const e = uv(q); v.push(q[0], q[1], q[2], n[0], n[1], n[2], e[0], e[1], m == null ? mat : m, vary); });
      if (cast) shapes.push(p);
    };
    const block = (M, x0, x1, y0, y1, z0, z1, m, top) => {
      const t = top == null ? 1 : top, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, k = (a, c) => c + (a - c) * t, o = M(cx, (y0 + y1) / 2, cz);
      const q = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], lo = q.map(e => M(e[0], y0, e[1])), hi = q.map(e => M(k(e[0], cx), y1, k(e[1], cz)));
      for (let i = 0; i < 4; i++) face(o, m, lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]);
      face(o, m, ...hi);
    };
    // a pole from a to b, r thick: three sides
    const pole = (a, b, r, m) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, s = Math.abs(d[1] / l) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let e = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]], el = Math.hypot(...e); e = e.map(q => q / el * r);
      const f = [(d[1] * e[2] - d[2] * e[1]) / l, (d[2] * e[0] - d[0] * e[2]) / l, (d[0] * e[1] - d[1] * e[0]) / l];
      const c = [0, 1, 2].map(i => { const w = i / 3 * Math.PI * 2, x = Math.cos(w), y = Math.sin(w); return [e[0] * x + f[0] * y, e[1] * x + f[1] * y, e[2] * x + f[2] * y]; });
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], add = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
      for (let i = 0; i < 3; i++) face(mid, m, add(a, c[i]), add(a, c[(i + 1) % 3]), add(b, c[(i + 1) % 3]), add(b, c[i]));
    };
    const cone = (u, w, y, r, h, n, m) => { const o = P(u, y + h * 0.3, w), ap = P(u, y + h, w); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; face(o, m, P(u + Math.cos(a) * r, y, w + Math.sin(a) * r), P(u + Math.cos(b) * r, y, w + Math.sin(b) * r), ap); } };
    // a frame of its own: (along, up, across) turned rr about (u, w), standing on the ground there
    const local = (u, w, rr, y0) => { const c = Math.cos(rr), s = Math.sin(rr), y = y0 == null ? C.h(u, w) : y0; return (a, up, b) => P(u + a * c - b * s, y + up, w + a * s + b * c); };
    return { v, shapes, P, face, block, pole, cone, local, set: (m, k) => { mat = m; vary = k || 0; }, casts: b => { cast = b; } };
  }

  // A tent (papilio), its ridge along its own first way, its door at that way's near end; o: { w, d, ridge, eave, trim }.
  function tent(K, u, w, rr, o, k) {
    const M = K.local(u, w, rr), hw = o.w / 2, hd = o.d / 2, e = o.eave || 0, top = e + o.ridge, over = o.eave ? 3 : 0, mid = M(0, top * 0.4, 0), sag = o.eave ? 2.2 : 1.4;
    const cloth = o.cloth == null ? MAT.canvas : o.cloth;
    K.set(cloth, (hash(k * 31 + 7) - 0.5) * 0.7);
    if (e) { [-1, 1].forEach(s => K.face(mid, null, M(-hd, -4, s * hw), M(hd, -4, s * hw), M(hd, e, s * hw), M(-hd, e, s * hw))); }
    // the roof's two slopes, the ridge sagging between its poles
    const n = 4, ry = i => top - sag * Math.sin(i / n * Math.PI), ax = i => lerp(-hd - over, hd + over, i / n);
    [-1, 1].forEach(s => { for (let i = 0; i < n; i++) K.face(mid, null, M(ax(i), e ? e - 2 : -3, s * (hw + over)), M(ax(i + 1), e ? e - 2 : -3, s * (hw + over)), M(ax(i + 1), ry(i + 1), 0), M(ax(i), ry(i), 0)); });
    // its back, and its front with the door open: the dark within, the flaps folded back
    K.face(mid, null, ...(e ? [M(hd, -4, -hw), M(hd, -4, hw), M(hd, e, hw), M(hd, top, 0), M(hd, e, -hw)] : [M(hd, -3, -hw), M(hd, -3, hw), M(hd, top, 0)]));
    const dt = o.eave ? e + o.ridge * 0.35 : top * 0.8, dw = o.eave ? 9 : hw * 0.42;
    K.face(mid, null, ...(e ? [M(-hd, -4, -hw), M(-hd, -4, hw), M(-hd, e, hw), M(-hd, top, 0), M(-hd, e, -hw)] : [M(-hd, -3, -hw), M(-hd, -3, hw), M(-hd, top, 0)]));
    K.casts(false);
    K.face(mid, MAT.dark, M(-hd - 0.5, -2, -dw), M(-hd - 0.5, -2, dw), M(-hd - 0.5, dt, o.eave ? dw * 0.7 : 0.5), M(-hd - 0.5, dt, o.eave ? -dw * 0.7 : -0.5));
    K.set(cloth, 0.8);
    [-1, 1].forEach(s => { K.face(mid, null, M(-hd - 0.8, -2, s * dw), M(-hd - 5, -2, s * (dw + 5)), M(-hd - 0.8, dt, s * (o.eave ? dw * 0.7 : 0.6))); });
    if (o.trim) { [-1, 1].forEach(s => K.face(mid, MAT.red, M(-hd - 3.2, e - 5, s * (hw + 3.4)), M(hd + 3.2, e - 5, s * (hw + 3.4)), M(hd + 3.2, e - 1, s * (hw + 3.2)), M(-hd - 3.2, e - 1, s * (hw + 3.2))));
      K.face(mid, MAT.red, M(-hd - 0.7, e - 5, -hw - 0.5), M(-hd - 0.7, e - 5, hw + 0.5), M(-hd - 0.7, e - 1, hw + 0.5), M(-hd - 0.7, e - 1, -hw - 0.5)); }
    // its poles' ends, its ropes to their pegs
    [-1, 1].forEach(s => K.pole(M(s * (hd + 0.5), top - 4, 0), M(s * (hd + 0.5), top + 3, 0), 0.8, MAT.stake));
    const rp = o.eave ? 15 : 9;
    [-1, 1].forEach(s => { for (let i = 0; i < 3; i++) { const a = lerp(-hd + 2, hd - 2, i / 2), y = e ? e - 1 : top * 0.42, b = e ? hw + 3 : hw * 0.58; K.pole(M(a, y, s * b), M(a, 0.5, s * (hw + rp)), 0.35, MAT.rope); K.pole(M(a, -1, s * (hw + rp)), M(a, 2.5, s * (hw + rp + 0.8)), 0.6, MAT.stake); } });
    K.pole(M(-hd, top + 1, 0), M(-hd - rp - 4, 0.5, 0), 0.35, MAT.rope);
    K.casts(true);
  }

  // Where every camp's bank and gate stand (u, w); the general, his standard-bearer.
  const GATE = 44, FRONT = 392, SIDE = 500, REAR = -340;
  const GEN = [-108, 26], SIGN = [-136, 44];
  const TOWER = [70, 364, 46];                    // (each side of the gate, behind the bank: u, w, its floor's height)
  const band = (v, a, b, s) => smooth((v - a) / s) * smooth((b - v) / s);

  // The pieces a camp is set out from.
  function parts(K, C) {
    const vex = (u, w, h, cloth, mark) => {
      const y = C.h(u, w), P = K.P, back = 2.9;           // (back: the pole behind the cloth, so a mark on it is seen whole)
      K.pole(P(u, y - 3, w + back), P(u, y + h, w + back), 0.9, MAT.stake); K.pole(P(u - 9, y + h - 5.6, w + 0.5), P(u + 9, y + h - 5.6, w + 0.5), 0.6, MAT.stake); K.pole(P(u, y + h - 5.6, w + 0.5), P(u, y + h - 5.6, w + back), 0.6, MAT.stake);
      K.set(cloth || MAT.red, 0.2);
      const fold = i => Math.sin(i * 1.3) * (mark ? 0.8 : 1.6), c = i => P(u - 8 + i * 4, 0, w + fold(i));   // (its folds shallower under a mark)
      const lie = x => { const q = clamp((x + 8) / 4, 0, 3.999), i = Math.floor(q); return lerp(fold(i), fold(i + 1), q - i); };
      for (let i = 0; i < 4; i++) { const a = c(i), b = c(i + 1), t = y + h - 6; K.face(null, null, [a[0], t - 17, a[2]], [b[0], t - 17, b[2]], [b[0], t, b[2]], [a[0], t, a[2]]);
        K.face(null, MAT.gold, [a[0] - 0.4, t - 19, a[2]], [b[0] - 0.4, t - 19, b[2]], [b[0] - 0.4, t - 17, b[2]], [a[0] - 0.4, t - 17, a[2]]); }
      if (mark) mark((x, up) => P(u + x, y + h - 14 + up, w + lie(x) - 0.45));   // (on the cloth, as it falls)
      K.cone(u, w + back, y + h, 1.6, 5, 4, MAT.gold);
    };
    const towers = () => [-1, 1].forEach(s => {
      const u0 = s * TOWER[0], w0 = TOWER[1], y = C.h(u0, w0), P = K.P, hw = 13;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => K.pole(P(u0 + a * (hw + 1), y - 3, w0 + b * (hw + 1)), P(u0 + a * hw, y + TOWER[2] + 13, w0 + b * hw), 1.5, MAT.stake));
      const M = K.local(u0, w0, 0, y), T = TOWER[2];
      K.set(MAT.stake, 0.5); K.block(M, -hw - 2, hw + 2, T - 2.4, T, -hw - 2, hw + 2, null);
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b]) => [6, 12].forEach(up => K.pole(a ? M(a * hw, T + up, -hw) : M(-hw, T + up, b * hw), a ? M(a * hw, T + up, hw) : M(hw, T + up, b * hw), 0.8, MAT.stake)));
      [[-1, 0], [1, 0], [0, 1]].forEach(([a, b]) => { K.pole(a ? M(a * hw, 2, -hw) : M(-hw, 2, b * hw), a ? M(a * hw, T - 3, hw) : M(hw, T - 3, b * hw), 0.8, MAT.stake); });
      [-3.5, 3.5].forEach(a => K.pole(M(a, 0, -hw - 13), M(a, T + 5, -hw - 1), 0.7, MAT.stake));
      for (let i = 1; i < 9; i++) { const q = i / 9; K.pole(M(-3.5, q * (T + 5), -hw - 13 + 12 * q), M(3.5, q * (T + 5), -hw - 13 + 12 * q), 0.45, MAT.stake); }
    });
    const rack = (u, w, rr, n) => {
      const M = K.local(u, w, rr), hw = n * 5.5;
      [-hw, hw].forEach(a => K.pole(M(a, -2, 0), M(a, 13, 0), 0.7, MAT.stake)); K.pole(M(-hw - 2, 12, 0), M(hw + 2, 12, 0), 0.6, MAT.stake);
      for (let i = 0; i < n; i++) {
        const a = -hw + 5.5 + i * 11, o = M(a, 8, 4);
        K.set(MAT.red, (hash(i * 11 + Math.round(u)) - 0.5) * 0.4);
        const q = (x, y, b) => M(a + x, y, b);
        [[-4.5, -2.5], [-2.5, 0], [0, 2.5], [2.5, 4.5]].forEach(([x0, x1]) => { const b = x => -(1.4 - x * x * 0.07); K.face(o, null, q(x0, 0, b(x0) - 4), q(x1, 0, b(x1) - 4), q(x1, 17, b(x1)), q(x0, 17, b(x0))); });
        K.casts(false); K.block((x, y, b) => M(a + x, y, b - 3.6), -1.3, 1.3, 7, 10.5, -1.2, 0.4, MAT.gold); K.casts(true);
      }
    };
    const pila = (u, w) => { const y = C.h(u, w); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; K.pole(K.P(u + Math.cos(a) * 8, y - 1, w + Math.sin(a) * 8), K.P(u - Math.cos(a) * 2.5, y + 33, w - Math.sin(a) * 2.5), 0.45, i % 2 ? MAT.stake : MAT.leather); } };
    const chest = (u, w, rr, s) => { const M = K.local(u, w, rr); K.block(M, -7 * s, 7 * s, -2, 8 * s, -5 * s, 5 * s, MAT.leather); K.casts(false); [-4, 4].forEach(a => K.block(M, (a - 0.7) * s, (a + 0.7) * s, -2, 8 * s + 0.4, -5 * s - 0.4, 5 * s + 0.4, MAT.gold)); K.casts(true); };
    const cart = (u, w, rr) => {
      const M = K.local(u, w, rr);
      K.set(MAT.leather, 0.1);
      K.block(M, -19, 19, 9, 11, -11, 11, null); [-1, 1].forEach(s => K.block(M, -19, 19, 11, 19, s * 11 - 0.8, s * 11 + 0.8, null)); K.block(M, 18.2, 19.8, 11, 19, -11, 11, null);
      [-1, 1].forEach(s => { K.pole(M(-18, 10, s * 6), M(-46, 3, s * 5), 1, MAT.stake);
        const z = s * 13.5, hub = M(0, 9, z), n = 12, at = (i, r, o) => M(Math.cos(i / n * Math.PI * 2) * r, 9 + Math.sin(i / n * Math.PI * 2) * r, z + o);
        for (let i = 0; i < n; i++) { K.set(MAT.stake, i % 2 ? 0.2 : -0.2); K.face(M(0, 9, 0), null, at(i, 9, s), at(i + 1, 9, s), at(i + 1, 6.6, s), at(i, 6.6, s)); K.face(M(0, 9, z + s * 9), null, at(i, 9, 0), at(i + 1, 9, 0), at(i + 1, 6.6, 0), at(i, 6.6, 0)); K.face(hub, null, at(i, 9, -1), at(i + 1, 9, -1), at(i + 1, 9, 1), at(i, 9, 1)); if (i % 2) K.pole(M(0, 9, z), at(i, 7, 0), 0.7, MAT.stake); }
        K.pole(M(0, 9, z - s * 3), M(0, 9, z + s * 2), 1.6, MAT.stake); });
      K.set(MAT.canvas, 0.5); [[-11, -5], [-1, 4], [10, -3], [9, 5], [-10, 5]].forEach(([a, b], i) => { K.set(MAT.canvas, i % 2 ? 0.7 : 0.2); K.block(M, a - 6, a + 6, 11, 19 + i % 3, b - 4.6, b + 4.6, null, 0.55); });
    };
    const sack = (u, w, i) => { K.set(MAT.canvas, i % 2 ? 0.6 : 0); K.block(K.local(u, w, i * 1.3), -5.5, 5.5, -1, 9, -4.2, 4.2, null, 0.5); };
    const jar = (u, w) => { const y = C.h(u, w), n = 7, ring = (r, up) => Array.from({ length: n }, (_, i) => K.P(u + Math.cos(i / n * 6.2832) * r, y + up, w + Math.sin(i / n * 6.2832) * r)), o = K.P(u, y + 6, w); K.set(MAT.jar, (hash(Math.round(u * 3)) - 0.5) * 0.6); const R = [[1.6, -0.5], [4, 5], [3.8, 8.5], [1.5, 11.5], [2, 13.5]].map(([r, up]) => ring(r, up)); for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) K.face(o, null, R[j][i], R[j][(i + 1) % n], R[j + 1][(i + 1) % n], R[j + 1][i]); };
    const hearth = (u, w) => { for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; K.set(MAT.stone, (hash(i * 3 + u) - 0.5)); K.cone(u + Math.cos(a) * 8, w + Math.sin(a) * 8, C.h(u, w) - 1, 2.6, 4, 5, null); }
      const y = C.h(u, w); K.pole(K.P(u - 6, y + 1, w - 2), K.P(u + 6, y + 2, w + 2), 1.1, MAT.stake); K.pole(K.P(u - 5, y + 2, w + 3), K.P(u + 5, y + 1, w - 3), 1.1, MAT.stake); };
    const bank = (u0, w0, u1, w1, fence) => {
      const len = Math.hypot(u1 - u0, w1 - w0), n = Math.max(1, Math.round(len / 18)), dx = (u1 - u0) / len, dz = (w1 - w0) / len, nx = -dz, nz = dx;
      const at = (t, off, up) => { const u = u0 + dx * t + nx * off, w = w0 + dz * t + nz * off; return K.P(u, C.h(u, w) + up, w); };
      for (let i = 0; i < n; i++) {
        const a = i / n * len, b = (i + 1) / n * len, ha = 12 + hash(Math.round(a + u0)) * 2, hb = 12 + hash(Math.round(b + u0)) * 2, o = at((a + b) / 2, 0, 3);
        K.set(MAT.turf, (hash(i * 13 + Math.round(w0)) - 0.5) * 0.4);
        K.face(o, null, at(a, -18, -2), at(b, -18, -2), at(b, -7, hb), at(a, -7, ha));
        K.face(o, null, at(a, 18, -2), at(b, 18, -2), at(b, 7, hb), at(a, 7, ha));
        K.face(o, null, at(a, -7, ha), at(b, -7, hb), at(b, 7, hb), at(a, 7, ha));
        if (i === 0) K.face(o, null, at(a, -18, -2), at(a, -7, ha), at(a, 7, ha), at(a, 18, -2));
        if (i === n - 1) K.face(o, null, at(b, -18, -2), at(b, -7, hb), at(b, 7, hb), at(b, 18, -2));
      }
      if (fence) { fence(at, len); return; }
      for (let t = 3, i = 0; t < len - 1; t += 5.4, i++) {   // the stakes, sharpened, no two alike
        const h = 19 + hash(i * 7 + Math.round(u0 * 3 + w0)) * 5, l = (hash(i * 5) - 0.5) * 2.4, a = at(t, 2, 8), b = at(t + l, 3.5, 11 + h), c = at(t + l * 1.1, 3.8, 11 + h + 4.5);
        K.set(MAT.stake, (hash(i * 17) - 0.5) * 1.2);
        K.pole(a, b, 1.9, null);
        const q = r => [[-1.6, 0], [1.6, 0], [0, 1.6]][r], e = r => { const p = at(t + l + q(r)[0], 3.5 + q(r)[1], 11 + h); return p; };
        K.casts(false); [0, 1, 2].forEach(r => K.face(b, null, e(r), e((r + 1) % 3), c)); K.casts(true);
      }
    };
    // (the rampart all round: its front with the gate's gap, its sides, its back)
    const ring = function* (fence) { for (const b of [[-SIDE, FRONT, -GATE, FRONT], [GATE, FRONT, SIDE, FRONT], [-SIDE, REAR, -SIDE, FRONT], [SIDE, FRONT, SIDE, REAR], [SIDE, REAR, GATE, REAR], [-GATE, REAR, -SIDE, REAR]]) { bank(...b, fence); yield; } };
    return { vex, towers, rack, pila, chest, cart, sack, jar, hearth, bank, ring };
  }

  // ── The ground, from above ─────────────────────────────────────────────────
  const GU = 560, GW0 = -400, GW1 = 760;
  function* ground(X, C, shapes, bare, A) {
    const W = GU * 2, H = GW1 - GW0, cv = document.createElement('canvas'), bank = A.bank !== false;   // (bank: false, a camp in the open)
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), im = g.createImageData(W, H), d = im.data, vn = II.battleFortArt.kit.vn, h2 = II.battleFortArt.kit.h2;
    const E = X.G.earth, c = [0, 0, 0], ramp = v => { v = clamp(v, 0, 3.999); const i = Math.floor(v), f = v - i, o = i * 3; for (let k = 0; k < 3; k++) c[k] = lerp(E[o + k], E[o + 3 + k], f); };   // (into c: a million of them)
    const slow = (p, sd) => { const q = 4, gw = Math.ceil(W / q) + 2, gh = Math.ceil(H / q) + 2, a = new Float32Array(gw * gh); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) a[j * gw + i] = vn(i * q, j * q, p, sd);
      return (x, y) => { const i = x >> 2, j = y >> 2, fx = (x & 3) / 4, fy = (y & 3) / 4, o = j * gw + i, t = a[o] + (a[o + 1] - a[o]) * fx, b = a[o + gw] + (a[o + gw + 1] - a[o + gw]) * fx; return t + (b - t) * fy; }; };
    const v26 = slow(26, 5), v60 = slow(60, 3), v34 = slow(34, 11), v9 = slow(9, 8); yield;
    // (how trodden it is, worked out at every other px and run between them: it has no edge finer than 9 px)
    const inside = (x, y) => { const u = x - GU + 0.5, w = GW1 - y - 0.5; return Math.abs(u) < SIDE && w < FRONT && w > REAR; };
    const GWD = (W >> 1) + 2, rowAt = y => { const a = new Float32Array(GWD); for (let i = 0; i < GWD; i++) { const x = i * 2, u = x - GU + 0.5, w = GW1 - y - 0.5; if (inside(x, y)) a[i] = A.ways(u, Math.abs(u), w, (v26(Math.min(W - 1, x), Math.min(H - 1, y)) - 0.5) * 30 + (v9(Math.min(W - 1, x), Math.min(H - 1, y)) - 0.5) * 10, v60(Math.min(W - 1, x), Math.min(H - 1, y))); } return a; };
    let r0 = null, r1 = null, ry = -9;
    if (A.ways) for (let y = 0; y < H; y++) {
      if ((y & 1) === 0) { r0 = ry === y - 2 ? r1 : rowAt(y); r1 = rowAt(y + 2); ry = y; }
      const fy = (y & 1) / 2; if (y % 12 === 11) yield; for (let x = 0; x < W; x++) {
      const u = x - GU + 0.5, w = GW1 - y - 0.5, au = Math.abs(u), jit = bank && w >= FRONT ? (v26(x, y) - 0.5) * 30 + (v9(x, y) - 0.5) * 10 : 0;
      const within = au < SIDE && w < FRONT && w > REAR;
      let t = 0;
      if (within) {
        const i = x >> 1, fx = (x & 1) / 2, a = r0[i] + (r0[i + 1] - r0[i]) * fx, b = r1[i] + (r1[i + 1] - r1[i]) * fx; t = a + (b - a) * fy;
      } else if (bank && au < 80 + (w - FRONT) * 0.1 && w >= FRONT) t = 0.85 * band(u - C.bend(w) + jit, -44, 44, 22) * smooth((GW1 - 10 - w) / 130);   // out of the gate
      // (the ditch before the bank)
      const dd = Math.max(Math.max(0, 1 - Math.abs(w - (FRONT + 30)) / 11), Math.max(0, 1 - Math.abs(w - (REAR - 30)) / 11)) * (au > GATE + 6 && au < SIDE + 34 ? 1 : 0);
      const ds = Math.max(0, 1 - Math.abs(au - (SIDE + 30)) / 11) * (w < FRONT + 34 && w > REAR - 34 ? 1 : 0), dk = bank ? Math.max(dd, ds) : 0;
      if (t <= 0 && dk <= 0) continue;                       // (bare field: nothing of the camp's here)
      const n = h2(x, y, 3) - 0.5, tone = 2.3 + (v34(x, y) - 0.5) * 1.3 + (vn(x, y, 7, 17) - 0.5) * 0.9 + n * 0.9 - dk * 2.2;
      const rut = bank && (within || w >= FRONT) ? Math.max(0, 1 - Math.abs(Math.abs(u + (v60(x, y) - 0.5) * 10) - 13) / 2.2) * (w > 130 || w < -120 ? 1 : 0) : 0;
      ramp(tone - rut * 1.1);
      let a = t * (0.86 + (vn(x, y, 5, 23) - 0.5) * 0.35);
      if (dk > 0) a = Math.max(a, smooth(dk * 2.2));
      const s = h2(x >> 1, y >> 1, 41);
      if (a > 0.5 && s > 0.9965) { c[0] = 0.62; c[1] = 0.58; c[2] = 0.5; } else if (a > 0.5 && s < 0.004) ramp(0.6);   // pebbles, a scuff
      const i = (y * W + x) * 4; a = clamp(a, 0, 1);
      d[i] = c[0] * 255; d[i + 1] = c[1] * 255; d[i + 2] = c[2] * 255; d[i + 3] = a * 255;
    } }
    g.putImageData(im, 0, 0);
    if (A.strew) A.strew(g, bare);
    A.fires.filter(e => !e.bowl).forEach(({ u, w }) => { g.fillStyle = 'rgba(28,22,18,0.8)'; g.beginPath(); g.arc(u + GU, GW1 - w, 8, 0, 7); g.fill(); });
    // the shadows of all that stands, thrown from the battle's sun
    const s0 = X.look.sun, flatS = Math.hypot(s0[0], s0[2]) || 1, s = [s0[0], Math.max(s0[1], flatS / 1.5), s0[2]], sc = document.createElement('canvas'); sc.width = W; sc.height = H;
    const q = sc.getContext('2d'); q.fillStyle = '#0c0a06';
    const flat = p => { const x = p[0] - C.x, z = p[2] - C.z, y = Math.max(0, p[1] - C.h(z, x)); return [z - s[2] / s[1] * y + GU, GW1 - (x - s[0] / s[1] * y)]; };
    let sn = 0;
    for (const p of shapes) { if ((++sn & 255) === 0) yield; q.beginPath(); p.forEach((e, i) => { const [x, y] = flat(e); if (i) q.lineTo(x, y); else q.moveTo(x, y); }); q.closePath(); q.fill(); }
    g.globalAlpha = 0.42; g.filter = 'blur(0.8px)'; g.drawImage(sc, 0, 0); g.filter = 'none'; g.globalAlpha = 1;
    return cv;
  }

  // The track the army has worn from the gate to where its columns stand (w RW0–RW1): trodden earth in broken lanes,
  // fading, none over water.
  const RU = 72, RW0 = 600;
  function* road(X, C, RW1) {
    const W = RU * 2, H = RW1 - RW0, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), im = g.createImageData(W, H), d = im.data, { vn, h2 } = II.battleFortArt.kit, E = X.G.earth;
    for (let y = 0; y < H; y++) { if (y % 60 === 59) yield; const w = RW1 - y - 0.5, end = smooth((w - RW0) / 180) * smooth((RW1 - w) / 420);
      for (let x = 0; x < W; x++) {
        const u = x - RU + 0.5, au = Math.abs(u), n1 = vn(x, y, 22, 61), wide = 34 + (vn(3, y, 90, 7) - 0.5) * 22, k = smooth((wide + (n1 - 0.5) * 26 - au) / 14);
        if (k <= 0) continue;
        const rut = Math.max(0, 1 - Math.abs(Math.abs(u + (vn(5, y, 70, 9) - 0.5) * 8) - 13) / 2.4), v = clamp(2.2 + (vn(x, y, 9, 13) - 0.5) * 1.6 + (h2(x, y, 5) - 0.5) * 0.9 - rut, 0, 3.99), i = Math.floor(v), f = v - i, o = (y * W + x) * 4;
        for (let q = 0; q < 3; q++) d[o + q] = lerp(E[i * 3 + q], E[i * 3 + 3 + q], f) * 255;
        d[o + 3] = 255 * clamp(k * end * (0.35 + 0.65 * smooth((vn(x, y, 40, 21) - 0.28) / 0.3)) * (0.7 + 0.3 * rut), 0, 1);
      } }
    g.putImageData(im, 0, 0);
    return cv;
  }

  // ── The men's pictures ─────────────────────────────────────────────────────
  const SHEET = 1024, SHEET_H = 2048;                       // (px across and down: the men's eight ways, both hands)
  function sheetOf(X) {
    const cv = document.createElement('canvas'); cv.width = SHEET; cv.height = SHEET_H;
    // (in ordinary memory, as the pieces sent to the card are: from the graphics chip's each new pose had stopped the page, 20 to 150 ms on a phone)
    const g = cv.getContext('2d', { willReadFrequently: true }), map = new Map(); let x = 1, y = 1, row = 0, news = [], tex = null;
    const put = (key, w, h, fx, fy, paint) => {
      let r = map.get(key); if (r) return r;
      if (x + w + 1 > SHEET) { x = 1; y += row + 1; row = 0; }
      if (y + h > SHEET_H) console.warn('[Omens 3D] the sheet of pictures is full:', key);
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.imageSmoothingEnabled = false; paint(g); g.restore();
      r = { x, y, w, h, fx, fy }; map.set(key, r); x += w + 1; row = Math.max(row, h); if (tex) news.push(r);
      return r;
    };
    return { put, get: key => map.get(key), 
      // (what is new sent by itself, not the whole sheet for a man)
      bind(gl) {
        if (!tex) { tex = X.kit.texture(gl, cv); news = []; }
        gl.bindTexture(gl.TEXTURE_2D, tex);
        news.forEach(r => { const c = document.createElement('canvas'); c.width = Math.ceil(r.w); c.height = Math.ceil(r.h); c.getContext('2d', { willReadFrequently: true }).drawImage(cv, -r.x, -r.y); gl.texSubImage2D(gl.TEXTURE_2D, 0, r.x, r.y, gl.RGBA, gl.UNSIGNED_BYTE, c); });
        news = [];
      } };
  }
  // A picture in the men's light (battle-light.js, painted in as the 2D battle's are): g, its canvas; pal, the colours it is made of.
  const FACED = /^(front|back|f.|b.)/;
  function lit(g, w, h, pal, view) {
    if (!II.battleLight || !II.battleLight.on) return;
    const I = g.getImageData(0, 0, w, h);
    II.battleLight.bake(I, [{ sx: 0, sy: 0, wx: 0, w, h, pal, view: FACED.test(view || '') ? view : null }], 'paint'); g.putImageData(I, 0, 0);
  }
  // q: { fid, cls, tier, look, frame, view, left (going left: painted anew, his weapon in his right hand), std }.
  function man(S, q) {
    const US = window.UnitSprites, key = ['m', q.fid, q.cls, q.tier, q.look, q.frame, q.view || '', q.left ? 'L' : '', q.std || ''].join('|'), cell = US.cellFor(q.cls), pad = q.std ? 30 : 12, had = S.get(key);
    if (had) return had;
    const e = US.getBattleSprite(q.fid, q.cls, { shadows: false, rasterScale: 1, variant: { tier: q.tier, look: q.look, frame: q.frame, view: q.view || undefined, left: q.left || undefined } });
    const up = Math.max(pad, e ? Math.ceil(-e.dy) : 0), W = cell.w + pad * 2, H = cell.h + up + 6;   // (up: a taller man's weapon over his head stays in)
    return S.put(key, W, H, W / 2, up + (q.cls === 'cav' ? 23 : US.FOOT_INF + 1), g => {
      g.translate(pad, up);
      if (e) {
        const c = document.createElement('canvas'), w = c.width = Math.ceil(e.dw), h = c.height = Math.ceil(e.dh), k = c.getContext('2d', { willReadFrequently: true });
        k.imageSmoothingEnabled = false; k.drawImage(e.image, e.sx, e.sy, e.sw, e.sh, 0, 0, e.dw, e.dh); lit(k, w, h, US.mergeFaction(q.fid).pal, q.view); g.drawImage(c, e.dx, e.dy);
      }
      if (q.std) US.paintStandard(g, US.mergeFaction(q.fid), q.cls, q.std === 'command');
    });
  }
  // A priest or his like, drawn for the 2D rites, made one of these men: the dark line about him taken off (where he has one),
  // the men's light laid on. c: his canvas. Returns how many px higher his feet end.
  const RITE = { skin: '#d6a476', tunic: '#e2dac6', cloak: '#b4aa92', shield: '#1a5a9a', crestColor: '#8c2016', armor: '#cccccc', helm: '#8a8a8a', accent: '#d4aa48', leather: '#6b3a14', hair: '#402a18' };
  function asMen(c) {
    const w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true }), I = g.getImageData(0, 0, w, h), D = I.data, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && D[(y * w + x) * 4 + 3] > 127;
    const low = () => { for (let y = h - 1; y >= 0; y--) for (let x = 0; x < w; x++) if (on(x, y)) return y; return 0; };
    const edge = [], line = [], foot = low();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y) && !(on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1))) { const i = (y * w + x) * 4; edge.push(i); if (D[i] * 0.3 + D[i + 1] * 0.55 + D[i + 2] * 0.15 < 40) line.push(i); }
    if (line.length > edge.length * 0.45) line.forEach(i => { D[i + 3] = 0; });
    g.putImageData(I, 0, 0); lit(g, w, h, RITE); return foot - low();
  }
  const MEN = /^(priest|bearer|prophet|druid|seer|magus|keeper|ram)/;
  /** Such a one by his own painter (g): as S.put. */
  function priest(S, key, w, h, fx, fy, paint) {
    const had = S.get(key); if (had) return had;
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d', { willReadFrequently: true }));
    const up = asMen(c); return S.put(key, w, h, fx, fy - up, g => g.drawImage(c, 0, 0));
  }
  // A figure of the 2D rites (omen-rites-*.js figures) on the men's sheet, by its own painter: box, its window there
  // [x, y, w, h]; foot, where it stands in it.
  function figure(S, key, box, foot, paint) {
    const had = S.get(key), [x0, y0, w, h] = box;
    if (had) return had;
    const r = { x0, y0, w, h, px: new Uint32Array(w * h), bare: true }, cv = document.createElement('canvas');
    paint(r); cv.width = w; cv.height = h;
    cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.px.buffer), w, h), 0, 0);
    const up = MEN.test(key) ? asMen(cv) : 0;
    return S.put(key, w, h, foot[0] - x0, foot[1] - y0 - up, g => g.drawImage(cv, 0, 0));
  }
  const stamp = (g, rows, pal, x, y) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (pal[r[i]]) { g.fillStyle = pal[r[i]]; g.fillRect(x + i, y + j, 1, 1); } });
  const flame = (S, i) => S.put('fire' + i, 16, 22, 8, 21, g => {
    for (let y = 0; y < 17; y++) { const u = y / 17, w = Math.max(1, Math.round(9 * Math.pow(1 - u, 0.8) * (0.85 + 0.2 * Math.sin(i * 2.1 + y)))), sw = Math.round(Math.sin(i * 1.7 + y * 0.6) * u * 2.4);
      const l = (c, k) => { const ww = Math.round(w * k); if (ww > 0) { g.fillStyle = c; g.fillRect(8 - (ww >> 1) + sw, 20 - y, ww, 1); } };
      l(u > 0.65 ? '#ec7022' : '#d64618', 1); if (u < 0.72) l('#ffb640', 0.62); if (u < 0.4) l('#ffecaa', 0.34); }
  });

  // ── The scene ──────────────────────────────────────────────────────────────
  /** The camp's making, as steps (each well under a frame's time bar the pictures' sending); its last value is the camp. */
  // Where a man can stand: every place the camp's things cover between his shins and his crown, in squares of 4 px.
  // free(u, w, r): nothing within r of it.
  function standing(C, v) {
    const c = 4, u0 = -280, w0 = -120, nu = 140, nw = 116, t = new Uint8Array(nu * nw), z0 = C.at(0, 0)[1], x0 = C.at(0, 0)[0];
    const put = (x, y, z) => { const u = z - z0, w = x - x0, i = Math.floor((u - u0) / c), j = Math.floor((w - w0) / c); if (i < 0 || j < 0 || i >= nu || j >= nw || t[j * nu + i]) return; const h = y - C.h(u, w); if (h > 3 && h < 27) t[j * nu + i] = 1; };
    for (let k = 0; k < v.length; k += NF * 3) {
      if (v[k + 8] === MAT.rope) continue;
      const q = [0, 1, 2].map(i => [v[k + i * NF], v[k + i * NF + 1], v[k + i * NF + 2]]), u = q[0][2] - z0, w = q[0][0] - x0;
      if (Math.abs(u) > 340 || w < -180 || w > 400) continue;
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]), Math.hypot(q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2])) / 3));
      for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) { const s = a / n, e = b / n, l = 1 - s - e; put(q[0][0] * l + q[1][0] * s + q[2][0] * e, q[0][1] * l + q[1][1] * s + q[2][1] * e, q[0][2] * l + q[1][2] * s + q[2][2] * e); }
    }
    return (u, w, r) => { for (let j = Math.floor((w - r - w0) / c); j <= Math.floor((w + r - w0) / c); j++) for (let i = Math.floor((u - r - u0) / c); i <= Math.floor((u + r - u0) / c); i++) if (i >= 0 && j >= 0 && i < nu && j < nw && t[j * nu + i]) return false; return true; };
  }
  function* make(X, R, o) {
    const gl = X.gl, kit = X.kit, dir = 1, x0 = o.x, z0 = o.z;
    const C = { x: x0, z: z0, bend: o.bend, at: (u, w) => [x0 + dir * w, z0 + u], h: (u, w) => X.gh(x0 + dir * w, z0 + u) };
    const A = o.people, K = mesher(C), T = Object.assign(parts(K, C), II.omen3d.stage.things(K, C)); yield* A.build(K, C, o.bare, T); if (!o.bare && A.setting) A.setting(K, C, T); if (A.cage) A.cage(K, C, false);
    const D = mesher(C); if (A.cage) A.cage(D, C, true);
    const cv = yield* ground(X, C, K.shapes.concat(D.shapes), o.bare, A);
    const pal = new Float32Array(NM * 15), G = X.G;
    Object.keys(MAT).forEach(m => { for (let i = 0; i < 5; i++) pal.set(m === 'turf' ? [0, 1, 2].map(k => G.grass[i * 3 + k] * 0.8 + G.earth[i * 3 + k] * 0.2) : rgb((A.hex && A.hex[m] || HEX[m])[i]), (MAT[m] * 5 + i) * 3); });
    yield;
    const [P, GP, BP, SP, LP] = PROGS.map(p => kit.program(gl, p[0], p[1]));
    const mesh = a => ({ va: kit.vao(gl, P, kit.buffer(gl, new Float32Array(a)), ATTR, NF, null), n: a.length / NF });
    const Q = { C, pal, P, GP, BP, SP, LP, lit: { n: 0, f: new Float32Array(48), col: [0, 0, 0], night: 0 }, solid: mesh(K.v), door: mesh(D.v), free: standing(C, K.v), men: [], open: false, show: true, movers: [], put: [], decked: !!A.place };
    // (what is carried about, made about its own middle: put — { of, u, w, up, yaw, tip } — set by the rite each frame)
    if (A.movers && !o.bare) { const C0 = { x: 0, z: 0, at: (u, w) => [w, u], h: () => 0 }; for (const f of A.movers) { const N = mesher(C0); f(N, C0); Q.movers.push(mesh(N.v)); yield; } }
    yield;
    // the ground's skin over the field's own squares
    const S = o.grid || R.S.ground, skinAt = S.at || ((x, z) => terrain().heightDrawn(S, x, z)), c = S.cell, gv = [], i0 = Math.floor((x0 + GW0 - S.X0) / c), i1 = Math.ceil((x0 + Math.min(GW1, S.to || GW1) - S.X0) / c), j0 = Math.floor((z0 - GU - S.Z0) / c), j1 = Math.ceil((z0 + GU - S.Z0) / c);
    const nd = (i, j) => { const x = S.X0 + i * c, z = S.Z0 + j * c; return [x, skinAt(x, z) + 0.7, z, (z - z0 + GU) / (GU * 2), (GW1 - (x - x0)) / (GW1 - GW0)]; };
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const A = nd(i, j), B = nd(i + 1, j), Cc = nd(i + 1, j + 1), Dd = nd(i, j + 1); [A, B, Cc, A, Cc, Dd].forEach(q => gv.push(...q)); }
    Q.g = { va: kit.vao(gl, GP, kit.buffer(gl, new Float32Array(gv)), [['aP', 3, 0], ['aUv', 2, 3]], 5, null), n: gv.length / 5 };
    yield;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    Q.gt = kit.texture(gl, cv);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.bindTexture(gl.TEXTURE_2D, Q.gt); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const mipped = () => gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (o.army) {
      const RW1 = o.army, rc = yield* road(X, C, RW1), rv = [], L = 24, UC = [-RU, -RU / 2, 0, RU / 2, RU];
      const at = (u, w) => { const uu = u + C.bend(w), [x, z] = C.at(uu, w); return [x, terrain().heightDrawn(S, x, z) + 0.8, z, (u + RU) / (RU * 2), (RW1 - w) / (RW1 - RW0)]; };
      for (let w = RW0; w < RW1; w += L) for (let i = 0; i < 4; i++) { const w1 = Math.min(RW1, w + L), A = at(UC[i], w), B = at(UC[i], w1), Cc = at(UC[i + 1], w1), Dd = at(UC[i + 1], w); [A, B, Cc, A, Cc, Dd].forEach(q => rv.push(...q)); }
      yield;
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); Q.rt = kit.texture(gl, rc); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.bindTexture(gl.TEXTURE_2D, Q.rt); gl.generateMipmap(gl.TEXTURE_2D); mipped();
      Q.r = { va: kit.vao(gl, GP, kit.buffer(gl, new Float32Array(rv)), [['aP', 3, 0], ['aUv', 2, 3]], 5, null), n: rv.length / 5, bytes: rc.width * rc.height * 16 / 3 };
      gl.bindTexture(gl.TEXTURE_2D, Q.gt);
    }
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    // the moving pictures
    Q.sheet = sheetOf(X);
    Q.a = new Float32Array(900 * 4 * kit.SPRITE_N); Q.buf = kit.buffer(gl, Q.a, true); Q.va = kit.vao(gl, X.SPRITE, Q.buf, kit.SPRITE_ATTRS, kit.SPRITE_N, X.idx);
    Q.b = new Float32Array(420 * 6 * 6); Q.bbuf = kit.buffer(gl, Q.b, true); Q.bva = kit.vao(gl, BP, Q.bbuf, [['aP', 3, 0], ['aQ', 2, 3], ['aA', 1, 5]], 6, null);
    Q.bytes = { mesh: (K.v.length + D.v.length + gv.length) * 4, ground: Math.round(cv.width * cv.height * 4 * 4 / 3 + (Q.r ? Q.r.bytes : 0)), men: SHEET * SHEET_H * 4 }; Q.tris = (K.v.length + D.v.length) / NF / 3;
    return Q;
  }

  const common = (gl, P, VP, eye, look) => { const u = P.u, Hz = look.hz || window.BATTLE_RTS.view3d.haze; gl.useProgram(P.p); gl.uniformMatrix4fv(u.uVP, false, VP); if (u.uEye) gl.uniform3fv(u.uEye, eye); if (u.uHaze) gl.uniform3fv(u.uHaze, look.haze); if (u.uLight) gl.uniform3fv(u.uLight, look.light); if (u.uHz) gl.uniform4f(u.uHz, Hz.clear, Hz.haze, Hz.steps, Hz.full); if (u.uHzK) gl.uniform1f(u.uHzK, look.hzK); };
  // The fires' light, set for a program.
  const lights = (gl, u, L) => { gl.uniform1i(u.uNF, L.n); if (L.n) { gl.uniform4fv(u['uF[0]'] || u.uF, L.f); gl.uniform3fv(u.uFc, L.col); } };
  /** How strongly the fires light a man at (u, w). */
  function litAt(Q, u, w) { const L = Q.lit, C = Q.C; if (!L.n) return 0; const [x, z] = C.at(u, w), y = C.h(u, w) + 14; let s = 0; for (let i = 0; i < L.n; i++) { const o = i * 4, a = Math.max(0, 1 - Math.hypot(L.f[o] - x, L.f[o + 1] - y, L.f[o + 2] - z) / L.f[o + 3]); s += a * a * 0.72; } return Math.min(1.4, s); }
  /** What stands still: the trodden ground, the camp, the cage. */
  function solids(Q, X, VP, eye, look) {
    const gl = X.gl;
    // (at sea a deck, a quay, the sand is laid over all of it: not drawn there. Only through the hairlines between the pieces of the sand had it shown)
    if (!Q.decked) {
    common(gl, Q.GP, VP, eye, look);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, Q.gt); gl.uniform1i(Q.GP.u.uT, 0);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
    gl.bindVertexArray(Q.g.va); gl.drawArrays(gl.TRIANGLES, 0, Q.g.n);
    if (Q.r) { gl.bindTexture(gl.TEXTURE_2D, Q.rt); gl.bindVertexArray(Q.r.va); gl.drawArrays(gl.TRIANGLES, 0, Q.r.n); }
    if (Q.lit.n) { common(gl, Q.LP, VP, eye, look); lights(gl, Q.LP.u, Q.lit); gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE, gl.ZERO, gl.ONE); gl.bindVertexArray(Q.g.va); for (let i = 0; i < 2; i++) gl.drawArrays(gl.TRIANGLES, 0, Q.g.n); }
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
    common(gl, Q.P, VP, eye, look); lights(gl, Q.P.u, Q.lit); gl.uniform1f(Q.P.u.uNight, Q.lit.night);
    gl.uniform3fv(Q.P.u.uSun, look.sun); gl.uniform3fv(Q.P.u['uR[0]'] || Q.P.u.uR, Q.pal);
    gl.uniform4f(Q.P.u.uMv, 0, 0, 0, 0); gl.uniform2f(Q.P.u.uMt, 0, 0);
    gl.bindVertexArray(Q.solid.va); gl.drawArrays(gl.TRIANGLES, 0, Q.solid.n);
    if (!Q.open && Q.door.n) { gl.bindVertexArray(Q.door.va); gl.drawArrays(gl.TRIANGLES, 0, Q.door.n); }
    Q.put.forEach(e => { const m = Q.movers[e.of], [x, z] = Q.C.at(e.u, e.w); if (!m) return; gl.uniform4f(Q.P.u.uMv, x, Q.C.h(e.u, e.w) + (e.up || 0), z, 1); gl.uniform2f(Q.P.u.uMt, e.yaw || 0, e.tip || 0); gl.bindVertexArray(m.va); gl.drawArrays(gl.TRIANGLES, 0, m.n); });
    gl.bindVertexArray(null);
  }
  const warm = (a, c, s) => { const l = a.map((v, k) => v + c[k] * s), t = Math.max(...l); return t > 1.1 ? l.map(v => v * 1.1 / t) : l; };
  /** What moves: list = [{ pic (a sheet's rectangle), u, w, up, flip, k (size), col, fade, shade: [rx, rw] }]. */
  function moving(Q, X, m, look, list, rw, rh) {
    const gl = X.gl, kit = X.kit, c = new Float32Array(8), a = Q.a, C = Q.C, s0 = look.sun, sun = [s0[0], Math.max(s0[1], Math.hypot(s0[0], s0[2]) / 1.5), s0[2]];
    let o = 0, n = 0, bo = 0;
    const STEPS = 7, L = Q.lit, runs = [], step = f => (f.glow ? STEPS + 1 : L.n ? Math.round(litAt(Q, f.u, f.w) / 1.4 * STEPS) : 0);
    if (L.n || list.some(f => f.glow)) { list = list.filter(f => !f.smoke).map(f => { f.lv = step(f); return f; }).sort((p, q) => p.lv - q.lv).concat(list.filter(f => f.smoke)); }
    const smoke = list.filter(f => f.smoke), yaw = X.cam.yaw;
    list.forEach(f => {
      if (f.smoke) return;
      if (!runs.length || runs[runs.length - 1].lv !== (f.lv || 0)) runs.push({ lv: f.lv || 0, at: n });
      const [x, z] = C.at(f.u, f.w), gy = C.h(f.u, f.w);
      if (f.shade && bo < Q.b.length - 36) {
        const [sx, sz] = f.shade, ox = -sun[0] / sun[1] * sx * 0.5, oz = -sun[2] / sun[1] * sx * 0.5;
        [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(([p, q]) => { const px = x + ox + p * sz, pz = z + oz + q * sx; Q.b.set([px, X.gh(px, pz) + 1.1, pz, p, q, (f.dark || 0.4) * (1 - 0.5 * L.night)], bo); bo += 6; });
      }
      if (o + 4 * kit.SPRITE_N > a.length) return;
      if (f.col) { const s = f.k || 1; c.set([-s / 2, s, s / 2, s, s / 2, 0, -s / 2, 0]); o = kit.quad(a, o, x, gy + (f.up || 0), z, c, 0, 0, 0, 0, f.fade == null ? 1 : f.fade, f.col, f.ord || 0); n++; return; }
      const r = f.pic, k = f.k || 1, l = f.flip ? -(r.w - r.fx) : -r.fx, t = r.fy;
      c.set([l * k, t * k, (l + r.w) * k, t * k, (l + r.w) * k, (t - r.h) * k, l * k, (t - r.h) * k]);
      o = kit.quad(a, o, x, gy + (f.up || 0), z, c, (f.flip ? r.x + r.w : r.x) / SHEET, r.y / SHEET_H, (f.flip ? r.x : r.x + r.w) / SHEET, (r.y + r.h) / SHEET_H, f.fade == null ? 1 : f.fade, null, f.ord || 0); n++;
    });
    if (bo) {
      gl.bindBuffer(gl.ARRAY_BUFFER, Q.bbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Q.b.subarray(0, bo));
      gl.useProgram(Q.BP.p); gl.uniformMatrix4fv(Q.BP.u.uVP, false, m.VP);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.bindVertexArray(Q.bva); gl.drawArrays(gl.TRIANGLES, 0, bo / 6); gl.disable(gl.BLEND); gl.depthMask(true);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, Q.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a.subarray(0, o));
    const S = X.SPRITE, u = S.u; common(gl, S, m.VP, m.eye, look);
    gl.uniform2f(u.uVp, rw, rh); gl.uniform1f(u.uPy, m.P[5]); gl.uniform1i(u.uT, 0); if (u.uSoft) gl.uniform1i(u.uSoft, 0);
    gl.activeTexture(gl.TEXTURE0); Q.sheet.bind(gl); gl.uniform2f(u.uTexSize, SHEET, SHEET_H);
    gl.bindVertexArray(Q.va);
    runs.forEach((r, i) => { const e = i + 1 < runs.length ? runs[i + 1].at : n; if (e <= r.at) return; gl.uniform3fv(u.uLight, r.lv > STEPS ? [1, 1, 1] : warm(look.light, L.col, r.lv / STEPS * 0.87)); gl.drawElements(gl.TRIANGLES, (e - r.at) * 6, gl.UNSIGNED_INT, r.at * 24); });
    gl.bindVertexArray(null);
    if (!smoke.length) return;
    bo = 0;
    smoke.slice(0, 400).forEach(f => { const [x, z] = C.at(f.u, f.w), y = C.h(f.u, f.w) + f.up, rx = Math.cos(yaw) * f.r, rz = Math.sin(yaw) * f.r;
      [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(([p, q]) => { Q.b.set([x + rx * p, y + f.r * q, z + rz * p, p, q, Math.min(0.98, f.smoke) + 2 * (f.tone || 0)], bo); bo += 6; }); });
    gl.bindBuffer(gl.ARRAY_BUFFER, Q.bbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Q.b.subarray(0, bo));
    gl.useProgram(Q.SP.p); gl.uniformMatrix4fv(Q.SP.u.uVP, false, m.VP); gl.uniform3fv(Q.SP.u.uLight, look.light);
    if (!Q.sva) Q.sva = kit.vao(gl, Q.SP, Q.bbuf, [['aP', 3, 0], ['aQ', 2, 3], ['aA', 1, 5]], 6, null);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
    gl.bindVertexArray(Q.sva); gl.drawArrays(gl.TRIANGLES, 0, bo / 6); gl.disable(gl.BLEND); gl.depthMask(true); gl.bindVertexArray(null);
  }

  II.omen3d = Object.assign(II.omen3d || {}, { PEOPLE: (II.omen3d && II.omen3d.PEOPLE) || {},
    stage: { MAT, GU, GW1, GATE, FRONT, SIDE, REAR, GEN, SIGN, TOWER, tent, band, stamp, make, solids, moving, man, lit, priest, figure, flame, tones, hash, smooth, lerp, clamp, SHEET, PROGS } });
  // (compiled with the battle's own programs: battle-rts-3d.js warm)
  PROGS.forEach(p => II.rts.view3d.kit.prepare(p[0], p[1]));
})();

;
// js/omen-3d-things.js
// ── The omens in 3D: more to set a camp out with (docs/features/Implemented/omens-3d.md) ──
// Beside the stage's own pieces (omen-3d-stage.js parts): round tents, a tilted wagon, a standard's star; the pictures that
// stand in a camp and don't move (the land's trees, tethered horses), by the game's own painters; the arc the twelve signs of most
// rites lie on; a people's own colour. II.omen3d.stage: things, arc, tree, landTrees, grove, horse, own.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const O = II.omen3d.stage, { MAT, hash, lerp } = O;
  // Sign i of twelve (or a place between two): an arc before the rite, bowed toward the eye.
  const arc = i => { const q = i / 11 * 2 - 1; return [92 * q, -4 - 46 * (1 - q * q)]; };
  // The five tones of the player's own colour, for the cloth that shows whose camp it is.
  const own = () => { const c = II.mapHosts.sideOf(II.utils.playerKey()).map; return O.tones('#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')); };

  function things(K, C) {
    // A round tent: a wall, a roof coming in to its pole, its door at its own near end. o: { r, wall, top, cloth, second (its
    // panels by turns), trim, n, lamp, flag, ropes }.
    const round = (u, w, rr, o, k) => {
      const M = K.local(u, w, rr), n = o.n || 10, r = o.r, e = o.wall, mid = M(0, e * 0.6, 0), v = (hash(k * 31 + 7) - 0.5) * 0.7, at = (i, q, up) => { const a = (i - 0.5) / n * Math.PI * 2 + Math.PI; return M(Math.cos(a) * q, up, Math.sin(a) * q); };
      for (let i = 0; i < n; i++) {
        K.set(o.second != null && i % 2 ? o.second : o.cloth, v);
        if (i || o.closed) K.face(mid, null, at(i, r, -4), at(i + 1, r, -4), at(i + 1, r * 0.98, e), at(i, r * 0.98, e));
        K.face(mid, null, at(i, r + 2, e - 1), at(i + 1, r + 2, e - 1), at(i + 1, r * 0.5, lerp(e, o.top, 0.56)), at(i, r * 0.5, lerp(e, o.top, 0.56)));
        K.face(mid, null, at(i, r * 0.5, lerp(e, o.top, 0.56)), at(i + 1, r * 0.5, lerp(e, o.top, 0.56)), at(i + 1, 1.2, o.top), at(i, 1.2, o.top));
        if (o.trim != null) { K.casts(false); K.set(o.trim, 0.2); K.face(mid, null, at(i, r + 2.1, e - 4), at(i + 1, r + 2.1, e - 4), at(i + 1, r + 2.1, e - 0.8), at(i, r + 2.1, e - 0.8)); K.casts(true); }
        if (o.ropes && i % 2) { K.pole(at(i, r + 2, e - 1), at(i, r + 12, 0.5), 0.35, MAT.rope); K.pole(at(i, r + 12, -1), at(i, r + 12.6, 2.6), 0.6, MAT.stake); }
      }
      K.casts(false);
      K.face(mid, o.lamp ? MAT.lamp : MAT.dark, at(0, r - 1.2, -2), at(1, r - 1.2, -2), at(1, r - 1.2, e), at(0, r - 1.2, e));
      K.set(o.cloth, 0.8); [0, 1].forEach(i => K.face(mid, null, at(i, r + 0.4, -2), at(i ? 1.55 : -0.55, r + 3.4, -2), at(i, r + 0.4, e - 2)));
      K.casts(true);
      K.pole(M(0, o.top - 3, 0), M(0, o.top + 5, 0), 0.8, MAT.stake);
      if (o.flag) pennant(u, w, C.h(u, w) + o.top + 4, 20, 15, 5, MAT.red);
    };
    // A pennant on its staff, streaming to the left. y0: its staff's foot.
    const pennant = (u, w, y0, h, len, deep, m) => {
      const P = K.P, n = 5, y = y0 + h; K.pole(P(u, y0, w), P(u, y + 2, w), 0.7, MAT.stake);
      const at = (i, q) => { const s = i / n; return P(u - s * len, y - (q ? deep * (1 - 0.55 * s) : 0) - s * 1.8 + Math.sin(i * 1.4) * 0.7, w + Math.sin(i * 1.7) * 1.1); };
      K.set(m, 0.2); for (let i = 0; i < n; i++) K.face(null, null, at(i, 1), at(i + 1, 1), at(i + 1, 0), at(i, 0));
    };
    // A four-wheeled wagon under its tilt, its pole down before it, along its own first way.
    const wagon = (u, w, rr, cloth, k) => {
      const M = K.local(u, w, rr), hx = 23, hz = 10, bed = 10;
      K.set(MAT.leather, (hash(k * 3) - 0.5) * 0.5);
      K.block(M, -hx, hx, bed, bed + 1.8, -hz, hz, null); [-1, 1].forEach(s => { K.block(M, -hx, hx, bed + 1.8, bed + 9, s * hz - 0.7, s * hz + 0.7, null); K.block(M, s * hx - 0.7, s * hx + 0.7, bed + 1.8, bed + 7, -hz, hz, null); });
      K.set(cloth, (hash(k * 7) - 0.5) * 0.6);
      const N = 6, arch = i => { const a = Math.PI * (1 - i / N); return [Math.cos(a) * hz, bed + 9 + Math.sin(a) * 13]; }, mid = M(0, bed + 8, 0);
      for (let i = 0; i < N; i++) { const [z0, y0] = arch(i), [z1, y1] = arch(i + 1); for (let j = 0; j < 3; j++) { const a = lerp(-hx + 1, hx - 1, j / 3), b = lerp(-hx + 1, hx - 1, (j + 1) / 3), sg = q => (q % 3 ? -1.1 : 0); K.face(mid, null, M(a, y0 + sg(j), z0), M(b, y0 + sg(j + 1), z0), M(b, y1 + sg(j + 1), z1), M(a, y1 + sg(j), z1)); } }
      K.casts(false); [-1, 1].forEach(s => K.face(mid, MAT.dark, ...Array.from({ length: N + 1 }, (_, i) => { const [z, y] = arch(i); return M(s * (hx - 1.4), y - 0.6, z * 0.94); }))); K.casts(true);
      [[-14, -1], [14, -1], [-14, 1], [14, 1]].forEach(([a, s]) => {
        const z = s * (hz + 2.4), n = 10, R = 8.6, at = (i, r, o) => M(a + Math.cos(i / n * Math.PI * 2) * r, R + Math.sin(i / n * Math.PI * 2) * r, z + o);
        for (let i = 0; i < n; i++) { K.set(MAT.stake, i % 2 ? 0.3 : -0.1); K.face(M(a, R, 0), null, at(i, R, s), at(i + 1, R, s), at(i + 1, R - 2.2, s), at(i, R - 2.2, s)); K.face(M(a, R, z + s * 9), null, at(i, R, -s), at(i + 1, R, -s), at(i + 1, R - 2.2, -s), at(i, R - 2.2, -s)); K.face(M(a, R, z), null, at(i, R, -1), at(i + 1, R, -1), at(i + 1, R, 1), at(i, R, 1)); if (i % 2) K.pole(M(a, R, z), at(i, R - 1.6, 0), 0.6, MAT.stake); }
        K.pole(M(a, R, z - s * 3), M(a, R, z + s * 1.8), 1.4, MAT.stake);
      });
      K.pole(M(hx, bed, 0), M(hx + 26, 2, 0), 0.9, MAT.stake);
    };
    // A star of `n` rays (Macedon's sun), r px, on what bears it: E(x, up).
    const star = (E, r, m, n) => { K.casts(false); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, q = i % 2 ? r * 0.68 : r, d = Math.PI / n * 0.8, p = (b, l) => E(Math.cos(b) * l, Math.sin(b) * l); K.face(null, m, p(a - d, r * 0.36), p(a + d, r * 0.36), p(a, q)); } K.face(null, m, ...Array.from({ length: 8 }, (_, i) => E(Math.cos(i / 8 * 6.2832) * r * 0.28, Math.sin(i / 8 * 6.2832) * r * 0.28))); K.casts(true); };
    // Round shields leaning on a rail; mark(E): what is on each.
    const rounds = (u, w, rr, n, m, mark) => {
      const M = K.local(u, w, rr), hw = n * 7.5;
      [-hw, hw].forEach(a => K.pole(M(a, -2, 0), M(a, 12, 0), 0.7, MAT.stake)); K.pole(M(-hw - 2, 11, 0), M(hw + 2, 11, 0), 0.6, MAT.stake);
      for (let i = 0; i < n; i++) { const a0 = -hw + 7.5 + i * 15, S = (x, y, d) => M(a0 + x, 7.2 + y, -3.6 + (y + 7) * 0.24 - (d || 0)), N = 12, p = (j, r) => [Math.cos(j / N * 6.2832) * r, Math.sin(j / N * 6.2832) * r], o = M(a0, 7, 6);
        K.set(m, (hash(i * 11 + Math.round(u)) - 0.5) * 0.4); for (let j = 0; j < N; j++) { K.face(o, null, S(...p(j, 6.8), 0), S(...p(j + 1, 6.8), 0), S(...p(j + 1, 4.6), 1.1), S(...p(j, 4.6), 1.1)); K.face(o, null, S(...p(j, 4.6), 1.1), S(...p(j + 1, 4.6), 1.1), S(0, 0, 1.7)); }
        if (mark) mark((x, y) => S(x, y, 2)); }
    };
    // A bronze fire-bowl on three legs.
    const brazier = (u, w, h) => {
      const y = C.h(u, w), n = 8, at = (i, r, up) => K.P(u + Math.cos(i / n * 6.2832) * r, y + up, w + Math.sin(i / n * 6.2832) * r), o = K.P(u, y + h + 1, w);
      for (let i = 0; i < 3; i++) { const a = i / 3 * 6.2832 + 0.5; K.pole(K.P(u + Math.cos(a) * 6, y - 1, w + Math.sin(a) * 6), K.P(u + Math.cos(a) * 2.6, y + h, w + Math.sin(a) * 2.6), 0.7, MAT.bronze); }
      K.set(MAT.bronze, -0.2); for (let i = 0; i < n; i++) { K.face(o, null, at(i, 2.4, h - 1), at(i + 1, 2.4, h - 1), at(i + 1, 5.6, h + 3), at(i, 5.6, h + 3)); }
      K.casts(false); K.face(K.P(u, y, w), MAT.dark, ...Array.from({ length: n }, (_, i) => at(i, 5.2, h + 2.4))); K.casts(true);
    };
    return { round, pennant, wagon, star, rounds, brazier };
  }

  // ── What stands and doesn't move, as pictures on the men's sheet ───────────
  // A tree at size sc, i which: the battlefield's own (siege-town.js, siege-trees.js) in the field's season, a date palm by
  // the 2D camps' painter (omen-camp-egypt.js).
  function tree(S, G, kind, sc, i) {
    const key = ['tree', kind, sc, i].join('|'), w = Math.ceil(98 * sc), h = Math.ceil(126 * sc), T = II.siegeTown.kit;
    if (kind === 'palm') return O.figure(S, key, [0, 0, w, h], [w / 2, h], r => { r.depth = new Int16Array(w * h); II.omenCampArt._kit.tree(r, II.battleFortArt.look('gallic', 2, 'med').P, { arid: true }, w >> 1, h - 1, sc, 11 + i * 37, G.season || 'Summer'); });
    const had = S.get(key); if (had) return had;
    const k = sc * { oak: 1.6, olive: 1.4, cypress: 1.25 }[kind], tw = Math.ceil(80 * k), up = Math.ceil(82 * k);
    const sp = T.sprite(tw, up, g => T.tree(g, tw / 2, 0, kind, k, c => c, { season: G.season || 'Summer', bare: !!G.winter && kind === 'oak', snow: (G.snow || 0) > 0.05, i }));
    return S.put(key, sp.cv.width, sp.cv.height, tw / 2 - sp.ox, up, g => g.drawImage(sp.cv, 0, 0));
  }
  // The trees that grow where this battle is fought, never those of the people encamped there: by its ground, its town's
  // climate (weather.js climateOf) and, with neither (the sandbox), whose land it is. [] on the steppe.
  const LAND = { arid: ['palm'], mediterranean: ['olive', 'cypress', 'olive', 'oak'], highland: ['oak'], northern: ['oak'] };
  const OF = { egyptian: 'arid', arab: 'arid', parthian: 'arid', numidian: 'arid', gallic: 'northern', germanic: 'northern', dacian: 'northern', steppe: 'northern', pontic: 'highland', caucasian: 'highland', illyrian: 'highland' };
  const STEPPE = ['scythia', 'sarmatia', 'maeotis'];
  function landTrees(stage, cover) {
    if (cover === 'forest') return LAND.northern;
    if (cover === 'sand') return LAND.arid;
    if (stage && (stage.province ? STEPPE.includes(stage.province) : stage.land === 'steppe')) return [];
    const climate = (stage && (stage.climate || OF[stage.land])) || 'mediterranean';
    return cover === 'scrub' && climate !== 'arid' ? ['olive', 'cypress'] : LAND[climate] || LAND.mediterranean;
  }
  // A people's grove, spots [u, w, size, which]: all of it where its own trees (home) grow; elsewhere,
  // and in open desert, half of it, on both hands of the rite, of the land's.
  const SHADE = { palm: [12, 26], oak: [16, 30], olive: [13, 24], cypress: [6, 24] };
  function grove(H, spots, home) {
    const G = H.X.G, kinds = landTrees(H.stage, G.cover), own = kinds.length === 1 && kinds[0] === home && G.cover !== 'sand';
    return !kinds.length ? [] : spots.filter((p, j) => own || j % 4 === 0 || j % 4 === 3).map(([u, w, sc, i], j) => { const kind = kinds[j % kinds.length]; return { pic: O.tree(H.Q.sheet, G, kind, sc, i), flip: u > 0 && kind === 'palm', u, w, shade: SHADE[kind], dark: kind === 'oak' ? 0.34 : 0.4 }; });
  }
  // A horse tethered, side on, by the 2D camp's painter (omen-camp-parthia.js); seed: its coat, its neck up or down.
  function horse(S, seed) {
    const paint = II.omenCampArt._kit.horse;
    return O.figure(S, 'horse|' + seed, [0, 0, 52, 36], [25, 34], r => { r.depth = new Int16Array(r.w * r.h); paint(r, 25, 33, 13, 1, seed); });
  }

  Object.assign(O, { things, arc, own, tree, landTrees, grove, horse });
})();

;
// js/omen-3d-rome.js
// ── The omens in 3D: Rome (docs/features/Implemented/omens-3d.md) ────────────────────────
// The marching camp at first light: streets of hide tents inside the turf bank, the general's tent, the sacred chickens
// let out of their cage before twelve heaps of grain, their keeper by them. What the hen does and when is the 2D rite's
// own plan (omen-rites-art.js). The stage: omen-3d-stage.js.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const O = II.omen3d.stage, { MAT, tent, band, stamp, hash, smooth, lerp, clamp, GATE, FRONT, SIDE, GU, GW1 } = O;
  const PRAE = [-226, 84], CAGE = [0, 14], HEAPS = 12, ARC = 92;
  const heapAt = i => { const q = i / (HEAPS - 1) * 2 - 1; return [ARC * q, -4 - 46 * (1 - q * q)]; };
  const henAt = i => { const p = heapAt(i); return [p[0] - 8.5 * clamp((5.5 - i) * 2, -1, 1), p[1] - 2]; };
  const FIRES = [[186, 22], [-268, 4], [250, -140], [-220, -130]];

  // Rome's camp.
  function* build(K, C, bare, T) {
    const { vex, towers, rack, pila, chest, cart, sack, jar, hearth, ring } = T;
    // ── the tents: streets running to the front rampart, pairs of rows back to back, their doors to the streets
    let k = 0;
    const T3 = { w: 38, d: 40, ridge: 28 }, rows = [];
    [-1, 1].forEach(s => { [112, 206, 252, 346, 392].forEach((u, i) => rows.push([s * u, (i === 0 || i === 2 || i === 4 ? 1 : 0) ? s : -s])); });
    for (const [u, out] of rows) {
      for (let i = 0; i < 5; i++) {
        const w = 118 + i * 50 + (hash(k * 5 + 1) - 0.5) * 5; k++;
        if (w > FRONT - 60) continue;
        // (out: its door toward the outer street, else the middle way's side)
        tent(K, u + (hash(k * 7) - 0.5) * 4, w, (out > 0 ? Math.PI : 0) + (hash(k * 3) - 0.5) * 0.09, T3, k);
        yield;
      }
      for (let i = 0; i < 3; i++) { k++; tent(K, u + (hash(k * 7) - 0.5) * 4, -178 - i * 50, (out > 0 ? Math.PI : 0) + (hash(k * 3) - 0.5) * 0.09, T3, k); yield; }
    }
    // (more along the sides, nearer the eye, at the view's edges)
    for (const [u, w] of [[300, 20], [300, 70], [346, 20], [-346, 60], [-346, 110], [352, -40], [-346, -40], [-346, 8], [398, 20], [-398, 20], [398, -40], [-398, -40]]) { k++; yield; tent(K, u, w, (u > 0 ? 0 : Math.PI) + (hash(k * 3) - 0.5) * 0.1, T3, k); }
    // ── the general's tent, walled, its door to the rite; his standard before it
    tent(K, PRAE[0], PRAE[1], Math.PI + 0.22, { w: 66, d: 78, ridge: 24, eave: 24, trim: true }, 99);
    vex(-176, 56, 58);
    vex(-34, FRONT - 40, 50); vex(34, FRONT - 40, 50);
    // ── the gate's two timber platforms, their ladders inside
    towers();
    yield;
    // ── shields leaning on a rail, javelins stacked, by the first tents
    rack(172, 66, 0.1, 5); rack(-300, 40, -0.2, 4); [[84, 128], [-84, 178], [84, 228], [-84, 278]].forEach(([u, w]) => rack(u, w, u > 0 ? -Math.PI / 2 : Math.PI / 2, 2));
    pila(226, 78); pila(-300, -8); pila(222, 14); pila(-78, 126); pila(80, 176); pila(-80, 226); pila(78, 276);
    // ── chests, a cook fire's stones
    chest(-190, 14, 0.3, 1); chest(-206, 22, -0.2, 0.8); chest(150, -96, 0.5, 1);
    // ── the mule cart with its sacks, the water jars by the fire
    cart(196, -46, 0.45);
    [[158, -34], [167, -28], [161, -22]].forEach(([u, w], i) => sack(u, w, i));
    [[204, 26], [211, 30], [208, 20], [-196, 34]].forEach(([u, w]) => jar(u, w));
    yield;
    FIRES.forEach(([u, w]) => hearth(u, w));
    // ── the rampart: a turf bank, its stakes on it, a gap for the gate; its sides running back past the eye
    yield* ring();
  }
  // The heaps of grain.
  function setting(K, C) { for (let i = 0; i < HEAPS; i++) { const [u, w] = heapAt(i); K.set(MAT.grain, 0.2); K.cone(u, w, C.h(u, w) - 0.3, 5.4, 4.2, 9, null); } }
  // The cage: a dome of wicker bars on a hoop, its door's bars their own so they lift away.
  function cage(K, C, door) {
    const [u, w] = CAGE, y = C.h(u, w), n = 18, r = 9.5, P = K.P, at = (a, q, up) => P(u + Math.cos(a) * r * q, y + up, w + Math.sin(a) * r * q);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, front = Math.sin(a) < -0.72;
      if (front !== door) continue;
      K.set(MAT.wicker, (hash(i) - 0.5) * 0.6);
      K.pole(at(a, 1, 0), at(a, 1, 9), 0.55, null); K.pole(at(a, 1, 9), at(a, 0.62, 14), 0.5, null); K.pole(at(a, 0.62, 14), at(a, 0.08, 16.5), 0.5, null);
    }
    if (!door) [[1, 0.6], [1, 9], [0.62, 14]].forEach(([q, up]) => { for (let i = 0; i < n; i++) K.pole(at(i / n * Math.PI * 2, q, up), at((i + 1) / n * Math.PI * 2, q, up), 0.6, null); });
  }

  // Rome's ways: how trodden a place is, 0–1 (u across, au its size; w toward the gate; jit a wander; v a slow noise).
  function ways(u, au, w, jit, v) {
    let t = 0.9 * band(u + jit * 0.5, -62, 62, 16);                          // the middle way
    [[158, 34], [299, 34], [440, 40]].forEach(([c, r]) => { t = Math.max(t, 0.72 * band(au + jit * 0.4, c - r, c + r, 14) * Math.max(smooth((w - 70) / 40), smooth((-120 - w) / 40))); });
    t = Math.max(t, 0.75 * band(w + jit * 0.6, 26, 96, 20) * smooth((SIDE - 40 - au) / 40));                      // the cross street
    t = Math.max(t, 0.7 * band(w + jit * 0.4, FRONT - 62, FRONT - 16, 12));                                        // inside the bank
    const rd = Math.hypot(u / 205, (w + 30) / 150) + jit * 0.006; t = Math.max(t, 0.95 * smooth((1.06 - rd) / 0.2));  // the rite's clearing
    return Math.max(t, 0.22 * smooth((v - 0.5) / 0.2));
  }
  // Strewn grain by the heaps.
  function strew(g, bare) {
    if (!bare) for (let i = 0; i < HEAPS; i++) { const [u, w] = heapAt(i); for (let j = 0; j < 16; j++) { const a = hash(i * 50 + j) * 7, r = 6 + hash(i * 71 + j) * 8; g.fillStyle = j % 3 ? '#d4a642' : '#f4d276'; g.fillRect(Math.round(u + Math.cos(a) * r + GU), Math.round(GW1 - (w + Math.sin(a) * r)), 1, 1); } }
  }
  // The rite's own pictures, as the 2D scene has them (omen-rites-art.js).
  const HP = { o: '#3a2e22', w: '#f2ecdc', s: '#c6baa2', t: '#a89a80', r: '#c82e22', R: '#961e18', y: '#eaaa2c', k: '#140e0a' };
  const BODY = ['o.........', 'to..ooo...', 'ttoowwwwo.', 'otwwwwwwwo', '.owwssswwo', '..owwwwwo.'], WING = ['.oo.', 'owwo', 'osso'], HEAD = ['.rr..', 'orro.', 'owkwy', 'owwwo', '.oR..'];
  const LEGS = [['.y...y..', 'yy..yy..'], ['..y.y...', '.yy.yy..']], HEAD_AT = { stand: [6, -3], peck: [8, 3], look: [5, -3] };
  const hen = (S, pose, step) => S.put('hen|' + pose + step, 18, 18, 7, 15, g => {
    const bx = 2, by = 7;
    stamp(g, BODY, HP, bx, by); stamp(g, [LEGS[step][0]], HP, bx + 1, by + 6); stamp(g, [LEGS[step][1]], HP, bx + 1, by + 7);
    if (pose === 'flap') stamp(g, WING, HP, bx + 2, by - 2);
    const h = HEAD_AT[pose] || HEAD_AT.stand; stamp(g, HEAD, HP, bx + h[0], by + h[1]);
  });
  const KEEPER = ['....ooo.....', '...ohhho....', '..ohhhsso...', '..ohssko....', '..ohsssSo...', '...osSSo....', '...oSSo.....', '..oCtTTo....', '.oCCtTTTo...', '.oCctTTTsso.', '.oCcTTTTo...', '.oCcTTTDo...', '.oCcBBBBo...', '.oCcTTTDo...', '.oCcTTTDo...', '..oCtTTDo...', '..oCtTTDo...', '..otTTTDDo..', '..oTTTTDDo..', '...oLLoLLo..', '...oLSoLSo..', '...oLSoLSo..', '...oLSoLSo..', '...oLSoLSo..', '..oFFo.oFFo.'];
  const KP = { o: '#281e16', h: '#402a18', s: '#d6a476', S: '#b08661', k: '#18100a', L: '#c99a6f', T: '#e2dac6', t: '#f2ecdc', D: '#b4aa92', C: '#8c2016', c: '#621610', B: '#6b3a14', F: '#6a4626' };
  const keeper = S => O.priest(S, 'keeper', 14, 27, 6, 26, g => stamp(g, KEEPER, KP, 0, 1));

  // The keeper by the cage, the hen's walk along the heaps: the 2D rite's plan (S.plan) at now.
  function rite(list, H, S, t, now) {
    const sh = H.Q.sheet, pl = S && S.plan, rt = pl ? now - S.startedAt : -1;
    list.push({ pic: keeper(sh), u: CAGE[0] - 19, w: CAGE[1] + 2, shade: [8, 6.5] });
    H.Q.open = rt > 140;
    const put = (u, w, face, pose, step) => list.push({ pic: hen(sh, pose, step & 1), flip: face < 0, u, w, ord: 2, shade: [5, 6], dark: 0.34 });
    let cursor = null;
    if (rt < 0) {
      const ph = Math.floor(t / 160);
      put(CAGE[0], CAGE[1], Math.floor(t / 2400) % 2 ? -1 : 1, ph % 9 === 0 || ph % 9 === 2 ? 'peck' : 'stand', 0);
    } else if (rt < 620) {
      const k = smooth((rt - 160) / 460), b = henAt(5.5);
      put(lerp(CAGE[0], b[0], k), lerp(CAGE[1], b[1], k), 1, 'stand', Math.floor(rt / 110));
    } else if (rt < pl.motionMs) {
      const g = pl.segs.find(s => rt >= s.t0 && rt < s.t1) || pl.segs[pl.segs.length - 1], k = (rt - g.t0) / (g.t1 - g.t0);
      const i = g.peck ? g.u0 : lerp(g.u0, g.u1, smooth(k)), p = henAt(i);
      put(p[0], p[1], g.peck ? (g.u0 >= 5.5 ? -1 : 1) : (g.u1 >= g.u0 ? 1 : -1), g.peck && !(Math.floor((rt - g.t0) / 90) % 2) ? 'peck' : 'stand', Math.floor(rt / 100));
      cursor = i;
    } else {
      const L = rt - pl.motionMs, [u, w] = henAt(pl.winIdx), f = pl.winIdx >= 5.5 ? -1 : 1;
      cursor = pl.winIdx;
      const bit = (du, dw, up, col, k) => list.push({ u: u + du, w: w + dw, up, col, k, ord: 4 }), GRAIN = [0.96, 0.82, 0.46];
      if (pl.sev === 'good') {                         // she eats, the grain flying
        put(u, w, f, Math.floor(L / (L < 1100 ? 110 : 520)) % 2 ? 'stand' : 'peck', 0);
        for (let g = 0; g < 14; g++) { const q = (L - g * 85) / 520; if (q > 0 && q < 1) bit(f * 9 + (hash(pl.seed + g) - 0.5) * 11 * q, -1, 4 * (1 - q) + Math.sin(q * Math.PI) * 4, GRAIN, 1.2); }
      } else if (pl.sev === 'bad') {                   // she turns from it, beating her wings
        const turned = L > 380;
        put(u - (turned ? f * 4 : 0), w, turned ? -f : f, L < 200 ? 'peck' : L > 420 && L < 1500 && Math.floor(L / 120) % 2 ? 'flap' : 'stand', 0);
        for (let k = 0; k < 5; k++) { const q = (L - 500 - k * 210) / 1400; if (q > 0 && q < 1) bit((hash(pl.seed + k * 7) - 0.5) * 18 + Math.sin(q * 9 + k) * 3, 0, 16 * (1 - q), [0.93, 0.9, 0.84], 1.3); }
      } else {                                         // a peck, then she looks about her
        put(u, w, L < 900 ? f : Math.floor((L - 900) / 800) % 2 ? f : -f, L < 220 ? 'peck' : 'look', 0);
        if (L > 120 && L < 700) bit(f * 8, -1, 7, GRAIN, 1.2);
      }
    }
    if (S && S.onCursor) S.onCursor(cursor, now);
  }

  II.omen3d.PEOPLE.rome = {
    build, setting, cage, ways, strew, strewAtSea: true, rite, hour: 'First light',
    fires: FIRES.map(([u, w]) => ({ u, w, up: 1, r: 165, smoke: true })),
    // the camera in the camp: what it looks at (w, u), its slant and distance, how far its look is tilted up
    view: { w: 74, u: 0, pitch: 0.255, dist: 330, tilt: 0.055 },
    // first light: the land's light, the sky's three tones, the fires' colour (bluer and darker than the battle's dawn)
    morning: { light: [0.64, 0.61, 0.72], hor: [0.84, 0.62, 0.5], mid: [0.43, 0.42, 0.55], top: [0.16, 0.22, 0.38], fire: [1.15, 0.62, 0.24] },
    rest: 620,                                          // (ms the camera stays in the sky while the hour turns)
    signOn: i => heapAt(i).concat(7),                   // (a sign stands over its heap: u, w, up)
    leanTo: i => heapAt(i)[0],                          // (the camera leans to the heap taken)
  };
})();

;
// js/omen-3d-pontus.js
// ── The omens in 3D: Pontus (docs/features/Implemented/omens-3d.md) ──────────────────────
// The king's camp before dawn: pavilions in linen, blue and undyed wool in good order, bronze fire bowls; the magus by
// Mithra's fire, and twelve stars over the camp, each a sign: the last falling star strikes one. What falls and when is
// the 2D rite's own plan (omen-rites-pontus.js). The stage: omen-3d-stage.js.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const O = II.omen3d.stage, { MAT, hash, smooth, lerp, clamp, stamp, band, GATE, FRONT, SIDE } = O;
  const PAV = [-226, 92], ALTAR = [14, 12], MAGUS = [-12, 9], EYE = -322;

  // ── The camp ───────────────────────────────────────────────────────────────
  // The star over the crescent, the king's mark, r px across its half; E(x, up): its place on what bears it.
  function mark(K, E, r, m) {
    const n = 7, a0 = Math.PI * 1.1, a1 = Math.PI * 1.9, out = i => { const a = lerp(a0, a1, i / n); return [Math.cos(a) * r, Math.sin(a) * r + r * 0.25]; }, inn = i => { const a = lerp(a0, a1, i / n); return [Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.62 + r * 0.1]; };
    K.casts(false);
    for (let i = 0; i < n; i++) K.face(null, m, E(...out(i)), E(...out(i + 1)), E(...inn(i + 1)), E(...inn(i)));
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4, R = r * (i % 2 ? 0.42 : 0.62), t = r * 0.13, c = Math.cos(a), s = Math.sin(a), y = r * 0.35; [1, -1].forEach(q => { K.face(null, m, E(q * c * R, y + q * s * R), E(-q * s * t, y + q * c * t), E(0, y)); K.face(null, m, E(0, y), E(q * s * t, y - q * c * t), E(q * c * R, y + q * s * R)); }); }
    K.casts(true);
  }
  // A soldiers' pavilion: four walls, a roof sweeping up to its pole, a band of another cloth at the eave; its door toward
  // its own near end, a lamp behind it or none.
  function pavilion(K, u, w, rr, cloth, trim, k, lamp) {
    const M = K.local(u, w, rr), s = 18, e = 13, top = 34, mid = M(0, 14, 0), Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], v = (hash(k * 31 + 7) - 0.5) * 0.6;
    for (let i = 0; i < 4; i++) {
      const a = Q[i], b = Q[(i + 1) % 4], at = (q, r, up) => M(q[0] * r, up, q[1] * r);
      K.set(cloth, v); K.face(mid, null, at(a, s, -4), at(b, s, -4), at(b, s, e), at(a, s, e));
      K.face(mid, null, at(a, s + 3, e - 1), at(b, s + 3, e - 1), at(b, s * 0.5, e + 8.5), at(a, s * 0.5, e + 8.5));
      K.face(mid, null, at(a, s * 0.5, e + 8.5), at(b, s * 0.5, e + 8.5), at(b, 0.8, top), at(a, 0.8, top));
      K.casts(false); K.set(trim, 0.2); K.face(mid, null, at(a, s + 3.1, e - 5), at(b, s + 3.1, e - 5), at(b, s + 3.1, e - 1), at(a, s + 3.1, e - 1)); K.casts(true);
      K.pole(at(a, s + 3, e - 1), at(a, s + 11, 0.5), 0.35, MAT.rope); K.pole(at(a, s + 11, -1), at(a, s + 11.5, 2.5), 0.6, MAT.stake);
    }
    K.casts(false);
    K.face(mid, lamp ? MAT.lamp : MAT.dark, M(-s - 0.5, -2, -5), M(-s - 0.5, -2, 5), M(-s - 0.5, e - 2, 3.4), M(-s - 0.5, e - 2, -3.4));
    K.set(cloth, 0.8); [-1, 1].forEach(q => K.face(mid, null, M(-s - 0.8, -2, q * 5), M(-s - 5, -2, q * 9), M(-s - 0.8, e - 2, q * 3.6)));
    K.casts(true);
    K.pole(M(0, top - 3, 0), M(0, top + 4, 0), 0.7, MAT.stake);
  }
  // The king's pavilion: round, its panels linen and blue by turns, a gilded band, the star at its top; an awning to its door.
  function royal(K, C, u, w, rr) {
    const M = K.local(u, w, rr), n = 16, R = 40, e = 25, top = 58, mid = M(0, 20, 0), at = (i, r, up) => { const a = (i - 0.5) / n * Math.PI * 2 + Math.PI; return M(Math.cos(a) * r, up, Math.sin(a) * r); };
    for (let i = 0; i < n; i++) {
      K.set(i % 2 ? MAT.cloth2 : MAT.canvas, 0.3);
      if (i) K.face(mid, null, at(i, R, -4), at(i + 1, R, -4), at(i + 1, R, e), at(i, R, e));
      K.face(mid, null, at(i, R + 4, e - 1), at(i + 1, R + 4, e - 1), at(i + 1, R * 0.52, e + 13), at(i, R * 0.52, e + 13));
      K.face(mid, null, at(i, R * 0.52, e + 13), at(i + 1, R * 0.52, e + 13), at(i + 1, 1, top), at(i, 1, top));
      K.casts(false); K.face(mid, MAT.gold, at(i, R + 4.1, e - 3), at(i + 1, R + 4.1, e - 3), at(i + 1, R + 4.1, e - 0.8), at(i, R + 4.1, e - 0.8));
      K.set(i % 2 ? MAT.canvas : MAT.cloth2, 0.3); K.face(mid, null, at(i, R + 4, e - 3), at(i + 1, R + 4, e - 3), M(Math.cos(i / n * Math.PI * 2 + Math.PI) * (R + 4), e - 9, Math.sin(i / n * Math.PI * 2 + Math.PI) * (R + 4))); K.casts(true);
      if (i % 2) { K.pole(at(i, R + 4, e - 1), at(i, R + 20, 0.5), 0.4, MAT.rope); K.pole(at(i, R + 20, -1), at(i, R + 20.6, 3), 0.7, MAT.stake); }
    }
    K.casts(false); K.face(mid, MAT.lamp, at(0, R - 1, -3), at(1, R - 1, -3), at(1, R - 1, e - 1), at(0, R - 1, e - 1)); K.casts(true);
    [-1, 1].forEach(s => { K.pole(M(-R - 26, -2, s * 11), M(-R - 26, 21, s * 11), 0.9, MAT.stake); K.set(MAT.cloth2, 0.5); K.face(M(-R - 10, 0, 0), null, M(-R + 1, e - 1, 0), M(-R - 27, 22.5, 0), M(-R - 27, 20, s * 13), M(-R + 1, e - 4, s * 13)); });
    K.pole(M(0, top - 4, 0), M(0, top + 9, 0), 0.9, MAT.stake);
    mark(K, (x, up) => { const p = M(0, top + 13 + up, 0), q = K.P(0, 0, 0); return [p[0], p[1], p[2] + (K.P(1, 0, 0)[2] - q[2]) * x]; }, 5.5, MAT.gold);
  }
  // Shields of bronze on a rail, the king's mark on each.
  function shields(K, u, w, rr, n) {
    const M = K.local(u, w, rr), hw = n * 8;
    [-hw, hw].forEach(a => K.pole(M(a, -2, 0), M(a, 12, 0), 0.7, MAT.stake)); K.pole(M(-hw - 2, 11, 0), M(hw + 2, 11, 0), 0.6, MAT.stake);
    for (let i = 0; i < n; i++) {
      const a0 = -hw + 8 + i * 16, S = (x, y, d) => M(a0 + x, 7.4 + y, -3.6 + (y + 7) * 0.24 - (d || 0)), N = 12, p = (j, r) => [Math.cos(j / N * 6.2832) * r, Math.sin(j / N * 6.2832) * r], o = M(a0, 7, 6);
      K.set(MAT.bronze, (hash(i * 11 + Math.round(u)) - 0.5) * 0.4);
      for (let j = 0; j < N; j++) { K.face(o, null, S(...p(j, 7.2), 0), S(...p(j + 1, 7.2), 0), S(...p(j + 1, 5), 1.2), S(...p(j, 5), 1.2)); K.face(o, null, S(...p(j, 5), 1.2), S(...p(j + 1, 5), 1.2), S(0, 0, 1.8)); }
      mark(K, (x, y) => S(x, y, 2.1), 4.2, MAT.cloth2);
    }
  }
  // Sarissas stood together, twice a man's height and more.
  function pikes(K, C, u, w) {
    const y = C.h(u, w), n = 8;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + 0.2, c = Math.cos(a), s = Math.sin(a), at = q => K.P(u + c * lerp(10, -4.5, q), y - 1 + q * 66, w + s * lerp(10, -4.5, q)); K.pole(at(0), at(0.95), 0.5, i % 2 ? MAT.stake : MAT.leather); K.pole(at(0.95), at(1.03), 0.85, MAT.stone); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, b = (i + 1) / 6 * Math.PI * 2; K.pole(K.P(u + Math.cos(a) * 2.6, y + 33, w + Math.sin(a) * 2.6), K.P(u + Math.cos(b) * 2.6, y + 33, w + Math.sin(b) * 2.6), 0.6, MAT.rope); }
  }
  // The fence on the bank: posts, and wands woven between them.
  const fence = K => (at, len) => {
    const n = Math.max(1, Math.round(len / 15));
    for (let i = 0; i < n; i++) {
      const a = i / n * len, b = (i + 1) / n * len, h = 23 + hash(i * 5 + Math.round(len)) * 2.5, h2 = 23 + hash(i * 5 + 5 + Math.round(len)) * 2.5, o = at((a + b) / 2, 0, 15);
      K.pole(at(a, 2.5, 8), at(a, 2.5, h + 5), 1.4, MAT.stake);
      K.set(MAT.wicker, (hash(i * 17) - 0.5) * 0.8);
      const bow = i % 2 ? 1 : -1, m = (a + b) / 2;
      K.face(null, null, at(a, 2.5, 10), at(m, 2.5 + bow, 10), at(m, 2.5 + bow, (h + h2) / 2), at(a, 2.5, h)); K.face(null, null, at(m, 2.5 + bow, 10), at(b, 2.5, 10), at(b, 2.5, h2), at(m, 2.5 + bow, (h + h2) / 2));
    }
  };
  function altar(K, C) {
    const M = K.local(ALTAR[0], ALTAR[1], 0), B = (h, y0, y1, t) => K.block(M, -h, h, y0, y1, -h, h, null, t);
    K.set(MAT.marble, -0.3); B(13, -3, 2.4); K.set(MAT.marble, 0.2); B(9.5, 2.4, 5); K.set(MAT.marble, 0); B(5, 5, 14, 0.9); K.set(MAT.marble, 0.4); B(6.4, 14, 15.6); B(8, 15.6, 18);
    K.casts(false); K.face(M(0, 0, 0), MAT.dark, M(-6, 18.2, -6), M(6, 18.2, -6), M(6, 18.2, 6), M(-6, 18.2, 6));
    [[0, 0.7], [1.9, 2.6], [-1.7, 2.2]].forEach(([d, r]) => K.pole(M(-5, 18.6 + r * 0.4, d), M(5, 18.8 + r * 0.4, -d), 1, MAT.stake)); K.casts(true);
  }

  function* build(K, C, bare, T) {
    let k = 0;
    // (nothing between the eye and the rite: how far aside a place must be to be out of the way)
    const clear = (u, w) => w > 60 || Math.abs(u) > Math.max(0, w - EYE) * 0.8 + 50;
    for (let j = 0; j < 4; j++) for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      if (i === 3) continue;                         // (the street between the quarters)
      const u = s * (100 + i * 45), w = 142 + j * 57; k++;
      if (w > FRONT - 62 || Math.abs(u) > SIDE - 36) continue;
      if (s < 0 && j === 0 && i < 5 && i > 1) continue;      // (the king's own ground)
      const q = i < 3 ? 0 : i < 7 ? 1 : 2, cloth = [MAT.canvas, MAT.cloth2, MAT.cloth3][q], trim = [MAT.cloth2, MAT.canvas, MAT.cloth2][q];
      pavilion(K, u + (hash(k * 7) - 0.5) * 4, w + (hash(k * 5 + 1) - 0.5) * 5, Math.PI / 2 + (hash(k * 3) - 0.5) * 0.12, cloth, trim, k, hash(k * 41) > 0.55);
      if (k % 3 === 0) yield;
    }
    for (const [u, w] of [[300, 6], [300, 62], [346, 34], [-330, 24], [-376, 60], [392, 0], [-392, -14], [-430, 96], [440, 50]]) { k++; if (clear(u, w)) pavilion(K, u, w, u > 0 ? 0.1 : Math.PI - 0.1, k % 2 ? MAT.cloth2 : MAT.canvas, k % 2 ? MAT.canvas : MAT.cloth2, k, k % 3 === 0); yield; }
    royal(K, C, PAV[0], PAV[1], Math.PI - 0.62 + 0.4); yield;
    const flag = (u, w, h) => T.vex(u, w, h, MAT.cloth2, E => { mark(K, E, 5.4, MAT.gold); });
    flag(-172, 46, 60); flag(-34, FRONT - 40, 52); flag(34, FRONT - 40, 52);
    T.towers(); yield;
    shields(K, 176, 60, 0.12, 4); shields(K, -296, 60, -0.2, 3); shields(K, 96, 118, 0, 2);
    [[214, 88], [236, 30], [-292, 14], [-84, 116], [82, 214], [-82, 272]].forEach(p => pikes(K, C, p[0], p[1])); yield;
    T.chest(-184, 10, 0.3, 1); T.chest(-200, 20, -0.2, 0.8); T.cart(204, -40, 0.5);
    [[150, -22], [156, -16], [162, -24], [153, -30], [168, -17], [-196, 36], [-203, 40]].forEach(([u, w]) => T.jar(u, w));
    [[172, -34], [178, -28]].forEach(([u, w], i) => T.sack(u, w, i));
    FIRES.forEach(f => { if (f.bowl) { if (!f.tower && !f.altar) T.brazier(f.u, f.w, f.up - 2); } else T.hearth(f.u, f.w); });
    yield;
    yield* T.ring(fence(K));
  }
  // The fires: the altar's (its flame a good size), the bowls along the way, the torches on the gate, the cook fires. r: how
  // far each lights, px.
  const FIRES = [
    { u: ALTAR[0], w: ALTAR[1], up: 19, bowl: true, altar: true, r: 210, k: 1.35 },
    { u: -66, w: 128, up: 21, bowl: true, r: 150 }, { u: 66, w: 128, up: 21, bowl: true, r: 150 }, { u: -54, w: 246, up: 21, bowl: true, r: 130 }, { u: 54, w: 246, up: 21, bowl: true, r: 130 },
    { u: -170, w: 14, up: 21, bowl: true, r: 150 },
    { u: 190, w: 10, up: 1, r: 170, smoke: true }, { u: -270, w: -8, up: 1, r: 150, smoke: true }, { u: 250, w: 118, up: 1, r: 150, smoke: true }, { u: -246, w: 232, up: 1, r: 150, smoke: true },
    { u: -O.TOWER[0] + 8, w: O.TOWER[1] - 8, up: O.TOWER[2] + 1, bowl: true, tower: true, r: 130, k: 0.7 }, { u: O.TOWER[0] - 8, w: O.TOWER[1] - 8, up: O.TOWER[2] + 1, bowl: true, tower: true, r: 130, k: 0.7 },
  ];
  // How trodden the ground is.
  function ways(u, au, w, jit, v) {
    let t = 0.9 * band(u + jit * 0.5, -52, 52, 16);
    t = Math.max(t, 0.75 * band(au + jit * 0.4, 208, 262, 14) * smooth((w - 60) / 40));
    [[113, 12], [170.5, 11], [227.5, 11], [284.5, 11]].forEach(([c, r]) => { t = Math.max(t, 0.62 * band(w + jit * 0.35, c - r, c + r, 9) * smooth((SIDE - 40 - au) / 40)); });
    t = Math.max(t, 0.7 * band(w + jit * 0.4, FRONT - 62, FRONT - 16, 12));
    const rd = Math.hypot(u / 200, (w + 30) / 158) + jit * 0.006; t = Math.max(t, 0.95 * smooth((1.06 - rd) / 0.2));
    return Math.max(t, 0.22 * smooth((v - 0.5) / 0.2));
  }
  // The ring drawn in ash about the fire, that none may step over; a cloth for the magus to stand on.
  function strew(g, bare) {
    if (bare) return;
    const X = u => Math.round(u + O.GU), Y = w => Math.round(O.GW1 - w);
    for (const [r, s] of [[47, 700], [43, 600]]) for (let i = 0; i < s; i++) { const a = i / s * 6.2832; if (hash(i * 7 + r) < 0.2) continue; g.fillStyle = hash(i * 3 + r) > 0.5 ? 'rgba(206,198,182,0.85)' : 'rgba(176,166,148,0.8)'; g.fillRect(X(2 + Math.cos(a) * r + (hash(i + r) - 0.5) * 1.4), Y(12 + Math.sin(a) * r * 0.86), 1, 1); }
    const x0 = X(-28), y0 = Y(22), w = 26, h = 26;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(x, y, w - 1 - x, h - 1 - y), d = Math.abs(x - 12.5) + Math.abs(y - 12.5); g.fillStyle = e === 0 ? '#c4a35e' : e < 3 ? '#7a2434' : e === 3 ? '#c4a35e' : d < 4 ? '#d8c288' : d < 6 ? '#7a2434' : (x + y) % 6 === 0 ? '#3b78ac' : '#20507e'; g.fillRect(x0 + x, y0 + y, 1, 1); }
  }

  // ── The magus ──────────────────────────────────────────────────────────────
  const PAL = { o: '#281e16', C: '#eae4d4', c: '#beb6a2', s: '#d8a878', S: '#b08660', k: '#18100a', b: '#3e2c20', B: '#5a4230', W: '#eee8d8', w: '#c2baa6', d: '#a29a86', R: '#1a5a9a', r: '#123f70', T: '#2a70b4', G: '#d4aa48', F: '#6a4626' };
  const FOOT = ['..oRwWWwWo....', '..oRwWWwWo....', '..oRwWWwWWo...', '..oRwWWwWWo...', '..orwWWwWWo...', '..orwWWwWWWo..', '..orGGGGGGGo..', '...ooFo.oFFo..'];
  const HEAD = ['....oooo......', '...oCCCCo.....', '...oCCCcCo....', '...oCCCcCo....', '..oCCCCcCo....', '..oGGGGGGo....', '..oCCsssso....', '..oCCskssSo...', '..oCcbssbo....', '..oCcbbbBo....', '...oobbBbo....'];
  const IDLE = HEAD.concat(['...oWWbbWo....', '..oRWWWWWWo...', '..oRwWWWWWWo..', '..oRwWWWwwWWo.', '.oRRwWWWooWWss', '.oRrwWWWo.ooso', '.oRrTTTTo.....', '.oRrTGTTo.....'], FOOT);
  const RAISE = HEAD.map((r, i) => r.slice(0, 10) + (i < 1 ? '.oo.' : i < 3 ? 'osso' : i < 6 ? 'oWWo' : i < 9 ? 'oWwo' : 'WWwo')).concat(['...oWWbbWWWwo.', '..oRWWWWWWwo..', '..oRwWWWWWo...', '..oRwWWWwo....', '.oRRwWWWo.....', '.oRrwWWWo.....', '.oRrTTTTo.....', '.oRrTGTTo.....'], FOOT);
  const magus = (S, up) => O.priest(S, 'magus' + (up ? 1 : 0), 16, 29, 6, 28, g => stamp(g, up ? RAISE : IDLE, PAL, 1, 1));

  // ── The night sky ──────────────────────────────────────────────────────────
  const PVS = `#version 300 es
in vec3 aD; in vec3 aS; uniform mat4 uVP; uniform vec3 uEye; uniform vec2 uVw; uniform float uT, uPx; out float vA; flat out float vW;
void main() { vec4 p = uVP * vec4(uEye + aD * 9000.0, 1.0); vec2 c = (floor((p.xy / p.w * 0.5 + 0.5) * uVw / uPx) + 0.5) * uPx; gl_Position = vec4((c / uVw * 2.0 - 1.0) * p.w, p.w * 0.999999, p.w); gl_PointSize = aS.x * uPx;
  vA = aS.y * (0.8 + 0.2 * sin(uT * (0.7 + aS.z) + aS.z * 40.0)) * smoothstep(0.07, 0.24, aD.y); vW = aS.z; }`;
  const PFS = `#version 300 es
precision highp float; in float vA; flat in float vW; uniform float uK; out vec4 o; void main() { o = vec4(mix(vec3(0.76, 0.84, 1.0), vec3(1.0, 0.93, 0.8), step(0.8, vW)), vA * uK); }`;
  // What falls and what shines: each between two places on the screen (px), drawn in the picture's own whole px.
  const QVS = `#version 300 es
in vec2 aC; in vec4 aAB; in vec2 aK; in vec4 aCol; uniform vec2 uVw; flat out vec4 vAB; flat out vec2 vK; flat out vec4 vCol; void main() { vAB = aAB; vK = aK; vCol = aCol; gl_Position = vec4(aC / uVw * 2.0 - 1.0, 0.999999, 1.0); }`;
  const QFS = `#version 300 es
precision highp float; flat in vec4 vAB; flat in vec2 vK; flat in vec4 vCol; uniform float uPx, uK; out vec4 o;
void main() {
  vec2 p = (floor(gl_FragCoord.xy / uPx) + 0.5) * uPx, A = (floor(vAB.xy / uPx) + 0.5) * uPx, e = vAB.zw - vAB.xy; float a = 0.0; vec3 c = vCol.rgb; int k = int(vK.y + 0.5);
  if (k < 2) { float q = clamp(dot(p - vAB.xy, e) / max(1.0, dot(e, e)), 0.0, 1.0), d = distance(p, vAB.xy + e * q), w = k == 0 ? vK.x * (1.0 - 0.5 * q) : vK.x * (0.8 + 1.6 * q); a = pow(1.0 - q, k == 0 ? 1.1 : 0.8) * clamp((w + 0.5 * uPx - d) / (k == 0 ? uPx : w), 0.0, 1.0); c = mix(vec3(1.0, 0.99, 0.95), c, min(1.0, q * 1.6)); }
  else if (k == 2) { vec2 m = abs(p - A) / uPx; float hi = max(m.x, m.y), lo = min(m.x, m.y); a = hi < 0.6 ? 1.0 : lo < 0.6 && hi < vK.x + 0.6 ? 0.62 * (1.0 - (hi - 1.0) / (vK.x + 0.4)) : hi < 1.6 && vK.x > 2.5 ? 0.4 : 0.0; }
  else if (k == 3) { float d = abs(distance(p, vAB.xy) - vK.x); a = clamp(1.4 - d / uPx, 0.0, 1.0); }
  else { float d = distance(p, vAB.xy) / vK.x; a = d < 1.0 ? (1.0 - d) * (1.0 - d) : 0.0; }
  a *= vCol.a * uK; if (a < 0.01) discard; o = vec4(c, a);
}`;
  const N = 12, FALL = 950, NQ = 160, UP = 14;
  // The 2D rite's sky, in its art px, on this one: how far round and how high (radians). Its stars, its falling stars.
  const R2 = () => II.omenRiteArt.comet, wide = asp => Math.min(0.56, Math.atan(Math.tan(20 * Math.PI / 180) * asp) * 0.84);
  function skyOf(H) {
    const cam = H.X.cam, asp = cam.vw / Math.max(1, cam.vh), kx = wide(asp) / 150, sg = R2().signs;
    return { at: (x, y) => [(x - 88) * kx, (-70 - y) * 0.0063 + 0.012], stars: sg.map(s => [s[0], s[1] - UP]) };
  }
  // A place in the sky as the camp's camera has it: the way to it.
  const YAW = Math.PI / 2, dirOf = ([az, el]) => [Math.sin(YAW + az) * Math.cos(el), Math.sin(el), -Math.cos(YAW + az) * Math.cos(el)];
  function sky(X) {
    const gl = X.gl, kit = X.kit, n = 1700, d = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) { const a = hash(i * 3 + 1) * 6.2832, milky = i > 760, el = milky ? clamp(0.75 + 0.5 * Math.sin(a - 0.7) + (hash(i * 5) + hash(i * 7) - 1) * 0.28, 0.06, 1.5) : Math.asin(0.07 + 0.9 * hash(i * 3 + 2)), b = hash(i * 3 + 3);
      d.set([Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el), b > 0.975 && !milky ? 2 : 1, milky ? 0.3 + b * 0.4 : 0.45 + b * b * 0.55, hash(i * 11 + 5)], i * 6); }
    const P = kit.program(gl, PVS, PFS), Q = kit.program(gl, QVS, QFS), q = new Float32Array(NQ * 72), qb = kit.buffer(gl, q, true);
    return { n, P, Q, q, qb, va: kit.vao(gl, P, kit.buffer(gl, d), [['aD', 3, 0], ['aS', 3, 3]], 6, null), qva: kit.vao(gl, Q, qb, [['aC', 2, 0], ['aAB', 4, 2], ['aK', 2, 6], ['aCol', 4, 8]], 12, null) };
  }
  // Drawn after all that stands (over nothing of it: the camp and the hills hide the sky). nk: how much of the night is left.
  function drawSky(H, m, S, nk, t) {
    const X = H.X, gl = X.gl, Y = H.sky3 || (H.sky3 = sky(X)), rw = X.cv.width, rh = X.cv.height, px = Math.max(2, Math.round(rh / 430)), VP = m.VP, K = skyOf(H);
    if (nk <= 0.004) return { cursor: null };
    let o = 0;
    const scr = d => { const x = m.eye[0] + d[0] * 9000, y = m.eye[1] + d[1] * 9000, z = m.eye[2] + d[2] * 9000, w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15]; return w <= 0 ? null : [((VP[0] * x + VP[4] * y + VP[8] * z + VP[12]) / w + 1) / 2 * rw, ((VP[1] * x + VP[5] * y + VP[9] * z + VP[13]) / w + 1) / 2 * rh]; };
    const at = (x, y) => scr(dirOf(K.at(x, y)));
    const quad = (A, B, size, kind, col, a) => {
      if (!A || !B || a <= 0.01 || o + 72 > Y.q.length) return;
      const r = (kind === 2 ? (size + 2) * px : kind === 1 ? size * 2.6 + px * 2 : size + px * 2), l = Math.hypot(B[0] - A[0], B[1] - A[1]), e = l > 0.01 ? [(B[0] - A[0]) / l, (B[1] - A[1]) / l] : [1, 0], f = [-e[1], e[0]];
      const c = [[A[0] - e[0] * r - f[0] * r, A[1] - e[1] * r - f[1] * r], [B[0] + e[0] * r - f[0] * r, B[1] + e[1] * r - f[1] * r], [B[0] + e[0] * r + f[0] * r, B[1] + e[1] * r + f[1] * r], [A[0] - e[0] * r + f[0] * r, A[1] - e[1] * r + f[1] * r]];
      [0, 1, 2, 0, 2, 3].forEach(i => { Y.q.set([c[i][0], c[i][1], A[0], A[1], B[0], B[1], size, kind, col[0], col[1], col[2], a], o); o += 12; });
    };
    const D = (() => { const l = Math.hypot(0.48, 1); return [-0.48 / l, 1 / l]; })();
    const pl = S && S.plan, rt = pl ? performance.now() - S.startedAt : -1, win = pl ? pl.winIdx : -1, pair = win >= N - 1 ? win - 1 : win + 1, landed = pl && rt >= pl.motionMs;
    const star = (p, f, col, n) => { quad(p, p, n || 3, 2, col || [0.92, 0.94, 1], Math.min(1, 0.6 + 0.4 * f)); };
    const streak = (g, q) => { const hx = g.x0 + D[0] * g.dist * q, hy = g.y0 + D[1] * g.dist * q, len = g.len * Math.min(1, q * 3) * 1.5, fade = Math.min(1, q * 5, (1 - q) * 3); quad(at(hx, hy), at(hx - D[0] * len, hy - D[1] * len), px * (g.b > 0.6 ? 1.1 : 0.6), 0, [0.7, 0.8, 1], (0.65 + 0.35 * g.b) * fade); return [hx, hy]; };
    let cursor = null, flash = 0;
    K.stars.forEach(([x, y], i) => { if (landed && (i === win || (pl.sev === 'weird' && i === pair))) return; star(at(x, y), 0.8 + 0.3 * Math.sin(t * 0.0021 + i * 2.7), null, 3); });
    if (!pl) {                                       // (at rest: now and then one falls)
      const n = Math.floor(t / 3400), q = (t % 3400) / 620; if (q < 1) { let h = n * 7919 + 13; const r = () => ((h = (Math.imul(h, 48271) + 11) >>> 0) % 10007) / 10007; streak({ x0: -40 + r() * 260, y0: -122 + r() * 26, dist: 26 + r() * 14, len: 12 + r() * 8, b: r() }, q); }
    } else {
      let newest = -1;
      pl.mets.forEach(g => { const q = (rt - g.t0) / g.dur; if (q < 0 || q >= 1) return; const [hx, hy] = streak(g, q); if (g.t0 > newest) { const i = K.stars.findIndex(s => Math.abs(s[0] - hx) < 9 && Math.abs(s[1] - hy) < 9); if (i >= 0) { cursor = i; newest = g.t0; } } });
      const st = K.stars[win], dist = Math.max(20, (st[1] + 128) / D[1]), A = at(...st);
      const ball = (x, y, len, k) => { const p = at(x, y), b = at(x - D[0] * len, y - D[1] * len); quad(p, b, px * 2.2 * k, 1, [1, 0.55, 0.2], 0.95); quad(p, p, px * 11 * k, 4, [1, 0.72, 0.36], 0.75); quad(p, p, px * 3.2 * k, 4, [1, 0.97, 0.86], 1); quad(p, p, 2, 2, [1, 0.98, 0.9], 1); };
      if (!landed) {
        const e = rt - (pl.motionMs - FALL);
        if (e >= 0) {
          const k = Math.min(1, e / FALL), q = k * k, x = st[0] - D[0] * dist * (1 - q), y = st[1] - D[1] * dist * (1 - q), len = 10 + 30 * Math.min(1, k * 2);
          flash = 0.55 * k;
          if (pl.sev === 'weird' && k > 0.7) { const v = K.stars[pair], s2 = (k - 0.7) / 0.3; ball(x, y, len * 0.8, 0.8); ball(x + (v[0] - st[0]) * s2, y + (v[1] - st[1]) * s2, len * 0.8, 0.8); } else ball(x, y, len, 1);
          if (k > 0.6) cursor = win;
        }
      } else {
        const L = rt - pl.motionMs, ring = p => { if (L < 620) { quad(p, p, px * (3 + L / 24), 3, [1, 0.93, 0.75], 0.9 * (1 - L / 620)); quad(p, p, px * 16, 4, [1, 0.8, 0.5], 0.8 * (1 - L / 620)); } };
        cursor = win; flash = Math.max(0, 1 - L / 620); ring(A);
        const bits = (n, sp, col, dy) => { for (let i = 0; i < n; i++) { const q = (L * sp + i / n) % 1, p = at(st[0] + (dy < 0 ? Math.sin(i * 2.1 + L * 0.003) * 3 : (i - n / 2 + 0.5) * 1.2), st[1] + (dy < 0 ? -2 : 2) + q * dy); quad(p, p, 0, 2, col, 0.9 * (1 - q)); } };
        if (pl.sev === 'good') { star(A, 1.4, [1, 0.88, 0.5], 5); quad(A, A, px * 9, 4, [1, 0.8, 0.42], 0.4 + 0.06 * Math.sin(L * 0.006)); bits(7, 0.0006, [1, 0.84, 0.46], -14); }
        else if (pl.sev === 'bad') { star(A, 0.9, [0.92, 0.26, 0.19], 4); quad(A, A, px * 8, 4, [0.8, 0.16, 0.1], 0.38); bits(7, 0.00045, [0.86, 0.26, 0.16], 17); }
        else { const on = Math.floor(L / 260) % 2, B = at(...K.stars[pair]); ring(B); star(A, 1, on ? [1, 1, 0.97] : [0.74, 0.6, 1], on ? 5 : 3); star(B, 1, on ? [0.74, 0.6, 1] : [1, 1, 0.97], on ? 3 : 5); }
      }
    }
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE); gl.depthMask(false);
    gl.useProgram(Y.P.p); let u = Y.P.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uEye, m.eye); gl.uniform2f(u.uVw, rw, rh); gl.uniform1f(u.uT, t / 1000); gl.uniform1f(u.uPx, px); gl.uniform1f(u.uK, nk);
    gl.bindVertexArray(Y.va); gl.drawArrays(gl.POINTS, 0, Y.n);
    if (o) { gl.useProgram(Y.Q.p); u = Y.Q.u; gl.uniform2f(u.uVw, rw, rh); gl.uniform1f(u.uPx, px); gl.uniform1f(u.uK, nk); gl.bindBuffer(gl.ARRAY_BUFFER, Y.qb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Y.q.subarray(0, o)); gl.bindVertexArray(Y.qva); gl.drawArrays(gl.TRIANGLES, 0, o / 12); }
    gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.depthMask(true);
    H.flash = flash;
    return { cursor };
  }

  II.rts.view3d.kit.prepare(PVS, PFS);   // (compiled with the battle's own: battle-rts-3d.js warm)
  II.rts.view3d.kit.prepare(QVS, QFS);

  II.omen3d.PEOPLE.pontic = {
    build, setting: altar, ways, strew, strewAtSea: true, fires: FIRES, hour: 'Before dawn', dark: true,
    view: { w: 74, u: 0, pitch: 0.215, dist: 396, tilt: 0.236 },
    morning: { light: [0.27, 0.33, 0.56], hor: [0.2, 0.215, 0.35], mid: [0.082, 0.105, 0.235], top: [0.028, 0.042, 0.12], fire: [2.3, 1.25, 0.5] },
    rest: 760,
    gap: 27,                                            // (no watcher behind the magus and the fire: half the gap, px)
    progs: [[PVS, PFS], [QVS, QFS]],
    signIn: (H, i) => { const K = skyOf(H), s = K.stars[i]; return dirOf(K.at(s[0], s[1])); },   // (a sign hangs under its star: the way to it)
    warm: X => sky(X),
    drawSky,
    rite(list, H, S, t, now) {
      const pl = S && S.plan;
      list.push({ pic: magus(H.Q.sheet, !!pl), u: MAGUS[0], w: MAGUS[1], shade: [8, 6.5] });
      if (S && S.onCursor) S.onCursor(H.cursor == null ? null : H.cursor, now);
    },
  };
})();

;
// js/omen-3d-carthage.js
// ── The omens in 3D: Carthage (docs/features/Implemented/omens-3d.md) ────────────────────
// A Punic army's camp at sunrise: a bank and its stakes, quarters pitched by people — linen, red-brown wool, hide, the
// round tents of the Numidians —, wine jars everywhere; the priest of Baal lights the incense on a stepped altar before
// twelve stelae, and its smoke drifts over them and comes to rest. What it does and when: the 2D rite's plan
// (omen-rites-art.js, smoke). The stage: omen-3d-stage.js.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const O = II.omen3d.stage, { MAT, tent, band, hash, smooth, lerp, arc, FRONT, SIDE, GU, GW1 } = O;
  const RITE = () => II.omenRiteArt.smoke, ALTAR = [0, 14], PRIEST = [-24, 13], BOWL = 21, LIT = 650, N = 12;
  const FIRES = [[192, 20], [-272, 2], [252, 120], [-236, 226]];
  const PALE = 0, WHITE = 1, DARK = 2;

  function* build(K, C, bare, T) {
    let k = 0;
    const T3 = { w: 38, d: 42, ridge: 27 }, cloths = [MAT.canvas, MAT.cloth2, MAT.cloth3];
    // (each people its own ground: linen by the way, wool behind, hide on the wings; none too straight)
    for (let j = 0; j < 5; j++) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      k++;
      const u = s * (106 + i * 56) + (hash(k * 7) - 0.5) * 18, w = 122 + j * 52 + (hash(k * 5) - 0.5) * 16;
      if (hash(k * 13) < 0.1 || w > FRONT - 58 || Math.abs(u) > SIDE - 46 || (s < 0 && j === 0 && i > 0 && i < 3)) continue;
      const rr = (s > 0 ? 0 : Math.PI) + (i % 2 ? Math.PI : 0) + (hash(k * 3) - 0.5) * 0.44;
      if (i === 5) T.round(u, w, rr, { r: 17, wall: 7, top: 25, cloth: MAT.wicker, n: 9 }, k);
      else tent(K, u, w, rr, Object.assign({ cloth: cloths[(i >> 1) % 3] }, T3), k);
      if (k % 3 === 0) yield;
    }
    for (const [u, w] of [[304, 18], [310, 70], [356, 30], [-344, 50], [-352, 0], [404, -10], [-404, -20], [352, -50]]) { k++; tent(K, u, w, (u > 0 ? 0 : Math.PI) + (hash(k * 3) - 0.5) * 0.4, Object.assign({ cloth: cloths[k % 3] }, T3), k); yield; }
    // ── the general's tent, a band in his colour; his standard, the sun over the crescent
    tent(K, -226, 88, Math.PI + 0.22, { w: 66, d: 78, ridge: 24, eave: 24, trim: true }, 99);
    const sign = E => { K.casts(false); const ring = r => Array.from({ length: 10 }, (_, i) => E(Math.cos(i / 10 * 6.2832) * r, 1.8 + Math.sin(i / 10 * 6.2832) * r)); K.face(null, MAT.gold, ...ring(2.4));
      for (let i = 0; i < 6; i++) { const a = Math.PI * (1.08 + 0.84 * i / 6), b = Math.PI * (1.08 + 0.84 * (i + 1) / 6), p = (t, r, y) => E(Math.cos(t) * r, 1.6 + Math.sin(t) * r + y); K.face(null, MAT.gold, p(a, 5.2, 0), p(b, 5.2, 0), p(b, 4.6, 1.5), p(a, 4.6, 1.5)); } K.casts(true); };
    T.vex(-176, 56, 58, MAT.red, sign); T.vex(-34, FRONT - 40, 50, MAT.red, sign); T.vex(34, FRONT - 40, 50, MAT.red, sign);
    T.towers(); yield;
    T.rounds(176, 62, 0.12, 5, MAT.canvas); T.rounds(-302, 40, -0.2, 4, MAT.red); T.rounds(90, 126, 0, 2, MAT.canvas);
    [[226, 78], [-300, -8], [222, 12], [-80, 128], [82, 178], [-82, 228]].forEach(p => T.pila(p[0], p[1]));
    // ── the stores: rows of jars, chests, the mule carts
    for (let i = 0; i < 14; i++) T.jar(150 + (i % 5) * 8 + (i > 9 ? 4 : 0), -24 - Math.floor(i / 5) * 8);
    [[-196, 34], [-204, 40], [-190, 41], [206, 30]].forEach(([u, w]) => T.jar(u, w));
    T.chest(-190, 14, 0.3, 1); T.chest(-206, 22, -0.2, 0.8); T.cart(206, -52, 0.45);
    [[172, -50], [180, -44]].forEach(([u, w], i) => T.sack(u, w, i));
    FIRES.forEach(([u, w]) => T.hearth(u, w));
    yield; yield* T.ring();
  }
  // The stepped altar and its bowl; the twelve stelae, each with the sign of Tanit.
  function setting(K, C) {
    const M = K.local(ALTAR[0], ALTAR[1], 0), B = (h, y0, y1, v, t) => { K.set(MAT.marble, v); K.block(M, -h, h, y0, y1, -h, h, null, t); };
    B(14, -3, 2.6, -0.3); B(10.5, 2.6, 5.4, 0.2); B(6.6, 5.4, 15, 0, 0.94); B(8.8, 15, 18, 0.5); B(5, 18, 20.4, -0.2);
    K.casts(false); K.face(M(0, 0, 0), MAT.dark, M(-4, 20.6, -4), M(4, 20.6, -4), M(4, 20.6, 4), M(-4, 20.6, 4)); K.casts(true);
    for (let i = 0; i < N; i++) {
      const [u, w] = arc(i), S = K.local(u, w, (hash(i * 7) - 0.5) * 0.24), h = 13 + hash(i * 11) * 2.4, b = 1.7, o = S(0, h / 2, 0);
      const P = [[-4.2, -2], [4.2, -2], [4.2, h - 3.4], [2.9, h - 0.9], [0, h], [-2.9, h - 0.9], [-4.2, h - 3.4]];
      K.set(MAT.paving, (hash(i * 5) - 0.5) * 0.8);
      K.face(o, null, ...P.map(p => S(p[0], p[1], -b))); K.face(o, null, ...P.map(p => S(p[0], p[1], b)));
      P.forEach((p, j) => { const q = P[(j + 1) % P.length]; K.face(o, null, S(p[0], p[1], -b), S(q[0], q[1], -b), S(q[0], q[1], b), S(p[0], p[1], b)); });
      K.casts(false); const F = (...l) => K.face(o, MAT.dark, ...l.map(p => S(p[0], h * 0.42 + p[1], -b - 0.25)));
      F([-2.4, -4], [2.4, -4], [0, 0.6]); F([-2.8, 0.8], [2.8, 0.8], [2.8, 1.7], [-2.8, 1.7]); F(...Array.from({ length: 6 }, (_, j) => [Math.cos(j / 6 * 6.2832) * 1.3, 3.4 + Math.sin(j / 6 * 6.2832) * 1.3])); K.casts(true);
    }
  }
  function ways(u, au, w, jit, v) {
    let t = 0.9 * band(u + jit * 0.6, -58, 58, 18);
    t = Math.max(t, 0.72 * band(au + jit * 0.7, 184, 216, 16) * smooth((w - 70) / 40), 0.7 * band(w + jit * 0.7, 30, 98, 22) * smooth((SIDE - 40 - au) / 40), 0.7 * band(w + jit * 0.4, FRONT - 62, FRONT - 16, 12));
    const rd = Math.hypot(u / 205, (w + 30) / 150) + jit * 0.006; t = Math.max(t, 0.95 * smooth((1.06 - rd) / 0.2));
    return Math.max(t, 0.34 * smooth((v - 0.46) / 0.2));     // (many feet, and few of them on the streets)
  }
  // Sand strewn and swept before the altar.
  function strew(g, bare) {
    if (bare) return;
    for (let i = 0; i < 800; i++) { const a = hash(i * 7) * 6.2832, r = Math.sqrt(hash(i * 11)); g.fillStyle = hash(i * 3) > 0.5 ? 'rgba(190,168,122,0.32)' : 'rgba(150,130,92,0.3)'; g.fillRect(Math.round(Math.cos(a) * r * 108 + GU), Math.round(GW1 - (-12 + Math.sin(a) * r * 52)), 2, 1); }
  }

  // The smoke: puffs from the bowl along a bow to (u, w, up), n of them, tone.
  function plume(list, t, to, tone, n, wild) {
    const a = [ALTAR[0], ALTAR[1], BOWL + 2], c = [lerp(a[0], to[0], 0.15), lerp(a[1], to[1], 0.15), Math.max(a[2], to[2]) + 24];
    for (let i = 0; i < n; i++) {
      const s = (i / n + t * 0.00055) % 1, q = 1 - s, p = j => q * q * a[j] + 2 * q * s * c[j] + s * s * to[j];
      list.push({ smoke: 0.62 * (1 - 0.5 * s) * Math.min(1, s * 12 + 0.3), tone, r: 1.8 + s * 4.6, u: p(0) + Math.sin(t * 0.003 + i * 2.3) * (0.8 + s * wild), w: p(1), up: p(2) });
    }
  }
  function rite(list, H, S, t, now) {
    const sh = H.Q.sheet, pl = S && S.plan, rt = pl ? now - S.startedAt : -1, torch = rt < LIT;
    list.push({ pic: O.figure(sh, 'priest' + (torch ? 1 : 0), [65, 6, 20, 26], [73, 31], r => RITE().figures.priest(r, H.side, torch)), u: PRIEST[0], w: PRIEST[1], shade: [8, 6.5] });
    const over = i => { const p = arc(i); return [p[0], p[1], 40]; };
    let cursor = null;
    if (rt < 0) { for (let j = 0; j < 9; j++) { const q = (j / 9 + t * 0.00022) % 1; list.push({ smoke: 0.3 * (1 - q), r: 1.4 + q * 2, u: ALTAR[0] + Math.sin(t * 0.002 + j * 0.7) * (1 + q * 2), w: ALTAR[1], up: BOWL + 1 + q * 30 }); } }
    else {
      const grow = Math.min(1, Math.max(0, (rt - LIT + 250) / 400));
      if (grow > 0) list.push({ pic: O.flame(sh, Math.floor(t / 80) % 8), u: ALTAR[0], w: ALTAR[1] - 1, up: BOWL - 0.6, k: 0.35 + 0.3 * grow, glow: true, ord: 1 });
      if (rt < LIT + 450) { if (grow > 0) plume(list, t, [ALTAR[0], ALTAR[1], BOWL + 56], PALE, Math.round(8 + 14 * grow), 2); }
      else if (rt < pl.motionMs) {
        const g = pl.segs.find(s => rt >= s.t0 && rt < s.t1) || pl.segs[pl.segs.length - 1], k = (rt - g.t0) / (g.t1 - g.t0);
        cursor = g.hold ? g.u0 + Math.sin(k * Math.PI * 2) * 0.12 : lerp(g.u0, g.u1, smooth(k));
        plume(list, t, over(cursor), PALE, 44, 3);
      } else {
        const L = rt - pl.motionMs, w = cursor = pl.winIdx, o = over(w), base = arc(w);
        if (pl.sev === 'good') {                             // a tall white column over the stele
          plume(list, t, o, WHITE, 34, 2.4);
          const hgt = Math.min(1, L / 1100); for (let j = 0; j < 26 * hgt; j++) list.push({ smoke: 0.7 * (1 - j / 30), tone: WHITE, r: 2.6 + j * 0.12, u: o[0] + Math.sin(t * 0.003 + j * 0.5) * 0.9, w: o[1], up: o[2] + j * 2.6 });
        } else if (pl.sev === 'bad') {                       // dark, sinking, creeping on the ground
          const f = Math.min(1, L / 900); plume(list, t, [o[0], o[1], lerp(o[2], 5, f)], f > 0.45 ? DARK : PALE, 36, 3);
          for (let k = -9; k <= 9; k++) if (Math.abs(k) <= f * 9) list.push({ smoke: 0.72 * f * (1 - Math.abs(k) / 13), tone: DARK, r: 5.2, u: base[0] + k * 3.4 + Math.sin(t * 0.0016 + k) * 2, w: base[1] - 5 + Math.sin(k * 2.2) * 3, up: 3.6 });
        } else {                                             // parting in two
          const v = over(w + (w >= N - 1 ? -1 : 1)), f = Math.min(1, L / 700);
          plume(list, t, o, PALE, 28, 3); plume(list, t + 900, o.map((c, i) => lerp(c, v[i], f)), PALE, 24, 3);
        }
      }
    }
    if (S && S.onCursor) S.onCursor(cursor, now);
  }

  II.omen3d.PEOPLE.carthage = {
    build, setting, ways, strew, rite, hour: 'Sunrise',
    hex: () => ({ red: O.own(), cloth2: ['#4a2c22', '#64402e', '#7e563e', '#987052', '#b28a68'], cloth3: ['#3a2e20', '#52422e', '#6a583e', '#827052', '#9a8866'], canvas: ['#6a6452', '#8a846e', '#aaa48c', '#c8c2aa', '#e2dcc6'] }),
    fires: FIRES.map(([u, w]) => ({ u, w, up: 1, r: 160, smoke: true })),
    view: { w: 74, u: 0, pitch: 0.255, dist: 338, tilt: 0.062 },
    // sunrise: a gold sky low down, a warm light not yet the day's
    morning: { light: [0.82, 0.7, 0.62], hor: [0.98, 0.74, 0.44], mid: [0.66, 0.53, 0.52], top: [0.25, 0.33, 0.52], fire: [0.85, 0.46, 0.18] },
    rest: 620,
    signOn: i => arc(i).concat(22), leanTo: i => arc(i)[0],
  };
})();

;
// js/omen-3d-gaul.js
// ── The omens in 3D: the Arverni (docs/features/Implemented/omens-3d.md) ─────────────────
// A Gallic host at the edge of the oaks in the morning's mist: no bank, a ring of its wagons under their tilts, round
// tents of hide and wool pitched by clan. Twelve standing stones before the druid; he lets a hare go from his cloak, it
// darts from stone to stone and leaves the ring past one. What it does and when: the 2D rite's plan (omen-rites-art.js,
// hare). The stage: omen-3d-stage.js.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const O = II.omen3d.stage, { MAT, hash, smooth, lerp, arc, GU, GW1 } = O;
  const RITE = () => II.omenRiteArt.hare, DRUID = [0, 15], OUT = 520, N = 12, BACK = 326, WING = 436;
  const FIRES = [[-150, 118], [168, 112], [196, 8], [-276, -14], [-40, 226], [250, 214]];
  const run = i => { const p = arc(i); return [p[0], p[1] + 10]; };      // (the hare runs just inside the stones)

  function* build(K, C, bare, T) {
    let k = 0;
    // ── the ring of wagons, each one's pole behind the next one's tail, open where the way goes out
    const row = [];
    for (let u = -WING + 30; u <= WING - 30; u += 63) if (Math.abs(u) > 58) row.push([u, BACK + (row.length % 2 ? 7 : -5) + 40 * (1 - Math.pow(Math.abs(u) / WING, 2)), u > 0 ? 0 : Math.PI]);
    for (const s of [-1, 1]) for (let w = -120; w < BACK - 20; w += 62) row.push([s * (WING + (row.length % 2 ? 8 : -6)), w, Math.PI / 2]);
    for (const [u, w, rr] of row) { k++; T.wagon(u, w, rr + (hash(k * 5) - 0.5) * 0.16, k % 3 ? MAT.canvas : MAT.cloth3, k); yield; }
    // ── the tents, by clan, round fires of their own
    const cloth = [MAT.cloth2, MAT.cloth3, MAT.wicker], put = [];
    for (let j = 0; j < 4; j++) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      k++;
      const u = s * (112 + i * 62) + (hash(k * 7) - 0.5) * 26, w = 128 + j * 50 + (hash(k * 5) - 0.5) * 22, r = 15 + hash(k * 11) * 5;
      if (hash(k * 13) < 0.14 || Math.abs(u) > WING - 40 || w > BACK - 46 || (s < 0 && j === 0 && i > 0 && i < 3) || FIRES.some(f => Math.hypot(f[0] - u, f[1] - w) < r + 14) || put.some(p => Math.hypot(p[0] - u, p[1] - w) < r + p[2] + 5)) continue;
      put.push([u, w, r]);
      T.round(u, w, Math.atan2(-w, -u) + (hash(k * 3) - 0.5) * 0.7, { r, wall: 5 + hash(k) * 3, top: 25 + r * 0.4, cloth: cloth[(i + (s > 0 ? 1 : 0)) % 3], n: 9 }, k);
      if (k % 3 === 0) yield;
    }
    for (const [u, w] of [[300, 30], [346, 74], [-330, 54], [-356, 4], [350, -20], [-380, -60]]) { k++; T.round(u, w, u > 0 ? Math.PI + 0.2 : -0.2, { r: 18, wall: 7, top: 31, cloth: cloth[k % 3], n: 9 }, k); }
    // ── the chief's tent, his colours over it; his boar-crested standards; long shields and spears
    T.round(-222, 92, Math.PI - 0.5 + Math.PI, { r: 36, wall: 14, top: 52, cloth: MAT.cloth3, second: MAT.canvas, trim: MAT.red, n: 14, flag: true, ropes: true }, 99);
    yield;
    T.pennant(-172, 52, C.h(-172, 52) - 2, 52, 18, 9, MAT.red); T.pennant(-38, 300, C.h(-38, 300) - 2, 44, 16, 8, MAT.red); T.pennant(38, 300, C.h(38, 300) - 2, 44, 16, 8, MAT.red);
    T.rack(176, 62, 0.14, 5); T.rack(-300, 34, -0.2, 4); T.rounds(98, 122, 0, 2, MAT.leather);
    [[226, 66], [-292, -40], [226, 0], [-90, 128], [84, 186], [-96, 236]].forEach(p => T.pila(p[0], p[1]));
    T.chest(-188, 16, 0.3, 1); T.cart(214, -54, 0.5); [[166, -36], [174, -30], [168, -26]].forEach(([u, w], i) => T.sack(u, w, i)); [[152, -20], [158, -14], [-198, 38]].forEach(([u, w]) => T.jar(u, w));
    FIRES.forEach(([u, w]) => T.hearth(u, w));
  }
  // The standing stones: no two alike, mossy, a sign cut in each.
  function setting(K) {
    for (let i = 0; i < N; i++) {
      const [u, w] = arc(i), M = K.local(u, w, (hash(i * 7) - 0.5) * 0.5), h = 15 + hash(i * 11) * 5, n = 6, a = 3.6 + hash(i * 3) * 0.9, lean = (hash(i * 17) - 0.5) * 2.4, o = M(0, h / 2, 0);
      const at = (j, q, up, s) => { const t = (j + 0.5) / n * 6.2832; return M(Math.cos(t) * a * q * (1 + 0.16 * Math.sin(j * 2.1 + i)) + s, up, Math.sin(t) * a * 0.72 * q); };
      K.set(MAT.moss, (hash(i * 5) - 0.5) * 0.8);
      for (let j = 0; j < n; j++) { K.face(o, null, at(j, 1.12, -2, 0), at(j + 1, 1.12, -2, 0), at(j + 1, 0.94, h * 0.72, lean * 0.7), at(j, 0.94, h * 0.72, lean * 0.7)); K.face(o, null, at(j, 0.94, h * 0.72, lean * 0.7), at(j + 1, 0.94, h * 0.72, lean * 0.7), at(j + 1, 0.42, h, lean), at(j, 0.42, h, lean)); }
      K.face(o, null, ...Array.from({ length: n }, (_, j) => at(j, 0.42, h, lean)));
      K.casts(false); const F = (x0, y0, x1, y1) => K.pole(M(x0 + lean * 0.4, h * 0.46 + y0, -a * 0.8 - 0.5), M(x1 + lean * 0.4, h * 0.46 + y1, -a * 0.8 - 0.5), 0.34, MAT.dark);
      if (i % 3 === 0) { F(-1.6, -2, 0, 2); F(0, 2, 1.6, -2); } else if (i % 3 === 1) { F(0, -2.4, 0, 2.4); F(-1.7, 0.6, 1.7, 0.6); } else { F(-1.6, 0, 0, 2); F(0, 2, 1.6, 0); F(1.6, 0, 0, -2); F(0, -2, -1.6, 0); }
      K.casts(true);
    }
  }
  // Trodden about the rite and between the tents, no streets.
  function ways(u, au, w, jit, v) {
    const rd = Math.hypot(u / 200, (w + 26) / 146) + jit * 0.007, camp = smooth((WING - 20 - au) / 60) * smooth((BACK - w) / 50);
    let t = 0.92 * smooth((1.06 - rd) / 0.24);
    t = Math.max(t, 0.7 * smooth((46 - Math.abs(u + jit * 0.8)) / 22) * smooth((BACK + 120 - w) / 90) * smooth((w + 60) / 40));
    return Math.max(t, 0.62 * camp * smooth((v - 0.4) / 0.24));
  }
  // Last year's oak leaves.
  function strew(g) { for (let i = 0; i < 900; i++) { g.fillStyle = ['#7a5626', '#96602a', '#5e4420', '#a8762e'][i % 4]; g.fillRect(Math.round((hash(i * 7) - 0.5) * 460 + GU), Math.round(GW1 - (-150 + hash(i * 11) * 330)), 1 + (i % 3 ? 0 : 1), 1); } }

  // The oaks at the edge of the grove.
  const OAKS = [[-196, 176, 1.15, 0], [186, 168, 1.3, 1], [-318, 246, 1, 2], [330, 170, 1.15, 0], [-92, 282, 1.3, 1], [118, 292, 1, 2], [262, 288, 1.15, 0], [-250, 372, 1.3, 1], [30, 420, 1.15, 0], [180, 400, 1, 2], [-130, 430, 1.15, 0], [380, 330, 1.3, 1], [-400, 150, 1, 2]];
  const stands = H => O.grove(H, OAKS, 'oak');                  // (oaks where the land has them: omen-3d-things.js)

  function rite(list, H, S, t, now) {
    const sh = H.Q.sheet, pl = S && S.plan, rt = pl ? now - S.startedAt : -1, held = rt < OUT, side = H.side;
    list.push({ pic: O.figure(sh, 'druid' + (held ? 1 : 0), [80, 6, 18, 24], [88, 30], r => RITE().figures.druid(r, side, held)), u: DRUID[0], w: DRUID[1], shade: [8, 6.5] });
    const hare = (u, w, face, frame, up) => list.push({ pic: O.figure(sh, 'hare|' + frame, [0, 0, 16, 12], [8, 11], r => RITE().figures.hare(r, 8, 11, 1, frame)), flip: face < 0, u, w, up: up || 0, ord: 2, shade: [4, 5.5], dark: 0.34 });
    const leap = ms => Math.abs(Math.sin(rt / ms)) * 2.2;
    let cursor = null;
    if (rt >= OUT && rt < OUT + 380) { const q = smooth((rt - OUT) / 380), b = run(5.5); hare(lerp(DRUID[0] + 7, b[0], q), lerp(DRUID[1] - 3, b[1], q), 1, Math.floor(rt / 70) & 1, 10 * (1 - q)); }
    else if (rt >= OUT && rt < pl.motionMs) {
      const g = pl.segs.find(s => rt >= s.t0 && rt < s.t1) || pl.segs[pl.segs.length - 1], k = (rt - g.t0) / (g.t1 - g.t0);
      cursor = g.hold ? g.u0 : lerp(g.u0, g.u1, smooth(k));
      const p = run(cursor); hare(p[0], p[1], g.hold ? (g.u0 >= 5.5 ? 1 : -1) : g.u1 >= g.u0 ? 1 : -1, g.hold ? (Math.floor(rt / 300) % 2 ? 'sit' : 0) : Math.floor(rt / 60) & 1, g.hold ? 0 : leap(60));
    } else if (rt >= OUT) {
      const L = rt - pl.motionMs, w = cursor = pl.winIdx, p = run(w), bit = (u, v, up, col, k) => list.push({ u, w: v, up, col, k, ord: 4 });
      if (pl.sev === 'good') {                               // out past the stone, away with the sun
        const q = Math.min(1, L / 1100), at = z => [p[0] + z * 190, p[1] - Math.sin(Math.min(1, z * 2.2) * Math.PI / 2) * 30 - z * 24];
        if (q < 1) hare(...at(q), 1, Math.floor(rt / 55) & 1, leap(55));
        for (let i = 1; i < 9; i++) { const z = q - i * 0.035; if (z > 0 && L < 1500) { const d = at(z); bit(d[0], d[1], 1 + i * 0.5, [0.62, 0.53, 0.38], 1.6 - i * 0.1); } }
      } else if (pl.sev === 'bad') {                         // out, then round against the sun and back
        const q = Math.min(1, L / 1300), s = Math.sin(q * Math.PI); hare(p[0] + s * 38 - q * 14, p[1] - s * 26, q < 0.5 ? 1 : -1, q < 1 ? Math.floor(rt / 60) & 1 : 'sit', q < 1 ? leap(60) : 0);
      } else { hare(p[0] + 7, p[1] - 3, -1, 'sit'); }         // it stops dead at the stone and sits up
    }
    if (S && S.onCursor) S.onCursor(cursor, now);
  }

  II.omen3d.PEOPLE.gaul = {
    build, setting, ways, strew, stands, rite, bank: false, hour: 'Morning mist',
    hex: () => ({ red: O.own(), cloth2: ['#4a3a24', '#64502e', '#7e6a3e', '#988452', '#b29e6a'], cloth3: ['#3a2e20', '#52422e', '#6a583e', '#827052', '#9a8866'], canvas: ['#5a5240', '#746a54', '#8e8468', '#a89e80', '#c0b698'] }),
    fires: FIRES.map(([u, w]) => ({ u, w, up: 1, r: 150, smoke: true })),
    view: { w: 74, u: 0, pitch: 0.262, dist: 340, tilt: 0.055 },
    // mist at dawn: a green-grey light, the far oaks going into it
    morning: { light: [0.6, 0.66, 0.67], hor: [0.7, 0.745, 0.72], mid: [0.52, 0.585, 0.6], top: [0.31, 0.385, 0.44], fire: [1.15, 0.62, 0.24], mist: [260, 1500] },
    rest: 640,
    signOn: i => arc(i).concat(26), leanTo: i => arc(i)[0],
  };
})();

;
// js/omen-3d-egypt.js
// ── The omens in 3D: Egypt (docs/features/Implemented/omens-3d.md) ───────────────────────
// The Ptolemaic camp in the first gold of the day: quarters in linen, flax and ochre inside the bank, date palms, and
// behind the rite the god's shrine-tent under its cornice and its two flagstaffs. Eight priests carry Amun's gilded barque
// along twelve potsherds; it sways, turns, moves on as the god wills, and halts over one. What it does and when: the 2D
// rite's plan (omen-rites-egypt.js). The stage: omen-3d-stage.js.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const O = II.omen3d.stage, { MAT, tent, band, hash, smooth, lerp, arc, FRONT, SIDE, GU, GW1 } = O;
  const RITE = () => II.omenRiteArt.barque, LIFT = 500, STEP = 800, N = 12, REST = [0, 8], PROPHET = [-46, 40], SHRINE = [0, 186];
  const HULL = 31, POLE = 38, PROW = 26, SHOULDER = 15.6;     // the barque's half length, its poles', its prow over the sherd, its poles' height
  const FIRES = [[196, 18], [-274, 0], [256, 122], [-240, 230]];
  const path = i => { const p = arc(i); return [p[0], p[1] + 19]; };   // (just behind the sherds)

  function* build(K, C, bare, T) {
    let k = 0;
    const T3 = { w: 38, d: 42, ridge: 27 }, cloths = [MAT.canvas, MAT.canvas, MAT.cloth3, MAT.cloth2];
    for (let j = 0; j < 5; j++) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      if (i === 3) continue;                                 // (the street between the quarters)
      k++;
      const u = s * (112 + i * 54), w = 124 + j * 51;
      if (w > FRONT - 58 || Math.abs(u) > SIDE - 46 || (s < 0 && j === 0 && i > 0 && i < 3)) continue;
      tent(K, u + (hash(k * 7) - 0.5) * 4, w + (hash(k * 5) - 0.5) * 4, (s > 0 ? 0 : Math.PI) + (i % 2 ? Math.PI : 0) + (hash(k * 3) - 0.5) * 0.08, Object.assign({ cloth: cloths[i > 3 ? i - 2 : i] }, T3), k);
      if (k % 3 === 0) yield;
    }
    for (const [u, w] of [[304, 14], [304, 66], [350, 24], [-344, 54], [-350, 2], [400, -8], [-400, -16], [350, -44]]) { k++; tent(K, u, w, u > 0 ? 0 : Math.PI, Object.assign({ cloth: cloths[k % 4] }, T3), k); yield; }
    tent(K, -230, 88, Math.PI + 0.22, { w: 66, d: 78, ridge: 24, eave: 24, trim: true }, 99);
    T.vex(-176, 56, 58, MAT.red); T.vex(-34, FRONT - 40, 50, MAT.red); T.vex(34, FRONT - 40, 50, MAT.red);
    T.towers(); yield;
    shrine(K, C, T); yield;
    T.rounds(180, 62, 0.12, 4, MAT.bronze); T.rounds(-304, 38, -0.2, 3, MAT.bronze);
    [[230, 76], [-300, -10], [226, 8], [-92, 176], [92, 226]].forEach(p => T.pila(p[0], p[1]));
    for (let i = 0; i < 9; i++) T.jar(152 + (i % 4) * 8, -22 - Math.floor(i / 4) * 8);
    [[-198, 36], [-205, 42]].forEach(([u, w]) => T.jar(u, w)); T.chest(-190, 14, 0.3, 1); T.cart(210, -52, 0.45); [[178, -44], [186, -38]].forEach(([u, w], i) => T.sack(u, w, i));
    FIRES.forEach(([u, w]) => T.hearth(u, w));
    yield; yield* T.ring();
  }
  // The god's shrine-tent: walls of bleached linen on gilded posts, a cornice flaring in bands, the winged sun over the
  // dark of its door; two flagstaffs before it.
  function shrine(K, C, T) {
    const M = K.local(SHRINE[0], SHRINE[1], 0), hx = 42, hz = 26, h = 40, mid = M(0, h / 2, 0), wall = (x0, x1, y0, y1, z, m, v) => { K.set(m, v || 0); K.face(M(0, h / 2, z > 0 ? -99 : 99), null, M(x0, y0, z), M(x1, y0, z), M(x1, y1, z), M(x0, y1, z)); };
    K.set(MAT.paving, 0.1); K.block(M, -hx - 6, hx + 6, -3, 2, -hz - 9, hz + 4, null);
    K.set(MAT.canvas, 0.5); K.block(M, -hx, hx, 2, h, -hz, hz, null);
    K.casts(false);
    wall(-9, 9, 2, 25, -hz - 0.4, MAT.dark); wall(-11.5, -9, 2, 26, -hz - 0.7, MAT.stripe, 0.4); wall(9, 11.5, 2, 26, -hz - 0.7, MAT.stripe, 0.4);
    wall(-hx, hx, 2, 6, -hz - 0.3, MAT.red, 0); [-hx + 1, hx - 1, -13.4, 13.4].forEach(x => wall(x - 1.3, x + 1.3, 2, h, -hz - 0.9, MAT.gold, 0.2));
    // the winged sun
    K.face(M(0, 0, 99), MAT.stripe, ...Array.from({ length: 10 }, (_, i) => M(Math.cos(i / 10 * 6.2832) * 2.6, 30.4 + Math.sin(i / 10 * 6.2832) * 2.6, -hz - 1.3)));
    [-1, 1].forEach(s => { [[2.4, 13, 31.8, 29.6, MAT.cloth2], [2.2, 10.5, 29.8, 27.6, MAT.gold]].forEach(([a, b, y1, y0, m]) => { K.set(m, 0.3); K.face(M(0, 0, 99), null, M(s * a, y0, -hz - 1.1), M(s * b, y0 + 1.6, -hz - 1.1), M(s * b, y1, -hz - 1.1), M(s * a, y1, -hz - 1.1)); }); });
    K.casts(true);
    // the cornice, flaring out: a torus, then stripes of blue, gold and red by turns
    K.set(MAT.gold, 0.5); K.block(M, -hx - 1, hx + 1, h, h + 1.8, -hz - 1, hz + 1, null);
    const seg = (a, b, y, o) => { const L = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4.4); for (let i = 0; i < L; i++) { const p = q => [lerp(a[0], b[0], q / L), lerp(a[1], b[1], q / L)], e = p(i), f = p(i + 1), out = 1.13; K.set([MAT.cloth2, MAT.gold, MAT.stripe, MAT.gold][i % 4], 0.3); K.face(mid, null, M(e[0], y, e[1]), M(f[0], y, f[1]), M(f[0] * out, y + 8, f[1] * out), M(e[0] * out, y + 8, e[1] * out)); } };
    const c = [[-hx - 1, -hz - 1], [hx + 1, -hz - 1], [hx + 1, hz + 1], [-hx - 1, hz + 1]]; c.forEach((a, i) => seg(a, c[(i + 1) % 4], h + 1.8));
    K.set(MAT.gold, 0.7); K.block(M, -hx * 1.17, hx * 1.17, h + 9.8, h + 11.4, -hz * 1.19, hz * 1.19, null);
    [-1, 1].forEach(s => { const u = SHRINE[0] + s * (hx + 14), w = SHRINE[1] - hz - 6; T.pennant(u, w, C.h(u, w) - 2, 82, 26, 7, MAT.red); K.cone(u, w, C.h(u, w) + 82, 1.6, 5, 4, MAT.gold); K.set(MAT.marble, 0); K.block(K.local(u, w, 0), -3.6, 3.6, -2, 5, -3.6, 3.6, null, 0.8); });
  }
  // Twelve potsherds, their pale inner faces up, a sign painted on each.
  function setting(K) {
    for (let i = 0; i < N; i++) {
      const [u, w] = arc(i), M = K.local(u, w, hash(i * 7) * 6), n = 6, p = j => { const a = j / n * 6.2832, r = 5.2 * (0.72 + 0.5 * hash(i * 13 + j)); return [Math.cos(a) * r, Math.sin(a) * r * 0.84]; }, o = M(0, -4, 0), y = q => 1.7 + q[0] * 0.09;
      K.set(MAT.jar, 0.9); K.face(o, null, ...Array.from({ length: n }, (_, j) => { const q = p(j); return M(q[0], y(q), q[1]); }));
      K.set(MAT.jar, -0.8); for (let j = 0; j < n; j++) { const a = p(j), b = p((j + 1) % n); K.face(o, null, M(a[0], -0.5, a[1]), M(b[0], -0.5, b[1]), M(b[0], y(b), b[1]), M(a[0], y(a), a[1])); }
    }
  }
  // The barque about its own middle, prow along its first way: the carrying poles, the long gilded hull swept up at its ends
  // to rams' heads on collars under the sun, the veiled cabin beneath its cornice, the fans.
  function barque(K, C) {
    const M = K.local(0, 0, 0), n = 22, y0 = SHOULDER + 3.4, q = a => Math.max(0, Math.abs(a) - (HULL - 11)) / 11, lift = a => 14 * q(a) * q(a), hb = a => 5.2 * (1 - 0.72 * Math.pow(Math.abs(a) / HULL, 3)), mid = M(0, y0 + 2, 0);
    [-1, 1].forEach(s => K.pole(M(-POLE, SHOULDER, s * 7), M(POLE, SHOULDER, s * 7), 0.9, MAT.stake));
    [-15, 0, 15].forEach(a => { K.set(MAT.gold, -0.2); K.block(M, a - 1, a + 1, SHOULDER, y0 + 0.6, -7.4, 7.4, null); });
    for (let i = 0; i < n; i++) {
      const a = lerp(-HULL, HULL, i / n), b = lerp(-HULL, HULL, (i + 1) / n), o = M((a + b) / 2, y0 + 3 + lift((a + b) / 2), 0), at = (x, up, s, w) => M(x, y0 + up + lift(x), s * hb(x) * w);
      [-1, 1].forEach(s => { K.set(MAT.gold, 0.1); K.face(o, null, at(a, 0, s, 0.5), at(b, 0, s, 0.5), at(b, 2, s, 0.92), at(a, 2, s, 0.92)); K.set(MAT.gold, 0.6); K.face(o, null, at(a, 4, s, 1), at(b, 4, s, 1), at(b, 5.6, s, 1), at(a, 5.6, s, 1));
        K.set(Math.abs(a + b) > 2 * (HULL - 11) ? MAT.gold : i % 2 ? MAT.cloth2 : MAT.stripe, 0.4); K.face(o, null, at(a, 2, s, 0.92), at(b, 2, s, 0.92), at(b, 4, s, 1), at(a, 4, s, 1)); });
      K.set(MAT.gold, -0.3); K.face(o, null, at(a, 0, -1, 0.5), at(b, 0, -1, 0.5), at(b, 0, 1, 0.5), at(a, 0, 1, 0.5)); K.set(MAT.gold, 0.3); K.face(o, null, at(a, 5.2, -1, 0.95), at(b, 5.2, -1, 0.95), at(b, 5.2, 1, 0.95), at(a, 5.2, 1, 0.95));
    }
    [-1, 1].forEach(s => {
      const a = s * HULL, y = y0 + 5 + lift(HULL); K.set(MAT.gold, 0.3); K.block(M, a - 1.6, a + 1.6, y - 4, y + 5, -1.6, 1.6, null);
      K.set(MAT.cloth2, 0.5); K.block(M, a - 1.1, a + 1.1, y + 1.2, y + 3.4, -4.2, 4.2, null); K.set(MAT.gold, 0.8); K.block(M, a - 1.3, a + 1.3, y + 3.4, y + 4.4, -4.6, 4.6, null);
      K.set(MAT.gold, 0.5); K.block(M, Math.min(a - s, a + s * 5.4), Math.max(a - s, a + s * 5.4), y + 4.4, y + 8, -1.7, 1.7, null, 0.8); [-1, 1].forEach(z => K.pole(M(a, y + 7.4, z * 1.6), M(a - s * 2.6, y + 5.4, z * 3.4), 0.6, MAT.gold));
      K.face(M(a, y + 11, 9), MAT.stripe, ...Array.from({ length: 10 }, (_, i) => M(a + Math.cos(i / 10 * 6.2832) * 2.7, y + 11 + Math.sin(i / 10 * 6.2832) * 2.7, -0.3))); K.face(M(a, y + 11, -9), MAT.stripe, ...Array.from({ length: 10 }, (_, i) => M(a + Math.cos(i / 10 * 6.2832) * 2.7, y + 11 + Math.sin(i / 10 * 6.2832) * 2.7, 0.3)));
    });
    // the cabin, veiled in linen
    const d = y0 + 5.2; K.set(MAT.canvas, 0.9); K.block(M, -9.4, 9.4, d, d + 12.4, -3.8, 3.8, null); [-9.4, 9.4].forEach(a => [-3.8, 3.8].forEach(b => { K.set(MAT.gold, 0.5); K.block(M, a - 0.8, a + 0.8, d, d + 13, b - 0.8, b + 0.8, null); }));
    for (let i = 0; i < 11; i++) { K.set([MAT.cloth2, MAT.gold, MAT.stripe][i % 3], 0.4); const a = lerp(-10.4, 10.4, i / 11), b = lerp(-10.4, 10.4, (i + 1) / 11); K.block(M, a, b, d + 12.4, d + 15.4, -4.8, 4.8, null); }
    K.set(MAT.gold, 0.8); K.block(M, -11.2, 11.2, d + 15.4, d + 16.4, -5.6, 5.6, null);
    [-15, 15].forEach(a => { K.pole(M(a, d - 1, 0), M(a, d + 17, 0), 0.6, MAT.gold); K.set(MAT.canvas, 0.8); K.block(M, a - 3.4, a + 3.4, d + 17, d + 24, -0.7, 0.7, null, 1.25); K.set(MAT.gold, 0.4); K.block(M, a - 1.4, a + 1.4, d + 15.4, d + 17, -1, 1, null); });
    // the king kneeling toward the prow, a sphinx behind it
    K.set(MAT.gold, 0.5); K.block(M, -20.6, -18, d, d + 4.6, -1.2, 1.2, null, 0.7); K.block(M, 18.4, 23, d, d + 2.4, -1.3, 1.3, null); K.block(M, 21.6, 23.4, d + 2.4, d + 5, -1.1, 1.1, null, 0.8);
  }
  // The bearers, four to a pole: [along it, which side].
  const BEARERS = [[-29, -1], [-12, -1], [12, -1], [29, -1], [-21, 1], [21, 1], [-33, 1], [33, 1]];

  function ways(u, au, w, jit, v) {
    let t = 0.9 * band(u + jit * 0.4, -56, 56, 14);
    t = Math.max(t, 0.75 * band(au + jit * 0.4, 254, 292, 12) * smooth((w - 60) / 40), 0.72 * band(w + jit * 0.4, 32, 96, 18) * smooth((SIDE - 40 - au) / 40), 0.7 * band(w + jit * 0.4, FRONT - 62, FRONT - 16, 12));
    const rd = Math.hypot(u / 208, (w + 28) / 152) + jit * 0.006; t = Math.max(t, 0.95 * smooth((1.06 - rd) / 0.2));
    return Math.max(t, 0.24 * smooth((v - 0.5) / 0.2));
  }
  // The court before the shrine, swept and flagged, fraying at its edge.
  function strew(g) {
    for (let w = -66; w < 108; w++) for (let u = -122; u <= 122; u += 1) {
      const d = Math.hypot(u / 122, (w - 20) / 86); if (d > 1 || (d > 0.86 && hash(u * 131 + w * 7) > (1 - d) * 7)) continue;
      const row = Math.floor((w + 400) / 12), x = u + 400 + (row % 2) * 10, joint = (w + 400) % 12 === 0 || x % 20 === 0, tone = hash(row * 31 + Math.floor(x / 20)) * 0.2 + hash(u * 7 + w * 131) * 0.07;
      const c = joint ? [118, 102, 76] : [176, 158, 122].map(q => Math.round(q * (0.88 + tone)));
      g.fillStyle = 'rgba(' + c + ',0.9)'; g.fillRect(u + GU, Math.round(GW1 - w), 1, 1);
    }
  }
  const PALMS = [[-94, 134, 0.95, 0], [92, 140, 1, 1], [-132, 166, 1.1, 2], [128, 176, 1.05, 3], [-270, 176, 1, 1], [282, 176, 1.1, 2], [-330, 300, 1.05, 3], [340, 306, 1, 0], [-86, 262, 1.1, 1], [84, 270, 0.95, 2]];
  const stands = H => O.grove(H, PALMS, 'palm');                // (palms where the land has them: omen-3d-things.js)

  // The barque and its bearers at (u, w), its prow turned by `yaw`; legs: 'stand' or a step's number.
  function procession(list, H, u, w, yaw, o) {
    const fg = RITE().figures, sh = H.Q.sheet, tip = o.tip || 0, c = Math.cos(yaw), s = Math.sin(yaw), up = o.up || 0;
    H.Q.put = [{ of: 0, u, w, up, yaw, tip }];
    BEARERS.forEach(([a, b], i) => {
      const z = b * 7, legs = o.step == null ? 'stand' : ((o.step + i) & 1) ? 'a' : 'b';
      list.push({ pic: O.figure(sh, 'bearer|' + legs, [2, 1, 18, 25], [10, 25], r => fg.bearer(r, 10, 24, 1, legs, false)), flip: c < 0, u: u + a * c - z * s, w: w + a * s + z * c, up: up + a * Math.sin(tip) * 0.5, shade: [7, 6] });
    });
  }
  function rite(list, H, S, t, now) {
    const pl = S && S.plan, rt = pl ? now - S.startedAt : -1, fg = RITE().figures, ph = Math.floor(t / 260) % 8;
    fg.dress(H.side);
    list.push({ pic: O.figure(H.Q.sheet, 'prophet|' + ph, [28, 0, 26, 34], [38, 34], r => fg.prophet(r, ph * 260)), u: PROPHET[0], w: PROPHET[1], shade: [8, 6.5] });
    const step = Math.floor(rt / 210); let cursor = null;
    const turned = f => -(1 - f) / 2 * Math.PI;              // (f: 1 the prow to the right, −1 to the left; round by the eye's side)
    if (rt < 0) procession(list, H, REST[0], REST[1], 0, { tip: 0.012 * Math.sin(t * 0.002) });
    else if (rt < LIFT) procession(list, H, REST[0], REST[1], 0, { up: Math.sin(rt / LIFT * Math.PI) * 2.4 });
    else if (rt < LIFT + STEP) { const q = smooth((rt - LIFT) / STEP), b = path(5.5); procession(list, H, lerp(REST[0], b[0] - PROW, q), lerp(REST[1], b[1], q), 0, { step, tip: 0.02 * Math.sin(rt * 0.012) }); }
    else {
      const g = pl.segs.find(s => rt >= s.t0 && rt < s.t1) || pl.segs[pl.segs.length - 1], w = pl.winIdx, F = fg.heading(pl, Math.min(rt, pl.motionMs)), f = F.off / 20;
      if (rt < pl.motionMs) {                                // along the sherds, as the god wills; it sways where it stops
        const k = (rt - g.t0) / (g.t1 - g.t0); cursor = g.hold ? g.u0 : lerp(g.u0, g.u1, smooth(k));
        const p = path(cursor); procession(list, H, p[0] - f * PROW, p[1], turned(f), g.hold ? { tip: 0.06 * Math.sin(k * Math.PI * 2) } : { step, tip: 0.022 * Math.sin(rt * 0.011) });
      } else {
        const L = rt - pl.motionMs, p = path(w), d = F.face; cursor = w;
        if (pl.sev === 'good') {                             // it bows over the sherd, twice: yes
          procession(list, H, p[0] - d * PROW, p[1], turned(d), { tip: L < 1800 ? -0.13 * Math.max(0, Math.sin(L / 900 * Math.PI * 2)) : 0 });
          const q = L * 0.0007 % 1; for (let i = 0; i < 3; i++) list.push({ u: p[0] - d * PROW + (q * 2 - 1) * HULL, w: p[1] - 8, up: SHOULDER + 7 + i * 1.2, col: [1, 0.97, 0.84], k: 1.6 - i * 0.4, ord: 6 });
        } else if (pl.sev === 'bad') {                       // it drives its bearers back from it: no
          const q = Math.min(1, L / 900); procession(list, H, p[0] - d * (PROW + smooth(q) * 18), p[1] + smooth(q) * 6, turned(d), q < 1 ? { step: Math.floor(rt / 150), tip: 0.09 * smooth(q) } : { tip: 0.09 });
        } else {                                             // it goes to and fro between it and the next, undecided
          const v = w + (w >= N - 1 ? -1 : 1), z = path(lerp(w, v, 0.5 - 0.5 * Math.cos(L * 0.004))); procession(list, H, z[0] - d * PROW, z[1], turned(d), { step: Math.floor(rt / 260), tip: 0.05 * Math.sin(L * 0.004) });
        }
      }
    }
    if (S && S.onCursor) S.onCursor(cursor, now);
  }

  II.omen3d.PEOPLE.egypt = {
    build, setting, ways, strew, stands, rite, movers: [barque], hour: 'The day’s first gold',
    hex: () => ({ red: O.own(), canvas: ['#7a7462', '#9c9682', '#bcb6a0', '#dad4bc', '#f0ead4'], cloth2: ['#1c2f60', '#28427e', '#34559c', '#466cb6', '#6288cc'], cloth3: ['#5c2e1e', '#7a402a', '#98563a', '#b06e4c', '#c48a64'] }),
    fires: FIRES.map(([u, w]) => ({ u, w, up: 1, r: 150, smoke: true })),
    view: { w: 74, u: 0, pitch: 0.25, dist: 344, tilt: 0.07 },
    morning: { light: [0.93, 0.81, 0.69], hor: [1, 0.83, 0.6], mid: [0.74, 0.65, 0.66], top: [0.32, 0.43, 0.63], fire: [0.6, 0.32, 0.12] },
    rest: 600, gap: 34,                                     // (no watcher before the shrine)
    signOn: i => { const p = arc(i); return [p[0], p[1] - 7, 5]; }, leanTo: i => arc(i)[0],
  };
})();

;
// js/omen-3d-macedon.js
// ── The omens in 3D: Macedon (docs/features/Implemented/omens-3d.md) ─────────────────────
// No camp: the phalanx already drawn up in the cold clear light, its ranks facing the rite, the sun of the Argeads on
// its standards. Before the line the seer kills the victim over a stone cut with twelve runnels; its blood fills the
// basin, wavers and runs down one. What it does and when: the 2D rite's plan (omen-rites-art.js, sphagia), as is how the
// men take it (omen-camp-art.js line). Stylised: a dark trickle, no gore. The stage: omen-3d-stage.js.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const O = II.omen3d.stage, { MAT, hash, smooth, lerp, GU, GW1 } = O;
  const RITE = () => II.omenRiteArt.sphagia, N = 12, BACK = 13, SEER = [-15, 19], RAM = [7, 18], STEP = 11;
  const dir = i => { const f = Math.PI * (0.1 + 0.8 * i / (N - 1)); return [-Math.cos(f), Math.sin(f)]; };
  // The stone's face slopes to the eye, so that what is spilt runs down it: its height at w.
  const face = w => 4.4 + (w + 24) * 0.27;
  const head = i => { const d = dir(i); return [9 * d[0], 7 - 4 * d[1]]; }, tail = i => { const d = dir(i); return [35 * d[0], BACK - 3 - 31 * d[1]]; };
  const signAt = i => { const p = O.arc(i); return [p[0] * 1.06, p[1] - 3]; };
  // Files 15 apart, ranks 16, in three blocks with the standards between them.
  const FILES = [[-330, -188], [-150, 150], [188, 330]], RANKS = 7, FRONT = 92, STAND = [-169, 169];

  function* build(K, C, bare, T) {
    const sun = E => T.star(E, 6.8, MAT.gold, 12);
    STAND.forEach(u => [96, 150].forEach((w, i) => T.vex(u, w, 62 - i * 6, MAT.red, sun)));
    T.vex(-352, 110, 60, MAT.red, sun); T.vex(352, 110, 60, MAT.red, sun);
    yield;
    // (what the line left behind it as it formed: a cart, the seer's chest)
    T.chest(-40, 30, 0.2, 0.8); T.jar(-30, 34); T.jar(38, 30);
  }
  // The step the seer kneels on, the stone before it: a fan, its rim worn, its basin, its runnels each to a cup.
  function setting(K) {
    const M = K.local(0, 0, 0), n = 20, rim = i => { const f = Math.PI * i / n; return [-Math.cos(f) * 41, BACK - Math.sin(f) * 38 - (i > 0 && i < n ? 1.5 * hash(i * 7) : 0)]; }, o = M(0, -20, 0);
    K.set(MAT.paving, -0.4); K.block(M, -31, 28, -2, STEP, BACK, BACK + 19, null); K.set(MAT.paving, 0); K.block(M, -35, 32, -2, STEP - 5, BACK + 2, BACK + 23, null);
    K.set(MAT.marble, 0.2);
    for (let i = 0; i < n; i++) { const a = rim(i), b = rim(i + 1), c = M(0, face(BACK), BACK); K.set(MAT.marble, 0.15 + (hash(i * 3) - 0.5) * 0.3); K.face(o, null, c, M(a[0], face(a[1]), a[1]), M(b[0], face(b[1]), b[1])); K.set(MAT.marble, -0.7); K.face(M(0, 2, 0), null, M(a[0] * 1.02, -2, a[1]), M(b[0] * 1.02, -2, b[1]), M(b[0], face(b[1]), b[1]), M(a[0], face(a[1]), a[1])); }
    K.casts(false);
    const flat = (m, up, ...p) => K.face(o, m, ...p.map(q => M(q[0], face(q[1]) + up, q[1])));
    flat(MAT.dark, 0.25, ...Array.from({ length: 12 }, (_, i) => [Math.cos(i / 12 * 6.2832) * 8.6, 6.6 + Math.sin(i / 12 * 6.2832) * 4.4]));
    for (let i = 0; i < N; i++) {
      const a = head(i), b = tail(i), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * 0.75, ny = (b[0] - a[0]) / l * 0.75;
      flat(MAT.dark, 0.25, [a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]); flat(MAT.dark, 0.3, ...Array.from({ length: 7 }, (_, j) => [b[0] + Math.cos(j / 7 * 6.2832) * 1.9, b[1] + Math.sin(j / 7 * 6.2832) * 1.7]));
      const [u, w] = signAt(i); const S = K.local(u, w, 0); K.pole(S(0, -1, 0), S(0, 4, 0), 0.8, MAT.stake);
    }
    K.casts(true);
  }
  // Grass beaten down by the ranks and before them; no streets.
  function ways(u, au, w, jit, v) {
    let t = 0.92 * smooth((1.05 - Math.hypot(u / 214, (w + 24) / 140) - jit * 0.007) / 0.26);
    FILES.forEach(([a, b]) => { t = Math.max(t, 0.78 * smooth((u - a + 20 + jit) / 22) * smooth((b + 20 - u + jit) / 22) * smooth((w - FRONT + 34 + jit) / 26) * smooth((FRONT + RANKS * 16 + 26 - w + jit) / 30)); });
    return Math.max(t, 0.3 * smooth((400 - au) / 70) * smooth((330 - w) / 60) * smooth((v - 0.46) / 0.2));
  }

  // The phalanx: the army's foot in its places, the heaviest and the veterans in front.
  function crowd(H) {
    const seats = [];
    for (let r = 0; r < RANKS; r++) FILES.forEach(([a, b]) => { for (let u = a; u <= b; u += 15) seats.push({ u: u + (hash(seats.length * 9) - 0.5) * 1.6, w: FRONT + r * 16, r }); });
    const own = II.utils.playerKey(), men = II.omenCampArt.pickFrom(H.stage.roster, seats.length, { ordered: true });
    return seats.map((s, i) => { const q = men ? men[i] : { cls: 'heavy', fid: own, tier: s.r ? 1 : 2, look: null }; return Object.assign(s, { fid: q.fid || own, cls: q.cls, tier: q.tier || 1, look: q.look || null, i, stays: true }); });
  }
  // How rank r answers (omen-camp-art.js line's pose): the nearest shout at a good sign, a stir at a bad one; then all of them.
  function pose(f, crowd, tc) {
    const sd = f.i * 13 + f.r * 7, o = (frame, up) => ({ fu: 0, fw: -1, frame: frame || 'stand', up: up || 0 });
    if (crowd === 'cheer') return f.r < 3 ? o('atk0', Math.floor(tc / 170 + sd) % 2) : o();
    if (crowd === 'murmur') return o(sd % 5 === 0 ? 'ease' : 'stand');
    if (crowd === 'roar') return o(Math.floor(tc / 220 + sd) % 2 ? 'atk0' : 'atk1', Math.floor(tc / 150 + sd) % 2);
    if (crowd === 'steady') return o(f.r === 0 && tc > 300 ? 'atk0' : 'stand');
    if (crowd === 'salute') return o(tc >= 600 && Math.floor(tc / 160 + f.r * 0.5) % 2 ? 'atk0' : 'stand');
    return o((tc * 0.0012 + sd * 0.37) % 4.2 < 0.9 ? 'ease' : 'stand');
  }

  // The sarissas, held upright: more than twice a man's height, over the ranks.
  const pike = S => S.put('pike', 5, 64, 2, 63, g => { g.fillStyle = '#5c4318'; g.fillRect(1, 7, 2, 57); g.fillStyle = '#7d5e26'; g.fillRect(1, 7, 1, 57); g.fillStyle = '#c9d0dc'; g.fillRect(1, 2, 2, 5); g.fillStyle = '#eef2f8'; g.fillRect(1, 0, 1, 5); });
  function sarissas(list, H, t) {
    if (H.cutAt) return;
    H.men.forEach(f => { if (f.cls === 'heavy' && f.fid === 'macedon') list.push({ pic: pike(H.Q.sheet), u: f.u - 6 + Math.sin(t * 0.0009 + f.i * 1.7) * 0.25, w: f.w - 0.4, ord: 0.5 }); });
  }

  const RED = [0.46, 0.08, 0.06], LIT = [0.66, 0.14, 0.1], CLOT = [0.29, 0.05, 0.04];
  function rite(list, H, S, t, now) {
    const sh = H.Q.sheet, pl = S && S.plan, rt = pl ? now - S.startedAt : -1, fg = RITE().figures, arm = rt < 0 ? 'hold' : rt < 260 ? 'up' : rt < 420 ? 'down' : 'low', down = rt >= 420;
    list.push({ pic: O.figure(sh, 'seer|' + arm, [68, -4, 22, 24], [76, 20], r => fg.seer(r, H.side, arm)), u: SEER[0], w: SEER[1], up: STEP });
    list.push({ pic: O.figure(sh, 'ram|' + (down ? 1 : 0), [86, 5, 20, 13], [96, 18], r => fg.ram(r, down)), u: RAM[0] + (rt < 0 && Math.floor(t / 900) % 5 === 0 ? 1 : 0) - (down ? 3 : 0), w: RAM[1] - (down ? 3 : 0), up: STEP, ord: 1 });
    const h = H.Q.C.h, dot = (u, w, col, k) => list.push({ u, w, up: face(w) - 0.2 + h(0, 0) - h(u, w), col, k: k || 1.5, ord: 3 });
    const pour = (i, f, dark) => { const a = head(i), b = tail(i), n = 22; for (let s = 0; s < n * f; s++) { const q = s / (n - 1); dot(lerp(a[0], b[0], q), lerp(a[1], b[1], q), dark ? CLOT : s > n * f - 3 ? LIT : RED, 1.7); } };
    let cursor = null;
    const fill = Math.max(0, Math.min(1, (rt - 420) / 560));
    if (fill > 0) for (let y = -2; y <= 2; y++) for (let x = -5; x <= 5; x++) if ((x / 5.4) ** 2 + (y / 2.5) ** 2 < fill * fill) dot(x * 1.5, 6.6 + y * 1.55, y === 2 ? LIT : RED, 1.9);
    if (rt >= 1050 && rt < pl.motionMs) {                    // wavering at the runnels' heads
      const g = pl.segs.find(s => rt >= s.t0 && rt < s.t1) || pl.segs[pl.segs.length - 1], k = (rt - g.t0) / (g.t1 - g.t0);
      cursor = g.hold ? g.u0 : lerp(g.u0, g.u1, smooth(k));
      const at = head(cursor); dot(at[0], at[1], LIT, 2.4); if (g.hold) pour(Math.round(cursor), 0.08 + 0.14 * Math.sin(k * Math.PI));
    } else if (rt >= 1050) {
      const L = rt - pl.motionMs, w = cursor = pl.winIdx, cup = i => { const e = tail(i); for (let x = -1; x <= 1; x++) dot(e[0] + x * 1.2, e[1] - 0.3, x === 0 && Math.floor(L / 260) % 2 ? LIT : RED, 1.9); };
      if (pl.sev === 'good') { pour(w, Math.min(1, L / 650)); if (L > 650) cup(w); }
      else if (pl.sev === 'bad') pour(w, Math.min(0.5, L / 1500), L > 900);
      else { pour(w, Math.min(1, L / 800)); pour(w + (w >= N - 1 ? -1 : 1), Math.min(0.75, L / 900)); }
    }
    if (S && S.onCursor) S.onCursor(cursor, now);
  }

  II.omen3d.PEOPLE.macedon = {
    build, setting, ways, crowd, pose, rite, also: sarissas, bank: false, fires: [], hour: 'The line is drawn',
    hex: () => ({ red: O.own() }),
    manner: () => { const L = II.omenCampArt.line; return { signAnswers: L.signAnswers, answers: L.answers, cheer: L.cheer }; },
    view: { w: 66, u: 0, pitch: 0.3, dist: 330, tilt: 0.09 },
    // a cold clear morning, the sun not yet over the hills
    morning: { light: [0.72, 0.77, 0.92], hor: [0.9, 0.84, 0.74], mid: [0.53, 0.64, 0.77], top: [0.2, 0.35, 0.58], fire: [0, 0, 0] },
    rest: 620,
    signOn: i => signAt(i).concat(7), leanTo: i => signAt(i)[0],
  };
})();

;
// js/omen-3d-parthia.js
// ── The omens in 3D: Parthia (docs/features/Implemented/omens-3d.md) ─────────────────────
// A host of horsemen in the open under a violet dawn: no bank, round tents of white, grey and brown felt, the king's
// pavilion striped red and cream, the horses tethered in long lines. The magus, veiled lest his breath defile it, wakes
// the sacred fire; it leaps to twelve bronze bowls and walks from one to the next. What it does and when: the 2D rite's
// plan (omen-rites-parthia.js). The stage: omen-3d-stage.js.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const O = II.omen3d.stage, { MAT, hash, smooth, lerp, arc, GU, GW1 } = O;
  const RITE = () => II.omenRiteArt.fire, ALTAR = [0, 15], MAGUS = [-28, 13], TOP = 23, BOWL = 11.5, WAKE = 700, LEAP = 450, N = 12;
  const FIRES = [[-156, 122], [176, 116], [204, 6], [-280, -10], [246, 224], [-240, 236]];
  // The horse lines: [from u, to u, w], a rope from post to post.
  const LINES = [[96, 420, 176], [-420, -120, 190], [120, 440, 268], [-440, -96, 282], [-60, 60, 336]];

  function* build(K, C, bare, T) {
    let k = 0;
    const felt = [MAT.felt, MAT.cloth2, MAT.cloth3], put = [];
    for (let j = 0; j < 5; j++) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      k++;
      const u = s * (108 + i * 66) + (hash(k * 7) - 0.5) * 24, w = [126, 226, 316, 372, 430][j] + (hash(k * 5) - 0.5) * 18, r = 17 + hash(k * 11) * 5;
      if (hash(k * 13) < 0.12 || (s < 0 && j === 0 && i > 0 && i < 4) || LINES.some(l => u > l[0] - r - 14 && u < l[1] + r + 14 && Math.abs(w - l[2]) < r + 12) || FIRES.some(f => Math.hypot(f[0] - u, f[1] - w) < r + 14) || put.some(p => Math.hypot(p[0] - u, p[1] - w) < r + p[2] + 6)) continue;
      put.push([u, w, r]);
      T.round(u, w, Math.atan2(-w, -u) + (hash(k * 3) - 0.5) * 0.6, { r, wall: 13, top: 26 + r * 0.25, cloth: felt[(i >> 1) % 3], trim: k % 3 ? null : MAT.red, n: 11, lamp: hash(k * 41) > 0.6 }, k);
      if (k % 3 === 0) yield;
    }
    for (const [u, w] of [[312, 40], [356, 92], [-344, 44], [-372, -10], [366, -16], [420, 40]]) { k++; T.round(u, w, u > 0 ? Math.PI + 0.2 : -0.2, { r: 20, wall: 13, top: 31, cloth: felt[k % 3], n: 11, lamp: k % 2 === 0 }, k); }
    // ── the king's pavilion, his banner over it
    T.round(-226, 96, Math.PI - 0.5 + Math.PI, { r: 40, wall: 24, top: 62, cloth: MAT.stripe, second: MAT.felt, trim: MAT.gold, n: 16, lamp: true, flag: true, ropes: true }, 99);
    yield;
    T.pennant(-172, 52, C.h(-172, 52) - 2, 56, 26, 8, MAT.red); T.pennant(-40, 300, C.h(-40, 300) - 2, 48, 24, 8, MAT.red); T.pennant(40, 300, C.h(40, 300) - 2, 48, 24, 8, MAT.red);
    // ── the lines: posts, a rope sagging between them; bow cases and quivers on racks, long lances stood together
    LINES.forEach(([a, b, w]) => { const n = Math.max(1, Math.round((b - a) / 54)), at = (i, up) => { const u = lerp(a, b, i / n); return K.P(u, C.h(u, w) + up, w); }; for (let i = 0; i <= n; i++) { K.pole(at(i, -2), at(i, 17), 0.9, MAT.stake); if (i < n) { K.pole(at(i, 15), at(i + 0.5, 11.5), 0.35, MAT.rope); K.pole(at(i + 0.5, 11.5), at(i + 1, 15), 0.35, MAT.rope); } } });
    T.rounds(182, 60, 0.12, 4, MAT.leather); T.rounds(-304, 34, -0.2, 3, MAT.bronze);
    [[230, 60], [-296, -44], [226, -14], [-92, 132], [86, 132]].forEach(p => T.pila(p[0], p[1]));
    T.chest(-186, 14, 0.3, 1); T.chest(-202, 24, -0.2, 0.8); T.cart(214, -54, 0.5); [[160, -30], [167, -24], [154, -23]].forEach(([u, w]) => T.jar(u, w)); [[178, -38], [186, -32]].forEach(([u, w], i) => T.sack(u, w, i));
    FIRES.forEach(([u, w]) => T.hearth(u, w));
  }
  // The fire altar on its steps; twelve bronze bowls on their tripods.
  function setting(K, C) {
    const M = K.local(ALTAR[0], ALTAR[1], 0), B = (h, y0, y1, v, t) => { K.set(MAT.marble, v); K.block(M, -h, h, y0, y1, -h, h, null, t); };
    B(15, -3, 2.4, -0.3); B(11.5, 2.4, 4.8, 0.1); B(8.6, 4.8, 7, 0.3); B(4.8, 7, 15.4, 0); B(6.8, 15.4, 17.4, 0.3); B(9, 17.4, 19.6, 0.1); B(11, 19.6, 21.6, 0.5);
    K.casts(false); K.face(M(0, 0, 0), MAT.dark, M(-7, 21.8, -7), M(7, 21.8, -7), M(7, 21.8, 7), M(-7, 21.8, 7)); [[0, 0.8], [2, 2.8], [-2, 2.2]].forEach(([d, r]) => K.pole(M(-5.5, 22 + r * 0.4, d), M(5.5, 22.2 + r * 0.4, -d), 1, MAT.stake)); K.casts(true);
    for (let i = 0; i < N; i++) {
      const [u, w] = arc(i), y = C.h(u, w), n = 8, o = K.P(u, y + BOWL, w), at = (j, r, up) => K.P(u + Math.cos(j / n * 6.2832) * r, y + up, w + Math.sin(j / n * 6.2832) * r);
      for (let j = 0; j < 3; j++) { const a = j / 3 * 6.2832 + 0.5; K.pole(K.P(u + Math.cos(a) * 3.8, y - 1, w + Math.sin(a) * 3.8), K.P(u + Math.cos(a) * 2, y + BOWL - 3, w + Math.sin(a) * 2), 0.55, MAT.bronze); }
      K.set(MAT.bronze, 0.2); for (let j = 0; j < n; j++) K.face(o, null, at(j, 1.6, BOWL - 3.6), at(j + 1, 1.6, BOWL - 3.6), at(j + 1, 4.4, BOWL), at(j, 4.4, BOWL));
      K.casts(false); K.face(K.P(u, y, w), MAT.dark, ...Array.from({ length: n }, (_, j) => at(j, 4, BOWL - 0.5))); K.casts(true);
    }
  }
  function ways(u, au, w, jit, v) {
    const rd = Math.hypot(u / 204, (w + 28) / 150) + jit * 0.007;
    let t = 0.92 * smooth((1.06 - rd) / 0.24);
    t = Math.max(t, 0.6 * smooth((40 - Math.abs(u + jit * 0.8)) / 22) * smooth((470 - w) / 90) * smooth((w + 60) / 40));
    LINES.forEach(([a, b, l]) => { t = Math.max(t, 0.8 * smooth((24 - Math.abs(w - l + 6 + jit * 0.5)) / 14) * smooth((u - a + 26) / 24) * smooth((b + 26 - u) / 24)); });   // (where the horses stand)
    return Math.max(t, 0.5 * smooth((480 - au) / 80) * smooth((470 - w) / 60) * smooth((v - 0.44) / 0.22));
  }
  // Ash about the altar, hay along the lines.
  function strew(g, bare) {
    LINES.forEach(([a, b, l], q) => { for (let i = 0; i < 260; i++) { g.fillStyle = i % 3 ? '#a08a4c' : '#c4ae66'; g.fillRect(Math.round(lerp(a, b, hash(i * 7 + q)) + GU), Math.round(GW1 - (l + 4 + hash(i * 11 + q) * 9)), 2, 1); } });
    if (bare) return;
    for (let i = 0; i < 700; i++) { const a = hash(i * 7) * 6.2832, r = 18 + Math.pow(hash(i * 11), 1.6) * 40; g.fillStyle = hash(i * 3) > 0.5 ? 'rgba(190,182,168,0.6)' : 'rgba(96,88,78,0.6)'; g.fillRect(Math.round(ALTAR[0] + Math.cos(a) * r + GU), Math.round(GW1 - (ALTAR[1] + Math.sin(a) * r * 0.8)), 1, 1); }
  }
  const stands = H => LINES.flatMap(([a, b, w], q) => Array.from({ length: Math.floor((b - a - 24) / 47) + 1 }, (_, i) => { const s = i * 7 + q * 13; return { pic: O.horse(H.Q.sheet, 1 + s % 9), flip: hash(s) < 0.45, u: a + 14 + i * 47 + (hash(s * 3) - 0.5) * 8, w: w - 7 + (hash(s * 5) - 0.5) * 5, shade: [8, 17] }; }));

  function rite(list, H, S, t, now) {
    const sh = H.Q.sheet, pl = S && S.plan, rt = pl ? now - S.startedAt : -1, up = pl && rt < WAKE + LEAP, fg = RITE().figures;
    fg.dress(H.side);
    list.push({ pic: O.figure(sh, 'magus' + (up ? 1 : 0), [60, 4, 22, 28], [68, 32], r => fg.magus(r, up)), u: MAGUS[0], w: MAGUS[1], shade: [8, 6.5] });
    const flame = (u, w, h, k, i) => { if (k > 0.05) list.push({ pic: O.flame(sh, Math.floor(t / 85 + i * 3) % 8), u, w, up: h, k, glow: true, ord: 1 }); };
    const spark = (a, b, q) => { for (let i = 0; i < 12; i++) { const s = Math.max(0, Math.min(1, q - i * 0.04)); list.push({ u: lerp(a[0], b[0], s) + Math.sin(rt * 0.03 + i) * 0.7, w: lerp(a[1], b[1], s), up: lerp(a[2], b[2], s) + Math.sin(s * Math.PI) * 20, col: i % 2 ? [1, 0.77, 0.32] : [1, 0.94, 0.7], k: 1.9 - i * 0.11, ord: 5 }); } };
    const bowl = i => { const p = arc(i); return [p[0], p[1], BOWL]; };
    // the walking fire burns in the bowls nearest it; every bowl keeps an ember
    let cursor = null, big = 0.75, at = null, glow = 0;
    const burn = (c, scale, boost) => { for (let i = 0; i < N; i++) { const p = bowl(i), near = c == null ? 0 : Math.max(0, 1 - Math.abs(c - i) / 0.9), k = near * 0.62 * (scale == null ? 1 : scale) + (boost && boost[i] || 0);
      if (k > 0.08) flame(p[0], p[1], p[2] - 1, k, i); else for (let e = -1; e <= 1; e++) list.push({ u: p[0] + e * 1.7, w: p[1] - 2.6, up: p[2] - 1 + (e ? 0 : 0.5), col: (Math.floor(t / 260 + e * 1.7 + i) & 3) ? [0.78, 0.2, 0.08] : [1, 0.42, 0.14], k: 1.3, ord: 3 });
      if (k > glow) { glow = k; at = p; } } };
    if (rt < 0) burn(null);
    else if (rt < WAKE + LEAP) { big = 0.75 + smooth(Math.min(1, rt / WAKE)) * 0.6; burn(null); if (rt >= WAKE) spark([ALTAR[0], ALTAR[1], TOP + 14], bowl(5.5), (rt - WAKE) / LEAP); }
    else if (rt < pl.motionMs) {
      const g = pl.segs.find(s => rt >= s.t0 && rt < s.t1) || pl.segs[pl.segs.length - 1], k = (rt - g.t0) / (g.t1 - g.t0);
      cursor = g.hold ? g.u0 + Math.sin(k * Math.PI * 2) * 0.15 : lerp(g.u0, g.u1, smooth(k)); big = 0.95; burn(cursor);
    } else {
      const L = rt - pl.motionMs, w = cursor = pl.winIdx, p = bowl(w);
      if (pl.sev === 'good') {                               // it blazes up, tall and bright; the altar answers
        big = 1.3; burn(w, 1, { [w]: Math.min(1, L / 600) * 0.75 });
        for (let i = 0; i < 7; i++) { const q = (L * 0.0011 + i / 7) % 1; list.push({ u: p[0] + Math.sin(i * 2.3 + L * 0.004) * 3, w: p[1], up: p[2] + 20 + q * 22, col: [1, 0.9, 0.6], k: 1.5 * (1 - q), ord: 5 }); }
      } else if (pl.sev === 'bad') {                         // it gutters out in black smoke; the altar sinks low
        const f = Math.max(0, 1 - L / 900); big = 0.35 + 0.4 * f; burn(w, f);
        for (let i = 0; i < 20; i++) { const q = (i / 20 + t * 0.0004) % 1; if (L > 250) list.push({ smoke: 0.72 * (1 - q) * Math.min(1, (L - 250) / 500), tone: 2, r: 2 + q * 5, u: p[0] + Math.sin(t * 0.0025 + i * 2.1) * (1 + q * 4) - q * 10, w: p[1], up: p[2] + 1 + q * 44 }); }
      } else {                                               // it leaps to and fro between it and the next
        const v = w + (w >= N - 1 ? -1 : 1), on = Math.floor(L / 420) % 2 ? v : w; big = 0.95; burn(on, 1, { [on]: 0.3 });
        const a = bowl(on === w ? v : w), b = bowl(on); spark([a[0], a[1], a[2] + 5], [b[0], b[1], b[2] + 5], (L % 420) / 420);
      }
    }
    flame(ALTAR[0], ALTAR[1] - 1, TOP - 1, big, 2); flame(ALTAR[0] + 4, ALTAR[1], TOP - 1, big * 0.7, 5);
    H.glows = at ? [{ u: at[0], w: at[1], up: at[2] + 4, r: 60 + 110 * Math.min(1, glow) }] : null;
    if (S && S.onCursor) S.onCursor(cursor, now);
  }

  II.omen3d.PEOPLE.parthia = {
    build, setting, ways, strew, stands, rite, bank: false, hour: 'Grey dawn',
    hex: () => ({ red: O.own(), cloth2: ['#4a4842', '#64625a', '#7e7c72', '#98968a', '#b2b0a2'], cloth3: ['#3e2c1e', '#56402c', '#6e563c', '#886e50', '#a28866'] }),
    fires: [{ u: ALTAR[0], w: ALTAR[1] - 4, up: TOP, bowl: true, altar: true, r: 185, k: 0 }].concat(FIRES.map(([u, w]) => ({ u, w, up: 1, r: 160, smoke: true }))),
    view: { w: 74, u: 0, pitch: 0.24, dist: 352, tilt: 0.085 },
    // before the sun: violet over a line of rose, the fires still the brightest things
    morning: { light: [0.44, 0.43, 0.6], hor: [0.7, 0.44, 0.42], mid: [0.29, 0.25, 0.39], top: [0.09, 0.11, 0.22], fire: [1.3, 0.86, 0.42] },
    rest: 700,
    signOn: i => { const p = arc(i); return [p[0], p[1] - 9, 3]; },    // (on the plaque at the bowl's foot)
    leanTo: i => arc(i)[0],
  };
})();

;
// js/omen-3d.js
// ── The omens in 3D: the scene (docs/features/Implemented/omens-3d.md) ──────────────────
// A field battle in 3D by a people with a scene of its own (omen-3d-<people>.js) opens in its camp at first light (a sea
// battle on its flagship's deck, or ashore before sailing: omen-3d-sea.js), standing in the battle's own field just past its edge. The battle is made in full first, with the omen
// rolled (omens.js hands the roll here: take); then the march waits while the rite shows it — the words, the signs and
// their timings omen-camp.js's own (play, refuse) —, the camera looks up into the sky, the morning turns there into the
// battle's hour and weather, and it comes down on the army on the march (battle-rts-march.js's own ride). The camp stays
// behind the battle's edge. No rule is touched: visual only.
//   battle.js: wanted, open → cover, take · battle-rts-terrain.js: pitch · battle-rts-march.js: begin, camera ·
//   battle-rts-3d.js, while X.rite: look, clouds, solids, moving; alone (no army, no weather is drawn).
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const O = II.omen3d.stage, PEOPLE = II.omen3d.PEOPLE, { smooth, lerp } = O;
  // The cut, ms from the men setting off: they are seen to go (GO), the camera looks up (UP) till only sky is left (PEAK,
  // radians), stays while the hour turns (a people's rest), comes down beside the general (DOWN); his ride, s.
  const GO = 450, UP = 2000, DOWN = 2900, PEAK = 0.66, RIDE = 5;   // (up in 1 s, down in 1.5: too fast — the user, 2026-12-22)
  const OPEN = 3400;                                  // out of the morning sky down into the camp, ms
  const POSES_MOST = 900;                             // the men's poses waited for at most, ms
  const WORDS_AT = 2900;                              // the rite's words, ms into it
  const TITLE_LEAST = 1700;                           // the morning's name stays readable, ms
  const HOLD = 350, FALL = 3300, STEADY = 10, SETTLE = 4000;                      // with no camp (take's bare): the sky held, then the camera down out of it, ms
  const MADE_MOST = 30000;                            // the field waited for at most, ms (as the 2D camp's)
  const PITCH = { x: -O.FRONT - 62, slide: 160, most: 8, ease: 140, keep: 0.25 };   // the camp: its gate and ditch just past the edge

  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const peopleOf = domain => { const P = PEOPLE[II.utils.playerKey()]; return !P ? null : domain === 'sea' ? II.omen3d.atSea(P) : P; };

  /** Whether the player's field battle opens in a 3D camp. */
  function wanted() {
    return !!peopleOf() && !!II.rtsView && II.rtsView.wants3d() && !II.utils.prefersReducedMotion() && !!(II.omenCamp && II.omenCamp.riteFor('land'));
  }
  /** Whether his sea battle, seen in 3D, opens in one. */
  function wantedAtSea() {
    return !!peopleOf() && !!II.seaBattle && II.seaBattle.supported() && !II.utils.prefersReducedMotion() && !!(II.omenCamp && II.omenCamp.riteFor('sea'));
  }

  // ── Where the camp stands ──────────────────────────────────────────────────
  /** The camp pitched on a battle's ground G (battle-rts-terrain.js make, o its making): past your edge, at the field's
   *  middle or slid along the edge off a road, water and steep ground, its own ground levelled and its woods cleared —
   *  nothing within the battle's edge changes. G.camp: { x, z, on(x, z): nothing grows there, clear(plan), bend(w) }. */
  function pitch(G, o) {
    const TR = II.rts.terrain, x = PITCH.x, mid = o.H / 2, W0 = O.REAR - 40, W1 = O.FRONT + 40, U = O.SIDE + 40, hw = G.track ? G.track.hw : 0;
    let best = null;
    for (let k = 0; k <= PITCH.most * 2; k++) {
      const z = mid + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * PITCH.slide;
      let bad = 0, lo = Infinity, hi = -Infinity, sum = 0, n = 0;
      for (let u = -U; u <= U; u += 90) for (let w = W0; w <= W1; w += 90) {
        if (TR.trackD(G, x + w, z + u) < hw + 12) bad++;
        if (TR.waterD(G, x + w, z + u) < 12) bad += 5;
        const h = TR.height(G, x + w, z + u);
        lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; n++;
      }
      const cost = bad * 60 + (hi - lo) + Math.abs(z - mid) * 0.12;
      if (!best || cost < best.cost) best = { z, cost, h: sum / n };
    }
    const z = best.z, inside = (px, pz, m) => px > x + W0 - m && px < x + W1 + 20 + m && Math.abs(pz - z) < U + m;
    // (levelled: a share of its rise and fall kept, easing out to the land about it, and to nothing at the battle's edge)
    const r = G.nx + 1, E = PITCH.ease;
    for (let j = 0; j <= G.nz; j++) {
      const pz = G.Z0 + j * G.cell, ku = 1 - smooth((Math.abs(pz - z) - U) / E);
      if (ku <= 0) continue;
      for (let i = 0; i <= G.nx; i++) {
        const px = G.X0 + i * G.cell;
        if (px > -4) break;
        const k = ku * smooth((px - (x + W0 - E)) / E) * smooth((-4 - px) / 60), q = j * r + i;
        if (k > 0) G.hs[q] += (best.h - G.hs[q]) * (1 - PITCH.keep) * k;
      }
    }
    // (the woods it is cut into: those wholly past the edge; one reaching into the battle keeps its rules)
    const kept = w => w[0] + w[2] * 1.3 > 0 || !inside(w[0], w[1], w[2]);
    G.woods = G.woods.filter(kept); G.copses = G.copses.filter(kept);
    G.edgeN = G.woods.map((w, i) => 31 + i);
    // the way worn from the gate to where the columns stand as the march opens (to), wandering, back to the field's middle
    const to = (o.room ? o.room.a : o.addX) + window.BATTLE_RTS.deploy.front - 670, F = O.FRONT;
    const bend = w => { const q = (w - F) / 900; return Math.sin(q * 2.1) * 34 * smooth(q * 1.4) + (mid - z) * smooth((w - F - 90) / Math.max(400, to - x - F - 90)); };
    G.camp = {
      x, z, bend,
      on: (px, pz) => inside(px, pz, 10) || (px > x + F + 48 && px < to - 200 && Math.abs(pz - z - bend(px - x)) < 26),
      clear: p => {
        p.houses = p.houses.filter(b => !inside(b.x, b.z, 90));
        p.plots = p.plots.filter(b => !inside(b.x, b.z, Math.max(b.hu, b.hv)));
        p.walls = p.walls.filter(w => !inside(w.a[0], w.a[1], 30) && !inside(w.b[0], w.b[1], 30));
        p.trees = (p.trees || []).filter(t => !inside(t.x, t.z, 40));
      },
    };
  }

  // ── The scene, before its field is there ───────────────────────────────────
  /** A battle's 3D rite: op the opening (battle-march.js), domain 'land' or 'sea'. It is handed the roll (take), then the
   *  march (begin) — at sea the battle's stage (beginSea: omen-3d-sea.js). */
  function open(op, domain) {
    const P = peopleOf(domain), H = { op, domain: domain || 'land', P: Object.assign({}, P, { hex: P.hex ? P.hex() : null }), side: II.mapHosts.sideOf(II.utils.playerKey()), things: [], glows: null, sea: null, stage: null, show: null, veil: null, veilAt: 0, weather: null,
      R: null, X: null, S: null, Q: null, men: [], skips: [], t0: 0, gone: 0, cutAt: 0, over: false, skip: false, alone: false, nk: 0, flash: 0 };
    Object.assign(H, { cover: s => cover(H, s), take: (show, bare) => take(H, show, bare), begin: R => begin(H, R), drop: () => drop(H), held: () => !!H.veil && !H.over && !H.failed && !H.Q && !H.bare, idle: () => H.alone && !H.gone && !!H.t0 && performance.now() - H.t0 > 300, camera: R => camera(H, R),
      look: dt => look(H, dt), clouds: () => clouds(H), solids: (VP, eye, l) => { if (H.Q) O.solids(H.Q, H.X, VP, eye, l); }, moving: (m, l) => people(H, m, l), end: () => end(H), beginSea: B => II.omen3d.beginSea(H, B, SCENE) });
    op.rite = H;
    op.onSkip(() => { H.skip = true; });
    return H;
  }
  const css = c => 'rgb(' + c.map(v => Math.round(v * 255)).join(',') + ')';
  /** The morning's sky over the battle while its field is made, the hour's name in it. */
  function cover(H, stage) {
    const M = H.P.morning, el = H.veil = document.createElement('div');
    H.stage = stage;
    el.className = 'omen3d-morning';
    el.style.setProperty('--sky-low', css(mix(M.mid, M.top, 0.1)));
    el.style.setProperty('--sky-top', css(M.top));
    const small = document.createElement('small'), name = document.createElement('strong');
    small.textContent = H.P.hour;
    name.textContent = 'The morning of the battle';
    el.append(small, name);
    stage.area.appendChild(el);
    stage.area.classList.remove('battle-augury');
    H.veilAt = performance.now();
  }
  /** The omen rolled ({ domain, rolled, OM, ORDER, root }; none: no augury), shown later. Resolves once the field is made.
   *  bare ({ onFall(ms), wait() } or true): no camp either, the camera comes down out of the morning's sky onto the march (a new
   *  player's first battle: first-battle.js); onFall as it starts down, ms: how long it takes; the field made, it stays in the sky
   *  while wait() says so. */
  function take(H, show, bare) {
    H.show = show || null; H.asked = true; H.bare = bare || null;
    const t0 = performance.now(), ready = H.stage.ready;
    return new Promise(done => {
      // (at sea the battle is made in one go once this is done: its programs and its ships ahead of it, a step at a time —
      // battle-sea.js ahead —, and the name seen first)
      if (H.domain === 'sea') { const A = H.stage.ahead; (function ask() { const t = performance.now(); let all = !A; while (!all && performance.now() - t < 12) { const r = A.next(); if (r === null) break; all = r; } if ((all && t - t0 > 420) || t - t0 > MADE_MOST) done(); else setTimeout(ask, 8); })(); return; }
      (function ask() { if ((!ready || ready(true) || performance.now() - t0 > MADE_MOST) && !(H.bare && H.bare.wait && H.bare.wait())) done(); else setTimeout(ask, 40); })();
    });
  }
  // The cover gone: faded, or at once.
  function unveil(H, now) {
    const el = H.veil;
    if (!el) return;
    H.veil = null;
    if (now) { el.remove(); return; }
    el.classList.add('is-clear');
    setTimeout(() => el.remove(), 900);
  }
  /** No scene after all (skipped before it began, the 3D view failed): the battle goes on as without one. */
  function drop(H) {
    // (the cover off only once the battle stands drawn under it: its first frames send every picture, 0.3 s of them, and it had begun to
    // fade over a picture that stood still)
    let n = 0;
    const lift = () => { if (++n < 4) requestAnimationFrame(lift); else unveil(H); };
    lift();
    if (H.weather) II.audio.weather(H.weather);
    H.over = true;
  }

  // ── In its field ───────────────────────────────────────────────────────────
  /** The march handed over, held (battle-rts-march.js begin): the camp made a slice at a time under the cover, then shown. */
  function begin(H, R) {
    if (H.bare) { fall(H, R); return false; }             // (the march isn't held)
    const X = H.X = R.v3, G = R.S.ground, camp = G && G.camp;
    if (!camp || !H.asked) { drop(H); return false; }
    H.R = R; H.at = camp; X.rite = H; H.alone = true;
    H.rideYaw = R.march.dir * (Math.PI / 2 - window.BATTLE_RTS.march.rideAt[3]);
    R.march.ride = RIDE;
    skyClouds(H);
    // (the way out ends where the last of the columns stands)
    const tail = R.march.moved.length ? Math.min.apply(null, R.march.moved.map(u => u.x - u.d / 2)) : 0;
    raise(H, O.make(X, R, { people: H.P, bare: !H.show, x: camp.x, z: camp.z, bend: camp.bend, army: tail - camp.x > 900 ? Math.round(tail - camp.x) : 0 }), () => R.dead || H.X !== X);
    return true;
  }
  // No camp: the columns are on the march under the cover; once drawn, it goes, and the camera looks down out of the sky.
  function fall(H, R) {
    const X = H.X = R.v3;
    if (H.weather) II.audio.weather(H.weather);
    if (!X || H.skip) { unveil(H); H.over = true; return; }
    H.R = R; X.rite = H; H.cutAt = performance.now();
    H.rideYaw = R.march.dir * (Math.PI / 2 - window.BATTLE_RTS.march.rideAt[3]);
    R.march.ride = RIDE;
    skyClouds(H);
    // (drawn under the cover first, the HUD too, unseen, the columns held: its pictures sent, every first drawing done. Down only
    // once STEADY frames in a row have come on time — by the quickest seen, so a slow machine isn't held —, SETTLE ms at most)
    H.still = true;
    II.rts.ui.ahead(R.ui, R, true);
    const from = performance.now();
    let last = from, quick = Infinity, steady = 0;
    const down = () => {
      if (R.dead) return;
      const now = performance.now(), gap = now - last;
      last = now; quick = Math.min(quick, Math.max(8, gap)); steady = gap < Math.max(30, quick * 1.6) ? steady + 1 : 0;
      if (!H.over && now - from < SETTLE && (now - from < 300 || steady < STEADY)) { requestAnimationFrame(down); return; }
      H.still = false;
      if (H.over) return;
      H.t0 = performance.now();
      unveil(H);
      if (H.bare.onFall) H.bare.onFall(HOLD + FALL);
    };
    requestAnimationFrame(down);
  }
  // The place made (it: the stage's make), then the cover off it. dead(): its battle gone meanwhile.
  function raise(H, it, dead) {
    const slice = () => {
      if (dead() || H.over) return;
      const t = performance.now();
      let r;
      try { do r = it.next(); while (!r.done && performance.now() - t < 30); }   // (nothing moves under the cover)
      catch (e) { console.error('[Omens 3D] the camp failed; the march without it:', e); H.failed = true; return; }
      if (!r.done) { setTimeout(slice, 2); return; }
      H.Q = r.value; H.men = H.P.crowd ? H.P.crowd(H) : crowd(H);
      if (H.P.stands) H.things = H.P.stands(H).filter(e => e.pic);
      if (H.P.warm) H.sky3 = H.P.warm(H.X);
      if (!H.skip) play(H);                               // (the words made under the cover too, opened once the camera is down)
      let n = 0;
      const lift = () => {                              // (drawn a few times under the cover first: its pictures sent)
        if (dead() || H.over) return;
        if (++n < 4 || performance.now() - H.veilAt < TITLE_LEAST) { requestAnimationFrame(lift); return; }
        H.t0 = performance.now();
        unveil(H);
        setTimeout(() => { if (!dead() && !H.over && !H.skip) openWords(H); }, WORDS_AT);
      };
      // (the poses they will strike painted under the cover too, POSES_MOST ms at most: what is left then goes on a little a frame, people)
      const till = performance.now() + POSES_MOST, poses = () => {
        if (dead() || H.over) return;
        if (H.skip || H.poses === null || performance.now() > till) { requestAnimationFrame(lift); return; }
        const c = H.X.cam, yaw = c.yaw, end = performance.now() + 24; c.yaw = Math.PI / 2;               // (as the camera comes to rest)
        try { const it = H.poses || (H.poses = posesAhead(H)); let r; do r = it.next(); while (!r.done && performance.now() < end); if (r.done) H.poses = null; } finally { c.yaw = yaw; }
        setTimeout(poses, 2);
      };
      poses();
    };
    setTimeout(slice, 0);
  }
  // The rite's words, signs, timings and answers: the 2D scene's own, over this camp.
  function play(H) {
    const now = performance.now(), root = document.getElementById('omen-wheel-root'), q = H.show;
    const op = { kind: 'rite', reduced: false, onSkip: f => { H.skips.push(f); if (H.skip) f(); } };
    const st = Object.assign({}, H.stage, { opening: op, ready: null, onSign: null, domain: H.domain, storm: false });
    const S = H.S = { placed: true, waits: [], stage: st, camp: H.P.manner ? H.P.manner() : {}, rite: II.omenCamp.riteFor(H.domain), side: null, st: { crowd: 'watch', general: 'stand', tc: 0, roster: st.roster }, crowdAt: now, birth: now,
      plan: null, startedAt: 0, dipAt: 0, closed: false, timers: [], chrome: null, k: 1, ox: 0, oy: 0, L: { rite: { x: 0, y: 0 }, watchers: [{ b: 300 }], general: { x: 0, b: 300 } } };
    st.campScene = S;
    const done = q ? II.omenCamp.play({ stage: st, domain: H.domain, rolled: q.rolled, OM: q.OM, ORDER: q.ORDER, root }) : II.omenCamp.refuse({ stage: st, root, domain: H.domain });
    root.classList.add('omen-camp--3d');
    if (H.P.signIn) root.classList.add('omen-camp--sky');
    done.then(() => leave(H));
  }
  function openWords(H) {
    const S = H.S, l = S && S.waits;
    if (!l || S.closed) return;
    S.waits = null; S.crowdAt = performance.now();
    placeWords(H);
    l.forEach(f => f());
  }
  // The men set off: the camera goes, once.
  function leave(H) {
    if (H.gone || H.over) return;
    H.gone = performance.now();
    H.from = Object.assign({}, H.set);
  }
  /** The battle's screen gone mid-scene. */
  function end(H) {
    if (!H.over && H.S && !H.S.closed) H.skips.forEach(f => f());
    H.over = true; H.alone = false;
    unveil(H, true);
  }

  // How far the look is turned up to the sky, 0–1: down out of it into the camp, and up into it at the cut.
  function upK(H, now) {
    if (H.bare) return H.t0 ? 1 - smooth((now - H.t0 - HOLD) / FALL) : 1;
    const e = H.gone ? now - H.gone - GO : 0, rest = H.P.rest;
    const down = H.t0 ? 1 - smooth((now - H.t0 - 250) / OPEN) : 1;
    if (!H.gone) return down;
    return Math.max(down, e < UP ? smooth(e / UP) : e < UP + rest ? 1 : 1 - smooth((e - UP - rest) / DOWN));
  }
  const cutTime = H => GO + UP + H.P.rest * 0.7;
  // How much of the morning is left, 0–1: gone while the camera is in the sky.
  const morningK = (H, now) => (H.bare ? (H.t0 ? 1 - smooth((now - H.t0) / (HOLD + FALL * 0.7)) : 1) : !H.gone ? 1 : 1 - smooth((now - H.gone - GO - UP * 0.55) / (UP * 0.45 + H.P.rest)));
  // The hour: the field's sky, light and haze between the morning's and the battle's own (its weather's too); the fires' light.
  function hour(H, now) {
    const X = H.base || H.X, N = H.P.morning, k = H.nk = morningK(H, now), L = H.Q && H.Q.lit;
    const D = H.day || (H.day = { look: X.look, sky: X.sky, haze: X.haze });
    if (k <= 0) {
      if (X.look !== D.look) { X.look = D.look; X.sky = D.sky; X.haze = D.haze; }
      if (L) L.n = 0;
      return;
    }
    const f = H.gone ? 0 : H.flash, hor = mix(D.sky.hor, N.hor, k), clear = window.BATTLE_RTS.view3d.haze, a = D.look.hz || clear, hz = {};
    const near = N.mist ? Object.assign({}, clear, { clear: N.mist[0], haze: N.mist[1] }) : clear;   // (mist: the haze near and thick)
    Object.keys(a).forEach(q => { hz[q] = typeof near[q] === 'number' ? lerp(a[q], near[q], k) : a[q]; });
    X.sky = Object.assign({}, D.sky, { hor, mid: mix(D.sky.mid || D.sky.hor, N.mid, k), top: mix(D.sky.top, N.top, k), sunR: k > 0.5 ? 0 : D.sky.sunR, bands: k > 0.02 ? 64 : D.sky.bands });
    X.haze = hor;
    X.look = Object.assign({}, D.look, { light: mix(D.look.light, N.light.map((v, i) => v + [0.3, 0.2, 0.08][i] * f), k), haze: hor, hz, edge: 1 - k });
    if (!L) return;
    const C = H.Q.C, F = (H.glows && !H.gone ? H.P.fires.concat(H.glows) : H.P.fires).slice(0, 12);
    L.night = k; L.col = N.fire.map(v => v * k); L.n = F.length;
    F.forEach((e, i) => {
      if (e.altar && !H.show) { L.f[i * 4 + 3] = 1; return; }
      const [x, z] = C.at(e.u, e.w), w = 1 + 0.035 * Math.sin(now * 0.009 + i * 2.3) + 0.025 * Math.sin(now * 0.0231 + i * 4.1);   // (each flickers a little by itself)
      L.f.set([x, C.h(e.u, e.w) + e.up + 7, z, e.r * w], i * 4);
    });
  }
  // The scene over: the battle's own hour, no firelight in the camp.
  function settle(H) {
    H.over = true; H.nk = 0;
    if (H.day) Object.assign(H.base || H.X, H.day);
    if (H.Q) H.Q.lit.n = 0;
  }
  /** The frame's eye (battle-rts-3d.js frame, its camera's matrices made): turned up past the level, its height eased —
   *  the game's camera follows the ground under what it looks at, so on the ride it bobbed over every rise. */
  function look(H, dt) {
    const c = H.X.cam, m = c.m;
    if (H.over || c.ortho || !m) return;
    const now = performance.now(), k = upK(H, now), MM = II.rts.camera3d.M;
    if (H.sea ? H.gone && now - H.gone > GO + UP + H.P.rest + DOWN : !H.R.march) { settle(H); return; }   // (the march done: the game's camera alone)
    hour(H, now);
    if (H.ey == null) { H.ey = m.eye[1]; H.ty = m.ty; } else { const q = 1 - Math.exp(-dt / 0.45); H.ey += (m.eye[1] - H.ey) * q; H.ty += (m.ty - H.ty) * q; }
    const eye = [m.eye[0], H.ey, m.eye[2]], dx = c.tx - eye[0], dz = c.tz - eye[2];
    const el = Math.atan2(H.ty - eye[1], Math.hypot(dx, dz)) + (H.cutAt ? 0 : H.P.view.tilt), yaw = Math.atan2(dx, -dz);
    const e = lerp(el, PEAK, k), y = H.gone && !H.cutAt ? lerp(yaw, H.rideYaw, k) : yaw;
    const Vm = MM.look(eye, [eye[0] + Math.sin(y) * Math.cos(e) * 1000, eye[1] + Math.sin(e) * 1000, eye[2] - Math.cos(y) * Math.cos(e) * 1000], [0, 1, 0]), VP = MM.mul(m.P, Vm);
    if (H.sky) H.sky.forEach(cl => { cl.cx = eye[0]; cl.cz = eye[2]; });      // (as far off from the camp as from the columns: they stay where they are over the cut)
    if (H.sea && !H.cutAt) H.sea.eye(m, Vm, VP, eye, now);     // (a deck's own eye kept: the sea heaves about it)
    c.m = Object.assign(m, { VP, eye, ty: H.ty, inv: MM.inv(VP), VPf: m.Pf ? MM.mul(m.Pf, Vm) : null });
    if (H.sea && !H.cutAt) H.sea.heave(m, Vm);
  }
  // (the clouds are pictures lit for the day: before it only shapes a little lighter than the sky)
  function clouds(H) {
    if (H.over || H.nk <= 0.004) return;
    const N = H.P.morning, dim = mix(N.mid, N.hor, 0.6).map(v => Math.min(1, v * 1.24));
    H.X.gl.uniform3fv(H.X.SPRITE.u.uLight, mix([1, 1, 1], dim, H.nk));
  }
  // A few of the field's own clouds hung up where the camera looks at the cut.
  function skyClouds(H) {
    const X = H.base || H.X;
    if (!X.clouds || !X.clouds.length) return;
    const at = [[-0.33, 0.62], [-0.1, 0.8], [0.13, 0.55], [0.36, 0.72], [0.02, 0.4], [-0.52, 0.86], [0.55, 0.48]], n0 = X.clouds.length, gl = X.gl;
    H.sky = at.map(([a, el], i) => Object.assign({}, X.clouds[i % n0], { a: H.rideYaw - Math.PI / 2 + a, el }));
    const d = new Float32Array(X.cloudData.length / n0 * (n0 + H.sky.length));
    X.clouds = X.clouds.concat(H.sky); X.cloudData = d;
    gl.bindBuffer(gl.ARRAY_BUFFER, X.cloudBuf); gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW);
  }
  /** The camera's place this frame (battle-rts-march.js camera); false: the march's own ride. */
  function camera(H, R) {
    const c = H.X.cam, now = performance.now(), P = H.P, V = P.view, G = H.at;
    if (H.over || H.cutAt) return false;
    if (H.skip) H.skips.forEach(f => f());              // (the words with it)
    if (H.skip || H.failed) { cut(H, R, now); settle(H); unveil(H); return false; }
    if (!H.gone) {
      const k = smooth(H.t0 ? (now - H.t0) / 5600 : 0), S = H.S;
      let near = 0, gu = 0;
      if (S && S.plan) { near = smooth((now - S.startedAt - S.plan.motionMs) / 1400) * (P.leanTo ? 1 : 0.5); gu = P.leanTo ? P.leanTo(S.plan.winIdx) : 0; }
      H.set = { tx: G.x + V.w - near * 6, tz: G.z + V.u + gu * 0.04 * near, yaw: Math.PI / 2 + (1 - k) * 0.05, pitch: V.pitch + (1 - k) * 0.03, dist: V.dist + (1 - k) * 46 - near * 14, ortho: false, follow: false };
      Object.assign(c, H.set);
      placeWords(H);
      return true;
    }
    Object.assign(c, H.from);                           // (gone: the camp's place held till the cut)
    if (now - H.gone < cutTime(H)) return true;
    cut(H, R, now);
    return false;
  }
  // The scene is changed, up in the sky: the armies on the march, the battle's weather and its sound.
  function cut(H, R, now) {
    H.cutAt = now; H.alone = false; H.ey = null;
    if (H.weather) II.audio.weather(H.weather);
    if (H.onCut) H.onCut();
    if (H.sea) { H.sea.cut(H.skip); return; }
    if (R.march && R.march.moved.length && !H.skip) { II.audio.bed('march'); R.march.tramp = 1; }
  }

  // The words and the signs where the scene puts them.
  function placeWords(H) {
    const S = H.S, C = S && S.chrome, c = H.X.cam, Q = H.Q && H.Q.C, P = H.P, C3 = II.rts.camera3d;
    if (!Q || !c.m || (S && S.waits)) return;
    if (C && !S.closed) {
      // (laid out once, then only slid: while the camera settles they move every frame, and a new layout each time had been
      // the slowest thing on the screen)
      const W = H.words || (H.words = { key: '' }), key = [c.vw, c.vh, innerWidth, innerHeight].join('x'), fresh = W.key !== key, px = v => v.toFixed(1) + 'px';
      if (fresh) { W.key = key; W.box = H.X.cv.getBoundingClientRect(); W.at = new Map(); W.heads = null; }
      const box = W.box, slide = (el, x, y) => { const a = W.at.get(el); if (a && Math.abs(a[0] - x) < 0.25 && Math.abs(a[1] - y) < 0.25) return; W.at.set(el, [x, y]); el.style.translate = px(x) + ' ' + px(y); };
      const pj = (u, w, up) => { const [x, z] = Q.at(u, w), p = C3.project(c, x, Q.h(u, w) + up, z); return p && [box.left + p.x, box.top + p.y]; };
      const e = c.m.eye, sky = i => { const d = P.signIn(H, i), p = C3.project(c, e[0] + d[0] * 9000, e[1] + d[1] * 9000, e[2] + d[2] * 9000); return p && [box.left + p.x, box.top + p.y]; };
      const at = i => (P.signIn ? sky(i) : pj.apply(null, P.signOn(i)));
      if (fresh) {                                          // (the tablets' size, for where the camera comes to rest)
        const a = at(5), b = at(6), z = W.z = a && b ? Math.max(18, Math.min(38, Math.floor(Math.abs(b[0] - a[0]) * (P.signIn ? 0.62 : 0.8 * c.dist / P.view.dist)))) : 30;
        C.root.style.setProperty('--sign-size', z + 'px'); C.root.style.setProperty('--sign-icon', (z >= 34 ? 32 : 16) + 'px');
      }
      C.tablets.forEach((t, i) => { const p = at(i); if (p) slide(t, p[0], p[1] + (P.signIn ? W.z + 18 : 0)); });
      const hd = pj(0, 92, 34);
      if (hd) {
        if (W.heads == null) { W.heads = hd[1]; C.root.style.setProperty('--camp-heads-y', Math.round(hd[1] - 8) + 'px'); }
        slide(C.head, 0, hd[1] - W.heads); if (C.root.lastElementChild.classList.contains('omen-sky')) slide(C.root.lastElementChild, 0, hd[1] - W.heads);
      }
      if (!C.say.hidden) { const g = pj(O.GEN[0] + 4, O.GEN[1], 40); if (g) { if (!W.room) { W.room = true; C.say.style.setProperty('--room', Math.max(200, Math.round(g[0] - 12)) + 'px'); } slide(C.say, g[0], g[1]); } }
    }
    // (the men have answered: off to the field, the words with them; nobody files out)
    if (S && S.st.crowd === 'file') leave(H); else if (C && S.st.crowd !== 'watch' && !C.say.hidden) C.say.classList.add('is-on');
  }

  // ── The men: the army's own foot, in two ranks round the far side of the rite, and a few with their backs to us ──
  function crowd(H) {
    const P = H.P, own = II.utils.playerKey(), foot = (H.stage.roster || []).filter(q => q.cls === 'heavy' || q.cls === 'light' || q.cls === 'arc'), out = [];
    const add = (u, w, i) => {
      if (P.gap && w > 60 && Math.abs(u) < P.gap && w < 200) return null;
      const q = foot.length ? foot[Math.floor((i * 0.381966 % 1) * foot.length)] : { cls: 'heavy', fid: own, tier: 1, look: null };
      const f = { u: u + (O.hash(i * 9) - 0.5) * 7, w: w + (O.hash(i * 13) - 0.5) * 6, fid: q.fid || own, cls: q.cls, tier: q.tier || 1, look: q.look || null, i };
      out.push(f);
      return f;
    };
    let i = 0;
    const deep = P.deep || 1;                               // (a deck has less room behind the rite)
    for (let k = 0; k < 11; k++) { const a = Math.PI * (0.05 + 0.71 * k / 10); add(Math.cos(a) * 122, 22 + Math.sin(a) * 56 * deep, i++); }
    for (let k = 0; k < 11; k++) { const a = Math.PI * (0.09 + 0.66 * k / 10); add(Math.cos(a) * 150, 28 + Math.sin(a) * 80 * deep, i++); }
    [[136, -2], [156, -30], [128, -52], [-182, -2], [-130, -66]].forEach(p => add(p[0], p[1], i++));
    // a few about the camp, and the gate's two guards on their towers
    const T = O.TOWER;
    (P.about || [[-70, 250, 'back'], [44, 300, 'back'], [150, 170, 'side']].concat(P.bank === false ? [] : [[-T[0], T[1], 'back', T[2]], [T[0], T[1], 'back', T[2]]])).forEach(([u, w, still, on]) => {
      const f = add(u, w, i++);
      if (f) Object.assign(f, { still }, on ? { u, w, on } : null);
    });
    // nobody stands in a tent, in the stores or in another man: he steps toward the rite until he is clear, or stays away
    // (nor right before a raised fire, as the camera sees it: his hat would seem to burn)
    const V = P.view, ew = V.w - V.dist * Math.cos(V.pitch), eu = V.u || 0, put = out.filter(f => f.on);
    const lit = (u, w) => P.fires.some(e => { if (!e.bowl || e.tower || w >= e.w + 4 || e.w - w > 70) return false; const du = e.u - eu, dw = e.w - ew, l = Math.hypot(du, dw); return Math.abs((u - eu) * dw - (w - ew) * du) / l < 13; });
    out.filter(f => !f.on).forEach(f => {
      const d = Math.hypot(f.u, f.w - 14) || 1;
      for (let s = 0; s <= 42; s += 3) {
        const u = f.u - f.u / d * s, w = f.w - (f.w - 14) / d * s;
        if (!H.Q.free(u, w, 9) || lit(u, w) || put.some(p => !p.on && Math.hypot(p.u - u, p.w - w) < 14) || Math.hypot(u - O.GEN[0], w - O.GEN[1]) <= 20) continue;
        put.push(Object.assign(f, { u, w }));
        return;
      }
    });
    return put;
  }
  // The view a man of draw class cls facing (du, dw) is seen from, as the camera looks (toward +w): the battle's own eight ways
  // (unit-sprites-views-quarter.js): { view, flip, left }.
  function seen(H, du0, dw0, cls) {
    const a = H.X.cam.yaw - Math.PI / 2, co = Math.cos(a), si = Math.sin(a), du = du0 * co + dw0 * si, dw = dw0 * co - du0 * si, Q = II.spriteQuarter;
    const way = Q.way({}, du, -dw, 8), anew = Q.handed(cls);
    if (way === 'front' || way === 'back') return { view: way };
    if (way === 'right' || way === 'left') return { flip: way === 'left', left: anew && way === 'left' };
    const d = Q.OF[way]; return { view: d.view + (anew && d.dir < 0 ? 'L' : ''), flip: d.dir < 0 };
  }
  // A man's pose for what the camp does now (crowd), tc ms into it: { fu, fw } the way he faces, his frame, his hop.
  function pose(f, crowd, tc) {
    const i = f.i, ease = (tc * 0.0012 + i * 0.37) % 4.2 < 0.9, gen = [O.GEN[0] - f.u, O.GEN[1] - f.w], rite = [-f.u, 6 - f.w], out = (d, frame, up) => ({ fu: d[0], fw: d[1], frame: frame || 'stand', up: up || 0 });
    if (f.still) return out(f.still === 'side' ? [-1, 0] : [0, 1], ease ? 'ease' : 'stand');
    const third = i % 3 === 1, hop = ms => Math.floor(tc / ms + i) % 2;
    if (crowd === 'cheer') return out(rite, 'atk0', hop(170));
    if (crowd === 'murmur') return third ? out([i % 2 ? 1 : -1, 0], 'ease') : out(rite);
    if (crowd === 'turn') return out(gen);
    if (crowd === 'roar') return out(gen, Math.floor(tc / 220 + i) % 2 ? 'atk0' : 'atk1', hop(150));
    if (crowd === 'rally') return tc < 450 ? out(gen) : third ? out([1, 0]) : out(gen, 'atk0', hop(190));
    if (crowd === 'salute') return out(gen, tc >= 600 && Math.floor(tc / 160 + i * 0.5) % 2 ? 'atk0' : tc >= 600 ? 'ease' : 'stand');
    return out(rite, ease ? 'ease' : 'stand');
  }
  // The men's pictures for the way they will take this sign, painted a few a frame while the words are read: all at once,
  // as they broke into a cheer, had dropped frames.
  const TAKES = { good: ['cheer', 'turn', 'roar'], bad: ['murmur', 'turn', 'rally', 'steady'], weird: ['turn', 'salute'], none: ['turn', 'roar'] };
  function* posesAhead(H) {
    const P = H.P, sh = H.Q.sheet, sev = H.show ? (H.show.rolled.severity || 'weird') : 'none', done = new Set(), at = P.pose || pose;
    const one = (f, p) => { const v = seen(H, p.fu, p.fw, f.cls), q = { fid: f.fid, cls: f.cls, tier: f.tier, look: f.look, frame: p.frame, view: v.view, left: v.left }, k = JSON.stringify(q); if (done.has(k)) return false; done.add(k); O.man(sh, q); return true; };
    for (const c of TAKES[sev]) for (const f of H.men) for (const tc of [0, 230, 640, 800, 1010]) if (one(f, at(f, c, tc))) yield;
    if (!P.stay) for (const f of H.men) if (!f.on && !f.stays) for (let i = 0; i < 4; i++) if (one(f, { fu: 0, fw: 1, frame: 'walk' + i })) yield;
  }
  // What moves in the camp this frame, drawn (battle-rts-3d.js _draw).
  function people(H, m, look3) {
    const Q = H.Q, X = H.X, S = H.S, P = H.P;
    if (!Q) return;
    const sh = Q.sheet, own = II.utils.playerKey(), now = performance.now(), t = now - (H.t0 || now), list = [];
    const away = !!H.cutAt, off = H.gone ? now - H.gone : 0;      // (after the cut the men are with the army: the camp is left to its gate's guards)
    const st = S ? S.st : { crowd: 'watch', general: 'stand' }, tc = S ? now - S.crowdAt : t;
    H.men.forEach(f => {
      if (away && !f.on) return;
      let w = f.w, p = (P.pose || pose)(f, H.gone ? 'watch' : st.crowd, tc);
      if (off && !f.on && !f.stays && !P.stay && f.still !== 'side') {
        w += Math.max(0, off - (f.i % 5) * 45) * 0.036;
        p = { fu: 0, fw: 1, up: 0, frame: 'walk' + (Math.floor(off / 110 + f.i) & 3) };
      }
      const v = seen(H, p.fu, p.fw, f.cls);
      list.push({ pic: O.man(sh, { fid: f.fid, cls: f.cls, tier: f.tier, look: f.look, frame: p.frame, view: v.view, left: v.left }), flip: v.flip, u: f.u, w, up: p.up * 1.2 + (f.on || 0), shade: f.on ? null : [8, 6.5] });
    });
    if (!away) {
      // the general on his horse, his standard by him, the rite
      const order = st.general === 'order' || st.general === 'wave';
      list.push({ pic: O.man(sh, Object.assign(P.afoot ? { cls: 'heavy', look: null } : { cls: 'cav', look: 'general' }, { fid: own, tier: 3, frame: order && Math.floor(t / 600) % 2 ? 'atk0' : 'stand', std: 'command' })), u: O.GEN[0], w: O.GEN[1], shade: P.afoot ? [8, 6.5] : [12, 15] });
      list.push({ pic: O.man(sh, { fid: own, cls: 'heavy', tier: 2, look: null, frame: 'stand', std: 'unit' }), u: O.SIGN[0], w: O.SIGN[1], shade: [8, 6.5] });
      if (H.show) P.rite(list, H, S, t, now);
    }
    H.things.forEach(e => list.push(Object.assign({}, e)));   // (trees, tethered horses)
    if (P.also) P.also(list, H, t);
    if (H.t0 && !H.gone && t > OPEN + 400 && H.poses !== null) { const it = H.poses || (H.poses = posesAhead(H)), e = performance.now() + 1; let r; do r = it.next(); while (!r.done && performance.now() < e); if (r.done) H.poses = null; }
    // the fires and their smoke
    P.fires.forEach(({ u, w, up, k, smoke, altar }, j) => {
      if (altar && !H.show) return;
      if (k !== 0) list.push({ pic: O.flame(sh, Math.floor(t / 90 + j * 3) % 8), u, w, up, k: k || 1, glow: H.nk > 0.004, ord: altar ? 1 : 0 });
      if (smoke) for (let i = 0; i < 9; i++) {
        const q = ((i + t * 0.0009 + j * 0.3) % 9) / 9;
        list.push({ smoke: Math.max(0.001, 0.4 * (1 - q) * Math.min(1, q * 6) * (1 - 0.45 * H.nk)), r: 3 + q * 9, u: u - q * 34 + Math.sin(i * 3 + q * 5) * 2, w: w + q * 8, up: 18 + q * 70 });
      }
    });
    if (P.drawSky && !away && H.nk > 0.004) H.cursor = P.drawSky(H, m, S, H.nk, t).cursor;
    O.moving(Q, X, m, look3, list, X.cv.width, X.cv.height);
  }

  // (what the sea's places share of the scene: omen-3d-sea.js)
  const SCENE = { raise, camera, settle, skyClouds, drop };
  Object.assign(II.omen3d, { wanted, wantedAtSea, pitch, open });
})();

;
// js/omen-3d-sea.js
// ── The omens in 3D: at sea (docs/features/Implemented/omens-3d.md) ──────────────────────
// A sea battle in 3D opens with the same rites, in the battle's own sea (battle-sea.js, battle-sea-water.js): on the
// flagship's deck, the fleet lying round it and the enemy on the horizon (Rome, Carthage, Macedon, Pontus), or ashore
// before sailing — a beach with two ships run up on it (the Arverni, Parthia), a stone quay with two moored along it
// (Egypt): the 2D scene's choice (data-flavour.js seaCamp). The battle is made first, with the omen rolled, and its fleets'
// coming-in waits; the ships lie where the scene puts them (their views' `in`), the hour turns up in the sky, and they
// come down on the fleet under sail. Visual only. II.omen3d: atSea (a people's scene there), beginSea.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const O = II.omen3d.stage, { MAT, hash, smooth, lerp } = O, M4 = () => II.rts.camera3d.M;
  const DECK = 44, RAIL = 105, QUAY = 178, HALF = Math.PI / 2;

  // ── The flagship's deck, seen across it ────────────────────────────────────
  const deck = {
    // (sill: a line from side to side past the picture's, half its length, its height, where it lies, below which the place covers all:
    // here the bulwark's planks)
    h: () => DECK, afloat: true, sill: [620, DECK + 14, RAIL], to: RAIL - 6, deep: 0.8, about: [[196, 40, 'side']],
    // Your fleet beyond the rail, each lying as the flagship does: [u, w].
    fleet: [[-370, 600], [390, 760], [-60, 1090], [-960, 980], [1010, 1190], [-560, 1560], [480, 1700], [1500, 1850], [-1420, 1900], [60, 2300], [-900, 2500]],
    ship: { sails: true, oars: 1, v: 0.1 },
    fires: P => (P.dark ? [{ u: -62, w: 90, up: 19, bowl: true, r: 170 }, { u: 74, w: 90, up: 19, bowl: true, r: 170 }] : []),
    *build(K, C, bare, T) {
      const M = K.local(0, 0, 0), L = 620;
      K.set(MAT.planks, 0.1); K.face(M(0, -99, 0), null, M(-L, 0, -330), M(L, 0, -330), M(L, 0, RAIL), M(-L, 0, RAIL));
      // ── the bulwark: its planks, its timbers, the rail along it; the marines' shields hung inside
      K.set(MAT.hull, 0.2); K.block(M, -L, L, -30, 15, RAIL, RAIL + 4, null); K.set(MAT.hull, 0.8); K.block(M, -L, L, 0, 2.4, RAIL - 1.4, RAIL, null); K.block(M, -L, L, 7.4, 9, RAIL - 0.8, RAIL, null);
      K.set(MAT.trim, 0.3); K.block(M, -L, L, 15, 17.4, RAIL - 2.4, RAIL + 5.6, null);
      for (let u = -L + 8; u < L; u += 24) { K.set(MAT.hull, -0.2); K.block(M, u - 1.2, u + 1.2, 0, 15, RAIL - 2, RAIL, null); }
      yield;
      for (let u = -L + 20, i = 0; u < L; u += 24, i++) {
        const S = (x, y, d) => M(u + x, 9.6 + y, RAIL - 2.6 - (d || 0)), N = 12, p = (j, r) => [Math.cos(j / N * 6.2832) * r, Math.sin(j / N * 6.2832) * r], o = M(u, 9, RAIL + 20);
        for (let j = 0; j < N; j++) { K.set(MAT.gold, 0); K.face(o, null, S(...p(j, 6.6), 0), S(...p(j + 1, 6.6), 0), S(...p(j + 1, 5.3), 0.9), S(...p(j, 5.3), 0.9)); K.set(MAT.red, (hash(i * 7) - 0.5) * 0.5); K.face(o, null, S(...p(j, 5.3), 0.9), S(...p(j + 1, 5.3), 0.9), S(...p(j + 1, 1.7), 1.8), S(...p(j, 1.7), 1.8)); K.set(MAT.gold, 0.6); K.face(o, null, S(...p(j, 1.7), 1.8), S(...p(j + 1, 1.7), 1.8), S(0, 0, 2.6)); }
        if (i % 12 === 0) yield;
      }
      // ── the mast, wound with rope, its shrouds to the rail
      const mu = 206, mw = 66, n = 8, at = (i, r, up) => M(mu + Math.cos(i / n * 6.2832) * r, up, mw + Math.sin(i / n * 6.2832) * r);
      for (let i = 0; i < n; i++) { K.set(MAT.trim, 0); K.face(M(mu, 90, mw), null, at(i, 5.4, 0), at(i + 1, 5.4, 0), at(i + 1, 4.2, 260), at(i, 4.2, 260)); K.set(MAT.hull, 0.4); K.face(M(mu, 1, mw), null, at(i, 11, 0), at(i + 1, 11, 0), at(i + 1, 9, 4), at(i, 9, 4)); K.set(MAT.rope, 0.4); [26, 66, 108].forEach(y => K.face(M(mu, y, mw), null, at(i, 5.7, y), at(i + 1, 5.7, y), at(i + 1, 5.7, y + 4), at(i, 5.7, y + 4))); }
      K.face(M(mu, -9, mw), MAT.hull, ...Array.from({ length: n }, (_, i) => at(i, 9, 4)));
      [-74, -42, 34, 66].forEach(d => K.pole(M(mu + d * 0.06, 236, mw + 2), M(mu + d, 16, RAIL + 1), 0.5, MAT.rope)); K.pole(M(mu - 3, 236, mw), M(mu - 300, 17, RAIL + 1), 0.55, MAT.rope); K.pole(M(mu + 3, 236, mw), M(mu + 330, 17, RAIL + 1), 0.55, MAT.rope);
      yield;
      // ── the admiral's awning on the quarter: four posts, a cloth in stripes, its edge scalloped; his seat under it
      const A = [-276, -170, 30, 92], up = 39;
      [[0, 2], [1, 2], [0, 3], [1, 3]].forEach(([a, b]) => K.pole(M(A[a], 0, A[b]), M(A[a], up + (b === 3 ? 5 : 0), A[b]), 1, MAT.trim));
      for (let i = 0; i < 10; i++) { const a = lerp(A[0] - 3, A[1] + 3, i / 10), b = lerp(A[0] - 3, A[1] + 3, (i + 1) / 10), sag = x => -2.4 * Math.sin((x - A[0]) / (A[1] - A[0]) * Math.PI), m = i % 2 ? MAT.canvas : MAT.red; K.set(m, 0.4); const o = M((a + b) / 2, 0, 60);
        K.face(o, null, M(a, up + sag(a), A[2] - 4), M(b, up + sag(b), A[2] - 4), M(b, up + 5 + sag(b), A[3] + 3), M(a, up + 5 + sag(a), A[3] + 3)); K.casts(false); K.set(m, 0); K.face(M(0, up, 99), null, M(a, up + sag(a), A[2] - 4.1), M(b, up + sag(b), A[2] - 4.1), M(b, up - 5 + sag(b), A[2] - 4.4), M((a + b) / 2, up - 7.4 + sag((a + b) / 2), A[2] - 4.5), M(a, up - 5 + sag(a), A[2] - 4.4)); K.casts(true); }
      T.chest(-214, 66, 0.1, 1.1); K.set(MAT.leather, 0.3); K.block(K.local(-238, 62, 0.4), -6, 6, 6, 8, -5, 5, null); [[-5, -4], [5, -4], [-5, 4], [5, 4]].forEach(([a, b]) => K.pole(M(-238 + a, 0, 62 + b), M(-238 - a, 6.4, 62 + b), 0.6, MAT.stake));
      T.vex(-160, 76, 58, MAT.red);
      // ── what lies about a deck: coils of rope, jars lashed at the mast, javelins, a grating over the hold, an anchor
      const coil = (u, w, r) => { for (let l = 0; l < 3; l++) for (let i = 0; i < 10; i++) { const p = j => M(u + Math.cos(j / 10 * 6.2832) * (r - l * 0.7), 1 + l * 1.7, w + Math.sin(j / 10 * 6.2832) * (r - l * 0.7)); K.pole(p(i), p(i + 1), 1, MAT.rope); } };
      coil(168, 6, 7); coil(182, -8, 5.6); coil(-196, 2, 6.4); T.pila(244, 82); T.pila(-140, 88);
      [[222, 60], [229, 54], [224, 47], [-190, 24]].forEach(([u, w]) => T.jar(u, w)); [[214, 20], [224, 14]].forEach(([u, w], i) => T.sack(u, w, i));
      K.casts(false); K.set(MAT.hull, -0.3); K.block(M, 120, 176, 0, 2.6, -108, -62, null); K.casts(true); for (let i = 1; i < 8; i++) K.pole(M(120 + i * 7, 3, -106), M(120 + i * 7, 3, -64), 0.9, MAT.trim); for (let i = 1; i < 6; i++) K.pole(M(122, 3.2, -108 + i * 7.7), M(174, 3.2, -108 + i * 7.7), 0.9, MAT.trim);
      const an = K.local(-214, -50, 0.5); K.pole(an(-24, 2, 0), an(20, 2, 0), 1.6, MAT.hull); K.pole(an(20, 2, 0), an(8, 2, 12), 1.5, MAT.hull); K.pole(an(20, 2, 0), an(8, 2, -12), 1.5, MAT.hull); K.set(MAT.stone, 0); K.block(an, -24, -18, 0, 4, -11, 11, null);
    },
  };

  // ── Ashore ─────────────────────────────────────────────────────────────────
  // Where the water begins at u: a bay, its arms reaching out on either hand.
  const water = u => { const a = Math.max(0, Math.abs(u) - 430); return 216 + 13 * Math.sin(u / 150 + 0.6) + 7 * Math.sin(u / 57) + Math.min(2600, a * a * 0.0011); };
  const dune = (u, d) => { const a = Math.abs(u), k = smooth((-d - 60) / 260) * smooth((a - 210) / 260); return k * (26 + 34 * (0.5 + 0.5 * Math.sin(u / 170 + 1)) * (0.6 + 0.4 * Math.sin(d / 130)) + Math.min(60, a * 0.02)); };
  const beachAt = (u, w) => { const d = w - water(u); return d > 0 ? Math.max(-60, -d * 0.2) : Math.min(12, -d * 0.17) + dune(u, d); };
  const shore = {
    // (its sill: the sand at its full height, over the swell's reach)
    h: beachAt, sill: [1500, 11.5, 110], to: 330, deep: 1, about: [[-64, 158, 'back'], [40, 176, 'back'], [152, 130, 'side']],
    // two run up bow first on the sand; the rest at anchor in the bay: [u, w, which way it lies, run up]
    fleet: [[-222, 418, Math.PI, 1], [246, 426, Math.PI, 1], [20, 760, HALF], [-520, 1010, HALF], [560, 1080, HALF], [-120, 1420, HALF], [900, 1640, HALF], [330, 1800, HALF], [-900, 1900, HALF]],
    ship: { sails: true, oars: 0, v: 0 },
    fires: () => [[182, 26], [-262, 2], [-146, 128]].map(([u, w]) => ({ u, w, up: 1, r: 150, smoke: true })),
    *build(K, C, bare, T) {
      const D = [170, 110, 60, 26, 6, -10, -28, -50, -78, -112, -156, -214, -290, -390, -520, -760, -1200, -2000], U = [0];
      for (let u = 0, s = 24; u < 5200; s *= u > 560 ? 1.16 : 1) { u += s; U.push(u); }
      const cols = U.slice(1).reverse().map(u => -u).concat(U), P = (u, d) => { const w = water(u) + d; return K.P(u, C.h(u, w), w); };
      K.casts(false);
      for (let i = 0; i < cols.length - 1; i++) { const a = cols[i], b = cols[i + 1]; for (let j = 0; j < D.length - 1; j++) {
        const e = D[j], f = D[j + 1], m = (e + f) / 2, u = (a + b) / 2, high = dune(u, m) > 20 + 8 * hash(i * 31 + j);
        K.set(high ? MAT.turf : MAT.sand, e > -12 ? -1.5 : e > -30 ? -0.8 : e > -52 ? -0.3 : 0); K.face(K.P(u, -999, water(u) + m), null, P(a, e), P(b, e), P(b, f), P(a, f)); } if (i % 8 === 0) yield; }
      K.casts(true);
      // ── the crews' things: two tents of spare sail, oars stacked, jars, a boat's cable from each bow to its stake
      T.round(-236, 84, 0.2 + Math.PI, { r: 32, wall: 13, top: 48, cloth: MAT.canvas, second: MAT.red, n: 12, flag: true, ropes: true }, 99);
      T.pennant(-176, 52, C.h(-176, 52) - 2, 54, 20, 8, MAT.red);
      [[322, 40, 1], [-340, 20, 2]].forEach(([u, w, k]) => T.round(u, w, u > 0 ? Math.PI : 0, { r: 19, wall: 8, top: 30, cloth: k % 2 ? MAT.canvas : MAT.cloth3, n: 9 }, k));
      for (let i = 0; i < 7; i++) K.pole(K.P(148 + i * 0.6, C.h(150, 70) + 1.4 + (i % 3) * 1.8, 58 + (i % 4) * 3), K.P(236 + i, C.h(236, 84) + 1.4 + (i % 3) * 1.8, 78 + (i % 4) * 3), 0.9, MAT.trim);
      [[158, -20], [166, -14], [161, -8], [-196, 36], [-203, 42]].forEach(([u, w]) => T.jar(u, w)); [[180, -30], [189, -24]].forEach(([u, w], i) => T.sack(u, w, i)); T.chest(-188, 14, 0.3, 1);
      [[232, 40], [-290, -30]].forEach(p => T.pila(p[0], p[1]));
      this.fires().forEach(f => T.hearth(f.u, f.w));
      [[-222, 1], [246, -1]].forEach(([u, s]) => { const w = 150, y = C.h(u + s * 30, w); K.pole(K.P(u + s * 30, y - 2, w), K.P(u + s * 31, y + 7, w), 1.2, MAT.stake); K.pole(K.P(u + s * 30, y + 5, w), K.P(u + s * 6, 34, 206), 0.6, MAT.rope); });
    },
    // Sand trodden dark about the rite and down to the ships.
    ways: (u, au, w, jit) => 0.55 * smooth((1.08 - Math.hypot(u / 190, (w + 20) / 128) - jit * 0.008) / 0.3),
  };
  const quay = {
    h: (u, w) => (w <= QUAY ? 15 : -60), sill: [1500, 15, QUAY - 10], to: QUAY - 6, deep: 1, about: [[-64, 150, 'back'], [44, 146, 'back']],
    fleet: [[-338, 256, HALF], [334, 258, -HALF], [40, 640, HALF], [-560, 900, HALF], [640, 1000, HALF], [-160, 1320, HALF], [980, 1580, HALF], [360, 1740, HALF], [-880, 1820, HALF]],
    ship: { sails: true, oars: 0, v: 0 },
    fires: () => [[188, 22], [-270, 4]].map(([u, w]) => ({ u, w, up: 1, r: 130, smoke: true })),
    stands: H => [[-300, 120, 1.05, 0], [306, 116, 1.1, 1], [-410, 60, 1, 2], [420, 50, 1.05, 3], [-560, 130, 1.1, 1], [580, 124, 1, 2], [-760, 120, 1.05, 3], [800, 130, 1.1, 0]].map(([u, w, sc, i]) => ({ pic: O.tree(H.Q.sheet, H.X.G, 'palm', sc, i), flip: u > 0, u, w, shade: [12, 26] })),
    *build(K, C, bare, T) {
      const M = K.local(0, 0, 0), B = [-4200, -1500, -640, 0, 640, 1500, 4200];
      K.casts(false);
      for (let i = 0; i < B.length - 1; i++) { if (!i) { K.set(MAT.paving, 0); K.face(M(0, -999, 0), null, M(B[0], 0, -420), M(-B[0], 0, -420), M(-B[0], 0, QUAY - 9), M(B[0], 0, QUAY - 9)); } K.set(MAT.marble, 0); K.block(M, B[i], B[i + 1], -70, 3.4, QUAY - 9, QUAY, null); }
      K.casts(true); yield;
      // ── mooring posts, their cables; the harbour's two sphinxes; flagstaffs
      for (let u = -520; u <= 520; u += 104) { K.set(MAT.paving, 0.6); K.block(K.local(u, QUAY - 4.5, 0, C.h(0, 0) + 3.4), -3.4, 3.4, 0, 9, -3.4, 3.4, null, 0.8); }
      [[-316, -330], [-212, -190], [212, 176], [316, 336]].forEach(([a, b]) => K.pole(M(a, 10, QUAY - 4), M(b, 24, 236), 0.6, MAT.rope));
      [-1, 1].forEach(s => { const S = K.local(s * 86, 138, 0, C.h(0, 0)), m = MAT.marble; K.set(m, 0.2); K.block(S, -17, 17, 0, 9, -9, 9, null); K.set(m, 0.5); K.block(S, -13, 13, 9, 17, -5, 5, null, 0.9); K.block(S, Math.min(-s * 6, -s * 14), Math.max(-s * 6, -s * 14), 9, 25, -4.4, 4.4, null, 0.75); K.set(m, 0.7); K.block(S, Math.min(-s * 7.6, -s * 14.4), Math.max(-s * 7.6, -s * 14.4), 24, 32, -3.6, 3.6, null, 0.86); K.block(S, Math.min(-s * 13, -s * 21), Math.max(-s * 13, -s * 21), 9, 12, -4.6, 4.6, null);
        T.pennant(s * 130, 150, C.h(0, 0), 84, 26, 7, MAT.red); });
      yield;
      // ── the harbour's goods: jars in rows, sacks, chests; the admiral's tent of linen
      T.round(-240, 84, 0.2 + Math.PI, { r: 32, wall: 15, top: 50, cloth: MAT.canvas, second: MAT.red, n: 12, flag: true, ropes: true }, 99); T.vex(-176, 54, 58, MAT.red);
      for (let i = 0; i < 18; i++) T.jar(148 + (i % 6) * 8 + (Math.floor(i / 6) % 2) * 4, -8 - Math.floor(i / 6) * 8);
      [[206, 60], [216, 66], [210, 74]].forEach(([u, w], i) => T.sack(u, w, i)); T.chest(-188, 14, 0.3, 1); T.chest(-204, 24, -0.2, 0.8); T.pila(238, 34); T.rounds(230, 96, 0.1, 4, MAT.bronze); this.fires().forEach(f => T.hearth(f.u, f.w));
    },
  };
  const placeOf = () => (II.flavour.of().seaCamp !== 'beach' ? deck : II.utils.playerKey() === 'egypt' ? quay : shore);

  /** A people's scene at sea: its rite and its morning, on the deck or ashore. */
  function atSea(P) {
    const S = placeOf(), kit = window.NAVAL.kitFor(II.utils.playerKey()), T = O.tones;
    return Object.assign({}, P, {
      place: S, bank: false, stay: true, afoot: true, deep: S.deep, about: S.about, crowd: null, pose: null, also: null, manner: null, ways: S.ways || null, strew: P.strewAtSea ? P.strew : null,
      build: (K, C, bare, X) => S.build(K, C, bare, X), stands: S.stands || null, fires: P.fires.filter(f => f.altar).concat(S.fires(P)), gap: P.dark ? P.gap : 0, hour: P.hourAtSea || P.hour,
      hex: () => Object.assign({}, P.hex ? P.hex() : null, { red: T(kit.shield || kit.flag), gold: undefined, hull: T(kit.hullLt || kit.hull), trim: T(kit.strake), canvas: T(kit.sailLt || '#ecdcbc') }),
    });
  }

  // ── The scene in the battle's stage ────────────────────────────────────────
  /** B, the battle's stage handed over, its fleets held (battle-sea.js run): { X, cam, KS, W, H, fwd, views, mine(v), area,
   *  lie(v, x, z, h, o): a ship seen lying there, cut(skip): the battle goes on from here, gone(): it has ended }. */
  function beginSea(H, B, SCENE) {
    const X = B.X, place = H.P.place, x0 = B.W / 2, z0 = B.H / 2, made = [], kit = X.kit, note = (drop, o) => { made.push([drop, o]); return o; };
    if (!H.asked || H.skip) { SCENE.drop(H); return false; }
    // (its own hold on the stage: what it makes is let go at its end; its programs are the stage's: battle-sea-water.js warm)
    const G = H.sea = { rock: null, X, over: false };
    const SA = II.sceneArt || {}, se = (SA.seasons || {}).Summer, flat = l => { const n = l.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)); return new Float32Array([].concat(...n)); };
    H.base = X;
    H.X = Object.create(X, {
      cam: { value: B.cam }, cv: { value: X.canvas }, gh: { value: (x, z) => place.h(z - z0, x - x0) }, G: { value: { grass: flat(se.grass), earth: flat((SA.ramps && SA.ramps.earth) || se.dry), season: 'Summer', winter: false, snow: 0 } },
      kit: { value: Object.assign({}, kit, { buffer: (gl, d, dyn) => note('deleteBuffer', kit.buffer(gl, d, dyn)), vao: (...a) => note('deleteVertexArray', kit.vao(...a)), texture: (...a) => note('deleteTexture', kit.texture(...a)) }) },
    });
    H.at = { x: x0, z: z0 }; H.alone = true; H.rideYaw = B.fwd * (HALF - 0.85);
    const home = { landAt: B.cam.landAt, landTop: B.cam.landTop, cam: Object.assign({}, B.cam) };
    B.cam.landAt = () => place.h(0, 40); B.cam.landTop = () => place.h(0, 40);
    SCENE.skyClouds(H);
    // (a morning's sea: the battle's swell, less of it)
    const wave = X.wave, calm = lerp(0.8, 0.3, Math.min(1, X.seaLook.h / 34)); X.wave = wave.map(w => [w[0], w[1], w[2], w[3] * calm]);
    // ── the ships: yours where the place has them (the flagship is under your feet), the enemy's far off, coming on
    const own = B.views.filter(B.mine).sort((a, b) => (b.s.flagship ? 1 : 0) - (a.s.flagship ? 1 : 0)), foes = B.views.filter(v => !B.mine(v)), far = 5400, t0 = performance.now();
    const lay = () => {
      const t = (performance.now() - t0) / 1000;
      own.forEach((v, i) => { const s = place.afloat ? i - 1 : i, e = place.fleet[s]; if (!e) { B.lie(v, x0 - 9000 - i * 700, z0, HALF, { sails: false, oars: 0, v: 0 }); return; } B.lie(v, x0 + e[1] + (e[3] ? 0 : Math.sin(t * 0.11 + i * 2) * 7), z0 + e[0] + (e[3] ? 0 : Math.sin(t * 0.07 + i) * 12), (e[2] == null ? HALF : e[2]) + (e[3] ? 0 : Math.sin(t * 0.09 + i * 1.7) * 0.02), place.ship); });
      foes.forEach((v, i) => B.lie(v, x0 + far + (i % 3) * 420 - t * 14, z0 + (i - (foes.length - 1) / 2) * 640, Math.PI, { sails: true, oars: 0, v: 0.3, sail: 1 }));
    };
    lay();
    // The deck's own eye: the camp's is still, and the sea and its sky heave about it, the more the rougher.
    const rough = place.afloat ? 0.35 + 0.65 * Math.min(1, X.seaLook.h / 34) : 0;
    G.eye = (m, Vm, VP, eye) => { G.still = { VP, eye, P: m.P, Pf: null, inv: M4().inv(VP), ty: H.ty }; };
    // How many px of a picture h high, from its foot, lie behind the deck and its bulwark, the sand, the quay: none of the sea shows there.
    G.hides = h => {
      if (!place.sill || !G.still) return 0;
      const V = G.still.VP, [L, y, w] = place.sill, x = x0 + w, p = [-L, L].map(u => { const z = z0 + u; return [V[0] * x + V[4] * y + V[8] * z + V[12], V[1] * x + V[5] * y + V[9] * z + V[13], V[3] * x + V[7] * y + V[11] * z + V[15]]; });
      if (p[0][2] <= 1 || p[1][2] <= 1) return 0;
      const a = [p[0][0] / p[0][2], p[0][1] / p[0][2]], b = [p[1][0] / p[1][2], p[1][1] / p[1][2]];
      if (Math.min(a[0], b[0]) > -1.02 || Math.max(a[0], b[0]) < 1.02) return 0;                                 // (its ends in sight)
      const at = q => a[1] + (b[1] - a[1]) * (q - a[0]) / (b[0] - a[0]);
      return Math.max(0, Math.floor((Math.min(at(-1), at(1)) * 0.5 + 0.5) * h) - 2);
    };
    G.heave = (m, Vm) => {
      if (!rough || H.gone) return;
      const t = (performance.now() - t0) / 1000, r = rough * (0.016 * Math.sin(t * 0.62) + 0.007 * Math.sin(t * 1.07 + 1)), p = rough * (0.011 * Math.sin(t * 0.47 + 2) + 0.004 * Math.sin(t * 0.9)), a = Math.cos(r), b = Math.sin(r), c = Math.cos(p), d = Math.sin(p);
      const R = new Float32Array([a, b * c, b * d, 0, -b, a * c, a * d, 0, 0, -d, c, 0, 0, 0, 0, 1]), V = M4().mul(R, Vm);
      m.VP = M4().mul(m.P, V); m.inv = M4().inv(m.VP); if (m.Pf) m.VPf = M4().mul(m.Pf, V);
    };
    G.cut = skip => { X.wave = wave; Object.assign(B.cam, home.cam, { landAt: home.landAt, landTop: home.landTop }); B.cam.keys.clear(); if (H.op) II.battleMarch.end(H.op); B.cut(!!skip); };
    G.drop = () => { G.over = true; if (H.nk > 0) SCENE.settle(H); made.forEach(([drop, o]) => X.gl[drop](o)); made.length = 0; H.Q = null; };
    // each frame: before the sea is drawn, its eye and its hour (battle-sea-water.js frame's rite.look); after it, the place
    G.step = () => { if (H.cutAt || G.over) return false; lay(); SCENE.camera(H, null); return !H.cutAt; };
    G.paint = m => {
      if (!H.Q || H.cutAt || H.over) return;
      const gl = X.gl, s = G.still || m;
      if (place.afloat) gl.clear(gl.DEPTH_BUFFER_BIT);          // (the deck is before all the sea)
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
      O.solids(H.Q, H.X, s.VP, s.eye, X.look); H.moving(s, X.look);
      gl.disable(gl.BLEND); gl.depthMask(true);
      B.cam.m = s;                                              // (the words and the signs stand by the deck, not by the sea)
    };
    SCENE.raise(H, O.make(H.X, { S: {} }, { people: H.P, bare: !H.show, x: x0, z: z0, bend: () => 0, army: 0, grid: { X0: x0 - 480, Z0: z0 - 600, cell: 40, to: place.to, at: (x, z) => place.h(z - z0, x - x0) } }), () => B.gone() || G.over);
    return true;
  }

  Object.assign(II.omen3d, { atSea, beginSea });
})();

;
// js/battle-scene.js
// battle-scene.js — seasonal static battle backdrops.
// Phase 1: resolve combat terrain to visual scene terrain, pre-render the
// backdrop once per battle canvas/season/seed, then blit it during draw().
// battle-graphics-v2 Phase 5: the ground is pixel art from battle-scene-ground.js
// (with a thin foreground strip drawn over the units); the sky, far hills and haze
// stay painted here.

(function () {
  window.II = window.II || {};
  II.scene = II.scene || {};

  const FALLBACK_SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  const _backdropCache = new Map();
  const _MAX_CACHE = 4;   // device-res bitmaps are ~20 MB at 2× — one battle uses one

  function _seasons() {
    return (typeof SEASONS !== 'undefined' && Array.isArray(SEASONS) && SEASONS.length)
      ? SEASONS
      : FALLBACK_SEASONS;
  }

  function resolveSeason(value) {
    const seasons = _seasons();
    return seasons.includes(value) ? value : 'Summer';
  }

  function resolveTerrain(terrainType) {
    const aliases = window.BATTLE_SCENE_TERRAIN_ALIASES || {};
    const themes = window.BATTLE_SCENE_THEMES || {};
    const key = aliases[terrainType] || terrainType;
    return themes[key] ? key : 'med';
  }

  function getTheme(sceneTerrain, season) {
    const themes = window.BATTLE_SCENE_THEMES || {};
    const terrain = themes[sceneTerrain] || themes.med || {};
    return terrain[resolveSeason(season)] || terrain.Summer || terrain.Spring || null;
  }

  // Hash-based PRNG. The old linear-congruential form, fed consecutive n for a
  // feature's x then y, put every feature on a lattice (visible diagonal lines).
  // This bit-mixing hash decorrelates consecutive indices so points scatter.
  function _rand(seed, n) {
    let h = (Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca77) + Math.imul((n | 0) + 1, 0xc2b2ae3d)) | 0;
    h = Math.imul(h ^ (h >>> 15), 0x27d4eb2f);
    h = Math.imul(h ^ (h >>> 13), 0x165667b1);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function _addStops(gradient, stops) {
    (stops || []).forEach(stop => gradient.addColorStop(stop.at, stop.color));
  }

  function _fillGradient(ctx, x, y, w, h, stops) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    _addStops(g, stops);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  }

  function _drawHills(ctx, opts, theme, pal) {
    const w = opts.width;
    const hz = opts.horizonY;
    ctx.fillStyle = pal.hill || theme.horizonTint || 'rgba(90,110,130,0.32)';
    ctx.beginPath();
    ctx.moveTo(0, hz);
    for (let x = 0; x <= w; x += 36) {
      ctx.lineTo(x, hz - (16 + _rand(opts.seed, x + 11) * 34) * opts.viewScale);
    }
    ctx.lineTo(w, hz);
    ctx.closePath();
    ctx.fill();
    // The map's snow on the ranges round the town (battle-weather.md §7c, opts.farSnow): the range
    // white above a ragged snow line, the lower the whiter the map has them.
    if (opts.farSnow > 0) {
      ctx.save();
      ctx.clip();
      const line = hz - (50 - 36 * Math.pow(opts.farSnow, 1.5)) * opts.viewScale;
      ctx.fillStyle = 'rgba(238,242,246,0.62)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= w; x += 9) ctx.lineTo(x, line + (_rand(opts.seed, x + 401) - 0.5) * 7 * opts.viewScale);
      ctx.lineTo(w, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // An rgba() colour at another alpha: a gradient that fades it in without a fringe.
  function _alpha(color, a) {
    return /^rgba\(/.test(color) ? color.replace(/,\s*[\d.]+\s*\)$/, ',' + a + ')') : 'rgba(255,255,255,0)';
  }

  function _drawTreeLine(ctx, opts, theme, pal) {
    const w = opts.width;
    const hz = opts.horizonY;
    // the mist the far trees stand in, thickening from nothing to the horizon (no edge on the sky)
    const tint = theme.horizonTint || pal.mist || 'rgba(160,175,185,0.38)';
    const mist = ctx.createLinearGradient(0, hz - 48, 0, hz);
    mist.addColorStop(0, _alpha(tint, 0));
    mist.addColorStop(1, tint);
    ctx.fillStyle = mist;
    ctx.fillRect(0, hz - 48, w, 72);
    ctx.fillStyle = 'rgba(18,42,15,0.50)';
    for (let i = 0; i < 30; i++) {
      const tx = (i / 30 + _rand(opts.seed, i * 17) * 0.03) * w;
      const th = (16 + _rand(opts.seed, i * 17 + 1) * 50) * opts.viewScale;
      ctx.beginPath();
      ctx.moveTo(tx, hz);
      ctx.lineTo(tx + 5, hz - th);
      ctx.lineTo(tx + 12, hz);
      ctx.fill();
    }
  }

  function _drawDunes(ctx, opts, theme, pal) {
    const w = opts.width;
    const hz = opts.horizonY;
    ctx.fillStyle = pal.mesa || 'rgba(110,75,45,0.28)';
    for (let m = 0; m < 6; m++) {
      const mx = _rand(opts.seed, m * 13) * w * 0.85;
      const mw = 50 + _rand(opts.seed, m * 13 + 1) * 130;
      const mh = (12 + _rand(opts.seed, m * 13 + 2) * 28) * opts.viewScale;
      ctx.beginPath();
      ctx.moveTo(mx, hz);
      ctx.lineTo(mx + mw * 0.25, hz - mh);
      ctx.lineTo(mx + mw * 0.55, hz - mh * 0.85);
      ctx.lineTo(mx + mw, hz);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 8; i++) {
      const x = _rand(opts.seed, i * 3) * w;
      const y = hz + 6 + _rand(opts.seed, i * 3 + 1) * (28 + opts.height * 0.08);
      if (y > opts.fieldTop - 4) continue;
      const dw = 60 + _rand(opts.seed, i * 3 + 2) * 150;
      const dh = 12 + _rand(opts.seed, i * 3 + 3) * 12;
      ctx.fillStyle = pal.dune || 'rgba(195,150,55,0.45)';
      ctx.beginPath(); ctx.ellipse(x, y, dw, dh, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = pal.duneHi || 'rgba(235,200,95,0.2)';
      ctx.beginPath(); ctx.ellipse(x + 14, y - 5, dw * 0.55, dh * 0.6, 0, Math.PI, 0); ctx.fill();
    }
  }

  // A pixel raster (battle-scene-ground.js) onto a device-scaled context, nearest-
  // neighbour: one art px is one logical px.
  function _blitRaster(ctx, r) {
    const c = document.createElement('canvas');
    c.width = r.w; c.height = r.h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.px.buffer), r.w, r.h), 0, 0);
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, r.x0, r.y0, r.w, r.h);
    ctx.imageSmoothingEnabled = smooth;
  }

  // The scene, baked: { canvas (the backdrop), fore (the foreground strip drawn over
  // the units — pixel-ground themes only — as { canvas, y, h } in logical px) }.
  // The sky (with the far hills) is baked on a layer of its own and the land (the near ridge,
  // the ground) on another, transparent above it, so the sun can be drawn between them by the
  // hour of the battle (drawBackdrop): a low sun sinks behind the near ridge and the ground.
  const _pixelGround = theme => !!(theme.groundArt && II.sceneArt && II.battleFortArt && II.battleFortArt.kit);
  // What the ground's painter (battle-scene-ground.js) is given for a scene.
  function _groundOpts(opts, theme) {
    return {
      width: opts.width, height: opts.height, horizonY: opts.horizonY,
      fieldTop: opts.fieldTop, fieldBottom: opts.fieldBottom, seed: opts.seed,
      season: opts.season, viewScale: opts.viewScale, form: opts.form, cover: opts.cover, frozen: opts.frozen, snow: opts.snow, keepOut: opts.keepOut,
      look: opts.look, standing: true, under: opts.under,
      shore: opts.naval ? II.scene.shoreGeom(opts.width, opts.height, opts.horizonY) : null,
      hazeColor: (theme.skyStops && theme.skyStops.length) ? theme.skyStops[theme.skyStops.length - 1].color : null,
    };
  }
  function _renderBackdrop(opts, theme, artIn) {
    const layer = () => {
      const c = document.createElement('canvas');
      c.width = Math.round(opts.width * opts.renderScale);
      c.height = Math.round(opts.height * opts.renderScale);
      const x = c.getContext('2d');
      x.setTransform(opts.renderScale, 0, 0, opts.renderScale, 0, 0);
      return [c, x];
    };
    const [sky, sctx] = layer(), [canvas, ctx] = layer();
    const pal = theme.decorationPalette || {};

    _fillGradient(sctx, 0, 0, opts.width, opts.horizonY, theme.skyStops);
    const haze = sctx.createLinearGradient(0, opts.horizonY - 40, 0, opts.horizonY + 24);
    haze.addColorStop(0, 'rgba(255,255,255,0)');
    haze.addColorStop(1, theme.horizonTint || 'rgba(180,190,180,0.35)');
    sctx.fillStyle = haze;
    sctx.fillRect(0, opts.horizonY - 40, opts.width, 64);

    // The far hills (soft, faint) belong to the sky: the sun stands in front of them and
    // behind the near ridge and the ground, which cut a low sun to a half disc.
    if (theme.horizonStyle === 'dunes') _drawDunes(sctx, opts, theme, pal);
    else if (theme.horizonStyle === 'treeLine') _drawTreeLine(sctx, opts, theme, pal);
    else _drawHills(sctx, opts, theme, pal);

    // battle-graphics-v2 Phase 5: the ground the armies stand on in pixel art (the
    // sky and far hills above stay soft); other themes keep the painted ground.
    // (artIn: the ground already painted — a prebake's, in steps)
    let fore = null;
    // (A landing you hold: the sea on the right — the land painted as ever, laid mirrored.)
    const laid = (c, paint) => {
      if (!opts.shoreRight) { paint(); return; }
      c.save(); c.translate(opts.width, 0); c.scale(-1, 1);
      paint();
      c.restore();
    };
    const art = artIn !== undefined ? artIn : _pixelGround(theme) ? II.sceneArt.ground(_groundOpts(opts, theme)) : null;
    if (art) {
      laid(ctx, () => _blitRaster(ctx, art.ground));
      const fc = document.createElement('canvas');
      fc.width = canvas.width;
      fc.height = Math.round(art.fore.h * opts.renderScale);
      const fctx = fc.getContext('2d');
      fctx.setTransform(opts.renderScale, 0, 0, opts.renderScale, 0, -art.fore.y0 * opts.renderScale);
      laid(fctx, () => _blitRaster(fctx, art.fore));
      fore = { canvas: fc, y: art.fore.y0, h: art.fore.h };
    } else {
      // Without the pixel painter (battle-scene-ground.js): a plain ground gradient.
      _fillGradient(ctx, 0, opts.horizonY, opts.width, opts.height - opts.horizonY, theme.groundStops);
    }

    if (theme.fieldTexture === 'sand') {
      ctx.fillStyle = 'rgba(255,220,160,0.07)';
      ctx.fillRect(0, opts.horizonY - 8, opts.width, 14);
    }

    // L6: shore for a naval invasion — the STATIC half (base water + wet beach)
    // is baked here; the ANIMATED half (the surf, the beached transports) is drawn
    // per-frame by drawShore() (battle-scene-shore.js).
    if (opts.naval && !art) laid(ctx, () => II.scene.drawShoreStatic(ctx, opts));   // pixel ground paints its own sea + beach (battle-scene-shore.js)

    const puddles = (art && art.puddles) || [];
    return { canvas, sky, fore, mean: art ? _meanOf(art.ground, opts) : null, sunny: theme.ambient === 'shimmer', standing: art && art.standing ? _standingSheet(art.standing, opts) : null,
      puddles: opts.shoreRight ? puddles.map(p => Object.assign({}, p, { x: opts.width - p.x })) : puddles };
  }

  // The ground's mean colour below its horizon haze (omen-camp.js fieldColour): a px in five of each row painted.
  function _meanOf(r, opts) {
    const m = [0, 0, 0]; let n = 0;
    for (let y = Math.ceil(opts.horizonY + (opts.height - opts.horizonY) * 0.2); y < r.y0 + r.h; y += 3) for (let i = (y - r.y0) * r.w, e = i + r.w; i < e; i += 5) {
      const c = r.px[i]; if (c >>> 24 < 200) continue;
      m[0] += c & 255; m[1] += (c >> 8) & 255; m[2] += (c >> 16) & 255; n++;
    }
    return n ? m.map(v => v / n) : null;
  }
  /** That colour for a scene already painted, or null. */
  function groundMean(options) {
    const p = _planFor(options, options.width, options.height), s = p && _backdropCache.get(p.key);
    return (s && s.mean) || null;
  }

  // The tall pieces men can pass behind (battle-scene-ground.js o.standing), on one sheet, so a frame's
  // redraw of them is a few small blits: { sheet, list: [{ y: foot row, x, top, w, h, sx, sy }] }, far to near.
  // (A landing you hold: laid mirrored, as the land is.)
  function _standingSheet(list, opts) {
    if (!list.length || typeof document === 'undefined') return null;
    const SW = 1024, out = [];
    let sx = 0, sy = 0, rowH = 0;
    list.forEach(p => {
      const r = p.r;
      if (sx + r.w > SW) { sx = 0; sy += rowH; rowH = 0; }
      out.push({ y: p.y, x: opts.shoreRight ? opts.width - r.x0 - r.w : r.x0, top: r.y0, w: r.w, h: r.h, sx, sy, r });
      sx += r.w;
      rowH = Math.max(rowH, r.h);
    });
    const sheet = document.createElement('canvas');
    sheet.width = SW; sheet.height = Math.max(1, sy + rowH);
    const g = sheet.getContext('2d');
    out.forEach(q => {
      const r = q.r, px = new Uint32Array(r.px);
      if (opts.shoreRight) for (let j = 0; j < r.h; j++) px.subarray(j * r.w, (j + 1) * r.w).reverse();
      g.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), r.w, r.h), q.sx, q.sy);
      delete q.r;
    });
    return { sheet, list: out };
  }

  // Where the sun stands for a light, in the field's px: high for the day (shown on a hot
  // summer's sky), low on the right for the golden hour, on the horizon at dawn (left) and
  // dusk (right) — its centre on the horizon line, so the hills and the ground hide its lower
  // half. r: the disc's radius; col: its colour. null: no sun shown.
  const _SUN = {
    day:    { x: 0.78, y: 0.42, r: 10, col: [255, 250, 235] },
    bright: { x: 0.70, y: 0.30, r: 11, col: [255, 252, 240] },
    golden: { x: 0.86, y: 0.55, r: 13, col: [255, 236, 186] },
    dawn:   { x: 0.10, y: 1, r: 23, col: [255, 206, 160], low: true },
    dusk:   { x: 0.86, y: 1, r: 25, col: [255, 150, 88], low: true },
  };
  function _sunFor(light, w, hz, desert) {
    const s = _SUN[light || 'day'];
    if (!s) return null;
    const y = s.low ? hz + 1 : hz * (light === 'day' && desert ? 0.32 : s.y);
    return { x: w * s.x, y, r: s.r * (desert && !s.low ? 1.3 : 1), col: s.col, low: !!s.low };
  }
  // The disc and its bloom. A low sun is larger and redder, its bloom wider and warmer.
  function _drawSun(ctx, sun) {
    const [r, g, b] = sun.col, rgba = a => 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
    const bloom = ctx.createRadialGradient(sun.x, sun.y, sun.r * 0.6, sun.x, sun.y, sun.r * (sun.low ? 7 : 5));
    bloom.addColorStop(0, rgba(0.45));
    bloom.addColorStop(0.35, rgba(0.16));
    bloom.addColorStop(1, rgba(0));
    ctx.fillStyle = bloom;
    ctx.fillRect(sun.x - sun.r * 7, sun.y - sun.r * 7, sun.r * 14, sun.r * 14);
    ctx.fillStyle = rgba(0.96);
    ctx.beginPath(); ctx.arc(sun.x, sun.y, sun.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,248,' + (sun.low ? 0.35 : 0.6) + ')';
    ctx.beginPath(); ctx.arc(sun.x - sun.r * 0.15, sun.y - sun.r * 0.2, sun.r * 0.62, 0, Math.PI * 2); ctx.fill();
  }

  // The cache drops the scene least lately used (each draw touches its own), so a prebake can't push
  // out the scene a battle is drawing.
  function _cacheSet(key, scene) {
    if (_backdropCache.has(key)) _backdropCache.delete(key);
    else if (_backdropCache.size >= _MAX_CACHE) _backdropCache.delete(_backdropCache.keys().next().value);
    _backdropCache.set(key, scene);
  }

  // The baked scene for a battle's options (cached), with its logical size. A prebake of the same
  // scene still in its steps is finished now rather than started again.
  function _sceneFor(ctx, options) {
    if (!ctx || !options) return null;
    const p = _planFor(options, ctx.canvas.width, ctx.canvas.height);
    if (!p) return null;
    let scene = _backdropCache.get(p.key);
    if (!scene) {
      let art;
      if (_job && _job.key === p.key) { let r; do r = _job.it.next(); while (!r.done); art = r.value; _job = null; }
      scene = _renderBackdrop(p.renderOpts, p.theme, art);
    }
    _cacheSet(p.key, scene);
    return { scene, width: p.width, height: p.height };
  }

  // A scene already baked for these options, or null (never bakes: the fade's target).
  function _bakedFor(ctx, options) {
    const p = _planFor(options, ctx.canvas.width, ctx.canvas.height);
    return (p && _backdropCache.get(p.key)) || null;
  }

  // ── The prebake (battle-weather.md §7d) ── a scene wanted later — the ground the omen turns the
  // weather to — baked in the browser's idle time, a few of the ground painter's steps at a time
  // (battle-scene-ground.js groundSteps), then cached: ready when the fade wants it, with no hitch.
  // One at a time: a new one replaces one not done.
  let _job = null;
  const _idle = fn => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 250 }) : setTimeout(() => fn(null), 16));
  function prebake(options) {
    if (!options || typeof document === 'undefined') return;
    const p = _planFor(options, options.width, options.height);
    if (!p || _backdropCache.has(p.key) || (_job && _job.key === p.key)) return;
    if (!_pixelGround(p.theme) || !II.sceneArt.groundSteps) { _cacheSet(p.key, _renderBackdrop(p.renderOpts, p.theme)); return; }
    const job = _job = { key: p.key, p, it: II.sceneArt.groundSteps(_groundOpts(p.renderOpts, p.theme)) };
    const step = deadline => {
      if (_job !== job) return;
      const end = performance.now() + (deadline && !deadline.didTimeout ? Math.max(2, Math.min(10, deadline.timeRemaining() - 1)) : 5);
      let r;
      do r = job.it.next(); while (!r.done && performance.now() < end);
      if (!r.done) { _idle(step); return; }
      _job = null;
      _cacheSet(job.key, _renderBackdrop(job.p.renderOpts, job.p.theme, r.value));
    };
    _idle(step);
  }
  /** Whether the scene for these options is baked. */
  function sceneReady(options) {
    const p = options && _planFor(options, options.width, options.height);
    return !!(p && _backdropCache.has(p.key));
  }

  // What a battle's options bake into: { renderOpts, theme, key, width, height }, or null.
  function _planFor(options, cw, ch) {
    const width = Math.max(1, Math.floor(options.width || cw || 1));
    const height = Math.max(1, Math.floor(options.height || ch || 1));
    const sceneTerrain = resolveTerrain(options.sceneTerrain || options.terrainType);
    const seasonName = resolveSeason(options.season);
    const theme = getTheme(sceneTerrain, seasonName);
    if (!theme) return null;

    // L6: naval invasion overlays a sea + offshore ships on the attacker (left)
    // side. Baked into the cached backdrop (so it's part of the cache key).
    const naval = !!(options.navalInvasion || (typeof window !== 'undefined' && window._battleNavalInvasion));
    const renderOpts = {
      width,
      height,
      horizonY: Math.max(1, Math.floor(options.horizonY || height * 0.29)),
      fieldTop: Math.max(1, Math.floor(options.fieldTop || height * 0.33)),
      fieldBottom: Math.max(1, Math.floor(options.fieldBottom || height - 14)),
      seed: Number.isFinite(options.seed) ? options.seed : 1,
      season: seasonName,   // drives seasonal ground-feature colours in _drawGroundTexture
      naval,
      shoreRight: !!(naval && options.shoreRight),
      // Phase 5: the pixel ground's form — its shape, from the combat terrain (a hill, a river
      // crossing, else flat) — and its cover (campaign-terrain.md §6: grass, the forest floor, an
      // arid hill's scrub, sand). With no cover given, the theme's ground (forest, desert) is both.
      form: naval ? 'shore' : options.terrainType === 'hill' ? 'hill' : options.terrainType === 'river_crossing' ? 'river'
        : (!options.cover && theme.groundArt && theme.groundArt !== 'meadow') ? theme.groundArt : 'meadow',
      cover: options.cover || null,
      frozen: options.frozen == null ? null : !!options.frozen,
      snow: options.snow == null ? null : Math.round(options.snow * 20) / 20,   // the snow lying (battle-weather.md §7c)
      // The ground under the weather (§7b): options.look (an omen's turned ground, keyed by lookKey)
      // or the weather's own (WEATHER_LOOKS).
      lookKey: options.lookKey || options.weather || 'clear',
      look: options.look || (window.WEATHER_LOOKS && window.WEATHER_LOOKS[options.weather]) || null,
      farSnow: options.farSnow ? Math.round(options.farSnow * 10) / 10 : 0,   // the far range's snow (§7c)
      keepOut: options.keepOut || null,
      under: !!options.under,   // (a camp lies over it: battle-scene-ground.js paints little of it)
      // Device px per logical px — baked at device resolution so the blit is 1:1.
      renderScale: Math.round((options.renderScale || 1) * 100) / 100,
      viewScale: Math.round((options.viewScale || 1) * 100) / 100,
    };
    const key = [sceneTerrain, renderOpts.form, renderOpts.shoreRight, renderOpts.cover, renderOpts.frozen, renderOpts.snow, renderOpts.lookKey, renderOpts.farSnow, seasonName, renderOpts.width, renderOpts.height, renderOpts.horizonY, renderOpts.fieldTop, renderOpts.fieldBottom, renderOpts.seed, naval ? 'shore' : '', renderOpts.renderScale, renderOpts.viewScale, JSON.stringify(renderOpts.keepOut), renderOpts.under ? 'under' : ''].join('|');
    return { renderOpts, theme, key, width, height };
  }

  // The ground the weather is turning to (options.groundTo: { look, lookKey, snow, k }), if it's
  // baked: drawn over the ground now at k (0..1).
  function _fadeTarget(ctx, options) {
    const g = options.groundTo;
    if (!g || !(g.k > 0)) return null;
    const scene = _bakedFor(ctx, Object.assign({}, options, { look: g.look, lookKey: g.lookKey, snow: g.snow, groundTo: null }));
    return scene ? { scene, k: Math.min(1, g.k) } : null;
  }

  // Where the land's top stands across a sun's breadth round x (a forest's far trees rise
  // above the horizon): the mean of each column's first solid row, in the field's px — a low
  // sun sits on it, half showing, not hidden behind the trees. Cached with the scene.
  function _landTop(scene, x, r, w, hz) {
    const key = Math.round(x) + ':' + Math.round(r);
    scene.tops = scene.tops || {};
    if (scene.tops[key] == null) {
      const c = scene.canvas, k = c.width / w;
      const x0 = Math.max(0, Math.round((x - r) * k)), cw = Math.max(1, Math.min(c.width, Math.round((x + r) * k)) - x0);
      const h = Math.min(c.height, Math.ceil((hz + 4) * k)), d = c.getContext('2d').getImageData(x0, 0, cw, h).data;
      let sum = 0;
      for (let i = 0; i < cw; i++) { let y = 0; while (y < h && d[(y * cw + i) * 4 + 3] < 128) y++; sum += y; }
      scene.tops[key] = sum / cw / k;
    }
    return scene.tops[key];
  }

  // The sky, the sun for the battle's light (options.light: the hour, then the omen's), the
  // land. The sun shows on a hot summer's sky and whenever it is low (golden, dawn, dusk).
  function drawBackdrop(ctx, options) {
    const b = _sceneFor(ctx, options);
    if (!b) return false;
    ctx.drawImage(b.scene.sky, 0, 0, b.width, b.height);
    const light = options.light || 'day', hz = Math.max(1, Math.floor(options.horizonY || b.height * 0.29));
    const sun = _sunFor(light, b.width, hz, options.sceneTerrain === 'desert');
    if (sun && sun.low) sun.y = Math.min(sun.y, _landTop(b.scene, sun.x, sun.r, b.width, hz) + 2);
    if (sun && (b.scene.sunny || light === 'golden' || sun.low)) _drawSun(ctx, sun);
    // a lightning bolt striking behind the land (tickAtmosphere makes it with a flash)
    if (_bolt && _lightningFlash > 0) {
      const a0 = ctx.globalAlpha;
      ctx.globalAlpha = a0 * Math.min(1, _lightningFlash / 3);
      ctx.drawImage(_bolt.cv, _bolt.x, 0);
      ctx.globalAlpha = a0;
    }
    ctx.drawImage(b.scene.canvas, 0, 0, b.width, b.height);
    const to = _fadeTarget(ctx, options);
    if (to) { const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * to.k; ctx.drawImage(to.scene.canvas, 0, 0, b.width, b.height); ctx.globalAlpha = a0; }
    _drawnGround = to && to.k > 0.5 ? to.scene : b.scene;
    return true;
  }
  // The ground drawBackdrop last laid (the one fading in, past halfway): its open puddles, where the
  // rain rings (weather-fx.js drawImpacts).
  let _drawnGround = null;
  function groundPuddles() { return (_drawnGround && _drawnGround.puddles) || null; }

  // ── The ground layer: sky, sun, land and scars laid as one picture ──────────
  // drawBackdrop then drawScars laid three or four full-screen pictures a frame (the sky, the land,
  // the ground an omen turned it to, the scars): most of a phone's pixel work before a man is drawn.
  // Here they are laid into a canvas of the battle canvas's size, and laid again only where something
  // changed: the boxes the scars were stamped in (_scarMark), or all of it when the scene, the light,
  // the size or the scar canvas changes. The battle canvas then takes it in one blit. The clouds go
  // on after it, so after the scars, which never reach above the horizon.
  let _ground = null;          // { cv, g, and what it was laid for }
  const _scarBoxes = [];       // x0, y0, x1, y1, … in field px: stamped since the layer was laid
  let _scarAll = true;         // the whole scar layer changed
  const _SCAR_BOXES_MOST = 48;
  function _scarMark(x0, y0, x1, y1) {
    if (_scarAll) return;
    if (_scarBoxes.length >= _SCAR_BOXES_MOST * 4) { _scarAll = true; _scarBoxes.length = 0; return; }
    _scarBoxes.push(x0, y0, x1, y1);
  }
  function _scarMarkAll() { _scarAll = true; _scarBoxes.length = 0; }

  /** Lay the sky, sun, land and scars on ctx as drawBackdrop + drawScars would, from the ground layer;
   *  false when it can't stand in for them (no scene; an odd context state; a bolt or a ground fade,
   *  which change every frame), and the caller lays them itself. */
  function drawGround(ctx, options) {
    if (!ctx || !options || !_scarCanvas || ctx.globalAlpha !== 1 || ctx.globalCompositeOperation !== 'source-over') return false;
    if ((_bolt && _lightningFlash > 0) || (options.groundTo && options.groundTo.k > 0 && options.groundTo.k < 1)) return false;
    const m = ctx.getTransform(), ox = Math.round(m.e), oy = Math.round(m.f);
    if (m.b || m.c || Math.abs(m.e - ox) > 1e-3 || Math.abs(m.f - oy) > 1e-3) return false;   // (the shake: whole device px)
    const b = _sceneFor(ctx, options);
    if (!b) return false;
    const W = ctx.canvas.width, H = ctx.canvas.height, to = _fadeTarget(ctx, options);
    let g = _ground;
    if (!g || g.cv.width !== W || g.cv.height !== H) {
      const cv = g ? g.cv : document.createElement('canvas');
      cv.width = W; cv.height = H;
      g = _ground = { cv, g: cv.getContext('2d', { willReadFrequently: false }) };
    }
    const smooth = ctx.imageSmoothingEnabled, quality = ctx.imageSmoothingQuality;
    const same = g.a === m.a && g.d === m.d && g.scene === b.scene && g.to === (to && to.scene) && g.light === options.light
      && g.hz === options.horizonY && g.terrain === options.sceneTerrain && g.scar === _scarCanvas && g.smooth === smooth && g.quality === quality;
    if (!same || _scarAll || _scarBoxes.length) {
      const gx = g.g;
      gx.save();
      gx.setTransform(1, 0, 0, 1, 0, 0);
      if (same && !_scarAll) {
        // only the stamped boxes, each grown to whole device px (and one more for the art's own px)
        gx.beginPath();
        for (let i = 0; i < _scarBoxes.length; i += 4) {
          const x0 = Math.max(0, Math.floor(_scarBoxes[i] * m.a) - 1), y0 = Math.max(0, Math.floor(_scarBoxes[i + 1] * m.d) - 1);
          const x1 = Math.min(W, Math.ceil(_scarBoxes[i + 2] * m.a) + 1), y1 = Math.min(H, Math.ceil(_scarBoxes[i + 3] * m.d) + 1);
          if (x1 > x0 && y1 > y0) gx.rect(x0, y0, x1 - x0, y1 - y0);
        }
        gx.clip();
      }
      gx.clearRect(0, 0, W, H);
      gx.setTransform(m.a, 0, 0, m.d, 0, 0);
      gx.imageSmoothingEnabled = smooth;
      gx.imageSmoothingQuality = quality;
      drawBackdrop(gx, options);
      drawScars(gx);
      gx.restore();
      Object.assign(g, { a: m.a, d: m.d, scene: b.scene, to: to && to.scene, light: options.light, hz: options.horizonY,
        terrain: options.sceneTerrain, scar: _scarCanvas, smooth, quality });
      _scarAll = false; _scarBoxes.length = 0;
    }
    _drawnGround = to && to.k > 0.5 ? to.scene : b.scene;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(g.cv, ox, oy);
    ctx.setTransform(m);
    return true;
  }

  // Phase 5: the thin foreground strip (tall grass, stones) along the bottom edge,
  // drawn over the units. Nothing for themes without pixel ground.
  function drawForeground(ctx, options) {
    const b = _sceneFor(ctx, options);
    const f = b && b.scene.fore;
    if (!f) return;
    ctx.drawImage(f.canvas, 0, f.y, b.width, f.h);
    const to = _fadeTarget(ctx, options), tf = to && to.scene.fore;
    if (tf) { const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * to.k; ctx.drawImage(tf.canvas, 0, tf.y, b.width, tf.h); ctx.globalAlpha = a0; }
  }

  /** The field's tall pieces for its battle to draw in the men's Y order (battle-render.js), or null;
   *  with `fade` / `fadeK` while the ground turns under an omen's weather. */
  function standingFor(ctx, options) {
    const b = _sceneFor(ctx, options), st = b && b.scene.standing;
    if (!st) return null;
    const to = _fadeTarget(ctx, options), t = to && to.scene.standing;
    st.fade = t && t.list.length === st.list.length ? t : null;
    st.fadeK = to ? to.k : 0;
    return st;
  }

  // The battle's pictures let go once it is over (battle-hud.js returnToCampaign; bug list P7: up to ~80 MB held on the
  // campaign map on a phone): the cached backdrops (a screen-size picture each), the ground layer, the scars, the
  // per-battle tiles — all made again when the next battle opens (initScars, drawGround).
  function clearCache() {
    _backdropCache.clear();
    _ground = null;
    _scarCanvas = null; _scarCtx = null;
    _trackTiles.clear();
    _arrowCells.clear();
  }

  // ── Scar layer (Phase 2) — per-battle blood + trampled-ground canvas ────────
  // Drawn over the cached backdrop but kept separate, because the backdrop is
  // shared/cached across battles. initScars() resets it each startBattle, so no
  // blood or churn carries over between fights.
  // The bitmap is device-scaled (renderScale); stamps and the blit use logical px.
  let _scarCanvas = null;
  let _scarCtx = null;
  let _scarW = 1, _scarH = 1, _scarScale = 1;

  // Visual jitter uses Math.random, NOT the seeded battle RNG — scars and weather
  // must never consume _battleRng or they'd perturb combat reproducibility.
  function _scarRng() {
    return Math.random();
  }

  function initScars(width, height, renderScale) {
    _scarW = Math.max(1, Math.floor(width || 1));
    _scarH = Math.max(1, Math.floor(height || 1));
    _scarScale = renderScale || 1;
    if (!_scarCanvas) _scarCanvas = document.createElement('canvas');
    _scarCanvas.width = Math.round(_scarW * _scarScale);
    _scarCanvas.height = Math.round(_scarH * _scarScale);
    _scarCtx = _scarCanvas.getContext('2d');
    _scarCtx.setTransform(_scarScale, 0, 0, _scarScale, 0, 0);
    _scarCtx.clearRect(0, 0, _scarW, _scarH);
    _scarMarkAll();
    _arrowCells.clear();
    _trackCols = Math.ceil(_scarW / _TRACK_CELL) + 1;
    _trackGrid = new Uint8Array(_trackCols * (Math.ceil(_scarH / _TRACK_CELL) + 1));
  }

  // How deep a point on the field stands in its river, (x, footRow) → 0 on land .. 1 in midstream, or null
  // for a field with none or a river frozen over: the painter's own river (battle-scene-ground.js), its
  // rows read once. Rain raises it over its banks, as the ground is painted.
  function waterOf(options) {
    const p = options && _planFor(options, options.width, options.height);
    if (!p || p.renderOpts.form !== 'river' || !II.sceneArt || !II.sceneArt.river) return null;
    const o = p.renderOpts, arid = o.cover === 'sand' || o.cover === 'scrub';
    if (o.frozen == null ? (o.season === 'Winter' && !arid) : (o.frozen && !arid)) return null;
    const W = Math.round(o.width), H = Math.round(o.height), hz = Math.round(o.horizonY);
    const R = II.sceneArt.river(W, H, hz, (o.seed >>> 0) || 1), wide = 1 + 0.22 * ((o.look && o.look.water) || 0);
    const cx = new Float32Array(H), hw = new Float32Array(H);
    for (let y = hz; y < H; y++) { cx[y] = R.cx(y); hw[y] = R.hw(y) * wide; }
    return (x, y) => {
      const r = Math.round(y);
      if (r < hz || r >= H) return 0;
      const k = 1 - Math.abs(x - cx[r]) / hw[r];
      return k > 0 ? k : 0;
    };
  }
  // The scar layer's own view of it: what falls in the river leaves no mark on the ground.
  let _scarWater = null;
  function setScarWater(fn) { _scarWater = fn || null; }
  const _inWater = (x, y) => !!_scarWater && _scarWater(x, y) > 0;

  // Viewport refit mid-battle: carry the existing stains onto a bitmap at the new scale.
  function rescaleScars(renderScale) {
    if (!_scarCanvas || !renderScale || renderScale === _scarScale) return;
    const old = _scarCanvas;
    _scarCanvas = document.createElement('canvas');
    initScars(_scarW, _scarH, renderScale);
    _scarCtx.drawImage(old, 0, 0, _scarW, _scarH);
  }

  function clearScars() {
    if (_scarCtx) _scarCtx.clearRect(0, 0, _scarW, _scarH);
    _scarMarkAll();
  }

  // Permanent bloodstain where a unit falls: a mottle of pixels, thick at its middle (a horse's and a
  // beast's wider). Reads season knobs: bloodContrast scales opacity, snowGround pushes the hue
  // brighter so it reads on white.
  function stampCasualty(unit, opts) {
    if (!_scarCtx || !unit || !Number.isFinite(unit.x) || !Number.isFinite(unit.y)) return;
    const theme = (opts && opts.theme) || {};
    const contrast = Number.isFinite(theme.bloodContrast) ? theme.bloodContrast : 1;
    const ctx = _scarCtx;
    const x = unit.x;
    const y = unit.y + 22; // pool at the figure's feet (unit.y is head height), where he falls
    if (_inWater(x, y)) {   // in the river: a stain drifting on the current, not a pool
      _scarMark(x - 8, y - 2, x + 17, y + 4);
      ctx.fillStyle = 'rgba(120,30,24,0.28)';
      ctx.fillRect(Math.round(x) - 6, Math.round(y), 12, 1);
      ctx.fillRect(Math.round(x) - 3, Math.round(y) + 1, 12, 1);
      return;
    }
    const big = unit.traits && unit.traits.beast ? 2.2 : unit.type === 'cav' ? 1.4 : 1;
    const rx = (5 + _scarRng() * 3) * big, ry = rx * 0.46, n = Math.round(rx * ry * 2.6);
    _scarMark(x - rx - 3, y - ry - 3, x + rx + 4, y + ry + 3);
    ctx.fillStyle = theme.snowGround ? '#8a1010' : '#5c120c';
    for (let i = 0; i < n; i++) {
      const u = _scarRng() + _scarRng() - 1, v = _scarRng() + _scarRng() - 1;
      ctx.globalAlpha = (0.45 + _scarRng() * 0.45) * Math.min(1, contrast);
      ctx.fillRect(Math.round(x + u * rx), Math.round(y + v * ry), _scarRng() < 0.2 ? 2 : 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  // Trampled-earth dab. Low alpha so repeated stamps over the clash line build up
  // into churned ground; mudRate scales how fast it darkens (winter slush > summer dust),
  // and opts.mud (the weather's: WEATHER_LOOKS) on top — wet ground churns darker and wider.
  // A mottle of trodden px, thickest at its middle, never a disc; opts.cover: the dry ground's tones.
  function stampTrample(x, y, w, h, opts) {
    if (!_scarCtx || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const theme = (opts && opts.theme) || {};
    const wetK = (opts && opts.mud) || 1;
    // (wet ground churns whatever the season: a summer's low mudRate counts as 1 under the rain)
    const base = Number.isFinite(theme.mudRate) ? theme.mudRate : 1;
    const mud = wetK > 1 ? Math.max(1, base) * wetK : base;
    if (mud <= 0) return;
    const snow = !!theme.snowGround;
    const ctx = _scarCtx;
    if (_inWater(x, y)) return;
    if (wetK > 1) {
      const wide = 1 + (wetK - 1) * 0.3, rx = Math.max(2, (w || 18) * 0.5 * wide), ry = Math.max(1, (h || 9) * 0.5 * wide);
      const a = Math.min(0.32, 0.085 * mud), n = Math.round(rx * ry * 0.5);
      _scarMark(x - rx - 3, y - ry - 3, x + rx + 4, y + ry + 3);
      for (let i = 0; i < n; i++) {
        const u = _scarRng() + _scarRng() - 1, v = _scarRng() + _scarRng() - 1;
        ctx.fillStyle = snow ? _SLUSH : _mudTone();
        ctx.globalAlpha = a * (0.45 + _scarRng() * 0.55);
        ctx.fillRect(Math.round(x + u * rx), Math.round(y + v * ry), _scarRng() < 0.25 ? 2 : 1, 1);
      }
      ctx.globalAlpha = 1;
      return;
    }
    const rx = Math.max(2, (w || 18) * 0.5), ry = Math.max(1, (h || 9) * 0.5), n = Math.round(rx * ry * 0.45);
    const k = Math.min(1.2, 0.55 + 0.45 * mud), cover = opts && opts.cover;
    _scarMark(x - rx - 3, y - ry - 3, x + rx + 4, y + ry + 3);
    for (let i = 0; i < n; i++) {
      const u = _scarRng() + _scarRng() - 1, v = _scarRng() + _scarRng() - 1;
      ctx.fillStyle = snow ? _SLUSH : _dryTone(cover);   // snow churns to slushy mud
      ctx.globalAlpha = (0.14 + _scarRng() * 0.2) * k;
      ctx.fillRect(Math.round(x + u * rx), Math.round(y + v * ry), _scarRng() < 0.25 ? 2 : 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  // Tracks (battle-vfx.js, as men and horse move): the ground a man or a horse crossed since last seen —
  // (dx, dy) a tick's step, ticks of them, back from (x, y) at his feet — trodden in px scattered along
  // it and across it (thickest on his own line; a horse's with 2-px hoofprints), so a file's track merges
  // with the next into one mottled band behind a march, ragged at its edges: dark in mud and snow, a faint
  // worn lane on dry ground (opts.dry, opts.cover). One small blit a stride (_trackTile), so a whole
  // army's march costs little. opts: stampTrample's. A spot of ground takes so many strides and no more
  // (_TRACK_MOST): whole armies walk the same rows, and without a ceiling those wore to solid bars.
  const _TRACK_CELL = 8, _TRACK_MOST = 3;
  let _trackGrid = null, _trackCols = 0;
  function stampTracks(x, y, dx, dy, ticks, opts, horse) {
    if (!_scarCtx || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const X = x - dx * ticks / 2, Y = y - dy * ticks / 2, cx = Math.floor(X / _TRACK_CELL), cy = Math.floor(Y / _TRACK_CELL);
    if (cx < 0 || cy < 0 || cx >= _trackCols) return;
    const cell = cy * _trackCols + cx;
    if (cell >= _trackGrid.length || _trackGrid[cell] >= _TRACK_MOST) return;
    _trackGrid[cell]++;
    const t = _trackTile(opts || {}, horse), sm = _scarCtx.imageSmoothingEnabled;
    _scarMark(X - t.width / 2 - 2, Y - t.height / 2 - 2, X + t.width / 2 + 2, Y + t.height / 2 + 2);
    _scarCtx.imageSmoothingEnabled = false;
    _scarCtx.drawImage(t, Math.round(X - t.width / 2), Math.round(Y - t.height / 2));
    _scarCtx.imageSmoothingEnabled = sm;
  }
  // Trodden ground's tones, so it reads on any field: snow churns to dark slush; mud is half dark,
  // the rest churned lighter brown, and now and then a print full of rainwater catching the sky.
  const _SLUSH = 'rgb(74,66,54)';
  // Dry ground worn: mostly pressed dark, some torn pale; sand has its own two.
  function _dryTone(cover) {
    const r = _scarRng();
    return cover === 'sand' ? (r < 0.6 ? 'rgb(138,110,68)' : 'rgb(232,210,160)') : (r < 0.72 ? 'rgb(52,42,22)' : 'rgb(140,122,78)');
  }
  function _mudTone() {
    const r = _scarRng();
    return r < 0.5 ? 'rgb(36,26,13)' : r < 0.82 ? 'rgb(100,78,48)' : 'rgb(170,182,188)';
  }

  // Four tiles a ground and a gait, baked the first time they're asked for.
  const _trackTiles = new Map();
  function _trackTile(o, horse) {
    const snow = !!(o.theme && o.theme.snowGround), dry = !!o.dry, sand = o.cover === 'sand';
    const key = (dry ? (sand ? 's' : 'g') : snow ? 'v' : 'm') + (horse ? 'h' : 'f');
    let set = _trackTiles.get(key);
    if (!set) {
      set = [];
      const W = horse ? 20 : 16, H = dry ? (horse ? 18 : 14) : (horse ? 12 : 10);
      const n = horse ? 30 : dry ? 11 : 12, a = dry ? (horse ? 0.1 : 0.12) : (horse ? 0.42 : 0.22);
      for (let v = 0; v < 4; v++) {
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const g = c.getContext('2d');
        for (let i = 0; i < n; i++) {
          const u = _scarRng() + _scarRng() - 1, w = _scarRng() + _scarRng() - 1;
          g.fillStyle = dry ? _dryTone(o.cover) : snow ? _SLUSH : _mudTone();
          g.globalAlpha = a * (0.55 + _scarRng() * 0.55);
          g.fillRect(Math.round(W / 2 + u * W / 2), Math.round(H / 2 + w * H / 2), horse && _scarRng() < 0.55 ? 2 : 1, 1);
        }
        set.push(c);
      }
      _trackTiles.set(key, set);
    }
    return set[(_scarRng() * 4) | 0];
  }

  // A beast's foot (battle-vfx.js): a flat dark oval with a pale lip.
  function stampPrint(x, y, cover, snow) {
    if (!_scarCtx || !Number.isFinite(x) || !Number.isFinite(y) || _inWater(x, y)) return;
    const ctx = _scarCtx, X = Math.round(x), Y = Math.round(y), sand = cover === 'sand';
    _scarMark(X - 3, Y - 3, X + 4, Y + 4);
    ctx.globalAlpha = 0.36;
    ctx.fillStyle = snow ? _SLUSH : sand ? 'rgb(120,94,58)' : 'rgb(46,36,20)';
    ctx.fillRect(X - 2, Y - 1, 5, 2);
    ctx.fillRect(X - 1, Y - 2, 3, 4);
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = sand ? 'rgb(232,210,160)' : 'rgb(140,122,78)';
    ctx.fillRect(X - 2, Y + 2, 4, 1);
    ctx.globalAlpha = 1;
  }

  // A spot on the ground (a clod of mud landing, a fleck of blood: battle-vfx.js): size art px of col, for good.
  function stampSpot(x, y, col, size) {
    if (!_scarCtx || !Number.isFinite(x) || !Number.isFinite(y) || _inWater(x, y)) return;
    _scarMark(x - 2, y - 2, x + (size || 1) + 2, y + 3);
    _scarCtx.fillStyle = col;
    _scarCtx.fillRect(Math.round(x), Math.round(y), size || 1, 1);
  }

  function _darken(hex, f) {
    if (typeof hex !== 'string' || hex[0] !== '#') return null;
    let h = hex.slice(1);
    if (h.length === 3) h = h.replace(/(.)/g, '$1$1');
    h = h.slice(0, 6);
    const n = parseInt(h, 16);
    if (!Number.isFinite(n)) return null;
    const r = Math.floor(((n >> 16) & 255) * f);
    const g = Math.floor(((n >> 8) & 255) * f);
    const b = Math.floor((n & 255) * f);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  // Permanent fallen body, stamped once the death animation finishes. A slumped
  // prone silhouette (not a tipped-over standing sprite) so the field reads as
  // strewn with the dead. Tinted from the unit's colour, knocked down dark.
  function stampCorpse(x, y, opts) {
    if (!_scarCtx || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const o = opts || {};
    const isCav = o.type === 'cav';
    const body = _darken(o.color, 0.42) || 'rgb(58,46,30)';
    const limb = _darken(o.color, 0.30) || 'rgb(40,32,20)';
    const ctx = _scarCtx;
    const dir = (_scarRng() < 0.5) ? -1 : 1;   // head left or right
    const len = isCav ? 13 : 9;
    const th = isCav ? 4.4 : 3.4;
    _scarMark(x - len - 8, y - th - 4, x + len + 8, y + 12);
    ctx.save();
    ctx.globalAlpha = 0.82;
    // sprawled limbs (under the torso)
    ctx.fillStyle = limb;
    ctx.beginPath(); ctx.ellipse(x + dir * 2, y + 4, len * 0.55, 1.6, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x - dir * 3, y + 3, len * 0.5, 1.5, -0.4, 0, Math.PI * 2); ctx.fill();
    // torso
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.ellipse(x, y + 1.5, len, th, 0.08 * dir, 0, Math.PI * 2); ctx.fill();
    // head
    ctx.beginPath(); ctx.arc(x - dir * (len - 1), y, th * 0.78, 0, Math.PI * 2); ctx.fill();
    // shield disc for heavy foot
    if (o.type === 'heavy' || o.type === 'inf') {
      ctx.fillStyle = limb;
      ctx.beginPath(); ctx.arc(x + dir * (len * 0.4), y + 2.5, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // A spent arrow (or, with opts.pilum, a pilum) stuck in the ground where it
  // landed: whole-pixel shaft leaning back along its flight (dx, dy), fletching
  // (arrow) or iron shank (pilum) on the exposed end. Permanent, like the stains.
  // None in the river. At most 3 in a spot (8 px), or a whole archer line shooting at one last man leaves a heap.
  const _arrowCells = new Map();
  function stampArrow(x, y, dx, dy, opts) {
    if (!_scarCtx || !Number.isFinite(x) || !Number.isFinite(y) || _inWater(x, y)) return;
    const cell = (Math.round(y / 8) << 13) | Math.round(x / 8), had = _arrowCells.get(cell) || 0;
    if (had >= 3) return;
    _arrowCells.set(cell, had + 1);
    _scarMark(x - 10, y - 10, x + 10, y + 4);
    const pilum = !!(opts && opts.pilum), mud = !!(opts && opts.mud);
    const len = (pilum ? 8 : 5) - (mud ? 1 : 0);   // in the wet, sunk deeper
    const back = dx > 0 ? -1 : 1;              // the shaft leans back toward the shooter
    const lean = 0.5 + _scarRng() * 0.5;       // per shaft, so a volley reads ragged
    const ctx = _scarCtx;
    ctx.save();
    if (mud) { ctx.fillStyle = 'rgba(40,28,16,0.55)'; ctx.fillRect(Math.round(x) - 1, Math.round(y) + 1, 3, 1); }   // the mud it went into
    for (let i = 0; i < len; i++) {
      const px = Math.round(x + back * i * lean), py = Math.round(y - i);
      const tip = i >= len - 2;
      ctx.fillStyle = tip ? (pilum ? '#9a9a92' : '#d8ccb0') : (pilum ? '#5e4424' : '#6a4c2a');
      ctx.fillRect(px, py, 1, 1);
    }
    ctx.restore();
  }

  // What a man threw down as he broke (battle-render.js), lying where he turned: o.shield (its colour,
  // o.accent its boss), o.weapon, o.standard (its cloth's colour). Permanent, like the stains.
  function stampGear(x0, y0, o) {
    if (!_scarCtx || !Number.isFinite(x0) || !Number.isFinite(y0)) return;
    const ctx = _scarCtx, x = Math.round(x0 + (_scarRng() - 0.5) * 10), y = Math.round(y0 + (_scarRng() - 0.5) * 6);
    if (_inWater(x, y)) return;   // (the river takes it)
    _scarMark(x - 15, y - 7, x + 19, y + 7);
    if (o.shield) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - 3, y + 2, 7, 1);
      ctx.fillStyle = o.shield; ctx.fillRect(x - 3, y - 1, 7, 3); ctx.fillRect(x - 2, y - 2, 5, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(x - 3, y + 1, 7, 1);
      ctx.fillStyle = o.accent; ctx.fillRect(x, y - 1, 1, 1);
    }
    if (o.weapon) {
      const dir = _scarRng() < 0.5 ? 1 : -1, n = 5 + Math.floor(_scarRng() * 6);
      ctx.fillStyle = '#6a4c2a';
      for (let i = 0; i < n; i++) ctx.fillRect(x + 4 + dir * i, y + 3 - (i >> 2), 1, 1);
      ctx.fillStyle = '#c8c8c0'; ctx.fillRect(x + 4 + dir * n, y + 3 - (n >> 2), 2, 1);
    }
    if (o.standard) {
      ctx.fillStyle = '#6b4a20';
      for (let i = 0; i < 16; i++) ctx.fillRect(x - 8 + i, y - 2 + (i >> 2), 1, 1);
      ctx.fillStyle = o.standard; ctx.fillRect(x - 12, y - 4, 6, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - 12, y - 1, 6, 1);
      ctx.fillStyle = o.accent; ctx.fillRect(x - 10, y - 3, 2, 2);
    }
  }

  function drawScars(ctx) {
    if (ctx && _scarCanvas) ctx.drawImage(_scarCanvas, 0, 0, _scarW, _scarH);
  }

  // ── Atmosphere + ambient weather (Phase 3) ─────────────────────────────────
  // The weather's sky grade, clouds and particles (o.sky, o.ambient: weatherLook), the
  // omen's own sky (o.omenSky: golden, ravens, lightning) and lightning. All motion uses
  // Math.random (see note above). Buffers are bounded and reset each battle via
  // initAtmosphere().
  let _ambient = [];
  let _ravens = [];
  let _clouds = [];
  let _cloudKey = '';       // the cloud config the current clouds were rolled for
  let _lightningTimer = 0;
  let _lightningFlash = 0;
  let _bolt = null;         // the strike now (makeBolt), drawn behind the land while the flash lasts
  const _MAX_AMBIENT = 70;
  let _shimmerBuf = null;   // offscreen strip reused for the mirage distortion

  // A weather's look on this atmosphere: { sky: the grade and the clouds, ambient: the season's
  // particles }. Rain, snow, sand and the banks are the weather's own layer (weather-fx.js);
  // themeAmbient is the season's (pollen, leaves) for a clear or grey day; summer's
  // shimmer is Heat's now, and winter's falling snow the snow's.
  function weatherLook(w, themeAmbient) {
    const season = (themeAmbient === 'pollen' || themeAmbient === 'leaves') ? themeAmbient : 'none';
    switch (w) {
      case 'overcast':  return { sky: 'overcast', ambient: season };
      case 'rain': case 'fog': case 'snow': case 'blizzard': return { sky: 'overcast', ambient: 'none' };
      case 'storm':     return { sky: 'storm', ambient: 'none' };
      case 'heat':      return { sky: 'none', ambient: 'shimmer' };
      case 'sandstorm': return { sky: 'sand', ambient: 'none' };
      default:          return { sky: 'none', ambient: season };
    }
  }

  // Slow-drifting cloud layer — the depth/motion cue (the battle camera is fixed,
  // so true parallax scrolling has nothing to scroll against; clouds read as depth).
  // Phase 5: kind 'cumulus' (heaped puffs, lit tops, flat shaded bases) or 'stratus'
  // (long low sheets — overcast, storm, winter); base = the shaded underside's tint.
  function _cloudConfig(season, terrain, sky) {
    if (sky === 'storm') {
      return { count: 7, minW: 110, varW: 120, speed: 0.10, alpha: 0.9, tint: '150,156,170', base: '64,70,86', kind: 'stratus' };
    }
    if (sky === 'overcast') {
      return { count: 6, minW: 100, varW: 110, speed: 0.10, alpha: 0.8, tint: '218,222,228', base: '146,152,166', kind: 'stratus' };
    }
    if (sky === 'sand') {
      return { count: 5, minW: 100, varW: 110, speed: 0.16, alpha: 0.6, tint: '226,198,150', base: '170,132,86', kind: 'stratus' };
    }
    if (terrain === 'desert') {
      return { count: 2, minW: 50, varW: 60, speed: 0.08, alpha: 0.6, tint: '250,246,236', base: '206,190,170', kind: 'cumulus' };
    }
    if (season === 'Autumn') {
      return { count: 5, minW: 60, varW: 80, speed: 0.12, alpha: 0.88, tint: '240,238,236', base: '160,158,170', kind: 'cumulus' };
    }
    return { count: 4, minW: 55, varW: 80, speed: 0.12, alpha: 0.92, tint: '252,253,255', base: '170,182,204', kind: 'cumulus' };
  }
  // The clouds' size for a sky w wide with its horizon at hz (the configs are for a ~1000 px field
  // with a 150 px sky): a big screen's clouds as big as the sky they ride in, a raised camera's smaller.
  function _cloudScale(w, hz) { return Math.max(0.6, Math.min(2.2, Math.min(w / 1000, hz / 150))); }

  // A cloud, baked once as pixel art on the field's grid (one art px a logical px, like the ground
  // and the men; drawn 1:1 at whole px). Its puffs are lumps with a depth each: at every pixel the
  // nearest surface shows, lit by its own roundness from the sun (above, the left, ahead), darker
  // where two lumps meet and toward the flat underside; five tones, dithered where one meets the
  // next; a hard silhouette with a half-clear rim. A cumulus is big puffs heaped on a flat base
  // with a crown and small heads on their rims; a stratus, a long sheet of flat lumps with a few
  // heads, darkening to a ragged underside.
  const _BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const _CLOUD_LIGHT = [-0.45, -0.75, 0.5].map((v, i, a) => v / Math.hypot(a[0], a[1], a[2]));
  function _bakeCloud(w, h, cc, rnd) {
    const W = Math.max(8, Math.round(w)), H = Math.max(6, Math.round(h)), N = W * H;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const cx = cv.getContext('2d'), img = cx.createImageData(W, H), d = img.data;
    const tint = cc.tint.split(',').map(Number), base = cc.base.split(',').map(Number);
    const mix = k => tint.map((v, i) => Math.round(v + (base[i] - v) * k));
    const tones = [tint.map(v => Math.round(v + (255 - v) * 0.55)), tint, mix(0.35), mix(0.68), base];
    const stratus = cc.kind === 'stratus', seed = Math.floor(rnd() * 1e6);
    const baseY = H * (stratus ? 0.8 : 0.82), puffs = [];      // [x, y, rx, ry, depth]
    const add = (x, y, rx, ry, z) => {
      rx = Math.min(rx, x - 1, W - 1 - x); ry = Math.min(ry, y - 1);
      if (rx > 1.5 && ry > 1.5) puffs.push([x, y, rx, ry, z]);
    };
    const n = stratus ? 10 + Math.floor(rnd() * 6) : 5 + Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, bulge = Math.sin(t * Math.PI);
      if (stratus) {                                          // two staggered rows, the front lower and nearer
        const back = i % 2 === 0, r = H * (0.14 + Math.pow(bulge, 0.6) * 0.2 + rnd() * 0.07) * (back ? 1 : 0.8);
        add(W * (0.05 + t * 0.9 + (rnd() - 0.5) * 0.04), baseY - r * (back ? 0.85 : 0.35), r * (1.6 + rnd() * 0.6), r, back ? 0 : r * 0.6);
      } else {
        const r = H * (0.2 + bulge * 0.26 + rnd() * 0.08);
        add(W * (0.08 + t * 0.84 + (rnd() - 0.5) * 0.05), baseY - r * 0.45, r * 1.12, r, rnd() * r * 0.3);
      }
    }
    const crown = stratus ? 0 : 1 + Math.floor(rnd() * 2);
    for (let i = 0; i < crown; i++) {
      const r = H * (0.2 + rnd() * 0.1);
      add(W * (0.35 + rnd() * 0.3), baseY - H * (0.44 + rnd() * 0.08), r * 1.1, r, 0);
    }
    const big = puffs.slice(), heads = stratus ? 3 + Math.floor(rnd() * 4) : 8 + Math.floor(rnd() * 7);
    for (let i = 0; i < heads && big.length; i++) {             // the small heads, half sunk in the big ones' upper rims
      const p = big[Math.floor(rnd() * big.length)], a = -Math.PI * (0.2 + rnd() * 0.6), pr = Math.min(p[2], p[3]), r = pr * (0.2 + rnd() * 0.14);
      add(p[0] + Math.cos(a) * p[2] * 0.7, p[1] + Math.sin(a) * p[3] * 0.7, r * 1.15, r, p[4] + pr * 0.28);
    }
    // the nearest surface at each pixel (and the next, for the seams), and how far inside the outline
    const z1 = new Float32Array(N).fill(-1e9), z2 = new Float32Array(N).fill(-1e9), win = new Int16Array(N).fill(-1), deep = new Float32Array(N);
    puffs.forEach((p, i) => {
      const xa = Math.max(0, Math.floor(p[0] - p[2])), xb = Math.min(W - 1, Math.ceil(p[0] + p[2]));
      const ya = Math.max(0, Math.floor(p[1] - p[3])), yb = Math.min(H - 1, Math.ceil(p[1] + p[3])), pr = Math.min(p[2], p[3]);
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
        const nx = (x + 0.5 - p[0]) / p[2], ny = (y + 0.5 - p[1]) / p[3], q = nx * nx + ny * ny;
        if (q >= 1) continue;
        const k = y * W + x, z = p[4] + Math.sqrt(1 - q) * p[3];
        deep[k] = Math.max(deep[k], (1 - Math.sqrt(q)) * pr);
        if (z > z1[k]) { z2[k] = z1[k]; z1[k] = z; win[k] = i; } else if (z > z2[k]) z2[k] = z;
      }
    });
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = y * W + x, i = win[k];
        if (i < 0) continue;
        const foot = baseY + (stratus ? Math.sin(x * 0.05 + seed) * 2 + Math.sin(x * 0.19 + seed * 0.3) : Math.sin(x * 0.08 + seed) * 1.2);
        if (y + 0.5 > foot) continue;
        const p = puffs[i], nx = (x + 0.5 - p[0]) / p[2], ny = (y + 0.5 - p[1]) / p[3], nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        let lit = 0.3 + 0.7 * Math.max(0, nx * _CLOUD_LIGHT[0] + ny * _CLOUD_LIGHT[1] + nz * _CLOUD_LIGHT[2]);
        if (stratus) lit = 0.5 * lit + 0.5 * (0.95 - 0.7 * y / baseY);                            // a sheet's own light, top to foot
        const seam = stratus ? 0.14 : 0.32;
        if (z2[k] > -1e8) lit *= 1 - seam + seam * Math.min(1, (z1[k] - z2[k]) / (0.12 * p[3] + 1));
        const under = Math.max(0, Math.min(1, (y - (baseY - H * 0.28)) / (H * 0.28)));
        lit -= (stratus ? 0.4 : 0.3) * under * under * (3 - 2 * under);
        const dither = (_BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5;
        const c = tones[Math.max(0, Math.min(4, Math.round((1 - lit) * 4.4 - 0.4 + dither * 0.9)))], o = k * 4;
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2];
        d[o + 3] = Math.min(deep[k], foot - y) < 1.2 ? 130 : 255;   // the rim, half clear
      }
    }
    cx.putImageData(img, 0, 0);
    return cv;
  }

  // how.keepClouds (Phase 3.5): the battle re-inits once the omen is known; clouds
  // already drifting over the stage stay unless the omen calls for different ones.
  function initAtmosphere(opts, how) {
    const o = opts || {};
    const w = o.width || 700;
    const hz = o.horizonY || ((o.height || 360) * 0.29);
    const cc = _cloudConfig(o.season, o.sceneTerrain, o.sky != null ? o.sky : o.omenSky);
    const cloudKey = [cc.count, cc.tint, cc.alpha, w, hz].join('|');
    const keepClouds = !!(how && how.keepClouds) && cloudKey === _cloudKey;
    _cloudKey = cloudKey;
    _ambient = [];
    _ravens = [];
    if (!keepClouds) _clouds = [];
    _lightningFlash = 0;
    _bolt = null;
    _lightningTimer = 120 + Math.floor(Math.random() * 160);
    // Two depth layers: far clouds sit low near the horizon, small, faint and slow;
    // near ones ride high, larger and quicker.
    const sc = _cloudScale(w, hz), count = cc.count + Math.max(0, Math.round((w / 1000 - 1) * 2));
    for (let i = 0; !keepClouds && i < count; i++) {
      const far = i % 2 === 1;
      const cw = (cc.minW + Math.random() * cc.varW) * (far ? 0.55 : 1) * sc;
      const ch = cw * (cc.kind === 'stratus' ? 0.32 : 0.48);
      _clouds.push({
        x: Math.random() * w,
        y: far ? hz * (0.55 + Math.random() * 0.3) : 6 + Math.random() * (hz * 0.45),
        w: cw, h: ch,
        vx: cc.speed * (0.6 + Math.random() * 0.8) * (far ? 0.45 : 1),
        alpha: cc.alpha * (0.75 + Math.random() * 0.35) * (far ? 0.7 : 1),
        sprite: (typeof document !== 'undefined') ? _bakeCloud(cw, ch, cc, Math.random) : null,
      });
    }
    if (o.omenSky === 'ravens') {
      const w = o.width || 700;
      const hz = o.horizonY || ((o.height || 360) * 0.29);
      const cnt = 5 + Math.floor(Math.random() * 3);
      for (let i = 0; i < cnt; i++) {
        _ravens.push({
          x: w * (0.15 + Math.random() * 0.8),
          y: hz * (0.25 + Math.random() * 0.55),
          vx: -(0.4 + Math.random() * 0.6),
          flap: Math.random() * Math.PI * 2,
          size: 3.5 + Math.random() * 2.5,
        });
      }
    }
  }

  function _spawnAmbient(type, w, h, hz) {
    const p = { type };
    if (type === 'snow') {
      p.x = Math.random() * w; p.y = -4;
      p.vy = 0.5 + Math.random() * 0.9; p.vx = -0.3 + Math.random() * 0.6;
      p.r = 1 + Math.random() * 1.8; p.sway = Math.random() * Math.PI * 2;
      p.alpha = 0.5 + Math.random() * 0.4;
    } else if (type === 'leaves') {
      p.x = Math.random() * w; p.y = -6;
      p.vy = 0.6 + Math.random() * 0.8; p.vx = -0.7 + Math.random() * 0.5;
      p.r = 2 + Math.random() * 2.2; p.spin = Math.random() * Math.PI * 2;
      p.spinV = -0.12 + Math.random() * 0.24;
      p.hue = ['#b5631f', '#c98a2a', '#9a4a1c', '#7a5a1e'][Math.floor(Math.random() * 4)];
      p.alpha = 0.7 + Math.random() * 0.3;
    } else { // pollen
      p.x = Math.random() * w; p.y = hz + Math.random() * Math.max(1, h - hz);
      p.vy = -0.12 - Math.random() * 0.22; p.vx = -0.2 + Math.random() * 0.4;
      p.r = 0.7 + Math.random() * 1.1; p.sway = Math.random() * Math.PI * 2;
      p.alpha = 0.3 + Math.random() * 0.35;
    }
    return p;
  }

  function tickAtmosphere(opts) {
    const o = opts || {};
    const w = o.width || 700, h = o.height || 360, hz = o.horizonY || h * 0.29;
    const type = o.ambient;
    const reduced = !!o.reducedMotion;

    if (!reduced && (type === 'snow' || type === 'leaves' || type === 'pollen')) {
      const target = type === 'snow' ? 60 : type === 'leaves' ? 26 : 34;
      const chance = type === 'snow' ? 0.9 : type === 'leaves' ? 0.25 : 0.4;
      if (_ambient.length < Math.min(target, _MAX_AMBIENT) && Math.random() < chance) {
        _ambient.push(_spawnAmbient(type, w, h, hz));
      }
    }
    for (let i = _ambient.length - 1; i >= 0; i--) {
      const p = _ambient[i];
      p.y += p.vy; p.x += p.vx;
      if (p.sway != null) { p.sway += 0.05; p.x += Math.sin(p.sway) * 0.4; }
      if (p.spin != null) p.spin += p.spinV;
      if (p.y > h + 6 || p.x < -8 || p.x > w + 8 || (p.type === 'pollen' && p.y < hz - 4)) {
        _ambient.splice(i, 1);
      }
    }
    for (let i = 0; i < _ravens.length; i++) {
      const r = _ravens[i];
      r.x += r.vx; r.flap += 0.25;
      if (r.x < -20) { r.x = w + 20; r.y = hz * (0.25 + Math.random() * 0.55); }
    }
    if (!reduced) {
      for (let i = 0; i < _clouds.length; i++) {
        const c = _clouds[i];
        c.x += c.vx;
        if (c.x - c.w > w) c.x = -c.w;
      }
    }
    if (!reduced && (o.sky === 'storm' || o.omenSky === 'storm' || o.omenSky === 'lightning')) {
      if (_lightningFlash > 0 && --_lightningFlash === 0) _bolt = null;
      if (--_lightningTimer <= 0) {
        _lightningFlash = 4 + Math.floor(Math.random() * 4);
        _lightningTimer = 140 + Math.floor(Math.random() * 220);
        // most strikes a bolt you see, the rest sheet lightning in the cloud
        _bolt = (o.reveal == null || o.reveal >= 1) && Math.random() < 0.65 ? makeBolt(w, hz) : null;
      }
    }
  }

  // A lightning bolt (battle-weather.md §9c), baked once a strike: a jagged walk in art px from above
  // the frame down to the horizon, a fork or two, a white core in a pale-blue glow. { cv, x }: drawn at
  // (x, 0) between the sky and the land, so the near ridge and the field stand in front of the strike;
  // the sea draws it under its clouds (battle-naval-scene.js).
  function makeBolt(w, hz) {
    if (typeof document === 'undefined') return null;
    const H = Math.max(8, Math.round(hz)), CW = 72, cv = document.createElement('canvas');
    cv.width = CW; cv.height = H;
    const c = cv.getContext('2d');
    const walk = (x0, y0, segs, spread) => {
      const pts = [[x0, y0]];
      let px = x0, py = y0;
      for (let i = 0; i < segs && py < H; i++) {
        py = Math.min(H, py + 5 + Math.random() * 10);
        px = Math.max(3, Math.min(CW - 4, px + (Math.random() - 0.5) * spread));
        pts.push([px, py]);
      }
      return pts;
    };
    const stroke = (pts, core, glow, wide) => {
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
        for (let k = 0; k <= n; k++) {
          const px = Math.round(ax + (bx - ax) * k / n), py = Math.round(ay + (by - ay) * k / n);
          if (glow) { c.fillStyle = glow; c.fillRect(px - 1 - wide, py, 3 + wide * 2, 1); }
          c.fillStyle = core; c.fillRect(px, py, 1 + wide, 1);
        }
      }
    };
    const main = walk(CW / 2, 0, 80, 16);
    stroke(main, 'rgb(252,253,255)', 'rgba(170,192,255,0.35)', Math.random() < 0.4 ? 1 : 0);
    for (let f = 1 + Math.floor(Math.random() * 2); f > 0; f--) {
      const from = main[1 + Math.floor(Math.random() * Math.max(1, main.length - 3))];
      stroke(walk(from[0], from[1], 3 + Math.floor(Math.random() * 3), 22), 'rgba(222,230,255,0.8)', null, 0);
    }
    return { cv, x: Math.round(w * (0.1 + Math.random() * 0.8) - CW / 2) };
  }

  // Foreground ambience (leaves/pollen + ravens). Drawn after units.
  function drawAmbient(ctx) {
    if (!ctx) return;
    for (let i = 0; i < _ambient.length; i++) {
      const p = _ambient[i];
      ctx.globalAlpha = p.alpha != null ? p.alpha : 0.6;
      if (p.type === 'leaves') {
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.spin || 0);
        ctx.fillStyle = p.hue;
        ctx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r);
        ctx.restore();
      } else {
        ctx.fillStyle = p.type === 'snow' ? '#eef4f6' : '#e8f0b0';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    _drawRavens(ctx);
  }
  function _drawRavens(ctx) {
    if (!_ravens.length) return;
    ctx.strokeStyle = 'rgba(20,18,22,0.85)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < _ravens.length; i++) {
      const r = _ravens[i];
      const wingY = Math.sin(r.flap) * r.size * 0.5;
      ctx.beginPath();
      ctx.moveTo(r.x - r.size, r.y - wingY);
      ctx.quadraticCurveTo(r.x, r.y + 1.5, r.x + r.size, r.y - wingY);
      ctx.stroke();
    }
  }
  /** What crosses the sky of a scene whose sky and land are baked as one (a storm of walls): the strike now, the ravens. */
  function drawSkyPass(ctx) {
    if (_bolt && _lightningFlash > 0) {
      const a0 = ctx.globalAlpha;
      ctx.globalAlpha = a0 * Math.min(1, _lightningFlash / 3);
      ctx.drawImage(_bolt.cv, _bolt.x, 0);
      ctx.globalAlpha = a0;
    }
    _drawRavens(ctx);
  }

  // Drifting clouds in the sky band. Drawn after the backdrop, before the fort.
  function drawClouds(ctx) {
    if (!ctx || !_clouds.length) return;
    const a0 = ctx.globalAlpha, sm = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < _clouds.length; i++) {
      const c = _clouds[i];
      if (!c.sprite) continue;
      ctx.globalAlpha = a0 * c.alpha;
      ctx.drawImage(c.sprite, Math.round(c.x - c.w / 2), Math.round(c.y - c.h / 2));
    }
    ctx.globalAlpha = a0;
    ctx.imageSmoothingEnabled = sm;
  }

  // Summer / desert heat: a real mirage wobble at the horizon plus sun glare.
  function _drawHeat(ctx, o, w, h, hz) {
    const desert = o.sceneTerrain === 'desert';
    const t = o.frameTick || 0;

    // 1) Mirage ripple — snapshot the horizon strip and redraw it with a per-row
    //    sine offset so the distant scene visibly wobbles like hot air.
    //    The snapshot reads raw canvas pixels, so the strip is copied in device
    //    px (renderScale) and drawn back in logical px.
    //    (o.scrollY: ctx is translated by it, a camera whose window has moved down the world; the strip
    //    is taken only while the whole of it is in the window.)
    if (!o.reducedMotion) {
      const rs = o.renderScale || 1, scroll = o.scrollY || 0;
      const bandY = Math.max(0, Math.floor(hz - 8));
      const bandH = Math.min(h - bandY, 40);
      if (bandH > 4 && bandY >= scroll) {
        const dw = Math.round(w * rs), dh = Math.round(bandH * rs);
        if (!_shimmerBuf) _shimmerBuf = document.createElement('canvas');
        if (_shimmerBuf.width !== dw || _shimmerBuf.height < dh) {
          _shimmerBuf.width = dw;
          _shimmerBuf.height = Math.max(_shimmerBuf.height, dh);
        }
        const bctx = _shimmerBuf.getContext('2d');
        bctx.clearRect(0, 0, dw, dh);
        bctx.drawImage(ctx.canvas, 0, Math.round((bandY - scroll) * rs), dw, dh, 0, 0, dw, dh);
        const slice = 2;
        const amp = desert ? 3.2 : 2.2;
        for (let sy = 0; sy < bandH; sy += slice) {
          const depth = sy / bandH;                 // stronger toward the hot ground
          const dx = Math.sin(t * 0.08 + sy * 0.35) * amp * (0.4 + depth);
          ctx.drawImage(_shimmerBuf, 0, sy * rs, dw, slice * rs, dx, bandY + sy, w, slice);
        }
      }
    }

    // 2) Sun glare + hot horizon haze (also shows under reduced motion), round the sun
    //    where the light puts it (its disc is the backdrop's, drawBackdrop).
    //    A low sun has none: it is behind the land, and the light's glow stands over it.
    const sun = _sunFor(o.omenLight || o.light || 'day', w, hz, desert);
    if (sun && !sun.low) {
      const bloom = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, desert ? 150 : 120);
      bloom.addColorStop(0, 'rgba(255,248,225,0.85)');
      bloom.addColorStop(0.18, 'rgba(255,236,190,0.42)');
      bloom.addColorStop(0.5, 'rgba(255,220,150,0.13)');
      bloom.addColorStop(1, 'rgba(255,210,140,0)');
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, w, h);
    }
    const glow = ctx.createLinearGradient(0, hz - 14, 0, hz + 16);
    glow.addColorStop(0, 'rgba(255,244,210,0)');
    glow.addColorStop(0.5, desert ? 'rgba(255,238,195,0.22)' : 'rgba(255,240,205,0.15)');
    glow.addColorStop(1, 'rgba(255,228,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, hz - 14, w, 30);
    ctx.fillStyle = desert ? 'rgba(255,222,160,0.06)' : 'rgba(255,228,175,0.045)';
    ctx.fillRect(0, 0, w, h);
  }

  // The battle's time of day (Phase 5) from a 0..1 roll, by BATTLE_TIMES_OF_DAY's weights.
  function timeOfDay(roll) {
    const T = window.BATTLE_TIMES_OF_DAY || [];
    let left = roll * T.reduce((s, t) => s + t.weight, 0);
    for (let i = 0; i < T.length; i++) { left -= T[i].weight; if (left < 0) return T[i].id; }
    return 'day';
  }

  // One wash of a light: tint the whole frame (op over a solid colour), recolour the
  // sky above the horizon, and glow where the sun sits.
  function _wash(ctx, op, color, w, h) {
    ctx.save(); ctx.globalCompositeOperation = op;
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  function _skyWashAll(ctx, w, hz, stops) {
    const g = ctx.createLinearGradient(0, 0, 0, hz + 30);
    stops.forEach(s => g.addColorStop(s[0], s[1]));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, hz + 30);
  }
  function _sunGlow(ctx, x, y, r, inner, w, h) {
    const g = ctx.createRadialGradient(x, y, 3, x, y, r);
    g.addColorStop(0, inner);
    g.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  // A sun on the horizon lights the foot of the sky round it, not the land before it: a half
  // circle standing on the horizon line, under which its disc sets (drawBackdrop).
  function _horizonGlow(ctx, x, hz, r, col, a) {
    const c = 'rgba(' + col.join(',') + ',', g = ctx.createRadialGradient(x, hz, 3, x, hz, r);
    g.addColorStop(0, c + a + ')');
    g.addColorStop(0.45, c + (a * 0.3) + ')');
    g.addColorStop(1, c + '0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, hz - r, r * 2, r);
  }

  // The light (Phase 5) — the time of day — over sky, field and figures alike.
  // Dawn: cool lilac shade, a pale peach sunrise low on the left, mist on the far
  // field. Bright: a hard noon — deeper blue sky, punchier colour. Golden: a warm
  // low sun on the right. Dusk: the field sinks into red shade under a burning
  // horizon. Eerie: drained of colour, a cold grey-green.
  // noSky: a layer without sky (the omen camp's, omen-camp.js) — the washes, glows, mist
  // and shade as the field gets them, everywhere on it, but no recolouring of a sky and no
  // sunrise or sunset glow (that lies on the sky).
  function _paintLight(ctx, light, w, h, hz, noSky) {
    const _skyWash = noSky ? () => {} : _skyWashAll;
    const _lowGlow = noSky ? () => {} : _horizonGlow;
    if (light === 'dawn') {
      _wash(ctx, 'multiply', 'rgb(206,198,226)', w, h);
      _skyWash(ctx, w, hz, [[0, 'rgba(96,104,168,0.45)'], [0.7, 'rgba(250,186,170,0.45)'], [1, 'rgba(255,214,180,0)']]);
      _lowGlow(ctx, w * _SUN.dawn.x, hz, hz * 1.2, [255, 214, 170], 0.38);
      // the mist rises out of the ground and thins upward — no edge where it starts
      const m0 = hz - 34, m1 = hz + (h - hz) * 0.4, mist = ctx.createLinearGradient(0, m0, 0, m1);
      mist.addColorStop(0, 'rgba(236,232,244,0)');
      mist.addColorStop((hz + 2 - m0) / (m1 - m0), 'rgba(236,232,244,0.42)');
      mist.addColorStop(1, 'rgba(236,232,244,0)');
      ctx.fillStyle = mist; ctx.fillRect(0, m0, w, m1 - m0);
    } else if (light === 'bright') {
      _wash(ctx, 'soft-light', 'rgba(255,250,224,0.7)', w, h);
      _skyWash(ctx, w, hz, [[0, 'rgba(36,96,210,0.4)'], [1, 'rgba(120,180,255,0)']]);
    } else if (light === 'golden') {
      _wash(ctx, 'multiply', 'rgb(255,214,160)', w, h);
      _wash(ctx, 'soft-light', 'rgba(255,190,110,0.35)', w, h);
      _skyWash(ctx, w, hz, [[0, 'rgba(110,130,190,0.2)'], [0.8, 'rgba(255,186,96,0.45)'], [1, 'rgba(255,200,120,0)']]);
      _sunGlow(ctx, w * 0.86, hz * 0.55, hz * 2.2, 'rgba(255,226,160,0.55)', w, h);
    } else if (light === 'dusk') {
      _wash(ctx, 'multiply', 'rgb(218,172,164)', w, h);
      _skyWash(ctx, w, hz, [[0, 'rgba(60,30,70,0.5)'], [0.55, 'rgba(190,84,64,0.4)'], [0.9, 'rgba(255,156,84,0.4)'], [1, 'rgba(255,156,84,0)']]);
      _lowGlow(ctx, w * _SUN.dusk.x, hz, hz, [255, 184, 110], 0.3);
      const shade = ctx.createLinearGradient(0, hz, 0, h);
      shade.addColorStop(0, 'rgba(40,10,30,0)');
      shade.addColorStop(1, 'rgba(40,10,30,0.16)');
      ctx.fillStyle = shade; ctx.fillRect(0, hz, w, h - hz);
    } else if (light === 'eerie') {
      _wash(ctx, 'multiply', 'rgb(186,196,194)', w, h);
      ctx.fillStyle = 'rgba(150,158,164,0.2)'; ctx.fillRect(0, 0, w, h);
      _skyWash(ctx, w, hz, [[0, 'rgba(56,72,80,0.45)'], [1, 'rgba(176,196,190,0.2)']]);
    }
  }

  // The weather's grade: a tint over everything under a grey, a storm's or a sandstorm's sky.
  const _WEATHER_GRADE = { overcast: 'rgba(120,128,140,0.16)', storm: 'rgba(40,48,70,0.22)', sand: 'rgba(190,148,88,0.18)' };
  /** The weather's grade alone over (0, 0, w, h): the camp's own, turning with the sign (omen-camp.js). */
  function paintWeatherGrade(ctx, sky, w, h) {
    if (!_WEATHER_GRADE[sky]) return;
    ctx.fillStyle = _WEATHER_GRADE[sky];
    ctx.fillRect(0, 0, w, h);
  }
  // The omen's sky grade over the whole field, then its light.
  function _paintGrade(ctx, sky, w, h, hz, light) {
    if (light && light !== 'day') _paintLight(ctx, light, w, h, hz);
    if (_WEATHER_GRADE[sky]) paintWeatherGrade(ctx, sky, w, h);
    else if (sky === 'golden') {
      const g = ctx.createRadialGradient(w * 0.5, hz * 0.5, 8, w * 0.5, hz * 0.5, Math.max(w, h) * 0.85);
      g.addColorStop(0, 'rgba(255,210,120,0.26)');
      g.addColorStop(0.5, 'rgba(255,180,80,0.11)');
      g.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
  }

  // Phase 3.5: as the augury lifts, the grade sweeps in from the attacker's side —
  // full strength behind a soft leading edge (stepped alpha bands, eased reveal).
  // Ahead of it the battle's own light (base) still holds, fading out across the edge.
  const _SWEEP_EDGE = 120, _SWEEP_STEPS = 6;
  function _sweepGrade(ctx, sky, w, h, hz, reveal, light, base) {
    const r = reveal * reveal * (3 - 2 * reveal);
    const full = r * (w + _SWEEP_EDGE) - _SWEEP_EDGE;
    const step = _SWEEP_EDGE / _SWEEP_STEPS;
    for (let i = -1; i <= _SWEEP_STEPS; i++) {
      const x0 = Math.max(0, i < 0 ? 0 : full + i * step);
      const x1 = Math.min(w, i < 0 ? full : i < _SWEEP_STEPS ? full + (i + 1) * step : w);
      if (x1 <= x0) continue;
      const a = i < 0 ? 1 : i < _SWEEP_STEPS ? 1 - (i + 0.5) / _SWEEP_STEPS : 0;
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, 0, x1 - x0, h); ctx.clip();
      if (a > 0) { ctx.globalAlpha = a; _paintGrade(ctx, sky, w, h, hz, light); }
      if (a < 1 && base !== 'day') { ctx.globalAlpha = 1 - a; _paintLight(ctx, base, w, h, hz); }
      ctx.restore();
    }
  }

  // The sky grade (the weather's, o.sky; a golden omen's glow over it) + phase tint +
  // lightning. Drawn over the field, under HUD/text.
  // opts.reveal (0..1, default 1) sweeps the grade in; lightning waits for it.
  // opts.light is the battle's time of day, there from the start; opts.omenLight, a
  // light the omen sets, sweeps in over it with the sky.
  function drawAtmosphere(ctx, opts) {
    if (!ctx) return;
    const o = opts || {};
    const w = o.width || ctx.canvas.width, h = o.height || ctx.canvas.height;
    const hz = o.horizonY || h * 0.29;
    const sky = o.omenSky === 'golden' ? 'golden' : (o.sky != null ? o.sky : (o.omenSky || 'none'));
    const base = o.light || 'day', light = o.omenLight || base;
    const reveal = o.reveal == null ? 1 : o.reveal;

    if (reveal < 1 && (sky !== 'none' || light !== base)) _sweepGrade(ctx, sky, w, h, hz, reveal, light, base);
    else if (sky !== 'none' || light !== 'day') _paintGrade(ctx, sky, w, h, hz, light);

    if (o.ambient === 'shimmer') _drawHeat(ctx, o, w, h, hz);

    if (o.phase === 'over') { ctx.fillStyle = 'rgba(60,40,20,0.10)'; ctx.fillRect(0, 0, w, h); }

    if ((sky === 'storm' || o.omenSky === 'storm' || o.omenSky === 'lightning') && _lightningFlash > 0 && reveal >= 1) {
      ctx.fillStyle = 'rgba(235,240,255,' + (0.10 + _lightningFlash * 0.05).toFixed(3) + ')';
      ctx.fillRect(0, 0, w, h);
    }
  }

  II.scene = Object.assign(II.scene || {}, {
    stampArrow,
    weatherLook,
    resolveTerrain,
    resolveSeason,
    getTheme,
    drawBackdrop,
    rand: _rand,   // the scene's hash, shared with battle-scene-shore.js
    clearCache, groundMean,
    initScars,
    rescaleScars,
    clearScars,
    stampCasualty,
    stampTrample,
    stampTracks,
    stampSpot,
    standingFor,
    stampGear,
    stampPrint,
    waterOf,
    setScarWater,
    scarContext: () => _scarCtx,   // (battle-render.js lays a fallen horseman's own picture into it)
    scarMark: _scarMark,           // … and says where (field px), for the ground layer
    stampCorpse,
    drawScars,
    drawGround,
    initAtmosphere,
    tickAtmosphere,
    drawAmbient,
    drawSkyPass,
    drawAtmosphere,
    timeOfDay,
    // shared with the sea (battle-naval-scene.js)
    paintLight: _paintLight,
    bakeCloud: _bakeCloud,
    cloudScale: _cloudScale,
    cloudConfig: _cloudConfig,     // (and with the 3D battle's sky, battle-rts-3d-sky.js)
    prebake,
    sceneReady,
    groundPuddles,
    makeBolt,
    paintWeatherGrade,
    drawClouds,
    drawForeground,
  });

  window.resolveBattleSceneTerrain = resolveTerrain;
  window.getBattleSceneTheme = getTheme;
})();

;
// js/weather-fx.js
// ── Weather fx — the weather drawn ───────────────────────────────────────────
// docs/features/Implemented/battle-weather.md §8–§10 (Phase 2). One weather state for a whole battle, made with
// the stage and drawn by the camp (omen-camp.js), the march and the battle alike, on its own clock
// (elapsed time, so it falls as fast at 30 fps as at 144 and carries on from the camp into the march).
//   - Rain, snow and sand fall from a formula, no arrays kept: each drop has the row it lands on, and
//     its size, speed and brightness come from that row's depth (the ground's own: 0 at the horizon,
//     1 at the near edge). Drops are bucketed by landing row into depth bands, one batched path per
//     look and band, drawn in the units' Y order (upTo, battle-render.js), so a man stands in front of
//     the rain that lands behind him; a near layer falls between the camera and the field.
//   - Fog, a blizzard's whiteout and a sandstorm's dust lie in banks at depths, baked once, soft at
//     every edge (a bell down each column, the foot rising and falling, patches along their length),
//     overlapping into layers, sorted with the men.
//   - Where rain lands (Phase 4a): each drop splashes on its row as it lands — a crown of art px on
//     the ground, a ring on the sea (o.water) — and the field's puddles ring; drawn on the ground
//     before the men (drawImpacts). Now and then a drop sparks on a helmet or a deck (hit).
//   - On the field the weather is drawn on its art grid (1 px = 1 art px); over the camp, on the
//     camp's bigger one (drawAll's px), its streaks stepped in whole pixels (and no splashes).
//   - turnTo cross-fades one weather into another (the omen's turn, at the sign).
// Visual only. Loads after battle-scene.js. II.weatherFx.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const BANDS = 6;
  const h01 = (a, b) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const smooth = t => t * t * (3 - 2 * t);
  const vnoise = (x, seed) => { const i = Math.floor(x), f = smooth(x - i); return h01(i, seed) + (h01(i + 1, seed) - h01(i, seed)) * f; };

  // What a weather draws. density: per 9000 px² of the view at full; fall: px/s at the near edge;
  // slant: x moved per y fallen (wind); len: a streak's px at the near edge; a: its opacity at the
  // near edge; alt: a second look mixed in (sand's dark grains); banks: { rgb, k }.
  const LOOKS = {
    rain:      { kind: 'drop',  density: 1.7, fall: 470, slant: 0.24, len: 18, rgb: '214,226,236', a: 0.55, hit: 0.025, rings: 1 },
    storm:     { kind: 'drop',  density: 2.8, fall: 620, slant: 0.40, len: 24, rgb: '218,228,238', a: 0.6, gust: 0.25, hit: 0.045, rings: 1.8 },
    snow:      { kind: 'flake', density: 1.1, fall: 75,  slant: 0.25, rgb: '246,250,252', a: 0.95, sway: 4 },
    blizzard:  { kind: 'flake', density: 2.4, fall: 170, slant: 1.7,  rgb: '248,250,252', a: 0.95, sway: 3, banks: { rgb: '236,240,244', k: 0.55 } },
    sandstorm: { kind: 'grain', density: 1.5, fall: 540, rgb: '252,240,214', a: 0.85, banks: { rgb: '212,176,122', k: 0.8 },
      alt: { kind: 'grain', rgb: '112,80,50', a: 0.75 } },                 // pale and dark, both off the sand's own tone
    fog:       { banks: { rgb: '220,223,220', k: 1 } },
  };
  // Where rain lands (Phase 4a): a splash lasts SPLASH_S after its drop's landing; its colour; a puddle
  // ring's period.
  const SPLASH_S = 0.18, SPLASH_RGB = '230,238,244', RING_S = 0.7;
  // The banks: depth of the foot, height (px, for a 725 px deep field), strength. Close enough that
  // each overlaps the next: fog lies in layers, never in stripes.
  const BANK_ROWS = [{ t: 0, h: 60, a: 0.42 }, { t: 0.07, h: 80, a: 0.34 }, { t: 0.17, h: 100, a: 0.27 },
    { t: 0.31, h: 122, a: 0.21 }, { t: 0.5, h: 156, a: 0.16 }, { t: 0.74, h: 190, a: 0.11 }];
  const BANK_RES = 2;     // baked at half size, drawn smoothed

  // A bank, baked: a strip W + 240 wide with no edge anywhere — down each column a bell, rising from
  // nothing to its strength at the foot and falling away below it; along its length the foot rises
  // and falls, the bell reaches higher and lower, and it thickens and thins in patches (smooth noise
  // in all three, so no row, column or line ever shows).
  function bakeBank(W, hb, rgb, a, seed) {
    const R = BANK_RES, sway = hb * 0.2, down = hb * 0.6, above = Math.ceil(hb + sway);
    const cw = Math.ceil((W + 240) / R), ch = Math.ceil((above + sway + down) / R);
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const x = cv.getContext('2d'), img = x.createImageData(cw, ch), d = img.data;
    const [r, g, b] = rgb.split(',').map(Number);
    for (let i = 0; i < cw; i++) {
      const X = i * R;
      const lump = 0.3 + 0.7 * (vnoise(X / 170, seed) * 0.65 + vnoise(X / 48, seed + 1) * 0.35);
      const foot = above + (vnoise(X / 130, seed + 2) - 0.5) * 2 * sway;
      const su = hb * (0.3 + 0.3 * vnoise(X / 75, seed + 3)), sd = down * 0.5;
      for (let j = 0; j < ch; j++) {
        const yy = j * R - foot, s = yy < 0 ? su : sd;
        const al = Math.round(255 * a * lump * Math.exp(-(yy * yy) / (s * s)));
        if (al <= 0) continue;
        const p = (j * cw + i) * 4;
        d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = al;
      }
    }
    x.putImageData(img, 0, 0);
    return { cv, above, w: cw * R, h: ch * R };
  }

  function create(o) {
    const W = o.width, H = o.height, hz = o.horizonY;
    const fx = { W, H, hz, cur: o.weather || 'clear', prev: null, mix: 1, mixMs: 0, t: 0, last: null,
      reduced: !!o.reducedMotion, thin: o.thin ? 0.5 : 1, banks: {}, bands: null, drawn: 0, view: null, px: 1,
      water: !!o.water, imp: [], hitP: 0, rainK: 0 };   // water: the sea (rings, not splashes)
    const depth = y => (y - hz) / Math.max(1, H - hz);

    function banksFor(w) {
      const L = LOOKS[w] && LOOKS[w].banks;
      if (!L || typeof document === 'undefined') return null;
      if (!fx.banks[w]) fx.banks[w] = BANK_ROWS.map((b, i) => Object.assign({ y: hz + b.t * (H - hz) }, bakeBank(W, b.h * (H - hz) / 725, L.rgb, b.a * L.k, i * 7 + 3)));
      return fx.banks[w];
    }
    banksFor(fx.cur);

    /** The weather now, at once. */
    fx.setWeather = w => { fx.cur = w || 'clear'; fx.prev = null; fx.mix = 1; banksFor(fx.cur); };
    /** The weather turning to w over ms (the omen's turn); at once under reduced motion. */
    fx.turnTo = (w, ms) => {
      w = w || 'clear';
      if (w === fx.cur) return;
      if (fx.reduced || !ms) { fx.setWeather(w); return; }
      fx.prev = fx.cur; fx.cur = w; fx.mix = 0; fx.mixMs = ms; banksFor(w);
    };
    /** Advance the clock to now (performance.now ms); a step at most 50 ms, so a hidden tab never jumps. */
    fx.tick = now => {
      const dt = fx.last != null ? Math.min(50, Math.max(0, now - fx.last)) : 0;
      fx.last = now;
      if (!fx.reduced) fx.t += dt / 1000;
      if (fx.mix < 1) fx.mix = Math.min(1, fx.mix + dt / Math.max(1, fx.mixMs));
    };

    // This frame's drops, into the bands by landing row (and the near layer: those landing past the
    // field's bottom), each band's grouped by look so a look is one path. view: the camera's rect in
    // field px ({ x0, y0, w, h, z }) or the whole field.
    // A drop's landing: its last one was at its row, at its last cycle's x, p·P seconds ago (the formula
    // that drops it): SPLASH_S after, a splash there (fx.imp: x, y, age 0..1, depth). Only on the
    // field's own grid (px 1: not over the camp).
    function lay(view) {
      fx.imp.length = 0;
      fx.hitP = 0; fx.rainK = 0;
      const bands = [];
      for (let b = 0; b <= BANDS; b++) bands.push({ y: b < BANDS ? hz + (b + 1) / BANDS * (H - hz) : Infinity, groups: [], banks: [] });
      const into = (band, L) => {
        let g = band.groups.find(q => q.L === L);
        if (!g) band.groups.push(g = { L, d: [] });
        return g.d;
      };
      const put = (w, share) => {
        const L = LOOKS[w];
        if (!L || share <= 0) return;
        const bk = banksFor(w);
        if (bk) bk.forEach(b => { if (b.y - b.above <= view.y0 + view.h && b.y - b.above + b.h >= view.y0) bands[Math.min(BANDS - 1, Math.max(0, Math.floor(depth(b.y) * BANDS)))].banks.push({ b, share }); });
        if (!L.kind) return;
        const landings = L.kind === 'drop' && fx.px === 1;
        if (L.hit) { fx.hitP += L.hit * share; fx.rainK += (L.rings || 1) * share; }
        const yA = Math.max(hz, view.y0), yB = view.y0 + view.h * 1.06;
        const n = Math.round(L.density * fx.thin * share * view.w * (yB - view.y0) / 9000);
        const gust = L.gust ? 1 + L.gust * Math.sin(fx.t * 0.7) : 1;
        for (let i = 0; i < n; i++) {
          const yl = yA + h01(i, 7) * (yB - yA), t = depth(yl), s = 0.45 + 0.55 * Math.min(1.3, t);
          let x, y, len = 0, size = 1, look = L;
          if (L.kind === 'grain') {                     // sand: streaming low, each grain its own pace
            const r1 = h01(i, 1), r2 = h01(i, 9), r3 = h01(i, 13);
            const pace = 0.55 + 0.9 * r2;
            y = yl - (4 + r3 * 36) * s + Math.sin(fx.t * (2 + r2 * 3) + i) * 5 * s;
            x = view.x0 + (1 - ((r1 + fx.t * L.fall * s * pace / view.w) % 1)) * view.w * 1.1 - view.w * 0.05;
            len = (r3 < 0.35 ? 1 : 2 + r1 * 12) * s;    // a third dots, the rest dashes of all lengths
            size = r2 < 0.25 ? 2 : 1;
            if (L.alt && h01(i, 21) > 0.6) look = L.alt;
          } else {
            const F = yl - view.y0 + 40, P = F / (L.fall * s * (0.85 + 0.3 * h01(i, 17))), ph = fx.t / P + h01(i, 3), cyc = Math.floor(ph), p = ph - cyc;
            const xl = view.x0 + h01(i, cyc + 11) * view.w * 1.2 - view.w * 0.1;
            y = yl - F * (1 - p);
            x = xl + L.slant * gust * F * (1 - p);
            if (landings && t <= 1 && p * P < SPLASH_S) fx.imp.push(view.x0 + h01(i, cyc + 10) * view.w * 1.2 - view.w * 0.1, yl, p * P / SPLASH_S, t);
            if (L.kind === 'drop') len = L.len * s * (0.75 + 0.5 * h01(i, 19));
            else { size = t < 0.35 ? 1 : t < 0.8 ? 2 : 3; x += Math.sin(fx.t * 2 + i) * (L.sway || 0) * s; }
          }
          const band = t > 1 ? BANDS : Math.min(BANDS - 1, Math.floor(t * BANDS));
          into(bands[band], look).push(x, y, len, size, s);
        }
      };
      if (fx.prev && fx.mix < 1) put(fx.prev, 1 - fx.mix);
      put(fx.cur, fx.mix);
      return bands;
    }

    // A band: its banks, then one path per look. On the field (px 1) a drop is a 1-px line; over the
    // camp (px > 1) it is stepped in whole camp pixels, and flakes and grains are camp pixels.
    const _cells = new Set();
    function drawBand(ctx, band) {
      const px = fx.px, near = band.y === Infinity, camp = px > 1;
      if (band.banks.length) {
        const sm = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = true;           // the unit pass turns it off; a bank is baked at half size
        band.banks.forEach(({ b, share }) => {
          const dx = -120 + Math.sin(fx.t * 0.05 + b.y) * 60;
          ctx.globalAlpha = share;
          ctx.drawImage(b.cv, dx, b.y - b.above, b.w, b.h);
        });
        ctx.globalAlpha = 1;
        ctx.imageSmoothingEnabled = sm;
      }
      band.groups.forEach(({ L, d }) => {
        if (!d.length) return;
        const alpha = L.a * (0.55 + 0.45 * Math.min(1, d[4])) * (near ? 0.75 : 1);
        const col = 'rgba(' + L.rgb + ',' + alpha.toFixed(3) + ')';
        // (among the men drawn by the graphics chip in one go, battle-rts-2d-quads.js: each drop a stroke of its list, each
        // flake and grain a rectangle; a path would have it lay down what it holds at every depth)
        if (ctx.line && !camp) {
          ctx.fillStyle = col;
          for (let k = 0; k < d.length; k += 5) {
            const x = d[k], y = d[k + 1], len = d[k + 2], sz = d[k + 3];
            if (L.kind === 'drop') { const l = len * (near ? 1.8 : 1); ctx.line(x + L.slant * l, y - l, x, y, near ? 2 : 1); }
            else if (L.kind === 'grain') ctx.fillRect(x, y, Math.max(1, len), sz);
            else ctx.fillRect(x, y, sz, sz);
          }
          return;
        }
        // (over the camp all of it lies on the camp's own px: each px of it filled once, by itself. As one path the browser
        // was slow enough at it to hold a phone's deck in a storm to 50 frames a second)
        if (camp) {
          ctx.fillStyle = col; _cells.clear();
          const row = (x, y, n) => {
            const i = Math.round(x / px), j = Math.round(y / px);
            for (let q = i; q < i + n; q++) { const c = (j + 4096) * 16384 + q + 4096; if (!_cells.has(c)) { _cells.add(c); ctx.fillRect(q * px, j * px, px, px); } }
          };
          for (let k = 0; k < d.length; k += 5) {
            const x = d[k], y = d[k + 1], len = d[k + 2], sz = d[k + 3];
            if (L.kind === 'drop') for (let j = Math.max(2, Math.round(len / px)); j > 0; j--) row(x + L.slant * j * px, y - j * px, 1);
            else if (L.kind === 'grain') row(x, y, Math.max(1, Math.round(len / px)));
            else { const q = Math.max(1, sz - 1); for (let j = 0; j < q; j++) row(x, Math.round(y / px) * px + j * px, q); }
          }
          return;
        }
        ctx.beginPath();
        if (L.kind === 'drop') {
          ctx.strokeStyle = col;
          ctx.lineWidth = near ? 2 : 1;
          for (let k = 0; k < d.length; k += 5) {
            const x = d[k], y = d[k + 1], len = d[k + 2] * (near ? 1.8 : 1);
            ctx.moveTo(x + L.slant * len, y - len); ctx.lineTo(x, y);
          }
          ctx.stroke();
          return;
        }
        ctx.fillStyle = col;
        for (let k = 0; k < d.length; k += 5) {
          const x = d[k], y = d[k + 1], len = d[k + 2], sz = d[k + 3];
          if (L.kind === 'grain') ctx.rect(x, y, Math.max(1, len), sz); else ctx.rect(x, y, sz, sz);
        }
        ctx.fill();
      });
    }

    /** Start a frame: lay this frame's weather for the view (the camera's, or the field); px: the art
     *  pixel in field px it is drawn on (1 on the field, the camp's over the camp). */
    fx.frame = (cam, px) => {
      const z = cam ? cam.z : 1, w = W / z, h = H / z;
      const x0 = cam ? cam.cx - w / 2 : 0, y0 = cam ? Math.max(0, Math.min(H - h, cam.cy - h / 2)) : 0;
      fx.view = { x0, y0, w, h, z };
      fx.px = px || 1;
      fx.bands = lay(fx.view);
      fx.drawn = 0;
    };
    // A splash, on the art grid at its age u (0..1): the drop's hit, a crown, droplets flung out,
    // settling — its dots a px at depth, 2 px near; one px or nothing near the horizon.
    function crown(ctx, x, y, u, t) {
      if (t < 0.15) { if (u < 0.5) ctx.rect(x, y - 1, 1, 1); return; }
      const d = t < 0.55 ? 1 : 2, f = Math.min(3, Math.floor(u * 4)), R = (i, j) => ctx.rect(x + i * d, y + j * d, d, d);
      if (f === 0) { R(0, -1); R(-1, 0); R(1, 0); }
      else if (f === 1) { R(-2, -1); R(2, -1); R(-1, -2); R(1, -2); }
      else if (f === 2) { R(-3, -2); R(3, -2); R(0, -3); }
      else { R(-3, -1); R(3, -1); }
    }
    // A ring spreading on water at its age u: a flat lens of px (the puddle's shape, flatter far off).
    function ring(ctx, x, y, u, t, size) {
      const rx = (1.2 + u * 4.5) * (0.4 + t) * (size || 1), ry = rx * (0.22 + 0.12 * t), n = rx < 2 ? 4 : 8;
      for (let k = 0; k < n; k++) {
        if (u > 0.65 && (k & 1)) continue;                               // breaking up as it fades
        const a = k / n * Math.PI * 2;
        ctx.rect(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry), 1, 1);
      }
    }
    /** On the ground, before the men (a man rises from his feet: a splash nearer than he is never under
     *  him): this frame's splashes (rings on the sea, o.water), and rings in the field's puddles
     *  (puddles: [{ x, y, rx, ry }], the bake's: II.scene.groundPuddles()). */
    fx.drawImpacts = (ctx, puddles) => {
      const im = fx.imp;
      if (!im.length && !(fx.rainK && puddles && puddles.length)) return;
      ctx.fillStyle = 'rgba(' + SPLASH_RGB + ',' + (fx.water ? 0.5 : 0.7) + ')';
      ctx.beginPath();
      for (let k = 0; k < im.length; k += 4) {
        const x = Math.round(im[k]), y = Math.round(im[k + 1]);
        if (fx.water) ring(ctx, x, y, im[k + 2], im[k + 3]); else crown(ctx, x, y, im[k + 2], im[k + 3]);
      }
      if (fx.rainK && puddles) {
        // each puddle a few rings at a time, on a clock of its own, at spots across it
        puddles.forEach((q, j) => {
          const slots = Math.max(1, Math.round(q.rx / 5 * fx.rainK));
          for (let k = 0; k < slots; k++) {
            const ph = fx.t / RING_S + h01(j, k), cyc = Math.floor(ph), u = (ph - cyc) * 1.6;
            if (u >= 1) continue;
            const a = h01(j * 7 + k, cyc) * Math.PI * 2, r = Math.sqrt(h01(j * 7 + k, cyc + 99)) * 0.6;
            ring(ctx, q.x + Math.cos(a) * q.rx * r, q.y + Math.sin(a) * q.ry * r, u, depth(q.y), 0.7);
          }
        });
      }
      ctx.fill();
    };
    /** In the units' pass, after a man (or a ship) is drawn: a raindrop striking him now and then — a
     *  pale spark on the helmet or the deck. id: his own; (x, y): where on him; spread: across how
     *  wide; size: the spark's px (the ship's art px). */
    fx.hit = (ctx, id, x, y, spread, size) => {
      if (!fx.hitP) return;
      const b = Math.floor(fx.t * 14);
      if (h01(id, b) >= fx.hitP) return;
      const sz = size || 1;
      ctx.fillStyle = 'rgba(' + SPLASH_RGB + ',0.85)';
      ctx.fillRect(Math.round(x + (h01(id, b + 5) - 0.5) * (spread || 6)), Math.round(y - h01(id, b + 9) * 2 * sz), sz, sz);
    };
    /** In the units' Y pass: draw the bands lying behind a man standing at row y. */
    fx.upTo = (ctx, y) => {
      if (!fx.bands) return;
      while (fx.drawn < BANDS && fx.bands[fx.drawn].y <= y) drawBand(ctx, fx.bands[fx.drawn++]);
    };
    /** After the units: the bands left, then the near layer. */
    const upTo = fx.upTo, frame = fx.frame;
    fx.finish = ctx => {
      if (!fx.bands) return;
      upTo(ctx, Infinity);
      drawBand(ctx, fx.bands[BANDS]);
      fx.bands = null;
    };
    /** All of it at once, over a scene with no men of the field's (the camp, the deck), on its art
     *  pixel px (field px). */
    const finish = fx.finish;
    fx.drawAll = (ctx, cam, px) => { frame(cam || null, px); finish(ctx); };
    /** Whether anything falls or lies (the caller can skip the frame's work). */
    fx.active = () => !!(LOOKS[fx.cur] || (fx.prev && fx.mix < 1 && LOOKS[fx.prev]));
    // Timed while measuring (measure, below); a frame's account closes as the next begins.
    ['frame', 'drawAll', 'drawImpacts', 'hit', 'upTo', 'finish'].forEach(k => { fx[k] = _timed(fx[k], k === 'frame' || k === 'drawAll'); });
    return fx;
  }

  // ── Measuring (battle-weather.md §10) ── II.weatherFx.measure(true) times every weather call and
  // prints one console line a second: the weather's ms a frame on average and at worst.
  // measure('off') draws no weather at all, for the A/B against the frame-time readout;
  // measure(false): back to normal. Off, a call costs one check.
  const _perf = { on: false, off: false, cur: 0, sum: 0, max: 0, n: 0, t0: 0 };
  function _timed(f, opens) {
    return function (a, b, c, d, e, g) {
      if (_perf.off) return;
      if (!_perf.on) return f(a, b, c, d, e, g);
      const t = performance.now();
      if (opens) {
        if (_perf.n || _perf.cur) { _perf.sum += _perf.cur; _perf.max = Math.max(_perf.max, _perf.cur); _perf.n++; }
        _perf.cur = 0;
        if (!_perf.t0) _perf.t0 = t;
        else if (t - _perf.t0 >= 1000 && _perf.n) {
          console.log('weather fx: ' + (_perf.sum / _perf.n).toFixed(2) + ' ms a frame, worst ' + _perf.max.toFixed(2) + ' (' + _perf.n + ' frames)');
          _perf.sum = _perf.max = _perf.n = 0; _perf.t0 = t;
        }
      }
      const r = f(a, b, c, d, e, g);
      _perf.cur += performance.now() - t;
      return r;
    };
  }
  function measure(v) {
    Object.assign(_perf, { on: v === true, off: v === 'off', cur: 0, sum: 0, max: 0, n: 0, t0: 0 });
    return v === 'off' ? 'weather fx: off' : v ? 'weather fx: measuring (one line a second)' : 'weather fx: normal';
  }

  II.weatherFx = Object.assign(II.weatherFx || {}, { create, LOOKS, measure });
})();

;
// js/battle-scene-shore.js
// ════════════════════════════════════════════════════════════════════════════
//  battle-scene-shore.js — the landing beach of a naval invasion (L6; battle-
//  graphics-v2 Phase 6), split out of battle-scene.js: the shore's geometry (shared
//  by the pixel ground's shore form, the spawn and the siege road), the painted
//  static beach for a scene without the pixel ground, the breaking waves, the
//  beached transports and their gangplanks, the men going back aboard after a
//  beaten landing, and the ships pushing off.
//  Attaches to II.scene: shoreGeom, drawShoreStatic, drawShore, navalShoreEdge,
//  shorePlanks, shoreWaterline, reembarkStep. A landing you hold has its sea on the
//  right (opts.shoreRight): the geometry stays the left's, drawn and answered mirrored.
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const _rand = (seed, n) => II.scene.rand(seed, n);   // battle-scene.js's hash

  // L6 shore geometry — shared by the baked static beach and the per-frame water/
  // boats so they stay aligned. Sea occupies the left with a diagonal waterline
  // receding to the horizon (beach perspective). Boats face the shore (right).
  function _shoreGeom(W, H, hz) {
    const seaMinX = Math.round(W * 0.055);  // waterline at the horizon (far)
    const seaMaxX = Math.round(W * 0.14);   // waterline at the bottom (near viewer)
    const beachW  = Math.max(16, Math.round(W * 0.06));   // sandy strip the troops land on
    const waterlineAt = y => {
      const t = Math.max(0, Math.min(1, (y - hz) / Math.max(1, H - hz)));
      return seaMinX + (seaMaxX - seaMinX) * t + Math.sin(y * 0.07) * (W * 0.005);
    };
    // The transports run up on the beach, one size for all (the troops' scale — depth
    // is haze, never figure scaling), scaled with the sea width so they fit at any
    // battle size (sandbox ~570px → fullscreen ~1450px): a whole art px.
    const shipPx = Math.max(1, Math.round(seaMaxX / 95 * 0.8));
    const boats = [
      { fy: 0.30, tier: 3, type: 'assault', sb: 0.0 },
      { fy: 0.55, tier: 2, type: 'missile', sb: 1.7 },
      { fy: 0.82, tier: 3, type: 'assault', sb: 3.1 },
    ];
    // Inland boundary of the water+beach — the "shore edge" everything on the
    // attacker side keeps clear of (units, siege road). Independent of H/hz.
    const inlandEdge = seaMaxX + beachW;
    return { seaMinX, seaMaxX, beachW, waterlineAt, boats, shipPx, inlandEdge };
  }

  // The x past which the attacker deploys / the siege road begins on a naval
  // invasion — the inland edge of the water + beach. Read by battle-spawn.js and
  // the siege works (battle-fort.js) so nothing lands or draws in the sea.
  function navalShoreEdge(width) {
    return _shoreGeom(Math.max(1, Math.floor(width || 1)), 100, 0).inlandEdge;
  }

  // Static shore baked into the cached backdrop: base water gradient + wet-sand
  // beach. Crests + boats animate per-frame in drawShore() so nothing is baked
  // that needs to move.
  function _drawShoreStatic(ctx, opts) {
    const W = opts.width, H = opts.height, hz = opts.horizonY;
    const g = _shoreGeom(W, H, hz);
    const SEA = ['#3a86a6', '#2b7c9e', '#247291', '#1e6788', '#195a79', '#14506b', '#0f435f'];
    for (let y = hz; y < H; y++) {
      const t = (y - hz) / Math.max(1, H - hz);
      ctx.fillStyle = SEA[Math.min(SEA.length - 1, Math.floor(t * SEA.length))];
      ctx.fillRect(0, y, g.waterlineAt(y), 1);
    }
    for (let y = hz; y < H; y++) {
      const wl = g.waterlineAt(y);
      const grad = ctx.createLinearGradient(wl, 0, wl + g.beachW, 0);
      grad.addColorStop(0,    'rgba(206,190,140,0.92)');  // wet sand at the waterline (opaque tan)
      grad.addColorStop(0.35, 'rgba(224,208,158,0.90)');  // dry beach sand (light beige)
      grad.addColorStop(0.7,  'rgba(214,198,148,0.62)');  // sand thinning inland
      grad.addColorStop(1,    'rgba(214,198,148,0)');      // blends into the grass
      ctx.fillStyle = grad;
      ctx.fillRect(wl, y, g.beachW, 1);
    }
  }

  // The breaking waves of a landing beach (Phase 6): a foam line that follows the
  // waterline's curve, baked once per size in two forms — a broken swell crest and a
  // band of white water with spray — and slid in toward the beach each frame.
  const _surfCache = new Map();
  function _surfFronts(W, H, hz) {
    const key = W + '|' + H + '|' + hz;
    let f = _surfCache.get(key);
    if (f) return f;
    const g = _shoreGeom(W, H, hz), w = Math.ceil(g.seaMaxX + 24), h = Math.max(1, H - hz);
    const mk = breaking => {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const c = cv.getContext('2d');
      for (let y = 0; y < h; y++) {
        const t = y / h, x = Math.round(g.waterlineAt(hz + y)), th = breaking ? 2 + Math.round(t * 3) : 1 + Math.round(t);
        const n = _rand(y, 7);
        if (!breaking) {
          if (n < 0.3) continue;                                       // a broken crest
          c.fillStyle = 'rgba(176,216,224,0.75)'; c.fillRect(x - th, y, th, 1);
          c.fillStyle = 'rgba(16,60,84,0.35)'; c.fillRect(x, y, 1, 1);   // its shadowed face
        } else {
          c.fillStyle = 'rgba(242,250,250,0.95)'; c.fillRect(x - th, y, th, 1);
          c.fillStyle = 'rgba(214,236,240,0.75)'; c.fillRect(x - th - 2 - Math.round(n * 3), y, 2 + Math.round(n * 3), 1);   // the foam behind it
          if (n > 0.8) { c.fillStyle = 'rgba(248,252,252,0.9)'; c.fillRect(x - th - Math.round(_rand(y, 9) * 5), y - 1, 1, 1); }   // spray
        }
      }
      return cv;
    };
    f = { swell: mk(false), brk: mk(true), reach: g.seaMinX * 0.8 };
    if (_surfCache.size >= 2) _surfCache.delete(_surfCache.keys().next().value);
    _surfCache.set(key, f);
    return f;
  }

  // The beached transports of a landing (Phase 6): each ship's place and art px and
  // its gangplank (foot on the sand, top on the foredeck), in logical px — shared by
  // drawShore and the men going back aboard (reembarkStep, battle-render.js).
  const _shoreCache = new Map();
  function _shoreFor(opts) {
    const W = Math.max(1, Math.floor(opts.width || 1)), H = Math.max(1, Math.floor(opts.height || 1));
    const hz = Math.max(1, Math.floor(opts.horizonY || H * 0.29)), navy = opts.navy || 'rome';
    const key = [W, H, hz, navy].join('|');
    let sh = _shoreCache.get(key);
    if (sh) return sh;
    const g = _shoreGeom(W, H, hz), NV = window.NAVAL;
    const ships = [];
    if (NV && NV.hullFor && NV.kitFor) {
      const kit = NV.kitFor(navy), Hk = NV.hullFor(kit), px = g.shipPx, bow = Hk.refl[0] + Hk.refl[2];
      g.boats.forEach(b => {
        const y = Math.round((hz + (H - hz) * b.fy) / px) * px;
        const wl = g.waterlineAt(y);
        const x = Math.round((wl + g.beachW * 0.3 - bow * px) / px) * px;
        const tip = x + (bow + 8) * px;
        ships.push({ b, kit, Hk, px, bow, x, y, wl, stern: x + Hk.refl[0] * px, tip,
          top: { x: x + (bow - 4) * px, y: y + Hk.deck * px }, foot: { x: tip + 6 * px, y: y + 3 * px } });
      });
    }
    sh = { g, W, H, hz, ships };
    if (_shoreCache.size >= 4) _shoreCache.delete(_shoreCache.keys().next().value);
    _shoreCache.set(key, sh);
    return sh;
  }
  /** The beached transports' gangplanks: [{ foot: {x, y}, top: {x, y} }] (logical px). */
  function shorePlanks(opts) {
    const sh = _shoreFor(opts);
    return opts.shoreRight ? sh.ships.map(s => ({ foot: { x: sh.W - s.foot.x, y: s.foot.y }, top: { x: sh.W - s.top.x, y: s.top.y } })) : sh.ships;
  }
  /** The landing beach's waterline x at a row. */
  function shoreWaterline(opts, y) {
    const sh = _shoreFor(opts), x = sh.g.waterlineAt(y);
    return opts.shoreRight ? sh.W - x : x;
  }
  /** A beaten landing goes back to its ships (after the result — the flight is visual):
   *  the man makes for the nearest gangplank, climbs it and is gone aboard
   *  (u._aboard). One already out in the water when the battle ends is picked up. */
  function reembarkStep(u, opts) {
    if (!opts.shoreRight) { _reembark(u, opts); return; }
    const W = _shoreFor(opts).W;
    u.x = W - u.x;
    _reembark(u, opts);
    u.x = W - u.x;
  }
  function _reembark(u, opts) {
    if (u._aboard) return;
    const sh = _shoreFor(opts), P = sh.ships;
    if (!P.length) { u.x -= 4.4; return; }
    if (u._plank == null) {
      if (u.x < sh.g.waterlineAt(u.y) - 20) { u._aboard = true; return; }
      let best = 0;
      for (let i = 1; i < P.length; i++) if (Math.abs(P[i].foot.y - u.y) < Math.abs(P[best].foot.y - u.y)) best = i;
      u._plank = best;
      u._queue = (Math.abs(Math.round(u.y)) % 5 - 2) * 2;  // the crowd at the plank's foot
    }
    const p = P[u._plank];
    if (u._climb == null) {
      const dx = p.foot.x - u.x, dy = p.foot.y + u._queue - u.y, d = Math.hypot(dx, dy);
      if (d <= 4.4) u._climb = 0;                         // within a stride: onto the plank
      else { const v = Math.min(d, 4.4); u.x += dx / d * v; u.y += dy / d * v; }
    } else {
      u._climb = Math.min(1, u._climb + 0.07);
      u.x = p.foot.x + (p.top.x - p.foot.x) * u._climb;
      u.y = p.foot.y + (p.top.y - p.foot.y) * u._climb;
      if (u._climb >= 1) u._aboard = true;
    }
  }

  // Per-frame animated shore (L6 I3) — drawn each frame from battle.js draw()
  // after the backdrop, guarded by window._battleNavalInvasion: the waves rolling in
  // and breaking, then the transports. Driven by window._battleFrame. `depart` (sim
  // ticks since a beaten landing's last man went aboard; 0 = still beached): the
  // planks come up and the ships back off the sand, stern first, and pull out to sea.
  function drawShore(ctx, opts, depart) {
    if (!ctx || !opts) return;
    if (!opts.shoreRight) { _drawShore(ctx, opts, depart); return; }
    ctx.save();
    ctx.translate(Math.max(1, Math.floor(opts.width || (ctx.canvas && ctx.canvas.width) || 1)), 0);
    ctx.scale(-1, 1);
    _drawShore(ctx, opts, depart);
    ctx.restore();
  }
  function _drawShore(ctx, opts, depart) {
    const W = Math.max(1, Math.floor(opts.width || (ctx.canvas && ctx.canvas.width) || 1));
    const H = Math.max(1, Math.floor(opts.height || (ctx.canvas && ctx.canvas.height) || 1));
    const hz = Math.max(1, Math.floor(opts.horizonY || H * 0.29));
    const frame = (typeof window !== 'undefined' && window._battleFrame) || 0;
    const g = _shoreGeom(W, H, hz);
    // Three waves at a time: each rolls in from offshore as a swell crest, breaks into
    // white water near the beach, runs up the wet sand as swash and drains away.
    if (typeof document !== 'undefined') {
      const S = _surfFronts(W, H, hz), P = 240;
      const smooth = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      for (let k = 0; k < 3; k++) {
        const ph = ((frame + k * P / 3) % P) / P;
        let off, a, img;
        if (ph < 0.72) {
          const u = ph / 0.72;
          off = -(1 - u * u) * S.reach;
          img = u < 0.7 ? S.swell : S.brk;
          a = u < 0.7 ? 0.25 + u * 0.75 : 1;
        } else {
          const u = (ph - 0.72) / 0.28;
          off = Math.sin(u * Math.PI) * 7;
          img = S.brk;
          a = 1 - u;
        }
        ctx.globalAlpha = a;
        ctx.drawImage(img, Math.round(off), hz);
      }
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = smooth;
    }
    // The transports: the landing navy's own ships (battle-graphics-v2 Phase 6 — its
    // hull family and colours by the attacker's faction identity, opts.navy) run up
    // bow-first on the beach: the bow and ram on the wet sand under a dark wet shadow,
    // the stern in the shallows with the surf lapping at it, oars shipped, sail furled,
    // and a gangplank from the foredeck to the sand with marines coming down it. After
    // a beaten landing has gone back aboard, they push off: stern first off the sand,
    // then rowing out.
    const NV = (typeof window !== 'undefined' && window.NAVAL) ? window.NAVAL : null;
    if (NV && typeof NV.ship === 'function') {
      const ships = _shoreFor({ width: W, height: H, horizonY: hz, navy: opts.navy }).ships;
      const go = depart > 0 ? Math.min(1, depart / 320) : 0, e = go * go * (3 - 2 * go);
      ships.forEach(t => {
        const px = t.px, kit = t.kit, s = t.b;
        const x = Math.round((t.x - e * (t.tip - t.wl + 90 * px)) / px) * px;
        const tip = x + (t.tip - t.x), stern = x + (t.stern - t.x);
        const afloat = tip < t.wl;
        if (!afloat) {
          ctx.fillStyle = 'rgba(46,34,20,0.35)';                                       // wet shadow on the sand
          ctx.fillRect(Math.round(t.wl / px) * px, t.y + 2 * px, Math.max(0, tip - Math.round(t.wl / px) * px), 2 * px);
        }
        ctx.save();
        try { NV.ship(ctx, x, t.y, px, true, kit, { type: s.type, tier: s.tier, frame: frame, sb: s.sb, beached: !afloat, bob: afloat ? 1.2 : 0, crewFrac: 0.5 }); }
        catch (e2) { /* ship art optional — never break the frame */ }
        ctx.restore();
        ctx.fillStyle = 'rgba(232,242,244,0.6)';                                       // surf at the stern / along a hull afloat
        for (let fx = stern - 4 * px; fx < Math.min(t.wl - px, tip); fx += 2 * px) {
          if (Math.sin(frame * 0.12 + fx * 0.45 + s.sb) > -0.2) ctx.fillRect(fx, t.y + 3 * px, px * 2, px);
        }
        if (depart > 0 && go < 1) {                                                   // backing water: churn at the stern
          ctx.fillStyle = 'rgba(240,248,248,0.75)';
          for (let j = 0; j < 6; j++) ctx.fillRect(stern - (2 + _rand(j, frame >> 2) * 8) * px, t.y + (1 + Math.round(_rand(j + 7, frame >> 2) * 3)) * px, px * 2, px);
        }
        if (!depart && NV.fx) {                                                        // the gangplank, marines coming down
          NV.fx.plank(ctx, t.top.x, t.top.y, t.foot.x, t.foot.y, px);
          for (let i = 0; i < 2; i++) {
            const u = (frame * 0.006 + i / 2 + s.sb) % 1;
            NV.fx.boarder(ctx, t.top.x + (t.foot.x - t.top.x) * u, t.top.y + (t.foot.y - t.top.y) * u - 3 * px, px, kit, true);
          }
        }
      });
    }
  }

  window.II = window.II || {};
  II.scene = Object.assign(II.scene || {}, {
    shoreGeom: _shoreGeom,
    drawShoreStatic: _drawShoreStatic,
    drawShore,
    navalShoreEdge,
    shorePlanks,
    shoreWaterline,
    reembarkStep,
  });
})();

;
// js/battle-scene-ground.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-scene-ground.js — the battlefield's ground as pixel art (battle-graphics-v2
// Phase 5). The armies, the fort and the field are one picture: the ground they
// stand on, the near ridge at the horizon and a thin foreground strip are painted
// at art resolution (1 art px = 1 logical px) with the fort painter's toolkit
// (II.battleFortArt.kit); the sky, far hills and haze stay soft (battle-scene.js).
//
// Pure — plain pixel buffers, no DOM — so node can replay it. battle-scene.js bakes
// the rasters into its cached backdrop and foreground canvases.
//
// Depth: patches flatten and shrink toward the horizon and the colours haze into
// the sky's horizon tone (atmospheric perspective — never figure scaling).
// Placement is seeded from the scene seed; never _battleRng.
//
// Load order: after battle-scene.js and battle-fort-art.js (read at run time only).
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  // Five-step ramps per season, darkest first.
  const _SEASON = {
    Spring: {
      grass:  ['#2a4519', '#3a5f22', '#4c7a2c', '#649438', '#80ae48'],
      dry:    ['#3e4a20', '#52602a', '#687834', '#808e40', '#9aa64e'],
      bush:   ['#1c3212', '#28461a', '#365c22', '#4a742c', '#62903a'],
      flowers: ['#f2ecd6', '#f0d050', '#c060a0', '#e07040'],
    },
    Summer: {
      grass:  ['#3a3e1e', '#505628', '#686e32', '#84863e', '#a29e4e'],
      dry:    ['#58502a', '#726636', '#8e7e44', '#aa9654', '#c2ac66'],
      bush:   ['#262e14', '#34401a', '#465422', '#5a6a2a', '#728234'],
      flowers: ['#e8dcb0', '#d8b040'],
    },
    Autumn: {
      grass:  ['#3e3418', '#56461e', '#725c26', '#8e7430', '#aa8c3e'],
      dry:    ['#4a3418', '#66461e', '#865c26', '#a47430', '#bc8a3e'],
      bush:   ['#3a2410', '#5a3214', '#7a4418', '#9c5a20', '#b8742c'],
      flowers: ['#c4521c', '#e08a2a'],
    },
    Winter: {
      grass:  ['#384030', '#4c5640', '#626c54', '#7a826a', '#949a82'],
      dry:    ['#4a4436', '#5e5644', '#746a54', '#8a8066', '#a09678'],
      bush:   ['#2c2a24', '#3c3830', '#4e483e', '#625a4e', '#766e60'],
      flowers: [],
    },
  };
  // Desert and forest grounds (the forms 'desert' / 'forest').
  const _DESERT = {
    ground: ['#8a6c3c', '#a4844e', '#bc9c62', '#d0b276', '#e2c68c'],
    rock:   ['#5e4a30', '#76603e', '#8e7650', '#a68c62', '#bca276'],
    scrub:  ['#3a3018', '#544624', '#6e5c30', '#887240', '#a08850'],
  };
  const _FOREST = {
    Spring: { floor: ['#2c2a16', '#3e3a1e', '#524c28', '#686034', '#807642'], litter: ['#24341a', '#304622', '#3e5a2a', '#4e6e34', '#628440'] },
    Summer: { floor: ['#302c16', '#443e1e', '#5a5228', '#706634', '#887c42'], litter: ['#28341a', '#344422', '#42562a', '#526a34', '#668040'] },
    Autumn: { floor: ['#2e2412', '#463418', '#5e4620', '#7a5a28', '#946e34'], litter: ['#5a2a10', '#7a3a14', '#9c5018', '#bc6a20', '#d08a2c'] },
    Winter: { floor: ['#2e3428', '#3e4636', '#525a48', '#68705c', '#7e8670'], litter: ['#3a3226', '#4c4232', '#605440', '#74684e', '#887c5e'] },
  };
  const _FOREST_LEAF = ['#142410', '#1e3416', '#2a4620', '#385a28', '#4a7034'];
  // Tree canopies: deeper and bluer than any ground ramp, with a bright sunlit top.
  const _CANOPY = {
    green:  ['#0a1810', '#11281a', '#1a3c24', '#285830', '#3c7a3a', '#5e9a44'],
    autumn: ['#2a1206', '#4a1e0a', '#73300e', '#a04a14', '#c86e1e', '#e09a34'],
  };
  const _EARTH = ['#33281a', '#4a3a26', '#605034', '#776642', '#8f7e54'];
  const _STONE = ['#45423c', '#5f5b53', '#7b766b', '#999284', '#b6ae9e'];
  const _WATER = ['#2c3e48', '#3e5866', '#587684', '#86a4ae'];
  const _ICE   = ['#7e929c', '#9eb0b8', '#bccbd2', '#dbe5ea'];
  const _SNOW  = ['#9eabb4', '#bcc8d0', '#d8e2e8', '#eef3f6', '#fbfdfe'];
  const _SEA   = ['#0f435f', '#195a79', '#247291', '#2b7c9e', '#3a86a6'];
  const _SAND  = ['#7e6a44', '#9a8458', '#b49e6e', '#cab486', '#dccaa0'];
  // The landing beach (Phase 6): the shallows, the tide's wrack, marram on the dunes,
  // the drawn-up skiffs.
  const _SHALLOW = ['#2a8496', '#3a98a2', '#52aeac', '#6cc0b4', '#8cd0c0'];
  const _WRACK   = ['#2e2a1a', '#463e24', '#5e5432', '#7a6a44'];
  const _MARRAM  = ['#6e7040', '#8e8e52', '#aca766', '#c4bc7c'];
  const _SKIFF   = ['#2a1a10', '#5a3c22', '#80603a', '#a8844e', '#c8a468'];

  // '#rrggbb' or 'rgba(r,g,b,a)' / 'rgb(...)' → [r, g, b] (alpha ignored).
  function _rgbOf(css) {
    if (!css) return [176, 186, 170];
    if (css[0] === '#') { const n = parseInt(css.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
    const m = css.match(/[\d.]+/g) || [];
    return [+m[0] || 0, +m[1] || 0, +m[2] || 0];
  }
  // Packed RGBA mixed toward an [r, g, b] by f (0..1).
  function _mix(c, rgb, f) {
    const r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255;
    return (0xff000000 | (Math.round(b + (rgb[2] - b) * f) << 16) | (Math.round(g + (rgb[1] - g) * f) << 8) | Math.round(r + (rgb[0] - r) * f)) >>> 0;
  }
  // Packed RGBA with its colour deepened (sat > 1) or greyed (sat < 1) about its own lightness,
  // then darkened or lightened by mul: wet ground is darker and deeper, dewy grass greyer.
  function _grade(c, sat, mul) {
    const r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255, l = r * 0.3 + g * 0.59 + b * 0.11;
    const f = v => Math.max(0, Math.min(255, Math.round((l + (v - l) * sat) * mul)));
    return (0xff000000 | (f(b) << 16) | (f(g) << 8) | f(r)) >>> 0;
  }

  /**
   * The ground for a scene. o = { width, height, horizonY, fieldTop, fieldBottom, seed,
   * season, viewScale (the camera's height: only the near ridge flattens as it rises — the
   * field's pieces keep the figures' scale), hazeColor (the sky's horizon colour), form, shore, keepOut
   * ([{ x0, y0, x1, y1 }] — the fort and its siege approach: no track or set piece
   * there) }. The seed varies the field: whether it has a track and its course, and
   * the set pieces it carries (copses, hedgerows, a brook, ruins, a farmstead, crops,
   * rock fields; an oasis in the desert; clearings, fallen logs, stumps in a forest).
   * form (from the battle's combat terrain): 'meadow' (plain), 'hill' (the field rises
   * toward the defender, on the right: slope light, terraces, rock, a crest at the
   * horizon), 'river' (a river from the horizon down the middle of the field, with a
   * shallow ford where the armies meet; ice where frozen), 'shore' (a naval landing: the
   * sea and beach on the left — shore = { waterlineAt(y), beachW } from battle-scene.js).
   * cover (campaign-terrain.md §6), the ground any form is laid in: 'grass' (the season's
   * sward), 'sand' (wind-rippled sand, rocky pans, scrub, dunes at the horizon), 'scrub'
   * (an arid hill's dry grass, stony patches and scrub), 'forest' (leaf litter and moss,
   * ferns, trees standing in the far field, a tree line — on a hill, along its crest).
   * The forms 'desert' and 'forest' with no cover are flat sand and flat forest floor.
   * frozen: the river ice (the map shows it frozen); none given, any winter's.
   * rowFrom: the first row the caller shows (the storm's field before its wall, siege-scene.js) — the
   * meadow, its grass and its haze are painted from there down only (each row its own, so those below
   * come out as ever); none given, all of it.
   * only: 'standing' — nothing but the tall pieces (a 3D battle's bushes and rocks, all it takes of this: battle-rts-view.js):
   * where each stands and how it looks never read the ground painted, so they come out the same, at a hundredth of the work.
   * under: the camp before the battle lies over it (battle.js), and takes the sky's foot and the ground's mean colour: below
   * the horizon's first rows one row in eight painted, the rest its copies, and what stands only in the field's far quarter
   * (none nearer reaches over the horizon).
   * look: the day's weather on the ground (WEATHER_LOOKS, battle-weather.md §7b) — wet, puddles,
   * water, haze + hazeRgb, dew, parch, drift; its fresh snow comes in as snow. It only recolours and
   * adds flat things (puddles, ruts brimming): every tree, rock and set piece stands where it does
   * under a clear sky, so two weathers' bakes of one field lie over each other exactly.
   * Returns { ground (raster from the ridge top down to the bottom; transparent
   * above the ridge line), fore (raster: the thin foreground strip, drawn over the
   * units), puddles ([{ x, y, rx, ry }]: the open water lying, where the rain rings) }.
   * groundSteps is the same painter in steps (a generator: it pauses every few rows), so a
   * second bake can run in the browser's idle time without a hitch (battle-scene.js prebake).
   */
  // A river's centre and half-width at a row (battle-scene.js waterOf reads it for the men who wade).
  function _river(W, H, hz, seed) {
    const vn = II.battleFortArt.kit.vn, depth = y => Math.max(0, Math.min(1, (y - hz) / Math.max(1, H - hz)));
    return {
      cx: y => W * 0.5 + Math.sin((y - hz) * 0.011 + seed * 0.37) * W * 0.045 * (0.3 + depth(y)),
      hw: y => (7 + depth(y) * 50) * (0.82 + vn(0, y, 23, seed + 69) * 0.36),
    };
  }

  function buildGround(o) {
    const it = groundSteps(o);
    let r = it.next();
    while (!r.done) r = it.next();
    return r.value;
  }
  function* groundSteps(o) {
    const K = II.battleFortArt.kit;
    const { tone, h2, vn, put, rand } = K;
    const R = list => list.map(K.hex);
    const S = _SEASON[o.season] || _SEASON.Summer;
    // The cover (campaign-terrain.md §6) — sand, an arid hill's dry scrub, the forest floor, or grass
    // by season — and, below, the shape (form): meadow (flat), hill, river, shore. The old forms
    // 'desert' and 'forest' are flat ground in that cover.
    const form0 = o.form || 'meadow';
    const cover = o.cover || (form0 === 'desert' ? 'sand' : form0 === 'forest' ? 'forest' : 'grass');
    const desert = cover === 'sand', scrub = cover === 'scrub', arid = desert || scrub, forest = cover === 'forest';
    let grass = R(S.grass), dry = R(S.dry), bush = R(S.bush), flowers = R(S.flowers);
    if (desert) { grass = R(_DESERT.ground); dry = R(_DESERT.rock).slice(1).concat(R(_DESERT.ground).slice(1, 2)); bush = R(_DESERT.scrub); flowers = []; }
    else if (scrub) { grass = R(_SEASON.Summer.dry); dry = R(_DESERT.rock); bush = R(_DESERT.scrub); flowers = []; }
    else if (forest) {
      const F = _FOREST[o.season] || _FOREST.Summer;
      grass = R(F.floor); dry = R(F.litter);
      if (o.season !== 'Autumn' && o.season !== 'Winter') bush = R(_FOREST_LEAF);
    }
    const earth = R(_EARTH), stone = R(_STONE), water = R(_WATER), ice = R(_ICE), snowR = R(_SNOW), fern = R(_FOREST_LEAF);
    const winter = o.season === 'Winter' && !arid, spring = o.season === 'Spring', autumn = o.season === 'Autumn';
    // A river lies frozen where the map shows it frozen (o.frozen); with none given, in any winter.
    const frozen = o.frozen == null ? winter : !!o.frozen && !arid;
    // The snow lying on the field (battle-weather.md §7c): o.snow 0..1 — the map's on the tile, or the
    // day's falling snow's; none given, a winter's full cover. A winter without it is bare, not white.
    const snowK = arid ? 0 : o.snow != null ? Math.max(0, Math.min(1, o.snow)) : (winter ? 1 : 0), snowy = snowK > 0.05;
    const W = Math.max(1, Math.round(o.width)), H = Math.max(1, Math.round(o.height));
    const hz = Math.round(o.horizonY), vs = o.viewScale || 1, rowFrom = Math.max(hz, Math.round(o.rowFrom || 0));
    const seed = (o.seed >>> 0) || 1;
    // The day's weather on the ground (look, above).
    const L = o.look || {}, wetK = L.wet || 0, waterK = L.water || 0, dewK = L.dew || 0, parchK = L.parch || 0;
    const driftK = L.drift || 0, hazeK = L.haze || 0;
    // The haze: the sky's horizon colour, turned toward the weather's (rain's grey, fog's white, the
    // sandstorm's ochre), and reaching further into the field the thicker the weather.
    const haze = L.hazeRgb ? _rgbOf(o.hazeColor).map((v, i) => Math.round(v + (L.hazeRgb[i] - v) * Math.min(1, 0.4 + hazeK))) : _rgbOf(o.hazeColor);
    const form = form0 === 'desert' || form0 === 'forest' ? 'meadow' : form0;
    const hill = form === 'hill', river = form === 'river', shore = form === 'shore' && o.shore;
    const ridgeMax = Math.round(((hill ? 34 : 0) + (forest ? 34 : hill ? 20 : 22)) * vs) + 2;   // a wooded hill: its tree line on the rise
    const bare = o.only === 'standing';
    const g = bare ? K.raster(0, hz - ridgeMax, 1, hz - ridgeMax + 1) : K.raster(0, hz - ridgeMax, W, H);   // (bare: no picture)
    const farY = hz + (H - hz) * 0.25;
    const made = y => !o.under || y < hz + 12 || (y - hz - 12) % 8 === 0;
    const depth = y => Math.max(0, Math.min(1, (y - hz) / Math.max(1, H - hz)));   // 0 horizon … 1 bottom
    const hazeAt = t => Math.pow(1 - t, 2.2 / (1 + hazeK * 1.4)) * (0.62 + hazeK * 0.3);
    const hazeFar = f => f + (1 - f) * hazeK * 0.6;                    // the ridge's and far trees' own haze
    const snowAt = (x, y, cover) => snowy && (vn(x / 1.6, y, 10, seed + 41) * 0.8 + h2(x >> 1, y >> 1, 42) * 0.2 < cover * snowK);
    const sea = R(_SEA), sand = R(_SAND), shallow = R(_SHALLOW), wrack = R(_WRACK), marram = R(_MARRAM), skiff = R(_SKIFF);
    const shell = K.hex('#efe8da');

    // Hill: an elevation (for shading only — the field the armies use is flat in the
    // sim) rising toward the defender's side.
    const rise = x => { const u = Math.max(0, Math.min(1, (x / W - 0.3) / 0.6)); return u * u * (3 - 2 * u); };
    const elev = (x, y) => rise(x) * 64 + vn(x, y, 70, seed + 61) * 10;
    // River: its centre and half-width at a row (wider toward the viewer). It is a ford its
    // whole length — shallows the armies cross anywhere, as the sim lets them (the user,
    // 2026-10-28).
    const { cx: rcx, hw: rhw } = _river(W, H, hz, seed);
    const inRiver = (x, y, pad) => river && Math.abs(x - rcx(y)) < rhw(y) + (pad || 0);
    // Rain raises it over its banks and browns it — painted so; what stands is placed by its banks.
    const rhwWet = y => rhw(y) * (1 + 0.22 * waterK);
    const waterR = waterK ? water.map(c => _mix(c, [104, 88, 60], 0.45 * waterK)) : water;
    const inFlood = (x, y) => river && Math.abs(x - rcx(y)) < rhwWet(y) + 3;
    // Shore: the sea and the beach on the attacker's side.
    const wl = y => shore ? o.shore.waterlineAt(y) : -1;
    const onShore = (x, y, pad) => shore && x < wl(y) + o.shore.beachW * (pad == null ? 1 : pad);
    const blocked = (x, y) => (o.keepOut || []).some(k => x >= k.x0 && x < k.x1 && y >= k.y0 && y < k.y1);
    // Texture and small dressing only keep off the water; the track and the set
    // pieces keep off the fort too (a keep-out edge in the grass would show).
    const wet = (x, y) => inRiver(x, y, 3) || onShore(x, y, 0.8);
    const clear = (x, y) => !wet(x, y) && !blocked(x, y);

    // The field's own character, from its seed: lusher or more parched, and broad
    // tonal regions (old enclosures, grazed and ungrazed ground).
    const charRnd = rand(seed ^ 0x5a17);
    // (heat wears more of it dry; a sandstorm drifts sand over a desert's rocky pans)
    const dryBias = (charRnd() - 0.5) * 0.16 + parchK * 0.14 - (desert ? driftK * 0.2 : 0);

    // ── 1) The meadow ─────────────────────────────────────────────────────────
    // Two noise fields in foreshortened coordinates (patches flatten toward the
    // horizon): broad sward patches, and dry / worn patches over them.
    const erow = hill ? new Float32Array(W) : null;                   // a row's elevation
    const nP1 = K.vnField(1, seed + 3), nP2 = K.vnField(1, seed + 4), nW1 = K.vnField(1, seed + 5), nW2 = K.vnField(1, seed + 6), nR = K.vnField(1, seed + 91), nD = K.vnField(1, seed + 41);
    for (let y = bare ? H : rowFrom; y < H; y++) {
      if (!made(y)) { const i = (y - g.y0) * W; g.px.copyWithin(i, i - W, i); continue; }
      const t = depth(y), sx = 10 + t * 34, sy = 3 + t * 16;
      const yy = (y - hz) / sy;
      nP1.row(yy); nP2.row(yy * 2.3); nW1.row(yy * 0.55); nW2.row(yy * 1.4 + 9); nR.row(yy * 0.16); nD.row(yy * 0.7);
      if (hill) for (let x = 0; x < W; x++) erow[x] = elev(x, y);
      for (let x = 0; x < W; x++) {
        const xx = x / sx;
        // Two octaves each — one alone shows its lattice as diagonal streaks.
        const patch = nP1.at(xx) * 0.65 + nP2.at(xx * 2.3 + 17) * 0.35 - 0.5;
        const worn = nW1.at(xx * 0.55 + 31) * 0.7 + nW2.at(xx * 1.4 + 5) * 0.3;
        const n = h2(x, y, seed + 7);
        let c;
        // Worn ground: a dithered band at its edge, never a hard outline. On a hill
        // the high ground is drier.
        const wornK = (worn - 0.66 + dryBias + (hill ? rise(x) * 0.18 : 0)) / 0.08;
        const region = (nR.at(xx * 0.16 + 50) - 0.5) * 1.3;
        if (wornK > 0 && K.dith(x, y, Math.min(1, wornK))) c = tone(dry, 2.1 + patch * 1.2 + (n - 0.5) * 0.4, x, y);
        else c = tone(grass, 2.2 + region + patch * 1.4 + (n > 0.93 ? -0.9 : n < 0.05 ? 0.7 : 0) - t * 0.25, x, y);
        // Snow lies in drifts in the same flattened space as the sward.
        const drift = snowy && nD.at(xx * 0.7 + 3) * 0.85 + n * 0.15 < 0.76 * snowK;
        if (drift) c = tone(snowR, 2.3 + patch * 0.8, x, y);
        else if (spring && n > 0.985 && t > 0.15) c = flowers[(x * 7 + y) % flowers.length];
        // Desert: wind ripples across the sand, a shadowed crest every few rows.
        if (desert) {
          const rip = Math.sin(yy * 5.5 + xx * 1.3 + patch * 4);
          if (rip > 0.55) c = K.scale(c, 0.87); else if (rip < -0.85) c = K.scale(c, 1.07);
        }
        // Hill: slopes rising east face the south-west sun — lighter as it steepens.
        if (hill) {
          const sl = (erow[Math.min(W - 1, x + 3)] - erow[Math.max(0, x - 3)]) / 6;
          c = K.scale(c, 0.9 + rise(x) * 0.16 + Math.min(0.26, Math.max(0, sl) * 1.3));
          // Terraces: where the ground crosses a contour, a broken dark step.
          if (x > 0 && Math.floor(erow[x] / 8) !== Math.floor(erow[x - 1] / 8) && K.dith(x, y, 0.55)) c = K.scale(c, 0.8 - wetK * 0.1);
        }
        // The day's weather on the land (§7b): wet ground darker and deeper with a glint here and there
        // (sand wet only in patches); fog's dew greying the grass; heat paling it; a sandstorm's sand
        // blown across a field in streaks along the wind.
        if (!drift) {
          if (wetK && (!desert || vn(xx * 0.8 + 7, yy * 0.8, 1, seed + 141) < 0.25 + wetK * 0.3)) {
            c = _grade(c, 1 + 0.35 * wetK, 1 - 0.28 * wetK);
            if (!desert && n > 0.9965 - wetK * 0.002) c = _mix(c, [214, 224, 230], 0.55);
          }
          if (dewK) c = _grade(c, 1 - 0.3 * dewK, 1.05);
          if (parchK && !desert) c = _grade(c, 1 - 0.12 * parchK, 1.05);
          if (driftK && !desert) {
            const st = vn(xx * 0.3 + 11, yy * 2.4, 1, seed + 145);
            if (st > 0.5 && K.dith(x, y, Math.min(1, (st - 0.5) * 2.6 * driftK))) c = tone(sand, 2.4 + patch, x, y);
          }
        }
        if (river) {
          const d = Math.abs(x - rcx(y)), hw = rhwWet(y);
          if (d < hw) {
            const e = d / hw;
            if (frozen) c = tone(ice, 1.6 + e * 1.4 + (n - 0.5) * 0.5, x, y);
            else {
              c = K.dith(x, y, 0.35 + e * 0.4 - waterK * 0.35) ? tone(sand, 1.4 + e, x, y) : tone(waterR, 2.0 + e * 0.8 - waterK * 0.6, x, y);
              if (n > 0.965) c = tone(stone, 2.6, x, y);                   // stones in the ford
            }
            // Ripples: short bright dashes across the current.
            if (!frozen && (x + y * 3) % 11 === 0 && h2(x >> 2, y, seed + 63) > 0.45) c = waterR[3];
          } else if (d < hw + 2 + t * 5) {
            c = tone(earth, 1.3 + (n - 0.5) * 0.6, x, y);                 // muddy bank
          }
        }
        if (shore) {
          const w0 = wl(y), bw = o.shore.beachW, k = (x - w0) / bw;
          if (x < w0) {
            // The sea deepens away from the beach under a slow swell; near it the sandy
            // bottom shows through turquoise shallows. (The breaking waves are live:
            // II.scene.drawShore.)
            const out = (w0 - x) / Math.max(1, w0);
            const swell = vn(x / (1.5 + t * 3), y / (1 + t * 2), 6, seed + 65) * 0.7 + vn(x * 0.5, y * 0.4, 13, seed + 66) * 0.3;
            c = tone(sea, 3.9 - out * 2.6 - t * 0.5 - wetK * 0.6 + (swell - 0.5) * 1.3, x, y);
            const sh = (w0 - x) / (5 + t * 26);
            if (sh < 1) c = tone(shallow, (1 - sh) * 2.6 + (swell - 0.5) * 0.8 + (n - 0.5) * 0.4, x, y);
          } else if (k < 0.22) {
            // wet sand, dark where the swash drains, a film of water at its edge
            c = tone(sand, 0.8 + k * 3 + (n - 0.5) * 0.5, x, y);
            if (k < 0.07 && K.dith(x, y, 0.4)) c = tone(shallow, 3, x, y);
          } else if (k < 1) {
            // dry sand in wind ripples, with pebbles and shells
            const xx = x / (6 + t * 10), yy = (y - hz) / (2 + t * 8);
            const rip = Math.sin(yy * 4 + xx * 0.8 + vn(xx, yy, 1, seed + 67) * 5);
            let sandC = n > 0.992 ? stone[3] : n < 0.006 ? shell
              : tone(sand, 2.8 + (n - 0.5) * 0.5 + (rip > 0.6 ? -0.7 : rip < -0.85 ? 0.4 : 0), x, y);
            if (wetK) sandC = _grade(sandC, 1.1, 1 - 0.2 * wetK);         // rain-darkened
            if (k < 0.75 || K.dith(x, y, (1 - k) / 0.25)) c = sandC;
          } else if (k < 1.3 && K.dith(x, y, (1.3 - k) / 0.3 * 0.55)) {
            c = tone(sand, 2.3 + (n - 0.5) * 0.6, x, y);                   // sandy soil into the meadow
          }
        }
        g.px[(y - g.y0) * W + x] = c;
      }
      if ((y & 7) === 0) yield;
    }

    // Grass-blade ticks: short vertical strokes, lit tip over a dark root, sparser
    // and shorter toward the horizon — the meadow's pixel texture.
    for (let y = bare ? H : Math.max(hz + 2, rowFrom); y < H; y++) {
      if (!made(y)) continue;
      const t = depth(y), dens = (0.04 + t * 0.10) * (desert ? 0.12 : scrub ? 0.5 : forest ? 0.6 : 1), len = t < 0.25 ? 1 : t < 0.6 ? 2 : 3;
      for (let x = 0; x < W; x++) {
        if (h2(x, y, seed + 9) > dens || wet(x, y) || (waterK && inFlood(x, y))) continue;
        const i = (y - g.y0) * W + x;
        const base = g.px[i];
        if (snowy && (base === snowR[2] || base === snowR[3] || base === snowR[4])) continue;
        put(g, x, y, K.scale(base, 0.72));
        for (let k = 1; k <= len; k++) put(g, x, y - k, K.scale(base, k === len ? 1.22 : 1.08));
      }
      if ((y & 31) === 0) yield;
    }

    // The landing beach's dressing: the wrack line at the high-tide mark (seaweed, a
    // driftwood log), skiffs drawn up on the wet sand with their drag marks, a stake
    // and its mooring line, and marram grass on the dune where the beach meets the field.
    if (shore && !bare) {
      const bw = o.shore.beachW;
      for (let y = hz + 2; y < H; y++) {
        const t = depth(y), x = Math.round(wl(y) + bw * (0.3 + vn(0, y, 17, seed + 71) * 0.1));
        const clump = vn(0, y, 9, seed + 78);                              // the seaweed lies in clumps
        if (clump > 0.42) {
          const wd = 1 + Math.round((clump - 0.42) * 6 * (0.5 + t));
          for (let i = 0; i < wd; i++) if (h2(x + i, y, seed + 72) < 0.8) put(g, x + i - (wd >> 1), y, wrack[Math.floor(h2(x + i, y, seed + 73) * 3)]);
        }
        if (h2(0, y, seed + 74) < 0.012 * (0.5 + t)) {                   // driftwood
          const L = 3 + Math.round(t * 6);
          for (let i = 0; i < L; i++) { put(g, x + i, y, wrack[1]); put(g, x + i, y - 1, wrack[3]); }
        }
      }
      const boats = 2 + (seed % 2);
      for (let b = 0; b < boats; b++) {
        const y = Math.round(hz + (H - hz) * (0.28 + (b + h2(b, 1, seed + 75) * 0.6) * 0.62 / boats));
        // an open boat seen from above at the field's angle: a lit gunwale round a dark
        // interior with its thwarts, the hull's side and its shadow on the sand below
        const t = depth(y), L = Math.round(12 + t * 18), x0 = Math.round(wl(y) + bw * 0.1);
        for (let i = 2; i < L - 1; i++) { put(g, x0 - 3 - i, y + 2, sand[0]); put(g, x0 - 3 - i, y - 1, sand[0]); }   // drag marks
        for (let i = 0; i < L; i++) {
          const e = Math.min(i, L - 1 - i);                                            // rounded ends
          if (e > 2) put(g, x0 + i, y + 2, sand[0]);                                   // shadow
          if (e > 1) put(g, x0 + i, y + 1, skiff[1]);                                  // the hull's side
          if (e > 0) put(g, x0 + i, y, skiff[3]);                                      // near gunwale
          if (e > 1) put(g, x0 + i, y - 1, i % 4 === 1 ? skiff[2] : skiff[0]);          // interior, thwarts
          if (e > 1) put(g, x0 + i, y - 2, skiff[4]);                                  // far gunwale, lit
        }
        put(g, x0 + L, y - 1, skiff[3]); put(g, x0 + L, y - 2, skiff[4]);              // the stem, bow inland
        for (let i = 3; i < L - 3; i += 2) put(g, x0 + i, y - 3, skiff[2]);            // an oar across the thwarts
        const sx = Math.round(x0 + L + bw * 0.1);                                     // the stake and its line
        for (let j = 0; j < 3; j++) put(g, sx, y - j, skiff[1]);
        for (let i = x0 + L + 1; i < sx; i += 2) put(g, i, y - 1, wrack[2]);
      }
      for (let y = hz + 2; y < H; y++) {
        const t = depth(y), w0 = wl(y);
        for (let x = Math.round(w0 + bw * 0.62); x < w0 + bw * 1.35; x++) {
          if (h2(x, y, seed + 76) > 0.03 + t * 0.03) continue;
          const len = 2 + Math.round(t * 3), lean = h2(x, y, seed + 77) < 0.5 ? -1 : 1;
          for (let blade = -1; blade <= 1; blade++) {
            for (let j = 1; j <= len - Math.abs(blade); j++) {
              put(g, x + blade + (j > len * 0.6 ? lean * Math.max(0, blade + lean) : 0), y - j, marram[Math.min(3, j)]);
            }
          }
          put(g, x, y, marram[0]);
        }
      }
    }

    // Occupancy: a coarse map of what the track, the brook and the set pieces have
    // claimed, so nothing is laid over something else (a crop field over the road,
    // rocks on the track). Cells of OC px.
    const OC = 6, ocW = Math.ceil(W / OC) + 1, ocY0 = g.y0, ocH = Math.ceil((H - ocY0) / OC) + 1;
    const occ = new Uint8Array(ocW * ocH);
    const ocI = (x, y) => (x < 0 || y < ocY0 || x >= W || y >= H) ? -1 : Math.floor((y - ocY0) / OC) * ocW + Math.floor(x / OC);
    const taken = (x, y) => { const i = ocI(x, y); return i >= 0 && occ[i] === 1; };
    const claim = (x, y) => { const i = ocI(x, y); if (i >= 0) occ[i] = 1; };
    // Every cell a footprint touches, by cell index (fn gets the cell's centre).
    const cells = (r, fn) => {
      const cx0 = Math.max(0, Math.floor(r.x0 / OC)), cx1 = Math.min(ocW - 1, Math.floor(Math.min(W - 1, r.x1) / OC));
      const cy0 = Math.max(0, Math.floor((r.y0 - ocY0) / OC)), cy1 = Math.min(ocH - 1, Math.floor((Math.min(H - 1, r.y1) - ocY0) / OC));
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
        if (fn(cx * OC + (OC >> 1), ocY0 + cy * OC + (OC >> 1), cy * ocW + cx) === false) return false;
      }
      return true;
    };
    // A footprint is free when no cell is claimed and none of it is water or keep-out.
    const freeRect = r => cells(r, (x, y, i) => occ[i] !== 1 && clear(Math.min(W - 1, x), Math.min(H - 1, y)));
    const takeRect = r => { cells(r, (x, y, i) => { occ[i] = 1; }); };

    // ── 2) A track — on some fields only, never at a fort; its course varies:
    //       into the distance from the left or from the right, or across the
    //       back of the field.
    const lay = rand(seed ^ 0x2b7f);
    const hasTrack = !(o.keepOut && o.keepOut.length) && lay() < (arid ? 0.25 : 0.38);
    const trackAt = [];                                                 // points along it, for the rain's puddles
    if (hasTrack) {
      const kind = Math.floor(lay() * 3), side = lay() < 0.5 ? 0.20 : 0.80, ph = lay() * 6;
      const across = kind === 2;
      const tr = across
        ? t => ({ x: -10 + t * (W + 20), y: hz + (0.14 + 0.06 * Math.sin(t * 4 + ph)) * (H - hz) })
        : t => ({ x: W * (side + (0.5 - side) * 0.68 * t + 0.05 * Math.sin(t * 3 + ph)), y: (H + 8) - t * (H + 8 - (hz + 16)) });
      for (let s2 = 0; s2 <= 1200; s2++) {
        if (s2 % 200 === 199) yield;
        const t = s2 / 1200, p = tr(t);
        const half = across ? 3 + depth(p.y) * 12 : 24 - t * 19;
        if (s2 % 60 === 30 && p.x > 0 && p.x < W && p.y > hz && p.y < H && clear(Math.round(p.x), Math.round(p.y))) trackAt.push({ x: Math.round(p.x), y: Math.round(p.y), t: depth(p.y) });
        for (let k = -Math.ceil(half); k <= Math.ceil(half); k++) {
          const x = Math.round(across ? p.x : p.x + k), y = Math.round(across ? p.y + k * 0.45 : p.y);
          if (x < 0 || x >= W || y < hz || y >= H) continue;
          const e = half - Math.abs(k);
          if (e < 1.5 && h2(x, y, seed + 11) > e / 1.5) continue;       // ragged verge
          if (!clear(x, y)) continue;                                   // off the water and the fort
          const rut = Math.abs(Math.abs(k) - half * 0.5) < 0.6 + depth(y) * 0.2;
          let c = tone(arid ? dry : earth, 2.5 - (rut ? 1.1 : 0) - wetK * 0.7 + (vn(x, y, 5, seed + 13) - 0.5) * 0.8, x, y);
          if (wetK > 0.4 && rut && h2(x >> 1, y >> 1, seed + 143) < wetK * 0.55) c = tone(waterR, 1.5 + (h2(x, y, seed + 144) > 0.8 ? 1.2 : 0), x, y);   // ruts brimming
          if (snowAt(x, y, rut ? 0.1 : 0.35)) c = tone(snowR, 1.9, x, y);
          put(g, x, y, c);
          claim(x, y); claim(x + OC, y); claim(x - OC, y);              // and a margin either side
        }
      }
    }

    // ── 3) Dressing, depth-sized, seeded ────────────────────────────────────
    const rnd = rand(seed ^ 0x6c1d);
    // Raised things — trees, rocks, ruins, the farm, logs, stumps, shrubs, tall grass, reeds, palms —
    // go on a layer of their own, each queued with the row its foot stands on, and are drawn far to
    // near after the near ridge (5b): a tree at the horizon stands in front of the ridge, a near tree
    // over a far one. Each is hazed as a whole by its foot's depth — its crown no hazier than its
    // trunk. The flat things (texture, track, puddles, crops, clearings, a pool) stay in the ground.
    const up = bare ? K.raster(0, g.y0, 1, g.y0 + 1) : K.raster(0, g.y0, W, H), upT = new Float32Array(up.w * up.h);
    const raised = [];
    let footT = 0;
    const stand = (fy, draw) => { raised.push([fy, raised.length, draw]); };
    let caught = null;   // the pixels of the piece being painted, if men can pass behind it (5b)
    const putUp = (x, y, c) => {
      if (!c || x < 0 || x >= W || y < up.y0 || y >= H) return;
      if (!bare) { const i = (y - up.y0) * W + x; up.px[i] = c; upT[i] = footT; }
      if (caught) caught.push(x, y, c);
    };
    const spot = (bias, high) => {                                     // a point on the field, off the water
      for (let k = 0; k < 8; k++) {
        const t = Math.pow(rnd(), bias || 1);
        const x = high ? Math.round(W * (0.55 + rnd() * 0.45)) : Math.round(rnd() * W), y = Math.round(hz + 4 + t * (H - hz - 8));
        if (!wet(x, y) && !taken(x, y)) return { x, y, t: depth(y) };
      }
      return { x: -100, y: hz + 4, t: 0 };
    };
    // A boulder: a little heightfield lit from the south-west, with a cast shadow.
    const boulder = (bx, by, r) => stand(by, () => {
      const el = {
        x0: bx - r - 1, y0: by - r, x1: bx + r + 2, y1: by + 1,
        hAt: (x, y) => { const q = ((x - bx) / (r + 0.5)) ** 2 + ((y - by + r / 2) / (r * 0.6 + 0.5)) ** 2; return q > 1 ? -1 : Math.round((1 - q) * r * 1.2) + 1; },
        paint: (x, y, z, h, kind, lit) => {
          const c = tone(stone, (kind ? 1.6 : 2.9) + lit * 0.5 + (h2(x, y, seed + 17) - 0.5) * 0.6, x, y);
          if (driftK && arid && !kind && h2(x, y, seed + 147) < 0.7 * driftK) return tone(sand, 2.7, x, y);   // sand settled on its top
          return snowy && !kind && lit >= 0 ? snowR[3] : c;
        },
      };
      for (let k = 0; k <= r + 1; k++) putUp(bx + k, by + 1, tone(earth, 0.9, bx + k, by));
      const rr = K.renderHF(el, 0);
      for (let j = 0; j < rr.h; j++) for (let k = 0; k < rr.w; k++) putUp(rr.x0 + k, rr.y0 + j, rr.px[j * rr.w + k]);
    });
    // A tree: trunk, a layered canopy in its own deep ramp lit from the top-left with
    // a dark rim below, a shadow at its foot; bare and snow-capped in winter.
    const canopy = R(autumn ? _CANOPY.autumn : _CANOPY.green);
    const tree = (x, y, r, k0) => stand(y, () => {
      const trunkH = Math.round(r * 1.1), tw = Math.max(1, Math.round(r / 4));
      for (let k = -1; k <= r + 2; k++) putUp(x + k, y + 1, tone(earth, 0.5, x + k, y));
      for (let j = 0; j < trunkH; j++) for (let k = 0; k < tw; k++) putUp(x + k, y - j, tone(earth, k === 0 ? 2.0 : 0.8, x + k, y - j));
      const cy = y - trunkH - Math.round(r * 0.6);
      for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        const q = (k / (r + 0.3)) ** 2 + (j / (r * 0.85 + 0.3)) ** 2;
        if (q > 1 || h2(x + k, cy + j, seed + 71 + k0) > 1.2 - q * 0.35) continue;
        const lit = (-k - j) / r;
        let c;
        if (winter) c = (snowy && j < -r * 0.3 && h2(k, j, k0) < 0.55) ? snowR[3] : ((k + j) % 3 === 0 ? earth[1] : 0);
        else c = tone(canopy, (q > 0.72 && j > 0 ? 0.4 : 2.2) + lit * 1.3 + (h2(x + k, cy + j, seed + 73) - 0.5) * 0.9, x + k, cy + j);
        putUp(x + k, cy + j, c);
      }
    });

    // ── 3b) Set pieces: what makes this field this field, picked by the seed and
    //        kept off the fort, the water and the armies' middle ground where
    //        they would read as clutter. Tall pieces stand in the back of the field.
    const ds = t => 0.9 + t * 2.2;                              // depth size
    // A spot in a depth band whose footprint (ext(p) → { x0, y0, x1, y1 }) is free;
    // the footprint is claimed. Null when the field has no room — the piece is left out.
    const place = (lo, hi, flank, ext) => {
      for (let k = 0; k < 28; k++) {
        const t = lo + lay() * (hi - lo), y = Math.round(hz + 3 + t * (H - hz));
        const x = flank ? Math.round(lay() < 0.5 ? lay() * W * 0.28 : W * (0.72 + lay() * 0.28)) : Math.round(lay() * W);
        const p = { x, y, t: depth(y) };
        if (!clear(x, y)) continue;
        const r = ext(p);
        if (!freeRect(r)) continue;
        takeRect(r);
        return p;
      }
      return null;
    };
    const PIECES = {
      copse: () => {
        const p = place(0.03, 0.3, false, q => { const z = ds(q.t); return { x0: q.x - 60 * z, y0: q.y - 46 * z, x1: q.x + 62 * z, y1: q.y + 14 * z }; });
        if (!p) return;
        const n = 6 + Math.floor(lay() * 8);
        for (let i = 0; i < n; i++) {
          const dx = Math.round((lay() - 0.5) * 90 * ds(p.t)), dy = Math.round((lay() - 0.5) * 18 * ds(p.t));
          if (clear(p.x + dx, p.y + dy)) tree(p.x + dx, p.y + dy, Math.max(3, Math.round((6 + lay() * 6) * ds(p.t))), i);
        }
      },
      hedge: () => {
        const len = Math.round(180 + lay() * 220), slope = (lay() - 0.5) * 0.25;
        const p = place(0.1, 0.55, true, q => {
          const dir = q.x < W / 2 ? 1 : -1, z = ds(q.t), xa = q.x, xb = q.x + len * dir, ya = q.y, yb = q.y + len * slope;
          return { x0: Math.min(xa, xb) - 6, y0: Math.min(ya, yb) - 10 * z, x1: Math.max(xa, xb) + 6, y1: Math.max(ya, yb) + 4 };
        });
        if (!p) return;
        const dir = p.x < W / 2 ? 1 : -1;
        for (let i = 0; i < len; i += 2) {
          const x = p.x + i * dir, y = Math.round(p.y + i * slope);
          if (!clear(x, y) || (i / 18 | 0) % 6 === 5) continue;          // gaps where it was broken through
          const r = Math.max(2, Math.round((2.2 + h2(x, 3, seed) * 1.8) * ds(depth(y))));
          stand(y, () => {
            for (let j = -r * 2; j <= 0; j++) for (let k = -r; k <= r; k++) {
              if ((k / (r + 0.3)) ** 2 + ((j + r) / (r + 0.3)) ** 2 > 1) continue;
              let c = tone(bush, 1.8 + (-k - (j + r)) / r * 0.8 + (h2(x + k, y + j, seed + 79) - 0.5) * 0.7, x + k, y + j);
              if (snowy && j + r < 0 && h2(k, j, i) < 0.6) c = snowR[3];
              putUp(x + k, y + j, c);
            }
          });
        }
      },
      brook: () => {
        if (river || shore || arid) return;
        let x0 = 0, drift = 0, ph = 0, ok = false;
        const cxAt = y => { const t = depth(y); return Math.round(x0 + drift * t + Math.sin(t * 7 + ph) * 18 * t); };
        for (let k = 0; k < 6 && !ok; k++) {                           // a course that crosses nothing claimed
          x0 = lay() < 0.5 ? W * (0.08 + lay() * 0.12) : W * (0.8 + lay() * 0.12); drift = (lay() - 0.5) * W * 0.25; ph = lay() * 6;
          ok = true;
          for (let y = hz + 2; y < H && ok; y++) { const cx = cxAt(y), hw = 6 + depth(y) * 4; if (!freeRect({ x0: cx - hw, y0: y, x1: cx + hw, y1: y })) ok = false; }
        }
        if (!ok) return;
        for (let y = hz + 2; y < H; y++) { const cx = cxAt(y), hw = 6 + depth(y) * 4; takeRect({ x0: cx - hw, y0: y, x1: cx + hw, y1: y }); }
        for (let y = hz + 2; y < H; y++) {
          const t = depth(y), cx = Math.round(x0 + drift * t + Math.sin(t * 7 + ph) * 18 * t), hw = Math.max(1, Math.round(1 + t * 4));
          for (let k = -hw - 2; k <= hw + 2; k++) {
            const x = cx + k;
            if (blocked(x, y)) continue;
            const c = Math.abs(k) <= hw
              ? (winter ? tone(ice, 2 + (k < 0 ? 0.5 : 0), x, y) : tone(water, 1.6 + (Math.abs(k) / hw) * 0.8, x, y))
              : tone(earth, 1.2, x, y);
            put(g, x, y, c);
          }
        }
      },
      ruins: () => {
        const p = place(0.05, 0.35, false, q => { const z = ds(q.t); return { x0: q.x - 46 * z, y0: q.y - 20 * z, x1: q.x + 46 * z, y1: q.y + 12 * z }; });
        if (!p) return;
        const n = 3 + Math.floor(lay() * 4), sz = ds(p.t);
        for (let i = 0; i < n; i++) {
          const x0 = Math.round(p.x + (lay() - 0.5) * 60 * sz), y0 = Math.round(p.y + (lay() - 0.5) * 10 * sz);
          const w = Math.max(2, Math.round((2 + lay() * 5) * sz)), d = Math.max(1, Math.round(2 * sz)), h = Math.max(2, Math.round((3 + lay() * 12) * sz));
          const el = { x0, y0: y0 - d, x1: x0 + w, y1: y0, hAt: (x) => Math.max(1, h - (h2(x, i, seed + 81) < 0.35 ? Math.round(h * 0.4) : 0)),
            paint: (x, y, z, hh, kind, lit) => { const c = K.tex({ stone }, 'ashlar', x, kind ? z : y, kind, lit, x, seed); return snowy && !kind ? snowR[3] : c; } };
          stand(y0, () => {
            const rr = K.renderHF(el, 0);
            for (let j = 0; j < rr.h; j++) for (let k = 0; k < rr.w; k++) putUp(rr.x0 + k, rr.y0 + j, rr.px[j * rr.w + k]);
          });
        }
        for (let i = 0; i < 8; i++) boulder(Math.round(p.x + (lay() - 0.5) * 80 * sz), Math.round(p.y + lay() * 8 * sz), Math.max(1, Math.round(1.5 * sz)));
      },
      farm: () => {
        const p = place(0.05, 0.3, false, q => { const z = ds(q.t); return { x0: q.x - 10, y0: q.y - 32 * z, x1: q.x + 34 * z, y1: q.y + 6 * z }; });
        if (!p) return;
        const sz = ds(p.t), w = Math.round(14 * sz), d = Math.round(6 * sz), wallH = Math.round(5 * sz), roofH = Math.round(4 * sz);
        const el = { x0: p.x, y0: p.y - d, x1: p.x + w, y1: p.y,
          hAt: (x, y) => wallH + Math.max(0, Math.round(roofH * (1 - Math.abs(y - (p.y - d / 2)) / (d / 2 + 0.5)))),
          paint: (x, y, z, h, kind, lit) => K.season({ snow: snowR, moss: R(['#2e3c1c', '#405226', '#526630']) }, o.season,
            K.tex({ plaster: R(['#857a64', '#a69a80', '#c4b99c', '#dcd2b6', '#eee7d0']), thatch: R(['#4e3c16', '#6c5620', '#8c722c', '#aa8e3c', '#c6aa52']) },
              kind && z < wallH ? 'plaster' : 'thatch', x, kind ? z : y, kind, lit, x, seed), x, y, z, kind, lit, h) };
        stand(p.y, () => {
          const rr = K.renderHF(el, 0);
          for (let j = 0; j < rr.h; j++) for (let k = 0; k < rr.w; k++) putUp(rr.x0 + k, rr.y0 + j, rr.px[j * rr.w + k]);
        });
        stand(p.y + Math.round(4 * sz), () => {
          for (let i = -6; i < w + 10; i += Math.max(2, Math.round(3 * sz))) {   // a paddock fence
            for (let j = 0; j < Math.max(2, Math.round(3 * sz)); j++) putUp(p.x + i, p.y + Math.round(4 * sz) - j, earth[1]);
            putUp(p.x + i + 1, p.y + Math.round(3 * sz), earth[2]);
          }
        });
        tree(p.x + w + Math.round(8 * sz), p.y - 1, Math.max(3, Math.round(6 * sz)), 9);
      },
      // A field of crops lying on the ground plane, in the field's own depth: its sides run to the
      // vanishing point (the middle of the horizon) and it widens as it nears, as everything here
      // grows with ds(); its furrows run away from the eye, closer together the further off. Its
      // edge frays into the meadow, dithered, never an outline. The season dresses it:
      // spring's seedling rows, summer's standing gold, autumn's stubble over dark furrows, and
      // under snow the snow's own white with the ridges showing through here and there.
      crops: () => {
        const w = Math.round(170 + lay() * 200), dBase = 26 + lay() * 40, vx = W / 2;
        // Its rows from the far edge (q.y) down: each row's centre and half-width.
        const rowsOf = q => {
          const d = Math.round(dBase * ds(q.t)), rows = [], z0 = ds(q.t);
          for (let i = 0; i < d; i++) {
            const s = ds(depth(q.y + i)) / z0;
            rows.push({ c: vx + (q.x - vx) * s, h: w * 0.5 * s, s });
          }
          return rows;
        };
        const p = place(0.15, 0.6, true, q => {
          const rows = rowsOf(q), a = rows[0], b = rows[rows.length - 1] || a;
          return { x0: Math.min(a.c - a.h, b.c - b.h) - 4, y0: q.y - 4, x1: Math.max(a.c + a.h, b.c + b.h) + 4, y1: q.y + rows.length + 4 };
        });
        if (!p) return;
        const rows = rowsOf(p), d = rows.length;
        const cropR = R(spring ? ['#2e4a1a', '#3a5a20', '#4a6c28', '#5c8032', '#70923e'] : autumn ? ['#4a3a1c', '#5c4a24', '#706030', '#86763c', '#9a8a4a'] : ['#5e5228', '#746634', '#8a7c42', '#a09252', '#b4a662']);
        const FUR = 6;                                                 // the furrows' spacing at the far edge, px
        rows.forEach((r, i) => {
          const y = p.y + i, t = depth(y);
          const edgeY = Math.min(i, d - 1 - i) / Math.max(1, r.s * 2);  // rows to the far or near edge, in the far edge's px
          for (let x = Math.ceil(r.c - r.h); x <= Math.floor(r.c + r.h); x++) {
            if (!clear(x, y)) continue;
            const u = (x - r.c) / r.s + w * 0.5;                       // across, in the far edge's px: 0 … w
            const edge = Math.min(edgeY, Math.min(u, w - u) / 3);      // 0 at the edge … 1 inside the headland
            const furrow = (u % FUR) < 2;
            const nv = vn(u * 0.18, i / r.s * 0.5, 1, seed + 83) - 0.5;
            if (edge < 1 && K.dith(x, y, (1 - edge) * 0.85)) continue;   // the meadow frays into it
            let c;
            if (snowy) {
              c = furrow && K.dith(x, y, Math.max(0, 0.35 - snowK * 0.25 + nv * 0.5)) ? tone(earth, 1.8 + nv, x, y) : tone(snowR, 2.3 + nv * 0.8, x, y);
            } else if (furrow) {
              c = spring || autumn ? tone(earth, 1.5 + nv * 0.6 - t * 0.2, x, y) : tone(cropR, 1.4 + nv * 0.6, x, y);
            } else c = tone(cropR, (spring ? 3.1 : 2.4) + nv * 0.9 - t * 0.25, x, y);   // spring's young green as light as its grass
            put(g, x, y, c);
          }
        });
      },
      rocks: () => {
        const p = place(0.1, 0.8, true, q => { const z = ds(q.t); return { x0: q.x - 50 * z, y0: q.y - 18 * z, x1: q.x + 50 * z, y1: q.y + 12 * z }; });
        if (!p) return;
        const n = 6 + Math.floor(lay() * 8);
        for (let i = 0; i < n; i++) {
          const x = Math.round(p.x + (lay() - 0.5) * 90 * ds(p.t)), y = Math.round(p.y + (lay() - 0.5) * 20 * ds(p.t));
          if (clear(x, y)) boulder(x, y, Math.max(1, Math.round((1.5 + lay() * 4) * ds(depth(y)) * 0.8)));
        }
      },
      oasis: () => {
        const p = place(0.04, 0.25, false, q => { const z = ds(q.t); return { x0: q.x - 36 * z, y0: q.y - 34 * z, x1: q.x + 36 * z, y1: q.y + 8 * z }; });
        if (!p) return;
        const sz = ds(p.t), rx = Math.round(18 * sz), ry = Math.max(2, Math.round(4 * sz));
        for (let j = -ry - 2; j <= ry + 2; j++) for (let k = -rx - 4; k <= rx + 4; k++) {
          const q = (k / rx) ** 2 + (j / ry) ** 2;
          if (q <= 1) put(g, p.x + k, p.y + j, tone(water, 1.6 + (j < 0 ? 0.6 : 0) + (q > 0.6 ? 0.6 : 0), p.x + k, p.y + j));
          else if (q < 1.6) put(g, p.x + k, p.y + j, tone(R(['#24341a', '#344822', '#466030', '#5a783c', '#709048']), 2 + (h2(k, j, seed) - 0.5), p.x + k, p.y + j));
        }
        for (let i = 0; i < 4; i++) {                                    // date palms
          const x = Math.round(p.x + (lay() - 0.5) * rx * 2.4), y = p.y - ry + Math.round(lay() * ry), hgt = Math.round((14 + lay() * 8) * sz);
          stand(y, () => {
            for (let j = 0; j < hgt; j++) putUp(x + Math.round(Math.sin(j / hgt * 1.6) * 2 * sz), y - j, tone(earth, (j & 1) ? 1.6 : 2.4, x, y - j));
            const tx = x + Math.round(Math.sin(1.6) * 2 * sz), ty = y - hgt;
            for (let a = 0; a < 8; a++) for (let l = 1; l < Math.round(7 * sz); l++) {
              const ang = a * 0.785, fx = Math.round(tx + Math.cos(ang) * l), fy = Math.round(ty + Math.sin(ang) * l * 0.5 + (l * l) / (10 * sz));
              putUp(fx, fy, tone(R(['#1c3416', '#2a4a1e', '#3c6428', '#527e32']), 1.6 + (a < 4 ? 1 : 0), fx, fy));
            }
          });
        }
      },
      clearing: () => {
        const rBase = 40 + lay() * 50;
        const p = place(0.2, 0.8, true, q => { const rr = rBase * ds(q.t); return { x0: q.x - rr, y0: q.y - rr * 0.3, x1: q.x + rr, y1: q.y + rr * 0.3 }; });
        if (!p) return;
        const rx = Math.round(rBase * ds(p.t)), ry = Math.round(rx * 0.3);
        const glade = R(_SEASON[o.season] ? _SEASON[o.season].grass : _SEASON.Summer.grass);
        for (let j = -ry; j <= ry; j++) for (let k = -rx; k <= rx; k++) {
          const q = (k / rx) ** 2 + (j / ry) ** 2, x = p.x + k, y = p.y + j;
          if (q > 1 || !clear(x, y) || (q > 0.7 && !K.dith(x, y, (1 - q) / 0.3))) continue;
          let c = _mix(tone(glade, 1.9 + (vn(x, y, 5, seed + 85) - 0.5) * 0.9, x, y), [110, 100, 62], 0.45);
          if (spring && h2(x, y, seed + 87) > 0.97) c = flowers[(x + y) % flowers.length];
          if (snowy) c = tone(snowR, 3, x, y);
          put(g, x, y, c);
        }
      },
      logs: () => {
        for (let i = 0; i < 5; i++) {
          const lBase = 8 + lay() * 14;
          const p = place(0.15, 0.85, false, q => ({ x0: q.x - 2, y0: q.y - 2 * ds(q.t) - 2, x1: q.x + lBase * ds(q.t) + 3, y1: q.y + 2 }));
          if (!p) continue;
          const len = Math.round(lBase * ds(p.t)), th = Math.max(1, Math.round(1.5 * ds(p.t)));
          stand(p.y, () => {
            for (let k = 0; k < len; k++) for (let j = 0; j < th; j++) putUp(p.x + k, p.y - j, tone(earth, j === th - 1 ? 2.6 : 1.4, p.x + k, p.y - j));
            for (let j = 0; j < th; j++) putUp(p.x + len, p.y - j, tone(R(['#8a6a40', '#a8865a']), 1, p.x, p.y));   // cut end
            for (let k = 0; k < len; k++) putUp(p.x + k + 1, p.y + 1, tone(earth, 0.5, p.x + k, p.y));
          });
        }
      },
      stumps: () => {
        for (let i = 0; i < 9; i++) {
          const p = place(0.1, 0.9, false, q => { const z = ds(q.t); return { x0: q.x - 2 * z - 1, y0: q.y - 3 * z - 1, x1: q.x + 2 * z + 1, y1: q.y + 1 }; });
          if (!p) continue;
          const r = Math.max(1, Math.round(1.6 * ds(p.t))), hh = Math.max(2, Math.round(2.5 * ds(p.t)));
          stand(p.y, () => {
            for (let j = 0; j < hh; j++) for (let k = -r; k <= r; k++) putUp(p.x + k, p.y - j, tone(earth, k < 0 ? 2.0 : 1.0, p.x + k, p.y - j));
            for (let k = -r; k <= r; k++) putUp(p.x + k, p.y - hh, tone(R(['#8a6a40', '#a8865a', '#c0a070']), 1.4, p.x + k, p.y));
          });
        }
      },
    };
    const menu = desert ? ['oasis', 'rocks', 'ruins', 'rocks']
      : scrub ? ['rocks', 'ruins', 'rocks', 'copse']
      : forest ? ['clearing', 'logs', 'stumps', 'rocks', 'copse']
      : ['copse', 'copse', 'hedge', 'brook', 'ruins', 'farm', 'crops', 'rocks'];
    const nPieces = 3 + Math.floor(lay() * 3);
    const picked = [];
    for (let i = 0; i < 24 && picked.length < nPieces; i++) {
      const name = menu[Math.floor(lay() * menu.length)];
      if (picked.indexOf(name) < 0 || name === 'copse' || name === 'rocks') picked.push(name);
    }
    for (const name of picked) { PIECES[name](); yield; }

    // Forest: trees standing in the far field, the back third only.
    if (forest) {
      const n = Math.round(W / 24);
      for (let i = 0; i < n; i++) {
        const t = rnd() * 0.32, y = Math.round(hz + 3 + t * (H - hz)), x = Math.round(rnd() * W);
        const r = Math.max(4, Math.round((8 + rnd() * 8) * (0.5 + t * 1.8)));
        const crown = { x0: x - r - 1, y0: y - r * 2.8, x1: x + r + 2, y1: y + 2 };
        if (!clear(x, y) || !freeRect(crown)) continue;
        takeRect({ x0: x - r * 0.6, y0: y - 2, x1: x + r * 0.6, y1: y + 2 });   // the foot: trees may crowd each other
        tree(x, y, r, i);
      }
    }

    // Puddles (rain-soaked seasons; ice in a dry winter): flat lenses with a sky glint. The rain's
    // own (look.puddles) come after, from a stream of their own so nothing else on the field moves:
    // some on the track, the rest in the hollows, a few even in the sand.
    const pools = [];                                                   // the open ones, for the rain's rings
    const puddle = (p, rx, i, ice0) => {
      const ry = Math.max(1, Math.round(rx * 0.28)), pr = ice0 ? ice : waterR;
      if (!ice0 && p.x >= 0) pools.push({ x: p.x, y: p.y, rx, ry });
      for (let j = -ry; j <= ry; j++) for (let k = -rx; k <= rx; k++) {
        if ((k / rx) ** 2 + (j / (ry + 0.4)) ** 2 > 1) continue;
        const edge = (k / rx) ** 2 + (j / (ry + 0.4)) ** 2 > 0.6;
        let c = tone(pr, (edge ? 1.0 : 1.8) + (j < 0 ? 0.6 : 0), p.x + k, p.y + j);
        if (!edge && j === -Math.floor(ry / 2) && (k + i) % 5 < 2) c = pr[3];
        put(g, p.x + k, p.y + j, c);
      }
      for (let k = -rx; k <= rx; k += 2) put(g, p.x + k, p.y + ry + 1, tone(earth, 1.2 - wetK * 0.4, p.x + k, p.y));   // muddy rim
    };
    const nP0 = spring || autumn ? 10 : winter ? 7 : 3;
    if (!o.dry && !arid) {
      for (let i = 0; i < nP0; i++) {
        const p = spot(0.8);
        puddle(p, Math.round((4 + rnd() * 9) * (0.4 + p.t) * (1 + wetK * 0.7)), i, winter && !wetK);
      }
    }
    const nWet = !o.dry && L.puddles > 1 ? Math.round(Math.max(6, nP0) * (L.puddles - 1) * (arid ? 0.4 : 1)) : 0;
    if (nWet) {
      const prnd = rand(seed ^ 0x9d2c);
      for (let i = 0; i < nWet; i++) {
        let p = null;
        if (trackAt.length && prnd() < 0.4) p = trackAt[Math.floor(prnd() * trackAt.length)];
        for (let k = 0; k < 8 && !p; k++) {
          const t = Math.pow(prnd(), 0.8), x = Math.round(prnd() * W), y = Math.round(hz + 4 + t * (H - hz - 8));
          if (!wet(x, y) && !taken(x, y)) p = { x, y, t: depth(y) };
        }
        if (p) puddle(p, Math.round((5 + prnd() * 14) * (0.4 + p.t) * (arid ? 0.7 : 1)), i + 31, false);
      }
    }
    // Boulders.
    for (let i = 0; i < 30 + (hill ? 24 : 0); i++) {
      const p = spot(1.2, hill && i >= 30);
      boulder(p.x, p.y, Math.max(1, Math.round((1.5 + rnd() * 4) * (0.35 + p.t))));
    }
    // Shrubs: rounded clumps, lit top-left, dark underside, a shadow to the east.
    for (let i = 0; i < 26; i++) {
      const p = spot(1.1), r = Math.max(2, Math.round((2.5 + rnd() * 5) * (0.35 + p.t)));
      stand(p.y, () => {
        for (let k = 1; k <= r + 2; k++) putUp(p.x + k, p.y, tone(earth, 0.8, p.x + k, p.y));
        for (let j = -r * 2; j <= 0; j++) for (let k = -r; k <= r; k++) {
          const q = (k / (r + 0.3)) ** 2 + ((j + r) / (r + 0.3)) ** 2;
          if (q > 1 || h2(p.x + k, p.y + j, seed + 19) > 1.15 - q * 0.3) continue;
          const lit = (-k - (j + r)) / r;                                 // top-left lit
          let c = tone(bush, 2.0 + lit * 0.9 + (h2(p.x + k, p.y + j, seed + 21) - 0.5) * 0.8, p.x + k, p.y + j);
          if (snowy && j + r < -r * 0.3 && h2(k, j, i) < 0.6) c = snowR[3];
          if (autumn && h2(p.x + k, p.y + j, seed + 23) > 0.9) c = flowers[0] || c;
          putUp(p.x + k, p.y + j, c);
        }
      });
    }
    // Tufts of tall grass: a few blades, taller near the viewer.
    for (let i = 0; i < 220; i++) {
      const p = spot(0.9), tall = Math.max(2, Math.round((3 + rnd() * 5) * (0.35 + p.t)));
      const blades = 3 + Math.floor(rnd() * 3);
      stand(p.y, () => {
        for (let b = 0; b < blades; b++) {
          const bx = p.x + b - (blades >> 1), bh = tall - (b % 2), lean = b < blades / 2 ? -1 : 1;
          for (let k = 0; k < bh; k++) {
            const x = bx + (k > bh * 0.6 ? lean : 0), y = p.y - k;
            putUp(x, y, tone(winter ? dry : (autumn ? dry : grass), 1.4 + k / bh * 2.2, x, y));
          }
        }
      });
    }

    // River reeds: clumps along both banks, taller toward the viewer.
    if (river && !frozen) {
      for (let y = hz + 6; y < H; y += 2) {
        [-1, 1].forEach(side => {
          if (h2(y, side + 3, seed + 67) > 0.32) return;
          const t = depth(y), x0 = Math.round(rcx(y) + side * (rhwWet(y) + 1 + t * 4)), tall = Math.max(2, Math.round(3 + t * 9));
          stand(y, () => {
            for (let b = 0; b < 3; b++) for (let k = 0; k < tall - b; k++) {
              const x = x0 + b * side + (k > tall * 0.7 ? side : 0);
              putUp(x, y - k, k >= tall - b - 2 && b === 0 && autumn ? earth[1] : tone(autumn ? dry : grass, 1.0 + k / tall * 2, x, y - k));
            }
          });
        });
      }
    }

    // ── 4) Haze: the far field fades into the sky's horizon colour ──────────
    yield;
    for (let y = bare ? H : rowFrom; y < H; y++) {
      if ((y & 31) === 0) yield;
      const f = hazeAt(depth(y));
      if (f < 0.02) break;
      for (let x = 0; x < W; x++) {
        const i = (y - g.y0) * W + x;
        g.px[i] = _mix(g.px[i], haze, f);
      }
    }

    // ── 5) The near ridge: low rolling pixel hills along the horizon, with trees,
    //       hazed as mid-distance. They stand in front of the soft far hills. In a
    //       forest the ridge is the undergrowth its far tree line stands on (5a).
    const ridge = new Int16Array(W);
    if (!bare) {
    for (let x = 0; x < W; x++) {
      ridge[x] = desert ? Math.max(0, Math.round((vn(x, 0, 130, seed + 31) * 18 + vn(x, 0, 45, seed + 33) * 6 - 5) * vs))
        : forest ? Math.round((3 + vn(x, 0, 40, seed + 33) * 3 + (hill ? rise(x) * 34 : 0)) * vs)
        : Math.max(0, Math.round((vn(x, 0, 70, seed + 31) * 15 + vn(x, 0, 19, seed + 33) * 5 - 6 + (hill ? rise(x) * 34 : 0)) * vs));
      if (onShore(x, hz, 1)) ridge[x] = 0;
    }
    for (let x = 0; x < W; x++) {
      if ((x & 255) === 255) yield;
      const top = hz - ridge[x];
      for (let y = top; y < hz + 2; y++) {
        const lit = Math.max(-1, Math.min(1, ((ridge[x + 3] || 0) - (ridge[x - 3] || 0)) / 6));   // west-facing = lit
        let c = tone(forest ? bush : grass, (forest ? 1.6 : 2.2) + lit * (arid ? 0.9 : 0.5) + (vn(x * 0.6, y * 1.5, forest ? 3 : 5, seed + 35) - 0.5) * 1.1 + (h2(x, y, seed + 37) - 0.5) * 0.5 + (y === top ? 0.6 : 0), x, y);
        if (snowAt(x, y, 0.75)) c = tone(snowR, 2.4, x, y);
        put(g, x, y, _mix(c, haze, hazeFar(0.5)));
      }
    }
    for (let i = 0; i < (arid || forest ? 0 : Math.round(W / 26)); i++) {   // trees and copses on the ridge
      const x = Math.round(rnd() * W), base = hz - ridge[Math.min(W - 1, x)] + 1;
      if (onShore(x, hz, 1.5)) continue;
      const s = 1 + Math.round(rnd() * 2 * vs), n = 1 + Math.floor(rnd() * 3);
      for (let t = 0; t < n; t++) {
        const tx = x + t * (s * 2 + 1);
        for (let j = 0; j < s * 2 + 2; j++) for (let k = -s; k <= s; k++) {
          if (Math.abs(k) + Math.max(0, j - s - 1) > s + (j > s ? 0 : 1)) continue;
          const c = winter ? (snowy && h2(tx + k, j, 5) >= 0.5 ? snowR[2] : bush[1]) : tone(bush, 1.6 + (k < 0 ? 0.8 : 0), tx + k, base - j);
          put(g, tx + k, base - 1 - j, _mix(c, haze, hazeFar(0.55)));
        }
      }
    }

    // ── 5a) A forest's far edge (on a wooded hill, along its crest): rows of trees on the
    //        ridge, the back row small and pale with distance, the front row larger — broadleaf
    //        crowns lit from the top-left over dark undersides, conifers among them; in winter the
    //        broadleaf bare and the conifers snow-laden. Each tree its own shape, never a band.
    if (forest) {
      // the crest's rows (f 0), then on a wooded hill rows down its slope, each a share f of the way
      // from the crest to the horizon — nearer, so larger and clearer, drawn after (in front)
      const ROWS = [{ f: 0, lift: 5, r: 3, haze: 0.6, gap: 4 }, { f: 0, lift: 2, r: 4, haze: 0.45, gap: 5 }, { f: 0, lift: 0, r: 6, haze: 0.3, gap: 7 }]
        .concat(hill ? [{ f: 0.3, r: 5, haze: 0.4, gap: 6 }, { f: 0.55, r: 6, haze: 0.35, gap: 7 }, { f: 0.8, r: 7, haze: 0.3, gap: 8 }] : []);
      ROWS.forEach((row, ri) => {
        for (let x0 = -row.gap + Math.floor(h2(ri, 1, seed + 91) * row.gap); x0 < W + row.gap;
             x0 += row.gap + Math.floor(h2(x0, ri, seed + 92) * row.gap * 0.6)) {
          if (onShore(x0, hz, 1)) continue;
          const r = Math.max(2, Math.round((row.r + h2(x0, ri, seed + 93) * row.r * 0.5) * vs));
          const rg = ridge[Math.max(0, Math.min(W - 1, x0))];
          if (row.f && rg * (1 - row.f) < 4) continue;                  // the slope's rows: only where the hill stands
          const base = row.f ? hz - Math.round(rg * (1 - row.f)) : hz - rg - Math.round(row.lift * vs);
          if (h2(x0, ri, seed + 94) < 0.3) {                             // a conifer: a tiered spire, lit on its left
            const ht = Math.round(r * 2.6);
            for (let j = 0; j < ht; j++) {
              const half = Math.round((1 - j / ht) * r * 0.85 + (j % 3 === 0 ? 0.6 : 0));
              for (let k = -half; k <= half; k++) {
                let c = tone(fern, 1.0 + (k < 0 ? 1.0 : 0) + (j / ht) * 0.8 + (h2(x0 + k, base - j, seed + 95) - 0.5) * 0.6, x0 + k, base - j);
                if (snowy && k <= 0 && h2(x0 + k, base - j, seed + 96) < 0.5) c = snowR[3];
                put(g, x0 + k, base - 1 - j, _mix(c, haze, hazeFar(row.haze)));
              }
            }
          } else {                                                       // a broadleaf crown
            const cy = base - Math.round(r * 0.9);
            for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
              const q = (k / (r + 0.3)) ** 2 + (j / (r * 0.9 + 0.3)) ** 2;
              if (q > 1 || h2(x0 + k, cy + j, seed + 97) > 1.25 - q * 0.35) continue;
              const lit = (-k - j) / r;
              const c = winter ? ((snowy && j < -r * 0.3 && h2(k, j, x0) < 0.5) ? snowR[3] : ((k + j) % 3 === 0 ? earth[1] : 0))
                : tone(canopy, (j > r * 0.4 ? 0.5 : 1.9) + lit * 1.1 + (h2(x0 + k, cy + j, seed + 98) - 0.5) * 0.8, x0 + k, cy + j);
              if (c) put(g, x0 + k, cy + j, _mix(c, haze, hazeFar(row.haze)));
            }
          }
        }
      });
    }

    }

    // ── 5b) The raised things (3), far to near, over the ground and the ridge, each hazed
    //        as a whole by its foot's depth ──
    yield;
    raised.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    // (o.standing: the tall pieces men's feet can reach are also handed back whole, far to near, for
    // the battle to draw again in the men's Y order: the men behind one pass behind it. Under 14 px
    // high they reach no higher than a man's knees: no need.)
    const standing = [];
    const standingPx = c => {
      if (wetK) c = _grade(c, 1 + 0.2 * wetK, 1 - 0.18 * wetK);
      const f = hazeAt(footT);
      return f < 0.02 ? c : _mix(c, haze, f);
    };
    for (let i = 0; i < raised.length; i++) {
      const fy = raised[i][0];
      footT = depth(fy);
      caught = o.standing && fy >= o.fieldTop ? [] : null;
      if ((bare && !caught) || (o.under && fy > farY)) { caught = null; continue; }
      raised[i][2]();
      if (caught && caught.length) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let k = 0; k < caught.length; k += 3) {
          x0 = Math.min(x0, caught[k]); x1 = Math.max(x1, caught[k]);
          y0 = Math.min(y0, caught[k + 1]); y1 = Math.max(y1, caught[k + 1]);
        }
        if (y1 - y0 + 1 >= 14) {
          const r = K.raster(x0, y0, x1 + 1, y1 + 1);
          for (let k = 0; k < caught.length; k += 3) K.put(r, caught[k], caught[k + 1], standingPx(caught[k + 2]));
          standing.push({ y: fy, r });
        }
      }
      caught = null;
      if ((i & 31) === 31) yield;
    }
    const upTo = bare ? 0 : o.under ? Math.min(up.px.length, Math.ceil(farY + 4 - up.y0) * W) : up.px.length;
    for (let i = 0; i < upTo; i++) {
      if ((i & 0x3ffff) === 0x3ffff) yield;
      let c = up.px[i];
      if (!c) continue;
      if (wetK) c = _grade(c, 1 + 0.2 * wetK, 1 - 0.18 * wetK);              // rain-dark trunks, leaves, stone
      const f = hazeAt(upT[i]);
      g.px[i] = f < 0.02 ? c : _mix(c, haze, f);
    }

    if (bare) return { ground: g, fore: null, puddles: pools, standing };

    // ── 6) The foreground strip: tall grass, reeds and stones along the bottom
    //       edge, drawn over the units — it can only touch the feet of men at the
    //       very bottom of the field.
    const FH = 16;
    const fore = K.raster(0, H - FH, W, H);
    for (let x = 0; x < W; x++) {
      const dens = vn(x, 0, 23, seed + 51);
      if (h2(x, 1, seed + 53) > 0.35 + dens * 0.5 || wet(x, H - 2)) continue;
      const bh = Math.max(2, Math.round((3 + h2(x, 2, seed + 55) * (FH - 4) * dens)));
      const lean = h2(x, 3, seed + 57) < 0.5 ? -1 : 1, reed = !winter && h2(x, 4, seed + 59) > 0.94;
      for (let k = 0; k < bh; k++) {
        const fx = x + (k > bh * 0.65 ? lean : 0), fy = H - 1 - k;
        const c = reed && k >= bh - 2 ? earth[1] : tone(arid ? bush : forest ? fern : winter ? dry : grass, 0.6 + k / bh * 2.4, fx, fy);
        put(fore, fx, fy, c);
      }
    }
    for (let i = 0; i < Math.round(W / 60); i++) {                       // a few stones in the grass
      const x = Math.round(rnd() * W), r = 2 + Math.floor(rnd() * 2);
      for (let j = 0; j < r; j++) for (let k = -r; k <= r; k++) {
        if (Math.abs(k) > r - (j === r - 1 ? 1 : 0)) continue;
        put(fore, x + k, H - 1 - j, tone(stone, 1.2 + (j === r - 1 ? 1.4 : 0) + (k < 0 ? 0.5 : 0), x + k, H - j));
      }
    }

    if (wetK) for (let i = 0; i < fore.px.length; i++) if (fore.px[i]) fore.px[i] = _grade(fore.px[i], 1 + 0.2 * wetK, 1 - 0.18 * wetK);

    return { ground: g, fore, puddles: pools, standing };
  }

  window.II = window.II || {};
  // (seasons: each season's ramps, darkest first — Battle V3 in 3D paints its meadow on the GPU from them, battle-rts-3d-ground.js)
  II.sceneArt = Object.assign(II.sceneArt || {}, { ground: buildGround, groundSteps, river: _river, seasons: _SEASON,
    // (the ramps the 3D battle's land round the field is painted in: battle-rts-3d-ground.js)
    // (and the 2D V3 field's, flat-on — battle-rts-2d-ground.js —: its beach, sea and shallows too)
    ramps: { desert: _DESERT, forest: _FOREST, leaf: _FOREST_LEAF, canopy: _CANOPY, earth: _EARTH, stone: _STONE, snow: _SNOW, water: _WATER, ice: _ICE,
      sand: _SAND, sea: _SEA, shallow: _SHALLOW } });
})();

;
// js/battle-fort-kits.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-fort-kits.js — what each culture builds its forts from (battle-graphics-v2
// Phase 4): the palettes and the per-level kits battle-fort-art.js paints with.
// Pure data. Ramps are five steps, darkest first; a family overrides the ramps
// it builds in. A kit's materials name the textures in battle-fort-art.js _tex.
//
//   prof    wall cross-section: 'bank' (L1 palisade on an earthen bank), 'footed'
//           (L2 breastwork on a stone footing), 'curtain' (L3 stone curtain)
//   merlon  the parapet's profile along the wall (battle-fort-art.js _merlon)
//   tower   body / foot materials, footH, roof 'pyramid' (+ roofMat) | 'flat'
//   camp    the buildings inside: tents | houses | huts | flats; yard: its ground
//
// Load order: before battle-fort-art.js.
// ─────────────────────────────────────────────────────────────────────────────

window.II = window.II || {};
II.battleFortArt = Object.assign(II.battleFortArt || {}, {
  kits: {
    base: {
      earth:   ['#33281a', '#4a3a26', '#605034', '#776642', '#8f7e54'],
      turf:    ['#28311a', '#3a4722', '#4f5e2b', '#677436', '#808a46'],
      grass:   ['#243119', '#334720', '#445c28', '#587232', '#6f8840'],
      mud:     ['#5a3e22', '#7a5530', '#98703e', '#b48b52', '#cba66c'],
      timber:  ['#2a1a0c', '#422a16', '#5a3c20', '#74502c', '#90683a'],
      palm:    ['#33240f', '#4d3718', '#684d24', '#826434', '#9c7c46'],
      stone:   ['#45423c', '#5f5b53', '#7b766b', '#999284', '#b6ae9e'],
      brick:   ['#5e4228', '#7c5a36', '#9a7446', '#b68e5a', '#cfa874'],
      plaster: ['#857a64', '#a69a80', '#c4b99c', '#dcd2b6', '#eee7d0'],
      tile:    ['#4a1c12', '#6a2a1a', '#8a3a24', '#a84e30', '#c46a44'],
      thatch:  ['#4e3c16', '#6c5620', '#8c722c', '#aa8e3c', '#c6aa52'],
      canvas:  ['#5a4c34', '#76664a', '#928260', '#ad9e7a', '#c8ba96'],
      yard:    ['#3e3324', '#4c3f2c', '#5a4b34', '#68583c', '#766646'],
      road:    ['#4e4434', '#5e523e', '#6e614a', '#7e7056', '#8e8062'],
      snow:    ['#9eabb4', '#bcc8d0', '#d8e2e8', '#eef3f6', '#fbfdfe'],
      moss:    ['#2e3c1c', '#405226', '#526630'],
      leaf:    ['#7a3a14', '#a4521c', '#c47a26', '#b8962c'],
      soot:    ['#16120e', '#241e18', '#342c24'],
      sand:    ['#6e5832', '#8c7242', '#a88c56', '#c0a46c', '#d6bc84'],
      hide:    ['#2e1c10', '#46301c', '#5e4228', '#785636', '#906a44'],
      water:   ['#26343a', '#344a52', '#4c666e', '#7e9aa0'],
      ice:     ['#7e929c', '#9eb0b8', '#bccbd2', '#dbe5ea'],
      iron:    ['#24262a', '#3c4046', '#5c6168', '#868c92'],
    },
    families: {
      roman: {
        stone: ['#46413a', '#615a50', '#7e766a', '#9d9486', '#bbb2a2'],
      },
      hellenistic: {
        stone: ['#5a5446', '#7e7664', '#a29a84', '#c4bca4', '#e0d9c2'],
        earth: ['#3e3222', '#58482f', '#72603e', '#8c7850', '#a69064'],
        yard:  ['#4a4030', '#5a4e3a', '#6a5d45', '#7a6c50', '#8a7c5c'],
        road:  ['#6a6250', '#7e7562', '#928a74', '#a69e88', '#bab29c'],
      },
      gallic: {
        stone: ['#383836', '#4e4e4a', '#666660', '#807f78', '#9a9990'],
        yard:  ['#34361f', '#424426', '#51522d', '#605f35', '#6e6c3e'],
      },
      punic: {
        stone: ['#5e4a30', '#7e6644', '#9c8258', '#b89e70', '#d0b88a'],
        earth: ['#4a3520', '#66492c', '#825f38', '#9c7648', '#b48e5a'],
        yard:  ['#6a5236', '#7c6142', '#8e704e', '#a0805a', '#b09068'],
        road:  ['#7c6648', '#8e7654', '#a08660', '#b2976e', '#c2a77c'],
      },
    },
    // Dry ramps the desert swaps in for grass and turf.
    desert: {
      grass: ['#4a3e24', '#625232', '#7a6840', '#927e50', '#aa9462'],
      turf:  ['#463a22', '#5c4c2e', '#74623c', '#8c784c', '#a28e5e'],
    },
    builds: {
      roman: {
        camp: 'tents', yard: 'castra',
        1: { prof: 'bank', bankH: 6, bank: 'turf', foot: 'turf', upper: 'stake', walk: 'earth', merlon: 'stake',
             tower: { body: 'timber', foot: 'timber', footH: 0, roof: 'pyramid', roofMat: 'shingle' } },
        2: { prof: 'footed', foot: 'stone', upper: 'plank', walk: 'deck', merlon: 'plank',
             tower: { body: 'plank', foot: 'stone', footH: 8, roof: 'pyramid', roofMat: 'tile' } },
        3: { prof: 'curtain', foot: 'ashlar', upper: 'ashlar', walk: 'paving', merlon: 'square',
             tower: { body: 'ashlar', foot: 'ashlar', footH: 0, roof: 'flat' } },
      },
      hellenistic: {
        camp: 'houses', yard: 'paved',
        1: { prof: 'bank', bankH: 6, bank: 'rubble', foot: 'rubble', upper: 'plank', walk: 'earth', merlon: 'plank',
             tower: { body: 'plank', foot: 'rubble', footH: 6, roof: 'pyramid', roofMat: 'tile' } },
        2: { prof: 'footed', foot: 'ashlar', upper: 'brick', walk: 'paving', merlon: 'square',
             tower: { body: 'brick', foot: 'ashlar', footH: 9, roof: 'pyramid', roofMat: 'tile' } },
        3: { prof: 'curtain', foot: 'ashlar', upper: 'ashlar', walk: 'paving', merlon: 'square',
             tower: { body: 'ashlar', foot: 'ashlar', footH: 0, roof: 'pyramid', roofMat: 'tile' } },
      },
      gallic: {
        camp: 'huts', yard: 'trodden',
        1: { prof: 'bank', bankH: 7, bank: 'grass', foot: 'grass', upper: 'stake', walk: 'earth', merlon: 'ragged',
             tower: { body: 'timber', foot: 'timber', footH: 0, roof: 'pyramid', roofMat: 'thatch' } },
        2: { prof: 'footed', foot: 'murus', upper: 'stake', walk: 'earth', merlon: 'ragged',
             tower: { body: 'timber', foot: 'murus', footH: 8, roof: 'pyramid', roofMat: 'thatch' } },
        3: { prof: 'curtain', foot: 'murus', upper: 'murus', walk: 'earth', merlon: 'rough',
             tower: { body: 'murus', foot: 'murus', footH: 0, roof: 'pyramid', roofMat: 'thatch' } },
      },
      punic: {
        camp: 'flats', yard: 'sand',
        1: { prof: 'bank', bankH: 5, bank: 'mud', foot: 'mud', upper: 'palm', walk: 'earth', merlon: 'palm',
             tower: { body: 'palm', foot: 'mud', footH: 4, roof: 'flat' } },
        2: { prof: 'footed', foot: 'ashlar', upper: 'brick', walk: 'earth', merlon: 'stepped',
             tower: { body: 'brick', foot: 'ashlar', footH: 8, roof: 'flat' } },
        3: { prof: 'curtain', foot: 'ashlar', upper: 'plaster', walk: 'paving', merlon: 'stepped',
             tower: { body: 'plaster', foot: 'ashlar', footH: 6, roof: 'flat' } },
      },
    },
  },
});

;
// js/battle-fort-art.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-fort-art.js — the fort art's pixel toolkit (battle-graphics-v2 Phase 4): packed
// RGBA colour, noise and dither, rasters, the heightfield renderer (oblique, height drawn
// straight up — the soldiers' own projection), materials' textures and the seasons on them,
// battlements; and a people's look (`look`: the culture family's kit at a level, its
// palette on a terrain). The omen camps, the campaign map's forts and the scenes paint
// with it. Pure: no DOM, all randomness seeded.
//
// Load order: after battle-fort-kits.js.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  // ── Colour, noise, dither ───────────────────────────────────────────────────
  // Pixels are packed little-endian RGBA (0xAABBGGRR), the layout ImageData uses.
  function _hex(h) {
    if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    const n = parseInt(h.slice(1, 7), 16);
    return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | ((n >>> 16) & 0xff)) >>> 0;
  }
  function _scale(c, k) {
    const r = Math.min(255, Math.round((c & 0xff) * k));
    const g = Math.min(255, Math.round(((c >>> 8) & 0xff) * k));
    const b = Math.min(255, Math.round(((c >>> 16) & 0xff) * k));
    return ((c & 0xff000000) | (b << 16) | (g << 8) | r) >>> 0;
  }
  function _withAlpha(c, a) { return ((c & 0x00ffffff) | (Math.round(a * 255) << 24)) >>> 0; }

  const _BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function _dith(x, y, t) { return t * 16 > _BAYER[((y & 3) << 2) | (x & 3)] + 0.5; }
  // A ramp position v (0 = darkest), ordered-dithered between its two steps.
  function _tone(ramp, v, x, y) {
    const n = ramp.length - 1;
    if (v <= 0) return ramp[0];
    if (v >= n) return ramp[n];
    const i = Math.floor(v);
    return _dith(x, y, v - i) ? ramp[i + 1] : ramp[i];
  }
  function _h2(x, y, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // Smooth value noise (0..1) on a cell-px lattice — organic patches, not blocks.
  // Painters scan rows, so each noise field (seed × cell size) keeps its last
  // cell's corners for the next call.
  const _vnSlots = new Map();
  function _vn(x, y, cell, s) {
    const gx = x / cell, gy = y / cell, ix = Math.floor(gx), iy = Math.floor(gy);
    const fx = gx - ix, fy = gy - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const key = s * 64 + cell;
    let L = _vnSlots.get(key);
    if (!L) _vnSlots.set(key, L = { ix: NaN, iy: NaN, a: 0, b: 0, c: 0, d: 0 });
    if (ix !== L.ix || iy !== L.iy) {
      L.ix = ix; L.iy = iy;
      L.a = _h2(ix, iy, s); L.b = _h2(ix + 1, iy, s); L.c = _h2(ix, iy + 1, s); L.d = _h2(ix + 1, iy + 1, s);
    }
    const top = L.a + (L.b - L.a) * sx;
    return top + ((L.c + (L.d - L.c) * sx) - top) * sy;
  }
  // The same noise for a painter that goes a row at a time: row(y), then at(x) along it — _vn(x, y, cell, s) to the bit, its corners
  // and its row's share kept in the field itself, not looked up a px (0.25 s of a phone's for a battle's ground, 2026-12-26).
  class _VnField {
    constructor(cell, s) { this.cell = cell; this.s = s; this.ix = NaN; this.iy = NaN; this.sy = 0; this.a = 0; this.b = 0; this.c = 0; this.d = 0; }
    row(y) {
      const gy = y / this.cell, iy = Math.floor(gy), fy = gy - iy;
      this.sy = fy * fy * (3 - 2 * fy);
      if (iy !== this.iy) { this.iy = iy; this.ix = NaN; }
    }
    at(x) {
      const gx = x / this.cell, ix = Math.floor(gx), fx = gx - ix, sx = fx * fx * (3 - 2 * fx);
      if (ix !== this.ix) {
        const iy = this.iy, s = this.s;
        this.ix = ix;
        this.a = _h2(ix, iy, s); this.b = _h2(ix + 1, iy, s); this.c = _h2(ix, iy + 1, s); this.d = _h2(ix + 1, iy + 1, s);
      }
      const top = this.a + (this.b - this.a) * sx;
      return top + ((this.c + (this.d - this.c) * sx) - top) * this.sy;
    }
  }
  const _vnField = (cell, s) => new _VnField(cell, s);
  function _rand(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ── Rasters ─────────────────────────────────────────────────────────────────
  // A pixel buffer placed at world (x0, y0); 0 = transparent.
  function _raster(x0, y0, x1, y1) {
    const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
    return { x0, y0, w, h, px: new Uint32Array(w * h) };
  }
  function _put(r, x, y, c) {
    x -= r.x0; y -= r.y0;
    if (x >= 0 && y >= 0 && x < r.w && y < r.h) r.px[y * r.w + x] = c;
  }
  function _rect(r, x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) _put(r, x + i, y + j, c);
  }

  // ── Palettes and kits (battle-fort-kits.js) ─────────────────────────────────
  // The data's hex ramps, packed once at load.
  const _D = II.battleFortArt.kits;
  const _R = list => list.map(_hex);
  const _ramps = o => Object.keys(o).reduce((a, k) => { a[k] = _R(o[k]); return a; }, {});
  const _BASE = _ramps(_D.base);
  const _FAMILY_PAL = Object.keys(_D.families).reduce((a, f) => { a[f] = _ramps(_D.families[f]); return a; }, {});
  const _DESERT = _ramps(_D.desert);
  const _KITS = _D.builds;

  // A family's palette on a scene terrain. In the desert the grass and turf dry out
  // and a green yard turns to dust (P.desert).
  function _palette(family, terrain) {
    const P = Object.assign({}, _BASE, _FAMILY_PAL[family]);
    P.plasterCover = family === 'hellenistic' ? 0.82 : family === 'punic' ? 0.06 : 0.35;
    if (terrain === 'desert') {
      P.desert = true;
      P.grass = _DESERT.grass;
      P.turf = _DESERT.turf;
      if (family === 'gallic') P.yard = _FAMILY_PAL.punic.yard;
    }
    return P;
  }

  // Merlon / stake profile along the wall: extra height over the parapet at s.
  function _merlon(kind, s, lv) {
    switch (kind) {
      case 'stake':   return [1, 2, 1][s % 3];                     // pointed logs
      case 'palm':    return [1, 2, 2, 1][s % 4];                  // rounded palm trunks
      case 'ragged': {                                             // uneven Gallic logs
        const p = Math.floor(s / 3), t = s % 3;
        return Math.floor(_h2(p, 7, 31) * 3) + (t === 1 ? 2 : 1);
      }
      case 'plank':   return (s % 6) < 4 ? 3 : 0;                  // breastwork + crenels
      case 'square':  return lv >= 3 ? ((s % 7) < 4 ? 4 : 0) : ((s % 6) < 3 ? 3 : 0);
      case 'rough':   return (s % 6) < 3 ? 3 + Math.floor(_h2(Math.floor(s / 6), 3, 17) * 2) : 0;
      case 'stepped': return [1, 3, 4, 3, 1, 0, 0][s % 7];        // Eastern stepped merlons
    }
    return 0;
  }

  // ── Textures ────────────────────────────────────────────────────────────────
  // Colour of material m at a pixel. kind 0 = a top (u, v = ground x, y), 1 = a south
  // face (u = x, v = z, height above ground). lit: -2..2 from the slope (sun from the
  // south-west, so west- and south-facing slopes are bright). s = position along a
  // wall run (for posts and blocks). Faces sit a step darker than tops.
  function _tex(P, m, u, v, kind, lit, s, seed) {
    const n = _h2(u, v + kind * 977, seed);
    // Calm 4×4 patches of tone plus rare specks — per-pixel noise reads as sandpaper.
    const nz = _h2(u >> 2, (v >> 2) + kind * 977, seed + 1) - 0.5 + (n > 0.94 ? -0.8 : n < 0.04 ? 0.6 : 0);
    const base = (kind ? 2.1 : 3) + lit * 0.45;
    switch (m) {
      case 'earth': case 'mud':
        return _tone(P[m], base - 0.2 + nz * 0.9, u, v);
      case 'turf': {                                   // cut sods in a grid
        const joint = kind ? (v % 3 === 0 || (u + (v / 3 | 0) * 2) % 5 === 0) : (u % 5 === 0 || v % 3 === 0);
        return _tone(P.turf, base + nz * 0.8 - (joint ? 1.1 : 0), u, v);
      }
      case 'grass':
        return _tone(P.grass, base + nz * 1.3 - (n > 0.86 ? 1 : 0), u, v);
      case 'stake': case 'palm': {                     // upright logs: lit edge, dark seam
        const w = m === 'palm' ? 4 : 3, t = s % w;
        if (!kind) return _tone(P[m === 'palm' ? 'palm' : 'timber'], 3.6 + nz * 0.6, u, v);   // cut ends
        const ring = m === 'palm' && (v & 1);
        const shade = t === 0 ? 0.7 : t === w - 1 ? -0.9 : 0.1;
        return _tone(P[m === 'palm' ? 'palm' : 'timber'], base + shade + nz * 0.7 - (ring ? 0.5 : 0), u, v);
      }
      case 'plank': {                                  // horizontal boards
        if (!kind) return _tone(P.timber, base + 0.2 + nz * 0.5 - (v % 3 === 0 ? 0.8 : 0), u, v);
        const seam = v % 3 === 0, board = _h2(Math.floor(u / 9), Math.floor(v / 3), seed) - 0.5;
        return _tone(P.timber, base + board * 0.8 + nz * 0.4 - (seam ? 1.2 : 0), u, v);
      }
      case 'deck': {                                   // walkway boards across the wall
        const seam = (s % 4) === 0;
        return _tone(P.timber, base + 0.3 + nz * 0.5 - (seam ? 0.9 : 0), u, v);
      }
      case 'shingle': {
        const row = v % 2 === 0;
        return _tone(P.timber, base + 0.2 + nz * 0.5 - (row ? 0.8 : 0), u, v);
      }
      case 'stone': case 'rubble': {                   // irregular field stones
        const cw = 3, row = Math.floor(v / 2), off = (row * 2) % cw;
        const jointV = v % 2 === 0, jointU = ((u + off) % cw === 0) && _h2(Math.floor((u + off) / cw), row, seed) < 0.75;
        const blk = _h2(Math.floor((u + off) / cw), row, seed + 5) - 0.5;
        return _tone(P.stone, base + blk * 1.1 + nz * 0.4 - ((jointV || jointU) ? 1.1 : 0), u, v);
      }
      case 'ashlar': {                                 // dressed blocks, staggered courses
        if (!kind) {
          const j = (u % 6 === 0) || (v % 4 === 0);
          return _tone(P.stone, base + nz * 0.4 - (j ? 0.8 : 0), u, v);
        }
        const course = Math.floor(v / 4), off = (course & 1) * 4;
        const jointV = v % 4 === 0, jointU = (u + off) % 8 === 0;
        const blk = _h2(Math.floor((u + off) / 8), course, seed) - 0.5;
        const bevel = v % 4 === 3 ? 0.35 : 0;
        return _tone(P.stone, base + blk * 0.7 + bevel + nz * 0.3 - ((jointV || jointU) ? 1.1 : 0), u, v);
      }
      case 'murus': {                                  // murus gallicus: stone face, beam ends
        if (kind && v % 6 === 3 && (u + (Math.floor(v / 6) & 1) * 4) % 8 < 2) {
          return _tone(P.timber, 3.2 + ((u & 1) ? -0.6 : 0), u, v);
        }
        return _tex(P, 'stone', u, v, kind, lit, s, seed);
      }
      case 'brick': {                                  // mudbrick under a lime coat
        // The coat is whole except where it has spalled — in clusters, more often low
        // on a face. plasterCover: how much of it survives.
        const spall = _h2(u >> 3, v >> 2, seed + 9) * 0.7 + _h2(u >> 1, v >> 1, seed + 10) * 0.3
          + (kind ? Math.max(0, 6 - v) * 0.05 : 0);
        if (spall < (P.plasterCover || 0.35)) return _tone(P.plaster, base + nz * 0.4, u, v);
        const row = Math.floor(v / 2), joint = v % 2 === 0 || (u + (row & 1) * 2) % 4 === 0;
        return _tone(P.brick, base + nz * 0.5 - (joint ? 0.7 : 0), u, v);
      }
      case 'plaster': {
        const streak = kind && _h2(u, 3, seed) > 0.9 && n > 0.4;
        return _tone(P.plaster, base + nz * 0.4 - (streak ? 0.6 : 0), u, v);
      }
      case 'paving': {
        const j = ((u + (Math.floor(v / 4) & 1) * 3) % 6 === 0) || v % 4 === 0;
        return _tone(P.stone, base + 0.2 + nz * 0.5 - (j ? 0.9 : 0), u, v);
      }
      case 'tile': {                                   // pantiles: rows + ridged columns
        const row = v % 3 === 0, col = u % 3 === 0;
        return _tone(P.tile, base + 0.1 + nz * 0.4 - (row ? 0.9 : 0) - (col ? 0.35 : 0), u, v);
      }
      case 'thatch': {                                 // straw streaks running downslope
        const streak = _h2(u, 0, seed) - 0.5;
        return _tone(P.thatch, base + streak * 1.2 + nz * 0.4 - (v % 4 === 0 ? 0.4 : 0), u, v);
      }
      case 'canvas':
        return _tone(P.canvas, base + nz * 0.4 - (u % 4 === 0 ? 0.5 : 0), u, v);
      case 'timber':
        return _tone(P.timber, base + nz * 0.6 - (kind && u % 3 === 0 ? 0.8 : 0), u, v);
    }
    return _tone(P.stone, base, u, v);
  }

  // Season dressing over a material colour (winter snow on tops, spring moss low on
  // faces). Autumn leaves and summer dust live on the ground raster.
  // Snow lies in drifts: smooth patches with a 2-px ragged edge, never a dither.
  function _snowAt(x, y, cover, cell) {
    return _vn(x, y, cell || 9, 41) * 0.8 + _h2(x >> 1, y >> 1, 42) * 0.2 < cover;
  }
  function _season(P, season, c, x, y, z, kind, lit, h) {
    if (season === 'Winter' && !kind && h > 0 && lit >= -0.5) {
      if (_snowAt(x, y, 0.78)) return _tone(P.snow, 2.7 + lit * 0.3 + (_h2(x >> 2, y >> 2, 43) - 0.5) * 0.6, x, y);
    } else if (season === 'Spring' && kind && z < 3) {
      if (_h2(x, z, 47) < 0.35) return P.moss[(x + z) % 3];
    }
    return c;
  }

  // ── The heightfield renderer ────────────────────────────────────────────────
  // el = { x0, y0, x1, y1, hAt(x, y) → height (< 0 empty), paint(x, y, z, h, kind, lit),
  // slopeAt?(x, y), bandOf?(x) }. Columns paint north to south, so nearer ground
  // covers farther. Tops in the shadow of a taller cell of the same element (toward
  // the south-west sun) are darkened.
  //
  // Depth keys for strips: bandOf(x) splits the columns into bands, 'floor' (a walk
  // or bank — never hides a man standing on it, so keyed by the NEAREST ground row
  // a screen row shows) or 'raised' (keyed by the farthest). Per band and screen
  // row, `rowG` holds that key.
  const _SUN_X = -0.55, _SUN_Y = 0.3;     // ground step toward the sun per unit of height
  function _renderHF(el, padTop) {
    const w = el.x1 - el.x0, d = el.y1 - el.y0;
    const H = new Int16Array(w * d);
    let maxH = 0;
    for (let y = 0; y < d; y++) {
      for (let x = 0; x < w; x++) {
        const h = el.hAt(el.x0 + x, el.y0 + y);
        H[y * w + x] = h;
        if (h > maxH) maxH = h;
      }
    }
    const at = (x, y) => (x < el.x0 || x >= el.x1 || y < el.y0 || y >= el.y1)
      ? -1 : H[(y - el.y0) * w + (x - el.x0)];
    const r = _raster(el.x0, el.y0 - maxH - (padTop || 0), el.x1, el.y1);
    // Column bands (contiguous runs of the same bandOf) and their per-row keys.
    const bands = [];
    for (let x = el.x0; x < el.x1; x++) {
      const k = el.bandOf ? el.bandOf(x) : 'raised';
      const last = bands[bands.length - 1];
      if (last && last.kind === k) last.x1 = x + 1;
      else bands.push({ kind: k, x0: x, x1: x + 1, rowG: null });
    }
    bands.forEach(b => { b.rowG = new Int32Array(r.h).fill(b.kind === 'floor' ? 0x7fffffff : -1); });
    let band = bands[0];
    const mark = (sy, g) => {
      const i = sy - r.y0;
      if (i < 0 || i >= r.h) return;
      if (band.kind === 'floor') { if (g < band.rowG[i]) band.rowG[i] = g; }
      else if (g > band.rowG[i]) band.rowG[i] = g;
    };
    const inShadow = (x, y, h) => {
      for (let k = 1; k <= maxH - h; k++) {
        const hh = at(Math.round(x + _SUN_X * k), Math.round(y + _SUN_Y * k));
        if (hh > h + k) return true;
      }
      return false;
    };
    for (let x = el.x0; x < el.x1; x++) {
      if (x >= band.x1) band = bands.find(b => x >= b.x0 && x < b.x1);
      for (let y = el.y0; y < el.y1; y++) {
        const h = at(x, y);
        if (h < 0) continue;
        const hs = Math.max(0, at(x, y + 1));
        const hE = Math.max(0, at(x + 1, y)), hW = Math.max(0, at(x - 1, y));
        const hN = Math.max(0, at(x, y - 1));
        const lit = Math.max(-2, Math.min(2, (hE - hW) * 0.9 + (hN - hs) * 0.6));
        let c = el.paint(x, y, h, h, 0, lit);
        if (inShadow(x, y, h)) c = _scale(c, 0.66);
        _put(r, x, y - h, c);
        mark(y - h, y);
        for (let z = hs; z < h; z++) {
          // A one-step drop on a slope reads as more slope, not a wall.
          const slope = (h - hs === 1) && el.slopeAt && el.slopeAt(x, y);
          _put(r, x, y - z, el.paint(x, y, z, h, slope ? 0 : 1, slope ? lit : 0));
          mark(y - z, y);
        }
      }
    }
    r.maxH = maxH;
    r.heightAt = at;
    r.footY1 = el.y1;
    r.bands = bands;
    return r;
  }

  window.II = window.II || {};
  II.battleFortArt = Object.assign(II.battleFortArt || {}, {
    /** A culture family's look at a fort level on a terrain: { K (family kit), L (level kit), P (palette) }. */
    look: (family, lv, terrain) => {
      const fam = _KITS[family] ? family : FORT_CULTURES.fallback;
      return { K: _KITS[fam], L: _KITS[fam][Math.max(1, Math.min(3, lv || 1))], P: _palette(fam, terrain) };
    },
    kit: { merlon: _merlon, hex: _hex, scale: _scale, withAlpha: _withAlpha, dith: _dith, tone: _tone, h2: _h2, vn: _vn, vnField: _vnField,
      rand: _rand, raster: _raster, put: _put, rect: _rect, renderHF: _renderHF, tex: _tex, season: _season },
  });
})();

;
