// js/map-harbours.js
// ─────────────────────────────────────────────────────────────────────────────
// map-harbours.js — the harbours on the art grid (naval-v2.md §19). II.mapHarbours.
//
// A town with a Harbor has a small port of its own on its region's coast, drawn as the towns are (map-towns.js): at the
// map's size, in the owner's way of building and colours, smaller than the town. Its look follows the Harbor's level —
// I a warehouse on a quay, a basin, a tower with a light at the mole's head; II towers on both moles and the owner's
// banner; III a wider basin, a long warehouse, the lighthouse — and it faces the sea the way its coast does: S (the land
// behind it), N (the basin behind the shore, the warehouse in front), E (the warehouse to the west, the basin between two
// moles) or W (E mirrored, every building kept lit from the west). Ships laid up there show as small boats in its basin
// (one, two at III), a hammer at a boat's bow while they mend (a ship short of hull or marines); an admiral waiting
// there stands on the land beside it (map-hosts.js, by boxOf).
//
// Sited once per town and level for the window's layout (again when the window's size changes, as the name chips do):
// where it fits nearest the town — nothing of it on another's land, a town, a harbour sited before it or a name chip
// (two px of ground between), at least 80 % of its buildings on the region's land, 45 % of its basin on the sea, 70 % of
// the water at its open side open sea, the region's land between it and the walls when it stands off (a way winding
// far round counts against a place; no road is drawn for now); S first, E and W a little dearer, N dearer still; the
// biggest level that fits, up to the town's own. Where none fits, the same on the owner's land beside the region; then looser (one px of ground to
// the chips, 60 % of its buildings on land, 35 % of its basin on the sea, half its open side open sea); and last, on any
// land — for a town whose region is a strip of coast under its own name. Every town is sited stage by stage with the
// rest, so a looser fit never takes a coast another town fits by the stricter rules. A coast crowded with names and
// harbours can still leave a town none: it is its own port all the same, and its admiral stands beside it.
// The basin is drawn from the sea's own colours there, a little toward a calm tint the further in from its mouth.
// map-towns.js bakes it with the towns (bake); the living map (map-fx-idle.js) rides its boats on the swell, flickers the
// light, stirs the banner and swings the hammer. Mock-up: docs/mockups/naval-v2/mockups/harbour.html.
// Loads after map-towns.js and map-hosts.js; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, INK = [38, 24, 14];
  // ── the art: rows of chars ('.' empty; w W the basin's water; r R d the roof, a b c the walls, k K doors and
  // openings (the town's palette); T F G dressed stone (lit top, face, joint); f the light; p the banner's pole, n N its
  // cloth (the owner's colour); x the crane). Facing W is E mirrored.
  const ART = {
    I: {
      S: [
        '.............f..',
        '............TTT.',
        '..rrd.......TFG.',
        '.rrrRd......TFG.',
        'rrrrRRd.....TFG.',
        'abkbbkc.....TFG.',
        'TTTTTTTTTTTTTFGT',
        'FFGFFGFFGFFGTFGT',
        'wwwwwwwwwwwwTFGT',
        'wWwwwwwwwwWwTFGT',
        'wwwwwwwwwwwwTFGT',
        'wwwwwwwwwwwwTFGT',
        'wwwWwwwwwwwwTFGT',
        'wwwwwwwwwwwwTTTT',
        'wwwwwwwwwwwwFGFG',
      ],
      N: [
        '............f....',
        '...........TTT...',
        '...........TFG...',
        'wwwwwwwwwwwTFG...',
        'wWwwwwwwwwwTFG...',
        'wwwwwwwwwwwTTTT..',
        'wwwwwwwwwwwwTFG..',
        'wwwwwWwwwwwwTFG..',
        'wwwwwwwwwwwwTFG..',
        'wwwwwwwwwwwwTFG..',
        'TTTTTTTTTTTTTTTT.',
        'FFGFFGFFGFFGFFGF.',
        '..rrd.....x......',
        '.rrrRd....x......',
        'rrrrRRd...x......',
        'abkbbkc...x......',
      ],
      E: [
        '.....................',
        '.....................',
        '.......Twwwwwwwwwwwfw',
        '.......TwWwwwwwwwwTTT',
        '.......TwwwwWwwwwwTFG',
        '..rrd..TwwwwwwwWwwTFG',
        '.rrrRd.TwwwwwwwwwwTFG',
        'rrrrRRdTWwwwwwwwwwTFG',
        'abkbbkcTwwwWwwwwwwTFG',
        'TTTTTTTTwwwwwwWwwwTFG',
        'FFGFFGFTTTTTTTTTTTTFG',
        '.......FFGFFGFFGFFGFF',
        '.....................',
      ],
    },
    II: {
      S: [
        '.f................f.',
        'TTT..............TTT',
        'TFG...rrd........TFG',
        'TFG..rrrRd...p...TFG',
        'TFG.rrrrRRd..nn..TFG',
        'TFG.abkbbkc..p...TFG',
        'TFGTTTTTTTTTTTTTTTFG',
        'TFGFFGFFGFFGFFGFFTFG',
        'TFGwwwwwwwwwwwwwwTFG',
        'TFGwWwwwwwwwwwwWwTFG',
        'TFGwwwwwwwwwwwwwwTFG',
        'TFGwwwwwwwwwwwwwwTFG',
        'TFGwwwwWwwwwwwwwwTFG',
        'TFGwwwwwwwwwwwwwwTFG',
        'TTTwwwwwwwwwwwwwwTTT',
        'FGFwwwwwwwwwwwwwwFGF',
      ],
      N: [
        '.f................f.',
        'TTT..............TTT',
        'TFG..............TFG',
        'TFGwwwwwwwwwwwwwwTFG',
        'TFGwWwwwwwwwwwwWwTFG',
        'TTTwwwwwwwwwwwwwwTTT',
        'TFGwwwwwwwwwwwwwwTFG',
        'TFGwwwwwwWwwwwwwwTFG',
        'TFGwwwwwwwwwwwwwwTFG',
        'TFGwwwwwwwwwwwwwwTFG',
        'TTTTTTTTTTTTTTTTTTTT',
        'FFGFFGFFGFFGFFGFFGFF',
        '.....rrd.....p......',
        '....rrrRd....nn.....',
        '...rrrrRRd...nN.....',
        '...abkbbkc...p......',
      ],
      E: [
        '.......................',
        '.....................f.',
        '....................TTT',
        '....................TFG',
        '....................TFG',
        '........TTTTTTTTTTTTTFG',
        'p.......FFGFFGFFGFFGFFG',
        'nn......Twwwwwwwwwwwwfw',
        'nN......TwwWwwwwwwwwTTT',
        'p.......TwwwwwWwwwwwTFG',
        'p.......TwwwwwwwwWwwTFG',
        '...rrd..TwwwwwwwwwwwTFG',
        '..rrrRd.TwWwwwwwwwwwTFG',
        '.rrrrRRdTwwwwWwwwwwwTFG',
        '.abkbbkcTwwwwwwwWwwwTFG',
        'TTTTTTTTTTTTTTTTTTTTTFG',
        'FFGFFGFFFFGFFGFFGFFGFFG',
        '.......................',
        '.......................',
      ],
    },
    III: {
      S: [
        '.....................f.',
        '....................TTT',
        '..p.................TFG',
        '..nn....rrrrrrRd....TFG',
        '..nN...rrrrrrrrRd...TFG',
        '..p...rrrrrrrrrRRd..TFG',
        '..p...aKbKbKbKbKbc..TFG',
        'TTTTTTTTTTTTTTTTTTTTTFG',
        'FGFFGFFGFFGFFGFFGFFTTFG',
        'TTwwwwwwwwwwwwwwwwwTTFG',
        'TFwwwwwwwwwwwwwwwwwwTFG',
        'TFwWwwwwwwwwwwwwwwWwTFG',
        'TFwwwwwwwwwwwwwwwwwwTFG',
        'TFwwwwwwwwwwwwwwwwwwTFG',
        'TFwwwwwwWwwwwwwwwwwwTFG',
        'TFwwwwwwwwwwwwwwwwwwTFG',
        'TFwwwwwwwwwwwwwwwwwwTTT',
        'TTTTTTTwwwwwwTTTTTTTFGF',
        'FGFFGFFwwwwwwFGFFGFFG..',
      ],
      N: [
        '..f...................',
        '.TTT..................',
        '.TFG..................',
        '.TFG..................',
        'TTFGTTTTwwwwwwTTTTTTTT',
        'TFFGFGFFwwwwwwFGFFGFFG',
        'TFwwwwwwwwwwwwwwwwwwFG',
        'TFwWwwwwwwwwwwwwwwWwFG',
        'TFwwwwwwwwwwwwwwwwwwFG',
        'TFwwwwwwwwwwwwwwwwwwFG',
        'TFwwwwwwWwwwwwwwwwwwFG',
        'TFwwwwwwwwwwwwwwwwwwFG',
        'TFwwwwwwwwwwwwwwwwwwFG',
        'TTTTTTTTTTTTTTTTTTTTTT',
        'FGFFGFFGFFGFFGFFGFFGFF',
        '..p...rrrrrrRd........',
        '..nn..rrrrrrrRd.......',
        '..nN.rrrrrrrrRRd......',
        '..p..aKbKbKbKbKc......',
      ],
      E: [
        '.........................',
        '.......................f.',
        '......................TTT',
        '......................TFG',
        '......................TFG',
        '......................TFG',
        '......................TFG',
        '..........TTTTTTTTTTTTTFG',
        '..........FFGFFGFFGFFGFFG',
        '..........TwwwWwwwwwwwwww',
        'p.........TwwwwwwWwwwwwww',
        'nn........TwwwwwwwwwWwwww',
        'nN........TwwwwwwwwwwwwWw',
        'p.........TwwWwwwwwwwwwww',
        'p.........TwwwwwWwwwwwwfw',
        '...rrrRd..TwwwwwwwwWwwTTT',
        '..rrrrrRd.TwwwwwwwwwwwTFG',
        '.rrrrrrRRdTwWwwwwwwwwwTFG',
        '.aKbKbKbKcTwwwwWwwwwwwTFG',
        'TTTTTTTTTTTwwwwwwwWwwwTFG',
        'FFGFFGFFGFTwwwwwwwwwwWTFG',
        '..........TWwwwwwwwwwwTFG',
        '..........TTTTTTTTTTTTTFG',
        '..........FFGFFGFFGFFGFFG',
        '.........................',
      ],
    },
  };
  // a moored boat: x mast, s S the furled sail, t the stern ornament, h H the hull (its family's timber), n the navy's
  // colour, e the ram
  const BOAT = ['...x.....', '.SsssS...', 't..x....h', 'hhhhhhhhh', '.HnHnHnHe', '..HHHHH..'];
  const BOAT_W = BOAT.map(r => [...r].reverse().join(''));
  const BUILT = 'rRdabckKpnNx', WET = 'wW';
  const FIRE = [[255, 214, 80], [240, 128, 32], [255, 240, 150]];
  const CALM = [74, 150, 190];
  // Carthage's and Egypt's sheds under timber and reed, not their towns' flat roofs
  const ROOF = { punic: ['#b07c4c', '#8a5a34', '#5e3a20'], egyptian: ['#d8b86c', '#b08c48', '#7a5c2c'] };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const shade = (c, k) => c.map(v => Math.max(0, Math.min(255, Math.round(v * k))));

  function rgbOf(raw) {
    const s = String(raw || '');
    let m = s.match(/rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/i);
    if (m) return [+m[1], +m[2], +m[3]];
    if ((m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i))) { const h = m[1].length === 3 ? m[1].replace(/./g, d => d + d) : m[1]; return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
    return [120, 90, 60];
  }
  const colourOf = owner => { const f = fac(owner); return rgbOf(f.dot || f.border); };
  const familyOf = owner => { const NC = window.NAVAL_CULTURES, f = FACTION_DATA[owner] || {}; return (NC && (NC.factions[owner] || (f.culture && NC.cultures[f.culture]) || NC.fallback)) || 'roman'; };
  // the colours of a harbour: its owner's town palette, stone, the banner, a boat's timber
  const _cols = new Map();
  function colsOf(owner, region) {
    const style = townStyleOf(owner, region), key = owner + '|' + style;
    if (_cols.has(key)) return _cols.get(key);
    const S = II.mapTowns.STYLES, p = (S && (S[style] || S.roman)).p, map = colourOf(owner);
    const F = (II.mapHosts.GALLEYS[familyOf(owner)] || II.mapHosts.GALLEYS.roman);
    const roof = ROOF[style] ? ROOF[style].map(hex) : [p.rl, p.rm, p.rd];
    const c = { r: roof[0], R: roof[1], d: roof[2], a: p.wl, b: p.wm, c: p.ws, k: hex('#3a2616'), K: hex('#2a1c10'),
      T: p.sl, F: p.sm, G: p.sd, w: CALM, W: CALM, f: FIRE[0], p: [84, 56, 30], n: map, N: shade(map, 0.72), x: [70, 46, 26],
      s: [244, 234, 208], S: [206, 194, 168], t: F.stern, h: F.hull, H: F.dark, e: [216, 168, 64] };
    _cols.set(key, c);
    return c;
  }

  // Rows of chars → [x, y, rgb, char] from (ox, oy) its top-left: every char its colour, then an ink ring where a solid
  // px meets an empty one or the basin's water.
  function rowsPx(rows, cols, ox, oy) {
    const out = [], h = rows.length, w = rows[0].length;
    const ch = (i, j) => (j >= 0 && i >= 0 && j < h && i < w ? rows[j][i] : '.');
    const solid = (i, j) => !'.wW'.includes(ch(i, j));
    for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
      const c = ch(i, j);
      if (!solid(i, j) && (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1))) out.push([ox + i, oy + j, INK, '']);
      else if (c !== '.') out.push([ox + i, oy + j, cols[c], c]);
    }
    return out;
  }

  // ── a level's art facing one way, its boats placed by rule ──
  const _faces = new Map();
  function faceArt(lv, face) {
    const key = lv + face;
    if (_faces.has(key)) return _faces.get(key);
    const src = ART[lv][face === 'W' ? 'E' : face];
    const rows = face !== 'W' ? src : src.map(r => [...r].reverse().join('').replace(/[rRdabckK]+/g, run => [...run].reverse().join('')).replace(/GFT(?=[^FG]|$)/g, 'TFG'));
    const A = { lv, face, rows, west: face === 'W' };
    A.boats = placeBoats(rows, lv === 'III' ? 2 : 1, face);
    A.foot = footprint(A);
    A.cells = [];
    rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') A.cells.push([i, j, c]); }));
    const rank = c => (BUILT.includes(c) ? 0 : WET.includes(c) ? 1 : 2);
    A.cells.sort((a, b) => rank(a[2]) - rank(b[2]));
    A.nBuilt = A.cells.filter(([, , c]) => BUILT.includes(c)).length;
    A.nWet = A.cells.filter(([, , c]) => WET.includes(c)).length;
    // the same, for the search: offsets and kinds (0 built, 1 basin, 2 stone) in typed arrays
    A.ci = Int16Array.from(A.cells, c => c[0]); A.cj = Int16Array.from(A.cells, c => c[1]); A.ck = Uint8Array.from(A.cells, c => rank(c[2]));
    A.fi = Int16Array.from(A.foot, f => f[0]); A.fj = Int16Array.from(A.foot, f => f[1]);
    // the open side: every empty px beside the basin's water, whichever way its mouth looks
    const chAt = (i, j) => (j >= 0 && i >= 0 && j < rows.length && i < rows[0].length ? rows[j][i] : '.');
    A.open = [];
    for (let j = -1; j <= rows.length; j++) for (let i = -1; i <= rows[0].length; i++)
      if (chAt(i, j) === '.' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => WET.includes(chAt(i + a, j + b)))) A.open.push([i, j]);
    A.fire = []; A.banner = [];
    rows.forEach((r, j) => [...r].forEach((c, i) => { if (c === 'f') A.fire.push([i, j]); if (c === 'n' || c === 'N') A.banner.push([i, j, c]); }));
    _faces.set(key, A);
    return A;
  }
  // The boats moored in a basin: every px of a hull on the basin's water with water under its keel (nothing in front of it
  // covered), along the quay on the land's side (halfway along a side quay); the nearer drawn in front.
  function placeBoats(rows, n, face) {
    const h = rows.length, w = rows[0].length, B = face === 'W' ? BOAT_W : BOAT, out = [];
    const wet = (i, j) => j >= 0 && i >= 0 && j < h && i < w && WET.includes(rows[j][i]);
    const below = (i, j) => wet(i, j) || j >= h || (j >= 0 && i >= 0 && i < w && rows[j][i] === '.');
    const hull = [];
    B.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.' && j >= 3) hull.push([i, j]); }));
    let y0 = h, y1 = -1;
    rows.forEach((r, j) => { if ([...r].some(c => WET.includes(c))) { y0 = Math.min(y0, j); y1 = Math.max(y1, j); } });
    const mid = (y0 + y1) / 2, cands = [];
    for (let y = -B.length; y < h; y++) for (let x = -2; x < w; x++) {
      if (!hull.every(([i, j]) => wet(x + i, y + j) && below(x + i, y + j + 1))) continue;
      const side = Math.abs(y + 4 - mid) * 0.6;
      cands.push([face === 'S' ? y : face === 'N' ? -y : face === 'E' ? x * 2 + side : -x * 2 + side, x, y]);
    }
    cands.sort((a, b) => a[0] - b[0]);
    for (const [, x, y] of cands) {
      if (out.length >= n) break;
      if (out.some(([bx, by]) => Math.abs(bx - x) < B[0].length + 1 && Math.abs(by - y) < B.length - 1)) continue;
      out.push([x, y]);
    }
    return out.sort((a, b) => a[1] - b[1]);
  }
  // Every px a harbour may draw, from its top-left: its rows and their ink, its boats, the hammer over a bow.
  function footprint(A) {
    const out = new Set(), add = (x, y) => out.add(x + ',' + y);
    rowsPx(A.rows, {}, 0, 0).forEach(([x, y]) => add(x, y));
    const B = A.west ? BOAT_W : BOAT;
    A.boats.forEach(([bx, by]) => {
      for (let y = by - 2; y <= by + B.length; y++) for (let x = bx - 1; x <= bx + B[0].length; x++) add(x, y);
      const tx = bx + (A.west ? 0 : 8);
      for (let y = by - 4; y <= by + 2; y++) for (let x = tx - 4; x <= tx + 4; x++) add(x, y);
    });
    return [...out].map(k => k.split(',').map(Number));
  }

  // ── siting ─────────────────────────────────────────────────────────────────
  const R_SEARCH = 56 * MAP_ART_SCALE;                                       // how far from its town a harbour is looked for, art px
  // the rules tried in turn: on whose land (the region's own, its owner's, any), and loose — one px of ground to the
  // chips and towns, less of it on land, on the sea and open at its mouth
  const STAGES = [{ land: 'own' }, { land: 'realm' }, { land: 'own', loose: true }, { land: 'realm', loose: true }, { land: 'any', loose: true }];
  const STRICT = { margin: 1, built: 0.8, basin: 0.45, mouth: 0.7 }, LOOSE = { margin: 0, built: 0.6, basin: 0.35, mouth: 0.5 };
  // town id + its Harbor level → { stage, lv (the stage and level to try next), site }; anew when the window's size changes
  const _sites = new Map();
  let _sitesKey = '';
  // Every town's name chip, explored or not (a harbour must not move when the fog lifts), art px [x0, y0, x1, y1].
  let _chips = null, _chipsKey = '';
  function chipsAll() {
    if (typeof _stableCityLabelAnchor !== 'function' || typeof _measureLabelChipForLayout !== 'function' || !window.imgDrawW) return null;
    const key = typeof _regionPathGeomKeyNow === 'function' ? _regionPathGeomKeyNow() : String(imgDrawW);
    if (_chips && key === _chipsKey) return _chips;
    const sx = W / imgDrawW, sy = H / imgDrawH, o = typeof cityLabelOutlineOut === 'function' ? cityLabelOutlineOut() : 1, out = [];
    for (const r of G.regions) {
      if (!r || r.isSea) continue;
      const a = _stableCityLabelAnchor(r.id);
      if (!a) continue;
      const m = _measureLabelChipForLayout(mapCtx, r), hw = m.chipW / 2 + o, hh = m.chipH / 2 + o;
      out.push([Math.floor((a.x - hw - imgOffsetX) * sx), Math.floor((a.y - hh - imgOffsetY) * sy), Math.ceil((a.x + hw - imgOffsetX) * sx) - 1, Math.ceil((a.y + hh - imgOffsetY) * sy) - 1]);
    }
    _chips = out; _chipsKey = key;
    return out;
  }
  // The search: a level's harbour for a town (towns = map-towns' list, { id, x, y, sprite }) under a stage's rules,
  // off the other harbours already sited (others: their sites).
  // → { A, x0, y0, open (art px), gap } | null | undefined (not yet: the map isn't laid out)
  function searchSite(t, lv, towns, stage, others) {
    const g = II.mapRegions && II.mapRegions.grid && II.mapRegions.grid(), cls = II.mapTerrain && II.mapTerrain.classes(), chips = chipsAll();
    if (!g || !cls || !chips) return undefined;
    const k = g.index[t.id];
    if (!k) return null;
    const rule = stage.loose ? LOOSE : STRICT;
    const mine = new Uint8Array(g.ids.length);              // the regions that count as its own land
    for (let i = 1; i < g.ids.length; i++) { const r = R(g.ids[i]); mine[i] = stage.land === 'any' ? (r && !r.isSea ? 1 : 0) : stage.land === 'realm' ? (r && r.owner === t.owner ? 1 : 0) : (i === k ? 1 : 0); }
    // the window round the town it's looked for in, its own masks
    const bx0 = Math.max(0, t.x - R_SEARCH - 40), by0 = Math.max(0, t.y - R_SEARCH - 30), bx1 = Math.min(W - 1, t.x + R_SEARCH + 40), by1 = Math.min(H - 1, t.y + R_SEARCH + 30);
    const ww = bx1 - bx0 + 1, wh = by1 - by0 + 1, at = (x, y) => (y - by0) * ww + (x - bx0), inside = (x, y) => x >= bx0 && y >= by0 && x <= bx1 && y <= by1;
    const water = new Uint8Array(ww * wh), own = new Uint8Array(ww * wh), taken = new Uint8Array(ww * wh), townPx = new Uint8Array(ww * wh);
    // water: the sea's, never a lake's (a harbour stood on Ancyra's lake — II.mapRegions.seaWaterBits)
    const sw = II.mapRegions.seaWaterBits ? II.mapRegions.seaWaterBits() : null;
    const seaW = j => cls[j] === 0 && (!sw || ((sw[j >> 3] >> (j & 7)) & 1) === 1);
    for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) { const j = y * W + x; water[at(x, y)] = seaW(j) ? 1 : 0; own[at(x, y)] = mine[g.map[j]] || 0; }
    let home = null;
    for (const o of towns) {
      const sp = o.sprite, x0 = o.x - sp.ax, y0 = o.y - sp.ay;
      if (o.id === t.id) home = [x0, y0, x0 + sp.w - 1, y0 + sp.h - 1];
      for (let y = y0 - 1; y <= y0 + sp.h; y++) for (let x = x0 - 1; x <= x0 + sp.w; x++) if (inside(x, y)) taken[at(x, y)] = townPx[at(x, y)] = 1;
    }
    for (const c of chips) for (let y = c[1] - 1; y <= c[3] + 1; y++) for (let x = c[0] - 1; x <= c[2] + 1; x++) if (inside(x, y)) taken[at(x, y)] = 1;
    for (const s of others || []) for (const [i, j] of s.A.foot) { const x = s.x0 + i, y = s.y0 + j; if (inside(x, y)) taken[at(x, y)] = townPx[at(x, y)] = 1; }
    if (!home) return null;
    // towns and names grown by a px (loose: not grown): with the ink round a harbour's px, two px of ground between them
    let near = taken;
    if (rule.margin) {
      near = new Uint8Array(ww * wh);
      for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) if (taken[at(x, y)]) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (inside(x + i, y + j)) near[at(x + i, y + j)] = 1;
    }
    // the land reached from the town's walls (under a name, round other towns), each px's steps from them + 1
    const reach = new Uint16Array(ww * wh), rq = [];
    for (let y = home[1] - 1; y <= home[3] + 1; y++) for (let x = home[0] - 1; x <= home[2] + 1; x++) if (inside(x, y) && !water[at(x, y)] && own[at(x, y)]) { reach[at(x, y)] = 1; rq.push([x, y]); }
    for (let n = 0; n < rq.length; n++) {
      const [x, y] = rq[n], d = reach[at(x, y)] + 1;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const X = x + a, Y = y + b;
        if (!inside(X, Y)) continue;
        const j = at(X, Y);
        if (!reach[j] && !water[j] && own[j] && !townPx[j]) { reach[j] = d; rq.push([X, Y]); }
      }
    }
    // every place to try, in rings by its distance from the town's walls (the search stops at the first ring that can't
    // beat the best): bucket d holds the places whose gap is in [d, d + 1), each packed face · x · y
    const FACES = ['S', 'E', 'W', 'N'], EXTRA = [0, 1, 1, 3], arts = FACES.map(f => faceArt(lv, f)), rings = [];
    arts.forEach((A, f) => {
      const w = A.rows[0].length, h = A.rows.length;
      for (let y0 = t.y - R_SEARCH; y0 <= t.y + R_SEARCH - h; y0++) for (let x0 = (t.x - R_SEARCH - w / 2) | 0; x0 <= t.x + R_SEARCH - w / 2; x0++) {
        const dx = Math.max(home[0] - (x0 + w), 0, x0 - home[2]), dy = Math.max(home[1] - (y0 + h), 0, y0 - home[3]);
        const gap = Math.sqrt(dx * dx + dy * dy);
        if (gap < 2) continue;
        const d = gap | 0;
        (rings[d] || (rings[d] = [])).push(f, x0, y0);
      }
    });
    let best = null;
    for (let d = 2; d < rings.length; d++) {
      if (best && d >= best.cost) break;
      const ring = rings[d];
      if (!ring) continue;
      for (let q = 0; q < ring.length; q += 3) {
        const f = ring[q], x0 = ring[q + 1], y0 = ring[q + 2], A = arts[f];
        const w = A.rows[0].length, h = A.rows.length;
        const dx = Math.max(home[0] - (x0 + w), 0, x0 - home[2]), dy = Math.max(home[1] - (y0 + h), 0, y0 - home[3]);
        const gap = Math.sqrt(dx * dx + dy * dy), base = gap + EXTRA[f];
        if (best && base >= best.cost) continue;
        if (x0 < bx0 || y0 < by0 || x0 + w > bx1 || y0 + h > by1) continue;
        // nothing on another's land, a town or a name; at most a fifth of its buildings over the sea, at most 55 % of its
        // basin over land (loose: two fifths, 65 %)
        let ok = true, wet = 0, basin = 0, dry = 0, built = 0;
        const maxWetBuilt = A.nBuilt * (1 - rule.built), maxDryBasin = A.nWet * (1 - rule.basin), ci = A.ci, cj = A.cj, ck = A.ck, n = ci.length;
        for (let c = 0; c < n; c++) {
          const m = (y0 + cj[c] - by0) * ww + (x0 + ci[c] - bx0);
          if (taken[m]) { ok = false; break; }
          const sea = water[m] === 1;
          if (!sea && !own[m]) { ok = false; break; }
          const kind = ck[c];
          if (kind === 0) { built++; if (!sea) dry++; else if (built - dry > maxWetBuilt) { ok = false; break; } }
          else if (kind === 1) { basin++; if (sea) wet++; else if (basin - wet > maxDryBasin) { ok = false; break; } }
        }
        if (ok) {
          const fi = A.fi, fj = A.fj;
          for (let c = 0; c < fi.length; c++) {
            const X = x0 + fi[c], Y = y0 + fj[c];
            if (X < bx0 || Y < by0 || X > bx1 || Y > by1 || near[(Y - by0) * ww + (X - bx0)]) { ok = false; break; }
          }
        }
        if (!ok) continue;
        const onLand = dry / (built || 1), onSea = wet / (basin || 1);
        const mouth = A.open.filter(([i, j]) => inside(x0 + i, y0 + j) && water[at(x0 + i, y0 + j)]).length / (A.open.length || 1);
        if (onLand < rule.built || onSea < rule.basin || mouth < rule.mouth) continue;
        // standing off: the walls reached over the land, the way not winding more than twice the gap (24 px at least);
        // what it winds counts
        let way = 0;
        if (gap > 3) {
          way = 1e9;
          for (const [i, j, c] of A.cells) {
            if (!BUILT.includes(c)) continue;
            for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
              const X = x0 + i + a, Y = y0 + j + b;
              if (inside(X, Y) && reach[at(X, Y)] && reach[at(X, Y)] < way) way = reach[at(X, Y)];
            }
          }
          if (way > Math.max(24, gap * 2)) continue;
        }
        const cost = base + Math.max(0, way - gap) * 0.5 + (1 - onLand) * 20 + (1 - onSea) * 10 + (1 - mouth) * 20;
        if (best && cost >= best.cost) continue;
        best = { A, x0, y0, cost, gap };
      }
    }
    if (best) {
      best.open = best.A.open.map(([i, j]) => [best.x0 + i, best.y0 + j]);
    }
    return best;
  }
  // Sites the harbour of every town in the list with one (t.harbour), at its Harbor level, and sets t.harbourSite (a site,
  // null: no room at all, undefined: not yet). Stage by stage over them all, so a town that fits by the stricter rules is
  // sited before another's looser fit can take its coast; under a stage's rules the biggest level that fits up to its
  // own; each keeps off the harbours sited before it, and a harbour once sited stays. until (performance.now() ms): past
  // it, the search stops where it is and goes on at the next call — the towns' layer sites the rest over the next frames,
  // so a map charted all at once never stalls. → true while any is still to site.
  function siteAll(towns, until) {
    const gk = typeof _regionPathGeomKeyNow === 'function' ? _regionPathGeomKeyNow() : '';
    if (gk !== _sitesKey) { _sites.clear(); _sitesKey = gk; }   // the window's size changed: the chips with it
    const keyOf = t => t.id + '|' + Math.max(1, Math.min(3, t.harbour.level));
    const todo = towns.filter(t => t.harbour), entry = t => {
      let e = _sites.get(keyOf(t));
      if (!e) _sites.set(keyOf(t), e = { stage: 0, lv: Math.max(1, Math.min(3, t.harbour.level)) - 1, site: null, done: false });
      return e;
    };
    const others = t => todo.filter(o => o !== t).map(o => _sites.get(keyOf(o))).filter(q => q && q.site).map(q => q.site);
    let later = false;
    stages: for (let st = 0; st < STAGES.length; st++) for (const t of todo) {
      const e = entry(t), top = Math.max(1, Math.min(3, t.harbour.level)) - 1;
      if (e.done || e.stage !== st) continue;
      const near = others(t);
      while (!e.done && e.stage === st) {
        if (until && performance.now() > until) { later = true; break stages; }
        const s = searchSite(t, ['I', 'II', 'III'][e.lv], towns, STAGES[st], near);
        if (s === undefined) { later = true; break stages; }
        if (s) { e.site = s; e.done = true; }
        else if (--e.lv < 0) { e.lv = top; if (++e.stage >= STAGES.length) e.done = true; }
      }
    }
    for (const t of todo) { const e = _sites.get(keyOf(t)); t.harbourSite = e && e.done ? e.site : undefined; }
    return later;
  }

  // ── what a harbour shows ───────────────────────────────────────────────────
  // A town's harbour: { level, boats (0–2), mend (a ship there short of hull or marines) }, or null without one.
  function stateOf(r) {
    const level = typeof buildingLevel === 'function' ? buildingLevel(r, 'harbor') : 0;
    if (!level) return null;
    const ships = Array.isArray(r.ships) ? r.ships : [];
    const mend = ships.some(sh => sh && ((sh.maxHp && sh.hp < sh.maxHp) || sh.marines != null || (typeof shipMending === 'function' && shipMending(sh))));
    return { level, boats: Math.min(ships.length, level >= 3 ? 2 : 1), mend };
  }

  // The basin's colours: each px the sea's own colour there (or the sea at the mouth where the basin lies over land, or
  // a speck of foam is), drawn toward a calm tint the further in from the mouth. → Map(art px index → rgb)
  function basinColours(site, ground, cls) {
    const light = j => ground[j * 4] + ground[j * 4 + 1] + ground[j * 4 + 2] > 520, rgb = j => [ground[j * 4], ground[j * 4 + 1], ground[j * 4 + 2]];
    const sea = site.open.filter(([x, y]) => x >= 0 && y >= 0 && x < W && y < H && cls[y * W + x] === 0 && !light(y * W + x));
    const ref = sea.length ? [0, 1, 2].map(c => Math.round(sea.reduce((s, [x, y]) => s + ground[(y * W + x) * 4 + c], 0) / sea.length)) : CALM;
    const depth = new Map(), q = [];
    site.A.cells.forEach(([i, j, c]) => { if (WET.includes(c)) depth.set((site.y0 + j) * W + site.x0 + i, -1); });
    site.open.forEach(([x, y]) => { for (const j of [y * W + x - 1, y * W + x + 1, (y - 1) * W + x, (y + 1) * W + x]) if (depth.get(j) === -1) { depth.set(j, 1); q.push(j); } });
    for (let n = 0; n < q.length; n++) { const j = q[n], d = depth.get(j); for (const m of [j - 1, j + 1, j - W, j + W]) if (depth.get(m) === -1) { depth.set(m, d + 1); q.push(m); } }
    const out = new Map();
    depth.forEach((d, j) => {
      const own = cls[j] === 0 && !light(j) ? rgb(j) : ref, t = Math.min(0.28, (d < 0 ? 6 : d) * 0.05);
      out.set(j, own.map((v, i) => Math.round(v + (CALM[i] - v) * t)));
    });
    return out;
  }

  // Bakes a town's harbour into the towns' layer: set(x, y, rgb) paints an art px, take(x, y) takes it (hosts, fleets and
  // galleys keep off). Still (live false): everything at rest, the hammer raised. Live: the boats, the light, the banner
  // and the hammer are left out (their px taken) and handed over as a part ({ k: 'harbour', … }) for map-fx-idle.js.
  function bake(t, set, take, live) {
    const s = t.harbourSite, st = t.harbour;
    if (!s || !st) return null;
    const cols = colsOf(t.owner, R(t.id)), A = s.A, ground = II.mapTerrain && II.mapTerrain.pixels(), cls = II.mapTerrain && II.mapTerrain.classes();
    const basin = ground && cls ? basinColours(s, ground, cls) : null;
    const moving = live ? new Set(A.fire.concat(A.banner).map(([i, j]) => i + ',' + j)) : null;
    rowsPx(A.rows, cols, s.x0, s.y0).forEach(([x, y, c, k]) => {
      take(x, y);
      if (WET.includes(k)) { const b = basin && basin.get(y * W + x); if (b) c = k === 'W' ? b.map(v => Math.min(255, v + 22)) : b; }
      if (moving && moving.has((x - s.x0) + ',' + (y - s.y0))) return;
      set(x, y, c);
    });
    const B = A.west ? BOAT_W : BOAT, boats = A.boats.slice(0, st.boats).map(([bx, by]) => rowsPx(B, cols, s.x0 + bx, s.y0 + by).map(([x, y, c]) => [x, y, c]));
    const hammer = st.mend && boats.length ? { tx: s.x0 + A.boats[0][0] + (A.west ? 0 : 8), ty: s.y0 + A.boats[0][1] + 2, west: A.west } : null;
    boats.forEach(px => px.forEach(([x, y, c]) => { take(x, y); if (!live) set(x, y, c); }));
    if (!live && hammer) hammerPx(false, hammer).forEach(([x, y, c]) => set(x, y, c));
    if (!live) return null;
    return { k: 'harbour', id: t.id, boats, hammer, fire: A.fire.map(([i, j]) => [s.x0 + i, s.y0 + j]),
      banner: A.banner.map(([i, j, c]) => [s.x0 + i, s.y0 + j, c]), cols: { n: cols.n, N: cols.N } };
  }
  // The hammer at a bow (the refit's look C): raised, or struck (its head's foot on the timber); its grip two px off the bow.
  const RAISED = [[0, 0, 'w'], [0, -1, 'w'], [-1, -2, 'm'], [0, -2, 'm'], [1, -2, 'm'], [-1, -3, 'M'], [0, -3, 'M'], [1, -3, 'M']];
  const STRUCK = RAISED.map(([x, y, c]) => [y, -x, c]);
  const HAM = { w: [150, 104, 58], M: [210, 212, 214], m: [104, 106, 116] };
  function hammerPx(struck, h, dy) {
    const d = h.west ? -1 : 1, gx = h.tx + 2 * d, gy = h.ty - 2 + (dy || 0);
    const P = (struck ? STRUCK : RAISED).map(([x, y, c]) => [gx + (h.west ? -x : x), gy + y, HAM[c]]);
    const seen = new Set(P.map(q => q[0] + ',' + q[1])), ring = [];
    P.forEach(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const k = (x + a) + ',' + (y + b); if (!seen.has(k)) { seen.add(k); ring.push([x + a, y + b, INK]); } }));
    return ring.concat(P);
  }

  // ── for the map: what was drawn, where it stands, what a click on a harbour picks ──
  let _drawn = new Map(), _drawnKey = '', _drawnRev = 0;     // town id → site, as last baked; how often those changed
  function drawn(towns) {
    _drawn = new Map(towns.filter(t => t.harbourSite && t.harbour && t.seen).map(t => [t.id, t.harbourSite]));
    let key = '';
    for (const [id, s] of _drawn) key += id + '@' + s.x0 + ',' + s.y0 + s.A.face + s.A.lv + '|';
    if (key !== _drawnKey) { _drawnKey = key; _drawnRev++; }
  }
  // A town's harbour as drawn, art px: { box [x0, y0, x1, y1], built [x, y] (its buildings' middle) }, or null.
  function boxOf(townId) {
    const s = _drawn.get(townId);
    if (!s) return null;
    let bx = 0, by = 0, n = 0;
    for (const [i, j, c] of s.A.cells) if (BUILT.includes(c)) { bx += i; by += j; n++; }
    return { box: [s.x0, s.y0, s.x0 + s.A.rows[0].length - 1, s.y0 + s.A.rows.length - 1], built: [s.x0 + Math.round(bx / (n || 1)), s.y0 + Math.round(by / (n || 1))] };
  }
  // The town whose harbour is under a map-space point, or null.
  function at(mx, my) {
    if (!window.imgDrawW) return null;
    const x = Math.floor((mx - imgOffsetX) * W / imgDrawW), y = Math.floor((my - imgOffsetY) * H / imgDrawH);
    for (const [id, s] of _drawn) {
      const w = s.A.rows[0].length, h = s.A.rows.length;
      if (x < s.x0 || y < s.y0 || x >= s.x0 + w || y >= s.y0 + h) continue;
      if (s.A.rows[y - s.y0][x - s.x0] !== '.') return id;
    }
    return null;
  }
  II.mapHarbours = Object.assign(II.mapHarbours || {}, {
    stateOf,
    siteAll,
    bake,
    drawn,
    rev: () => _drawnRev,
    boxOf,
    chips: chipsAll,
    at,
    hammerPx,
    FIRE,
    // pure pieces, for the mock-up and tests
    _faceArt: faceArt,
    _rowsPx: rowsPx,
    ART,
  });
})();

