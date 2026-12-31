// js/battle-fort.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-fort.js — two helpers left from the fort the field battle used to draw (a storm of
// walls is its own battle since Siege v2.0: siege-battle.js): a string's seed, and the culture
// family that builds a people's fort (the siege opening's camp town, the storm's and the map's
// fort art).
//
// Load order: before battle.js (startBattle reads II.battleFort at runtime).
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  // FNV-1a of a string — the seed of a battle's scenery from its place.
  function _hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // The culture family that builds a defender's fort: the faction's own entry, then its
  // culture (FORT_CULTURES, data-units-combat.js).
  function _fortFamily(fid) {
    const T = window.FORT_CULTURES;
    if (!fid) return T.fallback;
    const fd = (typeof FACTION_DATA !== 'undefined') ? FACTION_DATA[fid] : null;
    return T.factions[fid] || (fd && fd.culture && T.cultures[fd.culture]) || T.fallback;
  }

  II.battleFort = Object.assign(II.battleFort || {}, {
    hashSeed: _hashStr,
    /** The culture family that builds a defender identity's fort (FORT_CULTURES). */
    family: _fortFamily,
  });
})();

;
// js/siege-trees.js
/* ============================================================================
 * siege-trees.js — the oak's and the olive's crowns, for every battle's trees (II.siegeTown.tree calls it: the 3D and the 2D
 * field, the country round it, the storm's town, the sea's coast). In the town's own greens and px: a trunk broad at its foot
 * that forks, a crown of a dozen leaf masses of their own sizes, each lit from the upper left and dark beneath, sky between
 * them; in winter branches that fork down to twigs, snow along their tops. Each by its own number (o.i) and size.
 * Docs: docs/features/battle-men-light.md (the trees). II.siegeTrees.crown, palm.
 * ==========================================================================*/
(function () {
  'use strict';

  // g: the picture (siege-town.js sprite); x, y its foot; s its size; f the haze over a colour; o: { season, bare, snow, i };
  // kit: the town's ramps and noise { K, X, h2, ih, autumn }.
  function crown(g, x, y, kind, s, f, o, kit) {
    const { K, X, h2, ih, autumn } = kit, olive = kind === 'olive';
    const P = (!olive && o && o.season === 'Autumn' && autumn(o.i || 0)) || (olive ? X.olive : X.oak);
    let q = 7919 * ((o && o.i || 0) + 3) + Math.round(s * 1000) + (olive ? 517 : 0);
    const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
    const rad = Math.round((olive ? 17 : 23) * s), up0 = Math.round((olive ? 15 : 20) * s), T = K.base.timber;
    const cy = y - up0 - rad, RP = o && o.bare && II.sceneArt && II.sceneArt.ramps;
    const px = new Map(), put = (a, b, c) => px.set(a + ',' + b, [a, b, c]);
    const limb = (x0, y0, x1, y1, w0, w1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0))); for (let i = 0; i <= n; i++) { const t = i / n, w = Math.max(1, Math.round(w0 + (w1 - w0) * t)), a = Math.round(x0 + (x1 - x0) * t - w / 2), b = Math.round(y0 + (y1 - y0) * t); for (let j = 0; j < w; j++) put(a + j, b, f(T[j === 0 && w > 1 ? 2 : j === w - 1 && w > 2 ? 0 : 1])); } };
    // the trunk, broad at its foot, leaning a little, and its fork
    const lean = (rnd() - 0.5) * 6 * s, tw = Math.max(3, Math.round(5 * s)), fx = x + lean, fy = y - up0;
    limb(x, y, fx, fy, tw + 1, tw - 1);
    put(Math.round(x - tw / 2 - 1), y, f(T[1])); put(Math.round(x + tw / 2 + 1), y, f(T[0]));
    const arms = 4 + Math.floor(rnd() * 2);
    if (RP) {
      const grow = (x0, y0, a, len, w, d) => {
        const x1 = x0 + Math.cos(a) * len * 1.15, y1 = y0 - Math.sin(a) * len;
        limb(x0, y0, x1, y1, w, Math.max(1, w - 1));
        if (d <= 0) return;
        const n = d > 2 ? 3 : 2;
        for (let k = 0; k < n; k++) grow(x1, y1, a + (k - (n - 1) / 2) * (0.62 + rnd() * 0.3) + (rnd() - 0.5) * 0.25, len * (0.66 + rnd() * 0.16), Math.max(1, w - 1), d - 1);
      };
      for (let k = 0; k < arms; k++) grow(fx, fy + 2, Math.PI * (0.16 + 0.68 * k / (arms - 1)) + (rnd() - 0.5) * 0.2, rad * 0.62, Math.max(2, tw - 2), 3);
      if (o.snow) { const S = RP.snow; [...px.values()].forEach(([a, b]) => { if (b < fy + 2 && !px.has(a + ',' + (b - 1)) && ih(a, b) < 0.6) put(a, b - 1, f(S[3])); }); }
      px.forEach(([a, b, c]) => g.r(a, b, 1, 1, c));
      return;
    }
    for (let k = 0; k < arms; k++) { const a = Math.PI * (0.18 + 0.64 * k / (arms - 1)); limb(fx, fy + 2, fx + Math.cos(a) * rad * 0.8, fy - Math.sin(a) * rad * 0.9, Math.max(2, tw - 2), 1); }
    // the leaf masses: from the back and below to the front and above
    const M = [], n = Math.round((olive ? 9 : 12) + rnd() * 3), wide = olive ? 1.25 : 1.08;
    M.push([fx, cy, rad * 0.62]);
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2 + rnd() * 0.7, d = rad * (0.5 + rnd() * 0.36), up = Math.sin(a);
      M.push([fx + Math.cos(a) * d * wide, cy - up * d * (up < 0 ? 0.62 : 0.95), rad * (0.3 + rnd() * 0.2)]);
    }
    M.sort((a, b) => b[1] - a[1]);
    M.push([fx - rad * 0.3, cy - rad * 0.35, rad * 0.36], [fx + rad * 0.32, cy - rad * 0.12, rad * 0.32]);
    M.forEach(([mx, my, r], mi) => {
      const R = Math.ceil(r);
      for (let j = -R; j <= R; j++) for (let i = -Math.ceil(R * 1.15); i <= Math.ceil(R * 1.15); i++) {
        const a = Math.round(mx) + i, b = Math.round(my) + j, u = i / (r * 1.15), v = j / r, d = Math.sqrt(u * u + v * v);
        // (its rim ragged by leaves two px across)
        const leaf = h2(a >> 1, (b >> 1) + mi * 31);
        if (d > 1 - 0.26 * leaf) continue;
        // light from the upper left over the mass; darker low in the crown
        const l = (-u * 0.55 - v * 0.95) + (cy - b) / rad * 0.45 + (leaf - 0.5) * 0.7;
        put(a, b, f(P[l > 0.95 ? 4 : l > 0.4 ? 3 : l > -0.25 ? 2 : l > -0.85 ? 1 : 0]));
      }
    });
    px.forEach(([a, b, c]) => g.r(a, b, 1, 1, c));
  }

  // A date palm on a battlefield: a banded trunk leaning as it rises, a full crown of fronds drooping from its top, the far
  // ones darker, a dead one hanging, dates under it (the oasis's, battle-rts-3d-pieces.js, at a wood's size). i: which.
  const FROND = ['#1e3a16', '#2c4e1c', '#3e6626', '#548032', '#6e9a3e'], TRUNK = ['#3e2e1a', '#5a4428', '#7a5e38', '#9a7a4c'], DRY = ['#66602c', '#847a38', '#a09446'], DATE = ['#6a3a14', '#9a5a1c'];
  function palm(g, x, y, s, f, i) {
    let q = 6011 * ((i || 0) + 5) + Math.round(s * 1000);
    const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, H = Math.round((56 + rnd() * 26) * s), lean = (rnd() < 0.5 ? -1 : 1) * (3 + rnd() * 10) * s, xAt = j => Math.round(x + lean * (j / H) ** 2);
    for (let j = 0; j < H; j++) { const w = j < H * 0.25 ? 4 : 3; for (let k = 0; k < w; k++) g.r(xAt(j) - 1 + k, y - j, 1, 1, f(TRUNK[j % 4 === 0 ? 0 : k === 0 ? 3 : k === w - 1 ? 1 : 2])); }
    const tx = xAt(H), ty = y - H, n = 11 + Math.floor(rnd() * 3), F = [];
    for (let k = 0; k < n; k++) { const a = k / n * 6.283 + rnd() * 0.4; F.push([a, (17 + rnd() * 8) * s, Math.sin(a) < -0.2]); }
    F.sort((p, o) => (o[2] - p[2]) || (Math.sin(p[0]) - Math.sin(o[0])));
    F.forEach(([a, L, far], fi) => {
      const dead = fi === 0 && rnd() < 0.6, R = dead ? DRY : FROND, ca = Math.cos(a), sa = Math.sin(a) * 0.45 - 0.25, b = far ? 0.6 : 1.6;
      for (let k = 1; k <= L; k++) {
        const t = k / L, px = Math.round(tx + ca * k * (dead ? 0.35 : 1)), py = Math.round(ty + (dead ? 0.6 : sa) * k + k * k * (dead ? 0.03 : 0.035)), c = v => f(R[Math.max(0, Math.min(R.length - 1, Math.round(b + (1 - t) * 1.2 + (ca < 0 ? 0.6 : 0) + v)))]);
        g.r(px, py, 1, 1, c(0));
        if (k > 2 && k % 2 === 0) for (let m = 1; m <= Math.max(1, Math.round(4 * (1 - t * 0.7))); m++) g.r(px + (ca > 0 ? 1 : -1) * (m > 2 ? 1 : 0), py + m, 1, 1, c(m === 1 ? 0.6 : -0.2));
      }
    });
    if (rnd() < 0.6) for (let k = 0; k < 6; k++) g.r(tx - 3 + Math.floor(rnd() * 6), ty + 2 + Math.floor(rnd() * 4), 1, 2, f(DATE[k % 2]));
  }

  II.siegeTrees = Object.assign(II.siegeTrees || {}, { crown, palm });
})();

;
// js/siege-town.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-town.js — the storm's town (docs/features/Implemented/siege-v2.md §4b, §9b; the passed mock-up,
// siege-v2/mockups/storm.html): its plan in metres — the wall's towers and gate, the three fronts, the
// streets (the ring road, avenues, cross streets, the main street to the forum), the forum, the hill —
// and the lots in its quarters (SIEGE_DISTRICTS), each a building of its people's (SIEGE_TOWN_LOOKS)
// painted once at the soldiers' scale: a man is 1.8 m, 13 px a metre across and up, 8 deep.
// Its buildings, the forum's and the hill's pieces are sprites { cv, ox, oy, geo, wins } with their foot
// at (0, 0); siege-art.js paints the wall and the works with the same kit, siege-scene.js lays it all out.
// Pure canvas painting: no DOM beyond the sprites' canvases, no game state.
// Load order: after battle-fort-kits.js (its palettes) and data-siege.js. Public surface: II.siegeTown.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const PX = 13, PD = 8;                                 // px a metre: across and up; deep
  const K = II.battleFortArt.kits;

  // ── Random, colour ─────────────────────────────────────────────────────────
  const hash = k => { const h = Math.sin(k * 12.9898 + 78.233) * 43758.5453; return h - Math.floor(h); };
  const h2 = (x, y) => hash(x * 7.13 + y * 113.7);
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const _rgb = {};
  const rgbOf = c => _rgb[c] || (_rgb[c] = c[0] === '#' ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).slice(0, 3).map(Number));
  const HAZE = '#b7bdb8';
  const _mixed = new Map();   // (a colour hazed, kept: the haze in 64 steps, none of them one you can see)
  function mix(c, k) {
    if (!k) return c;
    const q = Math.round(k * 64), key = c + '|' + q;
    let m = _mixed.get(key);
    if (m) return m;
    const a = rgbOf(c), b = rgbOf(HAZE);
    m = 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * q / 64)).join(',') + ')';
    if (_mixed.size > 20000) _mixed.clear();
    _mixed.set(key, m);
    return m;
  }

  // ── Palettes (the fort kits', and more a build would add to them) ───────────
  // The families the kits don't have yet: Egypt's mudbrick and sandstone, the East's.
  const OVR = {
    egyptian: { stone: ['#7a6040', '#9a7c54', '#b89a6c', '#d2b688', '#e6cea0'], plaster: ['#8a7a5c', '#aa9a78', '#c8b894', '#e0d2b0', '#f0e6cc'],
      yard: ['#6a5a3a', '#7c6a46', '#8e7a52', '#a08a5e', '#b29a6a'], road: ['#8a7a5a', '#9c8a68', '#ae9a76', '#c0aa84', '#d0ba92'], tile: ['#4a3a24', '#6a5432', '#8a6e42', '#a88852', '#c4a064'] },
    eastern: { stone: ['#6a5238', '#8a6c4a', '#a8885e', '#c2a276', '#d8ba8e'], plaster: ['#7e6a52', '#9e8a6c', '#bca888', '#d4c2a2', '#e8d8ba'],
      yard: ['#6e5a3e', '#806a4a', '#927a56', '#a48a62', '#b49a6e'], road: ['#7e6c50', '#907c5c', '#a28c68', '#b49c76', '#c4ac84'], tile: ['#3a5a6a', '#4a7488', '#5c8ea6', '#78aac0', '#98c4d4'] },
  };
  const ramp = (fam, mat) => (OVR[fam] && OVR[fam][mat]) || (K.families[fam] && K.families[fam][mat]) || K.base[mat];
  const MUD = ['#5e4630', '#7c5e40', '#9a7a54', '#b4946a', '#ccae84'];
  const X = {
    ochre:   ['#6e5030', '#8e6c40', '#ae8a56', '#caa872', '#e0c290'],
    rose:    ['#6e5048', '#8e6c60', '#ae8a7c', '#c8a898', '#dec2b4'],
    white:   ['#8a8678', '#aaa694', '#c8c4b0', '#e0dccb', '#f2efe2'],
    tile2:   ['#3e1a12', '#5a2618', '#763420', '#924428', '#ac5a36'],
    olive:   ['#323c2a', '#46543a', '#5c6c4c', '#768866', '#93a482'],
    cypress: ['#18241a', '#223422', '#2c442a', '#3a5634'],
    oak:     ['#22341a', '#304a22', '#40602c', '#557638', '#6c8c46'],
    palm:    ['#2a4020', '#3a5a2a', '#4e7436', '#669044'],
    vine:    ['#2e4a1e', '#406428', '#548034'],
    purple:  ['#2e0c28', '#4a1440', '#6a2060', '#8a3480', '#a85098'],
    hay:     ['#7a6224', '#9a7e30', '#b89a40', '#d2b456'],
  };
  const CLOTH = [['#a83a2a', '#e8dcc0'], ['#c49a3a', '#6a4a20'], ['#3a6a8a', '#e8dcc0'], ['#6a3a6a', '#d8c8a0'], ['#4a6a3a', '#e0d4b0']];

  // ── The plan, in metres ─────────────────────────────────────────────────────
  // x across (0: the gate), d deep (0: the wall's face; + into the town, − toward the attackers).
  const DMAX = 168, DMIN = -54;
  // town: a SIEGE_TOWN_LOOKS key; lvl: the walls' level (1–3: their height).
  function plan(town, seed, lvl) {
    const C = window.SIEGE_TOWN_LOOKS[town] || SIEGE_TOWN_LOOKS.roman, R = rng(seed * 7919 + town.length * 31);
    const WHm = { 1: 5, 2: 7.5, 3: 9 }[Math.max(1, Math.min(3, lvl || 1))], TWm = 7, THm = WHm + 4, GWm = 4.6;
    const towers = [-(GWm / 2 + TWm / 2 + 0.3), GWm / 2 + TWm / 2 + 0.3];
    for (let k = 1; k <= 7; k++) { towers.push(-(GWm / 2 + 4) - 37 * k); towers.push(GWm / 2 + 4 + 37 * k); }
    // Three fronts: the gate, and a stretch of wall either side (siege-v2.md §3b) — between the gate's
    // towers and the next, in sight of the gate on any window.
    const fronts = { gate: 0, left: -23 - Math.round(R() * 2), right: 23 + Math.round(R() * 2) };
    // The streets: the ring road behind the wall, avenues, cross streets, the main street.
    const av = [];
    for (let k = 1; k <= 6; k++) { const a = 34 + (k - 1) * 43 + Math.round((R() - 0.5) * 6); av.push(-a, a); }
    const cross = [6];
    for (let d = 6; d < DMAX;) { d += 24 + Math.round(R() * 6); cross.push(d); }
    const F = { x0: -27 + Math.round((R() - 0.5) * 6), w: 54, d0: cross[2] + 2, d1: cross[4] - 2 };   // (two blocks deep: room for a garrison)
    const side = R() < 0.5 ? -1 : 1, mine = av.filter(a => a * side > 0).map(Math.abs).sort((a, b) => a - b);
    const other = av.filter(a => a * side < 0).map(Math.abs).sort((a, b) => a - b);
    const hill = { side, x0: side > 0 ? -other[0] + 3 : -mine[1] + 3, x1: side > 0 ? mine[1] - 3 : other[0] - 3, d0: cross[4] + 2, d1: DMAX - 6 };
    // the wall-walk's men stand this high (m): behind the parapet, a palisade's on a fighting step to see over its stakes
    const walkH = WHm - (C.merlon === 'stake' ? 0.05 : 0.85);
    const S = { C, R, seed, town, lvl, WHm, TWm, THm, GWm, walkH, towers, fronts, av, cross, F, hill, lots: [] };
    // Blocks between the streets; each a district; lots along it, two rows deep.
    const xs = [-280].concat(av.slice().sort((a, b) => a - b), [280]);
    for (let i = 0; i + 1 < cross.length; i++) for (let j = 0; j + 1 < xs.length; j++) {
      const b = { x0: xs[j] + 3, x1: xs[j + 1] - 3, d0: cross[i] + 2, d1: Math.min(cross[i + 1] - 2, DMAX - 4) };   // (inside the far wall, at DMAX − 1)
      if (b.d1 - b.d0 < 6) continue;
      if (b.d0 >= F.d0 - 1 && b.d1 <= F.d1 + 1 && b.x0 < F.x0 + F.w && b.x1 > F.x0) continue;                     // the forum
      if (b.d0 >= hill.d0 - 1 && b.x0 >= hill.x0 - 4 && b.x1 <= hill.x1 + 4) continue;                            // the hill
      if (town === 'greek' && !S.theatre && b.d0 >= hill.d0 - 1 && b.x0 * side < 0 && Math.abs((b.x0 + b.x1) / 2) < 80) { S.theatre = b; continue; }
      const cx = (b.x0 + b.x1) / 2, cd = (b.d0 + b.d1) / 2;
      const dist = cd < 34 && Math.abs(cx) < 70 ? 'gate'
        : Math.abs(cx) < 90 && cd > F.d0 - 30 && cd < F.d1 + 30 ? 'civic'
        : cx * side > 0 && cd > hill.d0 - 40 ? 'rich'
        : cx * side < 0 && cd < 90 ? 'craft' : 'res';
      // the main street splits the blocks from the gate to the forum
      const parts = b.x0 < 3.5 && b.x1 > -3.5 && b.d1 < F.d0 ? [[b.x0, -3.5], [3.5, b.x1]] : [[b.x0, b.x1]];
      const rows = b.d1 - b.d0 > 18 ? [b.d0, b.d0 + Math.round((b.d1 - b.d0) / 2)] : [b.d0];
      parts.forEach(([x0, x1]) => rows.forEach((rd, ri) => {
        const maxDep = (ri === 0 && rows.length > 1 ? rows[1] - rd : b.d1 - rd) - 1;
        let x = x0;
        while (x < x1 - 5) {
          const type = pickW(R, SIEGE_DISTRICTS[C.style][dist]), L = SIEGE_LOTS[type];
          let w = L[0] + R() * (L[1] - L[0]);
          if (x + w > x1) w = x1 - x;
          if (w < Math.max(5, L[0] * 0.6)) break;
          const dep = Math.min(maxDep, L[2] + R() * (L[3] - L[2]));
          if (dep >= 4) S.lots.push({ type, x, d: rd + (ri ? 0 : R() * 1.2), w, dep, r: R(), dist });
          x += w + (R() < 0.35 ? 1.5 + R() * 2 : 0.4);
        }
      }));
    }
    return S;
  }
  function pickW(R, list) {
    const tot = list.reduce((s, p) => s + p[1], 0);
    let r = R() * tot;
    for (const p of list) { r -= p[1]; if (r <= 0) return p[0]; }
    return list[0][0];
  }

  // ── Sprites: a thing painted once at the soldiers' scale ────────────────────
  // g.r(x, y, w, h, colour) with (0, 0) the front face's foot on the left, y up negative;
  // g.blit(sprite, x, y) sets another sprite's foot at (x, y). f hazes a colour. top: its painted top over
  // its foot (px), kept as it is painted (paintedTop).
  function sprite(wPx, upPx, fn) {
    const M = 30, B = 10, cv = document.createElement('canvas');
    cv.width = Math.ceil(wPx) + 2 * M; cv.height = Math.ceil(upPx) + B;
    // (in ordinary memory, not the graphics chip's: a city's 300 small pictures, each painted there, held the page up at their
    // first drawing, 0.6 s on a phone)
    const c = cv.getContext('2d', { willReadFrequently: true });
    let y0 = Infinity;
    const g = { c, up: upPx, wins: [], geo: null,
      r: (x, y, w, h, col) => { if (w <= 0 || h <= 0) return; const Y = Math.round(upPx + y); if (Y < y0) y0 = Y; c.fillStyle = col; c.fillRect(Math.round(M + x), Y, Math.round(w), Math.round(h)); },
      blit: (sp, x, y) => { const Y = Math.round(upPx + y + sp.oy); y0 = Math.min(y0, Y + (sp.top != null ? -sp.oy - sp.top : 0)); c.drawImage(sp.cv, Math.round(M + x + sp.ox), Y); } };
    fn(g);
    // geo: its main roof (kind, x0, x1, top, eave), wins: its windows — for its damage (burn)
    return { cv, ox: -M, oy: -upPx, geo: g.geo, wins: g.wins, top: y0 === Infinity ? 0 : upPx - Math.max(0, y0) };
  }
  // A painter's context on a sprite already made (the same origin).
  function gOf(sp) {
    const c = sp.cv.getContext('2d'), M = -sp.ox, up = -sp.oy;
    return { c, r: (x, y, w, h, col) => { if (w <= 0 || h <= 0) return; c.fillStyle = col; c.fillRect(Math.round(M + x), Math.round(up + y), Math.round(w), Math.round(h)); },
      clear: (x, y, w, h) => c.clearRect(Math.round(M + x), Math.round(up + y), Math.round(w), Math.round(h)) };
  }

  // Textures for a face (x, y its top-left, w, h).
  function face(g, x, y, w, h, kind, P, f, seed) {
    g.r(x, y, w, h, f(P[2]));
    if (kind === 'plaster') {
      for (let yy = y; yy < y + h; yy += 2) for (let xx = x; xx < x + w; xx += 3) {
        const n = h2(xx + seed, yy);
        if (n < 0.05) g.r(xx, yy, 2, 1, f(P[1])); else if (n > 0.95) g.r(xx, yy, 3, 1, f(P[3]));
      }
      g.r(x, y + h - 6, w, 6, f(P[1]));                                  // the street's dirt on its foot
      for (let i = 0; i < 3; i++) if (hash(seed + i) < 0.5) { const cx = x + Math.floor(hash(seed * 3 + i) * w), cy = y + Math.floor(hash(seed * 5 + i) * h * 0.6); g.r(cx, cy, 1, 5, f(P[1])); g.r(cx + 1, cy + 4, 1, 3, f(P[1])); }
      return;
    }
    if (kind === 'planks' || kind === 'wattle') {
      for (let xx = x; xx < x + w; xx += kind === 'planks' ? 4 : 7) { g.r(xx, y, 1, h, f(P[1])); if (kind === 'wattle') for (let yy = y + 2; yy < y + h; yy += 4) g.r(xx + 1, yy, 5, 1, f(P[h2(xx, yy) < 0.5 ? 1 : 3])); }
      return;
    }
    if (kind === 'mud') {
      // mudbrick: long courses, its plaster worn off in patches, the rain's runnels
      for (let yy = y, k = 0; yy < y + h; yy += 5, k++) {
        if (h2(k, seed) < 0.7) g.r(x, yy, w, 1, f(P[1]));
        for (let xx = x - (k % 2) * 7; xx < x + w; xx += 14) if (xx > x && h2(xx, yy) < 0.6) g.r(xx, yy, 1, 5, f(P[1]));
      }
      for (let i = 0; i < Math.max(2, w * h / 1800); i++) {
        const px = x + Math.floor(hash(seed + i * 3.1) * (w - 20)), py = y + Math.floor(hash(seed * 7 + i) * (h - 12)), pw = 12 + Math.floor(hash(i + seed) * 24), ph = 6 + Math.floor(hash(i * 5 + seed) * 12);
        for (let j = 0; j < ph; j++) g.r(px + Math.round(Math.sin(j + i) * 2), py + j, Math.min(pw - Math.abs(j - ph / 2), x + w - px), 1, f(P[3]));
      }
      for (let xx = x + 6; xx < x + w; xx += 23) if (h2(xx, seed) < 0.5) for (let j = 0; j < h * 0.5; j += 2) g.r(xx + (j % 4 ? 0 : 1), y + j, 1, 2, f(P[0]));
      return;
    }
    const ch = kind === 'brick' ? 4 : kind === 'murus' ? 8 : 7, bw = kind === 'brick' ? 9 : kind === 'murus' ? 11 : 16;
    for (let yy = y, k = 0; yy < y + h; yy += ch, k++) {
      g.r(x, yy, w, 1, f(P[1]));
      for (let xx = x - (k % 2) * (bw >> 1); xx < x + w; xx += bw) {
        const x0 = Math.max(x, xx);
        if (x0 > x) g.r(x0, yy, 1, Math.min(ch, y + h - yy), f(P[1]));
        const n = h2(x0 + seed, yy);
        if (n < 0.22) g.r(x0 + 1, yy + 1, Math.min(bw - 2, x + w - x0 - 1), Math.min(ch - 2, y + h - yy - 1), f(P[3]));
        else if (n > 0.92) g.r(x0 + 2, yy + 2, 3, 2, f(P[0]));
      }
      if (kind === 'murus' && k % 3 === 1) for (let xx = x + 8; xx < x + w - 4; xx += 22) { g.r(xx, yy + 2, 4, 4, f(K.base.timber[1])); g.r(xx, yy + 2, 4, 1, f(K.base.timber[3])); }
    }
  }
  // Roofs over a front face of width w whose top is at y (its eave), the building dep px deep.
  function roof(g, x, y, w, dep, kind, P, f, o) {
    o = o || {};
    if (!g.geo || w * dep > g.geo.area) g.geo = { kind: kind === 'flat' ? 'flat' : kind === 'thatch' ? 'thatch' : 'tile', x0: x, x1: x + w, eave: y,
      top: kind === 'flat' ? y - dep : y - (dep >> 1) - Math.round(dep / PD / 2 * (kind === 'thatch' ? 1 : 0.45) * PX), back: y - dep, area: w * dep, hip: !!(o && o.hip) };
    if (kind === 'flat') {
      g.r(x, y - dep, w, dep, f(P[3]));
      for (let yy = y - dep; yy < y; yy += 3) for (let xx = x; xx < x + w; xx += 5) if (h2(xx, yy) < 0.1) g.r(xx, yy, 2, 1, f(P[2]));
      g.r(x, y - dep, w, 2, f(P[4])); g.r(x, y - 3, w, 3, f(P[4])); g.r(x, y - 1, w, 1, f(P[1]));   // its parapet lips
      g.r(x, y - dep, 2, dep, f(P[4])); g.r(x + w - 2, y - dep, 2, dep, f(P[2]));
      return;
    }
    const steep = kind === 'thatch' ? 1 : 0.45, rise = Math.round(dep / PD / 2 * steep * PX), half = dep >> 1;
    const ridge = y - half - rise, back = y - dep, H = y - ridge;
    // (a hipped roof's ridge stops short of each end by half the building's depth: a run across, so at the
    // across scale — PX a metre, its depth drawn at PD; a building narrower than deep, a pyramid. Each slope's
    // inset at a row, the back's and the front's.)
    const hx = o.hip ? Math.min(Math.round(half * PX / PD), w >> 1) : 0;
    const backIn = yy => Math.round((yy - back) * hx / Math.max(1, ridge - back)), frontIn = yy => Math.round((y - 1 - yy) * hx / H);
    if (ridge > back) for (let yy = back; yy < ridge; yy++) { const e = backIn(yy); g.r(x + e, yy, w - 2 * e, 1, f(P[1])); }   // the back slope, from above
    // a hipped roof's ends: the slope down each side, from the ridge's end to the eaves' corners, front and
    // back — the left in the light, the right in shade, their courses of tiles running front to back
    if (o.hip) for (let yy = Math.min(back, ridge); yy < y; yy++) {
      const e = yy < ridge ? backIn(yy) : frontIn(yy);
      if (e <= 0) continue;
      g.r(x, yy, e, 1, f(P[3])); g.r(x + w - e, yy, e, 1, f(P[1]));
      for (let k = 3; k < e; k += 4) { g.r(x + k, yy, 1, 1, f(P[2])); g.r(x + w - 1 - k, yy, 1, 1, f(P[0])); }
    }
    for (let j = 0; j < H; j++) {
      const yy = y - 1 - j, inset = frontIn(yy);
      if (kind === 'thatch') {
        g.r(x + inset, yy, w - 2 * inset, 1, f(P[j % 5 === 0 ? 1 : 2]));
        for (let xx = x + inset; xx < x + w - inset; xx += 3) if (h2(xx, yy) < 0.25) g.r(xx, yy, 2, 1, f(P[h2(yy, xx) < 0.5 ? 3 : 1]));
      } else {
        g.r(x + inset, yy, w - 2 * inset, 1, f(P[(j % 4) === 0 ? 1 : 2]));
        if (j % 4 === 1) for (let xx = x + inset + ((j >> 2) % 2) * 3; xx < x + w - inset - 1; xx += 6) g.r(xx, yy, 1, 3, f(P[1]));
        if (j % 4 === 3) for (let xx = x + inset + 1; xx < x + w - inset - 1; xx += 6) g.r(xx, yy, 2, 1, f(P[3]));
      }
      if (o.hip && inset > 0) { g.r(x + inset, yy, 1, 1, f(P[3])); g.r(x + w - inset - 1, yy, 1, 1, f(P[1])); }
    }
    g.r(x + hx, ridge - 1, w - 2 * hx, 2, f(P[4] || P[3]));                                    // the ridge
    g.r(x - 1, y - 1, w + 2, 2, f(P[0]));                                                       // the eave
    g.r(x, y + 1, w, 3, 'rgba(0,0,0,0.22)');                                                     // its shadow on the wall
    if (o.moss) for (let i = 0; i < 6; i++) g.r(x + Math.floor(hash(o.moss + i) * (w - 6)), y - 2 - Math.floor(hash(o.moss * 2 + i) * (H - 4)), 4, 1, f(K.base.moss[1]));
  }
  function win(g, x, y, f, shut) {
    if (g.wins) g.wins.push([x, y]);
    g.r(x - 1, y - 1, 11, 13, f('#5a4a38'));
    g.r(x, y, 9, 11, f('#211a12'));
    g.r(x, y + 11, 9, 1, f('#c8bfa8'));
    if (shut) { g.r(x - 4, y, 3, 11, f(K.base.timber[2])); g.r(x + 10, y, 3, 11, f(K.base.timber[2])); g.r(x - 4, y + 5, 3, 1, f(K.base.timber[1])); g.r(x + 10, y + 5, 3, 1, f(K.base.timber[1])); }
  }
  function door(g, x, w, h, f, arch) {
    g.r(x - 2, -h - 2, w + 4, h + 2, f('#4a3a28'));
    for (let xx = x; xx < x + w; xx += 4) { g.r(xx, -h, 4, h, f(K.base.timber[2])); g.r(xx, -h, 1, h, f(K.base.timber[1])); }
    g.r(x + w - 4, -h / 2, 2, 2, f(K.base.iron[2]));
    if (arch) for (let j = 0; j < 5; j++) g.r(x + j, -h - 5 + j, w - 2 * j, 1, f('#4a3a28'));
  }
  function awning(g, x, y, w, cols, f) {
    for (let j = 0; j < 8; j++) for (let xx = 0; xx < w; xx += 6) g.r(x + xx, y + j, Math.min(6, w - xx), 1, f(cols[((xx / 6) | 0) % 2]));
    for (let xx = 0; xx < w; xx += 6) g.r(x + xx, y + 8, 4, 2, f(cols[((xx / 6) | 0) % 2]));
    g.r(x, y + 8, 1, 18, f(K.base.timber[1])); g.r(x + w - 1, y + 8, 1, 18, f(K.base.timber[1]));
  }
  function goods(g, x, y, f, k) {
    const kind = Math.floor(hash(k) * 4);
    if (kind === 0) for (let i = 0; i < 4; i++) { g.r(x + i * 6, y - 11, 4, 9, f('#a85a32')); g.r(x + i * 6 + 1, y - 13, 2, 2, f('#a85a32')); g.r(x + i * 6, y - 11, 1, 9, f('#c8784a')); }   // amphorae
    else if (kind === 1) for (let i = 0; i < 3; i++) { g.r(x + i * 8, y - 7, 7, 6, f('#b89a62')); g.r(x + i * 8 + 1, y - 9, 5, 2, f(i % 2 ? '#7a8a3a' : '#c4602a')); }  // baskets
    else if (kind === 2) for (let i = 0; i < 4; i++) g.r(x + i * 5, y - 10, 4, 10, f(CLOTH[(Math.floor(k) + i) % CLOTH.length][0]));                                          // cloth
    else { g.r(x, y - 8, 22, 8, f(K.base.timber[2])); for (let i = 0; i < 9; i++) g.r(x + 2 + (i % 5) * 4, y - 10 - (i / 5 | 0) * 2, 3, 2, f(i % 3 ? '#d08a2a' : '#7a9a3a')); }   // a fruit stall
  }
  // A tree's season (o: { season, bare, snow, i }): autumn's oaks turn — the i-th gold, rust or brown in turn, the 2D
  // painter's canopies' ramps —; bare (winter, not on arid land) the oaks and olives are twigs in the earth's brown, snow
  // along their tops when snow lies; cypresses and palms as ever. Unset: the season the storm's town is built in
  // (treeSeason, siege-scene.js), else summer.
  let _season = null;
  function treeSeason(o) { _season = o || null; }
  const ih = (x, y) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + 0x7a3f) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function _autumnOak(i) {
    const SA = II.sceneArt, au = SA && SA.ramps && SA.ramps.canopy.autumn;
    return au ? [au.slice(1), au.slice(0, 5), SA.seasons.Autumn.bush][i % 3] : null;
  }
  function tree(g, x, y, kind, s, f, o) {
    o = o || _season;
    if (kind === 'cypress') {
      g.r(x - 1, y - 6, 3, 6, f(K.base.timber[1]));
      const H = Math.round(70 * s);
      // (lit from the upper left as the crowns, its leaves in upright tufts)
      for (let j = 0; j < H; j++) {
        const w = Math.max(1, Math.round(8 * s * Math.sin(Math.PI * Math.min(1, (j + 4) / H)) * (1 - j / H * 0.5)));
        for (let i = -w; i <= w; i++) { const l = -i / (w + 1) * 0.9 + (h2(x + i, j >> 2) - 0.5) * 0.9; g.r(x + i, y - 6 - j, 1, 1, f(X.cypress[l > 0.5 ? 3 : l > -0.2 ? 2 : l > -0.8 ? 1 : 0])); }
      }
      return;
    }
    if (kind === 'palm') {
      const H = Math.round(64 * s);
      for (let j = 0; j < H; j++) g.r(x + Math.round(Math.sin(j / H * 1.4) * 6), y - j, 3, 1, f(K.base.palm[j % 3 ? 2 : 1]));
      const tx = x + Math.round(Math.sin(1.4) * 6), ty = y - H;
      for (let a = 0; a < 7; a++) { const ang = -Math.PI + a * Math.PI / 6; for (let i = 0; i < 18; i++) g.r(tx + Math.round(Math.cos(ang) * i), ty + Math.round(Math.sin(ang) * i * 0.6 + i * i * 0.03), 2, 1, f(X.palm[i < 6 ? 3 : i < 12 ? 2 : 1])); }
      return;
    }
    II.siegeTrees.crown(g, x, y, kind, s, f, o, { K, X, h2, ih, autumn: _autumnOak });
  }
  function hay(g, x, y, s, f) { for (let j = 0; j < s; j++) { const w = Math.round(s * Math.sqrt(1 - (j / s) ** 2)); g.r(x - w, y - j, 2 * w, 1, f(X.hay[j > s * 0.6 ? 3 : h2(x, j) < 0.5 ? 1 : 2])); } }
  function animal(g, x, y, kind, f) {
    if (kind === 'sheep') { g.r(x, y - 9, 14, 7, f('#e4dccb')); g.r(x + 1, y - 10, 12, 2, f('#f2ecdc')); g.r(x + 13, y - 10, 4, 4, f('#2a2420')); for (const lx of [2, 5, 9, 12]) g.r(x + lx, y - 2, 1, 3, f('#2a2420')); }
    else { g.r(x, y - 8, 13, 6, f('#d8a090')); g.r(x + 12, y - 8, 4, 4, f('#c88a7a')); for (const lx of [2, 10]) g.r(x + lx, y - 2, 2, 3, f('#a87060')); }
  }
  function cart(g, x, y, f) {
    g.r(x, y - 16, 40, 8, f(K.base.timber[2])); g.r(x, y - 16, 40, 2, f(K.base.timber[3])); g.r(x + 40, y - 12, 14, 2, f(K.base.timber[1]));
    g.r(x + 4, y - 22, 30, 6, f('#b89a62'));
    for (const wx of [x + 4, x + 24]) { g.r(wx, y - 12, 12, 12, f(K.base.timber[0])); g.r(wx + 2, y - 10, 8, 8, f(K.base.timber[2])); g.r(wx + 5, y - 7, 2, 2, f(K.base.iron[1])); }
  }
  // A wall's battlements (the wall's, a tower's, an iwan's): square, stepped, round or a palisade's stakes.
  function merlons(g, x0, x1, y, style, st) {
    if (style === 'stake') {
      for (let x = x0; x < x1; x += 5) { const hh = 14 + Math.round(h2(x, y) * 4); g.r(x, y - hh, 4, hh, K.base.timber[2]); g.r(x, y - hh, 1, hh, K.base.timber[3]); g.r(x + 1, y - hh - 2, 2, 2, K.base.timber[1]); }
      return;
    }
    for (let x = x0 + 3; x + 12 <= x1; x += 22) {
      if (style === 'round') { for (let j = 0; j < 11; j++) { const ww = j < 5 ? Math.round(6 * Math.sqrt(1 - ((5 - j) / 6) ** 2)) : 6; g.r(x + 6 - ww, y - 11 + j, 2 * ww, 1, st[j < 2 ? 4 : 3]); } g.r(x + 11, y - 6, 1, 6, st[1]); continue; }
      if (style === 'stepped') { g.r(x, y - 7, 12, 7, st[3]); g.r(x + 3, y - 12, 6, 5, st[3]); g.r(x, y - 7, 12, 1, st[4]); g.r(x + 3, y - 12, 6, 1, st[4]); }
      else { g.r(x, y - 11, 12, 11, st[3]); g.r(x, y - 11, 12, 1, st[4]); g.r(x + 11, y - 10, 1, 10, st[1]); }
    }
  }

  // ── The buildings ───────────────────────────────────────────────────────────
  // The peoples that build flat roofs.
  const flat = C => C.style === 'pun' || C.style === 'egy' || C.style === 'est';
  function wallRamp(C, r) {
    if (C.style === 'pun') return r < 0.6 ? X.white : r < 0.8 ? X.ochre : X.rose;
    if (C.style === 'egy') return r < 0.45 ? MUD : r < 0.75 ? X.white : ramp(C.fam, 'plaster');
    if (C.style === 'est') return r < 0.55 ? MUD : r < 0.8 ? ramp(C.fam, 'plaster') : X.ochre;
    if (C.style === 'gal') return K.base.earth;
    return r < 0.3 ? ramp(C.fam, 'plaster') : r < 0.5 ? X.ochre : r < 0.65 ? X.rose : r < 0.8 ? X.white : ramp(C.fam, 'plaster');
  }
  const roofRamp = (C, r) => (C.style === 'gal' ? K.base.thatch : (r * 7) % 1 < 0.35 ? X.tile2 : ramp(C.fam, 'tile'));
  function roofItems(g, w, y, dep, r, f) {
    if (r > 0.3) { g.r(10, y - dep + 8, 24, 12, f(CLOTH[Math.floor(r * 5) % CLOTH.length][0])); for (const x of [10, 33]) g.r(x, y - dep + 8, 1, 18, f(K.base.timber[1])); }
    if (r > 0.55) for (let i = 0; i < 3; i++) g.r(w - 30 + i * 7, y - 14, 5, 8, f('#a85a32'));
    if (r < 0.25) { g.r(w - 28, y - dep - 10, 18, 14, f(X.white[3])); g.r(w - 24, y - dep - 6, 6, 10, f('#3a2a1a')); }
  }
  function roundhouse(b, f, rm, big) {
    const R = Math.round(rm * PX), hw = (big ? 2.4 : 2) * PX, rh = Math.round(rm * 1.25 * PX);
    return sprite(2 * R + 10, hw + rh + 70, g => {
      g.geo = { kind: 'cone', x0: -5, x1: 2 * R + 5, eave: -hw, top: -hw - rh, area: 1 };
      g.r(4, 0, 2 * R, 4, 'rgba(0,0,0,0.2)');
      for (let i = -R; i < R; i++) { const t = Math.abs(i) / R, P = K.base.earth; g.r(R + i, -hw, 1, hw, f(P[t > 0.8 ? 1 : t > 0.45 ? 2 : 3])); if ((i + 200) % 9 === 0) g.r(R + i, -hw, 1, hw, f(K.base.timber[1])); }
      door(g, R - 7, 14, 24, f, false);
      if (big) { g.r(R - 14, -30, 3, 30, f(K.base.timber[1])); g.r(R + 11, -30, 3, 30, f(K.base.timber[1])); for (let j = 0; j < 10; j++) g.r(R - 16 + j, -40 + j, 32 - 2 * j, 1, f(K.base.thatch[2])); }
      for (let j = 0; j < rh; j++) {
        const ww = Math.round((R + 5) * (1 - j / rh) ** 0.9), y = -hw - j;
        g.r(R - ww, y, 2 * ww, 1, f(K.base.thatch[j % 6 === 0 ? 1 : 2]));
        for (let x = R - ww; x < R + ww; x += 3) if (h2(x, y) < 0.3) g.r(x, y, 2, 1, f(K.base.thatch[h2(y, x) < 0.5 ? 3 : 1]));
        g.r(R - ww, y, Math.max(1, ww >> 2), 1, f(K.base.thatch[3]));
      }
      g.r(-5, -hw - 1, 2 * (R + 5), 2, f(K.base.thatch[0]));
    });
  }
  // b: the lot { w, dep (m), r }; C the people; f hazes.
  const BLD = {
    house(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, hw = 3.6 * PX, wall = wallRamp(C, b.r), rf = roofRamp(C, b.r);
      return sprite(w, hw + dep + 60, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.18)');
        face(g, 0, -hw, w, hw, C.style === 'gal' ? 'wattle' : b.r < 0.18 ? 'ashlar' : 'plaster', wall, f, b.r * 999);
        const dx = 8 + Math.floor(b.r * (w - 30));
        door(g, dx, 14, 28, f, b.r > 0.6);
        for (let x = 10; x < w - 14; x += 34) if (Math.abs(x - dx) > 20) win(g, x, -hw + 12, f, b.r > 0.4);
        if (flat(C)) { roof(g, 0, -hw, w, dep, 'flat', wall, f); roofItems(g, w, -hw, dep, b.r, f); }
        else roof(g, -2, -hw, w + 4, dep, 'tile', rf, f, { hip: b.r > 0.55, moss: b.r > 0.7 ? b.r * 99 : 0 });
        if (b.r > 0.45 && C.style !== 'pun') { const cx = w - 20 - Math.floor(b.r * 20); g.r(cx, -hw - dep / 2 - 18, 8, 14, f(wall[1])); g.r(cx - 1, -hw - dep / 2 - 19, 10, 2, f(wall[3])); }
      });
    },
    townhouse(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, hw = 7 * PX, wall = wallRamp(C, b.r), rf = roofRamp(C, b.r);
      return sprite(w, hw + dep + 50, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.18)');
        face(g, 0, -hw, w, hw, b.r < 0.2 ? 'ashlar' : 'plaster', wall, f, b.r * 777);
        g.r(0, -hw / 2 - 2, w, 3, f(wall[3]));                                   // the floor's string course
        door(g, 10, 14, 28, f, true);
        for (let x = 34; x < w - 12; x += 26) win(g, x, -40, f, true);
        for (let x = 10; x < w - 12; x += 26) win(g, x, -hw + 12, f, true);
        if (b.r > 0.35) {                                                         // a balcony on the upper floor
          g.r(4, -hw / 2 - 6, w - 8, 4, f(K.base.timber[2]));
          for (let x = 6; x < w - 8; x += 4) g.r(x, -hw / 2 - 14, 1, 8, f(K.base.timber[1]));
          g.r(4, -hw / 2 - 15, w - 8, 2, f(K.base.timber[3]));
          if (b.r > 0.7) for (let i = 0; i < 3; i++) g.r(10 + i * 18, -hw / 2 - 19, 5, 4, f('#a85a32'));
        }
        if (flat(C)) { roof(g, 0, -hw, w, dep, 'flat', wall, f); roofItems(g, w, -hw, dep, b.r * 1.3, f); }
        else roof(g, -2, -hw, w + 4, dep, 'tile', rf, f, { hip: b.r > 0.5 });
      });
    },
    towerhouse(b, C, f) { return BLD.insula(Object.assign({}, b, { tower: true }), C, f); },
    insula(b, C, f) {
      const st = b.tower ? 4 : 3, w = b.w * PX, dep = b.dep * PD, hw = st * 3.4 * PX;
      const wall = b.tower ? wallRamp(C, b.r) : (b.r < 0.5 ? K.base.brick : wallRamp(C, b.r)), rf = roofRamp(C, b.r);
      return sprite(w, hw + dep + 30, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.18)');
        face(g, 0, -hw, w, hw, wall === K.base.brick ? 'brick' : 'plaster', wall, f, b.r * 555);
        for (let s = 1; s < st; s++) g.r(0, -s * 3.4 * PX, w, 2, f(wall[3]));
        const bays = b.tower ? 1 : Math.max(1, Math.floor(w / 46));               // shops on the ground floor
        for (let i = 0; i < bays; i++) {
          const bx = 6 + i * (w - 12) / bays, bw = (w - 12) / bays - 8;
          g.r(bx, -30, bw, 30, f('#1e1810'));
          awning(g, bx - 2, -40, bw + 4, CLOTH[(i + Math.floor(b.r * 9)) % CLOTH.length], f);
          goods(g, bx + 4, 0, f, i + b.r * 37);
        }
        for (let s = 1; s < st; s++) for (let x = 10; x < w - 12; x += 22) win(g, x, -s * 3.4 * PX - 30, f, s === 1 && b.r > 0.5);
        if (flat(C) || b.tower) { roof(g, 0, -hw, w, dep, 'flat', wallRamp(C, 0.5), f); roofItems(g, w, -hw, dep, b.r, f); }
        else roof(g, -2, -hw, w + 4, dep, 'tile', rf, f, { hip: true });
      });
    },
    shops(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, hw = 3.6 * PX, wall = wallRamp(C, b.r), rf = roofRamp(C, b.r);
      return sprite(w, hw + dep + 40, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.18)');
        face(g, 0, -hw, w, hw, 'plaster', wall, f, b.r * 333);
        const bays = Math.max(2, Math.floor(w / 42));
        for (let i = 0; i < bays; i++) {
          const bx = 4 + i * (w - 8) / bays, bw = (w - 8) / bays - 6;
          g.r(bx, -32, bw, 32, f('#1e1810'));
          g.r(bx + 2, -12, bw - 4, 12, f(K.base.timber[2]));                     // the counter
          awning(g, bx - 2, -42, bw + 4, CLOTH[(i + Math.floor(b.r * 7)) % CLOTH.length], f);
          goods(g, bx + 3, 0, f, i * 3 + b.r * 41);
        }
        if (flat(C)) roof(g, 0, -hw, w, dep, 'flat', wall, f);
        else roof(g, -2, -hw, w + 4, dep, 'tile', rf, f, {});
      });
    },
    domus(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, hw = 4.2 * PX, wall = wallRamp(C, b.r * 0.6 + 0.3), rf = roofRamp(C, b.r);
      const wing = Math.round(w * 0.32);
      return sprite(w, hw + dep + 90, g => {
        // the back range behind its courtyard, the courtyard's trees, the two wings, the front with its porch
        const backY = -Math.round(dep * 0.72);
        face(g, wing - 6, backY - hw, w - 2 * wing + 12, hw, 'plaster', wall, f, b.r * 21);
        roof(g, wing - 8, backY - hw, w - 2 * wing + 16, Math.round(dep * 0.28), flat(C) ? 'flat' : 'tile', flat(C) ? wall : rf, f, { hip: true });
        g.r(wing, backY, w - 2 * wing, -backY - 4, f(K.base.grass[2]));
        for (let i = 0; i < 3; i++) tree(g, wing + 14 + i * ((w - 2 * wing - 28) / 2), -10 - (i % 2) * 14, flat(C) ? 'palm' : i === 1 ? 'olive' : 'cypress', 0.8, f);
        [[0, wing], [w - wing, wing]].forEach(([x, ww], k) => {
          face(g, x, -hw, ww, hw, 'plaster', wall, f, b.r * 13 + k);
          win(g, x + ww / 2 - 4, -hw + 14, f, true);
          if (flat(C)) roof(g, x, -hw, ww, dep, 'flat', wall, f);
          else roof(g, x - 2, -hw, ww + 4, dep, 'tile', rf, f, { hip: true });
        });
        g.r(wing, -22, w - 2 * wing, 22, f(wall[2])); g.r(wing, -22, w - 2 * wing, 2, f(wall[3]));    // the courtyard's front wall
        const cx = w / 2;
        door(g, cx - 9, 18, 30, f, true);
        g.r(cx - 20, -44, 4, 44, f(wall[4])); g.r(cx + 16, -44, 4, 44, f(wall[4]));                   // its porch
        for (let j = 0; j < 9; j++) g.r(cx - 22 + j * 2, -46 - j, 44 - j * 4, 1, f(wall[3]));
      });
    },
    warehouse(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, hw = 5.2 * PX, wall = C.style === 'gal' ? K.base.timber : b.r < 0.5 ? K.base.brick : ramp(C.fam, 'stone'), rf = roofRamp(C, b.r);
      return sprite(w, hw + dep + 30, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.2)');
        face(g, 0, -hw, w, hw, wall === K.base.brick ? 'brick' : 'ashlar', wall, f, b.r * 99);
        for (let x = 18; x < w - 18; x += 30) { g.r(x, -hw + 10, 6, 10, f('#1a140e')); g.r(x - 1, -hw + 20, 8, 1, f(wall[3])); }
        door(g, w / 2 - 15, 30, 36, f, true);
        for (let i = 0; i < 5; i++) g.r(w / 2 + 22 + i * 7, -8 - (i % 2) * 6, 7, 8, f(i % 2 ? '#b89a62' : K.base.timber[2]));   // sacks, crates
        if (flat(C)) roof(g, 0, -hw, w, dep, 'flat', ramp(C.fam, 'plaster'), f);
        else roof(g, -2, -hw, w + 4, dep, 'tile', rf, f, {});
      });
    },
    smithy(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, hw = 3.4 * PX, wall = C.style === 'gal' ? K.base.timber : wallRamp(C, b.r);
      return sprite(w, hw + dep + 80, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.2)');
        face(g, 0, -hw, w, hw, C.style === 'gal' ? 'planks' : 'plaster', wall, f, b.r * 17);
        g.r(8, -hw + 8, w - 40, hw - 8, f('#18120c'));                             // the open front, the forge's glow
        g.r(14, -18, 18, 10, f('#3a2a1a')); g.r(16, -20, 14, 4, f('#e27820')); g.r(18, -21, 10, 2, f('#ffd264'));
        g.r(40, -12, 12, 5, f(K.base.iron[2])); g.r(44, -7, 4, 7, f(K.base.iron[1]));   // the anvil
        g.r(w - 26, -hw - 26, 10, 26 + hw - 6, f(ramp(C.fam, 'stone')[2]));          // its chimney
        roof(g, -2, -hw, w + 4, dep, C.style === 'gal' ? 'thatch' : flat(C) ? 'flat' : 'tile', C.style === 'gal' ? K.base.thatch : flat(C) ? wall : roofRamp(C, b.r), f, {});
        for (let i = 0; i < 4; i++) g.r(w - 30 + i * 6, -6, 4, 6, f(K.base.iron[i % 2 ? 1 : 2]));
      });
    },
    potter(b, C, f) {
      const hs = BLD.house(Object.assign({}, b, { w: b.w * 0.6 }), C, f), w = b.w * PX;
      return sprite(w, -hs.oy, g => {
        g.blit(hs, 0, 0);
        const kx = w * 0.78, kr = 20;                                               // the kiln: a dome of brick, fire at its mouth
        for (let j = 0; j < kr; j++) { const ww = Math.round(Math.sqrt(kr * kr - j * j)); g.r(kx - ww, -j - 2, 2 * ww, 1, f(K.base.brick[j > kr * 0.7 ? 3 : 2])); }
        g.r(kx - 4, -10, 8, 8, f('#e27820')); g.r(kx - 2, -8, 4, 4, f('#ffd264'));
        for (let i = 0; i < 6; i++) g.r(w * 0.6 + 6 + (i % 3) * 8, -9 - (i / 3 | 0) * 9, 6, 8, f(i % 2 ? '#a85a32' : '#c8784a'));
      });
    },
    tavern(b, C, f) {
      const hs = BLD.house(Object.assign({}, b, { w: b.w * 0.66 }), C, f), w = b.w * PX, pw = Math.round(w * 0.32);
      return sprite(w, -hs.oy, g => {
        g.blit(hs, w - b.w * 0.66 * PX, 0);
        for (const x of [2, pw - 3]) g.r(x, -34, 3, 34, f(K.base.timber[2]));      // the pergola, its vine
        for (let x = 0; x < pw; x += 2) for (let j = 0; j < 8; j++) if (h2(x, j) < 0.7) g.r(x, -40 + j, 2, 1, f(X.vine[(x + j) % 3]));
        for (const x of [8, pw - 22]) { g.r(x, -10, 16, 3, f(K.base.timber[3])); g.r(x + 2, -7, 2, 7, f(K.base.timber[1])); g.r(x + 12, -7, 2, 7, f(K.base.timber[1])); }
        for (let i = 0; i < 4; i++) g.r(pw + 4 + i * 6, -10, 4, 10, f('#a85a32'));
      });
    },
    stable(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, hw = 4.4 * PX, wall = C.style === 'gal' ? K.base.timber : ramp(C.fam, 'stone');
      return sprite(w + 50, hw + dep + 30, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.2)');
        face(g, 0, -hw, w, hw, C.style === 'gal' ? 'planks' : 'ashlar', wall, f, b.r * 7);
        g.r(w / 2 - 18, -40, 36, 40, f('#1a140e'));
        for (let x = w / 2 - 18; x < w / 2 + 18; x += 9) g.r(x, -40, 1, 40, f(K.base.timber[2]));
        g.r(w / 2 - 18, -40, 36, 2, f(K.base.timber[2]));
        roof(g, -2, -hw, w + 4, dep, flat(C) ? 'flat' : 'tile', flat(C) ? ramp(C.fam, 'plaster') : roofRamp(C, b.r), f, {});
        hay(g, w + 12, 0, 16, f); cart(g, 16, 0, f);
      });
    },
    shrine(b, C, f) {   // (the temples: siege-temples.js)
      if (C.style === 'est') return BLD.domehouse(Object.assign({}, b, { r: 0.9 }), C, f);
      const TP = II.siegeTemples, st = ramp(C.fam, 'stone');
      if (flat(C)) return TP.punic({ w: b.w - 1, dep: Math.min(b.dep * 0.6, b.w * 0.6), wallM: 5.5, pillars: C.style === 'pun', st, pl: X.white, f });   // (Egypt's: a chapel)
      return TP.classical({ w: b.w - 1, dep: Math.min(b.dep, b.w * 0.7), order: 'ionic', cols: 4, colM: 5.5, steps: 3, st, pl: ramp(C.fam, 'plaster'), rf: roofRamp(C, 0.2), f });
    },
    garden(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, wall = wallRamp(C, b.r);
      return sprite(w, dep + 100, g => {
        g.r(0, -dep, w, dep, f(K.base.grass[2]));
        for (let i = 0; i < 40; i++) g.r(Math.floor(hash(i + b.r * 9) * w), -Math.floor(hash(i * 3 + b.r) * dep), 3, 1, f(K.base.grass[3]));
        const n = Math.max(2, Math.floor(w / 46));
        for (let i = 0; i < n; i++) tree(g, 20 + i * (w - 40) / Math.max(1, n - 1), -dep * 0.45 + (i % 2) * 14, flat(C) ? 'palm' : i % 2 ? 'cypress' : 'olive', 1, f);
        g.r(0, -16, w, 16, f(wall[2])); g.r(0, -16, w, 2, f(wall[3]));                       // its wall, its gate
        g.r(w / 2 - 8, -16, 16, 16, f('#3a2a1a'));
        if (b.r > 0.5) { g.r(w - 30, -24, 14, 8, f(ramp(C.fam, 'stone')[2])); g.r(w - 28, -24, 10, 3, f(K.base.water[1])); }   // a well
      });
    },
    dyeworks(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, wall = wallRamp(C, b.r);
      return sprite(w, dep + 60, g => {
        g.r(0, -dep, w, dep, f(K.base.sand[2]));
        for (let i = 0; i < 3; i++) { const vx = 20 + i * 40; g.r(vx - 14, -30, 28, 12, f(ramp(C.fam, 'stone')[2])); g.r(vx - 12, -30, 24, 4, f(X.purple[1 + (i % 2)])); }
        for (let i = 0; i < 2; i++) { const rx = w - 70 + i * 34; g.r(rx, -46, 2, 46, f(K.base.timber[1])); g.r(rx + 28, -46, 2, 46, f(K.base.timber[1])); g.r(rx, -46, 30, 2, f(K.base.timber[2]));
          for (let k = 0; k < 4; k++) g.r(rx + 2 + k * 7, -44, 6, 18 + (k % 2) * 6, f(X.purple[2 + (k % 2)])); }
        g.r(0, -14, w, 14, f(wall[2])); g.r(0, -14, w, 2, f(wall[3])); g.r(w / 2 - 8, -14, 16, 14, f('#3a2a1a'));
      });
    },
    // Egypt and the East
    mudhouse(b, C, f) {
      const two = b.r > 0.6, w = b.w * PX, dep = b.dep * PD, hw = (two ? 6.4 : 3.4) * PX, wall = wallRamp(C, b.r);
      return sprite(w, hw + dep + 60, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.18)');
        face(g, 0, -hw, w, hw, wall === MUD ? 'mud' : 'plaster', wall, f, b.r * 313);
        door(g, 8 + Math.floor(b.r * (w - 30)), 14, 26, f, false);
        for (let x = 12; x < w - 14; x += 30) win(g, x, -hw + 10, f, false);
        if (two) for (let x = 24; x < w - 14; x += 30) win(g, x, -30, f, false);
        roof(g, 0, -hw, w, dep, 'flat', wall, f);
        // the roof's life: a reed shelter, carpets airing, jars, a stair-hut
        if (b.r > 0.25) { g.r(8, -hw - dep + 6, 30, 14, f('#b89a5a')); for (const x of [8, 37]) g.r(x, -hw - dep + 6, 1, 20, f(K.base.timber[1])); for (let x = 10; x < 36; x += 3) g.r(x, -hw - dep + 7, 1, 12, f('#9a7e46')); }
        if (C.style === 'est' && b.r > 0.4) { const cl = CLOTH[Math.floor(b.r * 5) % CLOTH.length]; g.r(w - 46, -hw - dep + 8, 30, 16, f(cl[0])); g.r(w - 44, -hw - dep + 10, 26, 2, f(cl[1])); g.r(w - 44, -hw - dep + 20, 26, 2, f(cl[1])); for (let x = w - 42; x < w - 18; x += 6) g.r(x, -hw - dep + 14, 3, 3, f(cl[1])); }
        if (b.r > 0.7) for (let i = 0; i < 3; i++) g.r(w - 18 - i * 7, -hw - 12, 5, 9, f('#a85a32'));
        if (C.style === 'egy' && b.r < 0.3) tree(g, w + 6, 0, 'palm', 0.9, f);
      });
    },
    dovecote(b, C, f) {
      // the Egyptian pigeon tower: a tapering mud tower studded with pots, birds on its rim
      const w = b.w * PX, H = 9 * PX;
      return sprite(w + 20, H + 60, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.2)');
        for (let j = 0; j < H; j++) { const ww = Math.round(w / 2 * (1 - j / H * 0.35)); g.r(w / 2 - ww, -j - 1, 2 * ww, 1, f(MUD[j % 7 === 0 ? 1 : 3])); g.r(w / 2 + ww - 3, -j - 1, 3, 1, f(MUD[1])); }
        for (let j = 14; j < H - 10; j += 9) for (let x = 6 + (j % 2) * 5; x < w - 6; x += 10) { const inset = Math.round(w / 2 * (j / H * 0.35)); if (x > inset && x < w - inset) { g.r(x, -j - 4, 5, 4, f('#3a2a1a')); g.r(x, -j - 4, 5, 1, f('#a85a32')); } }
        g.r(w * 0.18, -H - 4, w * 0.64, 4, f(MUD[4]));
        for (let i = 0; i < 6; i++) g.r(w * 0.2 + i * (w * 0.1), -H - 7 - (i % 2), 3, 2, f('#eeeae0'));
        door(g, w / 2 - 6, 12, 22, f, false);
      });
    },
    domehouse(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, hw = 4.2 * PX, wall = wallRamp(C, b.r * 0.5 + 0.5), dome = C.style === 'est' && b.r > 0.5 ? ramp(C.fam, 'tile') : wall;
      return sprite(w, hw + dep + 110, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.18)');
        face(g, 0, -hw, w, hw, 'plaster', wall, f, b.r * 211);
        door(g, w / 2 - 8, 16, 30, f, true);
        for (const x of [12, w - 22]) win(g, x, -hw + 14, f, false);
        roof(g, 0, -hw, w, dep, 'flat', wall, f);
        // the dome on its drum, light on its left
        const R = Math.round(Math.min(w, dep * 1.6) * 0.32), cx = w / 2, by = -hw - dep / 2 + 4;
        g.r(cx - R, by - 10, 2 * R, 10, f(wall[2]));
        for (let j = 0; j <= R; j++) { const ww = Math.round(Math.sqrt(R * R - j * j)); for (let x = -ww; x < ww; x++) g.r(cx + x, by - 10 - j, 1, 1, f(dome[x < -ww * 0.3 ? 4 : x > ww * 0.45 ? 2 : 3])); }
        g.r(cx - 1, by - 12 - R, 3, 4, f(K.base.iron[2]));
      });
    },
    iwan(b, C, f) {
      // a hall open to its court under one great vault, smaller arches either side, a stucco frieze
      const w = b.w * PX, dep = b.dep * PD, hw = 9 * PX, wall = ramp(C.fam, 'plaster');
      return sprite(w, hw + dep + 40, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.2)');
        face(g, 0, -hw, w, hw, 'plaster', wall, f, b.r * 97);
        const aw = Math.round(w * 0.34), ax = w / 2 - aw / 2, ah = Math.round(hw * 0.78);
        g.r(ax, -ah + aw / 2, aw, ah - aw / 2, f('#1e140c'));
        for (let j = 0; j <= aw / 2; j++) { const ww = Math.round(Math.sqrt((aw / 2) ** 2 - j * j)); g.r(w / 2 - ww, -ah + aw / 2 - j, 2 * ww, 1, f('#1e140c')); }
        for (let j = 0; j <= aw / 2 + 4; j++) { const ww = Math.round(Math.sqrt((aw / 2 + 4) ** 2 - j * j)); g.r(w / 2 - ww, -ah + aw / 2 - j, 3, 1, f(wall[4])); g.r(w / 2 + ww - 3, -ah + aw / 2 - j, 3, 1, f(wall[4])); }
        g.r(ax + 10, -32, aw - 20, 32, f('#3a2614'));                                   // its throne-room's glow
        for (const sx of [ax - aw * 0.55, ax + aw + aw * 0.2]) { const sw = aw * 0.35, sh = hw * 0.4; g.r(sx, -sh, sw, sh, f('#2a1e12')); for (let j = 0; j <= sw / 2; j++) { const ww = Math.round(Math.sqrt((sw / 2) ** 2 - j * j)); g.r(sx + sw / 2 - ww, -sh - j, 2 * ww, 1, f('#2a1e12')); } }
        for (let x = 4; x < w - 4; x += 8) { g.r(x, -hw + 6, 5, 5, f(wall[4])); g.r(x + 1, -hw + 7, 3, 3, f(wall[2])); }   // the frieze
        roof(g, 0, -hw, w, dep, 'flat', wall, f);
        merlons(g, 0, w, -hw - dep + 2, 'stepped', wall);
      });
    },
    caravanserai(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, hw = 5 * PX, wall = MUD;
      return sprite(w, hw + dep + 30, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.2)');
        face(g, 0, -hw, w, hw, 'mud', wall, f, b.r * 51);
        g.r(w / 2 - 20, -48, 40, 48, f('#1e140c'));
        for (let j = 0; j <= 20; j++) { const ww = Math.round(Math.sqrt(400 - j * j)); g.r(w / 2 - ww, -48 - j, 2 * ww, 1, f('#1e140c')); }
        for (let x = 10; x < w - 10; x += 26) if (Math.abs(x - w / 2) > 30) g.r(x, -hw + 10, 6, 10, f('#1e140c'));
        roof(g, 0, -hw, w, dep, 'flat', wall, f);
        g.r(8, -hw - dep + 10, w - 16, dep - 18, f(K.base.sand[2]));                    // its court, seen over the roof
        for (let i = 0; i < 3; i++) { const cx = 30 + i * 40; g.r(cx, -hw - dep + 24, 18, 9, f('#b8945a')); g.r(cx + 16, -hw - dep + 20, 5, 6, f('#b8945a')); g.r(cx + 3, -hw - dep + 31, 2, 5, f('#7a5a32')); g.r(cx + 13, -hw - dep + 31, 2, 5, f('#7a5a32')); }   // camels
      });
    },
    // the Gauls
    round(b, C, f) { return roundhouse(b, f, b.w / 2 - 0.5, false); },
    bigRound(b, C, f) { return roundhouse(b, f, b.w / 2 - 0.5, true); },
    longhouse(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD, hw = 2.6 * PX;
      return sprite(w, hw + dep + 90, g => {
        g.r(3, 0, w, 4, 'rgba(0,0,0,0.2)');
        face(g, 0, -hw, w, hw, 'wattle', K.base.earth, f, b.r * 3);
        for (let x = 0; x < w; x += 26) g.r(x, -hw, 3, hw, f(K.base.timber[1]));
        door(g, w / 2 - 8, 16, 26, f, false);
        roof(g, -6, -hw, w + 12, dep, 'thatch', K.base.thatch, f, { hip: true });
        if (b.r > 0.6) { g.r(w / 2 - 22, -hw - 2, 3, 6, f(K.base.timber[3])); g.r(w / 2 + 19, -hw - 2, 3, 6, f(K.base.timber[3])); }
      });
    },
    granary(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD;
      return sprite(w, dep + 90, g => {
        for (const x of [4, w / 2 - 2, w - 8]) g.r(x, -14, 4, 14, f(K.base.timber[1]));
        face(g, 0, -40, w, 26, 'planks', K.base.timber, f, b.r);
        roof(g, -4, -40, w + 8, dep, 'thatch', K.base.thatch, f, { hip: true });
        for (let j = 0; j < 7; j++) g.r(w / 2 - 6 + j, -14 + j * 2, 2, 1, f(K.base.timber[3]));     // its ladder
      });
    },
    pen(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD;
      return sprite(w + 10, dep + 40, g => {
        g.r(0, -dep, w, dep, f(K.base.earth[3]));
        for (let i = 0; i < 26; i++) g.r(Math.floor(hash(i + b.r * 5) * w), -Math.floor(hash(i * 7 + b.r) * dep), 3, 1, f(K.base.earth[2]));
        for (let i = 0; i < 5; i++) animal(g, 14 + hash(i + b.r) * (w - 40), -8 - hash(i * 3 + b.r) * (dep - 20), i % 3 ? 'sheep' : 'pig', f);
        hay(g, w - 22, -dep + 22, 14, f);
        for (let x = 0; x < w; x += 6) g.r(x, -12, 2, 12, f(K.base.timber[2]));
        g.r(0, -10, w, 2, f(K.base.timber[3])); g.r(0, -5, w, 2, f(K.base.timber[3]));
      });
    },
    tannery(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD;
      return sprite(w, dep + 60, g => {
        g.r(0, -dep, w, dep, f(K.base.earth[2]));
        for (let i = 0; i < 3; i++) { const fx = 10 + i * 36; g.r(fx, -40, 2, 40, f(K.base.timber[1])); g.r(fx + 26, -40, 2, 40, f(K.base.timber[1])); g.r(fx, -40, 28, 2, f(K.base.timber[2])); g.r(fx + 3, -36, 22, 24, f(K.base.hide[2 + (i % 2)])); }
        for (let i = 0; i < 2; i++) { g.r(w - 40 + i * 18, -14, 14, 12, f(K.base.timber[2])); g.r(w - 38 + i * 18, -14, 10, 3, f('#5a4a2a')); }
      });
    },
    compound(b, C, f) {
      const w = b.w * PX, dep = b.dep * PD;
      const a = roundhouse(b, f, 4, false), c = roundhouse(b, f, 5.5, true);
      return sprite(w, dep + 140, g => {
        g.r(0, -dep, w, dep, f(K.base.earth[3]));
        g.blit(c, w * 0.42, -dep * 0.62);
        g.blit(a, w * 0.06, -dep * 0.3);
        for (let x = 0; x < w; x += 4) { const hh = 30 + Math.round(h2(x, b.r) * 6); g.r(x, -hh, 3, hh, f(K.base.timber[2])); g.r(x, -hh, 1, hh, f(K.base.timber[3])); }
        g.r(w / 2 - 12, -34, 24, 34, f('#2a1e12')); g.r(w / 2 - 14, -38, 28, 4, f(K.base.timber[1]));
      });
    },
  };

  // ── The forum's buildings, the hill's, the theatre ──────────────────────────
  function forumProps(S, f) {
    const C = S.C, F = S.F, w = F.w * PX, st = ramp(C.fam, 'stone'), pl = ramp(C.fam, 'plaster'), market = C.forum === 'gmarket';
    const props = [], at = (xm, dm, sp) => props.push({ x: F.x0 + xm, d: F.d0 + dm, sp });
    const back = (F.d1 - F.d0) - 4;
    if (C.forum === 'bazaar') {
      at(2, back, sprite(w - 4 * PX, 150, g => {                                            // its arcade, carpets hung in the arches
        const ww = w - 4 * PX, hh = 6 * PX, wall = ramp(C.fam, 'plaster');
        face(g, 0, -hh, ww, hh, 'plaster', wall, f, 17);
        for (let x = 8, k = 0; x < ww - 30; x += 36, k++) {
          g.r(x, -hh + 26, 26, hh - 26, f('#1e140c'));
          for (let j = 0; j <= 13; j++) { const aw = Math.round(Math.sqrt(169 - j * j)); g.r(x + 13 - aw, -hh + 26 - j, 2 * aw, 1, f('#1e140c')); }
          const cl = CLOTH[k % CLOTH.length]; g.r(x + 4, -hh + 22, 18, 34, f(cl[0])); for (let y = -hh + 26; y < -hh + 54; y += 6) g.r(x + 6, y, 14, 2, f(cl[1]));
        }
        roof(g, 0, -hh, ww, 30, 'flat', wall, f);
        for (let x = 20; x < ww - 20; x += 60) { const R = 12; for (let j = 0; j <= R; j++) { const aw = Math.round(Math.sqrt(R * R - j * j)); g.r(x - aw, -hh - 18 - j, 2 * aw, 1, f(wall[j > R * 0.6 ? 4 : 3])); } }   // its little domes
      }));
    } else if (C.forum === 'agora' || C.forum === 'pmarket') {
      at(2, back, sprite(w - 4 * PX, 170, g => {                                            // the stoa
        const ww = w - 4 * PX, hh = 6.5 * PX;
        g.r(0, -hh, ww, hh, f(pl[1]));
        for (let x = 4; x < ww - 8; x += 18) { g.r(x, -hh, 8, hh, f(pl[4])); g.r(x + 6, -hh, 2, hh, f(pl[2])); }
        g.r(0, -hh - 10, ww, 10, f(pl[3])); g.r(0, -hh - 10, ww, 1, f(pl[4]));
        if (flat(C)) roof(g, 0, -hh - 10, ww, 40, 'flat', pl, f); else roof(g, -2, -hh - 10, ww + 4, 40, 'tile', ramp(C.fam, 'tile'), f, {});
      }));
    } else if (C.forum === 'forum') {
      at(2, back, sprite(w - 4 * PX, 230, g => {                                            // the basilica
        const ww = w - 4 * PX, hh = 7 * PX;
        face(g, 0, -hh, ww, hh, 'brick', K.base.brick, f, 3);
        for (let x = 14; x < ww - 20; x += 34) { g.r(x, -hh + 16, 14, 26, f('#1e1810')); for (let j = 0; j < 7; j++) g.r(x + j, -hh + 9 + j, 14 - 2 * j, 1, f('#1e1810')); }
        face(g, ww * 0.2, -hh - 4 * PX, ww * 0.6, 4 * PX, 'brick', K.base.brick, f, 9);           // the clerestory
        for (let x = ww * 0.2 + 12; x < ww * 0.8 - 12; x += 26) g.r(x, -hh - 4 * PX + 12, 10, 14, f('#1e1810'));
        roof(g, ww * 0.2 - 2, -hh - 4 * PX, ww * 0.6 + 4, 30, 'tile', ramp(C.fam, 'tile'), f, {});
        roof(g, -2, -hh, ww + 4, 26, 'tile', ramp(C.fam, 'tile'), f, {});
      }));
    } else {
      at(F.w / 2 - 13, back, BLD.longhouse({ w: 26, dep: 10, r: 0.8 }, C, f));            // the chief's hall
    }
    if (C.forum === 'bazaar') at(F.w / 2 - 3, (F.d1 - F.d0) / 2, sprite(80, 30, g => {           // its pool
      g.r(0, -14, 76, 14, f(ramp(C.fam, 'stone')[3])); g.r(3, -12, 70, 9, f(K.base.water[2])); g.r(6, -10, 30, 1, f(K.base.water[3]));
      for (let i = 0; i < 4; i++) g.r(8 + i * 20, -20, 6, 6, f(i % 2 ? '#8a3a2a' : '#3a6a8a'));
    }));
    else if (market) at(F.w / 2, (F.d1 - F.d0) / 2, sprite(60, 130, g => tree(g, 30, 0, 'oak', 1.6, f)));   // the oak
    else at(F.w / 2 - 1, (F.d1 - F.d0) / 2, sprite(30, 120, g => {                           // a statue on its plinth
      g.r(4, -26, 22, 26, f(st[3])); g.r(4, -26, 22, 3, f(st[4])); g.r(4, -3, 22, 3, f(st[1]));
      g.r(11, -60, 8, 34, f('#5a6a52')); g.r(8, -52, 14, 6, f('#5a6a52')); g.r(13, -66, 5, 6, f('#6a7a62')); g.r(19, -64, 2, 14, f('#4a5a42'));
    }));
    if (flat(C)) { at(F.w * 0.2, 14, sprite(40, 110, g => tree(g, 20, 0, 'palm', 1, f))); at(F.w * 0.78, 16, sprite(40, 110, g => tree(g, 20, 0, 'palm', 1.1, f))); }
    for (let i = 0; i < 7; i++) {
      const cols = CLOTH[(i + S.seed) % CLOTH.length];
      at(3 + i * (F.w - 8) / 7, 3 + (i % 2) * 4, sprite(40, 60, g => { awning(g, 0, -34, 34, cols, f); g.r(2, -12, 30, 12, f(K.base.timber[2])); goods(g, 4, -12, f, i * 7 + S.seed); }));
    }
    at(F.w * 0.85, (F.d1 - F.d0) * 0.55, sprite(30, 40, g => { g.r(0, -10, 22, 10, f(st[2])); g.r(2, -10, 18, 3, f(K.base.water[1])); g.r(0, -10, 22, 1, f(st[3])); }));
    return props;
  }
  const TERRACE = 6;                                            // the hill's terrace, m above the town
  const BANK = 5, FLANK = 4;                                    // its bank to the front, its flanks: m their slopes run (siege-scene.js paints them)
  // The hill's pieces, none standing taller on the screen than the far wall's top behind it (the town drawn
  // without perspective, a taller one would show over the wall, as if beyond it): else it stands forward till
  // it is — its painted top read off its sprite.
  // view (the camera's, siege-scene.js): { kd (its depth's ratio at d: the pieces' depths by it), roomAt (the
  // room under the far wall's top over a thing at d, h m up) } — none, the climbing camera's one scale.
  function hillPieces(S, fz, view) {
    const V = view || { kd: () => 1, roomAt: (d, h) => (DMAX - 1 - d) * PD + (S.WHm + 1 - (h || 0)) * PX };
    const out = hillPiecesOf(S, fz, V);
    out.forEach(p => {
      if (!p.h || p.keep) return;   // (the terrace's own face; a piece of a whole)
      const top = paintedTop(p.sp);
      for (let i = 0; i < 40 && top > V.roomAt(p.d, p.h) && p.d > S.hill.d0 + BANK + 2; i++) p.d -= 1;
    });
    return out;
  }
  // a sprite's painted top over its foot (px): its first row with anything in it (kept as it was painted;
  // else read off it)
  function paintedTop(sp) {
    if (sp.top != null) return sp.top;
    const w = sp.cv.width, h = sp.cv.height, d = sp.cv.getContext('2d').getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 16) return -sp.oy - y;
    return 0;
  }
  function hillPiecesOf(S, fz, V) {
    const dk = (dd, dep) => dep * V.kd(dd, dep);   // (a piece's depth as the camera draws it)
    const C = S.C, H = S.hill, st = ramp(C.fam, 'stone'), pl = ramp(C.fam, 'plaster'), out = [];
    const mid = H.d0 + 14, f1 = fz(mid), cx = (H.x0 + H.x1) / 2;
    const extra = { med: ['shrine', 'townhouse', 'shrine'], sel: ['shrine', 'domehouse', 'shrine'], egy: ['shrine', 'dovecote', 'shrine'], est: ['domehouse', 'iwan', 'domehouse'],
      pun: ['shrine', 'townhouse', 'shrine'], gal: ['bigRound', 'granary', 'bigRound'] }[C.style] || [];
    extra.forEach((t, i) => {
      const L = SIEGE_LOTS[t], wM = L[0] + 1, x = i === 0 ? H.x0 + FLANK + 2 : i === 2 ? H.x1 - wM - FLANK - 2 : (i % 2 ? cx + 18 + 6 : cx - 18 - wM), dd = H.d0 + (i === 1 ? 30 : 20);
      out.push({ x: i === 1 ? (H.side > 0 ? H.x1 - wM - 26 : H.x0 + 26) : x, d: dd, h: TERRACE, sp: BLD[t]({ w: wM, dep: dk(dd, L[2]), r: 0.25 + i * 0.3, x: 0, d: dd }, C, fz(dd)) });
    });
    if (C.style !== 'gal' && C.style !== 'est') for (let i = 0; i < 4; i++) {
      const sx = cx + (i < 2 ? -1 : 1) * (8 + (i % 2) * 9) - 1;
      out.push({ x: sx, d: H.d0 + BANK + 1.5, h: TERRACE, sp: sprite(20, 60, g => { const st = ramp(C.fam, 'stone'); g.r(2, -14, 14, 14, f1(st[3])); g.r(2, -14, 14, 2, f1(st[4])); g.r(6, -40, 6, 26, f1('#6a7a62')); g.r(4, -34, 10, 5, f1('#6a7a62')); g.r(7, -45, 4, 5, f1('#7a8a72')); }) });
    }
    for (let i = 0; i < 6; i++) { const tx = H.x0 + FLANK + 3 + i * (H.x1 - H.x0 - 2 * FLANK - 6) / 5, td = H.d0 + BANK + 1 + (i % 2) * 22; if (Math.abs(tx - cx) > 18) out.push({ x: tx, d: td, h: TERRACE, sp: sprite(30, 110, g => tree(g, 0, 0, flat(C) ? 'palm' : C.style === 'gal' ? 'oak' : 'cypress', 1, fz(td))) }); }
    const TP = II.siegeTemples, room = dd => Math.max(6, H.d1 - dd - 2), GILT = ['#5e4a26', '#7e6430', '#9c7e3c', '#b8964a', '#d0ae5e'];   // (a temple's depth: no further back than the hill)
    if (C.hill === 'sanctuary') {
      // (in pieces, each at its own depth: kept together where they stand)
      const sd0 = mid - 6;
      TP.sanctuary({ w: 36, dep: Math.min(20, room(sd0)), f: f1, dk: (dd, dep) => dk(sd0 + dd, dep) }).forEach(p => out.push({ x: cx - 18 + p.x, d: sd0 + p.d, h: TERRACE, sp: p.sp, keep: true }));
      return out;
    }
    if (C.hill === 'tophet') {
      out.push({ x: cx - 10, d: mid + 4, h: TERRACE, sp: TP.punic({ w: 20, dep: dk(mid + 4, Math.min(8, room(mid + 4))), wallM: 9, pillars: true, st, pl: X.white, f: f1 }) });
      out.push({ x: cx + 14, d: mid - 6, h: TERRACE, sp: sprite(60, 140, g => { g.r(20, -120, 14, 120, f1(st[3])); g.r(20, -120, 3, 120, f1(st[4])); for (let j = 0; j < 8; j++) g.r(20 + j, -128 + j, 14 - 2 * j, 1, f1(st[4])); }) });
      out.push({ x: cx - 27, d: mid - 8, h: TERRACE, sp: TP.stelae({ w: 15, dep: dk(mid - 8, 8), st, f: f1 }) });
      return out;
    }
    if (C.hill === 'pylon') {
      // Egypt: the temple's pylon gate, its flags, its reliefs; two obelisks before it; sphinxes up the stair
      const sand = ramp(C.fam, 'stone'), gran = ['#4a2e2a', '#6a423a', '#8a584a', '#a8705e', '#c48a76'];
      out.push({ x: cx - 17, d: mid + 8, h: TERRACE, sp: TP.pylon({ w: 34, h: 11, dep: dk(mid + 8, 6), f: f1 }) });
      [cx - 21, cx + 19].forEach(ox => out.push({ x: ox, d: mid - 1, h: TERRACE, sp: sprite(28, 17 * PX + 20, g => {
        const OH = 16 * PX;
        for (let j = 0; j < OH; j++) { const ww = Math.round(14 - j / OH * 6); g.r(14 - ww / 2, -j - 1, ww, 1, f1(gran[j % 13 === 0 ? 2 : 3])); g.r(14 + ww / 2 - 2, -j - 1, 2, 1, f1(gran[1])); }
        for (let j = 0; j < 8; j++) g.r(14 - 4 + j / 2, -OH - 1 - j, 8 - j, 1, f1('#e8c060'));      // its gilded tip
        for (let j = 20; j < OH - 20; j += 9) g.r(12, -j, 4, 2, f1(gran[1]));                       // its hieroglyphs
        g.r(4, -8, 20, 8, f1(sand[2]));
      }) }));
      for (let k = 0; k < 4; k++) [-1, 1].forEach(sd => out.push({ x: cx + sd * 6 - (sd < 0 ? 3 : 0), d: H.d0 + 2 + k * 3, h: TERRACE * Math.min(1, (2 + k * 3) / BANK), sp: sprite(40, 30, g => {
        const dir = sd;   // a sphinx on its plinth: its lion body, its paws, its head in the striped nemes, facing the stair
        g.r(0, -5, 38, 5, f1(sand[1])); g.r(0, -5, 38, 1, f1(sand[3]));
        g.r(5, -13, 24, 8, f1(sand[2])); g.r(5, -13, 24, 1, f1(sand[4])); g.r(5, -6, 24, 1, f1(sand[0]));
        g.r(dir < 0 ? 29 : -1, -8, 9, 3, f1(sand[3]));
        const hx = dir < 0 ? 26 : 1; g.r(hx, -24, 10, 12, f1('#d8b060')); g.r(hx + 3, -20, 4, 6, f1(sand[3])); g.r(hx + 3, -21, 4, 1, f1('#3a2a1a'));
        for (let j = 0; j < 12; j += 3) { g.r(hx, -24 + j, 2, 2, f1('#3a6a8a')); g.r(hx + 8, -24 + j, 2, 2, f1('#3a6a8a')); }
      }) }));
      return out;
    }
    if (C.hill === 'firetemple') {
      // Parthia: the king's iwan on the citadel; the fire temple under its dome, the flame in its arches
      out.push({ x: cx - 14, d: mid + 4, h: TERRACE, sp: BLD.iwan({ w: 28, dep: dk(mid + 4, 9), r: 0.7 }, C, f1) });
      out.push({ x: cx + 17, d: mid - 2, h: TERRACE, sp: TP.fireTemple({ w: 11, dep: dk(mid - 2, Math.min(8, room(mid - 2))), st: ramp(C.fam, 'stone'), f: f1 }) });
      return out;
    }
    // the classical temple: Rome's Capitol on its podium, Corinthian, its dedication; the Greeks' on their
    // steps, Doric and painted (the Seleucids' Ionic)
    const tw = Math.min((H.x1 - H.x0) * 0.62, 22), cap = C.hill === 'capitol', tdep = Math.min(tw * (cap ? 0.6 : 0.7), room(mid));
    out.push({ x: cx - tw / 2, d: mid, h: TERRACE, sp: TP.classical({ w: tw, dep: dk(mid, tdep), order: cap ? 'corinthian' : C.style === 'sel' ? 'ionic' : 'doric',
      cols: cap ? 6 : 8, colM: cap ? 9 : 8, podium: cap ? 3 : 0, steps: cap ? 0 : 3, painted: !cap, inscribe: cap, st, pl, rf: cap ? GILT : pl, f: f1, top: V.roomAt(mid, TERRACE) }) });   // (the Capitol's roof of gilded bronze tiles, a Greek temple's of marble)
    return out;
  }
  function theatreSprite(S, b, f) {
    const st = ramp(S.C.fam, 'stone'), w = (b.x1 - b.x0) * PX, dep = (b.d1 - b.d0) * PD;
    return sprite(w, dep + 130, g => {
      g.r(0, -dep, w, dep, f(K.base.grass[2]));
      const cx = w / 2, R0 = w * 0.46;
      for (let k = 0; k < 16; k++) {                                       // the seats, row on row up the hill
        const rr = R0 - k * (R0 * 0.045), y0 = -8 - k * 9;
        for (let x = -rr; x <= rr; x += 2) { const t = x / rr, y = y0 - Math.round(Math.sqrt(1 - t * t) * dep * 0.32); g.r(cx + x, y, 2, 3, f(st[k % 2 ? 3 : 2])); g.r(cx + x, y + 3, 2, 1, f(st[0])); }
      }
      g.r(cx - w * 0.3, -14, w * 0.6, 14, f(ramp(S.C.fam, 'plaster')[3]));   // the stage building
      for (let x = cx - w * 0.28; x < cx + w * 0.28; x += 20) g.r(x, -12, 8, 10, f('#2a2018'));
    });
  }

  window.II = window.II || {};
  II.siegeTown = Object.assign(II.siegeTown || {}, {
    plan, BLD, forumProps, hillPieces, theatreSprite, paintedTop,
    // the painting kit, shared with siege-art.js and siege-scene.js
    kit: { PX, PD, DMAX, DMIN, TERRACE, BANK, FLANK, K, X, MUD, merlons, hash, h2, rng, rgbOf, mix, ramp, sprite, gOf, face, roof, win, door, tree, treeSeason, cart },
  });
})();

;
// js/siege-temples.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-temples.js — the storm's temples, each people's (docs/features/Implemented/siege-v2.md §15i): the classical
// temple (Rome's on its podium, Corinthian, its dedication on the frieze; the Greeks' on their steps, Doric,
// painted; the Seleucids' Ionic; a town's small Ionic shrine), the Punic temple (Egyptianizing: its gorge
// cornice, its winged disk, its two pillars; Egypt's chapel without them) and the tophet's stelae, the
// Parthians' fire temple, the Gauls' sanctuary — each seen as the town is, from above the storm at ~32°:
// its front, and its roof or its top going back in depth. Sprites { cv, ox, oy, geo }, foot at (0, 0),
// painted with siege-town.js's kit (f: the haze at its depth).
// Load order: after siege-town.js. Public surface: II.siegeTemples.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const T = II.siegeTown.kit, { PX, PD, K, X, sprite, face, h2, tree } = T;
  const GOLD = ['#8a6a2a', '#b8903a', '#d8b060', '#f0d888'], DARK = '#1e1810';
  const PAINT = { red: '#9a4a32', blue: '#3a5276', deep: '#26324a', ochre: '#c8a050', sky: '#4a6684' };

  // A filled triangle, row by row.
  function tri(g, ax, ay, bx, by, cx, cy, col) {
    const E = [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]];
    for (let y = Math.floor(Math.min(ay, by, cy)); y <= Math.ceil(Math.max(ay, by, cy)); y++) {
      const xs = [];
      E.forEach(([x0, y0, x1, y1]) => { if (y0 !== y1 && y >= Math.min(y0, y1) && y < Math.max(y0, y1)) xs.push(x0 + (y - y0) * (x1 - x0) / (y1 - y0)); });
      if (xs.length >= 2) { const a = Math.round(Math.min(...xs)), b = Math.round(Math.max(...xs)); g.r(a, y, b - a, 1, col); }
    }
  }
  const disc = (g, cx, cy, r, col) => { for (let j = -r; j <= r; j++) { const h = Math.floor(Math.sqrt(r * r - j * j + 0.3)); g.r(cx - h, cy + j, 2 * h + 1, 1, col); } };
  // A square's pyramid roof seen from above: its foot's front edge at y0 (x0 to x0 + w), its back D px up
  // the screen, its apex rise px over its middle — the back face first (seen while the roof is shallower
  // than the view), the left in the light, the right in shade, the front; thatch strokes on it.
  function pyramid(g, x0, y0, w, D, rise, P, f, thatch) {
    const ax = x0 + w / 2, ay = y0 - D / 2 - rise, FL = [x0, y0], FR = [x0 + w, y0], BL = [x0, y0 - D], BR = [x0 + w, y0 - D], A = [ax, ay];
    // [its corners, its colour, its strokes' colours]: the back only while the roof is shallower than the view
    const faces = (rise < D / 2 ? [[BL, BR, A, P[1], [P[0], P[2]]]] : []).concat([[FL, BL, A, P[3], [P[2], P[4]]], [FR, BR, A, P[1], [P[0], P[2]]], [FL, FR, A, P[2], [P[1], P[4]]]]);
    faces.forEach(([p, q, r, col, st]) => {
      tri(g, p[0], p[1], q[0], q[1], r[0], r[1], f(col));
      if (!thatch) return;
      const n = Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 18;   // (strokes by its area)
      for (let i = 0; i < n; i++) {
        let u = h2(i, p[0] + q[1]), v = h2(r[0] + i, p[1]);
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        g.r(Math.round(p[0] + u * (q[0] - p[0]) + v * (r[0] - p[0])), Math.round(p[1] + u * (q[1] - p[1]) + v * (r[1] - p[1])), 1, 2, f(st[i % 2]));
      }
    });
    g.r(Math.round(ax) - 1, Math.round(ay) - 3, 3, 4, f(P[0]));
  }

  // ── The classical temple ────────────────────────────────────────────────────
  // A column cw px wide standing on y, h px tall: lit on its left, shaded round to its right, fluted; its
  // base and its capital by its order — the Doric's cushion and slab, the Ionic's scrolls, the Corinthian's
  // bell of leaves under its volutes.
  function column(g, x, y, cw, h, order, pl, f) {
    const shade = i => (i < cw * 0.22 ? pl[4] : i < cw * 0.55 ? pl[3] : i < cw * 0.82 ? pl[2] : pl[1]);
    const capH = order === 'corinthian' ? 8 : 4, baseH = order === 'doric' ? 0 : 3, ty = y - h;
    for (let i = 0; i < cw; i++) g.r(x + i, ty + capH, 1, h - capH - baseH, f(shade(i)));
    for (let i = 1; i < cw - 1; i += 2) g.r(x + i, ty + capH + 2, 1, h - capH - baseH - 4, f(i < cw * 0.5 ? pl[3] : pl[1]));
    if (baseH) { g.r(x - 1, y - 3, cw + 2, 2, f(pl[3])); g.r(x - 2, y - 1, cw + 4, 1, f(pl[2])); }
    if (order === 'doric') { g.r(x - 1, ty + 2, cw + 2, 2, f(pl[3])); g.r(x - 2, ty, cw + 4, 2, f(pl[4])); }
    else if (order === 'ionic') {
      g.r(x - 1, ty, cw + 2, 2, f(pl[4]));
      [x - 3, x + cw].forEach(vx => { g.r(vx, ty + 1, 3, 3, f(pl[2])); g.r(vx + 1, ty + 2, 1, 1, f(pl[4])); });
    } else {
      for (let j = 0; j < 7; j++) { const ww = cw + Math.round(j * 0.7); g.r(Math.round(x + cw / 2 - ww / 2), ty + 8 - j, ww, 1, f(j % 2 ? pl[3] : pl[4])); }
      for (let i = 0; i < cw + 2; i += 2) g.r(x - 1 + i, ty + 4 + (i % 4 ? 0 : 2), 1, 2, f(pl[2]));
      g.r(x - 3, ty, cw + 6, 2, f(pl[4])); g.r(x - 3, ty + 2, 2, 2, f(pl[2])); g.r(x + cw + 1, ty + 2, 2, 2, f(pl[2]));
    }
  }
  // o: { w, dep (m), order: 'doric' | 'ionic' | 'corinthian', cols, colM (m), podium (m: Rome's, a stair up its
  // front between its cheeks) or steps (the Greeks' all round), painted (the Greeks' colours), inscribe (a
  // dedication on its frieze), st, pl (its stone, its marble), rf (its tiles), f, top (px: the most it may rise
  // over its foot on the screen) }.
  function classical(o) {
    const f = o.f, st = o.st, pl = o.pl, rf = o.rf, W = Math.round(o.w * PX), painted = !!o.painted;
    const stepH = 4, sH = (o.steps || 0) * stepH, podH = Math.round((o.podium || 0) * PX), colH = Math.round((o.colM || 8) * PX);
    const entH = Math.max(14, Math.round(colH * 0.22)), pedH = Math.max(8, Math.round(W * 0.13));
    const base = -(sH + podH), topC = base - 3 - colH, eave = topC - entH, apex = eave - pedH, cx = W / 2;
    // (its roof going back: no deeper than keeps it under o.top — the far wall's top behind it — and 2 m at least)
    const D = Math.max(16, Math.min(Math.round(o.dep * PD), o.top != null ? Math.round(o.top + apex - 22) : Infinity));
    const rake = x => eave - (eave - apex) * (1 - Math.min(1, Math.abs(Math.min(W, Math.max(0, x)) - cx) / cx));
    return sprite(W + 16, -apex + D + 30, g => {
      g.r(-4, 0, W + 8, 4, 'rgba(0,0,0,0.2)');
      // the roof, back from its gable: its two slopes (the left in the light), its cover tiles in rows down
      // the slope, its ridge, the antefixes along its eaves, the far gable's edge
      for (let x = -3; x <= W + 3; x++) {
        const y0 = Math.round(rake(x)) - 6, left = x < cx;
        for (let b = 0; b < D; b++) {
          const k = b % 4, n = h2(x * 7 + (b >> 2), b >> 2);   // (a tile its own shade, now and then: weathered, new, mossy)
          let i = left ? (k === 0 ? 1 : k === 1 ? 3 : 2) : (k === 0 ? 0 : k === 1 ? 2 : 1);
          if (h2(x * 3 + 1, b) < b / D * 0.5) i = Math.max(0, i - 1);   // (darker toward its far end: going away)
          let c = rf[i];
          if (k > 1 && n < 0.07) c = left ? rf[4] : rf[2]; else if (k > 1 && n > 0.94) c = n > 0.985 ? K.base.moss[1] : rf[0];
          g.r(x, y0 - b, 1, 1, f(c));
        }
        g.r(x, y0 - D - 1, 1, 2, f(pl[3]));                                            // the far gable's cornice, its top
      }
      for (let b = 0; b < D; b++) { g.r(Math.round(cx) - 1, Math.round(apex) - 6 - b, 3, 1, f(b % 4 ? rf[4] : rf[2])); if (b % 6 === 0) { g.r(-5, eave - 7 - b, 2, 3, f(pl[4])); g.r(W + 3, eave - 7 - b, 2, 3, f(pl[3])); } }
      g.r(Math.round(cx) - 1, Math.round(apex) - 13 - D, 2, 6, f(GOLD[1]));               // the far acroterion
      g.geo = { kind: 'tile', x0: 0, x1: W, eave: eave - 6, top: apex - 6 - D, back: eave - 6 - D, area: W * D };   // (a fire's hole in it)
      // its steps all round, or its podium and the stair up its front between the stair's cheeks
      if (podH) {
        face(g, 0, base, W, podH, 'ashlar', st, f, 7);
        g.r(-2, base, W + 4, 3, f(st[4])); g.r(-2, -4, W + 4, 4, f(st[1]));
        const sw = Math.round(W * 0.56), sx = Math.round(cx - sw / 2), n = Math.ceil(podH / 4);
        for (let s = 0; s < n; s++) { const y = -4 - s * 4; g.r(sx, y, sw, 4, f(st[s % 2 ? 2 : 3])); g.r(sx, y, sw, 1, f(st[4])); }
        g.r(sx - 7, base, 7, podH, f(st[3])); g.r(sx - 7, base, 7, 2, f(st[4])); g.r(sx + sw, base, 7, podH, f(st[2])); g.r(sx + sw, base, 7, 2, f(st[3]));
      }
      for (let s = 0; s < (o.steps || 0); s++) { const y = -(s + 1) * stepH - podH, ins = (o.steps - s) * 3; g.r(-ins, y, W + 2 * ins, stepH, f(st[2])); g.r(-ins, y, W + 2 * ins, 1, f(st[4])); g.r(-ins, y + stepH - 1, W + 2 * ins, 1, f(st[1])); }
      g.r(-2, base - 3, W + 4, 3, f(pl[4]));                                           // the floor of its porch, from above
      // its porch in shade, the cella's wall at its back, its door open on the god's gilded statue
      g.r(3, topC, W - 6, colH, f(pl[1]));
      const dw = Math.round(W * 0.16), dh = Math.round(colH * 0.66), dx = Math.round(cx - dw / 2), dy = base - 3 - dh;
      g.r(dx - 3, dy - 3, dw + 6, dh + 3, f(pl[3])); g.r(dx, dy, dw, dh, f(DARK));
      g.r(Math.round(cx) - 2, Math.round(dy + dh * 0.3), 4, Math.round(dh * 0.7) - 2, f(GOLD[1])); g.r(Math.round(cx) - 3, Math.round(dy + dh * 0.3), 6, 3, f(GOLD[2])); g.r(Math.round(cx) - 1, Math.round(dy + dh * 0.3) - 4, 2, 4, f(GOLD[2]));
      g.r(dx, dy, 3, dh, f('#5a4428')); g.r(dx + dw - 3, dy, 3, dh, f('#5a4428'));
      const n = o.cols, cw = Math.max(6, Math.min(12, Math.round(W / (n * 2.3)))), step = (W - 6 - cw) / (n - 1);
      for (let i = 0; i < n; i++) column(g, Math.round(3 + i * step), base - 3, cw, colH, o.order, pl, f);
      // the entablature: the architrave (its fasciae), the frieze (the Greeks' triglyphs and painted metopes;
      // a dedication; a running frieze), the cornice over its dentils
      const aH = Math.round(entH * 0.36), frH = Math.round(entH * 0.36), coH = entH - aH - frH, ay = topC - aH, fy = ay - frH, cy = fy - coH;
      g.r(0, ay, W, aH, f(pl[3])); g.r(0, ay + aH - 1, W, 1, f(pl[1]));
      if (o.order !== 'doric') { g.r(0, ay + Math.round(aH / 3), W, 1, f(pl[2])); g.r(0, ay + Math.round(aH * 2 / 3), W, 1, f(pl[2])); }
      g.r(0, fy, W, frH, f(pl[3]));
      if (o.order === 'doric') {
        const nt = Math.max(4, Math.round(W / 14)), sp = (W - 4) / nt;
        for (let i = 0; i <= nt; i++) {
          const tx = Math.round(i * sp);
          g.r(tx, fy, 4, frH, f(painted ? PAINT.blue : pl[2])); g.r(tx + 1, fy + 1, 1, frH - 2, f(painted ? PAINT.deep : pl[1])); g.r(tx + 2, fy + 1, 1, frH - 2, f(painted ? PAINT.deep : pl[1]));
          if (painted && i < nt) g.r(tx + 6, fy + 2, Math.max(1, Math.round(sp) - 8), frH - 4, f(PAINT.red));
        }
      } else if (o.inscribe) { for (let x = Math.round(W * 0.18); x < W * 0.82; x += 3) if (h2(x, 3) > 0.14) g.r(x, fy + Math.round(frH / 2) - 1, 2, 3, f(pl[1])); }
      else for (let x = 3; x < W - 3; x += 5) g.r(x, fy + 2, 2, frH - 4, f(painted ? PAINT.blue : pl[2]));
      g.r(-3, cy, W + 6, coH, f(pl[4])); g.r(-3, cy + coH - 1, W + 6, 1, f(pl[1]));
      for (let x = -2; x < W + 2; x += 3) g.r(x, cy + coH - 3, 2, 2, f(pl[2]));
      // the pediment: its tympanum (the Greeks' painted blue) with its figures, tallest in the middle,
      // the raking cornice over it, lit along its top
      for (let y = Math.ceil(apex); y < eave; y++) { const half = cx * (y - apex) / (eave - apex); g.r(Math.round(cx - half) + 3, y, Math.max(0, Math.round(2 * half) - 6), 1, f(painted ? PAINT.sky : pl[2])); }
      const tyH = eave - apex;
      for (let k = -4; k <= 4; k++) {
        const fx = Math.round(cx + k * W * 0.085), fh = Math.round((tyH - 5) * (1 - Math.abs(k) * 0.2));
        if (fh < 4) continue;
        g.r(fx - 1, eave - 1 - fh, 3, fh, f(pl[4])); g.r(fx - 1, eave - 3 - fh, 3, 2, f(pl[4])); g.r(fx + 2, Math.round(eave - 1 - fh * 0.6), 1, Math.round(fh * 0.6), f(pl[1]));
      }
      for (let x = -3; x <= W + 3; x++) { const y = Math.round(rake(x)); g.r(x, y - 6, 1, 5, f(pl[3])); g.r(x, y - 6, 1, 1, f(pl[4])); g.r(x, y - 1, 1, 1, f(pl[1])); }
      // the acroteria: a gilded figure on its apex, palmettes at its corners
      const ax = Math.round(cx), py = Math.round(apex) - 6;
      g.r(ax - 2, py - 12, 4, 12, f(GOLD[2])); g.r(ax - 5, py - 9, 10, 2, f(GOLD[2])); g.r(ax - 1, py - 15, 2, 3, f(GOLD[3])); g.r(ax + 1, py - 10, 1, 10, f(GOLD[0]));
      [-5, W].forEach(x => { g.r(x, eave - 14, 5, 8, f(painted ? PAINT.red : pl[4])); g.r(x + 1, eave - 17, 3, 3, f(painted ? PAINT.blue : pl[3])); });
    });
  }

  // ── The Punic temple; Egypt's chapel ────────────────────────────────────────
  // o: { w, dep (m), wallM, st, pl, f, pillars (the two free-standing pillars before its door, their scroll
  // capitals), roofs (its flat roof seen from above, back to its rear, an altar on it) }: a cella on its
  // podium, its plaster face, the roll at its corners and under its gorge cornice — the gorge flaring out,
  // painted in upright bands — its doorway in stepped jambs, the winged sun disk over it.
  function punic(o) {
    const f = o.f, pl = o.pl, st = o.st, W = Math.round(o.w * PX), D = Math.round(o.dep * PD), wH = Math.round((o.wallM || 7) * PX);
    const podH = 10, gH = 12, top = -podH - wH, cx = Math.round(W / 2);
    const bands = [PAINT.red, PAINT.blue, PAINT.ochre];
    return sprite(W + 24, wH + podH + gH + D + 40, g => {
      g.r(-4, 0, W + 8, 4, 'rgba(0,0,0,0.2)');
      // its flat roof from above, its parapet's lips, an altar on it
      const ry = top - gH - 2;
      g.r(-4, ry - D, W + 8, D, f(pl[3]));
      for (let i = 0; i < W * D / 40; i++) g.r(Math.floor(h2(i, 2) * (W + 6)) - 3, ry - Math.floor(h2(i, 5) * D), 2, 1, f(pl[2]));
      g.r(-4, ry - D, W + 8, 3, f(pl[4])); g.r(-4, ry - D, 3, D, f(pl[4])); g.r(W + 1, ry - D, 3, D, f(pl[2]));
      g.r(cx - 7, ry - D / 2 - 6, 14, 8, f(st[3])); g.r(cx - 7, ry - D / 2 - 6, 14, 2, f(st[4])); g.r(cx - 3, ry - D / 2 - 9, 6, 3, f('#e8a040'));
      g.geo = { kind: 'flat', x0: 0, x1: W, eave: ry, top: ry - D, back: ry - D, area: W * D };
      // its podium and the stair up it
      g.r(-3, -podH, W + 6, podH, f(st[2])); g.r(-3, -podH, W + 6, 2, f(st[4]));
      for (let s = 0; s < 3; s++) { const sw = Math.round(W * 0.34) + (3 - s) * 6, h = Math.round(podH / 3); g.r(cx - sw / 2, -(s + 1) * h, sw, h, f(st[s % 2 ? 3 : 2])); g.r(cx - sw / 2, -(s + 1) * h, sw, 1, f(st[4])); }
      // its face, the roll at its corners, the roll under the gorge, the gorge flaring out, painted in bands
      face(g, 0, top, W, wH, 'plaster', pl, f, 23);
      // its pilasters at its corners and either side of its door, a string course across, rosettes under the gorge
      [3, W - 9, Math.round(W * 0.3) - 3, Math.round(W * 0.7) - 3].forEach(px => { g.r(px, top + 6, 6, wH - 6, f(pl[4])); g.r(px + 5, top + 6, 1, wH - 6, f(pl[2])); g.r(px - 1, top + 4, 8, 3, f(pl[3])); g.r(px - 1, -podH - 3, 8, 3, f(pl[3])); });
      g.r(0, top + Math.round(wH * 0.38), W, 2, f(pl[3])); g.r(0, top + Math.round(wH * 0.38) + 2, W, 1, f(pl[1]));
      for (let x = 8; x < W - 6; x += 10) { disc(g, x, top + 7, 2, f(PAINT.red)); g.r(x, top + 7, 1, 1, f(GOLD[2])); }
      g.r(0, top, 3, wH, f(pl[4])); g.r(W - 3, top, 3, wH, f(pl[2]));
      g.r(-1, top - 2, W + 2, 2, f(pl[4]));
      for (let j = 0; j < gH; j++) {
        const fl = Math.round((j / gH) ** 2 * 5), y = top - 3 - j;
        for (let x = -fl; x < W + fl; x += 1) g.r(x, y, 1, 1, f(j > gH - 3 ? pl[4] : (x + 99) % 6 === 0 ? pl[2] : bands[Math.floor((x + 99) / 6) % 3]));
      }
      // its doorway: the stepped jambs, the dark within, the winged sun disk on its lintel
      const dw = Math.round(W * 0.2), dh = Math.round(wH * 0.6), dx = cx - Math.round(dw / 2), dy = -podH - dh;
      [[8, pl[4]], [5, pl[3]], [2, pl[2]]].forEach(([e, c]) => g.r(dx - e, dy - e, dw + 2 * e, dh + e, f(c)));
      g.r(dx, dy, dw, dh, f(DARK));
      const sy = dy - 15;
      for (let k = 0; k < 20; k++) { const hh = k > 13 ? 2 : 3; g.r(cx - 5 - k, sy - 1, 1, hh, f(k % 3 ? PAINT.blue : PAINT.red)); g.r(cx + 5 + k, sy - 1, 1, hh, f(k % 3 ? PAINT.blue : PAINT.red)); }
      disc(g, cx, sy, 4, f(GOLD[2])); g.r(cx - 2, sy - 2, 2, 2, f(GOLD[3]));
      for (let k = -1; k <= 1; k += 2) { g.r(cx + k * 6 - 1, sy + 2, 2, 4, f(GOLD[1])); }               // its uraei
      // its two pillars before the door: their bases, their shafts, their scroll capitals and palmettes
      if (o.pillars) [Math.round(W * 0.16), Math.round(W * 0.84)].forEach(px => {
        const ph = Math.round(wH * 0.82), pw = 8, x = px - pw / 2, y0 = -podH;
        g.r(x - 2, y0 - 4, pw + 4, 4, f(st[3])); g.r(x - 2, y0 - 4, pw + 4, 1, f(st[4]));
        for (let i = 0; i < pw; i++) g.r(x + i, y0 - 4 - ph, 1, ph, f(i < 2 ? pl[4] : i < 5 ? pl[3] : pl[2]));
        const cy = y0 - 4 - ph;
        [[-6, 1], [pw + 1, -1]].forEach(([dx2]) => { g.r(x + dx2, cy - 4, 5, 5, f(GOLD[1])); g.r(x + dx2 + 1, cy - 3, 3, 3, f(GOLD[2])); g.r(x + dx2 + 2, cy - 2, 1, 1, f(DARK)); });
        tri(g, x - 1, cy - 2, x + pw + 1, cy - 2, x + pw / 2, cy - 14, f(GOLD[2])); g.r(x + pw / 2 - 1, cy - 12, 2, 9, f(GOLD[3]));
      });
    });
  }
  // The tophet's field of stelae, row on row going back: each a slab with the sign of Tanit on it (its
  // triangle, its bar, its head), urns among them. w, dep (m).
  function stelae(o) {
    const f = o.f, st = o.st, W = Math.round(o.w * PX), D = Math.round(o.dep * PD);
    return sprite(W, D + 40, g => {
      for (let r = 0; r < 6; r++) for (let i = 0; i < Math.round(W / 15); i++) {
        const x = i * 15 + (r % 2) * 7 + Math.round(h2(i, r) * 4), y = -Math.round(r * D / 6), hh = 14 + Math.round(h2(r, i) * 10);
        if (h2(i * 3, r) < 0.18) { g.r(x + 1, y - 7, 6, 7, f('#8a5a3a')); g.r(x + 2, y - 8, 4, 1, f('#a8704a')); continue; }   // an urn
        g.r(x, y - hh, 9, hh, f(st[r % 2 ? 3 : 2])); g.r(x, y - hh, 9, 2, f(st[4])); g.r(x + 8, y - hh, 1, hh, f(st[1]));
        const sx = x + 4, sy = y - hh + 4;
        g.r(sx, sy, 1, 1, f(st[0])); g.r(sx - 2, sy + 2, 5, 1, f(st[0])); g.r(sx - 1, sy + 3, 3, 3, f(st[1])); g.r(sx - 2, sy + 6, 5, 1, f(st[0]));
      }
    });
  }

  // ── The Parthians' fire temple ──────────────────────────────────────────────
  // Its square on a plinth, its front's arch framed high (its frame's stucco border), the fire on its altar
  // within, the glow; stepped merlons along its top; its top from above, the dome rising from its middle
  // on its drum — ribbed, lit on its left, a finial on it. w, dep (m).
  function fireTemple(o) {
    const f = o.f, st = o.st, W = Math.round(o.w * PX), D = Math.round(o.dep * PD), hh = Math.round(7 * PX), top = -6 - hh;
    return sprite(W + 10, hh + D + 120, g => {
      g.r(-3, 0, W + 6, 4, 'rgba(0,0,0,0.2)');
      // its top from above, then the dome on its drum
      g.r(0, top - D, W, D, f(st[3])); g.r(0, top - D, W, 2, f(st[4]));
      const dcx = Math.round(W / 2), dcy = top - Math.round(D / 2), R = Math.round(W * 0.36);
      g.r(dcx - R, dcy - 10, 2 * R, 10, f(st[2])); g.r(dcx - R, dcy - 10, 2 * R, 1, f(st[4]));
      for (let x = dcx - R + 3; x < dcx + R - 3; x += 7) g.r(x, dcy - 7, 3, 5, f(DARK));          // the drum's windows
      for (let j = 0; j <= R; j++) {
        const ww = Math.round(Math.sqrt(R * R - j * j));
        for (let x = -ww; x < ww; x++) g.r(dcx + x, dcy - 10 - j, 1, 1, f(st[x < -ww * 0.35 ? 4 : x > ww * 0.45 ? 2 : 3]));
        for (const r of [-0.55, 0, 0.55]) g.r(Math.round(dcx + r * ww), dcy - 10 - j, 1, 1, f(st[1]));   // its ribs
      }
      g.r(dcx - 1, dcy - 10 - R - 8, 2, 8, f(GOLD[2])); disc(g, dcx, dcy - 10 - R - 9, 2, f(GOLD[3]));
      // its plinth, its face, the stepped merlons on its top's edge
      g.r(-2, -6, W + 4, 6, f(st[2])); g.r(-2, -6, W + 4, 1, f(st[4]));
      face(g, 0, top, W, hh, 'plaster', st, f, 41);
      for (let x = 0; x < W - 4; x += 8) { g.r(x, top - 5, 6, 5, f(st[4])); g.r(x + 1, top - 8, 4, 3, f(st[4])); g.r(x + 2, top - 10, 2, 2, f(st[3])); }
      // the arch's frame, its border, the arch dark, the altar and its fire, the glow
      const fw = Math.round(W * 0.56), fx = dcx - Math.round(fw / 2), fy = top + 8;
      g.r(fx, fy, fw, hh - 8, f(st[4])); g.r(fx + 2, fy + 2, fw - 4, hh - 10, f(st[3]));
      for (let x = fx + 3; x < fx + fw - 3; x += 3) { g.r(x, fy + 3, 1, 1, f(st[1])); }
      const aw = Math.round(fw * 0.62), ab = -6, at = fy + 10 + aw / 2;
      g.r(dcx - aw / 2, at, aw, ab - at, f('#1a0e06'));
      for (let j = 0; j <= aw / 2; j++) { const ww = Math.round(Math.sqrt((aw / 2) ** 2 - j * j)); g.r(dcx - ww, at - j, 2 * ww, 1, f('#1a0e06')); }
      g.r(dcx - 9, -18, 18, 12, f(st[2])); g.r(dcx - 7, -18, 14, 3, f(st[4]));
      for (let k = 0; k < 9; k++) { const fh = 9 + (k % 3) * 5 + (k === 4 ? 9 : 0); g.r(dcx - 9 + k * 2, -18 - fh, 2, fh, k % 2 ? '#f08a2a' : '#ffd264'); }
      for (let r = 0; r < 3; r++) g.r(dcx - aw / 2 + 2 + r, at - aw / 2 + 4 + r * 3, aw - 4 - 2 * r, 2, 'rgba(255,170,60,' + (0.22 - r * 0.06).toFixed(2) + ')');
    });
  }

  // ── The Gauls' sanctuary ────────────────────────────────────────────────────
  // A square enclosure and what stands in it, in pieces each at its own depth — so either camera, the
  // climbing one or the opening's in perspective, draws each where it stands: [{ x, d (m from the enclosure's
  // front left corner), sp }] — its palisade's back, its sides in short runs going back, the sacred oak, the
  // shrine (a timber square, its wattle, its tall pyramid of thatch), the carved posts with their painted
  // heads before it, its front with the gate and the skulls on its lintel. w, dep (m); dk (d, dep): a depth
  // as the camera draws it there (the shrine's roof).
  function sanctuary(o) {
    const f = o.f, tb = K.base.timber, th = K.base.thatch, W = Math.round(o.w * PX), pH = 26, gx = Math.round(W / 2) - 14, dk = o.dk || ((d, dep) => dep);
    const stake = (g, x, k) => { g.r(x, -pH - (k % 3), 3, pH + (k % 3), f(tb[k % 2 ? 2 : 1])); g.r(x, -pH - (k % 3), 1, pH, f(tb[3])); g.r(x + 1, -pH - 2 - (k % 3), 1, 2, f(tb[1])); };
    const fence = (wPx, gate) => sprite(wPx + 4, pH + 40, g => {
      for (let x = 0; x < wPx; x += 3) if (!gate || x < gx - 2 || x > gx + 28) stake(g, x, x + (gate ? 5 : 0));
      if (!gate) return;
      g.r(gx - 3, -pH - 16, 5, pH + 16, f(tb[2])); g.r(gx + 26, -pH - 16, 5, pH + 16, f(tb[1]));
      g.r(gx - 5, -pH - 20, 38, 5, f(tb[2])); g.r(gx - 5, -pH - 20, 38, 1, f(tb[3]));
      for (let k = 0; k < 5; k++) { const kx = gx - 1 + k * 7; g.r(kx, -pH - 15, 5, 5, f('#e0d8c0')); g.r(kx + 1, -pH - 13, 1, 1, f(DARK)); g.r(kx + 3, -pH - 13, 1, 1, f(DARK)); }
    });
    const out = [{ x: 0, d: o.dep, sp: fence(W) }];
    for (let b = 1; b < o.dep; b += 2) out.push({ x: 0, d: b, sp: fence(3) }, { x: o.w - 0.25, d: b, sp: fence(3) });
    out.push({ x: o.w * 0.8 - 3, d: o.dep * 0.62, sp: sprite(80, 170, g => tree(g, 40, 0, 'oak', 2.2, f)) });
    // the shrine: its posts' sill, its wattle walls, its door, its pyramid of thatch
    const sw = Math.round(W * 0.34), sh = 44, sd = o.dep * 0.4, rd = Math.round(dk(sd, 9) * PD);
    out.push({ x: o.w / 2 - sw / PX / 2, d: sd, sp: sprite(sw + 20, sh + rd + 110, g => {
      g.r(-4, -4, sw + 8, 6, f(tb[1]));
      for (let x = 0; x < sw; x++) g.r(x, -sh, 1, sh, f(x % 4 === 0 ? tb[1] : (x + Math.floor(-sh / 3)) % 3 ? tb[3] : tb[2]));
      for (let y = -sh + 4; y < 0; y += 5) g.r(0, y, sw, 1, f(tb[1]));
      g.r(0, -sh, 3, sh, f(tb[1])); g.r(sw - 3, -sh, 3, sh, f(tb[0]));
      g.r(Math.round(sw / 2) - 7, -26, 14, 26, f(DARK));
      pyramid(g, -8, -sh, sw + 16, rd, 70, th, f, true);
    }) });
    // the carved posts before it, their painted heads
    [0.28, 0.4, 0.6, 0.72].forEach((t, i) => out.push({ x: o.w * t, d: sd - 2, sp: sprite(10, 70, g => {
      const hh = 40 + (i % 2) * 8;
      g.r(0, -hh, 5, hh, f(tb[2])); g.r(0, -hh, 1, hh, f(tb[3])); for (let k = -hh + 12; k < 0; k += 6) g.r(0, k, 5, 1, f(tb[0]));
      g.r(-1, -hh - 8, 7, 8, f('#b89a6a')); g.r(1, -hh - 5, 1, 1, f(DARK)); g.r(3, -hh - 5, 1, 1, f(DARK)); g.r(-1, -hh - 9, 7, 2, f(i % 2 ? PAINT.red : PAINT.ochre));
    }) }));
    out.push({ x: 0, d: 0, sp: fence(W, true) });
    return out;
  }

  // ── Egypt's pylon temple ────────────────────────────────────────────────────
  // Its gate's two towers of limestone, battered (narrowing as they rise), lit on the left, outlined against
  // the ground; the roll down their edges and under their gorge cornice — the gorge painted in bands — their
  // flat tops seen from above; their faces carved and painted: the king smiting with his mace, a god facing
  // him, columns of signs; the cedar flagpoles in their niches, pennants flying; the gateway between, lower,
  // its own cornice and the winged disk over its dark door; behind, the hall's flat roof going back.
  // w, h (m: the towers'), dep (m: the hall).
  function pylon(o) {
    const f = o.f, W = Math.round(o.w * PX), tH = Math.round(o.h * PX), D = Math.round(o.dep * PD), tw = Math.round(W * 0.38), topD = 22;
    const LS = ['#7e6e52', '#a08e6c', '#bcaa86', '#d4c4a0', '#e6d8b8'], BANDS = ['#3a5a7a', '#9a4a32', '#c8a050'];
    const gH = Math.round(tH * 0.62), gx0 = tw - 4, gw = W - 2 * tw + 8, ins = j => Math.round(j * 0.13);
    return sprite(W + 8, tH + topD + 80, g => {
      g.r(-3, 0, W + 6, 4, 'rgba(0,0,0,0.22)');
      // the hall behind the gate, its flat roof going back, its slabs
      g.r(gx0, -gH - D, gw, D, f(LS[3])); g.r(gx0, -gH - D, gw, 2, f(LS[4]));
      for (let x = gx0 + 6; x < gx0 + gw - 4; x += 10) g.r(x, -gH - D + 4, 1, D - 8, f(LS[2]));
      [0, W - tw].forEach((x0, k) => {
        for (let j = 0; j < tH; j++) {
          const i = ins(j), y = -j - 1, xa = x0 + i, xb = x0 + tw - i;
          g.r(xa, y, xb - xa, 1, f(LS[k ? 2 : 3]));
          g.r(xa, y, 2, 1, f(LS[4])); g.r(xb - 2, y, 2, 1, f(LS[1]));
          g.r(xa - 1, y, 1, 1, f(LS[0])); g.r(xb, y, 1, 1, f(LS[0]));
          if (j % 9 === 0) g.r(xa + 2, y, xb - xa - 4, 1, f(LS[k ? 1 : 2]));                       // its courses
        }
        // its gorge cornice, banded, the roll under it, its flat top from above
        const ti = ins(tH), cx0 = x0 + ti - 3, cw = tw - 2 * ti + 6;
        g.r(cx0 + 2, -tH - 2, cw - 4, 2, f(LS[4]));
        for (let j = 0; j < 10; j++) { const fl = Math.round((j / 10) ** 2 * 4); for (let x = cx0 - fl; x < cx0 + cw + fl; x++) g.r(x, -tH - 3 - j, 1, 1, f(j > 7 ? LS[4] : (x + 99) % 6 === 0 ? LS[1] : BANDS[Math.floor((x + 99) / 6) % 3])); }
        g.r(cx0 - 4, -tH - 13 - topD, cw + 8, topD, f(LS[3])); g.r(cx0 - 4, -tH - 13 - topD, cw + 8, 2, f(LS[4])); g.r(cx0 - 4, -tH - 15, cw + 8, 2, f(LS[1]));
        // the reliefs: the king smiting — his crown, his raised arm and mace, his kilt — the god facing him
        const ry = -Math.round(tH * 0.84), dir = k ? -1 : 1, kx = x0 + Math.round(tw * (k ? 0.64 : 0.3));
        g.r(kx, ry + 6, 5, 14, f('#9a5a3a')); g.r(kx - 1, ry + 13, 7, 8, f('#e8e0cc')); g.r(kx, ry, 5, 6, f('#9a5a3a')); g.r(kx - 1, ry - 5, 7, 5, f(BANDS[0]));
        g.r(kx + (dir > 0 ? 5 : -6), ry + 2, 6, 2, f('#9a5a3a')); g.r(kx + (dir > 0 ? 10 : -9), ry - 5, 2, 8, f(BANDS[2])); g.r(kx + (dir > 0 ? 9 : -10), ry - 7, 4, 3, f(BANDS[2]));
        g.r(kx, ry + 21, 2, 9, f('#9a5a3a')); g.r(kx + 3, ry + 21, 2, 9, f('#9a5a3a'));
        const gx = kx + dir * 24;
        g.r(gx, ry + 4, 5, 17, f('#3a6a5a')); g.r(gx - 1, ry - 2, 7, 6, f(BANDS[2])); g.r(gx + 2, ry - 7, 1, 5, f(BANDS[2])); g.r(gx + 1, ry + 21, 3, 9, f('#3a6a5a'));
        g.r(gx - dir * 3, ry + 6, 3, 2, f('#3a6a5a')); g.r(gx - dir * 4, ry + 2, 1, 16, f(BANDS[0]));          // his staff
        // columns of signs under them
        for (let c = 0; c < 4; c++) for (let r = 0; r < 6; r++) g.r(x0 + ins(tH * 0.45) + 12 + c * Math.round((tw - 2 * ins(tH * 0.45) - 24) / 3), -Math.round(tH * 0.42) + r * 7, 3, 3, f(r % 3 === 0 ? BANDS[0] : r % 3 === 1 ? BANDS[1] : LS[1]));
        // the flagpoles in their niches, pennants flying
        [x0 + ins(tH) + 9, x0 + tw - ins(tH) - 13].forEach((fx, q) => {
          g.r(fx - 1, -tH + 4, 5, tH - 4, f(LS[1]));
          g.r(fx, -tH - 40, 3, tH + 36, f('#5a3e22')); g.r(fx, -tH - 40, 1, tH + 36, f('#7a5a32'));
          const pc = [['#9a3a2a', '#c85a3a'], ['#2a5a7a', '#4a7a9a'], ['#3a6a3a', '#5a8a4a']][(k * 2 + q) % 3];
          for (let i = 0; i < 18; i++) g.r(fx + 3 + i, -tH - 40 + Math.round(Math.sin(i * 0.5) * 1.5), 1, i < 12 ? 3 : 2, f(pc[i % 4 ? 0 : 1]));
        });
      });
      // the gateway between: its face, its banded cornice, the winged disk, its door
      g.r(gx0 + 2, -gH, gw - 4, gH, f(LS[3])); g.r(gx0 + 2, -gH, 2, gH, f(LS[4]));
      for (let j = 0; j < 7; j++) { const fl = Math.round((j / 7) ** 2 * 3); g.r(gx0 - fl, -gH - 2 - j, gw + 2 * fl, 1, f(j > 4 ? LS[4] : BANDS[j % 3])); }
      const cx = Math.round(W / 2), dw = Math.round(gw * 0.42), dh = Math.round(gH * 0.72);
      g.r(cx - Math.round(dw / 2) - 3, -dh - 3, dw + 6, dh + 3, f(LS[4])); g.r(cx - Math.round(dw / 2), -dh, dw, dh, f(DARK));
      const sy = -dh - 12;
      for (let k = 0; k < 22; k++) { const hh = k > 14 ? 2 : 3; g.r(cx - 5 - k, sy - 1, 1, hh, f(k % 3 ? BANDS[0] : BANDS[1])); g.r(cx + 5 + k, sy - 1, 1, hh, f(k % 3 ? BANDS[0] : BANDS[1])); }
      disc(g, cx, sy, 4, f(GOLD[2])); g.r(cx - 2, sy - 2, 2, 2, f(GOLD[3]));
    });
  }

  window.II = window.II || {};
  II.siegeTemples = Object.assign(II.siegeTemples || {}, { classical, punic, stelae, fireTemple, sanctuary, pylon, pyramid, tri });
})();

;
// js/siege-art.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-art.js — the storm's wall and works (docs/features/Implemented/siege-v2.md §3b, §4a, §9a, §12; the passed
// mock-up): the wall facing you with its battlements (each people's: square, stepped, round, stakes),
// its towers and gate; the works before it — the ram's shed, the siege tower, ladders, the catapults and
// ballistae, the mantlets; a building on fire (its roof holed or gone, soot, the flames, their light), its
// smoke; snow lying on a roof. Sprites { cv, ox, oy } at the soldiers' scale, foot at (0, 0), painted with
// siege-town.js's kit.
// Load order: after siege-town.js. Public surface: II.siegeArt.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const T = II.siegeTown.kit;
  const { PX, K, X, MUD, hash, h2, rng, ramp, sprite, gOf, face, merlons } = T;

  // ── The wall, the towers, the gate (at d 0, one scale in both cameras) ──────
  const wallMat = C => (C.wallTex === 'mud' ? MUD : ramp(C.fam, C.wallTex === 'plaster' ? 'plaster' : 'stone'));
  const wallKind = C => (C.wallTex === 'murus' ? 'murus' : C.wallTex === 'plaster' ? 'plaster' : C.wallTex === 'mud' ? 'mud' : 'ashlar');
  function wallPiece(S, wPx) {
    const C = S.C, st = wallMat(C), wh = S.WHm * PX, id = c => c;
    return sprite(wPx, wh + 20, g => {
      face(g, 0, -wh, wPx, wh, wallKind(C), st, id, 3);
      // the damp and the dirt rising from its foot, in steps; the rain's streaks under the parapet
      [[-31, 0.08], [-23, 0.14], [-15, 0.2]].forEach(([y, a]) => g.r(0, y, wPx, 8, 'rgba(46,34,22,' + a + ')'));
      for (let x = 5; x < wPx; x += 9 + Math.floor(h2(x, 3) * 23)) if (h2(x, 7) < 0.55) g.r(x, -wh + 22, 1, 6 + Math.floor(h2(x, 9) * 22), 'rgba(38,44,30,0.2)');
      g.r(0, -8, wPx, 8, st[1]);
      g.r(0, -wh + 18, wPx, 2, st[3]); g.r(0, -wh + 20, wPx, 2, 'rgba(20,14,10,0.24)'); g.r(0, -wh + 22, wPx, 2, 'rgba(20,14,10,0.1)');
      merlons(g, 0, wPx, -wh, C.merlon, st);
    });
  }
  function towerPiece(S, flagFid) {
    const C = S.C, st = wallMat(C), tw = S.TWm * PX, th = S.THm * PX, id = c => c;
    return sprite(tw, th + 90, g => {
      g.r(tw, -10, 26, 14, 'rgba(0,0,0,0.22)');
      face(g, 0, -th, tw, th, wallKind(C), st, id, tw * 3 + th);
      g.r(0, -10, tw, 10, st[1]); g.r(tw - 3, -th, 3, th, st[0]);
      if (C.round) for (let x = 0; x < tw; x++) { const e = Math.abs(x - tw * 0.42) / (tw * 0.6); if (e > 0.25) g.r(x, -th, 1, th, 'rgba(30,18,8,' + (0.42 * (e - 0.25)).toFixed(3) + ')'); }   // a round bastion
      [[0.3, 3], [0.6, 2]].forEach(([a, n]) => { for (let i = 0; i < n; i++) { const sx = Math.round((i + 1) * tw / (n + 1)) - 2, sy = -th + Math.round(a * th); g.r(sx, sy, 3, 12, '#1a140e'); g.r(sx - 1, sy - 1, 5, 1, st[3]); } });
      if (C.towerRoof === 'flat') { g.r(-3, -th - 3, tw + 6, 4, st[3]); merlons(g, -3, tw + 3, -th - 2, C.merlon === 'stake' ? 'square' : C.merlon, st); }
      else {
        const rm = C.towerRoof === 'thatch' ? K.base.thatch : ramp(C.fam, 'tile'), rh = 46;
        for (let j = 0; j < rh; j++) { const inset = Math.round(j * (tw / 2 + 6) / rh); g.r(-6 + inset, -th - j, tw + 12 - 2 * inset, 1, rm[j % 4 === 0 ? 1 : 2]); g.r(-6 + inset, -th - j, 2, 1, rm[3]); }
        g.r(-6, -th - 1, tw + 12, 2, rm[0]);
        g.geo = { kind: 'tile', x0: -6, x1: tw + 6, top: -th - rh, eave: -th };   // (snow lies on it)
      }
      const fd = FACTION_DATA[flagFid] || {}, fy = C.towerRoof === 'flat' ? -th - 34 : -th - 74;
      g.r(tw / 2, fy, 2, 30, '#3a2a18'); g.r(tw / 2 + 2, fy, 14, 9, fd.dot || '#a33'); g.r(tw / 2 + 2, fy + 9, 10, 2, fd.dot || '#a33');
    });
  }
  function gatePiece(S, open) {
    const tb = K.base.timber, gw = S.GWm * PX, gh = Math.min(5.6, S.WHm - 2) * PX;
    return sprite(gw + 20, gh + 30, g => {
      g.r(0, -gh, gw, gh, '#14100a');
      for (let j = 0; j < 14; j++) { const w = Math.round(gw / 2 * Math.sqrt(1 - (j / 14) ** 2)); g.r(gw / 2 - w, -gh - 14 + j, 2 * w, 1, '#14100a'); }
      if (!open) {
        for (let x = 2; x < gw - 2; x += 6) { g.r(x, -gh + 2, 5, gh - 2, tb[2]); g.r(x, -gh + 2, 1, gh - 2, tb[3]); }
        for (const y of [-gh + 14, -20]) g.r(2, y, gw - 4, 3, K.base.iron[2]);
        for (let x = 6; x < gw - 4; x += 10) for (const y of [-gh + 15, -19]) g.r(x, y, 2, 1, K.base.iron[3]);
        g.r(gw / 2, -gh + 2, 1, gh - 2, tb[0]);
      } else {
        g.r(1, -gh + 6, 8, gh - 6, tb[1]); g.r(gw - 9, -gh + 10, 8, gh - 10, tb[1]);
        for (let i = 0; i < 18; i++) g.r(Math.floor(hash(i * 3.3) * gw), -3 + (i % 3), 4, 1, tb[2 + (i % 2)]);
      }
    });
  }

  // ── The works ──────────────────────────────────────────────────────────────
  function ramSprite(striking) {
    const hd = K.base.hide, tb = K.base.timber, w = 4 * PX, hw = 2.6 * PX;
    return sprite(w, hw + 60, g => {
      g.r(4, 0, w + 4, 5, 'rgba(0,0,0,0.25)');
      for (let y = -hw; y < -8; y++) g.r(0, y, w, 1, hd[(y & 3) === 0 ? 1 : (y >> 3) % 2 ? 2 : 3]);
      for (let x = 6; x < w; x += 10) g.r(x, -hw, 1, hw - 8, hd[1]);
      for (let j = 0; j < 26; j++) { const ww = Math.round((w / 2 + 4) * (1 - j / 26)); g.r(w / 2 - ww, -hw - j, 2 * ww, 1, hd[j % 4 ? 3 : 2]); }
      g.r(0, -10, w, 3, tb[1]);
      for (let i = 0; i < 7; i++) { g.r(5 + i * 7, -8, 2, 7, '#3a2a1a'); g.r(8 + i * 7 + (striking && i % 2 ? 1 : 0), -8, 2, 7, '#3a2a1a'); }
      for (const wx of [2, w - 16]) { g.r(wx, -14, 14, 14, tb[0]); g.r(wx + 3, -11, 8, 8, tb[2]); g.r(wx + 6, -8, 2, 2, K.base.iron[1]); }
    });
  }
  function towerWorkSprite(S, atStorm) {
    const hd = K.base.hide, tb = K.base.timber, w = 6 * PX, th = (S.WHm + 3) * PX;
    return sprite(w, th + 40, g => {
      g.r(8, 0, w + 14, 8, 'rgba(0,0,0,0.25)');
      g.r(0, -th, w, th - 12, tb[1]);
      const storeys = [];
      for (let y = -th; y < -24; y += 4 * PX) storeys.push(y);
      storeys.forEach((y0, k) => {
        const y1 = Math.min(-14, y0 + 4 * PX);
        for (let px = 4; px < w - 4; px += 18) {
          const pw = Math.min(16, w - 4 - px);
          for (let y = y0 + 4; y < y1 - 1; y++) g.r(px, y, pw, 1, hd[(y + px) % 9 === 0 ? 1 : ((px >> 4) + k) % 2 ? 2 : 3]);
          g.r(px, y0 + 4, pw, 1, hd[4]);
          for (let y = y0 + 7; y < y1 - 2; y += 5) g.r(px + pw - 1, y, 1, 3, hd[0]);
        }
        g.r(0, y0, w, 4, tb[2]); g.r(0, y0, w, 1, tb[3]);
        g.r(w / 2 - 6, y0 + 18, 12, 9, '#120c08');
      });
      g.r(0, -th, 4, th - 12, tb[2]); g.r(w - 4, -th, 4, th - 12, tb[2]);
      for (const y of storeys) { g.r(0, y + 2, 6, 3, K.base.iron[2]); g.r(w - 6, y + 2, 6, 3, K.base.iron[2]); }
      for (const wx of [4, w / 2 - 8, w - 20]) { g.r(wx, -16, 16, 16, tb[0]); g.r(wx + 4, -12, 8, 8, tb[2]); g.r(wx + 7, -9, 2, 2, K.base.iron[1]); }
      g.r(-3, -th - 14, w + 6, 14, hd[3]); for (let x = 0; x < w; x += 9) g.r(x, -th - 14, 1, 14, hd[1]);
      if (atStorm) { g.r(10, -th - 30, w - 20, 6, tb[2]); for (let x = 12; x < w - 12; x += 6) g.r(x, -th - 30, 1, 6, tb[3]); g.r(10, -th - 30, 2, 18, tb[1]); g.r(w - 12, -th - 30, 2, 18, tb[1]); }
    });
  }
  // ── The battery (siege-v2.md §15h) ──────────────────────────────────────────
  // A beam w px thick from (x0, y0) to (x1, y1), c: [shade, body, light] — lit on its side toward the light
  // (up, else left), shaded on the other; a disc; a rope, sagging so many px at its middle.
  function beam(g, x0, y0, x1, y1, w, c) {
    const L = Math.max(1, Math.hypot(x1 - x0, y1 - y0)), n = Math.ceil(L), o = (w - 1) / 2;
    let nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    if (ny > 0.2 || (Math.abs(ny) <= 0.2 && nx > 0)) { nx = -nx; ny = -ny; }
    const at = k => [x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n];
    for (let k = 0; k <= n; k++) { const [x, y] = at(k); g.r(Math.round(x - o), Math.round(y - o), w, w, c[1]); }
    if (w > 1) for (let k = 0; k <= n; k++) { const [x, y] = at(k); g.r(Math.round(x + nx * o), Math.round(y + ny * o), 1, 1, c[2]); g.r(Math.round(x - nx * o), Math.round(y - ny * o), 1, 1, c[0]); }
  }
  const disc = (g, cx, cy, r, col) => { for (let j = -r; j <= r; j++) { const h = Math.floor(Math.sqrt(r * r - j * j + 0.3)); g.r(cx - h, cy + j, 2 * h + 1, 1, col); } };
  function rope(g, x0, y0, x1, y1, sag, col) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let k = 0; k <= n; k++) { const t = k / n; g.r(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)), 1, 1, col[k % 3 ? 0 : 1]); }
  }
  const shot = (g, x, y, r) => { const st = K.base.stone; disc(g, x, y, r, st[1]); disc(g, x - 1, y - 1, Math.max(1, r - 1), st[2]); g.r(x - Math.ceil(r / 2), y - Math.ceil(r / 2), 1, 1, st[4]); };
  // The onager, side on (its front to the right), 4.6 m: two rails on sleepers, iron-strapped; the windlass at
  // the rear; the skein's frame and its iron washer, the arm's foot in it; the arm at theta (degrees from
  // lying back, ~12, to upright against the buffer, ~96); its sling — a stone in it (loaded), trailing it as
  // the arm swings (swing), flung over the top as it strikes (thrown), hanging empty as it is wound back down
  // (empty), the windlass's rope on it then; the padded buffer on its post and brace; a pile of stones.
  const ONAGER = { px: 42, py: -17, arm: 44 };
  function onagerSprite(theta, state) {
    const tb = K.base.timber, ir = K.base.iron, hd = K.base.hide, th = K.base.thatch;
    const wood = [tb[1], tb[2], tb[3]], armC = [tb[2], tb[3], tb[4]], hemp = [th[2], th[4]];
    return sprite(84, 82, g => {
      g.r(-3, 0, 70, 4, 'rgba(0,0,0,0.22)');
      [[66, -4], [73, -4], [80, -4], [69, -10], [76, -10], [72, -15]].forEach(([x, y]) => shot(g, x, y, 3));
      // the far rail, the sleepers, the near rail with its straps and grain
      g.r(3, -14, 56, 3, tb[1]); g.r(3, -14, 56, 1, tb[2]);
      [2, 50].forEach(x => { g.r(x, -4, 9, 4, tb[0]); g.r(x, -4, 9, 1, tb[1]); });
      // the far upright of the skein's frame and the buffer's brace, behind the arm
      g.r(45, -27, 3, 17, tb[1]);
      beam(g, 52, -34, 61, -11, 2, wood);
      g.r(0, -10, 62, 6, tb[2]); g.r(0, -10, 62, 1, tb[3]); g.r(0, -5, 62, 1, tb[1]);
      for (let x = 5; x < 58; x += 8) g.r(x, -8 + (x % 3 === 0 ? 1 : 0), 3, 1, tb[1]);
      [0, 60].forEach(x => { g.r(x, -10, 2, 6, tb[1]); g.r(x, -8, 1, 1, tb[3]); });
      [16, 31, 54].forEach(x => { g.r(x, -10, 2, 6, ir[1]); g.r(x, -9, 1, 1, ir[3]); g.r(x, -6, 1, 1, ir[3]); });
      // the windlass: its post, its drum and spokes
      g.r(4, -25, 3, 15, tb[2]); g.r(4, -25, 1, 15, tb[3]);
      disc(g, 9, -18, 4, tb[1]); disc(g, 9, -18, 2, tb[3]); g.r(9, -18, 1, 1, ir[2]);
      [[0, -7], [7, 0], [0, 7], [-7, 0]].forEach(([dx, dy]) => beam(g, 9, -18, 9 + dx, -18 + dy, 1, [tb[1], tb[3], tb[4]]));
      // the buffer: its post, its pad stuffed with straw, stitched
      g.r(49, -46, 3, 36, tb[2]); g.r(49, -46, 1, 36, tb[3]); g.r(51, -46, 1, 36, tb[1]);
      for (let y = -54; y <= -44; y++) { const e = y === -54 || y === -44 ? 1 : 0; g.r(45 + e, y, 11 - 2 * e, 1, y < -52 ? hd[4] : y > -46 ? hd[1] : hd[3]); }
      [47, 50, 53].forEach(x => { g.r(x, -52, 1, 1, hd[0]); g.r(x, -47, 1, 1, hd[0]); });
      g.r(56, -50, 1, 2, th[3]); g.r(55, -46, 2, 1, th[3]);
      // the arm, and the rope wound down on it
      const a = theta * Math.PI / 180, tx = Math.round(ONAGER.px - Math.cos(a) * ONAGER.arm), ty = Math.round(ONAGER.py - Math.sin(a) * ONAGER.arm);
      if (state === 'loaded' || state === 'empty') rope(g, 9, -21, tx + Math.cos(a) * 4, ty + Math.sin(a) * 4, 1, hemp);
      const mx = ONAGER.px - Math.cos(a) * ONAGER.arm * 0.62, my = ONAGER.py - Math.sin(a) * ONAGER.arm * 0.62;
      beam(g, ONAGER.px, ONAGER.py, mx, my, 4, armC); beam(g, mx, my, tx, ty, 3, armC);
      [0.3, 0.55].forEach(k => { const bx = ONAGER.px - Math.cos(a) * ONAGER.arm * k, by = ONAGER.py - Math.sin(a) * ONAGER.arm * k; g.r(Math.round(bx) - 2, Math.round(by) - 2, 4, 4, ir[1]); g.r(Math.round(bx) - 1, Math.round(by) - 2, 1, 1, ir[3]); });
      g.r(tx - 1, ty - 1, 3, 3, ir[2]);
      // the near upright and the cap over the skein, its washer and lever over the arm's foot
      g.r(36, -27, 3, 17, tb[2]); g.r(36, -27, 1, 17, tb[3]);
      g.r(35, -28, 15, 3, tb[3]); g.r(35, -28, 15, 1, tb[4]); g.r(35, -26, 15, 1, tb[1]);
      disc(g, ONAGER.px, ONAGER.py, 5, ir[1]); disc(g, ONAGER.px, ONAGER.py, 3, th[2]); g.r(ONAGER.px - 2, ONAGER.py - 1, 1, 1, th[4]); g.r(ONAGER.px + 1, ONAGER.py + 1, 1, 1, th[1]);
      g.r(ONAGER.px - 6, ONAGER.py - 4, 12, 1, ir[2]); g.r(ONAGER.px - 6, ONAGER.py - 4, 3, 1, ir[3]);
      // the sling
      if (state === 'loaded') { rope(g, tx, ty, tx + 4, ty + 9, 1, hemp); g.r(tx + 1, ty + 11, 8, 3, hd[2]); shot(g, tx + 5, ty + 10, 3); }
      else if (state === 'swing') { rope(g, tx, ty, tx - 8, ty + 5, 2, hemp); g.r(tx - 13, ty + 6, 7, 3, hd[2]); shot(g, tx - 10, ty + 5, 3); }
      else if (state === 'thrown') { rope(g, tx, ty, tx + 10, ty - 4, -2, hemp); g.r(tx + 9, ty - 6, 5, 2, hd[3]); }
      else { rope(g, tx, ty, tx + 1, ty + 9, 0, hemp); g.r(tx - 1, ty + 10, 5, 2, hd[2]); }
    });
  }
  // its throw and its winding back, in order: loaded, swinging, struck against the buffer, wound back down
  function onagerFrames() {
    return { loaded: onagerSprite(12, 'loaded'), swing: onagerSprite(52, 'swing'), thrown: onagerSprite(96, 'thrown'),
      wind: [onagerSprite(74, 'empty'), onagerSprite(46, 'empty'), onagerSprite(22, 'empty')] };
  }
  // (the arm's tip, upright: where its stone leaves it — m from the sprite's foot, across and up)
  const ONAGER_TIP = { x: (ONAGER.px - Math.cos(96 * Math.PI / 180) * ONAGER.arm) / PX, h: -(ONAGER.py - Math.sin(96 * Math.PI / 180) * ONAGER.arm) / PX };
  // The ballista from behind, its bolt toward the wall (up the screen): a trestle on iron-shod legs; the
  // stock, narrowing as it goes away, its slide and the windlass at its rear; the head's iron-bound frame,
  // its two skeins in their washers; the arms; the string — drawn back to the claw (back: 1), a bolt on the
  // slide while loaded; straight across once loosed, quivering (q: ±1 px); half wound (back 0.5).
  function ballistaSprite2(back, bolt, q) {
    const tb = K.base.timber, ir = K.base.iron, th = K.base.thatch;
    const wood = [tb[1], tb[2], tb[3]], armC = [tb[2], tb[3], tb[4]], hemp = [th[2], th[4]], gut = ['#d8d0b8', '#b8ae94'];
    return sprite(50, 74, g => {
      g.r(4, 0, 44, 4, 'rgba(0,0,0,0.22)');
      // the trestle: its legs, its post, a rail between the legs, the feet's iron
      beam(g, 25, -19, 9, -1, 2, wood); beam(g, 25, -19, 41, -1, 2, wood);
      g.r(23, -20, 4, 20, tb[2]); g.r(23, -20, 1, 20, tb[3]); g.r(26, -20, 1, 20, tb[1]);
      g.r(14, -7, 22, 2, tb[2]); g.r(14, -7, 22, 1, tb[3]);
      [[7, -2], [39, -2]].forEach(([x, y]) => { g.r(x, y, 4, 2, ir[1]); g.r(x, y, 1, 1, ir[3]); });
      // the stock, away up the screen beyond the head, its slide's groove; the windlass across its rear
      for (let y = -64; y <= -17; y++) { const w = y < -52 ? 3 : 5; g.r(25 - (w >> 1), y, w, 1, tb[2]); g.r(25 - (w >> 1), y, 1, 1, tb[3]); g.r(25 + (w >> 1), y, 1, 1, tb[1]); }
      g.r(25, -64, 1, 47, tb[0]);
      g.r(15, -21, 20, 4, tb[3]); g.r(15, -21, 20, 1, tb[4]); g.r(15, -18, 20, 1, tb[1]);
      [13, 36].forEach(x => { g.r(x, -25, 1, 11, ir[2]); g.r(x - 3, -20, 7, 1, ir[2]); g.r(x, -25, 1, 1, ir[3]); });
      // the head: an iron-bound frame — its top and bottom beams, its four stanchions — the skeins in it, fat
      // twisted rope between their washers, each washer's lever
      [-54, -38].forEach(y => { g.r(7, y, 36, 4, tb[1]); g.r(7, y, 36, 1, tb[3]); g.r(7, y + 3, 36, 1, tb[0]); });
      [7, 20, 28, 40].forEach(x => { g.r(x, -51, 3, 13, tb[2]); g.r(x, -51, 1, 13, tb[3]); });
      [7, 40].forEach(x => [-54, -38].forEach(y => { g.r(x, y, 3, 4, ir[1]); g.r(x, y, 1, 1, ir[3]); }));
      [11, 31].forEach(x => {
        for (let y = -51; y < -38; y++) for (let i = 0; i < 8; i++) g.r(x + i, y, 1, 1, (i + y) % 4 === 0 ? th[1] : (i + y) % 4 === 1 ? hemp[1] : hemp[0]);
        g.r(x, -51, 1, 13, th[1]); g.r(x + 7, -51, 1, 13, th[1]);
        [-56, -35].forEach(y => { g.r(x - 1, y, 10, 2, ir[2]); g.r(x - 1, y, 10, 1, ir[3]); });
        g.r(x + 3, -58, 2, 2, ir[1]); g.r(x - 2, -58, 12, 1, ir[1]);
      });
      // the arms, out of the skeins — back toward you while drawn, forward once loosed — their horn tips;
      // the string
      const ly = Math.round(-49 + 13 * back), lx = Math.round(-3 + 4 * back), cy = Math.round(-38 + 17 * back);
      beam(g, 13, -45, (13 + lx) / 2, (-45 + ly) / 2, 3, armC); beam(g, (13 + lx) / 2, (-45 + ly) / 2, lx, ly, 2, armC);
      beam(g, 37, -45, (37 + 50 - lx) / 2, (-45 + ly) / 2, 3, armC); beam(g, (37 + 50 - lx) / 2, (-45 + ly) / 2, 50 - lx, ly, 2, armC);
      g.r(lx - 1, ly - 1, 2, 3, ir[2]); g.r(49 - lx, ly - 1, 2, 3, ir[2]);
      if (back > 0) { rope(g, lx, ly, 25, cy, 0, gut); rope(g, 25, cy, 50 - lx, ly, 0, gut); g.r(22, cy - 1, 7, 3, ir[2]); g.r(23, cy - 1, 5, 1, ir[3]); }
      else rope(g, lx, ly, 50 - lx, ly, q || 0, gut);
      // the bolt on the slide: its fletching at the claw, its shaft away up the stock, its iron head
      if (bolt) {
        g.r(25, -68, 1, cy + 67, '#c0a46c'); g.r(24, -69, 3, 2, ir[3]); g.r(25, -71, 1, 2, ir[3]);
        g.r(23, cy - 6, 1, 5, gut[0]); g.r(27, cy - 6, 1, 5, gut[0]);
      }
    });
  }
  // its shot and its winding, in order: loaded; loosed, the string quivering (two frames); wound halfway; drawn
  function ballistaFrames() {
    return { loaded: ballistaSprite2(1, true), loosed: [ballistaSprite2(0, false, 1), ballistaSprite2(0, false, -1)], wind: ballistaSprite2(0.5, false), drawn: ballistaSprite2(1, false) };
  }
  const BALLISTA_TIP = { x: 25 / PX, h: 64 / PX };
  // (the scene's still pictures: loaded, or as it has just loosed)
  const catapultSprite = loaded => onagerSprite(loaded ? 12 : 96, loaded ? 'loaded' : 'thrown');
  const ballistaSprite = loaded => ballistaSprite2(loaded ? 1 : 0, loaded);
  // A barricade across a street (siege-v2.md §15): what the garrison had to hand, heaped wall to wall on a
  // bank of earth — the Mediterranean towns' cart on its side, beams, a door, amphorae; the Gauls' wattle
  // hurdles, logs and stakes; the flat-roofed towns' mudbrick, palm trunks, jars and baskets. Broken, a gap
  // torn through its middle, the stuff thrown down either side. wM: its width (m); foot at (0, 0).
  function barricadeSprite(S, wM, broken, seed) {
    const C = S.C, B = K.base, tb = B.timber, R = rng(Math.floor(seed * 9973) + 7), w = Math.round(wM * PX);
    const kind = C.style === 'gal' ? 'wattle' : (C.style === 'egy' || C.style === 'est' || C.style === 'pun') ? 'mud' : 'carts';
    const gap = broken ? [Math.round(w * 0.34), Math.round(w * 0.66)] : null, inGap = x => !!gap && x >= gap[0] && x < gap[1];
    const terra = ['#5a2a18', '#7a3a20', '#9a4e2c', '#b4663a'];
    return sprite(w, 46, g => {
      const top = new Array(w).fill(0);
      const col = (x, y0, hgt, c) => { if (inGap(x)) return; g.r(x, y0, 1, hgt, c); if (x >= 0 && x < w) top[x] = Math.min(top[x], y0); };
      const box = (x, y, bw, bh, c) => { for (let i = 0; i < bw; i++) col(x + i, y, bh, c); };
      // the bank: earth and rubble, its top ragged
      for (let x = 0; x < w; x++) {
        const t = 5 + Math.round(h2(x, 3) * 3 + Math.sin(x * 0.3 + seed) * 1.5);
        col(x, -t, t, B.earth[h2(x, 5) < 0.5 ? 1 : 2]); col(x, -t, 1, B.earth[3]);
        if (h2(x, 9) < 0.18) col(x, -t - 1, 2, B.stone[h2(x, 11) < 0.5 ? 2 : 3]);
      }
      if (kind === 'carts') {
        const cx = Math.round(w * 0.08 + R() * w * 0.12), cw = Math.round(w * 0.46);
        box(cx, -24, cw, 18, tb[2]); box(cx, -24, cw, 2, tb[3]); for (let x = cx + 5; x < cx + cw; x += 7) box(x, -22, 1, 15, tb[1]);   // the cart's bed, on its side
        for (const wx of [cx + 3, cx + cw - 17]) { box(wx, -36, 14, 13, tb[0]); box(wx + 2, -34, 10, 9, tb[2]); box(wx + 6, -30, 2, 2, B.iron[1]); }   // its wheels, up
        for (let i = 0; i < 26; i++) { col(cx + cw + 2 + Math.round(i * 0.8), -6 - i, 3, tb[i % 5 ? 1 : 3]); }        // a beam, leaning
        const dx = Math.round(w * 0.62); box(dx, -22, 16, 16, tb[3]); for (let x = dx + 3; x < dx + 16; x += 4) box(x, -22, 1, 16, tb[1]); box(dx, -16, 16, 2, B.iron[2]);   // a door
        for (let i = 0; i < 4; i++) { const ax = Math.round(w * (0.82 + i * 0.045)), ah = 9 + (i % 2) * 2; box(ax, -6 - ah, 5, ah, terra[1 + (i % 2)]); box(ax + 1, -8 - ah, 3, 2, terra[0]); box(ax, -4 - ah, 1, ah - 4, terra[3]); }   // amphorae
        box(Math.round(w * 0.02), -12, 10, 6, X.hay[2]);                                                             // a sack
      } else if (kind === 'wattle') {
        for (let p = 0; p < 3; p++) {                                                                                 // the hurdles, woven
          const px = Math.round(w * (0.04 + p * 0.31)), pw = Math.round(w * 0.3), ph = 17 + p % 2 * 3;
          for (let x = px; x < px + pw; x++) for (let y = -6 - ph; y < -6; y += 2) col(x, y, 2, ((x >> 2) + (y >> 1)) % 2 ? tb[1] : tb[3]);
          for (let x = px; x < px + pw; x += 6) box(x, -9 - ph, 2, ph + 3, tb[0]);
        }
        for (let i = 0; i < 3; i++) { const ly = -6 - i * 5; box(Math.round(w * 0.1), ly - 5, Math.round(w * 0.8), 5, tb[i % 2 ? 2 : 1]); box(Math.round(w * 0.1), ly - 5, 2, 5, tb[3]); }   // logs before them
        for (let s = 0; s < 7; s++) { const sx = Math.round(w * (0.06 + s * 0.14)); for (let i = 0; i < 14; i++) col(sx + Math.round(i * 0.55), -10 - i, 2, i > 11 ? tb[3] : tb[2]); }   // stakes, out at the street
      } else {
        const bh = 16;
        for (let x = 0; x < w; x++) for (let y = -6 - bh; y < -6; y++) {                                             // mudbrick courses
          const row = Math.floor((y + 64) / 4), off = row % 2 ? 4 : 0, ragged = h2(x, 21) * 6;
          if (y < -6 - bh + ragged) continue;
          col(x, y, 1, (x + off) % 9 === 0 || (y + 64) % 4 === 0 ? MUD[1] : MUD[(h2(x >> 3, row) < 0.5) ? 2 : 3]);
        }
        for (let i = 0; i < 2; i++) { const py = -9 - i * 9, px = Math.round(w * (0.05 + i * 0.4)); box(px, py - 6, Math.round(w * 0.5), 6, B.palm[2]); for (let x = px + 3; x < px + Math.round(w * 0.5); x += 5) box(x, py - 6, 1, 6, B.palm[1]); }   // palm trunks
        for (let i = 0; i < 3; i++) { const jx = Math.round(w * (0.7 + i * 0.08)); box(jx, -18, 6, 12, terra[2]); box(jx + 1, -20, 4, 2, terra[0]); box(jx, -16, 1, 8, terra[3]); }   // jars
        for (let i = 0; i < 2; i++) { const kx = Math.round(w * (0.12 + i * 0.5)); box(kx, -27, 9, 6, X.hay[1 + i]); box(kx, -27, 9, 1, X.hay[3]); }   // baskets of earth, on top
      }
      // its outline against the street: each column's top edge in shadow; its foot's shadow
      for (let x = 0; x < w; x++) { if (top[x] < 0) g.r(x, top[x] - 1, 1, 1, 'rgba(22,14,8,0.55)'); g.r(x, 0, 1, 2, 'rgba(22,14,8,0.4)'); }
      if (broken) {                                                                                                  // thrown down either side of the gap
        for (let i = 0; i < 9; i++) {
          const side = i % 2 ? 1 : -1, x = side < 0 ? gap[0] - 4 - Math.floor(R() * 10) : gap[1] + Math.floor(R() * 10), len = 5 + Math.floor(R() * 8);
          g.r(x, -2 - Math.floor(R() * 4), len, 3, (kind === 'mud' ? MUD : tb)[1 + Math.floor(R() * 3)]);
        }
        for (let x = gap[0]; x < gap[1]; x++) g.r(x, -3 - Math.round(h2(x, 31) * 2), 1, 3 + Math.round(h2(x, 31) * 2), B.earth[h2(x, 33) < 0.5 ? 1 : 2]);   // the trodden gap
      }
    });
  }
  // A walls-3 tower's bolt-thrower (siege-v2.md §9a), seen from the field in its port — a wide window cut
  // in the tower's top storey, framed in the wall's stone: its arms across it, its springs, its stock's
  // end; ready, its bolt's head at you; loosed, none; silenced, the port broken, an arm hanging, soot
  // above. Its foot the port's sill, on the tower's face (the view sets it there).
  const ENGINE_PORT = { w: 30, h: 18 };
  function wallEngineSprite(S, state) {
    const st = wallMat(S.C), tb = K.base.timber, ir = K.base.iron, { w, h } = ENGINE_PORT;
    return sprite(w + 8, h + 16, g => {
      g.r(-4, -h - 4, w + 8, h + 6, st[2]); g.r(-4, -h - 4, w + 8, 2, st[3]); g.r(-4, 0, w + 8, 2, st[1]);   // its frame: lintel, sill
      g.r(0, -h, w, h, '#140e0a');
      if (state === 'wrecked') {
        for (let x = -4; x < w + 4; x++) { const j = Math.floor(h2(x, 41) * 4); if (j) g.r(x, -h - 4, 1, j, '#140e0a'); }   // the lintel knocked in
        for (let i = 0; i < 9; i++) g.r(Math.floor(h2(i, 13) * w), -h - 10 - Math.floor(h2(i, 17) * 6), 2 + Math.floor(h2(i, 19) * 3), 6, 'rgba(18,12,8,0.35)');   // soot
        g.r(3, -h + 6, 10, 2, tb[3]); g.r(9, -h + 3, 4, 9, ir[2]);                                     // an arm and a spring left
        for (let k = 0; k < 9; k++) g.r(w - 12 + Math.round(k * 0.6), -h + 6 + k, 2, 1, tb[2]);        // the other arm hanging
        g.r(w / 2 - 4, -5, 9, 3, tb[1]);                                                                // its stock fallen in the sill
        return;
      }
      g.r(3, -h + 6, w - 6, 2, tb[3]); g.r(0, -h + 5, 3, 4, tb[2]); g.r(w - 3, -h + 5, 3, 4, tb[2]);   // the arms across, their ends
      g.r(9, -h + 3, 4, 9, ir[2]); g.r(w - 13, -h + 3, 4, 9, ir[2]); g.r(10, -h + 4, 2, 7, '#5a4a32'); g.r(w - 12, -h + 4, 2, 7, '#5a4a32');   // the springs
      g.r(1, -h + 10, w - 2, 1, '#d8d0b8');                                                             // the string, drawn
      g.r(w / 2 - 3, -h + 8, 6, 8, tb[2]); g.r(w / 2 - 3, -h + 8, 6, 1, tb[3]);                         // the stock's end, at you
      if (state === 'ready') { g.r(w / 2 - 2, -h + 9, 4, 4, ir[1]); g.r(w / 2 - 1, -h + 10, 2, 2, '#e8e0cc'); }   // its bolt's head
    });
  }
  // A work struck to pieces by the walls' engines: a copy of its sprite with a ragged bite out of its top
  // (share of its height topPx), the edge scorched, splinters standing from it.
  function wreckSprite(sp, topPx, share, seed) {
    const out = { cv: document.createElement('canvas'), ox: sp.ox, oy: sp.oy };
    out.cv.width = sp.cv.width; out.cv.height = sp.cv.height;
    out.cv.getContext('2d').drawImage(sp.cv, 0, 0);
    const g = gOf(out), w = sp.cv.width + 2 * sp.ox, up = -sp.oy, tb = K.base.timber, cut = topPx * (1 - share);
    for (let x = -4; x < w + 4; x++) {
      const y = Math.round(cut + (h2(x + seed, 7) - 0.5) * 10 + Math.sin(x * 0.21 + seed) * 5);
      g.clear(x, -up, 1, up - y);
      g.r(x, -y, 1, 7, 'rgba(22,14,8,0.55)'); g.r(x, -y + 7, 1, 6, 'rgba(22,14,8,0.25)');
    }
    for (let i = 0; i < 7; i++) {
      const x = 4 + Math.floor(h2(i, seed + 3) * (w - 8)), n = 6 + Math.floor(h2(i, seed + 5) * 10), lean = h2(i, seed + 9) < 0.5 ? -0.3 : 0.3;
      for (let k = 0; k < n; k++) g.r(Math.round(x + k * lean), -cut - k + 4, 2, 1, tb[k % 3 ? 1 : 3]);
    }
    return out;
  }
  function mantletSprite() {
    const th = K.base.thatch, tb = K.base.timber, w = 3.2 * PX;
    return sprite(w, 40, g => {
      for (let i = 0; i < w; i++) { const hh = 26 + Math.round(4 * Math.sin(i / w * Math.PI)); g.r(i, -hh - 4, 1, hh, th[(i % 3) + 1]); if (i % 2) { g.r(i, -hh + 2, 1, 1, th[0]); g.r(i, -hh + 10, 1, 1, th[0]); g.r(i, -hh + 18, 1, 1, th[0]); } }
      g.r(0, -30, w, 2, tb[2]);
      for (const wx of [4, w - 12]) g.r(wx, -8, 8, 8, tb[0]);
    });
  }
  function ladderSprite(S, lying) {
    const tb = K.base.timber, L = (S.WHm + 1) * PX;
    if (lying) return sprite(L * 0.62, 20, g => { g.r(0, -8, L * 0.62, 2, tb[3]); g.r(0, -2, L * 0.62, 2, tb[3]); for (let x = 2; x < L * 0.62; x += 7) g.r(x, -8, 2, 8, tb[2]); });
    return sprite(30, L + 30, g => {
      for (let y = -L; y < 0; y++) { const lean = Math.round(8 * (1 + y / L)); g.r(2 + lean, y, 2, 1, tb[3]); g.r(16 + lean, y, 2, 1, tb[3]); if ((-y) % 8 === 0) g.r(2 + lean, y, 16, 2, tb[2]); }
    });
  }

  // ── A building on fire: its roof holed (or gone), soot, the fire inside it ──────
  // level 1: burning — a hole in the roof, charred rafters, flames out of the hole and a window, the
  // glow on the tiles and the soot above the windows; level 2: gutted — the roof gone, black beams,
  // the last flames. Painted into the building's own sprite; returns where its smoke rises from.
  // A tongue of flame: hot at its root, its edge ragged (pixels let go), its tip dark red going to smoke.
  function flame(g, bx, by, bw, fh, lean, seed) {
    for (let k = 0; k < fh; k++) {
      const t = k / fh, half = (bw / 2) * Math.pow(1 - t, 0.8) * (0.7 + 0.45 * Math.abs(Math.sin(k * 0.55 + seed)));
      if (t > 0.65 && h2(k, seed) < 0.35) continue;                                     // the tip breaking up
      const cx = bx + lean * k + Math.sin(k * 0.3 + seed) * 1.6;
      for (let i = -Math.ceil(half); i <= Math.ceil(half); i++) {
        const e = Math.abs(i) / Math.max(1, half), x = Math.round(cx + i), y = Math.round(by - k);
        if (e > 0.78 && h2(x + seed, y) < 0.45) continue;                                // a ragged edge
        const col = t < 0.2 && e < 0.4 ? '#ffe8a0' : t < 0.42 && e < 0.62 ? '#ffc04a' : t < 0.66 && e < 0.85 ? '#ec7a24' : t < 0.88 ? '#c4441a' : '#7a2410';
        g.r(x, y, 1, 1, col);
      }
    }
  }
  function burn(sp, level, seed) {
    const G = sp.geo;
    if (!G) return null;
    const g = gOf(sp), R = rng(Math.floor(seed) + 7), w = G.x1 - G.x0, rh = Math.max(6, G.eave - G.top);
    if (level === 2) {
      // gutted: the roof gone (the town behind shows), black beams across, the walls' tops scorched
      const top = Math.min(G.top, G.back != null ? G.back : G.top);   // (all of it: its back slope and its ends too)
      g.clear(G.x0 - 2, top - 4, w + 4, G.eave - top + 3);
      g.r(G.x0, G.eave - 4, w, 4, '#1a120c');
      for (let k = 0; k < 4; k++) { const x0 = G.x0 + 6 + k * (w - 12) / 3; for (let j = 0; j < rh * 0.8; j++) g.r(Math.round(x0 + j * 0.45 * (k % 2 ? -1 : 1)), Math.round(G.eave - 3 - j), 2, 1, '#241810'); }
      for (let x = G.x0; x < G.x1; x += 2) if (h2(x, seed) < 0.5) g.r(x, G.eave - 6 - Math.floor(h2(seed, x) * 6), 2, 6, '#2a1c12');
      sp.wins.forEach(([x, y]) => { g.r(x, y, 9, 11, '#0e0a08'); for (let j = 1; j < 16; j++) g.r(x - 1, y - j, 11, 1, 'rgba(16,10,6,' + (0.6 * (1 - j / 16)).toFixed(2) + ')'); });
      const fx = G.x0 + w * (0.3 + R() * 0.4);
      return { x: fx, y: G.eave - 18, level: 2, fx, fy: G.eave - 3, seed };   // (its last flames: burnFrames)
    }
    // burning: the hole
    let hx = G.x0 + w * (0.3 + R() * 0.4), hy = G.top + rh * (G.kind === 'flat' ? 0.5 : 0.42);
    let hw = Math.max(7, Math.min(36, w * (0.12 + R() * 0.08))), hh = Math.max(4, rh * (G.kind === 'flat' ? 0.28 : 0.32));
    if (G.kind === 'cone') { hx = (G.x0 + G.x1) / 2; hy = G.top + rh * 0.4; hw = w * 0.26; hh = rh * 0.3; }
    // the smoke's soot on the tiles above the hole, rising narrower (solid rows, the tiles darkened)
    for (let y = Math.round(hy - hh); y >= G.top; y--) {
      const up = (hy - hh - y) / Math.max(1, hy - hh - G.top), half = hw * (1.1 - up * 0.6) + (h2(y, seed) - 0.5) * 4;
      if (half > 1) g.r(hx + up * 6 - half, y, half * 2, 1, 'rgba(22,14,10,' + (0.34 - up * 0.2).toFixed(2) + ')');
    }
    // the fire's light on the tiles below it
    for (let y = Math.round(hy + hh); y < G.eave - 1; y++) {
      const dn = (y - hy - hh) / Math.max(1, G.eave - hy - hh), half = hw * (1.5 - dn * 0.6);
      g.r(hx - half, y, half * 2, 1, 'rgba(255,140,50,' + (0.2 - dn * 0.14).toFixed(2) + ')');
    }
    for (let j = -Math.ceil(hh * 1.9); j <= hh * 1.9; j++) for (let i = -Math.ceil(hw * 1.9); i <= hw * 1.9; i++) {
      const e = (i / hw) ** 2 + (j / hh) ** 2, x = Math.round(hx + i), y = Math.round(hy + j);
      if (y < G.top || y > G.eave - 1 || x < G.x0 || x >= G.x1) continue;
      // the hole's edge: ragged by its angle (broken tiles), smooth pixel to pixel — no speckle
      const ang = Math.atan2(j / hh, i / hw), rim = 0.85 + 0.22 * Math.sin(ang * 3 + seed) + 0.12 * Math.sin(ang * 7 + seed * 2);
      if (e < rim) {                                                                     // the hole: dark, the glow from below
        g.r(x, y, 1, 1, j > hh * 0.3 ? '#4a1606' : '#140a06');
        if ((i + Math.round(j * 1.6) + 400) % 9 === 0) g.r(x, y, 1, 1, '#2e1c10');        // the charred rafters
        if ((i + Math.round(j * 1.6) + 401) % 9 === 0 && j > 0) g.r(x, y, 1, 1, '#6a2a10');
      } else if (e < rim + 0.16) g.r(x, y, 1, 1, (y & 1) ? '#2a1a10' : '#3e2618');      // the charred edge of the tiles
    }
    // a few tiles gone at the hole's edge, most above it where the heat goes: dark, the fire at their foot
    for (let ty = Math.floor((hy - hh * 1.8) / 3) * 3; ty < hy + hh; ty += 3) for (let tx = Math.floor((hx - hw * 1.6) / 6) * 6 + ((ty / 3) & 1) * 3; tx < hx + hw * 1.6; tx += 6) {
      const e = ((tx + 3 - hx) / hw) ** 2 + ((ty + 1 - hy) / hh) ** 2;
      if (e < 1.05 || e > 2 || h2(tx, ty + seed) > (ty < hy ? 0.3 : 0.1) * (2 - e) || ty < G.top || ty + 3 > G.eave || tx < G.x0 || tx + 6 > G.x1) continue;
      g.r(tx, ty, 6, 3, '#2a1a10'); g.r(tx + 1, ty + 2, 4, 1, '#7a2c12');
    }
    for (let i = 0; i < 7; i++) { const x = G.x0 + R() * w, y = G.top + R() * rh; g.r(x, y, 3, 2, '#1e140c'); }   // slipped tiles
    // the flames out of the hole, leaning on the wind — a body and a few tongues, ragged — drawn in turn
    // (burnFrames): where each rises
    const n = 3 + Math.floor(R() * 3), tongues = [];
    for (let k = 0; k < n; k++) tongues.push({ x: hx - hw * 0.6 + (k + 0.5) * (hw * 1.2 / n) + (R() - 0.5) * 4, y: hy + hh * 0.1, w: 6 + R() * 8, h: hh * 0.8 + hw * (0.3 + R() * 0.8), lean: 0.16 + R() * 0.12, seed: seed + k * 3.7 });
    let lick = null;
    // the windows: the fire behind them, soot climbing above, one licking out
    sp.wins.forEach(([x, y], i) => {
      g.r(x, y, 9, 11, '#a83a14'); g.r(x + 1, y + 3, 7, 8, '#e27820'); g.r(x + 3, y + 5, 3, 5, '#ffd264');
      for (let j = 1; j < 14; j++) g.r(x - 1 + (j % 2), y - j, 11 - (j % 3), 1, 'rgba(18,10,6,' + (0.5 * (1 - j / 14)).toFixed(2) + ')');
      if (i === 0 && R() < 0.8) lick = { x: x + 4, y: y + 2, h: 14 + R() * 8 };
    });
    return { x: hx, y: hy - hh - hw * 1.2, level: 1, hx, hy, hw, hh, tongues, lick, seed };
  }

  // A burning building's flames, n frames drawn over it in turn (siege-scene.js; f: burn's): the body and the
  // tongues out of its hole, one licking out of a window, the fire behind the windows, embers — or a gutted
  // one's last flames; each frame its own flicker and sway. The building's own size and foot.
  function burnFrames(sp, f, n) {
    const w = sp.cv.width + 2 * sp.ox, up = -sp.oy, out = [];
    for (let k = 0; k < n; k++) out.push(sprite(w, up, g => {
      const R = rng(Math.floor(f.seed) + 101 + k * 17), fl = () => 0.8 + 0.4 * R(), sw = 0.08 * Math.sin(k * 2 * Math.PI / n);
      if (f.level === 2) { flame(g, f.fx + Math.round((R() - 0.5) * 2), f.fy, 8, 14 * fl(), 0.15 + sw, f.seed + k * 1.9); return; }
      flame(g, f.hx, f.hy + f.hh * 0.4, f.hw * 1.15, (f.hh * 0.9 + f.hw * 0.35) * fl(), 0.12 + sw, f.seed + k * 1.9);
      f.tongues.forEach(t => flame(g, t.x + (R() - 0.5) * 2, t.y, t.w, t.h * fl(), t.lean + sw, t.seed + k * 2.3));
      for (let i = 0; i < 6; i++) g.r(f.hx + (R() - 0.3) * f.hw * 2.4, f.hy - f.hw * 1.6 - R() * f.hw * 2.2, 1, 1, R() < 0.5 ? '#ffb040' : '#ff7a20');
      sp.wins.forEach(([x, y]) => { if (R() < 0.5) g.r(x + 3, y + 4, 3, 6, '#ffe8a0'); else g.r(x + 2, y + 5, 5, 5, '#ffb040'); });
      if (f.lick) flame(g, f.lick.x, f.lick.y, 7, f.lick.h * fl(), 0.18 + sw, f.seed + 9 + k);
    }));
    return out;
  }

  // ── Snow lying on a roof (a snowy winter, siege-v2.md §13) ──────────────────
  function snowRoof(sp, k) {
    const G = sp.geo;
    if (!G) return;
    const c = sp.cv.getContext('2d'), M = -sp.ox, up = -sp.oy;
    c.save(); c.globalCompositeOperation = 'source-atop';
    for (let y = Math.round(Math.min(G.top, G.back != null ? G.back : G.top)) - 2; y < G.eave - 2; y++) {
      const row = y - G.top, a = (row % 4 === 3 ? 0.55 : 0.88) * k;
      c.fillStyle = 'rgba(' + (row % 4 === 3 ? '196,206,214' : '236,240,244') + ',' + a.toFixed(2) + ')';
      c.fillRect(M + G.x0 - 6, up + y, G.x1 - G.x0 + 12, 1);
    }
    c.restore();
  }

  // ── Fire and smoke at the buildings' scale ──────────────────────────────────
  function fire(ctx, x, y, s, k, z) {
    const w = Math.round((10 + s * 10) * z), maxH = Math.round((18 + s * 18) * z);
    ctx.fillStyle = 'rgba(255,130,40,0.12)'; ctx.fillRect(x - w * 1.4, y - maxH * 1.3, w * 2.8, maxH * 1.5);
    ctx.fillStyle = 'rgba(255,170,60,0.12)'; ctx.fillRect(x - w, y - maxH, w * 2, maxH * 1.1);
    for (let i = -w; i <= w; i++) {
      const e = Math.abs(i) / w, hh = Math.max(2, Math.round(maxH * (1 - e * e) * (0.55 + 0.45 * Math.abs(Math.sin(i * 0.9 + k)))));
      const tip = Math.round(hh * 0.25);
      ctx.fillStyle = '#8a2a10'; ctx.fillRect(x + i, y - hh, 1, tip);
      ctx.fillStyle = '#d2541a'; ctx.fillRect(x + i, y - hh + tip, 1, hh - tip);
      ctx.fillStyle = '#f08a2a'; ctx.fillRect(x + i, y - Math.round(hh * 0.62), 1, Math.round(hh * 0.62));
      if (e < 0.55) { ctx.fillStyle = '#ffd264'; ctx.fillRect(x + i, y - Math.round(hh * 0.34), 1, Math.round(hh * 0.34)); }
      if (e < 0.25) { ctx.fillStyle = '#fff2c0'; ctx.fillRect(x + i, y - Math.round(hh * 0.14), 1, Math.round(hh * 0.14)); }
    }
    ctx.fillStyle = '#ffb040';
    for (let i = 0; i < 6 + s * 4; i++) ctx.fillRect(x + Math.round((hash(k + i) - 0.5) * w * 3), y - maxH - Math.round(hash(k * 3 + i) * maxH * 1.4), 1, 1);
  }
  // (time: s — its puffs rise and spread, each in from the bottom as one fades at the top; none: still)
  function smoke(ctx, x, y, s, dark, z, litLeft, time) {
    const n = 22 + s * 12;
    for (let i = 0; i < n; i++) {
      const a = time == null ? i / n : (i / n + time * 0.05) % 1, fade = time == null ? 1 : Math.min(1, a / 0.12), r = Math.round((7 + a * (18 + s * 14)) * z);
      const cx = Math.round(x + (a * a * 70 + Math.sin(a * 9 + x + i) * 5) * z), cy = Math.round(y - a * 210 * z);
      const t = dark ? Math.round(44 + a * 80) : Math.round(140 + a * 36), al = ((1 - a) * fade * (dark ? 0.16 : 0.1)).toFixed(3);
      // its sunlit side (toward the sun; litLeft null: a grey sky, one tone) a step lighter than its shade
      const lit = 'rgba(' + (t + 22) + ',' + (t + 18) + ',' + (t + 12) + ',' + al + ')', shade = 'rgba(' + t + ',' + (t - 4) + ',' + (t - 8) + ',' + al + ')';
      for (let j = -r; j <= r; j += 2) {
        const hw = Math.floor(Math.sqrt(r * r - j * j)), cut = litLeft == null ? cx - hw : Math.round(cx + (litLeft ? -1 : 1) * (hw * 0.15 - j * 0.3));
        ctx.fillStyle = litLeft === false ? shade : lit; ctx.fillRect(cx - hw, cy + j, Math.max(0, cut - (cx - hw)), 2);
        ctx.fillStyle = litLeft === false ? lit : shade; ctx.fillRect(cut, cy + j, Math.max(0, cx + hw + 1 - cut), 2);
      }
    }
  }

  // ── The works the mock-up didn't draw: the ramp, the mine, fire at the gate ──
  // The ramp: earth heaped against the wall on timber cribbing, from the field (its foot, 10 m out) up
  // to a metre under the parapet, a hurdle screen at its head. Its foot at (0, 0), wM wide; built
  // (0..1): how far it has risen.
  function rampSprite(S, wM, built) {
    const E = K.base.earth, tb = K.base.timber, th = K.base.thatch, w = wM * PX, run = 10 * T.PD;
    const rise = Math.max(1, (S.WHm - 1) * PX * (built == null ? 1 : built)), up = run + rise;
    return sprite(w + 20, up + 30, g => {
      for (let y = 0; y < up; y++) {
        const t = y / up, inset = Math.round(t * w * 0.08), row = Math.floor(y / 6);
        g.r(inset, -y, w - 2 * inset, 1, E[t > 0.9 ? 3 : (row % 2 ? 2 : 1)]);
        if (y % 6 === 0) { g.r(inset, -y, w - 2 * inset, 1, tb[1]); for (let x = inset + 4; x < w - inset; x += 11) g.r(x, -y - 2, 2, 2, tb[2]); }   // the cribbing
        if (h2(y, 5) < 0.4) g.r(inset + Math.floor(h2(y, 7) * (w - 2 * inset - 4)), -y, 3, 1, E[0]);
      }
      g.r(0, -2, w, 2, E[0]);
      for (let x = Math.round(w * 0.08); x < w * 0.92; x++) g.r(x, -up - 16 + (x % 3 === 0 ? 1 : 0), 1, 16, th[(x % 3) + 1]);   // the hurdle at its head
      g.r(Math.round(w * 0.08), -up - 17, Math.round(w * 0.84), 2, tb[2]);
    });
  }
  // The mine's mouth, some way out: a timber frame under a shed of hides, the gallery dark beyond it,
  // the spoil heaped beside it.
  function mineSprite() {
    const E = K.base.earth, tb = K.base.timber, hd = K.base.hide, w = 5 * PX;
    return sprite(w + 60, 70, g => {
      g.r(4, 0, w + 4, 4, 'rgba(0,0,0,0.22)');
      for (let j = 0; j < 22; j++) { const ww = Math.round(30 * Math.sqrt(1 - (j / 22) ** 2)); g.r(w + 30 - ww, -j, 2 * ww, 1, E[j > 15 ? 3 : j % 3 ? 2 : 1]); }   // the spoil
      for (let i = 0; i < 8; i++) g.r(w + 12 + Math.floor(hash(i * 3.1) * 36), -2 - Math.floor(hash(i * 5.3) * 12), 3, 2, '#7a746c');
      g.r(6, -26, w - 12, 26, '#0e0a06');                                                          // the gallery's mouth
      g.r(4, -28, 4, 28, tb[2]); g.r(w - 8, -28, 4, 28, tb[2]); g.r(2, -30, w - 4, 4, tb[3]);       // its frame
      for (let j = 0; j < 14; j++) { const ww = Math.round((w / 2 + 6) * (1 - j / 14)); g.r(w / 2 - ww, -32 - j, 2 * ww, 1, hd[j % 4 ? 3 : 2]); }   // the shed
    });
  }
  // Fire laid to the gate: brushwood and pitch heaped against its leaves (burning: the flames up them).
  function gateFireSprite(S, burning, k) {
    const th = K.base.thatch, tb = K.base.timber, gw = S.GWm * PX;
    return sprite(gw + 20, 120, g => {
      for (let j = 0; j < 16; j++) { const ww = Math.round((gw / 2 + 6) * Math.sqrt(1 - (j / 16) ** 2)); g.r(gw / 2 - ww, -j, 2 * ww, 1, th[j % 3 ? 1 : 2]); }
      for (let i = 0; i < 14; i++) g.r(Math.floor(hash(i * 2.7) * gw), -2 - Math.floor(hash(i * 4.1) * 12), 8, 1, tb[1 + (i % 2)]);
      if (burning) for (let j = 0; j < 4; j++) flame(g, gw * (0.2 + j * 0.2), -6, 10, (34 + (j % 2) * 14) * (k == null ? 1 : 0.82 + 0.36 * hash(j * 3.1 + k * 7.7)), 0.1 + (k == null ? 0 : 0.07 * Math.sin(k * 1.6 + j)), j * 5.1 + (k || 0) * 1.3);
    });
  }
  // (burning, in frames to draw in turn: each its own flicker)
  const gateFireFrames = (S, n) => Array.from({ length: n }, (_, k) => gateFireSprite(S, true, k));

  // ── The wall's damage: the battery's battering, the breach ──────────────────
  // On the wall's own sprite (wallPiece): at 25 % battered — merlons knocked off, scorch; at 60 %
  // crumbling — more of them, cracks, a stretch of parapet fallen; breached — a gap through it at x
  // (px along the sprite), its foot a rubble causeway (breachRubble, drawn before the wall).
  function damageWall(sp, S, pct, breachX, seed) {
    if (!(pct > 0)) return;
    const g = gOf(sp), wPx = sp.cv.width + 2 * sp.ox, wh = S.WHm * PX, st = wallMat(S.C), R = rng(Math.floor(seed) + 13);
    const k = Math.min(1, pct / 100);
    // merlons knocked off: their cells cleared above the parapet, a broken stub left
    const gone = Math.round(k * 26);
    for (let i = 0; i < gone; i++) {
      const x = Math.floor(R() * wPx / 22) * 22 + 3;
      g.clear(x - 1, -wh - 13, 14, 13);
      g.r(x, -wh - 3 - Math.floor(R() * 3), 12, 3, st[2]);
    }
    // scorch where the stones struck and the fire pots burst
    for (let i = 0; i < Math.round(k * 14); i++) {
      const x = R() * wPx, y = -wh + 10 + R() * wh * 0.7, r = 6 + R() * 10;
      for (let j = -r; j <= r; j += 2) { const ww = Math.round(Math.sqrt(r * r - j * j)); g.r(x - ww, y + j, 2 * ww, 2, 'rgba(24,16,10,' + (0.18 + R() * 0.12).toFixed(2) + ')'); }
    }
    if (pct >= 60) {
      // cracks down the face, and a stretch of parapet fallen
      for (let i = 0; i < 5; i++) {
        let x = R() * wPx, y = -wh + 2;
        for (let j = 0; j < wh * 0.7; j += 2) { x += (R() - 0.5) * 3; g.r(x, y + j, 1, 2, st[0]); if (R() < 0.15) g.r(x + 1, y + j, 1, 2, st[0]); }
      }
      const fx = R() * (wPx - 160) + 40;
      g.clear(fx, -wh - 13, 90, 20);
      for (let x = fx; x < fx + 90; x += 3) g.r(x, -wh + 6 - Math.floor(h2(x, 3) * 6), 3, 2 + Math.floor(h2(x, 5) * 5), st[1]);
    }
    if (breachX != null && pct >= 100) breachGap(sp, S, breachX);
  }
  // The gap: wide at the top, narrowing to a stub of wall at the foot; its edges broken stone (breachX in
  // the wall piece's px). Also alone: a mine fired in the storm.
  function breachGap(sp, S, breachX) {
    const g = gOf(sp), wh = S.WHm * PX, st = wallMat(S.C), top = 11 * PX, foot = 5 * PX, stub = 18;
    for (let y = -wh - 14; y < -stub; y++) {
      const t = (y + wh + 14) / (wh + 14 - stub), half = (top + (foot - top) * t) / 2 + (h2(y, 9) - 0.5) * 8;
      g.clear(breachX - half, y, half * 2, 1);
      g.r(breachX - half - 3, y, 3, 1, st[(y & 3) ? 1 : 0]); g.r(breachX + half, y, 3, 1, st[(y & 3) ? 1 : 0]);
    }
  }
  // The rubble the breach brought down: a slope out of the gap (from its sill — the stub of wall left at
  // the gap's foot, RUBBLE.top m wide) down over the berm and the ditch to the field RUBBLE.len m out
  // (RUBBLE.toe m wide there). The sprite's foot is the toe, (0, 0) its left end; near: the camera's depth
  // scale (the one-screen view's approach is pressed in). rubbleH(d): the slope's height (m) d m out.
  const RUBBLE = { len: 6, sill: 18 / PX, top: 5, toe: 10 };
  const rubbleH = d => (d >= 0 ? RUBBLE.sill : d <= -RUBBLE.len ? 0 : RUBBLE.sill * (1 + d / RUBBLE.len));
  function breachRubble(S, near) {
    const st = wallMat(S.C), w = RUBBLE.toe * PX, up = Math.ceil(RUBBLE.len * T.PD * (near || 1) + RUBBLE.sill * PX);
    const halfAt = y => (PX / 2) * (RUBBLE.toe + (RUBBLE.top - RUBBLE.toe) * (y / up));
    const sp = sprite(w, up + 6, g => {
      for (let y = 0; y < up; y++) {   // row by row from the toe up to the sill: the top lit, its flanks in shade
        const half = halfAt(y) + (h2(y, 5) - 0.5) * 6, x0 = w / 2 - half, x1 = w / 2 + half;
        for (let x = x0; x < x1; x += 3) {
          const e = Math.min(x - x0, x1 - x) / Math.max(1, half), n = h2(Math.round(x), y);
          g.r(x, -y, 3, 1, e < 0.16 || n < 0.1 ? st[0] : n < 0.4 ? st[1] : n < 0.82 ? st[2] : st[3]);
        }
      }
      // blocks tumbled on its face, each its shadow below it
      for (let i = 0; i < 26; i++) {
        const y = Math.floor(hash(i * 2.9) * (up - 6)), x = w / 2 + (hash(i * 1.7) * 2 - 1) * halfAt(y) * 0.8;
        const bw = 4 + Math.floor(hash(i * 5.3) * 6), bh = 3 + Math.floor(hash(i * 7.1) * 3);
        g.r(x, -y + 1, bw, 2, 'rgba(0,0,0,0.3)'); g.r(x, -y - bh + 1, bw, bh, st[3]); g.r(x, -y - bh + 1, bw, 1, st[4] || st[3]);
      }
      for (let x = 0; x < w; x += 2) if (h2(x, 77) < 0.5) g.r(x, -1 + Math.round(h2(x, 3) * 2), 2, 1, st[1]);   // dust at the toe
    });
    sp.wM = RUBBLE.toe;
    return sp;
  }

  window.II = window.II || {};
  II.siegeArt = Object.assign(II.siegeArt || {}, {
    earthRamp: rampSprite, mine: mineSprite, gateFire: gateFireSprite, damageWall, breachGap, breachRubble, RUBBLE, rubbleH,
    merlons, wallMat, wallKind, wallPiece, towerPiece, gatePiece,
    ram: ramSprite, towerWork: towerWorkSprite, catapult: catapultSprite, ballista: ballistaSprite, onagerFrames, ballistaFrames, ONAGER_TIP, BALLISTA_TIP, burnFrames, gateFireFrames, mantlet: mantletSprite, ladder: ladderSprite,
    wallEngine: wallEngineSprite, ENGINE_PORT, wreck: wreckSprite, barricade: barricadeSprite,
    flame, burn, snowRoof, fire, smoke,
  });
})();

;
// js/siege-scene.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-scene.js — the storm's scene (docs/features/Implemented/siege-v2.md §4, §12–13; the passed mock-up): the
// wall facing you, the town rising behind it to its far wall, the land round it (its region's: the
// game's terrain and cover, a coast, a river), the ditch, the works the siege built (SIEGE_WORKS: the
// ram or the fire at the gate, ladders, towers, ramps, mines at the walls, the battery), the walls'
// damage, and the field before them — the game's own ground (II.sceneArt.ground) in the season and the
// weather's look; the light by the hour (the shadows fall away from the field's sun, none under a grey
// sky), snow lying in a snowy winter, houses burning as the storm goes in.
//
// Two cameras over one plan in metres (x across, 0 the gate; d deep, 0 the wall's face, + into the town):
//   'one'   — one screen (the opening): the town in perspective behind the wall, smaller with depth;
//   'climb' — one scale everywhere, a world taller than the screen; the battle's camera climbs it from
//             the wall to the streets and the forum (frames).
// build(o, kind) bakes a camera: its ground (one canvas: the sky, the land, the town's ground, the
// shadows, the ditch, the field) and its raised pieces sorted far to near ({ d, draw }), so the battle
// can draw its men between them by depth (draw's figures hook); the fire's light and the smoke after.
// The battle lays the hour's light and the weather over it all, as on the field (II.scene.drawAtmosphere,
// II.weatherFx) — the scene paints no light or falling weather of its own.
// Load order: after siege-art.js, battle-scene-ground.js. Public surface: II.siegeScene.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const T = II.siegeTown.kit, A = II.siegeArt, ST = II.siegeTown;
  const { PX, PD, DMAX, DMIN, TERRACE, K, hash, h2, rng, mix, ramp, sprite, cart } = T;
  // the field's ground painted for the last cameras built (the opening's, then the climbing one's: the same)
  const _fields = new Map();
  // a table of noise, 256 × 256, for what is painted a pixel at a time (the hill)
  let _noise = null;
  const noiseTable = () => _noise || (_noise = Float32Array.from({ length: 65536 }, (_, i) => hash(i + 0.5)));

  // ── Whose town, what land ───────────────────────────────────────────────────
  /** The town a faction builds (SIEGE_TOWNS): its own, else its culture's, else the fallback. */
  function townOf(fid, region) {
    const t = window.SIEGE_TOWNS, fd = typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid];
    return (builtAbroad(fid, region) && t.abroad[fid]) || t.factions[fid] || (fd && fd.culture && t.cultures[fd.culture]) || t.fallback;
  }
  /** The land round a town, its region's: { kind (SIEGE_LANDS), coast, river }. */
  function landOf(region) {
    const t = region && II.terrain ? II.terrain.of(region) : { key: 'med', cover: 'grass' };
    const kind = t.cover === 'sand' || t.key === 'desert' ? 'desert' : t.cover === 'forest' || t.key === 'forest' ? 'forest'
      : t.cover === 'scrub' ? 'scrub' : t.key === 'hill' ? 'hills' : 'plain';
    const coast = !!(region && typeof regionIsCoastal === 'function' && regionIsCoastal(region));
    const river = !coast && !!region && (window.RIVER_CROSSINGS || []).some(r => r[0] === region.id || r[1] === region.id);
    return { kind, coast, river };
  }

  // ── The background: the sky, and the region's land between the horizon and the far wall ──
  // land: { kind, coast, river }. The far range by the terrain, the land by the cover; a coast puts the
  // sea between the horizon and the shore, a river crosses the land. The sky by the weather.
  function background(c, W, land, hz, yFar, seed, atmo) {
    const LI = window.SIEGE_LIGHT, L = window.SIEGE_LANDS[land.kind] || window.SIEGE_LANDS.plain, cover = L.cover, arid = cover === 'sand' || cover === 'scrub';
    const Wx = atmo.weather, grey = LI.grey.indexOf(Wx) >= 0;
    const snowK = arid ? 0 : LI.snowfall.indexOf(Wx) >= 0 ? 1 : atmo.season === 'Winter' ? LI.winterSnow : 0;   // (none lies on arid land, as on the field)
    const S3 = Wx === 'storm' ? ['#4e5866', '#7a828a', '#9a9c98'] : Wx === 'sandstorm' ? ['#b8a07a', '#d0b88c', '#e0c89c'] : Wx === 'fog' ? ['#c4c8c8', '#d4d6d4', '#dcdcd8']
      : grey ? ['#8c949c', '#b4babc', '#c8cac6'] : arid ? ['#86a6c0', '#c6cdc4', '#eadcb8'] : ['#7e9eb8', '#bcc8c8', '#dcdccb'];
    const sky = c.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, S3[0]); sky.addColorStop(0.7, S3[1]); sky.addColorStop(1, S3[2]);
    c.fillStyle = sky; c.fillRect(0, 0, W, hz + 2);
    // clouds: lit tops, shaded bellies, in whole pixels (few over the desert, many and dark under a grey
    // sky; fog and a sandstorm lie in banks instead)
    const R = rng(seed * 31 + land.kind.length * 7 + (land.coast ? 3 : 0) + (land.river ? 5 : 0));
    const CL = Wx === 'storm' ? ['130,136,146', '110,116,126', '84,90,100'] : grey ? ['204,208,210', '184,188,192', '154,158,164'] : ['250,248,242', '236,234,226', '206,204,198'];
    const nCl = Wx === 'fog' || Wx === 'sandstorm' ? 0 : grey ? 12 : cover === 'sand' ? 3 : 6;
    for (let k = 0; k < nCl; k++) {
      const cx = R() * W, cy = 18 + R() * Math.max(10, hz * 0.45), cw = (grey ? 160 : 90) + R() * 160;
      if (cy > hz - 30) continue;
      for (let b = 0; b < 5; b++) {
        const bx = cx + (b - 2) * cw / 6 + (R() - 0.5) * 20, br = cw / 7 + R() * cw / 9;
        for (let j = -br; j <= 0; j += 2) { const ww = Math.round(Math.sqrt(br * br - j * j)); c.fillStyle = 'rgba(' + CL[j < -br * 0.55 ? 0 : j < -br * 0.2 ? 1 : 2] + ',0.95)'; c.fillRect(Math.round(bx - ww), Math.round(cy + j), 2 * ww, 2); }
      }
      c.fillStyle = 'rgba(' + CL[2] + ',0.9)'; c.fillRect(Math.round(cx - cw * 0.45), Math.round(cy), Math.round(cw * 0.9), 2);
    }
    // a ridge: its line from two waves and a rough edge, lit on the slopes facing the sun
    const ridge = (y0, amp, f1, f2, col, lit, snow, rough, x0, x1) => {
      let prev = null;
      for (let x = x0 || 0; x < (x1 || W); x += 2) {
        const hh = amp * (0.55 + 0.3 * Math.sin(x / f1 + seed) + 0.15 * Math.sin(x / f2 + seed * 2)) + amp * 0.25 * Math.abs(Math.sin(x / (f2 * 0.4)))
          + (rough ? rough * (h2(x >> 3, 9) - 0.5) : 0);
        c.fillStyle = prev != null && hh > prev ? lit : col; c.fillRect(x, Math.round(y0 - hh), 2, Math.round(hh + 2));
        if (snow && hh > amp * snow) { c.fillStyle = 'rgba(240,242,244,0.85)'; c.fillRect(x, Math.round(y0 - hh), 2, Math.round((hh - amp * snow) * 0.8) + 1); }
        prev = hh;
      }
    };
    // the far range, by the terrain; on a coast only a headland at one side; snow on the peaks
    const far = { med: [26, '#66788c'], hill: [72, '#5e7088'], forest: [40, '#4e6274'], desert: [18, '#a8946e'] }[L.terrain] || [26, '#66788c'];
    const head = land.coast ? (R() < 0.5 ? [0, W * 0.28] : [W * 0.72, W]) : [0, W];
    const peakSnow = L.terrain === 'hill' && cover === 'grass' ? (snowK ? 0.4 : 0.82) : snowK ? 0.55 : 0;
    ridge(hz, far[0], 180, 61, mix(far[1], 0.55), mix(far[1], 0.48), peakSnow, 0, head[0], head[1]);
    const near = { grass: ['#5e6e4a', '#6e7e52'], forest: ['#34482c', '#405636'], scrub: ['#8e7c56', '#a08c62'], sand: ['#b89c6a', '#c8ac78'] }[cover];
    const hilly = L.terrain === 'hill', nearAmp = cover === 'sand' ? 14 : hilly ? 46 : 30;
    if (hilly && !land.coast) ridge(hz + 3, 54, 150, 47, mix('#5a6c5a', 0.52), mix('#64765e', 0.5), snowK ? 0.5 : 0, 0);   // the middle range
    if (!land.coast) ridge(hz + 8, nearAmp, 260, 90, mix(near[0], 0.5), mix(near[1], 0.45), snowK ? 0.6 : 0, cover === 'scrub' ? 8 : cover === 'forest' ? 5 : 0);
    // (the near ridge's crest at x, as ridge() draws it)
    const crest = x => hz + 8 - (nearAmp * (0.55 + 0.3 * Math.sin(x / 260 + seed) + 0.15 * Math.sin(x / 90 + seed * 2)) + nearAmp * 0.25 * Math.abs(Math.sin(x / 36)));
    // the hills' villages on the near crest — whitewashed houses, their roofs, a cypress or two — and rows of
    // cypresses along it
    if (hilly && !land.coast && cover !== 'sand') for (let v = 0; v < 4; v++) {
      const vx = W * (0.1 + v * 0.24 + R() * 0.1), hk = 0.5;
      for (let i = 0; i < 7; i++) {
        const x = Math.round(vx + (i - 3) * 6 + (R() - 0.5) * 3), y = Math.round(crest(x) + 3 + (i % 2) * 2), w = 5 + Math.round(R() * 3);
        c.fillStyle = mix(arid ? '#d4c4a0' : '#d8d0bc', hk); c.fillRect(x, y - 4, w, 4);
        c.fillStyle = mix(arid ? '#bcae8c' : '#9a4a32', hk); c.fillRect(x - 1, y - 6, w + 2, 2);
      }
      for (let i = 0; i < 3; i++) { const x = Math.round(vx + 26 + i * 4), y = Math.round(crest(x) + 4); c.fillStyle = mix('#2c3a24', hk); c.fillRect(x, y - 9, 2, 9); c.fillRect(x, y - 11, 1, 2); }
    }
    // the land itself, band by band toward the wall
    const band = (y0, y1, fn) => { for (let y = Math.round(y0); y < y1; y++) fn(y, (y - y0) / Math.max(1, y1 - y0)); };
    const bot = yFar;
    let top = hz;
    if (land.coast) {
      // the sea to the shore, its sails; the surf; the beach; the land in a strip before the walls
      const shore = Math.round(hz + (bot - hz) * 0.55);
      band(hz - 2, shore, (y, t) => { c.fillStyle = mix(t < 0.5 ? '#3e6c86' : '#4a7c94', 0.35 - t * 0.2); c.fillRect(0, y, W, 1); if (h2(y, 1) < 0.35) { c.fillStyle = 'rgba(220,236,240,0.55)'; c.fillRect(Math.floor(h2(y, 7) * W), y, 6 + Math.floor(t * 10), 1); } });
      for (let i = 0; i < 7; i++) { const sx = R() * W, sy = hz + 4 + R() * (shore - hz - 10), sz = 3 + Math.round((sy - hz) / 10); c.fillStyle = '#efe8d8'; for (let j = 0; j < sz; j++) c.fillRect(Math.round(sx), Math.round(sy - j), Math.round((sz - j) * 0.7) + 1, 1); c.fillStyle = '#3a2a1a'; c.fillRect(Math.round(sx - sz * 0.4), Math.round(sy + 1), Math.round(sz * 1.4), 2); }
      band(shore, shore + 2, y => { c.fillStyle = 'rgba(236,240,236,0.8)'; c.fillRect(0, y, W, 1); });
      c.fillStyle = mix(cover === 'sand' ? '#d4b880' : '#c8b88a', 0.3); c.fillRect(0, shore + 2, W, 5);   // the beach
      top = shore + 7;
    }
    // the land toward the wall, row on row going back (the nearer, the deeper on the screen): its fields side
    // by side, each its crop — wheat ripe or green, pasture, the plough's furrows, a vineyard's rows, an olive
    // grove's trees; the scrub's maquis, its dry grass, its rocks — hedges and their trees between the rows on
    // grass, a lane now and then, farmsteads with their cypresses; the desert's dunes, row on row, their crests
    // lit, an oasis; a forest's floor under its crowns. All hazed with the distance.
    const CROPS = {
      grass: [['wheat', '#b8a456', '#a08c46', '#d0bc6a'], ['green', '#8e9a52', '#7a8a48', '#a2ac62'], ['pasture', '#7a8a4c', '#68783e', '#8c9a5a'],
        ['plough', '#7e6a4a', '#644e36', '#94805c'], ['vines', '#8a8a56', '#4e5a2e', '#a0a06a'], ['olives', '#9a9a6e', '#56603e', '#b0ae80'], ['pasture', '#76884a', '#62743c', '#889858']],
      scrub: [['maquis', '#8e8250', '#66663e', '#a8986a'], ['dry', '#b0a066', '#98884e', '#c4b47a'], ['olives', '#a8a070', '#5e6640', '#bcb486'], ['rock', '#a49a7a', '#7a7260', '#c0b89a']],
    }[cover];
    const field = (x, y, w, h, F, hk, z, sd) => {
      const [kind, base, dark, light] = F, step = Math.max(2, Math.round(3 * z));
      c.fillStyle = mix(base, hk); c.fillRect(x, y, w, h);
      if (kind === 'plough' || kind === 'wheat' || kind === 'green') for (let yy = y; yy < y + h; yy += step) { c.fillStyle = mix(kind === 'plough' || h2(yy, sd) < 0.5 ? dark : light, hk); c.fillRect(x, yy, w, 1); }
      else if (kind === 'vines') for (let yy = y + 1; yy < y + h; yy += step) for (let xx = x + 1; xx < x + w; xx += 2) { c.fillStyle = mix(dark, hk); c.fillRect(xx, yy, 1, 1); }
      else if (kind === 'olives') for (let yy = y + 1; yy < y + h - 1; yy += step + 1) for (let xx = x + 2 + (yy % 2) * 2; xx < x + w - 2; xx += step + 3) { c.fillStyle = mix(dark, hk); c.fillRect(xx, yy, Math.max(2, step), Math.max(1, step - 1)); c.fillStyle = mix(light, hk); c.fillRect(xx, yy, 1, 1); }
      else for (let i = 0; i < w * h / 26; i++) { c.fillStyle = mix(h2(i, sd) < 0.5 ? dark : light, hk); c.fillRect(x + Math.floor(h2(i, sd + 1) * w), y + Math.floor(h2(sd, i) * h), kind === 'rock' ? 2 : 1, 1); }
    };
    if (CROPS) {
      const rows = 13, rowT = k => Math.pow(k / rows, 1.5);
      for (let k = 0; k < rows; k++) {
        const t0 = rowT(k), t1 = rowT(k + 1), y0 = Math.round(top + (bot - top) * t0), y1 = Math.round(top + (bot - top) * t1), hk = 0.52 - (t0 + t1) * 0.18;
        if (y1 <= y0) continue;
        const z = 0.25 + t1 * 0.75;
        for (let x = -Math.floor(h2(k, 3) * 160), j = 0; x < W; j++) {
          const fw = Math.round((80 + h2(k, j) * 240) * z) + 4;
          field(x, y0, fw, y1 - y0, CROPS[Math.floor(h2(j * 3 + 1, k) * CROPS.length)], hk, z, k * 31 + j);
          if (cover === 'grass' && h2(j, k * 5) < 0.55) { c.fillStyle = mix('#3e4c2c', hk); c.fillRect(x + fw - 1, y0, Math.max(1, Math.round(z * 2)), y1 - y0); }   // a hedge between fields
          x += fw;
        }
        // the row's front: a hedge and its trees on grass, a field wall in the scrub; a lane now and then
        if (cover === 'grass') {
          c.fillStyle = mix('#3a4a2a', hk); c.fillRect(0, y1 - 1, W, Math.max(1, Math.round(z * 2)));
          for (let x = Math.floor(h2(k, 9) * 30); x < W; x += Math.round((10 + h2(x, k) * 40) * z) + 4) {
            const r = Math.max(1, Math.round((2 + h2(k, x) * 2.5) * z));
            for (let j = -r; j <= 0; j++) { const ww = Math.round(Math.sqrt(r * r - j * j)); c.fillStyle = mix(j < -r * 0.45 ? '#4a6230' : '#30422a', hk); c.fillRect(x - ww, y1 - 1 + j, 2 * ww, 1); }
          }
        } else { c.fillStyle = mix('#8a8064', hk); c.fillRect(0, y1 - 1, W, 1); }
        if (h2(k, 21) < 0.25) { c.fillStyle = mix('#b8a682', hk); c.fillRect(0, y0 + Math.round((y1 - y0) / 2), W, 1); }
      }
      // farmsteads: a whitewashed house, its roof (tiled; flat in the arid lands), its door, a cypress by it
      for (let i = 0; i < 9; i++) {
        const t = 0.15 + R() * 0.8, z = 0.25 + t * 0.75, x = Math.round(R() * W), y = Math.round(top + (bot - top) * t), hk = 0.52 - t * 0.36;
        const w = Math.round(12 * z) + 2, h = Math.round(6 * z) + 2, rh = Math.round(4 * z) + 1;
        c.fillStyle = mix('#d8d0bc', hk); c.fillRect(x, y - h, w, h);
        c.fillStyle = mix(arid ? '#c8bea6' : '#9a4a32', hk); c.fillRect(x - 1, y - h - rh, w + 2, rh);
        c.fillStyle = mix('#3a2e22', hk); c.fillRect(x + Math.round(w * 0.4), y - Math.round(h * 0.6), Math.max(1, Math.round(2 * z)), Math.round(h * 0.6));
        const ch = Math.round(14 * z) + 3; c.fillStyle = mix('#2c3a24', hk);
        for (let j = 0; j < ch; j++) c.fillRect(x + w + 2 - (j < ch * 0.7 ? 1 : 0), y - j, j < ch * 0.7 ? 3 : 1, 1);
      }
    } else if (cover === 'sand') {
      band(top, bot, (y, t) => { c.fillStyle = mix('#c8aa70', 0.5 - t * 0.35); c.fillRect(0, y, W, 1); });
      for (let k = 0; k < 16; k++) {
        const t = Math.pow((k + 0.5) / 16, 1.4), y0 = top + (bot - top) * t, z = 0.25 + t * 0.75, hk = 0.5 - t * 0.35, amp = 3 + 6 * z, wl = 60 + 120 * z;
        for (let x = 0; x < W; x += 2) {
          const yy = Math.round(y0 - amp * Math.abs(Math.sin((x + k * 37) / wl)));
          c.fillStyle = mix('#e2c88e', hk); c.fillRect(x, yy, 2, 1);
          c.fillStyle = mix('#a88a58', hk); c.fillRect(x, yy + 1, 2, Math.max(1, Math.round(amp * 0.5)));
        }
      }
      const ox = Math.round(R() * W * 0.7 + W * 0.15), oy = Math.round(top + (bot - top) * 0.45);
      c.fillStyle = mix('#6a7a3a', 0.35); c.fillRect(ox - 60, oy - 4, 120, 8);
      for (let i = 0; i < 16; i++) { const px = Math.round(ox - 56 + i * 7 + R() * 3), ph = Math.round(10 + R() * 6); c.fillStyle = mix('#5a4a30', 0.35); c.fillRect(px, oy - ph, 1, ph); c.fillStyle = mix('#3e5a2a', 0.35); c.fillRect(px - 4, oy - ph - 1, 9, 2); c.fillRect(px - 2, oy - ph - 2, 5, 1); }
    } else {
      const G = ['#3e5430', '#4a6236', '#566e3c', '#6e7c46'];
      band(top, bot, (y, t) => {
        const k = 0.5 - t * 0.35, row = Math.floor(Math.pow(t, 0.7) * 18);
        for (let x = -40, j = 0; x < W; j++) { const fw = 40 + h2(row, j) * 160 * (0.4 + t); c.fillStyle = mix(G[Math.floor(h2(j, row) * G.length)], k); c.fillRect(Math.round(x), y, Math.ceil(fw), 1); x += fw; }
      });
    }
    if (snowK) band(top, bot, y => { c.fillStyle = 'rgba(223,228,232,' + (0.62 * snowK).toFixed(2) + ')'; c.fillRect(0, y, W, 1); });   // snow lying
    // a forest from afar: a dark mass of crowns, row on row, their sunlit tops
    if (cover === 'forest') band(top, bot, (y, t) => {
      const k = 0.5 - t * 0.35;
      if ((y - Math.round(top)) % 3) return;
      for (let x = Math.floor(h2(y, 1) * 6) - 6; x < W; x += 4 + Math.floor(h2(x, y) * 5)) {
        const w = 3 + Math.floor(h2(y, x) * 4);
        c.fillStyle = mix('#26381e', k); c.fillRect(x, y, w, 3);
        c.fillStyle = mix(h2(x, y + 1) < 0.3 ? '#56743a' : '#3e5a2c', k); c.fillRect(x + 1, y - 1, w - 2, 1);
      }
    });
    // trees in the land, small with distance: round crowns on grass, a forest's, olives and a cypress or
    // two on scrub; none on sand (palms by the river)
    const nTrees = { grass: 30, forest: 1100, scrub: 46, sand: 0 }[cover];
    for (let i = 0; i < nTrees; i++) {
      const t = R(), y = top + 4 + t * (bot - top - 6), x = R() * W, z = 0.3 + t * 0.7, k = 0.5 - t * 0.35;
      if (cover === 'scrub' && R() < 0.18) { c.fillStyle = mix('#2c3a24', k); const hh = Math.max(3, Math.round(12 * z)); for (let j = 0; j < hh; j++) c.fillRect(Math.round(x - (j < hh * 0.7 ? 1 : 0)), Math.round(y - j), j < hh * 0.7 ? 3 : 1, 1); continue; }
      const r = Math.max(1, Math.round((cover === 'scrub' ? 3.5 : cover === 'forest' ? 6.5 : 5) * z));
      const lit = cover === 'scrub' ? '#7e8a68' : cover === 'forest' ? (R() < 0.3 ? '#4e6a32' : '#3e5a2c') : '#46602e', dark = cover === 'scrub' ? '#5e6c4c' : cover === 'forest' ? '#26381e' : '#34482a';
      for (let j = -r; j <= 0; j++) { const ww = Math.round(Math.sqrt(r * r - j * j)); c.fillStyle = mix(j < -r * 0.45 ? lit : dark, k); c.fillRect(Math.round(x - ww), Math.round(y + j), 2 * ww, 1); }
    }
    if (land.river) {
      const ry = Math.round(top + (bot - top) * 0.45);
      c.fillStyle = mix('#4a7c88', 0.35); c.fillRect(0, ry, W, 10);
      for (let x = 0; x < W; x += 9) if (h2(x, ry) < 0.4) { c.fillStyle = 'rgba(220,236,240,0.5)'; c.fillRect(x, ry + 2 + Math.floor(h2(x, 3) * 6), 5, 1); }
      c.fillStyle = mix(arid ? '#6a7a3a' : '#5a7a3a', 0.4); c.fillRect(0, ry - 4, W, 4); c.fillRect(0, ry + 10, W, 5);
      for (let i = 0; i < 5; i++) { const sx = R() * W; c.fillStyle = '#efe8d8'; for (let j = 0; j < 9; j++) c.fillRect(Math.round(sx + j * 0.4), Math.round(ry + 4 - j), Math.max(1, 6 - Math.round(j * 0.6)), 1); }
      if (arid) for (let i = 0; i < 40; i++) { const x = R() * W, y = ry - 3 + (R() < 0.5 ? 0 : 16), z = 0.7; c.fillStyle = mix('#3e5a2a', 0.4); c.fillRect(x, y - 10 * z, 1, 10 * z); c.fillRect(x - 4 * z, y - 11 * z, 9 * z, 2); }
    }
    if (L.terrain === 'med' && cover === 'grass' && !land.coast) {   // an aqueduct striding across the fields: its channel on its arches, the fields seen through them
      const ay = Math.round(top + (bot - top) * 0.35), x1 = Math.round(W * 0.62), ah = 13, hk = 0.45;
      c.fillStyle = mix('#c0b294', hk); c.fillRect(0, ay - ah, x1, 2); c.fillStyle = mix('#a09276', hk); c.fillRect(0, ay - ah + 2, x1, 3);
      for (let x = 0; x < x1; x += 9) { c.fillStyle = mix('#a89a7c', hk); c.fillRect(x, ay - ah + 5, 3, ah - 5); c.fillStyle = mix('#8a7c62', hk); c.fillRect(x + 2, ay - ah + 5, 1, ah - 5); c.fillRect(x + 3, ay - ah + 5, 1, 1); c.fillRect(x + 8, ay - ah + 5, 1, 1); }
    }
  }

  // ── The works, from the siege's record ──────────────────────────────────────
  // w: { gate: 'axes'|'ram'|'fire', left / right: 'ladders'|'tower'|'ramp'|'mine', catapults, ballistae,
  // barricades: the ways whose street the garrison barred ('gate' | 'left' | 'right') }.
  // Where each stands across the wall (m): a ram at the gate, two ladders a stretch, a tower / ramp /
  // mine at its front's place; the battery's engines spread behind and beside (clear of the columns);
  // the ways (where the causeways cross the ditch and the tracks run) and the battery's breach (the next
  // stretch out, on the side away from a mine).
  function worksLayout(S, w) {
    // 'none': a town at peace, nothing built before it (the cutscenes: docs/features/cutscenes-v2.md)
    if (w === 'none') return { ram: null, fire: false, towers: [], ramps: [], mines: [], ladders: [], ways: [0], catapults: [], ballistae: [], barricades: [], archers: [], breachX: 0 };
    w = Object.assign({ gate: 'ram', left: 'ladders', right: 'ladders', catapults: 0, ballistae: 0 }, w || {});
    const L = { ram: w.gate === 'ram' ? 0 : null, fire: w.gate === 'fire', towers: [], ramps: [], mines: [], ladders: [], ways: [0] };
    [['left', S.fronts.left], ['right', S.fronts.right]].forEach(([f, x]) => {
      const k = w[f];
      if (k === 'tower') L.towers.push(x); else if (k === 'ramp') L.ramps.push(x); else if (k === 'mine') L.mines.push(x);
      else L.ladders.push(x - 3, x + 4);
      if (k !== 'mine') L.ways.push(x);
    });
    L.catapults = [-12, 14, -50, 50].slice(0, Math.max(0, w.catapults | 0));
    L.ballistae = [-52, 56, -70, 72].slice(0, Math.max(0, w.ballistae | 0));
    L.barricades = (w.barricades || []).slice();
    // the archers' stands behind their mantlets: beyond each wall front's column, and between it and the
    // gate's
    L.archers = [{ x: -38, mantlets: 3 }, { x: -11, mantlets: 2, between: true }, { x: 11, mantlets: 2, between: true }, { x: 40, mantlets: 3 }];
    const t = S.towers.filter(x => x > 0).sort((a, b) => a - b), side = L.mines.some(x => x < 0) ? 1 : -1;
    L.breachX = side * Math.round((t[1] + t[2]) / 2);
    return L;
  }

  // ── The cameras ─────────────────────────────────────────────────────────────
  // 'one': beyond the wall y = HZ + (WY − HZ)·s, s = z0 / (z0 + d); before it, the field's one scale.
  // 'climb': one scale; a world taller than the screen, the screen a window on it.
  const oneHorizon = H => Math.round(H * 0.1156);   // the one-screen view's horizon (battle.js lays its sky by it)
  // (SKIRT: ground below the deployment, so the storm's deck stands on it and no man stands under the deck)
  const SKY_B = 420, SKIRT = 150, WORLD_H = SKY_B + (DMAX - DMIN) * PD + SKIRT, WALL_B = SKY_B + DMAX * PD;
  function camera(kind, W, H) {
    if (kind === 'climb') {
      const clampY = y => Math.max(0, Math.min(WORLD_H - H, Math.round(y)));
      return { kind, W, H: WORLD_H, screenH: H, proj: (x, d) => ({ X: W / 2 + x * PX, Y: WALL_B - d * PD, s: 1 }), dOfY: y => (WALL_B - y) / PD,
        wallY: WALL_B, clampY, haze: 0.26, near: 1 };
    }
    const HZ = oneHorizon(H), WY = Math.round(H * 0.68), z0 = (WY - HZ) / PD;
    return { kind, W, H, screenH: H, HZ, WY, z0, haze: 0.55, near: 0.68, wallY: WY,
      proj: (x, d) => { if (d <= 0) return { X: W / 2 + x * PX, Y: WY - d * PD, s: 1 }; const s = z0 / (z0 + d); return { X: W / 2 + x * PX * s, Y: HZ + (WY - HZ) * s, s }; },
      dOfY: y => z0 * ((WY - HZ) / Math.max(1, y - HZ) - 1) };
  }

  // ── A camera's picture, baked ───────────────────────────────────────────────
  // o: { width, height, town (SIEGE_TOWN_LOOKS key), flag (the defender: its banners), lvl (1–3), seed,
  //   land: { kind, coast, river }, atmo: { season, weather, light }, works (worksLayout's w), breach (0–100
  //   battered, 100 with breached: the gap), stage: 'before' | 'storm' | 'streets' | 'forum' (the works
  //   standing back or at the wall; the houses burning), near (m: paint the town only this deep, no sky, hill or far
  //   wall, and one field a land, not a town: the Siege tab's pictures, siege-ui-art.js) }.
  // Made in steps (a generator: it pauses between the pieces, first with the sky and the land beyond the town alone, which
  // is all a camp before the battle shows of it): begin, below; build runs it to its end.
  function* steps(o, kind) {
    const W = Math.round(o.width || 1920), Hs = Math.round(o.height || 900), seed = o.seed || 1;
    const cam = camera(kind || 'one', W, Hs), proj = cam.proj, H = cam.H, climb = cam.kind === 'climb', nearOnly = o.near != null ? o.near : Infinity;
    const LI = window.SIEGE_LIGHT, land = o.land || { kind: 'plain' }, LD = window.SIEGE_LANDS[land.kind] || window.SIEGE_LANDS.plain;
    const atmo = Object.assign({ season: 'Summer', weather: 'clear', light: 'day' }, o.atmo || {});
    const arid = LD.cover === 'sand' || LD.cover === 'scrub';
    const SUN = LI.grey.indexOf(atmo.weather) >= 0 ? null : LI.suns[atmo.light] || LI.suns.day;
    const snowK = arid ? 0 : LI.snowfall.indexOf(atmo.weather) >= 0 ? 1 : atmo.season === 'Winter' ? LI.winterSnow : 0;
    const wet = ['rain', 'storm'].indexOf(atmo.weather) >= 0;
    const trees = { season: atmo.season, bare: atmo.season === 'Winter' && !arid, snow: snowK > 0 };   // (its trees in the season: set for each step, begin clears it)
    T.treeSeason(trees);
    const stage = o.stage || 'before';
    const S = ST.plan(o.town || 'roman', seed, o.lvl || 2), C = S.C, F = S.F, flag = o.flag;
    const Wk = worksLayout(S, o.works), near = cam.near, D = d => d * near;
    const wayXs = Wk.ways.concat(Wk.ladders);
    const breached = !!o.breached && (o.breach || 0) >= 100;
    if (breached) { wayXs.push(Wk.breachX); Object.assign(Wk, { ram: null, fire: false, gateBroken: true }); }   // (the walls breached, the gate broken with them: no ram, no fire)

    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    const hazeOf = d => (d <= 0 ? 0 : Math.pow(Math.min(1, d / DMAX), 1.25) * cam.haze);
    // (a colour hazed at d: each of the haze's 64 steps its own table of colours — mix's own steps)
    const fzs = new Map();
    const fz = d => {
      const q = Math.round(hazeOf(d) * 64);
      let f = fzs.get(q);
      if (!f) { const m = new Map(); f = col => { let v = m.get(col); if (v === undefined) m.set(col, v = mix(col, q / 64)); return v; }; fzs.set(q, f); }
      return f;
    };
    const yOf = d => proj(0, d).Y;
    // the sky and the land beyond the town, the region's
    const hz = climb ? yOf(DMAX) - 260 : cam.HZ;
    if (nearOnly === Infinity) background(c, W, land, hz, yOf(DMAX) - S.WHm * PX * proj(0, DMAX).s, seed, atmo);
    yield Object.assign(cam, { ground: cv, items: [], post: null, fore: null, horizonY: hz }); T.treeSeason(trees);
    // the town's ground row by row: its streets paved, the forum, the avenues (converging, one screen)
    const yard = ramp(C.fam, 'yard'), road = ramp(C.fam, 'road'), dirt = C.style === 'gal';
    const y0g = Math.floor(yOf(DMAX)), y1g = Math.ceil(yOf(0));
    for (let y = y0g; y < y1g; y++) {
      const d = cam.dOfY(y);
      if (d > Math.min(DMAX, nearOnly) || d < 0) continue;
      const k = hazeOf(d);
      c.fillStyle = mix(yard[2], k); c.fillRect(0, y, W, 1);
      if (h2(y, 3) < 0.5) { c.fillStyle = mix(yard[1], k); c.fillRect(Math.floor(h2(y, 9) * W), y, 40, 1); }
      const paveCol = mix(dirt ? K.base.earth[2] : road[2], k), seam = mix(dirt ? K.base.earth[1] : road[1], k);
      const pave = (x0, x1, col) => { const a = proj(x0, d).X, b = proj(x1, d).X; c.fillStyle = col; c.fillRect(Math.round(a), y, Math.max(1, Math.round(b - a)), 1); };
      const joint = Math.round(d * 2) % 4 === 0;
      if (S.cross.some(cd => Math.abs(d - cd) < 2)) { c.fillStyle = joint && !dirt ? seam : paveCol; c.fillRect(0, y, W, 1); }
      S.av.forEach(a => pave(a - 2.6, a + 2.6, joint && !dirt ? seam : paveCol));
      if (d < F.d0) pave(-3.5, 3.5, joint && !dirt ? seam : paveCol);
      if (d >= F.d0 && d <= F.d1) pave(F.x0, F.x0 + F.w, mix(dirt ? K.base.earth[3] : road[3], k));
    }
    // the town's ground under the weather: snow lying, or wet and darker
    if (snowK || wet) for (let y = y0g; y < y1g; y++) { c.fillStyle = snowK ? 'rgba(223,228,232,' + (0.55 * snowK).toFixed(2) + ')' : 'rgba(30,34,42,0.14)'; c.fillRect(0, y, W, 1); }
    // A thing's shadow on the ground, swept away from the sun by its height from its shaded side; drawn
    // on the ground before anything stands on it, a screen row at a time, fainter with the haze.
    function shadowOn(x0, x1, d0, dep, hM, alpha) {
      if (!SUN) return;
      const sx = hM * SUN.x, sd = hM * SUN.d, xe = sx > 0 ? x1 : x0;
      for (let y = Math.floor(yOf(d0 + dep + sd)); y <= Math.ceil(yOf(d0)); y++) {
        const d = cam.dOfY(y), t0 = Math.max(0, (d - d0 - dep) / sd), t1 = Math.min(1, (d - d0) / sd);
        if (t1 <= t0) continue;
        const a = proj(xe + t0 * sx, d).X, b = proj(xe + t1 * sx, d).X, l = Math.min(a, b), r = Math.max(a, b);
        c.fillStyle = 'rgba(26,22,38,' + (alpha * SUN.k * Math.max(0, 1 - hazeOf(d) * 1.3)).toFixed(3) + ')';
        c.fillRect(Math.round(l), y, Math.max(1, Math.round(r - l)), 1);
      }
    }

    // Everything raised, far to near: { d, draw(ctx) } at the world's px.
    const items = [];
    const put = (sp, x, d, hM) => items.push({ d, draw: g => { const p = proj(x, d), s = p.s; g.drawImage(sp.cv, Math.round(p.X + sp.ox * s), Math.round(p.Y - (hM || 0) * PX * s + sp.oy * s), Math.round(sp.cv.width * s), Math.round(sp.cv.height * s)); } });
    const visible = (x0, x1, d) => { const a = proj(x0, d).X, b = proj(x1, d).X; return b > -80 && a < W + 80; };
    // (a depth going back as this camera draws it, against its scale at d — 1 on the climbing camera; the
    // one-screen view's perspective draws it ever shorter the further it is: a building's roof or top by it.
    // And the room over a thing at d, h m up, under the far wall's top: px at its own scale.)
    const kd = (d, dep) => { if (!(dep > 0)) return 1; const a = proj(0, d), b = proj(0, d + dep); return Math.min(1, Math.max(0.05, (a.Y - b.Y) / (dep * PD * a.s))); };
    const wallTopY = (q => q.Y - (S.WHm + 1) * PX * q.s)(proj(0, DMAX - 1));
    const roomAt = (d, h) => { const q = proj(0, d); return (q.Y - wallTopY) / q.s - (h || 0) * PX; };
    // The hill: a mound of rock and turf, its top TERRACE m up — its bank to the front with the stair cut in
    // it, its flanks sloping down to the avenues, the sun's side lit and the other in shade, its shadow on the
    // ground. Painted a pixel at a time, back to front; one picture drawn at its back's depth, so its brow
    // hides the far wall's foot and all in front of it stands before it.
    const Hh = S.hill;
    if (nearOnly === Infinity) shadowOn(Hh.x0, Hh.x1, Hh.d0, Hh.d1 - Hh.d0, TERRACE * 0.7, 0.3);
    yield; T.treeSeason(trees);
    const hillIt = nearOnly === Infinity ? yield* hillBody() : null;
    T.treeSeason(trees);
    if (hillIt) items.push(hillIt);
    function* hillBody() {
      const BK = T.BANK, FL = T.FLANK, cxm = (Hh.x0 + Hh.x1) / 2, PW = 24, lit = SUN ? (SUN.x < 0 ? 1 : -1) : 0;   // (the precinct's half width; the flank toward the sun, 1 the right)
      // its ramps: 0 stone, 1 turf, 2 earth, 3 timber
      const RAMPS = [ramp(C.fam, 'stone'), LD.cover === 'sand' ? K.base.sand : LD.cover === 'scrub' ? T.X.olive : K.base.grass, ramp(C.fam, 'earth'), K.base.timber];
      // (noise from a table: along a line, over the ground smooth, and a cell's own grain — the flanks' feet
      // wander, the turf in patches)
      const N = noiseTable(), nz = (i, j) => N[(i & 255) | ((j & 255) << 8)];
      const sm = (t, k) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return nz(i, k) * (1 - u) + nz(i + 1, k) * u; };
      const sm2 = (u, v, k) => {
        const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, a = fu * fu * (3 - 2 * fu), b = fv * fv * (3 - 2 * fv), I = i + k * 41, J = j + k * 73;
        return (nz(I, J) * (1 - a) + nz(I + 1, J) * a) * (1 - b) + (nz(I, J + 1) * (1 - a) + nz(I + 1, J + 1) * a) * b;
      };
      const e0 = d => Hh.x0 + sm(d / 4, 3) * 1.2, e1 = d => Hh.x1 - sm(d / 4, 7) * 1.2;
      const pa = proj(Hh.x0, Hh.d0), pb = proj(Hh.x1, Hh.d0), pc = proj(Hh.x0, Hh.d1), pd = proj(Hh.x1, Hh.d1);
      const bx0 = Math.max(0, Math.floor(Math.min(pa.X, pc.X)) - 2), bx1 = Math.min(W, Math.ceil(Math.max(pb.X, pd.X)) + 2);
      const by0 = Math.floor(pc.Y - TERRACE * PX * pc.s) - 2, by1 = Math.ceil(pa.Y) + 3, bw = bx1 - bx0, bh = by1 - by0;
      if (bw <= 0 || bh <= 0) return null;
      const cvH = document.createElement('canvas'); cvH.width = bw; cvH.height = bh;
      const gH = cvH.getContext('2d'), img = gH.createImageData(bw, bh), px = new Uint32Array(img.data.buffer);
      // (the colours at a haze, the top's and the slopes' — the snow lies thicker on the top — as pixels)
      const tabs = [], SNOW = [238, 243, 246];
      const tabOf = q => tabs[q] || (tabs[q] = [0.6, 0.4].map(sn => RAMPS.map(rp => rp.map(col => {
        const v = T.rgbOf(mix(col, q / 24)).slice(), a = sn * snowK;
        for (let j = 0; j < 3; j++) { if (a) v[j] += (SNOW[j] - v[j]) * a; if (wet) v[j] *= 0.88; }
        return (255 << 24 | Math.round(v[2]) << 16 | Math.round(v[1]) << 8 | Math.round(v[0])) >>> 0;
      }))));
      // a point's colour: face 0 the top, 1 the bank, 2 the left flank, 3 the right; db (m) from the brow
      const shade = (tab, x, d, h, face, db) => {
        let r = 0, i = 0;
        const ax = Math.abs(x - cxm);
        if (face === 0) {
          if (!dirt && ax < PW) {                                  // the precinct, paved; its kerb
            const row = Math.floor(d / 1.2), u = (x + (row % 2 ? 0.8 : 0)) / 1.6, cu = Math.floor(u);
            i = ax > PW - 0.4 || db < 0.4 ? 4 : d / 1.2 - row < 0.14 || u - cu < 0.1 ? 2 : nz(cu, row + 101) < 0.07 ? 4 : 3;
          } else if (dirt && ax < 1.6 && d < Hh.d0 + 14) {         // the path to the sanctuary's gate
            r = 2; i = nz(Math.floor(x * 3), Math.floor(d * 3) + 37) < 0.2 ? 2 : 3;
          } else {                                                 // turf in patches, its grain, the odd stone
            const n = nz(Math.floor(x * 2), Math.floor(d * 2) + 59);
            if (n < 0.012) i = 3;
            else { r = 1; i = db < 0.4 ? 4 : sm2(x / 6, d / 4, 5) < 0.4 ? 2 : 3; if (n > 0.94) i += n > 0.97 ? 1 : -1; }
          }
          if (d > Hh.d1 - 0.25) i = 1;                             // (its back edge, dropping away)
        } else if (face === 1 && ax < 2.6) {                       // the stair: treads and risers, its cheeks
          const t = (d - Hh.d0) / BK * 14, fr = t - Math.floor(t), cheek = ax > 2.1;
          if (dirt) { r = cheek || fr < 0.35 ? 3 : 2; i = cheek ? 1 : fr < 0.35 ? 2 : 3; }
          else i = cheek ? (fr < 0.3 ? 4 : 2) : fr < 0.4 ? 1 : 3;
        } else {                                                   // the slopes: rock in its beds, turf in it
          const bed = (h * 1.3 + sm(x / 6 + d / 9, 11) * 1.2) % 1 < 0.16, n = nz(Math.floor(x * 1.5), Math.floor(h * 3) + 83);
          if (!bed && sm2(x / 4, h * 1.2 + d / 3, 9) < (dirt ? 0.55 : 0.38)) { r = 1; i = n > 0.9 ? 3 : 2; }
          else { r = dirt ? 2 : 0; i = bed ? 1 : sm2(x / 2, h * 2 + d / 2, 13) < 0.55 ? 2 : 3; }
          if (face > 1) i += SUN ? (face === 3 ? lit : -lit) : -1;   // (the sun's flank lit, the other in shade)
          if (h < 0.35) i -= 1;                                    // (its foot)
        }
        const rp = tab[face === 0 ? 0 : 1][r];
        return rp[Math.max(0, Math.min(rp.length - 1, i))];
      };
      // its rows back to front, a pixel apart on the screen (the bank's climb the steepest), each two deep
      for (let d = Hh.d1, rows = 0; d >= Hh.d0 - 1e-6;) {
        if (++rows % 24 === 0) yield;
        const p = proj(0, d), q = proj(0, d + 0.1), s = p.s, tab = tabOf(Math.round(hazeOf(d) * 24)), a0 = e0(d), a1 = e1(d);
        const Xa = Math.max(bx0, Math.ceil(proj(Hh.x0, d).X)), Xb = Math.min(bx1 - 1, Math.floor(proj(Hh.x1, d).X));
        const b = (d - Hh.d0) / BK, k = PX * s;
        for (let X = Xa; X <= Xb; X++) {
          const x = (X + 0.5 - W / 2) / k, l = (x - a0) / FL, r = (a1 - x) / FL, m = Math.min(1, b, l, r);
          if (m <= 0) continue;
          const face = m >= 1 ? 0 : m === b ? 1 : m === l ? 2 : 3, db = face ? 0 : Math.min(d - Hh.d0 - BK, x - a0 - FL, a1 - FL - x);
          const col = shade(tab, x, d, TERRACE * m, face, db), y = Math.round(p.Y - TERRACE * m * k) - by0;
          if (y >= 0 && y < bh) px[y * bw + X - bx0] = col;
          if (y + 1 >= 0 && y + 1 < bh) px[(y + 1) * bw + X - bx0] = col;
        }
        d -= Math.min(0.25, 0.95 / ((p.Y - q.Y) / 0.1 + (d < Hh.d0 + BK ? TERRACE * PX * s / BK : 0)));
      }
      gH.putImageData(img, 0, 0);
      return { d: Hh.d1, draw: g => g.drawImage(cvH, bx0, by0) };
    }
    // (a building on fire: its flames' frames drawn over it in turn, 8 a second — at its own depth, so the
    // men before it stay before it)
    const burning = [], sprites = new Map(), FLAMES = 6;
    const putLot = (sp, L) => items.push({ d: L.d, draw: g => {
      const p = proj(L.x, L.d), s = p.s, X = Math.round(p.X + sp.ox * s), Y = Math.round(p.Y + sp.oy * s), w = Math.round(sp.cv.width * s), h = Math.round(sp.cv.height * s);
      g.drawImage(sp.cv, X, Y, w, h);
      const B = L.fire;
      if (B && B.frames) g.drawImage(B.frames[Math.floor(performance.now() / 125 + L.r * 7) % B.frames.length].cv, X, Y, w, h);
    } });
    for (const L of S.lots) {
      if (L.d > nearOnly || !visible(L.x, L.x + L.w, L.d) || !ST.BLD[L.type]) continue;
      yield; T.treeSeason(trees);
      const k = kd(L.d, L.dep), Lb = k < 0.99 ? Object.assign({}, L, { dep: L.dep * k }) : L;
      let sp = ST.BLD[L.type](Lb, C, fz(L.d));
      // (a building by the far wall no taller on the screen than the wall's top — else, drawn without perspective,
      // it would show over it as if beyond it: a low house in its place, else a garden)
      const room = roomAt(L.d, 0);
      if (L.d > DMAX - 40 && ST.paintedTop(sp) > room) for (const t of ['house', 'garden']) { sp = ST.BLD[t](Lb, C, fz(L.d)); if (ST.paintedTop(sp) <= room) break; }
      sprites.set(L, sp);
      if (sp.geo && sp.geo.kind === 'flat') L.roofH = -sp.geo.eave / PX;   // (a flat roof: its height, for the men on it)
      shadowOn(L.x, L.x + L.w, L.d, L.dep, sp.geo ? -sp.geo.eave / PX + 1.5 : 4, 0.32);
      if (snowK) A.snowRoof(sp, snowK);
      const hot = stage !== 'before' && L.d < 64 && Math.abs(L.x + L.w / 2) < 64;
      const level = !hot ? 0 : stage === 'storm' ? (L.r < 0.12 ? 1 : 0) : L.r < 0.1 ? 2 : L.r < 0.3 ? 1 : 0;
      if (level) { const at = A.burn(sp, level, L.r * 977); if (at) burning.push(L.fire = { L, at, level, frames: A.burnFrames(sp, at, FLAMES) }); }
      putLot(sp, L);
    }
    yield; T.treeSeason(trees);
    if (nearOnly === Infinity) ST.forumProps(S, fz((F.d0 + F.d1) / 2)).forEach(pp => put(pp.sp, pp.x, pp.d));
    yield; T.treeSeason(trees);
    if (nearOnly === Infinity) ST.hillPieces(S, fz, { kd, roomAt }).forEach(pp => put(pp.sp, pp.x, pp.d, pp.h));
    if (S.theatre && nearOnly === Infinity) { const th = S.theatre, k = kd(th.d0, th.d1 - th.d0); put(ST.theatreSprite(S, Object.assign({}, th, { d1: th.d0 + (th.d1 - th.d0) * k }), fz(th.d0)), th.x0, th.d0); }
    yield; T.treeSeason(trees);
    // the town's far wall at its back, its towers, hazed (painted once: one tower's painting for all of them)
    const tp = A.towerPiece(S, flag);
    if (snowK) A.snowRoof(tp, snowK);
    const farW = (p => A.wallPiece(S, Math.ceil(W / p.s) + 200))(proj(0, DMAX - 1));
    if (nearOnly === Infinity) items.push({ d: DMAX - 1, draw: g => {
      const p = proj(0, DMAX - 1), k = hazeOf(DMAX), s0 = p.s, wPx = Math.ceil(W / s0) + 200;
      g.drawImage(farW.cv, Math.round(-100 * s0 + (W / 2 - wPx * s0 / 2) + farW.ox * s0), Math.round(p.Y + farW.oy * s0), Math.round(farW.cv.width * s0), Math.round(farW.cv.height * s0));
      for (let x = -420; x <= 420; x += 37) { const q = proj(x - S.TWm / 2, DMAX - 1.5); if (q.X < -200 || q.X > W + 100) continue; g.drawImage(tp.cv, Math.round(q.X + tp.ox * q.s), Math.round(q.Y + tp.oy * q.s), Math.round(tp.cv.width * q.s), Math.round(tp.cv.height * q.s)); }
      g.fillStyle = 'rgba(183,189,184,' + (k * 0.85).toFixed(2) + ')';
      g.fillRect(0, Math.round(p.Y - (S.THm + 4) * PX * s0), W, Math.round((S.THm + 4) * PX * s0));
    } });
    // the wall facing you, battered or breached, and its gate (open once the storm is in the streets)
    const inside = stage === 'streets' || stage === 'forum';
    yield; T.treeSeason(trees);
    const wl = A.wallPiece(S, W + 80);
    yield; T.treeSeason(trees);
    A.damageWall(wl, S, o.breach || 0, breached ? Wk.breachX * PX + W / 2 + 40 : null, seed);
    yield; T.treeSeason(trees);
    // (the gate as it stands now: cam.gateOpen, set by the storm — both kept)
    const gates = { shut: A.gatePiece(S, false), open: A.gatePiece(S, true) };
    items.push({ d: 0, draw: g => { const p = proj(0, 0); g.drawImage(wl.cv, Math.round(-40 + wl.ox), Math.round(p.Y + wl.oy)); const gp = gates[cam.gateOpen == null ? (inside || Wk.gateBroken ? 'open' : 'shut') : cam.gateOpen ? 'open' : 'shut'], q = proj(-S.GWm / 2, 0); g.drawImage(gp.cv, Math.round(q.X + gp.ox), Math.round(q.Y + gp.oy)); } });
    if (breached) {   // its rubble: a slope out of the gap down to the field, just before the wall (the men on it after it)
      const rb = A.breachRubble(S, near), toe = proj(Wk.breachX - rb.wM / 2, D(-A.RUBBLE.len));
      items.push({ d: -0.3, draw: g => g.drawImage(rb.cv, Math.round(toe.X + rb.ox), Math.round(toe.Y + rb.oy)) });
    }
    if (Wk.fire && !o.movable) put(A.gateFire(S, stage !== 'before'), -S.GWm / 2 - 0.7, -0.6);   // (movable: the storm lights it)
    S.towers.forEach(t => {
      // its shadow across the wall's face, on the side away from the sun (it stands out by 1.2 m)
      if (SUN) items.push({ d: -1.1, draw: g => {
        const wM = Math.min(3.5, 1.2 / SUN.d * Math.abs(SUN.x)), x = SUN.x > 0 ? t + S.TWm / 2 : t - S.TWm / 2 - wM;
        const p = proj(x, 0), top = Math.round(p.Y - S.WHm * PX);
        g.fillStyle = 'rgba(26,22,38,' + (0.26 * SUN.k).toFixed(3) + ')'; g.fillRect(Math.round(p.X), top, Math.round(wM * PX), Math.round(p.Y) - top);
      } });
      put(tp, t - S.TWm / 2, -1.2);
    });
    yield; T.treeSeason(trees);
    // the ditch and its causeways (at each way in), baked into the ground below the wall's foot
    {
      const ya = Math.round(proj(0, -1.6).Y), yb = Math.round(proj(0, -5).Y), E = K.base.earth, Wt = K.base.water, st = A.wallMat(C);
      const yw = Math.floor(yOf(0)) - 2;
      c.fillStyle = E[1]; c.fillRect(0, yw, W, ya - yw);                     // the berm, from the wall's foot
      c.fillStyle = E[0]; c.fillRect(0, ya, W, 3);
      c.fillStyle = E[2]; c.fillRect(0, ya + 3, W, 7);
      for (let x = 0; x < W; x += 3) { const n = h2(x, 11); if (n < 0.3) { c.fillStyle = n < 0.1 ? st[3] : E[3]; c.fillRect(x, ya + 4 + Math.floor(h2(x, 13) * 5), n < 0.1 ? 3 : 2, 1); } }
      c.fillStyle = Wt[1]; c.fillRect(0, ya + 10, W, 9);
      c.fillStyle = mix(st[1], 0.35); c.fillRect(0, ya + 10, W, 2);
      for (let x = 0; x < W; x += 7) if (h2(x, 17) < 0.5) { c.fillStyle = h2(x, 19) < 0.3 ? Wt[3] : Wt[2]; c.fillRect(x + Math.floor(h2(x, 21) * 4), ya + 13 + Math.floor(h2(x, 23) * 5), 3 + Math.floor(h2(x, 25) * 5), 1); }
      c.fillStyle = E[0]; c.fillRect(0, ya + 19, W, 1);
      c.fillStyle = E[1]; c.fillRect(0, ya + 20, W, yb - ya - 20);
      c.fillStyle = E[3]; c.fillRect(0, yb, W, 2);
      const tuft = LD.cover === 'sand' ? ['#a4844e', '#bc9c62'] : LD.cover === 'scrub' ? ['#726636', '#8e7e44'] : ['#3a5f22', '#4c7a2c'];
      for (let x = 0; x < W; x += 2) if (h2(x, 27) < 0.45) { c.fillStyle = tuft[h2(x, 29) < 0.5 ? 0 : 1]; c.fillRect(x, yb - 1 - Math.floor(h2(x, 31) * 3), 1, 2 + Math.floor(h2(x, 31) * 3)); }
      wayXs.forEach(x => { const p = proj(x, 0); for (let y = ya - 2; y < yb + 2; y += 4) { c.fillStyle = K.base.thatch[1 + ((y >> 2) % 2)]; c.fillRect(p.X - 3.5 * PX, y, 7 * PX, 4); c.fillStyle = K.base.timber[1]; c.fillRect(p.X - 3.5 * PX, y + 3, 7 * PX, 1); } });
    }
    // the field before the wall: a battle's field as the game paints it (900 high, its horizon at 0.29),
    // of which the approach is the near rows; its set pieces kept to the edges, clear of the army
    const fieldTop = Math.round(proj(0, -5).Y);
    let fore = null;
    {
      const gp = II.sceneArt && II.sceneArt.groundSteps, ea = K.base.earth;
      if (gp) {
        const GH = 900, GHZ = Math.round(GH * 0.29), fh = H - fieldTop;
        const look = II.weather && II.weather.groundLook ? II.weather.groundLook(atmo.weather, atmo.weather).look : null;
        // (the army's band kept clear of set pieces the same for both cameras — the climbing one's field is
        // 392 px, the one-screen view's a third of the screen less 40 — so one painting serves both)
        // (and painted only that far up, and a little: battle-scene-ground.js rowFrom)
        const keep = Math.max(400 + SKIRT, fh), go = { width: W, height: GH, horizonY: GHZ, fieldTop: GHZ, fieldBottom: GH, rowFrom: GH - keep - 8, seed: (nearOnly === Infinity ? seed : 7) * 13 + 5, season: atmo.season, viewScale: 1, form: 'meadow',
          cover: LD.cover, snow: snowK, look, keepOut: [{ x0: 150, y0: GH - keep, x1: W - 150, y1: GH }], hazeColor: arid ? '#eadcb8' : '#dcdccb' };
        const key = JSON.stringify(go);
        let F0 = _fields.get(key);
        if (!F0) {
          yield;
          const r = yield* gp(go); T.treeSeason(trees);
          const g0 = r.ground, f0 = r.fore, cv0 = document.createElement('canvas'), fc = document.createElement('canvas');
          cv0.width = g0.w; cv0.height = g0.h; cv0.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(g0.px.buffer), g0.w, g0.h), 0, 0);
          fc.width = f0.w; fc.height = f0.h; fc.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(f0.px.buffer), f0.w, f0.h), 0, 0);
          F0 = { cv0, y0: g0.y0, fc, fx: f0.x0, fh: f0.h };
          if (_fields.size >= 2) _fields.delete(_fields.keys().next().value);
          _fields.set(key, F0);
        }
        yield; T.treeSeason(trees);
        c.drawImage(F0.cv0, 0, GH - F0.y0 - fh, W, fh, 0, fieldTop, W, fh);
        fore = { cv: F0.fc, x: F0.fx, y: H - F0.fh };
      } else {
        const gr = K.base.grass;
        c.fillStyle = gr[2]; c.fillRect(0, fieldTop, W, H - fieldTop);
      }
      // the tracks worn to each way in: trampled earth (or sand), a ragged edge, the ram's wheel ruts
      const tr = LD.cover === 'sand' ? ['#7e6a44', '#9a8458', '#b49e6e', '#cab486'] : ea;
      const path = (xm, w0, w1, ruts) => {
        const cx = Math.round(proj(xm, 0).X);
        for (let y = fieldTop; y < H; y++) {
          const t = (y - fieldTop) / (H - fieldTop), half = (w0 + (w1 - w0) * t) * PX / 2;
          const l = Math.round(cx - half * (0.88 + 0.07 * Math.sin(y / 37 + xm) + 0.05 * Math.sin(y / 13 + xm * 3))), r = Math.round(cx + half * (0.88 + 0.07 * Math.sin(y / 41 + xm * 2) + 0.05 * Math.sin(y / 11 + xm)));
          c.fillStyle = tr[2]; c.fillRect(l, y, r - l, 1);
          c.fillStyle = tr[1]; c.fillRect(l, y, 1, 1); c.fillRect(r - 1, y, 1, 1);
          if (h2(l, y) < 0.4) { c.fillStyle = tr[2]; c.fillRect(l - 1, y, 1, 1); }
          if (ruts) [-1.2, 1.2].forEach(o2 => { const rx = Math.round(cx + o2 * PX); c.fillStyle = tr[1]; c.fillRect(rx, y, 2, 1); c.fillStyle = tr[3]; c.fillRect(rx + 2, y, 1, 1); });
          for (let x = l + 2; x < r - 2; x += 5) if (h2(x, y) < 0.012) { c.fillStyle = tr[3]; c.fillRect(x, y, 2, 1); c.fillStyle = tr[0]; c.fillRect(x, y + 1, 2, 1); }
        }
      };
      yield;
      path(0, 6, 9, Wk.ram != null);
      yield; T.treeSeason(trees);
      Wk.ways.slice(1).concat(Wk.ladders, breached ? [Wk.breachX] : []).forEach(x => path(x, 3.5, 5, false));
    }
    // the works: standing back before the storm, at the wall in it; each one's shadow on the field
    const putW = (sp, x, d, wM, depM, hM) => { shadowOn(x, x + wM, d, depM, hM, 0.3); put(sp, x, d); };
    const atWall = stage !== 'before';
    // (o.movable: the ram, the towers, the ladders, the gate's fire and the battery are the storm's to draw
    // — not baked here; the battery's shadows are)
    if (!o.movable && Wk.ram != null && stage !== 'streets' && stage !== 'forum') putW(A.ram(atWall), -2, atWall ? -2.2 : D(-16), 4, 2.6, 3.4);
    if (!o.movable) Wk.towers.forEach(x => putW(A.towerWork(S, atWall), x - 3, atWall ? -2.4 : D(-22), 6, 5, S.WHm + 3));
    Wk.ramps.forEach(x => {   // (drawn just before the wall's foot: the men on it after it)
      const rp = A.earthRamp(S, 8, 1), foot = proj(x - 4, D(-10));
      shadowOn(x - 4, x + 4, D(-10), 10, S.WHm - 1, 0.3);
      items.push({ d: -0.25, draw: g => g.drawImage(rp.cv, Math.round(foot.X + rp.ox), Math.round(foot.Y + rp.oy)) });
    });
    Wk.mines.forEach(x => putW(A.mine(), x - 2.5, D(-26), 5, 2, 2.4));
    if (!o.movable) Wk.ladders.forEach((x, i) => { if (atWall) put(A.ladder(S, false), x - 1, -1.5); else if (i % 2 === 0) put(A.ladder(S, true), x - 6, D(-11)); });
    Wk.archers.forEach(({ x, mantlets: n }) => { for (let k = 0; k < n; k++) putW(A.mantlet(), x + (k - (n - 1) / 2) * 3.6 - 1.6, D(atWall ? -21 : -19), 3.2, 0.4, 2.3); });
    const putE = o.movable ? (sp, x, d, wM, depM, hM) => shadowOn(x, x + wM, d, depM, hM, 0.3) : putW;
    Wk.catapults.forEach((x, i) => putE(A.catapult(!atWall || i % 2 === 0), x, D(-46), 4.6, 2, 3));
    Wk.ballistae.forEach((x, i) => putE(A.ballista(!atWall || i === 1), x - 2, D(-31), 3.6, 1.2, 1.8));
    if (stage === 'streets') put(sprite(9 * PX, 50, g => { cart(g, 4, 0, x => x); for (let i = 0; i < 6; i++) g.r(54 + i * 9, -14 - (i % 2) * 6, 10, 14, K.base.timber[1 + (i % 3)]); }), -4.5, F.d0 - 0.5);   // the garrison's barricade
    items.sort((a, b) => b.d - a.d);

    // after the pieces and the men: the fire's light on what is round it, wavering; the smoke (its sunlit
    // side toward the sun) rising; chimney smoke before the storm
    const litLeft = SUN ? SUN.x > 0 : null;
    const post = g => {
      const t = performance.now() / 1000;
      burning.forEach(B => {
        const p = proj(B.L.x, B.L.d), x = p.X + B.at.x * p.s, y = p.Y + (B.at.y + 14) * p.s;
        const r0 = (44 + 20 * B.level) * p.s * (1 + 0.06 * Math.sin(t * 9 + B.L.r * 40) + 0.04 * Math.sin(t * 23 + B.L.r * 90));
        for (let k = 0; k < 3; k++) {
          const rr = r0 * (1 - k * 0.3);
          g.fillStyle = 'rgba(255,150,60,0.055)';
          for (let j = -rr; j <= rr; j += 2) { const ww = Math.round(Math.sqrt(Math.max(0, rr * rr - j * j))); g.fillRect(Math.round(x - ww), Math.round(y + j), 2 * ww, 2); }
        }
      });
      burning.forEach(B => { const p = proj(B.L.x, B.L.d); A.smoke(g, p.X + B.at.x * p.s, p.Y + B.at.y * p.s, B.level === 2 ? 0 : 1, B.level === 1, p.s, litLeft, t + B.L.r * 20); });
      if (stage === 'before') S.lots.forEach(L => { if (L.r > 0.9 && L.type === 'house') { const p = proj(L.x + L.w * 0.7, L.d); A.smoke(g, p.X, p.Y - 7 * PX * p.s, 0, false, p.s, litLeft, t + L.r * 20); } });
    };

    // the climbing camera's frames: the wall (the field and the wall's foot), the streets, the forum (its
    // front half, where the lines meet), the top
    // (the wall frame: the field to its foot; on a short window the wall near the top, the rear below)
    // (wallFrame: with a deck so high over the field's foot, the deployment's foot just above it)
    const wallFrame = deck => cam.clampY(Math.min(WORLD_H - SKIRT + deck - Hs, WALL_B - 170));
    const frames = climb ? { wall: wallFrame(0), streets: cam.clampY(WALL_B - (F.d0 + 26) * PD), forum: cam.clampY(WALL_B - (F.d0 + 69) * PD), top: 0 } : { wall: 0 };
    // a house set alight in the fight (level 1: burning, 2: burnt out, gutted) — painted into its own
    // sprite, its flames in frames over it, its light and smoke from then on
    const ignite = (L, level) => {
      const sp = sprites.get(L), at = sp && A.burn(sp, level, L.r * 977);
      if (!at) return;
      if (cam.painted) cam.painted(sp.cv);
      const B = burning.find(b => b.L === L), frames = A.burnFrames(sp, at, FLAMES);
      if (B) Object.assign(B, { at, level, frames }); else burning.push(L.fire = { L, at, level, frames });
    };
    return Object.assign(cam, { S, works: Wk, ground: cv, items, post, fore, frames, wallFrame, horizonY: hz, fieldTop, sun: SUN, snow: snowK, wall: wl, near, ignite,
      at: (x, d, hM) => { const p = proj(x, d); return { X: p.X, Y: p.Y - (hM || 0) * PX * p.s, s: p.s }; } });
  }

  /** Draw a baked camera onto ctx with its window's top at y (the climbing camera's; 0 for one screen).
   *  figures(ctx, dHi, dLo): the battle's men standing between depth dHi (behind) and dLo, called
   *  between the pieces, far to near; none given, the scene alone. layer: a stand-in for ctx that draws the pieces and the men
   *  in one go (battle-rts-2d-quads.js context), or none; then(ctx): drawn last, over it all. */
  function draw(ctx, cam, y, figures, layer, then) {
    const top = Math.round(y || 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(0, -top);
    ctx.drawImage(cam.ground, 0, top, cam.W, cam.screenH, 0, top, cam.W, cam.screenH);
    const g = layer && layer.open() ? layer : ctx;
    let dPrev = Infinity;
    cam.items.forEach(it => { if (figures && it.d < dPrev) { figures(g, dPrev, it.d); dPrev = it.d; } it.draw(g); });
    if (figures) figures(g, dPrev, -Infinity);
    if (cam.post) cam.post(g);
    if (cam.fore) g.drawImage(cam.fore.cv, cam.fore.x, cam.fore.y);
    if (then) then(g);
    if (g !== ctx) g.close();
    ctx.restore();
  }

  window.II = window.II || {};
  // A camera begun: its sky there at once, the rest made a step at a time — step() one of them, finish() all that is left.
  // (the town's trees painted in its season while it is built, and only then: the kit's other painters keep summer)
  function begin(o, kind) {
    const it = steps(o, kind), next = () => { try { return it.next(); } finally { T.treeSeason(null); } };
    const job = { cam: next().value, done: false,
      step() { if (!job.done) job.done = !!next().done; return job.done; },
      finish() { while (!job.step()); return job.cam; } };
    return job;
  }
  const build = (o, kind) => begin(o, kind).finish();

  II.siegeScene = Object.assign(II.siegeScene || {}, { townOf, landOf, worksLayout, build, begin, draw, oneHorizon, PX, PD });
})();

;
// js/siege-sim.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-sim.js — the storm's fight, the model (docs/features/Implemented/siege-v2.md §8, §14c–f). No drawing: every
// man is a figure with a place — the field, marching, at a way's foot, on a ladder, on the wall-walk,
// coming down, inside, in the streets, in the forum, dead, fled — and the model moves him between them.
//   The ways in: ladders (one man up at a time each; the defenders at the top push him off), a siege
//   tower (it rolls to the wall, drops its bridge: men cross three at a time), a ramp (a wide way up),
//   a mine (fired as the storm starts: the wall falls, a breach), the breach (its rubble, six abreast), the
//   gate (the ram's blows, fire, axes; open, its guard fights in the gateway). The wall-walk is a narrow
//   press, two files; a front whose walk is cleared is taken and its men come down inside.
//   Inside, every man on the move has a place in the streets (m.p): the ring road behind the wall, the
//   main street and the avenues to the forum. He walks them by lanes and can't pass a man of the other
//   side — they meet, and fight, where they meet — keeping his place in his own side's column. Each way's
//   street has a post of the garrison where it opens on the forum, fed from the forum: the storm forms up
//   below it, then presses it; broken, the storm gathers at the mouth and goes into the forum, its two
//   lines meeting; held some 20 s with no defender in it, the town is taken.
//   Shooting: the walls' archers (their fire as the siege's works have left it) at the men in the open;
//   yours at the men on the walls behind the parapet; the ballistae sweep the walk, the catapults the
//   towers' tops. The garrison's reserve reinforces a threatened front from the forum; a front lost, its
//   men fall back to their street's post.
//   The end: the forum held, or the garrison's nerve broken — taken; your army's nerve broken, every
//   assault spent, pulled out, or the day gone — repulsed.
// The numbers (TUNE) are a start; 5e measures the storm against §8b's targets and fits them.
// Its shooting in siege-sim-shoot.js. Load order: before it, siege-battle-view.js and siege-battle.js. Public
// surface: II.siegeSim.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const TUNE = {
    speed: 1.6, horse: 4.2, beast: 2.2,         // m/s on foot, riding, a beast's (an elephant's)
    melee: 0.39,                                // kills a second a fighting file, even odds
    shoot: 0.022,                               // kills a second an archer, at men in the open
    cover: { walk: 0.08, mantlet: 0.5, tower: 0.15 },
    ladder: { every: 1.5, climb: 3, onIt: 3, top: 0.29, h: 7.5, tall: 2.5 },   // (climb and top a wall of h m's — walls 2; a wall's own × its height / h, top's ^ tall)
    tower: { travel: 14, every: 0.3, top: 0.03, abreast: 2 },     // (it rolls from the order, its party behind it; its wall taken, so many cross at a time)
    ramp: { every: 0.4, top: 0.12, abreast: 4 },
    spill: { keep: 12, every: 2 },              // a slow way's queue longer than this, a way through open and clear in reach: the rest go to it (checked so often, s)
    breach: { files: 6, adv: 1.2 },
    gate: { ram: { blows: 8, every: 3, crew: 4 }, axes: { blows: 20, every: 3, crew: 6 }, fire: { burn: 22, crew: 2 }, files: 4, adv: 1.1 },
    walk: { files: 2, adv: 1, zone: 26 },
    forum: { files: 30, adv: 1, push: 1.6, rate: 0.55, resolve: 0.46 },   // … the line between them gives way to the side losing it (up to m/s); the open fight's toll (× melee); the garrison fighting for its forum (its nerve's effect no lower)
    charge: { min: 25, most: 40, melee: 12, back: 6, cool: 16, shock: 0.35, beast: 0.8, share: 0.4 },   // the garrison's horse at the storm's line (once so many are in it; so many of them, its beasts first): at it, back, again (s); the men a rider, a beast, throws down hitting it — no more than this share of the line
    sally: { every: 8, ratio: 0.8, most: 30, hold: 12 }, // s between the garrison's sallies at a broken street's mouth; only against fewer than this share of the forum's men; the most it sends; s the storm there stands to meet it
    street: { files: 4, main: 5, adv: 1.2, near: 45, share: 0.06, post: [4, 14], form: 12, formWait: 10 },   // a street's files (the main street's); a post's edge; the streets used (|x| ≤ near); a post's men (share of the foot, min–max); the storm formed up below it (men, or s)
    lane: { ring: 3, cross: 3, rear: 1.5, row: 1.2, gap: 1.1, form: 2.6, junction: 2.2 },   // the ring road's files; a column's ranks apart; the two sides' fronts where they meet; the storm's short of a post it isn't formed up for; a junction's reach (m)
    march: { row: 0.5 },                        // s between a block's ranks stepping off
    ballista: 0.03, catapult: 0.05,             // kills a second each: the walk swept, the towers' tops (a ballista's sweep is mostly the walls' arrows it silences: wallFire)
    // the walls' own engines (siege-v2.md §9a): walls this high mount a bolt-thrower in the gate's towers and
    // the next (towers); from the order each looses every `every` s — at a siege tower still rolling, else
    // the ram at the gate, else a man coming at its stretch (hit: a work's share struck, kill: a man's) —
    // the ram stands `ram` hits, a tower `tower`; the battery's catapults and ballistae each silence one a
    // second at these rates
    barricade: { gap: 3, blows: 7, every: 2, crew: 3, open: 2, adv: 1.2 },   // across a street, so far short of its first cross street (m); the blows that bring it down, s apart while so many of the storm are at it (× open the faster with none behind it); its post's men behind it fight the better (× adv)
    roof: { share: 0.25, reach: 16, rate: 0.8 },   // a flat-roofed town's men on its roofs, from its reserve (as many as this share of its archers); at the storm's men within reach (m) of their street, × rate of the walls' arrows
    battery: { zone: 26, forum: 0.5, hold: 0.6 },   // aimed at a stretch: its men within zone m; at the forum: stones among the garrison there (× forum), its reserve sent the slower (its wait × 1 + hold)
    fire: { rate: 1 / 50, most: 2, burn: 30 },  // aimed at the forum: a house by a street set alight, a second a catapult; no more alight at once; s its street closed before it burns out
    engines: { lvl: 3, towers: 4, every: 6, hit: 0.25, kill: 0.35, ram: 4, tower: 5, catapult: 1 / 14, ballista: 1 / 20 },
    down: 4,                                    // s down the stairs, a front taken
    // the morale a side's losses (their share) cost it. The storm's by where each man fell: outside the walls (a) or
    // past them (in). Ladders and gates kill at their own pace, whatever the army's size, so a small storm loses a
    // far larger share on the way in: outside, `small` up to `from` men, rising to `a` at `to` men; what it holds
    // of TUNE.heart in step with it (siege-morale.md §8: at one price, a small storm's fate turned on a cliff).
    nerve: { a: 430, in: 250, d: 80, small: 250, from: 100, to: 280 },
    batter: 0.75,                               // the share of the walls' arrows their damage silences, battered right through (siege-morale.md §9)
    gather: { n: 30, wait: 15 },                // at the forum's mouth: so many, or so long, then in together
    hold: 12, limit: 420,                       // s the forum held to take the town; the day's length
    idle: 30,                                   // s every assault spent, the reserve unsent: the storm is over
    reach: 75,                                  // m a ladder party goes along the wall to a way through
    send: { below: 6, detach: 8, keep: 5, every: 2, short: 6 },   // (short: under this a front or street is offered the player's Reinforce: siege-sim-defend.js)
    mineAt: 3,                                  // s into the storm, the mine fired
    luck: 0.27,                                 // the storm's fortune: the spread (of its log) of a factor on the storm's blows (its inverse on the garrison's)
    // the augury and the weather (siege-v2.md §15l): a side's morale lost a second to the weather or an omen's
    // drain, × the field's own (the field wins some back while a side holds, a storm's nerve none: at half, an
    // omen's drain alone moved a storm 30–50 points, at a fifth as much as the strongest other omens); an omen's
    // extra volley, each archer's chance to strike down a man on the walk as the storm is ordered; its free
    // rally, the morale it gives back the first time the storm's nerve falls below `waver`
    sign: { wear: 0.2, volley: 0.1, rally: 15, waver: 45 },
    // the heart a side takes from how the fight stands (siege-morale.md): each line's a: the storm's, d: the
    // garrison's, as [points held while the thing stays true, the surge on the moment, which fades]. fade: a
    // surge's half-life (s); most: a side's surge at most; every: s between looks at the ways; again: s before a
    // way that fails again is called out again; barHolds: s a barricade met must stand to count as holding.
    // odds: ahead on men with men in the streets, all of it at `full` : 1 and this share (`men`) of the storm inside.
    heart: {
      fade: 8, most: 30, every: 0.5, again: 20, barHolds: 6,
      wall: { a: [16, 8], d: [-8, -6] }, gate: { a: [16, 8], d: [-10, -6] }, breach: { a: [50, 8], d: [0, -6] }, mine: { a: [16, 8], d: [-8, -6] }, bridge: { a: [3, 5], d: [0, -3] },
      barDown: { a: [0, 6], d: [0, -3] }, street: { a: [8, 6], d: [-2, -4] }, centre: { a: [12, 10], d: [-15, -8] },
      thrown: { a: [0, -6], d: [6, 8] }, wreck: { a: [0, -6], d: [6, 8] }, barHeld: { a: [-6, -3], d: [4, 5] }, retaken: { a: [0, -6], d: [6, 8] },
      odds: { a: [30, 0], d: [0, 0], full: 1.5, men: 0.12 },
    },
  };
  const ASSAULT = ['gate', 'tower', 'ramp', 'ladders', 'mine', 'breach'];
  // Where the battery aims (order 'battery'): along the walls, at the gate's stretch, the left or the right
  // wall's, or into the forum.
  const AIMS = ['walls', 'gate', 'left', 'right', 'forum'];
  const OVERLAP = 4;
  const RING = 5;                               // m behind the wall: the ring road's middle
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ── The places men stand in blocks ──────────────────────────────────────────
  // (the deployment's and the view's: the men start where the fight puts them)
  // Man i of n in rows of `files` (dx apart, each row centred on x), the first row at d, the rows dd apart.
  function slot(i, n, files, x, d, dx, dd) {
    const f = Math.max(1, Math.min(files, n)), r = Math.floor(i / f), inRow = Math.min(f, n - r * f);
    return { x: x + ((i % f) - (inRow - 1) / 2) * dx, d: d + r * dd };
  }
  // The forum's garrison: its front some way in (FORUM_IN: ground for a storm breaking in), its foot's ranks
  // back from it, its horse behind them; a big garrison's front nearer the mouth (no nearer than 6 m in),
  // one too big for the forum all its ranks closed up alike. A storm's line faces its front. (rows, hRows:
  // its files' deepest, if known; else as many as fill them; at: where the line between them has got to)
  const FORUM_IN = 15;
  const forumFiles = F => Math.max(4, Math.floor((F.w - 4) / 1.2)), horseFiles = F => Math.max(2, Math.floor((F.w - 4) / 2.2)), beastFiles = F => Math.max(2, Math.floor((F.w - 4) / 3.6));
  const beast = f => f.cls === 'elephant';   // a people's beast (its draw class): a horseman's place, a beast's room
  const paceOf = f => (beast(f) ? TUNE.beast : f.type === 'cav' ? TUNE.horse : TUNE.speed);   // m/s, his own
  // (its beasts — a people's elephants — behind its horse, each a beast's room: nBeast, eRows)
  function forumBlocks(F, nFoot, nHorse, rows, hRowsIn, nBeast, eRowsIn, at) {
    const cx = F.x0 + F.w / 2, files = forumFiles(F), hFiles = horseFiles(F), eFiles = beastFiles(F);
    nBeast = nBeast || 0;
    const R = rows || Math.max(1, Math.ceil(nFoot / files)), hRows = hRowsIn || Math.ceil(nHorse / hFiles), eRows = eRowsIn || Math.ceil(nBeast / eFiles);
    // (at their ease the foot's ranks 1.5 m apart, the horse's 2.2, the beasts' 3.4, a gap between the blocks)
    const depth = k => ({ gap: 1.5 * k, hd: 2.2 * k, ed: 3.4 * k,
      foot: nFoot ? (R - 1) * 1.5 * k : 0, horse: nHorse ? ((nFoot ? 2.5 : 0) + (hRows - 1) * 2.2) * k : 0, beasts: nBeast ? ((nFoot || nHorse ? 3 : 0) + (eRows - 1) * 3.4) * k : 0 });
    const ease = depth(1), k = clamp((F.d1 - 2 - (F.d0 + 6)) / Math.max(1, ease.foot + ease.horse + ease.beasts), 0.4, 1), D = depth(k);
    const room = Math.max(F.d0 + 6, F.d1 - 2 - D.foot - D.horse - D.beasts);   // (its front no further back than this, or it won't fit)
    const front = at != null ? clamp(at, F.d0 + 6, room) : Math.min(F.d0 + FORUM_IN, room);
    const hFront = front + D.foot + (nFoot ? 2.5 * k : 0), eFront = front + D.foot + D.horse + (nBeast && (nFoot || nHorse) ? 3 * k : 0);
    return { cx, files, hFiles, eFiles, gap: D.gap, hd: D.hd, ed: D.ed, hFront, eFront, room, front: nFoot || nHorse || nBeast ? front : null,
      foot: i => slot(i, nFoot, files, cx, front, 1.2, D.gap),
      horse: i => slot(i, nHorse, hFiles, cx, hFront, 2.2, D.hd),
      beast: i => slot(i, nBeast, eFiles, cx, eFront, 3.6, D.ed) };
  }
  // ── Blocks in files ─────────────────────────────────────────────────────────
  // A way's queue at its foot, a guard, each side's line in the forum: in files. A man new to one takes the
  // file with fewest in it, nearest the middle (the storm's in the forum those facing theirs first) — the
  // newcomers the furthest forward first (fwd) — and his rank in it by when he came. In order: the front
  // rank first, the longest files' first — so the block goes forward evenly, and a man gone (up a ladder,
  // fallen), the next in his file steps up into his place.
  const QUEUE = { ladders: 3, ramp: 5, tower: 8, gate: 8, breach: 8, mine: 8 };   // files: a way's queue (each ladder's; an open gate's, its gateway's 4)
  const queueFiles = f => (f.key === 'gate' ? (f.open ? 4 : 8) : QUEUE[f.kind] || 8);
  const fileAt = (dx, n, w) => clamp(Math.round(dx / w + (n - 1) / 2), 0, n - 1);   // the file a man stands in, dx from its middle
  const guardFiles = f => (f.kind === 'breach' ? 6 : f.open ? 4 : 5);                 // a breach's guard; the gate's, in its gateway or behind it
  function inFiles(sim, list, n, key, facing, fwd) {
    const mid = (n - 1) / 2, cnt = new Array(n).fill(0);
    list.forEach(f => { if (f.blk === key && f.file < n) cnt[f.file]++; else f.blk = null; });
    (fwd ? list.slice().sort((p, q) => fwd(q) - fwd(p)) : list).forEach(f => {
      if (f.blk === key) return;
      let best = 0, bs = Infinity;
      for (let i = 0; i < n; i++) { const s = cnt[i] * 1000 + (facing && !facing[i] ? 500 : 0) + Math.abs(i - mid); if (s < bs) { bs = s; best = i; } }
      f.blk = key; f.file = best; f.fi = sim.fi++; cnt[best]++;
    });
    const by = {};
    list.forEach(f => { (by[f.file] = by[f.file] || []).push(f); });
    Object.values(by).forEach(l => l.sort((p, q) => p.fi - q.fi).forEach((f, r) => { f.rank = r; }));
    return list.slice().sort((p, q) => p.rank - q.rank || cnt[q.file] - cnt[p.file] || Math.abs(p.file - mid) - Math.abs(q.file - mid));
  }
  // A way's queue (a ladder's): those at its foot and those marching to it, in files; those there, in order.
  // (the gate opening, its queue closes up to its gateway's width)
  function queueOf(sim, f, A, l) {
    const list = A.filter(m => (m.at === 'foot' || m.at === 'march') && m.front === f.key && (l == null || m.ladder === l));
    return inFiles(sim, list, queueFiles(f), 'q:' + f.key + (l == null ? '' : ':' + l) + (f.key === 'gate' && f.open ? ':o' : ''), null, m => m.d).filter(m => m.at === 'foot');
  }
  // A front's guard (the gate's, a breach's), in files, its front rank first.
  const guardOf = (sim, f, D) => inFiles(sim, D.filter(d => d.at === 'guard' && d.front === f.key), guardFiles(f), 'g:' + f.key + (f.key === 'gate' && f.open ? ':o' : ''), null, d => -d.d);

  // o: { works (siege-scene.js worksLayout), S (the plan), breached, wallFire (0..1: what the works left
  //   of the walls' arrows), defMorale (the garrison's start, the siege's pressure off it), stat(f) →
  //   { attack, defence } for a figure, atk: { figs, groups } (siege-battle.js deployAttackers: each man's
  //   rank in his block, row), def: { figs } (deployDefenders: wall men flagged wall, with h; a guard
  //   flagged guard: 'gate' | 'breach'; a street's post's men post: its x) }.
  function create(o) {
    const W = o.works, S = o.S, F = S.F;
    const sim = { t: 0, over: null, phase: 'walls', hold: 0, word: (window.SIEGE_CENTRE_WORDS || {})[S.C.forum] || 'Forum', fronts: {}, a: o.atk.figs, d: o.def.figs, groups: o.atk.groups,
      luck: Math.exp(gauss() * TUNE.luck), aim: 'walls', events: [], shots: [], start: {}, lost: { a: 0, d: 0 }, sendCd: 0, o, F };
    // the augury's omen (the storm's side's, as on the field: an OMENS entry) and the weather it is fought in
    // (a WEATHERS key): the blows each side deals, the arrows, each side's nerve at the start and as the day
    // wears on (§15l)
    const om = o.omen || {}, oS = om.starting || {}, oM = om.mods || {}, oO = om.oneShot || {}, WE = (window.WEATHERS || {})[o.weather] || {}, HZ = window.BATTLE_SIM_HZ || 50;
    // (and each side's general and realm, o.gens: its start, its blows, its nerve's floor, recovery and free rally, a
    // Terrain Expert's halved weather: battle.js _stormSides)
    const gA = (o.gens && o.gens.a) || {}, gD = (o.gens && o.gens.d) || {};
    const wear = (k, expert) => ((WE.drain || 0) * (expert ? 0.5 : 1) + (oM[k] || 0) * HZ) * TUNE.sign.wear;
    // (o.command 'd': the player holds the walls, live-defence.md §9 — the omen is the garrison's: an OMENS
    // entry's "attacker" is its reader's side)
    const held = o.command === 'd';
    sim.mods = { deal: ((held ? oM.takeMult : oM.dealMult) || 1) * (gA.deal || 1), take: ((held ? oM.dealMult : oM.takeMult) || 1) * (gD.deal || 1),
      arrows: { a: (WE.arrows || 1) * (held ? 1 : oM.arrowDealMult || 1), d: (WE.arrows || 1) * (held ? oM.arrowDealMult || 1 : 1) },
      base: { a: (gA.start != null ? gA.start : 100) + ((held ? oS.defenderMorale : oS.attackerMorale) || 0), d: (o.defMorale == null ? 100 : o.defMorale) + ((held ? oS.attackerMorale : oS.defenderMorale) || 0) },
      wear: { a: wear(held ? 'defenderDrain' : 'attackerDrain', gA.expert), d: wear(held ? 'attackerDrain' : 'defenderDrain', gD.expert) }, volley: !!oO.extraVolley, rally: !!oO.rallyFirstClick,
      floor: { a: gA.floor || 0, d: gD.floor || 0 }, genRally: { a: !!gA.rally, d: !!gD.rally }, restore: { a: gA.restore || 0, d: gD.restore || 0 },
      weather: { arrows: WE.arrows || 1, wear: (WE.drain || 0) * TUNE.sign.wear } };   // (the weather's alone, both sides': the HUD's)
    sim.worn = { a: 0, d: 0 };
    sim.restored = { a: 0, d: 0 };
    sim.genRallied = { a: false, d: false };
    sim.surge = { a: 0, d: 0 }; sim.share = { a: 0, d: 0 }; sim.heart = {}; sim.heartCd = 0; sim.fellIn = 0;
    sim.morale = { a: sim.mods.base.a, d: sim.mods.base.d };
    // the wall's height (its level's: siege-town.js plan) against the ladders' written one
    const tall = (S.WHm || TUNE.ladder.h) / TUNE.ladder.h;
    sim.climb = TUNE.ladder.climb * tall; sim.top = TUNE.ladder.top * Math.pow(tall, TUNE.ladder.tall);
    // the fronts: the gate, the two stretches of wall, a breach
    const front = (key, x, kind) => (sim.fronts[key] = { key, x, kind, open: false, taken: false, hp: 0, cd: [0, 0], towerAt: 0, bridge: false, burn: 0 });
    front('gate', 0, W.ram != null ? 'ram' : W.fire ? 'fire' : 'axes').hp = W.fire ? TUNE.gate.fire.burn : (TUNE.gate[W.ram != null ? 'ram' : 'axes'].blows);
    if (W.gateBroken) Object.assign(sim.fronts.gate, { open: true, hp: 0 });   // (the walls breached, the gate broken with them)
    [['left', S.fronts.left], ['right', S.fronts.right]].forEach(([k, x]) => {
      const kind = W.towers.some(t => Math.abs(t - x) < 8) ? 'tower' : W.ramps.some(t => Math.abs(t - x) < 8) ? 'ramp' : W.mines.some(t => Math.abs(t - x) < 8) ? 'mine' : 'ladders';
      front(k, x, kind);
    });
    if (o.breached) front('breach', W.breachX, 'breach').open = true;
    // the walls' engines, in their towers (walls 3)
    const EN = TUNE.engines;
    sim.engines = (S.lvl || 0) >= EN.lvl ? S.towers.slice(0, EN.towers).map((x, n) => ({ n, x, cd: EN.every * (0.4 + 0.6 * rnd()), on: true })) : [];
    // each way in its street to the forum (the gate's the main street); a post where each opens on the forum
    sim.posts = {};
    const post = x => (sim.posts['post:' + x] = sim.posts['post:' + x] || { key: 'post:' + x, x, files: x === 0 ? TUNE.street.main : TUNE.street.files, manned: false, cleared: false });
    Object.values(sim.fronts).forEach(f => { f.street = f.key === 'gate' ? 0 : streetFor(S, f.x); post(f.street); });
    sim.streets = Object.values(sim.posts).map(p => p.x);
    sim.cross = S.cross[1];   // the first cross street: a lane across the town (a flank's way: §15c)
    sim.fires = []; sim.burnt = new Set();   // the houses the battery's stones set alight (§15f)
    // the garrison's barricades (its works in the siege's turns): across a way's street, its post behind it
    sim.bars = {};
    (W.barricades || []).forEach(k => {
      const fr = sim.fronts[k], p = fr && sim.posts['post:' + fr.street];
      if (!p || sim.bars[p.key]) return;
      const d = barricadeAt(S);
      sim.bars[p.key] = { key: p.key, sx: p.x, d, hp: TUNE.barricade.blows, cd: TUNE.barricade.every, broken: false, met: false, answered: false, round: null };
      p.line = d + 1.2;
    });
    // who goes where: each assault group to its front (a reserve waits for its order; the archers shoot;
    // the horse waits outside)
    const nearest = x => Object.values(sim.fronts).filter(f => f.key !== 'gate').sort((p, q) => Math.abs(p.x - x) - Math.abs(q.x - x))[0];
    sim.groups.forEach((g, gi) => {
      g.front = g.key === 'gate' ? 'gate' : ASSAULT.indexOf(g.key) >= 0 ? (nearest(g.x) || { key: 'gate' }).key : null;
      sim.a.filter(f => f.group === gi).forEach(f => assign(sim, f));
    });
    // the garrison: each wall man holds the nearest front's zone of the walk, or none; the guard the gate;
    // each post's men across its street, its rows back toward the forum (as they were deployed)
    sim.d.forEach(f => {
      if (f.roof) { f.at = 'roof'; const sx = streetFor(o.S, f.x); f.front = sim.posts['post:' + sx] ? 'post:' + sx : null; }
      else if (f.wall) { const n = Object.values(sim.fronts).sort((p, q) => Math.abs(p.x - f.x) - Math.abs(q.x - f.x))[0]; f.at = f.h > o.S.WHm ? 'tower' : 'walk'; f.front = Math.abs(n.x - f.x) <= TUNE.walk.zone ? n.key : null; }
      else f.at = f.type === 'cav' ? 'horse' : f.guard ? 'guard' : f.post != null ? 'post' : 'forum';
      if (f.at === 'guard') f.front = f.guard === 'breach' && sim.fronts.breach ? 'breach' : 'gate';
      if (f.at === 'post') { const p = post(f.post); p.manned = true; f.front = p.key; }
    });
    Object.values(sim.posts).forEach(p => sim.d.filter(f => f.at === 'post' && f.front === p.key).forEach((f, k) => {
      f.p = { x: p.x, d: (p.line || postLine(F)) + Math.floor(k / p.files) * TUNE.lane.row }; f.lane = f.lk = 's' + p.x; f.lfile = fileAt(f.x - p.x, p.files, 1.2);
    }));
    Object.values(sim.fronts).forEach(f => { if (f.kind === 'breach') guardBreach(sim, f); });
    // the guards and the forum's garrison in the files they were deployed in, their ranks as they stand
    sim.fi = 0;
    const cx = F.x0 + F.w / 2, placed = (list, key, n, x0, dx) => list.sort((p, q) => p.d - q.d || p.x - q.x).forEach(f => { f.blk = key; f.file = fileAt(f.x - x0, n, dx); f.fi = sim.fi++; });
    placed(sim.d.filter(f => f.at === 'forum'), 'forum:d', forumFiles(F), cx, 1.2);
    placed(sim.d.filter(f => f.at === 'horse' && !beast(f)), 'forum:h', horseFiles(F), cx, 2.2);
    placed(sim.d.filter(f => f.at === 'horse' && beast(f)), 'forum:e', beastFiles(F), cx, 3.6);
    forumLines(sim, [], sim.d);
    Object.values(sim.fronts).forEach(f => {
      if (f.key !== 'gate' && f.kind !== 'breach') return;
      placed(sim.d.filter(d => d.at === 'guard' && d.front === f.key), 'g:' + f.key + (f.key === 'gate' && f.open ? ':o' : ''), guardFiles(f), f.x, f.kind === 'breach' ? 1.1 : f.open ? 1.15 : 1.2);
      guardOf(sim, f, sim.d);
    });
    ['a', 'd'].forEach(s => { sim.start[s] = sim[s].length; sim.start[s + 'By'] = countBy(sim[s]); });
    return sim;
  }
  /** A storm's man his part by the block he stands in (f.group) — at the start, and moved there in the
   *  setup: its front and its work; one not an archer at an archers' stand waits as a reserve. */
  function assign(sim, f) {
    const g = sim.groups[f.group];
    f.at = 'field'; f.front = g.front; f.role = g.key === 'archers' && f.type !== 'arc' ? 'reserve' : g.key;
  }
  /** The street a way in leads to the forum by: the nearest of the main street and the avenues in sight of
   *  the gate (|x| ≤ TUNE.street.near) — the deployment's posts and the view's routes use it too. */
  function streetFor(S, x) {
    return [0].concat(S.av.filter(a => Math.abs(a) <= TUNE.street.near)).reduce((b, a) => (Math.abs(a - x) < Math.abs(b - x) ? a : b), 0);
  }
  const streetOf = (sim, m) => (m.front && sim.fronts[m.front] ? sim.fronts[m.front].street : 0);
  // A breach is held on the ground: the wall's men beside it come down into it.
  function guardBreach(sim, f) {
    sim.d.forEach(d => { if (alive(d) && d.at === 'walk' && Math.abs(d.x - f.x) < 10) { d.at = 'guard'; d.front = f.key; } });
  }
  function countBy(list) { const c = { heavy: 0, light: 0, cav: 0, arc: 0 }; list.forEach(f => { const k = f.arm || f.type; c[k] = (c[k] || 0) + 1; }); return c; }   // (by his own arm: a horseman fought on foot is still a horseman lost)
  const alive = f => f.at !== 'dead' && f.at !== 'fled';
  const isIn = f => f.at === 'inside' || f.at === 'down' || f.at === 'street' || f.at === 'forum';   // (one of the storm's past the walls)
  // The storm's rolls by the battle's seed when one is set (battle.js _battleRng: the sandbox's, a balance run's), else
  // Math.random as before — so a storm can be replayed and bisected (bug list X9); a shuffle, Fisher–Yates on them.
  const rnd = () => (typeof _battleRng === 'function' ? _battleRng() : Math.random());
  const shuffle = list => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const pick = list => list[Math.floor(rnd() * list.length)];
  // (lift: the TUNE.heart line this moment is: its surge starts here; the event says what it's worth to each side,
  // no more than the room under its roof)
  function event(sim, kind, front, text, lift) {
    const ev = { t: sim.t, kind, front, text, why: lift || null }, H = TUNE.heart, L = lift && H[lift];   // (why: its lift's key — a barricade down or holding, its sound)
    if (L) {
      sim.surge.a = clamp(sim.surge.a + L.a[1], -H.most, H.most); sim.surge.d = clamp(sim.surge.d + L.d[1], -H.most, H.most);
      ev.lift = { a: Math.min(L.a[0] * (L.a[0] > 0 ? ledger(sim) : 1) + L.a[1], roofOf(sim, 'a') - sim.morale.a), d: Math.min(L.d[0] + L.d[1], roofOf(sim, 'd') - sim.morale.d) };
    }
    sim.events.push(ev);
  }

  // ── Killing ─────────────────────────────────────────────────────────────────
  function kill(sim, f, how) { if (!alive(f)) return; if (f.side === 'a' && (isIn(f) || (f.at === 'foot' && sim.fronts[f.front] && sim.fronts[f.front].open))) sim.fellIn++; f.diedAt = f.at; f.at = 'dead'; f.how = how || 'blow'; sim.lost[f.side]++; }
  // k (fractional) kills from a list, by an accumulator keyed by `key`: the frontmost first (order).
  function toll(sim, key, k, list, how) {
    sim[key] = (sim[key] || 0) + k;
    while (sim[key] >= 1 && list.length) { sim[key] -= 1; kill(sim, list.shift(), how); }
    if (!list.length) sim[key] = Math.min(sim[key], 1);
  }
  const statOf = (sim, list, k) => { if (!list.length) return 1; let s = 0; list.forEach(f => { s += (sim.o.stat(f) || {})[k] || 5; }); return s / list.length; };
  // A press: each side's files that can reach (as many as it has, up to the place's width: on a walk or
  // in a gateway as few as the narrowest, in the open all it has), each side's toll by its files, attack
  // over defence and the defender's advantage.
  // (in the open a line still meets a line: each side's files no more than the other's and a few at its
  // ends, OVERLAP)
  function press(sim, key, A, D, files, adv, dt, open, opt) {
    if (!A.length || !D.length) return;
    const a0 = Math.min(files, A.length), d0 = Math.min(files, D.length);
    const nA = open ? Math.min(a0, d0 + OVERLAP) : Math.min(a0, d0), nD = open ? Math.min(d0, a0 + OVERLAP) : nA;
    const ra = statOf(sim, A.slice(0, nA), 'attack') / Math.max(1, statOf(sim, D.slice(0, nD), 'defence'));
    const rd = statOf(sim, D.slice(0, nD), 'attack') / Math.max(1, statOf(sim, A.slice(0, nA), 'defence'));
    const mA = 0.4 + 0.6 * sim.morale.a / 100, mD = Math.max(opt && opt.resolve || 0, 0.4 + 0.6 * sim.morale.d / 100), k = opt && opt.rate || 1;   // a shaken side fights worse
    toll(sim, key + ':d', nA * TUNE.melee * k * ra * mA / adv * sim.luck * sim.mods.deal * dt, D.slice(), 'blow');
    toll(sim, key + ':a', nD * TUNE.melee * k * rd * mD * adv / sim.luck * sim.mods.take * dt, A.slice(), 'blow');
    A.slice(0, nA).forEach(f => { f.fighting = true; }); D.slice(0, nD).forEach(f => { f.fighting = true; });
  }

  // ── The turn of the clock ───────────────────────────────────────────────────
  function step(sim, dt) {
    if (sim.over) return;
    sim.t += dt;
    sim.a.forEach(f => { f.fighting = false; }); sim.d.forEach(f => { f.fighting = false; });
    const fr = sim.fronts, A = sim.a.filter(alive), D = sim.d.filter(alive);
    const at = (list, place, key) => list.filter(f => f.at === place && (key == null || f.front === key));
    // the mine is fired: the wall falls, a breach; the men on the walk above it with it
    Object.values(fr).forEach(f => {
      if (f.kind === 'mine' && sim.t >= TUNE.mineAt) {
        f.kind = 'breach'; f.open = true; f.mined = true;
        D.filter(d => d.at === 'walk' && Math.abs(d.x - f.x) < 6).forEach(d => { if (rnd() < 0.6) kill(sim, d, 'fall'); });
        guardBreach(sim, f);
        event(sim, 'mine', f.key, 'The mine is fired — the wall falls', sim.fronts.breach ? null : 'mine');
        toTheWay(sim, f);
      }
    });
    // the assault groups march to their fronts' foot, rank by rank
    A.forEach(f => {
      if (f.at === 'field' && f.front && f.go) march(sim, f, (f.row || 0) * TUNE.march.row);
      else if (f.at === 'march' && (f.t -= dt) <= 0) f.at = 'foot';
    });
    // the ways
    Object.values(fr).forEach(f => way(sim, f, A, D, dt, at));
    spill(sim, A, D, dt);
    if (sim.ordered && !sim.horseIn) {
      // (through the gate or a breach once it is open and its guard gone)
      const clear = f => f.open && !D.some(d => d.front === f.key && d.at === 'guard');
      const through = Object.values(fr).find(f => (f.key === 'gate' || f.kind === 'breach') && clear(f));
      if (through) { sim.horseIn = true; A.forEach(m => { if (m.role === 'horse' && m.at === 'field') { m.front = through.key; march(sim, m, (m.row || 0) * TUNE.march.row); sim.sent[through.key] = (sim.sent[through.key] || 0) + 1; } }); if (A.some(m => m.role === 'horse')) event(sim, 'horse', through.key, 'The horse rides in'); }
    }
    // the walls cleared (none left on the walk or the towers' tops): the archers, nothing to shoot at, wait
    // as a reserve to go in; the walls manned again, they shoot again
    if (sim.ordered) {
      const clear = !D.some(d => d.at === 'walk' || d.at === 'tower');
      if (clear && !sim.archersFree && A.some(f => f.role === 'archers')) { sim.archersFree = true; event(sim, 'archers', null, 'The walls are clear — the archers stand ready'); }
      A.forEach(f => { if (f.at === 'field' && !f.go && f.type === 'arc' && sim.groups[f.group].key === 'archers') f.role = clear ? 'reserve' : 'archers'; });
    }
    // down the stairs, then in by the streets
    A.forEach(f => { if (f.at === 'down' && (f.t -= dt) <= 0) goIn(sim, f, fr[f.front]); });
    streets(sim, dt);
    barricades(sim, A, dt);
    // the gathered at a street's mouth go into the forum together: so many, or a while, or none more
    // coming (or at once, theirs in already) — each taking his place in its line as he comes (inAt)
    sallies(sim, A, D);
    const sallied = x => { const p = sim.posts['post:' + x]; return p && sim.t - (p.sallyAt || -99) < TUNE.sally.hold && D.some(d => d.sally && d.at === 'moving' && d.front === p.key); };
    const gathered = A.filter(f => f.at === 'street' && !sallied(+f.lane.slice(1)));   // (a sally coming at their mouth, they fight it there)
    if (gathered.length) {
      gathered.forEach(f => { f.wait += dt; });
      const coming = A.some(f => f.at === 'inside' || f.at === 'down'), inForum = A.some(f => f.at === 'forum');
      if (gathered.length >= TUNE.gather.n || inForum || !coming || gathered.some(f => f.wait >= TUNE.gather.wait)) intoTheForum(sim, gathered, D);
    }
    if (sim.o.command === 'd') K.aiAttack(sim);   // the player holds the walls: the storm's answers the AI's (siege-sim-defend.js)
    K.shoot(sim, A, D, dt, at);
    K.engines(sim, A, dt);
    K.fires(sim, dt);
    // the forum: open ground, the two lines meeting, each in its files and its front rank first (the
    // garrison's horse behind its foot; the storm's men still coming in not yet in its line)
    const { ld, lh, le, la, lae } = forumLines(sim, A, D);
    forumFight(sim, ld, lh.concat(le), la.concat(lae), dt);
    garrison(sim, A, D, dt, at);
    judge(sim, dt);
  }
  // (each side's beasts a line of their own: the garrison's behind its horse, the storm's behind its men)
  function forumLines(sim, A, D) {
    const F = sim.F, n = forumFiles(F), inLine = f => f.at === 'forum' && !(f.route && f.route.length);
    const ld = inFiles(sim, D.filter(f => f.at === 'forum'), n, 'forum:d');
    const lh = inFiles(sim, D.filter(f => f.at === 'horse' && !beast(f)), horseFiles(F), 'forum:h'), le = inFiles(sim, D.filter(f => f.at === 'horse' && beast(f)), beastFiles(F), 'forum:e');
    const facing = new Array(n).fill(0);
    ld.forEach(f => { facing[f.file]++; });
    return { ld, lh, le, la: inFiles(sim, A.filter(f => inLine(f) && !beast(f)), n, 'forum:a', facing), lae: inFiles(sim, A.filter(f => inLine(f) && beast(f)), beastFiles(F), 'forum:ae') };
  }
  // The forum's fight: the two lines meeting (the garrison's horse and beasts behind its foot); the line
  // between them giving way to the side losing it (sim.line, its d); and the garrison's horse and beasts
  // charging the storm's line once enough of it is in — round their own line's ends onto its flanks
  // (riding), a shock as they hit (its ends' men first), at it, back to their places, and again (sim.charge).
  function forumFight(sim, foot, riders, storm, dt) {
    const T = TUNE.charge, C = sim.charge = sim.charge || { phase: 'ready', t: 0 }, a0 = sim.lost.a, d0 = sim.lost.d;
    const nH = riders.filter(f => !beast(f)).length, Fb = forumBlocks(sim.F, foot.length, nH, 0, 0, riders.length - nH, 0, sim.line);
    const mid = (forumFiles(sim.F) - 1) / 2, ends = () => storm.filter(alive).sort((p, q) => Math.abs(q.file - mid) - Math.abs(p.file - mid));
    C.t -= dt;
    if (!storm.length && (C.phase === 'ride' || C.phase === 'fight')) { C.phase = 'back'; C.t = T.back; }
    if (C.phase === 'ready' && C.t <= 0 && riders.length && storm.length >= T.min) {
      riders.forEach(f => { f.charging = false; });
      riders.slice().sort((p, q) => beast(q) - beast(p)).slice(0, T.most).forEach(f => { f.charging = true; });
      // (out round their own line's ends and down the forum's sides to the storm's flanks: as long as that rides)
      C.phase = 'ride'; C.t = clamp((Fb.hFront - Fb.front + 30) / Math.min(...riders.filter(f => f.charging).map(paceOf)), 5, 20);
      event(sim, 'charge', null, riders.every(beast) ? 'The garrison\'s elephants charge' : 'The garrison\'s horse charges');
    } else if (C.phase === 'ride' && C.t <= 0) {
      const hit = riders.filter(f => f.charging).reduce((n, f) => n + (beast(f) ? T.beast : T.shock), 0);
      toll(sim, 'shock', Math.min(hit * sim.mods.take, storm.length * T.share), ends(), 'charge');
      C.phase = 'fight'; C.t = T.melee;
    } else if (C.phase === 'fight' && C.t <= 0) { C.phase = 'back'; C.t = T.back; }
    else if (C.phase === 'back' && C.t <= 0) { C.phase = 'ready'; C.t = T.cool; riders.forEach(f => { f.charging = false; }); }
    const live = storm.filter(alive), out = riders.filter(f => f.charging && alive(f)), home = riders.filter(f => !f.charging);
    if (!live.length) { sim.line = null; return; }
    // at it: the riders against the storm's line's ends, the foot (and the riders at home behind it) its front
    if (C.phase === 'fight' && out.length) press(sim, 'flank', ends(), out, Math.min(12, out.length), 1, dt, true, { rate: TUNE.forum.rate });
    const D = foot.concat(C.phase === 'ready' ? riders : home).filter(alive);
    if (D.length) press(sim, 'forum', live.filter(alive), D, TUNE.forum.files, TUNE.forum.adv, dt, true, TUNE.forum);
    if (sim.line == null) sim.line = Fb.front;
    sim.kA = (sim.kA || 0) * (1 - dt / 3) + (sim.lost.a - a0); sim.kD = (sim.kD || 0) * (1 - dt / 3) + (sim.lost.d - d0);
    sim.line = clamp(sim.line + TUNE.forum.push * (sim.kD - sim.kA) / (sim.kD + sim.kA + 0.5) * dt, mouthLine(sim.F) + 4, Fb.room);
  }
  // A man steps off for his way's foot: after the ranks before his (delay), the way there at his pace (by
  // an L: along the field, then up — the view's).
  function march(sim, m, delay) {
    const fr = sim.fronts[m.front];
    m.at = 'march'; m.leave = sim.t + delay; m.blk = null;
    m.t = delay + rnd() * 0.6 + (Math.abs(fr.x - m.x) + Math.abs(-3 - Math.min(-3, m.d))) / paceOf(m);
  }

  // A way in, its front.
  function way(sim, f, A, D, dt, at) {
    const zone = D.filter(d => (d.at === 'walk' || d.at === 'guard') && d.front === f.key);
    // its queue, front first (each ladder its own: a man new to the wall's foot to the shorter)
    if (f.kind === 'ladders') {
      const mine = A.filter(m => (m.at === 'foot' || m.at === 'march') && m.front === f.key), own = m => m.blk === 'q:' + f.key + ':' + m.ladder;
      const c = [0, 0];
      mine.forEach(m => { if (own(m)) c[m.ladder]++; });
      mine.forEach(m => { if (!own(m)) { m.ladder = c[0] <= c[1] ? 0 : 1; c[m.ladder]++; } });
    }
    const foot = f.kind === 'ladders' ? [] : queueOf(sim, f, A), guard = f.key === 'gate' || f.kind === 'breach' || f.kind === 'mine' ? guardOf(sim, f, D) : [];
    const top = TUNE[f.kind === 'tower' ? 'tower' : f.kind === 'ramp' ? 'ramp' : 'ladder'];
    const up = (man, k) => {                                   // a man at the top: onto the walk, or off it (his blows and theirs as the omen has them)
      const n = zone.filter(d => d.at === 'walk').length;
      if (rnd() < 1 / (1 + n * k * sim.mods.take / sim.mods.deal)) man.at = 'walk'; else kill(sim, man, 'fall');
    };
    if (f.kind === 'ladders') {
      const climbing = at(A, 'climb', f.key);
      [0, 1].forEach(l => {
        f.cd[l] -= dt;
        const q = queueOf(sim, f, A, l);
        if (f.cd[l] <= 0 && q.length && climbing.filter(m => m.ladder === l).length < TUNE.ladder.onIt) {
          const m = q[0]; m.at = 'climb'; m.t = sim.climb; f.cd[l] = TUNE.ladder.every;
        }
      });
      climbing.forEach(m => { if ((m.t -= dt) <= 0) up(m, sim.top); });
    } else if (f.kind === 'tower' || f.kind === 'ramp') {
      if (f.kind === 'tower' && !f.bridge) {
        if (sim.ordered) f.towerAt = Math.min(1, f.towerAt + dt / TUNE.tower.travel);
        if (f.towerAt >= 1) { f.bridge = true; event(sim, 'bridge', f.key, 'Bridge down — onto the walls', 'bridge'); }
      } else if ((f.cd[0] -= dt) <= 0 && foot.length) { f.cd[0] = top.every; for (let k = 0; k < (f.taken ? top.abreast : 1) && foot.length; k++) up(foot.shift(), top.top); }
    } else if (f.kind === 'breach' || (f.key === 'gate' && f.open)) {
      if (guard.length) press(sim, f.key, foot, guard, f.kind === 'breach' ? TUNE.breach.files : TUNE.gate.files, f.kind === 'breach' ? TUNE.breach.adv : TUNE.gate.adv, dt);
      else foot.forEach(m => goIn(sim, m, f));
    } else if (f.key === 'gate') {
      // the gate: the ram's blows, the axes', the fire's burning — while its crew stand
      const G = TUNE.gate[f.kind];
      if (foot.length >= G.crew) {
        if (f.kind === 'fire') { f.hp -= dt; if (f.hp <= 0) open(sim, f); }
        else if ((f.cd[0] -= dt) <= 0) { f.cd[0] = G.every; f.hp -= 1; event(sim, 'blow', 'gate', 'Gate ' + (G.blows - f.hp) + ' / ' + G.blows); if (f.hp <= 0) open(sim, f); }
      }
    }
    // the walk at this front: the men who got up against its holders, two files
    const onWalk = at(A, 'walk', f.key), holders = zone.filter(d => d.at === 'walk');
    if (onWalk.length && holders.length) press(sim, f.key + ':walk', onWalk, holders, TUNE.walk.files, TUNE.walk.adv, dt);
    if (onWalk.length && !holders.length && !f.taken && f.key !== 'gate') {
      f.taken = true; f.open = true; event(sim, 'taken', f.key, 'The ' + (f.key === 'left' ? 'left' : f.key === 'right' ? 'right' : '') + ' wall is taken', 'wall');
      D.filter(d => d.front === f.key && d.at !== 'dead').forEach(d => retire(sim, d));
    }
    if (f.taken) onWalk.forEach(m => { m.at = 'down'; m.t = TUNE.down; });
  }
  function open(sim, f) {
    f.open = true; f.hp = 0;
    event(sim, 'gate', 'gate', 'The gate is open', 'gate');
    toTheWay(sim, f);
  }
  // A long queue at a slow way — ladders, a tower's bridge, a ramp — while a way through stands open and clear
  // (the gate, a breach; no guard in it) within reach: those furthest back in it go round to that way.
  function spill(sim, A, D, dt) {
    if ((sim.spillCd = (sim.spillCd || 0) - dt) > 0) return;
    sim.spillCd = TUNE.spill.every;
    const clear = f => f.open && (f.key === 'gate' || f.kind === 'breach') && !D.some(d => d.at === 'guard' && d.front === f.key);
    const ways = Object.values(sim.fronts).filter(clear);
    if (!ways.length) return;
    Object.values(sim.fronts).forEach(f => {
      if (clear(f) || (f.kind !== 'ladders' && f.kind !== 'tower' && f.kind !== 'ramp')) return;
      const q = A.filter(m => m.front === f.key && m.at === 'foot');
      if (q.length <= TUNE.spill.keep) return;
      const w = ways.slice().sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
      if (Math.abs(w.x - f.x) > TUNE.reach) return;
      q.sort((a, b) => (b.rank || 0) - (a.rank || 0)).slice(0, q.length - TUNE.spill.keep).forEach(m => {
        if (sim.sent) { sim.sent[f.key] = (sim.sent[f.key] || 1) - 1; sim.sent[w.key] = (sim.sent[w.key] || 0) + 1; }
        m.at = 'march'; m.front = w.key; m.leave = sim.t; m.t = Math.abs(f.x - w.x) / TUNE.speed;
      });
    });
  }
  // A way through: the ladder parties still at the foot of their walls go to it — if it is within reach
  // (the gate from either wall; not a breach at the far end of the wall).
  function toTheWay(sim, w) {
    sim.a.forEach(m => {
      const from = m.front && sim.fronts[m.front];
      if (!alive(m) || !from || from === w || from.kind !== 'ladders' || from.taken || (m.at !== 'foot' && m.at !== 'march')) return;
      if (Math.abs(from.x - w.x) > TUNE.reach) return;
      if (sim.sent) { sim.sent[from.key] = (sim.sent[from.key] || 1) - 1; sim.sent[w.key] = (sim.sent[w.key] || 0) + 1; }
      m.at = 'march'; m.front = w.key; m.leave = sim.t; m.t = Math.abs(from.x - w.x) / TUNE.speed;
    });
  }

  // ── Inside: the streets ─────────────────────────────────────────────────────
  // A man's way is a route of waypoints, each leg along a lane — the ring road ('ring', along x), a
  // street ('s' + its x, along d) — or across open ground (none: the stairs, the gateway, the forum).
  const Wp = (x, d, lane) => ({ x, d, lane: lane || null });
  const postLine = F => F.d0 - 5, mouthLine = F => F.d0 - 2;
  const barricadeAt = S => S.cross[1] - TUNE.barricade.gap;   // (its face; its post's line 1.2 m behind it)
  const intoForum = (F, x) => clamp(x, F.x0 + 3, F.x0 + F.w - 3);
  const laneFiles = k => (k === 'ring' ? TUNE.lane.ring : k[0] === 'c' ? TUNE.lane.cross : k === 's0' ? TUNE.street.main : TUNE.street.files);
  const acrossTown = k => k === 'ring' || k[0] === 'c';   // (a lane along x: the ring road, the cross street; its depth)
  const laneD = k => (k === 'ring' ? RING : +k.slice(1));
  // A storm's man in: through the gateway or the breach from its foot, or off the stairs; then by the ring
  // road and his way's street to the forum's mouth.
  function goIn(sim, m, fr) {
    const outside = m.at !== 'down', half = fr.kind === 'breach' ? 2.5 : 1.8;
    const x0 = fr.x + clamp(m.x - fr.x, -half, half);
    m.p = outside ? { x: fr.x + clamp(m.x - fr.x, -12, 12), d: clamp(m.d, -15, -0.5) } : { x: x0, d: 4 };
    const b = sim.bars['post:' + fr.street], sx = b && !b.broken && b.round != null ? b.round : fr.street;   // (a barricade gone round)
    m.route = (outside ? [Wp(x0, -0.6), Wp(x0, 1.5)] : []).concat([Wp(x0, RING), Wp(sx, RING, 'ring'), Wp(sx, mouthLine(sim.F), 's' + sx)]);
    m.lane = null; m.at = 'inside'; m.wait = 0;
  }
  // A garrison man's way from where he stands (m.p) by the streets: to a street's post (to: 'post', sx),
  // to the forum (to: 'forum', by sx), or to the ring road and along it to x (to: 'ring', sx the street
  // he goes down) — then `end`, if any (into the gateway, the breach).
  function routeTo(sim, m, g) {
    const F = sim.F, M = mouthLine(F), P = postLine(F), p = m.p, r = [], sx = g.sx;
    const own = m.lane && m.lane[0] === 's' ? +m.lane.slice(1) : streetFor(sim.o.S, p.x);
    const lvl = p.d >= M - 0.5 ? 'forum' : p.d <= RING + 0.5 ? 'wall' : 'street';
    if (lvl === 'forum') {
      if (g.to !== 'forum') r.push(Wp(intoForum(F, sx), M + 1.5), Wp(sx, M));
      if (g.to === 'post') r.push(Wp(sx, P, 's' + sx));
      else if (g.to === 'ring') r.push(Wp(sx, RING, 's' + sx), Wp(g.x, RING, 'ring'));
    } else if (lvl === 'street') {
      if (g.to === 'post' && own === sx) r.push(Wp(sx, P, 's' + sx));
      else if (g.to === 'post') r.push(Wp(own, M, 's' + own), Wp(sx, M), Wp(sx, P, 's' + sx));
      else if (g.to === 'forum') r.push(Wp(own, M, 's' + own), Wp(intoForum(F, own), M + 2));
      else r.push(Wp(own, RING, 's' + own), Wp(g.x, RING, 'ring'));
    } else {
      if (p.d < RING - 0.5) r.push(Wp(p.x, RING));                                   // down off the wall
      if (g.to === 'post') r.push(Wp(sx, RING, 'ring'), Wp(sx, P, 's' + sx));
      else if (g.to === 'forum') r.push(Wp(sx, RING, 'ring'), Wp(sx, M, 's' + sx), Wp(intoForum(F, sx), M + 2));
      else r.push(Wp(g.x, RING, 'ring'));
    }
    if (g.end) r.push(g.end);
    return r;
  }
  // (a man setting off from a place of his own — the walk, the forum, the gateway: from where he stands)
  function setOff(d) { if (d.at !== 'moving' && d.at !== 'post') { d.p = { x: d.x, d: d.d }; d.lane = null; } d.at = 'moving'; d.blk = null; d.sally = false; }

  // The streets this step: every man in them on toward his waypoint; in a lane no further than the nearest
  // of the other side ahead (up to him: they meet) and his place in his own column (its ranks so many
  // abreast); where the two sides meet, a press; then who has got where he was going.
  function streets(sim, dt) {
    const F = sim.F, M = mouthLine(F), T = TUNE.lane;
    const live = m => alive(m) && m.p && (m.side === 'a' ? m.at === 'inside' || m.at === 'street' || (m.at === 'forum' && m.route && m.route.length) : m.at === 'moving' || m.at === 'post');
    const men = sim.a.filter(live).concat(sim.d.filter(live));
    const coord = (k, m) => (acrossTown(k) ? m.p.x : m.p.d);
    // each lane's men by side (one at a junction stands in the street's lane and the ring's both)
    const lanes = {};
    const put = (k, m, own, c) => { const L = lanes[k] = lanes[k] || { a: [], d: [] }; L[m.side].push({ m, own, c }); };
    const cross = 'c' + sim.cross, crossUsed = men.some(m => (m.route && m.route.length ? m.route[0].lane : m.lane) === cross);
    men.forEach(m => {
      if (m.route && m.route.length) m.lane = m.route[0].lane;
      if (!m.lane) return;
      if (acrossTown(m.lane)) { put(m.lane, m, true); const ld = laneD(m.lane); sim.streets.forEach(s => { if (Math.abs(m.p.x - s) < T.junction) put('s' + s, m, false, ld); }); }
      else {
        put(m.lane, m, true);
        if (m.p.d < RING + T.junction) put('ring', m, false, +m.lane.slice(1));
        if (crossUsed && Math.abs(m.p.d - sim.cross) < T.junction) put(cross, m, false, +m.lane.slice(1));   // (the cross street, while men go along it)
      }
    });
    const cOf = (k, e) => (e.own ? coord(k, e.m) : e.c);
    // each side's men in a lane in files: a man new to it takes the file with fewest in it, nearest the
    // middle, and keeps it (horses their own, wider and longer); his place across the lane his file's
    const kindOf = m => (beast(m) ? 'e' : m.type === 'cav' ? 'h' : 'f');
    const grid = (k, kind) => { const n = laneFiles(k); return kind === 'e' ? { n: 1, dx: 3.6, row: 4 } : kind === 'h' ? { n: Math.max(1, Math.round(n * 1.2 / 1.8)), dx: 1.8, row: 2.4 } : { n, dx: 1.2, row: T.row }; };
    Object.keys(lanes).forEach(k => ['a', 'd'].forEach(side => ['f', 'h', 'e'].forEach(kind => {
      const own = lanes[k][side].filter(e => e.own && kindOf(e.m) === kind).map(e => e.m), G = grid(k, kind), mid = (G.n - 1) / 2;
      if (!own.length) return;
      const cnt = new Array(G.n).fill(0), mine = m => m.lk === k && m.lfile < G.n;
      own.forEach(m => { if (mine(m)) cnt[m.lfile]++; });
      own.forEach(m => {
        if (mine(m)) return;
        let best = 0, bs = Infinity;
        for (let i = 0; i < G.n; i++) { const sc = cnt[i] * 1000 + Math.abs(i - mid); if (sc < bs) { bs = sc; best = i; } }
        m.lk = k; m.lfile = best; cnt[best]++;
      });
      own.forEach(m => { m.lat = (m.lfile - mid) * G.dx; m.lrow = G.row; });
    })));
    // a post's men: each his place in his file, its front the post's line, its ranks back toward the forum
    Object.values(sim.posts).forEach(p => {
      const L = lanes['s' + p.x], by = {};
      if (!L) return;
      L.d.forEach(e => { if (e.own && e.m.at === 'post') (by[e.m.lfile] = by[e.m.lfile] || []).push(e.m); });
      Object.values(by).forEach(l => l.sort((q, r) => q.p.d - r.p.d).forEach((m, r) => { m.slot = (p.line || postLine(F)) + r * T.row; }));
    });
    const pace = m => paceOf(m) * dt;
    Object.keys(lanes).forEach(k => ['a', 'd'].forEach(side => {
      const L = lanes[k], own = L[side].filter(e => e.own);
      if (!own.length) return;
      const foes = L[side === 'a' ? 'd' : 'a'].map(e => ({ m: e.m, c: cOf(k, e) })).sort((p, q) => p.c - q.c);
      // (a barricade standing across this street: to the storm, a foe at its face)
      const bar = side === 'a' && k[0] === 's' && sim.bars['post:' + k.slice(1)];
      if (bar && !bar.broken) { foes.push({ m: { at: 'bar', front: bar.key }, c: bar.d + T.gap }); foes.sort((p, q) => p.c - q.c); }
      // (a house alight beside this street: to both sides, a foe at either end of its stretch)
      if (k[0] === 's' && sim.fires.some(fi => !fi.out && 's' + fi.sx === k)) {
        sim.fires.forEach(fi => { if (!fi.out && 's' + fi.sx === k) foes.push({ m: { at: 'fire' }, c: fi.d0 }, { m: { at: 'fire' }, c: fi.d1 }); });
        foes.sort((p, q) => p.c - q.c);
      }
      own.forEach(e => {
        const m = e.m, c = coord(k, m), r = m.route && m.route[0];
        e.c0 = c; e.to = r ? (acrossTown(k) ? r.x : r.d) : m.at === 'post' ? m.slot : M;
        e.s = e.to > c + 1e-6 ? 1 : e.to < c - 1e-6 ? -1 : side === 'a' ? 1 : -1;
      });
      // each file's men going one way, its head first: no nearer the man before him than a rank
      const files = {};
      own.forEach(e => { const key = e.s + ':' + kindOf(e.m) + ':' + e.m.lfile; (files[key] = files[key] || []).push(e); });
      Object.values(files).forEach(list => {
        const s = list[0].s;
        let before = null;
        list.sort((p, q) => s * (q.c0 - p.c0)).forEach(e => {
          const m = e.m, want = Math.max(0, s * (e.to - e.c0));
          let go = Math.min(want, pace(m));
          // the nearest of the other side ahead (any file): up to him, and no further (the storm short of
          // a post it isn't formed up for)
          const i = firstAbove(foes, s > 0 ? e.c0 - 0.3 : e.c0 + 0.3), f = s > 0 ? foes[i] : foes[i - 1];
          m.foe = !!f;
          if (f) {
            const post = side === 'a' && (f.m.at === 'post' || f.m.at === 'bar') && sim.posts[f.m.front];
            go = Math.min(go, Math.max(0, s * (f.c - e.c0) - (post && !post.at ? T.form : T.gap)));
          }
          if (before != null) go = Math.min(go, Math.max(0, before - m.lrow - s * e.c0));
          const c = e.c0 + s * go;
          before = s * c;
          if (acrossTown(k)) { m.p.x = c; m.p.d = laneD(k); } else { m.p.d = c; m.p.x = +k.slice(1); }
          m.held = go < want - 0.01;
          if (m.held && m.at === 'inside') m.wait = (m.wait || 0) + dt;
          if (m.route && m.route.length && Math.abs(e.to - c) < 1e-4) m.route.shift();
        });
      });
    }));
    // across open ground: straight on
    men.forEach(m => {
      if (m.lane || !m.route || !m.route.length) return;
      const w = m.route[0], dx = w.x - m.p.x, dd = w.d - m.p.d, dist = Math.hypot(dx, dd), go = pace(m);
      if (dist <= go) { m.p.x = w.x; m.p.d = w.d; m.route.shift(); } else { m.p.x += dx / dist * go; m.p.d += dd / dist * go; }
    });
    // where the two sides meet in a lane, a press: each side's men from the meeting back
    Object.keys(lanes).forEach(k => {
      const L = lanes[k];
      if (!L.a.length || !L.d.length) return;
      const runs = [];
      L.a.concat(L.d).filter(e => alive(e.m)).map(e => ({ m: e.m, c: cOf(k, e) })).sort((p, q) => p.c - q.c).forEach(e => {
        const r = runs[runs.length - 1];
        if (r && r.side === e.m.side) r.list.push(e); else runs.push({ side: e.m.side, list: [e] });
      });
      for (let i = 0; i + 1 < runs.length; i++) {
        const lo = runs[i].list, hi = runs[i + 1].list;
        if (hi[0].c - lo[lo.length - 1].c > T.gap + 0.35) continue;
        const near = lo.slice().reverse().map(e => e.m), far = hi.map(e => e.m);
        const As = runs[i].side === 'a' ? near : far, Ds = runs[i].side === 'a' ? far : near;
        const bar = k[0] === 's' && sim.bars['post:' + k.slice(1)], atBar = bar && !bar.broken && Math.abs(hi[0].c - bar.d) < 3;
        const rear = k[0] === 's' && runs[i].side === 'd' && Ds[0].at === 'post';   // (the storm above a post: at its back)
        press(sim, 'lane:' + k + ':' + Math.round(hi[0].c / 8), As, Ds, laneFiles(k), rear ? 1 / TUNE.lane.rear : (Ds[0].at === 'post' ? TUNE.street.adv : 1) * (atBar ? TUNE.barricade.adv : 1), dt);
      }
    });
    // who has got where he was going: the storm up its street with none of theirs before it, gathered at
    // the mouth; a garrison man in his post's street, one of the post; at his walk, gateway, forum
    men.forEach(m => {
      if (!alive(m)) return;
      const r = m.route;
      if (m.side === 'a') {
        if (m.at === 'inside' && r && r.length <= 1 && m.lane && m.lane[0] === 's' && !m.foe && (m.held || !r.length)) { m.at = 'street'; m.route = []; m.wait = 0; }
        return;
      }
      if (m.at !== 'moving') return;
      const p = m.dest === 'post' && sim.posts[m.front];
      if (p && r && r.length <= 1 && m.lane === 's' + p.x) { m.at = 'post'; m.route = []; }
      else if (!r || !r.length) { m.at = m.dest; delete m.dest; m.lane = null; if (m.at === 'forum') m.front = null; }
    });
    // each post: the storm formed up below it (so many, or a while, or none more coming up that street),
    // then at it; broken through
    Object.values(sim.posts).forEach(p => {
      const k = 's' + p.x, bar = sim.bars[p.key], held = (bar && !bar.broken) || sim.d.some(d => alive(d) && d.at === 'post' && d.front === p.key);
      const mine = sim.a.filter(m => alive(m) && m.lane === k && (m.at === 'inside' || m.at === 'street'));
      if (held && !p.at) {
        const below = mine.filter(m => m.held && m.foe), more = sim.a.some(m => alive(m) && (m.at === 'down' || (m.at === 'inside' && m.lane !== k)) && streetOf(sim, m) === p.x);
        if (below.length && (below.length >= TUNE.street.form || !more || below.some(m => m.wait >= TUNE.street.formWait))) p.at = true;
      } else if (!held && p.manned && !p.cleared && mine.length) {
        p.cleared = true; p.retaken = false; event(sim, 'street', p.key, (p.x === 0 ? 'The main street' : 'A street') + ' is broken through', 'street');
        sim.d.forEach(d => { if (alive(d) && d.at === 'roof' && d.front === p.key) { setOff(d); d.dest = 'forum'; d.front = null; d.route = routeTo(sim, d, { to: 'forum', sx: p.x }); } });   // (its roofs' archers down to the forum)
      }
      else if (held && p.cleared && !mine.length && sim.t - (p.sallyAt || -99) < 40) { p.cleared = false; p.retaken = true; event(sim, 'retaken', p.key, (p.x === 0 ? 'The main street' : 'A street') + ' is retaken', 'retaken'); }
    });
  }
  // The barricades: the storm's head at one hacks it down (the faster with none of its post behind it); the
  // first of the storm up to it calls it out.
  function barricades(sim, A, dt) {
    const T = TUNE.barricade;
    Object.values(sim.bars).forEach(b => {
      if (b.broken) return;
      if (b.met && !b.holds && sim.t - b.metAt >= TUNE.heart.barHolds) { b.holds = true; event(sim, 'barricade', b.key, 'The barricade holds', 'barHeld'); }
      const lane = 's' + b.sx, near = A.filter(m => m.lane === lane && (m.at === 'inside' || m.at === 'street') && m.p && m.p.d > b.d - 4);
      if (!near.length) return;
      const guarded0 = sim.d.some(d => alive(d) && d.at === 'post' && d.front === b.key);
      if (!guarded0 && near.some(m => m.p.d > b.d + 0.5)) { b.broken = true; event(sim, 'barricade', b.key, 'The barricade is taken from behind', 'barDown'); return; }
      if (!b.met) { b.met = true; b.metAt = sim.t; event(sim, 'barricade', b.key, (b.sx === 0 ? 'The main street' : 'A street') + ' is barricaded'); }
      if (near.filter(m => m.p.d >= b.d - 0.7).length < T.crew) return;
      const guarded = sim.d.some(d => alive(d) && d.at === 'post' && d.front === b.key);
      if ((b.cd -= dt * (guarded ? 1 : T.open)) > 0) return;
      b.cd = T.every;
      if (--b.hp <= 0) { b.broken = true; event(sim, 'barricade', b.key, 'The barricade is down', 'barDown'); }
      else event(sim, 'barBlow', b.key, 'Barricade ' + (T.blows - b.hp) + ' / ' + T.blows);   // (a blow at it: its sound, AUDIO_SIEGE)
    });
  }
  // A street broken through: its column back to the first cross street and along it into the nearest street
  // still held, at its post's back (siege-v2.md §15c).
  function flank(sim, p) {
    const to = flankTo(sim, p);
    if (to == null) return;
    const cd = sim.cross, k = 's' + p.x, fr = Object.values(sim.fronts).find(f => f.street === to);
    p.flanked = true;
    sim.a.forEach(m => {
      if (!alive(m) || m.lane !== k || (m.at !== 'inside' && m.at !== 'street') || !m.p) return;
      m.route = [Wp(p.x, cd, k), Wp(to, cd, 'c' + cd), Wp(to, mouthLine(sim.F), 's' + to)];
      m.at = 'inside'; m.wait = 0;
      if (fr && m.front !== fr.key) {
        if (sim.sent) { sim.sent[m.front] = (sim.sent[m.front] || 1) - 1; sim.sent[fr.key] = (sim.sent[fr.key] || 0) + 1; }
        m.front = fr.key;
      }
    });
    event(sim, 'flank', p.key, 'Along the cross street, at their backs');
  }
  /** The street a broken street's column can take in the rear: the nearest still held (its post standing, or
   *  its barricade), or none. */
  function flankTo(sim, p) {
    const held = x => { const q = sim.posts['post:' + x], b = sim.bars['post:' + x]; return !!q && !q.cleared && ((b && !b.broken) || sim.d.some(d => alive(d) && d.at === 'post' && d.front === q.key)); };
    return sim.streets.filter(x => x !== p.x && held(x)).sort((a, b) => Math.abs(a - p.x) - Math.abs(b - p.x))[0];
  }
  // A barricade gone round: the storm below it back to the ring road and up the nearest street not barred
  // (else the nearest), and those still to come in by its way after them (goIn).
  function round(sim, b) {
    const barred = x => { const o = sim.bars['post:' + x]; return o && !o.broken ? 1 : 0; };
    const to = sim.streets.filter(x => x !== b.sx).sort((p, q) => barred(p) - barred(q) || Math.abs(p - b.sx) - Math.abs(q - b.sx))[0];
    if (to == null) return;
    b.answered = true; b.round = to;
    const fr = Object.values(sim.fronts).find(f => f.street === to);
    sim.a.forEach(m => {
      if (!alive(m) || m.lane !== 's' + b.sx || (m.at !== 'inside' && m.at !== 'street') || !m.p || m.p.d > b.d + 0.5) return;
      m.route = [Wp(b.sx, RING, 's' + b.sx), Wp(to, RING, 'ring'), Wp(to, mouthLine(sim.F), 's' + to)];
      m.at = 'inside'; m.wait = 0;
      if (fr && m.front !== fr.key) {   // (counted to the way he now goes in by)
        if (sim.sent) { sim.sent[m.front] = (sim.sent[m.front] || 1) - 1; sim.sent[fr.key] = (sim.sent[fr.key] || 0) + 1; }
        m.front = fr.key;
      }
    });
  }
  // the first of a list sorted by c with c > v
  function firstAbove(list, v) { let lo = 0, hi = list.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].c > v) hi = mid; else lo = mid + 1; } return lo; }
  // In together, the column's head first: up to the mouth, onto the forum's edge, toward its line.
  function intoTheForum(sim, list, D) {
    const F = sim.F, M = mouthLine(F);
    const Fb = forumBlocks(F, D.filter(d => d.at === 'forum').length, D.filter(d => d.at === 'horse').length, 0, 0, 0, 0, sim.line), line = Fb.front != null ? Fb.front - 1.3 : F.d0 + 4;
    list.sort((p, q) => q.p.d - p.p.d).forEach((f, k) => {
      const sx = +f.lane.slice(1), ex = intoForum(F, sx);
      f.at = 'forum'; f.inAt = sim.t + k * 0.001;
      f.route = [Wp(sx, M, f.lane), Wp(ex, M + 2), Wp(ex + (Fb.cx - ex) * 0.3, Math.max(M + 3, line))];
    });
  }
  // A front lost: its men fall back to hold its street at the forum's mouth (to the forum if it has none,
  // or it is broken; by another street if it is alight).
  function retire(sim, d) {
    if (d.at === 'forum' || d.at === 'horse' || d.at === 'post') return;
    const fr = d.front && sim.fronts[d.front], p = fr && sim.posts['post:' + fr.street], s0 = fr ? fr.street : 0;
    setOff(d);
    if (p && !p.cleared && !closed(sim, p.x)) { d.dest = 'post'; d.front = p.key; d.route = routeTo(sim, d, { to: 'post', sx: p.x }); p.manned = true; }
    else { const sx = closed(sim, s0) ? openStreet(sim, s0) : s0; d.dest = 'forum'; d.front = null; d.route = routeTo(sim, d, { to: 'forum', sx: sx == null ? s0 : sx }); }
  }

  // (the shooting, the battery, the walls' engines, fire in the streets, the omen's volley: siege-sim-shoot.js)
  const closed = (sim, sx) => sim.fires.some(fi => !fi.out && fi.sx === sx);   // (a street closed by fire)
  const openStreet = (sim, x) => sim.streets.filter(s => !closed(sim, s)).sort((p, q) => Math.abs(p - x) - Math.abs(q - x))[0];

  // ── The garrison's reserve ──────────────────────────────────────────────────
  function garrison(sim, A, D, dt, at) {
    if ((sim.sendCd -= dt) > 0) return;
    sim.sendCd = TUNE.send.every * (sim.aim === 'forum' && sim.ordered && sim.o.works.catapults.length ? 1 + TUNE.battery.hold : 1);   // (stones in the forum)
    // (the storm in the forum: the forum fights for itself, and those on their way across it come back)
    if (A.some(f => f.at === 'forum')) {
      D.forEach(d => { if (d.at === 'moving' && !d.lane && d.p.d >= mouthLine(sim.F) - 0.5) { d.at = 'forum'; d.route = null; d.front = null; delete d.dest; } });
      return;
    }
    if (sim.o.command === 'd') return;   // the reserve waits for the player's word (siege-sim-defend.js)
    const forum = D.filter(d => d.at === 'forum' && d.type !== 'cav');
    Object.values(sim.fronts).forEach(f => {
      if (f.taken || forum.length <= TUNE.send.keep) return;
      const threat = at(A, 'climb', f.key).length + at(A, 'walk', f.key).length + (f.key === 'gate' ? (f.hp <= 2 || f.open ? 6 : 0) : 0) + (f.kind === 'breach' ? at(A, 'foot', f.key).length : 0) + (f.bridge ? 6 : 0);
      if (!threat) return;
      const held = D.filter(d => d.front === f.key && (d.at === 'walk' || d.at === 'guard' || (d.at === 'moving' && d.dest !== 'forum'))).length;
      if (held >= TUNE.send.below) return;
      detach(sim, A, f, forum, Math.min(TUNE.send.detach, forum.length - TUNE.send.keep));
    });
    // the streets: a post the storm presses, fed from the forum while it holds
    Object.values(sim.posts).forEach(p => {
      if (forum.length <= TUNE.send.keep || !A.some(m => m.lane === 's' + p.x && (m.at === 'inside' || m.at === 'street'))) return;
      const held = D.filter(d => d.front === p.key && d.at === 'post').length, coming = D.filter(d => d.front === p.key && d.at === 'moving').length;
      if (!held || held + coming >= TUNE.send.below + 2) return;
      forum.splice(0, Math.min(TUNE.send.detach, forum.length - TUNE.send.keep)).forEach(d => toPost(sim, d, p));
    });
  }
  // n of the forum's men off to a front: onto its walk or into its guard — up its street's post instead with
  // the storm already in that street (none, its post broken), by another street where its own is alight.
  function detach(sim, A, f, forum, n) {
    const p = sim.posts['post:' + f.street], up = p && A.some(m => (m.at === 'down' || m.at === 'inside' || m.at === 'street') && streetOf(sim, m) === f.street);
    if (up && p.cleared) return;
    const sx = closed(sim, f.street) ? openStreet(sim, f.x) : f.street;
    if (!up && sx == null) return;
    forum.splice(0, n).forEach(d => {
      if (up) { toPost(sim, d, p); return; }
      setOff(d); d.front = f.key;
      d.dest = f.key === 'gate' || f.kind === 'breach' ? 'guard' : 'walk';
      d.route = routeTo(sim, d, { to: 'ring', sx, x: f.x, end: d.dest === 'guard' ? Wp(f.x, f.kind === 'breach' ? 1 : 2.5) : null });
    });
  }
  // The storm gathering at a broken street's mouth, none of it in the forum yet: the forum sallies — its
  // men nearest it — to throw it back and hold the street again (while it has the men for it); the storm
  // there stands to meet it (sallied, a while). (The player's, on the player's word: siege-sim-defend.js.)
  function sallies(sim, A, D) {
    if (sim.o.command === 'd' || A.some(f => f.at === 'forum')) return;
    const forum = D.filter(d => d.at === 'forum' && d.type !== 'cav');
    Object.values(sim.posts).forEach(p => {
      const at = A.filter(m => m.at === 'street' && m.lane === 's' + p.x);
      if (!p.cleared || !at.length || forum.length <= TUNE.send.keep || at.length > forum.length * TUNE.sally.ratio || sim.t - (p.sallyAt || -99) < TUNE.sally.every) return;
      p.sallyAt = sim.t;
      const n = Math.min(at.length + 6, TUNE.sally.most, forum.length - TUNE.send.keep);
      forum.sort((q, r) => Math.abs(q.x - p.x) - Math.abs(r.x - p.x)).splice(0, n).forEach(d => { toPost(sim, d, p); d.sally = true; });
      event(sim, 'sally', p.key, 'The garrison sallies at ' + (p.x === 0 ? 'the main street' : 'a street'));
    });
  }
  function toPost(sim, d, p) { setOff(d); d.dest = 'post'; d.front = p.key; d.route = routeTo(sim, d, { to: 'post', sx: p.x }); p.manned = true; }

  // ── The heart ───────────────────────────────────────────────────────────────
  // (siege-morale.md) How many of each of TUNE.heart's lines stand true now. (odds: a share of its points)
  function standing(sim, inForum, A, D) {
    const H = TUNE.heart, fr = Object.values(sim.fronts), po = Object.values(sim.posts), ba = Object.values(sim.bars), n = (list, test) => list.filter(test).length;
    const men = n(A, isIn);
    return { wall: n(fr, f => f.taken), gate: sim.fronts.gate.open ? 1 : 0, breach: sim.fronts.breach ? 1 : 0, mine: sim.fronts.breach ? 0 : n(fr, f => f.mined), bridge: n(fr, f => f.bridge && !f.taken),
      barDown: n(ba, b => b.broken), street: n(po, p => p.cleared), centre: inForum ? 1 : 0,
      thrown: n(fr, f => f.thrown), wreck: n(fr, f => f.wrecked && !f.open), barHeld: n(ba, b => b.holds && !b.broken), retaken: n(po, p => p.retaken),
      odds: clamp((A.length / Math.max(1, D.length) - 1) / (H.odds.full - 1), 0, 1) * Math.min(1, men / (H.odds.men * Math.max(1, sim.start.a))) };
  }
  // A way whose attack is failing (the HUD's 'held'): called out the first time, and again only after a while
  // (its reserve sent, and failing too).
  function waysThrownBack(sim, dt) {
    const H = TUNE.heart;
    if ((sim.heartCd -= dt) > 0) return;
    sim.heartCd = H.every;
    Object.values(sim.fronts).forEach(f => {
      const now = frontState(sim, f.key) === 'held';
      if (now && !f.thrown && (f.thrownAt == null || sim.t - f.thrownAt >= H.again)) {
        f.thrownAt = sim.t;
        event(sim, 'thrown', f.key, (f.key === 'gate' ? (f.open ? 'The gateway' : 'The gate') : f.kind === 'breach' ? 'The breach' : 'The ' + f.key + ' wall') + ' holds', 'thrown');
      }
      f.thrown = now;
    });
  }
  // The price of a man fallen outside the walls, by the storm's size; what it holds of TUNE.heart in step with it.
  function wallPrice(sim) { const N = TUNE.nerve; return N.small + (N.a - N.small) * clamp(((sim.start.a || 0) - N.from) / (N.to - N.from), 0, 1); }
  const ledger = sim => wallPrice(sim) / TUNE.nerve.a;
  /** Why a side's morale stands where it does, as [key, points]: its start, its losses, what the fight's state
   *  gives it (TUNE.heart's lines), the moments' surge still fading, what the day has worn away, its general's
   *  lift, the omen's rally. Their sum, between its floor and its roof, is its morale. */
  function nerveParts(sim, s) {
    const M = sim.mods, H = TUNE.heart, Sg = TUNE.sign, held = sim.o.command === 'd', N = TUNE.nerve, inShare = s === 'a' ? sim.fellIn / Math.max(1, sim.start.a) : 0;
    const parts = [['start', M.base[s]], ['losses', -(s === 'a' ? wallPrice(sim) : N.d) * (sim.share[s] - inShare)], ['lossesIn', -N.in * inShare]];
    Object.keys(sim.heart).forEach(k => { const p = H[k][s][0], v = sim.heart[k] * p * (s === 'a' && p > 0 ? ledger(sim) : 1); if (v) parts.push([k, v]); });
    parts.push(['surge', sim.surge[s]], ['worn', -sim.worn[s]], ['general', sim.restored[s] + (sim.genRallied[s] ? Sg.rally : 0)], ['omen', sim.rallied && held === (s === 'd') ? Sg.rally : 0]);
    return parts;
  }
  const roofOf = (sim, s) => Math.max(100, sim.mods.base[s]);

  // ── The end ─────────────────────────────────────────────────────────────────
  function judge(sim, dt) {
    const A = sim.a.filter(alive), D = sim.d.filter(alive);
    sim.share.a = 1 - A.length / Math.max(1, sim.start.a); sim.share.d = 1 - D.length / Math.max(1, sim.start.d);
    const inForum = A.some(f => f.at === 'forum'), inside = A.some(isIn);
    // (from each side's start as the omen left it, less what the weather and the omen's drain have worn away;
    // the omen's free rally, once, the first time the storm wavers)
    const M = sim.mods, Sg = TUNE.sign;
    if (sim.ordered) { sim.worn.a += M.wear.a * dt; sim.worn.d += M.wear.d * dt; sim.restored.a += M.restore.a * dt; sim.restored.d += M.restore.d * dt; }
    if (inForum && !sim.centreSaid) { sim.centreSaid = true; event(sim, 'centre', null, 'The storm is in the ' + sim.word.toLowerCase(), 'centre'); }
    waysThrownBack(sim, dt);
    const fade = Math.pow(0.5, dt / TUNE.heart.fade);
    sim.surge.a *= fade; sim.surge.d *= fade;
    sim.heart = standing(sim, inForum, A, D);
    const floorOf = s => Math.min(M.floor[s], roofOf(sim, s));   // (Veteran Resolve; Unbreakable, its start)
    const nerve = s => { const sum = nerveParts(sim, s).reduce((t, p) => t + p[1], 0), steady = sum - Math.min(0, sim.surge[s]); return clamp(steady > 0 ? Math.max(sum, 1) : sum, floorOf(s), roofOf(sim, s)); };   // (a moment's blow alone breaks no one: what stays does)
    const held = sim.o.command === 'd';   // (the omen's rally the omen's side's)
    sim.morale.a = nerve('a');
    sim.morale.d = nerve('d');
    const wavers = held ? sim.morale.d : sim.morale.a;
    if (M.rally && !sim.rallied && wavers > 0 && wavers < Sg.waver) {
      sim.rallied = true; sim.morale.a = nerve('a'); sim.morale.d = nerve('d');
      event(sim, 'omen', null, held ? 'The gods rally the garrison' : 'The gods rally the storm');
    }
    // (Fury of Battle: once, the first time his side wavers)
    ['a', 'd'].forEach(s => {
      if (M.genRally[s] && !sim.genRallied[s] && sim.morale[s] > 0 && sim.morale[s] < Sg.waver) {
        sim.genRallied[s] = true; sim.morale.a = nerve('a'); sim.morale.d = nerve('d');
        event(sim, 'omen', null, (s === 'a') === held ? (s === 'a' ? 'Their general rallies the storm' : 'Their general rallies the garrison') : (s === 'a' ? 'Your general rallies the storm' : 'Your general rallies the garrison'));
      }
    });
    sim.phase = inForum ? 'forum' : inside ? 'streets' : 'walls';
    const fa = A.filter(f => f.at === 'forum').length, fd = D.filter(f => f.at === 'forum' || f.at === 'horse').length;
    if (fa && !fd) sim.hold += dt; else sim.hold = Math.max(0, sim.hold - 2 * dt);
    const assaulting = f => f.role !== 'archers' && f.role !== 'horse' && f.role !== 'reserve';
    // every assault spent: over at once with no reserve left, or once a reserve has waited unsent a while
    const idle = sim.ordered && sim.t > 5 && !A.some(f => assaulting(f) && f.at !== 'field');
    sim.idle = idle ? (sim.idle || 0) + dt : 0;
    const spent = idle && (!A.some(f => f.role === 'reserve') || sim.idle >= TUNE.idle);
    if (sim.hold >= TUNE.hold) end(sim, true, 'The ' + sim.word.toLowerCase() + ' is held — the town is taken');
    else if (!D.length || sim.morale.d <= 0) end(sim, true, 'The garrison breaks and runs');
    else if (sim.morale.a <= 0) end(sim, false, 'The assault breaks');
    else if (spent && !inside) end(sim, false, 'Every assault is spent');
    else if (sim.t >= TUNE.limit) end(sim, false, 'The day is spent — the storm is called off');
  }
  function end(sim, win, why, marchOut) {
    if (sim.over) return;
    sim.over = { win, why, t: sim.t };
    // the town taken, its garrison's men still standing run (fled: lost to it, not dead) — but those marched
    // out by the player's Abandon (siege-sim-defend.js)
    if (win && !marchOut) sim.d.forEach(d => { if (alive(d)) d.at = 'fled'; });
    event(sim, 'end', null, why);
  }

  // ── Orders ──────────────────────────────────────────────────────────────────
  function order(sim, what, arg) {
    if (sim.over) return;
    sim.sent = sim.sent || {};
    const tally = (f, k) => { sim.sent[f.front] = (sim.sent[f.front] || 0) + k; };
    if (what === 'storm') { sim.ordered = true; sim.a.forEach(f => { if (f.front && f.role !== 'reserve') { f.go = true; tally(f, 1); } }); if (sim.mods.volley) K.volley(sim); }
    else if (what === 'reserve') {
      // the reserve's group nearest that front goes (the other waits for its own order) — the foot before
      // the archers
      const waiting = sim.a.filter(f => alive(f) && f.role === 'reserve' && f.at === 'field'), fx = sim.fronts[arg].x;
      if (!waiting.length) return;
      const arc = f => (sim.groups[f.group].key === 'archers' ? 1 : 0);
      const gi = waiting.slice().sort((p, q) => arc(p) - arc(q) || Math.abs(sim.groups[p.group].x - fx) - Math.abs(sim.groups[q.group].x - fx))[0].group;
      sim.sent[arg] = sim.a.filter(f => alive(f) && f.front === arg).length;   // a fresh attack: counted from now
      waiting.forEach(f => { if (f.group === gi) { f.front = arg; f.role = 'reserve-sent'; f.go = true; tally(f, 1); } });
    }
    else if (what === 'pullback') sim.a.forEach(f => { if (alive(f) && f.front === arg && (f.at === 'march' || f.at === 'foot' || f.at === 'climb')) { tally(f, -1); f.at = 'field'; f.go = false; f.front = null; f.role = 'reserve'; } });
    else if (what === 'pullout') { sim.pulledOut = true; end(sim, false, 'You pull out of the storm'); }
    else if (what === 'battery') sim.aim = AIMS.indexOf(arg) >= 0 ? arg : 'walls';
    else if (what === 'stormit' && sim.bars[arg]) sim.bars[arg].answered = true;
    else if (what === 'round' && sim.bars[arg]) round(sim, sim.bars[arg]);
    else if (what === 'flank' && sim.posts[arg]) flank(sim, sim.posts[arg]);
    else if (K.holdOrder) K.holdOrder(sim, what, arg);   // the garrison's, when the player holds the walls (siege-sim-defend.js)
  }
  /** What the storm cost, by kind: { a, d } of { heavy, light, cav, arc } lost (figures). */
  function losses(sim) {
    const by = list => countBy(list.filter(f => !alive(f)));
    return { a: by(sim.a), d: by(sim.d) };
  }
  /** A front's state for the HUD: 'wait' (none at it yet), 'worked', 'held' (its attack failing: under
   *  half the men sent to it left, it not won), 'won' (a wall taken, the gate or a breach open and clear). */
  function frontState(sim, key) {
    const f = sim.fronts[key], A = sim.a.filter(m => alive(m) && m.front === key);
    const guarded = sim.d.some(d => alive(d) && d.front === key && (d.at === 'guard' || d.at === 'walk'));
    if (f.taken || (f.open && !guarded)) return 'won';
    const sent = (sim.sent && sim.sent[key]) || 0, at = A.filter(m => m.at !== 'field' && m.at !== 'march').length;
    if (!sim.ordered || (!at && (A.length || !sent))) return 'wait';   // (still coming; or none sent, or gone to another way)
    return sent && A.length < sent * 0.5 ? 'held' : 'worked';
  }

  window.II = window.II || {};
  /** The walls' arrows still flying in a storm (0.3–1): what the works and the ballistae left of the walls
   *  there are (a siege context's wallFireFort of its baseFort), less as the battery has damaged them (its
   *  wallDamage, else its breachProgress). */
  const wallFire = sc => (sc && sc.baseFort ? clamp((sc.wallFireFort != null ? sc.wallFireFort : sc.baseFort) / sc.baseFort * (1 - TUNE.batter * Math.min(1, sc.wallDamage != null ? sc.wallDamage : (sc.breachProgress || 0) / 100)), 0.3, 1) : 1);

  // the model's kit, for siege-sim-shoot.js (which adds its shoot, engines, fires and volley to it)
  const K = { TUNE, RING, alive, kill, toll, event, pick, postLine, closed, detach, retire, toPost, setOff, routeTo, end, rnd, shuffle };
  II.siegeSim = Object.assign(II.siegeSim || {}, { kit: K, TUNE, RING, AIMS, wallFire, barricadeAt, flankTo, assign, queueFiles, guardFiles, beast, paceOf, create, step, order, losses, alive, frontState, nerveParts, roofOf, streetFor, slot, forumBlocks });
})();

;
// js/siege-sim-shoot.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-sim-shoot.js — the storm's model (siege-sim.js), its shooting: the walls' archers at the men coming
// at them, the storm's at the walk's men behind their parapet, a flat-roofed town's from its roofs; the
// battery where it is aimed (ballistae sweeping the walk, catapults the towers' tops, stones into the forum);
// the walls' engines in their towers (walls 3); fire in the streets; the omen's extra volley. As the weather
// and the omen have the arrows (sim.mods). No drawing; a few shots recorded for the view to fly.
// Load order: after siege-sim.js (its kit: these join it), before siege-battle-view.js. Public surface: none of
// its own (II.siegeSim.kit).
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const K = II.siegeSim.kit, { TUNE, RING, alive, kill, toll, event, pick, postLine, closed, rnd, shuffle } = K;   // (rnd, shuffle: the battle's seed, X9)

  // ── Shooting ────────────────────────────────────────────────────────────────
  function shoot(sim, A, D, dt, at) {
    const o = sim.o, fr = sim.fronts;
    const wallArc = D.filter(d => (d.at === 'walk' || d.at === 'tower') && d.type === 'arc');
    const exposed = A.filter(f => f.at === 'march' || f.at === 'foot' || f.at === 'climb');
    const screened = A.filter(f => f.at === 'field' && f.role === 'archers');
    // the walls' arrows: at the men coming at them, else at the archers behind their mantlets
    // (each stretch's archers at the men coming at it; the rest, and the towers', at whoever is nearest)
    const rate = TUNE.shoot * (o.wallFire == null ? 1 : o.wallFire) * sim.mods.arrows.d * dt, mix = shuffle;
    let spare = 0;
    Object.values(fr).forEach(f => {
      const mine = wallArc.filter(d => d.front === f.key && d.at === 'walk'), at_ = exposed.filter(m => m.front === f.key);
      if (!mine.length) return;
      if (at_.length) { toll(sim, 'arrows:' + f.key, mine.length * rate, mix(at_), 'arrow'); shot(sim, mine, at_, 'd'); } else spare += mine.length;
    });
    spare += wallArc.filter(d => d.at === 'tower' || !d.front).length;
    if (exposed.length) { toll(sim, 'arrows:a', spare * rate, mix(exposed), 'arrow'); shot(sim, wallArc, exposed, 'd'); }
    else if (screened.length) { toll(sim, 'arrows:a', spare * rate * TUNE.cover.mantlet, mix(screened), 'arrow'); shot(sim, wallArc, screened, 'd'); }
    // yours: at the walk's men behind their parapet, the climbed fronts first; the towers' tops
    const myArc = A.filter(f => f.at === 'field' && f.role === 'archers' && sim.ordered);
    const walk = D.filter(d => d.at === 'walk'), tops = D.filter(d => d.at === 'tower');
    const hot = walk.filter(d => d.front && (fr[d.front].bridge || at(A, 'climb', d.front).length || at(A, 'walk', d.front).length));
    if (myArc.length && (walk.length || tops.length)) {
      const pool = hot.length ? hot : walk.length ? walk : tops;
      toll(sim, 'arrows:d', myArc.length * TUNE.shoot * sim.mods.arrows.a * (pool === tops ? TUNE.cover.tower : TUNE.cover.walk) * dt, shuffle(pool), 'arrow');
      shot(sim, myArc, pool, 'a');
    }
    // the roofs' archers: at the storm's men in their street below and on the ring road by it
    const roofs = {};
    D.forEach(d => { if (d.at === 'roof' && d.front) (roofs[d.front] = roofs[d.front] || []).push(d); });
    Object.keys(roofs).forEach(k => {
      const sx = sim.posts[k].x, men = A.filter(m => (m.at === 'inside' || m.at === 'street') && m.p && Math.abs(m.p.x - sx) <= TUNE.roof.reach && m.p.d > RING - 1 && m.p.d < sim.F.d0);
      if (!men.length) return;
      toll(sim, 'roof:' + k, roofs[k].length * TUNE.shoot * TUNE.roof.rate * sim.mods.arrows.d * dt, mix(men), 'arrow');
      shot(sim, roofs[k], men, 'd');
    });
    // the battery where it is aimed (sim.aim): ballistae sweep the walk, catapults the towers' tops (else
    // the walk) — along the walls, or the aimed stretch's first (anywhere once it is cleared); into the forum,
    // stones among its garrison while the ballistae keep the gate's stretch
    // (a few of their shots recorded, by engine, for the view to fly)
    const nB = o.works.ballistae.length, nC = o.works.catapults.length, ax = aimX(sim);
    const first = (...ls) => ls.find(l => l.length) || [];
    const bWalk = sim.aim === 'walls' ? walk : first(near(walk, ax == null ? 0 : ax), walk);
    if (sim.ordered && nB && bWalk.length) {
      toll(sim, 'bolts', nB * TUNE.ballista * dt, mix(bWalk), 'bolt');
      if (rnd() < nB * 0.25 * dt) sim.shots.push({ t: sim.t, kind: 'bolt', n: Math.floor(rnd() * nB), to: pick(bWalk) });
    }
    const forum = sim.aim === 'forum' ? D.filter(d => d.at === 'forum' || d.at === 'horse' || d.at === 'post') : [];
    const cPool = sim.aim === 'forum' ? forum : sim.aim === 'walls' ? first(tops, walk) : first(near(tops, ax), near(walk, ax), tops, walk);
    if (sim.ordered && nC && cPool.length) {
      toll(sim, 'stones', nC * TUNE.catapult * (sim.aim === 'forum' ? TUNE.battery.forum : 1) * dt, mix(cPool), 'stone');
      if (rnd() < nC * 0.12 * dt) sim.shots.push({ t: sim.t, kind: 'stone', n: Math.floor(rnd() * nC), to: pick(cPool) });
    }
  }
  // The battery's aim along the wall (m; null: the walls, or the forum) and the men within its reach.
  const aimX = sim => (sim.aim === 'gate' ? 0 : sim.aim === 'left' || sim.aim === 'right' ? sim.fronts[sim.aim].x : null);
  const near = (list, x) => list.filter(d => Math.abs(d.x - x) <= TUNE.battery.zone);
  // The walls' engines (walls 3): the battery at them first; each loosing at the works coming at the walls,
  // else at the men at its stretch's foot. A work struck enough is lost: the ram smashed (the gate's axes
  // take up its work where it left it), a tower wrecked before its bridge is down (its party to ladders).
  function engines(sim, A, dt) {
    const E = TUNE.engines, W = sim.o.works, live = sim.engines.filter(e => e.on);
    if (!live.length || !sim.ordered) return;
    const ex = sim.aim === 'walls' ? null : sim.aim === 'forum' ? 0 : aimX(sim);
    if (rnd() < ((sim.aim === 'forum' ? 0 : W.catapults.length * E.catapult) + W.ballistae.length * E.ballista) * dt) {
      const e = ex == null ? pick(live) : live.slice().sort((p, q) => Math.abs(p.x - ex) - Math.abs(q.x - ex))[0]; e.on = false;
      event(sim, 'silenced', null, 'An engine on ' + (sim.o.command === 'd' ? 'your' : 'their') + ' towers is silenced');
      sim.shots.push({ t: sim.t, kind: W.catapults.length ? 'stone' : 'bolt', n: 0, to: { x: e.x, d: -1.2, h: sim.o.S.THm - 3, ph: 0.5 } });
    }
    const fr = sim.fronts, g = fr.gate, near = (list, x) => list.sort((p, q) => Math.abs(p.x - x) - Math.abs(q.x - x))[0];
    live.forEach(e => {
      if (!e.on || (e.cd -= dt) > 0) return;
      e.cd = E.every;
      const rolling = Object.values(fr).filter(f => f.kind === 'tower' && !f.bridge && f.towerAt > 0);
      const ram = g.kind === 'ram' && !g.open && A.some(m => m.front === 'gate' && m.at === 'foot');
      const work = rolling.length ? near(rolling, e.x) : ram ? g : null;
      if (work) {
        sim.shots.push({ t: sim.t, kind: 'wbolt', n: e.n, to: work === g ? { x: 0, d: -2.2, h: 1.2, ph: 0.5 } : { x: work.x, d: -22 + 19.6 * work.towerAt, h: 5, ph: 0.5 } });
        if (rnd() < E.hit && (work.dmg = (work.dmg || 0) + 1) >= (work === g ? E.ram : E.tower)) wreck(sim, work);
        return;
      }
      const f = near(Object.values(fr).filter(f => !f.taken), e.x), men = A.filter(m => m.front === f.key && (m.at === 'foot' || m.at === 'climb' || m.at === 'march'));
      if (!men.length) return;
      const m = pick(men);
      sim.shots.push({ t: sim.t, kind: 'wbolt', n: e.n, to: m });
      if (rnd() < E.kill) kill(sim, m, 'bolt');
    });
  }
  function wreck(sim, f) {
    f.wrecked = true;
    if (f.key === 'gate') {
      const R = TUNE.gate.ram, X = TUNE.gate.axes;
      Object.assign(f, { kind: 'axes', hp: Math.max(1, Math.round(f.hp / R.blows * X.blows)) });
      f.cd[0] = X.every;
      event(sim, 'wreck', 'gate', 'The ram is smashed — axes to the gate', 'wreck');
    } else {
      Object.assign(f, { kind: 'ladders', cd: [0, 0] });
      event(sim, 'wreck', f.key, 'The tower is wrecked — up the ladders', 'wreck');
    }
  }
  // Fire in the streets (siege-v2.md §15f): the battery aimed into the forum, now and then a stone falls short
  // among the houses along a way's street between its first cross street and its post and sets one alight —
  // its stretch of the street closed to both sides (no passing) until it burns out, gutted; the men on the
  // roofs either side of that stretch burn with it. (only a house whose stretch none stand in)
  const streetName = x => (x === 0 ? 'the main street' : x < 0 ? 'the left street' : 'the right street');
  function fires(sim, dt) {
    const T = TUNE.fire, nC = sim.o.works.catapults.length;
    sim.fires.forEach(fi => { if (!fi.out && sim.t - fi.t >= T.burn) { fi.out = true; event(sim, 'fire', fi.key, 'The fire in ' + streetName(fi.sx) + ' burns out'); } });
    if (sim.aim !== 'forum' || !sim.ordered || !nC || sim.fires.filter(fi => !fi.out).length >= T.most || rnd() >= nC * T.rate * dt) return;
    const men = sim.a.concat(sim.d).filter(m => alive(m) && m.p), spots = [];
    (sim.o.S.lots || []).forEach(L => {
      if (sim.burnt.has(L) || L.d < sim.cross + 1 || L.d + L.dep > postLine(sim.F) + 0.5) return;
      sim.streets.forEach(sx => {
        const hw = sx === 0 ? 3.5 : 3;
        if (!(L.x >= sx + hw - 1 && L.x - (sx + hw) < 3) && !(L.x + L.w <= sx - hw + 1 && (sx - hw) - (L.x + L.w) < 3)) return;
        if (men.some(m => Math.abs(m.p.x - sx) < hw + 0.5 && m.p.d > L.d - 1 && m.p.d < L.d + L.dep + 1)) return;
        spots.push({ L, sx });
      });
    });
    if (!spots.length) return;
    const { L, sx } = pick(spots);
    sim.burnt.add(L);
    sim.fires.push({ L, sx, key: 'post:' + sx, d0: L.d, d1: L.d + L.dep, t: sim.t, out: false });
    sim.d.forEach(d => { if (alive(d) && d.at === 'roof' && d.front === 'post:' + sx && d.d > L.d - 1 && d.d < L.d + L.dep + 1) kill(sim, d, 'fire'); });   // (on its roof and those across the street from it)
    sim.shots.push({ t: sim.t, kind: 'stone', n: Math.floor(rnd() * nC), to: { x: L.x + L.w / 2, d: L.d + L.dep / 2, h: 4, ph: 0.5 } });
    event(sim, 'fire', 'post:' + sx, 'A house is alight — ' + streetName(sx) + ' is closed');
  }
  // The omen's extra volley: as the storm is ordered, each of its archers looses at the men on the walls,
  // a chance to strike one down behind his parapet (as the weather and the omen have its arrows)
  function volley(sim) {
    if (sim.o.command === 'd') {
      // the omen the garrison's (siege-sim-defend.js): the walls' archers' extra volley, on the storm as it comes
      const bows = sim.d.filter(d => alive(d) && d.type === 'arc' && (d.at === 'walk' || d.at === 'tower')), men = sim.a.filter(alive);
      if (!bows.length || !men.length) return;
      toll(sim, 'volley', bows.length * TUNE.sign.volley * sim.mods.arrows.d, shuffle(men), 'arrow');
      for (let i = 0; i < Math.min(16, bows.length); i++) sim.shots.push({ t: sim.t, kind: 'arrow', side: 'd', from: pick(bows), to: pick(men) });
      event(sim, 'omen', null, 'The omen\'s volley falls on the storm');
      return;
    }
    const arc = sim.a.filter(f => alive(f) && f.role === 'archers'), walls = sim.d.filter(d => alive(d) && (d.at === 'walk' || d.at === 'tower'));
    if (!arc.length || !walls.length) return;
    toll(sim, 'volley', arc.length * TUNE.sign.volley * sim.mods.arrows.a, shuffle(walls), 'arrow');
    for (let i = 0; i < Math.min(16, arc.length); i++) sim.shots.push({ t: sim.t, kind: 'arrow', side: 'a', from: pick(arc), to: pick(walls) });
    event(sim, 'omen', null, 'The omen\'s volley falls on the walls');
  }
  // a few arrows to draw for a volley (siege-battle-view.js flies them)
  function shot(sim, from, to, side) {
    if (!from.length || !to.length || rnd() > 0.35) return;
    sim.shots.push({ t: sim.t, kind: 'arrow', side, from: pick(from), to: pick(to) });
  }

  Object.assign(K, { shoot, engines, fires, volley });
})();

;
// js/siege-sim-defend.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-sim-defend.js — the storm's model (siege-sim.js) when the player holds the walls (sim.o.command 'd',
// live-defence.md §9): the garrison's orders — Reinforce, Fall back, Sally, Abandon — which the model otherwise
// gives itself (the reserve waits for them: it never feeds the fronts unbidden here), what each may answer as
// the fight stands, and the AI's answers for the storm: its reserve as the fit's harness sends it. No drawing.
// Load order: after siege-sim.js (its kit: these join it), before siege-battle-view.js. Public surface:
// II.siegeSim.hold.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const K = II.siegeSim.kit, { TUNE, alive, event, detach, retire, toPost, setOff, routeTo, end } = K;
  // Reinforce is offered where men are short, not wherever the storm is: heaped on a wall holding well they only
  // bleed the reserve (a scripted player answering everything fared worse than none: live-defence.md §10).
  const short = () => TUNE.send.short;

  const forumOf = sim => sim.d.filter(d => alive(d) && d.at === 'forum' && d.type !== 'cav');
  /** The men in reserve, in the forum. */
  const reserve = sim => forumOf(sim).length;
  /** A front's men where they hold it: its walk and its guard. */
  const holding = (sim, key) => sim.d.filter(d => alive(d) && d.front === key && (d.at === 'walk' || d.at === 'guard')).length;
  const coming = (sim, key) => sim.d.filter(d => alive(d) && d.front === key && d.at === 'moving').length;
  /** Is the storm at this front? On or climbing to its walk; at its gate or in its breach; its tower nearly there. */
  function attacked(sim, f) {
    if (f.taken) return false;
    const at = sim.a.filter(m => alive(m) && m.front === f.key);
    if (at.some(m => m.at === 'climb' || m.at === 'walk')) return true;
    if (f.key === 'gate' || f.kind === 'breach') return at.some(m => m.at === 'foot');
    return !!f.bridge || f.towerAt > 0.6;
  }
  /** The storm pressing a street's post: its column up the lane. */
  const pressed = (sim, p) => sim.a.some(m => alive(m) && m.lane === 's' + p.x && (m.at === 'inside' || m.at === 'street'));
  const heldBy = (sim, p) => sim.d.filter(d => alive(d) && d.front === p.key && d.at === 'post').length;
  const gathered = (sim, p) => sim.a.filter(m => alive(m) && m.at === 'street' && m.lane === 's' + p.x);

  /** What may be answered now: { fronts: { key: { send, back } }, posts: { key: { send, back, sally } } }. */
  function answers(sim) {
    const n = reserve(sim), out = { fronts: {}, posts: {} };
    Object.values(sim.fronts).forEach(f => {
      if (!attacked(sim, f)) return;
      const men = holding(sim, f.key);
      out.fronts[f.key] = { send: n > 0 && men + coming(sim, f.key) < short(), back: men > 0 };
    });
    const inForum = sim.a.some(f => alive(f) && f.at === 'forum');
    Object.values(sim.posts).forEach(p => {
      const men = heldBy(sim, p);
      if (p.cleared) {
        if (!inForum && gathered(sim, p).length && n > 0 && sim.t - (p.sallyAt || -99) >= TUNE.sally.every) out.posts[p.key] = { sally: true };
      } else if (pressed(sim, p)) out.posts[p.key] = { send: n > 0 && men + coming(sim, p.key) < short(), back: men > 0 };
    });
    return out;
  }

  // ── The orders ──────────────────────────────────────────────────────────
  // A front's or a post's Reinforce: a detachment from the forum, as the garrison sends one of itself.
  function send(sim, key) {
    const forum = forumOf(sim), n = Math.min(TUNE.send.detach, forum.length), f = sim.fronts[key], p = sim.posts[key];
    if (!n) return;
    if (p) forum.splice(0, n).forEach(d => toPost(sim, d, p));
    else if (f && !f.taken) detach(sim, sim.a.filter(alive), f, forum, n);
  }
  // Fall back: a front's men to its street's post, in order; a post's to the forum — the street given up.
  function fallBack(sim, key) {
    const p = sim.posts[key];
    if (p) {
      sim.d.filter(d => alive(d) && d.front === key && (d.at === 'post' || d.at === 'moving')).forEach(d => {
        setOff(d); d.dest = 'forum'; d.front = null; d.route = routeTo(sim, d, { to: 'forum', sx: p.x });
      });
      p.cleared = true;
      return;
    }
    sim.d.filter(d => alive(d) && d.front === key && (d.at === 'walk' || d.at === 'guard' || d.at === 'moving')).forEach(d => retire(sim, d));
  }
  // The forum's men nearest a broken street strike the storm gathered at its mouth (the model's own sally).
  function sally(sim, key) {
    const p = sim.posts[key], forum = forumOf(sim);
    if (!p || !forum.length) return;
    p.sallyAt = sim.t;
    const n = Math.min(gathered(sim, p).length + 6, TUNE.sally.most, forum.length);
    forum.sort((q, r) => Math.abs(q.x - p.x) - Math.abs(r.x - p.x)).splice(0, n).forEach(d => { toPost(sim, d, p); d.sally = true; });
    event(sim, 'sally', p.key, 'You sally at ' + (p.x === 0 ? 'the main street' : 'a street'));
  }
  K.holdOrder = (sim, what, arg) => {
    if (sim.o.command !== 'd') return;
    if (what === 'send') send(sim, arg);
    else if (what === 'fallback') fallBack(sim, arg);
    else if (what === 'sally') sally(sim, arg);
    else if (what === 'abandon') end(sim, true, 'You abandon the town', true);
  };

  // ── The storm's AI ──────────────────────────────────────────────────────
  // Its reserve as the storm's fit is measured with (siege-v2.md §14k): a way in at 25 s, the gate next; the
  // archers, once the walls are clear, by a way won. A barricade unanswered is stormed, as ever.
  K.aiAttack = sim => {
    if (!sim.ordered || sim.t <= 25 || sim.t < (sim.aiAt || 0)) return;
    sim.aiAt = sim.t + 2;
    const SIM = II.siegeSim, keys = Object.keys(sim.fronts), sent = sim.aiSent || 0;
    if (!sim.a.some(f => alive(f) && f.role === 'reserve' && f.at === 'field')) return;
    if (sent < 2) SIM.order(sim, 'reserve', sent ? 'gate' : keys.find(k => k !== 'gate'));
    else if (sim.archersFree) SIM.order(sim, 'reserve', keys.find(k => SIM.frontState(sim, k) === 'won') || 'gate');
    else return;
    sim.aiSent = sent + 1;
  };

  II.siegeSim.hold = { reserve, holding, coming, heldBy, short, attacked, answers };
})();

;
// js/siege-battle-defend.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-battle-defend.js — the storm's cards when the player holds the walls (battle o.defending, live-defence.md §9;
// their deck: siege-battle-hud.js): each way's men and their work on it, in red; at Stand to its men moved to and
// from the reserve (B.redeploy stands the garrison anew); in the fight the answers rising from it: Reinforce,
// Fall back, Sally (the orders: siege-sim-defend.js).
// Load order: after siege-sim-defend.js, before siege-battle-hud.js. Public surface: II.siegeHold.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const STEP = 5;   // men a tap moves at Stand to
  const H = () => II.siegeSim.hold;
  const guardOf = (sim, key) => sim.d.filter(d => d.at === 'guard' && d.front === key).length;
  const THEIR = { ram: 'Their ram', axes: 'Their axes', fire: 'Their fire', tower: 'Their tower', ramp: 'Their ramp', ladders: 'Their ladders', mine: 'Their mine', breach: 'The breach' };

  /** A way's card, holding: your men on it; their work; lost, its street's men if they still hold it. */
  function card(B, key, kit) {
    const sim = B.sim, f = sim.fronts[key], HH = H(), men = HH.holding(sim, key), attacked = HH.attacked(sim, f);
    const I = { foe: true, name: kit.NAME[key], men, on: kit.stageOf(sim, key) };
    if (!sim.ordered) {
      Object.assign(I, { s: 'wait', work: f.open && key === 'gate' ? 'Gate broken' : THEIR[f.kind], track: false });
      if (key !== 'breach') I.stepper = { less: key === 'gate' ? guardOf(sim, key) > 0 : men > 0, more: HH.reserve(sim) > 0 };
      return I;
    }
    const p = sim.posts['post:' + f.street], street = p && HH.heldBy(sim, p);
    if (f.taken || (f.open && !men)) {
      I.s = 'lost'; I.men = street || 0; I.stamp = [f.taken ? 'Lost' : 'Broken', 'bad'];
      Object.assign(I, kit.streetOf(sim, f) || { work: street ? 'Holding its street' : p && p.cleared ? 'Street lost' : 'Falling back' });
      return I;
    }
    I.s = attacked ? (men + HH.coming(sim, key) < HH.short() ? 'held' : 'worked') : 'wait';
    const W = kit.workOf(sim, key);
    I.meter = W.meter;
    const up = sim.a.filter(m => II.siegeSim.alive(m) && m.front === key && m.at === 'walk').length;
    I.work = up ? 'On the walk · ' + up + ' up' : f.open ? 'Gate broken' : f.bridge ? 'Their bridge is down' : f.wrecked ? (key === 'gate' ? 'Their axes' : 'Their ladders') : THEIR[f.kind] || W.work;
    if (key === 'gate' && f.kind === 'fire' && f.hp < II.siegeSim.TUNE.gate.fire.burn) I.work = 'Gate burning';
    if (f.open) I.stamp = [key === 'gate' ? 'Broken' : 'Breach', 'bad'];
    else if (I.s === 'held') I.stamp = ['Pressed', 'bad'];
    return I;
  }
  /** A way's answers, holding: its own, and (on the first way up it) its street's. */
  function asks(B, key) {
    const sim = B.sim, a = H().answers(sim), f = sim.fronts[key], out = [];
    const pair = (q, k, id) => { const btns = (q.send ? [['Reinforce', 'gold', 'cohors', 'send', k]] : []).concat(q.back ? [['Fall back', '', 'fornix', 'fallback', k]] : []); if (btns.length) out.push({ id, t: q.send ? 'held' : null, btns }); };
    if (a.fronts[key]) pair(a.fronts[key], key, 'a');
    if (Object.values(sim.fronts).find(q => q.street === f.street) === f) {
      const pk = 'post:' + f.street, q = a.posts[pk];
      if (q && q.sally) out.push({ id: 'p', btns: [['Sally', 'red', 'gladii', 'sally', pk]] });
      else if (q) pair(q, pk, 'p');
    }
    return out;
  }
  /** At Stand to: a tap on a way's − or +. They stand anew at once: the model and the view are made again,
   *  nothing having happened yet. */
  function step(B, key, sign) {
    B.st = B.st || {};
    B.st[key] = (B.st[key] || 0) + STEP * sign;
    B.redeploy(B.st);
    II.siegePlan.draw(B);
  }

  window.II = window.II || {};
  II.siegeHold = { card, asks, step };
})();

;
// js/siege-battle-plan.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-battle-plan.js — the storm's town plan, top right (split from siege-battle.js; css/siege-battle.css shows
// it at half its canvas): the town from above, both sides' men as dots, the window the camera shows.
// Load order: before siege-battle.js. Public surface: II.siegePlan.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const SS = () => II.siegeScene;
  const PLAN = { bw: 428, bh: 326 };   // (the plan's canvas)
  const climbable = B => B.phase === 'setup' || B.phase === 'fight' || B.phase === 'end';

  // The town plan: the wall and its towers, the three ways in, the main street and the avenues, the
  // forum ringed, the hill; both sides' men as dots; the window the camera shows.
  // The town plan, top right: the town from above — the land round it, the wall, its towers and gate and the
  // ways in, its streets, each house's roof in its people's colour (a burnt one charred), the forum paved, the
  // hill on its mound and its precinct; the men as dots in their colours, a street on fire; the camera's
  // window framed, what lies outside it dimmed. Laid out in 250 × 190 (sx, sy), drawn at twice the card's
  // size for the phone's screen; the town itself kept apart (B.planTown), drawn again as its houses burn
  // and its ways open.
  function drawPlan(B, windowOnly) {
    const face = B.plan.getContext('2d'), sim = B.sim, sx = x => 125 + x * 0.95, sy = d => 168 - d * 0.88;
    const gold = getComputedStyle(B.hud).getPropertyValue('--accent-gold-soft').trim() || '#d8b45a';
    // (the town and the men kept on a canvas of their own, laid down each frame under the camera's window: read back from the
    // graphics chip and put there again, it had held the page up twice a second)
    if (!windowOnly || !B.planBase) {
      if (!B.planBase) { B.planBase = document.createElement('canvas'); B.planBase.width = PLAN.bw; B.planBase.height = PLAN.bh; }
      const c = B.planBase.getContext('2d');
      const key = sim.burnt.size + ':' + sim.fires.filter(fi => !fi.out).length + ':' + !!sim.fronts.breach + ':' + !!sim.fronts.gate.open;
      if (!B.planTown || B.planKey !== key) { B.planKey = key; B.planTown = planTown(B, sx, sy); }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(B.planTown, 0, 0);
      c.setTransform(PLAN.bw / 250, 0, 0, PLAN.bh / 190, 0, 0);
      // the men: every other one, a dot in his side's colour ringed dark (the field below the wall pressed in)
      const col = side => ((typeof FACTION_DATA !== 'undefined' ? FACTION_DATA : {})[side === 'a' ? B.o.atk.fid : B.o.def.fid] || {}).dot || (side === 'a' ? '#c33' : '#33c');
      ['d', 'a'].forEach(side => {
        const cl = col(side);
        B.figs.forEach((f, i) => {
          if (f.side !== side || i % 2 || !II.siegeSim.alive(f)) return;
          const X = sx(f.x), Y = sy(f.d < 0 ? Math.max(-24, f.d * 0.5) : f.d);
          c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(X - 1.3, Y - 1.3, 2.6, 2.6);
          c.fillStyle = cl; c.fillRect(X - 0.8, Y - 0.8, 1.6, 1.6);
        });
      });
    }
    const c = face;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'copy'; c.drawImage(B.planBase, 0, 0); c.globalCompositeOperation = 'source-over';
    if (!climbable(B)) return;
    // the camera's window: what lies outside it dimmed, its frame
    c.setTransform(PLAN.bw / 250, 0, 0, PLAN.bh / 190, 0, 0);
    const top = sy((B.climb.wallY - B.y) / SS().PD), bot = sy((B.climb.wallY - B.y - B.o.height) / SS().PD);
    c.fillStyle = 'rgba(8,4,0,0.38)';
    c.fillRect(0, 0, 250, Math.max(0, top)); c.fillRect(0, bot, 250, Math.max(0, 190 - bot));
    c.strokeStyle = gold; c.lineWidth = 1.2; c.strokeRect(1.5, top, 247, bot - top);
    marks(B, c, sx, sy);
  }
  // Each way, its state's colour (a failing one pulsing); the battery's mark for as long as the field's lasts.
  const WAY_COL = { held: '#e0523a', lost: '#e0523a', won: '#ffe08a', worked: '#d8b45a', wait: '#a97f3c' };
  function marks(B, c, sx, sy) {
    const sim = B.sim, st = B.waySt || {}, pulse = Math.floor(performance.now() / 400) % 2;
    Object.values(sim.fronts).forEach(f => {
      const s = st[f.key] || 'wait', X = sx(f.x), Y = sy(-6);
      c.fillStyle = 'rgba(0,0,0,0.75)'; c.beginPath(); c.moveTo(X, Y - 4.6); c.lineTo(X + 4.6, Y); c.lineTo(X, Y + 4.6); c.lineTo(X - 4.6, Y); c.closePath(); c.fill();
      if (s === 'held' && pulse) return;
      c.fillStyle = WAY_COL[s]; c.beginPath(); c.moveTo(X, Y - 3.4); c.lineTo(X + 3.4, Y); c.lineTo(X, Y + 3.4); c.lineTo(X - 3.4, Y); c.closePath(); c.fill();
    });
    const k = II.siegeHud && !B.o.defending ? II.siegeHud.aimAlpha(B) : 0;
    if (!k) return;
    c.save();
    c.globalAlpha = k; c.strokeStyle = '#ff8a4c'; c.fillStyle = 'rgba(255,120,60,0.14)'; c.lineWidth = 1.2;
    const box = (x0, y0, x1, y1) => { c.fillRect(x0, y0, x1 - x0, y1 - y0); c.strokeRect(x0, y0, x1 - x0, y1 - y0); };
    if (sim.aim === 'forum') box(sx(sim.F.x0), sy(sim.F.d1), sx(sim.F.x0 + sim.F.w), sy(sim.F.d0));
    else if (sim.aim === 'walls') box(1.5, sy(1.5), 248.5, sy(-3.5));
    else { const x = sim.fronts[sim.aim].x, z = II.siegeSim.TUNE.battery.zone; box(sx(x - z), sy(1.5), sx(x + z), sy(-3.5)); }
    c.restore();
  }
  // The plan's town, its own canvas at the plan's backing size.
  function planTown(B, sx, sy) {
    const cv = document.createElement('canvas'); cv.width = PLAN.bw; cv.height = PLAN.bh;
    const c = cv.getContext('2d'), S = B.climb.S, Wk = B.climb.works, F = S.F, C = S.C, H = S.hill, T = II.siegeTown.kit, sim = B.sim;
    c.setTransform(PLAN.bw / 250, 0, 0, PLAN.bh / 190, 0, 0);
    const rect = (x0, d0, x1, d1, col) => { c.fillStyle = col; c.fillRect(sx(x0), sy(d1), (x1 - x0) * 0.95, (d1 - d0) * 0.88); };
    const st = T.ramp(C.fam, 'stone'), yard = T.ramp(C.fam, 'yard'), road = T.ramp(C.fam, 'road'), K = T.K.base;
    const roof = C.style === 'gal' ? K.thatch : C.roofArchers ? T.ramp(C.fam, 'plaster') : T.ramp(C.fam, 'tile');
    const cover = ((window.SIEGE_LANDS || {})[(B.S0.params.land || {}).kind] || {}).cover;
    const land = cover === 'sand' ? K.sand : cover === 'scrub' ? T.X.olive : K.grass;
    // the land round the town, the town's ground
    c.fillStyle = land[2]; c.fillRect(0, 0, 250, 190);
    rect(-300, 0, 300, T.DMAX, yard[1]);
    // its streets: the cross streets, the avenues, the main street to the forum
    c.fillStyle = road[3];
    S.cross.forEach(d => c.fillRect(0, sy(d + 2), 250, 4 * 0.88));
    S.av.forEach(a => c.fillRect(sx(a - 2.6), sy(T.DMAX), 5.2 * 0.95, sy(0) - sy(T.DMAX)));
    c.fillRect(sx(-3.5), sy(F.d0), 7 * 0.95, sy(0) - sy(F.d0));
    // each house's roof, its eaves' shadow before it; a burnt one charred
    S.lots.forEach(L => {
      rect(L.x, L.d - 0.9, L.x + L.w, L.d + L.dep - 0.9, roof[0]);
      rect(L.x, L.d, L.x + L.w, L.d + L.dep, sim.burnt.has(L) ? K.timber[0] : roof[L.r < 0.35 ? 3 : 2]);
    });
    // the forum paved
    rect(F.x0, F.d0, F.x0 + F.w, F.d1, road[4]);
    // the hill on its mound: its slopes, its top, its precinct and temple
    const turf = cover === 'sand' ? K.sand : cover === 'scrub' ? T.X.olive : K.grass, cx = (H.x0 + H.x1) / 2;
    rect(H.x0, H.d0 - 1, H.x1, H.d1 - 1, turf[0]);
    rect(H.x0, H.d0, H.x1, H.d1, turf[1]);
    rect(H.x0 + T.FLANK, H.d0 + T.BANK, H.x1 - T.FLANK, H.d1, turf[3]);
    if (C.style !== 'gal') rect(cx - 24, H.d0 + T.BANK, cx + 24, H.d1 - 1, st[3]);
    rect(cx - 11, H.d0 + 13, cx + 11, H.d0 + 27, C.style === 'gal' ? K.thatch[3] : st[4]);
    // a street on fire
    sim.fires.forEach(fi => { if (!fi.out) rect(fi.sx - 4, fi.d0, fi.sx + 4, fi.d1, '#e8702a'); });
    // the walls: the far one, then the near — its band, its towers, its gate; a breach
    rect(-300, T.DMAX - 1.5, 300, T.DMAX + 1, st[1]);
    rect(-300, -2.5, 300, 0.8, st[1]);
    rect(-300, -1.2, 300, 0.8, st[3]);
    S.towers.forEach(t => { rect(t - 3.8, -3.8, t + 3.8, 2.8, st[0]); rect(t - 3, -3, t + 3, 2, st[3]); });
    rect(-2.3, -2.5, 2.3, 0.8, sim.fronts.gate.open ? K.earth[1] : K.timber[2]);
    if (sim.fronts.breach) rect(sim.fronts.breach.x - 4, -2.5, sim.fronts.breach.x + 4, 0.8, K.earth[1]);
    c.setTransform(1, 0, 0, 1, 0, 0);
    return cv;
  }

  window.II = window.II || {};
  II.siegePlan = { PLAN, draw: drawPlan };
})();

;
// js/siege-battle-view.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-battle-view.js — the storm's fight drawn (docs/features/Implemented/siege-v2.md §14c–f): from the model's
// state (siege-sim.js) each frame, where each man should stand — his block on the field until his rank
// steps off, the queue at his way's foot (up a breach's rubble, a ramp), on his ladder by how far he has
// climbed, the lodgement on the wall-walk (its holders closing on it), down the stairs, in the streets
// where the model has him (across the street by his place in its column), in the forum facing the
// garrison's line — and he walks there; his frame: walking, striking and struck, drawing his bow, at
// ease, toppling as he falls. The works that move: the ram to the gate (striking at each blow, pushed
// aside once it opens), the fire laid to the gate (lit by its crew, gone with the gate), the siege towers
// rolling to the wall (their bridge down), the ladders raised when their party reaches the wall, the
// battery loosing (its arm thrown, its bolt gone), the wall breached when the mine is fired. The arrows,
// bolts and stones in flight.
// Positions are the figures' own x, d (m), h (m up), wall (drawn at the wall's face, siege-battle.js at()).
// Load order: after siege-sim.js, before siege-battle.js. Public surface: II.siegeView.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const SPEED = 1.3;                     // the view keeps up with the model's walking (× its speeds) …
  const CATCH = 6;                       // … and more, up to twice, as he falls this far (m) behind
  const FALL = 0.32;                     // s a man takes to topple (real time)
  const MAX_FLY = 140;                   // the most arrows, bolts and stones drawn in flight
  const lerp = (a, b, k) => a + (b - a) * k;
  const hash = k => { const h = Math.sin(k * 12.9898 + 78.233) * 43758.5453; return h - Math.floor(h); };
  const ART = () => II.siegeArt;
  const SIM = () => II.siegeSim;

  // ── The blocks men stand in ─────────────────────────────────────────────────
  // (shared with siege-battle.js's deployment, so the men start where the fight puts them)
  const slot = (...a) => SIM().slot(...a);
  // The gate's guard behind the gate across the main street, its rows into the town; the gate open, in its
  // gateway, its front rank in the arch. A breach's guard in the gap, on its sill, its rows behind it down
  // the rubble's inner side. (i of n as deployed, row by row; in the fight his file and rank — the model's)
  const GUARD = { shut: { files: 5, dx: 1.2, d: 2.5 }, open: { files: 4, dx: 1.15, d: -0.3 }, breach: { files: 6, dx: 1.1, d: 0.4 } };
  const sill = d => Math.max(0, ART().RUBBLE.sill * (1 - (d - 0.4) / 3));
  function guardAt(x, g, c, r) { const d = g.d + r * 1.3; return { x: x + c * g.dx, d, h: g === GUARD.breach ? sill(d) : 0 }; }
  const guardSlot = (i, n, open) => { const g = GUARD[open ? 'open' : 'shut']; return slot(i, n, g.files, 0, g.d, g.dx, 1.3); };
  function breachGuardSlot(x, i, n) { const g = GUARD.breach, p = slot(i, n, g.files, x, g.d, g.dx, 1.3); p.h = sill(p.d); return p; }
  // A street's post where it opens on the forum: across the street, its rows back toward the forum (the
  // model keeps them so: siege-sim.js streets()).
  const postSlot = (F, x, i, n, line) => slot(i, n, x === 0 ? 5 : 4, x, line != null ? line : F.d0 - 5, 1.2, 1.2);   // (line: behind its barricade)

  // How high a man stands at (x, d): up a breach's rubble outside and down its inner side, up a ramp.
  function hAt(V, x, d) {
    if (d > 3.6 || d < -10) return 0;
    const fr = Object.values(V.sim.fronts).find(f => (f.kind === 'breach' && Math.abs(f.x - x) < ART().RUBBLE.toe / 2 + 1) || (f.kind === 'ramp' && Math.abs(f.x - x) < 4));
    if (!fr) return 0;
    if (fr.kind === 'ramp') return d < 0 ? (V.S.WHm - 1) * (1 + d / 10) : 0;
    return d < 0 ? ART().rubbleH(d) : ART().RUBBLE.sill * (1 - d / 3.6);
  }
  // A man in the streets: where the model has him (m.p), across the street — or the ring road, or the leg
  // of open ground he is on — by his place in its column (m.lat).
  function inStreets(f) {
    const p = f.p, r = f.route && f.route[0], lat = f.lat || 0;
    const acrossX = r && !r.lane ? Math.abs(r.d - p.d) >= Math.abs(r.x - p.x) : !(f.lane === 'ring' || (f.lane && f.lane[0] === 'c'));   // (the ring road and the cross street run across)
    return acrossX ? { x: p.x + lat, d: p.d } : { x: p.x, d: p.d + lat * 0.7 };
  }

  // ── Where each man should be ────────────────────────────────────────────────
  const ladderX = (fr, l) => fr.x + (l ? 4 : -3);
  // A way's queue at its foot, in its files (the model's: siege-sim.js inFiles), each man's rank back from
  // its head (the marching men coming to theirs); each ladder its own; at a breach up its rubble, at a
  // ramp up it.
  function footSlot(V, fr, f) {
    const n = SIM().queueFiles(fr), c = (f.file || 0) - (n - 1) / 2, r = f.rank || 0;
    if (fr.kind === 'ladders') return { x: ladderX(fr, f.ladder || 0) + c * 1.2, d: -3.2 - r * 1.3 };
    if (fr.kind === 'tower') { const t = V.ent.find(e => e.kind === 'tower' && e.front === fr.key); return { x: fr.x + c * 1.2, d: (t ? t.d : -22) - 1.6 - r * 1.5 }; }
    if (fr.kind === 'ramp') {   // up the ramp in a column, its head under the parapet, its tail on the field
      const d = -0.8 - r * 1.3;
      return { x: fr.x + c * 1.2, d, h: d > -10 ? (V.S.WHm - 1) * (1 + d / 10) : 0 };
    }
    if (fr.key === 'gate') return fr.open ? { x: c * 1.15, d: -1.5 - r * 1.3 } : { x: c * 1.2, d: -6.5 - r * 1.4 };   // (open, a column through its gateway)
    const d = -0.9 - r * 1.2;   // a breach's rubble
    return { x: fr.x + c * 1.1, d, h: ART().rubbleH(d) };
  }
  // The places this frame: each man's index among those at the same place; the forum's blocks (each of
  // its lines — the model's: foot, horse, beasts; the storm's — its men, its deepest file, its ends — the
  // garrison's front where the line between them has got to); the garrison's riders by wing (wj).
  function places(V) {
    const idx = new Map(), n = {}, L = {}, riders = [];
    V.sim.a.concat(V.sim.d).forEach(f => {
      if (f.at === 'dead' || f.at === 'fled') return;
      const k = f.side + ':' + f.at + ':' + (f.front || '') + (f.at === 'climb' ? ':' + f.ladder : '');
      n[k] = (n[k] || 0);
      idx.set(f, n[k]++);
      if (f.blk && f.blk.indexOf('forum:') === 0 && (f.at === 'forum' || f.at === 'horse')) {
        const l = L[f.blk] = L[f.blk] || { n: 0, deep: 0, lo: 1e9, hi: -1e9 };
        l.n++; l.deep = Math.max(l.deep, (f.rank || 0) + 1); l.lo = Math.min(l.lo, f.file || 0); l.hi = Math.max(l.hi, f.file || 0);
        if (f.side === 'd' && f.at === 'horse' && f.charging) riders.push(f);
      }
    });
    const of = (k, w) => (L[k] ? L[k][w] : 0);
    V.count = n;
    const Fb = V.forum = SIM().forumBlocks(V.S.F, of('forum:d', 'n'), of('forum:h', 'n'), of('forum:d', 'deep'), of('forum:h', 'deep'), of('forum:e', 'n'), of('forum:e', 'deep'), V.sim.line);
    Fb.aDeep = of('forum:a', 'deep');
    const a = L['forum:a'], mid = (Fb.files - 1) / 2, half = V.S.F.w / 2 - 3;
    Fb.aEnds = a ? [Fb.cx + (a.lo - mid) * 1.2, Fb.cx + (a.hi - mid) * 1.2] : [Fb.cx - half, Fb.cx + half];
    const wings = { '-1': [], '1': [] };
    riders.forEach(f => wings[wingOf(Fb, f)].push(f));
    Object.values(wings).forEach(w => w.sort((p, q) => (p.rank || 0) - (q.rank || 0) || (p.file || 0) - (q.file || 0)).forEach((f, j) => { f.wj = j; }));
    return idx;
  }
  // (a garrison rider's wing: the side of the forum his file is on)
  const wingOf = (Fb, f) => ((f.file || 0) < ((f.blk === 'forum:e' ? Fb.eFiles : Fb.hFiles) - 1) / 2 ? -1 : 1);
  function target(V, f, i) {
    const sim = V.sim, fr = f.front && sim.fronts[f.front], F = V.S.F, Fb = V.forum, walkH = V.S.walkH, T = SIM().TUNE, c = V.count;
    const walkOf = (x) => ({ x, d: 0.7, h: walkH, wall: true });
    if (f.side === 'a') {
      switch (f.at) {
        case 'field': return { x: f.tx, d: f.td };
        case 'march': case 'foot': {
          if (!fr) return { x: f.tx, d: f.td };
          if (f.at === 'march' && f.leave != null && sim.t < f.leave) return { x: f.x, d: f.d };   // (his rank not yet stepped off)
          // (marching, by an L, not across the other blocks: along the field at his own depth and then up
          // to his place, or back from the wall first and then along)
          const p = footSlot(V, fr, f);
          if (f.at === 'march' && Math.abs(f.x - p.x) > 1.5) {
            if (p.d > f.d + 1.5) return { x: p.x, d: f.d };
            if (p.d < f.d - 1.5) return { x: f.x, d: p.d };
          }
          return p;
        }
        case 'climb': { const k = 1 - Math.max(0, f.t) / (sim.climb || T.ladder.climb); return { x: ladderX(fr, f.ladder) + 0.5 - k * 0.5, d: -1.7, h: 0.6 + k * (walkH - 0.2), snap: true }; }
        case 'walk': return walkOf(fr.x + (i % 2 ? 1 : -1) * (0.6 + Math.floor(i / 2) * 1.1));
        case 'down': { const k = 1 - Math.max(0, f.t) / T.down; return { x: fr.x + ((i % 3) - 1) * 1.2, d: lerp(0.7, 4, k), h: lerp(walkH, 0, k), wall: k < 0.5, snap: true }; }
        case 'inside': case 'street': return inStreets(f);
        case 'forum':   // coming in by the streets; then in his file of the storm's line facing the garrison's front (none left: across the forum)
          if (f.route && f.route.length) return inStreets(f);
          { const line = Fb.front != null ? Fb.front - 1.3 : F.d0 + 10;   // (its beasts behind its men, a beast's room each)
            return f.blk === 'forum:ae' ? { x: fileX(Fb, f, Fb.eFiles, 3.6), d: line - Fb.aDeep * 1.3 - 2.5 - (f.rank || 0) * 3.4 }
              : { x: fileX(Fb, f, Fb.files, 1.2), d: line - (f.rank || 0) * 1.3 }; }
      }
      return null;
    }
    switch (f.at) {
      case 'walk': {
        if (f.hd0 > 3 && fr && f.walkFront !== fr.key) { f.walkFront = fr.key; f.hx = fr.x + ((i % 6) - 2.5) * 1.6; }   // up from the forum: his place on this stretch
        let x = f.hx;
        if (fr) {
          const up = (c['a:walk:' + fr.key] || 0) + (c['a:climb:' + fr.key + ':0'] || 0) + (c['a:climb:' + fr.key + ':1'] || 0) + (fr.bridge ? 3 : 0);
          if (up) { const L = 0.6 + 0.55 * (c['a:walk:' + fr.key] || 0); x = lerp(f.hx, fr.x, 0.7); if (Math.abs(x - fr.x) < L + 0.8) x = fr.x + (f.hx < fr.x ? -1 : 1) * (L + 0.8 + (i % 4) * 0.9); }
        }
        return walkOf(x);
      }
      case 'tower': case 'roof': return { x: f.hx, d: f.hd, h: f.hh, wall: true };
      case 'guard': { const g = fr && fr.kind === 'breach' ? GUARD.breach : GUARD[sim.fronts.gate.open ? 'open' : 'shut']; return guardAt(fr ? fr.x : 0, g, (f.file || 0) - (g.files - 1) / 2, f.rank || 0); }
      case 'moving': case 'post': return inStreets(f);
      case 'forum': return { x: fileX(Fb, f, Fb.files, 1.2), d: Fb.front + (f.rank || 0) * Fb.gap };
      case 'horse': {
        const home = f.blk === 'forum:e' ? { x: fileX(Fb, f, Fb.eFiles, 3.6), d: Fb.eFront + (f.rank || 0) * Fb.ed } : { x: fileX(Fb, f, Fb.hFiles, 2.2), d: Fb.hFront + (f.rank || 0) * Fb.hd };
        const C = sim.charge;
        if (!C || C.phase === 'ready' || !f.charging || Fb.front == null) return home;
        // charging: out round its own line's end, down the forum's side, onto the storm's line's flank
        // (its wing four out from it, its ranks back along it); back the same way to its place
        const sg = wingOf(Fb, f), edge = Fb.cx + sg * (F.w / 2 - 1.2), j = f.wj || 0;
        const flank = { x: (sg < 0 ? Fb.aEnds[0] : Fb.aEnds[1]) + sg * (2.6 + (j % 4) * 2.4), d: Fb.front - 1.3 - Math.floor(j / 4) * 2.6 };
        const to = C.phase === 'back' ? home : flank;
        if (Math.abs(f.x - edge) > 1.5 && Math.abs(f.d - to.d) > 3) return { x: edge, d: f.d };
        return to;
      }
      case 'fled': return flight(V, f);
    }
    return null;
  }
  const fileX = (Fb, f, n, dx) => Fb.cx + ((f.file || 0) - (n - 1) / 2) * dx;
  // A beaten garrison's man running, by the streets: up his street to the forum's mouth, out to the
  // forum's side, along it to the street behind it and away along that, out of sight — then gone
  // (hidden). (On the walls, at the gate, he stands: cut off.)
  function flight(V, f) {
    const F = V.S.F, M = F.d0 - 2, cx = F.x0 + F.w / 2;
    if (!f.flee) {
      if (f.wall || f.d < 3) { f.flee = []; return null; }
      const sx = f.lane && f.lane[0] === 's' && f.d < M ? +f.lane.slice(1) : null, from = sx != null ? { x: sx, d: M } : { x: f.x, d: f.d };
      const side = from.x === cx ? (f.ph < 0.5 ? -1 : 1) : from.x < cx ? -1 : 1, ex = cx + side * (F.w / 2 + 2);
      f.flee = (sx != null ? [from] : []).concat([{ x: ex, d: Math.max(M, from.d) }, { x: ex, d: F.d1 + 2 }, { x: cx + side * (F.w / 2 + 90), d: F.d1 + 2 }]);
    }
    while (f.flee.length && Math.hypot(f.flee[0].x - f.x, f.flee[0].d - f.d) < 0.6) f.flee.shift();
    if (!f.flee.length) { if (!f.wall && f.d >= 3) f.hidden = true; return null; }
    return { x: f.flee[0].x, d: f.flee[0].d, run: true };
  }

  // ── The frames ──────────────────────────────────────────────────────────────
  // (the field's own: two swings a second and now and then struck; the bow drawn and loosed; at ease
  // and standing by turns; walking; real time, so a fast storm doesn't blur them)
  function shooting(V, f) {
    if (!V.sim.ordered || f.type !== 'arc') return false;
    return f.side === 'a' ? f.role === 'archers' && f.at === 'field' : f.at === 'walk' || f.at === 'tower' || f.at === 'roof';
  }
  function frameOf(V, f, moved, rt) {
    const k = (window.UnitSprites && UnitSprites.FRAMES && UnitSprites.FRAMES[f.cls]) || [];
    if (f.fighting) { const s = Math.floor(rt * 2.2 + f.ph * 4); return hash(s * 3.7 + f.ph * 11) < 0.14 ? 'hit' : s % 2 ? 'atk1' : 'atk0'; }
    if (moved || f.at === 'climb') return k.indexOf('walk0') >= 0 ? 'walk' + (Math.floor(rt * 8 + f.ph * 4) % 4) : k.indexOf('gal0') >= 0 ? 'gal' + (Math.floor(rt * 7 + f.ph * 4) % 4) : 'stand';
    if (shooting(V, f)) return Math.floor(rt * 0.8 + f.ph * 3) % 3 ? 'stand' : 'rest';
    if (f.type === 'cav') return 'stand';
    return Math.floor(rt * 0.25 + f.ph * 7) % 3 === 0 ? (f.type === 'arc' ? 'rest' : 'ease') : f.side === 'd' && f.at === 'forum' ? 'ease' : 'stand';
  }

  // ── The view ────────────────────────────────────────────────────────────────
  // B: siege-battle.js's battle (B.sim, B.climb, B.figs). Every man's home kept; the works that move.
  function create(B) {
    const cam = B.climb, S = cam.S, Wk = cam.works, A = II.siegeArt;
    const V = { B, sim: B.sim, S, cam, ent: [], fly: [], shotAt: 0, count: {}, gateOpen: false, rt: 0 };
    B.figs.forEach(f => { f.hx = f.hx0 = f.x; f.hd = f.hd0 = f.d; f.hh = f.h || 0; });
    const ram0 = Wk.ram != null && A.ram(false);
    if (Wk.ram != null) V.ent.push({ kind: 'ram', x: -2, d: -16, sp: ram0, hit: A.ram(true), wreck: A.wreck(ram0, 2.6 * II.siegeScene.PX + 26, 0.45, 3), striking: 0 });
    if (Wk.fire) V.ent.push({ kind: 'fire', x: -S.GWm / 2 - 0.7, d: -0.6, laid: A.gateFire(S, false), lit: A.gateFireFrames(S, 6) });
    Object.values(B.sim.fronts).forEach(fr => {
      if (fr.kind === 'tower') { const sp = A.towerWork(S, false); V.ent.push({ kind: 'tower', front: fr.key, x: fr.x - 3, d: -22, sp, down: A.towerWork(S, true), wreck: A.wreck(sp, (S.WHm + 3) * II.siegeScene.PX + 14, 0.4, 11) }); }
      if (fr.kind === 'ladders') [0, 1].forEach(l => V.ent.push({ kind: 'ladder', front: fr.key, l, x: ladderX(fr, l), d: -11, lying: A.ladder(S, true), up: A.ladder(S, false) }));
    });
    // the battery: each engine loaded, thrown when it looses
    const cat = Wk.catapults.length && A.onagerFrames(), bal = Wk.ballistae.length && A.ballistaFrames();
    Wk.catapults.forEach((x, n) => V.ent.push({ kind: 'engine', of: 'stone', n, x, d: -46, frames: cat, rel: 0 }));
    Wk.ballistae.forEach((x, n) => V.ent.push({ kind: 'engine', of: 'bolt', n, x: x - 2, d: -31, frames: bal, rel: 0 }));
    // the garrison's barricades across the streets
    Object.values(B.sim.bars).forEach((b, i) => { const w = b.sx === 0 ? 7.6 : 6.6; V.ent.push({ kind: 'barricade', key: b.key, x: b.sx - w / 2, d: b.d, whole: A.barricade(S, w, false, i + 1), broken: A.barricade(S, w, true, i + 1) }); });
    // the walls' engines in their towers' ports (walls 3), on the towers' faces high up
    const PW = A.ENGINE_PORT.w / II.siegeScene.PX;
    B.sim.engines.forEach(en => V.ent.push({ kind: 'wallEngine', n: en.n, x: en.x - PW / 2, d: -1.25, h: S.THm - 3.4, ready: A.wallEngine(S, 'ready'), loosed: A.wallEngine(S, 'loosed'), wrecked: A.wallEngine(S, 'wrecked'), rel: 0 }));
    V.blows = B.sim.fronts.gate.hp;
    works(V, 0, 0);
    return V;
  }

  // The frame: everyone toward his place; the works; the arrows and stones. dt: the model's seconds this
  // frame; rt, rdt: real time (the frames, the falls, the flights), none while paused.
  function update(V, dt, rt, rdt) {
    const sim = V.sim, idx = places(V);
    V.rt = rt;
    sim.a.concat(sim.d).forEach(f => {
      if (f.at === 'dead') { fallen(V, f, rdt); return; }
      const p = target(V, f, idx.get(f) || 0);
      if (!p) return;
      let moved = false;
      if (p.snap) {
        const dx = p.x - f.x;
        moved = Math.abs(dx) + Math.abs(p.d - f.d) > 0.002;
        if (Math.abs(dx) > 0.01) f.dir = dx > 0 ? 1 : -1;
        f.x = p.x; f.d = p.d; f.h = p.h || 0; f.wall = !!p.wall;
      } else {
        if (p.wall && !f.wall) { f.x = p.x; f.d = p.d; }                        // up the stairs onto the wall
        else if (!p.wall && f.wall) { f.d = Math.max(f.d, 1.5); }              // down off it
        const dx = p.x - f.x, dd = p.d - f.d, dist = Math.hypot(dx, dd);
        const sp = SIM().paceOf(f) * dt * (SPEED + Math.min(1, dist / CATCH) * (2 - SPEED)) * (p.run ? 1.6 : 1);
        if (dist > 0.05) { const k = Math.min(1, sp / dist); f.x += dx * k; f.d += dd * k; moved = dist > 0.2; if (Math.abs(dx) > 0.05) f.dir = dx > 0 ? 1 : -1; }
        f.h = p.wall ? p.h : hAt(V, f.x, f.d); f.wall = !!p.wall;          // (the ground where he stands)
      }
      f.frame = frameOf(V, f, moved, rt);
    });
    works(V, dt, rdt);
    shots(V);
    V.fly.forEach(p => { if (p.kind === 'stone' && p.a && !p.hit && p.age + rdt >= p.dur) { p.hit = true; II.audio.siege('stoneHit'); } });   // (as it lands)
    V.fly = V.fly.filter(p => !p.a || (p.age += rdt) < p.dur + (p.kind === 'stone' ? 0.6 : 0));   // (its flight's length known once drawn)
  }
  // A man down: he topples where he stood (FALL s); off a ladder or a breached wall he falls to its foot.
  function fallen(V, f, rdt) {
    if (!f.fall) {
      const h0 = f.h || 0, gone = f.how === 'fall' && f.diedAt === 'walk', d1 = f.diedAt === 'climb' ? -2.2 : gone ? -1.5 - hash(f.ph * 7) * 3 : f.d;
      f.fall = { t: 0, h0, h1: f.diedAt === 'climb' ? 0 : gone ? hAt(V, f.x, d1) : f.wall ? h0 : hAt(V, f.x, f.d), d1 };
      if (gone || f.diedAt === 'climb') f.wall = false;
      f.frame = UnitSprites.DEATH_FRAMES[f.ph < 0.5 ? 0 : 1];
    }
    const F = f.fall;
    if (F.t >= FALL) return;
    F.t = Math.min(FALL, F.t + rdt);
    const k = F.t / FALL;
    f.h = lerp(F.h0, F.h1, k * k);
    if (F.d1 !== f.d) f.d = lerp(f.d, F.d1, k);
    f.fallK = k;
  }
  // A ballista's sound, the battery's or the walls', one in AUDIO_SIEGE.boltGap ms at most (they loose often).
  function boltSound(V) {
    const now = performance.now();
    if (now - (V.boltAt || 0) < AUDIO_SIEGE.boltGap) return;
    V.boltAt = now;
    II.audio.siege('bolt');
  }
  // The shots the model fired, to fly: arrows from the shooter to his mark, a bolt from its ballista, a
  // stone from its catapult (its arm thrown).
  function shots(V) {
    const sim = V.sim;
    for (; V.shotAt < sim.shots.length; V.shotAt++) {
      const s = sim.shots[V.shotAt];
      if (V.fly.length >= MAX_FLY || !s.to) continue;
      if (s.kind === 'arrow') { if (s.from) V.fly.push({ kind: 'arrow', from: s.from, to: s.to, age: 0, dur: 0 }); continue; }
      if (s.kind === 'wbolt' || s.kind === 'bolt') boltSound(V);
      if (s.kind === 'wbolt') {
        const w = V.ent.find(x => x.kind === 'wallEngine' && x.n === s.n);
        if (w) { w.rel = 0.9; V.fly.push({ kind: 'bolt', x0: w.x + ART().ENGINE_PORT.w / 2 / II.siegeScene.PX, d0: w.d, h0: w.h + 0.8, to: s.to, age: 0, dur: 0 }); }
        continue;
      }
      const e = V.ent.find(x => x.kind === 'engine' && x.of === s.kind && x.n === s.n);
      if (!e) continue;
      e.rel = s.kind === 'stone' ? 1.6 : 0.9;
      if (s.kind === 'stone') II.audio.siege('launch');
      // (from its arm's tip, its bolt's head)
      const tip = s.kind === 'stone' ? ART().ONAGER_TIP : ART().BALLISTA_TIP;   // (the arm's tip as it strikes; the bolt's head)
      V.fly.push(s.kind === 'stone' ? { kind: 'stone', x0: e.x + tip.x, d0: e.d, h0: tip.h, to: s.to, age: 0, dur: 1.7 } : { kind: 'bolt', x0: e.x + tip.x, d0: e.d, h0: tip.h, to: s.to, age: 0, dur: 0 });
    }
  }
  // The ram to the gate, striking at each blow, pushed aside once it opens; the fire at the gate; the
  // towers rolling, their bridge down; the ladders raised; the battery reloading; the breach a mine makes.
  function works(V, dt, rdt) {
    const sim = V.sim, g = sim.fronts.gate, T = SIM().TUNE;
    V.ent.forEach(e => {
      if (e.kind === 'ram') {
        if (g.wrecked) { e.cur = e.wreck; return; }   // (smashed where it stood)
        const at = sim.a.some(f => f.front === 'gate' && (f.at === 'foot' || f.at === 'march')) || g.open;
        const to = g.open ? { x: -9, d: -5 } : at ? { x: -2, d: -2.2 } : { x: -2, d: -16 };
        e.x += Math.sign(to.x - e.x) * Math.min(Math.abs(to.x - e.x), T.speed * dt); e.d += Math.sign(to.d - e.d) * Math.min(Math.abs(to.d - e.d), T.speed * dt);
        if (g.hp < V.blows) { V.blows = g.hp; e.striking = 0.35; }
        e.striking = Math.max(0, e.striking - rdt);
        e.cur = e.striking > 0 ? e.hit : e.sp;
      } else if (e.kind === 'fire') {
        e.cur = g.open ? null : g.kind === 'fire' && g.hp < T.gate.fire.burn ? e.lit[Math.floor(performance.now() / 125) % e.lit.length] : e.laid;   // burning once its crew lit it (flickering on, paused or not, as the town's fires)
      } else if (e.kind === 'tower') {
        const fr = sim.fronts[e.front];
        e.d = lerp(-22, -2.4, fr.towerAt);
        e.cur = fr.wrecked ? e.wreck : fr.bridge ? e.down : e.sp;
        if (fr.wrecked && !e.laddered) { e.laddered = true; [0, 1].forEach(l => V.ent.push({ kind: 'ladder', front: fr.key, l, x: ladderX(fr, l), d: -11, lying: ART().ladder(V.S, true), up: ART().ladder(V.S, false) })); }
      } else if (e.kind === 'ladder') {
        const fr = sim.fronts[e.front], up = fr.taken || sim.a.some(f => f.front === e.front && (f.at === 'foot' || f.at === 'climb' || f.at === 'walk'));
        e.cur = up ? e.up : e.lying; e.x = up ? ladderX(fr, e.l) - 1 : ladderX(fr, e.l) - 6; e.d = up ? -1.5 : -11;
      } else if (e.kind === 'engine') {
        // the onager's throw (1.6 s): swinging, struck against its buffer, wound back down by stages; the
        // ballista's (0.9 s): loosed, its string quivering, wound halfway, drawn; then loaded again
        e.rel = Math.max(0, e.rel - rdt);
        const F = e.frames, r = e.rel;
        e.cur = e.of === 'stone'
          ? (r > 1.45 ? F.swing : r > 1.05 ? F.thrown : r > 0.75 ? F.wind[0] : r > 0.45 ? F.wind[1] : r > 0.15 ? F.wind[2] : F.loaded)
          : (r > 0.55 ? F.loosed[Math.floor(V.rt * 20) % 2] : r > 0.3 ? F.wind : r > 0.1 ? F.drawn : F.loaded);
      } else if (e.kind === 'barricade') {
        e.cur = sim.bars[e.key].broken ? e.broken : e.whole;
      } else if (e.kind === 'wallEngine') {
        e.rel = Math.max(0, e.rel - rdt);
        e.cur = !sim.engines[e.n].on ? e.wrecked : e.rel > 0 ? e.loosed : e.ready;
      }
    });
    if (g.open !== V.gateOpen) { V.gateOpen = g.open; V.cam.gateOpen = g.open; }
    // a house the battery's stones set alight: burning once its stone has landed; gutted, burnt out
    sim.fires.forEach(fi => {
      if (fi.lands == null) fi.lands = V.rt + 1.7;
      const level = fi.out ? 2 : V.rt >= fi.lands ? 1 : 0;
      if (level > (fi.drawn || 0)) { fi.drawn = level; V.cam.ignite(fi.L, level); }
    });
    Object.values(sim.fronts).forEach(fr => {
      if (fr.kind === 'breach' && !fr.drawn && fr.key !== 'breach') {   // a mine fired: the gap, its rubble
        fr.drawn = true;
        II.siegeArt.breachGap(V.cam.wall, V.S, fr.x * II.siegeScene.PX + V.cam.W / 2 + 40);
        if (V.cam.painted) V.cam.painted(V.cam.wall.cv);
        const rb = II.siegeArt.breachRubble(V.S, 1);
        V.ent.push({ kind: 'rubble', x: fr.x - rb.wM / 2, d: -0.3, dd: -ART().RUBBLE.len, cur: rb });
      }
    });
  }

  // ── Drawing what moves: the works (with the men, by depth), the shots (over everything) ──
  function drawEntity(ctx, cam, e) {
    const sp = e.cur;
    if (!sp) return;
    const p = cam.proj(e.x, e.dd != null ? e.dd : e.d), s = p.s;
    ctx.drawImage(sp.cv, Math.round(p.X + sp.ox * s), Math.round(p.Y + (sp.oy - (e.h || 0) * II.siegeScene.PX) * s), Math.round(sp.cv.width * s), Math.round(sp.cv.height * s));
  }
  // A run of n pixels from (x, y) along (dx, dy).
  function run(ctx, x, y, dx, dy, n) { for (let k = 0; k < n; k++) ctx.fillRect(Math.round(x + dx * k), Math.round(y + dy * k), 1, 1); }
  // An arrow (or a bolt) at k of its flight from a to b, its arc H px high: the head, the shaft along its
  // path's slope, the fletching — the field's own arrow.
  function arrowAt(ctx, a, b, k, H, shaft, headCol, shaftCol) {
    const X = lerp(a.X, b.X, k), Y = lerp(a.Y, b.Y, k) - H * 4 * k * (1 - k);
    let dx = b.X - a.X, dy = b.Y - a.Y - H * 4 * (1 - 2 * k);
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    ctx.fillStyle = headCol; run(ctx, X, Y, -dx, -dy, 2);
    ctx.fillStyle = shaftCol; run(ctx, X - dx * 2, Y - dy * 2, -dx, -dy, shaft);
    ctx.fillStyle = '#e8e0cc'; run(ctx, X - dx * (2 + shaft), Y - dy * (2 + shaft), -dx, -dy, 2);
  }
  function drawShots(ctx, V, cam, at) {
    const PX = II.siegeScene.PX;
    ctx.save();
    // the fire at the gate: its smoke rising (in the air, over all)
    const gf = V.ent.find(e => e.kind === 'fire' && e.lit && e.cur && e.cur !== e.laid);
    if (gf) { const q = cam.proj(gf.x + 2.8, gf.d); ART().smoke(ctx, q.X, q.Y - 3 * PX * q.s, 1, true, q.s, cam.sun ? cam.sun.x > 0 : null, performance.now() / 1000); }
    V.fly.forEach(p => {
      if (!p.a) {   // its ends fixed when it is loosed: the shooter's hands (or the engine), the mark's chest
        const t = at(cam, p.to);
        p.b = { X: t.X + (hash(p.to.ph * 9 + V.rt) - 0.5) * 6, Y: t.Y - 14 };
        if (p.from) { const f = at(cam, p.from); p.a = { X: f.X, Y: f.Y - 16 }; }
        else { const q = cam.proj(p.x0, p.d0); p.a = { X: q.X, Y: q.Y - p.h0 * PX }; }
        const dist = Math.hypot(p.b.X - p.a.X, p.b.Y - p.a.Y);
        if (!p.dur) p.dur = p.kind === 'bolt' ? 0.3 + dist / 1400 : 0.5 + dist / 650;
        p.H = p.kind === 'stone' ? 140 + dist * 0.25 : p.kind === 'bolt' ? Math.min(14, dist * 0.04) : Math.min(60, 10 + dist * 0.16);
      }
      const k = Math.min(1, p.age / p.dur);
      if (p.kind === 'stone') {
        if (p.age < p.dur) {
          const X = lerp(p.a.X, p.b.X, k), Y = lerp(p.a.Y, p.b.Y, k) - p.H * 4 * k * (1 - k);
          ctx.fillStyle = '#4a4440'; ctx.fillRect(Math.round(X - 3), Math.round(Y - 3), 6, 6);
          ctx.fillStyle = '#7a726a'; ctx.fillRect(Math.round(X - 2), Math.round(Y - 3), 3, 2);
        } else {   // its strike: a burst of dust, chips thrown
          const u = (p.age - p.dur) / 0.6, r = 6 + u * 26;
          ctx.fillStyle = 'rgba(176,164,138,' + (0.55 * (1 - u)).toFixed(2) + ')';
          ctx.fillRect(Math.round(p.b.X - r), Math.round(p.b.Y - r * 0.6), Math.round(2 * r), Math.round(r * 0.9));
          ctx.fillStyle = 'rgba(90,84,78,' + (1 - u).toFixed(2) + ')';
          for (let j = 0; j < 6; j++) { const a = j * 1.05 + p.b.X; ctx.fillRect(Math.round(p.b.X + Math.cos(a) * r * 1.1), Math.round(p.b.Y - Math.abs(Math.sin(a)) * r * 0.9 + u * u * 18), 2, 2); }
        }
      } else if (p.kind === 'bolt') arrowAt(ctx, p.a, p.b, k, p.H, 9, '#3a3836', '#5a4630');
      else arrowAt(ctx, p.a, p.b, k, p.H, 6, '#4a4844', '#7a5a32');
    });
    ctx.restore();
  }

  window.II = window.II || {};
  II.siegeView = Object.assign(II.siegeView || {}, { create, update, drawEntity, drawShots, layout: { slot, guardSlot, breachGuardSlot, postSlot, forumBlocks: (...a) => SIM().forumBlocks(...a) } });
})();

;
// js/siege-battle-hud.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-battle-hud.js — the storm's HUD (docs/features/Implemented/siege-ui-v2.md). On top: Pause, Speed, Pull out and the
// sign; the banner (each side's men and nerve, the day burning down, the storm's steps, the hold of the centre);
// the moments, each taking you to its place; the town plan. On the field: a flag over each way, each block's name
// at the setup, the battery's mark for a moment as its aim turns (drawAim). At the foot the deck: the battery (its
// engines at work, its aim on the place itself), the ways in by where they stand on the wall (a window on the
// place, the work and its meter, how far along this way the storm has got; press it to go there; its answers rise
// from it), the reserve, Order the storm. Everything reads B.sim afresh: holding the walls, Stand to makes a new
// one (B.redeploy). The answers, Stand to's steps and the cards when you hold the walls: siege-battle-defend.js.
// Load order: after siege-battle-defend.js and siege-battle-plan.js, before siege-battle.js. Public surface: II.siegeHud.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const SS = () => II.siegeScene, SIM = () => II.siegeSim;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const ico = n => '<span class="roman-ico roman-ico--' + n + '" aria-hidden="true"></span>';
  const NAME = { gate: 'Gate', left: 'Left wall', right: 'Right wall', breach: 'Breach' };
  const AIM_WORD = { walls: 'Along the walls', gate: 'The gate', left: 'Left wall', right: 'Right wall' };
  // The moments called out, each with its glyph; the great ones larger. (held: yours lost, in red)
  const MOMENT = { mine: 'fractum', bridge: 'turris', gate: 'fornix', taken: 'vexillum', horse: 'equites', street: 'via', sally: 'gladii', charge: 'equites',
    wreck: 'fractum', silenced: 'fulmen', barricade: 'plaustrum', flank: 'insidiae', archers: 'sagittarii', fire: 'torch', omen: 'oculus', thrown: 'scutum', centre: 'vexillum', retaken: 'via' };
  // A side's breakdown, by nerveParts' keys (two words: the storm's, the garrison's; @ the town's centre).
  const NERVE = { wall: ['Walls taken', 'Walls lost'], gate: ['The gate open', 'The gate lost'], breach: 'The wall breached', mine: 'A wall brought down', bridge: 'Bridge down', barDown: 'Barricades down', street: ['Streets broken through', 'Streets lost'],
    centre: ['In the @', 'The storm in the @'], thrown: 'Ways held', wreck: 'Ram or tower smashed', barHeld: 'Barricades holding', retaken: 'Streets retaken', odds: 'Ahead in the streets',
    surge: 'Just now', worn: 'The day', general: 'The general', omen: 'The omen' };
  const BAND_RANK = { broken: 0, wavering: 1, shaken: 2, steady: 3 };
  const GREAT = ['mine', 'gate', 'taken', 'centre'], BAD_ATTACKING = ['wreck', 'charge', 'sally'], BAD_HOLDING = ['mine', 'gate', 'taken', 'bridge', 'silenced', 'flank'];
  const WIN_W = 92, WIN_H = 84;       // a way's window (at half the world's scale, so one art pixel a pixel)
  // The live pictures' canvases are far bigger than what is painted and shown of them (css: .sb-live): a browser keeps
  // a small canvas off the graphics chip, and then every picture has the whole city copied back from it, 0.05 s a time.
  const PANE = 256;
  function pane(cv, w, h) {
    cv.width = cv.height = PANE;
    cv.className = 'sb-live';
    cv.style.setProperty('--w', w); cv.style.setProperty('--h', h);
    return { ctx: cv.getContext('2d'), w, h };
  }
  const AIM_HOLD = 1500, AIM_FADE = 900;   // ms the battery's mark stands, and fades, as its aim turns
  const climbable = B => B.phase === 'setup' || B.phase === 'fight' || B.phase === 'end';
  const set = (el, t) => { if (el.textContent !== String(t)) el.textContent = t; };
  const click = () => { if (typeof SFX !== 'undefined' && SFX.click) SFX.click(); };
  const reduced = () => II.utils.prefersReducedMotion();

  // ── What a way stands at ────────────────────────────────────────────────────
  const meterPips = (on, n) => ({ pips: [on, n] }), meterRule = k => ({ rule: Math.round(100 * Math.max(0, Math.min(1, k))) });
  /** How far along a way the storm has got: 0 the wall, 1 its street, 2 the centre. */
  function stageOf(sim, key) {
    let on = 0;
    sim.a.forEach(m => { if (m.front === key && SIM().alive(m)) on = Math.max(on, m.at === 'forum' ? 2 : m.at === 'inside' || m.at === 'street' || m.at === 'down' ? 1 : 0); });
    return on;
  }
  /** A way's work as it goes: its name and its meter (for either side's card). */
  function workOf(sim, key) {
    const f = sim.fronts[key], T = SIM().TUNE;
    if (key === 'gate') {
      if (f.open) return { work: 'Open' };
      if (f.kind === 'fire') return f.hp < T.gate.fire.burn ? { work: 'Gate burning', meter: meterRule(1 - f.hp / T.gate.fire.burn) } : { work: 'Fire laid' };
      const G = T.gate[f.kind], n = G.blows - f.hp, name = f.kind === 'ram' ? 'Ram' : f.wrecked ? 'Ram smashed · axes' : 'Axes';
      return { work: f.dmg && f.kind === 'ram' ? 'Ram · struck ' + f.dmg + ' of ' + T.engines.ram : name, meter: G.blows <= 10 ? meterPips(n, G.blows) : meterRule(n / G.blows) };
    }
    if (f.kind === 'breach') return { work: 'Breach' };
    if (f.kind === 'mine') return { work: 'Mine dug' };
    if (f.kind === 'tower') return f.bridge ? { work: 'Bridge down', meter: meterRule(1) } : { work: f.dmg ? 'Tower · struck ' + f.dmg + ' of ' + T.engines.tower : 'Tower', meter: meterRule(f.towerAt) };
    const up = sim.a.filter(m => m.front === key && m.at === 'walk').length;
    return { work: (f.wrecked ? 'Wrecked · ladders' : f.kind === 'ramp' ? 'Ramp' : 'Ladders') + (up ? ' · ' + up + ' up' : '') };
  }
  /** What holds up a way's street now: its barricade, a fire. */
  function streetOf(sim, f) {
    const b = sim.bars['post:' + f.street], T = SIM().TUNE;
    const fire = sim.fires.some(fi => !fi.out && fi.sx === f.street);
    if (b && b.met && !b.broken) return { work: 'Barricade', meter: meterPips(T.barricade.blows - b.hp, T.barricade.blows), barred: true, fire };
    return fire ? { work: 'Street closed · fire', fire } : null;
  }
  const READY = { ram: 'Ram', axes: 'Axes', fire: 'Fire laid', tower: 'Siege tower', ramp: 'Ramp', ladders: 'Ladders', mine: 'Mine dug', breach: 'Breach' };
  /** A way's card, attacking. */
  function attackCard(B, key) {
    const sim = B.sim, f = sim.fronts[key], SI = SIM(), st = SI.frontState(sim, key), men = sim.a.filter(m => SI.alive(m) && m.front === key).length;
    const I = { s: st, men, name: NAME[key] };
    if (!sim.ordered) {
      Object.assign(I, { work: men ? (f.open && key === 'gate' ? 'Broken' : READY[f.kind]) : 'None sent', word: men ? (f.kind === 'mine' ? 'Fires at the order' : 'Ready') : '', dim: !men, track: false });
      if (f.open) I.stamp = [key === 'gate' ? 'Open' : 'Breach'];
      return I;
    }
    I.on = stageOf(sim, key);
    const street = f.taken || f.open ? streetOf(sim, f) : null;
    Object.assign(I, street || workOf(sim, key));
    if (f.taken && !street) I.work = 'Taken';
    if (key === 'gate' && f.open && !street && sim.d.some(d => SI.alive(d) && d.front === 'gate' && d.at === 'guard')) I.work = 'Guard at the gate';
    if (!men && st === 'wait') { I.work = 'None there'; I.meter = null; I.dim = true; }
    I.stamp = f.taken ? ['Taken'] : f.kind === 'breach' ? ['Breach'] : f.open ? ['Open'] : st === 'held' ? ['Failing', 'bad'] : f.wrecked ? [key === 'gate' ? 'Smashed' : 'Wrecked', 'bad'] : null;
    return I;
  }
  /** A way's answers, attacking: a failing one Reinforce (while a reserve waits) and Pull back (while men are on
   *  their way), an open one Pour in, one with no men Send; what holds up its street, after them. */
  function attackAsks(B, key) {
    const sim = B.sim, SI = SIM(), alive = SI.alive, f = sim.fronts[key], st = SI.frontState(sim, key), out = [];
    const reserve = sim.a.some(m => alive(m) && m.role === 'reserve' && m.at === 'field'), men = sim.a.filter(m => alive(m) && m.front === key);
    const REIN = ['Reinforce', 'gold', 'cohors', 'reserve', key], BACK = ['Pull back', '', 'fornix', 'pullback', key];
    const back = men.some(m => m.at === 'march' || m.at === 'foot' || m.at === 'climb');
    if (st === 'held' && (reserve || back)) out.push({ id: 'a', t: 'held', btns: (reserve ? [REIN] : []).concat(back ? [BACK] : []) });
    else if (st === 'won' && reserve) out.push({ id: 'a', btns: [['Pour in', 'gold', 'cohors', 'reserve', key]] });
    else if (st !== 'won' && !men.length && reserve) out.push({ id: 'a', btns: [['Send', 'gold', 'cohors', 'reserve', key]] });
    // (two ways on one street: on the first)
    if (Object.values(sim.fronts).find(q => q.street === f.street) === f) {
      const p = sim.posts['post:' + f.street], b = sim.bars['post:' + f.street], open = x => { const q = sim.bars['post:' + x]; return !q || q.broken; };
      if (b && b.met && !b.broken && !b.answered) out.push({ id: 'b', t: 'held', btns: [['Storm it', 'red', 'gladii', 'stormit', b.key]].concat(sim.streets.some(x => x !== b.sx && open(x)) ? [['Go round', '', 'via', 'round', b.key]] : []) });
      if (p && p.cleared && !p.flanked && SI.flankTo(sim, p) != null) out.push({ id: 'f', btns: [['Take them in the rear', 'gold', 'insidiae', 'flank', p.key]] });
    }
    return out;
  }

  // ── Building it ─────────────────────────────────────────────────────────────
  const sideHtml = (who, right) => '<div class="sb-side' + (right ? ' sb-side--r' : '') + '"><div class="sb-side__top"><span class="sb-side__name">' + esc(who.name) + '</span><span class="sb-side__men"><span></span><small>men</small></span></div>'
    + '<div class="sb-nerve" data-tip><span class="sb-nerve__w"></span><span class="sb-nerve__track"><i></i><b></b></span></div></div>';
  function build(B, kit) {
    const o = B.o, area = o.area, me = !!o.defending, one = me ? o.def : o.atk, two = me ? o.atk : o.def;
    const FD = typeof FACTION_DATA !== 'undefined' ? FACTION_DATA : {}, fa = FD[one.fid] || {}, fb = FD[two.fid] || {};
    const el = B.hud = document.createElement('div');
    el.className = 'sb-hud' + (B.veil ? ' is-veiled' : '');
    B.kit = kit;
    const word = B.sim.word, help = t => (II.help ? II.help.mark(t, 'Explain') : '');
    el.innerHTML = '<div class="sb-left"><div class="sb-sim sb-ui"><button type="button" class="sb-btn" data-do="pause" disabled>Pause</button><button type="button" class="sb-btn" data-do="speed" disabled>Speed 1x</button>'
      + '<button type="button" class="sb-btn" data-do="out">' + (me ? 'Abandon' : 'Pull out') + '</button></div></div>'
      + '<div class="sb-ban sb-plate sb-plate--rivets"><div class="sb-ban__row">' + sideHtml(one) + '<div class="sb-day">' + ico('sol') + '</div>' + sideHtml(two, true) + '</div>'
      + '<div class="sb-steps">' + ['Approach', 'Walls', 'Streets', word].map((p, i) => '<em' + (i === 0 ? ' class="is-on"' : '') + '>' + esc(p) + (i === 3 ? '<span class="sb-hold" hidden><i></i></span>' : '') + '</em>').join('') + '</div><div class="bhud__mortip sb-mortip" hidden></div></div>'
      + '<div class="sb-log"></div>'
      + '<div class="sb-plan sb-plate sb-ui"><div class="bhud__field-name">The town</div><canvas width="' + II.siegePlan.PLAN.bw + '" height="' + II.siegePlan.PLAN.bh + '"></canvas></div>'
      + '<div class="sb-marks"></div>'
      + '<div class="sb-deck"><div class="sb-deck__l"></div><div class="sb-ways"></div><div class="sb-deck__r"></div>'
      + '<span class="sb-go-wrap" hidden><button type="button" data-audio="' + II.audio.chargeCue(one.fid) + '" class="sb-go sb-ui' + (me ? ' sb-go--hold' : '') + '">' + ico(me ? 'scutum' : 'gladii') + (me ? 'Stand to' : 'Order the storm') + ico(me ? 'scutum' : 'gladii') + '</button>'
      + help(me ? 'Press − and + on a way to move five men between it and the reserve.' : 'Drag one of your units onto another and they change places.') + '</span></div>';
    area.appendChild(el);
    sign(B, el.querySelector('.sb-left'));
    const sides = el.querySelectorAll('.sb-side');
    [[sides[0], fa], [sides[1], fb]].forEach(([s, f]) => { s.style.setProperty('--c', f.dot || 'var(--accent-bronze)'); s.style.setProperty('--c-light', f.light || f.dot || 'var(--accent-gold-soft)'); });
    B.ui = { sides: [...sides].map((s, i) => ({ men: s.querySelector('.sb-side__men span'), word: s.querySelector('.sb-nerve__w'), track: s.querySelector('.sb-nerve__track'), name: s.querySelector('.sb-side__name').textContent, key: (i === 0) === me ? 'd' : 'a', at: i ? 'def' : 'atk' })),
      tip: el.querySelector('.sb-mortip'), tipSide: null,
      day: el.querySelector('.sb-day'), steps: [...el.querySelectorAll('.sb-steps em')], hold: el.querySelector('.sb-hold'), log: el.querySelector('.sb-log'), marks: el.querySelector('.sb-marks'),
      deck: el.querySelector('.sb-deck'), ways: el.querySelector('.sb-ways'), go: el.querySelector('.sb-go-wrap'), way: {}, pins: {}, tags: [], winI: 0, winAt: 0, engs: [], segs: {}, lines: [] };
    B.plan = el.querySelector('.sb-plan canvas');
    [...sides].forEach((s, i) => {
      const n = s.querySelector('.sb-nerve');
      n.addEventListener('mouseenter', () => { B.ui.tipSide = B.ui.sides[i]; paintTip(B); });
      n.addEventListener('mouseleave', () => { B.ui.tipSide = null; paintTip(B); });
    });
    batteryPlate(B, help);
    el.querySelector('.sb-deck__r').innerHTML = '<div class="sb-res sb-plate sb-plate--rivets sb-ui"><span class="sb-k">Reserve ' + help('Sent by a way’s answer: Reinforce, Pour in, Send. Every assault spent and the reserve unsent, the storm is called off.') + '</span>'
      + '<div class="sb-res__n">' + ico('cohors') + '<em></em></div><div class="sb-res__sub"></div></div>';
    B.ui.res = el.querySelector('.sb-res');
    syncWays(B);
    wireInput(B);
    fit(B);
    B.climb.frames.wall = B.climb.wallFrame(deckHeight(B));
    if (typeof ResizeObserver === 'function') { B.ui.ro = new ResizeObserver(() => fit(B)); B.ui.ro.observe(area); }
    banner(B);
    paintDeck(B);
    II.siegePlan.draw(B);
  }
  // The season, the weather the storm is fought in and the omen the augury found, as the field's card has them:
  // what the weather does in the storm (its arrows, the morale it wears away a second), the omen's badge.
  function sign(B, parent) {
    const om = B.omen, W = B.sim.mods.weather, fx = II.battle.hud.terrainFx({ arrowAccuracy: W.arrows, weatherDrain: W.wear / (window.BATTLE_SIM_HZ || 50) });
    const box = document.createElement('div'), season = (B.S0.params.atmo || {}).season;
    box.className = 'sb-sign sb-plate';
    box.innerHTML = '<div class="bhud__field-name">' + esc((season ? season + ' · ' : '') + II.weather.label(B.o.weather)) + '</div>';
    if (fx.length) {
      box.insertAdjacentHTML('beforeend', '<div class="bhud__field-desc bhud__field-desc--fx"></div>');
      II.battle.hud.fxChips(box.lastElementChild, fx);
    }
    if (om) box.insertAdjacentHTML('beforeend', '<div class="bhud__omen"><div class="hud-badge ' + (om.severity === 'good' ? 'good' : om.severity === 'bad' ? 'bad' : 'weird') + '">'
      + '<span class="omen-ico omen-ico--16 ' + esc(om.iconClass || '') + '"></span><span class="hud-badge-label">' + esc(om.label || '') + '</span></div></div>');
    parent.appendChild(box);
  }
  // The window's fit: the deck and the top row side by side; narrower than they are at this height, all of it down.
  function fit(B) {
    const el = B.hud, q = s => el.querySelector(s);
    el.style.setProperty('--sb-wfit', 1);
    const area = B.o.area.getBoundingClientRect().width, w = e => (e ? e.getBoundingClientRect().width : 0);
    const k = w(q('.sb-ban')) / 760, gap = 8 * k;
    const deck = w(q('.sb-deck__l').firstElementChild) + w(B.ui.ways) + w(q('.sb-deck__r').firstElementChild) + 2 * gap + 24 * k;
    const top = w(q('.sb-ban')) + 2 * w(q('.sb-plan')) + 2 * gap + 24 * k;
    el.style.setProperty('--sb-wfit', Math.min(1, area / Math.max(deck, top, 1)).toFixed(3));
    B.deckPx = 0;
  }
  // The deck's height in the field's px, and its gap.
  function deckHeight(B) {
    const k = B.o.canvas.getBoundingClientRect().height / Math.max(1, B.o.height), r = B.ui.ways.getBoundingClientRect();
    return Math.round((r.height + 18) / Math.max(0.01, k));
  }

  // ── The ways, by where they stand on the wall ───────────────────────────────
  function syncWays(B) {
    const fr = B.sim.fronts, keys = Object.keys(fr).sort((p, q) => fr[p].x - fr[q].x), box = B.ui.ways;
    keys.forEach(key => {
      let w = B.ui.way[key];
      if (!w) {
        const e = document.createElement('div');
        e.className = 'sb-way sb-plate sb-ui';
        e.setAttribute('data-way', key);
        e.innerHTML = '<div class="sb-asks"></div><div class="sb-way__pic"><canvas></canvas></div>'
          + '<div class="sb-way__b"><div class="sb-way__top"><span class="sb-k"></span><span class="sb-way__men">' + ico('miles') + '<em></em></span></div><div class="sb-way__work"></div><div class="sb-way__word"></div><div class="sb-way__meter"></div>'
          + '<div class="sb-step" hidden><button type="button" class="sb-btn sb-btn--sq" data-st="-1" aria-label="Fewer">−</button><b></b><button type="button" class="sb-btn sb-btn--sq" data-st="1" aria-label="More">+</button></div>'
          + '<div class="sb-track"><b></b><i></i><b></b><i></i><b></b><span class="sb-track__w"></span></div></div>';
        const q = s => e.querySelector(s);
        w = B.ui.way[key] = { el: e, live: pane(q('canvas'), WIN_W, WIN_H), pic: q('.sb-way__pic'), asks: q('.sb-asks'), name: q('.sb-k'), menBox: q('.sb-way__men'), men: q('.sb-way__men em'), work: q('.sb-way__work'), word: q('.sb-way__word'), meter: q('.sb-way__meter'),
          step: q('.sb-step'), stepN: q('.sb-step b'), track: q('.sb-track'), nodes: e.querySelectorAll('.sb-track b'), trackW: q('.sb-track__w') };
        set(w.name, NAME[key]);
      }
      box.appendChild(w.el);
    });
    [...box.children].forEach((e, i) => e.style.setProperty('--i', i + 1));
    if (B.ui.res) B.ui.res.style.setProperty('--i', keys.length + 1);
    B.ui.keys = keys;
  }
  function paintMeter(host, m) {
    const key = !m ? '' : m.pips ? 'p' + m.pips[1] : 'r';
    if (host.getAttribute('data-k') !== key) {
      host.setAttribute('data-k', key);
      host.innerHTML = !m ? '' : m.pips ? '<div class="sb-pips">' + '<u></u>'.repeat(m.pips[1]) + '</div>' : '<div class="sb-rule"><i></i></div>';
    }
    if (!m) return;
    if (m.pips) host.querySelectorAll('u').forEach((u, i) => u.classList.toggle('on', i < m.pips[0]));
    else host.querySelector('.sb-rule').style.setProperty('--v', m.rule + '%');
  }
  function paintStamp(w, st) {
    const key = st ? st[0] + '|' + (st[1] || '') : '';
    if (w.stampKey === key) return;
    w.stampKey = key;
    if (w.stamp) { w.stamp.remove(); w.stamp = null; }
    if (!st) return;
    w.stamp = document.createElement('span');
    w.stamp.className = 'sb-stamp';
    if (st[1]) w.stamp.setAttribute('data-t', st[1]);
    w.stamp.textContent = st[0];
    w.pic.appendChild(w.stamp);
  }
  function paintWay(B, key) {
    const w = B.ui.way[key], me = !!B.o.defending, I = me ? II.siegeHold.card(B, key, { workOf, stageOf, streetOf, NAME }) : attackCard(B, key);
    if (w.state !== I.s) {
      if (w.state != null) { w.el.classList.remove('is-flash'); void w.el.offsetWidth; w.el.classList.add('is-flash'); setTimeout(() => w.el.classList.remove('is-flash'), 620); }
      w.state = I.s; w.el.setAttribute('data-s', I.s);
    }
    w.el.classList.toggle('sb-way--dim', !!I.dim);
    w.el.classList.toggle('sb-way--foe', !!I.foe);
    set(w.work, I.work || '');
    set(w.word, I.word || '');
    paintMeter(w.meter, I.meter);
    paintStamp(w, I.stamp);
    w.step.hidden = !I.stepper; w.menBox.hidden = !!I.stepper;
    if (I.stepper) { set(w.stepN, I.men); const [less, more] = w.step.querySelectorAll('button'); less.disabled = !I.stepper.less; more.disabled = !I.stepper.more; } else set(w.men, I.men);
    w.track.hidden = I.track === false;
    if (I.track !== false) {
      w.nodes.forEach((n, i) => { n.className = i < I.on ? 'is-done' : i === I.on ? 'is-on' : ''; });
      if (I.barred) w.nodes[1].classList.add('is-barred');
      if (I.fire) w.nodes[1].classList.add('is-fire');
      set(w.trackW, ['Wall', 'Street', B.sim.word][I.on]);
    }
    w.on = I.on || 0;
    (B.waySt = B.waySt || {})[key] = I.s;
    if (B.phase === 'fight' && !B.sim.over) paintAsks(w, me ? II.siegeHold.asks(B, key) : attackAsks(B, key));
    else if (w.asks.firstChild) paintAsks(w, []);
  }
  // An answer rises when it is wanted, and sinks when it no longer is (or is pressed).
  function paintAsks(w, list) {
    const have = {};
    [...w.asks.children].forEach(e => { if (!e.classList.contains('is-out')) have[e.getAttribute('data-id')] = e; });
    list.forEach(a => {
      const html = a.btns.map(b => '<button type="button" class="sb-btn' + (b[1] ? ' sb-btn--' + b[1] : '') + '" data-do="' + b[3] + '" data-f="' + esc(b[4]) + '">' + (b[2] ? ico(b[2]) : '') + b[0] + '</button>').join('');
      let e = have[a.id];
      if (!e) { e = document.createElement('div'); e.className = 'sb-ask'; e.setAttribute('data-id', a.id); w.asks.appendChild(e); }
      delete have[a.id];
      if (a.t) e.setAttribute('data-t', a.t); else e.removeAttribute('data-t');
      if (e.getAttribute('data-h') !== html) { e.setAttribute('data-h', html); e.innerHTML = html; }
    });
    Object.values(have).forEach(sink);
  }
  function sink(e) {
    if (e.classList.contains('is-out')) return;
    e.classList.add('is-out');
    setTimeout(() => e.remove(), 180);
  }

  // ── The battery ─────────────────────────────────────────────────────────────
  function batteryPlate(B, help) {
    const Wk = B.climb.works, me = !!B.o.defending, n = Wk.catapults.length, b = Wk.ballistae.length, sim = B.sim;
    if (!(n + b) && !(me && sim.engines.length)) return;
    const plur = (k, one, many) => k + ' ' + (k === 1 ? one : many), sum = [n ? plur(n, 'catapult', 'catapults') : '', b ? plur(b, 'ballista', 'ballistae') : ''].filter(Boolean).join(' · ');
    const engs = '<div class="sb-engs">' + Array.from({ length: n + b }, () => '<span class="sb-eng' + (me ? ' sb-eng--foe' : '') + '"><canvas></canvas><span class="sb-eng__r"><i></i></span></span>').join('') + '</div>';
    const foes = t => (sim.engines.length ? '<span class="sb-bat__sum">' + t + '<span class="sb-foes">' + '<u></u>'.repeat(sim.engines.length) + '</span></span>' : '');
    const host = B.hud.querySelector('.sb-deck__l');
    if (me) {
      host.innerHTML = '<div class="sb-bat sb-plate sb-ui"><div class="sb-bat__top"><div class="sb-bat__id"><span class="sb-k">' + (n + b ? 'Their battery' : 'Your engines') + '</span>'
        + (n + b ? '<span class="sb-bat__sum">' + sum + '</span>' : '') + foes(n + b ? 'Your engines' : '') + '</div>' + (n + b ? engs : '') + '</div><div class="sb-bat__note"></div></div>';
    } else {
      const stretch = k => '<button type="button" class="sb-seg" data-aim="' + k + '" aria-pressed="false"><canvas></canvas><span class="sb-seg__l">' + esc(k === 'walls' ? 'All' : k === 'forum' ? sim.word : k === 'gate' ? 'Gate' : k === 'left' ? 'Left' : 'Right') + '</span></button>';
      host.innerHTML = '<div class="sb-bat sb-plate sb-plate--rivets sb-ui"><div class="sb-bat__top"><div class="sb-bat__id"><span class="sb-k">Battery ' + help('Press where the stones and bolts go. A stretch: its men and its towers first (their engines too), anywhere once it is clear. The ' + esc(sim.word.toLowerCase()) + ': stones among the garrison, its reserve the slower, and now and then a house alight, which closes that street to both sides.') + '</span>'
        + '<span class="sb-bat__sum">' + sum + '</span>' + foes('Their engines') + '</div>' + engs + '</div><div class="sb-aim">' + SIM().AIMS.slice().sort((p, q) => ['walls', 'left', 'gate', 'right', 'forum'].indexOf(p) - ['walls', 'left', 'gate', 'right', 'forum'].indexOf(q)).map(stretch).join('') + '</div><div class="sb-bat__note"></div></div>';
      host.querySelectorAll('.sb-seg').forEach(s => { const k = s.getAttribute('data-aim'); B.ui.segs[k] = { el: s, live: pane(s.querySelector('canvas'), k === 'walls' ? 50 : k === 'forum' ? 56 : 74, 46) }; });
      if (!n) { const f = B.ui.segs.forum.el; f.disabled = true; f.title = 'Needs catapults'; }
    }
    B.ui.engs = [...host.querySelectorAll('.sb-eng')].map(e => ({ live: pane(e.querySelector('canvas'), 50, 38), rule: e.querySelector('i'), last: null }));
    B.ui.bat = host.firstElementChild;
    B.ui.batNote = host.querySelector('.sb-bat__note');
    B.ui.foes = [...host.querySelectorAll('.sb-foes u')];
  }
  function paintBattery(B) {
    const sim = B.sim, ui = B.ui, SI = SIM();
    if (!ui.bat) return;
    ui.foes.forEach((u, i) => u.classList.toggle('off', !(sim.engines[i] && sim.engines[i].on)));
    const liveEngines = sim.engines.some(e => e.on);
    if (B.o.defending) {
      const note = sim.engines.length && !liveEngines ? 'Your towers’ engines are silenced' : '';
      ui.batNote.setAttribute('data-t', note ? 'warn' : '');
      set(ui.batNote, note);
      return;
    }
    const Wk = B.climb.works, walk = sim.d.filter(d => SI.alive(d) && (d.at === 'walk' || d.at === 'tower')), zone = SI.TUNE.battery.zone;
    const nearX = x => walk.some(d => Math.abs(d.x - x) <= zone), clear = k => sim.ordered && (k === 'walls' ? !walk.length : k !== 'forum' && !nearX(sim.fronts[k].x));
    Object.entries(ui.segs).forEach(([k, s]) => {
      s.el.setAttribute('aria-pressed', sim.aim === k);
      if (sim.over) s.el.disabled = true;
      const on = clear(k), tick = s.el.querySelector('.sb-seg__clear');
      if (on && !tick) s.el.insertAdjacentHTML('beforeend', '<span class="sb-seg__clear roman-ico roman-ico--check" aria-hidden="true"></span>');
      else if (!on && tick) tick.remove();
    });
    const down = sim.d.filter(d => d.at === 'dead' && (d.how === 'bolt' || d.how === 'stone')).length, alight = sim.fires.filter(fi => !fi.out).length;
    const tally = alight ? alight + (alight === 1 ? ' house alight' : ' houses alight') : down ? down + ' men down' : '';
    let note, warn = false;
    if (sim.aim === 'forum') note = 'Stones in the ' + esc(sim.word.toLowerCase());
    else if (!walk.length) { note = 'The walls are clear'; warn = !Wk.catapults.length; }
    else if (sim.aim !== 'walls' && clear(sim.aim)) note = esc(AIM_WORD[sim.aim]) + ' clear · <b>along the walls</b>';
    else note = AIM_WORD[sim.aim];
    if (tally && sim.ordered) note += ' · <b>' + tally + '</b>';
    if (ui.batNote.getAttribute('data-h') !== note) { ui.batNote.setAttribute('data-h', note); ui.batNote.innerHTML = note; }
    ui.batNote.setAttribute('data-t', warn ? 'warn' : '');
  }
  function aimAt(B, k) {
    if (!B.sim || B.sim.over || B.phase === 'march') return;
    II.siegeSim.order(B.sim, 'battery', k);
    B.aimFx = performance.now();   // (the mark again, whether it turned or you only asked where it is)
    click();
    paintBattery(B);
  }
  /** The battery's mark's strength now: full as the aim turns, then fading (0: gone). */
  function aimAlpha(B, now) {
    if (B.aimFx == null) return 0;
    const t = (now == null ? performance.now() : now) - B.aimFx;
    if (t < 120) return t / 120;
    if (t < AIM_HOLD) return 1;
    if (t < AIM_HOLD + AIM_FADE) return 1 - (t - AIM_HOLD) / AIM_FADE;
    B.aimFx = null;
    return 0;
  }
  const corners = (c, x0, y0, x1, y1, n, t) => [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(([x, y, sx, sy]) => {
    c.fillRect(sx > 0 ? x : x - n, sy > 0 ? y : y - t, n, t);
    c.fillRect(sx > 0 ? x : x - t, sy > 0 ? y : y - n, t, n);
  });
  /** The battery's mark on the field for a moment as the aim turns: the corners of its reach, the crosshair at its
   *  centre, the dotted arcs from its engines; all of it fading together. In the field's px, the window's top at 0. */
  function drawAim(B, ctx) {
    const k = aimAlpha(B);
    if (!k || B.o.defending) return;
    const ents = B.view.ent.filter(e => e.kind === 'engine');
    if (!ents.length) return;
    const sim = B.sim, cam = B.climb, S = cam.S, PX = SS().PX, A = II.siegeArt, y = Math.round(B.y), now = performance.now();
    const col = B.ui.aimCol || (B.ui.aimCol = getComputedStyle(B.hud).getPropertyValue('--sb-aim').trim() || '#ff8a4c');
    let T;
    ctx.save();
    ctx.translate(0, -y);
    ctx.fillStyle = col;
    if (sim.aim === 'forum') {
      const F = sim.F, a = cam.proj(F.x0, F.d1), b = cam.proj(F.x0 + F.w, F.d0);
      T = { X: (a.X + b.X) / 2, Y: (a.Y + b.Y) / 2 };
      ctx.globalAlpha = k * 0.07; ctx.fillRect(a.X, a.Y, b.X - a.X, b.Y - a.Y);
      ctx.globalAlpha = k; corners(ctx, a.X, a.Y, b.X, b.Y, 34, 3);
    } else if (sim.aim === 'walls') {
      const top = cam.wallY - S.WHm * PX;
      T = { X: cam.W / 2, Y: top + 10 };
      ctx.globalAlpha = k * 0.75;
      const off = reduced() ? 0 : Math.floor(now / 70) % 16;
      for (let x = -16 + off; x < cam.W; x += 16) ctx.fillRect(x, top, 9, 2);
    } else {
      const f = sim.fronts[sim.aim], X = cam.proj(f.x, 0).X, half = SIM().TUNE.battery.zone * PX, top = cam.wallY - S.WHm * PX - 8, bot = cam.wallY - 6;
      T = { X, Y: (top + bot) / 2 };
      ctx.globalAlpha = k * 0.07; ctx.fillRect(X - half, top, 2 * half, bot - top);
      ctx.globalAlpha = k; corners(ctx, X - half, top, X + half, bot, 22, 3);
    }
    if (sim.aim !== 'walls') {   // the crosshair
      ctx.globalAlpha = k;
      ctx.fillRect(T.X - 1, T.Y - 23, 3, 15); ctx.fillRect(T.X - 1, T.Y + 8, 3, 15); ctx.fillRect(T.X - 23, T.Y - 1, 15, 3); ctx.fillRect(T.X + 8, T.Y - 1, 15, 3);
    }
    // the dotted arcs, marching from the engines
    ctx.globalAlpha = k * 0.85;
    const march = reduced() ? 0 : (now / 700) % 1;
    ents.forEach(e => {
      const tip = e.of === 'stone' ? A.ONAGER_TIP : A.BALLISTA_TIP, p = cam.proj(e.x + tip.x, e.d), X0 = p.X, Y0 = p.Y - tip.h * PX, top = Math.min(Y0, T.Y) - 120;
      const CX = (X0 + T.X) / 2, CY = 2 * top - (Y0 + T.Y) / 2, len = Math.hypot(T.X - X0, T.Y - Y0) + 200, n = Math.max(8, Math.round(len / 14));
      for (let i = 0; i < n; i++) {
        const u = (i + march) / n, v = 1 - u;
        ctx.fillRect(Math.round(v * v * X0 + 2 * v * u * CX + u * u * T.X) - 1, Math.round(v * v * Y0 + 2 * v * u * CY + u * u * T.Y) - 1, 3, 3);
      }
    });
    ctx.restore();
  }

  // ── The banner, the reserve ─────────────────────────────────────────────────
  function banner(B) {
    const sim = B.sim, ui = B.ui, SI = SIM(), me = !!B.o.defending, alive = SI.alive, nA = sim.a.filter(alive).length, nD = sim.d.filter(alive).length, Bd = window.MORALE.bands;
    // (both bars on one scale, the higher roof: their lengths compare, and the first man lost shows)
    const scale = Math.max(SI.roofOf(sim, 'a'), SI.roofOf(sim, 'd')), pct = x => (100 * Math.max(0, Math.min(1, x / scale))).toFixed(1) + '%';
    ui.sides.forEach((s, i) => {
      const v = sim.morale[s.key], sg = sim.surge[s.key], up = sg > 0, b = v <= 0 ? 'broken' : v < Bd.wavering ? 'wavering' : v < Bd.shaken ? 'shaken' : 'steady';
      set(s.men, s.key === 'a' ? nA : nD);
      if (s.b !== b) {
        // a side climbing back a band says so (not twice in a short while)
        if (s.b && sim.ordered && !sim.over && BAND_RANK[b] > BAND_RANK[s.b] && !(s.heartAt > sim.t - 20)) {
          s.heartAt = sim.t;
          moment(B, { kind: 'omen', text: 'The ' + (s.key === 'a' ? 'storm' : 'garrison') + ' takes heart', bad: i > 0, glyph: 'vexillum' });
        }
        s.b = b; s.word.setAttribute('data-b', b); s.track.setAttribute('data-b', b); s.word.textContent = b[0].toUpperCase() + b.slice(1);
      }
      s.track.style.setProperty('--v', pct(v));
      s.track.style.setProperty('--t1', pct(Bd.shaken));
      s.track.style.setProperty('--t2', pct(Bd.wavering));
      // the surge still fading: the bright end of the bar, or the piece of it a blow has taken for now
      s.track.setAttribute('data-s', up ? 'up' : 'down');
      s.track.style.setProperty('--sg', Math.abs(sg) < 1 ? '0%' : pct(Math.abs(sg)));
      s.track.style.setProperty('--at', pct(up ? Math.max(0, v - sg) : v));
    });
    paintTip(B);
    const left = Math.max(0, Math.round(100 * (1 - sim.t / SI.TUNE.limit)));
    ui.day.style.setProperty('--day', left);
    ui.day.classList.toggle('is-low', left <= 20 && !sim.over);
    const on = !sim.ordered ? 0 : { walls: 1, streets: 2, forum: 3 }[sim.phase] || 1;
    ui.steps.forEach((e, i) => { e.classList.toggle('is-on', i === on); e.classList.toggle('is-done', i < on); });
    ui.hold.hidden = sim.phase !== 'forum' || !sim.ordered;
    ui.hold.style.setProperty('--v', Math.round(100 * Math.min(1, sim.hold / SI.TUNE.hold)) + '%');
  }
  // Why a side stands where it does, while its bar is hovered (long-pressed on touch), as the field's has it.
  function paintTip(B) {
    const ui = B.ui, tip = ui.tip, s = ui.tipSide, sim = B.sim, SI = SIM();
    if (!s) { tip.hidden = true; return; }
    const row = (label, v, cls, signed) => {
      const r = Math.round(v);
      return '<div class="bhud__mortip-row' + (cls ? ' bhud__mortip-row--' + cls : '') + '"><span>' + esc(label) + '</span><b' + (signed && r ? ' class="bhud__mortip-' + (r > 0 ? 'up' : 'down') + '"' : '') + '>' + (signed ? (r > 0 ? '+' + r : r < 0 ? '−' + (-r) : '0') : r) + '</b></div>';
    };
    const side = s.key === 'a' ? 0 : 1, parts = SI.nerveParts(sim, s.key), now = sim.morale[s.key], sum = parts.reduce((t, p) => t + p[1], 0);
    let html = '<div class="bhud__mortip-head">' + esc(s.name) + ' · ' + esc(s.word.textContent) + '</div>';
    parts.forEach(([k, v]) => {
      if (k === 'start') { html += row('Start', v, 'sum'); return; }
      if (Math.abs(v) < 0.5) return;
      const inShare = s.key === 'a' ? sim.fellIn / Math.max(1, sim.start.a) : 0, pc = x => ' ' + Math.round(x * 100) + ' %';
      const w = k === 'losses' ? (s.key === 'a' ? 'Lost at the walls' : 'Losses') + pc(sim.share[s.key] - inShare) : k === 'lossesIn' ? 'Lost in the streets' + pc(inShare) : Array.isArray(NERVE[k]) ? NERVE[k][side] : NERVE[k];
      html += row(w.replace('@', sim.word.toLowerCase()), v, null, true);
    });
    if (Math.abs(now - sum) >= 0.5) html += row(now < sum ? 'Already full' : 'Holds at', now - sum, null, true);
    html += row('Now', Math.max(0, now), 'sum');
    if (tip.getAttribute('data-h') !== html) { tip.setAttribute('data-h', html); tip.innerHTML = html; }
    tip.setAttribute('data-side', s.at);
    tip.hidden = false;
  }
  // What a moment was worth to each side: the number under its word, its track's flash.
  function liftMarks(B, ev) {
    B.ui.sides.forEach(s => {
      if (Math.abs(ev.lift[s.key]) < 0.5) return;
      // (moments close together: one number, their sum)
      s.liftPts = (s.lift ? s.liftPts : 0) + ev.lift[s.key];
      if (s.lift) { s.lift.remove(); clearTimeout(s.liftT); s.lift = null; }
      const pts = Math.round(s.liftPts);
      if (!pts) return;
      const m = s.lift = document.createElement('span'), dir = pts > 0 ? 'up' : 'down';
      m.className = 'sb-nerve__lift sb-nerve__lift--' + dir;
      m.textContent = pts > 0 ? '+' + pts : '−' + (-pts);
      s.track.parentNode.appendChild(m);
      s.liftT = setTimeout(() => { m.remove(); s.lift = null; }, 1500);
      s.track.classList.remove('is-up', 'is-down');
      void s.track.offsetWidth;
      s.track.classList.add('is-' + dir);
    });
  }
  function paintReserve(B) {
    const sim = B.sim, ui = B.ui, SI = SIM(), alive = SI.alive, e = ui.res;
    const me = !!B.o.defending, n = me ? SI.hold.reserve(sim) : sim.a.filter(m => alive(m) && m.role === 'reserve' && m.at === 'field').length;
    const arc = me ? 0 : sim.a.filter(m => alive(m) && m.role === 'archers').length;
    const left = !me && sim.ordered && !sim.over && sim.phase === 'walls' && n && sim.idle > 0 ? Math.ceil(SI.TUNE.idle - sim.idle) : 0;
    e.setAttribute('data-s', left ? 'alarm' : n ? '' : 'none');
    set(e.querySelector('.sb-res__n em'), n);
    const sub = e.querySelector('.sb-res__sub'), html = left ? 'Called off in <b>' + left + ' s</b>' : arc ? 'Archers <b>' + arc + '</b>' : '';
    if (sub.getAttribute('data-h') !== html) { sub.setAttribute('data-h', html); sub.innerHTML = html; }
    if (left && !B.alarmed) { B.alarmed = true; moment(B, { kind: 'omen', text: 'Every assault is spent — send the reserve', great: true, bad: true, glyph: 'cohors' }); }
    if (!left) B.alarmed = false;
  }
  function paintDeck(B) {
    if (B.ui.keys.some(k => !B.sim.fronts[k]) || Object.keys(B.sim.fronts).length !== B.ui.keys.length) { syncWays(B); fit(B); }
    B.ui.keys.forEach(k => paintWay(B, k));
    paintBattery(B);
    paintReserve(B);
  }

  // ── The moments ─────────────────────────────────────────────────────────────
  function moment(B, ev) {
    const me = !!B.o.defending, great = ev.great || GREAT.indexOf(ev.kind) >= 0, bad = ev.bad || (ev.lift ? ev.lift[me ? 'd' : 'a'] < 0 : (me ? BAD_HOLDING : BAD_ATTACKING).indexOf(ev.kind) >= 0);
    const box = B.ui.log;
    if ([...box.children].some(c => !c.classList.contains('is-out') && c.textContent === ev.text)) return;   // (two houses alight on one street: said once)
    const e = document.createElement('span');
    e.className = 'sb-log__l sb-ui' + (great ? ' sb-log__l--big' : '') + (bad ? ' sb-log__l--bad' : '');
    if (ev.front) e.setAttribute('data-go', ev.front);
    e.innerHTML = ico(ev.glyph || MOMENT[ev.kind] || 'signum') + esc(ev.text);
    box.insertBefore(e, box.firstChild);
    const live = [...box.children].filter(c => !c.classList.contains('is-out'));
    live.slice(3).forEach(goOut);
    setTimeout(() => goOut(e), great ? 4200 : 3200);
  }
  function goOut(e) {
    if (e.classList.contains('is-out')) return;
    e.classList.add('is-out');
    setTimeout(() => e.remove(), 310);
  }

  // ── The camera: to a way, a street, a moment's place ────────────────────────
  function lookAt(B, Y) {
    B.yTo = B.climb.clampY(Y - B.o.height * 0.55);
    B.userAt = performance.now();
  }
  function goTo(B, key) {
    const sim = B.sim, cam = B.climb;
    if (key.indexOf('post:') === 0) { const p = sim.posts[key]; if (p) lookAt(B, cam.proj(p.x, sim.F.d0 - 8).Y); return; }
    const f = sim.fronts[key];
    if (!f) return;
    const w = windowOf(B, key);
    lookAt(B, w.y0 + 150);
  }
  // What a way's window shows: the wall; once the storm is in, the head of its column; then the centre's line.
  function windowOf(B, key) {
    const sim = B.sim, cam = B.climb, f = sim.fronts[key], on = stageOf(sim, key), Fb = B.view && B.view.forum;
    let X, Y;
    if (on === 2 && Fb && Fb.front != null) { const p = cam.proj(Fb.cx, Fb.front - 1); X = p.X; Y = p.Y + 40; }
    else if (on === 1) {
      let lead = null;
      sim.a.forEach(m => { if (m.front === key && SIM().alive(m) && (m.at === 'street' || m.at === 'inside' || m.at === 'down') && (!lead || m.d > lead.d)) lead = m; });
      const p = lead ? cam.proj(lead.x, lead.d) : cam.proj(f.x, 0);
      X = p.X; Y = p.Y + 40;
    } else { const p = cam.proj(f.x, 0); X = p.X; Y = p.Y; }
    return { x0: Math.max(0, Math.min(cam.W - 2 * WIN_W, X - WIN_W)), y0: Math.max(0, Y - 150) };
  }
  // Before the order a way's work stands off down the field: drawn in its window, at the wall's foot, so you see what it is.
  function workStand(B, key) {
    const sim = B.sim, f = sim.fronts[key], ent = B.view && B.view.ent;
    if (sim.ordered || !ent) return null;
    const of = key === 'gate' ? ent.find(e => e.kind === 'ram') : ent.find(e => e.front === key && (e.kind === 'tower' || e.kind === 'ladder'));
    const sp = of && (of.kind === 'ram' ? of.sp : of.kind === 'tower' ? of.sp : of.up);
    if (sp) return sp;
    if (f.kind === 'mine') return II.siegeArt.mine();
    return null;
  }
  function paintWindow(B, key) {
    const win = windowOf(B, key), stand = workStand(B, key);
    B.kit.window(B, B.ui.way[key].live, win.x0, win.y0, 0.5, stand ? g => g.drawImage(stand.cv, Math.round(win.x0 + WIN_W - stand.cv.width / 2), Math.round(win.y0 + 148 + stand.oy)) : null);
  }
  function paintSeg(B, k) {
    const live = B.ui.segs[k].live, cam = B.climb, sim = B.sim;
    if (k === 'forum') { const F = sim.F, p = cam.proj(F.x0 + F.w / 2, (F.d0 + F.d1) / 2); B.kit.window(B, live, p.X - 112, p.Y - live.h * 2, 0.25); return; }
    if (k === 'walls') { B.kit.window(B, live, cam.W / 2 - 125, cam.wallY - 170, 0.2); return; }
    const p = cam.proj(sim.fronts[k].x, 0);
    B.kit.window(B, live, p.X - live.w, p.Y - 128, 0.5);
  }
  // An engine on its own ground, drawn again whenever its frame turns; the rule under it filling as it winds back.
  function paintEngines(B) {
    const ui = B.ui, ents = B.view.ent.filter(e => e.kind === 'engine');
    ui.engs.forEach((t, i) => {
      const e = ents[i];
      if (!e) return;
      const full = e.of === 'stone' ? 1.6 : 0.9, v = 1 - Math.max(0, Math.min(1, (e.rel || 0) / full));
      if (t.v !== v) { t.v = v; t.rule.style.setProperty('--v', v.toFixed(2)); }
      const sp = e.cur || (e.frames && e.frames.loaded);
      if (!sp || t.last === sp) return;
      t.last = sp;
      const p = B.climb.proj(e.x, e.d), X = p.X + sp.cv.width / 2 + sp.ox, x0 = Math.max(0, Math.min(B.climb.W - 100, X - 50));
      // (off the world's side, in a narrow window: its ground the nearest there is, the engine drawn on it)
      B.kit.window(B, t.live, x0, p.Y - 64, 0.5, x0 === X - 50 ? null : g => g.drawImage(sp.cv, Math.round(x0 + 50 - sp.cv.width / 2), Math.round(p.Y + sp.oy)));
    });
  }
  // The live windows: one at a time, the slower the dearer each proves (no more than a fortieth of the time on them);
  // now and then a stretch of the battery's aim.
  function windows(B, now) {
    const ui = B.ui;
    if (now < ui.winAt || (B.paused && ui.winDone)) return;
    const keys = ui.keys, segs = Object.keys(ui.segs), t0 = performance.now();
    if (ui.winI >= keys.length) { const k = segs[(ui.winI - keys.length + (ui.segI = (ui.segI || 0) + 1)) % Math.max(1, segs.length)]; if (k) paintSeg(B, k); ui.winI = 0; ui.winDone = true; }
    else paintWindow(B, keys[ui.winI++]);
    ui.winAt = now + Math.max(200, Math.min(3000, (performance.now() - t0) * 40));
  }
  function paintAll(B) {
    B.ui.keys.forEach(k => paintWindow(B, k));
    Object.keys(B.ui.segs).forEach(k => paintSeg(B, k));
    B.ui.engs.forEach(t => { t.last = null; });
    paintEngines(B);
  }

  // ── The setup, the fight, the end ───────────────────────────────────────────
  // Once the camera has settled: the deck rises; your blocks named; Order the storm (or Stand to); the battery's
  // mark shown once.
  function setup(B) {
    const ui = B.ui, me = !!B.o.defending;
    ui.go.hidden = false;
    B.hud.classList.add('is-setup', 'is-deck');
    if (!me) {
      ui.tags = B.groups.a.map(g => {
        if (g.key !== 'archers' && g.key !== 'reserve') return null;
        const m = document.createElement('span');
        m.className = 'sb-mk sb-tag';
        m.textContent = g.label;
        ui.marks.appendChild(m);
        return { m, g };
      }).filter(Boolean);
      B.kit.setupWire(B);
      if (B.climb.works.catapults.length + B.climb.works.ballistae.length) B.aimFx = performance.now();
    }
    B.hudAt = 0;
    banner(B);
    paintDeck(B);
    paintAll(B);
    II.siegePlan.draw(B);
  }
  // The order given: its button goes, the field's names; Pause and Speed live; a flag over each way.
  function ordered(B) {
    const ui = B.ui;
    ui.go.classList.add('is-out');
    setTimeout(() => { ui.go.hidden = true; }, 250);
    B.hud.classList.remove('is-setup');
    ui.tags.forEach(t => t.m.remove());
    ui.tags = [];
    B.hud.querySelectorAll('.sb-sim [disabled]').forEach(b => { b.disabled = false; });
    B.evAt = 0; B.hudAt = 0;
  }
  // The flags over the ways, wherever the window shows them.
  function paintPins(B, place) {
    const cam = B.climb, H = B.o.height, ui = B.ui, top = cam.S.THm * SS().PX + 30, under = B.deckPx || (B.deckPx = deckHeight(B));
    ui.keys.forEach(key => {
      let p = ui.pins[key];
      if (!p) {
        const m = document.createElement('span');
        m.className = 'sb-mk sb-pin sb-ui';
        m.setAttribute('data-way', key);
        m.innerHTML = '<span class="sb-pin__f"></span>';
        ui.marks.appendChild(m);
        p = ui.pins[key] = { m, f: m.firstChild, s: null };
      }
      const s = B.waySt[key];
      if (p.s !== s) {
        p.s = s; p.m.setAttribute('data-s', s);
        p.f.innerHTML = ico(s === 'held' ? 'gladii' : s === 'won' ? 'vexillum' : s === 'lost' ? 'fractum' : 'turris');
      }
      const q = cam.proj(B.sim.fronts[key].x, 0), y = q.Y - B.y - top;
      p.m.hidden = y < 110 || y > H - under;
      place(p.m, q.X, y);
    });
  }
  function fightMoments(B, now) {
    const sim = B.sim;
    for (; B.evAt < sim.events.length; B.evAt++) {
      const ev = sim.events[B.evAt];
      II.audio.siege(ev.why === 'barDown' ? 'barDown' : ev.kind);   // (AUDIO_SIEGE: the ram's blows, the gate, the mine, a bridge, a wreck, a wall taken, a barricade's blows and its fall)
      if (MOMENT[ev.kind]) moment(B, ev);
      if (ev.lift) liftMarks(B, ev);
    }
    // the camera climbs after the fight as it goes forward (not back when a push into the centre fails),
    // unless you have just looked elsewhere
    const rank = { walls: 0, streets: 1, forum: 2 }[sim.phase] || 0;
    if (rank > (B.seenRank || 0)) {
      B.seenRank = rank;
      if (!(B.userAt && now - B.userAt < 6000)) B.yTo = B.climb.frames[sim.phase];
    }
  }
  /** Each frame: the deck and the banner a few times a second; the marks, the engines, a window, the plan's window. */
  function frame(B) {
    if (!B.hud || !climbable(B)) return;
    const now = performance.now(), place = placer(B), H = B.o.height, ui = B.ui;
    if (now - (B.hudAt || 0) > 200) {
      B.hudAt = now;
      banner(B);
      paintDeck(B);
      if (B.phase !== 'setup') fightMoments(B, now);
      if (now - (B.planAt || 0) > 500) { B.planAt = now; II.siegePlan.draw(B); }
    }
    if (B.phase === 'setup') {
      const under = B.deckPx || (B.deckPx = deckHeight(B));
      ui.tags.forEach(({ m, g }) => {
        const p = B.climb.proj(g.x, g.d + 2.5), y = p.Y - B.y - 3.4 * SS().PX;
        m.hidden = y < 110 || y > H - under;
        place(m, p.X, y);
      });
      B.kit.setupFrame(B);
    } else if (B.phase === 'fight') paintPins(B, place);
    paintEngines(B);
    windows(B, now);
    II.siegePlan.draw(B, true);
  }
  function placer(B) {
    const cr = B.o.canvas.getBoundingClientRect(), ar = B.o.area.getBoundingClientRect(), k = cr.width / B.o.width;
    return (m, X, Y) => { m.style.setProperty('--x', Math.round(cr.left - ar.left + X * k) + 'px'); m.style.setProperty('--y', Math.round(cr.top - ar.top + Y * k) + 'px'); };
  }
  // The storm decided: its word over the field; the deck sinks.
  function ending(B, r, won) {
    const card = document.createElement('div');
    card.className = 'sb-end sb-plate sb-plate--rivets sb-ui';
    card.setAttribute('data-win', won ? 'yes' : 'no');
    card.innerHTML = '<b>' + esc(r.why) + '</b>';
    card.addEventListener('click', () => B.kit.finish(B));
    B.hud.classList.add('is-over');
    B.hud.querySelector('.sb-sim').hidden = true;
    Object.values(B.ui.pins).forEach(p => p.m.remove());
    B.ui.pins = {};
    B.hud.appendChild(card);
  }

  // ── The player's hand ───────────────────────────────────────────────────────
  function wireInput(B) {
    const o = B.o, el = B.hud, area = o.area;
    B.plan.addEventListener('click', ev => {
      if (!climbable(B)) return;
      const r = B.plan.getBoundingClientRect(), d = (168 - (ev.clientY - r.top) * 190 / r.height) / 0.88;
      B.yTo = B.climb.clampY(B.climb.wallY - d * SS().PD - o.height / 2);
      B.userAt = performance.now();
    });
    B.onHudClick = ev => {
      const t = ev.target;
      const go = t.closest('.sb-go');
      if (go && B.phase === 'setup') { B.kit.ordered(B); return; }   // its horn: the button's data-audio
      const seg = t.closest('[data-aim]');
      if (seg) { if (!seg.disabled) aimAt(B, seg.getAttribute('data-aim')); return; }
      const st = t.closest('[data-st]');
      if (st) { if (!st.disabled && B.phase === 'setup') { click(); II.siegeHold.step(B, st.closest('[data-way]').getAttribute('data-way'), +st.getAttribute('data-st')); B.hudAt = 0; B.ui.winDone = false; } return; }
      const b = t.closest('button[data-do]');
      if (b) { if (!b.disabled) order(B, b); return; }
      const line = t.closest('[data-go]');
      if (line) { goTo(B, line.getAttribute('data-go')); return; }
      if (t.closest('.ii-q')) return;
      const way = t.closest('[data-way]');
      if (way && climbable(B)) {
        const key = way.getAttribute('data-way'), w = B.ui.way[key];
        click();
        goTo(B, key);
        if (w) { w.el.classList.remove('is-flash'); void w.el.offsetWidth; w.el.classList.add('is-flash'); setTimeout(() => w.el.classList.remove('is-flash'), 620); }
      }
    };
    el.addEventListener('click', B.onHudClick);
    // the storm's keys, as the field's: Space the speed, P pause, R pull out (twice); B turns the aim, 1–4 go to a way
    B.onKey = ev => {
      if (!climbable(B) || B.phase === 'end' || ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA') return;
      const key = ev.key.toLowerCase(), k = { ' ': 'speed', p: 'pause', r: 'out' }[key];
      if (k) {
        const b = el.querySelector('.sb-sim button[data-do="' + k + '"]');
        if (b && !b.disabled) { ev.preventDefault(); order(B, b); }
      } else if (key === 'b' && B.ui.segs.walls) {
        const list = ['walls', 'left', 'gate', 'right', 'forum'].filter(q => !B.ui.segs[q].el.disabled), i = list.indexOf(B.sim.aim);
        if (list.length) aimAt(B, list[(i + 1) % list.length]);
      } else if (/^[1-4]$/.test(key) && B.ui.keys[+key - 1]) goTo(B, B.ui.keys[+key - 1]);
    };
    document.addEventListener('keydown', B.onKey);
    // climbing: drag the field, or the wheel
    B.onDown = ev => { if (!climbable(B) || B.carry || ev.target.closest('.sb-ui, .sb-hud button')) return; B.drag = { y0: ev.clientY, cy: B.y }; };
    B.onMove = ev => { if (!B.drag) return; const k = o.height / Math.max(1, o.canvas.getBoundingClientRect().height); B.yTo = null; B.userAt = performance.now(); B.y = B.climb.clampY(B.drag.cy - (ev.clientY - B.drag.y0) * k); };
    B.onUp = () => { B.drag = null; };
    B.onWheel = ev => { if (!climbable(B)) return; B.userAt = performance.now(); B.yTo = B.climb.clampY((B.yTo != null ? B.yTo : B.y) + ev.deltaY); };
    area.addEventListener('pointerdown', B.onDown);
    window.addEventListener('pointermove', B.onMove);
    window.addEventListener('pointerup', B.onUp);
    area.addEventListener('wheel', B.onWheel, { passive: true });
  }
  // An order: Pause, Speed, Pull out (asked twice); a way's answer (its plate sinks, the deck looks again at once).
  function order(B, b) {
    const k = b.getAttribute('data-do'), me = !!B.o.defending;
    click();
    if (k === 'pause') {
      if (B.phase !== 'fight') return;
      B.paused = !B.paused; b.textContent = B.paused ? 'Resume' : 'Pause'; b.classList.toggle('is-on', B.paused); II.battle.hud.paused(B.paused);
    } else if (k === 'speed') {
      if (B.phase !== 'fight') return;
      B.speed = B.speed === 1 ? 2 : B.speed === 2 ? 4 : 1; b.textContent = 'Speed ' + B.speed + 'x';
    } else if (k === 'out') {
      if (B.outArmed) { B.kit.pullOut(B); return; }
      const word = me ? 'Abandon' : 'Pull out';
      B.outArmed = true; b.textContent = word + '?'; b.classList.add('is-armed');
      setTimeout(() => { B.outArmed = false; b.textContent = word; b.classList.remove('is-armed'); }, 3000);
    } else if (B.phase === 'fight') {
      II.siegeSim.order(B.sim, k, b.getAttribute('data-f'));
      const a = b.closest('.sb-ask');
      if (a) sink(a);
      B.hudAt = 0;
    }
  }
  function stop(B) {
    const area = B.o.area;
    if (B.ui && B.ui.ro) B.ui.ro.disconnect();
    if (B.hud) { B.hud.removeEventListener('click', B.onHudClick); B.hud.remove(); }
    area.removeEventListener('pointerdown', B.onDown);
    window.removeEventListener('pointermove', B.onMove);
    window.removeEventListener('pointerup', B.onUp);
    area.removeEventListener('wheel', B.onWheel);
    document.removeEventListener('keydown', B.onKey);
  }

  window.II = window.II || {};
  II.siegeHud = { build, setup, ordered, frame, ending, stop, drawAim, aimAlpha };
})();

;
// js/siege-battle.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-battle.js — the storm (docs/features/Implemented/siege-v2.md §8, §13–14; 5c-2: its opening). battle.js
// hands a storm over (battleContext.storm) with its season, weather, hour and augury resolved as a
// field battle's own. Its stage is the storm's scene (stage, drawStage: the augury, the camp and the
// wheel play over the town); then run(): the attackers' columns march up from below to their places
// before the works, in the one-screen view, the garrison already on its walls, at its gate and in its
// forum; the camera settles at the wall (the climbing camera); the storm's HUD (siege-battle-hud.js) and Order
// the storm. The fight (5d): the model (siege-sim.js) stepped in fixed steps, its men drawn where it puts them
// (siege-battle-view.js); the camera climbs after the fight into the streets and the forum. Its end hands the
// survivors back (o.finish); Pull out before the order leaves with nothing fought (o.withdraw).
// Figures are { x, d (m), h (m up: the wall-walk), fid, cls (draw class), tier, look, dir, frame },
// drawn between the scene's pieces by depth (II.siegeScene.draw's figures hook).
// Load order: after siege-sim.js, siege-battle-view.js and siege-battle-hud.js. Public surface: II.siegeBattle.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const SS = () => II.siegeScene;
  const RISE = 32;             // m the columns march up to their places …
  const PACE = 11;             // … at this pace (m/s), slowing to the halt
  const FADE = 0.7;            // s for the camera to settle from the one-screen view at the wall
  const STEP = 0.1;            // s: the fight's model steps (fixed), its view each frame
  const CLOCK = 2;             // the storm's seconds a second at Speed 1x (its walks, its blows, its climbs)
  const ENDING = 3.2;          // s the storm's end is shown before its result
  const GUARD = 40;            // the most men the gate's guard keeps behind it
  const hash = k => { const h = Math.sin(k * 12.9898 + 78.233) * 43758.5453; return h - Math.floor(h); };

  /** battle.js's horizonFrac for a storm: the one-screen view's horizon over the armies' field. */
  function horizonFrac(viewH, bandPx) { return SS().oneHorizon(viewH + bandPx) / Math.max(1, viewH); }

  // ── The stage ───────────────────────────────────────────────────────────────
  // o: { width, height, attacker, defender (art fids), defenderRegion, lvl, seed, siege (the siege's
  //   context), storm: { land, works, breach, breached, onExit }, atmo: { season, weather, light } }.
  function stage(o) {
    const st = o.storm || {}, region = o.defenderRegion, sc = o.siege || {};
    const real = region && region.id && String(region.id).indexOf('sbx_') !== 0;
    const params = { width: o.width, height: o.height, town: SS().townOf(o.defender, real ? region : null), flag: o.defender, lvl: Math.max(1, o.lvl || 1),
      seed: (o.seed >>> 0) || 7, land: st.land || (real ? SS().landOf(region) : { kind: 'plain' }), atmo: Object.assign({}, o.atmo),
      works: st.works || { gate: 'ram', left: 'ladders', right: 'ladders', catapults: 0, ballistae: 0 },
      breach: st.breach != null ? st.breach : sc.breachProgress || 0, breached: st.breached != null ? !!st.breached : !!sc.breached, stage: 'before' };
    const one = SS().begin(params, 'one');
    return { params, one: one.cam, climb: null, jobs: { atmo: params.atmo, one, climb: null } };
  }
  // The town made while the camp stands before it (docs/features/performance-checks-2d.md, check 33): at the tap only its sky
  // is there, which is all a camp shows of it; the rest a step at a time, a few ms a frame, under the weather and the light
  // the omen will bring (ahead: once as the camp opens, again as the omen is rolled). run() finishes what is left.
  // Without a camp the stage itself is seen: whole() at once.
  const whole = S0 => { S0.jobs.one.finish(); };
  // (l: { weather, light, forcedLight, omen }: battle.js) The look the storm is fought in.
  function atmoOf(P, l) {
    const look = II.scene.weatherLook(l.weather, 'none');
    const light = l.forcedLight || (window.BATTLE_OMEN_LIGHTS && l.omen && window.BATTLE_OMEN_LIGHTS[l.omen.id]) || (look.sky !== 'none' ? 'day' : l.light);
    return Object.assign({}, P.atmo, { weather: l.weather, light });
  }
  const sameLook = (a, b) => a.weather === b.weather && a.light === b.light;
  function aim(S0, atmo) {
    const P = Object.assign({}, S0.params, { atmo });
    if (!sameLook(S0.jobs.atmo, atmo)) S0.jobs = { atmo, one: SS().begin(P, 'one'), climb: null };   // the shadows and snow as then
    return () => S0.jobs.climb || (S0.jobs.climb = SS().begin(Object.assign({}, P, { movable: true }), 'climb'));   // its ram, towers, ladders the fight's
  }
  function ahead(S0, l, isCurrent) {
    const climb = aim(S0, atmoOf(S0.params, l)), jobs = S0.jobs, turn = S0.turn = {};
    (function go() {
      if (S0.turn !== turn || !isCurrent()) return;
      const t = performance.now();
      while (performance.now() - t < (S0.hurry ? 14 : 5)) if (jobs.one.step() && climb().step()) return;
      requestAnimationFrame(go);
    })();
  }
  // Whether it is all made: the camp asks as it is about to give way, and stays till it is (omen-camp.js whenReady); from
  // then on bigger steps.
  function aheadReady(S0) { S0.hurry = true; return S0.jobs.one.done && !!S0.jobs.climb && S0.jobs.climb.done; }
  /** The stage under the augury (battle-render.js drawStage): the one-screen view. */
  function drawStage(ctx, s) { SS().draw(ctx, s.storm.one, 0); }

  // ── Who stands where ────────────────────────────────────────────────────────
  // A storm is fought on foot: every horseman — a beast's crew too — gets off his mount, his people's light
  // foot for it (its look, its stats), his own arm kept for what the storm costs it (arm); a horse archer
  // gets off his and fights as his people's archers on foot (no horses on the walls or the roofs).
  function afoot(roster) {
    const US = window.UnitSprites, mounted = c => !!(US && US.FRAMES && (US.FRAMES[c] || []).indexOf('gal0') >= 0);
    return roster.map(u => (u.type === 'cav' ? Object.assign({}, u, { type: 'light', arm: 'cav', cls: US ? US.drawClass('light', null) : 'light', look: null, special: null, was: u.special || null })
      : mounted(u.cls) ? Object.assign({}, u, { cls: US.drawClass(u.type, null), look: null }) : u));
  }
  // Each man's unit (u.unit): his army's unit, else his kind's men in tens — a unit stands whole in one
  // place, and is what the setup moves (the roster keeps a unit's men together).
  function units(roster) {
    let key = null, n = 0, seq = 0;
    roster.forEach(u => {
      const id = u.unitId != null ? 'u' + u.unitId : (u.arm || u.type) + ':' + (u.tier || 1) + ':' + (u.was || u.special || '');
      if (id !== key || (u.unitId == null && n >= 10)) { key = id; n = 0; seq++; }
      n++; u.unit = seq;
    });
    return roster;
  }
  const unitsOf = list => { const out = []; list.forEach(u => { const l = out[out.length - 1]; if (l && l[0].unit === u.unit) l.push(u); else out.push([u]); }); return out; };
  // Split a list into parts by weights, unit by unit: each to the part furthest short of its share (an
  // empty part first, while there are units for it).
  function split(list, weights) {
    const tot = weights.reduce((s, w) => s + w, 0) || 1, out = weights.map(() => []);
    unitsOf(list).forEach(un => {
      let best = 0, bs = -Infinity;
      weights.forEach((w, i) => { const sc = (out[i].length ? 0 : 1e6) + list.length * w / tot - out[i].length; if (sc > bs) { bs = sc; best = i; } });
      out[best].push(...un);
    });
    return out;
  }
  // The first units off a list to make up n men (the last of them whole), no more than most units.
  function take(list, n, most) {
    let k = 0, u = 0;
    for (const un of unitsOf(list)) { if (k >= n || u >= (most || Infinity)) break; k += un.length; u++; }
    return list.splice(0, k);
  }
  const facing = x => (x < 0 ? 1 : -1);   // toward the gate's road
  // A block's men by unit, its front at (x, d): each unit a small block of its own (5 files and 2 ranks to a
  // unit of ten; a small one in a rank), so many side by side (across), their rows back from the front, a gap
  // between units; each man's place (tx, td), his rank in the block (row: the order it steps off in), his
  // facing (toward the gate's road; the gate's column toward its middle). The widest row of units (m).
  const UGAP = 0.8, DX = 1.2, DD = 1.7;
  const uFiles = un => Math.min(5, Math.ceil(un.length / 2));
  const acrossOf = g => Math.max(g.across, Math.ceil(unitsOf(g.men).length / g.shelves));
  const widthOf = g => { const un = unitsOf(g.men).slice(0, acrossOf(g)); return un.reduce((w, u) => w + uFiles(u) * DX, 0) + Math.max(0, un.length - 1) * UGAP; };
  function pack(g) {
    const all = unitsOf(g.men);
    let row0 = 0, dAt = g.d;
    for (let k = 0; k < all.length; k += g.across) {
      const row = all.slice(k, k + g.across), w = row.reduce((t, un) => t + uFiles(un) * DX, 0) + (row.length - 1) * UGAP;
      let x0 = g.x - w / 2, ranks = 0;
      row.forEach(un => {
        const f = uFiles(un);
        un.forEach((m, i) => {
          const r = Math.floor(i / f), inRow = Math.min(f, un.length - r * f), x = x0 + f * DX / 2 + ((i % f) - (inRow - 1) / 2) * DX;
          Object.assign(m, { tx: x + (m.ph - 0.5) * 0.3, td: dAt - r * DD, row: row0 + r, face: g.key === 'gate' ? (x < g.x ? 1 : -1) : facing(g.x) });
        });
        x0 += f * DX + UGAP; ranks = Math.max(ranks, Math.ceil(un.length / f));
      });
      dAt -= ranks * DD + UGAP; row0 += ranks;
    }
  }

  // The attackers by the works, unit by unit: the gate column, a column at the battery's breach, each wall
  // front's party (a tower's, a ramp's, two ladders'), the sappers at a mine, the archers behind their
  // mantlets, the reserves. The groups (for the marks, the plan and the setup: each its men) and the figures
  // at their places (m).
  function deployAttackers(roster, Wk, breached) {
    units(roster);
    const by = t => roster.filter(u => u.type === t), groups = [], figs = [];
    // (a big army's blocks wider, not deeper than the field below them)
    const shelvesAt = d => Math.max(2, Math.floor((d - II.siegeTown.kit.DMIN - 2) / (2 * DD + UGAP)));
    const assault = [{ key: 'gate', label: 'Gate', x: 0, d: -22, across: 2, w: 2 }];
    if (breached) assault.push({ key: 'breach', label: 'Breach', x: Wk.breachX, d: -20, across: 2, w: 2 });   // the battery's breach
    Wk.towers.forEach(x => assault.push({ key: 'tower', label: 'Tower', x, d: -30, across: 2, w: 1.5 }));
    Wk.ramps.forEach(x => assault.push({ key: 'ramp', label: 'Ramp', x, d: -24, across: 2, w: 1.5 }));
    Wk.ladders.forEach(x => assault.push({ key: 'ladders', label: 'Ladders', x, d: -16, across: 1, w: 1 }));
    const heavy = split(by('heavy'), assault.map(g => g.w));
    assault.forEach((g, i) => groups.push(Object.assign(g, { men: heavy[i], shelves: shelvesAt(g.d) })));
    const light = by('light');
    Wk.mines.forEach(x => groups.push({ key: 'mine', label: 'Mine', x, d: -31, across: 1, shelves: 1, men: take(light, 8, 1) }));
    // the archers at their stands (Wk.archers): one between the gate's column and a wall front's in the
    // middle of the gap (a unit wide, 3 deep at most, a 1 m lane either side; none if a unit won't fit),
    // the rest beyond the fronts, 4 units deep at most; the reserves below them, each from just outside the
    // battery's middle engines outward
    const cols = groups.slice(), edge = g => Math.abs(g.x) - widthOf(g) / 2, gateTo = widthOf(cols[0]) / 2, stands = [];
    Wk.archers.forEach(st => {
      if (!st.between) return stands.push({ x: st.x, across: 2, shelves: 4 });
      const to = Math.min(20, ...cols.filter(g => g.x * st.x > 0).map(edge));
      if (to - gateTo - 2 >= 5 * DX) stands.push({ x: Math.sign(st.x) * (gateTo + to) / 2, across: 1, shelves: 3, between: true });
    });
    const arc = by('arc'), each = Math.ceil(arc.length / stands.length);
    stands.filter(st => st.between).forEach(st => { st.men = take(arc, each, st.shelves); });
    const beyond = stands.filter(st => !st.between), rest = split(arc, beyond.map(() => 1));
    beyond.forEach((st, i) => { st.men = rest[i]; });
    stands.forEach(st => groups.push({ key: 'archers', label: 'Archers', x: st.x, d: -24, across: st.across, shelves: st.shelves, men: st.men }));
    split(light, [1, 1]).forEach((men, i) => {
      const g = { key: 'reserve', label: 'Reserve', x: 0, d: -40, across: 2, shelves: 3, men };
      g.x = (i ? 1 : -1) * (18.5 + widthOf(g) / 2);
      groups.push(g);
    });
    const live = groups.filter(g => g.men.length);
    live.forEach((g, gi) => {
      g.across = acrossOf(g);
      g.men = g.men.map((u, i) => Object.assign({}, u, { side: 'a', h: 0, group: gi, ph: hash(gi * 7.7 + i * 3.1 + 0.37), frame: u.type === 'arc' ? 'rest' : 'stand' }));
      pack(g);
      g.men.forEach(f => { f.x = f.tx; f.d = f.td; f.dir = f.face; figs.push(f); });
      g.n = g.men.length;
    });
    return { groups: live, figs };
  }
  // Before the order, two of your units change places (the setup's drag): each takes the other's place in
  // its block — its part the block's (siege-sim.js assign) — the blocks laid out afresh; the men walk there.
  function swapUnits(B, ua, ub) {
    const A = B.groups.a, men = u => B.figs.filter(f => f.side === 'a' && f.unit === u), ma = men(ua), mb = men(ub);
    if (ua === ub || !ma.length || !mb.length) return false;
    const ga = A[ma[0].group], gb = A[mb[0].group], la = unitsOf(ga.men), lb = ga === gb ? la : unitsOf(gb.men);
    la[la.findIndex(un => un[0].unit === ua)] = mb;
    lb[lb.findIndex(un => un[0].unit === ub)] = ma;
    ga.men = [].concat(...la); gb.men = [].concat(...lb);
    ma.forEach(f => { f.group = A.indexOf(gb); }); mb.forEach(f => { f.group = A.indexOf(ga); });
    ma.concat(mb).forEach(f => II.siegeSim.assign(B.sim, f));
    [ga, gb].forEach(g => { pack(g); g.n = g.men.length; });
    return true;
  }
  // The roofs' men: on the flat roofs that line the ways' streets, from the wall to short of the
  // forum, two a roof — back from its front edge and in from its street side (not on its lip); drawn
  // over their building (sd: their depth for the drawing), the nearest the wall first.
  function roofSpots(S, breachX) {
    const SIM = II.siegeSim, streets = [...new Set([0, SIM.streetFor(S, S.fronts.left), SIM.streetFor(S, S.fronts.right)].concat(breachX != null ? [SIM.streetFor(S, breachX)] : []))];
    const spots = [];
    S.lots.forEach(L => {
      if (!L.roofH || L.d < 8 || L.d > S.F.d0 - 8) return;
      streets.forEach(sx => {
        const hw = sx === 0 ? 3.5 : 3, back = Math.max(1.4, Math.min(2.6, L.dep * 0.35));
        let edge = null, dir = 0;
        if (L.x >= sx + hw - 1 && L.x - (sx + hw) < 3) { edge = L.x; dir = 1; } else if (L.x + L.w <= sx - hw + 1 && (sx - hw) - (L.x + L.w) < 3) { edge = L.x + L.w; dir = -1; }
        if (edge != null && L.w > 4) [1.3, 2.7].forEach(i => spots.push({ x: edge + dir * i, d: L.d + back, h: L.roofH, sd: L.d - 0.02, face: -dir }));
      });
    });
    spots.sort((p, q) => p.d - q.d);
    return spots;
  }
  // The garrison: archers and men on the wall-walk (behind the parapet) and the flat towers' tops — none
  // where the battery has breached it (breachX) — a guard behind the gate, one in the breach, a post in
  // each street the ways in lead up, the reserve in the forum, its horse there. st: the player's stations
  // when holding the walls (siege-battle-defend.js) — men more or less on a stretch or at the gate than these
  // rules would put there, from or to the reserve: { left, right, gate }.
  function deployDefenders(roster, S, breachX, Wk, st) {
    const by = t => roster.filter(u => u.type === t), figs = [], groups = [];
    const slots = [], gap = breachX != null ? 11 / 2 + 1 : 0;
    st = st || {};
    const stretch = x => (Math.abs(x - S.fronts.left) < Math.abs(x) ? 'left' : Math.abs(x - S.fronts.right) < Math.abs(x) ? 'right' : null);
    const fewer = { left: Math.max(0, -(st.left || 0)), right: Math.max(0, -(st.right || 0)) };
    let prev = -400;
    const spans = [];
    S.towers.slice().sort((a, b) => a - b).forEach(t => { spans.push([prev, t - S.TWm / 2]); prev = t + S.TWm / 2; });
    spans.push([prev, 400]);
    spans.forEach(([a, b]) => { for (let x = a + 1; x < b - 0.6; x += 1.8 + hash(x * 7) * 1.4) if (Math.abs(x) < 80 && !(gap && Math.abs(x - breachX) < gap)) slots.push(x); });
    slots.sort((p, q) => Math.abs(p) - Math.abs(q));
    let arc = by('arc'), foot = by('heavy').concat(by('light'));
    const walkH = S.walkH;
    slots.forEach((x, i) => {
      if (fewer[stretch(x)] > 0) { fewer[stretch(x)]--; return; }
      const takeArc = arc.length && (i % 5 < 3 || !foot.length), u = takeArc ? arc.shift() : foot.length > 4 ? foot.shift() : null;
      if (u) figs.push(Object.assign({}, u, { side: 'd', x, d: 0.7, h: walkH, dir: hash(x) < 0.5 ? 1 : -1, frame: u.type === 'arc' ? 'rest' : 'stand', wall: true, ph: hash(x * 3) }));
    });
    // (more on a stretch than its places: a file behind, foot from the reserve)
    ['left', 'right'].forEach(k => {
      const near = slots.filter(x => stretch(x) === k).sort((p, q) => Math.abs(p - S.fronts[k]) - Math.abs(q - S.fronts[k]));
      for (let i = 0; i < (st[k] || 0) && foot.length && near.length; i++) {
        const x = near[i % near.length];
        figs.push(Object.assign({}, foot.shift(), { side: 'd', x, d: 1.7 + Math.floor(i / near.length), h: walkH, dir: hash(x + i) < 0.5 ? 1 : -1, frame: 'stand', wall: true, ph: hash(x * 3 + i) }));
      }
    });
    if (S.C.towerRoof === 'flat') S.towers.forEach(t => [-1.6, 1.6].forEach((o, i) => {
      if (!arc.length || Math.abs(t) > 80) return;
      // (on its roof, drawn behind the tower's face: seen over its merlons)
      figs.push(Object.assign({}, arc.shift(), { side: 'd', x: t + o, d: -0.3, h: S.THm - 0.2, dir: i ? -1 : 1, frame: 'stand', wall: true, ph: hash(t + i) }));
    }));
    // the gate's guard (a quarter of the foot left, at most GUARD) behind the gate; a breach's in its gap
    // (an eighth); the rest the forum's reserve, packed in the forum with its horse on the back rows —
    // where the fight's view keeps them
    foot = foot.concat(arc);
    // a flat-roofed town's roofs along the streets (siege-v2.md §15b), from its reserve — the walls keep
    // theirs: its archers left over first, then its light foot (javelins, the roofs' tiles)
    const spots = S.C.roofArchers ? roofSpots(S, breachX) : [];
    const up = foot.filter(u => u.type === 'arc').concat(foot.filter(u => u.type === 'light'))
      .slice(0, Math.min(spots.length, Math.round(by('arc').length * II.siegeSim.TUNE.roof.share)));
    up.forEach((u, i) => {
      const p = spots[i];
      figs.push(Object.assign({}, u, { side: 'd', x: p.x, d: p.d, h: p.h, sd: p.sd, roof: true, wall: true, dir: p.face, frame: u.type === 'arc' ? 'rest' : 'stand', ph: hash(p.x * 3.1 + p.d) }));
    });
    foot = foot.filter(u => up.indexOf(u) < 0);
    const L = II.siegeView.layout, nG = Math.max(0, Math.min(GUARD, foot.length, Math.round(foot.length * 0.25) + (st.gate || 0))), guard = foot.slice(0, nG);
    const nB = breachX != null ? Math.min(GUARD, Math.round(foot.length * 0.12)) : 0, inBreach = foot.slice(nG, nG + nB);
    // a post on each street the ways in lead up, where it opens on the forum
    const SIM = II.siegeSim, T = SIM.TUNE.street;
    const streets = [...new Set([0, SIM.streetFor(S, S.fronts.left), SIM.streetFor(S, S.fronts.right)].concat(breachX != null ? [SIM.streetFor(S, breachX)] : []))];
    const nP = Math.max(T.post[0], Math.min(T.post[1], Math.round(foot.length * T.share)));
    let at = nG + nB;
    const posts = streets.map(sx => { const list = foot.slice(at, at + nP); at += list.length; return { sx, list }; });
    const reserve = foot.slice(at), beast = II.siegeSim.beast, horse = by('cav').filter(u => !beast(u)), beasts = by('cav').filter(beast);
    const Fb = L.forumBlocks(S.F, reserve.length, horse.length, 0, 0, beasts.length);
    const put = (u, p, extra) => figs.push(Object.assign({}, u, { side: 'd', x: p.x, d: p.d, h: p.h || 0, dir: p.x < Fb.cx ? 1 : -1, ph: hash(p.x * 1.7 + p.d * 3.1) }, extra));
    guard.forEach((u, i) => put(u, L.guardSlot(i, guard.length, breachX != null), { guard: 'gate', dir: i % 2 ? -1 : 1 }));   // (breached, the gate broken: in its gateway)
    inBreach.forEach((u, i) => put(u, L.breachGuardSlot(breachX, i, inBreach.length), { guard: 'breach', dir: i % 2 ? -1 : 1 }));
    const barred = new Set((Wk.barricades || []).map(k => (k === 'gate' ? 0 : SIM.streetFor(S, S.fronts[k]))));   // (each at its barricade)
    posts.forEach(({ sx, list }) => list.forEach((u, i) => put(u, L.postSlot(S.F, sx, i, list.length, barred.has(sx) ? SIM.barricadeAt(S) + 1.2 : null), { post: sx, dir: i % 2 ? -1 : 1 })));
    reserve.forEach((u, i) => put(u, Fb.foot(i)));
    horse.forEach((u, i) => put(u, Fb.horse(i)));
    beasts.forEach((u, i) => put(u, Fb.beast(i)));
    groups.push({ key: 'guard', label: 'Gate guard', x: 0, d: 2.5, n: guard.length }, { key: 'forum', label: 'Forum', x: Fb.cx, d: Fb.front, n: reserve.length });
    if (horse.length) groups.push({ key: 'horse', label: 'Horse', x: Fb.cx, d: Fb.hFront, n: horse.length });
    if (beasts.length) groups.push({ key: 'horse', label: (II.armies.specialById(beasts[0].special) || {}).name || 'Elephants', x: Fb.cx, d: Fb.eFront, n: beasts.length });
    figs.forEach(f => { if (!f.frame) f.frame = f.type === 'arc' ? 'rest' : 'ease'; });
    return { groups, figs };
  }

  // ── Drawing the men ─────────────────────────────────────────────────────────
  // A figure at its place on a camera: its feet at (x, d) — d scaled into the one-screen view's
  // narrower approach, raised h on the wall.
  // (on the wall: at the wall's face, d behind it and h up; before it, the one-screen view's narrower
  // approach scales the depth — as the scene lays the works)
  const depthOn = (cam, f) => (f.d < 0 && !f.wall ? f.d * cam.near : f.d);
  function at(cam, f) {
    if (f.wall) { const p = cam.proj(f.x, 0); return { X: p.X, Y: p.Y - f.d * SS().PD - f.h * SS().PX, s: 1 }; }
    const p = cam.proj(f.x, depthOn(cam, f));
    return { X: p.X, Y: p.Y - (f.h || 0) * SS().PX * p.s, s: p.s };   // (a man on his ladder, raised)
  }
  // A man's picture: his unit's, in his pose, standing or fallen, on the ground with his shadow or on the wall without — kept for
  // the battle by what it is of, and on him till one of these changes. (Asked of the kit for each man each frame, his people's
  // whole palette was sorted and written out to find it; and the kit keeps 128, fewer than a big storm's men have.)
  const _arts = new Map();
  function artOf(US, f, dead, scale) {
    const frame = f.frame || 'stand', wall = !!f.wall;
    if (f._aE && f._aF === frame && f._aD === dead && f._aW === wall && f._aS === scale) return f._aE;
    const k = f.fid + '|' + f.cls + '|' + (f.tier || 1) + '|' + (f.look || '') + '|' + frame + '|' + (dead ? 'f' : wall ? 'w' : 'l') + '|' + scale;
    let e = _arts.get(k);
    if (!e) { e = US.getBattleSprite(f.fid, f.cls, { shadows: !wall && !dead, fallen: dead, rasterScale: scale, variant: { tier: f.tier || 1, look: f.look || null, frame } }); if (!e) return null; _arts.set(k, e); }
    f._aE = e; f._aF = frame; f._aD = dead; f._aW = wall; f._aS = scale;
    return e;
  }
  // (the fallen as the field lays them: the kit's fallen raster, a man toppled about his feet, a horse
  // lying as it is painted)
  // M: the transform of what he stands in; his own — his place in whole px, toppling, his way and the depth's scale, his cell's
  // foot — worked out here and set in one call (it was seven of the canvas's).
  function drawFig(ctx, f, X, Y, s, rs, M) {
    const US = window.UnitSprites;
    if (!US) return;
    const dead = f.at === 'dead', e = artOf(US, f, dead, rs * s);
    if (!e) return;
    const cell = US.cellFor ? US.cellFor(f.cls) : (f.cls === 'cav' ? US.CELL_CAV : US.CELL_INF), dir = f.dir || 1, x = Math.round(X), y = Math.round(Y);
    let a = dir * s, b = 0, c = 0, d = s;
    if (dead && f.type !== 'cav') {                              // toppling
      const r = dir * (f.ph < 0.5 ? 1 : -1) * (Math.PI / 2) * (f.fallK != null ? f.fallK : 1), co = Math.cos(r), si = Math.sin(r);
      a = co * dir * s; b = si * dir * s; c = -si * s; d = co * s;
    }
    const tx = x - a * cell.w / 2 - c * cell.h, ty = y - b * cell.w / 2 - d * cell.h;
    ctx.setTransform(M.a * a + M.c * b, M.b * a + M.d * b, M.a * c + M.c * d, M.b * c + M.d * d, M.a * tx + M.c * ty + M.e, M.b * tx + M.d * ty + M.f);
    ctx.drawImage(e.image, e.sx, e.sy, e.sw, e.sh, e.dx, e.dy, e.dw, e.dh);
  }
  // The scene's figures hook: the men standing between depth dHi and dLo, far to near — on the
  // climbing camera the works that move among them (the fallen first at their depth, under the living).
  // (box: a way's small window, its world px: only the men in it)
  function figuresHook(B, cam, rs, y, box) {
    const x0 = box ? box.x0 : 0, x1 = box ? box.x1 : cam.W, y0 = box ? box.y0 : y, y1 = box ? box.y1 : y + B.o.height, list = [];
    B.figs.forEach(f => {
      if (f.hidden) return;                                     // (a man run out of sight: gone)
      const p = at(cam, f);
      if (p.X < x0 - 40 || p.X > x1 + 40 || p.Y < y0 - 60 || p.Y > y1 + 60) return;
      f._z = (f.sd != null && (f.at === 'roof' || f.diedAt === 'roof') ? f.sd : depthOn(cam, f)) + (f.at === 'dead' ? 0.05 : 0);   // (on a roof: over his building)
      f._p = p;
      list.push(f);
    });
    if (cam.kind === 'climb' && B.view) B.view.ent.forEach(e => { e._z = e.d; list.push(e); });
    list.sort((p, q) => q._z - p._z);
    let i = 0, M = null;
    return (ctx, dHi, dLo) => {
      if (i >= list.length || !(list[i]._z > dLo)) return;
      M = M || ctx.getTransform();                              // (the same for every depth: the scene's own)
      let own = true;
      for (; i < list.length && list[i]._z > dLo; i++) {
        const f = list[i];
        if (f.kind) { if (!own) { ctx.setTransform(M); own = true; } II.siegeView.drawEntity(ctx, cam, f); continue; }
        drawFig(ctx, f, f._p.X, f._p.Y, f._p.s, rs, M);
        own = false;
      }
      if (!own) ctx.setTransform(M);
    };
  }

  // ── The opening ─────────────────────────────────────────────────────────────
  // o (battle.js): { ctx, canvas, width, height, renderState, area, opening, isCurrent, atk / def:
  //   { fid, name, roster }, omen, weather, light, forcedLight, omenSky, storm, siege, atmosphereOpts }.
  function run(o) {
    const S0 = o.renderState.storm, P = S0.params, area = o.area;
    // The augury has spoken: the weather it turned to, the light it brought (as battle.js after it)
    const look = II.scene.weatherLook(o.weather, 'none');
    const look0 = atmoOf(P, o), light = look0.light;
    const atmo = Object.assign(o.atmosphereOpts, { sky: look.sky, ambient: look.ambient, weather: o.weather, reveal: 1,
      omenSky: ['golden', 'ravens', 'lightning'].indexOf(o.omenSky) >= 0 ? o.omenSky : 'none', omenLight: light });
    S0.turn = null;
    const climb = aim(S0, look0);
    S0.one = S0.jobs.one.finish();
    S0.climb = climb().finish();
    area.classList.add('battle-storm');
    area.classList.remove('battle-augury');
    const B = { o, S0, one: S0.one, climb: S0.climb, phase: 'march', t0: performance.now(), y: 0, yTo: null, fade: null, stopped: false, atmo,
      speed: 1, paused: false, acc: 0, last: null, rt: 0,
      // (the camp's last frame, held while the storm made ready, dissolving into it — omen-camp.js; else its
      // haze clearing off the storm as off the field and the sea, battle-march.js, battle-naval.js)
      veil: (op => !op || !op.camped || op.skipped ? null : op.cover ? { cover: op.cover, at: 0 } : op.veilColor ? { color: op.veilColor, at: 0 } : null)(o.opening) };
    // The sky's own clock (tick, in frame): its strikes and ravens over the town. (Its snow and rain: weatherFx.)
    B.sky = Object.assign({}, atmo, { ambient: 'none', width: o.width, height: o.height, horizonY: B.climb.horizonY });
    B.skyAcc = 0;
    II.scene.initAtmosphere(B.sky, { keepClouds: true });
    const breachX = !!P.breached && P.breach >= 100 ? B.climb.works.breachX : null;
    const A = deployAttackers(afoot(o.atk.roster), B.climb.works, breachX != null), D = deployDefenders(afoot(o.def.roster), B.climb.S, breachX, B.climb.works);
    B.groups = { a: A.groups, d: D.groups };
    B.figs = A.figs.concat(D.figs);
    // the fight's model: the works the siege built, the walls' arrows its battering left, the garrison's
    // nerve its hunger and fear took; each man's attack and defence his troop tree's
    const sc = o.siege || {}, stats = {};
    const stat = f => {   // (a people's special its own; a hired man his band's tree and edge)
      const fid = f.tree || (f.side === 'a' ? o.atk.statsFid || o.atk.fid : o.def.statsFid || o.def.fid), k = fid + ':' + f.type + ':' + (f.tier || 1) + ':' + (f.special || '') + ':' + (f.band || '');
      return stats[k] || (stats[k] = (f.special && II.armies.unitStats({ cls: f.type, tier: f.tier || 1, special: f.special }, fid))
        || (f.band && II.armies.unitStats({ cls: f.type, tier: f.tier || 1, isMerc: true, spriteFaction: f.tree, band: f.band }, fid))
        || (typeof getUnitStats === 'function' && getUnitStats(fid, f.type, f.tier || 1)) || { attack: 10, defence: 10 });
    };
    // (and the omen the augury found, as the wheel showed it, and the weather the storm is fought in: §15l)
    B.omen = (o.omen && window.OMENS && II.flavour.omens(window.OMENS)[o.omen.id]) || null;
    const model = figs => II.siegeSim.create({ command: o.defending ? 'd' : null, works: B.climb.works, S: B.climb.S, breached: !!P.breached && P.breach >= 100,
      wallFire: II.siegeSim.wallFire(sc), omen: B.omen, weather: o.weather,
      defMorale: (o.sides ? o.sides.d.start : 100) - (sc.defenderMoralePenalty || 0), gens: o.sides || null, stat, atk: { figs: A.figs, groups: A.groups }, def: { figs } });
    B.sim = model(D.figs);
    B.view = II.siegeView.create(B);
    // the player's stations changed at Stand to: the garrison stood anew (the model and the view with it)
    B.redeploy = st => {
      const D2 = deployDefenders(afoot(o.def.roster), B.climb.S, breachX, B.climb.works, st);
      B.groups.d = D2.groups;
      B.figs = A.figs.concat(D2.figs);
      B.sim = model(D2.figs);
      B.view = II.siegeView.create(B);
    };
    // the columns start below, a group after another, a rank after a rank
    A.figs.forEach(f => { f.delay = f.group * 0.12 + hash(f.ph * 13) * 0.15; f.d = f.td - RISE; });
    B.marchEnd = Math.max(...A.figs.map(f => f.delay), 0) + RISE / PACE * 1.25;
    II.audio.bed('march');
    II.siegeHud.build(B, { window: drawWindow, ordered, pullOut, finish, setupWire, setupFrame });
    // Skip: everyone in his place at once — and a camp skipped skips the march too, as on the field
    if (o.opening) { if (o.opening.skipped) halt(B); else o.opening.onSkip(() => halt(B)); }
    B.raf = requestAnimationFrame(t => frame(B, t));
    return B;
  }

  // The march: each to his place, slowing to the halt; then the camera settles at the wall.
  function march(B, t) {
    let moving = false;
    B.figs.forEach(f => {
      if (f.side !== 'a') return;
      const s = Math.max(0, Math.min(1, (t - f.delay) / (RISE / PACE * 1.25))), e = 1 - (1 - s) * (1 - s);
      f.d = f.td - RISE * (1 - e);
      const walking = s > 0 && s < 1;
      moving = moving || s < 1;
      const k = (window.UnitSprites && UnitSprites.FRAMES && UnitSprites.FRAMES[f.cls]) || [];
      f.frame = !walking ? (f.restFrame || (f.type === 'arc' ? 'rest' : 'stand'))
        : k.indexOf('walk0') >= 0 ? 'walk' + (Math.floor(t * 8 + f.ph * 4) % 4) : k.indexOf('gal0') >= 0 ? 'gal' + (Math.floor(t * 6 + f.ph * 4) % 4) : 'stand';
    });
    if (!moving) halt(B);
  }
  function halt(B) {
    if (B.phase !== 'march') return;
    B.figs.forEach(f => { if (f.side === 'a') { f.d = f.td; f.frame = f.type === 'arc' ? 'rest' : 'stand'; } });
    B.phase = 'settle';
    B.fadeAt = performance.now();
    B.y = B.climb.frames.wall;
    II.audio.stopBed('march');
    II.audio.bed('preBattle');
    II.audio.weather(B.atmo.weather);
  }

  // ── The frame ───────────────────────────────────────────────────────────────
  function frame(B, now) {
    if (B.stopped) return;
    if (!B.o.isCurrent()) { stop(B); return; }
    const t = (now - B.t0) / 1000, dt = B.last == null ? 0 : Math.min(0.1, (now - B.last) / 1000);
    B.last = now;
    B.o.renderState.weatherFx.tick(now);
    if (!B.paused) for (B.skyAcc += dt * BATTLE_SIM_HZ; B.skyAcc >= 1; B.skyAcc--) II.scene.tickAtmosphere(B.sky);
    if (B.phase === 'march') march(B, t);
    if (B.phase === 'setup') walkHome(B, t, dt);
    if (B.phase === 'settle') {
      B.fade = Math.min(1, (now - B.fadeAt) / 1000 / FADE);
      if (B.fade >= 1) { B.fade = null; B.phase = 'setup'; if (B.o.opening) II.battleMarch.end(B.o.opening); II.siegeHud.setup(B); }
    }
    if (B.phase === 'fight' || B.phase === 'end') {
      // the model in fixed steps; the men toward where it puts them, at the same pace (their frames, falls
      // and the shots in flight in real time)
      const k = B.paused ? 0 : dt * B.speed * CLOCK, rk = B.paused ? 0 : dt;
      B.acc += k;
      for (; B.acc >= STEP; B.acc -= STEP) II.siegeSim.step(B.sim, STEP);
      // the fire's sound while a house the stones set alight still burns (battle-hud.js stops it on leaving)
      const alight = B.sim.fires.some(fi => !fi.out);
      if (alight !== !!B.burning) { B.burning = alight; if (alight) II.audio.bed('fire'); else II.audio.stopBed('fire'); }
      B.rt += rk;
      II.siegeView.update(B.view, k, B.rt, rk);
      if (B.phase === 'fight' && B.sim.over) ending(B);
      if (B.phase === 'end' && !B.paused && (B.endT -= dt) <= 0) finish(B);
      if (B.stopped) return;
    }
    if (B.yTo != null) { B.y += (B.yTo - B.y) * 0.18; if (Math.abs(B.yTo - B.y) < 1) { B.y = B.yTo; B.yTo = null; } }
    render(B);
    II.siegeHud.frame(B);
    B.raf = requestAnimationFrame(n => frame(B, n));
  }
  // (layer: the battle's, that draws the town's pieces and the men by the graphics chip in one go; then: what is drawn over them)
  function drawCam(B, ctx, cam, y, rs, layer, then) {
    const yy = cam.kind === 'climb' ? y : 0;
    SS().draw(ctx, cam, yy, figuresHook(B, cam, rs, yy), layer, then);
  }
  // (none: no WebGL2, or a slow one: the canvas draws them all itself. A picture painted on in the fight — a house set alight,
  // the wall fallen in — is taken afresh)
  function layerOf(B, ctx) {
    if (B.layer === undefined) {
      const K = window.II.rts && II.rts.quads2d;
      B.quads = K && K.on !== false ? K.create() : null;
      B.layer = B.quads ? K.context(B.quads, ctx) : null;
      if (B.quads) B.climb.painted = cv => { if (B.quads) B.quads.forget(cv); };
    }
    return B.layer;
  }
  // A way's window, an engine's, a stretch of the battery's aim: the scene small, the men in it, its light. x0, y0: its
  // top left in the world's px; k: its scale. over(ctx): drawn over the men, in the world's px.
  // live: its canvas's corner that shows (siege-battle-hud.js pane), nothing painted past it.
  function drawWindow(B, live, x0, y0, k, over) {
    const { ctx, w, h } = live, cam = B.climb, top = Math.round(y0), rs = B.o.canvas.width / B.o.width;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    // (a hair aside: at half size every px falls between two of the town's, and a planked door lost its joints)
    ctx.setTransform(k, 0, 0, k, 0.01 - x0 * k, 0.01);
    SS().draw(ctx, cam, top, figuresHook(B, cam, rs, top, { x0, x1: x0 + w / k, y0: top, y1: top + h / k }));
    if (over) { ctx.save(); ctx.translate(0, -top); ctx.imageSmoothingEnabled = false; over(ctx); ctx.restore(); }
    lightOn(B, ctx, cam, top);
    ctx.restore();
  }
  // The light on a camera: laid in the world as the sky is, so its wash, its glows and the sun scroll with
  // the town, up out of the window as the camera climbs down.
  function lightOn(B, ctx, cam, y) {
    const top = cam.kind === 'climb' ? Math.round(y) : 0;
    ctx.save();
    ctx.translate(0, -top);
    if (cam === B.climb) II.scene.drawSkyPass(ctx);
    II.scene.drawAtmosphere(ctx, Object.assign({}, B.atmo, { width: B.o.width, height: B.o.height + top, horizonY: cam.horizonY, scrollY: top }));
    ctx.restore();
  }
  function render(B) {
    const o = B.o, cv = o.canvas, ctx = o.ctx, W = o.width, H = o.height, rs = cv.width / W;
    ctx.setTransform(rs, 0, 0, cv.height / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const climbing = B.phase !== 'march';
    if (B.fade != null) {
      drawCam(B, ctx, B.one, 0, rs);
      lightOn(B, ctx, B.one, 0);
      if (!B.off || B.off.width !== cv.width || B.off.height !== cv.height) { B.off = document.createElement('canvas'); B.off.width = cv.width; B.off.height = cv.height; }
      const oc = B.off.getContext('2d');
      oc.setTransform(rs, 0, 0, cv.height / H, 0, 0);
      oc.clearRect(0, 0, W, H);
      drawCam(B, oc, B.climb, B.y, rs);
      lightOn(B, oc, B.climb, B.y);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = B.fade * B.fade * (3 - 2 * B.fade);
      ctx.drawImage(B.off, 0, 0);
      ctx.restore();
      ctx.setTransform(rs, 0, 0, cv.height / H, 0, 0);
    } else {
      // (the arrows and stones in flight, over everything)
      const shots = B.sim && B.sim.ordered ? g => II.siegeView.drawShots(g, B.view, B.climb, at) : null;
      drawCam(B, ctx, climbing ? B.climb : B.one, B.y, rs, climbing ? layerOf(B, ctx) : null, climbing ? shots : null);
      if (shots && !climbing) { ctx.save(); ctx.translate(0, -Math.round(B.y)); shots(ctx); ctx.restore(); }
    }
    if (B.fade == null) lightOn(B, ctx, climbing ? B.climb : B.one, B.y);
    o.renderState.weatherFx.drawAll(ctx);
    if (climbing && B.fade == null) II.siegeHud.drawAim(B, ctx);
    if (B.veil) {
      const now = performance.now(), a = 1 - (now - (B.veil.at || (B.veil.at = now))) / (B.veil.cover ? 1100 : 900);
      if (a <= 0) { B.veil = null; if (B.hud) B.hud.classList.remove('is-veiled'); }
      else if (B.veil.cover) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a * a * (3 - 2 * a); ctx.drawImage(B.veil.cover, 0, 0, cv.width, cv.height); ctx.restore(); }
      else { ctx.globalAlpha = a; ctx.fillStyle = B.veil.color; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    }
  }

  // ── The setup: your units moved (as the field's before the charge, battle-sim-setup.js) ──
  // Drag one of your units onto another and they change places (swapUnits) — mouse or finger alike. Picked
  // up, its men lift off the field, faint, and follow the pointer; its place stays outlined and dimmed; the
  // unit under the pointer glows, it and the carried one by name. Let go on it: the carried men settle onto
  // it, the two units walk to their new places, each outlined a moment. Let go elsewhere: they glide home.
  // A drag that starts anywhere but on one of your men climbs the camera, as ever. (its look: the field's,
  // css/battle-hud.css §Setting up)
  const SETUP_DROP = 200, SETUP_DONE = 900, PAD = 3, WALK = 5;
  const view = B => { const cr = B.o.canvas.getBoundingClientRect(), ar = B.o.area.getBoundingClientRect(); return { cr, ar, k: cr.width / B.o.width }; };
  // a man as drawn now, in the canvas's px (the window's top at 0): his feet, his height, his half-width
  function drawn(B, f) { const p = at(B.climb, f), m = SS().PX * p.s; return { X: p.X, Y: p.Y - B.y, h: 1.9 * m, w: 0.45 * m }; }
  // the unit of yours whose man is nearest (X, Y) — the canvas's px — of those standing there (but not)
  function unitAt(B, X, Y, not) {
    let best = null, bd = Infinity;
    B.figs.forEach(f => {
      if (f.side !== 'a' || f.unit === not) return;
      const s = drawn(B, f);
      if (Math.abs(X - s.X) > Math.max(5, s.w * 1.6) || Y < s.Y - s.h - 2 || Y > s.Y + 3) return;
      const dd = Math.hypot(X - s.X, Y - (s.Y - s.h / 2));
      if (dd < bd) { bd = dd; best = f.unit; }
    });
    return best;
  }
  // a unit's men as drawn, in the layer's px
  function unitRect(B, u) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    B.figs.forEach(f => { if (f.side !== 'a' || f.unit !== u) return; const s = drawn(B, f); x0 = Math.min(x0, s.X - s.w); x1 = Math.max(x1, s.X + s.w); y0 = Math.min(y0, s.Y - s.h); y1 = Math.max(y1, s.Y + 2); });
    if (x0 === Infinity) return null;
    const { cr, ar, k } = view(B);
    return { x: cr.left - ar.left + (x0 - PAD) * k, y: cr.top - ar.top + (y0 - PAD) * k, w: (x1 - x0 + 2 * PAD) * k, h: (y1 - y0 + 2 * PAD) * k };
  }
  const putBox = (el, r) => ['x', 'y', 'w', 'h'].forEach(c => el.style.setProperty('--m' + c, Math.round(r[c] || 0) + 'px'));
  // a unit's name: its people's special's, else its line's at its tier (Elite Legionnaires)
  function unitName(B, u) {
    const f = B.figs.find(m => m.side === 'a' && m.unit === u), sp = f && II.armies.specialById(f.was || f.special);
    if (!f) return '';
    if (sp) return II.armies.specialTierName(sp, f.tier || 1);
    const fid = B.o.atk.statsFid || B.o.atk.fid, tree = typeof TROOP_TREES !== 'undefined' && (TROOP_TREES[fid] || TROOP_TREES.neutral);
    const row = tree && tree[f.arm || f.type] && tree[f.arm || f.type][Math.max(1, Math.min(3, f.tier || 1)) - 1];
    return (row && row.name) || (factionUnits(fid)[f.arm || f.type] || {}).name || '';
  }
  // the carried men: the unit's pixels off the battle canvas, as they stand now
  function ghostOf(B, r) {
    const cv = B.o.canvas, g = document.createElement('canvas'), { cr, ar } = view(B), kk = cv.width / Math.max(1, cr.width);
    g.className = 'bmo__drag';
    g.width = Math.max(1, Math.round(r.w * kk)); g.height = Math.max(1, Math.round(r.h * kk));
    g.getContext('2d').drawImage(cv, (ar.left + r.x - cr.left) * kk, (ar.top + r.y - cr.top) * kk, r.w * kk, r.h * kk, 0, 0, g.width, g.height);
    return g;
  }
  function setupWire(B) {
    const S = B.setup = { drag: null, over: null, done: [], tags: [], flash: [] }, mk = cls => { const e = document.createElement('span'); e.className = cls; return e; };
    S.box = mk('bmo__setup'); S.slot = mk('bmo__slot'); S.target = mk('bmo__pick bmo__pick--target');
    S.box.append(S.slot, S.target);
    B.hud.insertBefore(S.box, B.hud.firstChild);
    const xy = e => { const { cr, ar, k } = view(B); return { X: (e.clientX - cr.left) / k, Y: (e.clientY - cr.top) / k, lx: e.clientX - ar.left, ly: e.clientY - ar.top }; };
    B.onSetupDown = e => {
      if (B.phase !== 'setup' || S.drag || e.button > 0 || e.target.closest('.sb-ui, .sb-hud button')) return;
      const p = xy(e), u = unitAt(B, p.X, p.Y);
      if (u == null) return;
      e.preventDefault(); e.stopPropagation();
      const r = unitRect(B, u), ghost = ghostOf(B, r);
      S.box.appendChild(ghost); putBox(ghost, r);
      S.drag = { u, gx: p.lx - r.x, gy: p.ly - r.y, ghost, lx: p.lx, ly: p.ly, id: e.pointerId };
      S.over = null; B.carry = true;
      requestAnimationFrame(() => ghost.classList.add('is-lifted'));   // (lifted the next frame, so the lift is seen)
    };
    B.onSetupMove = e => {
      if (!S.drag || e.pointerId !== S.drag.id) return;
      e.preventDefault();
      const p = xy(e);
      S.drag.lx = p.lx; S.drag.ly = p.ly;
      S.over = unitAt(B, p.X, p.Y, S.drag.u);
    };
    B.onSetupUp = e => {
      if (!S.drag || e.pointerId !== S.drag.id) return;
      const d = S.drag, to = e.type === 'pointerup' ? S.over : null;
      S.drag = null; S.over = null; B.carry = false;
      const ok = to != null && swapUnits(B, d.u, to), r = unitRect(B, ok ? to : d.u);
      d.ghost.classList.add(ok ? 'is-dropping' : 'is-returning');
      if (r) putBox(d.ghost, r);
      setTimeout(() => d.ghost.remove(), SETUP_DROP + 40);
      if (ok) { const until = performance.now() + SETUP_DONE; S.done = [{ u: d.u, until }, { u: to, until }]; }
    };
    B.o.area.addEventListener('pointerdown', B.onSetupDown, true);
    window.addEventListener('pointermove', B.onSetupMove, true);
    window.addEventListener('pointerup', B.onSetupUp, true);
    window.addEventListener('pointercancel', B.onSetupUp, true);
  }
  function setupUnwire(B) {
    const S = B.setup;
    if (!S) return;
    if (S.drag) S.drag.ghost.remove();
    S.drag = null; B.carry = false; S.box.hidden = true;
    B.o.area.removeEventListener('pointerdown', B.onSetupDown, true);
    window.removeEventListener('pointermove', B.onSetupMove, true);
    window.removeEventListener('pointerup', B.onSetupUp, true);
    window.removeEventListener('pointercancel', B.onSetupUp, true);
  }
  // Each frame of the setup: the carried unit's place and the one under it outlined, the carried men at the
  // pointer, the two just changed outlined as they walk, fading; the carried unit by name over it, the one
  // under it below it (only those two: a storm's units are many and small).
  function setupFrame(B) {
    const S = B.setup, now = performance.now();
    if (!S) return;
    S.done = S.done.filter(d => d.until > now);
    const from = S.drag && unitRect(B, S.drag.u), over = S.over != null ? unitRect(B, S.over) : null;
    S.slot.hidden = !from;
    if (from) putBox(S.slot, from);
    S.target.hidden = !over;
    if (over) putBox(S.target, over);
    const held = S.drag && { x: S.drag.lx - S.drag.gx, y: S.drag.ly - S.drag.gy, w: from ? from.w : 0, h: from ? from.h : 0 };
    if (held) putBox(S.drag.ghost, held);
    S.done.forEach((d, i) => {
      const r = unitRect(B, d.u);
      let el = S.flash[i];
      if (!el) { el = document.createElement('span'); el.className = 'bmo__pick bmo__pick--done'; S.box.appendChild(el); S.flash.push(el); }
      el.hidden = !r;
      if (r) putBox(el, r);
    });
    for (let i = S.done.length; i < S.flash.length; i++) S.flash[i].hidden = true;
    const named = held ? [[S.drag.u, held]].concat(over ? [[S.over, over]] : []) : [];
    named.forEach(([u, r], i) => {
      let el = S.tags[i];
      if (!el) { el = document.createElement('span'); el.className = 'bmo__tag'; S.box.appendChild(el); S.tags.push(el); }
      const text = unitName(B, u);
      if (el.textContent !== text) el.textContent = text;
      el.classList.add('is-on');
      el.style.setProperty('--mx', Math.round(r.x + r.w / 2) + 'px');
      el.style.setProperty('--my', Math.round(i ? r.y + r.h + 20 : r.y - 10) + 'px');   // (the one under it named below it)
      el.hidden = false;
    });
    for (let i = named.length; i < S.tags.length; i++) S.tags[i].hidden = true;
  }
  // The setup's moved men walk to their new places, and face as their block does there.
  function walkHome(B, t, dt) {
    const step = WALK * dt;
    B.figs.forEach(f => {
      if (f.side !== 'a' || (f.x === f.tx && f.d === f.td)) return;
      const dx = f.tx - f.x, dd = f.td - f.d, dist = Math.hypot(dx, dd);
      if (dist <= step) { f.x = f.tx; f.d = f.td; f.dir = f.face; f.frame = f.type === 'arc' ? 'rest' : 'stand'; return; }
      f.x += dx / dist * step; f.d += dd / dist * step;
      if (Math.abs(dx) > 0.05) f.dir = dx > 0 ? 1 : -1;
      const k = (window.UnitSprites && UnitSprites.FRAMES && UnitSprites.FRAMES[f.cls]) || [];
      f.frame = k.indexOf('walk0') >= 0 ? 'walk' + (Math.floor(t * 8 + f.ph * 4) % 4) : 'stand';
    });
  }

  // ── The order ───────────────────────────────────────────────────────────────
  // Order the storm: the assault goes in.
  function ordered(B) {
    setupUnwire(B);
    B.phase = 'fight';
    II.siegeHud.ordered(B);
    II.siegeSim.order(B.sim, 'storm');
    B.yTo = B.climb.frames.wall;
    II.audio.stopBed('preBattle');
    II.audio.bed('battle');
  }
  // Pull out, Abandon (asked twice). Before the order an attacker leaves with nothing fought; else its word over the
  // field and its result, as any end.
  function pullOut(B) {
    const me = !!B.o.defending;
    if (B.phase === 'setup' && !me) { if (typeof B.o.withdraw === 'function') B.o.withdraw(); leave(B); return; }
    if (B.phase === 'setup') { setupUnwire(B); B.phase = 'fight'; II.siegeHud.ordered(B); }
    II.siegeSim.order(B.sim, me ? 'abandon' : 'pullout');
  }

  // ── The end ─────────────────────────────────────────────────────────────────
  // The storm decided: its word over the field a moment (tap to go on), then its result.
  function ending(B) {
    B.phase = 'end';
    B.endT = ENDING;
    const r = B.sim.over;
    II.siegeHud.ending(B, r, r.win !== !!B.o.defending);   // (holding the walls, theirs the win that's yours to lose)
    II.audio.stopBed('battle');
  }
  // The result handed back: who won, why, each side's men lost (by kind) and still standing (foot, horse).
  function finish(B) {
    if (B.stopped) return;
    II.battle.hud.paused(false);
    const sim = B.sim, alive = II.siegeSim.alive, arm = f => f.arm || f.type, left = list => ({ inf: list.filter(f => alive(f) && arm(f) !== 'cav').length, cav: list.filter(f => alive(f) && arm(f) === 'cav').length });
    const r = { win: sim.over.win, why: sim.over.why, pulledOut: !!sim.pulledOut, t: Math.round(sim.t), lost: II.siegeSim.losses(sim), alive: { a: left(sim.a), d: left(sim.d) },
      figs: { a: sim.a, d: sim.d }, morale: { a: Math.round(sim.morale.a), d: Math.round(sim.morale.d) } };
    stop(B);
    if (typeof B.o.finish === 'function') B.o.finish(r);
    else leave(B);
  }
  function stop(B) {
    B.stopped = true;
    _arts.clear();
    if (B.quads) { B.quads.drop(); B.quads = B.layer = null; }
    cancelAnimationFrame(B.raf);
    setupUnwire(B);
    II.siegeHud.stop(B);
    II.battle.hud.paused(false);
    B.o.area.classList.remove('battle-storm');
    if (B.o.opening) II.battleMarch.end(B.o.opening);
    ['march', 'preBattle', 'battle'].forEach(id => II.audio.stopBed(id));
  }
  function leave(B) {
    stop(B);
    if (typeof G !== 'undefined' && G) G.phase = 'campaign';
    const exit = B.o.storm && B.o.storm.onExit;
    if (typeof exit === 'function') exit();
    else if (II.battle && II.battle.returnToCampaign) II.battle.returnToCampaign();
  }

  window.II = window.II || {};
  II.siegeBattle = Object.assign(II.siegeBattle || {}, { horizonFrac, stage, whole, ahead, aheadReady, drawStage, run });
})();

;
// js/battle-render.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-render.js — paints one frame of a land battle.
//
// battle-graphics-v2 Phase 1: moved out of startBattle's draw() in battle.js.
// battle.js owns the render state object (built once per battle, the moving
// fields refreshed each frame) and calls II.battleRender.drawFrame(state); the
// game logic draw() used to carry (morale clamp, result card) stays there.
// Everything here is read-only over the sim: unit.x / unit.y are never written.
//
// Coordinates are LOGICAL px; the device scale is applied once by the
// setTransform at the top of drawFrame.
//
// Load order: before battle.js (startBattle reads II.battleRender at runtime),
// after battle-scene.js.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  // ── Pixel grid (battle-graphics-v2 Phase 2) ─────────────────────────────────
  // Figures are pixel art: one art px is US.artScale(zoom) logical px. The atlas
  // rasters each art px as a whole number of device px (_rasterScale) and figures
  // are placed on device-pixel boundaries (_snap), so at an integer device scale
  // every sprite blits 1:1. At a fractional one (125 % DPR, a resized window) the
  // unit pass draws with smoothing off: crisp edges, slightly uneven pixel widths.
  function _rasterScale(artScale, rs) { return Math.max(1, Math.floor(artScale * rs + 0.01)); }
  function _snap(v, rs) { return Math.round(v * rs) / rs; }

  // A beaten landing's men still ashore (last frame's unit pass), and the tick the
  // transports began to push off.
  let _shoreAshore = -1, _shoreDepart0 = null, _shoreLost0 = null;
  const _landingBeaten = s => window._battleLandingSide === 'd' ? !!s.attackerWon : !s.attackerWon;

  // ── 1. Backdrop — static scene, animated shore, drifting clouds ────────────
  function _drawBackdrop(ctx, s) {
    const hz = s.horizonY;
    const battleW = s.width, battleH = s.height;
    const sceneDrawn = (window.II && II.scene && typeof II.scene.drawBackdrop === 'function')
      ? II.scene.drawBackdrop(ctx, s.sceneOptions)
      : false;
    if (sceneDrawn) {
      // Static scene backdrop was pre-rendered by js/battle-scene.js.
    } else {
      const skyG = ctx.createLinearGradient(0, 0, 0, hz);
      skyG.addColorStop(0, '#7ea8d8');
      skyG.addColorStop(1, '#b8c090');
      ctx.fillStyle = skyG;
      ctx.fillRect(0, 0, battleW, hz);
      const groundG = ctx.createLinearGradient(0, hz, 0, battleH);
      groundG.addColorStop(0, '#5e7838');
      groundG.addColorStop(1, '#344818');
      ctx.fillStyle = groundG;
      ctx.fillRect(0, hz, battleW, battleH - hz);
    }

    // L6 naval invasion — animated shore (the surf, the beached transports), drawn
    // over the static baked beach, under the clouds/units. Per-frame so the water and
    // boats move (window._battleFrame drives it). Phase 6: once a beaten landing's
    // last man is aboard (counted in the unit pass, a frame behind), the ships push off.
    if (window._battleNavalInvasion && window.II && II.scene && typeof II.scene.drawShore === 'function') {
      const lost = s.phase === 'over' && _landingBeaten(s);
      if (!lost) { _shoreDepart0 = null; _shoreLost0 = null; }
      else {
        if (_shoreLost0 == null) _shoreLost0 = s.frameTick;
        // the last man aboard — or, should anyone be held up, 20 s after the result
        if (_shoreDepart0 == null && (_shoreAshore === 0 || s.frameTick - _shoreLost0 > 1000)) _shoreDepart0 = s.frameTick;
      }
      II.scene.drawShore(ctx, s.sceneOptions, _shoreDepart0 == null ? 0 : s.frameTick - _shoreDepart0 + 1);
    }

    // Drifting clouds (Phase 4) — sky depth motion, over backdrop. Not on the stage a camp
    // snaps (s.noClouds): the camp draws them live over it (omen-camp.js).
    if (!s.noClouds && window.II && II.scene && typeof II.scene.drawClouds === 'function') {
      II.scene.drawClouds(ctx);
    }
  }

  // ── Pixel runs (Phase 3): a 1-px line of n whole pixels from (x, y) along the
  // unit direction (dx, dy), stepping one pixel on the long axis — crisp at any
  // angle, like the sprites (fillRect only, snapped to the device grid).
  // A pixel is at least one device px: zoomed out (rs < 1) a 1-px run was a faint smear of
  // part-covered device px, the arrows all but gone in a big battle (user, 2026-10-25).
  function _pxRun(ctx, x, y, dx, dy, n, color, rs) {
    const m = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
    const sx = dx / m, sy = dy / m, p = Math.max(1, 1 / rs);
    ctx.fillStyle = color;
    for (let i = 0; i < n; i++) {
      ctx.fillRect(Math.round((x + sx * i) * rs) / rs, Math.round((y + sy * i) * rs) / rs, p, p);
    }
  }

  // ── Arrow projectiles in flight (Phase 3) ───────────────────────────────────
  // The sim flies arrows straight along the ground; the picture lifts them on an
  // arc (draw-only, from x0 / y0 / dist stamped at launch) with a ground shadow
  // under the shaft. Iron head, wooden shaft, pale fletching — whole pixels. A low arc
  // and a dark head, and the arc only as high as the flight runs across the field: up
  // the screen is also into the field, so a shot up or down it (at a flank's horse)
  // that rose on screen first climbed, then hooked onto its man like a homing missile
  // (user, 2026-10-25).
  // Arrows fly at a constant velocity, so the previous sim position is exactly
  // (x - vx, y - vy) — no snapshot needed to blend across the sim step.
  const _FEET = 22, _TORSO = 8;
  // A run's whole pixels as rects in `path`, placed and sized as _pxRun's.
  function _pxRunPath(path, x, y, dx, dy, n, rs) {
    const m = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
    const sx = dx / m, sy = dy / m, p = Math.max(1, 1 / rs);
    for (let i = 0; i < n; i++) path.rect(Math.round((x + sx * i) * rs) / rs, Math.round((y + sy * i) * rs) / rs, p, p);
  }
  // Each layer of every arrow in flight (shadow, head, shaft, fletching) is one path,
  // filled once — a big battle's volleys were thousands of 1-px fillRects a frame. An
  // arrow's own layers never overlap, so only where two arrows cross can the order show.
  // The shadows are filled on the ground under the men, the rest over them.
  function _layArrows(arrows, renderAlpha, rs) {
    if (!arrows.length) return null;
    const shadow = new Path2D(), head = new Path2D(), shaft = new Path2D(), fletch = new Path2D(), stone = new Path2D();
    // (Battle V3's stone and javelin, §21i)
    const stoneHd = new Path2D(), stoneLt = new Path2D(), stoneDk = new Path2D(), trail = new Path2D(), trail2 = new Path2D(),
      jvShaft = new Path2D(), jvShaftL = new Path2D(), jvHead = new Path2D();
    const back = 1 - renderAlpha;
    for (let i = 0; i < arrows.length; i++) {
      const a = arrows[i];
      if (a.pilum) continue;   // engine v2's Pila strike as arrows; the pila are drawn (battle-vfx.js)
      if (a.stuck) {
        // (Battle V3: stuck in the ground where it came down, pointing back up the way it came, §21d)
        const sx = -a.dir * 0.55, gy = a.y + _FEET - 1;
        if (a.kind === 'javelin') { _pxRunPath(jvShaft, a.x, gy, sx, -1, 6, rs); _pxRunPath(jvShaftL, a.x - a.dir * 3, gy - 6, sx, -1, 6, rs); }
        else if (a.kind === 'bolt') { _pxRunPath(jvShaft, a.x, gy, sx, -1, 3, rs); _pxRunPath(jvShaftL, a.x + 1, gy, sx, -1, 3, rs); }   // (a bolt: short and thick)
        else { _pxRunPath(shaft, a.x, gy, sx, -1, 4, rs); _pxRunPath(fletch, a.x - a.dir * 2.2, gy - 4, sx, -1, 2, rs); }
        continue;
      }
      const ax = a.x - a.vx * back, ay = a.y - a.vy * back;
      const dist = a.dist || 1;
      const f = Math.min(1, Math.hypot(ax - (a.x0 != null ? a.x0 : ax), ay - (a.y0 != null ? a.y0 : ay)) / dist);
      const sp = Math.hypot(a.vx, a.vy) || 1;
      const gx = a.vx / sp, gy = a.vy / sp;
      // (Battle V3, a.h: its kind's arc; a.down: a miss comes down to the ground, not a man's chest)
      const H = a.h != null ? a.h : Math.min(24, dist * 0.11) * Math.abs(gx), down = a.down || 0;
      const h = H * 4 * f * (1 - f);
      // On screen the shaft points along its ground track plus the arc's climb / fall.
      let dx = gx, dy = gy - (H * 4 * (1 - 2 * f) - down) / dist;
      const dl = Math.hypot(dx, dy) || 1;
      dx /= dl; dy /= dl;
      const tx = ax, ty = ay + _TORSO + down * f - h;
      if (a.hd && a.missile === 'stone') {
        // (Battle V3: a pale stone, two pixels square, its dark underside, a trail fading behind it — §21i)
        _pxRunPath(shadow, ax, ay + _FEET, -gx, -gy, 2, rs);
        _pxRunPath(trail, tx - dx * 2, ty - dy * 2, -dx, -dy, 3, rs);
        _pxRunPath(trail2, tx - dx * 5, ty - dy * 5, -dx, -dy, 4, rs);
        stoneHd.rect(Math.round(tx * rs) / rs, Math.round(ty * rs) / rs, 2, 2); stoneLt.rect(Math.round(tx * rs) / rs, Math.round(ty * rs) / rs, 1, 1);
        stoneDk.rect(Math.round(tx * rs) / rs, Math.round((ty + 2) * rs) / rs, 2, 1);
        continue;
      }
      if (a.hd && a.missile === 'javelin') {
        // (Battle V3: a long shaft, light and dark in turn, and a steel head — §21i)
        if (h > 2) _pxRunPath(shadow, ax, ay + _FEET, -gx, -gy, 12, rs);
        _pxRunPath(jvHead, tx, ty, -dx, -dy, 2, rs);
        for (let k = 2; k < 14; k += 2) { _pxRunPath(jvShaft, tx - dx * k, ty - dy * k, -dx, -dy, 1, rs); _pxRunPath(jvShaftL, tx - dx * (k + 1), ty - dy * (k + 1), -dx, -dy, 1, rs); }
        continue;
      }
      if (a.hd && a.missile === 'bolt') {
        // (Battle V3: a belly-bow's bolt — short and thick, two rows of wood, a steel head, a pale vane; specials §13 B2)
        if (h > 2) _pxRunPath(shadow, ax, ay + _FEET, -gx, -gy, 5, rs);
        _pxRunPath(jvHead, tx, ty, -dx, -dy, 2, rs);
        _pxRunPath(jvShaft, tx - dx * 2, ty - dy * 2, -dx, -dy, 5, rs);
        _pxRunPath(jvShaftL, tx - dx * 2, ty - dy * 2 + 1, -dx, -dy, 5, rs);
        _pxRunPath(fletch, tx - dx * 7, ty - dy * 7, -dx, -dy, 1, rs);
        continue;
      }
      if (a.missile === 'stone') {   // a slinger's stone: a short streak, a dot of shadow
        if (h > 2) _pxRunPath(shadow, ax, ay + _FEET, -gx, -gy, 2, rs);
        _pxRunPath(stone, tx, ty, -dx, -dy, 2, rs);
        continue;
      }
      const jav = a.missile === 'javelin';   // a javelin: a longer shaft, no fletching
      if (h > 2) _pxRunPath(shadow, ax, ay + _FEET, -gx, -gy, jav ? 9 : 6, rs);
      _pxRunPath(head, tx, ty, -dx, -dy, 2, rs);
      _pxRunPath(shaft, tx - dx * 2, ty - dy * 2, -dx, -dy, jav ? 9 : 6, rs);
      if (!jav) _pxRunPath(fletch, tx - dx * 8, ty - dy * 8, -dx, -dy, 2, rs);
    }
    return { shadow, head, shaft, fletch, stone, stoneHd, stoneLt, stoneDk, trail, trail2, jvShaft, jvShaftL, jvHead };
  }
  function _drawArrowShadows(ctx, p) {
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#000000';
    ctx.fill(p.shadow);
    ctx.globalAlpha = 1;
  }
  function _drawArrowShafts(ctx, p) {
    ctx.fillStyle = '#4a4844';
    ctx.fill(p.head);
    ctx.fillStyle = '#7a5a32';
    ctx.fill(p.shaft);
    ctx.fillStyle = '#e8e0cc';
    ctx.fill(p.fletch);
    ctx.fillStyle = '#5a5650';
    ctx.fill(p.stone);
    if (p.stoneHd) {
      ctx.globalAlpha = 0.55; ctx.fillStyle = '#e0d8c4'; ctx.fill(p.trail);
      ctx.globalAlpha = 0.25; ctx.fill(p.trail2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#4a4640'; ctx.fill(p.stoneDk);
      ctx.fillStyle = '#c8c2b0'; ctx.fill(p.stoneHd);
      ctx.fillStyle = '#f4f0e4'; ctx.fill(p.stoneLt);
      ctx.fillStyle = '#7a5020'; ctx.fill(p.jvShaft);
      ctx.fillStyle = '#a07040'; ctx.fill(p.jvShaftL);
      ctx.fillStyle = '#d8d8d8'; ctx.fill(p.jvHead);
    }
  }

  // Arrows that stayed in a man (battle-vfx.js vfxStick): three leans, baked once, drawn pointing
  // his way (cells 0–2) or mirrored (cells 3–5), one small blit each.
  const _SHAFT_CELL = 6;
  const _SHAFT_LEANS = [
    [[0, 5], [1, 4], [2, 3], [3, 2], [4, 1]],
    [[0, 5], [1, 4], [1, 3], [2, 2], [2, 1]],
    [[0, 5], [1, 5], [2, 4], [3, 4], [4, 3]],
  ];
  let _shaftArt = null;
  function _shafts() {
    if (_shaftArt) return _shaftArt;
    _shaftArt = document.createElement('canvas');
    _shaftArt.width = _SHAFT_CELL * 6;
    _shaftArt.height = _SHAFT_CELL;
    const c = _shaftArt.getContext('2d');
    _SHAFT_LEANS.forEach((run, v) => run.forEach(([x, y], i) => {
      c.fillStyle = i === run.length - 1 ? '#e8e0cc' : '#7a5a32';
      c.fillRect(v * _SHAFT_CELL + x, y, 1, 1);
      c.fillRect((v + 3) * _SHAFT_CELL + _SHAFT_CELL - 1 - x, y, 1, 1);
    }));
    return _shaftArt;
  }
  function _drawStuck(ctx, s, unit, x, y, facing) {
    const art = _shafts(), list = unit._stuck, dir = facing === 'right' ? 1 : -1, rs = s.renderScale, now = window._battleFrame || 0;
    for (let i = 0; i < list.length; i++) {
      const k = list[i];
      if (k.until <= now) continue;
      const X = x + dir * k.ox - (dir > 0 ? 0 : _SHAFT_CELL - 1), Y = y + k.oy - _SHAFT_CELL + 1;
      ctx.drawImage(art, (dir > 0 ? k.v : 3 + k.v) * _SHAFT_CELL, 0, _SHAFT_CELL, _SHAFT_CELL, _snap(X, rs), _snap(Y, rs), _SHAFT_CELL, _SHAFT_CELL);
    }
  }

  // ── Units — pixel sprites (unit-sprites*.js) ────────────────────────────────
  // Every figure is a pre-rastered bitmap placed with drawImage(). Its look is fixed
  // for the battle (faction identity, class, tier, signature look); only its
  // animation frame changes, picked each frame from sim state by _pickFrame
  // (battle-graphics-v2 slice 7). _buildAtlas rasters every frame of every
  // appearance on the field up front and keeps one frame table per appearance
  // (live / dead: frame name → atlas entry), so the per-figure lookup allocates
  // nothing. A frame the atlas lacks (none expected) falls back to the shared LRU,
  // then to the vector painter.
  // `fid` is the faction identity (FACTION_PAL key); bitmaps are rastered at the
  // device scale (rs) so drawImage stays 1:1 on HiDPI screens.

  // Signature formations (docs/features/Implemented/signature-formations.md). The phalanx's front
  // _PIKE_LEVEL_RANKS ranks level their sarissas, each rank's point _PIKE_STEP px short
  // of the one ahead's, all of them out past the front (Polybius 18.29–30); a pike takes
  // _PIKE_LOWER ticks to come down, rank after rank _PIKE_WAVE ticks apart, stands
  // _PIKE_UP px above the hand when upright, and is driven forward in the swing frames
  // (_PIKE_THRUST). The walls' shield faces span the testudo file pitch.
  const _PIKE_LEVEL_RANKS = 5;
  const _PIKE_STEP = 4;
  const _PIKE_LOWER = 18;
  const _PIKE_WAVE = 3;
  const _PIKE_UP = 26;
  const _PIKE_THRUST = { atk0: -2, atk1: 4, sp_draw: -2, sp_thrust: 4, mf_draw: -1, mf_follow: 2 };
  const _WALL_PITCH = (typeof BATTLE_FORMATION_SPACING !== 'undefined' && BATTLE_FORMATION_SPACING.testudo.y) || 14;

  // Draw-only appearance of a figure (slice 6): its { tier, look } variant and the
  // sprite class it is drawn as (horse archers draw as cavalry), resolved once and
  // kept on the unit beside the other _spr* caches. The sim never reads either.
  function _figureVariant(US, unit) {
    let v = unit._sprVariant;
    if (v === undefined) {
      v = unit._sprVariant = { tier: unit.tier || 1, look: unit.look || null };
      // a people's special draws with its own body (battle-spawn.js drawAs: the elephant)
      unit._sprClass = unit.drawAs || US.drawClass(unit.type, v.look);
    }
    return v;
  }
  // The classes drawn on the cavalry's frames (gallop, flee, the charge's swing): a horse, a beast.
  const _onHooves = k => k === 'cav' || k === 'elephant' || k === 'camel';
  const _cellOf = (US, k) => US.cellFor ? US.cellFor(k) : (k === 'cav' ? US.CELL_CAV : US.CELL_INF);
  const _anchorOf = (US, k) => US.anchorFor ? US.anchorFor(k) : (k === 'cav' ? US.ANCHOR_CAV : US.ANCHOR_INF);

  /** One frame table per fid × sprite class × tier × look on the field. */
  function _appearanceKey(fid, unit) {
    const v = unit._sprVariant;
    return fid + '|' + unit._sprClass + '|' + v.tier + '|' + (v.look || '');
  }

  // The figure's frame table for the current atlas (re-resolved after a rebuild).
  function _frameSet(s, US, unit, fid) {
    if (unit._sprSetGen !== s.atlasGen) {
      _figureVariant(US, unit);
      unit._sprSet = (s.frameSets && s.frameSets.get(_appearanceKey(fid, unit))) || null;
      unit._sprSetGen = s.atlasGen;
    }
    return unit._sprSet;
  }

  // Shared-LRU entry for a frame the atlas lacks (allocates — fallback only).
  function _fallbackEntry(US, unit, fid, frame, fallen, rs, scale, phalanx, view) {
    if (!US.getBattleSprite) return null;
    const v = unit._sprVariant;
    return US.getBattleSprite(fid, unit._sprClass, {
      shadows: true, rasterScale: _rasterScale(scale, rs), fallen,
      variant: { tier: v.tier, look: v.look, frame, phalanx, view: view || undefined },
    }) || null;
  }

  // Per-figure animation phase in [0, 1), hashed from where the figure was sent,
  // so ranks don't step in lockstep — plus the slice-8 organic jitter (−1..1 px in
  // x and y) that breaks the perfect lattice. Draw-only — never the sim's _battleRng.
  function _seedOf(unit) {
    if (unit._sprSeed === undefined) {
      const h = Math.sin((unit.targetX || unit.x) * 12.9898 + (unit.targetY || unit.y) * 78.233) * 43758.5453;
      const sd = unit._sprSeed = h - Math.floor(h);
      unit._sprJx = Math.round(((sd * 9.17) % 1) * 2.4 - 1.2);
      unit._sprJy = Math.round(((sd * 5.31) % 1) * 2.4 - 1.2);
    }
    return unit._sprSeed;
  }

  // Atmospheric depth (slice 8): figures toward the horizon take a pale haze — their
  // own silhouette at up to 25 % — instead of a size change, so pixels stay whole.
  // Under _HAZE_MIN it is a few percent of white, not worth a second blit per figure.
  const _HAZE_MIN = 0.05;
  function _hazeAt(s, y) {
    const t = Math.max(0, Math.min(1, (y - s.horizonY) / Math.max(1, s.height - s.horizonY)));
    return 0.25 * (1 - t) * (1 - t);
  }

  // ── Frame choice (slice 7) ──────────────────────────────────────────────────
  // Read-only over sim state. `t` is the fractional sim tick (40 Hz), so cycles
  // speed up with the battle speed button like everything else.
  const _WALK = ['walk0', 'walk1', 'walk2', 'walk3'];
  const _GALLOP = ['gal0', 'gal1', 'gal2', 'gal3'];
  // The new men's walk: its eight pictures over the four's time (unit-sprites-gait.js)
  const _walkAt = (US, cls, k) => { const G = US && US.v2 && window.II && II.spriteGait; const q = k - Math.floor(k); return G && (US.FRAMES[cls] || []).includes('walk0b') ? G.WALK8[Math.floor(q * 8)] : _WALK[Math.floor(q * 4)]; };
  const _routAt = (US, cls, k) => { const G = US && US.v2 && window.II && II.spriteGait; const q = k - Math.floor(k); return G && (US.FRAMES[cls] || []).includes('run0b') ? G.ROUT6[Math.floor(q * 6)] : q < 0.5 ? 'run0' : 'run1'; };

  // Archers hold a drawn bow in the ticks before each volley: the opening volley
  // fires at tick 18 of the advance, then one every 40 ticks (at 5) while fighting.
  function _archersDrawing(s) {
    const f = s.frameTick;
    if (s.phase === 'fighting') return (f + 7) % 40 < 12;
    if (s.phase === 'advancing') return f >= 8 && f < 18;
    return false;
  }
  // A standing figure shifts its weight for ~1 s every ~4 s, out of step with its
  // neighbours.
  function _easing(t, seed) { return (t * 0.03 + seed * 5) % 5 < 1.2; }

  function _pickFrame(s, unit, t, seed) {
    if (unit._oFrame && s.meleeOnly) return unit._oFrame;     // (a special's own — battle-rts-dress-specials.js)
    if (unit._kneel && unit._sprClass === 'triarius') return 'kneel';   // waiting in the last line (battle-traits.js)
    if (unit._pose && !unit.routed) return unit._pose;       // (Battle V3: his general's call, his weapon up — battle-rts-dress.js)
    const isCav = _onHooves(unit._sprClass);
    if (unit._sprGeneral) {                                // display-only command group
      if (unit.routed) return (Math.floor(t * 0.3 + seed * 2) & 1) ? 'flee1' : 'flee0';
      if (s.phase === 'over') return 'atk0';
      return unit._gMoving ? _GALLOP[Math.floor(t * 0.3 + seed * 4) & 3] : 'stand';
    }
    if (unit.routed) {
      // (Battle V3: by the strides he has run, battle-rts-dress.js _stride; else some 2.8 a second)
      const k = (s.meleeOnly && unit._beat != null ? unit._beat : t * 0.07) + seed;
      if (isCav && s.meleeOnly && unit._sprClass === 'cav' && window.UnitSprites.v2 && II.spriteHorse) return II.spriteHorse.FLEE4[Math.floor(k * 4) & 3];
      if (isCav) return Math.floor(k * 2) & 1 ? 'flee1' : 'flee0';
      return _routAt(window.UnitSprites, unit._sprClass, k);
    }
    // (Battle V3's men's art: his frame of his weapon's kind as the dresser has him — his blows, his acts behind the front,
    // his gait by the ground covered: battle-rts-dress.js _artFrame, docs/features/battle-v3-unit-art.md §4)
    // (Battle V3: a javelin man among the foot throwing — an Agrianian, specials §13 A2 —, or a rider who shoots — a horse
    // archer's bow, a javelin rider's throw, §14 —: his frame while he does)
    if (s.meleeOnly && unit._aFrame && (unit.type !== 'arc' || isCav)) return unit._aFrame;
    if (s.meleeOnly && unit._mFrame) return unit._mFrame;
    if (s.phase === 'over') return 'atk0';                 // the field cheers, weapons up
    if (unit._swing > 0) return 'atk1';                    // his charge landing (battle-vfx.js vfxLanded)
    if (unit.hitTimer > 2 && !unit._hitWait) return 'hit';
    // (A man trading blows, unit._melee: the shuffle each exchange gives him is no walk.)
    const stepped = unit.px != null ? Math.abs(unit.x - unit.px) + Math.abs(unit.y - unit.py) : 0;
    const engaged = !isCav && s.phase === 'fighting' && unit._melee > 0;
    if (s.meleeOnly && unit._gait && unit._mFrame == null) return unit._gait;   // (V3's archers and horse archers: by the ground)
    if (stepped > (engaged ? 3.2 : 0.2)) return isCav ? _GALLOP[Math.floor(t * 0.28 + seed * 4) & 3] : _walkAt(window.UnitSprites, unit._sprClass, t * 0.05 + seed);
    if (unit.type === 'arc' && !isCav) {
      // (Battle V3: his kind's frame, as the dresser has him — nocking, drawing, loosing, whirling, casting, his dagger, §21i)
      if (s.meleeOnly && unit._aFrame) return unit._aFrame;
      // the drawn-bow figure (Battle V3, s.meleeOnly: as his own block looses, unit._draw)
      if (s.meleeOnly ? unit._draw > 0 : _archersDrawing(s)) return 'stand';
      return _easing(t, seed) ? 'ease' : 'rest';
    }
    // (Battle V3, s.meleeOnly: a man swings only while he fights — riders too — and there is no one contact line.)
    const _cx = s.meleeOnly ? null : window._battleContactX;
    if (s.phase === 'fighting' && unit.type !== 'arc' && ((isCav && !s.meleeOnly) || engaged || (isCav && unit._melee > 0)
        || (_cx != null && Math.abs(unit.x - _cx) < 18))) {
      // ~2 swings a second: wind-up, then the lunge.
      return (Math.floor(t * 0.1 + seed * 2) & 1) ? 'atk1' : 'atk0';
    }
    if (s.meleeOnly && unit._cover && !isCav) return 'cover';    // (Battle V3: his shield raised under fire, §21d)
    return (!isCav && _easing(t, seed)) ? 'ease' : 'stand';
  }

  // `standard`: null, 'unit' (this figure carries its army unit's standard) or
  // 'command' (the general's).
  // sink: px of him under the river (his sprite's foot rows left out: a shorter blit, no clip per figure).
  // (Battle V3, §20: a man knocked down by a charge turned over about his feet, a horse rearing at braced spears about its
  // hind feet — unit._rot radians, clockwise on the screen. The pass's base × the pivot's place × the turn × his facing and
  // art scale × the pivot in his cell.)
  const _HIND = { x: -9, y: 22 };
  function _turned(ctx, B, X, Y, dir, scale, cell, anchorY, rot, hooves) {
    const US = window.UnitSprites, px = hooves ? _HIND.x : 0, py = hooves ? _HIND.y : US.FOOT_INF;
    const wx = X + px * dir * scale, wy = Y + (py - anchorY) * scale, co = Math.cos(rot), si = Math.sin(rot);
    const a = co * dir * scale, b = si * dir * scale, c = -si * scale, d = co * scale;
    const e = a * (-cell.w / 2 - px) + c * -py + wx, f = b * (-cell.w / 2 - px) + d * -py + wy;
    ctx.setTransform(B[0] * a + B[2] * b, B[1] * a + B[3] * b, B[0] * c + B[2] * d, B[1] * c + B[3] * d, B[0] * e + B[2] * f + B[4], B[1] * e + B[3] * f + B[5]);
  }
  // The Testudo's roof, a man's part of it: his own shield held flat over his head, its rim dark so each is told from the
  // next, lit along its far edge, bossed, its cloth a shade its own (one flat colour ran together as a red sheet).
  const _roofs = new Map();
  function _drawRoof(ctx, US, fac, unit, cell, typeKey) {
    let R = _roofs.get(fac);
    if (!R || R.of !== fac.pal.shield) { const c = fac.pal.shield, l = k => lighten(c, k); _roofs.set(fac, R = { of: c, rim: l(-0.5), top: l(0.24), boss: fac.pal.accent, c: [l(-0.12), l(-0.2), l(-0.06)] }); }
    const w = 18, x = (cell.w >> 1) - (w >> 1) + (unit._sprJx || 0), y = 1 - US.lift(typeKey) + (unit._sprJy || 0), i = Math.floor((unit._sprSeed || 0) * 3) % 3;   // (over the heads: grown men's higher, v2)
    ctx.fillStyle = R.rim; ctx.fillRect(x, y, w, 8);
    ctx.fillStyle = R.c[i]; ctx.fillRect(x + 1, y + 1, w - 2, 6);
    ctx.fillStyle = R.top; ctx.fillRect(x + 1, y + 1, w - 2, 1);
    ctx.fillStyle = R.boss; ctx.fillRect(x + (w >> 1) - 2, y + 3, 4, 2);
  }
  function _drawUnitSprite(ctx, s, US, unit, x, y, fid, facing, formation, frame, standard, sink) {
    if (s.pics) s.pics.man(unit, x, y, false);              // (Battle V3 in 3D: whose pictures follow, and where he stands)
    const rs = s.renderScale;
    const typeKey = unit._sprClass;
    const cell = _cellOf(US, typeKey);
    const scale = US.artScale(window.BATTLE_SPRITE_ZOOM || 2);
    const anchorY = _anchorOf(US, typeKey);

    let fac = unit._sprFac;
    if (fac === undefined) fac = unit._sprFac = US.mergeFaction(fid);
    const set = _frameSet(s, US, unit, fid);
    // (Battle V3: a man seen from the front or from behind — unit-sprites-views.js — is never mirrored, and
    // the side's own overlays, the sarissa and the wall's shield faces, are not his.)
    // (turned between them, UnitSprites.ways: his picture drawn to the right and mirrored to the left — unit-sprites-views-quarter.js)
    let dia = facing.length === 3 ? II.spriteQuarter.OF[facing] : null;
    // (going left, painted anew, not only mirrored: his weapon stays in his right hand — unit-sprites-views-quarter.js LEFT)
    const anew = s.shelf && II.spriteQuarter && II.spriteQuarter.handed(typeKey), turned = dia ? (anew && dia.dir < 0 ? dia.view + 'L' : dia.view) : null;
    if (dia && set && s.shelf && !set[turned]) _setView(set, set.g, s.atlas, set.rasterScale, turned);
    if (dia && !(set && set[turned])) { facing = dia.four; dia = null; }
    const left = anew && !dia && facing === 'left' && !!set;
    if (left && !set.left) _setLeft(set, set.g, s.atlas, set.rasterScale);
    const view = dia ? turned : facing === 'front' || facing === 'back' ? facing : null;
    const foot = typeKey === 'heavy' || typeKey === 'light' || typeKey === 'triarius';
    // In the phalanx the heavy foot stands without its own spear: its sarissa is drawn below. (Battle V3: so does a
    // spearman thrusting from a rank behind, unit._reach — his spear drawn levelled past the man before him.)
    const pikeForm = formation === 'phalanx' && typeKey === 'heavy' && !unit.routed;
    const reachSp = !pikeForm && foot && unit._reach > 0 && unit._spear && !unit.routed;
    const phalanx = pikeForm && !view;
    const levelled = reachSp && !view && !!(set && set.phalanx);
    // (seen from the front or behind, the same: his frame without it, set.pfront / pback, and it drawn — and so a
    // spearman fighting in the front rank, and a rider's spear or lance: docs/features/Implemented/battle-v3-held-pikes.md)
    const held = pikeForm || reachSp || (!unit.routed && (typeKey === 'cav' || (foot && unit._spear && unit._fight)));
    const vset = view && held && set ? set['p' + view] || null : null;
    const vfr = vset ? _viewFrame(frame, view) : frame;
    const live = set && (view ? vset || set[view] || set.live : (phalanx || levelled) && set.phalanx ? (left ? set.pleft : set.phalanx) : left ? set.left : set.live);
    let entry = live && (live[vfr] || live.stand), dir = dia ? dia.dir : view || facing === 'right' ? 1 : -1;
    if (s.shelf && entry) {
      // (not on the shelf yet: the last picture he was drawn with, or he stands, as near this way as he is always there)
      const has = s.atlas.use(entry), was = unit._sprE;
      if (has) unit._sprD = dir;
      else if (was && was.on) { entry = s.atlas.use(was); dir = unit._sprD; }
      else { const w = dia ? dia.four : facing, v4 = w === 'front' || w === 'back' ? w : null; entry = (v4 ? set[v4] : set.live).stand; dir = v4 || w === 'right' ? 1 : -1; if (!entry.on) return; unit._sprD = dir; }
      unit._sprE = entry;
    } else if (!entry) entry = _fallbackEntry(US, unit, fid, vfr, false, rs, scale, phalanx || !!vset, view);

    const drawsStandard = standard && typeKey !== 'elephant' && typeKey !== 'camel';
    // (the Testudo's roof of shields reads from every side; a wall's shields face on only from the side)
    const shell = foot && (formation === 'testudo' || (formation === 'shieldwall' && !view));
    const haze = _hazeAt(s, y), hazed = haze > _HAZE_MIN && entry && entry.white;
    // One transform for the man (the pass's base × his place × his facing and art scale × his
    // cell's anchor), the base put back after him, and only what he changed restored: a
    // save/translate/scale/translate/restore per man was ~2,000 canvas calls a frame.
    const B = _baseT, X = _snap(x, rs), Y = _snap(y, rs), tx = -cell.w / 2, ty = -anchorY;
    const a = B[0] * dir * scale, b = B[1] * dir * scale, c = B[2] * scale, d = B[3] * scale;
    const a0 = (shell || hazed) ? ctx.globalAlpha : 1, fs0 = (drawsStandard || shell) ? ctx.fillStyle : null;
    if (unit._rot) _turned(ctx, B, X, Y, dir, scale, cell, anchorY, unit._rot, _onHooves(typeKey));
    else ctx.setTransform(a, b, c, d, B[0] * X + B[2] * Y + B[4] + a * tx + c * ty, B[1] * X + B[3] * Y + B[5] + b * tx + d * ty);

    let _dh = entry ? entry.dh : 0, _sh = entry ? entry.sh : 0;
    if (unit._rim && entry && entry.white) _drawRim(ctx, entry, unit);
    // (from behind, on the 2D field, his pike goes away beyond him: under him; in 3D the depth sorts it)
    const under = vset && view === 'back' && !s.pics;
    if (under) _heldPole(ctx, s, US, unit, cell, scale, frame, typeKey, pikeForm, view, vfr, dir);
    if (entry) {
      if (sink) {
        const row = Math.max(1, anchorY + _footOff(typeKey) + 1 - sink - entry.dy);
        if (row < _dh) { _sh = entry.sh * row / entry.dh; _dh = row; }
      }
      ctx.drawImage(entry.image, entry.sx, entry.sy, entry.sw, _sh, entry.dx, entry.dy, entry.dw, _dh);
    } else {
      const v = unit._sprVariant;
      ctx.save();
      US.drawImproved(ctx, fac, typeKey, { shadows: true, variant: { tier: v.tier, look: v.look, frame, view: view || undefined } });
      ctx.restore();
    }

    // (Battle V3's 2D field: noted for his shadow on the ground, laid under all the men — battle-rts-2d-weather.js cast)
    const cs = s.cast;
    if (cs && entry && entry.white && !unit._rot && !sink && !(unit._alpha < 0.5)) { const i = cs.n++; cs.e[i] = entry; cs.m[i] = unit; cs.x[i] = X - unit.x; cs.y[i] = Y - unit.y; cs.dir[i] = dir; cs.cls[i] = typeKey; }

    if (drawsStandard) US.paintStandard(ctx, fac, typeKey, standard === 'command');

    if (formation === 'testudo' && foot && !unit._rot) {
      _drawRoof(ctx, US, fac, unit, cell, typeKey);
    }

    // A wall's front rank (Shield Wall, each Testudo shell) holds its shields face on,
    // each as tall as the file pitch, so they meet rim to rim down the front.
    if ((formation === 'shieldwall' || formation === 'testudo') && foot && unit._fRank === 0 && !view) {
      const top = US.BASELINE[typeKey] - 9, x0 = cell.w / 2 + 4, h = Math.round(_WALL_PITCH / scale);
      ctx.fillStyle = fac.pal.shield;
      ctx.fillRect(x0, top, 3, h);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x0 + 2, top, 1, h);
      ctx.fillStyle = fac.pal.accent;
      ctx.fillRect(x0 + 1, top + (h >> 1) - 1, 2, 2);
    }

    if (phalanx) _drawSarissa(ctx, s, US, unit, cell, scale, frame, null, frame, dir);
    else if (levelled) _drawSpear(ctx, s, US, unit, cell, scale, frame, typeKey, null, frame, dir);
    else if (vset && !under) _heldPole(ctx, s, US, unit, cell, scale, frame, typeKey, pikeForm, view, vfr, dir);

    // Depth haze: one blit of the figure's own white silhouette. (It also carried the
    // white hit flash until 2026-10-25 — a struck man now recoils instead, see the
    // draw loop.) LRU fallback entries carry no silhouette and skip it.
    if (hazed) {
      ctx.globalAlpha *= haze;
      ctx.drawImage(entry.image, entry.white.sx, entry.white.sy, entry.sw, _sh, entry.dx, entry.dy, entry.dw, _dh);
    }

    ctx.setTransform(B[0], B[1], B[2], B[3], B[4], B[5]);
    if (shell || hazed) ctx.globalAlpha = a0;
    if (fs0 !== null) ctx.fillStyle = fs0;
  }
  // The transform the unit pass began under (_drawUnits), each man's own built on it.
  const _baseT = [1, 0, 0, 1, 0, 0];
  // Battle V3: a man his general's ability is on, lit (docs/features/battle-v3-stratagems.md §15, look A): his silhouette
  // in unit._rim's colour an art px out on every side (2 while he cheers, unit._rimThick), at unit._rimA, under him — the
  // campaign map's chosen-host ring (map-hosts.js ring()). Each entry's rim made once per colour from its white silhouette.
  const _RIM8 = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  const _RIM12 = _RIM8.concat([[-2, 0], [2, 0], [0, -2], [0, 2]]);
  const _rims = new WeakMap();
  // (the 3D view draws it on the card from the sheet it has — ctx.rim, battle-rts-3d.js —: a picture a pose, each sent the
  // first time seen, stood a phone's battle still for seconds: bug list M29)
  function _drawRim(ctx, entry, unit) {
    if (ctx.rim && ctx.rim(entry, unit._rim, !!unit._rimThick, unit._rimA != null ? unit._rimA : 1)) return;
    let m = _rims.get(entry);
    if (!m) _rims.set(entry, m = new Map());
    const key = unit._rim + (unit._rimThick ? '|2' : '|1');
    let c = m.get(key);
    if (!c) {
      const k = entry.sw / entry.dw, g = Math.ceil(2 * k);                 // (raster px an art px; room for 2 art px)
      c = document.createElement('canvas');
      c.width = entry.sw + 2 * g; c.height = entry.sh + 2 * g;
      const x = c.getContext('2d');
      (unit._rimThick ? _RIM12 : _RIM8).forEach(([dx, dy]) => x.drawImage(entry.image, entry.white.sx, entry.white.sy, entry.sw, entry.sh,
        g + Math.round(dx * k), g + Math.round(dy * k), entry.sw, entry.sh));
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = unit._rim; x.fillRect(0, 0, c.width, c.height);
      c._g = g / k;
      m.set(key, c);
    }
    const a0 = ctx.globalAlpha;
    ctx.globalAlpha = a0 * (unit._rimA != null ? unit._rimA : 1);
    ctx.drawImage(c, entry.dx - c._g, entry.dy - c._g, entry.dw + 2 * c._g, entry.dh + 2 * c._g);
    ctx.globalAlpha = a0;
  }

  // Wading: how far a man's feet stand under, by how far into the river he stands (k 0..1); the foam
  // broken round him at the waterline, stirring.
  const _footOff = k => (_onHooves(k) ? 20 : 23);
  const _sinkOf = (k, cls) => (k > 0 ? Math.round((cls === 'elephant' ? 3 : 2) + k * (_onHooves(cls) ? 4 : 6)) : 0);
  function _drawFoam(ctx, x, wl, cls, t, seed) {
    const wide = cls === 'elephant' ? 15 : _onHooves(cls) ? 9 : 5, X = Math.round(x), Y = Math.round(wl), f = Math.floor(t * 0.12 + seed * 7) & 1;
    ctx.fillStyle = 'rgba(236,246,246,0.72)';
    ctx.fillRect(X - wide, Y + f, wide - 1 + f, 1);
    ctx.fillRect(X + 1 + f, Y + 1 - f, wide - f, 1);
    ctx.fillStyle = 'rgba(236,246,246,0.3)';
    ctx.fillRect(X - wide - 2, Y + 2, wide * 2 + 4, 1);
  }

  // ── The phalanx's sarissa ───────────────────────────────────────────────────
  // Drawn per figure, being longer than any sprite cell. A man's pike eases between
  // upright (0) and levelled (1) by his rank: the front _PIKE_LEVEL_RANKS ranks level
  // theirs, the rest hold them upright. Taking up the phalanx starts every pike upright
  // and the front ranks lower theirs in a wave, the front rank first; a man stepping up
  // into those ranks lowers his. Upright pikes sway; levelled ones bob on the march and,
  // in the fight, drive in and out, each man in his own time. Levelled, each rank's
  // shaft stands 3 px above the one ahead and its point _PIKE_STEP px short of it, so the
  // points stand in a layered hedge past the front. Draw-only (`_pk*` on the figure); the
  // clock is `s._pkT` (the sim tick, never turned back), so a paused battle holds still.
  function _pikeLowered(u, t) {
    const k = Math.max(0, Math.min(1, (t - u._pkAt) / _PIKE_LOWER));
    return u._pkFrom + (u._pkGoal - u._pkFrom) * k * k * (3 - 2 * k);
  }
  function _drawSarissa(ctx, s, US, unit, cell, scale, frame, view, vfr, dir) {
    const t = s._pkT || 0, seed = unit._sprSeed || 0, v3 = unit._form != null;
    // (Battle V3: every pike levelled only as the enemy comes near, unit._pkLevel — upright on the march and standing)
    const r = unit._fRank || 0, goal = v3 ? (unit._pkLevel ? 1 : 0) : r < _PIKE_LEVEL_RANKS ? 1 : 0;
    const since = v3 ? unit._pkRestart : s._pkSince;      // (V3: when his own unit took it up)
    if (unit._pkSince !== since) { unit._pkSince = since; unit._pkGoal = null; }
    if (unit._pkGoal !== goal) {
      unit._pkFrom = unit._pkGoal == null ? 0 : _pikeLowered(unit, t);
      unit._pkGoal = goal;
      unit._pkAt = t + (goal ? 2 + r * _PIKE_WAVE + seed * 4 : 0);
    }
    const a = _pikeLowered(unit, t);
    if (v3) { _drawPikeV3(ctx, s, US, unit, cell, scale, frame, a, t, seed, r, view, vfr, dir); return; }
    const reach = (r * (unit._fPitch || 15) + (_PIKE_LEVEL_RANKS - r) * _PIKE_STEP + 4) / scale;
    const len = _PIKE_UP + (reach - _PIKE_UP) * a, butt = 3 + 9 * a;
    const sway = (1 - a) * 0.035 * Math.sin(t * 0.05 + seed * 6.283);
    const bob = a > 0.5 && (frame === 'walk1' || frame === 'walk3') ? -1 : 0;
    const drive = a > 0.5 ? (_PIKE_THRUST[frame] || 0) + (s.phase === 'fighting' ? 3 - 3 * Math.cos(t * 0.22 + seed * 6.283) : 0) : 0;
    ctx.save();
    ctx.translate(cell.w / 2 + 3, US.BASELINE.heavy - 2 - Math.round(3 * r * a) + bob);
    ctx.rotate(-(1 - a) * Math.PI / 2 + sway);
    _shaft(ctx, drive - butt, butt + len, 4);
    ctx.restore();
  }
  // A shaft from x0, len long — ash, lit above and dark below, to read on any ground — and its head (`head`: 4 a pike's,
  // 3 a spear's): a dark socket, then a leaf twice the shaft's width, lit along its top edge, narrowing to a point —
  // _HEAD_LEAF columns of the leaf (a pike's two, a spear's one), two of the shaft's width, the point one pixel.
  const _HEAD = { sock: '#5a4a30', lit: '#f2f2e8', hi: '#d4d4cc', lo: '#a8a8a0', dark: '#74746c' };
  function _shaft(ctx, x0, len, head) {
    ctx.fillStyle = '#d0a868';
    ctx.fillRect(x0, -1, len, 1);
    ctx.fillStyle = '#4a2c12';
    ctx.fillRect(x0, 0, len, 1);
    if (head <= 0) return;
    let x = x0 + len;
    const H = _HEAD, leaf = head >= 4 ? 2 : 1;
    ctx.fillStyle = H.sock; ctx.fillRect(x, -1, 1, 2); x += 1;
    ctx.fillStyle = H.lit; ctx.fillRect(x, -2, leaf, 1);
    ctx.fillStyle = H.hi; ctx.fillRect(x, -1, leaf, 1);
    ctx.fillStyle = H.lo; ctx.fillRect(x, 0, leaf, 1);
    ctx.fillStyle = H.dark; ctx.fillRect(x, 1, leaf, 1); x += leaf;
    ctx.fillStyle = H.lit; ctx.fillRect(x, -1, 2, 1);
    ctx.fillStyle = H.dark; ctx.fillRect(x, 0, 2, 1); x += 2;
    ctx.fillStyle = H.lit; ctx.fillRect(x, -1, 1, 1);
  }
  // Battle V3's Phalanx (docs/features/battle-v3.md §17h; the user's pick from docs/mockups/battle-v3/weapons/, A): no
  // pike drawn over another man (the user, 2026-11-23: "going over the people's heads"). Ranks 1–3 level theirs at one
  // height (a pixel between neighbouring ranks), each man drawn under the men ahead of him (_drawKey), so only the points
  // show past the front, stepped _V3_PIKE_STEP px a rank; the ranks behind hold theirs raised at _V3_PIKE_HIGH, steep
  // enough never to reach over the heads ahead (Total War's "pike high"). a: 0 upright, 1 levelled (or raised). Only a
  // man who fights drives his pike in and out.
  const _V3_PIKE_RANKS = 3, _V3_PIKE_PAST = 20, _V3_PIKE_STEP = 3, _V3_PIKE_HIGH = 1.22;
  function _drawPikeV3(ctx, s, US, unit, cell, scale, frame, a, t, seed, r, view, vfr, dir) {
    const low = r < _V3_PIKE_RANKS;
    const reach = low ? (r * (unit._fPitch || 15) + _V3_PIKE_PAST - r * _V3_PIKE_STEP) / scale : _PIKE_UP;
    const len = _PIKE_UP + (reach - _PIKE_UP) * a, butt = low ? 3 + 5 * a : 3;
    const sway = (1 - (low ? a : a / 2)) * 0.035 * Math.sin(t * 0.05 + seed * 6.283);
    // (the men's art pass, docs/features/battle-v3-unit-art.md §4: the pike held — his near arm to the shaft, his far hand
    // on it near the butt — and moving with his body, his lunge carrying it in; each man thrusting in his own time)
    const held = !view && !!(unit._art && unit._art.kind === 'pike' && US.paintPikeHands), b = held ? US.bodyShift('heavy', frame) : null;
    const base = US.BASELINE.heavy - US.lift('heavy');   // (his rows: a grown man's risen, v2)
    const bob = !held && low && a > 0.5 && (frame === 'walk1' || frame === 'walk3') ? -1 : 0;
    const drive = low && a > 0.5 ? (_PIKE_THRUST[frame] || 0) + (unit._fight && !unit._mFrame ? 3 - 3 * Math.cos(t * 0.22 + seed * 6.283) : 0) : 0;
    const ang = -((1 - a) * Math.PI / 2 + a * (low ? 0 : _V3_PIKE_HIGH)) + sway;
    // (seen from the front or behind, or in 3D: the pike from his hand along his unit's front, risen -ang over the level —
    // docs/features/Implemented/battle-v3-held-pikes.md)
    if (view || (s.pics && s.pics.pike)) {
      const o = view ? _viewHand(US, cell, 'heavy', view, vfr, bob)
        : [cell.w / 2 + 3 + (held ? b.lean : 0), base - 2 - (low ? Math.round((r & 1) * a) : 0) + bob + (held ? b.up : 0)];
      const q = _pole(ctx, s, unit, o, -ang, drive - butt, drive + len, 4, view, low && a > 0.5, r * (unit._fPitch || 15) / scale, dir);
      if (held && q) {
        const at = k => [Math.round(o[0] + q[0] * k), Math.round(o[1] + q[1] * k)];
        US.paintPikeHands(ctx, unit._sprFac, [cell.w / 2 - 1 + b.lean, base - 3 + b.up], at(drive + 3), at(drive - butt + 1));
      }
      return;
    }
    const ox = cell.w / 2 + 3 + (held ? b.lean : 0), oy = base - 2 - (low ? Math.round((r & 1) * a) : 0) + bob + (held ? b.up : 0);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang);
    _shaft(ctx, drive - butt, butt + len, 4);
    ctx.restore();
    if (held) {
      const c = Math.cos(ang), si = Math.sin(ang), at = k => [Math.round(ox + c * k), Math.round(oy + si * k)];
      US.paintPikeHands(ctx, unit._sprFac, [cell.w / 2 - 1 + b.lean, base - 3 + b.up], at(drive + 3), at(drive - butt + 1));
    }
  }

  // ── A spear from the rank behind (Battle V3, docs/features/battle-v3.md §17a 7, §17h) ──
  // A spearman fighting from behind the man before him (unit._reach ranks back, _fPitch px apart) stands half a file
  // over, in the gap between the front men (battle-rts-dress.js), his own spear left off his frames, and thrusts it
  // through, levelled in his hand and rising a little, its head _SPEAR_PAST px past the front, driven with his thrust
  // (the swing frames, as the sarissa's). (From the shoulder it read as a skewer through the front man, then from the
  // hand as over his head: the user picked this, option C of docs/mockups/battle-v3/weapons/.) The sarissa's colours.
  const _SPEAR_PAST = 12, _SPEAR_RISE = 0.07, _SPEAR_GRIP = 2;   // (_SPEAR_GRIP: his hand that far from the butt, and from where the bare shaft starts)
  function _drawSpear(ctx, s, US, unit, cell, scale, frame, typeKey, view, vfr, dir) {
    const p3 = !!(s.pics && s.pics.pike);
    // (the men's art pass: his own spear in his hand, gripped near the butt, his arm on it — unit-sprites-parts.js paintReach)
    if (!view && !p3 && unit._art && US.paintReach && US.paintReach(ctx, unit._sprFac, typeKey, unit._sprVariant, frame)) return;
    const len = ((unit._fPitch || 15) * unit._reach + _SPEAR_PAST) / scale, butt = 6, drive = _PIKE_THRUST[frame] || 0;
    const base = (US.BASELINE[typeKey] || US.BASELINE.heavy) - US.lift(typeKey);   // (his rows: a grown man's risen, v2)
    // (from the front or behind, or in 3D: along his unit's front from his hand, as the pike — battle-v3-held-pikes.md;
    // in the front rank, fighting, his own spear's length, levelled at his man)
    if (view && !(unit._reach > 0)) {
      const W = US.heldArm && US.heldArm(unit._sprFac, typeKey, unit._sprVariant);
      if (W) _pole(ctx, s, unit, _viewHand(US, cell, typeKey, view, vfr, 0), _SPEAR_RISE, -W.back, W.len - W.back - 5, W.len >= 24 ? 4 : 3, view, true, null, dir);
      return;
    }
    if (view || p3) {
      // (in 3D from the side: his arm painted alone and the stick from the hand it ends in, gripped near the butt, moving
      // with his thrust — its point where the hand's rest puts it, len + _SPEAR_GRIP past it)
      const h = !view && unit._art && US.paintReach ? US.paintReach(ctx, unit._sprFac, typeKey, unit._sprVariant, frame, true, dir < 0) : null;
      if (h) { _pole(ctx, s, unit, [h[0] + 0.5, h[1] + 0.5], _SPEAR_RISE, -_SPEAR_GRIP, len + _SPEAR_GRIP, 3, view, true, null, dir); return; }
      _pole(ctx, s, unit, view ? _viewHand(US, cell, typeKey, view, vfr, 0) : [cell.w / 2 + 3, base - 2], _SPEAR_RISE, drive - butt, drive + len, 3, view, true, null, dir);
      return;
    }
    ctx.save();
    ctx.translate(cell.w / 2 + 3, base - 2);
    ctx.rotate(-_SPEAR_RISE);
    _shaft(ctx, drive - butt, butt + len, 3);
    ctx.restore();
  }

  // ── A held pike or spear from the front or behind, and in 3D (docs/features/Implemented/battle-v3-held-pikes.md) ──
  // Seen square on, the arm that holds it is never raised: a raised pose is the thrust's, the hand before his chest.
  function _viewFrame(frame, view) {
    const V = window.II && II.spriteViews;
    return V && V.pose(frame, view).arm === 'up' ? 'atk1' : frame;
  }
  // His weapon hand in his front or back frame, in cell space (the views' anchor: the cell's middle, his baseline).
  function _viewHand(US, cell, cls, view, vfr, bob) {
    const V = II.spriteViews, f = V.pose(vfr, view, cls), h = V.hand(cls, f);
    // (v2: his body swayed sideways, and a grown man's rows risen)
    return [cell.w / 2 + h.x + (f.sx || 0) + 0.5, (US.BASELINE[cls] || US.BASELINE.heavy) - US.lift(cls) + f.up + (f.ride || 0) + h.y + bob];
  }
  function _heldPole(ctx, s, US, unit, cell, scale, frame, typeKey, pike, view, vfr, dir) {
    if (pike) _drawSarissa(ctx, s, US, unit, cell, scale, frame, view, vfr, dir);
    else if (typeKey === 'cav') _drawLance(ctx, s, US, unit, cell, frame, view, vfr, dir);
    else _drawSpear(ctx, s, US, unit, cell, scale, frame, typeKey, view, vfr, dir);
  }
  // A rider's spear or lance from the front or behind (its own length, unit-sprites-parts-cav.js CAV_ARMS), risen as his
  // side frame holds it: carried up and forward, levelled in the charge's couch, stabbed down, drawn back, tilted up
  // when struck or rearing — along his own way (the dresser's _lvx, _lvy).
  const _LANCE_LIFT = { carry: 1.0, charge: 0.06, stab: -0.35, draw: 0.3, struck: 1.25, rear: 1.3 };
  function _drawLance(ctx, s, US, unit, cell, frame, view, vfr, dir) {
    const W = US.heldArm && US.heldArm(unit._sprFac, 'cav', unit._sprVariant);
    if (!W) return;
    const a = /^cv_gc/.test(frame) ? 'charge' : frame === 'atk1' ? 'stab' : frame === 'atk0' ? 'draw' : frame === 'hit' ? 'struck'
      : frame === 'cv_rear' || frame === 'cv_up' ? 'rear' : 'carry', lift = _LANCE_LIFT[a];
    _pole(ctx, s, unit, _viewHand(US, cell, 'cav', view, vfr, 0), lift, -W.back, W.len - W.back - 5, W.len >= 24 ? 4 : 3, view, lift < 0.5, null, dir);
  }
  // A pole from o (cell space) along his unit's front (the dresser's _fvx, _fvy), risen `lift` over the level: from s0 to
  // s1 art px along it, its head `head` long. In 3D handed to the renderer whole (s.pics.pike: a stick in the world, at
  // every angle); the way it then runs on his picture is returned (cell px an art px of it), for the hands. On the 2D
  // field, from the front or behind: drawn along its way on the screen (the field's depth foreshortened as the dresser
  // lays it) — levelled at you, its butt behind him; levelled away, only what passes over the heads of the line's front
  // rank (`past` art px along it before him: it stands there) by _BACK_CLEAR px on the screen, the points over the front
  // as from the side (a spear from the rank behind, past null, whole: he stands in the gap between the front men).
  // `forward`: levelled, not upright. Its way the way his picture faces (the dresser's _lvx, _lvy), not his unit's turning
  // front: a pike, spear or lance turns when its man does, never sweeping round ahead of him through a turn.
  const _BACK_CLEAR = 15;
  function _pole(ctx, s, unit, o, lift, s0, s1, head, view, forward, past, dir) {
    const cl = Math.cos(lift), sl = Math.sin(lift);
    let fx = unit._lvx != null ? unit._lvx : unit._fvx, fy = unit._lvx != null ? unit._lvy : unit._fvy;
    if (fx == null) { fx = unit.side === 'a' ? 1 : -1; fy = 0; }
    if (s.pics && s.pics.pike) {
      const n = Math.hypot(fx, fy) || 1, d = [fx / n * cl, sl, fy / n * cl], c = s.pics.cam;
      s.pics.pike(ctx, o[0], o[1], d, s0, s1, head);
      return c ? [(d[0] * c.R[0] + d[1] * c.R[1] + d[2] * c.R[2]) * dir, -(d[0] * c.U[0] + d[1] * c.U[1] + d[2] * c.U[2])] : null;
    }
    const qx = fx * cl, qy = fy * cl - sl, ql = Math.hypot(qx, qy) || 1;
    if ((forward || unit._sprClass === 'cav') && view === 'front') s0 = Math.max(s0, 0);   // (its butt behind him)
    if (forward && view === 'back' && past != null) s0 = Math.max(s0, past + _BACK_CLEAR / ql);
    if (s1 <= s0) return null;
    ctx.save();
    ctx.translate(o[0], o[1]);
    ctx.transform(qx, qy, -qy / ql, qx / ql, 0, 0);
    _shaft(ctx, s0, s1 - s0, head);
    ctx.restore();
    return null;
  }

  // ── Standards (slice 8) ─────────────────────────────────────────────────────
  // One standard per army unit: figures stamped with parentUnitId group by it,
  // the rest by blocks of 10 in spawn order (each list spawns a unit's figures
  // contiguously). The first standing, unrouted figure of a group carries it, so
  // when the bearer falls the next man takes it up; routers drop it.
  function _assignGroups(lists) {
    for (let l = 0; l < lists.length; l++) {
      for (let i = 0; i < lists[l].length; i++) {
        const u = lists[l][i];
        // One standard per cohort block in open field (battle-formation.js), else per unit.
        u._sprGroup = u._fGroup || u.parentUnitId || (l + ':' + Math.floor(i / 10));
      }
    }
  }
  function _markBearers(list, stamp) {
    let group, found = false;
    for (let i = 0; i < list.length; i++) {
      const u = list[i];
      if (u._sprGroup !== group) { group = u._sprGroup; found = false; }
      if (!found && u.alive && !u.routed) { u._sprBearer = stamp; found = true; }
    }
  }

  // ── The general on the field (slice 8) ──────────────────────────────────────
  // Display only. Each side with a general fields a command group — the general
  // (look 'general': white horse, plume, long cloak, command standard) and four
  // tier-3 bodyguards — that eases after the rear-centre of its foot troops. They
  // are draw-only figures in the Y-sorted draw list and never enter the sim.
  const _COMMAND_GROUP = [[0, 0], [-7, -9], [-7, 9], [-15, -4], [-15, 5]];   // [toward the rear, down]
  function _generalFigures(s) {
    if (s.generalFigs) return s.generalFigs;
    const figs = [];
    ['a', 'd'].forEach(side => {
      if (!s.generals || !s.generals[side]) return;
      _COMMAND_GROUP.forEach((off, i) => figs.push({
        side, type: 'cav', alive: true, routed: false, hitTimer: 0, deathTimer: 0, noLerp: true,
        tier: 3, look: i === 0 ? 'general' : null, _sprGeneral: i === 0 ? 'general' : 'guard',
        _gOff: off, _gMoving: false, x: 0, y: 0, px: null, py: null,
        targetX: 31 + i * 13.7 + (side === 'a' ? 0 : 5.1), targetY: 17 + i * 7.3,
      }));
    });
    return (s.generalFigs = figs);
  }
  function _updateGenerals(s, figs, t) {
    if (!figs.length) return;
    const first = s._genT == null;
    const dt = first ? 0 : Math.max(0, t - s._genT);
    s._genT = t;
    const k = first ? 1 : 1 - Math.pow(0.96, dt);   // snap, then ~4 % of the gap per sim tick
    const anchors = s._genAnchors || (s._genAnchors = {});
    _anchorSide(s, anchors, 'a', s.attackerInfantry, s.attackerArchers, s.attackerCavalry, k, dt);
    _anchorSide(s, anchors, 'd', s.defenderInfantry, s.defenderArchers, s.defenderCavalry, k, dt);
    for (let i = 0; i < figs.length; i++) {
      const f = figs[i], a = anchors[f.side];
      if (!a || a.gone) { f.alive = false; continue; }
      f.alive = true;
      f.routed = !!a.fleeing;                  // routers' frames, facing and no standard
      const dir = f.side === 'a' ? 1 : -1;
      f.x = a.x + f._gOff[0] * dir; f.y = a.y + f._gOff[1];
      f._gMoving = Math.abs(a.mx) + Math.abs(a.my) > 0.05;
    }
  }
  // A side's command-group anchor eases toward the rear-centre of its standing foot
  // troops (its cavalry once the foot are gone). When the whole side is down or
  // routed — or the battle ends with it beaten — the group flees: it gallops off
  // toward its own edge at a steady pace and is dropped once off the field.
  const _FLEE_SPEED = 2.2;                     // px per sim tick
  function _anchorSide(s, anchors, side, infantry, archers, cavalry, k, dt) {
    const atk = side === 'a';
    let n = 0, sumY = 0, rear = atk ? Infinity : -Infinity, standing = 0;
    for (let l = 0; l < 3; l++) {
      const list = l === 0 ? infantry : l === 1 ? archers : cavalry;
      for (let i = 0; i < list.length; i++) {
        const u = list[i];
        if (!u.alive || u.routed) continue;
        standing++;
        if (l === 2 && n > 0) continue;        // cavalry only anchors a side with no foot
        if (l === 1 && n > 0) continue;        // the archers stand well back: he rides behind the foot
        n++; sumY += u.y;
        rear = atk ? Math.min(rear, u.x) : Math.max(rear, u.x);
      }
    }
    const a0 = anchors[side];
    const beaten = s.phase === 'over' ? (atk ? !s.attackerWon : !!s.attackerWon) : standing === 0;
    if (beaten || (a0 && a0.fleeing)) {
      if (!a0) return;
      a0.fleeing = true;
      // A beaten landing's command group makes for the nearest gangplank (Phase 6).
      const P = side === window._battleLandingSide && window._battleNavalInvasion && s.sceneOptions && II.scene.shorePlanks ? II.scene.shorePlanks(s.sceneOptions) : null;   // (engine v2's 2D shore only: as `landing` below)
      if (P && P.length) {
        const p = P.reduce((b, q) => Math.abs(q.foot.y - a0.y) < Math.abs(b.foot.y - a0.y) ? q : b);
        const dx = p.foot.x - a0.x, dy = p.foot.y - a0.y, d = Math.hypot(dx, dy) || 1;
        const v = Math.min(d, _FLEE_SPEED * Math.min(dt, 4));
        a0.mx = dx / d * v; a0.my = dy / d * v;
        a0.x += a0.mx; a0.y += a0.my;
        a0.gone = d < 4;
        return;
      }
      a0.mx = (atk ? -1 : 1) * _FLEE_SPEED * Math.min(dt, 4);
      a0.my = 0;
      a0.x += a0.mx;
      a0.gone = a0.x < -30 || a0.x > s.width + 30;
      return;
    }
    if (!n) return;
    // 40 px behind the rear rank: battle-formation.js reserves this command zone. On the
    // opening's march he rides in the column instead (battle-march.js generalAt); in engine v2 he
    // rides where he is sent (battle-sim-general.js, battle.js genPlace).
    const g = (s.generalAt && s.generalAt[side]) || (s.genPlace && s.genPlace[side]);
    const tx = g ? g.x : Math.max(14, Math.min(s.width - 14, rear + (atk ? -40 : 40)));
    const ty = g ? g.y : Math.max(s.horizonY + 24, Math.min(s.height - 16, sumY / n));
    const a = a0 || (anchors[side] = { x: tx, y: ty, mx: 0, my: 0 });
    a.mx = (tx - a.x) * k; a.my = (ty - a.y) * k;
    a.x += a.mx; a.y += a.my;
  }

  // A fallen figure settles where it fell and fades out, handing off to the
  // permanent corpse decal underneath. Four death poses per appearance: two fallen
  // rasters (armed / weapons dropped) × falling backward or forward, picked by the
  // figure's seed; rotation, sink and fade stay at draw time.
  function _drawCasualty(ctx, s, US, unit, fid) {
    if (s.pics) s.pics.man(unit, unit.x, unit.y, true);     // (… falling or lying: his picture rests on the ground)
    const rs = s.renderScale;
    const drawKey = unit._sprClass;
    const isCav = _onHooves(drawKey);   // a horse or a beast lies as its fallen frame paints it
    const cell = _cellOf(US, drawKey), anchorY = _anchorOf(US, drawKey);
    const scale = US.artScale(window.BATTLE_SPRITE_ZOOM || 2);
    const pose = Math.floor(_seedOf(unit) * 4) & 3;
    const frame = US.DEATH_FRAMES[pose & 1];
    const fallDir = (pose & 2) ? -1 : 1;
    const set = _frameSet(s, US, unit, fid);
    const fallen = (set && set.dead[frame]) || _fallbackEntry(US, unit, fid, frame, true, rs, scale);
    // (Thrown by a charge, unit._flingT: he flies to where he lands, lifted a little — battle-vfx.js vfxFling.)
    const fk = unit._flingT > 0 ? 1 - unit._flingT / 10 : 1;
    const flungX = (unit.deathImpulse || 0) * fk, flungY = (unit._impY || 0) * fk - (unit._flingT > 0 ? Math.sin(fk * Math.PI) * 5 : 0);
    ctx.save();
    if (fallen && isCav) {
      // A horse goes down: its first ticks the standing horse buckling forward, then it lies as its
      // fallen frame paints it (never turned), at full strength — stampFallen lays the same picture
      // into the ground when the fall ends.
      const flip = (unit.side === 'a' ? 1 : -1) * fallDir, x = unit.x + flungX;
      const knees = unit.deathTimer > 12 && unit._sprClass === 'elephant' && set && set.dead && set.dead.dead1;     // (Battle V3's elephant)
      const live = knees || (unit.deathTimer > 8 && set && set.live && set.live.stand);
      ctx.globalAlpha = 0.95;
      if (live) {
        const k = knees ? 0 : (12 - unit.deathTimer) / 4;
        ctx.translate(_snap(x, rs), _snap(unit.y + flungY + k * 3, rs));
        ctx.rotate(flip * k * 0.3);
        ctx.scale(flip * scale, scale);
        ctx.translate(-cell.w / 2, -anchorY);
        ctx.drawImage(live.image, live.sx, live.sy, live.sw, live.sh, live.dx, live.dy, live.dw, live.dh);
      } else {
        ctx.translate(_snap(x, rs), _snap(unit.y + flungY, rs));
        ctx.scale(flip * scale, scale);
        ctx.translate(-cell.w / 2, -anchorY);
        ctx.drawImage(fallen.image, fallen.sx, fallen.sy, fallen.sw, fallen.sh, fallen.dx, fallen.dy, fallen.dw, fallen.dh);
      }
    } else if (fallen && unit.deathTimer > 12 && set && set.live && set.live.mf_fall) {
      // (Battle V3's men's art: the fall's moment, his knees giving and his arms flung up, before he goes over)
      const e = set.live.mf_fall, dir = unit._facing === 'left' ? -1 : unit._facing === 'right' ? 1 : (unit.side === 'a' ? 1 : -1);
      ctx.translate(_snap(unit.x, rs), _snap(unit.y, rs));
      ctx.scale(dir * scale, scale);
      ctx.translate(-cell.w / 2, -anchorY);
      ctx.drawImage(e.image, e.sx, e.sy, e.sw, e.sh, e.dx, e.dy, e.dw, e.dh);
    } else if (fallen) {
      // A man goes down: he topples over about his feet in his first five ticks and lies as he fell,
      // at full strength — stampFallen lays the same picture into the ground when the fall ends.
      const facingD = unit.side === 'a' ? 1 : -1, k = Math.min(1, (12 - unit.deathTimer) / 5);
      ctx.globalAlpha = 0.95;
      ctx.translate(_snap(unit.x + flungX, rs), _snap(unit.y + flungY + (US.FOOT_INF - US.ANCHOR_INF) * scale, rs));
      ctx.rotate(facingD * fallDir * (Math.PI / 2) * k);
      ctx.scale(facingD * scale, scale);
      ctx.translate(-cell.w / 2, -US.FOOT_INF);
      ctx.drawImage(fallen.image, fallen.sx, fallen.sy, fallen.sw, fallen.sh, fallen.dx, fallen.dy, fallen.dw, fallen.dh);
    } else {
      const v = unit._sprVariant;
      US.drawCasualty(ctx, US.mergeFaction(fid), drawKey, {
        x: unit.x + (unit.deathImpulse || 0),
        y: unit.y,
        facing: unit.side === 'a' ? 'right' : 'left',
        fallProgress: Math.min(1, (12 - unit.deathTimer) / 5),
        alpha: 0.95,
        zoom: window.BATTLE_SPRITE_ZOOM || 2,
        shadows: true,
        variant: { tier: v.tier, look: v.look, frame },
      });
    }
    ctx.restore();
  }

  // The fallen left on the ground for good (the scene's scar layer), lying as the fall last drew them
  // (_drawCasualty): a horse and rider as they lie, a man on his side about his feet. False with no
  // picture to lay — the scene's corpse then (stampCorpse).
  function stampFallen(s, unit) {
    const US = window.UnitSprites, sc = window.II && II.scene && II.scene.scarContext && II.scene.scarContext();
    if (!US || !sc || !unit._sprClass) return false;
    const cav = _onHooves(unit._sprClass);
    const fid = unit.visualSpriteKey || (unit.side === 'a' ? s.atkArtFid : s.defArtFid);
    const scale = US.artScale(window.BATTLE_SPRITE_ZOOM || 2);
    const pose = Math.floor(_seedOf(unit) * 4) & 3, frame = US.DEATH_FRAMES[pose & 1];
    const set = _frameSet(s, US, unit, fid);
    const fallen = (set && set.dead[frame]) || _fallbackEntry(US, unit, fid, frame, true, s.renderScale, scale);
    if (!fallen) return false;
    const side = unit.side === 'a' ? 1 : -1, fall = (pose & 2) ? -1 : 1, x = Math.round(unit.x + (unit.deathImpulse || 0)), y = unit.y + (unit._impY || 0);
    if (II.scene.scarMark) II.scene.scarMark(x - 44, y - 44, x + 44, y + _FEET + 12);   // the man as he lies, and the river through him
    sc.save();
    sc.globalAlpha = 0.95;
    sc.imageSmoothingEnabled = false;
    if (cav) {
      sc.translate(x, Math.round(y));
      sc.scale(side * fall * scale, scale);
      sc.translate(-_cellOf(US, unit._sprClass).w / 2, -_anchorOf(US, unit._sprClass));
    } else {
      sc.translate(x, Math.round(y + (US.FOOT_INF - US.ANCHOR_INF) * scale));
      sc.rotate(side * fall * (Math.PI / 2));
      sc.scale(side * scale, scale);
      sc.translate(-_cellOf(US, unit._sprClass).w / 2, -US.FOOT_INF);
    }
    sc.drawImage(fallen.image, fallen.sx, fallen.sy, fallen.sw, fallen.sh, fallen.dx, fallen.dy, fallen.dw, fallen.dh);
    sc.restore();
    // In the river he lies half under: the water through him in whole pixels, running round him.
    if (s.water && s.water(x, y + _FEET) > 0) {
      const fr = Math.round(y + _FEET);
      sc.save();
      sc.globalCompositeOperation = 'destination-out';
      sc.fillStyle = '#000';
      for (let j = -3; j <= 4; j++) for (let i = -15; i <= 15; i++) if (j > 0 || (i + j) % 2 === 0) sc.fillRect(x + i, fr + j, 1, 1);
      sc.restore();
      sc.fillStyle = 'rgba(236,246,246,0.55)';
      sc.fillRect(x - 9, fr + 1, 6, 1);
      sc.fillRect(x + 2, fr, 8, 1);
    }
    // the arrows still in him, standing from where he lies
    if (unit._stuck && II.scene.stampArrow) unit._stuck.forEach(k => {
      if (k.until > (window._battleFrame || 0)) II.scene.stampArrow(x + (Math.random() - 0.5) * 12, y + _FEET + (Math.random() - 0.5) * 5, -side, 0);
    });
    return true;
  }

  // ── Per-battle sprite atlas ─────────────────────────────────────────────────
  // One sheet holding every frame of every appearance the armies field, live and
  // fallen, rastered at the device scale; rebuilt when a refit changes that scale.
  // Budget: (FRAMES[class] + DEATH_FRAMES) entries per appearance, each with a
  // silhouette — check atlasStats() against the floor device.
  let _lastAtlasStats = null;
  const _NEAREST = (window.II && II.spriteViews && II.spriteViews.NEAREST) || {};
  // The frame a man of cls borrows from the front or behind (today's nearest pose), or null if it has its own picture
  // (unit sprites v2: the foot's fight frames, unit-sprites-views.js nearest).
  const _near = (f, cls) => { const V = window.II && II.spriteViews; return V && V.nearest ? V.nearest(f, cls) : _NEAREST[f] || null; };
  // An appearance ({ key, fid, cls, tier, look, phalanx }) with the frames it needs in s, and the pictures they are.
  function _framesOf(US, s, g) {
    // (Battle V3: a missile man's frames are his own kind's, a shield-bearer's include his cover, §21i)
    g.frames = s.views && US.framesV3 ? US.framesV3(g.cls, g.fid, g.look) : US.FRAMES[g.cls];
    // (the men's art: the spear's second rank and the Phalanx's pikemen also in the spear's bodies, their weapon drawn
    // per man; and seen from the front or behind, its new frames the nearest pose the views have — none rastered)
    g.pframes = s.views && US.framesV3Phalanx ? US.FRAMES[g.cls].concat(US.framesV3Phalanx(g.cls, g.fid, g.look)) : US.FRAMES[g.cls];
    g.vframes = g.frames.filter(f => !_near(f, g.cls));
    // (a rider with a spear or lance: from the front and behind without it, drawn per man — battle-v3-held-pikes.md)
    g.lance = g.cls === 'cav' && !!(US.heldArm && US.heldArm(US.mergeFaction(g.fid), 'cav', { look: g.look }));
    return g;
  }
  // The views an appearance is drawn from beside its side: front and back, and in a 3D battle those between (s.ways).
  const _TWO = ['front', 'back'];
  function _viewRequests(g, rasterScale, view) {
    const out = [], ask = o => g.vframes.forEach(frame => out.push({ fid: g.fid, unitKey: g.cls, rasterScale, fallen: false, variant: Object.assign({ tier: g.tier, look: g.look }, o, { frame, view }) }));
    ask({});
    if (g.phalanx || g.lance) ask({ phalanx: true });
    return out;
  }
  // An appearance's pictures from one view into its frame table: set[view], and set['p' + view] without his pike or lance.
  function _setView(set, g, atlas, rasterScale, view) {
    const fill = (k, o) => { const T = {}; g.vframes.forEach(frame => { T[frame] = atlas.get(g.fid, g.cls, rasterScale, false, Object.assign({ tier: g.tier, look: g.look }, o, { frame, view })); }); g.frames.forEach(frame => { const n = _near(frame, g.cls); if (n) T[frame] = T[n] || null; }); set[k] = T; };
    fill(view, {});
    if (g.phalanx || g.lance) fill('p' + view, { phalanx: true });
  }
  // An appearance's pictures from the side going left: set.left, and set.pleft without his spear or pike.
  function _setLeft(set, g, atlas, rasterScale) {
    const fill = (frames, o) => { const T = {}; frames.forEach(frame => { T[frame] = atlas.get(g.fid, g.cls, rasterScale, false, Object.assign({ tier: g.tier, look: g.look, left: true }, o, { frame })); }); return T; };
    set.left = fill(g.frames, {});
    if (g.phalanx) set.pleft = fill(g.pframes, { phalanx: true });
  }
  function _requestsOf(US, s, g, rasterScale) {
    const out = [], ask = (frame, o, fallen) => out.push({ fid: g.fid, unitKey: g.cls, rasterScale, fallen: !!fallen, variant: Object.assign({ tier: g.tier, look: g.look }, o, { frame }) });
    g.frames.forEach(frame => ask(frame));
    US.DEATH_FRAMES.forEach(frame => ask(frame, null, true));
    if (g.phalanx) g.pframes.forEach(frame => ask(frame, { phalanx: true }));
    // (Battle V3, s.views: every frame from the front and from behind too)
    if (s.views) _TWO.forEach(view => out.push(..._viewRequests(g, rasterScale, view)));
    return out;
  }
  const _FOOT_SPEAR = { heavy: 1, light: 1, triarius: 1 };
  const _atlasScale = (US, s) => _rasterScale(US.artScale(window.BATTLE_SPRITE_ZOOM || 2), s.renderScale);
  /** The men's pictures drawn before the battle, one a step (battle-rts-view.js menAhead, while the rite plays): figs, the
   *  appearances to come ([{ fid, cls, tier, look, spear }]), s what their sheet will be made for. The sheet takes those that
   *  are ready and draws what is missing. */
  function* atlasAhead(s, figs) {
    const US = window.UnitSprites, seen = new Set();
    if (!US || !US.rasterAhead || s.shelf) return;           // (3D: painted as they are needed, unit-sprites-shelf.js)
    const phalanx = (s.v3Formations || []).includes('phalanx'), G = [];
    for (const q of figs) {
      const g = { key: q.fid + '|' + q.cls + '|' + q.tier + '|' + (q.look || ''), fid: q.fid, cls: q.cls, tier: q.tier || 1, look: q.look || null,
        phalanx: (phalanx && q.cls === 'heavy') || (!!q.spear && !!_FOOT_SPEAR[q.cls]) };
      if (seen.has(g.key) || !US.FRAMES[g.cls]) continue;
      seen.add(g.key);
      G.push(_framesOf(US, s, g));
    }
    for (const g of G) for (const r of _requestsOf(US, s, g, _atlasScale(US, s))) if (US.rasterAhead(r)) yield;
  }
  function _buildAtlas(s) {
    const US = window.UnitSprites;
    s.atlasRs = s.renderScale;
    s.atlasGen = (s.atlasGen || 0) + 1;
    s.frameSets = new Map();
    if (!US || !US.buildBattleAtlas) { s.atlas = null; return; }
    const rasterScale = _atlasScale(US, s);
    const groups = [], requests = [];
    // A side that may form the phalanx: its heavy foot also gets every live frame without
    // its own spear (`set.phalanx`; the sarissa is drawn per rank).
    const phalanx = (s.atkFormations || []).includes('phalanx') || s.defFormation === 'phalanx' || (s.v3Formations || []).includes('phalanx');
    const simLists = [s.attackerInfantry, s.defenderInfantry, s.attackerCavalry,
      s.defenderCavalry, s.attackerArchers, s.defenderArchers];
    _assignGroups(simLists);
    const lists = simLists.concat([_generalFigures(s)]);
    for (let l = 0; l < lists.length; l++) {
      for (let i = 0; i < lists[l].length; i++) {
        const unit = lists[l][i];
        const fid = unit.visualSpriteKey || (unit.side === 'a' ? s.atkArtFid : s.defArtFid);
        // Only the appearances actually on the field get frames.
        const v = _figureVariant(US, unit);
        const key = _appearanceKey(fid, unit);
        if (s.frameSets.has(key)) continue;
        // (and, Battle V3, a spearman's: his spear levelled from the rank behind, _drawSpear)
        const g = _framesOf(US, s, { key, fid, cls: unit._sprClass, tier: v.tier, look: v.look,
          phalanx: (phalanx && unit._sprClass === 'heavy') || (!!unit._spear && !!_FOOT_SPEAR[unit._sprClass]) });
        s.frameSets.set(key, null);
        groups.push(g);
        if (!s.shelf) requests.push(..._requestsOf(US, s, g, rasterScale));
      }
    }
    // (a 3D battle's: a shelf, each picture painted as a man first needs it — larger for many kinds of men)
    if (s.shelf && s.atlas) s.atlas.close();
    s.atlas = s.shelf ? II.spriteShelf.create({ w: 2048, h: groups.length > 24 ? 3072 : 2048, light: s.light }) : US.buildBattleAtlas(requests, s.light);
    _lastAtlasStats = s.atlas.stats;
    groups.forEach(g => {
      const set = { live: {}, dead: {}, g, rasterScale };
      g.frames.forEach(frame => {
        set.live[frame] = s.atlas.get(g.fid, g.cls, rasterScale, false, { tier: g.tier, look: g.look, frame });
      });
      US.DEATH_FRAMES.forEach(frame => {
        set.dead[frame] = s.atlas.get(g.fid, g.cls, rasterScale, true, { tier: g.tier, look: g.look, frame });
      });
      // (from the front and behind — and without it too, his pike, spear or lance drawn per man: battle-v3-held-pikes.md)
      if (s.views) _TWO.forEach(view => _setView(set, g, s.atlas, rasterScale, view));
      // (what a man falls back on, and the fallen, always there)
      if (s.shelf) [set.live.stand, set.live.mf_fall].concat(_TWO.map(v => set[v] && set[v].stand), Object.values(set.dead)).forEach(e => s.atlas.pin(e));
      if (g.phalanx) {
        set.phalanx = {};
        g.pframes.forEach(frame => {
          set.phalanx[frame] = s.atlas.get(g.fid, g.cls, rasterScale, false, { tier: g.tier, look: g.look, phalanx: true, frame });
        });
      }
      s.frameSets.set(g.key, set);
    });
  }

  // A man who breaks throws down his gear where he turned, and a bearer's standard falls (the scene's
  // scar layer). Foot only: a rider keeps his. A little dust as the block turns.
  function _throwDown(US, unit, fid, bearer) {
    const pal = (unit._sprFac || US.mergeFaction(fid)).pal, foot = !_onHooves(unit._sprClass);
    if (II.scene.stampGear) II.scene.stampGear(unit.x, unit.y + _FEET, {
      shield: foot && unit.type !== 'arc' && Math.random() < 0.62 ? pal.shield : null,
      accent: pal.accent, weapon: foot && Math.random() < 0.5, standard: bearer ? pal.shield : null,
    });
    if (Math.random() < 0.3 && II.battle && II.battle.vfx) II.battle.vfx.emit('dust', unit.x, unit.y, 2);
  }

  // One of the field's tall pieces (II.scene.standingFor), with the ground it's turning to over it.
  function _drawStanding(ctx, st, i) {
    const q = st.list[i];
    // (Battle V3's 2D field: a tree before men drawn see-through, q.a — battle-rts-view.js _standingIn)
    if (q.a > 0 && q.a < 1) { const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * q.a; ctx.drawImage(st.sheet, q.sx, q.sy, q.w, q.h, q.x, q.top, q.w, q.h); ctx.globalAlpha = a0; }
    else ctx.drawImage(st.sheet, q.sx, q.sy, q.w, q.h, q.x, q.top, q.w, q.h);
    if (st.fade && st.fadeK > 0) {
      const p = st.fade.list[i], a0 = ctx.globalAlpha;
      ctx.globalAlpha = a0 * st.fadeK;
      ctx.drawImage(st.fade.sheet, p.sx, p.sy, p.w, p.h, p.x, p.top, p.w, p.h);
      ctx.globalAlpha = a0;
    }
  }

  // Reused every frame so the Y-sorted draw order allocates nothing.
  const _unitsDrawOrder = [];
  // (Battle V3's Phalanx: in a file the ranks behind are drawn first, each man under the man before him — his pike
  // passes behind that man and its point shows past the front; a rank's key less than half the Phalanx's file apart)
  // (and, since the men's art pass, every Battle V3 block's: the men behind and their raised weapons under the men ahead)
  const _drawKey = m => (m._form != null && m._fRank ? m.y - m._fRank * 1.5 : m.y);
  // (sorted as `(a, b) => _drawKey(a) - _drawKey(b)` would, stably — the men by their place in the list on a tie —, but
  // by each man's key worked out once, and from last frame's order: the men hardly move between two frames, so a pass
  // of insertion that starts from it has little to do. Each man's place this frame, _dPos, and whether he is drawn this
  // frame, _dStamp (−it once placed). An order that has changed too much is sorted whole — docs/features/battle-performance.md)
  let _dKeys = new Float64Array(1024), _dIdx = new Uint32Array(1024), _dPrev = [], _dNext = [], _dStampN = 0;
  const _byKey = (a, b) => _dKeys[a] - _dKeys[b] || a - b;
  function _sortDrawOrder(list) {
    const n = list.length, stamp = ++_dStampN;
    if (_dKeys.length < n) { _dKeys = new Float64Array(n * 2); _dIdx = new Uint32Array(n * 2); }
    const K = _dKeys, ix = _dIdx;
    for (let i = 0; i < n; i++) { const m = list[i]; K[i] = _drawKey(m); m._dPos = i; m._dStamp = stamp; }
    let k = 0;
    for (let j = 0; j < _dPrev.length; j++) { const m = _dPrev[j]; if (m._dStamp === stamp) { ix[k++] = m._dPos; m._dStamp = -stamp; } }
    for (let i = 0; i < n; i++) if (list[i]._dStamp === stamp) ix[k++] = i;
    let moves = 0;
    const most = 16 * n + 64;
    for (let i = 1; i < n && moves <= most; i++) {
      const v = ix[i], kv = K[v];
      let j = i - 1;
      while (j >= 0 && (kv - K[ix[j]] || v - ix[j]) < 0) { ix[j + 1] = ix[j]; j--; moves++; }
      ix[j + 1] = v;
    }
    if (moves > most) { for (let i = 0; i < n; i++) ix[i] = i; ix.subarray(0, n).sort(_byKey); }
    _dNext.length = n;
    for (let i = 0; i < n; i++) _dNext[i] = list[ix[i]];
    for (let i = 0; i < n; i++) list[i] = _dNext[i];
    const t = _dPrev; _dPrev = _dNext; _dNext = t; _dNext.length = 0;
  }
  function _collectDrawOrder(list) {
    for (let i = 0; i < list.length; i++) {
      const u = list[i];
      if (u.alive || u.deathTimer > 0) _unitsDrawOrder.push(u);
    }
  }

  function _drawUnits(ctx, s) {
    const US = window.UnitSprites;
    if (!US) return;
    const battlePhase = s.phase;

    // Oscillators run on a FRACTIONAL tick — otherwise the frames and the victory
    // bounce would step at the sim rate while the bodies glide.
    const _visTick = s.frameTick + s.renderAlpha;
    // The sarissas' clock (_drawSarissa): the sim tick, but never turned back — the
    // charge resets frameTick to 0, which left a phalanx lowered before the charge
    // waiting with its pikes upright until the new count caught up. Still pauses.
    s._pkT = (s._pkT || 0) + Math.max(0, _visTick - (s._pkLast != null ? s._pkLast : _visTick));
    s._pkLast = _visTick;
    // When the phalanx is taken up, every sarissa starts upright.
    if (s.formation === 'phalanx' && s._pkForm !== 'phalanx') s._pkSince = s._pkT;
    s._pkForm = s.formation;

    const generals = _generalFigures(s);
    _updateGenerals(s, generals, _visTick);

    // Who carries each army unit's standard this frame.
    const stamp = s._bearerStamp = (s._bearerStamp || 0) + 1;
    _markBearers(s.attackerInfantry, stamp);
    _markBearers(s.defenderInfantry, stamp);
    _markBearers(s.attackerCavalry, stamp);
    _markBearers(s.defenderCavalry, stamp);
    _markBearers(s.attackerArchers, stamp);
    _markBearers(s.defenderArchers, stamp);

    // Same order as allUnits() (+ the command groups), filtered and Y-sorted into
    // the reused array.
    _unitsDrawOrder.length = 0;
    _collectDrawOrder(s.attackerInfantry);
    _collectDrawOrder(s.defenderInfantry);
    _collectDrawOrder(s.attackerCavalry);
    _collectDrawOrder(s.defenderCavalry);
    _collectDrawOrder(s.attackerArchers);
    _collectDrawOrder(s.defenderArchers);
    _collectDrawOrder(generals);
    _sortDrawOrder(_unitsDrawOrder);

    // Nearest-neighbour sampling keeps the art crisp at a fractional device scale
    // (a no-op at an integer one, where every blit is 1:1 on the device grid).
    // (Battle V3 zoomed out below a device px an art px asks for smoothing: s.smoothFigures.)
    const _smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = !!s.smoothFigures;
    const _bt = ctx.getTransform();
    _baseT[0] = _bt.a; _baseT[1] = _bt.b; _baseT[2] = _bt.c; _baseT[3] = _bt.d; _baseT[4] = _bt.e; _baseT[5] = _bt.f;
    // A landing (Phase 6): the attacker's men aboard are gone; a router running back
    // into the sea wades — cut off at the waist, a ring of foam — and is gone within a
    // few steps (the sim path is unchanged). A beaten landing's men still ashore are
    // counted for the transports' push-off.
    // (engine v2's own, on its 2D shore — s.sceneOptions. Battle V3 in 3D draws its men through this painter too and has
    // its own shore, battle-rts-terrain.js G.sea: with no scene options here a routed landing block asked the 2D shore for
    // its waterline and threw every frame, the battle frozen: the user, 2026-11-29.)
    const landing = !!window._battleNavalInvasion && !!s.sceneOptions && II.scene && II.scene.shoreWaterline;
    let ashore = 0;
    const wfx = s.weatherFx;   // the weather's depth bands, in the men's Y order (weather-fx.js)
    // what the ground throws up, likewise (battle-vfx.js) — none for Battle V3 in 3D, whose pictures are kept per man
    const _vfx = s.pics ? null : II.battle && II.battle.vfx;
    if (_vfx) _vfx.kicks(s.horizonY, s.height);
    // The field's trees and rocks: painted into the ground, and drawn again here by their foot's row, so
    // whoever stands behind one passes behind it (and what lies on the ground behind it is hidden).
    // (Battle V3 brings its own field's: s.standing.)
    const _st = s.standing !== undefined ? s.standing
      : II.scene && II.scene.standingFor && s.sceneOptions ? II.scene.standingFor(ctx, s.sceneOptions) : null;
    let _stI = 0;
    // (Battle V3's 2D field: a man of a block going out of your side's sight or coming into it drawn faded, unit._alpha —
    // battle-rts-dress.js visible; the canvas left as it was found)
    const _baseA = ctx.globalAlpha != null ? ctx.globalAlpha : 1;
    let _curA = 1;
    _unitsDrawOrder.forEach(unit => {
      if (_curA !== 1) { ctx.globalAlpha = _baseA; _curA = 1; }
      if (landing && unit.side === window._battleLandingSide) {
        if (unit._aboard) return;
        if (unit.alive && !unit._sprGeneral) ashore++;
      }
      if (wfx) wfx.upTo(ctx, unit.y + _FEET);   // weighed at his feet, not his head
      if (_vfx) _vfx.kicksUpTo(ctx, unit.y + _FEET, s.renderAlpha, s.renderScale);
      if (_st) while (_stI < _st.list.length && _st.list[_stI].y <= unit.y + _FEET) _drawStanding(ctx, _st, _stI++);
      // Mercenaries carry their own faction identity; everyone else wears their side's.
      const fid = unit.visualSpriteKey || (unit.side === 'a' ? s.atkArtFid : s.defArtFid);
      _figureVariant(US, unit);
      const _fa = unit._alpha > 0 && unit._alpha < 1 ? unit._alpha : 1;
      if (_fa !== _curA) { ctx.globalAlpha = _baseA * _fa; _curA = _fa; }
      if (!unit.alive) {
        if (unit.deathTimer > 0) _drawCasualty(ctx, s, US, unit, fid);
        return;
      }
      // The first moment he runs he throws down what he carried (his run frames are without it).
      if (unit.routed && !unit._threw && !unit._sprGeneral) {
        unit._threw = true;
        _throwDown(US, unit, fid, unit._sprBearer === stamp - 1);
      }
      // A struck man recoils, 2 px then 1 px away from the enemy, while his hitTimer
      // runs (8 sim steps) — with the hit pose (_pickFrame) and the sparks and blood on
      // the contact line, in place of the white flash that turned a big melee into
      // flicker (user, 2026-10-25). Draw-only.
      const recoil = unit.hitTimer > 0 && !unit._hitWait && !unit.routed
        ? (unit.side === 'a' ? -1 : 1) * (unit.hitTimer > 2 ? 2 : 1) : 0;
      // Routers turn first — they face their flight direction (away from the enemy). A Battle V3 man looks
      // his unit's way (battle-rts-dress.js _facing).
      const facing    = unit._facing || (unit.routed
        ? (unit.side === 'a' ? 'left' : 'right')
        : (unit.side === 'a' ? 'right' : 'left'));
      // (a Battle V3 man stands in his own unit's formation, `_form` — the side's in engine v2)
      const form      = unit._form || (unit.side === 'a' ? s.formation : (s.defFormation || 'standard'));
      if (unit._form != null) { if (unit._form === 'phalanx' && unit._pkForm !== 'phalanx') unit._pkRestart = s._pkT; unit._pkForm = unit._form; }

      // ── Render interpolation ────────────────────────────────────────────
      // Blend between the previous and current sim positions so a 40 Hz sim
      // renders smoothly at 120 Hz+. DRAW-ONLY: unit.x/​y are never touched, so
      // targeting, contact tests and outcomes are unaffected. Hard snaps set noLerp
      // and are drawn exactly where they landed.
      const _lerpT = unit.noLerp ? 1 : s.renderAlpha;
      const _drawX = (unit.px != null) ? unit.px + (unit.x - unit.px) * _lerpT : unit.x;
      const _drawY = (unit.py != null) ? unit.py + (unit.y - unit.py) * _lerpT : unit.y;

      // The winners bounce once the battle is over; a side that has just rallied
      // cheers for a second (s.cheer[side]: the sim tick it ends).
      const _cheer = s.cheer && s.cheer[unit.side] > _visTick && !unit.routed;
      const _bounceY = ((battlePhase === 'over' && s.attackerWon && unit.side === 'a') || _cheer)
        ? Math.sin(_visTick * 0.18 + (unit.id || 0) * 0.9) * 5
        : 0;

      const frame = _pickFrame(s, unit, _visTick, _seedOf(unit));
      const standard = unit._sprGeneral === 'general' ? (unit.routed ? null : 'command')
        : (unit._sprBearer === stamp && !unit._noStd ? 'unit' : null);   // (Battle V3's general's guard: his banner instead)
      // Organic jitter (slice 8) for the sim's figures; the command group is placed.
      const jx = unit._sprGeneral ? 0 : unit._sprJx, jy = unit._sprGeneral ? 0 : unit._sprJy;
      const wade = (landing && unit.side === window._battleLandingSide && unit.routed)
        ? (II.scene.shoreWaterline(s.sceneOptions, _drawY) - _drawX) * (unit.side === 'a' ? 1 : -1) : -1;
      if (wade > 36) return;
      if (wade > 0) {
        const fy = _drawY + jy, sink = Math.min(7, 2 + wade * 0.2);
        ctx.save();
        ctx.globalAlpha = 1 - wade / 36;
        ctx.beginPath(); ctx.rect(_drawX + jx - 40, fy - 80, 80, 80 - sink); ctx.clip();
        _drawUnitSprite(ctx, s, US, unit, _drawX + jx + recoil, fy, fid, facing, form, frame, standard);
        ctx.restore();
        ctx.fillStyle = 'rgba(236,246,246,' + (0.7 * (1 - wade / 36)).toFixed(2) + ')';
        ctx.fillRect(Math.round(_drawX + jx - 5), Math.round(fy - sink), 10, 1);
        return;
      }
      // (Driven back by a charge or the lines meeting: battle-vfx.js vfxShove, draw-only.)
      const _X = _drawX + jx + recoil + (unit._ox || 0), _Y = _drawY + jy + _bounceY + (unit._oy || 0);
      // (In a ford: his feet under the water, foam round him.)
      const _sink = s.water ? _sinkOf(s.water(_X, _Y + _FEET), unit._sprClass) : 0;
      _drawUnitSprite(ctx, s, US, unit, _X, _Y, fid, facing, form, frame, standard, _sink);
      if (_sink) _drawFoam(ctx, _X, _Y + _footOff(unit._sprClass) - _sink, unit._sprClass, _visTick, unit._sprSeed || 0);
      if (unit._stuck) _drawStuck(ctx, s, unit, _X, _Y, facing);
      if (wfx) wfx.hit(ctx, unit.id || 0, _X, _Y - 1, 6, 1);   // rain on his helmet
    });
    if (_curA !== 1) ctx.globalAlpha = _baseA;
    if (_vfx) _vfx.kicksUpTo(ctx, Infinity, s.renderAlpha, s.renderScale);
    if (_st) while (_stI < _st.list.length) _drawStanding(ctx, _st, _stI++);
    if (landing) _shoreAshore = (battlePhase === 'over' && _landingBeaten(s)) ? ashore : -1;
    ctx.imageSmoothingEnabled = _smoothing;
  }

  // ── Centre-screen callouts (large fading text) ──────────────────────────────
  function _drawCallouts(ctx, s) {
    s.callouts.forEach(co => {
      const t = co.age / co.lifetime;
      // Ease: fade in 0-0.2, hold 0.2-0.7, fade out 0.7-1
      let a = 1;
      if (t < 0.2) a = t / 0.2;
      else if (t > 0.7) a = (1 - t) / 0.3;
      ctx.save();
      ctx.globalAlpha = a;
      // Shadow behind text
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      const u = s.uiScale || 1;   // zoomed-out field: keep the text its screen size
      ctx.font = 'bold ' + Math.round(44 * u) + 'px ' + _fontSerif();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(co.text, s.width / 2 + 2 * u, s.calloutY + 2 * u);
      // Main text
      ctx.fillStyle = co.color;
      ctx.fillText(co.text, s.width / 2, s.calloutY);
      ctx.restore();
    });
  }

  // Canvas text in the UI's serif (tokens.css --font-serif), read once.
  let _serif = null;
  function _fontSerif() {
    if (!_serif) _serif = getComputedStyle(document.documentElement).getPropertyValue('--font-serif').trim() || 'Georgia, serif';
    return _serif;
  }

  // ── Pause overlay ───────────────────────────────────────────────────────────
  function _drawPauseOverlay(ctx, s) {
    const battleW = s.width, battleH = s.height, u = s.uiScale || 1;
    ctx.save();
    ctx.fillStyle   = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, battleW, battleH);
    ctx.fillStyle   = '#f0d060';
    ctx.font        = 'bold ' + Math.round(28 * u) + 'px ' + _fontSerif();
    ctx.textAlign   = 'center';
    ctx.textBaseline= 'middle';
    ctx.shadowColor = '#f0c040'; ctx.shadowBlur = 18;
    ctx.fillText('PAUSED', battleW / 2, battleH / 2);
    ctx.font        = Math.round(13 * u) + 'px ' + _fontSerif();
    ctx.fillStyle   = 'rgba(200,170,80,0.7)';
    ctx.shadowBlur  = 0;
    ctx.fillText('Click Resume to continue the battle', battleW / 2, battleH / 2 + 36 * u);
    ctx.restore();
  }

  // ── The field (frame layers 1–6) — everything under the armies ─────────────
  function _drawField(ctx, s) {
    const battleW = s.width, battleH = s.height;
    // 1–2. The sky, the land and the scars, as one picture kept by the scene (drawGround), the
    // clouds over it; under the opening's camera, on a landing's animated shore, or while the
    // ground turns, laid one by one.
    const grounded = !s.camera && !window._battleNavalInvasion && II.scene && II.scene.drawGround
      && II.scene.drawGround(ctx, s.sceneOptions);
    if (grounded) {
      if (!s.noClouds && II.scene.drawClouds) II.scene.drawClouds(ctx);
    } else {
      // 1. Backdrop (decorative sky above the horizon; combat only on ground).
      _drawBackdrop(ctx, s);
      // The opening's camera looking left of the field (battle-march.js): the ground there is
      // the field's own, mirrored.
      if (s._mirror) _mirrored(ctx, () => {
        if (II.scene.drawBackdrop) II.scene.drawBackdrop(ctx, s.sceneOptions);
        if (II.scene.drawClouds) II.scene.drawClouds(ctx);
      });

      // 2. Scar layer (Phase 2) — blood + trampled ground, over the backdrop.
      if (window.II && II.scene && typeof II.scene.drawScars === 'function') {
        II.scene.drawScars(ctx);
      }
    }

    // 3. Centre line.
    ctx.strokeStyle = 'rgba(255,200,60,0.12)'; ctx.lineWidth = 1; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(battleW / 2, s.horizonY + 2); ctx.lineTo(battleW / 2, battleH); ctx.stroke();
    ctx.setLineDash([]);
  }

  // ── The stage (Phase 3.5) ───────────────────────────────────────────────────
  // The field before the armies take it: painted once by startBattle before the
  // augury, so the wheel spins over the battlefield. No omen sky yet — the battle
  // sweeps it in when the augury lifts (atmosphereOpts.reveal).
  function drawStage(s) {
    const ctx = s.ctx, canvas = s.canvas;
    ctx.setTransform(canvas.width / s.width, 0, 0, canvas.height / s.height, 0, 0);
    ctx.clearRect(0, 0, s.width, s.height);
    if (s.storm) II.siegeBattle.drawStage(ctx, s);   // a storm's scene (siege-battle.js)
    else _drawField(ctx, s);
    if (!s.storm && window.II && II.scene && typeof II.scene.drawForeground === 'function') II.scene.drawForeground(ctx, s.sceneOptions);
    // the weather falling on it, while the wheel plays over it (battle.js: s.stageWeather)
    if (s.stageWeather && s.weatherFx) s.weatherFx.drawAll(ctx);
    if (window.II && II.scene && typeof II.scene.drawAtmosphere === 'function') {
      II.scene.drawAtmosphere(ctx, s.atmosphereOpts);
    }
  }

  // A drawn-up people's scene giving way to the field (battle-march.js): what is left of it
  // to the right of a front sweeping in from the left, behind a soft edge of stepped alpha
  // bands — as the omen's sky sweeps in (battle-scene.js _sweepGrade). sweep: 0…1.
  const _COVER_EDGE = 160, _COVER_STEPS = 6;
  function _sweepCover(ctx, img, sweep, battleW, battleH) {
    const r = sweep * sweep * (3 - 2 * sweep), full = r * (battleW + _COVER_EDGE) - _COVER_EDGE;
    const step = _COVER_EDGE / _COVER_STEPS, iw = img.width, ih = img.height, sm = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    for (let i = 0; i <= _COVER_STEPS; i++) {
      const x0 = Math.max(0, full + i * step), x1 = i < _COVER_STEPS ? Math.min(battleW, full + (i + 1) * step) : battleW;
      if (x1 <= x0) continue;
      ctx.globalAlpha = i < _COVER_STEPS ? (i + 0.5) / _COVER_STEPS : 1;
      ctx.drawImage(img, x0 / battleW * iw, 0, (x1 - x0) / battleW * iw, ih, x0, 0, x1 - x0, battleH);
    }
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = sm;
  }

  function _mirrored(ctx, paint) {
    ctx.save();
    ctx.scale(-1, 1);
    paint();
    ctx.restore();
  }

  // ── The frame ───────────────────────────────────────────────────────────────
  // Layer order (back to front).
  // A general's reach (engine v2): a faint gold ring about him on the ground, brighter while he
  // leads. r: { x, y, rx, ry, strong } in field px.
  function _drawReach(ctx, r) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.rx, r.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = r.strong ? 'rgba(232, 196, 96, 0.10)' : 'rgba(232, 196, 96, 0.05)';
    ctx.fill();
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = r.strong ? 'rgba(240, 206, 110, 0.85)' : 'rgba(240, 206, 110, 0.45)';
    ctx.stroke();
    ctx.restore();
  }

  // The layer a battle's men are drawn into (battle-rts-2d-quads.js: the graphics chip draws them, their haze, spears and standards
  // and what falls among them in one go), open, or null: none here, or its program not made yet — the canvas draws them itself.
  let _men = null;
  function _layer(ctx, s) {
    const K = window.II && II.rts && II.rts.quads2d;
    if (!K || K.on === false) return null;
    if (!_men || _men.s !== s || _men.ctx !== ctx) { release(); const Q = K.create(); _men = { s, ctx, Q, c: Q && K.context(Q, ctx) }; }
    return _men.c && _men.Q.ready() && _men.c.open() ? _men.c : null;
  }
  /** Let go of it (a battle left). */
  function release() { if (_men && _men.Q) _men.Q.drop(); _men = null; }

  function drawFrame(s) {
    const ctx = s.ctx, canvas = s.canvas;
    const battleW = s.width, battleH = s.height;
    const bx = canvas.width / battleW, by = canvas.height / battleH;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // The opening's camera (battle-march.js): { cx, cy, z } — the view's middle and zoom in
    // field px. Without it the field fills the canvas, as always.
    const cam = s.camera;
    s._mirror = false;
    if (cam) {
      const vw = battleW / cam.z, vh = battleH / cam.z;
      const x0 = cam.cx - vw / 2, y0 = Math.max(0, Math.min(battleH - vh, cam.cy - vh / 2));
      ctx.setTransform(bx * cam.z, 0, 0, by * cam.z, -x0 * bx * cam.z, -y0 * by * cam.z);
      s._mirror = x0 < 0;
    } else {
      ctx.setTransform(bx, 0, 0, by, 0, 0);
    }
    // Charge-impact shake (Phase 3): whole device pixels, world layers only — the
    // callouts and pause overlay stay put. Null when still or with reduced motion.
    const _shake = II.battle && II.battle.vfx ? II.battle.vfx.shakeOffset(s.renderScale) : null;
    if (_shake) ctx.translate(_shake.x, _shake.y);

    // 1–3. The field: backdrop, scars, centre line.
    _drawField(ctx, s);

    // 7. On the ground, under the units: the Rally's rings (battle-vfx.js), the arrows' shadows. (The
    //    formation overlay rectangles were dropped in slice 8: unit standards carry that cue.)
    const _vfx = II.battle && II.battle.vfx;
    // This frame's rain, snow, sand and banks, by depth (weather-fx.js), and where the rain lands — on
    // the ground before everything that stands on it.
    if (s.weatherFx) {
      s.weatherFx.frame(cam);
      s.weatherFx.drawImpacts(ctx, II.scene && II.scene.groundPuddles ? II.scene.groundPuddles() : null);
    }
    // Engine v2: the player's general's reach, a gold ring on the ground (battle-sim-general.js).
    if (s.genReach) _drawReach(ctx, s.genReach);
    const _arrowPaths = _layArrows(s.arrows, s.renderAlpha, s.renderScale);
    if (_vfx) _vfx.draw(ctx, s.renderAlpha, s.renderScale, 'ground');
    if (_arrowPaths) _drawArrowShadows(ctx, _arrowPaths);

    // 8. Units + casualties (+ command groups), Y-sorted.
    if (s.atlasRs !== s.renderScale) _buildAtlas(s);
    const men = _layer(ctx, s);
    if (men) { _drawUnits(men, s); men.close(); } else _drawUnits(ctx, s);

    // 9. In the air, over the units: sparks, blood, bursts, the charge's flash; arrows and pila in flight.
    if (_vfx) _vfx.draw(ctx, s.renderAlpha, s.renderScale, 'air');
    if (_arrowPaths) _drawArrowShafts(ctx, _arrowPaths);
    if (_vfx) _vfx.drawPila(ctx, s.renderAlpha, s.renderScale, _pxRun);
    // Phase 5: the thin foreground strip of grass and stones along the bottom edge.
    if (window.II && II.scene && typeof II.scene.drawForeground === 'function') {
      II.scene.drawForeground(ctx, s.sceneOptions);
      if (s._mirror) _mirrored(ctx, () => II.scene.drawForeground(ctx, s.sceneOptions));
    }
    // The weather's nearest bands and its near layer, between the camera and the field.
    if (s.weatherFx) s.weatherFx.finish(ctx);

    // 10. Foreground ambience + the sky grade (Phase 3; over field, under text).
    if (window.II && II.scene) {
      s.atmosphereOpts.frameTick = s.frameTick;
      s.atmosphereOpts.phase = s.phase;
      if (typeof II.scene.drawAmbient === 'function') II.scene.drawAmbient(ctx);
      if (typeof II.scene.drawAtmosphere === 'function') {
        // Under the camera, no heat shimmer: it copies the canvas's own device px.
        const ao = cam ? Object.assign({}, s.atmosphereOpts, { ambient: 'none' }) : s.atmosphereOpts;
        II.scene.drawAtmosphere(ctx, ao);
        if (s._mirror) _mirrored(ctx, () => II.scene.drawAtmosphere(ctx, ao));
      }
    }
    if (cam && cam.cover) _sweepCover(ctx, cam.cover, cam.sweep, battleW, battleH);

    // 11. Callouts, 12. pause overlay — on the screen, not under the camera.
    ctx.setTransform(bx, 0, 0, by, 0, 0);
    _drawCallouts(ctx, s);
    if (s.paused && !s.over) _drawPauseOverlay(ctx, s);
    // The camp's haze clearing off the road (battle-march.js).
    if (cam && cam.veil > 0) {
      ctx.globalAlpha = Math.min(1, cam.veil);
      ctx.fillStyle = cam.veilColor || 'rgb(200,160,128)';
      ctx.fillRect(0, 0, battleW, battleH);
      ctx.globalAlpha = 1;
    }
  }

  II.battleRender = Object.assign(II.battleRender || {}, {
    drawFrame,
    drawStage,
    release,
    stampFallen,
    // Battle V3 (battle-rts-view.js) draws its men with the same pass and sheet, under its own camera. (In 3D,
    // battle-rts-3d.js: into a context that keeps each picture, s.pics.man(unit, x, y, lying) telling it whose
    // pictures follow and where he stands.)
    drawUnits: _drawUnits,
    buildAtlas: _buildAtlas, atlasAhead,
    FEET: _FEET,                       // (a man's feet below his place: V3's rings under the chosen, battle-rts-command.js)
    // (Battle V3's arrows in flight, the same pictures: layArrows → paths; their shadows under the men, shafts over)
    layArrows: _layArrows,
    drawArrowShadows: _drawArrowShadows,
    drawArrowShafts: _drawArrowShafts,
    /** Size + build time of the current battle's sprite atlas (perf diagnostics). */
    atlasStats: () => _lastAtlasStats,
  });
})();

;
