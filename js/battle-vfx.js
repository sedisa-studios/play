// ─────────────────────────────────────────────────────────────────────────────
// battle-vfx.js — battle visual effects + projectile helpers.
//
// Extracted from startBattle's closure in the 2026-05 follow-up. Functions
// here read state that startBattle now publishes on `window.*` (the closure
// `let`/`const` declarations were hoisted in the same pass):
//
//   window.battleLog        ← `let battleLog = []` was inside startBattle
//   window.callouts         ← same
//   window.arrows           ← same
//   window.attackerRegion   ← startBattle's function arg, re-published
//   window.defenderRegion   ← same
//   window._battleTreasurySnap
//   window.BATTLE_FRONT_RANK_BIAS_EXP
//   window.attackerInfantry / window.attackerCavalry / window.attackerArchers
//   window.defenderInfantry / window.defenderCavalry / window.defenderArchers
//   window._battleStats     ← already global pre-cleanup (battle-sandbox counters)
//   window._battleRng       ← already global (seeded RNG, top of battle.js)
//
// Each startBattle call REINITIALISES window.callouts, .arrows and the unit
// arrays, and resets the effects pool (II.battle.vfx.reset) — so state never
// leaks between battles. References here
// use bare names; they resolve to `window.*` via the implicit global lookup.
//
// Load order: AFTER battle.js (so startBattle exists when battle-vfx.js parses
// — though nothing in here runs at parse time, only when called from
// startBattle's sim loop at runtime).
// ─────────────────────────────────────────────────────────────────────────────

function pushLog(text, color) {
  battleLog.unshift({ text, color: color || '#c8a060', age: 0 });
  if (battleLog.length > 7) battleLog.pop();
  II.battle.hud.log(text, color);
}

function pushCallout(text, color) {
  callouts.push({ text, color: color || '#f0d060', age: 0, lifetime: 90 });
}

// ── Combat VFX (battle-graphics-v2 Phase 3) ──────────────────────────────────
// Purely visual: every random draw here is Math.random, never _battleRng. The old
// pushParticles drew three combat rolls per particle, and the trample dust's
// Math.random gate made the combat sequence depend on chance and on reduced
// motion, so a seeded battle never replayed exactly.
//
// Particles live in a fixed pool — parallel typed arrays and a ring cursor that
// reuses the oldest slot when full — so a battle allocates nothing per effect.
// Units' y is their sprite anchor (head height); feet are ~22 px below it.
const _VFX_CAP = 1600;
const _pX = new Float32Array(_VFX_CAP), _pY = new Float32Array(_VFX_CAP);
const _pVX = new Float32Array(_VFX_CAP), _pVY = new Float32Array(_VFX_CAP);
const _pLife = new Float32Array(_VFX_CAP), _pMax = new Float32Array(_VFX_CAP);
const _pSize = new Uint8Array(_VFX_CAP), _pKind = new Uint8Array(_VFX_CAP);
const _pCol = new Array(_VFX_CAP).fill('');
// _pRow: the ground row a falling droplet lands on, or a kick was thrown up from (its depth among the
// men). _pWait: sim ticks before a particle starts (a line's blows all fall on one combat tick; this
// spreads their sparks and blood over it). _pNoMark: a clod that leaves no spot where it lands.
const _pRow = new Float32Array(_VFX_CAP), _pWait = new Uint8Array(_VFX_CAP), _pNoMark = new Uint8Array(_VFX_CAP);
let _pNext = 0;
const _K_BURST = 1, _K_SPARK = 2, _K_BLOOD = 3, _K_DUST = 4, _K_MUD = 5, _K_SNOW = 6, _K_SPLASH = 7, _K_CLOUD = 8;
const _isKick = k => k === _K_DUST || k === _K_MUD || k === _K_SNOW || k === _K_SPLASH || k === _K_CLOUD;   // what the ground throws up
const _SPARK_COLS = ['#fff2c0', '#ffd060', '#ff9a30'];
// Two tones each, so the spray reads on its own ground: mud lighter than wet grass, snow and sand
// a lit side and a shaded one.
const _MUD_COLS = ['#5a4228', '#6e5232', '#84663e'];
const _SNOW_COLS = ['#f6f9fb', '#b4c2ce'];
const _SAND_COLS = ['#e8cc98', '#a8824e'];
const _SPLASH_COLS = ['#ecf6f7', '#cfe6ec'];
const _FEET = 22, _TORSO = 8;
// Per-battle look: ground dust colour, snow (brighter blood), reduced motion; kick: what the
// weather's ground throws up (battle-weather.md §9b, §9e) — 'dust', 'mud' (wet: clods that fall
// straight back and splat), 'snow' (puffs), 'sand' (trails blown downwind) — rate (× how much), and
// track (in mud and snow: the stampTrample opts that moving men and horse leave their tracks with).
// groundTop: the first row that is ground (an arrow flying past its mark can end above the horizon).
// water: how deep a point stands in the field's river, (x, footRow) → 0..1 (II.scene.waterOf), or null.
const _vfxLook = { dust: '#c2ad7e', snow: false, reduced: false, kick: 'dust', rate: 1, track: null, groundTop: 0, water: null };