;
// js/map-land-art.js
// ─────────────────────────────────────────────────────────────────────────────
// map-land-art.js — what the land's works look like (docs/features/Implemented/land-buildings.md). II.mapLandArt.
//
// The painters map-land.js runs over each town's layout, pure: they write into a painter p (map-land.js makes one a
// town: set / setUp a px, cur / ground read one) and never decide where anything goes. Two layers: the ground's
// works (fields, balks, hedges, canals, tracks, clearings, earth mounds) are painted into the ground, under the
// owners' fills, from the ground's own colours (the season's bake); the buildings and the beasts stand over the
// fills, in the town's own palette (map-towns.js STYLES), lit from the west, a shadow cast a px right and down into
// the ground, no outline (the towns keep theirs).
// Also here: who works the land how (by TOWN_CULTURES' styles), what grows (by the land's climate), each season's crops.
// Loads before map-land.js; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const lit = (c, k) => mix(c, [255, 248, 222], k);
  const lum = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const bay = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const mod = (a, n) => ((a % n) + n) % n;

  const TP = II.mapTerrain.PALETTE;
  const P = { land: TP.land.map(hex), rock: hex(TP.rock), tree: hex(TP.tree), treeLit: hex(TP.treeLit), trunk: hex(TP.trunk), river: hex(TP.river), snow: hex(TP.snow) };
  const DUST = mix(P.land[4], [252, 244, 222], 0.6);              // the passes' tracks (map-terrain.js)
  const HOLE = [46, 32, 20], WATER = mix(P.river, [30, 70, 110], 0.25), WOOD = [128, 90, 52], POST = [88, 60, 34];
  const HEDGE = [30, 62, 28], CYPRESS = [40, 84, 44], CYPRESS_LIT = [70, 118, 60];
  const PALM = [70, 128, 54], PALM_DK = [46, 94, 42], PALM_TRUNK = [128, 96, 60], FLAME = [[250, 214, 104], [232, 120, 44]];
  const STONE_PALE = [[216, 210, 196], [178, 172, 158], [130, 124, 112]], RINGSTONE = [210, 204, 190];
  const SHEEP = [[238, 234, 222], [214, 208, 194]], HORSES = [[134, 88, 48], [84, 56, 34], [198, 188, 170], [162, 114, 64]];
  const ASH = [[70, 60, 50], [42, 34, 28]], EMBER = [226, 108, 46];

  // ── who works the land how: by the town's style (map-towns.js) ──
  const FIELDS = { roman: 'grid', gallic: 'hedged', germanic: 'hedged', dacian: 'hedged', egyptian: 'strips', parthian: 'gardens', arab: 'gardens', steppe: 'pasture' };
  const TEMPLE = { roman: 'classical', hellenistic: 'classical', macedonian: 'classical', pontic: 'classical', gallic: 'grove', germanic: 'grove',
    dacian: 'ring', egyptian: 'river', parthian: 'fire', caucasian: 'fire', arab: 'highplace', steppe: 'kurgan', numidian: 'tumulus', punic: 'tophet',
    iberian: 'shrine', illyrian: 'shrine' };
  const WATERWORKS = { roman: 'arcade', hellenistic: 'conduit', macedonian: 'conduit', pontic: 'conduit', punic: 'cisterns', iberian: 'cisterns',
    numidian: 'cisterns', arab: 'cisterns', egyptian: 'canals', parthian: 'qanat', caucasian: 'qanat', gallic: 'mill', germanic: 'mill', dacian: 'mill',
    illyrian: 'mill', steppe: 'wells' };
  const STABLE = { gallic: 'pen', germanic: 'pen', dacian: 'pen', caucasian: 'pen', parthian: 'stud', steppe: 'herd', numidian: 'herd', arab: 'camels' };
  const STABLE_SIZE = { paddock: [13, 8], pen: [12, 8], stud: [13, 9], herd: [16, 8], camels: [14, 8], small: [10, 4] };
  const TRADE = { punic: 'caravanserai', egyptian: 'caravanserai', parthian: 'caravanserai', arab: 'caravanserai', caucasian: 'caravanserai',
    gallic: 'market', germanic: 'market', dacian: 'market', steppe: 'camp', numidian: 'camp' };
  const TRADE_ROWS = {
    mansio: ['..rrRRD..', '.rrrRRDD.', 'rrrrRRRDD', 'LLdMMMdMS'],
    caravanserai: ['LM.....MS', 'LMMMMMMMS', 'LMMddMMMS', 'LMMddMMMS'],
    market: ['.a...b...', 'aaa.bbb.a', 'k.k.k.k.k', 'p.p.p.p.p'],
    camp: ['.aa..aa.', 'abba.abb', 'ab.d.bdb'],
  };
  // the farmsteads (bottom row on the ground): r R D the roof lit / mid / dark, L M S the walls, d a door, g t a palm
  const HOUSES = {
    roman: ['.rrRD.', 'rrRRDD', 'LLdMMS'], hellenistic: ['.rRD.', 'LLMMS', 'LdMMS'], macedonian: ['.rRD.', 'rrRDD', 'LdMMS'],
    pontic: ['.rRD.', 'rrRDD', 'LdMMS'], punic: ['LLMMS', 'LdMMS'], iberian: ['rRRD.', 'LLMS.', 'LdMS.'], illyrian: ['.rRD.', 'rrRDD', 'LdMMS'],
    numidian: ['.rRD.', 'rRRDD', 'rRdDD'], gallic: ['.rR.', 'rrRD', 'LdMS'], germanic: ['.rrRRD.', 'rrrRRDD', 'LLdMMMS'], dacian: ['.rR.', 'rRRD', 'LdMS'],
    caucasian: ['rrRRD', 'LLdMS'], egyptian: ['g...', 'tLMS', 'tdMS'], parthian: ['.rD.', 'LLMS', 'LdMS'], arab: ['.rrRD.', 'rRddDD'], steppe: ['.rR.', 'rRRD', 'rdRD'],
  };
  const TENT = ['.ab.', 'abbc', 'adbc'];
  // how much land a town works, by tier (Village → Capital), in art px; the farmsteads with it; a farm ×1.5 (I), ×2 (II)
  const WORKED = [0, 70, 130, 200, 280, 360];
  const HOMES = [0, 0, 0, 1, 2, 2];

  // ── the crops: [row, furrow], worked into the ground's own colour; per season and climate the light plots and the
  // dark ones (the tree crops — olive, vine — dark), so a field reads as a patchwork through any owner's fill ──
  const C2 = {
    ripe: [[242, 214, 122], [198, 160, 76]], stubble: [[226, 204, 146], [160, 128, 86]], ploughed: [[120, 84, 52], [82, 56, 36]],
    green: [[118, 156, 66], [84, 120, 50]], shoots: [[128, 182, 72], [92, 144, 56]], young: [[158, 196, 96], [118, 158, 72]],
    flax: [[136, 158, 204], [100, 140, 92]], fallow: [[188, 160, 110], [150, 122, 84]], garden: [[96, 168, 66], [64, 128, 48]],
    winterGreen: [[104, 140, 72], [78, 108, 56]],
  };
  const PLOTS = {
    north: { spring: [['young', 'flax', 'fallow'], ['ploughed', 'ploughed', 'shoots']], summer: [['ripe', 'ripe', 'stubble'], ['ploughed', 'ploughed', 'green']],
      autumn: [['stubble', 'fallow'], ['ploughed', 'ploughed', 'winterGreen']], winter: [['fallow'], ['ploughed', 'ploughed', 'winterGreen']] },
    med: { spring: [['young', 'fallow'], ['ploughed', 'olive', 'vine']], summer: [['ripe', 'ripe', 'stubble'], ['olive', 'vine', 'ploughed', 'ploughed']],
      autumn: [['stubble', 'fallow'], ['ploughed', 'olive', 'vine']], winter: [['fallow'], ['winterGreen', 'olive', 'ploughed']] },
    desert: { spring: [['young', 'flax'], ['garden', 'shoots']], summer: [['ripe', 'stubble'], ['garden', 'ploughed']],
      autumn: [['fallow', 'stubble'], ['ploughed', 'garden']], winter: [['young', 'fallow'], ['garden', 'winterGreen']] },
  };
  const OLIVE = [100, 126, 80], OLIVE_LIT = [140, 158, 104], DRY = [206, 182, 122];
  const VINE = { spring: [112, 164, 72], summer: [70, 112, 50], autumn: [172, 96, 46], winter: [104, 78, 52] };
  const snowy = c => lum(c) > 205;

  // ── glyphs: rows of letters, each a colour of pal (or a function (x, y, i) → colour), the bottom-left at (x, b) ──
  // Up (over the fills) unless toGround; a shadow cast a px right and down into the ground where it doesn't cover.
  function glyph(p, rows, pal, x, b, noShadow, toGround) {
    const h = rows.length, y0 = b - h + 1, mine = new Set(), put = toGround ? p.set : p.setUp;
    rows.forEach((row, j) => {
      for (let k = 0; k < row.length; k++) {
        const c = pal[row[k]];
        if (!c) continue;
        const X = x + k, Y = y0 + j;
        if (!p.land(X, Y)) continue;
        const q = Y * p.W + X;
        put(q, typeof c === 'function' ? c(X, Y, q) : c);
        mine.add(q);
      }
    });
    if (!noShadow) for (const q of mine) { const s = q + p.W + 1; if (!mine.has(s) && p.land(s % p.W, (s / p.W) | 0)) p.set(s, shade(p.cur(s), 0.7)); }
    return mine;
  }
  const tree = (p, x, y) => {                                     // the bake's broadleaf
    const put = (X, Y, c) => { if (p.land(X, Y)) p.set(Y * p.W + X, c); };
    put(x, y - 2, P.treeLit); put(x - 1, y - 1, P.tree); put(x, y - 1, P.treeLit); put(x + 1, y - 1, P.tree); put(x, y, P.trunk);
  };
  const cypress = (p, x, y) => glyph(p, ['l', 'l', 'd', 't'], { l: CYPRESS_LIT, d: CYPRESS, t: P.trunk }, x, y, false, true);
  const palm = (p, x, y) => glyph(p, ['l.d', '.l.', 'dtd', '.t.', '.t.'], { l: PALM, d: PALM_DK, t: PALM_TRUNK }, x - 1, y, false, true);
  const horse = (p, x, y, c, west) => glyph(p, west ? ['h...', 'hbbb', 'l..l'] : ['...h', 'bbbh', 'l..l'], { h: lit(c, 0.15), b: c, l: shade(c, 0.6) }, x, y, true);
  const camel = (p, x, y, west) => glyph(p, west ? ['h.c.', 'hccc', '.l.l'] : ['.c.h', 'ccch', 'l.l.'], { h: [206, 168, 112], c: [190, 150, 98], l: [130, 98, 62] }, x, y, true);
  const roofPal = (s, extra) => Object.assign({ r: s.rl, R: s.rm, D: s.rd, L: s.wl, M: s.wm, S: s.ws, k: shade(s.ws, 0.62), d: HOLE, a: s.ac }, extra || {});
  // a track of dust along pts, its shadow below; dotted for its last px at either end (the passes' tracks)
  function track(p, pts) {
    const on = new Set(pts.map(q => q[1] * p.W + q[0]));
    pts.forEach(([X, Y], s) => {
      const i = Y * p.W + X, end = Math.min(s, pts.length - 1 - s);
      if (end < 2 && (s & 1)) return;
      const sh = i + p.W;
      if (!on.has(sh) && p.land(X, Y + 1)) p.set(sh, shade(p.cur(sh), 0.75));
      p.set(i, mix(p.cur(i), DUST, end < 2 ? 0.6 : 0.85));
    });
  }
  // a wattle ring of posts (every other px), the grass inside a shade greener
  function pen(p, x, y, w, h) {
    const rx = (w - 1) / 2, ry = (h - 1) / 2, mx = x + rx, my = y - ry;
    for (let yy = y - h + 1; yy <= y; yy++) for (let xx = x; xx < x + w; xx++) {
      if (!p.land(xx, yy)) continue;
      const i = yy * p.W + xx, e = ((xx - mx) / rx) ** 2 + ((yy - my) / ry) ** 2;
      if (e <= 1 && e > 0.55) { if ((xx + yy) % 2 === 0) p.setUp(i, yy < my ? WOOD : POST); }
      else if (e <= 0.55) p.set(i, mix(p.ground(i), [150, 176, 90], 0.25));
    }
    return [mx, my];
  }

  // ── the fields ──
  // L: the town's field layout (map-land.js): px, and per px its plot (NONE: an edge), edge kind (1 balk, 2 hedge,
  // 3 channel, 4 a terrace's riser), row direction; parity (plot → 0 light, 1 dark), salt, climate, layout, style;
  // palms, hedgeTrees, homes, channel (Farm II's), pasture. season: 'spring' … raided: its fields burn.
  function fields(p, L, season, raided, pal) {
    if (L.layout === 'pasture') return pasture(p, L, raided, pal);
    const NONE = L.NONE, base = new Map(), sum = new Map();
    for (let n = 0; n < L.px.length; n++) {                        // each plot's own ground: the mean under it
      const id = L.plot[n];
      if (id === NONE) continue;
      const g = p.ground(L.px[n]);
      let s = sum.get(id);
      if (!s) sum.set(id, s = [0, 0, 0, 0]);
      s[0] += g[0]; s[1] += g[1]; s[2] += g[2]; s[3]++;
    }
    for (const [id, s] of sum) base.set(id, [s[0] / s[3], s[1] / s[3], s[2] / s[3]]);
    const plots = (PLOTS[L.layout === 'gardens' || L.layout === 'strips' ? 'desert' : L.climate] || PLOTS.north)[season] || PLOTS.north.summer;
    const cropOf = id => {
      const par = L.parity.get(id) || 0, kinds = plots[par];
      if (L.style === 'caucasian' && par === 1 && hash(id, L.salt) < 0.5) return 'vine';
      return kinds[Math.floor(hash(id + L.salt, 911) * kinds.length)];
    };
    const W = p.W;
    for (let n = 0; n < L.px.length; n++) {
      const i = L.px[n], x = i % W, y = (i / W) | 0, id = L.plot[n], e = L.edge[n], g0 = p.ground(i);
      if (e) {
        if (raided) { p.set(i, mix(g0, [58, 48, 40], 0.35)); continue; }
        if (e === 1) p.set(i, snowy(g0) ? g0 : mix(lit(g0, 0.42), DUST, 0.35));
        else if (e === 2) p.set(i, HEDGE);
        else if (e === 3) p.set(i, season === 'winter' && snowy(g0) ? mix(WATER, P.snow, 0.5) : L.layout === 'gardens' ? mix(WATER, [80, 130, 90], 0.45) : WATER);
        else p.set(i, shade(g0, 0.72));
        continue;
      }
      const bg = base.get(id) || g0, crop = cropOf(id), d = L.dir[n], furrow = ((d === 0 ? y : x) & 1) === 1;
      if (raided) { p.set(i, hash(x * 3, y * 5 + L.salt) < 0.025 ? EMBER : mix(bg, furrow ? ASH[1] : ASH[0], 0.8)); continue; }
      if (snowy(bg) || snowy(g0)) { p.set(i, furrow ? shade(g0, 0.9) : g0); continue; }   // under the snow: the furrows show
      if (crop === 'olive') {                                       // olive trees in rows on dry grass
        const off = mod(Math.floor(y / 3), 2) ? 1 : 0, tq = mod(x + off, 3) === 1 && mod(y, 3) === 1, left = mod(x - 1 + off, 3) === 1 && mod(y, 3) === 1;
        p.set(i, tq ? (bay(x, y) < 0.4 ? OLIVE_LIT : OLIVE) : left ? shade(mix(bg, DRY, 0.6), 0.72) : mix(bg, DRY, 0.6));
        continue;
      }
      if (crop === 'vine') {                                        // vines in rows, the earth between
        const rowOn = (d === 0 ? y : x) % 2 === 0;
        p.set(i, rowOn ? (mod(d === 0 ? x : y, 2) ? VINE[season] : shade(VINE[season], 0.78)) : mix(bg, [176, 134, 88], 0.7));
        continue;
      }
      const cc = C2[crop] || C2.fallow;
      p.set(i, furrow ? mix(bg, cc[1], 0.9) : mix(bg, cc[0], 0.94));
    }
    if (!raided) {
      for (const [x, y] of L.channel) p.set(y * W + x, WATER);
      if (L.pool) glyph(p, ['rRr', 'Rwr', 'rRr'], { r: (X, Y, q) => lit(p.ground(q), 0.35), R: (X, Y, q) => shade(p.ground(q), 0.8), w: WATER }, L.pool[0] - 1, L.pool[1] + 1, true, true);
      for (const [x, y] of L.palms) palm(p, x, y);
      for (const [x, y] of L.hedgeTrees) tree(p, x, y);
    }
    for (const [x, b] of L.homes) house(p, L.style, pal, x, b, raided);
  }
  function house(p, style, pal, x, b, raided) {
    const rows = HOUSES[style] || HOUSES.roman;
    glyph(p, rows, roofPal(pal, { g: PALM, t: PALM_TRUNK }, null), x, b);
    if (raided) for (let k = 0; k < rows[0].length; k++) if (hash(x + k, b) < 0.5) { const i = (b - rows.length + 1) * p.W + x + k; if (p.land(x + k, b - rows.length + 1)) p.setUp(i, [52, 40, 32]); }   // the roof burnt
  }
  // the steppe's farm: its herds on the grass (grazed a shade paler), pens, a felt tent; II haystacks. Raided: the
  // grass burnt in patches, the herds driven off.
  function pasture(p, L, raided, pal) {
    const W = p.W;
    for (const i of L.px) {
      const g0 = p.ground(i), x = i % W, y = (i / W) | 0;
      if (raided) { if (bay(x, y) < 0.45 && hash(x >> 1, y >> 1) < 0.6) p.set(i, mix(g0, ASH[1], 0.65)); continue; }
      if (!snowy(g0) && bay(x, y) < 0.35) p.set(i, lit(g0, 0.1));
    }
    for (const [x, y] of L.pens) { pen(p, x, y, 9, 6); if (!raided) for (let n = 0; n < 4; n++) { const sx = Math.round(x + 2.5 + hash(n, x) * 3), sy = Math.round(y - 3.5 + hash(y, n) * 2); p.setUp(sy * W + sx, SHEEP[0]); } }
    for (const [x, y] of L.tents) glyph(p, TENT, { a: pal.wl, b: pal.wm, c: pal.ws, d: HOLE }, x, y);
    for (const [x, y] of L.hay) glyph(p, ['.h.', 'hHd'], raided ? { h: ASH[0], H: ASH[1], d: ASH[1] } : { h: [228, 196, 110], H: [204, 170, 88], d: [160, 128, 64] }, x, y);
    if (!raided) for (const [x, y] of L.flock) { p.setUp(y * W + x, SHEEP[0]); p.setUp(y * W + x + 1, SHEEP[1]); }
  }

  // ── the mine: a mound of the hill's own ground, the gallery's mouth in its timber frame facing the town, the pale
  // spoil tipped in front of it; its track down to the road (small where the region has no room for more) ──
  // The mine: a small peak in the map's own rock (the bake's mountain glyph: lit west, shaded east, its flanks lined),
  // the gallery's mouth in its timber frame at its foot on the town's side, the pale spoil tipped in front of it.
  // full 11 × 6 (a peak 5 high), small 7 × 5 (4 high).
  const ROCK_LIT = mix(P.rock, [235, 225, 200], 0.35), ROCK_DK = shade(P.rock, 0.55), ROCK_LINE = shade(P.rock, 0.35), ROCK_MID = mix(ROCK_LIT, ROCK_DK, 0.5);
  function mine(p, m) {
    const { x, b, adLeft } = m, W = p.W, w = m.small ? 7 : 11, h = m.small ? 4 : 5;
    const apex = adLeft ? x + w - h : x + h - 1;                    // the peak on the far side from the town
    for (let dy = 0; dy < h; dy++) for (let dx = -dy; dx <= dy; dx++) {
      const X = apex + dx, Y = b - h + dy;
      if (!p.land(X, Y)) continue;
      p.set(Y * W + X, Math.abs(dx) === dy ? ROCK_LINE : dx < 0 ? ROCK_LIT : dx === 0 ? ROCK_MID : ROCK_DK);
    }
    const ax = adLeft ? (m.small ? x : apex - 4) : (m.small ? x + 3 : apex + 1);   // the mouth's left column
    glyph(p, ['TTTT', 'PhhP', 'PhhP'], { T: [182, 132, 74], P: [100, 68, 38], h: HOLE }, ax, b - 1);
    glyph(p, ['.se.', 'ssee'], { s: [226, 218, 200], e: [164, 154, 136] }, ax + (adLeft ? -1 : 1), b, true);
    track(p, m.track);
  }

  // ── the temples: kind and level (I–III) → { w, h, draw(p, x, b, t) }; t: what the layout found for it (the sacred
  // way, the avenue to the river) ──
  function temple(kind, lv, pal) {
    const wall = roofPal(pal);
    const G1 = (rows, extra) => ({ w: rows[0].length, h: rows.length, draw: (p, x, b) => glyph(p, rows, Object.assign({}, wall, extra || {}), x, b) });
    if (kind === 'classical') {
      // a temple on its podium, its columns lit from the west; II among cypresses; III a stoa beside it, the sacred way
      const t1 = ['.rRD.', 'rrRDD', 'LkLkS', 'MMMMS'], t2 = ['..rRD..', '.rrRDD.', 'rrrRDDD', 'LkLkLkS', 'LkLkLkS', 'MMMMMMS'];
      if (lv === 1) return G1(t1);
      const w = lv === 3 ? 19 : 11;
      return { w, h: 7, draw: (p, x, b, t) => {
        cypress(p, x, b); cypress(p, x + 2, b - 1);
        glyph(p, t2, wall, x + 3, b);
        if (lv === 3) { glyph(p, ['rrrrRRRDD', 'LkLkLkLkS', 'LkLkLkLkS'], wall, x + 10, b); cypress(p, x + w - 1, b - 3); }
        else cypress(p, x + 10, b);
        if (t && t.way) track(p, t.way);
      } };
    }
    if (kind === 'grove') {
      // the Gauls' and Germans': a clearing in the trees round its stone; II an idol on its post; III a small temple
      const w = lv === 1 ? 11 : 15, h = lv === 1 ? 8 : 10;
      return { w, h, draw: (p, x, b) => {
        const mx = x + (w >> 1), my = b - (h >> 1) + 1;
        for (let yy = b - h + 2; yy <= b - 1; yy++) for (let xx = x + 1; xx < x + w - 1; xx++) if (p.land(xx, yy) && ((xx - mx) / (w / 2 - 1)) ** 2 + ((yy - my) / (h / 2 - 1)) ** 2 < 1) { const i = yy * p.W + xx; p.set(i, lit(p.ground(i), 0.16)); }
        const n = lv === 1 ? 10 : 14, ring = [];
        for (let a = 0; a < n; a++) { const th = a / n * Math.PI * 2; ring.push([Math.round(mx + Math.cos(th) * (w / 2 - 1)), Math.round(my + Math.sin(th) * (h / 2 - 1))]); }
        for (const [tx, ty] of ring) if (ty <= my) tree(p, tx, ty);
        glyph(p, ['l', 'm', 's'], { l: STONE_PALE[0], m: STONE_PALE[1], s: STONE_PALE[2] }, mx - (lv >= 2 ? 2 : 0), my + 1);
        if (lv >= 2) glyph(p, ['h', 'p', 'p'], { h: [214, 196, 160], p: WOOD }, mx + 1, my + 1);
        if (lv === 3) glyph(p, ['.rR.', 'rRRD', 'LkMS'], wall, mx + 2, my + 2);
        for (const [tx, ty] of ring) if (ty > my) tree(p, tx, ty);
      } };
    }
    if (kind === 'ring') {
      // the Dacians': a ring of posts on the high place; II a row of stone drums; III the stone sun
      const w = lv === 1 ? 9 : lv === 2 ? 15 : 19;
      return { w, h: 6, draw: (p, x, b) => {
        const mx = x + 4, my = b - 2, posts = [];
        for (let a = 0; a < 12; a++) { const th = a / 12 * Math.PI * 2; posts.push([Math.round(mx + Math.cos(th) * 4), Math.round(my + Math.sin(th) * 2)]); }
        posts.sort((q1, q2) => q1[1] - q2[1]).forEach(([px, py]) => glyph(p, ['p', 'P'], { p: [158, 116, 70], P: POST }, px, py));
        if (lv >= 2) for (let c = 0; c < 5; c++) glyph(p, ['l', 's'], { l: lit(pal.sl, 0.25), s: pal.sd }, x + 10 + c, b - (c % 2));
        if (lv === 3) glyph(p, ['.lll.', 'l.m.s', '.sss.'], { l: lit(pal.sl, 0.3), m: pal.sm, s: pal.sd }, x + 14, b);
      } };
    }
    if (kind === 'river') {
      // Egypt's: a temple behind its pylon by the river; II the avenue of sphinxes down to the water; III obelisks
      const rows = lv === 1 ? ['LL.MS', 'LLaMS', 'LMdMS'] : ['LLL.MSS', 'LLLaMSS', 'LLMdMSS', 'LLMdMSS'];
      const w = rows[0].length + (lv === 3 ? 4 : 0), h = rows.length + (lv === 3 ? 1 : 0);
      return { w, h, draw: (p, x, b, t) => {
        const tx = x + (lv === 3 ? 2 : 0);
        if (lv === 3) for (const ox of [x, x + w - 1]) glyph(p, ['l', 'l', 'l', 'l', 's'], { l: pal.wl, s: pal.ws }, ox, b);
        glyph(p, rows, wall, tx, b);
        if (t && t.avenue) t.avenue.forEach(([sx, sy], n) => {
          const i = sy * p.W + sx;
          p.set(i, mix(p.cur(i), DUST, 0.8));
          if (n % 2 === 1) for (const ox of [-1, 1]) if (p.land(sx + ox, sy)) p.setUp(i + ox, pal.wl);
        });
      } };
    }
    if (kind === 'fire') {
      // Parthia's and the Caucasus': a fire altar; II a domed fire temple, its four arches open; III on a terrace
      if (lv === 1) return G1(['.f.', '.F.', 'LMS', 'LMS'], { f: FLAME[0], F: FLAME[1] });
      if (lv === 2) return G1(['.rRD.', 'rrRDD', 'LdMdS', 'LMMMS']);
      return G1(['..rRD..', '.rrRDD.', '.LdMdS.', '.LMMMS.', 'lllmmss'], { l: lit(pal.sl, 0.1), m: pal.sm, s: pal.sd });
    }
    if (kind === 'highplace') {
      // Arabia's: an altar cut on the rock by its standing stone; II steps cut up to it; III the two obelisks
      const rows = lv === 1 ? ['.d..', 'LMSd', 'llmm'] : lv === 2 ? ['..d..', '.LMSd', 'lllmm', 'l.m.m'] : ['lo...lo', 'lo...lo', 'lo.d.lo', 'mmLMSmm'];
      return G1(rows, { L: pal.sl, M: pal.sm, S: pal.sd, l: lit(pal.sl, 0.2), o: pal.sd, m: pal.sm, s: pal.sd });
    }
    if (kind === 'kurgan' || kind === 'tumulus') {
      // the steppe's barrow of earth (a stone figure on it), the Numidians' stone tumulus; III a ring of stones round it
      const rows = kind === 'kurgan' ? (lv === 1 ? ['..s..', '.lmd.', 'llmdd'] : ['...s...', '..lmd..', '.llmdd.', 'lllmddd'])
        : (lv === 1 ? ['.L.', 'LMS'] : ['..LS..', '.LLMS.', 'LLLMSS']);
      const ext = lv === 3 ? 4 : 0;
      return { w: rows[0].length + ext, h: rows.length + (lv === 3 ? 1 : 0), draw: (p, x, b) => {
        const x2 = x + (ext >> 1), b2 = b - (lv === 3 ? 1 : 0), cxr = x2 + rows[0].length / 2 - 0.5, rr = rows[0].length / 2 + 1.5;
        const stones = front => { for (let a = 0; a < 14; a++) { const th = a / 14 * Math.PI * 2, px = Math.round(cxr + Math.cos(th) * rr), py = Math.round(b - 1 + Math.sin(th) * 1.5); if (p.land(px, py) && (th <= Math.PI) === front) p.setUp(py * p.W + px, RINGSTONE); } };
        if (lv === 3) stones(false);
        if (kind === 'kurgan') {
          let r = 0, g = 0, bl = 0, n = 0;
          for (let y = b2 - 3; y <= b2; y++) for (let xx = x2; xx < x2 + rows[0].length; xx++) if (p.land(xx, y)) { const c = p.ground(y * p.W + xx); r += c[0]; g += c[1]; bl += c[2]; n++; }
          const base = n ? [r / n, g / n, bl / n] : [140, 120, 80], l = lit(base, 0.32), d = shade(base, 0.62);
          glyph(p, rows, { l, m: mix(l, d, 0.4), d }, x2, b2, true, true);
          glyph(p, rows, { s: RINGSTONE }, x2, b2, true);
        } else glyph(p, rows, { L: pal.sl, M: pal.sm, S: pal.sd }, x2, b2);
        if (lv === 3) stones(true);
      } };
    }
    if (kind === 'tophet') {
      // Carthage's: the stelae standing in rows; II–III a small shrine by them
      return { w: 9, h: 4, draw: (p, x, b) => {
        for (let r2 = 0; r2 < 2; r2++) for (let c = 0; c < (lv === 1 ? 3 : 5); c++) glyph(p, ['l', 's'], { l: pal.wl, s: pal.ws }, x + c + r2, b - r2 * 2);
        if (lv >= 2) glyph(p, ['LaS', 'LaS', 'LdS'], wall, x + 6, b);
      } };
    }
    // the Iberians' and Illyrians': a stone shrine on the high place; II on a terrace; III a bigger one
    if (lv === 1) return G1(['.rR.', 'rRRD', 'LkMS']);
    if (lv === 2) return G1(['..rRD.', '.rrRDD', '.LkMMS', 'lmmmms'], { l: lit(pal.sl, 0.1), m: pal.sm, s: pal.sd });
    return G1(['...rRD...', '..rrRDD..', '.rrrRDDD.', '.LkLkMMS.', 'llmmmmmss'], { l: lit(pal.sl, 0.1), m: pal.sm, s: pal.sd });
  }

  // ── the horses: a stable and its paddock of posts, a wattle pen, the walled stud, a herd loose, camels ──
  function stable(p, kind, x0, y0, w, h, pal, style) {
    const b = y0 + h - 1, W = p.W;
    const fenceDots = (xa, xb, y) => { for (let xx = xa; xx <= xb; xx += 2) if (p.land(xx, y)) { p.setUp(y * W + xx, POST); if (p.land(xx, y - 1)) p.setUp((y - 1) * W + xx, WOOD); } };
    if (kind === 'paddock' || kind === 'stud') {
      glyph(p, kind === 'stud' ? ['LLLMMMS', 'LLdMdMS'] : ['.rrRRDD', 'rrrRRDD', 'LLdMdMS'], roofPal(pal), x0, b);
      const px0 = x0 + 8, px1 = x0 + w - 1;
      for (let yy = b - 4; yy <= b; yy++) for (let xx = px0; xx <= px1; xx++) if (p.land(xx, yy)) { const i = yy * W + xx; p.set(i, mix(p.ground(i), [150, 176, 90], 0.25)); }
      fenceDots(px0, px1, b - 4);
      horse(p, px0 + 1, b - 1, HORSES[0], false); horse(p, px0 + 3, b, HORSES[2], true);
      if (kind === 'stud') horse(p, px0 + 2, b - 2, HORSES[3], false);
      fenceDots(px0, px1, b + 1);
      for (const yy of [b - 2, b]) if (p.land(px1, yy)) p.setUp(yy * W + px1, POST);
    } else if (kind === 'pen') {
      pen(p, x0, b, w - 5, h - 1);
      horse(p, x0 + 2, b - 2, HORSES[0], false); horse(p, x0 + 4, b - 1, HORSES[1], true);
      glyph(p, ['.rR.', 'rRRD', 'LdMS'], roofPal(pal), x0 + w - 4, b);
    } else if (kind === 'herd') {
      for (let n = 0; n < 7; n++) horse(p, x0 + Math.round(hash(n, x0) * (w - 4)), y0 + 3 + Math.round(hash(y0, n) * (h - 4)), HORSES[n % 4], hash(n, 7) < 0.5);
      glyph(p, style === 'numidian' ? ['.ss.', 'smmd', 'mHmd'] : TENT, { s: pal.wl, m: pal.wm, d: pal.ws, H: HOLE, a: pal.wl, b: pal.wm, c: pal.ws }, x0 + w - 4, b);
    } else if (kind === 'small') {                                  // no room for more: the stable, a horse and a post by it
      glyph(p, ['.rrRD', 'rrRRD', 'LdMMS'], roofPal(pal), x0, b);
      horse(p, x0 + 6, b, HORSES[0], false);
      if (p.land(x0 + 9, b)) { p.setUp(b * W + x0 + 9, POST); if (p.land(x0 + 9, b - 1)) p.setUp((b - 1) * W + x0 + 9, WOOD); }
    } else if (kind === 'camels') {
      for (let n = 0; n < 4; n++) camel(p, x0 + Math.round(hash(n, x0) * (w - 5)), y0 + 3 + Math.round(hash(y0, n) * (h - 4)), hash(n, 7) < 0.5);
      glyph(p, ['.aaaa.', 'aabbaa', 'ab.dba'], { a: pal.wl, b: pal.wm, d: HOLE }, x0, b);
    }
  }

  // ── the trade post beside its road: an inn and a cart, a caravanserai and a camel, a market, a traders' camp ──
  function trade(p, kind, x0, y0, side, pal, small, style) {
    const rows = small ? (HOUSES[style] || HOUSES.roman) : TRADE_ROWS[kind], w = rows[0].length, h = rows.length;   // small: the house alone
    const pl = Object.assign(roofPal(pal), { p: WOOD, P: POST, b: pal.rl, k: POST });
    if (kind === 'camp') Object.assign(pl, { a: pal.wl, b: pal.wm });
    glyph(p, rows, pl, x0, y0 + h - 1);
    const sx = x0 + (side > 0 ? -2 : w + 1), sy = y0 + h - 1;
    if (kind === 'mansio') glyph(p, ['ww.', 'kwk'], { w: WOOD, k: HOLE }, sx - (side > 0 ? 1 : 0), sy, true);
    if (kind === 'caravanserai') camel(p, sx - (side > 0 ? 2 : 0), sy, side > 0);
  }

  // ── the waterworks (w: what the layout found) ──
  function waterworks(p, w, pal) {
    const W = p.W, sL = pal.sl, sM = pal.sm, sD = pal.sd;
    if (w.kind === 'arcade') {
      // Rome: the channel leaves the hill at the ground and strides out on arches as the land falls away, highest over
      // a valley; seen side-on where it runs east–west, its arches' faces on its east side where it runs north–south
      for (const [x, y, hh, s2, flat] of w.way) {
        const i = y * W + x, pier = s2 % 2 === 0;
        if (!flat) {
          p.setUp(i, sL);
          if (p.land(x + 1, y)) { if (pier || hh < 1) p.setUp(i + 1, sD); else p.set(i + 1, shade(p.cur(i + 1), 0.55)); }
          if (hh >= 2 && p.land(x + 2, y)) p.set(i + 2, shade(p.cur(i + 2), 0.75));
          continue;
        }
        for (let j = 1; j <= hh; j++) if (p.land(x, y - j) && (pier || j === hh)) p.setUp((y - j) * W + x, pier ? (j === hh ? sL : sM) : sL);
        if (p.land(x, y - hh - 1)) p.setUp((y - hh - 1) * W + x, sL);
        if (pier) p.setUp(i, sD); else if (!w.river.has(i)) p.set(i, shade(p.cur(i), 0.7));
        if (p.land(x + 1, y)) p.set(i + 1, shade(p.cur(i + 1), 0.72));
      }
    } else if (w.kind === 'conduit') {
      // the Greeks: a buried conduit — its trench a shade darker, a manhole every 4 px — to a fountain house
      w.way.forEach(([x, y], s) => { const i = y * W + x; p.set(i, s % 4 === 0 ? pal.wl : shade(p.cur(i), 0.86)); });
      if (w.at) glyph(p, ['.rRD.', 'rrRDD', 'LdLdS', 'LwwwS'], roofPal(pal, { w: WATER }), w.at[0], w.at[1] + 3);
    } else if (w.kind === 'qanat') {
      // Parthia, the Caucasus: a qanat — a line of shafts, each a ring of spoil round its dark mouth — to a walled garden
      w.way.forEach(([x, y], s) => { if (s % 5 === 0) { const g0 = p.ground(y * W + x); glyph(p, ['.l.', 'lhs', '.s.'], { l: lit(g0, 0.4), s: shade(g0, 0.78), h: HOLE }, x - 1, y + 1, true, true); } });
      if (w.at) {
        const [x0, y0] = w.at;
        for (let yy = 0; yy < 7; yy++) for (let xx = 0; xx < 9; xx++) {
          if (!p.land(x0 + xx, y0 + yy)) continue;
          const i = (y0 + yy) * W + x0 + xx, edge = yy === 0 || yy === 6 || xx === 0 || xx === 8;
          if (edge) p.setUp(i, yy === 0 || xx === 0 ? pal.wl : pal.ws);
          else if (xx === 4 || yy === 3) p.set(i, WATER);
          else p.set(i, (xx + yy) % 2 ? [74, 140, 56] : [100, 162, 66]);
        }
      }
    } else if (w.kind === 'cisterns') {
      // Carthage, the Iberians, the Numidians, Arabia: vaulted cisterns side by side on the town's high side
      for (let c = 0; c < 3; c++) glyph(p, ['lllmd', 'lmmmd'], { l: lit(sL, 0.1), m: sM, d: sD }, w.at[0], w.at[1] + c * 2);
    } else if (w.kind === 'canals') {
      // Egypt: a basin off the river, a shaduf by it
      const g0 = p.ground(w.at[1] * W + w.at[0]);
      glyph(p, ['lllll', 'lwwwl', 'lwwws', 'sssss'], { l: lit(g0, 0.3), s: shade(g0, 0.75), w: WATER }, w.at[0], w.at[1] + 3, true, true);
      glyph(p, ['p..', '.p.', 'kPk'], { p: WOOD, P: POST, k: [90, 70, 50] }, w.at[0] + 5, w.at[1] + 2, true);
    } else if (w.kind === 'mill') {
      // the Gauls, Germans, Dacians, Illyrians: a water mill on the river, its wheel in the stream
      const [x, y, hx] = w.at;
      glyph(p, ['.rR.', 'rRRD', 'LdMS'], roofPal(pal), hx, y);
      glyph(p, ['w.w', '.W.', 'w.w'], { w: [92, 64, 38], W: [150, 108, 64] }, x - 1, y + 1, true);
    } else if (w.kind === 'well') {
      glyph(p, ['p.p', 'sws', 'sss'], { p: WOOD, s: sL, w: HOLE }, w.at[0], w.at[1] + 2);
    } else if (w.kind === 'wells') {
      for (const [x, y] of w.ats) { glyph(p, ['.sss.', 'swhs.', '.sss.'], { s: sL, w: WATER, h: HOLE }, x, y + 2); glyph(p, ['tttt'], { t: WOOD }, x + 1, y + 3, true); }
    }
  }

  II.mapLandArt = {
    FIELDS, TEMPLE, WATERWORKS, STABLE, STABLE_SIZE, TRADE, TRADE_ROWS, HOUSES, TENT, WORKED, HOMES,
    hash, bay, mod, mix, shade, lit,
    fields, house, mine, temple, stable, trade, waterworks,
  };
})();

