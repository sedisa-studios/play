// ─────────────────────────────────────────────────────────────────────────────
// map-labels.js — the realms' names on the campaign map at the country zoom
// (docs/features/Implemented/map-labels.md). II.map.drawCountryNames, countryNamesShown, countryNamePx.
//
//   • Laid out on the art grid (II.mapRegions.grid(), MAP_ART_W × MAP_ART_H): each name on the largest
//     piece of its realm's land — its explored regions, and the ranges only it borders —
//     at the largest size whose letters all stand on that land (a small coastal realm may
//     stand over the sea beside it), tilted along a long strip, bent along its outline.
//   • Fog: only what you have seen is named; a realm with nothing explored has no name.
//   • Drawn over everything on the map (map.js calls it after the hosts), fading out toward
//     the detail view; the living map's overlay keeps off a name's px (map-fx.js reads
//     countryNamePx, as it does the city chips).
//   • Rebuilt when ownership, the explored set, the font or the player changes — not on
//     pan or zoom. Each name is a sprite painted at the device px it shows at.
//
// Also the shape helpers map-city-labels.js uses (_clusterLabelBox).
// Load order: after map.js and map-regions.js (index.html, mobile.html, campaign-sandbox.html).
// ─────────────────────────────────────────────────────────────────────────────

// ── Shape helpers (map-city-labels.js) ───────────────────────────────────────
// A point cloud's label box: its principal axis (flat on a round blob, tilted along a long
// strip) and its extent along and across it. Points are normalised; wS/hS in source px.
function _normaliseLabelAngle(angle) {
  while (angle > Math.PI / 2) angle -= Math.PI;
  while (angle < -Math.PI / 2) angle += Math.PI;
  return angle;
}

/** Principal axis of a point cloud: { angle, elongation }, where elongation is
 *  the major:minor spread ratio (1 = round, large = a long thin strip). */
function _clusterPrincipalAxis(points) {
  if (!points || points.length < 3) return { angle: 0, elongation: 1 };
  const sx = sourceImgW || 1548;
  const sy = sourceImgH || 1016;
  let mx = 0, my = 0;
  for (let i = 0; i < points.length; i++) {
    mx += points[i][0] * sx;
    my += points[i][1] * sy;
  }
  mx /= points.length;
  my /= points.length;

  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < points.length; i++) {
    const dx = points[i][0] * sx - mx;
    const dy = points[i][1] * sy - my;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }

  const spread = Math.hypot(xx - yy, 2 * xy);
  const minor = (xx + yy - spread) / 2;
  return {
    angle: _normaliseLabelAngle(0.5 * Math.atan2(2 * xy, xx - yy)),
    elongation: minor > 1e-9 ? Math.sqrt(((xx + yy + spread) / 2) / minor) : Infinity,
  };
}

function _projectClusterPoints(points, angle) {
  const sx = sourceImgW || 1548;
  const sy = sourceImgH || 1016;
  const ux = Math.cos(angle), uy = Math.sin(angle);
  const vx = -uy, vy = ux;
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const px = points[i][0] * sx;
    const py = points[i][1] * sy;
    const u = px * ux + py * uy;
    const v = px * vx + py * vy;
    if (u < minU) minU = u; if (u > maxU) maxU = u;
    if (v < minV) minV = v; if (v > maxV) maxV = v;
  }
  return { ux, uy, vx, vy, minU, maxU, minV, maxV, wS: maxU - minU, hS: maxV - minV };
}

function _clusterLabelBox(points, fallback) {
  const sx = sourceImgW || 1548;
  const sy = sourceImgH || 1016;
  if (!points || points.length < 3) {
    return {
      cx: fallback.cx,
      cy: fallback.cy,
      angle: 0,
      wS: Math.max(1, (fallback.maxx - fallback.minx) * sx),
      hS: Math.max(1, (fallback.maxy - fallback.miny) * sy)
    };
  }

  const axis = _clusterPrincipalAxis(points);
  const aspect = ((fallback.maxx - fallback.minx) * sx) / Math.max(1, (fallback.maxy - fallback.miny) * sy);
  // The bbox aspect misreads diagonal and upright strips as compact blobs —
  // DELMATAE's diagonal coast has a square bbox, TAULANTII's a tall one — and
  // laid their names flat across the strip at a fraction of the size. A
  // strongly elongated outline follows its own axis, and may tilt steeper.
  const strip = axis.elongation >= 2.4;
  const maxTilt = strip ? Math.PI * 0.36 : Math.PI * 0.26;
  let boxAngle = (aspect < 1.18 && !strip) ? 0 : axis.angle;
  if (Math.abs(boxAngle) > maxTilt) boxAngle = Math.sign(boxAngle) * maxTilt;
  const box = _projectClusterPoints(points, boxAngle);
  const cu = (box.minU + box.maxU) / 2;
  const cv = (box.minV + box.maxV) / 2;
  return {
    cx: (box.ux * cu + box.vx * cv) / sx,
    cy: (box.uy * cu + box.vy * cv) / sy,
    angle: boxAngle,
    wS: Math.max(1, box.wS),
    hS: Math.max(1, box.hS)
  };
}

// ── The face ─────────────────────────────────────────────────────────────────
// Trajan-style Roman inscription capitals (Cinzel, bundled in assets/fonts via the base.css
// @font-face), Georgia until the face has loaded. Canvas text doesn't load a face by itself, so
// it is asked for once; the layout keys on its readiness and is measured again then.
const MAP_COUNTRY_LABEL_FONT = "'Cinzel', Georgia, serif";
let _lblFontReady = false;
if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
  document.fonts.load("700 24px 'Cinzel'")
    .then(() => {
      _lblFontReady = true;
      if (typeof drawMap === 'function') drawMap();
    })
    .catch(() => {});
}

const LBL_W = MAP_ART_W, LBL_H = MAP_ART_H;   // the art grid (map-terrain.js)
const LBL_K         = 0.10;        // letter spacing : size (manual — Cinzel spaces itself)
const LBL_LINE_GAP  = 1.05;        // line height : size
const LBL_FS_MAX    = 24 * MAP_ART_SCALE;   // art px (the same size on screen at any art grid)
const LBL_FS_MIN    = 7 * MAP_ART_SCALE;    // art px — smaller, the name is left out
const LBL_OTHER     = 0.02;        // share of a name's footprint allowed off its realm's land …
const LBL_SEA       = 0.06;        // … and over the sea
const LBL_SEA_SMALL = 0.65;        // a small coastal realm's second pass: over the sea beside it, but
                                   // with at least a third on its land, or it reads as no one's

function _lblFont(fs) { return '700 ' + fs + 'px ' + MAP_COUNTRY_LABEL_FONT; }

let _lblMctx = null;
const _lblAdv = new Map();
/** The advance of each character of `text` at 1 px (measured at 100). */
function _lblAdvances(text) {
  const key = (_lblFontReady ? 1 : 0) + '|' + text;
  let a = _lblAdv.get(key);
  if (a) return a;
  if (!_lblMctx) _lblMctx = document.createElement('canvas').getContext('2d');
  _lblMctx.font = _lblFont(100);
  a = [];
  for (let i = 0; i < text.length; i++) a.push(_lblMctx.measureText(text[i]).width / 100);
  _lblAdv.set(key, a);
  return a;
}

/** A line at size fs and letter spacing k (: size), as _lblDrawLineArc draws it:
 *  { text, advances, width, k }. */
