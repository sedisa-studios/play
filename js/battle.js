// ── 11. BATTLE SYSTEM ─────────────────────────────────────────────────────────
// startBattle() sets up and runs an animated real-time battle on the battle canvas.
// Player battles await showOmenWheel() before SFX and simulation (see omens.js).
// It uses a requestAnimationFrame loop (loop → sim → draw).
//
// Key concepts:
//   battleVersion  — incremented on each new battle; old loops check their captured
//                    version and exit if it no longer matches (prevents stacking loops)
//   battlePhase    — 'advancing' (units march toward each other), 'fighting', or 'over'
//   morale         — each army's morale (battle-morale.js): the share of its
//                    strength lost, bonuses, drains, shocks; a wavering side
//                    sheds whole cohorts, and a side breaks at 0
//   combatInterval — how many frames between each damage exchange (controls perceived speed)
//
// Unit object fields:
//   x, y           — current canvas position
//   targetX, targetY — position units march toward before combat starts
//   hp, maxhp      — current and maximum hit points
//   hitTimer       — frames remaining of a hit: the hit pose and recoil (battle-render.js)
//   deathTimer     — frames remaining for the fade-out death animation
//   alive          — false when hp reaches 0
//   side           — 'a' (attacker/Rome) or 'd' (defender)
//   type           — 'inf' (infantry) or 'cav' (cavalry)

// ── Battle pacing ───────────────────────────────────────────────────────────
// How many simulation steps the battle advances per real-time second. The loop
// used to run one sim step per RENDERED frame, so battle speed silently tracked
// frame rate — slow rendering meant a slow battle, and a fast machine, a light
// battle or a 120/144 Hz display ran it fast. This constant decouples the two.
//
// **This is the dial for overall battle speed** — lower is slower. Outcomes are
// unaffected (the step sequence is unchanged and still seed-determined); only the
// real-time cadence changes. So does `battleCommand.speed` (1x/2x/4x): more of the same
// steps a frame (the loop, below).
const BATTLE_SIM_HZ = 50;
const BATTLE_SIM_STEP_MS = 1000 / BATTLE_SIM_HZ;
const BATTLE_SIM_MAX_CATCHUP = 5;    // max sim steps per frame (anti death-spiral)
const BATTLE_SPEED_BUDGET_MS = 8;    // ms a frame the speed button's extra steps may take
const BATTLE_MAX_FRAME_MS = 250;     // longer gap ⇒ tab-switch/hitch, don't fast-forward
if (typeof window !== 'undefined') window.BATTLE_SIM_HZ = BATTLE_SIM_HZ;
// What the battle's frames cost, the sim's steps and the drawing apart (ms, summed until read):
// II.battle.frameCost(), shown by perf-hud.js (docs/features/battle-v3.md §10).
const _battleFrameCost = { sim: 0, draw: 0, frames: 0 };

