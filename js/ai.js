// ── 9. AI SYSTEM ──────────────────────────────────────────────────────────────

// Runs one turn of AI logic for all AI-controlled factions.
// Each faction: collects income, optionally recruits, potentially attacks.

// Returns an augmented defender object that includes ALL armies stationed there
function effectiveDefender(region, helpers) {
  // helpers: armies from next door come to its defence too (armies-support.js).
  // EVERY stack of the REGION'S OWNER standing on the tile bolsters its defence
  // — not just one (two hosts on a capital both defend it). Player armies carry
  // the player's key (or none, legacy: keyed by homeRegion owner); AI field hosts
  // carry army.faction — both count, so AI armies defend their tile and the player
  // can be intercepted symmetrically.
  const subs = G.diplomacy && G.diplomacy.subjects;
  // (asked a thousand times and more an AI's turn: a plain loop)
  let armies = [];
  for (const a of Object.values(G.armies)) {
    if (a.locationId !== region.id) continue;
    const fac = a.faction || (R(a.homeRegionId) && R(a.homeRegionId).owner);
    if (fac === region.owner || (subs && subs[fac] && subs[fac].liege === region.owner)      // a subject's army in its liege's city (subjects-army.js)
      || (subs && subs[region.owner] && subs[region.owner].liege === fac)) armies.push(a);    // a liege's in its subject's
  }
  if (helpers) armies = armies.concat(helpers);
  if (!armies.length) return region;
  let t = 0, l = 0, c = 0, ar = 0;
  armies.forEach(a => {
    t += a.troops || 0; l += a.lightInf || 0; c += a.cavalry || 0; ar += a.archers || 0;
  });
  if (t + l + c + ar === 0) return region;
  return {
    ...region,
    troops:   (region.troops || 0)   + t,
    lightInf: (region.lightInf || 0) + l,
    cavalry:  (region.cavalry || 0)  + c,
    archers:  (region.archers || 0)  + ar,
    units:    armies.flatMap(a => Array.isArray(a.units) ? a.units : []),   // ranked; the garrison isn't
    _mergedArmyId:  armies[0].id,             // back-compat: first host
    _mergedArmyIds: armies.map(a => a.id),    // all hosts on the tile
  };
}

// After a battle against an effective defender, split each troop type's losses between the
// garrison and EVERY merged army on the tile, pro rata to what each fielded of it. (The garrison
// used to take the whole infantry toll and the armies their share of it again.)
function applyMergedDefenderLosses(defRegion, result, augmented, attackerWon) {
  const ids = (augmented._mergedArmyIds && augmented._mergedArmyIds.length)
    ? augmented._mergedArmyIds
    : (augmented._mergedArmyId ? [augmented._mergedArmyId] : []);
  const armies = ids.map(id => G.armies[id]).filter(Boolean);
  const lost = result.defenderLost || {};
  const shares = armies.map(() => ({}));
  QB_LINES.forEach(([k]) => {
    const total = Math.max(1, augmented[k] || 0), toll = Math.max(0, lost[k] || 0);
    const fromCity = Math.min(defRegion[k] || 0, Math.round(toll * (defRegion[k] || 0) / total));
    defRegion[k] = Math.max(k === 'troops' ? 1 : 0, (defRegion[k] || 0) - fromCity);
    let left = toll - fromCity;
    const pool = armies.reduce((s, a) => s + (a[k] || 0), 0);
    armies.forEach((a, i) => {
      // the last host mops up the rounding, so the pool's loss is exact
      const take = Math.min(a[k] || 0, left, i === armies.length - 1 ? left : Math.round((toll - fromCity) * (a[k] || 0) / Math.max(1, pool)));
      shares[i][k] = take; left -= take;
    });
  });
  // the garrison's specials fall with their class (armies-special.js)
  if (II.armies.garrisonSpecialLosses) II.armies.garrisonSpecialLosses(defRegion, lost, augmented);
  armies.forEach((army, i) => _applyOneMergedArmyLoss(defRegion, army, shares[i], attackerWon));
}
// One merged host absorbs its share of the defence's losses (veterancy-aware).
function _applyOneMergedArmyLoss(defRegion, army, lost, attackerWon) {
  if (typeof ensureArmyTierComposition === 'function') ensureArmyTierComposition(army);
  if (typeof ensureArmyStackXp === 'function') ensureArmyStackXp(army);
  const before = typeof countLevySlots === 'function' ? countLevySlots(army) : 0;
  applyHostLosses(army, lost);
  if (typeof ensureArmyTierComposition === 'function') ensureArmyTierComposition(army);
  if (typeof ensureArmyStackXp === 'function') ensureArmyStackXp(army);
  const stacksLost = Math.max(0, before - (typeof countLevySlots === 'function' ? countLevySlots(army) : 0));
  const fid = typeof armyFidForVeterancy === 'function' ? armyFidForVeterancy(army) : II.utils.playerKey();
  const alive = (army.troops || 0) + (army.lightInf || 0) + (army.cavalry || 0) + (army.archers || 0);
  if (typeof grantArmyBattleExperience === 'function' && alive > 0) {
    grantArmyBattleExperience(army, fid, { won: !attackerWon, stacksLost });
  }
  if (alive <= 0) {
    const gen = armyGeneral(army);
    if (gen) {
      gen.armyId = null;
      // playtest BUG5: the PLAYER's general survives to be re-appointed, but an
      // AI commander has no re-appointment flow — leaving the record behind
      // orphaned it forever (and littered the map with markers).
      if (gen.faction) delete G.generals[gen.id];
      else log(gen.name + "'s army was destroyed defending " + defRegion.name + ".", 'wa');
    }
    delete G.armies[army.id];
  }
}

// A battle's losses ({ troops, lightInf, cavalry, archers }) off a host, through its unit records
// (distributeQuickBattleLossesToUnits: the veterans fall least). Its counts are their shadow,
// rebuilt from them every end of turn, so a loss written to the counts alone came back.
function applyHostLosses(army, lost) {
  if (!army || !lost) return;
  if (typeof migrateStacksToUnits === 'function') migrateStacksToUnits(army);   // an old army: records first
  const recs = Array.isArray(army.units) && army.units.length > 0;
  QB_LINES.forEach(([k, cls]) => {
    const n = Math.max(0, Math.min(army[k] || 0, lost[k] || 0));
    if (!n) return;
    if (recs) distributeQuickBattleLossesToUnits(army, cls, n);
    else army[k] -= n;
  });
}

/** Muster city was lost but the army is in the field: re-point home to a Roman city; do not delete the army. */
function reassignRomanArmyMusterAfterHomeLost(army) {
  const fromAdj = adj(army.locationId).find(id => R(id)?.owner === II.utils.playerKey());
  const homeAdj = adj(army.homeRegionId).find(id => R(id)?.owner === II.utils.playerKey());
  const roma = G.regions.find(r => r.id === 'roma_cap' && r.owner === II.utils.playerKey());
  const anyRoman = G.regions.find(r => r.owner === II.utils.playerKey());
  const dest = fromAdj || homeAdj || (roma && roma.id) || (anyRoman && anyRoman.id);
  if (!dest) return false;
  army.homeRegionId = dest;
  const gen = armyGeneral(army);
  if (gen) gen.homeRegionId = dest;
  return true;
}

let _turnReport = { income:0, breakdown:'' };
window._aiReplayQueue = [];

// ── improved-ai Phase 1 — visible AI field hosts ─────────────────────────────
// docs/features/Implemented/improved-ai.md §2 / ai-diplomacy-implementation-plan.md P1.
// A thin, visible, interceptable mobile layer ON TOP of the proven legacy
// expansion engine (which is left untouched for behaviour parity — Phase 2's
// brain unifies them). Each great power maintains up to 3 real G.armies hosts,
// faction-tagged, AI-generalled, drawn from a slice of a frontier garrison
// (no force from thin air), marching one region/turn and resolving contact
// through the existing quickBattle / capture path.
const _AI_BALANCE = {
  maxHosts: 5,
  // Past maxHosts, one more host for each hostCities cities, and one more for each extraHostGold above its reserve while
  // its income covers its upkeep, up to twice that — and never more than hostCeiling times maxHosts (_aiHostCap): you have
  // no cap but your gold, and the AI's piled up unspent (generals-and-late-game.md §7c, §7d: with no ceiling a power
  // reached 71).
  extraHostGold: 400, hostCities: 8, hostCeiling: 3,
  // Parity-lite income counts tier/building/stipend value, so the multiplier
  // damps the resulting jump rather than boosting a bare region.income sum.
  greatPowerIncomeMult: 0.85,
  tribeIncomeMult: 0.85,
  // Feel-cost keystone stays, but generous-but-finite (the plan flagged the
  // first-pass numbers as the cause of the perma-consolidate death-spiral).
  aiUpkeepMult: 0.5,
  espionageCadence: 3,
  // Aggression tuning — the AI was passive because every gate stacked against
  // offence. These open it back up so factions/tribes actually fight.
  consolidateGoldFloor: 45,     // flat (was doctrine-reserve×0.4 → rich = perma-consolidate)
  extraHostSpareGarrison: 5,    // muster extra hosts when a region can spare this many
  warDeclBase: 0.30,            // base chance/turn an eligible faction declares on Rome
  warDeclAggr: 0.40,            // + aggression × this
  aiSuicideRatio: 2.4,          // only skip the war if Rome is THIS× stronger (was 1.6)
  warOpinionSoft: -15,          // border-opportunist factions declare at this opinion
  defendThreat: 1.85,           // posture→defend only above this local threat ratio
  localWarWeakDefPow: 6,        // exposed Roman border city threshold
  localWarHostAdvantage: 1.35,  // host must beat the local defender by this much
  localWarStrategicCap: 3.8,    // do not pick fights when Rome is overwhelmingly stronger
  localWarMinContactTurns: 4,   // no instant first-contact wars
  // ── AI Decision Smarts & Strength (docs/features/Implemented/ai-decision-smarts.md) ──
  // These are the NORMAL baseline (Normal is a no-op that reads these defaults);
  // easy/hard override in DIFFICULTY_CONSTANTS §23. Normal now carries real teeth.
  aiCombatMult: 1.08,           // Pillar A: AI-side attack + morale, land & sea, both resolvers
  aiGeneralProwess: 1.0,        // Pillar A: scales the AI general's battle contribution (proxy)
  aiRecruitCostMult: 0.85,      // Pillar D: AI muster/reinforce cost scale
  aiBuildCostMult: 0.90,        // Pillar D: AI fort/building/development cost scale
  // (aiForesightHops removed 2026-08-29 — declared here and overridden per
  //  difficulty, but no AI code ever read it. See docs/features/Implemented/final-cleanup-before-launch.md A3.)
  maxConcentratedHosts: 2,      // Pillar B (Phase 2): hosts stacked on one objective
  huntWeaknessBonus: 1.8,       // Pillar B (Phase 2): target-score weight on the beatable margin
  rearGarrisonFloor: 5,         // Pillar B (Phase 2): free min rear-city garrison (tier-scaled)
  assaultMemoryTurns: 3,        // Pillar B (Phase 2): reactive-defense window
  aiBoldness: 1.0,              // Pillar C (Phase 3): willingness to commit at closer odds
  aiAnswerExtra: 0,             // combat ticks (0.44 s each) on top of its character's to answer you on the field
  conquestConsolidateTurns: 3,  // churn damping: turns a host holds a fresh conquest before its next attack
  capitalGuard: true,           // R1/R2: pin/recall ONE host when the capital is threatened
  capitalGuardMargin: 1.0,      // threat >= garrison * this ⇒ the capital needs a host
};
if (typeof window !== 'undefined') {
  window.AI_BALANCE = _AI_BALANCE;
  window.aiToggleDebug = function aiToggleDebug(force) {
    if (typeof G === 'undefined') return false;
    G.aiDebug = (typeof force === 'boolean') ? force : !G.aiDebug;
    if (typeof log === 'function') log('AI debug ' + (G.aiDebug ? 'enabled' : 'disabled') + '.', 'ev');
    return G.aiDebug;
  };
}

// ── AI Decision Smarts helpers (docs/features/Implemented/ai-decision-smarts.md) ──────────
// Difficulty-scaled cost + combat dials live on _AI_BALANCE (baked per level by
// applyDifficulty). Read live so the current run's difficulty is always honoured.
function _aiBal() {
  return (typeof _AI_BALANCE !== 'undefined' && _AI_BALANCE)
    ? _AI_BALANCE
    : ((typeof window !== 'undefined' && window.AI_BALANCE) || {});
}
/** Pillar D: scale a base recruit/reinforce gold cost by aiRecruitCostMult. */
function _aiRecruitCost(base) { return Math.max(0, Math.round(base * (_aiBal().aiRecruitCostMult || 1))); }
/** Pillar D: scale a base fort/building/development gold cost by aiBuildCostMult. */
function _aiBuildCost(base)   { return Math.max(0, Math.round(base * (_aiBal().aiBuildCostMult   || 1))); }
/**
 * Pillar A: the combat multiplier for an AI-controlled side — difficulty
 * aiCombatMult × a bounded general-prowess boost (general level, capped at the
 * skill cap of 8). Returns 1 for the player and neutral. Used by
 * quickBattle, the player-facing startBattle, AND the AI's own beatability math
 * so it commits to fights it can now win. In AI-vs-AI both sides get it → fair.
 */
function _aiCombatBoost(faction, general) {
  if (!faction || faction === II.utils.playerKey() || faction === 'neutral') return 1;
  const bal = _aiBal();
  const cm = bal.aiCombatMult || 1;
  const gp = bal.aiGeneralProwess || 0;
  const lvl = (general && typeof general.level === 'number') ? Math.min(general.level, 8) : 0;
  return cm * (1 + lvl * gp * 0.02);
}
if (typeof window !== 'undefined') {
  window._aiRecruitCost = _aiRecruitCost;
  window._aiBuildCost   = _aiBuildCost;
  window._aiCombatBoost = _aiCombatBoost;
}

function _aiHostsOf(fid) {
  return Object.values(G.armies || {}).filter(a => {
    if (!a || a.faction !== fid) return false;
    if (a.marchOnCapital) return false;   // a story's host marches on your capital by itself (politics-caesar.js caesarRebelsAct)
    // naval-combat: fleets are a separate domain — the land host brain must never
    // try to march/attack with a navy (it sits on a sea zone). A dedicated naval
    // routine handles them.
    if (typeof isNavalArmy === 'function' && isNavalArmy(a)) return false;
    // Older saves / earlier PRs tagged hosts with `faction` but not always
    // `owner`; quickBattle keys faction stats from owner, so normalise here.
    if (!a.owner) a.owner = fid;
    return true;
  });
}
function _aiHostTotal(h) {
  return (h.troops || 0) + (h.lightInf || 0) + (h.cavalry || 0) + (h.archers || 0);
}
// Power scalar for any region-like object (garrison or army host), attacking: the
// men's worth quickBattle fights with (_qbAggregateSide → _qbSideWorth, ai-battle.js,
// combat-rebalance.md §9), so tier, faction tilts and the mix match the resolver. On the
// scale the attackRatio thresholds were set on (a tier-1 host weighs what it did at ÷22).
// Falls back to raw count if ai-battle.js is not loaded (sandbox / tests).
function _aiStatPow(region, fid) {
  if (typeof _qbAggregateSide !== 'function') {
    return (region.troops || 0) + (region.lightInf || 0) + (region.cavalry || 0) * 1.5 + (region.archers || 0);
  }
  return _qbSideWorth(_qbAggregateSide(region, fid || region.owner || 'neutral'), false);
}
function _aiHostPower(h) {
  // Pillar A: an AI host self-assesses at its buffed strength (combat mult +
  // general prowess, as the resolver counts it), so beatability/target scoring
  // commit to fights it can win.
  const m = _aiCombatBoost(h.owner, (typeof armyGeneral === 'function') ? armyGeneral(h) : null);
  return _aiStatPow(h, h.owner) * (typeof _qbDealK === 'function' ? _qbDealK(m) : m);
}
/** How many hosts it may field: its difficulty's maxHosts and one for each hostCities cities it holds; with gold above its
 *  reserve and an income that covers its upkeep, one more for each extraHostGold, up to twice that; hostCeiling times
 *  maxHosts at the most (generals-and-late-game.md §7c, fix 5, and §7d). */