function _lblLine(text, fs, k = LBL_K) {
  const advances = _lblAdvances(text).map(w => w * fs);
  let width = Math.max(0, text.length - 1) * fs * k;
  for (let i = 0; i < advances.length; i++) width += advances[i];
  return { text, advances, width, k };
}

/** The name on one line, and for several words its most even splits into two and three. */
function _lblSplits(name) {
  const words = name.split(/\s+/).filter(Boolean);
  const out = [[name]];
  const w = ws => _lblLine(ws.join(' '), 1).width;
  if (words.length >= 2) {
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const ls = [words.slice(0, i), words.slice(i)], m = Math.max(w(ls[0]), w(ls[1]));
      if (!best || m < best.m) best = { m, ls };
    }
    out.push(best.ls.map(l => l.join(' ')));
  }
  if (words.length >= 3) {
    let best = null;
    for (let i = 1; i < words.length - 1; i++) {
      for (let j = i + 1; j < words.length; j++) {
        const ls = [words.slice(0, i), words.slice(i, j), words.slice(j)], m = Math.max(w(ls[0]), w(ls[1]), w(ls[2]));
        if (!best || m < best.m) best = { m, ls };
      }
    }
    out.push(best.ls.map(l => l.join(' ')));
  }
  return out;
}

/** One line of glyphs along v = arcA·u², each turned to the local tangent. */
function _lblDrawLineArc(ctx, line, fs, arcA, yOff, stroke) {
  const ls = fs * line.k;
  // Centre the arc vertically: split the end-to-middle sagitta evenly.
  const sag = arcA * (line.width / 2) * (line.width / 2);
  let u = -line.width / 2;
  for (let i = 0; i < line.text.length; i++) {
    const w = line.advances[i];
    const cu = u + w / 2;
    const v = arcA * cu * cu - sag * 0.5 + yOff;
    ctx.save();
    ctx.translate(cu, v);
    ctx.rotate(Math.atan(2 * arcA * cu));
    if (stroke) ctx.strokeText(line.text[i], 0, 0);
    else        ctx.fillText(line.text[i], 0, 0);
    ctx.restore();
    u += w + ls;
  }
}

// ── The land a name may use ──────────────────────────────────────────────────

/** Per art px, 1 + the index in `owners` of the realm whose name may stand there (0: none) — the
 *  owner's explored regions, and an impassable range bordered by that owner alone beside one of
 *  them (the territory layer fills it as theirs). */
function* _lblLandSteps(g) {
  const owners = [], oIdx = new Map();
  const kOwn = new Int32Array(g.ids.length);
  G.regions.forEach(r => {
    const k = g.index[r.id];
    if (!k || !r.owner || !_fogExplored(r.id)) return;
    if (!oIdx.has(r.owner)) oIdx.set(r.owner, owners.push(r.owner));
    kOwn[k] = oIdx.get(r.owner);
  });
  const ranges = II.mapRegions.rangeOwners() || [];
  const cOwn = new Int32Array(ranges.length);
  for (let c = 0; c < ranges.length; c++) {
    const o = oIdx.get(ranges[c]);
    if (o && g.compRegions[c].some(k => kOwn[k] === o)) cOwn[c] = o;
  }
  // (the same realms on the same land as the last layout's: that layout stands — the ownership's counter moves for more
  // than a change of hands)
  const what = owners.map(o => o + ':' + fac(o).name).join() + '|' + kOwn.join() + '|' + cOwn.join(), same = what + '|' + (_lblFontReady ? 1 : 0);
  if (same === _lblSame && _lblLayout) return null;
  const baked = _lblBakedFor(g, what);
  if (baked) { _lblDue = { g, owners, kOwn, cOwn, key: _lblKeyNow() }; return { same, baked }; }
  const some = yield* _lblSomeSteps(g, owners, kOwn, cOwn);   // (a few realms' land changed: theirs alone)
  if (some) return { owners: some.owners, lab: some.lab, same, pieces: some };
  return { owners, lab: yield* _lblFillSteps(g, kOwn, cOwn), same, kOwn, cOwn };
}
function* _lblFillSteps(g, kOwn, cOwn) {
  _lblHas = null; _lblDue = null;
  const N = LBL_W * LBL_H, lab = _lblGrids().lab, ROWS = 96 * LBL_W;
  const fill = (a, b) => { for (let i = a; i < b; i++) {
    const k = g.map[i];
    lab[i] = k ? kOwn[k] : g.cls[i] === 2 && g.comp[i] >= 0 ? cOwn[g.comp[i]] : 0;
  } };
  for (let i = 0; i < N; i += ROWS) { yield; fill(i, Math.min(N, i + ROWS)); }
  return lab;
}

