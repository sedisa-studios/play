// ============================================================================
// standards.js — each general's own mark on his standard (docs/features/general-emblems.md): a gilt device on the
// cloth (8 a people, data-standards.js) and two ribbons from the bar in a dye. Every general has one — yours and the
// AI's, admirals too —, given when first asked for (so old saves and new generals alike), none of his people's living
// generals carrying the same; yours can change it (actions.setGeneralStandard; the picker is the docks v2 card's).
// Drawn: on his standard on the 3D map (map3d-markers.js mark) and on his host's on the 2D map (map-hosts.js), behind his portrait (general-portraits.js), on his
// battle banner (battle-rts-general-look.js), and as a picture beside his name (picture: the dock, the army list).
// gen.standard = { device, dye }: an additive field, saved with G.
// ============================================================================
(function () {
  'use strict';
  const rgb = h => { const n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

  // ── whose: a general's people and its set ──
  const fidOf = gen => (gen && gen.faction) || II.utils.playerKey();
  function setOf(fid) {
    const S = window.GENERAL_STANDARD_SETS, fd = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid]) || {};
    return S.factions[fid] || S.factions[S.cultures[fd.culture]] || S.factions.rome;
  }
  // the people's cloth (its map standard's, map3d-markers.js palOf: the battle palette's tunic)
  const clothOf = fid => ((window.UnitSprites && UnitSprites.paletteFor && UnitSprites.paletteFor(fid)) || {}).tunic || '#888888';
  // its standard's kind (map3d-markers.js kind3's source)
  function kindOf(fid) {
    const HS = window.HOST_STANDARDS || { factions: {}, cultures: {} }, fd = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid]) || {};
    return HS.factions[fid] || HS.cultures[fd.culture] || 'disc';
  }
  // the dyes a people may use: none near its own cloth (red ribbons on Rome's red vanish)
  function dyesOf(fid) {
    const c = rgb(clothOf(fid));
    return window.GENERAL_STANDARD_DYES.filter(d => { const q = rgb(d.c); return Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) >= 110; });
  }
  const dyeOf = id => window.GENERAL_STANDARD_DYES.find(d => d.id === id) || window.GENERAL_STANDARD_DYES[0];
  // gilt on most cloths; on a pale or golden one (Egypt's) inked dark, as a dyed or embroidered device
  const GILT = { G: rgb('#e6bc4c'), H: rgb('#fff0a8'), D: rgb('#9c741c') }, INK = { G: rgb('#3a2410'), H: rgb('#6a4422'), D: rgb('#1e1408') };
  function inkFor(cloth) {
    const c = rgb(cloth), L = (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
    return L > 0.5 || Math.hypot(c[0] - 230, c[1] - 188, c[2] - 76) < 110 ? INK : GILT;
  }
  function grid(device) {
    const R = window.GENERAL_STANDARD_DEVICES[device] || window.GENERAL_STANDARD_DEVICES.star, W = Math.max(...R.map(r => r.length));
    return R.map(r => r.padEnd(W, '.'));
  }

  // ── given and changed ──
  // the marks his people's other living generals carry
  const others = (fid, genId) => Object.values((typeof G !== 'undefined' && G.generals) || {}).filter(g => g && g.id !== genId && fidOf(g) === fid && g.standard).map(g => g.standard);
  // the first mark free for him: a device and a dye no other of his people carries if there are such, else a pair no other
  // carries; where in the set he starts by his id, so a people's generals don't all begin from the same one
  function freeFor(gen) {
    const fid = fidOf(gen), set = setOf(fid), dyes = dyesOf(fid), taken = others(fid, gen.id);
    let h = 0; for (const ch of String(gen.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const ds = set.map((_, i) => set[(i + h) % set.length]), ys = dyes.map((_, i) => dyes[(i + (h >>> 3)) % dyes.length].id);
    const usedD = new Set(taken.map(s => s.device)), usedY = new Set(taken.map(s => s.dye)), pair = new Set(taken.map(s => s.device + '|' + s.dye));
    const device = ds.find(d => !usedD.has(d)), dye = ys.find(y => !usedY.has(y));
    if (device && dye) return { device, dye };
    for (const d of ds) for (const y of ys) if (!pair.has(d + '|' + y)) return { device: d, dye: y };
    return { device: ds[0], dye: ys[0] };
  }
  // his mark, given him the first time it is asked for (a new general, an old save's)
  function standardOf(gen) {
    if (!gen) return null;
    if (!gen.standard || !window.GENERAL_STANDARD_DEVICES[gen.standard.device]) window.actions.giveGeneralStandard(gen);
    return gen.standard || { device: setOf(fidOf(gen))[0] || 'star', dye: window.GENERAL_STANDARD_DYES[0].id };
  }
  // the funnels (convention 4): give a general his first mark; change one of yours (false if another of yours carries
  // that pair, or it isn't his people's)
  function giveGeneralStandard(gen) {
    if (gen && setOf(fidOf(gen)).length && dyesOf(fidOf(gen)).length) gen.standard = freeFor(gen);
    return gen && gen.standard;
  }
  function setGeneralStandard(genId, st) {
    const gen = G.generals && G.generals[genId];
    if (!gen || gen.faction || !st) return false;
    const fid = fidOf(gen);
    if (!setOf(fid).includes(st.device) || !dyesOf(fid).some(d => d.id === st.dye)) return false;
    if (others(fid, gen.id).some(s => s.device === st.device && s.dye === st.dye)) return false;
    gen.standard = { device: st.device, dye: st.dye };
    if (typeof window._markersDirty !== 'undefined') window._markersDirty = true;
    return true;
  }
  window.actions = Object.assign(window.actions || {}, { giveGeneralStandard, setGeneralStandard });

  // the picker's choices for one of yours: each device and dye, taken if another of yours carries it with his present
  // other half (picking it would make a pair another carries)
  function standardChoices(fid, genId) {
    const gen = G.generals && G.generals[genId], cur = gen ? standardOf(gen) : null, taken = others(fid, genId), N = window.GENERAL_STANDARD_DEVICE_NAMES;
    return {
      devices: setOf(fid).map(id => ({ id, name: N[id] || id, taken: !!cur && taken.some(s => s.device === id && s.dye === cur.dye) })),
      dyes: dyesOf(fid).map(d => ({ id: d.id, name: d.name, c: d.c, taken: !!cur && taken.some(s => s.dye === d.id && s.device === cur.device) })),
    };
  }

  // ── pictures ──
  // the mark as the dock and the list show it: the people's cloth (the Gauls' two streamers and a disc) under its bar,
  // the device, a ribbon either side; 16 × 19 art px at k whole device px a px (its CSS size 16k / dpr × 19k / dpr)
  const AW = 16, AH = 19;
  function paint(fid, st, put) {
    const C = rgb(clothOf(fid)), Cd = C.map(v => v * 0.78), wood = [92, 62, 34], kind = kindOf(fid), boar = kind === 'boar', GL = inkFor(clothOf(fid));
    for (let x = 0; x <= 15; x++) put(x, 1, x <= 1 || x >= 14 ? GILT.G : wood);
    if (boar) [[3, 5], [10, 12]].forEach(([a, b]) => { for (let y = 2; y < 16; y++) for (let x = a; x <= b; x++) put(x, y, y > 13 && (x + y) % 2 ? Cd : C); });
    else for (let y = 2; y < 15; y++) for (let x = 3; x <= 12; x++) put(x, y, x === 3 || x === 12 ? Cd : C);
    const R = grid(st.device), W = R[0].length, H = R.length, ox = 8 - Math.ceil(W / 2), oy = 4 + Math.floor((9 - H) / 2);
    if (boar) for (let j = -1; j <= 9; j++) for (let i = -1; i <= W; i++) { const d = Math.hypot(i - (W - 1) / 2, j - 4); if (d <= 5.3) put(ox + i, 4 + j, d > 4.6 ? GILT.D : [74, 46, 24]); }
    R.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') put(ox + i, oy + j, (boar ? GILT : GL)[ch]); }));
    const Dy = rgb(dyeOf(st.dye).c), Dd = Dy.map(v => v * 0.75);
    [0, 15].forEach(x => { for (let y = 2; y < 18; y++) put(x, y, y > 15 ? Dd : Dy); });
  }
  function picture(gen, k) {
    const st = standardOf(gen), fid = fidOf(gen), dpr = window.devicePixelRatio || 1, kk = Math.max(1, Math.round((k || 2) * dpr)), cv = document.createElement('canvas');
    cv.width = AW * kk; cv.height = AH * kk; cv.style.width = (AW * kk / dpr) + 'px'; cv.style.height = (AH * kk / dpr) + 'px';
    cv.className = 'ii-std-mark'; cv.style.imageRendering = 'pixelated';
    const g = cv.getContext('2d');
    paint(fid, st, (x, y, c) => { g.fillStyle = hex(c); g.fillRect(x * kk, y * kk, kk, kk); });
    return cv;
  }
  // the same as rows of colours (null empty), 16 × 19: the portrait's standard (general-portraits.js)
  function pixels(gen) {
    const out = Array.from({ length: AH }, () => new Array(AW).fill(null));
    paint(fidOf(gen), standardOf(gen), (x, y, c) => { if (x >= 0 && y >= 0 && x < AW && y < AH) out[y][x] = hex(c); });
    return out;
  }
  // a tile of the picker: the device alone on the people's cloth, 11 px square at k
  function tile(fid, device, k) {
    const dpr = window.devicePixelRatio || 1, kk = Math.max(1, Math.round((k || 2) * dpr)), S = 11, R = grid(device), cv = document.createElement('canvas'), cloth = clothOf(fid), GL = inkFor(cloth);
    cv.width = cv.height = S * kk; cv.style.width = cv.style.height = (S * kk / dpr) + 'px'; cv.style.imageRendering = 'pixelated';
    const g = cv.getContext('2d'); g.fillStyle = cloth; g.fillRect(0, 0, S * kk, S * kk);
    const ox = Math.floor((S - R[0].length) / 2), oy = Math.floor((S - R.length) / 2);
    R.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') { g.fillStyle = hex(GL[ch]); g.fillRect((ox + i) * kk, (oy + j) * kk, kk, kk); } }));
    return cv;
  }

  // ── his battle banner with the mark (battle-rts-general-look.js _spec's rows: p the pole, v / V the cloth, y / Y gold,
  // f the fringe, m / M silver, x / b / r / u its own): the people's ornament on the cloth gives way to the device, the
  // cloth lengthened to hold it (Macedon's star of Vergina stays, the device under it); where there is no cloth (the
  // dragon, the horse-tails) a disc hangs from the pole under the bar; a ribbon either side from the bar's ends.
  // → { rows, pole, col } (G / H / E the device's three, n / N the disc, d / D the dye) ──
  function bannerRows(spec, gen) {
    const st = standardOf(gen), fid = fidOf(gen), key = kindOf(fid), W0 = Math.max(...spec.rows.map(r => r.length));
    let out = spec.rows.map(r => r.padEnd(W0, '.').split('')), pole = spec.pole;
    const D = grid(st.device), dw = D[0].length, dh = D.length, dev = ch => (ch === 'G' ? 'G' : ch === 'H' ? 'H' : 'E');
    const barRow = spec.rows.findIndex(r => (r.match(/p/g) || []).length >= 3);
    const clothRows = spec.rows.map((r, j) => (/[vV]/.test(r) && !/[mM]/.test(r) ? j : -1)).filter(j => j >= 0);
    if (clothRows.length && key !== 'draco') {
      const c0 = clothRows[0], hem = clothRows[clothRows.length - 1], row = out[c0], left = row.indexOf('v'), right = Math.max(row.lastIndexOf('v'), row.lastIndexOf('V')) + 1, keep = key === 'sun';
      if (!keep) for (let j = c0; j < hem; j++) for (let i = left; i < right; i++) if (/[yY]/.test(out[j][i])) out[j][i] = 'v';
      const add = keep ? dh + 2 : Math.max(0, dh + 2 - (hem - c0));
      const plain = row.map((ch, i) => (i >= left && i < right ? (i === right - 1 && row[right - 1] === 'V' ? 'V' : 'v') : ch === 'p' ? 'p' : '.'));
      for (let k = 0; k < add; k++) out.splice(hem, 0, plain.slice());
      const top = keep ? hem + 1 : c0 + 1, ox = Math.round((left + right) / 2 - dw / 2);
      D.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') out[top + j][ox + i] = dev(ch); }));
    } else {
      const r = Math.ceil(Math.max(dw, dh) / 2) + 1, cx = pole, start = out.length, w = Math.max(W0, cx + r + 2);
      out = out.map(a => a.concat(new Array(w - a.length).fill('.')));
      for (let j = 0; j < 2 * r + 2; j++) out.push(new Array(w).fill('.'));
      out[start][cx] = 'p';
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j); if (d <= r + 0.3 && cx + i >= 0) out[start + 1 + r + j][cx + i] = d > r - 0.8 ? 'N' : 'n'; }
      D.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') out[start + 1 + r - Math.floor(dh / 2) + j][cx - Math.floor(dw / 2) + i] = dev(ch); }));
    }
    const W = Math.max(...out.map(r => r.length));
    out = out.map(r => r.concat(new Array(W - r.length).fill('.')));
    if (barRow >= 0) {
      const bl = out[barRow].indexOf('p'), br = out[barRow].lastIndexOf('p');
      out = out.map(r => ['.'].concat(r, ['.'])); pole += 1;
      const len = Math.min(out.length - barRow + 1, 16);
      while (out.length < barRow + 1 + len) out.push(new Array(out[0].length).fill('.'));
      [bl, br + 2].forEach(x => { for (let j = 0; j < len; j++) out[barRow + 1 + j][x] = j > len - 3 ? 'D' : 'd'; });
    }
    const cloth = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].dot) || clothOf(fid), GL = inkFor(cloth), Dy = rgb(dyeOf(st.dye).c);
    const col = { G: hex(GL.G), H: hex(GL.H), E: hex(GL.D), d: hex(Dy), D: hex(Dy.map(v => v * 0.7)), n: '#4a2e18', N: '#c8921e' };
    return { rows: out.map(r => r.join('')), pole, col };
  }
  // ── his host's standard on the 2D map (map-hosts.js standard's rows: p the pole, v / V the cloth in the side's map
  // colour, f the fringe, y / Y gold, m / M silver …): the people's head kept, and under a bar a cloth grown to hold the
  // device, its lower edge the people's own (a fringe, a dark hem, ragged, plain), a 2-px ribbon either side (a dark dye
  // on one px reads as the outline). A flag at the pole's side (the sun, a pennant) grows to the right, the ribbons from
  // its foot; where there is no cloth (the dragon, the wolf, the horse-tails) the cloth hangs under the head.
  // → { rows, pole, col (G / H / E the device's three, d / D the dye, as [r, g, b]), key }, cached ──
  const _mapMarks = new Map();
  const MAP_NO_CLOTH = ['draco', 'wolf', 'horsetail'], MAP_SIDE_FLAG = ['sun', 'pennant'];
  function mapMark(gen, key, mapRGB) {
    const st = standardOf(gen), ck = key + '|' + st.device + '|' + st.dye + '|' + mapRGB.join(',');
    let out = _mapMarks.get(ck);
    if (out) return out;
    const ST = (II.mapHosts && II.mapHosts.STANDARDS) || {}, S = ST[key] || ST.pennant;
    const D = grid(st.device), dw = D[0].length, dh = D.length, c = new Map(), at = (x, y, ch) => c.set(x + ',' + y, ch);
    const dev = ch => (ch === 'G' ? 'G' : ch === 'H' ? 'H' : 'E');
    const ribbon = (x, y0, len) => { for (let j = 0; j < len; j++) { at(x, y0 + j, j === len - 1 ? 'D' : 'd'); at(x + 1, y0 + j, 'D'); } };
    const keepAbove = y0 => S.rows.forEach((r, j) => { if (j < y0) for (let i = 0; i < r.length; i++) if (r[i] !== '.') at(i - S.pole, j, r[i]); });
    // the people's cloth: its rows, its extent round the pole, its lower edge
    let c0 = -1, hem = -1, L = 99, R = -99, fringe = false;
    S.rows.forEach((r, j) => {
      if (/f/.test(r)) fringe = true;
      if (!/[vV]/.test(r)) return;
      if (c0 < 0) c0 = j;
      hem = j;
      for (let i = 0; i < r.length; i++) if (/[vV]/.test(r[i])) { L = Math.min(L, i - S.pole); R = Math.max(R, i - S.pole); }
    });
    if (MAP_SIDE_FLAG.includes(key) && c0 >= 0) {
      const cw = dw + 2, ch = dh + 2;
      keepAbove(c0);
      for (let y = c0; y < c0 + ch; y++) for (let x = 1; x <= cw; x++) at(x, y, y === c0 + ch - 1 || x === cw ? 'V' : 'v');
      D.forEach((r, j) => [...r].forEach((d, i) => { if (d !== '.') at(2 + i, c0 + 1 + j, dev(d)); }));
      [1, cw - 1].forEach(x => ribbon(x, c0 + ch, 4));
    } else {
      const hang = c0 >= 0 && !MAP_NO_CLOTH.includes(key), by = hang ? c0 - 1 : S.rows.length;
      let edge = 'fringe';
      if (hang && !fringe) {
        const r = S.rows[hem], cells = [];
        for (let x = L; x <= R; x++) cells.push(r[x + S.pole] || '.');
        edge = cells.includes('.') ? 'ragged' : cells.every(ch => ch === 'V') ? 'dark' : 'plain';
      }
      keepAbove(by);
      let cw = Math.max(7, dw + 2); if (cw % 2 === 0) cw++;
      const hw = (cw - 1) / 2, ch = dh + 2, low = by + ch + 1;
      for (let x = -hw - 3; x <= hw + 3; x++) at(x, by, 'p');
      for (let y = by + 1; y <= by + ch; y++) for (let x = -hw; x <= hw; x++) at(x, y, x === hw ? 'V' : 'v');
      if (edge === 'fringe') for (let x = -hw; x <= hw; x += 2) at(x, low, 'f');
      else if (edge === 'dark') for (let x = -hw; x <= hw; x++) at(x, low, 'V');
      else if (edge === 'ragged') for (let x = -hw; x <= hw; x++) if ((x + hw) % 3 !== 2) at(x, low, x === hw ? 'V' : 'v');
      const ox = -Math.floor(dw / 2);
      D.forEach((r, j) => [...r].forEach((d, i) => { if (d !== '.') at(ox + i, by + 2 + j, dev(d)); }));
      [-hw - 3, hw + 2].forEach(x => ribbon(x, by + 1, ch + 3));
    }
    let x0 = 0, x1 = 0, y1 = 0;
    for (const k of c.keys()) { const [x, y] = k.split(',').map(Number); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const rows = [];
    for (let y = 0; y <= y1; y++) { let r = ''; for (let x = x0; x <= x1; x++) r += c.get(x + ',' + y) || '.'; rows.push(r); }
    const ink = inkFor(hex(mapRGB)), Dy = rgb(dyeOf(st.dye).c);
    out = { rows, pole: -x0, col: { G: ink.G, H: ink.H, E: ink.D, d: Dy, D: Dy.map(v => Math.round(v * 0.7)) }, key: st.device + '.' + st.dye };
    if (_mapMarks.size > 600) _mapMarks.clear();
    _mapMarks.set(ck, out);
    return out;
  }

  // the general a battle side's banner is his (the battle keeps his name; his people's living general of that name), or null
  function battleGeneral(fid, name) {
    if (!name || typeof G === 'undefined' || !G.generals) return null;
    return Object.values(G.generals).find(g => g && g.name === name && fidOf(g) === fid) || null;
  }

  // ── the 3D map's (map3d-markers.js lays the model): the mark's parts in the standard's frame ──
  function modelSpec(gen) {
    const st = standardOf(gen), fid = fidOf(gen), cloth = clothOf(fid);
    return { device: grid(st.device), ink: inkFor(cloth), gilt: GILT, dye: rgb(dyeOf(st.dye).c), kind: kindOf(fid), key: fid + '|' + st.device + '|' + st.dye };
  }

  II.standards = Object.assign(II.standards || {}, { of: standardOf, choices: standardChoices, picture, pixels, tile, bannerRows, mapMark, battleGeneral, modelSpec, set: setGeneralStandard });
  II.generals = Object.assign(II.generals || {}, { standardOf, setStandard: setGeneralStandard, standardChoices });
})();