function _aiHostCap(fid, owned, doc) {
  const B = _AI_BALANCE, most = B.maxHosts * (B.hostCeiling || 3), S = _aiStratRec(fid);
  const base = Math.min(most, B.maxHosts + Math.floor(owned.length / (B.hostCities || 8)));
  const spare = ((G.aiGold && G.aiGold[fid]) || 0) - ((doc && doc.goldReserve) || 150);
  if (spare <= 0 || _aiFactionIncome(owned) <= ((S && S.upkeep) || 0)) return base;
  return Math.min(most, base * 2, base + Math.floor(spare / (B.extraHostGold || 400)));
}
function _aiPruneHosts(fid) {
  _aiHostsOf(fid).forEach(h => {
    if (_aiHostTotal(h) > 0) return;
    const gen = armyGeneral(h);
    if (gen) delete G.generals[gen.id];
    delete G.armies[h.id];
  });
}
// How much stronger a town's defence is against this attacker this turn, as the auto-resolve deals
// it: its terrain as he comes at it (a river crossed, a pass) and its weather (ai-battle.js
// _qbFieldRatio), over the attacker's own edge (his people's too: Gaul's fury) and his general's — the
// AI's choice of fights and the fight it gets don't diverge.
function _aiFieldK(attacker, target) {
  if (typeof _qbFieldRatio !== 'function' || !target) return 1;
  const QR = _qbQ(), fid = attacker && (attacker.owner || attacker.faction);
  const eff = effectiveDefender(target), field = _qbFieldOf(attacker, eff);
  return _qbFieldRatio(attacker, eff, field) / (QR.attackerEdge * (QR.attackerIdentity[fid] || 1) * _qbSkillsK(armyGeneral(attacker), field, null));
}
function _aiRegionDefPow(target) {
  const eff = effectiveDefender(target);
  const fid = eff.owner || target.owner || 'neutral';
  // Pillar A: a defender owned by an AI faction defends at its buffed strength
  // too, so AI-vs-AI beatability stays self-consistent (both sides scaled; vs
  // the player this is 1, since the player's own mods live in the resolvers).
  const _cm = _aiCombatBoost(fid, null);
  if (typeof _qbAggregateSide !== 'function') {
    const raw = (eff.troops || 0) + (eff.lightInf || 0) + (eff.cavalry || 0) * 1.5 + (eff.archers || 0);
    return raw * (1 + (target.fort || 0) * 0.18) * _cm;
  }
  // Holding its ground (its archers count for more) behind its walls, as quickBattle has it.
  const QR = _qbQ();
  return _qbSideWorth(_qbAggregateSide(eff, fid), true) * (1 + (target.fort || 0) * QR.wallsPerLevel) * _qbDealK(_cm) * _qbSkillsK(_qbDefGeneral(eff, fid), _qbFieldOf(null, eff), null);
}
function _aiDebug(fid, msg) {
  if (typeof G === 'undefined' || !G || !G.aiDebug) return;
  const name = _aiFactionName ? _aiFactionName(fid) : fid;
  if (typeof diploNews === 'function') diploNews((G && G.turn) || 1, name + ': ' + msg, 'ai_debug');
  else if (typeof log === 'function') log('[AI] ' + name + ': ' + msg, 'ev');
}
function _aiRomeWarPreviewAllowed(fid) {
  if (typeof AI_DOCTRINES === 'undefined' || !AI_DOCTRINES || !II.utils.aiDoctrineFor(fid)) return true;
  const f = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[fid];
  if (!f || !f.contact) return false;
  if (f.state === 'war') return true;
  if (f.state !== 'peace' && f.state !== 'cold_war') return false;
  const age = ((G && G.turn) || 1) - (f.contactTurn || ((G && G.turn) || 1));
  return f.state === 'cold_war' || age >= (_AI_BALANCE.localWarMinContactTurns || 4);
}
function _aiCanTargetRegion(fid, target, flags, opts) {
  if (!target || target.owner === fid) return false;
  if (target.isSea) return false;   // water zones are neutral pass-through — never a conquest target
  if (II.tutorial && II.tutorial.holdsAi && II.tutorial.holdsAi() && II.utils.isPlayerKey(target.owner)) return false;   // Tutorial mode's tour (tutorial.js)
  if (flags && (flags.isFriendly || flags.isAllied) && target.owner === II.utils.playerKey()) return false;
  if (II.subjects && !II.subjects.mayTarget(fid, target)) return false;   // a subject's order, or its liege's enemies first (subjects-army.js)
  // The shared war gate (diplomacy.js canWage): FvF truces, never your own subjects' land (or your liege's, if
  // you are the subject), and a power bound to you by a pact or a truce leaves your clients alone (D7).
  if (target.owner !== II.utils.playerKey()) return typeof canWage === 'function' ? canWage(fid, target) : true;
  // your own subject never turns on you (canWage refuses it; the war preview below must not let it through)
  const S = G.diplomacy && G.diplomacy.subjects;
  if (S && S[fid] && II.utils.isPlayerKey(S[fid].liege)) return false;
  if (typeof canWage === 'function' && canWage(fid, target)) return true;
  return !!(opts && opts.allowRomeWarPreview && _aiRomeWarPreviewAllowed(fid));
}
function _aiTotalFactionPower(fid) {
  let sum = 0;
  for (const r of G.regions || []) {
    if (r.owner !== fid) continue;
    sum += _aiStatPow(r, fid);
  }
  for (const a of Object.values(G.armies || {})) {
    const owner = a && (a.faction || (R(a.homeRegionId) && R(a.homeRegionId).owner));
    if (owner !== fid) continue;
    sum += _aiHostPower(a);
  }
  return sum;
}
function _aiMaybeDeclareLocalWar(fid, target, host, doc) {
  if (!target || target.owner !== II.utils.playerKey()) return true;
  if (typeof canWage === 'function' && canWage(fid, target)) return true;
  if (typeof AI_DOCTRINES === 'undefined' || !AI_DOCTRINES || !II.utils.aiDoctrineFor(fid)) return true;
  const f = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[fid];
  if (!f || !f.contact) return false;
  if (f.state !== 'peace' && f.state !== 'cold_war') return false;
  // An ultimatum you met buys its window of peace — from this road to war too (D15).
  if (f._ultimatumCooldownUntil && ((G && G.turn) || 1) < f._ultimatumCooldownUntil) return false;
  const minAge = _AI_BALANCE.localWarMinContactTurns || 4;
  if (f.state !== 'cold_war' && II.diplomacy.metAge(f) < minAge) return false;   // met in person (one known of old too)

  const defPow = _aiRegionDefPow(target);
  const hostPow = _aiHostPower(host);
  const weakLimit = _AI_BALANCE.localWarWeakDefPow || 8;
  const localEdge = _AI_BALANCE.localWarHostAdvantage || 1.12;
  if (defPow > weakLimit && hostPow < defPow * localEdge) return false;
  if ((f.opinion || 0) > -10 && hostPow < defPow * 1.8) return false;

  const romePow = Math.max(1, _aiTotalFactionPower(II.utils.playerKey()));
  // Its strength, and every power already hostile to you beside it (coalitions step 3, diplomacy-v3.md §12.4).
  const facPow = Math.max(1, II.diplomacy.hostileBloc(fid).reduce((s, h) => s + _aiTotalFactionPower(h), _aiTotalFactionPower(fid)));
  const cap = _AI_BALANCE.localWarStrategicCap || 3.8;
  if (romePow > facPow * cap) {
    _aiDebug(fid, 'skipped local war at ' + target.name + ' (Rome too strong overall)');
    return false;
  }

  // Same idempotence as _aiDeclareWarNow: diploEnterWar no-ops when already at
  // war, but the event/news/replay below would still announce it again.
  if (f.state === 'war') return false;
  const name = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  if (!II.diplomacy.openWar(fid, II.utils.playerKey(), 'ai_declare')) return false;
  // the scene (their square, their call to war), at the turn start before the notice — as a formal declaration's
  if (II.cutscene) II.cutscene.queue('war', { by: fid, on: II.utils.playerKey() });
  if (typeof addOpinionModifier === 'function') {
    addOpinionModifier(fid, { id: 'they_declared_war', label: 'They declared war on us',
      value: -20, decayPerTurn: 1, expiresTurn: ((G && G.turn) || 1) + 12 });
  }
  if (typeof diploQueueEvent === 'function') {
    diploQueueEvent({
      factionId: fid, kind: 'war_declared',
      color: (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].light) || '#d05030',
      title: name + ' declares war on ' + II.flavour.playerName(),
      text: name + ' has crossed the frontier after finding ' + target.name +
        ' exposed. Their armies are moving before ' + II.flavour.t('council') + ' can answer.',
    });
  }
  if (typeof diploNews === 'function') {
    diploNews((G && G.turn) || 1, name + ' declared war on ' + II.flavour.playerName() + ' at ' + target.name, 'war_player');
  }
  // R6: opportunist local wars get the same replay card as surprise wars —
  // previously only _aiDeclareWarNow pushed one, so these looked like unprovoked
  // conquest cards with no declaration.
  if (Array.isArray(window._aiReplayQueue)) {
    window._aiReplayQueue.push({ type: 'war_declared', fid });
  }
  _aiDebug(fid, 'declared local opportunist war for ' + target.name);
  return true;
}
function _aiAttackRatioForTarget(doc, target) {
  // combat-rebalance: quickBattle now resolves by TRUE power ratio (attacker
  // wins at ≥1.0), so this returns the required margin over the defender.
  // Doctrine attackRatio is already authored in margin units (1.10–1.50,
  // lower = bolder; posture-scaled). aiBoldness (the difficulty dial) divides —
  // a bolder AI commits closer to parity. The old 0.6 default and the 0.9
  // AI-vs-AI cap were LOSING ratios under a resolver that actually resolves;
  // both were scar tissue around the broken loop.
  const base = (doc && doc.attackRatio) || 1.15;
  const bold = (typeof _aiBal === 'function' && _aiBal().aiBoldness) || 1;
  // AI-vs-AI stays opportunistic-but-not-suicidal — but floors at 1.08, not
  // parity: on Hard, boldness dragged every AI-vs-AI commit to the 1.02 floor
  // → coin-flip wars → the musical-chairs churn. The player-facing floor stays
  // 1.02 so Hard still presses the player at near-parity.
  if (target && target.owner !== II.utils.playerKey()) return Math.max(1.08, Math.min(base, 1.15) / bold);
  return Math.max(1.02, base / bold);
}
function _aiIsGreatPower(fid) {
  return !!(typeof AI_DOCTRINES !== 'undefined' && AI_DOCTRINES && II.utils.aiDoctrineFor(fid));
}
function _aiAgendaWeight(fid, region) {
  if (!_aiIsGreatPower(fid) || !region) return 1;
  return (typeof _aiAgendaMult === 'function') ? _aiAgendaMult(fid, region) : 1;
}
function _aiTargetScore(fid, doc, fromRegion, target, hostPow, flags) {
  if (!target) return -Infinity;
  const agenda = _aiAgendaWeight(fid, target);
  const defPow = _aiRegionDefPow(target);
  const value = (target.income || 0) + 6;
  const weak = Math.max(0, (hostPow || 0) - defPow * _aiAttackRatioForTarget(doc, target));
  const dist = fromRegion ? Math.sqrt((target.fx - fromRegion.fx) ** 2 + (target.fy - fromRegion.fy) ** 2) : 0;
  // Pillar B: hunt weakness — weight the beatable margin by huntWeaknessBonus so
  // the AI prefers soft, winnable targets (difficulty-scaled; tune by feel).
  const _hw = (_aiBal().huntWeaknessBonus) || 1;
  let score = value + weak * 5 * _hw - dist * 45;
  if (_aiIsGreatPower(fid)) {
    score *= agenda;
    // The historical agenda should be the default gravity. Non-agenda targets
    // are still legal, but only become attractive once local agenda targets are
    // exhausted or strategically weak.
    if (agenda <= 1) score -= 32;
    if (flags && flags.fullWar && target.owner === II.utils.playerKey()) score += 20;
    // An old rival's town draws harder, an old friend's less (HISTORICAL_TIES, diplomacy-v3.md §7).
    const hm = II.diplomacy.historyTargetMult(fid, target.owner);
    if (hm !== 1) score = score > 0 ? score * hm : score / hm;
  }
  return score;
}
// Valid offensive targets adjacent to a position. With allowRomeWarPreview,
// the host can notice exposed Roman border cities before the formal war state
// exists; the actual attack still declares first through diplomacy.
function _aiAdjTargets(fromId, fid, flags, opts) {
  return adj(fromId).map(R).filter(t => {
    return _aiCanTargetRegion(fid, t, flags, opts);
  });
}
// The town of least cost, the first in the list among equals. A town's defence only adds to its cost, and reckoning
// it is most of an AI turn's time (bug list M22): so the towns are taken by the least each could cost (its cost
// undefended, `least`), and the search ends where that alone is more than the best found. towns: [{ r, least, cost }].
function _aiLeastCostTown(towns) {
  towns.forEach((c, i) => { c.i = i; });
  towns.sort((a, b) => (a.least - b.least) || (a.i - b.i));
  let best = null, bc = Infinity;
  for (const c of towns) {
    if (c.least > bc) break;
    const cost = c.cost(_aiRegionDefPow(c.r));
    if (cost < bc || (best && cost === bc && c.i < best.i)) { bc = cost; best = c; }
  }
  return best ? best.r : null;
}
function _aiNearestEnemyRegion(fromRegion, fid, flags, counterOnly, doc) {
  // Nearest AND weak: cost = distance × (1 + defence). Great powers should
  // pounce on the soft tribe next door, not march past it at a fortress.
  const towns = [];
  for (const r of G.regions) {
    if (!_aiCanTargetRegion(fid, r, flags, { allowRomeWarPreview: true })) continue;
    if (counterOnly && r.owner !== II.utils.playerKey()) continue;
    const dx = (r.fx - fromRegion.fx), dy = (r.fy - fromRegion.fy);
    const dist = Math.sqrt(dx * dx + dy * dy) + 0.02;
    const agenda = _aiAgendaWeight(fid, r);
    const nonAgendaDrag = (_aiIsGreatPower(fid) && agenda <= 1) ? 1.8 : 1;
    const hist = II.diplomacy.historyTargetMult(fid, r.owner);
    const cost = defPow => dist * nonAgendaDrag * (1 + defPow * 0.05) / agenda / hist;
    towns.push({ r, cost, least: cost(0) });
  }
  return _aiLeastCostTown(towns);
}
function _aiNearestAgendaEnemyRegion(fromRegion, fid, flags, counterOnly) {
  if (!_aiIsGreatPower(fid) || !fromRegion) return null;
  const towns = [];
  for (const r of G.regions) {
    if (_aiAgendaWeight(fid, r) <= 1) continue;
    if (!_aiCanTargetRegion(fid, r, flags, { allowRomeWarPreview: true })) continue;
    if (counterOnly && r.owner !== II.utils.playerKey()) continue;
    const dx = (r.fx - fromRegion.fx), dy = (r.fy - fromRegion.fy);
    const dist = Math.sqrt(dx * dx + dy * dy) + 0.02;
    const hist = II.diplomacy.historyTargetMult(fid, r.owner);
    const cost = defPow => dist * (1 + defPow * 0.04) / hist;
    towns.push({ r, cost, least: cost(0) });
  }
  return _aiLeastCostTown(towns);
}

// Faithful capture consequences for a host win (mirrors the legacy inline
// block's essentials; the elaborate Roman-stranded cleanup stays in the legacy
// path and the end-turn stranded sweep — Phase 2 unifies the two).
// ai-decision-smarts Phase 1 (correctness): after a capture, a merely-stationed
// enemy army (home elsewhere) that SURVIVED the lost defense would otherwise sit
// parked inside the captured city. Retreat each to an adjacent region its side
// still owns; if none, it's overrun. Destroyed defenders are already gone; a
// defender homed HERE is left to the end-turn stranded sweep (unchanged). Call
// this BEFORE ownership flips, with loserFid = the region's current owner.
function _aiRelocateSurvivingDefenders(region, loserFid) {
  if (!region || !loserFid) return;
  Object.values(G.armies || {}).forEach(army => {
    if (!army || army.locationId !== region.id) return;
    if (army.homeRegionId === region.id) return;                 // home-was-here → end-turn sweep
    if (typeof isNavalArmy === 'function' && isNavalArmy(army)) return; // fleets live on sea zones
    const owner = army.faction || (R(army.homeRegionId) && R(army.homeRegionId).owner);
    if (owner !== loserFid) return;                              // only the defeated side's stacks
    const dest = adj(region.id).find(id => {
      const n = R(id);
      return n && !n.isSea && n.owner === loserFid;
    });
    const gen = (typeof armyGeneral === 'function') ? armyGeneral(army) : null;
    if (dest) {
      army.locationId = dest;
      if (owner === II.utils.playerKey()) log((gen ? gen.name + "'s army" : 'An army') + ' is driven back from ' + region.name + '.', 'wa');
    } else {
      // playtest BUG5: retire an AI commander with his host (no re-appointment
      // flow); the player's returns to the pool to be appointed again.
      if (gen) { gen.armyId = null; if (gen.faction) delete G.generals[gen.id]; }
      delete G.armies[army.id];
      if (owner === II.utils.playerKey()) log((gen ? gen.name + "'s army" : 'An army') + ' is overrun at ' + region.name + '.', 'ba');
    }
  });
}

// facts: the battle's, where the player is a side (events-reactions.js qbFacts), for the reactions.
function _aiHostConquer(fid, host, target, result, effTarget, facts) {
  if (typeof recordFactionTroopBattleWin === 'function') recordFactionTroopBattleWin(fid, 1);
  const prevOwner = target.owner;
  // the battle on the map (war-record.js): from the host's place, before it moves in
  if (actions.recordBattle) actions.recordBattle({ ai: true, at: target.id, from: host.locationId, att: fid, def: prevOwner, win: 'att',
    facts: facts || (II.reactions ? II.reactions.qbFacts(result, host, effTarget, fid, target) : null) });
  II.chronicle.conquest(fid, prevOwner, target);
  window._aiReplayQueue.push({ type: 'conquest', fid, prevOwner, regionId: target.id, regionName: target.name, fx: target.fx, fy: target.fy });
  applyMergedDefenderLosses(target, result, effTarget, true);
  // ai-decision-smarts Phase 1: relocate any SURVIVING stationed defender off the
  // tile before ownership flips (prevOwner is still the region's owner here), so
  // it isn't left parked inside the captured city.
  _aiRelocateSurvivingDefenders(target, prevOwner);
  // whose they were, read before the capture: a last town taken ends them (diplomacy.js protection call)
  const prot = II.diplomacy && II.diplomacy.protectionOf ? II.diplomacy.protectionOf(prevOwner) : undefined;
  const romzPrev = (typeof actions !== 'undefined' && actions.captureRegion)
    ? actions.captureRegion(target.id, fid)
    : (function () { target.owner = fid; return prevOwner; })();
  if (typeof actions !== 'undefined' && actions.applySettlementPolicy && typeof aiPickSettlementPolicy === 'function') {
    actions.applySettlementPolicy(target.id, aiPickSettlementPolicy(fid, target, prevOwner), { ai: true });
  } else {
    const tok = (typeof CONQUEST_CONSTANTS !== 'undefined' && CONQUEST_CONSTANTS.tokenOccupation)
      ? CONQUEST_CONSTANTS.tokenOccupation : { troops: 1, cavalry: 0, archers: 0 };
    target.troops = tok.troops; target.cavalry = tok.cavalry;
    target.archers = tok.archers; target.lightInf = 0;
  }
  applyHostLosses(host, result.attackerLost);
  // Churn damping (combat-rebalance follow-up): the conqueror DETACHES a slice
  // of the surviving host as a real occupation garrison — a fresh conquest is no
  // longer a token-garrisoned free grab for the next neighbour, and a rampaging
  // host naturally exhausts itself garrisoning what it takes. Detachment, not
  // free troops: its greenest units leave its records (they used to be copied, not moved — the
  // host had them back at the end of the turn).
  // Fleets skip: _aiFleetAssault hands its marines to the city itself after.
  if (!(typeof isNavalArmy === 'function' && isNavalArmy(host))) {
    const _gInf = Math.min(4, Math.floor((host.troops  || 0) * 0.34));
    const _gArc = Math.min(2, Math.floor((host.archers || 0) * 0.34));
    if (_gInf > 0) target.troops  = (target.troops  || 0) + removeUnitsByCount(host, 'heavy', _gInf);
    if (_gArc > 0) target.archers = (target.archers || 0) + removeUnitsByCount(host, 'arc', _gArc);
  }
  if (typeof syncProvinceTowns === 'function') syncProvinceTowns(target.id, fid);
  // (your town only: Roma is yours only when you play Rome — bug list C5)
  if (romzPrev === II.utils.playerKey() && actions && actions.addUnrest) {
    actions.addUnrest(20, 'ai_capture_player_region');
  }
  // Phase 3 Digest: the new conquest pays half income + nudges consolidate
  // until it settles (symmetric with the player's pacification burden).
  if (typeof _aiApplyDigest === 'function') _aiApplyDigest(target);
  // Phase 3 Lead: the victorious AI general gains XP on the shared power curve.
  if (typeof _aiAwardGeneralXP === 'function' && typeof armyGeneral === 'function') {
    _aiAwardGeneralXP(armyGeneral(host), true);
  }
  // Phase 5: AI military action writes diplomacy — player resentment modifier
  // when Rome's land is taken; factionVsFaction flip + news for AI-vs-AI.
  if (typeof diploOnAiConquest === 'function') diploOnAiConquest(fid, prevOwner, target, prot);
  if (II.utils.isPlayerKey(prevOwner) && II.reactions) II.reactions.lost(target.id, fid);   // A City Lost (events-reactions.js)
  // The host advances into the captured city (it now bolsters the token
  // garrison via the generalised effectiveDefender).
  host.locationId = target.id;
  // Churn damping: a conquering host CONSOLIDATES before its next offensive —
  // it holds (and defends) the prize for a couple of turns instead of chaining
  // one conquest per turn across the map. Rate-limits every rampage and gives
  // the victim (incl. the player) a reaction window.
  host._consolidateUntilTurn = (G.turn || 1) + ((_aiBal().conquestConsolidateTurns != null) ? _aiBal().conquestConsolidateTurns : 2);
}