// ── Laid out ahead ───────────────────────────────────────────────────────────
// The worlds a campaign opens on — each start date's, whole (the title, the faction screen) and as each people first sees
// it — are laid out ahead (js/data-map-names.js, scripts/map-bake/bake-names.js): where each name stands, its letters
// measured here. Found by what a layout goes by: whose land is seen, and what they are called. Without the file, or where
// its key isn't the game's, a layout is made as ever (2 s of a desktop's, 8 and more on a phone).
const _lblHash = s => { let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
let _lblBakedOk = null, _lblMade = null;              // (_lblMade: the file's names measured, for the face they were in)
function _lblCode(g) {
  let h = 0;
  for (let i = 0; i < g.map.length; i += 7) h = (Math.imul(h, 31) + g.map[i]) | 0;
  return _lblHash([h, II.mapRegions.code(), LBL_K, LBL_LINE_GAP, LBL_FS_MAX, LBL_FS_MIN, LBL_OTHER, LBL_SEA, LBL_SEA_SMALL, LBL_AIR, LBL_AIR_LEAST, LBL_END, LBL_SPREAD, LBL_TILTS.join(),
    _lblSplits, _lblPieceSteps, _lblFoot, _lblCount, _lblDepth, _lblRidge, _lblStretch, _lblOnSpine, _lblFitSteps, _lblBesideSteps, _lblRect].join('\n').replace(/\r/g, ''));
}
function _lblBakedFor(g, what) {
  const B = window.MAP_NAMES_BAKED, w = B && B.worlds[_lblHash(what)];
  if (!w) return null;
  if (_lblBakedOk === null) {
    _lblBakedOk = B.key === _lblCode(g);
    if (!_lblBakedOk) console.info('map-labels: the names laid out ahead are another map\'s or code\'s (scripts/map-bake/bake-names.js); laid out here');
  }
  if (!_lblBakedOk) return null;
  if (!_lblMade || _lblMade.font !== _lblFontReady) _lblMade = { font: _lblFontReady, list: [] };
  const name = i => {
    if (i < 0) return null;
    if (!_lblMade.list[i]) { const [owner, x, y, angle, fs, k, arcA, small, ...lines] = B.names[i], e = _lblMade.list[i] = _lblEntry(owner, lines, fs, x, y, angle, k); e.arcA = arcA; if (small) e.small = true; }
    return _lblMade.list[i];
  };
  return { list: w.list.map(name), fits: w.fits.map(([k, i]) => [k + '|' + (_lblFontReady ? 1 : 0), name(i)]) };
}

// The layout's grids, kept from one layout to the next (each a full grid: ~60 MB made anew each time had been half the
// layout's cost, and the collector's after); read only while a layout is made.
let _lblG = null;
function _lblGrids() {
  const N = LBL_W * LBL_H;
  if (!_lblG) _lblG = { lab: new Uint16Array(N), piece: new Int32Array(N), stack: new Int32Array(N) };
  return _lblG;
}

/** That land in 4-connected pieces: each px's piece (-1: none) and each piece's tally — its id,
 *  its realm, px count, moments and box. */
function* _lblPieceSteps(lab) {
  const W = LBL_W, N = W * LBL_H;
  const { piece, stack } = _lblGrids(), st = [];
  piece.fill(-1);
  let work = 0;
  for (let s = 0; s < N; s++) {
    if ((++work & 0x3ffff) === 0) yield;
    const o = lab[s];
    if (!o || piece[s] >= 0) continue;
    const p = st.length;
    const t = { id: p, o, n: 0, sx: 0, sy: 0, sxx: 0, syy: 0, sxy: 0, x0: W, y0: LBL_H, x1: 0, y1: 0 };
    st.push(t);
    let sp = 0;
    stack[sp++] = s;
    piece[s] = p;
    while (sp) {
      if (((work += 4) & 0x3fffc) === 0) yield;
      const i = stack[--sp], x = i % W, y = (i - x) / W;
      t.n++; t.sx += x; t.sy += y; t.sxx += x * x; t.syy += y * y; t.sxy += x * y;
      if (x < t.x0) t.x0 = x; if (x > t.x1) t.x1 = x; if (y < t.y0) t.y0 = y; if (y > t.y1) t.y1 = y;
      if (x > 0 && lab[i - 1] === o && piece[i - 1] < 0) { piece[i - 1] = p; stack[sp++] = i - 1; }
      if (x < W - 1 && lab[i + 1] === o && piece[i + 1] < 0) { piece[i + 1] = p; stack[sp++] = i + 1; }
      if (i >= W && lab[i - W] === o && piece[i - W] < 0) { piece[i - W] = p; stack[sp++] = i - W; }
      if (i < N - W && lab[i + W] === o && piece[i + W] < 0) { piece[i + W] = p; stack[sp++] = i + W; }
    }
  }
  return { piece, st };
}

// The last layout's grids and what they were made of: a capture changes the land of two or three realms, and the whole map had
// been given its owners and searched for pieces anew each time (most of a layout's cost, every other turn; 2026-12-25).
// { g, owners, of (owner → its number), kOwn, cOwn, st (piece id → its tally, with `at`, its first px), next }; null: made whole.
let _lblHas = null;
/** Kept, a layout made whole. */
function _lblKeepGrids(g, land, pieces) {
  const st = new Map(), piece = pieces.piece;
  for (const t of pieces.st) {
    let i = t.y0 * LBL_W + t.x0;
    while (piece[i] !== t.id) i++;                       // (its first px, by rows: what it is ordered by)
    t.at = i;
    st.set(t.id, t);
  }
  _lblHas = { g, owners: land.owners, of: new Map(land.owners.map((o, i) => [o, i + 1])), kOwn: land.kOwn, cOwn: land.cOwn, st, next: pieces.st.length };
}
/** The grids brought to the land of `owners` (kOwn, cOwn: their numbers a region, a range): the px of what changed hands or
 *  came into sight, and the pieces of the realms it touches. → { owners, lab, piece, st }, as _lblPieceSteps gives them (each
 *  realm keeps its number: `owners` only grows), or undefined: to be made whole. */
function* _lblSomeSteps(g, owners, kNow, cNow) {
  const H = _lblHas, W = LBL_W;
  if (!H || H.g !== g || !g.box) return undefined;
  const num = [0].concat(owners.map(o => { if (!H.of.has(o)) H.of.set(o, H.owners.push(o)); return H.of.get(o); }));
  const kOwn = kNow.map(o => num[o]), cOwn = cNow.map(o => num[o]);
  while (II.mapRegions.ahead()) yield;                 // (the ranges' boxes, made at the first change of hands: a little at a time)
  const { lab, piece, stack } = _lblGrids(), cBox = II.mapRegions.rangeBoxes(), redo = new Map(), boxes = [];
  const touch = (o, b) => {
    if (!o) return;
    const q = redo.get(o);
    if (!q) redo.set(o, b.slice());
    else { q[0] = Math.min(q[0], b[0]); q[1] = Math.min(q[1], b[1]); q[2] = Math.max(q[2], b[2]); q[3] = Math.max(q[3], b[3]); }
  };
  for (let k = 1; k < kOwn.length; k++) if (kOwn[k] !== H.kOwn[k]) { const b = g.box[k]; boxes.push([b, g.map, k, kOwn[k]]); touch(H.kOwn[k], b); touch(kOwn[k], b); }
  for (let c = 0; c < cOwn.length; c++) if (cOwn[c] !== H.cOwn[c]) { const b = cBox[c]; boxes.push([b, g.comp, c, cOwn[c]]); touch(H.cOwn[c], b); touch(cOwn[c], b); }
  for (const t of H.st.values()) if (redo.has(t.o)) touch(t.o, [t.x0, t.y0, t.x1, t.y1]);
  let area = 0;
  redo.forEach(b => { area += Math.max(0, b[2] - b[0] + 1) * Math.max(0, b[3] - b[1] + 1); });
  if (area > W * LBL_H) return undefined;                 // (no less work than the whole)
  _lblHas = null;                                         // (till they are whole again: a layout begun later may end this one)
  let work = 0;
  const over = px => { work += px; if (work < 0x20000) return false; work = 0; return true; };
  for (const t of [...H.st.values()]) {
    if (!redo.has(t.o)) continue;
    H.st.delete(t.id);
    for (let y = t.y0; y <= t.y1; y++) {
      for (let i = y * W + t.x0, e = y * W + t.x1; i <= e; i++) if (piece[i] === t.id) piece[i] = -1;
      if (over(t.x1 - t.x0 + 1)) yield;
    }
  }
  for (const [b, map, k, o] of boxes) {
    for (let y = b[1]; y <= b[3]; y++) {
      for (let i = y * W + b[0], e = y * W + b[2]; i <= e; i++) if (map[i] === k) lab[i] = o;
      if (over(b[2] - b[0] + 1)) yield;
    }
  }
  for (const [o, b] of redo) {
    for (let y0 = b[1]; y0 <= b[3]; y0++) {
      if (over(b[2] - b[0] + 1)) yield;
      for (let s = y0 * W + b[0], e = y0 * W + b[2]; s <= e; s++) {
        if (lab[s] !== o || piece[s] >= 0) continue;
        const p = H.next++, t = { id: p, o, n: 0, sx: 0, sy: 0, sxx: 0, syy: 0, sxy: 0, x0: W, y0: LBL_H, x1: 0, y1: 0, at: s };
        H.st.set(p, t);
        let sp = 0;
        stack[sp++] = s;
        piece[s] = p;
        while (sp) {
          if (over(4)) yield;
          const i = stack[--sp], x = i % W, y = (i - x) / W;
          t.n++; t.sx += x; t.sy += y; t.sxx += x * x; t.syy += y * y; t.sxy += x * y;
          if (x < t.x0) t.x0 = x; if (x > t.x1) t.x1 = x; if (y < t.y0) t.y0 = y; if (y > t.y1) t.y1 = y;
          if (x > 0 && lab[i - 1] === o && piece[i - 1] < 0) { piece[i - 1] = p; stack[sp++] = i - 1; }
          if (x < W - 1 && lab[i + 1] === o && piece[i + 1] < 0) { piece[i + 1] = p; stack[sp++] = i + 1; }
          if (y > 0 && lab[i - W] === o && piece[i - W] < 0) { piece[i - W] = p; stack[sp++] = i - W; }
          if (y < LBL_H - 1 && lab[i + W] === o && piece[i + W] < 0) { piece[i + W] = p; stack[sp++] = i + W; }
        }
      }
    }
  }
  _lblHas = Object.assign(H, { kOwn, cOwn });
  return { owners: H.owners, lab, piece, st: [...H.st.values()].sort((a, b) => a.at - b.at) };
}

// A layout read from the file (_lblBakedFor) has no grids, and the first change after it made them all: 0.3 s of a slow processor's
// in the first End Turn (2026-12-25). Made in a quiet moment instead. → their steps, or null: none due.
let _lblDue = null;
function _lblGridsSoon() {
  const D = _lblDue;
  if (!D || D.key !== _lblKeyNow() || _lblLayoutKey !== D.key) return null;
  const run = _lblRun;
  return (function* () {
    const it = _lblFillSteps(D.g, D.kOwn, D.cOwn);
    let r;
    while (!(r = it.next()).done) { yield; if (run !== _lblRun) return; }     // (a layout begun: it has the grids now)
    const pc = _lblPieceSteps(r.value);
    while (!(r = pc.next()).done) { yield; if (run !== _lblRun) return; }
    _lblKeepGrids(D.g, D, r.value);
  })();
}

// ── The fit ──────────────────────────────────────────────────────────────────

/** Calls fn(x, y) at points over a name's letters, their outline included, in art px. `pad`
 *  widens the footprint by that many fifths of the size all round. */
function _lblFoot(e, fn, pad) {
  const c = Math.cos(e.angle), s = Math.sin(e.angle), L = e.lines.length;
  const step = Math.max(1, e.fs * 0.3), row = e.fs * 0.2, r = 2 + (pad || 0), more = (pad || 0) * row;
  for (let l = 0; l < L; l++) {
    const ln = e.lines[l], v0 = e.y0 + l * e.lineGap, half = ln.width / 2;
    const a = L === 1 ? e.arcA : 0, sag = a * half * half;
    for (let u = -half - more; u <= half + more + 0.01; u += step) {
      const va = a * u * u - sag * 0.5 + v0;
      for (let k = -r; k <= r; k++) {
        const v = va + k * row;
        fn(e.x + c * u - s * v, e.y + s * u + c * v);
      }
    }
  }
}

/** How a name's footprint lies: { n, own (on its realm's land), sea, other }. */
function _lblCount(e, own, lab, cls, pad) {
  let n = 0, mine = 0, sea = 0, other = 0;
  _lblFoot(e, (x, y) => {
    n++;
    const X = Math.floor(x), Y = Math.floor(y);
    if (X < 0 || Y < 0 || X >= LBL_W || Y >= LBL_H) { other++; return; }
    const i = Y * LBL_W + X;
    if (lab[i] === own) mine++;
    else if (cls[i] === 0) sea++;
    else other++;
  }, pad);
  return { n, own: mine, sea, other };
}

const _lblName = owner => String(fac(owner).name || owner).toUpperCase();

/** A name laid out: its lines at size fs and letter spacing k, at (x, y) art px, turned by angle. */
function _lblEntry(owner, lines, fs, x, y, angle, k) {
  const measured = lines.map(t => _lblLine(t, fs, k));
  const lineGap = fs * LBL_LINE_GAP;
  let textW = 0;
  measured.forEach(ln => { textW = Math.max(textW, ln.width); });
  return {
    owner, x, y, angle, fs, lines: measured, lineGap, arcA: 0,
    y0: -((measured.length - 1) * lineGap) / 2,
    textW, textH: fs * (1 + (measured.length - 1) * LBL_LINE_GAP),
  };
}

// EU4's way: a name runs along the spine of its land — the line of px deepest inside it — at the
// tilt and over the stretch where the land is deep enough for the letters and the air round them,
// bent with the spine; a large realm's name, at the largest size, spaced out along it.
const LBL_TILTS = [0, -7.5, 7.5, -15, 15, -22.5, 22.5, -30, 30, -37.5, 37.5, -45, 45].map(d => d * Math.PI / 180);
const LBL_AIR    = 0.35;   // clear land above and below the letters, × the size …
const LBL_AIR_LEAST = 0.12;   // … or this, for a realm with no room for more
const LBL_END    = 0.6;    // … and before the first and after the last
const LBL_SPREAD = 1.7;    // a name at the largest size spaced out to this × its length, at most

/** How deep inside its piece each px of the piece's box lies (chamfer 3-4, art px; 0 off it), and
 *  the px deep enough to carry the middle of any name, every q-th px each way: [x, y, depth]. */
function _lblDepth(t, piece, q) {
  const x0 = t.x0 - 1, y0 = t.y0 - 1, w = t.x1 - t.x0 + 3, h = t.y1 - t.y0 + 3;
  const d = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    const row = (y0 + y) * LBL_W + x0;
    for (let x = 1; x < w - 1; x++) if (piece[row + x] === t.id) d[y * w + x] = 1e9;
  }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (d[i]) d[i] = Math.min(d[i], d[i - 1] + 3, d[i - w] + 3, d[i - w - 1] + 4, d[i - w + 1] + 4);
  }
  let max = 0;
  const deep = [], least = LBL_FS_MIN * (0.5 + LBL_AIR_LEAST) * 3;
  for (let y = h - 2; y >= 1; y--) for (let x = w - 2; x >= 1; x--) {
    const i = y * w + x;
    if (!d[i]) continue;
    d[i] = Math.min(d[i], d[i + 1] + 3, d[i + w] + 3, d[i + w + 1] + 4, d[i + w - 1] + 4);
    if (d[i] > max) max = d[i];
    if (d[i] >= least && (x0 + x) % q === 0 && (y0 + y) % q === 0) deep.push(x0 + x + 0.5, y0 + y + 0.5, d[i] / 3);
  }
  return { max: max / 3, deep };
}

