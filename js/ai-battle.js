// ── AI BATTLE — quickBattle (non-animated resolver) ────────────────────────
// Extracted from ai.js in the 2026-05 cleanup (Phase 6). Same stat-aware
// aggregate the AI used before the split; consumed by ai.js's turn pipeline
// and by anywhere a non-animated battle resolution is needed.
// Load order: AFTER ai.js so II.ai exists; both contribute to II.ai.
//
// Dependencies (all globals from earlier-loaded files):
//   - COMBAT_CONSTANTS, getUnitStats   (data.js)
//   - treasuryStrain                   (treasury-strain.js)
//   - G                                (state.js)
//   - politics.activeModifiers         (politics.js, optional)
// ───────────────────────────────────────────────────────────────────────────

// Fast (non-animated) battle used by the AI — stat-aware aggregate (unit-depth).
// Returns win/loss and troop losses for both sides.

function _qbFactionTier(fid, cls) {
  const p = G.troopProgress && G.troopProgress[fid];
  if (!p) return 1;
  return Math.max(1, Math.min(3, Number(p[cls]) || 1));
}

// The auto-resolve's numbers for the battle the campaign fights (battle-mode.js): Simple's, fitted to engine v2; Advanced's,
// fitted to Battle V3 — its own keys over them (quickResolve.advanced). A storm is the same battle in either mode (siege-battle.js): its own
// (_qbStorm, set while quickBattle resolves one — bug list A31).
let _qbQAdv = null, _qbStorm = false;
function _qbQ() {
  const Q = COMBAT_CONSTANTS.quickResolve, adv = Q.advanced;
  if (_qbStorm || !adv || !(typeof G !== 'undefined' && G && G.battleMode === 'advanced')) return Q;
  if (!_qbQAdv || _qbQAdv.src !== adv) _qbQAdv = { src: adv, Q: Object.assign({}, Q, adv) };
  return _qbQAdv.Q;
}

// A side's four counts and the class each is of.
const QB_LINES = [['troops', 'heavy'], ['lightInf', 'light'], ['cavalry', 'cav'], ['archers', 'arc']];

// A man's worth in a battle (docs/features/Implemented/combat-rebalance.md §9; the numbers and why in
// COMBAT_CONSTANTS.quickResolve): his class's weight × how long he lasts against a typical blow,
// on the scale the AI's bars were set on. An archer's at the attacking weight; a defence's archers
// count more (_qbSideWorth).
function _qbWorth(st, cls) {
  const Q = _qbQ();
  const lasts = (st.hp || 1) / ((1 - Math.min(COMBAT_CONSTANTS.armourCapPct, st.armour || 0) / 100)
    * Math.max(1, Q.worthBlow - COMBAT_CONSTANTS.defenceVsAttackWeight * (st.defence || 0)));
  return (cls === 'arc' ? Q.worthArc : cls === 'cav' ? Q.worthCav : cls === 'light' && Q.worthLight ? Q.worthLight : 1) * Math.pow(lasts, Q.worthToughExp)
    * (Q.worthTier && st.tier > 1 ? Math.pow(Q.worthTier, st.tier - 1) : 1) / Q.worthUnit;   // (a rank's own, beyond its toughness: Advanced's)
}
/** A side's power before the field, its morale and the walls: attacking, or holding its ground —
 *  its archers and horse by the screen in front of them. */
function _qbSideWorth(S, defending) {
  const Q = _qbQ(), n = S.n;
  const foot = n.troops + n.lightInf;
  const arcK = _qbScreen(foot + n.cavalry, Q.screenArc * n.archers, Q.screenArcFloor, Q.screenArcExp)
    * (defending ? Q.worthArcDef / Q.worthArc : 1);
  const cavK = _qbScreen(foot, Q.screenCav * n.cavalry, Q.screenCavFloor, Q.screenCavExp);
  return S.worth + S.worthArc * (arcK - 1) + S.worthCav * (cavK - 1);
}
function _qbScreen(screen, need, floor, exp) {
  return need > 0 ? floor + (1 - floor) * Math.pow(Math.min(1, screen / need), exp) : 1;
}
/** A damage multiplier (the AI's combat boost, treasury strain) as realtime feels it. */
function _qbDealK(m) { return Math.pow(m, _qbQ().dealExp); }