function _vr(a, b) { return a + Math.random() * (b - a); }

function _emit(kind, x, y, vx, vy, life, size, col, row, wait, noMark) {
  const i = _pNext;
  _pNext = (_pNext + 1) % _VFX_CAP;
  _pX[i] = x; _pY[i] = y; _pVX[i] = vx; _pVY[i] = vy;
  _pLife[i] = _pMax[i] = life;
  _pSize[i] = size; _pKind[i] = kind; _pCol[i] = col;
  _pRow[i] = row || 0; _pWait[i] = wait || 0; _pNoMark[i] = noMark ? 1 : 0;
}

// Water thrown up: white droplets that fall straight back.
function _splash(x, row, n) {
  for (let k = 0; k < n; k++) {
    _emit(_K_SPLASH, x + _vr(-4, 4), row - 1, _vr(-0.9, 0.9), _vr(-1.8, -0.7), _vr(12, 20),
      Math.random() < 0.3 ? 2 : 1, _SPLASH_COLS[Math.random() < 0.6 ? 0 : 1], row);
  }
}

/**
 * Emit n particles of a kind at a unit-anchor point (x, y):
 *   'spark' — bright contact sparks at torso height;  'blood' — droplets, in the
 *   ground stains' colours, thrown away from the blow (opts.dir: ±1), that fall to
 *   his feet and mark the ground;  'dust' — kicked up at the feet, terrain / season
 *   tinted, drifting up (none with reduced motion);  'burst' — the old generic
 *   puff (opts.color). opts.wait: sim ticks before a spark or a droplet starts.
 */
function vfxEmit(kind, x, y, n, opts) {
  const o = opts || {};
  for (let k = 0; k < n; k++) {
    if (kind === 'spark') {
      _emit(_K_SPARK, x, y + _TORSO - 2, _vr(-1.6, 1.6), _vr(-1.8, -0.4), _vr(8, 14), 1,
        o.color || _SPARK_COLS[(Math.random() * 3) | 0], y + _FEET, o.wait);   // (its row: his feet, for the 3D field's depth)
    } else if (kind === 'blood') {
      _emit(_K_BLOOD, x + _vr(-2, 2), y + _TORSO, o.dir ? o.dir * _vr(0.2, 1.5) : _vr(-0.9, 0.9), _vr(-1.5, -0.4), 40,
        Math.random() < 0.3 ? 2 : 1, _vfxLook.snow ? '#8a1010' : '#6e1810', y + _FEET + _vr(-2, 2), o.wait);
    } else if (kind === 'dust') {
      if (_vfxLook.reduced) return;
      const row = y + _FEET, kick = _vfxLook.kick;
      if (_vfxLook.water && _vfxLook.water(x, row) > 0) {   // in the river: a splash, not dust
        if (Math.random() < 0.5) _splash(x, row, 1);
      } else if (kick === 'mud') {
        _emit(_K_MUD, x + _vr(-4, 4), row, (o.dx || 0) * 2 + _vr(-0.9, 0.9), _vr(-1.9, -0.9),
          _vr(14, 22), Math.random() < 0.7 ? 2 : 1, _MUD_COLS[(Math.random() * 3) | 0], row, 0, o.noMark);
      } else if (kick === 'snow') {
        _emit(_K_SNOW, x + _vr(-4, 4), row, (o.dx || 0) + _vr(-0.5, 0.5), _vr(-0.7, -0.25),
          _vr(22, 36), 2, _SNOW_COLS[Math.random() < 0.45 ? 1 : 0], row);
      } else if (o.cloud) {   // thrown out hard, and thick: a beast's fall (vfxThud)
        _emit(_K_CLOUD, x, row, o.dx * 2.4, o.dy, _vr(26, 46), Math.random() < 0.4 ? 3 : 2,
          kick === 'sand' ? _SAND_COLS[Math.random() < 0.4 ? 1 : 0] : _vfxLook.dust, row);
      } else {
        const sand = kick === 'sand';
        _emit(_K_DUST, x + _vr(-3, 3), row, (o.dx || 0) + (sand ? -0.55 : 0) + _vr(-0.3, 0.3), _vr(-0.28, -0.06),
          sand ? _vr(40, 64) : _vr(26, 44), 2, sand ? _SAND_COLS[Math.random() < 0.4 ? 1 : 0] : (o.color || _vfxLook.dust), row);
      }
    } else {
      _emit(_K_BURST, x, y, _vr(-1.2, 1.2), _vr(-1.8, 0.6), _vr(18, 30),
        Math.random() < 0.5 ? 1 : 2, o.color || '#ff9040', y + _FEET);
    }
  }
}

/** The original entry point, kept for any remaining caller: a generic burst. */
function pushParticles(x, y, count, color) {
  vfxEmit('burst', x, y, count, { color });
}