/** The land at a tilt, cut across: along u (the tilt's direction, 1-px bins from uMin) each bin's
 *  crossings of the deep land — runs of 1-px rows across it (a one-row gap is the rotation's
 *  aliasing, not a gap) — each with its depth (its deepest px) and its middle (v, weighted by
 *  depth⁴: the deepest part leads, a plateau of near-equal depths doesn't make it hop). A bin that
 *  crosses two arms of a realm (a C, a realm wrapped round a range) has two runs. Flat: bin b's
 *  runs are first[b] … first[b + 1] − 1 in lo / hi / depth / v. Bins and rows are q px. */
function _lblRidge(deep, theta, q) {
  const c = Math.cos(theta), s = Math.sin(theta);
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (let i = 0; i < deep.length; i += 3) {
    const u = deep[i] * c + deep[i + 1] * s, v = -deep[i] * s + deep[i + 1] * c;
    if (u < uMin) uMin = u; if (u > uMax) uMax = u;
    if (v < vMin) vMin = v; if (v > vMax) vMax = v;
  }
  const n = Math.max(1, Math.ceil((uMax - uMin) / q) + 1), m = Math.max(1, Math.ceil((vMax - vMin) / q) + 1);
  const cell = new Float32Array(n * m);
  for (let i = 0; i < deep.length; i += 3) {
    const X = deep[i], Y = deep[i + 1], dd = deep[i + 2];
    const k = Math.floor((X * c + Y * s - uMin) / q) * m + Math.floor((-X * s + Y * c - vMin) / q);
    if (dd > cell[k]) cell[k] = dd;
  }
  const first = new Int32Array(n + 1), lo = [], hi = [], depth = [], v = [];
  let mw = 0, ms = 0;
  for (let b = 0; b < n; b++) {
    first[b] = lo.length;
    let open = false, gap = 0, vw = 0, w = 0, deepest = 0;
    for (let row = 0; row <= m; row++) {
      const d = row < m ? cell[b * m + row] : 0;
      if (d) {
        if (open && gap > 1) { v.push(vw / w); open = false; }
        if (!open) { lo.push(row); hi.push(row); depth.push(0); vw = 0; w = 0; open = true; }
        const k = lo.length - 1, dw = d * d * d * d;
        hi[k] = row; vw += dw * (vMin + (row + 0.5) * q); w += dw;
        if (d > depth[k]) depth[k] = d;
        if (d > deepest) deepest = d;
        gap = 0;
      } else gap++;
    }
    if (open) v.push(vw / w);
    mw += deepest * deepest; ms += deepest * deepest * b;
  }
  first[n] = lo.length;
  const R = lo.length;
  return {
    theta, c, s, q, uMin, n, first, lo: Int32Array.from(lo), hi: Int32Array.from(hi),
    depth: Float32Array.from(depth), v: Float32Array.from(v), L: new Int32Array(R), P: new Int32Array(R),
    mid: mw ? ms / mw : n / 2,
  };
}

