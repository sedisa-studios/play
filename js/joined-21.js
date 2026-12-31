'use strict';
// js/battle-line.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-line.js — battle engine v2's lines (docs/features/Implemented/battle-engine-v2.md §14).
// Each side's foot stands as one line: files down the field, each with its own front.
// A cohort is a run of neighbouring files, its men rank behind rank in them, so it
// fits the line whatever shape the line takes. The rest stand in rows behind as plain
// blocks, on their own ground — the reserve; the horse in squadrons on the wings; the archers in companies
// behind the foot. A formation is a few settings on that line (BATTLE_SIM_V2.lines).
// In the fight each file stands a gap before the enemy's man in its file; where its
// stretch of the line is losing (battle-sim-combat.js, the bend) it stands that much
// further back, and the winner follows.
//
// Placement and march targets only; battle.js
// asks this file instead while engine v2 runs. The cohorts (units into cohorts by the
// faction's style) are battle-formation.js's.
//
// Load order: AFTER battle-formation.js, BEFORE battle.js.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const BS = () => II.battleSpawn;
  const V = () => window.BATTLE_SIM_V2.lines;
  const _FILE = 17;              // px a file for reading the enemy's front (the line foot's file)
  let _L = null;                 // the battle's two sides, from deploy to reset

  // Deterministic 0..1 from a number (a war-band's ragged front), never _battleRng.
  const _hash = k => { const h = Math.sin(k * 12.9898 + 78.233) * 43758.5453; return h - Math.floor(h); };
  const _standing = u => u.alive && !u.routed;
  const _men = co => co.figs.filter(_standing);
  // A cohort's men: those standing — or, for the camera's trial views before any figure
  // exists, its count.
  const _count = co => (co.figs && co.figs.length ? _men(co).length : co.n || 0);
  const _ok = co => !co._broken && co.figs.some(_standing);
  // The fewest files n men stand in: two at the least, or a cohort trails back as one long row, and none past rMax deep.
  const _leastFiles = (n, rMax) => Math.min(n, Math.max(2, Math.ceil(n / rMax)));

  // A side's settings: its culture's Line (FORMATION_STYLES, as battle-formation.js
  // reads it) with the formation's over it.
  function _cfg(st, fm) {
    const ln = st.standard || {};
    return Object.assign({
      ranks: st.ranks, ranksMax: st.ranksMax, lines: st.lines, gapX: st.gapX, gapY: st.gapY,
      lightFront: !!st.lightFront, spacing: ln.spacing || 'inf', interval: ln.interval || 0,
      ragged: ln.ragged || 0, scatter: ln.scatter || 0, order: ln.order || null,
      quincunx: ln.arrange === 'quincunx',
      arcRanksMax: st.arcRanksMax, arcSpacing: st.arcSpacing || 'arc',
    }, V().formations[fm] || {});
  }

  // ── The plan: who stands in the line, who in the rows behind ────────────────
  // The line takes its share of the cohorts (all of them over `lines`; a quincunx's every
  // other row one short, so each stands behind a gap; the plan's front one more or one
  // fewer), the light first where the style stands them in front, as deep as its men make it
  // across the band, ranks to ranksMax — intervals narrow, to a file, before a cohort drops
  // back a row. A line that would be light troops alone with heavy waiting takes the first heavy
  // cohort too, at its middle, in a light one's place if one more would stand past ranksMax — but
  // for the player's own order, and the Shield Wall, whose light wall stands before its heavy one by
  // design (`rowGap`). The phalanx's line: its pike block whole, and of the rest what fits beside it
  // on each side at `lightRanksMax` deep; the others wait in rows behind, `reserveRanks` deep. A row
  // behind the line holds two at the least, past ranksMax if it must: one alone behind another only
  // walks the army back to the field's edge.
  // `cuts` (the player's order, swap): the cohorts stand as given, each row as long as it was when
  // he set them — the line `front` longer or shorter, the next row the other way.
  function _rows(cfg, cohorts, F, sy, front, cuts) {
    // (A people's screen, battle-formation.js _sideCohorts: the Agrianians lead whatever the style.)
    const leads = c => c.screen || (cfg.lightFront && c.kind === 'light');
    const pool = cuts ? cohorts.slice() : cohorts.filter(leads).concat(cohorts.filter(c => !leads(c)));
    const C = cuts ? cuts.slice() : null;
    if (C && front && C.length > 1) C[1] = Math.max(0, C[1] - front);
    const out = [];
    const fit = L => {
      const row = pool.slice(0, L), men = row.reduce((a, c) => a + _count(c), 0);
      const fpc = F / (L + (L - 1) * cfg.interval);
      let gapF = cfg.gapless ? 0 : cfg.interval ? Math.max(1, Math.round(cfg.interval * fpc)) : Math.max(1, Math.round(cfg.gapY / sy));
      const ranks = cfg.reserveRanks && !row.some(c => c.kind === 'heavy') ? cfg.reserveRanks : cfg.ranks;
      const depth = g => Math.max(ranks, Math.ceil(men / Math.max(1, F - (L - 1) * g)));
      while (gapF > 1 && depth(gapF) > cfg.ranksMax) gapF--;
      return { row, gapF, d: depth(gapF) };
    };
    while (pool.length) {
      while (C && C.length > out.length && C[out.length] === 0) C.splice(out.length, 1);   // (a row the line emptied)
      let L = C && C[out.length] ? Math.min(pool.length, C[out.length])
        : !out.length && cfg.heavyRanks ? _pikeLine(cfg, pool, F)
        : Math.min(pool.length, Math.max(1, Math.ceil(cohorts.length / cfg.lines) - (cfg.quincunx && out.length % 2 ? 1 : 0)));
      const least = out.length && !C ? Math.min(2, pool.length) : 1;
      L = Math.max(L, least);
      let r = fit(L);
      while (r.d > cfg.ranksMax && L > least) r = fit(--L);
      if (!out.length && !C && !cfg.rowGap && r.row.every(c => c.kind !== 'heavy')) {
        const h = pool.findIndex(c => c.kind === 'heavy');
        if (h >= 0) {
          pool.splice(L >> 1, 0, pool.splice(h, 1)[0]);
          r = fit(L + 1);
          if (r.d > cfg.ranksMax && L > 1) r = fit(L); else L++;
        }
      }
      // (The plan's front after the style's limit: a cohort more stands in the line — deeper if
      // the band is full — or one fewer. A phalanx already has all that fit beside it: no more.)
      if (!out.length && front && !(cfg.heavyRanks && front > 0)) r = fit(L = Math.max(1, Math.min(pool.length, L + front)));
      out.push(r);
      pool.splice(0, L);
    }
    return out;
  }
  // The phalanx's line (battle-formation's order, the pikes first): how many of the pool stand in it, those
  // moved to its head. Its flank troops deal out to the two sides as _lineOrder will.
  function _pikeLine(cfg, pool, F) {
    const files = (c, ranks) => Math.max(1, Math.ceil(_count(c) / ranks));
    const pikes = pool.filter(c => c.kind === 'heavy');
    const room = Math.floor((F - pikes.reduce((a, c) => a + files(c, cfg.heavyRanks), 0)) / 2);
    const side = [room, room], line = pikes.slice();
    let n = 0;
    pool.filter(c => c.kind !== 'heavy').forEach(c => {
      const f = files(c, cfg.lightRanksMax), s = n % 2;
      if (f > side[s]) return;
      side[s] -= f;
      n++;
      line.push(c);
    });
    const rest = pool.filter(c => !line.includes(c));
    pool.length = 0;
    pool.push(...line, ...rest);
    return Math.max(1, line.length);
  }
  // The rows of a side's foot: its line and rows, and a people's reserve (battle-formation.js
  // _sideCohorts: the triarii) in rows of its own behind the rest, as many abreast as fit, never in the line.
  function _standRows(cfg, foot, F, sy, front) {
    const main = foot.filter(c => !c.reserve);
    const back = main.length && main.length < foot.length ? foot.filter(c => c.reserve) : [];
    if (!back.length) return _rows(cfg, foot, F, sy, front);
    return _rows(cfg, main, F, sy, front).concat(_rows(Object.assign({}, cfg, { lines: 1, quincunx: false }), back, F, sy, 0));
  }
  // Along the line, a style's flank kind holds both ends.
  function _lineOrder(list, cfg) {
    const flank = cfg.order === 'lightFlanks' ? 'light' : cfg.order === 'heavyFlanks' ? 'heavy' : null;
    if (!flank) return list;
    const top = [], bottom = [];
    list.filter(c => c.kind === flank).forEach((c, i) => (i % 2 ? bottom.unshift(c) : top.push(c)));
    return top.concat(list.filter(c => c.kind !== flank), bottom);
  }

  // A side's bands up and down the field: the camera's (battle-spawn.js — its wings sized by
  // wingNeed below), with `wingGap` px more of clear ground between the horse and the foot.
  function _bands(S) {
    const b = BS().bandsFor(S.side), fy = BS().battleFieldY01, isy = BS().spacing('inf').y;
    const horse = b.wing > 0 && S.co.cav.some(c => _count(c) > 0);
    S.wings = horse ? [[fy(b.lo), fy(b.lo + b.wing)], [fy(b.hi - b.wing), fy(b.hi)]] : null;
    const gap = horse ? Math.min(V().wingGap, (fy(b.infHi) - fy(b.infLo)) * 0.1, (fy(b.lo + b.wing) - fy(b.lo)) * 0.25) : 0;
    const f0 = fy(b.infLo) + gap, f1 = fy(b.infHi) - gap;
    return { c: (f0 + f1) / 2, h: Math.max(40, f1 - f0 - isy) };
  }

  // A formation (re)taken: the rows, the reserve's places in them, the archers' companies
  // behind the deployed foot, the horse's squadrons; every block packs afresh.
  function _plan(S, fm) {
    S.fm = fm;
    S.cfg = _cfg(S.st, fm);
    const cfg = S.cfg, sp = BS().spacing(cfg.spacing), band = _bands(S);
    S.sx = sp.x; S.sy = sp.y; S.band = band;
    S.holdMin = V().standOff * BS().ctx().battleW;
    S.F = Math.floor(band.h / sp.y) + 1;
    // Once the player has set his cohorts (swap), they stand as he set them, special or not.
    const foot = S.co.inf.filter(_ok), O = S.plan.order;
    const R = O ? _rows(cfg, O.filter(c => foot.includes(c)).concat(foot.filter(c => !O.includes(c))), S.F, sp.y, S.plan.front - O.front, O.cuts)
      : _standRows(cfg, foot, S.F, sp.y, S.plan.front);
    S.line = R.length ? (O ? R[0].row : _lineOrder(R[0].row, cfg)) : [];
    S.lineD = R.length ? R[0].d : cfg.ranks;
    S.lineGapF = R.length ? R[0].gapF : 0;
    S.rows = R.slice(1).map(r => {
      const files = r.row.map(c => Math.max(_leastFiles(_men(c).length, r.d), Math.ceil(_men(c).length / r.d)));
      const span = files.reduce((a, b) => a + b, 0) + r.gapF * (r.row.length - 1);
      let j = 0;
      r.row.forEach((c, i) => {
        c._lYs = Array.from({ length: files[i] }, (x, q) => band.c - (span - 1) * sp.y / 2 + (j + q) * sp.y);
        c._lMen = _men(c).length;
        j += files[i] + r.gapF;
      });
      return r.row;
    });
    S.allot = null;
    S.holes = [];
    S.line0 = null;
    S.co.inf.forEach(c => { c._lFiles = null; c._lFwd = null; });
    // The deployed foot, to set the archers behind it.
    _foot(S, false, null, null);
    const all = S.files.concat(S.rowFiles), front = S.dir * BS().infantryFrontX(S.side);
    const rearFwd = all.length ? Math.min(...all.map(f => f.fwd - (f.n - 1) * S.sx)) : front;
    _archerPlan(S, rearFwd);
    _horsePlan(S);
    const horseBack = S.horse.length ? front - Math.max(...S.horse.map(tr => tr.back)) - Math.ceil(V().squadron.men / V().squadron.files) * BS().spacing('cav').x : Infinity;
    S.room = Math.max(0, Math.min(S.arcBack, rearFwd, horseBack) - S.dir * BS().sideEdgeX(S.side));
  }

  // ── Blocks: men in files, front to back ─────────────────────────────────────
  // Kept from tick to tick, so a man steps up in his own file as the man before him
  // falls; a file more than one man short takes the rearmost man of the fullest. A new
  // number of files deals the men out afresh, each to the file nearest his place, the
  // foremost first.
  function _pack(blk, men, files, dir) {
    if (!blk._lFiles || blk._lFiles.length !== files) {
      const byY = men.slice().sort((p, q) => p.y - q.y), per = Math.floor(byY.length / files), extra = byY.length % files;
      blk._lFiles = [];
      for (let j = 0, i = 0; j < files; j++) {
        const n = per + (j < extra ? 1 : 0);
        blk._lFiles.push(byY.slice(i, i + n).sort((p, q) => dir * (q.x - p.x)));
        i += n;
      }
      return blk._lFiles;
    }
    const keep = new Set(men), placed = new Set();
    blk._lFiles = blk._lFiles.map(f => f.filter(u => keep.has(u) && placed.add(u)));
    const shortest = () => blk._lFiles.reduce((m, f) => (f.length < m.length ? f : m));
    men.forEach(u => { if (!placed.has(u)) shortest().push(u); });   // a man a Rally turned back
    for (let guard = 0; guard < files; guard++) {
      let hi = blk._lFiles[0], lo = blk._lFiles[0];
      blk._lFiles.forEach(f => { if (f.length > hi.length) hi = f; if (f.length < lo.length) lo = f; });
      if (hi.length - lo.length <= 1) break;
      lo.push(hi.pop());
    }
    return blk._lFiles;
  }

  // ── The foot ────────────────────────────────────────────────────────────────
  // The line's own shape, in forwardness from its base: the Wedge's arrow, the Crescent's bow.
  function _shape(S, y) {
    const cfg = S.cfg, t = Math.abs(y - S.band.c);
    if (cfg.arrow) return -cfg.arrow * t;
    if (cfg.bow) return -cfg.bow * Math.min(1, t / (S.band.h / 2)) ** 2;
    return 0;
  }
  // The share of a formation's own give at y: all of it at the centre of the line, none on
  // its wings, for a centre give (the Crescent's); all of it everywhere otherwise.
  function _giveShare(S, y) {
    const g = S.cfg.give;
    if (!g) return 0;
    if (!g.centre) return 1;
    const t = Math.abs(y - S.band.c) / (S.band.h / 2) / 0.75;
    return Math.max(0, 1 - t * t);
  }

  // The line's files: before contact each cohort as deep as the plan made it, with its
  // intervals; in the fight the intervals close and the cohorts share the line by their men,
  // the line as long as its men at `ranks` fill — the band, and any end a reserve was sent to
  // lengthen. The phalanx: its pike block, first heavy cohort to last, stands at its own depth at
  // the middle of the band whatever its flanks do, the light troops `lightRanks` deep out from each
  // side of it (deeper only where that side's room runs out), so they close in on it as they fall.
  function _allot(S, fighting) {
    const cfg = S.cfg, sy = S.sy, men = S.line.map(c => _men(c).length);
    const key = (fighting ? 'f' : 'd') + S.line.map(c => c.id).join(',') + '|' + S.ext.top + ',' + S.ext.bottom;
    if (S.allot && S.allot.key === key && S.line.every((c, i) => men[i] >= 0.8 * (c._lMen || 0))) return;
    const F = S.F + S.ext.top + S.ext.bottom, total = men.reduce((a, b) => a + b, 0);
    let files, gapF;
    if (fighting) {
      gapF = 0;
      const T = Math.min(F, Math.max(1, Math.ceil(total / cfg.ranks)));
      let cum = 0;
      files = men.map(n => { const f = Math.round((cum + n) * T / Math.max(1, total)) - Math.round(cum * T / Math.max(1, total)); cum += n; return Math.max(1, f, _leastFiles(n, cfg.ranksMax)); });
      // (What the small cohorts took, from the widest.)
      for (let over = files.reduce((a, b) => a + b, 0) - T; over > 0; over--) {
        const w = files.indexOf(Math.max(...files));
        if (files[w] <= 2) break;
        files[w]--;
      }
    } else {
      gapF = S.lineGapF;
      files = men.map(n => Math.max(1, _leastFiles(n, S.lineD), Math.ceil(n / S.lineD)));
    }
    let c0 = S.band.c + (S.ext.bottom - S.ext.top) * sy / 2;
    if (cfg.heavyRanks) {
      files = S.line.map((c, i) => Math.max(1, _leastFiles(men[i], cfg.lightRanksMax), Math.ceil(men[i] / (c.kind === 'heavy' ? cfg.heavyRanks : cfg.lightRanks))));
      const kinds = S.line.map(c => c.kind), i0 = Math.max(0, kinds.indexOf('heavy')), i1 = kinds.includes('heavy') ? kinds.lastIndexOf('heavy') : kinds.length - 1;
      const run = (a, b) => files.slice(a, b).reduce((n, f) => n + f + gapF, 0);
      const room = (S.F - (run(i0, i1 + 1) - gapF)) / 2;
      const squeeze = (a, b, r) => {
        const need = run(a, b);
        if (need > r) for (let i = a; i < b; i++) files[i] = Math.max(1, _leastFiles(men[i], cfg.lightRanksMax), Math.floor(files[i] * r / need));
      };
      squeeze(0, i0, Math.floor(room) + S.ext.top);
      squeeze(i1 + 1, S.line.length, Math.floor(room) + S.ext.bottom);
      c0 = S.band.c + (run(i1 + 1, S.line.length) - run(0, i0)) * sy / 2;
    }
    const span = files.reduce((a, b) => a + b, 0) + gapF * (S.line.length - 1);
    let j = 0;
    S.line.forEach((c, i) => {
      c._lYs = Array.from({ length: files[i] }, (x, q) => c0 - (span - 1) * sy / 2 + (j + q) * sy);
      c._lMen = men[i];
      j += files[i] + gapF;
    });
    S.allot = { key };
  }

  // Where the line's files and the reserve's blocks stand this tick: S.files ({ y, fwd, n })
  // and S.rowFiles, in forwardness (dir · x). `foe`: the enemy's foremost man, file by file
  // (forwardness on his side), and `ends`: his line's top and bottom (_front).
  function _foot(S, fighting, foe, ends) {
    const cfg = S.cfg, V0 = V(), dir = S.dir, sx = S.sx, base = dir * BS().infantryFrontX(S.side);
    const bendK = cfg.stiff != null ? cfg.stiff : 1, step = cfg.step != null ? cfg.step : V0.reach;
    const hookMax = cfg.hookMax || V0.hookMax, giveAt = II.battleSim && II.battleSim.giveAt;
    _allot(S, fighting);
    S.files = [];
    S.line.forEach((c, i) => {
      const fl = _pack(c, _men(c), c._lYs.length, dir);
      const rag = fighting ? 0 : (cfg.ragged || 0) * _hash(c.id * 7 + 3);
      c._lYs.forEach((y, q) => {
        const gw = _giveShare(S, y);
        const slot = base + _shape(S, y) - S.give * gw - rag;
        let fwd = slot, hook = 0, pull = 0, free = false;
        if (fighting && foe) {
          const k = Math.round(y / _FILE);
          const e = foe.has(k) ? foe.get(k) : Math.max(foe.has(k - 1) ? foe.get(k - 1) : -Infinity, foe.has(k + 1) ? foe.get(k + 1) : -Infinity);
          if (isFinite(e)) {
            // (A stretch drawing back by design — the Crescent's centre — doesn't step up: the
            // enemy follows.)
            if (!(S.give > 0 && gw > 0.05)) fwd = Math.max(slot, Math.min(slot + step, -e - V0.gap));
          } else {
            free = true;
            if (ends && (y < ends.y0 || y > ends.y1)) {
              // Past the end of the enemy's foot: hold, or wheel round it as far as it stands beyond.
              const end = y < ends.y0 ? 'top' : 'bottom';
              if (S.wrap[end] || cfg.hookMax) {
                const past = end === 'top' ? ends.y0 - y : y - ends.y1;
                hook = Math.min(hookMax, past);
                pull = (end === 'top' ? past : -past) * V0.hookClose;
              }
            }
          }
          if (giveAt) fwd -= giveAt(S.side, y) * bendK;
        }
        S.files.push({ y, fwd, n: fl[q].length, men: fl[q], c, hook, pull, free });
      });
    });
    // A file with no man before it — past the enemy's end, or where his cohort has gone — stands level
    // with the nearest that has one, and a wheel pivots there: none walks back to where it began, in
    // the middle of the fight. With no man before any of them, the line stays where it got to.
    [S.files, S.files.slice().reverse()].forEach(list => {
      let at = null;
      list.forEach(f => {
        if (!f.free) at = f.fwd;
        else if (at != null) f.fwd = at + f.hook;
      });
    });
    if (fighting && foe) {
      const facing = S.files.filter(f => !f.free);
      if (facing.length) S.heldFwd = facing.reduce((a, f) => a + f.fwd, 0) / facing.length;
      else if (S.heldFwd != null) S.files.forEach(f => { f.fwd = S.heldFwd + f.hook; });
    }
    // The reserve, row by row: each cohort a block, set a gap behind the rearmost men of the row ahead
    // across its own height as the army deploys. In the fight it keeps that ground whatever the line
    // does, until the stretch ahead of it (on its average: a straggling file is nothing) comes back
    // onto it; then it gives what it must, and doesn't walk forward again. It moves up only when sent.
    S.rowFiles = [];
    let ahead = S.files;
    S.rows.forEach(row => {
      const these = [];
      row.forEach(c => {
        const men = _men(c);
        if (!c._lYs || men.length < 0.6 * (c._lMen || 0)) {
          // (Where its men are — a cohort a Rally turned may stand far off — within the band.)
          const d = Math.max(cfg.ranks, S.lineD), n = Math.max(1, _leastFiles(men.length, d), Math.ceil(men.length / d)), half = S.band.h / 2;
          const y0 = Math.max(S.band.c - half, Math.min(S.band.c + half - (n - 1) * S.sy, _midY(c) - (n - 1) * S.sy / 2));
          c._lYs = Array.from({ length: n }, (x, q) => y0 + q * S.sy);
          c._lMen = men.length;
        }
        const fl = _pack(c, men, c._lYs.length, dir);
        const ya = c._lYs[0] - S.sy, yb = c._lYs[c._lYs.length - 1] + S.sy;
        let over = ahead.filter(f => f.y >= ya && f.y <= yb);
        if (!over.length && ahead.length) over = [ahead.reduce((m, f) => (Math.abs(f.y - c._lYs[0]) < Math.abs(m.y - c._lYs[0]) ? f : m))];
        const backs = over.map(f => f.fwd - (f.n - 1) * sx);
        const gap = sx + (cfg.rowGap || cfg.gapX + (ahead === S.files ? V0.reserveGap : 0));
        const stands = fighting && c._lFwd != null;
        const rear = !backs.length ? base : stands ? backs.reduce((a, b) => a + b, 0) / backs.length : Math.min(...backs);
        const fwd = c._lFwd = stands ? Math.min(c._lFwd, rear - gap) : rear - gap;
        c._lYs.forEach((y, q) => these.push({ y, fwd, n: fl[q].length, men: fl[q], c }));
      });
      S.rowFiles.push(...these);
      if (these.length) ahead = these;
    });
  }
  function _midY(c) {
    if (c._lYs && c._lYs.length) return (c._lYs[0] + c._lYs[c._lYs.length - 1]) / 2;
    const men = _men(c);
    return men.length ? men.reduce((a, u) => a + u.y, 0) / men.length : 0;
  }

  // Who stands in the line. A cohort broken, fallen or relieved leaves it; the reserve keeps
  // its standing cohorts, and takes back a relieved one or one a Rally turned. In the fight a
  // relieved cohort's place is taken by the nearest reserve — and a broken one's too while
  // `fillBreaks`. Otherwise a cohort that has gone leaves a hole (S.holes), the Gap moment's
  // (battle-sim-moments.js), until it is filled; and so does a line down to `thin` of the men it
  // deployed, every `joinEvery` ticks at most, at its end with the most open ground. The reserve goes in by order.
  function _membership(S, fighting) {
    const gone = [];
    S.line = S.line.filter((c, i) => {
      if (_ok(c) && !c._v2Rest) return true;
      // (A relieved cohort's place goes to the kind the player chose, rest's.)
      const fl = (S.files || []).filter(f => f.c === c);
      gone.push({ at: i, y: _midY(c), relieved: _ok(c) && c._v2Rest, kind: c._v2RestKind || null,
        x: fl.length ? S.dir * Math.max(...fl.map(f => f.fwd)) : BS().infantryFrontX(S.side) });
      c._v2RestKind = null;
      return false;
    });
    S.rows = S.rows.map(r => r.filter(_ok));
    S.co.inf.forEach(c => {
      if (_ok(c) && !S.line.includes(c) && !S.rows.some(r => r.includes(c))) {
        if (!S.rows.length) S.rows.push([]);
        S.rows[0].push(c);
        c._lYs = null;
        c._lFwd = null;
      }
    });
    if (!fighting) return;
    // (A line still as deep as it can stand has no gap: it closes up, and the reserve keeps its men for when it does.)
    const lineMen = S.line.reduce((a, c) => a + _men(c).length, 0), full = lineMen >= (S.F + S.ext.top + S.ext.bottom) * S.cfg.ranksMax;
    gone.forEach(g => {
      if (!g.relieved && !V().fillBreaks) { if (!full) S.holes.push({ id: ++S.holeIds, x: g.x, y: g.y }); return; }
      const c = (g.kind && _nearestReserve(S, g.y, g.kind)) || _nearestReserve(S, g.y);
      if (c) _join(S, c, Math.min(g.at, S.line.length));
    });
    const men = S.line.reduce((a, c) => a + _men(c).length, 0);
    if (S.line0 == null) S.line0 = men;
    if (!full && !S.holes.length && S.ticks - S.joinAt >= V().joinEvery && men < S.line0 * V().thin) {
      const ys = S.line.flatMap(c => c._lYs || []), top = ys.length ? Math.min(...ys) : S.band.c, bottom = ys.length ? Math.max(...ys) : S.band.c;
      const y = top - (S.band.c - S.band.h / 2) >= S.band.c + S.band.h / 2 - bottom ? top : bottom;
      const front = S.files && S.files.length ? Math.max(...S.files.map(f => f.fwd)) : S.dir * BS().infantryFrontX(S.side);
      S.holes.push({ id: ++S.holeIds, x: S.dir * front, y });
      S.joinAt = S.ticks;
    }
  }
  // A reserve cohort's kind, for choosing which goes (battle-sim-moments.js): a people's special by
  // its id, else its class ('heavy' | 'light').
  const _kindOf = c => (c.figs && c.figs.length && c.figs[0].special) || c.kind;
  function _nearestReserve(S, y, kind) {
    let best = null, score = Infinity;
    S.rows.forEach((row, k) => row.forEach(c => {
      if (c._v2Rest || (kind && _kindOf(c) !== kind)) return;
      const s = k * 1e4 + Math.abs(_midY(c) - y);
      if (s < score) { score = s; best = c; }
    }));
    return best;
  }
  // (Only in the fight: a Pila armed throws as the cohort comes up — battle-sim-stratagems.js.)
  function _join(S, c, at) {
    S.rows = S.rows.map(r => r.filter(x => x !== c));
    S.line.splice(at, 0, c);
    if (II.battleSim && II.battleSim.stratJoin) II.battleSim.stratJoin(S.side, c);
  }

  // ── The horse and the archers ───────────────────────────────────────────────
  // The horse: a wing in each of the side's wing bands (cavalry cohorts alternate wings, as battle-formation
  // deals them — or all of them on the wing the plan masses them on: each rider's _fWing is the
  // wing he stands on, for the Horse answer), in squadrons of `squadron.men` at most `squadron.files` across — as many
  // stacked as the band holds, the rest in rows behind — so none stands as a long column. Its
  // front level with the line's end.
  // A side's squadrons on each wing, in order: as the player set them (`S.plan.wings`, battle-sim-
  // setup.js), else by the plan's horse — alternating, or all on the wing it masses them on.
  function _wingLists(S) {
    const h = S.plan.horse, W = S.plan.wings;
    if (!W) return [0, 1].map(wi => S.co.cav.filter((c, i) => (h === 'top' ? wi === 0 : h === 'bottom' ? wi === 1 : i % 2 === wi)));
    const out = W.map(list => list.filter(c => S.co.cav.includes(c)));
    S.co.cav.forEach(c => { if (!out[0].includes(c) && !out[1].includes(c)) out[out[0].length <= out[1].length ? 0 : 1].push(c); });
    return out;
  }
  function _horsePlan(S) {
    const Q = V().squadron, sp = BS().spacing('cav');
    S.horse = [];
    if (!S.wings) return;
    const lists = _wingLists(S);
    S.wings.forEach((w, wi) => {
      const list = lists[wi];
      list.forEach(c => c.figs.forEach(u => { u._fWing = wi; }));
      const fit = Math.max(1, Math.floor((w[1] - w[0] - sp.y) / sp.y) + 1), files = Math.min(Q.files, fit);
      const perCol = Math.max(1, Math.floor((fit + 1) / (files + 1)));
      const troops = [];
      list.forEach(c => {
        const k = Math.max(1, Math.ceil(c.figs.length / Q.men));
        for (let t = 0; t < k; t++) troops.push({ c, t, k, id: c.id * 10 + t });
      });
      const cols = Math.min(perCol, troops.length), used = cols * (files + 1) - 1;
      const top = (w[0] + w[1]) / 2 - (used - 1) * sp.y / 2, ranks = Math.ceil(Q.men / files);
      const yEnd = wi ? S.band.c + S.band.h / 2 : S.band.c - S.band.h / 2;
      troops.forEach((tr, i) => {
        tr.files = files;
        tr.y0 = top + (i % cols) * (files + 1) * sp.y;
        tr.back = Math.floor(i / cols) * (ranks * sp.x + Q.gap);
        tr.yEnd = yEnd;
        tr.wing = wi;
      });
      S.horse.push(...troops);
    });
  }
  // The archers: companies (the style's archer cohorts) as deep as the style lets them stand,
  // `archers.gap` behind the foot's rearmost men — as many abreast as the foot's height holds, two
  // at the least, `interval` files apart, the rest a row behind (from three abreast, in those gaps: a
  // checkerboard). Stepped in as far as the field's edge needs, held back before the charge.
  const _arcAbreast = (F, widest, interval) => Math.max(2, Math.floor((F + interval) / (widest + interval)));
  const _arcRow = (per, row) => (row % 2 && per > 2 ? per - 1 : per);
  function _archerPlan(S, rearFwd) {
    const A = V().archers, sp = BS().spacing(S.cfg.arcSpacing), d = S.cfg.arcRanksMax || 5;
    const cos = S.co.arc, files = cos.map(c => Math.max(1, Math.ceil(c.figs.length / d)));
    const F = Math.floor(S.band.h / sp.y) + 1, widest = files.length ? Math.max(...files) : 1;
    const per = _arcAbreast(F, widest, A.interval);
    S.arc = [];
    let rows = 0;
    for (let i = 0; i < cos.length; rows++) {
      const take = Math.min(cos.length - i, _arcRow(per, rows));
      const span = files.slice(i, i + take).reduce((a, b) => a + b, 0) + A.interval * (take - 1);
      let y = S.band.c - (span - 1) * sp.y / 2;
      for (let k = i; k < i + take; k++) {
        S.arc.push({ c: cos[k], files: files[k], y0: y, row: rows });
        y += (files[k] + A.interval) * sp.y;
      }
      i += take;
    }
    const rowDepth = d * sp.x + A.rowGap, depth = rows ? rows * rowDepth - A.rowGap : 0;
    const edge = S.dir * BS().sideEdgeX(S.side) + S.holdMin;
    let front = rearFwd - sp.x - A.gap;
    if (front - depth < edge) front = Math.min(rearFwd - sp.x - 24, edge + depth);
    S.arcFront = front;
    S.arcRow = rowDepth;
    S.arcSp = sp;
    S.arcBack = cos.length ? front - depth : Infinity;
  }

  // ── Every figure's place ────────────────────────────────────────────────────
  const _set = (u, x, y, depth) => { u._lX = x; u._lY = y; u._lD = depth; };
  function _place(S, fighting, foe, ends) {
    const dir = S.dir, sc = S.cfg.scatter || 0;
    _foot(S, fighting, foe, ends);
    const lineFront = S.files.length ? Math.max(...S.files.map(f => f.fwd)) : dir * BS().infantryFrontX(S.side);
    const put = f => f.men.forEach((u, r) => {
      u._fRank = r;
      u._fPitch = S.sx;
      u._fHook = f.hook || 0;   // how far his file has wheeled round the enemy's end (the wrap's blow, shock and break chance read it)
      _set(u, dir * (f.fwd - r * S.sx) + (sc ? u._fSx * sc : 0), f.y + (f.pull || 0) + (sc ? u._fSy * sc : 0), lineFront - (f.fwd - r * S.sx));
    });
    S.files.forEach(put);
    S.rowFiles.forEach(put);
    // The horse: each troop its men by their order, file across, rank behind.
    const csp = BS().spacing('cav'), Q = V().squadron;
    const byCo = new Map();
    S.horse.forEach(tr => { if (!byCo.has(tr.c)) byCo.set(tr.c, []); byCo.get(tr.c).push(tr); });
    byCo.forEach((trs, c) => {
      const men = _men(c), per = Math.ceil(men.length / trs.length);
      trs.forEach((tr, t) => {
        const front = S.dir * BS().infantryFrontX(S.side) + _shape(S, tr.yEnd) - tr.back;
        men.slice(t * per, (t + 1) * per).forEach((u, m) => {
          const r = Math.floor(m / tr.files);
          _set(u, dir * (front - r * csp.x), tr.y0 + (m % tr.files) * csp.y, tr.back + r * csp.x);
        });
      });
    });
    // A people's beasts that lead the line (battle-formation.js `front`) stand as its plan
    // stands them; their places hold only until the charge cycle takes them.
    (S.co.front || []).forEach(c => _men(c).forEach(u => {
      const t = II.battleFormation.target(u);
      _set(u, t.x, t.y, 0);
    }));
    // The archers: their companies where the plan set them — drawn back as far as a formation
    // gives ground, so the line never walks into them.
    S.arc.forEach(a => {
      const men = _men(a.c), front = S.arcFront - S.give - a.row * S.arcRow;
      men.forEach((u, m) => {
        const r = Math.floor(m / a.files);
        _set(u, dir * (front - r * S.arcSp.x), a.y0 + (m % a.files) * S.arcSp.y, S.arcFront - (front - r * S.arcSp.x));
      });
    });
  }

  // Each side's foremost foot, file by file (forwardness on its own side), and its top and
  // bottom — what the other side's line steps up to and wheels round. While its line stands that
  // is the line, as the Overlap mark reads it: the reserve comes into reach by a Wrap, or once the line has gone.
  function _front(side) {
    const dir = side === 'a' ? 1 : -1, fore = new Map(), line = _L[side].line.flatMap(c => _men(c));
    let y0 = Infinity, y1 = -Infinity;
    (line.length ? line : BS().ctx().formFigs[side].inf || []).forEach(u => {
      if (!_standing(u)) return;
      const k = Math.round(u.y / _FILE), f = dir * u.x;
      if (!fore.has(k) || f > fore.get(k)) fore.set(k, f);
      if (u.y < y0) y0 = u.y;
      if (u.y > y1) y1 = u.y;
    });
    return { fore, ends: isFinite(y0) ? { y0: y0 - _FILE, y1: y1 + _FILE } : null };
  }
  // The enemy's ends as a side's wheel reads them: moving no faster than `endEase` px a tick, so a cohort
  // breaking at his end doesn't yank the files that stood past it.
  function _easedEnds(S, ends) {
    if (!ends) return null;
    const A = S.endsAt || (S.endsAt = { y0: ends.y0, y1: ends.y1 }), r = V().endEase;
    A.y0 += Math.max(-r, Math.min(r, ends.y0 - A.y0));
    A.y1 += Math.max(-r, Math.min(r, ends.y1 - A.y1));
    return A;
  }

  // ── The camera's questions (battle-spawn.js chooseBattleView, while v2 runs) ──
  /** The wing height (share of the field) a side's horse needs: `squadron.stack` squadrons
   *  stacked — fewer if a wing has fewer, and short of one only the files its riders fill
   *  `squadron.ranks` deep — or 0 without horse. */
  function wingNeed(side) {
    const c = BS().ctx(), co = II.battleFormation.sideCohorts(side), Q = V().squadron;
    const men = co.cav.reduce((a, k) => a + _count(k), 0);
    if (!men) return 0;
    const wing = Math.ceil(men / 2), stack = Math.min(Q.stack, Math.ceil(wing / Q.men));
    const files = wing < Q.men ? Math.max(2, Math.min(Q.files, Math.ceil(wing / Q.ranks))) : Q.files;
    return (stack * (files + 1) - 0.5) * BS().spacing('cav').y / Math.max(1, c.fieldH);
  }
  /** How well a side fits the view the camera tries: 1 when its deepest formation, its archers
   *  and its horse (on both wings) stand within its half with `standOff` of the field to hold
   *  back before the charge; less, as far as they don't, and less again (below the camera's
   *  good-enough) where a wing can't stack its squadrons and would stand as a column. */
  function fit(side) {
    const c = BS().ctx(), co = II.battleFormation.sideCohorts(side), Q = V().squadron, A = V().archers;
    const S = { side, co }, band = _bands(S), dir = side === 'a' ? 1 : -1;
    const room = dir * (BS().infantryFrontX(side) - BS().sideEdgeX(side)) - c.battleW * V().standOff;
    let foot = 0, line = 1;
    ((II.flavour && II.flavour.formations(c.styleFid && c.styleFid[side])) || ['standard']).forEach(fm => {
      const cfg = _cfg(co.style, fm), sp = BS().spacing(cfg.spacing), F = Math.floor(band.h / sp.y) + 1;
      let d = cfg.arrow ? cfg.arrow * band.h / 2 : cfg.bow || 0;
      const men = co.inf.filter(k => _count(k) > 0), rows = _standRows(cfg, men, F, sp.y, 0);
      rows.forEach((r, i) => { d += r.d * sp.x + (i ? sp.x + (cfg.rowGap || cfg.gapX + (i === 1 ? V().reserveGap : 0)) : 0); });
      foot = Math.max(foot, d);
      if (fm === 'standard' && rows.length) line = _lineFit(cfg, rows, F, men.filter(k => !k.reserve).length || men.length);
    });
    const asp = BS().spacing(co.style.arcSpacing || 'arc'), ad = co.style.arcRanksMax || 5;
    const af = co.arc.map(k => Math.ceil(_count(k) / ad)).filter(n => n > 0), aF = Math.floor(band.h / asp.y) + 1;
    const per = af.length ? _arcAbreast(aF, Math.max(...af), A.interval) : 1;
    let arcRows = 0;
    for (let i = 0; i < af.length; arcRows++) i += _arcRow(per, arcRows);
    // (The archers' clear ground counted at its least: they step in when room is short.)
    const arc = arcRows ? 24 + asp.x + arcRows * (ad * asp.x + A.rowGap) - A.rowGap : 0;
    const men = co.cav.reduce((a, k) => a + _count(k), 0);
    let horse = 0, column = 1;
    if (men && S.wings) {
      const csp = BS().spacing('cav'), w = S.wings[0], fitF = Math.max(1, Math.floor((w[1] - w[0] - csp.y) / csp.y) + 1);
      const files = Math.min(Q.files, fitF), stack = Math.max(1, Math.floor((fitF + 1) / (files + 1)));
      const troops = Math.ceil(Math.ceil(men / 2) / Q.men);
      horse = Math.ceil(troops / Math.min(stack, troops)) * (Math.ceil(Q.men / files) * csp.x + Q.gap);
      if (stack < Math.min(Q.stack, troops)) column = 0.9;
    }
    const need = Math.max(foot + arc, horse);
    return column * line * (need <= room ? 1 : Math.max(0.5, 0.97 * room / Math.max(1, need)));
  }
  // How well a side's Line stands in this view: the band has room for 2 to 4 of its cohorts abreast (all of them if
  // it has fewer) and no row stands much past ranksMax. 1 if so; less, as far as not, so the camera rises and then
  // pulls back for it: a band the horse has squeezed stood the foot in long thin rows (B22). The room is
  // asked at the depth of a line (a shallow style's own, or 7, a quarter over), and a band within a
  // fifth of it passes, so one that was never squeezed keeps its view (a changed view changes who wins).
  const _LINE_SLACK = 1.25, _LINE_PASS = 0.8;
  function _lineFit(cfg, rows, F, n) {
    const want = Math.min(n, Math.max(2, Math.min(4, Math.ceil(n / cfg.lines))));
    const deep = Math.max(cfg.ranksMax, 7) * _LINE_SLACK;
    const first = rows.reduce((a, r) => a.concat(r.row), []).slice(0, want);
    const files = first.reduce((a, c) => a + Math.ceil(_count(c) / deep), 0) + first.length - 1;
    const deepest = rows.reduce((m, r) => Math.max(m, r.d), 0);
    const k = Math.min(F / Math.max(1, files), cfg.ranksMax * _LINE_SLACK / Math.max(1, deepest));
    return k >= _LINE_PASS ? 1 : 0.97 * k;
  }

  // ── The engine's calls (battle.js) ──────────────────────────────────────────
  /** After battle-formation.js has deployed (its cohorts and seeds): every figure's place
   *  on the line, its spawn against its own edge. */
  function deploy(lists) {
    _L = {};
    let id = 0;
    ['a', 'd'].forEach(side => {
      const co = II.battleFormation.sideCohorts(side);
      co.inf.concat(co.arc, co.cav, co.front || []).forEach(c => { c.id = id++; c._lFiles = null; c._lYs = null; c._lMen = 0; c._v2Rest = false; });
      const S = _L[side] = { side, dir: side === 'a' ? 1 : -1, co, st: co.style, ticks: 0, joinAt: -Infinity, give: 0, holes: [], holeIds: 0,
        plan: { front: 0, horse: 'both' },
        ext: { top: 0, bottom: 0 }, wrap: { top: false, bottom: false } };
      _plan(S, 'standard');
      S.hold = Math.max(S.holdMin, Math.min(II.battleFormation.preShift(side), S.room));
      _place(S, false, null, null);
      Object.values(lists[side]).forEach(figs => figs.forEach(u => {
        if (u._lX == null) return;
        u.targetX = u._lX;
        u.targetY = u.y = u._lY;
        u.x = u._lX - S.dir * S.room;
      }));
    });
  }

  /** Once per sim tick, before any target is read: `o` { a, d } each side's formation,
   *  `fighting`. */
  function tick(o) {
    if (!_L) return;
    const fighting = !!(o && o.fighting);
    const F = fighting ? { a: _front('a'), d: _front('d') } : null;
    ['a', 'd'].forEach(side => {
      const S = _L[side], fm = (o && o[side]) || 'standard';
      if (fm !== S.fm) _plan(S, fm);
      S.ticks++;
      // A formation's own give grows `rate` a tick while the lines fight; any other takes the
      // ground back at half a px a tick.
      S.give = fighting && S.cfg.give ? Math.min(S.cfg.give.max, S.give + S.cfg.give.rate) : Math.max(0, S.give - 0.5);
      _membership(S, fighting);
      const foe = F && F[side === 'a' ? 'd' : 'a'];
      _place(S, fighting, foe && foe.fore, foe && _easedEnds(S, foe.ends));
    });
  }

  /** A figure's place: { x, y, depth } — depth, how far it stands behind its group's front
   *  (battle.js moves a horse wing's front by it). */
  function target(u) {
    return u._lX != null ? { x: u._lX, y: u._lY, depth: u._lD || 0 } : { x: u.x, y: u.y, depth: 0 };
  }

  /** How far a side holds back from its places before the charge: battle-formation.js's stand-off as it
   *  deployed, no further than its rearmost men's room to the edge but never less than
   *  `standOff` of the field — and the same whatever plan it takes after, so a plan never
   *  marches the army (a rear that won't fit stands at the edge, battle.js). */
  function preShift(side) {
    return _L ? _L[side].hold : II.battleFormation.preShift(side);
  }

  /** Every cohort of a side still on the field, and whether it stands in the line
   *  (battle-morale.js breaking, battle-sim.js nerve, battle-sim-moments.js the line). */
  function cohorts(side) {
    if (!_L) return [];
    const S = _L[side], out = [];
    // (A people's beasts that lead the line are no horse: no wing's, no rider a wing rides at.)
    [['inf', S.co.inf], ['arc', S.co.arc], ['cav', S.co.cav], ['beast', S.co.front || []]].forEach(([cls, list]) => list.forEach(c => {
      if (!_ok(c)) return;
      out.push({ co: c, cls, figs: c.figs, front: cls === 'inf' && S.line.includes(c) });
    }));
    return out;
  }

  // ── The moments' answers (battle-sim-moments.js) ────────────────────────────
  /** The side's reserve: foot cohorts out of the line, not being relieved. */
  function reserves(side) {
    return _L ? [].concat(..._L[side].rows).filter(c => _ok(c) && !c._v2Rest) : [];
  }
  /** Lengthen the line at `end` ('top' | 'bottom'): the reserve cohort nearest it joins
   *  there, the line longer by its files — as far as the field allows, and `extendMax` of the
   *  band at each end in all (past that it feeds the end: the AI answers every Lapped, and its
   *  line grew to the field's edges — a Wedge's arms into long diagonals). Returns the
   *  cohort, or null. */
  function extend(side, end, kind) {
    if (!_L) return null;
    const S = _L[side], ys = S.line.flatMap(c => c._lYs || []);
    if (!ys.length) return null;
    const yEnd = end === 'top' ? Math.min(...ys) : Math.max(...ys), c = _nearestReserve(S, yEnd, kind);
    if (!c) return null;
    const c2 = BS().ctx(), room = end === 'top' ? (yEnd - c2.fieldTop) / S.sy : (c2.fieldBottom - yEnd) / S.sy;
    const cap = Math.round(S.F * V().extendMax) - S.ext[end];
    S.ext[end] += Math.max(0, Math.min(Math.ceil(_men(c).length / S.cfg.ranks), Math.floor(room) - 1, cap));
    _join(S, c, end === 'top' ? 0 : S.line.length);
    return c;
  }
  /** The holes in a side's line, oldest first: [{ id, x, y }], where a front cohort broke or fell. */
  function holes(side) { return _L ? _L[side].holes : []; }
  /** Fill a hole: the nearest reserve cohort (of `kind`, if given) joins the line there. */
  function fillHole(side, hole, kind) {
    if (!_L) return false;
    const S = _L[side], i = S.holes.indexOf(hole), c = i < 0 ? null : _nearestReserve(S, hole.y, kind);
    if (!c) return false;
    S.holes.splice(i, 1);
    const at = S.line.findIndex(l => _midY(l) > hole.y);
    _join(S, c, at < 0 ? S.line.length : at);
    return true;
  }
  /** Relieve a cohort: it leaves the line for the reserve to get its nerve back
   *  (battle-sim-combat.js clears _v2Rest), and the nearest reserve — of `kind`, if given — takes
   *  its place. */
  function rest(side, c, kind) {
    if (!_L || !_L[side].line.includes(c)) return false;
    c._v2Rest = true;
    c._v2RestKind = kind || null;
    return true;
  }
  /** The kinds in a side's reserve, [{ kind, n }]: its heavy, its light, then a people's specials. */
  function reserveKinds(side) {
    const n = new Map();
    reserves(side).forEach(c => { const k = _kindOf(c); n.set(k, (n.get(k) || 0) + 1); });
    const rank = k => (k === 'heavy' ? 0 : k === 'light' ? 1 : 2);
    return [...n].map(([kind, k]) => ({ kind, n: k })).sort((p, q) => rank(p.kind) - rank(q.kind));
  }
  /** The cohort a reserve answer of `kind` would send (battle-sim-ui.js outlines it): to an end
   *  ({ end }), into a breaking cohort's place ({ co }), or into a hole ({ y }). */
  function nextReserve(side, kind, at) {
    if (!_L) return null;
    const S = _L[side];
    if (at.co) return _nearestReserve(S, _midY(at.co), kind);
    if (at.y != null) return _nearestReserve(S, at.y, kind);
    const ys = S.line.flatMap(c => c._lYs || []);
    return ys.length ? _nearestReserve(S, at.end === 'top' ? Math.min(...ys) : Math.max(...ys), kind) : null;
  }
  // ── The plan before the charge (battle-sim-ui.js, battle-sim-ai.js) ──────────
  /** A side's plan: { fm — its formation, front — 1 Wide | 0 Even | -1 Deep (a cohort more in
   *  the line, the style's own, one fewer), horse — 'both' | 'top' | 'bottom' (massed). */
  function plan(side) { return _L ? Object.assign({ fm: _L[side].fm }, _L[side].plan) : null; }
  /** Set some of it ({ front } and / or { horse }); the side takes its places afresh. Horse
   *  sent to the other wing are there at once — each rider moved as far as his place moved —
   *  rather than riding through the foot. */
  function setPlan(side, p) {
    if (!_L) return;
    const S = _L[side], horse = p.horse != null && (p.horse !== S.plan.horse || !!S.plan.wings);
    const was = horse ? new Map([].concat(...S.co.cav.map(c => c.figs)).map(u => [u, [u._lX, u._lY]])) : null;
    Object.assign(S.plan, p);
    if (p.horse != null) S.plan.wings = null;   // (a plan's horse over the wings set by hand)
    _plan(S, S.fm);
    if (!horse) return;
    _place(S, false, null, null);
    was.forEach(([x, y], u) => {
      if (!_standing(u) || x == null || u._lX == null) return;
      u.x += u._lX - x;
      u.y += u._lY - y;
      u.noLerp = true;
    });
  }
  /** Before the charge, two of a side's foot cohorts change places (battle-sim-setup.js): the line
   *  and the reserve, along the line, along a row. The side keeps that order from then on — each
   *  row as long as it stood — and its men walk to their new places. */
  function swap(side, a, b) {
    if (!_L || a === b) return false;
    const S = _L[side], rows = [S.line].concat(S.rows), order = [].concat(...rows);
    const i = order.indexOf(a), j = order.indexOf(b);
    if (i < 0 || j < 0) return false;
    order[i] = b; order[j] = a;
    order.cuts = S.plan.order ? S.plan.order.cuts : rows.map(r => r.length);
    order.front = S.plan.order ? S.plan.order.front : S.plan.front;
    S.plan.order = order;
    _plan(S, S.fm);
    return true;
  }
  /** Before the charge, the player's horse set by hand (battle-sim-setup.js): `to` a squadron to
   *  change with — the other wing's, or its own wing's place — or a wing (0 the top, 1 the bottom)
   *  to join at its end. Kept from then on; riders who change wing are there at once (as the plan's
   *  Horse moved them), not riding through the foot; along a wing they ride. */
  function setHorse(side, co, to) {
    if (!_L) return false;
    const S = _L[side], W = _wingLists(S), wa = W[0].includes(co) ? 0 : W[1].includes(co) ? 1 : -1;
    if (wa < 0 || !S.wings) return false;
    if (typeof to === 'number') {
      if (to === wa) return false;
      W[wa].splice(W[wa].indexOf(co), 1);
      W[to].push(co);
    } else {
      const wb = W[0].includes(to) ? 0 : W[1].includes(to) ? 1 : -1;
      if (wb < 0 || to === co) return false;
      const i = W[wa].indexOf(co), j = W[wb].indexOf(to);
      W[wa][i] = to; W[wb][j] = co;
    }
    const was = new Map([].concat(...S.co.cav.map(c => c.figs)).map(u => [u, [u._lX, u._lY, u._fWing]]));
    S.plan.wings = W;
    _plan(S, S.fm);
    _place(S, false, null, null);
    was.forEach(([x, y, w], u) => {
      if (!_standing(u) || x == null || u._lX == null || u._fWing === w) return;
      u.x += u._lX - x;
      u.y += u._lY - y;
      u.noLerp = true;
    });
    return true;
  }
  /** A side's horse bands up and down the field (field px: [[top0, top1], [bottom0, bottom1]]), or
   *  null with no horse — where a squadron dragged to a wing stands. */
  function wingBands(side) { return _L && _L[side].wings ? _L[side].wings.map(w => w.slice()) : null; }
  /** Where a side's plan stands, for its marks (field px), where its men stand now (held back
   *  before the charge): `front` — its line's foremost man, at the line's top; `horse` — the
   *  foremost rider of the wing its horse stands on (the upper while both), at its top. */
  function planMarks(side) {
    if (!_L) return null;
    const S = _L[side], dir = S.dir, out = { front: null, horse: null };
    const at = men => ({ x: men.reduce((m, u) => (dir * u.x > dir * m.x ? u : m)).x, y: Math.min(...men.map(u => u.y)) });
    const foot = [].concat(...S.line.map(_men));
    if (foot.length) out.front = at(foot);
    const w = S.plan.horse === 'bottom' ? 1 : 0, riders = [].concat(...S.co.cav.map(_men)).filter(u => u._fWing === w);
    if (riders.length) out.horse = at(riders);
    return out;
  }
  /** The plan's choices that would change something: Wide while a cohort stands in reserve,
   *  Deep while the line holds more than one (at the style's own front); the horse's while
   *  there is horse. */
  function planChoices(side) {
    if (!_L) return { front: [], horse: [] };
    const S = _L[side], R = _standRows(S.cfg, S.co.inf.filter(_ok), S.F, S.sy, 0);
    const line = R.length ? R[0].row.length : 0, reserve = R.slice(1).reduce((a, r) => a + r.row.length, 0);
    return {
      front: ['1', '0', '-1'].filter(k => k === '0' || (k === '1' ? reserve > 0 && !S.cfg.heavyRanks : line > 1)),
      horse: S.co.cav.length ? ['both', 'top', 'bottom'] : [],
    };
  }

  /** An end ordered to wheel round the enemy's (Wrap), and whether it has been. */
  function wrap(side, end) { if (_L) _L[side].wrap[end] = true; }
  function wrapped(side, end) { return !!(_L && _L[side].wrap[end]); }

  II.battleLine = Object.assign(II.battleLine || {}, {
    deploy,
    wingNeed,
    fit,
    tick,
    target,
    preShift,
    cohorts,
    reserves,
    reserveKinds,
    nextReserve,
    reserveKind: _kindOf,
    canExtend: side => reserves(side).length > 0,
    extend,
    holes,
    fillHole,
    rest,
    wrap,
    wrapped,
    plan,
    setPlan,
    planMarks,
    swap,
    setHorse,
    wingBands,
    planChoices,
    active: () => !!_L,
    reset: () => { _L = null; },
  });
})();

