// js/armies-autoresolve.js
// ─────────────────────────────────────────────────────────────────────────────
// armies-autoresolve.js — the player's attack decided at once (docs/features/Implemented/battle-engine-v2.md §20,
// Phase 4b; mock-up mockups/4-attack.html). armyAttack (armies.js) with { auto: true } runs every gate
// a fought attack does — the siege lock, a healing general, adjacency, the truce's price, the landing,
// the armies joining — then hands the attack here instead of opening the battle:
//   · quickBattle (ai-battle.js — the model the AI's battles are decided by) against the city as it
//     stands: its garrison and every host on it (effectiveDefender), its walls as the siege has left
//     them, the ground the army comes from;
//   · the losses through the funnels a fought battle's go through: resolveArmyBattle for the army and
//     those who joined it (their units — the veterans fall least —, their advance, their XP, their
//     general), applyMergedDefenderLosses for the defence;
//   · a win takes the city as battle.js's win does (the capture, the token garrison, the settlement,
//     the stats, the missions, the opinion), the beaten hosts falling back;
//   · a relief (siege.js relieve: ctx.relief) takes nothing — the garrison's survivors go back to
//     the city and a win lifts the siege (II.siege.reliefDone);
//   · the realm's toll a fought battle takes (actions.battleToll: war exhaustion, unrest);
//   · then the battle's own result card over the map ("Auto-resolved", no morale row), the tiers it
//     unlocked in it; Continue as returnToCampaign after a battle (every panel refreshed, the
//     settlement asked).
// Load order: after armies.js. Public surface: II.armies.resolveAttack.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const LINES = [['troops', 'heavy'], ['lightInf', 'light'], ['cavalry', 'cav'], ['archers', 'arc']];
  const TIER_W = { 1: 1.0, 2: 0.7, 3: 0.45 };   // as distributeQuickBattleLossesToUnits: the veterans fall least

  // The ids of n units of a class lost from the force's records, tier-weighted.
  function _lost(units, cls, n) {
    const out = new Set();
    let need = Math.floor(n);
    while (need-- > 0) {
      const c = units.filter(u => u && u.cls === cls && !out.has(u.id));
      if (!c.length) break;
      let r = Math.random() * c.reduce((s, u) => s + (TIER_W[u.tier] || 1), 0), pick = c[c.length - 1];
      for (const u of c) { r -= TIER_W[u.tier] || 1; if (r <= 0) { pick = u; break; } }
      out.add(pick.id);
    }
    return out;
  }
  const _figs = units => units.reduce((s, u) => s + (u.figureCount || 0), 0);
  const _per = () => (typeof UNIT_FIGURE_SCALE !== 'undefined' ? UNIT_FIGURE_SCALE : 10);

  /** The attack decided (armies.js armyAttack, { auto: true }). o: { army — the one ordered,
   *  combatants — it and the armies joining, pseudo — the force as armyAttack built it, target, ctx —
   *  the battle's context (a siege's, a landing's, the ground). */
  function resolveAttack(o) {
    const pk = II.utils.playerKey(), T = o.target, army = o.army, prevOwner = T.owner;
    // The battle's cost to the realm, as a fought one pays it (romanization.js).
    actions.battleToll();
    // Tiers a win unlocks wait for the result card, as in a fought battle (battle.js, troop-trees.js).
    window._brcShown = false;
    window._accumulateBattleTierUnlocks = true;
    window._battleTierUnlockBuffer = [];
    const tierWrap = document.getElementById('brc-tier-wrap');
    if (tierWrap) tierWrap.hidden = true;
    const sc = typeof getSiegeContext === 'function' ? getSiegeContext(T.id, army.id) : null;
    const eff = effectiveDefender(T, o.helpers);   // (the enemy's from next door: armies-support.js)
    const def = sc && sc.active ? Object.assign({}, eff, { fort: sc.effectiveFort }) : eff;
    const units = [].concat(...o.combatants.map(a => (Array.isArray(a.units) ? a.units : [])));
    // (walls stormed as the storm fights them: what the works made of them — armies.js armyAttack)
    const lead = II.generals.battleCommander(army);   // (the general it would fight under: a landing's, the one aboard)
    // (an ally's men as their own people, as they fight: armies.js buildAttackerFigureList; a relief on the
    // city's ground, under its sky, as it is fought: siege.js relieve)
    const asFought = [].concat(...o.combatants.map(a => {
      const side = a.faction || a.owner, ally = side && !II.utils.isPlayerKey(side) ? side : null;
      return (Array.isArray(a.units) ? a.units : []).map(u => (ally && !u.isMerc && !u.special ? Object.assign({}, u, { isMerc: true, spriteFaction: ally }) : u));
    }));
    const relievedCity = o.ctx && o.ctx.relief && R(o.ctx.relief.cityId);
    const r = quickBattle(Object.assign({}, o.pseudo, { units: asFought, locationId: army.locationId, generalId: lead ? lead.id : null }), def,
      o.ctx && o.ctx.storm ? { storm: o.ctx.storm } : o.ctx && o.ctx.navalInvasion ? { field: _qbLanding(T) }
        : relievedCity ? { field: II.weather.field(relievedCity, army.locationId, { walls: false }) } : undefined);
    // The force's losses, unit by unit, and what each class had.
    const lost = new Set();
    LINES.forEach(([k, cls]) => _lost(units, cls, (r.attackerLost || {})[k] || 0).forEach(id => lost.add(id)));
    const survivorsByUnitId = {};
    units.forEach(u => { survivorsByUnitId[u.id] = lost.has(u.id) ? 0 : (u.figureCount || 0); });
    const ofCls = (cls, kept) => units.filter(u => (cls === 'inf' ? u.cls === 'heavy' || u.cls === 'light' : u.cls === cls) && (kept ? !lost.has(u.id) : lost.has(u.id)));
    const card = {
      atkInfLost: _figs(ofCls('inf', false)), atkCavLost: _figs(ofCls('cav', false)), atkArcLost: _figs(ofCls('arc', false)),
      atkInfLeft: _figs(ofCls('inf', true)), atkCavLeft: _figs(ofCls('cav', true)), atkArcLeft: _figs(ofCls('arc', true)),
    };
    const dl = r.defenderLost || {}, n = k => Math.max(0, def[k] || 0);
    card.defInfLost = ((dl.troops || 0) + (dl.lightInf || 0)) * _per(); card.defCavLost = (dl.cavalry || 0) * _per(); card.defArcLost = (dl.archers || 0) * _per();
    card.defInfLeft = Math.max(0, n('troops') + n('lightInf') - (dl.troops || 0) - (dl.lightInf || 0)) * _per();
    card.defCavLeft = Math.max(0, n('cavalry') - (dl.cavalry || 0)) * _per();
    card.defArcLeft = Math.max(0, n('archers') - (dl.archers || 0)) * _per();

    // (the reactions' facts, events-reactions.js: your losses as the card counts them, the odds as the roll fell)
    const _all = card.atkInfLost + card.atkCavLost + card.atkArcLost + card.atkInfLeft + card.atkCavLeft + card.atkArcLeft;
    const facts = { gen: lead ? lead.id : null, share: _all ? (card.atkInfLost + card.atkCavLost + card.atkArcLost) / _all : 0,
      odds: r.ratio > 0 ? 1 / r.ratio : 99, storm: !!(o.ctx && o.ctx.storm), capital: r.win && !relievedCity && factionCapitalRegion(prevOwner) === T, now: true };
    if (actions && actions.recordBattle) actions.recordBattle({ at: T.id, from: army.locationId, att: pk, def: prevOwner, win: r.win ? 'att' : 'def', facts });
    // The defence's losses, the garrison's and every host's on it (ai.js).
    applyMergedDefenderLosses(T, r, eff, r.win);
    const relief = o.ctx && o.ctx.relief;
    if (relief) {
      if (r.win) { G.stats.battlesWon++; if (typeof recordMilestoneOnce === 'function') recordMilestoneOnce('firstVictory', 'First victory in the field', 3); }
      else G.stats.battlesLost++;
      II.siege.reliefDone(relief, r.win, survivorsByUnitId);
    } else if (r.win) {
      // The city taken, as battle.js's win takes it: the beaten hosts fall back, the token garrison,
      // the settlement, the stats and the missions, the opinion of the power that lost it.
      if (typeof _aiRelocateSurvivingDefenders === 'function') _aiRelocateSurvivingDefenders(T, prevOwner);
      if (actions && actions.captureRegion) actions.captureRegion(T.id, pk); else setTownOwner(T.id, pk);
      const tok = (typeof CONQUEST_CONSTANTS !== 'undefined' && CONQUEST_CONSTANTS.tokenOccupation) || { troops: 1, cavalry: 0, archers: 0 };
      T.troops = tok.troops; T.cavalry = tok.cavalry; T.archers = tok.archers; T.lightInf = 0;
      G.stats.battlesWon++;
      G.stats.regionsConquered++;
      if (typeof recordMilestoneOnce === 'function') recordMilestoneOnce('firstVictory', 'First victory in the field', 3);
      if (typeof recordMissionBattleWin === 'function') recordMissionBattleWin(T.id);
      if (typeof queuePlayerSettlement === 'function') queuePlayerSettlement(T.id, prevOwner, { armyId: army.id, siege: o.ctx });
      else if (actions && actions.applySettlementPolicy) actions.applySettlementPolicy(T.id, 'occupy', {});
      log(fac(pk).name + ' captures ' + T.name + '!', 'go');
    } else {
      G.stats.battlesLost++;
      log('Repulsed from ' + T.name + '. The men need rest.', 'wa');
    }
    // The force's own funnel: its units, its advance onto a city won, its XP, its general — the joiners
    // through it too (resolveArmyBattle reads _combinedParticipants). A fought battle's render scale
    // doesn't apply: these are the real men.
    delete army._combinedFigureMap;
    window._pendingArmyBattleId = null;
    const kept = cls => units.filter(u => u.cls === cls && !lost.has(u.id)).length;
    window.resolveArmyBattle(army.id, kept('heavy') + kept('light'), kept('cav'), r.win, { survivorsByUnitId, routedUnitIds: [] });
    if (typeof checkWinCondition === 'function') checkWinCondition();
    if (typeof updateFactionList === 'function') updateFactionList();
    // Every panel at once (the dock's unit cards behind the card) — returnToCampaign's refresh().
    if (typeof refresh === 'function') refresh();

    // The battle's result card, over the map.
    const before = card.atkInfLost + card.atkCavLost + card.atkArcLost + card.atkInfLeft + card.atkCavLeft + card.atkArcLeft;
    const share = before ? (card.atkInfLost + card.atkCavLost + card.atkArcLost) / before : 0;
    showBattleResultCard(Object.assign(card, {
      attackerWon: r.win, attackerName: o.pseudo.name, defenderName: T.name,
      attackerOwner: pk, defenderOwner: prevOwner, playerIsAttacker: true, defenderRegionName: T.name,
      retaken: r.win && !relief && II.settlement.isReconquest(T), relieved: !!relief,
      honor: r.win ? (share < 0.2 ? 'Decisive Victory' : share < 0.4 ? 'Hard-Won Victory' : 'Pyrrhic Victory') : (share > 0.75 ? 'Crushing Defeat' : 'Defeat'),
      contextLine: 'Auto-resolved', noMorale: true,
      // Continue, as returnToCampaign after a fought battle: the card closes, the tiers pop up on the map
      // again, the panels refresh, and a city taken asks what becomes of it (the settlement).
      onContinue: () => {
        hideBattleResultCard();
        window._accumulateBattleTierUnlocks = false;
        if (typeof refresh === 'function') refresh();
        if (typeof showPendingSettlementOnCampaign === 'function') showPendingSettlementOnCampaign(100);
        if (II.charges) II.charges.endMet();   // a town retaken: its ending now (events-charges.js)
      },
    }));
    return r;
  }

  window.II = window.II || {};
  II.armies = Object.assign(II.armies || {}, { resolveAttack });
})();