/** The stretch of `len` bins the name can lie along: a chain of runs, one a bin, each at least
 *  `need` deep and touching the last across — one arm of the realm, never a jump between two —
 *  the one nearest the middle of the land. → { a (its first bin), len, v, depth (per bin) } or null. */
function _lblStretch(r, need, len) {
  len = Math.ceil(len / r.q);
  if (len > r.n) return null;
  const { first, lo, hi, depth, L, P } = r;
  let best = -1, bestB = -1, bestD = Infinity;
  for (let b = 0; b < r.n; b++) {
    const p0 = b ? first[b - 1] : 0, p1 = first[b];
    for (let j = first[b]; j < first[b + 1]; j++) {
      if (depth[j] < need) { L[j] = 0; continue; }
      let l = 1, par = -1;
      for (let i = p0; i < p1; i++) {
        if (L[i] && lo[i] <= hi[j] + 1 && lo[j] <= hi[i] + 1 && L[i] + 1 > l) { l = L[i] + 1; par = i; }
      }
      L[j] = l; P[j] = par;
      if (l >= len) {
        const dd = Math.abs(b - len + 1 + len / 2 - r.mid);
        if (dd < bestD) { bestD = dd; best = j; bestB = b; }
      }
    }
  }
  if (best < 0) return null;
  const v = new Float32Array(len), dep = new Float32Array(len);
  for (let k = len - 1, j = best; k >= 0; k--, j = P[j]) { v[k] = r.v[j]; dep[k] = depth[j]; }
  return { a: bestB - len + 1, len, v, depth: dep };
}

/** A name along a stretch, in the shapes to try in turn: bent with the spine (a least-squares
 *  quadratic through the stretch's middles, weighted by depth²; its bend held gentle), along its
 *  straight line, and level at the tilt through its middle — the first whose letters stay on the
 *  land is the one (the caller's test). The tangent at the middle is the name's angle, 45° at most;
 *  a name of several lines is straight. */
function _lblOnSpine(owner, r, st, lines, fs, k) {
  const q = r.q, uc = r.uMin + (st.a + st.len / 2) * q;
  let S4 = 0, S3 = 0, S2 = 0, S1 = 0, S0 = 0, T2 = 0, T1 = 0, T0 = 0;
  for (let i = 0; i < st.len; i++) {
    const w = st.depth[i] * st.depth[i];
    const t = r.uMin + (st.a + i + 0.5) * q - uc, v = st.v[i], t2 = t * t;
    S4 += w * t2 * t2; S3 += w * t2 * t; S2 += w * t2; S1 += w * t; S0 += w;
    T2 += w * t2 * v;  T1 += w * t * v;  T0 += w * v;
  }
  if (!S0) return [];
  const shapes = [];
  // Bent: solve [S4 S3 S2; S3 S2 S1; S2 S1 S0] · [A B C] = [T2 T1 T0] (Cramer).
  const det = S4 * (S2 * S0 - S1 * S1) - S3 * (S3 * S0 - S1 * S2) + S2 * (S3 * S1 - S2 * S2);
  if (lines.length === 1 && Math.abs(det) > 1e-9) {
    shapes.push([
      (T2 * (S2 * S0 - S1 * S1) - S3 * (T1 * S0 - T0 * S1) + S2 * (T1 * S1 - T0 * S2)) / det,
      (S4 * (T1 * S0 - T0 * S1) - T2 * (S3 * S0 - S1 * S2) + S2 * (S3 * T0 - T1 * S2)) / det,
      (S4 * (S2 * T0 - S1 * T1) - S3 * (S3 * T0 - T1 * S2) + T2 * (S3 * S1 - S2 * S2)) / det,
    ]);
  }
  // Straight along it, then level at the tilt.
  const dl = S0 * S2 - S1 * S1;
  if (Math.abs(dl) > 1e-9) { const B = (S0 * T1 - S1 * T0) / dl; shapes.push([0, B, (T0 - B * S1) / S0]); }
  shapes.push([0, 0, T0 / S0]);
  return shapes.map(([A, B, C]) => {
    let phi = r.theta + Math.atan(B);
    if (Math.abs(phi) > Math.PI / 4) phi = Math.sign(phi) * Math.PI / 4;
    const e = _lblEntry(owner, lines, fs, uc * r.c - C * r.s, uc * r.s + C * r.c, phi, k);
    if (A) {
      const half = e.textW / 2, maxSag = Math.min(fs * 0.6, half * 0.2);
      let arc = A / Math.pow(1 + B * B, 1.5);
      if (Math.abs(arc * half * half) > maxSag) arc = Math.sign(arc) * maxSag / (half * half);
      // The glyphs sit on the curve: the drawing centres the bend on its middle (−sag / 2).
      const sag = arc * half * half;
      e.arcA = arc;
      e.x -= Math.sin(phi) * sag / 2;
      e.y += Math.cos(phi) * sag / 2;
    }
    return e;
  });
}

/** A realm's name on the spine of its piece `t`, or null when no stretch of it is deep enough.
 *  One measure for every realm: how large the name could stand there — the largest size for which
 *  some stretch of the spine is deep enough for its letters and their air — at each tilt, on one,
 *  two or three lines; the largest wins, less for leaning (more so in a round realm, where the
 *  diagonal is long but isn't the realm's shape) and for each line past one. That size is the
 *  placement's; the name is drawn at most LBL_FS_MAX, and a name held back by it spreads its
 *  letters along the stretch it won (P A R T H I A), up to LBL_SPREAD × its length. A realm with
 *  no room for the air round the letters tries again with less (LBL_AIR_LEAST). */