;
// js/battle-sim.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-sim.js — battle engine v2 (docs/features/Implemented/battle-engine-v2.md §12): lines that
// bend. The lines (battle-line.js) move and draw the army; this decides
// who fights whom along them (battle-sim-combat.js) — each file fights the file before
// it, men wheeled round the end of a line strike its flank, a rider coming from behind
// strikes a man's back. Each cohort keeps its own nerve, and each stretch of a line gives
// ground while it loses its fight: the line bends there.
//
// The campaign's Simple field battles (battle-mode.js), and the sandbox's. Each blow is
// struck by battle.js's maths (the hooks). No DOM; combat rolls come from the battle's seeded rng. Constants:
// BATTLE_SIM_V2 (data-units-combat.js §13g).
//
// Load order: AFTER battle-formation.js and battle-morale.js, BEFORE battle-sim-combat.js.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  // aiFormation: the sandbox names the AI's (null: it chooses); scouted: the enemy's plan is
  // shown before the charge (the campaign's isHostScouted, Phase 4), and its stratagems;
  // stratagems: { a, d } — the sandbox names a side's list (battle-sim-stratagems.js; null: from
  // its sources); generals: false — the generals stand as drawn only (battle-sim-general.js off,
  // for measuring it).
  // (scouted: the campaign sets it for each attack, armies.js armyAttack.)
  const options = { aiFormation: null, scouted: true, stratagems: null, generals: true };
  let _S = null;   // the live battle: { o, cohorts, of (figure → cohort), stats }

  function reset() {
    _S = null;
    if (II.battleSim.aiResetAnswers) II.battleSim.aiResetAnswers();
    if (II.battleSim.genReset) II.battleSim.genReset();
    if (II.battleLine) II.battleLine.reset();
    if (II.battleSim.setSlow) II.battleSim.setSlow(false);
  }
  function active() { return !!_S; }

  /** At the charge: every cohort on the field (II.battleLine.cohorts) with its
   *  nerve and its ground. `o`: { rng — the battle's seeded rolls, now() — the sim step,
   *  pace() — the pace, BATTLE_SIM_V2.pace, formation() — { a, d }: each
   *  side's formation now, ai — { a, d }: the sides that answer their own moments, cavY — [top,
   *  bottom]: the horse's ground up and down the field }. */
  function begin(o) {
    const cohorts = [], of = new Map();
    ['a', 'd'].forEach(side => II.battleLine.cohorts(side).forEach(c => {
      const k = {
        side, cls: c.cls, co: c.co, figs: c.figs, men0: c.figs.length,
        lastN: c.figs.filter(u => u.alive && !u.routed).length,
        coh: 100, broken: false,
        hit: null, fought: false,         // this combat tick
        lastCharged: -Infinity, lastTerror: -Infinity, y0: 0, y1: 0, everFought: false,
      };
      cohorts.push(k);
      c.figs.forEach(u => of.set(u, k));
    }));
    _S = {
      o, cohorts, of, combatTicks: 0,
      bend: { a: new Map(), d: new Map() },   // each side's bend, band by band (battle-sim-combat.js)
      // The sandbox's telemetry, per side struck: men struck on a flank / from behind,
      // charges that shook a cohort, cohorts broken by their own nerve, the most ground
      // a stretch of the line gave (px), the share of its foot in cohorts that have not fought; of the
      // flank and rear blows, those a rider struck.
      stats: { flank: { a: 0, d: 0 }, rear: { a: 0, d: 0 }, charged: { a: 0, d: 0 },
        broke: { a: 0, d: 0 }, bend: { a: 0, d: 0 }, idle: { a: 0, d: 0 },
        byHorse: { flank: { a: 0, d: 0 }, rear: { a: 0, d: 0 } }, answered: { a: 0, d: 0 } },
    };
  }

  II.battleSim = Object.assign(II.battleSim || {}, {
    options,          // { aiFormation, … } — the battle sandbox's
    reset,
    active,
    begin,
    cohorts: () => (_S ? _S.cohorts : []),
    stats: () => (_S ? _S.stats : null),
    _state: () => _S,  // for battle-sim-combat.js (the same namespace)
  });
})();