// ── Charge impacts: flash ring + sparks + dust, and a light screen shake ─────
const _impacts = [];                 // { x, y, age }, reused
let _shake = 0, _shakeCool = 0;
const _shakeOut = { x: 0, y: 0 };

// still: no shake (Battle V3: a charge off the screen, battle-rts-dress.js).
function vfxImpact(x, y, still) {
  vfxEmit('spark', x, y, 6);
  vfxEmit('dust', x, y, 4);
  let slot = _impacts.find(f => f.age >= 6);
  if (!slot) { if (_impacts.length >= 24) return; slot = {}; _impacts.push(slot); }
  slot.x = x; slot.y = y + _TORSO; slot.age = 0;
  // 2 px, short, rate-limited (charges land in clusters); never with reduced motion.
  if (!still && !_vfxLook.reduced && _shakeCool <= 0) { _shake = 2; _shakeCool = 14; }
}

// ── The big moments (battle-effects-polish.md): the lines meeting, a charge landing, a beast down ─
// Draw-only. The steady melee stays calm; these are where the shake and the dust are spent.
let _tick = 0;                       // sim ticks this battle
const _clashQ = [];                  // stretches of the line meeting: { at, x, y, a, d }
let _clashY = null, _clashT0 = 0;    // where and when the foot first met
const _landed = new Map();           // a squadron's (a beast's) last landing, in ticks

/** A short shake, kept apart from the last one; never with reduced motion. */
function _bigShake(px) {
  if (!_vfxLook.reduced && _shakeCool <= 0) { _shake = px; _shakeCool = 90; }
}
function _dustRing(x, y, n, r) {
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    vfxEmit('dust', x + Math.cos(a) * r, y + Math.sin(a) * r * 0.45, 1, { dx: Math.cos(a) * 0.5 });
  }
}

/** A man driven back (a draw-only offset that eases out: vfxTick). (dx, dy): a unit direction. */
function vfxShove(u, dx, dy, k) {
  if (_vfxLook.reduced) return;
  u._ox = (u._ox || 0) + dx * k;
  u._oy = (u._oy || 0) + dy * k * 0.6;
}

/** The first blows of the foot on a stretch of the line (battle.js, band by band as they really
 *  meet; a beast or a rider landing is a charge, not this). Stretches that meet together go off
 *  along the line from the first touch, sparks and dust and both front men rocked back. */
function vfxClash(a, d, x, y) {
  if (_clashY == null) { _clashY = y; _clashT0 = _tick; _bigShake(2); }
  _clashQ.push({ at: Math.max(_tick, _clashT0 + Math.round(Math.abs(y - _clashY) * 0.06)), x, y, a, d });
}
function _clashTick() {
  for (let i = _clashQ.length - 1; i >= 0; i--) {
    const q = _clashQ[i];
    if (q.at > _tick) continue;
    _clashQ.splice(i, 1);
    vfxEmit('spark', q.x, q.y, 5);
    vfxEmit('dust', q.x + _vr(-5, 5), q.y, 3);
    vfxShove(q.a, -1, 0, 4);
    vfxShove(q.d, 1, 0, 4);
    vfxStruck(q.a, 8, (Math.random() * 6) | 0);
    vfxStruck(q.d, 8, (Math.random() * 6) | 0);
  }
}

/** A charge landed on t. Each blow throws a little dust and the rider swings; the first blow of a
 *  squadron's wave (a beast's own) raises a wall of dust, or a beast's ring, and a short shake. */
function vfxLanded(cav, t, still) {
  const beast = !!(cav.traits && cav.traits.beast), key = beast ? cav : (cav._fGroup || cav.side);
  cav._swing = 10;
  vfxEmit('dust', t.x, t.y, beast ? 4 : 2);
  const last = _landed.get(key);
  _landed.set(key, _tick);
  if (last != null && _tick - last < 150) return;   // (the same wave)
  if (beast) _dustRing(cav.x, cav.y, 20, 26);
  else for (let i = 0; i < 16; i++) vfxEmit('dust', t.x + _vr(-28, 28), t.y + _vr(-12, 12), 1, { dx: _vr(-0.3, 0.3) });
  if (!still) _bigShake(beast ? 3 : 2);
}

/** A man killed by a charge is thrown along it: he flies there over 10 sim ticks, lifted a little
 *  (battle-render.js). (dx, dy): a unit direction; k: how hard. */
function vfxFling(u, dx, dy, k) {
  if (_vfxLook.reduced) return;
  u.deathImpulse = dx * k * (1.2 + Math.random() * 0.8);
  u._impY = dy * k * (0.8 + Math.random() * 0.5);
  u._flingT = 10;
}

/** A beast hits the ground: it throws out from under the body, low and wide (the weather's kick: a
 *  thick cloud when dry), and a harder shake, which only one in the last 0.6 s holds back. */