function* _lblFitSteps(owner, t, land, cls, piece) {
  const q = t.n > 6000 * MAP_ART_SCALE * MAP_ART_SCALE ? 2 : 1, dep = _lblDepth(t, piece, q);
  if (!dep.deep.length) return null;
  const splits = _lblSplits(_lblName(owner)).map(lines => ({
    lines,
    wide: Math.max.apply(null, lines.map(l => _lblLine(l, 1).width)),
    tall: 1 + (lines.length - 1) * LBL_LINE_GAP,
  }));
  const ok = e => {
    const k = _lblCount(e, t.o, land.lab, cls);
    return k.other <= k.n * LBL_OTHER && k.sea <= k.n * LBL_SEA;
  };
  const mx = t.sx / t.n, my = t.sy / t.n;
  const cxx = t.sxx / t.n - mx * mx, cyy = t.syy / t.n - my * my, cxy = t.sxy / t.n - mx * my;
  const spread = Math.hypot(cxx - cyy, 2 * cxy), minor = (cxx + cyy - spread) / 2;
  const elong = minor > 1e-9 ? Math.sqrt((cxx + cyy + spread) / 2 / minor) : 9;
  const lean = 0.12 + 0.3 * Math.max(0, Math.min(1, (2.2 - elong) / 1.2));
  const score = (fs, theta, nLines) => fs * (1 - lean * Math.abs(theta) / (Math.PI / 4)) * (nLines === 1 ? 1 : nLines === 2 ? 0.88 : 0.78);
  const ridges = [], ridge = i => ridges[i] || (ridges[i] = _lblRidge(dep.deep, LBL_TILTS[i], q));

  for (const air of [LBL_AIR, LBL_AIR_LEAST]) {
    const need = (sp, fs) => fs * (sp.tall / 2 + air), len = (sp, fs) => fs * (sp.wide + 2 * LBL_END);
    let best = null;
    for (let ti = 0; ti < LBL_TILTS.length; ti++) {
      yield;
      for (const sp of splits) {
        // The largest size with a deep enough stretch (the room only shrinks as the size grows).
        let lo = LBL_FS_MIN, hi = dep.max / (sp.tall / 2 + air);
        if (hi < lo || (best && score(hi, LBL_TILTS[ti], sp.lines.length) <= best.score)) continue;
        const r = ridge(ti);
        if (!_lblStretch(r, need(sp, lo), len(sp, lo))) continue;
        for (let i = 0; i < 9; i++) {
          const mid = (lo + hi) / 2;
          if (_lblStretch(r, need(sp, mid), len(sp, mid))) lo = mid; else hi = mid;
        }
        for (let fs = lo; fs >= LBL_FS_MIN; fs *= 0.92) {
          const sc = score(fs, r.theta, sp.lines.length);
          if (best && sc <= best.score) break;
          const st = _lblStretch(r, need(sp, fs), len(sp, fs));
          if (!st) continue;
          const e = _lblOnSpine(owner, r, st, sp.lines, Math.min(fs, LBL_FS_MAX), LBL_K).find(ok);
          if (!e) continue;
          best = { e, score: sc, fs, r, st, sp };
          break;
        }
      }
    }
    if (!best) continue;
    // Held back by the largest size: the letters spread along the stretch the name won.
    const e = best.e, n = e.lines[0].text.length;
    if (best.fs > LBL_FS_MAX && e.lines.length === 1 && n > 1) {
      const room = best.st.len * q * 0.85 - 2 * LBL_END * e.fs, target = Math.min(room, e.textW * LBL_SPREAD);
      if (target > e.textW * 1.04) {
        const k = LBL_K + (target - e.textW) / ((n - 1) * e.fs);
        const wide = _lblOnSpine(owner, best.r, best.st, best.sp.lines, e.fs, k).find(ok);
        if (wide) return wide;
      }
    }
    return e;
  }
  return null;
}

/** The second pass: a small coastal realm (a polis on its headland) whose name fits nowhere on its
 *  land stands over the sea beside it — level or leaning a little, at a small size, on a grid round
 *  its land, as much on its land as it can be, clear of the names placed (`avoid`). */
function* _lblBesideSteps(owner, t, land, cls, avoid) {
  const lab = land.lab, own = t.o, mx = t.sx / t.n, my = t.sy / t.n;
  const splits = _lblSplits(_lblName(owner));
  for (let fs = LBL_FS_MIN * 1.3; fs >= LBL_FS_MIN; fs *= 0.9) {
    let best = null;
    for (const angle of [0, -0.3, 0.3]) {
      for (const lines of splits) {
        yield;
        const tw = _lblLine(lines[0], fs).width, th = fs * 3.6, step = Math.max(2, fs * 0.6);
        for (let y = t.y0 - th; y <= t.y1 + th; y += step) {
          for (let x = t.x0 - tw; x <= t.x1 + tw; x += step) {
            const e = _lblEntry(owner, lines, fs, x, y, angle, LBL_K);
            const k = _lblCount(e, own, lab, cls);
            if (k.other > k.n * LBL_OTHER || k.sea > k.n * LBL_SEA_SMALL) continue;
            const r = _lblRect(e);
            if (avoid.some(q => _lblOverlap(r, q))) continue;
            const score = k.own / k.n - Math.hypot(x - mx, y - my) / Math.max(1, tw) * 0.15
                        - (lines.length - 1) * 0.08 - (angle ? 0.02 : 0);
            if (!best || score > best.score) best = { e, score };
          }
        }
      }
    }
    if (best) { best.e.small = true; return best.e; }
  }
  return null;
}

// Two names' boxes (the rotated rect round the letters, the bend included) overlap — SAT.
function _lblRect(e) {
  const sag = Math.abs(e.arcA) * (e.textW / 2) * (e.textW / 2);
  const pad = e.fs * 0.22 + sag * 0.5, hw = e.textW / 2 + pad, hh = e.textH / 2 + pad;
  const ux = Math.cos(e.angle), uy = Math.sin(e.angle), vx = -uy, vy = ux;
  return [
    [e.x - ux * hw - vx * hh, e.y - uy * hw - vy * hh],
    [e.x + ux * hw - vx * hh, e.y + uy * hw - vy * hh],
    [e.x + ux * hw + vx * hh, e.y + uy * hw + vy * hh],
    [e.x - ux * hw + vx * hh, e.y - uy * hw + vy * hh],
  ];
}
function _lblOverlap(a, b) {
  const span = (cs, ax, ay) => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 4; i++) { const d = cs[i][0] * ax + cs[i][1] * ay; if (d < lo) lo = d; if (d > hi) hi = d; }
    return [lo, hi];
  };
  for (const c of [a, b]) {
    for (let i = 0; i < 2; i++) {
      const ax = -(c[i + 1][1] - c[i][1]), ay = c[i + 1][0] - c[i][0];
      const pa = span(a, ax, ay), pb = span(b, ax, ay);
      if (pa[1] <= pb[0] || pb[1] <= pa[0]) return false;
    }
  }
  return true;
}

// ── The layout ───────────────────────────────────────────────────────────────

let _lblLayout = null, _lblLayoutKey = '', _lblRev = 0, _lblPx = new Int32Array(0), _lblPxRev = 0, _lblPxOf = null;
let _lblFits = new Map();   // each realm's fit by the shape of its land (_lblEntries); null: none fits