;
// js/battle-sim-combat.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-sim-combat.js — battle engine v2: who fights whom along the lines, each
// cohort's nerve, and the bend (docs/features/Implemented/battle-engine-v2.md §12).
//
// In every band a file deep the foremost men of the two sides trade blows when they
// stand within reach — each file fights the file before it,
// draw over the whole line. A man the line engine wheeled round the end of the enemy's
// line, with no enemy in his own band, strikes the nearest man of that end: his flank.
// A blow from a man standing behind the one he strikes is a blow from the rear. Each
// blow is battle.js's own (the hooks), so damage, each man's morale and the deaths are
// battle.js's. The stretch of a line losing its fight gives ground, band by band
// (the bend). Same namespace as battle-sim.js.
//
// Load order: AFTER battle-sim.js, BEFORE battle.js.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const V = () => window.BATTLE_SIM_V2;
  // What a cohort's nerve reads of its side's general (battle.js gens).
  const _genNerve = (S, side) => (S.o.gens && S.o.gens[side]) || { charge: 1, recover: 1, unbreakable: false };
  const _S = () => II.battleSim._state();
  const _standing = u => u.alive && !u.routed;
  const _mult = f => (f === 'flank' ? V().face.flank : f === 'rear' ? V().face.rear : 1);
  // The general on the field (battle-sim-general.js): a cohort's nerve losses, and its blows. A
  // people's steady reserve behind it (battle-traits.js) eases the losses too — the stronger of
  // the two, never both.
  const _nerve = (S, c) => (c ? Math.min(II.battleSim._genNerve ? II.battleSim._genNerve(S, c) : 1,
    II.battleTraits.nerveMult(c.side, c.y0, c.y1)) : 1);
  const _blows = (S, c) => (c && II.battleSim._genBlows ? II.battleSim._genBlows(S, c) : 1);

  // How the striker comes at the man he strikes: past the end of the man's cohort where no
  // cohort of his own line stands (its flank — beside a neighbour it is the front, shared),
  // from behind the middle of the man's own file in it (its rear — two front lines meshing a
  // few px into each other is no rear; and a cohort's files stand at their own depths as the
  // line bends, so its middle as a whole says nothing), or face to face. A man with no
  // cohort: behind him is his rear.
  function _face(striker, t, S) {
    if (S.allRound && S.allRound[t.side]) return 'front';   // shields on every side: a testudo
    const c = S.of.get(t), dir = t.side === 'a' ? 1 : -1;
    if (!c) return dir * (striker.x - t.x) < -6 ? 'rear' : 'front';
    if (t.type !== 'cav' && (striker.y < c.y0 - 4 || striker.y > c.y1 + 4)) {
      const L = S.line && S.line[t.side];
      const covered = L && L.cohorts.some(k => k !== c && striker.y >= k.y0 - 4 && striker.y <= k.y1 + 4);
      if (!covered) return 'flank';
    }
    const mid = c.mid && c.mid.get(Math.floor(t.y / V().melee.band));
    return dir * (striker.x - (mid != null ? mid : t.x)) < 0 && dir * (striker.x - t.x) < -6 ? 'rear' : 'front';
  }
  // The struck man's cohort fought this tick, and how it was struck.
  function _book(t, face, S) {
    const c = S.of.get(t);
    if (!c) return;
    c.fought = true;
    if (face === 'rear') c.hit = 'rear';
    else if (face === 'flank' && c.hit !== 'rear') c.hit = 'flank';
    if (face !== 'front') {
      S.stats[face][t.side]++;
      if (II.battleSim._momentsHeat) II.battleSim._momentsHeat(S, t);   // the end it lands at (battle-sim-moments.js)
    }
  }

  // Each cohort's span of the field, and the middle of its files band by band (its standing
  // men), for the face test; its middle across the field (cx), for its general's reach.
  function _spans(S) {
    const band = V().melee.band;
    S.cohorts.forEach(c => {
      let y0 = Infinity, y1 = -Infinity, sx = 0, n = 0;
      const xs = new Map();
      c.figs.forEach(u => {
        if (!_standing(u)) return;
        sx += u.x; n++;
        if (u.y < y0) y0 = u.y;
        if (u.y > y1) y1 = u.y;
        const k = Math.floor(u.y / band), r = xs.get(k);
        if (!r) xs.set(k, [u.x, u.x]);
        else { if (u.x < r[0]) r[0] = u.x; if (u.x > r[1]) r[1] = u.x; }
      });
      c.y0 = y0; c.y1 = y1;
      c.cx = n ? sx / n : null;
      c.mid = new Map();
      xs.forEach((r, k) => c.mid.set(k, (r[0] + r[1]) / 2));
    });
  }

  // The pairs of the moment, [man of a, man of d]: the foremost of each side in every
  // band where both stand within reach; where one side stands alone, its foremost man
  // wheeled round the enemy's end (battle-line.js's _fHook) and the nearest enemy man
  // a band or two away — if that man is at the end of his cohort (a gap inside a loose
  // line is no flank), and no other wrapping man has him this tick.
  function _pairs(pools, band, S) {
    const v = V().melee, bands = new Map();
    const put = (u, s) => {
      const k = Math.floor(u.y / band);
      let b = bands.get(k);
      if (!b) bands.set(k, b = { a: [], d: [] });
      b[s].push(u);
    };
    pools.a.forEach(u => { if (_standing(u)) put(u, 'a'); });
    pools.d.forEach(u => { if (_standing(u)) put(u, 'd'); });
    const fore = (list, s) => list.reduce((m, u) => (!m || (s === 'a' ? u.x > m.x : u.x < m.x) ? u : m), null);
    const out = [], wrapped = new Set();
    [...bands.keys()].sort((p, q) => p - q).forEach(k => {
      const b = bands.get(k);
      if (b.a.length && b.d.length) {
        // (A man past every enemy man in the band — a rider gone round behind the line — faces no
        // one in it, nor does a rider past the enemy's foremost foot there — in the press: as its
        // foremost either was paired with the enemy's front man across the line, and his own foot
        // there stood idle. A rider fights by his charge and in the press, _riders.)
        const dRear = fore(b.d, 'a').x, aRear = fore(b.a, 'd').x;
        const dFoot = fore(b.d.filter(u => u.type !== 'cav'), 'd'), aFoot = fore(b.a.filter(u => u.type !== 'cav'), 'a');
        const fa = fore(b.a.filter(u => u.x <= dRear && !(u.type === 'cav' && dFoot && u.x > dFoot.x)), 'a');
        const fd = fore(b.d.filter(u => u.x >= aRear && !(u.type === 'cav' && aFoot && u.x < aFoot.x)), 'd');
        if (fa && fd && fd.x - fa.x <= v.reach) out.push([fa, fd]);
        return;
      }
      const s = b.a.length ? 'a' : 'd', foe = s === 'a' ? 'd' : 'a';
      const m = fore(b[s].filter(u => (u._fHook || 0) > 4), s);
      if (!m) return;
      let best = null, bd = v.wrapReach;
      [k - 1, k + 1, k - 2, k + 2].forEach(j => {
        const o = bands.get(j);
        if (o) o[foe].forEach(e => {
          const d = Math.hypot(e.x - m.x, e.y - m.y);
          if (d < bd) { bd = d; best = e; }
        });
      });
      if (best && !wrapped.has(best) && _face(m, best, S) === 'flank') {
        wrapped.add(best);
        out.push(s === 'a' ? [m, best] : [best, m]);
      }
    });
    return out;
  }

  // The riders among the enemy's foot, [foot man, rider]: each standing rider (a beast too) and the
  // nearest enemy foot man within reach of him, a foot man taking one rider a tick. The bands pair
  // only their foremost men, so a rider gone into a line was rarely struck — about a fifth as hard
  // as a rider ought to be struck — and the answers to the beasts and the cataphracts, which
  // work by wearing riders down, came to nothing.
  function _riders(pools, band, reach) {
    const foot = { a: new Map(), d: new Map() }, out = [], used = new Set(), span = Math.ceil(reach / band);
    ['a', 'd'].forEach(s => pools[s].forEach(u => {
      if (!_standing(u) || u.type === 'cav') return;
      const k = Math.floor(u.y / band), m = foot[s];
      (m.get(k) || m.set(k, []).get(k)).push(u);
    }));
    ['a', 'd'].forEach(s => pools[s].forEach(r => {
      if (!_standing(r) || r.type !== 'cav') return;
      const m = foot[s === 'a' ? 'd' : 'a'], k = Math.floor(r.y / band);
      let best = null, bd = reach;
      for (let j = k - span; j <= k + span; j++) (m.get(j) || []).forEach(e => {
        if (used.has(e)) return;
        const d = Math.hypot(e.x - r.x, e.y - r.y);
        if (d < bd) { bd = d; best = e; }
      });
      if (best) { used.add(best); out.push([best, r]); }
    }));
    return out;
  }

  // The bend's ledger for a man's band of the field (melee.band px), on his side: the blows
  // given and taken there this tick, whether it fought, its share of the blows (eased) and
  // the ground it has given.
  function _ledger(S, u) {
    const M = S.bend[u.side], k = Math.floor(u.y / V().melee.band);
    let e = M.get(k);
    if (!e) M.set(k, e = { dealt: 0, taken: 0, fought: false, bal: 0, give: 0 });
    return e;
  }
  // The ground a man stands back at y: his band's give, eased between the band centres, so
  // the line bends file by file rather than cohort by cohort.
  function _giveAt(M, y, band) {
    const f = y / band - 0.5, k = Math.floor(f), t = f - k;
    const g = j => (M.has(j) ? M.get(j).give : 0);
    return g(k) * (1 - t) + g(k + 1) * t;
  }

  /** One combat tick of the fighting (battle.js calls it every BATTLE_SIM_V2.combatEvery
   *  steps): the blows file by file, each
   *  cohort's nerve, the bend band by band. pools: { a, d } — each side's men who may fight hand to
   *  hand (battle.js's melee pools). hooks.exchange(ua, ud, toD, toA): one melee
   *  pair (ua of side a; the multipliers on the damage each takes); hooks.strike(att, def,
   *  mult): one blow that isn't returned. Returns { breaks: [{ side, cls }] }. */
  function combat(pools, hooks) {
    const S = _S();
    if (!S) return { breaks: [] };
    const v = V(), C = v.cohesion, B = v.bend, rng = S.o.rng, pace = S.o.pace ? S.o.pace() : 1;
    S.combatTicks++;
    _spans(S);

    // Each side's formation: the shock its blows carry.
    const fm = S.o.formation ? S.o.formation() : { a: 'standard', d: 'standard' };
    const shock = { a: v.shock[fm.a] || 0, d: v.shock[fm.d] || 0 };
    S.allRound = { a: !!v.allRound[fm.a], d: !!v.allRound[fm.d] };
    _pairs(pools, v.melee.band, S).forEach(([ua, ud]) => {
      const fD = _face(ua, ud, S), fA = _face(ud, ua, S);
      const ca = S.of.get(ua), cd = S.of.get(ud), ea = _ledger(S, ua), ed = _ledger(S, ud);
      if (ca) ca.fought = true;
      if (cd) cd.fought = true;
      ea.fought = ed.fought = true;
      if (rng() >= v.melee.share) return;
      const ha = ua.hp, hd = ud.hp;
      hooks.exchange(ua, ud, _mult(fD) * _blows(S, ca), _mult(fA) * _blows(S, cd));
      // In men, not hit points: a blow that takes a fifth of a man's life is a fifth of a man.
      const toD = (hd - Math.max(0, ud.hp)) / (ud.maxhp || 1), toA = (ha - Math.max(0, ua.hp)) / (ua.maxhp || 1);
      ea.dealt += toD; ea.taken += toA;
      ed.dealt += toA; ed.taken += toD;
      _book(ud, fD, S);
      _book(ua, fA, S);
      if (shock.a && cd) cd.shocked = Math.max(cd.shocked || 0, shock.a);
      if (shock.d && ca) ca.shocked = Math.max(ca.shocked || 0, shock.d);
    });
    // A rider in the press is struck by the foot about him (melee.rider of a blow; a wheeling rider's
    // discount and the traits' — the hunter, bare legs — are the blow's own, battle.js meleeStatDmg).
    if (v.melee.rider) _riders(pools, v.melee.band, v.melee.reach).forEach(([att, def]) => {
      if (rng() >= v.melee.share) return;
      const c = S.of.get(att);
      if (c) c.fought = true;
      hooks.strike(att, def, v.melee.rider * _blows(S, c));
    });

    // Nerve, cohort by cohort; then the ground, band by band; then the breaks.
    S.cohorts.forEach(c => {
      if (c.broken && !c.co._broken) { c.broken = false; c.coh = Math.max(c.coh, C.turnedNerve); }   // a Rally turned it
      if (!c.broken && c.co._broken) c.broken = true;                                     // the army's nerve broke it
      let n = 0;
      for (let i = 0; i < c.figs.length; i++) if (_standing(c.figs[i])) n++;
      const lost = Math.max(0, c.lastN - n);
      c.lastN = n;
      if (!c.broken && n) {
        const nm = _nerve(S, c);   // within its general's reach it loses less (battle-sim-general.js)
        c.coh -= lost * C.lossK * 100 / Math.max(1, c.men0) * nm;
        // (Each tick's terms at the battle's pace: a slower fight frays and mends as slowly.)
        if (c.hit === 'rear') c.coh -= C.rearPerTick * pace * nm;
        else if (c.hit === 'flank') c.coh -= C.flankPerTick * pace * nm;
        if (c.shocked) c.coh -= c.shocked * pace * nm;   // a wedge's point driving into it
        if (!c.fought) c.coh = Math.min(100, c.coh + C.recoverPerTick * pace * _genNerve(S, c.side).recover);   // (Disciplinarian)
        else c.everFought = true;
        // Relieved (battle-sim-moments.js): behind the front it mends faster, and at restedNerve
        // it is a reserve again.
        if (c.co._v2Rest) {
          c.coh = Math.min(100, c.coh + C.restRecoverPerTick * pace * _genNerve(S, c.side).recover);
          if (c.coh >= C.restedNerve) c.co._v2Rest = false;
        }
        // A people's sworn cohort never breaks (battle-traits.js), nor an Unbreakable general's: its nerve stops
        // at the Breaking line.
        if (!II.battleTraits.breaks(c.co) || _genNerve(S, c.side).unbreakable) c.coh = Math.max(c.coh, V().moments.breakingNerve);
      }
      c.hit = null; c.fought = false; c.shocked = 0;
    });
    // The bend: a band's share of the blows over the stretch round it (`window` bands either
    // side — about a cohort's front, so one unlucky file doesn't bend the line), eased. Below
    // −threshold it gives ground; holding its own it takes the ground back; with no one before
    // it, back at a walk. Not in a battle where a side gives ground by its own design (the
    // Crescent's centre, the Feigned Retreat): its two gives would stack into a bowl far too
    // deep, and a line drawing back pushes no one back — the other side would only stand off.
    const byDesign = !!(v.ownGive[fm.a] || v.ownGive[fm.d]);
    ['a', 'd'].forEach(s => {
      const M = S.bend[s];
      M.forEach((e, k) => {
        let dl = 0, tk = 0;
        for (let j = k - B.window; j <= k + B.window; j++) {
          const o = M.get(j);
          if (o) { dl += o.dealt; tk += o.taken; }
        }
        e.next = e.bal * (1 - B.ease) + (dl + tk > 0 ? B.ease * (dl - tk) / (dl + tk) : 0);
      });
      M.forEach((e, k) => {
        e.bal = e.next;
        if (byDesign) e.give = 0;
        else if (e.fought && e.bal < -B.threshold) e.give = Math.min(B.max, e.give + B.rate * pace * (-e.bal - B.threshold));
        else if (e.give > 0 && !e.fought) e.give = Math.max(0, e.give - B.recoverIdle);
        else if (e.give > 0 && e.bal > 0) e.give = Math.max(0, e.give - B.recover * pace);
        if (e.give > S.stats.bend[s]) S.stats.bend[s] = e.give;
        e.dealt = e.taken = 0;
        e.fought = false;
        if (!e.give && Math.abs(e.bal) < 0.01) M.delete(k);
      });
    });
    // Telemetry: the share of each side's foot in cohorts that have not yet fought.
    ['a', 'd'].forEach(s => {
      const foot = S.cohorts.filter(c => c.side === s && c.cls === 'inf');
      const all = foot.reduce((n, c) => n + c.men0, 0);
      S.stats.idle[s] = all ? foot.filter(c => !c.everFought).reduce((n, c) => n + c.men0, 0) / all : 0;
    });
    const wavering = { a: II.battleMorale.band('a') === 'wavering', d: II.battleMorale.band('d') === 'wavering' };
    const breaks = [];
    S.cohorts.forEach(c => {
      // (A people's sworn cohorts never break — battle-traits.js.)
      if (c.broken || !c.lastN || !II.battleTraits.breaks(c.co) || _genNerve(S, c.side).unbreakable) return;
      if (c.coh > 0 && !(wavering[c.side] && c.coh <= C.waverBreak)) return;
      // Fury of Battle: the first to break rallies and holds, its nerve back as a Rally gives it.
      if (II.battleMorale.holdBreak(c.side)) {
        c.coh = Math.max(c.coh, C.turnedNerve);
        breaks.push({ side: c.side, cls: c.cls, rallied: true });
        return;
      }
      _break(S, c);
      breaks.push({ side: c.side, cls: c.cls });
    });
    if (II.battleSim._momentsTick) II.battleSim._momentsTick(S);   // the moments on each line
    if (II.battleSim._stratTick) II.battleSim._stratTick(S);       // the stratagems' (battle-sim-stratagems.js)
    if (II.battleSim._genTick) II.battleSim._genTick(S);           // the generals (battle-sim-general.js)
    return { breaks };
  }

  // A cohort turns and runs (battle-formation.js); battle-morale.js books it as one of the side's
  // broken cohorts (shocks — a Rally may turn it back); the cohorts beside and behind it are
  // shaken — unless its side closes ranks (battle-sim-stratagems.js).
  function _break(S, c) {
    const C = V().cohesion;
    II.battleFormation.breakCohort(c.co);
    c.broken = true;
    const quiet = II.battleSim.stratOnBreak ? II.battleSim.stratOnBreak(c.side, c.co, c.y0, c.y1) : false;
    II.battleMorale.noteBreak(c.side, c.co, c.y0, c.y1, quiet);
    if (!quiet) S.cohorts.forEach(f => {
      if (f !== c && f.side === c.side && !f.broken && f.lastN
        && f.y0 <= c.y1 + C.neighbourReach && f.y1 >= c.y0 - C.neighbourReach) f.coh -= C.neighbourBroke * _nerve(S, f);
    });
    S.stats.broke[c.side]++;
  }

  /** A rider's charge strike lands on t: how he came at him — the multiplier on
   *  the blow — booked on t's cohort, which a charge shakes once a chargeWindow (not while its
   *  side is braced — battle-sim-stratagems.js). */
  function struckByHorse(cav, t) {
    const S = _S();
    if (!S) return 1;
    // (A rider who rode round into the enemy's back — battle-sim-moments.js _roundTarget — is judged
    // from his lane behind the man: the combat tick finds him anywhere within reach, often already
    // among the ranks, where he would read as striking a man's face.)
    const from = cav._round === 'in' ? { x: cav.x + (cav.side === 'a' ? 1 : -1) * V().horse.round.back, y: cav.y } : cav;
    const C = V().cohesion, f = _face(from, t, S), c = S.of.get(t), now = S.o.now();
    _book(t, f, S);
    if (f !== 'front') {
      S.stats.byHorse[f][t.side]++;
      (S.flankAt || (S.flankAt = {}))[cav.side] = now;   // (an AI's Charge again reads it)
    }
    // (Braced or unshaken, the charge still opens its window — it only costs no nerve.)
    const braced = (II.battleSim.braced ? II.battleSim.braced(t) : false) || II.battleTraits.unshaken(t);
    if (c && now - c.lastCharged >= C.chargeWindow / (S.o.pace ? S.o.pace() : 1)) {
      c.lastCharged = now;
      if (!braced) {
        c.coh -= C.charged * _genNerve(S, cav.side).charge * _nerve(S, c);   // (Grand Cavalry)
        S.stats.charged[t.side]++;
      }
    }
    return _mult(f);
  }

  /** A beast came within reach of t (battle-traits.js terror): t's cohort loses `terror` nerve,
   *  once a chargeWindow — not while its side is braced. True while braced (its army takes no
   *  shock either). */
  function terrified(t) {
    const S = _S();
    if (!S) return false;
    const C = V().cohesion, c = S.of.get(t), now = S.o.now();
    if (II.battleSim.bracing && II.battleSim.bracing(t.side)) return true;
    if (c && now - c.lastTerror >= C.chargeWindow / (S.o.pace ? S.o.pace() : 1)) {
      c.lastTerror = now;
      c.coh -= C.terror * _nerve(S, c);
    }
    return false;
  }

  /** The ground a side's line stands back at y, the bend (battle-line.js reads it). */
  function giveAt(side, y) {
    const S = _S(), M = S && S.bend && S.bend[side];
    return M && M.size ? _giveAt(M, y, V().melee.band) : 0;
  }

  II.battleSim = Object.assign(II.battleSim || {}, { combat, struckByHorse, terrified, giveAt, _breakCohort: _break });
})();