// A side's strength. A host's unit records count each at its own rank, a hired one at its band's
// tree and edge, as the battle map fields them; what its counts hold beyond the records (a
// garrison, the city's share of a merged defence) fights at the faction's unlocked tier. Every
// unit used to count at the unlocked tier: a veteran no better than a recruit.
function _qbAggregateSide(region, fid) {
  const n = {}, left = {};
  QB_LINES.forEach(([k, cls]) => { n[k] = Math.max(0, Number(region[k] || 0)); left[cls] = n[k]; });
  let attack = 0, attackArc = 0, chargeSum = 0, defW = 0, armW = 0, morW = 0, worth = 0, worthArc = 0, worthCav = 0;
  // A people's specials, by their traits: its beasts and armoured horse, and its answers to the enemy's
  // (the spear wall, the hunter, the heavy bolt — _qbAnswer).
  const beasts = { n: 0, worth: 0 }, armouredHorse = { n: 0, worth: 0 }, answers = {};
  const SW = _qbQ().specialWorth;
  const add = (st, cls, k, sp) => {
    attack += k * st.attack; defW += k * st.defence; armW += k * st.armour; morW += k * st.morale;
    // (a special's own fitted worth once it has one — SPECIAL_UNITS worth, Advanced's own in specialWorth; null reads its
    // stats)
    const own = st.worth != null && sp && SW && SW[sp.id] != null && sp.worth ? SW[sp.id] / sp.worth : 1;
    const w = k * (st.worth != null ? st.worth * own : _qbWorth(st, cls));
    worth += w;
    if (cls === 'cav') { chargeSum += k * (st.charge || 0); worthCav += w; }
    if (cls === 'arc') { attackArc += k * st.attack; worthArc += w; }
    const T = sp && sp.traits;
    if (!T) return;
    if (T.beast) { beasts.n += k; beasts.worth += w; }
    else if (T.armoured && cls === 'cav') { armouredHorse.n += k; armouredHorse.worth += w; }
    ['spearWall', 'hunter', 'heavyBolt'].forEach(t => { if (T[t]) answers[t] = (answers[t] || 0) + k; });
  };
  (Array.isArray(region.units) ? region.units : []).forEach(u => {
    if (!u || !(left[u.cls] > 0)) return;
    left[u.cls]--;
    // its rank, a band's edge, a special's own (armies-special.js), by the men it has left
    const fc = Number(u.figureCount), whole = II.armies.unitFullFigures(u), k = Number.isFinite(fc) && whole > 0 ? Math.min(1, Math.max(0, fc / whole)) : 1;
    let st = II.armies.unitStats(u, fid);
    // (a fitted worth is a tier I man's: its rank by how much longer it lasts)
    if (st.worth != null && st.tier > 1) st = Object.assign({}, st, { worth: st.worth * _qbWorth(st, u.cls) / _qbWorth(II.armies.unitStats({ cls: u.cls, tier: 1, special: u.special }, fid), u.cls) });
    add(st, u.cls, k, u.special ? II.armies.specialById(u.special) : null);
  });
  // the men with no records — a town's garrison: at the tier its battles have earned (veterancy.js garrisonTier; the
  // custom battle's page has no veterancy.js, and its seats are no towns: the unlocked tier)
  QB_LINES.forEach(([, cls]) => { if (left[cls] > 0) add(getUnitStats(fid, cls, typeof garrisonTier === 'function' ? garrisonTier(region, cls, fid) : _qbFactionTier(fid, cls)), cls, left[cls]); });
  // a garrison's specials, each a unit of its own at tier I (a city keeps no rank)
  (II.armies.garrisonSpecials ? II.armies.garrisonSpecials(region) : []).forEach(g => {
    if (region.afoot && g.sp.cls === 'cav') {   // (dismounted: a light foot soldier, as _qbAfoot makes a host's)
      n.lightInf += g.n;
      add(II.armies.unitStats({ cls: 'light', tier: 1 }, fid), 'light', g.n);
      return;
    }
    const key = QB_LINES.find(([, c]) => c === g.sp.cls)[0];
    n[key] += g.n;
    add(II.armies.unitStats({ cls: g.sp.cls, tier: 1, special: g.sp.id }, fid), g.sp.cls, g.n, g.sp);
  });
  const totalFig = n.troops + n.lightInf + n.cavalry + n.archers;
  return {
    n,
    inf: n.troops + n.lightInf,
    cav: n.cavalry,
    attack,
    attackArc,                        // the archers' share of it (the field's arrows factor, below)
    chargeSum,
    avgDef: totalFig > 0 ? defW / totalFig : 0,
    avgArm: totalFig > 0 ? armW / totalFig : 0,
    avgMor: totalFig > 0 ? morW / totalFig : 55,
    totalFig,
    worth,                            // Σ _qbWorth (the power, attacking)
    worthArc,                         // the archers' share of it
    worthCav,                         // the horse's
    beasts, armouredHorse, answers,   // a people's specials, by their traits (_qbAnswer)
    fortPow: Math.max(0, Number(region.fort || 0)) * 2,
  };
}
// What a side's answers take of the enemy's beasts and armoured horse (unique-units plan §3, fitted to
// realtime — COMBAT_CONSTANTS.quickResolve.answers): each kind loses its worth × the sum, over the
// answers, of answering units per unit of it × the answer's share, at most `max`. In realtime the
// spear wall breaks the beasts' charge, the hunters madden them, the heavy bolt maddens them and goes
// through the cataphracts' armour; counted by their stats alone, an answer was worth no more here
// than any unit of its class.
function _qbAnswer(S, foe) {
  const Q = _qbQ().answers;
  if (!Q) return;
  [['beast', foe.beasts], ['armouredHorse', foe.armouredHorse]].forEach(([kind, it]) => {
    if (!it.n || !it.worth) return;
    const shares = Q[kind] || {};
    let r = 0;
    Object.keys(shares).forEach(t => { r += (S.answers[t] || 0) / it.n * shares[t]; });
    const taken = it.worth * Math.min(Q.max, r);
    foe.worth -= taken;
    foe.worthCav -= taken;
  });
}