// ── improved-ai Phase 2 — strategic brain + reactive doctrine ───────────────
// docs/features/Implemented/improved-ai.md §3 / §3.5. The brain is the SINGLE offensive
// decision-maker now (the legacy instant-flip + garrison-recruit are retired
// in runAI). Pipeline per faction/turn: assess posture → defend → economy →
// plan → muster → maneuver → resolve → consolidate. Posture is written to
// G.aiStrategy so the AI_DOCTRINES getters posture-scale automatically.

function _aiStratRec(fid) {
  if (!G.aiStrategy || !G.aiStrategy.factions) {
    if (typeof ensureAiStrategyState === 'function') ensureAiStrategyState();
  }
  const S = G.aiStrategy && G.aiStrategy.factions;
  if (S && !S[fid]) S[fid] = { tier: 'power', posture: 'expand', warPlan: null,
    threat: {}, mainArmyId: null, agenda: null, reserveGold: 0, lastDecisionTurn: 0 };
  return S ? S[fid] : { posture: 'expand', warPlan: null, threat: {} };
}
function _aiRegionPow(r) {
  return (r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) * 1.5 + (r.archers || 0);
}

// §8b: AI powers subjugate minors — the same clientage rule the player uses
// (2.5× bloc strength via the shared helpers), one bordering minor checked per
// turn, 10% chance, capped at aiClientCap clients per liege. Effects mirror
// the player's: tribe pacified, tribute to liege, bloc strength, AI transit.
function _aiTryClientMinor(fid, rec, owned) {
  // R5 (diplomacy-refinement): an EXPANDING power CONQUERS the minors it can
  // beat — clienting is the cautious-posture move (guarding flanks while
  // fighting elsewhere, or hunkered down), so the AI never walls off its own
  // growth corridors behind protected client land.
  if (!rec || (rec.posture !== 'opportunist' && rec.posture !== 'defend')) return;
  if (!G.diplomacy || !G.diplomacy.subjects) return;
  const S = G.diplomacy.subjects;
  if (S[fid]) return;                                   // subjects hold no spheres
  const cap = (typeof DIPLOMACY_CONSTANTS !== 'undefined' && DIPLOMACY_CONSTANTS.aiClientCap) || 3;
  let clients = 0;
  for (const sid in S) if (S[sid] && S[sid].liege === fid) clients++;
  if (clients >= cap) return;
  // One bordering independent minor per turn.
  let pick = null;
  const seen = {};
  for (const r of owned) {
    for (const nId of adj(r.id)) {
      const n = R(nId);
      if (!n || n.isSea) continue;
      const o = n.owner;
      if (!o || o === fid || o === II.utils.playerKey() || seen[o] || S[o]) continue;
      // a people it may not attack yet it may not take as a client either (the Punic opening's Syracuse, opening.js)
      if (typeof openingBlocksAttack === 'function' && openingBlocksAttack(fid, n)) continue;
      seen[o] = 1;
      if (typeof isIndependentOwner === 'function' && isIndependentOwner(o)) { pick = o; break; }
    }
    if (pick) break;
  }
  if (!pick) return;
  if (typeof _diploBlocStrength !== 'function' || typeof _diploMinorStrength !== 'function') return;
  const mine = _diploBlocStrength(fid).troops;
  const theirs = Math.max(1, _diploMinorStrength(pick));
  const ratio = (typeof DIPLOMACY_CONSTANTS !== 'undefined' && DIPLOMACY_CONSTANTS.clientageRatio) || 2.5;
  if (mine < theirs * ratio) return;
  if (Math.random() > 0.10) return;
  if (typeof diploMakeClient === 'function') diploMakeClient(pick, fid);
  if (typeof diploNews === 'function') {
    const an = (FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
    const bn = (FACTION_DATA[pick] && FACTION_DATA[pick].name) || pick;
    diploNews(G.turn || 1, an + ' subjugates ' + _diploThe(bn, pick) + ' as a client state', 'sphere', [fid, pick]);
  }
  if (Array.isArray(window._aiReplayQueue)) {
    window._aiReplayQueue.push({ type: 'clientage', fid, minorId: pick });   // R6
  }
}

/** May the owner of this land attack fid's? Not the sea, fid's own, its clients, its liege or a fellow client of
 *  its liege; not the player under a pact or a truce with fid (or its vassal); not an AI power under a truce. */
function _aiMenace(fid, n) {
  if (!n || n.isSea || n.owner === fid) return false;
  const S = (G.diplomacy && G.diplomacy.subjects) || {};
  if ((S[n.owner] && S[n.owner].liege === fid) || (S[fid] && (S[fid].liege === n.owner || (S[n.owner] && S[n.owner].liege === S[fid].liege)))) return false;
  if (II.utils.isPlayerKey(n.owner)) {
    const f = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[fid];
    return !(f && ['truce', 'nap', 'trade', 'alliance', 'vassal'].indexOf(f.state) >= 0);
  }
  return diploFvFState(fid, n.owner) !== 'truce';
}
// Sense → posture. Writes rec.posture (drives doctrine getters) + rec.threat.
function aiAssessPosture(fid, owned, doc, flags) {
  const rec = _aiStratRec(fid);
  const ident = (doc && doc.identity) || {};
  // host power available to back a region's defence (a host sitting there or
  // one tile away counts as support).
  const hosts = _aiHostsOf(fid);
  let maxThreat = 0;
  rec.threat = {};
  for (const r of owned) {
    // Threat = the STRONGEST single adjacent enemy (not the sum of all — a
    // normal frontier touches several tiles and that summed to perma-panic).
    // D9's fourth fix (generals-and-late-game.md §7c): only a neighbour that may attack (_aiMenace), at the strength
    // it attacks with — its garrison and the armies on it, its walls left out — against this town's defence as an
    // attack would meet it (its walls, garrison and the armies on it) and half of each host beside it. It used to
    // count clients and truce partners, and set their walls against this town's bare headcount.
    let strongest = 0;
    for (const nId of adj(r.id)) {
      const n = R(nId);
      if (_aiMenace(fid, n)) strongest = Math.max(strongest, _aiRegionDefPow(Number(n.fort) > 0 ? Object.assign({}, n, { fort: 0 }) : n));
    }
    let support = _aiRegionDefPow(r) + 4;
    for (const h of hosts) {
      if (h.locationId !== r.id && adj(r.id).includes(h.locationId)) support += _aiHostPower(h) * 0.5;
    }
    const t = strongest / support;          // ~1 means an even match
    rec.threat[r.id] = Math.min(2, t);
    if (t > maxThreat) maxThreat = t;
  }
  const gold = (G.aiGold && G.aiGold[fid]) || 0;
  const _goldFloor = (typeof _AI_BALANCE !== 'undefined' && _AI_BALANCE)
    ? _AI_BALANCE.consolidateGoldFloor : 45;
  // Phase 3 reactive triggers: treasury strain (recruitLock/forceConsolidate
  // set by _aiPayUpkeepAndStrain) and still-digesting conquests both pull the
  // faction inward before any offence is considered.
  const _strained = !!rec.forceConsolidate;
  const _digesting = (typeof _aiRegionDigesting === 'function') &&
    owned.some(r => _aiRegionDigesting(r));
  let posture;
  if (_strained)                                           posture = 'consolidate';
  else if (owned.length <= 1)                              posture = 'consolidate';
  else if (gold < _goldFloor)                              posture = 'consolidate';
  else if (_digesting && maxThreat <= 1.0)                 posture = 'consolidate';
  else if (maxThreat > ((typeof _AI_BALANCE !== 'undefined' && _AI_BALANCE && _AI_BALANCE.defendThreat) || 1.85)) posture = 'defend';
  else if ((G.warExhaustion || 0) > 30 && flags.atWar)     posture = 'opportunist';
  else                                                     posture = 'expand';
  // diplomacy-subjugation §6: a vassal of Rome holds a defensive posture — it
  // fights its liege's wars (via the FvF markers) but never plots its own.
  if (G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[fid]
      && G.diplomacy.subjects[fid].liege === II.utils.playerKey()) {
    posture = 'defend';
  }
  rec.posture = posture;
  rec.lastDecisionTurn = G.turn || 1;
  return rec;
}

// Pillar B (Phase 2): FREE garrison levies (no gold, no host drain).
//   • Rear cities (no adjacent enemy) keep a minimum garrison → no undefended
//     walk-ins. Frontier cities are covered by mustered hosts + paid SURVIVAL.
//   • REACTIVE DEFENSE: a city assaulted within assaultMemoryTurns keeps a
//     BOOSTED garrison even on the frontier, so repeated assaults get harder
//     (not the free three-turn grind). Sieged/pacifying/digesting skipped.
function _aiTopUpRearGarrisons(fid, owned) {
  const bal = _aiBal();
  const floor = bal.rearGarrisonFloor || 0;
  const memWin = bal.assaultMemoryTurns || 0;
  const turn = G.turn || 1;
  if (floor <= 0 || !owned) return;
  for (const r of owned) {
    if (!r || r.isSea) continue;
    if (G.sieges && G.sieges[r.id]) continue;
    if (typeof regionIsPacifying === 'function' && regionIsPacifying(r)) continue;
    if (typeof _aiRegionDigesting === 'function' && _aiRegionDigesting(r)) continue;
    if (II.espionage.unsettled(r)) continue;                    // disquiet: the levy will not come
    const assaulted = memWin > 0 && r._aiAssaultTurn && (turn - r._aiAssaultTurn) < memWin;
    const frontier = adj(r.id).some(nId => { const n = R(nId); return n && !n.isSea && n.owner !== fid; });
    let target = 0;
    if (assaulted) target = floor + Math.ceil(floor * 0.6);   // reactive escalation (frontier too)
    else if (!frontier) target = floor;                        // rear baseline
    if (target <= 0) continue;
    const cur = (r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) + (r.archers || 0);
    if (cur >= target) continue;
    r.lightInf = (r.lightInf || 0) + (target - cur);           // free local levy up to the target
  }
}

function _aiMusterHostAt(fid, region) {
  // Phase 3: a strained treasury locks new musters (can't raise what it can't pay).
  const _sr = _aiStratRec(fid);
  if (_sr && _sr.recruitLock) return null;
  const gen = (typeof createAiGeneralAt === 'function') ? createAiGeneralAt(region.id, fid) : null;
  const id = 'army_' + (_nextArmyId++);
  G.armies[id] = {
    id, troops: 0, lightInf: 0, cavalry: 0, archers: 0,
    homeRegionId: region.id, locationId: region.id,
    generalId: gen ? gen.id : null, faction: fid, owner: fid,
    mercHiredThisTurn: false, units: [],
    _raisedOnTurn: G.turn || 1, acted: false,
  };
  // Seed from a slice of the WHOLE staging garrison (heavy AND light infantry,
  // cav, arc). The old slice took only `region.troops` (heavy) — but AI/tribe
  // garrisons are mostly LIGHT infantry, so hosts were born with ~2 men and
  // never reached the 3-man floor to act. This was the core passivity bug.
  const isMinor = typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] &&
    FACTION_DATA[fid].independent && !(typeof AI_DOCTRINES !== 'undefined' && II.utils.aiDoctrineFor(fid));
  // Independents raid boldly, but the old 0/1/0 keep-behind stripped a tribe's
  // home bare — under the rebalanced resolver that made every raid a game of
  // musical chairs (raise host → home is a free grab for the next tribe).
  // Minors now keep a modest real garrison; raid hosts are slightly smaller.
  const keepInf = isMinor ? 2 : 1;
  const keepLit = isMinor ? 2 : 1;
  const keepArc = isMinor ? 1 : 1;
  const inf = Math.min(isMinor ? 10 : 8, Math.max(0, (region.troops   || 0) - keepInf));   // heavy
  const lit = Math.min(isMinor ? 10 : 8, Math.max(0, (region.lightInf || 0) - keepLit));   // light
  const cav = Math.min(isMinor ? 5 : 3, Math.max(0, (region.cavalry  || 0)));
  const arc = Math.min(isMinor ? 5 : 3, Math.max(0, (region.archers  || 0) - keepArc));
  region.troops   = Math.max(0, (region.troops   || 0) - inf);
  region.lightInf = Math.max(0, (region.lightInf || 0) - lit);
  region.cavalry  = Math.max(0, (region.cavalry  || 0) - cav);
  region.archers  = Math.max(0, (region.archers  || 0) - arc);
  if (typeof addUnitsToArmy === 'function') {
    addUnitsToArmy(G.armies[id], 'heavy', 1, inf);
    addUnitsToArmy(G.armies[id], 'light', 1, lit);
    addUnitsToArmy(G.armies[id], 'cav', 1, cav);
    addUnitsToArmy(G.armies[id], 'arc', 1, arc);
  } else {
    G.armies[id].troops = inf; G.armies[id].lightInf = lit;
    G.armies[id].cavalry = cav; G.armies[id].archers = arc;
  }
  if (gen) gen.armyId = id;
  window._aiReplayQueue.push({ type: 'muster', fid, regionId: region.id, regionName: region.name, fx: region.fx, fy: region.fy });
  return G.armies[id];
}
// ── P5a: AI naval — coastal factions build warships at their harbours, appoint
// an admiral, and launch a modest home-defence fleet. Deliberately bounded
// (defensive, not aggressive): a few ships, at most a couple of fleets.
function _aiNavalTurn(fid, owned, doc) {
  if (typeof isNavalArmy !== 'function' || typeof getWarshipStats !== 'function' || typeof aiDockWarship !== 'function') return;
  const sr = _aiStratRec(fid);
  if (sr && sr.recruitLock) return;             // strained treasury — no naval spend
  const onSea = id => (typeof isSeaZone === 'function') && isSeaZone(id);
  const harbours = owned.filter(r => r && ((typeof buildingLevel === 'function') ? buildingLevel(r, 'harbor') : 0) > 0
    && adj(r.id).some(onSea));
  if (!harbours.length) {
    // No harbour yet → a coastal faction builds one at a sea-adjacent city (from
    // surplus). Lets AI navies emerge in ongoing games + across all coastal powers.
    const cand = owned.find(r => r && adj(r.id).some(onSea)
      && (((typeof buildingLevel === 'function') ? buildingLevel(r, 'harbor') : 0) === 0));
    if (cand && (G.aiGold[fid] || 0) - ((doc && doc.goldReserve) || 0) >= 250) {
      G.aiGold[fid] -= 200;
      if (!cand.buildings) cand.buildings = {};
      cand.buildings.harbor = 1;
    }
    _aiFleetsAct(fid);   // (its fleets at sea still act)
    return;
  }

  const fleets = Object.values(G.armies || {}).filter(a => a && a.faction === fid && isNavalArmy(a));
  const dockedShips = harbours.reduce((s, h) => s + ((h.ships && h.ships.length) || 0), 0);
  const fleetShips = fleets.reduce((s, f) => s + ((f.ships && f.ships.length) || 0), 0);

  // Target fleet strength scales with naval infrastructure (port count) and rises
  // when an enemy fleet is in home waters — so naval powers field bigger fleets and
  // a threatened coast builds harder, instead of everyone fielding a 2-ship token. (Five is what the sea powers start with: data-starts.js.)
  const enemyInHomeWaters = harbours.some(h => adj(h.id).some(zid => onSea(zid)
    && Object.values(G.armies || {}).some(a => a && a.faction && a.faction !== fid
      && isNavalArmy(a) && String(a.locationId) === String(zid))));
  let target = Math.min(6, 3 + harbours.length);
  if (enemyInHomeWaters) target = Math.min(8, target + 2);

  // BUILD one warship/turn toward the target (small buffer so a poor faction's army
  // isn't starved — the land reinforce floors gold at ~80, so naval builds from flow).
  if (dockedShips + fleetShips < target) {
    const h = harbours[0];
    const lvl = (typeof buildingLevel === 'function') ? buildingLevel(h, 'harbor') : 1;
    const tier = Math.min(lvl, 2);
    const type = ((dockedShips + fleetShips) % 2 === 0) ? 'assault' : 'missile';
    const cost = _aiBuildCost(getWarshipStats(type, tier).cost || 160);   // Pillar D: cheaper AI warships
    if ((G.aiGold[fid] || 0) - cost >= 40) { G.aiGold[fid] -= cost; aiDockWarship(h, type, tier); }
  }

  // Put docked ships to sea: REINFORCE the home fleet if one is already in these
  // waters (grows it toward the target), else LAUNCH a new one once a core is ready.
  // Ships laid up this turn (a worn fleet put in) mend first: they sail from the next (naval-v2.md §19).
  const ready = r => (Array.isArray(r.ships) ? r.ships.filter(sh => !shipMending(sh)) : []);
  const takeReady = r => { const out = ready(r); r.ships = r.ships.filter(shipMending); return out; };
  const stocked = harbours.find(r => ready(r).length && !regionBlockaded(r));
  const zones = stocked ? adj(stocked.id).filter(onSea).map(String) : [];
  const homeFleet = stocked && fleets.find(f => zones.indexOf(String(f.locationId)) >= 0);
  if (homeFleet) {
    homeFleet.ships = homeFleet.ships.concat(takeReady(stocked));
    if (typeof markMarkersDirty === 'function') markMarkersDirty();
  } else if (stocked && ready(stocked).length >= 2 && fleets.length < 2 && zones.length) {
    const adm = (typeof createAiGeneralAt === 'function') ? createAiGeneralAt(stocked.id, fid) : null;
    if (adm) adm.command = 'sea';
    const id = 'army_' + (_nextArmyId++);
    G.armies[id] = {
      id, naval: true, faction: fid, owner: fid,
      homeRegionId: stocked.id, locationId: _aiLaunchSea(fid, stocked, zones),
      generalId: adm ? adm.id : null, units: [], ships: takeReady(stocked),
      troops: 0, lightInf: 0, cavalry: 0, archers: 0, acted: false, _raisedOnTurn: G.turn || 1,
    };
    if (adm) adm.armyId = id;
    if (typeof markMarkersDirty === 'function') markMarkersDirty();
    const _fn = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
    if (II.fog.isVisible(stocked.id)) log(_fn + ' fields a war fleet off ' + (stocked.name || 'its coast') + '.', 'ev', 'world');
  }

  _aiFleetsAct(fid);
}
// Each fleet, every turn (naval-v2.md §22: they used to wait on a ship ready to launch): put into port if worn, else storm an
// adjacent enemy coast if loaded with marines, else engage an adjacent enemy fleet, else sail one step toward an enemy coast
// to blockade.
function _aiFleetsAct(fid) {
  Object.values(G.armies || {}).filter(a => a && a.faction === fid && isNavalArmy(a))
    .forEach(fl => { if (_aiFleetHome(fid, fl)) return; _aiFleetAssault(fid, fl); _aiFleetEngage(fid, fl); _aiFleetMove(fid, fl); });
}

