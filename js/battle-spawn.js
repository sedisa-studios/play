// ─────────────────────────────────────────────────────────────────────────────
// battle-spawn.js — deployment grid, spawn positions, figure factories.
//
// Extracted from startBattle's closure (2026-05 follow-up). configureBattleSpawn()
// is called once per battle after the canvas field bounds are known; factories
// read live values from the ctx object (treasury snap, army attack flag, etc.).
//
// Load order: AFTER unit-sprites.js, BEFORE battle.js.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

let _spawnCtx = null;

function configureBattleSpawn(ctx) {
  _spawnCtx = ctx;
  window.BATTLE_SPRITE_ZOOM = ctx.spriteZoom != null ? ctx.spriteZoom : 2;
}

function _c() {
  return _spawnCtx;
}

// L6 naval invasion (I1/v3): shift the attacker's deployment inland so the landing
// force stands on the beach, not in the sea. Returns the shore inland edge (the
// widest water+beach boundary) so every rank — including the diagonal bottom —
// clears the water. Zero for normal battles.
function _navalAttackerInset() {
  if (!(typeof window !== 'undefined' && window._battleNavalInvasion && _c())) return 0;
  const W = _c().battleW;
  return (window.II && II.scene && typeof II.scene.navalShoreEdge === 'function')
    ? II.scene.navalShoreEdge(W) : Math.round(W * 0.20);
}

function battleFieldY01(t) {
  const c = _c();
  const tt = Math.max(0, Math.min(1, t));
  return c.fieldTop + tt * c.fieldH;
}

function _battleDeployStrideMult() {
  const zoom = (_c() && _c().spriteZoom) || window.BATTLE_SPRITE_ZOOM || 2;
  return Math.max(1.2, 0.68 * zoom);
}

/**
 * A side's bands (field Y 0–1): cavalry wings at the top and bottom edges,
 * infantry + archers between them. The wing height follows the army mix
 * (`wing`, chosen per side by chooseBattleView — in open field exactly what the
 * squadrons need to stand abreast); a side with no horse gives its line the whole
 * field. The edge margins are thin (0.03): every band already keeps half a row of
 * margin inside, and the old 0.07 left ~14 % of the field's height empty.
 */
const _BAND_LO = 0.03, _BAND_HI = 0.97, _BAND_GAP = 0.02, _WING_DEFAULT = 0.21;
function _bandsFor(side) {
  const c = _c();
  const w = (c && c.wing && c.wing[side] != null) ? c.wing[side] : _WING_DEFAULT;
  if (w <= 0) return { infLo: _BAND_LO, infHi: _BAND_HI, wing: 0, lo: _BAND_LO, hi: _BAND_HI };
  return { infLo: _BAND_LO + w + _BAND_GAP, infHi: _BAND_HI - w - _BAND_GAP, wing: w, lo: _BAND_LO, hi: _BAND_HI };
}

function infantryArcherYMetrics(side) {
  const b = _bandsFor(side);
  const bandTop = battleFieldY01(b.infLo);
  const bandBot = battleFieldY01(b.infHi);
  return {
    bandTop,
    bandBot,
    bandCent: (bandTop + bandBot) / 2,
    bandH: Math.max(40, bandBot - bandTop),
  };
}

/** Deploy-lattice footprint for a class (BATTLE_FORMATION_SPACING, data-units-combat.js). */
function _spacing(key) {
  const t = (typeof BATTLE_FORMATION_SPACING !== 'undefined') ? BATTLE_FORMATION_SPACING : null;
  return (t && t[key]) || { x: 18, y: 20, yMax: 31 };
}

function _infantryGridOpts(side, overrides) {
  const c = _c();
  const ym = infantryArcherYMetrics(side);
  const sp = _spacing('inf');
  return Object.assign({
    colStride: sp.x,
    maxWidthPx: c.battleW * 0.28,
    // minCols 6 (was 4): keep the line from collapsing into a thin, tall, mushed
    // strip. Six ranks deep reads as a real line and keeps proportions closer to
    // testudo so the formation toggle isn't a jarring morph.
    minCols: 6,
    minRowGap: sp.y,
    maxRowGap: sp.yMax,
    bandH: ym.bandH * 0.96,
    preferLongFront: true,
  }, overrides || {});
}

function _archerGridOpts(side, overrides) {
  const c = _c();
  const ym = infantryArcherYMetrics(side);
  const sp = _spacing('arc');
  return Object.assign({
    colStride: sp.x,
    maxWidthPx: c.battleW * 0.22,
    minCols: 3,
    minRowGap: sp.y,
    maxRowGap: sp.yMax,
    bandH: ym.bandH * 0.94,
    preferLongFront: true,
  }, overrides || {});
}