// ── The field (docs/features/Implemented/battle-weather.md §11) ── the terrain and the weather the realtime
// battle would fight under (II.weather.field: TERRAIN_TABLE with the weather on top), so the
// auto-resolve and the AI's choice of fights feel them as the battle does.
//   The field a defender is attacked on: its town's, from where the attacker stands (a river
//   crossed, a pass, a strait), its own at its walls; null with no weather system (an even field).
function _qbFieldOf(attacker, defender) {
  if (!(typeof II !== 'undefined' && II.weather && II.weather.field) || !defender || defender.id == null) return null;
  // (a host stands at its locationId; a town's garrison marching out comes from the town itself)
  const from = attacker && (attacker.locationId != null ? attacker.locationId
    : (typeof R === 'function' && R(attacker.id) === attacker ? attacker.id : null));
  return II.weather.field(defender, from, { walls: Number(defender.fort || 0) > 0 });
}
// Fitted to engine v2's battles, both sides played as the AI plays (combat-rebalance.md §11; first, battle-weather.md §24):
//   the defender's archers weigh defArrowWeight × in what the field takes from the arrows — they shoot at the whole advance — but keep
//   arcFloor of their weight, fighting hand to hand;
//   the ground's melee defence holds at `hold` of the hit formula's own: melee is not the whole battle;
//   an attacker's penalty on the ground (a river, a landing) counts as its power attackExp.
const QB_FIELD_FIT = { defArrowWeight: 4, hold: 0.38, arcFloor: 0.15, attackExp: 0.56 };

