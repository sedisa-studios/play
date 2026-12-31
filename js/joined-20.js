// js/battle-march.js
// ── Battle march — the army marches onto the field (F6) ──────────────────────
// docs/features/Implemented/omen-visuals.md §2c (A5); the mock-up is omen-visuals/march-mock.html.
// After the camp (omen-camp.js) the column is on the road in the middle of the screen, the
// camera riding with its head at ×2; the camera pulls back to the battle's own view as the
// enemy come into sight, marching in their own column; both columns halt and form their
// lines by the pre-battle march-in battles already have. The column is only where each man
// starts and walks until the halt: the slots, the formations and the charge are unchanged.
// Also the opening's Skip (the camp and the march at once, everyone to his place) and the
// HUD held back until the lines are ready.
// Loads before battle.js, which calls open → begin → tick (each sim step) → camera (each frame).
// Visual only: nothing here touches G or the battle's numbers. Its sound: the march's bed while
// the columns walk, the pre-battle bed from the halt (data-audio.js).
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  const V = 60;              // march pace, logical px / s
  const CRUISE = 3.4;        // s at the march pace …
  const DEC = 1.6;           // … then s to the halt
  const ZOOM = 2;            // the camera riding with the column (less for a long one)
  const LEAD = 0.23;         // the column's head this far right of the view's middle (× view)
  const FIT = 0.68;          // the column's length within this share of the view
  const LIFT = 45;           // the view's middle this far above the column
  const PULL_AT = 3.0;       // s: the enemy in sight, the camera pulls back …
  const PULL = 2.2;          // … over this long, to the battle's view
  const VEIL = 0.45;         // s for the camp's haze to clear off the road
  const READY = 2.0;         // s after the halt: the lines are formed, the HUD comes in
  const RANK = 11, FILE = 10, GAP = 12, CAV_RANK = 18, CAV_FILE = 12;
  const MAX_FILES = 16, MAX_CAV_FILES = 10;
  const GENERAL_GAP = 34;    // room in the column for the general and his guard
  const EASE = 0.04;         // battle-render.js: the command group closes 4 % of its gap a tick
  const T_HALT = CRUISE + DEC;
  const SWEEP = 1.4;         // s: a drawn-up people's scene gives way to the field, swept from the
                             // left as the omen's sky is (battle-scene.js, the reveal)

  const hz = () => window.BATTLE_SIM_HZ || 40;
  const ease = s => s <= 0 ? 0 : s >= 1 ? 1 : s * s * (3 - 2 * s);
  const lerp = (a, b, s) => a + (b - a) * s;
  const reducedMotion = () => !!(II.utils && II.utils.prefersReducedMotion && II.utils.prefersReducedMotion());
  // How far the head still has to go at t (s): the pace until CRUISE, then a steady halt.
  function remaining(t) {
    if (t >= T_HALT) return 0;
    if (t >= CRUISE) { const u = T_HALT - t; return V * u * u / (2 * DEC); }
    return V * DEC / 2 + V * (CRUISE - t);
  }

  /**
   * The opening for this battle, or null: o.kind 'field', 'siege' (an assault: the
   * garrison is already on its walls), 'walls' (holding your walls against a storm: the rite
   * in the town's square, omen-camp-walls.js), 'beach' (a landing: the column comes off the
   * ships) or 'sea' (a sea battle: the scene on the flagship's deck, no march — the
   * battle ends it with end()), for a people with a camp (omen-camp.js). Hides the HUD
   * and puts Skip in the corner.
   */
  function open(o) {
    const area = o.area;
    if (area) {
      area.classList.remove('battle-opening');
      area.querySelectorAll('.battle-skip').forEach(function (b) { b.remove(); });
    }
    if (!area || !o.kind || !II.omenCamp || !II.omenCamp.available(o.kind === 'sea' ? 'sea' : 'land')) return null;
    if (II.battle && II.battle.autoChargeTick > 0) return null;    // sandbox batches: no ceremony
    // A people that opens drawn up on the line (omen-camp.js) does not march: the field
    // sweeps in over its scene, both armies already in their places.
    const drawnUp = o.kind !== 'beach' && o.kind !== 'sea' && o.kind !== 'walls' && !!(II.omenCamp.drawnUp && II.omenCamp.drawnUp());
    const op = { area, kind: o.kind, drawnUp, cover: null, skipped: false, reduced: reducedMotion(), camped: false,
      veilColor: null, m: null, done: false, _skip: [] };
    // (a Skip pressed before the camp began listening ends it as soon as it does: the press was made, and the button is spent)
    op.onSkip = function (fn) { op._skip.push(fn); if (op.skipped && !op.done) fn(); };
    area.classList.add('battle-opening');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'battle-skip';
    btn.textContent = 'Skip ▸▸';
    btn.setAttribute('aria-label', 'Skip to the battle');
    btn.addEventListener('click', function (e) { e.stopPropagation(); skip(op); });
    area.appendChild(btn);
    op.btn = btn;
    return op;
  }

  function skip(op) {
    if (op.skipped || op.done) return;
    op.skipped = true;
    op._skip.forEach(function (f) { f(); });               // the camp ends at once
    if (op.m && !op.m.halted) { settle(op); ready(op); toTheField(); }   // the march: everyone to his place
    if (op.m && op.m.sweep) { op.m.camOff = true; ready(op); }
  }

  // The columns stop: the tramp gives way to the field waiting for the order.
  function toTheField() {
    II.audio.stopBed('march');
    II.audio.bed('preBattle');
  }

  function marching(op) { return !!(op && op.m && !op.m.halted); }

  function ready(op) {
    if (op.done) return;
    op.done = true;
    op.area.classList.remove('battle-opening');
    if (op.btn) op.btn.remove();
  }

  // Everyone straight to his place in the line.
  function settle(op) {
    const m = op.m;
    m.halted = true;
    m.camOff = true;
    m.all.forEach(function (u) {
      u._march = null;
      if (m.shore != null) u._aboard = false;
      u.x = u.px = u._slot.x; u.y = u.py = u._slot.y;
      u.noLerp = true;
    });
  }

  /**
   * After the armies are spawned and deployed. o: { lists: { a|d: { inf, arc, cav } }, W, H,
   * preShift: { a, d } (the pre-battle hold back), enemyMarches, shore (a landing: the
   * beach's inland edge — the attacker's men short of it are still aboard, unseen) }.
   */
  function begin(op, o) {
    const m = op.m = { W: o.W, H: o.H, ticks: 0, all: [], heads: {}, yc: 0, z: ZOOM, halted: false, camOff: false,
      shore: o.shore == null ? null : o.shore };
    ['a', 'd'].forEach(function (side) {
      const L = o.lists[side];
      [].concat(L.inf, L.arc, L.cav).forEach(function (u) {
        if (!u.alive) return;
        // The place the pre-battle march-in leads to (battle.js: the slot, held back).
        u._slot = side === 'a'
          ? { x: Math.max(24, u.targetX - o.preShift.a), y: u.targetY }
          : { x: Math.min(o.W - 24, u.targetX + o.preShift.d), y: u.targetY };
        m.all.push(u);
      });
    });
    if (op.skipped || op.reduced) { settle(op); ready(op); m.camOff = !op.reduced; return; }
    if (op.drawnUp) {                                       // drawn up: in place, then the sweep
      settle(op);
      if (op.cover) { m.sweep = true; m.camOff = false; } else ready(op);
      return;
    }
    const atk = m.all.filter(u => u.side === 'a');
    if (!atk.length) { settle(op); ready(op); return; }
    const ys = atk.map(u => u._slot.y);
    m.yc = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
    column(m, 'a', atk, Math.max.apply(null, atk.map(u => u._slot.x)) + 48);
    // A column too long for the riding camera even at its widest: the camera rides higher.
    m.z = Math.max(1.15, Math.min(ZOOM, FIT * m.W / Math.max(1, m.heads.a.len)));
    const def = m.all.filter(u => u.side === 'd');
    if (o.enemyMarches && def.length) column(m, 'd', def, Math.min.apply(null, def.map(u => u._slot.x)) - 48);
    place(m, 0);
    II.audio.bed('march');
  }

  // A side's column, head first: the cavalry, then the general, then the foot line by line
  // (the front line first), then the archers — each block behind its standard, in files
  // widened until the column fits the riding camera's view (a big army marches broad).
  // Within a block, the files take the men by the height of their place in the line and
  // the ranks by how far forward it is, so forming the line mostly spreads them.
  function column(m, side, figs, headEnd) {
    const dir = side === 'a' ? 1 : -1;
    const groups = new Map();
    figs.forEach(function (u) {
      const g = u._fGroup || (side + u.type);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(u);
    });
    const all = Array.from(groups.values());
    const cls = l => l[0].type === 'cav' ? 'cav' : l[0].type === 'arc' ? 'arc' : 'foot';
    const mean = (l, k) => l.reduce((s, u) => s + u._slot[k], 0) / l.length;
    const cav = all.filter(l => cls(l) === 'cav').sort((a, b) => mean(a, 'y') - mean(b, 'y'));
    const foot = all.filter(l => cls(l) === 'foot').sort((a, b) => dir * (mean(b, 'x') - mean(a, 'x')));
    const arc = all.filter(l => cls(l) === 'arc');
    const lengthFor = (ff, cf) => {
      const per = Math.max(1, Math.floor(cf / Math.max(1, cav.length)));
      const cavR = cav.reduce((r, l) => Math.max(r, Math.ceil(l.length / per)), 0);
      return (cav.length ? cavR * CAV_RANK + GAP : 0) + GENERAL_GAP
        + foot.concat(arc).reduce((s, l) => s + Math.ceil(l.length / ff) * RANK + GAP, 0);
    };
    const target = FIT * m.W / ZOOM;
    let files = 5, cavFiles = 4;
    while (lengthFor(files, cavFiles) > target && (files < MAX_FILES || cavFiles < MAX_CAV_FILES)) {
      files = Math.min(MAX_FILES, files + 1);
      if (files % 2 === 0) cavFiles = Math.min(MAX_CAV_FILES, cavFiles + 1);
    }
    let at = 0;
    function block(list, file0, nFiles, total, fy, rx) {
      const byY = list.slice().sort((a, b) => a._slot.y - b._slot.y), per = Math.ceil(byY.length / nFiles);
      let ranks = 0;
      for (let j = 0; j < nFiles; j++) {
        const file = byY.slice(j * per, (j + 1) * per).sort((a, b) => dir * (b._slot.x - a._slot.x));
        file.forEach(function (u, r) { u._march = { ox: -(at + r * rx), oy: (file0 + j - (total - 1) / 2) * fy }; });
        ranks = Math.max(ranks, file.length);
      }
      // The block's standard (its first man, battle-render.js) to its head, middle file.
      const bearer = list[0], head = list.filter(u => u._march.ox === -at)
        .sort((a, b) => Math.abs(a._march.oy) - Math.abs(b._march.oy))[0];
      if (head && bearer !== head) { const c = bearer._march; bearer._march = head._march; head._march = c; }
      return ranks;
    }
    if (cav.length) {
      const per = Math.max(1, Math.floor(cavFiles / cav.length));
      let ranks = 0;
      cav.forEach(function (l, i) { ranks = Math.max(ranks, block(l, i * per, per, per * cav.length, CAV_FILE, CAV_RANK)); });
      at += ranks * CAV_RANK + GAP;
    }
    const general = at;                                     // the general rides here
    at += GENERAL_GAP;
    foot.concat(arc).forEach(function (l) { at += block(l, 0, files, files, FILE, RANK) * RANK + GAP; });
    m.heads[side] = { end: headEnd, dir, len: at, general };
  }

  // Every marching man where his column has him at t (s).
  function place(m, t) {
    const rem = remaining(t);
    for (let i = 0; i < m.all.length; i++) {
      const u = m.all[i], q = u._march;
      if (!q) continue;
      const h = m.heads[u.side];
      const head = h.end - rem * h.dir;
      u.x = head + q.ox * h.dir;
      u.y = m.yc + q.oy;
      if (m.shore != null && u.side === 'a') u._aboard = u.x < m.shore;
    }
  }

  /** Each sim step (pre-battle): march the columns; at the halt hand the men to the
   *  pre-battle march-in; when the lines are formed, the HUD. A charge ends the march. */
  function tick(op, phase) {
    const m = op.m;
    if (!m) return;
    m.ticks++;                                              // the camera's clock runs on
    if (op.done) return;
    const t = m.ticks / hz();
    if (m.sweep) { if (t >= SWEEP + 0.25) ready(op); return; }
    if (!m.halted && (phase !== 'pre-battle' || t >= T_HALT)) {
      m.halted = true;
      m.all.forEach(function (u) { u._march = null; if (m.shore != null) u._aboard = false; });
      if (phase !== 'pre-battle') { m.camOff = true; ready(op); }   // a charge: the march goes on as the advance
      else toTheField();
      return;
    }
    if (!m.halted) place(m, t);
    if (t >= T_HALT + READY) ready(op);
  }

  /** The camera this frame, { cx, cy, z, veil, veilColor } in the field's logical px, or
   *  null for the battle's own view. alpha: the frame's place between two sim steps. */
  function camera(op, alpha) {
    const m = op && op.m;
    if (!m) return null;
    const t = (m.ticks + (alpha || 0)) / hz();
    if (m.sweep) {                                          // the field sweeps in over the scene
      const s = Math.min(1, t / SWEEP);
      if (m.camOff || s >= 1) { m.camOff = true; return null; }
      return { cx: m.W / 2, cy: m.H / 2, z: 1, cover: op.cover, sweep: s, veil: 0 };
    }
    const veil = op.camped && !op.skipped ? Math.max(0, 1 - t / VEIL) : 0;
    if (m.camOff || !m.heads.a || t >= PULL_AT + PULL) {
      if (veil <= 0) { m.camOff = true; return null; }
      return { cx: m.W / 2, cy: m.H / 2, z: 1, veil, veilColor: op.veilColor };
    }
    const h = m.heads.a, s = ease((t - PULL_AT) / PULL);
    const follow = h.end - remaining(Math.min(t, T_HALT)) - LEAD * m.W / m.z;
    return { cx: lerp(follow, m.W / 2, s), cy: lerp(m.yc - LIFT, m.H / 2, s), z: Math.pow(m.z, 1 - s), veil, veilColor: op.veilColor };
  }

  /** Where each side's general rides while the columns march ({ a, d } in field px), or
   *  null: behind the cavalry, at the head of the foot (battle-render.js eases him there). */
  function generalAt(op) {
    const m = op && op.m;
    if (!m || m.halted || m.camOff) return null;
    const t = m.ticks / hz(), rem = remaining(t), out = {};
    // The group eases after its place, so it is set ahead by the lag that easing leaves
    // at the column's pace (the pace falls to nothing at the halt).
    const pace = t < CRUISE ? 1 : Math.max(0, (T_HALT - t) / DEC);
    const lead = V / hz() / EASE * pace;
    ['a', 'd'].forEach(function (side) {
      const h = m.heads[side];
      if (!h) return;
      let x = h.end - rem * h.dir - (h.general + GENERAL_GAP * 0.35 - lead) * h.dir;
      if (side === 'a' && m.shore != null) x = Math.max(x, m.shore + 8);     // he waits on the beach
      out[side] = { x, y: m.yc };
    });
    return out;
  }

  II.battleMarch = Object.assign(II.battleMarch || {}, { open, begin, tick, camera, generalAt, skip, marching, end: ready });
})();