// naval-v2.md §19: nothing mends at sea. A worn fleet (under 60 % of its hulls, or half its marines) with no one aboard
// and no enemy beside it in its own sea heads for a harbour of its own and puts in; it relaunches mended the next turn.
function _aiFleetWorn(fleet) {
  let hp = 0, max = 0, men = 0, full = 0;
  (fleet.ships || []).forEach(sh => {
    const st = II.navies.shipStats(sh, fleet.faction);
    hp += sh.hp || 0; max += sh.maxHp || st.hull; men += shipMarines(sh, fleet.faction); full += st.marines;
  });
  return max > 0 && (hp < max * 0.6 || men < full * 0.5);
}
function _aiFleetHome(fid, fleet) {
  if (!fleet || fleet.acted || !isNavalArmy(fleet) || !(fleet.ships && fleet.ships.length) || !_aiFleetWorn(fleet)) return false;
  if ((fleet.troops || 0) + (fleet.lightInf || 0) + (fleet.cavalry || 0) + (fleet.archers || 0) > 0 || (fleet.units || []).length) return false;
  const onSea = id => (typeof isSeaZone === 'function') && isSeaZone(id);
  const foeIn = z => Object.values(G.armies || {}).some(a => a && a.faction && a.faction !== fid && isNavalArmy(a)
    && String(a.locationId) === String(z) && a.ships && a.ships.length && _aiAtWar(fid, a.faction));
  if (foeIn(fleet.locationId)) return false;                 // an enemy beside it: it fights (or holds), as before
  const ports = fleetPorts(fleet);
  if (ports.length) return putInFleet(fleet.id, ports[0]);
  // one step toward the nearest sea with a harbour of its own on it, round the seas an enemy holds
  const home = new Set();
  G.regions.forEach(r => { if (r && r.owner === fid && buildingLevel(r, 'harbor') > 0 && !regionBlockaded(r)) adj(r.id).filter(onSea).forEach(z => home.add(String(z))); });
  if (!home.size) return false;
  const start = String(fleet.locationId), prev = new Map([[start, null]]), q = [start];
  let end = null;
  for (let i = 0; i < q.length && !end; i++) for (const z of adj(q[i]).filter(onSea).map(String)) {
    if (prev.has(z) || foeIn(z)) continue;
    prev.set(z, q[i]); q.push(z);
    if (home.has(z)) { end = z; break; }
  }
  if (!end) return false;
  let step = end;
  while (prev.get(step) !== start) step = prev.get(step);
  fleet.acted = true;
  fleet.locationId = step;
  return true;
}

// A harbour on two seas puts its new fleet out on the one toward the nearest enemy
// coast at war (what _aiFleetMove then steers for): that coast's own sea if the
// harbour borders it, else the nearer. At peace, the first.
function _aiLaunchSea(fid, harbour, zones) {
  if (zones.length < 2) return zones[0];
  const onSea = id => (typeof isSeaZone === 'function') && isSeaZone(id);
  let target = null, bd = Infinity;
  for (const r of G.regions) {
    if (!r || !r.owner || r.owner === fid || !_aiAtWar(fid, r.owner) || !adj(r.id).some(onSea)) continue;
    const d = (r.fx - harbour.fx) * (r.fx - harbour.fx) + (r.fy - harbour.fy) * (r.fy - harbour.fy);
    if (d < bd) { bd = d; target = r; }
  }
  if (!target) return zones[0];
  const coast = adj(target.id).map(String);
  const own = zones.find(z => coast.indexOf(z) >= 0);
  if (own) return own;
  let best = zones[0], bz = Infinity;
  zones.forEach(z => {
    const zr = R(z), d = (zr.fx - target.fx) * (zr.fx - target.fx) + (zr.fy - target.fy) * (zr.fy - target.fy);
    if (d < bz) { bz = d; best = z; }
  });
  return best;
}

// True if factions a and b are at war. Delegates to the canonical diploAtWar
// (diplomacy.js) — the old inline rome branch read fac().state, which is static
// FACTION_DATA and never carries a war state, so AI naval aggression against
// the player was silently dead. Used to gate AI naval aggression.
function _aiAtWar(a, b) {
  return (typeof diploAtWar === 'function') && diploAtWar(a, b);
}

// P5b: an AI fleet sails into an adjacent enemy fleet it can beat and fights it
// (silent quick-resolve, like AI land attacks). Defensive: only when at war and
// not clearly outmatched.
function _aiFleetEngage(fid, fleet) {
  if (!fleet || fleet.acted || !isNavalArmy(fleet) || !(fleet.ships && fleet.ships.length)) return;
  if (typeof navalQuickBattle !== 'function' || typeof applyNavalOutcome !== 'function') return;
  const onSea = id => (typeof isSeaZone === 'function') && isSeaZone(id);
  const hull = arr => (arr || []).reduce((s, sh) => s + (sh.hp || sh.maxHp || 0), 0);
  // Pillar E: the fleet self-assesses at its buffed strength, so it engages fights
  // the combat mult now lets it win (mirrors _aiHostPower on land).
  const _cb = (typeof _aiCombatBoost === 'function') ? _aiCombatBoost(fid, (typeof armyGeneral === 'function') ? armyGeneral(fleet) : null) : 1;
  const myPow = hull(fleet.ships) * _cb;
  // Own zone first: with free sea movement, fleets can already share a zone
  // when war breaks out later — engage the co-located foe before scanning out.
  for (const z of [String(fleet.locationId), ...adj(fleet.locationId).filter(onSea)]) {
    const foe = Object.values(G.armies || {}).find(a => a && a.faction && a.faction !== fid
      && isNavalArmy(a) && String(a.locationId) === String(z) && a.ships && a.ships.length);
    if (!foe || !_aiAtWar(fid, foe.faction)) continue;
    // All of that people's fleets in the zone stand together, as they do against the player's attack.
    const fleets = Object.values(G.armies).filter(a => a && a.faction === foe.faction && isNavalArmy(a) && String(a.locationId) === String(z) && a.ships && a.ships.length);
    const foes = fleets.length > 1 ? buildCombinedDefender(fleets) : foe;
    const foePow = hull(foes.ships) * ((typeof _aiCombatBoost === 'function') ? _aiCombatBoost(foe.faction, null) : 1);
    if (myPow < foePow * 0.9) continue;              // don't attack from clear weakness
    // Your fleets: the battle waits for its defence card (live-defence.js, naval-v2.md §22); one waits there already: look on.
    if (II.liveDefence && II.utils.isPlayerKey(foe.faction)) {
      const held = II.liveDefence.claimSea(fid, fleet, z);
      if (held === 'busy') continue;
      if (held) return;
    }
    fleet.acted = true;
    // applyNavalOutcome advances the attacker into the zone on a win and leaves it
    // put on a loss — so don't pre-move (that stranded a repelled fleet in the zone).
    const terr = (window.WATER_ZONE_TERRAIN && window.WATER_ZONE_TERRAIN[String(z)]) || 'deep';
    applyNavalOutcome(fleet, foes, String(z), navalQuickBattle(fleet, foes, { terrain: terr, zone: z }), { ai: true });
    return;
  }
}

// P5b-ext: an idle fleet (already at war) sails ONE step toward the nearest enemy
// coastal city to blockade it; once in its waters it holds station. Peaceful
// factions keep their fleets in home waters (modest, defensive aggression).
function _aiFleetMove(fid, fleet) {
  if (!fleet || fleet.acted || !isNavalArmy(fleet) || !(fleet.ships && fleet.ships.length)) return;
  if (II.aiInvasion && II.aiInvasion.steer(fid, fleet)) return;   // fetching a host, or carrying an invasion (ai-invasion.js)
  const onSea = id => (typeof isSeaZone === 'function') && isSeaZone(id);
  const here = R(fleet.locationId);
  if (!here) return;
  let target = null, bd = Infinity;
  for (const r of G.regions) {
    if (!r || !r.owner || r.owner === fid || !_aiAtWar(fid, r.owner)) continue;
    if (!adj(r.id).some(onSea)) continue;                 // enemy must be coastal
    const d = (r.fx - here.fx) * (r.fx - here.fx) + (r.fy - here.fy) * (r.fy - here.fy);
    if (d < bd) { bd = d; target = r; }
  }
  if (!target) return;                                    // no war target → hold home waters
  if (adj(target.id).filter(onSea).map(String).indexOf(String(fleet.locationId)) >= 0) {
    fleet.acted = true; return;                           // already blockading — hold station
  }
  let best = null, bbd = bd;
  for (const z of adj(fleet.locationId).filter(onSea)) {
    const zr = R(z); if (!zr) continue;
    // don't drift into a zone held by an AT-WAR fleet we chose not to engage;
    // zones held by neutral/peaceful fleets are open water (free sea movement).
    if (Object.values(G.armies || {}).some(a => a && a.faction && a.faction !== fid
        && isNavalArmy(a) && String(a.locationId) === String(z) && a.ships && a.ships.length
        && _aiAtWar(fid, a.faction))) continue;
    const d = (zr.fx - target.fx) * (zr.fx - target.fx) + (zr.fy - target.fy) * (zr.fy - target.fy);
    if (d < bbd) { bbd = d; best = z; }
  }
  if (best) { fleet.acted = true; fleet.locationId = String(best); }
}

// P5c (light): a marine-laden fleet adjacent to an at-war enemy coastal city storms
// it. Reuses the AI conquest path, then keeps the fleet at sea while the survivors
// garrison the captured port.
// A town of the player's held against an AI attack decided here (the AI's turn, or its defence card decided:
// live-defence.js decide) is a battle won, as one held live is (battle.js; bug list C22: these counted nothing).
function _aiHeldByPlayer(t) {
  if (!t || !II.utils.isPlayerKey(t.owner) || !G.stats) return;
  G.stats.battlesWon = (G.stats.battlesWon || 0) + 1;
}

function _aiFleetAssault(fid, fleet) {
  if (!fleet || fleet.acted || !isNavalArmy(fleet)) return;
  const marines = (fleet.troops || 0) + (fleet.lightInf || 0) + (fleet.cavalry || 0) + (fleet.archers || 0);
  if (marines < 3) return;
  // The marines as a host — Pillar E: at their buffed strength (aiCombatMult × admiral).
  const view = { id: fleet.id, owner: fid, faction: fid, generalId: fleet.generalId, locationId: fleet.locationId,
    homeRegionId: fleet.homeRegionId, troops: fleet.troops || 0, lightInf: fleet.lightInf || 0,
    cavalry: fleet.cavalry || 0, archers: fleet.archers || 0, units: fleet.units || [] };
  const pow = _aiStatPow(view, fid) * _qbDealK(_aiCombatBoost(fid, armyGeneral(fleet)));
  const shore = adj(fleet.locationId);
  for (const rid of (II.aiInvasion ? II.aiInvasion.landingOrder(fleet, shore) : shore)) {   // an invasion's own town first
    const t = R(rid);
    if (!t || t.isSea || !t.owner || t.owner === fid || !_aiAtWar(fid, t.owner)) continue;
    if (typeof openingBlocksAttack === 'function' && openingBlocksAttack(fid, t)) continue;   // by sea too (C14)
    if (II.liveDefence && II.liveDefence.busy(t.id)) continue;   // a battle waits there (live-defence.js)
    // The city as it stands, as the land attacks weigh and fight it: its garrison, every army of
    // its owner standing in it, its walls (_aiRegionDefPow, effectiveDefender). It used to be the
    // garrison's head count alone, and the armies in the city lost nothing.
    const _ar = _aiAttackRatioForTarget(II.utils.aiDoctrineFor(fid), t);
    if (Number(t.fort) > 0 ? _aiStormOdds(view, t) < _ar : pow < _aiRegionDefPow(t) * _aiFieldK(view, t) * _ar) continue;
    // A town of the player's: the landing waits for its defence card (live-defence.js, naval-v2.md §22).
    const _held = II.liveDefence ? II.liveDefence.claim(fid, fleet, [fleet], t, { landing: true }) : false;
    if (_held === 'busy') continue;
    if (_held) return;
    fleet.acted = true;
    const effTarget = effectiveDefender(t);
    _aiLandingOutcome(fid, fleet, t, quickBattle(view, effTarget, _aiStormOpts(t) || { field: _qbLanding(t) }), effTarget);
    return;
  }
}
// A landing decided (in the AI's turn, or a defence of the player's: live-defence.js): taken, the survivors land and hold the
// town and the fleet stays at sea; repulsed, both sides' losses, the armies in the city's too, as a land attack's.
function _aiLandingOutcome(fid, fleet, t, result, effTarget) {
  const facts = II.reactions ? II.reactions.qbFacts(result, fleet, effTarget, fid, t) : null;
  if (result.win) {
    const seaZone = fleet.locationId;
    _aiHostConquer(fid, fleet, t, result, effTarget, facts);
    fleet.locationId = seaZone;                          // the fleet stays at sea
    // an invasion's men land as a host and campaign on (ai-invasion.js); a raid's marines garrison the town
    if (!(II.aiInvasion && II.aiInvasion.land(fid, fleet, t))) {
      t.troops = Math.max(1, fleet.troops || 0); t.lightInf = 0; t.cavalry = 0; t.archers = 0;
      fleet.units = []; rebuildLegacyShadowsFromUnits(fleet);
    }
  } else {
    applyHostLosses(fleet, result.attackerLost);
    applyMergedDefenderLosses(t, result, effTarget, false);
    window._aiReplayQueue.push({ type: 'repelled', fid, regionId: t.id, regionName: t.name, targetOwner: t.owner, fx: t.fx, fy: t.fy });
    if (actions.recordBattle) actions.recordBattle({ ai: true, at: t.id, from: fleet.locationId, att: fid, def: t.owner, win: 'def', facts });
    _aiHeldByPlayer(t);
    if (II.diplomacy && II.diplomacy.onAiAssault) II.diplomacy.onAiAssault(fid, t, 'attack');   // a client's or ward's town: your call
  }
}

// Spend gold straight into the host (replaces the old garrison number-bump).
function _aiReinforceHost(fid, host, doc, bar) {
  // Phase 3: recruit lockout under sustained deficit — stop feeding the host.
  const _sr = _aiStratRec(fid);
  if (_sr && _sr.recruitLock) return;
  const ident = (doc && doc.identity) || {};
  // CAMPAIGN war-chest, NOT the doctrine hoard. doc.goldReserve (350–450) is
  // for passive accumulation; an army that's been committed to a war plan must
  // actually be paid for, so spend down to a small reserve. (Hoarding the full
  // reserve was why the AI never fielded anything bigger than a token and only
  // ever grabbed undefended regions.)
  const reserve = Math.min((doc.goldReserve != null) ? doc.goldReserve : 150, 80);
  let guard = 0;
  // Pillar D: recruit/reinforce costs scale with aiRecruitCostMult (both the
  // affordability gate and the spend, so cheaper troops also recruit sooner).
  const cHeavy = _aiRecruitCost(130), cCav = _aiRecruitCost(95), cLight = _aiRecruitCost(55);
  // Only while there is room, and only what fits is paid for (D9: a full host used to be paid for, its men lost,
  // and its towns' men taken out to nowhere, up to twelve times a turn).
  const room = () => armyUnitStackCapacityRemaining(host);
  const buy = (cls, n, cost) => { const k = Math.min(n, room()); if (k <= 0) return; G.aiGold[fid] -= Math.ceil(cost * k / n); addUnitsToArmy(host, cls, 1, k); };
  // a tribe whose culture fights otherwise buys its own round (data-world.js TRIBE_RECRUIT_MIX), each man at the price above
  // (an archer between a light and a horseman, as a levy's cost has it)
  const mix = doc === _AI_TRIBE_DOC && typeof TRIBE_RECRUIT_MIX !== 'undefined' ? TRIBE_RECRUIT_MIX[(FACTION_DATA[fid] || {}).culture] : null;
  const each = { heavy: cHeavy / 4, light: cLight / 2, cav: cCav / 2, arc: _aiRecruitCost(82) / 2 };
  while (guard++ < 12 && room() > 0 && _aiHostPower(host) < bar && (G.aiGold[fid] || 0) - reserve >= cHeavy) {
    if (mix) {
      for (const cls of ['heavy', 'cav', 'arc', 'light']) if (mix[cls] && (G.aiGold[fid] || 0) - reserve >= each[cls] * mix[cls]) buy(cls, mix[cls], each[cls] * mix[cls]);
      continue;
    }
    buy('heavy', 4, cHeavy);
    if ((G.aiGold[fid] || 0) - reserve >= cCav && (ident.recruitCav || 0) > 0.2) buy('cav', 2, cCav);
    if ((G.aiGold[fid] || 0) - reserve >= cLight && (ident.recruitInf || 0) > 0.4) buy('light', 2, cLight);
  }
  // its people's special, one a call, as far as its doctrine wants and its gold goes (armies-special.js)
  if (II.armies.aiRaiseSpecial) II.armies.aiRaiseSpecial(fid, host, reserve);
  // Gold-independent growth: a poor faction still grows its host by pulling
  // spare levies out of its OWN garrisons (above the doctrine floor). This is
  // what lets factions/tribes mass real armies without a treasury.
  if (typeof addUnitsToArmy !== 'function') return;
  const floor = (ident.garrisonFloor != null) ? ident.garrisonFloor : 4;
  const _gTot = r => (r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) + (r.archers || 0);
  let g2 = 0;
  while (g2++ < 12 && room() > 0 && _aiHostPower(host) < bar) {
    // Prefer the region the host is standing on, else the fattest owned region
    // — measured by the FULL garrison (light infantry included).
    let donor = null, dp = -1;
    for (const r of G.regions) {
      if (r.owner !== fid) continue;
      const spare = _gTot(r) - floor;
      if (spare < 3) continue;
      const score = spare + (r.id === host.locationId ? 100 : (r.id === host.homeRegionId ? 50 : 0));
      if (score > dp) { dp = score; donor = r; }
    }
    if (!donor) break;
    // Pull a real slice across all classes, leaving the doctrine floor behind — no more than the host has room for.
    let budget = Math.min(room(), Math.max(0, _gTot(donor) - floor));
    if (budget <= 0) break;
    const take = (cur, cap) => { const t = Math.min(cap, Math.min(budget, Math.max(0, cur))); budget -= t; return t; };
    const lit = take(donor.lightInf || 0, 5);
    const inf = take(donor.troops   || 0, 5);
    const cav = take(donor.cavalry  || 0, 2);
    const arc = take(donor.archers  || 0, 2);
    if (inf + lit + cav + arc <= 0) break;
    if (inf > 0) { donor.troops   = Math.max(0, (donor.troops   || 0) - inf); addUnitsToArmy(host, 'heavy', 1, inf); }
    if (lit > 0) { donor.lightInf = Math.max(0, (donor.lightInf || 0) - lit); addUnitsToArmy(host, 'light', 1, lit); }
    if (cav > 0) { donor.cavalry  = Math.max(0, (donor.cavalry  || 0) - cav); addUnitsToArmy(host, 'cav',   1, cav); }
    if (arc > 0) { donor.archers  = Math.max(0, (donor.archers  || 0) - arc); addUnitsToArmy(host, 'arc',   1, arc); }
  }
}
// A host's march when it has nothing to attack (generals-and-late-game.md §7c, D9's first fix: no pacing). Both
// walk by breadth-first search over its own land and its clients' (§5 AI transit), so each step is a step nearer:
// the old march stepped to the neighbour nearest its goal in a straight line, never weighing staying put, and paced
// between two towns for the rest of the game; and it counted any foreign neighbour as a front (clients, truces,
// powers at peace), so a host on one front walked to the next and back.
// (a subject's, its liege's land too and the liege's other subjects': subjects-army.js)
const _aiOwnLike = (fid, n) => !!n && !n.isSea && (n.owner === fid
  || !!(G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[n.owner] && G.diplomacy.subjects[n.owner].liege === fid)
  || !!(II.subjects && II.subjects.friendly(fid, n)));