;
// js/battle-sim-moments.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-sim-moments.js — battle engine v2, Phase 2b: moments on the line
// (docs/features/Implemented/battle-engine-v2.md §13). Each combat tick a side's line is read for
// three moments, each with its answers:
//   Lapped   — enemy foot stand past an end of the line, or it is struck in the flank or from behind
//              → Reserve (a reserve cohort lengthens that end) · Horse (that wing guards it)
//   Overlap  — an end of the line reaches past the enemy's
//              → Wrap (that end wheels in on his flank; it never does by itself in v2)
//   Breaking — a front cohort's nerve is nearly gone
//              → Reserve (it falls back; the front calls up a fresh cohort in its place)
//   Gap      — a front cohort has broken or fallen, or the line has worn thin, and the reserve still stands
//              → Reserve (the nearest cohort takes its place)
//   Open flank — a wing's horse has no enemy horse left on its half of the field
//              → Charge (it rides round into the back of the enemy's foot; it never does by itself in v2 —
//                horse fight horse unbidden, and otherwise wait off their line's end)
// The player answers on the field (battle-sim-ui.js); an AI side answers its own after a
// moment's reaction. The answers act through the line engine (battle-formation.js's v2
// hooks) and the horse's targeting (cavTarget, read by battle.js), with its charge cycle
// (each squadron wheels back to its middle and charges again together). Same namespace as
// battle-sim.js. Constants: BATTLE_SIM_V2.moments, .horse.
//
// Load order: AFTER battle-sim-combat.js, BEFORE battle.js.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const V = () => window.BATTLE_SIM_V2.moments;
  const _S = () => II.battleSim._state();
  const _standing = u => u.alive && !u.routed;
  const _ends = ['top', 'bottom'];

  // ── Reading the line ────────────────────────────────────────────────────────

  // Each side's front line this tick: its foot cohorts in the front (the line engine's
  // flag), their span up and down the field, the cohort at each end and how far forward
  // it stands. (After battle-sim-combat.js's spans.)
  function _readLines(S) {
    S.line = {};
    ['a', 'd'].forEach(side => {
      const front = new Set(II.battleLine.cohorts(side).filter(x => x.front).map(x => x.co));
      const fc = S.cohorts.filter(c => c.side === side && c.cls === 'inf' && !c.broken && c.lastN && front.has(c.co));
      if (!fc.length) { S.line[side] = null; return; }
      const top = fc.reduce((m, c) => (c.y0 < m.y0 ? c : m)), bottom = fc.reduce((m, c) => (c.y1 > m.y1 ? c : m));
      // (body0, body1: its ends as its main body stands, a man or two adrift not moving them.)
      const ys = [].concat(...fc.map(c => c.figs.filter(_standing).map(u => u.y))).sort((p, q) => p - q);
      const k = Math.min(ys.length >> 1, Math.max(2, Math.round(ys.length * V().endTrim)));
      S.line[side] = { cohorts: fc, y0: top.y0, y1: bottom.y1, mid: (top.y0 + bottom.y1) / 2, top, bottom, body0: ys[k], body1: ys[ys.length - 1 - k] };
    });
  }
  // A cohort's foremost edge and its span, from its standing men (live, for the markers).
  function _edge(c) {
    let x = null, y0 = Infinity, y1 = -Infinity;
    const dir = c.side === 'a' ? 1 : -1;
    c.figs.forEach(u => {
      if (!_standing(u)) return;
      if (x == null || dir * u.x > dir * x) x = u.x;
      if (u.y < y0) y0 = u.y;
      if (u.y > y1) y1 = u.y;
    });
    return x == null ? null : { x, y0, y1, cx: x - dir * 20 };
  }

  // Flank and rear blows (battle-sim-combat.js's _book) on an end cohort of the line heat that
  // end (a line of one cohort: the end they land nearer); the heat cools each tick. A blow on a
  // cohort between the ends — a rider loose behind the middle — laps no end (user, 2026-11-02: "how
  // can there be lapped in the center areas?"). Where they land, eased, marks the spot.
  function heat(S, t) {
    const L = S.line && S.line[t.side];
    if (!L || !S.lap) return;
    const c = S.of.get(t);
    const end = L.top === L.bottom ? (t.y < L.mid ? 'top' : 'bottom') : c === L.top ? 'top' : c === L.bottom ? 'bottom' : null;
    if (!end) return;
    const at = S.lapAt[t.side];
    S.lap[t.side][end] += 1;
    at[end] = at[end] ? { x: at[end].x * 0.7 + t.x * 0.3, y: at[end].y * 0.7 + t.y * 0.3 } : { x: t.x, y: t.y };
  }

  // The wing guarding an end: wing 0 stands at the top of the field, wing 1 at the bottom
  // (battle-formation's _fWing).
  const _wingOf = end => (end === 'top' ? 0 : 1);
  const _wingMen = (S, side, w) => S.cohorts.filter(c => c.side === side && c.cls === 'cav')
    .reduce((n, c) => n + c.figs.filter(u => _standing(u) && u._fWing === w).length, 0);

  // ── The moments ─────────────────────────────────────────────────────────────

  // The enemy's line men past an end of this line, near enough to matter (`lapReach` px up or down
  // the field of its front).
  function _menPast(L, E, end) {
    const e = _edge(end === 'top' ? L.top : L.bottom), y = end === 'top' ? L.body0 : L.body1, r = V().lapReach;
    if (!e) return 0;
    let n = 0;
    E.cohorts.forEach(c => c.figs.forEach(u => {
      if (_standing(u) && (end === 'top' ? u.y < y : u.y > y) && Math.abs(u.x - e.x) <= r) n++;
    }));
    return n;
  }

  // This tick's moments of a side, by key — the conditions, before any answer. An end's Lapped
  // goes by where men stand (the enemy's main body past its own, even in a Testudo, which no blow
  // flanks) or by the blows on it, its Overlap by where they stand; an end struck by riders can be both.
  // A moment already up holds until its condition has clearly passed (`hold` of its
  // threshold), so a marker doesn't blink at the edge.
  function _detect(S, side) {
    const M = V(), out = [], L = S.line[side], E = S.line[side === 'a' ? 'd' : 'a'];
    // (With a line left or none: none is the widest gap there is.)
    II.battleLine.holes(side).slice(0, M.maxBreaking).forEach(hole => out.push({ key: 'gap:' + hole.id, kind: 'gap', hole }));
    if (!L) return out;
    const up = key => S.moments[side].has(key);
    _ends.forEach(end => {
      const lk = 'lapped:' + end, ok = 'overlap:' + end, h = up(lk) ? M.hold : 1;
      // (How far this end stands past the enemy's, on their main bodies; below 0, he past it. Once
      // the line has met the enemy's anywhere: the end cohort itself may face no one.)
      const past = !E ? 0 : end === 'top' ? E.body0 - L.body0 : L.body1 - E.body1, met = L.cohorts.some(c => c.everFought);
      if (S.lap[side][end] >= M.lapHeat * h || (E && met && -past >= M.overlapPx * h && _menPast(L, E, end) >= M.lapMen * h)) out.push({ key: lk, kind: 'lapped', end });
      if (E && met && !II.battleLine.wrapped(side, end) && past >= M.overlapPx * (up(ok) ? M.hold : 1)) out.push({ key: ok, kind: 'overlap', end });
      const w = _wingOf(end);
      if (!S.charge[side][w] && _wingMen(S, side, w) && !_foeRiders(S, side, end).length) out.push({ key: 'open:' + end, kind: 'open', end });
    });
    // (A people's sworn cohort never breaks — battle-traits.js — so it is never Breaking.)
    L.cohorts.filter(c => !c.co._v2Rest && II.battleTraits.breaks(c.co)
      && c.coh < M.breakingNerve + (up('breaking:' + S.cohorts.indexOf(c)) ? M.breakingHold : 0))
      .sort((p, q) => p.coh - q.coh).slice(0, M.maxBreaking)
      .forEach(c => out.push({ key: 'breaking:' + S.cohorts.indexOf(c), kind: 'breaking', c }));
    return out;
  }

  // A reserve kind's name (§18): a people's special's own, else its faction's line of that class —
  // Legionnaires, Auxilia.
  function _kindName(side, kind) {
    const sp = II.armies && II.armies.specialById ? II.armies.specialById(kind) : null;
    if (sp) return sp.name;
    const c = II.battleSpawn && II.battleSpawn.ctx && II.battleSpawn.ctx(), fid = c && c.styleFid && c.styleFid[side];
    const row = typeof factionUnits === 'function' && fid ? factionUnits(fid)[kind] : null;
    return (row && row.name) || (kind === 'heavy' ? 'Heavy' : 'Light');
  }
  // The answers a moment offers now, [{ key, label }] — none means it isn't shown. The reserve: one
  // answer a kind in it, with how many are left (user, 2026-11-02: "choose the unit … when I got
  // different types of inf in reserve").
  function _answers(S, side, m) {
    const res = II.battleLine.reserveKinds(side).map(r => ({ key: 'reserve:' + r.kind, label: _kindName(side, r.kind) + ' · ' + r.n }));
    if (m.kind === 'overlap') return [{ key: 'wrap', label: 'Wrap' }];
    if (m.kind === 'open') return [{ key: 'charge', label: 'Charge' }];
    if (m.kind === 'breaking' || m.kind === 'gap') return res;
    const w = _wingOf(m.end);
    return res.concat(!S.guard[side][w] && _wingMen(S, side, w) ? [{ key: 'horse', label: 'Horse' }] : []);
  }

  /** Each combat tick, after the blows (battle-sim-combat.js): the lines read, the ends'
   *  heat cooled, every side's moments brought up to date, an AI side's answered. */
  function tick(S) {
    const M = V();
    if (!S.lap) {
      S.lap = { a: { top: 0, bottom: 0 }, d: { top: 0, bottom: 0 } };
      S.guard = { a: [false, false], d: [false, false] };
      S.charge = { a: [false, false], d: [false, false] };
      S.moments = { a: new Map(), d: new Map() };
      S.cool = {};
      S.lapAt = { a: {}, d: {} };
    }
    _readLines(S);
    ['a', 'd'].forEach(side => {
      // (Cooled out, an end's spot goes: the next Lapped there marks its own blows.)
      _ends.forEach(end => { S.lap[side][end] *= M.lapCool; if (S.lap[side][end] < 0.05) delete S.lapAt[side][end]; });
      const now = new Map();
      _detect(S, side).forEach(d => {
        if ((S.cool[side + d.key] || 0) > S.combatTicks) return;
        const m = S.moments[side].get(d.key) || Object.assign({ id: side + ':' + d.key, side, age: 0, born: S.combatTicks }, d);
        m.age = S.combatTicks - m.born;
        m.answers = _answers(S, side, m);
        if (m.answers.length) now.set(d.key, m);
      });
      S.moments[side] = now;
      if (S.o.ai && S.o.ai[side]) {
        const wait = II.battleSim.aiReaction ? II.battleSim.aiReaction(side) : M.aiDelayTicks;
        now.forEach(m => { if (m.age >= wait) answer(m.id, _aiPick(m)); });
      }
    });
  }
  // An AI side's answer: wrap at once; a lapped end, its reserve first (the nearest, of any kind),
  // then its horse.
  const _aiPick = m => { const a = m.answers[0]; return a ? (a.key.startsWith('reserve:') ? 'reserve' : a.key) : null; };

  /** Answers a moment (its id, an answer key from its answers). */
  function answer(id, key) {
    const S = _S();
    if (!S || !S.moments || !id || !key) return false;
    const side = id[0], m = [...S.moments[side].values()].find(x => x.id === id);
    // ('reserve' alone: the nearest of any kind — the AI's.)
    if (!m || !m.answers.some(a => a.key === key || (key === 'reserve' && a.key.startsWith('reserve:')))) return false;
    let done = false;
    if (key === 'wrap') { II.battleLine.wrap(side, m.end); done = true; }
    else if (key === 'charge') { S.charge[side][_wingOf(m.end)] = true; done = true; }
    else if (key === 'horse') {
      // The wing guards the end from now on; its riders wheeling back from a charge turn for it at
      // once (they still re-form and re-arm before they charge again).
      const w = _wingOf(m.end), J = window.BATTLE_SIM_V2.horse;
      S.guard[side][w] = true;
      const gy = _guardY(S, side, w);
      if (gy != null) S.cohorts.forEach(c => {
        if (c.side === side && c.cls === 'cav') c.figs.forEach(u => {
          if (_standing(u) && u._fWing === w && u.cavState === 'peel') u.peelTy = _clampY(S, gy + (J ? (S.o.rng() * 2 - 1) * J.rallyJitter : 0));
        });
      });
      done = true;
    }
    else if (key === 'reserve' || key.startsWith('reserve:')) {
      const kind = key.length > 8 ? key.slice(8) : null;
      done = m.kind === 'gap' ? II.battleLine.fillHole(side, m.hole, kind)
        : m.kind === 'breaking' ? II.battleLine.rest(side, m.c.co, kind) : !!II.battleLine.extend(side, m.end, kind);
    }
    if (!done) return false;
    S.moments[side].delete(m.key);
    S.cool[side + m.key] = S.combatTicks + V().coolTicks;
    S.stats.answered[side]++;
    return true;
  }

  /** A side's moments now, for the markers: [{ id, kind, x, y, answers }] — (x, y) the spot
   *  on the field (battle px): an end of the line, or the top of a breaking cohort. */
  function moments(side) {
    const S = _S();
    if (!S || !S.moments || !S.line) return [];
    const out = [];
    S.moments[side].forEach(m => {
      const L = S.line[side];
      if (m.kind === 'gap') { out.push({ id: m.id, kind: m.kind, x: m.hole.x, y: m.hole.y, answers: m.answers }); return; }
      if (m.kind === 'open') {
        const at = _wingAt(S, side, _wingOf(m.end));
        if (at) out.push({ id: m.id, kind: m.kind, x: at.x, y: at.y, end: m.end, answers: m.answers });
        return;
      }
      const at = m.kind === 'lapped' && S.lapAt[side][m.end];
      if (at) { out.push({ id: m.id, kind: m.kind, x: at.x, y: at.y, end: m.end, answers: m.answers }); return; }
      const c = m.kind === 'breaking' ? m.c : L && L[m.end];
      const e = c && _edge(c);
      if (!e) return;
      // (co: a breaking cohort's, for the reserve its answers would send — battle-sim-ui.js.)
      out.push({ id: m.id, kind: m.kind, x: e.x, y: m.kind === 'breaking' ? e.y0 : m.end === 'top' ? e.y0 : e.y1, end: m.end,
        co: m.kind === 'breaking' ? m.c.co : null, answers: m.answers });
    });
    return out;
  }

  /** A side's wings guarding an end (the Horse answer) that still have riders, for their marks:
   *  [{ w, x, y }] — the wing's foremost rider, its outer edge. */
  function guards(side) {
    const S = _S();
    if (!S || !S.guard) return [];
    return [0, 1].filter(w => S.guard[side][w] && !S.charge[side][w])
      .map(w => { const at = _wingAt(S, side, w); return at ? { w, x: at.x, y: at.y } : null; }).filter(Boolean);
  }

  // ── The horse: guarding an end, waiting off it, sent in ──────────────────────

  // The enemy's standing riders on an end's half of the field (split at the side's line's
  // middle), read once a step.
  function _foeRiders(S, side, end) {
    const L = S.line[side], cache = S._foeRiders || (S._foeRiders = {}), key = side + end;
    if (!L) return [];
    if (cache[key] && cache[key].at === S.o.now()) return cache[key].out;
    const out = [];
    S.cohorts.forEach(k => {
      if (k.side === side || k.cls !== 'cav') return;
      k.figs.forEach(u => { if (_standing(u) && (end === 'top' ? u.y < L.mid : u.y >= L.mid)) out.push(u); });
    });
    cache[key] = { at: S.o.now(), out };
    return out;
  }
  // A wing's deployed middle, how far its riders' places reach above and below it, and its foremost
  // rank's place across the field (battle-line.js _lX / _lY), from its standing riders, once a step.
  function _wingHome(S, side, w) {
    const cache = S._wingHome || (S._wingHome = {}), key = side + w;
    if (cache[key] && cache[key].at === S.o.now()) return cache[key].h;
    const dir = side === 'a' ? 1 : -1;
    let n = 0, sx = 0, sy = 0, front = null;
    const ys = [];
    S.cohorts.forEach(c => {
      if (c.side !== side || c.cls !== 'cav') return;
      c.figs.forEach(u => {
        if (!_standing(u) || u._fWing !== w || u._lX == null) return;
        n++; sx += u._lX; sy += u._lY; ys.push(u._lY);
        if (front == null || dir * u._lX > dir * front) front = u._lX;
      });
    });
    let h = null;
    if (n) {
      const my = sy / n;
      h = { x: sx / n, y: my, up: Math.max(0, my - Math.min(...ys)), down: Math.max(0, Math.max(...ys) - my), front };
    }
    cache[key] = { at: S.o.now(), h };
    return h;
  }
  // A wing's foremost rider and its outer edge (the Open flank marker's spot).
  function _wingAt(S, side, w) {
    const dir = side === 'a' ? 1 : -1;
    let x = null, y = null;
    S.cohorts.forEach(c => {
      if (c.side !== side || c.cls !== 'cav') return;
      c.figs.forEach(u => {
        if (!_standing(u) || u._fWing !== w) return;
        if (x == null || dir * u.x > dir * x) x = u.x;
        if (y == null || (w === 0 ? u.y < y : u.y > y)) y = u.y;
      });
    });
    return x == null ? null : { x, y };
  }

  // ── A wing sent in: round the enemy's end and into his back ─────────────────
  // The enemy's standing foot, once a step: its rearmost man across the field (as a rider of
  // `side` rides at it), its ends up and down the field, and its men band by band (melee.band px).
  function _foeFoot(S, side) {
    const cache = S._foeFoot || (S._foeFoot = {});
    if (cache[side] && cache[side].at === S.o.now()) return cache[side].b;
    const dir = side === 'a' ? 1 : -1, band = window.BATTLE_SIM_V2.melee.band, bands = new Map();
    let rear = null, y0 = Infinity, y1 = -Infinity;
    S.cohorts.forEach(c => {
      if (c.side === side || c.cls !== 'inf' || c.broken) return;
      c.figs.forEach(u => {
        if (!_standing(u)) return;
        if (rear == null || dir * u.x > dir * rear) rear = u.x;
        if (u.y < y0) y0 = u.y;
        if (u.y > y1) y1 = u.y;
        const k = Math.floor(u.y / band);
        (bands.get(k) || bands.set(k, []).get(k)).push(u);
      });
    });
    const b = rear == null ? null : { rear, y0, y1, bands };
    cache[side] = { at: S.o.now(), b };
    return b;
  }
  // The man a rider gone in at the enemy's back rides at: the nearest of his foot before him (between
  // him and the enemy's front), keeping to his lane — a man he has passed would be struck in the face.
  function _backBefore(b, cav) {
    const band = window.BATTLE_SIM_V2.melee.band, k = Math.floor(cav.y / band), dir = cav.side === 'a' ? 1 : -1;
    let best = null, bd = Infinity;
    for (let j = k - 2; j <= k + 2; j++) (b.bands.get(j) || []).forEach(u => {
      if (dir * (cav.x - u.x) < 4) return;
      const d = Math.hypot(u.x - cav.x, 2 * (u.y - cav.y));
      if (d < bd) { bd = d; best = u; }
    });
    return best && { t: best, d: Math.hypot(best.x - cav.x, best.y - cav.y) };
  }
  // Whether a rider waiting at his place behind the enemy goes in: all but `reform` of his squadron
  // are there or gone in — a wave, not a trickle — or he has waited horse.waitMax steps. (Once he has
  // struck, his squadron re-forms before it re-arms — squadronFormed — and he goes in at once.)
  function _roundReady(S, cav) {
    const J = window.BATTLE_SIM_V2.horse, c = S.of.get(cav), now = S.o.now();
    if (!c || cav._roundHit || now - cav._roundSet >= J.waitMax) return true;
    if (c._rdAt !== now) {
      let n = 0, k = 0;
      c.figs.forEach(u => { if (_standing(u)) { n++; if (u._round) k++; } });
      c._rdAt = now;
      c._rd = n ? k / n : 1;
    }
    return c._rd >= 1 - J.reform;
  }
  // Where a rider of a wing sent in (Charge) rides: out past the end of the enemy's foot (each rider
  // his own lane, the wing's outermost widest), along its flank, round behind it, in along its back
  // to his own place there (his lane and his rank), and — once his squadron has come up — straight
  // in along his lane: the back of the man before him (_backBefore). Riding straight at the nearest
  // man, the wing crossed its own line's end into the enemy's front (user, 2026-11-15). With no room
  // past the end inside the horse's ground, or none behind it on the field, or no foot left:
  // straight at the nearest, as before (null).
  function _roundTarget(S, cav) {
    const R = window.BATTLE_SIM_V2.horse.round, b = _foeFoot(S, cav.side);
    if (!b) return null;
    const dir = cav.side === 'a' ? 1 : -1;
    const go = (x, y) => ({ t: { x, y, alive: true }, d: Math.hypot(x - cav.x, y - cav.y) });
    if (cav._round === 'in') return _backBefore(b, cav);   // (no one before him: the nearest)
    const top = cav._fWing === 0, out = top ? -1 : 1, Y = S.o.cavY || [-Infinity, Infinity];
    const end = top ? b.y0 : b.y1, room = top ? end - Y[0] : Y[1] - end, W = S.strat && S.strat.o.w;
    if (room < R.room || (W && (dir > 0 ? W - b.rear : b.rear) < R.back * 2)) return null;
    const h = _wingHome(S, cav.side, cav._fWing), span = h ? h.up + h.down : 0;
    const f = span > 0 && cav._lY != null ? Math.max(0, Math.min(1, (cav._lY - h.y + h.up) / span)) : 0.5;
    const lane = top ? f : 1 - f;   // 0: the wing's outermost rider, 1: its innermost
    const rank = h && cav._lX != null ? Math.max(0, dir * (h.front - cav._lX)) : 0;
    const xBack = b.rear + dir * (R.back + rank);
    if (dir * (cav.x - b.rear) < R.back - 8) {
      // Not yet behind him: out to his lane past the end, then along the flank, never back in.
      cav._round = null;
      const yOut = end + out * Math.min(R.pass + (1 - lane) * R.lanes, room - 2);
      if (out * (cav.y - yOut) < -6) return go(cav.x, yOut);
      return go(xBack, out > 0 ? Math.max(cav.y, yOut) : Math.min(cav.y, yOut));
    }
    // Behind him: in along his back to his place, and there wait for the squadron.
    const yIn = end - out * (R.inset + lane * Math.max(0, Math.min(span, (b.y1 - b.y0) / 2 - R.inset)));
    const at = go(xBack, yIn);
    if (cav._round !== 'set') {
      if (at.d > 8) return at;
      cav._round = 'set';
      cav._roundSet = S.o.now();
    }
    if (_roundReady(S, cav)) { cav._round = 'in'; return null; }
    return at.d > 4 ? at : { t: { x: cav.x, y: cav.y, alive: true }, d: 0 };
  }
  /** Where a rider who came round wheels back to after his blow (battle.js _cavPeel), as { x, y }:
   *  straight back along his lane behind the enemy's foot, to come in at its back again — not back
   *  through it. Null for any other rider. */
  function cavPeel(cav) {
    const S = _S(), was = cav._round;
    cav._round = null;
    const b = was === 'in' && S && _foeFoot(S, cav.side);
    if (!b) return null;
    const R = window.BATTLE_SIM_V2.horse.round;
    cav._roundHit = true;
    return { x: b.rear + (cav.side === 'a' ? 1 : -1) * R.back * (1 + S.o.rng() * 0.5), y: cav.y };
  }

  /** For battle.js's horse (every rider, every step), as { t, d }: a rider under a stratagem's
   *  orders — where it sends him (battle-sim-stratagems.js); a wing sent in (Charge) — round the
   *  enemy's foot into its back (_roundTarget); a wing guarding an end — the nearest enemy man
   *  lapping it; any other — the nearest enemy rider on its half of the field. With none, the spot
   *  just off its line's end to wait at. */
  function cavTarget(cav) {
    const S = _S();
    const ordered = S && II.battleSim.stratCavTarget ? II.battleSim.stratCavTarget(cav) : undefined;
    if (ordered !== undefined) return ordered;
    if (!S || !S.guard || !S.line || cav._fWing == null) return null;
    if (S.charge[cav.side][cav._fWing]) return _roundTarget(S, cav);
    const L = S.line[cav.side];
    if (!L) return null;
    const end = cav._fWing === 0 ? 'top' : 'bottom', c = L[end], e = c && _edge(c);
    if (!e) return null;
    const M = V(), dir = cav.side === 'a' ? 1 : -1, ey = end === 'top' ? e.y0 : e.y1;
    const _near = list => list.reduce((best, u) => {
      const dd = Math.hypot(u.x - cav.x, u.y - cav.y);
      return dd < best.d ? { t: u, d: dd } : best;
    }, { t: null, d: Infinity });
    // A waiting wing stands as it deployed about the spot — each rider at his place round the
    // wing's middle — and the spot stays far enough inside the horse's ground for all of it. (One
    // spot for every rider, beyond the line's end, piled the wing into a row against the field's
    // edge — user, 2026-11-01.)
    const _wait = () => {
      let sy = ey + (end === 'top' ? -M.guardOff : M.guardOff), ox = 0, oy = 0;
      const h = _wingHome(S, cav.side, cav._fWing), Y = S.o.cavY;
      if (h) {
        if (Y) sy = Math.max(Y[0] + h.up, Math.min(Y[1] - h.down, sy));
        if (cav._lX != null) { ox = cav._lX - h.x; oy = Math.max(-h.up, Math.min(h.down, cav._lY - h.y)); }
      }
      const spot = { x: e.x - dir * M.guardBack + ox, y: sy + oy, alive: true };
      const d = Math.hypot(spot.x - cav.x, spot.y - cav.y);
      // (At the spot he stands: battle.js rides a full stride toward any target.)
      return d > 4 ? { t: spot, d } : { t: { x: cav.x, y: cav.y, alive: true }, d: 0 };
    };
    if (!S.guard[cav.side][cav._fWing]) {
      const r = _near(_foeRiders(S, cav.side, end).filter(_standing));
      return r.t ? r : _wait();
    }
    const key = cav.side + end;
    const cache = S._guardFoes || (S._guardFoes = {});
    if (!cache[key] || cache[key].at !== S.o.now()) {
      const foes = [];
      S.cohorts.forEach(k => {
        if (k.side === cav.side) return;
        k.figs.forEach(u => {
          if (!_standing(u) || Math.abs(u.x - e.x) > M.guardReach) return;
          if (end === 'top' ? u.y < ey + M.guardSlack : u.y > ey - M.guardSlack) foes.push(u);
        });
      });
      cache[key] = { at: S.o.now(), foes };
    }
    const r = _near(cache[key].foes.filter(_standing));
    return r.t ? r : _wait();
  }

  // ── The charge cycle: a squadron wheels back and charges again together ────────
  // (battle.js's rider loop asks these.) Its standing riders' middle up and down the field, and how
  // many are still re-forming (wheeling back with their re-arm to come), once a step.
  function _squadron(S, c) {
    const now = S.o.now();
    if (c._sqAt === now) return c._sq;
    let n = 0, sy = 0, forming = 0;
    c.figs.forEach(u => {
      if (!_standing(u)) return;
      n++; sy += u.y;
      if (u.cavState === 'peel' && u.peelTimer > 0) forming++;
    });
    c._sqAt = now;
    c._sq = { n, y: n ? sy / n : null, forming };
    return c._sq;
  }
  // Inside the horse's ground up and down the field (S.o.cavY), as battle.js clamps every rider.
  const _clampY = (S, y) => (S.o.cavY ? Math.max(S.o.cavY[0], Math.min(S.o.cavY[1], y)) : y);
  // Where a wing guarding an end re-forms, up and down the field: just beyond that end (guardOff),
  // where it waits — or null with no line.
  function _guardY(S, side, w) {
    const L = S.line && S.line[side], c = L && L[w === 0 ? 'top' : 'bottom'], e = c && _edge(c);
    return e ? _clampY(S, w === 0 ? e.y0 - V().guardOff : e.y1 + V().guardOff) : null;
  }
  /** Where a rider wheels back to after a charge, up and down the field: his squadron's middle — a
   *  wing guarding an end (the Horse answer), that end, unless it has been sent in (Charge). */
  function cavRallyY(cav) {
    const S = _S(), c = S && S.of && S.of.get(cav);
    if (!c) return null;
    const w = cav._fWing;
    if (w != null && S.guard && S.guard[cav.side][w] && !S.charge[cav.side][w]) {
      const gy = _guardY(S, cav.side, w);
      if (gy != null) return gy;
    }
    return _squadron(S, c).y;
  }
  /** Whether a re-armed rider may charge again: his squadron has (mostly) re-formed. */
  function squadronFormed(cav) {
    const S = _S(), c = S && S.of && S.of.get(cav);
    if (!c) return true;
    const q = _squadron(S, c);
    return q.forming <= q.n * window.BATTLE_SIM_V2.horse.reform;
  }

  // ── Slowed time while the player weighs an answer ───────────────────────────
  let _slow = false;
  /** The share of time the battle runs at: BATTLE_SIM_V2.moments.slow while a moment is open. */
  const slow = () => (_slow ? V().slow : 1);
  const setSlow = on => { _slow = !!on; };

  II.battleSim = Object.assign(II.battleSim || {}, {
    _momentsTick: tick,
    _momentsHeat: heat,
    _foeRiders,
    cavRallyY,
    cavPeel,
    squadronFormed,
    moments,
    guards,
    kindName: _kindName,
    answer,
    cavTarget,
    slow,
    setSlow,
  });
})();