function _gridRowY(row, dims, yMetrics) {
  let y = yMetrics.bandCent - ((dims.rows - 1) / 2) * dims.rowGap + row * dims.rowGap;
  return Math.max(yMetrics.bandTop + 4, Math.min(yMetrics.bandBot - 4, y));
}

/**
 * Block shape for `total` figures: files (rows, along Y) fill the band at the
 * footprint gap first, ranks (cols, along X) take the rest. preferLongFront fits
 * as many files as the band holds; otherwise the block starts square-ish and only
 * deepens when the band runs out of room.
 *
 * The old sizer clamped the gap up to its minimum before testing whether it fit,
 * so the test never failed: every line got its minimum depth and more files than
 * the band holds, and `_gridRowY` piled the overflow onto the band edges.
 *
 * A block too deep for `maxWidthPx` is squeezed — both spacings evenly, down to
 * BATTLE_FORMATION_SPACING.minScale — so overlap only returns at the extremes.
 */
function _deployGridDims(total, opt) {
  const c = _c();
  opt = opt || {};
  const colStride = opt.colStride != null ? opt.colStride : 14;
  const maxW = opt.maxWidthPx != null ? opt.maxWidthPx : c.battleW * 0.26;
  const bandH = opt.bandH != null ? opt.bandH : c.fieldH * 0.88;
  const minRowGap = opt.minRowGap != null ? opt.minRowGap : 10;
  const maxRowGap = opt.maxRowGap != null ? opt.maxRowGap : 18;
  const n = Math.max(1, total);
  const minCols = Math.min(n, opt.minCols != null ? opt.minCols : 2);
  const minScale = (typeof BATTLE_FORMATION_SPACING !== 'undefined' && BATTLE_FORMATION_SPACING.minScale) || 0.25;

  let s = 1, cols, rows;
  for (;;) {
    const rowsFit = Math.max(1, Math.floor(bandH / (minRowGap * s)));
    if (opt.preferLongFront) {
      cols = Math.ceil(n / Math.min(n, rowsFit));
    } else {
      cols = Math.ceil(Math.sqrt(n));
      if (Math.ceil(n / cols) > rowsFit) cols = Math.ceil(n / rowsFit);
    }
    cols = Math.max(minCols, cols);
    rows = Math.ceil(n / cols);
    if ((cols - 1) * colStride * s <= maxW || s <= minScale) break;
    s = Math.max(minScale, s - 0.05);
  }
  return { cols, rows, colStride: colStride * s, rowGap: Math.min(maxRowGap, bandH / rows), scale: s };
}

// Front edges are held — deeper blocks grow to the rear. The infantry lines meet
// on the centre line (the old 0.475W + 65 / 0.525W − 55 mixed fractions with fixed
// px and crossed by 81 px on a phone); the archer screen and cavalry wings keep
// the fronts the old three-rank / ~five-rank blocks had.
function _infantryFrontX(side) {
  const W = _c().battleW;
  return side === 'a' ? W * 0.5 - 6 : W * 0.5 + 6;
}

/** Room for the hosts to stand in: the side's spawn edge, inset from the field edge. */
function _sideEdgeX(side) {
  const c = _c(), inset = side === (window._battleLandingSide || 'a') ? _navalAttackerInset() : 0;
  return side === 'a' ? 24 + inset : c.battleW - 24 - inset;
}

/**
 * Per-side deployment plan, built once per battle from the force totals
 * (setForceTotals): the archer block's and cavalry wing's front and depth budget,
 * and the two shifts that move the whole side as one lattice —
 * `preShift` (the pre-battle hold back, at most 0.12W) and `spawnShift` (spawn
 * against the side's own edge). Translating every block by the same amount means
 * nobody walks through anybody on the march in.
 *
 * Archers keep their old front unless the infantry's real rear reaches it; then
 * they stand behind it. If the edge leaves them too little room they step forward
 * again, never past the infantry.
 */