;
// js/armies-support.js
// ─────────────────────────────────────────────────────────────────────────────
// armies-support.js — battle engine v2 Phase 6b (docs/features/Implemented/live-defence.md §3 6b): armies from next door.
// Who may come to a battle at a town, one rule for the order card (army-orders.js), the defence card
// (live-defence.js), the attack (armies.js) and the AI (ai.js): an army in the town or a land region bordering
// it, of the side's faction, its clients or its allies, free to fight that enemy, free this round, and held by
// nothing. Defending is army against army: help comes only to a town with an army of its side in it, and
// never into a walled one. The player chooses theirs; the AI's come as it decides.
// Load order: after armies.js. Public surface: II.support.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const options = { ai: true };   // the AI's use of it (off: the sandbox's baseline, when measuring)
  const pk = () => II.utils.playerKey();
  // The player's key, where someone plays it: the campaign sandbox has its AI play it, as any other power.
  const human = f => !II.campaignSim && II.utils.isPlayerKey(f);
  const sideOf = a => a.faction || pk();   // (a player's army may carry no key)
  const men = a => (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0);
  const isFleet = a => typeof isNavalArmy === 'function' && isNavalArmy(a);
  const sea = id => typeof isSeaZone === 'function' && isSeaZone(id);
  const all = () => Object.values(G.armies || {});
  const here = (a, T) => String(a.locationId) === String(T.id);
  const subjects = () => (G.diplomacy && G.diplomacy.subjects) || {};

  // A round: the player's turn, or the AI's with its replay. An army fights once a round (the one attacked
  // where it stands fights all the same); every battle's armies are marked for it.
  const round = () => G.supportRound || 0;
  const newRound = () => { G.supportRound = round() + 1; };
  const mark = armies => armies.forEach(a => { if (a) a._busyRound = round(); });

  /** The land neighbours of a town, as the movement graph has them: its borders and strait crossings, no
   *  blocked range, never across the sea. */
  const nextDoor = T => adj(T.id).filter(id => !sea(id)).map(String);

  /** Does f's army fight for this side? Its own, its clients', its liege's; for the player (and the
   *  player's for an AI power) the alliance; between two AI powers, theirs if they have one. */
  function friendOf(f, side) {
    if (f === side) return true;
    const S = subjects();
    if ((S[f] && S[f].liege === side) || (S[side] && S[side].liege === f)) return true;
    if (II.subjects && II.subjects.together(f, side)) return true;   // two subjects sent at one city
    const F = G.diplomacy && G.diplomacy.factions;
    // Two on the same side of one war (its record): friends against the other side — a coalition's members, and any
    // AI war with members (diplomacy-v3.md §12.6; generals-and-late-game.md §8a, rule 2).
    if (II.diplomacy && II.diplomacy.sameSide && II.diplomacy.sameSide(f, side)) return true;
    if (II.utils.isPlayerKey(side)) return !!(F && F[f] && F[f].state === 'alliance');
    if (II.utils.isPlayerKey(f)) return !!(F && F[side] && F[side].state === 'alliance');
    return typeof diploFvFState === 'function' && diploFvFState(f, side) === 'alliance';
  }
  /** May f's army fight this enemy for this side? A client follows its liege; you defend your subject from a free people,
   *  which no war is ever declared on; anyone else must be at war with it: supporting neither starts a war nor breaks a
   *  truce. */
  function mayFight(f, side, enemy) {
    if (f === side) return true;
    const S = subjects();
    if (S[f] && S[f].liege === side) return true;
    if (human(f) && S[side] && S[side].liege === f && isIndependentOwner(enemy)) return true;
    if (II.subjects && II.subjects.together(f, side)) return true;
    return typeof diploAtWar === 'function' && diploAtWar(f, enemy);
  }
  /** Does this army, standing in the town, defend it (ai.js effectiveDefender's rule)? Its owner's, its owner's subject's, its
   *  owner's liege's. */
  const defends = (a, T) => {
    if (!a || !here(a, T) || isFleet(a)) return false;
    const f = sideOf(a), S = subjects();
    return f === T.owner || !!(S[f] && S[f].liege === T.owner) || !!(S[T.owner] && S[T.owner].liege === f);
  };
  /** The army besieging the town a stands in, while it still lies before it (a siege whose army is gone
   *  stays on record until the turn's end: siege.js tick). */
  function besieger(a) {
    const s = G.sieges && G.sieges[a.locationId], b = s && G.armies[s.armyId];
    return b && adj(b.locationId).map(String).indexOf(String(a.locationId)) >= 0 ? b : null;
  }
  /** Held by nothing: a fleet, the empty, a general healing, a siege it holds, a besieged town it is shut
   *  in (T's own aside, and a sally on its besiegers), a battle already this round. */
  function free(a, T) {
    if (!a || isFleet(a) || men(a) <= 0 || a._busyRound === round()) return false;
    if (II.generals.armyHeals(a)) return false;
    if (a.faction && subjects()[a.faction] && subjects()[a.faction].exempt) return false;   // exempt from war (subjects-bond.js)
    // (a siege holds its army — but at that city itself a subject's joins its liege's storm)
    const held = typeof armyActiveSiegeCityId === 'function' && armyActiveSiegeCityId(a.id);
    if (held && !(String(held) === String(T.id) && a.faction && subjects()[a.faction])) return false;
    const b = besieger(a);
    return !b || here(a, T) || String(b.locationId) === String(T.id);
  }
  const canCome = (a, T, side, enemy) => free(a, T) && friendOf(sideOf(a), side) && mayFight(sideOf(a), side, enemy);

  /** Those who may come with the player's army to its attack on T: here — standing with it (they start in);
   *  next — next door (they start out). Each spends its turn. */
  function forAttack(army, T) {
    const out = { here: [], next: [] };
    if (!army || !T || isFleet(army)) return out;
    const near = nextDoor(T);
    all().forEach(a => {
      if (a === army || a.acted || near.indexOf(String(a.locationId)) < 0 || !canCome(a, T, pk(), T.owner)) return;
      (String(a.locationId) === String(army.locationId) ? out.here : out.next).push(a);
    });
    return out;
  }
  /** An army of the town's side (or the player's) in it? Help comes to no one else. */
  const heldByArmy = T => all().some(a => here(a, T) && !isFleet(a) && men(a) > 0 && (friendOf(sideOf(a), T.owner) || human(sideOf(a))));
  /** Those the player may send to the defence of T against enemy: theirs, their clients', their allies',
   *  next door; none to a walled town or one held by its garrison alone. */
  function forDefence(T, enemy) {
    if (!T || Number(T.fort) > 0 || !heldByArmy(T)) return [];
    const near = nextDoor(T);
    return all().filter(a => near.indexOf(String(a.locationId)) >= 0 && friendOf(sideOf(a), pk()) && friendOf(sideOf(a), T.owner)
      && (human(sideOf(a)) || II.utils.isPlayerKey(T.owner)) && canCome(a, T, T.owner, enemy));
  }
  // A start host keeping its post holds (campaign-starts.js); so does one on its power's seat, the capital guard's town (ai.js _aiCapitalGuard).
  const onSeat = a => {
    const f = sideOf(a), seat = factionCapitalRegion(f);   // its seat, not the first province capital it holds (bug C25)
    return !!seat && seat.owner === f && String(seat.id) === String(a.locationId);
  };
  const holds = a => (II.starts && II.starts.holds(a)) || onSeat(a);
  /** Those the AI sends to the defence of T against enemy: every free host of its side next door. */
  function aiDefenders(T, enemy) {
    if (!options.ai || !T || !T.owner || Number(T.fort) > 0 || human(T.owner) || !heldByArmy(T)) return [];
    const near = nextDoor(T);
    return all().filter(a => near.indexOf(String(a.locationId)) >= 0 && !human(sideOf(a)) && !holds(a) && canCome(a, T, T.owner, enemy));
  }
  /** The hosts an AI power may add to its group's attack on T, strongest first: next door, its own and its
   *  clients', not yet moved this turn, none pinned or holding a prize; ok(host) has the caller's say. */
  function aiHelpers(fid, T, group, pinned, ok) {
    if (!options.ai) return [];
    const near = nextDoor(T), turn = G.turn || 1, max = (COMBAT_CONSTANTS.support || {}).aiHelpers || 0;
    return all().filter(h => near.indexOf(String(h.locationId)) >= 0 && group.indexOf(h) < 0 && h._aiMovedTurn !== turn && h._aiLentTurn !== turn
      && !h._aiCombinedInto && !(h._aiCombineWith && h._aiCombineWith.length) && !(h._consolidateUntilTurn && turn < h._consolidateUntilTurn)
      && !(pinned && pinned.has(h.id)) && !holds(h) && !human(sideOf(h)) && canCome(h, T, fid, T.owner) && (!ok || ok(h)))
      .sort((a, b) => men(b) - men(a)).slice(0, max);
  }
  /** An AI attack goes ahead: those from next door spend their move, and all fight once this round. */
  function aiCommit(fighters, group, helpers) {
    const turn = G.turn || 1;
    fighters.forEach(h => { if (group.indexOf(h) < 0) h._aiLentTurn = turn; });
    mark(fighters.concat(helpers || []));
  }

  II.support = Object.assign(II.support || {}, { options, newRound, mark, nextDoor, friendOf, mayFight, canCome, forAttack, heldByArmy, defends, forDefence,
    aiDefenders, aiHelpers, aiCommit, sideOf });
})();