function vfxThud(x, y) {
  for (let i = 0; i < 80; i++) {
    const a = _vr(0, Math.PI * 2), k = _vr(0.1, 1), r = _vr(2, 16), ox = Math.cos(a), oy = Math.sin(a) * 0.45;
    vfxEmit('dust', x + ox * r, y + oy * r, 1, { cloud: true, dx: ox * k, dy: oy * k * 2.4 - (Math.random() < 0.35 ? _vr(0.5, 1.2) : _vr(0, 0.25)) });
  }
  if (!_vfxLook.reduced && _shakeCool <= 60) { _shake = Math.max(_shake, 4); _shakeCool = 90; }
}

// ── Rally: a gold ring pulsing out from the command standard (battle-morale.js) ─
const _rings = [];                   // { x, y, age }, reused
const _RING_LIFE = 36;               // sim ticks

function vfxRing(x, y) {
  let slot = _rings.find(f => f.age >= _RING_LIFE);
  if (!slot) { if (_rings.length >= 4) return; slot = {}; _rings.push(slot); }
  slot.x = x; slot.y = y + _TORSO; slot.age = 0;
}

/** Whole-device-px offset for this frame's world layers, or null when still. */
function vfxShakeOffset(rs) {
  if (_shake <= 0.05) return null;
  _shakeOut.x = Math.round((Math.random() * 2 - 1) * _shake * rs) / rs;
  _shakeOut.y = Math.round((Math.random() * 2 - 1) * _shake * rs) / rs;
  return _shakeOut;
}

// ── Pila: the Roman javelin volley as the lines close (visual only) ──────────
// A short, flat volley from the front ranks of a Roman-style side's heavy
// infantry. No damage — combat is unchanged — the pila fly, then stick in the
// ground (scar layer).
const _pila = [];                    // { x0, y0, x1, y1, t, dur }, reused

function vfxPilaVolley(throwers, targets) {
  if (!throwers.length || !targets.length) return;
  throwers.forEach(u => {
    if (Math.random() > 0.45) return;
    const v = targets[(Math.random() * targets.length) | 0];
    let p = _pila.find(q => q.t >= q.dur);
    if (!p) { if (_pila.length >= 160) return; p = {}; _pila.push(p); }
    p.x0 = u.x; p.y0 = u.y + _TORSO;
    p.x1 = v.x + _vr(-6, 6); p.y1 = v.y + _FEET + _vr(-3, 3);
    p.dur = Math.max(8, Math.round(Math.hypot(p.x1 - p.x0, p.y1 - p.y0) / 9));
    p.t = -Math.round(_vr(0, 6));     // a ragged release, not one instant
  });
}

/** Spent arrows (misses, and shafts that fall from the dead) stuck in the ground, where it is ground. */
function vfxSpentArrow(a) {
  if (a.y + _FEET < _vfxLook.groundTop) return;
  if (a.missile !== 'stone' && window.II && II.scene && typeof II.scene.stampArrow === 'function') {
    II.scene.stampArrow(a.x, a.y + _FEET, a.vx, a.vy, { pilum: !!a.pilum || a.missile === 'javelin', mud: _vfxLook.kick === 'mud' });
  }
  _landingPuff(a.x, a.y);
}
// A puff of what it struck (the weather's kick: dust, a clod, snow; none with reduced motion), by the
// clock and not by the volley, so an army of archers throws up no more than a few of them.
let _puffCool = 0;
function _landingPuff(x, y) {
  if (_puffCool > 0) return;
  _puffCool = 2;
  vfxEmit('dust', x, y, 1, { noMark: true });
}

// ── A man struck, and the arrows that stay in him (draw-only) ─────────────────
/** He shows a blow landing for `ticks` sim steps (the hit pose and recoil, battle-render.js), after `wait`. */
function vfxStruck(u, ticks, wait) {
  u.hitTimer = ticks;
  u._hitWait = wait || 0;
}

/** An arrow that wounded him may stay in him for 10–20 s, or on his body once he falls
 *  (battle-render.js): at most 2 in a man, 5 in a beast. pace: the blow's share of a whole blow, so
 *  that at engine v2's pace, where a man takes many arrows, only some of them stay. */
function vfxStick(u, pace) {
  if (Math.random() > 2 * pace) return;
  const list = u._stuck || (u._stuck = []), now = window._battleFrame || 0;
  const beast = !!(u.traits && u.traits.beast), cav = u.type === 'cav';
  let k = list.find(q => q.until <= now);
  if (!k) {
    if (list.length >= (beast ? 5 : 2)) return;
    list.push(k = {});
  }
  k.ox = beast ? _vr(-14, 14) : cav ? _vr(-6, 8) : _vr(1, 6);   // along the way he faces
  k.oy = beast ? _vr(-6, 8) : _vr(3, 13);                       // down from his anchor
  k.v = (Math.random() * 3) | 0;
  k.until = now + 500 + ((Math.random() * 500) | 0);
}

/**
 * Once per sim tick: integrate the particle pool, age impacts, fly the pila,
 * decay the shake. `lists` (unit arrays) drive each man's hit timers and offsets.
 */