// ── Seeded RNG (for the Battle Sandbox + future regression tests) ───────────
// Default behaviour is unchanged: when no seed is active, _battleRng() returns
// Math.random(). The sandbox calls window._seedBattleRng(n) before startBattle
// to lock the run; clears it with _seedBattleRng(null).
let _battleRngState = null;
function _battleRng() {
  if (_battleRngState == null) return Math.random();
  // Mulberry32 — small, fast, no dep.
  _battleRngState |= 0;
  _battleRngState = (_battleRngState + 0x6D2B79F5) | 0;
  let t = Math.imul(_battleRngState ^ (_battleRngState >>> 15), 1 | _battleRngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
window._seedBattleRng = function(seed) {
  _battleRngState = (seed == null || seed === '') ? null : (Number(seed) | 0);
};
window._battleRng = _battleRng;

// A siege context supplied on battleContext.siege, normalised into the full shape the storm
// reads (siege-battle.js). A real context (from getSiegeContext) already
// has every field; a hand-authored sandbox one may give only baseFort/effectiveFort/
// breachProgress, so derive the rest. defRegion supplies a fort fallback.
function _normalizeBattleSiegeCtx(s, defRegion) {
  if (!s) return null;
  const baseFort = Math.max(0, Number(s.baseFort != null ? s.baseFort : ((defRegion && defRegion.fort) || 0)));
  const effectiveFort = Math.max(0, Number(s.effectiveFort != null ? s.effectiveFort : baseFort));
  const wallFireFort = Math.max(0, Number(s.wallFireFort != null ? s.wallFireFort : effectiveFort));
  const breachProgress = Math.max(0, Number(s.breachProgress || 0));
  return {
    cityId: s.cityId || (defRegion && defRegion.id) || null,
    active: s.active != null ? !!s.active : true,
    turns: Math.max(0, Number(s.turns || 0)),
    baseFort,
    fortReduction: Math.max(0, baseFort - effectiveFort),
    effectiveFort,
    wallFireFort,
    wallDamage: s.wallDamage,
    breachProgress,
    breached: !!s.breached || breachProgress >= 100,
    defenderMoralePenalty: Math.max(0, Number(s.defenderMoralePenalty || 0)),
  };
}

// battle-graphics-v2 Phase 0 (B2/N2). A battle keeps its LOGICAL size for the whole
// fight — sim coordinates are logical px — while the canvas element is fitted to
// the stage (letterboxed, aspect kept) and its backing store is sized in device
// pixels. Returns the device-px-per-logical-px scale for ctx.setTransform.
// `integerScale` keeps pixel-art renderers on a whole-number grid (no seams).
// Phase 7: the stage is the whole battle area — the HUD floats over the canvas.
const BATTLE_MAX_DPR = 2;
function fitBattleCanvas(canvas, logicalW, logicalH, opts) {
  const area = document.getElementById('battlearea');
  const availW = Math.max(1, (area && area.clientWidth) || logicalW);
  const availH = Math.max(1, (area && area.clientHeight) || logicalH);
  const dprFill = Math.min(window.devicePixelRatio || 1, BATTLE_MAX_DPR);
  if (!(opts && opts.integerScale)) {
    // A land battle fills the stage. Its field was sized to the stage when it began, so
    // the two axes' scales agree; after a resize mid-battle (windowed ↔ fullscreen) they
    // part a little and the field stretches to the new stage instead of letterboxing —
    // drawStage / drawFrame map x and y separately (canvas size ÷ logical size).
    // The backing holds the pixels the screen shows (a phone shrinks the 1,800-px layout to
    // fit it), but never less than one device px per art px, so a zoomed-out battle keeps
    // every pixel of its men, and never more than the device's own density.
    const fit = Math.min(availW / logicalW, availH / logicalH);
    const dpr = Math.min(dprFill, Math.max(II.utils.screenDpr(), 1 / fit));
    canvas.style.left = '0px';
    canvas.style.width = availW + 'px';
    canvas.style.height = availH + 'px';
    canvas.width = Math.round(availW * dpr);
    canvas.height = Math.round(availH * dpr);
    return fit * dpr;
  }
  const fit = Math.min(availW / logicalW, availH / logicalH);
  const cssW = Math.round(logicalW * fit);
  const cssH = Math.round(logicalH * fit);
  canvas.style.left = Math.round((availW - cssW) / 2) + 'px';
  canvas.style.width = cssW + 'px';
  canvas.style.height = cssH + 'px';
  const dpr = Math.min(window.devicePixelRatio || 1, BATTLE_MAX_DPR);
  let scale = fit * dpr;
  if (opts && opts.integerScale) scale = Math.max(1, Math.floor(scale + 0.01));
  canvas.width = Math.round(logicalW * scale);
  canvas.height = Math.round(logicalH * scale);
  return scale;
}
// The weather thins (weather-fx.js) on a stage past 4.5 Mpx at the device's own density, a
// phone's or a big desk screen's: judged as before the land battle's backing came down to the
// screen's pixels, so a phone's weather stays as thin as it was.
function battleWeatherThin(logicalW, logicalH) {
  const area = document.getElementById('battlearea'), d = Math.min(window.devicePixelRatio || 1, BATTLE_MAX_DPR);
  const w = Math.max(1, (area && area.clientWidth) || logicalW), h = Math.max(1, (area && area.clientHeight) || logicalH);
  return Math.round(w * d) * Math.round(h * d) > 4500000;
}

// One live battle at a time registers a refit callback; viewport changes
// (window resize, phone rotation) are debounced into it.
let _battleCanvasRefit = null;
let _battleRefitTimer = 0;
function setBattleCanvasRefit(fn) { _battleCanvasRefit = fn || null; }
function _onBattleViewportChange() {
  if (!_battleCanvasRefit) return;
  clearTimeout(_battleRefitTimer);
  _battleRefitTimer = setTimeout(() => { if (_battleCanvasRefit) _battleCanvasRefit(); }, 120);
}
window.addEventListener('resize', _onBattleViewportChange);
window.addEventListener('orientationchange', _onBattleViewportChange);

async function startBattle(attackerRegion, defenderRegion, opts) {
  // A retreat before the charge (not a defence's: that gives the town up): nothing was fought, so no experience, no
  // battle for the general or the tiers, none in the counts or the war's record; the retreat's toll is still paid
  // (the user, 2026-12-14: bug list B27). Declared first: a storm's end reads it in _settleResult, before the field's
  // own setup further down is ever reached.
  let _unfought = false;
  // The battle's context: callers say what KIND of battle this is ('field' | 'land_siege').
  // armyAttack passes a land_siege context with the siege's picture and its storm (walls are
  // stormed in the storm's own battle, siege-battle.js); the battle sandbox can force one via
  // window._sandboxBattleContext.
  opts = opts || {};
  const battleContext = opts.battleContext
    || (typeof window !== 'undefined' && window._sandboxBattleContext)
    || { type: 'field' };
  window._battleContext = battleContext;
  // The campaign's battle mode (battle-mode.js): Advanced turns Battle V3 on for this battle. (The battle sandbox has no
  // battle-mode.js: its Lab sets the engine.)
  if (II.battleMode) II.battleMode.apply();
  // Naval invasion (L6): a coastal assault landed from the sea. Flags the
  // battle-scene sea/ship overlay on the attacker (left) side. Combat uses the
  // 'shore' terrain (battleContext.terrain) whose modifiers carry the disguised
  // landing penalty — see TERRAIN_TABLE.shore. Against walls it opens as a landing, then storms.
  window._battleNavalInvasion = !!battleContext.navalInvasion;
  // Mission peace-streak: any battle (win or loss) resets the clock.
  if (G && G.missions && G.missions.counters) G.missions.counters.lastBattleTurn = G.turn || 0;
  // The battle on the campaign map (war-record.js): the attacker's place read now, before
  // a win moves its army in; recorded once the result is in (a retreat counts as held).
  const _pendingArmy = window._pendingArmyBattleId && G && G.armies && G.armies[window._pendingArmyBattleId];
  const _battleFrom = _pendingArmy ? _pendingArmy.locationId : attackerRegion.id;
  const _recordBattle = won => {
    if (typeof actions !== 'undefined' && actions.recordBattle) {
      actions.recordBattle({ at: defenderRegion.id, from: _battleFrom, att: attackerRegion.owner, def: defenderRegion.owner, win: won ? 'att' : 'def',
        facts: _battleFacts(won, 'a') });
    }
  };
  /** The battle's facts for the reactions (events-reactions.js), from the sides' figures as they end: `you` the
   *  seat you fought from ('a' or 'd'). */
  const _battleFacts = (won, you) => {
    const A = [attackerInfantry, attackerCavalry, attackerArchers], D = [defenderInfantry, defenderCavalry, defenderArchers];
    const n = L => L.reduce((s, l) => s + (l ? l.length : 0), 0);
    const left = (L, w) => L.reduce((s, l) => s + (l ? l.filter(u => _leftOf(u, w)).length : 0), 0);
    const mine = you === 'a' ? A : D, theirs = you === 'a' ? D : A, wonMine = you === 'a' ? won : !won;
    const m0 = n(mine), t0 = n(theirs), seat = defenderRegion && R(defenderRegion.id);
    const gen = you === 'a' ? battleGen : _defBattleGen;
    return { gen: gen ? gen.id : null, share: m0 ? 1 - left(mine, wonMine) / m0 : 0, odds: m0 ? t0 / m0 : 1,
      storm: you === 'a' && !!battleContext.storm, capital: you === 'a' && won && !!seat && factionCapitalRegion(seat.owner) === seat, now: true };
  };
  // Per-battle counters consumed by the Battle Sandbox result card.
  // Campaign code ignores window._battleStats; safe to reset every battle.
  window._battleStats = {
    cavChargesAttempted: 0,
    cavChargesLanded:    0,
    arrowsFired:         0,
    arrowsHit:           0,
    startedAt:           Date.now(),
    framesElapsed:       0,
    // Melee exchanges each side fought, by the class of its fighter, and the sim tick
    // (counted from the charge) its heavy infantry first fought — the sandbox's A/B
    // batch reads these to see whether the heavy line takes part.
    melee:          { a: { heavy: 0, light: 0, cav: 0, arc: 0 }, d: { heavy: 0, light: 0, cav: 0, arc: 0 } },
    firstHeavyTick: { a: null, d: null },
    // How the fight ended ('wiped out' / 'morale collapse') and each side's army
    // morale at that moment — the sandbox's realtime batches report them.
    endReason: null,
    endMorale: null,
    // II.battleMorale.summary() at the end: model, weighted strength lost, seconds fought.
    morale: null,
  };

  /** An owner key is its faction's identity: stats, bonuses, tiers, colours and art all
   *  read it directly (the player's key is the chosen faction; docs/features/faction-identity.md). */
  function _statsFid(owner) {
    return owner;
  }
  function _visualFid(owner) {
    return owner || 'neutral';
  }
  function _sideDisplayName(owner) {
    if (!owner || owner === 'neutral') return 'Defenders';
    return (FACTION_DATA[owner] || fac(owner)).name;
  }
  const _atkStatsFid  = _statsFid(attackerRegion.owner);
  const _defStatsFid  = _statsFid(defenderRegion.owner);
  // A defence on the field seats you as the attacker (live-defence.js; a storm's sides stay true). What goes by who
  // really attacks and who holds — the peoples' terms, the ground's — goes by that, not by the seat.
  const _seatsSwapped = !!(battleContext.defence && !battleContext.defence.storm);
  // (A landing held so: the sea and the ships behind the real attackers, across from you.)
  window._battleLandingSide = _seatsSwapped && battleContext.navalInvasion ? 'd' : 'a';
  const _atkVisualFid = _visualFid(attackerRegion.owner);
  const _defVisualFid = _visualFid(defenderRegion.owner);
  /** Faction identity each side's figures are drawn as (FACTION_PAL key; kit resolved from it). */
  const _atkArtFid = attackerRegion.owner || 'neutral';
  const _defArtFid = defenderRegion.owner || 'neutral';

  // _battleTreasurySnap: hoisted to window in the 2026-05 cleanup so battle-vfx.js
  // and friends can read it via window._battleTreasurySnap. Bare-name references
  // inside this file continue to work via the implicit global lookup.
  window._battleTreasurySnap = typeof treasuryStrain === 'function'
    ? treasuryStrain((typeof G !== 'undefined' && G) ? G.gold : 0)
    : { moraleMult: 1, attackMult: 1, tier: 0, label: 'Solvent', unrestPerTurn: 0, canRecruit: true, disbandChance: 0 };
  const _battleTreasurySnap = window._battleTreasurySnap;

  window._brcShown = false; // reset DOM result card flag for this new battle
  window._accumulateBattleTierUnlocks = true;
  window._battleTierUnlockBuffer = [];
  const _tierWrap = document.getElementById('brc-tier-wrap');
  if (_tierWrap) _tierWrap.hidden = true;
  // Bump version so any previous battle loop dies on next frame
  battleVersion++;
  const thisBattleId = battleVersion;

  let omenMods = {};
  let omenStarting = {};
  let omenOneShot = {};
  let _rtsOmen = null;   // the omen as Battle V3's top shows it
  const _auguryGenForMsg = (function () {
    const aid = window._pendingArmyBattleId;
    const army = aid && G.armies ? G.armies[aid] : null;
    if (army && II.generals.battleCommander) return II.generals.battleCommander(army);
    if (typeof getGeneralAtRegion === 'function') return getGeneralAtRegion(attackerRegion.id);
    return null;
  })();

  // Update game state
  G.phase = 'battle';
  if (II.audio && II.audio.music) II.audio.music.stop();
  if (!battleContext.defence) actions.battleToll();   // (a defence costs the realm nothing, as ever)

  // Show battle canvas, hide map; switch to fullscreen battle mode
  II.battle.passage.into();   // (battle-hud.js battlePassage: over the map, which stays till there is something to see)
  document.getElementById('btn-endturn').disabled     = true;
  document.body.classList.add('battle-fullscreen');
  if (typeof hideArmyBar === 'function') hideArmyBar();
  // Side names; the HUD
  // is opened with them once the terrain and season are known, below.
  const _atkName = _sideDisplayName(attackerRegion.owner);
  const _defName = _sideDisplayName(defenderRegion.owner);

  // ── The stage, before the augury (battle-graphics-v2 Phase 3.5) ─────────────
  // How the field looks is known before the omen: the figure counts, the fort /
  // siege picture, the battle view, the canvas, the terrain and season. None of it
  // depends on the omen (which feeds only omenMods / omenStarting, read by the sim),
  // so it is resolved here and the field is painted once, without armies or the
  // omen's sky, for the wheel to spin over.
  // Figure counts come first: the battle view (zoom, camera height, bands) is
  // chosen from them before the canvas is sized.
  // ALL owner-faction hosts stacked on the tile defend it — not just one. Two
  // armies parked on a capital both fight (and both take losses); the old
  // single-.find let the second host sit out the storm entirely.
  // (A defence fought live: the attacking group only, not every host camped with it — live-defence.js.)
  const _defenderHosts = battleContext.hosts ? battleContext.hosts.map(id => G.armies[id]).filter(Boolean)
    : Object.values(G.armies || {}).filter(a =>
      a && a.faction && a.locationId === defenderRegion.id && (II.support ? II.support.defends(a, defenderRegion) : a.faction === defenderRegion.owner));
  // The right seat's general, read here: a storm leaves before the field's setup below, and its end still names him (_battleFacts).
  const _defBattleGen = _defenderHosts.map(h => (typeof armyGeneral === 'function' ? armyGeneral(h) : null)).find(Boolean)
    || (regionOwnedByPlayer(defenderRegion) && typeof getGeneralAtRegion === 'function'
      ? getGeneralAtRegion(defenderRegion.id) : null);
  const _defRegionStart = {
    heavy: Math.max(0, defenderRegion.troops || 0),
    light: Math.max(0, defenderRegion.lightInf || 0),
    cav: Math.max(0, defenderRegion.cavalry || 0),
    arc: Math.max(0, defenderRegion.archers || 0),
  };
  // A people's specials defend as themselves — its hosts' and its garrison's — not in their
  // class's count (armies-special.js, docs/features/unique-units/plan.md §7a).
  const _defSpecials = II.armies.fieldDefenceSpecials(defenderRegion, _defenderHosts);
  const _defSpecialFigs = cls => _defSpecials.figs.filter(m => m.cls === cls).length;
  // Per-host start snapshots (for splitting losses back) + the aggregate used
  // for spawn counts.
  const _defHostStarts = _defenderHosts.map(h => {
    const sp = _defSpecials.units[h.id];
    return {
      army: h,
      heavy: Math.max(0, (h.troops || 0) - sp.heavy),
      light: Math.max(0, (h.lightInf || 0) - sp.light),
      cav:   Math.max(0, (h.cavalry || 0) - sp.cav),
      arc:   Math.max(0, (h.archers || 0) - sp.arc),
    };
  });
  const _defHostStart = {
    heavy: _defHostStarts.reduce((s, h) => s + h.heavy, 0),
    light: _defHostStarts.reduce((s, h) => s + h.light, 0),
    cav:   _defHostStarts.reduce((s, h) => s + h.cav, 0),
    arc:   _defHostStarts.reduce((s, h) => s + h.arc, 0),
  };
  function _defenderBattleUnits(cls) {
    return (_defRegionStart[cls] || 0) + (_defHostStart[cls] || 0);
  }

  // individual-units PR 4: walk pseudoAttacker._unitFigureList in lockstep with
  // each spawn loop, stamping figures with parentUnitId. The list builder in
  // armies.js orders entries to match battle.js's spawn order (mercs-first per
  // class). Region-attacks (no army) leave _figList null → no attribution.
  const _figList = (attackerRegion && attackerRegion._unitFigureList) || null;
  const _atkFigCursor = { heavy: 0, light: 0, cav: 0, arc: 0 };
  function _nextAtkMeta(cls) {
    if (!_figList) return;
    const list = _figList[cls];
    if (!Array.isArray(list)) return;
    const idx = _atkFigCursor[cls]++;
    return list[idx] || null;
  }
  function _stampAtkParent(fig, meta) {
    if (meta && meta.unitId) fig.parentUnitId = meta.unitId;
  }
  // combined-stack-attack: how many armies are in the assault. Stretches the
  // per-class figure ceiling for BOTH sides so a big stack fields a visibly bigger
  // force, without clipping one side's numbers relative to the other's.
  const _assaultArmies = (attackerRegion && attackerRegion._assaultArmyCount) || 1;
  function _attackerFigureCount(unitCount, cls) {
    if (_figList && Array.isArray(_figList[cls])) return _figList[cls].length;
    return _scaledBattleFigures(unitCount, cls, _assaultArmies);
  }

  const numAtkHeavy = _attackerFigureCount(attackerRegion.troops || 0, 'heavy');
  const totalAtkLightFig = _attackerFigureCount(attackerRegion.lightInf || 0, 'light');
  const totalAtkInfFig = numAtkHeavy + totalAtkLightFig;
  // (each class held to the cap the attacker's is, its specials and hired bands in it)
  const _defFigs = II.battleSpawn.defenceFigures(_defenderBattleUnits, _defSpecials.figs, Math.max(_assaultArmies, _defenderHosts.length));
  _defSpecials.figs = _defFigs.figs;
  const numDefHeavy = _defFigs.plain.heavy;
  const numDefLight = _defFigs.plain.light;
  const numDefCav   = _defFigs.plain.cav;
  const numDefArc   = _defFigs.plain.arc;
  const totalAtkCavFig = _attackerFigureCount(attackerRegion.cavalry || 0, 'cav');
  const totalAtkArcFig = _attackerFigureCount(attackerRegion.archers || 0, 'arc');
  // (A people's horse that leads the line — the elephants — stands in no wing: the wings, and the
  // field's height they take from the foot, are sized without it — battle-formation.js `front`.)
  const _leadFigs = metas => metas.filter(m => m && m.special && (II.armies.specialById(m.special) || {}).deploy === 'front').length;
  const _forceTotals = {
    a: { inf: totalAtkInfFig, heavy: numAtkHeavy, arc: totalAtkArcFig, cav: totalAtkCavFig - (_figList ? _leadFigs(_figList.cav || []) : 0) },
    d: { inf: numDefHeavy + numDefLight + _defSpecialFigs('heavy') + _defSpecialFigs('light'),
         heavy: numDefHeavy + _defSpecialFigs('heavy'), arc: numDefArc + _defSpecialFigs('arc'), cav: numDefCav + _defSpecialFigs('cav') - _leadFigs(_defSpecials.figs) },
  };
  // The siege's picture (a storm's: its walls, the arrows its works left them, the breach), resolved
  // once; partial sandbox contexts are filled to the full shape the storm reads.
  const _defFortLv  = defenderRegion.fort || 0;
  const _siegeCtx = (battleContext.type === 'land_siege' && battleContext.siege)
    ? _normalizeBattleSiegeCtx(battleContext.siege, defenderRegion) : null;
  // Siege v2 (siege-battle.js, docs/features/Implemented/siege-v2.md §13–14): a storm with its own scene and opening —
  // the season, the weather, the hour and the augury are this battle's own, then the storm takes over.
  const _storm = battleContext.type === 'land_siege' && !!battleContext.storm && !!(II.siegeBattle && II.siegeScene);
  // Battle engine v2 (battle-sim.js, docs/features/Implemented/battle-engine-v2.md): the cohorts
  // move and fight as blocks from the charge on.
  II.battleSim.reset();
  // The defender's formation: an AI defender's own, and its plan before the charge (battle-sim-ai.js).
  let _defFormation = 'standard', _defPlan = null;

  // ── Terrain system ────────────────────────────────────────────────────────
  // The ground (docs/features/campaign-terrain.md): battleContext.terrain, set by armyAttack from the
  // defender's town and the move (II.terrain.forBattle: a strait is a landing, a pass a hill, a river
  // on the march a river crossing; a naval invasion forces 'shore'), else the town's own
  // (REGION_TERRAIN, data-game.js §14). The Battle Sandbox overrides it via window._sandboxTerrain.
  // The cover is the ground the scene paints (grass, forest floor, arid scrub, sand).
  const _ctx = window._battleContext || {};
  const _ctxTerrain = (_ctx.terrain && TERRAIN_TABLE[_ctx.terrain] != null) ? _ctx.terrain : null;
  const terrainType = (window._sandboxTerrain && (TERRAIN_TABLE[window._sandboxTerrain] != null))
    ? window._sandboxTerrain
    : (_ctxTerrain || II.terrain.of(defenderRegion).key);
  const battleCover = window._sandboxTerrain
    ? (window._sandboxCover || II.terrain.coverFor(terrainType))
    : (_ctx.cover || II.terrain.of(defenderRegion).cover);
  const battleRiver = window._sandboxTerrain ? null : (_ctx.river || null);
  // A river frozen where the map shows it frozen; the sandbox's (null) freezes in any winter.
  const battleFrozen = window._sandboxTerrain ? null : !!_ctx.frozen;
  const battleTerrainName = ({
    forest: 'Forest', desert: 'Desert', med: 'Open Plains', plain: 'Open Plain',
    hill: 'Hill', river_crossing: 'River crossing', shore: 'Shore landing',
  }[terrainType] || (TERRAIN_TABLE[terrainType] && TERRAIN_TABLE[terrainType].label) || 'Open field')
    + (battleRiver ? ' · ' + battleRiver : '');
  const _seasonList = (typeof SEASONS !== 'undefined' && Array.isArray(SEASONS))
    ? SEASONS
    : ['Spring', 'Summer', 'Autumn', 'Winter'];
  const battleSeason = (window._sandboxSeason && _seasonList.includes(window._sandboxSeason))
    ? window._sandboxSeason
    : (typeof season === 'function' ? season() : 'Summer');
  // The weather (docs/features/battle-weather.md): rolled for the town and the turn (the sandbox
  // picks its own), seen from the camp on; the omen turns it when the augury lands (battleWeather,
  // below), and the fight is under that.
  const battleWeatherRolled = window._sandboxTerrain ? (window._sandboxWeather || 'clear') : II.weather.at(battleContext.weatherAt || defenderRegion);
  const _battleArid = window._sandboxTerrain ? (battleCover === 'sand' || battleCover === 'scrub')
    : II.weather.climateOf(defenderRegion) === 'arid';
  let battleWeather = battleWeatherRolled;
  const _omenSkyOf = id => window._sandboxOmenSky || (window.BATTLE_OMEN_SKIES && window.BATTLE_OMEN_SKIES[id]) || 'none';
  // The snow lying on the field (§7c): the map's on the tile this season, or the falling snow's (a
  // ground look's, WEATHER_LOOKS); the sandbox's season decides it (null) unless it picks snow.
  const _snowFor = look => {
    const f = (look && look.snow) || 0;
    return window._sandboxTerrain ? (f || null) : Math.max(II.weather.snowAt(defenderRegion), f);
  };
  const battleSnow = _snowFor((window.WEATHER_LOOKS || {})[battleWeatherRolled]);
  // The far range behind the field wears the map's snow on the ranges round the town (§7c); the
  // sandbox, with no map, the season's.
  const battleFarSnow = _battleArid ? 0 : window._sandboxTerrain
    ? ({ Winter: 0.85, Spring: 0.6, Autumn: 0.45 }[battleSeason] || 0) : II.weather.farSnowAt(defenderRegion);

  // The attacking army and its general — a landing's is the general aboard, not the admiral.
  const _isArmyAttack = !!window._pendingArmyBattleId;
  const _pendingBattleArmy = _isArmyAttack ? G.armies[window._pendingArmyBattleId] : null;
  const battleGen = _pendingBattleArmy ? II.generals.battleCommander(_pendingBattleArmy)
    : (typeof getGeneralAtRegion === 'function' ? getGeneralAtRegion(attackerRegion.id) : null);
  // How the enemy's general judges (generals.js): the custom battle names its own.
  const _defCharacter = window._sandboxTerrain ? null : II.generals.character(_defBattleGen);
  // Hammer & Anvil: the phalanx pins while Companion cavalry hits the flank, so
  // it needs BOTH arms on the field. Implemented 2026-08-29 (it had been a label
  // with no mechanic behind it); applied to cavalry impact below.
  const _macedonAtkHA  = !_seatsSwapped && _atkStatsFid === 'macedon'
    && (attackerRegion.cavalry||0) > 1 && (attackerRegion.troops||0) > 2;
  const _sidePolitics = region => (regionOwnedByPlayer(region) && window.politics && typeof politics.activeModifiers === 'function')
    ? (politics.activeModifiers().battleMoraleBonus || 0) : 0;

  // The HUD (battle-hud.js): names, faction colours, unit rows and the terrain, and
  // each card's bonuses and general, fixed for the battle. Opened before the view is
  // chosen, so the chooser keeps the armies clear of it (docs/features/battle-camera.md).
  // FACTION_DATA by owner already carries the display identity.
  {
    // A side's special (its row on the side's card): the attacker's from its figure list.
    const _specialIn = metas => { const m = metas.find(x => x && x.special); return m ? II.armies.specialById(m.special) : null; };
    const _atkSpecial = _figList ? _specialIn([].concat(_figList.heavy || [], _figList.light || [], _figList.cav || [], _figList.arc || [])) : null;
    const _defSpecial = _specialIn(_defSpecials.figs);
    II.battle.hud.open({
      mode: 'land',
      formationIds: II.flavour.formations(_atkStatsFid),
      atk: { name: _atkName, owner: _atkVisualFid, special: _atkSpecial && _atkSpecial.name },
      def: { name: _defName, owner: _defVisualFid, special: _defSpecial && _defSpecial.name },
      terrain: {
        name: battleTerrainName + (battleSeason ? ' · ' + battleSeason : ''),
        // Each side's generals are known later; the chips are refreshed then.
        effects: II.battle.hud.terrainFx(getTerrainMod(terrainType),
          { a: { parthia: _atkStatsFid === 'parthia' }, d: { parthia: _defStatsFid === 'parthia' }, swapped: _seatsSwapped }),
        desc: 'No modifier',
      },
    });
  }
  const _hudCards = (() => {
    // Active bonuses, attacker. Labels come from FACTION_COMBAT_BONUSES
    // (data-units-combat.js §13a) so this card and the faction-select chips can
    // never drift apart.
    const _atkBon = [];
    const _fb = (typeof FACTION_COMBAT_BONUSES !== 'undefined'
      && FACTION_COMBAT_BONUSES[_atkStatsFid]) || [];
    const _fbLine = e => ({ text: e.name + ' (' + e.short + ')' });
    const _fbDisc = _fb.find(e => e.kind === 'discipline');
    if (_fbDisc) _atkBon.push(_fbLine(_fbDisc));
    _fb.filter(e => e.kind === 'unique').forEach(e => {
      if (_seatsSwapped ? e.side !== 'defender' && e.side !== 'both' : e.side === 'defender') return;   // fires only when this faction defends, or attacks
      if (e.cond === 'macedonHA' && !_macedonAtkHA) return;   // needs both arms
      _atkBon.push(_fbLine(e));
    });
    const _strain = owner => {
      if (typeof G === 'undefined' || !G || G.gold >= 0 || owner !== II.utils.playerKey() || _battleTreasurySnap.tier <= 0) return null;
      const s = _battleTreasurySnap;
      const morPct = Math.round((1 - s.moraleMult) * 100);
      const atkPct = Math.round((1 - s.attackMult) * 100);
      return { text: '− Treasury Strain: −' + morPct + '% morale' + (atkPct > 0 ? ', −' + atkPct + '% atk' : ''), tone: 'loss' };
    };
    const _atkStrain = _strain(attackerRegion.owner);
    if (_atkStrain) _atkBon.push(_atkStrain);
    const _politicsLine = region => {
      const pts = _sidePolitics(region);
      return pts > 0 ? { text: 'Politics: +' + pts + ' morale', tone: 'gold' } : null;
    };
    const _atkPolitics = _politicsLine(attackerRegion);
    if (_atkPolitics) _atkBon.push(_atkPolitics);

    // The defender's: only entries that fire on defence — discipline does
    // (battle-morale.js), the attack-side uniques don't.
    const _defFb = (typeof FACTION_COMBAT_BONUSES !== 'undefined'
      && FACTION_COMBAT_BONUSES[_defStatsFid]) || [];
    const _defBon = _defFb
      .filter(e => e.kind === 'discipline' || (e.kind === 'unique' && (_seatsSwapped ? e.side !== 'defender' : e.side === 'defender' || e.side === 'both')))
      .map(_fbLine);
    const _defStrain = _strain(defenderRegion.owner);
    if (_defStrain) _defBon.push(_defStrain);
    const _defPolitics = _politicsLine(defenderRegion);
    if (_defPolitics) _defBon.push(_defPolitics);

    // General card (attacker only)
    const _gen = battleGen;
    let _genInfo = null;
    if (_gen) {
      const _glyphs = Array.isArray(_gen.skills)
        ? _gen.skills.slice(0, 2).map(sid => {
            const node = window.GENERAL_SKILL_TREE && window.GENERAL_SKILL_TREE.find(s => s.id === sid);
            return node ? node.glyph : '';
          }).filter(Boolean)
        : [];
      _genInfo = { name: _gen.name, meta: 'Level ' + (_gen.level || 1), glyphs: _glyphs };
    }
    return { atk: _atkBon, def: _defBon, general: _genInfo };
  })();
  II.battle.hud.sync({
    atk: { bonuses: _hudCards.atk, general: _hudCards.general },
    def: { bonuses: _hudCards.def },
  });

  // Clone canvas to wipe any previous click listeners
  const oldCanvas       = document.getElementById('bcanvas');
  const battleContainer = document.getElementById('battlearea');
  const _viewW = Math.max(400, battleContainer.clientWidth  || 700);
  // Phase 7: the canvas (and its scenery) fills the area, but the armies' field —
  // the view below, the horizon, the field bottom, spawn — stops above the dock's
  // strip, so no man is ever drawn under the dock.
  const _bandPx = II.battle.hud.bandHeight();
  const _viewH = Math.max(260, (battleContainer.clientHeight || 360) - _bandPx);
  // Room for the armies: per-side band split, camera height, and for a battle the
  // field can't hold a zoom out, all clear of the HUD. Zooming enlarges the LOGICAL
  // field; fitBattleCanvas then maps it back onto the same screen area.
  const _battleView = II.battleSpawn.chooseView({
    width: _viewW, height: _viewH,
    keepOut: II.battle.hud.keepOut(),
    // The device's own density, not the screen's (fitBattleCanvas): the zoom steps come from
    // it, and a changed view changes who wins.
    dpr: Math.min(window.devicePixelRatio || 1, BATTLE_MAX_DPR),
    totals: _forceTotals,
    styleFid: { a: _atkArtFid, d: _defArtFid },
  });
  if (_storm) { _battleView.zoom = 1; _battleView.horizonFrac = II.siegeBattle.horizonFrac(_viewH, _bandPx); }
  const battleW = Math.round(_viewW / _battleView.zoom);
  const _fieldViewH = Math.round(_viewH / _battleView.zoom);                  // the armies' part
  const battleH = _fieldViewH + Math.round(_bandPx / _battleView.zoom);       // the canvas
  const canvas  = oldCanvas.cloneNode(false);
  canvas.id     = 'bcanvas';
  oldCanvas.parentNode.replaceChild(canvas, oldCanvas);
  // Device px per logical px; refreshed by the viewport refit below. draw() applies
  // it with setTransform, so every painter keeps working in logical coordinates.
  let _rs = fitBattleCanvas(canvas, battleW, battleH);
  // willReadFrequently: false keeps this canvas on the GPU. Without the hint, Chrome
  // sometimes gives it a software backing in a running campaign (never in the sandbox),
  // and every figure drawn from the GPU-backed sprite sheet then costs a GPU readback:
  // ~330 a frame, 2 fps (2026-10-26, measured on a turn-8 save). alpha: false — the field covers it
  // edge to edge (bar a 1-px column on a shaken frame), so the compositor neither blends a
  // screen-sized layer each frame nor draws the battle area's ground beneath it.
  const ctx = canvas.getContext('2d', { willReadFrequently: false, alpha: false });

  // Decorative sky + horizon; all combat units stay below BATTLE_FIELD_TOP. A big
  // battle raises the camera (the sky shrinks from 0.29 toward 0.14 of the canvas).
  const BATTLE_HORIZON_Y = Math.max(44, _fieldViewH * _battleView.horizonFrac);
  const BATTLE_FIELD_TOP = BATTLE_HORIZON_Y + 14;
  const BATTLE_FIELD_BOTTOM = _fieldViewH - 14;
  const BATTLE_FIELD_H = Math.max(72, BATTLE_FIELD_BOTTOM - BATTLE_FIELD_TOP);
  // Where a rider may go: the wings' bands (battle-spawn.js _BAND_LO / _HI), so a horse
  // wheeling out past them is never drawn over the horizon or under the dock.
  const BATTLE_CAV_Y0 = BATTLE_FIELD_TOP + 0.03 * BATTLE_FIELD_H;
  const BATTLE_CAV_Y1 = BATTLE_FIELD_BOTTOM - 0.03 * BATTLE_FIELD_H;
  // Colours for unit dots (each side's own faction row)
  const attackerColor     = fac(_atkVisualFid).light;
  const defenderColor     = fac(_defVisualFid).light;
  const attackerCavColor  = fac(_atkVisualFid).border;
  const defenderCavColor  = fac(_defVisualFid).border;
  const defenderName      = _defName;

  // The scene's theme is the cover's: an arid hill is painted in the desert's, a river crossing in a
  // forest in the forest's (the shape is the terrain's: battle-scene.js form).
  const battleSceneTerrain = II.terrain.themeOf(battleCover);
  const _seasonTheme = (window.II && II.scene && typeof II.scene.getTheme === 'function')
    ? II.scene.getTheme(battleSceneTerrain, battleSeason)
    : null;
  // The theme's snowy ground (slush underfoot, the dust's colour) follows the snow lying on the field.
  const battleSceneTheme = (_seasonTheme && battleSnow != null)
    ? Object.assign({}, _seasonTheme, { snowGround: battleSnow >= 0.3 }) : _seasonTheme;
  window._battleSeason = battleSeason;
  window._battleSceneTerrain = battleSceneTerrain;
  window._battleSceneTheme = battleSceneTheme;

  // Simple scene seed — gives consistent backdrop details for the same region.
  // The scene's seed: the region's (a hash — a character sum gave anagram ids the
  // same field), or the sandbox's per-run seed so its battles don't all look alike.
  const terrainSeed = (window._sandboxSceneSeed != null)
    ? window._sandboxSceneSeed
    : II.battleFort.hashSeed(String(defenderRegion.id));
  const battleSceneOptions = {
    terrainType,
    sceneTerrain: battleSceneTerrain,
    cover: battleCover,
    frozen: battleFrozen,
    snow: battleSnow,
    weather: battleWeatherRolled,   // the ground's wet, haze and the rest (WEATHER_LOOKS, §7b)
    farSnow: battleFarSnow,
    season: battleSeason,
    width: battleW,
    height: battleH,
    horizonY: BATTLE_HORIZON_Y,
    fieldTop: BATTLE_FIELD_TOP,
    fieldBottom: BATTLE_FIELD_BOTTOM,
    seed: terrainSeed,
    // (the region's built road — the sandbox's Lab says instead —: its owner's key, so a 3D battle has that people's road
    // across its field, battle-rts-terrain.js)
    road: defenderRegion.road ? (defenderRegion.owner || 'rome') : null,
    // (the country round the field built as its owner's people build — their town style, TOWN_CULTURES; the sandbox's Lab
    // may choose another, or 'off': battle-rts-country.js)
    country: window._sandboxCountry || (II.rts && II.rts.country ? II.rts.country.styleOf(defenderRegion.owner, defenderRegion) : null),
    land: null,                     // (the land it lies in — its trees, what lies on its field: battle-rts-land.js, below)
    renderScale: _rs,
    viewScale: _battleView.propScale,
    navy: _seatsSwapped ? _defArtFid : _atkArtFid,   // Phase 6: a landing's transports are the attacker's own ships
    shoreRight: window._battleLandingSide === 'd',
  };

  if (II.rts && II.rts.land) battleSceneOptions.land = (battleCover === 'grass' && window._sandboxLand) || II.rts.land.of({ cover: battleCover, country: battleSceneOptions.country, owner: window._sandboxTerrain ? defenderRegion.owner : null,
    climate: window._sandboxTerrain ? null : II.weather.climateOf(defenderRegion), province: window._sandboxTerrain ? null : defenderRegion.province, town: window._sandboxTerrain ? null : defenderRegion.id });

  // ── Phase 2: reactive ground (scar layer) ───────────────────────────────
  // A per-battle blood/trample canvas, reset here so nothing carries over.
  if (window.II && II.scene && typeof II.scene.initScars === 'function') {
    II.scene.initScars(battleW, battleH, _rs);
  }
  const _prefersReducedMotion = II.utils.prefersReducedMotion();

  // Phase 5: the battle's light — its time of day, rolled per battle (visual only:
  // Math.random, or the sandbox's scene seed so a seeded run repeats). The sandbox
  // can force it, over any omen's light too.
  // Under a grey sky (the rolled weather's) the light is plain daylight.
  const _forcedLight = window._sandboxTimeOfDay || null;
  const _rolledTimeOfDay = II.scene.timeOfDay(window._sandboxSceneSeed != null
    ? (II.battleFort.hashSeed('light:' + window._sandboxSceneSeed) % 1000) / 1000
    : Math.random());
  const battleLight = _forcedLight || (II.scene.weatherLook(battleWeatherRolled).sky !== 'none' ? 'day' : _rolledTimeOfDay);
  battleSceneOptions.light = battleLight;   // where the backdrop puts the sun (battle-scene.js)
  // Battle V3 (battle-rts-view.js) paints its whole field while the camp and the augury play — as long as these armies
  // need it (II.rts.fieldFor, docs/features/battle-v3.md §22b): each side's units by class as battle-rts.js musters the
  // men spawned below, a unit record's men one unit (its special's place: II.armies.specialById), men of none
  // UNIT_FIGURE_SCALE to a unit.
  // (a landing: V3's where its view shows the sea — battle-rts-terrain.js G.sea: in 3D, and on the turned 2D field since
  // 2026-12-04, docs/features/battle-v3.md §22c; side on, engine v2 keeps it)
  let _rtsField = null;
  const _formsFor = fid => (II.flavour && II.flavour.formations ? II.flavour.formations(fid) : null);
  // How the battle opens (the opening itself: below, F6).
  const _openingKind = battleContext.navalInvasion && !_seatsSwapped ? 'beach'
    : _storm ? (battleContext.defence ? 'walls' : 'siege')
    : battleContext.type !== 'land_siege' ? 'field' : null;
  const _rtsFights = !!(II.rtsView && II.rtsView.wanted()) && !_storm && (!window._battleNavalInvasion || II.rtsView.takesLanding());
  if (_rtsFights) {
    const per = typeof window.UNIT_FIGURE_SCALE === 'number' ? window.UNIT_FIGURE_SCALE : 10;
    const place = m => { const sp = m && m.special && II.armies.specialById ? II.armies.specialById(m.special) : null; return (sp && sp.deploy) || null; };
    const units = (counts, metaOf) => {
      const out = [];
      ['heavy', 'light', 'cav', 'arc'].forEach(cls => {
        const ids = new Map();
        let loose = 0;
        for (let i = 0; i < (counts[cls] || 0); i++) { const m = metaOf(cls, i); if (m && m.unitId) { if (!ids.has(m.unitId)) ids.set(m.unitId, place(m)); } else loose++; }
        ids.forEach(deploy => out.push({ cls, deploy }));
        for (let k = 0; k < Math.ceil(loose / per); k++) out.push({ cls, deploy: null });
      });
      return out;
    };
    const defSp = { heavy: [], light: [], cav: [], arc: [] };
    _defSpecials.figs.forEach(m => { if (defSp[m.cls]) defSp[m.cls].push(m); });
    const defPlain = { heavy: numDefHeavy, light: numDefLight, cav: numDefCav, arc: numDefArc };
    _rtsField = II.rts.fieldFor({
      a: units({ heavy: numAtkHeavy, light: totalAtkLightFig, cav: totalAtkCavFig, arc: totalAtkArcFig }, (cls, i) => (_figList && Array.isArray(_figList[cls]) ? _figList[cls][i] : null)),
      d: units({ heavy: numDefHeavy + defSp.heavy.length, light: numDefLight + defSp.light.length, cav: numDefCav + defSp.cav.length, arc: numDefArc + defSp.arc.length },
        (cls, i) => (i < defPlain[cls] ? null : defSp[cls][i - defPlain[cls]])),
    }, { shown: II.rtsView.options.men || 10, ground: II.rtsView.wants3d() });
    // (the omens read in 3D, in a camp standing in this very field: omen-3d.js — known before its ground is made)
    battleSceneOptions.camp = _openingKind === 'field' && !!II.omen3d && II.omen3d.wanted() && !(II.battle.autoChargeTick > 0);
    // (its armies told from their rosters — the lists run will have, not spawned yet —: how much room their flanks need)
    const _standIns = list => {
      const f = list.map(q => { const sp = q.special ? II.armies.specialById(q.special) : null; return { alive: true, type: q.type, parentUnitId: q.unitId || null, special: q.special || null, look: q.look || null,
        visualSpriteKey: q.fid, isMerc: !!q.merc, deploy: (sp && sp.deploy) || null, traits: (sp && sp.traits) || null, speedMult: (sp && sp.speedMult) || 1 }; });
      return [f.filter(q => q.type === 'heavy' || q.type === 'light'), f.filter(q => q.type === 'cav'), f.filter(q => q.type === 'arc')];
    };
    II.rtsView.prebake(battleSceneOptions, _rtsField, _seatsSwapped ? 'a' : 'd', () => ({ lists: { a: _standIns(_atkRoster()), d: _standIns(_defRoster()) },   // (the ground's holder, as run's below)
      atkArtFid: _atkArtFid, defArtFid: _defArtFid, atkStatsFid: _atkStatsFid, defStatsFid: _defStatsFid, generals: { a: battleGen || null, d: _defBattleGen || null }, character: _defCharacter,
      forms: { a: _formsFor(_atkStatsFid), d: _formsFor(_defStatsFid) } }));
  }

  // ── Phase 3: atmosphere (the weather's sky and particles, the omen's sky) ──
  // frameTick/phase are refreshed each frame before tick/draw. The rolled weather's look from the
  // start (II.scene.weatherLook); the combined weather's when the augury lifts (reveal sweeps it in).
  const _rolledLook = II.scene.weatherLook(battleWeatherRolled, battleSceneTheme && battleSceneTheme.ambient);
  const battleAtmosphereOpts = {
    omenSky: 'none',   // the omen's own sky (golden, ravens, lightning) is set when the augury lifts
    sky: _rolledLook.sky,
    weather: battleWeatherRolled,
    light: battleLight,
    reveal: 1,
    ambient: _rolledLook.ambient,
    sceneTerrain: battleSceneTerrain,
    season: battleSeason,
    width: battleW,
    height: battleH,
    horizonY: BATTLE_HORIZON_Y,
    reducedMotion: _prefersReducedMotion,
    renderScale: _rs,
    frameTick: 0,
    phase: 'pre-battle',
  };
  if (window.II && II.scene && typeof II.scene.initAtmosphere === 'function') {
    II.scene.initAtmosphere(battleAtmosphereOpts);
  }

  // The render state starts with the stage; the armies join it after the augury.
  const _renderState = {
    ctx, canvas, width: battleW, height: battleH,
    horizonY: BATTLE_HORIZON_Y,
    uiScale: 1 / _battleView.zoom,   // screen text keeps its size when the field zooms out
    sceneOptions: battleSceneOptions, atmosphereOpts: battleAtmosphereOpts,
    frameTick: 0, renderScale: _rs,
    // The weather drawn (weather-fx.js): made with the stage, so the camp, the march and the
    // battle share one sky on one clock; thinner on a canvas the size of a phone's.
    weatherFx: II.weatherFx.create({ width: battleW, height: battleH, horizonY: BATTLE_HORIZON_Y,
      weather: battleWeatherRolled, reducedMotion: _prefersReducedMotion,
      thin: battleWeatherThin(battleW, battleH) }),
  };
  // (a storm's field is never seen: only its mean colour, the camp's grass's — omen-camp.js groundPalette)
  if (_storm) battleSceneOptions.under = true;
  if (_storm) _renderState.storm = II.siegeBattle.stage({ width: battleW, height: battleH, attacker: _atkArtFid, defender: _defArtFid,
    defenderRegion, lvl: _defFortLv, seed: terrainSeed, siege: _siegeCtx, storm: battleContext.storm,
    atmo: { season: battleSeason, weather: battleWeatherRolled, light: battleLight } });
  // (a Battle V3 field's own view paints its ground: this stage is seen only where no camp covers it, below)
  if (!_rtsField) II.battleRender.drawStage(_renderState);
  // Until the battle registers its own refit (below), a viewport change refits the
  // canvas and repaints the stage.
  setBattleCanvasRefit(() => {
    if (battleVersion !== thisBattleId) { setBattleCanvasRefit(null); return; }
    _rs = fitBattleCanvas(canvas, battleW, battleH);
    battleSceneOptions.renderScale = _rs;
    battleAtmosphereOpts.renderScale = _rs;
    if (II.scene && typeof II.scene.rescaleScars === 'function') II.scene.rescaleScars(_rs);
    _renderState.renderScale = _rs;
    II.battleRender.drawStage(_renderState);
  });

  const _battleAreaEl = document.getElementById('battlearea');
  // F6: the attacking army as its figures will look (draw kit, class, tier, look), in spawn
  // order, before any is spawned — so the camp before the battle shows these very men, its
  // hired bands among them only when it has them. Mirrors the spawn loops below.
  function _atkRoster() {
    const US = window.UnitSprites, out = [];
    if (!US) return out;
    const add = (type, idx, total, art, mercFid, meta) => {
      const fl = II.battleSpawn.figureLook('a', type, idx, total, mercFid, meta, _atkStatsFid);
      const sp = meta && meta.special ? II.armies.specialById(meta.special) : null;   // a people's special: its own body
      out.push({ type, fid: art || _atkArtFid, cls: sp ? US.specialDrawClass(sp) : US.drawClass(type, fl.look), tier: fl.tier,
        look: sp ? sp.look || null : fl.look, merc: fl.isMerc, special: sp ? sp.id : null, unitId: (meta && meta.unitId) || null,
        tree: fl.isMerc ? fl.fid : null, band: (meta && meta.band) || null });
    };
    const meta = (type, i) => (_figList && Array.isArray(_figList[type])) ? (_figList[type][i] || null) : null;
    const mercArt = m => m && m.isMerc ? (m.look || m.spriteFaction || null) : null;
    const mercStats = m => m && m.isMerc ? (m.spriteFaction || null) : null;
    for (let i = 0; i < numAtkHeavy; i++) { const m = meta('heavy', i); add('heavy', i, numAtkHeavy, mercArt(m), mercStats(m), m); }
    [['light', totalAtkLightFig], ['cav', totalAtkCavFig], ['arc', totalAtkArcFig]].forEach(([type, total]) => {
      let i = 0;
      if (_figList) { for (; i < total; i++) { const m = meta(type, i); add(type, i, total, mercArt(m), mercStats(m), m); } return; }
      for (; i < total; i++) add(type, i, total, null, null, null);
    });
    return out;
  }
  // The defender as its figures will look, as _atkRoster the attacker's (its people's specials — the
  // elephants — and its hired bands after its classes' men, as the field spawns them): the storm's, and the
  // garrison watching the rite when you hold your walls.
  const _defRoster = () => {
    const US = window.UnitSprites, out = [];
    if (!US) return out;
    [['heavy', numDefHeavy], ['light', numDefLight], ['cav', numDefCav], ['arc', numDefArc]].forEach(([type, total]) => {
      for (let i = 0; i < total; i++) {
        const fl = II.battleSpawn.figureLook('d', type, i, total, null, null, _defStatsFid);
        out.push({ type, fid: _defArtFid, cls: US.drawClass(type, fl.look), tier: fl.tier, look: fl.look, merc: fl.isMerc });
      }
    });
    _defSpecials.figs.forEach(m => {
      const sp = II.armies.specialById(m.special);
      if (sp) out.push({ type: m.cls, fid: _defArtFid, cls: US.specialDrawClass(sp), tier: m.tier || 1, look: sp.look || null, merc: false, special: sp.id,
        unitId: m.unitId || null, garrisonSpecial: m.garrisonSpecial || null });
      else {
        const fl = II.battleSpawn.figureLook('d', m.cls, 0, 1, m.isMerc ? m.spriteFaction : null, m, _defStatsFid);
        out.push({ type: m.cls, fid: (m.isMerc && (m.look || m.spriteFaction)) || _defArtFid, cls: US.drawClass(m.cls, fl.look), tier: fl.tier, look: fl.look, merc: !!m.isMerc, unitId: m.unitId,
          tree: m.isMerc ? fl.fid : null, band: m.band || null });
      }
    });
    return out;
  };

  // F6: a battle by a people with a camp opens in it (omen-camp.js), painted over the
  // stage, and marches out onto the field (battle-march.js): a field battle from the
  // marching camp, an assault from the siege camp with the town on the horizon.
  // (a landing on a walled town is an assault from the sea: the landing's opening, then the storm)
  // (holding the walls, the siege camp is theirs: your rite in the town's square — omen-camp-walls.js, omen-visuals.md §17)
  const _opening = II.battleMarch.open({ area: _battleAreaEl, kind: _openingKind });
  const _rite3d = _opening && battleSceneOptions.camp ? II.omen3d.open(_opening) : null;
  // (2026-12-16, docs/features/any-pc.md part 4: the whole 2D field had been painted here, 0.5–0.7 s, for a 3D battle that
  // never shows it. Under a camp, its horizon and its mean colour are all that is taken of it: `under`)
  if (_rtsField) { if (_opening) battleSceneOptions.under = true; else II.battleRender.drawStage(_renderState); }
  if (_storm && !_opening) { II.siegeBattle.whole(_renderState.storm); II.battleRender.drawStage(_renderState); }
  if (_storm && !_opening) _battleAreaEl.classList.add('battle-storm');   // (no camp to cover the field's HUD behind the wheel)
  // The ground the omen turns the weather to (battle-weather.md §7d): baked in the browser's idle
  // time while the rite plays (the omen is rolled before the rite shows it: onRoll), then faded in
  // over the rolled one from the field's taking — 20 s, fresh snow 30 s — and the battle's own from
  // then. An omen that clears the sky leaves the field as wet as it was (II.weather.groundLook).
  let _groundTo = null;
  const _groundFor = w => {
    const g = II.weather.groundLook(battleWeatherRolled, w);
    if (g.key === battleWeatherRolled) return null;
    const rolledSnow = ((window.WEATHER_LOOKS || {})[battleWeatherRolled] || {}).snow || 0;
    return { look: g.look, lookKey: g.key, snow: _snowFor(g.look), t0: null,
      ms: _prefersReducedMotion ? 0 : (g.look.snow || 0) > rolledSnow ? 30000 : 20000 };
  };
  // A storm's town made while its camp stands (siege-battle.js ahead), as the omen will have it.
  const _townAhead = (om, weather) => II.siegeBattle.ahead(_renderState.storm, { weather, light: battleLight, forcedLight: _forcedLight, omen: om }, () => battleVersion === thisBattleId);
  const _groundOptsOf = to => Object.assign({}, battleSceneOptions, { look: to.look, lookKey: to.lookKey, snow: to.snow, groundTo: null });
  function _tickGroundFade(now) {
    const to = _groundTo;
    if (!to) return;
    if (to.t0 == null) {
      const o = _groundOptsOf(to);
      if (!II.scene.sceneReady(o)) { II.scene.prebake(o); return; }   // (a refit changed its scale: again)
      to.t0 = now;
    }
    const k = to.ms ? Math.min(1, (now - to.t0) / to.ms) : 1;
    if (k < 1) { battleSceneOptions.groundTo = { look: to.look, lookKey: to.lookKey, snow: to.snow, k }; return; }
    Object.assign(battleSceneOptions, { look: to.look, lookKey: to.lookKey, snow: to.snow, groundTo: null });
    _groundTo = null;
  }
  const _omenStage = { canvas: canvas, renderState: _renderState, fieldH: _fieldViewH, area: _battleAreaEl, storm: _storm,
    gen: _openingKind === 'walls' ? (_defenderHosts.map(h => armyGeneral(h)).find(Boolean) || (typeof getGeneralAtRegion === 'function' ? getGeneralAtRegion(defenderRegion.id) : null)) : _auguryGenForMsg,
    opening: _opening, enemy: _openingKind === 'walls' ? _atkArtFid : _defArtFid,
    advanced: _rtsFights, general: !!battleGen,   // (what the omen does there: II.omens.forBattle)
    arid: _battleArid,   // (the land's climate: palms only where it is dry — omen-camp-art.js grove)
    climate: window._sandboxTerrain ? null : II.weather.climateOf(defenderRegion), province: window._sandboxTerrain ? null : defenderRegion.province, land: battleSceneOptions.country,   // (…and its trees in 3D: omen-3d-things.js landTrees)
    roster: !_opening ? null : _openingKind === 'walls' ? _defRoster() : _atkRoster(),
    town: _openingKind === 'siege' ? { family: II.battleFort.family(_defArtFid), lv: _defFortLv, owner: _defArtFid } : null,
    // your town, its walls at their level (omen-camp-walls.js), the storm's own plan of it
    walls: _openingKind === 'walls' ? { owner: _defArtFid, lv: _defFortLv, town: II.siegeScene.townOf(_defArtFid, defenderRegion), seed: terrainSeed } : null,
    rite3d: _rite3d,
    // a V3 field, a storm's town, made while the rite plays (battle-rts-view.js, siege-battle.js): the camp stays till it is
    ready: _rtsField ? still => II.rtsView.aheadReady(true, still) : _storm && _opening ? () => II.siegeBattle.aheadReady(_renderState.storm) : null,
    // The omen is rolled: the ground its weather turns to is baked while the rite plays.
    onRoll: om => {
      const w = II.weather.combine(battleWeatherRolled, _omenSkyOf(om && om.id), { arid: _battleArid }), to = _groundFor(w);
      if (_storm && _opening) _townAhead(om, w);
      if (to && !_rtsField && !_storm) II.scene.prebake(_groundOptsOf(to));   // (a V3 field's ground is its own view's, a storm's its scene's)
    },
    // The sign lands in the camp: the weather turns to the omen's way there and then (§5), the
    // clouds gathering or parting with it (the sky's grade sweeps in when the field is taken).
    onSign: om => {
      const w = II.weather.combine(battleWeatherRolled, _omenSkyOf(om && om.id), { arid: _battleArid });
      _renderState.weatherFx.turnTo(w, 2500);
      battleAtmosphereOpts.sky = II.scene.weatherLook(w).sky;
      II.scene.initAtmosphere(battleAtmosphereOpts, { keepClouds: true });
    } };
  if (_battleAreaEl) {
    // The stage stays dimmed under the augury (omens.css) until the battle loop starts.
    _battleAreaEl.classList.add('battle-augury');
    // The camp draws the clouds and the weather live over its snapshot of the stage: the stage it
    // snaps is painted without its clouds (battle-render.js noClouds), until the battle takes the field.
    if (_rite3d) _rite3d.cover(_omenStage);
    else if (_opening) { _renderState.noClouds = true; II.battleRender.drawStage(_renderState); II.omenCamp.prepare(_omenStage); }
    if (_storm && _opening) _townAhead(null, battleWeatherRolled);
    // …and its men's pictures after it: both sides' as they will look, the generals with their guards
    if (_opening && _rtsField && II.rtsView.menAhead) {
      const _looks = (list, side) => list.map(q => ({ fid: q.fid, cls: q.cls, tier: q.tier, look: q.look, spear: !q.special && /^(spear|pike)$/.test(II.rts.armOf({ look: q.look }, q.type, q.fid)) }))
        .concat(side ? [{ fid: side, cls: 'cav', tier: 3, look: 'general' }, { fid: side, cls: 'cav', tier: 3, look: null }] : []);
      const _formsOf = fid => (II.flavour && II.flavour.formations ? II.flavour.formations(fid) || [] : []);
      try { II.rtsView.menAhead(_looks(_atkRoster(), battleGen && _atkArtFid).concat(_looks(_defRoster(), _defBattleGen && _defArtFid)), _formsOf(_atkStatsFid).concat(_formsOf(_defStatsFid))); }
      catch (e) { console.warn('[Battle V3] the men not drawn ahead', e); }
    }
    _battleAreaEl.classList.remove('battle-pre-omen', 'battle-pre-omen-ready', 'battle-pre-omen-reveal');
    _battleAreaEl.classList.add('battle-pre-omen');
    void _battleAreaEl.offsetWidth;
    _battleAreaEl.classList.add('battle-pre-omen-ready');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => { _battleAreaEl.classList.add('battle-pre-omen-reveal'); });
    });
    let _omenSettled = false;
    await new Promise(resolve => {
      const done = () => {
        if (_omenSettled) return;
        _omenSettled = true;
        clearTimeout(_omenT);
        _battleAreaEl.removeEventListener('transitionend', onEnd);
        _battleAreaEl.classList.remove('battle-pre-omen', 'battle-pre-omen-ready', 'battle-pre-omen-reveal');
        resolve();
      };
      const onEnd = ev => {
        if (ev.target === _battleAreaEl && ev.propertyName === 'opacity') done();
      };
      _battleAreaEl.addEventListener('transitionend', onEnd);
      const _omenT = setTimeout(done, 820);
    });
  }

  battleCommand = { mentality: 'balanced', formation: 'standard', speed: 1, reformingFrames: 0 };
  /** Chance (0–1) to show the augury wheel. If skipped, no omen modifiers apply (general presses on without augury).
   *  Optional: `window.OMEN_WHEEL_UI_CHANCE` (0–1). Battle sandbox (`sbx_army`) always uses `showOmenWheel`. */
  const _isSandboxBattle = window._pendingArmyBattleId === 'sbx_army';
  const _omenWheelUiChance = _isSandboxBattle ? 1 : II.omens.wheelChance();
  const OMEN_NO_UI_ID = 'no_augury';
  // Without a camp (a people with no rite of its own) the wheel or the no-augury card plays over the
  // stage: the stage repainted each frame meanwhile, its weather falling and its clouds drifting
  // (battle-weather.md §8), until the augury lifts.
  let _stageRaf = 0;
  if (!_opening) {
    _renderState.stageWeather = true;
    const _stageLoop = now => {
      _renderState.weatherFx.tick(now);
      if (II.scene.tickAtmosphere) II.scene.tickAtmosphere(battleAtmosphereOpts);
      II.battleRender.drawStage(_renderState);
      _stageRaf = requestAnimationFrame(_stageLoop);
    };
    _stageRaf = requestAnimationFrame(_stageLoop);
  }
  try {
    let _rolledOmen = null;
    if (typeof showOmenWheel === 'function' && Math.random() < _omenWheelUiChance) {
      _rolledOmen = await showOmenWheel({ stage: _omenStage });
    } else {
      if (typeof showNoAuguryModal === 'function') {
        await showNoAuguryModal(_auguryGenForMsg, { stage: _omenStage });
      }
      _rolledOmen = { id: OMEN_NO_UI_ID, mods: {}, starting: {}, oneShot: {} };
    }
    if (!_rolledOmen && typeof showOmenWheel === 'function') {
      _rolledOmen = await showOmenWheel({ stage: _omenStage });
    }
    if (!_rolledOmen) throw new Error('omen unavailable');
    _rolledOmen = II.omens.forBattle(_rolledOmen, _omenStage);

    if (_rolledOmen.id === OMEN_NO_UI_ID) {
      window._battleOmen = null;
      omenMods = {};
      omenStarting = {};
      omenOneShot = {};
      window._omenFreeReformAvailable = false;
      if (typeof clearBattleOmenHud === 'function') clearBattleOmenHud();
    } else {
      window._battleOmen = { id: _rolledOmen.id, appliedAt: 0 };
      omenMods = Object.assign({}, _rolledOmen.mods || {});
      omenStarting = Object.assign({}, _rolledOmen.starting || {});
      omenOneShot = Object.assign({}, _rolledOmen.oneShot || {});
      if (_rolledOmen.label) _rtsOmen = { label: _rolledOmen.label, iconClass: _rolledOmen.iconClass, severity: _rolledOmen.severity, effects: II.omens.effects(_rolledOmen) };
      window._omenFreeReformAvailable = !!omenOneShot.freeReform;
      if (typeof renderBattleOmenHud === 'function') renderBattleOmenHud(_rolledOmen);
    }
  } catch (_owErr) {
    window._battleOmen = null;
    omenMods = {};
    omenStarting = {};
    omenOneShot = {};
    window._omenFreeReformAvailable = false;
  }
  if (_stageRaf) cancelAnimationFrame(_stageRaf);   // the battle's own loop draws from here
  _renderState.stageWeather = false;
  // The omen turns the weather (battle-weather.md §5: its sky, BATTLE_OMEN_SKIES, pushes the rolled
  // one its way); the fight is under the combined weather — the terrain's modifiers with its on top.
  battleWeather = II.weather.combine(battleWeatherRolled, _omenSkyOf((window._battleOmen && window._battleOmen.id) || 'none'), { arid: _battleArid });
  // what the omen made of the sky stays over the town for the rest of the turn: the map, the auto-resolve and the AI see it too (campaign-weather.md §4)
  if (!window._sandboxTerrain) II.weather.keep(battleContext.weatherAt || defenderRegion, battleWeather);
  const battleWeatherMods = II.weather.mods(battleWeather, terrainType);
  // What the fight kicks up (§9b, §9e): the ground under the weather now (the omen's turn's — an
  // omen that clears the sky leaves it wet) — mud in the wet, snow where it lies or falls, sand in a
  // sandstorm, dust else; more of it in heat, mud and a sandstorm (WEATHER_LOOKS dust, mud).
  const _kickLook = II.weather.groundLook(battleWeatherRolled, battleWeather).look;
  const _kick = _kickLook.wet ? 'mud' : (battleSnow >= 0.3 || _kickLook.snow) ? 'snow' : _kickLook.drift ? 'sand' : 'dust';
  const _kickRate = Math.max(_kickLook.dust || 1, _kickLook.mud || 1, _kick === 'snow' ? 1.6 : 1);
  // Mud and snow churn under the fight and take the tracks of whoever moves (stampTrample's mud).
  const _churn = _kick === 'mud' || _kick === 'snow';
  const _trampleMud = _kickLook.mud || (_kick === 'snow' ? 1.8 : 1);
  const battleFieldName = battleTerrainName + (battleSeason ? ' · ' + battleSeason : '') + ' · ' + II.weather.label(battleWeather);
  // The weather drawn turns too, if the camp's sign didn't turn it already (the wheel, a skip); the
  // ground follows it in from the field's taking (_tickGroundFade).
  _renderState.weatherFx.turnTo(battleWeather, 2500);
  _groundTo = _groundFor(battleWeather);
  if (_groundTo && !_rtsField && !_storm) II.scene.prebake(_groundOptsOf(_groundTo));
  _renderState.noClouds = false;   // the battle draws the clouds with the field again

  if (_storm) {
    // What each side brings to its storm: its start, as a field battle's (discipline, politics, missions, treasury, the
    // generals' morale skills); its blows (its general's, the other's Iron Wall, the treasury's or the AI's boost); and what
    // the storm's nerve reads of its general (siege-sim.js). A storm from the walls names the lead attacker's general. A nerve
    // floor holds the walls only: nothing else ends an assault so surely as its nerve (combat-rebalance.md §10).
    const _stormSides = () => {
      const gen0 = battleContext.defence && battleContext.defence.storm && 'lead' in battleContext.defence ? (G.generals[battleContext.defence.lead] || null) : battleGen;
      const gen1 = _defenderHosts.map(h => armyGeneral(h)).find(Boolean) || (regionOwnedByPlayer(defenderRegion) && typeof getGeneralAtRegion === 'function' ? getGeneralAtRegion(defenderRegion.id) : null);
      const here = _pendingBattleArmy ? (_pendingBattleArmy.locationId || attackerRegion.id) : attackerRegion.id;
      const m0 = generalBattleModsForBattle(gen0, here, !regionOwnedByPlayer(attackerRegion)), m1 = generalBattleModsForBattle(gen1, defenderRegion.id, !regionOwnedByPlayer(defenderRegion));
      const realm = (r, gen) => regionOwnedByPlayer(r) ? _battleTreasurySnap.attackMult : (typeof _aiCombatBoost === 'function' ? _aiCombatBoost(r.owner, gen) : 1);
      const side = (r, fid, gen, foeGen, m, foe, rid) => ({
        start: II.battleMorale.sideStart({ region: r, statsFid: fid, gen, enemyGen: foeGen, missionRegionId: rid, treasuryMult: _battleTreasurySnap.moraleMult }),
        deal: m.dealMult * foe.takeMult * realm(r, gen),
        floor: m.moraleFloor, rally: m.cohortRallies > 0, expert: m.terrainPenaltyCancel,
        restore: (m.recoveryPerSec > 0 ? 0.25 : 0) + (m.recoveryMult > 1 ? 0.1 : 0),   // nerve a second (Living Legend, Disciplinarian)
      });
      return { a: Object.assign(side(attackerRegion, _atkStatsFid, gen0, gen1, m0, m1, here), { floor: 0 }), d: side(defenderRegion, _defStatsFid, gen1, gen0, m1, m0, defenderRegion.id) };
    };
    return II.siegeBattle.run({ ctx, canvas, width: battleW, height: battleH, renderState: _renderState, area: _battleAreaEl, sides: _stormSides(),
      opening: _opening, version: thisBattleId, isCurrent: () => battleVersion === thisBattleId, defending: !!battleContext.defence,
      atk: { fid: _atkArtFid, statsFid: _atkStatsFid, name: _atkName, roster: _atkRoster() },
      def: { fid: _defArtFid, statsFid: _defStatsFid, name: _defName, roster: _defRoster() },
      omen: window._battleOmen, weather: battleWeather, storm: battleContext.storm, siege: _siegeCtx,
      light: battleLight, forcedLight: _forcedLight, omenSky: _omenSkyOf((window._battleOmen && window._battleOmen.id) || 'none'),
      atmosphereOpts: battleAtmosphereOpts, refit: () => { _rs = fitBattleCanvas(canvas, battleW, battleH); _renderState.renderScale = _rs; return _rs; },
      // Pull out before the order: nothing fought, nothing recorded, the siege as it stood. The armies have had
      // their move all the same (their target cleared), so the omen can't be rolled again this turn.
      withdraw: () => {
        const aid = window._pendingArmyBattleId, lead = aid && G.armies && G.armies[aid];
        ((lead && lead._combinedParticipants) || [aid]).forEach(id => { const a = G.armies && G.armies[id]; if (a) delete a._attackTarget; });
        if (lead) { delete lead._combinedParticipants; delete lead._combinedFigureMap; if (II.aboard) II.aboard.back(lead); }
        window._pendingArmyBattleId = null;
      },
      // the storm decided: its men as the field's would be at its end — each his unit's, alive or not
      // (a horseman fought on foot still a horseman) — the result applied as a field battle's, its card
      finish: r => {
        const stand = f => ({ alive: II.siegeSim.alive(f), routed: false, type: f.arm || f.type, special: f.was || f.special || null,
          parentUnitId: f.unitId || null, garrisonSpecial: f.garrisonSpecial || null });
        const sides = list => { const s = list.map(stand); return { inf: s.filter(u => u.type === 'heavy' || u.type === 'light'), cav: s.filter(u => u.type === 'cav'), arc: s.filter(u => u.type === 'arc') }; };
        const A = sides(r.figs.a), D = sides(r.figs.d), left = l => l.filter(u => u.alive).length;
        window.attackerInfantry = A.inf; window.attackerCavalry = A.cav; window.attackerArchers = A.arc;
        window.defenderInfantry = D.inf; window.defenderCavalry = D.cav; window.defenderArchers = D.arc;
        if (!battleContext.defence) _recordBattle(r.win);   // (a defence's: live-defence.js)
        _settleResult(r.win, r.pulledOut);
        if (r.pulledOut && !battleContext.defence) {
          actions.retreatToll();
          log('Pulled out of the storm of ' + defenderRegion.name + '. The fallen are lost.', 'wa');
        }
        checkWinCondition();
        updateFactionList();
        // (the honour's words the player's: holding the walls, by your men and your win)
        const held = !!battleContext.defence, mine = held ? D : A, won = held ? !r.win : r.win;
        const start = held ? r.figs.d.length : r.figs.a.length, lost = start ? 1 - (left(mine.inf) + left(mine.cav) + left(mine.arc)) / start : 0;
        showBattleResultCard({
          attackerWon: r.win, attackerName: _atkName, defenderName: _defName, attackerOwner: _atkVisualFid, defenderOwner: _defVisualFid,
          playerIsAttacker: regionOwnedByPlayer(attackerRegion),
          atkInfLost: A.inf.length - left(A.inf), atkCavLost: A.cav.length - left(A.cav), atkArcLost: A.arc.length - left(A.arc),
          atkInfLeft: left(A.inf), atkCavLeft: left(A.cav), atkArcLeft: left(A.arc),
          defInfLost: D.inf.length - left(D.inf), defCavLost: D.cav.length - left(D.cav), defArcLost: D.arc.length - left(D.arc),
          defInfLeft: left(D.inf), defCavLeft: left(D.cav), defArcLeft: left(D.arc),
          atkMorale: r.morale.a, defMorale: r.morale.d,
          honor: won ? (lost < 0.2 ? 'Decisive Victory' : lost < 0.4 ? 'Hard-Won Victory' : 'Pyrrhic Victory') : lost > 0.75 ? 'Crushing Defeat' : 'Defeat',
          contextLine: defenderRegion.name + '   ·   ' + r.why,
          defenderRegionName: defenderRegion.name,
          retaken: r.win && !held && !!II.settlement && II.settlement.isReconquest(defenderRegion),
        });
      } });
  }
  window._battleAttackerFaction = _atkStatsFid; // combat / perk identity for attacker
  // Pause state — declared here so the onclick closure can close over it
  let battlePaused = false;
  // Reset + wire pause button each battle
  { const pb = document.getElementById('bcmd-pause');
    if (pb) {
      pb.onclick = () => {
        if (battlePhase === 'over') return;
        battlePaused = !battlePaused;
        pb.textContent = battlePaused ? 'Resume' : 'Pause';
        pb.classList.toggle('is-on', battlePaused);
        II.battle.hud.paused(battlePaused);
      };
    }
  }
  // Wire "Order the Charge!" overlay button — visible only during pre-battle
  { const cb = document.getElementById('battle-charge-btn');
    if (cb) {
      cb.hidden = false;
      cb.setAttribute('data-audio', II.audio.chargeCue(_atkStatsFid));   // your people's charge horn (you sit in a), for the click and the key alike
      cb.onclick = () => {
        battlePhase = 'advancing';
        frameTick   = 0;
        cb.hidden = true;
        // The advance: the tramp again; the battle's own sound waits for the lines to meet.
        II.audio.stopBed('preBattle');
        II.audio.bed('march');
      };
    }
  }

  // ── Battle-scope state ──────────────────────────────────────────────────
  // Hoisted to window.* in the 2026-05 cleanup so sibling files (battle-vfx.js
  // etc.) can read/write the same arrays. Each startBattle call REINITIALISES
  // these — no leak between battles. References inside this file stay as bare
  // names (`callouts.push(...)`) because they resolve to window.* via the
  // global lookup chain. Particles live in battle-vfx.js's own pool (Phase 3).
  II.battle.vfx.reset();       // particle pool, impacts, pila, shake (battle-vfx.js)
  window.battleLog  = [];
  window.callouts   = [];
  let retreatArmed = false;
  let retreatTimer = 0;
  window.battleFlags = { joined:false, breaking:false, wavering:false, flankingTriggered:false };
  window.killCount = { attacker:0, defender:0 };
  const battleStartTime = Date.now();
  window.arrows = [];          // arrow projectiles in flight
  /** Bias exponent for front-rank casualty selection (higher = more spread to rear ranks). */
  window.BATTLE_FRONT_RANK_BIAS_EXP = 2.6;
  let advancingVolleyFired = false;  // ensures only one pre-battle volley
  // Hoist function args so sibling files (battle-vfx.js, ...) can read them.
  // Names match the function parameters; inside startBattle, the bare name
  // `attackerRegion` resolves to the parameter (closer scope wins). In an
  // extracted top-level function, the same bare name resolves to window.*.
  window.attackerRegion = attackerRegion;
  window.defenderRegion = defenderRegion;

  // ── VFX/projectile helpers moved to battle-vfx.js (2026-05 cleanup) ──────
  // pushLog, pushCallout, pushParticles, _pickFrontRankTargetForVolley,
  // launchArrow, fireVolley now live as top-level functions there. References
  // throughout startBattle continue to work because top-level functions are
  // globals; the closures they used (callouts, arrows, battleLog,
  // unit arrays, attackerRegion, defenderRegion, _battleTreasurySnap,
  // BATTLE_FRONT_RANK_BIAS_EXP) were hoisted to window.* above.

  updateBattleHUD();
  updateTopbar();

  configureBattleSpawn({
    battleW,
    battleH: _fieldViewH,
    fieldTop: BATTLE_FIELD_TOP,
    fieldBottom: BATTLE_FIELD_BOTTOM,
    fieldH: BATTLE_FIELD_H,
    spriteZoom: 2.0,
    atkStatsFid: _atkStatsFid,
    defStatsFid: _defStatsFid,
    attackerRegion,
    defenderRegion,
    attackerColor,
    defenderColor,
    attackerCavColor,
    defenderCavColor,
    styleFid: { a: _atkArtFid, d: _defArtFid },
  });

  const BATTLE_CALLOUT_Y = battleFieldY01(0.44);

  const CC = (typeof COMBAT_CONSTANTS !== 'undefined') ? COMBAT_CONSTANTS : {
    defenceVsAttackWeight: 0.5,
    armourCapPct: 80,
    moraleHitPerSwing: 4,
    moraleFigureScaleBase: 3,
    chargeRequiresFreshGap: 60,
  };
  const FIGS_PER_UNIT = (typeof UNIT_FIGURE_SCALE !== 'undefined' && Number(UNIT_FIGURE_SCALE) > 0)
    ? Number(UNIT_FIGURE_SCALE)
    : 10;

  // Spawn units — capped to avoid performance issues.
  // CITY-AS-REGION: attackerRegion and defenderRegion are city-regions, each
  // with its own troops/cavalry/archers. No aggregate vs capital distinction
  // is needed — there's nothing to aggregate. The previous dual-source bug
  // is structurally impossible now because there's only one source of truth.
  const _missionBuffRegionId = _pendingBattleArmy
    ? (_pendingBattleArmy.locationId || attackerRegion.id)
    : attackerRegion.id;

  // Who is left of a side: its dead are gone; its fled come back if it won the day, and are lost if it
  // didn't — but those still standing when it ended (a retreat's, a beaten army's) got away.
  function _leftOf(u, won) { return u.alive && (won || !u.routed || u._withdrew); }
  function _splitDefenderSurvivors(cls, survivorUnits) {
    const regStart = _defRegionStart[cls] || 0;
    const hostStart = _defHostStart[cls] || 0;
    const totalStart = regStart + hostStart;
    const surv = Math.min(totalStart, Math.max(0, Number(survivorUnits) || 0));
    if (!totalStart || !hostStart) return { region: Math.min(regStart, surv), host: 0 };
    let host = Math.min(hostStart, Math.round(surv * hostStart / totalStart));
    let region = Math.min(regStart, surv - host);
    const gap = surv - host - region;
    if (gap > 0) host = Math.min(hostStart, host + gap);
    return { region, host };
  }
  function _trimArmyClassToSurvivors(army, cls, startCount, survivorCount) {
    const loss = Math.max(0, (startCount || 0) - Math.max(0, survivorCount || 0));
    if (loss <= 0) return;
    if (typeof removeUnitsByCount === 'function') removeUnitsByCount(army, cls, loss, { tierPriority: 'high' });
    else {
      if (cls === 'heavy') army.troops = Math.max(0, (army.troops || 0) - loss);
      else if (cls === 'light') army.lightInf = Math.max(0, (army.lightInf || 0) - loss);
      else if (cls === 'cav') army.cavalry = Math.max(0, (army.cavalry || 0) - loss);
      else if (cls === 'arc') army.archers = Math.max(0, (army.archers || 0) - loss);
    }
  }
  function _resolveDefenderHostBattle(conquered, won) {
    // A people's specials first, unit by unit (armies-special.js); the classes' men after, as ever.
    const _plainLeft = (list, type) => list.filter(u => _leftOf(u, won) && !u.parentUnitId && (!type || u.type === type)).length;
    II.armies.fieldDefenceSpecialsBack([...defenderInfantry, ...defenderCavalry, ...defenderArchers].filter(u => u.parentUnitId),
      _defenderHosts, conquered ? null : defenderRegion, _defFigs.map, won);
    const surv = {
      heavy: _figuresToUnits(_plainLeft(defenderInfantry, 'heavy') * _defFigs.scale.heavy, 0),
      light: _figuresToUnits(_plainLeft(defenderInfantry, 'light') * _defFigs.scale.light, 0),
      cav: _figuresToUnits(_plainLeft(defenderCavalry) * _defFigs.scale.cav, 0),
      arc: _figuresToUnits(_plainLeft(defenderArchers) * _defFigs.scale.arc, 0),
    };
    const sh = {
      heavy: _splitDefenderSurvivors('heavy', surv.heavy),
      light: _splitDefenderSurvivors('light', surv.light),
      cav: _splitDefenderSurvivors('cav', surv.cav),
      arc: _splitDefenderSurvivors('arc', surv.arc),
    };
    if (!conquered) {
      defenderRegion.troops = sh.heavy.region;
      defenderRegion.lightInf = sh.light.region;
      defenderRegion.cavalry = sh.cav.region;
      defenderRegion.archers = sh.arc.region;
    }
    // Spread the aggregate host survivors back across the individual hosts, per
    // class, proportional to each host's starting size — last host absorbs the
    // rounding drift so the total is exact.
    ['heavy', 'light', 'cav', 'arc'].forEach(cls => {
      const totalStart = _defHostStart[cls];
      const toGive = sh[cls].host;
      let given = 0;
      _defHostStarts.forEach((h, idx) => {
        let s;
        if (totalStart <= 0) s = 0;
        else if (idx === _defHostStarts.length - 1) s = Math.max(0, toGive - given);
        else s = Math.round(toGive * h[cls] / totalStart);
        s = Math.min(h[cls], Math.max(0, s));
        h['_surv_' + cls] = s;
        given += s;
      });
    });
    _defHostStarts.forEach(h => {
      const host = h.army;
      _trimArmyClassToSurvivors(host, 'heavy', h.heavy, h._surv_heavy || 0);
      _trimArmyClassToSurvivors(host, 'light', h.light, h._surv_light || 0);
      _trimArmyClassToSurvivors(host, 'cav',   h.cav,   h._surv_cav || 0);
      _trimArmyClassToSurvivors(host, 'arc',   h.arc,   h._surv_arc || 0);
      if (typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(host);
      if (typeof ensureArmyTierComposition === 'function') ensureArmyTierComposition(host);
      const alive = (host.troops || 0) + (host.lightInf || 0) + (host.cavalry || 0) + (host.archers || 0);
      const gen = typeof armyGeneral === 'function' ? armyGeneral(host) : null;
      if (alive <= 0) {
        // (an AI commander goes with his host; the player's, holding the walls, is there to be appointed again)
        if (gen) { gen.armyId = null; if (gen.faction) delete G.generals[gen.id]; else log(gen.name + "'s army was destroyed defending " + defenderRegion.name + '.', 'wa'); }
        delete G.armies[host.id];
        return;
      }
      // (those that came from next door are home already: armies-support.js)
      if (conquered && String(host.locationId) === String(defenderRegion.id)) {
        const retreatTo = adj(defenderRegion.id).find(id => {
          const r = R(id);
          return r && r.owner === host.faction;
        });
        if (retreatTo) {
          host.locationId = retreatTo;
          host.homeRegionId = retreatTo;
          if (gen) gen.homeRegionId = retreatTo;
          const dest = R(retreatTo);
          log((gen ? gen.name + "'s army" : fac(host.faction).name + ' army') +
            ' withdraws to ' + (dest ? dest.name : 'friendly territory') + '.', 'wa');
        } else {
          if (gen) { gen.armyId = null; delete G.generals[gen.id]; }
          delete G.armies[host.id];
          log(fac(host.faction).name + ' army is destroyed at ' + defenderRegion.name + '.', 'ba');
        }
      }
    });
  }


  // Every block's place depends on the others (archers stand behind the infantry's
  // real depth), so the deploy planner needs all the counts before the first spawn.
  II.battleSpawn.setForceTotals(_forceTotals, _battleView.wing);

  // Unit arrays hoisted to window in the 2026-05 cleanup so battle-vfx.js
  // (volley/arrow handling) can read them without closure access. Bare-name
  // references inside this file continue to work via the implicit global
  // lookup, since startBattle no longer declares a shadowing `const`.
  window.attackerInfantry = [];
  window.attackerCavalry  = [];
  window.attackerArchers  = [];
  // individual-units PR 4c+4d: at end-of-battle, bucket survivors and routed
  // figures by parentUnitId. Returned shape is passed to resolveArmyBattle:
  //   { survivorsByUnitId: { 'u_4821': 2, 'u_4822': 0, ... },
  //     routedUnitIds:     ['u_4830', ...] }
  // A unit with zero survivors is destroyed (removed from army.units).
  // A unit whose any figure routed is flagged for the xpRoutedShare multiplier.
  // A battle's result applied (the field's, a storm's): the city taken (or relieved, or held), the garrison's
  // and its hosts' losses, the attacking army's survivors by unit, the stats, the settlement asked — from the
  // sides' figures as they end (attacker/defender Infantry, Cavalry, Archers).
  function _settleResult(attackerWon, retreated) {
    const survivingInfantry = attackerInfantry.filter(u => _leftOf(u, attackerWon)).length;
    const survivingCavalry  = attackerCavalry.filter(u => _leftOf(u, attackerWon)).length;

    const survivingArchers  = attackerArchers.filter(u => _leftOf(u, attackerWon)).length;
    if (battleContext.defence && II.liveDefence) {
      // A town of yours defended (live-defence.js). The field: you in the attacker's seat, the attackers' losses
      // on their hosts here. A storm: its sides true — your armies' and the garrison's here. The rest there,
      // the town held or taken.
      _resolveDefenderHostBattle(false, !attackerWon);
      const _held = battleContext.defence.storm ? !attackerWon : attackerWon;
      if (_held) G.stats.battlesWon++; else G.stats.battlesLost++;
      II.liveDefence.settle(battleContext.defence, _held, _computeUnitAttribution([attackerInfantry, attackerCavalry, attackerArchers], attackerWon),
        _battleFacts(attackerWon, battleContext.defence.storm ? 'd' : 'a'));   // the reactions' (you sit in the attacker's seat on the field)
      return;
    }
    const _relief = battleContext.relief || null;
    if (attackerWon && _relief) {
      // A relief (siege.js relieve): the besiegers beaten before the walls — nothing taken; the
      // garrison's survivors back in the city, the siege lifted, the army into the city.
      _resolveDefenderHostBattle(false, false);
      G.stats.battlesWon++;
      if (typeof recordMilestoneOnce === 'function') recordMilestoneOnce('firstVictory', 'First victory in the field', 3);
      const _attrib = _computeUnitAttribution([attackerInfantry, attackerCavalry, attackerArchers], true);
      II.siege.reliefDone(_relief, true, _attrib.survivorsByUnitId);
      if (window._pendingArmyBattleId) {
        const _pid = window._pendingArmyBattleId;
        window._pendingArmyBattleId = null;
        window.resolveArmyBattle(_pid, _figuresToUnits(survivingInfantry, 0), _figuresToUnits(survivingCavalry, 0), true, _attrib);
      }
    } else if (attackerWon) {
      // CITY-AS-REGION: defenderRegion and attackerRegion are city-regions.
      // The battle is between two cities. Survivors land in the conquered
      // city (defender) and reduce the home city (attacker).
      const _survI = _figuresToUnits(survivingInfantry, 1);
      const _survC = _figuresToUnits(survivingCavalry, 0);
      const _survA = _figuresToUnits(survivingArchers, 0);
      const _prevDefOwner = defenderRegion.owner;
      if (_defenderHosts.length) {
        if (!window._captureCleanupSkipArmyIds) window._captureCleanupSkipArmyIds = {};
        _defenderHosts.forEach(h => { window._captureCleanupSkipArmyIds[h.id] = true; });
      }

      // ── Defender city: flips to Rome, gets occupying garrison ──
      // Routed through actions.captureRegion (centralizes ownership
      // mutations; lets future hooks like citizenship reforms slot in).
      if (typeof actions !== 'undefined' && actions.captureRegion) {
        actions.captureRegion(defenderRegion.id, II.utils.playerKey());
      } else {
        setTownOwner(defenderRegion.id, II.utils.playerKey());
      }
      const _tok = (typeof CONQUEST_CONSTANTS !== 'undefined' && CONQUEST_CONSTANTS.tokenOccupation)
        ? CONQUEST_CONSTANTS.tokenOccupation
        : { troops: 1, cavalry: 0, archers: 0 };
      defenderRegion.troops  = _tok.troops;
      defenderRegion.cavalry = _tok.cavalry;
      defenderRegion.archers = _tok.archers;
      defenderRegion.lightInf = 0;
      _resolveDefenderHostBattle(true, false);
      if (_defenderHosts.length && window._captureCleanupSkipArmyIds) {
        _defenderHosts.forEach(h => { delete window._captureCleanupSkipArmyIds[h.id]; });
      }

      // ── Attacker city: takes its losses ──
      // For region attacks: the city fought, the city takes the loss.
      // For army attacks: resolveArmyBattle handles army state separately.
      if (!_isArmyAttack) {
        attackerRegion.troops  = _survI;
        attackerRegion.cavalry = _survC;
        attackerRegion.archers = _survA;
      }

      G.stats.battlesWon++;
      G.stats.regionsConquered++;
      if (typeof recordMilestoneOnce === 'function') recordMilestoneOnce('firstVictory', 'First victory in the field', 3);   // L3 chronicle
      // Mission counters: per-region win + blessed-omen win + peace-streak reset.
      if (typeof recordMissionBattleWin === 'function') recordMissionBattleWin(defenderRegion.id);
      try {
        const _bo = window._battleOmen && window._battleOmen.id;
        const _OM = (typeof OMENS !== 'undefined') ? OMENS : (window.OMENS || {});
        if (_bo && _OM[_bo] && _OM[_bo].severity === 'good'
            && typeof bumpMissionCounter === 'function') {
          bumpMissionCounter('favourableOmenWins', 1);
        }
      } catch (e) {}
      if (typeof queuePlayerSettlement === 'function') {
        queuePlayerSettlement(defenderRegion.id, _prevDefOwner, {
          armyId: window._pendingArmyBattleId || null,
          siege: battleContext,
        });
      } else if (typeof actions !== 'undefined' && actions.applySettlementPolicy) {
        actions.applySettlementPolicy(defenderRegion.id, 'occupy', {});
      }
      log(`${fac(II.utils.playerKey()).name} captures ${defenderRegion.name}!`, 'go');
      // Diplomatic memory: the faction that just lost a city grows hostile
      if (_prevDefOwner !== II.utils.playerKey() && _prevDefOwner !== 'neutral') {
        const _prevOwner = _prevDefOwner;
        if (G.aiRel[_prevOwner] !== undefined) {
          G.aiRel[_prevOwner] = Math.max(-100, G.aiRel[_prevOwner] - 15);
          log(FACTION_DATA[_prevOwner]?.name + ' relations drop from conquest.', 'wa');
        }
      }
      // Award XP + resolve army battle if this was an army attack
      if (window._pendingArmyBattleId) {
        const _pid = window._pendingArmyBattleId;
        window._pendingArmyBattleId = null;
        const _attrib = _computeUnitAttribution([attackerInfantry, attackerCavalry, attackerArchers], true);
        window.resolveArmyBattle(_pid, _figuresToUnits(survivingInfantry, 0), _figuresToUnits(survivingCavalry, 0), true, _attrib);
      }
      if (!_isArmyAttack) {
        const _gl = getGeneralAtRegion(attackerRegion.id);
        if (_gl && awardGeneralXP(_gl, true)) {   // (no chime: the result card sounds the moment, H11)
          log(_gl.name + ' reaches level ' + _gl.level + '! Open the army bar to choose a skill. ⬆', 'ev');
        }
      }
    } else {
      // Repulsed — attacker city takes losses.
      //   Region attack: write losses directly to attackerRegion.
      //   Army attack: resolveArmyBattle handles it; skip here.
      const _survI = _figuresToUnits(survivingInfantry, 1);
      const _survC = _figuresToUnits(survivingCavalry, 0);
      const _survA = _figuresToUnits(survivingArchers, 0);
      if (!_isArmyAttack) {
        attackerRegion.troops  = _survI;
        attackerRegion.cavalry = _survC;
        attackerRegion.archers = _survA;
      }
      _resolveDefenderHostBattle(false, true);
      if (!_unfought) G.stats.battlesLost++;
      if (!_relief && !retreated) log(`Repulsed from ${defenderRegion.name}. The men need rest.`, 'wa');
      // Army takes losses on defeat too
      if (window._pendingArmyBattleId) {
        const _pid = window._pendingArmyBattleId;
        window._pendingArmyBattleId = null;
        const _attrib = _computeUnitAttribution([attackerInfantry, attackerCavalry, attackerArchers], false);
        if (_unfought) _attrib.noFight = true;   // (resolveArmyBattle: no experience)
        if (_relief) II.siege.reliefDone(_relief, false, _attrib.survivorsByUnitId);
        window.resolveArmyBattle(_pid, _figuresToUnits(survivingInfantry, 0), _figuresToUnits(survivingCavalry, 0), false, _attrib);
      } else {
        // Region battle (no army) — clear stale army id
        window._pendingArmyBattleId = null;
        {
          const _gl = !_unfought && getGeneralAtRegion(attackerRegion.id);
          if (_gl && awardGeneralXP(_gl, false)) {   // (no chime: the result card sounds the moment, H11)
            log(_gl.name + ' reaches level ' + _gl.level + '! Open the army bar to choose a skill. ⬆', 'ev');
          }
        }
      }
    }
  }
  // The field's battle over: the record, the wounded, the AI's memory, a pursuit, the settlement. Once, however it ended.
  function _applyResult(attackerWon, retreated) {
    if (resultsApplied) return;
    resultsApplied = true;
    if (!battleContext.defence && !_unfought) _recordBattle(attackerWon);   // (a defence's: live-defence.js, the right way round)
    // Engine v2: a general wounded leading the line heals; his army holds some turns (generals.js).
    [['a', battleGen], ['d', _defBattleGen]].forEach(([sd, gen]) => {
      if (gen && II.battleSim.generalWounded(sd)) actions.woundGeneral(gen.id, BATTLE_SIM_V2.general.wound.turns);
    });
    // ai-decision-smarts Pillar B reactive defense: a repelled player assault
    // is remembered by the AI city → it re-garrisons harder next AI turns.
    if (!attackerWon && defenderRegion && defenderRegion.owner && defenderRegion.owner !== II.utils.playerKey()
        && typeof G !== 'undefined' && G) {
      defenderRegion._aiAssaultTurn = G.turn || 1;
    }
    // tact_t3c: pursuit — 30% of surviving defenders caught and killed in forest/hill.
    const _gm = typeof generalBattleModsForBattle === 'function'
      ? generalBattleModsForBattle(battleGen, _missionBuffRegionId)
      : generalBattleMods(attackerRegion.id);
    if (_gm.mountainBonus && attackerWon && (terrainType === 'forest' || terrainType === 'hill')) {
      [...defenderInfantry, ...defenderCavalry, ...defenderArchers].forEach(u => {
        if (u.alive && _battleRng() < 0.30) u.alive = false;   // (the battle's seed, X9; a plain mark: markUnitDead's scar and blood for every one at once dropped frames)
      });
    }
    if (_defSkills.mountainBonus && !attackerWon && (terrainType === 'forest' || terrainType === 'hill')) {
      [...attackerInfantry, ...attackerCavalry, ...attackerArchers].forEach(u => {
        if (u.alive && _battleRng() < 0.30) u.alive = false;
      });
    }
    _settleResult(attackerWon, retreated);
    checkWinCondition();
    updateFactionList();
  }
  function _computeUnitAttribution(figureLists, won) {
    const survivorsByUnitId = {};
    const routedUnitIds = new Set();
    figureLists.forEach(list => {
      if (!Array.isArray(list)) return;
      list.forEach(f => {
        if (!f || !f.parentUnitId) return;
        if (_leftOf(f, won)) {
          survivorsByUnitId[f.parentUnitId] = (survivorsByUnitId[f.parentUnitId] || 0) + 1;
        }
        if (f.routed) routedUnitIds.add(f.parentUnitId);
      });
    });
    return { survivorsByUnitId, routedUnitIds: Array.from(routedUnitIds) };
  }

  // A hired unit fights with its troop tree (spriteFaction) and its band's edge, and wears its
  // band's kit (look).
  const _mercArt = m => m && m.isMerc ? (m.look || m.spriteFaction || null) : null;
  const _mercStats = m => m && m.isMerc ? (m.spriteFaction || null) : null;
  for (let hi = 0; hi < numAtkHeavy; hi++) {
    const meta0 = _nextAtkMeta('heavy');
    const meta = Object.assign({}, meta0 || {}, { _gridIdx: hi, _gridTot: totalAtkInfFig });
    attackerInfantry.push(makeInfantryUnit('a', hi, numAtkHeavy, true, _mercArt(meta0), _mercStats(meta0), meta));
    _stampAtkParent(attackerInfantry[attackerInfantry.length - 1], meta);
  }

  let atkLi = 0;
  let remAtkL = totalAtkLightFig;
  if (_figList) {
    while (remAtkL > 0) {
      const meta0 = _nextAtkMeta('light');
      const g = numAtkHeavy + atkLi;
      const meta = Object.assign({}, meta0 || {}, { _gridIdx: g, _gridTot: totalAtkInfFig });
      attackerInfantry.push(makeInfantryUnit('a', atkLi++, totalAtkLightFig, false, _mercArt(meta0), _mercStats(meta0), meta));
      _stampAtkParent(attackerInfantry[attackerInfantry.length - 1], meta);
      remAtkL--;
    }
  } else {
    while (remAtkL > 0) {
      const g = numAtkHeavy + atkLi;
      attackerInfantry.push(makeInfantryUnit('a', atkLi++, totalAtkLightFig, false, null, null, {
        _gridIdx: g,
        _gridTot: totalAtkInfFig,
      }));
      remAtkL--;
    }
  }

  let atkCi = 0;
  let remAtkC = totalAtkCavFig;
  if (_figList) {
    while (remAtkC > 0) {
      const meta = _nextAtkMeta('cav');
      attackerCavalry.push(makeCavalryUnit('a', atkCi++, totalAtkCavFig, _mercArt(meta), _mercStats(meta), meta));
      _stampAtkParent(attackerCavalry[attackerCavalry.length - 1], meta);
      remAtkC--;
    }
  } else {
    while (remAtkC > 0) {
      attackerCavalry.push(makeCavalryUnit('a', atkCi++, totalAtkCavFig, null, null));
      remAtkC--;
    }
  }

  let atkAi = 0;
  let remAtkA = totalAtkArcFig;
  if (_figList) {
    while (remAtkA > 0) {
      const meta = _nextAtkMeta('arc');
      attackerArchers.push(makeArcherUnit('a', atkAi++, totalAtkArcFig, _mercArt(meta), _mercStats(meta), meta));
      _stampAtkParent(attackerArchers[attackerArchers.length - 1], meta);
      remAtkA--;
    }
  } else {
    while (remAtkA > 0) {
      attackerArchers.push(makeArcherUnit('a', atkAi++, totalAtkArcFig, null, null));
      remAtkA--;
    }
  }

  const numAtkLight = totalAtkLightFig;
  const numAtkCav   = totalAtkCavFig;
  const numAtkArc   = totalAtkArcFig;

  const numDefInfFig = numDefHeavy + numDefLight;
  window.defenderInfantry = [
    ...Array.from({ length: numDefHeavy }, (_, i) => makeInfantryUnit('d', i, numDefHeavy, true, null, null, { _gridIdx: i, _gridTot: numDefInfFig })),
    ...Array.from({ length: numDefLight }, (_, i) => makeInfantryUnit('d', i, numDefLight, false, null, null, { _gridIdx: numDefHeavy + i, _gridTot: numDefInfFig })),
  ];
  window.defenderCavalry = Array.from({ length: numDefCav }, (_, i) => makeCavalryUnit('d', i, numDefCav, null, null));
  window.defenderArchers = Array.from({ length: numDefArc }, (_, i) => makeArcherUnit('d', i, numDefArc, null, null));
  // The defence's armies, unit by unit, after its garrison's men: each figure its unit's (parentUnitId), at its
  // rank, or its garrison's special (garrisonSpecial) — what is left of them is written back by unit.
  const _defSpecialAt = { inf: 0, cav: 0, arc: 0 };
  _defSpecials.figs.forEach(m => {
    const foot = m.cls === 'heavy' || m.cls === 'light', k = _defSpecialAt[foot ? 'inf' : m.cls]++, n = foot ? _defSpecialFigs('heavy') + _defSpecialFigs('light') : _defSpecialFigs(m.cls);
    const f = m.cls === 'cav' ? makeCavalryUnit('d', numDefCav + k, numDefCav + n, _mercArt(m), _mercStats(m), m)
      : m.cls === 'arc' ? makeArcherUnit('d', numDefArc + k, numDefArc + n, _mercArt(m), _mercStats(m), m)
      : makeInfantryUnit('d', k, n, m.cls === 'heavy', _mercArt(m), _mercStats(m), Object.assign({ _gridIdx: numDefInfFig + k, _gridTot: numDefInfFig + n }, m));
    f.parentUnitId = m.unitId;
    if (m.garrisonSpecial) f.garrisonSpecial = m.garrisonSpecial;
    (m.cls === 'cav' ? defenderCavalry : m.cls === 'arc' ? defenderArchers : defenderInfantry).push(f);
  });
  // The HUD's rows (battle-hud.js): each class's men, a people's special apart.
  function _hudRows(inf, cav, arc, aliveOnly) {
    const r = { hinf: 0, linf: 0, cav: 0, arc: 0, spec: 0 };
    const add = (list, row) => list.forEach(u => { if (!aliveOnly || u.alive) r[u.special ? 'spec' : row(u)]++; });
    add(inf, u => (u.type === 'heavy' ? 'hinf' : 'linf'));
    add(cav, () => 'cav');
    add(arc, () => 'arc');
    return r;
  }
  const _hudRowStart = { a: _hudRows(attackerInfantry, attackerCavalry, attackerArchers), d: _hudRows(defenderInfantry, defenderCavalry, defenderArchers) };
  // The specials' traits (battle-traits.js) read both sides' men.
  II.battleTraits.begin({ a: [attackerInfantry, attackerCavalry, attackerArchers], d: [defenderInfantry, defenderCavalry, defenderArchers] });
  // tact_t2b / tact_t3b: whether a general springs his ambush (forest or hill only) — engine v2 rolls it below, Battle V3 here.
  const _ambushOdds = gen => {
    const s = (gen && Array.isArray(gen.skills)) ? gen.skills : [];
    return s.includes('tact_t3b') ? 0.75 : s.includes('tact_t2b') ? 0.35 : 0;
  };
  const _ambushRoll = gen => _ambushOdds(gen) > 0 && (terrainType === 'forest' || terrainType === 'hill') && _battleRng() < _ambushOdds(gen);
  // Battle V3 (docs/features/battle-v3.md): with the battle sandbox's Engine V3, the field's men go to it from
  // here, their stats, looks, hired bands and specials as spawned. A field battle only: a storm went to its own
  // engine above; a landing is V3's in 3D and on the turned 2D field (its shore: docs/features/battle-v3-3d.md §9k,
  // battle-v3.md §22c), engine v2's side on.
  if (II.rtsView && II.rtsView.wanted() && (!window._battleNavalInvasion || II.rtsView.takesLanding())) {
    // (out of the camp a field battle's armies march onto the field, battle-rts-march.js — a people drawn up on the line
    // opens there; a landing ends the opening here: the ships are its coming)
    const _rtsMarches = _opening && _openingKind === 'field' && !_opening.drawnUp;
    const _rtsOpening = _opening && _openingKind === 'field' ? _opening : null;
    if (_opening && !_rtsOpening) II.battleMarch.end(_opening);
    if (_rite3d) _rite3d.weather = battleWeather;   // (heard from the cut: omen-3d.js)
    else II.audio.weather(battleWeather);             // the sky's own sound, as engine v2's field below (leaving: battle-rts-view.js _silence)
    // The battle's numbers from the game (battle-rts.js _mods): each side's morale start (as engine v2's, below),
    // what its general (and the attacker's omen) makes of its blows and of the blows it takes, the ground's cover
    // for the side defending it, the ground and weather for the horse and the arrows. And (Stage 6, the campaign's
    // link §12) what engine v2 lays on each side's blows and nerve besides: the realm behind it — your treasury's
    // strain, an AI's boost by difficulty and its general —, its people's edge (below), and the ground against the
    // side really attacking where a 2D field has no ground of its own. (Mentality is V3's own, a unit's.)
    const _rtsGen = (g, rid, apart) => (typeof generalBattleModsForBattle === 'function' ? generalBattleModsForBattle(g, rid, apart) : null) || {};
    const _rtsA = _rtsGen(battleGen, _missionBuffRegionId), _rtsD = _rtsGen(_defBattleGen, defenderRegion.id, true);
    const _rtsCover = battleWeatherMods.defDefBonus || 0;
    const _rtsRealm = (r, gen) => (regionOwnedByPlayer(r) ? _battleTreasurySnap.attackMult : (typeof _aiCombatBoost === 'function' ? _aiCombatBoost(r.owner, gen) : 1));
    // The peoples' edges (FACTION_COMBAT_BONUSES, as engine v2 reads them): the side really attacking — Gaul's fury
    // (its blows harder, the blows on it too), Macedon's hammer and anvil (its horse's charge, with horse and heavy
    // foot both on the field) —; the side really defending — Egypt's will (its morale falls slower) —; either side —
    // Parthia's horse, never under 1.2 by the ground (the weather still on it).
    const _rtsEdge = (seat, fid, gm) => {
      const attacks = (seat === 'a') !== _seatsSwapped, inf = seat === 'a' ? attackerInfantry : defenderInfantry, cav = seat === 'a' ? attackerCavalry : defenderCavalry;
      const wm = battleWeatherMods, e = { deal: 1, take: 1, loss: 1, charge: 1, ground: 1, cav: null };
      if (attacks && fid === 'gaul') { e.deal = 1.20; e.take = 1.15; }
      if (attacks && fid === 'macedon' && cav.length > 10 && inf.filter(u => u.type === 'heavy').length > 20) e.charge = 1.55;
      if (!attacks && fid === 'egypt') e.loss = MORALE.fortifiedWillLossMult;
      if (fid === 'parthia') e.cav = Math.max(1.20, wm.cavTerrain != null ? wm.cavTerrain : 1) * (wm.cavWeather != null ? wm.cavWeather : 1);
      if (attacks && !gm.terrainPenaltyCancel) e.ground = wm.attackerAttackMult != null ? wm.attackerAttackMult : 1;
      return e;
    };
    const _rtsEa = _rtsEdge('a', _atkStatsFid, _rtsA), _rtsEd = _rtsEdge('d', _defStatsFid, _rtsD);
    // (§14: a general's other skills, as engine v2 reads them — Cavalry Master's charge folded in below —, the ambush his
    // enemy's general springs, Simple's 20; and the morale the ground, the weather and an omen drain a morale second, a
    // Terrain Expert halving the ground's for his side)
    const _rtsRough = terrainType === 'forest' || terrainType === 'hill';
    // (inspired, assaulted: each block's own nerve lifted by Inspiring Presence, struck by the enemy's Shock Assault;
    // rested: its blocks out of the fight mend, Disciplinarian's — BATTLE_RTS.skills)
    const _rtsSkills = (gm, foe, omenDrain, foeGm) => ({
      floor: gm.moraleFloor || 0, mend: gm.recoveryMult || 1, legend: (gm.recoveryPerSec || 0) > 0, holds: gm.cohortRallies || 0,
      inspired: !!gm.inspiring, assaulted: !!(foeGm && foeGm.defMoraleHit > 0), rested: (gm.recoveryMult || 1) > 1,
      blow: gm.skillDeal || 0,
      shock: gm.cavInstantRoutMoraleDump ? window.BATTLE_RTS.skills.shock : 1, routing: !!gm.dealWhileRouting, grow: !!gm.statsGainPerRound,
      hills: gm.mountainBonus && _rtsRough ? 1.20 : 1, flank: gm.flankBonus || 0, flankCover: !!gm.flankDisrupts,
      ambushed: _ambushRoll(foe) ? 20 : 0,
      drain: ((battleWeatherMods.moraleDrain || 0) * (gm.terrainPenaltyCancel ? 0.5 : 1) + (battleWeatherMods.weatherDrain || 0) + (omenDrain || 0)) * BATTLE_SIM_HZ,
    });
    const _rtsCavMaster = gen => (gen && Array.isArray(gen.skills) && gen.skills.includes('warrior_t2a') ? 1.30 : 1);
    const _rtsMods = {
      a: { start:II.battleMorale.sideStartParts({ region: attackerRegion, statsFid: _atkStatsFid, gen: battleGen, enemyGen: _defBattleGen,
             missionRegionId: _missionBuffRegionId, omen: omenStarting.attackerMorale || 0, treasuryMult: _battleTreasurySnap.moraleMult }).total,
           deal: (_rtsA.dealMult || 1) * (omenMods.dealMult || 1) * _rtsRealm(attackerRegion, battleGen) * _rtsEa.deal, take: (_rtsA.takeMult || 1) * (omenMods.takeMult || 1) * _rtsEa.take,
           cover: _seatsSwapped ? _rtsCover : 0, loss: _rtsEa.loss, charge: _rtsEa.charge * _rtsCavMaster(battleGen) * (omenMods.chargeMult || 1), nerve: omenMods.attackerNerve || 0, arrows: omenMods.arrowDealMult || 1, ground: _rtsEa.ground, cav: _rtsEa.cav,
           ..._rtsSkills(_rtsA, _defBattleGen, omenMods.attackerDrain, _rtsD), holds: (_rtsA.cohortRallies || 0) + (omenOneShot.holdFirst || 0) },
      d: { start: II.battleMorale.sideStartParts({ region: defenderRegion, statsFid: _defStatsFid, gen: _defBattleGen, enemyGen: battleGen,
             omen: omenStarting.defenderMorale || 0, treasuryMult: _battleTreasurySnap.moraleMult }).total,
           deal: (_rtsD.dealMult || 1) * _rtsRealm(defenderRegion, _defBattleGen) * _rtsEd.deal, take: (_rtsD.takeMult || 1) * _rtsEd.take,
           cover: _seatsSwapped ? 0 : _rtsCover, loss: _rtsEd.loss, charge: _rtsEd.charge * _rtsCavMaster(_defBattleGen), nerve: omenMods.defenderNerve || 0, ground: _rtsEd.ground, cav: _rtsEd.cav,
           ..._rtsSkills(_rtsD, battleGen, omenMods.defenderDrain, _rtsA) },
      cav: battleWeatherMods.cavMult != null ? battleWeatherMods.cavMult : 1,
      arrows: battleWeatherMods.arrowAccuracy != null ? battleWeatherMods.arrowAccuracy : 1,
    };
    // (Stage 4: both generals, each Rally's charges — every general one, his skills and the augury more — each
    // side's stratagems as engine v2's: its general's main path, its people, the attacker's augury; each side's
    // formations, its flavour's)
    const _rtsT = BATTLE_SIM_V2.stratagems, _rtsPath = g => (II.battleSim.stratMainPath ? II.battleSim.stratMainPath(g) : null);
    const _rtsStrats = (gen, people, omen) => {
      const om = Object.keys(_rtsT.omen).find(k => omen && omen[k]);
      return [_rtsT.general[_rtsPath(gen)], _rtsT.people[people], om && _rtsT.omen[om]].filter((id, i, l) => id && _rtsT.list[id] && l.indexOf(id) === i);
    };
    // A campaign's battle over (docs/features/battle-v3-campaign-link.md §4): V3's end onto the game's own men
    // (II.rts.writeBack), then what a field battle's end does — the record, the wounded, the AI's memory, a pursuit,
    // the settlement (_applyResult's, which reads engine v2's state) — and the game's result card. `retreated`: you
    // pulled out, a lost battle whose standing men withdraw, with what falling back costs (not a defence's).
    const _rtsHurt = (S, sd) => !!(S.gen && S.gen[sd] && S.gen[sd].wounded);
    // (what the card tells of any Advanced battle, its men written back)
    const _rtsCard = (S, won) => {
      const A = { inf: attackerInfantry, cav: attackerCavalry, arc: attackerArchers }, D = { inf: defenderInfantry, cav: defenderCavalry, arc: defenderArchers };
      const left = (l, w) => l.filter(u => _leftOf(u, w)).length;
      const start = A.inf.length + A.cav.length + A.arc.length;
      const lost = start ? 1 - (left(A.inf, won) + left(A.cav, won) + left(A.arc, won)) / start : 0;
      const nerve = k => { const s = S.army && S.army[k]; return s ? Math.max(0, Math.min(100, 100 * s.value / Math.max(1, s.start))) : 100; };
      return {
        attackerWon: won, attackerName: _atkName, defenderName: _defName, attackerOwner: _atkVisualFid, defenderOwner: _defVisualFid,
        atkInfLost: A.inf.length - left(A.inf, won), atkCavLost: A.cav.length - left(A.cav, won), atkArcLost: A.arc.length - left(A.arc, won),
        atkInfLeft: left(A.inf, won), atkCavLeft: left(A.cav, won), atkArcLeft: left(A.arc, won),
        defInfLost: D.inf.length - left(D.inf, !won), defCavLost: D.cav.length - left(D.cav, !won), defArcLost: D.arc.length - left(D.arc, !won),
        defInfLeft: left(D.inf, !won), defCavLeft: left(D.cav, !won), defArcLeft: left(D.arc, !won),
        atkMorale: nerve('a'), defMorale: nerve('d'),
        honor: won ? (lost < 0.2 ? 'Decisive Victory' : lost < 0.4 ? 'Hard-Won Victory' : 'Pyrrhic Victory') : lost > 0.75 ? 'Crushing Defeat' : 'Defeat',
        contextLine: battleTerrainName + ' · ' + II.weather.label(battleWeather),
        atkWounded: _rtsHurt(S, 'a'), defWounded: _rtsHurt(S, 'd'),
      };
    };
    const _rtsCheer = won => { if (won && typeof SFX !== 'undefined' && SFX.armyCheer) SFX.armyCheer(); };
    let _rtsSettled = false;
    const _rtsFinish = (S, retreated) => {
      if (_rtsSettled) return;
      _rtsSettled = true;
      const won = !retreated && S.winner === 'a';
      II.rts.writeBack(S);
      if (!battleContext.defence && !_unfought) _recordBattle(won);   // (a defence's: live-defence.js, the right way round)
      [['a', battleGen], ['d', _defBattleGen]].forEach(([sd, gen]) => { if (gen && _rtsHurt(S, sd)) actions.woundGeneral(gen.id, BATTLE_SIM_V2.general.wound.turns); });
      if (!won && defenderRegion && defenderRegion.owner && defenderRegion.owner !== II.utils.playerKey()) defenderRegion._aiAssaultTurn = G.turn || 1;
      const _rough = terrainType === 'forest' || terrainType === 'hill';
      const _pursue = lists => lists.forEach(l => l.forEach(u => { if (u.alive && _battleRng() < 0.30) u.alive = false; }));   // (X9; a plain mark, as above)
      if (_rtsA.mountainBonus && won && _rough) _pursue([defenderInfantry, defenderCavalry, defenderArchers]);
      if (_rtsD.mountainBonus && !won && _rough) _pursue([attackerInfantry, attackerCavalry, attackerArchers]);
      _settleResult(won, !!retreated);
      if (retreated && !battleContext.defence) {
        actions.retreatToll();
        log('Retreated from ' + defenderRegion.name + '. The fallen and the fled are lost.', 'wa');
      }
      checkWinCondition();
      updateFactionList();
      window._brcShown = true;
      _rtsCheer(won);
      const card = _rtsCard(S, won);
      showBattleResultCard(Object.assign(card, {
        playerIsAttacker: regionOwnedByPlayer(attackerRegion),
        contextLine: card.contextLine + '   ·   ' + defenderRegion.name,
        defenderRegionName: defenderRegion.name,
        retaken: won && !battleContext.relief && !battleContext.defence && !!II.settlement && II.settlement.isReconquest(defenderRegion),
        relieved: !!battleContext.relief, defended: !!battleContext.defence,
      }));
    };
    // A custom battle over (battle-sandbox.js): its men written back and its card; nothing to settle.
    const _rtsOver = II.rtsView.options.onOver ? S => {
      const won = S.winner === 'a';
      II.rts.writeBack(S);
      _rtsCheer(won);
      II.rtsView.options.onOver(_rtsCard(S, won));
    } : null;
    const _rtsCampaign = !!II.rtsView.options.campaign;
    return II.rtsView.run({
      // (onEnd's second word: you gave up the field in the fight — a retreat, as onRetreat's before the charge)
      onEnd: _rtsCampaign ? (S, quit) => _rtsFinish(S, !!quit) : _rtsOver, onRetreat: _rtsCampaign ? S => { _unfought = !battleContext.defence; _rtsFinish(S, true); } : null,
      // (the ground is the real defender's: a town of yours defended on the field seats you in a)
      holder: _seatsSwapped ? 'a' : 'd',
      canvas, area: _battleAreaEl,
      lists: { a: [attackerInfantry, attackerCavalry, attackerArchers], d: [defenderInfantry, defenderCavalry, defenderArchers] },
      atkArtFid: _atkArtFid, defArtFid: _defArtFid, atkStatsFid: _atkStatsFid, defStatsFid: _defStatsFid,
      names: { a: _atkName, d: _defName }, general: battleGen || null, mods: _rtsMods,
      generals: { a: battleGen || null, d: _defBattleGen || null }, character: _defCharacter,
      rallies: { a: battleGen ? (_rtsA.rallyCharges || 0) + (omenOneShot.rallyFirstClick ? 1 : 0) : 0, d: _defBattleGen ? (_rtsD.rallyCharges || 0) : 0 },
      strats: { a: _rtsStrats(battleGen, _atkStatsFid, omenOneShot), d: _rtsStrats(_defBattleGen, _defStatsFid, null) },
      forms: { a: _formsFor(_atkStatsFid), d: _formsFor(_defStatsFid) },
      sceneOptions: battleSceneOptions, seed: terrainSeed, field: _rtsField,
      omen: _rtsOmen, opening: _rtsOpening, march: { march: { a: _rtsMarches, d: _rtsMarches }, drawnUp: !!(_opening && _opening.drawnUp) },
      isCurrent: () => battleVersion === thisBattleId,
    });
  }
  // A javelin man's one throw (battle-traits.js javelins): an arrow at its weight, its blow × k.
  const _throwJavelin = (from, to, weight, k) => {
    const a = II.battle.launchArrow(from, to);
    // (One throw, as a stratagem's — `weight` of BATTLE_SIM_V2.stratagems.missileWeight; the
    // pace is for what repeats. At its bare weight it struck ten times what an arrow does.)
    a.weight = weight * BATTLE_SIM_V2.stratagems.missileWeight;
    a.dmg *= k;
  };
  if (!regionOwnedByPlayer(defenderRegion)) {
    const _mix = (inf, cav, arc) => ({ heavy: inf.filter(u => u.type === 'heavy').length,
      light: inf.filter(u => u.type !== 'heavy').length, cav: cav.length, arc: arc.length });
    const _doc = II.utils.aiDoctrineFor && II.utils.aiDoctrineFor(defenderRegion.owner);
    const _ai = { side: 'd', fid: _defStatsFid, rng: _battleRng, aggression: _doc ? (_doc.identity || _doc).aggression : null, character: _defCharacter,   // (its identity's: G12, always Steady before)
      own: _mix(defenderInfantry, defenderCavalry, defenderArchers), foe: _mix(attackerInfantry, attackerCavalry, attackerArchers) };
    _defFormation = II.battleSim.aiFormation(_ai);
    _defPlan = II.battleSim.aiPlan(_ai);
  }
  {
    const _formLists = {
      a: { inf: attackerInfantry, arc: attackerArchers, cav: attackerCavalry },
      d: { inf: defenderInfantry, arc: defenderArchers, cav: defenderCavalry },
    };
    II.battleFormation.deploy(_formLists);
    II.battleLine.deploy(_formLists);
    if (_defPlan) II.battleLine.setPlan('d', _defPlan);
    // F6: out of the camp, the armies start in their columns instead (battle-march.js).
    if (_opening) II.battleMarch.begin(_opening, {
      lists: {
        a: { inf: attackerInfantry, arc: attackerArchers, cav: attackerCavalry },
        d: { inf: defenderInfantry, arc: defenderArchers, cav: defenderCavalry },
      },
      W: battleW, H: battleH, enemyMarches: _openingKind !== 'siege' && window._battleLandingSide !== 'd',   // a garrison waits on its walls (from the sea too); a landing you hold is ashore
      // A landing: the column comes off the ships, the men still aboard unseen.
      shore: _openingKind === 'beach' ? II.scene.navalShoreEdge(battleW) : null,
      preShift: { a: II.battleLine.preShift('a'), d: II.battleLine.preShift('d') },
    });
  }
  // The field before the charge — unless the columns are on the road (battle-march.js brings it
  // in at their halt).
  if (!II.battleMarch.marching(_opening)) II.audio.bed('preBattle');
  II.audio.weather(battleWeather);   // the sky the augury left (blizzard, sandstorm: the wind)

  function allUnits()      { return [...attackerInfantry,...defenderInfantry,...attackerCavalry,...defenderCavalry,...attackerArchers,...defenderArchers]; }
  function attackerAlive() { return [...attackerInfantry,...attackerCavalry,...attackerArchers].filter(u => u.alive && !u.routed); }
  function defenderAlive() { return [...defenderInfantry,...defenderCavalry,...defenderArchers].filter(u => u.alive && !u.routed); }
  // The nearest standing figure (alive, not routed) of an army to (x, y), as { t, d }: the
  // one a full scan of `lists` (arrays, in order) finds — the first at the least
  // Math.hypot distance. The rider-by-rider scans of the whole enemy army were the
  // battle's costliest step when the lines met (~13 ms a tick at 1,600 figures), so the
  // army is bucketed in _NG-px cells (_nearGrid) and searched ring by ring outward,
  // stopping once a ring's nearest edge lies past the best found; a tie at the same
  // distance goes to the figure earlier in `lists`, as in the scan. Positions are read
  // when the grid is built, so it is built after anything that moves them in a pass;
  // alive / routed are read when a figure is met. Squared distances skip the plainly
  // farther figures, so only a near-best one pays for Math.hypot.
  const _NG = 48;
  function _nearGrid(lists) {
    const cells = new Map();
    let k = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let l = 0; l < lists.length; l++) {
      const list = lists[l];
      for (let i = 0; i < list.length; i++, k++) {
        const e = list[i];
        if (!e.alive || e.routed) continue;
        const cx = Math.floor(e.x / _NG), cy = Math.floor(e.y / _NG), key = (cx + 2048) * 4096 + cy + 2048;
        let cell = cells.get(key);
        if (!cell) cells.set(key, cell = { f: [], k: [] });
        cell.f.push(e); cell.k.push(k);
        if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
      }
    }
    return { cells, x0, x1, y0, y1 };
  }
  function _gridNearest(g, x, y) {
    if (!g.cells.size) return null;
    const cx0 = Math.floor(x / _NG), cy0 = Math.floor(y / _NG);
    const rMax = Math.max(cx0 - g.x0, g.x1 - cx0, cy0 - g.y0, g.y1 - cy0);
    let best = null, bd = Infinity, bk = Infinity, bs = Infinity;
    const scan = (cx, cy) => {
      const cell = g.cells.get((cx + 2048) * 4096 + cy + 2048);
      if (!cell) return;
      for (let i = 0; i < cell.f.length; i++) {
        const e = cell.f[i];
        if (!e.alive || e.routed) continue;
        const dx = e.x - x, dy = e.y - y, s = dx * dx + dy * dy;
        if (s > bs) continue;
        const d = Math.hypot(dx, dy), k = cell.k[i];
        if (d < bd || (d === bd && k < bk)) { bd = d; bk = k; best = e; bs = s * (1 + 1e-9) + 1e-9; }
      }
    };
    for (let r = 0; r <= rMax; r++) {
      if ((r - 1) * _NG - 1e-6 > bd) break;          // every man farther out is farther than the best
      if (r === 0) { scan(cx0, cy0); continue; }
      for (let cx = cx0 - r; cx <= cx0 + r; cx++) { scan(cx, cy0 - r); scan(cx, cy0 + r); }
      for (let cy = cy0 - r + 1; cy <= cy0 + r - 1; cy++) { scan(cx0 - r, cy); scan(cx0 + r, cy); }
    }
    return best ? { t: best, d: bd } : null;
  }

  // Battle state
  let battlePhase   = 'pre-battle'; // 'pre-battle' | 'advancing' | 'fighting' | 'over'
  let battleIsOver  = false;
  let attackerWon   = false;
  let resultsApplied = false;
  let frameTick     = 0;
  const _genMods    = typeof generalBattleModsForBattle === 'function'
    ? generalBattleModsForBattle(battleGen, _missionBuffRegionId)
    : generalBattleMods(attackerRegion.id);
  // ── Faction combat identities (by each side's owner key)
  const _gaulAttacker  = !_seatsSwapped && _atkStatsFid === 'gaul';
  const _gaulAcross    = _seatsSwapped && _defStatsFid === 'gaul';
  const _macedonAcross = _seatsSwapped && _defStatsFid === 'macedon' && defenderCavalry.length > 10 && defenderInfantry.filter(u => u.type === 'heavy').length > 20;
  const _parthiaAtk    = _atkStatsFid === 'parthia';
  const _parthiaDef    = _defStatsFid === 'parthia';
  const _egyptDefending = (_seatsSwapped ? _atkStatsFid : _defStatsFid) === 'egypt';
  // Each side's army morale as the HUD, the callouts and the result card read it —
  // set from II.battleMorale below and after every combat tick.
  let morale        = { attacker: 100, defender: 100 };
  const _baseMoraleScale = Math.max(1, Number(CC.moraleFigureScaleBase) || 3);
  const _moraleEventScale = Math.min(1, Math.pow(_baseMoraleScale / Math.max(1, FIGS_PER_UNIT), 0.85));
  const _initialAlive = {
    attacker: numAtkHeavy + numAtkLight + numAtkCav + numAtkArc,
    defender: numDefHeavy + numDefLight + numDefCav + numDefArc + _defSpecials.figs.length,
  };
  function _sideUnits(sideKey) {
    return sideKey === 'attacker'
      ? [...attackerInfantry, ...attackerCavalry, ...attackerArchers]
      : [...defenderInfantry, ...defenderCavalry, ...defenderArchers];
  }
  function _aliveFigureCount(sideKey, activeOnly) {
    return _sideUnits(sideKey).filter(function (u) {
      return u.alive && (!activeOnly || !u.routed);
    }).length;
  }
  function _aliveRatio(sideKey) {
    const start = Math.max(1, Number(_initialAlive[sideKey]) || 0);
    return _aliveFigureCount(sideKey, false) / start;
  }
  function _casualtyRatio(sideKey) {
    return 1 - _aliveRatio(sideKey);
  }
  function _personalMoraleLoss(baseHit, sideKey, factor) {
    const casualtyBoost = 0.65 + _casualtyRatio(sideKey) * 1.05;
    return Math.max(1, Math.round(baseHit * _moraleEventScale * casualtyBoost * (factor == null ? 1 : factor)));
  }
  // A side is done when nobody stands, or its army morale breaks (battle-morale.js).
  function _collapseTriggered(sideKey, activeCount) {
    return (activeCount || 0) <= 0 || II.battleMorale.broken(sideKey === 'attacker' ? 'a' : 'd') || _quitsField(sideKey);
  }
  // Its foot and horse all but gone (MORALE.quitShare of those it brought — the dead stay in
  // the lists), the side leaves the field. An army of archers alone never quits this way.
  function _quitsField(sideKey) {
    const melee = sideKey === 'attacker' ? [...attackerInfantry, ...attackerCavalry] : [...defenderInfantry, ...defenderCavalry];
    if (!melee.length) return false;
    return melee.filter(u => u.alive && !u.routed).length < MORALE.quitShare * melee.length;
  }

  // ── Army morale (battle-morale.js, docs/features/Implemented/battle-morale.md) ──────────
  // Recomputed every combat tick from the share of each army's strength lost. Each
  // side brings its own general and discipline (attack and defence alike); the
  // player's side adds politics, missions and treasury strain. Drains are per
  // second of fighting (the terrain / omen / storm tables' per-frame values ×
  // BATTLE_SIM_HZ). Cohorts break as blocks where the field is deployed in them.
  const _defGenMods = typeof generalBattleModsForBattle === 'function'
    ? generalBattleModsForBattle(_defBattleGen, defenderRegion.id)
    : generalBattleMods(defenderRegion.id);
  // The right seat's general has the skills the left seat's has (_gm, each tick), an AI's too; not the player's missions.
  const _defSkills = generalBattleModsForBattle(_defBattleGen, defenderRegion.id, true);
  // (what a cohort's nerve reads of them: Grand Cavalry's charge, Disciplinarian's recovery, Unbreakable)
  const _nerveOf = m => ({ charge: m.cavInstantRoutMoraleDump ? 3 : 1, recover: m.recoveryMult, unbreakable: m.moraleFloor >= 999 });
  // Engine v2: each side's general on the field — his place, reach and Lead (battle-sim-general.js).
  II.battleSim.genSetup({ a: !!battleGen, d: !!_defBattleGen, names: { a: _atkName, d: _defName }, log: pushLog, w: battleW });
  // The ground's drain (a Terrain Expert halves it for his side) and the weather's (no one's skill).
  const _terrainDrainPerSec = (battleWeatherMods.moraleDrain || 0) * BATTLE_SIM_HZ;
  const _weatherDrainPerSec = (battleWeatherMods.weatherDrain || 0) * BATTLE_SIM_HZ;
  const _atkStart = II.battleMorale.sideStartParts({
    region: attackerRegion, statsFid: _atkStatsFid, gen: battleGen, enemyGen: _defBattleGen,
    missionRegionId: _missionBuffRegionId,
    omen: omenStarting.attackerMorale || 0,
    treasuryMult: _battleTreasurySnap.moraleMult,
  });
  const _defStart = II.battleMorale.sideStartParts({
    region: defenderRegion, statsFid: _defStatsFid, gen: _defBattleGen, enemyGen: battleGen,
    omen: omenStarting.defenderMorale || 0,
    treasuryMult: _battleTreasurySnap.moraleMult,
  });
  // Rally charges: the player's augury (the attacker's side here) may promise one,
  // Inspiring Presence gives one; an AI side spends its own.
  II.battleMorale.begin({
    a: {
      start: _atkStart.total,
      startParts: _atkStart.parts,
      rallyCharges: (omenOneShot.rallyFirstClick ? 1 : 0) + _genMods.rallyCharges,
      autoRally: !regionOwnedByPlayer(attackerRegion),
      figures: [...attackerInfantry, ...attackerCavalry, ...attackerArchers],
      lossMult: _seatsSwapped && _egyptDefending ? MORALE.fortifiedWillLossMult : 1,
      floor: _genMods.moraleFloor,
      recoveryMult: _genMods.recoveryMult,
      recoveryFlat: _genMods.recoveryPerSec,
      rallies: _genMods.cohortRallies,
      drainPerSec: _terrainDrainPerSec * (_genMods.terrainPenaltyCancel ? 0.5 : 1) + _weatherDrainPerSec
        + (omenMods.attackerDrain || 0) * BATTLE_SIM_HZ,
    },
    d: {
      start: _defStart.total,
      startParts: _defStart.parts,
      rallyCharges: _defGenMods.rallyCharges,
      autoRally: !regionOwnedByPlayer(defenderRegion),
      figures: [...defenderInfantry, ...defenderCavalry, ...defenderArchers],
      lossMult: !_seatsSwapped && _egyptDefending ? MORALE.fortifiedWillLossMult : 1,
      floor: _defGenMods.moraleFloor,
      recoveryMult: _defGenMods.recoveryMult,
      recoveryFlat: _defGenMods.recoveryPerSec,
      rallies: _defGenMods.cohortRallies,
      drainPerSec: _terrainDrainPerSec * (_defGenMods.terrainPenaltyCancel ? 0.5 : 1) + _weatherDrainPerSec
        + (omenMods.defenderDrain || 0) * BATTLE_SIM_HZ,
    },
  }, true);
  // One combat tick at 1× speed, in seconds: the fighting time each combat tick
  // stands for, whatever the speed button says.
  const _moraleTickSeconds = 22 / BATTLE_SIM_HZ;
  morale.attacker = II.battleMorale.value('a');
  morale.defender = II.battleMorale.value('d');
  // The terrain chips again, now each side's general is known (Terrain Expert), with the weather
  // folded in — one chip per effect — and its name on the field's line.
  II.battle.hud.terrain(II.battle.hud.terrainFx(battleWeatherMods, {
    a: { parthia: _parthiaAtk, terrainExpert: _genMods.terrainPenaltyCancel },
    d: { parthia: _parthiaDef, terrainExpert: _defGenMods.terrainPenaltyCancel },
    swapped: _seatsSwapped,
  }), '', battleFieldName);
  // Rally: the player's button in the dock (once the lines have met); an AI side
  // rallies itself the first time it wavers (after each combat tick, below).
  function _rallied(r) {
    if (!r) return;
    const name = r.side === 'a' ? _atkName : _defName, c = r.side === 'a' ? '#ffcc44' : '#ff9944';
    // The cues: a gold ring from the command standard (the general, else the centre
    // of the standing foot), gold glints over the men, a second of cheering.
    const men = (r.side === 'a' ? [...attackerInfantry, ...attackerCavalry, ...attackerArchers]
      : [...defenderInfantry, ...defenderCavalry, ...defenderArchers]).filter(u => u.alive && !u.routed);
    const gen = (_renderState.generalFigs || []).find(f => f.side === r.side && f._sprGeneral === 'general' && f.alive && !f.routed);
    const foot = men.filter(u => u.type === 'heavy' || u.type === 'light');
    const at = gen || (foot.length ? { x: foot.reduce((a, u) => a + u.x, 0) / foot.length, y: foot.reduce((a, u) => a + u.y, 0) / foot.length } : null);
    if (at) II.battle.vfx.ring(at.x, at.y);
    for (let i = 0; i < Math.min(28, men.length); i++) {
      const u = men[Math.floor(Math.random() * men.length)];
      II.battle.vfx.emit('burst', u.x + (Math.random() * 6 - 3), u.y - 4, 2, { color: '#f0c840' });
    }
    _renderState.cheer[r.side] = frameTick + BATTLE_SIM_HZ;
    if (r.side === 'a') SFX.rallyCheer();   // yours: the seat is always 'a' (a defence swaps the seats)
    else II.audio.play('enemyRally');
    pushCallout('RALLY!', c);
    pushLog(name + ' rally' + (r.men ? ' — ' + r.men + ' men turn back to the line' : '') + '!', c);
    morale.attacker = Math.max(0, II.battleMorale.value('a'));
    morale.defender = Math.max(0, II.battleMorale.value('d'));
    II.battle.hud.rally(II.battleMorale.rallyCharges('a'));
  }
  II.battle.hud.rally(II.battleMorale.rallyCharges('a'), () => {
    if (battleIsOver || battlePhase !== 'fighting') return;
    _rallied(II.battleMorale.rally('a'));
  });
  // After a charge each rider wheels back toward its OWN wing with per-rider variation, so the
  // squadron scatters and circles instead of sliding straight back as one synchronised line
  // (_battleRng keeps it seed-deterministic), and re-arms after chargeRequiresFreshGap — longer
  // once after engine v2's Charge again (_rearmMult). Engine v2's Parthian shot wheels its
  // riders back the same way.
  function _cavPeel(cav) {
    const _fieldMidY = (BATTLE_FIELD_TOP + BATTLE_FIELD_BOTTOM) / 2;
    const _flank = cav.y <= _fieldMidY ? -1 : 1;
    // (Engine v2: a rider who rode round into the enemy's back wheels straight back behind him,
    // not back through his line — battle-sim-moments.js cavPeel.)
    const _back = II.battleSim.active() ? II.battleSim.cavPeel(cav) : null;
    cav.peelTx = _back ? _back.x : cav.x + (cav.side === 'a' ? -1 : 1) * (60 + _battleRng() * 70);
    // (Engine v2: back toward his squadron's middle — wheeled outward each charge, over a long
    // fight the horse piled against the field's edge. battle-sim-moments.js cavRallyY.)
    const _ry = _back ? _back.y : II.battleSim.active() ? II.battleSim.cavRallyY(cav) : null;
    cav.peelTy = Math.max(BATTLE_CAV_Y0, Math.min(BATTLE_CAV_Y1, _ry != null
      ? _ry + (_battleRng() * 2 - 1) * BATTLE_SIM_V2.horse.rallyJitter
      : cav.y + _flank * (35 + _battleRng() * 55)));
    cav.cavState = 'peel';
    cav.peelTimer = CC.chargeRequiresFreshGap + Math.floor(_battleRng() * 28);
    if (cav._rearmMult) { cav.peelTimer *= cav._rearmMult; cav._rearmMult = 0; }
    cav.chargeReady = false;
  }

  // ── sim() — advances battle state one frame ──────────────────────────────
  function sim() {
    // ── Render interpolation snapshot ──────────────────────────────────────
    // The sim advances at BATTLE_SIM_HZ but we draw at the display refresh rate,
    // so draw() blends between the last two sim states to get smooth motion out
    // of a slower logic tick. Capture "where everything was" before this step
    // moves it. Draw-only: nothing here is ever read back by the simulation.
    allUnits().forEach(u => {
      if (!u) return;
      u.px = u.x;
      u.py = u.y;
      u.noLerp = false;          // set by hard snaps below (siege clamps etc.)
    });

    // Fire opening log lines once, only when the advance has actually begun
    if (frameTick === 0 && battlePhase !== 'pre-battle') {
      const oid = window._battleOmen && window._battleOmen.id;
      const ob = oid && OMENS[oid] && window._battleOmen;   // the rolled omen, in the player's words
      if (ob) {
        const ocol = ob.severity === 'good' ? '#88dd88' : ob.severity === 'bad' ? '#dd6688' : '#c8a060';
        pushLog(ob.flavour, ocol);
      }
      const _atkInfTotal = numAtkHeavy + numAtkLight;
      const _defInfTotal = numDefHeavy + numDefLight;
      pushLog(_atkName+' '+_atkInfTotal+'i '+numAtkCav+'c'+(numAtkArc?' '+numAtkArc+'a':'')+' advances; '
        +defenderName+' '+_defInfTotal+'i '+numDefCav+'c'+(numDefArc?' '+numDefArc+'a':'')+' holds ground.','#ffcc88');
      const tnote = { forest:'Thick woods — cavalry limited.', desert:'Sun beats down — morale drains.', med:'Open plains — ideal for manoeuvre.',
        hill:'High ground — the defenders hold it.', river_crossing:'A river to force — horse flounder in the ford.', shore:'A landing under fire.' }[terrainType];
      if (tnote) pushLog(tnote, '#c8a060');
    }
    frameTick++;
    window._battleFrame = frameTick;
    if (window._battleStats) window._battleStats.framesElapsed = frameTick;
    // Battle sandbox batch: order the charge at a fixed sim tick, so paired runs on
    // one seed deploy for exactly as long (a wall-clock delay would not).
    if (battlePhase === 'pre-battle' && II.battle.autoChargeTick && frameTick >= II.battle.autoChargeTick) {
      const _cb = document.getElementById('battle-charge-btn');
      if (_cb && _cb.onclick) _cb.onclick();
    }
    // Reforming countdown only ticks when unpaused (sim() doesn't run while paused)
    if (battleCommand.reformingFrames > 0) {
      battleCommand.reformingFrames--;
      if (battleCommand.reformingFrames === 0) {
        const _rel = document.getElementById('battle-reforming');
        if (_rel) _rel.hidden = true;
      }
    }
    // Engine v2 takes the fighting at the charge: every cohort with its nerve and its ground.
    // Its pace (BATTLE_SIM_V2.pace) is the share of each blow, charge and arrow — damage and
    // the man's nerve — and of each second on the morale clock: the same battle, longer.
    if (battlePhase === 'advancing' && !II.battleSim.active()) {
      II.battleSim.begin({ rng: _battleRng, now: () => frameTick, pace: () => BATTLE_SIM_V2.pace,
        formation: () => ({ a: battleCommand.formation, d: _defFormation }),
        ai: { a: !regionOwnedByPlayer(attackerRegion), d: !regionOwnedByPlayer(defenderRegion) },
        cavY: [BATTLE_CAV_Y0, BATTLE_CAV_Y1],   // the horse's ground up and down the field
        gens: { a: _nerveOf(_genMods), d: _nerveOf(_defGenMods) } });
      // Each side's stratagems: its general's main path, its people, the augury (the attacker's).
      II.battleSim.stratSetup({
        a: { gen: battleGen, people: _atkStatsFid, omen: omenOneShot },
        d: { gen: _defBattleGen, people: _defStatsFid },
        names: { a: _atkName, d: _defName }, log: pushLog, peel: _cavPeel, w: battleW,
      });
    }
    const _inFight = II.battleSim.active() && (battlePhase === 'advancing' || battlePhase === 'fighting');
    const _blowPace = _inFight ? BATTLE_SIM_V2.pace : 1;

    // ── Arrow projectile physics ──────────────────────────────────────────
    for (let _ai = arrows.length - 1; _ai >= 0; _ai--) {
      const _a = arrows[_ai];
      _a.x += _a.vx; _a.y += _a.vy; _a.ttl--;
      const _distHit = Math.hypot(_a.x - _a.target.x, _a.y - _a.target.y) < 10;
      const _hit = _distHit || _a.ttl <= 0;
      if (_hit) {
        // (Past its time with no man within reach, it has missed: he rode on. Landing once the battle is over — a side
        // broken, or your retreat — it harms no one: its result is written; bug list B26, at full weight it killed.)
        if (_distHit && _a.target.alive && battlePhase !== 'over') {
          if (window._battleStats) window._battleStats.arrowsHit++;
          // Every factor at once, unrounded, so each does what its chip says (battle-weather.md §6b — rounding
          // up at each step hid hill's −10 %, most weather and most formations'): the shooter's
          // formation and the target's (FORMATION_MODS, data-units-combat.js §13e; a heavy bolt goes through
          // the shields, battle-traits.js), a people's armoured special (the Grivpanvar turns most of
          // it), the ground, the weather and the omen.
          const _modsOf = s => (typeof FORMATION_MODS !== 'undefined' && FORMATION_MODS[s === 'a' ? battleCommand.formation : _defFormation]) || FORMATION_MODS_NEUTRAL;
          const _arrowDmg = _a.dmg * _modsOf(_a.side).rangedBonus * (_a.bolt ? 1 : _modsOf(_a.target.side).arrowResist)
            * II.battleTraits.missileMult(_a.target, _a.bolt) * battleWeatherMods.arrowAccuracy
            * (_a.side === 'a' ? (omenMods.arrowDealMult || 1) : 1);
          // (Engine v2: a stratagem's one throw — Volley, Pila, Parthian shot — strikes at its own
          // weight, BATTLE_SIM_V2.stratagems.missileWeight; the pace is for what repeats.)
          const _aPace = _a.weight != null ? _a.weight : _blowPace;
          _a.target.hp = Math.max(0, _a.target.hp - _arrowDmg * _aPace);
          _a.target.hitTimer = 8;
          II.battleTraits.missileHit(_a.target, _a);   // a heavy bolt maddens a beast (battle-traits.js)
          if (_a.target.morale != null) {
            const _targetSide = _a.target.side === 'd' ? 'defender' : 'attacker';
            _a.target.morale = Math.max(0, _a.target.morale - _personalMoraleLoss(CC.moraleHitPerSwing, _targetSide, 0.75) * _aPace);
            if (_a.target.morale <= 0 && _a.target.alive && !_a.target.routed) {
              _a.target.routed = true;
            }
          }
          if (_a.target.hp <= 0) {
            markUnitDead(_a.target);
            if (_a.side === 'a') killCount.attacker++; else killCount.defender++;
          }
          // (Draw-only, at the blow's own weight: at engine v2's pace a man takes many arrows.)
          if (Math.random() < 2 * _aPace) II.battle.vfx.emit('blood', _a.target.x, _a.target.y, 1, { dir: _a.vx > 0 ? 1 : -1 });
          if (_a.target.alive && !_a.missile) II.battle.vfx.stick(_a.target, _aPace);
        }
        if (!_distHit || !_a.target.alive) II.battle.vfx.spentArrow(_a);
        arrows.splice(_ai, 1);
      }
    }


    // ── Pre-battle volley: fires ONCE during advance (frame 18) ──────────
    if (battlePhase === 'advancing' && !advancingVolleyFired && frameTick === 18) {
      const hasArchers = attackerArchers.some(u => u.alive) || defenderArchers.some(u => u.alive);
      if (hasArchers) { advancingVolleyFired = true; fireVolley(true); }
    }

    // ── Fighting-phase volleys: every 40 frames ───────────────────────────
    if (battlePhase === 'fighting' && frameTick % 40 === 5) {
      const hasArchers = attackerArchers.some(u => u.alive) || defenderArchers.some(u => u.alive);
      if (hasArchers) fireVolley(false);
    }

    // Combat fires on a fixed tick; the speed button runs more sim steps a frame (the loop, below).
    const combatInterval = BATTLE_SIM_V2.combatEvery;

    // ── Mentality modifiers ──────────────────────────────────────
    // Mentality — Defensive: -10% dmg / +25% def, Balanced: neutral, Aggressive: +20% dmg / -15% def
    const mentalityMod = {
      defensive:  { dealMult: 0.90, takeMult: 0.75 },
      balanced:   { dealMult: 1.00, takeMult: 1.00 },
      aggressive: { dealMult: 1.20, takeMult: 1.15 },
    }[battleCommand.mentality] || { dealMult: 1, takeMult: 1 };

    // ── Formation modifiers ──────────────────────────────────────
    // testudo:  -50% damage taken, -25% dealt, only Rome
    // phalanx:  +35% damage dealt to infantry frontally, +60% to morale; cav hurts it more
    // wedge:    +20% dealt, +15% taken (aggressive charge)
    // skirmish: +20% cav effectiveness, units spread wider
    // Formation modifiers — FORMATION_MODS, data-units-combat.js §13e.
    const formationMod = (typeof FORMATION_MODS !== 'undefined' && FORMATION_MODS[battleCommand.formation])
      || (typeof FORMATION_MODS_NEUTRAL !== 'undefined' ? FORMATION_MODS_NEUTRAL
          : { dealMult:1, takeMult:1, cavBonus:1, arrowResist:1, rangedBonus:1 });
    // An AI defender's formation (battle-sim-ai.js).
    const defFormationMod = (typeof FORMATION_MODS !== 'undefined' && FORMATION_MODS[_defFormation])
      || { dealMult:1, takeMult:1, cavBonus:1, arrowResist:1, rangedBonus:1 };

    // Combined attacker multipliers
    // The ground's combat modifiers with the weather's on top (II.weather.mods: TERRAIN_TABLE,
    // data-game.js §14, and data-weather.js). Copied so the in-battle overrides below never
    // touch the shared row.
    const _tBase = battleWeatherMods;
    const terrainMod = {
      cavMult:            _tBase.cavMult            != null ? _tBase.cavMult            : 1,
      cavTerrain:         _tBase.cavTerrain         != null ? _tBase.cavTerrain         : 1,
      cavWeather:         _tBase.cavWeather         != null ? _tBase.cavWeather         : 1,
      arrowAccuracy:      _tBase.arrowAccuracy      != null ? _tBase.arrowAccuracy      : 1,
      defDefBonus:        _tBase.defDefBonus        != null ? _tBase.defDefBonus        : 0,
      attackerAttackMult: _tBase.attackerAttackMult != null ? _tBase.attackerAttackMult : 1,
    };

    const _gm        = typeof generalBattleModsForBattle === 'function'
      ? generalBattleModsForBattle(battleGen, _missionBuffRegionId)
      : generalBattleMods(attackerRegion.id);
    // Reforming penalty: -25% damage dealt, +20% damage taken during the window
    const _reformPen = (battleCommand.reformingFrames || 0) > 0;
    const _reformDealMult = _reformPen ? 0.75 : 1.0;
    const _reformTakeMult = _reformPen ? 1.20 : 1.0;
    // tact_t2c: cancel attacker terrain penalties (its halved morale drain is in the
    // general's side's drainPerSec, above). terrainMod is rebuilt from _tBase every
    // frame so this mutation is safe.
    if ((_seatsSwapped ? _defGenMods : _gm).terrainPenaltyCancel) {
      terrainMod.attackerAttackMult = 1;
    }
    const atkDealMultBase = mentalityMod.dealMult * formationMod.dealMult * _gm.dealMult * _reformDealMult * (_gaulAttacker ? 1.20 : 1.0)
      * (omenMods.dealMult || 1)
      * (_seatsSwapped ? 1 : terrainMod.attackerAttackMult);
    // (the real attackers across from you: their fury, the ground against them)
    const _acrossDealMult = _seatsSwapped ? (_gaulAcross ? 1.20 : 1) * terrainMod.attackerAttackMult : 1;
    const _acrossTakeMult = _gaulAcross ? 1.15 : 1;
    const atkDealMult = atkDealMultBase * (attackerRegion.owner === II.utils.playerKey() ? _battleTreasurySnap.attackMult : (typeof _aiCombatBoost === 'function' ? _aiCombatBoost(attackerRegion.owner, battleGen) : 1));
    const atkTakeMult = mentalityMod.takeMult * formationMod.takeMult * _gm.takeMult * _reformTakeMult * (_gaulAttacker ? 1.15 : 1.0)
      * (omenMods.takeMult || 1);
    // cmdr_t3c: damage grows with the fighting, to +25% at about 75 s.
    const _hardened = m => (m.statsGainPerRound && battlePhase === 'fighting') ? Math.min(1.25, 1 + frameTick / 15000) : 1;
    const _statsGainMult = _hardened(_gm);
    // tact_t3c: +20% damage in forest / hill terrain.
    const _onHills = m => (m.mountainBonus && (terrainType === 'forest' || terrainType === 'hill')) ? 1.20 : 1;
    const _mountainMult = _onHills(_gm);
    // (the right seat's: what its blows carry, and the hits it takes)
    const _defDeal = _acrossDealMult * _defSkills.dealMult * _hardened(_defSkills) * _onHills(_defSkills);
    const _defTake = _acrossTakeMult * _defSkills.takeMult;
    // tact_t2b / tact_t3b: ambush fires on the first fighting frame.
    if (_ambushActive && !_ambushFired && battlePhase === 'fighting') {
      _ambushFired = true;
      II.battleMorale.penalty('d', 20);
      pushCallout('AMBUSHED!', '#ff8800');
      pushLog('Enemy forces caught in the ambush!', '#ff9944');
    }
    if (_defAmbushActive && !_defAmbushFired && battlePhase === 'fighting') {
      _defAmbushFired = true;
      II.battleMorale.penalty('a', 20);
      pushCallout('AMBUSHED!', '#ff8800');
      pushLog('Our forces are caught in an ambush!', '#ff5533');
    }

    // Tick effects (battle-vfx.js): particles, impacts, pila, shake, each man's timers.
    II.battle.vfx.tick([attackerCavalry, defenderCavalry, attackerInfantry, defenderInfantry, attackerArchers, defenderArchers]);
    // Tick callouts
    for (let i = callouts.length - 1; i >= 0; i--) {
      callouts[i].age++;
      if (callouts[i].age >= callouts[i].lifetime) callouts.splice(i, 1);
    }

    // ── Phase 2: ground reacts to the melee — trampled earth + kicked dust ─────
    // Stamp small trample dabs where men are trading blows (the last combat tick's _contactPts),
    // so the churn follows the fighting line; emit a little dust scaled by the season dustRate.
    if (battlePhase === 'fighting' && window.II && II.scene
        && typeof II.scene.stampTrample === 'function' && frameTick % 6 === 0) {
      const _n = _contactPts.length >> 1;
      if (_n) {
        const _theme = battleSceneTheme;
        // (at their feet: unit.y is head height, the feet ~22 px below — stamped at y + 5 the
        // churn lay under the men's own bodies; mud and snow churn faster)
        const _dabs = _churn ? Math.round(3 * _kickRate) : 4;
        // Math.random (not _battleRng) so ground VFX never perturbs combat RNG.
        for (let _i = 0; _i < _dabs; _i++) {
          const _c = Math.floor(Math.random() * _n) * 2;
          II.scene.stampTrample(_contactPts[_c] + (Math.random() - 0.5) * 10, _contactPts[_c + 1] + 22, 18, 9, { theme: _theme, mud: _trampleMud, cover: battleCover });
        }
        const _dustRate = ((_theme && Number.isFinite(_theme.dustRate)) ? _theme.dustRate : 1) * _kickRate;
        if (!_prefersReducedMotion && _dustRate > 0.05) {
          // a fighter kicks the ground up now and then — in mud and snow a few each time
          const _kickers = _churn ? Math.round(2 * _kickRate) : (Math.random() < Math.min(0.9, _dustRate * 0.5) ? 1 : 0);
          const _dustColor = (_theme && _theme.snowGround) ? '#d6dcd8' : '#c2ad7e';
          for (let _k = 0; _k < _kickers; _k++) {
            const _c = Math.floor(Math.random() * _n) * 2;
            II.battle.vfx.emit('dust', _contactPts[_c], _contactPts[_c + 1], _kick === 'mud' ? 3 : 2, { color: _dustColor });
          }
        }
      }
    }

    // ── Phase 3: advance the atmosphere (ambient weather + lightning) ─────────
    if (window.II && II.scene && typeof II.scene.tickAtmosphere === 'function') {
      battleAtmosphereOpts.frameTick = frameTick;
      battleAtmosphereOpts.phase = battlePhase;
      II.scene.tickAtmosphere(battleAtmosphereOpts);
    }
    // Tick retreat confirmation timer
    if (retreatArmed && retreatTimer > 0) {
      retreatTimer--;
      if (retreatTimer === 0) {
        retreatArmed = false;
        if (_retreatBtn && !battleIsOver) {
          _retreatBtn.textContent = 'Retreat';
          _retreatBtn.classList.remove('is-armed');
        }
      }
    }
    // Tick battleLog ages (for fade-out of older entries)
    battleLog.forEach(e => e.age++);

    // The lines pack survivors within each block and relieve emptied rows.
    II.battleLine.tick({ a: battleCommand.formation, d: _defFormation, fighting: battlePhase === 'fighting' });
    II.battleTraits.step();   // a people's reserve kneels while it waits (battle-traits.js)
    const _preShiftA = II.battleLine.preShift('a');
    const _preShiftD = II.battleLine.preShift('d');

    // Each man's place on the line (battle-line.js, which also presses it to the enemy's front while fighting).
    function computeFormationTarget(u) {
      const t = II.battleLine.target(u);
      return { x: t.x, y: t.y };
    }

    // ── Movement: units march toward their formation target every frame ─────
    // (also applied during fighting so formation switches re-position units)
    if (_opening) II.battleMarch.tick(_opening, battlePhase);   // the columns, until the halt
    if (battlePhase === 'advancing' || battlePhase === 'fighting' || battlePhase === 'pre-battle') {
      let allClose = true;
      const reformPen = (battleCommand.reformingFrames || 0) > 0;

      // v1.1: archer-only enemy — infantry charges archers instead of holding formation
      // and absorbing volleys forever. Detect once per frame.
      const _defMeleeAlive = [...defenderInfantry, ...defenderCavalry].some(u => u.alive && !u.routed);
      const _atkMeleeAlive = [...attackerInfantry, ...attackerCavalry].some(u => u.alive && !u.routed);
      const _defArchersAlive = defenderArchers.some(u => u.alive && !u.routed);
      const _atkArchersAlive = attackerArchers.some(u => u.alive && !u.routed);
      // Only once the lines have actually joined. This used to be live during
      // deployment too, so against an archer-only enemy the army broke ranks
      // before the charge was even ordered and stood in scattered clumps.
      const _chaseOn = battlePhase === 'fighting';
      const _atkInfChaseArchers = _chaseOn && !_defMeleeAlive && _defArchersAlive;
      const _defInfChaseArchers = _chaseOn && !_atkMeleeAlive && _atkArchersAlive;
      /**
       * Centre of mass of a side's living archers.
       *
       * The chase used to pick each unit's OWN nearest archer, so every man
       * beelined at a different target and the line dissolved into clumps. The
       * whole body now walks at one point, and each unit keeps its formation
       * row — the line advances as a line and engages as one.
       * Computed once per frame rather than per unit.
       */
      function _archerMass(list) {
        let n = 0, sx = 0, sy = 0, x0 = Infinity, x1 = -Infinity;
        for (const a of list) {
          if (!a.alive || a.routed) continue;
          sx += a.x; sy += a.y; n++;
          if (a.x < x0) x0 = a.x;
          if (a.x > x1) x1 = a.x;
        }
        return n ? { x: sx / n, y: sy / n, x0, x1 } : null;
      }
      const _defArcherMass = _atkInfChaseArchers ? _archerMass(defenderArchers) : null;
      const _atkArcherMass = _defInfChaseArchers ? _archerMass(attackerArchers) : null;

      /**
       * Mean of the chasing side's own formation slots, so the block can be
       * TRANSLATED onto the archers rather than converging on them. Sending
       * every unit to the same point collapsed a ten-deep block into one file.
       */
      function _formationCentre(list) {
        let n = 0, sx = 0, sy = 0, x0 = Infinity, x1 = -Infinity;
        for (const u of list) {
          if (!u.alive || u.routed || u.type === 'cav' || u.type === 'arc') continue;
          const t = computeFormationTarget(u);
          sx += t.x; sy += t.y; n++;
          if (t.x < x0) x0 = t.x;
          if (t.x > x1) x1 = t.x;
        }
        return n ? { x: sx / n, y: sy / n, x0, x1 } : null;
      }
      const _atkFormCentre = _atkInfChaseArchers
        ? _formationCentre([...attackerInfantry]) : null;
      const _defFormCentre = _defInfChaseArchers
        ? _formationCentre([...defenderInfantry]) : null;

      allUnits().filter(u => u.alive).forEach(u => {
        if (u._march) return;                     // still in its column (battle-march.js)
        if (u.routed) {
          // Slice 4: routers break for their own rear faster and fan out toward the
          // nearer top/bottom edge (panic spacing) instead of fleeing in a tidy row.
          // (A people's beast at its own pace, speedMult — battle-spawn.js.)
          // (A people's beast at its own pace, speedMult — battle-spawn.js.)
          u.x += (u.side === 'a' ? -4.4 : 4.4) * (u.speedMult || 1);
          const _cenY = (BATTLE_FIELD_TOP + BATTLE_FIELD_BOTTOM) / 2;
          u.y += (u.y <= _cenY ? -1 : 1) * 0.5;
          u.y = Math.max(BATTLE_FIELD_TOP, Math.min(BATTLE_FIELD_BOTTOM, u.y)); // stay on the field
          return;
        }
        if (battlePhase === 'fighting' && u.type === 'cav') return;

        // Archer-chase override (infantry + light only — archers don't melee-chase each other,
        // and cav has its own charge cycle).
        let _archerTarget = null, _formCentre = null;
        if (u.type !== 'cav' && u.type !== 'arc') {
          if (u.side === 'a') { _archerTarget = _defArcherMass; _formCentre = _atkFormCentre; }
          else if (u.side === 'd') { _archerTarget = _atkArcherMass; _formCentre = _defFormCentre; }
        }

        let targetX, targetY;
        if (_archerTarget && _formCentre) {
          // TRANSLATE the block onto the archers: every unit keeps its slot
          // offset, so ranks and files survive the advance. The Y shift is
          // damped so a wide line leans toward the archers without folding up.
          const _ft = computeFormationTarget(u);
          // (The line's front up to the archers' front, not its middle onto theirs — at engine v2's pace the
          // men would stand mixed through them for most of the fight.)
          targetX = _ft.x + (u.side === 'a' ? _archerTarget.x0 - 12 - _formCentre.x1 : _archerTarget.x1 + 12 - _formCentre.x0);
          targetY = _ft.y + (_archerTarget.y - _formCentre.y) * 0.35;
        } else if (u.side === 'a') {
          const t = computeFormationTarget(u);
          targetX = t.x; targetY = t.y;
          // During pre-battle, push attackers further left so armies have clear separation.
          // The shift is sized so the rear rank still fits — the clamp is only a guard,
          // since clamping per figure folds the rear ranks onto one x.
          if (battlePhase === 'pre-battle') targetX = Math.max(24, targetX - _preShiftA);
        } else {
          const t = computeFormationTarget(u);
          targetX = t.x; targetY = t.y;
          if (battlePhase === 'pre-battle') targetX = Math.min(battleW - 24, targetX + _preShiftD);
        }
        const dx = targetX - u.x, dy = targetY - u.y;
        const dist = Math.hypot(dx, dy);
        const baseSpeed = u.side !== 'a' ? 0.015
                        : battleCommand.mentality === 'defensive' ? 0.009
                        : battleCommand.mentality === 'aggressive' ? 0.018
                        : 0.015;
        // During fighting, units only re-position if they've drifted from target
        // (so formation switches cause real movement)
        const moveThreshold = battlePhase === 'advancing' ? 4 : 8;
        if (dist > moveThreshold) {
          if (battlePhase === 'advancing') allClose = false;
          const speedMult = battlePhase === 'fighting' ? 0.4 : 1.0;
          // Minimum 4px/frame during advance so armies visibly move from frame 1
          let pxPerFrame = battlePhase === 'advancing'
            ? Math.max(dist * baseSpeed, 4)
            : dist * baseSpeed * speedMult;
          // Chase pace — infantry pursuing archers move with purpose, not at formation-drift speed.
          if (_archerTarget) pxPerFrame = Math.max(pxPerFrame * 1.8, 3.2);
          // Cohorts closing up mid-fight (battle-formation.js) march at a steady pace
          // instead of the formation drift, which took ~4 s to cover a dead cohort's
          // gap while the melee — which only asks who is frontmost — went on without them.
          else if (battlePhase === 'fighting' && u.type !== 'cav') {
            pxPerFrame = Math.min(dist, Math.max(pxPerFrame, 2.2));
          }
          u.x += (dx / dist) * pxPerFrame;
          u.y += (dy / dist) * pxPerFrame;
        }
      });
      // Cavalry manoeuvre during fighting (charge cycle positioning)
      if (battlePhase === 'fighting') {
        // Each army's grid is built when first searched: the defenders' before any of them
        // moves (the attacking riders go first, below), the attackers' once their riders
        // have all moved.
        let _gridOfD = null, _gridOfA = null;
        const nearestHostileFig = cav => cav.side === 'a'
          ? _gridNearest(_gridOfD || (_gridOfD = _nearGrid([defenderInfantry, defenderCavalry, defenderArchers])), cav.x, cav.y)
          : _gridNearest(_gridOfA || (_gridOfA = _nearGrid([attackerInfantry, attackerCavalry, attackerArchers])), cav.x, cav.y);
        [...attackerCavalry, ...defenderCavalry].forEach(cav => {
          if (!cav.alive || cav.routed || cav.type !== 'cav') return;
          if (cav.cavState === 'peel') {
            cav.peelTimer--;
            const pdx = cav.peelTx - cav.x;
            const pdy = cav.peelTy - cav.y;
            const pd = Math.hypot(pdx, pdy) || 1;
            // Move toward peel point, then hold there until timer expires
            // (chargeRequiresFreshGap is the true re-arm window, not the travel distance).
            // (A people's beast at its own pace, speedMult — battle-spawn.js.)
            const _pace = cav.speedMult || 1;
            if (pd > 7) {
              cav.x += (pdx / pd) * 2.8 * _pace;
              cav.y += (pdy / pd) * 2.2 * _pace;   // stronger vertical wheel back to the wing
            }
            // (Engine v2: re-armed, he waits for his squadron to re-form — at most horse.waitMax
            // steps — so it charges again together, a wave, not a trickle.)
            if (cav.peelTimer <= 0 && (cav.peelTimer <= -BATTLE_SIM_V2.horse.waitMax || II.battleSim.squadronFormed(cav))) {
              cav.cavState = 'approach';
              cav.chargeReady = true;
            }
            return;
          }
          // (Engine v2: a wing ordered to guard an end of the line rides at what laps it.)
          const nh = II.battleSim.cavTarget(cav) || nearestHostileFig(cav);
          if (!nh) return;
          const sp = (cav.chargeReady ? 4.2 : 3.5) * (cav.speedMult || 1);
          const dx = nh.t.x - cav.x;
          const dy = nh.t.y - cav.y;
          const dist = nh.d || Math.hypot(dx, dy) || 1;
          cav.x += (dx / dist) * sp;
          // Every rider fans out to his own target at full pace (creeping up and down strung them out in single file).
          cav.y += (dy / dist) * sp;
        });
        [...attackerCavalry, ...defenderCavalry].forEach(cav => {
          if (cav.alive && !cav.routed) cav.y = Math.max(BATTLE_CAV_Y0, Math.min(BATTLE_CAV_Y1, cav.y));
        });

        // Keep the two INFANTRY shield-walls from interpenetrating, settling them at
        // a tight ~10px interleave so the lines read as clashing. Cavalry are excluded
        // on purpose: a charging horseman drives its x deep past the line, and if it
        // counted toward the front edge it would shove the whole infantry mass back
        // and forth every frame (the "bouncing"). Cav charge/peel on their own.
        // Band by band (a file or so of the field's height): one overall edge per side
        // read a line wrapping round a wedge's sides as the lines interpenetrating
        // and shoved the whole army back, every frame.
        const _gapBands = new Map(), _gapBandH = 24, _tooDeep = -10;
        const _gapBand = u => {
          const k = Math.floor(u.y / _gapBandH);
          return _gapBands.get(k) || _gapBands.set(k, { a: [], d: [], aEdge: -Infinity, dEdge: Infinity }).get(k);
        };
        attackerInfantry.forEach(u => {
          if (!u.alive || u.routed) return;
          const b = _gapBand(u);
          b.a.push(u); b.aEdge = Math.max(b.aEdge, u.x);
        });
        defenderInfantry.forEach(u => {
          if (!u.alive || u.routed) return;
          const b = _gapBand(u);
          b.d.push(u); b.dEdge = Math.min(b.dEdge, u.x);
        });
        _gapBands.forEach(b => {
          const _edgeGap = b.dEdge - b.aEdge;
          if (!b.a.length || !b.d.length || _edgeGap >= _tooDeep) return;
          const _shove = (_tooDeep - _edgeGap) * 0.48;
          b.a.forEach(u => { u.x -= _shove; });
          b.d.forEach(u => { u.x += _shove; });
        });
      }

      // Transition to fighting when formation targets met OR when frontlines physically touch
      if (battlePhase === 'advancing') {
        // (A people's beasts that lead the attacker's line count: they meet the enemy first.)
        const _atkFront = [...attackerInfantry, ...attackerCavalry.filter(u => u._fFront)].filter(u => u.alive && !u.routed);
        const _defFront = [...defenderInfantry, ...defenderCavalry].filter(u => u.alive && !u.routed);
        const _atkMaxX  = _atkFront.length ? Math.max(..._atkFront.map(u=>u.x)) : 0;
        const _defMinX  = _defFront.length ? Math.min(..._defFront.map(u=>u.x)) : battleW;
        const _frontsClose = _atkMaxX >= _defMinX - 35;
        // A people's javelin men throw as the enemy comes within their range (battle-traits.js).
        II.battleTraits.javelins(_throwJavelin);
        // Pila (visual only): the front ranks of a Roman-style side's heavy foot
        // loose one short, flat volley as the gap closes. No damage.
        if (_atkFront.length && _defFront.length && _atkMaxX >= _defMinX - 70) {
          ['a', 'd'].forEach(sd => {
            if (!_pilaSides[sd]) return;
            _pilaSides[sd] = false;
            const own = sd === 'a' ? attackerInfantry : defenderInfantry;
            const foe = sd === 'a' ? defenderInfantry : attackerInfantry;
            const front = sd === 'a' ? _atkMaxX : _defMinX;
            const near = u => u.alive && !u.routed && Math.abs(u.x - front) < 40;
            const foeFront = sd === 'a' ? _defMinX : _atkMaxX;
            II.battle.vfx.pilaVolley(own.filter(u => near(u) && u.type === 'heavy'),
              foe.filter(u => u.alive && !u.routed && Math.abs(u.x - foeFront) < 50));
          });
        }
        if (allClose || _frontsClose) {
          battlePhase = 'fighting';
          if (!battleFlags.joined) {
            battleFlags.joined = true;
            pushCallout('BATTLE JOINED', '#ffcc44');
            pushLog('Lines meet — combat begins.', '#ffcc44');
            II.audio.stopBed('march');
            II.audio.stopBed('preBattle');
            II.audio.bed('battle');
          }
        }
      }

    }

    // ── Battle over: the whole losing side breaks and flees off its rear edge ──
    // The movement block above doesn't run once the battle is 'over', so without
    // this the losers freeze in place. Covers every survivor on the losing side —
    // infantry, cavalry AND archers (archers never melee-rout, so they'd otherwise
    // just stand there). Visual only; the result is already locked in.
    if (battlePhase === 'over') {
      // (Men killed as it ended, or by arrows still in the air, finish falling: frozen, they stood there.)
      if (frameTick % combatInterval === 0) _tickFalls();
      const _loserSide = attackerWon ? 'd' : 'a';
      const _cenY = (BATTLE_FIELD_TOP + BATTLE_FIELD_BOTTOM) / 2;
      // A beaten landing goes back to its ships instead (battle-graphics-v2 Phase 6).
      const _reembark = _loserSide === window._battleLandingSide && window._battleNavalInvasion && II.scene.reembarkStep;
      allUnits().forEach(u => {
        if (!u.alive || u.side !== _loserSide) return;
        if (!u.routed) u._withdrew = true;
        u.routed = true;                          // face away + fade (draw handles it)
        if (_reembark) { II.scene.reembarkStep(u, battleSceneOptions); return; }
        u.x += u.side === 'a' ? -4.4 : 4.4;       // run for the rear edge
        u.y += (u.y <= _cenY ? -1 : 1) * 0.4;     // fan out as they flee
        u.y = Math.max(BATTLE_FIELD_TOP, Math.min(BATTLE_FIELD_BOTTOM, u.y)); // stay on the field
      });
    }

    // What moved this step kicks up the ground and leaves its tracks (battle-vfx.js).
    II.battle.vfx.ambient([attackerCavalry, defenderCavalry, attackerInfantry, defenderInfantry, attackerArchers, defenderArchers], battlePhase === 'fighting');

    // ── Fighting phase: damage exchange, morale tracking ────────────────────
    if (battlePhase === 'fighting' && frameTick % combatInterval === 0) {
        const activeAttackers = attackerAlive();
        const activeDefenders = defenderAlive();
        const attackerCollapsed = _collapseTriggered('attacker', activeAttackers.length);
        const defenderCollapsed = _collapseTriggered('defender', activeDefenders.length);

        // Check for battle end conditions
        if (!activeAttackers.length || !activeDefenders.length || attackerCollapsed || defenderCollapsed) {
          battlePhase = 'over';
          battleIsOver = true;
          if (window._battleStats && window._battleStats.endReason == null) {
            window._battleStats.endReason = (!activeAttackers.length || !activeDefenders.length) ? 'wiped out' : 'morale collapse';
            window._battleStats.endMorale = { a: morale.attacker, d: morale.defender };
            II.battleMorale.tick(0);
            window._battleStats.morale = II.battleMorale.summary();
          }
          if (!activeAttackers.length) attackerWon = false;
          else if (!activeDefenders.length) attackerWon = true;
          else if (attackerCollapsed !== defenderCollapsed) attackerWon = !attackerCollapsed;
          else attackerWon = _aliveRatio('attacker') >= _aliveRatio('defender');

        // The HUD steps aside so the result screen is unobstructed.
        II.battle.hud.end();
        if (typeof SFX !== 'undefined' && SFX.stopBattleAmbience) SFX.stopBattleAmbience();
        II.audio.stopBed('march');   // a battle over before the lines met

        // Apply results once (battle may keep rendering for a few more frames)
        _applyResult(attackerWon);

      } else {
        function meleeStatDmg(att, def, outerMult) {
          const armD = Math.min(CC.armourCapPct, def.armour) / 100;
          // Terrain: defenders on hills/in forest get a flat defence bonus (cover/elevation) — none
          // against a people's rough-ground men, nor the river's penalty when they attack.
          const _rough = !!(att.traits && att.traits.roughGround);
          const _terrainDefBoost = (def.side === (_seatsSwapped ? 'a' : 'd') && terrainMod && terrainMod.defDefBonus && !_rough)
            ? terrainMod.defDefBonus : 0;
          let hit = Math.max(1, att.attack - (def.defence + _terrainDefBoost) * CC.defenceVsAttackWeight);
          hit *= (1 - armD);
          // Cav in peel is moving fast and hard to hit cleanly — partial damage.
          if (def.type === 'cav' && def.cavState === 'peel') {
            hit *= (CC.peelMeleeDefMult != null ? CC.peelMeleeDefMult : 0.5);
          }
          // (A people's specials: a hunter's blow on a beast, a foot soldier's on bare-legged horse — battle-traits.js.)
          return Math.max(1, hit * outerMult * II.battleTraits.melee(att, def)
            * (_rough && att.side === (_seatsSwapped ? 'd' : 'a') ? 1 / (terrainMod.attackerAttackMult || 1) : 1));
        }
        function applyHitMorale(victim) {
          if (victim.morale == null) return;
          const sideKey = victim.side === 'd' ? 'defender' : 'attacker';
          victim.morale = Math.max(0, victim.morale - _personalMoraleLoss(CC.moraleHitPerSwing, sideKey, 1) * _blowPace);
          if (victim.morale <= 0 && victim.alive && !victim.routed) {
            victim.routed = true;
          }
        }

        const _atkFront = [...attackerInfantry, ...attackerCavalry]
          .filter(u => u.alive && !u.routed && u.type !== 'cav');
        const _defFront = [...defenderInfantry, ...defenderCavalry]
          .filter(u => u.alive && !u.routed && u.type !== 'cav');
        const allAttackersAlive = _atkFront.length ? _atkFront
          : [...attackerInfantry, ...attackerCavalry, ...attackerArchers].filter(u => u.alive && !u.routed);
        const allDefendersAlive = _defFront.length ? _defFront
          : [...defenderInfantry, ...defenderCavalry, ...defenderArchers].filter(u => u.alive && !u.routed);

        // Cav remain hittable by enemy infantry (peel state already discounts the damage
        // in meleeStatDmg). Without this, cav with no enemy cav was structurally invincible
        // to melee — only arrows could touch it. Pull cav directly from the side rosters so
        // it lands in the pool even when there's a healthy infantry front. Both sides: v1.1
        // fixed only the defender's, so the attacker's (the player's) horse never met the
        // enemy foot in melee at all (user, 2026-10-22).
        let meleeAtkPool = [...attackerInfantry, ...attackerCavalry]
          .filter(u => u.alive && !u.routed);
        // The foot alone, for the contact line and the flanking count (unchanged by the horse).
        const meleeAtkFoot = allAttackersAlive.filter(u => u.type !== 'cav');
        if (!meleeAtkPool.length) meleeAtkPool = meleeAtkFoot;
        let meleeDefPool = [...defenderInfantry, ...defenderCavalry]
          .filter(u => u.alive && !u.routed);
        // v1.1: archer-only fallback — when the defender's whole melee front is wiped,
        // the chasing attacker infantry must be able to actually swing at the archers
        // (otherwise they reach the back line and stand there forever).
        if (!meleeDefPool.length) {
          meleeDefPool = defenderArchers.filter(u => u.alive && !u.routed);
        }

        // Contact line: where the attacker front edge meets the defender front edge.
        // Clash FX spawn here (not at the midpoint of two arbitrary fighters) and the
        // draw-side front-rank press reads it from window._battleContactX.
        const _atkFrontX = meleeAtkFoot.length ? Math.max(...meleeAtkFoot.map(u => u.x)) : battleW * 0.5;
        const _defFrontX = meleeDefPool.length ? Math.min(...meleeDefPool.map(u => u.x)) : battleW * 0.5;
        const _contactX = (_atkFrontX + _defFrontX) / 2;
        window._battleContactX = _contactX;

        // tact_t2a / tact_t3a: flanking — attacker numerically overwhelms the melee line.
        const _defFoot = [...defenderInfantry, ...defenderCavalry, ...defenderArchers].filter(u => u.alive && !u.routed && u.type !== 'cav');
        const _flankingActive = _gm.flankBonus > 0 && meleeAtkFoot.length > _defFoot.length + 2;
        const _flankDmgMult   = _flankingActive ? (1 + _gm.flankBonus) : 1;
        const _defFlanking    = _defSkills.flankBonus > 0 && _defFoot.length > meleeAtkFoot.length + 2;
        const _defFlankMult   = _defFlanking ? (1 + _defSkills.flankBonus) : 1;
        if (_flankingActive) {
          if (!battleFlags.flankingTriggered) {
            battleFlags.flankingTriggered = true;
            pushCallout('FLANKING!', '#44aaff');
            pushLog('Our forces overlap the enemy line!', '#88ccff');
          }
          // tact_t3a: disrupted formation — terrain defence bonus suppressed.
          if (_gm.flankDisrupts && !_seatsSwapped) terrainMod.defDefBonus = 0;
        }
        if (_defFlanking && _defSkills.flankDisrupts && _seatsSwapped) terrainMod.defDefBonus = 0;

        // Melee casualty bias: front ranks (closest to the meeting line) absorb hits first.
        // Deployment + advance put attackers on the left (front = higher x) and defenders
        // on the right (front = lower x). Same axis works for cav figures in the melee pool.
        function pickMeleeFromFrontRank(sortedFrontToBack, rng) {
          if (!sortedFrontToBack.length) return null;
          const n = sortedFrontToBack.length;
          const t = Math.pow(rng(), BATTLE_FRONT_RANK_BIAS_EXP);
          return sortedFrontToBack[Math.min(n - 1, Math.floor(t * n))];
        }

        // What a blow looks like. Every file trades blows each combat tick, all on one
        // step and at the battle's pace, so the effects are thinned and spread over the tick (wait);
        // a man shows a blow landing about one exchange in three, and swings the rest of the time.
        // Math.random: effects never spend a combat roll.
        const _fxSparkP = 0.3, _fxBloodP = Math.min(0.35, 0.6 * _blowPace), _fxHitP = 0.35;
        const _fxWait = () => (Math.random() * combatInterval) | 0;
        _contactPts.length = 0;

        // One pair trades blows at a contact. toD / toA scale the damage each takes (a flank or
        // rear struck); sparkX is where the sparks fly.
        function _meleeExchange(unitA, unitD, toD, toA, sparkX) {
          const _bst = window._battleStats;
          if (_bst && _bst.melee) {
            _bst.melee.a[unitA.type]++;
            _bst.melee.d[unitD.type]++;
            if (unitA.type === 'heavy' && _bst.firstHeavyTick.a == null) _bst.firstHeavyTick.a = frameTick;
            if (unitD.type === 'heavy' && _bst.firstHeavyTick.d == null) _bst.firstHeavyTick.d = frameTick;
          }

          const dmgToDef = meleeStatDmg(unitA, unitD,
            atkDealMult * _statsGainMult * _mountainMult * _flankDmgMult * defFormationMod.takeMult * _defTake * toD) * _blowPace;
          const dmgToAtk = meleeStatDmg(unitD, unitA, atkTakeMult * defFormationMod.dealMult * _defDeal * _defFlankMult
            * (defenderRegion.owner === II.utils.playerKey() ? _battleTreasurySnap.attackMult : (typeof _aiCombatBoost === 'function' ? _aiCombatBoost(defenderRegion.owner, _defBattleGen) : 1)) * toA) * _blowPace;

          unitD.hp -= dmgToDef;
          unitA.hp -= dmgToAtk;
          unitA._melee = unitD._melee = 30;
          // The first blows of the foot on this stretch of the line (a beast's or a rider's landing is a charge).
          const _band = Math.floor(unitD.y / 24);
          if (unitA.type !== 'cav' && unitD.type !== 'cav' && !_bandsJoined.has(_band)) {
            _bandsJoined.add(_band);
            II.battle.vfx.clash(unitA, unitD, sparkX, unitD.y);
          }
          if (Math.random() < _fxHitP) II.battle.vfx.struck(unitA, 8, _fxWait());
          if (Math.random() < _fxHitP) II.battle.vfx.struck(unitD, 8, _fxWait());
          applyHitMorale(unitD);
          applyHitMorale(unitA);
          _contactPts.push(sparkX, unitD.y);

          // Sparks on the contact line, at the struck defender's Y — they line up along
          // the meeting front instead of scattering between distant pairs — and blood
          // on the wounded, thrown away from the blow.
          if (Math.random() < _fxSparkP) II.battle.vfx.emit('spark', sparkX, unitD.y + (Math.random() * 4 - 2), 3, { wait: _fxWait() });
          if (dmgToDef > 0 && Math.random() < _fxBloodP) II.battle.vfx.emit('blood', unitD.x, unitD.y, 1, { dir: 1, wait: _fxWait() });
          if (dmgToAtk > 0 && Math.random() < _fxBloodP) II.battle.vfx.emit('blood', unitA.x, unitA.y, 1, { dir: -1, wait: _fxWait() });

          if (unitD.hp <= 0) {
            markUnitDead(unitD);
            killCount.attacker++;
          }
          if (unitA.hp <= 0) {
            markUnitDead(unitA);
            killCount.defender++;
          }

          unitA.x += _battleRng() * 2.6 - 1.3;
          unitA.y += _battleRng() * 2.6 - 1.3;
          unitD.x += _battleRng() * 2.6 - 1.3;
          unitD.y += _battleRng() * 2.6 - 1.3;
        }

        // One man strikes one who can't strike back (a rider struck in the press, a people's specials). The exchange's maths, one way.
        function _meleeStrike(att, def, mult) {
          const _bst = window._battleStats;
          if (_bst && _bst.melee) _bst.melee[att.side][att.type]++;
          const dmg = (att.side === 'a'
            ? meleeStatDmg(att, def, atkDealMult * _statsGainMult * _mountainMult * _flankDmgMult * defFormationMod.takeMult * _defTake * mult)
            : meleeStatDmg(att, def, atkTakeMult * defFormationMod.dealMult * _defDeal * _defFlankMult
              * (defenderRegion.owner === II.utils.playerKey() ? _battleTreasurySnap.attackMult : (typeof _aiCombatBoost === 'function' ? _aiCombatBoost(defenderRegion.owner, _defBattleGen) : 1)) * mult)) * _blowPace;
          def.hp -= dmg;
          att._melee = def._melee = 30;
          if (Math.random() < _fxHitP) II.battle.vfx.struck(def, 8, _fxWait());
          applyHitMorale(def);
          if (dmg > 0 && Math.random() < _fxBloodP) II.battle.vfx.emit('blood', def.x, def.y, 1, { dir: def.side === 'a' ? -1 : 1, wait: _fxWait() });
          if (def.hp <= 0) {
            markUnitDead(def);
            if (def.side === 'd') killCount.attacker++; else killCount.defender++;
          }
        }

        // Each file fights the file before it, a flank and a rear count; then each cohort's
        // nerve, and its ground — the line bends (battle-sim-combat.js).
        II.battleSim.combat({ a: meleeAtkPool, d: meleeDefPool }, {
          exchange: (ua, ud, toD, toA) => _meleeExchange(ua, ud, toD, toA, (ua.x + ud.x) / 2),
          strike: _meleeStrike,
        }).breaks.forEach(b => pushLog((b.side === 'a' ? _atkName : _defName) + (b.rallied ? ': a breaking cohort rallies and holds!' : ': a cohort breaks and runs!'),
          (b.side === 'a') !== !!b.rallied ? '#ff8855' : '#88dd88'));

        // warrior_t2c: for 5 s after he routs a man still deals 40% damage.
        const _stillStriking = u => {
          if (!u.alive || !u.routed) return false;
          if (u._routedAt == null) u._routedAt = frameTick;
          return frameTick - u._routedAt < 5 * BATTLE_SIM_HZ;
        };
        if (_gm.dealWhileRouting) {
          const _routingAtk = [...attackerInfantry, ...attackerCavalry].filter(_stillStriking);
          // the foe sorted once (P6), those who fall meanwhile left out: the same order as sorting each time
          const _frontAtk = _routingAtk.length ? meleeDefPool.slice().sort((a, b) => a.x - b.x) : [];
          _routingAtk.forEach(u => {
            const _pool = _frontAtk.filter(e => e.alive && !e.routed);
            if (!_pool.length) return;
            const _tgt = pickMeleeFromFrontRank(_pool, _battleRng);
            if (!_tgt || !_tgt.alive) return;
            const _dmg = meleeStatDmg(u, _tgt, atkDealMult * 0.40);
            _tgt.hp -= _dmg * _blowPace;
            applyHitMorale(_tgt);
            if (_tgt.hp <= 0) {
              markUnitDead(_tgt);
              killCount.attacker++;
            }
          });
        }
        if (_defSkills.dealWhileRouting) {
          const _routingDef = [...defenderInfantry, ...defenderCavalry].filter(_stillStriking);
          const _frontDef = _routingDef.length ? meleeAtkPool.slice().sort((a, b) => b.x - a.x) : [];
          _routingDef.forEach(u => {
            const _pool = _frontDef.filter(e => e.alive && !e.routed);
            if (!_pool.length) return;
            const _tgt = pickMeleeFromFrontRank(_pool, _battleRng);
            if (!_tgt || !_tgt.alive) return;
            _tgt.hp -= meleeStatDmg(u, _tgt, _defDeal * 0.40) * _blowPace;
            applyHitMorale(_tgt);
            if (_tgt.hp <= 0) {
              markUnitDead(_tgt);
              killCount.defender++;
            }
          });
        }

        // enemyGrid(): the enemy army's _nearGrid (no strike moves anyone; earlier riders'
        // kills are read as figures are met).
        function tryCavImpactStrike(cav, enemyGrid, dmgMult) {
          if (!cav.alive || cav.routed || cav.type !== 'cav') return;
          if (cav.cavState !== 'approach' || !cav.chargeReady) return;
          const near = _gridNearest(enemyGrid(), cav.x, cav.y);
          if (!near) return;
          let nearest = near.t;
          let nd = near.d;
          if (!nearest || nd > 28) return;
          // (A charge into a flank or a back strikes harder, and shakes the cohort.)
          // (A horse charging a people's beast strikes at its terror's share — battle-traits.js.)
          _cavStrike(cav, nearest, dmgMult * II.battleSim.struckByHorse(cav, nearest) * II.battleTraits.chargeMult(cav, nearest));
          // (A trampling beast strikes the men along its path too, a kontos the man behind; a spear
          // wall strikes back, an evading man falls back.)
          II.battleTraits.trample(cav, nearest, (t, k) => _cavStrike(cav, t, dmgMult * k));
          II.battleTraits.afterCharge(cav, nearest, _meleeStrike);
          _cavPeel(cav);
          _cavImpactFx(cav, nearest);
        }
        // The flash once per battle, on the first charge to land (user, 2026-10-20); every later
        // impact throws sparks, and a squadron's wave its dust and a short shake (vfx.landed).
        function _cavImpactFx(cav, t) {
          if (!_chargeImpactShown) { _chargeImpactShown = true; II.battle.vfx.impact(cav.x, cav.y); }
          else II.battle.vfx.emit('spark', cav.x, cav.y, 3);
          II.battle.vfx.landed(cav, t);
        }
        // One rider's charge strikes one man, at a squadron's face.
        function _cavStrike(cav, t, dmgMult) {
          if (window._battleStats) {
            window._battleStats.cavChargesAttempted++;
            window._battleStats.cavChargesLanded++;
          }
          // (A braced side's army takes no shock from it — battle-sim-stratagems.js; nor
          // does an unshaken man's — battle-traits.js.)
          II.battleMorale.charged(t, II.battleSim.braced(t) || II.battleTraits.unshaken(t));

          // Single-target impact (v1.1 balance) — was a 4-figure splash; that compounded
          // with short re-arm into army-erasing strikes. The spike now lives entirely in
          // (attack + charge) on ONE target.
          {
            const armMit = Math.min(CC.armourCapPct, t.armour) / 100;
            let dmg = Math.max(1, (cav.attack + cav.charge) * (1 - armMit) - t.defence * CC.defenceVsAttackWeight);
            dmg = Math.max(1, dmg * dmgMult);
            t.hp -= dmg * _blowPace;
            t.hitTimer = 8;
            // Draw-only: the blow drives him back along the charge and the men beside him give way.
            const _hd = Math.hypot(t.x - cav.x, t.y - cav.y) || 1, _hx = (t.x - cav.x) / _hd, _hy = (t.y - cav.y) / _hd;
            const _hk = cav.traits && cav.traits.beast ? 17 : 11, _hBeast = t.traits && t.traits.beast;
            if (!_hBeast) {
              II.battle.vfx.shove(t, _hx, _hy, _hk * (0.7 + Math.random() * 0.5));
              (t.side === 'a' ? attackerInfantry : defenderInfantry).forEach(n => {
                if (n !== t && n.alive && !n.routed && Math.abs(n.x - t.x) < 24 && Math.abs(n.y - t.y) < 24) II.battle.vfx.shove(n, _hx, _hy, _hk * 0.35);
              });
            }
            applyHitMorale(t);
            // warrior_t3a: charge dumps 2× extra morale (total 3× normal hit), potentially routing.
            if ((cav.side === 'a' ? _gm : _defSkills).cavInstantRoutMoraleDump && t.alive && !t.routed) {
              t.morale = Math.max(0, (t.morale || 0) - CC.moraleHitPerSwing * 2 * _blowPace);
              if (t.morale <= 0) {
                t.routed = true;
              }
            }
            if (t.hp <= 0) {
              markUnitDead(t);
              if (!_hBeast) II.battle.vfx.fling(t, _hx, _hy, _hk);
              if (t.side === 'd') {
                killCount.attacker++;
              } else {
                killCount.defender++;
              }
            }
          }
        }

        const _cavBoostOf = gen => (gen && Array.isArray(gen.skills) && gen.skills.includes('warrior_t2a')) ? 0.30 : 0;
        const _genCavBoost = _cavBoostOf(battleGen);
        // Cataphract Supremacy (Parthia): its own cavalry never charges below ×1.2,
        // whatever the terrain — the enemy's horse gets nothing from it. The weather
        // comes after the floor: Parthian horse feel the mud like any (battle-weather.md §6a).
        const _cavTerrain = parthian => parthian ? Math.max(1.20, terrainMod.cavTerrain) * terrainMod.cavWeather : terrainMod.cavMult;
        // atkDealMult already carries Berserker Fury's +20% and the omen's dealMult (atkDealMultBase).
        const atkCavImpMult = atkDealMult * _statsGainMult * _mountainMult * formationMod.cavBonus * _cavTerrain(_parthiaAtk) * (_macedonAtkHA ? 1.55 : 1)
          * (1 + _genCavBoost) * (defFormationMod.cavTakeMult || 1);
        const defCavImpMult = _cavTerrain(_parthiaDef) * (omenMods.takeMult || 1) * (formationMod.cavTakeMult || 1) * defFormationMod.dealMult * defFormationMod.cavBonus * _defDeal * (_macedonAcross ? 1.55 : 1) * (1 + _cavBoostOf(_defBattleGen))
          * (defenderRegion.owner === II.utils.playerKey() ? _battleTreasurySnap.attackMult : (typeof _aiCombatBoost === 'function' ? _aiCombatBoost(defenderRegion.owner, _defBattleGen) : 1));

        let _gD = null, _gA = null;
        const _defGrid = () => _gD || (_gD = _nearGrid([defenderInfantry, defenderCavalry, defenderArchers]));
        const _atkGrid = () => _gA || (_gA = _nearGrid([attackerInfantry, attackerCavalry, attackerArchers]));
        attackerCavalry.forEach(c => tryCavImpactStrike(c, _defGrid, atkCavImpMult));
        defenderCavalry.forEach(c => tryCavImpactStrike(c, _atkGrid, defCavImpMult));
        // A people's specials (battle-traits.js): the cohorts a beast reaches are shaken; a maddened one
        // runs back through its own side, striking it; javelin men not yet in range throw as they come.
        II.battleTraits.tick(_meleeStrike, _throwJavelin).forEach(e => pushLog((e.side === 'a' ? _atkName : _defName) + ': ' + e.name + ' run amok!',
          e.side === 'a' ? '#ff8855' : '#88dd88'));


        _tickFalls();
        // Army morale: recomputed from the losses, never clamped at 100 (the HUD bar
        // clamps its own width). A wavering side loses whole cohorts.
        II.battleMorale.tick(_moraleTickSeconds * _blowPace, { a: battleCommand.mentality });
        II.battleMorale.breakStep(_battleRng, _blowPace).forEach(b => {
          pushLog((b.side === 'a' ? _atkName : _defName) + (b.rallied ? ': a breaking cohort rallies and holds!' : ': a cohort breaks and runs!'),
            (b.side === 'a') !== !!b.rallied ? '#ff8855' : '#88dd88');
        });
        II.battleMorale.autoRally().forEach(_rallied);
        morale.attacker = Math.max(0, II.battleMorale.value('a'));
        morale.defender = Math.max(0, II.battleMorale.value('d'));

        // One-off momentum callouts, the first time a side turns Wavering
        // (battle-morale.js bands — where its cohorts start to break).
        if (!battleFlags.breaking && II.battleMorale.band('a') === 'wavering') {
          battleFlags.breaking = true;
          pushCallout('BREAKING POINT', '#ff6644');
          pushLog('Our lines waver!', '#ff8855');
        }
        if (!battleFlags.wavering && II.battleMorale.band('d') === 'wavering') {
          battleFlags.wavering = true;
          pushCallout('ENEMY WAVERING', '#66ff66');
          pushLog(defenderName + ' falter!', '#88dd88');
        }
      }
    }

    // ── Victory celebration: gold particle bursts from winning units ──────────
    if (battlePhase === 'over' && attackerWon && frameTick % 8 === 0) {
      const _celebInf = attackerInfantry.filter(u => u.alive);
      if (_celebInf.length) {
        const _cu = _celebInf[Math.floor(Math.random() * _celebInf.length)];
        II.battle.vfx.emit('burst', _cu.x + (Math.random() * 6 - 3), _cu.y - 4, 3, { color: '#f0c840' });
      }
      if (frameTick % 24 === 0) {
        const _celebCav = attackerCavalry.filter(u => u.alive);
        if (_celebCav.length) {
          const _cc = _celebCav[Math.floor(Math.random() * _celebCav.length)];
          II.battle.vfx.emit('burst', _cc.x, _cc.y - 8, 4, { color: '#ffe060' });
        }
      }
    }

    // ── HUD sync (battle-hud.js): a plain snapshot every 4th tick ────────
    if (frameTick % 4 === 0) {
      // Each row [alive, as it started]; a people's special's only on a side that fields one.
      const _rows = (side, inf, cav, arc) => {
        const now = _hudRows(inf, cav, arc, true), st = _hudRowStart[side];
        return { hinf: [now.hinf, st.hinf], linf: [now.linf, st.linf], cav: [now.cav, st.cav], arc: [now.arc, st.arc],
          spec: st.spec ? [now.spec, st.spec] : null };
      };

      let _phase;
      if (battlePhase === 'advancing') _phase = 'advancing';
      else if (battlePhase === 'over') _phase = 'over';
      else if (II.battleMorale.band('a') === 'wavering' || II.battleMorale.band('d') === 'wavering') _phase = 'climax';
      else _phase = 'fighting';

      II.battle.hud.sync({
        phase: _phase,
        elapsed: (Date.now() - battleStartTime) / 1000,
        atk: {
          morale: morale.attacker,
          band: II.battleMorale.band('a'),
          breakdown: II.battleMorale.breakdown('a'),
          kills: killCount.attacker,
          rows: _rows('a', attackerInfantry, attackerCavalry, attackerArchers),
          bonuses: _hudCards.atk,
          general: _hudCards.general,
        },
        def: {
          morale: morale.defender,
          band: II.battleMorale.band('d'),
          breakdown: II.battleMorale.breakdown('d'),
          kills: killCount.defender,
          rows: _rows('d', defenderInfantry, defenderCavalry, defenderArchers),
          bonuses: _hudCards.def,
        },
      });
    }
  } // end sim()


  // Phase 3: omen → sky treatment. _battleOmen.id was set above when the omen
  // resolved (null for no-augury). Mapped via BATTLE_OMEN_SKIES; visual-only.
  const battleOmenId = (window._battleOmen && window._battleOmen.id) || 'none';
  // window._sandboxOmenSky ('storm'|'golden'|'overcast'|'ravens'|'none') forces a
  // treatment for testing; otherwise the rolled omen maps through BATTLE_OMEN_SKIES.
  const battleOmenSky = _omenSkyOf(battleOmenId);
  window._battleOmenSky = battleOmenSky;
  // The augury lifts: the combined weather's look and the omen's own sky (its golden glow, its
  // ravens, its lightning — its storm or overcast is the weather's now) sweep across the field
  // (reveal 0 → 1, advanced by loop()). Clouds already drifting stay unless the weather changes them.
  const _look = II.scene.weatherLook(battleWeather, battleSceneTheme && battleSceneTheme.ambient);
  battleAtmosphereOpts.omenSky = ['golden', 'ravens', 'lightning'].includes(battleOmenSky) ? battleOmenSky : 'none';
  battleAtmosphereOpts.sky = _look.sky;
  battleAtmosphereOpts.ambient = _look.ambient;
  battleAtmosphereOpts.weather = battleWeather;
  // Phase 5: an omen that speaks of the sky or the hour sets the light
  // (BATTLE_OMEN_LIGHTS); a grey sky with no light of its own keeps plain daylight
  // under its gloom; any other omen leaves the battle's own light.
  battleAtmosphereOpts.omenLight = _forcedLight
    || (window.BATTLE_OMEN_LIGHTS && window.BATTLE_OMEN_LIGHTS[battleOmenId])
    || (_look.sky !== 'none' ? 'day' : null);
  battleSceneOptions.light = battleAtmosphereOpts.omenLight || battleLight;
  battleAtmosphereOpts.reveal = _prefersReducedMotion ? 1 : 0;
  if (window.II && II.scene && typeof II.scene.initAtmosphere === 'function') {
    II.scene.initAtmosphere(battleAtmosphereOpts, { keepClouds: true });
  }

  // tact_t2b / tact_t3b: ambush — rolled once when the battle starts (_ambushRoll, above the hand-off to Battle V3).
  // Only possible in forest or hill terrain; result held in closure for sim().
  const _ambushActive = _ambushRoll(battleGen), _defAmbushActive = _ambushRoll(_defBattleGen);
  let _ambushFired = false, _defAmbushFired = false;

  // Slice 2: contact line (updated each combat tick) drives the front-rank press.
  window._battleContactX = battleW * 0.5;
  // The river a ford's men stand in (draw-only: wading, what the water takes): null on any other field, or on ice.
  const _fieldWater = II.scene.waterOf ? II.scene.waterOf(battleSceneOptions) : null;
  if (II.scene.setScarWater) II.scene.setScarWater(_fieldWater);
  _renderState.water = _fieldWater;
  II.battle.vfx.reset({
    dust: (battleSceneTheme && battleSceneTheme.snowGround) ? '#d6dcd8' : '#c2ad7e',
    snow: !!(battleSceneTheme && battleSceneTheme.snowGround),
    reduced: _prefersReducedMotion,
    kick: _kick, rate: _kickRate,
    track: { theme: battleSceneTheme, mud: _trampleMud, cover: battleCover, dry: !_churn },
    groundTop: BATTLE_HORIZON_Y + 3,
    water: _fieldWater,
  });
  let _chargeImpactShown = false;   // the charge-impact flash plays once per battle
  const _contactPts = [];           // where men traded blows this combat tick: x, y, x, y … (draw-only: the churn)
  const _bandsJoined = new Set();   // the stretches of the line (24 px bands) whose foot have met (draw-only: first contact)
  // Pila (visual only): Roman-style sides throw once as the lines close.
  const _pilaSides = {
    a: II.battleFormation.style(_atkArtFid).id === 'roman',
    d: II.battleFormation.style(_defArtFid).id === 'roman',
  };

  // Set when a paused frame must be repainted (the loop skips identical paused frames).
  let _pausedFrameDirty = true;
  setBattleCanvasRefit(() => {
    if (battleVersion !== thisBattleId) { setBattleCanvasRefit(null); return; }
    _rs = fitBattleCanvas(canvas, battleW, battleH);
    battleSceneOptions.renderScale = _rs;
    battleAtmosphereOpts.renderScale = _rs;
    if (II.scene && typeof II.scene.rescaleScars === 'function') II.scene.rescaleScars(_rs);
    _pausedFrameDirty = true;
  });

  // A beast hits the ground, where it lies: the thud, and the men near it thrown back. Draw-only.
  function _beastLands(u) {
    const x = u.x + (u.deathImpulse || 0), y = u.y + (u._impY || 0);
    II.battle.vfx.thud(x, y);
    allUnits().forEach(n => {
      const d = Math.hypot(n.x - x, n.y - y);
      if (n.alive && !(n.traits && n.traits.beast) && d > 0 && d < 40) II.battle.vfx.shove(n, (n.x - x) / d, (n.y - y) / d, 12 * (1 - d / 40));
    });
  }

  // Tick down the falls, once a combat tick (a man's hit timer runs by the sim step: battle-vfx.js).
  // When a fall finishes, leave a permanent corpse on the ground so the field strews with bodies
  // instead of them vanishing into thin air — each as he lies (his own picture, stampFallen); the
  // scene's blob only with none to lay.
  function _tickFalls() {
    allUnits().forEach(u => {
      if (!u.alive && u.deathTimer > 0) {
        u.deathTimer--;
        // A beast buckles on its feet until 8 (battle-render.js _drawCasualty): now it hits the ground.
        if (u.deathTimer === 8 && u.traits && u.traits.beast) _beastLands(u);
        if (u.deathTimer === 0 && window.II && II.scene && II.scene.stampCorpse
            && !(II.battleRender.stampFallen && II.battleRender.stampFallen(_renderState, u))) {
          II.scene.stampCorpse(u.x + (u.deathImpulse || 0), u.y, {
            color: u.color, type: u.type, theme: battleSceneTheme,
          });
        }
      }
    });
  }

  // Centralised kill transition — every death routes through here so the scar
  // layer can record the casualty exactly once. Combat math (morale, killCount)
  // stays at the call sites; this only owns alive/deathTimer + the bloodstain.
  function markUnitDead(unit) {
    if (!unit) return;
    unit.alive = false;
    if (unit.deathTimer == null || unit.deathTimer <= 0) unit.deathTimer = 12;
    if (unit._scarStamped) return;
    unit._scarStamped = true;
    // Slice 3: knockback away from the enemy — the casualty falls back from the blow
    // (attacker pitches left, defender pitches right). Math.random, not _battleRng.
    unit.deathImpulse = (unit.side === 'a' ? -1 : 1) * (5 + Math.random() * 5);
    if (window.II && II.scene && typeof II.scene.stampCasualty === 'function') {
      II.scene.stampCasualty(unit, { theme: battleSceneTheme, season: battleSeason });
    }
    II.battle.vfx.emit('blood', unit.x, unit.y, 3, { dir: unit.side === 'a' ? -1 : 1 });
  }

  // battle-graphics-v2 Phase 1: painting lives in js/battle-render.js. The stage
  // fields were set before the augury; the armies join them here, and the moving
  // ones are refreshed in draw().
  Object.assign(_renderState, {
    calloutY: BATTLE_CALLOUT_Y,
    atkArtFid: _atkArtFid, defArtFid: _defArtFid,
    atkFormations: II.flavour.formations(_atkStatsFid),   // the phalanx's pike frames (battle-render.js)
    defFormation: _defFormation,                          // an AI defender's own
    attackerInfantry, defenderInfantry, attackerCavalry, defenderCavalry, attackerArchers, defenderArchers,
    arrows, callouts,
    atlas: null, atlasRs: 0,   // per-battle sprite sheet, built by battle-render.js
    // Which sides field a general — drawn on the field by battle-render.js (display only).
    generals: {
      a: !!battleGen,
      d: !!_defBattleGen,
    },
    cheer: { a: 0, d: 0 },   // the sim tick a side's Rally cheer ends (battle-render.js)
    renderAlpha: 1,
    phase: battlePhase, formation: 'standard', attackerWon: false, paused: false, over: false,
  });

  // ── draw() — renders one frame of the battle scene ───────────────────────
  function draw() {
    if (battleVersion !== thisBattleId) return; // safety: orphaned loop dies here
    const st = _renderState;
    st.frameTick = frameTick;
    st.renderAlpha = _renderAlpha;
    st.renderScale = _rs;
    st.phase = battlePhase;
    st.formation = battleCommand.formation;
    st.attackerWon = attackerWon;
    st.paused = battlePaused;
    st.over = battleIsOver;
    st.camera = _opening ? II.battleMarch.camera(_opening, _renderAlpha) : null;
    st.generalAt = _opening ? II.battleMarch.generalAt(_opening) : null;
    // Engine v2: where each general stands (his command group rides there once the opening's march
    // has halted — till then the column leads him, battle-render.js), and the player's reach as a
    // ring on the ground (battle-sim-general.js).
    if (battlePhase !== 'over') {
      const _ga = II.battleSim.general('a'), _gd = II.battleSim.general('d');
      const _gp = regionOwnedByPlayer(attackerRegion) ? _ga : regionOwnedByPlayer(defenderRegion) ? _gd : null;
      st.genPlace = { a: _ga, d: _gd };
      st.genReach = _gp && !_gp.wounded && !st.generalAt && !st.camera
        ? { x: _gp.x, y: _gp.y, rx: _gp.reach.rx, ry: _gp.reach.ry, strong: _gp.lead != null } : null;
    } else { st.genPlace = null; st.genReach = null; }
    II.battleRender.drawFrame(st);
    // Engine v2: the player's moments, as markers over the field (battle-sim-ui.js).
    if (II.battleSim.ui) II.battleSim.ui.frame({ w: st.width, h: st.height, live: battlePhase === 'fighting',
      plan: battlePhase === 'pre-battle',
      side: regionOwnedByPlayer(attackerRegion) ? 'a' : regionOwnedByPlayer(defenderRegion) ? 'd' : null });

    // Bug fix: force losing side morale to 0 when battle ends by attrition
    if (battlePhase === 'over') {
      if (attackerWon)  morale.defender = 0;
      else              morale.attacker = 0;
    }

    // ── Result screen — DOM overlay fades in over the live battlefield ────────
    if (battleIsOver) {
      // Show the result card once (idempotent — if already shown, no-op)
      if (!window._brcShown) {
        window._brcShown = true;
        if (attackerWon && typeof SFX !== 'undefined' && SFX.armyCheer) SFX.armyCheer();

        // Compute battle honor classification
        const _startInf = numAtkHeavy + numAtkLight, _startCav = numAtkCav, _startArc = numAtkArc;
        // Your side's survivors are the men who stood, as _settleResult keeps them (the fled are lost
        // to the army); the defence's routed fall back inside the walls, so its rows count them.
        const _survInf  = attackerInfantry.filter(u => _leftOf(u, attackerWon)).length;
        const _survCav  = attackerCavalry.filter(u => _leftOf(u, attackerWon)).length;
        const _survArc  = attackerArchers.filter(u => _leftOf(u, attackerWon)).length;
        const _survDInf = defenderInfantry.filter(u => _leftOf(u, !attackerWon)).length;
        const _survDCav = defenderCavalry.filter(u => _leftOf(u, !attackerWon)).length;
        const _survDArc = defenderArchers.filter(u => _leftOf(u, !attackerWon)).length;
        const _startTotal = _startInf + _startCav + _startArc;
        const _survTotal  = _survInf + _survCav + _survArc;
        const _lossPct    = _startTotal > 0 ? 1 - (_survTotal / _startTotal) : 0;
        let _honor;
        if (attackerWon) {
          if (_lossPct < 0.20)      _honor = 'Decisive Victory';
          else if (_lossPct < 0.40) _honor = 'Hard-Won Victory';
          else                       _honor = 'Pyrrhic Victory';
        } else {
          if (_lossPct > 0.75)      _honor = 'Crushing Defeat';
          else                       _honor = 'Defeat';
        }
        window._lastBattleHonor = _honor;

        const mentLabel = { defensive:'Defensive', balanced:'Balanced', aggressive:'Aggressive' };
        let contextLine =
          battleTerrainName + ' · ' + II.weather.label(battleWeather) + '   ·   ' + defenderRegion.name +
          '   ·   ' + (mentLabel[battleCommand.mentality]||'') +
          ' / ' + ((FORMATION_INFO[battleCommand.formation] || {}).label || '');

        showBattleResultCard({
          attackerWon,
          attackerName: _atkName,
          defenderName: _defName,
          attackerOwner: _atkVisualFid, defenderOwner: _defVisualFid,
          playerIsAttacker: regionOwnedByPlayer(attackerRegion),
          atkInfLost: (numAtkHeavy + numAtkLight) - _survInf, atkCavLost: numAtkCav - _survCav, atkArcLost: numAtkArc - _survArc,
          atkInfLeft: _survInf,             atkCavLeft: _survCav,             atkArcLeft: _survArc,
          defInfLost: defenderInfantry.length - _survDInf, defCavLost: defenderCavalry.length - _survDCav, defArcLost: defenderArchers.length - _survDArc,
          defInfLeft: _survDInf,             defCavLeft: _survDCav,             defArcLeft: _survDArc,
          atkMorale: morale.attacker,
          defMorale: morale.defender,
          honor: _honor,
          contextLine,
          defenderRegionName: defenderRegion.name,
          retaken: attackerWon && !battleContext.relief && !battleContext.defence && !!II.settlement && II.settlement.isReconquest(defenderRegion),
          relieved: !!battleContext.relief,   // (the battle sandbox has no settlement.js)
          defended: !!battleContext.defence,  // a town of yours held, or lost (live-defence.js)
          // Engine v2: a side's general wounded leading the line — his army holds (generals.js).
          atkWounded: II.battleSim.generalWounded('a'), defWounded: II.battleSim.generalWounded('d'),
        });
      }
    }
  } // end draw()


  // ── Animation loop ────────────────────────────────────────────────────────
  // FIXED TIMESTEP. The loop used to call sim() exactly once per rendered frame,
  // which tied battle pace to frame rate: heavy render → slow battle, cheap render
  // (or a 120/144 Hz display) → fast battle. The sprite cache made rendering cheap
  // and exposed it as "battles run too quickly".
  //
  // sim() now advances on wall-clock at a constant BATTLE_SIM_HZ regardless of how
  // fast we draw, so pacing is identical on every machine and refresh rate. This
  // does not affect outcomes: the sim step SEQUENCE is unchanged and still fully
  // seed-determined — only how often steps are issued in real time.
  //
  // BATTLE_SIM_HZ is the single dial for overall battle speed (lower = slower).
  let _simAccumMs = 0;
  let _lastFrameMs = 0;
  let _renderAlpha = 1;   // 0..1 blend between the previous and current sim state
  let _lastPausedDrawMs = 0;
  // Phase 3.5: the omen's sky grade sweeps across the field as the augury lifts.
  const _OMEN_REVEAL_MS = 1400;
  let _revealT0 = 0;
  const _due = II.graphics ? II.graphics.limiter() : null;      // (the frame limit: graphics.js)
  function loop(nowTs) {
    if (battleVersion !== thisBattleId) return;
    if (_due && typeof nowTs === 'number' && !_due(nowTs)) { requestAnimationFrame(loop); return; }
    const now = (typeof nowTs === 'number') ? nowTs
      : ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now());
    if (!_lastFrameMs) _lastFrameMs = now;
    let dt = now - _lastFrameMs;
    _lastFrameMs = now;
    // A tab-switch or long hitch must not fast-forward the battle.
    if (!(dt >= 0) || dt > BATTLE_MAX_FRAME_MS) dt = BATTLE_SIM_STEP_MS;

    if (!battlePaused) {
      // II.battle.timeWarp (battle sandbox batches only) and, from the advance on, the
      // speed button issue more of the same fixed steps per frame: the step sequence — and
      // so the outcome — is unchanged. The button's only as far as the frame can afford them:
      // past 1×'s steps, BATTLE_SPEED_BUDGET_MS. A slow device goes as fast as it can.
      const _speed = battlePhase !== 'pre-battle' ? battleCommand.speed || 1 : 1;
      const _warp = Math.max(1, II.battle.timeWarp || 1) * _speed;
      // (Time slows while the player has a moment open — battle-sim-moments.js.)
      const _slow = II.battleSim.slow();
      _simAccumMs += dt * _warp * _slow;
      const _owed = _speed > 1 && _warp === _speed ? dt * _slow / BATTLE_SIM_STEP_MS : Infinity;
      let steps = 0, _extraFrom = 0;
      const _simFrom = performance.now();
      while (_simAccumMs >= BATTLE_SIM_STEP_MS && steps < BATTLE_SIM_MAX_CATCHUP * _warp) {
        sim();
        if (battleVersion !== thisBattleId) return;   // sim() can end the battle
        _simAccumMs -= BATTLE_SIM_STEP_MS;
        steps++;
        if (steps >= _owed) {
          const t = performance.now();
          if (!_extraFrom) _extraFrom = t;
          else if (t - _extraFrom > BATTLE_SPEED_BUDGET_MS) { _simAccumMs = 0; break; }
        }
      }
      // Too far behind to catch up — drop the backlog rather than spiral.
      if (steps >= BATTLE_SIM_MAX_CATCHUP * _warp) _simAccumMs = 0;
      _battleFrameCost.sim += performance.now() - _simFrom;
    } else {
      _simAccumMs = 0;                                 // no catch-up burst on resume
    }
    // How far we are between the last sim step and the next (0..1). draw() blends
    // positions by this, so a 40 Hz sim renders smoothly at any refresh rate.
    _renderAlpha = battlePaused ? 1 : Math.min(1, _simAccumMs / BATTLE_SIM_STEP_MS);
    if (battleAtmosphereOpts.reveal < 1) {
      if (!_revealT0) _revealT0 = now;
      battleAtmosphereOpts.reveal = Math.min(1, (now - _revealT0) / _OMEN_REVEAL_MS);
    }
    _renderState.weatherFx.tick(now);   // the weather's own clock (weather-fx.js)
    _tickGroundFade(now);               // the ground turning with the omen's weather (§7d)
    // Nothing animates while paused (every oscillator runs on sim ticks), so a
    // paused field repaints at 4 Hz — enough to show a formation change made
    // during the pause — or at once after a viewport refit.
    if (!battlePaused || _pausedFrameDirty || now - _lastPausedDrawMs >= 250) {
      const _drawFrom = performance.now();
      draw();
      _battleFrameCost.draw += performance.now() - _drawFrom;
      _lastPausedDrawMs = now;
      _pausedFrameDirty = !battlePaused;
    }
    _battleFrameCost.frames++;
    requestAnimationFrame(loop);
  }


  // Wire retreat button for this battle instance
  const _retreatBtn = document.getElementById('bcmd-retreat');
  if (_retreatBtn) {
    _retreatBtn.onclick = () => {
      if (battleIsOver) return;
      if (!retreatArmed) {
        retreatArmed = true;
        retreatTimer = 180;
        _retreatBtn.textContent = 'Confirm Retreat?';
        _retreatBtn.classList.add('is-armed');
        pushCallout('RETREAT?', '#ff6644');
        pushLog('Retreat considered — click again to confirm.', '#ff9977');
        return;
      }
      pushCallout('RETREATING', '#ff4422');
      pushLog('Tactical retreat from ' + defenderRegion.name + '.', '#ff6644');
      _unfought = battlePhase === 'pre-battle' && !battleContext.defence;   // (B27)
      battlePhase = 'over';
      battleIsOver = true;
      attackerWon  = false;
      II.battle.hud.end();
      // Every bed a retreat can leave running: before the charge, in the advance, or after.
      ['preBattle', 'march', 'battle'].forEach((id) => II.audio.stopBed(id));
      // A retreat is a lost battle, ended like one (a defence's, a relief's, an army's); the men still standing
      // withdraw with it, the fallen and the fled are lost. On top, what falling back costs the realm: not a defence's.
      if (!resultsApplied) {
        _applyResult(false, true);
        if (!battleContext.defence) {
          actions.retreatToll();
          log('Retreated from ' + defenderRegion.name + '. The fallen and the fled are lost.', 'wa');
        }
      }
    };
  }

  // Click to dismiss result and return to campaign. Use .onclick (not
  // addEventListener) so each battle REPLACES the handler instead of stacking a
  // new closure on the reused canvas every fight — the old battle's scope is then
  // free to be collected.
  canvas.onclick = () => {
    if (battleVersion !== thisBattleId) return;
    if (battleIsOver) returnToCampaign();   // returnToCampaign bumps battleVersion to stop the loop
  };

  // The augury lifts: the dimmed stage brightens (omens.css) as the omen's sky sweeps in.
  if (_battleAreaEl) _battleAreaEl.classList.remove('battle-augury');
  requestAnimationFrame(loop);
} // end startBattle()

// ── HUD / result card / return-to-campaign moved to battle-hud.js ──────────
// in the 2026-05 cleanup (Phase 6). The corresponding II.battle.* attachment
// lives there too; battle.js now defines only the orchestrator + simulation.

II.battle = Object.assign(II.battle || {}, {
  fitCanvas:   fitBattleCanvas,
  setRefit:    setBattleCanvasRefit,
  // Battle sandbox batch controls (0 / 1 = off): sim steps per frame multiplier,
  // and the pre-battle sim tick at which the charge is ordered automatically.
  timeWarp:       1,
  autoChargeTick: 0,
  // { sim, draw, frames } since the last read (ms summed), then zeroed: perf-hud.js's sim / draw split.
  frameCost() {
    const c = { sim: _battleFrameCost.sim, draw: _battleFrameCost.draw, frames: _battleFrameCost.frames };
    _battleFrameCost.sim = _battleFrameCost.draw = _battleFrameCost.frames = 0;
    return c;
  },
  // A frame of another battle loop (Battle V3's, battle-rts-view.js) into the same split.
  noteFrame(sim, draw) {
    _battleFrameCost.sim += sim;
    _battleFrameCost.draw += draw;
    _battleFrameCost.frames++;
  },
});