// A side's power on the field as a share of its even-field power: its archers' attack by what the
// weather leaves the arrows, its charge by the cavalry's factor (a Parthian's horse untroubled by the
// ground, as in battle.js), an attacker's whole weight by the ground's attack factor (none with a Terrain Expert: expert).
function _qbFieldK(S, f, fid, attacking, expert) {
  const base = S.attack + S.chargeSum * 0.25;
  if (!f || base <= 0) return 1;
  const cav = fid === 'parthia' ? Math.max(1.2, f.cavTerrain) * f.cavWeather : f.cavMult;
  // (never below arcFloor: archers whose arrows the field spoils still fight hand to hand)
  const arcK = Math.max(QB_FIELD_FIT.arcFloor, 1 - (attacking ? 1 : QB_FIELD_FIT.defArrowWeight) * (1 - f.arrowAccuracy));
  const pow = (S.attack - S.attackArc) + S.attackArc * arcK + S.chargeSum * cav * 0.25;
  return pow / base * (attacking && !expert ? Math.pow(f.attackerAttackMult, QB_FIELD_FIT.attackExp) : 1);
}
// How much longer a defender holds on ground that gives it melee defence: the realtime hit is
// attack − 0.5 × (defence + bonus) (battle.js), so in melee it lasts hit / (hit − 0.5 × bonus) as
// long; the battle as a whole, QB_FIELD_FIT.hold of that.
// (Advanced's: × groundK by the field's terrain — Battle V3's holder stands on its ground's own rise and woods)
function _qbHold(A, D, f) {
  const GK = _qbQ().groundK, g = (f && GK && GK[f.terrain]) || 1;
  const b = f && f.defDefBonus;
  if (!b || !A.totalFig) return g;
  const hit = Math.max(1, A.attack / A.totalFig - 0.5 * D.avgDef);
  return g * (1 + QB_FIELD_FIT.hold * (hit / Math.max(1, hit - 0.5 * b) - 1));
}
/** For the AI's choice of fights: how much stronger the field makes this defender against this
 *  attacker (the defender's power is multiplied by it; 1 on an even field). */
function _qbFieldRatio(attacker, defender, field) {
  const f = field !== undefined ? field : _qbFieldOf(attacker, defender);
  if (!f) return 1;
  const A = _qbAggregateSide(attacker, attacker.owner || attacker.faction || 'neutral');
  const D = _qbAggregateSide(defender, defender.owner || 'neutral');
  const kA = _qbFieldK(A, f, attacker.owner || attacker.faction, true);
  return kA > 0 ? _qbFieldK(D, f, defender.owner, false) * _qbHold(A, D, f) / kA : 1;
}

// A general in a side's power: being there (he leads, rallies and plays his stratagems), and his skills (COMBAT_CONSTANTS.quickResolve.
// generalK, .skills, a storm's .storm.skills by the side's role).
function _qbSkillsK(gen, field, stormRole) {
  const QR = _qbQ();
  if (!gen) return 1;
  const T = stormRole ? QR.storm.skills : QR.skills;
  let k = stormRole ? 1 : QR.generalK;
  ((gen && gen.skills) || []).forEach(id => {
    const e = T[id];
    if (!e || (e.ground && !(field && (field.terrain === 'forest' || field.terrain === 'hill')))) return;
    k *= stormRole ? e[stormRole] : e.k;
  });
  return k;
}

/** How a side's general judges a field battle, as its battle has him (battle.js, battle-rts-view.js): his own character
 *  (generals.js generalCharacter), else his people's from its doctrine; yours none — in battle you are the general. */