;
// js/siege.js
// ─────────────────────────────────────────────────────────────────────────────
// siege.js — a siege on the campaign map (docs/features/Implemented/siege-v2.md §3, §9a, §10): its works on three
// fronts (the gate, a stretch of wall either side) and its battery, built turn by turn; what they make of
// the walls — the reduction the storm faces, the breach — read by the storm and the odds through
// getSiegeContext (armies.js); and its turn, at the end of each (the works, the battery's battering, the
// breach, the garrison's nerve, the attrition on both sides).
//
// The record is G.sieges[cityId] (armies.js armyBesiege, ai.js _aiBesiege lay it through lay()); its
// works are additive fields — fronts { gate | left | right: { work, progress, built[] } } and battery
// { catapults, ballistae, building } — made for an older record by ensure() (no save bump).
// A work changed while it is building loses what was done on it (§10); the battery's engines stay.
// Food (§3c): food, foodStart — the city's stores in turns; out of them it thins, then surrenders.
// Relief (§3d): relieve() — your army at the besiegers of a city of yours, a battle in the field before
// its walls with the garrison in the relieving force (battle.js and armies-autoresolve.js read the
// context's relief: nothing taken, reliefDone after); aiRelieve() — the AI's, decided at once.
//
// Load order: after armies.js. Public surface: II.siege.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const RULES = () => window.SIEGE_RULES, WORKS = () => window.SIEGE_WORKS;
  const kindOf = front => (front === 'gate' ? 'gate' : front === 'battery' ? 'battery' : 'wall');
  const isPlayerSide = army => !army.faction || II.utils.isPlayerKey(army.faction);

  /** A work of a front's kind, by id. */
  /** What a storm has against the walls (siege-battle.js): each front's work standing — the one it is on
   *  if built, else the last built — the battery's engines, the walls' breach; a city not besieged (rec
   *  null), ladders and axes only. Given the city: the walls' arrows still flying and their level (lvl,
   *  their height). */
  function stormOf(rec, cityId) {
    const R = window.SIEGE_RULES, works = { gate: 'axes', left: 'ladders', right: 'ladders', catapults: 0, ballistae: 0 };
    const sc = cityId != null ? getSiegeContext(cityId) : null, lvl = sc ? sc.baseFort : null;
    const pressure = sc ? sc.defenderMoralePenalty || 0 : 0;
    if (!rec) return { works, breach: 0, breached: false, wallFire: 1, lvl, pressure };
    ensure(rec);
    R.fronts.forEach(k => { const f = rec.fronts[k]; if (f && f.built && f.built.length) works[k] = f.built.indexOf(f.work) >= 0 ? f.work : f.built[f.built.length - 1]; });
    works.catapults = (rec.battery && rec.battery.catapults) || 0; works.ballistae = (rec.battery && rec.battery.ballistae) || 0;
    works.barricades = rec.defence.built.slice();
    return { works, breach: rec.breachProgress || 0, breached: !!rec.breached, wallFire: sc ? II.siegeSim.wallFire(sc) : 1, lvl, pressure };
  }
  /** The storm an AI siege of `city` builds toward (SIEGE_RULES.startAi; its battery an engine a turn while
   *  the works go up): what the AI weighs before it lays one. */
  function aiStorm(city) {
    const st = RULES().startAi, rec = { breached: false, fronts: {} }, base = Math.max(0, Number(city.fort) || 0);
    RULES().fronts.forEach(f => { rec.fronts[f] = { built: [st[f]] }; });
    effects(rec, city);
    const turns = Math.min(RULES().batteryMax, Math.max(...RULES().fronts.map(f => (workOf(f, st[f]) || {}).turns || 0)));
    return { works: { gate: st.gate, left: st.left, right: st.right, catapults: st.battery === 'catapult' ? turns : 0, ballistae: st.battery === 'ballista' ? turns : 0,
      barricades: turns >= RULES().aiBarricadeFrom ? ['gate'] : [] }, breach: 0, breached: false,
      wallFire: II.siegeSim.wallFire({ baseFort: base, wallFireFort: base - rec.fortReduction }), lvl: base };
  }
  function workOf(front, id) { return (WORKS()[kindOf(front)] || []).find(w => w.id === id) || null; }
  /** A city on rock: no mine under it. */
  function onRock(city) { return !!city && RULES().rockTerrain.indexOf(II.terrain.of(city).key) >= 0; }

  /** A city's stores, in turns: by its size, more with a granary. */
  function foodOf(city) {
    const RU = RULES(), b = city && city.buildings;
    return RU.foodBase + Math.max(1, city ? city.tier || 1 : 1) * RU.foodPerTier + (b && b.granary ? RU.foodGranary : 0);
  }
  /** A port its besiegers' fleet doesn't hold: fed from the sea. */
  function fedBySea(city, army) {
    const sea = typeof isSeaZone === 'function' ? isSeaZone : () => false, by = army && (army.faction || II.utils.playerKey());
    const zones = adj(city.id).filter(sea);
    if (!zones.length) return false;
    return !Object.values(G.armies || {}).some(a => a && a.naval && zones.indexOf(a.locationId) >= 0 && (a.faction || II.utils.playerKey()) === by);
  }

  /** The record, its works made sure of: a siege from before them gets the start, its free works standing
   *  (and, given its city, the stores it has). */
  function ensure(rec, city) {
    if (!rec) return rec;
    if (rec.food == null && city) { rec.food = foodOf(city); rec.foodStart = rec.food; }
    if (!rec.fronts) {
      const st = RULES().start;
      rec.fronts = {};
      RULES().fronts.forEach(f => {
        const free = kindOf(f) === 'gate' ? 'axes' : 'ladders';
        rec.fronts[f] = { work: st[f], progress: 0, built: [free] };
      });
    }
    if (!rec.battery) rec.battery = { catapults: 0, ballistae: 0, building: RULES().start.battery };
    if (!rec.defence) rec.defence = { built: [], building: null, progress: 0 };   // (the garrison's barricades: the ways whose street)
    return rec;
  }

  /** Lay a siege of `city` by `army` — the record, its fronts on their start (the AI's own start). */
  function lay(army, city) {
    if (!G.sieges) G.sieges = {};
    const garrison = (city.troops || 0) + (city.lightInf || 0) + (city.cavalry || 0) + (city.archers || 0);
    const rec = ensure({ armyId: army.id, mine: isPlayerSide(army), turns: 0, breachProgress: 0, breached: false, fortReduction: 0,
      defenderMoralePenalty: 0, garrisonStart: garrison, garrisonAttritionAppliedTurn: null, attackerAttritionAppliedTurn: null }, city);
    if (!isPlayerSide(army)) {
      const st = RULES().startAi;
      RULES().fronts.forEach(f => { if (!(f === 'left' || f === 'right') || !workOf(f, st[f]).notOnRock || !onRock(city)) rec.fronts[f].work = st[f]; });
      rec.battery.building = st.battery;
    }
    G.sieges[city.id] = rec;
    effects(rec, city);
    return rec;
  }

  /** A front's turns still to build its work (0: it stands). */
  function turnsLeft(rec, front) {
    const f = rec.fronts[front], w = workOf(front, f.work);
    if (!w || f.built.indexOf(w.id) >= 0) return 0;
    return Math.max(0, w.turns - f.progress);
  }
  /** Turns until every front's work stands (0: ready to storm as planned). */
  function readyIn(rec) {
    ensure(rec);
    return Math.max(0, ...RULES().fronts.map(f => turnsLeft(rec, f)));
  }
  const ready = rec => !!rec && (!!rec.breached || readyIn(rec) === 0);

  /** The works' choice for a front of a siege: each work, what it costs to take now. */
  function options(cityId, front) {
    const rec = ensure(G.sieges && G.sieges[cityId]), city = R(cityId);
    if (!rec) return [];
    if (front === 'battery') {
      const b = rec.battery;
      return WORKS().battery.map(w => ({ w, on: b.building === w.id })).concat([{ w: { id: null, name: 'Hold', glyph: 'clavis' }, on: !b.building }]);
    }
    const f = rec.fronts[front], cur = workOf(front, f.work), losing = cur && f.built.indexOf(cur.id) < 0 && f.progress > 0 ? cur : null;
    return WORKS()[kindOf(front)].map(w => {
      const stands = f.built.indexOf(w.id) >= 0, on = f.work === w.id;
      return { w, on, stands,
        left: stands ? 0 : on ? w.turns - f.progress : w.turns,
        off: w.notOnRock && onRock(city) ? 'rock' : null,
        loses: !on && losing ? losing : null };
    });
  }

  /** Change what a front builds (a free order). The work it was building is lost; what stands stays. */
  function change(cityId, front, id) {
    const rec = ensure(G.sieges && G.sieges[cityId]);
    if (!rec) return false;
    if (front === 'battery') {
      if (id && !WORKS().battery.some(w => w.id === id)) return false;
      rec.battery.building = id || null;
      return true;
    }
    const w = workOf(front, id), f = rec.fronts[front];
    if (!w || !f || (w.notOnRock && onRock(R(cityId)))) return false;
    if (f.work !== id) { f.work = id; f.progress = 0; }
    return true;
  }

  /** What the works make of the walls: the reduction the storm faces (a gate open, a way onto the
   *  walls; a breach at least two), capped at the walls there are. */
  function effects(rec, city) {
    const base = Math.max(0, Number(city.fort || 0));
    const gate = rec.fronts.gate.built.some(id => (workOf('gate', id) || {}).opens) ? 1 : 0;
    const way = ['left', 'right'].some(f => rec.fronts[f].built.some(id => (workOf(f, id) || {}).way)) ? 1 : 0;
    rec.fortReduction = Math.min(base, rec.breached ? Math.max(2, gate + way) : gate + way);
    if (rec.breached) rec.breachProgress = 100;
  }

  // The street behind each way in, as the garrison's barricades name it.
  const STREET = { gate: 'main street', left: 'left street', right: 'right street' };
  /** An AI garrison's next barricade: behind a way the besiegers' works open (the ram or the fire at the
   *  gate, a tower, a ramp, a mine), else the next in the ways' order (the gate's first). */
  function aiBarricade(rec) {
    const opens = f => { const w = workOf(f, rec.fronts[f].work) || {}; return w.opens || w.way || w.breach ? 1 : 0; };
    return RULES().fronts.filter(f => rec.defence.built.indexOf(f) < 0).sort((p, q) => opens(q) - opens(p))[0] || null;
  }
  /** Your garrison bars the street behind a way in (a city of yours besieged): a turn's work, one at a time. */
  function defend(cityId, front) {
    const rec = ensure(G.sieges && G.sieges[cityId], R(cityId)), D = rec && rec.defence;
    if (!D || D.building || D.built.indexOf(front) >= 0 || RULES().fronts.indexOf(front) < 0) return false;
    D.building = front; D.progress = 0;
    return true;
  }

  /** A starved city opens its gates to its besiegers: its garrison lays down its arms, the besieging army
   *  marches in; the player is asked how to take it (the Conquest dialog, "Starved"), the AI picks. */
  function surrender(cityId, siege, army, city) {
    const by = army.faction || II.utils.playerKey(), prev = city.owner, player = isPlayerSide(army);
    const men = ((city.troops || 0) + (city.lightInf || 0) + (city.cavalry || 0) + (city.archers || 0)) * (typeof UNIT_FIGURE_SCALE !== 'undefined' ? UNIT_FIGURE_SCALE : 10);
    city.troops = 0; city.lightInf = 0; city.cavalry = 0; city.archers = 0;
    if (typeof _aiRelocateSurvivingDefenders === 'function') _aiRelocateSurvivingDefenders(city, prev);
    delete G.sieges[cityId];
    const prot = !player && II.diplomacy.protectionOf ? II.diplomacy.protectionOf(prev) : undefined;   // (before a last town ends them)
    actions.captureRegion(city.id, by);
    const tok = (typeof CONQUEST_CONSTANTS !== 'undefined' && CONQUEST_CONSTANTS.tokenOccupation) || { troops: 1, cavalry: 0, archers: 0 };
    city.troops = tok.troops; city.cavalry = tok.cavalry; city.archers = tok.archers; city.lightInf = 0;
    army.locationId = city.id;
    if (player) {
      G.stats.regionsConquered++;
      log(city.name + ' starves and opens its gates.', 'go', 'war');
      if (typeof queuePlayerSettlement === 'function') queuePlayerSettlement(city.id, prev, { armyId: army.id, starved: { turns: siege.turns, men } });
    } else {
      if (actions.applySettlementPolicy && typeof aiPickSettlementPolicy === 'function') actions.applySettlementPolicy(city.id, aiPickSettlementPolicy(by, city, prev), { ai: true });
      // A city starved into surrender is a conquest like a storm: the same diplomatic reactions (D9).
      if (typeof diploOnAiConquest === 'function') diploOnAiConquest(by, prev, city, prot);
      if (window._aiReplayQueue) window._aiReplayQueue.push({ type: 'conquest', fid: by, prevOwner: prev, regionId: city.id, regionName: city.name, fx: city.fx, fy: city.fy });
      if (II.utils.isPlayerKey(prev)) log(city.name + ' starves and opens its gates to ' + nameOf(by) + '.', 'ba', 'war');
      else II.chronicle.conquest(by, prev, city);
      // a town of yours lost costs the realm's calm, starved out as much as stormed (ai.js's captures: bug list C59)
      if (II.utils.isPlayerKey(prev) && actions.addUnrest) actions.addUnrest(20, 'ai_capture_player_region');
      if (II.utils.isPlayerKey(prev) && II.reactions) II.reactions.lost(city.id, by);   // A City Lost (events-reactions.js)
    }
    if (typeof syncTownOwnership === 'function') syncTownOwnership();
  }

  // ── Relief ────────────────────────────────────────────────────────────────
  const LINES = [['troops', 'heavy'], ['lightInf', 'light'], ['cavalry', 'cav'], ['archers', 'arc']];
  const sideOf = a => a.faction || II.utils.playerKey();
  const perUnit = () => (typeof unitFigureScale === 'function' ? unitFigureScale() : (typeof UNIT_FIGURE_SCALE !== 'undefined' ? UNIT_FIGURE_SCALE : 10));
  /** The besiegers of a city: the besieging host and its side's others camped with it. */
  function besiegers(cityId) {
    const rec = G.sieges && G.sieges[cityId], host = rec && G.armies && G.armies[rec.armyId];
    if (!host) return [];
    return Object.values(G.armies).filter(a => a && sideOf(a) === sideOf(host) && String(a.locationId) === String(host.locationId)
      && !(typeof isNavalArmy === 'function' && isNavalArmy(a)));
  }
  /** A city's garrison as an army's units, for a relief: its men join the relieving force (garrisonBack
   *  returns what is left of them). */
  function garrisonForce(city) {
    const units = [];
    const tier = cls => garrisonTier(city, cls);   // the tier its battles have earned (veterancy.js)
    LINES.forEach(([k, cls]) => { for (let i = 0; i < (city[k] || 0); i++) units.push({ id: 'gar:' + city.id + ':' + cls + ':' + i, cls, tier: tier(cls), figureCount: perUnit() }); });
    const out = { id: 'gar:' + city.id, owner: city.owner, locationId: city.id, units };
    LINES.forEach(([k]) => { out[k] = city[k] || 0; });
    (II.armies.garrisonSpecials ? II.armies.garrisonSpecials(city) : []).forEach(({ id, sp, n }) => {
      for (let i = 0; i < n; i++) units.push({ id: 'garsp:' + city.id + ':' + id + ':' + i, cls: sp.cls, tier: 1, figureCount: sp.figures, special: id });
      LINES.forEach(([k, cls]) => { if (cls === sp.cls) out[k] += n; });
    });
    return out;
  }
  function garrisonBack(city, ids, survivors, figureMap) {
    if (!survivors) return;
    const figs = { heavy: 0, light: 0, cav: 0, arc: 0 }, specials = {};
    ids.forEach(id => {
      let s = Math.max(0, Number(survivors[id]) || 0);
      const m = figureMap && figureMap[id];
      if (m && m.rendered > 0 && m.real > m.rendered) s = Math.min(m.real, Math.round(s * m.real / m.rendered));
      if (id.indexOf('garsp:') === 0) {   // (a special of the garrison's: a unit kept while a man of it stands)
        const sid = id.split(':').slice(-2)[0];
        specials[sid] = (specials[sid] || 0) + (s > 0 ? 1 : 0);
        return;
      }
      figs[id.split(':').slice(-2)[0]] += s;
    });
    LINES.forEach(([k, cls]) => { city[k] = Math.min(city[k] || 0, Math.round(figs[cls] / perUnit())); });
    Object.keys(specials).forEach(sid => {
      const have = II.armies.garrisonSpecialCount(city, sid);
      if (have > specials[sid]) II.armies.takeGarrisonSpecial(city, sid, have - specials[sid]);
    });
  }
  /** The besiegers' camp before the walls, as a battle's defender: where they stand, the city's ground
   *  and name, no walls and no garrison of its own. */
  function campOf(city, host) {
    return Object.assign({}, city, { id: host.locationId, owner: sideOf(host), troops: 0, lightInf: 0, cavalry: 0, archers: 0, fort: 0, specials: null });
  }

  /** Your army at the besiegers of a city of yours: the battle (or, opts.auto, decided at once) — the
   *  army and the garrison against the besiegers in the field. False when it can't. */
  function relieve(armyId, cityId, opts) {
    const army = G.armies[armyId], city = R(cityId), rec = G.sieges && G.sieges[cityId], host = rec && G.armies[rec.armyId];
    if (!army || !city || !host || army.acted || G.phase !== 'campaign') return false;
    const gar = garrisonForce(city), force = [army, gar];
    const gen = II.generals.battleCommander(army);
    const pseudo = { id: army.homeRegionId, name: gen ? gen.name + "'s Army" : II.flavour.adj('Cap') + ' Army', owner: II.utils.playerKey(),
      fort: 0, income: 0, road: false };
    LINES.forEach(([k]) => { pseudo[k] = (army[k] || 0) + gar[k]; });
    const figs = buildAttackerFigureList(force);
    pseudo._unitFigureList = figs ? figs.list : null;
    pseudo._assaultArmyCount = force.length;
    const ground = II.terrain.forBattle(city, army.locationId, { walls: false });
    const ids = gar.units.map(u => u.id), map = {};
    if (figs && figs.scaled) ids.forEach(id => { if (figs.figureMap[id]) map[id] = figs.figureMap[id]; });
    const ctx = { type: 'field', cover: ground.cover, terrain: ground.terrain, weatherAt: city, relief: { cityId: String(city.id), garrison: ids, figureMap: map } };
    if (ground.river) { ctx.river = ground.river; ctx.frozen = ground.frozen; }
    army.acted = true;
    army._attackTarget = city.id;            // won, it marches into the city it relieved
    const camp = campOf(city, host);
    if (opts && opts.auto) { II.armies.resolveAttack({ army, combatants: force, pseudo, target: camp, ctx }); return true; }
    window._pendingArmyBattleId = army.id;
    if (figs && figs.scaled) army._combinedFigureMap = figs.figureMap;
    if (II.battleSim) II.battleSim.options.scouted = true;   // they camp at your walls
    startBattle(pseudo, camp, { battleContext: ctx });
    return true;
  }
  /** After a relief's battle (battle.js, armies-autoresolve.js): the garrison's survivors back in the
   *  city; won, the siege lifted — its works burn. */
  function reliefDone(relief, won, survivors) {
    const city = R(relief.cityId);
    if (!city) return;
    garrisonBack(city, relief.garrison, survivors, relief.figureMap);
    if (won) {
      if (G.sieges) delete G.sieges[city.id];
      log('The siege of ' + city.name + ' is lifted — its works burn.', 'go');
    } else log('The relief of ' + city.name + ' is beaten back; the siege goes on.', 'ba');
  }

  /** The AI's relief: a host in or beside a city of its own that an enemy besieges strikes the
   *  besiegers, the garrison with it, when the stronger by RULES().aiReliefRatio — decided at once, as
   *  the AI's battles are. True when it struck. */
  function aiRelieve(fid, host) {
    if (!G.sieges || typeof quickBattle !== 'function') return false;
    const here = [String(host.locationId)].concat(adj(host.locationId).map(String));
    const cid = Object.keys(G.sieges).find(id => {
      const c = R(id), b = G.armies[G.sieges[id].armyId];
      return c && c.owner === fid && b && sideOf(b) !== fid && here.indexOf(String(id)) >= 0;
    });
    if (!cid) return false;
    const city = R(cid), foes = besiegers(cid), gar = garrisonForce(city);
    const pow = typeof _rawForcePower === 'function' ? _rawForcePower : () => 0;
    if (!foes.length || pow(host) + pow(gar) < foes.reduce((s, a) => s + pow(a), 0) * RULES().aiReliefRatio) return false;
    const b0 = foes[0], camp = campOf(city, b0);
    const atk = Object.assign({}, host, { units: (host.units || []).concat(gar.units) });
    const def = Object.assign({}, camp, { units: foes.flatMap(a => a.units || []), _mergedArmyIds: foes.map(a => a.id), _mergedArmyId: b0.id });
    LINES.forEach(([k]) => { atk[k] = (host[k] || 0) + gar[k]; def[k] = foes.reduce((s, a) => s + (a[k] || 0), 0); });
    const r = quickBattle(atk, def, { field: II.weather.field(city, host.locationId, { walls: false }) });
    // the losses: the host's and the garrison's, pro rata to what each fielded; the besiegers' (ai.js)
    const lost = r.attackerLost || {}, hostLost = {};
    LINES.forEach(([k]) => {
      const toll = Math.max(0, lost[k] || 0), g = Math.min(gar[k], Math.round(toll * gar[k] / Math.max(1, atk[k])));
      city[k] = Math.max(0, (city[k] || 0) - g);
      hostLost[k] = Math.min(host[k] || 0, toll - g);
    });
    applyHostLosses(host, hostLost);
    applyMergedDefenderLosses(camp, r, def, r.win);
    if (actions.recordBattle) actions.recordBattle({ ai: true, at: cid, from: host.locationId, att: fid, def: sideOf(b0), win: r.win ? 'att' : 'def' });
    host.acted = true;
    const yours = foes.some(isPlayerSide);
    if (r.win) {
      delete G.sieges[cid];
      if (yours) log(nameOf(fid) + ' relieve ' + city.name + ': your siege is broken.', 'ba');
    } else if (yours) log('Your army before ' + city.name + ' beats off a relief from ' + nameOf(fid) + '.', 'go');
    return true;
  }

  // ── The turn ──────────────────────────────────────────────────────────────
  const say = (army, city, mine, theirs) => {
    if (isPlayerSide(army)) log(mine, 'go', 'war');
    else if (II.utils.isPlayerKey(city.owner) && theirs) log(theirs, 'ba', 'war');
  };
  const nameOf = fid => (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;

  /** The sieges that can't stand lift: the city or the army gone, the army not beside it, or its side may no longer
   *  fight the city's owner (the city now its own, a peace, truce or pact signed). At the turn's end, and the moment
   *  a war ends (diplomacy.js), not a turn later. */
  function liftBarred() {
    if (!G.sieges) return;
    let n = 0;
    for (const [cityId, siege] of Object.entries(G.sieges)) {
      const army = G.armies[siege.armyId], city = R(cityId);
      // (the besieger's side: a player army may carry no faction key)
      const by = army && (army.faction || II.utils.playerKey());
      const left = !city || !army || !adj(army.locationId).includes(cityId);
      if (!left && (typeof canWage === 'function' ? canWage(by, city) : city.owner !== by)) continue;
      delete G.sieges[cityId];
      n++;
      if (!city || city.owner === by) continue;
      const yours = II.utils.isPlayerKey(city.owner) || (army ? isPlayerSide(army) : siege.mine);
      if (left) { if (yours || II.fog.isVisible(cityId)) log('Siege of ' + city.name + ' lifted — army withdrew.', 'wa', yours ? 'war' : 'world'); }
      else if (yours) log('Siege of ' + city.name + ' lifted — the war there is over.', 'ev');
    }
    if (n && typeof markMarkersDirty === 'function') markMarkersDirty();
  }

  /** End of turn (endturn.js): the sieges that can't stand lift; the rest advance. */
  function tick() {
    if (!G.sieges) return;
    liftBarred();
    const SC = window.SIEGE_CONSTANTS || {}, RU = RULES();
    for (const [cityId, siege] of Object.entries(G.sieges)) {
      const city = R(cityId), army = G.armies[siege.armyId];
      if (!city || !army) continue;
      ensure(siege, city);
      siege.turns = (siege.turns || 0) + 1;
      if (II.reactions) II.reactions.siegeTurn(cityId, siege, army);   // yours at its fourth: a long siege (events-reactions.js)
      const theirs = nameOf(army.faction);

      // the works: a turn more on each front's; done, it stands
      RU.fronts.forEach(fr => {
        const f = siege.fronts[fr], w = workOf(fr, f.work);
        if (!w || f.built.indexOf(w.id) >= 0) return;
        f.progress++;
        if (f.progress < w.turns) return;
        f.built.push(w.id);
        say(army, city, city.name + ': the ' + w.name.toLowerCase() + ' is ready.', 'Before ' + city.name + ', ' + theirs + ' have finished a ' + w.name.toLowerCase() + '.');
        if (w.breach) siege.breachProgress = 100;
      });
      // the battery: the catapults standing batter the walls; then one more engine of its kind
      const b = siege.battery;
      if (!siege.breached && b.catapults) siege.breachProgress = Math.min(100, (siege.breachProgress || 0) + b.catapults * RU.batterPerCatapult);
      if (b.building && b.catapults + b.ballistae < RU.batteryMax) {
        if (b.building === 'catapult') b.catapults++; else b.ballistae++;
        if (isPlayerSide(army)) log(city.name + ': a ' + (b.building === 'catapult' ? 'catapult' : 'ballista') + ' stands in the battery.', 'go', 'war');
      }
      // the garrison's barricade: a turn's work; an AI garrison picks its next from the siege's second turn
      const D = siege.defence, bw = WORKS().defence[0];
      if (D.building && ++D.progress >= bw.turns) {
        const where = STREET[D.building];
        if (II.utils.isPlayerKey(city.owner)) log(city.name + ': your garrison has barred the ' + where + '.', 'go');
        else if (isPlayerSide(army)) log(city.name + ': the garrison has barred the ' + where + '.', 'ba');
        D.built.push(D.building); D.building = null; D.progress = 0;
      }
      if (!D.building && !II.utils.isPlayerKey(city.owner) && siege.turns >= RU.aiBarricadeFrom) D.building = aiBarricade(siege);
      // walls down
      const fort = Math.max(0, Number(city.fort || 0));
      if (!siege.breached && (fort <= 0 || siege.breachProgress >= 100)) {
        siege.breached = true;
        say(army, city, 'The walls of ' + city.name + ' are breached! Storm the gap before they rebuild.', theirs + ' have breached the walls of ' + city.name + '! Relieve or reinforce it.');
      }
      effects(siege, city);
      siege.defenderMoralePenalty = Math.min(SC.moralePenaltyCap || 18,
        siege.turns * (SC.moralePenaltyPerTurn || 4) + (siege.breached ? (SC.moralePenaltyBreachBonus || 4) : 0));

      // Food: a turn's eaten (a free port every other turn); out of it, the garrison thins; starved long
      // enough, the gates open. The ballistae pick men off the walls meanwhile.
      if (siege.garrisonAttritionAppliedTurn !== G.turn) {
        siege.garrisonAttritionAppliedTurn = G.turn;
        const eats = !fedBySea(city, army) || siege.turns % 2 === 0;
        if (eats) siege.food--;
        const gTotal = (city.troops || 0) + (city.lightInf || 0) + (city.cavalry || 0) + (city.archers || 0);
        let lose = siege.food < 0 ? Math.max(1, Math.round(gTotal * RU.starveThin)) : 0;
        if (b.ballistae >= 2 && siege.turns % RU.ballistaPickEvery === 0 && gTotal > 1) lose++;
        for (const k of ['lightInf', 'troops', 'archers', 'cavalry']) { const n = Math.min(lose, city[k] || 0); city[k] = (city[k] || 0) - n; lose -= n; }
        if (eats && siege.food === 0) say(army, city, city.name + "'s food is gone.", city.name + ' has no food left.');
        if (siege.food <= -RU.starveTurns || (siege.food < 0 && (city.troops || 0) + (city.lightInf || 0) + (city.cavalry || 0) + (city.archers || 0) <= 0)) {
          surrender(cityId, siege, army, city);
          continue;
        }
      }
      // Attacker attrition risk — small; worse in winter/desert or for a small army.
      if (siege.attackerAttritionAppliedTurn !== G.turn) {
        let chance = SC.attackerAttritionBase || 0.12;
        if (season() === 'Winter') chance += 0.10;
        if (II.terrain.isArid(city)) chance += 0.08;
        const armyTotal = (army.troops || 0) + (army.lightInf || 0) + (army.cavalry || 0) + (army.archers || 0);
        if (armyTotal < 8) chance += 0.10;
        if (Math.random() < chance && typeof removeUnitsByCount === 'function') {
          const hasLight = army.comp && army.comp.light && (army.comp.light.t1 + army.comp.light.t2 + army.comp.light.t3) > 0;
          removeUnitsByCount(army, hasLight ? 'light' : 'heavy', 1, { tierPriority: 'low' });
          const gen = typeof armyGeneral === 'function' ? armyGeneral(army) : null;
          if (isPlayerSide(army)) log('Siege of ' + city.name + ': ' + (gen ? gen.name + "'s" : 'your') + ' besiegers lose men to disease and sorties.', 'wa');
        }
        siege.attackerAttritionAppliedTurn = G.turn;
      }
    }
  }

  window.II = window.II || {};
  II.siege = Object.assign(II.siege || {}, { lay, ensure, workOf, options, change, effects, turnsLeft, readyIn, ready, onRock, foodOf, fedBySea, tick, liftBarred,
    besiegers, relieve, reliefDone, aiRelieve, stormOf, aiStorm, defend, STREET, garrisonForce, garrisonBack });
})();