;
// js/map-land.js
// ─────────────────────────────────────────────────────────────────────────────
// map-land.js — the land round each town worked, its buildings out on it (docs/features/Implemented/land-buildings.md).
// II.mapLand.
//
// Every explored town works the land round it, more with each tier; a farm makes its fields half as big again (I) or
// twice (II, irrigated); a mine, temple, waterworks, stable or trade post stands as its own piece once built. Each is
// read from the map, never pasted on it:
//   • where — the fields grow from the town over its flattest open land, a river's banks first (never into the woods, up
//     the hills, onto the coast's edge, across a wall's foot); a mine at the foot of the region's high ground, a
//     sanctuary on its high place (a Greek one on a headland, a Gaulish one in the woods, an Egyptian one by the river),
//     the waterworks from the high ground down to the town, the horses on open grass, the trade post out on its road;
//   • what grows — the land's climate (the north, the Mediterranean south, the desert past its green coast);
//   • how it is worked and built — the town's people (TOWN_CULTURES' styles; the painters, map-land-art.js);
//   • the season — the ground's (II.mapTerrain); raided — while an army at war with the owner stands in the region or
//     besieges its town, where the player can see it: the fields burn.
// Two layers on the art grid as tiles (II.mapTiles): the ground's works, drawn by map.js right after the ground (under
// the owners' fills); the buildings and beasts, drawn just before the towns (and by map-hover.js over a hover).
// A town's layout is worked out once and kept until its tier, buildings, owner or shape changes; its colours again on
// the season or a raid; only the squares it touches are painted again. It keeps off the towns (2 px round), their
// harbours, the roads' routes (ROAD_ROUTES, built or not) and the name chips at their biggest (a phone's), so nothing
// moves with the window and no town's name hides its land. The hosts and the battle marks keep off the buildings (blocks()).
// The countryside's hamlets (map-land-country.js) are laid out and painted in the same bake, into the same layers.
// The living map's changes (map-fx-changes.js) hold it with the rest of the map's stack: fxData / dropPrev.
// Loads after map-land-art.js and map-harbours.js, before map.js; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, N = W * H, S = MAP_ART_SCALE;
  const A = II.mapLandArt, hash = A.hash, mod = A.mod;
  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const NONE = -2147483648;
  // a chip's art size at a phone's (cityLabelScale's) as a share of its unscaled size and the art grid's width
  const CHIP_REF = 2.6e-4;

  // ── the ground's data, read once (the same in every season) ──
  function b64(s) { const bin = atob(s), o = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i); return o; }
  function fillRing(pts, out, val) {
    const n = pts.length / 2;
    let y0 = H, y1 = 0;
    for (let k = 0; k < n; k++) { y0 = Math.min(y0, pts[k * 2 + 1]); y1 = Math.max(y1, pts[k * 2 + 1]); }
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y++) {
      const sy = y + 0.5, xs = [];
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const ax = pts[j * 2], ay = pts[j * 2 + 1], bx = pts[i * 2], by = pts[i * 2 + 1];
        if ((ay > sy) !== (by > sy)) xs.push(ax + (sy - ay) / (by - ay) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) out.fill(val, y * W + Math.max(0, Math.ceil(xs[k] - 0.5)), y * W + Math.max(0, Math.min(W, Math.ceil(xs[k + 1] - 0.5))));
    }
  }
  // chamfer distance (5, 7: ≈ 1, √2) to the nearest px where target(i), in whole px to 255 (in steps: a band of rows each)
  function* dist8(target) {
    const d = new Uint16Array(N), BAND = 96;
    for (let i = 0; i < N; i++) d[i] = target(i) ? 0 : 65535;
    yield;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x; let v = d[i];
        if (x > 0 && d[i - 1] + 5 < v) v = d[i - 1] + 5;
        if (y > 0) { if (d[i - W] + 5 < v) v = d[i - W] + 5; if (x > 0 && d[i - W - 1] + 7 < v) v = d[i - W - 1] + 7; if (x < W - 1 && d[i - W + 1] + 7 < v) v = d[i - W + 1] + 7; }
        d[i] = v;
      }
      if (y % BAND === BAND - 1) yield;
    }
    for (let y = H - 1; y >= 0; y--) {
      for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x; let v = d[i];
        if (x < W - 1 && d[i + 1] + 5 < v) v = d[i + 1] + 5;
        if (y < H - 1) { if (d[i + W] + 5 < v) v = d[i + W] + 5; if (x < W - 1 && d[i + W + 1] + 7 < v) v = d[i + W + 1] + 7; if (x > 0 && d[i + W - 1] + 7 < v) v = d[i + W - 1] + 7; }
        d[i] = v;
      }
      if (y % BAND === 0) yield;
    }
    const o = new Uint8Array(N);
    for (let i = 0; i < N; i++) o[i] = Math.min(255, Math.floor(d[i] / 5));
    return o;
  }
  const bitsOn = (b, i) => { b[i >> 3] |= 1 << (i & 7); }, bitIs = (b, i) => (b[i >> 3] >> (i & 7)) & 1;
  let _L = null, _Ljob = null;
  // the land's fixed data (the ground's classes, biomes, ranges, rivers, the roads' routes, the distances to the rivers,
  // the walls and the sea), worked out once: at once when asked, or made ahead in the browser's idle time (warm) — it
  // was ~0.3 s in the frame a new campaign's dive came down (2026-12-04)
  function landData() {
    if (_L) return _L;
    if (!II.mapTerrain.classes() || typeof MAP_GROUND === 'undefined') return null;
    const it = (_Ljob && _Ljob.it) || landSteps();
    _Ljob = null;
    let r; do r = it.next(); while (!r.done);
    return _L;
  }
  function warm() {
    if (_L || _Ljob || !II.mapTerrain.classes() || typeof MAP_GROUND === 'undefined') return;
    const job = _Ljob = { it: landSteps() };
    const idle = fn => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(() => fn(null), 50));
    const step = deadline => {
      if (_Ljob !== job) return;                                     // taken over (landData) or done
      if (II.map && II.map.moving && II.map.moving()) { setTimeout(() => idle(step), 250); return; }
      const end = performance.now() + (deadline && !deadline.didTimeout ? Math.max(2, Math.min(8, deadline.timeRemaining() - 1)) : 4);
      let r;
      do r = job.it.next(); while (!r.done && performance.now() < end);
      if (r.done) _Ljob = null; else idle(step);
    };
    idle(step);
  }
  function* landSteps() {
    const cls = II.mapTerrain.classes();
    const g = MAP_GROUND;
    const biome = g.biome ? II.mapTerrain._decodeRuns(g.biome) : new Uint8Array(N);
    const GT = b64(g.tone), GF = b64(g.forest), GR = b64(g.relief);
    const gs = (arr, x, y) => {
      const fx = (x + 0.5) / g.cell - 0.5, fy = (y + 0.5) / g.cell - 0.5;
      const x0 = Math.max(0, Math.min(g.gw - 1, Math.floor(fx))), y0 = Math.max(0, Math.min(g.gh - 1, Math.floor(fy)));
      const x1 = Math.min(g.gw - 1, x0 + 1), y1 = Math.min(g.gh - 1, y0 + 1), tx = clamp01(fx - x0), ty = clamp01(fy - y0);
      const a = arr[y0 * g.gw + x0], b = arr[y0 * g.gw + x1], c = arr[y1 * g.gw + x0], d = arr[y1 * g.gw + x1];
      return (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty) / 255;
    };
    const rk = new Uint8Array(N);                                   // 1 mountains, 2 hills, 3 sand sea
    g.ranges.forEach(r => { if (r.k !== 'm') fillRing(r.pts, rk, r.k === 'h' ? 2 : 3); });
    g.ranges.forEach(r => { if (r.k === 'm') fillRing(r.pts, rk, 1); });
    const riv = new Uint8Array(N);                                  // the rivers' px, as the bake draws them
    g.rivers.forEach(r => {
      const p = r.pts, n = p.length / 2, lo = -((r.w - 1) >> 1), hi = r.w >> 1;
      const plot = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H && cls[y * W + x] !== 0) riv[y * W + x] = 1; };
      for (let k = 1; k < n; k++) {
        let x0 = p[k * 2 - 2], y0 = p[k * 2 - 1]; const x1 = p[k * 2], y1 = p[k * 2 + 1];
        const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, steep = dx < -dy;
        let err = dx + dy;
        for (;;) {
          for (let d = lo; d <= hi; d++) { if (steep) plot(x0 + d, y0); else plot(x0, y0 + d); }
          if (x0 === x1 && y0 === y1) break;
          const e2 = 2 * err;
          if (e2 >= dy) { err += dy; x0 += sx; }
          if (e2 <= dx) { err += dx; y0 += sy; }
        }
      }
    });
    // the roads' routes, built or not (ROAD_ROUTES), a px either side: crossed by the fields, never built on
    const road = new Uint8Array((N + 7) >> 3), routes = [];
    if (typeof ROAD_ROUTES !== 'undefined') for (const rt of ROAD_ROUTES) {
      if (rt[6]) continue;                                    // a hidden route draws nothing to keep off
      const f = rt[5], pts = [];
      for (let i = 0; i < f.length; i += 2) pts.push([f[i], f[i + 1]]);
      routes.push({ a: rt[0], b: rt[1], pts });
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
        for (let s = 0; s <= l; s++) {
          const x = Math.round(ax + (bx - ax) * s / l), y = Math.round(ay + (by - ay) * s / l);
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) bitsOn(road, Y * W + X); }
        }
      }
    }
    yield;
    const dRiv = yield* dist8(i => riv[i] === 1), dWall = yield* dist8(i => cls[i] === 2), dSea = yield* dist8(i => cls[i] === 0);
    _L = { cls, biome, GT, GF, GR, gs, rk, riv, road, routes, dRiv, dWall, dSea };
  }
  // made ahead once the ground is there (map-terrain.js: its file, or its bake)
  (function warmWhenReady() {
    const later = () => (typeof requestIdleCallback === 'function' ? requestIdleCallback(warmWhenReady, { timeout: 3000 }) : setTimeout(warmWhenReady, 500));
    if (_L) return;
    // (the 3D map has its own land: this one's ~0.4 s of every launch is left till the 2D map is chosen)
    if (document.readyState !== 'complete' || (II.map3d && II.map3d.wanted && II.map3d.wanted() && II.map3d.supported() && !II.map3d.failed())) { setTimeout(warmWhenReady, 3000); return; }
    if (II.mapTerrain && II.mapTerrain.classes && II.mapTerrain.classes() && typeof MAP_GROUND !== 'undefined') warm(); else later();
  })();
  // how high and rough the land stands at a px (0 the plain, 1 the foot of a wall or a range's heart); how wooded
  const highAt = (L, x, y, i) => clamp01((L.gs(L.GR, x, y) - 0.3) * 1.5 + (L.rk[i] === 1 ? 0.5 : L.rk[i] === 2 ? 0.3 : 0) + (L.dWall[i] < 12 ? (12 - L.dWall[i]) * 0.045 : 0));
  const woodAt = (L, x, y, i) => clamp01(L.gs(L.GF, x, y) * 1.1 + (L.biome[i] === 2 ? 0.25 : 0));
  // the climate the land has: the desert (past the bake's green strip along its coast), the Mediterranean south, the north
  function climateAt(L, x, y, i) {
    if (L.biome[i] === 3 && L.dSea[i] > 24) return 'desert';
    const lat = y / S, tone = L.gs(L.GT, x, y);
    return lat > 420 || (lat > 370 && tone > 0.45) ? 'med' : 'north';
  }

  // who works the land: the town's style (map-towns.js)
  const styleOf = (own, r) => townStyleOf(own, r);   // (utils.js)
  const palOf = st => (II.mapTowns.STYLES[st] || II.mapTowns.STYLES.roman).p;
  const nodeArt = r => [Math.round((r.fx + (typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0)) * W), Math.round((r.fy + (typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0)) * H)];

  // a small binary max-heap of [score, i]
  function heap() {
    const a = [];
    return {
      size: () => a.length,
      push(s, i) { a.push([s, i]); let k = a.length - 1; while (k) { const p = (k - 1) >> 1; if (a[p][0] >= a[k][0]) break; [a[p], a[k]] = [a[k], a[p]]; k = p; } },
      pop() {
        const top = a[0], last = a.pop();
        if (a.length) { a[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < a.length && a[l][0] > a[m][0]) m = l; if (r < a.length && a[r][0] > a[m][0]) m = r; if (m === k) break; [a[m], a[k]] = [a[k], a[m]]; k = m; } }
        return top;
      },
    };
  }

  // ── what nothing of the land takes, for this bake: the towns (2 px round), their harbours; the name chips at their
  // biggest (the buildings only) ──
  function statics(g) {
    const block = new Uint8Array((N + 7) >> 3), chip = new Uint8Array((N + 7) >> 3);
    const fill = (b, bx) => { for (let y = Math.max(0, bx[1]); y <= Math.min(H - 1, bx[3]); y++) for (let x = Math.max(0, bx[0]); x <= Math.min(W - 1, bx[2]); x++) bitsOn(b, y * W + x); };
    for (const r of G.regions) {
      if (!r || r.isSea) continue;
      const tb = II.mapTowns.box(r.id);
      if (tb) fill(block, [tb[0] - 2, tb[1] - 2, tb[2] + 2, tb[3] + 2]);
      const hb = II.mapHarbours && II.mapHarbours.boxOf ? II.mapHarbours.boxOf(r.id) : null;
      if (hb && hb.box) fill(block, [hb.box[0] - 1, hb.box[1] - 1, hb.box[2] + 1, hb.box[3] + 1]);
    }
    const sc = typeof cityLabelScale === 'function' ? cityLabelScale() : 1;
    if (typeof _stableCityLabelAnchor === 'function' && typeof _measureLabelChipForLayout === 'function' && imgDrawW) {
      for (const r of G.regions) {
        if (!r || r.isSea) continue;
        const a = _stableCityLabelAnchor(r.id);
        if (!a) continue;
        const m = _measureLabelChipForLayout(mapCtx, r), k = W * CHIP_REF / sc;
        const ax = (a.x - imgOffsetX) * W / imgDrawW, ay = (a.y - imgOffsetY) * H / imgDrawH, hw = m.chipW * k / 2 + 1, hh = m.chipH * k / 2 + 1;
        fill(chip, [Math.floor(ax - hw), Math.floor(ay - hh), Math.ceil(ax + hw), Math.ceil(ay + hh)]);
      }
    }
    return { block, chip, g };
  }

  // ── a town's layout: where its fields and buildings go (no colour) ──
  function layoutTown(r, k, L, ST) {
    const g = ST.g, cls = L.cls, tb = II.mapTowns.box(r.id), b = r.buildings || {};
    const st = styleOf(r.owner, r), tier = Math.max(1, Math.min(5, r.tier || 1)), farm = Number(b.farm) || 0;
    const [nx, ny] = nodeArt(r), cx = (tb[0] + tb[2]) >> 1, cy = (tb[1] + tb[3]) >> 1, rad = Math.max(tb[2] - tb[0], tb[3] - tb[1]) / 2;
    const inGrid = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    const own = i => g.map[i] === k && (cls[i] === 1 || cls[i] === 3);
    const roadAt = i => bitIs(L.road, i);
    // the region's window round the town, and what is barred in it
    const R0 = 64 * S, gb = g.box[k];
    const wx0 = Math.max(0, gb[0], cx - R0 * 1.6 | 0), wy0 = Math.max(0, gb[1], cy - R0 * 1.6 | 0);
    const wx1 = Math.min(W - 1, gb[2], cx + R0 * 1.6 | 0), wy1 = Math.min(H - 1, gb[3], cy + R0 * 1.6 | 0);
    const ww = wx1 - wx0 + 1, wh = wy1 - wy0 + 1;
    const at = (x, y) => (y - wy0) * ww + (x - wx0);
    const inWin = (x, y) => x >= wx0 && y >= wy0 && x <= wx1 && y <= wy1;
    const busy = new Uint8Array(ww * wh);                           // towns, harbours (and, as they are placed, the land's buildings)
    for (let y = wy0; y <= wy1; y++) for (let x = wx0; x <= wx1; x++) if (bitIs(ST.block, y * W + x)) busy[at(x, y)] = 1;
    const chipAt = i => bitIs(ST.chip, i) === 1;
    const T = { id: r.id, k, style: st, tier, farm, pal: palOf(st), pieces: [], blocks: [], box: [tb[0], tb[1], tb[2], tb[3]] };
    const grow = (x0, y0, x1, y1) => { T.box[0] = Math.min(T.box[0], x0); T.box[1] = Math.min(T.box[1], y0); T.box[2] = Math.max(T.box[2], x1); T.box[3] = Math.max(T.box[3], y1); };

    // ── the fields: grown from the town over its best land ──
    let layout = A.FIELDS[st] || 'patch';
    const climate = climateAt(L, cx, cy, cy * W + cx);
    const deep = climate === 'desert' || (() => { let d = 0; for (let a = 0; a < 16; a++) { const x = Math.round(cx + Math.cos(a / 8 * Math.PI) * 14 * S), y = Math.round(cy + Math.sin(a / 8 * Math.PI) * 14 * S); if (inGrid(x, y) && climateAt(L, x, y, y * W + x) === 'desert') d++; } return d >= 6; })();
    let nearRiv = 255;
    for (let y = tb[1] - 12 * S; y <= tb[3] + 12 * S; y += 2) for (let x = tb[0] - 12 * S; x <= tb[2] + 12 * S; x += 2) if (inGrid(x, y)) nearRiv = Math.min(nearRiv, L.dRiv[y * W + x]);
    if (layout !== 'pasture' && deep) layout = nearRiv <= 3 ? 'strips' : 'gardens';
    if (layout === 'strips' && nearRiv > 3) layout = 'gardens';
    const target = A.WORKED[tier] * (farm >= 2 ? 2 : farm ? 1.5 : 1) * (layout === 'pasture' ? 1.5 : 1);
    const woody = !!(II.mapTowns.STYLES[st] || {}).wood;
    let steep = false, plain = false;
    const suit = (x, y, i) => {
      if (!inWin(x, y) || !own(i) || busy[at(x, y)] || chipAt(i) || L.riv[i] || L.dSea[i] < 2 || L.dWall[i] < 2) return -9;
      if (plain) return 0.5;                                        // the last resort: any free land of its own
      const hi = highAt(L, x, y, i), wd = woodAt(L, x, y, i);
      if (layout === 'strips' || (layout === 'gardens' && L.biome[i] === 3)) {
        const wet = layout === 'strips' ? clamp01(1 - L.dRiv[i] / (14 * S)) : 1;
        return wet <= 0 ? -9 : 0.4 + wet - hi;
      }
      const slope = (layout === 'patch' || steep) ? 0.75 : 1.4;
      return 1 - slope * hi - (woody ? 0.55 : 1) * wd + (L.dRiv[i] < 8 * S ? 0.25 * (1 - L.dRiv[i] / (8 * S)) : 0);
    };
    const F = new Set();
    const dBox = (x, y) => Math.hypot(Math.max(tb[0] - x, 0, x - tb[2]), Math.max(tb[1] - y, 0, y - tb[3]));
    const growFields = () => {
      F.clear();
      const hp = heap(), seen = new Set(), cands = [], floor = steep ? 0.02 : 0.15;
      // the spots to start from: beside the town; further out where the sea, a harbour or the name fill that ring
      for (const reach of [9, 18, 28]) {
        for (let y = tb[1] - reach; y <= tb[3] + reach; y++) for (let x = tb[0] - reach; x <= tb[2] + reach; x++) {
          if (!inGrid(x, y)) continue;
          const d = dBox(x, y);
          if (d < 2.5 || d > reach) continue;
          const i = y * W + x, sc = suit(x, y, i);
          if (sc > floor) cands.push([sc - 0.03 * d, x, y, i]);
        }
        if (cands.length >= 6) break;
        cands.length = 0;
      }
      cands.sort((a, c) => c[0] - a[0] || a[3] - c[3]);
      const seeds = [];
      for (const c of cands) {
        if (seeds.length >= 3 || (seeds.length && c[0] < seeds[0][0] - 0.25)) break;
        if (seeds.some(q => Math.hypot(q[1] - c[1], q[2] - c[2]) < 12)) continue;
        seeds.push(c);
      }
      for (const c of seeds) { hp.push(c[0], c[3]); seen.add(c[3]); }
      T.why = { cands: cands.length, seeds: seeds.length, target: Math.round(target), layout, steep, plain };
      let tilled = 0;
      while (hp.size() && tilled < target) {
        const [, i] = hp.pop(), x = i % W, y = (i / W) | 0;
        F.add(i);
        if (!roadAt(i) && !L.riv[i] && !chipAt(i)) tilled++;        // a road, a river or a town's name crossed is not tilled land
        for (const j of [i - 1, i + 1, i - W, i + W]) {
          if (seen.has(j)) continue;
          seen.add(j);
          const X = j % W, Y = (j / W) | 0;
          if (!inGrid(X, Y) || Math.abs(X - x) > 1 || !inWin(X, Y)) continue;
          if ((roadAt(j) || L.riv[j] || chipAt(j)) && g.map[j] === k && (L.cls[j] === 1 || L.cls[j] === 3 || L.riv[j])) { hp.push(0.2 - 0.03 * dBox(X, Y), j); continue; }
          const s = suit(X, Y, j);
          if (s > floor) hp.push(s - 0.03 * dBox(X, Y) + (hash(X >> 2, Y >> 2) - 0.5) * 0.35, j);
        }
      }
      for (const i of [...F]) if (roadAt(i) || L.riv[i] || chipAt(i)) F.delete(i);
    };
    growFields();
    if (F.size < target * 0.4 && layout !== 'strips') { steep = true; if (layout === 'grid' || layout === 'hedged') layout = 'patch'; growFields(); }
    if (F.size < target * 0.4) { plain = true; growFields(); }       // hills and woods all round: whatever free land it has
    T.fields = F.size ? partition(T, F, layout, climate, st, nx, ny, cx, cy, L, k, tier, farm, own, roadAt, busy, at, inWin) : null;
    if (T.fields) { const fb = T.fields.box; grow(fb[0] - 1, fb[1] - 6, fb[2] + 2, fb[3] + 2); }
    for (const i of F) busy[at(i % W, (i / W) | 0)] |= 2;             // 2: fields (a building may stand there last)
    if (T.fields) for (const [x, b2] of T.fields.homes) { const rows = A.HOUSES[st] || A.HOUSES.roman; claim(x - 1, b2 - rows.length, rows[0].length + 2, rows.length + 2); }

    // ── the buildings: each on its own kind of ground ──
    function claim(x0, y0, w, h) {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (inWin(x, y)) busy[at(x, y)] |= 1;
      T.blocks.push([x0, y0, x0 + w - 1, y0 + h - 1]);
      grow(x0 - 1, y0 - 1, x0 + w + 1, y0 + h + 1);
    }
    // the best top-left for a w × h box (and `ring` px round it free), scored by score(x, y, i, d) at its foot's
    // middle; tried as asked, then further out, then over the fields, then with no ring round it
    let fixed = null, sat = null;                                  // the town's fixed barriers (made at the first site); one table
    function site(w, h, score, opts) {
      opts = opts || {};
      const ring = opts.ring == null ? 1 : opts.ring, minGap = opts.minGap == null ? 5 : opts.minGap;
      const passes = [[opts.reach || R0, false, ring], [(opts.reach || R0) * 1.5, false, ring], [(opts.reach || R0) * 1.5, true, ring], [(opts.reach || R0) * 1.5, true, 0]];
      // the barred px as a summed-area table (this pass's): the town's fixed barriers and what is placed so far
      if (!fixed) {
        fixed = new Uint8Array(ww * wh);
        for (let y = 0; y < wh; y++) for (let x = 0; x < ww; x++) {
          const i = (y + wy0) * W + x + wx0;
          fixed[y * ww + x] = !own(i) || roadAt(i) || L.riv[i] || L.dSea[i] < 2 || L.dWall[i] < 1 || chipAt(i) ? 1 : 0;
        }
      }
      for (const [reach, overFields, rg] of passes) {
        if (!sat) sat = new Int32Array((ww + 1) * (wh + 1));
        const keep = overFields ? 1 : 3;
        for (let y = 0; y < wh; y++) {
          let row = 0;
          for (let x = 0; x < ww; x++) {
            const q = y * ww + x;
            row += fixed[q] || (busy[q] & keep) ? 1 : 0;
            sat[(y + 1) * (ww + 1) + x + 1] = sat[y * (ww + 1) + x + 1] + row;
          }
        }
        const sum = (x0, y0, x1, y1) => sat[(y1 + 1) * (ww + 1) + x1 + 1] - sat[y0 * (ww + 1) + x1 + 1] - sat[(y1 + 1) * (ww + 1) + x0] + sat[y0 * (ww + 1) + x0];
        let best = null, bs = -1e9;
        const r2 = reach * reach, g2 = (rad + minGap) * (rad + minGap), pen = overFields ? 0.5 : 0;
        const tryAt = (x0, y0) => {
          const bx0 = x0 - rg, by0 = y0 - rg, bx1 = x0 + w - 1 + rg, by1 = y0 + h - 1 + rg;
          if (bx0 < wx0 || by0 < wy0 || bx1 > wx1 || by1 > wy1) return;
          const fx = x0 + (w >> 1), fy = y0 + h - 1, dd = (fx - cx) * (fx - cx) + (fy - cy) * (fy - cy);
          if (dd > r2 || dd < g2) return;
          if (sum(bx0 - wx0, by0 - wy0, bx1 - wx0, by1 - wy0)) return;
          const sc = score(fx, fy, fy * W + fx, Math.sqrt(dd)) - pen;
          if (sc > bs) { bs = sc; best = [x0, y0]; }
        };
        // the spots whose box lies in the window: every other one, then each one round the best (all of them if the
        // coarse scan found none)
        const xa = Math.max(cx - reach, wx0 + rg), xb = Math.min(cx + reach, wx1 - w + 1 - rg), ya = Math.max(cy - reach, wy0 + rg), yb = Math.min(cy + reach, wy1 - h + 1 - rg);
        for (let y0 = ya; y0 <= yb; y0 += 2) for (let x0 = xa; x0 <= xb; x0 += 2) tryAt(x0, y0);
        if (best) { const [bx, by] = best; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) tryAt(bx + dx, by + dy); }
        else for (let y0 = ya; y0 <= yb; y0++) for (let x0 = xa + ((y0 - ya) % 2 ? 0 : 1); x0 <= xb; x0 += 2) tryAt(x0, y0);
        if (!best) for (let y0 = ya + 1; y0 <= yb; y0 += 2) for (let x0 = xa + 1; x0 <= xb; x0 += 2) tryAt(x0, y0);
        if (best) return best;
      }
      return null;
    }
    // a track from (x, y) toward the nearest route px within reach (else the town), its px on the region's free land
    function trackFrom(x, y, reach) {
      let tx = cx, ty = cy, bd = 1e9;
      for (let yy = y - reach; yy <= y + reach; yy++) for (let xx = x - reach; xx <= x + reach; xx++) {
        if (!inGrid(xx, yy) || !roadAt(yy * W + xx)) continue;
        const d = Math.hypot(xx - x, yy - y); if (d < bd) { bd = d; tx = xx; ty = yy; }
      }
      const n = Math.max(1, Math.round(Math.hypot(tx - x, ty - y))), pts = [];
      for (let s = 0; s <= n; s++) {
        const X = Math.round(x + (tx - x) * s / n), Y = Math.round(y + (ty - y) * s / n), i = Y * W + X;
        if (!inWin(X, Y) || roadAt(i) || (busy[at(X, Y)] & 1) || L.riv[i] || !own(i)) { if (s > 2) break; continue; }
        if (!pts.length || pts[pts.length - 1][0] !== X || pts[pts.length - 1][1] !== Y) pts.push([X, Y]);
      }
      if (pts.length) grow(Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1])) + 1);
      return pts;
    }

    if (b.mine > 0) {
      // at the foot of the high ground; a small one (7 × 5) where the full one (11 × 6) has no room
      const score = (x, y, i, d) => (L.dWall[i] <= 6 ? 2.2 - L.dWall[i] * 0.15 : 0) + highAt(L, x, y, i) * 1.6 + (L.rk[i] === 1 || L.rk[i] === 2 ? 0.3 : 0) - d / (40 * S);
      let small = false, s = site(11, 6, score, { minGap: 8 });
      if (!s) { small = true; s = site(7, 5, score, { minGap: 6 }); }
      if (s) {
        const w = small ? 7 : 11, h = small ? 5 : 6, adLeft = s[0] + (w >> 1) > cx, mouth = small ? (adLeft ? 1 : 4) : (adLeft ? 4 : 6);
        claim(s[0] - 1, s[1] - 1, w + 2, h + 2);
        T.pieces.push({ type: 'mine', x: s[0], b: s[1] + h - 1, adLeft, small, track: trackFrom(s[0] + mouth, s[1] + h, 18 * S) });
      }
    }
    if (b.temple > 0) {
      const lv = Math.max(1, Math.min(3, Number(b.temple) || 1)), kind = A.TEMPLE[st] || 'classical';
      const greek = st === 'hellenistic' || st === 'macedonian' || st === 'pontic';
      const cape = (x, y) => { let w = 0; for (let a = 0; a < 24; a++) for (const rr of [7, 12]) { const X = Math.round(x + Math.cos(a / 12 * Math.PI) * rr), Y = Math.round(y + Math.sin(a / 12 * Math.PI) * rr); if (inGrid(X, Y) && cls[Y * W + X] === 0) w++; } return w / 48; };
      const score = {
        classical: (x, y, i, d) => highAt(L, x, y, i) * 1.4 + (greek && L.dSea[i] < 14 ? clamp01(cape(x, y) * 2.2) * 1.4 : 0) - d / (45 * S),
        grove: (x, y, i, d) => woodAt(L, x, y, i) * 1.6 + highAt(L, x, y, i) * 0.3 - d / (50 * S),
        ring: (x, y, i, d) => highAt(L, x, y, i) * 1.6 - d / (60 * S),
        river: (x, y, i, d) => (L.dRiv[i] >= 2 && L.dRiv[i] <= 8 ? 1.5 : 0) - d / (40 * S),
        fire: (x, y, i, d) => highAt(L, x, y, i) * 1.5 - d / (50 * S),
        highplace: (x, y, i, d) => (L.dWall[i] <= 5 ? 1.5 : 0) + highAt(L, x, y, i) - d / (50 * S),
        kurgan: (x, y, i, d) => highAt(L, x, y, i) * 0.8 - Math.abs(d - 20 * S) / (40 * S),
        tumulus: (x, y, i, d) => highAt(L, x, y, i) - d / (50 * S),
        tophet: (x, y, i, d) => (L.dSea[i] < 10 * S ? 1 : 0) - d / (30 * S),
        shrine: (x, y, i, d) => highAt(L, x, y, i) * 1.4 - d / (45 * S),
      }[kind];
      // a smaller sanctuary if the region has no room for its level's
      for (let l2 = lv; l2 >= 1; l2--) {
        const T2 = A.temple(kind, l2, T.pal), s = site(T2.w, T2.h, score, { minGap: 7, ring: 2 });
        if (!s) continue;
        claim(s[0] - 2, s[1] - 2, T2.w + 4, T2.h + 4);
        const piece = { type: 'temple', kind, lv: l2, x: s[0], b: s[1] + T2.h - 1, t: {} };
        if (kind === 'classical' && l2 >= 2) piece.t.way = trackFrom(s[0] + 6, s[1] + T2.h, 26 * S);
        if (kind === 'river' && l2 >= 2) {                           // the avenue: down toward the river
          const av = [];
          let sx = s[0] + (l2 === 3 ? 2 : 0) + 3, sy = s[1] + T2.h;
          for (let n = 0; n < 10; n++) {
            const i = sy * W + sx;
            if (!inWin(sx, sy) || L.riv[i] || !own(i) || (busy[at(sx, sy)] & 1) || roadAt(i)) break;
            av.push([sx, sy]);
            const opts = [[0, 1], [1, 0], [-1, 0]].map(([dx, dy]) => [sx + dx, sy + dy]).filter(([X, Y]) => inGrid(X, Y));
            opts.sort((a, c) => L.dRiv[a[1] * W + a[0]] - L.dRiv[c[1] * W + c[0]]);
            [sx, sy] = opts[0];
          }
          piece.t.avenue = av;
          if (av.length) grow(Math.min(...av.map(p => p[0])) - 1, s[1], Math.max(...av.map(p => p[0])) + 1, Math.max(...av.map(p => p[1])) + 1);
        }
        T.pieces.push(piece);
        break;
      }
    }
    if (b.aqueduct > 0) waterworks(A.WATERWORKS[st] || 'arcade');
    if (b.stable > 0) {
      const score = (x, y, i, d) => (1 - woodAt(L, x, y, i)) + (1 - highAt(L, x, y, i)) * 0.8 - Math.abs(d - 18 * S) / (30 * S) + (L.dRiv[i] < 10 * S ? 0.2 : 0);
      let kind = A.STABLE[st] || 'paddock', sz = A.STABLE_SIZE[kind], s = site(sz[0], sz[1] + 1, score, { minGap: 6 });
      if (!s) { kind = 'small'; sz = A.STABLE_SIZE.small; s = site(sz[0], sz[1], score, { minGap: 4 }); }   // a stable, a horse by it
      if (s) { claim(s[0] - 1, s[1] - 1, sz[0] + 2, sz[1] + 3); T.pieces.push({ type: 'stable', kind, x0: s[0], y0: s[1], w: sz[0], h: sz[1] }); }
    }
    if (b.trade_post > 0) {
      const kind = A.TRADE[st] || 'mansio', rows = A.TRADE_ROWS[kind], w = rows[0].length, h = rows.length;
      let s = null, side = 1;
      for (const rt of L.routes) {                                  // beside one of its roads, 60–88 % of the way to the border
        if (s || (rt.a !== r.id && rt.b !== r.id)) continue;
        const pts = rt.b === r.id ? rt.pts.slice().reverse() : rt.pts, walk = [];
        for (let i = 1; i < pts.length; i++) {
          const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay);
          let left = false;
          for (let q = 0; q < l; q++) { const x = Math.round(ax + (bx - ax) * q / l), y = Math.round(ay + (by - ay) * q / l); if (g.map[y * W + x] !== k) { left = true; break; } walk.push([x, y, (bx - ax) / l, (by - ay) / l]); }
          if (left) break;
        }
        for (let q = Math.floor(walk.length * 0.6); q < walk.length * 0.88 && !s; q++) {
          const [x, y, ux, uy] = walk[q];
          for (const off of [4, -4, 5, -5, 6, -6]) {
            const x0 = Math.round(x - uy * off - w / 2), y0 = Math.round(y + ux * off - h / 2);
            let ok = true;
            for (let yy = y0 - 1; yy <= y0 + h && ok; yy++) for (let xx = x0 - 3; xx <= x0 + w + 2 && ok; xx++) { const i = yy * W + xx; if (!inWin(xx, yy) || !own(i) || (busy[at(xx, yy)] & 3) || roadAt(i) || L.riv[i] || chipAt(i)) ok = false; }
            if (ok) { s = [x0, y0]; side = off; break; }
          }
        }
      }
      if (!s) s = site(w + 4, h, (x, y, i, d) => -d, { minGap: 6 });   // no room on a road: near the town
      let small = false;
      if (!s) { const hr = A.HOUSES[st] || A.HOUSES.roman; s = site(hr[0].length + 4, hr.length, (x, y, i, d) => -d, { minGap: 4 }); small = !!s; }   // the house alone
      if (s) { claim(s[0] - 3, s[1] - 1, w + 6, h + 2); T.pieces.push({ type: 'trade', kind, x0: s[0] + (small ? 2 : 0), y0: s[1], side, small }); }
    }

    function waterworks(kind) {
      // the source: the region's nearest high ground, far enough from the town, its way down on the region's land
      const source = () => {
        let best = null, bs = -1e9;
        for (let y = cy - 60 * S; y <= cy + 60 * S; y += 2) for (let x = cx - 60 * S; x <= cx + 60 * S; x += 2) {
          if (!inWin(x, y)) continue;
          const i = y * W + x, d = Math.hypot(x - cx, y - cy);
          if (!own(i) || d < rad + 14 * S || (busy[at(x, y)] & 1)) continue;
          const s = highAt(L, x, y, i) * 2 + (L.dWall[i] <= 3 ? 0.8 : 0) - d / (35 * S);
          if (s <= bs) continue;
          const n = Math.round(d); let ok = true;
          for (let q = 0; q <= n && ok; q += 2) { const X = Math.round(x + (cx - x) * q / n), Y = Math.round(y + (cy - y) * q / n), j = Y * W + X; if (cls[j] === 0 || cls[j] === 2) ok = false; }
          if (ok) { bs = s; best = [x, y]; }
        }
        return best;
      };
      const wayTo = (sx, sy, stop) => {
        const n = Math.round(Math.hypot(cx - sx, cy - sy)), out = [];
        for (let q = 0; q <= n; q++) {
          const X = Math.round(sx + (cx - sx) * q / n), Y = Math.round(sy + (cy - sy) * q / n);
          if (Math.hypot(X - cx, Y - cy) < rad + stop) break;
          if (!out.length || out[out.length - 1][0] !== X || out[out.length - 1][1] !== Y) out.push([X, Y]);
        }
        return out.filter(([X, Y]) => inWin(X, Y) && !(busy[at(X, Y)] & 1) && !roadAt(Y * W + X));
      };
      const well = () => {                                            // the last resort: a well by the town
        const s = site(3, 3, (x, y, i, d) => -d, { reach: 30 * S, minGap: 3 });
        if (s) { claim(s[0] - 1, s[1] - 1, 5, 5); T.pieces.push({ type: 'water', w: { kind: 'well', at: s } }); }
      };
      if (kind === 'arcade' || kind === 'conduit' || kind === 'qanat') {
        const src = source(), way = src ? wayTo(src[0], src[1], kind === 'qanat' ? 7 : 3) : [];
        if (way.length < 6) return well();
        const flat = Math.abs(cx - src[0]) >= Math.abs(cy - src[1]), hSrc = highAt(L, src[0], src[1], src[1] * W + src[0]);
        const w = { kind, way: [], river: new Set() };
        way.forEach(([x, y], s2) => {
          const i = y * W + x;
          if (kind === 'arcade') {
            const fall = clamp01((hSrc - highAt(L, x, y, i)) * 2.2 + Math.min(1, s2 / 18)), valley = L.dRiv[i] <= 3 ? 1 : 0;
            w.way.push([x, y, Math.max(0, Math.min(3, Math.round(fall * 2 + valley * 1.5))), s2, flat]);
            if (L.riv[i]) w.river.add(i);
          } else w.way.push([x, y]);
          if (inWin(x, y)) busy[at(x, y)] |= 1;
        });
        const xs = way.map(p => p[0]), ys = way.map(p => p[1]);
        grow(Math.min(...xs) - 1, Math.min(...ys) - 5, Math.max(...xs) + 3, Math.max(...ys) + 2);
        for (const q of w.way) T.blocks.push([q[0], q[1] - (kind === 'arcade' ? q[2] + 1 : 0), q[0] + 1, q[1]]);
        if (kind !== 'arcade') {                                     // the fountain house, the garden: where the way ends
          const [ex, ey] = way[way.length - 1], sz = kind === 'conduit' ? [5, 4] : [9, 7];
          const s = site(sz[0], sz[1], (x, y, i, d) => -Math.hypot(x - ex, y - ey), { reach: 30 * S, minGap: 2 });
          if (s) { claim(s[0] - 1, s[1] - 1, sz[0] + 2, sz[1] + 2); w.at = s; }
        }
        T.pieces.push({ type: 'water', w });
        return;
      }
      if (kind === 'cisterns' || kind === 'canals') {
        const canals = kind === 'canals' && nearRiv <= 6;
        const s = canals ? site(8, 4, (x, y, i, d) => (L.dRiv[i] <= 4 ? 2 - L.dRiv[i] * 0.2 : -2) - d / (30 * S), { reach: 34 * S, minGap: 3 })
          : site(5, 6, (x, y, i, d) => highAt(L, x, y, i) - d / (25 * S), { reach: 34 * S, minGap: 3 });
        if (!s) return well();
        claim(s[0] - 1, s[1] - 1, (canals ? 8 : 5) + 2, (canals ? 4 : 6) + 2);
        T.pieces.push({ type: 'water', w: { kind: canals ? 'canals' : 'cisterns', at: s } });
        return;
      }
      if (kind === 'mill') {
        let best = null, bd = 1e9;
        for (let y = cy - 45 * S; y <= cy + 45 * S; y++) for (let x = cx - 45 * S; x <= cx + 45 * S; x++) {
          if (!inWin(x, y)) continue;
          const i = y * W + x;
          if (!L.riv[i] || g.map[i] !== k) continue;
          const d = Math.hypot(x - cx, y - cy); if (d < rad + 6 || d >= bd) continue;
          const hx = L.riv[i - 1] ? x + 1 : x - 4;
          let ok = true;
          for (let yy = y - 4; yy <= y + 1 && ok; yy++) for (let xx = hx - 1; xx <= hx + 4 && ok; xx++) { const j = yy * W + xx; if (!inWin(xx, yy) || (!own(j) && !L.riv[j]) || (busy[at(xx, yy)] & 3) || roadAt(j) || chipAt(j)) ok = false; }
          if (ok) { bd = d; best = [x, y, hx]; }
        }
        if (!best) return well();
        claim(best[2] - 1, best[1] - 4, 7, 6);
        T.pieces.push({ type: 'water', w: { kind: 'mill', at: best } });
        return;
      }
      if (kind === 'wells') {
        const ats = [];
        for (let n = 0; n < 2; n++) {
          const s = site(5, 4, (x, y, i, d) => (1 - woodAt(L, x, y, i)) - Math.abs(d - (14 + n * 10) * S) / (20 * S), { reach: 40 * S, minGap: 4 });
          if (!s) break;
          claim(s[0] - 1, s[1] - 1, 7, 6); ats.push(s);
        }
        if (ats.length) T.pieces.push({ type: 'water', w: { kind: 'wells', ats } }); else well();
      }
    }
    return T;
  }

  // The fields' plots, cut on a grid anchored at the town's node (so a tier up or a farm extends them rather than
  // re-cutting them): per px its plot, edge (1 balk, 2 hedge, 3 channel, 4 riser) and row direction; each plot light
  // or dark (a checker, a fifth turned); palms, the hedges' trees, the farmsteads, Farm II's channel; the steppe's herds.
  function partition(T, F, layout, climate, st, nx, ny, cx, cy, L, k, tier, farm, own, roadAt, busy, at, inWin) {
    const salt = k * 31 + 7, px = [...F].sort((a, b) => a - b);
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (const i of px) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    const out = { NONE, layout, climate, style: st, salt, box: [x0, y0, x1, y1], parity: new Map(), palms: [], hedgeTrees: [], homes: [], channel: [], pool: null,
      pens: [], tents: [], hay: [], flock: [] };
    if (layout === 'pasture') {
      out.px = Int32Array.from(px);
      const free = (x, y, w, h) => { for (let yy = y - h; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + w; xx++) { const i = yy * W + xx; if (!F.has(i) || !inWin(xx, yy) || (busy[at(xx, yy)] & 1)) return false; } return true; };
      const take = (x, y, w, h) => { for (let yy = y - h - 1; yy <= y + 2; yy++) for (let xx = x - 2; xx <= x + w + 1; xx++) if (inWin(xx, yy)) busy[at(xx, yy)] |= 1; T.blocks.push([x - 1, y - h, x + w, y + 1]); };
      const order = px.slice().sort((a, b) => hash(a, salt) - hash(b, salt));
      const place = (w, h, list) => { for (const i of order) { const x = i % W, y = (i / W) | 0; if (free(x, y, w, h)) { take(x, y, w, h); list.push([x, y]); return true; } } return false; };
      for (let n = 0; n < (tier >= 3 ? 1 : 0) + (farm ? 1 : 0); n++) place(9, 6, out.pens);
      if (tier >= 2 || farm) place(4, 3, out.tents);
      if (farm >= 2) for (let n = 0; n < 3; n++) place(3, 2, out.hay);
      for (const i of px) { const x = i % W, y = (i / W) | 0; if (hash(x, y) < 0.05 + (farm ? 0.03 : 0) && F.has(i + 1) && !(busy[at(x, y)] & 1)) out.flock.push([x, y]); }
      return out;
    }
    const plotOf = new Int32Array(px.length).fill(NONE), edge = new Uint8Array(px.length), dir = new Uint8Array(px.length), par = new Uint8Array(px.length);
    const hilly = (() => { let s = 0; for (const i of px) s += highAt(L, i % W, (i / W) | 0, i); return s / px.length > 0.22; })();
    const terr = layout === 'patch' && hilly, hedged = layout === 'hedged';
    // the bands and plots of the patch / hedged layouts: band heights and plot widths by hash, walked out from the node
    const bandH = q => terr ? 3 : (hedged ? 6 : 5) + Math.floor(hash(q + salt, 3) * 3);
    const bandAt = (() => {
      const starts = new Map();
      let y = ny, q = 0;
      while (y <= y1 + 8) { starts.set(q, y); y += bandH(q); q++; }
      y = ny; q = 0;
      while (y > y0 - 8) { q--; y -= bandH(q); starts.set(q, y); }
      const list = [...starts.entries()].sort((a, b) => a[1] - b[1]);
      return yy => { let best = list[0]; for (const e of list) if (e[1] <= yy) best = e; return [best[0], best[1], bandH(best[0])]; };
    })();
    const plotW = (q, c) => terr ? 8 + Math.floor(hash(q * 7 + c, salt) * 7) : (hedged ? 6 : 4) + Math.floor(hash(q * 7 + c, salt) * 6);
    const cellAt = (q, xx) => {
      let x = nx + Math.floor(hash(q, salt) * 6), c = 0;
      if (xx >= x) { while (x + plotW(q, c) <= xx) { x += plotW(q, c); c++; } }
      else { while (x > xx) { c--; x -= plotW(q, c); } }
      return [c, x, plotW(q, c)];
    };
    const vertical = (() => { let vx = 0, vy = 0; for (let y = y0 - 8; y <= y1 + 8; y++) for (let x = x0 - 8; x <= x1 + 8; x++) { if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) continue; const i = y * W + x; if (L.riv[i]) { if (L.riv[i + W]) vy++; if (L.riv[i + 1]) vx++; } } return vy >= vx; })();
    for (let n = 0; n < px.length; n++) {
      const i = px[n], x = i % W, y = (i / W) | 0;
      let id = NONE, e = 0, d = 0, pr = 0;
      if (layout === 'grid') {                                      // Rome: squares of 7 on a grid through the town, each in two halves
        const u = x - nx, v = y - ny, cu = Math.floor(u / 7), cv = Math.floor(v / 7);
        if (mod(u, 7) === 0 || mod(v, 7) === 0) e = 1;
        else { const across = hash(cu + salt, cv) < 0.5, half = across ? (mod(u, 7) <= 3 ? 0 : 1) : (mod(v, 7) <= 3 ? 0 : 1); id = (cu * 977 + cv) * 2 + half; d = across ? 1 : 0; pr = (cu + cv + half) & 1; }
      } else if (layout === 'strips') {                             // strips off the river, cut by dikes; a canal every fifth strip
        const u = vertical ? y : x, dd = L.dRiv[i], sIdx = Math.floor(u / 3);
        if (mod(u, 3) === 2) e = mod(sIdx, 5) === 0 ? 3 : 1;
        else if (dd % 9 === 8) e = 1;
        else { id = sIdx * 131 + Math.floor(dd / 9); d = vertical ? 0 : 1; pr = (sIdx + Math.floor(dd / 9)) & 1; }
      } else if (layout === 'gardens') {                            // square plots, a channel every other line, palms along it
        const u = x - nx, v = y - ny, cu = Math.floor(u / 5), cv = Math.floor(v / 5);
        if (mod(u, 5) === 0 || mod(v, 5) === 0) { e = (mod(u, 10) === 0 || mod(v, 10) === 0) ? 3 : 1; if (e === 3 && mod(x + y, 3) === 0 && hash(x, y + salt) < 0.7) out.palms.push([x, y]); }
        else { id = cu * 977 + cv; d = hash(cu, cv + salt) < 0.5 ? 0 : 1; pr = (cu + cv) & 1; }
      } else {                                                      // patch, hedged: bands of plots (terraces on a slope)
        const [q, by, bh] = bandAt(y), [c, cxs, cw] = cellAt(q, x);
        if (y === by + bh - 1) e = terr ? 4 : hedged ? 2 : 1;
        else if (x === cxs + cw - 1) e = hedged ? 2 : 1;
        else { id = q * 4099 + c; d = terr ? 0 : (hash(q + c * 13, salt + 5) < 0.5 ? 0 : 1); pr = (q + c) & 1; }
      }
      plotOf[n] = id; edge[n] = e; dir[n] = d; par[n] = pr;
    }
    // slivers (under 5 px) left to the ground — unless that would take most of the field (a thin strip of land between
    // the coast and the town's name): then only single px go; an edge kept only beside a kept plot
    const count = new Map();
    for (let n = 0; n < px.length; n++) if (plotOf[n] !== NONE) count.set(plotOf[n], (count.get(plotOf[n]) || 0) + 1);
    let plotted = 0, sound = 0;
    for (let n = 0; n < px.length; n++) if (plotOf[n] !== NONE) { plotted++; if (count.get(plotOf[n]) >= 5) sound++; }
    const least = sound < plotted * 0.5 ? 2 : 5;
    const idx = new Map(px.map((i, n) => [i, n]));
    const keep = [];
    for (let n = 0; n < px.length; n++) {
      if (plotOf[n] !== NONE) { if (count.get(plotOf[n]) >= least) keep.push(n); continue; }
      const i = px[n];
      if ([i - 1, i + 1, i - W, i + W].some(j => { const m = idx.get(j); return m != null && plotOf[m] !== NONE && count.get(plotOf[m]) >= least; })) keep.push(n);
    }
    out.px = Int32Array.from(keep, n => px[n]); out.plot = Int32Array.from(keep, n => plotOf[n]);
    out.edge = Uint8Array.from(keep, n => edge[n]); out.dir = Uint8Array.from(keep, n => dir[n]);
    for (const n of keep) if (plotOf[n] !== NONE && !out.parity.has(plotOf[n])) out.parity.set(plotOf[n], par[n] ^ (hash(plotOf[n] + 7, salt) < 0.18 ? 1 : 0));
    if (hedged || (layout === 'patch' && st !== 'roman')) for (const n of keep) if (edge[n] === 2 && hash(px[n] % W, ((px[n] / W) | 0) + salt) < 0.14) out.hedgeTrees.push([px[n] % W, (px[n] / W) | 0]);
    out.palms = out.palms.filter(([x, y]) => idx.has(y * W + x)).sort((a, b) => a[1] - b[1]);
    // the farmsteads: at the fields' edge nearest the road (else the town)
    const rows = A.HOUSES[st] || A.HOUSES.roman, hw = rows[0].length, hh = rows.length, homes = A.HOMES[tier] + (farm ? 1 : 0);
    const near = (x, y) => { let best = 1e9; for (let yy = y - 14; yy <= y + 14; yy += 2) for (let xx = x - 14; xx <= x + 14; xx += 2) if (xx >= 0 && yy >= 0 && xx < W && yy < H && roadAt(yy * W + xx)) best = Math.min(best, Math.hypot(xx - x, yy - y)); return best < 1e9 ? best : 14 + Math.hypot(x - cx, y - cy) * 0.2; };
    for (let h2 = 0; h2 < homes; h2++) {
      let bestAt = null, bc = 1e9;
      for (const i of out.px) {
        const x = i % W, y = (i / W) | 0;
        if ((x + y) % 2) continue;
        let ok = true;
        for (let yy = y - hh; yy <= y + 1 && ok; yy++) for (let xx = x - 1; xx <= x + hw && ok; xx++) { const j = yy * W + xx; if (!inWin(xx, yy) || !own(j) || (busy[at(xx, yy)] & 1) || roadAt(j) || L.riv[j]) ok = false; }
        if (!ok) continue;
        const c = near(x + (hw >> 1), y) + (h2 ? -Math.hypot(x - cx, y - cy) * 0.15 : 0);
        if (c < bc) { bc = c; bestAt = [x, y]; }
      }
      if (!bestAt) break;
      out.homes.push(bestAt);
      for (let yy = bestAt[1] - hh - 1; yy <= bestAt[1] + 2; yy++) for (let xx = bestAt[0] - 2; xx <= bestAt[0] + hw + 1; xx++) if (inWin(xx, yy)) busy[at(xx, yy)] |= 1;
    }
    // Farm II: the irrigation — a channel along the balks from the px nearest the river (or a pool in the fields' middle)
    if (farm >= 2 && layout !== 'strips' && layout !== 'gardens') {
      let start = null, bd = 1e9;
      for (let n = 0; n < out.px.length; n++) if (out.edge[n] === 1) { const i = out.px[n]; if (L.dRiv[i] < bd) { bd = L.dRiv[i]; start = [i % W, (i / W) | 0]; } }
      if (start) {
        const isBalk = new Set();
        for (let n = 0; n < out.px.length; n++) if (out.edge[n]) isBalk.add(out.px[n]);
        if (bd > 4 * S) {
          let best = null, bc = 1e9;
          const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
          for (const i of isBalk) { const x = i % W, y = (i / W) | 0, d = Math.hypot(x - mx, y - my); if (d < bc) { bc = d; best = [x, y]; } }
          start = best; out.pool = best;
        }
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          let x = start[0], y = start[1];
          for (let n = 0; n < 40; n++) { x += dx; y += dy; const i = y * W + x; if (!isBalk.has(i)) break; out.channel.push([x, y]); }
        }
        if (!out.pool) {                                             // and on to the river
          let x = start[0], y = start[1];
          for (let n = 0; n < 12 && !L.riv[y * W + x]; n++) {
            const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).filter(([X, Y]) => inWin(X, Y));
            opts.sort((a, b) => L.dRiv[a[1] * W + a[0]] - L.dRiv[b[1] * W + b[0]]);
            [x, y] = opts[0];
            const i = y * W + x;
            if (L.riv[i] || !own(i) || (busy[at(x, y)] & 1)) break;
            out.channel.push([x, y]);
          }
        }
      }
    }
    return out;
  }

  // ── the colours: a town's two layers painted over its box (its painter writes there) ──
  function paintTown(T, season, raided, ground, cls) {
    const [bx0, by0, bx1, by1] = [Math.max(0, T.box[0]), Math.max(0, T.box[1]), Math.min(W - 1, T.box[2]), Math.min(H - 1, T.box[3])];
    const w = bx1 - bx0 + 1, h = by1 - by0 + 1, g = new Uint8ClampedArray(w * h * 4), u = new Uint8ClampedArray(w * h * 4);
    const loc = i => ((((i / W) | 0) - by0) * w + (i % W) - bx0) * 4;
    const gr = i => [ground[i * 4], ground[i * 4 + 1], ground[i * 4 + 2]];
    const p = {
      W,
      land: (x, y) => x >= bx0 && y >= by0 && x <= bx1 && y <= by1 && cls[y * W + x] !== 0,
      set: (i, c) => { const o = loc(i); g[o] = c[0]; g[o + 1] = c[1]; g[o + 2] = c[2]; g[o + 3] = 255; },
      setUp: (i, c) => { const o = loc(i); u[o] = c[0]; u[o + 1] = c[1]; u[o + 2] = c[2]; u[o + 3] = 255; },
      cur: i => { const o = loc(i); return g[o + 3] ? [g[o], g[o + 1], g[o + 2]] : gr(i); },
      ground: gr,
    };
    if (T.fields) A.fields(p, T.fields, season, raided, T.pal);
    for (const q of T.pieces) {
      if (q.type === 'mine') A.mine(p, q);
      else if (q.type === 'temple') A.temple(q.kind, q.lv, T.pal).draw(p, q.x, q.b, q.t);
      else if (q.type === 'stable') A.stable(p, q.kind, q.x0, q.y0, q.w, q.h, T.pal, T.style);
      else if (q.type === 'trade') A.trade(p, q.kind, q.x0, q.y0, q.side, T.pal, q.small, T.style);
      else if (q.type === 'water') A.waterworks(p, q.w, T.pal);
    }
    return { x0: bx0, y0: by0, w, h, g, u };
  }

  // ── what is raided now: an army at war with a region's owner standing in it, or a siege of its town — seen ──
  function raidedNow() {
    const out = new Set(), war = (a, b) => !!(a && b && a !== b && typeof diploWarBetween === 'function' && diploWarBetween(a, b));
    for (const id in (G.armies || {})) {
      const a = G.armies[id], r = a && R(a.locationId);
      if (!r || r.isSea || (typeof isNavalArmy === 'function' && isNavalArmy(a))) continue;
      if (war(a.faction || II.utils.playerKey(), r.owner)) out.add(r.id);
    }
    for (const cid in (G.sieges || {})) if (G.sieges[cid]) out.add(cid);
    for (const id of [...out]) if (II.fog && II.fog.isVisible && !II.fog.isVisible(id)) out.delete(id);
    return out;
  }

  // ── the bake: towns laid out once, painted on their colours' change, their squares painted again ──
  const T_SH = 7;                                                  // the tiles' square (map-tiles.js)
  let _towns = new Map();                                          // id → { lkey, pkey, T, buf }
  let _last = null, _layers = { ground: null, up: null }, _ground = null, _up = null, _rev = 0, _prevG = null, _prevU = null, _hasPrev = false, _blocks = null, _blockBoxes = [], _blocksRev = 0, _staticKey = '', _st = null;
  // Once a paint's round (map.js): its two layers and the hosts all ask in one paint.
  let _syncRound = -1, _syncOut = false, _held = false;
  function sync() {
    if (_held && _ground) return true;                 // (as the towns: map-towns.js hold)
    const round = II.map && II.map.paintRound ? II.map.paintRound() : -1;
    if (round >= 0 && round === _syncRound) return _syncOut;
    _syncOut = syncNow();
    _syncRound = round;
    return _syncOut;
  }
  // One town's land: laid out again where what it goes by changed, painted again into its buffer. → what was done, null: no town there
  function townOf(r, o) {
    const { g, L, season, raided, ground, mark } = o, k = g.index[r.id], tb = II.mapTowns.box(r.id);
    if (!k || !tb) return null;
    const did = { laid: false, painted: false };
    const b = r.buildings || {};
    const hb = II.mapHarbours && II.mapHarbours.boxOf ? II.mapHarbours.boxOf(r.id) : null;
    const lkey = [styleOf(r.owner, r), r.tier || 1, b.farm | 0, b.mine | 0, b.temple | 0, b.aqueduct | 0, b.stable | 0, b.trade_post | 0, tb.join(','), hb && hb.box ? hb.box.join(',') : ''].join('|');
    let e = _towns.get(r.id);
    if (!e || e.lkey !== lkey || !e.T) {
      if (!_st) _st = statics(g);
      const T = layoutTown(r, k, L, _st);
      if (e && e.buf) mark([e.buf.x0, e.buf.y0, e.buf.x0 + e.buf.w - 1, e.buf.y0 + e.buf.h - 1]);
      e = { lkey, pkey: '', T, buf: null };
      _towns.set(r.id, e);
      did.laid = true;
    }
    const pkey = season + '|' + (raided.has(r.id) ? 1 : 0) + '|' + r.owner;
    if (e.pkey !== pkey || !e.buf) {
      if (e.buf) mark([e.buf.x0, e.buf.y0, e.buf.x0 + e.buf.w - 1, e.buf.y0 + e.buf.h - 1]);
      e.buf = paintTown(e.T, season, raided.has(r.id), ground, L.cls);
      e.pkey = pkey; did.painted = true;
      mark([e.buf.x0, e.buf.y0, e.buf.x0 + e.buf.w - 1, e.buf.y0 + e.buf.h - 1]);
    }
    return did;
  }
  function syncNow() {
    if (typeof G === 'undefined' || !G || !Array.isArray(G.regions) || !II.mapTowns || !II.mapRegions) return false;
    const ground = II.mapTerrain.pixels(), g = II.mapRegions.grid(), L = ground && g ? landData() : null;
    if (!L) return false;
    II.mapTowns.sync();
    const season = String(II.mapTerrain.season() || 'summer').toLowerCase();
    const shape = II.mapTowns.shapeRev() + '|' + (II.mapHarbours && II.mapHarbours.rev ? II.mapHarbours.rev() : 0);
    if (shape !== _staticKey) { _staticKey = shape; _st = null; }
    const t0 = performance.now(), raided = raidedNow(), dirty = new Set(), seen = new Set();
    let laidN = 0, paintedN = 0;
    const mark = b => { if (!b) return; for (let ty = Math.max(0, b[1]) >> T_SH; ty <= Math.min(H - 1, b[3]) >> T_SH; ty++) for (let tx = Math.max(0, b[0]) >> T_SH; tx <= Math.min(W - 1, b[2]) >> T_SH; tx++) dirty.add(ty * Math.ceil(W / (1 << T_SH)) + tx); };
    let laid = false;
    const o = { g, L, season, raided, ground, mark };
    for (const r of G.regions) {
      if (!r || r.isSea || !_fogExplored(r.id)) continue;
      const did = townOf(r, o);
      if (!did) continue;
      seen.add(r.id);
      if (did.laid) { laid = true; laidN++; }
      if (did.painted) paintedN++;
    }
    for (const [id, e] of _towns) if (!seen.has(id)) { if (e.buf) mark([e.buf.x0, e.buf.y0, e.buf.x0 + e.buf.w - 1, e.buf.y0 + e.buf.h - 1]); _towns.delete(id); laid = true; }
    // the countryside (map-land-country.js): its hamlets after the towns' own land, into the same layers
    const country = II.mapLandCountry ? II.mapLandCountry.sync({ L, g, ST: _st || (_st = statics(g)), towns: _towns, season, raided, ground, mark, shape }) : null;
    if (country && country.laid) laid = true;
    if (laid || !_blocks) {
      _blocks = new Uint8Array((N + 7) >> 3); _blockBoxes = []; _blocksRev++;
      const boxes = [].concat(...[..._towns.values()].map(e => e.T.blocks), country ? country.blocks : []);
      for (const bx of boxes) { _blockBoxes.push(bx); for (let y = Math.max(0, bx[1]); y <= Math.min(H - 1, bx[3]); y++) for (let x = Math.max(0, bx[0]); x <= Math.min(W - 1, bx[2]); x++) bitsOn(_blocks, y * W + x); }
    }
    if (!dirty.size && _ground) return true;
    const bufs = [..._towns.values()].map(e => e.buf).concat(country ? country.bufs : []).filter(Boolean);
    const only = _ground ? [...dirty] : null;
    const sets = II.mapTiles.paint(W, H, [_ground, _up], 2, (x0, y0, w, h, ds) => {
      const g32 = new Uint32Array(ds[0].buffer), u32 = new Uint32Array(ds[1].buffer);
      for (const bf of bufs) {
        if (bf.x0 > x0 + w - 1 || bf.y0 > y0 + h - 1 || bf.x0 + bf.w - 1 < x0 || bf.y0 + bf.h - 1 < y0) continue;
        const bg = new Uint32Array(bf.g.buffer), bu = new Uint32Array(bf.u.buffer);
        const ya = Math.max(y0, bf.y0), yb = Math.min(y0 + h - 1, bf.y0 + bf.h - 1), xa = Math.max(x0, bf.x0), xb = Math.min(x0 + w - 1, bf.x0 + bf.w - 1);
        for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
          const s = (y - bf.y0) * bf.w + (x - bf.x0), d = ((y - y0) << T_SH) + (x - x0);
          if (bg[s] >>> 24) g32[d] = bg[s];
          if (bu[s] >>> 24) u32[d] = bu[s];
        }
      }
    }, only);
    if (_ground && !_hasPrev) { _hasPrev = true; _prevG = _ground; _prevU = _up; }
    _ground = sets[0]; _up = sets[1]; _rev++;
    _layers = { ground: _ground, up: _up };
    _last = { ms: Math.round(performance.now() - t0), laid: laidN, painted: paintedN, squares: only ? only.length : -1 };
    return true;
  }

  // Before the first bake: a few towns' land and hamlets laid out and painted into their own buffers, till `until`, for the bake to
  // find them made; the land's fixed data first. → is there more to do?
  function ahead(until) {
    if (_ground || !II.mapTowns || !II.mapRegions) return false;
    if (!_L) {                                                     // (the job warm() has begun, or a new one: a busy title leaves it no idle time)
      if (!II.mapTerrain.classes() || typeof MAP_GROUND === 'undefined') return true;
      const it = (_Ljob && _Ljob.it) || landSteps();
      if (!_Ljob) _Ljob = { it };
      let r; do r = it.next(); while (!r.done && performance.now() < until);
      if (r.done) _Ljob = null;
      return true;
    }
    const ground = II.mapTerrain.pixels(), g = II.mapRegions.grid(), L = _L;
    if (!ground || !g) return true;
    const season = String(II.mapTerrain.season() || 'summer').toLowerCase(), raided = raidedNow();
    const shape = II.mapTowns.shapeRev() + '|' + (II.mapHarbours && II.mapHarbours.rev ? II.mapHarbours.rev() : 0);
    if (shape !== _staticKey) { _staticKey = shape; _st = null; }
    if (!_st) { _st = statics(g); return true; }
    for (const r of G.regions) {
      if (!r || r.isSea || !_fogExplored(r.id)) continue;
      if (performance.now() > until) return true;
      townOf(r, { g, L, season, raided, ground, mark: () => {} });
    }
    return !!II.mapLandCountry && II.mapLandCountry.ahead({ L, g, ST: _st, towns: _towns, season, raided, ground, mark: () => {}, shape }, until);
  }

  // The ground's works: right after the ground (map.js), under the owners' fills.
  function draw(ctx) { if (sync() && _ground) II.mapTiles.draw(ctx, _ground, 'land'); }
  // The buildings and beasts: just before the towns (map.js, map-hover.js).
  function drawUp(ctx) { if (sync() && _up) II.mapTiles.draw(ctx, _up, 'land up'); }

  II.mapLand = Object.assign(II.mapLand || {}, {
    draw,
    drawUp,
    sync,
    ahead,
    hold(on) { _held = !!on; _syncRound = -1; },
    // does art px i lie on a building of the land (the hosts and the battle marks keep off them; the fields don't count)
    blocks: i => !!_blocks && bitIs(_blocks, i) === 1,
    // …the same as art-px boxes [x0, y0, x1, y1], and their revision
    blockBoxes: () => _blockBoxes,
    blocksRev: () => _blocksRev,
    // the two layers as tiles (null before the first bake): the town frames (map-towns.js patch) lay them in
    layers: () => _layers,
    // the living map's changes: the layers now and, if painted again since the last dropPrev, before
    fxData: () => ({ rev: _rev, ground: _ground, up: _up, prev: _hasPrev ? _prevG : undefined, prevUp: _hasPrev ? _prevU : undefined }),
    dropPrev: () => { _hasPrev = false; _prevG = null; _prevU = null; },
    // the last bake that did any work: its ms, the towns laid out, painted, and the squares painted again (-1: all)
    lastBake: () => _last,
    // what bars a town's own land from its fields within r px of it (for checks): counts by reason
    _probe: (id, r) => {
      const L = landData(), g = II.mapRegions.grid(), rr = R(id), k = g && rr && g.index[id], tb = II.mapTowns.box(id);
      if (!L || !k || !tb) return null;
      const ST = _st || (_st = statics(g)), out = { own: 0, block: 0, chip: 0, river: 0, coast: 0, wall: 0, free: 0, desert: 0 };
      for (let y = tb[1] - r; y <= tb[3] + r; y++) for (let x = tb[0] - r; x <= tb[2] + r; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const i = y * W + x;
        if (g.map[i] !== k || !(L.cls[i] === 1 || L.cls[i] === 3)) continue;
        out.own++;
        if (bitIs(ST.block, i)) out.block++; else if (bitIs(ST.chip, i)) out.chip++; else if (L.riv[i]) out.river++;
        else if (L.dSea[i] < 2) out.coast++; else if (L.dWall[i] < 2) out.wall++; else { out.free++; if (L.biome[i] === 3) out.desert++; }
      }
      return out;
    },
    // each explored town's reading (for checks): layout, the pieces placed
    debug: () => [..._towns.values()].map(e => ({ id: e.T.id, style: e.T.style, tier: e.T.tier, why: e.T.why, fields: e.T.fields ? { layout: e.T.fields.layout, px: e.T.fields.px.length } : null, pieces: e.T.pieces.map(q => q.type + (q.kind ? ':' + q.kind : q.w ? ':' + q.w.kind : '')), at: e.T.pieces.map(q => [q.x != null ? q.x : q.x0 != null ? q.x0 : q.w && q.w.at ? q.w.at[0] : null, q.b != null ? q.b : q.y0 != null ? q.y0 : q.w && q.w.at ? q.w.at[1] : null]) })),
  });
})();