;
// js/battle-morale.js
// ── BATTLE MORALE — the army-morale number ──────────────────────────────────
// docs/features/Implemented/battle-morale.md ("cohesion"). Recomputed every combat tick from the
// share of the army's strength lost, so bonuses can never be wiped:
//   start + mentality − L × lossShare − drains − shocks + recovery + rally
// A wavering army (below MORALE.bands.wavering, and below the enemy) sheds whole
// cohorts; a side breaks at 0. No DOM. Constants: MORALE (data-units-combat.js §13f).

(function () {
  let _bmSides = null;          // the live battle: { a: side, d: side }
  let _bmSeconds = 0;           // fighting seconds so far

  function _moraleTable() { return window.MORALE; }
  const _other = k => (k === 'a' ? 'd' : 'a');
  const _standing = u => u.alive && !u.routed;
  const _isInf = u => u.type === 'heavy' || u.type === 'light';

  // The start and the lines it is made of ([label, points]; zero lines left out).
  // `names` labels the discipline and general lines.
  function _startParts(i, names) {
    const M = _moraleTable(), N = names || {};
    const parts = [['Base', 100]];
    const add = (label, v) => { if (Math.abs(v) > 1e-9) parts.push([label, v]); };
    add(N.discipline || 'Discipline', i.discipline || 0);
    add(N.general || 'General', i.general || 0);
    add('Enemy general', -(i.enemyGeneralHit || 0));
    add('Politics', i.politics || 0);
    add('Missions', i.missions || 0);
    add('Omen', i.omen || 0);
    const raw = parts.reduce((a, p) => a + p[1], 0);
    const v = raw * (i.treasuryMult == null ? 1 : i.treasuryMult);
    add('Treasury strain', v - raw);
    const total = Math.max(M.startFloor, Math.min(M.startCap, v));
    add(total < v ? 'Cap' : 'Floor', total - v);
    return { total, parts };
  }

  /** Start value from its inputs, all optional: { discipline, general,
   *  enemyGeneralHit, politics, missions, omen, treasuryMult }. */
  function startMorale(inputs) { return _startParts(inputs || {}).total; }

  /** A side's start from the campaign, with its lines — the realtime battle and
   *  auto-resolve (quickBattle) both read it, so the two resolvers share the inputs.
   *  o = { region (its owner says whose side: the player's key is playerKey()), statsFid,
   *  gen, enemyGen, missionRegionId, omen, treasuryMult, skillsApart (auto-resolve: the generals' skills
   *  count in its own reckoning, quickResolve.skills, not here) }.
   *  Politics, missions and treasury strain count for the player's side only. */
  function sideStartParts(o) {
    const player = typeof regionOwnedByPlayer === 'function' && regionOwnedByPlayer(o.region);
    const rid = o.missionRegionId || (o.region && o.region.id);
    const mods = g => (typeof generalBattleModsForBattle === 'function')
      ? generalBattleModsForBattle(g, rid) : { moraleBonus: 0, defMoraleHit: 0 };
    // generalBattleModsForBattle folds the player's mission morale into the general's.
    const mission = (typeof getMissionBattleBuffs === 'function') ? (getMissionBattleBuffs(rid).moraleBonus || 0) : 0;
    const politics = (player && window.politics && typeof window.politics.activeModifiers === 'function')
      ? (window.politics.activeModifiers().battleMoraleBonus || 0)
        + (window.politicsArcs ? politicsArcs.generalMorale(o.gen) : 0) : 0;   // + the Druids' Ban
    const strain = o.treasuryMult != null ? o.treasuryMult
      : (typeof treasuryStrain === 'function' && typeof G !== 'undefined' && G ? treasuryStrain(G.gold).moraleMult : 1);
    const disc = _disciplineEntry(o.statsFid);
    return _startParts({
      discipline: disc ? _moraleTable().discipline : 0,
      general: o.skillsApart ? 0 : mods(o.gen).moraleBonus - mission,
      enemyGeneralHit: o.skillsApart ? 0 : mods(o.enemyGen).defMoraleHit,
      politics,
      missions: player ? mission : 0,
      omen: o.omen || 0,
      treasuryMult: player ? strain : 1,
    }, { discipline: disc && disc.name, general: o.gen && o.gen.name });
  }
  function sideStart(o) { return sideStartParts(o).total; }

  function _disciplineEntry(fid) {
    const list = ((typeof FACTION_COMBAT_BONUSES !== 'undefined' && FACTION_COMBAT_BONUSES) || {})[fid] || [];
    return list.find(e => e.kind === 'discipline') || null;
  }
  /** Discipline points for a faction (troop-stats id) — attack and defence alike. */
  function disciplineFor(fid) { return _disciplineEntry(fid) ? _moraleTable().discipline : 0; }

  // The dead count in full, men who fled at MORALE.fledWeight — a broken cohort shakes
  // the army without ending it on the spot, so a beaten army can be seen crumbling. A
  // people's special weighs its own (moraleWeight: one elephant as five men).
  function _lossShare(figures) {
    const M = _moraleTable(), W = M.classWeight;
    let total = 0, lost = 0;
    for (let i = 0; i < figures.length; i++) {
      const u = figures[i];
      const w = u.moraleWeight != null ? u.moraleWeight : W[u.type] != null ? W[u.type] : 1;
      total += w;
      if (!u.alive) lost += w;
      else if (u.routed) lost += w * M.fledWeight;
    }
    return total > 0 ? lost / total : 0;
  }

  // Top and bottom of a side's standing infantry, or null.
  function _infReach(figures) {
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < figures.length; i++) {
      const u = figures[i];
      if (!_standing(u) || !_isInf(u)) continue;
      if (u.y < y0) y0 = u.y;
      if (u.y > y1) y1 = u.y;
    }
    return isFinite(y0) ? { y0, y1 } : null;
  }

  // Enemy front files lapping round a side's flank: standing infantry wheeled forward
  // (_fHook: battle-line.js) beyond the end of this side's infantry.
  function _wrappers(enemyFigures, reach, margin) {
    if (!reach) return [];
    return enemyFigures.filter(u => _standing(u) && _isInf(u) && (u._fHook || 0) > 4
      && (u.y < reach.y0 - margin || u.y > reach.y1 + margin));
  }

  /** One battle's sides: { a, d }, each { start, startParts, figures, lossMult,
   *  floor, recoveryMult, recoveryFlat, rallies (Fury of Battle), rallyCharges,
   *  autoRally (an AI side spends its charges itself), drainPerSec }; `cohorts` —
   *  the field is deployed in battle-formation cohort blocks, so cohorts can break.
   *  Figures stay in their arrays when they fall. */
  function begin(sides, cohorts) {
    _bmSeconds = 0;
    _bmSides = {};
    ['a', 'd'].forEach(k => {
      const s = sides[k] || {};
      _bmSides[k] = {
        start: s.start != null ? s.start : 100,
        startParts: s.startParts || [['Base', s.start != null ? s.start : 100]],
        figures: s.figures || [],
        lossMult: s.lossMult != null ? s.lossMult : 1,
        floor: s.floor || 0,
        recoveryMult: s.recoveryMult != null ? s.recoveryMult : 1,
        recoveryFlat: s.recoveryFlat || 0,
        rallies: s.rallies || 0,  // Fury of Battle: breaking cohorts that rally instead
        rallyCharges: s.rallyCharges || 0,
        autoRally: !!s.autoRally,
        ralliesUsed: 0,
        drainPerSec: s.drainPerSec || 0,
        mentality: 'balanced',
        lossShare: 0, drained: 0, penalty: 0, shockNeg: 0, shockPos: 0, recovered: 0, rallied: 0,
        history: [],              // [seconds, lossShare] — the recovery window
        charged: {},              // cohort key → when it last shook the side
        terror: {},               // cohort key → when a beast last shook it (battle-traits.js)
        wrapped: false,
        brokenCohorts: [],        // { co, at, y0, y1, reformed } — this side's broken cohorts
        lastBreak: -Infinity, firstBreak: null,
        terms: null,              // the live lines of the last tick (breakdown)
        value: 0,
      };
    });
    _bmSides.cohorts = !!cohorts;
    tick(0);
  }

  // Share lost over the last `window` seconds.
  function _recentLoss(s, window) {
    const h = s.history;
    let i = 0;
    while (i < h.length - 1 && h[i + 1][0] <= _bmSeconds - window) i++;
    return s.lossShare - (h.length ? h[i][1] : 0);
  }

  /** Advance by `seconds` of fighting — battle.js passes one 1× combat tick per
   *  combat tick, so drains, shocks and recovery keep pace with the fighting at any
   *  speed. `mentality` ({ a?, d? }) is the live order; a side without one keeps its
   *  last. */
  function tick(seconds, mentality) {
    if (!_bmSides) return;
    const M = _moraleTable(), S = M.shocks, R = M.recovery;
    _bmSeconds += seconds;
    const decay = Math.pow(0.5, seconds / M.shockHalfLife);
    ['a', 'd'].forEach(k => {
      const s = _bmSides[k];
      if (mentality && mentality[k]) s.mentality = mentality[k];
      s.lossShare = _lossShare(s.figures);
      s.history.push([_bmSeconds, s.lossShare]);
      while (s.history.length > 2 && s.history[1][0] <= _bmSeconds - R.window) s.history.shift();
      s.shockNeg *= decay;
      s.shockPos *= decay;
      s.drained += s.drainPerSec * seconds;
      s.wrapped = _wrappers(_bmSides[_other(k)].figures, _infReach(s.figures), M.wrapMargin).length > 0;
      if (s.wrapped) s.shockNeg += S.wrappedPerSec * seconds;
    });
    ['a', 'd'].forEach(k => {
      const s = _bmSides[k];
      const ment = M.mentality[s.mentality] || M.mentality.balanced;
      const ceiling = s.start + ment.offset;
      const t = {
        offset: ment.offset,
        losses: -M.lossWeight * s.lossShare * s.lossMult * ment.lossMult,
        drained: -s.drained,
        ambush: -s.penalty * ment.shockMult,
        shocks: -s.shockNeg * ment.shockMult,
        lift: s.shockPos,
        rallied: s.rallied,
      };
      const before = ceiling + t.losses + t.drained + t.ambush + t.shocks + t.lift + t.rallied;
      // Rallying while losing nobody or less than the other side; never back past
      // the ceiling.
      const mine = _recentLoss(s, R.window);
      const holding = mine <= 0 || mine < _recentLoss(_bmSides[_other(k)], R.window);
      const rate = (holding ? R.perSec * s.recoveryMult : 0) + s.recoveryFlat;
      s.recovered = Math.min(s.recovered + rate * ment.recoveryMult * seconds, Math.max(0, ceiling - before));
      t.recovered = s.recovered;
      let v = before + s.recovered;
      const unfloored = v;
      if (s.floor > 0) v = Math.max(v, Math.min(s.floor, ceiling));
      t.floor = v - unfloored;
      s.terms = t;
      s.value = v;
    });
  }

  /** A lasting blow to a side's morale (the ambush). */
  function penalty(side, points) {
    if (_bmSides && _bmSides[side]) _bmSides[side].penalty += points;
  }

  /** A charge landed on `target`: its side is shaken once per cohort per window. `braced`
   *  (engine v2's Brace): the window starts, with no shock. */
  function charged(target, braced) {
    if (!_bmSides || !target || !_bmSides[target.side]) return;
    const M = _moraleTable(), s = _bmSides[target.side];
    const key = target._fGroup || 'line';
    if (_bmSeconds - (s.charged[key] != null ? s.charged[key] : -Infinity) < M.chargeWindow) return;
    s.charged[key] = _bmSeconds;
    if (!braced) s.shockNeg += M.shocks.charge;
  }

  /** A beast came within reach of `target` (battle-traits.js terror): its side is shaken once per
   *  cohort per window, a window of its own, so a charge just before doesn't hide it. */
  function terror(target) {
    if (!_bmSides || !target || !_bmSides[target.side]) return;
    const M = _moraleTable(), s = _bmSides[target.side];
    const key = target._fGroup || 'line';
    if (_bmSeconds - (s.terror[key] != null ? s.terror[key] : -Infinity) < M.chargeWindow) return;
    s.terror[key] = _bmSeconds;
    // (By its share of the army: a big army isn't shaken more for standing in more cohorts.)
    let near = 0, all = 0;
    s.figures.forEach(u => { if (!_standing(u)) return; all++; if ((u._fGroup || 'line') === key) near++; });
    s.shockNeg += (M.shocks.terror || 0) * near / Math.max(1, all);
  }

  // How likely a standing cohort is to be the one that breaks.
  function _breakWeight(c, s, enemyFigures, B) {
    const figs = c.figs;
    let n = 0, mor = 0, y0 = Infinity, y1 = -Infinity, x = 0;
    figs.forEach(u => {
      mor += u.maxMorale || B.baseMorale;
      if (!_standing(u)) return;
      n++; x += u.x;
      if (u.y < y0) y0 = u.y;
      if (u.y > y1) y1 = u.y;
    });
    x /= Math.max(1, n);
    const thinned = 1 - n / Math.max(1, figs.length);
    const flanked = enemyFigures.some(u => _standing(u) && (u._fHook || 0) > 4
      && u.y > y0 - B.flankReach && u.y < y1 + B.flankReach && Math.abs(u.x - x) < B.flankReach);
    const nextToBroken = s.brokenCohorts.some(b => !b.reformed && b.y0 < y1 + B.near && b.y1 > y0 - B.near);
    const w = (B.baseMorale / Math.max(5, mor / Math.max(1, figs.length)))
      * (1 + B.thinnedWeight * thinned)
      * (c.front ? B.frontWeight : 1) * (flanked ? B.flankedWeight : 1) * (nextToBroken ? B.nearRoutWeight : 1);
    return { w, y0, y1 };
  }

  /** Cohort breaking (where the field is deployed in cohort blocks): each combat tick
   *  a wavering side may lose one cohort, at most one per side every `cooldown`
   *  seconds. `rng` is the battle's seeded RNG; `pace` the share of a full
   *  combat tick each tick stands for. Returns [{ side, cls, rallied? }]. */
  function breakStep(rng, pace) {
    const out = [];
    if (!_bmSides || !_bmSides.cohorts) return out;
    const M = _moraleTable(), B = M.breaking, band = M.bands.wavering;
    ['a', 'd'].forEach(k => {
      const s = _bmSides[k];
      if (s.value >= band || s.value <= 0 || _bmSeconds - s.lastBreak < B.cooldown) return;
      // Only the side losing the contest of nerve: a winner wavering at the end of a
      // hard fight doesn't shed cohorts while the enemy is closer to breaking.
      if (s.value >= _bmSides[_other(k)].value) return;
      // (A people's steady men standing out of the fight: less often — battle-traits.js.)
      if (rng() >= B.chancePerTick * (pace || 1) * (band - s.value) / band * II.battleTraits.breakMult(k)) return;
      const enemy = _bmSides[_other(k)].figures;
      // (A people's sworn cohorts never break — battle-traits.js.)
      const list = II.battleLine.cohorts(k).filter(c => II.battleTraits.breaks(c.co));
      if (!list.length) return;
      const ws = list.map(c => _breakWeight(c, s, enemy, B));
      let r = rng() * ws.reduce((a, w) => a + w.w, 0), i = 0;
      while (i < ws.length - 1 && (r -= ws[i].w) > 0) i++;
      s.lastBreak = _bmSeconds;
      if (s.rallies > 0) {
        s.rallies--;
        out.push({ side: k, cls: list[i].cls, rallied: true });
        return;
      }
      II.battleFormation.breakCohort(list[i].co);
      s.brokenCohorts.push({ co: list[i].co, at: _bmSeconds, y0: ws[i].y0, y1: ws[i].y1, reformed: false });
      if (s.firstBreak == null) s.firstBreak = _bmSeconds;
      // (Engine v2: a side that closes ranks takes no shock from it — battle-sim-stratagems.js.)
      const quiet = II.battleSim && II.battleSim.stratOnBreak ? II.battleSim.stratOnBreak(k, list[i].co, ws[i].y0, ws[i].y1) : false;
      if (!quiet) s.shockNeg += M.shocks.cohortRout;
      _bmSides[_other(k)].shockPos += M.shocks.enemyCohortRout;
      out.push({ side: k, cls: list[i].cls });
    });
    if (out.some(b => !b.rallied)) tick(0);
    return out;
  }

  /** A cohort broken by its own nerve (battle-sim-combat.js, engine v2), booked as
   *  breakStep books one: the shocks, and the list a Rally re-forms from. `quiet`: its side
   *  closed ranks — no shock on its own army. */
  function noteBreak(side, co, y0, y1, quiet) {
    const s = _bmSides && _bmSides[side];
    if (!s) return;
    const M = _moraleTable();
    s.brokenCohorts.push({ co, at: _bmSeconds, y0, y1, reformed: false });
    if (s.firstBreak == null) s.firstBreak = _bmSeconds;
    if (!quiet) s.shockNeg += M.shocks.cohortRout;
    _bmSides[_other(side)].shockPos += M.shocks.enemyCohortRout;
  }

  /** Fury of Battle for a cohort breaking on its own nerve (engine v2): true — and spent — if
   *  the side still holds a cohort's rally, as breakStep spends one. */
  function holdBreak(side) {
    const s = _bmSides && _bmSides[side];
    if (!s || !(s.rallies > 0)) return false;
    s.rallies--;
    return true;
  }

  /** A shock to a side's morale that fades as any other (engine v2's War cry). */
  function shock(side, points) {
    const s = _bmSides && _bmSides[side];
    if (!s) return;
    s.shockNeg += points;
    tick(0);
  }

  /** Rally (spends a charge): the shocks clear, cohorts broken in the last
   *  reformWindow seconds re-form, and morale lifts by up to `points` — never above
   *  the side's start. Returns { side, gain, men } or null (no charge / broken). */
  function rally(side) {
    const s = _bmSides && _bmSides[side];
    if (!s || s.rallyCharges <= 0 || s.value <= 0) return null;
    const M = _moraleTable(), R = M.rally;
    s.rallyCharges--;
    s.ralliesUsed++;
    s.shockNeg = 0;
    let men = 0;
    // (Engine v2: only the cohorts broken within the general's reach turn back; none while he is
    // wounded — battle-sim-general.js.)
    const band = II.battleSim && II.battleSim.genRallyBand ? II.battleSim.genRallyBand(side) : null;
    if (_bmSides.cohorts) s.brokenCohorts.forEach(b => {
      if (b.reformed || _bmSeconds - b.at > R.reformWindow) return;
      if (band === false || (band && (b.y1 < band.y0 || b.y0 > band.y1))) return;
      b.reformed = true;
      men += II.battleFormation.reformCohort(b.co);
    });
    tick(0);
    const ment = M.mentality[s.mentality] || M.mentality.balanced;
    const gain = Math.min(R.points, Math.max(0, s.start + ment.offset - s.value));
    s.rallied += gain;
    tick(0);
    return { side, gain, men };
  }

  /** An AI side with a charge rallies while it wavers and the fight is still close —
   *  the enemy Shaken or worse. Against a Steady enemy a Rally only buys time with
   *  men, so it keeps the charge and breaks as it would have. */
  function autoRally() {
    const out = [];
    if (!_bmSides) return out;
    const shaken = _moraleTable().bands.shaken;
    ['a', 'd'].forEach(k => {
      const s = _bmSides[k];
      if (s.autoRally && s.rallyCharges > 0 && band(k) === 'wavering' && value(_other(k)) < shaken) {
        const r = rally(k);
        if (r) out.push(r);
      }
    });
    return out;
  }

  /** 'steady' | 'shaken' | 'wavering' | 'broken' (MORALE.bands). */
  function band(side) {
    const v = value(side), B = _moraleTable().bands;
    return v <= 0 ? 'broken' : v < B.wavering ? 'wavering' : v < B.shaken ? 'shaken' : 'steady';
  }

  /** Why a side stands where it does: the start's lines (the first `startLines`),
   *  then the live ones — [label, points], small ones left out; they sum to `value`. */
  function breakdown(side) {
    const s = _bmSides && _bmSides[side];
    if (!s) return null;
    const t = s.terms || {};
    const parts = s.startParts.slice();
    const add = (label, v) => { if (Math.abs(v || 0) >= 0.5) parts.push([label, v]); };
    add(s.mentality.charAt(0).toUpperCase() + s.mentality.slice(1), t.offset);
    add('Losses ' + Math.round(s.lossShare * 100) + ' %', t.losses);
    add('Drain', t.drained);
    add('Ambush', t.ambush);
    add('Shocks', t.shocks);
    add('Enemy routs', t.lift);
    add('Recovery', t.recovered);
    add('Rally', t.rallied);
    add('Holds at', t.floor);
    return { start: s.start, value: s.value, band: band(side), parts, startLines: s.startParts.length };
  }

  function rallyCharges(side) { return _bmSides ? _bmSides[side].rallyCharges : 0; }
  function value(side)     { return _bmSides ? _bmSides[side].value : 100; }
  function broken(side)    { return !!_bmSides && _bmSides[side].value <= 0; }
  function lossShare(side) { return _bmSides ? _bmSides[side].lossShare : 0; }

  /** For the sandbox's telemetry: whether cohorts could break, each side's start /
   *  value / weighted strength lost / cohorts broken / first cohort break / rallies,
   *  and the seconds fought. */
  function summary() {
    if (!_bmSides) return null;
    const pick = f => ({ a: f(_bmSides.a), d: f(_bmSides.d) });
    return {
      breaking: _bmSides.cohorts,
      start: pick(s => s.start),
      value: pick(s => s.value),
      lossShare: pick(s => s.lossShare),
      cohortsBroken: pick(s => s.brokenCohorts.length),
      firstBreak: pick(s => s.firstBreak),
      rallies: pick(s => s.ralliesUsed),
      seconds: _bmSeconds,
    };
  }

  II.battleMorale = Object.assign(II.battleMorale || {}, {
    startMorale,
    sideStart,
    sideStartParts,
    disciplineFor,
    begin,
    tick,
    penalty,
    charged,
    terror,
    breakStep,
    noteBreak,
    holdBreak,
    shock,
    rally,
    autoRally,
    rallyCharges,
    band,
    breakdown,
    value,
    broken,
    lossShare,
    summary,
  });
})();