function _lblKeyNow() {
  const v = typeof _mapStateVersion !== 'undefined' ? _mapStateVersion : 0;
  const f = window._fogEnabled && window._fogVisCache ? window._fogVisCache.size : -1;
  return v + '|' + f + '|' + (_lblFontReady ? 1 : 0) + '|' + II.utils.playerKey();
}

/** Every name laid out ([] until the art grid is built). */
function _lblEntries() {
  const key = _lblKeyNow();
  if (_lblLayout && _lblLayoutKey === key) return _lblLayout;
  const it = _lblSteps(key);
  while (!it.next().done) { /* in one go */ }
  return _lblLayout || [];
}
/** The same for the 3D map (map3d-names.js): the layout as it stands while a new one is made in its queue, a few ms a
 *  frame (it had been 60–310 ms of the frame after an end of turn; docs/features/any-pc.md part 3) — queue(steps) takes it.
 *  In one go where there is nothing to show meanwhile: the first, and another campaign's. */
let _lblWant = '', _lblOf = null;
function _lblEntriesSoon(queue) {
  const key = _lblKeyNow();
  if (_lblLayout && _lblLayoutKey === key) return _lblLayout;
  if (!_lblLayout || _lblOf !== G.regions) return _lblEntries();
  if (_lblWant !== key) { _lblWant = key; queue(_lblSteps(key)); }
  return _lblLayout;
}
// The 2D map's queue for it: a few ms a frame once the map rests, then the map is drawn again with the new names (a capture's
// layout, 0.15 s on a PC and several times that on a phone, was made in the frame after it, for the zoom's small picture).
// At once on the front door, whose map is held still.
const _LBL_MS = 3;
function _lblEntries2d() {
  if (_mapHeld || document.body.classList.contains('at-title-screen')) return _lblEntries();
  return _lblEntriesSoon(it => {
    const step = () => {
      if (II.map.cameraMoving()) { setTimeout(step, 200); return; }
      const end = performance.now() + _LBL_MS;
      let r;
      do r = it.next(); while (!r.done && performance.now() < end);
      if (!r.done) requestAnimationFrame(step);
      else if (_lblLayoutKey === _lblKeyNow()) drawMap();
    };
    requestAnimationFrame(step);
  });
}
let _lblRun = 0, _lblSame = '';
/** The layout in steps; its grids are shared (_lblGrids), so one begun later ends an earlier one. */
function* _lblSteps(key) {
  const g = II.mapRegions && II.mapRegions.grid();
  if (!g) return;
  const run = ++_lblRun, of = G.regions;
  const on = function* (it) { for (;;) { const r = it.next(); if (r.done) return r.value; yield; if (run !== _lblRun) return undefined; } };
  const done = () => { _lblLayoutKey = key; _lblOf = of; _lblWant = ''; };
  const land = yield* on(_lblLandSteps(g));
  if (run !== _lblRun) return;
  if (!land) { done(); return; }
  const put = (list, fits) => { _lblFits = fits; _lblLayout = list; _lblSame = land.same; done(); _lblRev++; };
  if (land.baked) { put(land.baked.list, new Map(land.baked.fits)); return; }
  const pieces = land.pieces || (yield* on(_lblPieceSteps(land.lab)));
  if (run !== _lblRun) return;
  if (!land.pieces) _lblKeepGrids(g, land, pieces);
  const largest = new Map();
  pieces.st.forEach(t => { const b = largest.get(t.o); if (!b || t.n > b.n) largest.set(t.o, t); });
  // Names on their own land can't meet. Then a small coastal realm that fits nowhere on its land
  // stands over the sea beside it, clear of the names placed — the larger realm first.
  // A fit depends only on the shape of its realm's land: it is kept by that shape (its px count and
  // sums) and made again only when the land changed — a reveal or a capture refits one or two
  // realms, not all of them. One standing over the sea is made again if a name now meets it.
  const fits = new Map(), kept = [], rects = [], left = [];
  const fitOf = function* (t, beside) {
    const owner = land.owners[t.o - 1];
    const key = (beside ? 'b|' : 'l|') + owner + '|' + t.n + '|' + t.sx + '|' + t.sy + '|' + (_lblFontReady ? 1 : 0);
    let e = _lblFits.get(key);
    if (e && beside && rects.some(q => _lblOverlap(_lblRect(e), q))) e = undefined;
    if (e === undefined) e = yield* on(beside ? _lblBesideSteps(owner, t, land, g.cls, rects) : _lblFitSteps(owner, t, land, g.cls, pieces.piece));
    fits.set(key, e);
    return e;
  };
  const place = e => {
    kept.push(e);
    rects.push(_lblRect(e));
  };
  for (const t of largest.values()) {
    const e = yield* fitOf(t, false);
    if (run !== _lblRun) return;
    if (e) place(e); else left.push(t);
  }
  for (const t of left.sort((a, b) => b.n - a.n)) {
    const e = yield* fitOf(t, true);
    if (run !== _lblRun) return;
    if (e) place(e);
  }
  put(kept, fits);
}

// ── Drawn ────────────────────────────────────────────────────────────────────

// Engraved (the user's pick of the round 2 mock): cream letters cut into the map, their shadow down
// and to the right, a thin dark edge.
const LBL_CREAM = '#f4ead2', LBL_SHADOW = 'rgba(16,10,4,0.8)', LBL_EDGE = 'rgba(16,10,4,0.45)';

/** A name's letters in its own frame (its centre at 0, 0, unturned): the shadow, the edge, the cream. */
function _lblPaint(ctx, e) {
  ctx.font = _lblFont(e.fs);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';   // spacing is manual
  const arc = e.lines.length === 1 ? e.arcA : 0;
  const letters = stroke => e.lines.forEach((ln, l) => _lblDrawLineArc(ctx, ln, e.fs, arc, e.y0 + l * e.lineGap, stroke));
  ctx.save();
  ctx.translate(e.fs * 0.07, e.fs * 0.09);
  ctx.fillStyle = LBL_SHADOW;
  letters(false);
  ctx.restore();
  ctx.strokeStyle = LBL_EDGE;
  ctx.lineWidth = Math.max(0.4, e.fs * 0.05);
  letters(true);
  ctx.fillStyle = LBL_CREAM;
  letters(false);
}

/** Half the width and height of the upright box round a turned name, its outline included. */
function _lblHalfBox(e) {
  const sag = Math.abs(e.arcA) * (e.textW / 2) * (e.textW / 2);
  const hw = e.textW / 2 + e.fs * 0.5, hh = e.textH / 2 + sag + e.fs * 0.5;
  const c = Math.abs(Math.cos(e.angle)), s = Math.abs(Math.sin(e.angle));
  return [c * hw + s * hh, s * hw + c * hh];
}

/** The art px a name's letters cover — the overlay's mask (map-fx.js). */
function _lblMaskPx(entries, until) {
  // (each name's kept with it, art px from its corner; drawn on the processor: read back from the GPU each took 10 ms of a phone's)
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  for (const e of entries) {
    if (e.px) continue;
    if (until && performance.now() > until) return null;     // (more to do)
    const px = e.px = [];
    const [bw, bh] = _lblHalfBox(e);
    const ox = Math.floor(e.x - bw), oy = Math.floor(e.y - bh);
    const w = Math.ceil(e.x + bw) - ox, h = Math.ceil(e.y + bh) - oy;
    if (w < 1 || h < 1) continue;
    cv.width = w; cv.height = h;
    ctx.setTransform(1, 0, 0, 1, e.x - ox, e.y - oy);
    ctx.rotate(e.angle);
    _lblPaint(ctx, e);
    const d = ctx.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) {
      const Y = oy + y;
      if (Y < 0 || Y >= LBL_H) continue;
      for (let x = 0; x < w; x++) {
        const X = ox + x;
        if (X >= 0 && X < LBL_W && d[(y * w + x) * 4 + 3] > 24) px.push(Y * LBL_W + X);
      }
    }
  }
  return Int32Array.from([].concat(...entries.map(e => e.px)));
}