/** The nearest of its own towns where test(town) holds (its own town first), searched outward: the first step of
 *  the road there, null when it stands on one already, undefined when none can be reached. */
function _aiRoadTo(fid, fromId, test) {
  if (test(fromId)) return null;
  const seen = { [fromId]: true };
  let ring = [{ id: fromId, first: null }];
  for (let depth = 0; ring.length && depth < 40; depth++) {
    const next = [];
    for (const node of ring) {
      for (const nId of adj(node.id)) {
        if (seen[nId] || !_aiOwnLike(fid, R(nId))) continue;
        seen[nId] = true;
        const first = node.first || nId;
        if (test(nId)) return first;
        next.push({ id: nId, first });
      }
    }
    ring = next;
  }
  return undefined;
}
/** Toward a goal town over its own land: the first step to a town beside it; null beside it already; undefined
 *  when no road of its own reaches it (over the sea, or beyond another's land). */
function _aiRoadToward(fid, fromId, goalId) {
  return _aiRoadTo(fid, fromId, id => adj(id).some(n => String(n) === String(goalId)));
}
/** With no goal it can reach: the nearest border where it can beat a town it may attack; already on a border it
 *  may attack, it holds there (it waits, or is reinforced); else the nearest such border. null: it stays.
 *  ok(town): the caller's say (a tribe's leash). */
function _aiStepToFrontier(fid, host, flags, doc, ok) {
  const pk = II.utils.playerKey(), pow = _aiHostPower(host), memo = {};
  const may = n => !!n && !n.isSea && (!doc.counterOnly || n.owner === pk) && (!ok || ok(n))
    && _aiCanTargetRegion(fid, n, flags, { allowRomeWarPreview: true });
  const beat = n => { if (!(n.id in memo)) memo[n.id] = may(n) && (pow >= _aiRegionDefPow(n) * _aiAttackRatioForTarget(doc, n) || _aiHungerSiege(host, n)); return memo[n.id]; };
  const borders = (id, test) => adj(id).some(nId => test(R(nId)));
  const toBeat = _aiRoadTo(fid, host.locationId, id => borders(id, beat));
  if (toBeat !== undefined) return toBeat;
  if (borders(host.locationId, may)) return null;
  return _aiRoadTo(fid, host.locationId, id => borders(id, may)) || null;
}
// Pillar C (Phase 3): the AI invests a fortified city it can't cheaply storm
// (creates the same siege record armyBesiege does — the endturn auto-advance is
// owner-agnostic and breaches it over a few turns, then the host storms). War
// state is already declared by the caller's gates before this runs.
// Walls are stormed (siege-v2.md §14k): a walled city's odds as quickBattle has them with the storm's
// sums (its even ratio) — by ladders now, or with the works an AI siege of it builds; and the storm's
// opts for a fight at its walls with none laid (ladders and axes).
function _aiStormOdds(view, target, siege) {
  return quickBattle(view, effectiveDefender(target), { storm: siege ? II.siege.aiStorm(target) : II.siege.stormOf(null, target.id), even: true }).ratio;
}
/** A walled town this host could take by hunger (D9's sixth fix): not fed from the sea, its stores gone and its
 *  garrison starved within aiHungerTurns, and no army of its side beside it that with the garrison would break the
 *  siege (siege.js aiRelieve's rule). The AI used to besiege only what its works would let it storm. */
function _aiHungerSiege(host, target) {
  const SR = SIEGE_RULES, pk = II.utils.playerKey();
  if (!(Number(target.fort) > 0) || II.siege.fedBySea(target, host)) return false;
  if (II.siege.foodOf(target) + SR.starveTurns > (SR.aiHungerTurns || 10)) return false;
  const pow = typeof _rawForcePower === 'function' ? _rawForcePower : _aiHostPower;
  const near = [String(target.id)].concat(adj(target.id).map(String)), gar = II.siege.garrisonForce(target);
  return !Object.values(G.armies || {}).some(a => a && !a.naval && (a.faction || pk) === target.owner
    && near.indexOf(String(a.locationId)) >= 0 && pow(a) + pow(gar) >= pow(host) * SR.aiReliefRatio);
}
function _aiStormOpts(target) {
  return Number(target.fort) > 0 ? { storm: II.siege.stormOf(null, target.id) } : undefined;
}

/** May host lay siege to target now? Walls, not besieged already, and one siege per host. */
function _aiCanBesiege(host, target) {
  if (!target || !(Number(target.fort) > 0)) return false;
  const S = G.sieges || {};
  return !S[target.id] && !Object.values(S).some(s => s && s.armyId === host.id);
}
function _aiBesiege(fid, host, target) {
  if (!_aiCanBesiege(host, target)) return false;
  if (!G.sieges) G.sieges = {};
  II.siege.lay(host, target);   // its works: the AI's start (SIEGE_RULES.startAi)
  host.acted = true;
  if (target.owner === II.utils.playerKey() && typeof log === 'function') {
    const nm = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
    log(nm + ' lays siege to ' + (target.name || 'a border city') + '.', 'wa');
  }
  if (II.diplomacy && II.diplomacy.onAiAssault) II.diplomacy.onAiAssault(fid, target, 'siege');   // a client's or ward's town: your call
  return true;
}

let _aiPinnedNow = null;   // the hosts the power acting now keeps home (aiFactionBrain, _aiCapitalGuard)

/** An AI group's attack on a town decided (quickBattle's result): won, the town taken by the lead and the
 *  others in with it; lost, both sides' losses. → the town's id when taken. (live-defence.js decides the
 *  player's towns' battles later, through this too.) */
/** Its men learn from a fight they made, won or lost, as yours do (veterancy.js grantArmyBattleExperience; D9's second
 *  fix, generals-and-late-game.md §7c: they used to learn only defending, so the hosts that did the attacking stayed
 *  at tier I). before: each host's levy slots before the fight (_aiLevy). */
const _aiLevy = hosts => hosts.map(h => { ensureArmyStackXp(h); return countLevySlots(h); });
function _aiLearn(hosts, won, before) {
  hosts.forEach((h, i) => {
    if (!G.armies[h.id] || _aiHostTotal(h) <= 0) return;
    grantArmyBattleExperience(h, armyFidForVeterancy(h), { won: !!won, stacksLost: Math.max(0, before[i] - countLevySlots(h)) });
  });
}
function _aiHostAttackOutcome(fid, host, group, target, effTarget, result) {
  const fighters = group && group.length ? group : [host], before = _aiLevy(fighters);
  const out = _aiHostAttackResolve(fid, host, fighters, target, effTarget, result);
  _aiLearn(fighters, result.win, before);
  return out;
}
function _aiHostAttackResolve(fid, host, group, target, effTarget, result) {
  // (the battle's facts, read before any loss is applied: the reactions', events-reactions.js)
  const facts = II.reactions ? II.reactions.qbFacts(result, group && group.length ? group : host, effTarget, fid, target,
    { capital: !!result.win && factionCapitalRegion(target.owner) === target }) : null;
  if (result.win) {
    // Minors annex like great powers — conquest is conquest (user call).
    // The churn brakes are pacing, not permission: post-conquest
    // consolidation + the tribal raid leash + real garrisons keep the map
    // from repainting while every faction still genuinely expands.
    if (group.length > 1) {
      _aiApplyCombinedAttackerLosses(group, result);
      // Conquer with the lead (moves it in, garrisons, consolidates); the
      // other participants that stood with it follow it into the captured
      // region (those from next door stay home, armies-support.js).
      const _zero = { attackerLost: {}, defenderLost: result.defenderLost };
      const _from = host.locationId;
      _aiHostConquer(fid, host, target, _zero, effTarget, facts);
      group.forEach(h => {
        if (h === host || _aiHostTotal(h) <= 0 || h.locationId !== _from) return;
        h.locationId = target.id;
        h._consolidateUntilTurn = host._consolidateUntilTurn;
        delete h._aiCombinedInto;
      });
      return target.id;
    }
    _aiHostConquer(fid, host, target, result, effTarget, facts);
    return target.id;                       // captured-region id
  }
  _aiApplyCombinedAttackerLosses(group, result);
  applyMergedDefenderLosses(target, result, effTarget, false);
  // Phase 3 Lead: a blooded-but-beaten general still learns (won=false).
  if (typeof _aiAwardGeneralXP === 'function' && typeof armyGeneral === 'function') {
    _aiAwardGeneralXP(armyGeneral(host), false);
  }
  window._aiReplayQueue.push({ type: 'repelled', fid, regionId: target.id, regionName: target.name, targetOwner: target.owner, fx: target.fx, fy: target.fy });
  if (actions.recordBattle) actions.recordBattle({ ai: true, at: target.id, from: host.locationId, att: fid, def: target.owner, win: 'def', facts });
  _aiHeldByPlayer(target);
  if (II.diplomacy && II.diplomacy.onAiAssault) II.diplomacy.onAiAssault(fid, target, 'attack');   // a client's or ward's town: your call
  // Pillar B reactive defense: an AI-owned city that just held an assault
  // remembers it → re-garrisons harder for assaultMemoryTurns.
  if (target.owner && target.owner !== II.utils.playerKey() && target.owner !== 'neutral') target._aiAssaultTurn = G.turn || 1;
}

function _aiHostAttackOrMarch(fid, host, doc, flags, goalRegion) {
  // Armies from next door (armies-support.js): gone to another's battle this turn, it has had its move.
  if (host._aiLentTurn === (G.turn || 1)) return;
  host._aiMovedTurn = G.turn || 1;
  host.acted = false;
  const _replayFromId = host.locationId;
  if (_aiHostTotal(host) < 3) return;
  // A start host that keeps its post (Carthage's Sicilian garrison, campaign-starts.js) garrisons instead of
  // campaigning until its power fights a great power: in a Rome campaign, the Punic war.
  if (II.starts && II.starts.holds(host)) return;
  // combined-stack-attack: a host folded into someone else's assault this turn
  // fights under that lead — it must not also act on its own.
  if (host._aiCombinedInto) {
    const _lead = G.armies[host._aiCombinedInto];
    if (_lead && _lead.locationId === host.locationId) return;
    delete host._aiCombinedInto;                     // lead died/moved → act alone
  }
  // Churn damping: a host that just conquered holds its prize (defending via
  // effectiveDefender) until consolidation ends — no one-conquest-per-turn chains.
  if (host._consolidateUntilTurn && (G.turn || 1) < host._consolidateUntilTurn) return;
  // Its general heals a wound (generals.js): the host holds where it stands.
  if (II.generals.armyHeals(host)) return;
  if (doc.counterOnly && !adj(host.locationId).some(n => R(n)?.owner === II.utils.playerKey())) return;
  // Churn damping (tribes): raiders stay leashed to their homeland — a tribal
  // host neither attacks nor drifts beyond doc.raidLeash of its muster home.
  // Great powers have no leash (agenda gravity already shapes their reach).
  const _leashHome = (doc.raidLeash && typeof R === 'function') ? (R(host.homeRegionId) || R(host.locationId)) : null;
  const _pastLeash = t => _leashHome && doc.raidLeash &&
    ((t.fx - _leashHome.fx) ** 2 + (t.fy - _leashHome.fy) ** 2) > doc.raidLeash * doc.raidLeash;
  // Pillar C: a besieging host holds the works (never marches off — that lifts
  // the siege via endturn cleanup) and storms once its works stand (siege.js) or the wall is breached.
  const _siegeCid = G.sieges ? Object.keys(G.sieges).find(cid => G.sieges[cid] && G.sieges[cid].armyId === host.id) : null;
  if (_siegeCid) {
    const scity = R(_siegeCid);
    const siege = G.sieges[_siegeCid];
    if (scity && siege && scity.owner !== fid && adj(host.locationId).includes(_siegeCid)) {
      // (it storms once its works make it the favourite — else it holds while the catapults and hunger
      // work on; a long siege takes worse odds)
      const storm = II.siege.ready(II.siege.ensure(siege)) && II.siege.stormOf(siege, scity.id);
      const eff = storm && effectiveDefender(scity), SR = SIEGE_RULES;
      if (storm && quickBattle(host, eff, { storm, even: true }).ratio >= ((siege.turns || 0) >= SR.aiStormLate ? SR.aiStormLateOdds : SR.aiStormOdds)) {
        // A town of the player's: its storm waits for the replay, to be fought from the walls or decided
        // (live-defence.js); one already waiting there, it holds its siege.
        if (II.liveDefence && II.liveDefence.claim(fid, host, [host], scity)) return;
        const result = quickBattle(host, eff, { storm });
        const facts = II.reactions ? II.reactions.qbFacts(result, host, eff, fid, scity, { storm: true, capital: !!result.win && factionCapitalRegion(scity.owner) === scity }) : null;
        const _before = _aiLevy([host]);
        if (result.win) { _aiHostConquer(fid, host, scity, result, eff, facts); _aiLearn([host], true, _before); return scity.id; }
        if (actions.recordBattle) actions.recordBattle({ ai: true, at: scity.id, from: host.locationId, att: fid, def: scity.owner, win: 'def', facts });
        _aiHeldByPlayer(scity);
        applyHostLosses(host, result.attackerLost);
        applyMergedDefenderLosses(scity, result, eff, false);
        _aiLearn([host], false, _before);
      }
      return;                                   // hold the siege this turn
    }
    // siege target invalid (taken / no longer adjacent) → endturn cleanup lifts it
  }
  // Relief (siege.js, siege-v2.md §3d): a city of ours besieged here or beside us — strike the
  // besiegers before its walls, the garrison with us, when we are the stronger.
  if (II.siege && II.siege.aiRelieve(fid, host)) return;
  let targets = _aiAdjTargets(host.locationId, fid, flags, { allowRomeWarPreview: true });
  if (targets.length) {
    // combined-stack-attack: when hosts fight together, the whole group's power
    // decides what it can take on (and the same group takes the losses below).
    const _group = _aiCombatGroup(host);
    const hostPow = _group.reduce((s, h) => s + _aiHostPower(h), 0);
    const hereForScore = R(host.locationId);
    // The agenda holds a great power off other targets only while it can be served (D9's third fix,
    // generals-and-late-game.md §7c): an agenda town beside it that it can beat, or none beside it and the nearest
    // reachable over its own land. A goal over the sea, beyond another's land or too strong beside it no longer
    // keeps it from what it can take. (It used to hold while any agenda town stood anywhere.)
    let _agendaHolds = null;
    const agendaHolds = () => {
      if (_agendaHolds !== null) return _agendaHolds;
      const near = targets.filter(t => _aiAgendaWeight(fid, t) > 1);
      if (near.length) return (_agendaHolds = near.some(t => Number(t.fort) > 0
        ? _aiStormOdds(_aiCombinedHostView(_group), t, true) >= _aiAttackRatioForTarget(doc, t) * SIEGE_RULES.aiStormLateOdds || _aiHungerSiege(host, t)
        : hostPow >= _aiRegionDefPow(t) * _aiAttackRatioForTarget(doc, t)));
      const g = _aiNearestAgendaEnemyRegion(hereForScore, fid, flags, doc.counterOnly);
      return (_agendaHolds = !!g && _aiRoadToward(fid, host.locationId, g.id) !== undefined);
    };
    // (each town reckoned once: nothing changes while they are put in order)
    const can = new Map(), worth = new Map();
    const canTake = t => { let v = can.get(t); if (v === undefined) can.set(t, v = hostPow >= _aiRegionDefPow(t) * _aiAttackRatioForTarget(doc, t)); return v; };
    const scoreOf = t => { let v = worth.get(t); if (v === undefined) worth.set(t, v = _aiTargetScore(fid, doc, hereForScore, t, hostPow, flags)); return v; };
    targets.sort((a, b) => {
      const aCan = canTake(a);
      const bCan = canTake(b);
      if (aCan !== bCan) return aCan ? -1 : 1;
      const aGoal = goalRegion && a.id === goalRegion.id;
      const bGoal = goalRegion && b.id === goalRegion.id;
      if (aGoal !== bGoal) return aGoal ? -1 : 1;
      if (flags.fullWar && a.owner !== b.owner) {
        if (a.owner === II.utils.playerKey()) return -1;
        if (b.owner === II.utils.playerKey()) return 1;
      }
      return scoreOf(b) - scoreOf(a);
    });

    for (const target of targets) {
      if (_pastLeash(target)) continue;               // tribes: no raids beyond the leash
      // punic-opening: Carthage leaves Syracuse alone until the war starts.
      if (typeof openingBlocksAttack === 'function' && openingBlocksAttack(fid, target)) continue;
      const _view = _aiCombinedHostView(_group);
      const ratio = _aiAttackRatioForTarget(doc, target);
      const _tfort = Math.max(0, Number(target.fort || 0));
      // Walls are stormed (_aiStormOdds): by ladders now, or — Pillar C — unstormable NOW, but the works
      // a siege builds would make it a storm worth fighting → besiege instead of skipping (its bar the
      // lower: hunger and the catapults work for it too).
      // Armies from next door (armies-support.js): those coming to the target's defence count, and short of
      // the bar the group calls on its own neighbours of the target, strongest first, until it is met.
      const _defHelp = II.support ? II.support.aiDefenders(target, fid) : [];
      const _defPow = _aiRegionDefPow(target) + _defHelp.reduce((s, h) => s + _aiHostPower(h), 0);
      const _beats = (v, pow) => (_tfort > 0 ? _aiStormOdds(v, target) >= ratio : pow >= _defPow * _aiFieldK(v, target) * ratio);
      let canStorm = _beats(_view, hostPow), _fighters = _group;
      if (!canStorm && II.support) {
        let _pow = hostPow, _with = _group;
        const _inLeash = h => {
          const home = doc.raidLeash ? R(h.homeRegionId) || R(h.locationId) : null;
          return !home || ((target.fx - home.fx) ** 2 + (target.fy - home.fy) ** 2) <= doc.raidLeash * doc.raidLeash;
        };
        for (const h of II.support.aiHelpers(fid, target, _group, _aiPinnedNow, _inLeash)) {
          _with = _with.concat(h); _pow += _aiHostPower(h);
          if (_beats(_aiCombinedHostView(_with), _pow)) { canStorm = true; _fighters = _with; break; }
        }
      }
      const canSiege = !canStorm && _tfort > 0 && (_aiStormOdds(_view, target, true) >= ratio * SIEGE_RULES.aiStormLateOdds || _aiHungerSiege(host, target));
      if (!canStorm && !canSiege) continue;
      if (_aiIsGreatPower(fid) && _aiAgendaWeight(fid, target) <= 1 && !(goalRegion && target.id === goalRegion.id) && agendaHolds()) continue;   // (a goal given — a coalition's front — is never skipped)
      // What would stop the attack is asked before a war is declared for it (C33: it declared, then found the siege
      // couldn't start or a battle already waiting there, and the war came with nothing behind it).
      if (canStorm ? (II.liveDefence && II.liveDefence.busy(target.id)) : !_aiCanBesiege(host, target)) continue;
      if (target.owner === II.utils.playerKey() && !_aiMaybeDeclareLocalWar(fid, target, host, doc)) continue;
      // (an AI power's client is fought as its liege: the war is with the liege — C45)
      const _foe = II.diplomacy.warPartyOf(target.owner);
      // Old friends (HISTORICAL_TIES) don't open a war on each other; one they are in is fought.
      if (fid !== II.utils.playerKey() && _foe !== II.utils.playerKey() && _foe !== fid && II.diplomacy.historyTargetMult(fid, _foe) < 1
          && diploFvFState(fid, _foe) !== 'war') continue;
      // A great power attacked: war through the one door (diplomacy.js) — two AI powers', or the campaign
      // sandbox's player, whom this brain plays, declaring as you would (bug X11: it used to take towns at peace).
      if (_foe !== II.utils.playerKey() && _foe !== fid && II.utils.aiDoctrineFor(_foe)
          && (II.utils.aiDoctrineFor(fid) || fid === II.utils.playerKey())
          && !II.diplomacy.openWar(fid, _foe, fid === II.utils.playerKey() ? 'declare' : 'frontier clash')) continue;
      if (!canStorm) {                          // walls block a clean storm → invest
        if (_aiBesiege(fid, host, target)) return;
        continue;
      }
      // Live defence (live-defence.md 6a): an attack on a town of the player's without walls waits for
      // the turn's replay, where the player fights it or has it decided; the group stops where it stands.
      const _held = II.liveDefence ? II.liveDefence.claim(fid, host, _fighters, target) : false;
      if (_held === 'busy') continue;
      if (II.support) II.support.aiCommit(_fighters, _group, _defHelp);
      if (_held) return;
      const effTarget = effectiveDefender(target, _defHelp);
      // combined-stack-attack: the group fights as one force; losses are split
      // back across the real hosts afterwards (they stay separate armies).
      const result = quickBattle(_aiCombinedHostView(_fighters), effTarget, _aiStormOpts(target));
      return _aiHostAttackOutcome(fid, host, _fighters, target, effTarget, result);
    }
    _aiDebug(fid, 'host at ' + ((R(host.locationId) && R(host.locationId).name) || host.locationId) +
      ' found no beatable adjacent target (' + Math.round(hostPow * 10) / 10 + ' power)');
  }
  // Nothing beatable beside it: it marches (no pacing, D9's first fix). To its goal — the one it was given, or its
  // agenda's nearest town — by the shortest road over its own land, when one reaches it; else to the nearest border
  // where it can beat someone, or it holds the border it stands on (_aiStepToFrontier).
  const here = R(host.locationId);
  if (!here) return;
  const goal = goalRegion || _aiNearestAgendaEnemyRegion(here, fid, flags, doc.counterOnly);
  let step = goal && !_pastLeash(goal) ? _aiRoadToward(fid, host.locationId, goal.id) : undefined;
  if (step === undefined) step = _aiStepToFrontier(fid, host, flags, doc, t => !_pastLeash(t));
  if (step && step !== host.locationId) {
    const _toR = R(step);
    window._aiReplayQueue.push({ type: 'march', fid, fromId: _replayFromId, fromName: R(_replayFromId) && R(_replayFromId).name, toId: step, toName: _toR && _toR.name, fx: _toR && _toR.fx, fy: _toR && _toR.fy });
    host.locationId = step;
  }
}