function _qbCharacter(gen, fid) {
  if (!fid || fid === 'neutral' || II.utils.isPlayerKey(fid)) return 'steady';
  const own = gen && II.generals && II.generals.character ? II.generals.character(gen) : null;
  if (own) return own;
  const doc = typeof AI_DOCTRINES !== 'undefined' ? AI_DOCTRINES[fid] : null, ag = doc ? (doc.identity || doc).aggression : null;
  return ag != null && II.battleSim && II.battleSim.aiPersona ? II.battleSim.aiPersona(ag) : 'steady';
}
/** A side's power × its general's character (COMBAT_CONSTANTS.quickResolve.character, by seat). */
function _qbCharacterK(gen, fid, attacking) {
  const T = _qbQ().character, e = T && T[_qbCharacter(gen, fid)];
  return e ? (attacking ? e.a : e.d) : 1;
}

/** A landing's field: the shore, under the town's weather (armies.js forces it on a fought one). */
function _qbLanding(target) {
  const w = II.weather.at(target);
  return Object.assign(II.weather.mods(w, 'shore'), { terrain: 'shore', weather: w });
}

/** opts.field: the field to fight on (II.weather.field's row) — the battle sandbox's own choice;
 *  none given, the defender's town as the attacker comes at it this turn. */
// A storm of walls (siege-v2.md §14k) is fought as the storm battle fights it (siege-battle.js): both
// sides on foot — a horseman a light foot soldier, his people's special left with his horse — and no
// field; its walls are what the works made of them, less as their arrows are silenced
// (COMBAT_CONSTANTS.quickResolve.storm).
function _qbAfoot(s) {
  const cav = Math.max(0, Number(s.cavalry) || 0);
  return Object.assign({}, s, { afoot: true, lightInf: Math.max(0, Number(s.lightInf) || 0) + cav, cavalry: 0,
    units: Array.isArray(s.units) ? s.units.map(u => (u && u.cls === 'cav' ? Object.assign({}, u, { cls: 'light', special: null }) : u)) : s.units });
}
/** What a storm has against the walls (siege.js stormOf): 'ladders', 'tower' (a way up), 'ram' (the
 *  gate open), 'both', or 'breach' (a mine counts: it is fired as the storm begins). */
function _qbStormClass(storm) {
  const W = SIEGE_WORKS, w = storm.works || {}, of = (list, id) => list.find(x => x.id === id) || {};
  const walls = [of(W.wall, w.left), of(W.wall, w.right)];
  if (storm.breached || walls.some(x => x.breach)) return 'breach';
  const open = !!of(W.gate, w.gate).opens, up = walls.some(x => x.way);
  return open && up ? 'both' : open ? 'ram' : up ? 'tower' : 'ladders';
}
// (the walls' level, their height: the storm's, else the defender's; the battery's stones and bolts as
// fewer arrows from the walls, and on walls 3 against their towers' engines)
function _qbStormWalls(storm, defender) {
  const S = COMBAT_CONSTANTS.quickResolve.storm, w = storm.works || {}, cats = Number(w.catapults) || 0, balls = Number(w.ballistae) || 0;
  const lvl = Math.max(1, Math.min(3, Math.round(storm.lvl != null ? storm.lvl : Number(defender.fort) || 1)));
  const fire = (storm.wallFire == null ? 1 : storm.wallFire) * (1 - S.battery.fire * Math.min(4, cats + S.battery.ballista * balls));
  const engines = lvl >= 3 ? 1 + S.engines.walls / (1 + S.engines.silence * (cats + S.engines.ballista * balls)) : 1;
  const bars = (w.barricades || []).length;   // (the garrison's barricades across the streets)
  // (a flat-roofed town: men from its reserve on its roofs, over its streets)
  const town = II.siegeScene && window.SIEGE_TOWN_LOOKS && SIEGE_TOWN_LOOKS[II.siegeScene.townOf(defender.owner, defender)], cls = _qbStormClass(storm);
  const roofs = town && town.roofArchers ? S.roofs[cls] : 1;
  // (the weather it is fought in: the storm's own, else the town's this turn — siege-v2.md §15l)
  const sky = storm.weather != null ? storm.weather : II.weather && II.weather.at ? II.weather.at(defender) : 'clear';
  const thin = 1 - S.small.k * Math.max(0, 1 - QB_LINES.reduce((t, [k]) => t + Math.max(0, Number(defender[k]) || 0), 0) / S.small.below);   // (too few to man its walls)
  return S.walls[cls] * S.level[lvl - 1] * (1 + S.fire * (fire - 1)) * engines * (1 + S.barricade * bars) * roofs * thin * (S.weather[sky] || 1);
}

