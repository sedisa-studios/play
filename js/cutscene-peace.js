// cutscene-peace.js — Cutscenes v2: Peace, by its terms (a white peace; silver or a town, either way).
// Ported from docs/mockups/cutscenes-v2/mock-peace.js (the mock-up, kept as the record); played by js/cutscene.js,
// which loads this file on first need. Edit here from now on.
(function () {
  'use strict';
  const Q = II.cutsceneKit, { SW, SH, canvas, px, rng, lerp, ease } = Q;
  const HZ = 104, MID = 280, FOOT = 236;                       // the horizon; the canopy's middle; the leaders' feet
  const TL = { cut1: 3000, step: 3350, clasp: 4550, kneel: 3500, take: 4700, cut2: 6000, waveMs: 1.6, end: 10200, close: 10300, loop: 11500 };
  const SHOT_W = { 1: [150, 230], 2: [150, 96], 3: 480 };
  // The peace by its terms: a white peace between equals; else a victor and a vanquished, and what changes hands
  // (reparations: chests of silver; a town ceded: its key). Y / T: the two peoples' names opening a sentence, y / t
  // within one; v(side, one, many): the verb for one people or many (the Arverni).
  const SUE = (Y, T, y, t, v) => T + ' ' + v('t', 'sues', 'sue') + ' for peace, and ' + y + ' ' + v('y', 'sets', 'set') + ' the terms.';
  const BEG = (Y, T, y, t, v) => Y + ' ' + v('y', 'sues', 'sue') + ' for peace, and ' + t + ' ' + v('t', 'sets', 'set') + ' the terms.';
  const TERMS = {
    white: { title: 'Peace Concluded', s1: (Y, T) => Y + ' and ' + T + ' meet under the truce, and the terms are read.',
      s2: () => 'The oath is sworn over the fire.', s3: (Y, T, y, t) => 'Peace with ' + t + '. The war is over.' },
    'won-gold': { title: 'Peace on Our Terms', s1: SUE, s2: (Y, T, y, t, v) => T + ' ' + v('t', 'pays', 'pay') + ' for the peace in silver.',
      s3: (Y, T, y, t) => 'Peace with ' + t + ', on ' + y + "'s terms." },
    'won-town': { title: 'Peace on Our Terms', s1: SUE, s2: (Y, T, y, t, v) => T + ' ' + v('t', 'hands', 'hand') + ' over the keys of a town.',
      s3: (Y, T, y, t) => 'Peace with ' + t + ', on ' + y + "'s terms." },
    'lost-gold': { title: 'A Hard Peace', s1: BEG, s2: (Y, T, y, t, v) => Y + ' ' + v('y', 'pays', 'pay') + ' for the peace in silver.',
      s3: (Y, T, y, t) => 'Peace with ' + t + ', on their terms.' },
    'lost-town': { title: 'A Hard Peace', s1: BEG, s2: (Y, T, y, t, v) => Y + ' ' + v('y', 'hands', 'hand') + ' over the keys of a town.',
      s3: (Y, T, y, t) => 'Peace with ' + t + ', on their terms.' },
  };

  const colourOf = fid => { const m = II.mapHosts.sideOf(fid).map; return 'rgb(' + m.join(',') + ')'; };
  /** The leader and one attendant (no prop in hand) of a people's party (the square's). */
  function party(fid) {
    const L = Q.leaders(fid);
    return { lead: L.find(l => l.lead), att: L.find(l => !l.lead && !l.soldier && !l.carnyx && !l.drum && !l.fan) || null };
  }

  // ── the set: the field, the canopy and the altar ──────────────────────────────────────────────────────────────
  function fieldOpts(fid) {
    const seat = factionCapitalRegion(fid), ground = seat ? II.terrain.themeOf(II.terrain.of(seat).cover) : 'med';
    return { width: SW, height: SH, terrainType: ground === 'med' ? 'plain' : ground, sceneTerrain: ground, season: 'Summer', light: 'golden',
      seed: 9, horizonY: HZ, fieldTop: HZ + 16, fieldBottom: SH - 10 };
  }
  function canopy(g, you, them, outcome) {
    const cy = colourOf(you), ct = colourOf(them), x0 = MID - 34, x1 = MID + 34, top = FOOT - 46;
    [x0, x1].forEach(x => { px(g, x, top, 2, FOOT - top, '#5a3c22'); px(g, x - 1, top - 2, 4, 2, '#c8963c'); });
    for (let x = x0 - 3; x <= x1 + 3; x++) {                                         // the awning, its stripes in both colours
      const left = x < MID, stripe = Math.floor((x - x0) / 5) % 2, sag = Math.round(Math.abs(x - MID) / 22);
      px(g, x, top - 6 + sag, 1, 8, stripe ? (left ? cy : ct) : '#ece4d0');
      if ((x - x0) % 5 === 2) px(g, x, top + 2 + sag, 1, 2, stripe ? (left ? cy : ct) : '#ece4d0');   // the scallops
    }
    px(g, x0 - 3, top - 7, x1 - x0 + 7, 1, Q.INK);
    if (outcome !== 'white') {                                                     // the treaty table: dark wood, a red cloth, the terms on it
      px(g, MID - 10, FOOT - 9, 20, 2, '#5a3a1e'); px(g, MID - 10, FOOT - 9, 20, 1, '#7a5430');
      px(g, MID - 9, FOOT - 7, 2, 7, '#3e2814'); px(g, MID + 7, FOOT - 7, 2, 7, '#3e2814');
      px(g, MID - 10, FOOT - 7, 20, 4, '#7a2a2a'); px(g, MID - 10, FOOT - 7, 20, 1, '#5a1e1e');
      for (let x = MID - 10; x < MID + 10; x += 2) px(g, x, FOOT - 3, 1, 1, '#d8a840');
      px(g, MID - 7, FOOT - 11, 5, 2, '#c8a868'); px(g, MID - 7, FOOT - 11, 5, 1, '#e0c890'); px(g, MID - 5, FOOT - 11, 1, 2, '#8a6a3a');   // the tablets
      px(g, MID + 1, FOOT - 11, 6, 2, '#ece4d0'); px(g, MID + 6, FOOT - 11, 1, 2, '#c8b890');                                     // the scroll
      return;
    }
    // the altar: a stone block, its moulded top
    px(g, MID - 6, FOOT - 11, 12, 11, '#d8ccb0'); px(g, MID - 7, FOOT - 12, 14, 2, '#e8dcc0'); px(g, MID - 6, FOOT - 2, 12, 2, '#b8ac90');
    px(g, MID - 6, FOOT - 11, 1, 9, '#c4b89c'); px(g, MID - 3, FOOT - 7, 6, 1, '#b8ac90');
  }

  // ── the two armies, drawn up either side in ranks, the middle clear ────────────────────────────────────────────
  function armies(you, them) {
    const out = [];
    [[you, 1, 16, 206], [them, -1, 354, 544]].forEach(([fid, face, x0, x1]) => {
      const R = rng([...fid].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 3)), U = Q.unitsOf(fid);
      for (let row = 0; row < 8; row++) {
        const y = 230 + row * 10;
        let last = null;
        for (let x = x0 + (row % 2) * 8; x < x1; x += 16) {
          const u = last && R() < 0.75 ? last : Q.weighted(R, U.foot); last = u;
          out.push(Object.assign({ fid, x, y, face, phase: R(), std: R() < 0.06 ? 'unit' : null }, u));
        }
      }
      // the horse on the far flank, at the back
      [0, 1, 2].forEach(i => out.push(Object.assign({ fid, x: face > 0 ? x0 + 6 + i * 34 : x1 - 6 - i * 34, y: 222, face, phase: R() }, R() < 0.5 ? U.riders[0] : U.riders[2])));
    });
    return out;
  }

  function build(you, them, outcome) {
    return { you, them, outcome: outcome || 'white', opts: fieldOpts(you), army: armies(you, them), P: { you: party(you), them: party(them) } };
  }
  async function bake(S) {
    II.scene.prebake(S.opts);
    await II.cutsceneKit.frame();            // a frame for the card to paint; the backdrop is drawn below, at once
    const bg = canvas(SW, SH), g = bg.getContext('2d');
    g.imageSmoothingEnabled = false;
    II.scene.drawBackdrop(g, S.opts);
    canopy(g, S.you, S.them, S.outcome);
    S.bg = bg; S.cv = canvas(SW, SH);
  }

  /** A chest of silver, gold-bound, its lid back on the heaped coin (a glint once set down). */
  function chest(g, x, foot, glint) {
    px(g, x - 5, foot - 6, 11, 6, '#6a4424'); px(g, x - 5, foot - 6, 11, 1, '#8a5a30'); px(g, x - 5, foot - 3, 11, 1, '#d8b040'); px(g, x, foot - 4, 1, 2, '#f0d060');
    px(g, x - 4, foot - 8, 9, 2, '#e4e6e2'); px(g, x - 2, foot - 9, 5, 1, '#f4f6f4'); px(g, x - 6, foot - 11, 2, 6, '#5a3a1e');
    if (glint) px(g, x + 1, foot - 10, 1, 1, '#ffffff');
    px(g, x - 6, foot - 1, 13, 1, Q.INK);
  }
  /** The town's key, bronze, held out in a hand: its ring at the fist (open), the shaft, the bit hanging from its end;
   *  an ink line round it all, so it reads against anything behind it. */
  function key(g, hand, face) {
    const [hx, hy] = hand, pts = [];
    [[-1, -2], [0, -2], [1, -2], [-2, -1], [2, -1], [-2, 0], [2, 0], [-1, 1], [0, 1], [1, 1]].forEach(([dx, dy]) => pts.push([dx, dy, '#d0a040']));   // the ring
    for (let i = 3; i <= 9; i++) pts.push([i, 0, i % 2 ? '#e8c060' : '#d0a040']);                                                                // the shaft
    [[8, 1], [9, 1], [8, 2], [9, 2], [9, 3]].forEach(([dx, dy]) => pts.push([dx, dy, '#b88a34']));                                                // the bit
    const on = new Set(pts.map(([dx, dy]) => dx + ',' + dy));
    pts.forEach(([dx, dy]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([ex, ey]) => {
      const k = (dx + ex) + ',' + (dy + ey);
      if (!on.has(k) && !(dx + ex === 0 && dy + ey === -1) && !(dx + ex === 0 && dy + ey === 0) && !(dx + ex === 1 && dy + ey === -1) && !(dx + ex === -1 && dy + ey === -1) && !(dx + ex === -1 && dy + ey === 0) && !(dx + ex === 1 && dy + ey === 0)) px(g, hx + face * (dx + ex), hy + dy + ey, 1, 1, Q.INK);
    }));
    pts.forEach(([dx, dy, c]) => px(g, hx + face * dx, hy + dy, 1, 1, c));
    px(g, hx + face * 4, hy - 1, 1, 1, '#fff0b0');                                                                                              // its glint
  }

  // ── a frame at t ──────────────────────────────────────────────────────────────────────────────────────────────
  function draw(S, t) {
    const g = S.cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.globalCompositeOperation = 'source-over';
    g.drawImage(S.bg, 0, 0);
    // the leaders: in a white peace they speak in turn, then step in and clasp hands over the altar; else the victor
    // dictates and takes what is given, the vanquished stands, then kneels and gives it
    const W = S.outcome !== 'white', won = S.outcome.startsWith('won'), gold = S.outcome.endsWith('gold');
    const victor = won ? 'you' : 'them', step = Math.round(8 * ease((t - TL.step) / (TL.clasp - TL.step))), clasped = t >= TL.clasp;
    const turn = Math.floor(t / 1500) % 2, talk = n => (Math.floor(t / 420 + n) % 3 === 2 ? 'half' : 'forward'), props = [];
    [['you', 1, 0], ['them', -1, 1]].forEach(([k, face, n]) => {
      const fid = S[k], P = S.P[k], wins = !W || k === victor, loses = W && k !== victor;
      // the standard: the victor's high; the vanquished's lowered from the moment he kneels
      Q.soldier(g, fid, 'heavy', MID - face * 58, FOOT, { face, std: loses && t >= TL.kneel ? null : 'command', tier: 3,
        frame: loses && t >= TL.kneel ? 'ease' : 'stand', up: (clasped || (W && t >= TL.take)) && wins && t < TL.cut2 + 400 ? 1 : 0 });
      if (P.att) Q.drawPerson(g, Q.person(P.att.spec), MID - face * 38, FOOT, face, 0);
      let x = MID - face * 14, arms, kneel = false;
      if (!W) { x += face * step; arms = t >= TL.step ? 'forward' : t < TL.cut1 && turn === n ? talk(n) : 'down'; }
      else if (wins) arms = t < TL.cut1 ? talk(0) : t >= TL.take ? 'forward' : 'down';
      else { kneel = t >= TL.kneel; x += kneel ? face * 7 : 0; arms = kneel ? 'forward' : 'down'; }
      const p = Q.person(Object.assign({}, P.lead.spec, { arms, hold: null, kneel }));
      Q.drawPerson(g, p, x, FOOT, face, 0);
      if (W) props.push({ wins, loses, hand: Q.handAt(p, x, FOOT, face, 0), face });
    });
    if (W && t >= TL.kneel) {
      const V = props.find(p => p.wins), L = props.find(p => p.loses);
      if (gold) [0, 1].forEach(i => chest(g, MID - V.face * (9 + i * 13), FOOT + 4 + i, t >= TL.kneel + 300));   // the silver at his feet
      else key(g, t >= TL.take ? V.hand : L.hand, t >= TL.take ? V.face : L.face);                                                  // the key, held out, then taken
    }
    // the armies, far ranks first, cheering in a wave from the middle out once the shot opens on them
    S.army.slice().sort((a, b) => a.y - b.y).forEach(f => {
      const on = t >= TL.cut2 + Math.abs(f.x - MID) * TL.waveMs + f.phase * 120;
      const hop = (t / 1000) * 2.1 + f.phase, beat = Math.floor(hop * 2) % 2, up = on ? Math.round(2 * Math.max(0, Math.sin(hop * Math.PI * 2))) : 0;
      const silent = W && f.fid !== S[victor];
      Q.soldier(g, f.fid, f.cls, f.x, f.y, { face: f.face, tier: f.tier, look: f.look, frame: silent ? (t >= TL.cut2 ? 'ease' : 'stand') : on ? Q.cheerFrame(f.cls, beat) : 'stand',
        up: silent ? 0 : up, std: silent ? null : f.std });
    });
    const wl = II.scene.weatherLook('clear', 'none');
    II.scene.drawAtmosphere(g, { width: SW, height: SH, horizonY: HZ, sky: wl.sky, light: 'golden', ambient: wl.ambient });
    // the altar's fire, flaring as the hands meet over it
    const flare = clasped && !W ? Math.max(0, 1 - (t - TL.clasp) / 900) : 0;
    if (!W) {
      g.globalCompositeOperation = 'lighter';
      Q.glow(g, MID, FOOT - 16, 22 + flare * 18, 0.3 + flare * 0.35);
      g.globalCompositeOperation = 'source-over';
      Q.flames(g, MID, FOOT - 13, t, true);
      if (flare > 0.3) Q.flames(g, MID, FOOT - 17, t + 50, true);
    }
    return S.cv;
  }

  // ── the camera: the speech widens on the canopy; the oath pushes in on the hands; the armies one whole-number zoom ─
  const shotAt = t => (t < TL.cut1 ? 1 : t < TL.cut2 ? 2 : 3);
  function camera(t, cw, ch) {
    const shot = shotAt(t), floorK = Math.max(cw / SW, ch / SH);
    const k = shot === 1 ? Math.max(floorK, lerp(cw / SHOT_W[1][0], cw / SHOT_W[1][1], ease(t / TL.cut1)))
      : shot === 2 ? Math.max(floorK, lerp(cw / SHOT_W[2][0], cw / SHOT_W[2][1], ease((t - TL.cut1) / (TL.clasp + 300 - TL.cut1))))
      : Math.max(Math.ceil(floorK), Math.round(cw / SHOT_W[3]));
    const vw = cw / k, vh = ch / k;
    let cx = MID, cy = shot === 1 ? FOOT - 22 : shot === 2 ? lerp(FOOT - 20, FOOT - 17, ease((t - TL.cut1) / 1500)) : 0;
    let x = cx - vw / 2, y = shot === 3 ? lerp(SH - vh - 30, SH - vh, ease((t - TL.cut2) / (TL.end - TL.cut2))) : cy - vh / 2;
    x = Math.max(0, Math.min(SW - vw, x)); y = Math.max(0, Math.min(SH - vh, y));
    return { shot, k, x: Math.round(x * k), y: Math.round(y * k) };
  }

  II.cutsceneKit.peace = { SW, SH, TL, build, bake, draw, camera, TERMS };
})();