function _sidePlan(side) {
  const c = _c();
  const plans = c._plans || (c._plans = {});
  if (plans[side]) return plans[side];
  const t = (c.forceTotals && c.forceTotals[side]) || { inf: 0, arc: 0, cav: 0 };
  const W = c.battleW;
  const dir = side === 'a' ? 1 : -1;
  const edge = _sideEdgeX(side);
  // Worked in distance in from the own edge, so one set of maths serves both sides.
  const fromEdge = x => dir * (x - edge);
  const depth = d => (d.cols - 1) * d.colStride;

  const infFront = fromEdge(_infantryFrontX(side));
  // Infantry rear → archer front; the attacker's also holds the wedge's tail (its
  // outer rows step back up to 0.045W behind the line, battle.js).
  const gap = (t.inf > 0 && t.arc > 0) ? 24 + (side === 'a' ? W * 0.045 : 0) : 0;
  const infFull = depth(_deployGridDims(t.inf, _infantryGridOpts(side, { maxWidthPx: Infinity })));
  const arcFull = depth(_deployGridDims(t.arc, _archerGridOpts(side, { maxWidthPx: Infinity })));
  // The pre-battle hold back gives up its room first (0.12W down to 0.03W); only a
  // side still too deep for its half (big stacks, phone screens) is squeezed, the
  // squeeze shared between infantry and archers.
  const standOff = Math.max(W * 0.03, Math.min(W * 0.12, infFront - gap - infFull - arcFull));
  const k = Math.min(1, Math.max(0, infFront - standOff - gap) / Math.max(1, infFull + arcFull));
  const infBudget = infFull * k;
  const infDims = _deployGridDims(t.inf, _infantryGridOpts(side, { maxWidthPx: infBudget }));
  const infRear = infFront - depth(infDims);

  const arcWant = fromEdge(side === 'a' ? W * 0.30 + 14 : W * 0.81 - 14);
  const arcLimit = t.inf > 0 ? infRear - gap : arcWant;
  const arcFront = Math.max(0, Math.min(arcLimit, Math.max(arcWant, standOff + arcFull * k)));
  const arcBudget = Math.max(0, arcFront - standOff);
  const arcDims = _deployGridDims(t.arc, _archerGridOpts(side, { maxWidthPx: arcBudget }));

  const cavFront = fromEdge(side === 'a' ? W * 0.40 + 44 : W * 0.60 - 44);   // mirrored (battle-formation.js)
  const cavBudget = Math.max(0, cavFront - standOff);
  const cavDims = _deployGridDims(Math.ceil(t.cav / 2), _cavalryGridOpts(side, cavBudget));

  const rears = [], scales = [];
  if (t.inf > 0) { rears.push(infRear); scales.push(infDims.scale); }
  if (t.arc > 0) { rears.push(arcFront - depth(arcDims)); scales.push(arcDims.scale); }
  if (t.cav > 0) { rears.push(cavFront - depth(cavDims)); scales.push(cavDims.scale); }
  const rear = rears.length ? Math.min(...rears) : 0;

  return (plans[side] = {
    infBudget,
    arc: { budget: arcBudget, frontX: edge + dir * arcFront },
    cav: { budget: cavBudget, frontX: edge + dir * cavFront },
    preShift: Math.max(0, Math.min(standOff, rear)),
    spawnShift: Math.max(0, rear),
    // 1 = every block at full footprint; lower = the worst block's squeeze.
    fit: scales.length ? Math.min(...scales) : 1,
  });
}

/** The standard line's grid for a side — spawn, the file pack and the formations share it. */
function _infantryDims(side, total, overrides) {
  return _deployGridDims(total, _infantryGridOpts(side, Object.assign({ maxWidthPx: _sidePlan(side).infBudget }, overrides)));
}

function _cavalryGridOpts(side, maxWidthPx) {
  const b = _bandsFor(side);
  const sp = _spacing('cav');
  return {
    colStride: sp.x,
    maxWidthPx,
    minRowGap: sp.y,
    maxRowGap: sp.yMax,
    bandH: Math.max(44, battleFieldY01(_BAND_LO + b.wing) - battleFieldY01(_BAND_LO)) * 0.9,
    minCols: 2,
  };
}

/**
 * Called by startBattle once the figure counts are known, before any spawn.
 * `wing` is chooseBattleView's per-side wing height (omitted → _WING_DEFAULT).
 */
function setForceTotals(totals, wing) {
  const c = _c();
  c.forceTotals = totals;
  c.wing = wing || null;
  c._plans = null;
  c._form = null;            // battle-formation.js cache
}

// The zoom steps, largest first: 1, then out in tenths down to 0.7 for a battle the
// field can't hold — the figures no smaller than that; past it the sky gives way instead
// (user, 2026-10-25). A hi-DPI screen's crisp step (n / dpr: whole device px per art px)
// takes the place of the tenth nearest it; the rest are fractional (the sprites draw
// nearest-neighbour, battle-render.js — and a phone scales its 1,800 px layout anyway).
const _ZOOM_OUT_STEPS = [0.9, 0.8, 0.7];
function _zoomLadder(dpr) {
  const steps = _ZOOM_OUT_STEPS.slice();
  for (let n = Math.floor(dpr + 1e-6); n >= 1; n--) {
    const z = n / dpr;
    if (z >= 0.999 || z < steps[steps.length - 1] - 1e-9) continue;
    let near = 0;
    steps.forEach((s, i) => { if (Math.abs(s - z) < Math.abs(steps[near] - z)) near = i; });
    if (Math.abs(steps[near] - z) <= 0.05) steps[near] = z; else steps.push(z);
  }
  return [1].concat(steps.sort((a, b) => b - a));
}
// A view this good is kept rather than zooming out: nothing short but the horse standing
// abreast, and every squadron at most about twice cavRanksMax deep — six files or more
// for fifty horse, not a strip (battle-formation.js _wingCredit).
const _VIEW_GOOD = 0.99;
// The better of two camera heights at one zoom: the higher fit (its worse side), then the
// higher sum of both sides', so one side stuck at the same fit everywhere doesn't stop the
// other's gains. Across zooms only the fit counts: a zoom out has to help the worse side.
const _betterView = (v, u) => !u || v.fit > u.fit + 1e-9 || (v.fit > u.fit - 1e-9 && v.both > u.both + 1e-9);