;
// js/siege-ui.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-ui.js — a siege in the army's dock (docs/features/Implemented/siege-v2.md §10; mock-up
// siege-v2/mockups/siege-card.html; fitted to campaign docks v2: one height, choices on the line): the
// Siege view of a besieging army (its Siege order). A tile each for the gate, the two stretches of wall and
// the battery — what stands, what is building (its turns as pips), each tile its place and its work as the
// storm will show them (siege-ui-art.js); a tile is a button: picked, its works stand on the line over the
// cards (pickHtml: each with the turn it would stand, what a change throws away). Beside them the city: its
// men, its walls, its food, when the storm would be ready and its odds then; and the orders: Storm (the
// battle), Auto-resolve, Pull out.
// A city of yours besieged has its own Siege tab in the city dock (held*): their works on each front, red;
// your food, men and walls; Relieve — the nearest of your armies that can reach the city, its turns and odds,
// the others counted; and on the tab's line your barricades (heldLine).
// army-bar.js asks for the tab (tabOf, html, paint) and hands it the tray's clicks (click); city-dock.js
// the same for a city (heldTab, heldLabel, heldHtml, paint, heldClick).
// Load order: after siege.js and army-bar.js. Public surface: II.siege.ui.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ico = name => '<span class="roman-ico roman-ico--' + name + '" aria-hidden="true"></span>';
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
  const LABEL = { gate: 'Gate', left: 'Left wall', right: 'Right wall', battery: 'Battery' };
  const turnWord = n => n + ' turn' + (n === 1 ? '' : 's');

  const cityOf = army => (typeof armyActiveSiegeCityId === 'function' ? armyActiveSiegeCityId(army.id) : null);

  const picOf = (cid, key) => '<span class="sg-tile__pic"><canvas width="118" height="64" data-sg-pic="' + key + '" data-sg-city="' + esc(cid) + '"></canvas></span>';
  function pips(done, of) {
    let h = '';
    for (let i = 0; i < Math.max(1, of); i++) h += '<u' + (i < done ? '' : ' class="off"') + '></u>';
    return '<span class="sg-pips">' + h + '</span>';
  }

  // A tile, yours a button (its works on the line when picked); foe: the enemy's works on a city of yours —
  // red, nothing to change.
  const tileOpen = (front, foe) => foe ? '<div class="sg-tile sg-tile--foe'
    : '<button type="button" data-siege-pick="' + front + '" aria-pressed="' + (_pickedFront() === front) + '" class="sg-tile';
  function frontTile(rec, cid, front, foe) {
    const f = rec.fronts[front], w = II.siege.workOf(front, f.work), stands = f.built.indexOf(w.id) >= 0;
    const left = II.siege.turnsLeft(rec, front);
    return tileOpen(front, foe) + (stands ? ' sg-tile--ready' : '') + '">'
      + '<span class="sg-tile__k">' + LABEL[front] + '</span>' + picOf(cid, front)
      + '<b>' + esc(w.name) + '</b>' + pips(stands ? Math.max(1, w.turns) : f.progress, w.turns)
      + '<span class="sg-tile__state' + (stands ? ' is-ready' : '') + '">' + (stands ? 'ready' : turnWord(left)) + '</span>'
      + (foe ? '</div>' : '</button>');
  }
  function batteryTile(rec, cid, foe) {
    const b = rec.battery, n = b.catapults + b.ballistae, max = SIEGE_RULES.batteryMax;
    const what = [b.catapults ? 'Catapults ×' + b.catapults : '', b.ballistae ? 'Ballistae ×' + b.ballistae : ''].filter(Boolean);
    const kind = b.building && SIEGE_WORKS.battery.find(w => w.id === b.building);
    const state = kind ? (n >= max ? 'full' : '+1 ' + kind.one + ' a turn') : (n ? (b.catapults ? 'battering' : 'standing') : 'empty');
    return tileOpen('battery', foe) + '">'
      + '<span class="sg-tile__k">' + LABEL.battery + '</span>' + picOf(cid, 'battery')
      + '<b>' + (what.length ? what.join(' · ') : '—') + '</b>' + pips(n, max)
      + '<span class="sg-tile__state">' + state + '</span>'
      + (foe ? '</div>' : '</button>');
  }
  // The picked tile (a front, or the battery) of the army whose view shows: its works on the line.
  let _pick = null;
  const _pickedFront = army => {
    if (!_pick) return null;
    const a = army || (G.selectedArmy && G.armies ? G.armies[G.selectedArmy] : null);
    return a && _pick.army === a.id && String(cityOf(a)) === _pick.city ? _pick.front : null;
  };
  function closePick() { const was = !!_pick; _pick = null; return was; }
  const FRONT_TIP = {
    gate: 'What goes at the gate: its work stands when its turns are done, and the storm goes in there by it. Changing it loses what was building; what stands stays.',
    left: 'What goes up against this stretch of wall. Changing it loses what was building; what stands stays.',
    right: 'What goes up against this stretch of wall. Changing it loses what was building; what stands stays.',
    battery: 'The engines that batter the walls before the storm, one more a turn while it builds, up to its most.',
  };
  /** The line over the cards while a tile is picked: its works, each a button with when it would stand
   *  (or what a change throws away). '' when none is picked. */
  function pickHtml(army) {
    const front = _pickedFront(army), cid = army && cityOf(army);
    if (!front || !cid) return '';
    const rows = II.siege.options(cid, front).map(o => {
      let sub;
      if (front === 'battery') sub = o.w.id ? (o.on ? 'building' : '+1 a turn') : (o.on ? 'holding' : 'build no more');
      else if (o.off) sub = 'the city stands on rock';
      else sub = (o.stands ? 'standing' : o.on ? turnWord(o.left) : o.left ? 'turn ' + ((G.turn || 1) + o.left) : 'now')
        + (o.loses ? ' · <em>' + esc(o.loses.name.toLowerCase()) + ' lost</em>' : '');
      return '<button type="button" class="cab-btn sg-opt' + (o.on ? ' is-on' : '') + '" data-siege-set="' + front + ':' + (o.w.id || '') + '" aria-pressed="' + o.on + '"' + (o.off ? ' disabled' : '') + '>'
        + ico(o.w.glyph) + esc(o.w.name) + '<small>' + sub + '</small></button>';
    });
    return '<span class="cd-rail__well cd-rail__well--choose sg-rail">' + ico('turris').replace('roman-ico ', 'roman-ico cd-rail__g ')
      + '<span class="cd-rail__name">' + LABEL[front] + (II.help ? II.help.mark(FRONT_TIP[front], LABEL[front]) : '') + '</span>' + rows.join('') + '</span>';
  }

  // The odds of a storm as the works stand — and, for the forecast, as they will stand when every
  // front's work is up (the record's reduction set to the plan for a moment, the order's odds read).
  function oddsBand(army, cid) {
    const o = II.armyOrders && II.armyOrders.targetsOf(army).attack.get(String(cid));
    return o && o.odds && (o.known || o.partial) ? II.armyOrders.bandOf(o) : null;
  }
  // The armies standing with it that the band counts: they storm with it (army-orders.js, the order's With).
  function withIt(army, cid) {
    const o = II.armyOrders && II.armyOrders.targetsOf(army).attack.get(String(cid));
    return o ? o.allies.filter(a => a.on).map(a => a.id) : [];
  }
  function forecast(army, cid, rec) {
    const city = R(cid), saved = { r: rec.fortReduction, b: rec.breached, p: rec.breachProgress }, keep = {};
    SIEGE_RULES.fronts.forEach(f => { keep[f] = rec.fronts[f].built.slice(); const w = II.siege.workOf(f, rec.fronts[f].work); if (w && rec.fronts[f].built.indexOf(w.id) < 0) rec.fronts[f].built.push(w.id); });
    if (SIEGE_RULES.fronts.some(f => (II.siege.workOf(f, rec.fronts[f].work) || {}).breach)) rec.breached = true;
    II.siege.effects(rec, city);
    const band = oddsBand(army, cid);
    SIEGE_RULES.fronts.forEach(f => { rec.fronts[f].built = keep[f]; });
    rec.fortReduction = saved.r; rec.breached = saved.b; rec.breachProgress = saved.p;
    return band;
  }
  // (the garrison not counted — no agent there: no band, as the order's '?' says)
  const oddsHtml = band => (band ? '<span class="sg-odds sg-odds--' + band.tone + '">' + esc(band.text) + '</span>' : '');

  const menOf = c => ((c.troops || 0) + (c.lightInf || 0) + (c.cavalry || 0) + (c.archers || 0)) * (typeof UNIT_FIGURE_SCALE !== 'undefined' ? UNIT_FIGURE_SCALE : 10);
  function wallsMeter(sc) {
    const bp = Math.round(sc.breachProgress || 0);
    const word = sc.breached ? 'breached' : bp >= 60 ? 'crumbling' : bp >= 25 ? 'battered' : 'intact';
    return '<div class="sg-meter">' + ico('fort') + '<span class="sg-bar" data-v="' + (100 - bp) + '"><i></i></span><span>Walls <b>' + (ROMAN[sc.baseFort] || sc.baseFort) + '</b> · ' + word + '</span></div>';
  }
  function foodMeter(rec, city, army) {
    const food = rec.food, sea = II.siege.fedBySea(city, army);
    const word = food > 0 ? '<b>' + food + '</b> ' + (food === 1 ? 'turn' : 'turns') + ' of food' : food === 0 ? '<b>no food</b>' : '<b>starving</b>';
    return '<div class="sg-meter' + (food < 0 ? ' is-out' : '') + '">' + ico('modius') + '<span class="sg-bar sg-bar--food" data-v="'
      + Math.max(0, Math.round(100 * food / Math.max(1, rec.foodStart || food))) + '"><i></i></span><span>' + word + (sea ? ' · fed by sea' : '') + '</span></div>';
  }

  /** The Siege tab's place among the army's tabs: there while it besieges. */
  const tabOf = army => !!cityOf(army);
  /** The tab's label: its word and the siege's turn. */
  function tabLabel(army) {
    const rec = G.sieges && G.sieges[cityOf(army)];
    return { glyph: 'turris', word: 'Siege', n: rec ? 'turn ' + ((rec.turns || 0) + 1) : null };
  }

  /** The tab's content for a besieging army. */
  function html(army) {
    const cid = cityOf(army), city = R(cid), rec = II.siege.ensure(G.sieges && G.sieges[cid], city);
    if (!rec || !city) return '';
    const sc = getSiegeContext(cid, army.id);
    const fd = typeof FACTION_DATA !== 'undefined' && FACTION_DATA[city.owner];
    const left = II.siege.readyIn(rec), now = oddsBand(army, cid);
    const acted = !!army.acted, wait = acted ? ' disabled title="The army has acted this turn — next turn"' : '';
    return '<div class="sg">'
      + '<div class="sg__tiles">' + SIEGE_RULES.fronts.map(f => frontTile(rec, cid, f)).join('') + batteryTile(rec, cid) + '</div>'
      + '<div class="sg-city">'
      +   '<div class="sg-city__top"><b>' + esc(city.name) + '</b><span>' + esc((fd && fd.name) || city.owner) + ' · ' + menOf(city) + ' men</span></div>'
      +   wallsMeter(sc) + foodMeter(rec, city, army)
      +   (rec.defence.built.length ? '<div class="sg-meter sg-barred">' + ico('plaustrum') + '<span>Barricades</span><b>' + rec.defence.built.map(f => II.siege.STREET[f]).join(' · ') + '</b></div>' : '')
      +   '<div class="sg-ready">' + (left ? 'Ready to storm <b>turn ' + ((G.turn || 1) + left) + '</b>' + oddsHtml(forecast(army, cid, rec)) : '<b>Ready to storm</b>') + '</div>'
      +   '<div class="sg-orders">' + oddsHtml(now)
      +     '<button type="button" class="map-order__btn map-order__btn--red" data-siege-storm' + wait + '>' + ico('gladii') + 'Storm</button>'
      +     '<button type="button" class="map-order__btn" data-siege-auto' + wait + '>Auto-resolve</button>'
      +     '<button type="button" class="map-order__btn sg-orders__out" data-siege-pullout>Pull out</button></div>'
      + '</div></div>';
  }
  /** The tab's bars and its pictures: the town where it stands (the dialogs' painter, data-patch), each tile's place. */
  function paint(tray) {
    tray.querySelectorAll('.sg-bar[data-v]').forEach(e => e.style.setProperty('--v', e.getAttribute('data-v') + '%'));
    II.dialog.paintArt(tray);
    II.siege.art.paint(tray);
  }
  /** A click in the tab (army-bar.js hands over the tray's); true when it was the tab's. */
  function click(ev, army) {
    const t = ev.target.closest && ev.target.closest('[data-siege-pick],[data-siege-set],[data-siege-storm],[data-siege-auto],[data-siege-pullout]');
    if (!t || t.disabled) return !!t;
    ev.stopPropagation();
    const cid = cityOf(army);
    if (!cid) return true;
    const again = () => II.ui.armyBar.tab('siege');
    if (t.hasAttribute('data-siege-pick')) {
      const front = t.getAttribute('data-siege-pick');
      _pick = _pickedFront(army) === front ? null : { army: army.id, city: String(cid), front };
      again();
    } else if (t.hasAttribute('data-siege-set')) {
      const [front, id] = t.getAttribute('data-siege-set').split(':');
      II.siege.change(cid, front, id || null);
      closePick();
      again();
      if (typeof refresh === 'function') refresh();
    } else if (t.hasAttribute('data-siege-storm')) { closePick(); armyAttack(army.id, cid, withIt(army, cid)); }
    else if (t.hasAttribute('data-siege-auto')) { closePick(); armyAttack(army.id, cid, withIt(army, cid), { auto: true }); }
    else if (t.hasAttribute('data-siege-pullout')) { closePick(); armyPullOutSiege(army.id, cid); }
    return true;
  }
  // ── a city of yours besieged ──────────────────────────────────────────────
  const RELIEF_REACH = 3;    // turns of march the Relieve list looks out to
  const besiegerOf = r => { const rec = G.sieges && G.sieges[r.id]; return rec && G.armies && G.armies[rec.armyId]; };
  /** The Siege tab's place among a city's tabs: a city of yours an enemy besieges. */
  const heldTab = r => !!r && II.utils.isPlayerKey(r.owner) && !!besiegerOf(r) && !II.utils.isPlayerKey(besiegerOf(r).faction);
  function heldLabel(r) {
    const rec = G.sieges[r.id];
    return { glyph: 'turris', word: 'Siege', n: 'turn ' + ((rec.turns || 0) + 1) };
  }

  /** Your land armies that could relieve the city, nearest first: the turns their march takes to the
   *  city or a region of yours beside it (0: they strike now), up to RELIEF_REACH. */
  function relievers(r) {
    const sea = typeof isSeaZone === 'function' ? isSeaZone : () => false;
    const walk = id => { const n = R(id); return !!n && !sea(id) && (regionOwnedByPlayer(n) || (typeof diploCanTransit === 'function' && diploCanTransit(n.owner, n))); };
    const dist = new Map();
    let ring = [String(r.id)].concat(adj(r.id).filter(walk).map(String));
    ring.forEach(id => dist.set(id, 0));
    for (let d = 1; d <= RELIEF_REACH && ring.length; d++) {
      const next = [];
      ring.forEach(id => adj(id).forEach(n => { n = String(n); if (!dist.has(n) && walk(n)) { dist.set(n, d); next.push(n); } }));
      ring = next;
    }
    const men = a => (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0);
    return Object.values(G.armies || {}).filter(a => a && II.utils.isPlayerKey(a.faction || II.utils.playerKey()) && !(typeof isNavalArmy === 'function' && isNavalArmy(a))
      && men(a) > 0 && dist.has(String(a.locationId)) && !(typeof armyActiveSiegeCityId === 'function' && armyActiveSiegeCityId(a.id)))
      .map(a => ({ army: a, turns: dist.get(String(a.locationId)), free: !a.acted && !II.generals.armyHeals(a) }))
      .sort((x, y) => (x.turns - y.turns) || (+y.free - +x.free) || (men(y.army) - men(x.army)));
  }
  /** A relief's odds: the army and the garrison against the besiegers, in the field (they camp at your
   *  walls: you know them). */
  function reliefOdds(army, r) {
    const o = II.armyOrders.odds && II.armyOrders.odds([army, r], { id: null, fort: 0 }, II.siege.besiegers(r.id));
    return o ? { text: o.lo + '–' + o.hi + ' %', tone: o.tone } : null;
  }

  /** The tab's content for a city of yours besieged. */
  function heldHtml(r) {
    const rec = II.siege.ensure(G.sieges[r.id], r), host = besiegerOf(r);
    if (!rec || !host) return '';
    const sc = getSiegeContext(r.id, host.id);
    const start = Math.max(1, rec.garrisonStart || 1), now = menOf(r) / (typeof UNIT_FIGURE_SCALE !== 'undefined' ? UNIT_FIGURE_SCALE : 10);
    // (the best of them in the dock's one height: the nearest, free to act; the others counted)
    const all = relievers(r), list = all.slice(0, 1);
    const gen = a => { const g = typeof armyGeneral === 'function' ? armyGeneral(a) : null; return g ? g.name : II.flavour.t('army'); };
    const rows = list.map(x => {
      const ready = x.turns === 0 && x.free, band = reliefOdds(x.army, r);
      const when = x.turns ? turnWord(x.turns) : x.free ? 'now' : 'next turn';
      return '<div class="sg-relieve' + (ready ? '' : ' is-far') + '">' + ico('aquila') + '<b>' + esc(gen(x.army)) + '</b><span>' + when + '</span>' + oddsHtml(band)
        + '<button type="button" class="map-order__btn' + (ready ? ' map-order__btn--red' : '') + '" data-siege-relieve="' + esc(x.army.id) + '"' + (ready ? '' : ' disabled') + '>Relieve</button>'
        + (ready ? '<button type="button" class="map-order__btn" data-siege-relieve-auto="' + esc(x.army.id) + '">Auto-resolve</button>' : '') + '</div>';
    });
    const help = 'Your army marches at the besiegers: a battle in the field before the walls, the garrison joining from the gate. Win, and the siege is lifted and its works burn.';
    return '<div class="sg sg--held">'
      + '<div class="sg__tiles">' + SIEGE_RULES.fronts.map(f => frontTile(rec, r.id, f, true)).join('') + batteryTile(rec, r.id, true) + '</div>'
      + '<div class="sg-city">'
      +   foodMeter(rec, r, host)
      +   '<div class="sg-meter">' + ico('miles') + '<span class="sg-bar" data-v="' + Math.min(100, Math.round(100 * now / start)) + '"><i></i></span><span><b>' + menOf(r) + '</b> men</span></div>'
      +   wallsMeter(sc)
      +   '<div class="sg-relief"><span class="sg-relief__k">Relieve' + (II.help ? II.help.mark(help, 'Relieve') : '') + (all.length > 1 ? '<i class="sg-relief__more">+' + (all.length - 1) + ' more</i>' : '') + '</span>'
      +     (rows.length ? rows.join('') : '<span class="sg-relief__none">no army of yours within ' + turnWord(RELIEF_REACH) + '</span>') + '</div>'
      + '</div></div>';
  }
  // Your barricades on the tab's line (city-dock.js asks heldLine): a chip a street (the one behind each way
  // in) — barred, building, or yours to bar, one at a time.
  const STREET_K = { gate: 'Main', left: 'Left', right: 'Right' };
  function heldLine(r) {
    const rec = G.sieges && G.sieges[r.id];
    if (!rec || !heldTab(r)) return '';
    const D = II.siege.ensure(rec, r).defence, help = 'Your garrison bars the street behind a way in: a turn\'s work, one at a time. In the storm that street\'s post fights from behind it; the enemy must hack it down or go round.';
    return '<span class="cd-rail__well sg-rail sg-bars">' + ico('plaustrum').replace('roman-ico ', 'roman-ico cd-rail__g ')
      + '<span class="cd-rail__name">Barricades' + (II.help ? II.help.mark(help, 'Barricades') : '') + '</span>'
      + SIEGE_RULES.fronts.map(f => {
        const built = D.built.indexOf(f) >= 0, on = D.building === f;
        return '<button type="button" class="sg-barr' + (built ? ' is-built' : on ? ' is-on' : '') + '" data-siege-bar="' + f + '"' + (built || D.building ? ' disabled' : '') + '>'
          + ico('plaustrum') + '<b>' + STREET_K[f] + '</b><span class="sg-barr__s">' + (built ? 'barred' : on ? '1 turn' : '') + '</span></button>';
      }).join('') + '</span>';
  }
  /** A click in a besieged city's Siege tab (city-dock.js hands over the tray's); true when it was the tab's. */
  function heldClick(ev, r) {
    const t = ev.target.closest && ev.target.closest('[data-siege-relieve],[data-siege-relieve-auto],[data-siege-bar]');
    if (!t || t.disabled) return !!t;
    ev.stopPropagation();
    if (t.hasAttribute('data-siege-bar')) { if (II.siege.defend(r.id, t.getAttribute('data-siege-bar')) && II.cityDock && II.cityDock.refresh) II.cityDock.refresh(); return true; }
    const auto = t.hasAttribute('data-siege-relieve-auto');
    II.siege.relieve(t.getAttribute(auto ? 'data-siege-relieve-auto' : 'data-siege-relieve'), r.id, { auto });
    return true;
  }

  window.II = window.II || {};
  II.siege = Object.assign(II.siege || {}, { ui: { tabOf, tabLabel, html, paint, click, pickHtml, closePick, heldTab, heldLabel, heldHtml, heldLine, heldClick, relievers } });
})();