function vfxTick(lists) {
  _tick++;
  if (_puffCool > 0) _puffCool--;
  _clashTick();
  for (let i = 0; i < _VFX_CAP; i++) {
    if (_pLife[i] <= 0) continue;
    if (_pWait[i] > 0) { _pWait[i]--; continue; }
    _pX[i] += _pVX[i]; _pY[i] += _pVY[i];
    if (_pKind[i] === _K_CLOUD) { _pVX[i] *= 0.92; _pVY[i] *= 0.92; }
    else if (_pKind[i] === _K_DUST || _pKind[i] === _K_SNOW) { _pVX[i] *= 0.96; _pVY[i] *= 0.97; }
    else _pVY[i] += _pKind[i] === _K_MUD || _pKind[i] === _K_SPLASH ? 0.17 : _pKind[i] === _K_BLOOD ? 0.14 : 0.08;
    _pLife[i]--;
    // a clod lands: a splat of mud on the ground (the scar layer)
    if (_pLife[i] <= 0 && _pKind[i] === _K_MUD && !_pNoMark[i] && window.II && II.scene && II.scene.stampSpot) {
      II.scene.stampSpot(_pX[i], _pY[i], _pCol[i], _pSize[i]);
    }
    // a droplet reaches the ground: a fleck of blood where it falls
    if (_pKind[i] === _K_BLOOD && _pY[i] >= _pRow[i]) {
      _pLife[i] = 0;
      if (window.II && II.scene && II.scene.stampSpot) II.scene.stampSpot(_pX[i], _pY[i], _pCol[i], _pSize[i]);
    }
  }
  for (let i = 0; i < _impacts.length; i++) _impacts[i].age++;
  for (let i = 0; i < _rings.length; i++) _rings[i].age++;
  for (let i = 0; i < _pila.length; i++) {
    const p = _pila[i];
    if (p.t >= p.dur) continue;
    p.t++;
    if (p.t === p.dur && window.II && II.scene && typeof II.scene.stampArrow === 'function') {
      II.scene.stampArrow(p.x1, p.y1, p.x1 - p.x0, p.y1 - p.y0, { pilum: true });
      _landingPuff(p.x1, p.y1 - _FEET);
    }
  }
  if (_shake > 0) _shake = Math.max(0, _shake - 0.2);
  if (_shakeCool > 0) _shakeCool--;
  if (lists) for (let l = 0; l < lists.length; l++) {
    for (let i = 0; i < lists[l].length; i++) {
      const u = lists[l][i];
      if (u._melee > 0) u._melee--;
      if (u._swing > 0) u._swing--;
      if (u._flingT > 0) u._flingT--;
      if (u._hitWait > 0) u._hitWait--;
      else if (u.hitTimer > 0) u.hitTimer--;
      if (u._ox || u._oy) {
        u._ox *= 0.86; u._oy *= 0.86;
        if (Math.abs(u._ox) + Math.abs(u._oy) < 0.25) u._ox = u._oy = 0;
      }
    }
  }
}

/**
 * Once per sim tick, once the men have moved: galloping horse, marching blocks and routing men kick
 * up dust and leave their tracks, measured from how far each moved this step (u.px / u.py is the
 * pre-step snapshot). None with reduced motion.
 */
function vfxAmbient(lists, fighting) {
  if (lists && !_vfxLook.reduced) _ambientDust(lists, fighting);
}

// The field's open water, as cells (only where the rain lies: II.scene.groundPuddles, once baked).
const _PUDDLE_CELL = 8;
let _puddleCells = null;
function _inPuddle(x, y) {
  if (_vfxLook.kick !== 'mud') return false;
  if (!_puddleCells) {
    const P = window.II && II.scene && II.scene.groundPuddles && II.scene.groundPuddles();
    if (!P) return false;
    _puddleCells = new Set();
    const C = _PUDDLE_CELL;
    P.forEach(q => {
      for (let cy = Math.floor((q.y - q.ry) / C); cy <= Math.floor((q.y + q.ry) / C); cy++) {
        for (let cx = Math.floor((q.x - q.rx) / C); cx <= Math.floor((q.x + q.rx) / C); cx++) {
          const a = ((cx + 0.5) * C - q.x) / q.rx, b = ((cy + 0.5) * C - q.y) / q.ry;
          if (a * a + b * b < 1) _puddleCells.add((cy << 13) | cx);
        }
      }
    });
  }
  return _puddleCells.has((Math.floor(y / _PUDDLE_CELL) << 13) | Math.floor(x / _PUDDLE_CELL));
}