;
// js/battle-sim-ai.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-sim-ai.js — battle engine v2: the AI's plan (docs/features/Implemented/battle-engine-v2.md
// §13, 2d). Its formation: of those its culture may take (II.flavour.formations), the
// one its army and the enemy's suit — each scores its base, its matchup terms and a
// roll (BATTLE_SIM_V2.ai), so no two battles go quite alike; and its plan before the charge
// (§15), its front and its horse, the same way. Its character — Bold, Steady or Cautious,
// from its doctrine's aggression — leans those choices and sets how fast it answers. (Its moments it answers in
// battle-sim-moments.js.) Same namespace as battle-sim.js.
//
// Load order: AFTER battle-sim.js, BEFORE battle.js.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const _answer = { a: null, d: null };   // combat ticks each AI side takes to answer a moment

  /** An AI side's character from its doctrine's aggression: 'bold' | 'steady' | 'cautious'. */
  function persona(aggression) {
    const P = window.BATTLE_SIM_V2.ai.personas;
    return aggression == null ? 'steady' : aggression >= P.boldFrom ? 'bold' : aggression < P.cautiousTo ? 'cautious' : 'steady';
  }
  const _who = o => o.character || persona(o.aggression);   // (its general's own, else its people's)
  const _lean = (o, kind, key) => ((window.BATTLE_SIM_V2.ai.personas[_who(o)][kind] || {})[key] || 0);

  /** The formation an AI side takes for the battle. o: { side, fid — its faction, aggression —
   *  its doctrine's (or none), character — its general's (or none), own / foe — { heavy, light, cav, arc } figures, rng — the
   *  battle's seeded roll }. The battle sandbox may name one (options.aiFormation). */
  function aiFormation(o) {
    if (o.side) _answer[o.side] = window.BATTLE_SIM_V2.ai.personas[_who(o)].answer;
    const opts = (II.flavour && II.flavour.formations(o.fid)) || ['standard'];
    const forced = II.battleSim.options.aiFormation;
    if (forced) return opts.includes(forced) ? forced : 'standard';
    const A = window.BATTLE_SIM_V2.ai;
    const share = (s, k) => { const n = s.heavy + s.light + s.cav + s.arc; return n ? s[k] / n : 0; };
    const at = {};
    ['heavy', 'light', 'cav', 'arc'].forEach(k => {
      at['own' + k[0].toUpperCase() + k.slice(1)] = share(o.own, k);
      at['foe' + k[0].toUpperCase() + k.slice(1)] = share(o.foe, k);
    });
    const fits = fm => { const n = A.needs[fm]; return !n || (o.own.heavy > 0 && o.own.light >= n.lightPerHeavy * o.own.heavy); };
    let best = 'standard', top = -Infinity;
    opts.filter(fits).forEach(fm => {
      const t = A.terms[fm] || {};
      const s = (A.base[fm] || 0) + _lean(o, 'form', fm) + Object.keys(t).reduce((a, k) => a + t[k] * (at[k] || 0), 0) + o.rng() * A.whim;
      if (s > top) { top = s; best = fm; }
    });
    return best;
  }

  /** The AI side's plan before the charge (battle-line.js setPlan): { front, horse }. Its
   *  front by the foot's odds (its share of the figures less the enemy's), its horse by the
   *  horse's; a massed wing's end is a roll. o as aiFormation's. */
  function aiPlan(o) {
    const P = window.BATTLE_SIM_V2.ai.plan, whim = window.BATTLE_SIM_V2.ai.whim;
    const n = s => s.heavy + s.light + s.cav + s.arc || 1;
    const odds = {
      footOdds: (o.own.heavy + o.own.light) / n(o.own) - (o.foe.heavy + o.foe.light) / n(o.foe),
      cavOdds: o.own.cav / n(o.own) - o.foe.cav / n(o.foe),
    };
    const pick = (table, kind) => Object.keys(table).reduce((best, k) => {
      const t = table[k], s = t.base + _lean(o, kind, k) + Object.keys(t).reduce((a, x) => a + (x === 'base' ? 0 : t[x] * odds[x]), 0) + o.rng() * whim;
      return !best || s > best.s ? { k, s } : best;
    }, null).k;
    const front = { wide: 1, even: 0, deep: -1 }[pick(P.front, 'front')];
    const horse = !o.own.cav ? 'both' : pick(P.horse, 'horse') === 'massed' ? (o.rng() < 0.5 ? 'top' : 'bottom') : 'both';
    return { front, horse };
  }

  /** Combat ticks an AI side takes to answer a moment (battle-sim-moments.js): its
   *  character's, else the default. */
  function aiAnswerTicks(side) {
    return _answer[side] != null ? _answer[side] : window.BATTLE_SIM_V2.moments.aiDelayTicks;
  }

  /** What it really waits: its character's time, and the campaign's difficulty on top (AI_BALANCE.aiAnswerExtra). */
  function aiReaction(side) {
    return Math.max(0, aiAnswerTicks(side) + ((window.AI_BALANCE && window.AI_BALANCE.aiAnswerExtra) || 0));
  }

  II.battleSim = Object.assign(II.battleSim || {}, { aiFormation, aiPlan, aiAnswerTicks, aiReaction, aiPersona: persona,
    aiResetAnswers: () => { _answer.a = _answer.d = null; } });
})();