;
// js/siege-ui-art.js
// ─────────────────────────────────────────────────────────────────────────────
// siege-ui-art.js — the Siege tab's pictures (docs/features/Implemented/siege-ui-v2.md §8): each tile shows its place as the storm
// will show it — this town's own wall, with what stands against it — and the battery its engines on their ground.
// A work still building is drawn faint, firmer as it goes; a ramp rises turn by turn. The town is the storm's own (its
// seed, its people, its land, the walls as battered), baked once a little after the tab opens and cropped to a small
// canvas a place, then thrown away; a tile is drawn again from those crops whenever the tab is.
// Load order: after siege-ui.js. Public surface: II.siege.art.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const BAKE_W = 1400, BAKE_H = 700;   // the town baked this wide: the fronts and the battery's ground in it
  const PIC_W = 118, PIC_H = 64, K = 0.5;   // a tile's window, at half the world's scale (one art pixel a pixel)
  const FOOT = 110;                    // px of the world over the wall's foot in a window (the rest below it)
  const NEAR = 16;                     // m of the town baked: what stands behind the wall in a window, no deeper
  const GROUND_X = 40, GROUND_D = -46; // the battery's ground: off the tracks to the ways, at its engines' depth
  const _bakes = new Map();            // a city's crops, while it is the one looked at (a few at most)
  let _waiting = null;

  const crop = () => { const c = document.createElement('canvas'); c.width = PIC_W; c.height = PIC_H; return c; };
  // What the bake depends on: what stands, the walls' state (a building work is drawn over it, not baked). Always the
  // one season: it turns every turn, and each would be a bake for a few rows of grass.
  function keyOf(city, st) {
    const w = st.works;
    return [city.id, city.owner, st.lvl, w.left, w.right, st.breached ? 'b' : Math.round((st.breach || 0) / 10)].join('|');
  }
  function bake(city, st) {
    const SS = II.siegeScene;
    const cam = SS.build({ width: BAKE_W, height: BAKE_H, town: SS.townOf(city.owner, city), flag: city.owner, lvl: Math.max(1, st.lvl || Number(city.fort) || 1), seed: II.battleFort.hashSeed(String(city.id)), near: NEAR,
      land: SS.landOf(city), atmo: { season: 'Summer', weather: 'clear', light: 'day' }, works: st.works, breach: st.breach || 0, breached: !!st.breached, stage: 'before', movable: true }, 'climb');
    const S = cam.S, x = m => cam.proj(m, 0).X, y0 = cam.wallY - FOOT, spot = { gate: 0, left: S.fronts.left, right: S.fronts.right };
    const out = { S, wallY: cam.wallY, x, pics: {}, at: {}, sprites: {} };
    const win = (key, X0, Y0) => {
      const c = crop(), g = c.getContext('2d');
      g.setTransform(K, 0, 0, K, -X0 * K, 0);
      SS.draw(g, cam, Y0);
      out.pics[key] = c; out.at[key] = { x0: X0, y0: Math.round(Y0) };
    };
    Object.keys(spot).forEach(k => win(k, x(spot[k]) - PIC_W, y0));
    const g = cam.proj(GROUND_X, GROUND_D);
    win('battery', g.X - PIC_W, g.Y - 2 * PIC_H + 22);
    out.groundFoot = g.Y;
    return out;
  }
  // The sprites, once a bake (a tower and its ladders are as tall as this town's walls).
  function sprite(B, k, make) { return B.sprites[k] || (B.sprites[k] = make()); }
  // An engine: its foot at (X, Y) in the world's px, centred.
  function stand(g, sp, X, Y) { g.drawImage(sp.cv, Math.round(X - sp.cv.width / 2), Math.round(Y + sp.oy)); }
  // A front's work against its stretch, where the storm's fight puts it at the wall. (a ramp that stands is in the bake)
  function drawWork(g, B, front, f, w) {
    const A = II.siegeArt, S = B.S, built = f.built.indexOf(w.id) >= 0, xm = front === 'gate' ? 0 : S.fronts[front], X = B.x(xm), Y = B.wallY, PD = II.siegeScene.PD;
    const share = built ? 1 : Math.max(0, Math.min(1, (f.progress || 0) / Math.max(1, w.turns)));
    g.globalAlpha = built ? 1 : 0.32 + 0.38 * share;
    if (w.id === 'ram') stand(g, sprite(B, 'ram', () => A.ram(false)), X, Y + 2.2 * PD);
    else if (w.id === 'fire') stand(g, sprite(B, 'fire', () => A.gateFire(S, false)), X, Y + 0.6 * PD);
    else if (w.id === 'tower') stand(g, sprite(B, 'tower', () => A.towerWork(S, false)), X, Y + 2.4 * PD);
    else if (w.id === 'mine') stand(g, sprite(B, 'mine', () => A.mine()), X, Y + 1.5 * PD);
    else if (w.id === 'ladders') { const sp = sprite(B, 'ladder', () => A.ladder(S, false)); [-3.5, 3.5].forEach(m => stand(g, sp, B.x(xm + m), Y + 1.5 * PD)); }
    else if (w.id === 'ramp' && !built) {   // (rising with its turns; none of it faint: earth is earth)
      g.globalAlpha = 1;
      const sp = A.earthRamp(S, 8, Math.max(0.12, share));
      g.drawImage(sp.cv, Math.round(B.x(xm - 4) + sp.ox), Math.round(Y + 10 * PD + sp.oy));
    }
    g.globalAlpha = 1;
  }
  // The battery on its ground: a back row and a front, no more than two to a row; the engine it builds next, faint.
  function drawBattery(g, B, rec) {
    const A = II.siegeArt, b = rec.battery, list = [];
    for (let i = 0; i < b.catapults; i++) list.push(['onager', 1]);
    for (let i = 0; i < b.ballistae; i++) list.push(['ballista', 1]);
    if (b.building && list.length < SIEGE_RULES.batteryMax) list.push([b.building === 'catapult' ? 'onager' : 'ballista', 0.42]);
    const at = B.at.battery, cx = at.x0 + PIC_W, foot = at.y0 + 2 * PIC_H - 14, n = list.length;
    list.forEach(([kind, alpha], i) => {
      const sp = sprite(B, kind, () => (kind === 'onager' ? A.onagerFrames().loaded : A.ballistaFrames().loaded));
      const back = n > 2 && i < n - 2, row = back ? n - 2 : Math.min(n, 2), slot = back ? i : i - Math.max(0, n - 2);
      g.globalAlpha = alpha;
      stand(g, sp, cx + (slot - (row - 1) / 2) * 96, foot - (back ? 40 : 0));
    });
    g.globalAlpha = 1;
  }
  // (fresh: just baked, the tile blank till now, so it fades in; drawn from the crops it is simply there)
  function paintOne(cv, B, rec, fresh) {
    const key = cv.getAttribute('data-sg-pic'), g = cv.getContext('2d'), at = B.at[key];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(B.pics[key], 0, 0);
    g.imageSmoothingEnabled = false;
    g.setTransform(K, 0, 0, K, -at.x0 * K, -at.y0 * K);
    if (key === 'battery') drawBattery(g, B, rec);
    else { const f = rec.fronts[key], w = II.siege.workOf(key, f.work); if (w) drawWork(g, B, key, f, w); }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (fresh) cv.classList.add('is-fresh');
  }
  function paintCity(cid, list) {
    const rec = G.sieges && G.sieges[cid], city = R(cid);
    if (!rec || !city) return;
    const st = II.siege.stormOf(rec, cid), key = keyOf(city, st), B = _bakes.get(cid);
    if (B && B.key === key) { list.forEach(cv => paintOne(cv, B, rec)); return; }
    // not baked for the walls as they stand: a moment after the tab has opened, so it opens at once
    if (_waiting === key) return;
    _waiting = key;
    requestAnimationFrame(() => setTimeout(() => {
      _waiting = null;
      const r2 = G.sieges && G.sieges[cid];
      if (!r2) return;
      const s2 = II.siege.stormOf(r2, cid), k2 = keyOf(city, s2), N = bake(city, s2);
      N.key = k2;
      _bakes.delete(cid);
      _bakes.set(cid, N);
      if (_bakes.size > 3) _bakes.delete(_bakes.keys().next().value);
      document.querySelectorAll('canvas[data-sg-pic][data-sg-city="' + CSS.escape(String(cid)) + '"]').forEach(cv => paintOne(cv, N, r2, true));
    }, 30));
  }
  /** The tab's pictures, each tile's canvas (data-sg-pic: its place; data-sg-city: its city). */
  function paint(tray) {
    const by = new Map();
    tray.querySelectorAll('canvas[data-sg-pic]').forEach(cv => { const c = cv.getAttribute('data-sg-city'); if (!by.has(c)) by.set(c, []); by.get(c).push(cv); });
    by.forEach((list, c) => paintCity(c, list));
  }

  window.II = window.II || {};
  II.siege = Object.assign(II.siege || {}, { art: { paint } });
})();

;
