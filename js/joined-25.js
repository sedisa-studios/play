// js/naval-ship.js
/* ════════════════════════════════════════════════════════════════════════
   Imperium Invictum — NAVAL pixel-art renderer (battle screen)
   TRUE pixel art: every feature is placed on an art-pixel grid as crisp blocks
   / stepped diagonals (no anti-aliased curves, no gradients), then shown at
   `px` device-pixels per art-pixel. A navy's hull family (Roman, Punic,
   Hellenistic, Egyptian, Gallic, Parthian — naval-ship-hulls.js) paints the ship; its faction
   kit colours it. (The sea is battle-naval-scene.js.)
     window.NAVAL.ship(ctx,cx,cy,px,faceRight,kit,opts)
   ════════════════════════════════════════════════════════════════════════ */
(function (root) {
  const NAVAL = root.NAVAL || (root.NAVAL = {});
  NAVAL.HULLS = NAVAL.HULLS || {};

  NAVAL.KITS = {
    rome: {
      family: 'roman',
      hullDk:'#2a1709', hull:'#4a2e16', hullLt:'#6e4524', strake:'#8a6132', plank:'#1f1206', belly:'#1a0f06',
      ram:'#bd8a3c', ramHi:'#ecca78', oar:'#3c2710', oarBlade:'#6e4524',
      sailDk:'#b3301b', sailMd:'#9a2715', sailLt:'#ecdcbc', sailHi:'#fff4dc', sailShade:'#7c1e10',
      flag:'#cc2200', flagDk:'#8a1408', pole:'#caa85a', trim:'#e8c156', shield:'#c0301c', shieldRim:'#e8c156',
      skin:'#caa070', helm:'#d8c27a', emblem:'#e8c156',
    },
    syracuse: {
      family: 'hellenistic',
      hullDk:'#201a0a', hull:'#43331a', hullLt:'#665030', strake:'#7c6638', plank:'#171108', belly:'#120d06',
      ram:'#9aa0ac', ramHi:'#e6ecf4', oar:'#352a16', oarBlade:'#665030',
      sailDk:'#274ca6', sailMd:'#20408c', sailLt:'#dbe4f1', sailHi:'#ffffff', sailShade:'#173270',
      flag:'#2a52c8', flagDk:'#16277a', pole:'#cfd8e6', trim:'#cdd9ea', shield:'#274ca6', shieldRim:'#cdd9ea',
      skin:'#c89868', helm:'#c6d2e2', emblem:'#cdd9ea', gild:'#cdd9ea', canvas:'#dbe4f1',
    },
  };

  // hex → rgba string for cheap shading dabs
  function shade(hex, t) {
    const c = parseInt(hex.slice(1), 16); let r=(c>>16)&255,g=(c>>8)&255,b=c&255;
    if (t < 0) { r*=(1+t); g*=(1+t); b*=(1+t); } else { r+=(255-r)*t; g+=(255-g)*t; b+=(255-b)*t; }
    return `rgb(${r|0},${g|0},${b|0})`;
  }
  // Same maths, hex out — derived kit colours must stay hex because the painter
  // shade()s some of them again.
  function shadeHex(hex, t) {
    const m = /\d+,\d+,\d+/.exec(shade(hex, t))[0].split(',');
    return '#' + m.map(v => (+v).toString(16).padStart(2, '0')).join('');
  }

  // battle-graphics-v2 Phase 6: the hull family that builds a navy — the faction's own
  // entry, then its culture (NAVAL_CULTURES, data-game.js).
  NAVAL.familyFor = function (fid) {
    const T = root.NAVAL_CULTURES;
    if (!fid) return T.fallback;
    const fd = (typeof FACTION_DATA !== 'undefined') ? FACTION_DATA[fid] : null;
    return T.factions[fid] || (fd && fd.culture && T.cultures[fd.culture]) || T.fallback;
  };

  // battle-graphics-v2 B1: a kit per faction IDENTITY (FACTION_PAL key). The two
  // hand-tuned kits win; every other navy gets its family's timber (the Roman hull's
  // when the family has none of its own) with its own sail, flag, shields, trim and
  // crew from the land palette.
  const _derivedKits = {}, _prizeKits = {};
  NAVAL.kitFor = function (fid, builder) {
    if (builder && builder !== fid) return _prizeKit(fid, builder);
    if (NAVAL.KITS[fid]) return NAVAL.KITS[fid];
    if (_derivedKits[fid]) return _derivedKits[fid];
    const US = root.UnitSprites;
    const p = US && US.paletteFor ? US.paletteFor(fid, 'neutral') : null;
    if (!p) return NAVAL.KITS.rome;
    const family = NAVAL.familyFor(fid);
    const H = NAVAL.HULLS[family];
    _derivedKits[fid] = Object.assign({}, NAVAL.KITS.rome, H && H.timber, {
      family: family,
      sailDk: shadeHex(p.tunic, -0.12), sailMd: shadeHex(p.tunic, -0.25), sailShade: shadeHex(p.tunic, -0.40),
      flag: p.shield, flagDk: shadeHex(p.shield, -0.35),
      trim: p.accent, shield: p.shield, shieldRim: p.accent, emblem: p.accent,
      skin: p.skin, helm: p.helm,
    });
    return _derivedKits[fid];
  };
  // A ship taken by boarding (naval-v2.md §18): its builder's hull and timber, its new owner's sail, flags and crew.
  function _prizeKit(fid, builder) {
    const key = fid + '|' + builder;
    if (_prizeKits[key]) return _prizeKits[key];
    const own = NAVAL.kitFor(fid), made = NAVAL.kitFor(builder);
    if (made.family === own.family) return (_prizeKits[key] = own);
    const timber = {}, keys = Object.assign({}, NAVAL.HULLS.punic.timber, (NAVAL.HULLS[made.family] || {}).timber);
    Object.keys(keys).forEach(k => { if (made[k] != null) timber[k] = made[k]; });
    return (_prizeKits[key] = Object.assign({}, own, timber, { family: made.family }));
  }

  // ══ stepped pixel line ══
  function plot(b, x0, y0, x1, y1, col, th) {
    th = th || 1;
    x0|=0; y0|=0; x1|=0; y1|=0;
    let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy;
    for (;;) { b(x0, y0, th, th, col); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 > -dy) { err -= dy; x0 += sx; } if (e2 < dx) { err += dx; y0 += sy; } }
  }
  // Shared with the hull painters (naval-ship-hulls.js).
  NAVAL.art = { shade: shade, shadeHex: shadeHex, plot: plot };

  // ══ SHIP ═════════════════════════════════════════════════════════════════
  // grid: x→bow(+), y→down, origin at hull-centre waterline. The hull family
  // (NAVAL.HULLS[kit.family]) paints the art; the parts that hold still between
  // frames are baked once per kit at one canvas px per art px and blitted on the
  // grid, so a ship is a handful of drawImage calls rather than ~350 fillRects:
  //   oars  — by stroke (each oar's beat rounds to one of three positions)
  //   body  — hull, crew (by how many stand), the screens in front of them, rigging
  //   sail  — shifted by the billow
  //   flags — pennants + bow standard, by the flutter
  // The reflection, bow foam, fire, smoke and sinking churn stay live.
  // A kit with its sail wet through (opts.wet: a rainy sea, battle-weather.md §9d): the cloth darker
  // and duller; its own layers, cached like any kit's (a fleet wears two kits).
  const _wetKits = new WeakMap();
  function _wetKit(K) {
    let w = _wetKits.get(K);
    if (!w) {
      w = Object.assign({}, K);
      ['sailDk', 'sailMd', 'sailLt', 'sailHi', 'sailShade'].forEach(k => { if (typeof K[k] === 'string' && K[k][0] === '#') w[k] = shadeHex(K[k], -0.22); });
      _wetKits.set(K, w);
    }
    return w;
  }
  const _layers = new WeakMap();
  function _layer(K, H, key, dir, paint) {
    let m = _layers.get(K);
    if (!m) { m = new Map(); _layers.set(K, m); }
    const k = H.id + key + (dir > 0 ? '>' : '<');
    let L = m.get(k);
    if (!L) {
      const bx = H.box, w = bx[2] - bx[0], h = bx[3] - bx[1];
      const x0 = dir > 0 ? bx[0] : -bx[2], y0 = bx[1];
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const c = cv.getContext('2d');
      paint((gx, gy, gw, gh, col) => {
        const x = dir > 0 ? gx : -(gx + gw);
        c.fillStyle = col;
        c.fillRect(Math.round(x) - x0, Math.round(gy) - y0, Math.max(1, Math.round(gw)), Math.max(1, Math.round(gh)));
      });
      L = { cv: cv, x0: x0, y0: y0 };
      m.set(k, L);
    }
    return L;
  }
  function _blit(ctx, L, px, dx) {
    ctx.drawImage(L.cv, (L.x0 + dx) * px, L.y0 * px, L.cv.width * px, L.cv.height * px);
  }

  const OAR_SPLASH = 'rgba(236,246,247,0.75)';
  // A kit's hull family (also read by the studio card, splash-scene.js).
  NAVAL.hullFor = function (kit) { return NAVAL.HULLS[kit && kit.family] || NAVAL.HULLS.roman; };

  // Oar banks: each oar dips to one of three depths, odd and even oars in counter-beat.
  // `over` picks the banks drawn in front of the hull (an upper bank) or behind it.
  function _paintOars(b, K, H, tier, sEven, sOdd, over) {
    H.oars.forEach(bank => {
      if (!bank.over !== !over) return;
      const n = bank.n[tier - 1], step = bank.span / (n - 1);
      for (let i = 0; i < n; i++) {
        const x = bank.x0 + i * step;
        const bx = x + bank.dx, by = bank.py + bank.dy + ((i % 2) ? sOdd : sEven);
        plot(b, x, bank.py, bx, by, K.oar, 1);
        b(bx - 1, by, 2, 1, K.oarBlade);        // blade
        if (by === bank.py + bank.dy + 2) { b(bx - 2, by - 1, 1, 1, OAR_SPLASH); b(bx + 1, by - 1, 1, 1, OAR_SPLASH); }   // the catch
      }
    });
  }

  // A marine (small pixel figure on deck), drawn bow-forward: `gy` is the helmet row.
  // The family's crew `hat` adds a crest or a cone.
  function _marine(b, K, gx, gy, missile, hat) {
    b(gx, gy, 3, 1, K.helm);         // helmet
    if (hat === 'crest') b(gx + 1, gy - 1, 1, 1, K.flag);
    else if (hat === 'cone') b(gx + 1, gy - 1, 1, 1, K.helm);
    b(gx, gy + 1, 3, 2, K.skin);     // head/face
    b(gx, gy + 3, 3, 2, K.shield);   // torso (faction tunic)
    const wx = gx + 3;
    if (missile) {
      // archer drawing a bow (curved stave + nocked arrow)
      b(wx, gy - 1, 1, 6, K.pole);
      b(wx + 1, gy - 1, 1, 1, K.pole);
      b(wx + 1, gy + 4, 1, 1, K.pole);
      b(gx - 1, gy + 2, 1, 1, '#cfd8df');
    } else {
      // marine with a couched spear (boarder)
      b(wx, gy + 2, 1, 3, K.trim);
      plot(b, wx, gy - 1, wx, gy + 5, K.pole, 1);
      b(wx, gy - 2, 1, 1, '#cfd8df');
    }
  }
  function _paintCrew(b, K, H, spots, alive, missile) {
    const gy = H.crew.y;
    for (let i = 0; i < alive; i++) _marine(b, K, spots[i], gy, missile, H.crew.hat);
    // fallen crew slumped on deck
    for (let i = alive; i < spots.length; i++) { b(spots[i] - 1, gy + 4, 4, 1, K.shield); b(spots[i], gy + 3, 2, 1, K.skin); }
  }

  // Pennants at the masthead — one streamer per tier (rank marker) — and the bow standard.
  function _paintFlags(b, K, H, tier, w2) {
    const P = H.pennant;
    for (let s = 0; s < tier; s++) {
      const yy = P.y + s * 2;
      b(P.x, yy, 7 - s, 1, K.flag);
      b(P.x + 5, yy + w2, 6 - s, 1, s === 0 ? K.flag : K.flagDk);
      b(P.x + 9, yy - 1 + w2, 4 - s, 1, K.flagDk);
    }
    const S = H.standard;
    if (!S) return;
    b(S.x, S.y, 1, 6, K.pole);
    b(S.x + 1, S.y, 4, 1, K.flag);
    b(S.x + 1, S.y + 1 + w2, 4, 1, K.flag);
    b(S.x + 2, S.y + 2, 3, 1, K.flagDk);
  }

  // DAMAGE: fire (burning / sinking). Flames are rising embers: each licks up from
  // the deck (yellow core → orange → red → dark ember), bigger at the base, wobbling
  // as it climbs. Slow time base so it flickers like a real fire, not a strobe. No
  // solid glow block.
  function _paintFire(b, F, ft, frame, sb) {
    const sp = (sb * 100) | 0;
    const N = Math.round(26 * ft);
    for (let i = 0; i < N; i++) {
      const life = ((frame * 1.6 + i * 53 + sp) % 96) / 96;        // 0 base → 1 top
      const baseX = F.x0 + ((i * 37) % F.w);                        // spread along the deck
      const fx = baseX + Math.sin(frame * 0.05 + i * 1.7) * 4 * life;
      const fy = F.deck - life * 32;                                // rises from the deck up
      const sz = life < 0.32 ? 2 : 1;                               // fatter at the base
      const col = life < 0.24 ? '#ffe24a' : life < 0.52 ? '#ff7a1a' : life < 0.8 ? '#cc2e0c' : '#7a2a14';
      b(fx, fy, sz, sz, col);
    }
    // a steady flame clinging to the stern (back) — a persistent "this ship is
    // burning" beacon that holds in place while the deck embers rise and fade.
    for (let i = 0; i < 7; i++) {
      const fl = Math.sin(frame * 0.16 + i * 1.2 + sb) * 0.5 + 0.5;   // 0..1 flicker
      const yy = F.deck - i * 1.3 - fl * 2.2;
      const xx = F.stern + Math.sin(frame * 0.10 + i * 0.8) * 1.2;
      const col = i < 2 ? '#ffe24a' : i < 4 ? '#ff7a1a' : i < 6 ? '#cc2e0c' : '#7a2a14';
      const z = i < 3 ? 2 : 1;
      b(xx, yy, z, z, col);
    }
  }

  // A beached ship's sail furled along its yard, its gaskets tied round it.
  function _paintFurled(b, K, H) {
    const F = H.furl, x0 = F[0], w = F[1], y = F[2];
    b(x0 - 2, y, w + 4, 1, shade(K.hull, -0.3));                                 // the yard
    for (let i = 0; i < w; i += 3) b(x0 + i, y + 1, 3, 2, (i / 3) % 2 ? K.sailLt : K.sailDk);
    b(x0, y + 3, w, 1, shade(K.sailDk, -0.3));                                   // the bundle's underside
    for (let i = 4; i < w - 2; i += 8) b(x0 + i, y + 1, 1, 2, K.hullDk);
  }

  // opts: frame, sb (phase seed), bob, alpha, type ('missile' | assault), tier (1
  // Bireme, 2 Trireme, 3 Quinquereme), crewFrac, fireT, sinkProg; beached (run up on a
  // beach: oars shipped, sail furled, no bob, no reflection or bow foam).
  NAVAL.ship = function (ctx, cx, cy, px, faceRight, kit, opts) {
    opts = opts || {};
    const K = kit, H = NAVAL.hullFor(K);
    const frame = opts.frame || 0, sb = opts.sb || 0;
    const missile = opts.type === 'missile';
    const tier = Math.max(1, Math.min(3, opts.tier || 1));
    const dir = faceRight ? 1 : -1;
    const sinkP = opts.sinkProg || 0;
    const baseA = (opts.alpha == null ? 1 : opts.alpha) * (1 - sinkP * 0.82);
    const beached = !!opts.beached;
    const bobY = beached ? 0 : Math.round(Math.sin(frame * 0.035 + sb) * (opts.bob == null ? 1.2 : opts.bob));
    const ox = Math.round(cx / px) * px, oy = Math.round(cy / px) * px + (bobY + Math.round(sinkP * 7)) * px;
    const rk = (missile ? 'm' : 'a') + tier;
    const o = { missile: missile, tier: tier, dir: dir };

    // draw in a translated/rotated frame so a sinking hull can list & settle
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(ox, oy);
    if (sinkP > 0) ctx.rotate(dir * sinkP * 0.2);
    ctx.globalAlpha = baseA;
    // live block painter (mirrors x for left-facing ships, snaps to grid)
    const b = (gx, gy, gw, gh, col) => {
      const x = dir > 0 ? gx : -(gx + gw);
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x) * px, Math.round(gy) * px, Math.max(1, Math.round(gw)) * px, Math.max(1, Math.round(gh)) * px);
    };

    const beat = Math.sin(frame * 0.06 + sb) * 0.5 + 0.5;
    const sOdd = Math.round(beat * 2), sEven = Math.round((1 - beat) * 2);
    const stroke = tier + '' + sEven + sOdd;
    if (!beached) {
      // reflection (simple dim mirror of hull)
      ctx.globalAlpha = baseA * 0.12;
      b(H.refl[0], H.refl[1], H.refl[2], H.refl[3], K.hull);
      ctx.globalAlpha = baseA;
      _blit(ctx, _layer(K, H, 'o' + stroke, dir, bb => _paintOars(bb, K, H, tier, sEven, sOdd, false)), px, 0);
      H.foam.forEach(f => b(f[0], f[1], f[2], 1, f[3]));
    }

    const spots = missile ? H.crew.missile : H.crew.assault;
    const alive = Math.round(spots.length * (opts.crewFrac == null ? 1 : opts.crewFrac));
    _blit(ctx, _layer(K, H, 'b' + rk + alive, dir, bb => {
      H.hull(bb, K, o);
      _paintCrew(bb, K, H, spots, alive, missile);
      if (H.front) H.front(bb, K, o);
      H.rig(bb, K, o);
    }), px, 0);
    if (H.oarsOver && !beached) _blit(ctx, _layer(K, H, 'O' + stroke, dir, bb => _paintOars(bb, K, H, tier, sEven, sOdd, true)), px, 0);

    if (beached) _blit(ctx, _layer(K, H, 'F', dir, bb => _paintFurled(bb, K, H)), px, 0);
    else {
      const billow = Math.round(Math.sin(frame * 0.05 + sb) * 1.5);  // -1..+1 px sway (grid)
      const KS = opts.wet ? _wetKit(K) : K;
      _blit(ctx, _layer(KS, H, 's' + rk, dir, bb => H.sail(bb, KS, o)), px, dir * billow);
    }

    const w2 = Math.round(Math.sin(frame * 0.12 + sb) * 1);
    _blit(ctx, _layer(K, H, 'f' + tier + w2, dir, bb => _paintFlags(bb, K, H, tier, w2)), px, 0);

    if (opts.fireT > 0) _paintFire(b, H.fire, opts.fireT, frame, sb);
    // sinking foam churning over the waterline
    if (sinkP > 0) {
      const S = H.sinkFoam;
      for (let i = 0; i < S.n; i++) b(S.x0 + i * 4, Math.round(-2 + sinkP * 5), 3, 1, 'rgba(228,240,242,0.7)');
    }
    ctx.restore();
  };

})(window);

;
// js/naval-ship-hulls.js
/* ════════════════════════════════════════════════════════════════════════
   Imperium Invictum — naval hull families (battle-graphics-v2 Phase 6)
   One entry per family in NAVAL.HULLS, picked by kit.family (NAVAL.familyFor →
   NAVAL_CULTURES). Each family paints its static art with the block painter
   `b(gx, gy, gw, gh, col)` on the art grid — x→bow(+), y→down, origin at the
   hull-centre waterline — and naval-ship.js bakes it into layers:
     hull(b,K,o)   hull, deck works, ram / cutwater, stern + bow ornament
     front(b,K,o)  optional — screens / shields drawn in front of the crew
     rig(b,K,o)    mast + stays
     sail(b,K,o)   sail, emblem, yard (shifted by the billow)
   `o` = { missile, tier (1–3), dir }. The geometry the live parts read: `box`
   (art bounds of every layer), `oars` (banks; `over` draws a bank in front of the
   hull), `crew` (helmet row, spots per role, hat), `pennant`, `standard`, `fire`,
   `sinkFoam`, `refl` (its x span is the hull's), `foam`; and for the water life
   of naval v2's battle (removed) `deck` (the deck's row), `board` (where a boarding plank
   pivots) and `engine` (where a missile ship's bolts leave, from which tier); `furl`
   ([x0, w, yard row]) is where a beached ship's sail lies furled. `timber` is the family's wood, bronze and paint
   under the faction's colours (NAVAL.kitFor).
   ════════════════════════════════════════════════════════════════════════ */
(function (root) {
  const NAVAL = root.NAVAL || (root.NAVAL = {});
  NAVAL.HULLS = NAVAL.HULLS || {};
  const A = NAVAL.art;
  const shade = A.shade, plot = A.plot;
  const BOX = [-40, -48, 50, 12];
  const EYE = '#f0ece0', PUPIL = '#1a1410', SUN = '#c8401c';
  const SEAM = 'rgba(20,10,4,0.18)', SHEEN = 'rgba(255,250,235,0.14)';
  const LIT = 'rgba(255,250,235,0.16)', DIM = 'rgba(20,10,4,0.22)';
  const FOAM_A = 'rgba(228,240,242,0.6)', FOAM_B = 'rgba(210,228,230,0.4)';

  const gild = K => K.gild || K.trim;
  // Hull rows [y, x0, len, kit colour key].
  const rows = (b, K, R) => R.forEach(r => b(r[1], r[0], r[2], 1, K[r[3]]));
  // A thick stepped curve through points; `th` per segment tapers it.
  function poly(b, pts, col, th) {
    for (let i = 1; i < pts.length; i++) plot(b, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], col, th[i - 1] || 1);
  }
  // Cloth light from the screen's left whichever way the ship faces.
  function sailLight(b, x0, w, y0, h, dir) {
    if (dir > 0) { b(x0, y0, 4, h, LIT); b(x0 + w - 5, y0, 5, h, DIM); }
    else         { b(x0, y0, 5, h, DIM); b(x0 + w - 4, y0, 4, h, LIT); }
  }
  function sailSeams(b, x0, w, y0, h) {
    b(x0, y0 + Math.round(h * 0.32), w, 1, SEAM);
    b(x0, y0 + Math.round(h * 0.68), w, 1, SEAM);
    b(x0, y0 + 1, w, 1, SHEEN);
  }
  function mast(b, K, x, top, foot, fore, aft) {
    b(x - 1, top, 2, foot - top, K.hullDk);
    b(x - 1, top, 1, foot - top, shade(K.hullDk, 0.25));
    plot(b, x, top + 1, fore, foot, shade(K.plank, 0.3), 1);     // forestay
    plot(b, x, top + 1, aft, foot, shade(K.plank, 0.3), 1);      // backstay
  }
  function cutwater(b, K, x) {
    b(x + 1, -1, 7, 1, shade(K.hull, 0.15));
    b(x - 1, 0, 10, 1, K.hull);
    b(x + 3, 1, 5, 1, shade(K.hull, -0.2));
  }

  // ── ROMAN — the trireme: planked hull, shield rack, corvus, curling aplustre,
  // striped sail with a laurel wreath (the original naval-ship.js art) ─────────
  const ROMAN_ROWS = [
    [-8, -24, 52, 'strake'], [-7, -26, 57, 'hullLt'], [-6, -27, 59, 'hull'],
    [-5, -27, 59, 'shield'],     // faction stripe band
    [-4, -27, 59, 'hull'], [-3, -26, 58, 'hull'], [-2, -25, 56, 'hullDk'], [-1, -23, 52, 'hullDk'],
    [0, -20, 46, 'belly'], [1, -16, 38, 'belly'], [2, -12, 29, 'belly'], [3, -7, 18, 'belly'],
  ];
  NAVAL.HULLS.roman = {
    id: 'roman', box: BOX,
    oars: [{ x0: -22, span: 44, n: [11, 13, 15], py: -1, dx: -5, dy: 7 }],
    crew: { y: -13, assault: [-18, -12, 13, 19], missile: [-7, -1, 5] },
    pennant: { x: 0, y: -41 }, standard: { x: 25, y: -16 }, deck: -8, board: { x: 22, y: -19 },
    engine: { x: 0, y: -23, tier: 3 },          // the ballista turret
    furl: [-21, 42, -39],
    fire: { x0: -16, w: 42, deck: -4, stern: -26, smokeX: -8 },
    sinkFoam: { x0: -22, n: 13 }, refl: [-26, 8, 56, 4],
    foam: [[30, 1, 8, FOAM_A], [26, 2, 10, FOAM_B]],
    hull(b, K, o) {
      rows(b, K, ROMAN_ROWS);
      // plank shadow + strake highlight
      b(-26, -7, 57, 1, shade(K.hullLt, 0.18));
      b(-25, -3, 56, 1, shade(K.hull, -0.3));
      b(-23, 0, 49, 1, shade(K.belly, -0.25));
      // shield rack along the gunwale
      for (let i = 0; i < 9; i++) {
        const sx = -22 + i * 6;
        b(sx, -10, 4, 3, (i % 2) ? K.shield : K.hullDk);
        b(sx + 1, -10, 2, 1, K.shieldRim);
        b(sx + 1, -9, 1, 1, K.trim);
      }
      b(-24, -8, 52, 1, shade(K.strake, -0.2));     // rail cap
      for (let i = 0; i < 12; i++) b(-22 + i * 4, -2, 2, 1, K.plank);   // oar ports
      if (!o.missile) {
        // assault ram — heavy bronze beak + proembolion, extended for higher tiers
        const reach = o.tier - 1;
        b(28, -1, 9 + reach, 1, K.ram);
        b(25, 0, 16 + reach, 1, K.ram);
        b(28, 1, 13 + reach, 1, K.ram);
        b(32, 2, 7 + reach, 1, K.ram);
        b(34 + reach, 0, 5, 1, K.ramHi);
        b(36 + reach, 1, 3, 1, K.ramHi);
        b(31, -6, 7, 2, K.ram);
        b(32, -6, 5, 1, K.ramHi);
        // boarding bridge (corvus) raised at the bow
        b(20, -20, 2, 12, shade(K.hull, 0.1));
        b(20, -21, 4, 2, K.trim);
        b(22, -19, 6, 1, shade(K.plank, 0.35));
        b(27, -20, 2, 2, K.hullDk);
      } else {
        // missile — light cutwater, archer platform amidships, ballista turret at tier 3
        b(26, -1, 8, 1, shade(K.hull, 0.15));
        b(24, 0, 11, 1, K.hull);
        b(28, 1, 6, 1, shade(K.hull, -0.2));
        b(-9, -16, 18, 4, shade(K.hull, 0.12));
        b(-9, -17, 18, 1, K.strake);
        for (let i = 0; i < 4; i++) b(-8 + i * 5, -18, 2, 1, K.hullDk);
        if (o.tier >= 3) { b(-2, -22, 4, 3, shade(K.hull, 0.2)); b(-2, -23, 4, 1, K.trim); }
      }
      // painted oculus (eye)
      b(21, -5, 3, 2, EYE);
      b(22, -4, 1, 1, PUPIL);
      // stern post + curling aplustre
      b(-28, -14, 3, 7, K.hull);
      b(-28, -15, 2, 1, K.hull);
      plot(b, -29, -16, -31, -20, K.hull, 1);
      b(-32, -20, 2, 1, K.trim);
      b(-31, -21, 2, 1, K.trim);
      b(-30, -19, 1, 1, K.trim);
      b(-29, -18, 1, 1, K.trim);
      // steering oar
      plot(b, -25, -5, -31, 3, K.oar, 1);
      b(-32, 3, 2, 2, K.oarBlade);
    },
    rig(b, K) { mast(b, K, 0, -40, -8, 26, -25); },
    sail(b, K, o) {
      const sx0 = -21, sw = 42, sy0 = -38, sh = 22;
      for (let i = 0; i < sw / 6; i++) b(sx0 + i * 6, sy0, 6, sh, (i % 2 === 0) ? K.sailDk : K.sailLt);
      sailLight(b, sx0, sw, sy0, sh, o.dir);
      b(sx0, sy0 + 7, sw, 1, SEAM);
      b(sx0, sy0 + 15, sw, 1, SEAM);
      b(sx0, sy0 + 1, sw, 1, SHEEN);
      b(sx0, sy0, sw, 2, shade(K.sailDk, -0.25));   // top reinforcement band
      // emblem — laurel wreath ring
      const ex = -1, ey = sy0 + 9;
      b(ex - 3, ey, 1, 4, K.emblem); b(ex + 5, ey, 1, 4, K.emblem);
      b(ex - 2, ey - 2, 6, 1, K.emblem); b(ex - 2, ey + 5, 6, 1, K.emblem);
      b(ex - 3, ey - 1, 1, 1, K.emblem); b(ex + 5, ey + 4, 1, 1, K.emblem);
      b(ex - 3, ey + 4, 1, 1, K.emblem); b(ex + 5, ey - 1, 1, 1, K.emblem);
      b(ex, ey + 1, 2, 2, shade(K.sailDk, -0.2));
      // yard over the sail top
      b(-23, -39, 46, 1, shade(K.hull, -0.3));
      b(-23, -39, 2, 1, K.hullDk); b(21, -39, 2, 1, K.hullDk);
    },
  };

  // ── PUNIC — long, low and black with pitch; the stern sweeps up into a tail that
  // curls forward over the deck, a carved horse's head crowns the stem (the
  // Phoenician hippos), round shields hang along the fighting deck over an open
  // rowing gallery, a needle ram; a plain sail bordered in cream with the sign
  // of Tanit ──────────────────────────────────────────────────────────────────
  const PUNIC_ROWS = [
    [-6, -26, 58, 'strake'], [-5, -28, 61, 'hullLt'],
    [-4, -29, 63, 'shield'],     // painted band
    [-3, -29, 63, 'hull'], [-2, -29, 62, 'hull'], [-1, -27, 59, 'hullDk'],
    [0, -25, 55, 'belly'], [1, -21, 47, 'belly'], [2, -16, 37, 'belly'], [3, -10, 24, 'belly'],
  ];
  NAVAL.HULLS.punic = {
    id: 'punic', box: BOX,
    timber: {
      hullDk: '#141012', hull: '#2a2324', hullLt: '#3e3436', strake: '#5a4838', plank: '#0c0a0a', belly: '#0c0909',
      ram: '#b07a34', ramHi: '#e2b86a', oar: '#3a2a18', oarBlade: '#5a4030', gild: '#d8b048',
    },
    oars: [
      { x0: -21, span: 40, n: [7, 8, 9], py: -2, dx: -4, dy: 8 },
      { x0: -23, span: 46, n: [8, 9, 10], py: -7, dx: -7, dy: 13, over: true },
    ],
    crew: { y: -15, hat: 'cone', assault: [-11, -5, 12, 18], missile: [-8, -2, 4] },
    pennant: { x: 0, y: -39 }, standard: null, deck: -9, board: { x: 27, y: -10 },
    furl: [-23, 46, -37],
    fire: { x0: -18, w: 46, deck: -5, stern: -27, smokeX: -8 },
    sinkFoam: { x0: -25, n: 15 }, refl: [-28, 8, 62, 4],
    foam: [[34, 1, 8, FOAM_A], [30, 2, 10, FOAM_B]],
    hull(b, K, o) {
      const G = gild(K);
      rows(b, K, PUNIC_ROWS);
      b(-27, -5, 58, 1, shade(K.hullLt, 0.12));
      for (let i = 0; i < 11; i++) b(-21 + i * 4, -2, 2, 1, K.plank);   // lower oar ports
      // the open rowing gallery under the fighting deck, and the deck's edge
      b(-24, -8, 52, 2, K.plank);
      for (let x = -24; x <= 27; x += 4) b(x, -8, 1, 2, K.hullLt);
      b(-25, -9, 54, 1, K.strake);
      // the stern tail: up from the hull, curling forward over the deck
      poly(b, [[-27, -6], [-31, -9], [-33, -13], [-34, -17], [-33, -21], [-30, -24], [-27, -24], [-25, -22]], K.hull, [3, 3, 2, 2, 2, 1, 1]);
      poly(b, [[-32, -12], [-33, -17], [-32, -21], [-30, -23]], K.hullLt, [1, 1, 1]);
      b(-25, -22, 1, 1, G); b(-24, -21, 1, 1, G);
      // the stem rising to the horse's head
      plot(b, 30, -6, 32, -13, K.hull, 2);
      b(33, -19, 1, 1, G);                        // ear
      b(32, -18, 3, 1, G);
      b(32, -17, 5, 1, G);
      b(32, -16, 6, 1, G);                        // muzzle
      b(32, -15, 3, 1, G);
      b(32, -14, 2, 1, G);
      b(35, -17, 1, 1, PUPIL);
      b(31, -18, 1, 3, K.flag);                   // mane
      // painted eye
      b(24, -3, 3, 1, EYE);
      b(25, -3, 1, 1, PUPIL);
      if (!o.missile) {
        // the needle ram, longer for higher tiers
        const r = o.tier - 1;
        b(31, -1, 7 + r, 1, K.ram);
        b(29, 0, 12 + r, 1, K.ram);
        b(31, 1, 6 + r, 1, shade(K.ram, -0.25));
        b(37 + r, 0, 4, 1, K.ramHi);
        b(35 + r, -1, 3, 1, K.ramHi);
      } else cutwater(b, K, 29);
      // steering oar
      plot(b, -26, -5, -32, 3, K.oar, 1);
      b(-33, 3, 2, 2, K.oarBlade);
    },
    front(b, K) {
      // round shields hung along the fighting deck, in front of the marines
      for (let i = 0; i < 10; i++) {
        const x = -22 + i * 5, c = (i % 2) ? K.shield : K.sailLt;
        b(x + 1, -12, 2, 1, K.shieldRim);
        b(x, -11, 4, 2, K.shieldRim);
        b(x + 1, -11, 2, 2, c);
        b(x + 1, -9, 2, 1, K.shieldRim);
      }
    },
    rig(b, K) { mast(b, K, 0, -38, -9, 27, -24); },
    sail(b, K, o) {
      const sx0 = -23, sw = 46, sy0 = -36, sh = 20;
      b(sx0, sy0, sw, sh, K.sailDk);
      for (let x = sx0 + 6; x < sx0 + sw; x += 6) b(x, sy0, 1, sh, K.sailMd);   // cloth seams
      sailLight(b, sx0, sw, sy0, sh, o.dir);
      sailSeams(b, sx0, sw, sy0, sh);
      b(sx0, sy0, sw, 2, K.sailLt);                  // cream borders
      b(sx0, sy0 + sh - 2, sw, 2, K.sailLt);
      // the sign of Tanit: disc, arms, triangle body
      const ex = -1, ey = sy0 + 4, T = K.sailLt;
      b(ex, ey, 1, 1, T); b(ex - 1, ey + 1, 3, 1, T); b(ex, ey + 2, 1, 1, T);
      b(ex - 3, ey + 3, 7, 1, T); b(ex - 3, ey + 2, 1, 1, T); b(ex + 3, ey + 2, 1, 1, T);
      b(ex, ey + 4, 1, 1, T); b(ex - 1, ey + 5, 3, 2, T); b(ex - 2, ey + 7, 5, 1, T); b(ex - 3, ey + 8, 7, 1, T);
      // yard
      b(sx0 - 2, sy0 - 1, sw + 4, 1, shade(K.strake, -0.3));
    },
  };

  // ── HELLENISTIC — a taller polyreme in honey-coloured timber: an oar-box
  // outrigger, canvas side-screens with crested marines behind them, a fan-shaped
  // aphlaston, a stem curling back in a volute over a three-finned ram; a cream
  // linen sail bordered in the navy's colour with the Macedonian sun ─────────────
  const HELL_ROWS = [
    [-7, -26, 58, 'strake'], [-6, -27, 60, 'hullLt'], [-5, -28, 62, 'hull'],
    [-4, -28, 62, 'shield'],     // painted wale
    [-3, -28, 61, 'hull'], [-2, -27, 59, 'hullDk'], [-1, -26, 57, 'hullDk'],
    [0, -23, 51, 'belly'], [1, -19, 43, 'belly'], [2, -14, 33, 'belly'], [3, -8, 20, 'belly'],
  ];
  // A bolt-thrower on a raised stand over the screens.
  function catapult(b, K, x) {
    b(x + 3, -18, 2, 5, K.hullDk);                 // stand
    b(x, -19, 9, 2, K.hull);                       // stock
    b(x, -19, 9, 1, K.hullLt);
    b(x + 6, -22, 1, 7, K.pole);                   // bow arms
    plot(b, x + 6, -22, x + 1, -19, K.oarBlade, 1);   // string drawn back
    plot(b, x + 6, -16, x + 1, -18, K.oarBlade, 1);
    b(x + 8, -19, 2, 1, '#cfd8df');                // bolt head
  }
  NAVAL.HULLS.hellenistic = {
    id: 'hellenistic', box: BOX,
    timber: {
      hullDk: '#3a2614', hull: '#6a4a28', hullLt: '#8c683c', strake: '#b08a52', plank: '#24180c', belly: '#20160c',
      ram: '#b88a40', ramHi: '#ecd08a', oar: '#4a3218', oarBlade: '#8c683c', gild: '#e0c068', canvas: '#e6dcc0',
    },
    oars: [
      { x0: -21, span: 42, n: [8, 9, 10], py: -2, dx: -4, dy: 8 },
      { x0: -20, span: 42, n: [9, 10, 11], py: -9, dx: -8, dy: 15, over: true },
    ],
    crew: { y: -17, hat: 'crest', assault: [-17, -11, 12, 18], missile: [-8, -2, 4] },
    pennant: { x: 0, y: -42 }, standard: { x: 26, y: -20 }, deck: -14, board: { x: 27, y: -15 },
    engine: { x: 22, y: -20, tier: 1 },         // the bolt-thrower
    furl: [-20, 40, -40],
    fire: { x0: -18, w: 44, deck: -6, stern: -27, smokeX: -8 },
    sinkFoam: { x0: -24, n: 14 }, refl: [-27, 8, 60, 4],
    foam: [[33, 1, 8, FOAM_A], [29, 2, 10, FOAM_B]],
    hull(b, K, o) {
      const G = gild(K);
      rows(b, K, HELL_ROWS);
      b(-27, -6, 60, 1, shade(K.hullLt, 0.15));
      for (let i = 0; i < 12; i++) b(-21 + i * 4, -2, 2, 1, K.plank);   // lower oar ports
      // the oar-box outrigger, its shadow on the strake below
      b(-22, -10, 47, 1, K.hullLt);
      b(-22, -9, 47, 1, K.shield);
      b(-22, -8, 47, 1, shade(K.shield, -0.35));
      for (let i = 0; i < 15; i++) b(-20 + i * 3, -9, 1, 1, K.plank);
      b(-21, -7, 45, 1, shade(K.strake, -0.35));
      // fan aphlaston: the stern post spreading into a solid fan of ribs, tips
      // gilded and curling forward
      plot(b, -27, -7, -30, -13, K.hull, 2);
      const fan = [[-35, -19], [-34, -22], [-32, -24], [-29, -25], [-26, -24]];
      fan.forEach(t => plot(b, -30, -13, t[0], t[1], K.hull, 2));
      fan.forEach(t => { plot(b, -29, -14, t[0] + 1, t[1] + 1, K.hullDk, 1); b(t[0], t[1], 2, 1, G); b(t[0] + 2, t[1] + 1, 1, 1, G); });
      // the stem curling back in a gilded volute
      plot(b, 31, -7, 33, -15, K.hull, 2);
      b(33, -16, 2, 1, K.hull);
      b(32, -17, 2, 1, G); b(30, -18, 2, 1, G); b(29, -17, 1, 1, G);
      // the eye
      b(25, -6, 4, 1, K.hullDk);
      b(25, -5, 4, 1, EYE);
      b(27, -5, 1, 1, PUPIL);
      if (!o.missile) {
        // three-finned ram + proembolion, longer for higher tiers
        const r = o.tier - 1;
        b(30, -3, 6 + r, 1, K.ram);
        b(30, -2, 8 + r, 1, shade(K.ram, -0.3));
        b(28, -1, 12 + r, 1, K.ram);
        b(30, 0, 8 + r, 1, shade(K.ram, -0.3));
        b(30, 1, 6 + r, 1, K.ram);
        b(35 + r, -3, 1, 1, K.ramHi); b(39 + r, -1, 1, 1, K.ramHi); b(35 + r, 1, 1, 1, K.ramHi);
        b(31, -6, 5, 1, K.ram); b(35, -6, 1, 1, K.ramHi);
      } else {
        cutwater(b, K, 29);
        catapult(b, K, 14);                          // bolt-thrower on the foredeck
        if (o.tier >= 3) catapult(b, K, -24);        // and one aft
      }
      // steering oar
      plot(b, -26, -5, -32, 3, K.oar, 1);
      b(-33, 3, 2, 2, K.oarBlade);
    },
    front(b, K) {
      // canvas side-screens on battens under a rail: the marines show above them
      b(-22, -13, 48, 3, K.canvas || K.sailLt);
      for (let x = -22; x <= 25; x += 4) b(x, -13, 1, 3, K.strake);
      b(-23, -14, 50, 1, K.strake);
    },
    rig(b, K) { mast(b, K, 0, -41, -14, 27, -25); },
    sail(b, K, o) {
      const sx0 = -20, sw = 40, sy0 = -39, sh = 20, C = K.canvas || K.sailLt;
      b(sx0, sy0, sw, sh, C);
      for (let x = sx0 + 5; x < sx0 + sw; x += 5) b(x, sy0, 1, sh, shade(C, -0.1));   // cloth seams
      sailLight(b, sx0, sw, sy0, sh, o.dir);
      sailSeams(b, sx0, sw, sy0, sh);
      b(sx0, sy0, sw, 2, K.sailDk);                  // border in the navy's colour
      b(sx0, sy0 + sh - 2, sw, 2, K.sailDk);
      b(sx0, sy0, 1, sh, K.sailDk); b(sx0 + sw - 1, sy0, 1, sh, K.sailDk);
      // the Macedonian sun: a disc and eight rays
      const ex = -1, ey = sy0 + 10, S = K.sailDk;
      b(ex - 1, ey - 1, 3, 3, S);
      b(ex, ey - 5, 1, 3, S); b(ex, ey + 3, 1, 3, S); b(ex - 5, ey, 3, 1, S); b(ex + 3, ey, 3, 1, S);
      b(ex - 3, ey - 3, 1, 1, S); b(ex + 3, ey - 3, 1, 1, S); b(ex - 3, ey + 3, 1, 1, S); b(ex + 3, ey + 3, 1, 1, S);
      b(ex, ey, 1, 1, gild(K));
      // yard
      b(sx0 - 2, sy0 - 1, sw + 4, 1, shade(K.hull, -0.3));
    },
  };

  // ── EGYPTIAN — the Ptolemies' heavy polyreme: a high hull painted in lapis and
  // gold with the Eye of Horus, wooden towers fore (and aft), a stern rising to a
  // papyrus umbel, a sun disc on the stem, a blunt ram; a sail in horizontal bands
  // with the winged sun ───────────────────────────────────────────────────────
  const EGY_ROWS = [
    [-9, -27, 60, 'strake'], [-8, -28, 62, 'gild'], [-7, -29, 64, 'lapis'], [-6, -29, 64, 'lapis'],
    [-5, -29, 64, 'gild'], [-4, -29, 64, 'hull'], [-3, -29, 63, 'hull'], [-2, -28, 61, 'hullDk'],
    [-1, -27, 59, 'hullDk'], [0, -24, 53, 'belly'], [1, -20, 45, 'belly'], [2, -15, 35, 'belly'],
    [3, -9, 22, 'belly'],
  ];
  function tower(b, K, x, w, top) {
    const G = gild(K), h = -10 - top;
    b(x, top, w, h, K.hull);
    b(x, top, 1, h, K.hullLt);
    b(x + w - 1, top, 1, h, K.hullDk);
    b(x, top + 3, w, 1, G);
    b(x + 1, top + 5, w - 2, 4, K.lapis);
    b(x + (w >> 1), top + 5, 1, 3, K.plank);       // arrow slit
    for (let m = x; m < x + w; m += 3) b(m, top - 2, 2, 2, K.hull);   // merlons
  }
  NAVAL.HULLS.egyptian = {
    id: 'egyptian', box: BOX,
    timber: {
      hullDk: '#3a2010', hull: '#5a3420', hullLt: '#7a4a2c', strake: '#8a5a30', plank: '#1c100a', belly: '#1c100a',
      ram: '#c08a3c', ramHi: '#f0cc80', oar: '#3c2414', oarBlade: '#7a4a2c', gild: '#d8b048', lapis: '#1f3f86',
    },
    oars: [
      { x0: -22, span: 42, n: [9, 10, 11], py: -2, dx: -4, dy: 8 },
      { x0: -24, span: 44, n: [9, 10, 11], py: -4, dx: -6, dy: 10, over: true },
    ],
    crew: { y: -14, assault: [-14, -8, 4, 9], missile: [-12, -6, 5] },
    pennant: { x: -2, y: -42 }, standard: { x: 18, y: -31 }, deck: -11, board: { x: 22, y: -21 },
    engine: { x: 20, y: -27, tier: 1 },         // the fore tower
    furl: [-18, 32, -40],
    fire: { x0: -18, w: 46, deck: -7, stern: -27, smokeX: -10 },
    sinkFoam: { x0: -25, n: 15 }, refl: [-28, 8, 62, 5],
    foam: [[34, 1, 8, FOAM_A], [30, 2, 10, FOAM_B]],
    hull(b, K, o) {
      const G = gild(K);
      rows(b, K, EGY_ROWS);
      for (let x = -26; x <= 30; x += 4) { b(x, -7, 1, 1, G); b(x + 2, -6, 1, 1, K.sailLt); }   // painted rosettes
      for (let i = 0; i < 12; i++) b(-24 + i * 4, -4, 2, 1, K.plank);   // upper oar ports
      for (let i = 0; i < 12; i++) b(-22 + i * 4, -2, 2, 1, K.plank);   // lower oar ports
      // towers: fore always; aft on missile ships and the bigger hulls
      const top = o.missile ? -25 : -22;
      tower(b, K, 15, 8, top);
      if (o.missile || o.tier >= 2) tower(b, K, -25, 7, top + 2);
      // the stern rising to a papyrus umbel
      poly(b, [[-28, -9], [-31, -12], [-33, -16], [-33, -20], [-32, -23], [-30, -25]], K.hull, [3, 3, 2, 2, 2]);
      plot(b, -32, -13, -32, -21, G, 1);
      b(-33, -29, 7, 1, G); b(-32, -28, 5, 1, G); b(-31, -27, 3, 1, G); b(-30, -26, 1, 1, G);
      b(-32, -29, 1, 1, K.lapis); b(-30, -29, 1, 1, K.lapis); b(-28, -29, 1, 1, K.lapis);
      // the stem and its sun disc
      plot(b, 32, -9, 34, -14, K.hull, 2);
      b(34, -17, 3, 3, G); b(35, -16, 1, 1, SUN);
      // the Eye of Horus
      b(24, -5, 5, 1, K.hullDk);
      b(24, -4, 4, 1, EYE); b(26, -4, 1, 1, PUPIL);
      b(25, -3, 1, 2, K.hullDk); b(27, -3, 2, 1, K.hullDk);
      if (!o.missile) {
        // the blunt ram, longer for higher tiers
        const r = o.tier - 1;
        b(31, -2, 8 + r, 1, K.ram);
        b(29, -1, 12 + r, 2, K.ram);
        b(31, 1, 8 + r, 1, shade(K.ram, -0.25));
        b(40 + r, -1, 1, 2, K.ramHi); b(38 + r, -2, 1, 1, K.ramHi);
      } else cutwater(b, K, 30);
      // steering oar
      plot(b, -26, -5, -32, 3, K.oar, 1);
      b(-33, 3, 2, 2, K.oarBlade);
    },
    front(b, K) {
      // the bulwark: a gilded rail over a timber screen
      b(-24, -11, 39, 2, K.hull);
      b(-24, -11, 39, 1, gild(K));
    },
    rig(b, K) { mast(b, K, -2, -40, -11, 14, -26); },
    sail(b, K, o) {
      const sx0 = -18, sw = 32, sy0 = -39, sh = 18;
      for (let y = 0; y < sh; y += 3) b(sx0, sy0 + y, sw, 3, (y / 3) % 2 ? K.sailLt : K.sailDk);   // bands
      sailLight(b, sx0, sw, sy0, sh, o.dir);
      sailSeams(b, sx0, sw, sy0, sh);
      b(sx0, sy0, 1, sh, K.lapis); b(sx0 + sw - 1, sy0, 1, sh, K.lapis);
      // the winged sun
      const ex = -2, ey = sy0 + 8, L = K.lapis;
      b(ex - 1, ey - 1, 3, 3, gild(K)); b(ex, ey, 1, 1, SUN);
      b(ex - 9, ey, 7, 1, L); b(ex + 3, ey, 7, 1, L);
      b(ex - 8, ey + 1, 6, 1, L); b(ex + 3, ey + 1, 6, 1, L);
      b(ex - 10, ey - 1, 2, 1, L); b(ex + 9, ey - 1, 2, 1, L);
      // yard
      b(sx0 - 2, sy0 - 1, sw + 4, 1, shade(K.hull, -0.3));
    },
  };

  // A one-colour mark on a sail, from rows of 'x'.
  const sprite = (b, S, x, y, col) => S.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === 'x') b(x + i, y + j, 1, 1, col); });

  // ── GALLIC — the Veneti's oak ship (Caesar, BG 3.13; naval-v2.md §21), sailed by the Arverni and every Celtic
  // people: flat-bottomed, the bow and stern built high, oak planks fastened with iron nails, the anchor on an iron
  // chain; no oars and no bronze ram, an iron-shod forefoot; fighting castles on the missile ships; a dyed sail with
  // the boar ─────────────────────────────────────────────────────────────────
  const GAUL_ROWS = [
    [-13, -23, 49, 'strake'], [-12, -25, 53, 'hullLt'], [-11, -26, 55, 'hull'], [-10, -27, 57, 'hull'],
    [-9, -27, 57, 'shield'],      // faction stripe band
    [-8, -27, 57, 'hull'], [-7, -27, 57, 'hullDk'], [-6, -27, 57, 'hull'], [-5, -27, 57, 'hull'], [-4, -27, 57, 'hullDk'],
    [-3, -27, 57, 'hull'], [-2, -27, 56, 'hull'], [-1, -26, 54, 'hullDk'],
    [0, -25, 52, 'belly'], [1, -24, 50, 'belly'], [2, -22, 46, 'belly'], [3, -19, 40, 'belly'],   // flat-bottomed
  ];
  // The sheer rising from the rail amidships to the high bow and stern.
  const SHEER = 8;
  const bowTop = x => -13 - Math.round(Math.pow(Math.max(0, x - 8) / 21, 2) * SHEER);
  const sternTop = x => -13 - Math.round(Math.pow(Math.max(0, -6 - x) / 21, 2) * SHEER);
  function gaulEnds(b, K) {
    for (let x = 9; x <= 29; x++) { const t = bowTop(x); if (t < -13) { b(x, t, 1, -13 - t, K.hull); b(x, t, 1, 1, K.strake); } }
    for (let x = -7; x >= -27; x--) { const t = sternTop(x); if (t < -13) { b(x, t, 1, -13 - t, K.hull); b(x, t, 1, 1, K.strake); } }
    [-16, -19].forEach(y => {                                            // their plank seams
      for (let x = 9; x <= 29; x++) if (bowTop(x) < y) b(x, y, 1, 1, K.hullDk);
      for (let x = -7; x >= -27; x--) if (sternTop(x) < y) b(x, y, 1, 1, K.hullDk);
    });
    // the stem and the sternpost, raked out, their heads capped
    plot(b, 29, -1, 32, -22, K.hull, 2); plot(b, 31, -2, 33, -21, K.hullLt, 1);
    plot(b, -27, -1, -30, -22, K.hull, 2); plot(b, -29, -2, -31, -21, K.hullLt, 1);
    b(31, -23, 3, 1, K.strake); b(-32, -23, 3, 1, K.strake);
  }
  function gaulNails(b, K) {
    for (let x = -24; x <= 26; x += 5) { b(x, -11, 1, 1, K.iron); b(x + 2, -6, 1, 1, K.iron); b(x, -2, 1, 1, K.iron); }
    for (let x = 14; x <= 28; x += 5) if (bowTop(x) < -15) b(x, -15, 1, 1, K.iron);
    for (let x = -12; x >= -26; x -= 5) if (sternTop(x) < -15) b(x, -15, 1, 1, K.iron);
  }
  // A fighting castle on the deck: oak, nailed, with a parapet.
  function castle(b, K, x, w, top) {
    const h = -13 - top;
    b(x, top, w, h, K.hull);
    b(x, top, w, 1, K.strake);
    b(x, top, 1, h, K.hullLt);
    b(x + w - 1, top, 1, h, K.hullDk);
    b(x + 1, top + 3, w - 2, 1, K.hullDk);
    for (let n = x + 1; n < x + w - 1; n += 3) b(n, top + 2, 1, 1, K.iron);
    for (let m = x; m < x + w; m += 3) b(m, top - 2, 2, 2, K.hull);
  }
  const BOAR = ['.x.x.x.....', 'xxxxxxxx...', 'xxxxxxxxxx.', 'xxxxxxxxxxx', '.xxxxxxxx..', '.x.x..x.x..'];
  NAVAL.HULLS.gallic = {
    id: 'gallic', box: [-40, -52, 50, 12],      // the tallest mast
    timber: {
      hullDk: '#3a2e20', hull: '#5a4834', hullLt: '#7a644a', strake: '#94785a', plank: '#20180e', belly: '#241a10',
      oar: '#3a2c1c', oarBlade: '#5a4630', gild: '#c8a050', iron: '#5c5e66', ironHi: '#9a9ea8',
    },
    oars: [],                                   // under sail alone
    crew: { y: -18, assault: [-19, -12, 13, 19], missile: [-21, -2, 19] },
    pennant: { x: 4, y: -48 }, standard: { x: 24, y: -21 }, deck: -13, board: { x: 24, y: -16 },
    engine: null,
    furl: [-12, 32, -45],
    fire: { x0: -18, w: 44, deck: -10, stern: -27, smokeX: -8 },
    sinkFoam: { x0: -24, n: 14 }, refl: [-27, 8, 60, 4],
    foam: [[30, 1, 8, FOAM_A], [27, 2, 10, FOAM_B]],
    hull(b, K, o) {
      rows(b, K, GAUL_ROWS);
      b(-26, -12, 53, 1, shade(K.hullLt, 0.15));
      b(-27, -3, 57, 1, shade(K.hull, -0.25));
      gaulEnds(b, K);
      gaulNails(b, K);
      // the anchor's iron chain, from the hawse at the bow down into the water
      [[27, -11], [27, -9], [28, -7], [28, -5], [28, -3], [29, -1]].forEach((p, i) => b(p[0], p[1], 1, 1, i % 2 ? K.ironHi : K.iron));
      b(26, -12, 2, 1, K.plank);
      if (!o.missile) {
        // the iron-shod forefoot, heavier on the bigger hulls
        const r = o.tier - 1;
        b(29, -3, 3, 4, K.iron);
        b(30, -2, 3 + r, 1, K.ironHi);
        b(31, -1, 2 + r, 2, K.iron);
      } else {
        castle(b, K, -25, 9, -21);              // the after castle
        if (o.tier >= 2) castle(b, K, 14, 8, o.tier >= 3 ? -24 : -21);
      }
      // the side rudder
      plot(b, -24, -9, -30, 3, K.oar, 1);
      b(-31, 2, 2, 3, K.oarBlade);
    },
    front(b, K) {
      // long oval shields hung on the rail
      for (let i = 0; i < 6; i++) {
        const x = -16 + i * 6, face = (i % 2) ? shade(K.shield, -0.15) : K.shield;
        b(x + 1, -16, 1, 1, shade(K.shield, -0.4)); b(x + 1, -11, 1, 1, shade(K.shield, -0.4));
        b(x, -15, 3, 4, face);
        b(x, -15, 1, 4, shade(K.shield, -0.4));
        b(x + 1, -14, 1, 2, K.trim);            // the spine and its boss
      }
    },
    rig(b, K) { mast(b, K, 4, -46, -13, 28, -25); },
    sail(b, K, o) {
      const sx0 = -14, sw = 36, sy0 = -44, sh = 24;
      b(sx0, sy0, sw, sh, K.sailDk);
      for (let x = sx0 + 6; x < sx0 + sw; x += 6) b(x, sy0, 1, sh, K.sailMd);   // its cloths
      sailLight(b, sx0, sw, sy0, sh, o.dir);
      b(sx0, sy0 + 1, sw, 1, SHEEN);
      b(sx0, sy0, sw, 1, K.sailLt); b(sx0, sy0 + sh - 1, sw, 1, K.sailLt);
      sprite(b, BOAR, sx0 + 9, sy0 + 9, K.sailLt);
      b(sx0 - 2, sy0 - 1, sw + 4, 1, shade(K.hull, -0.3));   // yard
    },
  };

  // ── PARTHIAN — a Gulf ship of sewn planks (naval-v2.md §21), sailed by Parthia and Armenia: teak lashed with
  // coir, double-ended, the stem raked far forward, two steering oars, one bank of oars, wicker shields along the
  // rail, an archers' deck at the bow; a dyed sail on battens with the draco ──────────────────────────────────
  const PARTH_ROWS = [
    [-9, -24, 50, 'strake'], [-8, -26, 54, 'hullLt'], [-7, -27, 56, 'hull'],
    [-6, -27, 57, 'shield'],      // faction stripe band
    [-5, -27, 57, 'hull'], [-4, -27, 57, 'hullDk'], [-3, -26, 56, 'hull'], [-2, -25, 54, 'hull'], [-1, -23, 50, 'hullDk'],
    [0, -20, 44, 'belly'], [1, -16, 36, 'belly'], [2, -12, 28, 'belly'], [3, -7, 18, 'belly'],
  ];
  // Coir lashings over a seam: little slanting stitches.
  const stitches = (b, K, y, x0, x1) => { for (let x = x0; x < x1; x += 4) { b(x, y, 1, 1, K.coir); b(x + 1, y - 1, 1, 1, K.coir); } };
  // the draco: a dragon's head, jaws open, its windsock body streaming back
  const DRACO = ['...........xx.', '..........xxxx', 'x....xxx..xx.x', '.x..xx.xxxx...', '..xxx.........'];
  NAVAL.HULLS.parthian = {
    id: 'parthian', box: BOX,
    timber: {
      hullDk: '#4a2e16', hull: '#7a522c', hullLt: '#9c7040', strake: '#b88c56', plank: '#2a1a0c', belly: '#20140a',
      ram: '#b08040', ramHi: '#e4c07a', oar: '#4a3018', oarBlade: '#8c6a40', gild: '#d0a850',
      coir: '#c2a472', wicker: '#c8ae74', wickerDk: '#9a8450',
    },
    oars: [{ x0: -18, span: 38, n: [8, 9, 10], py: -2, dx: -4, dy: 7 }],
    crew: { y: -14, hat: 'cone', assault: [-18, -12, 9, 15], missile: [-10, -4, 17] },
    pennant: { x: 2, y: -44 }, standard: { x: 22, y: -16 }, deck: -9, board: { x: 24, y: -12 },
    engine: null,
    furl: [-14, 32, -41],
    fire: { x0: -18, w: 44, deck: -5, stern: -27, smokeX: -8 },
    sinkFoam: { x0: -23, n: 13 }, refl: [-27, 8, 58, 4],
    foam: [[32, 1, 8, FOAM_A], [28, 2, 10, FOAM_B]],
    hull(b, K, o) {
      const G = gild(K);
      rows(b, K, PARTH_ROWS);
      b(-26, -8, 53, 1, shade(K.hullLt, 0.15));
      stitches(b, K, -4, -25, 29); stitches(b, K, -1, -21, 26);
      for (let i = 0; i < 10; i++) b(-18 + i * 4, -2, 2, 1, K.plank);   // oar ports
      // the stem raked far forward, its head curling back
      poly(b, [[28, -3], [31, -7], [33, -12], [34, -17]], K.hull, [2, 2, 2]);
      plot(b, 29, -4, 34, -16, K.hullLt, 1);
      b(33, -19, 2, 2, G); b(32, -20, 2, 1, G); b(31, -19, 1, 1, G);
      // the sternpost raked aft, and the steering deck over the quarter
      poly(b, [[-25, -4], [-29, -9], [-31, -14], [-31, -18]], K.hull, [2, 2, 2]);
      b(-32, -20, 2, 2, G);
      b(-26, -12, 12, 3, K.hull); b(-27, -13, 13, 1, K.strake);
      for (let x = -26; x <= -15; x += 3) b(x, -12, 1, 3, K.hullDk);
      // two steering oars on the quarters
      plot(b, -22, -6, -28, 3, K.oar, 1); b(-29, 2, 2, 3, K.oarBlade);
      plot(b, -19, -6, -24, 3, shade(K.oar, -0.2), 1);
      // the eye on the bow
      b(23, -5, 3, 1, EYE); b(24, -5, 1, 1, PUPIL);
      if (!o.missile) {
        // a light bronze-capped spur: they barely ram
        const r = o.tier - 1;
        b(29, -1, 5 + r, 1, K.ram);
        b(28, 0, 6 + r, 1, shade(K.ram, -0.25));
        b(33 + r, -1, 2, 1, K.ramHi);
      } else {
        // an archers' deck at the bow, screened in wicker; a second storey on the biggest
        const top = o.tier >= 3 ? -18 : -14;
        b(11, top, 13, -9 - top, K.hull); b(10, top - 1, 15, 1, K.strake);
        for (let x = 11; x < 24; x += 2) b(x, top, 1, 2, K.wickerDk);
        if (o.tier >= 3) b(12, -14, 11, 1, K.hullDk);
      }
    },
    front(b, K) {
      // wicker shields along the rail, edged in the navy's colour
      for (let i = 0; i < 8; i++) {
        const x = -13 + i * 5;
        b(x, -12, 3, 4, K.wicker);
        b(x, -12, 3, 1, K.shield);
        b(x + 1, -10, 1, 2, K.wickerDk);
      }
    },
    rig(b, K) { mast(b, K, 2, -42, -9, 27, -24); },
    sail(b, K, o) {
      const sx0 = -15, sw = 34, sy0 = -40, sh = 20;
      for (let y = 0; y < sh; y += 4) b(sx0, sy0 + y, sw, 4, (y / 4) % 2 ? K.sailMd : K.sailDk);
      for (let y = 4; y < sh; y += 4) b(sx0, sy0 + y, sw, 1, K.sailShade);     // its battens
      sailLight(b, sx0, sw, sy0, sh, o.dir);
      b(sx0, sy0 + 1, sw, 1, SHEEN);
      sprite(b, DRACO, sx0 + 10, sy0 + 7, K.sailLt);
      b(sx0 - 2, sy0 - 1, sw + 4, 1, shade(K.hull, -0.3));   // yard
      b(sx0 - 1, sy0 + sh, sw + 2, 1, shade(K.hull, -0.2));   // the boom at its foot
    },
  };

  Object.keys(NAVAL.HULLS).forEach(k => { const H = NAVAL.HULLS[k]; H.oarsOver = H.oars.some(bank => bank.over); });
})(window);

;
// js/naval-ship-solid.js
// ════════════════════════════════════════════════════════════════════════════
//  naval-ship-solid.js — warships with real width, for the sea battle (docs/features/Implemented/naval-v2.md §14)
//
//  A hull family's art (naval-ship-hulls.js) is one side view. Here that side view is wrapped onto a hull that has a
//  beam: both sides, a deck between them, oars out on both sides, the crew standing on the deck, a stern banner. Every
//  pixel is placed by where it really is on the ship and turned with it, so a ship keeps its volume at any heading.
//  Baked per heading (every 15°) and per size, then cached, so it can be any size and stay crisp. Masts down: in a fight
//  the rig was left ashore. (NAVAL.ship still draws the sailing side view: the studio card, the unit cards.)
//
//  II.naval.solid.draw(ctx, x, y, zoom, kit, { h, type, tier, crew: 0–3, frame: 0–3, fire: 0–2, sink: 0–6 })
//  (x, y): the hull's centre at the art grid's origin, as NAVAL.ship. zoom: logical px per art px.
//  More, for the battle where every ship is a unit (battle-sea-2d.js): step — the degrees between two headings (15 left out);
//  oarsP, oarsS — false where that side's oars are in or gone; frameS — the starboard oars' own beat; men(x, y) — called with the hull
//  drawn and its near side not yet, in place of the crew; sail: 0–3 — the mast up, its sail furled (1) to full (3); flags — another kit's
//  colours at the stern.
//
//  A point on the ship is (u along the keel, l across the beam, z up from the art's origin). On the screen, for heading (c, s):
//    X = u·c − l·s      Y = (u·s + l·c)·K − z      and the larger u·s + l·c is, the nearer the camera it is.
//
//  It reads the family painters back as pixels: they only ever fillRect, so file:// doesn't taint it.
//  Load order: AFTER naval-ship-hulls.js.
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const NV = window.NAVAL, shade = NV.art.shadeHex;
  const K = 0.55;                    // the sea's squash: how much of a length across the screen's depth shows
  const STEP = 15, WATER = 3;        // WATER: the art grid's waterline row, as NAVAL.ship's keel cut
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

  const hex32 = hex => { const n = parseInt(hex.slice(1), 16); return (255 << 24 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16 & 255) >>> 0; };
  const col32 = (r, g, b) => (255 << 24 | (b & 255) << 16 | (g & 255) << 8 | r & 255) >>> 0;
  const clamp8 = v => (v < 0 ? 0 : v > 255 ? 255 : v);

  function raster(paint) {
    const x0 = -46, y0 = -52, w = 104, h = 68, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true });
    paint((gx, gy, gw, gh, col) => {
      c.fillStyle = col;
      c.fillRect(Math.round(gx) - x0, Math.round(gy) - y0, Math.max(1, Math.round(gw)), Math.max(1, Math.round(gh)));
    });
    return { x0, y0, w, h, d: c.getImageData(0, 0, w, h).data };
  }
  function eachPixel(R, fn) {
    for (let v = 0; v < R.h; v++) for (let i = 0; i < R.w; i++) {
      const o = (v * R.w + i) * 4;
      if (R.d[o + 3] < 128) continue;
      fn(i + R.x0, v + R.y0, R.d[o], R.d[o + 1], R.d[o + 2]);
    }
  }

  // ── The hull as points: its skin on both sides, its rails, what stands on the deck, the deck itself ──
  const _models = new Map();
  function model(kit, type, tier) {
    const key = type + tier, byKit = _models.get(kit) || new Map();
    _models.set(kit, byKit);
    if (byKit.has(key)) return byKit.get(key);
    const Fam = NV.hullFor(kit), o = { missile: type === 'missile', tier, dir: 1 };
    const hullR = raster(b => Fam.hull(b, kit, o)), frontR = Fam.front ? raster(b => Fam.front(b, kit, o)) : null;
    const deck = Fam.deck;
    // The hull's length, read off the art at the row under the rail.
    let ua = 1e9, ub = -1e9;
    eachPixel(hullR, (u, v) => { if (v === deck + 2) { if (u < ua) ua = u; if (u > ub) ub = u; } });
    const um = (ua + ub) / 2, hl = (ub - ua) / 2, half = 4.6 + tier * 0.9;
    const beam = u => { const t = Math.abs(u - um) / hl; return t >= 1 ? 0.7 : Math.max(0.7, half * Math.pow(1 - Math.pow(t, 2.6), 0.75)); };
    const pts = [];
    eachPixel(hullR, (u, v, r, g, b) => {
      if (v > WATER) return;
      const B = beam(u);
      if (v >= deck) {
        const t = (v - deck) / Math.max(1, WATER - deck), w = Math.max(0.5, B * (1 - 0.32 * t * t));
        pts.push({ u, l: w, z: -v, r, g, b, skin: 1 }, { u, l: -w, z: -v, r, g, b, skin: -1 });
      } else if (v >= deck - 3 && B > 1.6) {
        pts.push({ u, l: B, z: -v, r, g, b, skin: 1 }, { u, l: -B, z: -v, r, g, b, skin: -1 });      // the rail, and what hangs on it
      } else {
        const S = Math.max(0.5, Math.min(3, B * 0.55));                                                // on the centreline: posts, towers, platforms
        for (let l = -S; l <= S + 0.01; l += 1) pts.push({ u, l, z: -v, r, g, b, skin: 0 });
      }
    });
    if (frontR) eachPixel(frontR, (u, v, r, g, b) => {
      const B = beam(u);
      pts.push({ u, l: B, z: -v, r, g, b, skin: 1 }, { u, l: -B, z: -v, r, g, b, skin: -1 });
    });
    // The deck: planks across, a gangway down the middle.
    const plank = kit.strake;
    const toRGB = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const cDk = toRGB(shade(plank, -0.42)), cMd = toRGB(shade(plank, -0.26)), cGang = toRGB(shade(plank, -0.08));
    for (let u = ua + 1; u < ub; u += 0.5) {
      const B = beam(u) - 0.5;
      for (let l = -B; l <= B; l += 0.5) {
        const c = Math.abs(l) < 1 ? cGang : (Math.floor(u) % 4 === 0 ? cDk : cMd);
        pts.push({ u, l, z: -deck, r: c[0], g: c[1], b: c[2], skin: 0, deck: 1 });
      }
    }
    const m = { Fam, pts, beam, ua, ub, deck, half };
    byKit.set(key, m);
    return m;
  }

  // ── A bake's canvas at a size: pixels written far to near into a buffer, then trimmed to a little image. ──
  const _grids = new Map();
  function gridOf(Z) {
    if (_grids.has(Z)) return _grids.get(Z);
    const g = { Z, W: Math.ceil(180 * Z), H: Math.ceil(136 * Z), OX: Math.round(90 * Z), OY: Math.round(92 * Z), B: Math.ceil(Z), thin: Math.max(1, Math.floor(Z)) };
    g.buf = () => new Uint32Array(g.W * g.H);
    g.block = (buf, X, Y, c, size) => {
      const x0 = Math.round(X * Z) + g.OX, y0 = Math.round(Y * Z) + g.OY;
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
        const x = x0 + dx, y = y0 + dy;
        if (x >= 0 && x < g.W && y >= 0 && y < g.H) buf[y * g.W + x] = c;
      }
    };
    g.put = (buf, X, Y, c) => g.block(buf, X, Y, c, g.B);              // one art pixel, at this size
    g.line = (buf, X, Y, c) => g.block(buf, X, Y, c, g.thin);          // a thin line's point: oars, poles
    g.layer = buf => {
      let x0 = g.W, x1 = -1, y0 = g.H, y1 = -1;
      for (let y = 0; y < g.H; y++) for (let x = 0; x < g.W; x++) if (buf[y * g.W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) return null;
      const w = x1 - x0 + 1, h = y1 - y0 + 1, cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const c = cv.getContext('2d'), img = c.createImageData(w, h), out = new Uint32Array(img.data.buffer);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = buf[(y + y0) * g.W + x + x0];
      c.putImageData(img, 0, 0);
      return { cv, x0, y0 };
    };
    _grids.set(Z, g);
    return g;
  }

  const _cache = new Map();
  function cached(kit, key, make) {
    let m = _cache.get(kit);
    if (!m) { m = new Map(); _cache.set(kit, m); }
    if (!m.has(key)) m.set(key, make());
    return m.get(key);
  }
  const headingOf = deg => { const a = deg * Math.PI / 180, r = v => Math.round(v * 1e6) / 1e6; return [r(Math.cos(a)), r(Math.sin(a))]; };

  // ── The hull at a heading: what's behind the crew, and the near side in front of them ──
  function hullLayers(g, kit, type, tier, hi, sink) {
    return cached(kit, g.Z + 'H' + type + tier + '|' + hi + '|' + sink, () => {
      const m = model(kit, type, tier), [c, s] = headingOf(hi), list = [];
      m.pts.forEach(p => {
        const z = p.z - sink * 2.3 + p.u * sink * 0.025;
        if (z < -WATER) return;
        // Light: the side towards the camera as painted, brighter to the screen's left; the side away shows its inside, in shadow.
        let light = 1;
        if (p.skin) {
          const ny = p.skin * c, nx = -p.skin * s;
          light = ny < -0.05 ? 0.58 : 1 - nx * 0.16;
        } else if (p.deck) light = 1 + c * 0.02;
        const col = col32(clamp8(p.r * light), clamp8(p.g * light), clamp8(p.b * light));
        const near = p.skin && p.skin * c > 0.05;
        for (let du = 0; du < 1; du += 0.5) {
          const u = p.u + du, wy = u * s + p.l * c;
          list.push({ X: u * c - p.l * s, Y: wy * K - z, d: wy, z, col, near });
        }
      });
      list.sort((p, q) => p.d - q.d || p.z - q.z);
      const far = g.buf(), nr = g.buf();
      list.forEach(p => g.put(p.near ? nr : far, p.X, p.Y, p.col));
      // Foam where the hull meets the water, on both sides.
      const foam = col32(226, 240, 242);
      for (let u = m.ua; u < m.ub; u += 1) {
        if (sink > 2 || hash(u, 7) < 0.45) continue;
        [1, -1].forEach(side => {
          const l = side * (m.beam(u) * 0.7 + 1), wy = u * s + l * c;
          g.line(side * c > 0 ? nr : far, u * c - l * s, wy * K + WATER, foam);
        });
      }
      return { far: g.layer(far), near: g.layer(nr) };
    });
  }

  // ── Oars: from the port on the ship's side out over the water, on both sides, in counter-beat ──
  function oarLayers(g, kit, type, tier, hi, frame) {
    return cached(kit, g.Z + 'O' + type + tier + '|' + hi + '|' + frame, () => {
      const m = model(kit, type, tier), [c, s] = headingOf(hi);
      const far = g.buf(), nr = g.buf(), oar = hex32(kit.oar), blade = hex32(kit.oarBlade), splash = col32(236, 246, 247);
      m.Fam.oars.forEach(bank => {
        const n = bank.n[tier - 1], step = bank.span / (n - 1);
        for (let i = 0; i < n; i++) {
          const x = bank.x0 + i * step, ph = (frame + (i % 2 ? 2 : 0)) % 4;
          const sweep = [-3, 0, 3, 0][ph], lift = [0, 2, 3, 1][ph];
          [1, -1].forEach(side => {
            const B = m.beam(x), buf = side * c > 0 ? nr : far, N = Math.ceil(14 * g.Z);
            for (let t = 0; t <= N; t++) {
              const k = t / N, u = x + (bank.dx + sweep) * k, l = side * (B + 10 * k), z = -bank.py + (-WATER + bank.py + lift) * k;
              const wy = u * s + l * c;
              if (k > 0.85) g.put(buf, u * c - l * s, wy * K - z, blade); else g.line(buf, u * c - l * s, wy * K - z, oar);
            }
            if (lift === 0) { const u = x + bank.dx + sweep, l = side * (B + 10), wy = u * s + l * c; g.line(buf, u * c - l * s + 1, wy * K + WATER - 1, splash); }
          });
        }
      });
      return { far: g.layer(far), near: g.layer(nr) };
    });
  }

  // ── The crew: little figures standing on the deck, always upright, as the art draws them ──
  function crewLayer(g, kit, type, tier, hi, crew) {
    return cached(kit, g.Z + 'C' + type + tier + '|' + hi + '|' + crew, () => {
      const m = model(kit, type, tier), [c, s] = headingOf(hi), Fam = m.Fam;
      const buf = g.buf(), missile = type === 'missile', dir = c >= 0 ? 1 : -1;
      const spots = missile ? Fam.crew.missile : Fam.crew.assault, alive = Math.round(spots.length * crew / 3), foot = Fam.crew.y + 5;
      const helm = hex32(kit.helm), skin = hex32(kit.skin), tunic = hex32(kit.shield), pole = hex32(kit.pole), trim = hex32(kit.trim), tip = col32(207, 216, 223), flag = hex32(kit.flag);
      const men = [];
      spots.slice(0, alive).forEach((u0, i) => men.push({ u: u0 + 1, l: i % 2 ? 2.2 : -2.2 }));
      men.sort((p, q) => (p.u * s + p.l * c) - (q.u * s + q.l * c));
      men.forEach(p => {
        const wy = p.u * s + p.l * c, fx = p.u * c - p.l * s, fy = wy * K + foot - 5, R = (dx, dy, w, h, col) => {
          for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) g.put(buf, fx + (dir > 0 ? dx + xx : -(dx + xx)), fy + dy + yy, col);
        };
        R(-1, 0, 3, 1, helm);
        if (Fam.crew.hat === 'crest') R(0, -1, 1, 1, flag); else if (Fam.crew.hat === 'cone') R(0, -1, 1, 1, helm);
        R(-1, 1, 3, 2, skin);
        R(-1, 3, 3, 2, tunic);
        if (missile) { R(2, -1, 1, 6, pole); R(3, -1, 1, 1, pole); R(3, 4, 1, 1, pole); }
        else { R(2, 2, 1, 3, trim); R(2, -1, 1, 6, pole); R(2, -2, 1, 1, tip); }
      });
      return g.layer(buf);
    });
  }

  // ── What stands above it: a stern staff and its banner, the bow standard ──
  function rigLayer(g, kit, type, tier, hi, frame) {
    return cached(kit, g.Z + 'R' + type + tier + '|' + hi + '|' + frame, () => {
      const m = model(kit, type, tier), [c, s] = headingOf(hi), Fam = m.Fam;
      const buf = g.buf(), at = (u, l, z, col) => { const wy = u * s + l * c; g.line(buf, u * c - l * s, wy * K - z, col); };
      const pole = hex32(kit.pole), flag = hex32(kit.flag), flagDk = hex32(kit.flagDk), flow = c >= 0 ? -1 : 1, wave = frame % 2;
      const stern = Fam.fire.stern + 4, deckZ = -m.deck;
      for (let z = deckZ; z < deckZ + 17; z += 0.5) at(stern, 0, z, pole);
      const x0 = stern * c, y0 = stern * s * K - deckZ - 17;
      for (let i = 0; i < 9; i++) for (let j = 0; j < 4 - (i >> 2); j++) g.put(buf, x0 + flow * (i + 1), y0 + j + ((i + wave) % 4 < 2 ? 0 : 1), j === 0 ? flagDk : flag);
      const St = Fam.standard;
      if (St) {
        for (let z = -St.y - 6; z <= -St.y; z += 0.5) at(St.x, 0, z, pole);
        const sx = St.x * c, sy = St.x * s * K + St.y;
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) g.put(buf, sx + flow * (i + 1), sy + j, flag);
      }
      return g.layer(buf);
    });
  }

  // ── Fire: flames licking up from the deck ──
  function fireLayer(g, kit, type, tier, hi, level, frame) {
    return cached(kit, g.Z + 'F' + type + tier + '|' + hi + '|' + level + '|' + frame, () => {
      const m = model(kit, type, tier), [c, s] = headingOf(hi);
      const buf = g.buf(), N = level === 2 ? 30 : 13, cols = ['#ffe24a', '#ff7a1a', '#cc2e0c', '#7a2a14'].map(hex32), deckZ = -m.deck;
      for (let i = 0; i < N; i++) {
        const life = ((frame * 25 + i * 53) % 96) / 96, u = m.ua + 6 + hash(i, 3) * (m.ub - m.ua - 12), l = (hash(i, 4) - 0.5) * m.half * 1.4;
        const wy = u * s + l * c, X = u * c - l * s + Math.sin(frame + i) * 2 * life, Y = wy * K - deckZ - life * 22;
        const col = cols[life < 0.24 ? 0 : life < 0.52 ? 1 : life < 0.8 ? 2 : 3];
        g.put(buf, X, Y, col);
        if (life < 0.32) { g.put(buf, X + 1, Y, col); g.put(buf, X, Y + 1, col); }
      }
      return g.layer(buf);
    });
  }

  // ── Under sail, coming in: the mast, its yard braced round to the wind, the sail filling forward of it ──
  function sailLayer(g, kit, type, tier, hi, level) {
    return cached(kit, g.Z + 'S' + type + tier + '|' + hi + '|' + level, () => {
      const m = model(kit, type, tier), [c, s] = headingOf(hi), buf = g.buf(), deckZ = -m.deck, top = deckZ + 31 + tier, half = 10 + tier, list = [];
      const add = (u, l, z, col) => list.push({ u, l, z, d: u * s + l * c, col });
      const cloth = ['sailDk', 'sailLt', 'sailMd'].map(k => hex32(kit[k])), pole = hex32(kit.pole), B = [Math.sin(0.62), Math.cos(0.62)];
      for (let z = deckZ; z < top; z += 0.5) { add(2, 0, z, pole); add(2.6, 0, z, pole); }
      for (let l = -half; l <= half; l += 0.5) { add(2.5 + l * B[0], l * B[1], top - 2, pole); if (level === 1) add(2.5 + l * B[0], l * B[1], top - 3, cloth[0]); }
      const deep = level === 3 ? 19 : level === 2 ? 10 : 0;
      for (let v = 0; v < deep; v += 0.5) for (let l = -half; l <= half; l += 0.5) {
        const f = 4.5 * Math.sin(Math.PI * Math.min(1, v / 19 + 0.1)) * (1 - Math.pow(Math.abs(l) / half, 2) * 0.6), edge = Math.abs(l) > half - 1.2 || v > deep - 1;
        add(3.5 + l * B[0] + f * B[1], l * B[1] - f * B[0], top - 3 - v, cloth[edge ? 2 : Math.floor(Math.abs(l) / 3.2 + 0.5) % 2 ? 1 : 0]);
      }
      list.sort((p, q) => p.d - q.d);
      list.forEach(p => g.put(buf, p.u * c - p.l * s, p.d * K - p.z, p.col));
      return g.layer(buf);
    });
  }

  function blit(ctx, g, L, x, y) { if (L) ctx.drawImage(L.cv, x + L.x0 - g.OX, y + L.y0 - g.OY); }
  const heading = (h, step) => ((Math.round((h * 180 / Math.PI) / step) * step) % 360 + 360) % 360;

  function draw(ctx, x, y, zoom, kit, o) {
    const g = gridOf(Math.round(zoom * 20) / 20), hi = heading(o.h, o.step || STEP), sink = o.sink || 0, frame = o.frame || 0, a0 = ctx.globalAlpha;
    const hull = hullLayers(g, kit, o.type, o.tier, hi, sink);
    if (sink) ctx.globalAlpha = a0 * (1 - sink * 0.1);
    const c = headingOf(hi)[0], S = o.oarsS !== false, P = o.oarsP !== false, beat = o.frameS == null ? frame : o.frameS;      // (the starboard side is the near one while it heads right)
    const far = !sink && (c > 0 ? P : c < 0 ? S : P || S) ? oarLayers(g, kit, o.type, o.tier, hi, c < 0 ? beat : frame).far : null;
    const near = !sink && (c > 0 ? S : c < 0 ? P : false) ? oarLayers(g, kit, o.type, o.tier, hi, c > 0 ? beat : frame).near : null;
    blit(ctx, g, far, x, y);
    blit(ctx, g, hull.far, x, y);
    if (o.sail) blit(ctx, g, sailLayer(g, kit, o.type, o.tier, hi, o.sail), x, y);
    if (o.men) o.men(x, y);
    else if (sink < 3) blit(ctx, g, crewLayer(g, kit, o.type, o.tier, hi, o.crew), x, y);
    blit(ctx, g, hull.near, x, y);
    blit(ctx, g, near, x, y);
    if (sink < 2) blit(ctx, g, rigLayer(g, o.flags || kit, o.type, o.tier, hi, frame), x, y);
    if (o.fire) blit(ctx, g, fireLayer(g, kit, o.type, o.tier, hi, o.fire, frame), x, y);
    ctx.globalAlpha = a0;
  }

  const FOAM = '#ecf6f7';
  // ── A hull seated IN the water (M8d), for the studio card's fleet (splash-scene.js): under the hull its shadow and its reflection in the side's
  // colour; over it a water-tone band cutting the keel and a foam ripple along the waterline,
  // rocking with the hull's bob; behind a moving hull its wake. (x, y): where the ship is drawn.
  const WATER_TONE = { open: '#15536e', coast: '#1c6076', strait: '#0c3a52' };
  function seatUnder(ctx, x, y, px, side) {
    const wl = y + px * 3, hw = px * 30;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(x, wl + px * 2, hw, px * 3, 0, 0, Math.PI * 2); ctx.fill();
    const refl = side === 'atk' ? ['rgba(150,40,30,0.16)', 'rgba(150,40,30,0)'] : ['rgba(40,70,150,0.16)', 'rgba(40,70,150,0)'];
    const g = ctx.createLinearGradient(0, wl, 0, wl + px * 14);
    g.addColorStop(0, refl[0]); g.addColorStop(1, refl[1]);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, wl + px * 7, hw * 0.7, px * 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  function seatOver(ctx, x, y, px, frame, sb, bob, terrain) {
    const bobY = Math.round(Math.sin(frame * 0.035 + (sb || 0)) * bob) * px;   // NAVAL.ship's phase
    const wl = y + px * 3 + bobY, hw = px * 30;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = WATER_TONE[terrain] || '#15536e';
    ctx.fillRect(x - hw, wl, hw * 2, px * 2.2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(236,246,246,0.34)';
    ctx.lineWidth = Math.max(1, px * 0.7);
    ctx.beginPath();
    let first = true;
    for (let dx = -hw * 0.9; dx <= hw * 0.9; dx += px * 2) {
      const yy = wl + Math.sin((x + dx) * 0.22 + frame * 0.18) * px * 0.4;
      if (first) { ctx.moveTo(x + dx, yy); first = false; } else ctx.lineTo(x + dx, yy);
    }
    ctx.stroke();
  }
  // The wake at speed k (0..1): foam streaks anchored to the water, not the hull (keyed on the
  // water's art x), so they stay behind as it rows on; a crest pushed ahead of the stem, with
  // spray when fast. o: { stern, bow, wl, dir, k, px, frame, seed }.
  function wakeTrail(ctx, o) {
    const px = o.px, dir = o.dir, k = o.k, frame = o.frame, wl = o.wl;
    const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x / px) * px, Math.round(y / px) * px, w * px, h * px); };
    const len = Math.round(k * 64);
    for (let i = 0; i < len; i++) {
      const u = i / len, x = o.stern - dir * i * px;
      const gx = Math.round(x / px);
      ctx.globalAlpha = 0.8 * k * (1 - u);
      if (hash(gx >> 1, 1) > 0.42) R(x, wl - Math.round(u * 3) * px, 1, 1, FOAM);          // far arm
      if (hash(gx >> 1, 2) > 0.36) R(x, wl + (1 + Math.round(u * 6)) * px, 1, 1, FOAM);    // near arm
      if (u < 0.3 && hash(gx, (frame >> 2) + 3) > 0.6) R(x, wl + Math.round(hash(gx, 4) * 3) * px, 1, 1, FOAM);   // churn
    }
    ctx.globalAlpha = 0.75 * k;
    R(o.bow, wl - px, 1, 1, FOAM);
    R(o.bow - dir * px, wl, 3, 1, FOAM);
    if (k > 0.5 && hash(frame >> 2, o.seed || 0) > 0.4) R(o.bow + dir * px * 2, wl - px * 2, 1, 1, FOAM);
    ctx.globalAlpha = 1;
  }

  II.naval = Object.assign(II.naval || {}, { solid: { draw, K, deckOf: (kit, type, tier) => -model(kit, type, tier).deck + WATER }, seatUnder, seatOver, wakeTrail });
})();

;
// js/battle-naval-coast.js
// ════════════════════════════════════════════════════════════════════════════
//  battle-naval-coast.js — the headlands of a sea battle in pixel art
//  (battle-graphics-v2 Phase 6), as battle-scene-ground.js is the land's ground.
//
//  Pure: paints a raster on the ships' art grid for battle-naval-scene.js to bake
//  into the backdrop. The headlands rise from the waterline (the raster's last
//  row is the one above the horizon) into the sky only — the ship band fills the
//  water. A shore runs from its tip (a cliff at the channel) to the canvas edge:
//  a coast is a promontory climbing through rolling hills; a strait's two shores
//  are higher and steeper. Limestone with strata on the cliffs and outcrops,
//  maquis scrub on the slopes, a sand or pebble foot (a beach cove with a fishing
//  village on a coast), umbrella pines and cypresses on the ridges, a watchtower
//  with a brazier on the tip, sometimes a temple on the heights. Lit from the
//  upper left; everything hazed toward the sky's horizon colour (more in fog and
//  storm) — the hour's light is drawn over it with the rest of the scene.
//
//  II.naval.coast.paint({ wa, ha, shores: [{ side, reach }], strait, seed, haze, hazeAmt })
//    → { px32 (Uint32Array wa × ha), fires: [{ x, y }], spans: [{ x0, x1, tip }] }
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const MAQUIS = ['#24331f', '#2f4126', '#3c502c', '#4c6034', '#5e6e3c', '#77814c'];
  const ROCK = ['#4e4840', '#686050', '#857a64', '#a3967a', '#bdb092', '#d4c8aa'];
  const SAND = ['#8a7a58', '#b09c72', '#cbb88c', '#ddcda4'];
  const TREE = ['#1c2e1a', '#263c22', '#33502c', '#48683a'];
  const MARBLE = ['#8e8676', '#b4ac98', '#d6d0be', '#ece6d6'];
  const ROOF = ['#7a3e2a', '#9a5236', '#b66a44'];
  const DARK = '#2a201a', TRUNK = '#4a3a2a', FOAM = '#e8f0ee';

  function _rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = u => u * u * (3 - 2 * u);

  function paint(o) {
    const kit = II.battleFortArt.kit;
    const W = o.wa, H = o.ha, out = new Uint32Array(W * H);
    const haze = o.haze, ha = o.hazeAmt;
    const pack = hex => {
      const c = _rgb(hex), k = v => Math.round(v);
      const r = c.map((v, i) => k(v + (haze[i] - v) * ha));
      return ((255 << 24) | (r[2] << 16) | (r[1] << 8) | r[0]) >>> 0;
    };
    const ramp = list => list.map(pack);
    const P = { maq: ramp(MAQUIS), rock: ramp(ROCK), sand: ramp(SAND), tree: ramp(TREE), marble: ramp(MARBLE), roof: ramp(ROOF),
      dark: pack(DARK), trunk: pack(TRUNK), foam: pack(FOAM) };
    const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) out[y * W + x] = c; };
    const res = { px32: out, fires: [], spans: [] };

    // ── trees and buildings, standing on the ground at (x, yb) ──
    function cypress(x, yb, h) {
      for (let k = 0; k < h; k++) {
        const w = k >= h - 2 ? 1 : k >= h * 0.7 ? 2 : 3, x0 = x - (w >> 1);
        for (let j = 0; j < w; j++) put(x0 + j, yb - k, j === 0 && w > 1 ? P.tree[2] : P.tree[k % 3 === 0 ? 0 : 1]);
      }
    }
    function pine(x, yb, s) {
      const th = 3 + Math.floor(kit.h2(x, yb, s) * 3), cw = 7 + Math.floor(kit.h2(x, yb, s + 1) * 4);
      for (let k = 1; k <= th; k++) put(x, yb - k, P.trunk);
      const cy = yb - th - 1;
      for (let j = -(cw >> 1); j <= (cw >> 1); j++) put(x + j, cy, P.tree[0]);                   // the crown's shaded underside
      for (let j = -(cw >> 1) + 1; j <= (cw >> 1); j++) put(x + j, cy - 1, P.tree[j < 0 ? 2 : 1]);
      for (let j = -(cw >> 1) + 2; j <= (cw >> 1) - 1; j++) put(x + j, cy - 2, P.tree[j < 1 ? 3 : 2]);
    }
    function tower(x, yb) {
      const h = 11, top = yb - h;
      for (let k = 0; k < h; k++) for (let j = -2; j <= 2; j++) put(x + j, yb - k, P.rock[j < 0 ? 4 : j === 0 ? 3 : 2]);
      for (let j = -3; j <= 3; j++) put(x + j, top, P.rock[3]);                                  // the platform
      put(x - 3, top - 1, P.rock[3]); put(x + 3, top - 1, P.rock[2]);
      put(x, yb - 4, P.dark); put(x, yb - 8, P.dark); put(x, yb, P.dark);                         // slits, door
      res.fires.push({ x: x, y: top - 1 });
    }
    function temple(x, yb) {
      for (let j = -7; j <= 7; j++) { put(x + j, yb, P.marble[1]); put(x + j, yb - 1, P.marble[2]); }   // steps
      for (let j = -6; j <= 6; j += 2) for (let k = 2; k <= 6; k++) put(x + j, yb - k, P.marble[j < 0 ? 3 : 2]);   // columns
      for (let j = -6; j <= 6; j++) put(x + j, yb - 7, P.marble[2]);                                // architrave
      for (let r = 0; r < 3; r++) for (let j = -6 + r * 2; j <= 6 - r * 2; j++) put(x + j, yb - 8 - r, r === 0 ? P.marble[1] : P.roof[r === 1 ? 1 : 2]);
    }
    function house(x, yb, w, h, s) {
      const wall = kit.h2(x, s, 3) < 0.6 ? P.marble[3] : P.sand[3];
      for (let k = 0; k < h; k++) for (let j = 0; j < w; j++) put(x + j, yb - k, j === w - 1 ? P.marble[1] : wall);
      for (let j = -1; j <= w; j++) put(x + j, yb - h, P.roof[1]);
      put(x + 1, yb, P.dark);
      if (w > 4) put(x + w - 2, yb - 2, P.dark);
    }

    function shore(sh, si) {
      const s = (o.seed * 7 + si * 131) % 9973;
      const span = Math.max(8, Math.round(sh.reach * W)), left = sh.side === 'left';
      const xOf = i => left ? span - 1 - i : W - span + i;           // i: 0 at the tip → the canvas edge
      const hMax = H * (o.strait ? 0.66 + kit.h2(si, 1, s) * 0.14 : 0.52 + kit.h2(si, 1, s) * 0.16);
      const cliff = o.strait ? 0.55 : 0.32;
      // a coast's cove: a low beach behind the tip's cliff, where the village sits
      const cove = !o.strait ? [Math.round(span * 0.06), Math.round(span * 0.26)] : null;
      const hts = new Float32Array(span);
      for (let i = 0; i < span; i++) {
        const u = i / span;
        let h = hMax * (cliff * Math.min(1, u / 0.04) + (1 - cliff) * smooth(clamp01((u - 0.03) / 0.72)));
        h += (kit.vn(i, 3, 14, s) - 0.5) * 0.22 * hMax * Math.min(1, u * 6) + (kit.vn(i, 9, 5, s + 1) - 0.5) * 0.07 * hMax;
        if (cove && i > cove[0] && i < cove[1]) h *= 1 - 0.78 * Math.sin(Math.PI * (i - cove[0]) / (cove[1] - cove[0]));
        hts[i] = Math.max(2, Math.min(H - 3, h));
      }
      const topOf = i => Math.round(H - hts[Math.max(0, Math.min(span - 1, i))]);

      for (let i = 0; i < span; i++) {
        const x = xOf(i), top = topOf(i);
        const rise = (hts[Math.min(span - 1, i + 1)] - hts[Math.max(0, i - 1)]) / 2;   // toward the canvas edge
        const dhdx = left ? -rise : rise;                                              // on screen
        const lit = Math.max(-1.6, Math.min(1.6, -dhdx * 0.9));                        // lit from the upper left
        const steep = Math.abs(rise) > 1.1 || i < span * 0.035;
        const beach = cove && i >= cove[0] && i <= cove[1] ? 2 : 0;
        for (let y = top; y < H; y++) {
          const d = y - top, r = (H - y) / hts[i];
          let c;
          if (y >= H - beach) c = kit.tone(P.sand, (y === H - 1 ? 1 : 2.4) + (kit.h2(x, y, s) - 0.5), x, y);
          else if (y === H - 1) c = kit.h2(x, y, s + 5) < 0.25 ? P.rock[4] : P.rock[0];   // wet rocks at the foot
          else if (steep || r < 0.08 + kit.vn(x, 0, 9, s + 9) * 0.22 || kit.vn(x, y, 6, s + 2) > 0.7) {
            let v = 2.4 + lit + (kit.vn(x, y, 4, s + 3) - 0.5) * 1.6 - (d < 1 ? 0 : 0.3);
            if ((y + Math.floor(kit.vn(x, 0, 20, s + 4) * 6)) % 5 === 0) v -= 1.2;           // strata
            if (kit.h2(x, 7, s + 6) < 0.05 && d > 1) v -= 1.5;                                // a crack
            c = kit.tone(P.rock, v, x, y);
          } else {
            let v = 2.3 + lit * 1.1 + (kit.vn(x, y, 7, s + 7) - 0.5) * 2.2 - d * 0.04;
            if (d < 1) v += 1.4;                                                           // the lit rim
            if (kit.h2(x, y, s + 8) < 0.06) v -= 1.6;                                      // scrub
            c = kit.tone(P.maq, v, x, y);
          }
          put(x, y, c);
        }
      }
      // trees along the ridges, a few down the slopes
      for (let i = Math.round(span * 0.09); i < span - 2; i += 3 + Math.floor(kit.h2(i, 2, s) * 6)) {
        if (cove && i <= cove[1] + 3) continue;
        const h1 = kit.h2(i, 4, s);
        if (h1 > (o.strait ? 0.55 : 0.7)) continue;
        const down = kit.h2(i, 5, s) < 0.7 ? 0 : Math.floor(kit.h2(i, 6, s) * hts[i] * 0.35);
        const x = xOf(i), yb = topOf(i) + down;
        if (h1 < 0.3) cypress(x, yb, 7 + Math.floor(kit.h2(i, 7, s) * 6)); else pine(x, yb, s);
      }
      // the watchtower on the tip, a temple on the heights, the village in the cove
      tower(xOf(2), topOf(2));
      if (span > 40 && kit.h2(si, 9, s) < 0.65) {
        let best = Math.round(span * 0.4);
        for (let i = best; i < span - 8; i++) if (hts[i] > hts[best]) best = i;
        temple(xOf(best), topOf(best));
      }
      if (cove) {
        const n = 3 + Math.floor(kit.h2(si, 12, s) * 3);
        for (let k = 0; k < n; k++) {
          const i = cove[0] + 3 + Math.round((k + 0.5) / n * (cove[1] - cove[0] - 6)), w = 4 + Math.floor(kit.h2(k, 13, s) * 3);
          house(xOf(i) - (w >> 1), H - 3, w, 3 + Math.floor(kit.h2(k, 14, s) * 2), s + k);
        }
      }
      res.spans.push({ x0: Math.min(xOf(0), xOf(span - 1)), x1: Math.max(xOf(0), xOf(span - 1)), tip: xOf(0) });
    }

    o.shores.forEach(shore);
    return res;
  }

  window.II = window.II || {};
  II.naval = Object.assign(II.naval || {}, { coast: { paint: paint } });
})();

;
// js/battle-naval-scene.js
// ════════════════════════════════════════════════════════════════════════════
//  battle-naval-scene.js — the sea battle's backdrop (M8; battle-graphics-v2
//  Phase 6): a soft sky over a pixel sea, as land is a soft sky over pixel
//  ground (Phase 5).
//
//  Baked once per (W, H, terrain, mood, seed, px, rs): the sky gradient, a soft
//  distant coastline, the headlands in pixel art (battle-naval-coast.js), the
//  water on the ships' art grid (`px` logical px per art px) with the land's
//  shadow on it, the wave strips and the clouds. Each frame: the backdrop, the
//  clouds drifting (Phase 5's sprites), the wave crests (each depth band a
//  periodic strip, scrolled — a few blits), the surf at the headlands' feet and
//  spray on their tips, the towers' braziers, the sun's glitter. After the
//  ships: the light (the time of day — II.scene's painter, shared with land)
//  and a storm's lightning in front (the rain and fog: weather-fx.js).
//
//  CONSTRAINT: the ship band fills the water (horizon+28 → H−40), so ALL land
//  sits at/above the horizon and rises into the sky — boats never sit inside a
//  cliff. Terrain render keys: 'open' (deep), 'coast' (one shore), 'strait'
//  (two shores framing a channel). `mood` is an omen seaState (clear, calm,
//  golden, overcast, red, storm, fog) or none; `light` a time of day
//  (BATTLE_TIMES_OF_DAY, or set by the omen — NAVAL_SEA_LIGHTS).
//  The shoals (naval-v2.md §20) are the sea's look only (the fleets sail over
//  them): `shoals` [[t0, t1]] as shares of the water's height from the horizon —
//  shallows over sandbars, a few rocks, surf breaking in patches on the bar. The
//  wave crests and clouds go the wind's way (`wind`: −1 … 1, its pull across).
//
//  NAVAL_SCENE.draw(ctx, { W, H, terrain, mood, frame, px, seed, rs, light, shoals, wind, plain (without the weather's wash) }) → horizon
//  NAVAL_SCENE.drawLight(ctx, { W, H, light, from, mix })
//  NAVAL_SCENE.drawForeground(ctx, { W, H, mood, frame })
// ════════════════════════════════════════════════════════════════════════════
(function () {
  window.NAVAL_SCENE = window.NAVAL_SCENE || {};

  const _cache = new Map();
  const _MAX_CACHE = 4;   // device-res bitmaps — one battle uses one
  const WAVE_P = 128;     // art px: a wave strip's period

  // Deterministic [0,1) from a seed + index.
  function _rand(seed, n) {
    const x = Math.sin((seed || 1) * 999.13 + n * 57.31) * 43758.5453;
    return x - Math.floor(x);
  }
  const horizonOf = H => Math.max(40, H * 0.22);

  // mood (omen seaState) → sky gradient [top, horizon].
  const SKY = {
    day:      ['#a6b7ad', '#d4cfa8'],
    calm:     ['#a7c4d4', '#dcd9c2'],
    clear:    ['#8db0c6', '#d2cdae'],
    golden:   ['#c1985a', '#f0dab6'],
    overcast: ['#868d85', '#b4b3a9'],
    red:      ['#6e423f', '#e6c79a'],
    rain:     ['#6e7678', '#a2a49e'],
    storm:    ['#474f57', '#7e8286'],
    fog:      ['#b6bab7', '#d8d7d2'],
  };
  // The weather's own grade over the scene (the hour's light is drawLight's).
  const WASH = {
    overcast: 'rgba(120,125,120,0.10)',
    rain:     'rgba(100,108,112,0.12)',
    storm:    'rgba(28,38,54,0.18)',
    fog:      'rgba(212,214,210,0.22)',   // lighter — the drifting foreground veil adds the rest
  };
  // terrain → the water's ramp, deep → lit, and its shores (inland reach, frac of W).
  const WATER = {
    open:   ['#082e40', '#0b3a50', '#0f4760', '#145570', '#1b6480', '#24738e', '#31839c', '#4593a8'],
    coast:  ['#0d3c4c', '#12495a', '#185769', '#1f6677', '#287584', '#348590', '#44959b', '#5aa5a6'],
    strait: ['#06263a', '#0a3146', '#0e3d53', '#134a61', '#1a586f', '#22667d', '#2d758b', '#3d8599'],
  };
  const LAND = {
    open:   [],
    coast:  [{ side: 'left', reach: 0.34 }],
    strait: [{ side: 'left', reach: 0.20 }, { side: 'right', reach: 0.20 }],
  };
  // the same shores running on into the distance behind the headlands (soft)
  const FAR = {
    open:   [],
    coast:  [{ side: 'left', reach: 0.62 }, { side: 'right', reach: 0.46 }],
    strait: [{ side: 'left', reach: 0.36 }, { side: 'right', reach: 0.36 }],
  };
  // The shallows over a shoal, deep → bare sand, and its rocks.
  const SHALLOW = ['#175f70', '#1d6c7c', '#247a88', '#2e8994', '#3c989e', '#52a8a6', '#72b8ac', '#a3c4aa', '#cdc59a'];
  const ROCK = ['#2e2c28', '#4a4740', '#77736a', '#a5a091'];
  const LAND_HAZE = { fog: 0.55, storm: 0.32, rain: 0.3, overcast: 0.28 };   // else 0.16
  // mood → the water: [tint, how far toward it, brightness]; and the sea state:
  // swell amplitude, crest density, whitecaps, wave speed.
  const MOOD_WATER = {
    rain:     ['#4c5a5c', 0.32, 0.88],
    storm:    ['#3c4650', 0.40, 0.82],
    overcast: ['#55635f', 0.28, 0.92],
    fog:      ['#b2b8b6', 0.45, 1.04],
    calm:     ['#8cc4d0', 0.12, 1.06],
    golden:   ['#d8a860', 0.12, 1.00],
    red:      ['#b0604a', 0.14, 0.95],
  };
  const SEA_STATE = {
    calm:     { amp: 0.45, dens: 0.40, white: 0.00, speed: 0.55 },
    fog:      { amp: 0.60, dens: 0.50, white: 0.00, speed: 0.70 },
    overcast: { amp: 1.15, dens: 1.10, white: 0.15, speed: 1.10 },
    rain:     { amp: 1.05, dens: 1.05, white: 0.08, speed: 1.15 },
    storm:    { amp: 1.50, dens: 1.20, white: 0.38, speed: 1.60 },
    none:     { amp: 1.00, dens: 1.00, white: 0.07, speed: 1.00 },
  };
  // Where the light puts the sun (frac of W) for the glitter; warm for a low sun.
  const SUN = {
    dawn:   { x: 0.12, low: true,  col: [255, 214, 170] },
    day:    { x: 0.62, low: false, col: [232, 244, 250] },
    bright: { x: 0.50, low: false, col: [240, 248, 255] },
    golden: { x: 0.84, low: true,  col: [255, 222, 150] },
    dusk:   { x: 0.84, low: true,  col: [255, 178, 110] },
  };

  // ── colour helpers ──
  function _rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function _mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function _u32(c, a) {
    const k = v => Math.max(0, Math.min(255, Math.round(v)));
    return ((Math.round((a == null ? 1 : a) * 255) << 24) | (k(c[2]) << 16) | (k(c[1]) << 8) | k(c[0])) >>> 0;
  }
  function _toCanvas(px32, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px32.buffer), w, h), 0, 0);
    return c;
  }

  // ── The water, one art px per canvas px ────────────────────────────────
  // A depth ramp ordered-dithered from a glaring horizon (the sky's colour on the
  // water) down to deep water, a swell of light and dark patches foreshortened
  // toward the horizon, lighter shallows off the headlands; the terrain tints
  // it, the omen's weather shifts it.
  function _waterRamp(tKey, mood, skyHz) {
    const mw = MOOD_WATER[mood];
    const ramp = WATER[tKey].map(h => {
      let c = _rgb(h);
      if (mw) { c = _mix(c, _rgb(mw[0]), mw[1]); c = c.map(v => v * mw[2]); }
      return c;
    });
    ramp.push(_mix(ramp[ramp.length - 1], _rgb(skyHz), 0.55));    // the horizon glare
    return ramp;
  }
  // A shoal's open edge in water rows at art column x: the band's edge, wavering a few rows along its length.
  function _shoalEdge(b, x, wh, seed, i) {
    const kit = II.battleFortArt.kit, base = (b[0] <= 0 ? b[1] : b[0]) * wh, near = Math.min(1, base / (wh * 0.5));
    return base + (kit.vn(x * 0.5, i * 31, 18, seed + 17) - 0.5) * (3 + near * 5);
  }
  // Where pixel (x, y) stands to the nearest shoal: f its rows in from the drawn open edge (negative: out in open
  // water), d the band's depth in rows. edges[i][x]: shoal i's drawn edge. → null far from every shoal.
  function _shoalAt(shoals, edges, x, y, wh) {
    let best = null;
    for (let i = 0; i < shoals.length; i++) {
      const d = Math.max(6, (shoals[i][1] - shoals[i][0]) * wh), f = shoals[i][0] <= 0 ? edges[i][x] - y : y - edges[i][x];
      if (f < -d * 0.35 - 4) continue;
      if (!best || f > best.f) best = { f, d };
    }
    return best;
  }
  function _water(wa, wh, tKey, mood, seed, skyHz, shoals) {
    const kit = II.battleFortArt.kit;
    const ramp = _waterRamp(tKey, mood, skyHz).map(c => _u32(c));
    const mw = MOOD_WATER[mood];
    const shallow = SHALLOW.map(h => { let c = _rgb(h); if (mw) { c = _mix(c, _rgb(mw[0]), mw[1] * 0.8); c = c.map(v => v * mw[2]); } return _u32(c); });
    const rock = ROCK.map(h => _u32(_rgb(h)));
    const edges = (shoals || []).map((b, i) => Float32Array.from({ length: wa }, (_, x) => _shoalEdge(b, x, wh, seed, i)));
    const n = ramp.length - 1, st = SEA_STATE[mood] || SEA_STATE.none;
    const shores = LAND[tKey] || [];
    const s1 = (seed * 7) % 997, s2 = (seed * 13) % 991;
    const out = new Uint32Array(wa * wh);
    for (let y = 0; y < wh; y++) {
      const t = (y + 0.5) / wh;
      const persp = 0.25 + t * 2.2;            // near rows show a broader swell
      const D = 30 / (t + 0.06);               // depth into the scene (compressed far off)
      const base = y < 1 ? n : 0.9 + (n - 1.4) * Math.pow(1 - t, 2.4);
      for (let x = 0; x < wa; x++) {
        const X = x / persp;
        const sw = kit.vn(X * 0.6, D, 16, s1) * 0.65 + kit.vn(X * 1.3, D * 1.3, 7, s2) * 0.35;
        let v = base + (sw - 0.5) * 2.2 * st.amp;
        for (let i = 0; i < shores.length; i++) {   // shallows off the headlands, the land's shadow under them
          const sh = shores[i], e = sh.side === 'left' ? x / wa : 1 - x / wa, f = e / (sh.reach * 1.2);
          if (f < 1) v += (1 - f) * Math.max(0, 1 - t * 1.6) * 1.8;
          if (e < sh.reach && y < 6) v -= (1 - y / 6) * 2.4;
        }
        const sh = edges.length ? _shoalAt(shoals, edges, x, y, wh) : null;
        if (sh) {
          // Shallowing: b runs 0 → 1 across a wide band round the edge (broken up by the sandbars' noise): the water's
          // own ramp brightens, and the shallows' colours are dithered in more and more; k how far in toward the shore.
          const bar = kit.vn(x * 0.7, y * 1.6, 14, s1 + 5), soft = Math.max(5, sh.d * 0.32);
          const u = Math.max(0, Math.min(1, (sh.f + (bar - 0.5) * soft * 1.2 + soft) / (2 * soft))), b = u * u * (3 - 2 * u);
          const k = Math.max(0, Math.min(1, sh.f / sh.d)), sv = 0.3 + b * 1.4 + k * 3.6 + (bar - 0.5) * 3.0 * k + (sw - 0.5) * 0.8;
          const cx = Math.floor(x / 7), cy = Math.floor(y / 4), lx = x - cx * 7, ly = y - cy * 4;
          const rocky = k > 0.3 && kit.h2(cx, cy, seed + 211) < 0.03 * k && lx >= 2 && lx <= 4 && ly >= 1 && ly <= 2 && !(lx === 4 && ly === 1);
          if (rocky) out[y * wa + x] = rock[ly === 1 ? 3 : lx === 2 ? 1 : 2];
          else out[y * wa + x] = kit.dith(x, y, b) ? kit.tone(shallow, sv, x, y) : kit.tone(ramp, v + b * 3, x, y);
          continue;
        }
        out[y * wa + x] = kit.tone(ramp, v, x, y);
      }
    }
    return out;
  }

  // ── The wave crests ────────────────────────────────────────────────────
  // Three depth bands, each a strip periodic in WAVE_P art px (so it scrolls
  // seamlessly): broken light crests with a dark trough under them — short and
  // dense far off, longer and sparser near; whitecaps in a rough sea.
  const BANDS = [[0, 0.22, 0.10], [0.22, 0.55, 0.20], [0.55, 1, 0.36]];   // [t0, t1, art px / frame]
  function _waveStrips(wa, wh, mood, seed) {
    const kit = II.battleFortArt.kit, st = SEA_STATE[mood] || SEA_STATE.none;
    const W2 = wa + WAVE_P;
    return BANDS.map((B, bi) => {
      const y0 = Math.floor(B[0] * wh), y1 = Math.ceil(B[1] * wh), h = Math.max(1, y1 - y0);
      const px32 = new Uint32Array(W2 * h);
      const put = (x, y, c) => { if (y >= 0 && y < h) for (let k = x % WAVE_P; k < W2; k += WAVE_P) px32[y * W2 + k] = c; };
      for (let y = 0; y < h; y++) {
        const t = (y0 + y + 0.5) / wh, gap = t < 0.25 ? 2 : t < 0.6 ? 3 : 4;
        if ((y0 + y) % gap) continue;
        const C = Math.round(7 + t * 24), L = 1 + Math.round(t * 4);
        const off = Math.floor(kit.h2(y0 + y, bi, seed) * C);
        for (let c = 0; c * C < WAVE_P - L; c++) {
          const h1 = kit.h2(c, y0 + y, seed + 31);
          if (h1 > 0.34 * st.dens) continue;
          const x = c * C + off, len = L + Math.round(kit.h2(c, y0 + y, seed + 57) * 2);
          const white = kit.h2(c, y0 + y, seed + 83) < st.white * (0.4 + t);
          const crest = white ? _u32([242, 250, 252], 0.9) : _u32([214, 236, 240], 0.28 + t * 0.4);
          for (let i = 0; i < len; i++) put(x + i, y, crest);
          if (white) put(x + 1, y - 1, _u32([248, 252, 252], 0.7));
          for (let i = 1; i < len + 1; i++) put(x + i, y + 1, _u32([4, 24, 36], 0.16 + t * 0.14));
        }
      }
      return { canvas: _toCanvas(px32, W2, h), y0: y0, h: h, speed: B[2] * st.speed };
    });
  }

  // ── The clouds — Phase 5's sprites, by the sea's weather ──
  function _cloudSpec(mood) {
    if (mood === 'storm') return { count: 7, minW: 120, varW: 120, speed: 0.10, alpha: 0.9, tint: '150,156,170', base: '64,70,86', kind: 'stratus' };
    if (mood === 'overcast' || mood === 'rain') return { count: 6, minW: 110, varW: 110, speed: 0.10, alpha: 0.8, tint: '218,222,228', base: '146,152,166', kind: 'stratus' };
    if (mood === 'fog') return { count: 3, minW: 120, varW: 80, speed: 0.06, alpha: 0.4, tint: '226,228,226', base: '186,190,190', kind: 'stratus' };
    if (mood === 'calm') return { count: 3, minW: 45, varW: 55, speed: 0.06, alpha: 0.85, tint: '252,253,255', base: '176,188,206', kind: 'cumulus' };
    return { count: 4, minW: 60, varW: 90, speed: 0.12, alpha: 0.92, tint: '252,253,255', base: '170,182,204', kind: 'cumulus' };
  }
  function _clouds(W, horizon, mood, seed) {
    if (!(window.II && II.scene && II.scene.bakeCloud)) return [];
    const cc = _cloudSpec(mood);
    let k = 0;
    const rnd = () => _rand(seed + 3, k++);
    const out = [], sc = II.scene.cloudScale(W, horizon), count = cc.count + Math.max(0, Math.round((W / 1000 - 1) * 2));
    for (let i = 0; i < count; i++) {
      const far = i % 2 === 1;
      const w = (cc.minW + rnd() * cc.varW) * (far ? 0.55 : 1) * sc, h = w * (cc.kind === 'stratus' ? 0.32 : 0.48);
      out.push({
        x0: rnd() * W, w: w, h: h,
        y: far ? horizon * (0.55 + rnd() * 0.3) : 6 + rnd() * horizon * 0.45,
        vx: cc.speed * (0.6 + rnd() * 0.8) * (far ? 0.45 : 1),
        alpha: cc.alpha * (0.75 + rnd() * 0.35) * (far ? 0.7 : 1),
        sprite: II.scene.bakeCloud(w, h, cc, rnd),
      });
    }
    return out;
  }

  // ── The soft half: the distant coastline, rising from the waterline into the
  // sky behind the headlands and hazed toward the sky (`far`); without the pixel
  // painter, the headlands themselves. Never descends below `horizon`, so it
  // can't overlap the ship band. ────────────────────────────────────────────────
  function _drawHeadland(ctx, W, horizon, seed, cfg, far, skyHz) {
    const reach = cfg.reach * W;
    const left = cfg.side === 'left';
    const x0 = left ? 0 : W - reach;
    const x1 = left ? reach : W;
    const peak = horizon * (far ? 0.58 + _rand(seed, left ? 13 : 29) * 0.14 : 0.30 + _rand(seed, left ? 11 : 23) * 0.18);
    const N = 26;
    // ridge: tallest at the outer edge, tapering to sea level at the inner edge.
    const ridgeY = t => {
      const base = horizon - (horizon - peak) * Math.pow(t, 0.72);
      const rough = Math.sin(t * 7 + seed) * 5 + Math.sin(t * 19 + seed * 2) * 2.5;
      return base + rough * t;
    };
    ctx.beginPath();
    ctx.moveTo(left ? x1 : x0, horizon);
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = left ? (x1 - t * (x1 - x0)) : (x0 + t * (x1 - x0));
      ctx.lineTo(x, ridgeY(t));
    }
    ctx.lineTo(left ? x0 : x1, horizon);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, peak, 0, horizon);
    const tone = (hex, k) => { const c = _mix(_rgb(hex), _rgb(skyHz || '#d4cfa8'), far ? k : 0); return 'rgb(' + c.map(Math.round).join(',') + ')'; };
    g.addColorStop(0, tone('#5f6a50', 0.5));
    g.addColorStop(0.55, tone('#6e7056', 0.58));
    g.addColorStop(1, tone('#8f8f7c', 0.7));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(206,206,184,0.30)';
    ctx.fillRect(x0, horizon - 14, reach, 14);
    ctx.restore();
  }

  function _bake(W, H, terrainKey, mood, seed, px, rs, shoals) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * rs); cv.height = Math.round(H * rs);
    const ctx = cv.getContext('2d');
    ctx.setTransform(rs, 0, 0, rs, 0, 0);   // baked at device resolution, blitted 1:1
    const tKey = WATER[terrainKey] ? terrainKey : 'open';
    const ha = Math.ceil(horizonOf(H) / px), horizon = ha * px;   // on the art grid
    const sk = SKY[SKY[mood] ? mood : 'day'];

    // 1. sky + the haze at the horizon
    const sg = ctx.createLinearGradient(0, 0, 0, horizon);
    sg.addColorStop(0, sk[0]); sg.addColorStop(1, sk[1]);
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, horizon);
    const hz = ctx.createLinearGradient(0, horizon - 16, 0, horizon);
    hz.addColorStop(0, 'rgba(220,216,196,0)');
    hz.addColorStop(1, 'rgba(220,216,196,0.42)');
    ctx.fillStyle = hz; ctx.fillRect(0, horizon - 16, W, 16);

    // 2. the land: the distant coastline (soft), then the headlands in pixel art
    const wa = Math.ceil(W / px), wh = Math.ceil((H - horizon) / px);
    const pixel = !!(window.II && II.battleFortArt && II.battleFortArt.kit);
    (FAR[tKey] || []).forEach((cfg, i) => _drawHeadland(ctx, W, horizon, seed + i * 7 + 3, cfg, true, sk[1]));
    let coast = null;
    if (pixel && II.naval && II.naval.coast && (LAND[tKey] || []).length) {
      coast = II.naval.coast.paint({ wa: wa, ha: ha, shores: LAND[tKey], strait: tKey === 'strait', seed: seed,
        haze: _rgb(sk[1]), hazeAmt: LAND_HAZE[mood] || 0.16 });
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(_toCanvas(coast.px32, wa, ha), 0, 0, wa * px, ha * px);
    } else (LAND[tKey] || []).forEach((cfg, i) => _drawHeadland(ctx, W, horizon, seed + i * 7, cfg, false));

    // 3. the water, on the ships' art grid
    if (pixel) {
      const water = _toCanvas(_water(wa, wh, tKey, mood, seed, sk[1], shoals), wa, wh);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(water, 0, horizon, wa * px, wh * px);
    } else {
      const wr = WATER[tKey], wg = ctx.createLinearGradient(0, horizon, 0, H);
      wg.addColorStop(0, wr[wr.length - 1]); wg.addColorStop(1, wr[1]);
      ctx.fillStyle = wg; ctx.fillRect(0, horizon, W, H - horizon);
    }
    // the surf: each shoal's drawn open edge, a water row per art column
    const surf = (shoals || []).map((b, i) => ({ edge: Int16Array.from({ length: wa }, (_, x) => Math.round(_shoalEdge(b, x, wh, seed, i))), shore: b[0] <= 0 ? -1 : 1 }))
      .filter(r => r.edge[0] > 0 && r.edge[0] < wh);
    return {
      canvas: cv, horizon: horizon, coast: coast, surf: surf,
      waves: pixel ? _waveStrips(wa, wh, mood, seed) : [],
      clouds: _clouds(W, horizon, mood, seed),
    };
  }

  function _cacheSet(key, scene) {
    if (_cache.size >= _MAX_CACHE) _cache.delete(_cache.keys().next().value);
    _cache.set(key, scene);
  }

  function _drawClouds(ctx, W, clouds, frame, wind) {
    const a0 = ctx.globalAlpha, sm = ctx.imageSmoothingEnabled, way = wind < -0.1 ? -1 : 1;
    ctx.imageSmoothingEnabled = false;
    clouds.forEach(c => {
      const span = W + c.w;
      const x = ((c.x0 + way * frame * c.vx) % span + span) % span - c.w / 2;
      ctx.globalAlpha = a0 * c.alpha;
      ctx.drawImage(c.sprite, Math.round(x - c.w / 2), Math.round(c.y - c.h / 2));
    });
    ctx.globalAlpha = a0;
    ctx.imageSmoothingEnabled = sm;
  }
  // Each band's strip twice: scrolling with the wind, and a fainter copy slower
  // the other way, so the crests shimmer rather than slide.
  function _drawWaves(ctx, waves, horizon, px, frame, wind) {
    const a0 = ctx.globalAlpha;   // (the whole sea may be coming in at an alpha: battle-naval.js)
    ctx.imageSmoothingEnabled = false;
    const way = wind < -0.1 ? -1 : 1, pull = wind == null ? 1 : 0.55 + Math.abs(wind) * 0.9;
    const wrap = v => ((v % WAVE_P) + WAVE_P) % WAVE_P;
    waves.forEach(b => {
      const y = horizon + b.y0 * px, w = b.canvas.width * px, h = b.h * px;
      const o1 = wrap(Math.floor(way * frame * b.speed * pull)), o2 = wrap(Math.floor(way * frame * b.speed * pull * 0.45));
      ctx.drawImage(b.canvas, -(WAVE_P - o1) * px, y, w, h);
      ctx.globalAlpha = a0 * 0.45;
      ctx.drawImage(b.canvas, -o2 * px - (WAVE_P >> 1) * px, y + px, w, h);
      ctx.globalAlpha = a0;
    });
  }
  // The sun on the water: pixel flecks twinkling in a lane under the sun, a long
  // warm lane from the horizon for a low sun, a short white one at midday.
  function _drawGlitter(ctx, W, H, horizon, px, frame, light) {
    const S = SUN[light];
    if (!S) return;
    const sea = H - horizon, sunX = W * S.x, N = S.low ? 110 : 70;
    const head = 'rgba(' + S.col[0] + ',' + S.col[1] + ',' + S.col[2] + ',';
    for (let i = 0; i < N; i++) {
      const d = Math.pow(((i * 37) % 100) / 100, S.low ? 1.6 : 1);      // low sun: crowded at the horizon
      const y = horizon + px * 2 + d * sea * (S.low ? 0.75 : 0.6);
      const lane = (S.low ? 10 : 24) + d * (S.low ? 110 : 120);
      const x = sunX + ((((i * 53) % 200) / 200) - 0.5) * 2 * lane;
      const tw = Math.abs(Math.sin(i * 7.1 + frame * 0.1));
      if (tw < 0.4) continue;
      ctx.fillStyle = head + (0.75 * tw * (1 - d * 0.55)).toFixed(2) + ')';
      ctx.fillRect(Math.round(x / px) * px, Math.round(y / px) * px, px * (d < 0.3 && S.low ? 3 : 1 + (i % 2)), px);
    }
  }
  // The headlands, live: surf breaking along their feet, spray bursting on the
  // tips' rocks now and then, the watchtowers' braziers flickering.
  function _drawShores(ctx, coast, horizon, px, frame) {
    const a0 = ctx.globalAlpha;
    const R = (x, y, w, c, a) => { ctx.globalAlpha = a0 * a; ctx.fillStyle = c; ctx.fillRect(x * px, y, w * px, px); };
    coast.spans.forEach((sp, si) => {
      for (let x = sp.x0; x <= sp.x1; x += 3) {
        const a = Math.sin(frame * 0.045 + x * 0.7 + si) * 0.5 + 0.5;
        if (a > 0.35) R(x, horizon, 2, '#e8f0ee', 0.35 + a * 0.5);
        if (a > 0.8) R(x + 1, horizon + px, 1, '#e8f0ee', 0.5);
      }
      const ph = (frame + si * 47) % 150;                 // a wave bursting on the tip
      if (ph < 40) {
        const u = ph / 40;
        for (let j = 0; j < 7; j++) {
          const h = _rand(si * 13 + Math.floor((frame + si * 47) / 150), j);
          R(sp.tip + Math.round((h - 0.5) * 8 * u), horizon - Math.round((1.5 + h * 7) * Math.sin(u * Math.PI)) * px, 1, '#f2f8f8', 0.9 * (1 - u * 0.6));
        }
      }
    });
    coast.fires.forEach((f, i) => {
      const fl = Math.sin(frame * 0.3 + i * 2) * 0.5 + 0.5;
      R(f.x, f.y * px, 1, fl > 0.5 ? '#ffe24a' : '#ff8a2a', 1);
      if (fl > 0.3) R(f.x, (f.y - 1) * px, 1, '#ff8a2a', 0.8);
      if (fl > 0.75) R(f.x + (i % 2 ? 1 : -1), (f.y - 2) * px, 1, '#cc2e0c', 0.7);
    });
    ctx.globalAlpha = a0;
  }
  // Surf breaking along each shoal's open edge, now and then a wave bursting over it.
  function _drawSurf(ctx, W, rows, horizon, px, frame) {
    const a0 = ctx.globalAlpha, wa = Math.ceil(W / px);
    rows.forEach(({ edge, shore }, si) => {
      for (let x = (si * 2) % 3; x < wa; x += 3) {
        const patch = Math.sin(x * 0.045 + si * 1.7) + Math.sin(x * 0.11 + si * 4.3) * 0.6;
        if (patch < 0.35) continue;                                       // breakers where the bar comes up, not along it all
        const row = edge[Math.min(x, edge.length - 1)] + shore * 2, y = horizon + row * px, near = Math.min(1, row / 120);
        const a = Math.sin(frame * 0.05 + x * 0.55 + si * 2.1) * 0.5 + 0.5, b = _rand(si + 3, x);
        if (a < 0.5 || b < 0.35) continue;
        ctx.globalAlpha = a0 * (0.18 + a * 0.4) * Math.min(1, patch - 0.35 + 0.3);
        ctx.fillStyle = '#eef6f2';
        ctx.fillRect(x * px, y, (1 + (b > 0.7 ? 1 : 0) + Math.round(near)) * px, px);
        if (a > 0.85) ctx.fillRect((x + 1) * px, y - px, px, px);
      }
    });
    ctx.globalAlpha = a0;
  }
  // God-rays — warm diagonal light shafts from the sky into the water.
  function _drawRays(ctx, W, horizon, frame) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x = W * (0.30 + i * 0.16) + Math.sin(frame * 0.01 + i) * 10;
      const g = ctx.createLinearGradient(x, 0, x + 50, horizon * 2.4);
      g.addColorStop(0, 'rgba(255,222,150,0.10)');
      g.addColorStop(1, 'rgba(255,222,150,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 14, 0); ctx.lineTo(x + 14, 0);
      ctx.lineTo(x + 64, horizon * 2.4); ctx.lineTo(x + 24, horizon * 2.4);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // Foreground fog — a soft flat veil, denser toward the distant horizon, with
  // broad feathered banks that gently sway.
  // A storm's lightning: a periodic flash over the whole scene (the rain and fog are the weather's
  // own layer, weather-fx.js).
  // With most flashes a bolt (II.scene.makeBolt) on _drawFlash's clock: under the clouds, down to the
  // sea's horizon.
  let _seaBolt = null;
  function _drawBolt(ctx, W, horizon, frame) {
    const fc = frame % 420, n = Math.floor(frame / 420);
    if (fc >= 8 || !(window.II && II.scene && II.scene.makeBolt)) return;
    if (!_seaBolt || _seaBolt.n !== n) _seaBolt = { n, b: _rand(n + 1, 5) < 0.7 ? II.scene.makeBolt(W, horizon) : null };
    if (!_seaBolt.b) return;
    const a0 = ctx.globalAlpha;
    ctx.globalAlpha = a0 * (fc < 3 ? 1 : 0.45);
    ctx.drawImage(_seaBolt.b.cv, _seaBolt.b.x, 0);
    ctx.globalAlpha = a0;
  }
  function _drawFlash(ctx, W, H, frame) {
    const fc = frame % 420;
    if (fc < 3 || (fc > 6 && fc < 8)) {
      ctx.fillStyle = 'rgba(230,234,245,' + (fc < 3 ? 0.20 : 0.10) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  NAVAL_SCENE.draw = function (ctx, opts) {
    opts = opts || {};
    const W = opts.W, H = opts.H;
    const terrain = WATER[opts.terrain] ? opts.terrain : 'open';
    const mood = opts.mood || 'none';
    const seed = opts.seed || 1, px = opts.px || 3, rs = opts.rs || 1;
    const shoals = opts.shoals || [];
    const key = [W, H, terrain, mood, seed, px, rs, shoals.map(b => b.map(v => v.toFixed(3)).join('-')).join('/')].join('|');
    let sc = _cache.get(key);
    if (!sc) { sc = _bake(W, H, terrain, mood, seed, px, rs, shoals); _cacheSet(key, sc); }
    ctx.drawImage(sc.canvas, 0, 0, W, H);
    const frame = opts.frame || 0;
    if (mood === 'storm') _drawBolt(ctx, W, sc.horizon, frame);
    _drawClouds(ctx, W, sc.clouds, frame, opts.wind);
    _drawWaves(ctx, sc.waves, sc.horizon, px, frame, opts.wind);
    if (sc.surf.length) _drawSurf(ctx, W, sc.surf, sc.horizon, px, frame);
    if (sc.coast) _drawShores(ctx, sc.coast, sc.horizon, px, frame);
    if (mood !== 'storm' && mood !== 'overcast' && mood !== 'fog') _drawGlitter(ctx, W, H, sc.horizon, px, frame, opts.light || 'day');
    if (mood === 'golden') _drawRays(ctx, W, sc.horizon, frame);
    if (WASH[mood] && !opts.plain) { ctx.fillStyle = WASH[mood]; ctx.fillRect(0, 0, W, H); }
    return sc.horizon;
  };

  // The hour's light over sea, sky and ships (II.scene's painter, as on land);
  // `from` → `light` crossfades as `mix` runs 0 → 1 (the omen's light coming in).
  NAVAL_SCENE.drawLight = function (ctx, opts) {
    const paint = window.II && II.scene && II.scene.paintLight;
    if (!paint) return;
    const W = opts.W, H = opts.H, hz = horizonOf(H), mix = opts.mix == null ? 1 : opts.mix;
    const a0 = ctx.globalAlpha;
    if (mix < 1 && opts.from && opts.from !== 'day') { ctx.globalAlpha = a0 * (1 - mix); paint(ctx, opts.from, W, H, hz); }
    if (mix > 0 && opts.light && opts.light !== 'day') { ctx.globalAlpha = a0 * mix; paint(ctx, opts.light, W, H, hz); }
    ctx.globalAlpha = a0;
  };

  // In front of the fleet: a storm's lightning. (The rain and the fog: weather-fx.js, in the ships' order.)
  NAVAL_SCENE.drawForeground = function (ctx, opts) {
    opts = opts || {};
    if (opts.mood === 'storm') _drawFlash(ctx, opts.W, opts.H, opts.frame || 0);
  };

  NAVAL_SCENE.palette = { WATER, SHALLOW, MOOD_WATER, SEA_STATE, SKY };      // (the 2D battle's flat sea: battle-sea-2d.js; the omen's: omen-camp-sea.js)
  NAVAL_SCENE.clearCache = function () { _cache.clear(); };
  // The weather's wash for a mood, over a frame (the deck's sky turning at the omen's sign: omen-camp.js).
  NAVAL_SCENE.paintWash = function (ctx, mood, w, h) {
    if (!WASH[mood]) return;
    ctx.fillStyle = WASH[mood];
    ctx.fillRect(0, 0, w, h);
  };

  // The battle's rows on a canvas H tall: the horizon, and the band the battle's one sea maps onto (battle-naval.js).
  NAVAL_SCENE.rows = function (H) { const horizon = Math.max(40, H * 0.22); return { horizon: horizon, top: horizon + 14, bot: H - 24 }; };
  // Each sea's shoals, by its battle key, as bands of the battle field's depth (NAVAL_SIM.field.h, 0 the far shore).
  const SHOALS = { coastal: [[0, 400]], strait: [[0, 520], [1180, 1700]] };
  // A sea's shoals as shares of the scene's water height, for draw's `shoals`; a band along the far edge runs on to
  // the horizon, one along the near edge to the screen's foot.
  NAVAL_SCENE.shoalsFor = function (seaKey, H, px) {
    const bands = SHOALS[seaKey], FH = window.NAVAL_SIM ? NAVAL_SIM.field.h : 1700;
    if (!bands) return [];
    const R = NAVAL_SCENE.rows(H), hz = Math.ceil(horizonOf(H) / (px || 3)) * (px || 3), k = (R.bot - R.top) / FH;
    const t = y => Math.max(0, Math.min(1, (R.top + y * k - hz) / (H - hz)));
    return bands.map(([a, b]) => [a <= 0 ? 0 : t(a), b >= FH ? 1 : t(b)]);
  };
})();

;
// js/battle-sea-sim.js
// ============================================================================
//  battle-sea-sim.js — the sea battle's rules where every ship is a unit of its own (docs/features/naval-v3.md). II.seaBattle.sim.
//  Its numbers: data-battle-sea.js over NAVAL_SIM.
//
//  A unit: q (S.squads holds one a ship), q.s its ship.
//    create(attacker, defender, { terrain, weather, wind, omen, side, live, seed, level })  side: whose seat is the player's, when
//                         both fleets are of his people; level: easy | normal | hard, how quickly the other side thinks
//    place(S, q, x, y, h) before the battle, inside zone(side); start(S); step(S): a tick (DT s)
//    order(S, q, o, add)  o: { type: 'hold', h } | { type: 'row', x, y, h, pace, grp } | { type: 'attack', target } | { type: 'join', target }
//                         (tie up to a friend in a boarding and send the men across); add: after the ones it has
//    stance(S, q, key)    ram | shear | board (how it attacks); the missile ships: decks | hulls
//    pace(S, q, fast)     ramming speed or an easy stroke; cut(S, q) hacks the ropes of a boarding
//    aim(S, q, f)         what an attack from here would be: { kind: 'side' | 'bow' | 'shear' | 'board' | 'shoot', us, them, way, odds }
//    S.w, S.h             the sea, sized by the fleets (fieldFor), S.apart between their lines
//    result(S)            what it came to (applyNavalOutcome reads it); rafts(S): the boardings, for the view
//
//  - One helmsman for every move (_goTo → _choose): he looks a few seconds ahead along each thing he could do (ahead, to either side,
//    slower, astern, round on the spot) and takes the one that has him in place soonest without touching a friend. Ships sent together
//    (order.grp) come in together and trade places when that is shorter; an idle one makes room. Enemies are never steered round.
//  - No attack needs an angle. A ram is driven in wherever it lands: a side or quarter is stove in (_strike), bow to bow the heavier
//    and faster comes off better (_clash). Hooks fly from wherever the hulls come near; the ropes swing the two together (_hauled).
//  - Ropes tie any two ships (S.ties: a threw them at b; sa, sb the side each lies on of the other): one a side of an enemy, who then
//    splits his men, and more outside their friends, sending men over the decks between. All of them lie still, open to a ram.
//  - Shear: run close along it to snap its oars, then come round and ram, one order.
//  - A fight over, a ship goes for the next enemy near (_next) until told to halt.
// ============================================================================
(function () {
  const G0 = window.NAVAL_SIM;
  const N = Object.assign({}, G0, window.BATTLE_SEA);
  let DT = N.tick;                                        // a tick: longer in an auto-resolved battle (step)
  const LEN = N.keelHalf, BEAM = N.beam, RAD = Math.PI / 180;
  const PACE = N.pace, SPRINT = N.sprint, RANK = N.rank, SIDES = ['atk', 'def'];

  const _other = side => (side === 'atk' ? 'def' : 'atk');
  const _clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const _wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  function _rng(seed) {
    let a = seed >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const _fighting = s => s.state === 'ok' || s.state === 'lock';
  const _alive = q => !!q && q.up.length > 0;
  // Where a side may place its ships: its own water, up to a little short of where the lines form.
  // The sea for two fleets (N.field): as wide as their longer line and the room past its ends, as deep as that asks.
  function fieldFor(a, b) {
    const abreast = l => { const m = l.filter(s => s.type === 'missile').length; return Math.max(1, m, l.length - m); }, F = N.field, n = Math.max(abreast(a), abreast(b));
    const h = Math.round(Math.min(F.most, F.open + F.line * N.gap * (n - 1)));
    return { w: h + F.deep, h, apart: Math.min(N.apart.most, N.apart.one + N.apart.ship * n) };
  }
  // A side's own water while placing: from its line to the sea's borders; in: what a ship can be put in of it.
  const zone = (S, side, inner) => { const FW = S.w, FH = S.h, b = FW / 2 - S.apart / 2 + 150, e = inner ? N.edge : 0; return { x0: side === 'atk' ? e : FW - b, x1: side === 'atk' ? b : FW - e, y0: e, y1: FH - e }; };

  // ── The wind. It blows toward `angle` (0: from the attacker's edge to the defender's). Its force by the weather; asked for in
  // a calm, a fresh one.
  function _windOf(S, o) {
    const F = N.wind.force, way = o.wind;
    let force = way === 'calm' ? 0 : F[o.weather] != null ? F[o.weather] : F.clear;
    if (way && way !== 'calm' && !force) force = F.clear;
    let angle = { with: 0, against: Math.PI, across: Math.PI / 2 }[way];
    if (angle == null) angle = [0, Math.PI, Math.PI / 2, -Math.PI / 2][Math.floor(S.rng() * 4)] + (S.rng() - 0.5) * 0.5;
    return { force, angle, veerAt: N.wind.veerAt[0] + S.rng() * (N.wind.veerAt[1] - N.wind.veerAt[0]), veered: false };
  }
  // How the wind takes a ship heading h (or a volley shot that way): 1 ± k at full force, straight with it or into it; a Weather
  // Eye's side never has it against him.
  const _windK = (S, side, h, k) => { const m = 1 + k * S.wind.force * Math.cos(h - S.wind.angle); return S.rules[side].weatherEye ? Math.max(1, m) : m; };

  // What a side brings to the battle: its admiral's skills and level, and on the player's side his realm and
  // omen, on an AI's its boost.
  function _rulesOf(army, coastal, omen) {
    const adm = typeof armyGeneral === 'function' ? armyGeneral(army) : null;
    const sk = (adm && adm.skills) || [], nav = id => sk.indexOf(id) >= 0;
    const r = {
      admiral: !!adm,
      boardMult: nav('nav_t2a') ? 1.30 : 1,                             // Boarding Master
      fightFounder: nav('nav_t2c'),                                     // Fight to the Waterline
      sinkImpact: nav('nav_t3a'),                                       // Sink on Impact
      crossT: nav('pilot_t2a'),                                         // Crossing the T: +25% while its line outnumbers theirs
      flankMult: nav('pilot_t3a') ? 1.45 : 1,                           // Encirclement: flank hits
      masterStrait: nav('pilot_t3c'),                                   // Master of the Strait
      weatherEye: nav('pilot_t2c') || nav('pilot_t3a'),                 // Weather Eye / Encirclement negate terrain, and a wind against them
      deal: 1, take: 1,
      moraleBonus: 0, moraleMult: 1, moraleFloor: 0, moraleGain: 0, statsGain: false,
      drain: 0, foeMorale: 0, foeDrain: 0, extraVolley: false,
    };
    const fid = army && army.faction, mine = fid === II.utils.playerKey();
    if (mine) {
      const str = typeof treasuryStrain === 'function' ? treasuryStrain(typeof G !== 'undefined' && G ? G.gold : 0) : null;
      if (str) { r.deal *= str.attackMult || 1; r.moraleMult *= str.moraleMult || 1; }
      if (window.politics && typeof politics.activeModifiers === 'function') r.moraleBonus += politics.activeModifiers().battleMoraleBonus || 0;
      const mb = typeof getMissionBattleBuffs === 'function' ? getMissionBattleBuffs((army && army.homeRegionId) || 'roma_cap') : null;
      if (mb) { r.deal *= mb.attackMult || 1; r.take *= mb.takeMult || 1; r.moraleBonus += mb.moraleBonus || 0; }
      // The sea omen is the player's augury.
      if (omen) {
        const M = omen.mods || {}, St = omen.starting || {};
        r.deal *= M.dealMult || 1;
        r.take *= M.takeMult || 1;
        r.moraleBonus += St.attackerMorale || 0;
        r.drain = M.attackerDrain || 0;
        r.foeMorale = St.defenderMorale || 0;
        r.foeDrain = M.defenderDrain || 0;
        r.extraVolley = !!(omen.oneShot && omen.oneShot.extraVolley);
      }
    } else if (fid && fid !== 'neutral' && typeof _aiCombatBoost === 'function') {
      const b = _aiCombatBoost(fid, adm);
      r.deal *= b; r.moraleMult *= b;
    }
    if (adm && typeof navalAdmiralBattleMods === 'function') {
      const am = navalAdmiralBattleMods(adm);
      r.deal *= am.dealMult || 1; r.take *= am.takeMult || 1; r.moraleBonus += am.moraleBonus || 0;
      r.moraleFloor = Math.max(r.moraleFloor, am.moraleFloor || 0);
      r.moraleGain += am.moraleGainPerRound || 0;
      if (am.statsGainPerRound) r.statsGain = true;
      r.foeMorale += am.enemyMorale || 0;
    }
    // Headland Ambush / Ghost Fleet: a coastal or strait ambush shakes the enemy at the start.
    if (coastal) r.foeMorale -= nav('pilot_t3b') ? 20 : nav('pilot_t2b') ? 12 : 0;
    return r;
  }

  // ── Ships and squadrons ───────────────────────────────────────────────────
  // A ship is its builder's people's (II.navies): their hull, ram, volley, armour, nerve and marines, their speed and turn,
  // their helm, and their traits. Its hull is the share it has left of that whole.
  function _ship(S, side, sh, i, extraMarines) {
    const type = sh.type === 'missile' ? 'missile' : 'assault', tier = _clamp(Number(sh.tier) || 1, 1, 3), t0 = tier - 1;
    // (a hired ship: its squadron's edge on its people's numbers, and e on their speed, helm and range: naval-v2.md §23)
    const b = II.navies.shipStats({ type, tier, builder: sh.builder, band: sh.band }, S.armies[side] && S.armies[side].faction), n = NAVAL_NAVIES[b.people];
    const e = b.edge || { speed: 1, helm: 0, range: 1 };
    const vm = typeof shipVetMult === 'function' ? shipVetMult(sh) : 1;
    const own = sh.marines != null ? _clamp(sh.marines, 0, b.marines) : b.marines, marines = own + extraMarines, nerve = b.morale + 22;
    const left = sh.hp != null ? _clamp(sh.hp / (sh.maxHp || b.hull), 0, 1) : 1;
    return {
      id: side + i, side, type, role: type, tier, rec: sh, q: null, sb: i * 1.7 + (type === 'missile' ? 0.7 : 0),
      people: b.people, helm: Math.max(n.helm, e.helm), board: n.board ? N.fit.board : 1, range: (n.range || 1) * e.range, shootFleeing: !!n.shootFleeing, highSides: n.highSides || 1, sail: n.sail || null,
      x: 0, y: 0, h: 0, v: 0, lx: 0, ly: 0, want: 0,
      hull: left * b.hull * vm, maxHull: b.hull * vm, ram: b.ram * vm, volley: b.volley * vm, armour: b.hullArmour,
      marines, maxMarines: b.marines + extraMarines, own, extra: extraMarines, vm, rowers: 1, spent: false, oars: 1, nerve, nerve0: nerve,
      speed: N.speed[type] * (1 - t0 * N.speed.tierLoss) * Math.pow(n.speed, N.fit.even) * e.speed, turn: (N.turn.base - t0 * N.turn.perTier) * RAD * Math.pow(n.turn, N.fit.even),
      state: 'ok', stuck: 0, back: 0, backK: 0, cool: 0, lock: null, hooked: false, hook: 0, leak: 0, flagship: false, foe: null, retarget: S.rng() * 1.2, aimed: 0,
      volleyT: 1 + S.rng() * 2.4, runBlow: false, sinkProg: 0, sunk: false, fleeing: false, fireT: 0, end: null, captor: null, slot: 0, imp: null, by: null, shx: 0, shy: 0, oarP: 1, oarS: 1, lockT: 0, lockMode: 'side', off: 0, berth: null, berthSide: 0, shorn: null, pass: 0, past: 0, room: 0, runT: 0, wp: null, w: 0, con: null, conAt: 0,
    };
  }
  function _unit(S, side, s, i) {
    const q = { id: 'u' + s.id, side, n: i + 1, name: s.type === 'missile' ? 'Archer ship' : 'Ram ship', role: s.type, s, ships: [s], up: [s], x: 0, y: 0, cx: 0, cy: 0, order: { type: 'hold', h: side === 'atk' ? 0 : Math.PI }, queue: [],
      stance: 'ram', aim: 'decks', fast: false, sprint: false, pull: 0, runT: 0, heat: 0, threat: null, free: false, day: 0.9 + S.rng() * 0.2, aiWait: 0, near: null, nearD: 1e9, range: s.range, cutT: 0, wing: 0 };
    s.q = q;
    return q;
  }
  const _put = (q, x, y, h) => { const s = q.s; s.x = s.lx = q.x = q.cx = x; s.y = s.ly = q.y = q.cy = y; s.h = h; s.v = 0; };
  // The ram ships in one line, the archers behind it, the heaviest in the middle; a second rank once the line is full.
  function _deploy(S, side) {
    const FW = S.w, FH = S.h, all = S.ships.filter(s => s.side === side), X = dx => (side === 'atk' ? dx : FW - dx), h = side === 'atk' ? 0 : Math.PI, mid = FH / 2, front = FW / 2 - S.apart / 2, units = [];
    const lay = (list, x) => {
      const n = list.length, gap = Math.min(N.gap, (FH - 1000) / Math.max(1, n - 1)), order = list.slice().sort((a, b) => b.tier - a.tier), at = [];
      order.forEach((s, i) => { at[(n >> 1) + (i % 2 ? -1 : 1) * ((i + 1) >> 1) * (n % 2 || i % 2 ? 1 : 1) - (n % 2 ? 0 : 0)] = s; });
      const row = Object.keys(at).map(Number).sort((a, b) => a - b).map(k => at[k]);
      row.forEach((s, i) => { const q = _unit(S, side, s, units.length); _put(q, X(x), mid + (i - (n - 1) / 2) * gap, h); q.wing = n > 4 ? (i < n * 0.26 ? -1 : i >= n * 0.74 ? 1 : 0) : 0; units.push(q); });
    };
    const ram = all.filter(s => s.type === 'assault'), bow = all.filter(s => s.type === 'missile');
    lay(ram, front); if (bow.length) lay(bow, front - 190);
    if (S.navy[side].board) units.forEach(q => { if (q.role === 'assault') q.stance = 'board'; });
    S.squads = S.squads.filter(q => q.side !== side).concat(units);
    if (S.rules[side].admiral) { const c = ram.slice().sort((a, b) => b.tier - a.tier)[0] || all[0]; if (c) c.flagship = true; }
  }

  function create(attacker, defender, o) {
    o = o || {};
    const ST = (typeof NAVAL_CONSTANTS !== 'undefined' && NAVAL_CONSTANTS.seaTerrain) || {};
    let tk = o.terrain;
    if (tk === 'open') tk = 'deep'; else if (tk === 'coast') tk = 'coastal';
    const terrainKey = ST[tk] ? tk : ((typeof NAVAL_CONSTANTS !== 'undefined' && NAVAL_CONSTANTS.defaultSeaTerrain) || 'deep');
    const td = ST[terrainKey] || {}, coastal = terrainKey === 'coastal' || terrainKey === 'strait';
    const ws = o.weather && II.weather ? II.weather.seaMods(o.weather, terrainKey) : { ramMult: 1, volleyMult: 1 };
    const pk = II.utils.playerKey();
    const playerSide = o.side || (attacker && attacker.faction === pk ? 'atk' : defender && defender.faction === pk ? 'def' : null);
    const S = {
      armies: { atk: attacker, def: defender }, playerSide, terrainKey, coastal, terrRam: (td.ramMult || 1) * ws.ramMult, terrVolley: (td.volleyMult || 1) * ws.volleyMult,
      rules: { atk: _rulesOf(attacker, coastal, playerSide === 'atk' ? o.omen : null), def: _rulesOf(defender, coastal, playerSide === 'def' ? o.omen : null) },
      rng: o.seed != null ? _rng(o.seed) : Math.random, seat: { atk: o.live && playerSide === 'atk' ? 'player' : 'ai', def: o.live && playerSide === 'def' ? 'player' : 'ai' },
      level: N.levels[o.level] || N.levels.normal,
      w: 0, h: 0, apart: 0, ships: [], squads: [], ties: [], phase: 'plan', t: 0, tick: 0, resolveT: 0, morale: { atk: 100, def: 100 }, slide: { atk: 0, def: 0 }, broken: { atk: false, def: false }, retreated: null,
      winner: null, ev: [], n0: { atk: 0, def: 0 }, outnumbers: { atk: false, def: false }, flag: { atk: null, def: null }, waverAt: { atk: 0, def: 0 },
      // Each fleet's own people: how it fights (Board first, the AI's plan), whoever built its ships.
      navy: { atk: II.navies.rules(II.navies.of(attacker && attacker.faction)), def: II.navies.rules(II.navies.of(defender && defender.faction)) },
    };
    S.wind = _windOf(S, Object.assign({}, o, { weather: o.weather || 'clear' }));
    const fleets = [['atk', attacker], ['def', defender]].map(([side, army]) => {
      const list = (army && Array.isArray(army.ships)) ? army.ships.slice() : [];
      const figs = army && Array.isArray(army.units) && army.units.length ? army.units.reduce((t, u) => t + (u && u.figureCount || 0), 0)   // (men: army.troops and its like count units)
        : ((army && army.troops) || 0) + ((army && army.lightInf) || 0) + ((army && army.cavalry) || 0) + ((army && army.archers) || 0);
      if (!list.length && figs > 0) list.push({ type: 'assault', tier: 1 });   // marine-only fallback
      return [side, list, figs];
    });
    Object.assign(S, fieldFor(fleets[0][1], fleets[1][1]));
    fleets.forEach(([side, list, figs]) => {
      const carriers = list.filter(sh => sh.type !== 'missile').length || list.length || 1;
      const NC = typeof NAVAL_CONSTANTS !== 'undefined' ? NAVAL_CONSTANTS : {};
      const extra = figs * (NC.embarkAttackMult || 0.45) / carriers;            // an army aboard adds to the marines of the ships that fight hand to hand
      list.forEach((sh, i) => S.ships.push(_ship(S, side, sh, i, sh.type === 'missile' ? 0 : extra)));
      S.n0[side] = list.length;
      const floor = S.rules[side].moraleFloor;
      S.waverAt[side] = floor >= 100 ? -1 : Math.max(10, N.waverAt - floor);    // No Surrender and the like: it stands longer; a floor of 100 never breaks
      _deploy(S, side);
    });
    S.flag.atk = S.ships.find(s => s.side === 'atk' && s.flagship) || null;
    S.flag.def = S.ships.find(s => s.side === 'def' && s.flagship) || null;
    return S;
  }
  const squadsOf = (S, side) => S.squads.filter(q => q.side === side);
  function place(S, q, x, y, h) {
    if (S.phase !== 'plan') return;
    const Z = zone(S, q.side, true);
    _put(q, _clamp(x, Z.x0, Z.x1), _clamp(y, Z.y0, Z.y1), h == null ? q.s.h : h);
    q.order = { type: 'hold', h: q.s.h }; q.queue.length = 0;
  }

  // ── The one door for every order ──────────────────────────────────────────
  function order(S, q, o, add) {
    if (o.type === 'row') { o.x = _clamp(o.x, N.edge, S.w - N.edge); o.y = _clamp(o.y, N.edge, S.h - N.edge); }
    if (add && (q.order.type !== 'hold' || q.queue.length)) { q.queue.push(o); return; }
    q.queue.length = 0; _take(S, q, o);
  }
  function _take(S, q, o) {
    const s = q.s;
    q.order = o; q.free = false;
    s.berth = null; s.shorn = null; s.pass = 0; s.past = 0; s.con = null; s.room = 0; s.runT = 0; s.wp = null; s.hook = 0;
    if (o.type !== 'attack' && s.back > 0 && s.back < 2.6) s.back = 0;      // an order given breaks off what it was doing on its own
    if (o.type === 'attack') s.foe = o.target.s;
    S.ev.push({ k: 'order', q, o });
  }
  // Done with an order: the next, or it holds and says it is free.
  // A fight over: the nearest enemy within reach next, rather a friend's boarding that needs men. Told to halt, or put in a
  // place, it stays. The AI's do the same, and think again after.
  function _next(S, q) {
    if (S.phase !== 'fight' || q.s.state !== 'ok') return false;
    let b = null;
    S.squads.forEach(f => {
      if (f.side === q.side || !(f.s.state === 'ok' || f.s.state === 'lock')) return;
      const d = _gap(q.s, f.s); if (d > N.next) return;
      const on = S.squads.filter(m => m !== q && m.side === q.side && m.s.state === 'ok' && m.order.type === 'attack' && m.order.target === f).length;
      const R = f.s.state === 'lock' ? raft(S, f.s) : null, odds = R ? _men(R, q.side) / Math.max(1, _men(R, f.side)) : 0, c = d + on * 130 + (R ? (odds < 1.6 ? -160 : 180) : 0);
      if (!b || c < b.c) b = { c, f };
    });
    if (!b) return false;
    if (q.role === 'assault' && !stanceReady(q, q.stance)) q.stance = 'ram';
    _take(S, q, { type: 'attack', target: b.f, auto: true }); return true;
  }
  function _done(S, q, h, at) {
    if (q.queue.length) { _take(S, q, q.queue.shift()); return; }
    if (!at && (q.order.type === 'attack' || q.order.type === 'join') && _next(S, q)) return;
    q.order = { type: 'hold', h: h == null ? null : h, x: at ? at.x : null, y: at ? at.y : null, grp: at ? at.grp : null }; q.free = !at; q.fast = false;      // (put in a place, it holds it; a fight over, it waits for you)
    if (!at) S.ev.push({ k: 'free', q });
  }
  const _foes = (S, side) => S.squads.filter(f => f.side !== side && f.up.length);
  const _gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function stanceReady(q, key) { return key !== 'board' || q.s.marines > Math.max(3, q.s.maxMarines * 0.2); }
  function stance(S, q, key) {
    if (!stanceReady(q, key)) return false;
    if (q.role === 'missile') q.aim = key; else { q.stance = key; q.s.hook = 0; }
    S.ev.push({ k: 'stance', q, key });
    return true;
  }
  const canRun = q => !q.s.sail && !q.s.spent && q.s.rowers > 0.12;
  function pace(S, q, fast) { if (fast && !canRun(q)) return false; q.fast = !!fast; return true; }
  // ── Ropes: who is tied to whom ────────────────────────────────────────────
  const _tied = (S, s) => S.ties.filter(T => T.a === s || T.b === s), _far = (T, s) => (T.a === s ? T.b : T.a), _foeTie = T => T.a.side !== T.b.side;
  // Every ship hanging together with s, itself first.
  function raft(S, s) { const R = [s]; for (let i = 0; i < R.length; i++) S.ties.forEach(T => { if (T.a === R[i] || T.b === R[i]) { const o = _far(T, R[i]); if (!R.includes(o)) R.push(o); } }); return R; }
  const _men = (R, side) => R.reduce((t, x) => t + (x.side === side ? x.marines : 0), 0);
  // What s is in, read again after any rope is thrown or cut: the enemy it fights (else the friend it is tied to), and how.
  function _relock(S, s) {
    const l = _tied(S, s), f = l.find(_foeTie), T = f || l[0];
    s.lock = T ? _far(T, s) : null; s.hooked = !!T && T.a === s; s.lockMode = l.length && l.every(T => T.mode === 'bow') ? 'bow' : 'side';
    if (!T) s.lockT = 0;
    return l.length;
  }
  // Ropes gone (every tie that `gone` says): a ship with none left is free again after `stuck` s.
  function _untie(S, gone, stuck, cool) {
    const was = S.ties.filter(gone); if (!was.length) return;
    S.ties = S.ties.filter(T => !gone(T));
    // (friends tied up with no enemy left among them let go too)
    const idle = S.ties.filter(T => !_foeTie(T) && !raft(S, T.a).some(x => _tied(S, x).some(_foeTie)));
    S.ties = S.ties.filter(T => !idle.includes(T));
    new Set(was.concat(idle).flatMap(T => [T.a, T.b])).forEach(x => {
      if (_relock(S, x) || x.state !== 'lock') return;
      x.state = 'ok'; x.imp = null; x.v = 0; x.foe = null; x.berth = null; x.stuck = stuck; x.cool = Math.max(x.cool, cool); x.off = S.rng() < 0.5 ? -1 : 1;
      if (x.q.order.type === 'join') _done(S, x.q, x.h);
    });
  }
  // Hacking the ropes: a few seconds of it, and the men on their decks are lost. It falls off and backs clear.
  const canCut = q => q.s.state === 'lock' && q.s.lockT > 1.5 && !q.cutT;
  function cutLoose(S, q) { if (!canCut(q)) return false; q.cutT = 3; S.ev.push({ k: 'cutting', q }); return true; }
  function _cutting(S) {
    S.squads.forEach(q => {
      if (!q.cutT) return;
      const s = q.s;
      if (s.state !== 'lock') { q.cutT = 0; return; }
      if ((q.cutT -= DT) > 0) return;
      q.cutT = 0;
      const l = _tied(S, s), from = l.map(T => _far(T, s)), e = s.lock;
      if (l.some(_foeTie)) s.marines *= 0.85;
      let ux = 0, uy = 0; from.forEach(o => { const d = Math.hypot(s.x - o.x, s.y - o.y) || 1; ux += (s.x - o.x) / d; uy += (s.y - o.y) / d; });
      _untie(S, T => T.a === s || T.b === s, 0.3, 3);
      from.forEach(o => { if (o.side !== s.side) { o.nohook = o.nohook || {}; o.nohook[s.id] = S.t + 12; } });
      s.nohook = {}; from.forEach(o => { s.nohook[o.id] = S.t + 12; });
      s.stuck = 0; s.shx = ux * 8; s.shy = uy * 8; s.back = 3; s.backK = 0.6;
      S.ev.push({ k: 'cut', q });
      if (q.order.type === 'attack' && q.order.target.s === e) _done(S, q, s.h);
    });
  }
  // A side of h to lie along for s: none tied there, no friend nearer to it on the way.
  const _open = (S, s, h, sd) => !S.ties.some(T => (T.b === h && T.sb === sd) || (T.a === h && T.sa === sd)) && !S.ships.some(o => o !== s && o.side === s.side && o.state === 'ok' && o.berth === h && o.berthSide === sd && _gap(o, h) < _gap(s, h));
  // Where s can tie up to get its men at e (or, e a friend, to him): a side of e, else the outside of a friend already there.
  function _berthAt(S, s, e) {
    const lat = -(s.x - e.x) * Math.sin(e.h) + (s.y - e.y) * Math.cos(e.h), sd = lat >= 0 ? 1 : -1;
    if (_open(S, s, e, sd)) return { h: e, sd }; if (_open(S, s, e, -sd)) return { h: e, sd: -sd };
    let b = null;
    raft(S, e).forEach(f => { if (f === s || f.side !== s.side || f === e) return; [1, -1].forEach(k => { if (!_open(S, s, f, k)) return; const d = Math.hypot(f.x - Math.sin(f.h) * k * 60 - s.x, f.y + Math.cos(f.h) * k * 60 - s.y); if (!b || d < b.d) b = { h: f, sd: k, d }; }); });
    return b;
  }
  // What an attack by q on f would be, from where they are now.
  // Where the two ways meet, s rowing hard from here: how far it is now, and the place.
  function _lead(s, e) {
    const d = _gap(s, e), v = Math.max(24, s.speed * (s.sail || s.rowers < 0.25 ? 1 : 1.45)), c = Math.cos(e.h) * e.v, n = Math.sin(e.h) * e.v;
    let t = d / v; for (let i = 0; i < 4; i++) t = Math.min(12, Math.hypot(e.x + c * t - s.x, e.y + n * t - s.y) / v);
    return { d, t, x: e.x + c * t, y: e.y + n * t };
  }
  function aim(S, q, f) {
    const s = q.s, e = f.s, d = _gap(s, e);
    if (q.role === 'missile') return { kind: 'shoot', d, near: d < N.bowsFrom * 2.2 * q.range };
    if (q.stance === 'board') {
      const R = raft(S, e), ours = _men(R, q.side), B = _berthAt(S, s, e);
      return { kind: 'board', d, us: Math.round(s.marines + ours), them: Math.round(_men(R, e.side)), way: !B ? 'full' : B.h !== e ? 'behind' : ours ? 'second' : 'first' };
    }
    if (q.stance === 'shear' && _loose(e)) return { kind: e.oars < 0.62 || e.sail ? 'none' : 'shear', d };
    const L = _lead(s, e), on = Math.abs(Math.cos(Math.atan2(L.y - s.y, L.x - s.x) - e.h));
    const head = Math.cos(Math.atan2(L.y - s.y, L.x - s.x) - e.h) < -0.8 && (!_still(e) || Math.abs(e.v) < 5 && e.state === 'ok' && d < 210);
    return { kind: head ? 'bow' : 'side', d, on, odds: _weight(s, 1.5) / _weight(e, Math.max(0.4, _clamp(e.v / e.speed, 0, 1.7))) };
  }
  const _still = e => e.state === 'lock' || !!e.imp || !!(e.by && e.by.imp) || Math.abs(e.v) < 5;
  const _loose = e => e.state !== 'lock' && !e.imp && !(e.by && e.by.imp);
  const _sideOf = (s, e) => (-(s.x - e.x) * Math.sin(e.h) + (s.y - e.y) * Math.cos(e.h) >= 0 ? 1 : -1);

  function start(S) {
    S.phase = 'fight'; S.t = 0;
    SIDES.forEach(side => { if (S.seat[side] === 'ai') _aiOpen(S, side); });
  }
  function _flee(s) { s.state = 'flee'; s.fleeing = true; s.stuck = 0; s.back = 0; s.foe = null; }
  function retreat(S, side) {
    if (S.phase !== 'fight') return;
    S.broken[side] = true; S.retreated = side;
    S.ships.forEach(s => { if (s.side === side && s.state === 'ok') _flee(s); });
    S.squads.forEach(q => { if (q.side === side && q.s.state === 'lock' && !q.cutT) { q.cutT = 3; S.ev.push({ k: 'cutting', q }); } });      // those in a boarding hack themselves free first
    S.ev.push({ k: 'fleetbreak', side, retreat: true });
  }

  // ── A ship's speed: its squadron's sprint and its rowers, the oars left, the hurt, the wind. A sail people has no oars: its
  // way is the wind's, from a crawl into it or in a calm to its best with the wind behind; no ramming speed. ──
  function _sailK(S, s) {
    const c = Math.cos(s.h - S.wind.angle);
    return s.sail.calm + (0.5 + 0.5 * (S.rules[s.side].weatherEye ? Math.max(0, c) : c)) * S.wind.force * s.sail.k;
  }
  function _cruise(S, s) {
    let v = s.sail ? s.speed * _sailK(S, s) : s.speed * (s.q.sprint && !s.spent ? SPRINT : 1) * (s.spent ? 0.75 : 1) * s.oars;
    v *= 0.55 + 0.45 * Math.min(1, s.hull / (s.maxHull * 0.6));
    if (s.nerve < s.nerve0 * 0.3) v *= 0.9;
    if (S.wind.force && !s.sail) v *= _windK(S, s.side, s.h, N.wind.speed);
    return v;
  }
  // It turns as fast as it goes: a ship standing still only swings on its oars.
  const _turnOf = s => { const way = Math.min(1, Math.abs(s.v) / (s.speed * 1.2)); return s.turn * Math.max(0.38, 0.6 * Math.min(s.oarP, s.oarS) + 0.4 * s.oars) * (s.sail ? 0.35 + 0.65 * way : 1 - 0.35 * way); };
  // (one side ahead, the other astern: an oared ship turns where it lies, less so the faster it goes; a sail needs way on.)
  function _face(s, h, k) {
    const dh = _wrap(h - s.h), R = _turnOf(s) * (k || 1), want = _clamp(dh * 3, -R, R);
    s.w += _clamp(want - s.w, -R * 5 * DT, R * 5 * DT);
    s.h = _wrap(s.h + s.w * DT); s.turned = true;
  }
  function _steer(s, tx, ty) { const want = Math.atan2(ty - s.y, tx - s.x), dh = Math.abs(_wrap(want - s.h)); _face(s, want); return dh; }

  // ── One ship, one helm: it goes where it is sent. ──────────────────────────
  function _together(S) {
    const row = S.squads.filter(q => q.order.type === 'row' && q.s.state === 'ok');
    
    // two sent together trade places whenever that is less to row between them: nobody has to get round one already there
    const gs = new Map(); S.squads.forEach(q => { const o = q.order; if (!o.grp || q.s.state !== 'ok' || q.queue.length || !(o.type === 'row' || o.type === 'hold' && o.x != null)) return; if (!gs.has(o.grp)) gs.set(o.grp, []); gs.get(o.grp).push(q); });
    const sq = (s, o) => (s.x - o.x) ** 2 + (s.y - o.y) ** 2, sent = (q, o) => ({ type: 'row', x: o.x, y: o.y, h: o.h, pace: o.pace, grp: o.grp });
    gs.forEach(l => { if (!l.some(q => q.order.type === 'row')) return; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j], A = a.order, B = b.order; if (a.role !== b.role || (A.type === 'hold' && B.type === 'hold')) continue; if (sq(a.s, B) + sq(b.s, A) < sq(a.s, A) + sq(b.s, B) - 900) { a.order = sent(a, B); b.order = sent(b, A); a.free = b.free = false; a.s.con = b.s.con = null; } } });
    // how long each has been kept waiting on its way
    S.squads.forEach(q => {
      const s = q.s, at = q.order.target ? q.order.target.s : q.order, o = q.order, d = (o.type === 'row' || o.type === 'hold' && o.x != null || o.target && q.role === 'assault' && !s.cool && !s.back && !s.room) && s.state === 'ok' ? Math.hypot(at.x - s.x, at.y - s.y) : 0;
      if (q.wayOf !== o) { q.wayOf = o; q.best = 1e9; q.waitT = 0; }
      // (no nearer than he has been, and not turning toward it either)
      const left = d + 70 * Math.abs(_wrap(Math.atan2(at.y - s.y, at.x - s.x) - s.h)); if (d < 18) q.waitT = 0; else if (left < q.best - 4) { q.best = left; q.waitT = Math.max(0, q.waitT - 0.4); } else q.waitT += 4 * DT;
    });
    // one lying idle where another is sent, or in the way of one that waits, makes room: to the nearest clear water
    const idle = S.squads.filter(q => q.order.type === 'hold' && q.s.state === 'ok' && !(q.nearD < 260)), lies = (x, y, h, o, ox, oy) => Math.sqrt(_nearest({ x, y }, { x: ox, y: oy }, Math.cos(h), Math.sin(h), Math.cos(o), Math.sin(o)).d2);
    idle.forEach(q => {
      const s = q.s, at = q.order.x != null ? q.order : s, hq = q.order.h == null ? s.h : q.order.h, coming = row.filter(m => m.side === q.side && m !== q);
      const bad = (x, y) => coming.some(m => {
        const o = m.order, e = m.s; if (lies(x, y, hq, o.h == null ? e.h : o.h, o.x, o.y) < 48) return true;
        if (m.waitT < (o.grp && o.grp === q.order.grp ? 5 : 1.2)) return false;
        const b = Math.atan2(o.y - e.y, o.x - e.x), d = Math.hypot(o.x - e.x, o.y - e.y); return [0.25, 0.5, 0.8].some(k => lies(x, y, hq, b, e.x + Math.cos(b) * Math.min(d, 260) * k, e.y + Math.sin(b) * Math.min(d, 260) * k) < 44);
      });
      const full = (x, y) => bad(x, y) || S.squads.some(m => m !== q && m.side === q.side && m.up.length && m.order.type !== 'row' && lies(x, y, hq, m.s.h, m.order.x != null ? m.order.x : m.s.x, m.order.y != null ? m.order.y : m.s.y) < 48);
      const back = q.order.from; if (back && !full(back.x, back.y)) { q.order = { type: 'hold', h: q.order.h, x: back.x, y: back.y, grp: q.order.grp }; s.con = null; return; }      // (they are by: back to its own place)
      if (!bad(at.x, at.y)) return;
      let b = null;
      for (let k = 1; k <= 4; k++) for (let i = 0; i < 12; i++) {
        const a = s.h + Math.PI + i * Math.PI / 6, d = k * 65, x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
        if (x < N.edge || y < N.edge || x > S.w - N.edge || y > S.h - N.edge || full(x, y)) continue;
        const c = d * (1 + 0.5 * Math.abs(Math.sin(a - s.h)) + 1.6 * Math.max(0, Math.cos(a - s.h)));       // (never out in front, if there is room behind)
        if (!b || c < b.c) b = { c, x, y };
      }
      if (b) { q.order = { type: 'hold', h: hq, x: b.x, y: b.y, grp: q.order.grp, from: back || { x: at.x, y: at.y } }; s.con = null; }
    });
    const most = new Map(), t = new Map();
    S.squads.forEach(q => { const o = q.order, s = q.s; if (o.type !== 'row' || !o.grp || s.state !== 'ok') return; const T = _left({ x: o.x, y: o.y, h: null, stop: false }, s.x, s.y, s.h, _turnOf(s), Math.max(8, _cruise(S, s)), !s.sail); t.set(q, T); most.set(o.grp, Math.max(most.get(o.grp) || 0, T)); });
    t.forEach((T, q) => { q.order.ease = _clamp(T / Math.max(1, most.get(q.order.grp)), 0.5, 1); });
  }
  function _watch(S) {                                    // the nearest enemy, and a ram coming at its side
    S.squads.forEach(q => {
      q.heat = Math.max(0, q.heat - DT * 4); q.threat = null;
      const s = q.s; q.cx = q.x = s.x; q.cy = q.y = s.y;
      if (!q.up.length) { q.near = null; q.nearD = 1e9; return; }
      let nd = 1e9, near = null;
      _foes(S, q.side).forEach(f => {
        const e = f.s, d = _gap(s, e);
        if (d < nd) { nd = d; near = f; }
        if (f.role !== 'assault' || e.state !== 'ok' || e.cool > 0 || e.imp || d > 360 || f.stance !== 'ram' || e.v < e.speed * 0.4) return;
        const a = Math.atan2(s.y - e.y, s.x - e.x);
        if (Math.cos(a - e.h) > 0.86 && Math.abs(Math.cos(a - s.h)) < 0.74 && (!q.threat || d < q.threat.d)) q.threat = { f, d };
      });
      q.near = near; q.nearD = nd;
    });
  }
  // How long from a place and a heading to the goal (seconds): ahead, or astern, whichever is sooner; each with its turns.
  function _left(G, x, y, h, R, V, astern) {
    const dx = G.x - x, dy = G.y - y, d = Math.hypot(dx, dy), b = Math.atan2(dy, dx), A = a => Math.abs(_wrap(a)) / R, end = G.h == null ? 0 : 1;
    const on = A(b - h) + d / V + (end && A(G.h - b)), back = astern ? A(b + Math.PI - h) + d / (V * N.astern) + (end && A(G.h - b - Math.PI)) : 1e9, go = Math.min(on, back);
    if (!G.stop || d > 45) return go;
    const k = d / 45; return go * k + (d / (V * 0.25) + (end && A(G.h - h))) * (1 - k);      // (all but there: the last bit sideways, and round)
  }
  const _WAYS = [[0, 1], [0.45, 1], [-0.45, 1], [1, 1], [-1, 1], [0, 0.5], [0.8, 0.5], [-0.8, 0.5], [0, -1], [0.5, -1], [-0.5, -1], [0, 0], [1, 0]];
  // What to do for the next moment: [off the straight way, share of its speed (below 0 astern; 0 on the spot: 0 toward the goal, 1 to its last facing)].
  function _choose(S, s, G) {
    // (ships lashed to the one he goes for are part of it, not in his way)
    const goal = s.q.order.type === 'attack' || s.q.order.type === 'join' ? s.q.order.target.s : null, lashed = goal && goal.state === 'lock' ? raft(S, goal) : s.berth ? [s.berth] : [];
    const L = N.look, R = _turnOf(s), V = Math.max(6, G.v), astern = G.stop, near = [];                // (a sail's ship has a few sweeps for this: slow, see _turnOf)
    for (let i = 0; i < S.ships.length; i++) {
      const o = S.ships[i];
      if (o === s || lashed.includes(o) || o.side !== s.side || o.state === 'gone' || o.state === 'sink' || o.state === 'prize') continue;
      const d = Math.hypot(o.x - s.x, o.y - s.y); if (d > 175 + V * L.t * 1.4) continue;
      const oc = Math.cos(o.h), os = Math.sin(o.h), q = o.q.order, left = q.type === 'row' ? Math.hypot(q.x - o.x, q.y - o.y) : 1e9;
      near.push({ o, c: oc, s: os, v: o.state === 'ok' ? o.v : 0, left, d0: Math.sqrt(_nearest(s, o, Math.cos(s.h), Math.sin(s.h), oc, os).d2), k: s.id < o.id ? 0.8 : 1.2 });
    }
    const slip = 1 - _clamp(((s.q.waitT || 0) - 2.5) / 3, 0, 0.85);                                   // (kept waiting too long, he squeezes by)
    const b0 = Math.atan2(G.y - s.y, G.x - s.x), at = { x: 0, y: 0 }, to = { x: 0, y: 0 };
    let best = null, bc = 1e9;
    for (let w = 0; w < _WAYS.length; w++) {
      const W = _WAYS[w], off = W[0], sp = W[1];
      if (sp < 0 && !astern) continue;
      if (sp === 0 && ((s.sail && !G.stop) || (off && G.h == null))) continue;
      if (!near.length && (sp === 0.5 || (off && sp))) continue;                                 // (nobody about: straight there, ahead or astern)
      let x = s.x, y = s.y, h = s.h, v = s.v, t = 0, hit = 0, there = false;
      while (t < L.t) {
        t += L.step;
        const dx = G.x - x, dy = G.y - y, d = Math.hypot(dx, dy), b = sp && !off ? Math.atan2(dy, dx) : b0;
        const hw = sp === 0 ? (off ? G.h : b) : sp < 0 ? b + Math.PI + off : b + off, dh = _wrap(hw - h);
        h += _clamp(dh, -R * L.step, R * L.step);
        let vw = sp < 0 ? -V * N.astern : V * sp; vw *= Math.max(0.06, Math.pow(Math.max(0, Math.cos(_clamp(dh, -1.55, 1.55))), 1.6)); if (G.stop) vw = _clamp(vw, -Math.sqrt(26 * d), Math.sqrt(26 * d));
        v += _clamp(vw - v, -N.lose * L.step, N.gain * L.step);
        x += Math.cos(h) * v * L.step; y += Math.sin(h) * v * L.step;
        at.x = x; at.y = y;
        const c = Math.cos(h), n = Math.sin(h);
        for (let i = 0; i < near.length; i++) {
          const o = near[i], go = _clamp(o.v * t, -o.left, o.left); to.x = o.o.x + o.c * go; to.y = o.o.y + o.s * go;
          const ex = to.x - x, ey = to.y - y; if (ex * ex + ey * ey > 36100) continue;
          // (already that close: only coming closer still counts)
          const k = Math.sqrt(_nearest(at, to, c, n, o.c, o.s).d2), need = Math.min(L.clear * slip, o.d0 + 1), like = Math.min(L.room * slip, o.d0 + 1);
          if (k < need) hit += o.k * (3.2 - t * 0.45) * (0.35 + (need - k) / L.clear); else if (k < like) hit += 0.12 * (like - k) / 12;
        }
        if (G.stop ? d < 14 : d < Math.max(20, Math.abs(v) * L.step * 1.2)) { there = !G.stop; break; }          // (through it: what lies beyond is another matter)
      }
      const c = t + (there ? 0 : _left(G, x, y, h, R, V, astern)) + hit + (sp === 0.5 ? 0.15 : 0) + (s.con === W ? -0.45 : 0);
      if (c < bc) { bc = c; best = W; }
    }
    return best || _WAYS[0];
  }
  // On toward (x, y): through it, or to stop there (facing h, if one is given).
  function _goTo(S, s, x, y, v, stop, h) {
    const G = { x, y, v, stop: !!stop, h: h == null ? null : h }, dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy);
    if (!s.con || S.tick >= s.conAt) { s.con = _choose(S, s, G); s.conAt = S.tick + (S.auto ? N.auto.every : N.look.every); }
    const W = s.con, off = W[0], sp = W[1], b = Math.atan2(dy, dx), hw = sp === 0 ? (off && G.h != null ? G.h : b) : sp < 0 ? b + Math.PI + off : b + off;
    const close = stop && d < 26, dh = _wrap((close && G.h != null ? G.h : hw) - s.h);
    _face(s, s.h + dh);
    let w = sp < 0 ? -v * N.astern : v * sp; w *= Math.max(0.06, Math.pow(Math.max(0, Math.cos(_clamp(dh, -1.55, 1.55))), 1.6));        // (it slows for a turn, and comes round short)
    if (stop) { const m = Math.sqrt(2 * N.lose * 0.75 * Math.max(0, d - 3)); w = _clamp(w, -m, m); }
    s.want = w;
    // the last few yards, sideways too, on the oars and the poles
    if (stop && d < 44 && d > 3) { const k = Math.min(7, d) * DT / d, f = (dx * Math.cos(s.h) + dy * Math.sin(s.h)); if (close) s.want = 0; s.x += (close ? dx : dx - Math.cos(s.h) * f) * k; s.y += (close ? dy : dy - Math.sin(s.h) * f) * k; }
    return d;
  }
  function _think(S, s) {
    s.want = 0;
    const q = s.q, o = q.order;
    q.sprint = false;
    s.cool = Math.max(0, s.cool - DT);
    if (s.state === 'lock' || s.imp) return;
    if (s.by && s.by.imp && s.by.imp.e === s) return;          // a bow in its side: it goes nowhere
    if (s.stuck > 0) { s.stuck -= DT; return; }
    if (s.back > 0) { s.back -= DT; s.want = -(s.backK || 0.55) * s.speed; if (s.back <= 0) s.backK = 0; return; }
    if (s.state === 'flee') {
      const home = s.side === 'atk' ? -260 : S.w + 260;
      _goTo(S, s, home, s.y, _cruise(S, s) * 1.08);
      if (s.x < -120 || s.x > S.w + 120) { s.state = 'gone'; s.end = 'escaped'; S.ev.push({ k: 'escaped', s }); }
      return;
    }
    if (q.fast && !canRun(q)) q.fast = false;
    q.sprint = q.fast;
    if (o.type === 'row') {
      // (with the others sent with it: the ones with less to row take it easier, so the line comes in whole)
      const v = Math.min(_cruise(S, s), o.pace && !q.fast ? o.pace : 1e9) * (o.ease || 1), last = !q.queue.length, d = _goTo(S, s, o.x, o.y, v, last, last ? o.h : null);
      if (d < (last ? 9 : 60)) _done(S, q, o.h, o);
      return;
    }
    if (o.type === 'attack') {
      const f = o.target, e = f.s;
      if (!f.up.length) { _done(S, q); return; }
      if (s.past > 0) { s.past -= DT; s.want = _cruise(S, s); return; }            // through its oars: straight on, clear of it
      if (q.role === 'missile') {
        const R = N.bowsFrom * 1.9 * q.range, d = _gap(s, e);
        if (d > R) _goTo(S, s, e.x, e.y, _cruise(S, s)); else _face(s, Math.atan2(e.y - s.y, e.x - s.x));
        return;
      }
      if (q.stance === 'board' && s.marines > 3) _alongside(S, s, e); else if (q.stance === 'shear' && s.shorn !== e && _loose(e) && !e.sail && Math.min(e.oarP, e.oarS) > 0.4) _shearBy(S, s, e, q); else _runIn(S, s, e, q);
      return;
    }
    if (o.type === 'join') { const e = o.target.s; if (e.state !== 'lock') { _done(S, q); return; } _alongside(S, s, e); return; }
    // Holding: where it was told to look, else its bow round to whatever comes near.
    const n = q.near && q.nearD < 330 ? q.near.s : null;
    const f = n ? Math.atan2(n.y - s.y, n.x - s.x) : o.h;
    if (o.x != null && Math.hypot(o.x - s.x, o.y - s.y) > 16) { if (_gap(s, o) < 260) { _goTo(S, s, o.x, o.y, s.speed * 0.7, true, f); return; } o.x = null; }     // (pushed off its place: back to it)
    if (f != null) _face(s, f, n ? N.idle : 1);
  }
  // In to ram: straight at where the enemy will be, and into whatever part of it is there. Too close and without way on, it
  // draws back once for a run. At one lying still, from far enough, it comes in on the side rather than the end.
  const _shut = (S, e, k) => S.ties.some(T => (T.b === e && T.sb === k) || (T.a === e && T.sa === k));
  function _runIn(S, s, e, q) {
    const d = _gap(s, e), to = Math.atan2(e.y - s.y, e.x - s.x);
    s.runT = Math.max(0, s.runT - DT);
    if (s.room > 0) { s.room -= DT; _face(s, to); s.want = -0.75 * s.speed; if (d > 170 || s.room <= 0) { s.room = 0; s.runT = 6; } return; }
    if (s.cool > 0) { _face(s, to); if (d < 170) s.want = -0.6 * s.speed; return; }
    if (d < 130 && s.v < s.speed * 0.4 && !s.runT) { s.room = 5; return; }
    if (d < N.sprintFrom && s.rowers > 0.2) q.sprint = true;
    const v = _cruise(S, s), L = _lead(s, e), nx = -Math.sin(e.h), ny = Math.cos(e.h), lat = (s.x - e.x) * nx + (s.y - e.y) * ny, side = lat >= 0 ? 1 : -1;
    if (!_loose(e)) {                                          // (held fast: it cannot turn away)
      if (_shut(S, e, side) && !_shut(S, e, -side)) { if (Math.abs(lat) < 40 || d < 330) { _round(S, s, e, -side, v, 130); return; } }
      else if (_shut(S, e, side) && s.marines > 3) { _alongside(S, s, e); return; }
      if (s.wp == null && d > 210 && Math.abs(lat) / d < 0.5) s.wp = { x: e.x + nx * side * 190, y: e.y + ny * side * 190, t: 9 };
      if (s.wp && s.wp.t > 0) { s.wp.t -= DT; if (Math.hypot(s.wp.x - s.x, s.wp.y - s.y) < 75) s.wp.t = 0; else { _goTo(S, s, s.wp.x, s.wp.y, v); return; } }
    }
    _goTo(S, s, L.x, L.y, v);
  }
  // Round e's nearer end to its side sd.
  function _round(S, s, e, sd, v, out) {
    const ex = Math.cos(e.h), ey = Math.sin(e.h), al = (s.x - e.x) * ex + (s.y - e.y) * ey, lat = -(s.x - e.x) * ey + (s.y - e.y) * ex, k = al >= 0 ? 1 : -1;
    if (Math.abs(al) < 130) _goTo(S, s, e.x + ex * k * 215 - ey * _clamp(lat, -out, out), e.y + ey * k * 215 + ex * _clamp(lat, -out, out), v);   // clear of the end first
    else _goTo(S, s, e.x + ex * k * 190 - ey * sd * out, e.y + ey * k * 190 + ex * sd * out, v);
  }
  // Close along it at full stroke, the near oars drawn in at the last moment: it loses its own. Then on past, and round to ram.
  function _shearBy(S, s, e, q) {
    const ex = Math.cos(e.h), ey = Math.sin(e.h), dx = s.x - e.x, dy = s.y - e.y, al = dx * ex + dy * ey, lat = -dx * ey + dy * ex, sd = _sideOf(s, e), off = N.shear.off, d = Math.hypot(dx, dy);
    if (d < N.sprintFrom && s.rowers > 0.28) q.sprint = true;
    const v = _cruise(S, s);
    if (!s.pass) {                                                            // in line with its side yet? else to a place off its nearer end
      const ahead = al >= 0 ? 1 : -1, lined = Math.abs(lat) < 34 + Math.abs(al) * 0.34 && Math.cos(s.h - e.h) * ahead < -0.5;
      if (d > 380 || lined) { s.pass = lined && Math.abs(al) < 360 ? -ahead : 0; _goTo(S, s, e.x + ex * e.v * Math.min(5, d / 90) + ex * ahead * 60 - ey * sd * off, e.y + ey * e.v * Math.min(5, d / 90) + ey * ahead * 60 + ex * sd * off, v); }
      else _goTo(S, s, e.x + ex * ahead * 300 - ey * sd * 60, e.y + ey * ahead * 300 + ex * sd * 60, v);
      return;
    }
    _goTo(S, s, e.x + ex * s.pass * 320 - ey * sd * off, e.y + ey * s.pass * 320 + ex * sd * off, v);
    if (al * s.pass > 200 || Math.abs(lat) > 150) s.pass = 0;
  }
  // In to board: straight at a free side of it (or of a friend already tied to it), and the hooks fly the moment the hulls are
  // near, at whatever angle: the ropes do the rest (_hauled).
  function _alongside(S, s, to) {
    const B = _berthAt(S, s, to), H = N.hook;
    if (!B) { s.berth = null; const a = Math.atan2(to.y - s.y, to.x - s.x); if (_gap(s, to) < 240) _face(s, a); else _goTo(S, s, to.x, to.y, _cruise(S, s)); return; }
    const e = B.h, sd = B.sd, d = _gap(s, e); s.berth = e; s.berthSide = sd;
    if (d > 120 && d < 560 && s.rowers > 0.25) s.q.sprint = true;
    const v = _cruise(S, s), ex = Math.cos(e.h), ey = Math.sin(e.h), dx = s.x - e.x, dy = s.y - e.y, lat = -dx * ey + dy * ex, along = dx * ex + dy * ey;
    const near = d < 220 ? Math.sqrt(_nearest(s, e, Math.cos(s.h), Math.sin(s.h), ex, ey).d2) : 1e9, right = lat * sd > -12, t = Math.max(0, _lead(s, e).t - 1);
    if (near < H.near + (s.hook > 0 ? 22 : 0) && right && (e.state === 'lock' || (e.state === 'ok' && e.side !== s.side)) && !((s.nohook || {})[e.id] > S.t)) {
      s.hook += DT; s.want = _clamp(e.v * Math.cos(s.h - e.h), -0.3 * s.speed, v);
      if (s.hook >= H.time) { s.hook = 0; _grapple(S, s, e, 'side'); }
      return;
    }
    s.hook = Math.max(0, s.hook - DT);
    if (!right && Math.abs(along) < 190) { _round(S, s, e, sd, v, 80); return; }                                 // the other side of it: round its nearer end
    const al = _clamp(along, -34, 34);
    _goTo(S, s, e.x + ex * (e.v * t + al) - ey * sd * 40, e.y + ey * (e.v * t + al) + ex * sd * 40, v);
  }
  function _move(S, s) {
    if (s.state === 'gone') return;
    if (s.state === 'prize' || s.state === 'sink') s.v *= 0.97;
    else if (s.state === 'lock' || s.imp) s.v = 0;
    else { s.v += _clamp(s.want - s.v, -N.lose * DT, N.gain * DT); }
    // A shove from a ram, spent in the water.
    if (s.shx || s.shy) { s.x += s.shx * DT; s.y += s.shy * DT; const k = Math.max(0, 1 - 0.75 * DT); s.shx *= k; s.shy *= k; if (Math.abs(s.shx) + Math.abs(s.shy) < 0.3) s.shx = s.shy = 0; }
    if (!s.turned) s.w *= 0.85; s.turned = false;
    s.x += Math.cos(s.h) * s.v * DT;
    s.y += Math.sin(s.h) * s.v * DT;
    // With no way on (grappled, taken, sinking, stuck), the wind carries it.
    const W = S.wind;
    if (W.force && (s.state === 'lock' || s.state === 'prize' || s.state === 'sink' || s.stuck > 0)) {
      s.x += Math.cos(W.angle) * N.wind.drift * W.force * DT; s.y += Math.sin(W.angle) * N.wind.drift * W.force * DT;
    }
    if (s.state !== 'flee') s.x = _clamp(s.x, 30, S.w - 30);
    s.y = _clamp(s.y, 30, S.h - 30);
    if (s.sail) return;   // no rowers to tire
    s.rowers = _clamp(s.rowers + DT * (s.q.sprint && s.v > 0 ? -1 / 11 : 1 / 26), 0, 1);
    if (s.rowers <= 0) s.spent = true; else if (s.rowers > 0.4) s.spent = false;
  }

  // What a side's blow is worth, on top of the blow.
  const _even = (S, side) => (S.playerSide && side !== S.playerSide ? S.level.deal : 1);      // (the level's, on the side that is not the player's)
  function _dealMult(S, side, t) {
    const r = S.rules[side];
    return _even(S, side) * r.deal * (r.statsGain ? 1 + Math.min(0.3, t * 0.015) : 1) * (r.crossT && S.outnumbers[side] ? 1.25 : 1) * (r.masterStrait && S.coastal ? 1.20 : 1);
  }
  // ── A ram strikes home. Which part it hits is the whole of it. ────────────
  // A ram strikes home, into a side or a quarter. The bow goes in and is held there; the struck ship is shoved, heels and
  // floods.
  const _hurt = (e, by, d) => { e.dm = e.dm || {}; e.dm[by] = (e.dm[by] || 0) + d; };
  function _strike(S, s, e, f) {
    const r = S.rules[s.side], kind = f < -38 && Math.cos(s.h - e.h) > 0.45 ? 'stern' : 'side';
    const fast = s.runBlow && s.q.runT > 0 ? SPRINT : _clamp(s.v / s.speed, 0.35, SPRINT), luck = 0.85 + S.rng() * 0.3;
    s.runBlow = false;
    const terr = r.weatherEye ? Math.max(1, S.terrRam) : S.terrRam, hard = fast / SPRINT;
    const dmg = N.stab.dmg * PACE * s.ram * N.hit[kind] * fast * luck * s.q.day * terr * _dealMult(S, s.side, S.t) * r.flankMult * S.rules[e.side].take * (1 - e.armour / 100);
    e.hull -= dmg; _hurt(e, 'ram', dmg * 2);
    if (r.sinkImpact && e.hull > 0 && e.hull < e.maxHull * 0.30) e.hull = 0;
    e.nerve -= dmg / e.maxHull * 42 + 6;
    e.leak = Math.min(5, e.leak + N.stab.leak * (0.5 + 0.5 * hard));
    const l = -(s.x - e.x) * Math.sin(e.h) + (s.y - e.y) * Math.cos(e.h), side = l >= 0 ? 1 : -1;
    if (side > 0) e.oarS = Math.max(0.15, e.oarS - 0.35 - 0.3 * hard); else e.oarP = Math.max(0.15, e.oarP - 0.35 - 0.3 * hard);
    e.oars = Math.max(0.45, (e.oarS + e.oarP) / 2);
    const push = s.v * 0.62;
    e.shx += Math.cos(s.h) * push; e.shy += Math.sin(s.h) * push; e.v *= 0.35;
    s.imp = { e, t: N.stab.hold * (0.75 + 0.5 * S.rng()), along: _clamp((s.x + Math.cos(s.h) * 74 - e.x) * Math.cos(e.h) + (s.y + Math.sin(s.h) * 74 - e.y) * Math.sin(e.h), -60, 60), side, rel: _wrap(s.h - e.h), deep: 0 };
    s.was = s.v; s.v = 0; s.cool = N.stab.clear; s.off = S.rng() < 0.5 ? -1 : 1;
    e.by = s; e.q.heat = 6;
    S.ev.push({ k: 'ram', x: s.x + Math.cos(s.h) * LEN, y: s.y + Math.sin(s.h) * LEN, kind, hard, side: s.side, by: s, victim: e, q: s.q, e: e.q, dmg, on: side });
  }
  // Two ships scraping past each other: hulls grind, oars snap on the sides that touch. The sharper helm ships its oars in time.
  function _rake(S, s, e) {
    const key = s.id < e.id ? s.id + e.id : e.id + s.id;
    S.rakes = S.rakes || {};
    if (S.t - (S.rakes[key] || -99) < N.rake.every) return;
    S.rakes[key] = S.t;
    const R = N.rake, hard = _clamp(Math.hypot(Math.cos(s.h) * s.v - Math.cos(e.h) * e.v, Math.sin(s.h) * s.v - Math.sin(e.h) * e.v) / (s.speed + e.speed), 0, 1.6);
    if (hard < 0.3) { S.rakes[key] = -99; return; }            // side by side, going the same way: they only rub
    [[s, e], [e, s]].forEach(([a, b]) => {
      // (one that means to runs its own in first, and goes through all of theirs)
      const run = x => x.q.stance === 'shear' && x.state === 'ok' && !x.sail, K = N.shear, k = (run(a) ? K.mine : 1) * (run(b) ? K.theirs : 1);
      const l = -(b.x - a.x) * Math.sin(a.h) + (b.y - a.y) * Math.cos(a.h), saved = (S.rng() < a.helm * 2 ? (run(b) ? 0.6 : 0.25) : 1) * k, loss = R.oars * hard * saved * (0.6 + S.rng() * 0.6);
      if (l >= 0) a.oarS = Math.max(0.15, a.oarS - loss); else a.oarP = Math.max(0.15, a.oarP - loss);
      a.oars = Math.max(0.45, (a.oarS + a.oarP) / 2);
      a.hull -= PACE * b.ram * R.hull * hard * Math.min(1, saved) * (k > 1 ? N.shear.hull : 1) * (1 - a.armour / 100) * S.rules[a.side].take;
      a.nerve -= 4 * saved; a.v *= run(a) ? 0.94 : 0.72;
    });
    const by = [s, e].find(x => x.q.stance === 'shear' && x.q.order.type === 'attack' && x.q.order.target.s === (x === s ? e : s));
    S.ev.push({ k: 'rake', x: (s.x + e.x) / 2, y: (s.y + e.y) / 2, a: s, b: e, hard, by: by || null });
    if (by) { const o = by === s ? e : s; by.pass = 0; by.past = 3.6; if (Math.min(o.oarP, o.oarS) < 0.62) by.shorn = o; }
  }
  // A bow in a side: the two are one until it is backed out.
  function _held(S) {
    S.ships.forEach(s => {
      const I = s.imp;
      if (!I) return;
      const e = I.e;
      I.t -= DT; I.deep = Math.min(1, I.deep + DT * 5);
      const over = I.t <= 0 || s.state === 'sink' || s.state === 'gone' || s.state === 'prize' || e.state === 'gone' || e.state === 'sink' || s.q.pull > 0;
      const ex = Math.cos(e.h), ey = Math.sin(e.h), lat = I.side * (15 - 8 * I.deep);
      s.h = _wrap(e.h + I.rel);
      const tx = e.x + ex * I.along - ey * lat, ty = e.y + ey * I.along + ex * lat;
      s.x += (tx - Math.cos(s.h) * 74 - s.x) * 0.35; s.y += (ty - Math.sin(s.h) * 74 - s.y) * 0.35;
      if (over) {
        s.imp = null; if (e.by === s) e.by = null;
        if (s.state === 'ok') { s.back = 3.6; s.backK = 0.6; S.ev.push({ k: 'pullout', s, e }); }
        return;
      }
      // Fast together, the one with more men goes over the bows; a boarding people always tries.
      if (!I.tried && I.t < N.stab.hold * 0.55) {
        I.tried = true;
        // (Rome's answer to a ram: the ship that struck is stuck fast, and the marines are over its bow)
        const keen = S.navy[e.side].board, a = e.marines > s.marines * (keen ? N.fit.stuck : 1) ? e : s, b = a === e ? s : e, own = a.q.stance === 'board' || (keen && a === e);
        if (a.marines > 10 && b.marines > 0 && s.state === 'ok' && e.state === 'ok' && a.marines > b.marines * (keen && a === e ? N.fit.stuck : 1.1) && S.rng() < (own ? 0.5 : 0.2)) _grapple(S, a, b, 'bow');
      }
    });
  }
  function _grapple(S, a, b, mode) {
    if (a.state !== 'ok' || !(b.state === 'ok' || b.state === 'lock') || a.hull <= 0 || b.hull <= 0) return;
    [a, b].forEach(x => {
      if (x.state !== 'lock') { x.lvx = Math.cos(x.h) * x.v + x.shx; x.lvy = Math.sin(x.h) * x.v + x.shy; x.lockT = 0; x.luckB = 0.65 + S.rng() * 0.7; }
      x.shx = x.shy = 0; x.state = 'lock'; x.v = 0; x.stuck = 0; x.back = 0; if (mode === 'side') x.imp = null;
    });
    S.ties.push({ a, b, mode, t: 0, set: 0, gap: 99, sa: _sideOf(b, a), sb: _sideOf(a, b), moved: 0, way: 0 });
    _relock(S, a); _relock(S, b); a.berth = null; if (a.side !== b.side) { a.foe = b; b.foe = a; }
    S.ev.push({ k: 'grapple', a, b, mode, friend: a.side === b.side, more: _tied(S, b).filter(_foeTie).length > 1 });
  }
  // Tied: their way dies against each other, and the ropes haul each two side by side.
  function _hauled(S) {
    const k = Math.min(1, 1.5 * DT), d = 1 - 0.45 * DT, H = N.hook;
    S.ties.forEach(T => { const { a, b } = T, mx = (a.lvx + b.lvx) / 2, my = (a.lvy + b.lvy) / 2; T.t += DT; [a, b].forEach(x => { x.lvx += (mx - x.lvx) * k; x.lvy += (my - x.lvy) * k; }); });
    S.ships.forEach(x => { if (x.state !== 'lock') return; x.lockT += DT; x.lvx *= d; x.lvy *= d; if (x.imp) { x.imp.t = 0.8; return; } x.x += x.lvx * DT; x.y += x.lvy * DT; });
    S.ties.forEach(T => {
      if (T.mode === 'bow') { T.gap = 0; return; }
      const { a, b } = T, same = Math.cos(a.h - b.h) >= 0 ? 0 : Math.PI, dh = _wrap(b.h + same - a.h), t = _clamp(dh, -0.8 * DT, 0.8 * DT);
      // (the one with more ropes on it gives less)
      const na = _tied(S, a).length, nb = _tied(S, b).length, ka = nb / (na + nb), kb = na / (na + nb);
      a.h = _wrap(a.h + t * ka); b.h = _wrap(b.h - t * kb);
      const nx = -Math.sin(b.h), ny = Math.cos(b.h), cx = Math.cos(b.h), cy = Math.sin(b.h), lat = (a.x - b.x) * nx + (a.y - b.y) * ny, al = (a.x - b.x) * cx + (a.y - b.y) * cy;
      // (still swinging in, the bow or the stern lies against it and the rest stands off)
      const want = T.sb * (H.apart + 60 * Math.abs(Math.sin(dh))), gl = _clamp(want - lat, -26 * DT, 26 * DT), ga = _clamp(_clamp(al, -26, 26) - al, -28 * DT, 28 * DT);
      a.x += (nx * gl + cx * ga) * ka; a.y += (ny * gl + cy * ga) * ka; b.x -= (nx * gl + cx * ga) * kb; b.y -= (ny * gl + cy * ga) * kb;
      T.gap = Math.abs(want - lat);
      if (T.gap < 6 && Math.abs(Math.sin(dh)) < 0.12 || T.t > 6) T.set += DT;                                     // side by side: the planks can drop
    });
  }
  const _near = { x: 0, y: 0, d2: 0 };
  function _nearest(p, q, px, py, qx, qy) {
    const K = LEN * 0.94, wx = p.x - q.x, wy = p.y - q.y, b = px * qx + py * qy, d = px * wx + py * wy, e = qx * wx + qy * wy, den = 1 - b * b;
    let u = den > 0.001 ? _clamp((b * e - d) / den, -K, K) : _clamp(-d, -K, K), v = _clamp(b * u + e, -K, K);
    u = _clamp(b * v - d, -K, K);
    _near.x = q.x + qx * v - p.x - px * u; _near.y = q.y + qy * v - p.y - py * u; _near.d2 = _near.x * _near.x + _near.y * _near.y;
    // (keels crossing: apart the way their middles lie, across the one they cross)
    if (_near.d2 < 4) { const s = -qy * -wx + qx * -wy >= 0 ? 1 : -1; _near.x = -qy * s; _near.y = qx * s; if (_near.x * -wx + _near.y * -wy < 0) { _near.x = -_near.x; _near.y = -_near.y; } _near.d2 = 1; }
    return _near;
  }
  function _touch(S) {
    const A = S.ships, n = A.length;
    for (let i = 0; i < n; i++) {
      const p = A[i];
      if (p.state === 'gone' || p.state === 'sink' || p.state === 'prize') continue;
      for (let j = i + 1; j < n; j++) {
        const q = A[j];
        if (q.state === 'gone' || q.state === 'sink' || q.state === 'prize') continue;   // wrecks and prizes stop nobody
        const dx = q.x - p.x, dy = q.y - p.y;
        if (dx * dx + dy * dy > 30625) continue;
        const px = Math.cos(p.h), py = Math.sin(p.h), qx = Math.cos(q.h), qy = Math.sin(q.h), friends = p.side === q.side;
        if ((p.imp && p.imp.e === q) || (q.imp && q.imp.e === p) || (p.state === 'lock' && q.state === 'lock' && S.ties.some(T => (T.a === p && T.b === q) || (T.a === q && T.b === p)))) continue;
        if (!friends) {
          const pFirst = S.rng() < 0.5;   // whichever bow gets there first this tick is a coin toss
          _tryRam(S, pFirst ? p : q, pFirst ? q : p);
          _tryRam(S, pFirst ? q : p, pFirst ? p : q);
        }
        // Hulls are solid, friend or enemy: the two keels' nearest points, anywhere along them.
        const C = _nearest(p, q, px, py, qx, qy), nx = C.x, ny = C.y, min = C.d2;
        const stems = !friends && px * qx + py * qy < -0.8 && Math.abs(dy * px - dx * py) < 26, reach = stems ? 12 : friends || Math.abs(px * qx + py * qy) > 0.74 ? BEAM * 2 : 13, dist = Math.sqrt(min);   // (end on to an enemy's side: a bow gets in, _tryRam)
        if (dist < reach && dist > 0.001) {
          if (!friends && Math.abs(px * qx + py * qy) > 0.7) _rake(S, p, q);
          // (hulls slide along each other: eased apart, never thrown)
          const ux = nx / dist, uy = ny / dist, push = Math.min((reach - dist) * (friends ? 0.3 : 0.16), (friends ? 60 : 26) * DT);
          // (a friend's hull is as solid as any: a ship running onto one loses its way against it)
          if (friends) {
            const a = (px * ux + py * uy) * p.v, b = -(qx * ux + qy * uy) * q.v;
            if (a > 0) p.v *= Math.max(0.4, 1 - 0.07 * a / 10); if (b > 0) q.v *= Math.max(0.4, 1 - 0.07 * b / 10);
            const fp = p.imp || p.state === 'lock', fq = q.imp || q.state === 'lock';
            if (fp !== fq && (fp || fq)) { const o = fp ? q : p, g = fp ? 1 : -1; o.x += g * ux * push * 2; o.y += g * uy * push * 2; continue; }
          }
          if (p.state !== 'lock') { p.x -= ux * push; p.y -= uy * push; }
          if (q.state !== 'lock') { q.x += ux * push; q.y += uy * push; }
        }
      }
    }
  }
  // What a ship brings to a blow bow to bow: its weight, its ram, its way.
  const _weight = (s, v) => s.ram * Math.sqrt(s.maxHull) * (0.55 + (s.hull / s.maxHull) * 0.45) * (0.55 + 0.45 * v);
  // Bow to bow: both stop dead. The heavier and faster drives the other back and hurts it more.
  function _clash(S, s, e) {
    const wv = x => _clamp(x.v / x.speed, 0, N.sprint), ps = _weight(s, wv(s)), pe = _weight(e, wv(e)), both = _clamp((s.v + Math.max(0, e.v)) / (s.speed + e.speed), 0.3, 1.6), C = N.clash, way = [s.v, e.v];
    [[s, e, ps / (ps + pe)], [e, s, pe / (ps + pe)]].forEach(([x, o, share]) => {
      const dmg = C.dmg * PACE * x.ram * both * Math.pow(share * 2, 2) * (0.85 + S.rng() * 0.3) * _dealMult(S, x.side, S.t) * S.rules[o.side].take * (1 - o.armour / 100);
      o.hull -= dmg; _hurt(o, 'bow', dmg); o.nerve -= dmg / o.maxHull * 40 + 4; o.leak = Math.min(5, o.leak + 0.9 * share * both);
      const p = C.shove * both * Math.max(0, share * 2 - 0.9); o.shx += Math.cos(x.h) * p; o.shy += Math.sin(x.h) * p;
    });
    [s, e].forEach(x => { x.v = 0; x.stuck = C.stop; x.back = C.back; x.backK = 0.6; x.cool = N.stab.clear; x.runT = 0; x.room = 0; x.con = null; });
    const win = Math.abs(ps - pe) < (ps + pe) * 0.06 ? null : ps > pe ? s : e;
    S.ev.push({ k: 'clash', a: s, b: e, win, hard: both, va: way[0], vb: way[1], x: (s.x + Math.cos(s.h) * LEN + e.x + Math.cos(e.h) * LEN) / 2, y: (s.y + Math.sin(s.h) * LEN + e.y + Math.sin(e.h) * LEN) / 2 });
  }
  function _tryRam(S, s, e) {
    if (s.state !== 'ok' || !(_fighting(e) || e.state === 'flee') || s.cool > 0 || s.back > 0 || s.stuck > 0 || s.type !== 'assault' || s.imp) return;
    if (s.q.order.type === 'join' || s.q.stance === 'board' && s.marines > Math.max(3, s.maxMarines * 0.2)) return;      // boarding: the hooks instead
    if (s.v < s.speed * (s.sail ? 0.25 : 0.3)) return;
    if (s.q.stance === 'shear' && s.q.order.type === 'attack' && s.q.order.target.s === e && s.shorn !== e && _loose(e) && !e.sail) return;   // running along its oars
    const on = Math.cos(s.h - e.h), sx = Math.cos(s.h), sy = Math.sin(s.h), ex = Math.cos(e.h), ey = Math.sin(e.h), bx = s.x + sx * 74 - e.x, by = s.y + sy * 74 - e.y, f = bx * ex + by * ey, l = -bx * ey + by * ex;
    if (on < -0.8) {
      // bow to bow, if the stems meet; wider, they scrape past (_touch)
      if (f > LEN + 6 || f < 20 || Math.abs(l) > 26 || (e.state === 'ok' && e.q.stance === 'shear' && e.pass)) return;
      _clash(S, s, e); return;
    }
    if (Math.abs(f) > LEN + (on > 0.8 ? 32 : 0) || Math.abs(l) > (on > 0.8 ? 24 : 19)) return;
    const sd = l >= 0 ? 1 : -1;
    if (_shut(S, e, sd) && on < 0.8) return;                                                                      // a ship lies between
    // (no room beside a friend's bow already in there)
    if (S.ships.some(o => o !== s && o.imp && o.imp.e === e && o.imp.side === sd && Math.abs(o.imp.along - f) < 46)) { s.v *= 0.5; return; }
    _strike(S, s, e, f);
  }

  // ── Volleys thin the decks more than they hurt hulls; a squadron's fire goes where you sent it. ──
  function _shoot(S, s) {
    const r = S.rules[s.side], founder = s.state === 'sink' && r.fightFounder && s.sinkProg < 0.9;   // Fight to the Waterline
    if (!(s.state === 'ok' || founder || (s.state === 'flee' && s.shootFleeing))) return;            // Parthia's archers shoot as they go
    s.volleyT -= DT;
    if (s.volleyT > 0) return;
    s.volleyT = 2.4;
    const R = (s.type === 'missile' ? 640 : 300) * s.range, want = s.q.order.type === 'attack' ? s.q.order.target : null;
    let tgt = null, bd = 1e9;
    const foes = S.fightingOf[_other(s.side)];
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i], d = Math.hypot(f.x - s.x, f.y - s.y);
      if (d > R) continue;
      const c = d - (want && f.q === want ? 500 : 0);
      if (c < bd) { bd = c; tgt = f; }
    }
    if (!tgt) return;
    const terr = r.weatherEye ? Math.max(1, S.terrVolley) : S.terrVolley;
    const OV = N.omenVolleys, first = r.extraVolley && s.type === 'missile' && (s.volleyN = (s.volleyN || 0) + 1) <= OV.n ? OV.k : 1;   // the omen's opening volleys
    const wind = S.wind.force ? _windK(S, s.side, Math.atan2(tgt.y - s.y, tgt.x - s.x), N.wind.volley) : 1;   // shot with the wind, or into it
    const power = PACE * s.volley * (0.85 + S.rng() * 0.3) * terr * first * wind * _dealMult(S, s.side, S.t) * S.rules[tgt.side].take * (founder ? Math.max(0.2, 1 - s.sinkProg) : 1);
    // The Bows' choice: arrows thin the decks for the boarders; fire eats the hull.
    const fire = s.type === 'missile' && s.q.aim === 'hulls';
    tgt.marines = Math.max(0, tgt.marines - power * (s.type !== 'missile' ? 0.042 : fire ? 0.012 : 0.055));
    tgt.hull -= power * (s.type !== 'missile' ? 0.2 : fire ? 0.5 : 0.08) * (1 - tgt.armour / 100);
    _hurt(tgt, 'fire', power * (fire ? 0.5 : 0.1)); tgt.nerve -= power * 0.022;
    S.ev.push({ k: 'volley', from: s, to: tgt, n: s.type === 'missile' ? 6 + s.tier * 2 : 2, fire });
  }
  // Hand to hand, rope by rope: a ship with enemies on two sides has half its men for each, while each of them has all of his.
  // A friend tied outside sends men over the decks between to where the fight is.
  function _boarding(S) {
    if (!S.ties.length) return;
    const X = N.cross, open = S.ties.filter(T => (T.mode === 'bow' ? T.t >= 2 : T.set >= 1.4)), n = new Map(), hurt = new Map(), rate = (x, e) => _even(S, x.side) * PACE * 0.056 * x.luckB * S.rules[x.side].boardMult * x.board * e.highSides;   // Rome's marines; the Arverni's high sides
    open.forEach(T => { if (_foeTie(T)) [T.a, T.b].forEach(x => n.set(x, (n.get(x) || 0) + 1)); });
    open.forEach(T => {
      if (!_foeTie(T)) return;
      [[T.a, T.b], [T.b, T.a]].forEach(([x, e]) => hurt.set(e, (hurt.get(e) || 0) + x.marines / n.get(x) * rate(x, e) * (n.get(e) > 1 ? N.fit.both : 1) * DT));
    });
    hurt.forEach((d, x) => { x.marines = Math.max(0, x.marines - d); x.nerve -= d * 0.2; });
    // how many decks each is from the fight, and the men walking that way
    const far = new Map(); n.forEach((_, x) => far.set(x, 0));
    for (let k = 0; k < 4; k++) open.forEach(T => { if (_foeTie(T)) return; [[T.a, T.b], [T.b, T.a]].forEach(([x, o]) => { if (far.has(o) && (!far.has(x) || far.get(x) > far.get(o) + 1)) far.set(x, far.get(o) + 1); }); });
    open.forEach(T => {
      if (_foeTie(T) || !far.has(T.a) || !far.has(T.b) || far.get(T.a) === far.get(T.b)) return;
      const way = far.get(T.a) > far.get(T.b) ? 1 : -1, x = way > 0 ? T.a : T.b, o = way > 0 ? T.b : T.a, m = Math.min(X.rate * DT, x.marines - x.maxMarines * X.keep, o.maxMarines * X.full - o.marines);
      if (m > 0) { x.marines -= m; o.marines += m; T.moved += m; T.way = way; }
    });
    const low = x => x.marines < Math.max(3, x.maxMarines * 0.12), down = [...n.keys()].filter(low).sort((x, y) => x.marines - y.marines);
    down.forEach(x => {
      if (x.state !== 'lock') return;
      const foes = _tied(S, x).filter(_foeTie).map(T => _far(T, x)).filter(e => !low(e) || e.marines > x.marines); if (!foes.length) return;
      const won = foes.reduce((p, e) => (e.marines > p.marines ? e : p));
      x.state = 'prize'; x.captor = won.side; x.takenBy = won; x.v = 0; x.imp = null; if (x.fireT < 0.2) x.fireT = 0;
      foes.forEach(e => { e.nerve += 8; });
      _untie(S, T => T.a === x || T.b === x, 2.5, 4);
      x.lock = null; x.hooked = false;
      S.ev.push({ k: 'taken', s: x, by: won });
      _shock(S, x, 6);
    });
  }
  function _shock(S, s, amount) {
    const A = S.ships;
    for (let i = 0; i < A.length; i++) {
      const o = A[i];
      if (o === s || !_fighting(o)) continue;
      const d = Math.hypot(o.x - s.x, o.y - s.y);
      if (o.side === s.side) { if (o.q === s.q) o.nerve -= amount * 1.2; else if (d < 340) o.nerve -= amount * 0.7; }
      else if (d < 340) o.nerve = Math.min(o.nerve0, o.nerve + 2);    // seeing an enemy go down lifts a crew
    }
    if (s.flagship) {
      s.flagship = false; S.flag[s.side] = null;
      for (let i = 0; i < A.length; i++) if (A[i].side === s.side && _fighting(A[i])) A[i].nerve -= 16;
      S.ev.push({ k: 'admiral', side: s.side });
    }
  }
  // Dead hulls catch fire and founder; near-dead hulls smoke.
  function _fate(S, s) {
    if (s.state === 'gone' || s.state === 'prize') return;
    if (s.state === 'sink') {
      s.fireT = Math.min(1, s.fireT + DT * 0.5);
      s.sinkProg += DT / 2.6;
      if (s.sinkProg >= 1) { s.sinkProg = 1; s.state = 'gone'; s.sunk = true; s.end = 'sunk'; }
      return;
    }
    if (s.leak > 0) { s.hull -= PACE * s.leak * DT; s.leak = Math.max(0, s.leak - 0.06 * DT); }
    if (s.hull <= 0) {
      s.state = 'sink'; s.sinkProg = 0; s.imp = null;
      _untie(S, T => T.a === s || T.b === s, 0.5, 0);
      S.ev.push({ k: 'sink', s });
      _shock(S, s, 7);
      return;
    }
    if (s.hull < s.maxHull * 0.45) s.fireT = Math.max(s.fireT, (s.maxHull * 0.45 - s.hull) / (s.maxHull * 0.45) * 0.85);
    if (s.state === 'flee') return;
    if (S.tick % 5 === 0) {
      // Rest away from the fight, the admiral's presence, a battered hull's fear. A few times a second.
      const dt = DT * 5, foes = S.fightingOf[_other(s.side)];
      let near = false;
      for (let i = 0; i < foes.length && !near; i++) if (Math.abs(foes[i].x - s.x) < 240 && Math.abs(foes[i].y - s.y) < 240) near = true;
      if (!near) s.nerve = Math.min(s.nerve0, s.nerve + 1.6 * dt);
      const flag = S.flag[s.side];
      if (flag && flag !== s && _fighting(flag) && Math.hypot(flag.x - s.x, flag.y - s.y) < 320) s.nerve = Math.min(s.nerve0, s.nerve + 0.7 * dt);
      if (s.hull < s.maxHull * 0.25) s.nerve -= 0.8 * dt;
    }
    if (s.nerve <= 0 && s.state === 'ok') { _flee(s); S.ev.push({ k: 'break', s }); _shock(S, s, 4); }
  }

  // A fleet's morale reads what's happened to it: the strength it has left, hulls counted, the ram ships most, and the nerve of its ram ships. Half
  // the ram ships gone is about 45. The Bows can't hold the sea alone, so they count little.
  function _morale(S, side) {
    let hull = 0, all = 0, nerve = 0, rams = 0;
    const A = S.ships;
    for (let i = 0; i < A.length; i++) {
      const s = A[i];
      if (s.side !== side) continue;
      const w = s.type === 'assault' ? 1 : N.bowsWeight;
      all += w;
      if (!_fighting(s)) continue;
      hull += w * Math.max(0, s.hull / s.maxHull);
      if (s.type === 'assault') { nerve += _clamp(s.nerve / s.nerve0, 0, 1); rams++; }
    }
    const r = S.rules[side], foe = S.rules[_other(side)];
    const base = 100 * (0.6 * hull / Math.max(0.001, all) + 0.4 * (rams ? nerve / rams : 0));
    return (base + r.moraleBonus + r.moraleGain * S.t) * r.moraleMult - r.drain * S.t * 50 + foe.foeMorale - foe.foeDrain * S.t * 50;
  }
  // Below its waver point a fleet wavers: its bar slides to 0 over a few seconds and it breaks, unless something lifts it back. That's the moment to throw
  // in what's left. Once one fleet has broken, the other holds: nobody runs from a fleet that's running.
  function _moraleTick(S, side, dt) {
    const raw = _morale(S, side), foeBroken = S.broken[_other(side)], was = S.slide[side];
    S.slide[side] = raw < S.waverAt[side] && !foeBroken ? was + N.slide * dt : Math.max(0, was - N.slide * 0.5 * dt);
    if (was === 0 && S.slide[side] > 0 && !S.broken[side]) S.ev.push({ k: 'waver', side });
    S.morale[side] = Math.round(Math.max(0, raw - S.slide[side]));
    if (!S.broken[side] && !foeBroken && S.waverAt[side] >= 0 && S.morale[side] <= 0) {
      S.broken[side] = true;
      S.ships.forEach(s => { if (s.side === side && s.state === 'ok') _flee(s); });
      S.ev.push({ k: 'fleetbreak', side });
    }
  }
  const band = (S, side) => (S.broken[side] ? 'broken' : S.morale[side] < Math.max(0, S.waverAt[side]) ? 'wavering' : S.morale[side] < 60 ? 'shaken' : 'steady');

  // ── The AI: the same door, a plan by people, a reaction's delay. It pins and it flanks, but it's slow to see it. ──
  // How the wind stands for a side: its force, + straight behind it, − in its face.
  const _windFor = (S, side) => S.wind.force * Math.cos(S.wind.angle - (side === 'atk' ? 0 : Math.PI));
  // A people's opening, read against the wind: a sail fleet waits for them with the wind in its face, and a fleet that stands off
  // under its Bows closes instead when the wind would blow its arrows back.
  function _aiPlan(S, side) {
    const n = S.navy[side], w = _windFor(S, side), into = w < -N.standoff.wind;
    if (n.sail) return into ? 'standoff' : 'press';
    return n.plan === 'standoff' && into ? 'press' : n.plan;
  }
  // ── Each ship weighs what it could do, on one score: how good a ram it would be (a side, a ship lying still), how good a
  // boarding (men against men), how far, who is on it already, who is coming at it. Looked at every second or two, a moment late.
  function _aiOpen(S, side) {
    const plan = _aiPlan(S, side), mine = squadsOf(S, side), fwd = side === 'atk' ? 1 : -1;
    S.plan = S.plan || {}; S.plan[side] = { plan, go: plan !== 'standoff' };
    mine.forEach((q, i) => {
      q.aiWait = 0.5 + S.rng() * 1.2;
      q.late = q.role === 'assault' && mine.length >= 8 && i % 8 === 6;             // one in eight held back for the second blow
      if (plan === 'standoff') return;
      const swing = plan === 'envelop' && q.wing ? q.wing * 190 : 0;
      order(S, q, { type: 'row', x: S.w / 2 - fwd * (q.role === 'missile' ? 250 : q.late ? 200 : swing ? -60 : 70), y: q.s.y + swing, h: side === 'atk' ? 0 : Math.PI, opening: true });
    });
  }
  function _ai(S, side) {
    const mine = squadsOf(S, side).filter(_alive), foes = _foes(S, side), P = S.plan[side], nav = S.navy[side];
    if (!foes.length) return;
    if (!P.go && (S.t > N.standoff.t + 8 || foes.some(f => f.role === 'assault' && mine.some(q => _gap(q.s, f.s) < N.standoff.near)))) { P.go = true; mine.forEach(q => { q.aiWait = Math.min(q.aiWait, 1); }); }
    const on = new Map();
    mine.forEach(q => { if (q.order.type === 'attack' && q.role === 'assault') on.set(q.order.target, (on.get(q.order.target) || 0) + 1); });
    mine.forEach(q => {
      const s = q.s;
      if (q.order.opening && q.nearD < 760) q.aiWait = Math.min(q.aiWait, 1);                              // (they are upon us)
      if ((q.aiWait -= 1) > 0) return;
      if (s.state === 'lock') { const R = raft(S, s); if (s.lockT > 6 && _men(R, side) < _men(R, _other(side)) * 0.42 && s.marines > 5 && S.rng() < 0.12) cutLoose(S, q); return; }
      if (s.state !== 'ok' || s.imp) return;
      q.aiWait = (2 + S.rng() * 2) * (S.playerSide && side !== S.playerSide ? S.level.wait : 1);
      if (q.role === 'missile') {
        const th = foes.find(f => f.role === 'assault' && f.s.state === 'ok' && _gap(s, f.s) < 230 && f.order.target === q);
        if (th) { const a = Math.atan2(s.y - th.s.y, s.x - th.s.x); order(S, q, { type: 'row', x: s.x + Math.cos(a) * 260, y: s.y + Math.sin(a) * 260 }); pace(S, q, true); q.aiWait = 3; return; }
        if (!P.go) return;
        let b = null, bs = -1e9; foes.forEach(f => { const v = -_gap(s, f.s) / 10 - (f.s.state === 'lock' ? 8 : 0) + 22 * (1 - f.s.hull / f.s.maxHull) + (q.order.target === f ? 10 : 0); if (v > bs) { bs = v; b = f; } });
        if (b && !(q.order.type === 'attack' && q.order.target === b)) order(S, q, { type: 'attack', target: b });
        const want = b && b.s.hull < b.s.maxHull * 0.55 ? 'hulls' : 'decks'; if (q.aim !== want) stance(S, q, want);
        return;
      }
      if (!P.go) return;
      const opening = q.order.opening && q.nearD > 760 && S.t < 40;
      if (opening) return;
      if (q.late && S.t < 45 && q.nearD > 260 && !mine.some(m => m !== q && m.s.state === 'lock')) return;
      const cur = q.order.type === 'attack' ? q.order.target : null;
      if (cur && cur.up.length && (_gap(s, cur.s) < 170 || s.cool > 0) && !q.threat) return;                  // committed
      let b = null, bs = -1e9, how = 'ram';
      foes.forEach(f => {
        const e = f.s, L = _lead(s, e), inc = Math.abs(Math.cos(Math.atan2(L.y - s.y, L.x - s.x) - e.h)), crowd = (on.get(f) || 0) - (cur === f ? 1 : 0), busy = _still(e);
        const base = -L.d / 11 - crowd * (busy ? 12 : 30) + (cur === f ? 11 : 0) + (f.role === 'missile' ? 5 : 0) + (q.threat && q.threat.f === f ? 24 : 0) + 12 * (1 - e.hull / e.maxHull);
        const turn = Math.abs(_wrap(Math.atan2(L.y - s.y, L.x - s.x) - s.h)) * 9;
        const shut = e.state === 'lock' && S.ties.filter(T => T.a === e || T.b === e).length > 1;       // held on both sides: no way in for a bow
        const ram = s.sail ? 14 : shut ? -60 : busy ? 78 : inc > 0.8 && Math.cos(Math.atan2(L.y - s.y, L.x - s.x) - e.h) < 0 ? 30 + 45 * _clamp(_weight(s, 1.5) / _weight(e, 1.2) - 1, -0.7, 0.7) : 20 + 55 * (1 - inc), odds = s.marines / Math.max(1, e.marines);
        // (already boarded: worth more men the closer that fight is, nothing once it is won)
        let help = -60; if (e.state === 'lock') { const R = raft(S, e), o = _men(R, side) / Math.max(1, _men(R, _other(side))); if (o < 1.7 && R.length < 5) help = 46 + 40 * _clamp(1.3 - o, -0.2, 0.7) + (nav.board ? 22 : 0); }
        const brd = e.state !== 'ok' ? help : 60 * _clamp(odds - 0.62, -0.4, 1) * (nav.board ? 1.5 : 1) + (nav.board ? 14 : 0) + 10;
        const v1 = base - turn + ram + S.rng() * 8, v2 = base - turn * 0.7 + brd + S.rng() * 8;
        // (bow to bow a ram only scrapes: run through its oars instead, if it still has them, and ram it after)
        const shr = s.sail || e.sail || e.state !== 'ok' || busy || inc < 0.72 || Math.min(e.oarP, e.oarS) < 0.62 || s.rowers < 0.4 ? -90 : 34 + s.helm * 60;
        if (v1 > bs) { bs = v1; b = f; how = 'ram'; }
        if (base - turn + shr + S.rng() * 8 > bs) { bs = base - turn + shr + S.rng() * 8; b = f; how = 'shear'; }
        if (v2 > bs && s.marines > 8) { bs = v2; b = f; how = 'board'; }
      });
      if (!b) return;
      if (q.stance !== how) stance(S, q, how);
      if (cur !== b) order(S, q, { type: 'attack', target: b });
    });
  }

  // ── What the chip says ────────────────────────────────────────────────────
  function _lockWord(S, s, ok, bad) {
    const R = raft(S, s), n = _tied(S, s).filter(_foeTie).length;
    if (_men(R, s.side) < _men(R, _other(s.side)) * 0.6) return bad('Losing the boarding', 'corvus');
    return ok(!n ? 'Sending men across' : n > 1 ? 'Fighting on both sides' : s.hooked ? 'Boarding' : 'Fighting boarders', 'corvus');
  }
  function status(S, q) {
    const s = q.s, o = q.order;
    if (!q.up.length) return { word: 'Gone', tone: 'plan', mark: 'fractum', gone: true };
    const bad = (word, mark) => ({ word, mark, tone: 'threat' }), ok = (word, mark) => ({ word, mark, tone: 'plan' });
    if (s.by && s.by.imp && s.by.imp.e === s) return bad('Rammed in the side', 'latus');
    if (s.state === 'lock') return q.cutT ? ok('Cutting loose', 'corvus') : _lockWord(S, s, ok, bad);
    if (q.threat) return bad('A ram is coming at its side', 'warn');
    if (s.nerve < s.nerve0 * 0.34) return bad('Close to breaking', 'fractum');
    if (s.imp) return ok('Its ram has gone home', 'rostrum');
    if (s.back > 0) return ok('Backing water', 'remi');
    if (o.type === 'attack') { const c = s.cool > 0 && q.stance === 'ram'; return q.role === 'missile' ? ok('Shooting', 'sagittarii') : q.stance === 'board' ? ok('Closing to board', 'corvus') : q.stance === 'shear' && s.shorn !== o.target.s && !c ? ok('Going for its oars', 'remi') : c ? ok('Coming round to ram again', 'remi') : ok(q.sprint ? 'Ramming speed' : 'Going in to ram', 'rostrum'); }
    if (o.type === 'join') return ok('Coming to help', 'corvus');
    if (o.type === 'row') return ok(q.sprint ? 'Rowing hard' : 'Rowing', 'remi');
    return q.free && S.seat[q.side] === 'player' ? { word: 'Waiting for your orders', mark: 'signum', tone: 'chance' } : ok('Holding', 'ancora');
  }

  // ── A tick. ───────────────────────────────────────────────────────────────
  function step(S) {
    if (S.phase === 'plan' || S.phase === 'done') return;
    DT = S.auto ? N.tick * N.auto.tick : N.tick;
    S.t += DT; S.tick++;
    const A = S.ships;
    const fa = [], fd = [];
    S.squads.forEach(q => { q.up.length = 0; });
    for (let i = 0; i < A.length; i++) {
      const s = A[i];
      s.lx = s.x; s.ly = s.y; s.aimed = 0;
      if (_fighting(s)) { (s.side === 'atk' ? fa : fd).push(s); s.q.up.push(s); }
    }
    // The wind may veer a quarter turn, once.
    const W = S.wind;
    if (W.force && !W.veered && S.t > W.veerAt) {
      W.veered = true;
      if (S.rng() < N.wind.veer) { W.angle = _wrap(W.angle + (S.rng() < 0.5 ? -1 : 1) * Math.PI / 2); S.ev.push({ k: 'wind', angle: W.angle }); }
    }
    for (let i = 0; i < A.length; i++) if (A[i].foe) A[i].foe.aimed++;
    S.fightingOf = { atk: fa, def: fd };
    S.outnumbers.atk = fa.length > fd.length; S.outnumbers.def = fd.length > fa.length;
    if (S.tick % 4 === 0 || S.tick === 1) { _watch(S); _together(S); }
    _cutting(S);
    for (let i = 0; i < A.length; i++) { const s = A[i]; if (s.state !== 'gone' && s.state !== 'sink' && s.state !== 'prize') _think(S, s); }
    for (let i = 0; i < A.length; i++) _move(S, A[i]);
    _held(S); _hauled(S);
    _touch(S);
    for (let i = 0; i < A.length; i++) _shoot(S, A[i]);
    _boarding(S);
    for (let i = 0; i < A.length; i++) _fate(S, A[i]);
    if (S.tick % 5 === 0) { _moraleTick(S, 'atk', DT * 5); _moraleTick(S, 'def', DT * 5); }
    // (a fleet that has broken: a ship let go from a boarding runs with the rest)
    if (S.tick % 5 === 0) SIDES.forEach(side => { if (S.broken[side]) S.ships.forEach(s => { if (s.side === side && s.state === 'ok') _flee(s); }); });
    if (S.tick % (S.auto ? 20 / N.auto.tick : 20) === 0 && S.phase === 'fight') SIDES.forEach(side => { if (S.seat[side] === 'ai') _ai(S, side); });
    if (S.phase === 'fight') {
      let la = 0, ld = 0;
      for (let i = 0; i < A.length; i++) if (_fighting(A[i])) { if (A[i].side === 'atk') la++; else ld++; }
      if (!la || !ld || S.t > N.maxT) {
        S.winner = S.retreated ? _other(S.retreated) : !ld && la ? 'atk' : !la && ld ? 'def' : S.morale.atk >= S.morale.def ? 'atk' : 'def';
        const loser = _other(S.winner);
        for (let i = 0; i < A.length; i++) if (A[i].side === loser && A[i].state === 'ok') _flee(A[i]);
        // Master of the Strait: a victorious pursuit sends ~30% of the routed enemy ships to the bottom.
        if (S.rules[S.winner].masterStrait) {
          const routed = A.filter(s => s.state === 'flee' && s.side === loser), kill = Math.floor(routed.length * 0.30);
          for (let i = 0; i < kill; i++) { routed[i].hull = 0; routed[i].state = 'ok'; routed[i].fleeing = false; }
          if (kill) S.ev.push({ k: 'pursuit', side: S.winner });
        }
        S.phase = 'resolve'; S.resolveT = 0;
        S.ev.push({ k: 'over', winner: S.winner });
      }
    } else if (S.phase === 'resolve') {
      S.resolveT += DT;
      if (S.resolveT > N.resolveT || !A.some(s => s.state === 'flee')) S.phase = 'done';
    }
    if (S.ev.length > 200) S.ev.splice(0, S.ev.length - 200);
  }

  // What the battle comes to (applyNavalOutcome): what became of each ship, with the hull and the marines it ended with, and the
  // share of an army aboard still standing; and for the card, the count. A prize stays with whoever holds the sea.
  function result(S) {
    const endOf = s => (s.end === 'sunk' || s.state === 'sink' ? 'sunk' : s.state === 'prize' && s.captor === S.winner ? 'taken'
      : s.end === 'escaped' || s.state === 'flee' ? 'fled' : 'afloat');
    const lost = end => end === 'sunk' || end === 'taken';
    const keepOf = s => (s.own + s.extra > 0 ? _clamp(s.marines / (s.own + s.extra), 0, 1) : 1);
    const fates = S.ships.map(s => {
      const end = endOf(s), keep = lost(end) ? 0 : keepOf(s);
      const whole = s.rec.maxHp || s.maxHull / s.vm;
      return { rec: s.rec, side: s.side, end, hp: Math.max(1, Math.round(Math.max(0, s.hull) / s.maxHull * whole)), marines: Math.round(s.own * keep), captor: end === 'taken' && s.takenBy ? s.takenBy.rec : null };
    });
    const tally = side => {
      const ends = fates.filter(f => f.side === side).map(f => f.end), n = e => ends.filter(x => x === e).length;
      return { n0: ends.length, sunk: n('sunk'), taken: n('taken'), fled: n('fled'), afloat: n('afloat') };
    };
    // An army aboard fights as its ram ships' marines, and loses what they lost; a fleet of Bows alone only carries it.
    const aboard = side => {
      const carriers = S.ships.filter(s => s.side === side && s.extra > 0);
      if (carriers.length) return carriers.reduce((t, s) => t + (lost(endOf(s)) ? 0 : keepOf(s)), 0) / carriers.length;
      const t = tally(side);
      return t.n0 ? 1 - (t.sunk + t.taken) / t.n0 : 1;
    };
    return {
      win: S.winner === 'atk', fates, aboardKeep: { atk: aboard('atk'), def: aboard('def') },
      attackerMoraleEnd: S.morale.atk, defenderMoraleEnd: S.morale.def, tally: { atk: tally('atk'), def: tally('def') }, t: S.t,
    };
  }

  /** Every raft with a fight in it: the men of each side left in it, and the ship in its middle. */
  function rafts(S) {
    const seen = new Set(), out = [];
    S.ties.forEach(T => { if (seen.has(T.a) || !_foeTie(T)) return; const R = raft(S, T.a); R.forEach(x => seen.add(x)); const mid = R.reduce((p, x) => (_tied(S, x).length > _tied(S, p).length ? x : p)); out.push({ ships: R, atk: _men(R, 'atk'), def: _men(R, 'def'), mid, t: Math.max(...R.map(x => x.lockT)) }); });
    return out;
  }

  /** A sea battle fought with nothing drawn, a little at a time: → more(ms), which fights on for that long and returns its result once
   *  it is over, else null (the order card's chance, army-orders-sea.js). */
  function begin(attacker, defender, o) {
    const S = create(attacker, defender, Object.assign({}, o, { live: false }));
    S.auto = true;
    start(S);
    return ms => {
      const till = performance.now() + ms;
      while (S.phase !== 'done') { step(S); S.ev.length = 0; if (performance.now() > till) break; }
      return S.phase === 'done' ? result(S) : null;
    };
  }
  /** One fought through at once: what auto-resolve is at sea. */
  const run = (attacker, defender, o) => begin(attacker, defender, o)(Infinity);

  II.seaBattle = Object.assign(II.seaBattle || {}, { sim: { weight: _weight, N, zone, fieldFor, raft, rafts, DT: N.tick, LEN, create, start, step, order, stance, stanceReady, pace, canRun, cut: cutLoose, canCut, aim, place, status, band, squadsOf, retreat, result, begin, run, cruise: _cruise } });
})();

;
// js/battle-sea-ships.js
/* ============================================================================
 * battle-sea-ships.js — the sea battle's warships in 3D (docs/features/naval-v3.md). II.seaBattle.ships.
 *
 * A warship as a mesh, at the 3D field's scale (13 px a metre; a man 23 px): built from the same hull families and kits as
 * the game's 2D ships (naval-ship-hulls.js, NAVAL.kitFor), so each people keeps its own ship: Rome's fan stern, shields and
 * raised bridge; Carthage's black hull, tail stern and horse's head; the Macedonian oar-box and canvas screens; Egypt's
 * lapis band, towers and papyrus stern; the Arverni's high oak ship under sail; Parthia's sewn, raked hull.
 * Ship space: x toward the bow, y up from the waterline, z to starboard.
 *
 * build(kit, type, tier, bare) → { data, n, L, HB(x), deckY(x), side(x), spots, roofs, oars, sail }; kept a kit.
 * rig(kit, type, tier) → its mast and sail for the passage; plank(): a boarding plank, 1 long.
 * A vertex, 15 floats: place 3, normal 3, colour 3, [kind, u, v], extra 3.
 *   kinds: 0 plain · 1 planks · 2 an oar (extra: its port) · 3 a flag (extra: its staff's top) · 4 bronze · 5 a sail
 * ==========================================================================*/
(function () {
  'use strict';
  const STRIDE = 15;
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const sh = (h, k) => NAVAL.art.shadeHex(h, k);
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mulv = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

  // A mesh's numbers packed for the card, and the loose ones let go: a ship's own functions (deckY and the rest) live on beside
  // them, and had held 50 MB of them for good (docs/audits/battle-performance-audit.md §5).
  // (a face's two triangles share two of their corners: each kept once, and called up by its number, ix — a third fewer to be worked
  // out, three times a frame. n: how many numbers. And what is shut — boxes, beams, oars — first, shut of them: its backs are never seen,
  // and are left out as it is drawn: battle-sea-water.js ships; rough: of the shut and of the rest, how many are not fine parts)
  const pack = M => {
    const d = M.d, n = d.length / STRIDE, ix = new Uint32Array(n), out = new Float32Array(d.length), same = (a, b) => { for (let k = 0; k < STRIDE; k++) if (d[a * STRIDE + k] !== d[b * STRIDE + k]) return false; return true; };
    // (and of each kind first what makes the ship's shadow, one dark shape: not its fine parts)
    const order = [], ends = []; for (const shut of [true, false]) for (const fine of [false, true]) { for (let i = 0; i < n; i += 6) if (M.shut.has(i) === shut && M.fine.has(i) === fine) order.push(i); ends.push(order.length * 6); }
    let at = 0, o = 0; const keep = i => { for (let k = 0; k < STRIDE; k++) out[at * STRIDE + k] = d[i * STRIDE + k]; return at++; };
    for (const i of order) {                                // (six corners a face, whoever made it)
      const a = keep(i), b = keep(i + 1), c = keep(i + 2), two = same(i, i + 3) && same(i + 2, i + 4);
      ix[o++] = a; ix[o++] = b; ix[o++] = c; ix[o++] = two ? a : keep(i + 3); ix[o++] = two ? c : keep(i + 4); ix[o++] = keep(i + 5);
    }
    d.length = 0;
    return { data: out.slice(0, at * STRIDE), ix, n, shut: ends[1], rough: [ends[0], ends[2] - ends[1]] };
  };
  // (no bigger than a rowlock, or a rim and no longer than a shield)
  const tiny = (...s) => { s.sort((a, b) => a - b); return s[2] <= 5 || (s[1] <= 4 && s[2] <= 12); };
  function mesher() {
    const d = [];
    const vert = (p, n, c, t, x) => d.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], t[0], t[1], t[2], x ? x[0] : 0, x ? x[1] : 0, x ? x[2] : 0);
    // (shut: the first corner of each face of a closed shape, its corners run round it the one way, seen from outside)
    const shut = new Set(), fine = new Set(); let closed = false, small = false;
    const M = {
      d, shut, fine,
      // four corners round a face; n: one normal or four; uv: four [u, v]
      face(P, n, c, kind, uv, x) {
        const N = Array.isArray(n[0]) ? n : [n, n, n, n], T = i => [kind || 0, uv ? uv[i][0] : 0, uv ? uv[i][1] : 0];
        let q = [0, 1, 2, 0, 2, 3];
        if (small || Math.max(...[1, 2, 3].map(i => Math.hypot(...sub(P[i], P[i - 1])))) <= 5 && !closed && !kind) fine.add(d.length / STRIDE);
        if (closed) { shut.add(d.length / STRIDE); const g = cross(sub(P[1], P[0]), sub(P[2], P[0])), h = g[0] || g[1] || g[2] ? g : cross(sub(P[2], P[0]), sub(P[3], P[0])); if (h[0] * N[0][0] + h[1] * N[0][1] + h[2] * N[0][2] < 0) q = [0, 3, 2, 0, 2, 1]; }
        q.forEach(i => vert(P[i], N[i], c, T(i), x));
      },
      box(x0, x1, y0, y1, z0, z1, hex, kind) {
        const c = rgb(hex), k = kind == null ? 1 : kind, was = small; closed = true; small = was || tiny(x1 - x0, y1 - y0, Math.abs(z1 - z0));
        M.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], c, k, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
        M.face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], c, k, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
        M.face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], c, k, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
        M.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], c, k, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
        M.face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], c, k, [[z0, y0], [z0, y1], [z1, y1], [z1, y0]]);
        M.face([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [-1, 0, 0], c, k, [[z0, y0], [z0, y1], [z1, y1], [z1, y0]]);
        closed = false; small = was;
      },
      // a beam from A to B: half as wide as w0 → w1 (across) and h0 → h1 (the other way); side: the way "across" points
      beam(A, B, w0, h0, hex, o) {
        o = o || {};
        const w1 = o.w1 == null ? w0 : o.w1, h1 = o.h1 == null ? h0 : o.h1, c = rgb(hex), a = norm(sub(B, A));
        let s = o.side || [0, 0, 1];
        if (Math.abs(a[0] * s[0] + a[1] * s[1] + a[2] * s[2]) > 0.95) s = [0, 1, 0];
        const up = norm(cross(s, a)), ac = norm(cross(a, up)), L = Math.hypot(...sub(B, A));
        const ring = (C, w, h) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => add(add(C, mulv(ac, i * w)), mulv(up, j * h)));
        closed = o.caps !== false || o.kind === 2;                // (an oar's shaft ends in its port and in its blade)
        const r0 = ring(A, w0, h0), r1 = ring(B, w1, h1), N = [up, mulv(ac, -1), mulv(up, -1), ac];
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; M.face([r0[i], r1[i], r1[j], r0[j]], N[i], c, o.kind == null ? 0 : o.kind, o.uv ? [[o.uv, 0], [o.uv, L], [o.uv, L], [o.uv, 0]] : [[0, 0], [L, 0], [L, w0 * 2], [0, w0 * 2]], o.x); }
        if (o.caps !== false) { M.face(r1, a, c, o.kind || 0, o.uv ? [[o.uv, L], [o.uv, L], [o.uv, L], [o.uv, L]] : null, o.x); M.face(r0, mulv(a, -1), c, o.kind || 0, o.uv ? [[o.uv, 0], [o.uv, 0], [o.uv, 0], [o.uv, 0]] : null, o.x); }
        closed = false;
      },
      // a post swept through points [x, y, z], its half width across (w) and through (h) at each
      sweep(pts, hex, o) {
        for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; M.beam([a[0], a[1], a[2] || 0], [b[0], b[1], b[2] || 0], a[3], a[4], hex, Object.assign({ w1: b[3], h1: b[4] }, o)); }
      },
      // a disc facing n: a shield; its rim, its face, its boss
      disc(C, n, r, face, rim, boss, squash) {
        const a = norm(cross([0, 1, 0], n)), u = cross(n, a), N = 10, q = squash || 1;
        const P = (k, R, out) => { const t = k / N * Math.PI * 2; return add(add(add(C, mulv(a, Math.cos(t) * R * q)), mulv(u, Math.sin(t) * R)), mulv(n, out)); };
        for (let k = 0; k < N; k++) {
          const n2 = norm(add(n, mulv(sub(P(k + 0.5, 1, 0), C), 0.35)));
          M.face([P(k, r, 0.2), P(k + 1, r, 0.2), P(k + 1, r * 0.78, 1), P(k, r * 0.78, 1)], n2, rgb(rim), 0);
          M.face([P(k, r * 0.78, 1), P(k + 1, r * 0.78, 1), P(k + 1, r * 0.25, 2), P(k, r * 0.25, 2)], n, rgb(face), 0);
          M.face([P(k, r * 0.25, 2), P(k + 1, r * 0.25, 2), add(C, mulv(n, 3.2)), add(C, mulv(n, 3.2))], n, rgb(boss), 4);
        }
      },
      // a cloth flying from a staff's top: along w, down h (its colours the fleet's: the shader's uFlag)
      flag(top, w, h, dk) {
        const NX = 8, NY = 3;
        for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
          const c = [j === 0 || (dk && (i + j) % 2) ? 1 : 0, 0, 0], P = (a, b) => [0, -b / NY * h * (1 - 0.25 * a / NX), 0], U = a => a / NX * w;
          M.face([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], [0, 0.4, 1], c, 3, [[U(i), w], [U(i + 1), w], [U(i + 1), w], [U(i), w]], top);
        }
      },
    };
    return M;
  }

  // Nothing put together: for the battle in 2D, which asks a hull only for its measures (build's bare).
  const none = () => {}, BARE = { d: { push: none }, face: none, box: none, beam: none, sweep: none, disc: none, flag: none };

  // ── The families: half beam and deck's height (px), how far the ends rise [bow, stern], the oar-box, oars, works ──
  const SPEC = {
    roman:       { B: 35, D: 40, rise: [8, 16],  out: 10, banks: 3, rail: 'scuta',   stern: 'fan',     bow: 'block',  ram: 'three' },
    hellenistic: { B: 39, D: 46, rise: [10, 18], out: 13, banks: 3, rail: 'canvas',  stern: 'fan',     bow: 'volute', ram: 'three' },
    punic:       { B: 33, D: 37, rise: [12, 18], out: 8,  banks: 3, rail: 'round',   stern: 'tail',    bow: 'horse',  ram: 'needle' },
    egyptian:    { B: 43, D: 50, rise: [10, 18], out: 10, banks: 3, rail: 'bulwark', stern: 'papyrus', bow: 'sun',    ram: 'blunt' },
    gallic:      { B: 46, D: 58, rise: [44, 40], out: 0,  banks: 0, rail: 'oval',    stern: 'high',    bow: 'high',   ram: 'iron' },
    parthian:    { B: 36, D: 40, rise: [20, 20], out: 7,  banks: 2, rail: 'wicker',  stern: 'raked',   bow: 'raked',  ram: 'spur' },
  };
  const _cache = new Map();

  // a side view's pixels, from the family's own painter (it only ever fillRects)
  function raster(paint) {
    const x0 = -46, y0 = -54, w = 104, h = 70, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true });
    paint((gx, gy, gw, gh, col) => { c.fillStyle = col; c.fillRect(Math.round(gx) - x0, Math.round(gy) - y0, Math.max(1, Math.round(gw)), Math.max(1, Math.round(gh))); });
    return { x0, y0, w, h, d: c.getImageData(0, 0, w, h).data };
  }

  // bare: its measures, and where its men stand, with no mesh (the 2D battle draws none: 20 ms a kind of ship on a phone)
  function build(K, type, tier, bare) {
    const key = (K.family || 'roman') + type + tier + (bare ? '-' : '');
    let by = _cache.get(K);
    if (!by) _cache.set(K, by = new Map());
    if (by.has(key)) return by.get(key);
    const fam = SPEC[K.family] ? K.family : 'roman', F = SPEC[fam], t0 = tier - 1, sz = [0.87, 1, 1.13][t0], missile = type === 'missile';
    const L = [404, 430, 452][t0], B = F.B * sz, D = F.D * sz, out = F.out * (tier === 1 ? 0.6 : 1), M = bare ? BARE : mesher(), G = K.gild || K.trim, H2 = L / 2;
    const tAt = x => Math.max(-1, Math.min(1, x / H2));
    // half the beam at the deck: a fine bow, a fuller stern
    const HB = x => { const t = tAt(x); return 1.2 + B * (t > 0 ? Math.pow(Math.max(0, 1 - Math.pow(t, fam === 'gallic' ? 3 : 2.3)), 0.85) : Math.pow(Math.max(0, 1 - Math.pow(-t, 3.2)), 0.75)); };
    const sheer = x => { const t = tAt(x); return t > 0 ? F.rise[0] * sz * Math.pow(t, 4) : F.rise[1] * sz * Math.pow(-t, 4); };
    const deckY = x => D + (fam === 'gallic' ? 0 : sheer(x)) - 1;
    const bul = fam === 'gallic' ? 12 : 3;                             // the hull's own side above the deck

    // ── The hull: levels up its side [height at mid-ship, share of the beam], a colour between each two ──
    const st = [D - 15, D - 9];
    const lev = fam === 'egyptian'
      ? [[-20, 0.4], [0, 0.8, 'belly'], [7, 0.88, 'belly'], [14, 0.93, 'hullDk'], [D - 22, 1, 'hull'], [D - 20, 1.02, 'gild'], [D - 8, 1.02, 'lapis'], [D - 6, 1.02, 'gild'], [D + bul, 1, 'strake']]
      : [[-20, 0.4], [0, 0.78, 'belly'], [6, 0.86, 'belly'], [13, 0.92, 'hullDk'], [st[0] - 2, 0.99, 'hull'], [st[0], 1.03, 'strake'], [st[1], 1.03, 'shield'], [D - 3, 1, 'hullLt'], [D + bul, 1, 'strake']];
    const NX = 56, xs = [];
    for (let i = 0; i <= NX; i++) xs.push(Math.sin((i / NX * 2 - 1) * Math.PI / 2) * H2);
    const at = (x, l) => {                                              // the ends rake in toward the keel
      const rake = 1 - (fam === 'parthian' || fam === 'gallic' ? 0.13 : 0.06) * Math.max(0, 1 - l[0] / D), y = l[0] <= 0 ? l[0] : l[0] + sheer(x) * Math.pow(l[0] / D, 2);
      return [x * rake, y, HB(x) * l[1]];
    };
    for (let j = 1; j < lev.length; j++) {
      const hex = lev[j][2] === 'gild' ? G : lev[j][2] === 'lapis' ? K.lapis : K[lev[j][2]], c = rgb(hex), kind = lev[j][2] === 'gild' ? 4 : 1;
      const nrm = i => { const a = at(xs[Math.max(0, i - 1)], lev[j]), b = at(xs[Math.min(NX, i + 1)], lev[j]), e = at(xs[i], lev[j - 1]), f = at(xs[i], lev[j]); const n = norm(cross(sub(b, a), sub(f, e))); return n[2] < 0 ? mulv(n, -1) : n; };
      const N = xs.map((x, i) => nrm(i));
      for (let i = 0; i < NX; i++) {
        const p = [at(xs[i], lev[j - 1]), at(xs[i + 1], lev[j - 1]), at(xs[i + 1], lev[j]), at(xs[i], lev[j])], uv = p.map(q => [q[0], q[1]]);
        M.face(p, [N[i], N[i + 1], N[i + 1], N[i]], c, kind, uv);
        M.face(p.map(q => [q[0], q[1], -q[2]]), [N[i], N[i + 1], N[i + 1], N[i]].map(n => [n[0], n[1], -n[2]]), c, kind, uv);
      }
    }
    // ── The deck: planks along it, a gangway down the middle ──
    const deckC = rgb(sh(K.strake, 0.06)), gangC = rgb(sh(K.strake, 0.22));
    for (let i = 0; i < NX; i++) {
      const a = xs[i], b = xs[i + 1], wa = HB(a) * 0.99, wb = HB(b) * 0.99, ya = deckY(a), yb = deckY(b), g = 8;
      const strip = (z0a, z1a, z0b, z1b, c) => M.face([[a, ya, z0a], [b, yb, z0b], [b, yb, z1b], [a, ya, z1a]], [0, 1, 0], c, 1, [[a, z0a], [b, z0b], [b, z1b], [a, z1a]]);
      const ga = Math.min(g, wa), gb = Math.min(g, wb);
      strip(-wa, -ga, -wb, -gb, deckC); strip(-ga, ga, -gb, gb, gangC); strip(ga, wa, gb, wb, deckC);
    }
    // ── The oar-box: a ledge standing out along the sides, open underneath, its ports in the shader's dark ──
    const ox0 = -0.37 * L, ox1 = 0.34 * L, side = x => HB(x) + (x > ox0 && x < ox1 ? out : 0);
    if (out) {
      const n = 22, y1 = D - 4, y0 = D - 17;
      for (let i = 0; i < n; i++) {
        const a = ox0 + (ox1 - ox0) * i / n, b = ox0 + (ox1 - ox0) * (i + 1) / n, za = HB(a) + out, zb = HB(b) + out, ya = sheer(a), yb = sheer(b);
        [1, -1].forEach(s => {
          const nz = norm([-(zb - za) / (b - a), 0, 1]);
          const band = (p, q, hex) => M.face([[a, p + ya, s * za], [b, p + yb, s * zb], [b, q + yb, s * zb], [a, q + ya, s * za]], [nz[0], 0, s * nz[2]], rgb(hex), 1, [[a, p], [b, p], [b, q], [a, q]]);
          band(y0, y0 + 3, K.hullLt); band(y0 + 3, y1 - 3, fam === 'egyptian' ? K.lapis : K.shield); band(y1 - 3, y1, K.strake);
          M.face([[a, y1 + ya, s * za], [b, y1 + yb, s * zb], [b, D - 1 + yb, s * HB(b)], [a, D - 1 + ya, s * HB(a)]], [0, 1, 0], deckC, 1, [[a, za], [b, zb], [b, HB(b)], [a, HB(a)]]);
          M.face([[a, y0 + ya, s * za], [b, y0 + yb, s * zb], [b, y0 - 8 + yb, s * HB(b)], [a, y0 - 8 + ya, s * HB(a)]], [0, -1, 0], rgb(K.hullDk), 1, [[a, za], [b, zb], [b, HB(b)], [a, HB(a)]]);
        });
      }
      [[ox0, -1], [ox1, 1]].forEach(([x, s]) => [1, -1].forEach(z => M.box(x - 1.5, x + 1.5, y0 + sheer(x), y1 + sheer(x), Math.min(z * HB(x), z * (HB(x) + out)), Math.max(z * HB(x), z * (HB(x) + out)), K.strake)));
    }

    // ── The oars: each bank from its port down to the water ──
    let oars = 0;
    const gapX = [15, 13.5, 13][t0], banks = Math.min(F.banks, tier + 1);
    for (let b = 0; b < banks; b++) {
      const top = b === banks - 1 && out, y = top ? D - 10.5 : b === 0 ? D * 0.3 : D * 0.5, reach = top ? 64 * sz : (b === 0 ? 50 : 58) * sz, x0 = ox0 + 12 + b * 4, n = Math.floor((ox1 - ox0 - 26) / gapX);
      for (let i = 0; i < n; i++) [1, -1].forEach(s => {
        const x = x0 + i * gapX, z = s * (top ? HB(x) + out : HB(x) * (b === 0 ? 0.95 : 1)), port = [x, y + sheer(x), z], tip = [x - 4, -5, z + s * reach];
        const seed = 0.01 + hash(i * 7 + b * 131, s + 3) * 0.98, at2 = k => [port[0] + (tip[0] - port[0]) * k, port[1] + (tip[1] - port[1]) * k, port[2] + (tip[2] - port[2]) * k];
        M.beam(port, at2(0.82), 0.95, 0.95, sh(K.oar, 0.22), { kind: 2, uv: seed, x: port, side: [1, 0, 0], caps: false });
        M.beam(at2(0.82), tip, 2.6, 0.7, sh(K.oarBlade, 0.25), { kind: 2, uv: seed, x: port, side: [1, 0, 0] });
        M.box(x - 2.2, x + 2.2, port[1] - 2, port[1] + 2.4, z - 0.7, z + 0.7, K.plank, 0);
        oars++;
      });
    }
    // the two steering oars on the quarters
    [1, -1].forEach(s => {
      const x = -0.415 * L, z = s * (HB(x) + 5), y = deckY(x);
      M.beam([x + 10, y + 20, z - s * 3], [x - 16, 2, z + s * 2], 1.5, 1.5, K.oar);
      M.beam([x - 12, 10, z + s * 2], [x - 26, -16, z + s * 3], 0.9, 6, K.oarBlade, { h1: 5 });
      M.box(x - 2, x + 12, y - 6, y + 3, Math.min(s * HB(x), z + s * 2), Math.max(s * HB(x), z + s * 2), K.hullDk);
    });

    // ── The bow: its post and its head ──
    const bx = H2, by0 = D + sheer(H2) + bul, hull = K.hull;
    if (F.bow === 'block') {
      M.sweep([[bx - 6, 6, 0, 3.5, 6], [bx + 1, D, 0, 3.5, 5], [bx + 4, by0 + 14, 0, 3.5, 4.5]], hull, { kind: 1 });
      M.box(bx - 2, bx + 10, by0 + 13, by0 + 19, -5, 5, K.strake); M.box(bx + 1, bx + 7, by0 + 19, by0 + 24, -3.5, 3.5, G, 4);
    } else if (F.bow === 'volute') {
      M.sweep([[bx - 6, 6, 0, 3.5, 6], [bx + 3, D, 0, 3.5, 5], [bx + 9, by0 + 12, 0, 3.2, 4.2], [bx + 10, by0 + 24, 0, 3, 3.6]], hull, { kind: 1 });
      M.sweep([[bx + 10, by0 + 24, 0, 3, 3.4], [bx + 5, by0 + 33, 0, 3, 3], [bx - 4, by0 + 34, 0, 2.8, 2.8], [bx - 8, by0 + 28, 0, 2.6, 2.4], [bx - 3, by0 + 24, 0, 2.4, 2]], G, { kind: 4 });
    } else if (F.bow === 'horse') {
      M.sweep([[bx - 6, 6, 0, 3.2, 6], [bx + 2, D, 0, 3.2, 5.5], [bx + 7, by0 + 12, 0, 3.4, 5.5], [bx + 8, by0 + 26, 0, 3.4, 6]], hull, { kind: 1 });
      M.sweep([[bx + 6, by0 + 24, 0, 3.8, 6.5], [bx + 10, by0 + 38, 0, 3.8, 6]], G, { kind: 4 });                                 // the neck
      M.sweep([[bx + 6, by0 + 41, 0, 4, 5.5], [bx + 17, by0 + 37, 0, 3.4, 4.4], [bx + 26, by0 + 31, 0, 2.8, 3.4]], G, { kind: 4 }); // the head
      [1, -1].forEach(s => { M.beam([bx + 5, by0 + 45, s * 2.6], [bx + 5, by0 + 53, s * 3.2], 1.2, 1.8, G, { kind: 4 }); M.box(bx + 13, bx + 16, by0 + 38.5, by0 + 41, s * 3.7 - 0.6, s * 3.7 + 0.6, '#1a1410', 0); });
      M.sweep([[bx - 1, by0 + 22, 0, 1.6, 2.5], [bx + 1, by0 + 36, 0, 1.6, 3], [bx + 3, by0 + 48, 0, 1.4, 2]], K.flag);               // its mane
    } else if (F.bow === 'sun') {
      M.sweep([[bx - 6, 6, 0, 4, 7], [bx + 4, D, 0, 4, 6], [bx + 13, by0 + 18, 0, 3.6, 4.6]], hull, { kind: 1 });
      [1, -1].forEach(s => M.disc([bx + 14, by0 + 29, s * 1.2], [0, 0, s], 12, '#c8401c', G, G));
    } else if (F.bow === 'high') {
      M.sweep([[bx - 24, 4, 0, 4, 8], [bx - 6, D, 0, 4, 7], [bx + 8, by0 + 8, 0, 4, 6]], hull, { kind: 1 });
      M.box(bx + 2, bx + 15, by0 + 6, by0 + 11, -5, 5, K.strake);
    } else {
      M.sweep([[bx - 22, 4, 0, 3.2, 6], [bx + 2, D, 0, 3.2, 5], [bx + 22, by0 + 24, 0, 3, 4], [bx + 24, by0 + 40, 0, 2.8, 3.4]], hull, { kind: 1 });
      M.sweep([[bx + 24, by0 + 40, 0, 2.8, 3.2], [bx + 17, by0 + 48, 0, 2.6, 2.8], [bx + 9, by0 + 45, 0, 2.4, 2.4]], G, { kind: 4 });
    }
    // the ram at the waterline, longer on bigger ships; the ships that only shoot have a plain cutwater
    const r = t0 * 5;
    if (missile) M.sweep([[bx - 18, 2, 0, 5, 7], [bx + 10, 1, 0, 1.6, 3]], hull, { kind: 1 });
    else if (F.ram === 'three') {
      M.sweep([[bx - 30, 1, 0, 6, 9], [bx + 4, 0, 0, 4, 7]], K.ram, { kind: 4 });
      [-6, 0, 6].forEach(y => M.beam([bx - 2, y, 0], [bx + 32 + r, y * 0.9, 0], 7, 1.5, y ? K.ram : K.ramHi, { kind: 4, w1: 4.5, h1: 1.1 }));
      M.beam([bx, -7, 0], [bx + 28 + r, -6, 0], 1.3, 1, K.ram, { kind: 4 }); M.beam([bx + 30 + r, -6.5, 0], [bx + 30 + r, 6.5, 0], 1.6, 1.4, K.ramHi, { kind: 4 });
      M.sweep([[bx - 2, D * 0.62, 0, 3, 3.4], [bx + 17, D * 0.62 + 1, 0, 2.4, 2.8], [bx + 23, D * 0.62, 0, 1.4, 1.6]], K.ramHi, { kind: 4 });
    } else if (F.ram === 'needle') M.sweep([[bx - 34, 1, 0, 6, 9], [bx + 2, 1, 0, 4, 6], [bx + 42 + r, 2, 0, 0.8, 1]], K.ram, { kind: 4 });
    else if (F.ram === 'blunt') { M.sweep([[bx - 34, 1, 0, 7, 10], [bx + 22 + r, 1, 0, 5.5, 7.5]], K.ram, { kind: 4 }); M.box(bx + 21 + r, bx + 28 + r, -9, 11, -7, 7, K.ramHi, 4); }
    else if (F.ram === 'iron') M.sweep([[bx - 34, 2, 0, 5.5, 14], [bx - 10, 6, 0, 4.6, 10], [bx + 3 + r, 8, 0, 3, 5]], K.iron || '#5c5e66', { kind: 4 });
    else M.sweep([[bx - 34, 1, 0, 5, 8], [bx - 4, 1, 0, 3.6, 5], [bx + 14 + r, 1, 0, 1.2, 1.6]], K.ram, { kind: 4 });

    // the painted eye on each bow, a px of it 2.2 px of hull
    if (fam !== 'gallic') {
      const EYE = ['..kkkkkk...', '.kwwwwwwk..', 'kwwwbbwwwk.', 'kwwbkkbwwwk', '.kwwbbwwwk.', '..kwwwwkk..', '...kkkk....'], C = { k: '#1a1410', w: '#f0ece0', b: fam === 'egyptian' ? '#1f3f86' : '#7a3a1c' }, p = 2.2;
      [1, -1].forEach(s => EYE.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (C[row[i]]) {
        const x = 0.385 * L + i * p, y = D - 18 - j * p + sheer(x) * 0.6, X = [x, x + p], z = X.map(v => s * (HB(v) * 1.035 + 1));
        M.face([[X[0], y, z[0]], [X[1], y, z[1]], [X[1], y + p, z[1]], [X[0], y + p, z[0]]], norm([0.5, 0, s]), rgb(C[row[i]]), 0);
      } }));
    }

    // ── The stern: what it rises to ──
    const sx = -H2, sy = D + sheer(-H2) + bul;
    if (F.stern === 'fan') {
      M.sweep([[sx + 12, 6, 0, 4, 7], [sx - 1, D * 0.7, 0, 4, 7], [sx - 8, D + 6, 0, 4, 6.5], [sx - 13, sy + 10, 0, 4, 6], [sx - 14, sy + 22, 0, 4, 5]], hull, { kind: 1 });
      // the aphlaston: thin boards springing together from the post, spreading as they rise and bending in over the deck
      const ribs = 7;
      for (let i = 0; i < ribs; i++) {
        const u = i / (ribs - 1), pts = [], n = 7, z = (u - 0.5) * 5;
        for (let k = 0; k <= n; k++) {
          const t = k / n, ang = 1.95 - u * 0.5 - t * t * (1.1 + u * 0.35), r = 46 - Math.abs(u - 0.55) * 12, o = pts[k - 1];
          pts.push(o ? [o[0] + Math.cos(ang) * r / n, o[1] + Math.sin(ang) * r / n, z * (0.3 + t), 2.3, 2.5 - t * 1.1] : [sx - 18 + u * 8, sy + 18, 0, 2.3, 2.7]);
        }
        M.sweep(pts, sh(hull, i % 2 ? 0.02 : 0.16), { kind: 1 });
        const e = pts[n]; M.box(e[0] - 2, e[0] + 2.4, e[1] - 2, e[1] + 2, e[2] - 2.2, e[2] + 2.2, G, 4);
      }
    } else if (F.stern === 'tail') {
      M.sweep([[sx + 14, 6, 0, 4, 8], [sx - 2, D, 0, 4, 8], [sx - 17, sy + 12, 0, 4, 7], [sx - 22, sy + 34, 0, 3.8, 6], [sx - 15, sy + 54, 0, 3.4, 5], [sx + 2, sy + 63, 0, 3, 4], [sx + 18, sy + 58, 0, 2.6, 3]], hull, { kind: 1 });
      M.sweep([[sx + 18, sy + 58, 0, 2.8, 3.2], [sx + 26, sy + 50, 0, 2.8, 3], [sx + 22, sy + 44, 0, 2.4, 2.4]], G, { kind: 4 });
      M.sweep([[sx - 12, sy + 10, 0, 4.4, 1.5], [sx - 16, sy + 33, 0, 4.2, 1.4], [sx - 10, sy + 49, 0, 3.8, 1.2]], K.shield);
    } else if (F.stern === 'papyrus') {
      M.sweep([[sx + 12, 6, 0, 4.5, 8], [sx - 4, D, 0, 4.5, 8], [sx - 16, sy + 14, 0, 4.2, 6.5], [sx - 19, sy + 36, 0, 3.8, 5], [sx - 13, sy + 52, 0, 3.4, 4]], hull, { kind: 1 });
      M.sweep([[sx - 13, sy + 52, 0, 3.6, 4], [sx - 6, sy + 62, 0, 8, 8], [sx - 1, sy + 69, 0, 13, 12]], G, { kind: 4 });
      M.sweep([[sx - 1, sy + 69, 0, 13, 12], [sx + 1, sy + 72, 0, 14, 13]], K.lapis || '#1f3f86');
    } else if (F.stern === 'high') {
      M.sweep([[sx + 22, 4, 0, 4, 8], [sx + 4, D, 0, 4, 7], [sx - 8, sy + 8, 0, 4, 6]], hull, { kind: 1 });
      M.box(sx - 15, sx - 2, sy + 6, sy + 11, -5, 5, K.strake);
    } else {
      M.sweep([[sx + 20, 4, 0, 3.4, 7], [sx, D, 0, 3.4, 6], [sx - 16, sy + 22, 0, 3.2, 4.5], [sx - 18, sy + 40, 0, 3, 3.6]], hull, { kind: 1 });
      M.box(sx - 22, sx - 13, sy + 39, sy + 46, -4, 4, G, 4);
    }

    // ── What hangs along the rails ──
    const taken = [], keep = (a, b) => taken.push([a, b]), free = x => !taken.some(t => x > t[0] && x < t[1]);
    const rx0 = -0.31 * L, rx1 = 0.36 * L;
    [1, -1].forEach(s => {
      const z = x => s * (side(x) - 1.5), run = (x0, x1, step, fn) => { for (let x = x0; x < x1; x += step) fn(x, x + step); };
      const rail = (y, h, w, hex, kind) => run(rx0, rx1, 12, (a, b) => M.beam([a, deckY(a) + y, z(a)], [b, deckY(b) + y, z(b)], w, h, hex, { kind, caps: false }));
      const out3 = x => norm([-(Math.abs(z(x + 4)) - Math.abs(z(x))) / 4, 0, s]);
      if (F.rail === 'canvas') {
        rail(16, 1.1, 1.1, K.strake);
        run(rx0, rx1, 12, (a, b) => { M.face([[a, deckY(a) + 1, z(a)], [b, deckY(b) + 1, z(b)], [b, deckY(b) + 15, z(b)], [a, deckY(a) + 15, z(a)]], [0, 0, s], rgb((Math.round(a / 12) & 1) ? K.canvas : sh(K.canvas, -0.1)), 1, [[a, 0], [b, 0], [b, 14], [a, 14]]); M.box(a - 0.8, a + 0.8, deckY(a), deckY(a) + 17, z(a) - 0.8, z(a) + 0.8, K.strake, 0); });
      } else if (F.rail === 'bulwark') {
        run(rx0, rx1, 12, (a, b) => { M.beam([a, deckY(a) + 6, z(a)], [b, deckY(b) + 6, z(b)], 1.4, 6, K.hull, { kind: 1, caps: false }); M.beam([a, deckY(a) + 13, z(a)], [b, deckY(b) + 13, z(b)], 2, 1.2, G, { kind: 4, caps: false }); });
      } else {
        rail(13, 0.9, 0.9, K.strake);
        run(rx0, rx1, 24, a => M.box(a - 1, a + 1, deckY(a) - 1, deckY(a) + 14, z(a) - 1, z(a) + 1, K.strake, 0));
        let n = 0;
        if (F.rail === 'scuta') run(rx0 + 8, rx1 - 4, 15, x => {            // the marines' shields, hung edge to edge
          const c = (n++ % 3 === 2) ? sh(K.shield, -0.3) : K.shield, o = out3(x + 5), zz = z(x + 5) + s * 1.5, y = deckY(x);
          M.beam([x + 5, y - 2, zz], [x + 5, y + 14, zz], 5.6, 1.2, c, { side: [1, 0, 0] });
          M.beam([x + 5, y + 4, zz + s * 1.4], [x + 5, y + 8, zz + s * 1.4], 1.8, 1, K.trim, { side: [1, 0, 0], kind: 4 });
          // (the rims proud of the shield's faces: in one plane with them the two flickered)
          M.box(x - 0.6, x + 10.6, y + 13.4, y + 15, zz - 1.9, zz + 1.9, K.shieldRim, 4); M.box(x - 0.6, x + 10.6, y - 3, y - 1.6, zz - 1.9, zz + 1.9, K.shieldRim, 4);
        });
        else if (F.rail === 'round') run(rx0 + 8, rx1, 19, x => M.disc([x, deckY(x) + 6, z(x) + s * 1.4], out3(x), 8.2, (n++ % 2) ? K.shield : K.sailLt, K.shieldRim, K.trim));
        else if (F.rail === 'oval') run(rx0 + 8, rx1, 24, x => M.disc([x, deckY(x) + 10, z(x) + s * 1.6], out3(x), 13, (n++ % 2) ? K.shield : sh(K.shield, -0.25), sh(K.shield, -0.45), K.trim, 0.55));
        else run(rx0 + 8, rx1 - 6, 17, x => { const zz = z(x) + s * 1.4, y = deckY(x); M.beam([x, y - 1, zz], [x, y + 16, zz], 5.5, 0.9, (n++ % 2) ? K.wicker : K.wickerDk, { side: [1, 0, 0], kind: 1 }); M.box(x - 5.6, x + 5.6, y + 14, y + 16.6, zz - 1.1, zz + 1.1, K.shield, 0); });
      }
    });

    // ── On the deck ──
    const roofs = [];
    // the helmsman's awning at the stern: hoops under striped cloth
    if (fam !== 'gallic') {
      const x0 = -0.44 * L, x1 = -0.355 * L, R = Math.min(17, HB(-0.42 * L) * 0.75), y = deckY(-0.4 * L) + 14, n = 9, S = 5;
      keep(x0 - 4, x1 + 4);
      for (let k = 0; k < S; k++) for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI, b = (i + 1) / n * Math.PI, xa = x0 + (x1 - x0) * k / S, xb = x0 + (x1 - x0) * (k + 1) / S, m = (a + b) / 2;
        M.face([[xa, y + Math.sin(a) * R * 0.8, Math.cos(a) * R], [xb, y + Math.sin(a) * R * 0.8, Math.cos(a) * R], [xb, y + Math.sin(b) * R * 0.8, Math.cos(b) * R], [xa, y + Math.sin(b) * R * 0.8, Math.cos(b) * R]], [0, Math.sin(m), Math.cos(m)], rgb(k % 2 ? K.sailLt : K.sailDk), 0);
      }
      [x0, x1].forEach(x => [1, -1].forEach(s => M.box(x - 0.9, x + 0.9, deckY(x), y + 1, s * R - 0.9, s * R + 0.9, K.pole, 0)));
    }
    const tower = (x0, x1, h, gold) => {
      const w = Math.min(HB(x0), HB(x1)) * 0.62, y = Math.max(deckY(x0), deckY(x1)), T = y + h;
      keep(x0 - 5, x1 + 5);
      M.box(x0, x1, y - 4, T, -w, w, sh(K.hull, 0.1));
      M.box(x0 - 1.5, x1 + 1.5, T, T + 3, -w - 1.5, w + 1.5, gold ? G : K.strake, gold ? 4 : 1);
      M.box(x0 - 0.6, x1 + 0.6, y + h * 0.45, y + h * 0.62, -w - 0.6, w + 0.6, gold ? K.lapis : K.hullDk);
      const me = 9;
      for (let x = x0; x < x1 - 4; x += me * 1.6) [1, -1].forEach(s => M.box(x, x + me, T + 3, T + 12, s * w - 1.4, s * w + 1.4, K.hull));
      for (let z = -w; z < w - 4; z += me * 1.6) [x0, x1].forEach(x => M.box(x - 1.4, x + 1.4, T + 3, T + 12, z, z + me, K.hull));
      for (let x = x0 + 10; x <= x1 - 8; x += 13) [-1, 1].forEach(s => roofs.push({ x, y: T + 3, z: s * w * 0.45 }));
    };
    const thrower = x => {                                                   // a bolt-thrower on its stand
      const y = deckY(x);
      keep(x - 16, x + 18);
      [[-8, 6], [-8, -6], [8, 0]].forEach(([a, z]) => M.beam([x + a, y, z], [x, y + 14, 0], 1.2, 1.2, K.hullDk));
      M.beam([x - 17, y + 13, 0], [x + 17, y + 18, 0], 2.2, 2.2, K.hull, { kind: 1 });
      M.box(x + 10, x + 15, y + 11, y + 25, -8, 8, K.hullLt);
      [1, -1].forEach(s => { M.beam([x + 13, y + 18, s * 7], [x + 6, y + 18, s * 20], 1.2, 1.2, K.pole); M.beam([x + 6, y + 18, s * 20], [x - 8, y + 15, 0], 0.4, 0.4, '#d8cca8'); });
      M.beam([x - 6, y + 17.5, 0], [x + 22, y + 21, 0], 0.7, 0.7, '#cfd8df');
    };
    if (missile) {
      if (fam === 'egyptian') { tower(0.2 * L, 0.2 * L + 40, 34, true); tower(-0.28 * L, -0.28 * L + 36, 28, true); }
      else if (fam === 'gallic') { tower(-0.36 * L, -0.36 * L + 46, 26); if (tier >= 2) tower(0.24 * L, 0.24 * L + 42, tier >= 3 ? 34 : 24); }
      else if (fam === 'parthian') tower(0.14 * L, 0.14 * L + 62, tier >= 3 ? 34 : 20);
      else if (fam === 'hellenistic') { thrower(0.27 * L); if (tier >= 3) thrower(-0.26 * L); tower(-0.06 * L, -0.06 * L + 46, 22); }
      else { tower(-0.05 * L, -0.05 * L + 50, 24); if (tier >= 3) thrower(0.28 * L); }
    } else if (fam === 'egyptian') tower(0.22 * L, 0.22 * L + 36, 28, true);
    else if (fam === 'roman') {                                               // the boarding bridge, raised on its post
      const x = 0.3 * L, y = deckY(x), a = [x + 4, y + 8, 0], b = [x + 18, y + 70, 0];
      keep(x - 10, x + 16);
      M.beam([x, y, 0], [x, y + 76, 0], 2, 2, K.hull, { kind: 1 });
      M.beam(a, b, 10, 1.3, sh(K.strake, 0.12), { kind: 1 });
      [1, -1].forEach(s => M.beam([a[0], a[1], s * 10], [b[0], b[1], s * 10], 0.9, 3, K.hullDk));
      M.beam(b, [b[0] + 11, b[1] - 1, 0], 1.4, 1.4, '#9aa0a8', { kind: 4, w1: 0.5, h1: 0.5 });
      M.beam([x, y + 75, 0], b, 0.5, 0.5, '#cdb88a');
    }

    // ── Staffs and flags: the stern's banner, the bow's ──
    const fx = -0.465 * L, fy = deckY(fx) + (F.stern === 'high' ? 62 : 66);
    M.beam([fx, deckY(fx), 0], [fx, fy + 2, 0], 0.9, 0.9, K.pole); M.box(fx - 1.6, fx + 1.6, fy + 2, fy + 6, -1.6, 1.6, G, 4);
    M.flag([fx, fy, 0], 34 + 5 * t0, 17, false);
    if (fam !== 'punic') { const bx2 = 0.425 * L, b2 = deckY(bx2) + 34; M.beam([bx2, deckY(bx2), 0], [bx2, b2 + 2, 0], 0.8, 0.8, K.pole); M.flag([bx2, b2, 0], 19, 9, true); }

    // ── The oak ship's mast, yard and dyed sail: the family's own sail art, a px of it 4.4 ──
    const sail = fam === 'gallic';
    if (sail) {
      const p = 4.4, mx = 12, foot = deckY(mx), top = foot + 178;
      keep(mx - 9, mx + 9);
      M.sweep([[mx, foot, 0, 4, 4], [mx, top, 0, 2.6, 2.6]], K.hullDk, { kind: 1 });
      const R = raster(b => NAVAL.HULLS.gallic.sail(b, K, { missile, tier, dir: 1 })), px = (u, v) => { const o = ((v - R.y0) * R.w + u - R.x0) * 4; return R.d[o + 3] > 127 ? [R.d[o] / 255, R.d[o + 1] / 255, R.d[o + 2] / 255] : null; };
      const yT = top - 12, W2 = 18 * p;
      for (let v = -44; v < -20; v++) for (let u = -14; u < 22; u++) {
        const c = px(u, v);
        if (!c) continue;
        const z = (u - 4) * p, y = yT - (v + 44) * p;
        // (extra: how far across and how far down, for the belly the wind puts in it)
        const P = [[z, y], [z + p, y], [z + p, y - p], [z, y - p]];
        const X = P.map(q => [q[0] / W2, (yT - q[1]) / (24 * p), 0]), q3 = P.map(q => [mx + 5, q[1], q[0]]);
        [0, 1, 2, 0, 2, 3].forEach(i => M.d.push(q3[i][0], q3[i][1], q3[i][2], 1, 0.1, 0, c[0], c[1], c[2], 5, q3[i][2], q3[i][1], X[i][0], X[i][1], 0));
      }
      M.beam([mx + 5, yT + 2, -W2 - 8], [mx + 5, yT + 2, W2 + 8], 2, 2, K.hullDk, { kind: 1 });
      M.beam([mx, top, 0], [0.47 * L, D + sheer(0.47 * L) + 8, 0], 0.5, 0.5, '#a89468'); M.beam([mx, top, 0], [-0.46 * L, D + sheer(-0.46 * L) + 8, 0], 0.5, 0.5, '#a89468');
      [1, -1].forEach(s => [-26, -8].forEach(a => M.beam([mx, top - 14, 0], [mx + a, foot + 12, s * HB(mx + a)], 0.5, 0.5, '#a89468')));
      M.flag([mx, top + 2, 0], 30, 10, false);
    }

    // ── Where the men stand: in ranks either side of the gangway, off whatever stands on the deck ──
    const spots = [];
    for (let x = -0.3 * L, i = 0; x < 0.38 * L; x += 19, i++) {
      if (!free(x)) continue;
      const w = HB(x);
      [0.34, -0.34, 0.74, -0.74].forEach((k, j) => { if (Math.abs(k) > 0.5 && (w < 26 || (i + j) % 2)) return; const jx = (hash(i, j) - 0.5) * 5; spots.push({ x: x + jx, y: deckY(x), z: k * w * 0.9 + (hash(j, i) - 0.5) * 3 }); });
    }
    const m = { ...(bare ? null : pack(M)), L, B, D, HB, deckY, side, spots, roofs, oars, sail, fam, out, gild: G, free };
    by.set(key, m);
    return m;
  }

  // Mast, yard and the people's own sail (its 2D art, a px of it 4.4), for the passage: two meshes, so the sail can be drawn up
  // to its yard and the mast laid down. mast: from its foot; sail: from its yard. x: where on the deck it is stepped.
  const _rigs = new Map();
  function rig(K, type, tier, bare) {
    const m = build(K, type, tier, bare); if (m.sail) return null;
    let R = _rigs.get(m); if (R) return R;
    const x = [14, 44, -62, 74, -96].find(q => m.free(q)) || 14, H = 178; if (bare) { _rigs.set(m, R = { x, y: m.deckY(x), yard: H - 14 }); return R; }
    const A = mesher(), Z = mesher(), p = 4.4;
    const art = raster(b => (NAVAL.HULLS[m.fam] || NAVAL.HULLS.roman).sail(b, K, { missile: type === 'missile', tier, dir: 1 }));
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    const px = (u, v) => { const o = (v * art.w + u) * 4; return art.d[o + 3] > 127 ? [art.d[o] / 255, art.d[o + 1] / 255, art.d[o + 2] / 255] : null; };
    for (let v = 0; v < art.h; v++) for (let u = 0; u < art.w; u++) if (px(u, v)) { u0 = Math.min(u0, u); u1 = Math.max(u1, u + 1); v0 = Math.min(v0, v); v1 = Math.max(v1, v + 1); }
    const mid = (u0 + u1) / 2, W2 = (u1 - u0) / 2 * p, h = (v1 - v0) * p;
    A.sweep([[0, 0, 0, 3.6, 3.6], [0, H, 0, 2.4, 2.4]], K.hullDk, { kind: 1 });
    A.beam([5, H - 12, -W2 - 8], [5, H - 12, W2 + 8], 2, 2, K.hullDk, { kind: 1 });
    // (a strip down of one colour in one piece: down the sail the wind's belly is straight, battle-sea-water.js SHIP)
    for (let u = u0; u < u1; u++) for (let v = v0; v < v1; v++) {
      const c = px(u, v); if (!c) continue;
      let n = 1; for (let e; v + n < v1 && (e = px(u, v + n)) && e[0] === c[0] && e[1] === c[1] && e[2] === c[2];) n++;
      const z = (u - mid) * p, y = -(v - v0) * p, q = [[z, y], [z + p, y], [z + p, y - p * n], [z, y - p * n]];
      v += n - 1;
      [0, 1, 2, 0, 2, 3].forEach(i => Z.d.push(0, q[i][1], q[i][0], 1, 0.1, 0, c[0], c[1], c[2], 5, q[i][0], q[i][1], q[i][0] / W2, -q[i][1] / h, 0));
    }
    R = { x, y: m.deckY(x), yard: H - 14, mast: pack(A), sail: pack(Z) };
    _rigs.set(m, R); return R;
  }

  // A boarding plank, 1 long (stretched to its gap), laid along x.
  let _plank = null;
  function plank() {
    if (_plank) return _plank;
    const M = mesher();
    [-6.2, -2.1, 2.1, 6.2].forEach((z, i) => M.box(0, 1, -1, 1, z - 1.9, z + 1.9, i % 2 ? '#8a6436' : '#9c7442', 0));
    [0.12, 0.5, 0.88].forEach(x => M.box(x - 0.03, x + 0.03, 1, 2, -8.4, 8.4, '#6a4824', 0));
    return (_plank = pack(M));
  }
  II.seaBattle = Object.assign(II.seaBattle || {}, { ships: { build, rig, plank } });
})();

;
// js/battle-sea-coast.js
/* ============================================================================
 * battle-sea-coast.js — the land along a sea battle seen in 2D (docs/features/naval-v3.md), painted once a battle for
 * battle-sea-2d.js, in the ships' art px (about half a metre each). II.seaBattle.coast.
 *
 * A strip as long as the sea: the shallows over its border, the surf, then beaches in the coves and limestone at the headlands,
 * and behind them the land: pasture and scrub on low hills lit from the top left, fields, olive groves, vineyards, woods, a track,
 * a fishing village on the widest beach with its jetty and boats, a watchtower on a headland, now and then a temple.
 * Seen from above and a little to the south, as the ships are: the far shore shows its cliffs' faces, the near one their tops.
 *
 * start({ w, land, shoal, near, season, seed, ramp }) → { at, h, cv, foam, work(ms) }: painted a piece at a time while the fleets come in
 *   (a third of a second in one go); work(ms): goes on for that long, true once it is done and cv and foam are there.
 *   w: the strip's length; land: how far inland past the sea's border; shoal: how far the shallows run inside it; near: the shore at
 *   the picture's foot, else the one at its top; ramp: the shallows' colours (packed, dark to light); at: the row the border is on;
 *   foam: the surf's second line, drawn over it coming and going.
 * ==========================================================================*/
(function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = t => t * t * (3 - 2 * t);
  const pack = h => { const n = parseInt(h.slice(1), 16); return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
  const ramp = l => l.map(pack);
  const C = {
    sand: ramp(['#9a8553', '#b39c66', '#c9b27c', '#dcc997', '#e8dab0']), wet: ramp(['#7d6b45', '#917d52', '#a28d60']),
    rock: ramp(['#514a40', '#6d6454', '#8a7f69', '#a89b80', '#c2b596', '#d9ceb0']),
    wall: ramp(['#a89c86', '#cfc4ac', '#ebe2cd', '#f5efe0']), roof: ramp(['#6f3524', '#8f4a30', '#ab5f3e', '#c47a52']), wood: ramp(['#3d2c1a', '#5a4226', '#7a5c36', '#9a7a4a']),
    marble: ramp(['#948c7c', '#bdb5a2', '#ddd7c6', '#f3eee0']), dirt: ramp(['#7c6844', '#94805a', '#ac9770']), dark: pack('#2a201a'), foam: pack('#eaf4f2'), foam2: pack('#c4dfde'),
  };
  const SEASON = {
    Winter: { grass: ['#434a34', '#525a3f', '#636a4b', '#757a5a', '#888b6a'], leaf: ['#26301f', '#344029', '#445134', '#576341'], crop: ['#5c4a30', '#6f5b3c', '#836d4a'], crop2: ['#4c5636', '#5d6842', '#707a50'] },
    dry: { grass: ['#57552f', '#6b6738', '#807944', '#958c52', '#aa9f63'], leaf: ['#2a3a1f', '#3a4b28', '#4d5e33', '#667541'], crop: ['#a0843c', '#b99a4a', '#d0b25e'], crop2: ['#5f6a34', '#73803f', '#8a954f'] },
    green: { grass: ['#394f2d', '#476037', '#587343', '#6c8751', '#829a62'], leaf: ['#22371d', '#2f4a27', '#406033', '#577a43'], crop: ['#6f8a3c', '#849f49', '#9bb35a'], crop2: ['#6a5536', '#7e6743', '#927a52'] },
  };

  function* paint(o) {
    const W = o.w, H = o.land + o.shoal, near = !!o.near, at = near ? o.shoal : o.land, px = new Uint32Array(W * H), fm = new Uint32Array(W * H), s = (o.seed % 9973) + (near ? 4001 : 0);
    const BAYER = new Uint8Array(16); for (let i = 0; i < 16; i++) for (let t = 1; t <= 16; t++) if (!II.battleFortArt.kit.dith(i & 3, i >> 2, t / 16)) BAYER[i] = t;      // (the art kit's dither, as a table)
    const dith = (x, y, t) => t * 16 > BAYER[((y & 3) << 2) | (x & 3)] + 0.5;
    const P = {}, Z = SEASON[o.season === 'Winter' ? 'Winter' : o.season === 'Summer' || o.season === 'Autumn' ? 'dry' : 'green']; Object.keys(Z).forEach(k => { P[k] = ramp(Z[k]); });
    const h = (x, y, q) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul((q | 0) + s, 2147483647 ^ 0x5bd1e995); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y, cw, ch, q) => { const gx = x / cw, gy = y / ch, ix = Math.floor(gx), iy = Math.floor(gy), fx = smooth(gx - ix), fy = smooth(gy - iy), a = h(ix, iy, q), b = h(ix + 1, iy, q), c = h(ix, iy + 1, q), d = h(ix + 1, iy + 1, q), t = a + (b - a) * fx; return t + (c + (d - c) * fx - t) * fy; };
    // the same noise along a whole row at once (a cell's corners looked up once, not at every px): rows(cw, ch, q)(y)[x + PAD]
    const PAD = 6;
    const rows = (cw, ch, q) => {
      const n = W + 2 * PAD, I = new Int16Array(n), F = new Float32Array(n), out = new Float32Array(n), m = Math.ceil(n / cw) + 3, i0 = Math.floor(-PAD / cw); let L = [], at_ = null;
      for (let x = 0; x < n; x++) { const g = (x - PAD) / cw, i = Math.floor(g); I[x] = i - i0; F[x] = smooth(g - i); }
      const lat = j => { const a = new Float32Array(m); for (let i = 0; i < m; i++) a[i] = h(i + i0, j, q); return a; };
      return y => { const g = y / ch, j = Math.floor(g), f = smooth(g - j); if (at_ !== j) { L = [lat(j), lat(j + 1)]; at_ = j; } const A = L[0], B = L[1]; for (let x = 0; x < n; x++) { const i = I[x], u = F[x], a = A[i] + (A[i + 1] - A[i]) * u, b = B[i] + (B[i + 1] - B[i]) * u; out[x] = a + (b - a) * f; } return out; };
    };
    const tone = (r, v, x, y) => { let i = Math.floor(v); if ((v - i) * 16 > BAYER[((y & 3) << 2) | (x & 3)] + 0.5) i++; return r[i < 0 ? 0 : i >= r.length ? r.length - 1 : i]; };
    const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = c; };
    const shade = (x, y, k) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x, c = px[i], a = c >>> 24; if (a) px[i] = ((a << 24) | (((c >>> 16) & 255) * k << 16) | (((c >>> 8) & 255) * k << 8) | ((c & 255) * k)) >>> 0; };
    const rnd = (() => { let a = s * 7919 + 17; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();

    // ── The shore: how far past the border it runs; a beach where it bends in, cliffs where it stands out ──
    const off = new Float32Array(W), sandy = new Float32Array(W), cliff = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      const bay = smooth(clamp((vn(x, 1, 300, 1, 1) - 0.2) / 0.6, 0, 1));
      off[x] = 16 + bay * 50 + (vn(x, 2, 46, 1, 2) - 0.5) * 15 + (vn(x, 3, 13, 1, 3) - 0.5) * 6 + (vn(x, 4, 4, 1, 4) - 0.5) * 2.4;
      const b = smooth(clamp((bay - 0.3) / 0.3, 0, 1)); sandy[x] = b * (13 + vn(x, 5, 60, 1, 5) * 11); cliff[x] = (1 - b) * (near ? 5 : 11 + vn(x, 6, 34, 1, 6) * 13);
    }
    const inland = (x, y) => (near ? y - at - off[x] : at - off[x] - y), rowAt = (x, d) => (near ? at + off[clamp(Math.round(x), 0, W - 1)] + d : at - off[clamp(Math.round(x), 0, W - 1)] - d);
    yield;
    const HW = W + 2 * PAD, hills = new Float32Array(HW * (H + 8));                   // the land's rise, from four rows above the picture to four below
    { const a = rows(150, 70, 10), b = rows(56, 28, 11); for (let y = 0; y < H + 8; y++) { if (y % 30 === 29) yield; const p = a(y - 4), q = b(y - 4), o0 = y * HW; for (let x = 0; x < HW; x++) hills[o0 + x] = p[x] * 0.65 + q[x] * 0.35; } }

    // ── The ground ──
    yield;
    const R = [rows(18, 8, 12), rows(26, 12, 21), rows(34, 15, 22), rows(5, 3, 23)];
    for (let y = 0; y < H; y++) { if (y % 2) yield; const [bed, wild, patch, fine] = R.map(f => f(y)), up = y * HW + PAD - 5, dn = (y + 8) * HW + PAD + 5; for (let x = 0; x < W; x++) {
      const d = near ? y - at - off[x] : at - off[x] - y, i = y * W + x;
      if (d < 0) {
        // the sea shallowing over its border; weed and stones under it
        const t = -d / (off[x] + o.shoal * 0.8), g = bed[x + PAD]; if (t >= 1 || !dith(x, y, clamp((1 - t) * 1.7, 0, 1))) continue;
        px[i] = tone(o.ramp, (1 - t) * 5.8 + (g - 0.5) * 2.2 - (cliff[x] > 4 && vn(x, y, 7, 4, 13) > 0.72 ? 1.6 : 0), x, y);
        if (d > -1.6) px[i] = C.foam; else if (d > -9 && d < -4 && vn(x, y * 2.2, 15, 5, 14) > 0.56) fm[i] = d > -6.4 ? C.foam : C.foam2;
        continue;
      }
      if (d < cliff[x]) {
        // limestone: strata across its face, cracks down it, the lip lit
        const u = d / cliff[x], e = near ? 0 : (cliff[Math.min(W - 1, x + 3)] + off[Math.min(W - 1, x + 3)] - cliff[Math.max(0, x - 3)] - off[Math.max(0, x - 3)]) * 0.1;
        let v = 2.5 + e + (vn(x, y, 7, 4, 16) - 0.5) * 2.4 + (u > 0.82 ? 1.5 : 0) - (d < 2 ? 1.4 : 0); if ((y + Math.floor(vn(x, 0, 24, 1, 17) * 7)) % 5 === 0) v -= 1; if (h(x >> 1, 0, 18) < 0.09) v -= 1.3;
        px[i] = tone(C.rock, v, x, y); continue;
      }
      const n = h(x, y, 15);
      if (d < sandy[x]) { px[i] = d < 3.5 ? tone(C.wet, 0.6 + d * 0.5, x, y) : tone(C.sand, 1.4 + d / sandy[x] * 1.3 + (vn(x, y, 14, 6, 19) - 0.5) * 1.5 + (n - 0.5) * 0.7, x, y); if (d > 6 && d < 8 && h(x >> 1, y, 20) < 0.22) px[i] = C.wet[0]; continue; }
      // pasture over low hills, their slopes to the light brighter; bare and stony here and there
      const lit = (hills[dn + x] - hills[up + x]) * -13, rough = wild[x + PAD], past = d - Math.max(cliff[x], sandy[x]);
      if (rough > 0.8 && dith(x, y, (rough - 0.8) * 5)) { px[i] = tone(C.dirt, 1.2 + lit + (n - 0.5), x, y); continue; }
      px[i] = past < 3 && sandy[x] > 2 && dith(x, y, 0.6 - past * 0.15) ? tone(C.sand, 1.5, x, y) : tone(P.grass, 1.9 + lit + (patch[x + PAD] - 0.5) * 2 + (fine[x + PAD] - 0.5) * 0.9 + (n > 0.94 ? 0.9 : n < 0.05 ? -0.9 : 0), x, y);
    } }

    // ── What stands on it ──
    const stand = [], taken = [];                                                    // [foot's row, draw]; boxes no tree grows in
    const free = (x, y, m) => !taken.some(t => x > t[0] - m && x < t[2] + m && y > t[1] - m && y < t[3] + m), room = x => Math.max(cliff[clamp(x | 0, 0, W - 1)], sandy[clamp(x | 0, 0, W - 1)]);
    const shadow = (x, y, rx, ry) => { for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) if ((i / (rx + 0.3)) ** 2 + (j / (ry + 0.3)) ** 2 <= 1) shade(x + i, y + j, 0.72); };
    const crown = (cx, cy, rx, ry, r, q) => { for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) { const e = (i / (rx + 0.35)) ** 2 + (j / (ry + 0.35)) ** 2; if (e > 1 || (e > 0.72 && h(cx + i, cy + j, q) < 0.3)) continue; put(cx + i, cy + j, tone(r, 1.5 - i / rx * 0.8 - j / ry * 1.1 + (h(cx + i, cy + j, q + 1) - 0.5) * 1.1, cx + i, cy + j)); } };
    const tree = (x, y, k) => stand.push([y, () => {
      const r = 4 + (h(x, y, 30) * 4 | 0);
      if (k === 'cypress') { const t = 13 + (h(x, y, 31) * 7 | 0); shadow(x + 3, y, 4, 1); for (let j = 0; j < t; j++) { const w = j > t - 3 ? 0 : j > t * 0.65 || j < 2 ? 1 : 2; for (let i = -w; i <= w; i++) put(x + i, y - j, P.leaf[clamp((i < 0 ? 2 : i === 0 ? 1 : 0) - (h(i, j, x) < 0.25 ? 1 : 0), 0, 3)]); } return; }
      if (k === 'pine') { shadow(x + 4, y + 1, r + 1, 2); for (let j = 0; j < 8; j++) put(x + (j > 4 ? 1 : 0), y - j, C.wood[j & 1]); crown(x + 1, y - 10, r + 3, 3, P.leaf, 33); return; }
      if (k === 'olive') { shadow(x + 2, y, 4, 1); put(x, y, C.wood[0]); put(x, y - 1, C.wood[1]); crown(x, y - 4, 3, 3, [P.leaf[1], P.leaf[2], P.leaf[3], P.grass[4]], 35); return; }
      shadow(x + 3, y + 1, r + 1, 2); put(x, y, C.wood[0]); put(x, y - 1, C.wood[1]); put(x + 1, y - 1, C.wood[0]); crown(x, y - 1 - r, r, r - 1, P.leaf, 37);
    }]);
    // a house, its gable to the side: the roof's two slopes, the long wall under it
    const house = (x, y, w, hh, q) => { taken.push([x - 2, y - hh - 8, x + w + 2, y + 2]); stand.push([y, () => {
      for (let i = 0; i < 5; i++) for (let j = 0; j < hh + 2; j++) shade(x + w + i, y - j + (i >> 1), 0.74);
      for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) put(x + i, y - j, C.wall[j === 0 ? 0 : i === w - 1 ? 1 : h(i, j, q) < 0.14 ? 1 : 2 + (i < 2 ? 1 : 0)]);
      const dx = 2 + (h(q, 1, 40) * (w - 6) | 0); for (let j = 0; j < 4; j++) { put(x + dx, y - j, C.dark); put(x + dx + 1, y - j, C.dark); } if (w > 11) { const e = dx > w / 2 ? 3 : w - 4; put(x + e, y - 3, C.dark); put(x + e, y - 4, C.dark); }
      for (let j = 0; j < 8; j++) for (let i = -1; i <= w; i++) put(x + i, y - hh - j, C.roof[clamp((j === 0 ? 0 : j === 4 ? 3 : j > 4 ? 1 : 2) - ((i + (j & 1)) % 3 === 0 ? 1 : 0), 0, 3)]);
    }]); };
    const tower = (x, y) => { taken.push([x - 8, y - 30, x + 10, y + 3]); stand.push([y, () => {
      shadow(x + 6, y, 9, 2);
      for (let j = 0; j < 25; j++) { const w = j > 21 ? 6 : 5 - (j > 12 ? 1 : 0); for (let i = -w; i <= w; i++) { if (j === 24 && (i + 6) % 3 === 2) continue; put(x + i, y - j, tone(C.rock, 3.4 - i * 0.32 + (h(i >> 1, j >> 1, x) - 0.5) * 0.9 - (j === 21 ? 1.4 : 0), x + i, y - j)); } }
      for (let j = 0; j < 4; j++) { put(x, y - j, C.dark); put(x + 1, y - j, C.dark); } put(x, y - 11, C.dark); put(x, y - 12, C.dark); put(x, y - 18, C.dark);
    }]); };
    const temple = (x, y) => { taken.push([x - 19, y - 28, x + 19, y + 4]); stand.push([y, () => {
      shadow(x + 5, y + 1, 19, 3);
      for (let j = 0; j < 3; j++) for (let i = -16 + j; i <= 16 - j; i++) put(x + i, y - j, C.marble[j === 2 ? 3 : 1]);
      for (let j = 3; j < 13; j++) for (let i = -13; i <= 13; i++) { const c = (i + 13) % 5; put(x + i, y - j, c < 2 ? C.marble[c ? 1 : 3] : C.dark); }
      for (let i = -14; i <= 14; i++) { put(x + i, y - 13, C.marble[2]); put(x + i, y - 14, C.marble[1]); }
      for (let j = 0; j < 7; j++) for (let i = -15 + j * 2; i <= 15 - j * 2; i++) put(x + i, y - 15 - j, j < 5 && Math.abs(i) < 12 - j * 2 ? C.marble[1] : C.marble[3]);
      for (let j = 0; j < 6; j++) for (let i = -15 + j * 2; i <= 15; i++) if (i > 15 - (j + 1) * 2 || j > 6) put(x + i, y - 15 - j, C.roof[1]);
    }]); };
    const boat = (x, y, q) => stand.push([y, () => { const c = ramp([['#3b4d63', '#5b7591'], ['#7a3527', '#a5503a'], ['#4d3a24', '#7a5c36']][q % 3]); shadow(x + 1, y + 1, 8, 1); for (let i = -7; i <= 7; i++) { const e = Math.abs(i) > 5 ? 1 : 0; put(x + i, y - 3 - e, C.wood[3]); if (Math.abs(i) < 6) put(x + i, y - 2, i % 4 === 0 ? C.wood[2] : C.wood[0]); if (!e) { put(x + i, y - 1, c[1]); if (Math.abs(i) < 5) put(x + i, y, c[0]); } else if (Math.abs(i) < 7) put(x + i, y - 2, c[1]); } }]);

    yield;
    // the village, on the widest beach clear of the strip's ends
    let vx = W / 2 | 0, best = -1;
    for (let x = 320; x < W - 320; x += 10) { const v = sandy[x - 40] + sandy[x] * 2 + sandy[x + 40] - Math.abs(x - W * (near ? 0.3 : 0.56)) * 0.012; if (v > best) { best = v; vx = x; } }
    const track = [];                                                               // its track, along behind the shore and away inland
    for (let x = 0; x < W; x += 1) { const u = Math.abs(x - vx), d = room(x) + 20 + 26 * smooth(clamp(u / 260, 0, 1)) + (vn(x, 7, 170, 1, 24) - 0.5) * 42 * clamp(u / 200, 0, 1); track[x] = rowAt(x, Math.max(room(x) + 9, d)); }
    for (let k = 0; k < 4; k++) for (let x = 3; x < W - 3; x++) track[x] = (track[x - 3] + track[x] * 2 + track[x + 3]) / 4;
    track.forEach((y, x) => { for (let j = -1; j <= 1; j++) if (inland(x, Math.round(y) + j) > room(x) + 2 && h(x, j, 25) < 0.9) put(x, y + j, tone(C.dirt, 1.3 + (j < 0 ? 0.7 : -0.2), x, Math.round(y) + j)); });
    const offTrack = (x, y, m) => Math.abs(y - track[clamp(x | 0, 0, W - 1)]) > m;
    {
      const homes = []; for (let i = 0, t = 0; homes.length < 11 && t < 260; t++) {
        const x = vx - 105 + rnd() * 200 | 0, w = 12 + (rnd() * 6 | 0), hh = 6 + (rnd() * 2 | 0), y = Math.round(rowAt(x + w / 2, room(x) + (near ? 24 : 7) + rnd() * 62));
        if (!free(x + w / 2, y - 6, 0) || taken.some(q => x - 3 < q[2] && x + w + 3 > q[0] && y - hh - 9 < q[3] && y + 3 > q[1])) continue;
        if (track[x + (w >> 1)] > y - hh - 9 && track[x + (w >> 1)] < y + 3) continue;
        homes.push([x, y]); house(x, y, w, hh, i++);
      }
      const jx = vx - 24, y0 = Math.round(rowAt(jx, 4)), len = off[jx] * 0.55 + 14, dir = near ? -1 : 1;      // the jetty
      for (let j = 0; j < len; j++) for (let i = 0; i < 5; i++) { put(jx + i, y0 + j * dir, j % 3 === 0 ? C.wood[1] : C.wood[i === 4 ? 1 : i === 0 ? 3 : 2]); if (i === 4 && j % 7 === 3) { put(jx - 1, y0 + j * dir, C.wood[0]); put(jx + 5, y0 + j * dir, C.wood[0]); } }
      [12, 36, 58, -52, -74].forEach((dx, i) => { const x = vx + dx; if (sandy[x] > 9) boat(x, Math.round(rowAt(x, near ? 7 : 5)), i + s); }); boat(jx + 14, Math.round(y0 + len * 0.7 * dir), 1 + s);
      homes.slice(0, 5).forEach(([x, y]) => { if (free(x - 6, y + 1, 0)) tree(x - 6, y + 1, 'cypress'); });
    }
    // a watchtower on the headland that stands out most, a temple on another
    const heads = []; for (let x = 120; x < W - 120; x += 12) if (cliff[x] > 8 || (near && cliff[x] > 3)) heads.push(x);
    heads.sort((a, b) => off[a] - off[b]); const hx = heads.find(x => Math.abs(x - vx) > 200); if (hx) tower(hx, Math.round(rowAt(hx, room(hx) + (near ? 30 : 6))));
    const tx = heads.find(x => Math.abs(x - vx) > 260 && Math.abs(x - hx) > 420); if (tx && rnd() < 0.75) temple(tx, Math.round(rowAt(tx, room(tx) + (near ? 60 : 22))));

    // fields: corn or plough in rows, vines, olives; a hedge round each
    for (let n = 0, t = 0; n < W / 190 && t < 500; t++) {
      const w = 54 + rnd() * 62 | 0, hh = 26 + rnd() * 24 | 0, x = rnd() * (W - w) | 0, y = Math.round(rowAt(x + w / 2, room(x + (w >> 1)) + 26 + hh / 2 + rnd() * (o.land - 120))), lean = (rnd() - 0.5) * 0.5, kind = rnd(), y0 = y - (hh >> 1);
      if (y0 < 6 || y0 + hh > H - 4 || taken.some(q => x - 10 < q[2] && x + w + 10 > q[0] && y0 - 7 < q[3] && y0 + hh + 7 > q[1])) continue;
      if ([0, 0.25, 0.5, 0.75, 1].some(u => { const X = x + w * u | 0, T = track[clamp(X, 0, W - 1)]; return (T > y0 - 6 && T < y0 + hh + 6) || inland(clamp(X, 0, W - 1), near ? y0 : y0 + hh) < room(X) + 8; })) continue;
      n++; taken.push([x - 4, y0 - 2, x + w + 4, y0 + hh + 2]);
      const X0 = j => Math.round(x + (j - hh / 2) * lean);
      if (kind < 0.62) { const r = kind < 0.4 ? P.crop : P.crop2; for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) put(X0(j) + i, y0 + j, tone(r, (kind < 0.2 ? (i + (j >> 2)) % 4 === 0 : j % 3 === 0) ? 0.2 : 1.4 + (vn(i, j, 16, 7, n) - 0.5) * 1.3, i, j)); }
      else if (kind < 0.82) for (let j = 2; j < hh; j += 5) for (let i = 1; i < w; i++) { if (h(i >> 1, j, n) < 0.16) continue; put(X0(j) + i, y0 + j, P.leaf[0]); put(X0(j) + i, y0 + j - 1, P.leaf[h(i, j, n + 1) < 0.5 ? 2 : 3]); shade(X0(j) + i + 1, y0 + j + 1, 0.78); }
      else for (let j = 5; j < hh; j += 8) for (let i = 5; i < w; i += 11) tree(X0(j) + i + (h(i, j, 41) * 3 | 0), y0 + j, 'olive');
      if (kind < 0.82) for (let j = 0; j <= hh; j += 1) [0, w].forEach(i => { if (h(i, j, n + 5) < 0.62) { put(X0(j) + i, y0 + j, P.leaf[1]); put(X0(j) + i - 1, y0 + j, P.leaf[2]); } });
      if (kind < 0.82) for (let i = 0; i < w; i++) [0, hh].forEach(j => { if (h(i, j, n + 6) < 0.7) { put(X0(j) + i, y0 + j, P.leaf[0]); put(X0(j) + i, y0 + j - 1, P.leaf[2]); } });
    }
    yield;
    // a few farms by the track
    for (let n = 0, t = 0; n < 4 && t < 120; t++) { const x = 60 + rnd() * (W - 120) | 0, y = Math.round(track[x] - (near ? -18 : 5)); if (Math.abs(x - vx) < 220 || !free(x + 8, y - 6, 12) || y < 30 || y > H - 6 || inland(x, y) < room(x) + 6) continue; n++; house(x, y, 15, 7, 50 + n); if (free(x + 24, y, 1)) tree(x + 24, y + 1, 'cypress'); if (free(x - 9, y, 1)) tree(x - 9, y + 2, 'oak'); }
    // woods where the ground is wild, a tree here and there elsewhere; boulders at the cliffs' feet
    for (let y = 8; y < H + 12; y += 7) for (let x = 4; x < W; x += 9) {
      const X = x + h(x, y, 50) * 8 | 0, Y = y + h(x, y, 51) * 6 | 0; if (X >= W) continue; const d = inland(X, Y) - room(X); if (d < (near ? 14 : 5)) continue;
      const w = vn(X, Y, 120, 52, 52) + (vn(X, Y, 30, 16, 53) - 0.5) * 0.3, r = h(x, y, 54);
      if (!(w > 0.6 ? r < 0.85 : w > 0.5 ? r < 0.22 : r < 0.045) || !free(X, Y, 3) || !offTrack(X, Y, 5)) continue;
      tree(X, Y, d < 40 && r < 0.4 ? 'pine' : h(x, y, 55) < 0.12 ? 'cypress' : h(x, y, 55) < 0.3 ? 'pine' : 'oak');
    }
    for (let x = 6; x < W; x += 5) { if (cliff[x] < 4 || h(x, 0, 56) > 0.4) continue; const y = Math.round(rowAt(x, -2 - h(x, 1, 56) * 11)), r = 1 + (h(x, 2, 56) * 3 | 0); for (let j = -r; j <= 0; j++) for (let i = -r - 1; i <= r + 1; i++) if (Math.abs(i) <= r + 1 + j * 0.6) put(x + i, y + j, tone(C.rock, 2.4 - i * 0.5 - j * 0.7, x + i, y + j)); for (let i = -r - 2; i <= r + 2; i++) put(x + i, y + 1, C.foam2); }
    yield;
    stand.sort((a, b) => a[0] - b[0]); for (let i = 0; i < stand.length; i++) { if (i % 30 === 29) yield; stand[i][1](); }

    const cvOf = p => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.buffer), W, H), 0, 0); return c; };
    yield;
    const cv = cvOf(px); yield;
    return { cv, foam: cvOf(fm) };
  }
  function start(o) {
    let g = paint(o); const s = { at: o.near ? o.shoal : o.land, h: o.land + o.shoal, cv: null, foam: null };
    s.work = ms => { const t = performance.now(); while (g) { const r = g.next(); if (r.done) { Object.assign(s, r.value); g = null; } else if (performance.now() - t > ms) return false; } return true; };
    return s;
  }

  II.seaBattle = Object.assign(II.seaBattle || {}, { coast: { start, SEASON } });
})();

;
// js/battle-sea-land.js
/* ============================================================================
 * battle-sea-land.js — the land along a sea battle in 3D (docs/features/naval-v3.md): the 2D one's country
 * (battle-sea-coast.js, its colours), raised. II.seaBattle.land.
 *
 * Off the battle's border on the far side of a coast, on both sides of a strait, running on past the sea's ends and back to
 * mountains in the haze: the shallows and the surf, beaches in the coves, limestone cliffs between them, pasture over rolling
 * ground, fields, woods, a track behind the shore, a fishing village with its jetty and boats on the widest beach, a watchtower
 * and a temple on headlands. A mesh laid in rows along the shore, close by the water and wider inland, painted as the sea is, in
 * whole dithered pixels of the world; what is built stands in the same mesh; the trees are the field battle's (siege-town.js).
 * Only to see: the rules' sea ends at its border.
 * ahead(so): the shape begun before its battle, in small steps; build(X, so): X.land ({ at(x, z) its height }) or null.
 * draw(X, use, VP), solid(X, u, VP) its shape alone, trees(X, VP): what lies in the view VP; called by battle-sea-water.js, which sets what
 * every sea program shares. SRC: the program; damp: GLSL, the swell dying away between the border and the shore.
 * ==========================================================================*/
(function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const DAMP = `uniform vec3 uShore; float damp(vec2 p) { return 1.0 - 0.9 * max(uShore.y * smoothstep(0.0, 230.0, -p.y), uShore.z * smoothstep(0.0, 230.0, p.y - uShore.x)); }`;
  // What it is made of, in aK: 0 the land; 1 stone, 2 plaster, 3 tiles, 4 wood, 5 marble, 6 dark (a door), 7 a boat's paint, 8 a rock.
  // dry: the painter of what is never under water. It leaves no px out (discard), so the card can pass over all that a nearer hill hides
  // before working it out; the shallows' own, which does, paints them alone.
  const SRC = (HEAD, FHEAD, LIB, FLIB, dry) => [HEAD + `in vec3 aP, aN; in vec4 aS; in float aK; uniform mat4 uVP; out vec3 vW, vN; out vec4 vS; flat out int vK;` + LIB + DAMP + `
void main() { vec3 p = aP; if (aK < 0.5 && aS.x < 0.0) p.y = swellAt(p.xz) * calmOut(p.xz) * damp(p.xz) + 1.4; vW = p; vN = aN; vS = aS; vK = int(aK + 0.5); gl_Position = uVP * vec4(p, 1.0); if (aK < 0.5 && aS.x < 1.0) gl_Position.z -= 0.0012 * gl_Position.w; }`,
  FHEAD + `in vec3 vW, vN; in vec4 vS; flat in int vK; out vec4 o; uniform vec3 uG[5], uLeaf[4], uCrop[6], uSea[5]; uniform float uHzTop;` + LIB + FLIB + `
vec3 tone(vec3 a, vec3 b, vec3 c, float v, vec2 q) { float f = clamp(v, 0.0, 1.999); int i = int(f); if (bayer(q) < fract(f)) i++; return i == 0 ? a : i == 1 ? b : c; }
vec3 grass(float v, vec2 q) { v = clamp(v, 0.0, 3.999); int i = int(v); if (bayer(q) < fract(v)) i++; return uG[i]; }
vec3 leaf(float v, vec2 q) { v = clamp(v, 0.0, 2.999); int i = int(v); if (bayer(q) < fract(v)) i++; return uLeaf[i]; }
void main() {
  vec3 N = normalize(vN), c; float D = distance(vW, uEye);
  bool rock = vK == 0 && vS.x >= 0.0 && vS.x - vS.y < 420.0 && (N.y < 0.8 || (vS.y < 12.0 && vS.x < 34.0));      // (a cliff's face: its pixels stand up it)
  vec2 uv = rock ? vW.xy : vK == 0 ? vW.xz : abs(N.y) > 0.75 ? vW.xz : abs(N.x) > abs(N.z) ? vW.zy : vW.xy;
  float fw = max(fwidth(uv.x), fwidth(uv.y)), L = exp2(max(0.0, floor(log2(max(fw * 0.75, 1e-4)) + 0.5))); if (vK == 0) L = max(L, 2.0);
  vec2 cell = floor(uv / L), p = (cell + 0.5) * L; float n = h2(ivec2(cell), 15) - 0.5, d = vS.x;
` + (dry ? '' : `  if (vK == 0 && d < 0.0) {
    // the sea shallowing, its surf running up the shore and back, a second line of it coming in behind
    float t = -d / vS.y, g = vn(p / vec2(130.0, 60.0), 12), wash = -16.0 - 13.0 * sin(uT * 0.9 + vn(vec2(p.x / 260.0, 1.0), 14) * 9.0);
    float run = fract(uT * 0.055 + vn(vec2(p.x / 900.0, 3.0), 18) * 2.0), at = -190.0 * (1.0 - run), ragged = (vn(p / 14.0, 16) - 0.5) * 26.0;
    if (d > wash + ragged * 0.5) { if (n > 0.28) discard; c = vec3(0.92, 0.96, 0.95); }
    else if (abs(d - at + ragged) < 5.0 + 5.0 * run && vn(vec2(p.x / 120.0, floor(uT * 0.055) * 7.0), 17) > 0.45 - run * 0.2) c = vec3(0.86, 0.93, 0.93);
    else { if (bayer(cell) > (1.0 - t) * 7.0) discard; float v = clamp((1.0 - t) * 4.3 - 0.2 + (g - 0.5) * 1.8 * (1.0 - t * 0.6), 0.0, 3.999); int i = int(v); if (bayer(cell + 1.0) < fract(v)) i++; c = uSea[i]; }
    o = vec4(mix(c * uLight, uHaze, hazeAt(D)), 1.0); return;
  }
`) + `  float lit = clamp(dot(N, uSun) * 0.62 + 0.42 + N.y * 0.1, 0.0, 1.0), st = lit * 5.0; st = floor(st) + (bayer(cell) < fract(st) ? 1.0 : 0.0);
  if (vK == 0) {
    float beach = vS.y, wood = vS.z, past = d - beach, far = smoothstep(2600.0, 4200.0, d);
    if (rock) {
      // limestone: its beds across the face, cracks down it, its lip lit
      float bed = floor((p.y + vn(vec2(p.x / 190.0, 2.0), 17) * 60.0) / 13.0), v = 1.0 + (vn(p / vec2(70.0, 46.0), 16) - 0.5) * 2.0 + (vn(p / vec2(17.0, 13.0), 25) - 0.5) * 1.1 + (h2(ivec2(int(bed), 3), 19) - 0.5) * 0.8; if (L < 5.0 && h2(ivec2(int(floor((p.x + p.y * 0.2) / 6.0)), int(floor(p.y / 50.0))), 18) < 0.05) v -= 0.8;
      c = tone(vec3(0.40, 0.37, 0.31), vec3(0.62, 0.57, 0.46), vec3(0.83, 0.78, 0.65), v, cell);
    } else if (past < 0.0) {
      float v = 0.8 + d / max(beach, 1.0) * 0.8 + (vn(p / vec2(90.0, 40.0), 19) - 0.5) * 1.2 + n * 0.5;
      c = d < 26.0 + 10.0 * sin(uT * 0.9 + vn(vec2(p.x / 260.0, 1.0), 14) * 9.0) ? vec3(0.53, 0.46, 0.31) : tone(vec3(0.66, 0.57, 0.36), vec3(0.79, 0.70, 0.48), vec3(0.88, 0.81, 0.62), v, cell);
    } else {
      float a = vn(p / 210.0, 22), b = vn(p / 32.0, 23), big = vn(p / 1500.0, 24), v = 1.2 + (a - 0.5) * 1.9 * (1.0 - far * 0.4) + (b - 0.5) * 1.1 * (1.0 - far) + (big - 0.5) * 1.4;
      c = grass(v, cell);
      if (vn(p / 170.0, 21) > 0.8) c = mix(c, vec3(0.56, 0.48, 0.32), 0.7);
      // fields on gentle ground, each ploughed, sown or in stubble its own way, a hedge round it
      vec2 q = vec2(p.x + p.y * 0.18, p.y - p.x * 0.11) / vec2(620.0, 430.0); ivec2 id = ivec2(floor(q)); vec2 e = fract(q); float f = h2(id, 31);
      if (f < 0.26 && past > 260.0 && d < 15000.0 && wood < 0.12 && N.y > 0.975) {
        vec2 ed = min(e, 1.0 - e) * vec2(620.0, 430.0); float m = min(ed.x, ed.y) - 40.0 * h2(id, 33); int k = h2(id, 32) < 0.5 ? 0 : 3;
        if (m > 0.0 && m < 9.0) c = leaf(0.6 + b * 1.6, cell); else if (m > 0.0) { float r = mod(h2(id, 34) < 0.5 ? p.x : p.y, 16.0); c = uCrop[k + (r < 5.0 && fw < 6.0 ? 0 : (a + n * 0.4) > 0.5 ? 2 : 1)]; }
      }
      // the woods: their floor dark under the trees near by, their crowns seen from afar
      if (wood > 0.04) { float w = wood + (b - 0.5) * 0.3; if (w > 0.34) c = far > 0.5 || bayer(cell) < far * 2.0 ? leaf(0.5 + (vn(p / 70.0, 26) - 0.3) * 3.4 + n * 0.8, cell) : leaf(0.2 + b * 1.1, cell); }
      if (abs(d - vS.w) < 11.0 + n * 5.0) c = tone(vec3(0.49, 0.41, 0.27), vec3(0.58, 0.50, 0.35), vec3(0.68, 0.60, 0.44), 0.8 + (b - 0.5) * 2.0, cell);
    }
  } else if (vK == 1) { float row = floor(p.y / 9.0), v = 0.9 + (h2(ivec2(int(floor((p.x + mod(row, 2.0) * 9.0) / 18.0)), int(row)), 5) - 0.5) * 1.6; c = tone(vec3(0.45, 0.41, 0.35), vec3(0.64, 0.59, 0.48), vec3(0.80, 0.75, 0.63), v, cell); if (L < 3.0 && mod(p.y, 9.0) < 1.5) c *= 0.8; }
  else if (vK == 8) c = tone(vec3(0.40, 0.37, 0.31), vec3(0.62, 0.57, 0.46), vec3(0.80, 0.75, 0.62), 0.9 + (vn(p / 15.0, 16) - 0.5) * 2.4, cell);
  else if (vK == 2) c = tone(vec3(0.77, 0.71, 0.59), vec3(0.90, 0.86, 0.76), vec3(0.96, 0.93, 0.86), 1.1 + (vn(p / 19.0, 6) - 0.5) * 2.0, cell);
  else if (vK == 3) { c = tone(vec3(0.45, 0.21, 0.14), vec3(0.64, 0.33, 0.21), vec3(0.77, 0.46, 0.31), 1.0 + (vn(p / 13.0, 7) - 0.5) * 2.2, cell); if (L < 3.0 && mod(p.x, 8.0) < 2.0) c *= 0.8; }
  else if (vK == 4) { c = tone(vec3(0.27, 0.19, 0.11), vec3(0.40, 0.29, 0.17), vec3(0.53, 0.40, 0.24), 1.0 + (h2(ivec2(int(floor(p.x / 7.0)), int(floor(p.y / 60.0))), 8) - 0.5) * 2.0, cell); }
  else if (vK == 5) c = tone(vec3(0.70, 0.66, 0.57), vec3(0.87, 0.84, 0.77), vec3(0.96, 0.94, 0.88), 1.3 + (vn(p / 23.0, 9) - 0.5) * 1.6, cell);
  else if (vK == 6) c = vec3(0.14, 0.10, 0.08);
  else c = vS.xyz * (mod(p.y, 8.0) < 1.5 && L < 3.0 ? 0.8 : 1.0);
  c *= 0.52 + 0.62 * st / 5.0;
  o = vec4(mix(c * uLight, uHaze, min(uHzTop, hazeAt(D))), 1.0);
}`];
  // (what of it lies in a view: battle-rts-3d-cull.js. Runs of 48 triangles, a stretch of a row of the ground or a piece of a house)
  const CULL = II.rts.cull3d, RUN = 144;
  const ATTR = [['aP', 3, 0], ['aN', 3, 3], ['aS', 4, 6], ['aK', 1, 10]], N = 11;

  // ── Its shape, made in small steps ── (a battle's is made while the morning of it is on the screen, battle-sea.js ahead: made as the
  // battle opened it had held the page still for a quarter of a second and more on a phone). so: sea, seed, season, w, h (the field).
  let _kept = null;
  const keyOf = so => [so.sea, so.seed, so.season || 'Summer', so.w, so.h].join('|'), hasCoast = so => so.sea === 'coast' || so.sea === 'strait';
  /** The shape of so's coast begun: next() makes a piece of it, true once it is made. build takes it. */
  function ahead(so) {
    const M = _kept = { key: keyOf(so), it: hasCoast(so) ? shape(so) : null, made: null };
    return { next() { if (!M.it) return true; const r = M.it.next(); if (r.done) { M.made = r.value; M.it = null; } return !M.it; } };
  }
  function build(X, so) {
    if (X.land) { const L = X.land, gl = X.gl; L.parts.forEach(p => { gl.deleteVertexArray(p.va); if (p.va0) gl.deleteVertexArray(p.va0); gl.deleteBuffer(p.buf); }); if (L.trees) { gl.deleteVertexArray(L.trees.va); gl.deleteBuffer(L.trees.buf); gl.deleteTexture(L.trees.tex); } }
    X.land = null;
    if (!hasCoast(so)) return null;
    const M = _kept && _kept.key === keyOf(so) ? _kept : { it: shape(so) }; _kept = null;
    if (M.it) { let r; do r = M.it.next(); while (!r.done); M.made = r.value; }
    return lay(X, so, M.made);
  }
  function* shape(so) {
    const W = so.w, H = so.h, wet = [], dry = [], put = to => { if (v.length) (to || dry).push(new Float32Array(v)); v.length = 0; }, S0 = (so.seed % 9973) + 3, v = [], T = II.siegeTown && II.siegeTown.kit, trees = [];
    const h = (x, y, q) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul((q | 0) + S0, 608135787); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y, q) => { const ix = Math.floor(x), iy = Math.floor(y), a = x - ix, b = y - iy, fx = a * a * (3 - 2 * a), fy = b * b * (3 - 2 * b), m = h(ix, iy, q) + (h(ix + 1, iy, q) - h(ix, iy, q)) * fx; return m + (h(ix, iy + 1, q) + (h(ix + 1, iy + 1, q) - h(ix, iy + 1, q)) * fx - m) * fy; };
    let a0 = S0 * 7919 + 17; const rnd = () => { a0 = (a0 + 0x6d2b79f5) | 0; let t = Math.imul(a0 ^ (a0 >>> 15), 1 | a0); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const sides = []; for (const way of so.sea === 'strait' ? [-1, 1] : [-1]) sides.push(yield* shore(way, sides.length * 400));

    function* shore(way, q) {
      // at x: how far past the border the water runs, how wide the beach, how high the cliff (none where there is a beach); past
      // the sea's ends the shore falls away, never in
      const memo = new Map();
      const line = x => {
        const key = Math.round(x); let r = memo.get(key); if (r) return r;
        const bay = sm(0.2, 0.8, vn(x / 2600, 1, q + 1)), out = Math.max(0, -x, x - W), b = sm(0.3, 0.6, bay);
        memo.set(key, r = { off: 260 + bay * 640 + vn(x / 420, 2, q + 2) * 150 + vn(x / 110, 3, q + 3) * 46 + sm(0, 16000, out) * vn(x / 15000, 4, q + 4) * 9000, beach: b * (170 + vn(x / 520, 5, q + 5) * 190), cliff: (1 - b) * (80 + vn(x / 300, 6, q + 6) * 120) });
        return r;
      };
      const me = { way, q, line, village: null };
      // the village's place first: the ground lies flat about it
      let best = -1; for (let x = W * 0.2; x < W * 0.8; x += 60) { const s = line(x).beach + line(x - 300).beach * 0.5 + line(x + 300).beach * 0.5 - Math.abs(x - W * (way < 0 ? 0.56 : 0.42)) * 0.02; if (s > best) { best = s; me.village = x; } }
      const zOf = (x, d) => (way < 0 ? -line(x).off - d : H + line(x).off + d), dOf = (x, z) => (way < 0 ? -z : z - H) - line(x).off;
      const height = (x, d) => {
        if (d < 0) return -2;
        const l = line(x), flat = 1 - sm(500, 1500, Math.hypot(x - me.village, d - 350)), z = way * d, past = d - l.beach;
        let y = 4 + Math.min(d, l.beach) * 0.045 + l.cliff * sm(3, 34, d) + 30 * sm(0, 170, past);
        y += sm(60, 2200, past) * (vn(x / 2500, z / 2100, q + 10) * 0.68 + vn(x / 820, z / 700, q + 11) * 0.32) * 560 * (1 - 0.85 * flat);
        y += sm(4500, 17000, d) * Math.pow(vn(x / 8200, z / 8200, q + 12), 1.6) * 3000;
        if (d > 18000) { const r = 1 - Math.abs(2 * vn(x / 21000, z / 17000, q + 13) - 1); y += sm(18000, 42000, d) * (1400 + 5200 * r * r + 900 * vn(x / 4200, z / 4200, q + 14)); }
        return y;
      };
      const wood = (x, d) => { const z = way * d, l = line(x); return sm(0.54, 0.66, vn(x / 1700, z / 1150, q + 20) + (vn(x / 430, z / 360, q + 21) - 0.5) * 0.28) * sm(l.beach + 60, l.beach + 220, d) * sm(700, 1250, Math.hypot(x - me.village, d - 300)); };
      const track = x => line(x).beach + 190 + vn(x / 1500, 9, q + 22) * 300 * sm(300, 1400, Math.abs(x - me.village));
      Object.assign(me, { zOf, dOf, height, wood, track });

      // the mesh: columns close together along the battle, wider apart beyond it; rows close by the water
      const xs = []; for (let x = -3600; x <= W + 3600; x += 64) xs.push(x);
      for (let s = 70, l = -3600, r = xs[xs.length - 1]; r < W + 95000; s *= 1.13) { xs.unshift(l -= s); xs.push(r += s); }
      const ds = [-1150, -820, -560, -400, -260, -150, -70, -20, 0, 8, 18, 34, 60, 100, 160, 230, 320, 430, 570, 740, 940, 1180, 1460, 1800, 2200, 2700, 3300, 4000, 4900, 6000, 7400, 9100, 11200, 13800, 17000, 21000, 26000, 32000, 40000, 50000, 62000];
      const pts = []; for (const d of ds) { pts.push(xs.map(x => {
        const dd = d, z = zOf(x, dd), y = height(x, dd), e = Math.max(5, Math.abs(d) * 0.06), hx = dd < 0 ? 0 : height(x - e, Math.max(0, dOf(x - e, z))) - height(x + e, Math.max(0, dOf(x + e, z))), hz = dd < 0 ? 0 : (height(x, Math.max(0, dd - e)) - height(x, dd + e)) * way, m = Math.hypot(hx, 2 * e, hz);
        return [x, y, z, hx / m, 2 * e / m, hz / m, dd, d < 0 ? Math.min(1150, line(x).off + 120) : line(x).beach, dd > 0 ? wood(x, dd) : 0, track(x), 0];
      })); yield; }
      for (let j = 0; j < ds.length - 1; j++) { for (let i = 0; i < xs.length - 1; i++) {
        // (the shallows past the sea's ends, and the woods raised far off, where no tree stands)
        const A = pts[j][i], B = pts[j][i + 1], C = pts[j + 1][i + 1], D = pts[j + 1][i];
        v.push(...A, ...B, ...C, ...A, ...C, ...D);
      } put(ds[j + 1] <= 0 ? wet : dry); yield; }
      return me;
    }

    // ── What is built: blocks narrowing upward, and gabled roofs ──
    const tri = (a, b, c, k, s) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; [a, b, c].forEach(p => v.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, s ? s[0] : 0, s ? s[1] : 0, s ? s[2] : 0, 0, k)); };
    // (faces turned outward whichever way their corners run)
    const face = (o, k, s, ...p) => { const a = p[0], b = p[1], c = p[2], n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]; if (n[0] * (a[0] - o[0]) + n[1] * (a[1] - o[1]) + n[2] * (a[2] - o[2]) < 0) p.reverse(); for (let i = 1; i < p.length - 1; i++) tri(p[0], p[i], p[i + 1], k, s); };
    const spin = (x, y, z, r) => { const c = Math.cos(r), s = Math.sin(r); return (u, up, w) => [x + u * c - w * s, y + up, z + u * s + w * c]; };
    const block = (P, u0, u1, y0, y1, w0, w1, k, top, s) => {
      const t = top == null ? 1 : top, cu = (u0 + u1) / 2, cw = (w0 + w1) / 2, n = (a, c) => c + (a - c) * t, o = P(cu, (y0 + y1) / 2, cw), q = [[u0, w0], [u1, w0], [u1, w1], [u0, w1]], lo = q.map(e => P(e[0], y0, e[1])), hi = q.map(e => P(n(e[0], cu), y1, n(e[1], cw)));
      for (let i = 0; i < 4; i++) face(o, k, s, lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]); face(o, k, s, ...hi);
    };
    const gable = (P, u0, u1, y, up, w0, w1, over, wall, roof) => {
      const m = (w0 + w1) / 2, o = P((u0 + u1) / 2, y - 20, m), e = up * over / (w1 - m); [u0, u1].forEach(u => face(o, wall, null, P(u, y, w0), P(u, y, w1), P(u, y + up, m)));
      face(o, roof, null, P(u0 - over, y - e, w0 - over), P(u1 + over, y - e, w0 - over), P(u1 + over, y + up, m), P(u0 - over, y + up, m)); face(o, roof, null, P(u0 - over, y - e, w1 + over), P(u1 + over, y - e, w1 + over), P(u1 + over, y + up, m), P(u0 - over, y + up, m));
    };
    const taken = [], clearOf = (x, z, r) => taken.every(t => Math.hypot(t[0] - x, t[1] - z) > t[2] + r);
    for (const s of sides) {
      const { way, village: vx, line, zOf, height, track } = s, sea = way < 0 ? 1 : -1;                // (sea: the way the water lies, in z)
      const house = (x, d, big) => {
        const z = zOf(x, d), w = (big ? 62 : 44) + rnd() * 26, dp = 40 + rnd() * 14, up = 30 + rnd() * 12; if (!clearOf(x, z, 58) || Math.abs(d - track(x)) < 50) return false;
        taken.push([x, z, 46]); const r = (rnd() - 0.5) * 0.7 + (rnd() < 0.3 ? Math.PI / 2 : 0), P = spin(x, height(x, d) - 6, z, r), dw = (rnd() - 0.5) * w * 0.4;
        block(P, -w / 2, w / 2, 0, up + 6, -dp / 2, dp / 2, 2); gable(P, -w / 2, w / 2, up + 6, 17 + rnd() * 6, -dp / 2, dp / 2, 5, 2, 3);
        [-1, 1].forEach(q => { block(P, dw - 6, dw + 6, 4, 28, q * dp / 2 - 1, q * dp / 2 + 1, 6); block(P, dw + 16, dw + 23, 20, 28, q * dp / 2 - 1, q * dp / 2 + 1, 6); });
        return true;
      };
      for (let n = 0, t = 0; n < 17 && t < 400; t++) if (house(vx + (rnd() - 0.5) * 1150, line(vx).beach + 40 + rnd() * 560, n < 3)) n++;
      for (let n = 0, t = 0; n < 7 && t < 200; t++) { const x = rnd() * (W + 5000) - 2500; if (Math.abs(x - vx) < 1500 || line(x).cliff > 150) continue; if (house(x, track(x) + 60 + rnd() * 500, true)) { n++; const z = zOf(x, track(x)); for (let i = 0; i < 3; i++) trees.push([x + 90 + i * 26, 0, s, 'cypress', track(x) + 80]); } }
      put(); yield;
      // the jetty on its piles, boats beside it and drawn up on the sand
      { const x = vx - 170, z0 = zOf(x, 30), len = line(x).off * 0.5 + 60; for (let t = 0; t < len; t += 60) { const P = spin(x, 0, z0 + sea * (t + 30), 0); block(P, -15, 15, 17, 21, -30, 30, 4); [-13, 13].forEach(u => block(P, u - 3, u + 3, -20, 27, -3, 3, 4)); } taken.push([x, z0, 80]); }
      const boat = (x, y, z, r, c, tilt) => {
        const P0 = spin(x, y, z, r), P = (u, up, w) => P0(u, up + w * (tilt || 0), w), o = P(0, 8, 0), L = 34, col = rgb(c);
        const rib = (u, w, k) => [P(u, k, 0), P(u, 14 + k * 0.4, -w), P(u, 14 + k * 0.4, w)], R = [[-L, 1, 9], [-L * 0.7, 8, 2], [0, 11, 0], [L * 0.7, 7, 2], [L, 1, 10]].map(e => rib(...e));
        for (let i = 0; i < 4; i++) { const a = R[i], b = R[i + 1]; face(o, 7, col, a[0], b[0], b[1], a[1]); face(o, 7, col, a[0], b[0], b[2], a[2]); face([o[0], o[1] - 40, o[2]], 4, null, a[1], b[1], b[2], a[2]); }
      };
      const PAINT = ['#4b6a8c', '#9a4a34', '#6e5230', '#54705a'];
      for (let i = 0; i < 7; i++) { const x = vx + 60 + i * 115 + rnd() * 40, l = line(x); if (l.beach > 120) boat(x, height(x, 60) - 1, zOf(x, 60 + rnd() * 40), Math.PI / 2 + (rnd() - 0.5) * 0.5, PAINT[(i + S0) % 4], 0.12 * (rnd() < 0.5 ? 1 : -1)); }
      [[-125, 130], [-220, 210], [-120, 250]].forEach(([u, t], i) => boat(vx + u, -4, zOf(vx - 170, 30) + sea * t, Math.PI / 2 + 0.08 * i, PAINT[(i + S0 + 1) % 4]));
      // a watchtower on the headland that stands out most, a temple on another; rocks at the cliffs' feet
      const heads = []; for (let x = W * 0.08; x < W * 0.92; x += 70) if (line(x).cliff > 90) heads.push(x); heads.sort((a, b) => line(a).off - line(b).off);
      const hx = heads.find(x => Math.abs(x - vx) > 1500);
      if (hx != null) { const P = spin(hx, height(hx, 110) - 10, zOf(hx, 110), 0.3); block(P, -30, 30, 0, 150, -30, 30, 1, 0.86); block(P, -33, 33, 150, 160, -33, 33, 1); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (i % 3 === 0 || j % 3 === 0) block(P, -33 + i * 18.5, -22 + i * 18.5, 160, 172, -33 + j * 18.5, -22 + j * 18.5, 1); block(P, -8, 8, 10, 40, 27, 31, 6); block(P, -3, 3, 90, 106, 25, 29, 6); taken.push([hx, zOf(hx, 110), 90]); }
      const tx = heads.find(x => Math.abs(x - vx) > 1700 && (hx == null || Math.abs(x - hx) > 2400));
      if (tx != null) {
        const P = spin(tx, height(tx, 260) - 14, zOf(tx, 260), sea > 0 ? Math.PI / 2 : -Math.PI / 2);
        for (let i = 0; i < 3; i++) block(P, -104 + i * 6, 104 - i * 6, i * 7, i * 7 + 7 + (i ? 0 : 0), -62 + i * 6, 62 - i * 6, 5); block(P, -66, 66, 21, 92, -30, 30, 5); block(P, 65, 68, 24, 74, -10, 10, 6);
        for (let i = 0; i < 9; i++) [-44, 44].forEach(w => block(P, -86 + i * 21.5 - 5, -86 + i * 21.5 + 5, 21, 92, w - 5, w + 5, 5, 0.86)); for (let j = 1; j < 4; j++) [-86, 86].forEach(u => block(P, u - 5, u + 5, 21, 92, -44 + j * 22 - 5, -44 + j * 22 + 5, 5, 0.86));
        block(P, -94, 94, 92, 104, -52, 52, 5); gable(P, -94, 94, 104, 26, -52, 52, 4, 5, 3); taken.push([tx, zOf(tx, 260), 190]);
      }
      for (let i = 0; i < 150; i++) { const x = rnd() * (W + 4000) - 2000; if (line(x).cliff < 70) continue; const r = 9 + rnd() * 26, P = spin(x, -8, zOf(x, 6 - rnd() * 95), rnd() * 3); block(P, -r, r, 0, 8 + r * (0.5 + rnd() * 0.7), -r * 0.8, r * 0.8, 8, 0.35 + rnd() * 0.3); }
      put(); yield;
      // the trees: the woods near the shore, some alone; pines and cypresses by the water
      for (let k = 0; k < 15000 && trees.length < 2600 * (sides.length > 1 ? (sides.indexOf(s) + 1) : 1); k++) {
        if (k % 400 === 399) yield;
        const x = rnd() * (W + 9000) - 4500, d = line(x).beach + 50 + Math.pow(rnd(), 1.35) * 3600, w = s.wood(x, d), z = zOf(x, d);
        if (rnd() > (w > 0.4 ? 0.9 : 0.035) || Math.abs(d - track(x)) < 34 || !clearOf(x, z, 26)) continue;
        trees.push([x, 0, s, rnd() < (d < 500 ? 0.3 : 0.12) ? 'cypress' : rnd() < (w > 0.4 ? 0.1 : 0.45) ? 'olive' : 'oak', d]);
      }
    }
    put();
    // (the shallows, and the dry land with all that stands on it: each its own painter)
    const whole = [];
    for (const parts of [dry, wet]) {
      const data = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { data.set(p, at); at += p.length; }
      yield;
      const inView = CULL.boxes(data, N, null, RUN); for (let i = 1; i < inView.b.length; i += 3) inView.b[i] += i % 6 === 1 ? -60 : 60;   // (the shallows ride the swell)
      whole.push({ data, inView }); yield;
    }
    return { whole, sides, trees: T ? yield* plant(T, trees, so) : null };
  }
  // The shape made, given to the card in the day's colours.
  function lay(X, so, { whole, sides, trees }) {
    const gl = X.gl, H = so.h, k = X.kit, season = so.season === 'Winter' ? 'Winter' : so.season === 'Summer' || so.season === 'Autumn' ? 'dry' : 'green', Z = II.seaBattle.coast.SEASON[season], flat = l => new Float32Array(l.flatMap(rgb));
    // the shallows, from the open water's own tone (darker past the border) to the sand's; grey under a grey sky
    const deep = [...X.ramp.slice(9, 12)], G = X.seaLook.grey, sea = new Float32Array([deep.map(v => v * 0.72)].concat(['#24707f', '#3b959c', '#5aaea8', '#8ec9b6'].map(c => rgb(c).map((v, i) => v + (deep[i] * 1.25 - v) * G))).flat());
    const parts = whole.map(({ data, inView }, i) => { const buf = k.buffer(gl, data), prog = i ? 'shallows' : 'land'; return { buf, inView, prog, va: k.vao(gl, X.P[prog], buf, ATTR, N, null), n: data.length / N }; });
    const land = X.land = {
      parts, pal: { uG: flat(Z.grass), uLeaf: flat(Z.leaf), uCrop: flat(Z.crop.concat(Z.crop2)), uSea: sea },
      // (the mountains stay in sight through a fair day's haze; weather takes them)
      top: so.weather === 'fog' || so.weather === 'storm' || so.weather === 'rain' ? 1 : 0.86, shore: [H, 1, so.sea === 'strait' ? 1 : 0],
      at: (x, z) => { for (const s of sides) { const d = s.dOf(x, z); if (d > 0) return s.height(x, d); } return 0; },
    };
    if (trees) { const tb = k.buffer(gl, trees.a); land.trees = { inView: trees.inView, buf: tb, tex: k.texture(gl, trees.sheet), size: [trees.sheet.width, trees.sheet.height], n: trees.n, va: k.vao(gl, X.SPRITE, tb, k.SPRITE_ATTRS, k.SPRITE_N, X.idx) }; }
    return land;
  }
  // Their pictures on one sheet, each tree a card to the eye as the field's are.
  function* plant(T, trees, so) {
    const K = II.rts.view3d.kit, lib = [], TW = 90, UP = 150, kinds = [0.85, 0.98, 1.12, 1.26, 1.4].map(s => ['oak', s]).concat([0.8, 0.95, 1.1].map(s => ['cypress', s]), [1, 1.2].map(s => ['olive', s]));
    for (const [kind, sc] of kinds) { const i = lib.length; lib.push({ kind, sp: T.sprite(TW, UP, g => T.tree(g, TW / 2, 0, kind, sc, c => c, { season: so.season || 'Summer', bare: so.season === 'Winter', snow: false, i })) }); yield; }
    const w = lib[0].sp.cv.width, h = lib[0].sp.cv.height, sheet = document.createElement('canvas'), foot = -lib[0].sp.ox + TW / 2; sheet.width = (w + 1) * lib.length; sheet.height = h; const g = sheet.getContext('2d', { willReadFrequently: true }); lib.forEach((t, i) => g.drawImage(t.sp.cv, i * (w + 1), 0));
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(34,50,26,0.3)'; g.fillRect(0, 0, sheet.width, h);      // (darker than the field's: scrub by the sea)
    // (each picture cut to what is painted of it, and the trees that stand together one after another: battle-rts-3d-cull.js)
    const snug = CULL.snug(sheet, lib.map((t, i) => ({ x: i * (w + 1), y: 0, w, h }))); yield;
    const all = trees.slice(0, 5200), list = [...CULL.order(all.length, 700, i => { const [x, , s, , d] = all[i]; return [x, s.zOf(x, d)]; })].map(i => [...all[i], i]), a = new Float32Array(list.length * 4 * K.SPRITE_N), cs = snug.map(q => { const l = q.l - foot, r = l + q.w, t = UP - q.t, b = t - q.h; return new Float32Array([l, t, r, t, r, b, l, b]); }), by = {}; lib.forEach((t, i) => (by[t.kind] = by[t.kind] || []).push(i)); let o = 0; yield;
    for (let n = 0; n < list.length; n++) {
      const [x, , s, kind, d, i] = list[n]; if (n % 600 === 599) yield;
      const l = by[kind], q = l[(i * 7 + (x | 0)) % l.length | 0] || l[0], g = snug[q], u = q * (w + 1) + g.l; o = K.quad(a, o, x, s.height(x, d) - 3, s.zOf(x, d), cs[q], u / sheet.width, g.t / h, (u + g.w) / sheet.width, (g.t + g.h) / h, 1, null, 0);
    }
    return { a, sheet, n: list.length, inView: CULL.spots(a, K.SPRITE_N, 16, 170) };
  }
  // VP: the view it is drawn in; use(program): that program taken up, its uniforms.
  function draw(X, use, VP) {
    const gl = X.gl, l = X.land;
    l.parts.forEach(p => {
      const u = use(X.P[p.prog]);
      ['uG', 'uLeaf', 'uCrop', 'uSea'].forEach(k => { const at = u[k + '[0]']; if (at) gl.uniform3fv(at, l.pal[k]); });
      gl.uniform1f(u.uHzTop, l.top); gl.uniform3fv(u.uShore, l.shore);
      gl.bindVertexArray(p.va); CULL.draw(gl, p.inView, p.n, VP, true);
    });
  }
  // Its shape alone, to hide what is behind it (battle-sea-water.js solid).
  function solid(X, u, VP) {
    const gl = X.gl, l = X.land;
    if (u.uShore) gl.uniform3fv(u.uShore, l.shore);
    l.parts.forEach(p => { if (!p.va0) p.va0 = X.kit.vao(gl, X.P.land0, p.buf, ATTR, N, null); gl.bindVertexArray(p.va0); CULL.draw(gl, p.inView, p.n, VP, true); });
  }
  function trees(X, VP) {
    const gl = X.gl, t = X.land.trees; if (!t) return;
    gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform2fv(X.SPRITE.u.uTexSize, t.size); gl.bindVertexArray(t.va); CULL.draw(gl, t.inView, t.n * 6, VP);
  }

  II.seaBattle = Object.assign(II.seaBattle || {}, { land: { build, ahead, draw, solid, trees, SRC, DAMP } });
})();

;
// js/battle-sea-water.js
/* ============================================================================
 * battle-sea-water.js — the sea battle's drawing in 3D (docs/features/naval-v3.md). II.seaBattle.water.
 *
 * WebGL 2, no library. The sky, the clouds, the haze, the pictures' program and the camera are the 3D field battle's own
 * (battle-rts-3d.js kit, battle-rts-3d-sky.js, battle-rts-3d-camera.js). Here: the sea — one swell that the water, the
 * ships and the foam all ride (swell in JS, the same sum in GLSL), painted in the 2D sea's own tones in whole dithered
 * pixels, with the ships mirrored in it and darker past the battle's border —, the ships' program (planks, oars that row,
 * each side for itself, flags and sails in the wind, the hour's light in steps), their shadows on the water, and the foam
 * (wakes, the oars' puddles, marks and arrows) as ribbons.
 * warm(canvas): its programs compiling ahead ({ done, take }); create(canvas, so) → X; look(X, so): the sea's size (so.w, so.h), the hour, the weather, the shores; windTurns(X, to), windStep(X, dt);
 * swell(X, x, z); frame(X, cam, scene); done(X): after the omens' scene is drawn over a frame.
 * ==========================================================================*/
(function () {
  'use strict';
  const K = () => II.rts.view3d.kit, C3 = II.rts.camera3d, M = C3.M;
  const LAND = II.seaBattle.land, NOHOLE = new Float32Array(12);
  const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  // ── What every sea program shares ──
  // (a wave of no height is passed over: three of the six are, but while the wind turns)
  const LIB = `
uniform vec4 uSw[6]; uniform vec4 uSwT; uniform vec3 uEye, uHaze, uLight, uSun; uniform vec4 uHz; uniform float uHzK, uT;
float swellAt(vec2 p) { float f = 0.0; for (int i = 0; i < 6; i++) if (uSw[i].w != 0.0) f += uSw[i].w * sin(dot(uSw[i].xy, p) + uSw[i].z * uT); return f; }
vec2 swellD(vec2 p) { vec2 f = vec2(0.0); for (int i = 0; i < 6; i++) if (uSw[i].w != 0.0) f += uSw[i].w * uSw[i].xy * cos(dot(uSw[i].xy, p) + uSw[i].z * uT); return f; }
float calmOut(vec2 p) { return 1.0 - smoothstep(6000.0, 14000.0, distance(p, uEye.xz)); }`;
  const HASH = `
float h2(ivec2 q, int s) { uint h = uint(q.x + 1048576) * 374761393u + uint(q.y + 1048576) * 668265263u + uint(s) * 1274126177u; h = (h ^ (h >> 13u)) * 1103515245u; return float(h ^ (h >> 16u)) / 4294967296.0; }`, VN = `
float vn(vec2 p, int s) { vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f); ivec2 q = ivec2(i); return mix(mix(h2(q, s), h2(q + ivec2(1, 0), s), u.x), mix(h2(q + ivec2(0, 1), s), h2(q + ivec2(1, 1), s), u.x), u.y); }`,
    // (the water's: eight a px of all the sea, so its corners are read from a picture of chance, NOISE px a side and repeating —
    // one read, the card blending the four — not worked out from four hashes each)
    NOISE = 256, VNPIC = `
uniform sampler2D uNoise;
float vn(vec2 p, int s) { p += vec2(float(s) * 37.0, float(s) * 91.0); vec2 i = floor(p), f = p - i; return texture(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${NOISE}.0).r; }`, REST = `
float bayer(vec2 p) { int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)), a = x ^ y; return (float((a & 1) * 8 + (y & 1) * 4 + ((a >> 1) & 1) * 2 + ((y >> 1) & 1)) + 0.5) / 16.0; }
float hazeAt(float d) { float f = min(1.0, (1.0 - exp(-max(0.0, d - uHz.x) / uHz.y)) / uHz.w) * uHzK, s = f * uHz.z, k = floor(s), r = s - k; return (k + (bayer(gl_FragCoord.xy + 3.0) < (r - 0.7) / 0.3 ? 1.0 : 0.0)) / uHz.z; }`;
  const FLIB = HASH + VN + REST;
  const HEAD = '#version 300 es\n', FHEAD = HEAD + 'precision highp float; precision highp int;\n';

  const WATER = [HEAD + `in vec2 aP; uniform mat4 uVP; uniform vec2 uAt; uniform float uBig; out vec3 vW;` + LIB + LAND.DAMP + `
void main() { vec2 p = aP * uBig + uAt; vW = vec3(p.x, uBig > 1.5 ? 0.0 : swellAt(p) * calmOut(p) * damp(p), p.y); gl_Position = uVP * vec4(vW, 1.0); }`,
  FHEAD + `in vec3 vW; out vec4 o; uniform vec3 uRamp[8], uFoam, uSunC, uSky; uniform vec2 uWind, uWind2, uVpx; uniform float uTurn; uniform float uBig, uCaps, uForce, uGlit; uniform vec3 uField; uniform sampler2D uRefl;` + LIB + LAND.DAMP + HASH + VNPIC + REST + `
void main() {
  float fw = max(fwidth(vW.x), fwidth(vW.z)), L = exp2(max(0.0, floor(log2(max(fw * 0.75, 1e-4)) + bayer(gl_FragCoord.xy) * 0.9)));
  // (a pixel of the sea is two of the men's, near; whole steps of it further out)
  L = max(L, 2.0);
  vec2 cell = floor(vW.xz / L), p = (cell + 0.5) * L;
  float ts = floor(uT * 10.0) / 10.0, d = distance(vW, uEye), co = calmOut(p);
  // (the wind turning: gusts of the new one spread over the old, a patch at a time)
  vec2 w = uTurn > 0.0 && vn(p / 520.0, 77) * 0.8 + bayer(cell) * 0.2 < uTurn ? uWind2 : uWind, q = vec2(dot(p, w), dot(p, vec2(-w.y, w.x)));
  vec2 g = swellD(p) * co * damp(p);
  // the ripples: long crests across the wind, in three sizes, running with it
  float wb = vn(q / 420.0, 5) * 60.0, sp = 14.0 + 26.0 * uForce;
  float r1 = vn(vec2((q.x - ts * sp * 1.5) / 58.0, (q.y + wb) / 210.0), 11), r2 = vn(vec2((q.x - ts * sp) / 19.0, (q.y + wb) / 64.0), 12), r3 = vn(vec2((q.x - ts * sp * 0.8) / 7.0, q.y / 21.0), 13);
  float far = smoothstep(2500.0, 12000.0, d);
  vec3 V = normalize(uEye - vW);
  float slope = dot(g, -normalize(uSun.xz)) * 5.0;
  float up = pow(1.0 - clamp(V.y + (r2 - 0.5) * 0.16 * (1.0 - far), 0.0, 1.0), 3.0);
  float v = 1.1 + slope * 2.2 + (r1 - 0.5) * 2.6 + ((r2 - 0.5) * 2.2 + (r3 - 0.5) * 1.5) * (1.0 - far * 0.8) + up * 3.4 + (vn(p / 2600.0, 21) - 0.5) * 1.6;
  v = clamp(v, 0.0, 6.999);
  int i = int(floor(v)); if (bayer(cell) < fract(v)) i++;
  vec3 c = uRamp[i];
  // the sky in it, the more the lower you look along it
  float sk = up * 0.75 * (0.7 + 0.6 * r2);
  sk = floor(sk * 0.62 * 9.0 + bayer(cell + 2.0)) / 9.0; c = mix(c, uSky, clamp(sk, 0.0, 0.8));
  // the ships mirrored, broken by the ripples
  if (uBig < 1.5) {
    vec2 wob = vec2((r3 - 0.5) * 0.010 + (r2 - 0.5) * 0.014, (r2 - 0.5) * 0.016 + g.x * 0.05);
    vec4 m = texture(uRefl, gl_FragCoord.xy / uVpx + wob);
    if (m.a > 0.5) c = mix(c, m.rgb / max(uLight, 0.4) * 0.8 + uRamp[1] * 0.15, (0.32 + 0.3 * up) * (bayer(cell + 1.0) < 1.05 - r3 * 0.5 ? 1.0 : 0.35));
  }
  // crests breaking white where the wind is up, in patches (the gust, 0…1, read only where it can matter)
  float cap = r1 * 0.55 + r2 * 0.45 + slope * 0.25;
  if (cap > uCaps - 0.161 && r3 > 0.38 && cap > uCaps - vn(q / vec2(900.0, 500.0) - ts * 0.02, 31) * 0.16 && h2(ivec2(cell), 41) > 0.18 + far * 0.4) c = h2(ivec2(cell), 42) > 0.35 ? uFoam : mix(c, uFoam, 0.45);
  // the sun's glitter toward it
  if (uGlit > 0.0) {
  vec3 N = normalize(vec3(-g.x * 1.5 + (r2 - 0.5) * 0.34 + (r3 - 0.5) * 0.28, 1.0, -g.y * 1.5 + (r1 - 0.5) * 0.3 + (h2(ivec2(cell), 43) - 0.5) * 0.12));
  float s = pow(max(dot(reflect(-V, N), uSun), 0.0), 70.0) * uGlit;
  if (s > 0.5 + bayer(cell + 3.0) * 0.8) c = mix(c, uSunC, 0.85);
  }
  // past the battle's border: darker, to the horizon
  vec2 fo = abs(p - uField.xy * 0.5) - uField.xy * 0.5;
  if (max(fo.x, fo.y) > 0.0) c *= 1.0 - 0.34 * uField.z;
  o = vec4(mix(c * uLight, uHaze, hazeAt(d)), 1.0);
}`];

  // A ship: mode 0 as it is, 1 mirrored in the water, 2 its shadow on it.
  const SHIP = [HEAD + `in vec3 aP, aN, aC, aT, aX; uniform mat4 uVP, uM; uniform int uMode; uniform float uStroke, uStrokeS, uAmpP, uAmpS, uFold, uOarP, uOarS; uniform vec2 uWindL; uniform vec3 uFlagA, uFlagB;
out vec3 vW, vN, vC; out vec3 vT; out vec3 vL;` + LIB + `
void main() {
  vec3 p = aP, n = aN, c = aC; float k = aT.x;
  if (k > 1.5 && k < 2.5) {
    // an oar about its port: aft through the water, forward over it; folded along the side; its share of them broken
    vec3 q = p - aX; bool star = aX.z > 0.0; float uAmp = star ? uAmpS : uAmpP, ph = (star ? uStrokeS : uStroke) + aT.y * 0.16, R = abs(q.z), live = aT.y < (aX.z > 0.0 ? uOarS : uOarP) ? 1.0 : 0.0, snap = step(0.5, fract(aT.y * 37.0));
    float a = 0.42 * cos(ph) * uAmp * live, l = (0.2 * max(0.0, -sin(ph)) * uAmp + (1.0 - uAmp) * 0.05) * live;
    a = mix(a, -1.32 - aT.y * 0.08, uFold); l = mix(l, 0.42, uFold);
    if (live < 0.5) { a = mix(-1.1 - aT.y * 0.3, 0.2 * sin(aT.y * 60.0), snap); l = mix(-0.06, 0.10 + 0.2 * fract(aT.y * 91.0), snap); q *= mix(0.85, 0.42, snap); R = abs(q.z); }
    p = aX + vec3(q.x + R * sin(a), q.y + R * l, q.z * cos(a));
  } else if (k > 2.5 && k < 3.5) {
    // a flag from its staff, down the wind
    float u = aT.y, f = u / max(1.0, aT.z); vec2 w = uWindL; float wl = length(w); w = wl > 0.04 ? w / wl : vec2(-1.0, 0.0);
    float wv = sin(uT * 7.0 - u * 0.22 + aX.x) * 2.6 * f * wl;
    float hang = 1.0 - min(1.0, wl * 2.2); p = aX + vec3(w.x * u * (1.0 - hang * 0.62), aP.y - u * hang * 0.62 + sin(uT * 5.0 - u * 0.16) * 1.4 * f, w.y * u * (1.0 - hang * 0.62)) + vec3(-w.y, 0.0, w.x) * wv;
    n = normalize(vec3(-w.y, 0.35 + cos(uT * 7.0 - u * 0.22 + aX.x) * 0.5, w.x)); c = aC.x > 0.5 ? uFlagB : uFlagA;
  } else if (k > 4.5) {
    // a sail: its belly the way the wind blows, its foot freer than its head
    float by = (1.0 - aX.x * aX.x) * (0.35 + 0.65 * aX.y) * (1.0 + 0.06 * sin(uT * 2.2 + aX.x * 3.0));
    p.x += uWindL.x * 34.0 * by; n = normalize(vec3(1.0, 0.25 - aX.y * 0.5, aX.x * uWindL.x * 0.9));
  }
  vL = p; vec4 w = uM * vec4(p, 1.0); vec3 wn = mat3(uM) * n;
  if (uMode == 1) w.y = -w.y;
  if (uMode == 2) { float h = max(0.0, w.y); w.xz -= uSun.xz / max(0.42, uSun.y) * h; w.y = swellAt(w.xz) + 0.8; }
  vW = w.xyz; vN = wn; vC = c; vT = vec3(aT.x, aT.y, aT.z);
  gl_Position = uVP * w;
  if (uMode == 2) gl_Position.z -= 0.0006 * gl_Position.w;
}`, FHEAD + `in vec3 vW, vN, vC, vT, vL; out vec4 o; uniform vec4 uHole[3]; uniform int uMode, uSeed; uniform float uBurn, uLow; uniform vec3 uDeep;` + LIB + FLIB + `
void main() {
  if (uMode == 2) { if (bayer(floor(vW.xz / 2.0)) > 0.5) discard; o = vec4(mix(uDeep * uLight, uHaze, hazeAt(distance(vW, uEye))), 1.0); return; }
  int k = int(vT.x + 0.5);
  vec2 uv = vT.yz; float fw = max(fwidth(uv.x), fwidth(uv.y)), L = exp2(max(0.0, ceil(log2(max(fw, 1e-4)))));
  if (k == 2 || k == 3 || k == 0) L = 1.0;
  vec2 cell = floor(uv / L), g = (cell + 0.5) * L;
  vec3 c = vC, N = normalize(vN);
  if (k == 1) {
    // planks 5 px broad, butted here and there, each its own tone, the grain along it
    float row = floor(g.y / 5.0), tone = h2(ivec2(int(row), int(floor((g.x + h2(ivec2(int(row), 3), 7) * 90.0) / 90.0))), 5) - 0.5;
    c *= 1.0 + tone * 0.18;
    if (L < 2.5) { if (mod(g.y, 5.0) < 1.0) c *= 0.72; if (mod(g.x + h2(ivec2(int(row), 3), 7) * 90.0, 90.0) < 1.0) c *= 0.74; if (h2(ivec2(int(g.x / 6.0), int(g.y)), 9) > 0.86) c *= 0.88; if (h2(ivec2(g), 10) > 0.97) c *= 1.16; }
  } else if (k == 5) { if (L < 3.0 && mod(uv.x + 400.0, 26.4) < 1.0) c *= 0.85; }
  float lit = clamp(dot(N, uSun) * 0.62 + 0.42 + N.y * 0.1, 0.0, 1.0);
  if (k == 3 || k == 5) lit = clamp(abs(dot(N, uSun)) * 0.45 + 0.5, 0.0, 1.0);
  // (what has no cells of its own is lit whole: dotted by the screen's pixels, its shade crawled as the ship moved)
  bool whole = k == 0 || k == 2 || k == 3 || k == 4;
  float s = lit * 5.0, st = whole ? s : floor(s) + (bayer(cell) < fract(s) ? 1.0 : 0.0);
  c *= 0.52 + 0.62 * st / 5.0;
  if (k == 4) { float h = pow(max(dot(reflect(-uSun, N), normalize(uEye - vW)), 0.0), 12.0); c = mix(c, min(vec3(1.0), c * 1.5 + 0.12), smoothstep(0.35, 0.85, h)); }
  // where a ram went in: planks stove in round a black hole, splintered pale at its edge
  if (k == 1 || k == 0) for (int i = 0; i < 3; i++) if (uHole[i].w > 0.0 && vL.z * uHole[i].z > 4.0) {
    vec2 hd = (floor(vL.xy / 2.0) * 2.0 - uHole[i].xy) * vec2(0.85, 1.0); float hr = length(hd) / uHole[i].w + (vn(vL.xy / 5.0, 71 + i) - 0.5) * 0.7 + (h2(ivec2(int(floor(vL.x / 3.0)), i), 72) - 0.5) * 0.3;
    if (hr < 0.72) c = vec3(0.03, 0.022, 0.018); else if (hr < 0.95) c = vC * 1.75 + 0.1; else if (hr < 1.15) c *= 0.6;
  }
  // wet by the waterline; charred where it has burned
  float low = vW.y - swellAt(vW.xz);
  if (low < 9.0 && k != 2) c *= 0.74;
  if (uBurn > 0.0 && vn(vW.xz / 17.0 + vW.y / 13.0, uSeed) < uBurn * 0.75) c = mix(c, vec3(0.07, 0.055, 0.05), 0.82);
  if (uMode == 1) { o = vec4(c * uLight, 1.0); if (vW.y > 0.5) discard; return; }
  o = vec4(mix(c * uLight, uHaze, hazeAt(distance(vW, uEye))), 1.0);
}`];

  // Ribbons on the water: aK their strength, aD their kind — 0 a wake, 1 gold, 2 red, 3 the foam round a hull, 4 faint red.
  const RIB = [HEAD + `in vec2 aP; in vec2 aS; in float aK; in float aD; uniform mat4 uVP; out vec3 vW; out vec2 vS; out float vK; flat out int vD;` + LIB + `
void main() { vW = vec3(aP.x, swellAt(aP) * calmOut(aP) + 1.2, aP.y); vS = aS; vK = aK; vD = int(aD + 0.5); gl_Position = uVP * vec4(vW, 1.0); gl_Position.z -= (vD == 0 ? 0.0010 : vD == 3 ? 0.0012 : 0.0016) * gl_Position.w; }`,
  FHEAD + `in vec3 vW; in vec2 vS; in float vK; flat in int vD; out vec4 o; uniform vec3 uFoam, uSpray;` + LIB + FLIB + `
void main() {
  float fw = max(fwidth(vW.x), fwidth(vW.z)), L = max(2.0, exp2(max(0.0, floor(log2(max(fw * 0.75, 1e-4)) + 0.5)))); vec2 cell = floor(vW.xz / L), p = (cell + 0.5) * L;
  vec3 c = uFoam; float d = distance(vW, uEye);
  if (vD == 0) {
    float a = abs(vS.x), ts = floor(uT * 6.0) / 6.0, n = vn(p / 11.0 + ts * 0.25, 51) * 0.6 + vn(p / 4.5, 52) * 0.4;
    float hull = 1.0 - smoothstep(0.16, 0.34, a), pud = (1.0 - smoothstep(0.05, 0.14, abs(a - 0.72))) * step(fract(vS.y / 44.0), 0.5), edge = 1.0 - smoothstep(0.0, 0.05, abs(a - 0.42));
    float f = vK * max(hull * 0.92, max(pud * 0.8, edge * 0.55));
    if (n > f * 0.78) discard;
    if (n > f * 0.5) c = uSpray;
  } else if (vD == 3) {
    float n = vn(p / 6.0 + vec2(floor(uT * 6.0) * 0.4, 0.0), 53);
    if (n > vK * (1.0 - vS.x * 0.75)) discard;
    if (n > vK * 0.45) c = uSpray;
  } else {
    c = vD == 1 ? vec3(0.94, 0.77, 0.28) : vD == 2 ? vec3(1.0, 0.42, 0.28) : vD == 5 ? vec3(0.99, 0.96, 0.84) : vD == 6 ? vec3(0.72, 0.76, 0.78) : vec3(0.85, 0.42, 0.32);
    if (vK < 0.999 && bayer(cell) > vK) discard;
    // (its edges smooth: as much of the px as lies between them, 0 and 1 across — battle-sea.js seg draws a mark wider for it)
    float px = max(1e-5, length(vec2(dFdx(vS.x), dFdy(vS.x)))), k = clamp(vS.x / px + 0.5, 0.0, 1.0) - clamp((vS.x - 1.0) / px + 0.5, 0.0, 1.0);
    if (k <= 0.004) discard;
    o = vec4(c, k); return;
  }
  o = vec4(mix(c * uLight, uHaze, hazeAt(d)), 1.0);
}`];

  // ── The sea's tones and its wildness by the weather ──
  const RAMPS = {
    open:  ['#082e40', '#0b3a50', '#0f4760', '#145570', '#1b6480', '#24738e', '#31839c', '#4593a8'],
    coast: ['#0d3c4c', '#12495a', '#185769', '#1f6677', '#287584', '#348590', '#44959b', '#5aa5a6'],
  };
  const LOOK = {            // swell: how high (px), how long; caps: where the crests break; grey: the ramp's pull to the sky's grey
    calm:     { h: 5, k: 1.1, caps: 1.2, force: 0, grey: 0, glit: 1 },
    clear:    { h: 11, k: 1, caps: 0.90, force: 0.6, grey: 0, glit: 1 },
    overcast: { h: 14, k: 0.95, caps: 0.88, force: 0.6, grey: 0.3, glit: 0 },
    rain:     { h: 19, k: 0.9, caps: 0.87, force: 0.8, grey: 0.38, glit: 0 },
    storm:    { h: 34, k: 0.75, caps: 0.83, force: 1, grey: 0.45, glit: 0 },
    fog:      { h: 6, k: 1, caps: 1, force: 0.4, grey: 0.4, glit: 0 },
  };
  const SW = [[0.0062, 0, 0.5], [0.0108, 0.62, 0.3], [0.0181, -0.5, 0.2]];     // [how close the waves, off the wind (rad), share]

  // (waves are never swung round: far from the map's corner the whole sea would run past. The old ones sink as the new ones rise.)
  const set = (X, wind) => SW.map(([k, off, sh]) => { const L = X.seaLook, a = wind + off, kk = k * L.k; return [Math.cos(a) * kk, Math.sin(a) * kk, -Math.sqrt(kk * 9.8 * 13) * 0.62, L.h * sh]; });
  const dir = a => [Math.cos(a), Math.sin(a)], none = l => l.map(w => [w[0], w[1], w[2], 0]);
  function waves(X, wind) { X.wave = set(X, wind); X.wave.push(...none(X.wave)); X.windDir = X.waterDir = X.waterTo = dir(wind); X.turning = null; X.turn = 0; }
  function windTurns(X, to) { if (X.turning) waves(X, X.turning.to); X.turning = { to, from: Math.atan2(X.windDir[1], X.windDir[0]), a: X.wave.slice(0, 3), b: set(X, to), t: 0 }; X.waterTo = dir(to); }
  function windStep(X, dt) {
    const T = X.turning; if (!T) return;
    T.t += dt / 9; if (T.t >= 1) { waves(X, T.to); return; }
    const k = T.t * T.t * (3 - 2 * T.t), d = Math.atan2(Math.sin(T.to - T.from), Math.cos(T.to - T.from));
    X.windDir = dir(T.from + d * k); X.turn = k * 1.02;                                             // (flags, smoke and rain do swing round)
    X.wave = T.a.map(w => [w[0], w[1], w[2], w[3] * (1 - k)]).concat(T.b.map(w => [w[0], w[1], w[2], w[3] * k]));
  }
  const swell = (X, x, z) => { let f = 0; for (const w of X.wave) f += w[3] * Math.sin(w[0] * x + w[1] * z + w[2] * X.t); return f; };

  // (no samples from the browser: it keeps four of every px of the screen, 13 of a phone's 37 ms a frame. The ships have them,
  // shipsIn, and the omens' scene, frame's whole)
  const context = canvas => canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  const LINE = [HEAD + 'in vec3 aP; in vec4 aC; uniform mat4 uVP; out vec4 vC; void main() { vC = aC; gl_Position = uVP * vec4(aP, 1.0); }', FHEAD + 'in vec4 vC; out vec4 o; void main() { o = vec4(vC.rgb, 1.0); }'];
  // What only hides: the water's and the land's shape without their paint; and a picture laid on the screen px for px.
  const NONE = FHEAD + 'out vec4 o; void main() { o = vec4(0.0); }', WATER0 = [WATER[0], NONE], LAND0 = [LAND.SRC(HEAD, FHEAD, LIB, FLIB)[0], NONE], DRY = LAND.SRC(HEAD, FHEAD, LIB, FLIB, true);
  const LAY = [HEAD + 'in vec2 aP; void main() { gl_Position = vec4(aP, 0.0, 1.0); }', FHEAD + 'uniform sampler2D uT; out vec4 o; void main() { o = texelFetch(uT, ivec2(gl_FragCoord.xy), 0); }'];
  // Its programs, the sky's and the omens' among them (omen-3d.js), begun long before a battle wants them: made as one
  // opened they had held the page still for 2.7 s the first time, 0.3 s after.
  let _warm = null;
  function warm(canvas) {
    const gl = _warm && _warm.gl.canvas === canvas && !_warm.gl.isContextLost() ? null : context(canvas);
    if (!gl) return _warm;
    const O = II.omen3d, W = _warm = Object.assign({ gl }, K().progsAhead(gl, [SPRITE_SRC(), WATER, SHIP, RIB, LAND.SRC(HEAD, FHEAD, LIB, FLIB), DRY, LINE, WATER0, LAND0, LAY, II.rts.sky3d.SRC].concat(O && O.stage ? O.stage.PROGS : [], O && O.PEOPLE.pontic ? O.PEOPLE.pontic.progs : [])));
    // (each taken once it is done: battle-rts-3d.js _take)
    const take = () => { if (W !== _warm || gl.isContextLost()) return; if (!W.done()) setTimeout(take, 700); else if (W.take()) setTimeout(take, 50); };
    setTimeout(take, 3000);
    return W;
  }
  function create(canvas, so) {
    const gl = context(canvas);
    if (!gl) return null;
    const k = K(), X = { canvas, gl, kit: k, t: 0, cam: { W: 0, H: 0 }, meshes: new Map() };
    const n = 20000, ix = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    X.idx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, X.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    const S = SPRITE_SRC();
    X.SPRITE = k.program(gl, S[0], S[1]);
    const P = X.P = { water: k.program(gl, ...WATER), ship: k.program(gl, ...SHIP), rib: k.program(gl, ...RIB), land: k.program(gl, ...DRY), shallows: k.program(gl, ...LAND.SRC(HEAD, FHEAD, LIB, FLIB)), line: k.program(gl, ...LINE), water0: k.program(gl, ...WATER0), land0: k.program(gl, ...LAND0), lay: k.program(gl, ...LAY) };
    // the sea's sheet: close squares about the camera, wider apart outward
    const N = 120, g = i => Math.sign(i) * (13 * Math.abs(i) + 0.022 * Math.pow(Math.abs(i), 3)), vs = new Float32Array((2 * N + 1) ** 2 * 2), id = new Uint32Array((2 * N) ** 2 * 6);
    let o = 0;
    for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) { vs[o++] = g(i); vs[o++] = g(j); }
    o = 0;
    // (in blocks of BLOCK squares a side, so that those out of the view can be left out: battle-rts-3d-cull.js)
    for (let J = 0; J < 2 * N; J += BLOCK) for (let I = 0; I < 2 * N; I += BLOCK) for (let j = J; j < J + BLOCK; j++) for (let i = I; i < I + BLOCK; i++) { const a = j * (2 * N + 1) + i, b = a + 2 * N + 1; id.set([a, a + 1, b + 1, a, b + 1, b], o); o += 6; }
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, id, gl.STATIC_DRAW);
    { const p = new Float32Array(vs.length / 2 * 3); for (let i = 0; i < vs.length / 2; i++) { p[i * 3] = vs[i * 2]; p[i * 3 + 2] = vs[i * 2 + 1]; } X.seaIn = CULL.boxes(p, 3, id, BLOCK * BLOCK * 6); for (let i = 1; i < X.seaIn.b.length; i += 3) X.seaIn.b[i] = i % 6 === 1 ? -80 : 80; }   // (the swell's height)
    const sheet = k.buffer(gl, vs), square = k.buffer(gl, new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1])), aP = [['aP', 2, 0]];
    X.seaVa = k.vao(gl, P.water, sheet, aP, 2, ib); X.sea0Va = k.vao(gl, P.water0, sheet, aP, 2, ib); X.seaN = id.length;
    X.farVa = k.vao(gl, P.water, square, aP, 2, X.idx); X.layVa = k.vao(gl, P.lay, square, aP, 2, X.idx);
    // the water's chance (always the same)
    const chance = new Uint8Array(NOISE * NOISE); let q = 7; for (let i = 0; i < chance.length; i++) chance[i] = (q = q * 16807 % 2147483647) / 2147483647 * 256;
    X.noise = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, X.noise); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, NOISE, NOISE, 0, gl.RED, gl.UNSIGNED_BYTE, chance); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(a => gl.texParameteri(gl.TEXTURE_2D, a, gl.LINEAR));
    // what is written afresh each frame
    X.sprData = new Float32Array(9000 * 4 * k.SPRITE_N); X.sprBuf = k.buffer(gl, X.sprData, true); X.sprVa = k.vao(gl, X.SPRITE, X.sprBuf, k.SPRITE_ATTRS, k.SPRITE_N, X.idx);
    X.ribData = new Float32Array(26000 * 6 * 6); X.ribBuf = k.buffer(gl, X.ribData, true); X.ribVa = k.vao(gl, P.rib, X.ribBuf, [['aP', 2, 0], ['aS', 2, 2], ['aK', 1, 4], ['aD', 1, 5]], 6, null);
    X.linData = new Float32Array(9000 * 14); X.linBuf = k.buffer(gl, X.linData, true); X.linVa = k.vao(gl, P.line, X.linBuf, [['aP', 3, 0], ['aC', 4, 3]], 7, null);
    look(X, so);
    return X;
  }
  // The hour, the weather, the sea: the sky (the field's), the ramp, the swell, the land along a coast or a strait (battle-sea-land.js).
  function look(X, so) {
    const gl = X.gl;
    X.so = so; X.cam.W = so.w; X.cam.H = so.h;
    II.rts.sky3d.build(X, { S: { world: { w: X.cam.W, h: X.cam.H } } }, { sceneTerrain: 'med', season: so.season || 'Summer', light: so.light, weather: so.weather === 'calm' || so.weather === 'clear' ? undefined : so.weather, seed: so.seed });
    X.seaLook = LOOK[so.weather] || LOOK.clear;
    const top = X.sky.top, G = X.seaLook.grey, grey = X.sky.hor.map((v, i) => (v * 0.45 + top[i] * 0.35));
    X.ramp = new Float32Array(24);
    (RAMPS[so.sea === 'strait' ? 'coast' : so.sea] || RAMPS.open).forEach((h, i) => hex(h).forEach((v, j) => { X.ramp[i * 3 + j] = v + (grey[j] * (0.45 + 0.11 * i) - v) * G; }));
    X.skyIn = X.sky.hor.map((v, i) => v * 0.6 + top[i] * 0.4);
    waves(X, so.wind);
    LAND.build(X, so);
  }
  function mesh(X, m) {
    let g = X.meshes.get(m);
    if (!g) {
      const k = X.kit, gl = X.gl, ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.ix, gl.STATIC_DRAW);
      g = { va: k.vao(X.gl, X.P.ship, k.buffer(X.gl, m.data), [['aP', 3, 0], ['aN', 3, 3], ['aC', 3, 6], ['aT', 3, 9], ['aX', 3, 12]], 15, ib), n: m.n, shut: m.shut, rough: m.rough }; X.meshes.set(m, g); }
    return g;
  }

  // The picture's lowest row (px from the foot) where the near water's sheet can end: below it the sheet covers all, so what
  // lies behind needn't be painted there. at: the sheet's middle; its rim lies at 0, the swell being calmed out there. 0: not known.
  const CULL = II.rts.cull3d, BLOCK = 12, SHADE = 220;
  const RIM = 13 * 120 + 0.022 * 120 ** 3, REACH = 39900;           // (the sheet's half side, create's g; the near view's end, camera3d matrices)
  function waterTop(VP, at, h) {
    const clip = (x, z) => [VP[0] * x + VP[8] * z + VP[12], VP[1] * x + VP[9] * z + VP[13], VP[3] * x + VP[11] * z + VP[15]];
    let low = Infinity;
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => clip(at[0] + i * RIM, at[1] + j * RIM));
    // each side of the sheet, as much of it as lies within the picture's sides and the near view's reach
    const cuts = [p => p[2] - 1, p => REACH - p[2], p => p[2] + p[0], p => p[2] - p[0]];
    for (let i = 0; i < 4; i++) {
      const a = c[i], d = c[(i + 1) % 4]; let t0 = 0, t1 = 1;
      for (const f of cuts) { const u = f(a), v = f(d); if (u < 0 && v < 0) { t0 = 1; t1 = 0; break; } if (u < 0) t0 = Math.max(t0, u / (u - v)); else if (v < 0) t1 = Math.min(t1, u / (u - v)); }
      if (t0 <= t1) for (const t of [t0, t1]) low = Math.min(low, (a[1] + (d[1] - a[1]) * t) / (a[2] + (d[2] - a[2]) * t));
    }
    // the reach's own end, at the picture's two sides
    for (const side of [-1, 1]) {
      const A = VP[3], B = VP[11], C = REACH - VP[15], D = VP[0], E = VP[8], F = side * REACH - VP[12], det = A * E - B * D;
      if (Math.abs(det) < 1e-9) return 0;
      const x = (C * E - B * F) / det, z = (A * F - C * D) / det;
      if (Math.abs(x - at[0]) <= RIM && Math.abs(z - at[1]) <= RIM) low = Math.min(low, clip(x, z)[1] / REACH);
    }
    return low === Infinity ? 0 : Math.max(0, Math.min(h, Math.floor((low * 0.5 + 0.5) * h) - 3));
  }

  // The size of the picture: the screen's own pixels (II.utils.screenDpr: a phone's page is laid out wider than its screen); the mirror's is half of it.
  function fit(X) {
    const gl = X.gl, cv = X.canvas, dpr = Math.min(2, II.utils.screenDpr()), w = Math.max(2, Math.round(cv.clientWidth * dpr)), h = Math.max(2, Math.round(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h || !X.refl) {
      cv.width = w; cv.height = h;
      const rw = w >> 1, rh = h >> 1;
      if (X.refl) { gl.deleteTexture(X.refl.t); gl.deleteRenderbuffer(X.refl.d); gl.deleteFramebuffer(X.refl.f); }
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, rw, rh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(a => gl.texParameteri(gl.TEXTURE_2D, a, gl.CLAMP_TO_EDGE)); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(a => gl.texParameteri(gl.TEXTURE_2D, a, gl.NEAREST));
      const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, rw, rh);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      X.refl = { t, d, f, w: rw, h: rh };
    }
    return { w, h, dpr };
  }

  // ── Four samples a px where they show ── (the ships, their oars and ropes, the men, the smoke, the arrows; in the omens' scene
  // everything). Drawn into a picture of their own, only over the part of the screen they lie in, then laid over the rest. solid(): the
  // water and the land drawn into its depth first, so they hide what lies behind them.
  function four(X, w, h) {
    const gl = X.gl; let T = X.four;
    if (T && T.w === w && T.h === h) return T;
    if (T) { [T.c, T.d].forEach(r => gl.deleteRenderbuffer(r)); [T.f, T.g].forEach(f => gl.deleteFramebuffer(f)); gl.deleteTexture(T.t); }
    T = X.four = { w, h, f: gl.createFramebuffer(), g: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer(), t: gl.createTexture() };
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.f);
    [[T.c, gl.RGBA8, gl.COLOR_ATTACHMENT0], [T.d, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([r, kind, at]) => { gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, kind, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); });
    gl.bindTexture(gl.TEXTURE_2D, T.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(a => gl.texParameteri(gl.TEXTURE_2D, a, gl.NEAREST));
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.g); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.t, 0);
    return T;
  }
  // The part of the screen they lie in ([x0, y0, x1, y1], px from its foot), or null: none on it.
  function lieIn(X, sc, m, w, h, ropes) {
    const V = m.VP, R = [Infinity, Infinity, -Infinity, -Infinity]; let all = false;
    // (px, py: how far about the point, in the world's px as the pictures' corners are)
    const pt = (x, y, z, a, b) => {
      const c = V[3] * x + V[7] * y + V[11] * z + V[15]; if (c < 1) { all = true; return; }
      const s = m.P[5] * h * 0.5 / c, X0 = ((V[0] * x + V[4] * y + V[8] * z + V[12]) / c * 0.5 + 0.5) * w + a * s, Y0 = ((V[1] * x + V[5] * y + V[9] * z + V[13]) / c * 0.5 + 0.5) * h + b * s;
      if (X0 < R[0]) R[0] = X0; if (X0 > R[2]) R[2] = X0; if (Y0 < R[1]) R[1] = Y0; if (Y0 > R[3]) R[3] = Y0;
    };
    for (const s of sc.ships) {
      const g = s.mesh; if (!g.far) { let r = 0; for (let i = 0; i < g.data.length; i += 15) r = Math.max(r, g.data[i] ** 2 + g.data[i + 1] ** 2 + g.data[i + 2] ** 2); g.far = Math.sqrt(r) * 1.05 + 12; }
      const k = Math.max(Math.hypot(s.m[0], s.m[1], s.m[2]), Math.hypot(s.m[8], s.m[9], s.m[10])) * g.far;
      for (let i = 0; i < 8; i++) pt(s.m[12] + (i & 1 ? k : -k), s.m[13] + (i & 2 ? k : -k), s.m[14] + (i & 4 ? k : -k), 0, 0);
      if (all) return [0, 0, w, h];
    }
    const N = X.kit.SPRITE_N, S = X.sprData, L = X.linData;
    for (let i = 0, n = sc.sprites * 4 * N; i < n; i += N) { if (V[3] * S[i] + V[7] * S[i + 1] + V[11] * S[i + 2] + V[15] < 1) continue; pt(S[i], S[i + 1], S[i + 2], S[i + 3] * 1.03, S[i + 4] * 1.03); }
    ropes.forEach(([a, b]) => { for (let i = a * 7; i < b * 7 && !all; i += 7) pt(L[i], L[i + 1], L[i + 2], 0, 0); });
    if (all) return [0, 0, w, h];
    const r = [Math.max(0, Math.floor(R[0]) - 3), Math.max(0, Math.floor(R[1]) - 3), Math.min(w, Math.ceil(R[2]) + 3), Math.min(h, Math.ceil(R[3]) + 3)];
    return r[2] > r[0] && r[3] > r[1] ? r : null;
  }
  // Its samples made one, and laid on the screen (whole: all of it, in place of what is there).
  function layOver(X, T, R, whole) {
    const gl = X.gl, p = X.P.lay;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.g);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(R[0], R[1], R[2] - R[0], R[3] - R[1]);
    gl.blitFramebuffer(...R, ...R, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(p.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.t); gl.uniform1i(p.u.uT, 0);
    gl.disable(gl.DEPTH_TEST); if (whole) gl.disable(gl.BLEND); else { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    gl.bindVertexArray(X.layVa); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, 0);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null);
  }
  /** The omens' scene drawn over a frame with a rite (battle-sea.js): that frame laid on the screen. */
  function done(X) { const T = X.whole; if (!T) return; X.whole = null; layOver(X, T, [0, 0, T.w, T.h], true); }

  // One frame. sc: { dt, ships: [{ mesh, m (its matrix), stroke, amp, fold, oars, windL, flagA, flagB, burn, seed, under }],
  //   rite (the omens in 3D while they have the eye and the hour: omen-3d.js), sprites (floats written to X.sprData), sheet, sheetSize, ribs (vertices written to X.ribData), lines (vertices),
  //   rain ([from, to]: which of the lines are the rain's, over all the picture) }
  function frame(X, cam, sc) {
    const gl = X.gl, { w, h, dpr } = fit(X), P = X.P;
    X.t += sc.dt;
    cam.vw = X.canvas.clientWidth; cam.vh = X.canvas.clientHeight; cam.dpr = dpr;
    const m = C3.matrices(cam, w, h);
    if (sc.rite) sc.rite.look(sc.dt);
    if (!sc.rite || !sc.rite.alone) II.rts.sky3d.tick(X, sc.dt);
    const lk = X.look, light = lk.light.map(v => v * (X.flash || 1)), up = cam.m.eye[1];
    const hzK = Math.max(lk.hzMin, 1 - 0.45 * Math.min(1, up / 9000));
    const base = (p, VP) => {
      const u = p.u;
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(u.uVP, false, VP);
      gl.uniform3fv(u.uEye, m.eye); gl.uniform3fv(u.uHaze, lk.haze); gl.uniform3fv(u.uLight, light); gl.uniform3fv(u.uSun, lk.sun);
      gl.uniform4f(u.uHz, lk.hz.clear, lk.hz.haze, lk.hz.steps, lk.hz.full); gl.uniform1f(u.uHzK, hzK); gl.uniform1f(u.uT, X.t);
      if (u['uSw[0]']) gl.uniform4fv(u['uSw[0]'], X.wave.flat());
      return u;
    };
    const ships = (mode, VP) => {
      const u = base(P.ship, VP);
      gl.uniform1i(u.uMode, mode); gl.uniform3f(u.uDeep, X.ramp[0] * 0.8, X.ramp[1] * 0.8, X.ramp[2] * 0.8);
      sc.ships.forEach(s => {
        // (a shadow seen so flat, from so far, that it is a px deep, or little more, of its thin dots: SHADE, a ship's breadth with its oars)
        if (mode === 2) { const d = Math.hypot(s.m[12] - m.eye[0], s.m[14] - m.eye[2]); if (SHADE * m.eye[1] / d * m.P[5] * h * 0.5 / d < 1.5) return; }
        const g = mesh(X, s.mesh);
        gl.uniformMatrix4fv(u.uM, false, s.m);
        gl.uniform1f(u.uStroke, s.stroke); gl.uniform1f(u.uStrokeS, s.strokeS == null ? s.stroke : s.strokeS); gl.uniform1f(u.uAmpP, s.amp); gl.uniform1f(u.uAmpS, s.ampS == null ? s.amp : s.ampS); gl.uniform1f(u.uFold, s.fold); gl.uniform1f(u.uOarP, s.oarP); gl.uniform1f(u.uOarS, s.oarS); gl.uniform4fv(u['uHole[0]'], s.holes || NOHOLE);
        gl.uniform2fv(u.uWindL, s.windL); gl.uniform3fv(u.uFlagA, s.flagA); gl.uniform3fv(u.uFlagB, s.flagB);
        gl.uniform1f(u.uBurn, s.burn); gl.uniform1i(u.uSeed, s.seed);
        // (what is shut without its backs — mirrored, it is turned inside out —, then what is open whole)
        gl.bindVertexArray(g.va);
        const shut = mode === 2 ? g.rough[0] : g.shut, open = mode === 2 ? g.rough[1] : g.n - g.shut;          // (its shadow, one dark shape: without its fine parts)
        if (shut) { gl.enable(gl.CULL_FACE); gl.cullFace(mode === 1 ? gl.FRONT : gl.BACK); gl.drawElements(gl.TRIANGLES, shut, gl.UNSIGNED_INT, 0); gl.disable(gl.CULL_FACE); }
        if (open) gl.drawElements(gl.TRIANGLES, open, gl.UNSIGNED_INT, g.shut * 4);
      });
    };
    gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.activeTexture(gl.TEXTURE0);
    // the ships mirrored, for the water to show
    gl.bindFramebuffer(gl.FRAMEBUFFER, X.refl.f); gl.viewport(0, 0, X.refl.w, X.refl.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (sc.mirror !== false) ships(1, m.VP);
    // (the omens' scene with four samples a px, all of it, till done(): it stands close before the eye, and is drawn over this)
    X.whole = sc.rite ? four(X, w, h) : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, X.whole ? X.whole.f : null); gl.viewport(0, 0, w, h);
    gl.clearColor(lk.haze[0], lk.haze[1], lk.haze[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // (the sheet of the near water: by its paint, or its shape alone)
    // (the omens on a deck: what the deck will cover, from the picture's foot up, is left out — foot px of it)
    const foot = X.whole && sc.rite.sea && sc.rite.sea.hides ? Math.min(h - 1, sc.rite.sea.hides(h)) : 0, seen = VP => (foot ? through(VP, [0, foot, w, h]) : VP);
    const sheetAt = [0, 2].map(i => Math.round(m.eye[i] * 0.5 + (i ? cam.tz : cam.tx) * 0.5 >> 5) * 32);
    const water = (VP, big) => {
      const u = base(P.water, VP);
      gl.uniform1f(u.uBig, big ? 380000 : 1); gl.uniform3fv(u.uShore, X.land ? X.land.shore : [X.cam.H, 0, 0]); gl.uniform3f(u.uField, X.cam.W, X.cam.H, sc.border || 0); gl.uniform2f(u.uAt, big ? m.eye[0] : sheetAt[0], big ? m.eye[2] : sheetAt[1]);
      gl.uniform3fv(u['uRamp[0]'], X.ramp); gl.uniform3f(u.uFoam, 0.91, 0.95, 0.955); gl.uniform3fv(u.uSunC, X.sky.sunC); gl.uniform3fv(u.uSky, X.skyIn);
      gl.uniform2fv(u.uWind, X.waterDir); gl.uniform2fv(u.uWind2, X.waterTo); gl.uniform1f(u.uTurn, X.turn); gl.uniform2f(u.uVpx, w, h); gl.uniform1f(u.uCaps, X.seaLook.caps); gl.uniform1f(u.uForce, X.seaLook.force); gl.uniform1f(u.uGlit, X.sky.sunR ? X.seaLook.glit : 0);
      gl.uniform1i(u.uNoise, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, X.noise); gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, X.refl.t);
      if (big) { gl.bindVertexArray(X.farVa); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, 0); }
      else { gl.bindVertexArray(X.seaVa); CULL.draw(gl, X.seaIn, X.seaN, moved(seen(VP))); }
    };
    // (a view as the sheet's own places are counted: from its middle)
    const moved = VP => { const v = Float32Array.from(VP); for (let r = 0; r < 4; r++) v[12 + r] += VP[r] * sheetAt[0] + VP[8 + r] * sheetAt[1]; return v; };
    // R: the part of the screen it is wanted in — only what lies there is sent
    const through = (VP, R) => {
      const sx = w / (R[2] - R[0]), sy = h / (R[3] - R[1]), ox = -((R[0] + R[2]) / w - 1) * sx, oy = -((R[1] + R[3]) / h - 1) * sy, V = Float32Array.from(VP);
      for (let c = 0; c < 4; c++) { V[c * 4] = VP[c * 4] * sx + VP[c * 4 + 3] * ox; V[c * 4 + 1] = VP[c * 4 + 1] * sy + VP[c * 4 + 3] * oy; }
      return V;
    };
    const solid = R => {
      const V = through(m.VP, R);
      const u = base(P.water0, m.VP); gl.uniform1f(u.uBig, 1); gl.uniform2f(u.uAt, sheetAt[0], sheetAt[1]);
      if (u.uShore) gl.uniform3fv(u.uShore, X.land ? X.land.shore : [X.cam.H, 0, 0]); if (u.uField) gl.uniform3f(u.uField, X.cam.W, X.cam.H, sc.border || 0);
      gl.colorMask(false, false, false, false);
      gl.bindVertexArray(X.sea0Va); CULL.draw(gl, X.seaIn, X.seaN, moved(V));
      if (X.land) LAND.solid(X, base(P.land0, m.VP), V);
      gl.colorMask(true, true, true, true);
    };
    const pictures = (VP, far) => {
      const u = X.SPRITE.u;
      gl.useProgram(X.SPRITE.p);
      gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform2f(u.uVp, w, h); gl.uniform1f(u.uPy, m.P[5]); gl.uniform3fv(u.uEye, m.eye);
      gl.uniform3fv(u.uHaze, lk.haze); gl.uniform3fv(u.uLight, light); gl.uniform4f(u.uHz, lk.hz.clear, lk.hz.haze, lk.hz.steps, lk.hz.full); gl.uniform1f(u.uHzK, far ? 0 : hzK);
    };
    // far off: the sky, its clouds, the sea to the horizon, the land's mountains
    gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
    // (the sky only as far down as it can be seen: the near water covers the rest)
    const top = m.VPf ? waterTop(m.VP, sheetAt, h) : 0, sky0 = Math.max(top, foot);
    if (sky0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, sky0, w, h - sky0); }
    if (sky0 < h) II.rts.sky3d.draw(X, m);
    if (foot) gl.scissor(0, foot, w, h - foot); else gl.disable(gl.SCISSOR_TEST);
    if (m.VPf) {
      pictures(m.VPf, true); if (sc.rite) sc.rite.clouds(); II.rts.sky3d.clouds(X, sc.dt); II.rts.sky3d.bolt(X);
      water(m.VPf, true);
      if (X.land) { gl.enable(gl.DEPTH_TEST); gl.depthMask(true); LAND.draw(X, p => base(p, m.VPf), seen(m.VPf)); gl.clear(gl.DEPTH_BUFFER_BIT); }
    }
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    // (the land first: the water behind it is then passed over, not worked out and painted over)
    if (X.land) LAND.draw(X, p => base(p, m.VP), seen(m.VP));
    water(m.VP, false);
    if (X.land) { pictures(m.VP, false); LAND.trees(X, seen(m.VP)); }
    // on it: shadows, foam, marks
    gl.depthMask(false);
    ships(2, m.VP);
    if (sc.ribs) {
      const u = base(P.rib, m.VP);
      gl.uniform3f(u.uFoam, 0.925, 0.965, 0.97); gl.uniform3f(u.uSpray, 0.66, 0.80, 0.84);
      gl.bindBuffer(gl.ARRAY_BUFFER, X.ribBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, X.ribData, 0, sc.ribs * 6);
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.bindVertexArray(X.ribVa); gl.drawArrays(gl.TRIANGLES, 0, sc.ribs);
      gl.disable(gl.BLEND);
    }
    gl.depthMask(true);
    // the ships and what is on them, in their own picture (four); the rain, which falls over all of it, also where they aren't
    const rain = sc.rain && sc.rain[1] > sc.rain[0] ? sc.rain : null, ropes = rain ? [[0, rain[0]], [rain[1], sc.lines]] : [[0, sc.lines]];
    const part = X.whole ? null : lieIn(X, sc, m, w, h, ropes), T = part && four(X, w, h);
    if (T) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.enable(gl.SCISSOR_TEST); gl.scissor(part[0], part[1], part[2] - part[0], part[3] - part[1]);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      solid(part);
    }
    ships(0, m.VP);
    if (sc.lines) {
      gl.useProgram(P.line.p); gl.uniformMatrix4fv(P.line.u.uVP, false, m.VP);
      gl.bindBuffer(gl.ARRAY_BUFFER, X.linBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, X.linData, 0, sc.lines * 7);
      gl.bindVertexArray(X.linVa); gl.drawArrays(gl.LINES, 0, sc.lines);
    }
    if (sc.sprites) {
      pictures(m.VP, false);
      gl.bindTexture(gl.TEXTURE_2D, sc.sheet); gl.uniform2fv(X.SPRITE.u.uTexSize, sc.sheetSize);
      gl.bindBuffer(gl.ARRAY_BUFFER, X.sprBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, X.sprData, 0, sc.sprites * 4 * X.kit.SPRITE_N);
      gl.bindVertexArray(X.sprVa); gl.drawElements(gl.TRIANGLES, sc.sprites * 6, gl.UNSIGNED_INT, 0);
    }
    if (foot) gl.disable(gl.SCISSOR_TEST);
    if (T) layOver(X, T, part);
    if (rain && !X.whole) {
      const a = part || [0, 0, 0, 0];
      gl.useProgram(P.line.p); gl.uniformMatrix4fv(P.line.u.uVP, false, m.VP); gl.bindVertexArray(X.linVa); gl.enable(gl.SCISSOR_TEST);
      [[0, 0, w, a[1]], [0, a[3], w, h], [0, a[1], a[0], a[3]], [a[2], a[1], w, a[3]]].forEach(([x0, y0, x1, y1]) => { if (x1 > x0 && y1 > y0) { gl.scissor(x0, y0, x1 - x0, y1 - y0); gl.drawArrays(gl.LINES, rain[0], rain[1] - rain[0]); } });
      gl.disable(gl.SCISSOR_TEST);
    }
    gl.bindVertexArray(null);
    return m;
  }

  // The field's pictures' program, as battle-rts-3d.js has it (its source is its own: read back from what it declared).
  const SPRITE_SRC = () => [`#version 300 es
in vec3 aFoot; in vec2 aCorner; in vec2 aUv; in float aFade; in vec4 aCol; in float aOrder;
uniform mat4 uVP; uniform vec2 uVp; uniform float uPy, uHzK; uniform vec4 uHz; uniform vec3 uEye;
out vec2 vUv; out float vFog; out float vFade; out vec4 vCol;
void main() {
  vec3 f = aFoot + normalize(uEye - aFoot) * aOrder; vec4 c = uVP * vec4(f, 1.0);
  if (c.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 px = (c.xy / c.w * 0.5 + 0.5) * uVp; float s = uPy * uVp.y * 0.5 / c.w;
  gl_Position = vec4(((px + aCorner * s) / uVp * 2.0 - 1.0) * c.w, c.z - 0.00002 * c.w, c.w);
  vUv = aUv; vFade = aFade; vCol = aCol;
  vFog = min(1.0, (1.0 - exp(-max(0.0, distance(aFoot, uEye) - uHz.x) / uHz.y)) / uHz.w) * uHzK;
}`, `#version 300 es
precision highp float;
uniform sampler2D uT; uniform vec3 uHaze, uLight; uniform vec4 uHz; uniform vec2 uTexSize; in vec2 vUv; in float vFog; in float vFade; in vec4 vCol; out vec4 o;
float bayer(vec2 p) { int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)), a = x ^ y; return (float((a & 1) * 8 + (y & 1) * 4 + ((a >> 1) & 1) * 2 + ((y >> 1) & 1)) + 0.5) / 16.0; }
void main() {
  bool fill = vCol.a > 0.0; vec4 t = fill ? vec4(vCol.rgb, 1.0) : texture(uT, vUv);
  if (t.a < 0.45) discard;
  if (vFade < 0.999 && bayer(fill ? gl_FragCoord.xy : floor(vUv * uTexSize)) > vFade) discard;
  float s = vFog * uHz.z, k = floor(s), f = (k + (bayer(gl_FragCoord.xy + 3.0) < (s - k - 0.7) / 0.3 ? 1.0 : 0.0)) / uHz.z;
  o = vec4(mix(t.rgb * (vCol.a < -0.5 ? vec3(1.0) : uLight), uHaze, f), 1.0);
}`];

  II.seaBattle = Object.assign(II.seaBattle || {}, { water: { LOOK, warm, create, look, windTurns, windStep, swell, frame, done, hex } });
})();

;
// js/battle-sea-men.js
/* ============================================================================
 * battle-sea-men.js — the men of the 3D sea battle (docs/features/naval-v3.md): their posts, and the fights on the decks. The rules
 * say how many are left on each side; here is how it looks. II.seaBattle.men.
 *
 * Every rope between two ships (the rules' S.ties) has its own fight or, between friends, its own crossing. Planks drop, and the
 * boarders cross them one after another. On the enemy's deck the two sides stand in two lines facing each other across a moving
 * line, in files: only the front man of a file fights, with the man before him; when he falls the next steps up. The line moves
 * over the deck as one side wins; a ship boarded from both sides fights on both rails. A man falls where he stands and lies
 * there; a blow that kills is one you saw land. Men from a friend tied outside walk over the deck between to join in.
 * create({ X, at, into, viewOf, part, drop }) → { crew(v), frame(views, ties, dt), jolt, frameOf, ends, railOf }
 * ==========================================================================*/
(function () {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rand = Math.random;
  const RUN = 46, WALK = 26;
  // a file from the next, a rank from the next, half the space between two fighting; in 2D, where a man is 3 px wide, more of it and fewer men
  const CLOSE = { GAP: 17, RANK: 13, TOUCH: 8, files: 9, deep: 4 }, OPEN = { GAP: 31, RANK: 24, TOUCH: 17, files: 6, deep: 2 };

  function create(K) {
    const X = () => K.X(), space = () => (X().flat ? OPEN : CLOSE);

    // ── His post on his own ship ──
    function crew(v) {
      const cls = v.s.type === 'missile' ? 'arc' : 'heavy';
      return v.m.roofs.map(r => [r, 'arc', true]).concat(v.m.spots.map((p, i) => [p, cls === 'arc' ? 'arc' : i % 7 === 6 ? 'arc' : 'heavy', false]))
        .map(([p, c, up], i) => ({ home: v, on: v, spot: p, up, x: p.x, y: p.y, z: p.z, cls: c, t: rand() * 5, dead: 0, dir: rand(), i, gx: v.c, gz: v.sn, off: 0, fr: null, frT: 0, walk: false }));
    }
    const look = (m, dx, dz) => { const l = Math.hypot(dx, dz) || 1; m.gx = dx / l; m.gz = dz / l; };
    const lookOn = (m, v, a, b) => look(m, v.c * a - v.sn * b, v.sn * a + v.c * b);
    const pose = (m, fr, t) => { m.fr = fr; m.frT = t; };
    const railOf = (v, x, s) => s * (v.m.side(x) - 3);

    // He walks over the deck he is on toward (x, z) of it: true when he is there.
    function go(m, x, z, dt, sp) {
      const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz);
      if (!m.up) m.y = m.on.m.deckY(m.x);
      if (d < 1.2) { m.walk = false; return true; }
      const k = Math.min(1, sp * dt / d);
      m.x += dx * k; m.z += dz * k; m.walk = d > 2.5;
      if (m.walk) lookOn(m, m.on, dx, dz);
      return d < 4;
    }

    function fall(v, m, over) {
      if (m.dead) return;
      if (over) {
        m.dead = 99;
        const w = K.at(m.on, m.x, m.y, m.z), s = Math.sign(m.z) || 1;
        K.part({ k: 'man', x: w[0], y: w[1], z: w[2], vx: -m.on.sn * s * 40, vy: 34, vz: m.on.c * s * 40, g: 130, life: 14, fid: v.fid, cls: m.cls, swim: 0 });
      } else { m.dead = 0.001; m.walk = false; m.lean = rand() < 0.5 ? -1 : 1; }
    }

    // ── A fight: a the ship that threw the hooks, b the one boarded ──
    function begin(a, b, mode) {
      const friend = a.s.side === b.s.side, inB = K.into(b, [a.mat[12], 0, a.mat[14]]), inA = K.into(a, [b.mat[12], 0, b.mat[14]]), F = { a, b, mode, t0: X().t, sb: inB[2] >= 0 ? 1 : -1, sa: inA[2] >= 0 ? 1 : -1, line: 14, next: 0, friend, sent: 0 };
      let xb;
      if (mode === 'bow') {
        // over the bow held in the side (whichever of the two it is)
        const r = a.s.imp ? a : b, o = r === a ? b : a, tip = K.at(r, r.m.L * 0.46, 30, 0), q = K.into(o, tip);
        if (r === a) { xb = clamp(q[0], -b.m.L * 0.3, b.m.L * 0.34); F.sb = Math.sign(q[2]) || 1; } else { xb = b.m.L * 0.3; F.sb = Math.sign(K.into(b, [a.mat[12], 0, a.mat[14]])[2]) || 1; }
      } else xb = clamp(inB[0] * 0.5, -b.m.L * 0.2, b.m.L * 0.24);
      // the files, where the deck is clear of towers and awnings
      const n = mode === 'bow' ? Math.min(5, space().files) : space().files, xs = [];
      for (let k = 0; k < 40 && xs.length < n; k++) { const x = xb + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * space().GAP; if (Math.abs(x) < b.m.L * 0.36 && b.m.free(x) && b.m.HB(x) > 20) xs.push(x); }
      xs.sort((p, q) => p - q);
      F.files = friend ? [] : xs.map(x => ({ x, A: [], D: [], t: rand() * 0.6, ph: 'rest', who: null }));
      const mid = xs.length ? (xs[0] + xs[xs.length - 1]) / 2 : xb, span = xs.length ? (xs[xs.length - 1] - xs[0]) / 2 : 0;
      F.planks = (mode === 'bow' ? [0] : [-0.72, 0, 0.72]).map(k => { const x = mid + span * k; return { x, busy: 0, drop: rand() * 0.35, xa: 0, za: 0 }; });
      F.planks.forEach(p => {
        const w = K.at(b, p.x, 0, railOf(b, p.x, F.sb)), q = K.into(a, w);
        p.xa = clamp(q[0], -a.m.L * 0.38, a.m.L * 0.42); p.za = railOf(a, p.xa, F.sa);
      });
      return F;
    }
    // A plank's two ends in the world now, and how far it has dropped.
    const ends = (F, p) => [K.at(F.a, p.xa, F.a.m.deckY(p.xa) + 3, p.za), K.at(F.b, p.x, F.b.m.deckY(p.x) + 3, railOf(F.b, p.x, F.sb)), clamp((X().t - F.t0 - p.drop) / 0.55, 0, 1)];

    function fill(F, side, rows) {
      const v = side === 'A' ? F.a : F.b, pool = v.men.filter(m => !m.dead && !m.file && !m.cross && !m.up && (m.cls === 'heavy' || v.s.type === 'missile'));
      for (let r = 0; r < rows; r++) F.files.forEach(f => {
        if (f[side].length > r || !pool.length) return;
        const at = K.at(F.b, f.x, 0, 0);
        let bi = 0, bd = 1e9;
        pool.forEach((m, i) => { const w = K.at(m.on, m.x, 0, m.z), d = Math.hypot(w[0] - at[0], w[2] - at[2]); if (d < bd) { bd = d; bi = i; } });
        const m = pool.splice(bi, 1)[0];
        m.file = f; f[side].push(m);
      });
      // a file with nobody left takes the last man of the longest
      F.files.forEach(f => { if (f[side].length) return; const l = F.files.reduce((p, q) => (q[side].length > p[side].length ? q : p)); if (l[side].length > 1) { const m = l[side].pop(); m.file = f; f[side].push(m); } });
    }

    // In 2D tied hulls are drawn further apart, after the planks are laid: their outer ends go along the rail with them.
    function slide(F, dt) { F.planks.forEach(p => { const x = clamp(K.into(F.a, K.at(F.b, p.x, 0, railOf(F.b, p.x, F.sb)))[0], -F.a.m.L * 0.38, F.a.m.L * 0.42); p.xa += clamp(x - p.xa, -70 * dt, 70 * dt); p.za = railOf(F.a, p.xa, F.sa); }); }

    function stepFight(F, dt) {
      const { a, b, sb, sa } = F, nb = Math.max(1, b.fights.filter(G => !G.friend).length), na = Math.max(1, a.fights.filter(G => !G.friend).length), ma = a.s.marines / na, mb = b.s.marines / nb, share = ma / Math.max(0.001, ma + mb);
      F.files.forEach(f => ['A', 'D'].forEach(k => { f[k] = f[k].filter(m => !m.dead && m.home.s.state === 'lock' && m.file === f); }));
      if ((F.next -= dt) <= 0) { F.next = 0.4; const n = Math.max(1, F.files.length), up = v => v.men.filter(m => !m.dead && !m.up).length; fill(F, 'A', clamp(Math.ceil(up(a) * 0.8 / n / na), 1, space().deep)); fill(F, 'D', clamp(Math.ceil(up(b) * 0.9 / n / nb), 1, Math.min(space().deep, nb > 1 ? 2 : 3))); }
      const mid = F.files.length ? F.files[F.files.length >> 1].x : 0, wide = (b.m.side(mid) + b.m.HB(mid)) * (nb > 1 ? 0.6 : 1);          // (boarded from both sides: each line has half the deck)
      const want = 16 + clamp((share - 0.3) / 0.55, 0, 1) * (wide - 46);
      F.line += clamp(want - F.line, -5 * dt, 5 * dt);
      const zOf = (x, w) => sb * (b.m.side(x) - w);
      const landed = F.files.some(f => f.A.some(m => m.on === b));
      F.files.forEach((f, c) => {
        // the garrison: in its file behind the line, a little back from the rail until the first boarder lands
        f.D.forEach((m, r) => {
          const w = Math.min(F.line + space().TOUCH + (landed ? 0 : 10) + r * space().RANK, (b.m.side(f.x) + b.m.HB(f.x)) * (nb > 1 ? 0.5 : 1) - 5 + (nb > 1 ? 8 : 0));
          m.there = go(m, f.x + (r % 2 ? 3 : 0), zOf(f.x, w), dt, RUN);
          if (!m.walk) lookOn(m, b, 0, sb);
        });
        f.A.forEach((m, r) => {
          const w = F.line - space().TOUCH - r * space().RANK;
          if (m.on === b && !m.hop) { m.there = go(m, f.x + (r % 2 ? 3 : 0), zOf(f.x, Math.max(5, w)), dt, RUN); if (!m.walk) lookOn(m, b, 0, -sb); return; }
          m.there = false;
          const p = F.planks.reduce((q, o) => (Math.abs(o.x - f.x) < Math.abs(q.x - f.x) ? o : q)), E = ends(F, p), room = w > 2 || r === 0;
          if (m.hop) {
            // over the plank
            const d = Math.hypot(E[1][0] - E[0][0], E[1][2] - E[0][2]) || 1;
            m.hop += 54 * dt / Math.max(16, d); m.walk = true; look(m, E[1][0] - E[0][0], E[1][2] - E[0][2]);
            const k = Math.min(1, m.hop - 1);
            m.w = [E[0][0] + (E[1][0] - E[0][0]) * k, E[0][1] + (E[1][1] - E[0][1]) * k + 1, E[0][2] + (E[1][2] - E[0][2]) * k];
            if (k >= 1) { m.hop = 0; m.w = null; m.on = b; m.x = p.x; m.z = railOf(b, p.x, sb) - sb * 3; m.y = b.m.deckY(p.x); }
            return;
          }
          // to the plank, in a short queue either side of it, and over when it is clear
          const q = Math.max(0, r * 2 + (c % 2)), px = p.xa + (c % 2 ? 1 : -1) * (6 + (q >> 1) * 9), pz = p.za - sa * (10 + (q & 1) * 9 + r * 6);
          const at0 = go(m, clamp(px, -a.m.L * 0.4, a.m.L * 0.42), clamp(pz, -a.m.HB(px) + 4, a.m.HB(px) - 4), dt, RUN);
          if (!m.walk) lookOn(m, a, 0, sa);
          if (room && (at0 || Math.hypot(m.x - p.xa, m.z - p.za) < 34) && E[2] >= 1 && X().t > p.busy) { p.busy = X().t + 0.34; m.hop = 1.0001; }
        });
        duel(F, f, dt);
      });
      apartMen(a, b, dt);
    }
    // The two front men of a file: one draws back, strikes, and the other takes it, turns it, or falls.
    function duel(F, f, dt) {
      const A = f.A[0], D = f.D[0];
      if (!A || !D || !A.there || !D.there || A.on !== F.b) { f.ph = 'rest'; f.t = 0.15 + rand() * 0.3; return; }
      if ((f.t -= dt) > 0) return;
      if (f.ph === 'rest') { f.who = rand() < 0.5 ? 'A' : 'D'; const m = f.who === 'A' ? A : D; pose(m, m.cls === 'arc' ? 'd_atk0' : 'atk0', 0.3); m.push = -2.5; f.ph = 'wind'; f.t = 0.26 + rand() * 0.1; F.hot = true; return; }
      if (f.ph === 'wind') {
        const m = f.who === 'A' ? A : D, o = f.who === 'A' ? D : A, v = o.home;
        pose(m, m.cls === 'arc' ? 'd_atk1' : 'atk1', 0.3); m.push = 5;
        if (v.loss > 0) { v.loss--; fall(v, o, Math.abs(o.z) > o.on.m.side(o.x) - 12 && rand() < 0.2); }
        else if (rand() < 0.5) { pose(o, 'hit', 0.24); o.push = -4; }
        f.ph = 'done'; f.t = 0.26; return;
      }
      f.ph = 'rest'; f.t = 0.18 + rand() * 0.75;
    }
    // Nobody stands in another: the fighters on a deck are eased apart.
    function apartMen(a, b, dt) {
      const l = []; [a, b].forEach(v => v.men.forEach(m => { if (!m.dead && !m.hop && !m.up) l.push(m); }));
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        const p = l[i], q = l[j];
        if (p.on !== q.on) continue;
        const dx = q.x - p.x, dz = q.z - p.z;
        if (Math.abs(dx) > 10 || Math.abs(dz) > 10) continue;
        const d = Math.hypot(dx, dz) || 0.01;
        if (d >= 10) continue;
        const k = (10 - d) * 0.5 * Math.min(1, dt * 7) / d;
        p.x -= dx * k; p.z -= dz * k; q.x += dx * k; q.z += dz * k;
      }
    }

    // ── Men sent over to a friend's ship: to the plank, over it, and from then on they are his men ──
    function stepCross(F, T, dt) {
      const way = T.way || 1, from = way > 0 ? F.a : F.b, to = way > 0 ? F.b : F.a, each = from.full / Math.max(1, from.s.maxMarines);
      while (T.moved * each > F.sent + 1) {
        F.sent++;
        const p = F.planks[F.sent % F.planks.length], l = from.men.filter(m => !m.dead && !m.file && !m.cross && !m.up); if (!l.length) break;
        const x = way > 0 ? p.xa : p.x, m = l.reduce((q, o) => (Math.abs(o.x - x) < Math.abs(q.x - x) ? o : q));
        from.men.splice(from.men.indexOf(m), 1); to.men.push(m);
        m.home = to; m.cross = { F, p, way, k: 0 }; m.spot = to.m.spots[(rand() * to.m.spots.length) | 0];
      }
    }
    function cross(m, dt) {
      const c = m.cross, F = c.F, on = c.way > 0, from = on ? F.a : F.b, to = on ? F.b : F.a;
      if (F.over) { m.cross = null; m.w = null; m.on = to; m.x = m.spot.x; m.z = m.spot.z; return; }
      const E = ends(F, c.p), A = on ? E[0] : E[1], B = on ? E[1] : E[0];
      if (!c.k) { const zs = on ? c.p.za : railOf(F.b, c.p.x, F.sb), xs = on ? c.p.xa : c.p.x; if (go(m, xs, zs - Math.sign(zs) * 4, dt, RUN) && E[2] >= 1 && X().t > c.p.busy) { c.p.busy = X().t + 0.3; c.k = 0.001; } else if (!m.walk) look(m, B[0] - A[0], B[2] - A[2]); return; }
      c.k += 54 * dt / Math.max(16, Math.hypot(B[0] - A[0], B[2] - A[2])); const k = Math.min(1, c.k);
      m.walk = true; look(m, B[0] - A[0], B[2] - A[2]); m.w = [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k + 1, A[2] + (B[2] - A[2]) * k];
      if (k >= 1) { m.cross = null; m.w = null; m.on = to; m.x = on ? c.p.x : c.p.xa; m.z = (on ? railOf(F.b, c.p.x, F.sb) : c.p.za); m.z -= Math.sign(m.z) * 3; m.y = to.m.deckY(m.x); }
    }

    // ── Each frame: what each ship has lost, the fights rope by rope, then everyone else ──
    const all = new Map();                                                    // a tie of the sim's → its fight
    function frame(views, ties, dt) {
      views.forEach(v => { if (!v.gone) tally(v, dt); });
      all.forEach((F, T) => {
        if (ties.includes(T) && !F.a.gone && !F.b.gone) return;
        F.over = true; all.delete(T); [F.a, F.b].forEach(v => { v.fights = v.fights.filter(G => G !== F); });
        [F.a, F.b].forEach(v => v.men.forEach(m => { if (!m.file || !F.files.includes(m.file)) return; m.file = null; m.there = false; if (m.hop) { m.hop = 0; m.w = null; m.on = v; m.x = m.spot.x; m.z = m.spot.z; } }));
      });
      ties.forEach(T => {
        let F = all.get(T); const a = K.viewOf(T.a), b = K.viewOf(T.b);
        if (!F) { const ready = T.mode === 'bow' ? T.t > 0.8 : T.set > 0.15; if (!ready) return; F = begin(a, b, T.mode); all.set(T, F); a.fights.push(F); b.fights.push(F); }
        if (X().flat) slide(F, dt);
        if (F.friend) stepCross(F, T, dt); else stepFight(F, dt);
      });
      views.forEach(v => { if (!v.gone) rest(v, dt); });
    }
    function tally(v, dt) {
      const s = v.s, men = v.men, drown = s.state === 'sink' || s.end === 'sunk';
      let up = 0;
      men.forEach(m => {
        if (m.dead) { if (m.dead < 90) { m.dead += dt; if (m.i % 5 > 1 && m.dead > 9) { m.fade = clamp(1 - (m.dead - 9) / 2, 0, 1); if (m.fade <= 0) m.dead = 99; } } return; }
        up++;
        m.t += dt;
        if (m.frT > 0 && (m.frT -= dt) <= 0) m.fr = null;
        m.push = (m.push || 0) * Math.max(0, 1 - dt * 5); m.off += (m.push - m.off) * Math.min(1, dt * 16);
      });
      // how many the sim has taken that still stand here (a man of a fuller crew than its own stands for as many)
      const want = Math.round(v.full * clamp(s.marines / s.maxMarines, 0, 1.5));
      v.loss = drown ? 0 : Math.max(0, up - want - 1);
    }
    function rest(v, dt) {
      const s = v.s, men = v.men, drown = s.state === 'sink' || s.end === 'sunk', F = v.fights.find(G => !G.friend);
      // not in a fight to see, men lost to arrows drop where they are, one at a time
      if (v.loss > 0 && (!F || v.loss > 5 || X().t - F.t0 > 2 && !F.hot) && (v.fallT = (v.fallT || 0) - dt) <= 0) {
        v.fallT = 0.35; const l = men.filter(m => !m.dead && !m.hop && !m.cross); if (l.length) { fall(v, l[(rand() * l.length) | 0], false); v.loss--; }
      }
      if (drown && v.sink > 0.16 && (v.fallT = (v.fallT || 0) - dt) <= 0) {          // going down: some jump, the rest go with her
        v.fallT = 0.3; const l = men.filter(m => !m.dead && m.on === v); if (l.length && (v.jumped = (v.jumped || 0) + 1) < v.full * 0.4) { const m = l[(rand() * l.length) | 0]; m.z = (m.z >= 0 ? 1 : -1) * v.m.side(m.x); fall(v, m, true); }
      }
      men.slice().forEach(m => {
        if (m.dead || m.file) return;
        if (m.cross) { cross(m, dt); return; }
        const o = m.on;
        if (o !== v) {
          // left on the other deck: the crew of a prize, or lost
          if (o.s.state === 'prize' && o.s.captor === s.side) { if (go(m, m.spot.x * 0.8, m.spot.z * 0.85, dt, WALK)) lookOn(m, o, 1, 0); }
          else if (v.fights.some(G => G.a === o || G.b === o)) lookOn(m, o, 0, Math.sign(m.z) || 1);
          else fall(v, m, rand() < 0.5);
          return;
        }
        if (m.up) { m.walk = false; aim(m, v); return; }
        if (go(m, m.spot.x, m.spot.z, dt, WALK)) aim(m, v);
      });
    }
    // At his post he looks to the fight, to what his ship shoots at, or ahead.
    function aim(m, v) {
      const s = v.s, t = s.state === 'lock' && s.lock ? K.viewOf(s.lock) : v.shotAt && X().t - v.shotT < 4 ? v.shotAt : null;
      if (t) look(m, t.x - v.x, t.z - v.z); else { m.gx = v.c; m.gz = v.sn; }
    }
    // A blow through the ship: everyone staggers, a few lose their feet.
    function jolt(v, dx, dz, hard) {
      v.men.forEach(m => { if (m.dead || m.hop || m.cross) return; pose(m, 'hit', 0.35 + rand() * 0.5 * hard); m.push = 0; const l = dx * v.c + dz * v.sn, q = -dx * v.sn + dz * v.c; if (!m.up) { m.x += l * 7 * hard * rand(); m.z = clamp(m.z + q * 7 * hard * rand(), -v.m.HB(m.x) + 4, v.m.HB(m.x) - 4); } });
    }
    // The frame he shows.
    function frameOf(m, v, shoot) {
      if (m.dead) return m.dead < 0.2 ? 'hit' : 'dead';
      if (m.walk) return 'walk' + (Math.floor(m.t * 9) & 3);
      if (m.fr) return m.fr;
      if (m.file) return m.cls === 'arc' ? 'd_ready' : 'stand';
      if (m.cls === 'arc') { const q = X().t - v.shotT - m.dir * 0.4; return q < 0 ? shoot[3] : q < 0.3 ? shoot[0] : q < 0.62 ? shoot[1] : q < 0.95 ? shoot[2] : shoot[3]; }
      return 'stand';
    }
    return { crew, frame, jolt, frameOf, ends, railOf };
  }
  II.seaBattle = Object.assign(II.seaBattle || {}, { men: { create } });
})();

;
// js/battle-sea-2d.js
/* ============================================================================
 * battle-sea-2d.js — the sea battle drawn in 2D (docs/features/naval-v3.md): the same battle, orders and bar as in 3D
 * (battle-sea.js), on a 2D canvas. II.seaBattle.flat.
 *
 * Seen from above and a little to the south, no horizon, as the field's 2D is: the attackers on the left, the defenders on the right.
 * The ships are the sea's own solid ones (naval-ship-solid.js), one art px of theirs the picture's px; the camera is the 2D field's
 * (battle-rts-camera.js), settling on whole px. battle-sea.js lays everything out in the battle's world (px, y up) and this puts it on
 * the screen: (x, z) on the water goes to (x, z × the ships' squash), what stands y above it goes up the screen.
 *   Under the ships: the water (a tile, its crests going with the wind), the land past the border (battle-sea-coast.js), the wakes,
 *   the marks and orders.
 *   The ships, far to near, each with the men on its deck between its far side and its near one. Over them: planks and the men on
 *   them, ropes, splinters, fire and smoke, arrows; then the weather and the hour, the 2D field's own (battle-rts-2d-weather.js).
 * create(canvas, so) → X, look(X, so) (so.w, so.h: the sea, the world's px), camera(X), project, groundAt, zoom, drag, tick, fit, survey, near, wedge; windTurns, windStep;
 * mark, line, bit, flame, smoke, swimmer, plank, man: written each frame, drawn by frame(X, cam, sc).
 * ahead(so) → next(): what look(X, so) needs, made before it a piece at a time (battle-sea.js ahead); true: all made, null: wait.
 * ==========================================================================*/
(function () {
  'use strict';
  const N = window.BATTLE_SEA.view2d, A = N.art, K = II.naval.solid.K, SEA = II.seaBattle.water, CAM = II.rts.camera;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), kit = () => II.battleFortArt.kit;
  const h2 = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const u32 = (c, a) => ((Math.round((a == null ? 1 : a) * 255) << 24) | (clamp(Math.round(c[2]), 0, 255) << 16) | (clamp(Math.round(c[1]), 0, 255) << 8) | clamp(Math.round(c[0]), 0, 255)) >>> 0;
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // a bit's colour, as the battle has it ([r, g, b] of 1), as CSS; each kept by its own array
  const _css = new WeakMap();
  const css = c => { let s = _css.get(c); if (!s) _css.set(c, s = 'rgb(' + c.map(v => Math.round(clamp(v, 0, 1) * 255)).join(',') + ')'); return s; };

  // ── The water ──────────────────────────────────────────────────────────────
  const TW = 512, TH = 256;
  // noise that meets itself at the tile's edges: cells cw × ch
  function tileNoise(x, y, cw, ch, seed) {
    const nx = TW / cw, ny = TH / ch, gx = x / cw, gy = y / ch, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const g = (i, j) => kit().h2(((i % nx) + nx) % nx, ((j % ny) + ny) % ny, seed), a = g(ix, iy), b = g(ix + 1, iy), c = g(ix, iy + 1), d = g(ix + 1, iy + 1);
    const t = a + (b - a) * sx; return t + (c + (d - c) * sx - t) * sy;
  }
  function canvasOf(px, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), w, h), 0, 0); return c; }
  const rampOf = (hexes, mood) => { const m = NAVAL_SCENE.palette.MOOD_WATER[mood]; return hexes.map(h => { let c = rgb(h); if (m) c = mix(c, rgb(m[0]), m[1] * 0.6).map(v => v * (1 + (m[2] - 1) * 0.4)); return u32(c); }); };
  function* bakeWater(sea, mood, seed) {
    const P = NAVAL_SCENE.palette, ramp = rampOf(P.WATER[sea] || P.WATER.open, mood), st = P.SEA_STATE[mood] || P.SEA_STATE.none, s = seed % 900, out = new Uint32Array(TW * TH);
    for (let y = 0; y < TH; y++) { if (y % 8 === 7) yield; for (let x = 0; x < TW; x++) {
      const broad = tileNoise(x, y, 128, 64, s + 3), sw = tileNoise(x, y, 32, 8, s + 1) * 0.62 + tileNoise(x, y, 16, 4, s + 2) * 0.38;
      out[y * TW + x] = kit().tone(ramp, 2.9 + (broad - 0.5) * 1.5 + (sw - 0.5) * 2 * st.amp, x, y);
    } }
    yield;
    // the crests: short broken lights, a shadow under each; in a rough sea some white
    const cr = [0, 1].map(k => {
      const px = new Uint32Array(TW * TH), put = (x, y, c) => { px[((y + TH) % TH) * TW + ((x % TW) + TW) % TW] = c; };
      for (let y = k; y < TH; y += 4) for (let c = 0; c < TW / 22; c++) {
        const h = kit().h2(c, y, s + 31 + k * 7); if (h > 0.24 * st.dens) continue;
        const x = c * 22 + Math.floor(kit().h2(y, c, s + 57) * 18), n = 4 + Math.floor(kit().h2(c, y, s + 83) * 5), white = kit().h2(c, y, s + 91) < st.white * 1.3;
        for (let i = 0; i < n; i++) { const up = i > n * 0.3 && i < n * 0.75 ? 1 : 0; put(x + i, y - up, white ? u32([240, 248, 250], 0.85) : u32([206, 232, 238], up ? 0.42 : 0.3)); put(x + i + 1, y - up + 1, u32([4, 24, 36], 0.2)); }
        if (white) { put(x + (n >> 1), y - 2, u32([248, 252, 252], 0.8)); put(x + (n >> 1) + 1, y - 2, u32([248, 252, 252], 0.6)); }
      }
      return canvasOf(px, TW, TH);
    });
    return { base: canvasOf(out, TW, TH), crests: cr, speed: st.speed };
  }
  // ── The men, as the ships' art has its crews: baked a people, a class, a pose ──
  const MW = 15, MH = 13, MX = 7, MY = 11;
  // (all in one picture, so that a deck of them is one source to draw from)
  const _men = new Map(), BOOK = document.createElement('canvas'), PER = 34; let _n = 0; BOOK.width = MW * PER; BOOK.height = MH * 60;
  function manOf(kt, cls, pose, right) {
    let m = _men.get(kt); if (!m) _men.set(kt, m = new Map());
    const key = cls + pose + right; if (m.has(key)) return m.get(key);
    const x = BOOK.getContext('2d'), arc = cls === 'arc', at = { x: (_n % PER) * MW, y: (Math.floor(_n / PER) % 60) * MH }; _n++;
    const R = (dx, dy, w, h, c) => { x.fillStyle = c; x.fillRect(at.x + (right ? MX + dx : MX + 1 - dx - w), at.y + MY + dy, w, h); };
    const tip = '#cfd8df', up = pose === 'step' ? 1 : 0;
    if (pose === 'dead') { const dk = h => NAVAL.art.shadeHex(h, -0.45); R(-2, -1, 1, 1, dk(kt.helm)); R(-1, -1, 1, 1, dk(kt.skin)); R(0, -1, 2, 1, dk(kt.shield)); }
    else {
      R(-1, -5 - up, 3, 1, kt.helm); R(-1, -4 - up, 3, 1, kt.skin); R(-1, -3 - up, 3, 2, kt.shield); R(-1, -1, 1, 1, kt.skin); R(1, -1 - up, 1, 1, kt.skin);
      if (arc) { const d = pose === 'draw' ? 1 : 0; R(2, -6, 1, 1, kt.pole); R(3, -5, 1, 4, kt.pole); R(2, -1, 1, 1, kt.pole); if (d) R(0, -3, 3, 1, tip); }
      else if (pose === 'strike') { R(0, -4, 6, 1, kt.pole); R(6, -4, 1, 1, tip); }
      else if (pose === 'raise') { R(-3, -5, 6, 1, kt.pole); R(3, -5, 1, 1, tip); }
      else if (pose !== 'close') { R(2, -3, 1, 3, kt.trim); R(2, -6, 1, 3, kt.pole); R(2, -7, 1, 1, tip); }
    }
    m.set(key, at);
    return at;
  }
  const POSE = { walk0: 'step', walk2: 'step', atk0: 'raise', atk1: 'strike', d_atk0: 'raise', d_atk1: 'strike', b_draw: 'draw', b_nock: 'draw', s_whirl0: 'draw', s_whirl2: 'draw', j_aim: 'draw' };

  // puffs of smoke, small to large, two tones; licks of flame
  let PUFFS = null;
  function puffs() {
    if (PUFFS) return PUFFS;
    const T = [['#2a2623', '#3c3733', '#544e49'], ['#57524d', '#736d67', '#938d86']];
    return PUFFS = T.map((t, q) => [3, 5, 7, 10, 13].map((d, k) => {
      const cv = document.createElement('canvas'), x = cv.getContext('2d'), r = d / 2; cv.width = cv.height = d;
      for (let j = 0; j < d; j++) for (let i = 0; i < d; i++) {
        const e = Math.hypot(i + 0.5 - r, j + 0.5 - r) / r + (h2(i + k * 9, j + q * 5) - 0.5) * 0.34; if (e > 1) continue;
        x.fillStyle = t[clamp(Math.round((1 - (j + i * 0.4) / (d * 1.2)) * 2 + (h2(i, j + k) - 0.5) * 0.7), 0, 2)]; x.fillRect(i, j, 1, 1);
      }
      return cv;
    }));
  }

  // ── The stage ──────────────────────────────────────────────────────────────
  function create(canvas, so) {
    const X = { flat: true, canvas, ctx: canvas.getContext('2d', { alpha: false, willReadFrequently: false }), W: 0, H: 0, t: 0, wave: [], windDir: [1, 0], marks: [], at: [0, 0], over: [], water: [] };
    look(X, so);
    return X;
  }
  function look(X, so) {
    const mood = so.weather || 'clear';
    X.so = so; X.W = so.w; X.H = so.h; X.seaLook = SEA.LOOK[mood] || SEA.LOOK.clear; X.windDir = [Math.cos(so.wind), Math.sin(so.wind)]; X.turning = null; X.at = [0, 0];
    drop(X); const M = begin(so); _made = null;
    while (!M.tile) water(M);
    X.tile = M.tile; X.shore = M.shore; X.shore2 = M.shore2;
    X.pats = null; X.wx2 = undefined;
    if (M.quads) { X.quads = M.quads; X.layer = II.rts.quads2d.context(M.quads, X.ctx); X.book = -1; }
  }
  // What a battle's look is made of: the water's tile; the land, along the top on a coast, along the foot too in a strait; the
  // layer. Begun once for the same so; another weather (the omen's) keeps the layer, and the land where its shallows look the same.
  let _made = null;
  function begin(so) {
    const sea = so.sea || 'open', mood = so.weather || 'clear', ramp = rampOf(NAVAL_SCENE.palette.SHALLOW, mood), was = _made;
    const land = [sea, so.season, so.seed, so.w, so.h, ramp].join('|'), key = land + '|' + mood;
    if (was && was.key === key) return was;
    const shore = near => II.seaBattle.coast.start({ w: Math.ceil(so.w * A) + 2 * N.past.x, land: near ? N.past.bottom : N.past.land, shoal: N.past.shoal, near, season: so.season, seed: so.seed, ramp });
    const M = _made = { key, land, tile: null, bake: bakeWater(sea, mood, so.seed) }, Q = window.II.rts && II.rts.quads2d;
    if (was && was.land === land) { M.shore = was.shore; M.shore2 = was.shore2; }
    else { M.shore = sea === 'coast' || sea === 'strait' ? shore(false) : null; M.shore2 = sea === 'strait' ? shore(true) : null; }
    M.quads = was ? was.quads : Q && Q.on !== false ? Q.create() : null; M.warm = was ? was.warm : !M.quads;
    return M;
  }
  function water(M) { const r = M.bake.next(); if (r.done) M.tile = r.value; }
  function ahead(so) {
    const M = begin(so);
    return last => {                                               // (last: the deck about to give way)
      if (M !== _made) return true;                                // (the battle has it)
      if (!M.tile) { water(M); return false; }
      const s = [M.shore, M.shore2].find(q => q && !q.cv); if (s) { s.work(0); return false; }
      if (M.warm) return true;
      if (!last || !M.quads.ready()) return null;                  // (the chip's first picture, 30 ms in one piece: not while the omens play)
      const dpr = Math.min(3, II.utils.screenDpr()); M.quads.warm(Math.round(window.innerWidth * dpr), Math.round(window.innerHeight * dpr)); M.warm = true;
      return false;
    };
  }
  // The layer the ships, their men and all that goes over them are drawn into (battle-rts-2d-quads.js: by the graphics chip, in one
  // go), open; null: none here, or its program not made yet — the canvas draws them itself.
  function layerOf(X) {
    if (!X.layer || II.rts.quads2d.on === false || !X.quads.ready()) return null;
    if (X.book !== _n) { X.book = _n; X.quads.forget(BOOK); }      // (a man's picture made since)
    return X.layer.open() ? X.layer : null;
  }
  /** Lets go of it: the battle is over. */
  function drop(X) { if (X.quads) X.quads.drop(); X.quads = X.layer = null; }
  function windTurns(X, to) { X.turning = { from: Math.atan2(X.windDir[1], X.windDir[0]), to, t: 0 }; }
  function windStep(X, dt) {
    const T = X.turning, f = 0.35 + X.seaLook.force * 0.65, v = dt * X.tile.speed * f * way();
    X.at[0] += X.windDir[0] * v; X.at[1] += X.windDir[1] * v * K;
    if (!T) return;
    T.t = Math.min(1, T.t + dt / 9); const a = T.from + Math.atan2(Math.sin(T.to - T.from), Math.cos(T.to - T.from)) * T.t * T.t * (3 - 2 * T.t); X.windDir = [Math.cos(a), Math.sin(a)];
    if (T.t >= 1) X.turning = null;
  }

  // ── The camera: the 2D field's, in art px; what battle-sea.js asks of a camera in the world's px beside it ──
  // The defenders' own battle is turned half round, so that your fleet is on the left whichever it is: every place and way goes
  // through these (one battle at a time).
  let turned = false, TX = 0, TZ = 0;
  const px = x => (turned ? TX - x : x) * A, pz = z => (turned ? TZ - z : z) * A * K, wx = v => (turned ? TX - v / A : v / A), wz = v => (turned ? TZ - v / (A * K) : v / (A * K)), way = () => (turned ? -1 : 1);
  function camera(X, round) {
    turned = !!round; TX = X.W; TZ = X.H;
    const w = X.W * A, h = X.H * A * K, P = N.past, cv = X.canvas;
    const cam = CAM.create({ vw: cv.clientWidth || 1280, vh: cv.clientHeight || 720, dpr: Math.min(3, II.utils.screenDpr()), v: Object.assign({}, N.cam), field: { x0: 0, y0: 0, x1: w, y1: h }, bounds: { x0: -P.x, y0: -(X.shore ? P.land : P.top), x1: w + P.x, y1: h + P.bottom } });
    Object.defineProperties(cam, {
      tx: { get: () => wx(cam.x), set: v => { cam.x = px(v); } }, tz: { get: () => wz(cam.y), set: v => { cam.y = pz(v); } },
      dist: { get: () => 2300 / cam.z, set: v => { if (Math.abs(v - 2300 / cam.z) > 1) { cam.z = 2300 / v; cam.last = performance.now(); } } },
    });
    cam.yaw = 0; cam.pitch = 1; eye(cam);
    return cam;
  }
  const eye = cam => { cam.m0 = [cam.tx, 2400 / cam.z, cam.tz]; cam.m = { eye: cam.m0 }; };
  const project = (cam, x, y, z) => CAM.toScreen(cam, px(x), pz(z) - y * A * N.lift);
  const groundAt = (cam, sx, sy) => { const p = CAM.toView(cam, sx, sy); return { x: wx(p.x), z: wz(p.y) }; };
  const zoom = (cam, dy, x, y) => CAM.zoomAt(cam, Math.pow(N.cam.wheel, -dy / 100), x, y);
  const drag = (cam, dx, dy) => CAM.panBy(cam, dx, dy);
  function tick(cam, raw) { cam.v.keyPan = N.cam.keyPan / cam.z; CAM.tick(cam, raw); eye(cam); }
  const wedge = cam => { const r = CAM.rect(cam); return [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].map(p => [wx(p[0]), wz(p[1])]); };
  // Shows these points (the world's px), no nearer than `near`, whole px where it can; in the clear between the bar and the dock. Where
  // whole px leave no room for them all, `first` (some of them) are kept whole.
  function fit(cam, pts, near, margin, first) {
    const xs = pts.map(p => px(p[0])), ys = pts.map(p => pz(p[1])), b = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }, m = margin == null ? 50 : margin, I = cam.inset;
    let z = Math.min(near, (cam.vw - 2 * m) / Math.max(1, b.x1 - b.x0), (cam.vh - I.top - I.bottom - m) / Math.max(1, b.y1 - b.y0));
    cam.z = snap(cam, z); CAM.clamp(cam); cam.x = (b.x0 + b.x1) / 2; cam.y = (b.y0 + b.y1) / 2 - (I.top - I.bottom) / 2 / cam.z;
    if (first) { const f = first.map(p => px(p[0])), w = cam.vw / 2 / cam.z - 40; cam.x = Math.max(Math.max(...f) - w, Math.min(Math.min(...f) + w, cam.x)); }
    CAM.clamp(cam); eye(cam);
  }
  // While placing: all of the sea that fits, the land along it too, with both fleets in view; no further out than leaves a ship its size.
  function survey(X, cam, pts) {
    const ys = pts.map(p => pz(p[1])), xs = pts.map(p => px(p[0])), V = N.opening, I = { top: cam.inset.top, bottom: cam.inset.bottom + V.button }, b = { y0: X.shore ? -V.land : -30, y1: X.H * A * K + (X.shore2 ? V.land * 0.6 : 30) }, clear = cam.vh - I.top - I.bottom;
    cam.z = snap(cam, clamp(Math.min(clear / (b.y1 - b.y0), cam.vw / (X.W * A + 60)), V.plan[0], V.plan[1]));
    CAM.clamp(cam); const h = clear / cam.z, lo = Math.max(...ys) + 45 - h / 2, hi = Math.min(...ys) - 45 + h / 2;
    cam.x = (Math.min(...xs) + Math.max(...xs)) / 2;
    cam.y = (h >= b.y1 - b.y0 ? (b.y0 + b.y1) / 2 : X.shore && !X.shore2 ? Math.max(b.y0 + h / 2, lo) : clamp((b.y0 + b.y1) / 2, lo, hi)) - (I.top - I.bottom) / 2 / cam.z;
    CAM.clamp(cam); eye(cam);
  }
  // whole px of the screen to an art px where it can
  const snap = (cam, z) => { const k = Math.floor(z * cam.dpr + 0.06); return k >= 1 ? k / cam.dpr : z; };
  // Coming in: the zoom that shows a fleet this wide and deep (the world's px) with open water round it, as a `dist`.
  const near = (cam, w, d) => 2300 / snap(cam, Math.min(N.opening.zoom, cam.vw / (w * A * N.opening.round), cam.vh / (d * A * K * N.opening.round)));
  function size(X, cam) {
    const cv = X.canvas, dpr = Math.min(3, II.utils.screenDpr()), w = Math.max(2, Math.round(cv.clientWidth * dpr)), h = Math.max(2, Math.round(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    if (cam.vw !== cv.clientWidth || cam.vh !== cv.clientHeight || cam.dpr !== dpr) CAM.resize(cam, cv.clientWidth, cv.clientHeight, dpr);
  }

  // ── Written each frame, drawn by frame() ───────────────────────────────────
  const O = { line: 0, bit: 1, pic: 2, plank: 3, man: 4 };
  const up = (y, lift) => y * A * (lift || N.lift);
  function line(X, a, b, col, lift, wet) { (wet ? X.water : X.over).push(O.line, px(a[0]), pz(a[2]) - up(a[1], lift), px(b[0]), pz(b[2]) - up(b[1], lift), css(col), 1); }
  function bit(X, x, y, z, w, h, col, fade, wet) { (wet ? X.water : X.over).push(O.bit, Math.round(px(x)), Math.round(pz(z) - up(y)), Math.max(1, Math.round(w * A * 1.3)), Math.max(1, Math.round(h * A * 1.3)), css(col), fade == null ? 1 : fade); }
  function smoke(X, p, u) { const L = puffs()[p.dk ? 1 : 0], i = clamp(Math.floor((p.s * 0.45 + u * 3.6) * Math.min(1, (1 - u) * 2.2)), 0, 4), c = L[i]; X.over.push(O.pic, Math.round(px(p.x) - c.width / 2), Math.round(pz(p.z) - up(p.y) - c.height / 2), c, 0, 0, 1); }
  function flame(X, x, y, z, s, n, lift) {
    const a = px(x), b = pz(z) - up(y, lift), h = Math.max(2, Math.round(s * 1.7)), w = h > 3 ? 2 : 1, f = n & 1, put = (dx, dy, pw, ph, c) => X.over.push(O.bit, Math.round(a) + dx, Math.round(b) - dy, pw, ph, c, 1);
    put(0, h, w, h, '#e8541a'); put(f, h + 1, 1, 2, '#ff9a22'); put(0, Math.ceil(h / 2), w, Math.ceil(h / 2), '#ffc83a'); if (h > 3) put(f ? -1 : w, Math.ceil(h * 0.6), 1, 2, '#e8541a');
  }
  function swimmer(X, p, kt, right) { if (turned) right = !right; const c = manOf(kt, p.cls, p.swim ? 'close' : 'raise', right); X.over.push(O.man, Math.round(px(p.x)) - MX, Math.round(pz(p.z) - up(p.y, 1)) - MY, c, p.swim ? 3 : 0, 0, 1); }
  // a plank from deck to deck, k of it down
  function plank(X, a, b, k) { X.over.push(O.plank, px(a[0]), pz(a[2]) - up(a[1], 2), px(a[0] + (b[0] - a[0]) * k), pz(a[2] + (b[2] - a[2]) * k) - up(a[1] + (b[1] - a[1]) * k + (1 - k) * 60, 2), 0, 1); }
  // a man: on a deck, drawn with its ship; on his way between two, over them both
  function man(X, v, m, w, fr, right, on) {
    // (in a fight: no spears but the ones striking, and of those with no part in it every other one, or it is all a blur at this size)
    if (turned) right = !right;
    const held = v.s.state === 'lock'; if (held && !m.file && !m.cross && !m.dead && !m.up && m.i % 2) return;
    const pose = fr === 'dead' ? 'dead' : POSE[fr] || (held ? 'close' : 'stand'), c = manOf(v.kit, m.cls, pose, right);
    if (on) { (on.deck || (on.deck = [])).push({ x: m.x, z: m.z, y: m.y, low: pose === 'dead', off: m.off && !m.walk ? [m.gx * m.off, m.gz * m.off] : null, c }); return; }
    X.over.push(O.man, Math.round(px(w[0])) - MX, Math.round(pz(w[2]) - up(w[1], 2)) - MY, c, 0, 0, 1);
  }
  function drawList(g, l) {
    for (let i = 0; i < l.length; i += 7) {
      const a = l[i + 1], b = l[i + 2], c = l[i + 3], d = l[i + 4], e = l[i + 5], f = l[i + 6];
      if (f !== 1) g.globalAlpha = f;
      if (l[i] === O.bit) { g.fillStyle = e; g.fillRect(a, b, c, d); }
      else if (l[i] === O.man) g.drawImage(BOOK, c.x, c.y, MW, MH - d, a, b, MW, MH - d);
      else if (l[i] === O.pic) g.drawImage(c, a, b);
      else { const n = Math.max(1, Math.ceil(Math.max(Math.abs(c - a), Math.abs(d - b)))), P = l[i] === O.plank; for (let k = 0; k <= n; k++) { const x = Math.round(a + (c - a) * k / n), y = Math.round(b + (d - b) * k / n); if (P) { g.fillStyle = '#4a3418'; g.fillRect(x, y, 2, 3); g.fillStyle = k % 3 ? '#8a6436' : '#6e4c28'; g.fillRect(x, y, 2, 2); } else { g.fillStyle = e; g.fillRect(x, y, 1, 1); } } }
      if (f !== 1) g.globalAlpha = 1;
    }
    l.length = 0;
  }

  // ── Its wake: the churned water behind the keel, and the two lines running out from it ──
  function wakes(X, views, R) {
    const g = X.ctx, paths = [0, 1, 2].map(() => new Path2D());
    views.forEach(v => {
      const T = v.trail;
      for (let i = 0; i < T.length; i++) {
        const q = T[i], a = X.t - q.t, f = q.k * (1 - a / 6); if (f < 0.1) continue;
        const x = px(q.x), y = pz(q.z); if (x < R.x0 - 30 || x > R.x1 + 30 || y < R.y0 - 30 || y > R.y1 + 30) continue;
        const s = q.t * 7.13, nx = q.nx * A, ny = q.nz * A * K, w = 34 + a * 15;
        for (let k = -1; k <= 1; k += 2) { if (h2(s, k) > f * 1.5) continue; const j = (h2(s, k + 5) - 0.5) * 6; paths[f > 0.55 ? 0 : f > 0.3 ? 1 : 2].rect(Math.round(x + nx * w * k + j), Math.round(y + ny * w * k), 1 + (h2(s, k + 7) * 3 | 0), 1); }
        if (a < 3) for (let k = 0; k < 3; k++) { if (h2(s, k + 11) > f * 1.2 - a * 0.2) continue; const o = (h2(s, k + 13) - 0.5) * (26 + a * 16); paths[a < 0.9 ? 0 : 1].rect(Math.round(x + nx * o + (h2(s, k + 17) - 0.5) * 5), Math.round(y + ny * o), 1 + (h2(s, k + 19) * 3 | 0), 1); }
      }
      // the bow pushing the water aside
      const sp = Math.min(1.3, v.spd || 0); if (v.gone || v.sink > 0.2 || sp < 0.15) return;
      const L = v.m.L * 0.47;
      for (let i = 0; i < 12; i++) { const ph = (X.t * 1.6 + i / 12 + h2(i, 3)) % 1, sd = i & 1 ? 1 : -1, u = L - ph * 130, o = sd * (8 + ph * 46 * sp + v.m.HB(Math.max(0, u)) * 0.5); if (ph > sp) continue; paths[ph < 0.45 ? 0 : 1].rect(Math.round(px(v.x + v.c * u - v.sn * o)), Math.round(pz(v.z + v.sn * u + v.c * o)), ph < 0.4 ? 2 : 1, 1); }
    });
    ['rgba(236,246,247,0.9)', 'rgba(205,229,233,0.62)', 'rgba(190,219,226,0.36)'].forEach((c, i) => { g.fillStyle = c; g.fill(paths[i]); });
  }
  // ── The marks on the water: the border, the rings, the orders' lines, where a ship will lie ──
  const MARK = { 1: '240,196,71', 2: '255,107,71', 5: '252,245,214', 6: '184,194,199' };
  const HULL = [[0.5, 0], [0.3, 0.8], [0, 1], [-0.34, 0.95], [-0.48, 0.5], [-0.48, -0.5], [-0.34, -0.95], [0, -1], [0.3, -0.8]];
  const mark = (X, kind, col, a, ...o) => { X.marks.push([kind, col, a, o]); };
  const DRAW = {
    // a box of the sea: dashed, or whole with ticks outward; skip: its side not drawn (1 at x1, 3 at x0)
    box(g, w, x0, z0, x1, z1, dash, skip) {
      const a = px(x0), b = pz(z0), c = px(x1), d = pz(z1); g.lineWidth = dash ? w * 1.4 : w; if (dash) g.setLineDash([10, 7]);
      const [s, t] = skip === 3 ? [a, c] : [c, a]; g.beginPath(); g.moveTo(s, b); g.lineTo(t, b); g.lineTo(t, d); g.lineTo(s, d); if (!skip) g.closePath(); g.stroke(); g.setLineDash([]); if (dash) return;
      const [l, r] = a < c ? [a, c] : [c, a], [u, e] = b < d ? [b, d] : [d, b];
      g.beginPath(); for (let x = l + 20; x < r; x += 40) { g.moveTo(x, u); g.lineTo(x, u - 5); g.moveTo(x, e); g.lineTo(x, e + 5); } for (let y = u + 20; y < e; y += 40) { const o = t < s ? -6 : 6; g.moveTo(t, y); g.lineTo(t + o, y); if (!skip) { g.moveTo(s, y); g.lineTo(s - o, y); } } g.stroke();
    },
    ring(g, w, v) { g.lineWidth = w * 1.25; g.beginPath(); const L = v.m.L * 0.5 + 44; for (let i = 0; i <= 40; i++) { const t = i / 20 * Math.PI, p = Math.cos(t) * L, q = Math.sin(t) * 98, x = px(v.x + v.c * p - v.sn * q), y = pz(v.z + v.sn * p + v.c * q); if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); },
    path(g, w, a, b, wd, head) {
      const x0 = px(a[0]), y0 = pz(a[1]), x1 = px(b[0]), y1 = pz(b[1]), D = Math.hypot(x1 - x0, y1 - y0); if (D < 13) return;
      const ux = (x1 - x0) / D, uy = (y1 - y0) / D, e = head ? D - 7 : D; g.lineWidth = w * Math.max(1, wd / 2.4); g.setLineDash([5, 3.5]); g.beginPath(); g.moveTo(x0 + ux * 10, y0 + uy * 10); g.lineTo(x0 + ux * e, y0 + uy * e); g.stroke(); g.setLineDash([]);
      if (head) { const h = 2.2 + wd * 0.35; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - ux * 8 - uy * h, y1 - uy * 8 + ux * h); g.lineTo(x1 - ux * 8 + uy * h, y1 - uy * 8 - ux * h); g.closePath(); g.fill(); }
    },
    hull(g, w, x, z, h, L, B) { const c = Math.cos(h), n = Math.sin(h); g.lineWidth = w; g.beginPath(); HULL.forEach(([p, q], i) => { const u = p * L, o = q * B, a = px(x + c * u - n * o), b = pz(z + n * u + c * o); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); g.closePath(); g.stroke(); },
  };
  function marks(X, z) {
    const g = X.ctx, w = Math.max(1, 1.5 / z);
    X.marks.forEach(([kind, col, a, o]) => { g.strokeStyle = g.fillStyle = 'rgba(' + MARK[col] + ',' + a + ')'; DRAW[kind](g, w, ...o); });
    X.marks.length = 0;
  }

  // ── A ship, and the men on its deck ────────────────────────────────────────
  function ship(X, g, v, k) {
    const s = v.s, S = II.naval.solid, bob = v.sink ? 0 : Math.sin(X.t * 1.15 + v.bobAt) * 0.5 * X.seaLook.h / 11 + v.roll * 5, x = Math.round(px(v.x) * k) / k, y = Math.round((pz(v.z) - 3 + bob) * k) / k;
    const beat = p => ((Math.floor(p / (Math.PI / 2)) % 4) + 4) % 4, pull = v.amp > 0.12 || v.ampS > 0.12, in_ = v.fold > 0.5;
    const high = v.deckAt || (v.deckAt = S.deckOf(v.kit, s.type, s.tier)), per = high / v.m.deckY(0), sc = v.deck;
    const step = v.sink ? clamp(Math.ceil(v.sink * 7), 1, 6) : 0, down = step * 2.3;      // (going down, as the ships' art has it)
    const men = () => {
      if (!sc || !sc.length) return;
      const c = v.c * way(), n = v.sn * way();
      sc.forEach(m => { m.sx = (m.x * c - m.z * n + (m.off ? m.off[0] * way() : 0)) * A; m.d = (m.x * n + m.z * c + (m.off ? m.off[1] * way() : 0)) * A * K; m.sy = m.d - (m.y * per - 3); });
      sc.sort((p, q) => q.low - p.low || p.d - q.d);
      sc.forEach(m => { if (high - down > 1) g.drawImage(BOOK, m.c.x, m.c.y, MW, MH, x + Math.round(m.sx) - MX, y + Math.round(m.sy + down) - MY, MW, MH); });
    };
    S.draw(g, x, y, 1, v.kit, { h: turned ? v.h + Math.PI : v.h, step: N.step, type: s.type, tier: s.tier, crew: 0, frame: pull ? beat(v.ph) : 1, frameS: pull ? beat(v.phS) : 1, oarsP: !in_ && s.oarP > 0.4, oarsS: !in_ && s.oarS > 0.4, sink: step, men, sail: v.in && v.in.sails && v.mastDn < 0.5 ? (v.sailUp > 0.7 ? 3 : v.sailUp > 0.15 ? 2 : 1) : 0, flags: v.flagKit });
  }

  // ── One frame: sc { dt, border, views } ──────────────────────────────
  function frame(X, cam, sc) {
    size(X, cam);
    X.t += sc.dt;
    const g = X.ctx, dpr = cam.dpr, k = dpr * cam.z, fine = k < 0.99, ox = Math.round(dpr * cam.vw / 2 - cam.x * k), oy = Math.round(dpr * cam.vh / 2 - cam.y * k), R = CAM.rect(cam, 2);
    g.setTransform(k, 0, 0, k, ox, oy); g.imageSmoothingEnabled = fine; g.globalAlpha = 1;
    if (!X.pats) X.pats = [X.tile.base].concat(X.tile.crests).map(c => g.createPattern(c, 'repeat'));
    const lay = (p, sx, sy) => { const a = Math.round(sx * k) / k, b = Math.round(sy * k) / k; g.translate(a, b); g.fillStyle = p; g.fillRect(R.x0 - a, R.y0 - b, R.x1 - R.x0, R.y1 - R.y0); g.translate(-a, -b); };
    lay(X.pats[0], X.at[0] * N.drift.swell, X.at[1] * N.drift.swell);
    lay(X.pats[1], X.at[0] * N.drift.crest, X.at[1] * N.drift.crest);
    g.globalAlpha = 0.6; lay(X.pats[2], X.at[0] * N.drift.crest * 0.5 + 170, X.at[1] * N.drift.crest * 0.5 + 60); g.globalAlpha = 1;
    if (X.shore) {
      // (the surf's second line comes and goes)
      const surf = 0.45 + 0.4 * Math.sin(X.t * 0.9); let spare = 5;
      [[X.shore, 0], [X.shore2, Math.round(X.H * A * K)]].forEach(([s, y]) => {
        if (!s) return;
        const seen = R.y0 < y - s.at + s.h && R.y1 > y - s.at;
        if (!s.cv) { if (seen) s.work(1e9); else if (spare) { s.work(spare); spare = 0; } }      // (still being painted: now, if it is looked at)
        if (!seen) return;
        g.drawImage(s.cv, -N.past.x, y - s.at); g.globalAlpha = surf; g.drawImage(s.foam, -N.past.x, y - s.at + (surf > 0.5 ? 0 : 1)); g.globalAlpha = 1;
      });
    }
    wakes(X, sc.views, R);
    g.globalAlpha = sc.border; marks(X, cam.z); g.globalAlpha = 1;
    const on = layerOf(X), p = on || g;
    drawList(p, X.water);
    const l = sc.views.filter(v => !v.gone && px(v.x) > R.x0 - 60 && px(v.x) < R.x1 + 60 && pz(v.z) > R.y0 - 50 && pz(v.z) < R.y1 + 70).sort((a, b) => pz(a.z) - pz(b.z));
    l.forEach(v => ship(X, p, v, k));
    sc.views.forEach(v => { if (v.deck) v.deck.length = 0; });
    drawList(p, X.over);
    if (on) on.close();
    if (X.wx2 === undefined) X.wx2 = II.rts.weather2d ? II.rts.weather2d.create({ S: { world: { w: X.W * A, h: X.H * A * K } }, ky: 1 }, X.so) : null;
    const W = { wx2: X.wx2, cam };
    if (X.wx2) { g.setTransform(k, 0, 0, k, ox, oy); II.rts.weather2d.draw(g, W, R, sc.dt); II.rts.weather2d.grade(g, W, R, sc.dt); }
  }

  II.seaBattle = Object.assign(II.seaBattle || {}, { flat: { create, look, ahead, drop, camera, project, groundAt, zoom, drag,
    // (a finger's: battle-sea-touch.js)
    pinch: (cam, by, x, y) => CAM.zoomAt(cam, by, x, y), pan: (cam, dx, dy) => CAM.panBy(cam, dx, dy), grab: () => false, turn: () => {}, tilt: () => {},
    tick, fit, survey, near, wedge, windTurns, windStep, mark, line, bit, smoke, flame, swimmer, plank, man, frame } });
})();

;
// js/battle-sea-ui.js
/* ============================================================================
 * battle-sea-ui.js — the 3D sea battle's bar (docs/features/naval-v3.md), in the field battle's own clothes (css/battle-rts.css,
 * battle-rts-ui.js's layout; what is the sea's alone: css/battle-sea.css): the two fleets at the top meeting at the clock; three
 * docks at the foot — the Ship chosen or pointed at, the Fleet as a card a ship, the Map —, the orders over the Fleet, the alerts
 * at the top-left. Over each boarding the men left on each side. II.seaBattle.ui.
 * mount(area, act) → { open(S, o), frame(o), arriving(on), alert(...), destroy() }; o.me: the player's side ('atk' | 'def').
 * ==========================================================================*/
(function () {
  'use strict';
  const US = () => II.unitSprites, P = () => II.seaBattle.sim;
  const other = side => (side === 'atk' ? 'def' : 'atk');
  const FD = f => (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[f]) || {};
  const el = (tag, cls, host, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (host) host.appendChild(e); return e; };
  const ico = (n, host) => { const s = el('span', 'roman-ico roman-ico--' + n, host); s.setAttribute('aria-hidden', 'true'); return s; };
  const pill = (host, word, mark, fn, cls) => { const b = el('button', 'rts-pill' + (cls ? ' ' + cls : ''), host); b.type = 'button'; if (mark) ico(mark, b); el('span', 'rts-pill__word', b, word); b.onclick = () => { fn(); b.blur(); }; return b; };
  const live = q => q.up.length > 0;
  // The bar is gone over every frame: each thing written only where it differs from what stands there. Written regardless, it had the
  // browser lay the page out anew sixty times a second (docs/audits/battle-performance-audit.md §5).
  const text = (e, t) => { t = String(t); if (e.textContent !== t) e.textContent = t; };
  const klass = (e, c) => { if (e.className !== c) e.className = c; };
  const attr = (e, k, v) => { v = String(v); if (e.getAttribute(k) !== v) e.setAttribute(k, v); };
  const hide = (e, on) => { if (e.hidden !== !!on) e.hidden = !!on; };
  const share = v => Math.ceil(Math.max(0, v) * 100) / 100;      // (a card's bar by the hundredth, as the land's; any left at all still shows)
  const _was = new WeakMap();
  const css = (e, k, v) => { v = String(v); let w = _was.get(e); if (!w) _was.set(e, w = {}); if (w[k] !== v) { w[k] = v; e.style.setProperty(k, v); } };
  const cls = q => { const n = II.navies.className(q.s.people, q.s.tier) || ''; return (q.role === 'missile' ? 'Archer ' + n.toLowerCase() : n); };
  const touch = () => document.body.classList.contains('is-touch-build');
  const any = (us, f) => us.some(f), all = (us, f) => us.length > 0 && us.every(f);

  // Every order: its set, word, mark, key; for whom; is it on; can it be given; its tooltip.
  const ORDERS = [
    ['How', 'ram', 'Ram', 'rostrum', 'V', q => q.role === 'assault', q => q.stance === 'ram', null, 'Drives the bow in wherever it lands.', [[1, 'Into a side: the worst blow there is'], [1, 'Bow to bow: the heavier, faster ship wins'], [-1, 'It sticks fast for a moment, then draws off for another run']]],
    ['How', 'shear', 'Shear', 'fractum', 'V', q => q.role === 'assault' && !q.s.sail, q => q.stance === 'shear', null, 'Runs close along their side and snaps their oars, then comes round to ram.', [[1, 'Works bow to bow'], [1, 'A ship without oars is slow and turns badly'], [-1, 'Hardly hurts the hull by itself'], [-1, 'No use against a ship lashed to another']]],
    ['How', 'board', 'Board', 'corvus', 'V', q => q.role === 'assault', q => q.stance === 'board', q => P().stanceReady(q, 'board'), 'Goes straight in and throws the hooks from any side.', [[1, 'Two ships, one on each side, split their marines'], [1, 'More tie up behind and send their men across'], [1, 'Holds the enemy still for others to ram'], [-1, 'Your ships lie still too, their sides open']]],
    ['Shoot', 'decks', 'Arrows', 'sagittarii', 'B', q => q.role === 'missile', q => q.aim === 'decks', null, 'Shoots at the men on their decks.', [[1, 'Thins the marines before you board'], [-1, 'Hardly hurts the hull']]],
    ['Shoot', 'hulls', 'Fire', 'torch', 'B', q => q.role === 'missile', q => q.aim === 'hulls', null, 'Shoots to set their ships alight.', [[1, 'Burns the hull'], [-1, 'Kills few men']]],
    ['Pace', 'row', 'Row', 'remi', 'R', q => !q.s.sail, q => !q.fast, null, 'An easy stroke.', [[1, 'The rowers get their breath back']]],
    ['Pace', 'fast', 'Ramming speed', 'ventus', 'R', q => !q.s.sail, q => q.fast, q => P().canRun(q), 'Every oar at full stroke.', [[1, 'Nearly twice as fast'], [1, 'A harder ram'], [-1, 'The rowers last about ten seconds']]],
    ['Stop', 'halt', 'Halt', 'ancora', 'H', () => true, q => q.order.type === 'hold' && !q.free, null, 'Stops where it is and stays there.', [[1, 'Turns its bow to whoever comes near'], [-1, 'Does not go after the next enemy by itself']]],
    ['Stop', 'cut', 'Cut loose', 'gladius', 'K', q => q.s.state === 'lock', q => q.cutT > 0, q => P().canCut(q), 'Hacks through every rope and backs clear.', [[1, 'Saves a ship from a lost fight, or from a ram that is coming'], [1, 'They cannot hook it again for a while'], [-1, 'Takes three seconds and costs men']]],
    ['Group', 'group', 'Group', 'vexillum', 'Ctrl+G', () => true, null, null, 'Ties the chosen ships to one number.', [[1, 'Press the number to choose them again']]],
  ];

  function mount(area, act) {
    const hud = el('div', 'rts-hud', area), U = { hud };
    el('div', 'rts-topshade', hud);
    const top = el('div', 'rts-top', hud);
    const corner = el('div', 'rts-corner', hud), time = el('span', 'rts-corner__time', corner);
    U.pause = pill(time, 'Pause', 'hora', act.pause);
    U.speeds = [1, 2, 4].map(n => pill(time, '×' + n, null, () => act.speed(n)));
    U.leave = pill(corner, 'Retreat', null, () => { if (S.phase === 'plan') { act.leave(); return; } if (armed > performance.now()) { armed = 0; act.retreat(); } else armed = performance.now() + 3000; }, 'rts-pill--danger');
    let armed = 0;
    const row = el('div', 'rts-3d-cam rts-3d-cam--row', hud);
    U.view = pill(row, 'View', 'camera', act.view); U.help = pill(row, '?', null, act.help);
    // (a finger has no box of its own: Select, and the next drag draws one; battle-sea-touch.js)
    if (touch()) { U.select = pill(row, 'Select', 'orbis', act.boxSel); U.select.setAttribute('aria-pressed', 'false'); }
    el('div', 'rts-foot', hud);
    U.al = el('div', 'rts-alerts', hud); U.lines = [];
    const chargeAt = el('div', 'rts-charge-at', hud);
    el('div', 'rts-place-hint', chargeAt, touch() ? 'Place your ships: choose them, then drag them where they go' : 'Place your ships: choose them, then right-click the water, or drag to draw their line');
    U.chargeAt = chargeAt;
    U.charge = el('button', 'rts-charge', chargeAt); U.charge.type = 'button'; ico('navis', U.charge); el('span', null, U.charge, 'Order the fleet');
    U.charge.onclick = () => { if (U.charge.classList.contains('is-going')) return; U.charge.classList.add('is-going'); hud.classList.add('is-charging'); act.start(); setTimeout(() => { chargeAt.hidden = true; }, 170); setTimeout(() => hud.classList.remove('is-charging'), 1800); };
    const over = el('div', 'rts-over', hud), orders = el('div', 'rts-orders', over);
    const dock = (key, word, mark) => { const d = el('div', 'rts-dock rts-dock--' + key, hud), h = el('div', 'rts-dock__head', d), t = el('span', 'rts-dock__title', h); ico(mark, t); el('span', null, t, word); return { d, sub: el('span', 'rts-dock__sub', h), body: el('div', 'rts-dock__body', d) }; };
    const sq = dock('unit', 'Ship', 'navis'), fl = dock('army', 'Fleet', 'vexillum'), mp = dock('map', 'Map', 'charta');
    const cards = el('div', 'rts-cards', fl.body), mapBox = el('div', 'rts-minimap', mp.body), mapCv = el('canvas', null, mapBox), tip = el('div', 'rts-tip sea-tip', hud);
    tip.hidden = true;
    const duels = el('div', 'sea-duels', area), chips = el('span', 'rts-dock__tools', fl.d.firstChild);
    let S = null, O = null, list = [], okey = '', skey = '', hoverCard = null;

    // the two fleets and the clock
    function head() {
      top.textContent = '';
      U.side = {};
      [['a', O.me, O.you], ['', '', ''], ['d', other(O.me), O.them]].forEach(([k, side, f]) => {
        if (!k) { U.clock = el('span', 'rts-top__clock', top, '0:00'); return; }
        const d = FD(f), e = el('div', 'rts-army rts-army--' + k, top), img = el('img', 'rts-army__medal', e);
        img.alt = ''; img.src = 'img/heraldry/' + f + '.png';
        const tone = k === 'd' && O.themTone;
        if (tone || d.light) area.style.setProperty('--rts-' + k + '-light', tone || d.light); if (tone || d.dot) area.style.setProperty('--rts-' + k + '-dot', tone || d.dot);
        el('span', 'rts-army__name', e, k === 'a' ? O.youName : O.themName);
        const bar = el('span', 'rts-army__bar', e); el('i', null, bar);
        [0.6, 0.4].forEach(m => el('b', null, bar).style.setProperty('--at', m));
        const r = el('div', 'rts-army__row', e);
        U.side[side] = { bar, st: el('span', 'rts-army__state', r), n: el('span', 'rts-army__men', r) };
      });
      // the sign, for this battle: what it does on its hover
      if (O.omen) {
        const om = O.omen, plate = el('div', 'rts-omen' + (om.severity === 'good' || om.severity === 'bad' ? ' rts-omen--' + om.severity : ''), top);
        el('i', 'omen-ico omen-ico--32 ' + (om.iconClass || ''), plate); el('span', null, plate, om.label);
        plate.onpointerenter = () => { tip.textContent = ''; el('div', 'rts-tip__head', tip).appendChild(Object.assign(document.createElement('b'), { textContent: om.label })); el('p', 'rts-tip__line', tip, O.omenText); tip.hidden = false; const r = plate.getBoundingClientRect(), a = hud.getBoundingClientRect(); _at(Math.max(8, r.left - a.left), r.bottom - a.top + 8); };
        plate.onpointerleave = () => { tip.hidden = true; };
      }
      const fld = el('div', 'rts-field', top);
      (O.sea || []).forEach(e => { const c = el('span', 'bhud__fx bhud__fx--' + (e.good == null ? 'even' : e.good ? 'good' : 'bad'), fld); el('b', 'bhud__fx-v', c, e.v); c.appendChild(document.createTextNode(' ' + e.label)); });
      const chip = el('span', 'bhud__fx bhud__fx--' + (O.windGood == null ? 'even' : O.windGood ? 'good' : 'bad'), fld);
      U.wind = chip; chip.textContent = O.wind;
    }
    // a ship's card: the game's own ship card, its marines cut in the plate, its hull the bar, its rowers the thin one; its
    // group's colour and number across the top
    const picOf = (q, f) => { const a = document.createElement('canvas'); a.width = US().CARD_W; a.height = US().CARD_H; US().paintShipCard(a.getContext('2d'), { fid: f, type: q.role, tier: q.s.tier }); return a; };
    const show = (cv, art, k) => { cv.width = art.width * k; cv.height = art.height * k; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(art, 0, 0, cv.width, cv.height); };
    function makeCards() {
      cards.textContent = '';
      list = S.squads.filter(q => q.side === O.me).sort((a, b) => (a.role === b.role ? a.s.y - b.s.y : a.role === 'assault' ? -1 : 1)).map(q => {
        const b = el('button', 'rts-card', cards), cv = el('canvas', 'rts-card__art', b);
        b.type = 'button'; b.setAttribute('aria-label', cls(q));
        const c = { q, b, cv, art: picOf(q, O.you) };
        el('i', null, el('span', 'rts-card__bar', b)); if (!q.s.sail) el('i', null, el('span', 'rts-card__quiver', b));
        c.n = el('span', 'rts-card__men', b); c.mark = el('span', 'rts-card__mark', b); c.ic = ico('via', c.mark);
        c.band = el('span', 'rts-card__band', b); c.grp = el('span', 'rts-card__grp', b);
        let last = 0, by = 'mouse';
        b.onpointerdown = e => { by = e.pointerType; };
        // (a finger adds it or lets it go, as on the water: battle-sea-touch.js)
        b.onclick = e => { const now = performance.now(), two = now - last < 320; last = now; if (e.ctrlKey || e.shiftKey || e.metaKey || (by !== 'mouse' && !two)) act.toggle(q); else if (!two || by === 'mouse') act.choose([q]); if (two) { if (by !== 'mouse') act.choose([q]); act.look([q]); } b.blur(); };
        b.onpointerenter = () => { hoverCard = q; }; b.onpointerleave = () => { if (hoverCard === q) hoverCard = null; };
        return c;
      });
      sizeK = 0; sizeCards();
    }
    // as on land: a whole number of device pixels an art pixel, one row while it fits, else two
    let sizeK = 0;
    function sizeCards() {
      const dpr = window.devicePixelRatio || 1, w = US().CARD_W, h = US().CARD_H, room = area.clientWidth - 36 - 270 - mp.d.offsetWidth - 14, n = list.length;
      let k = Math.max(1, Math.round(2 * dpr)), cols = n;
      const wide = (c, k) => c * (w * k / dpr + 2);
      if (wide(n, k) > room) { cols = Math.ceil(n / 2); while (k > 1 && (wide(cols, k) > room || k * h * 2 / dpr > area.clientHeight * 0.25)) k--; }
      hud.style.setProperty('--rts-cw', w * k / dpr + 'px'); hud.style.setProperty('--rts-ch', h * k / dpr + 'px'); hud.classList.toggle('is-half', k / dpr < 1.6);
      cards.style.gridTemplateColumns = 'repeat(' + cols + ', var(--rts-cw))';
      if (sizeK !== k) { sizeK = k; list.forEach(c => show(c.cv, c.art, k)); }
    }

    // the Ship dock: the one pointed at, else the one chosen; several chosen, what they are together
    function sheet(us) {
      const q = us.length === 1 ? us[0] : null, st = q && P().status(S, q);
      const key = us.map(u => [u.id, Math.round(u.s.hull / u.s.maxHull * 30), Math.round(u.s.rowers * 16), Math.round(u.s.nerve / u.s.nerve0 * 20), Math.round(u.s.marines), P().status(S, u).word].join()).join('|');
      if (key === skey) return;
      skey = key;
      sq.d.classList.toggle('is-closed', !us.length); sq.body.textContent = ''; sq.sub.textContent = '';
      if (!us.length) return;
      const mine = us[0].side === O.me, f = mine ? O.you : O.them, dpr = window.devicePixelRatio || 1, k = Math.max(1, Math.round(2 * dpr));
      sq.d.classList.toggle('is-foe', !mine); sq.d.style.setProperty('--rts-sheet-side', mine ? 'var(--accent-gold)' : FD(f).dot || 'var(--bhud-danger)');
      if (!mine) { const i = el('img', 'rts-dock__medal', sq.sub); i.alt = ''; i.src = 'img/heraldry/' + f + '.png'; }
      el('span', null, sq.sub, q ? cls(q) : us.length + ' ships');
      const box = el('div', 'rts-unit', sq.body), pic = el('div', 'rts-unit__pic', box), cv = el('canvas', null, pic), art = picOf(us[0], f);
      show(cv, art, k); cv.style.width = art.width * k / dpr + 'px'; cv.style.height = art.height * k / dpr + 'px';
      if (!q) el('span', 'rts-unit__many', pic, '×' + us.length);
      const info = el('div', 'rts-unit__info', box), cs = el('div', 'rts-unit__counts', info), men = Math.round(us.reduce((a, u) => a + u.s.marines, 0)), full = Math.round(us.reduce((a, u) => a + u.s.maxMarines, 0));
      const c = el('span', 'rts-unit__count' + (men <= full / 2 ? ' is-low' : ''), cs); el('i', null, c, 'Marines'); el('b', null, c, String(men)); el('small', null, c, '/ ' + full);
      const av = g => us.reduce((a, u) => a + g(u.s), 0) / us.length, say = (v, a, b, c) => (v > 0.6 ? a : v > 0.34 ? b : c), tone = v => say(v, '', 'is-shaken', 'is-wavering');
      const meter = (lab, v, word) => { const t = tone(v), n = el('div', 'rts-unit__nerve', info); el('span', 'rts-unit__label', n, lab); el('span', 'rts-unit__word ' + t, n, word); const b = el('span', 'rts-unit__bar ' + t, n); el('i', null, b).style.width = Math.round(100 * Math.max(0, v)) + '%'; };
      const hu = av(s => s.hull / s.maxHull), ro = av(s => s.rowers), ne = av(s => s.nerve / s.nerve0);
      meter('Hull', hu, say(hu, 'Sound', 'Damaged', 'Failing')); if (!us[0].s.sail) meter('Rowers', ro, say(ro, 'Fresh', 'Tiring', 'Spent')); meter('Nerve', ne, say(ne, 'Steady', 'Shaken', 'Wavering'));
      const d = el('div', 'rts-unit__doing' + (st && st.tone === 'threat' ? ' is-bad' : ''), box);
      if (q) { ico(st.mark, d); el('span', null, d, st.word); }
      else { const t = us.filter(u => P().status(S, u).tone === 'threat').length, w = us.filter(u => u.free && u.order.type === 'hold').length; ico(t ? 'warn' : 'signum', d); el('span', null, d, t ? t + (t === 1 ? ' is in trouble' : ' are in trouble') : w ? w + (w === 1 ? ' waits for orders' : ' wait for orders') : us.every(u => P().status(S, u).word === 'Holding') ? 'All holding' : 'All at their orders'); }
    }
    const _at = (x, y) => { tip.style.setProperty('--x', x + 'px'); tip.style.setProperty('--y', y + 'px'); };
    // an order's tooltip, over its button: its word and key, what it does, what is good and bad about it, why it cannot be given
    function tipOver(b, word, key, line, fx, off) {
      tip.textContent = ''; const h = el('div', 'rts-tip__head', tip); el('b', null, h, word); el('kbd', null, h, key); el('p', 'rts-tip__line', tip, line);
      const u = el('ul', 'rts-tip__fx', tip); fx.forEach(([s, t]) => { const li = el('li', s > 0 ? 'is-pos' : 'is-neg', u); el('i', null, li, s > 0 ? '+' : '−'); el('span', null, li, t); });
      if (off) el('p', 'rts-tip__off', tip, off);
      tip.hidden = false; const r = b.getBoundingClientRect(), a = hud.getBoundingClientRect(); _at(Math.max(8, r.left - a.left + r.width / 2 - tip.offsetWidth / 2), r.top - a.top - tip.offsetHeight - 14);
    }
    // the orders of the chosen ships, as the land's: a button lit when it is all of theirs
    function ordersOf(us) {
      const rally = O.rally();
      const key = rally + us.map(q => [q.id, q.stance, q.aim, q.fast, q.order.type, q.free, q.s.state, q.cutT > 0, P().canRun(q), P().canCut(q)].join()).join('|') + '#' + O.group(us);
      if (key === okey) return;
      okey = key; orders.hidden = !us.length && !rally; orders.textContent = ''; if (!us.length) tip.hidden = true;
      let set = null, name = '';
      if (rally) {
        const at = el('span', 'rts-keyed', el('span', 'rts-set', orders)), b = el('button', 'rts-ob', at); b.type = 'button'; ico('signum', b); el('span', 'rts-ob__word', b, 'Rally'); if (!touch()) el('kbd', 'rts-key', at, 'G');
        b.onclick = () => { tip.hidden = true; act.rally(); b.blur(); };
        b.onpointerenter = () => tipOver(b, 'Rally', 'G', 'The sign’s promise: every crew takes heart, once.', []); b.onpointerleave = () => { tip.hidden = true; };
      }
      if (us.length) ORDERS.forEach(([grp, id, word, mark, k, who, on, can, line, fx]) => {
        const l = us.filter(who); if (!l.length) return;
        if (grp !== name) { set = el('span', 'rts-set', orders); name = grp; }
        const two = id === 'shear' || id === 'board' || id === 'hulls' || id === 'fast', at = two ? set : el('span', 'rts-keyed', set), b = el('button', 'rts-ob', at), able = !can || any(l, can), g = id === 'group' && O.group(us);
        b.type = 'button'; ico(mark, b); el('span', 'rts-ob__word', b, g ? 'Ungroup' : word); if (on) b.setAttribute('aria-pressed', String(all(l, on))); if (!two && !touch()) el('kbd', 'rts-key', at, k);
        b.disabled = !able;
        b.onclick = () => { act.give(id); okey = '-'; b.blur(); };
        b.onpointerenter = () => tipOver(b, g ? 'Ungroup' : word, k, line, fx, able ? '' : id === 'fast' ? 'The rowers are spent.' : id === 'board' ? 'Too few marines left.' : 'Not yet.');
        b.onpointerleave = () => { tip.hidden = true; };
      });
      place();
    }
    // the groups in the Fleet's head: a click chooses one, twice looks at it
    let gkey = '';
    function groups() {
      const G = O.groups(), key = JSON.stringify(Object.keys(G).map(n => [n, G[n].map(q => q.id)]));
      if (key === gkey) return;
      gkey = key; chips.textContent = '';
      Object.keys(G).forEach(n => { const t = el('button', 'rts-dock__chip', chips, n); t.type = 'button'; t.dataset.grp = n; t.setAttribute('aria-label', 'Group ' + n); let last = 0; t.onclick = () => { const now = performance.now(); act.group(+n, now - last < 320); last = now; t.blur(); }; });
      list.forEach(c => { const n = Object.keys(G).find(n => G[n].includes(c.q)); c.band.hidden = c.grp.hidden = !n; if (n) { c.b.dataset.grp = n; c.grp.textContent = n; } else delete c.b.dataset.grp; });
      place();
    }
    // the Fleet in the middle between the corners, the orders over it, the Charge over those
    function place() {
      const W = area.clientWidth, e = 10, gap = 8, L = e + sq.d.offsetWidth + gap, R = W - e - mp.d.offsetWidth - gap, w = fl.d.offsetWidth, x = Math.max(L, Math.min(R - w, W / 2 - w / 2)), foot = e + fl.d.offsetHeight;
      fl.d.style.left = x + 'px';
      [over, chargeAt].forEach(o => { o.style.left = x + w / 2 - 320 + 'px'; o.style.width = '640px'; });
      // (a narrow window: the orders go over the Ship's dock, not into it)
      const half = orders.hidden ? 0 : orders.offsetWidth / 2, hits = x + w / 2 - half < L || x + w / 2 + half > R, up = hits ? Math.max(foot, e + sq.d.offsetHeight, e + mp.d.offsetHeight) : foot;
      over.style.bottom = up + 12 + 'px'; chargeAt.style.bottom = foot + 74 + 'px';
      hud.style.setProperty('--rts-dock-body', Math.max(fl.d.offsetHeight, mp.d.offsetHeight) - 36 + 'px');
    }
    const onResize = () => { if (S) { sizeCards(); place(); } };
    addEventListener('resize', onResize);
    const destroy = () => { removeEventListener('resize', onResize); hud.remove(); duels.remove(); skip.remove(); area.classList.remove('is-arriving'); };

    // the map: the sea, each ship its length and way, what the camera sees
    const MAP = [212, 144];
    function drawMap(o) {
      const dpr = window.devicePixelRatio || 1, g = mapCv.getContext('2d'), k = Math.min(MAP[0] / S.w, MAP[1] / S.h), MW = Math.round(S.w * k), MH = Math.round(S.h * k);
      if (mapCv.width !== Math.round(MW * dpr) || mapCv.height !== Math.round(MH * dpr)) { mapCv.width = Math.round(MW * dpr); mapCv.height = Math.round(MH * dpr); mapCv.style.width = MW + 'px'; mapCv.style.height = MH + 'px'; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#1d5068'; g.fillRect(0, 0, MW, MH);
      g.save(); g.beginPath(); g.rect(0, 0, MW, MH); g.clip(); if (O.turned) { g.translate(MW, MH); g.rotate(Math.PI); }      // (as the sea is, in 2D, for the defender)
      if (o.wedge) { g.beginPath(); o.wedge.forEach((p, i) => (i ? g.lineTo(p[0] * k, p[1] * k) : g.moveTo(p[0] * k, p[1] * k))); g.closePath(); g.fillStyle = 'rgba(255,255,255,0.10)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 1; g.stroke(); }
      if (S.phase === 'plan') { const Z = P().zone(S, O.me); g.strokeStyle = 'rgba(240,196,72,0.9)'; g.lineWidth = 1; g.setLineDash([3, 2]); const x = Math.max(1, Z.x0 * k), y = Math.max(1, Z.y0 * k); g.strokeRect(x, y, Math.min(MW - 1, Z.x1 * k) - x, Math.min(MH - 1, Z.y1 * k) - y); g.setLineDash([]); }
      S.ships.forEach(s => {
        if (s.state === 'gone' || s.state === 'sink') return;
        const c = Math.cos(s.h) * 4, n = Math.sin(s.h) * 4, x = s.x * k, y = s.y * k, hot = o.sel && o.sel.includes(s.q), d = FD(s.side === O.me ? O.you : O.them);
        if (hot) { g.strokeStyle = '#fff3c4'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - c, y - n); g.lineTo(x + c, y + n); g.stroke(); }
        g.strokeStyle = s.state === 'prize' ? '#8a9298' : s.side !== O.me && O.themTone ? O.themTone : d.light || d.dot || (s.side === O.me ? '#e8c156' : '#e0604a'); g.lineWidth = 3; g.beginPath(); g.moveTo(x - c, y - n); g.lineTo(x + c, y + n); g.stroke();
      });
      g.restore();
    }
    const toMap = e => { const r = mapCv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; act.goTo((O.turned ? 1 - x : x) * S.w, (O.turned ? 1 - y : y) * S.h); };
    let md = false; mapBox.onpointerdown = e => { md = true; mapBox.setPointerCapture(e.pointerId); toMap(e); }; mapBox.onpointermove = e => { if (md) toMap(e); }; mapBox.onpointerup = () => { md = false; };

    // one line a kind of news: said again soon, it counts up
    function alert(kind, one, many, mark, tone, ship) {
      const now = performance.now(), l0 = U.lines.find(l => l.kind === kind && now - l.t < 6000);
      if (l0) { l0.n++; l0.t = now; if (many) l0.w.textContent = many(l0.n); if (ship) l0.ship = ship; return; }
      const b = el('button', 'rts-alert' + (tone ? ' is-' + tone : ''), U.al); b.type = 'button'; ico(mark, b); const l = { b, kind, n: 1, t: now, ship, w: el('span', null, b, one) };
      b.onclick = () => { if (l.ship) act.goTo(l.ship.x, l.ship.y, true, l.ship.q); b.blur(); };
      U.lines.push(l); while (U.lines.length > 5) U.lines.shift().b.remove();
    }

    function open(sim, o) {
      S = sim; O = o; okey = skey = gkey = '-'; U.lines.forEach(l => l.b.remove()); U.lines = [];
      head(); makeCards(); chargeAt.hidden = false; U.charge.classList.remove('is-going'); fl.sub.textContent = S.ships.filter(s => s.side === O.me).length + ' ships';
      duels.textContent = ''; mapCv.width = 0; drawMap({}); sheet([]); ordersOf([]); groups(); place();
    }
    // the fleets coming in: only the water, and a way to skip it
    const skip = el('button', 'battle-skip sea-skip', area, 'Skip'); skip.type = 'button'; skip.hidden = true; skip.onclick = () => { skip.blur(); act.skip(); };
    function arriving(on, quiet) { area.classList.toggle('is-arriving', on); skip.hidden = !on || !!quiet;   // (quiet: the omens' scene has a Skip of its own)
      if (!on) { sizeCards(); place(); } }
    const tugs = new Map();
    function frame(o) {
      const t = S.t, over1 = S.phase === 'done' || S.phase === 'resolve', plan = S.phase === 'plan';
      text(U.clock, over1 ? (S.winner === O.me ? 'Victory' : 'Defeat') : Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'));
      U.clock.classList.toggle('is-won', over1 && S.winner === O.me); U.clock.classList.toggle('is-lost', over1 && S.winner !== O.me);
      text(U.wind, o.wind);
      ['atk', 'def'].forEach(k => { const e = U.side[k], n = S.ships.filter(s => s.side === k && (s.state === 'ok' || s.state === 'lock')).length, bd = plan ? 'steady' : P().band(S, k); css(e.bar, '--rts-fill', Math.max(0, Math.min(1, (plan ? 100 : S.morale[k]) / 100))); text(e.st, bd === 'steady' ? '' : bd); klass(e.st, 'rts-army__state is-' + bd); text(e.n, n + (n === 1 ? ' ship' : ' ships')); });
      hide(time, plan || over1); hide(U.leave, over1 || (plan && !O.leave));
      text(U.leave.lastChild, plan ? 'Leave' : armed > performance.now() ? 'Confirm retreat' : 'Retreat'); attr(U.pause, 'aria-pressed', o.paused); U.speeds.forEach((b, i) => attr(b, 'aria-pressed', !o.paused && o.speed === [1, 2, 4][i]));
      list.forEach(c => {
        const q = c.q, s = q.s, up = live(q), st = P().status(S, q), bad = st.tone === 'threat';
        { const on = o.sel.includes(q); attr(c.b, 'aria-pressed', on); c.b.classList.toggle('is-picked', on); } css(c.b, 'opacity', up ? '' : 0.4); text(c.n, up ? Math.round(s.marines) : '');
        css(c.n, 'color', s.marines <= s.maxMarines / 2 ? 'var(--bhud-danger)' : '');
        css(c.b, '--rts-nerve', up ? share(s.hull / s.maxHull) : 0); css(c.b, '--rts-ammo', up ? share(s.rowers) : 0);
        hide(c.mark, !up || plan || st.word === 'Holding'); c.mark.classList.toggle('is-bad', bad); if (c.m !== st.mark) { c.m = st.mark; c.ic.className = 'roman-ico roman-ico--' + st.mark; }
      });
      groups();
      const pt = hoverCard || o.hover, us = pt && live(pt) ? [pt] : o.sel.filter(live); sheet(us); ordersOf(over1 ? [] : o.sel.filter(live));
      const now = performance.now(); U.lines = U.lines.filter(l => { if (now - l.t < 7000) return true; l.b.remove(); return false; });
      if ((U.mt = (U.mt || 0) - 1) <= 0) { U.mt = 6; drawMap(o); }
      // over two grappled ships: the men each has left, meeting where the fight stands
      o.duels.forEach(d => {
        let e = tugs.get(d.id);
        if (!e) { e = el('div', 'sea-tug', duels); e.innerHTML = '<b></b><span><i></i></span><b></b>'; tugs.set(d.id, e); }
        hide(e, !d.p); e.seen = now; if (!d.p) return;
        css(e, 'transform', 'translate(-50%, -100%) translate(' + Math.round(d.p.x) + 'px,' + Math.round(d.p.y) + 'px)');
        const b = e.children; text(b[0], d.us); text(b[2], d.foe); css(b[1].firstChild, 'width', Math.round(100 * d.us / Math.max(1, d.us + d.foe)) + '%');
      });
      tugs.forEach((e, k) => { if (now - e.seen > 120) { e.remove(); tugs.delete(k); } });
    }
    const select = on => { if (U.select) U.select.setAttribute('aria-pressed', String(!!on)); };
    return { open, frame, arriving, alert, destroy, select, U, hoverCard: () => hoverCard };
  }
  II.seaBattle = Object.assign(II.seaBattle || {}, { ui: { mount } });
})();

;
// js/battle-sea-touch.js
/* ============================================================================
 * battle-sea-touch.js — the sea battle by touch (docs/features/naval-v3.md), as the field battle's is (battle-rts-3d-touch.js), in
 * 3D and in 2D. The mouse and the keys stay battle-sea.js's; a finger or a pen is this file's, on any build.
 *
 * One finger:
 *   tap one of yours      add it to the chosen; tap a chosen one again: let that one go; twice: all of its kind in view
 *   tap the water         let them all go (none chosen, twice: the view of the whole sea)
 *   tap an enemy          the chosen attack it (twice: at ramming speed)
 *   tap a friend boarding the chosen ram ships tie up beside him and send their men across
 *   drag from a chosen    the chosen go where it is dropped, their ghosts on the water; on an enemy: attack; on a friend boarding: join
 *                         (from one not chosen: a pan, as from the water)
 *   hold the water        (ships chosen) a ring fills; lift: go there; drag on: the line they form on
 *   hold any ship         its card in the Ship dock, till the next touch
 *   drag the water        pan; the Select pill on: the next drag draws a box, yours in it are added
 * An order given on the water lets the chosen go after it, a beat later (a second tap can still make it ramming speed).
 * Two fingers: pinch (zoom), in 3D also twist (turn) or both up or down (tilt), each locked from where they landed.
 * bind(H) → unbind; H: battle-sea.js's handle (run). II.seaBattle.touch.
 * ==========================================================================*/
(function () {
  'use strict';
  const V = () => window.BATTLE_RTS.view3d.touch;
  const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const turnOf = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  function bind(H) {
    const mark = cls => { const d = document.createElement('div'); d.className = cls; d.hidden = true; H.root.appendChild(d); return d; };
    const box = mark('rts-3d-box'), ring = mark('rts-3d-hold');
    ring.style.setProperty('--hold-ms', V().hold + 'ms');
    const at = (e, x, y) => { e.style.setProperty('--x', x + 'px'); e.style.setProperty('--y', y + 'px'); };
    const touches = new Map();
    let g = null, holdT = 0, twin = null, letGoT = 0, last = { t: 0 };

    const isDouble = (kind, p, ship) => {
      const now = performance.now(), d = now - last.t < V().double && last.kind === kind && Math.hypot(p.x - last.x, p.y - last.y) < 24 && last.ship === ship;
      last = d ? { t: 0 } : { t: now, x: p.x, y: p.y, ship, kind };
      return d;
    };
    const cancelLetGo = () => { if (letGoT) { clearTimeout(letGoT); letGoT = 0; } };
    const letGoSoon = () => { cancelLetGo(); letGoT = setTimeout(() => { letGoT = 0; H.clear(); }, V().double); };
    const cancelHold = () => { if (holdT) { clearTimeout(holdT); holdT = 0; } ring.hidden = true; ring.classList.remove('is-armed'); };
    const endPreview = () => { H.preview(null); H.slow(false); };
    // what lies under a point: theirs (to attack), a friend in a boarding the chosen could join, else the water
    const target = (x, y) => { const f = H.shipAt(x, y, H.foe()); if (f && H.phase() === 'fight') return { foe: f }; const p = H.shipAt(x, y); return p && H.joins(p) ? { pal: p } : null; };
    const order = (x, y, fast) => {
      const t = target(x, y);
      if (t && t.foe) H.attack(t.foe, fast); else if (t && t.pal) H.join(t.pal, fast); else { const w = H.groundAt(x, y); if (!w) return false; H.moveAt(w, fast); }
      return true;
    };

    const down = e => {
      if (e.pointerType === 'mouse' || !H.on()) return;
      e.preventDefault();
      try { e.target.setPointerCapture(e.pointerId); } catch (_) { /* (a pointer already up) */ }
      const p = H.pt(e);
      touches.set(e.pointerId, p);
      if (touches.size === 2) {                                      // a second finger: the camera's, whatever was begun
        cancelHold(); endPreview(); box.hidden = true; g = null; H.held(true);
        const [a, b] = [...touches.values()], m = mid(a, b), d0 = dist(a, b), a0 = angle(a, b);
        twin = { mode: null, pd: d0, pa: a0, pm: m, p0: [a, b], moved: new Set() };
        return;
      }
      if (touches.size > 2) return;
      H.hover(null);                                                 // (a held ship's card goes at the next touch)
      const ship = H.shipAt(p.x, p.y), mine = ship && ship.side === H.me();
      g = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, ship, held: false, kind: H.intro() ? 'pan' : H.boxMode() ? 'box' : mine ? 'ship' : 'water', g0: H.groundAt(p.x, p.y) };
      if (g.kind === 'box' || g.kind === 'pan') return;
      if (ship) {
        holdT = setTimeout(() => { holdT = 0; if (g && g.ship === ship && (g.kind === 'ship' || g.kind === 'water')) { g.held = true; H.hover(ship); } }, V().hold);
      } else if (H.sel().length && (H.phase() === 'plan' || H.phase() === 'fight')) {
        at(ring, p.x, p.y); ring.hidden = false;
        holdT = setTimeout(() => { holdT = 0; if (g && g.kind === 'water') { g.kind = 'armed'; ring.classList.add('is-armed'); H.slow(true); } }, V().hold);
      }
    };

    const move = e => {
      if (e.pointerType === 'mouse' || !H.on()) return;
      const p = H.pt(e);
      if (touches.has(e.pointerId)) touches.set(e.pointerId, p);
      if (twin && touches.size >= 2) {
        const [a, b] = [...touches.values()], t = V(), d = dist(a, b), an = angle(a, b), m = mid(a, b), flat = H.flat();
        if (!twin.mode) {
          twin.moved.add(e.pointerId);                               // (both fingers moved since: battle-rts-3d-touch.js)
          if (twin.moved.size < 2) return;
          twin.moved.clear();
          // (the field's reading of two fingers, battle-rts-3d-touch.js; flat, any of it pinches and pans)
          if (flat) { if (Math.abs(d - dist(...twin.p0)) >= t.pinchLock || dist(m, mid(...twin.p0)) >= t.pinchLock) twin.mode = 'zoom'; }
          else twin.mode = II.rts.touch3d.twoFinger(t, twin.p0[0], twin.p0[1], a, b);
          if (twin.mode) { twin.pd = d; twin.pa = an; twin.pm = m; H.freeIntro(); }
          return;
        }
        if (twin.mode === 'zoom') { if (twin.pd > 0 && d > 0) H.pinch(d / twin.pd, m.x, m.y); if (flat) H.panBy(m.x - twin.pm.x, m.y - twin.pm.y); twin.pd = d; twin.pm = m; }
        else if (twin.mode === 'turn') { H.turn(m.x, m.y, turnOf(twin.pa, an) * t.twist); twin.pa = an; }
        else if (twin.mode === 'tilt') { H.tilt(m.y - twin.pm.y); twin.pm = m; }
        return;
      }
      if (!g || g.id !== e.pointerId) return;
      const t = V(), far = Math.hypot(p.x - g.x0, p.y - g.y0), px = g.x, py = g.y;
      g.x = p.x; g.y = p.y;
      const pan = () => { H.freeIntro(); if (!H.grab(g.g0, p.x, p.y)) { H.panBy(p.x - px, p.y - py); g.g0 = H.groundAt(p.x, p.y); } };
      switch (g.kind) {
        case 'water': if (far > t.drag) { cancelHold(); g.kind = 'pan'; pan(); } break;
        case 'pan': if (far > t.drag) pan(); break;
        case 'ship':
          if (far <= t.drag) break;
          cancelHold();
          if (!H.sel().includes(g.ship) || (H.phase() !== 'plan' && H.phase() !== 'fight')) { g.kind = 'pan'; pan(); break; }
          g.kind = 'drag'; H.slow(true);
          // falls through
        case 'drag': { const w = target(p.x, p.y) ? null : H.groundAt(p.x, p.y); H.preview(w ? H.placeAt(w) : null); break; }
        case 'armed':
          if (far < window.BATTLE_RTS.line.minDrag) break;
          cancelHold(); g.kind = 'line'; g.l0 = H.groundAt(g.x0, g.y0);
          // falls through
        case 'line': { const w = H.groundAt(p.x, p.y); if (g.l0 && w) H.preview(H.placeLine(g.l0, w)); break; }
        case 'box':
          if (far <= t.drag) break;
          box.hidden = false; at(box, Math.min(g.x0, p.x), Math.min(g.y0, p.y));
          box.style.setProperty('--w', Math.abs(p.x - g.x0) + 'px'); box.style.setProperty('--h', Math.abs(p.y - g.y0) + 'px');
          break;
      }
    };

    const up = e => {
      if (e.pointerType === 'mouse') return;
      touches.delete(e.pointerId);
      if (twin) { if (touches.size < 2) { twin = null; H.held(false); } g = null; return; }
      if (!g || g.id !== e.pointerId) return;
      cancelHold(); box.hidden = true;
      const d = g, p = H.pt(e), ghosts = H.ghosts();
      g = null; endPreview();
      if (e.type === 'pointercancel' || d.held || !H.on()) return;
      const phase = H.phase(), orders = phase === 'plan' || phase === 'fight';
      if (d.kind === 'ship') {
        const q = H.shipAt(p.x, p.y, H.me());
        if (!q) return;
        if (isDouble('ship', p, q)) H.kindOf(q); else H.toggle(q);
      } else if (d.kind === 'drag' && orders) {
        cancelLetGo(); if (ghosts) H.send(ghosts); else order(p.x, p.y, false); letGoSoon();
      } else if (d.kind === 'armed' && orders) {
        const w = H.groundAt(d.x0, d.y0); if (w) { cancelLetGo(); H.moveAt(w, false); letGoSoon(); }
      } else if (d.kind === 'line' && orders) {
        if (ghosts) { cancelLetGo(); H.send(ghosts); letGoSoon(); }
      } else if (d.kind === 'box') {
        H.boxMode(false);
        if (Math.abs(p.x - d.x0) < V().drag && Math.abs(p.y - d.y0) < V().drag) return;
        H.addIn(Math.min(d.x0, p.x), Math.min(d.y0, p.y), Math.max(d.x0, p.x), Math.max(d.y0, p.y));
      } else if (d.kind === 'water') {
        const t = target(p.x, p.y), twice = isDouble('tap', p, t && (t.foe || t.pal));
        if (t && H.sel().length && orders) { cancelLetGo(); if (t.foe) H.attack(t.foe, twice); else H.join(t.pal, twice); letGoSoon(); }
        else if (!t && H.sel().length) { cancelLetGo(); H.clear(); }
        else if (!t && twice) H.wide();
      }
    };

    const els = H.canvases, on = (t, f) => els.forEach(c => c.addEventListener(t, f));
    on('pointerdown', down); on('pointermove', move); on('pointerup', up); on('pointercancel', up);
    return function unbind() {
      cancelHold(); cancelLetGo();
      els.forEach(c => { c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); });
      box.remove(); ring.remove(); touches.clear(); twin = null; g = null;
    };
  }

  II.seaBattle = Object.assign(II.seaBattle || {}, { touch: { bind } });
})();

;
// js/battle-sea.js
/* ============================================================================
 * battle-sea.js — the sea battle, every ship a unit of its own, seen in 3D or in 2D (docs/features/naval-v3.md). II.seaBattle.
 *
 * battle-naval.js opens every sea battle (the stage, the augury on the deck, the weather, the result); where this
 * battle is asked for it hands it over here: run(c) lays its own canvas and bar over the stage, until the battle's end or stop().
 * The rules (battle-sea-sim.js) step it, both fleets by them, your orders through their one door; ships are chosen and sent as units on
 * land are (battle-rts-3d-input.js's mouse, battle-rts-keys.js's keys). Here: the rules' sea laid out at the field's scale, each ship's
 * motion between the ticks and on the swell, the men (the game's own pictures, four sides), the wakes, arrows, fire and wrecks, the
 * fleets' coming in, the camera's places, the orders and the marks on the water. One battle at a time: its state is the file's.
 * Two views of the one battle: 3D (E3: battle-sea-water.js on WebGL) and 2D (battle-sea-2d.js, on a 2D canvas); E is the one in use,
 * and X, its stage, says X.flat for the 2D one. Only the drawing differs, and the camera: in 2D it has no turn and no tilt.
 *
 * run({ attacker, defender, area, side, terrain, sea, weather, light, season, wind, omen, omenText, level, veil, names, seaFx, flat, onLeave, onOver })
 *   side: yours ('atk' | 'def'); flat: in 2D; terrain: the rules' (deep | coastal | strait), sea: its look (open | coast | strait); onOver(result, why):
 *   why: { atk, def } — how many ships each way took, of each side ({ ram, bow, fire, taken }).
 *   rite: the omens read in 3D first, in this sea (omen-3d.js, omen-3d-sea.js): the fleets wait for it.
 * supported(): the 3D one can be drawn (WebGL 2, and the field battle's 3D loaded); without it the battle is in 2D. current(): the battle running, for checks.
 * ==========================================================================*/
(function () {
  'use strict';
  const B = () => II.seaBattle, P = II.seaBattle.sim, C3 = II.rts.camera3d, US = window.UnitSprites;
  const SEA = II.seaBattle.water, SHIP = II.seaBattle.ships;
  const KS = 3.25;                                   // world px a unit of the sim's sea: a keel of 140 is 35 m, 13 px a metre
  let W = 0, H = 0;                                       // the sea, at the field's scale: run
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), rand = Math.random;
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const other = side => (side === 'atk' ? 'def' : 'atk');
  const el = (tag, cls, host) => { const e = document.createElement(tag); if (cls) e.className = cls; if (host) host.appendChild(e); return e; };
  // The stage: a canvas for each view, kept from battle to battle.
  const root = el('div', 'sea3d'), CVS = [el('canvas', 'sea3d__view', root), el('canvas', 'sea3d__view', root)]; let cv = CVS[0];
  const boxEl = el('div', 'rts-3d-box', root), hint = el('div', 'sea-hint', root);
  boxEl.hidden = hint.hidden = true;

  // ── The men's pictures: each fleet's heavy foot and its archers, from four sides; smoke and flames beside them ──
  const SLOT = 48, ATLAS = 1024, FOOT = 34, WAYS = ['right', 'left', 'front', 'back'];
  const FOOTF = ['stand', 'walk0', 'walk1', 'walk2', 'walk3', 'atk0', 'atk1', 'hit'];
  let SH = null;
  // (in small steps, ahead of the battle: ahead, below)
  let _sheet = null;
  const sheetAhead = fids => { const M = _sheet = { key: fids.join(), it: sheetSteps(fids), made: null }; return () => { if (M.it) { const r = M.it.next(); if (r.done) { M.made = r.value; M.it = null; } } return !M.it; }; };
  function paintSheet(fids) { if (!_sheet || _sheet.key !== fids.join()) sheetAhead(fids); const M = _sheet; _sheet = null; if (M.it) { let r; do r = M.it.next(); while (!r.done); M.made = r.value; } return M.made; }
  function* sheetSteps(fids) {
    const c = document.createElement('canvas');
    c.width = c.height = ATLAS;
    const x = c.getContext('2d', { willReadFrequently: true }), per = Math.floor(ATLAS / SLOT), slots = {};
    let n = 0;
    const next = () => { const i = n++; return { x: (i % per) * SLOT, y: Math.floor(i / per) * SLOT }; };
    const foot = s => { const d = x.getImageData(s.x, s.y, SLOT, SLOT).data; for (let y = SLOT - 1; y >= 0; y--) for (let i = 0; i < SLOT; i++) if (d[(y * SLOT + i) * 4 + 3] > 128) return y; return FOOT; };
    const shoot = {};
    for (const fid of new Set(fids)) {
      const fac = US.mergeFaction(fid), v3 = US.framesV3('arc', fid);
      const bow = shoot[fid] = v3.includes('b_draw') ? ['b_nock', 'b_draw', 'b_loose', 'b_rest'] : v3.includes('s_throw') ? ['s_whirl0', 's_whirl2', 's_throw', 's_rest'] : ['j_aim', 'j_cast', 'j_follow', 'j_rest'];
      for (const [cls, frames] of [['heavy', FOOTF], ['arc', ['stand', 'walk0', 'walk1', 'walk2', 'walk3', 'hit', 'd_ready', 'd_atk0', 'd_atk1'].concat(bow)]]) {
        const cell = US.cellFor(cls), base = US.BASELINE[cls];
        let fy = null;
        for (const way of WAYS) for (const frame of frames) {
          const s = next();
          x.save(); x.beginPath(); x.rect(s.x, s.y, SLOT, SLOT); x.clip();
          if (way === 'left') { x.translate(s.x + SLOT / 2 + cell.w / 2, s.y + FOOT - 14 - base + 8); x.scale(-1, 1); } else x.translate(s.x + SLOT / 2 - cell.w / 2, s.y + FOOT - 14 - base + 8);
          US.drawImproved(x, fac, cls, { shadows: false, variant: { tier: 2, frame, view: way === 'front' || way === 'back' ? way : undefined } });
          x.restore();
          if (fy == null) fy = foot(s);
          s.f = fy; slots[fid + '|' + cls + '|' + way + '|' + frame] = s;
          yield;
        }
        const s = next(), a = slots[fid + '|' + cls + '|right|stand'];             // fallen: the man laid down
        x.save(); x.translate(s.x + SLOT / 2, s.y + SLOT / 2); x.rotate(Math.PI / 2); x.drawImage(c, a.x, a.y, SLOT, SLOT, -SLOT / 2, -SLOT / 2, SLOT, SLOT); x.restore();
        s.f = foot(s); slots[fid + '|' + cls + '|dead'] = s;
      }
    }
    // puffs of smoke: lumps of three greys in whole pixels; flames, four licks
    const puffs = [], flames = [];
    const h = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let k = 0; k < 6; k++) {
      const s = next(), T = k < 3 ? ['#2a2623', '#3c3733', '#544e49'] : ['#57524d', '#736d67', '#938d86'];
      for (let y = 0; y < 16; y++) for (let i = 0; i < 16; i++) {
        let d = 9; for (let b = 0; b < 5; b++) d = Math.min(d, Math.hypot(i - 5 - h(k, b) * 6, y - 5 - h(b, k + 9) * 6) / (3 + h(k + b, 4) * 2.6));
        if (d > 1) continue;
        x.fillStyle = T[clamp(Math.round((1 - (y + i * 0.4) / 18) * 2 + (h(i, y + k) - 0.5) * 0.8), 0, 2)]; x.fillRect(s.x + i, s.y + y, 1, 1);
      }
      puffs.push(s);
    }
    for (let k = 0; k < 4; k++) {
      const s = next();
      for (let y = 0; y < 16; y++) { const u = y / 15, wd = Math.sin(Math.pow(u, 1.6) * Math.PI * 0.82 + 0.25) * 5, cx = 6 + Math.sin(u * 4 + k * 1.6) * 1.6 * (1 - u); for (let i = 0; i < 12; i++) { const e = Math.abs(i - cx) / Math.max(0.6, wd); if (e > 1) continue; x.fillStyle = e < 0.35 && u > 0.5 ? '#ffe97a' : e < 0.7 && u > 0.25 ? '#ffb02e' : '#e8541a'; x.fillRect(s.x + i, s.y + y, 1, 1); } }
      flames.push(s);
    }
    return { cv: c, slots, puffs, flames, shoot };
  }

  // ── The battle's state ─────────────────────────────────────────────────────
  const E3 = {
    create: SEA.create, look: SEA.look, camera: () => { const k = C3.create({ S: { world: { w: W, h: H } } }); k.landAt = () => 0; k.landTop = (x, z) => Math.max(X.seaLook.h * 0.9, X.land ? X.land.at(x, z) + 24 : 0); return k; },
    project: C3.project, groundAt: C3.groundAt, wedge: k => C3.wedge(k, 9000), tick: (k, raw) => C3.tick(k, null, raw), zoom: (k, dy) => { C3.zoomBy(k, dy); k.dist = Math.max(120, k.dist); }, drag: C3.turnBy, windTurns: SEA.windTurns,
    pinch: (k, by, x, y) => { C3.zoomAt(k, by, x, y); k.dist = Math.max(120, k.dist); }, pan: C3.panBy, grab: C3.grabPan, turn: C3.turnAbout, tilt: C3.tiltBy, windStep: SEA.windStep,
  };
  const stages = []; let E = E3;
  let X = null, S = null, cam = null, tex = null, views = [], parts = [], arrows = [], shake = 0, acc = 0, last = 0, al = 1, spd = 1, paused = false, ended = 0, slow = false;
  let sel = [], groups = {}, boxed = null, ordersOn = false, ordersHeld = false, drag = null, follow = null, preset = 'behind';
  const kits = {};
  let c = null, me = 'atk', foe = 'def', fwd = 1, raf = 0, HUD = null, MEN = null, help = null, rallies = 0;      // the battle's terms (run), the player's side, the way his fleet faces

  // Two fleets of one people: theirs under undyed cloth and plain shields.
  const PLAIN = { flag: '#e6dcc2', flagDk: '#a89878', shield: '#c8bb98', shieldRim: '#8a7a58', sailDk: '#d8ccac', sailMd: '#c4b690', sailLt: '#efe6cf', sailHi: '#fff8e6', sailShade: '#a89878' }, _plain = new Map();
  const plainOf = kit => { if (!_plain.has(kit)) _plain.set(kit, Object.assign({}, kit, PLAIN)); return _plain.get(kit); };

  /** The 3D sea's programs compiling ahead (at launch, or as a setup is looked at): battle-sea-water.js warm. */
  const warm = () => (supported() ? SEA.warm(CVS[0]) : null);
  /** What a battle of these fleets is made of, made before it: next() does a piece — true: all made; null: nothing to do
   *  yet but wait on the card. o: run's attacker, defender, side, sea, season. seed: run's, for what is made here to be that battle's.
   *  For the battle in 2D (o.flat, o.weather) it makes them itself, a few ms at a time, till run: turn(weather), where the omen
   *  brings another; ready(), whether all is made — asked, it hurries. */
  let _aheadOf = null;
  function ahead(o) {
    const W = o.flat ? null : warm(), alike = o.attacker.faction === o.defender.faction, todo = new Map();
    ['atk', 'def'].forEach(k => { const a = k === 'atk' ? o.attacker : o.defender, own = NAVAL.kitFor(a.faction); ((a && a.ships) || []).forEach(s => { const kit = s.builder ? NAVAL.kitFor(a.faction, s.builder) : alike && k !== o.side ? plainOf(own) : own, type = s.type === 'missile' ? 'missile' : 'assault'; todo.set([k, s.builder || '', type, s.tier || 1].join('|'), [kit, type, s.tier || 1]); }); });
    const list = [...todo.values()], seed = (rand() * 1e6) | 0, F = P.fieldFor(o.attacker.ships || [], o.defender.ships || []);
    const so = w => ({ sea: o.sea, weather: w, seed, season: o.season, w: F.w * KS, h: F.h * KS });
    const steps = o.flat ? [II.seaBattle.flat.ahead(so(o.weather))] : supported() ? [II.seaBattle.land.ahead({ sea: o.sea, seed, season: o.season, w: F.w * KS, h: F.h * KS }).next, sheetAhead([o.attacker.faction, o.defender.faction])] : [];
    let hurry = false, made = false, timer = 0;
    const next = () => {
      const e = list.pop(); if (e) { SHIP.build(...e, !!o.flat); SHIP.rig(...e, !!o.flat); return false; }
      if (steps.length) { const r = steps[0](hurry); if (r) steps.shift(); return r === null ? null : false; }
      return !W || W.done() ? true : null;
    };
    const it = { seed, next };
    if (!o.flat) return it;
    const go = () => {
      clearTimeout(timer); if (_aheadOf !== it || made) return;
      const end = performance.now() + (hurry ? 25 : 3); let r = false;
      while (r === false && performance.now() < end) r = next();
      made = r === true; if (!made) timer = setTimeout(go, hurry ? 0 : r === null ? 100 : 16);
    };
    _aheadOf = it; timer = setTimeout(go, 900);                              // (the deck itself come in first)
    return Object.assign(it, {
      turn(w) { steps.splice(0, steps.length, II.seaBattle.flat.ahead(so(w))); if (made) { made = false; go(); } },
      ready() { if (!hurry) { hurry = true; go(); } return made || _aheadOf !== it; },
    });
  }

  // Opens a battle; false where it cannot be drawn.
  function run(o) {
    stop(); _aheadOf = null;
    c = o; me = o.side || 'atk'; foe = other(me); fwd = me === 'atk' ? 1 : -1;
    const seed = o.seed != null ? o.seed : (rand() * 1e6) | 0;
    S = P.create(o.attacker, o.defender, { terrain: o.terrain, weather: o.weather, wind: o.wind, omen: o.omen, side: me, level: o.level, live: true, seed }); why = { atk: {}, def: {} };
    const so = { light: o.light, weather: o.weather, sea: o.sea, season: o.season, wind: S.wind.angle, seed, w: W = S.w * KS, h: H = S.h * KS };
    { const stage = o.area.querySelector('#bcanvas'); o.area.insertBefore(root, stage ? stage.nextSibling : o.area.firstChild); }      // (over the stage, under the result)
    const n = o.flat || !supported() ? 1 : 0; E = n ? II.seaBattle.flat : E3; cv = CVS[n]; CVS.forEach((v, i) => { v.hidden = i !== n; });
    X = stages[n]; if (!X) X = stages[n] = E.create(cv, so); else E.look(X, so);
    if (!X) { root.remove(); c = null; return false; }
    o.area.classList.add('is-rts');
    HUD = B().ui.mount(root, act);
    MEN = B().men.create({ X: () => X, at: (v, x, y, z) => at(v, x, y, z), into: (v, w) => into(v, w), viewOf: s => viewOf(s), part: p => part(p), drop });
    if (!X.flat) { SH = paintSheet([o.attacker.faction, o.defender.faction]); tex = X.kit.texture(X.gl, SH.cv); }
    kits.atk = NAVAL.kitFor(o.attacker.faction); kits.def = NAVAL.kitFor(o.defender.faction);
    const alike = o.attacker.faction === o.defender.faction; if (alike) kits[foe] = plainOf(kits[foe]);
    views = S.ships.map(view); parts = []; arrows = []; shake = 0; acc = 0; ended = 0; last = 0; border = 0; paused = false; spd = 1; sel = []; groups = {}; drag = null; intro = null; hover = null; firstRam = false;
    ordersOn = ordersHeld = false;
    cam = E.camera(X, me === 'def'); cam.W = W; cam.H = H;
    const you = me === 'atk' ? o.attacker : o.defender, them = me === 'atk' ? o.defender : o.attacker;
    rallies = o.omen && o.omen.oneShot && o.omen.oneShot.rallyFirstClick ? 1 : 0;
    HUD.open(S, { me, groups: () => groups, group: us => groupOf(us), you: you.faction, them: them.faction, youName: o.names[me], themName: o.names[foe], themTone: alike ? PLAIN.flag : null, omen: o.omen, omenText: o.omenText || '', sea: o.seaFx, leave: !!o.onLeave,
      rally: () => (S.phase === 'fight' ? rallies : 0), turned: X.flat && me === 'def', wind: windWord(), windGood: !S.wind.force ? null : windC() > 0.6 ? true : windC() < -0.6 ? false : null });
    if (o.veil) { const v = el('div', 'rts-veil', root); v.style.setProperty('--rts-veil', o.veil); v.style.setProperty('--rts-veil-s', '0.9s'); requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add('is-clear'))); setTimeout(() => v.remove(), 1200); }
    if (X.flat) insets();
    place('behind');
    if (!hold(o.rite)) arrive();
    raf = requestAnimationFrame(frame);
    return true;
  }
  // The omens in 3D, before the fleets come in: the rite has the stage (its eye, where the ships lie) till it cuts to the
  // battle, and the hour till its sky is the battle's own.
  let rite = null;
  function hold(r) {
    rite = null;
    if (!r) return false;
    // (no rite after all — Skip pressed before the battle was made, or no 3D here —: the opening ends with it, as on land
    // (battle-rts-march.js), or its Skip would stay and the bar never show)
    const none = () => { if (r.op) II.battleMarch.end(r.op); if (r.onCut) r.onCut(); c.skip = c.skip || r.skip; return false; };
    if (X.flat) { r.drop(); return none(); }
    const was = c;
    if (!r.beginSea({ X, cam, KS, W, H, fwd, views, mine: v => v.s.side === me, gone: () => c !== was,
      lie: (v, x, z, h, s) => { v.in = Object.assign(v.in || {}, { x: x / KS, y: z / KS, h, v: s.v, oars: s.oars, sails: s.sails && !!v.rig }); v.fold = 1 - s.oars; v.sailUp = s.sail || 0.07; v.mastDn = s.sails ? 0 : 1; },
      cut: skip => { intro = null; views.forEach(v => { v.in = null; v.sailUp = 0; v.mastDn = 1; v.fold = 0; v.trail.length = 0; }); c.skip = c.skip || skip; arrive(); if (!intro) { HUD.arriving(false); arrived(); } } })) return none();
    rite = r;
    intro = { t: 0, end: Infinity, free: true, rite: true, to: {}, f: null };
    HUD.arriving(true, true);
    return true;
  }
  // Ends it: its loop, its bar, its pictures; the canvas is kept for the next.
  let paceN = 0, paceT = 0;
  function stop() {
    if (!c) return;
    if (paceT > 0 && II.battleMode && II.battleMode.pace) II.battleMode.pace(paceN / paceT, paceT, !X.flat);
    paceN = paceT = 0; boxMode = touchSlow = false;
    cancelAnimationFrame(raf); raf = 0;
    HUD.destroy(); if (help) { help.remove(); help = null; }
    if (tex) X.gl.deleteTexture(tex); tex = null;
    if (X.flat) E.drop(X);
    { const area = c.area; II.battle.passage.keep(() => { if (c) return; area.classList.remove('is-rts'); root.remove(); }); }   // (its last picture stays till the map is drawn under it)
    views = []; parts = []; arrows = []; hint.hidden = boxEl.hidden = true; turn = drag = null;
    II.audio.stopBed('seaDeckFight');
    if (rite) { rite.end(); rite.sea.drop(); rite = null; }
    c = null; S = null; HUD = null; MEN = null;
  }

  const windC = () => Math.cos(S.wind.angle) * fwd;
  const windWord = () => { const w = windC(); return !S.wind.force ? 'No wind' : 'Wind ' + (w > 0.6 ? 'behind us' : w < -0.6 ? 'in our faces' : 'from the side'); };
  const viewOf = s => views[S.ships.indexOf(s)];

  // ── The fleets come in (the field's march, battle-rts-march.js): under sail, in columns of three, each swinging out to its
  // place in the line; the sails are drawn up, the masts laid down and the oars run out. Only to see: the rules' places are
  // the deployment's all along. The camera rides with your flagship, then rises to its place; moved by hand, it is yours.
  let intro = null;
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  function arrive() {
    if (c.skip || (II.utils.prefersReducedMotion && II.utils.prefersReducedMotion())) { HUD.arriving(false); return; }
    let end = 0;
    ['atk', 'def'].forEach(side => {
      // (a fleet with the wind in its face comes in under oars)
      const sails = Math.cos(S.wind.angle) * (side === 'atk' ? 1 : -1) * S.wind.force > -0.4;
      const of = t => views.filter(v => v.s.side === side && v.s.type === t).sort((a, b) => a.s.y - b.s.y), give = (v, yc, D, T) => { v.in = { yc, D, T, sails: sails && !!v.rig }; v.fold = v.in.sails ? 1 : 0; end = Math.max(end, T); };
      for (let l = of('assault'), i = 0; i < l.length; i += 3) {
        const c = l.slice(i, i + 3), yc = c[c.length >> 1].s.y;
        c.sort((a, b) => Math.abs(a.s.y - yc) - Math.abs(b.s.y - yc)).forEach((v, k) => give(v, yc, 620 + k * 215, 8.6 + k * 1.9));
      }
      of('missile').forEach(v => give(v, v.s.y, 1050, 12.4));                      // (the archers abreast behind them all)
    });
    const f = views.find(v => v.s.side === me && v.s.flagship) || views.find(v => v.s.side === me && v.in); if (!f) { HUD.arriving(false); return; }
    intro = { t: 0, end: end + 0.9, f, free: false, dist: 0, to: X.flat ? { tx: cam.tx, tz: cam.tz, dist: cam.dist } : { tx: cam.tx, tz: cam.tz, yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist } };
    views.forEach(v => { if (v.in) sailIn(v); });
    if (X.flat) { const b = mineIn(); intro.dist = Math.max(E.near(cam, b.w, b.d), 1); }
    HUD.arriving(true);
  }
  // Your fleet as it comes in: its middle, its width and depth (world px, its ships' own lengths too).
  function mineIn() { const l = views.filter(v => v.in && v.s.side === me), xs = l.map(v => v.in.x * KS), zs = l.map(v => v.in.y * KS), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), d = Math.max(...zs); return { x: (a + b) / 2, z: (c + d) / 2, w: b - a + 460, d: d - c + 260 }; }
  // Where it is at this moment of it: at an even way, then slowing into its place.
  function sailIn(v) {
    const I = v.in, s = v.s, dir = s.side === 'atk' ? 1 : -1, A = 0.62, at = t => { const u = clamp(t / I.T, 0, 1), k = 2 / (1 + A), f = u < A ? u * k : 1 - k * (1 - u) * (1 - u) / (2 * (1 - A)); return [s.x - dir * I.D * (1 - f), I.yc + (s.y - I.yc) * ease((f - 0.34) / 0.62)]; };
    const u = intro.t / I.T, p = at(intro.t), q = at(intro.t + 0.05), dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy);
    I.v = d / 0.05 / 46; I.x = p[0]; I.y = p[1]; I.h = d > 0.15 ? s.h + wrap(Math.atan2(dy, dx) - s.h) * Math.min(1, d / 0.8) : s.h;
    I.oars = I.sails ? ease((u - 0.6) / 0.18) : 1;
    v.sailUp = I.sails ? 1 - ease((u - 0.5) / 0.22) : 0; v.mastDn = I.sails ? ease((u - 0.74) / 0.24) : 1;
  }
  function arrived() {
    if (!intro || intro.rite) return;
    const to = intro.to, free = intro.free; intro = null;
    views.forEach(v => { v.in = null; v.sailUp = 0; v.mastDn = 1; v.fold = 0; v.x = v.s.x * KS; v.z = v.s.y * KS; v.h = v.s.h; v.trail.length = 0; });
    if (!free) Object.assign(cam, to);
    HUD.arriving(false);
  }
  function introStep(dt) {
    if (!intro || intro.rite) return;
    intro.t += dt;
    if (intro.t >= intro.end) { arrived(); return; }
    views.forEach(v => { if (v.in) sailIn(v); });
    if (intro.free) return;
    const f = intro.f.in, k = ease((intro.t - intro.end + 4.6) / 4.4), to = intro.to, m = (a, b) => a + (b - a) * k, yaw = fwd * (Math.PI / 2 - 0.85);
    if (X.flat) { const b = mineIn(); Object.assign(cam, { dist: m(Math.min(to.dist, intro.dist), to.dist), tx: m(b.x + 320 * fwd, to.tx), tz: m(b.z, to.tz) }); return; }
    Object.assign(cam, { tx: m(f.x * KS + 60 * fwd, to.tx), tz: m(f.y * KS - 330 , to.tz), yaw: yaw + wrap(to.yaw - yaw) * k, pitch: m(0.17 + 0.006 * intro.t, to.pitch), dist: m(1500 + 40 * intro.t, to.dist) });
  }

  // ── A ship as it is seen: its place on the swell, its oars, its men ────────
  function view(s) {
    const fid = (s.side === 'atk' ? c.attacker : c.defender).faction, kit = s.rec.builder ? NAVAL.kitFor(fid, s.rec.builder) : kits[s.side], m = SHIP.build(kit, s.type, s.tier, !!X.flat);     // (a prize: its builder's hull)
    const v = { s, m, kit, fid, x: s.x * KS, z: s.y * KS, h: s.h, roll: 0, rollV: 0, pit: 0, pitV: 0, holes: new Float32Array(12), nh: 0, grind: 0, ph: rand() * 6, phS: 0, amp: 0, ampS: 0, fold: 0, sink: 0, list: rand() < 0.5 ? -1 : 1, end: rand() < 0.5 ? -1 : 1, ox: 0, oz: 0, trail: [], trailT: rand() * 0.2,
      men: [], fights: [], rig: SHIP.rig(kit, s.type, s.tier, !!X.flat), sailUp: 0, mastDn: 1, in: null, mat: new Float32Array(16), fireA: 0, gone: false, flagA: SEA.hex(kit.flag), flagB: SEA.hex(kit.flagDk), shotT: -9, shotAt: null, bobAt: rand() * 6, plank: null, reel: 0, pub: { mesh: m, m: null } };
    v.pub.m = v.mat;
    v.c = Math.cos(v.h); v.sn = Math.sin(v.h);
    v.men = MEN.crew(v);
    v.full = v.men.length;
    return v;
  }
  function stepView(v, dt) {
    const s = v.s, L = v.m.L;
    if (s.state !== 'gone' || s.end === 'escaped') { v.x = (s.lx + (s.x - s.lx) * al) * KS + v.ox; v.z = (s.ly + (s.y - s.ly) * al) * KS + v.oz; v.h += wrap(s.h - v.h) * Math.min(1, dt * 9); }
    const I = v.in; if (I) { v.x = I.x * KS; v.z = I.y * KS; v.h = I.h; }
    if (s.state === 'gone' && s.end === 'escaped') { v.gone = true; return; }
    const c = Math.cos(v.h), sn = Math.sin(v.h), spd01 = I ? I.v : Math.abs(s.v) / (s.speed || 1), locked = s.state === 'lock';
    if (s.state === 'sink' || s.end === 'sunk') v.sink += dt / 13;
    if (v.sink >= 1) { if (!v.gone) v.men.length = 0; v.gone = true; return; }
    const rowing = I ? I.oars > 0.6 : !s.sail && (s.state === 'ok' || s.state === 'flee') && !s.imp && S.phase !== 'plan';
    // each side pulls for itself: turning, the outer one ahead and the inner one astern
    const pull = (I ? I.v * s.speed : s.v), tw = I ? 0 : (s.w || 0) * 62, sideOf = k => (pull + k * tw) / (s.speed || 1), pP = sideOf(1), pS = sideOf(-1), amp = p => (rowing ? clamp(Math.abs(p) * 1.7, 0, 1) : 0);
    v.amp += (amp(pP) - v.amp) * Math.min(1, dt * 4); v.ampS += (amp(pS) - v.ampS) * Math.min(1, dt * 4);
    // (oars in: lashed to another, taken, under sail, or running close along an enemy to break his)
    const close = (s.pass || s.past > 1) && s.state === 'ok' && s.q.order.type === 'attack' && Math.hypot(s.q.order.target.s.x - s.x, s.q.order.target.s.y - s.y) < 150;
    v.fold += ((I ? 1 - I.oars : (locked && s.lockMode === 'side') || s.state === 'prize' ? 1 : close ? 0.85 : 0) - v.fold) * Math.min(1, dt * (close || I ? 5 : 1.8));
    v.ph += (pP < -0.03 ? -1 : 1) * (1.6 + 3.2 * Math.min(1.7, Math.abs(pP))) * dt; v.phS += (pS < -0.03 ? -1 : 1) * (1.6 + 3.2 * Math.min(1.7, Math.abs(pS))) * dt;
    if (Math.abs(tw) < 1.5 && pP > 0.1) v.phS += Math.atan2(Math.sin(v.ph - v.phS), Math.cos(v.ph - v.phS)) * Math.min(1, dt * 2);          // (straight on, they pull as one)
    // on the swell: up and down, bow and stern, side to side; a blow heels it over and it swings back
    const hx = v.x, hz = v.z, y = (a, b) => SEA.swell(X, hx + c * a - sn * b, hz + sn * a + c * b);
    const hb = y(L * 0.36, 0), hs = y(-L * 0.36, 0), hp = y(0, -46), hr = y(0, 46), mid = (hb + hs + hp + hr) / 4;
    v.rollV += (-v.roll * 4.2 - v.rollV * 1.1) * dt; v.roll += v.rollV * dt; v.pitV += (-v.pit * 7 - v.pitV * 2.2) * dt; v.pit += v.pitV * dt;
    const k = v.sink, q = k * k * (3 - 2 * k), pitch = Math.atan2(hb - hs, L * 0.72) * 0.75 + v.pit + v.end * q * 0.52, roll = Math.atan2(hr - hp, 92) * 0.6 + v.roll + v.list * (Math.min(1, k * 2.2) * 0.42 + (v.nh ? 0.09 * Math.min(1, (1 - Math.max(0, s.hull) / s.maxHull) * 1.5) : 0));
    const still = X.flat ? 0 : 1;                                 // (in 2D the hulls are drawn level)
    const yy = X.flat ? -q * 60 : mid * 0.85 - q * 190 - (1 - Math.max(0, s.hull) / s.maxHull) * 13;
    const cp = Math.cos(pitch * still), sp = Math.sin(pitch * still), cq = Math.cos(roll * still), sq = Math.sin(roll * still);
    const f = [c * cp, sp, sn * cp], u0 = [-c * sp, cp, -sn * sp], r0 = [-sn, 0, c];
    const r = [r0[0] * cq + u0[0] * sq, u0[1] * sq, r0[2] * cq + u0[2] * sq], u = [u0[0] * cq - r0[0] * sq, u0[1] * cq, u0[2] * cq - r0[2] * sq];
    v.mat.set([f[0], f[1], f[2], 0, u[0], u[1], u[2], 0, r[0], r[1], r[2], 0, hx, yy, hz, 1]);
    v.spd = spd01; v.c = c; v.sn = sn;
    // its wake
    v.trailT -= dt;
    if (v.trailT <= 0) { v.trailT = 0.16; if (spd01 > 0.12 && v.sink === 0 && (I || S.phase !== 'plan')) v.trail.push({ x: hx, z: hz, nx: -sn, nz: c, t: X.t, k: clamp(spd01, 0, 1.25) }); while (v.trail.length && X.t - v.trail[0].t > 6) v.trail.shift(); }
    // hulls grinding along each other: oars and splinters thrown up where they touch
    if (v.grind > 0 && v.rub && !v.rub.gone) {
      v.grind -= dt;
      if (rand() < dt * 24) { const o = v.rub, q = into(v, [o.x, 0, o.z]), x = clamp(q[0] * 0.5, -L * 0.4, L * 0.4) + (rand() - 0.5) * 130, w = at(v, x, 10 + rand() * 22, Math.sign(q[2]) * (v.m.side(x) + 6)); chip(w, v.kit, rand() < 0.5); }
    }
    // a wound drinking: the sea boils at it
    for (let i = 0; i < v.nh; i++) if (rand() < dt * 9 && k < 0.3) { const w = at(v, v.holes[i * 4] + (rand() - 0.5) * 26, 2, v.holes[i * 4 + 2] * (v.m.HB(v.holes[i * 4]) + 5)); drop(w[0], SEA.swell(X, w[0], w[2]), w[2], 2, 26, 12); }
    // fire and smoke
    const fire = s.end === 'sunk' ? 0.6 * (1 - k) : s.fireT || 0;
    v.burn = s.state === 'prize' ? Math.min(0.3, fire) : fire;
    if (v.burn > 0.08 && k < 0.75) {
      v.fireA += dt * v.burn * 26;
      while (v.fireA > 1) {
        v.fireA--;
        const a = (Math.sin(Math.floor(rand() * (2 + v.burn * 5)) * 7.3 + v.list) * 0.33) * L + (rand() - 0.5) * 16, w = at(v, a, v.m.deckY(a) + 1, (rand() - 0.5) * v.m.HB(a));
        if (w[1] > mid - 2) part({ k: 'flame', v, l: into(v, w), x: w[0], y: w[1], z: w[2], vx: 0, vy: 0, vz: 0, life: 0.5 + rand() * 0.5, s: 1.6 + rand() * 2.4 * v.burn });
        if (rand() < 0.34) part({ k: 'smoke', x: w[0], y: w[1] + 22, z: w[2], vx: X.windDir[0] * 24 * X.seaLook.force, vy: 34 + rand() * 20, vz: X.windDir[1] * 24 * X.seaLook.force, life: 3.4 + rand() * 3, s: 1.6 + rand() * 1.6, dk: rand() < 0.5 ? 0 : 3, pf: (rand() * 3) | 0 });
      }
    }
    if (k > 0 && rand() < dt * 34) { const a = (rand() - 0.5) * L * 0.9, w = at(v, a, 0, (rand() - 0.5) * 90); drop(w[0], SEA.swell(X, w[0], w[2]), w[2], 2, 40, 14); }
    if (k > 0.1 && !v.wreck) { v.wreck = true; for (let i = 0; i < 22; i++) { const a = (rand() - 0.5) * L, b = (rand() - 0.5) * 150; part({ k: 'float', x: hx + c * a - sn * b, z: hz + sn * a + c * b, y: 0, vx: (rand() - 0.5) * 5, vz: (rand() - 0.5) * 5, vy: 0, life: 34 + rand() * 20, w: 6 + rand() * 22, hh: 2 + rand() * 2, col: SEA.hex([v.kit.hull, v.kit.hullLt, v.kit.strake, v.kit.shield][i % 4]), from: rand() * 5 }); } }
  }
  // The rules let friends slide past each other and anyone sail over a prize: seen at true size that would put one hull
  // through another, so the hulls are eased apart to the eye (the rules' places stay theirs).
  const tied = (a, b) => S.ties.some(T => (T.a === a && T.b === b) || (T.a === b && T.b === a));
  function apart(dt) {
    const l = views.filter(v => !v.gone && v.sink < 0.25), k = Math.min(1, dt * 4);
    l.forEach(v => { v.ox *= 1 - Math.min(1, dt * 0.35); v.oz *= 1 - Math.min(1, dt * 0.35); });
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i], b = l[j];
      if ((a.s.imp && a.s.imp.e === b.s) || (b.s.imp && b.s.imp.e === a.s)) continue;
      if (intro || Math.abs(a.x - b.x) > 560 || Math.abs(a.z - b.z) > 560) continue;
      let min = 1e9, nx = 0, nz = 0;
      for (let p = -2; p <= 2; p++) for (let q = -2; q <= 2; q++) { const u = p * 108, w = q * 108, dx = b.x + Math.cos(b.h) * w - a.x - Math.cos(a.h) * u, dz = b.z + Math.sin(b.h) * w - a.z - Math.sin(a.h) * u, d = dx * dx + dz * dz; if (d < min) { min = d; nx = dx; nz = dz; } }
      // (in 2D one behind another is hidden by as much as a ship is high: further apart the more they lie so)
      const d = Math.sqrt(min) || 1, t = tied(a.s, b.s), want = a.m.B + b.m.B + a.m.out + b.m.out + (t ? 16 : 10) + (X.flat ? (t ? 84 : 30) * Math.abs(nz) / d : 0);
      if (d >= want) continue;
      const g = (want - d) * 0.5 * k / d;
      a.ox -= nx * g; a.oz -= nz * g; b.ox += nx * g; b.oz += nz * g;
    }
    l.forEach(v => { const d = Math.hypot(v.ox, v.oz); if (d > 110) { v.ox *= 110 / d; v.oz *= 110 / d; } });
  }
  const at = (v, x, y, z) => { const m = v.mat; return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; };
  const into = (v, w) => { const m = v.mat, a = w[0] - m[12], b = w[1] - m[13], c = w[2] - m[14]; return [m[0] * a + m[1] * b + m[2] * c, m[4] * a + m[5] * b + m[6] * c, m[8] * a + m[9] * b + m[10] * c]; };

  function part(p) { p.t = 0; if (parts.length < 3200) parts.push(p); }
  const FOAM = [0.925, 0.965, 0.97], SPRAY = [0.66, 0.8, 0.84];
  // a piece of a ship flying: a broken oar or a splinter
  const chip = (w, kit, oar) => part({ k: 'shard', x: w[0], y: w[1], z: w[2], vx: (rand() - 0.5) * 110, vy: 50 + rand() * 80, vz: (rand() - 0.5) * 110, g: 150, life: 4, len: oar ? 14 + rand() * 18 : 5 + rand() * 9, a: rand() * 6, va: (rand() - 0.5) * 14, col: SEA.hex(oar ? NAVAL.art.shadeHex(kit.oar, 0.25) : [kit.hull, kit.hullLt, kit.strake, kit.shield][(rand() * 4) | 0]) });
  function drop(x, y, z, n, up, out) { for (let i = 0; i < n; i++) part({ k: 'bit', x, y, z, vx: (rand() - 0.5) * out * 2, vy: up * (0.5 + rand() * 0.8), vz: (rand() - 0.5) * out * 2, g: 130, life: 2, s: 1.5 + rand() * 2, col: rand() < 0.65 ? FOAM : SPRAY }); }

  // ── What happens: the sim's own events ─────────────────────────────────────
  const near = (x, z) => { const E = cam.m0 || [cam.tx, 900, cam.tz]; return clamp(1.25 - Math.hypot(E[0] - x, E[1], E[2] - z) / 3600, 0.12, 1); };
  let lastSnd = {};
  const snd = (kind, gap) => { const t = performance.now(); if (t - (lastSnd[kind] || 0) < gap) return; lastSnd[kind] = t; II.audio.sea(kind); };
  function events() {
    S.ev.forEach(e => {
      const own = side => side === me, nm = q => (q.role === 'missile' ? 'archer ship' : 'ship');
      if (e.k === 'ram') {
        // the bow goes in: one blow through both ships
        const a = viewOf(e.by), b = viewOf(e.victim), x = e.x * KS, z = e.y * KS, y = SEA.swell(X, x, z), H = 0.6 + 0.4 * e.hard, n = near(x, z), hx = e.by.imp ? e.by.imp.along * KS : 0;
        if (b.nh < 3) { const i = b.nh++; b.holes.set([hx, 15, e.on, 15 + 9 * e.hard], i * 4); }
        b.list = e.on;                                                  // (it floods, and lists, on that side)
        b.rollV -= e.on * (0.95 + 0.55 * e.hard); a.pitV -= 0.55 * H; a.rollV += (rand() - 0.5) * 0.4;
        MEN.jolt(b, a.c, a.sn, H); MEN.jolt(a, a.c, a.sn, H * 0.8);
        for (let i = 0; i < 90 * H; i++) { const s = (rand() - 0.5) * 90; part({ k: 'bit', x: x + b.c * s, y: y + 3, z: z + b.sn * s, vx: (rand() - 0.5) * 70 - a.c * 30, vy: 60 + rand() * 170 * H, vz: (rand() - 0.5) * 70 - a.sn * 30, g: 150, life: 4, s: 2.4 + rand() * 4.6, col: rand() < 0.7 ? FOAM : SPRAY }); }
        for (let i = 0; i < 34 * H; i++) chip([x + (rand() - 0.5) * 30, y + 14 + rand() * 24, z + (rand() - 0.5) * 30], b.kit, i % 3 === 0);
        for (let i = 0; i < 16; i++) { const w = at(b, hx + (rand() - 0.5) * 190, 8, e.on * (b.m.side(hx) + 40)); chip(w, b.kit, true); }
        shake = Math.max(shake, 1.25 * H * n);
        snd(firstRam ? 'ram' : 'meet', 250); firstRam = true;
        if (own(e.side)) HUD.alert('ram', 'A ram has gone home', n => n + ' rams have gone home', 'rostrum', 'good', e.victim); else HUD.alert('hit', 'Our ' + nm(e.e) + ' is rammed in the side', n => n + ' of ours rammed in the side', 'latus', 'bad', e.victim);
      } else if (e.k === 'clash') {
        // two bows: both ships stop dead, and the beaten one is thrown back
        const a = viewOf(e.a), b = viewOf(e.b), x = e.x * KS, z = e.y * KS, y = SEA.swell(X, x, z), H = clamp(0.5 + e.hard * 0.5, 0.5, 1.2), n = near(x, z), me = own(e.a.side) ? e.a : e.b;
        [[a, e.win === e.b ? 1 : 0.6], [b, e.win === e.a ? 1 : 0.6]].forEach(([v, k]) => { v.pitV += 0.75 * H * k; v.rollV += (rand() - 0.5) * 0.9 * H; MEN.jolt(v, v.c, v.sn, H * k); for (let i = 0; i < 26 * k; i++) chip([x + (rand() - 0.5) * 40, y + 10 + rand() * 40, z + (rand() - 0.5) * 40], v.kit, i % 5 === 0); });
        for (let i = 0; i < 100 * H; i++) part({ k: 'bit', x: x + (rand() - 0.5) * 50, y: y + 3, z: z + (rand() - 0.5) * 50, vx: (rand() - 0.5) * 120, vy: 70 + rand() * 190 * H, vz: (rand() - 0.5) * 120, g: 150, life: 4, s: 2.4 + rand() * 4.6, col: rand() < 0.7 ? FOAM : SPRAY });
        shake = Math.max(shake, 1.2 * H * n); snd('ram', 250);
        if (!e.win) HUD.alert('clash', 'Bow to bow: neither gives way', n => n + ' bows have met', 'rostrum', '', me); else if (e.win === me) HUD.alert('clashw', 'Bow to bow: theirs comes off worse', n => n + ' of theirs beaten bow to bow', 'rostrum', 'good', me); else HUD.alert('clashl', 'Bow to bow: ours comes off worse', n => n + ' of ours beaten bow to bow', 'rostrum', 'bad', me);
      } else if (e.k === 'rake') {
        const a = viewOf(e.a), b = viewOf(e.b), n = near(e.x * KS, e.y * KS);
        [[a, b], [b, a]].forEach(([p, q]) => { p.grind = 1.7; p.rub = q; p.rollV += (rand() - 0.5) * 0.5; });
        shake = Math.max(shake, 0.5 * n); snd('rake', 1200);
        if (e.by) { const o = e.by === e.a ? b : a, sd = Math.sign(into(o, [e.x * KS, 0, e.y * KS])[2]) || 1; for (let i = 0; i < 46; i++) { const x = (rand() - 0.5) * o.m.L * 0.7, w = at(o, x, 10 + rand() * 10, sd * (o.m.side(x) + 14 + rand() * 40)); chip(w, o.kit, true); } if (own(e.by.side)) HUD.alert('shear', 'Their oars are sheared', n => n + ' ships have lost oars', 'fractum', 'good', o.s); else HUD.alert('shorn', 'Our oars are sheared', n => n + ' of ours have lost oars', 'fractum', 'bad', o.s); }
      } else if (e.k === 'pullout') {
        const b = viewOf(e.e), i = b.nh - 1; if (i >= 0) { const w = at(b, b.holes[i * 4], 2, b.holes[i * 4 + 2] * (b.m.HB(b.holes[i * 4]) + 8)); drop(w[0], SEA.swell(X, w[0], w[2]), w[2], 26, 70, 30); }
      } else if (e.k === 'volley') {
        const a = viewOf(e.from), b = viewOf(e.to);
        a.shotT = X.t; a.shotAt = b; snd('volley', 1500);
        const men = a.men.filter(m => !m.dead && !m.file && m.cls === 'arc'), n = Math.min(men.length, e.n * 2);
        for (let i = 0; i < n; i++) arrows.push({ a, b, m: men[(i * 3 + (rand() * men.length | 0)) % men.length], wait: 0.45 + rand() * 0.5, t: 0, fire: e.fire, miss: rand() < 0.28, u: (rand() - 0.5) * 0.7, w: (rand() - 0.5) * 1.5 });
      } else if (e.k === 'sink') { const dm = e.s.dm || {}, by = Object.keys(dm).sort((p, q) => dm[q] - dm[p])[0] || 'ram'; why[e.s.side][by] = (why[e.s.side][by] || 0) + 1; if (own(e.s.side)) HUD.alert('sunk', 'One of our ships is going down', n => n + ' of our ships are going down', 'naufragium', 'bad', e.s); else HUD.alert('sank', 'An enemy ship is going down', n => n + ' enemy ships are going down', 'naufragium', 'good', e.s); snd('sink', 600); }
      else if (e.k === 'grapple') { if (e.friend) { if (own(e.a.side)) HUD.alert('join', 'Our men are crossing to help', n => n + ' ships are sending men across', 'corvus', 'good', e.a); } else if (e.more) { if (own(e.a.side)) HUD.alert('both', 'We have them from both sides', n => n + ' ships boarded from both sides', 'corvus', 'good', e.b); else HUD.alert('bothus', 'They board our ' + nm(e.b.q) + ' from both sides', null, 'corvus', 'bad', e.b); } else if (own(e.a.side)) HUD.alert('board', 'Our hooks hold: we are boarding', n => 'We are boarding ' + n + ' ships', 'corvus', '', e.a); else HUD.alert('boarded', 'They are boarding our ' + nm(e.b.q), n => 'They are boarding ' + n + ' of ours', 'corvus', 'bad', e.b); snd('grapple', 800); }
      else if (e.k === 'taken') { why[e.s.side].taken = (why[e.s.side].taken || 0) + 1; const v = viewOf(e.s), k = kits[e.s.captor]; v.flagA = SEA.hex(k.flag); v.flagB = SEA.hex(k.flagDk); v.flagKit = k; if (own(e.s.side)) HUD.alert('lost', 'One of our ships is taken', n => n + ' of our ships are taken', 'vexillum', 'bad', e.s); else HUD.alert('won', 'An enemy ship is taken', n => n + ' enemy ships are taken', 'vexillum', 'good', e.s); }
      else if (e.k === 'free' && own(e.q.side) && S.phase === 'fight' && e.q.up.length) HUD.alert('free', 'A ship waits for orders', n => n + ' ships wait for orders', 'signum', '', e.q.s);
      else if (e.k === 'cut') HUD.alert('cut' + e.q.side, own(e.q.side) ? 'Our ship cuts itself loose' : 'Their ship cuts itself loose', null, 'gladius', '', e.q.s);
      else if (e.k === 'waver') HUD.alert('waver' + e.side, own(e.side) ? 'Our fleet is wavering' : 'Their fleet wavers', null, 'fractum', own(e.side) ? 'bad' : 'good');
      else if (e.k === 'fleetbreak') HUD.alert('broke' + e.side, own(e.side) ? 'Our fleet breaks' : 'Their fleet breaks', null, 'fractum', own(e.side) ? 'bad' : 'good');
      else if (e.k === 'wind') { HUD.alert('wind', 'The wind turns', null, 'ventus', ''); E.windTurns(X, e.angle); }
    });
    S.ev.length = 0;
  }
  let firstRam = false, why = { atk: {}, def: {} };

  // ── Written each frame: pictures, lines, ribbons ───────────────────────────
  const c8 = new Float32Array(8);
  let nS = 0, oS = 0, nL = 0, oL = 0, nR = 0, oR = 0; const rain = [0, 0];   // (rain: which of the lines are the rain's)
  function pic(x, y, z, s, w0, up, sl, sw, sh, fade, ord, glow, flip) {      // a slot's sw × sh px, its foot `up` px down, each px `s` of the world
    if (nS >= 8900) return;
    c8[0] = -w0 * s; c8[1] = up * s; c8[2] = (sw - w0) * s; c8[3] = up * s; c8[4] = (sw - w0) * s; c8[5] = (up - sh) * s; c8[6] = -w0 * s; c8[7] = (up - sh) * s;
    const o0 = oS;
    oS = X.kit.quad(X.sprData, oS, x, y, z, c8, (flip ? sl.x + sw : sl.x) / ATLAS, sl.y / ATLAS, (flip ? sl.x : sl.x + sw) / ATLAS, (sl.y + sh) / ATLAS, fade, null, ord || 0);
    if (glow) for (let i = 0; i < 4; i++) X.sprData[o0 + i * 13 + 11] = -1;
    nS++;
  }
  function bit(x, y, z, w, h, col, fade, wet) { if (X.flat) { E.bit(X, x, y, z, w, h, col, fade, wet); return; } if (nS >= 8900) return; c8[0] = -w / 2; c8[1] = h; c8[2] = w / 2; c8[3] = h; c8[4] = w / 2; c8[5] = 0; c8[6] = -w / 2; c8[7] = 0; oS = X.kit.quad(X.sprData, oS, x, y, z, c8, 0, 0, 0, 0, fade, col, 0); nS++; }
  function line(a, b, ca, cb, lift) { if (X.flat) { E.line(X, a, b, ca, lift); return; } if (nL >= 17900) return; const d = X.linData; d[oL++] = a[0]; d[oL++] = a[1]; d[oL++] = a[2]; d[oL++] = ca[0]; d[oL++] = ca[1]; d[oL++] = ca[2]; d[oL++] = 1; d[oL++] = b[0]; d[oL++] = b[1]; d[oL++] = b[2]; d[oL++] = (cb || ca)[0]; d[oL++] = (cb || ca)[1]; d[oL++] = (cb || ca)[2]; d[oL++] = 1; nL += 2; }
  const R = (x, z, s, u, k, d) => { const a = X.ribData; a[oR++] = x; a[oR++] = z; a[oR++] = s; a[oR++] = u; a[oR++] = k; a[oR++] = d; nR++; };
  // a quad strip between two pairs of points
  // (a mark — all but the wakes, 0, and the foam, 3 — drawn once its own breadth wider each way, 0 and 1 still where its edges are: they are
  // smoothed in the drawing, battle-sea-water.js RIB)
  const wider = (a, b, k) => [a[0] + (a[0] - b[0]) * k, a[1] + (a[1] - b[1]) * k];
  function seg(a0, a1, b0, b1, s0, s1, u0, u1, k0, k1, d) {
    if (nR > 155000) return;
    if (d !== 0 && d !== 3) { const p = wider(a0, a1, 1), q = wider(b0, b1, 1); a1 = wider(a1, a0, 1); b1 = wider(b1, b0, 1); a0 = p; b0 = q; s0 = -1; s1 = 2; }
    R(a0[0], a0[1], s0, u0, k0, d); R(b0[0], b0[1], s0, u1, k1, d); R(b1[0], b1[1], s1, u1, k1, d); R(a0[0], a0[1], s0, u0, k0, d); R(b1[0], b1[1], s1, u1, k1, d); R(a1[0], a1[1], s1, u0, k0, d); }

  function drawMen(v) {
    if (Math.hypot(v.x - cam.m0[0], v.z - cam.m0[2]) > 11000) return;
    if (X.flat) {
      v.men.forEach(m => { if (m.dead >= 90) return; const fr = MEN.frameOf(m, v, BOWS); E.man(X, v, m, m.w, fr, m.gx >= 0, m.w ? null : m.on); });
      return;
    }
    const rx = Math.cos(cam.yaw), rz = Math.sin(cam.yaw), fx = Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), sh = SH.shoot[v.fid];
    v.men.forEach(m => {
      if (m.dead >= 90) return;
      const o = m.on, fr = MEN.frameOf(m, v, sh);
      let w = m.w || at(o, m.x, m.y + 0.5, m.z);
      if (fr === 'dead') { const sl = SH.slots[v.fid + '|' + m.cls + '|dead']; if (w[1] > SEA.swell(X, w[0], w[2]) - 10) pic(w[0], w[1], w[2], 1, SLOT / 2, sl.f + 1, sl, SLOT, SLOT, m.fade == null ? 1 : m.fade, 0, false, m.lean < 0); return; }
      if (m.off && !m.walk) w = [w[0] + m.gx * m.off, w[1], w[2] + m.gz * m.off];
      const a = m.gx * rx + m.gz * rz, b = m.gx * fx + m.gz * fz, way = Math.abs(a) * 1.3 >= Math.abs(b) ? (a > 0 ? 'right' : 'left') : (b > 0 ? 'back' : 'front');
      const sl = SH.slots[v.fid + '|' + m.cls + '|' + way + '|' + fr] || SH.slots[v.fid + '|' + m.cls + '|' + way + '|stand'];
      pic(w[0], w[1], w[2], 1, SLOT / 2, sl.f + 1, sl, SLOT, SLOT, 1);
    });
  }
  const BOWS = ['b_nock', 'b_draw', 'b_loose', 'b_rest'];      // (an archer's four poses, where all shoot alike: 2D)
  function arrowsStep(dt) {
    const SH0 = [0.80, 0.66, 0.34], HD = [0.92, 0.94, 0.96], FI = [1, 0.62, 0.16];
    for (let i = arrows.length - 1; i >= 0; i--) {
      const q = arrows[i];
      if (q.wait > 0) {
        q.wait -= dt;
        if (q.wait <= 0) {
          if (q.m.dead || q.a.gone || q.b.gone) { arrows.splice(i, 1); continue; }
          q.p = at(q.a, q.m.x, q.m.y + 18, q.m.z);
          const b = q.b, u = q.u * b.m.L, t = q.miss ? at(b, u, 0, (Math.sign(q.w) || 1) * (70 + rand() * 60)) : at(b, u, b.m.deckY(u) + 6, q.w * 0.5 * b.m.HB(u));
          const d = Math.hypot(t[0] - q.p[0], t[2] - q.p[2]); q.T = clamp(d / 720, 0.5, 2.4); q.q = t; q.up = d * 0.17 + 16;
          if (q.miss) q.q[1] = 0;
        }
        continue;
      }
      q.t += dt / q.T;
      if (q.t >= 1) { if (q.miss) drop(q.q[0], 2, q.q[2], 4, 42, 7); else if (q.fire && rand() < 0.5) part({ k: 'flame', v: q.b, l: into(q.b, [q.q[0], q.q[1] - 5, q.q[2]]), x: q.q[0], y: q.q[1] - 5, z: q.q[2], vx: 0, vy: 0, vz: 0, life: 0.9, s: 1.2 }); arrows.splice(i, 1); continue; }
      const p = t => [q.p[0] + (q.q[0] - q.p[0]) * t, q.p[1] + (q.q[1] - q.p[1]) * t + Math.sin(Math.PI * t) * q.up, q.p[2] + (q.q[2] - q.p[2]) * t];
      const e = (X.flat ? 34 : 11) / (Math.hypot(q.q[0] - q.p[0], q.q[2] - q.p[2]) || 1), h = p(q.t), tl = p(Math.max(0, q.t - e));
      line(tl, h, SH0, q.fire ? FI : HD);
      if (q.fire) bit(h[0], h[1] - 1.5, h[2], 3, 3, FI, 1);
    }
  }
  function partsStep(dt) {
    const rx = Math.cos(cam.yaw), rz = Math.sin(cam.yaw);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += dt;
      if (p.t > p.life) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      if (p.g && !p.swim && !p.wet) p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const u = p.t / p.life;
      if (p.k === 'bit') { if (p.y < -2 && p.vy < 0) { p.t = p.life; continue; } bit(p.x, p.y, p.z, p.s, p.s, p.col, 1); }
      else if (p.k === 'shard') {
        p.a += p.va * dt; const y = SEA.swell(X, p.x, p.z);
        if (p.y < y && p.vy < 0) { if (!p.wet) { p.wet = 1; p.g = 0; p.vy = 0; p.vx *= 0.06; p.vz *= 0.06; p.va = 0; p.a = (rand() - 0.5) * 0.2; p.life = p.t + 3 + rand() * 5; } p.y = y + 0.6; }
        const cx = Math.cos(p.a) * p.len / 2, cy = Math.sin(p.a) * p.len / 2, A = [p.x - rx * cx, p.y - cy, p.z - rz * cx], B = [p.x + rx * cx, p.y + cy, p.z + rz * cx];
        for (let j = -1; j <= 1; j++) line([A[0], A[1] + j * 0.6, A[2]], [B[0], B[1] + j * 0.6, B[2]], p.col);
      }
      else if (p.k === 'smoke' && X.flat) { p.vy *= 1 - dt * 0.25; E.smoke(X, p, u); }
      else if (p.k === 'smoke') { const s = (p.s + u * 4.5) * Math.min(1, (1 - u) * 2.2), sl = SH.puffs[p.dk + p.pf]; p.vy *= 1 - dt * 0.25; pic(p.x, p.y, p.z, s, 8, 8 + 8 * s / 6, sl, 16, 16, 1); }
      else if (p.k === 'flame') { if (p.v.gone) { p.t = p.life; continue; } const w = at(p.v, p.l[0], p.l[1] + p.t * 8, p.l[2]); p.x = w[0]; p.y = w[1]; p.z = w[2]; if (p.y < SEA.swell(X, p.x, p.z) - 4) continue; if (X.flat) { E.flame(X, p.x, p.y, p.z, p.s * (1.15 - u), Math.floor(p.t * 11) + i, 2); continue; } const sl = SH.flames[(Math.floor(p.t * 11) + i) & 3]; pic(p.x, p.y, p.z, p.s * (1.15 - u) * Math.min(1, u * 6 + 0.3), 6, 16, sl, 12, 16, 1, 4, true); }
      else if (p.k === 'float') { if (p.t < p.from) continue; const y = SEA.swell(X, p.x, p.z); bit(p.x, y - 0.6, p.z, p.w, p.hh, p.col, clamp((p.life - p.t) / 5, 0, 1), true); }
      else if (p.k === 'man') {
        const y = SEA.swell(X, p.x, p.z), sl = X.flat ? null : SH.slots[p.fid + '|' + p.cls + '|' + (p.vx * rx + p.vz * rz > 0 ? 'right' : 'left') + '|hit'] || SH.slots[p.fid + '|' + p.cls + '|right|stand'];
        if (!p.swim && p.y < y - 12) { p.swim = 1; p.vx *= 0.12; p.vz *= 0.12; p.vy = 0; drop(p.x, y, p.z, 12, 60, 14); }
        if (p.swim) p.y = y - 15 - Math.max(0, p.t - p.life + 4) * 4 + Math.sin(p.t * 2.4) * 1.5;
        if (X.flat) E.swimmer(X, p, kits[p.fid === c.defender.faction && p.fid !== c.attacker.faction ? 'def' : 'atk'], p.vx > 0); else pic(p.x, p.y, p.z, 1, SLOT / 2, sl.f + 1, sl, SLOT, SLOT, 1);
      }
    }
  }
  const planks = [];
  function ribbons() {
    if (!X.flat) views.forEach(v => {
      const T = v.trail, n = T.length;
      for (let i = 1; i < n; i++) {
        const a = T[i - 1], b = T[i], aa = X.t - a.t, ab = X.t - b.t, wa = 108 + aa * 17, wb = 108 + ab * 17;
        if (Math.hypot(a.x - b.x, a.z - b.z) > 160) continue;
        a.u = a.u || 0; b.u = a.u + Math.hypot(a.x - b.x, a.z - b.z);
        seg([a.x - a.nx * wa, a.z - a.nz * wa], [a.x + a.nx * wa, a.z + a.nz * wa], [b.x - b.nx * wb, b.z - b.nz * wb], [b.x + b.nx * wb, b.z + b.nz * wb], -1, 1, a.u, b.u, a.k * (1 - aa / 6), b.k * (1 - ab / 6), 0);
      }
      if (v.gone || v.sink > 0.6) return;
      // the foam along the hull, thrown wider at the bow as it rows
      const L = v.m.L, N = 14, k = 0.34 + 0.5 * Math.min(1.2, v.spd || 0), x0 = v.mat[12], z0 = v.mat[14], c = v.c, sn = v.sn;
      [1, -1].forEach(s => { let p = null; for (let i = 0; i <= N; i++) {
        const x = (-0.5 + i / N) * L * 0.97, w = v.m.HB(x) * 0.78, ex = 5 + (v.spd || 0) * (5 + 22 * Math.exp(-Math.pow((x - L * 0.36) / 60, 2))) + 22 * v.sink, q = y => [x0 + c * x - sn * s * y, z0 + sn * x + c * s * y], cur = [q(w - 3), q(w + ex)];
        if (p) seg(p[0], p[1], cur[0], cur[1], 0, 1, 0, 0, k + v.sink, k + v.sink, 3);
        p = cur;
      } });
    });
    // the border: a line on the water, its ticks outward; bright when a chosen ship or a line being drawn is near it. While
    // placing, your own water in gold, out to the border, and the white round the rest.
    if (!intro) {
      const E0 = cam.m0, wide = (x, z) => clamp(Math.hypot(x - E0[0], E0[1], z - E0[2]) * 0.0016, 2.5, 16), hotB = drag && drag.ghosts ? 1 : sel.some(q => q.up.length && Math.min(q.s.x, S.w - q.s.x, q.s.y, S.h - q.s.y) < 420) ? 1 : 0.5;
      const box = (x0, z0, x1, z1, d, k, dash, skip) => (X.flat ? E.mark(X, 'box', d, k, x0, z0, x1, z1, dash, skip) : [[x0, z0, x1, z0, 0, -1], [x1, z0, x1, z1, 1, 0], [x1, z1, x0, z1, 0, 1], [x0, z1, x0, z0, -1, 0]].forEach(([ax, az, bx, bz, ox, oz], side) => {
        if (skip && side === skip) return;
        const D = Math.hypot(bx - ax, bz - az), n = Math.round(D / 130), ux = (bx - ax) / D, uz = (bz - az) / D, g = (t, s) => [ax + ux * t + ox * s, az + uz * t + oz * s];
        for (let i = 0; i < n; i++) { const t = i * D / n, w = wide(...g(t, 0)), e = t + D / n * (dash ? 0.55 : 1); seg(g(t, -w), g(t, w), g(e, -w), g(e, w), 0, 1, 0, 0, k, k, d); if (!dash && i % 2 === 0) seg(g(t - w, w), g(t + w, w), g(t - w, w + 46), g(t + w, w + 46), 0, 1, 0, 0, k, k, d); }
      }));
      if (S.phase !== 'plan') box(0, 0, W, H, 5, hotB, false, 0);
      else { const Z = P.zone(S, me); if (me === 'atk') box(Z.x1 * KS, 0, W, H, 5, 1, false, 3); else box(0, 0, Z.x0 * KS, H, 5, 1, false, 1); box(Z.x0 * KS, Z.y0 * KS, Z.x1 * KS, Z.y1 * KS, 1, 1, true, 0); }
    }
    // the chosen ships ringed; their orders' lines
    const ring = (v, d) => { if (X.flat) { E.mark(X, 'ring', d, 1, v); return; } const L = v.m.L * 0.5 + 44, N = 34; let p = null; for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2, g = r => { const x = Math.cos(t) * (L + r), z = Math.sin(t) * (98 + r); return [v.mat[12] + v.c * x - v.sn * z, v.mat[14] + v.sn * x + v.c * z]; }, cur = [g(0), g(7)]; if (p) seg(p[0], p[1], cur[0], cur[1], 0, 1, 0, 0, 1, 1, d); p = cur; } };
    const vw = q => viewOf(q.s), up = q => q.up.length > 0;
    sel.forEach(q => { if (up(q)) ring(vw(q), 1); });
    (boxed || []).forEach(q => { if (!sel.includes(q)) ring(vw(q), 5); });
    const hot = HUD.hoverCard() || hover;
    if (hot && up(hot) && !sel.includes(hot)) ring(vw(hot), hot.side === foe ? 2 : 5);
    const path = (a, b, d, wd, head) => {
      if (X.flat) { E.mark(X, 'path', d, 1, a, b, wd, head); return; }
      const dx = b[0] - a[0], dz = b[1] - a[1], D = Math.hypot(dx, dz); if (D < 90) return;
      const ux = dx / D, uz = dz / D, g = (t, s) => [a[0] + ux * t - uz * s, a[1] + uz * t + ux * s], end = head ? D - 50 : D;
      for (let t = 70; t < end; t += 58) { const e = Math.min(end, t + 34); seg(g(t, -wd), g(t, wd), g(e, -wd), g(e, wd), 0, 1, 0, 0, 1, 1, d); }
      if (head) { const h = g(D, 0), l = g(D - 50, -wd * 4), r = g(D - 50, wd * 4); R(l[0], l[1], 0.5, 0, 1, d); R(h[0], h[1], 0.5, 0, 1, d); R(r[0], r[1], 0.5, 0, 1, d); }
    };
    // where a ship will lie: its hull drawn on the water, its bow the sharp end
    const HULL = [[0.5, 0], [0.3, 0.8], [0, 1], [-0.34, 0.95], [-0.48, 0.5], [-0.48, -0.5], [-0.34, -0.95], [0, -1], [0.3, -0.8], [0.5, 0]];
    const ghost = (x, z, h, L, B, d) => { if (X.flat) { E.mark(X, 'hull', d, 1, x, z, h, L, B); return; } const c = Math.cos(h), n = Math.sin(h); let p = null; HULL.forEach(([a, b]) => { const g = k => { const u = a * L * k, w = b * B * k; return [x + c * u - n * w, z + n * u + c * w]; }, cur = [g(1), g(0.9)]; if (p) seg(p[0], p[1], cur[0], cur[1], 0, 1, 0, 0, 1, 1, d); p = cur; }); };
    const showAll = ordersOn || ordersHeld;
    if (S.phase === 'plan' || S.phase === 'fight') S.squads.forEach(q => {
      if (!up(q) || q.side !== me || !(showAll || sel.includes(q)) || q.s.state === 'lock') return;
      const v = vw(q); let a = [v.x, v.z];
      [q.order].concat(q.queue).forEach(o => {
        if (o.type === 'row') { const b = [o.x * KS, o.y * KS]; path(a, b, 1, 2.6, false); ghost(b[0], b[1], o.h == null ? Math.atan2(b[1] - a[1], b[0] - a[0]) : o.h, v.m.L, 52, 1); a = b; }
        else if (o.type === 'attack' && up(o.target)) { const t = vw(o.target), k = 0; path(a, [t.x, t.z], 1, 3.4, true); a = [t.x, t.z]; }
        else if (o.type === 'join' && up(o.target)) { const t = vw(o.target); path(a, [t.x, t.z], 1, 3.4, true); a = [t.x, t.z]; }
      });
    });
    S.squads.forEach(q => { if (q.side === me && up(q) && q.threat && up(q.threat.f)) { const a = vw(q.threat.f), b = vw(q); path([a.x, a.z], [b.x, b.z], 2, 5, true); } });
    // a line being drawn: where each will lie; an enemy pointed at: each chosen ship's way in, red into a side, grey bow to bow
    if (drag && drag.ghosts) drag.ghosts.forEach(g => ghost(g.x * KS, g.y * KS, g.h, vw(g.q).m.L, 52, 5));
    else if (joins(hover)) sel.forEach(q => { if (up(q) && q.s.state === 'ok' && q.role === 'assault') { const v = vw(q), t = vw(hover); path([v.x, v.z], [t.x, t.z], 1, 2.2, true); } });
    else if (hover && hover.side === foe && up(hover)) sel.forEach(q => { if (up(q) && q.s.state === 'ok' && !(q.order.type === 'attack' && q.order.target === hover)) { const v = vw(q), t = vw(hover), w = P.aim(S, q, hover); path([v.x, v.z], [t.x, t.z], w.kind === 'bow' && w.odds < 0.94 ? 6 : 1, 2.2, true); } });
    // grappled: the ropes from rail to rail, drawn in as the ships are hauled together; then the planks
    planks.length = 0;
    S.ties.forEach(T => {
      const v = viewOf(T.a), b = viewOf(T.b), q = clamp(T.t / 0.45, 0, 1); if (v.gone || b.gone) return;
      (T.mode === 'bow' ? [0.34, 0.42] : [-0.26, -0.1, 0.08, 0.24]).forEach((u, i) => {
        const xa = u * v.m.L, sa = Math.sign(into(v, [b.x, 0, b.z])[2]) || 1, A = at(v, xa, v.m.deckY(xa) + 13, sa * v.m.side(xa)), L = into(b, A), xb = clamp(L[0], -b.m.L * 0.42, b.m.L * 0.42), B = at(b, xb, b.m.deckY(xb) + 11, (Math.sign(L[2]) || 1) * b.m.side(xb));
        const k = clamp(q * 1.4 - i * 0.12, 0, 1), sag = 4 + Math.hypot(A[0] - B[0], A[2] - B[2]) * 0.05; let w = A;
        for (let t = 1; t <= 6; t++) { const f = t / 6 * k, c = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f - Math.sin(Math.PI * f) * sag + (k < 1 ? Math.sin(Math.PI * f) * 40 * (1 - k) : 0), A[2] + (B[2] - A[2]) * f]; for (let j = 0; j < 2; j++) line([w[0], w[1] + j * 0.7, w[2]], [c[0], c[1] + j * 0.7, c[2]], [0.84, 0.76, 0.56], null, 2); w = c; }
      });
    });
    views.forEach(v => v.fights.forEach(F => {
      if (F.a === v) F.planks.forEach(p => {
        const [A, B, k] = MEN.ends(F, p);
        if (k <= 0) return;
        if (X.flat) { E.plank(X, A, B, k); return; }
        const dx = B[0] - A[0], dz = B[2] - A[2], flat = Math.hypot(dx, dz) || 1, len = Math.max(26, flat + 14), up = Math.atan2(B[1] - A[1], flat) + (1 - k * k) * 1.25, ux = dx / flat, uz = dz / flat, c = Math.cos(up), n = Math.sin(up);
        planks.push({ mesh: SHIP.plank(), m: new Float32Array([ux * c * len, n * len, uz * c * len, 0, -ux * n, c, -uz * n, 0, -uz, 0, ux, 0, A[0] - ux * 5, A[1] - 1, A[2] - uz * 5, 1]), stroke: 0, amp: 0, fold: 0, oarP: 1, oarS: 1, windL: [0, 0], flagA: [0, 0, 0], flagB: [0, 0, 0], burn: 0, seed: 1 });
      });
    }));
    rain[0] = rain[1] = nL;
    if (!X.flat && !(rite && rite.alone) && (c.weather === 'rain' || c.weather === 'storm')) {
      const n = c.weather === 'storm' ? 1500 : 900, E = cam.m0, B = 900, wx = X.windDir[0] * X.seaLook.force * 0.35, wz = X.windDir[1] * X.seaLook.force * 0.35, col = [0.72, 0.78, 0.82];
      for (let i = 0; i < n; i++) { const h = k => { const q = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return q - Math.floor(q); }, f = 620, y = ((h(1) * B - X.t * f) % B + B) % B, x = ((h(2) * B + X.t * f * wx - E[0]) % B + B) % B, z = ((h(3) * B + X.t * f * wz - E[2]) % B + B) % B, p = [E[0] + x - B / 2, E[1] + y - B / 2, E[2] + z - B / 2]; if (p[1] > 0) line(p, [p[0] - wx * 16, p[1] + 16, p[2] - wz * 16], col); }
      rain[1] = nL;
    }
  }

  // What the bar and the dock cover of the 2D view (px).
  function insets() { const h = Math.max(0, ...[...root.querySelectorAll('.rts-dock')].map(d => d.getBoundingClientRect().height)); cam.inset.top = 84; cam.inset.bottom = Math.min(cam.vh * 0.4, h ? h + 12 : 190); }
  // ── The camera's places ────────────────────────────────────────────────────
  function place(name) {
    preset = name; follow = null;
    const l = views.filter(v => v.s.side === me && !v.gone && v.s.state !== 'prize'), f = views.filter(v => v.s.side === foe && !v.gone), av = (a, k) => (a.length ? a.reduce((t, v) => t + v[k], 0) / a.length : 0);
    const mx = av(l, 'x'), mz = av(l, 'z'), ex = av(f, 'x') || mx + fwd, ez = av(f, 'z') || mz, yaw = Math.atan2(ex - mx, -(ez - mz));
    if (X.flat) {
      // both fleets, as near as they fit; the nearest fight; your flagship's; the whole sea
      const pts = a => a.map(v => [v.x, v.z]);
      if (name === 'behind' && S.phase === 'plan') E.survey(X, cam, pts(l.concat(f)));
      else if (name === 'behind') E.fit(cam, pts(l.concat(f)), 3, 50, pts(l)); else if (name === 'high') E.fit(cam, [[0, 0], [W, H]], 4, 10);
      else if (name === 'low') { let b = null; l.forEach(v => f.forEach(e => { const d = Math.hypot(v.x - e.x, v.z - e.z); if (!b || d < b.d) b = { d, v, e }; })); if (b) E.fit(cam, pts([b.v, b.e]), 4, 120); }
      else { const v = l.find(q => q.s.flagship) || l[0]; if (v) { follow = v; E.fit(cam, pts([v]), 3); } }
      return;
    }
    // (where there is land, lower, so that it stands over the sea; off a coast, turned a little to it)
    // (while placing, your ships further up the picture: clear of the Order button)
    if (name === 'behind') { const t = X.land && !X.land.shore[2] ? -fwd * 0.24 : 0, on = S.phase === 'plan' ? 330 : 520; Object.assign(cam, { tx: mx + Math.sin(yaw) * on, tz: mz - Math.cos(yaw) * on, yaw: yaw + t, pitch: X.land ? 0.25 : 0.36, dist: X.land ? 2500 : 2300 }); }
    else if (name === 'high') Object.assign(cam, { tx: (mx + ex) / 2, tz: (mz + ez) / 2, yaw, pitch: 0.95, dist: 7200 * clamp(W / 18200, 0.6, 1.2) });
    else if (name === 'low') {
      // low on the water beside the ships nearest the enemy
      let b = null; l.forEach(v => f.forEach(e => { const d = Math.hypot(v.x - e.x, v.z - e.z); if (!b || d < b.d) b = { d, v, e }; }));
      if (b) {
        // between the two if they have met, else beside your ship; from wherever round it no ship stands in the way
        const met = b.d < 900, tx = met ? (b.v.x + b.e.x) / 2 : b.v.x + Math.sin(yaw) * 200, tz = met ? (b.v.z + b.e.z) / 2 : b.v.z - Math.cos(yaw) * 200, D = 820, all = l.concat(f);
        let top = null;
        for (let i = 0; i < 24; i++) {
          const y = yaw - 1.1 + i * Math.PI / 12; let room = 1e9;
          all.forEach(v => { if (met && (v === b.v || v === b.e)) return; if (!met && v === b.v) return; for (let t = 0.35; t <= 1.25; t += 0.15) [-0.45, 0, 0.45].forEach(k => { const px = tx - Math.sin(y) * D * t, pz = tz + Math.cos(y) * D * t; room = Math.min(room, Math.hypot(v.x + v.c * v.m.L * k - px, v.z + v.sn * v.m.L * k - pz)); }); });
          const sc = Math.min(room, 420) - i * 2; if (!top || sc > top.sc) top = { sc, y };
        }
        Object.assign(cam, { tx, tz, yaw: top.y, pitch: 0.13, dist: D });
      }
    } else { const v = l.find(q => q.s.flagship) || l[0]; if (v) { follow = v; Object.assign(cam, { tx: v.x, tz: v.z, yaw: v.h + Math.PI / 2 - 0.3, pitch: 0.25, dist: 620 }); } }
  }

  // ── The mouse: the land battle's (battle-rts-3d-input.js) ───────────────────
  // left: choose (Ctrl or Shift: add, take away; twice: all of its kind on the screen; dragged, a box). right: go there, or
  // attack (twice: at ramming speed); dragged, the line they lie in; Shift: after what they are doing. Middle, or Alt: turn.
  let hover = null, over = false, turn = null, lastClick = { t: 0 }, at0 = [0, 0];
  const pt = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const mineUp = () => S.squads.filter(q => q.side === me && q.up.length), alive = () => { sel = sel.filter(q => q.up.length); return sel; };
  const onScreen = q => { const v = viewOf(q.s), p = E.project(cam, v.x, 30, v.z); return p && p.x > 0 && p.x < cam.vw && p.y > 0 && p.y < cam.vh; };
  function shipAt(x, y, side) {
    let best = null, bd = 18;
    views.forEach(v => {
      if (v.gone || (side && v.s.side !== side) || !(v.s.state === 'ok' || v.s.state === 'lock')) return;
      const a = at(v, v.m.L * 0.45, 30, 0), b = at(v, -v.m.L * 0.45, 30, 0), p = E.project(cam, a[0], a[1], a[2]), q = E.project(cam, b[0], b[1], b[2]);
      if (!p || !q) return;
      const dx = q.x - p.x, dy = q.y - p.y, t = clamp(((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(p.x + dx * t - x, p.y + dy * t - y) - (X.flat ? 9 * cam.z : Math.min(60, 46000 / Math.hypot(v.x - cam.m0[0], v.z - cam.m0[2])));
      if (d < bd) { bd = d; best = v.s.q; }
    });
    return best;
  }
  const twice = (kind, x, y) => { const n = performance.now(), d = n - lastClick.t < 340 && lastClick.kind === kind && Math.hypot(x - lastClick.x, y - lastClick.y) < 24; lastClick = d ? { t: 0 } : { t: n, kind, x, y }; return d; };
  // Who takes which place: so that they row the least between them, and no two ways cross.
  const GAP = 100, RANKS = 190;
  function takes(us, at) {
    const l = us.slice(), far = (q, p) => (q.s.x - p.x) ** 2 + (q.s.y - p.y) ** 2;
    for (let go = true, n = 0; go && n < 60; n++) { go = false; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (far(l[i], at[j]) + far(l[j], at[i]) < far(l[i], at[i]) + far(l[j], at[j]) - 1) { const t = l[i]; l[i] = l[j]; l[j] = t; go = true; } }
    return l.map((q, i) => ({ q, x: at[i].x, y: at[i].y, h: at[i].h }));
  }
  // Ranks abreast facing h, the front one's middle at (x, y), `wide` in a rank, `gap` apart; the archers behind the ram ships.
  function ranks(us, x, y, h, wide, gap) {
    const fx = Math.cos(h), fy = Math.sin(h), out = []; let back = 0;
    ['assault', 'missile'].forEach(role => {
      const l = us.filter(q => q.role === role), at = [];
      for (let i = 0; i < l.length; i += wide) { const n = Math.min(wide, l.length - i); for (let j = 0; j < n; j++) { const k = (j - (n - 1) / 2) * gap; at.push({ x: x - fx * back - fy * k, y: y - fy * back + fx * k, h }); } back += RANKS; }
      if (l.length) out.push(...takes(l, at));
    });
    return out;
  }
  // Sent to a point: in the order they lie in now, turned to face the way they go (near by: facing as they do, and they may
  // back into it). Scattered, or lying too close: a line, facing that way.
  function shape(us, g) {
    const n = us.length, cx = us.reduce((a, q) => a + q.s.x, 0) / n, cy = us.reduce((a, q) => a + q.s.y, 0) / n, gx = g.x / KS, gy = g.z / KS, far = Math.hypot(gx - cx, gy - cy), way = Math.atan2(gy - cy, gx - cx);
    const mc = us.reduce((a, q) => a + Math.cos(q.s.h), 0) / n, ms = us.reduce((a, q) => a + Math.sin(q.s.h), 0) / n, now = Math.atan2(ms, mc);
    if (S.phase === 'plan') return us.map(q => ({ q, x: gx + q.s.x - cx, y: gy + q.s.y - cy, h: q.s.h }));
    const tidy = Math.hypot(mc, ms) > 0.92 && !us.some((q, i) => us.some((o, j) => j > i && Math.hypot(q.s.x - o.s.x, q.s.y - o.s.y) < GAP * 0.8)) && us.every(q => Math.hypot(q.s.x - cx, q.s.y - cy) < GAP * n * 0.75 + 200);
    const h = n > 1 && far < 320 ? now : way, t = h - now, c = Math.cos(t), k = Math.sin(t);
    if (n === 1) return [{ q: us[0], x: gx, y: gy, h: far < 160 ? us[0].s.h : way }];
    if (!tidy) return ranks(us, gx, gy, h, n > 7 ? Math.ceil(n / 2) : n, GAP * 1.12);
    const at = us.map(q => { const x = q.s.x - cx, y = q.s.y - cy; return { x: gx + x * c - y * k, y: gy + x * k + y * c, h }; });
    return ['assault', 'missile'].flatMap(role => { const l = us.filter(q => q.role === role); return l.length ? takes(l, at.filter((_, i) => us[i].role === role)) : []; });
  }
  // Drawn: as long as it is drawn, facing away from you; too short for them all abreast, in ranks, as a unit on land.
  function lineOf(us, A, B) {
    const ax = A.x / KS, ay = A.z / KS, dx = B.x / KS - ax, dy = B.z / KS - ay, D = Math.hypot(dx, dy) || 1;
    let h = Math.atan2(-dx / D, dy / D);
    // (in 2D no side is away from you: the one their ships are on)
    if (X.flat) { const f = S.squads.filter(q => q.side === foe && q.up.length); if (f.length && f.reduce((a, q) => a + (q.s.x - ax - dx / 2) * Math.cos(h) + (q.s.y - ay - dy / 2) * Math.sin(h), 0) < 0) h += Math.PI; }
    const most = Math.max(us.filter(q => q.role === 'assault').length, us.filter(q => q.role === 'missile').length), wide = Math.max(1, Math.min(most, Math.floor(D / GAP) + 1));
    return ranks(us, ax + dx / 2, ay + dy / 2, h, wide, wide > 1 ? Math.max(GAP, D / (wide - 1)) : GAP);
  }
  // Kept inside the border (while placing, inside your own water) as one: the whole line moves in, it is not bent along the edge.
  function inside(list) {
    const p = S.phase === 'plan' ? P.zone(S, me, true) : { x0: P.N.edge, y0: P.N.edge, x1: S.w - P.N.edge, y1: S.h - P.N.edge };
    [['x', 'x0', 'x1'], ['y', 'y0', 'y1']].forEach(([k, a, b]) => {
      const v = list.map(g => g[k]), lo = Math.min(...v), hi = Math.max(...v), room = p[b] - p[a], f = hi - lo > room ? room / (hi - lo) : 1, at = clamp(lo, p[a], p[b] - (hi - lo) * f);
      list.forEach(g => { g[k] = at + (g[k] - lo) * f; });
    });
    return list;
  }
  function sendTo(list, add, fast) {
    if (!list.length) return;
    inside(list);
    if (S.phase === 'plan') { list.forEach(g => P.place(S, g.q, g.x, g.y, g.h)); views.forEach(v => { v.x = v.s.x * KS; v.z = v.s.y * KS; v.h = v.s.h; v.ox = v.oz = 0; }); return; }
    const pace = Math.min(...list.map(g => P.cruise(S, g.q.s))), grp = list.length > 1 ? {} : null;
    list.forEach(g => { P.order(S, g.q, { type: 'row', x: g.x, y: g.y, h: g.h, pace: grp ? pace : undefined, grp }, add); if (!add) P.pace(S, g.q, !!fast); });
  }
  // A friend in a boarding, with ram ships chosen that could help him.
  const joins = f => !!f && f.side === me && f.up.length > 0 && f.s.state === 'lock' && S.phase === 'fight' && !sel.includes(f) && sel.some(q => q.role === 'assault' && q.up.length && q.s.state === 'ok');
  // Several sent at one ship: three of them board it, or two go for its sides; the next go for the enemies beside it.
  function sendAt(us, at, add, fast) {
    if (S.phase !== 'fight') return;
    const far = (q, f) => Math.hypot(q.s.x - f.s.x, q.s.y - f.s.y), foes = S.squads.filter(f => f.side === foe && f.up.length).sort((a, b) => far(a, at) - far(b, at)), left = us.filter(q => q.role === 'assault');
    const give = (q, f) => { P.order(S, q, { type: 'attack', target: f }, add); if (fast) P.pace(S, q, true); };
    foes.forEach((f, i) => { for (let n = 0; n < (i ? 1 : us.every(q => q.stance === 'board' || q.role === 'missile') ? 3 : 2) && left.length; n++) { let b = 0; left.forEach((q, j) => { if (far(q, f) < far(left[b], f)) b = j; }); give(left.splice(b, 1)[0], f); } });
    left.forEach(q => give(q, at)); us.filter(q => q.role === 'missile').forEach(q => give(q, at));
  }
  const on = (type, fn, opt) => CVS.forEach(v => v.addEventListener(type, fn, opt));
  on('contextmenu', e => e.preventDefault());
  // (a finger or a pen: battle-sea-touch.js)
  const mouse = e => e.pointerType === 'mouse';
  on('pointerdown', e => {
    if (!mouse(e)) return;
    const [x, y] = pt(e); at0 = [x, y];
    if (intro && e.button === 0 && !e.altKey) return;
    try { cv.setPointerCapture(e.pointerId); } catch (_) { /* (a pointer already up) */ }
    if (e.button === 1 || (e.button === 0 && e.altKey)) { turn = [x, y]; if (intro) intro.free = true; e.preventDefault(); return; }
    if (intro) return;
    if (e.button === 2) { alive(); const on = shipAt(x, y), pal = joins(on) ? on : null; drag = sel.length ? { right: true, x, y, g: E.groundAt(cam, x, y), foe: pal ? null : shipAt(x, y, foe), pal, add: e.shiftKey } : null; return; }   // (what the pointer says is what the click does)
    drag = { x, y, more: e.ctrlKey || e.shiftKey || e.metaKey };
  });
  on('pointermove', e => {
    if (!mouse(e)) return;
    const [x, y] = pt(e); at0 = [x, y]; over = true;
    if (turn) { E.drag(cam, x - turn[0], y - turn[1]); turn = [x, y]; unfollow(); return; }
    hover = drag || intro ? null : shipAt(x, y);
    if (!drag) { cv.style.cursor = hover ? 'pointer' : 'default'; return; }
    if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) > 7) drag.moved = true;
    if (!drag.moved) return;
    if (drag.right) { const g = E.groundAt(cam, x, y); if (g && drag.g) drag.ghosts = inside(lineOf(sel, drag.g, g)); return; }
    const a = [Math.min(x, drag.x), Math.min(y, drag.y), Math.max(x, drag.x), Math.max(y, drag.y)];
    boxEl.hidden = false; boxEl.style.cssText = '--x:' + a[0] + 'px;--y:' + a[1] + 'px;--w:' + (a[2] - a[0]) + 'px;--h:' + (a[3] - a[1]) + 'px';
    boxed = mineUp().filter(q => { const v = viewOf(q.s), p = E.project(cam, v.x, 30, v.z); return p && p.x > a[0] && p.x < a[2] && p.y > a[1] && p.y < a[3]; });
  });
  on('pointerup', e => {
    if (!mouse(e)) return;
    const [x, y] = pt(e), d = drag, b = boxed; drag = null; turn = null; boxed = null; boxEl.hidden = true;
    if (!d || (S.phase !== 'plan' && S.phase !== 'fight')) return;
    if (d.right) {
      if (d.ghosts) { sendTo(d.ghosts, d.add, false); return; }
      const fast = twice('right', x, y);
      if (d.foe) sendAt(sel, d.foe, d.add, fast); else if (joins(d.pal)) sel.forEach(q => { if (q.role === 'assault' && q.s.state === 'ok') { P.order(S, q, { type: 'join', target: d.pal }, d.add); if (fast) P.pace(S, q, true); } }); else if (d.g) sendTo(shape(sel, d.g), d.add, fast);
      return;
    }
    if (d.moved) { sel = d.more ? [...new Set(sel.concat(b || []))] : b || []; return; }
    const q = shipAt(x, y, me);
    if (!q) { if (!d.more) sel = []; return; }
    if (d.more) { act.toggle(q); return; }
    if (twice('left', x, y)) { sel = mineUp().filter(o => o.role === q.role && onScreen(o)); return; }
    const n = Object.keys(groups).find(n => groups[n].includes(q)); sel = n ? groups[n].filter(o => o.up.length) : [q];
  });
  on('pointercancel', e => { if (!mouse(e)) return; drag = null; turn = null; boxed = null; boxEl.hidden = true; });
  on('pointerleave', e => { if (!mouse(e)) return; over = false; if (!drag) hover = null; });
  on('wheel', e => { e.preventDefault(); if (intro) intro.free = true; E.zoom(cam, e.deltaY, ...pt(e)); }, { passive: false });
  // ── A finger: battle-sea-touch.js, through this ─────────────────────────────
  let boxMode = false, touchSlow = false;
  B().touch.bind({
    root, canvases: CVS, pt: e => { const [x, y] = pt(e); return { x, y }; }, on: () => !!c && !!S && !ended, flat: () => !!X.flat,
    me: () => me, foe: () => foe, phase: () => S.phase, intro: () => !!intro, freeIntro: () => { if (intro) intro.free = true; unfollow(); },
    shipAt, joins, sel: () => alive(), groundAt: (x, y) => E.groundAt(cam, x, y),
    toggle: q => act.toggle(q), clear: () => { sel = []; }, kindOf: q => { sel = mineUp().filter(o => o.role === q.role && onScreen(o)); }, wide: () => place('high'),
    hover: q => { hover = q; }, slow: on => { touchSlow = !!on; },
    attack: (f, fast) => sendAt(alive(), f, false, fast),
    join: (f, fast) => sel.forEach(q => { if (q.role === 'assault' && q.s.state === 'ok') { P.order(S, q, { type: 'join', target: f }); if (fast) P.pace(S, q, true); } }),
    moveAt: (w, fast) => sendTo(shape(alive(), w), false, fast), placeAt: w => inside(shape(alive(), w)), placeLine: (a, b) => inside(lineOf(alive(), a, b)),
    preview: l => { if (l) drag = { touch: true, right: true, moved: true, ghosts: l }; else if (drag && drag.touch) drag = null; },
    ghosts: () => (drag && drag.touch ? drag.ghosts : null), send: l => sendTo(l, false, false),
    boxMode: on => { if (on === undefined) return boxMode; boxMode = !!on; HUD.select(boxMode); return boxMode; },
    addIn: (x0, y0, x1, y1) => { sel = [...new Set(sel.concat(mineUp().filter(q => { const v = viewOf(q.s), p = E.project(cam, v.x, 30, v.z); return p && p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1; })))]; },
    held: on => { cam.held = !!on; cam.last = performance.now(); },
    pinch: (by, x, y) => { E.pinch(cam, by, x, y); unfollow(); }, panBy: (dx, dy) => { E.pan(cam, dx, dy); unfollow(); }, grab: (g0, x, y) => E.grab(cam, g0, x, y),
    turn: (x, y, a) => E.turn(cam, x, y, a), tilt: dy => E.tilt(cam, dy),
  });
  function unfollow() { if (preset) { follow = null; preset = null; } }
  const KEY = { w: 'w', a: 'a', s: 's', d: 'd', q: 'q', e: 'e', arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' }, CAMS = ['behind', 'low', 'astern', 'high'];
  addEventListener('keydown', e => {
    if (!c || ended || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (intro && intro.rite) return;
    if (intro) { if (KEY[k]) { cam.keys.add(KEY[k]); intro.free = true; } else if (k === 'escape' || k === ' ' || k === 'enter') { e.preventDefault(); arrived(); } return; }
    if (mod) { if (k === 'a') { e.preventDefault(); sel = mineUp(); } else if (k === 'g') { e.preventDefault(); act.give('group'); } else if (/^[1-9]$/.test(k)) { e.preventDefault(); if (sel.length) keep(+k); } return; }
    if (KEY[k]) { cam.keys.add(KEY[k]); e.preventDefault(); if (k !== 'q' && k !== 'e') unfollow(); return; }
    if (k === ' ') e.preventDefault();
    if (e.repeat) return;
    const ram = sel.filter(q => q.role === 'assault'), bow = sel.filter(q => q.role === 'missile');
    if (k === ' ') { spaceAt = performance.now(); ordersHeld = true; }
    else if (k === 'p') { if (S.phase === 'plan') HUD.U.charge.click(); else pause(); }
    else if (k === 'c') act.view(); else if (k === 'escape') sel = [];
    else if (k === 'v' && ram.length) { const W3 = ['ram', 'shear', 'board'], c = ram.every(q => q.stance === ram[0].stance) ? W3.indexOf(ram[0].stance) + 1 : 0; act.give(W3[c % 3]); }
    else if (k === 'b' && bow.length) act.give(bow.every(q => q.aim === 'decks') ? 'hulls' : 'decks');
    else if (k === 'r') act.give(sel.every(q => q.fast) ? 'row' : 'fast');
    else if (k === 'h' || k === 'backspace') act.give('halt'); else if (k === 'k') act.give('cut'); else if (k === 'g') act.rally();
    else if (/^[1-9]$/.test(k)) { const now = performance.now(); act.group(+k, now - (numAt[k] || 0) < 400); numAt[k] = now; }
  });
  let spaceAt = 0; const numAt = {};
  addEventListener('keyup', e => { if (!c) return; const k = KEY[e.key.toLowerCase()]; if (k) cam.keys.delete(k); if (e.key === ' ') { if (performance.now() - spaceAt < 250) ordersOn = !ordersOn; ordersHeld = false; } });
  addEventListener('blur', () => cam && cam.keys.clear());

  // ── The bar (hud3d.js) and what it asks for ─────────────────────────────────
  const act = {
    skip: () => arrived(), pause: () => pause(), speed: n => { paused = false; spd = n; }, retreat: () => { if (S.phase === 'fight') P.retreat(S, me); },
    view: () => place(CAMS[(CAMS.indexOf(preset) + 1) % CAMS.length]), help: () => showHelp(), leave: () => { const go = c.onLeave; stop(); if (go) go(); },
    boxSel: () => { boxMode = !boxMode; HUD.select(boxMode); },
    rally: () => { if (S.phase !== 'fight' || rallies <= 0) return; rallies--; S.rules[me].moraleBonus += (window.MORALE && MORALE.rally.points) || 20; HUD.alert('rally', 'The crews take heart', null, 'signum', 'good'); },
    start: () => { if (S.phase === 'plan') { P.start(S); II.audio.play(II.audio.chargeCue((me === 'atk' ? c.attacker : c.defender).faction)); } },
    choose: us => { sel = us.filter(q => q.up.length); },
    toggle: q => { sel = sel.includes(q) ? sel.filter(o => o !== q) : sel.concat(q); },
    look: us => { const l = us.filter(q => q.up.length).map(q => viewOf(q.s)); if (!l.length) return; unfollow(); cam.tx = l.reduce((a, v) => a + v.x, 0) / l.length; cam.tz = l.reduce((a, v) => a + v.z, 0) / l.length; cam.dist = Math.min(cam.dist, l.length > 1 ? 1800 : 1000); },
    group: (n, look) => { const g = (groups[n] || []).filter(q => q.up.length); if (!g.length) return; sel = g; if (look) act.look(g); },
    give: id => {
      alive();
      if (id === 'group') { const n = groupOf(sel); if (n) { groups = Object.assign({}, groups); delete groups[n]; } else if (sel.length) { let i = 1; while (groups[i]) i++; keep(i); } return; }
      sel.forEach(q => {
        if (id === 'ram' || id === 'shear' || id === 'board') { if (q.role === 'assault' && !(id === 'shear' && q.s.sail)) P.stance(S, q, id); }
        else if (id === 'decks' || id === 'hulls') { if (q.role === 'missile') P.stance(S, q, id); }
        else if (id === 'row' || id === 'fast') P.pace(S, q, id === 'fast');
        else if (id === 'halt') P.order(S, q, { type: 'hold', h: null });
        else if (id === 'cut') P.cut(S, q);
      });
    },
    goTo: (x, y, close, q) => { if (q && q.side === me && q.up.length) sel = [q]; unfollow(); cam.tx = x * KS; cam.tz = y * KS; if (close) { cam.dist = Math.min(cam.dist, 900); cam.pitch = Math.min(cam.pitch, 0.42); } },
  };
  // The groups: a ship in one at most; the group the chosen ships are, if they are just that.
  function keep(n) { if (n > 9) return; const us = sel.slice(), G = {}; Object.keys(groups).forEach(k => { const l = groups[k].filter(q => !us.includes(q)); if (l.length) G[k] = l; }); G[n] = us; groups = G; }
  function groupOf(us) { return Object.keys(groups).find(n => { const g = groups[n].filter(q => q.up.length); return g.length && g.length === us.length && us.every(q => g.includes(q)); }) || ''; }
  // (by the pointer, on its other side where it would run off the screen)
  function showHint() { hint.hidden = false; const x = at0[0] + 18, w = hint.offsetWidth; hint.style.transform = 'translate(' + Math.round(x + w > root.clientWidth - 8 ? Math.max(8, at0[0] - 14 - w) : x) + 'px,' + Math.round(at0[1] + 20) + 'px)'; }
  // What an attack from here would be, said at the pointer.
  function aimWord() {
    const f = hover, us = sel.filter(q => q.up.length && q.s.state === 'ok');
    if (joins(f) && !drag) { hint.textContent = 'Tie up and send men across'; hint.className = 'sea-hint is-good'; showHint(); return; }
    if (!f || f.side !== foe || !us.length || !f.up.length || drag || S.phase !== 'fight') { hint.hidden = true; return; }
    const l = us.map(q => P.aim(S, q, f)), n = k => l.filter(a => a.kind === k).length, side = n('side'), bow = n('bow'), brd = l.filter(a => a.kind === 'board'), one = us.length === 1, held = f.s.state === 'lock' || (f.s.by && f.s.by.imp), w = [];
    if (side) w.push(one ? (held ? 'It lies still: ram its side' : 'Ram: into its side') : side + ' into its side');
    if (bow) { const o = l.filter(a => a.kind === 'bow').reduce((t, a) => t + a.odds, 0) / bow; w.push((one ? 'Bow to bow: ' : bow + ' bow to bow: ') + (o > 1.07 ? 'we hit harder' : o < 0.94 ? 'they hit harder' : 'evenly matched')); }
    if (n('shear')) w.push(one ? 'Shear its oars, then ram' : n('shear') + ' to shear its oars');
    if (n('none')) w.push(one ? 'No oars left to shear: it goes in to ram' : n('none') + ' to ram');
    if (brd.length) { const b = brd[0], ours = brd.length === 1 ? b.us : Math.round(b.us - us[l.indexOf(b)].s.marines + us.filter((q, i) => l[i].kind === 'board').slice(0, 3).reduce((t, q) => t + q.s.marines, 0)); w.push((brd.length > 1 ? 'Board from both sides: ' : b.way === 'second' ? 'Board from the other side: ' : b.way === 'behind' ? 'Tie up behind and cross: ' : b.way === 'full' ? 'No room alongside: ' : 'Board: ') + ours + ' marines against ' + b.them); }
    if (n('shoot')) w.push(one ? (l[0].near ? 'Shoot at it' : 'Out of range: it rows closer') : n('shoot') + ' to shoot');
    hint.textContent = w.join(' · '); hint.className = 'sea-hint' + (bow && !side && !brd.length ? ' is-poor' : side || n('shear') ? ' is-good' : ''); showHint();
  }
  function pause() { if (intro || S.phase === 'plan' || S.phase === 'done') return; paused = !paused; }
  // How it is played, behind the bar's ?.
  const HELP = [['Every ship is a unit.', 'Choose and send them as you do your cohorts on land: click, or drag a box; Ctrl adds. Right-click goes there or attacks, twice at ramming speed. Right-drag draws their line. Shift adds a stop.'],
    ['Three ways to fight a ship.', 'Ram: into the side is best; bow to bow, the heavier and faster ship wins. Shear its oars, so it cannot turn away from the next ram. Board it, best from both sides.'],
    ['Boarding together.', 'Send two or three ships at one enemy. Right-click a friend who is boarding and the chosen ships tie up and send men across.'],
    ['A red arrow on the water', 'is a ram coming at one of yours. Turn the bow to it, or get out of its way.'],
    ['A ship that wins its fight', 'goes for the next enemy near it. Halt stops that.'],
    ['Keys.', 'V ram, shear or board, B arrows or fire, R ramming speed, H halt, K cut loose, Ctrl+G group, 1–9 a group, Ctrl+A all, Space every order, P pause. W A S D, Q and E, wheel, middle button or Alt to turn, C the next view.']];
  // The same keys for the menu's Controls page (help-text.js).
  const KEYS = [['V', 'Ram, shear or board'], ['B', 'Arrows at the decks, or fire at the hulls'], ['R', 'Ramming speed, or an easy stroke'], ['H', 'Halt'], ['K', 'Cut loose from a boarding'],
    ['Ctrl+G · 1–9', 'Make a group · choose it'], ['Ctrl+A', 'Every ship'], ['Space', 'Show every order'], ['P', 'Pause'], ['C', 'The next view']];
  const TOUCH_HELP = [['Every ship is a unit.', 'Tap your ships to choose them, then tap an enemy to attack, twice at ramming speed. Drag a chosen ship to send them where you let go, or hold the water until the ring fills, then lift to go there or drag on to draw their line. Hold a ship to see it. Select draws a box.'],
    HELP[1], HELP[2], HELP[3], HELP[4], ['Two fingers', X3 => X3 ? 'pinch to zoom, twist to turn, both up or down to tilt.' : 'pinch to zoom.']];
  function showHelp() {
    if (help) { help.remove(); help = null; return; }
    help = el('div', 'sea-help', root);
    const touch = document.body.classList.contains('is-touch-build');
    (touch ? TOUCH_HELP.map(([b, t]) => [b, typeof t === 'function' ? t(!X.flat) : t]) : HELP).forEach(([b, t]) => { if (X.flat) t = t.replace('W A S D, Q and E, wheel, middle button or Alt to turn,', 'W A S D, wheel, middle button or Alt to drag the sea,'); const p = el('p', null, help); el('b', null, p).textContent = b; p.appendChild(document.createTextNode(' ' + t)); });
    const x = el('button', 'rts-pill', help); x.type = 'button'; x.textContent = 'Close'; x.onclick = showHelp;
  }

  // ── The loop ───────────────────────────────────────────────────────────────
  function frame(now) {
    if (!c) return;
    raf = requestAnimationFrame(frame);
    const raw = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    tick(raw);
  }
  // Which ships the eye can see any of, by where it stood a frame ago: a ball about each, wide enough for its shadow and
  // its mirror on the water too.
  function sight() {
    const m = cam.m && cam.m.VP, R = 720; if (!m) return () => true;
    const P = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => { const p = [0, 1, 2, 3].map(i => m[i * 4 + 3] + a * m[i * 4] + b * m[i * 4 + 1]), l = Math.hypot(p[0], p[1], p[2]) || 1; return p.map(q => q / l); });
    return v => P.every(p => p[0] * v.x + p[1] * 60 + p[2] * v.z + p[3] > -R);
  }
  function tick(raw) {
    slow = S.phase === 'fight' && (touchSlow || !!(drag && drag.right && drag.moved));
    if (S.phase === 'fight' && !paused) { paceN++; paceT += raw; }
    const dt = (paused ? 0 : raw) * spd * (slow ? 0.35 : 1);
    if (S.phase === 'fight' || S.phase === 'resolve') { acc += dt; let n = 0; while (acc >= P.DT && n < 12) { acc -= P.DT; n++; P.step(S); } if (n >= 12) acc = 0; al = clamp(acc / P.DT, 0, 1); } else al = 1;
    E.windStep(X, dt);
    events();
    introStep(paused ? 0 : raw);
    E.tick(cam, raw);
    if (rite) rite.sea.step();                               // (the omens' eye, and where the ships lie)
    if (follow && !follow.gone) { cam.tx = follow.x; cam.tz = follow.z; if (!cam.keys.size) cam.yaw += wrap(follow.h + Math.PI / 2 - 0.3 - cam.yaw) * Math.min(1, raw * 0.7); }
    if (!cam.m0) cam.m0 = [cam.tx, 900, cam.tz];
    if (dt) apart(dt);
    views.forEach(v => { if (!v.gone) stepView(v, dt); });
    nS = oS = nL = oL = nR = oR = 0;
    MEN.frame(views, S.ties, dt);
    ribbons();
    const inView = X.flat ? () => true : sight();
    views.forEach(v => { v.seen = !v.gone && inView(v); if (v.seen) drawMen(v); });
    arrowsStep(dt); partsStep(dt);
    const w = X.windDir, f = X.seaLook.force, list = [];
    if (!X.flat) views.forEach(v => {
      if (!v.seen) return;
      const p = v.pub, s = v.s, ax = w[0] * f - v.c * s.v * 0.012, az = w[1] * f - v.sn * s.v * 0.012;
      p.stroke = v.ph; p.strokeS = v.phS; p.amp = v.amp; p.ampS = v.ampS; p.fold = v.fold; p.oarP = s.oarP >= 0.999 ? 1.1 : s.oarP; p.oarS = s.oarS >= 0.999 ? 1.1 : s.oarS; p.holes = v.holes;
      p.windL = [ax * v.c + az * v.sn, -ax * v.sn + az * v.c]; p.flagA = v.flagA; p.flagB = v.flagB; p.burn = clamp((v.burn || 0) * 0.9, 0, 0.8); p.seed = v.s.sb * 100 | 0;
      list.push(p);
    });
    planks.forEach(p => list.push(p));
    if (intro && !X.flat) views.forEach(v => {
      if (!v.seen || !v.in || !v.in.sails || v.mastDn >= 1) return;
      const g = v.rig, a = v.mastDn * 1.5, c = Math.cos(a), n = Math.sin(a), bare = { stroke: 0, amp: 0, fold: 0, oarP: 1, oarS: 1, windL: [0.55 + 0.4 * v.in.v, 0], flagA: v.flagA, flagB: v.flagB, burn: 0, seed: 1 };
      const M1 = C3.M.mul(v.mat, new Float32Array([c, n, 0, 0, -n, c, 0, 0, 0, 0, 1, 0, g.x, g.y - 10 * ease((v.mastDn - 0.8) / 0.2), 0, 1]));
      list.push(Object.assign({ mesh: g.mast, m: M1 }, bare));
      if (v.sailUp > 0.04) list.push(Object.assign({ mesh: g.sail, m: C3.M.mul(M1, new Float32Array([1, 0, 0, 0, 0, v.sailUp, 0, 0, 0, 0, 1, 0, 6, g.yard, 0, 1])) }, bare));
    });
    shake = Math.max(0, shake - raw * 1.9);
    const sx = cam.tx, sz = cam.tz, j = shake * shake * Math.min(cam.dist, 1600) * 0.009;
    if (j) { cam.tx += (rand() - 0.5) * j; cam.tz += (rand() - 0.5) * j; }
    border += ((intro ? 0 : 1) - border) * Math.min(1, raw * 2);
    if (X.flat) E.frame(X, cam, { dt, border, views });
    else SEA.frame(X, cam, { dt, border, ships: list, sprites: nS, sheet: tex, sheetSize: [ATLAS, ATLAS], ribs: nR, lines: nL, rain, rite });
    if (rite) { rite.sea.paint(cam.m); SEA.done(X); if (rite.over) { rite.sea.drop(); rite = null; } }
    cam.m0 = cam.m.eye; cam.tx = sx; cam.tz = sz;
    // (ships move under a pointer that lies still: what it says is what the click does)
    if (over && !drag && !intro) hover = shipAt(at0[0], at0[1]); if (hover && !hover.up.length) hover = null;
    alive(); aimWord();
    S.squads.forEach(q => { if (q.side !== me || !q.up.length) return; if (q.threat && !q.warned) { q.warned = X.t; HUD.alert('threat', 'A ram is coming at our ' + (q.role === 'missile' ? 'archer ship' : 'ship') + '’s side', () => 'Rams are coming at our ships’ sides', 'warn', 'bad', q.s); } else if (!q.threat && X.t - q.warned > 4) q.warned = 0; });
    const tug = [], eye = cam.m0;
    P.rafts(S).forEach(R => { if (R.t < 2) return; const v = viewOf(R.mid); if (Math.hypot(eye[0] - v.x, eye[2] - v.z) > 6500) return; tug.push({ id: R.mid.id, us: Math.round(R[me]), foe: Math.round(R[foe]), p: E.project(cam, v.x, X.flat ? 200 : 150, v.z) }); });
    if (!(intro && intro.rite)) HUD.frame({ sel, hover, paused, speed: spd, wind: windWord(), duels: tug, wedge: (E.wedge(cam) || []).map(p => [p[0] / KS, p[1] / KS]) });
    II.audio.seaBoard(paused || S.phase === 'plan' || S.phase === 'done' ? 0 : tug.length, raw);
    if (S.phase === 'done' && !ended) { ended = 1; const over = c.onOver, res = P.result(S), w = why, was = c; setTimeout(() => { if (c === was && over) over(res, w); }, 500); }
  }
  let border = 0;

  const supported = () => !!(II.rts && II.rts.view3d && II.rts.view3d.supported());
  II.seaBattle = Object.assign(II.seaBattle || {}, { run, stop, supported, warm, ahead, keys: KEYS,
    // (arriving: the omens read, or the fleets coming in: not yet at their line)
    current: () => (c ? { S, X, cam, views, why, get arriving() { return !!intro; }, project: (x, y, z) => E.project(cam, x, y, z), get hover() { return hover; }, get boxMode() { return boxMode; }, get sel() { return sel; }, set sel(v) { sel = v; }, get intro() { return intro; }, arrived, tick, place, shape, lineOf, sendTo, act } : null) });
})();

;
// js/battle-naval.js
// ════════════════════════════════════════════════════════════════════════════
//  battle-naval.js — staging the sea battle (docs/features/naval-v3.md)
//
//  The stage before it and the card after it: the canvas sized to the battle area, the sea drawn, the weather, the omen
//  (the deck or the beach, omen-camp.js), then the battle itself, battle-sea.js's, in 3D or 2D; its outcome through
//  applyNavalOutcome and the land's result card. (Naval v2's squadrons were fought here until 2026-12-20.)
//
//  Entry: startNavalBattle(attackerArmy, defenderArmy, { zoneId, terrain, weather, wind, onExit, onAgain, onResult,
//    side: yours, when both fleets are of your people; view: '3d' or '2d' — else the setting's, II.battleMode.seaView })
//  II.naval.autoResult(attacker, defender, res, zoneId, done): an auto-resolved sea battle's card, over the map.
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const SEA_PX = 2;                // the sea's own art grid

  function _sideName(army) {
    if (!army) return 'Fleet';
    if (army.faction === II.utils.playerKey()) return II.flavour.playerName();
    return (typeof fac === 'function' && fac(army.faction)) ? fac(army.faction).name : army.faction;
  }
  // The fleet's own marines, as the omen scene shows them (F6): each ship's company —
  // boarders on the assault ships, archers on the missile ships — in its faction's kit.
  function _fleetRoster(army) {
    const ships = (army && Array.isArray(army.ships)) ? army.ships : [];
    return ships.map(s => s.type === 'missile'
      ? { type: 'arc', cls: 'arc', fid: army.faction, tier: s.tier || 1, look: null, merc: false }
      : { type: 'heavy', cls: 'heavy', fid: army.faction, tier: s.tier || 1, look: null, merc: false });
  }
  const _shipsOf = army => ((army && army.ships) || []).map(s => ({ type: s.type === 'missile' ? 'missile' : 'assault', tier: s.tier || 1 })).sort((a, b) => b.tier - a.tier);
  // Sandbox omen picker: 'none' | 'random' | a specific NAVAL_OMENS id.
  function _resolveSandboxOmen(sel) {
    const OM = (typeof NAVAL_OMENS !== 'undefined') ? NAVAL_OMENS : window.NAVAL_OMENS;
    if (!OM || !sel || sel === 'none') return null;
    if (sel === 'random') { const ks = Object.keys(OM); return OM[ks[Math.floor(Math.random() * ks.length)]] || null; }
    return OM[sel] || null;
  }

  async function startNavalBattle(attacker, defender, opts) {
    opts = opts || {};
    const oldCanvas = document.getElementById('bcanvas');
    if (!oldCanvas || !oldCanvas.getContext) {
      if (typeof navalQuickBattle === 'function' && typeof applyNavalOutcome === 'function') {
        applyNavalOutcome(attacker, defender, String(opts.zoneId || attacker.locationId), navalQuickBattle(attacker, defender));
      }
      return;
    }

    // ── Enter battle mode ──
    G.phase = 'battle';
    if (window.II && II.audio && II.audio.music) II.audio.music.stop();
    const battleArea = document.getElementById('battlearea');
    II.battle.passage.into();   // (battle-hud.js battlePassage)
    const endBtn = document.getElementById('btn-endturn'); if (endBtn) endBtn.disabled = true;
    document.body.classList.add('battle-fullscreen');
    if (typeof hideArmyBar === 'function') hideArmyBar();

    // ── Size canvas to the stage (no CSS stretch), as battle.js does: the whole
    // battle area — the HUD floats over it (battle-graphics-v2 Phase 7). ──
    const W = Math.max(400, battleArea.clientWidth  || 700);
    const H = Math.max(260, battleArea.clientHeight || 360);
    const canvas = oldCanvas.cloneNode(false);
    canvas.id = 'bcanvas';
    oldCanvas.parentNode.replaceChild(canvas, oldCanvas);
    // W×H stay the logical size; the backing store is device-scaled on a whole-number
    // grid and refitted on viewport change — see fitBattleCanvas.
    let _rs = II.battle.fitCanvas(canvas, W, H, { integerScale: true });
    const ctx = canvas.getContext('2d', { willReadFrequently: false });   // keeps the canvas on the GPU — see battle.js

    const _applyRs = () => ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    _applyRs();

    // Sea terrain — applied equally to both fleets (ram/volley mults); its shoals only drawn (naval-v2.md §20).
    // Accepts the keys deep/coastal/strait; old keys (open/coast) are mapped for safety.
    const _ST = (typeof NAVAL_CONSTANTS !== 'undefined' && NAVAL_CONSTANTS.seaTerrain) ? NAVAL_CONSTANTS.seaTerrain : {};
    let _tk = opts.terrain; if (_tk === 'open') _tk = 'deep'; else if (_tk === 'coast') _tk = 'coastal';
    const terrainKey = _ST[_tk] ? _tk : ((typeof NAVAL_CONSTANTS !== 'undefined' && NAVAL_CONSTANTS.defaultSeaTerrain) || 'deep');
    const terrainDef = _ST[terrainKey] || { label: 'Open Sea', ramMult: 1, volleyMult: 1, render: 'open', desc: '' };
    const renderTerrain = terrainDef.render || 'open';   // the sea scene's art ('open' | 'coast' | 'strait')
    const terrRam = terrainDef.ramMult || 1, terrVolley = terrainDef.volleyMult || 1;
    const seaShoals = NAVAL_SCENE.shoalsFor(terrainKey, H, SEA_PX);
    // The weather (docs/features/battle-weather.md): rolled for the sea zone and the turn (the
    // sandbox picks its own, opts.weather), seen from the deck on; the omen turns it (below).
    // The sea's look is the weather's mood — on a clear sea, a golden or red omen's sky.
    const seaWeatherRolled = opts.weather || (opts.zoneId != null ? II.weather.at(String(opts.zoneId)) : 'clear');
    const _moodOf = (w, omenState) => w === 'clear' && (omenState === 'golden' || omenState === 'red') ? omenState : w;
    // The shared HUD (battle-hud.js) in its naval form: ship rows, the fleet's charge.
    II.battle.hud.open({
      mode: 'naval',
      atk: { name: _sideName(attacker), owner: attacker.faction },
      def: { name: _sideName(defender), owner: defender.faction },
      // The admirals' skills are known later; the chips are refreshed then.
      terrain: { name: terrainDef.label || 'Open Sea', effects: II.battle.hud.seaFx(terrRam, terrVolley), desc: 'No modifier' },
      charge: 'Order the fleet!', chargeIco: 'navis',
      formations: {},
    });

    // ── The sea's geometry: all the water from just under the horizon to the bottom of the
    // screen, the battle's one sea mapped onto it, and the ships' art at the size that makes. ──
    const _rows = NAVAL_SCENE.rows(H), horizon = _rows.horizon;
    // The weather drawn (weather-fx.js), on the sea's depth: made now, so the deck scene and the
    // battle share one sky on one clock.
    const _wfx = II.weatherFx.create({ width: W, height: H, horizonY: horizon, weather: seaWeatherRolled, water: true,
      reducedMotion: II.utils.prefersReducedMotion(), thin: canvas.width * canvas.height > 4500000 });

    // battle-graphics-v2 Phase 6: the battle's light — its time of day, rolled per
    // battle (visual only: Math.random); the sandbox can force it (opts.light).
    const _forcedLight = opts.light || null;
    const seaLight = _forcedLight || II.scene.timeOfDay(Math.random());
    // Draw the sea ONCE so the augury overlays the battle scene (parity with land),
    // not the campaign map — fixes the "two separate moments" before the clash.
    const _sceneSeed = Math.floor(Math.random() * 100000) + 1;   // stable per battle (backdrop cache key)

    // ── Sea auguries (parity with land) — consulted INSIDE the battle scene now;
    // the sandbox can force a specific omen via opts.omen. Mods/atmosphere below. ──
    let omen = null;
    const _playerInvolved = (attacker && attacker.faction === II.utils.playerKey()) || (defender && defender.faction === II.utils.playerKey());
    // As on land: the augurs are consulted (the wheel) or the admiral presses on
    // without (the no-augury card), and the sea waits dimmed under either (omens.css),
    // brightening as it lifts. The battle sandbox forces the omen (opts.omen: 'none' |
    // 'random' | an id); with opts.omenCeremony it still plays the ceremony.
    const _O = window.II && II.omens;
    const _ceremony = !!_O && (opts.omen !== undefined ? !!opts.omenCeremony : _playerInvolved);
    // F6: a people with a rite of its own consults it on the flagship's deck (or ashore
    // before sailing), painted over this sea (omen-camp.js); the scene dips into the battle.
    const _pFleet = opts.side ? (opts.side === 'atk' ? attacker : defender) : (attacker && attacker.faction === II.utils.playerKey()) ? attacker : defender;
    const _eFleet = _pFleet === attacker ? defender : attacker;
    const _admiral = (typeof armyGeneral === 'function' && _pFleet) ? armyGeneral(_pFleet) : null;
    const _opening = (_ceremony && battleArea && II.battleMarch) ? II.battleMarch.open({ area: battleArea, kind: 'sea' }) : null;
    // The omens read in 3D, in the battle's own sea (omen-3d.js), where the battle is seen in 3D.
    const _view = opts.view || (II.battleMode && II.battleMode.seaView && II.battleMode.seaView()) || '2d';
    const _rite3d = _opening && _view === '3d' && II.omen3d && II.omen3d.wantedAtSea() ? II.omen3d.open(_opening, 'sea') : null;
    if (!_rite3d) {                                        // (else nobody sees this one)
      NAVAL_SCENE.draw(ctx, { W: W, H: H, terrain: renderTerrain, mood: _moodOf(seaWeatherRolled), frame: 0, px: SEA_PX, seed: _sceneSeed, rs: _rs, light: seaLight, shoals: seaShoals });
      NAVAL_SCENE.drawLight(ctx, { W: W, H: H, light: seaLight });
    }
    const _seaStage = _opening ? {
      domain: 'sea', rite3d: _rite3d, ahead: _rite3d || _view === '2d' ? II.seaBattle.ahead({ flat: !_rite3d, weather: seaWeatherRolled, attacker, defender, side: _pFleet === attacker ? 'atk' : 'def', sea: renderTerrain, season: window._sandboxSeason || (typeof season === 'function' ? season() : 'Summer') }) : null, canvas: canvas, area: battleArea, gen: _admiral, opening: _opening,
      renderState: { width: W, height: H, horizonY: horizon, weatherFx: _wfx,
        sceneOptions: { seed: _sceneSeed, season: window._sandboxSeason || (typeof season === 'function' ? season() : 'Summer') },
        atmosphereOpts: { light: seaLight } },
      roster: _fleetRoster(_pFleet), enemy: _eFleet && _eFleet.faction,
      // the sea as the scene has it running (omen-camp-sea.js); the fleets beyond the rail are the two that will fight,
      // the biggest of yours the one you stand on
      sea: { terrain: renderTerrain, px: SEA_PX, seed: _sceneSeed, light: seaLight, shoals: seaShoals, rs: () => _rs, mood: _moodOf(seaWeatherRolled),
        fleet: _shipsOf(_pFleet).slice(1), foes: _shipsOf(_eFleet) },
      // (the 2D battle's water, land and ships made while the omens play: the deck holds till they are)
      ready: _view === '2d' ? () => _seaStage.ahead.ready() : null,
      // (its sky for the sign baked as the sign is rolled, before it is shown: no hitch at the landing)
      onRoll: om => {
        if (_rite3d) return;
        const w = II.weather.combine(seaWeatherRolled, om && om.seaState, { sea: true }), m = _moodOf(w, om && om.seaState);
        if (_seaStage.ahead) _seaStage.ahead.turn(w);
        if (m !== _moodOf(seaWeatherRolled)) NAVAL_SCENE.draw(document.createElement('canvas').getContext('2d'), { W: W, H: H, terrain: renderTerrain, mood: m, frame: 0, px: SEA_PX, seed: _sceneSeed, rs: _rs, light: seaLight, shoals: seaShoals });
      },
      // the sign lands on the deck: the weather turns the omen's way there and then
      // and the deck's sky toward the mood the battle will have (its wash: omen-camp.js), if the sign changed it (V4)
      onSign: om => {
        const w = II.weather.combine(seaWeatherRolled, om && om.seaState, { sea: true }), mood = _moodOf(w, om && om.seaState);
        _wfx.turnTo(w, 2500);
        if (mood !== _moodOf(seaWeatherRolled)) { _seaStage.renderState.atmosphereOpts.sky = mood; _seaStage.sea.to = mood; }
      },
    } : null;
    // Without the deck (a people with no rite of its own) the wheel or the no-augury card plays over
    // the sea: the sea repainted each frame meanwhile, its swell running and its weather falling.
    let _seaRaf = 0;
    if (_ceremony && !_seaStage) {
      let _f = 0;
      const _seaLoop = now => {
        _applyRs();
        NAVAL_SCENE.draw(ctx, { W: W, H: H, terrain: renderTerrain, mood: _moodOf(seaWeatherRolled), frame: _f++, px: SEA_PX, seed: _sceneSeed, rs: _rs, light: seaLight, shoals: seaShoals });
        NAVAL_SCENE.drawLight(ctx, { W: W, H: H, light: seaLight });
        _wfx.tick(now);
        _wfx.drawAll(ctx);
        _seaRaf = requestAnimationFrame(_seaLoop);
      };
      _seaRaf = requestAnimationFrame(_seaLoop);
    }
    try {
      if (_ceremony && battleArea) battleArea.classList.add('battle-augury');
      if (_rite3d) _rite3d.cover(_seaStage);
      else if (_seaStage) II.omenCamp.prepare(_seaStage);   // the deck covers the sea: no dim
      if (opts.omen !== undefined && !_ceremony) omen = _resolveSandboxOmen(opts.omen);
      else if (opts.omen !== undefined) {
        if (!opts.omen || opts.omen === 'none') await _O.showNoAuguryModal(_admiral, { domain: 'sea', stage: _seaStage });
        else omen = await _O.showWheel({ domain: 'sea', stage: _seaStage, forced: opts.omen === 'random' ? null : opts.omen });
      } else if (_ceremony) {
        if (Math.random() < _O.wheelChance()) omen = await _O.showWheel({ domain: 'sea', stage: _seaStage });
        else await _O.showNoAuguryModal(_admiral, { domain: 'sea', stage: _seaStage });
      }
    } catch (_) { omen = null; }
    if (_seaRaf) cancelAnimationFrame(_seaRaf);   // the battle's own loop draws from here
    if (battleArea) battleArea.classList.remove('battle-augury');
    // The deck scene dipped into the haze: the sea comes back up through it.
    let _veil = (_opening && _opening.camped && _opening.veilColor && !_opening.skipped) ? { color: _opening.veilColor, at: 0 } : null;
    if (_opening && !_rite3d) II.battleMarch.end(_opening);   // (the rite in 3D is still to be seen: it ends the opening at its cut)
    const omenOneShot = (omen && omen.oneShot) || {};   // rallyFirstClick / extraVolley
    // The omen's sea state turns the weather (battle-weather.md §5); the fight is under that: the
    // sea terrain's ram and missile with the weather's on top (a Weather Eye admiral's side
    // ignores what they take away), its name on the HUD's line.
    const _omenSea = omen && omen.seaState;
    const seaWeather = II.weather.combine(seaWeatherRolled, _omenSea, { sea: true });
    if (!opts.weather && opts.zoneId != null) II.weather.keep(String(opts.zoneId), seaWeather);   // kept over the zone for the rest of the turn (campaign-weather.md §4)
    const seaMood = _moodOf(seaWeather, _omenSea);
    _wfx.turnTo(seaWeather, 2500);   // if the deck's sign didn't turn it already
    // The omen's sea state sets the light (NAVAL_SEA_LIGHTS), as weather omens do on
    // land; it comes in over the rolled light as the augury lifts.
    const battleLight = _forcedLight || (_omenSea && window.NAVAL_SEA_LIGHTS && NAVAL_SEA_LIGHTS[_omenSea]) || seaLight;

    // (what the battle says, on the shared HUD's log)
    function navalLog(msg, color) { II.battle.hud.log(msg, color); }
    if (omen) {
      const _osev = omen.severity === 'good' ? '#86d98a' : omen.severity === 'bad' ? '#e08a6a' : '#c9a0e0';
      navalLog(II.flavour.tCap('augury') + ' — ' + omen.label + ': ' + (typeof omenMechanicalSummary === 'function' ? omenMechanicalSummary(omen) : ''), _osev);
    }
    // Show the augury in the player sidebar OMEN section (parity with land battles).
    if (omen && typeof renderBattleOmenHud === 'function') renderBattleOmenHud(omen);
    else if (typeof clearBattleOmenHud === 'function') clearBattleOmenHud();

    // Atmosphere audio: the open sea (one of two takes, a battle each) from now to the end; rain & thunder if it's stormy.
    II.audio.bed('seaWaves', 1 + Math.floor(Math.random() * 2));
    const _storm = () => { if (seaMood === 'storm' && typeof SFX !== 'undefined' && SFX.playRainThunderAmbience) SFX.playRainThunderAmbience(); };
    if (_rite3d) _rite3d.onCut = _storm; else _storm();

    // What the battle came to, whichever view fought it: onto the fleets, then the card. why: what took the ships (battle-sea.js).
    const settle = (res, why) => {
      const win = res.win, T = res.tally, mine = _pFleet === attacker ? 'atk' : 'def';
      if (typeof applyNavalOutcome === 'function') applyNavalOutcome(attacker, defender, String(opts.zoneId || ''), res);
      if (typeof opts.onResult === 'function') opts.onResult(res);   // a defence at sea waits on it (live-defence-sea.js)
      // The battle done, its sound ends with it (the weather stays until Continue): the user, 2026-12-14, heard the sea
      // playing on under the result card as sound left on.
      II.audio.stopBed('seaDeckFight');
      II.audio.stopBed('seaWaves');
      if (_playerInvolved) {
        if ((mine === 'atk') === win) { navalLog('Victory at sea!', '#f0c040'); SFX.armyCheer(); }   // the card sounds the result
        else navalLog('Our fleet is broken.', '#cc5544');
      }
      _showNavalResult({
        playerIsAttacker: mine === 'atk', win,
        aName: _sideName(attacker), dName: _sideName(defender),
        aOwner: attacker.faction, dOwner: defender.faction,
        atk: T.atk, def: T.def, morAtk: res.attackerMoraleEnd, morDef: res.defenderMoraleEnd, why,
        terrainLabel: terrainDef.label || 'Open Sea',
        omenLabel: omen ? omen.label : '',
        onExit: opts.onExit, onAgain: opts.onAgain,
      });
    };

    // ── Every ship a unit: battle-sea.js fights it from here, in 3D or in 2D (docs/features/naval-v3.md). ──
    const view = _view;
    if (II.seaBattle && II.seaBattle.run) {
      if (typeof battleVersion === 'number') battleVersion++;
      const side = _pFleet === attacker ? 'atk' : 'def', seat = side === 'atk' ? 'a' : 'd';
      const ran = II.seaBattle.run({ flat: view === '2d', seed: _seaStage && _seaStage.ahead ? _seaStage.ahead.seed : null, attacker, defender, area: battleArea, side, terrain: terrainKey, sea: renderTerrain, weather: seaWeather, light: battleLight, season: window._sandboxSeason || (typeof season === 'function' ? season() : 'Summer'),
        wind: opts.wind, omen, omenText: omen && typeof omenMechanicalSummary === 'function' ? omenMechanicalSummary(omen) : '', level: opts.level || G.difficulty,
        names: { atk: _sideName(attacker), def: _sideName(defender) }, veil: _veil ? _veil.color : null, rite: _rite3d,
        seaFx: II.battle.hud.seaFx(terrRam * II.weather.seaMods(seaWeather, terrainKey).ramMult, terrVolley * II.weather.seaMods(seaWeather, terrainKey).volleyMult, { [seat]: { weatherEye: false } }, seat),
        onLeave: opts.onExit ? () => { II.audio.stopBed('seaWaves'); opts.onExit(); } : null, onOver: settle });
      if (ran) return;
      if (_rite3d) { _rite3d.drop(); II.battleMarch.end(_opening); }
    }

    // (no view could be made: decided at once, its card as the battle's)
    settle(navalQuickBattle(attacker, defender, { terrain: terrainKey, weather: seaWeather }));
  }

  // ── Naval result card: the land battle's card (battle-hud.js), in naval rows ──
  function _showNavalResult(d) {
    II.battle.hud.end();
    _resultCard(d);
  }
  // Auto-resolved at sea (the order card's Auto-resolve, a defence's: naval-v2.md §22): the same card, over the map; Continue → done.
  function autoResult(attacker, defender, res, zoneId, done) {
    const ST = (typeof NAVAL_CONSTANTS !== 'undefined' && NAVAL_CONSTANTS.seaTerrain) || {}, tk = II.armies.seaTerrainOf(zoneId);
    _resultCard({
      playerIsAttacker: attacker.faction === II.utils.playerKey(), win: res.win,
      aName: _sideName(attacker), dName: _sideName(defender), aOwner: attacker.faction, dOwner: defender.faction,
      atk: res.tally.atk, def: res.tally.def, morAtk: res.attackerMoraleEnd, morDef: res.defenderMoraleEnd,
      terrainLabel: (ST[tk] && ST[tk].label) || 'Open Sea', context: 'Auto-resolved', noMorale: true,   // (as land's auto-resolved card)
      onExit: () => { if (typeof refresh === 'function') refresh(); if (done) done(); },
    });
  }
  // (what sent a ship down, where the battle kept count: battle-sea.js)
  const WHY = { ram: 'Sunk by rams', bow: 'Sunk bow to bow', fire: 'Sunk by fire' };
  function _resultCard(d) {
    const playerWon = d.playerIsAttacker === !!d.win;
    const mine = d.playerIsAttacker ? d.atk : d.def, myLost = mine.sunk + mine.taken;
    const honor = !playerWon ? 'Costly Defeat' : myLost === 0 ? 'Decisive Victory' : myLost < mine.n0 * 0.5 ? 'Hard-Won Victory' : 'Pyrrhic Victory';
    const side = atk => {
      const mor = Math.round(atk ? d.morAtk : d.morDef), T = atk ? d.atk : d.def;
      return {
        name: atk ? d.aName : d.dName,
        owner: atk ? d.aOwner : d.dOwner,
        rows: [
          ...(d.why ? Object.keys(WHY).filter(k => (d.why.atk[k] || 0) + (d.why.def[k] || 0) > 0).map(k => [WHY[k], d.why[atk ? 'atk' : 'def'][k] || 0]) : [['Sunk', T.sunk]]),
          ['Taken', T.taken],
          ['Fled', T.fled],
          ['Afloat', T.afloat],
        ].concat(d.noMorale ? [] : [['Final morale', mor, mor > 50 ? 'good' : mor > 25 ? 'warn' : 'bad']]),
      };
    };
    II.battle.hud.result({
      won: playerWon,
      subtitle: (d.terrainLabel || 'Open Sea') + (d.omenLabel ? ' · ' + d.omenLabel : ''),
      honor,
      context: d.context || '',
      sides: [side(d.playerIsAttacker), side(!d.playerIsAttacker)],
      // (a custom battle's, battle-sandbox.js: the same battle again, or its setup)
      continueLabel: d.onAgain ? 'Fight again' : null,
      other: d.onAgain ? { label: 'Change setup', go: () => leave(d.onExit) } : null,
      onContinue: () => leave(d.onAgain || d.onExit),
    });
    function leave(then) {
      if (II.seaBattle && II.seaBattle.stop) II.seaBattle.stop();
      if (typeof battleVersion === 'number') battleVersion++;
      // Stop the naval/storm ambiences when leaving the battle.
      if (typeof SFX !== 'undefined') {
        if (SFX.stopRainThunderAmbience) SFX.stopRainThunderAmbience();
        II.audio.stopBed('seaWaves');
        SFX.stopArmyCheer();   // the sandbox's way out skips returnToCampaign, which stops it
      }
      if (typeof then === 'function') then();
      else if (typeof returnToCampaign === 'function') returnToCampaign();
    }
  }

  window.startNavalBattle = startNavalBattle;
  window.II = window.II || {};
  II.naval = Object.assign(II.naval || {}, { start: startNavalBattle, autoResult });
})();

;