;
// js/battle-traits.js
// ── BATTLE · TRAITS — what a people's special does on the field ─────────────
// docs/features/Implemented/unique-units.md §7b. Always on, never ordered: a figure carries its
// special's `traits` (battle-spawn.js _asSpecial), and battle.js asks here at its seams — a
// charge's blow (chargeMult), its shock (unshaken) and what follows it (trample, afterCharge), a
// blow in the press (melee), a volley (looses, bolt: battle-vfx.js) and an arrow's hit
// (missileMult), the chance a cohort breaks (breakMult, breaks:
// battle-morale.js, battle-sim-combat.js), once a combat tick (tick: terror, rampage, javelins, the
// sworn), the advance (javelins) and once a sim step (step: the reserve kneels). Engine v2's
// battles only: Battle V3's blocks have battle-rts-traits.js. A special moves as its class does.
// The numbers are in data (data-units-special.js).
//   beast       — few big figures (spawn, render, formation and morale read it); a beast is no horse
//   trample     — its charge strikes up to `men`: the man it hit, then those within `reach` of
//                 him further along its path, nearest first, each at `dmg` of the blow
//   kontos      — its charge strikes the man it hit and the one behind him, straight on, within
//                 `reach`, at `dmg` of the blow (trample's seam)
//   terror      — each enemy cohort with a man within `reach` is shaken (battle-morale.js terror,
//                 once per cohort per window; v2: its nerve too); a horse charging it strikes at `horse`
//   rampage     — each step it is wounded costs it `panicPerHit` of its own morale; broken, it
//                 runs back through its own side, striking each of its men within `reach` once
//   reserve     — kneels while it stands still with no enemy within `reach` (its place in the
//                 last line is battle-formation.js's / battle-line.js's)
//   steady      — while one stands out of the fight, its side's cohorts break `mult` as often; in
//                 engine v2 the cohorts before it lose `nerve` of their nerve (nerveMult)
//   spearWall   — a charge on it (horse or beast) strikes at `take`, and it strikes the charger
//                 back at `back`
//   javelins    — one throw as the enemy comes within `range` of it, at `weight` of an arrow
//   hunter      — its blows and javelins on a beast land at `mult` and madden it (`panic`); a
//                 beast's charge on it strikes at `charged`
//   evade       — a horse's charge on it strikes at `take`, and it falls back `px` with its own
//   roughGround — read in battle.js meleeStatDmg (the enemy's hill or forest, the river)
//   armoured    — an arrow or javelin strikes it at `missile` (missileMult, battle.js's arrows)
//   tire        — after its first charge its pace is × `speed` for the rest of the battle
//   legs        — a foot soldier's blow on it lands at `mult`
//   sworn       — it never flees on its own nerve: a man of it who routs while his army stands
//                 turns back, and its cohorts never break (it stands in cohorts of its own)
//   assault     — its blows land at `mult` for `ticks` combat ticks from its unit's first blow
//   unshaken    — a charge on it or a beast near it costs its army no nerve (unshaken: battle.js's
//                 charge, battle-sim-combat.js's; _terror)
//   heavyBolt   — it looses every `every`-th volley (looses, battle-vfx.js fireVolley), a bolt (bolt)
//                 at `mult` of its arrow; shields' arrowResist doesn't count against it, and an
//                 armoured man's turning counts at `armour` of itself (missileMult); in engine v2 it
//                 looses at the nearest armoured rider or beast within `aim` px, else as any archer (aim);
//                 a bolt that strikes a beast costs it `panic` of its morale (missileHit)
// No DOM. Loads after battle-morale.js. Public surface: II.battleTraits.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const TERROR_EVERY = 10;      // combat ticks between a beast's looks round it
  let _sides = null;            // { a: [lists], d: [lists] } — the battle's figure lists
  let _specials = [];           // the figures with traits
  let _reserve = [], _throwers = [], _steady = [], _sworn = [];
  let _step = 0;                // combat ticks
  let _simStep = 0;             // sim steps (step)
  let _fronts = null;           // { at, a, d } — each side's foremost standing man, this sim step
  let _logged = new Set();      // the units already gone amok (one log line each)
  let _firstBlow = new Map();   // an assaulting unit's first blow, in combat ticks

  const _standing = u => u.alive && !u.routed;
  const _trait = (u, k) => (u && u.traits && u.traits[k]) || null;
  const _foes = side => _sides[side === 'a' ? 'd' : 'a'];
  // A beast: what the spear wall breaks and the hunter hunts. A horse: any other rider.
  const _beast = u => !!_trait(u, 'beast');
  const _horse = u => u.type === 'cav' && !_beast(u);

  /** A new battle: both sides' figure lists, after every figure is spawned. */
  function begin(sides) {
    _sides = sides;
    _step = 0;
    _simStep = 0;
    _fronts = null;
    _logged = new Set();
    _firstBlow = new Map();
    _specials = [];
    ['a', 'd'].forEach(k => sides[k].forEach(list => list.forEach(u => {
      if (!u.traits) return;
      u._rpHp = u.hp;
      _specials.push(u);
    })));
    _reserve = _specials.filter(u => _trait(u, 'reserve'));
    _throwers = _specials.filter(u => _trait(u, 'javelins'));
    _steady = _specials.filter(u => _trait(u, 'steady'));
    _sworn = _specials.filter(u => _trait(u, 'sworn'));
  }

  // How far `u` stands from the enemy's foremost standing man (each side's front read once a sim step).
  function _gap(u) {
    if (!_fronts || _fronts.at !== _simStep) {
      _fronts = { at: _simStep, a: -Infinity, d: Infinity };
      ['a', 'd'].forEach(k => _sides[k].forEach(list => list.forEach(f => {
        if (!_standing(f)) return;
        if (k === 'a') { if (f.x > _fronts.a) _fronts.a = f.x; } else if (f.x < _fronts.d) _fronts.d = f.x;
      })));
    }
    return u.side === 'a' ? _fronts.d - u.x : u.x - _fronts.a;
  }

  /** × on a charge's blow on `target`: a horse charging a beast that terrifies; any charge on a spear
   *  wall; a beast's on a hunter; a horse's on an evading man. */
  function chargeMult(cav, target) {
    if (!target.traits) return 1;
    let k = 1;
    const T = _trait(target, 'terror'), W = _trait(target, 'spearWall'), H = _trait(target, 'hunter'), E = _trait(target, 'evade');
    if (T && T.horse != null && !_beast(cav)) k *= T.horse;
    if (W) k *= W.take;
    if (H && _beast(cav)) k *= H.charged;
    if (E && _horse(cav)) k *= E.take;
    return k;
  }

  /** Its charge struck `first`: a trampling beast's up to men − 1 more along its path; a kontos's the
   *  man behind him, straight on. `strike(t, k)` strikes one at k × the blow. */
  function trample(cav, first, strike) {
    const K = _trait(cav, 'kontos'), T = _trait(cav, 'trample') || K;
    const men = K ? 2 : T && T.men;
    if (!T || !_sides || !(men > 1)) return;
    let hx = first.x - cav.x, hy = first.y - cav.y;
    if (!hx && !hy) hx = cav.side === 'a' ? 1 : -1;
    const near = [];
    _foes(cav.side).forEach(list => list.forEach(u => {
      if (u === first || !_standing(u)) return;
      const ox = u.x - first.x, oy = u.y - first.y;
      const ahead = ox * hx + oy * hy;
      if (ahead < 0) return;
      if (K && Math.abs(ox * hy - oy * hx) > ahead) return;      // the lance runs on, not aside
      const d = Math.hypot(ox, oy);
      if (d <= T.reach) near.push({ u, d });
    }));
    near.sort((p, q) => p.d - q.d).slice(0, men - 1).forEach(p => strike(p.u, T.dmg));
  }

  /** After a charge struck `target`: a spear wall strikes the charger back (`back(att, def, k)`, battle.js's
   *  one-way blow); an evading man falls back, his own about him with him; a tiring charger slows. */
  function afterCharge(cav, target, back) {
    if ((!target.traits && !cav.traits) || !_sides) return;
    const W = _trait(target, 'spearWall'), E = _trait(target, 'evade'), Ti = _trait(cav, 'tire');
    if (W && target.alive && cav.alive) back(target, cav, W.back);
    if (E && _horse(cav)) {
      const dir = target.side === 'a' ? -1 : 1;
      _sides[target.side].forEach(list => list.forEach(f => {
        if (!_standing(f) || !_trait(f, 'evade') || Math.abs(f.x - target.x) > 16 || Math.abs(f.y - target.y) > 16) return;
        f.x += dir * E.px;
      }));
    }
    if (Ti && !cav._tired) { cav._tired = true; cav.speedMult = (cav.speedMult || 1) * Ti.speed; }
  }

  /** × on a blow by `att` on `def` in the press (battle.js meleeStatDmg): a hunter's on a beast, which
   *  maddens it; a foot soldier's on a horse whose legs are bare; an assaulting unit's in its first clash. */
  function melee(att, def) {
    if (!att.traits && !def.traits) return 1;
    let k = 1;
    const H = _trait(att, 'hunter'), L = _trait(def, 'legs'), As = _trait(att, 'assault');
    if (H && _beast(def)) {
      if (_trait(def, 'rampage') && !def.routed) def.morale = Math.max(0, (def.morale || 0) - H.panic);
      k *= H.mult;
    }
    if (L && (att.type === 'heavy' || att.type === 'light')) k *= L.mult;
    if (As) {
      // The clock is its unit's (its cohort's, a garrison's men having no unit): the first clash, not each man's.
      const key = att.parentUnitId != null ? 'u' + att.parentUnitId : att._fGroup != null ? att.side + 'g' + att._fGroup : att;
      if (!_firstBlow.has(key)) _firstBlow.set(key, _step);
      if (_step - _firstBlow.get(key) < As.ticks) k *= As.mult;
    }
    return k;
  }

  /** Whether a charge on `u` or a beast near it may shake its army: not an unshaken man's. */
  const unshaken = u => !!_trait(u, 'unshaken');

  /** × on an arrow's or javelin's hit on `target` (battle.js's arrows): armour that turns them — of
   *  which a heavy bolt (`bolt`, the shooter's heavyBolt) feels only its `armour` share. */
  function missileMult(target, bolt) {
    const A = target.traits && _trait(target, 'armoured');
    if (!A) return 1;
    return bolt ? 1 - (1 - A.missile) * bolt.armour : A.missile;
  }

  /** An arrow `a` struck `target` (battle.js's arrows, before the hit's own morale): a heavy bolt
   *  maddens a beast — `panic` of its morale, as a hunter's blow does; broken, it runs amok (rampage).
   *  Killed outright by the bolts, the beasts never turned on their own: the bolts answered them no
   *  better than plain arrows did. */
  function missileHit(target, a) {
    const B = a && a.bolt;
    if (!B || !B.panic || !_trait(target, 'rampage') || target.routed) return;
    target.morale = Math.max(0, (target.morale || 0) - B.panic);
  }

  /** Whether `arc` looses in this volley (battle-vfx.js fireVolley): a heavy bolt's crew every
   *  `every`-th, the first among them; every other archer each. */
  function looses(arc) {
    const B = _trait(arc, 'heavyBolt');
    if (!B) return true;
    arc._volleys = (arc._volleys || 0) + 1;
    return (arc._volleys - 1) % B.every === 0;
  }

  /** The heavyBolt an arrow loosed by `arc` carries (battle-vfx.js launchArrow), or null. */
  const bolt = arc => _trait(arc, 'heavyBolt');

  /** The man a heavy bolt's crew looses at (battle-vfx.js fireVolley): the nearest armoured rider or
   *  beast in `pool` within its `aim` — what the bolt is for — or null: the volley's own pick. Engine
   *  A short battle is won at the front rank, where the bolts already answer the
   *  cataphracts as they charge in; v2's horse fights long on the wings (measured, Parthia's 2
   *  Grivpanvar against Egypt's 3 Belly-Bows, 12 seeds: aim 720 takes v2's 12 wins to 5, and would
   *  take 6 to 12). */
  function aim(arc, pool) {
    const B = _trait(arc, 'heavyBolt');
    if (!B || !B.aim || !(II.battleSim && II.battleSim.active && II.battleSim.active())) return null;
    let best = null, bd = B.aim;
    pool.forEach(u => {
      if (!_standing(u) || !((_trait(u, 'armoured') && u.type === 'cav') || _beast(u))) return;
      const d = Math.hypot(u.x - arc.x, u.y - arc.y);
      if (d < bd) { bd = d; best = u; }
    });
    return best;
  }

  /** The javelin men's one throw each, as the enemy's front comes within their range. `launch(from, to,
   *  weight, k)`: battle.js's arrow at its weight, its blow × k (a hunter's on a beast). */
  function javelins(launch) {
    if (!_throwers.length) return;
    _throwers.forEach(u => {
      if (u._thrown || !_standing(u)) return;
      const J = u.traits.javelins;
      if (_gap(u) > J.range) return;
      let to = null, bd = Infinity;
      _foes(u.side).forEach(list => list.forEach(f => {
        if (!_standing(f)) return;
        const d = Math.hypot(f.x - u.x, f.y - u.y);
        if (d < bd) { bd = d; to = f; }
      }));
      if (!to) return;
      u._thrown = true;
      const H = _trait(u, 'hunter');
      launch(u, to, J.weight, H && _beast(to) ? H.mult : 1);
    });
  }

  /** × on the chance one of `side`'s cohorts breaks (battle-morale.js breakStep): while one of its steady
   *  men stands out of the fight. */
  function breakMult(side) {
    if (!_steady.length) return 1;
    let k = 1;
    _steady.forEach(u => {
      const S = u.traits.steady;
      if (u.side === side && _standing(u) && _gap(u) > S.reach) k = Math.min(k, S.mult);
    });
    return k;
  }

  /** × on the nerve a cohort of `side` spanning y0–y1 loses (engine v2, battle-sim-combat.js): while
   *  one of its steady men stands out of the fight behind that stretch of the line. */
  function nerveMult(side, y0, y1) {
    if (!_steady.length) return 1;
    let k = 1;
    _steady.forEach(u => {
      const S = u.traits.steady;
      if (u.side === side && S.nerve && _standing(u) && u.y >= y0 && u.y <= y1 && _gap(u) > S.reach) k = Math.min(k, S.nerve);
    });
    return k;
  }

  /** Whether a cohort (battle-formation.js's: { figs }) may break: not a sworn one. */
  const breaks = co => !(co && co.figs && co.figs.length && _trait(co.figs[0], 'sworn'));

  // Every enemy cohort with a standing man within reach is shaken: its army, and in engine v2 its
  // own nerve — neither while its side is braced (battle-sim-combat.js terrified).
  function _terror(u, T) {
    const seen = new Set(), v2 = II.battleSim && II.battleSim.active && II.battleSim.active();
    _foes(u.side).forEach(list => list.forEach(f => {
      if (!_standing(f) || unshaken(f)) return;
      const key = f._fGroup || 'line';
      if (seen.has(key) || Math.hypot(f.x - u.x, f.y - u.y) > T.reach) return;
      seen.add(key);
      if (!(v2 && II.battleSim.terrified(f))) II.battleMorale.terror(f);
    }));
  }

  // Broken, it runs back through its own side: each of its men within reach struck once. The
  // first step of it shakes its army, and its unit goes in the log.
  function _amok(u, R, strike, out) {
    if (!u._amok) {
      u._amok = new Set();
      II.battleMorale.shock(u.side, (window.MORALE && window.MORALE.shocks.rampage) || 0);
      const unit = u.parentUnitId || u._fGroup || u.special;
      if (!_logged.has(u.side + unit)) {
        _logged.add(u.side + unit);
        const sp = II.armies.specialById(u.special);
        out.push({ side: u.side, name: sp ? sp.name : u.special });
      }
    }
    _sides[u.side].forEach(list => list.forEach(f => {
      if (f === u || !_standing(f) || u._amok.has(f)) return;
      if (Math.abs(f.x - u.x) > R.reach || Math.abs(f.y - u.y) > R.reach) return;
      u._amok.add(f);
      strike(u, f, R.strike);
    }));
  }

  /** Once a combat tick. `strike(att, def, k)`: battle.js's one-way blow at k; `launch`: as javelins'.
   *  Returns [{ side, name }], a unit that went amok this tick, for the log. */
  function tick(strike, launch) {
    const out = [];
    if (!_specials.length) return out;
    _step++;
    if (launch) javelins(launch);
    // The sworn: a man who routed on his own nerve this tick turns back while his army stands.
    _sworn.forEach(u => {
      if (u.alive && u.routed && !II.battleMorale.broken(u.side)) { u.routed = false; u.morale = Math.max(1, u.morale || 0); }
    });
    _specials.forEach(u => {
      if (!u.alive) return;
      const R = _trait(u, 'rampage');
      if (R) {
        if (!u.routed && u.hp < u._rpHp) {
          u.morale = Math.max(0, (u.morale || 0) - (R.panicPerHit || 0));
          if (u.morale <= 0) u.routed = true;
        }
        u._rpHp = u.hp;
        if (u.routed) _amok(u, R, strike, out);
      }
      const T = _trait(u, 'terror');
      if (T && !u.routed && _step % TERROR_EVERY === 0) _terror(u, T);
    });
    return out;
  }

  /** Once a sim step, every phase (battle.js, after the lines' tick): the reserve kneels while it stands
   *  still with no enemy near (battle-render.js draws its `kneel` frame). */
  function step() {
    _simStep++;
    if (!_reserve.length) return;
    _reserve.forEach(u => {
      const moved = u._kx == null ? 0 : Math.abs(u.x - u._kx) + Math.abs(u.y - u._ky);
      u._kx = u.x;
      u._ky = u.y;
      u._kneel = _standing(u) && moved < 0.6 && _gap(u) > u.traits.reserve.reach;
    });
  }

  window.II = window.II || {};
  II.battleTraits = Object.assign(II.battleTraits || {},
    { begin, chargeMult, trample, afterCharge, melee, unshaken, missileMult, missileHit, looses, bolt, aim, javelins, breakMult, nerveMult, breaks, tick, step });
})();

;