;
// js/battle-sim-stratagems.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-sim-stratagems.js — battle engine v2, Phase 3a: stratagems (docs/features/
// battle-engine-v2.md §16a). Besides Rally, a side holds one from its general's main path, one
// from its people and one from a good omen (BATTLE_SIM_V2.stratagems), each once a battle:
// instant, timed (a few seconds) or conditional (armed, it fires at its moment). It is offered
// only if the troops it needs stand on the field, and leaves the dock once they are gone.
//
// Each is a hook on a mechanic the battle already has, asked through the functions below: the
// charge's shake (battle-sim-combat.js struckByHorse, battle.js _cavStrike — braced), a cohort's
// break (combat(), battle-morale.js breakStep — onBreak), a reserve stepping into the line
// (battle-line.js _join — onJoin), the horse's targeting (battle-sim-moments.js cavTarget), the
// archers' pick (battle-vfx.js fireVolley — archerPool) and the army's shocks. The player spends
// them from the dock (battle-sim-ui.js); an AI side under the same rules, through the same
// spend(), once its trigger has held for its character's answer delay. Same namespace as
// battle-sim.js.
//
// Load order: AFTER battle-sim-ai.js, BEFORE battle.js.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const D = () => window.BATTLE_SIM_V2.stratagems;
  const _S = () => II.battleSim._state();
  const _standing = u => u.alive && !u.routed;
  const _foe = side => (side === 'a' ? 'd' : 'a');
  const HZ = () => window.BATTLE_SIM_HZ || 50;
  const PATHS = ['warrior', 'commander', 'tactician', 'statesman'];

  /** A general's main path: the one he holds most skills in (a tie to the first); none without. */
  function mainPath(gen) {
    const n = {};
    ((gen && gen.skills) || []).forEach(id => {
      const s = typeof GENERAL_SKILL_TREE !== 'undefined' && GENERAL_SKILL_TREE.find(x => x.id === id);
      if (s) n[s.path] = (n[s.path] || 0) + 1;
    });
    let best = null;
    PATHS.forEach(p => { if ((n[p] || 0) > (best ? n[best] : 0)) best = p; });
    return best;
  }

  // ── Reading the field ───────────────────────────────────────────────────────
  const _figs = (S, side, cls) => {
    const out = [];
    S.cohorts.forEach(c => { if (c.side === side && (!cls || c.cls === cls)) c.figs.forEach(u => { if (_standing(u)) out.push(u); }); });
    return out;
  };
  const _foot = (S, side) => _figs(S, side, 'inf');
  // The riders who loose a Parthian shot: not a people's lancers (the Grivpanvar carry the kontos).
  const _bows = (S, side) => _figs(S, side, 'cav').filter(u => !(u.traits && u.traits.kontos));
  function _has(S, side, what) {
    // (A people's reserve — the triarii, with the hasta — is none Pila can use; only Pila needs one.)
    if (what === 'reserve') return II.battleLine.reserves(side).some(c => !c.reserve);
    const cls = what === 'horse' ? 'cav' : 'arc';
    return S.cohorts.some(c => c.side === side && c.cls === cls && c.figs.some(_standing));
  }
  function _needsMet(S, side, id) {
    const n = D().list[id].needs || {};
    return (n.own || []).every(w => _has(S, side, w)) && (n.foe || []).every(w => _has(S, _foe(side), w));
  }
  function _nearest(list, u, range) {
    let t = null, d = range;
    list.forEach(e => {
      const dd = Math.hypot(e.x - u.x, e.y - u.y);
      if (dd < d) { d = dd; t = e; }
    });
    return t ? { t, d } : null;
  }
  // A wing's standing riders (wing 0 at the top of the field), and the enemy's riders on an
  // end's half of it (battle-sim-moments.js).
  const _wing = (S, side, w) => _figs(S, side, 'cav').filter(u => u._fWing === w);
  const _foeRidersOn = (S, side, end) => II.battleSim._foeRiders(S, side, end);
  const _free = (S, side, w) => _wing(S, side, w).length > 0 && !_foeRidersOn(S, side, w ? 'bottom' : 'top').length;

  // ── The battle's stratagems ─────────────────────────────────────────────────

  /** At the charge (battle.js, after II.battleSim.begin): each side's stratagems from its
   *  sources. o: { a / d: { gen — its general, people — its faction, omen — the rolled omen's
   *  one-shots (the attacker's) }, names: { a, d }, log(text, colour), peel(cav) — a rider wheels
   *  back to re-form, as after a charge (battle.js), w — the field's width }. The battle sandbox
   *  may name a side's list (options.stratagems). */
  function setup(o) {
    const S = _S();
    if (!S) return;
    const T = D(), force = II.battleSim.options.stratagems || {};
    S.strat = { o };
    ['a', 'd'].forEach(side => {
      const src = o[side] || {}, ids = [];
      const om = Object.keys(T.omen).find(k => src.omen && src.omen[k]);
      [T.general[mainPath(src.gen)], T.people[src.people], om && T.omen[om]].forEach(id => {
        if (id && T.list[id] && !ids.includes(id)) ids.push(id);
      });
      const offered = (force[side] || ids).filter(id => T.list[id] && _needsMet(S, side, id));
      S.strat[side] = { offered, used: new Set(), armed: new Set(), until: {}, seen: {}, braceUntil: -Infinity, gap: null };
    });
  }

  const _st = side => { const S = _S(); return S && S.strat ? S.strat[side] : null; };
  function _log(S, side, text) {
    const o = S.strat.o;
    if (o.log) o.log((o.names && o.names[side] || side) + ' — ' + text, side === 'a' ? '#ffcc44' : '#ff9944');
  }
  // A conditional one fires: out of the dock, into the log.
  function _fire(S, side, id, text) {
    const st = S.strat[side];
    st.armed.delete(id);
    st.used.add(id);
    _log(S, side, text || D().list[id].name);
  }

  /** A side's stratagems in the dock now: [{ id, name, state }] — 'ready', 'armed', or the share
   *  of its time left (0–1) while one runs. Spent, or the troops it needs gone, it isn't listed. */
  function stratagems(side) {
    const S = _S(), st = _st(side);
    if (!st) return [];
    const now = S.o.now(), L = D().list;
    return st.offered.filter(id => (!st.used.has(id) || st.until[id] > now) && _needsMet(S, side, id)).map(id => ({
      id, name: L[id].name,
      state: st.armed.has(id) ? 'armed' : st.until[id] > now ? (st.until[id] - now) / (L[id].secs * HZ()) : 'ready',
    }));
  }
  /** The ?'s rows for a side: Rally's, then each it was offered — [{ name, does, when }]. */
  function tip(side) {
    const st = _st(side), T = D();
    return [T.rally].concat(st ? st.offered.map(id => T.list[id]) : []).map(x => ({ name: x.name, does: x.does, when: x.when }));
  }
  /** A side's, as its enemy sees them scouted: [{ name, spent }]. */
  function view(side) {
    const S = _S(), st = _st(side);
    if (!st) return [];
    return st.offered.map(id => ({ name: D().list[id].name, spent: st.used.has(id) && !(st.until[id] > S.o.now()) }));
  }

  // What an instant or timed one does when spent (a timed one's hooks read it while it runs).
  // false: nothing it could act on now — it stays in the dock.
  const ACT = {
    charge(S, side, x) {
      const riders = _figs(S, side, 'cav').filter(u => u.cavState === 'peel');
      riders.forEach(u => { u.cavState = 'approach'; u.chargeReady = true; u.peelTimer = 0; u._rearmMult = x.rearmMult; });
      return riders.length > 0;
    },
    focus: () => true,
    raid: () => true,
    parth(S, side, x) {
      const foes = _figs(S, _foe(side));
      let any = false;
      _bows(S, side).forEach(u => {
        const n = _nearest(foes, u, x.range);
        if (!n) return;
        const a = II.battle.launchArrow(u, n.t);
        if (a) a.weight = D().missileWeight;
        any = true;
        if (n.d <= x.fight) S.strat.o.peel(u);
      });
      return any;
    },
    cry(S, side, x) { II.battleMorale.shock(_foe(side), x.shock); return true; },
    volley(S, side) {
      const out = II.battle.fireVolley(false, side, true) || [];
      out.forEach(a => { a.weight = D().missileWeight; });
      return out.length > 0;
    },
  };

  /** Spend a stratagem — the player's tap and the AI's call alike: an instant one acts, a timed
   *  one starts, a conditional one is armed. Returns true if it did. */
  function spend(side, id) {
    const S = _S(), st = _st(side), x = D().list[id];
    if (!st || !x || !st.offered.includes(id) || st.used.has(id) || st.armed.has(id) || !_needsMet(S, side, id)) return false;
    if (x.kind === 'cond') { st.armed.add(id); return true; }
    if (!ACT[id](S, side, x)) return false;
    st.used.add(id);
    if (x.kind === 'timed') st.until[id] = S.o.now() + x.secs * HZ();
    _log(S, side, x.name);
    return true;
  }

  // ── The hooks ───────────────────────────────────────────────────────────────

  /** A charge's blow lands on t (battle-sim-combat.js struckByHorse, then battle.js _cavStrike):
   *  true while t's side is braced — its foot lose no nerve to the charge, its army no shock. An
   *  armed Brace starts at the first blow on the foot and holds `secs`. */
  function braced(t) {
    const S = _S(), st = _st(t.side);
    if (!st || t.type === 'cav') return false;
    const now = S.o.now();
    if (st.braceUntil > now) return true;
    if (!st.armed.has('brace')) return false;
    st.braceUntil = now + D().list.brace.secs * HZ();
    _fire(S, t.side, 'brace');
    return true;
  }

  /** Whether a side's Brace runs now (battle-sim-combat.js terrified: a beast's terror costs
   *  nothing then). Unlike braced, it never sets an armed one off. */
  function bracing(side) {
    const S = _S(), st = _st(side);
    return !!st && st.braceUntil > S.o.now();
  }

  /** The men a side's archers shoot at (battle-vfx.js fireVolley, each archer's pick): while
   *  Concentrate fire runs, only the enemy's front cohort with least nerve; else `pool`. */
  function archerPool(side, pool) {
    const S = _S(), st = _st(side);
    if (!st || !(st.until.focus > S.o.now())) return pool;
    const now = S.o.now();
    if (!st.focusAt || st.focusAt.at !== now) {
      const L = S.line && S.line[_foe(side)];
      const c = L && L.cohorts.filter(k => !k.broken && k.lastN && II.battleTraits.breaks(k.co)).reduce((m, k) => (!m || k.coh < m.coh ? k : m), null);
      st.focusAt = { at: now, men: c ? c.figs.filter(_standing) : [] };
    }
    return st.focusAt.men.length ? st.focusAt.men : pool;
  }

  /** A reserve cohort steps into the line in the fight (battle-line.js _join): with Pila armed,
   *  it throws as it comes up to the enemy (tick). */
  function onJoin(side, co) {
    const S = _S(), st = _st(side);
    // (A people's reserve — the triarii — carries the hasta: the Pila wait for the next.)
    if (!st || !st.armed.has('pila') || co.reserve) return;
    const k = S.cohorts.find(c => c.co === co);
    if (!k) return;
    k.pila = true;
    st.armed.delete('pila');
    st.used.add('pila');
  }

  /** A cohort of `side` breaks (battle-sim-combat.js, battle-morale.js breakStep): true if its
   *  side's Close ranks takes it — no neighbour shaken, no shock on its army. The enemy's armed
   *  Through the gap sends a free wing at the gap it leaves. */
  function onBreak(side, co, y0, y1) {
    const S = _S();
    if (!S || !S.strat) return false;
    const fs = S.strat[_foe(side)], k = S.cohorts.find(c => c.co === co);
    if (fs && fs.armed.has('gap') && k && k.figs.length) {
      const w = [0, 1].find(w => _free(S, _foe(side), w));
      if (w != null) {
        fs.gap = { w, x: k.figs.reduce((a, u) => a + u.x, 0) / k.figs.length, y: (y0 + y1) / 2,
          until: S.o.now() + D().list.gap.secs * HZ() };
        _wing(S, _foe(side), w).forEach(u => { u._gapIn = false; });
        _fire(S, _foe(side), 'gap');
      }
    }
    const st = S.strat[side];
    if (st && st.armed.has('close')) { _fire(S, side, 'close'); return true; }
    return false;
  }

  /** Where a rider under a stratagem's orders rides (battle-sim-moments.js cavTarget asks first):
   *  { t, d, ride } — `ride`: at a full stride up and down the field too — or null, today's charge
   *  at the nearest enemy; undefined — no orders. */
  function cavTarget(cav) {
    const S = _S(), st = _st(cav.side);
    if (!st) return undefined;
    const go = (x, y) => ({ t: { x, y, alive: true }, d: Math.hypot(x - cav.x, y - cav.y), ride: true });
    // Ride round: back behind its army, along it, then the other wing's fight.
    if (cav._ride) {
      const r = cav._ride;
      if (!r.leg && Math.abs(cav.x - r.x) > 8) return go(r.x, cav.y);
      r.leg = 1;
      if (Math.abs(cav.y - r.y) > 12) return go(r.x, r.y);
      cav._ride = null;
      return undefined;
    }
    const now = S.o.now();
    if (st.until.raid > now) {
      const n = _nearest(_figs(S, _foe(cav.side), 'arc'), cav, Infinity);
      if (n) return { t: n.t, d: n.d, ride: true };
    }
    const g = st.gap;
    if (g && g.until > now && cav._fWing === g.w) {
      if (!cav._gapIn) {
        if (Math.hypot(g.x - cav.x, g.y - cav.y) > D().list.gap.reach) return go(g.x, g.y);
        cav._gapIn = true;
      }
      return null;
    }
    return undefined;
  }

  // ── Each combat tick ────────────────────────────────────────────────────────

  // An AI side's triggers: when each is worth spending (or arming), read off the field.
  const _bold = side => II.battleSim.aiAnswerTicks(side) <= window.BATTLE_SIM_V2.ai.personas.bold.answer;
  const _near = (list, others, r) => list.some(u => others.some(e => Math.abs(e.x - u.x) < r && Math.abs(e.y - u.y) < r));
  const AI = {
    charge: (S, side) => S.o.now() - ((S.flankAt && S.flankAt[side]) || -Infinity) < HZ()
      && _figs(S, side, 'cav').some(u => u.cavState === 'peel'),
    brace: (S, side) => _figs(S, _foe(side), 'cav').length > _figs(S, side, 'cav').length,
    focus: (S, side) => { const L = S.line && S.line[_foe(side)]; return !!L && L.cohorts.some(k => !k.broken && k.lastN && k.coh < 50 && II.battleTraits.breaks(k.co)); },
    terms: (S, side) => _bold(side) || II.battleMorale.band(_foe(side)) !== 'steady',
    pila: () => true,
    round: (S, side) => [0, 1].some(w => {
      const mine = _wing(S, side, w).length, theirs = _foeRidersOn(S, side, w ? 'bottom' : 'top').length;
      const mine2 = _wing(S, side, 1 - w).length, theirs2 = _foeRidersOn(S, side, w ? 'top' : 'bottom').length;
      return mine > theirs && theirs2 > 0 && mine2 <= theirs2;
    }),
    parth: (S, side) => {
      const mine = _bows(S, side), theirs = _figs(S, _foe(side), 'cav');
      return mine.length < theirs.length * 0.8 && _near(mine, theirs, D().list.parth.fight);
    },
    raid: (S, side) => _figs(S, _foe(side), 'arc').length >= _figs(S, _foe(side)).length * 0.3
      && _figs(S, _foe(side), 'cav').length <= _figs(S, side, 'cav').length / 4,
    close: (S, side) => !II.battleLine.reserves(side).length && !!S.line && !!S.line[side]
      && S.line[side].cohorts.some(k => k.coh < window.BATTLE_SIM_V2.moments.breakingNerve),
    cry: (S, side) => { const v = II.battleMorale.value(_foe(side)); return v > 0 && v < window.MORALE.bands.wavering + 5; },
    gap: (S, side) => [0, 1].some(w => _free(S, side, w)),
    volley: () => true,
  };

  /** Each combat tick, after the moments (battle-sim-combat.js): the armed ones that fire on the
   *  field's state (Offer terms, Ride round), a relieving cohort's Pila, the AI's spending. */
  function tick(S) {
    if (!S.strat) return;
    const T = D(), M = window.BATTLE_SIM_V2.moments;
    ['a', 'd'].forEach(side => {
      const st = S.strat[side];
      // Offer terms: the enemy's shakiest front cohort under the Breaking mark yields.
      if (st.armed.has('terms')) {
        const L = S.line && S.line[_foe(side)];
        const c = L && L.cohorts.filter(k => !k.broken && k.lastN && !k.co._v2Rest && k.coh < M.breakingNerve && II.battleTraits.breaks(k.co))
          .sort((p, q) => p.coh - q.coh)[0];
        if (c) {
          II.battleSim._breakCohort(S, c);
          _fire(S, side, 'terms', 'Offer terms: a cohort lays down its arms');
        }
      }
      // Ride round: a wing with no enemy horse before it, while the other wing still has some.
      const L = S.line && S.line[side];
      if (st.armed.has('round') && L) {
        const w = [0, 1].find(w => _free(S, side, w) && !(S.charge && S.charge[side][w])
          && _foeRidersOn(S, side, w ? 'top' : 'bottom').length);
        if (w != null) {
          const dir = side === 'a' ? 1 : -1, rest = _figs(S, side).filter(u => u.type !== 'cav');
          const back = rest.length ? rest.reduce((m, u) => (dir * u.x < dir * m ? u.x : m), rest[0].x) - dir * T.list.round.back : null;
          const x = Math.max(10, Math.min((S.strat.o.w || Infinity) - 10, back == null ? 0 : back));
          const y = w ? L.y0 - M.guardOff : L.y1 + M.guardOff;
          _wing(S, side, w).forEach(u => { u._fWing = 1 - w; u._ride = { x, y, leg: 0 }; });
          _fire(S, side, 'round');
        }
      }
    });
    // Pila: a relieving cohort throws once it comes within reach of the enemy.
    const P = T.list.pila;
    S.cohorts.forEach(k => {
      if (!k.pila) return;
      const men = k.figs.filter(_standing);
      if (!men.length || k.broken) { k.pila = false; return; }
      const dir = k.side === 'a' ? 1 : -1, foes = _foot(S, _foe(k.side));
      const front = men.reduce((m, u) => (dir * u.x > dir * m.x ? u : m));
      if (!foes.some(e => Math.abs(e.y - front.y) < 40 && dir * (e.x - front.x) < P.reach)) return;
      const throwers = men.sort((p, q) => dir * (q.x - p.x)).slice(0, Math.ceil(men.length * P.share)), targets = [];
      throwers.forEach(u => {
        const n = _nearest(foes, u, P.range);
        if (!n) return;
        const a = II.battle.launchArrow(u, n.t);
        if (a) { a.weight = D().missileWeight; a.pilum = true; }
        targets.push(n.t);
      });
      II.battle.vfx.pilaVolley(throwers, targets);
      k.pila = false;
      _log(S, k.side, P.name);
    });
    // An AI side spends one its character's answer delay after its trigger first holds, if it
    // holds then (a trigger that lapses for longer than the delay starts again: charges come
    // and go).
    const t = S.combatTicks;
    ['a', 'd'].forEach(side => {
      if (!(S.o.ai && S.o.ai[side])) return;
      const st = S.strat[side], wait = II.battleSim.aiReaction(side);
      st.offered.forEach(id => {
        if (st.used.has(id) || st.armed.has(id) || !_needsMet(S, side, id)) return;
        const seen = st.seen[id];
        if (!AI[id](S, side)) { if (seen && t - seen.last > wait) st.seen[id] = null; return; }
        if (!seen) st.seen[id] = { first: t, last: t };
        else seen.last = t;
        if (t - st.seen[id].first >= wait) spend(side, id);
      });
    });
  }

  II.battleSim = Object.assign(II.battleSim || {}, {
    stratSetup: setup,
    stratagems,
    stratTip: tip,
    stratView: view,
    spend,
    braced,
    bracing,
    archerPool,
    stratJoin: onJoin,
    stratOnBreak: onBreak,
    stratCavTarget: cavTarget,
    stratMainPath: mainPath,
    _stratTick: tick,
  });
})();