;
// js/map-land-country.js
// ─────────────────────────────────────────────────────────────────────────────
// map-land-country.js — the countryside: hamlets out on each region's open land, its people's farmsteads by a few
// strips of field, more as its town grows; where a great power holds a town of tier III or more, the first is its
// estate (docs/features/Implemented/open-land.md). II.mapLandCountry.
//
// Laid out and painted by map-land.js's bake (sync), after the towns' own land, into the same two layers:
//   • where — per explored region, on its open land (not the wilds' edge, the coast's, a river, a road's route, a
//     town or its harbour, a name chip at its biggest, the town's worked land, or a border's band), near a road or a
//     river, on flat, open ground, away from the woods, a little way out from the town's own land; each at least
//     SPACING px from the others;
//   • how many — by the town's tier (HAMLETS); none in the desert away from water;
//   • the look — the region's owner's people (TOWN_CULTURES' styles): one of their few ways of laying out a farm
//     (LAYOUTS: two farmsteads by their fields, a farmstead and its barn round a yard, a farm in its orchard or vines,
//     a farm tower over its walled yard, a cluster of huts, a stock pen and haystacks, a longhouse, a walled court,
//     tents, a dovecote, beehive granaries, a walled garden, the steppe's felt camps), their buildings, their way of
//     working the fields (II.mapLandArt: the same painters as the towns' land); the estate by culture (ESTATES); the
//     season's crops; while raided (map-land.js) the roofs and the fields burnt.
// A region's hamlets are laid out again when its town's land, tier, owner or the map's shapes change, painted again
// on the season, a raid or its owner. The hosts and the battle marks keep off them (map-land.js blocks()).
// Loads after map-land.js (index.html, mobile.html); top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, S = MAP_ART_SCALE;
  const A = II.mapLandArt, hash = A.hash, shade = A.shade, lit = A.lit;
  const HAMLETS = [0, 2, 2, 3, 3, 4];                     // by the town's tier (I–V)
  const SPACING = 30, HW = 20, HH = 11, EDGE = 3;          // between hamlets; a hamlet's box; a border's band (art px)
  const HOLE = [46, 32, 20];
  const bitIs = (b, i) => (b[i >> 3] >> (i & 7)) & 1;
  const styleOf = (own, r) => townStyleOf(own, r);   // (utils.js)
  const palOf = st => (II.mapTowns.STYLES[st] || II.mapTowns.STYLES.roman).p;

  // ── glyphs (map-land-art.js's): rows of letters, the bottom-left at (x, b); a shadow a px right and down ──
  function glyph(p, rows, pal, x, b, noShadow, toGround) {
    const h = rows.length, y0 = b - h + 1, mine = new Set(), put = toGround ? p.set : p.setUp;
    rows.forEach((row, j) => {
      for (let k = 0; k < row.length; k++) {
        const c = pal[row[k]];
        if (!c) continue;
        const X = x + k, Y = y0 + j;
        if (!p.land(X, Y)) continue;
        const q = Y * W + X;
        put(q, c);
        mine.add(q);
      }
    });
    if (!noShadow) for (const q of mine) { const s = q + W + 1; if (!mine.has(s) && p.land(s % W, (s / W) | 0)) p.set(s, shade(p.cur(s), 0.7)); }
  }
  const tree = (p, x, y) => glyph(p, ['.l.', 'ldd', '.t.'], { l: [78, 118, 52], d: [52, 88, 40], t: [96, 70, 44] }, x - 1, y, false, true);

  // ── the hamlets: each people's few ways of laying out a farm (LAYOUTS, by FAMILY — the styles that build alike), one
  // picked per hamlet; their farmstead (map-land-art.js HOUSES) and the other buildings they put up (PIECES), their
  // fields worked their way (map-land-art.js fields: balks, hedges, channels, the season's crops), orchards, vines,
  // palms, pens, haystacks. In an 18 × 9 box (x0, y0 its top-left, b its bottom row). Raided: the roofs and fields burnt,
  // the pens empty. ──
  const FAMILY = { roman: 'roman', hellenistic: 'greek', macedonian: 'greek', pontic: 'greek', illyrian: 'greek', gallic: 'celt', dacian: 'celt',
    germanic: 'german', iberian: 'iberian', punic: 'punic', numidian: 'punic', arab: 'punic', egyptian: 'egypt', parthian: 'persian', caucasian: 'persian', steppe: 'steppe' };
  const LAYOUTS = {
    roman: ['pair', 'yard', 'orchard', 'barns'],
    greek: ['pair', 'tower', 'orchard', 'cluster'],
    celt: ['cluster', 'stock', 'pair', 'store'],
    german: ['long', 'stock', 'cluster', 'pair'],
    iberian: ['pair', 'walled', 'orchard', 'stock'],
    punic: ['walled', 'orchard', 'pair', 'tents'],
    egypt: ['pair', 'dove', 'granaries', 'orchard'],
    persian: ['pair', 'garden', 'tower', 'orchard'],
    steppe: ['camp', 'camp3', 'wagons'],
  };
  // r R D the roof lit / mid / dark, L M S the walls, d k dark, p a post, a b c felt, w W the wagon's bed
  const PIECES = {
    barn: ['..rrRRD.', '.rrrRRDD', 'LLLdLMMS'], shed: ['rRD', 'LkS'], store: ['rrRD', 'LMMS', 'p..p'],
    tower: ['rD', 'LS', 'kS', 'LS', 'LS'], round: ['..rR..', '.rrRD.', 'rrrRDD', '.LdMS.'], hut: ['.rR.', 'rrRD', 'LdMS'],
    stilts: ['rRD', 'LMS', 'p.p'], long: ['.rrrRRD.', 'rrrrRRDD', 'LLLdMMMS'], ptower: ['LLS', 'LkS', 'LLS', 'LMS'], block: ['LLMS', 'LdMS'],
    tent: ['.ab.', 'abbc', 'adbc'], dove: ['.LS.', 'LkkS', 'LLMS', 'LkMS'], granary: ['.r.', 'rRD'], dome: ['.rD.', 'LLMS', 'LdMS'],
    wagon: ['.aaa.', 'abbbc', 'wwwwW', 'k...k'],
  };
  const BURNT = [52, 40, 32], ASHEN = [70, 60, 50], WOOD = [128, 92, 54], POST = [88, 60, 34], HAY = [[228, 196, 110], [204, 170, 88], [160, 128, 64]];
  const OLIVE = [[140, 158, 104], [100, 126, 80]], FRUIT = [[96, 140, 60], [64, 104, 46]], VINE = { spring: [112, 164, 72], summer: [70, 112, 50], autumn: [172, 96, 46], winter: [104, 78, 52] };
  const BEASTS = [[238, 234, 222], [150, 104, 64], [214, 208, 194], [96, 70, 48]];
  function piece(p, name, pal, x, b, raided) {
    glyph(p, PIECES[name], { r: raided ? BURNT : pal.rl, R: raided ? BURNT : pal.rm, D: raided ? BURNT : pal.rd, L: pal.wl, M: pal.wm, S: pal.ws, d: HOLE, k: HOLE, p: POST,
      a: pal.wl, b: pal.wm, c: pal.ws, w: WOOD, W: POST }, x, b);
  }
  const house = (p, st, pal, x, b, raided) => A.house(p, st, pal, x, b, raided);
  const houseW = st => (A.HOUSES[st] || A.HOUSES.roman)[0].length;
  const groundBox = (p, x0, y0, w, h, f) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (p.land(x, y)) { const i = y * W + x; p.set(i, f(p.cur(i), x, y)); } };
  // plots: rects [x, y, w, h], a px of edge (balk, hedge, channel) between two that meet, worked the people's way
  function plots(p, st, pal, climate, season, raided, rects, salt) {
    const layout = A.FIELDS[st] || 'patch', cut = { grid: 1, patch: 1, hedged: 2, strips: 3, gardens: 3, pasture: 1 }[layout] || 1;
    const F = { NONE: -2147483648, layout: layout === 'pasture' ? 'patch' : layout, climate, style: st, salt, box: [0, 0, 0, 0],
      parity: new Map(), palms: [], hedgeTrees: [], homes: [], channel: [], pool: null, px: [], plot: [], edge: [], dir: [] };
    const at = new Map();
    rects.forEach(([rx, ry, rw, rh], id) => { for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) at.set(y * W + x, id); F.parity.set(id, (id + salt) % 2); });
    for (const [i, id] of at) { F.px.push(i); F.plot.push(id); F.edge.push(0); F.dir.push((rects[id][2] >= rects[id][3] ? 0 : 1)); }
    const edges = new Set();
    for (const [i, id] of at) for (const q of [i + 1, i + W]) {
      const q2 = q + (q - i);
      if (!at.has(q) && !edges.has(q) && at.has(q2) && at.get(q2) !== id) { edges.add(q); F.px.push(q); F.plot.push(F.NONE); F.edge.push(cut); F.dir.push(0); }
    }
    A.fields(p, F, season, raided, pal);
  }
  // an orchard's rows: olives (the south), fruit trees (the north), vines, or palms
  function orchard(p, x0, y0, w, h, kind, season, raided) {
    if (kind === 'vine') {
      groundBox(p, x0, y0, w, h, (c, x, y) => raided ? A.mix(c, ASHEN, 0.6) : (y - y0) % 2 === 0 ? ((x & 1) ? VINE[season] : shade(VINE[season], 0.8)) : A.mix(c, [176, 134, 88], 0.6));
      return;
    }
    groundBox(p, x0, y0, w, h, c => raided ? A.mix(c, ASHEN, 0.5) : kind === 'olive' ? A.mix(c, [206, 182, 122], 0.45) : lit(c, 0.06));
    for (let y = y0 + 1; y < y0 + h; y += 3) for (let x = x0 + ((y - y0) % 2 ? 0 : 1); x < x0 + w - 1; x += 3) {
      if (raided) { glyph(p, ['k'], { k: BURNT }, x, y, true); continue; }
      if (kind === 'palm') glyph(p, ['l.d', '.t.', '.t.'], { l: [70, 128, 54], d: [46, 94, 42], t: [128, 96, 60] }, x - 1, y + 1, false, true);
      else glyph(p, ['ld', 'dd'], { l: (kind === 'olive' ? OLIVE : FRUIT)[0], d: (kind === 'olive' ? OLIVE : FRUIT)[1] }, x, y, false, true);
    }
  }
  function pen(p, x0, y0, w, h, n, salt, raided) {
    for (let x = x0; x < x0 + w; x++) { glyph(p, ['p'], { p: POST }, x, y0, true); glyph(p, ['p'], { p: WOOD }, x, y0 + h - 1, true); }
    for (let y = y0; y < y0 + h; y++) { glyph(p, ['p'], { p: POST }, x0, y, true); glyph(p, ['p'], { p: POST }, x0 + w - 1, y, true); }
    if (!raided) for (let k = 0; k < n; k++) { const bx = x0 + 1 + Math.floor(hash(salt + k, 3) * (w - 3)), by = y0 + 1 + Math.floor(hash(k, salt) * (h - 2)); glyph(p, ['bb'], { b: BEASTS[(salt + k) % BEASTS.length] }, bx, by, true); }
  }
  const hay = (p, x, b, raided) => glyph(p, ['.h.', 'hHd'], raided ? { h: ASHEN, H: BURNT, d: BURNT } : { h: HAY[0], H: HAY[1], d: HAY[2] }, x, b);
  const well = (p, x, b) => glyph(p, ['.s.', 'sws'], { s: [190, 182, 166], w: [70, 110, 150] }, x, b);
  const yardPatch = (p, x0, y0, w, h) => groundBox(p, x0, y0, w, h, c => A.mix(lit(c, 0.25), [214, 196, 150], 0.35));
  function wall(p, x0, y0, w, h, pal, gate) {
    for (let x = x0; x < x0 + w; x++) { if (x !== gate) glyph(p, ['L'], { L: pal.wl }, x, y0 + h - 1, true); glyph(p, ['M'], { M: pal.wm }, x, y0, true); }
    for (let y = y0; y < y0 + h; y++) { glyph(p, ['L'], { L: pal.wl }, x0, y, true); glyph(p, ['S'], { S: pal.ws }, x0 + w - 1, y, true); }
  }
  const treeFor = climate => climate === 'desert' ? 'palm' : climate === 'med' ? 'olive' : 'fruit';

  function hamlet(p, st, x0, y0, w, h, climate, season, raided, variant) {
    const pal = palOf(st), fam = FAMILY[st] || 'roman', lays = LAYOUTS[fam], lay = lays[(variant || 0) % lays.length];
    const b = y0 + h - 1, salt = (x0 * 7 + y0 * 13) % 997, r = n => hash(salt * 31 + n, 17), hw = houseW(st);
    const strips = (xa, xb, n) => { const rects = [], sh = n === 2 ? 3 : 2; let y = b - n * (sh + 1) + 2; for (let k = 0; k < n; k++) { const sw = Math.max(4, (xb - xa) - Math.floor(r(20 + k) * 4)); rects.push([xa + Math.floor(r(30 + k) * (xb - xa - sw + 1)), y, sw, sh]); y += sh + 1; } return rects; };
    if (fam === 'steppe') {                                          // the felt camps: yurts, a pen, a wagon, the flock
      groundBox(p, x0 + 1, y0 + 2, w - 2, h - 2, (c, x, y) => raided ? (hash(x, y) < 0.5 ? A.mix(c, ASHEN, 0.6) : c) : (A.bay(x, y) < 0.35 ? lit(c, 0.1) : c));
      if (lay === 'camp') { piece(p, 'tent', pal, x0 + 1, b, raided); piece(p, 'tent', pal, x0 + 4, b - 3, raided); pen(p, x0 + 9, b - 5, 8, 5, 4, salt, raided); }
      else if (lay === 'camp3') { piece(p, 'tent', pal, x0 + 2, b - 3, raided); piece(p, 'tent', pal, x0 + 7, b - 4, raided); piece(p, 'tent', pal, x0 + 5, b, raided); hay(p, x0 + 12, b, raided); pen(p, x0 + 11, b - 6, 6, 4, 2, salt, raided); }
      else { piece(p, 'wagon', pal, x0 + 1, b, raided); piece(p, 'tent', pal, x0 + 7, b - 1, raided); pen(p, x0 + 11, b - 5, 7, 5, 5, salt, raided); }
      return;
    }
    if (lay === 'pair') {                                            // two farmsteads by their strips of field
      house(p, st, pal, x0, b, raided); house(p, st, pal, x0 + hw + 1, b - 1 - (r(1) < 0.5 ? 1 : 0), raided);
      plots(p, st, pal, climate, season, raided, strips(x0 + 2 * hw + 2, x0 + w, r(5) < 0.5 ? 2 : 3), salt);
      if (!raided && climate !== 'desert') tree(p, x0 + 2 * hw + 1, b);
      else if (!raided) orchard(p, x0 + 2 * hw + 1, b - 1, 1, 1, 'palm', season, raided);
    } else if (lay === 'yard' || lay === 'barns') {                 // a farmstead and its barn round a yard, a shed; a field
      yardPatch(p, x0 + 1, b - 3, 11, 4);
      house(p, st, pal, x0, b, raided);
      piece(p, 'barn', pal, x0 + hw + 1, b - (lay === 'barns' ? 0 : 1), raided);
      if (lay === 'yard') piece(p, 'shed', pal, x0 + 3, b - 4, raided); else hay(p, x0 + 3, b - 4, raided);
      plots(p, st, pal, climate, season, raided, [[x0 + 15, y0 + 1, 3, 4], [x0 + 15, y0 + 6, 3, 3]], salt);
    } else if (lay === 'orchard') {                                  // a farmstead in its orchard, vines or palms
      house(p, st, pal, x0, b, raided);
      const kind = climate === 'med' && r(7) < 0.5 ? 'vine' : treeFor(climate);
      orchard(p, x0 + hw + 1, y0 + 1, w - hw - 1, h - 1, kind, season, raided);
    } else if (lay === 'tower') {                                    // the Greeks' and the Persians' farm tower over its walled yard
      wall(p, x0 + 1, b - 4, 10, 5, pal, x0 + 5);
      piece(p, 'tower', pal, x0 + 2, b - 1, raided); house(p, st, pal, x0 + 4, b - 1, raided);
      plots(p, st, pal, climate, season, raided, strips(x0 + 12, x0 + w, 2), salt);
    } else if (lay === 'cluster') {                                  // three small houses round a tree or a well
      const hut = fam === 'celt' || fam === 'german' ? 'hut' : 'shed';
      if (fam === 'celt') { piece(p, 'round', pal, x0 + 1, b, raided); piece(p, 'hut', pal, x0 + 9, b - 1, raided); piece(p, 'hut', pal, x0 + 5, b - 4, raided); }
      else { house(p, st, pal, x0, b, raided); piece(p, hut, pal, x0 + hw + 3, b - 1, raided); house(p, st, pal, x0 + 3, b - 4, raided); }
      if (climate === 'desert' || r(2) < 0.5) well(p, x0 + 8, b - 1); else tree(p, x0 + 8, b - 2);
      plots(p, st, pal, climate, season, raided, [[x0 + 13, y0 + 1, 5, 3], [x0 + 13, y0 + 5, 5, 3]], salt);
    } else if (lay === 'stock') {                                    // a farmstead, its pen and its haystacks
      house(p, st, pal, x0, b, raided);
      pen(p, x0 + hw + 2, b - 5, 7, 5, 4, salt, raided);
      hay(p, x0 + hw + 10, b, raided); hay(p, x0 + hw + 10, b - 3, raided);
      if (fam === 'celt' || fam === 'german') piece(p, 'stilts', pal, x0 + 1, b - 4, raided);
    } else if (lay === 'store') {                                    // a roundhouse, its granary on stilts, its fields
      piece(p, 'round', pal, x0, b, raided); piece(p, 'stilts', pal, x0 + 7, b - 1, raided);
      plots(p, st, pal, climate, season, raided, strips(x0 + 11, x0 + w, 3), salt);
    } else if (lay === 'long') {                                     // a longhouse, man and beast under one roof; a granary, a field
      piece(p, 'long', pal, x0, b, raided); piece(p, 'stilts', pal, x0 + 10, b - 1, raided);
      plots(p, st, pal, climate, season, raided, [[x0 + 1, y0 + 1, 7, 3], [x0 + 14, y0 + 2, 4, 6]], salt);
    } else if (lay === 'walled') {                                   // a walled court, a block and its tower inside; a field
      yardPatch(p, x0 + 2, b - 4, 8, 4);
      wall(p, x0 + 1, b - 5, 10, 6, pal, x0 + 6);
      piece(p, fam === 'iberian' ? 'shed' : 'block', pal, x0 + 3, b - 1, raided); piece(p, fam === 'iberian' ? 'tower' : 'ptower', pal, x0 + 7, b - 1, raided);
      plots(p, st, pal, climate, season, raided, strips(x0 + 12, x0 + w, 2), salt);
    } else if (lay === 'tents') {                                    // the herders' tents by a pen, a palm or two
      piece(p, 'tent', pal, x0 + 1, b, raided); piece(p, 'tent', pal, x0 + 6, b - 2, raided);
      pen(p, x0 + 11, b - 5, 7, 5, 4, salt, raided);
      if (!raided) orchard(p, x0 + 2, b - 5, 1, 1, climate === 'north' ? 'fruit' : 'palm', season, raided);
    } else if (lay === 'dove') {                                     // Egypt's: a farmstead, its dovecote, a palm; the fields
      house(p, st, pal, x0, b, raided); piece(p, 'dove', pal, x0 + hw + 1, b, raided);
      plots(p, st, pal, climate, season, raided, strips(x0 + hw + 6, x0 + w, 3), salt);
    } else if (lay === 'granaries') {                                // Egypt's: a row of beehive granaries in their yard
      yardPatch(p, x0 + hw, b - 3, 10, 4);
      house(p, st, pal, x0, b, raided);
      for (let k = 0; k < 3; k++) piece(p, 'granary', pal, x0 + hw + 1 + k * 3, b - (k % 2), raided);
      plots(p, st, pal, climate, season, raided, [[x0 + 1, y0 + 1, 8, 3], [x0 + 15, y0 + 1, 3, 7]], salt);
    } else if (lay === 'garden') {                                   // the Persians' walled garden, its trees in rows, a pavilion
      wall(p, x0 + 5, y0 + 1, 13, h - 1, pal, x0 + 11);
      orchard(p, x0 + 6, y0 + 2, 11, h - 3, climate === 'desert' ? 'palm' : 'fruit', season, raided);
      piece(p, 'dome', pal, x0, b, raided);
    }
  }
  // ── an estate, by culture: r R D the roof lit / mid / dark, L M S the walls, y the court, w water, g t a palm,
  // p a palisade, a b c felt ──
  const ESTATES = {
    roman: ['.rrrRRRRRD..', 'rrrrRRRRRDD.', 'LLMMMMMMMMMS', 'rR.yyyyy.rRD', 'LM.yyyyy.MMS', 'LLLLLdLLLLLS'],
    greek: ['..rRD.......', '..LMS.......', '..LMS.rrRRD.', '..LkS.rrRRDD', 'yyLMSyLLdMMS', 'LLLLLLLLLLLS'],
    punic: ['.LLMS.......', '.LkMS.LLLMS.', '.LLMSyLLdMS.', 'LLLMSyLLLMMS', 'LLLLLdLLLLLS'],
    egyptian: ['..........g..', 'LLLMS.....t..', 'LkLMS.wwww...', 'LLLMSywwwwy..', 'LLLLLdLLLLLLS'],
    persian: ['....rD.......', '...LMS.......', 'LLLLdSLLLLLLS', 'L.g.y.g.y.g.S', 'L..www.....S.', 'LLLLLLLLLLLLS'],
    gallic: ['....rrRD.....', '..rrrRRDD....', '.rrrrRRRDD...', '..LLdMMS..rRD', 'p.p.p.p.p.LdS', 'ppppppppppppp'],
    steppe: ['.ab....ab...', 'abbc..abbc..', 'adbc..adbc..', '........wwww', '........k..k'],
  };
  const ESTATE_OF = { roman: 'roman', hellenistic: 'greek', macedonian: 'greek', pontic: 'greek', illyrian: 'greek', punic: 'punic', numidian: 'punic',
    iberian: 'punic', arab: 'punic', egyptian: 'egyptian', parthian: 'persian', caucasian: 'persian', gallic: 'gallic', germanic: 'gallic', dacian: 'gallic', steppe: 'steppe' };
  function estate(p, st, x, b, raided) {
    const pal = palOf(st), rows = ESTATES[ESTATE_OF[st] || 'roman'];
    const burnt = [52, 40, 32];
    glyph(p, rows, { r: raided ? burnt : pal.rl, R: raided ? burnt : pal.rm, D: raided ? burnt : pal.rd, L: pal.wl, M: pal.wm, S: pal.ws, d: HOLE, k: HOLE,
      y: lit(pal.ws, 0.45), w: [70, 120, 160], g: [70, 128, 54], t: [128, 96, 60], p: [128, 92, 54], a: pal.wl, b: pal.wm, c: pal.ws }, x, b);
  }

  // ── where: a region's sites, from its open land ──
  const climateAt = (L, x, y, i) => {
    if (L.biome[i] === 3 && L.dSea[i] > 24) return 'desert';
    const lat = y / S, tone = L.gs(L.GT, x, y);
    return lat > 420 || (lat > 370 && tone > 0.45) ? 'med' : 'north';
  };
  // the region's window (its box), what is barred in it, a summed table of that, and the distance to a road's route
  function freeLand(r, k, L, ST, g, e) {
    const gb = g.box[k];
    if (!gb) return null;
    const x0 = gb[0], y0 = gb[1], w = gb[2] - gb[0] + 1, h = gb[3] - gb[1] + 1, n = w * h, cls = L.cls, gm = g.map;
    const bad = new Uint8Array(n), out = new Uint8Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y0 + y) * W + x0 + x, o = y * w + x;
      if (gm[i] !== k) { out[o] = 1; bad[o] = 1; continue; }
      if (!(cls[i] === 1 || cls[i] === 3) || L.riv[i] || L.dSea[i] < 3 || L.dWall[i] < 2 || L.rk[i] === 1 || bitIs(L.road, i) || bitIs(ST.block, i) || bitIs(ST.chip, i)) bad[o] = 1;
    }
    // a border's band: within EDGE px of another region (a running count along each row, then each column)
    const band = new Uint8Array(n);
    for (let y = 0; y < h; y++) { let last = -1e9; for (let x = 0; x < w; x++) { if (out[y * w + x]) last = x; if (x - last <= EDGE) band[y * w + x] = 1; } last = 1e9; for (let x = w - 1; x >= 0; x--) { if (out[y * w + x]) last = x; if (last - x <= EDGE) band[y * w + x] = 1; } }
    for (let x = 0; x < w; x++) { let last = -1e9; for (let y = 0; y < h; y++) { if (out[y * w + x]) last = y; if (y - last <= EDGE) band[y * w + x] = 1; } last = 1e9; for (let y = h - 1; y >= 0; y--) { if (out[y * w + x]) last = y; if (last - y <= EDGE) band[y * w + x] = 1; } }
    for (let o = 0; o < n; o++) if (band[o]) bad[o] = 1;
    // the town's worked land: the px its fields and buildings were painted on, spread 2 px (along the rows, then the
    // columns), within the window
    const bf = e && e.buf;
    if (bf) {
      const wk = new Uint8Array(n), wk2 = new Uint8Array(n);
      const ya = Math.max(0, bf.y0 - y0), yb = Math.min(h - 1, bf.y0 + bf.h - 1 - y0), xa = Math.max(0, bf.x0 - x0), xb = Math.min(w - 1, bf.x0 + bf.w - 1 - x0);
      for (let Y = ya; Y <= yb; Y++) for (let X = xa; X <= xb; X++) { const q = ((Y + y0 - bf.y0) * bf.w + (X + x0 - bf.x0)) * 4; if (bf.g[q + 3] || bf.u[q + 3]) wk[Y * w + X] = 1; }
      for (let Y = Math.max(0, ya - 2); Y <= Math.min(h - 1, yb + 2); Y++) for (let X = Math.max(0, xa - 2); X <= Math.min(w - 1, xb + 2); X++) { const o = Y * w + X; if (wk[o] || (X > 0 && wk[o - 1]) || (X > 1 && wk[o - 2]) || (X < w - 1 && wk[o + 1]) || (X < w - 2 && wk[o + 2])) wk2[o] = 1; }
      for (let Y = Math.max(0, ya - 2); Y <= Math.min(h - 1, yb + 2); Y++) for (let X = Math.max(0, xa - 2); X <= Math.min(w - 1, xb + 2); X++) { const o = Y * w + X; if (wk2[o] || (Y > 0 && wk2[o - w]) || (Y > 1 && wk2[o - 2 * w]) || (Y < h - 1 && wk2[o + w]) || (Y < h - 2 && wk2[o + 2 * w])) bad[o] = 1; }
    }
    const sat = new Uint32Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += bad[y * w + x]; sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row; } }
    // the distance to a road's route (chamfer 5 / 7, in px)
    const d = new Uint16Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = bitIs(L.road, (y0 + y) * W + x0 + x) ? 0 : 65535;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w + x; let v = d[o]; if (x > 0 && d[o - 1] + 5 < v) v = d[o - 1] + 5; if (y > 0) { if (d[o - w] + 5 < v) v = d[o - w] + 5; if (x > 0 && d[o - w - 1] + 7 < v) v = d[o - w - 1] + 7; if (x < w - 1 && d[o - w + 1] + 7 < v) v = d[o - w + 1] + 7; } d[o] = v; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const o = y * w + x; let v = d[o]; if (x < w - 1 && d[o + 1] + 5 < v) v = d[o + 1] + 5; if (y < h - 1) { if (d[o + w] + 5 < v) v = d[o + w] + 5; if (x < w - 1 && d[o + w + 1] + 7 < v) v = d[o + w + 1] + 7; if (x > 0 && d[o + w - 1] + 7 < v) v = d[o + w - 1] + 7; } d[o] = v; }
    const free = (bx0, by0, bx1, by1) => bx0 >= 0 && by0 >= 0 && bx1 < w && by1 < h && sat[(by1 + 1) * (w + 1) + bx1 + 1] - sat[by0 * (w + 1) + bx1 + 1] - sat[(by1 + 1) * (w + 1) + bx0] + sat[by0 * (w + 1) + bx0] === 0;
    return { x0, y0, w, h, free, road: (x, y) => d[(y - y0) * w + (x - x0)] / 5 };
  }
  // the region's sites: the town's land's box (worked land, or the town's own), its tier's count, the first an estate
  // where a great power holds a town of tier III or more
  function layout(r, k, L, ST, g, e) {
    const tb = II.mapTowns.box(r.id);
    if (!tb) return [];
    const st = styleOf(r.owner, r), tier = Math.max(1, Math.min(5, r.tier || 1)), fd = FACTION_DATA[r.owner], great = !!(fd && !fd.independent);
    const lb = e && e.T ? e.T.box : tb, tcx = (lb[0] + lb[2]) / 2, tcy = (lb[1] + lb[3]) / 2, trad = Math.max(lb[2] - lb[0], lb[3] - lb[1]) / 2;
    const fl = freeLand(r, k, L, ST, g, e);
    if (!fl) return [];
    // the region's hamlets take its people's layouts in turn from a start of its own, so no two in a region are alike
    const out = [], seed = Math.floor(hash(k * 13 + 5, 7) * 12);
    for (let c = 0; c < HAMLETS[tier]; c++) {
      const est = c === 0 && great && tier >= 3 && ESTATE_OF[st], rows = est ? ESTATES[ESTATE_OF[st]] : null;
      const w = rows ? rows[0].length + 2 : HW, h = rows ? rows.length + 2 : HH;
      let best = null, bs = -Infinity;
      for (let y = fl.y0; y + h - 1 < fl.y0 + fl.h; y += 2) for (let x = fl.x0; x + w - 1 < fl.x0 + fl.w; x += 2) {
        if (!fl.free(x - fl.x0, y - fl.y0, x + w - 1 - fl.x0, y + h - 1 - fl.y0)) continue;
        const mx = x + (w >> 1), fy = y + h - 1, i = fy * W + mx;
        if (out.some(q => Math.hypot(mx - q.mx, fy - q.fy) < SPACING)) continue;
        if (climateAt(L, mx, fy, i) === 'desert' && L.dRiv[i] > 10) continue;
        const dt = Math.hypot(mx - tcx, fy - tcy), road = fl.road(mx, fy), riv = L.dRiv[i];
        const s = -Math.abs(road - 7) * 0.5 + (riv < 14 ? 5 - riv * 0.3 : 0) - L.gs(L.GR, mx, fy) * 10 - L.gs(L.GF, mx, fy) * 8 - Math.abs(dt - trad - 40) * 0.03 + hash(x, y) * 3;
        if (s > bs) { bs = s; best = { x0: x, y0: y, x1: x + w - 1, y1: y + h - 1, mx, fy }; }
      }
      if (!best) break;
      out.push(Object.assign(best, { estate: !!est, climate: climateAt(L, best.x0 + 1, best.y1 - 1, (best.y1 - 1) * W + best.x0 + 1), variant: seed + c }));
    }
    return out;
  }
  // a site painted into its own two layers (ground; over the fills), as map-land.js paints a town's
  function paint(site, st, season, raided, ground, cls) {
    const x0 = Math.max(0, site.x0 - 1), y0 = Math.max(0, site.y0 - 2), x1 = Math.min(W - 1, site.x1 + 2), y1 = Math.min(H - 1, site.y1 + 2);
    const w = x1 - x0 + 1, h = y1 - y0 + 1, gb = new Uint8ClampedArray(w * h * 4), ub = new Uint8ClampedArray(w * h * 4);
    const loc = i => ((((i / W) | 0) - y0) * w + (i % W) - x0) * 4;
    const gr = i => [ground[i * 4], ground[i * 4 + 1], ground[i * 4 + 2]];
    const p = {
      W,
      land: (x, y) => x >= x0 && y >= y0 && x <= x1 && y <= y1 && cls[y * W + x] !== 0,
      set: (i, c) => { const o = loc(i); gb[o] = c[0]; gb[o + 1] = c[1]; gb[o + 2] = c[2]; gb[o + 3] = 255; },
      setUp: (i, c) => { const o = loc(i); ub[o] = c[0]; ub[o + 1] = c[1]; ub[o + 2] = c[2]; ub[o + 3] = 255; },
      cur: i => { const o = loc(i); return gb[o + 3] ? [gb[o], gb[o + 1], gb[o + 2]] : gr(i); },
      ground: gr,
    };
    if (site.estate) estate(p, st, site.x0 + 1, site.y1 - 1, raided);
    else hamlet(p, st, site.x0 + 1, site.y0 + 1, site.x1 - site.x0 - 1, site.y1 - site.y0 - 1, site.climate, season, raided, site.variant);
    return { x0, y0, w, h, g: gb, u: ub };
  }

  // ── the bake's call (map-land.js sync): every explored region's hamlets laid out and painted as needed; returns
  // their buffers and boxes, and whether any was laid out again ──
  const _regions = new Map();                                   // id → { lkey, pkey, sites, bufs }
  let _shape = '', _stWas = null;
  // Do the towns' and the chips' ground (map-land.js statics) differ between a and b anywhere in a box?
  function movedIn(b, a, c) {
    for (let y = b[1]; y <= b[3]; y++) for (let j = (y * W + b[0]) >> 3, e = (y * W + b[2]) >> 3; j <= e; j++) if (a.block[j] !== c.block[j] || a.chip[j] !== c.chip[j]) return true;
    return false;
  }
  // until: only as many regions as fit till then (map-land.js ahead); null back: more to do
  const ahead = (o, until) => sync(o, until) === null;
  function sync(o, until) {
    const { L, g, ST, towns, season, raided, ground, mark, shape } = o;
    let laid = false;
    // the towns' shapes changed: laid out again where that ground moved in the region itself (all of them were: 0.05 s for every capture)
    if (shape !== _shape) { _shape = shape; for (const [id, e] of _regions) { const b = g.box[g.index[id]]; if (!_stWas || !b || movedIn(b, _stWas, ST)) e.lkey = ''; } _stWas = ST; }
    const seen = new Set();
    for (const r of G.regions) {
      if (!r || r.isSea || !_fogExplored(r.id)) continue;
      const k = g.index[r.id];
      if (!k) continue;
      if (until && performance.now() > until) return null;
      seen.add(r.id);
      const te = towns.get(r.id), st = styleOf(r.owner, r), fd = FACTION_DATA[r.owner];
      const lkey = [st, r.tier || 1, fd && !fd.independent ? 1 : 0, te ? te.lkey : ''].join('|');
      let e = _regions.get(r.id);
      if (!e || e.lkey !== lkey) {
        if (e) for (const b of e.bufs) mark([b.x0, b.y0, b.x0 + b.w - 1, b.y0 + b.h - 1]);
        e = { lkey, pkey: '', sites: layout(r, k, L, ST, g, te), bufs: [] };
        _regions.set(r.id, e);
        laid = true;
      }
      const pkey = season + '|' + (raided.has(r.id) ? 1 : 0) + '|' + r.owner;
      if (e.pkey !== pkey) {
        for (const b of e.bufs) mark([b.x0, b.y0, b.x0 + b.w - 1, b.y0 + b.h - 1]);
        e.bufs = e.sites.map(s => paint(s, st, season, raided.has(r.id), ground, L.cls));
        for (const b of e.bufs) mark([b.x0, b.y0, b.x0 + b.w - 1, b.y0 + b.h - 1]);
        e.pkey = pkey;
      }
    }
    for (const [id, e] of _regions) if (!seen.has(id)) { for (const b of e.bufs) mark([b.x0, b.y0, b.x0 + b.w - 1, b.y0 + b.h - 1]); _regions.delete(id); laid = true; }
    const bufs = [], blocks = [];
    for (const e of _regions.values()) { for (const b of e.bufs) bufs.push(b); for (const s of e.sites) blocks.push([s.x0 + 1, s.y0 + 1, s.x1 - 1, s.y1 - 1]); }
    return { laid, bufs, blocks };
  }

  // every family's layouts, each on a patch of plain ground, for a sheet: [{ style, layout, w, h, paint(p) }]
  function looks() {
    const out = [], one = { roman: 'roman', greek: 'hellenistic', celt: 'gallic', german: 'germanic', iberian: 'iberian', punic: 'punic', egypt: 'egyptian', persian: 'parthian', steppe: 'steppe' };
    for (const fam in LAYOUTS) LAYOUTS[fam].forEach((lay, v) => out.push({ style: one[fam], family: fam, layout: lay, w: HW, h: HH,
      paint: (p, climate) => hamlet(p, one[fam], 1, 1, HW - 2, HH - 2, climate, 'summer', false, v) }));
    return out;
  }
  II.mapLandCountry = { sync, ahead, looks, LAYOUTS, FAMILY, layouts: () => { const o = {}; for (const [id, e] of _regions) { const r = R(id), fam = FAMILY[styleOf(r.owner, r)] || 'roman'; for (const s2 of e.sites) if (!s2.estate) { const k2 = fam + ':' + LAYOUTS[fam][s2.variant % LAYOUTS[fam].length]; o[k2] = (o[k2] || 0) + 1; } } return o; }, HAMLETS, ESTATE_OF, count: () => { let n = 0; for (const e of _regions.values()) n += e.sites.length; return n; } };
})();