/**
 * Pick the view for a battle from its force totals, before the canvas is sized:
 *   1. each side's wing height (army mix) — in open field what its squadrons need
 *      to stand abreast (battle-formation.js wingNeed), or less when that would
 *      cost the infantry its broad front (squadrons then stand in lines);
 *   2. camera height — the sky shrinks from 0.29 toward 0.09 of the canvas so the
 *      ground grows (`propScale` flattens the far backdrop to sell the higher view;
 *      the field's own pieces keep the figures' scale). The HUD keep-out guards the
 *      top of a low sky (the old 0.14 floor stood in for it);
 *   3. zoom (_zoomLadder): at each step every camera height is tried and the best view
 *      kept if it is good enough (_VIEW_GOOD) — so a zoomed-out battle still lowers the
 *      sky for every file its horse can gain; only a battle that is not zooms out a step
 *      further. A small battle never zooms in: the
 *      figures and the field keep one scale (docs/features/Implemented/battle-camera.md; the
 *      2026-10-23 zoom-in was dropped 2026-10-25).
 * Returns the first (least changed) view where every block stands at full footprint,
 * else as above, else the roomiest one. `o.blocks` scores the cohort layout of
 * battle-formation.js, gaps included; `o.styleFid` names each side's faction for its
 * formation style; `o.keepOut` (the HUD's boxes, view px — II.battle.hud.keepOut) is
 * ground no block may stand on.
 */
function chooseBattleView(o) {
  const saved = _spawnCtx;
  const t = o.totals;
  // The open field's layout, engine v2's lines (battle-line.js): how tall its horse wings
  // must be and how well a view fits it.
  const lay = II.battleLine;
  let best = null;
  try {
    for (const zoom of _zoomLadder(o.dpr || 1)) {
      const W = Math.round(o.width / zoom), H = Math.round(o.height / zoom);
      const keepOut = o.keepOut && o.keepOut.length
        ? o.keepOut.map(k => ({ x0: k.x0 / zoom, y0: k.y0 / zoom, x1: k.x1 / zoom, y1: k.y1 / zoom })) : null;
      let atZoom = null;
      for (let h = 29; h >= 9; h -= 2) {
        const top = Math.max(44, H * h / 100) + 14, bottom = H - 14;
        const view = { zoom, horizonFrac: h / 100, propScale: 1 - (29 - h) / 15 * 0.3, wing: {}, fit: 1, both: 0 };
        for (const side of ['a', 'd']) {
          const trial = w => ({
            battleW: W, battleH: H, fieldTop: top, fieldBottom: bottom,
            fieldH: Math.max(72, bottom - top), forceTotals: t, wing: { [side]: w },
            styleFid: o.styleFid || null, keepOut,
          });
          _spawnCtx = trial(null);
          const need = Math.min(0.36, lay.wingNeed(side));
          let sideWings = need > 0
            ? [1, 0.8, 0.6, 0.45, 0.33].map(k => Math.round(need * k * 1000) / 1000)
              .filter(w => w * (bottom - top) >= 44)
            : [0];
          if (!sideWings.length) sideWings = [need];
          let sideBest = null;
          for (const w of sideWings) {
            _spawnCtx = trial(w);
            const fit = lay.fit(side);
            if (!sideBest || fit > sideBest.fit + 1e-9) sideBest = { w, fit };
            if (fit >= 1) break;
          }
          view.wing[side] = sideBest.w;
          view.fit = Math.min(view.fit, sideBest.fit);
          view.both += sideBest.fit;
        }
        if (view.fit >= 1) return view;
        if (_betterView(view, atZoom)) atZoom = view;
      }
      if (atZoom.fit >= _VIEW_GOOD) return atZoom;
      if (!best || atZoom.fit > best.fit + 1e-9) best = atZoom;
    }
    return best;
  } finally {
    _spawnCtx = saved;
  }
}

// x of rank `col` (0 = rearmost, cols-1 = front) in a block whose front is frontX.
function _rankX(side, frontX, dims, col) {
  return frontX - (side === 'a' ? 1 : -1) * (dims.cols - 1 - col) * dims.colStride;
}

