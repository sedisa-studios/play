// cutscene-yield.js — Cutscenes v2: a great power falls by your hand, its last king yields.
// Ported from docs/mockups/cutscenes-v2/mock-yield.js (the mock-up, kept as the record); played by js/cutscene.js,
// which loads this file on first need. Edit here from now on.
(function () {
  'use strict';
  const Q = II.cutsceneKit, { canvas, px, rng, shade, ease, INK } = Q;
  const SW = 1000, SH = 562, PXM = 13, PDM = 8;
  const TL = { open0: 150, open: 1300, walk: 650, cut1: 3000, stop: 3550, kneel: 3600, accept: 5450, cut2: 6000,
    lift: 6250, tilt: 6550, lower: 7050, gone: 7400, raise: 6750, raised: 7850, sword: 7900, cheer: 8050, end: 10200, close: 10300, loop: 11500 };
  const SHOT_W = { 1: 330, 2: 241, 3: 1000 };
  const V = 1.25, DP = 6;                                        // the procession's pace (m a second); the gate passage's depth (m)

  // ── colour and noise ───────────────────────────────────────────────────────────────────────────────────────
  const rgbOf = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const hexOf = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mixc = (a, b, u) => { const A = typeof a === 'string' ? rgbOf(a) : a, B = typeof b === 'string' ? rgbOf(b) : b; return hexOf(A.map((v, i) => v + (B[i] - v) * u)); };
  const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const fillOf = fid => { const f = (FACTION_DATA[fid] && FACTION_DATA[fid].fill) || 'rgba(140,40,30,1)', m = f.match(/[\d.]+/g).map(Number); return hexOf(m.slice(0, 3)); };
  const cultureOf = fid => (FACTION_DATA[fid] && FACTION_DATA[fid].culture) || 'greek';
  const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  // ── whose city, the king and his regalia, the words ────────────────────────────────────────────────────────────
  function townOf(fid) {
    const Nd = typeof NODES !== 'undefined' ? NODES : [], seat = factionCapitalRegion(fid), own = seat && Nd.find(n => n.id === seat.id);
    return own || seat || Nd.find(n => n.owner === fid && n.capital) || Nd.find(n => n.owner === fid) || null;
  }
  /** A power's name in a sentence: the Arverni, the Seleucid Empire, Pergamon (its kingdom's name without "Kingdom of"). */
  const nameOf = (fid, first) => {
    const n = fid === 'gaul' ? 'the Arverni' : fid === 'seleucid' ? 'the Seleucid Empire' : ((FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid).replace(/^Kingdom of /, '');
    return first ? n[0].toUpperCase() + n.slice(1) : n;
  };
  const many = fid => fid === 'gaul';
  /** The fallen king by people (else by culture): his title, what he wears and carries, what he lays down. */
  function royalOf(fid) {
    const cult = cultureOf(fid);
    if (fid === 'rome') return { kind: 'rome', who: 'The consul of Rome', what: 'lowers his fasces and lays the eagle', king: { kind: 'toga', skin: '#c8946a', hair: '#a8a49c', cloth: '#ece4d0', border: '#7a3270' } };
    if (fid === 'carthage' || cult === 'punic') return { kind: 'carthage', who: 'The suffete of ' + nameOf(fid), what: 'lays his sceptre and his diadem', king: { kind: 'elder', skin: '#b07a52', hair: '#1e1612', cloth: '#7a3a6a', cloak: '#d6a445', beard: '#1e1612', hat: ['diadem', '#e8c048'] }, crown: ['diadem', '#e8c048'], hand: 'sceptre' };
    if (fid === 'egypt' || cult === 'egyptian') return { kind: 'egypt', who: 'Pharaoh', what: 'lays the double crown, the crook and the flail', king: { kind: 'kilt', skin: '#a8704a', hair: '#141010', cloth: '#f6f2e8', collar: ['#3a6aa4', '#d6a445'], hat: ['pschent'] }, crown: ['pschent'], hand: 'crookflail' };
    if (fid === 'parthia') return { kind: 'parthia', who: 'The King of Kings', what: 'lays his tiara and his bow', king: { kind: 'man', skin: '#b88358', hair: '#1e1612', cloth: '#7a2a5a', cloak: '#a8302a', legs: '#3a2a5a', beard: '#1e1612', hat: ['tiara', '#d8c8a0', '#e0b040'] }, crown: ['tiara', '#d8c8a0', '#e0b040'], hand: 'bow' };
    if (fid === 'armenia') return { kind: 'armenia', who: 'The king of Armenia', what: 'lays his tiara and his sword', king: { kind: 'man', skin: '#b88358', hair: '#1e1612', cloth: '#5a2a5a', cloak: '#a8302a', legs: '#3a2a3a', beard: '#1e1612' }, crown: ['armtiara'], hand: 'sword' };
    if (fid === 'gaul' || fid === 'galatia' || cult === 'celtic') return { kind: 'celt', who: fid === 'gaul' ? 'The king of the Arverni' : 'The king of ' + nameOf(fid), what: 'lays his torc, his sword and his shield',
      king: { kind: 'chief', skin: '#e0b090', hair: '#d8b868', cloth: fid === 'gaul' ? '#a8402c' : '#3a6a3a', cloak: fid === 'gaul' ? '#4a6a3a' : '#7a5a2a', checks: '#c89038', legs: '#6a5a40', long: true, torc: true, beard: '#c8a050' } };
    return { kind: 'hellen', who: fid === 'seleucid' ? 'The Seleucid king' : 'The king of ' + nameOf(fid), what: 'lays his diadem and his sword',
      king: { kind: 'man', skin: '#c8946a', hair: '#4a3424', cloth: '#ece6d6', cloak: '#7a3270', hat: ['diadem', '#f4f0e4'] }, crown: ['diadem', '#f4f0e4'], hand: 'sword' };
  }
  function words(you, fallen, town) {
    const R = royalOf(fallen), T = nameOf(fallen, true);
    return { title: T + (many(fallen) ? ' Fall' : ' Falls'), latin: you === 'rome' ? 'Deditio' : '',
      s1: 'At dusk the gates of ' + town + ' open.', s2: R.who + ' ' + R.what + ' at your feet.', s3: T + (many(fallen) ? ' are' : ' is') + ' no more.' };
  }

  // ── the way out: through the passage, straight across the plain, then round a bend to the right where the general
  //    waits (m: x across, 0 the gate; d deep, 0 the wall's face, − toward us) ───────────────────────────────────────
  const ROAD = { L1: 28, R: 3.2, th: 68 * Math.PI / 180 };
  const S_GEN = ROAD.L1 + ROAD.R * ROAD.th + 7.6, S_STOP = S_GEN - 1.9;   // (the whole party on the slant)
  function road(s) {
    const { L1, R, th } = ROAD;
    if (s <= L1) return { x: 0, d: -s, ux: 0, ud: -1 };
    const a = Math.min(th, (s - L1) / R);
    let x = R - R * Math.cos(a), d = -L1 - R * Math.sin(a);
    const ux = Math.sin(a), ud = -Math.cos(a);
    if ((s - L1) / R > th) { const l = s - L1 - R * th; x += ux * l; d += ud * l; }
    return { x, d, ux, ud };
  }
  /** A place on the way, `across` m off its middle (+ toward the wall's side, i.e. the right of the straight). */
  const onRoad = (s, across) => { const r = road(s); return { x: r.x - r.ud * (across || 0), d: r.d + r.ux * (across || 0) }; };
  /** How far a ground point lies from the way's middle, and on which side (+ the right of the straight, the bend's inside). */
  function offRoad(x, d) {
    const { L1, R, th } = ROAD, E = [R - R * Math.cos(th), -L1 - R * Math.sin(th)], u2 = [Math.sin(th), -Math.cos(th)];
    let best = Math.hypot(x, d - Math.max(-L1, Math.min(DP, d))), side = x >= 0 ? 1 : -1;
    const vx = x - R, vd = d + L1, rr = Math.hypot(vx, vd), a = Math.atan2(-vd, -vx);
    if (a >= 0 && a <= th && Math.abs(rr - R) < best) { best = Math.abs(rr - R); side = rr < R ? 1 : -1; }
    const t = Math.max(0, (x - E[0]) * u2[0] + (d - E[1]) * u2[1]), qx = x - E[0] - t * u2[0], qd = d - E[1] - t * u2[1], q = Math.hypot(qx, qd);
    if (q < best) { best = q; side = (qx * Math.cos(th) + qd * Math.sin(th)) >= 0 ? 1 : -1; }
    return { dist: best, side };
  }

  // ── the two set-ups: the gate close (the storm's town at its own size) and the plain (the town at half size) ─────
  function townCam(fallen, node, land, W, H) {
    const cam = II.siegeScene.build({ width: W, height: H, town: II.siegeScene.townOf(fallen), flag: fallen, lvl: 2, seed: 11 + [...fallen].reduce((a, c) => (a * 7 + c.charCodeAt(0)) % 97, 0), land,
      atmo: { season: 'Summer', weather: 'clear', light: 'dusk' }, works: 'none', stage: 'before' }, 'one');
    cam.gateOpen = true;
    return cam;
  }
  function viewGate(cam) {                                       // the town 1000 × 440, its wall's foot 424 down; the field before it one scale and a little
    const OY = 125, ZF = 100;
    return { kind: 'gate', cam, N: 1, OY, HZ: OY + cam.HZ, WY: OY + cam.WY,
      P(x, d, h) {
        if (d >= 0) { const p = cam.proj(x, d); return { X: p.X, Y: p.Y + OY - (h || 0) * PXM * p.s, s: p.s }; }
        const s = ZF / (ZF + d); return { X: SW / 2 + x * PXM * s, Y: cam.WY + OY + PDM * ZF * (s - 1) - (h || 0) * PXM * s, s };
      },
      dOfY(Y) { const s = 1 + (Y - cam.WY - OY) / (PDM * ZF); return ZF / s - ZF; } };
  }
  function viewPlain(cam) {                                      // the town built 2000 × 600 and halved; the plain before it a lens of its own, its horizon the town's
    const OY = 333 - cam.WY / 2, HZ = cam.HZ / 2 + OY, WY = cam.WY / 2 + OY, E = (cam.WY - cam.HZ) / PXM, F = 480, zW = F / (PXM / 2);
    return { kind: 'plain', cam, N: 2, OY, HZ, WY, E, F, zW,
      P(x, d, h) {
        if (d >= 0) { const p = cam.proj(x, d); return { X: p.X / 2, Y: p.Y / 2 + OY - (h || 0) * PXM * p.s / 2, s: p.s / 2 }; }
        const z = zW + d, sc = F / z; return { X: SW / 2 + x * sc, Y: HZ + E * sc - (h || 0) * sc, s: sc / PXM };
      },
      dOfY(Y) { const sc = (Y - HZ) / E; return F / sc - zW; } };
  }

  // ── the signs on the standards: little gold maps ─────────────────────────────────────────────────────────────
  const GLYPH = {
    eagle: ['X.....X', 'XX.X.XX', '.XXXXX.', '...X...', '..X.X..'], tanit: ['..X..', '.X.X.', '..X..', 'XXXXX', '..X..', '.XXX.', 'XXXXX'],
    boar: ['.X.XXX..', 'XXXXXXXX', 'XXXXXXX.', '.XXXXXX.', '.X.X.X..'], sun16: ['X..X..X', '.X.X.X.', '..XXX..', 'XXXXXXX', '..XXX..', '.X.X.X.', 'X..X..X'],
    star8: ['...X...', '.X.X.X.', '..XXX..', 'XXX.XXX', '..XXX..', '.X.X.X.', '...X...'], crescent: ['...X...', '..XXX..', '...X...', 'X.....X', 'X.....X', '.X...X.', '..XXX..'],
    anchor: ['..X..', '.XXX.', '..X..', '..X..', 'X.X.X', 'X.X.X', '.XXX.'], wreath: ['..XXX..', '.X...X.', 'X.....X', 'X.....X', 'X.....X', '.X...X.', '..X.X..'],
    star6: ['..X..', 'X.X.X', '.XXX.', 'X.X.X', '..X..'], spqr: ['XXX.XXX.XXX.XXX', 'X...X.X.X.X.X.X', 'XXX.XXX.X.X.XX.', '..X.X...XXX.X.X', 'XXX.X.....X.X.X'],
    ankh: ['..X..', '.X.X.', '..X..', 'XXXXX', '..X..', '..X..', '..X..'],
    dot: ['X'], disc: ['.X.', 'XXX', '.X.'],
  };
  const SIGN = { rome: 'spqr', carthage: 'tanit', gaul: 'boar', galatia: 'boar', egypt: 'eagle', macedon: 'sun16', epirus: 'eagle', parthia: 'star8',
    pontic: 'crescent', bithynia: 'star6', attalid: 'wreath', cappadocia: 'wreath', seleucid: 'anchor', armenia: 'star8' };
  const signOf = fid => SIGN[fid] || ({ celtic: 'boar', punic: 'tanit', eastern: 'star8', italic: 'eagle', egyptian: 'ankh' })[cultureOf(fid)] || 'star6';
  function glyph(g, name, x, y, col, colD, wave) {
    const G = GLYPH[name] || GLYPH.star6;
    G.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === 'X') px(g, x + c, y + r + (wave ? wave(c) : 0), 1, 1, r === G.length - 1 && colD ? colD : col); });
  }
  const GOLD = '#e0b040', GOLDL = '#f6d870', GOLDD = '#a87a24', STEEL = '#d8dcd8', STEELD = '#8a9090';

  // ── a standard on its pole: the cloth flying in the wind (or limp as it is lowered or raised), its sign, its finial ──
  /** base: the pole's foot; m: px a metre; L: its length (m); ang: its lean (rad, + its top to the right); fill 0–1:
   *  the wind in the cloth. Rome's vexillum hangs from its crossbar under the eagle. → its top. */
  function standard(g, fid, base, m, L, ang, fill, t, seed, cm) {
    cm = cm || 1;                                                    // the cloth's size against a common standard's (2.4 × 1.6 m)
    const len = Math.round(L * m), sx = Math.sin(ang), sy = -Math.cos(ang), top = [base[0] + sx * len, base[1] + sy * len], col = fillOf(fid), colD = shade(col, 0.7), colL = shade(col, 1.2);
    const pw = m >= 10 ? 2 : 1;
    for (let i = 0; i <= len; i++) px(g, Math.round(base[0] + sx * i), Math.round(base[1] + sy * i), pw, 1, i > len - 2 ? GOLDD : '#4a3018');
    const T = [Math.round(top[0]), Math.round(top[1])], big = m * cm >= 10;
    if (fid === 'rome') {                                             // the vexillum on its crossbar under the eagle, swaying
      const w = Math.round(1.4 * m * cm), h = Math.round(1.55 * m * cm), cb = [T[0], T[1] + Math.round(0.5 * m)];
      px(g, cb[0] - Math.round(w / 2) - 1, cb[1], w + 3, 1, '#6a4424'); px(g, cb[0] - Math.round(w / 2) - 2, cb[1] - 1, 2, 2, GOLD); px(g, cb[0] + Math.round(w / 2) + 1, cb[1] - 1, 2, 2, GOLD);
      for (let r = 0; r < h; r++) {
        const sw = Math.round(fill * (0.25 * m + Math.sin(t / 380 + seed) * 0.12 * m) * r / h), x0 = cb[0] - Math.round(w / 2) - sw;
        for (let c = 0; c < w; c++) { const rip = Math.sin(t / 210 - c * 0.5 + r * 0.15 + seed) * fill; px(g, x0 + c, cb[1] + 1 + r, 1, 1, c === 0 ? colL : rip > 0.55 ? colL : rip < -0.55 ? colD : col); }
        if (big && r >= Math.round(h * 0.3) && r < Math.round(h * 0.3) + 5) { const row = GLYPH.spqr[r - Math.round(h * 0.3)]; for (let c = 0; c < row.length && c < w - 2; c++) if (row[c] === 'X') px(g, x0 + Math.max(1, Math.round((w - 15) / 2)) + c, cb[1] + 1 + r, 1, 1, GOLD); }
        if (!big && r === Math.round(h * 0.45)) px(g, x0 + Math.round(w / 2) - 1, cb[1] + 1 + r, 2, 2, GOLD);
        if (r === h - 1) for (let c = 0; c < w; c += 2) px(g, x0 + c, cb[1] + 2 + r, 1, big ? 2 : 1, GOLD);
      }
      if (big) { px(g, T[0] - 4, T[1] - 2, 1, 4, GOLD); px(g, T[0] + 5, T[1] - 2, 1, 4, GOLD); px(g, T[0] - 3, T[1], 9, 2, GOLD); px(g, T[0] - 1, T[1] - 1, 4, 1, GOLDL); px(g, T[0] - 3, T[1] - 3, 1, 2, GOLD); px(g, T[0] + 6, T[1] - 3, 1, 2, GOLD); px(g, T[0], T[1] + 2, 3, 2, GOLDD); }
      else { px(g, T[0] - 2, T[1] - 1, 5, 1, GOLD); px(g, T[0] - 2, T[1] - 2, 1, 1, GOLD); px(g, T[0] + 2, T[1] - 2, 1, 1, GOLD); px(g, T[0], T[1], 1, 1, GOLDL); }
      return T;
    }
    const fin = { carthage: 'tanit', gaul: 'boar', galatia: 'boar', egypt: 'eagle', macedon: 'sun16', parthia: 'star8', pontic: 'crescent' }[fid];
    if (big && fin) glyph(g, fin, T[0] - Math.floor(GLYPH[fin][0].length / 2) + 1, T[1] - GLYPH[fin].length, fin === 'boar' ? '#c8963c' : GOLD, GOLDD);
    else { px(g, T[0], T[1] - Math.max(2, Math.round(m * 0.3)), pw, Math.max(2, Math.round(m * 0.3)), GOLD); }
    // the cloth hoisted on the pole's top, flying left in the wind, or hanging limp down it as the pole leans
    const W = Math.max(3, Math.round(2.4 * m * cm * (0.3 + 0.7 * fill))), H = Math.max(3, Math.round(1.6 * m * cm)), hang = Math.round((1 - fill) * 1.1 * m * cm);
    const hx = T[0] - 1, hy = T[1] + 1, amp = Math.max(1, 0.24 * m);
    for (let c = 0; c < W; c++) {
      const u = (c + 1) / W, wave = Math.round(Math.sin(t / 230 - c * 0.42 * 13 / m + seed) * u * amp * fill), droop = Math.round(u * u * (1 - fill) * 2.2 * m + u * fill * 0.15 * m);
      const lit = Math.cos(t / 230 - c * 0.42 * 13 / m + seed) > 0.5 && fill > 0.5, hh = H + Math.round(hang * u);
      for (let r = 0; r < hh; r++) { const edge = r === 0 || r === hh - 1 || c === W - 1; px(g, hx - c, hy + r + wave + droop, 1, 1, edge && big ? GOLD : lit ? colL : (c + r) % 7 === 0 ? colD : col); }
    }
    if (fill > 0.55) {
      const sg = big ? signOf(fid) : 'disc', G = GLYPH[sg], gx = hx - Math.round(W * 0.55) - Math.floor(G[0].length / 2), gy = hy + Math.round(H / 2) - Math.floor(G.length / 2);
      glyph(g, sg, gx, gy, GOLD, null, c => { const cc = hx - (gx + c), u = (cc + 1) / W; return Math.round(Math.sin(t / 230 - cc * 0.42 * 13 / m + seed) * u * amp * fill) + Math.round(u * fill * 0.15 * m); });
    }
    return T;
  }

  // ── your army as the battle dresses it, drawn at any height: its helmet and crest, armour, shield and arm by people ──
  const KIT = {
    rome: { head: 'tufts', shield: 'scutum', arm: 'pilum', body: 'mail', legs: 'skin' }, carthage: { head: 'crest', shield: 'round', arm: 'spear', body: 'bronze', legs: 'skin' },
    gaul: { head: 'cone', shield: 'oval', arm: 'spear', body: 'tunic', legs: 'trousers', hair: true }, egypt: { head: 'cloth', shield: 'round', arm: 'spear', body: 'linen', legs: 'skin' },
    macedon: { head: 'plume', shield: 'small', arm: 'sarissa', body: 'linen', legs: 'skin' }, parthia: { head: 'spike', shield: 'small', arm: 'spear', body: 'scale', legs: 'trousers', long: true },
    pontic: { head: 'plume', shield: 'round', arm: 'spear', body: 'linen', legs: 'skin' },
  };
  const _tr = new Map();
  /** A man of your army h px tall (feet to helmet), facing ±1, standing or cheering (pose 'up'); kind heavy, light or
   *  arc; std: he carries his block's standard. Lit from the right. → { cv, ox, oy } (his feet). */
  function trooper(fid, kind, H, pose, face, std) {
    const h = Math.max(6, Math.round(H)), key = fid + kind + h + pose + face + (std ? 's' : '');
    if (_tr.has(key)) return _tr.get(key);
    const K = KIT[fid] || KIT.rome, p = UnitSprites.mergeFaction(fid).pal, W = Math.ceil(h * 2.4) + 12, Ht = Math.ceil(h * (K.arm === 'sarissa' ? 3.6 : 2.6)) + 8;
    const cv = canvas(W, Ht), g = cv.getContext('2d'), ox = Math.floor(W / 2), oy = Ht - 2;
    const at = (dx, dy, w, hh, c) => { if (w > 0 && hh > 0) px(g, face > 0 ? ox + dx : ox - dx - w + 1, oy + dy, w, hh, c); };
    const skin = p.skin || '#d8a878', helm = p.helm, crest = p.crestColor || p.accent, arm = kind === 'heavy' ? p.armor : p.tunic, tun = p.tunic, sh = p.shield, acc = p.accent;
    const small = h < 12, up = pose === 'up';
    const hd = Math.max(2, Math.round(h * 0.23)), tor = Math.max(2, Math.round(h * 0.28)), sk = Math.max(1, Math.round(h * (K.long && kind === 'heavy' ? 0.2 : 0.13)));
    const yH = -h, yT = yH + hd, yS = yT + tor, yL = yS + sk, lgH = -yL;
    const tw = Math.max(2, Math.round(h * 0.36)), tx = -Math.floor(tw / 2), hw = Math.max(2, Math.round(h * 0.26)), hx = tx + Math.round((tw - hw) / 2) + (h >= 14 ? 1 : 0), bx = tx - (small ? 0 : 1);
    // the weapon at his back hand (or his block's standard): upright, lifted and leaning forward when he cheers
    if (std) {
      const L = Math.round(h * 1.9), base = -Math.round(h * 0.15) - (up ? Math.round(h * 0.2) : 0), top = base - L, cw = Math.max(2, Math.round(h * 0.5)), chh = Math.max(2, Math.round(h * 0.34)), c = fillOf(fid);
      at(bx, top, 1, L, '#4a3018'); at(bx - cw, top + 1, cw, chh, c); at(bx - cw, top + 1, cw, 1, shade(c, 1.2)); if (h >= 12) { at(bx - cw, top + 1 + chh, cw, 1, GOLD); at(bx - Math.round(cw / 2) - 1, top + Math.round(chh / 2), 2, 2, GOLD); }
      at(bx, top - 1, 1, 1, GOLD);
    } else if (kind !== 'arc') {
      const L = Math.round(h * (K.arm === 'sarissa' && kind === 'heavy' ? 3.2 : kind === 'light' ? 1.15 : 1.45)), lift = up ? Math.round(h * 0.4) : 0, base = -Math.round(h * 0.18) - lift, top = base - L, lean = up ? Math.round(L * (K.arm === 'sarissa' ? 0.12 : 0.24)) : 0;
      const tip = Math.max(1, Math.round(L * (K.arm === 'pilum' && kind === 'heavy' ? 0.3 : 0.07)));
      for (let y = top; y <= base; y++) at(bx + Math.round(lean * (base - y) / L), y, 1, 1, y - top < tip ? '#d8dcd4' : '#5a3e24');
      if (kind === 'light') for (let y = top + 2; y <= base - 1; y++) at(bx - 1 + Math.round(lean * (base - y) / L), y, 1, 1, y - top < 3 ? '#d8dcd4' : '#6a4a2c');
    }
    // the legs, bare or trousered, the feet dark; the skirt (or the long mail coat); the body and its armour; the belt
    const lc = K.legs === 'trousers' ? (p.leather || '#5a3a20') : skin;
    if (h >= 9) { const lw = Math.max(1, Math.round(h * 0.09)), l1 = tx + (h >= 16 ? 1 : 0), l2 = tx + tw - lw - (h >= 16 ? 1 : 0), fh = Math.max(1, Math.round(h * 0.07));
      at(l1, yL, lw, lgH, shade(lc, 0.8)); at(l2, yL, lw, lgH, lc); at(l1, -fh, lw + 1, fh, '#2a1c12'); at(l2, -fh, lw + 1, fh, '#3a2618'); }
    else at(tx, yL, tw, lgH, shade(lc, 0.85));
    const skc = kind === 'heavy' && K.long ? arm : tun;
    at(tx, yS, tw, sk, skc); if (h >= 12) at(tx, yS + sk - 1, tw, 1, shade(skc, 0.75));
    at(tx, yT, tw, tor, arm);
    if (!small && kind === 'heavy') {
      if (K.body === 'mail') for (let y = yT; y < yS; y++) for (let x = 0; x < tw; x++) if ((x + y) % 2) at(tx + x, y, 1, 1, shade(arm, 0.82));
      if (K.body === 'scale') for (let y = yT + 1; y < yS + (K.long ? sk : 0); y += 2) at(tx, y, tw, 1, shade(arm, 0.8));
      if (K.body === 'linen' || K.body === 'bronze') { at(tx, yT, tw, 1, shade(arm, 1.12)); at(tx, yS - 1, tw, 1, K.body === 'bronze' ? shade(arm, 0.8) : acc); }
    }
    if (!small) at(tx, yS - 1, tw, 1, kind === 'heavy' && K.body !== 'linen' ? (p.leather || '#5a3a20') : shade(tun, 0.7));
    // the head: the face forward, the helmet over it by people
    at(hx, yH, hw, hd, skin); if (h >= 13) at(hx + hw - 2, yH + Math.round(hd * 0.5), 1, 1, '#2a1610');
    const hh = Math.max(1, Math.round(hd * 0.55));
    if (kind === 'arc' || kind === 'light') at(hx, yH, hw, Math.max(1, hh - 1), K.hair || K.head === 'cone' ? (p.hair || '#c89848') : kind === 'arc' ? shade(tun, 0.9) : shade(helm, 0.9));
    else if (K.head === 'cloth') { at(hx, yH, hw, hh, helm); at(hx - 1, yH + 1, 1, hd + 1, helm); if (h >= 12) for (let y = yH + 1; y < yH + hd + 1; y += 2) at(hx - 1, y, 1, 1, '#3a6aa4'); }
    else {
      at(hx, yH, hw, hh, helm); at(hx - 1, yH + hh - 1, 1, Math.max(1, hd - hh + 1), shade(helm, 0.85));
      if (h >= 12) at(hx + hw - 1, yH + hh, 1, Math.max(1, Math.round(hd * 0.3)), helm);
      if (K.head === 'tufts') { const n = Math.max(1, Math.round(h * 0.13)); if (h >= 10) for (let i = 0; i < 3; i++) at(hx + Math.round(i * (hw - 1) / 2), yH - n, 1, n, crest); else at(hx, yH - 1, hw, 1, crest); }
      if (K.head === 'crest') { const n = Math.max(1, Math.round(h * 0.1)); at(hx - 1, yH - n, hw + 1, n, crest); if (h >= 14) at(hx - 2, yH - n + 1, 1, n + 1, crest); }
      if (K.head === 'plume') { const n = Math.max(1, Math.round(h * 0.15)); for (let k = 0; k < n; k++) at(hx + Math.round(hw / 2) - Math.round(k * 0.7), yH - 1 - k, Math.max(1, Math.round(h * 0.07)), 1, crest); }
      if (K.head === 'cone') { const n = Math.max(1, Math.round(h * 0.1)); for (let k = 0; k < n; k++) at(hx + Math.round(k * 0.5), yH - 1 - k, Math.max(1, hw - k * 2), 1, helm); if (h >= 10) at(hx - 1, yH + hh, 1, hd, p.hair || '#c89848'); }
      if (K.head === 'spike') { const n = Math.max(1, Math.round(h * 0.16)); for (let k = 0; k < n; k++) at(hx + Math.round(hw / 2) - (k < n - 1 ? Math.round((n - k) / n * hw / 2) : 0), yH - 1 - k, Math.max(1, Math.round((n - k) / n * hw)), 1, helm); at(hx - 1, yH + hh, 1, hd, shade(arm, 0.9)); }
    }
    // the near arm, down along the body or raised with the weapon
    const sx = tx + tw - 1;
    if (up) { for (let k = 1; k <= Math.max(2, Math.round(h * 0.28)); k++) at(sx + (k > h * 0.18 ? 1 : 0), yT + 1 - k, 1, 1, skin); }
    else if (!small) at(sx, yT + 1, 1, Math.max(2, Math.round(tor * 0.8)), shade(skin, 0.9));
    // the shield on his front, by people; the archer's bow instead
    if (kind !== 'arc') {
      const shape = kind === 'light' ? 'small' : K.shield, cy = yT + Math.round(tor * 0.55) - (up ? 1 : 0), fx = tx + tw - (small ? 1 : 0);
      if (shape === 'scutum') { const w = Math.max(2, Math.round(h * 0.24)), H2 = Math.max(3, Math.round(h * 0.52)), y0 = yT - (small ? 0 : 1) - (up ? 1 : 0);
        at(fx, y0, w, H2, sh); at(fx + w - 1, y0, 1, H2, shade(sh, 0.75)); if (h >= 12) { at(fx, y0, w, 1, acc); at(fx, y0 + H2 - 1, w, 1, acc); at(fx + Math.floor(w / 2), y0 + Math.floor(H2 / 2) - 1, 1, 2, acc); } }
      else if (shape === 'oval') { const w = Math.max(2, Math.round(h * 0.26)), H2 = Math.max(3, Math.round(h * 0.58)), y0 = yT - 1 - (up ? 1 : 0);
        for (let y = 0; y < H2; y++) { const e = Math.abs(y - (H2 - 1) / 2) / (H2 / 2), ww = Math.max(1, Math.round(w * Math.sqrt(1 - Math.min(0.95, e * e)))); at(fx, y0 + y, ww, 1, sh); }
        if (h >= 12) { at(fx + Math.floor(w / 2) - 1, y0 + 1, 1, H2 - 2, shade(sh, 0.78)); at(fx + Math.floor(w / 2) - 1, y0 + Math.floor(H2 / 2) - 1, 2, 2, acc); } }
      else { const r = Math.max(1, h * (shape === 'small' ? 0.17 : 0.24));
        for (let dy = -Math.floor(r); dy <= Math.floor(r); dy++) { const ww = Math.max(1, Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)) * 0.75)); at(fx - Math.round(ww * 0.45), cy + dy, ww + 1, 1, Math.abs(dy) >= Math.floor(r) && h >= 12 ? shade(sh, 0.75) : sh); }
        if (h >= 12) at(fx + Math.round(r * 0.3) - 1, cy - 1, 2, 2, acc); }
    } else {
      const L = Math.max(4, Math.round(h * 0.6)), b2 = sx + 2, y0 = yT - Math.round(h * 0.1);
      for (let k = 0; k < L; k++) at(b2 + Math.round(Math.sin(k / (L - 1) * Math.PI) * Math.max(1, h * 0.08)), y0 + k, 1, 1, '#6a4a2a');
      if (h >= 12) at(b2, y0, 1, L, '#d8d0b8');
    }
    // the low sun from the right: the right-hand edge lit warm, the left in shade
    const img = g.getImageData(0, 0, W, Ht), d = img.data, a = (x, y) => (x >= 0 && x < W && y >= 0 && y < Ht ? d[(y * W + x) * 4 + 3] : 0), lit = [], dim = [];
    for (let y = 0; y < Ht; y++) for (let x = 0; x < W; x++) { if (!a(x, y)) continue; if (!a(x + 1, y)) lit.push((y * W + x) * 4); else if (!a(x - 1, y)) dim.push((y * W + x) * 4); }
    lit.forEach(o => { d[o] += (255 - d[o]) * 0.32; d[o + 1] += (196 - d[o + 1]) * 0.32; d[o + 2] += (130 - d[o + 2]) * 0.2; });
    dim.forEach(o => { d[o] *= 0.82; d[o + 1] *= 0.8; d[o + 2] *= 0.86; });
    g.putImageData(img, 0, 0);
    const out = { cv, ox, oy }; _tr.set(key, out); return out;
  }
  /** A horseman of your army, side on, h px the height of a man on foot at his row: the horse (its coat, or a
   *  cataphract's scale barding), legs, neck and head, tail; the rider seated, his helmet, his lance upright (lifted and
   *  shaken as he cheers). Lit from the right. → { cv, ox, oy } (the hooves' middle). */
  const COATS = ['#7a4628', '#8a5632', '#9a6438', '#4e3a2e', '#b4aea2', '#a8885a'];
  function horseman(fid, H, pose, face, coat) {
    const h = Math.max(7, Math.round(H)), key = 'h' + fid + h + pose + face + coat;
    if (_tr.has(key)) return _tr.get(key);
    const p = UnitSprites.mergeFaction(fid).pal, K = KIT[fid] || KIT.rome, barded = fid === 'parthia', W = Math.ceil(h * 2.4) + 10, Ht = Math.ceil(h * 3.2) + 8;
    const cv = canvas(W, Ht), g = cv.getContext('2d'), ox = Math.floor(W / 2), oy = Ht - 2, up = pose === 'up';
    const at = (dx, dy, w, hh, c) => { if (w > 0 && hh > 0) px(g, face > 0 ? Math.round(ox + dx) : Math.round(ox - dx - w + 1), Math.round(oy + dy), Math.round(w), Math.round(hh), c); };
    const C0 = COATS[coat % COATS.length], hide = barded ? shade(p.armor, 0.95) : C0, far = shade(hide, 0.72), lw = Math.max(1, Math.round(h * 0.075));
    // the far legs, the body (a barrel), the near legs; the tail; the neck rising to the head, carried a little low
    const by = -Math.round(h * 0.62), br = Math.round(h * 0.2), bl = Math.round(h * 0.6);
    [[-0.38, 0], [0.42, 1]].forEach(([fx, i]) => at(fx * h + (i ? -1 : 1), by + br - 1, lw, -(by + br - 1), far));
    for (let y = -br; y <= br; y++) { const w = Math.round(bl * Math.sqrt(1 - (y / (br + 0.5)) ** 2)); at(-w, by + y, 2 * w, 1, y > br * 0.4 ? shade(hide, 0.85) : hide); }
    if (barded) for (let y = -br + 1; y <= br; y += 2) at(-bl + 2, by + y, 2 * bl - 4, 1, shade(p.armor, 0.78));
    [[-0.46, 0], [0.34, 1]].forEach(([fx]) => { at(fx * h, by + br - 1, lw, -(by + br - 1), shade(C0, 0.9)); at(fx * h, -Math.max(1, Math.round(h * 0.05)), lw + 1, Math.max(1, Math.round(h * 0.05)), '#2a1c14'); });
    for (let k = 0; k < Math.round(h * 0.42); k++) at(-bl - Math.round(k * 0.25) + 1, by - Math.round(h * 0.08) + k, Math.max(1, Math.round(h * 0.06)), 1, shade(C0, 0.6));   // the tail
    const nk = Math.round(h * 0.42);
    for (let k = 0; k < nk; k++) { const u = k / nk; at(bl * 0.55 + u * h * 0.32, by - br * 0.2 - u * h * 0.26, Math.max(2, Math.round(h * (0.2 - u * 0.08))), 2, barded ? shade(p.armor, 0.9) : C0); }   // the neck, forward and up
    const hx = bl * 0.55 + h * 0.34, hy = by - br * 0.2 - h * 0.26;
    for (let k = 0; k < Math.max(2, Math.round(h * 0.2)); k++) at(hx - 1 + k, hy - 1 + Math.round(k * 0.45), 1, Math.max(2, Math.round(h * 0.11)), barded && k < h * 0.12 ? shade(p.armor, 1.05) : C0);   // the head, its nose down
    at(hx + Math.round(h * 0.18), hy + Math.round(h * 0.1), Math.max(1, Math.round(h * 0.05)), Math.max(1, Math.round(h * 0.07)), shade(C0, 0.6));   // the muzzle
    if (h >= 12) { at(hx, hy - 2, 1, 2, shade(C0, 0.6)); at(hx - 2, hy, 1, Math.round(h * 0.3), shade(C0, 0.5)); }   // the ear, the mane
    // the rider, seated: his leg down the horse's side, his body, his head and helmet; a cloak behind; the lance
    const rx = -Math.round(h * 0.06), rTop = by - br - Math.round(h * 0.46), tw = Math.max(2, Math.round(h * 0.28));
    at(rx, by - br + 1, Math.max(1, Math.round(h * 0.1)), Math.round(h * 0.36), K.legs === 'trousers' ? (p.leather || '#5a3a20') : p.skin);
    at(rx - Math.floor(tw / 2) - 1, rTop + Math.round(h * 0.2), 1, Math.round(h * 0.3), p.cloak || shade(p.tunic, 0.7));
    at(rx - Math.floor(tw / 2), rTop + Math.round(h * 0.2), tw, Math.round(h * 0.3), p.armor);
    if (h >= 12) at(rx - Math.floor(tw / 2), rTop + Math.round(h * 0.48), tw, 1, p.tunic);
    const hw = Math.max(2, Math.round(h * 0.22)), hd = Math.max(2, Math.round(h * 0.2));
    at(rx - Math.floor(hw / 2), rTop, hw, hd, p.skin); at(rx - Math.floor(hw / 2), rTop, hw, Math.max(1, Math.round(hd * 0.55)), p.helm);
    if (K.head === 'spike' || K.head === 'cone') at(rx - Math.floor(hw / 2) + 1, rTop - Math.max(1, Math.round(h * 0.08)), Math.max(1, hw - 2), Math.max(1, Math.round(h * 0.08)), p.helm);
    else if (K.head !== 'cloth') at(rx - Math.floor(hw / 2), rTop - Math.max(1, Math.round(h * 0.07)), hw, Math.max(1, Math.round(h * 0.07)), p.crestColor || p.accent);
    const L = Math.round(h * (barded ? 2.4 : 1.8)), lift = up ? Math.round(h * 0.3) : 0, lx = rx + Math.floor(tw / 2) + 1, base = rTop + Math.round(h * 0.55) - lift, lean = up ? Math.round(L * 0.12) : Math.round(L * 0.05);
    for (let k = 0; k < L; k++) at(lx + Math.round(lean * k / L), base - k, 1, 1, k > L - Math.max(2, Math.round(L * 0.08)) ? '#d8dcd4' : '#5a3e24');
    at(lx, base - Math.round(h * 0.06), 1, Math.max(1, Math.round(h * 0.1)), p.skin);
    const img = g.getImageData(0, 0, W, Ht), d = img.data, a = (x, y) => (x >= 0 && x < W && y >= 0 && y < Ht ? d[(y * W + x) * 4 + 3] : 0), lit = [], dim = [];
    for (let y = 0; y < Ht; y++) for (let x = 0; x < W; x++) { if (!a(x, y)) continue; if (!a(x + 1, y)) lit.push((y * W + x) * 4); else if (!a(x - 1, y)) dim.push((y * W + x) * 4); }
    lit.forEach(o => { d[o] += (255 - d[o]) * 0.3; d[o + 1] += (196 - d[o + 1]) * 0.3; d[o + 2] += (130 - d[o + 2]) * 0.18; });
    dim.forEach(o => { d[o] *= 0.82; d[o + 1] *= 0.8; d[o + 2] *= 0.86; });
    g.putImageData(img, 0, 0);
    const out = { cv, ox, oy }; _tr.set(key, out); return out;
  }
  /** One of their people far off on the wall: a head and shoulders over the parapet, h px tall (feet to head). */
  function folkTiny(g, x, foot, h, spec) {
    const X = Math.round(x), hd = Math.max(2, Math.round(h * 0.2)), bw = Math.max(2, Math.round(h * 0.3)), top = Math.round(foot - h);
    px(g, X - (bw >> 1), top + hd, bw, h - hd, spec.cloth);
    px(g, X - 1, top, 2, hd, spec.skin); px(g, X - 1, top, 2, 1, spec.veil || (spec.hat ? spec.hat[1] : null) || spec.hair || '#2a1e16');
    px(g, X + (bw >> 1) - 1 + (bw & 1), top + hd, 1, h - hd, shade(spec.cloth, 1.18));
  }

  // ── the regalia, held and laid down ───────────────────────────────────────────────────────────────────────────
  function item(g, k, x, y, face, laid, fid) {
    const X = Math.round(x), Y = Math.round(y), f = face, at = (dx, dy, w, h, c) => px(g, f > 0 ? X + dx : X - dx - w + 1, Y + dy, w, h, c), SH0 = 'rgba(20,12,16,0.35)';
    if (k === 'sword') {
      if (laid) { at(-6, -1, 12, 1, STEEL); at(-6, 0, 12, 1, STEELD); at(6, -1, 1, 1, '#ffffff'); at(-8, -2, 1, 3, GOLD); at(-10, -1, 2, 1, '#6a4424'); at(-11, -1, 1, 1, GOLD); at(-9, 1, 16, 1, SH0); return; }
      at(-3, 0, 2, 1, '#6a4424'); at(-1, -1, 1, 3, GOLD); at(0, 0, 9, 1, '#5a3a22'); at(0, -1, 9, 1, '#7a5030'); at(9, -1, 1, 2, GOLD); return;
    }
    if (k === 'sceptre') {
      if (laid) { at(-8, 0, 15, 1, '#e8d0a0'); at(-9, 1, 17, 1, SH0); at(7, -2, 3, 3, GOLD); at(8, -1, 1, 1, GOLDL); return; }
      at(0, -12, 1, 15, '#e8d0a0'); at(-1, -16, 3, 3, GOLD); at(0, -15, 1, 1, GOLDL); at(-2, -17, 1, 1, GOLD); at(2, -17, 1, 1, GOLD); return;
    }
    if (k === 'crookflail') {
      if (laid) { for (let i = 0; i < 12; i++) at(-6 + i, 0, 1, 1, i % 3 ? GOLD : '#3a6aa4'); at(6, -2, 1, 2, GOLD); at(5, -3, 1, 1, GOLD);
        for (let i = 0; i < 9; i++) at(-5 + i, -2 + (i > 5 ? 1 : 0), 1, 1, i % 3 ? GOLD : '#3a6aa4'); at(-7, -3, 1, 3, '#3a6aa4'); at(-8, -2, 1, 3, GOLD); at(-8, 1, 15, 1, SH0); return; }
      for (let i = 0; i < 10; i++) at(1 + Math.round(i * 0.25), -8 + i, 1, 1, i % 3 ? GOLD : '#3a6aa4'); at(1, -9, 1, 1, GOLD); at(0, -10, 1, 1, GOLD); at(-1, -9, 1, 2, GOLD);
      for (let i = 0; i < 9; i++) at(-1 - Math.round(i * 0.3), -7 + i, 1, 1, i % 3 ? GOLD : '#3a6aa4'); at(-4, -9, 1, 3, '#3a6aa4'); at(-5, -9, 1, 3, GOLD); at(-6, -8, 1, 3, '#3a6aa4'); return;
    }
    if (k === 'bow') {
      if (laid) { at(-8, 0, 16, 1, '#6a4424'); at(-9, -1, 1, 1, GOLD); at(8, -1, 1, 1, GOLD); at(-7, -1, 14, 1, '#d8c8a0'); at(-9, 1, 18, 1, SH0); return; }
      for (let i = -7; i <= 7; i++) { const b = Math.round(1.5 - Math.abs(i) * 0.3 + (Math.abs(i) > 5 ? -1 : 0)); at(b + 1, i, 1, 1, Math.abs(i) > 5 ? GOLD : '#6a4424'); }
      at(0, -6, 1, 13, '#d8c8a0'); return;
    }
    if (k === 'shield') {
      const c = shade(fillOf(fid), 1.05), cd = shade(c, 0.7);
      if (laid) { for (let dy = -2; dy <= 2; dy++) { const w = Math.round(7 * Math.sqrt(1 - (dy / 2.6) ** 2)); at(1 - w, dy, 2 * w + 1, 1, dy < 0 ? c : cd); } at(-5, 0, 13, 1, shade(c, 0.85)); at(0, -1, 3, 2, GOLD); at(-6, 3, 15, 1, SH0); return; }
      for (let dy = -9; dy <= 9; dy++) { const w = Math.round(4 * Math.sqrt(1 - (dy / 10) ** 2)); at(-w, dy, 2 * w + 1, 1, c); at(w, dy, 1, 1, cd); }
      at(0, -8, 1, 17, shade(c, 0.8)); at(-1, -1, 3, 3, GOLD); at(0, 0, 1, 1, GOLDL); return;
    }
    if (k === 'torc') { at(-2, -1, 1, 2, GOLD); at(-1, 0, 3, 1, GOLD); at(2, -1, 1, 2, GOLD); at(-2, -2, 1, 1, GOLDL); at(2, -2, 1, 1, GOLDL); if (laid) at(-2, 1, 5, 1, SH0); return; }
    if (k === 'fasces') {
      if (laid) { at(-6, -2, 11, 3, '#8a4a28'); for (let i = -6; i < 5; i += 3) at(i, -2, 1, 3, '#c83a2a'); at(-6, -2, 11, 1, '#a86038'); at(5, -4, 3, 4, '#c8ccc8'); at(7, -3, 1, 2, '#8a8e8e'); at(-6, 1, 14, 1, SH0); return; }
      for (let i = 0; i < 14; i++) at(Math.round(i * 0.55), i - 6, 2, 1, i % 4 ? '#8a4a28' : '#c83a2a');
      at(7, 7, 3, 2, '#c8ccc8'); return;
    }
    if (k === 'eagle') {
      if (laid) { at(-5, 0, 14, 1, '#6a4424'); at(-5, 1, 14, 1, SH0); at(8, -3, 5, 3, GOLD); at(9, -5, 1, 2, GOLD); at(12, -5, 1, 2, GOLD); at(10, -4, 1, 1, GOLDL); at(7, 0, 3, 1, '#5a8a3c'); return; }
      at(0, -26, 1, 30, '#6a4424'); at(-3, -32, 1, 3, GOLD); at(3, -32, 1, 3, GOLD); at(-2, -30, 5, 2, GOLD); at(-1, -31, 3, 1, GOLDL); at(-1, -28, 3, 1, GOLDD); at(-2, -27, 5, 1, '#5a8a3c'); return;
    }
    if (k === 'diademLaid') { at(-3, -1, 7, 1, '#f4f0e4'); at(-4, 0, 1, 1, '#f4f0e4'); at(4, 0, 1, 1, '#f4f0e4'); at(-3, 1, 7, 1, '#d8d0c0'); at(5, 1, 2, 1, '#e8e4d8'); at(-6, 1, 2, 1, '#e8e4d8'); return; }
    if (k === 'diademGold') { at(-3, -1, 7, 1, GOLD); at(-4, 0, 1, 1, GOLD); at(4, 0, 1, 1, GOLD); at(-3, 1, 7, 1, GOLDD); at(-1, -2, 3, 1, GOLDL); return; }
  }
  /** The Armenian tiara (its five points, the star between, the gold band, the flaps), on the person grid, inked. */
  let _arm = null;
  function armTiara() {
    if (_arm) return _arm;
    const W = 14, H = 30, G = Array.from({ length: H }, () => Array(W).fill(null)), set = (c, r, col) => { if (c >= 0 && c < W && r >= 0 && r < H) G[r][c] = col; };
    const top = 7, c = '#4a1a40', cl = '#6a2a5a';
    for (let r = top - 3; r <= top; r++) for (let x = 4; x <= 8; x++) set(x, r, x === 8 ? cl : c);
    [4, 6, 8].forEach(x => { set(x, top - 4, c); set(x, top - 5, '#f4f0e4'); });   // its five-pointed crown, pearls at the points
    [[6, -2], [5, -2], [7, -2], [6, -3], [6, -1]].forEach(([x, dy]) => set(x, top + dy, GOLD));
    for (let x = 4; x <= 8; x++) set(x, top + 1, GOLD); for (let r = top + 2; r <= top + 5; r++) { set(4, r, c); set(5, r, c); }
    const cv = canvas(W, H), gg = cv.getContext('2d');
    for (let r = 0; r < H; r++) for (let x = 0; x < W; x++) { const col = G[r][x] || (((r > 0 && G[r - 1][x]) || (r < H - 1 && G[r + 1][x]) || (x > 0 && G[r][x - 1]) || (x < W - 1 && G[r][x + 1])) ? INK : null); if (col) px(gg, x, r, 1, 1, col); }
    return (_arm = cv);
  }
  function crownAt(g, crown, x, foot, face) {
    if (crown[0] === 'armtiara') { g.save(); g.translate(Math.round(x), Math.round(foot)); if (face < 0) g.scale(-1, 1); g.drawImage(armTiara(), -7, -29); g.restore(); return; }
    Q.headwear(g, crown, x, foot, face);
  }
  const CROWN_LOW = { diadem: 10, tiara: 11, pschent: 10, armtiara: 12 };
  /** A person crouching (lowered k rows over the knees): the moment between standing and kneeling. */
  function crouch(g, p, x, foot, face, k) {
    g.save(); g.translate(Math.round(x), Math.round(foot)); if (face < 0) g.scale(-1, 1);
    g.drawImage(p.cv, 0, 0, 14, 22, -7, -29 + k, 14, 22);
    g.drawImage(p.cv, 0, 22 + k, 14, 8 - k, -7, -29 + 22 + k, 14, 8 - k);
    g.restore();
  }

  // ── the town: as the storm builds it, its flags off the towers, its sky cleared for ours, its field cleared for ours ─
  function flaglessTower(ss) {
    const tp = II.siegeArt.towerPiece(ss, 'none'), C = ss.C, cv = canvas(tp.cv.width, tp.cv.height), c = cv.getContext('2d');
    c.drawImage(tp.cv, 0, 0);
    const tw = ss.TWm * PXM, th = ss.THm * PXM, M = -tp.ox, up = -tp.oy, fy = C.towerRoof === 'flat' ? -th - 34 : -th - 74;
    const X0 = Math.round(M + tw / 2), Y0 = Math.round(up + fy), roofTop = C.towerRoof === 'flat' ? Math.round(up - th - 13) : Math.round(up - th - 46);
    const img = c.getImageData(0, 0, cv.width, cv.height), d = img.data, at = (x, y) => (y * cv.width + x) * 4;
    for (let y = Math.max(0, Y0); y < Y0 + 30 && y < cv.height; y++) for (let x = X0; x < X0 + 16; x++) {
      const k = at(x, y);
      if (y < roofTop) { d[k + 3] = 0; continue; }
      if (x < X0 + 2) { const s = at(X0 + 2, y); for (let j = 0; j < 4; j++) d[k + j] = d[s + j]; }
    }
    c.putImageData(img, 0, 0);
    return { cv, ox: tp.ox, oy: tp.oy };
  }
  /** Average a picture over N × N (a pixel kept where at least half of its N × N is painted). */
  function shrink(src, N) {
    if (N === 1) return src;
    const W = src.width, H = src.height, w = Math.floor(W / N), h = Math.floor(H / N), s = src.getContext('2d').getImageData(0, 0, W, H).data, out = canvas(w, h), img = out.getContext('2d').createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = ((y * N + j) * W + x * N + i) * 4, al = s[k + 3]; r += s[k] * al; g += s[k + 1] * al; b += s[k + 2] * al; a += al; }
      if (a < 255 * N * N * 0.5) continue;
      const o = (y * w + x) * 4; img.data[o] = r / a; img.data[o + 1] = g / a; img.data[o + 2] = b / a; img.data[o + 3] = 255;
    }
    out.getContext('2d').putImageData(img, 0, 0);
    return out;
  }
  /** The storm's town baked in two layers: behind the wall's walk (with its sky and its field cleared) and the wall,
   *  its gate and its towers (flagless) in front of it; both at the view's size. */
  function bakeTown(Vw, S) {
    const cam = Vw.cam, ss = cam.S, A = II.siegeArt, W = cam.W, H = cam.screenH, DM = II.siegeTown.kit.DMAX;
    const gcv = canvas(W, H), gg = gcv.getContext('2d'); gg.drawImage(cam.ground, 0, 0, W, H, 0, 0, W, H);
    const cover = (window.SIEGE_LANDS[S.land.kind] || {}).cover, arid = cover === 'sand' || cover === 'scrub';
    const S3 = arid ? ['#86a6c0', '#c6cdc4', '#eadcb8'] : ['#7e9eb8', '#bcc8c8', '#dcdccb'], hz = cam.HZ;
    const ref = canvas(1, hz + 2), rg = ref.getContext('2d'), gr = rg.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, S3[0]); gr.addColorStop(0.7, S3[1]); gr.addColorStop(1, S3[2]);
    rg.fillStyle = gr; rg.fillRect(0, 0, 1, hz + 2);
    const rd = rg.getImageData(0, 0, 1, hz + 2).data, img = gg.getImageData(0, 0, W, H), d = img.data;
    for (let x = 0; x < W; x++) for (let y = 0; y < hz + 2; y++) {                    // the sky: its gradient's colours and its clouds, from the top down to the hills
      const o = (y * W + x) * 4, r = d[o], g = d[o + 1], b = d[o + 2];
      const grad = Math.abs(r - rd[y * 4]) <= 3 && Math.abs(g - rd[y * 4 + 1]) <= 3 && Math.abs(b - rd[y * 4 + 2]) <= 3, cloud = y < hz - 18 && Math.min(r, g, b) >= 176 && r >= b - 2;
      if (!grad && !cloud) break;
      d[o + 3] = 0;
    }
    for (let y = cam.WY; y < H; y++) for (let x = 0; x < W; x++) d[(y * W + x) * 4 + 3] = 0;   // the field before the wall: ours
    gg.putImageData(img, 0, 0);
    const tpF = flaglessTower(ss);
    const back = canvas(W, H), bg = back.getContext('2d'); bg.imageSmoothingEnabled = false; bg.drawImage(gcv, 0, 0);
    cam.items.forEach(it => {
      if (it.d <= 0.5) return;
      if (it.d === DM - 1) {                                                   // the far wall, its towers flagless
        const p = cam.proj(0, DM - 1), s0 = p.s, wPx = Math.ceil(W / s0) + 200, farW = A.wallPiece(ss, wPx);
        bg.drawImage(farW.cv, Math.round(-100 * s0 + (W / 2 - wPx * s0 / 2) + farW.ox * s0), Math.round(p.Y + farW.oy * s0), Math.round(farW.cv.width * s0), Math.round(farW.cv.height * s0));
        for (let x = -420; x <= 420; x += 37) { const q = cam.proj(x - ss.TWm / 2, DM - 1.5); if (q.X < -200 || q.X > W + 100) continue; bg.drawImage(tpF.cv, Math.round(q.X + tpF.ox * q.s), Math.round(q.Y + tpF.oy * q.s), Math.round(tpF.cv.width * q.s), Math.round(tpF.cv.height * q.s)); }
        bg.fillStyle = 'rgba(183,189,184,' + (cam.haze * 0.85).toFixed(2) + ')'; bg.fillRect(0, Math.round(p.Y - (ss.THm + 4) * PXM * s0), W, Math.round((ss.THm + 4) * PXM * s0));
        return;
      }
      it.draw(bg);
    });
    cam.post(bg);
    const front = canvas(W, H), fg = front.getContext('2d'); fg.imageSmoothingEnabled = false;
    cam.items.forEach(it => { if (it.d > 0.5 || it.d === -1.2) return; it.draw(fg); });
    ss.towers.forEach(x => { const p = cam.proj(x - ss.TWm / 2, -1.2); fg.drawImage(tpF.cv, Math.round(p.X + tpF.ox), Math.round(p.Y + tpF.oy)); });
    const gp = A.gatePiece(ss, true), q = cam.proj(-ss.GWm / 2, 0);
    return { back: shrink(back, Vw.N), front: shrink(front, Vw.N), mask: { cv: gp.cv, X: Math.round(q.X + gp.ox), Y: Math.round(q.Y + gp.oy) } };
  }

  // ── our sky: the evening's bands, the glow where the sun went down (right), clouds lit from below; first stars ──────
  const SKY = [[0, [30, 30, 70]], [0.32, [66, 52, 106]], [0.56, [138, 80, 114]], [0.76, [214, 116, 94]], [0.9, [244, 164, 108]], [1, [255, 198, 138]]];
  const SUNX = 935;
  function skyAt(y, hz) {
    const u = Math.max(0, Math.min(1, y / hz)); let i = 0;
    while (i < SKY.length - 2 && u > SKY[i + 1][0]) i++;
    const a = SKY[i], b = SKY[i + 1], k = Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0])));
    return a[1].map((v, j) => v + (b[1][j] - v) * k);
  }
  const glowAt = (x, y, hz) => { const r = Math.hypot(x - SUNX, (y - hz) * 2.2); return Math.min(0.85, 0.75 * Math.exp(-r / 280) + 0.5 * Math.exp(-r / 70)); };
  function paintSky(g, hz) {
    const H = Math.ceil(hz) + 4, img = g.createImageData(SW, H), d = img.data, SC = [255, 220, 160];
    for (let y = 0; y < H; y++) { const base = skyAt(y, hz); for (let x = 0; x < SW; x++) {
      const gl = glowAt(x, y, hz), th = (B4[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * 8, o = (y * SW + x) * 4;
      for (let j = 0; j < 3; j++) d[o + j] = Math.max(0, Math.min(255, Math.round((base[j] + (SC[j] - base[j]) * gl + th) / 8) * 8)); d[o + 3] = 255; } }
    g.putImageData(img, 0, 0);
    const R = rng(29), bank = (cx, cy, w, h) => {
      const n = 7 + Math.floor(w / 26), blobs = [];
      for (let i = 0; i < n; i++) { const u = i / (n - 1) - 0.5; blobs.push({ x: cx + u * w * 0.92 + (R() - 0.5) * 12, y: cy - h * (0.12 + R() * 0.5) * (1 - Math.abs(u) * 1.1), rx: w * (0.05 + R() * 0.06) * (1.25 - Math.abs(u) * 0.8), ry: h * (0.3 + R() * 0.3) * (1 - Math.abs(u) * 0.7) }); }
      const inside = (x, y) => y <= cy + 1 && blobs.some(q => ((x - q.x) / q.rx) ** 2 + ((y - q.y) / q.ry) ** 2 <= 1);
      for (let x = Math.floor(cx - w * 0.75); x <= cx + w * 0.75; x++) for (let y = Math.floor(cy - h * 1.6); y <= cy + 1; y++) {
        if (x < 0 || x >= SW || y < 0 || !inside(x, y)) continue;
        let below = 0; while (below < 3 && inside(x, y + below + 1)) below++;
        let lump = null, deep = 2; blobs.forEach(q => { const dd = ((x - q.x) / q.rx) ** 2 + ((y - q.y) / q.ry) ** 2; if (dd < deep) { deep = dd; lump = q; } });
        const face = (x - lump.x) / lump.rx * 0.55 + (y - lump.y) / lump.ry * 0.85, th = B4[(y & 3) * 4 + (x & 3)] / 16 * 0.3, near = glowAt(x, y, hz), sky = skyAt(y, hz);
        const col = below === 0 ? mixc([255, 176, 120], [255, 236, 196], Math.min(1, near * 1.4)) : below === 1 ? mixc([232, 140, 112], [255, 214, 168], near)
          : face > 0.3 + th ? mixc(mixc(sky, [226, 138, 126], 0.6), [255, 210, 168], near * 0.9) : face > -0.2 + th ? mixc(mixc(sky, [172, 102, 128], 0.5), [246, 186, 156], near * 0.7)
          : mixc(mixc(sky, [118, 76, 118], 0.45), [226, 170, 150], near * 0.6);
        px(g, x, y, 1, 1, col);
      }
    };
    [[160, 0.2, 300, 34], [560, 0.1, 230, 24], [840, 0.3, 360, 40], [400, 0.5, 190, 18]].forEach(([cx, fy, w, h]) => bank(cx, Math.round(hz * fy) + 10, w, h));
    for (let i = 0; i < 30; i++) { const x = Math.floor(hash(i, 3) * SW * 0.6), y = Math.floor(hash(i, 5) * hz * 0.3); px(g, x, y, 1, 1, hash(i, 9) < 0.3 ? '#f4eedc' : '#a8a0c4'); }
  }

  // ── the ground before the wall, in a view's own perspective: the land's cover, the way, the apron, the trodden earth ─
  const COVERS = {
    grass: ['#5e6a3a', '#56622f', '#6a7644', '#4c5a2c', '#7a8650'], forest: ['#4e5c32', '#46542c', '#5a683a', '#3e4c28', '#6a7646'],
    scrub: ['#8e7e52', '#827248', '#9c8c5e', '#74663e', '#ac9c6a'], sand: ['#c4a874', '#b89c68', '#d0b682', '#a88e5c', '#dcc290'],
  };
  function paintField(g, Vw, S) {
    const L = window.SIEGE_LANDS[S.land.kind] || window.SIEGE_LANDS.plain, C = COVERS[L.cover] || COVERS.grass, y0 = Math.round(Vw.WY);
    const paved = S.C.style === 'med' || S.C.style === 'sel' || S.C.style === 'pun', earthy = S.C.style === 'gal';
    const RD = paved ? ['#a89a7c', '#958870', '#b8ac8e', '#7e7260'] : earthy ? ['#8a7252', '#7a6446', '#9a825e', '#644e36'] : ['#b89c70', '#a88c62', '#c8ac80', '#8c7250'];
    for (let y = y0; y < SH; y++) {
      const d = Vw.dOfY(y + 0.5), sc = Vw.P(0, d).s * PXM, grain = Math.max(1, Math.round(sc / 9));
      for (let x = 0; x < SW; x++) {
        const xm = (x + 0.5 - SW / 2) / sc, h2 = hash(x, y), nz = (Math.sin(xm * 0.9 + d * 0.31) + Math.sin(xm * 0.23 - d * 0.71 + 2) + Math.sin(xm * 2.3 + d * 1.7 + 4)) / 3, h = Math.max(0, Math.min(0.999, 0.5 + nz * 0.32 + (h2 - 0.5) * 0.5));
        let col = C[h < 0.45 ? 0 : h < 0.7 ? 1 : h < 0.9 ? 2 : 3];
        if (h2 < 0.02) col = C[4];
        const o = offRoad(xm, d);
        const tr = Math.sin(xm * 0.41 + d * 0.13) + Math.sin(xm * 0.17 - d * 0.37 + 1.3) + Math.sin(xm * 1.1 + d * 0.9) * 0.4;
        if (o.dist > 3.4 && d < -3.5 && tr > 0.2) col = mixc(col, RD[1], Math.min(0.42, (tr - 0.2) * 0.5));   // the earth trodden where the army stands   // the earth trodden where the army stands
        const apron = d > -3.2 && Math.abs(xm) < 7.6 + (d + 3.2) * 0.4;
        if (apron || o.dist < 1.9) {
          const j = paved ? (Math.abs((d * 1.25) % 1) < 0.1 || Math.abs(((xm + (Math.floor(d * 1.25) % 2) * 0.4) * 1.25) % 1) < 0.08) : h2 < 0.08;
          col = j ? RD[3] : RD[h < 0.5 ? 0 : h < 0.85 ? 1 : 2];
          if (!apron && o.dist > 1.6) col = RD[3];
          if (!paved && !apron && Math.abs(o.dist - 0.75) < 0.07) col = RD[3];
        }
        px(g, x, y, 1, 1, col);
      }
      if (y % grain === 0) for (let x = 0; x < SW; x += 2) {
        const xm = (x + 0.5 - SW / 2) / sc; if (hash(x * 7, y * 13) > 0.05) continue;
        const o = offRoad(xm, d); if (o.dist < 2.1 || (d > -3.2 && Math.abs(xm) < 8)) continue;
        if (L.cover === 'sand') px(g, x, y, grain, 1, C[3]); else { px(g, x, y - grain, 1, grain + 1, C[3]); px(g, x + 1, y - grain + 1, 1, grain, C[4]); }
      }
    }
    for (let x = 0; x < SW; x++) { px(g, x, y0, 1, 1, 'rgba(30,22,16,0.35)'); px(g, x, y0 + 1, 1, 1, 'rgba(30,22,16,0.18)'); }
  }

  // ── the cast ───────────────────────────────────────────────────────────────────────────────────────────────
  function folkSpec(R, F, kind) {
    const b = { kind, skin: Q.pick(R, F.skin), hair: Q.pick(R, F.hair), cloth: Q.pick(R, F.tunic) };
    if (kind === 'woman') return Object.assign(b, { cloth: Q.pick(R, F.palla) }, F.woman(R, F));
    if (kind === 'elder') return Object.assign(b, { hair: F.grey }, F.elder(R, F));
    if (kind === 'child') return b;
    const m = F.man(R, F); return Object.assign(b, m, { kind: m.kind || 'man', hold: null });
  }
  /** The king's party, behind him on the way: { role, back (m behind the king), across, spec, kneelAt, items }. */
  function partyOf(fallen) {
    const R = rng(71), F = Q.folkOf(fallen), K = royalOf(fallen), out = [], fine = (kind, o) => Object.assign(folkSpec(R, F, kind), o || {});
    if (K.kind === 'rome') {
      // the consul carries the eagle himself; behind him in file his lictors, their fasces held lowered; a senator
      out.push({ role: 'king', back: 0, across: 0, spec: K.king, items: [{ k: 'eagle', from: 'hand', t0: 4100, t1: 4700 }] });
      [0, 1].forEach(i => out.push({ role: 'lictor', back: 1.7 * (i + 1), across: 0, spec: { kind: 'lictor', skin: i ? '#b88358' : '#c8946a', hair: '#2a1e16', cloth: '#a8302a' }, items: [{ k: 'fasces', from: 'hand', t0: 4300 + i * 200, t1: 4700 + i * 200, here: true }] }));
      out.push({ role: 'noble', back: 5.1, across: 0, spec: { kind: 'toga', skin: '#b88358', hair: '#a8a49c', cloth: '#e4dcc8', border: '#7a3270' } });
    } else {
      const items = [];
      if (K.kind === 'celt') items.push({ k: 'shield', from: 'hand', t0: 4050, t1: 4400 }, { k: 'sword', from: 'hand', t0: 4420, t1: 4780 }, { k: 'torc', from: 'neck', t0: 4850, t1: 5300 });
      else { items.push({ k: K.hand, from: 'hand', t0: 4050, t1: 4450 }); items.push({ k: 'crown', crown: K.crown, from: 'head', t0: 4600, t1: 5250 }); }
      out.push({ role: 'king', back: 0, across: 0, spec: K.king, items });
      const nob = {
        hellen: () => [fine('man', { cloak: Q.pick(R, ['#7a3270', '#a8402c', '#3a4a7a']), cloth: '#e8e0d0' }), fine('elder', { cloth: '#e8e0d0', cloak: '#5c8ba4' }), fine('man', { cloak: '#5a4a3a', cloth: '#c8b890' })],
        celt: () => [fine('man', { torc: true, long: true, cloak: '#8a3a2a' }), fine('elder', { torc: true }), fine('man', { torc: true, long: true, cloak: '#a8782c' })],
        egypt: () => [{ kind: 'elder', skin: '#a8704a', hair: '#a8704a', cloth: '#f0ebe0', cloak: '#c8963c' }, fine('man', { kind: 'kilt', cloth: '#f0ebe0', collar: ['#3a6aa4', '#d6a445'] }), { kind: 'elder', skin: '#986040', hair: '#986040', cloth: '#ece4d4' }],
        carthage: () => [fine('elder', { cloth: '#e8e0d0', hat: ['cap', '#7a3a6a'] }), { kind: 'elder', skin: '#b07a52', hair: '#b07a52', cloth: '#f0ebe0' }, fine('elder', { cloth: '#3a4a7a', hat: ['cap', '#e8e0d0'] })],
        parthia: () => [fine('man', { hat: ['phrygian', '#e8dcc0'], cloth: '#3a4a8a', legs: '#5a4a3a' }), fine('man', { hat: ['phrygian', '#a8302a'], cloth: '#c89038', legs: '#3a3a5a' }), fine('elder', {})],
        armenia: () => [fine('man', { hat: ['phrygian', '#e8dcc0'], cloth: '#6a8a2a', legs: '#5a4a3a' }), fine('elder', {}), fine('man', { hat: ['phrygian', '#a8302a'], cloth: '#7a3a6a', legs: '#3a3a5a' })],
      }[K.kind] || (() => [fine('man'), fine('elder'), fine('man')]);
      const N = nob();
      out.push({ role: 'noble', back: 1.7, across: 0, spec: N[0] }, { role: 'noble', back: 3.4, across: 0, spec: N[1] }, { role: 'noble', back: 5.1, across: 0, spec: N[2] });   // in file behind him (abreast they would hide each other on the slant)
    }
    out.forEach((m, i) => { m.kneelAt = m.role === 'king' ? TL.kneel : TL.kneel + 140 + i * 130; m.stagger = i === 0 ? 0 : i % 2 ? 0.78 : -0.78; });
    return out;
  }
  function generalOf(you) {
    const L = Q.leaders(you).find(l => l.lead).spec;
    if (you === 'rome') return { kind: 'man', skin: '#c8946a', hair: '#3a2a1e', cloth: '#c8a050', cloak: '#a8302a', hat: ['helm', '#d0d0c8', '#c83a2a'] };
    if (you === 'carthage') return { kind: 'man', skin: '#b07a52', hair: '#1e1612', cloth: '#c8a050', cloak: '#7a3a6a', beard: '#1e1612', hat: ['helm', '#e0b040', '#ece4d0'] };
    if (you === 'macedon' || you === 'pontic') return Object.assign({}, L, { cloth: '#d8c8a0' });
    return Object.assign({}, L, { hold: null });
  }

  function build(you, fallen) {
    const node = townOf(fallen), land = II.siegeScene.landOf(node);
    const VA = viewGate(townCam(fallen, node, land, SW, 440)), VB = viewPlain(townCam(fallen, node, land, SW * 2, 600));
    const R = rng(97), F = Q.folkOf(fallen), roster = Q.unitsOf(you).foot.filter(u => u.cls !== 'elephant'), heavy = { cls: 'heavy', tier: 3 };
    const kindOf = u => (u.cls === 'arc' || u.cls === 'bellybow' ? 'arc' : u.cls === 'light' ? 'light' : 'heavy');
    // your men at the gate's mouth, either side, facing it
    const guard = [];
    [4.4, 5.6, 6.8].forEach((x, i) => { guard.push({ x: -x, d: -1.55 - i * 0.04, face: 1, u: heavy, k: 'heavy', phase: R() }); guard.push({ x, d: -1.55 - i * 0.04, face: -1, u: heavy, k: 'heavy', phase: R() }); });
    // your men lining the way either side, facing it; a gap where the general receives the king
    const lines = [], stakes = [];
    for (let s = 4.2, n = 0; s < 60; s += 1.55, n++) [-1, 1].forEach(sd => {
      if (s > S_STOP - 6.6 && s < S_GEN + 6.0) return;
      const p = onRoad(s, sd * 2.6); lines.push({ x: p.x, d: p.d, face: -sd, u: heavy, k: 'heavy', phase: R() });
      if (n % 3 === 1) { const q = onRoad(s + 0.78, sd * 2.6); stakes.push({ x: q.x, d: q.d, seed: R() }); }   // a torch on its stake, every third gap
    });
    // the army in its blocks either side, all facing the way, each block one kind of man under its standard
    const blocks = [], gen = onRoad(S_GEN, 0), mid = onRoad((S_GEN + S_STOP) / 2, 0);
    for (let i = 0; ; i++) {
      const d = -4.2 - i * 1.5; if (VB.P(0, d).Y > SH + 30) break;
      for (let j = 0; ; j++) {
        const x0 = -60 + j * 1.15 + (i % 2) * 0.57; if (x0 > 60) break;
        const loose = you === 'gaul' || cultureOf(you) === 'celtic', x = x0 + (hash(i * 17, j * 29) - 0.5) * (loose ? 0.9 : 0.22), dj = d + (hash(i * 31, j * 7) - 0.5) * (loose ? 0.9 : 0.25);
        if (loose && hash(i * 7 + 3, j * 11) < 0.12) continue;
        const q = VB.P(x, d); if (q.X < -14 || q.X > SW + 14) continue;
        const o = offRoad(x, d);
        if (o.dist < 5.0) continue;                                              // the way and its lines
        if (Math.hypot(x - mid.x, (d - mid.d) * 1.25) < 9.5 || (d < mid.d && Math.abs(x - mid.x) < 9)) continue;   // the ground of the meeting, open toward us
        const lane = ((x + 60) % 11.5 + 11.5) % 11.5, key = Math.floor((x + 60) / 11.5) * 7 + Math.floor(-d / 9);
        if (lane < 2.2) continue;
        const u = Q.weighted(rng(key * 13 + 5), roster), cav = Math.abs(x0) > 33.5;   // the horse on the far flanks, in looser order
        if (cav && (j % 2 || i % 2)) continue;
        blocks.push({ x, d: dj, face: -o.side, u, k: cav ? 'cav' : kindOf(u), key, phase: hash(i * 131 + j, 7), coat: Math.floor(hash(i, j * 3) * 6) });
      }
    }
    const near = new Map();
    blocks.forEach(b => { const o = offRoad(b.x, b.d).dist - b.d * 0.01; if (!near.has(b.key) || o < near.get(b.key).o) near.set(b.key, { b, o }); });
    near.forEach(({ b }) => { b.std = true; });
    // the king's party; your general, his standard-bearer, his guard, two with torches
    const party = partyOf(fallen), at = (s, a) => onRoad(s, a);
    // (along the slant: each a step on, so none hides another; the torches a few paces back, over their heads)
    const staff = [{ role: 'std', p: at(S_GEN + 1.6, 0), face: -1 }, { role: 'guard', p: at(S_GEN + 3.2, 0), face: -1 }, { role: 'guard', p: at(S_GEN + 4.8, 0), face: -1 }];
    const torches = [at(S_STOP + 1.1, 3.4), at(S_STOP - 3.2, 3.4)].map((p, i) => ({ p, spec: Object.assign(folkSpec(R, Q.folkOf(you), 'man'), { hold: 'torch', arms: 'up' }), face: i ? 1 : -1 }));
    // their people on the walls, silent; a few torches
    const folk = [];
    for (let x = -60; x <= 60; x += 1.35 + R() * 0.5) {
      if (Math.abs(x) < 10.2 || R() < 0.12) continue;
      const roll = R(), kind = roll < 0.4 ? 'man' : roll < 0.75 ? 'woman' : roll < 0.9 ? 'elder' : 'child', spec = folkSpec(R, F, kind), f = { x, d: 1.0, face: x < gen.x ? 1 : -1, spec };
      if (kind === 'man' && folk.filter(o => o.torch).length < 5 && R() < 0.16) { f.torch = true; f.spec = Object.assign({}, spec, { hold: 'torch' }); }
      if (kind === 'woman' && R() < 0.3) f.spec = Object.assign({}, spec, { arms: 'half' });
      folk.push(f);
    }
    const keepers = [0, 1].map(() => folkSpec(R, F, 'man')), town = node ? node.name : nameOf(fallen, true);
    return { you, fallen, node, land, town, VA, VB, C: VA.cam.S.C, guard, lines, stakes, blocks, party, staff, torches, folk, keepers, gen: generalOf(you),
      words: words(you, fallen, town), wl: II.scene.weatherLook('clear', 'none'), cv: canvas(SW, SH) };
  }

  async function bake(S) {
    [S.VA, S.VB].forEach(Vw => {
      const T = bakeTown(Vw, S), bg = canvas(SW, SH), g = bg.getContext('2d'); g.imageSmoothingEnabled = false;
      paintSky(g, Vw.HZ);
      paintField(g, Vw, S);
      g.drawImage(T.back, 0, Vw.OY);
      const fr = canvas(SW, SH); fr.getContext('2d').drawImage(T.front, 0, Vw.OY);
      Vw.bg = bg; Vw.fr = fr; Vw.mask = { cv: T.mask.cv, X: T.mask.X, Y: T.mask.Y + Vw.OY };
      if (Vw.N === 2) gateGlow(fr, Vw);
    });
    S.pass = canvas(SW, SH); S.shade = canvas(SW, SH);
    [S.VA, S.VB].forEach(Vw => { const c = canvas(SW, SH), g = c.getContext('2d'); g.fillStyle = '#1a1020';
      S.guard.concat(S.lines, S.blocks, S.stakes).forEach(b => { const p = Vw.P(b.x, b.d); if (p.Y > SH + 60 || p.X < -60 || p.X > SW + 60) return; shadowAt(g, p.X, p.Y, (b.u ? 1.8 : 2.3) * PXM * p.s, p.s); });
      Vw.armyShade = c; });
  }
  /** A figure's shadow laid long to the left by the low sun on the right (and a little back). */
  function shadowAt(g, X, Y, h, s) { const L = Math.round(h * 1.5), w = Math.max(1, Math.round(s * 3)); X = Math.round(X); Y = Math.round(Y); for (let i = 0; i < L; i++) g.fillRect(X - i - 1, Y - Math.round(i * 0.1), i < 2 ? w * 2 : w, 1); }
  /** The plain's view of the open gate: its passage dark, the street beyond warm with lamps. */
  function gateGlow(fr, Vw) {
    const g = fr.getContext('2d'), a = Vw.P(-2.3, 0), b = Vw.P(2.3, 0), top = Vw.P(0, 0, 6.6).Y, img = g.getImageData(Math.floor(a.X), Math.floor(top), Math.ceil(b.X - a.X) + 1, Math.ceil(a.Y - top) + 1), d = img.data, w = img.width, h = img.height;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4; if (d[o + 3] === 0 || d[o] + d[o + 1] + d[o + 2] > 120) continue;
      const u = y / h, mid = 1 - Math.abs(x - w / 2) / (w / 2), c = rgbOf(mixc('#1a1410', u > 0.55 ? '#6a4630' : '#a8683c', Math.max(0, mid - 0.25) * (u > 0.3 && u < 0.8 ? 1 : 0.4)));
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2];
    }
    g.putImageData(img, Math.floor(a.X), Math.floor(top));
  }

  // ── the procession at t ───────────────────────────────────────────────────────────────────────────────────────
  /** How far along the way the king is (m from the wall's face; − still in the passage). The first cut elides his walk. */
  const kingS = t => (t < TL.cut1 ? -1.6 + V * Math.max(0, t - TL.walk) / 1000 : S_STOP - V * Math.max(0, TL.stop - t) / 1000);
  // (coming straight at us they walk staggered, else each would hide the next; on the slant, in file)
  function memberAt(m, t) { const s = kingS(t) - m.back, st = (m.stagger || 0) * Math.max(0, Math.min(1, (ROAD.L1 + 2 - s) / 2)), p = onRoad(s, m.across + st); return { x: p.x, d: p.d, s, moving: t < TL.stop && t >= TL.walk }; }
  const kneelK = (t, t0) => (t < t0 ? 0 : t < t0 + 110 ? 2 : t < t0 + 220 ? 4 : 5);

  // ── a frame ─────────────────────────────────────────────────────────────────────────────────────────────────
  function draw(S, t) {
    const Vw = t < TL.cut1 ? S.VA : S.VB, g = S.cv.getContext('2d'), step = Math.floor(t / 230) % 2, lights = [];
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.globalCompositeOperation = 'source-over';
    g.drawImage(Vw.bg, 0, 0);
    // on the walk behind the parapet: their people, silent; over the gate their standard, and in the end your men and yours
    S.folk.forEach(f => {
      const p = Vw.P(f.x, f.d, Vw.cam.S.walkH + (f.spec.kind === 'child' ? 0.5 : 0.25));   // (the walk behind the parapet, or up behind a palisade's stakes)
      if (p.X < -10 || p.X > SW + 10) return;
      if (Vw.N === 1) { const P1 = Q.person(Object.assign({}, f.spec, f.torch ? { arms: 'up' } : {})); Q.drawPerson(g, P1, p.X, p.Y, f.face, 0); if (f.torch) lights.push(Q.handAt(P1, p.X, p.Y, f.face, 0).concat(['torch'])); }
      else { folkTiny(g, p.X, p.Y, (f.spec.kind === 'child' ? 1.2 : 1.7) * p.s * PXM, f.spec); if (f.torch) { px(g, Math.round(p.X) + 1, Math.round(p.Y - 1.9 * p.s * PXM), 1, 3, '#4a3018'); lights.push([Math.round(p.X) + 1, Math.round(p.Y - 2.1 * p.s * PXM), 'small']); } }
    });
    gateTop(g, S, Vw, t);
    g.drawImage(Vw.fr, 0, 0);
    if (Vw.N === 1) passage(g, S, Vw, t, lights);
    // the field: everyone by his row; the shadows first, on their own layer
    const figs = [], put = (x, d, h, fn) => { const p = Vw.P(x, d); if (p.X < -40 || p.X > SW + 40 || p.Y > SH + 60) return; figs.push({ Y: p.Y, X: p.X, s: p.s, h, fn }); };
    const gen = onRoad(S_GEN, 0), plain = Vw.N === 2;
    const cheerAt = (x, d, ph) => TL.cheer + Math.hypot(x - gen.x, d - gen.d) * 16 + ph * 180;
    const army = b => put(b.x, b.d, 0, (X, Y, p) => {
      const on = t >= cheerAt(b.x, b.d, b.phase), bt = Math.floor((t - cheerAt(b.x, b.d, b.phase)) / 270) % 2 === 0;
      if (!plain) { Q.soldier(g, S.you, b.u.cls, X, Y, { tier: b.u.tier, look: b.u.look, face: b.face, std: b.std ? 'unit' : null, frame: on ? Q.cheerFrame(b.u.cls, bt ? 1 : 0) : 'stand', up: on && bt ? 1 : 0 }); return; }
      const h = 1.78 * p.s * PXM, sp = b.k === 'cav' ? horseman(S.you, h, on && bt ? 'up' : 'stand', b.face, b.coat) : trooper(S.you, b.k, h, on && bt ? 'up' : 'stand', b.face, b.std);
      g.drawImage(sp.cv, X - sp.ox, Y - sp.oy - (on && bt && b.k !== 'cav' ? (h > 22 ? 2 : h > 12 ? 1 : 0) : 0));
    });
    S.guard.forEach(army); S.lines.forEach(army); S.blocks.forEach(army);
    put(gen.x, gen.d, 1.8, (X, Y) => {
      const armed = t >= TL.sword, gesture = t >= TL.accept && !armed;
      const p = Q.person(Object.assign({}, S.gen, { arms: armed ? (t < TL.sword + 220 ? 'forward' : 'up') : gesture ? 'forward' : 'down', hold: null }));
      Q.drawPerson(g, p, X, Y, -1, 0);
      if (armed) { const a = t < TL.sword + 220 ? -0.7 : -Math.PI / 2 + 0.3, tip = Q.sword(g, Q.handAt(p, X, Y, -1, 0), a, -1); if (t > TL.sword + 220 && t < TL.sword + 620) lights.push([tip[0], tip[1], 'glint']); }
    });
    S.staff.forEach(m => put(m.p.x, m.p.d, 1.8, (X, Y) => {
      const on = t >= TL.cheer, bt = Math.floor(t / 280) % 2;
      Q.soldier(g, S.you, 'heavy', X, Y, { tier: 3, face: m.face, std: m.role === 'std' ? 'command' : null, frame: on && m.role !== 'std' ? Q.cheerFrame('heavy', bt) : 'stand', up: on ? bt : 0 });
    }));
    S.torches.forEach(m => put(m.p.x, m.p.d, 1.8, (X, Y) => { const P1 = Q.person(m.spec); Q.drawPerson(g, P1, X, Y, m.face, 0); lights.push(Q.handAt(P1, X, Y, m.face, 0).concat(['pool'])); }));   // (their light a warm pool over the kneeling)
    if (plain) { const q = Vw.P(0, 0, 2.2); lights.push([Math.round(q.X), Math.round(q.Y), 'gate']); }
    S.party.forEach(m => { const at = memberAt(m, t); if (at.d > 0) return; put(at.x, at.d, 1.8, (X, Y) => member(g, S, m, at, X, Y, t, step)); });
    S.stakes.forEach(k => put(k.x, k.d, 0, (X, Y, p) => { const m = p.s * PXM, hgt = Math.round(2.2 * m); px(g, X, Y - hgt, 1, hgt, '#3a2818'); if (m > 9) px(g, X - 1, Y - hgt, 3, 1, '#5a4030'); lights.push([X, Y - hgt - 1, m > 9 ? 'torch' : 'small']); }));
    [-3.05, 3.05].forEach(x => put(x, -1.6, 1.1, (X, Y, p) => { brazier(g, X, Y, p.s); lights.push([X, Y - Math.round(15 * p.s), plain ? 'smallfire' : 'fire']); }));
    figs.sort((a, b) => a.Y - b.Y || a.X - b.X);
    const sh = S.shade.getContext('2d'); sh.setTransform(1, 0, 0, 1, 0, 0); sh.clearRect(0, 0, SW, SH); sh.fillStyle = '#1a1020';
    sh.drawImage(Vw.armyShade, 0, 0);
    figs.forEach(f => { if (f.h) shadowAt(sh, f.X, f.Y, f.h * PXM * f.s, f.s); });
    g.globalAlpha = 0.3; g.drawImage(S.shade, 0, 0); g.globalAlpha = 1;
    figs.forEach(f => f.fn(Math.round(f.X), Math.round(f.Y), f));
    // the hour's light over it all; the low sun's warmth from the right; then what burns
    II.scene.drawAtmosphere(g, { width: SW, height: SH, horizonY: Vw.HZ, sky: S.wl.sky, light: 'dusk', ambient: S.wl.ambient });
    const sun = g.createLinearGradient(SW, 0, 0, 0); sun.addColorStop(0, 'rgba(255,170,90,0.13)'); sun.addColorStop(0.6, 'rgba(255,170,90,0.03)'); sun.addColorStop(1, 'rgba(60,70,110,0.08)');
    g.fillStyle = sun; g.fillRect(0, Vw.HZ, SW, SH);
    const vg = g.createRadialGradient(SW * 0.5, SH * 0.52, 240, SW * 0.5, SH * 0.52, 640); vg.addColorStop(0, 'rgba(24,12,28,0)'); vg.addColorStop(1, 'rgba(24,12,28,0.38)');
    g.fillStyle = vg; g.fillRect(0, 0, SW, SH);
    g.globalCompositeOperation = 'lighter';
    lights.forEach(([x, y, k]) => { if (k === 'glint') return; const r = { fire: 30, smallfire: 14, pass: 26, torch: 14, small: 6, pool: 34, gate: 22 }[k] || 12, a = { fire: 0.36, smallfire: 0.3, pass: 0.3, torch: 0.28, small: 0.3, pool: 0.3, gate: 0.32 }[k] || 0.26; Q.glow(g, x, y - 2, r, a); });
    g.globalCompositeOperation = 'source-over';
    lights.forEach(([x, y, k]) => {
      if (k === 'glint') { const a = 1 - (t - TL.sword - 220) / 400; g.globalAlpha = Math.max(0, a); px(g, x, y - 3, 1, 7, '#fffbe8'); px(g, x - 3, y, 7, 1, '#fffbe8'); px(g, x - 1, y - 1, 3, 3, '#ffffff'); g.globalAlpha = 1; return; }
      if (k === 'small' || k === 'smallfire') { px(g, x, y - 1, 1, 2, '#ffd070'); px(g, x, y - 2, 1, 1, '#fff0a0'); if (k === 'smallfire') { px(g, x - 1, y, 3, 1, '#f08a2a'); } return; }
      if (k !== 'pass' && k !== 'gate') Q.flames(g, x, y, t + x * 7, k === 'fire');
    });
    return S.cv;
  }

  /** One of the king's party out on the field at its place: walking, stopping, kneeling, laying down what it carries. */
  function member(g, S, m, at, X, Y, t, step) {
    const K = kneelK(t, m.kneelAt), walking = at.moving && K === 0, lift = walking && step ? 1 : 0, items = m.items || [], royal = royalOf(S.fallen);
    let spec = Object.assign({}, m.spec, { stride: walking && step === 0 });
    const holding = items.filter(it => it.from === 'hand' && t < it.t0), moving = items.find(it => t >= it.t0 && t < it.t1), laid = items.filter(it => t >= it.t1);
    const crownOff = items.some(it => it.from === 'head' && t >= it.t0 + 260), torcOff = items.some(it => it.from === 'neck' && t >= it.t0 + 160);
    if (crownOff) spec.hat = null;
    if (torcOff) spec.torc = false;
    const reaching = moving && ((moving.from === 'head' && t < moving.t0 + 260) || (moving.from === 'neck' && t < moving.t0 + 160));
    spec.arms = reaching ? 'up' : moving ? 'forward' : holding.length ? (m.role === 'lictor' || holding[0].k === 'shield' ? 'half' : 'forward') : 'down';
    if (m.role === 'lictor') spec.hold = null;
    const p = Q.person(Object.assign(spec, K === 5 ? { kneel: true } : {}));
    const spot = i => (items[i] && items[i].here ? [X + 3, Y + 3] : [X + 9 + i * 4, Y + 1 + (i % 2)]);
    laid.forEach(it => drawLaid(g, it, spot(items.indexOf(it)), S));
    if (K > 0 && K < 5) crouch(g, p, X, Y, 1, K); else Q.drawPerson(g, p, X, Y, 1, lift);
    if (royal.crown && royal.crown[0] === 'armtiara' && m.role === 'king' && !crownOff) crownAt(g, royal.crown, X, Y + (K === 5 ? 5 : K) - lift, 1);
    const hand = Q.handAt(p, X, Y, 1, lift);
    holding.forEach(it => drawHeld(g, it, hand, S));
    if (!moving) return;
    const u = Math.max(0, Math.min(1, (t - moving.t0) / (moving.t1 - moving.t0))), to = spot(items.indexOf(moving));
    if (moving.from === 'head') {
      if (t >= moving.t0 + 260) { const v = ease((t - moving.t0 - 260) / (moving.t1 - moving.t0 - 260)), low = CROWN_LOW[moving.crown[0]] || 10;
        const fy0 = Y + (K === 5 ? 5 : 0), fy1 = to[1] + (29 - low) - 1, fx = X + (to[0] - 4 - X) * v, fy = fy0 + (fy1 - fy0) * v - Math.sin(v * Math.PI) * 4;
        if (v < 0.92 || moving.crown[0] !== 'diadem') crownAt(g, moving.crown, fx, fy, 1); else drawLaid(g, moving, to, S); }
    } else if (moving.from === 'neck') { if (t >= moving.t0 + 160) item(g, 'torc', hand[0] + (to[0] - hand[0]) * ease(u), hand[1] + (to[1] - hand[1]) * ease(u), 1, false); }
    else { const v = ease(u), hx = hand[0] + (to[0] - hand[0]) * v, hy = hand[1] + (to[1] - hand[1]) * v - Math.sin(v * Math.PI) * 2; if (v < 0.75) drawHeld(g, moving, [hx, hy], S); else drawLaid(g, moving, [Math.round(hx), Math.round(hy)], S); }
  }
  function drawHeld(g, it, hand, S) {
    if (it.k === 'shield') { item(g, 'shield', hand[0] + 1, hand[1] + 5, 1, false, S.fallen); return; }
    item(g, it.k, hand[0], hand[1], 1, false, S.fallen);
  }
  function drawLaid(g, it, at, S) {
    if (it.k === 'crown') { const c = it.crown; if (c[0] === 'diadem') { item(g, c[1] === '#f4f0e4' ? 'diademLaid' : 'diademGold', at[0], at[1], 1, true); return; } crownAt(g, c, at[0] - 4, at[1] + (29 - (CROWN_LOW[c[0]] || 10)) - 1, 1); return; }
    item(g, it.k, at[0], at[1], 1, true, S.fallen);
  }
  function brazier(g, x, foot, s) {
    if (s < 0.75) { px(g, x - 1, foot - 6, 1, 6, '#3a2c22'); px(g, x + 1, foot - 6, 1, 6, '#3a2c22'); px(g, x - 3, foot - 7, 7, 1, '#a87a34'); return; }
    [[-5, 0], [0, 0], [5, 0]].forEach(([dx]) => { for (let i = 0; i < 12; i++) px(g, x + dx * (1 - i / 14), foot - i, 1, 1, '#3a2c22'); });
    px(g, x - 6, foot - 15, 13, 3, '#a87a34'); px(g, x - 5, foot - 12, 11, 1, '#6a4a20'); px(g, x - 6, foot - 15, 13, 1, '#d0a050');
  }

  // ── the gate's passage, close: the street beyond, the floor in flagstones, torches on its walls, who waits in it, the
  //    leaves swinging in on their hinges, pulled by two of its men ─────────────────────────────────────────────────
  function passage(g, S, Vw, t, lights) {
    const c = S.pass.getContext('2d'), M = Vw.mask, ss = Vw.cam.S, gw = ss.GWm / 2, gh = Math.min(5.6, ss.WHm - 2), P = Vw.P;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(M.X - 2, M.Y - 2, M.cv.width + 4, M.cv.height + 4); c.imageSmoothingEnabled = false;
    const a0 = P(-gw, 0), a1 = P(gw, 0), b0 = P(-gw, DP), b1 = P(gw, DP), bt = P(0, DP, gh);
    // the street beyond, in the last light: the far side's houses dark, a lamp in a door and a window
    for (let y = M.Y; y < b0.Y; y++) { const u = (y - M.Y) / Math.max(1, b0.Y - M.Y); px(c, M.X, y, M.cv.width, 1, mixc('#4a3c58', '#9a6448', u)); }
    px(c, Math.round(b0.X) - 3, Math.round(bt.Y) + 2, 16, Math.round(b0.Y - bt.Y) - 2, '#2e2224'); px(c, Math.round(b1.X) - 15, Math.round(bt.Y) + 10, 18, Math.round(b0.Y - bt.Y) - 10, '#262022');
    px(c, Math.round(b0.X) + 3, Math.round(b0.Y) - 9, 3, 7, '#e8a050'); px(c, Math.round(b0.X) + 4, Math.round(b0.Y) - 8, 1, 5, '#ffd080'); px(c, Math.round(b1.X) - 8, Math.round(b0.Y) - 17, 2, 2, '#f0b860');
    px(c, M.X, Math.round(b0.Y) - 1, M.cv.width, 2, '#5a4436');
    // the vault's walls, and its floor of flagstones running in, warmed by the torches and the street's lamp
    for (let y = Math.round(b0.Y); y < Math.round(a0.Y); y++) {
      const u = (y - b0.Y) / (a0.Y - b0.Y), xl = b0.X + (a0.X - b0.X) * u, xr = b1.X + (a1.X - b1.X) * u, warm = Math.max(0, 1 - Math.abs(u - 0.45) * 2.2);
      px(c, M.X, y, Math.round(xl - M.X), 1, '#181210'); px(c, Math.round(xr), y, M.X + M.cv.width - Math.round(xr), 1, '#181210');
      const d = DP * (1 - u), row = Math.floor(d / 1.1), seam = Math.abs(d / 1.1 - Math.round(d / 1.1)) < 0.03 + u * 0.03 && hash(row, 3) < 0.7;
      for (let X = Math.round(xl); X < Math.round(xr); X++) {
        const xm = (X - (xl + xr) / 2) / ((xr - xl) / (2 * gw)), cs = Math.abs(((xm + 4 + (row % 2) * 0.55) / 1.1) % 1) < 0.05;
        px(c, X, y, 1, 1, mixc(seam || cs ? '#241a14' : '#34281f', '#8a6444', warm * 0.6 * (seam || cs ? 0.5 : 1) + (hash(row, Math.floor(xm * 0.9 + 4)) - 0.5) * 0.08 + u * 0.12));
      }
    }
    for (let y = M.Y; y < Math.round(b0.Y); y++) { px(c, M.X, y, Math.round(b0.X - M.X), 1, '#161010'); px(c, Math.round(b1.X), y, M.X + M.cv.width - Math.round(b1.X), 1, '#161010'); }
    [P(-gw + 0.05, 3.2, 2.7), P(gw - 0.05, 3.2, 2.7)].forEach((p, i) => { const X = Math.round(p.X) + (i ? -2 : 1); px(c, X, Math.round(p.Y), 1, 5, '#4a3018'); lights.push([X, Math.round(p.Y), 'torch']); });
    // who is in it: the king's party waiting and coming out; the two at the leaves
    const th = 84 * ease((t - TL.open0) / (TL.open - TL.open0)) * Math.PI / 180, inside = [];   // shut, then swung in on its hinges
    S.party.forEach(m => { const at = memberAt(m, t); if (at.d <= 0) return; inside.push({ d: at.d, fn: () => {
      const p = P(at.x, at.d), mv = at.moving, lift = mv && Math.floor(t / 230) % 2 ? 1 : 0, holds = (m.items || []).filter(it => it.from === 'hand');
      const spec = Object.assign({}, m.spec, { stride: mv && Math.floor(t / 230) % 2 === 0, arms: holds.length ? (m.role === 'lictor' || holds[0].k === 'shield' ? 'half' : 'forward') : 'down' });
      if (m.role === 'lictor') spec.hold = null;
      const P1 = Q.person(spec); Q.drawPerson(c, P1, p.X, p.Y, 1, lift);
      const royal = royalOf(S.fallen); if (royal.crown && royal.crown[0] === 'armtiara' && m.role === 'king') crownAt(c, royal.crown, p.X, p.Y - lift, 1);
      const hand = Q.handAt(P1, p.X, p.Y, 1, lift); holds.forEach(it => drawHeld(c, it, hand, S)); } }); });
    [-1, 1].forEach((sd, i) => {
      const ex = sd * (gw - gw * Math.cos(th)), ed = gw * Math.sin(th), pull = t < TL.open + 100;
      const kx = pull ? ex - sd * 0.3 : sd * (gw - 0.5), kd = ed + 0.42;
      inside.push({ d: kd, fn: () => { const p = P(kx, kd); Q.drawPerson(c, Q.person(Object.assign({}, S.keepers[i], { arms: pull ? 'forward' : 'down' })), p.X, p.Y, -sd, 0); } });
    });
    inside.sort((a, b) => b.d - a.d).forEach(f => f.fn());
    // the leaves, their outer faces toward us: planks, iron bands and studs, foreshortened as they swing
    const K0 = II.siegeTown.kit.K.base, tb = K0.timber, iron = K0.iron;
    [-1, 1].forEach(sd => {
      const hingeX = sd * gw, edgeX = sd * (gw - gw * Math.cos(th)), edgeD = gw * Math.sin(th);
      const Hb = P(hingeX, 0), Eb = P(edgeX, edgeD), Ht = P(hingeX, 0, gh), Et = P(edgeX, edgeD, gh);
      const x0 = Math.min(Hb.X, Eb.X), x1 = Math.max(Hb.X, Eb.X);
      for (let X = Math.floor(x0); X <= Math.ceil(x1); X++) {
        const u = (X - Hb.X) / ((Eb.X - Hb.X) || 1); if (u < 0 || u > 1) continue;
        const yb = Hb.Y + (Eb.Y - Hb.Y) * u, yr = Ht.Y + (Et.Y - Ht.Y) * u, yt = yr - 14 * Math.sqrt(Math.max(0, 1 - (1 - u) * (1 - u))), plank = Math.floor(u * 7), edge = u > 0.92;   // (its top arched to fill the arch when shut)
        px(c, X, Math.round(yt), 1, Math.round(yb - yt), edge ? tb[3] : plank % 2 ? tb[2] : tb[1]);
        [0.22, 0.75].forEach(k => px(c, X, Math.round(yr + (yb - yr) * k), 1, 2, iron[2]));   // the iron bands, straight across the planks
        if (X % 4 === 0) [0.22, 0.75].forEach(k => px(c, X, Math.round(yr + (yb - yr) * k), 1, 1, iron[3]));
      }
    });
    lights.push([Math.round(P(0, DP).X), Math.round(P(0, DP).Y) - 10, 'pass']);
    c.globalCompositeOperation = 'destination-in'; c.drawImage(M.cv, M.X, M.Y); c.globalCompositeOperation = 'source-over';
    g.drawImage(S.pass, M.X, M.Y, M.cv.width, M.cv.height, M.X, M.Y, M.cv.width, M.cv.height);
  }

  // ── over the gate: their standard in its socket; then one of yours lifts it out, leans it toward himself and lowers it
  //    out of sight, while two more push yours up about its foot until it stands and the wind takes it ───────────────
  function gateTop(g, S, Vw, t) {
    const walk = Vw.cam.S.walkH, dd = 0.85, m = Vw.P(0, dd).s * PXM, theirs = Vw.P(0.95, dd, walk), mine = Vw.P(-0.95, dd, walk), three = t >= TL.cut2;
    if (!three || t < TL.gone) {
      const lift = !three || t < TL.lift ? 0 : Math.min(1, (t - TL.lift) / (TL.tilt - TL.lift)) * 0.4 * m;
      const tilt = !three || t < TL.tilt ? 0 : ease((t - TL.tilt) / (TL.lower - TL.tilt)) * 1.2;
      const down = !three || t < TL.lower ? 0 : ease((t - TL.lower) / (TL.gone - TL.lower)) * 5.5 * m;
      const fill = !three || t < TL.tilt ? 1 : Math.max(0, 1 - tilt * 1.4), grip = 1.7 * m;
      const pv = [theirs.X, theirs.Y - lift - grip + down], base = [pv[0] - Math.sin(tilt) * grip, pv[1] + Math.cos(tilt) * grip];
      standard(g, S.fallen, base, m, 4.6, tilt, fill, t, 1.3);
    }
    if (three && t >= TL.raise) {
      const u = ease((t - TL.raise) / (TL.raised - TL.raise)), settle = t > TL.raised ? Math.sin((t - TL.raised) / 90) * Math.exp(-(t - TL.raised) / 260) * 0.05 : 0;
      const ang = -1.45 * (1 - u) + settle, fill = t < TL.raised - 250 ? 0 : Math.min(1, (t - TL.raised + 250) / 900);
      standard(g, S.you, [mine.X, mine.Y], m, 8.4, ang, fill, t, 0.4, 1.55);
    }
    if (!three) return;
    const cheer = t >= TL.cheer, bt = Math.floor(t / 290) % 2;
    [[2.05, -1, t >= TL.lift && t < TL.gone], [-2.15, 1, t >= TL.raise && t < TL.raised], [-0.15, -1, t >= TL.raise && t < TL.raised]].forEach(([x, face, busy], i) => {
      const p = Vw.P(x, dd + 0.15, walk), up = cheer ? (i % 2 ? 1 - bt : bt) : busy ? Math.floor(t / 260 + i) % 2 : 0;
      if (Vw.N === 1) Q.soldier(g, S.you, 'heavy', p.X, p.Y + 1, { tier: 3, face, frame: cheer ? Q.cheerFrame('heavy', up) : busy ? 'atk0' : 'stand', up: cheer ? up : 0 });
      else { const sp = trooper(S.you, 'heavy', 1.78 * m, cheer || busy ? (up ? 'up' : 'stand') : 'stand', face); g.drawImage(sp.cv, Math.round(p.X) - sp.ox, Math.round(p.Y) + 1 - sp.oy - (cheer && up ? 1 : 0)); }
    });
  }

  // ── the camera: each shot one whole-number zoom, held still ─────────────────────────────────────────────────
  const shotAt = t => (t < TL.cut1 ? 1 : t < TL.cut2 ? 2 : 3);
  function camera(S, t, cw, ch) {
    const shot = shotAt(t), floorK = Math.max(cw / SW, ch / SH), k = Math.max(Math.ceil(floorK), Math.round(cw / SHOT_W[shot]));
    const vw = cw / k, vh = ch / k, fit = (top, bot, bias) => (vh >= bot - top ? top - (vh - (bot - top)) * bias : bot - vh);
    let x, y;
    if (shot === 1) { const A = S.VA; x = SW / 2 - vw / 2; y = fit(A.P(0, 0.85, A.cam.S.walkH + 4.6).Y - 5, A.P(0, -1.6).Y + 3, 0.5); }   // the gate, their standard over it, the king coming out
    else if (shot === 2) { const B = S.VB, k0 = B.P(onRoad(S_STOP, 0).x, onRoad(S_STOP, 0).d), g0 = B.P(onRoad(S_GEN, 0).x, onRoad(S_GEN, 0).d);
      x = (k0.X + g0.X) / 2 + 4 - vw / 2; y = fit(k0.Y - 46, g0.Y + 14, 0.75); }                                                   // the king at the general's feet
    else { const B = S.VB; x = SW / 2 - vw / 2 + 12; y = fit(B.P(0, 0.85, B.cam.S.walkH + 8.4).Y - 14, B.P(onRoad(S_GEN, 0).x, onRoad(S_GEN, 0).d).Y + 22, 0.9); }   // (room to spare goes to the sky)
    x = Math.max(0, Math.min(SW - vw, x)); y = Math.max(0, Math.min(SH - vh, y));
    return { shot, k, x: Math.round(x * k), y: Math.round(y * k) };
  }

  II.cutsceneYield = { SW, SH, TL, build, bake, draw, camera, words, nameOf, royalOf, kit: { trooper, horseman }, ORDER: ['rome', 'carthage', 'gaul', 'egypt', 'macedon', 'parthia', 'pontic'],
    POWERS: ['rome', 'carthage', 'gaul', 'egypt', 'macedon', 'epirus', 'parthia', 'pontic', 'bithynia', 'attalid', 'galatia', 'cappadocia', 'seleucid', 'armenia'] };
})();