let _dustTurn = 0;
function _ambientDust(lists, fighting) {
  _dustTurn = (_dustTurn + 1) % 4;
  let budget = 14, tracks = 40;
  const T = _vfxLook.track && window.II && II.scene && II.scene.stampTracks ? _vfxLook.track : null;
  const water = _vfxLook.water;
  for (let l = 0; l < lists.length && budget > 0; l++) {
    const list = lists[l];
    for (let i = _dustTurn; i < list.length && budget > 0; i += 4) {
      const u = list[i];
      if (!u.alive || u.px == null) continue;
      const sp = Math.hypot(u.x - u.px, u.y - u.py), fy = u.y + _FEET, cav = u.type === 'cav';
      const inRiver = !!water && water(u.x, fy) > 0;
      // whoever moves treads the ground he crossed since last seen (4 ticks); a river takes no track
      if (T && tracks > 0 && sp > 0.5 && !inRiver) {
        II.scene.stampTracks(u.x, fy, u.x - u.px, u.y - u.py, 4, T, cav);
        tracks--;
      }
      // a beast's great feet, every few strides
      if (u.traits && u.traits.beast && sp > 0.3 && !inRiver && _tick >= (u._stepAt || 0) && II.scene.stampPrint) {
        u._stepAt = _tick + 18;
        II.scene.stampPrint(u.x + _vr(-12, 12), fy + _vr(-3, 3), T && T.cover, _vfxLook.snow);
      }
      // through the river or a puddle: water thrown up, the faster the more
      if (sp > 0.5 && (inRiver || _inPuddle(u.x, fy)) && Math.random() < (cav ? 0.55 : u.routed ? 0.3 : 0.1)) _splash(u.x, fy, cav ? 2 : 1);
      const charging = fighting && u.type === 'cav' && u.cavState === 'approach' && u.chargeReady;   // a thicker plume
      const p = (u.routed ? (sp > 1 ? 0.12 : 0)
        : u.type === 'cav' ? (sp > 1.5 ? (charging ? 0.75 : 0.3) : 0)
        : (sp > 1 ? 0.03 : 0)) * _vfxLook.rate;
      if (p && Math.random() < Math.min(0.9, p)) {
        vfxEmit('dust', u.x - (u.x - u.px) * 3, u.y, charging ? 2 : 1, { dx: -(u.x - u.px) * 0.1 });
        budget--;
      }
    }
  }
}

// One particle, in whole pixels on the device grid.
function _drawParticle(ctx, i, back, rs) {
  const kind = _pKind[i], t = _pLife[i] / _pMax[i];
  let size = _pSize[i];
  if (kind === _K_DUST) {
    size = t > 0.6 ? 2 : 3;
    ctx.globalAlpha = 0.42 * t;
  } else if (kind === _K_CLOUD) {
    size += t > 0.5 ? 0 : 1;
    ctx.globalAlpha = Math.min(0.85, 1.3 * t);
  } else if (kind === _K_SNOW) {
    size = t > 0.5 ? 2 : 3;
    ctx.globalAlpha = Math.min(1, 1.3 * t);
  } else if (kind === _K_BLOOD) {
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = Math.min(1, t * 1.6);
  }
  const x = Math.round((_pX[i] - _pVX[i] * back) * rs) / rs;
  const y = Math.round((_pY[i] - _pVY[i] * back) * rs) / rs;
  ctx.fillStyle = _pCol[i];
  ctx.fillRect(x - (size >> 1), y - (size >> 1), size, size);
}

// What the ground throws up, by depth (battle-effects-polish.md): each frame the kicks go into bands
// by the row they rose from and are drawn in the men's Y order (battle-render.js), as the weather's
// are, so dust hides whoever stands behind it and goes behind whoever stands before it.
const _KICK_BANDS = 16, _kickBands = Array.from({ length: _KICK_BANDS }, () => []);
let _kickNext = 0, _kickTop = 0, _kickH = 1;
function vfxKicks(top, bottom) {
  _kickTop = top; _kickH = Math.max(1, (bottom - top) / _KICK_BANDS); _kickNext = 0;
  for (let b = 0; b < _KICK_BANDS; b++) _kickBands[b].length = 0;
  for (let i = 0; i < _VFX_CAP; i++) {
    if (_pLife[i] <= 0 || _pWait[i] > 0 || !_isKick(_pKind[i])) continue;
    _kickBands[Math.max(0, Math.min(_KICK_BANDS - 1, Math.floor((_pRow[i] - top) / _kickH)))].push(i);
  }
}
/** In the units' Y pass: draw the bands lying behind a man whose feet stand at row y. */
function vfxKicksUpTo(ctx, y, renderAlpha, rs) {
  const back = 1 - renderAlpha;
  while (_kickNext < _KICK_BANDS && _kickTop + (_kickNext + 1) * _kickH <= y) {
    const list = _kickBands[_kickNext++];
    for (let j = 0; j < list.length; j++) _drawParticle(ctx, list[j], back, rs);
  }
  ctx.globalAlpha = 1;
}

/** Draw one layer of the effects. 'ground', under the men: the Rally's rings. 'air', over them:
 *  sparks, blood, bursts and the charge's flash. */