function _spawnPosInfantry(side, index, total) {
  const c = _c();
  const ym = infantryArcherYMetrics(side);
  const dims = _infantryDims(side, total);
  const col = index % dims.cols;
  const row = Math.floor(index / dims.cols);
  const startY = _gridRowY(row, dims, ym);
  // No rank stagger — units in a column share an X so the line reads as clean
  // vertical files (top→bottom) instead of an offset/zigzag brick.

  const targetX = _rankX(side, _infantryFrontX(side), dims, col);
  const shift = _sidePlan(side).spawnShift;
  return { x: targetX - (side === 'a' ? shift : -shift), y: startY, targetX, targetY: startY };
}

function _spawnPosCavalry(side, index, totalCav) {
  const c = _c();
  const sm = _battleDeployStrideMult();
  const wing = index % 2;
  const k = Math.floor(index / 2);
  const wingN = Math.ceil(totalCav / 2);
  const b = _bandsFor(side);
  const bandLo = wing === 0 ? _BAND_LO : _BAND_HI - b.wing;
  const bandHi = wing === 0 ? _BAND_LO + b.wing : _BAND_HI;
  const bandTop = battleFieldY01(bandLo);
  const bandBot = battleFieldY01(bandHi);
  const bandCent = (bandTop + bandBot) / 2;
  const plan = _sidePlan(side);
  const dims = _deployGridDims(wingN, _cavalryGridOpts(side, plan.cav.budget));
  const col = k % dims.cols;
  const row = Math.floor(k / dims.cols);
  let y = bandCent - ((dims.rows - 1) / 2) * dims.rowGap + row * dims.rowGap;
  y = Math.max(bandTop + 5, Math.min(bandBot - 5, y));
  const tgtX = _rankX(side, plan.cav.frontX, dims, col);
  const shift = plan.spawnShift;
  // depth: how far behind the wing's front this rank stands, so battle.js can move
  // the front (charge push-up, wedge) without folding the ranks onto one x.
  return {
    x: tgtX - (side === 'a' ? shift : -shift), y, targetX: tgtX, targetY: y,
    depth: (dims.cols - 1 - col) * dims.colStride,
  };
}

function _spawnPosArcher(side, index, total) {
  const c = _c();
  const ym = infantryArcherYMetrics(side);
  const plan = _sidePlan(side);
  const dims = _deployGridDims(total, _archerGridOpts(side, { maxWidthPx: plan.arc.budget }));
  const col = index % dims.cols;
  const row = Math.floor(index / dims.cols);
  const y = _gridRowY(row, dims, ym);
  // No rank stagger — clean vertical files (see _spawnPosInfantry).

  // Attacker archers advance up behind the infantry instead of hanging at the edge.
  const targetX = _rankX(side, plan.arc.frontX, dims, col);
  const shift = plan.spawnShift;
  return { x: targetX - (side === 'a' ? shift : -shift), y, targetX, targetY: y };
}

function _spawnFiguresPerUnit() {
  return (typeof UNIT_FIGURE_SCALE !== 'undefined' && Number(UNIT_FIGURE_SCALE) > 0)
    ? Number(UNIT_FIGURE_SCALE)
    : 10;
}

/**
 * Per-class figure ceiling for ONE battle, given how many armies are attacking.
 *
 * The cap applies to the whole attacking force, so a combined assault used to stop
 * growing at roughly two armies — extra joiners just compressed everyone's
 * contingent and the field never looked bigger. Scaling the ceiling with the
 * participant count fixes that, and also removes a distortion: when the attacker
 * was clipped to the cap but the defender was not, the sim fought a closer ratio
 * than the real troop numbers justified.
 *
 * Bounded on purpose. Measured cost grows linearly with figure count (2x figures
 * ~= 2x frame time, no cliff at 1,600), but the fixed-timestep loop DROPS its
 * backlog rather than degrading gracefully once a step overruns — so an unbounded
 * cap would make a huge battle run in slow motion instead of merely looking busy.
 * Touch builds carry a lower ceiling than desktop.
 *
 * Both sides of one battle must use the same multiplier, or scaling the attacker
 * alone just moves the ratio distortion onto the defender.
 */
function _battleFigureCaps(armyCount) {
  const base = (typeof BATTLE_FIGURE_CAPS !== 'undefined' && BATTLE_FIGURE_CAPS)
    ? BATTLE_FIGURE_CAPS
    : { heavy: 200, light: 200, cav: 200, arc: 200 };
  const cfg = (typeof BATTLE_FIGURE_CAP_SCALING !== 'undefined' && BATTLE_FIGURE_CAP_SCALING)
    ? BATTLE_FIGURE_CAP_SCALING : null;
  const n = Math.max(1, Math.floor(Number(armyCount) || 1));
  if (!cfg || n <= 1) return base;

  const touch = !!(document.body && document.body.classList.contains('is-touch-build'));
  const mult = Math.min(n, Math.max(1, Number(cfg.maxArmies) || 1))
    * (touch ? (Number(cfg.touchMult) || 1) : 1);
  if (!(mult > 1)) return base;
  return {
    heavy: Math.round((base.heavy || 200) * mult),
    light: Math.round((base.light || 200) * mult),
    cav:   Math.round((base.cav   || 200) * mult),
    arc:   Math.round((base.arc   || 200) * mult),
  };
}