// opts: { field — the field's hand (else the battle's own), storm — a storm of walls (siege.js stormOf,
// its wallFire), even — no luck in it (the AI's odds: its ratio ≥ 1, the attacker is the favourite) }.
/** The general a town's defence fights under: a host's of its owner on its tile, else one of the player's there. */
function _qbDefGeneral(defender, fid) {
  if (typeof armyGeneral === 'function') for (const h of Object.values((typeof G !== 'undefined' && G && G.armies) || {})) {
    if (!h || h.locationId !== defender.id || h.faction !== fid) continue;
    const gen = armyGeneral(h);
    if (gen) return gen;
  }
  return (fid === II.utils.playerKey() && typeof getGeneralAtRegion === 'function' ? getGeneralAtRegion(defender.id) : null);
}
function quickBattle(attacker, defender, opts) {
  const was = _qbStorm;
  _qbStorm = !!(opts && opts.storm);   // a storm reads its own numbers in either mode, its worth helpers too (_qbQ)
  try { return _qbResolve(attacker, defender, opts); } finally { _qbStorm = was; }
}
function _qbResolve(attacker, defender, opts) {
  const atkFaction = attacker.owner || 'neutral';
  const defFaction = defender.owner || 'neutral';
  const QR = _qbQ();
  const storm = opts && opts.storm, atk0 = attacker, def0 = defender;
  if (storm) { attacker = _qbAfoot(attacker); defender = _qbAfoot(defender); }

  const A = _qbAggregateSide(attacker, atkFaction);
  const D = _qbAggregateSide(defender, defFaction);
  // each side's answers to the other's beasts and armoured horse (above)
  _qbAnswer(A, D);
  _qbAnswer(D, A);
  // Each side's general: the attacker's own, the defender's with a host on its tile, else one of the player's there.
  const _qbGen = army => (typeof armyGeneral === 'function') ? armyGeneral(army) : null;
  const genA = _qbGen(attacker);
  const genD = _qbDefGeneral(defender, defFaction);
  // the field's hand (above)
  const field = storm ? null : opts && opts.field !== undefined ? opts.field : _qbFieldOf(attacker, defender);
  const fieldA = _qbFieldK(A, field, atkFaction, true, !!(genA && (genA.skills || []).includes('tact_t2c')));
  const fieldD = _qbFieldK(D, field, defFaction, false) * _qbHold(A, D, field);

  // What each side deals, as a multiplier on its blows (realtime's atkDealMult): the player's
  // treasury strain, an AI side's combat boost (ai-decision-smarts Pillar A: aiCombatMult × general
  // prowess; in AI-vs-AI both sides get it, so it nets fair).
  const _qbStr = typeof treasuryStrain === 'function' ? treasuryStrain(typeof G !== 'undefined' && G ? G.gold : 0) : { attackMult: 1, moraleMult: 1 };
  let dealA = 1, dealD = 1;
  if (atkFaction === II.utils.playerKey()) dealA *= _qbStr.attackMult;
  if (defFaction === II.utils.playerKey()) dealD *= _qbStr.attackMult;
  if (typeof _aiCombatBoost === 'function') {
    if (atkFaction !== II.utils.playerKey() && atkFaction !== 'neutral') {
      dealA *= _aiCombatBoost(atkFaction, genA);
    }
    if (defFaction !== II.utils.playerKey() && defFaction !== 'neutral') dealD *= _aiCombatBoost(defFaction, genD);
  }
  // (the player's missions: what it deals, what it takes, where it stands)
  const _missionAt = rid => (typeof getMissionBattleBuffs === 'function' ? getMissionBattleBuffs(rid) : { attackMult: 1, takeMult: 1 });
  if (atkFaction === II.utils.playerKey()) { const m = _missionAt(attacker.locationId != null ? attacker.locationId : attacker.id); dealA *= m.attackMult; dealD *= m.takeMult; }
  else if (defFaction === II.utils.playerKey()) { const m = _missionAt(defender.id); dealD *= m.attackMult; dealA *= m.takeMult; }
  // Army morale (battle-morale.js §4e): each side's start from the same inputs the realtime battle
  // reads — discipline and the player's politics, missions and treasury strain; the generals' skills
  // apart. Walls stay in the walls' factor, not here.
  const startA = II.battleMorale.sideStart({ region: attacker, statsFid: atkFaction, gen: genA, enemyGen: genD, missionRegionId: attacker.locationId, skillsApart: true });
  const startD = II.battleMorale.sideStart({ region: defender, statsFid: defFaction, gen: genD, enemyGen: genA, skillsApart: true }) - ((storm && storm.pressure) || 0);
  // The generals' skills.
  const skillA = _qbSkillsK(genA, field, storm ? 'a' : null) * (storm ? 1 : _qbCharacterK(genA, atkFaction, true));
  const skillD = _qbSkillsK(genD, field, storm ? 'd' : null) * (storm ? 1 : _qbCharacterK(genD, defFaction, false));

  // ── Power-ratio resolution (docs/features/Implemented/combat-rebalance.md §4, §9) ──────
  // The old 45-round attrition loop dealt power-scale damage (hundreds) into
  // stack-scale pools (single digits) and handed nearly every battle to the
  // defender (§2). The ratio of two powers replaced it; since §9 the power is
  // fitted to the battle sandbox's realtime battles, so the auto-resolve gives
  // what the battle would have: each side's men's worth (_qbSideWorth), the
  // attacker's edge and a people's own (Gaul's fury), the walls, the army's
  // starting morale, and what it deals as realtime feels it. The AI decides
  // with the same power (_aiStatPow / _aiRegionDefPow), so decision and outcome
  // don't diverge.
  const _clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // (a storm's blows and nerve count for more, or differently by side: it is the blows and the nerve that end it — .storm)
  const _pow = (S, defending, deal, start) => _qbSideWorth(S, defending)
    * (storm ? Math.pow(deal, QR.storm.dealExp) : _qbDealK(deal))
    * Math.pow(start / 100, storm ? (defending ? QR.storm.startExp.d : QR.storm.startExp.a) : QR.startMoraleExp);
  const PA = _pow(A, false, dealA, startA) * (storm ? QR.storm.attackerEdge : QR.attackerEdge) * (QR.attackerIdentity[atkFaction] || 1) * fieldA * skillA;
  const walls = storm ? _qbStormWalls(storm, def0) : 1 + QR.wallsPerLevel * Math.max(0, Number(defender.fort || 0));
  const PD = _pow(D, true, dealD, startD) * (QR.defenderIdentity[defFaction] || 1) * walls * fieldD * skillD;

  // Seeded battle RNG when available (battle.js) — the sandbox's seeded batch
  // mode reaches quick resolution. Falls back to Math.random. A storm's luck is
  // the storm's (siege-sim.js: the spread of its log, the realtime storm's own).
  const _rng = (typeof _battleRng === 'function') ? _battleRng : Math.random;
  let ratio;
  if (opts && opts.even) ratio = PA / Math.max(0.01, PD);
  else if (storm) ratio = PA * Math.exp(QR.storm.luck * Math.sqrt(-2 * Math.log(1 - _rng())) * Math.cos(2 * Math.PI * _rng())) / Math.max(0.01, PD);
  else {
    const _sp = QR.rollSpread;
    const rollA = (1 - _sp) + _rng() * 2 * _sp;
    const rollD = (1 - _sp) + _rng() * 2 * _sp;
    ratio = (PA * rollA) / Math.max(0.01, PD * rollD);
  }
  const win = ratio >= 1;

  // Losses from the ratio, as realtime counts them (dead + fled): a near win is
  // bloody, a dominant win cheap; a repulsed attacker is routed; a defence that
  // held still bleeds by how close it was. A win routs the defence (capture
  // resets the garrison to the occupation token anyway). A storm's are its own:
  // a repulse breaks the storm at half, a lost forum costs the garrison all.
  const SQ = QR.storm;
  const atkFrac = storm
    ? (win ? _clamp(SQ.winLossNum / ratio - SQ.winLossOff, SQ.winLossMin, SQ.winLossMax) : SQ.repulse)
    : win
      ? _clamp(QR.winLossNum / ratio - QR.winLossOff, QR.winLossMin, QR.winLossMax)
      : _clamp(QR.lossBase + QR.lossSlope * (1 - ratio), QR.lossBase, QR.lossMax);
  const defFrac = storm
    ? (win ? SQ.defRout : _clamp(SQ.defBleed * ratio, SQ.defBleedMin, SQ.defBleedMax))
    : win ? QR.defRout : _clamp(QR.defBleed * ratio, QR.defBleedMin, QR.defBleedMax);

  // Every troop type bleeds at its side's rate: archers never fell, nor a defence's horse, and a
  // beaten defence lost all its foot and none of the rest. (A storm's horse, fought as light foot,
  // are lost as horse.)
  const nOf = (S, s0) => (storm ? Object.assign({}, S.n, { lightInf: S.n.lightInf - Math.max(0, Number(s0.cavalry) || 0),
    cavalry: S.n.cavalry + Math.max(0, Number(s0.cavalry) || 0) }) : S.n);
  const _lost = (n, f) => Object.fromEntries(QB_LINES.map(([k]) => [k, Math.min(n[k], Math.round(f * n[k]))]));
  const attackerLost = _lost(nOf(A, atk0), atkFrac), defenderLost = _lost(nOf(D, def0), defFrac);

  return {
    win,
    attackerLost,                     // { troops, lightInf, cavalry, archers }
    defenderLost,
    // the sums the battle sandbox reads
    attackerInfantryLeft: Math.max(0, A.inf - attackerLost.troops - attackerLost.lightInf),
    attackerInfantryLost: attackerLost.troops + attackerLost.lightInf,
    attackerCavalryLost: attackerLost.cavalry,
    defenderInfantryLost: defenderLost.troops + defenderLost.lightInf,
    ratio,                            // the powers' ratio, rolls in (the battle sandbox's fit)
  };
}