// (combined-stack-attack retired _aiFoldHost — hosts now fight together instead
//  of being permanently merged. See _aiCombatGroup / _aiCombinedHostView below.)

// Pillar B (Phase 2): concentrate force. When >= 2 hosts share a tile and,
// combined (up to maxConcentratedHosts), could crack an adjacent target that the
// strongest one alone cannot, fold them into the strongest so ACT strikes with
// the whole fist instead of piecemeal. No movement; co-located only.
function _aiConcentrateHosts(fid, doc, flags) {
  const maxC = (_aiBal().maxConcentratedHosts) || 2;
  const hosts = _aiHostsOf(fid).filter(h => !II.generals.armyHeals(h));   // a host whose general heals holds
  _aiHostsOf(fid).forEach(h => { delete h._aiCombineWith; delete h._aiCombinedInto; });  // recomputed every turn
  if (maxC < 2 || hosts.length < 2) return;
  const byTile = {};
  hosts.forEach(h => { (byTile[h.locationId] = byTile[h.locationId] || []).push(h); });
  Object.keys(byTile).forEach(tileId => {
    const group = byTile[tileId];
    if (group.length < 2) return;
    const targets = _aiAdjTargets(tileId, fid, flags, { allowRomeWarPreview: true });
    if (!targets.length) return;
    group.sort((a, b) => _aiHostPower(b) - _aiHostPower(a));
    const take = group.slice(0, maxC);
    const soloPow = _aiHostPower(take[0]);
    const combinedPow = take.reduce((s, h) => s + _aiHostPower(h), 0);
    if (combinedPow <= soloPow) return;
    const _takeView = _aiCombinedHostView(take);
    const worth = targets.some(t => {
      const need = _aiRegionDefPow(t) * _aiFieldK(_takeView, t) * _aiAttackRatioForTarget(doc, t);
      return soloPow < need && combinedPow >= need;    // solo can't, combined can
    });
    if (!worth) return;
    // combined-stack-attack: mark the group instead of FOLDING it. Folding was a
    // stand-in while attacking together was impossible — it destroyed army
    // identity, retired a general and was capped at maxUnitStacksPerArmy. The
    // hosts now stay separate and simply fight the same battle.
    take[0]._aiCombineWith = take.slice(1).map(h => h.id);
    for (let i = 1; i < take.length; i++) take[i]._aiCombinedInto = take[0].id;
  });
}

/** The hosts actually fighting alongside `host` this turn (lead + live joiners). */
function _aiCombatGroup(host) {
  const ids = host && host._aiCombineWith;
  if (!Array.isArray(ids) || !ids.length) return [host];
  const group = [host];
  ids.forEach(id => {
    const h = G.armies[id];
    if (h && h.locationId === host.locationId && _aiHostTotal(h) > 0) group.push(h);
  });
  return group;
}

/** A single stat-block standing in for the whole group, for quickBattle. */
function _aiCombinedHostView(group) {
  if (group.length === 1) return group[0];
  const lead = group[0];
  const view = {
    id: '__ai_combined_' + lead.id, owner: lead.owner, faction: lead.faction,
    generalId: lead.generalId, locationId: lead.locationId, homeRegionId: lead.homeRegionId,
    troops: 0, lightInf: 0, cavalry: 0, archers: 0, units: [],
  };
  group.forEach(h => {
    view.troops += h.troops || 0; view.lightInf += h.lightInf || 0;
    view.cavalry += h.cavalry || 0; view.archers += h.archers || 0;
    if (Array.isArray(h.units)) view.units = view.units.concat(h.units);
  });
  return view;
}

/** Split a combined attacker's losses back across the real hosts, pro-rata by troop type. */
function _aiApplyCombinedAttackerLosses(group, result) {
  const lost = result.attackerLost || {};
  const shares = group.map(() => ({}));
  QB_LINES.forEach(([k]) => {
    const toll = Math.max(0, lost[k] || 0), pool = group.reduce((s, h) => s + (h[k] || 0), 0);
    let left = toll;
    group.forEach((h, i) => {
      const take = Math.min(h[k] || 0, left, i === group.length - 1 ? left : Math.round(toll * (h[k] || 0) / Math.max(1, pool)));
      shares[i][k] = take; left -= take;
    });
  });
  group.forEach((h, i) => applyHostLosses(h, shares[i]));
  // A host that lost everything is pruned by the caller's _aiPruneHosts pass.
}

function aiFactionBrain(fid, owned, doc, flags) { for (const _ of _aiFactionTurn(fid, owned, doc, flags)) { /* at once */ } }
function* _aiFactionTurn(fid, owned, doc, flags) {
  if (!owned || !owned.length) return;
  const rec = aiAssessPosture(fid, owned, doc, flags);   // posture now scales doc.*
  const posture = rec.posture;
  _aiPruneHosts(fid);
  _aiTryClientMinor(fid, rec, owned);                    // §8b: AI spheres of influence

  // Spend priority (P5): SURVIVAL → ARMY+NAVY → ECONOMY → FORTS. Defend/economy/
  // forts each spend only SURPLUS above the doctrine reserve; the army muster +
  // reinforce below then drains the rest, so the army keeps the lion's share.

  // ── 1. SURVIVAL: shore up the single most-threatened region (always, cheaply) ──
  let worst = null, wt = 0;
  for (const r of owned) { const t = rec.threat[r.id] || 0; if (t > wt) { wt = t; worst = r; } }
  const garrisonFloor = (doc.identity && doc.identity.garrisonFloor) || 4;
  const _cGarr = _aiRecruitCost(90);
  if (worst && wt > 0.5 && _aiRegionPow(worst) < garrisonFloor && !II.espionage.unsettled(worst) &&
      (G.aiGold[fid] || 0) - (doc.goldReserve || 0) >= _cGarr) {
    worst.troops = (worst.troops || 0) + 3; G.aiGold[fid] -= _cGarr;
  }

  // ── 2. NAVY: a capped, threat-scaled fleet (the army is mustered/reinforced below). ──
  _aiNavalTurn(fid, owned, doc);

  // ── 3. ECONOMY: population grows every turn (demographics, not a spend),
  // then the posture-gated tier promotion / BUILDING_CATALOG economy step
  // (catalog-driven, strain/digest aware, one bounded action/turn). ──
  if (typeof _aiTickCityPopulation === 'function') _aiTickCityPopulation(owned);
  _aiTopUpRearGarrisons(fid, owned);   // Pillar B: free minimum garrison for rear cities
  if (typeof _aiGrow === 'function') _aiGrow(fid, owned, doc, posture);

  // ── 4. FORTS (last): a fort on a threatened border region (posture-scaled). ──
  const _cFort = _aiBuildCost(200);
  if (worst && (worst.fort || 0) < 2 && Math.random() < (doc.buildFort || 0) &&
      (G.aiGold[fid] || 0) - (doc.goldReserve || 0) >= _cFort) {
    worst.fort = (worst.fort || 0) + 1; G.aiGold[fid] -= _cFort;
  }

  yield;
  // ── ONE linear flow: MUSTER → REINFORCE → ACT. Posture/strain only govern
  // the economy spend above; they NEVER decide whether a fielded host may
  // fight. A host next to a beatable enemy always attacks — period. (The old
  // posture/plan/guard maze is what made the AI sit on its armies.)
  const _spareNeed = (typeof _AI_BALANCE !== 'undefined' && _AI_BALANCE)
    ? _AI_BALANCE.extraHostSpareGarrison : 7;

  // MUSTER: field hosts up to the cap from frontier-ish regions with a real
  // garrison. recruitLock (true treasury collapse only) still blocks inside.
  let mg = 0;
  // Read maxHosts live off _AI_BALANCE (not the parse-time _AI_MAX_HOSTS cache)
  // so difficulty's bake onto AI_BALANCE takes effect: Easy 3 / Normal 5 / Hard 7 — and more as its gold allows.
  const _maxHosts = _aiHostCap(fid, owned, doc);
  while (mg++ < _maxHosts && _aiHostsOf(fid).length < _maxHosts && !rec.recruitLock) {
    let stg = null, best = -1;
    for (const r of owned) {
      const surplus = (r.troops || 0) + (r.lightInf || 0) + (r.cavalry || 0) + (r.archers || 0);
      if (surplus < _spareNeed) continue;
      const frontier = adj(r.id).some(nId => { const n = R(nId); return n && !n.isSea && n.owner !== fid; });   // (the sea is no front: bug C43)
      const score = surplus + (frontier ? 50 : 0);
      if (score > best) { best = score; stg = r; }
    }
    if (!stg) break;
    if (!_aiMusterHostAt(fid, stg)) break;
  }

  // REINFORCE: pull every host up toward a size that beats the weakest enemy
  // near it (gold, then its own garrisons). No posture gate.
  for (const h of _aiHostsOf(fid)) {
    yield;
    const here0 = R(h.locationId);
    const localGoal = here0 ? _aiNearestEnemyRegion(here0, fid, flags, doc.identity && doc.identity.counterOnly, doc) : null;
    const bar = localGoal ? _aiRegionDefPow(localGoal) * (doc.attackRatio || 0.7) * 1.1 + 4 : 12;
    _aiReinforceHost(fid, h, doc, bar);
  }
  yield;

  // CONCENTRATE: fold co-located hosts into one fist when combined they can crack
  // an adjacent target none of them solos (Pillar B) — before ACT resolves.
  _aiConcentrateHosts(fid, doc, flags);

  // HOME GUARD (R1/R2): the one thing that may suppress ACT. See
  // docs/features/Implemented/ai-capital-defence.md — host presence on the capital predicted
  // capital survival better than any garrison number (0% presence ⇒ 4 of 4 lost).
  const _pinned = _aiCapitalGuard(fid, owned);
  _aiPinnedNow = _pinned;                          // (no help to another's battle either)

  // INVADE (naval-v2.md §23, ai-invasion.js): a host on a coast boards a fleet for an enemy town over the sea, or waits for one.
  if (II.aiInvasion) II.aiInvasion.plan(fid, _pinned);

  // ACT: the SINGLE place hosts move/fight. Every host, every turn — attack an
  // adjacent beatable enemy, else march one step to the nearest frontier.
  // A coalition's member: its front, the goal of every host it has (ai-coalition.js, diplomacy-v3.md §12.6).
  // A vassal of yours: its army at your order first; the goal of its others, your enemies (subjects-army.js).
  const _ordered = II.subjects ? II.subjects.vassalTurn(fid, doc, flags) : null;
  const _front = (II.aiCoalition ? II.aiCoalition.front(fid) : null) || (II.subjects ? II.subjects.front(fid) : null);
  for (const h of _aiHostsOf(fid)) {
    if (h.id === _ordered) continue;
    if (_pinned.has(h.id)) continue;               // holding or walking home
    if (II.aiInvasion && II.aiInvasion.waiting(h)) continue;   // its fleet is coming for it
    yield;
    _aiHostAttackOrMarch(fid, h, doc, flags, _front);
  }
  _aiPruneHosts(fid);
}

/**
 * R1 + R2 — keep exactly ONE host on a threatened capital.
 *
 * R1 (hold): a host already standing on the capital does not march off while an
 * adjacent enemy outweighs what the garrison alone could hold.
 * R2 (recall): if no host is home, the nearest one walks a step back. The old
 * recall path existed only in the tribal brain and was gated on `!hostCanHitNow`,
 * so a great-power host with any attack available always preferred the attack —
 * which is exactly why the Arverni host marches on Naro and Gergovia falls.
 *
 * Deliberately narrow, so the AI keeps campaigning (the explicit design
 * constraint — this must not recreate the passive-AI stalemate):
 *   • capital only, not every owned region;
 *   • only when a *specific* adjacent enemy outweighs the bare garrison;
 *   • at most ONE host pinned — every other host acts normally.
 *
 * @returns {Set<string>} host ids that must not act this turn.
 */
function _aiCapitalGuard(fid, owned) {
  const pinned = new Set();
  const bal = _aiBal();
  if (!bal.capitalGuard || !owned || !owned.length) return pinned;

  // Its seat (bug C25: the first town flagged `capital` is a province's capital — Caralis before Carthago).
  const cap = factionCapitalRegion(fid);
  if (!cap || cap.owner !== fid || (G.sieges && G.sieges[cap.id])) return pinned;

  // Strongest adjacent enemy that could come for the capital next turn: only one that may attack, at the strength it
  // attacks with, its walls left out (as the posture's threat, aiAssessPosture).
  let threat = 0;
  for (const nId of adj(cap.id)) {
    const n = R(nId);
    if (_aiMenace(fid, n)) threat = Math.max(threat, _aiRegionDefPow(Number(n.fort) > 0 ? Object.assign({}, n, { fort: 0 }) : n));
  }
  if (threat <= 0) return pinned;

  // Compare against the garrison ALONE — _aiRegionDefPow would count the very
  // hosts we are deciding about and always look safe.
  const bare = _aiRegionPow(cap) * (1 + (cap.fort || 0) * 0.18);
  if (threat < bare * (bal.capitalGuardMargin || 1)) return pinned;

  const hosts = _aiHostsOf(fid);
  if (!hosts.length) return pinned;

  // Already home? Pin the strongest one and let the rest campaign.
  const home = hosts.filter(h => h.locationId === cap.id);
  if (home.length) {
    home.sort((a, b) => _aiHostPower(b) - _aiHostPower(a));
    pinned.add(home[0].id);
    return pinned;
  }

  // Nobody home — walk the nearest host back one step (R2), by the road over its own land (_aiRoadTo: each step a
  // step nearer, never back and forth). Not one holding a siege: walking off would lift it.
  let best = null, bestD = Infinity;
  for (const h of hosts) {
    const here = R(h.locationId);
    if (!here || (G.sieges && Object.keys(G.sieges).some(c => G.sieges[c] && G.sieges[c].armyId === h.id))) continue;
    const d = (here.fx - cap.fx) ** 2 + (here.fy - cap.fy) ** 2;
    if (d < bestD) { bestD = d; best = h; }
  }
  if (!best) return pinned;

  const step = _aiRoadTo(fid, best.locationId, id => String(id) === String(cap.id));
  if (!step) return pinned;                              // no road of its own home — let it fight on
  best.locationId = step;
  pinned.add(best.id);
  return pinned;
}

