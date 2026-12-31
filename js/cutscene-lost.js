// cutscene-lost.js — Cutscenes v2: the campaign lost, the exodus (the burning city, its people on the road).
// Ported from docs/mockups/cutscenes-v2/mock-exodus.js (the mock-up, kept as the record); played by js/cutscene.js,
// which loads this file on first need. Edit here from now on.
(function () {
  'use strict';
  const Q = II.cutsceneKit, { canvas, px, rng, shade } = Q;
  const SW = 1000, SH = 562, HZ = 300, N = 3, FOCAL = 866, EYE = 0.6, WALL = 302;   // the scene; the horizon at a man's height; the town shrunk by N; the lens; the eye's height (m); the city's wall foot
  const TL = { look: 3500, plant: 4300, planted: 4800, leave: 5200, cut1: 3000, cut2: 6000, end: 10200, close: 10300, loop: 11500 };
  const SHOT_W = { 1: 321, 2: 193, 3: 482 };

  function townOf(fid) {
    const Nd = typeof NODES !== 'undefined' ? NODES : [], seat = factionCapitalRegion(fid), own = seat && Nd.find(n => n.id === seat.id);
    return own || seat || Nd.find(n => n.owner === fid && n.capital) || Nd.find(n => n.owner === fid) || null;
  }
  const colours = fid => { const f = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].fill) || 'rgba(168,48,42,1)', m = f.match(/\d+/g).map(Number);
    return { cloth: '#' + m.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join(''), trim: '#e0b84a' }; };
  /** Your city on the horizon, burning: the storm's picture (its storm stage, no sky), shrunk by N, each pixel the mean
   *  of its N × N; only its near quarter and its wall (seen from the ground, the rest is hidden behind); its wall's foot
   *  on the horizon. */
  function farTown(fid, node) {
    const W = SW * N, cam = II.siegeScene.build({ width: W, height: SH, town: II.siegeScene.townOf(fid), flag: fid, seed: 11, lvl: Math.max(1, Math.min(3, (node && node.fort) || 2)),
      land: II.siegeScene.landOf(node), atmo: { season: 'Autumn', weather: 'clear', light: 'dusk' }, works: 'none', stage: 'storm', near: 1000 }, 'one');
    const big = canvas(W, SH);
    II.siegeScene.draw(big.getContext('2d'), cam, 0);
    const y0 = Math.max(0, cam.WY - 225), cut = cam.WY + 6, src = big.getContext('2d').getImageData(0, y0, W, cut - y0).data, w = Math.floor(W / N), h = Math.floor((cut - y0) / N), img = new ImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = ((y * N + j) * W + x * N + i) * 4, al = src[k + 3]; r += src[k] * al; g += src[k + 1] * al; b += src[k + 2] * al; a += al; }
      if (a < 255 * N * N * 0.5) continue;
      const o = (y * w + x) * 4; img.data[o] = r / a; img.data[o + 1] = g / a; img.data[o + 2] = b / a; img.data[o + 3] = 255;
    }
    const cv = canvas(w, h); cv.getContext('2d').putImageData(img, 0, 0);
    return { cv, top: WALL - h, wallTop: WALL - (cam.S.WHm * II.siegeScene.PX) / N };
  }

  // ── the field, seen from a man's height: rows by depth; the road across the view, and the way down from the gate ─
  const yOfZ = z => HZ + FOCAL * EYE / z, pxm = y => (y - HZ) / EYE;
  const BAND = yOfZ(50);                                          // the road across the view, 50 m off: where the people walk, true to size
  function ground(g, S) {
    for (let y = Math.round(BAND - 6); y <= Math.round(BAND + 5); y++) for (let x = 0; x < SW; x++) { const h = ((x * 73856093) ^ (y * 19349663)) >>> 0; px(g, x, y, 1, 1, h % 7 === 0 ? '#4e4030' : h % 5 === 0 ? '#6a563e' : '#5c4a36'); }
    for (let y = WALL; y < BAND - 6; y++) {                       // the way from the gate, widening as it comes
      const u = (y - WALL) / (BAND - 6 - WALL), half = 2 + u * 22, cx = SW / 2 + u * 60;
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) { const h = ((x * 83492791) ^ (y * 2654435761)) >>> 0; px(g, x, y, 1, 1, h % 6 === 0 ? '#4e4030' : '#5c4a36'); }
    }
  }
  /** A far figure, its height by its row: head, body, legs, a step; a bundle sometimes. */
  function tiny(g, x, foot, h, c, step, bundle) {
    h = Math.max(4, Math.round(h));
    const lh = Math.max(2, Math.round(h * 0.42)), bh = Math.max(1, Math.round(h * 0.4)), bw = Math.max(2, Math.round(h * 0.24)), hh = Math.max(1, Math.round(h * 0.16)), s = step ? 1 : 0;
    px(g, x - 1, foot - lh, 1, lh - s, '#3a2e24'); px(g, x + (bw > 2 ? 1 : 0), foot - lh + s, 1, lh - s, '#3a2e24');
    px(g, x - (bw >> 1), foot - lh - bh, bw, bh, c.cloth); px(g, x - (hh >> 1), foot - lh - bh - hh, hh, hh, c.skin);
    if (bundle) px(g, x + (bw >> 1), foot - lh - bh, Math.max(1, Math.round(h * 0.2)), Math.max(1, Math.round(h * 0.25)), '#8a7a5a');
  }
  /** A tongue of fire over the city: tall, flickering, yellow at its root, red at its tips. */
  function blaze(g, x, base, hgt, wid, t, seed) {
    for (let i = 0; i < wid; i++) {
      const u = i / (wid - 1) - 0.5, hh = Math.max(2, Math.round(hgt * (1 - Math.abs(u) * 1.4) * (0.7 + 0.3 * Math.sin(t / 90 + seed * 7 + i * 1.3))));
      for (let j = 0; j < hh; j++) { const k = j / hh; px(g, x + i, base - j, 1, 1, k < 0.3 ? '#ffe68a' : k < 0.6 ? '#ffaa3a' : k < 0.85 ? '#e8602a' : '#a8301e'); }
    }
  }

  function build(you, them) {
    const node = townOf(you), R = rng(47), F = Q.folkOf(you);
    const folk = kind => { const b = { kind, skin: Q.pick(R, F.skin), hair: Q.pick(R, F.hair), cloth: Q.pick(R, F.tunic) };
      return kind === 'woman' ? Object.assign(b, { cloth: Q.pick(R, F.palla) }, F.woman(R, F)) : kind === 'elder' ? Object.assign(b, { hair: F.grey }, F.elder(R, F), { hold: 'staff', arms: 'half' }) : kind === 'child' ? b : Object.assign(b, F.man(R, F), { kind: 'man', hold: null }); };
    // the column along the road, leftward, one pace, each 26 px behind the one before (never in another): families,
    // elders, bundles; a man carrying his father, leading his boy; soldiers without their standards
    const kinds = ['soldier', 'man', 'woman', 'child', 'elder', 'man', 'woman', 'aeneas', 'man', 'elder', 'woman', 'child', 'soldier', 'man', 'woman', 'man', 'elder', 'woman'];
    const col = kinds.map((kind, i) => kind === 'aeneas' ? { kind, off: i * 26, man: folk('man'), father: Object.assign(folk('elder'), { hold: null, arms: 'down' }), boy: folk('child') }
      : kind === 'soldier' ? Object.assign({ kind, off: i * 26 }, Q.weighted(R, Q.unitsOf(you).foot)) : { kind, off: i * 26, spec: folk(kind), bundle: kind === 'man' && R() < 0.7 });
    const down = Array.from({ length: 9 }, (_, i) => ({ at: i / 9, c: { skin: Q.pick(R, F.skin), hair: Q.pick(R, F.hair), cloth: Q.pick(R, R() < 0.5 ? F.tunic : F.palla) }, bundle: R() < 0.4, phase: R() }));
    return { you, them, node, town: node ? node.name : Q.nameIn(you, true), col, down, bearer: Object.assign(folk('man'), { arms: 'half' }), mine: colours(you),
      opts: { width: SW, height: SH, terrainType: 'plain', sceneTerrain: II.terrain.themeOf(II.terrain.of(node).cover), season: 'Autumn', light: 'dusk', seed: 19, horizonY: HZ, fieldTop: HZ + 4, fieldBottom: SH - 10,
        keepOut: [{ x0: 0, y0: HZ, x1: SW, y1: SH }] }, cv: canvas(SW, SH), wl: II.scene.weatherLook('clear', 'none') };
  }
  async function bake(S) {
    S.far = farTown(S.you, S.node);
    II.scene.prebake(S.opts);
    await II.cutsceneKit.frame();            // a frame for the card to paint; the backdrop is drawn below, at once
    const bg = canvas(SW, SH), g = bg.getContext('2d');
    g.imageSmoothingEnabled = false;
    II.scene.drawBackdrop(g, S.opts);
    g.drawImage(S.far.cv, 0, S.far.top);
    ground(g, S);
    S.bg = bg;
    const R = rng(53);                                            // the fires over the city, along its roofs behind the wall
    S.fires = Array.from({ length: 13 }, (_, i) => ({ x: 20 + i * 76 + Math.round(R() * 30), base: Math.round(S.far.wallTop - 2 - R() * 18), hgt: 14 + Math.round(R() * 26), wid: 5 + Math.round(R() * 7), seed: R() }));
  }

  function draw(S, t) {
    const g = S.cv.getContext('2d'), step = Math.floor(t / 230) % 2;
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
    g.drawImage(S.bg, 0, 0);
    // the fires over the city and their smoke, then the night over everything, then their light
    S.fires.forEach(fr => {                                       // the smoke: small puffs, many, rising and leaning into one column
      for (let i = 0; i < 18; i++) { const age = ((t / 6000 + i / 18 + fr.seed) % 1), r = 2 + Math.round(age * 7), sx = Math.round(fr.x + age * 60 + Math.sin(i * 2.3 + t / 900) * 3), sy = Math.round(fr.base - fr.hgt * 0.7 - age * 160); for (let j = -r; j <= r; j++) { const hw = Math.floor(Math.sqrt(r * r - j * j)); px(g, sx - hw, sy + j, hw * 2 + 1, 1, 'rgba(34,28,34,' + ((1 - age) * 0.34).toFixed(2) + ')'); } }
    });
    // your people, drawn on their own layer and darkened there, so they stand as silhouettes against the fire
    const L = S.layer || (S.layer = canvas(SW, SH)), drawFigures = g => {
      const figs = [], at = (y, fn) => figs.push({ y, fn }), sh = (x, y) => px(g, x - 5, y, 12, 1, 'rgba(10,8,14,0.4)');
      // the column along the road, walking left, one pace
      const head = 200 - 16 * t / 1000;                                // (its tail never reaches the standard-bearer, who stays behind)
      S.col.forEach(w => {
        const x = Math.round(head + w.off), y = Math.round(BAND), lift = step ? 1 : 0;
        if (x < -30 || x > SW + 30) return;
        if (w.kind === 'aeneas') at(y, () => { sh(x, y);
          Q.drawPerson(g, Q.person(Object.assign({}, w.father, { kneel: true })), x + 5, y - 12 - lift, -1, 0);
          Q.drawPerson(g, Q.person(Object.assign({}, w.man, { arms: 'half', stride: step === 0 })), x, y, -1, lift);
          Q.drawPerson(g, Q.person(Object.assign({}, w.boy, { arms: 'up' })), x - 11, y + 1, -1, step ? 0 : 1); });
        else if (w.kind === 'soldier') at(y, () => Q.soldier(g, S.you, w.cls, x, y, { tier: w.tier, look: w.look, face: -1, frame: 'walk' + (Math.floor(t / 200 + w.off) % 4) }));
        else at(y, () => { sh(x, y); Q.drawPerson(g, Q.person(Object.assign({}, w.spec, { stride: step === 0 })), x, y, -1, lift); if (w.bundle) { px(g, x + 2, y - 24 - lift, 7, 6, '#8a7a5a'); px(g, x + 2, y - 24 - lift, 7, 1, '#a8987a'); } });
      });
      // the last standard-bearer, at the road's edge: he turns back to the city, drives the standard in, and goes
      const by = Math.round(BAND + 2), bx0 = 760, gone = t >= TL.leave, bx = gone ? bx0 - (t - TL.leave) / 1000 * 16 : bx0, plantAt = [bx0 + 7, by];
      at(by, () => {
        const face = t >= TL.look && !gone ? 1 : -1, P = Q.person(Object.assign({}, S.bearer, { arms: t >= TL.plant && t < TL.planted ? 'up' : 'half', stride: gone && step === 0 }));
        const sink = t < TL.plant ? 0 : Math.min(1, (t - TL.plant) / (TL.planted - TL.plant)) * 5, hand = Q.handAt(P, bx, by, face, 0);
        const base = t >= TL.planted ? plantAt : [hand[0], hand[1] + 12], top = [base[0], base[1] - 48 + sink];
        sh(bx, by);
        px(g, Math.round(top[0]), Math.round(top[1]), 2, Math.round(base[1] - top[1]), '#3a2a1c');
        S.cloth = { x: Math.round(top[0]) + 2, y: Math.round(top[1]) + 2 };   // (its cloth drawn after the dark: backlit, still its colour)
        px(g, Math.round(top[0]) - 1, Math.round(top[1]) - 3, 4, 3, S.mine.trim);
        Q.drawPerson(g, P, Math.round(bx), by, face, 0);
      });
      figs.sort((a, b) => a.y - b.y).forEach(f => f.fn());
      };
    const lg = L.getContext('2d'); lg.setTransform(1, 0, 0, 1, 0, 0); lg.imageSmoothingEnabled = false; lg.clearRect(0, 0, SW, SH);
    drawFigures(lg);
    lg.globalCompositeOperation = 'source-atop'; lg.fillStyle = 'rgba(22,12,16,0.8)'; lg.fillRect(0, 0, SW, SH); lg.globalCompositeOperation = 'source-over';
    II.scene.drawAtmosphere(g, { width: SW, height: SH, horizonY: HZ, sky: S.wl.sky, light: 'dusk', ambient: S.wl.ambient });
    g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(78,80,128)'; g.fillRect(0, 0, SW, SH); g.globalCompositeOperation = 'source-over';
    g.save();
    g.globalCompositeOperation = 'lighter';                       // the city's glow on the sky and on its smoke, strongest low (not on the road: your people stay dark against it)
    const sky = g.createLinearGradient(0, 40, 0, WALL); sky.addColorStop(0, 'rgba(255,80,20,0)'); sky.addColorStop(0.7, 'rgba(255,90,30,0.26)'); sky.addColorStop(1, 'rgba(255,120,40,0.42)');
    g.fillStyle = sky; g.fillRect(0, 40, SW, WALL - 40);
    S.fires.forEach(fr => { const r = fr.hgt * 2.4, gr = g.createRadialGradient(fr.x, fr.base - fr.hgt * 0.4, 1, fr.x, fr.base - fr.hgt * 0.4, r); gr.addColorStop(0, 'rgba(255,150,60,' + (0.4 * (0.85 + 0.15 * Math.sin(t / 110 + fr.x))).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,110,40,0)'); g.fillStyle = gr; g.fillRect(fr.x - r, fr.base - fr.hgt * 0.4 - r, 2 * r, 2 * r); });
    g.restore();
    g.globalCompositeOperation = 'source-over';
    S.fires.forEach(fr => { blaze(g, fr.x - fr.wid + 1, fr.base, fr.hgt * 0.6, fr.wid, t, fr.seed + 0.3); blaze(g, fr.x + fr.wid - 1, fr.base, fr.hgt * 0.75, fr.wid, t, fr.seed + 0.6); blaze(g, fr.x, fr.base, fr.hgt, fr.wid + 2, t, fr.seed); });
    g.drawImage(L, 0, 0);
    if (S.cloth) for (let j = 0; j < 15; j++) for (let i = 0; i < 12; i++) px(g, S.cloth.x + i, S.cloth.y + j + Math.round(Math.sin(i / 3 + t / 400) * (i / 12)), 1, 1, shade(j < 1 || j > 13 || i > 10 ? S.mine.trim : S.mine.cloth, i > 8 ? 0.85 : 0.6));
    return S.cv;
  }

  // ── the camera: each shot one whole-number zoom, held still ─────────────────────────────────────────────────
  const shotAt = t => (t < TL.cut1 ? 1 : t < TL.cut2 ? 2 : 3);
  function camera(S, t, cw, ch) {
    const shot = shotAt(t), floorK = Math.max(cw / SW, ch / SH), k = Math.max(Math.ceil(floorK), Math.round(cw / SHOT_W[shot]));
    const vw = cw / k, vh = ch / k;
    let x, y;
    if (shot === 1) { x = (SW - vw) / 2; y = 340 - vh; }                // the city burning, the first of them passing before it
    else if (shot === 2) { x = 760 - vw * 0.55; y = 334 - vh; }          // the standard-bearer looks back, plants it, goes
    else { x = (SW - vw) / 2; y = 372 - vh; }                           // the road before the burning city, the standard left standing
    x = Math.max(0, Math.min(SW - vw, x)); y = Math.max(0, Math.min(SH - vh, y));
    return { shot, k, x: Math.round(x * k), y: Math.round(y * k) };
  }

  const WORDS = {
    s1: n => n.town + ' burns. ' + n.T + (n.manyT ? ' have' : ' has') + ' taken it.',
    s2: n => 'The last standard of ' + n.y + ' is left standing before its walls.',
    s3: n => 'Its people go out into the night. ' + n.Y + (n.many ? ' are' : ' is') + ' no more.',
  };

  II.cutsceneKit.lost = { SW, SH, TL, build, bake, draw, camera, WORDS };
})();