function _scaledBattleFigures(unitCount, cls, armyCount) {
  const fpu = _spawnFiguresPerUnit();
  const caps = _battleFigureCaps(armyCount);
  return Math.min(Math.max(0, Number(unitCount) || 0) * fpu, caps[cls] || 200);
}

/**
 * The defence's figures, each class held to its cap as the attacker's figure list holds its own
 * (armies.js buildAttackerFigureList): a class over it thins alike — its plain men and its units apart
 * (specials, hired bands), each of those keeping at least one man. plainUnits(cls): its plain units;
 * figs: the units apart's men. → { plain: { cls: figures }, scale: { cls: men per plain figure }, figs,
 * map: { unitId: { rendered, real } } }, for what is left of them after (battle.js).
 */
function _defenceFigures(plainUnits, figs, armyCount) {
  const caps = _battleFigureCaps(armyCount), fpu = _spawnFiguresPerUnit();
  const out = { plain: {}, scale: {}, figs: [], map: {} };
  ['heavy', 'light', 'cav', 'arc'].forEach(cls => {
    const real = Math.max(0, Number(plainUnits(cls)) || 0) * fpu, own = figs.filter(m => m.cls === cls), cap = caps[cls] || 200;
    if (real + own.length <= cap) { out.plain[cls] = real; out.scale[cls] = 1; out.figs.push(...own); return; }
    const k = cap / (real + own.length), byUnit = new Map();
    own.forEach(m => { if (!byUnit.has(m.unitId)) byUnit.set(m.unitId, []); byUnit.get(m.unitId).push(m); });
    // (each its share rounded down, then a man more to each in turn until the units apart have theirs)
    const list = Array.from(byUnit.entries()), keep = list.map(([, men]) => Math.max(1, Math.floor(men.length * k)));
    let spare = Math.round(own.length * k) - keep.reduce((s, n) => s + n, 0);
    for (let i = 0; i < list.length && spare > 0; i++) if (keep[i] < list[i][1].length) { keep[i]++; spare--; }
    let kept = 0;
    list.forEach(([id, men], i) => {
      out.figs.push(...men.slice(0, keep[i]));
      out.map[id] = { rendered: keep[i], real: men.length };
      kept += keep[i];
    });
    out.plain[cls] = Math.max(0, cap - kept);
    out.scale[cls] = out.plain[cls] > 0 ? real / out.plain[cls] : 1;
  });
  return out;
}

function _figuresToUnits(figures, minUnits) {
  const fpu = _spawnFiguresPerUnit();
  const n = Math.ceil(Math.max(0, Number(figures) || 0) / fpu);
  return Math.max(minUnits || 0, n);
}

function _battleProgTierLocal(fid, cls) {
  try {
    const p = G.troopProgress && G.troopProgress[fid];
    if (!p) return 1;
    return Math.max(1, Math.min(3, Number(p[cls]) || 1));
  } catch (e) { return 1; }
}

function _tierFromArmyCompLocal(comp, cls, idx, total) {
  if (!comp || !comp[cls] || total <= 0) return 1;
  const ln = comp[cls];
  const u = (ln.t1 || 0) + (ln.t2 || 0) + (ln.t3 || 0);
  if (u <= 0) return 1;
  const slot = Math.min(u - 1, Math.floor(idx * u / Math.max(1, total)));
  let rem = slot;
  const a = ln.t1 || 0;
  const b = ln.t2 || 0;
  if (rem < a) return 1;
  rem -= a;
  if (rem < b) return 2;
  return 3;
}

/** Signature-unit look (FACTION_UNITS.*.<cls>.look → UNIT_LOOKS) for the stats faction. */
function _unitLook(fid, cls) {
  return window.UnitSprites ? window.UnitSprites.unitLook(fid, cls) : null;
}
/** A hired man's band's own figure for his class (MERC_POOL units[].figure), or null. */
function _bandFigure(unitMeta, cls) {
  const id = unitMeta && unitMeta.isMerc && unitMeta.band;
  const b = id && typeof MERC_POOL !== 'undefined' ? MERC_POOL.find(p => p.id === id) : null;
  const line = b && (b.units || []).find(l => l.cls === cls && l.figure);
  return line ? line.figure : null;
}