;
// js/map-war.js
// ─────────────────────────────────────────────────────────────────────────────
// map-war.js — war on the map (campaign map v2 Phase 5). II.mapWar.
//
// The battles of the last few turns (G.battles, war-record.js) and the sieges' links, on the
// art grid, over the towns and under the hosts:
//   • this round's battles — on land the victor's trophy (a post dressed in the winner's
//     helmet, cuirass and shield, two spears crossed behind, the loser's shield thrown down
//     at its foot) beside the town fought over, on the side the attacker came from; at sea
//     the loser's wreck (planks, the broken mast, its sail on the water);
//   • the three turns after — a scar: the trampled field (the ground churned, the loser's
//     shields and broken spears), fading; at sea the wreck breaking up;
//   • a besieging host's link to the city it besieges — a dashed line in the besieger's
//     colour from the host to the works, over a sea route too, passing under towns and hosts;
//   • during the AI replay, this round's marks of the faction on its card ringed in yellow.
// The player's battles show wherever explored; the rest, and the links, only where the
// player can see now (as AI hosts and sieges). Laid after the hosts are placed, on the ground
// left free (off the towns and their marks, their names and the hosts), so every host stays
// where map-hosts.js puts it. Colours and looks by owner key (II.mapHosts.sideOf).
// One art-grid canvas, rebuilt only when its key changes (the battles shown and their ages,
// the sieges, the hosts' places, the replay's faction), drawn with II.mapTerrain.blit. Each
// mark is its frame-0 pose; while the living map runs (Phase 6) the wrecks and the siege lines
// are left to the overlay (map-fx-idle.js: they bob, their dashes march). The painters are pure;
// the node mock-ups run them (docs/mockups/campaign-map-v2/mock-phase1.js … phase6).
// Loads before map.js with the other split map files; top level is this one IIFE.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const W = MAP_ART_W, H = MAP_ART_H, N = W * H;
  const INK = [38, 24, 14], WOOD = [128, 88, 48], METAL = [226, 226, 218], FOAM = [236, 242, 244];
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const bay = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  const shade = (c, k) => c.map(v => Math.round(v * k));
  const lighten = (c, k) => c.map(v => Math.min(255, Math.round(v + (255 - v) * k)));
  const finishOf = (g, ax, ay, ring) => II.mapHosts._finish(g, ax, ay, ring ? { selected: true } : null);

  // ── the marks (pure; a side: II.mapHosts.sideOf's { look, pal, map }) ───────
  // The victor's trophy; ring: the replay's highlight.
  function trophy(win, lose, ring) {
    const M = II.mapHosts, put = M._put, rows = M._rows, stamp = M._stamp;
    const C = M._coloursOf(win.pal, win.map), CL = M._coloursOf(lose.pal, lose.map);
    const GW = 22, GH = 26, B = 21, X = 10, g = M._grid(GW, GH);
    stamp(g, t => {                                             // the spears crossed behind
      for (let i = 0; i <= 9; i++) { put(t, X - 5 + i, B - 3 - i, C.w); put(t, X + 5 - i, B - 3 - i, C.w); }
      put(t, X + 5, B - 13, C.m); put(t, X - 5, B - 13, C.m);
    });
    stamp(g, t => {                                             // the post and its crossbar
      for (let y = B - 13; y <= B; y++) put(t, X, y, WOOD);
      for (let x = X - 4; x <= X + 4; x++) put(t, x, B - 10, WOOD);
    });
    stamp(g, t => rows(t, ['AAAAA', '.AAA.', '.tTt.', '.t.T.'], X - 2, B - 11, C));   // the cuirass, the tunic under it
    const helm = (M.HEADS[win.look.head] || M.HEADS.cap).map(r => r.replace(/k/g, 'H'));   // the side's own helmet, no face
    const cr = (win.look.crest && M.CRESTS[win.look.crest]) || null;
    stamp(g, t => { rows(t, helm, X - 2, B - 11 - helm.length, C); if (cr) rows(t, cr, X - 2, B - 11 - helm.length - cr.length, C); });
    const sh = win.look.shield && M.SHIELDS[win.look.shield];
    if (sh) stamp(g, t => rows(t, sh, X - 4 - sh[0].length + 2, B - 10, C));            // hung on the crossbar
    stamp(g, t => {                                             // the loser's shield and a spear, thrown down
      rows(t, ['.SSS.', 'SsasS'], X + 2, B - 1, CL);
      for (let i = 0; i < 6; i++) put(t, X - 7 + i, B - (i >> 1), CL.w);
    });
    return finishOf(g, X, B, ring);
  }

  // The loser's wreck in its sail's colour (map: rgb); age 0 this round, 1–3 breaking up.
  const WRECK = [
    ['......m.........', '.....m...........', '..WwwwW.oxcccx...', '...o....xcvccxo..', 'o.ww...o..ooo.wW.'],
    ['................', '.................', '..WwwwW..xccx....', '.........xcvx....', '...........o.wW..'],
    ['................', '.................', '...WwwW..........', '.................', '.............ww..'],
    ['................', '.................', '.................', '.......wwW.......', '.................'],
  ];
  function wreck(map, age, ring) {
    const M = II.mapHosts, g = M._grid(22, 12);
    const C = { m: [70, 46, 26], w: [168, 120, 70], W: [110, 74, 40], c: map, v: shade(map, 0.7), x: [236, 226, 200], o: FOAM };
    const R0 = WRECK[age || 0];
    M._stamp(g, t => M._rows(t, R0.map(r => r.replace(/o/g, '.')), 2, 3, C));   // the foam is not outlined
    M._rows(g, R0.map(r => r.replace(/[^o]/g, '.')), 2, 3, C);
    return finishOf(g, 10, 7, ring);
  }

  // The trampled field, age 1–3: the ground churned dark (dithered thinner each turn), the
  // loser's shields and a helmet, broken spears — fewer each turn.
  function field(lose, age) {
    const M = II.mapHosts, put = M._put, rows = M._rows;
    const CL = M._coloursOf(lose.pal, lose.map), g = M._grid(26, 14), B = 9, cx = 12;
    const cover = [0, 0.8, 0.5, 0.25][age];
    for (let y = B - 5; y <= B + 3; y++) for (let x = 0; x < 26; x++) {
      const dx = (x - cx) / 11, dy = (y - B) / 4, r = dx * dx + dy * dy;
      if (r < 1 && bay(x, y) < cover * (1.2 - r)) put(g, x, y, [58, 40, 22, 120]);
    }
    const bits = [
      t => { for (let i = 0; i < 4; i++) put(t, 4 + i, B - 3 + (i >> 1), WOOD); put(t, 3, B - 3, METAL); },   // a spear, broken
      t => rows(t, ['.SS', 'SsS'], 15, B - 2, CL),                                                               // a shield
      t => { for (let i = 0; i < 3; i++) put(t, 19 + i, B + 1 - i, WOOD); put(t, 22, B - 2, METAL); },         // a spear stuck in the ground
      t => rows(t, ['SS.', 'SsS'], 8, B + 1, CL),
      t => rows(t, ['.h.', 'hHh'], 11, B - 2, CL),                                                               // a helmet
    ];
    bits.slice(0, [0, 5, 3, 1][age]).forEach(b => M._stamp(g, b));
    return finishOf(g, cx, B, false);
  }

  // The siege link: a dashed line in the besieger's colour (rgb), edged in ink, from the host's
  // box hb to the works round the town's box tb; only on px that are free in busy (it passes
  // under towns, marks and hosts). → its px [x, y, rgb]; phase 0–5 marches the dashes toward the
  // city (the living map; 0 is the still).
  function trailPx(busy, hb, tb, rgb, phase) {
    const lit = lighten(rgb, 0.25);
    const w = tb[2] - tb[0] + 1, h = tb[3] - tb[1] + 1;
    const cxT = tb[0] + w / 2, cyT = tb[1] + h / 2 + 1, rx = w / 2 + 6, ry = h / 2 + 5;
    const hx = (hb[0] + hb[2]) / 2, hy = hb[3] - 2;
    const th = Math.atan2(hy - cyT, hx - cxT);
    const ex = cxT + rx * Math.cos(th), ey = cyT + ry * Math.sin(th);
    const dx = ex - hx, dy = ey - hy, len = Math.hypot(dx, dy) || 1;
    const sx = hx + dx / len * ((hb[2] - hb[0]) / 2 + 3), sy = hy + dy / len * 4;
    const n = Math.round(Math.hypot(ex - sx, ey - sy)), pts = [];
    for (let i = 0; i <= n; i++) {
      const x = Math.round(sx + (ex - sx) * i / (n || 1)), y = Math.round(sy + (ey - sy) * i / (n || 1));
      if (!pts.length || pts[pts.length - 1][0] !== x || pts[pts.length - 1][1] !== y) pts.push([x, y]);
    }
    const free = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !busy[y * W + x];
    const core = [], out = [];
    pts.forEach(([x, y], i) => { if (free(x, y) && ((i - (phase || 0)) % 6 + 6) % 6 < 4) core.push([x, y]); });
    const on = new Set(core.map(([x, y]) => y * W + x));
    for (const [x, y] of core) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!on.has((y + b) * W + x + a) && free(x + a, y + b)) out.push([x + a, y + b, INK]);
    for (const [x, y] of core) out.push([x, y, lit]);
    return out;
  }
  // …painted into layer (W×H RGBA)
  function trail(layer, busy, hb, tb, rgb) {
    for (const [x, y, c] of trailPx(busy, hb, tb, rgb, 0)) { const o = (y * W + x) * 4; layer[o] = c[0]; layer[o + 1] = c[1]; layer[o + 2] = c[2]; layer[o + 3] = 255; }
  }

  // ── placement, on the art grid ─────────────────────────────────────────────
  // Is the sprite and its 1-px ring free in busy (and off the name chips) at anchor (ax, ay)?
  // water: every px on water (and, given zone, ≥ 60 % of it in that sea zone); land (map-placement.md,
  // rule 1): no px on the wasteland, share of them on the playable land of zone (the town's region),
  // its feet there.
  function fits(sp, ax, ay, busy, chips, cls, water, share, zone) {
    const x0 = ax - sp.ax, y0 = ay - sp.ay;
    const mine = k => (cls[k] === 1 || cls[k] === 3) && (!zone || zone.map[k] === zone.k);
    let on = 0, all = 0, inZone = 0;
    for (let y = -1; y <= sp.h; y++) for (let x = -1; x <= sp.w; x++) {
      const X = x0 + x, Y = y0 + y;
      if (X < 0 || Y < 0 || X >= W || Y >= H) return false;
      const k = Y * W + X;
      if (busy[k] || chips[k]) return false;
      if (x < 0 || y < 0 || x >= sp.w || y >= sp.h || !sp.data[(y * sp.w + x) * 4 + 3]) continue;
      all++;
      if (water) {
        if (cls[k] !== 0) return false;
        on++;
        if (zone && zone.map[k] === zone.k) inZone++;
      } else if (cls[k] === 2) return false;
      else if (mine(k)) on++;
    }
    if (water) return !zone || inZone >= all * 0.6;
    return on >= all * share && mine(ay * W + ax);
  }
  // Beside a town (node t: [x, y], box tb) toward the attacker: of every spot within reach
  // (32 directions) where it fits wholly on its region's playable land (zone) — else partly over
  // the shore or the border (¾ on it, its feet on it), never the wasteland — the nearest, a turn
  // away from the attacker's side costing a few px.
  function besideTown(sp, t, tb, toward, busy, chips, cls, zone) {
    const a0 = Math.atan2(toward[1], toward[0]);
    const r0 = Math.max(tb[2] - tb[0] + 1, tb[3] - tb[1] + 1) / 2 + Math.max(sp.w, sp.h) / 2 - 2;
    for (const [share, reach] of [[1, 30], [0.75, 40]]) {
      let best = null, bc = 1e9;
      for (let r = r0; r <= r0 + reach; r += 1.5) for (let i = 0; i < 32; i++) {
        const da = (i < 16 ? i : i - 32) / 32 * Math.PI * 2, cost = r + 5 * Math.abs(da);
        if (cost >= bc) continue;
        const ax = Math.round(t[0] + r * Math.cos(a0 + da)), ay = Math.round(t[1] + 2 + r * 0.75 * Math.sin(a0 + da) + sp.h / 2);
        if (fits(sp, ax, ay, busy, chips, cls, false, share, zone)) { best = [ax, ay]; bc = cost; }
      }
      if (best) return best;
    }
    return null;
  }
  // At sea, near the zone's middle p (below its fleets), on water in the zone.
  function atSea(sp, p, busy, chips, cls, zone) {
    for (let r = 0; r <= 70; r += 2) for (let a = 0; a < 16; a++) {
      const th = a / 16 * Math.PI * 2, ax = Math.round(p[0] + r * Math.cos(th)), ay = Math.round(p[1] + 14 + r * 0.7 * Math.sin(th));
      if (fits(sp, ax, ay, busy, chips, cls, true, 1, zone)) return [ax, ay];
      if (!r) break;
    }
    return null;
  }
  // Lays a sprite into layer (alpha over what's there) with its top-left at (x0, y0); its px busy.
  // keep: only takes its px (the overlay draws it).
  function lay(layer, busy, sp, x0, y0, keep) {
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
      const a = (y * sp.w + x) * 4, al = sp.data[a + 3] / 255;
      if (!al) continue;
      const k = (y0 + y) * W + x0 + x, o = k * 4;
      busy[k] = 1;
      if (keep) continue;
      for (let i = 0; i < 3; i++) layer[o + i] = layer[o + 3] ? layer[o + i] * (1 - al) + sp.data[a + i] * al : sp.data[a + i];
      layer[o + 3] = layer[o + 3] ? 255 : Math.round(al * 255);
    }
  }

  // ── in the game ────────────────────────────────────────────────────────────
  const fill = (a, x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) a.fill(1, y * W + Math.max(0, x0), y * W + Math.min(W - 1, x1) + 1); };
  const toArt = (mx, my) => [Math.round((mx - imgOffsetX) * W / imgDrawW), Math.round((my - imgOffsetY) * H / imgDrawH)];
  function nodeArt(r) {
    const sx = typeof MAP_NODE_SHIFT_X === 'number' ? MAP_NODE_SHIFT_X : 0, sy = typeof MAP_NODE_SHIFT_Y === 'number' ? MAP_NODE_SHIFT_Y : 0;
    return [Math.round((r.fx + sx) * W), Math.round((r.fy + sy) * H)];
  }
  // a place's art px: a town's node, else a sea zone's middle
  function placeArt(id) {
    const r = id && R(id);
    if (r && !r.isSea && typeof r.fx === 'number') return nodeArt(r);
    const c = id && typeof zoneCentroidPx === 'function' && imgDrawW ? zoneCentroidPx(id) : null;
    return c ? toArt(c.x, c.y) : null;
  }
  // Where a sea fight was: on the line from where the attacker came (b.from: a port, another sea) to the zone's middle
  // p0, 12 px (first grid) into the zone past where the line enters it — between the fleets, or off the port attacked.
  // null without a from, or a line that never enters the zone.
  function whereFought(b, p0, sea, zk) {
    const f = placeArt(b.from);
    if (!f) return null;
    const L = Math.hypot(p0[0] - f[0], p0[1] - f[1]);
    if (!L) return null;
    for (let s = 0; s <= L; s++) {
      const x = Math.round(f[0] + (p0[0] - f[0]) * s / L), y = Math.round(f[1] + (p0[1] - f[1]) * s / L);
      if (sea[y * W + x] !== zk) continue;
      const t = Math.min(L, s + 12 * MAP_ART_SCALE);
      return [Math.round(f[0] + (p0[0] - f[0]) * t / L), Math.round(f[1] + (p0[1] - f[1]) * t / L)];
    }
    return null;
  }

  let _hosts = [], _key = '', _set = null, _live = [], _liveRev = 0;   // _set: the layer as tiles (II.mapTiles)
  // the marks laid in the last bake ({ key (the battle's), b, sp, x0, y0, age, wreck }) and whether
  // the layer is drawn — the living map's changes (map-fx-changes.js) raise a fresh one
  let _laid = [], _drawn = false;
  const battleKey = b => [b.t, b.at, b.att, b.def].join(',');
  // the living map's list: a fresh one (and a revision) for every bake, or none
  function setLive(list) { if (list || _live.length) { _live = list || []; _liveRev++; if (II.mapFx && II.mapFx.wake) II.mapFx.wake(); } }

  // The placed markers (map-markers.js, after II.mapHosts.place): the marks keep off them.
  function hostsPlaced(markers) { _hosts = markers || []; }

  function sync() {
    if (typeof G === 'undefined' || !G || !II.warRecord || !II.mapHosts || !II.mapTowns) return null;
    const fog = II.fog;
    const explored = id => !fog || fog.isExplored(id), visible = id => !fog || fog.isVisible(id);
    const fid = II.aiReplay && II.aiReplay.current ? II.aiReplay.current() : null;
    // the battles shown: this round's (age 0) first, then the scars, freshest first
    const shown = [];
    for (const b of II.warRecord.battles()) {
      const age = II.warRecord.ageOf(b);
      if (age < 0 || age > II.warRecord.SCAR_TURNS) continue;
      if (!(b.you ? explored(b.at) : visible(b.at))) continue;
      shown.push({ b, age, ring: !age && !!fid && (b.att === fid || b.def === fid) });
    }
    shown.sort((p, q) => p.age - q.age);
    // the sieges whose city is in sight and whose besieger's marker is on the map
    const links = [];
    for (const cid in (G.sieges || {})) {
      const s = G.sieges[cid];
      if (!s || !explored(cid) || !visible(cid)) continue;
      const m = _hosts.find(h => h.box && !h.gens && h.armies && h.armies.some(a => a.id === s.armyId));
      const army = G.armies && G.armies[s.armyId];
      if (m && army) links.push({ cid, box: m.box, by: army.faction || II.utils.playerKey() });
    }
    if (!shown.length && !links.length) { if (_key) setLive(null); _key = ''; if (_laid.length) _laid = []; _drawn = false; return null; }
    // the living map: the wrecks and the siege lines are drawn by the overlay; the trophies and the
    // fresh fields listed
    const lv = !!(II.mapFx && II.mapFx.live && II.mapFx.live('idle'));
    const key = (lv ? 'L|' : '') + shown.map(({ b, age, ring }) => [b.t, b.ai ? 1 : 0, b.at, b.from, b.att, b.def, b.win, age, ring ? 1 : 0].join(',')).join(';') + '|' +
      links.map(l => l.cid + ',' + l.by + ',' + l.box.join(',')).join(';') + '|' +
      _hosts.map(h => h.box ? h.box.join(',') : '').join(';') + '|' + II.mapTowns.shapeRev() + '|' +
      (II.mapLand && II.mapLand.blocksRev ? II.mapLand.blocksRev() : 0) + '|' +
      (typeof _regionPathGeomKeyNow === 'function' ? _regionPathGeomKeyNow() : '');   // the name chips' size on the art grid
    if (key === _key && _set) { _drawn = true; return _set; }
    const cls = II.mapTerrain && II.mapTerrain.classes(), taken = II.mapTowns.taken(), grid = II.mapRegions && II.mapRegions.grid && II.mapRegions.grid();
    if (!cls || !taken || !imgDrawW) { _drawn = false; return null; }
    // built whole, kept as tiles; what the marks keep off made for this bake alone: busy (the towns and their
    // marks, the hosts), chips (the name chips — the marks keep off them, the lines pass under)
    const layer = new Uint8ClampedArray(N * 4), busy = new Uint8Array(N), chips = new Uint8Array(N);
    busy.set(taken);
    for (const r of G.regions) {                                // each town with a ring, and its name chip
      if (!r || r.isSea) continue;
      const tb = II.mapTowns.box(r.id);
      if (tb) fill(busy, tb[0] - 1, tb[1] - 1, tb[2] + 1, tb[3] + 1);
      const a = typeof _stableCityLabelAnchor === 'function' ? _stableCityLabelAnchor(r.id) : null;
      if (a && typeof _measureLabelChipForLayout === 'function') {
        const c = _measureLabelChipForLayout(mapCtx, r), p0 = toArt(a.x - c.chipW / 2, a.y - c.chipH / 2), p1 = toArt(a.x + c.chipW / 2, a.y + c.chipH / 2);
        fill(chips, p0[0], p0[1], p1[0], p1[1]);
      }
    }
    // the sea names too: no wreck lies on one (map-placement.md, rule 6)
    for (const c of (II.mapWaterZones && II.mapWaterZones.nameBoxes ? II.mapWaterZones.nameBoxes() : [])) fill(chips, c[0], c[1], c[2], c[3]);
    for (const h of _hosts) if (h.box) fill(busy, h.box[0] - 1, h.box[1] - 1, h.box[2] + 1, h.box[3] + 1);
    for (const b of (II.mapLand && II.mapLand.blockBoxes ? II.mapLand.blockBoxes() : [])) fill(busy, b[0], b[1], b[2], b[3]);   // the land's buildings
    const side = owner => II.mapHosts.sideOf(owner), live = lv ? [] : null, laid = [];
    for (const { b, age, ring } of shown) {
      const lose = b.win === 'att' ? b.def : b.att, win = b.win === 'att' ? b.att : b.def;
      const tb = II.mapTowns.box(b.at);
      let sp, at = null;
      if (tb) {                                                 // on land, beside the town fought over
        sp = age ? field(side(lose), age) : trophy(side(win), side(lose), false);
        const t = nodeArt(R(b.at)), f = placeArt(b.from), rk = grid ? grid.index[b.at] : undefined;
        at = besideTown(sp, t, tb, f ? [f[0] - t[0], f[1] - t[1]] : [0, 1], busy, chips, cls, typeof rk === 'number' ? { map: grid.map, k: rk } : null);
      } else {                                                  // at sea, where the fight was (rule 6)
        const p0 = placeArt(b.at);
        if (!p0) continue;
        sp = wreck(side(lose).map, age, false);
        const zk = grid ? grid.seaIds.indexOf(b.at) : -1;
        const p = (zk >= 0 && whereFought(b, p0, grid.sea, zk)) || p0;
        at = atSea(sp, p, busy, chips, cls, zk >= 0 ? { map: grid.sea, k: zk } : null);
      }
      if (!at) continue;
      // the replay's ring round the mark where the plain mark stands: a highlight never moves what it marks
      if (ring) sp = tb ? trophy(side(win), side(lose), true) : wreck(side(lose).map, age, true);
      const x0 = at[0] - sp.ax, y0 = at[1] - sp.ay, sea = !tb, bk = battleKey(b);
      lay(layer, busy, sp, x0, y0, live && sea);
      laid.push({ key: bk, b, sp, x0, y0, age, wreck: sea });
      if (live) live.push(sea ? { k: 'wreck', key: bk, sp, x0, y0 } : !age ? { k: 'trophy', key: bk, sp, x0, y0 } : { k: 'field', key: bk, age, x: at[0], y: at[1] });
    }
    for (const l of links) {
      const tb = II.mapTowns.box(l.cid);
      if (!tb) continue;
      if (live) { const rgb = side(l.by).map; live.push({ k: 'line', cid: l.cid, frames: [0, 1, 2, 3, 4, 5].map(p => trailPx(busy, l.box, tb, rgb, p)) }); }
      else trail(layer, busy, l.box, tb, side(l.by).map);
    }
    _set = II.mapTiles.from(layer, W, H, _set);
    _key = key;
    _laid = laid; _drawn = true;
    setLive(live);
    return _set;
  }

  // Draws the marks and links (after the towns, before the hosts).
  function draw(ctx) {
    const l = sync();
    if (l) II.mapTiles.draw(ctx, l, 'war');
  }

  II.mapWar = Object.assign(II.mapWar || {}, {
    draw,
    sync,
    hostsPlaced,
    // the living map: the moving parts of the last bake ({ k: 'wreck' | 'trophy' | 'field' | 'line' })
    live: () => _live,
    liveRev: () => _liveRev,
    // …its changes: the marks laid, the layer's px as tiles (II.mapTiles) while it is drawn (read only)
    laid: () => _laid,
    data: () => (_drawn && _set ? _set : null),
    // pure pieces, for the node mock-ups (docs/mockups/campaign-map-v2/mock-phase5.js)
    _trophy: trophy,
    _wreck: wreck,
    _field: field,
    _trail: trail,
    _trailPx: trailPx,
  });
})();

;