;
// js/battle-sim-general.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-sim-general.js — battle engine v2, Phase 3b: the general on the field (docs/features/
// battle-engine-v2.md §16b). Where he stands matters: behind the left, the centre or the right of
// his line (the player's from a mark on his standard, battle-sim-ui.js; before the charge too); the
// cohorts in his reach lose less nerve and a Rally re-forms only those; once a battle he may lead
// the line for a few seconds, its blows harder, at the risk of a wound — which in the campaign
// holds his army some turns (generals.js). The command group battle-render.js draws follows him.
// An AI side's general rides to its worst stretch and leads when it is winning. Same namespace as
// battle-sim.js. Constants: BATTLE_SIM_V2.general.
//
// Load order: AFTER battle-sim-ai.js, BEFORE battle.js.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const D = () => window.BATTLE_SIM_V2.general;
  const _S = () => II.battleSim._state();
  const HZ = () => window.BATTLE_SIM_HZ || 50;
  const _standing = u => u.alive && !u.routed;
  const PLACES = ['top', 'centre', 'bottom'];
  let _cfg = null;   // this battle's: { a / d: { place } | null — a general leads the side; names, log, w }

  /** At a battle's start, before the plan (battle.js): o — { a, d: a general leads the side,
   *  names: { a, d }, log(text, colour), w — the field's width }. */
  function setup(o) {
    if (II.battleSim.options.generals === false) { _cfg = null; return; }
    _cfg = { a: o.a ? { place: 'centre' } : null, d: o.d ? { place: 'centre' } : null, names: o.names || {}, log: o.log, w: o.w };
  }
  function reset() { _cfg = null; }
  const has = side => !!(_cfg && _cfg[side]);
  function _log(side, text) {
    if (_cfg && _cfg.log) _cfg.log((_cfg.names[side] || side) + ' — ' + text, side === 'a' ? '#ffcc44' : '#ff9944');
  }

  // Where he would stand now: behind his foot's rearmost men at his place up and down its line;
  // leading, behind its first ranks there; wounded, carried further back. Null with no foot standing.
  function _target(S, side, g) {
    const V = D(), dir = side === 'a' ? 1 : -1;
    let rear = null, y0 = Infinity, y1 = -Infinity, a0 = Infinity, a1 = -Infinity;
    II.battleLine.cohorts(side).forEach(c => {
      if (c.cls !== 'inf') return;
      c.figs.forEach(u => {
        if (!_standing(u)) return;
        if (rear == null || dir * u.x < dir * rear) rear = u.x;
        if (u.y < a0) a0 = u.y;
        if (u.y > a1) a1 = u.y;
        if (c.front) { if (u.y < y0) y0 = u.y; if (u.y > y1) y1 = u.y; }
      });
    });
    if (rear == null) return null;
    if (y0 > y1) { y0 = a0; y1 = a1; }
    const h = y1 - y0, place = _cfg[side].place;
    const y = place === 'top' ? y0 + h / 6 : place === 'bottom' ? y1 - h / 6 : (y0 + y1) / 2;
    let x = rear - dir * V.back;
    if (g && g.wounded) x = rear - dir * (V.back + V.wound.back);
    else if (g && S && g.lead > S.o.now()) {
      let front = null;
      II.battleLine.cohorts(side).forEach(c => {
        if (c.cls !== 'inf') return;
        c.figs.forEach(u => { if (_standing(u) && Math.abs(u.y - y) < 40 && (front == null || dir * u.x > dir * front)) front = u.x; });
      });
      if (front != null) x = front - dir * V.lead.behind;
    }
    return { x: Math.max(14, Math.min((_cfg.w || Infinity) - 14, x)), y };
  }
  // The side's general in the fight (from the charge on).
  function _g(S, side) {
    if (!S || !has(side)) return null;
    const all = S.gen || (S.gen = {});
    if (!all[side]) {
      const t = _target(S, side, null);
      if (!t) return null;
      all[side] = { x: t.x, y: t.y, lead: -Infinity, leadUsed: false, wounded: false };
    }
    return all[side];
  }

  // ── His reach ────────────────────────────────────────────────────────────────
  function _inReach(S, c) {
    const g = S.gen && S.gen[c.side];
    if (!g || g.wounded || c.cx == null) return false;
    const R = D().reach, dx = (c.cx - g.x) / R.rx, dy = ((c.y0 + c.y1) / 2 - g.y) / R.ry;
    return dx * dx + dy * dy <= 1;
  }
  /** The share of the nerve a cohort loses (battle-sim-combat.js): less within its general's reach. */
  function nerve(S, c) { return _inReach(S, c) ? D().reachNerve : 1; }
  /** On its blows (battle-sim-combat.js): harder within its general's reach while he leads. */
  function blows(S, c) {
    const g = c && S.gen && S.gen[c.side];
    return g && g.lead > S.o.now() && _inReach(S, c) ? D().lead.blows : 1;
  }
  /** The stretch a side's Rally re-forms cohorts in (battle-morale.js rally): { y0, y1 }; false —
   *  none (its general wounded); null — anywhere (no general, or before the charge). */
  function rallyBand(side) {
    const S = _S(), g = S && S.gen && S.gen[side];
    if (!g) return null;
    if (g.wounded) return false;
    return { y0: g.y - D().reach.ry, y1: g.y + D().reach.ry };
  }

  // ── Orders ───────────────────────────────────────────────────────────────────
  /** Send a side's general to 'top' | 'centre' | 'bottom' of its line (before the charge too). */
  function send(side, place) {
    if (!has(side) || !PLACES.includes(place)) return false;
    _cfg[side].place = place;
    return true;
  }
  /** Lead the line, once a battle, in the fight. */
  function lead(side) {
    const S = _S(), g = _g(S, side);
    if (!g || g.leadUsed || g.wounded) return false;
    g.leadUsed = true;
    g.lead = S.o.now() + D().lead.secs * HZ();
    _log(side, 'the general leads the line!');
    return true;
  }

  /** A side's general for the field: { x, y, place, lead — the share of its time left or null,
   *  wounded, canLead, reach } or null (no general, or no foot standing). Before the charge, where
   *  he will stand. */
  function general(side) {
    if (!has(side)) return null;
    const S = _S(), g = S && S.gen && S.gen[side];
    const at = g || _target(S, side, null);
    if (!at) return null;
    const now = S ? S.o.now() : 0, V = D();
    return { x: at.x, y: at.y, place: _cfg[side].place, wounded: !!(g && g.wounded),
      lead: g && g.lead > now ? (g.lead - now) / (V.lead.secs * HZ()) : null,
      canLead: !!g && !g.leadUsed && !g.wounded, reach: V.reach };
  }
  /** Whether a side's general was wounded in this battle (battle.js, at its end: the campaign). */
  const wounded = side => { const S = _S(); return !!(S && S.gen && S.gen[side] && S.gen[side].wounded); };

  // ── Each combat tick ─────────────────────────────────────────────────────────
  // An AI side's general: to the stretch with most of its moments (a Breaking cohort counts
  // double; an open flank is the horse's), looked at every aiEvery ticks; he leads when his army's
  // morale stands his character's margin above the enemy's.
  function _ai(S, side, g) {
    const V = D(), L = S.line && S.line[side];
    if (L && S.moments && S.combatTicks % V.aiEvery === 0) {
      const score = { top: 0, centre: 0, bottom: 0 }, h = L.y1 - L.y0;
      S.moments[side].forEach(m => {
        const y = m.kind === 'breaking' ? (m.c.y0 + m.c.y1) / 2 : m.kind === 'gap' ? m.hole.y : m.kind === 'open' ? null : m.end === 'top' ? L.y0 : L.y1;
        if (y == null) return;
        score[y < L.y0 + h / 3 ? 'top' : y > L.y1 - h / 3 ? 'bottom' : 'centre'] += m.kind === 'breaking' ? 2 : 1;
      });
      const now = _cfg[side].place, best = PLACES.reduce((b, k) => (score[k] > score[b] ? k : b), now);
      if (score[best] > score[now]) _cfg[side].place = best;
    }
    const P = window.BATTLE_SIM_V2.ai.personas, t = II.battleSim.aiAnswerTicks(side);
    const margin = V.aiLead[t <= P.bold.answer ? 'bold' : t >= P.cautious.answer ? 'cautious' : 'steady'];
    const foe = side === 'a' ? 'd' : 'a';
    if (margin != null && !g.leadUsed && II.battleMorale.value(side) - II.battleMorale.value(foe) >= margin) lead(side);
  }

  /** Each combat tick, after the stratagems (battle-sim-combat.js): Lead's time and its wound roll,
   *  each general riding toward his place, an AI side's choices. */
  function tick(S) {
    if (!_cfg) return;
    const V = D(), now = S.o.now(), stepPx = V.ride * window.BATTLE_SIM_V2.combatEvery;
    ['a', 'd'].forEach(side => {
      const g = _g(S, side);
      if (!g) return;
      if (g.lead > now && S.o.rng() < V.lead.woundPerSec * window.BATTLE_SIM_V2.combatEvery / HZ()) {
        g.wounded = true;
        g.lead = -Infinity;
        II.battleMorale.shock(side, V.wound.shock);
        _log(side, 'the general is wounded! He is carried from the field.');
      }
      const t = _target(S, side, g);
      if (t) {
        const dx = t.x - g.x, dy = t.y - g.y, d = Math.hypot(dx, dy);
        const k = d > stepPx ? stepPx / d : 1;
        g.x += dx * k; g.y += dy * k;
      }
      if (S.o.ai && S.o.ai[side] && !g.wounded) _ai(S, side, g);
    });
  }

  II.battleSim = Object.assign(II.battleSim || {}, {
    genSetup: setup,
    genReset: reset,
    general,
    sendGeneral: send,
    leadGeneral: lead,
    generalWounded: wounded,
    genRallyBand: rallyBand,
    _genNerve: nerve,
    _genBlows: blows,
    _genTick: tick,
  });
})();