function vfxDraw(ctx, renderAlpha, rs, layer) {
  const back = 1 - renderAlpha, ground = layer === 'ground';
  if (!ground) for (let i = 0; i < _VFX_CAP; i++) {
    if (_pLife[i] > 0 && _pWait[i] === 0 && !_isKick(_pKind[i])) _drawParticle(ctx, i, back, rs);
  }
  if (!ground) ctx.fillStyle = '#fff6d0';
  if (!ground) for (let i = 0; i < _impacts.length; i++) {
    const f = _impacts[i];
    if (f.age >= 6) continue;
    ctx.globalAlpha = 1 - f.age / 6;
    const r = 2 + f.age * 2;
    const x = Math.round(f.x * rs) / rs, y = Math.round(f.y * rs) / rs;
    if (f.age === 0) ctx.fillRect(x - 1, y - 1, 3, 3);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      ctx.fillRect(Math.round((x + Math.cos(a) * r) * rs) / rs, Math.round((y + Math.sin(a) * r * 0.6) * rs) / rs, 1, 1);
    }
  }
  // Rally rings: two rings of gold pixels widening on the ground, the second a beat
  // behind, fading as they go.
  if (ground) ctx.fillStyle = '#f0c840';
  if (ground) for (let i = 0; i < _rings.length; i++) {
    const f = _rings[i];
    for (let w = 0; w < 2; w++) {
      const age = f.age + renderAlpha - w * 8;
      if (age < 0 || age >= _RING_LIFE) continue;
      ctx.globalAlpha = 1 - age / _RING_LIFE;
      const r = 6 + age * 2.2;
      for (let k = 0; k < 28; k++) {
        const a = k * Math.PI / 14;
        ctx.fillRect(Math.round((f.x + Math.cos(a) * r) * rs) / rs, Math.round((f.y + Math.sin(a) * r * 0.55) * rs) / rs, 2, 2);
      }
    }
  }
  ctx.globalAlpha = 1;
}

/** Draw the pila in flight: a flat arc, iron shank forward. */
function vfxDrawPila(ctx, renderAlpha, rs, line) {
  for (let i = 0; i < _pila.length; i++) {
    const p = _pila[i];
    if (p.t < 0 || p.t >= p.dur) continue;
    const f = Math.min(1, (p.t + renderAlpha) / p.dur);
    const dist = Math.hypot(p.x1 - p.x0, p.y1 - p.y0) || 1;
    const H = Math.min(16, dist * 0.12);
    const x = p.x0 + (p.x1 - p.x0) * f;
    const y = p.y0 + (p.y1 - p.y0) * f - H * 4 * f * (1 - f);
    const dhdx = H * 4 * (1 - 2 * f) / dist;
    let dx = (p.x1 - p.x0) / dist, dy = (p.y1 - p.y0) / dist - dhdx;
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl; dy /= dl;
    line(ctx, x, y, -dx, -dy, 3, '#c4c4bc', rs);
    line(ctx, x - dx * 3, y - dy * 3, -dx, -dy, 8, '#7a5a32', rs);
  }
}

/** Reset per battle (fresh pool) and set the battle's look. */
function vfxReset(look) {
  _pLife.fill(0);
  _pNext = 0;
  _impacts.length = 0;
  _rings.length = 0;
  _pila.length = 0;
  _shake = _shakeCool = 0;
  _tick = _puffCool = 0;
  _puddleCells = null;
  _clashQ.length = 0;
  _clashY = null;
  _landed.clear();
  Object.assign(_vfxLook, { dust: '#c2ad7e', snow: false, reduced: false, kick: 'dust', rate: 1, track: null, groundTop: 0, water: null }, look || {});
}

// ── Arrow projectile helpers ─────────────────────────────────────────────────
/** Volley targets: bias toward the rank closest to the enemy (same x-axis as melee). */
// The pool front rank first, for a volley: sorted once a volley, not once an archer (bug list P6: 60 archers on 400 men
// cost 9 ms a side, 200 on 600 48 ms, at every volley). Nothing in the pool moves or falls within one volley.
function _sortForVolley(pool, shooterSide) {
  return pool.slice().sort(function (a, b) {
    return shooterSide === 'a' ? a.x - b.x : b.x - a.x;
  });
}
function _pickFrontRankTargetForVolley(pool, shooterSide, presorted) {
  if (!pool.length) return null;
  const sorted = presorted || _sortForVolley(pool, shooterSide);
  const n = sorted.length;
  const t = Math.pow(_battleRng(), BATTLE_FRONT_RANK_BIAS_EXP);
  return sorted[Math.min(n - 1, Math.floor(t * n))];
}