// Expose for the few call sites that still use the bare global.
window.quickBattle = quickBattle;

// ── NAVAL fast resolver (naval-combat Phase 2) ──────────────────────────────
// Fleet-vs-fleet auto-resolution, parallel to quickBattle. A "fleet" is an army
// with army.ships[] (warships) and/or embarked army.units[] land troops (weak
// marines per NAVAL_CONSTANTS.embark*). Warships are the durable bodies (hull is
// the HP pool); marines add a discounted boarding punch and drown with their ships.
// An auto-resolved fight at sea is the fight, with nothing drawn and no omen: every ship a unit (battle-sea-sim.js).
// opts: { terrain, weather, or zone — the sea zone whose weather this turn it is }.
const seaRules = () => II.seaBattle.sim;
function navalQuickBattle(attacker, defender, opts) {
  opts = opts || {};
  const weather = opts.weather || (opts.zone != null && II.weather ? II.weather.at(String(opts.zone)) : null);
  return seaRules().run(attacker, defender, { terrain: opts.terrain, weather, level: G.difficulty });
}
window.navalQuickBattle = navalQuickBattle;

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.ai = Object.assign(II.ai || {}, {
  quickBattle: quickBattle,
  navalQuickBattle: navalQuickBattle,
  seaRules: seaRules,
  character: _qbCharacter,
});