/**
 * A figure's tier, whether it is hired, the troop tree it fights with (fid) and its
 * signature look — shared by the three spawners below and the omen camp's roster
 * (battle.js), so the camp before a battle shows the very men who fight it. statsFid: the
 * side's own troop tree.
 */
function _figureLook(side, cls, index, total, mercFid, unitMeta, statsFid) {
  const isArmyAttack = !!window._pendingArmyBattleId;
  const pendingBattleArmy = isArmyAttack ? G.armies[window._pendingArmyBattleId] : null;
  const comp = (isArmyAttack && pendingBattleArmy && typeof ensureArmyTierComposition === 'function')
    ? ensureArmyTierComposition(pendingBattleArmy)
    : null;
  let tier = 1;
  if (unitMeta && unitMeta.tier) tier = Math.max(1, Math.min(3, Number(unitMeta.tier) || 1));
  else if (mercFid) tier = 1;
  else if (comp && side === 'a') tier = _tierFromArmyCompLocal(comp, cls, index, total);
  // a man with no record: a town's garrison, at the tier its battles have earned (veterancy.js garrisonTier)
  // (a storm's roster is drawn before the battle's context is set: its men at their unlocked tier, then)
  else if (typeof garrisonTier === 'function') { const ctx = _c(); tier = garrisonTier(ctx ? (side === 'a' ? ctx.attackerRegion : ctx.defenderRegion) : null, cls, statsFid); }
  else tier = _battleProgTierLocal(statsFid, cls);
  const isMerc = !!(mercFid || (unitMeta && unitMeta.isMerc));
  const fid = (unitMeta && unitMeta.isMerc && unitMeta.spriteFaction) || mercFid || statsFid;
  return { tier, isMerc, fid, look: _bandFigure(unitMeta, cls) || _unitLook(fid, cls) };
}

// A figure's stats: its troop tree's unit of its class at its tier; a hired man's band adds its
// edge (armies.js mercUnitStats, docs/features/Implemented/mercenaries-v2.md); a people's special
// is its own (armies-special.js unitStats).
function _figureStats(fid, cls, tier, unitMeta) {
  if (unitMeta && unitMeta.special) return II.armies.unitStats({ cls, tier, special: unitMeta.special }, fid);
  const st = getUnitStats(fid, cls, tier);
  return (unitMeta && unitMeta.isMerc && unitMeta.band && typeof mercUnitStats === 'function') ? mercUnitStats(unitMeta.band, cls, st) : st;
}

// A people's special (docs/features/Implemented/unique-units.md §7d): its body and look (the elephant
// draws as itself), its pace (× its class's), its traits (battle-traits.js), where it stands
// (battle-formation.js) and its weight in its army's morale. `type` stays its column's class.
function _asSpecial(fig, unitMeta) {
  const sp = unitMeta && unitMeta.special && II.armies.specialById(unitMeta.special);
  if (!sp) return fig;
  fig.special = sp.id;
  fig.traits = sp.traits || {};
  fig.drawAs = window.UnitSprites ? window.UnitSprites.specialDrawClass(sp) : null;
  fig.look = sp.look || null;
  fig.speedMult = sp.speed || 1;
  fig.deploy = sp.deploy || null;
  fig.moraleWeight = sp.moraleWeight != null ? sp.moraleWeight : null;
  return fig;
}

function makeInfantryUnit(side, index, total, isHeavy, visualSpriteKey, mercFid, unitMeta) {
  const c = _c();
  const meta = unitMeta || {};
  const gridIdx = meta._gridIdx != null ? meta._gridIdx : index;
  const gridTot = meta._gridTot != null ? meta._gridTot : total;
  const pos = _spawnPosInfantry(side, gridIdx, gridTot);
  const cls = isHeavy ? 'heavy' : 'light';
  const { tier, isMerc, fid, look } = _figureLook(side, cls, index, total, mercFid, unitMeta, side === 'a' ? c.atkStatsFid : c.defStatsFid);
  const st = _figureStats(fid, cls, tier, unitMeta);
  const infHP = st.hp;
  const baseColor = side === 'a' ? c.attackerColor : c.defenderColor;
  const unitColor = isHeavy ? baseColor : baseColor + 'cc';
  const um = Math.max(5, st.morale);
  // Treasury strain lowers the army's starting morale (battle-morale.js), not each man's.
  return _asSpecial({
    x: pos.x,
    y: pos.y,
    targetX: pos.targetX,
    targetY: pos.targetY,
    hp: infHP, maxhp: infHP,
    attack: st.attack,
    defence: st.defence,
    armour: st.armour,
    morale: um,
    maxMorale: um,
    routed: false,
    charge: st.charge || 0,
    alive: true, side, type: isHeavy ? 'heavy' : 'light',
    color: unitColor,
    hitTimer: 0, deathTimer: 0,
    visualSpriteKey: visualSpriteKey || null,
    cavState: null,
    chargeReady: false,
    peelTimer: 0,
    peelTx: 0,
    peelTy: 0,
    isMerc: isMerc,
    // Draw-only (battle-graphics-v2 slice 6): tier dressing + signature look. The sim
    // never reads these; stats already came from `st` above.
    tier: tier,
    look: look,
  }, unitMeta);
}