// ── improved-ai Phase 9 — tribal brain (the "stop the plants" minor loop) ───
// docs/features/Implemented/improved-ai.md §4. A deliberately TRIMMED pipeline (assess →
// defend → maybe one raid) reusing the great-power host helpers. Round-robin:
// each independent acts every OTHER turn so ~40 of them stay within the
// synchronous per-turn budget. No posture engine, no war plan, no upkeep/
// strain, no diplo modals — tribes interact via ordinary combat only.
const _AI_TRIBE_HOST_CAP = 3;
const _AI_TRIBE_STARTING_GOLD = 160;
function _aiTribeHash(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function _aiEnsureTribeTreasury(tid) {
  if (!G.aiGold || typeof G.aiGold !== 'object') G.aiGold = {};
  if (G.aiGold[tid] === undefined || G.aiGold[tid] === null) {
    G.aiGold[tid] = _AI_TRIBE_STARTING_GOLD;
  }
}
function _aiTribeIds() {
  if (typeof _aiStratIndependents === 'function') {
    const ids = _aiStratIndependents();
    if (ids && ids.length) return ids;
  }
  if (typeof FACTION_DATA === 'undefined' || !FACTION_DATA) return [];
  return Object.keys(FACTION_DATA).filter(id =>
    FACTION_DATA[id] && FACTION_DATA[id].independent && id !== 'neutral');
}
const _AI_TRIBE_DOC = {
  identity: { garrisonFloor: 1, recruitInf: 1.0, recruitCav: 0.45 },
  // Churn damping: parity raids (1.00) under the rebalanced resolver were
  // coin-flips → constant border ping-pong. Tribes now raid with a real edge.
  attackRatio: 1.12,
  // …and raid close to home: a tribal host neither attacks nor drifts beyond
  // this fx/fy radius of its homeland anchor. RULER (measured): adjacent
  // regions are ~0.03–0.05 apart, so 0.065 ≈ 1–2 hops, 0.10 ≈ 2–3 hops,
  // 0.15 ≈ 3–5 hops (0.15 let Caledonia raid the Thames and Spain hit Gaul).
  raidLeash: 0.065,
  goldReserve: 0,
  counterOnly: false,
  preferRich: false,
};
const _AI_TRIBE_FLAGS = { isFriendly: false, isAllied: false, atWar: true, fullWar: false };
// Minors stop expanding at this many holdings — states, but MINOR states.
const _AI_TRIBE_MAX_REGIONS = 3;
// The tribe's homeland anchor for the raid leash: stamped ONCE on the strategy
// record (tribes start with exactly their homeland, so the first stamp is the
// true home) and re-stamped only if that region is lost. Recomputing it from
// owned[0]/capital-type each turn crept the anchor forward through conquests.
function _aiTribeAnchor(tid, owned) {
  if (!owned || !owned.length) return null;
  const S = _aiStratRec(tid);
  if (!S._homeAnchorId || !owned.some(r => r && r.id === S._homeAnchorId)) {
    const cap = owned.find(r => r && r.type === 'capital') || owned[0];
    if (cap) S._homeAnchorId = cap.id;
  }
  return R(S._homeAnchorId) || owned[0];
}

function* _aiTribeBrain(tid, owned) {
  if (!owned || !owned.length) return;
  // Leash anchor: stamp the homeland on the FIRST turn (every tribe owns exactly
  // its homeland then), before any conquest can pollute owned[] order. Stamping
  // lazily at the muster site let early conquerors anchor to captured land.
  _aiTribeAnchor(tid, owned);
  // diplomacy-subjugation §7: a client tribe raids no one of its own while it has a liege: it fills its army, defends
  // its land, and yours takes your orders (subjects-army.js).
  if (G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[tid]) { if (II.subjects) II.subjects.clientTurn(tid, owned); return; }
  // punic-opening: Syracuse holds its hand through the opening act. Without this
  // it raids Rhegion from turn 2, which fights the narrative — the player is
  // meant to be busy taking Ariminum while the south stays ominously quiet.
  if (typeof openingSyracuseStandsDown === 'function' && openingSyracuseStandsDown(tid)) return;
  _aiEnsureTribeTreasury(tid);
  // Light income (tribes are poor — half province income into their purse).
  // (a city in disquiet pays half, and raises no levy — espionage.js)
  const inc = owned.reduce((s, r) => s + (r.income || 0) * (II.espionage.unsettled(r) ? 0.5 : 1) * (II.subjects && II.subjects.raided(r) ? 0.5 : 1), 0);
  G.aiGold[tid] = (G.aiGold[tid] || 0) + Math.round(inc * (_AI_BALANCE.tribeIncomeMult || 0.5));
  let gold = G.aiGold[tid];

  // Garrison floor — thicken the single weakest holding if it's bare.
  let weakest = null, wp = Infinity;
  for (const r of owned) { const p = _aiRegionPow(r); if (p < wp && !II.espionage.unsettled(r)) { wp = p; weakest = r; } }
  if (weakest && wp < 3 && gold >= 40) {
    weakest.troops = (weakest.troops || 0) + 2;
    G.aiGold[tid] = gold - 40; gold -= 40;
  }
  // Churn damping: minors get the reactive garrison refill too — a sacked or
  // assaulted tribal home regrows its levies instead of spiralling into a
  // repeat-sack chain (rear/assault rules identical to the great-power path).
  if (typeof _aiTopUpRearGarrisons === 'function') _aiTopUpRearGarrisons(tid, owned);
  // Trading cities and weak kings keep to their walls (data-world.js §2): Colchis sent its men out on turn 1 and lost
  // its one town behind them.
  if (FACTION_DATA[tid].raids === false) return;

  let hosts = _aiHostsOf(tid);
  const hostCanHitNow = hosts.some(h => {
    const hp = _aiHostPower(h);
    return _aiAdjTargets(h.locationId, tid, _AI_TRIBE_FLAGS, { allowRomeWarPreview: true })
      .some(t => hp >= _aiRegionDefPow(t) * (_AI_TRIBE_DOC.attackRatio || 0.7));
  });

  // Defend — if any holding is outmatched by an adjacent power, pull the host
  // home and skip raiding this turn (survival first).
  let threatened = null;
  for (const r of owned) {
    let strongest = 0;
    for (const nId of adj(r.id)) {
      const n = R(nId);
      if (n && n.owner !== tid) strongest = Math.max(strongest, _aiRegionDefPow(n));
    }
    if (strongest > _aiRegionPow(r) * 1.8) { threatened = r; break; }
  }
  if (threatened && hosts.length && !hostCanHitNow) {
    hosts.forEach(h => {
      if (h.locationId === threatened.id) return;
      const here = R(h.locationId); if (!here) return;
      let step = null, sd = (here.fx - threatened.fx) ** 2 + (here.fy - threatened.fy) ** 2;
      for (const nId of adj(h.locationId)) {
        const n = R(nId); if (!n || n.owner !== tid) continue;
        const d = (n.fx - threatened.fx) ** 2 + (n.fy - threatened.fy) ** 2;
        if (d < sd) { sd = d; step = nId; }
      }
      if (step) h.locationId = step;
    });
    _aiPruneHosts(tid);
    return;
  }

  // Minors are states, but MINOR: a tribe that holds enough land stops
  // expanding and consolidates (defense above still runs; hosts hold ground).
  // Without this, a lucky tribe chain-annexed its way across the map.
  if (owned.length >= _AI_TRIBE_MAX_REGIONS) { _aiPruneHosts(tid); return; }

  // A raid already in motion — keep it moving toward the nearest soft target.
  if (hosts.length) {
    // Leash anchor: every tribal host measures its leash from the tribe's
    // STAMPED homeland (immutable while held — owned[0]/capital games crept).
    const _anchorA = _aiTribeAnchor(tid, owned);
    for (const h of hosts) {
      yield;
      if (_anchorA) h.homeRegionId = _anchorA.id;
      const here = R(h.locationId);
      const localGoal = here ? _aiNearestEnemyRegion(here, tid, _AI_TRIBE_FLAGS, false, _AI_TRIBE_DOC) : null;
      const bar = localGoal ? _aiRegionDefPow(localGoal) * (_AI_TRIBE_DOC.attackRatio || 1.0) * 1.1 + 5 : 10;
      _aiReinforceHost(tid, h, _AI_TRIBE_DOC, bar);
      _aiHostAttackOrMarch(tid, h, _AI_TRIBE_DOC, _AI_TRIBE_FLAGS, null);
    }
    _aiPruneHosts(tid);
    hosts = _aiHostsOf(tid);
    if (hosts.length >= _AI_TRIBE_HOST_CAP) return;
  }

  yield;
  // Opportunist raid — only when healthy and a single adjacent region is
  // clearly weaker than what a frontier holding could muster. One small host.
  const totalStr = owned.reduce((s, r) => s + _aiRegionPow(r), 0);
  // Mustering is a free garrison slice (no gold needed), so the only real
  // gate is having enough men. Loosened so the map between powers churns.
  if (hosts.length >= _AI_TRIBE_HOST_CAP || totalStr < 4) return;
  let bestStg = null, bestTgt = null, bestEdge = -Infinity;
  for (const r of owned) {
    const sp = _aiRegionPow(r);
    if (sp < 5) continue;                                  // too thin to spare a host
    for (const t of _aiAdjTargets(r.id, tid, _AI_TRIBE_FLAGS, { allowRomeWarPreview: false })) {
      const dp = _aiRegionDefPow(t);
      if (dp > sp) continue;                                // need at least parity to muster
      const edge = (sp - dp) + (t.income || 0) * 0.05;
      if (edge > bestEdge) { bestEdge = edge; bestStg = r; bestTgt = t; }
    }
  }
  if (!bestStg || !bestTgt) return;
  const host = _aiMusterHostAt(tid, bestStg);
  if (host) {
    // Leash anchor: measured from the tribe's stamped homeland — a host raised
    // in freshly annexed land must NOT re-anchor the leash one chain further
    // (that is how Germani ended up holding Gaul).
    const _anchor = _aiTribeAnchor(tid, owned);
    if (_anchor) host.homeRegionId = _anchor.id;
    _aiReinforceHost(tid, host, _AI_TRIBE_DOC, _aiRegionDefPow(bestTgt) * (_AI_TRIBE_DOC.attackRatio || 1.0) * 1.1 + 5);
    _aiHostAttackOrMarch(tid, host, _AI_TRIBE_DOC, _AI_TRIBE_FLAGS, bestTgt);
  }
  _aiPruneHosts(tid);
}

function* _aiTribesTurn() {
  const turn = (G && G.turn) || 1;
  for (const tid of _aiTribeIds()) {
    _aiEnsureTribeTreasury(tid);
    // Act EVERY turn — the trimmed pipeline is cheap and a passive map is the
    // bigger problem than the marginal per-turn cost (round-robin retired).
    void turn;
    yield;
    const owned = G.regions.filter(r => r.owner === tid);
    if (!owned.length) continue;
    if (II.tutorial && II.tutorial.sitsOut && II.tutorial.sitsOut(tid)) continue;   // Tutorial mode's battle town (tutorial.js)
    yield* _aiTribeBrain(tid, owned);
  }
}

function _aiGreatPowerIds() {
  return (typeof AI_DOCTRINES !== 'undefined' && AI_DOCTRINES)
    ? II.utils.aiGreatPowerKeys()
    : ['carthage', 'gaul', 'egypt', 'macedon', 'epirus', 'parthia', 'pontic', 'bithynia', 'attalid', 'galatia', 'cappadocia', 'seleucid', 'armenia'];
}

function _aiFactionName(fid) {
  return (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
}
function _aiDebugTurnSummary() {
  if (typeof G === 'undefined' || !G || !G.aiDebug || typeof log !== 'function') return;
  const greatIds = _aiGreatPowerIds();
  let greatHosts = 0, tribeHosts = 0, activeTribes = 0;
  for (const h of Object.values(G.armies || {})) {
    if (!h || !h.faction) continue;
    if (greatIds.includes(h.faction)) greatHosts++;
    else tribeHosts++;
  }
  for (const tid of _aiTribeIds()) {
    if ((G.regions || []).some(r => r.owner === tid)) activeTribes++;
  }
  log('AI debug: ' + (window._aiReplayQueue || []).filter(e => e.type === 'conquest').length + ' conquest(s), ' +
    greatHosts + ' great-power host(s), ' + tribeHosts + ' tribal host(s), ' +
    activeTribes + ' active minor faction(s).', 'ev');
}

function _aiRomeFrontierTargets(fid, owned) {
  const out = [];
  for (const r of G.regions || []) {
    if (!r || r.owner !== II.utils.playerKey()) continue;
    let borderCount = 0;
    for (const nId of adj(r.id)) {
      const n = R(nId);
      if (n && n.owner === fid) borderCount++;
    }
    if (borderCount > 0) out.push({ region: r, borderCount: borderCount });
  }
  return out.sort((a, b) => {
    const ap = _aiRegionDefPow(a.region);
    const bp = _aiRegionDefPow(b.region);
    const as = (a.region.income || 0) + a.borderCount * 8 - ap * 0.45;
    const bs = (b.region.income || 0) + b.borderCount * 8 - bp * 0.45;
    return bs - as;
  }).map(x => x.region);
}

function aiReactToDetectedSpy(fid, targetRegion) {
  if (!fid || !targetRegion || targetRegion.owner !== fid) return;
  targetRegion.troops = Math.min(99, (targetRegion.troops || 0) + 1);
  targetRegion.lightInf = Math.min(99, (targetRegion.lightInf || 0) + 1);
  const rec = _aiStratRec(fid);
  if (rec && rec.threat) rec.threat[targetRegion.id] = Math.max(rec.threat[targetRegion.id] || 0, 0.75);
  if (typeof diploNews === 'function') {
    diploNews((G && G.turn) || 1, _aiFactionName(fid) + ' tightened security in ' +
      targetRegion.name + ' after catching ' + II.flavour.adj() + ' spies', 'espionage');
  }
}

function aiRunEspionage() {
  if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
  const turn = (G && G.turn) || 1;
  const cadence = Math.max(2, _AI_BALANCE.espionageCadence || 3);
  if (!G.aiGold || typeof G.aiGold !== 'object') G.aiGold = {};
  for (const fid of _aiGreatPowerIds()) {
    if (((_aiTribeHash(fid) + turn) % cadence) !== 0) continue;
    const owned = G.regions.filter(r => r.owner === fid);
    if (!owned.length) continue;
    const f = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[fid];
    if (!f || !f.contact) continue;
    const hostile = f.state === 'war' || f.state === 'cold_war' || (f.opinion || 0) <= -35;
    if (!hostile) continue;
    const targets = _aiRomeFrontierTargets(fid, owned);
    if (!targets.length) continue;
    const rec = _aiStratRec(fid);
    if (!rec.espionageIntel || typeof rec.espionageIntel !== 'object') rec.espionageIntel = {};
    const target = targets.find(r => {
      const intel = rec.espionageIntel[r.id];
      return !intel || (intel.expiresTurn && turn >= intel.expiresTurn);
    }) || targets[0];
    const fresh = rec.espionageIntel[target.id] && (!rec.espionageIntel[target.id].expiresTurn ||
      turn < rec.espionageIntel[target.id].expiresTurn);
    const canIncite = fresh && (G.aiGold[fid] || 0) >= 70 && Math.random() < 0.55;
    if (canIncite) {
      G.aiGold[fid] -= 70;
      if (II.espionage.catchAi(fid, target)) continue;   // your walls and garrison caught their agent
      if (typeof actions !== 'undefined' && typeof actions.addUnrest === 'function') {
        actions.addUnrest(5, 'ai_spies');
      } else {
        G.unrest = Math.min(100, (G.unrest || 0) + 5);
      }
      if (typeof diploNews === 'function') {
        diploNews(turn, _aiFactionName(fid) + ' agents stirred unrest around ' + target.name, 'espionage');
      }
      continue;
    }
    if ((G.aiGold[fid] || 0) < 50) continue;
    G.aiGold[fid] -= 50;
    if (II.espionage.catchAi(fid, target)) continue;
    rec.espionageIntel[target.id] = {
      troops: target.troops || 0,
      lightInf: target.lightInf || 0,
      cavalry: target.cavalry || 0,
      archers: target.archers || 0,
      fort: target.fort || 0,
      income: target.income || 0,
      expiresTurn: turn + 4,
    };
  }
}

function runAI() { for (const _ of aiTurn()) { /* at once */ } }
// The AI's turn, yielding between its peoples and their hosts: End Turn plays it a few pieces a frame (endturn-pieces.js).
function* aiTurn() {
  // Phase 0: idempotent guarantee the new state exists before any turn logic
  // (covers new games that never hit loadGame). Inert until later phases.
  if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
  if (typeof ensureAiStrategyState === 'function') ensureAiStrategyState();
  window._aiReplayQueue = [];
  // a battle at a town of the player's still waiting from an earlier turn: decided now (live-defence.js)
  if (II.liveDefence) II.liveDefence.settleRest();
  if (II.support) II.support.newRound();           // an army fights once a round (armies-support.js)
  for (const factionId of _aiGreatPowerIds()) {
    yield;
    const ownedRegions = G.regions.filter(r => r.owner === factionId);
    if (!ownedRegions.length) continue;

    const doc = II.utils.aiDoctrineFor(factionId);
    if (!doc) continue;
    if (!G.aiGold || typeof G.aiGold !== 'object') G.aiGold = {};
    if (G.aiGold[factionId] === undefined || G.aiGold[factionId] === null) G.aiGold[factionId] = doc.goldReserve || 0;

    // ── Income (parity-lite: NODES base × winter/road + traits + buildings +
    // tier + stipend, digest cut — see _aiFactionIncome in ai-strategy.js) ──
    G.aiGold[factionId] += (typeof _aiFactionIncome === 'function')
      ? _aiFactionIncome(ownedRegions)
      : 0;

    // ── Phase 5: AI ↔ diplomacy fusion. The old silent `rel < −30` war
    // trigger is GONE. War on the player is a deliberate, announced decision:
    // the brain forms intent, diplomacy owns the transition + the modal.
    if (typeof aiConsiderWarDeclaration === 'function') {
      aiConsiderWarDeclaration(factionId, ownedRegions, doc);
    }
    const _rel  = (G.aiRel && typeof G.aiRel[factionId] === 'number') ? G.aiRel[factionId] : 0;
    // Posture flags now derive from the diplomacy STATE machine, not a raw
    // opinion threshold (canWage is still the hard gate; these only tune how
    // hard the brain leans once a state exists).
    const _dst  = (G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[factionId])
      ? G.diplomacy.factions[factionId].state : 'peace';
    const _isAllied   = _dst === 'alliance';
    const _isFriendly = _dst === 'alliance' || _dst === 'nap' || _dst === 'trade';
    const _atWar      = _dst === 'war';
    const _fullWar    = _dst === 'war';   // at war ⇒ commit hard vs Rome

    // improved-ai Phase 2 — the strategic brain: assess posture → defend →
    // economy → plan → muster → maneuver → resolve → consolidate. Posture is
    // written to G.aiStrategy so AI_DOCTRINES getters posture-scale.
    // Phase 3 Feel-cost (keystone): pay per-host upkeep + apply treasury strain
    // BEFORE the brain decides — so a strained faction senses it this turn.
    if (typeof _aiPayUpkeepAndStrain === 'function') _aiPayUpkeepAndStrain(factionId, ownedRegions);
    yield* _aiFactionTurn(factionId, ownedRegions, doc, {
      isFriendly: _isFriendly, isAllied: _isAllied,
      atWar: _atWar, fullWar: _fullWar,
    });
  }
  // Phase 9: the minor-power loop runs after the great powers (round-robin).
  yield* _aiTribesTurn();
  // Rome's civil war: Caesar's veterans march on Roma (politics-caesar.js).
  if (window.politics && politics.caesarRebelsAct) politics.caesarRebelsAct();
  yield;
  // Phase 10: bounded hostile AI espionage after armies have moved.
  if (typeof aiRunEspionage === 'function') aiRunEspionage();
  if (typeof _aiDebugTurnSummary === 'function') _aiDebugTurnSummary();
}

// ── R9: world flavour events — minors & subjects speak up (max 1 per turn) ──
function _aiWorldFlavorEvents() {
  if (typeof diploQueueEvent !== 'function' || !G.diplomacy) return;
  const DC = (typeof DIPLOMACY_CONSTANTS !== 'undefined') ? DIPLOMACY_CONSTANTS : {};
  const turn = G.turn || 1;
  const S = G.diplomacy.subjects || {};
  const nameOf = id => (FACTION_DATA[id] && FACTION_DATA[id].name) || id;

  // a) A mid-loyalty vassal petitions for lighter tribute.
  for (const sid in S) {
    const s = S[sid];
    if (!s || s.liege !== II.utils.playerKey() || s.type !== 'vassal') continue;
    const loy = s.loyalty != null ? s.loyalty : 50;
    if (loy < 35 || loy > 60) continue;
    if (s._autonomyAsked && turn - s._autonomyAsked < 12) continue;
    if (Math.random() > (DC.evtAutonomyChance || 0.06)) continue;
    s._autonomyAsked = turn;
    diploQueueEvent({
      factionId: sid, kind: 'subject_autonomy',
      title: nameOf(sid) + ' petitions for relief',
      text: 'Envoys from ' + nameOf(sid) + ' petition for lighter tribute — half payment for ' +
        (DC.evtAutonomyReliefTurns || 10) + ' turns would steady wavering loyalties.',
      yesLabel: 'Grant relief', noLabel: 'The tribute stands',
    });
    return;
  }
  // b) A client ruler dies — who succeeds?
  for (const sid in S) {
    const s = S[sid];
    if (!s || s.liege !== II.utils.playerKey() || s.type !== 'client') continue;
    if (s._succession && turn - s._succession < 15) continue;
    if (Math.random() > (DC.evtSuccessionChance || 0.04)) continue;
    s._succession = turn;
    diploQueueEvent({
      factionId: sid, kind: 'client_succession',
      title: 'Succession in ' + nameOf(sid),
      text: 'The client ruler of ' + nameOf(sid) + ' is dead. Install a loyalist with our silver — or let their elders choose?',
      yesLabel: 'Install a loyalist (' + (DC.evtSuccessionCost || 60) + ' Au)', noLabel: 'Let them choose',
      data: { cost: DC.evtSuccessionCost || 60 },
    });
    return;
  }
  // c) A threatened bordering minor pleads for protection.
  if (typeof isIndependentOwner === 'function' && Math.random() < (DC.evtMinorPleadChance || 0.04)) {
    if (!G.diplomacy._pleaded) G.diplomacy._pleaded = {};
    const romeSet = new Set(G.regions.filter(r => r && r.owner === II.utils.playerKey()).map(r => r.id));
    const powers = _aiGreatPowerIds();
    const seen = {};
    for (const r of G.regions) {
      if (!r || r.isSea) continue;
      const tid = r.owner;
      if (!tid || tid === II.utils.playerKey() || seen[tid] || S[tid] || G.diplomacy._pleaded[tid]) continue;
      if (!isIndependentOwner(tid)) continue;
      if (II.opening.holdsSyracuse && II.opening.holdsSyracuse(tid)) continue;   // its arc brings it to you (opening.js; namespace.js stubs II.opening, the sandbox loads no opening)
      seen[tid] = 1;
      const bordersRome = adj(r.id).some(nId => romeSet.has(nId));
      if (!bordersRome) continue;
      // A great power looming on their border, far above their weight?
      const threatId = powers.find(pid =>
        G.regions.some(pr => pr && pr.owner === pid &&
          adj(pr.id).some(nId => { const n = R(nId); return n && n.owner === tid; })));
      if (!threatId) continue;
      G.diplomacy._pleaded[tid] = turn;
      diploQueueEvent({
        factionId: tid, kind: 'minor_pleads',
        title: 'A plea from ' + _diploThe(nameOf(tid), tid),
        text: 'The elders of ' + _diploThe(nameOf(tid), tid) + ', fearing ' + _diploThe(nameOf(threatId), threatId) +
          ', offer clientage freely — tribute and open roads in exchange for your shield.',
        yesLabel: 'Take them under our wing', noLabel: 'Turn them away',
        data: { minorId: tid, threatId },
      });
      return;
    }
  }
}

// ── processAIDiplomacy — AI initiates diplomatic events ─────────────────────
// Called after runAI each turn. Queues events that the player responds to
// via the diplomatic event modal (showNextDiploEvent).
// ── processAIDiplomacy — Phase 8: AI raises serializable diplo events ───────
// All events are pure data routed through diploQueueEvent; their effects
// (modifiers + state transitions) live in _diploApplyEvent. No closures, no
// raw G.aiRel pokes. Synergises with P5 (the brain raises war/scheming).
function processAIDiplomacy() {
  if (typeof ensureDiplomacyState === 'function') ensureDiplomacyState();
  const D = G.diplomacy;
  if (!D || !D.factions) return;

  _aiGreatPowerIds().forEach(factionId => {
    const owned = G.regions.filter(r => r.owner === factionId);
    if (!owned.length) return;
    const f = D.factions[factionId];
    if (!f || !f.contact) return;                       // no events until met (§3)
    const op   = f.opinion || 0;
    const st   = f.state;
    const name = FACTION_DATA[factionId].name;
    const ownedProvinces = new Set(owned.map(r => r.province || r.id)).size;

    // One event per faction per turn (the FIFO persists the rest).
    if (Array.isArray(D.pending) && D.pending.some(e => e && e.factionId === factionId)) return;
    // The per-turn rolls below asked again the turn after you answered: one proposal of a kind per
    // aiRepeatCooldown turns (diploQueueEvent stamps f._asked).
    const _DCr = (typeof DIPLOMACY_CONSTANTS !== 'undefined') ? DIPLOMACY_CONSTANTS : {};
    const _fresh = kind => ((G.turn || 1) - ((f._asked && f._asked[kind]) || -999)) >= (_DCr.aiRepeatCooldown || 8);

    const romeAdjacent = owned.some(r => adj(r.id).some(id => {
      const t = R(id); return t && t.owner === II.utils.playerKey();
    }));
    const totalStr = owned.reduce((s, r) => s + r.troops + r.cavalry, 0);
    const factionIncome = (typeof _aiFactionIncome === 'function')
      ? _aiFactionIncome(owned)
      : owned.reduce((s, r) => s + r.income, 0);

    // ── Peace counter-offer (subjugation §3): a power losing the war offers
    // the best terms the SHARED war-score engine says it must — replaces the
    // legacy flat 100 Au peace_offer, so the AI's offer always matches what
    // the player could demand at the table. Doctrine stubbornness included
    // via diploPeaceTermCost. One counter per faction per 4 turns.
    if (st === 'war' && typeof diploWarScore === 'function') {
      const _score = diploWarScore(factionId);
      const _fr = G.diplomacy.factions[factionId];
      const _lastCO = (_fr && _fr._lastCounterOffer) || 0;
      const _DCw = (typeof DIPLOMACY_CONSTANTS !== 'undefined') ? DIPLOMACY_CONSTANTS : {};
      // A coalition's member holds ranks; its leader sues later (diplomacy-coalition.js, diplomacy-v3.md §12.6).
      if (_score >= II.diplomacy.counterOfferAt(factionId) &&
          ((G.turn || 1) - _lastCO) >= (_DCw.aiCounterOfferCooldown || 4) && !II.diplomacy.holdsRanks(factionId)) {
        if (_fr) _fr._lastCounterOffer = G.turn || 1;
        let _term = 'white';
        let _regionId = null, _regionName = '';
        if (typeof diploPeaceTermCost === 'function') {
          // A town is the leaders' to give; a member's separate peace is white or reparations (§3.1).
          // The least it can give: its poorest border town, never its capital.
          if (_score >= diploPeaceTermCost(factionId, 'cede') && diploPeaceTermsFor(factionId).indexOf('cede') >= 0) {
            const _cand = II.diplomacy.cedableTowns(factionId).sort((a, b) => (a.income || 0) - (b.income || 0))[0];
            if (_cand) { _term = 'cede'; _regionId = _cand.id; _regionName = _cand.name; }
          }
          if (_term === 'white' && _score >= diploPeaceTermCost(factionId, 'reparations') && diploPeaceTermsFor(factionId).indexOf('reparations') >= 0) _term = 'reparations';
          // A Protection war: its peace gives back what it took from your client — or, short of that, nothing.
          if (_term === 'white' && _score < diploPeaceTermCost(factionId, 'white')) _term = 'walk_away';
        }
        const _back = _term === 'walk_away' ? [] : diploRestoreDue(factionId);
        const _ret = _back.length ? ', to return ' + _back.map(b => b.r.name).join(' and ') + ' to ' + _aiFactionName(_back[0].ward) : '';
        const _txt = _term === 'cede'
          ? name + ' sues for peace — offering to cede ' + _regionName + _ret + ' and sign an 8-turn truce.'
          : _term === 'reparations'
            ? name + ' sues for peace — offering war reparations' + _ret + ' and an 8-turn truce.'
            : name + ' sues for peace — a white peace' + _ret + ' and an 8-turn truce.';
        diploQueueEvent({
          factionId, kind: 'peace_counter_offer',
          title: name + ' sues for peace',
          text: _txt,
          yesLabel: 'Accept terms', noLabel: 'Fight on',
          data: { term: _term, regionId: _regionId },
        });
        if (Array.isArray(window._aiReplayQueue)) {
          window._aiReplayQueue.push({ type: 'peace_plea', fid: factionId });  // R6
        }
        return;
      }
      // ── R4 (diplomacy-refinement): the mirror — a power WINNING the war
      // dictates terms: an indemnity, or a border region when dominating.
      // Never vassalization (no player-subject state exists). Same engine,
      // same funnels; refusing hardens their resolve.
      const _lastDem = (_fr && _fr._lastDemand) || 0;
      // (between two side-members only a white peace is open: nothing to demand — C31)
      if (_score <= -(_DCw.aiDemandAt || 40) && diploPeaceTermsFor(factionId).indexOf('reparations') >= 0 &&
          ((G.turn || 1) - _lastDem) >= (_DCw.aiDemandCooldown || 5)) {
        if (_fr) _fr._lastDemand = G.turn || 1;
        let dTerm = 'reparations', dRegionId = null, dRegionName = '';
        if (_score <= -((_DCw.aiDemandAt || 40) + 20) && diploPeaceTermsFor(factionId).indexOf('cede') >= 0) {
          // A border town, never your capital (D23).
          const _pcap = (typeof factionCapitalRegion === 'function') ? factionCapitalRegion(II.utils.playerKey()) : null;
          const _dc2 = G.regions.find(r => r && !r.isSea && r.owner === II.utils.playerKey() && !(_pcap && r.id === _pcap.id) &&
            adj(r.id).some(nId => { const n = R(nId); return n && n.owner === factionId; }));
          if (_dc2) { dTerm = 'cede'; dRegionId = _dc2.id; dRegionName = _dc2.name; }
        }
        const _romeInc = G.regions.filter(r => r && !r.isSea && r.owner === II.utils.playerKey())
          .reduce((s, r) => s + (r.income || 0), 0);
        const dGold = Math.max(_DCw.reparationsMin || 80,
          Math.min(_DCw.reparationsMax || 300, Math.round(_romeInc * 2)));
        diploQueueEvent({
          factionId, kind: 'ai_peace_demand',
          title: name + ' dictates terms',
          text: dTerm === 'cede'
            ? name + ', ascendant in this war, demands ' + dRegionName + ' as the price of peace.'
            : name + ', ascendant in this war, demands an indemnity of ' + dGold + ' Au to sheathe the sword.',
          yesLabel: dTerm === 'cede' ? 'Cede ' + dRegionName : 'Pay ' + dGold + ' Au',
          noLabel: 'Fight on',
          data: { term: dTerm, regionId: dRegionId, cost: dGold },
        });
        if (Array.isArray(window._aiReplayQueue)) {
          window._aiReplayQueue.push({ type: 'peace_demand', fid: factionId });  // R6
        }
        return;
      }
    }
    // ── Tribute demand: hostile-but-not-warring strong neighbour ────────────
    if ((st === 'peace' || st === 'cold_war') && op < -20 && op > -70 &&
        romeAdjacent && totalStr > 12 && _fresh('tribute_demand') && Math.random() < 0.18) {
      const _tribute = II.diplomacy.demandGold('tribute');   // turns of your income, not a flat sum (diplomacy-v3.md §12.6)
      diploQueueEvent({
        factionId, kind: 'tribute_demand',
        title: name + ' demands tribute',
        text: name + ' grows impatient and demands ' + _tribute + ' Au as a sign of respect — or face renewed aggression.',
        yesLabel: 'Pay ' + _tribute + ' Au', noLabel: 'Refuse',
        data: { cost: _tribute },
      });
      return;
    }
    // ── Alliance proposal: warm, capable faction seeks a bond ───────────────
    if ((st === 'peace' || st === 'cold_war' || st === 'trade') && op > 75 && ownedProvinces >= 3 &&
        _fresh('alliance_offer') && Math.random() < 0.10) {
      diploQueueEvent({
        factionId, kind: 'alliance_offer',
        title: name + ' proposes an alliance',
        text: name + ' offers a full military alliance — a bond of mutual defence and shared enemies.',
        yesLabel: 'Forge the alliance', noLabel: 'Decline',
      });
      return;
    }
    // ── Trade proposal: friendly, prosperous faction ────────────────────────
    if ((st === 'peace' || st === 'cold_war') && op > DIPLOMACY_CONSTANTS.aiTradeOfferAbove && factionIncome > 50 &&
        !f.pact && _fresh('trade_offer') && Math.random() < 0.12) {   // not while a pact still runs
      diploQueueEvent({
        factionId, kind: 'trade_offer',
        title: name + ' proposes a trade',
        text: name + ' offers a trade between our peoples: about +' + II.diplomacy.tradeIncome(factionId) + ' Au a turn to each of us, until war or until one of us ends it.',
        yesLabel: 'Accept', noLabel: 'Decline',
      });
      return;
    }
    const _DC0 = (typeof DIPLOMACY_CONSTANTS !== 'undefined') ? DIPLOMACY_CONSTANTS : {};
    // ── R4: NAP offer — a wary neighbour proposes formal non-aggression ─────
    if ((st === 'peace' || st === 'cold_war') && op >= -10 && op <= 40 &&
        romeAdjacent && !f.pact && _fresh('nap_offer') && Math.random() < (_DC0.aiNapOfferChance || 0.08)) {
      diploQueueEvent({
        factionId, kind: 'nap_offer',
        title: name + ' proposes non-aggression',
        text: name + ' proposes a formal non-aggression pact — six turns of guaranteed calm on the border.',
        yesLabel: 'Sign the pact', noLabel: 'Decline',
      });
      return;
    }
    // ── R4: envoy gift — goodwill from a neighbour worth cultivating ────────
    if ((st === 'peace' || st === 'cold_war') && op > -20 &&
        _fresh('envoy_gift') && Math.random() < (_DC0.aiGiftChance || 0.06)) {
      diploQueueEvent({
        factionId, kind: 'envoy_gift',
        title: 'Envoys from ' + name,
        text: name + ' sends envoys bearing gifts — amphorae, silver, and warm words. Honour them in return?',
        yesLabel: 'Return the honour (40 Au)', noLabel: 'Accept graciously',
        data: { cost: 40 },
      });
      return;
    }
    // ── R9: border incident — a frontier scuffle needs an answer ────────────
    if ((st === 'peace' || st === 'cold_war') && romeAdjacent &&
        _fresh('border_incident') && Math.random() < (_DC0.evtBorderIncidentChance || 0.05)) {
      diploQueueEvent({
        factionId, kind: 'border_incident',
        title: 'Incident on the ' + name + ' frontier',
        text: 'A skirmish between patrols leaves dead on both sides of the ' + name +
          ' border. Demand reparations — or show restraint and let it pass?',
        yesLabel: 'Demand reparations (40 Au)', noLabel: 'Show restraint',
      });
      return;
    }
    // ── R9: carve-up proposal — a warm neighbour eyes a shared rival ────────
    const _turnNow = G.turn || 1;
    if (st === 'peace' && op > 20 &&
        (_turnNow - (D._lastCarveUp || 0)) >= (_DC0.evtCarveUpCooldown || 10) &&
        Math.random() < (_DC0.evtCarveUpChance || 0.05)) {
      const _romeSet = new Set(G.regions.filter(r => r && r.owner === II.utils.playerKey()).map(r => r.id));
      const _propSet = new Set(owned.map(r => r.id));
      const targetId = _aiGreatPowerIds().find(tid => {
        if (tid === factionId) return false;
        const tf = D.factions[tid];
        if (!tf || !tf.contact || (tf.opinion || 0) >= 0 || tf.state === 'war' || tf.state === 'vassal') return false;
        if (['truce', 'nap', 'trade', 'alliance'].indexOf(tf.state) >= 0 || tf.guarantee) return false;   // bound to you
        let bordersRomeT = false, bordersProp = false;
        for (const r of G.regions) {
          if (!r || r.isSea || r.owner !== tid) continue;
          for (const nId of adj(r.id)) {
            if (_romeSet.has(nId)) bordersRomeT = true;
            if (_propSet.has(nId)) bordersProp = true;
          }
          if (bordersRomeT && bordersProp) return true;
        }
        return false;
      });
      if (targetId) {
        D._lastCarveUp = _turnNow;
        const tn = (FACTION_DATA[targetId] && FACTION_DATA[targetId].name) || targetId;
        diploQueueEvent({
          factionId, kind: 'carve_up',
          title: name + ' proposes a joint campaign',
          text: name + ' proposes to carve up ' + tn + ' — a war on two fronts, spoils to the swift. ' +
            'Joining means open war with ' + tn + '.',
          yesLabel: 'March together', noLabel: 'Decline the scheme',
          data: { targetId },
        });
        return;
      }
    }
  });

  _aiWorldFlavorEvents();

  if (typeof diploCheckCoalition === 'function') diploCheckCoalition();
}

// Back-compat shim — display now lives in diplomacy.js (FIFO, ≤3/turn).
function showNextDiploEvent() {
  if (typeof diploShowNextEvent === 'function') diploShowNextEvent();
}

/** High unrest: a Roman region may revolt and revert to its native tribal ruler. Called each end turn. Silent
 *  while the Unrest crisis is open: its own ending decides whether a town rises (events-v2.md §10.11 2). */
function maybeRomanRebellionFromUnrest() {
  if (typeof G === 'undefined' || G.phase !== 'campaign') return;
  if (II.crises && II.crises.isOpen('unrest')) return;
  if (G.unrest <= 70 || Math.random() >= 0.15) return;
  // Exclude the player's capital (provinceCapital of their home province),
  // not just the literal 'roma_cap' — non-Rome campaigns swap the player
  // home but the rebellion picker should still spare their capital.
  const _homeProv = (typeof playerHomeProvinceKey === 'function') ? playerHomeProvinceKey() : 'rome';
  const _capId    = (typeof provinceCapital === 'function' && provinceCapital(_homeProv))
                    ? provinceCapital(_homeProv).id : 'roma_cap';
  const rebels = playerRegions().filter(r => r.id !== _capId);
  if (!rebels.length) return;
  // Pick weighted by (100 - romanization) — fragile regions are far likelier
  // to revolt; fully romanized regions are effectively immune.
  const t = (typeof pickRebellionTarget === 'function')
    ? pickRebellionTarget(rebels)
    : rebels[Math.floor(Math.random() * rebels.length)];
  if (!t) return;
  // the turn's risings go on one card (events-charges.js)
  if (actions.riseTown(t.id, { card: true })) actions.reduceUnrest(30, 'rebellion');
}


// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
// quickBattle moved to ai-battle.js in the 2026-05 cleanup (Phase 6 split).
II.ai = Object.assign(II.ai || {}, {
  run: runAI,
});