// Each name's sprite, painted at the device px it shows at by the detail zoom (where names are gone).
let _lblSprites = null, _lblSpritesKey = '';
function _lblSpriteScale() {
  const k = MAP_DETAIL_ZOOM * (window.mapDPR || 1) * imgDrawW / LBL_W;
  return Math.max(2, Math.min(5, Math.ceil(k)));
}
function _lblSpritesFor(entries) {
  const S = _lblSpriteScale(), key = _lblRev + '|' + S;
  if (_lblSprites && _lblSpritesKey === key) return _lblSprites;
  // (a name that stands as it stood keeps its sprite: another start date moves half of them)
  const had = new Map(_lblSprites && _lblSpritesKey.endsWith('|' + S) ? _lblSprites.map(q => [q.of, q]) : []);
  _lblSprites = entries.map(e => had.get(e) || _lblSpriteOf(e, S));
  _lblSpritesKey = key;
  _lblAhead = null;
  return _lblSprites;
}
let _lblAhead = null;                                    // (made ahead, at one scale: { S, by: name → its sprite })
function _lblSpriteOf(e, S) {
  if (_lblAhead && _lblAhead.S === S && _lblAhead.by.has(e)) return _lblAhead.by.get(e);
  const [bw, bh] = _lblHalfBox(e);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(2 * bw * S));
  cv.height = Math.max(1, Math.ceil(2 * bh * S));
  const ctx = cv.getContext('2d');
  ctx.setTransform(S, 0, 0, S, bw * S, bh * S);
  ctx.rotate(e.angle);
  _lblPaint(ctx, e);
  return { of: e, cv, ax: e.x - bw, ay: e.y - bh, aw: 2 * bw, ah: 2 * bh };
}
/** The first picture's names, in steps (map-launch.js): once their face is in (it is asked for as the page loads), the layout, each
 *  name's sprite, and the px it covers. */
function* _lblLaunchSteps() {
  for (const t0 = performance.now(); !_lblFontReady && performance.now() - t0 < 1500;) yield 'wait';
  const key = _lblKeyNow();
  if (!_lblLayout || _lblLayoutKey !== key) yield* _lblSteps(key);
  if (!_lblLayout) return;
  if (!imgDrawW) { resizeMap(); yield; }                 // (the map's size, that a name's is by)
  // (each laid once on a canvas of the graphics chip's: a picture's first use sends it there, 0.27 s for a hundred in the first paint)
  const S = _lblSpriteScale(), by = new Map(), c = document.createElement('canvas');
  c.width = c.height = 300;
  const g = c.getContext('2d');
  for (const e of _lblLayout) { const sp = _lblSpriteOf(e, S); by.set(e, sp); g.drawImage(sp.cv, 0, 0); yield; }
  _lblAhead = { S, by };
  for (const e of _lblLayout) { _lblMaskPx([e]); yield; }
}

/** Whether the names show: in every map mode, until the detail view has faded them out. */
function countryNamesShown() {
  return mapDetailBlend() < 0.97;
}

/** The names, over everything on the map (map.js, after the hosts), fading toward the detail view. */
function drawCountryNames() {
  if (!countryNamesShown()) return;
  const entries = _lblEntries2d();
  if (!entries.length) return;
  const sprites = _lblSpritesFor(entries);
  const kx = imgDrawW / LBL_W, ky = imgDrawH / LBL_H;
  mapCtx.save();
  mapCtx.globalAlpha = (1 - mapDetailBlend()) * 0.95;
  mapCtx.imageSmoothingEnabled = true;
  if (typeof mapCtx.imageSmoothingQuality !== 'undefined') mapCtx.imageSmoothingQuality = 'low';
  sprites.forEach(sp => {
    mapCtx.drawImage(sp.cv, imgOffsetX + sp.ax * kx, imgOffsetY + sp.ay * ky, sp.aw * kx, sp.ah * ky);
  });
  mapCtx.restore();
}

/** The art px the names cover and a counter that moves when they do (map-fx.js's mask). */
function countryNamePx() {
  const kept = _lblEntries2d();
  if (_lblPxRev !== _lblRev) {
    // behind the loading screen a few ms a call, the water unmasked meanwhile (each frame asks; the whole of it held the launch up)
    const slow = !!(II.frontDoor && II.frontDoor.stage && II.frontDoor.stage() === 'loading');
    if (kept !== _lblPxOf) {
      const px = _lblMaskPx(kept, slow ? performance.now() + 6 : 0);
      if (!px) { if (II.mapFx) II.mapFx.wake(); return { rev: _lblPxRev + '…', px: _lblPx }; }
      _lblPx = px; _lblPxOf = kept;
    }
    _lblPxRev = _lblRev;
  }   // (made when asked: the 3D map never does)
  return { rev: _lblRev, px: _lblPx };
}

// The layout kept with a finished world and put back with it (map3d-kept.js): only where the same is seen, by the same
// player, in the same face; its fits with it, so a later change refits the realms it touched alone.
const _lblOfNow = () => _lblKeyNow().split('|').slice(1).join('|');
function _lblKeep(plain) {
  if (!_lblLayout || _lblLayoutKey !== _lblKeyNow()) return null;
  return plain({ of: _lblOfNow(), same: _lblSame, list: _lblLayout, fits: [..._lblFits] });
}
function _lblRestore(k) {
  if (k.of !== _lblOfNow()) return false;
  _lblRun++;                                             // (a layout under way ended)
  _lblLayout = k.list; _lblFits = new Map(k.fits); _lblSame = k.same;
  _lblLayoutKey = _lblKeyNow(); _lblOf = G.regions; _lblWant = '';
  _lblRev++;
  return true;
}
// (another date's realms may stand on the same land under other names)
II.startDates.onChange(() => { _lblFits = new Map(); _lblSame = ''; });
/** Where two layouts differ: the boxes [x0, y0, x1, y1] (map units) of the names that went and came, as drawCountryNames draws them. */
function _lblDiffer(a, b) {
  const kx = imgDrawW / LBL_W, ky = imgDrawH / LBL_H, A = new Set(a), B = new Set(b);
  return [...(a || []).filter(e => !B.has(e)), ...(b || []).filter(e => !A.has(e))].map(e => {
    const [bw, bh] = _lblHalfBox(e);
    return [imgOffsetX + (e.x - bw) * kx, imgOffsetY + (e.y - bh) * ky, imgOffsetX + (e.x + bw) * kx, imgOffsetY + (e.y + bh) * ky];
  });
}
II.mapLabels = Object.assign(II.mapLabels || {}, { keep: _lblKeep, restore: _lblRestore, differ: _lblDiffer, launchSteps: _lblLaunchSteps });

// ── Public II.* surface (additive) ───────────────────────────────────────────
II.map = Object.assign(II.map || {}, {
  drawCountryNames,
  countryNamesShown,
  countryNamePx,
});
