// ─────────────────────────────────────────────────────────────────────────────
// battle-formation.js — cohorts. Groups each side's figures into cohorts of whole units in the
// faction's formation style (FORMATION_STYLES); battle-line.js places them. Its plan is the
// stand-off each side holds before the charge (preShift), and where a people's beasts that lead
// the line stand. Field battles (a storm of walls is its own battle: siege-battle.js).
// Design: docs/features/Implemented/battle-formations.md, battle-engine-v2.md.
//
// Never touches combat maths or _battleRng. What stays fixed is who stands at the front
// (_interleave, the parity rule).
//
// Load order: AFTER battle-spawn.js, BEFORE battle.js.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

(function () {
  const BS = () => II.battleSpawn;

  // Gaps give way before the footprint does: full footprint with shrinking gaps,
  // then an even squeeze down to BATTLE_FORMATION_SPACING.minScale.
  const _CANDIDATES = (() => {
    const out = [[1, 1], [1, 0.75], [1, 0.5], [1, 0.25]];
    const min = (typeof BATTLE_FORMATION_SPACING !== 'undefined' && BATTLE_FORMATION_SPACING.minScale) || 0.25;
    for (let s = 0.95; s > min - 1e-9; s -= 0.05) out.push([Math.round(s * 100) / 100, 0.25]);
    return out;
  })();
  /**
   * The first candidate whose layout fits, by binary search — depth only shrinks
   * along the list (gaps close, then the footprint squeezes). `make(s, gf)` builds a
   * layout, `fits` tests it; the last candidate is returned if none fits.
   */
  function _firstFit(make, fits) {
    const memo = new Map();
    const at = i => memo.get(i) || (memo.set(i, make(..._CANDIDATES[i])), memo.get(i));
    let lo = 0, hi = _CANDIDATES.length - 1;
    if (fits(at(0))) return at(0);
    if (!fits(at(hi))) return at(hi);
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (fits(at(mid))) hi = mid; else lo = mid;
    }
    return at(hi);
  }

  // The general's command group stands behind the foot troops (battle-render.js
  // _anchorSide puts it 40 px behind their rear rank): reserve that much ground, plus
  // its own depth and clear ground behind it, between the foot and the side's edge.
  const _COMMAND_ZONE = 66;
  function _fpu() {
    return (typeof UNIT_FIGURE_SCALE !== 'undefined' && Number(UNIT_FIGURE_SCALE) > 0) ? Number(UNIT_FIGURE_SCALE) : 10;
  }

  /**
   * FORMATION_STYLES entry for a faction identity (id, then culture), merged over
   * generic, with its style `id` (e.g. the effects check for 'roman' pila).
   */
  function _style(fid) {
    const T = (typeof FORMATION_STYLES !== 'undefined') ? FORMATION_STYLES : null;
    const base = (T && T.styles.generic) || {};
    if (!T || !fid) return Object.assign({ id: 'generic' }, base);
    const fd = (typeof FACTION_DATA !== 'undefined') ? FACTION_DATA[fid] : null;
    const id = T.factions[fid] || (fd && fd.culture && T.cultures[fd.culture]) || 'generic';
    return Object.assign({}, base, T.styles[id] || {}, { id: T.styles[id] ? id : 'generic' });
  }

  // ── Units → cohorts ─────────────────────────────────────────────────────────
  // Figures (spawn order) → units: parentUnitId, else runs of UNIT_FIGURE_SCALE per kind.
  function _unitsOfFigs(figs, cls) {
    const units = [], seen = {}, fpu = _fpu();
    let cur = null;
    for (let i = 0; i < figs.length; i++) {
      const u = figs[i];
      const kind = cls === 'inf' ? u.type : cls;
      const n = seen[kind] = (seen[kind] || 0) + 1;
      const key = u.parentUnitId ? 'p' + u.parentUnitId : kind + ':' + Math.floor((n - 1) / fpu);
      if (!cur || cur.key !== key) units.push(cur = { key, kind, n: 0, figs: [] });
      cur.n++;
      cur.figs.push(u);
    }
    return units;
  }
  // Counts only (the view chooser, before any figure exists).
  function _unitsOfCount(kind, count) {
    const fpu = _fpu(), out = [];
    for (let left = count; left > 0; left -= fpu) out.push({ kind, n: Math.min(fpu, left) });
    return out;
  }

  // Each run of one kind is cut into round(total / target) cohorts; a unit goes to
  // the cohort its midpoint falls in, so no unit is ever split. `evenKind` (a style's
  // flank kind) comes in pairs, one block for each end of the line.
  function _cohortsOf(units, target, evenKind) {
    const out = [];
    for (let i = 0; i < units.length;) {
      let j = i, total = 0;
      while (j < units.length && units[j].kind === units[i].kind) total += units[j++].n;
      let k = Math.max(1, Math.round(total / target));
      if (units[i].kind === evenKind && j - i >= 2) k = Math.max(2, 2 * Math.round(total / (2 * target)));
      const per = total / k, run = [];
      let cum = 0;
      for (let u = i; u < j; u++) {
        const ci = Math.min(k - 1, Math.floor((cum + units[u].n / 2) / per));
        cum += units[u].n;
        const c = run[ci] || (run[ci] = { kind: units[i].kind, n: 0, figs: [] });
        c.n += units[u].n;
        if (units[u].figs) c.figs.push(...units[u].figs);
      }
      run.forEach(c => out.push(c));   // forEach skips any cohort no unit landed in
      i = j;
    }
    return out;
  }

  // Front-line parity (design note): heavy and light cohorts interleave in roster
  // proportion, so every line — the front one above all — keeps today's class mix.
  function _interleave(cohorts) {
    const heavy = cohorts.filter(c => c.kind === 'heavy');
    const rest = cohorts.filter(c => c.kind !== 'heavy');
    if (!heavy.length || !rest.length) return cohorts;
    const out = [];
    let h = 0, r = 0;
    while (h < heavy.length || r < rest.length) {
      if (r >= rest.length || (h < heavy.length && h / heavy.length <= r / rest.length)) out.push(heavy[h++]);
      else out.push(rest[r++]);
    }
    return out;
  }

  // Cohorts from the counts alone (the view chooser's trial views, before any figure
  // exists) hang only on the style and the totals, so the trials share them.
  const _countCohorts = new Map();
  function _sideCohorts(side) {
    const c = BS().ctx(), F = c._form || (c._form = {});
    const key = 'coh' + side;
    if (F[key]) return F[key];
    const fid = c.styleFid && c.styleFid[side];
    const figs = c.formFigs && c.formFigs[side];
    const t = (c.forceTotals && c.forceTotals[side]) || {};
    const countKey = figs ? null : [fid, t.inf, t.heavy, t.arc, t.cav].join('|');
    if (countKey && _countCohorts.has(countKey)) return (F[key] = _countCohorts.get(countKey));
    const st = _style(fid);
    const units = cls => figs ? _unitsOfFigs(figs[cls] || [], cls)
      : cls === 'inf'
        ? _unitsOfCount('heavy', t.heavy || 0).concat(_unitsOfCount('light', (t.inf || 0) - (t.heavy || 0)))
        : _unitsOfCount(cls, t[cls] || 0);
    // Block size follows army size: about `aim` blocks, each min–max figures.
    // Cavalry come in pairs, one squadron per flank, so neither wing stands empty.
    const squadrons = (list, spec) => {
      const total = list.reduce((a, u) => a + u.n, 0);
      const size = Math.max(spec[0], Math.min(spec[1], total / spec[2]));
      return _cohortsOf(list, total / (2 * Math.max(1, Math.round(total / (2 * size)))));
    };
    const cohorts = (list, spec, evenKind) => {
      const total = list.reduce((a, u) => a + u.n, 0);
      return _cohortsOf(list, Math.max(spec[0], Math.min(spec[1], total / spec[2])), evenKind);
    };
    const order = st.standard && st.standard.order;
    const flankKind = order === 'lightFlanks' ? 'light' : order === 'heavyFlanks' ? 'heavy' : null;
    // A people's special that leads the line (deploy 'front': the elephants) stands ahead of the
    // foot, a block a unit, out of the wings (docs/features/Implemented/unique-units.md §7c). At a storm
    // it waits with its class.
    const horse = units('cav');
    const leads = figs ? horse.filter(u => u.figs[0].deploy === 'front') : [];
    // Its foot that screens the line (deploy 'screen': the Agrianians) and its reserve (the triarii):
    // cohorts of their own, flagged for _arrange — the screen's lines lead, the reserve's stand last.
    const foot = units('inf');
    const role = r => (figs ? foot.filter(u => u.figs[0].deploy === r) : []);
    const screen = role('screen'), reserve = role('reserve');
    const body = screen.length || reserve.length ? foot.filter(u => screen.indexOf(u) < 0 && reserve.indexOf(u) < 0) : foot;
    // A special in the line (the Soldurii) stands in cohorts of its own, never mixed with its class's
    // men: what it does (never to break) is its cohort's.
    const own = figs ? body.filter(u => u.figs[0].special) : [];
    const plain = own.length ? body.filter(u => own.indexOf(u) < 0) : body;
    const flagged = (list, flag) => cohorts(list, st.cohort).map(co => Object.assign(co, { [flag]: true }));
    // A special on horse (the Grivpanvar) rides in squadrons of its own too, a pair as any — never in
    // its class's: set before the charge (battle-sim-setup.js), it goes as itself.
    const riders = leads.length ? horse.filter(u => leads.indexOf(u) < 0) : horse;
    const ownCav = figs ? riders.filter(u => u.figs[0].special) : [];
    const out = F[key] = {
      style: st,
      inf: _interleave(own.length ? cohorts(plain, st.cohort, flankKind).concat(cohorts(own, st.cohort)) : cohorts(body, st.cohort, flankKind))
        .concat(flagged(screen, 'screen'), flagged(reserve, 'reserve')),
      arc: cohorts(units('arc'), st.arcCohort),
      cav: ownCav.length ? squadrons(riders.filter(u => ownCav.indexOf(u) < 0), st.cavSquadron).concat(squadrons(ownCav, st.cavSquadron))
        : squadrons(riders, st.cavSquadron),
      front: leads.map(u => ({ kind: u.kind, n: u.n, figs: u.figs })),
    };
    if (countKey) {
      if (_countCohorts.size >= 64) _countCohorts.clear();
      _countCohorts.set(countKey, out);
    }
    return out;
  }

  // A style's entry for a formation (its Line when it has none).
  const _LINES = { arrange: 'lines' };
  function _form(st, fm) {
    return st[fm || 'standard'] || st.standard || _LINES;
  }

  // Deterministic 0..1 from an integer — style stagger and scatter must never touch
  // _battleRng, and must not change from one tick to the next.
  function _hash(k) {
    const h = Math.sin(k * 12.9898 + 78.233) * 43758.5453;
    return h - Math.floor(h);
  }

  // A line's blocks in their up-to-down order: with a style `order`, the flank kind
  // holds the two ends of the line and the rest the centre. Flank blocks alternate
  // top / bottom across the whole arrangement (`turn` carries the count from line to
  // line), so a flank kind spread one block per line still covers both flanks.
  function _lineOrder(idx, kinds, order, turn) {
    const flank = order === 'lightFlanks' ? 'light' : order === 'heavyFlanks' ? 'heavy' : null;
    if (!flank) return idx;
    const top = [], bottom = [], mid = idx.filter(j => kinds[j] !== flank);
    idx.filter(j => kinds[j] === flank).forEach(j => {
      if (turn.n++ % 2 === 0) top.push(j); else bottom.unshift(j);
    });
    return top.concat(mid, bottom);
  }

  // Lines that count against a style's line target: one light line ahead of the heavy
  // ones comes free (that's the light-front look); any more light lines count.
  function _countedLines(lay) {
    return lay.lineBack.length - Math.min(1, lay.leadLines || 0);
  }

  // ── Block shapes and arrangements ───────────────────────────────────────────
  // A cohort at least `ranks` deep and at most `rowsCap` files across, at the footprint
  // scaled by s. w / h are the rank-centre / file-centre spans.
  function _shape(n, ranks, sx, sy, rowsCap) {
    const cols = Math.min(n, Math.max(ranks, Math.ceil(n / rowsCap)));
    const rows = Math.ceil(n / cols);
    return { cols, rows, sx, sy, w: (cols - 1) * sx, h: (rows - 1) * sy };
  }

  /**
   * Blocks into lines, front line first, S blocks across the band. `back` = how far
   * a block's front rank stands behind the arrangement's front; `cy` = its centre
   * relative to the band centre. 'lines' fills every line to S; 'quincunx' alternates
   * S and S−1 (each line centred, so a block stands behind a gap of the line ahead);
   * 'chevron' starts with one block and widens by one per line (an arrowhead),
   * capped at S. The style `f` may reorder a line (`order`), set its flanks back
   * (`bow`) or stagger its blocks (`ragged`); `at` stays indexed by cohort.
   * `fill: 'lightFront'` puts the light cohorts in lines of their own ahead of the
   * rest (`leadLines` counts them); a light line short of S blocks spreads across the
   * whole front rather than bunching in the middle.
   */
  function _arrange(shapes, arrange, S, gapX, gapY, f, kinds) {
    f = f || {};
    kinds = kinds || [];
    const n = shapes.length;
    if (!n) return { at: [], lineBack: [], depth: 0, gapX, leadLines: 0 };
    const sy = shapes[0].sy, sx = shapes[0].sx;
    const all = Array.from({ length: n }, (x, i) => i);
    // A people's reserve (kind 'reserve', _sideCohorts) stands in lines of its own behind the rest;
    // its screen (kind 'screen') leads, as the light cohorts do in a lightFront style.
    const reserve = all.filter(j => kinds[j] === 'reserve');
    const main = reserve.length < n ? all.filter(j => kinds[j] !== 'reserve') : all;
    const leads = j => kinds[j] === 'screen' || (f.fill === 'lightFront' && kinds[j] === 'light');
    const front = main.filter(j => kinds[j] === 'screen').concat(main.filter(j => kinds[j] !== 'screen' && leads(j)));
    const body = main.filter(j => !leads(j));
    // A chevron is one arrowhead, the light cohorts at its point (a second group would
    // start a second point behind the first).
    const groups = front.length && body.length ? (arrange === 'chevron' ? [front.concat(body)] : [front, body]) : [main];
    if (main.length < n) groups.push(reserve);
    const leadGroup = groups[0] === front ? 0 : -1;
    const lines = [];
    let leadLines = 0;
    // `leadGap` (px): extra ground between the light lines out front and the rest.
    const leadGap = f.leadGap || 0;
    groups.forEach((grp, gi) => {
      for (let i = 0, j = 0; i < grp.length; j++) {
        const cap = arrange === 'chevron' ? Math.min(S, j + 1)
          : arrange === 'quincunx' && j % 2 ? Math.max(1, S - 1) : S;
        lines.push({ ids: grp.slice(i, i + cap), lead: gi === leadGroup });
        if (gi === leadGroup) leadLines++;
        i += cap;
      }
    });
    // The widest line: the crescent's falloff toward the flanks, and the span a short
    // light line spreads over.
    const hb = Math.max(...shapes.map(b => b.h + sy));
    const span = S * hb + (S - 1) * gapY;
    const halfSpan = Math.max(1, span / 2);
    const at = new Array(n), lineBack = [], lineGap = [], turn = { n: 0 };
    let back = 0, depth = 0;
    lines.forEach((L, line) => {
      const lead = line > 0 && lines[line - 1].lead && !L.lead ? leadGap : 0;
      back += lead;
      lineGap.push(gapX + lead);
      const idx = _lineOrder(L.ids, kinds, f.order, turn);
      const k = idx.length;
      const sum = idx.reduce((a, j) => a + shapes[j].h, 0);
      const gap = (L.lead && k > 1 && k < S) ? Math.max(gapY, (span - sy - sum) / (k - 1) - sy) : gapY;
      let cursor = -(sum + (k - 1) * (sy + gap)) / 2;
      let lineW = 0;
      idx.forEach(j => {
        const b = shapes[j];
        const cy = cursor + b.h / 2;
        const t = Math.min(1, Math.abs(cy) / halfSpan);
        const off = (f.bow || 0) * t * t + (f.ragged ? f.ragged * _hash(j * 7 + line * 31) : 0);
        at[j] = { line, back: back + off, cy, y0: cy - (b.h + sy) / 2, y1: cy + (b.h + sy) / 2 };
        cursor += b.h + sy + gap;
        lineW = Math.max(lineW, b.w + off);
      });
      lineBack.push(back);
      depth = back + lineW;
      back += lineW + sx + gapX;
    });
    return { at, lineBack, lineGap, depth, gapX, leadLines };
  }

  /**
   * Shape and arrange a class's cohorts in a band. The band's height is what limits
   * a side view (files run down the screen), so the blocks-across count S is chosen
   * first: each block gets a slot of the band and as many files as the slot holds
   * (at least 3, so no block turns into a thin column), then takes the depth it needs.
   * Only arrangements whose blocks stay at most `maxRanks` deep compete — wide,
   * shallow blocks read as cohorts. With a target line count `lines` (the style's
   * broad front) the fewest blocks across that keeps to it wins — the tallest,
   * shallowest cohorts that still make that front; if the band can't, the
   * shallowest shallow arrangement (_plan scores the extra lines). (Letting deep,
   * narrow blocks compete flipped near-ties, so two identical armies on bands a few
   * px apart deployed differently — user screenshot, 2026-10-20.) A band too short
   * for shallow blocks falls back to the shallowest arrangement overall.
   * 'abreast' (cavalry) instead takes the most blocks across whose blocks stay at
   * most `maxRanks` deep — one line when the band allows — and says whether it got
   * every block into one line.
   */
  // _buildLayout is pure in its inputs, and the band height reaches it only through how
  // many files fit (its floor()s), so the view chooser's hundreds of trial views share
  // most of their layouts: kept on that key (cohorts by kind and size, not by figure).
  // Callers read a layout and never write to it.
  // A cohort's kind as an arrangement reads it: a people's screen or reserve (_sideCohorts), else its men's.
  const _kindOf = co => (co.screen ? 'screen' : co.reserve ? 'reserve' : co.kind);
  const _layoutMemo = new Map(), _sigs = new WeakMap();
  const _sig = (o, make) => { let k = _sigs.get(o); if (k == null) _sigs.set(o, k = make(o)); return k; };
  function _layout(cohorts, ranks, spKey, arrange, bandH, gapX, gapY, s, maxRanks, lines, f) {
    const sy = BS().spacing(spKey).y * s, interval = (f && f.interval) || 0, caps = [Math.floor((bandH + sy) / sy)];
    for (let S = 1; S <= Math.max(cohorts.length, 10); S++) {
      caps.push(Math.floor((bandH + sy - (S - 1) * gapY) / S / sy));
      if (interval) caps.push(Math.floor((bandH + sy) / (S + (S - 1) * interval) / sy));
    }
    const key = _sig(cohorts, l => l.map(co => _kindOf(co) + co.n).join(',')) + '|' + [ranks, spKey, arrange, gapX, gapY, s, maxRanks, lines].join('|')
      + '|' + (f ? _sig(f, JSON.stringify) : '') + '|' + caps.join(',');
    let out = _layoutMemo.get(key);
    if (!out) {
      if (_layoutMemo.size >= 4000) _layoutMemo.clear();
      _layoutMemo.set(key, out = _buildLayout(cohorts, ranks, spKey, arrange, bandH, gapX, gapY, s, maxRanks, lines, f));
    }
    return out;
  }
  function _buildLayout(cohorts, ranks, spKey, arrange, bandH, gapX, gapY, s, maxRanks, lines, f) {
    const sp = BS().spacing(spKey);
    const sx = sp.x * s, sy = sp.y * s;
    const nMax = cohorts.reduce((a, c) => Math.max(a, c.n), 0);
    if (arrange === 'abreast') {
      for (let S = cohorts.length; S >= 1; S--) {
        const rowsCap = Math.floor((bandH + sy - (S - 1) * gapY) / S / sy);
        if (rowsCap < 1) continue;
        const shapes = cohorts.map(co => _shape(co.n, ranks, sx, sy, rowsCap));
        if (shapes.every(b => b.cols <= maxRanks)) {
          return Object.assign({ shapes, abreast: S === cohorts.length }, _arrange(shapes, 'lines', S, gapX, gapY));
        }
      }
      arrange = 'lines';     // the band can't hold them even in lines: shallowest wins
    }
    // A style `interval` makes the gap between blocks in a line a share of a block's
    // width (Roman cohorts left room to pass through), so it is solved per S.
    const interval = (f && f.interval) || 0;
    const kinds = cohorts.map(_kindOf);
    let best = null, shallow = null, front = null;
    // An unbroken front (gap 0) in one line is one wall: the band's files go to its
    // cohorts by their men — not an even share per block, which wasted the files of the
    // smaller cohorts and sent a 300-man phalanx into two lines — at the shallowest one
    // depth from `ranks` up to `maxRanks` that fits (the light and heavy walls each fit).
    if (f && f.gap === 0 && lines === 1 && arrange === 'lines' && cohorts.length) {
      const files = Math.floor((bandH + sy) / sy);
      const all = cohorts.map((co, i) => i), lights = all.filter(i => kinds[i] === 'light');
      const walls = f.fill === 'lightFront' && lights.length && lights.length < all.length
        ? [lights, all.filter(i => kinds[i] !== 'light')] : [all];
      for (let d = ranks; d <= maxRanks && !front; d++) {
        if (!walls.every(w => w.reduce((a, i) => a + Math.ceil(cohorts[i].n / d), 0) <= files)) continue;
        const shapes = cohorts.map(co => Object.assign(_shape(co.n, d, sx, sy, Infinity), { even: true }));
        front = Object.assign({ shapes }, _arrange(shapes, 'lines', cohorts.length, gapX, gapY, f, kinds));
      }
    }
    for (let S = 1; !front && (S <= Math.min(cohorts.length, 10) || S === 1); S++) {
      const rowsCap = interval
        ? Math.floor((bandH + sy) / (S + (S - 1) * interval) / sy)
        : Math.floor((bandH + sy - (S - 1) * gapY) / S / sy);
      if (rowsCap < 1 || (S > 1 && rowsCap < Math.min(3, nMax))) break;
      const gY = interval ? Math.max(gapY, interval * rowsCap * sy) : gapY;
      let shapes = cohorts.map(co => _shape(co.n, ranks, sx, sy, rowsCap));
      // An unbroken front (gap 0) stands one depth, so its lines run straight, and
      // spreads its men evenly over its files (`even`, _pack), so no file stands thin.
      if (f && f.gap === 0) {
        const d = Math.max(...shapes.map(b => b.cols));
        shapes = cohorts.map(co => Object.assign(_shape(co.n, d, sx, sy, rowsCap), { even: true }));
      }
      const lay = Object.assign({ shapes }, _arrange(shapes, arrange, S, gapX, gY, f, kinds));
      const ok = maxRanks && shapes.every(b => b.cols <= maxRanks);
      if (ok && lines && !front && _countedLines(lay) <= lines) front = lay;
      if (ok && (!shallow || lay.depth <= shallow.depth)) shallow = lay;
      if (!best || lay.depth <= best.depth) best = lay;
    }
    const out = front || shallow || best || Object.assign({ shapes: [] }, _arrange([], arrange, 1, gapX, gapY));
    out.s = s;
    return out;
  }

  // An arrangement made absolute: its front at frontD in from the edge, centred on
  // centreY — plus, per block, which blocks in each line ahead cover its frontage
  // (closing up, _close), and each line's blocks top to bottom with its span
  // (closing the intervals, _closeLine).
  function _place(lay, frontD, centreY, atEdge) {
    const at = lay.at;
    const lines = [];
    at.forEach((a, i) => (lines[a.line] = lines[a.line] || []).push(i));
    return {
      frontX: atEdge(frontD),
      gapX: lay.gapX || 0,
      lineGap: lay.lineGap || [],
      s: lay.s || 1,                     // the footprint squeeze (scatter shrinks with it)
      // Front line first: closing up reads the blocks ahead, so they go first — don't
      // rely on cohort order being line order.
      byLine: at.map((a, i) => i).sort((i, j) => at[i].line - at[j].line),
      lines: lines.map(ids => ({
        ids: ids.sort((i, j) => at[i].cy - at[j].cy),
        y0: centreY + Math.min(...ids.map(i => at[i].y0)),
        y1: centreY + Math.max(...ids.map(i => at[i].y1)),
      })),
      blocks: at.map((a, i) => {
        const cover = [];
        for (let j = 0; j < a.line; j++) {
          cover.push(at.map((o, k) => k).filter(k => at[k].line === j && at[k].y0 < a.y1 && at[k].y1 > a.y0));
        }
        return {
          shape: lay.shapes[i], line: a.line, cover, cy: centreY + a.cy,
          frontX: atEdge(frontD - a.back),
        };
      }),
    };
  }

  // ── The side plan ───────────────────────────────────────────────────────────
  /**
   * Where every block of a side stands, worked in distance in from the side's own
   * edge (so one set of maths serves both sides), then made absolute:
   *   infantry  — the style's standard arrangement, front on the centre line;
   *   archers   — behind the infantry's real rear (their old front if it's clear);
   *   cavalry   — squadrons alternating top / bottom wing, in each wing band.
   * Infantry and archers share one squeeze; the pre-battle stand-off (0.12W → 0.03W)
   * gives way first. The attacker's three formations are laid out in that same
   * squeeze and the archers stand behind the deepest, so switching to the wedge
   * never walks into them.
   */
  function _plan(side) {
    const c = BS().ctx(), F = c._form || (c._form = {});
    const key = 'plan' + side;
    if (F[key]) return F[key];
    const W = c.battleW, dir = side === 'a' ? 1 : -1, edge = BS().sideEdgeX(side);
    const fromEdge = x => dir * (x - edge), atEdge = d => edge + dir * d;
    const co = _sideCohorts(side), st = co.style;
    const ym = BS().infantryArcherYMetrics(side);
    // Half a row of margin inside every band, so the outer rank of one class keeps
    // crowd depth from the next class's band (blocks fill their band to the edge).
    const inner = (h, key) => Math.max(1, h - BS().spacing(key).y);
    const infBand = inner(ym.bandH, 'inf'), arcBand = inner(ym.bandH, 'arc');
    const infFront = fromEdge(BS().infantryFrontX(side));
    const gapIA = (co.inf.length && co.arc.length) ? 24 : 0;
    // Only the player's side (always 'a') switches formation, but both sides plan
    // all three of its formations (Line, Wedge and its culture's signature): the room
    // kept for the deepest one sets the squeeze, and identical armies should deploy
    // identically.
    const forms = II.flavour.formations(c.styleFid && c.styleFid.a);

    const ia = _firstFit((s, gf) => {
      const inf = {};
      forms.forEach(fm => {
        let f = _form(st, fm);
        if (_lightFront(st) && f.lightFront !== false) f = Object.assign({}, f, { fill: 'lightFront' });
        const g = f.gap != null ? f.gap : 1;
        inf[fm] = _layout(co.inf, f.ranks || st.ranks, f.spacing || 'inf', f.arrange, infBand,
          st.gapX * gf * g, st.gapY * gf * g, s, f.ranksMax || st.ranksMax,
          f.arrange === 'chevron' ? 0 : (f.lines || st.lines), f);
      });
      const arc = _layout(co.arc, st.arcRanks, st.arcSpacing || 'arc', 'lines', arcBand, st.gapX * gf, st.gapY * gf, s, st.arcRanksMax);
      return { inf, arc, infDepth: Math.max(...forms.map(fm => inf[fm].depth)), s };
    }, r => infFront - gapIA - r.infDepth - r.arc.depth >= W * 0.03 + _COMMAND_ZONE);
    const { inf, arc, infDepth } = ia;
    const standOff = Math.max(W * 0.03, Math.min(W * 0.12, infFront - gapIA - infDepth - arc.depth - _COMMAND_ZONE));
    const infRear = infFront - infDepth;
    const arcWant = fromEdge(side === 'a' ? W * 0.30 + 14 : W * 0.81 - 14);
    const arcLimit = co.inf.length ? infRear - gapIA : arcWant;
    const arcFront = Math.max(0, Math.min(arcLimit, Math.max(arcWant, standOff + _COMMAND_ZONE + arc.depth)));

    // Cavalry: two wings, one squeeze for both.
    const bands = BS().bandsFor(side);
    const fy = BS().battleFieldY01;
    const wingH = inner(Math.max(44, fy(bands.lo + bands.wing) - fy(bands.lo)), 'cav');
    const wings = [co.cav.filter((x, i) => i % 2 === 0), co.cav.filter((x, i) => i % 2 === 1)];
    // The same distance in from each side's edge (the defender's used to stand 0.1W further
    // back, its rear squadron under the HUD's card — user, 2026-10-25).
    const cavFront = fromEdge(side === 'a' ? W * 0.40 + 44 : W * 0.60 - 44);
    // Squadrons abreast, one line per wing. A wing too short for that falls back to
    // lines and scores a little lower — less than an infantry line too many does, so
    // the broad infantry front wins the height when the two compete (user, 2026-10-20).
    const cav = _firstFit((s, gf) => {
      return wings.map(list => _layout(list, st.cavRanks, 'cav', 'abreast', wingH,
        st.gapX * gf, st.gapY * gf, s, st.cavRanksMax));
    }, w => Math.max(w[0].depth, w[1].depth) <= cavFront - standOff);

    const place = (lay, frontD, centreY) => _place(lay, frontD, centreY, atEdge);
    // Rear room left once the foot keeps the command zone clear behind it.
    const rears = [];
    if (co.inf.length) rears.push(infRear - _COMMAND_ZONE);
    if (co.arc.length) rears.push(arcFront - arc.depth - _COMMAND_ZONE);
    if (co.cav.length) rears.push(cavFront - Math.max(cav[0].depth, cav[1].depth));
    const rear = rears.length ? Math.min(...rears) : 0;
    const preShift = Math.max(0, Math.min(standOff, rear));

    // A wing stands just off the infantry's flank — the span of every formation the
    // side may take — not at the far edge of its band, so a small army's horse is
    // not left out on the field's edge (user, 2026-10-23). Never past its band.
    const wingCentres = () => {
      const span = lay => lay.at.length ? [Math.min(...lay.at.map(a => a.y0)), Math.max(...lay.at.map(a => a.y1))] : null;
      const infSpans = co.inf.length ? forms.map(fm => span(inf[fm])).filter(Boolean) : [];
      const wingGap = st.gapY * 1.5;
      let c0 = (fy(bands.lo) + fy(bands.lo + bands.wing)) / 2, c1 = (fy(bands.hi - bands.wing) + fy(bands.hi)) / 2;
      if (infSpans.length) {
        const infTop = ym.bandCent + Math.min(...infSpans.map(s => s[0]));
        const infBot = ym.bandCent + Math.max(...infSpans.map(s => s[1]));
        const s0 = span(cav[0]), s1 = span(cav[1]);
        if (s0) c0 = Math.max(c0, infTop - wingGap - s0[1]);
        if (s1) c1 = Math.min(c1, infBot + wingGap - s1[0]);
      }
      return [c0, c1];
    };
    return (F[key] = {
      side, dir, co, frontX: atEdge(infFront),
      cavSplit: 2,
      // Placement is built only when a battle reads it.
      placed: () => {
        const [c0, c1] = wingCentres();
        const beasts = _beastLayout(co.front, infBand, inner(fy(bands.hi) - fy(bands.lo), 'beast'), ia.s);
        return {
          inf: { standard: place(inf.standard, infFront, ym.bandCent) },
          arc: place(arc, arcFront, ym.bandCent),
          wings: [place(cav[0], cavFront, c0), place(cav[1], cavFront, c1)],
          front: place(beasts, infFront + _BEAST_LEAD + beasts.depth, ym.bandCent),
        };
      },
      preShift,
      spawnShift: Math.max(0, rear),
    });
  }

  // The beasts that lead the line (_sideCohorts `front`): each block its beasts abreast, the
  // blocks in lines across the infantry's band — a file between them (Zama's lanes), as many
  // abreast as the band holds, centred, the rest in lines further ahead — so a big herd stands
  // as a herd, never a column down the field. A herd that would stand more than _BEAST_LINES
  // deep there takes the field's height (`fieldH`), before the wings too. The rearmost line
  // stands _BEAST_LEAD ahead of the foot's front — a beast's half-length and a man's clear of it
  // — and each line the beast's spacing and _BEAST_LINE_GAP (clear of a beast's length) ahead of
  // the last; the fighting starts as the foremost comes within reach of the enemy (battle.js).
  const _BEAST_LEAD = 44, _BEAST_LINE_GAP = 22, _BEAST_LINES = 3;
  function _beastLayout(list, bandH, fieldH, s) {
    const lay = h => _layout(list, 1, 'beast', 'lines', h, _BEAST_LINE_GAP, BS().spacing('beast').y, s, 1, 0);
    const inBand = lay(bandH);
    return inBand.lineBack.length <= _BEAST_LINES ? inBand : lay(fieldH);
  }

  const _placed = p => p._placed || (p._placed = p.placed());

  // Light infantry in front of the heavy (style `lightFront`).
  const _lightFront = st => !!st.lightFront;


  // The arrangement a figure's block belongs to under the side's current formation.
  function _arrangementOf(p, u) {
    if (u._fFront) return _placed(p).front;
    if (u._fCls === 'inf') return _placed(p).inf.standard;
    if (u._fCls === 'arc') return _placed(p).arc;
    return _placed(p).wings[u._fWing];
  }

  /**
   * Survivors to slots. A deploy shape fills file by file in cohort order — an `even`
   * one (an unbroken front) deals its men out so files differ by one man at most,
   * where a full-file fill leaves a last file of a man or two; a closed shape (`n`,
   * from _closeLine) spreads the `n` men it was made for evenly over its files in the
   * order _restack gave them (`_fK`), so every file reaches the front.
   */
  function _pack(co, shape) {
    const rows = new Map();
    co._packShape = shape;
    const per = Math.max(1, Math.floor(co.figs.length / shape.rows)), extra = co.figs.length % shape.rows, big = extra * (per + 1);
    co.figs.forEach((u, k) => {
      if (shape.n && !(u._fK >= 0)) return;
      const row = shape.n ? Math.floor(u._fK * shape.rows / shape.n)
        : shape.even ? (k < big ? Math.floor(k / (per + 1)) : extra + Math.floor((k - big) / per))
        : Math.floor(k / shape.cols);
      // A closed shape keeps each man's rank from the front (_fO) within his file.
      const col = shape.n ? u._fK - u._fO * 1e6
        : shape.even ? (k < big ? k % (per + 1) : (k - big) % per)
        : k % shape.cols;
      u._fRow = row;
      u._fCol = col;
      if (!u.alive || u.routed) return;
      if (!rows.has(row)) rows.set(row, []);
      rows.get(row).push(u);
    });
    // Ranks from the front to the rearmost survivor, for whoever closes up behind.
    // `_fRank` (0 = the front rank) and `_fPitch` (rank to rank) are what the renderer
    // reads: the phalanx's sarissas, shield faces (battle-render.js).
    co._depth = 0;
    rows.forEach(list => {
      list.sort((a, b) => b._fCol - a._fCol);           // front (high col) first
      list.forEach((u, i) => { u._fCol = shape.cols - 1 - i; u._fRank = i; u._fPitch = shape.sx; });
      co._depth = Math.max(co._depth, list.length - 1);
    });
  }

  /**
   * A figure's slot: its block's front and its packed rank and file. `depth` is how far
   * the slot stands behind its arrangement's front.
   */
  function target(u) {
    const p = _plan(u.side);
    const arr = _arrangementOf(p, u);
    const b = arr.blocks[u._fIdx];
    const sh = b.shape;
    let x = b.frontX - p.dir * (sh.cols - 1 - u._fCol) * sh.sx;
    let y = b.cy - sh.h / 2 + u._fRow * sh.sy;
    // Loose styles: each man keeps his own small offset (seeded at deploy, so it
    // holds still), scaled by the formation's scatter and by the footprint
    // squeeze, so a squeezed block's men never stand on each other.
    const scatter = u._fCls === 'inf' && _form(p.co.style, 'standard').scatter;
    if (scatter) {
      x += u._fSx * scatter * arr.s;
      y += u._fSy * scatter * arr.s;
    }
    return { x, y, depth: p.dir * (arr.frontX - x) };
  }

  /**
   * After every figure is spawned (open field): cohorts from the real units, then
   * each figure's slot, its spawn point (the whole side translated to its own edge)
   * and its standard group.
   */
  function deploy(lists) {
    const c = BS().ctx();
    c.formFigs = lists;
    c._form = null;
    ['a', 'd'].forEach(side => {
      const p = _plan(side);
      // (The beasts that lead the line count as horse, in no wing.)
      [['inf', p.co.inf], ['arc', p.co.arc], ['cav', p.co.cav], ['front', p.co.front || []]].forEach(([cls, list]) => {
        list.forEach((co, i) => co.figs.forEach((u, k) => {
          const seed = (side === 'a' ? 1 : 2) * 100003 + i * 1009 + k;
          u._fSx = _hash(seed) * 2 - 1;
          u._fSy = _hash(seed + 0.5) * 2 - 1;
          u._fCls = cls === 'front' ? 'cav' : cls;
          u._fFront = cls === 'front';
          u._fIdx = cls === 'cav' ? Math.floor(i / p.cavSplit) : i;
          u._fWing = cls === 'cav' ? i % p.cavSplit : cls === 'front' ? null : 0;
          u._fGroup = side + cls + i;
        }));
        list.forEach(co => {
          const arr = co.figs.length ? _arrangementOf(p, co.figs[0]) : null;
          if (arr) _pack(co, arr.blocks[co.figs[0]._fIdx].shape);
        });
      });
      Object.values(lists[side]).forEach(figs => figs.forEach(u => {
        if (u._fCls == null) return;
        const t = target(u);
        u.targetX = t.x;
        u.targetY = u.y = t.y;
        u.x = t.x - p.dir * p.spawnShift;
      }));
    });
  }

  /** The cohort turns and runs as a block. */
  function breakCohort(co) {
    co._broken = true;
    co.figs.forEach(u => { if (u.alive && !u.routed) u.routed = true; });
  }

  /** Rally: a broken cohort's men still on the field turn back and rejoin their
   *  block (their own nerve half restored). Returns how many came back. */
  function reformCohort(co) {
    const W = BS().ctx().battleW;
    let n = 0;
    co._broken = false;
    co.figs.forEach(u => {
      if (!u.alive || !u.routed || u.x < 0 || u.x > W) return;
      u.routed = false;
      u.morale = Math.max(u.morale || 0, (u.maxMorale || 0) / 2);
      n++;
    });
    return n;
  }

  II.battleFormation = Object.assign(II.battleFormation || {}, {
    deploy,
    target,
    breakCohort,
    reformCohort,
    /** A side's cohorts — { style, inf, arc, cav }, each { kind, n, figs } — for engine v2's
     *  lines (battle-line.js), which place them instead. */
    sideCohorts: _sideCohorts,
    /** How far a side holds back from its slots before the charge. */
    preShift: side => _plan(side).preShift,
    style: _style,
  });
})();