function makeCavalryUnit(side, index, totalCav, visualSpriteKey, mercFid, unitMeta) {
  const c = _c();
  const pos = _spawnPosCavalry(side, index, totalCav);
  const { tier, isMerc, fid, look } = _figureLook(side, 'cav', index, totalCav, mercFid, unitMeta, side === 'a' ? c.atkStatsFid : c.defStatsFid);
  const st = _figureStats(fid, 'cav', tier, unitMeta);
  const um = Math.max(5, st.morale);
  // Treasury strain lowers the army's starting morale (battle-morale.js), not each man's.
  return _asSpecial({
    x: pos.x,
    y: pos.y,
    targetX: pos.targetX,
    targetY: pos.targetY,
    hp: st.hp, maxhp: st.hp,
    attack: st.attack,
    defence: st.defence,
    armour: st.armour,
    morale: um,
    maxMorale: um,
    routed: false,
    charge: st.charge || 0,
    alive: true, side, type: 'cav',
    color: side === 'a' ? c.attackerCavColor : c.defenderCavColor,
    hitTimer: 0, deathTimer: 0,
    visualSpriteKey: visualSpriteKey || null,
    cavState: 'approach',
    chargeReady: true,
    peelTimer: 0,
    peelTx: 0,
    peelTy: 0,
    isMerc: isMerc,
    tier: tier,                 // draw-only, see makeInfantryUnit
    look: look,
  }, unitMeta);
}

function makeArcherUnit(side, index, total, visualSpriteKey, mercFid, unitMeta) {
  const c = _c();
  const pos = _spawnPosArcher(side, index, total);
  const { tier, isMerc, fid, look } = _figureLook(side, 'arc', index, total, mercFid, unitMeta, side === 'a' ? c.atkStatsFid : c.defStatsFid);
  const st = _figureStats(fid, 'arc', tier, unitMeta);
  const um = Math.max(5, st.morale);
  // Treasury strain lowers the army's starting morale (battle-morale.js), not each man's.
  return _asSpecial({
    x: pos.x,
    y: pos.y,
    targetX: pos.targetX,
    targetY: pos.targetY,
    hp: st.hp, maxhp: st.hp,
    attack: st.attack,
    defence: st.defence,
    armour: st.armour,
    morale: um,
    maxMorale: um,
    routed: false,
    charge: 0,
    alive: true, side, type: 'arc',
    color: side === 'a' ? '#88ddff' : '#ffaacc',
    hitTimer: 0, deathTimer: 0,
    visualSpriteKey: visualSpriteKey || null,
    cavState: null,
    chargeReady: false,
    peelTimer: 0,
    peelTx: 0,
    peelTy: 0,
    isMerc: isMerc,
    tier: tier,                 // draw-only, see makeInfantryUnit
    look: look,
  }, unitMeta);
}

// Bare-name aliases for startBattle / formation logic in battle.js
window.infantryArcherYMetrics = infantryArcherYMetrics;
window.infantryGridOpts = _infantryGridOpts;
window.archerGridOpts = _archerGridOpts;
window.gridRowY = _gridRowY;
window.deployStrideMult = _battleDeployStrideMult;

II.battleSpawn = Object.assign(II.battleSpawn || {}, {
  configure: configureBattleSpawn,
  figureLook: _figureLook,
  battleFieldY01,
  deployStrideMult: _battleDeployStrideMult,
  infantryArcherYMetrics,
  infantryGridOpts: _infantryGridOpts,
  archerGridOpts: _archerGridOpts,
  gridRowY: _gridRowY,
  deployGridDims: _deployGridDims,
  spacing: _spacing,
  setForceTotals,
  chooseView: chooseBattleView,
  ctx: _c,
  bandsFor: _bandsFor,
  sideEdgeX: _sideEdgeX,
  infantryDims: _infantryDims,
  infantryFrontX: _infantryFrontX,
  rankX: _rankX,
  spawnPosInfantry: _spawnPosInfantry,
  spawnPosCavalry: _spawnPosCavalry,
  spawnPosArcher: _spawnPosArcher,
  scaledBattleFigures: _scaledBattleFigures,
  figureCaps: _battleFigureCaps,
  defenceFigures: _defenceFigures,
  figuresToUnits: _figuresToUnits,
  makeInfantryUnit,
  makeCavalryUnit,
  makeArcherUnit,
});