;
// js/battle-sim-ui.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-sim-ui.js — battle engine v2, Phase 2b: the player's moments on the field
// (docs/features/Implemented/battle-engine-v2.md §13, mock-up mockups/2b-moments.html). A marker
// sits where each moment is on the player's line — red for a threat (Lapped,
// Breaking, Gap), gold for a chance (Overlap, Open flank); a tap opens its one or two answers beside
// it and slows the battle while it is open; an answer, or a tap anywhere else, closes
// it. Before the charge the same layer holds the plan (§15): the player's front and horse
// as gold marks, the enemy's grey when scouted. Markers live in their own layer over the
// canvas (created here, so no entry point's markup changes), at the HUD's size. And the
// stratagems (§16a): the player's in the dock beside Rally, the enemy's in its card when
// scouted (battle-hud.js draws both). Styles: css/battle-hud.css §Moments, §Command dock.
//
// Load order: AFTER battle-sim-moments.js. battle.js calls II.battleSim.ui.frame each
// frame of a v2 battle.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const WORD = { lapped: 'Lapped', overlap: 'Overlap', breaking: 'Breaking', gap: 'Gap', open: 'Open flank' };
  let _root = null, _ans = null, _openId = null, _ansKey = '', _pickKind = null;
  const _marks = new Map();

  function _close() {
    _openId = null;
    _ansKey = '';
    _pickKind = null;
    if (_ans) _ans.hidden = true;
    II.battleSim.setSlow(false);
  }

  // The layer, once per page: in #battlearea, over the canvas.
  function _layer() {
    if (_root && _root.isConnected) return _root;
    const area = document.getElementById('battlearea');
    if (!area) return null;
    _root = document.createElement('div');
    _root.className = 'bmo';
    _ans = document.createElement('div');
    _ans.className = 'bmo__ans';
    _ans.hidden = true;
    _ans.addEventListener('click', e => {
      const b = e.target.closest('[data-ans]');
      if (!b || !_openId) return;
      e.stopPropagation();
      if (_openId === 'gen') {
        if (b.dataset.ans === 'lead') II.battleSim.leadGeneral(_genSide);
        else II.battleSim.sendGeneral(_genSide, b.dataset.ans);
      } else if (_openId.startsWith('plan:')) {
        const key = _openId.slice(5), v = b.dataset.ans;
        II.battleLine.setPlan(_planSide, { [key]: key === 'front' ? Number(v) : v });
      } else II.battleSim.answer(_openId, b.dataset.ans);
      _close();
    });
    // Pointing at a reserve kind's answer outlines the cohort it sends (_reserveFrame).
    _ans.addEventListener('pointerover', e => {
      const b = e.target.closest('[data-ans]');
      _pickKind = b && b.dataset.ans.startsWith('reserve:') ? b.dataset.ans.slice(8) : null;
    });
    _ans.addEventListener('pointerleave', () => { _pickKind = null; });
    _root.appendChild(_ans);
    area.appendChild(_root);
    // A tap anywhere but a marker or its answers closes the open one.
    document.addEventListener('pointerdown', e => {
      if (_openId && !e.target.closest('.bmo__mark, .bmo__ans')) _close();
    }, true);
    return _root;
  }

  function _marker(m) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'bmo__mark ' + (m.kind === 'overlap' || m.kind === 'open' ? 'bmo__mark--chance' : 'bmo__mark--threat');
    el.innerHTML = '<span class="bmo__pill"><i class="bmo__ico" aria-hidden="true"></i>' + WORD[m.kind] + '</span>'
      + '<span class="bmo__stem" aria-hidden="true"></span>';
    el.addEventListener('click', e => {
      e.stopPropagation();
      if (_openId === m.id) { _close(); return; }
      _openId = m.id;
      _ansKey = '';
      II.battleSim.setSlow(true);
    });
    return el;
  }

  // ── The plan before the charge (battle-engine-v2.md §15) ────────────────────
  // While the armies stand deployed: the player's front and horse as gold marks at the line
  // and at the wing — a tap offers the choices beside it — and the enemy's, read-only and
  // grey, if its host was scouted (else one grey mark).
  const FRONT = { 1: 'Wide', 0: 'Even', '-1': 'Deep' };
  const HORSE = { both: 'Both wings', top: 'Massed ▲', bottom: 'Massed ▼' };
  const _plans = new Map();
  let _planSide = null;
  function _planMark(id, cls) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'bmo__mark ' + cls;
    el.innerHTML = '<span class="bmo__pill"><i class="bmo__ico" aria-hidden="true"></i><span></span></span>'
      + '<span class="bmo__stem" aria-hidden="true"></span>';
    if (cls === 'bmo__mark--plan') el.addEventListener('click', e => {
      e.stopPropagation();
      if (_openId === id) { _close(); return; }
      _openId = id;
      _ansKey = '';
    });
    return el;
  }
  function _planFrame(o, root, sx, sy) {
    const want = [], L = II.battleLine;
    if (o.plan && o.side && L && L.active()) {
      const foe = o.side === 'a' ? 'd' : 'a', P = L.plan(o.side), at = L.planMarks(o.side);
      const Q = L.plan(foe), ft = L.planMarks(foe);
      _planSide = o.side;
      // (The player's horse is set by dragging its squadrons, battle-sim-setup.js — no mark.)
      if (at.front) want.push({ id: 'plan:front', cls: 'bmo__mark--plan', at: at.front, text: 'Front · ' + FRONT[P.front] });
      if (!II.battleSim.options.scouted) {
        if (ft.front) want.push({ id: 'foe:front', cls: 'bmo__mark--foe', at: ft.front, text: 'Not scouted' });
      } else {
        const fm = (window.FORMATION_INFO && FORMATION_INFO[Q.fm] && FORMATION_INFO[Q.fm].label) || 'Line';
        if (ft.front) want.push({ id: 'foe:front', cls: 'bmo__mark--foe', at: ft.front, text: fm + ' · ' + FRONT[Q.front] });
        if (ft.horse) want.push({ id: 'foe:horse', cls: 'bmo__mark--foe', at: ft.horse, text: 'Horse · ' + HORSE[Q.horse] });
      }
    }
    const seen = new Set();
    want.forEach(w => {
      seen.add(w.id);
      let el = _plans.get(w.id);
      if (!el) { el = _planMark(w.id, w.cls); root.insertBefore(el, _ans); _plans.set(w.id, el); }
      const x = Math.round(w.at.x * sx), y = Math.round(w.at.y * sy), label = el.querySelector('.bmo__pill > span');
      el.style.setProperty('--mx', x + 'px');
      el.style.setProperty('--my', y + 'px');
      if (label.textContent !== w.text) label.textContent = w.text;
      el.classList.toggle('is-open', _openId === w.id);
      if (_openId !== w.id) return;
      // Its choices beside it, the one in force lit.
      const key = w.id.slice(5), cur = String(L.plan(_planSide)[key]), ak = w.id + '|' + cur;
      if (ak !== _ansKey) {
        _ansKey = ak;
        _ans.innerHTML = L.planChoices(_planSide)[key].map(k => '<button type="button" class="bhud__seg-btn' + (k === cur ? ' active' : '')
          + '" data-ans="' + k + '">' + (key === 'front' ? FRONT[k] : HORSE[k]) + '</button>').join('');
      }
      _ans.style.setProperty('--mx', x + 'px');
      _ans.style.setProperty('--my', y + 'px');
      _ans.hidden = false;
    });
    _plans.forEach((el, id) => { if (!seen.has(id)) { el.remove(); _plans.delete(id); } });
    if (_openId && _openId.startsWith('plan:') && !seen.has(_openId)) _close();
  }

  // ── The general on the field (battle-sim-general.js, §16b) ───────────────────
  // A gold mark on the player's general's standard, before the charge and in the fight: a tap
  // offers Left · Centre · Right — and in the fight Lead, once — with a ? of the two rules; time
  // slows while it is open in the fight. Leading, his time drains under the words; wounded, the
  // mark is grey and offers nothing.
  const PLACE = { top: 'Left', centre: 'Centre', bottom: 'Right' };
  let _gen = null, _genSide = null;
  function _genFrame(o, root, sx, sy) {
    const g = o.side && (o.plan || o.live) ? II.battleSim.general(o.side) : null;
    if (!g) {
      if (_gen) { _gen.remove(); _gen = null; }
      if (_openId === 'gen') _close();
      return;
    }
    _genSide = o.side;
    if (!_gen) {
      _gen = document.createElement('button');
      _gen.type = 'button';
      _gen.innerHTML = '<span class="bmo__pill"><i class="bmo__ico" aria-hidden="true"></i><span></span><i class="bmo__time"></i></span>'
        + '<span class="bmo__stem" aria-hidden="true"></span>';
      _gen.addEventListener('click', e => {
        e.stopPropagation();
        const now = II.battleSim.general(_genSide);
        if (!now || now.wounded) return;
        if (_openId === 'gen') { _close(); return; }
        _openId = 'gen';
        _ansKey = '';
        if (II.battleSim.active()) II.battleSim.setSlow(true);
      });
      root.insertBefore(_gen, _ans);
    }
    const text = 'General · ' + (g.wounded ? 'Wounded' : g.lead != null ? 'Leading' : PLACE[g.place]);
    _gen.className = 'bmo__mark ' + (g.wounded ? 'bmo__mark--foe' : 'bmo__mark--plan') + (g.lead != null ? ' is-leading' : '');
    const label = _gen.querySelector('.bmo__pill > span');
    if (label.textContent !== text) label.textContent = text;
    if (g.lead != null) _gen.querySelector('.bmo__time').style.setProperty('--left', g.lead.toFixed(3));
    const x = Math.round(g.x * sx), y = Math.round((g.y - 18) * sy);
    _gen.style.setProperty('--mx', x + 'px');
    _gen.style.setProperty('--my', y + 'px');
    _gen.classList.toggle('is-open', _openId === 'gen');
    if (_openId !== 'gen') return;
    if (g.wounded) { _close(); return; }
    const lead = o.live && g.canLead, ak = 'gen|' + g.place + '|' + lead;
    if (ak !== _ansKey) {
      _ansKey = ak;
      _ans.innerHTML = Object.keys(PLACE).map(k => '<button type="button" class="bhud__seg-btn' + (k === g.place ? ' active' : '')
        + '" data-ans="' + k + '">' + PLACE[k] + '</button>').join('')
        + (lead ? '<button type="button" class="bhud__seg-btn" data-ans="lead">Lead</button>' : '')
        + II.help.mark('<div class="strat-tip">' + window.BATTLE_SIM_V2.general.tip.map(r => '<span class="strat-tip__name">' + r.name
          + '</span><span class="strat-tip__does">' + r.does + '</span><span class="strat-tip__when">' + r.when + '</span>').join('') + '</div>', 'The general');
    }
    _ans.style.setProperty('--mx', x + 'px');
    _ans.style.setProperty('--my', y + 'px');
    _ans.hidden = false;
  }

  // ── Choosing the reserve (§18) ──────────────────────────────────────────────
  // While a moment's reserve answers are open, each reserve cohort carries its name over it; the
  // kind pointed at has the cohort it sends outlined, and its way to the end or the gap drawn.
  const _tags = [];
  let _pick = null, _way = null;
  // A cohort's men as drawn (battle-render.js: a figure's sprite stands `anchor` rows above its y, its
  // ground row `BASELINE` down the cell, at the sprites' art scale), in field px.
  function _box(co) {
    const US = window.UnitSprites, k = US.artScale(window.BATTLE_SPRITE_ZOOM || 2);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    co.figs.forEach(u => {
      if (!u.alive || u.routed) return;
      const cls = u._sprClass || 'heavy', cell = US.cellFor(cls), an = US.anchorFor(cls), base = US.BASELINE[cls] || cell.h;
      const hw = cell.w / 2 * k, top = u.y - an * k, bot = u.y + (base - an) * k;
      if (u.x - hw < x0) x0 = u.x - hw; if (u.x + hw > x1) x1 = u.x + hw; if (top < y0) y0 = top; if (bot > y1) y1 = bot;
    });
    return x0 === Infinity ? null : { x0, x1, y0, y1 };
  }
  function _reserveFrame(o, root, sx, sy, m) {
    const L = II.battleLine, on = !!(m && m.answers.some(a => a.key.startsWith('reserve:')));
    const list = on ? L.reserves(o.side) : [];
    let n = 0;
    list.forEach(co => {
      const b = _box(co);
      if (!b) return;
      let el = _tags[n];
      if (!el) { el = document.createElement('span'); el.className = 'bmo__tag'; root.insertBefore(el, _ans); _tags.push(el); }
      const k = L.reserveKind(co), a = m.answers.find(x => x.key === 'reserve:' + k), text = a ? a.label.replace(/ · \d+$/, '') : '';
      if (el.textContent !== text) el.textContent = text;
      el.style.setProperty('--mx', Math.round((b.x0 + b.x1) / 2 * sx) + 'px');
      el.style.setProperty('--my', Math.round((b.y0 - 6) * sy) + 'px');
      el.hidden = false;
      n++;
    });
    for (let i = n; i < _tags.length; i++) _tags[i].hidden = true;
    const co = on && _pickKind ? L.nextReserve(o.side, _pickKind, m.co ? { co: m.co } : m.kind === 'gap' ? { y: m.y } : { end: m.end }) : null, b = co && _box(co);
    if (!_pick) {
      _pick = document.createElement('span'); _pick.className = 'bmo__pick'; root.insertBefore(_pick, _ans);
      _way = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); _way.setAttribute('class', 'bmo__way');
      _way.innerHTML = '<path/>'; root.insertBefore(_way, _pick);
    }
    _pick.hidden = !b;
    _way.style.display = b ? '' : 'none';
    if (!b) return;
    const x0 = (b.x0 - 4) * sx, y0 = (b.y0 - 4) * sy, x1 = (b.x1 + 4) * sx, y1 = (b.y1 + 4) * sy;
    _pick.style.setProperty('--mx', Math.round(x0) + 'px');
    _pick.style.setProperty('--my', Math.round(y0) + 'px');
    _pick.style.setProperty('--mw', Math.round(x1 - x0) + 'px');
    _pick.style.setProperty('--mh', Math.round(y1 - y0) + 'px');
    // Its way: from the cohort's front to the spot (the end, or the gap), bowed up a little.
    const dir = o.side === 'a' ? 1 : -1, fx = (dir > 0 ? x1 : x0), fy = (y0 + y1) / 2, tx = m.x * sx, ty = m.y * sy;
    _way.firstChild.setAttribute('d', 'M' + Math.round(fx) + ' ' + Math.round(fy) + ' Q' + Math.round((fx + tx) / 2) + ' '
      + Math.round(Math.min(fy, ty) - 40 * sy) + ' ' + Math.round(tx) + ' ' + Math.round(ty));
  }

  // ── The guarding horse (the Horse answer, §18) ──────────────────────────────
  // A gold mark on each wing guarding an end, while it does, so the order is seen to stand.
  const _guardMarks = new Map();
  function _guardFrame(o, root, sx, sy) {
    const list = o.live && o.side ? II.battleSim.guards(o.side) : [], seen = new Set();
    list.forEach(g => {
      seen.add(g.w);
      let el = _guardMarks.get(g.w);
      if (!el) {
        el = document.createElement('div');
        el.className = 'bmo__mark bmo__mark--plan bmo__mark--still';
        el.innerHTML = '<span class="bmo__pill"><i class="bmo__ico" aria-hidden="true"></i>Horse · Guarding</span><span class="bmo__stem" aria-hidden="true"></span>';
        root.insertBefore(el, _ans);
        _guardMarks.set(g.w, el);
      }
      el.style.setProperty('--mx', Math.round(g.x * sx) + 'px');
      el.style.setProperty('--my', Math.round((g.y - 8) * sy) + 'px');
      _clear(el, root);
    });
    _guardMarks.forEach((el, w) => { if (!seen.has(w)) { el.remove(); _guardMarks.delete(w); } });
  }
  // A mark lying over another (the guard's over an Open flank at its wing — the user's screenshots,
  // 2026-11-02) stands above it instead.
  function _clear(el, root) {
    const others = [...root.querySelectorAll('.bmo__mark')].filter(o => o !== el && !o.classList.contains('bmo__mark--still'));
    for (let i = 0; i < 3 && others.length; i++) {
      const r = el.getBoundingClientRect();
      const hit = others.find(o => { const q = o.getBoundingClientRect(); return q.width && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top; });
      if (!hit) return;
      const lift = r.bottom - hit.getBoundingClientRect().top + 4;
      el.style.setProperty('--my', (parseFloat(el.style.getPropertyValue('--my')) - lift) + 'px');
    }
  }

  // ── The stratagems (battle-sim-stratagems.js, §16a) ──────────────────────────
  // The player's in the dock beside Rally, and the enemy's in its card when its host was scouted.
  function _stratFrame(side) {
    const hud = II.battle && II.battle.hud;
    if (!hud || !hud.stratagems) return;
    const on = !!side && II.battleSim.active();
    hud.stratagems(on ? II.battleSim.stratagems(side) : [], on ? II.battleSim.stratTip(side) : null, id => II.battleSim.spend(side, id));
    if (side) hud.foeStratagems(side === 'a' ? 'def' : 'atk', on && II.battleSim.options.scouted ? II.battleSim.stratView(side === 'a' ? 'd' : 'a') : []);
  }

  /** Every frame of a v2 battle: the player's moments where they are now, and the stratagems.
   *  o: { w, h — the field in battle px, live — the lines are fighting, plan — the armies stand
   *  before the charge, side — the player's ('a' | 'd') }. */
  // The battle area's size, kept by a ResizeObserver (it reads it after layout, for free): read
  // here every frame, it forced a layout of whatever the HUD had just written.
  let _area = null, _areaW = 0, _areaH = 0, _areaObs = null;
  function _areaSize(area) {
    if (area === _area) return;
    if (_areaObs) _areaObs.disconnect();
    _area = area; _areaW = area.clientWidth; _areaH = area.clientHeight;
    _areaObs = new ResizeObserver(() => { _areaW = area.clientWidth; _areaH = area.clientHeight; });
    _areaObs.observe(area);
  }

  function frame(o) {
    _stratFrame(o.side);
    const root = _layer();
    if (!root) return;
    const list = o.live && o.side ? II.battleSim.moments(o.side) : [];
    _areaSize(root.parentElement);
    const sx = _areaW / o.w, sy = _areaH / o.h;
    _planFrame(o, root, sx, sy);
    // (Setting up your cohorts before the charge: battle-sim-setup.js.)
    if (II.battleSim.setupFrame) II.battleSim.setupFrame(o, root, sx, sy);
    _genFrame(o, root, sx, sy);
    _reserveFrame(o, root, sx, sy, list.find(m => m.id === _openId) || null);
    const seen = new Set();
    list.forEach(m => {
      seen.add(m.id);
      let el = _marks.get(m.id);
      if (!el) { el = _marker(m); root.insertBefore(el, _ans); _marks.set(m.id, el); }
      const x = Math.round(m.x * sx), y = Math.round(m.y * sy);
      el.style.setProperty('--mx', x + 'px');
      el.style.setProperty('--my', y + 'px');
      el.classList.toggle('is-open', _openId === m.id);
      if (_openId !== m.id) return;
      // Its answers beside it, rebuilt only when they change (a press is never cut short).
      const key = m.answers.map(a => a.key + a.label).join('|');
      if (key !== _ansKey) {
        _ansKey = key;
        _ans.innerHTML = m.answers.map(a => '<button type="button" class="bhud__seg-btn" data-ans="' + a.key + '">' + a.label + '</button>').join('');
      }
      _ans.style.setProperty('--mx', x + 'px');
      _ans.style.setProperty('--my', y + 'px');
      _ans.hidden = false;
    });
    _marks.forEach((el, id) => { if (!seen.has(id)) { el.remove(); _marks.delete(id); } });
    _guardFrame(o, root, sx, sy);
    if (_openId && _openId !== 'gen' && !_openId.startsWith('plan:') && !seen.has(_openId)) _close();
  }

  II.battleSim = Object.assign(II.battleSim || {}, { ui: { frame, box: _box } });
})();

;
// js/battle-sim-setup.js
// ─────────────────────────────────────────────────────────────────────────────
// battle-sim-setup.js — battle engine v2, §19: setting up your cohorts before the charge
// (docs/features/Implemented/battle-engine-v2.md §19, mock-up mockups/setup-before.html). Drag one of your
// foot cohorts onto another and they change places — the line and the reserve, the left and
// the right; mouse or finger alike. The horse the same (§19b): a squadron dropped on another
// changes with it, dropped on the other wing's ground joins that wing. Picked up, the cohort's men lift off the field, faint, and
// follow the pointer; its place stays outlined and dimmed; every cohort of yours shows its
// name, the one under the pointer lit and glowing. Let go on it: the carried men settle onto
// it and fade, the two cohorts walk to their new places (battle-line.js swap), each outlined a
// moment. Let go elsewhere: the carried men glide home. A drag that starts anywhere but on one
// of your cohorts does nothing here.
//
// Load order: AFTER battle-sim-ui.js (its layer, II.battleSim.ui.box). battle-sim-ui.js calls
// II.battleSim.setupFrame each frame of a v2 battle. Styles: css/battle-hud.css §Setting up.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const PAD = 4;                 // px of field round a cohort's men (battle-sim-ui.js's outline)
  const DROP_MS = 200, DONE_MS = 900;
  let _on = null;                // { side, root, sx, sy } while the armies stand before the charge
  let _box = null;               // the setup's own layer, under the marks
  let _drag = null;              // { co, gx, gy — the grab, ghost, x, y — the pointer (layer px) }
  let _over = null;              // the cohort under the carried one
  let _done = [];                // [{ co, until }] — the two just changed, outlined a moment
  let _slot = null, _target = null;
  const _tags = [], _flash = [];

  const _el = (tag, cls) => { const e = document.createElement(tag); e.className = cls; return e; };
  const _put = (el, r) => {
    el.style.setProperty('--mx', Math.round(r.x) + 'px');
    el.style.setProperty('--my', Math.round(r.y) + 'px');
    el.style.setProperty('--mw', Math.round(r.w) + 'px');
    el.style.setProperty('--mh', Math.round(r.h) + 'px');
  };
  // A cohort's men as drawn, in the layer's px.
  function _rect(co) {
    const b = II.battleSim.ui.box(co);
    if (!b || !_on) return null;
    return { x: (b.x0 - PAD) * _on.sx, y: (b.y0 - PAD) * _on.sy, w: (b.x1 - b.x0 + 2 * PAD) * _on.sx, h: (b.y1 - b.y0 + 2 * PAD) * _on.sy };
  }
  // The player's cohorts of a class ('inf' | 'cav') that stand on the field now; a cohort's class.
  const _mine = cls => (_on ? II.battleLine.cohorts(_on.side).filter(c => c.cls === cls).map(c => c.co) : []);
  const _clsOf = co => (_mine('cav').includes(co) ? 'cav' : 'inf');
  // A wing's ground a squadron may be dropped on (layer px): the wing's band up and down the field,
  // across where the side's horse stands.
  function _wingZone(w) {
    const B = II.battleLine.wingBands(_on.side);
    if (!B) return null;
    let x0 = Infinity, x1 = -Infinity;
    _mine('cav').forEach(co => { const r = _rect(co); if (r) { x0 = Math.min(x0, r.x); x1 = Math.max(x1, r.x + r.w); } });
    if (x0 === Infinity) return null;
    return { x: x0, y: B[w][0] * _on.sy, w: x1 - x0, h: (B[w][1] - B[w][0]) * _on.sy };
  }
  const _wingOf = co => (co.figs.find(u => u.alive && u._fWing != null) || {})._fWing;
  // The cohort under the pointer — of two whose outlines meet there, the one whose middle is nearer —
  // of the class carried (cls), or of either when picking one up.
  function _at(x, y, not, cls) {
    let best = null, bd = Infinity;
    (cls ? _mine(cls) : _mine('inf').concat(_mine('cav'))).forEach(co => {
      const r = co !== not && _rect(co);
      if (!r || x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) return;
      const d = Math.hypot(x - r.x - r.w / 2, y - r.y - r.h / 2);
      if (d < bd) { bd = d; best = co; }
    });
    return best;
  }
  const _name = co => {
    const k = II.battleLine.reserveKind(co);
    return II.battleSim.kindName ? II.battleSim.kindName(_on.side, k) : k;
  };

  // ── The drag ─────────────────────────────────────────────────────────────────
  function _layerXY(e) {
    const r = _on.root.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  // The carried men: the cohort's pixels off the battle canvas, as they stand now.
  function _ghost(co, r) {
    const cv = document.getElementById('bcanvas'), g = _el('canvas', 'bmo__drag');
    if (!cv) return g;
    const cr = cv.getBoundingClientRect(), lr = _on.root.getBoundingClientRect(), k = cv.width / Math.max(1, cr.width);
    g.width = Math.max(1, Math.round(r.w * k));
    g.height = Math.max(1, Math.round(r.h * k));
    g.getContext('2d').drawImage(cv, (lr.left + r.x - cr.left) * k, (lr.top + r.y - cr.top) * k, r.w * k, r.h * k, 0, 0, g.width, g.height);
    return g;
  }
  function _down(e) {
    if (!_on || _drag || e.button > 0 || e.target.closest('.bmo__mark, .bmo__ans')) return;
    const p = _layerXY(e), co = _at(p.x, p.y, null, null);
    if (!co) return;
    e.preventDefault();
    e.stopPropagation();
    const r = _rect(co), ghost = _ghost(co, r);
    _box.appendChild(ghost);
    _put(ghost, r);
    _drag = { co, cls: _clsOf(co), gx: p.x - r.x, gy: p.y - r.y, ghost, x: p.x, y: p.y, id: e.pointerId };
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* a synthetic pointer */ }
    // (Lifted on the next frame, so the lift is seen.)
    requestAnimationFrame(() => ghost.classList.add('is-lifted'));
    _over = null;
  }
  function _move(e) {
    if (!_drag || e.pointerId !== _drag.id) return;
    e.preventDefault();
    const p = _layerXY(e);
    _drag.x = p.x; _drag.y = p.y;
    _over = _at(p.x, p.y, _drag.co, _drag.cls);
    // A squadron over the other wing's ground, not over one of its squadrons: that wing.
    if (!_over && _drag.cls === 'cav') {
      const w = 1 - _wingOf(_drag.co), z = _wingZone(w);
      if (z && p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h) _over = w;
    }
  }
  function _up(e) {
    if (!_drag || e.pointerId !== _drag.id) return;
    const d = _drag, to = e.type === 'pointerup' ? _over : null;
    _drag = null;
    _over = null;
    // Settling onto the cohort it changes with (a squadron onto a wing, onto where it will stand),
    // or gliding home.
    const g = d.ghost, ok = to != null && (d.cls === 'cav' ? II.battleLine.setHorse(_on.side, d.co, to) : II.battleLine.swap(_on.side, d.co, to));
    const r = _rect(ok ? (typeof to === 'number' ? d.co : to) : d.co);
    g.classList.add(ok ? 'is-dropping' : 'is-returning');
    if (r) _put(g, r);
    setTimeout(() => g.remove(), DROP_MS + 40);
    if (ok) {
      const until = performance.now() + DONE_MS;
      _done = typeof to === 'number' ? [{ co: d.co, until }] : [{ co: d.co, until }, { co: to, until }];
    }
  }
  function _cancel() {
    if (_drag) _drag.ghost.remove();
    _drag = null;
    _over = null;
  }
  let _wired = false;
  function _wire(area) {
    if (_wired) return;
    _wired = true;
    area.addEventListener('pointerdown', _down, true);
    window.addEventListener('pointermove', _move, true);
    window.addEventListener('pointerup', _up, true);
    window.addEventListener('pointercancel', _up, true);
  }

  // ── Each frame ───────────────────────────────────────────────────────────────
  /** Every frame of a v2 battle (battle-sim-ui.js): o as its frame's; root — its layer; sx, sy —
   *  field px to the layer's. */
  function frame(o, root, sx, sy) {
    // (Not while the columns march in, battle-march.js: the lines aren't formed yet.)
    const area = root.parentElement;
    const live = !!(o.plan && o.side && II.battleLine && II.battleLine.active() && !(area && area.classList.contains('battle-opening')));
    if (!live) {
      if (_on) { _cancel(); _done = []; }
      _on = null;
      if (_box) _box.hidden = true;
      return;
    }
    _on = { side: o.side, root, sx, sy };
    if (!_box || !_box.isConnected) {
      _box = _el('div', 'bmo__setup');
      root.insertBefore(_box, root.firstChild);
      _slot = _el('span', 'bmo__slot');
      _target = _el('span', 'bmo__pick bmo__pick--target');
      _box.append(_slot, _target);
      _wire(root.parentElement);
    }
    _box.hidden = false;
    const now = performance.now();
    _done = _done.filter(d => d.until > now);
    // The carried one's place, and the one it would change with.
    const from = _drag && _rect(_drag.co), over = _over == null ? null : typeof _over === 'number' ? _wingZone(_over) : _rect(_over);
    _slot.hidden = !from;
    if (from) _put(_slot, from);
    _target.hidden = !over;
    if (over) _put(_target, over);
    if (_drag) _put(_drag.ghost, { x: _drag.x - _drag.gx, y: _drag.y - _drag.gy, w: from ? from.w : 0, h: from ? from.h : 0 });
    // The two just changed: outlined as they walk, fading.
    _done.forEach((d, i) => {
      const r = _rect(d.co);
      let el = _flash[i];
      if (!el) { el = _el('span', 'bmo__pick bmo__pick--done'); _box.appendChild(el); _flash.push(el); }
      el.hidden = !r;
      if (r) _put(el, r);
    });
    for (let i = _done.length; i < _flash.length; i++) _flash[i].hidden = true;
    // While carrying: every cohort of yours by name, the one under the pointer lit — and the carried
    // one's riding over it.
    const named = _drag ? [_drag.co].concat(_mine(_drag.cls).filter(co => co !== _drag.co)) : [];
    let n = 0;
    named.forEach(co => {
      const carried = co === _drag.co, r = carried ? { x: _drag.x - _drag.gx, y: _drag.y - _drag.gy - 8, w: from ? from.w : 0, h: 0 } : _rect(co);
      if (!r) return;
      let el = _tags[n];
      if (!el) { el = _el('span', 'bmo__tag'); _box.appendChild(el); _tags.push(el); }
      const text = _name(co);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle('is-on', carried || co === _over);
      el.style.setProperty('--mx', Math.round(r.x + r.w / 2) + 'px');
      el.style.setProperty('--my', Math.round(r.y - 2) + 'px');
      el.hidden = false;
      n++;
    });
    for (let i = n; i < _tags.length; i++) _tags[i].hidden = true;
  }

  II.battleSim = Object.assign(II.battleSim || {}, { setupFrame: frame });
})();

;
