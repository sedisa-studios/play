// ─────────────────────────────────────────────────────────────────────────────
// vignette-art.js — the pixel toolkit the event vignettes paint with (campaign map v2
// Phase 5b). II.vignetteArt.
// What "Siege begun" (siege-fx.js) and the diplomacy scenes (diplo-fx.js) share. Pure pieces
// painting into a battle-fort raster (II.battleFortArt.kit): a side's soldier and standard as
// on the campaign map (II.mapHosts — its kit, colours and standard by owner key), kneeling or
// facing left, the standard's ripple; a town by its builders' fort family at its fort level
// (its mound, houses behind the wall, three towers, the gate, a banner over it); the fields to
// the horizon, a meadow, a road, a tent with a pennant; a dusk grade. And the soft painting
// under and over the pixels on a canvas: the sky, sun, far ridge, haze, the live layer's
// whole art px, the vignette.
// Loads before siege-fx.js and diplo-fx.js; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const K = () => II.battleFortArt.kit;
  const pack = c => (0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  const unpack = n => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff];
  const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a == null ? 1 : +a.toFixed(3)) + ')';

  // ── people and standards (II.mapHosts' painters) ─────────────────────────────
  function mirror(sp) {
    const d = new Uint8ClampedArray(sp.data.length);
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
      const a = (y * sp.w + x) * 4, b = (y * sp.w + sp.w - 1 - x) * 4;
      for (let k = 0; k < 4; k++) d[b + k] = sp.data[a + k];
    }
    return { w: sp.w, h: sp.h, ax: sp.w - 1 - sp.ax, ay: sp.ay, data: d };
  }
  // A kneeling man: the legs and feet folded away (two rows), the body lowered to the ground.
  function kneel(sp) {
    const h = sp.h - 2, d = new Uint8ClampedArray(sp.w * h * 4);
    for (let y = 0; y < h; y++) {
      const src = y < h - 1 ? y : sp.h - 1;                  // keep the outline under the feet
      d.set(sp.data.subarray(src * sp.w * 4, (src + 1) * sp.w * 4), y * sp.w * 4);
    }
    return { w: sp.w, h, ax: sp.ax, ay: sp.ay - 2, data: d };
  }
  function stampSprite(r, sp, x0, y0) {
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
      const o = (y * sp.w + x) * 4;
      if (sp.data[o + 3] >= 128) K().put(r, x0 + x, y0 + y, pack([sp.data[o], sp.data[o + 1], sp.data[o + 2]]));
    }
  }
  // One of a side's soldiers (side: II.mapHosts.sideOf), feet at (x, b): its heavy kit, or
  // o.light (no shield, no crest) for a crowd or a work party; o.left faces left; o.kneel.
  function soldier(r, side, x, b, o) {
    o = o || {};
    const M = II.mapHosts, g = M._grid(16, 24), C = M._coloursOf(side.pal, side.map);
    const L = o.light ? Object.assign({}, side.look, { shield: null, crest: null }) : side.look;
    M._figure(g, L, C, 4, 20);
    let sp = M._finish(g, 7, 20, null);
    if (o.left) sp = mirror(sp);
    if (o.kneel) sp = kneel(sp);
    stampSprite(r, sp, x - sp.ax, b - sp.ay);
  }
  // A side's standard, its pole's foot at (x, b). → its cloth's px [x, y] (for ripple).
  function standard(r, side, x, b, furled) {
    const M = II.mapHosts, g = M._grid(14, 20), C = M._coloursOf(side.pal, side.map);
    M._standard(g, side.standard, C, 4, 18, !!furled);
    const sp = M._finish(g, 4 + (M.STANDARDS[side.standard] || M.STANDARDS.pennant).pole, 18, null);
    const x0 = x - sp.ax, y0 = b - sp.ay, cloth = [], same = (o, c) => sp.data[o] === c[0] && sp.data[o + 1] === c[1] && sp.data[o + 2] === c[2];
    stampSprite(r, sp, x0, y0);
    for (let y = 0; y < sp.h; y++) for (let i = 0; i < sp.w; i++) {
      const o = (y * sp.w + i) * 4;
      if (sp.data[o + 3] >= 128 && (same(o, C.v) || same(o, C.V))) cloth.push([x0 + i, y0 + y]);
    }
    return cloth;
  }
  // The cloth rippling: a band of shade travelling across it (phase 0, 1, 2 …) — live rects.
  function ripple(cloth, side, phase) {
    const C = II.mapHosts._coloursOf(side.pal, side.map);
    return cloth.map(([x, y]) => [x, y, 1, 1, ((x + y + phase) % 3) === 0 ? C.V : C.v]);
  }

  // ── places ───────────────────────────────────────────────────────────────────
  // A town (look: II.battleFortArt.look): its mound, houses behind the wall at its fort level,
  // three towers, the gate under the middle one (o.gateOpen: open), o.banner [cloth, trim]
  // (packed) over the gate. → the gate tower's top [x, y] (the banner's pole).
  function town(r, look, lv, tx, foot, seed, o) {
    o = o || {};
    const k = K(), { hex, tone, vn, put } = k;
    const P = look.P, L = look.L, ink = hex('#140e08');
    const stamp = src => { for (let j = 0; j < src.h; j++) for (let i = 0; i < src.w; i++) { const c = src.px[j * src.w + i]; if (c) put(r, src.x0 + i, src.y0 + j, c); } };
    for (let y = foot - 6; y < foot + 3; y++) for (let x = tx - 34; x <= tx + 34; x++) {
      if (((x - tx) / 34) ** 2 + ((y - foot - 3) / 9) ** 2 > 1) continue;
      put(r, x, y, tone(P.desert ? P.sand : P.earth, 1.8 + (vn(x, y, 4, seed) - 0.5), x, y));
    }
    const roofMat = look.K.camp === 'huts' ? 'thatch' : look.K.camp === 'flats' ? 'plaster' : 'tile';
    for (let i = 0; i < 6; i++) {
      const hx = tx - 18 + i * 7, hy = foot - 6 - (i % 2) * 2;
      stamp(k.renderHF({ x0: hx, y0: hy - 2, x1: hx + 5, y1: hy, hAt: (x, y) => roofMat === 'plaster' ? 4 : 3 + (y === hy - 2 ? 1 : 0),
        paint: (x, y, z, h, kind, lit) => k.tex(P, kind ? 'plaster' : roofMat, x, kind ? z : y, kind, lit, x, seed) }, 0));
    }
    const wallH = 4 + lv, wy1 = foot - 2, faceMat = z => (lv === 1 ? L.upper : (z < 2 ? L.foot : L.upper));
    stamp(k.renderHF({ x0: tx - 24, y0: wy1 - 3, x1: tx + 25, y1: wy1, hAt: x => wallH + (k.merlon(L.merlon, x - tx + 24, 3) > 0 ? 1 : 0),
      paint: (x, y, z, h, kind, lit) => k.tex(P, kind ? faceMat(z) : L.walk, x, kind ? z : y, kind, lit, x, seed + 1) }, 0));
    const tw = L.tower;
    let gateTop = null;
    [-24, -1, 21].forEach((ox, i) => {
      const x0 = tx + ox, flat = tw.roof === 'flat', tH = wallH + 5;
      stamp(k.renderHF({ x0, y0: wy1 - 4, x1: x0 + 5, y1: wy1 + 1,
        hAt: (x, y) => flat ? tH + ((x === x0 || x === x0 + 4) ? 1 : 0) : tH + Math.max(0, 2 - Math.max(Math.abs(x - x0 - 2), Math.abs(y - wy1 + 2))),
        paint: (x, y, z, h, kind, lit) => k.tex(P, !kind ? (flat ? 'paving' : tw.roofMat) : (z >= tH ? (flat ? tw.body : tw.roofMat) : tw.body), x, kind ? z : y, kind, lit, x, seed + 2) }, 0));
      if (i === 1) {                                            // the gate under the middle tower
        k.rect(r, x0 + 1, wy1 - 3, 3, 3, o.gateOpen ? hex('#2a1c10') : ink);
        gateTop = [x0 + 2, wy1 - tH - 3];
        if (o.banner) {
          for (let j = 0; j < 4; j++) put(r, x0 + 2, wy1 - tH - 3 - j, ink);
          k.rect(r, x0 + 3, wy1 - tH - 6, 3, 2, o.banner[0]);
          put(r, x0 + 4, wy1 - tH - 6, o.banner[1]);
        }
      }
    });
    return gateTop;
  }
  // The fields from the horizon hz down to y1: cropland in furrows, ploughland, pasture, balks
  // between the plots (sand and scrub in the desert); snow(x, y, cover) → true where it lies.
  function fields(r, P, hz, y1, seed, season, snow) {
    const { tone, vn, h2, put } = K(), autumn = season === 'Autumn', ground = P.desert ? P.sand : P.grass;
    for (let y = hz - 3; y < y1; y++) {
      const d = (y - hz + 3) / (y1 - hz + 3), rowH = 3 + d * 12, row = Math.floor(Math.pow(y - hz + 3, 0.78) / 2.2);
      for (let x = 0; x < r.w; x++) {
        const plot = Math.floor((x + row * 37) / (24 + d * 30)), kind = h2(plot, row, seed + 3), n = vn(x, y, 6, seed + 5) - 0.5;
        let c;
        if (P.desert) {
          c = tone(P.sand, 2.4 + n * 0.8 - d * 0.4, x, y);
          if (h2(x >> 1, y >> 1, seed + 7) > 0.97) c = P.grass[1];                  // scrub
        } else if (kind < 0.3) {                                     // cropland, in furrows
          const furrow = (y % Math.max(2, Math.round(rowH / 3))) === 0;
          c = tone(autumn ? P.thatch : P.turf, 2.6 + n * 0.5 - (furrow ? 0.8 : 0), x, y);
        } else if (kind < 0.5) {                                     // ploughed
          const furrow = (y % 2) === 0;
          c = tone(P.earth, 2.2 + n * 0.5 - (furrow ? 0.7 : 0), x, y);
        } else {                                                     // pasture
          c = tone(ground, 2.2 + n * 0.9 - d * 0.3, x, y);
        }
        if (!P.desert && (x + row * 37) % Math.round(24 + d * 30) === 0) c = tone(ground, 1.0, x, y);   // balks
        if (snow && snow(x, y, 0.62)) c = tone(P.snow, 2.2 + n, x, y);
        put(r, x, y, c);
      }
    }
  }
  // A meadow from y0 down: grass in two tones, darker tufts, a few flowers (sand in the desert).
  function meadow(r, P, y0, seed) {
    const { hex, tone, vn, h2, put } = K(), g = P.desert ? P.sand : P.grass;
    for (let y = y0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      const n = vn(x, y, 7, seed + 21) - 0.5, d = (y - y0) / (r.h - y0);
      let c = tone(g, 2.3 + n * 1.1 - d * 0.5, x, y);
      if (!P.desert && h2(x, y, seed + 22) > 0.93) c = tone(g, 0.9, x, y);                  // a tuft
      else if (!P.desert && h2(x, y, seed + 24) > 0.995) c = hex(h2(x, y, 3) > 0.5 ? '#e8d880' : '#d8a0b8');   // flowers
      put(r, x, y, c);
    }
  }
  // A road from (x0, y0) to (x1, y1), widening from w0 to w1 toward the viewer, rutted. → its
  // point at t (0 at the start).
  function road(r, P, x0, y0, x1, y1, seed, w0, w1) {
    const { tone, h2, put } = K(), at = t => ({ x: x0 + (x1 - x0) * t * t, y: y0 + (y1 - y0) * t });
    for (let s = 0; s <= 400; s++) {
      const t = s / 400, p = at(t), half = w0 + t * (w1 - w0);
      for (let k = -Math.ceil(half); k <= Math.ceil(half); k++) {
        const x = Math.round(p.x + k), y = Math.round(p.y), rut = Math.abs(Math.abs(k) - half * 0.5) < 0.5 && t > 0.3;
        put(r, x, y, tone(P.desert ? P.sand : P.earth, (P.desert ? 1.8 : 2.4) - (rut ? 0.8 : 0) + (h2(x, y, seed + 11) - 0.5) * 0.5, x, y));
      }
    }
    return at;
  }
  // A tent, gable-end on, its canvas; cloth (rgb): a pennant in the side's colour on its pole.
  function tent(r, P, cx, by, w, seed, season, cloth) {
    const k = K(), half = Math.round(w / 2), d = Math.max(5, Math.round(w * 0.6));
    const tr = k.renderHF({ x0: cx - half, y0: by - d, x1: cx + half + 1, y1: by, hAt: x => Math.max(1, Math.round((w * 0.55) * (1 - Math.abs(x - cx) / (half + 0.5)))),
      paint: (x, y, z, h, kind, lit) => k.season(P, season, k.tex(P, 'canvas', x, kind ? z : y, kind, lit, x, seed + 23), x, y, z, kind, lit, h) }, 0);
    for (let j = 0; j < tr.h; j++) for (let i = 0; i < tr.w; i++) { const c = tr.px[j * tr.w + i]; if (c) k.put(r, tr.x0 + i, tr.y0 + j, c); }
    if (cloth) {
      const ink = k.hex('#140e08');
      for (let j = 0; j < 5; j++) k.put(r, cx, tr.y0 + 3 - j, ink);
      k.rect(r, cx + 1, tr.y0 - 1, 3, 2, pack(cloth));
    }
    return tr;
  }
  // Every px of the raster times mul [r, g, b] (dusk).
  function grade(r, mul) {
    for (let i = 0; i < r.px.length; i++) if (r.px[i]) { const c = unpack(r.px[i]); r.px[i] = pack(c.map((v, k) => Math.round(v * mul[k]))); }
  }

  // ── the soft painting, on a canvas in view px ──────────────────────────────
  // sc: { r (raster), hz (art px), seed, sky: { top, bottom, ridge, sun: [x, y, radius, rgb, alpha] },
  // haze: { c, a } }; S view px per art px. The sky, the sun's glow, the far ridge, the pixels
  // (nearest-neighbour), the haze over the horizon.
  function paintBase(ctx, sc, W, H, S) {
    const hz = sc.hz * S, sky = sc.sky;
    const g = ctx.createLinearGradient(0, 0, 0, hz + 8);
    g.addColorStop(0, sky.top); g.addColorStop(1, sky.bottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (sky.sun) {
      const [sx, sy, sr, c, a] = sky.sun, rg = ctx.createRadialGradient(sx, sy, 4, sx, sy, sr);
      rg.addColorStop(0, rgba(c, a)); rg.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = rg; ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    }
    const ry = x => (hz - 14) + Math.sin(x * 0.017 + sc.seed) * 8 + Math.sin(x * 0.051) * 3;
    ctx.fillStyle = sky.ridge;
    ctx.beginPath(); ctx.moveTo(0, hz + 4);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, ry(x));
    ctx.lineTo(W, hz + 4); ctx.closePath(); ctx.fill();
    const pc = document.createElement('canvas');
    pc.width = sc.r.w; pc.height = sc.r.h;
    pc.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(sc.r.px.buffer), sc.r.w, sc.r.h), 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pc, 0, 0, sc.r.w * S, sc.r.h * S);
    if (sc.haze) {
      const hzc = sc.haze.c, y0 = hz - 80, y1 = hz + 60, hg = ctx.createLinearGradient(0, y0, 0, y1);
      const c = [parseInt(hzc.slice(1, 3), 16), parseInt(hzc.slice(3, 5), 16), parseInt(hzc.slice(5, 7), 16)];
      hg.addColorStop(0, rgba(c, 0)); hg.addColorStop(0.55, rgba(c, sc.haze.a)); hg.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = hg; ctx.fillRect(0, y0, W, y1 - y0);
    }
  }
  // The live layer: rects [x, y, w, h, rgb, alpha] in art px.
  function drawLive(ctx, rects, S) {
    for (const [x, y, w, h, c, a] of rects) { ctx.fillStyle = rgba(c, a); ctx.fillRect(x * S, y * S, w * S, h * S); }
  }
  function vignette(ctx, W, H, a) {
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.55, W / 2, H / 2, H * 1.05);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,' + a + ')');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  II.vignetteArt = Object.assign(II.vignetteArt || {}, {
    pack, unpack, mirror, kneel, stampSprite, soldier, standard, ripple,
    town, fields, meadow, road, tent, grade,
    paintBase, drawLive, vignette,
  });
})();