function launchArrow(fromUnit, toUnit) {
  const dx = toUnit.x - fromUnit.x;
  const dy = toUnit.y - fromUnit.y;
  const dist = Math.hypot(dx, dy) || 1;
  // x0 / y0 / dist are draw-only (the arc and its shadow); the sim never reads them.
  const speed = 11;
  let arrDmgMult = 1;
  if (fromUnit.side === 'a' && attackerRegion.owner === II.utils.playerKey()) arrDmgMult = _battleTreasurySnap.attackMult;
  if (fromUnit.side === 'd' && defenderRegion.owner === II.utils.playerKey()) arrDmgMult = _battleTreasurySnap.attackMult;
  // A people's heavy bolt (the Belly-Bows) strikes harder and carries its trait to the hit — battle-traits.js.
  const bolt = II.battleTraits.bolt(fromUnit);
  if (bolt) arrDmgMult *= bolt.mult;
  // draw-only: a slinger's stone, a javelinman's javelin — by his look, else by the kit he is drawn in (the side's, or
  // a hired band's: visualSpriteKey), whose archers may be javelinmen (UNIT_DRAW_KITS.*.arcMissile)
  const look = fromUnit.look && UNIT_LOOKS[fromUnit.look];
  const artFid = fromUnit.visualSpriteKey || (fromUnit.side === 'a' ? attackerRegion : defenderRegion).owner || 'neutral';
  const kit = typeof resolveBattleSpriteId === 'function' && UNIT_DRAW_KITS[resolveBattleSpriteId(artFid)];
  const a = {
    missile: (look && look.missile) || (fromUnit.type === 'arc' && !(look && look.parts) && kit && kit.arcMissile) || null,
    x: fromUnit.x, y: fromUnit.y,
    vx: (dx / dist) * speed,
    vy: (dy / dist) * speed,
    target: toUnit,
    side: fromUnit.side,
    x0: fromUnit.x, y0: fromUnit.y, dist,
    dmg: Math.max(2, (fromUnit.attack || 14) * 0.38 * arrDmgMult),
    ttl: Math.ceil(dist / speed) + 6,
    bolt,
  };
  arrows.push(a);
  return a;
}

// side: 'a' | 'd' — that side's archers only; both when absent. extra: a volley out of turn (an
// omen's, the Volley stratagem) — every archer looses, a heavy bolt's crew too, its own clock left
// as it was. Returns the arrows loosed. While engine v2's Concentrate fire runs, a side's archers
// shoot at one cohort (II.battleSim.archerPool).
function fireVolley(logIt, side, extra) {
  const out = [];
  const standing = u => u.alive && !u.routed;   // (a man who has fled neither looses nor is aimed at)
  const loose = (archers, foes, s) => {
    let pool = foes.filter(standing);
    if (window.II && II.battleSim && II.battleSim.archerPool) pool = II.battleSim.archerPool(s, pool);
    if (!pool.length) return;
    let sorted = null;   // (once, when the first archer needs it: P6)
    archers.filter(standing).forEach(arc => {
      if (!extra && !II.battleTraits.looses(arc)) return;   // a heavy bolt's crew still spanning
      // (A heavy bolt's crew looses at the armoured or a beast near it — battle-traits.js aim.)
      out.push(launchArrow(arc, II.battleTraits.aim(arc, pool) || _pickFrontRankTargetForVolley(pool, s, sorted || (sorted = _sortForVolley(pool, s)))));
      if (window._battleStats) window._battleStats.arrowsFired++;
    });
  };
  if (side !== 'd') loose(attackerArchers, [...defenderInfantry, ...defenderCavalry], 'a');
  if (side !== 'a') loose(defenderArchers, [...attackerInfantry, ...attackerCavalry], 'd');
  if (out.length && logIt) pushLog('Archers loose — arrows fill the sky.', '#88ddff');
  return out;
}

// ── Public II.* surface (additive) ─────────────────────────────────────────
II.battle = Object.assign(II.battle || {}, {
  pushLog: pushLog,
  pushCallout: pushCallout,
  pushParticles: pushParticles,
  launchArrow: launchArrow,
  fireVolley: fireVolley,
  vfx: {
    reset: vfxReset,
    emit: vfxEmit,
    impact: vfxImpact,
    ring: vfxRing,
    pilaVolley: vfxPilaVolley,
    spentArrow: vfxSpentArrow,
    struck: vfxStruck,
    stick: vfxStick,
    shove: vfxShove,
    clash: vfxClash,
    landed: vfxLanded,
    fling: vfxFling,
    thud: vfxThud,
    tick: vfxTick,
    ambient: vfxAmbient,
    draw: vfxDraw,
    kicks: vfxKicks,
    kicksUpTo: vfxKicksUpTo,
    drawPila: vfxDrawPila,
    // (the pool read, for the 3D field to stand each particle in the world — battle-rts-3d-fx.js: its arrays, live where
    // life > 0 and wait is 0; a kick's row is the ground it rose from, a spark's the man's feet; the flashes, the Rally's
    // rings, the shake now)
    pool: () => ({ cap: _VFX_CAP, x: _pX, y: _pY, vx: _pVX, vy: _pVY, life: _pLife, max: _pMax, size: _pSize, kind: _pKind, col: _pCol, row: _pRow, wait: _pWait,
      K: { burst: _K_BURST, spark: _K_SPARK, blood: _K_BLOOD, dust: _K_DUST, mud: _K_MUD, snow: _K_SNOW, splash: _K_SPLASH, cloud: _K_CLOUD } }),
    impacts: () => _impacts,
    rings: () => _rings,
    look: () => _vfxLook,
    // (a battle's water, set after the look: where the ground throws up spray, not dust — Battle V3's river, battle-rts-view.js)
    setWater: fn => { _vfxLook.water = fn || null; },
    ringLife: _RING_LIFE,
    shake: () => _shake,
    shakeOffset: vfxShakeOffset,
  },
});
