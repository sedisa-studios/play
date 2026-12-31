// settlement.js — a city taken from someone else: the four ways to take it (the player's dialog, the AI's
// pick), then holding it — its resistance, falling with the men in it, and the chance that a city of yours
// held too thinly rises. docs/features/Implemented/occupation-rework.md (the rules; post-conquest-settlement.md before).
// Resistance v2 (docs/features/resistance-v2.md §9), the player's cities only: region.resistance is the ANGER of the
// taking; on top, a LASTING part, how foreign the city's people is to yours, which only assimilation wears away. What
// your men don't hold of the two (the pressure) costs a share of its income, locks it, may make it rise and stirs the
// realm's unrest; the garrison beyond its town guards pays upkeep while it is still foreign. The AI's as before.

const SETTLEMENT_ORDER = ['sack', 'occupy', 'integrate', 'restore', 'grant'];   // (grant: only with a subject's army in the fight)

function _settlementPolicies() {
  return (typeof SETTLEMENT_POLICIES !== 'undefined' && SETTLEMENT_POLICIES)
    || (typeof window !== 'undefined' ? window.SETTLEMENT_POLICIES : null)
    || {};
}

function _occupationRules() {
  return (typeof OCCUPATION !== 'undefined' && OCCUPATION) || {};
}

function _defaultGarrison() {
  const cc = (typeof CONQUEST_CONSTANTS !== 'undefined' && CONQUEST_CONSTANTS) || {};
  return cc.tokenOccupation || { troops: 1, cavalry: 0, archers: 0 };
}

/** True when the player should choose how to take a city after capture. */
function settlementNeedsChoice(prevOwner, newOwner) {
  if (newOwner !== II.utils.playerKey()) return false;
  if (!prevOwner || prevOwner === II.utils.playerKey() || prevOwner === 'neutral') return false;
  return true;
}

/** Retaking a recently-held or well-integrated city — no choice. */
function settlementIsReconquest(region) {
  if (!region) return false;
  const turn = (G && G.turn) || 1;
  if (region._lastRomeOwnerTurn && (turn - region._lastRomeOwnerTurn) <= 40) return true;
  if ((region.romanization || 0) >= 50) return true;
  return false;
}

function settlementPolicyLabel(policyId) {
  const pol = _settlementPolicies()[policyId];
  return (pol && pol.label) || 'Occupy';
}

// ── Holding it ──────────────────────────────────────────────────────────────────

/** The units of its owner in a city: its garrison, and (unless garrisonOnly) the land armies there. */
function occupationUnits(region, garrisonOnly) {
  if (!region) return 0;
  let n = (region.troops || 0) + (region.lightInf || 0) + (region.cavalry || 0) + (region.archers || 0)
    + (II.armies.garrisonSpecials ? II.armies.garrisonSpecials(region).reduce((s, g) => s + g.n, 0) : 0);   // its specials
  if (garrisonOnly) return n;
  const pk = II.utils.playerKey();
  Object.values(G.armies || {}).forEach(a => {
    if (!a || a.locationId !== region.id || (a.faction || pk) !== region.owner) return;
    if (typeof isNavalArmy === 'function' && isNavalArmy(a)) return;
    n += Array.isArray(a.units) && a.units.length ? a.units.length
      : (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0);
  });
  return n;
}

/** Resistance lost a turn with `units` holding the city. */
function occupationFall(units) {
  const O = _occupationRules();
  return Math.min(O.fallMax || 30, (O.fallBase || 0) + (O.fallPerUnit || 0) * units);
}

function occupationSettleTurns(resistance, units) {
  return resistance > 0 ? Math.ceil(resistance / Math.max(1, occupationFall(units))) : 0;
}

/** A turn's chance that a city of yours rises, at `resistance` with `units` holding it down. */
function occupationRiseChance(resistance, units) {
  const O = _occupationRules();
  const over = Math.max(0, (resistance || 0) - (O.holdPerUnit || 0) * units) / (O.riseDiv || 200);
  return over ? Math.min(O.riseMax || 0.25, over * (1 + ((G && G.unrest) || 0) / 100)) : 0;
}

// ── Resistance v2: your cities (docs/features/resistance-v2.md §9) ───────────────────────────────────────────

/** Whose a city was as the campaign opened (province.js): its people, for how foreign it is to you. */
const _firstOwner = id => startNativeOf(id);

/** How foreign a city's people is to yours, before assimilation (§9.1): the same culture, a kindred one, any other, a
 *  hard province on top; and what events have moved for good (region.lastingAdj). The towns you start with: 0. */
function resistanceBase(region) {
  if (!region || region.isSea) return 0;
  const L = _occupationRules().lasting || {}, pk = II.utils.playerKey(), first = _firstOwner(region.id);
  const moved = region.lastingAdj || 0;
  if (!first || II.utils.isPlayerKey(first)) return Math.max(0, moved);
  const mine = (FACTION_DATA[pk] || {}).culture, theirs = (FACTION_DATA[TOWN_PEOPLES[region.id] || first] || {}).culture;
  const kin = (L.kinPairs || []).some(p => (p[0] === mine && p[1] === theirs) || (p[1] === mine && p[0] === theirs));
  let b = theirs && theirs === mine ? (L.same || 0) : kin ? (L.kin || 0) : (L.foreign || 0);
  if ((L.hardProvinces || []).indexOf(region.province) >= 0 && (FACTION_DATA[pk] || {}).homeProvince !== region.province) b += L.hard || 0;
  return Math.max(0, b + moved);
}

/** The lasting part now, worn away by assimilation and gone at its end (§9.2); `assim` to ask what it would be. */
function resistanceLasting(region, assim) {
  const L = _occupationRules().lasting || {}, a = assim != null ? assim : (region && region.romanization) || 0;
  return Math.round(resistanceBase(region) * Math.max(0, 1 - a / (L.endAt || 90)));
}

/** A city's own town guards: its garrison within what its tier grows (TIER_GARRISON_CAP), class by class. */
function garrisonGuards(region) {
  const c = typeof tierGarrisonCap === 'function' ? tierGarrisonCap(region) : {};
  return Math.min(region.troops || 0, c.inf || 0) + Math.min(region.cavalry || 0, c.cav || 0) + Math.min(region.archers || 0, c.arc || 0);
}

/** The pressure on a city resisting `resistance` with `soldiers` (yours: garrison beyond its guards, and armies) and
 *  `guards` holding it, and what it does (§9.3): its toll in % of income, locked, its chance a turn to rise. */
function _resistancePressure(resistance, soldiers, guards) {
  const O = _occupationRules();
  const hold = (O.unitHold || 10) * soldiers + (O.guardHold || 3) * guards;
  const pressure = Math.max(0, resistance - hold), over = O.riseOver || 10;
  return { hold, pressure,
    toll: Math.min(O.tollMax || 50, pressure * (O.tollPerPoint || 1)),
    locked: pressure >= (O.lockAt || 25),
    rise: pressure > over ? Math.min(O.riseMax2 || 0.2, (pressure - over) / (O.riseDiv2 || 300) * (1 + ((G && G.unrest) || 0) / 100)) : 0 };
}

/** Where a city of yours stands (§9.3): its lasting part and anger, its guards, soldiers and armies, what they hold,
 *  the pressure and its toll, locked or not, its chance to rise, the soldiers it still needs to be held, the turns
 *  till its anger is gone. Null when it resists nothing. */
function resistanceView(region) {
  if (!region || region.isSea) return null;
  const lasting = resistanceLasting(region), anger = Math.max(0, region.resistance || 0);
  const resistance = Math.min(100, lasting + anger);
  if (resistance <= 0) return null;
  const O = _occupationRules(), all = occupationUnits(region), gar = occupationUnits(region, true), guards = garrisonGuards(region);
  const soldiers = gar - guards, army = all - gar, p = _resistancePressure(resistance, soldiers + army, guards);
  return Object.assign({ lasting, anger, resistance, guards, soldiers, army,
    need: Math.max(0, Math.ceil((resistance - (O.guardHold || 3) * guards) / (O.unitHold || 10)) - soldiers - army),
    turns: anger > 0 ? Math.ceil(anger / Math.max(1, occupationFall(all))) : 0 }, p);
}

/** What a city of yours would make of it with `garrison` units in it and no army (the transfer dialog's summary). */
function resistanceIfHeldBy(region, garrison) {
  const v = resistanceView(region);
  if (!v) return null;
  const guards = Math.min(v.guards, garrison);
  return Object.assign({ resistance: v.resistance }, _resistancePressure(v.resistance, Math.max(0, garrison - guards), guards));
}

/** A city of yours once `armies` standing in it have marched off: { rise, leave } — its chance a turn to rise then, and
 *  how many of their units left behind would keep it from rising (0: not even all) —, or null if it grows no likelier. */
function resistanceIfLeft(region, armies) {
  const v = resistanceView(region);
  if (!v) return null;
  const n = armies.filter(a => a && a.locationId === region.id).reduce((s, a) => s + (Array.isArray(a.units) && a.units.length ? a.units.length
    : (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0)), 0);   // (as occupationUnits counts them)
  const at = left => _resistancePressure(v.resistance, Math.max(0, v.soldiers + v.army - n + left), v.guards).rise;
  if (!(at(0) > v.rise)) return null;
  let leave = 1;
  while (leave < n && at(leave) > 0) leave++;
  return { rise: at(0), leave: at(leave) > 0 ? 0 : leave };
}

/** Where a taken city stands — or null once it resists nothing. Yours: resistanceView (with `units`, your men there);
 *  someone else's: { resistance, units, hold, turns, rise: 0 } as before resistance v2. */
function occupationView(region) {
  if (!region) return null;
  if (II.utils.isPlayerKey(region.owner)) { const v = resistanceView(region); return v ? Object.assign({ units: v.soldiers + v.army + v.guards }, v) : null; }
  if (!((region.resistance || 0) > 0)) return null;
  const units = occupationUnits(region), res = region.resistance;
  return { resistance: res, units, hold: (_occupationRules().holdPerUnit || 0) * units, turns: occupationSettleTurns(res, units), rise: 0 };
}

/** What a city keeps of its income (utils.js): yours, all but its toll; someone else's, half while pacifying. */
function resistanceIncomeKeep(region) {
  if (!region) return 1;
  if (II.utils.isPlayerKey(region.owner)) {
    const v = resistanceView(region), half = region.sharedUntil && (G.turn || 1) < region.sharedUntil ? 0.5 : 1;   // its market shared with a subject (events-subjects.js)
    return (v ? 1 - v.toll / 100 : 1) * half;
  }
  if ((region.resistance || 0) > 0) return (typeof CONQUEST_CONSTANTS !== 'undefined' && CONQUEST_CONSTANTS.pacificationIncomeMult != null) ? CONQUEST_CONSTANTS.pacificationIncomeMult : 0.5;
  return 1;
}

/** Is a city of yours locked (can't recruit, build or be drawn from)? Its pressure at OCCUPATION.lockAt or more. */
function resistanceLocked(region) {
  const v = resistanceView(region);
  return !!(v && v.locked);
}

/** What one city's garrison costs a turn (§9.4): each unit beyond its town guards a share of its class's army upkeep,
 *  while the city is still foreign (a lasting part); at home, nothing. */
function garrisonUpkeepOf(region) {
  const O = _occupationRules(), share = O.garrisonUpkeepShare != null ? O.garrisonUpkeepShare : 0.5;
  if (!region || !share || !II.utils.isPlayerKey(region.owner) || resistanceLasting(region) <= 0 || typeof getUnitStats !== 'function') return 0;
  const pk = II.utils.playerKey(), up = cls => ((getUnitStats(pk, cls, 1) || {}).upkeep || 0) * share;
  const c = typeof tierGarrisonCap === 'function' ? tierGarrisonCap(region) : {};
  return Math.max(0, (region.troops || 0) - (c.inf || 0)) * up('heavy') + (region.lightInf || 0) * up('light')
    + Math.max(0, (region.cavalry || 0) - (c.cav || 0)) * up('cav') + Math.max(0, (region.archers || 0) - (c.arc || 0)) * up('arc');
}
/** Every garrison of yours, a turn (utils.js sumPlayerArmyUpkeepGold adds it to the armies'). */
function garrisonUpkeepGold() {
  return Math.round((typeof playerRegions === 'function' ? playerRegions() : []).reduce((sum, r) => sum + garrisonUpkeepOf(r), 0));
}

/** The resistance bar (the Defence section's tug, army-orders.css): your hold bronze from the left, the resistance from
 *  the right, its lasting part darker against the edge and its anger lined beside it. Its parts in data-l / data-a (%),
 *  set by the panel's own var pass, as data-share is. */
function resistanceBarHtml(hold, resistance, lasting, anger) {
  const share = Math.round(100 * hold / Math.max(1, hold + resistance)), side = 100 - share;
  const l = resistance > 0 ? side * lasting / resistance : 0, a = resistance > 0 ? side * anger / resistance : 0;
  return '<div class="map-order__tug res-tug" data-share="' + share + '" data-l="' + l.toFixed(1) + '" data-a="' + a.toFixed(1) + '"><i></i>'
    + '<b class="res-tug__anger"></b><b class="res-tug__last"></b></div>';
}
/** What a city resists as marks, one a soldier's worth (dark: lasting; lined: anger), and under them your soldiers
 *  there, an outline for each one missing (the conquest dialog). At most ten a row; more of yours as +N. */
function resistanceMarksHtml(lasting, anger, here) {
  const u = _occupationRules().unitHold || 10, max = 10;
  const total = Math.ceil(Math.min(100, lasting + anger) / u), lastN = Math.min(total, Math.round(lasting / u));
  const n = Math.min(max, Math.max(total, here));
  let them = '', you = '';
  for (let i = 0; i < n; i++) {
    them += '<i class="res-mark ' + (i >= total ? 'res-mark--none' : i < lastN ? 'res-mark--last' : 'res-mark--anger') + '"></i>';
    you += '<i class="res-mark ' + (i < here ? 'res-mark--you' : 'res-mark--gap') + '"></i>';
  }
  return '<span class="res-marks"><span class="res-marks__row">' + them + '</span><span class="res-marks__row">' + you
    + (here > max ? '<span class="res-marks__more">+' + (here - max) + '</span>' : '') + '</span></span>';
}

/** The words under it, each with a swatch of its part: the lasting part, and the anger while there is any. */
function resistancePartsHtml(lasting, anger) {
  return '<span><i class="res-sw res-sw--last"></i>lasting <b>' + lasting + '</b>'
    + (anger > 0 ? ' · <i class="res-sw res-sw--anger"></i>anger <b>' + anger + '</b>' : '') + '</span>';
}

/** End of turn: every taken city's anger falls with the men in it. A city of yours held too thinly may rise first
 *  (never while besieged), and the pressure across your cities adds to the realm's unrest (§9.3). The AI's cities
 *  settle as before and never rise. Called from endTurn() after the realm's unrest has settled. */
function occupationTick() {
  if (typeof G === 'undefined' || !G || !G.regions) return;
  const O = _occupationRules();
  let pressure = 0;
  for (const r of G.regions) {
    if (!r || r.isSea) continue;
    if (II.utils.isPlayerKey(r.owner)) {
      const v = resistanceView(r);
      if (!v) continue;
      if (!(G.sieges && G.sieges[r.id]) && Math.random() < v.rise) { _occupationRise(r); continue; }
      pressure += v.pressure;
      if (!(r.resistance > 0)) continue;
      r.resistance = Math.max(0, r.resistance - occupationFall(occupationUnits(r)));
      if (typeof markIncomeDirty === 'function') markIncomeDirty();
      if (r.resistance === 0 && typeof log === 'function') log(v.lasting > 0 ? 'The anger in ' + r.name + ' has cooled.' : r.name + ' settles under your rule.', 'go');
      continue;
    }
    if (!((r.resistance || 0) > 0)) continue;
    r.resistance = Math.max(0, r.resistance - occupationFall(occupationUnits(r)));
  }
  const u = Math.floor(pressure / (O.unrestPer || 60));
  if (u > 0 && typeof actions.addUnrest === 'function') {
    actions.addUnrest(u, 'resistance');
    if (typeof log === 'function') log('Your restless cities stir the realm: unrest +' + u + '.', 'wa');
  }
}

/** A city's resistance moved (an event's): `n` its anger, which falls back with the men in it; `lasting` its lasting
 *  part for good (region.lastingAdj; a treaty, a broken promise). Returns the anger's change. */
actions.shiftResistance = function (regionId, n, lasting) {
  const r = R(regionId);
  if (!r || r.isSea || (!n && !lasting)) return 0;
  const was = r.resistance || 0;
  if (n) r.resistance = Math.max(0, Math.min(100, was + n));
  if (lasting) r.lastingAdj = Math.max(-100, Math.min(100, (r.lastingAdj || 0) + lasting));
  if (typeof markIncomeDirty === 'function') markIncomeDirty();   // its toll moves with it
  return (r.resistance || 0) - was;
};

/** A city of yours rises: back to its own people — or, with none, to whoever you took it from. */
function _occupationRise(r) {
  const nat = rebelOwnerForRegion(r);
  const to = nat && nat !== 'neutral' ? nat
    : (r._takenFrom && !II.utils.isPlayerKey(r._takenFrom) ? r._takenFrom : 'neutral');
  actions.captureRegion(r.id, to);
  const rg = _occupationRules().risingGarrison || {};
  r.troops = rg.troops || 3;
  r.lightInf = rg.lightInf || 0;
  r.cavalry = 0;
  r.archers = 0;
  r.resistance = 0;               // they need no settling in their own city
  if (typeof markPostRebellion === 'function') markPostRebellion(r.id);
  // Your armies there retreat, those mustered there muster elsewhere — as after a revolt (romanization.js; an army
  // standing in it stayed inside the risen town: bug list C58).
  actions.armiesLeaveRisenTown(r, 'the rising');
  const who = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[to] && FACTION_DATA[to].name) || 'its people';
  if (typeof log === 'function') log('RISING! ' + r.name + ' throws out your garrison — ' + who + ' hold it again.', 'ba');
  if (II.charges) II.charges.risen(r.id);   // the turn's risings go on one card (events-charges.js)
  if (typeof syncTownOwnership === 'function') syncTownOwnership();
}

// ── The four ways ───────────────────────────────────────────────────────────────

/** Sack's loot: the tier it loses (what promoting it back would cost) and four turns of its income. */
function settlementSackLoot(region) {
  const w = _settlementPolicies().sack || {};
  const tier = (region && region.tier) || 1;
  const lost = tier > 1 && typeof TIER_PROMOTE_COST !== 'undefined' ? (TIER_PROMOTE_COST[tier] || 0) : 0;
  const inc = typeof regionNetIncome === 'function' ? regionNetIncome(region) : ((region && region.income) || 0);
  return Math.round(lost + (w.lootIncomeTurns || 0) * Math.max(0, inc));
}

function settlementIntegrateCost(region) {
  return ((_settlementPolicies().integrate || {}).goldPerTier || 0) * ((region && region.tier) || 1);
}

/** Who Restore gives the city to — its own people, a free tribe or city — as { to }, or { to: null, why }. */
function settlementRestoreTo(region) {
  const nat = typeof nativeIndependentOwnerForRegion === 'function' ? nativeIndependentOwnerForRegion(region) : 'neutral';
  const fd = typeof FACTION_DATA !== 'undefined' ? FACTION_DATA[nat] : null;
  if (!fd || !fd.independent || II.utils.isPlayerKey(nat)) return { to: null, why: 'no people of its own' };
  const s = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[nat];
  if (s && !II.utils.isPlayerKey(s.liege)) {
    return { to: null, why: 'sworn to ' + ((FACTION_DATA[s.liege] && FACTION_DATA[s.liege].name) || 'another') };
  }
  return { to: nat };
}

/** Who Grant gives the city to: the first of your subjects with an army in the fight (ctx.fellows), while it is yours still; or null. */
function settlementGrantTo(ctx) {
  const S = (G.diplomacy && G.diplomacy.subjects) || {};
  return ((ctx && ctx.fellows) || []).find(f => S[f] && II.utils.isPlayerKey(S[f].liege)) || null;
}

/** Does Restore swear its people to you? If this town is all they hold, or they are yours already. A
 *  people with other towns gets it back and stays free: one town doesn't buy a people (D33). */
function settlementRestoreSwears(region, to) {
  const s = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[to];
  if (s && II.utils.isPlayerKey(s.liege)) return true;
  return !G.regions.some(r => r && !r.isSea && r.owner === to && r.id !== region.id);
}

/** Apply a way of taking the city — the single writer for its resistance, garrison, unrest, gold, tier. */
actions.applySettlementPolicy = function (regionId, policyId, ctx) {
  const region = R(regionId);
  if (!region) return false;
  const ways = _settlementPolicies();
  const isAi = !!(ctx && ctx.ai);
  let id = ways[policyId] ? policyId : 'occupy';
  if (id === 'restore' && (isAi || !settlementRestoreTo(region).to)) id = 'occupy';
  const reconquest = !!(ctx && ctx.reconquest);
  // A subject's army in the fight (armies.js armyAttack): the city may go to it; kept, it resents it.
  const fellow = !isAi && !reconquest ? settlementGrantTo(ctx) : null;
  if (id === 'grant' && !fellow) id = 'occupy';
  if (fellow && id !== 'grant') II.subjects.prizeKept(ctx.fellows);

  region.settlementPolicy = id;
  region.settlementTurn = (G && G.turn) || 1;
  region._settlementPending = false;
  // How you took it, to its people's kin (diplomacy-v3.md §10.3): yours only, not a town you retook.
  if (!isAi && !reconquest && !(ctx && ctx.migration)) II.diplomacy.kinDeed(nativeIndependentOwnerForRegion(region), id);
  delete region.occupiedUntilTurn;
  const w = ways[id] || {};
  if (id === 'grant') return II.subjects.grant(fellow, region.id, true).ok;
  if (id === 'restore') return _settlementRestore(region, w, ctx);

  // Sack's loot is counted on the city as it stood: before its tier goes and its resistance halves its income.
  const loot = id === 'sack' && !isAi && !reconquest ? settlementSackLoot(region) : 0;
  const cost = id === 'integrate' && !isAi && !reconquest ? settlementIntegrateCost(region) : 0;

  const g = _defaultGarrison();
  region.troops = g.troops != null ? g.troops : 1;
  region.cavalry = g.cavalry || 0;
  region.archers = g.archers || 0;
  region.lightInf = 0;
  // the AI's city starts at its old resistance; yours at the anger of the way taken, over its lasting part (§9.2)
  region.resistance = reconquest ? (_occupationRules().retaken || 10) : ((isAi || w.anger == null ? w.resistance : w.anger) || 0);

  if (!isAi) {
    if (reconquest) {
      if (typeof actions.reduceUnrest === 'function') actions.reduceUnrest(2, 'settlement_reconquest');
    } else {
      if (w.unrest > 0 && typeof actions.addUnrest === 'function') actions.addUnrest(w.unrest, 'settlement_' + id);
      if (cost > 0 && typeof actions.spendGold === 'function') actions.spendGold(cost, 'settlement_integrate');
      if (w.romanizationDelta && typeof actions.romanizationDelta === 'function') {
        actions.romanizationDelta(regionId, w.romanizationDelta, 'settlement_' + id);
      }
      if (id === 'sack') _settlementSack(region, w, loot);
    }
  }
  if (typeof markIncomeDirty === 'function') markIncomeDirty();

  if (!isAi && !reconquest && !(ctx && ctx.migration) && typeof log === 'function') {
    if (id === 'sack') {
      log(region.name + ' is sacked: ' + loot + ' Au carried off, and it is a '
        + ((typeof TIER_NAMES !== 'undefined' && TIER_NAMES[region.tier]) || 'smaller place') + ' now.', 'ev');
    } else if (id === 'integrate') {
      log('The notables of ' + region.name + ' are won over (−' + cost + ' Au).', 'ev');
    } else {
      log(II.flavour.playerName() + ' occupies ' + region.name + '.', 'ev');
    }
  }
  return true;
};

/** Sack: the loot in, a tier gone for good (a Village has none to lose), its people halved and kept
 *  under the lost tier's line — so it can't simply be promoted back. */
function _settlementSack(region, w, loot) {
  const tier = region.tier || 1;
  let keep = Math.floor((region.population || 0) * (w.populationKeep != null ? w.populationKeep : 0.5));
  if (tier > 1) {
    region.tier = tier - 1;
    const line = (typeof TIER_POP_THRESHOLDS !== 'undefined' && TIER_POP_THRESHOLDS[tier]) || 0;
    if (line) keep = Math.min(keep, line - 1);
  }
  region.population = Math.max(0, keep);
  if (loot > 0 && typeof actions.gainGold === 'function') actions.gainGold(loot, 'settlement_sack');
}

/** Restore: the city to its own people — sworn to you if it is all they hold (the clients' ladder,
 *  diplomacy-subjects.js). */
function _settlementRestore(region, w, ctx) {
  const to = settlementRestoreTo(region).to;
  const swears = settlementRestoreSwears(region, to);
  actions.captureRegion(region.id, to, { given: true });   // given back, not lost (bug list C34)
  II.diplomacy.noteRestored(to);
  region.resistance = 0;
  region.settlementPolicy = 'restore';
  region.troops = 1;
  region.lightInf = 2;
  region.cavalry = 0;
  region.archers = 0;
  const s0 = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[to];
  if (swears && !(s0 && II.utils.isPlayerKey(s0.liege)) && II.diplomacy && II.diplomacy.makeClient) {
    II.diplomacy.makeClient(to, II.utils.playerKey());
  }
  const s = swears && G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[to];
  if (s) s.loyalty = Math.max(s.loyalty != null ? s.loyalty : 50, w.clientLoyalty || 50);
  if (typeof markIncomeDirty === 'function') markIncomeDirty();
  if (typeof syncTownOwnership === 'function') syncTownOwnership();
  if (!(ctx && ctx.migration) && typeof log === 'function') {
    log(region.name + ' is restored to ' + _settlementFromName(to) + (swears ? ', sworn to ' + II.flavour.playerName() : ', who stay free') + '.', 'ev');
  }
  return true;
}

/** Queue the player's choice, or apply Occupy at once for a reconquest / a capture with no choice. */
function queuePlayerSettlement(regionId, prevOwner, ctx) {
  const region = R(regionId);
  if (!region) return;
  const fellows = region._fellows && region._fellows.turn === (G.turn || 1) ? region._fellows.sids : [];
  delete region._fellows;
  if (fellows.length) ctx = Object.assign({}, ctx || {}, { fellows });
  // A Protection war's town, one they took from your client or ward: straight back to its people, no choice.
  if (II.diplomacy && II.diplomacy.restoreOnCapture && II.diplomacy.restoreOnCapture(regionId, prevOwner)) return;

  if (settlementIsReconquest(region)) {
    actions.applySettlementPolicy(regionId, 'occupy', Object.assign({}, ctx || {}, { reconquest: true }));
    return;
  }
  if (!settlementNeedsChoice(prevOwner, II.utils.playerKey())) {
    actions.applySettlementPolicy(regionId, 'occupy', ctx || {});
    return;
  }

  region._settlementPending = true;
  region.resistance = 0;
  // One asked at a time: a city taken while another still waits is asked after it.
  const p = G.pendingSettlement;
  if (!(p && _settlementWaits(R(p.regionId)))) G.pendingSettlement = { regionId: regionId, prevOwner: prevOwner, ctx: ctx || {} };
}

/** A city of yours still waiting on your choice. */
function _settlementWaits(region) {
  return !!(region && region._settlementPending && II.utils.isPlayerKey(region.owner));
}

/** The capture to ask about next: the one queued, else any other still waiting. Null when none waits. */
function _settlementNext() {
  const p = G.pendingSettlement;
  if (p && _settlementWaits(R(p.regionId))) return p;
  const r = (G.regions || []).find(_settlementWaits);
  G.pendingSettlement = r ? { regionId: r.id, prevOwner: r._takenFrom, ctx: {} } : null;
  return G.pendingSettlement;
}

/** Doctrine-weighted AI pick — reads AI_DOCTRINES.aggression. The AI keeps it simple: Occupy or Integrate. */
function aiPickSettlementPolicy(fid, region, prevOwner) {
  if (!region || !fid || fid === II.utils.playerKey()) return 'occupy';
  const doc = (typeof AI_DOCTRINES !== 'undefined' && II.utils.aiDoctrineFor(fid)) || {};
  const aggression = typeof doc.aggression === 'number' ? doc.aggression : 0.5;
  const gold = (G && G.aiGold && G.aiGold[fid]) || 0;
  if (aggression < 0.42 && (region.tier || 1) >= 3 && gold >= settlementIntegrateCost(region)) return 'integrate';
  return 'occupy';
}

// ── The dialog (the shell: components.css .ii-modal--dialog; settlement.css) ──────

/** "the Insubres", "the Seleucid Empire", "Syracuse". */
function _settlementFromName(fid) {
  const n = (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  return /^tribe_/.test(fid) || /(Empire|Kingdom|League)$/.test(n) ? 'the ' + n : n;
}

/** What one way does to THIS city — worked out as applySettlementPolicy will apply it. The garrison
 *  is the token it keeps; "alone" is that garrison once the army there marches on. */
function settlementWayFacts(region, id, ctx) {
  const w = _settlementPolicies()[id] || {};
  const gold = (G && G.gold) || 0, unrest = (G && G.unrest) || 0;
  const garrison = _defaultGarrison().troops || 1;
  const armies = occupationUnits(region) - occupationUnits(region, true);
  const f = { id, w, gold: 0, off: '' };
  if (id === 'grant') {
    f.to = settlementGrantTo(ctx);
    f.loyalty = DIPLOMACY_CONSTANTS.subjectBond.grantLoyalty;
    return f;
  }
  if (id === 'restore') {
    const rt = settlementRestoreTo(region);
    f.client = rt.to;
    if (!rt.to) f.off = rt.why;
    f.swears = !!rt.to && settlementRestoreSwears(region, rt.to);
    if (f.swears) f.tribute = Math.round(((typeof DIPLOMACY_CONSTANTS !== 'undefined' && DIPLOMACY_CONSTANTS.subjectBond.tribute.client[0]) || 0.15)
      * (typeof regionNetIncome === 'function' ? regionNetIncome(region) : (region.income || 0)));
    return f;
  }
  if (id === 'sack') f.gold = settlementSackLoot(region);
  if (id === 'integrate') {
    f.gold = -settlementIntegrateCost(region);
    if (gold < -f.gold) f.off = 'need ' + (-f.gold) + ' Au';
  }
  const rz = region.romanization || 0;
  f.assim = w.romanizationDelta ? Math.min(100, rz + w.romanizationDelta) - rz : 0;
  // resistance v2 (§9.2): the anger of this way over the lasting part it will have; the conquest's token unit and the
  // army there hold it now (the town guards are gone at a capture and grow back): what that leaves of it
  f.anger = w.anger != null ? w.anger : (w.resistance || 0);
  f.lasting = resistanceLasting(region, rz + f.assim);
  f.resistance = Math.min(100, f.lasting + f.anger);
  f.armies = armies;
  f.here = garrison + armies;
  f.now = _resistancePressure(f.resistance, f.here, 0);
  f.unrestAfter = Math.min(100, unrest + (w.unrest || 0));
  if (id === 'sack') f.tierAfter = Math.max(1, (region.tier || 1) - 1);
  return f;
}

function _settlementMeter(now, add, cls, ticks) {
  return '<span class="occ-meter' + (cls ? ' ' + cls : '') + '" data-now="' + now + '" data-add="' + add + '">'
    + '<i class="occ-meter__now"></i><i class="occ-meter__add"></i>'
    + (ticks || []).map(t => '<i class="occ-tick" data-at="' + t + '"></i>').join('') + '</span>';
}

function _settlementColumn(region, id, sel, ctx) {
  const esc = typeof escapeHtml === 'function' ? escapeHtml : s => String(s);
  const ico = II.dialog.ico;
  const f = settlementWayFacts(region, id, ctx), w = f.w, O = _occupationRules();
  const none = '<span class="occ-none">—</span>';
  const gold0 = (G && G.gold) || 0;
  const gold = f.gold > 0 ? '<span class="occ-v occ-v--gain">' + ico('aureus') + '<b>+' + f.gold + '</b></span>'
    : f.gold < 0 ? '<span class="occ-v' + (f.off ? ' is-short' : '') + '">' + ico('aureus') + '<b>−' + (-f.gold) + '</b>'
      + (f.off ? '<span class="occ-u">you have ' + Math.floor(gold0) + '</span>' : '') + '</span>'
    : none;
  let settle, unrest, assim, city;
  const who = fid => '<span class="occ-who"><i class="occ-seal" data-c="' + FACTION_DATA[fid].dot + '" data-l="' + FACTION_DATA[fid].light + '"></i>' + esc(FACTION_DATA[fid].name) + '</span>';
  if (id === 'grant') {
    settle = none + '<span class="occ-alt">no garrison</span>';
    unrest = assim = none;
    city = who(f.to) + '<span class="occ-v occ-v--gain occ-v--s">' + ico('libra') + '<b>+' + f.loyalty + '</b><span class="occ-u">loyalty</span></span>';
  } else if (id === 'restore') {
    settle = none + '<span class="occ-alt">no garrison</span>';
    unrest = none;
    assim = none;
    city = f.client
      ? '<span class="occ-who"><i class="occ-seal" data-c="' + FACTION_DATA[f.client].dot + '" data-l="' + FACTION_DATA[f.client].light + '"></i>'
        + esc(FACTION_DATA[f.client].name) + '</span>' + (f.swears ? '<span class="occ-v occ-v--gain occ-v--s">' + ico('aureus') + '<b>+' + f.tribute + '</b><span class="occ-u">a turn</span></span>' : '<span class="occ-v occ-v--gain occ-v--s" title="They stay free; as your client they will ask less of you for a while">' + ico('libra') + '<b>−' + Math.round(((typeof DIPLOMACY_CONSTANTS !== 'undefined' && DIPLOMACY_CONSTANTS.restoredCut) || 0.25) * 100) + '%</b><span class="occ-u">to win over</span></span>')
      : '<span class="occ-alt">' + esc(f.off) + '</span>';
  } else {
    const p = f.now, st = p.rise > 0 ? ['is-loss', 'may rise · ' + Math.round(p.rise * 100) + '%'] : p.locked ? ['is-loss', 'locked · −' + p.toll + '%']
      : p.pressure > 0 ? ['is-warn', '−' + p.toll + '% income'] : ['is-held', 'held'];
    settle = resistanceMarksHtml(f.lasting, f.anger, f.here) + '<span class="occ-alt ' + st[0] + '">' + st[1] + '</span>';
    const u0 = (G && G.unrest) || 0;
    unrest = w.unrest ? '<span class="occ-v">' + ico('torch') + '<b>+' + w.unrest + '</b></span>'
      + _settlementMeter(Math.round(u0), Math.round(f.unrestAfter - u0), '', [30, 60, 70]) : none;
    const rz = Math.round(region.romanization || 0);
    assim = f.assim ? '<span class="occ-v occ-v--gain">' + ico('laurus') + '<b>+' + f.assim + '</b></span>'
      + _settlementMeter(rz, f.assim, 'occ-meter--gain', [(O.lasting || {}).endAt || 90]) : none;
    city = id === 'sack'
      ? '<span class="occ-v is-short">' + ico('urbs') + '<b>' + ((region.tier || 1) > 1 ? esc(TIER_NAMES[f.tierAfter]) : 'half') + '</b></span>'
      : none;
  }
  const tone = id !== 'restore' && id !== 'grant' && w.unrest ? (f.unrestAfter > 60 ? ' occ-tone--loss' : f.unrestAfter > 30 ? ' occ-tone--warn' : '') : '';
  return '<button type="button" class="occ-pol" data-pol="' + id + '" aria-pressed="' + (sel === id) + '"' + (f.off ? ' disabled' : '') + '>'
    + '<span class="occ-c occ-c--head"><span class="occ-pol__g">' + ico(w.glyph || 'vexillum') + '</span><b class="occ-pol__name">' + esc(w.label) + '</b></span>'
    + '<span class="occ-c occ-c--gold">' + gold + '</span>'
    + '<span class="occ-c occ-c--settle">' + settle + '</span>'
    + '<span class="occ-c occ-c--unrest' + tone + '">' + unrest + '</span>'
    + '<span class="occ-c occ-c--assim">' + assim + '</span>'
    + '<span class="occ-c occ-c--city">' + city + '</span>'
    + '</button>';
}

/** The words behind the ? — no prose on the card. */
function _settlementKeys(grant) {
  const ico = II.dialog.ico, mark = II.help.mark;
  const O = _occupationRules();
  const A = II.flavour.t('assimilation') || {};
  const settle = '<b>What it will resist</b>, a mark for each soldier it takes to hold it (' + O.unitHold + ' each). Its <b>lasting</b> part '
    + '(dark): how foreign its people is to yours, which only ' + (A.noun || 'assimilation').toLowerCase() + ' wears away, gone at '
    + ((O.lasting || {}).endAt || 90) + '%. Its <b>anger</b> (lined): the way you take it, falling each turn by ' + O.fallBase + ' and '
    + O.fallPerUnit + ' more for each unit of yours in the city.<br><br><b>Under them</b>, your soldiers there now, garrison and army; an '
    + 'outline for each one missing. What they don\'t hold costs ' + O.tollPerPoint + '% of its income a point; from ' + O.lockAt
    + ' it can\'t recruit or build; over ' + O.riseOver + ' it may rise.';
  const settleKey = '<span class="occ-k occ-k--stack occ-c--settle"><span class="occ-k__w">' + ico('hora') + 'Resistance' + mark(settle, 'Resistance') + '</span>'
    + '<span class="occ-key"><span><i class="res-mark res-mark--last"></i>lasting</span><span><i class="res-mark res-mark--anger"></i>anger</span>'
    + '<span><i class="res-mark res-mark--you"></i>your soldiers</span></span></span>';
  const k = (cls, glyph, word, tip) => '<span class="occ-k occ-c--' + cls + '">' + ico(glyph) + word + (tip ? mark(tip, word) : '') + '</span>';
  return '<div class="occ-keys"><span class="occ-k occ-c--head"></span>'
    + k('gold', 'aureus', 'Gold', '<b>Now</b>: Sack\'s loot is the tier it loses (what promoting it back would cost) and four turns of its income; Integrate pays its notables, 30 Au a tier.')
    + settleKey
    + k('unrest', 'torch', 'Unrest', '<b>The realm\'s unrest</b> — the topbar\'s. Its lines: over 30 % amber, ill events come more often; at 60 % red, the realm calls for order; over 70 % a city may revolt each turn. It also raises the chance a city you hold rises.')
    + k('assim', 'laurus', A.noun || 'Assimilation', '<b>How ' + (A.adj || 'integrated') + ' the city is</b>, 0–100 %. Taken land starts at 0 and climbs a point or so a turn while you hold it; at '
      + ((O.lasting || {}).endAt || 90) + '% (the mark on the bar) its lasting resistance is gone.')
    + k('city', 'urbs', 'The city', '<b>What becomes of it.</b> Sacked, it loses a tier for good. Restored, it is its own people\'s again: no unrest, no garrison. If it is all they hold they swear to you, with a share of its income as tribute and the road to annexing it (Diplomacy, Clients); a people with other towns stays free.'
      + (grant ? ' Granted, it goes to the subject who fought for it; keep it, and that subject loses ' + DIPLOMACY_CONSTANTS.subjectBond.prizeKept + ' loyalty.' : ''))
    + '</div>';
}

/** The resistance bar's custom properties (its share, its two parts) from its data attributes. */
function resistanceVars(root) {
  root.querySelectorAll('.res-tug').forEach(e => {
    e.style.setProperty('--share', e.getAttribute('data-share') + '%');
    e.style.setProperty('--l', e.getAttribute('data-l') + '%');
    e.style.setProperty('--a', e.getAttribute('data-a') + '%');
  });
}

function _settlementVars(root) {
  root.querySelectorAll('[data-now]').forEach(e => {
    e.style.setProperty('--now', e.getAttribute('data-now') + '%');
    e.style.setProperty('--add', e.getAttribute('data-add') + '%');
  });
  root.querySelectorAll('[data-at]').forEach(e => e.style.setProperty('--at', e.getAttribute('data-at') + '%'));
  resistanceVars(root);
  root.querySelectorAll('[data-c]').forEach(e => {
    e.style.setProperty('--c', e.getAttribute('data-c'));
    e.style.setProperty('--l', e.getAttribute('data-l'));
  });
}

function _settlementFill(modal, region, prevOwner, sel, starved, ctx) {
  const esc = typeof escapeHtml === 'function' ? escapeHtml : s => String(s);
  const from = typeof FACTION_DATA !== 'undefined' && FACTION_DATA[prevOwner];
  modal.querySelector('[data-occ-hero]').innerHTML =
    '<span class="occ-town" data-art="town" data-patch data-region="' + esc(region.id) + '"></span>'
    + '<div><div class="notice__eyebrow">' + (starved ? 'Starved' : 'Conquest') + '</div><div id="occ-title" class="notice__title">' + esc(region.name) + '</div>'
    + '<div class="occ-from">' + (from ? '<i class="occ-seal" data-c="' + from.dot + '" data-l="' + from.light + '"></i>' : '')
    + 'taken from ' + esc(_settlementFromName(prevOwner))
    + (starved ? ' · ' + starved.turns + ' turns besieged · ' + starved.men + ' men lay down their arms' : '') + '</div></div>';
  const grant = !!settlementGrantTo(ctx);
  modal.classList.toggle('occ-modal--five', grant);
  modal.querySelector('[data-occ-table]').innerHTML = _settlementKeys(grant)
    + SETTLEMENT_ORDER.filter(id => _settlementPolicies()[id] && (id !== 'grant' || grant)).map(id => _settlementColumn(region, id, sel, ctx)).join('');
  modal.querySelector('[data-occ-go]').textContent = settlementPolicyLabel(sel);
  _settlementVars(modal);
}

/** Beside the town, on the side with more room — when the card, centred, would cover it. */
function _settlementPlace(modal, region) {
  const card = modal.querySelector('.occ-card'), host = document.getElementById('maparea');
  if (!card) return;
  card.style.removeProperty('--occ-dx');
  const s = host && II.map && II.map.toScreen ? II.map.toScreen(region) : null;
  if (!s) return;
  const m = host.getBoundingClientRect(), tx = m.left + s.x, ty = m.top + s.y;
  const c = card.getBoundingClientRect(), gap = 60, edge = 16, vw = window.innerWidth;
  if (tx < c.left - gap || tx > c.right + gap || ty < c.top - gap || ty > c.bottom + gap) return;   // already clear of it
  let left = tx < vw / 2 ? tx + gap : tx - gap - c.width;
  left = Math.max(edge, Math.min(vw - edge - c.width, left));
  const k = c.width / (card.offsetWidth || c.width);   // drawn px to the card's own px (its zoom, the window's)
  card.style.setProperty('--occ-dx', Math.round((left - c.left) / k) + 'px');
}

function hideSettlementModal() {
  if (window.II && II.dialog) II.dialog.close('settlement-modal');
}

/** After returnToCampaign, an auto-resolved win, or End Turn: the cities waiting on your choice, on the
 *  map, one after another. True when one waits. */
function showPendingSettlementOnCampaign(delayMs) {
  if (!G || typeof showSettlementModal !== 'function' || !_settlementNext()) return false;
  const wait = (typeof delayMs === 'number') ? delayMs : 120;
  setTimeout(() => {
    // (a load at the title: not over the front door's fall — once the game is on screen)
    if (II.frontDoor && II.frontDoor.stage && II.frontDoor.stage() !== 'game') { showPendingSettlementOnCampaign(500); return; }
    const pending = _settlementNext();
    if (!pending || (II.dialog && II.dialog.isOpen && II.dialog.isOpen('settlement-modal'))) return;
    showSettlementModal(pending)
      .catch(() => actions.applySettlementPolicy(pending.regionId, 'occupy', pending.ctx || {}))   // never left waiting
      .then(() => {
        G.pendingSettlement = null;
        if (typeof refresh === 'function') refresh();
        // the next city waiting, else a goal the capture met: its ending, now the choice is answered (bug list C38)
        if (!showPendingSettlementOnCampaign(120) && II.charges) II.charges.endMet();
      });
  }, wait);
  return true;
}

/** The four ways to take the city, as one table: select a column, then its verb. Locked — it wants an
 *  answer. Resolves with the way chosen. */
function showSettlementModal(pending) {
  return new Promise(resolve => {
    const modal = document.getElementById('settlement-modal');
    const region = pending && R(pending.regionId);
    if (!modal || !region || !(window.II && II.dialog)) {
      if (pending && pending.regionId) actions.applySettlementPolicy(pending.regionId, 'occupy', pending.ctx || {});
      resolve('occupy');
      return;
    }
    let sel = 'occupy';
    _settlementFill(modal, region, pending.prevOwner, sel, pending.ctx && pending.ctx.starved, pending.ctx);
    modal.onclick = e => {
      const pol = e.target.closest && e.target.closest('[data-pol]');
      if (pol && !pol.disabled) {
        sel = pol.getAttribute('data-pol');
        modal.querySelectorAll('[data-pol]').forEach(b => b.setAttribute('aria-pressed', String(b === pol)));
        modal.querySelector('[data-occ-go]').textContent = settlementPolicyLabel(sel);
        return;
      }
      if (!(e.target.closest && e.target.closest('[data-occ-go]'))) return;
      modal.onclick = null;
      actions.applySettlementPolicy(pending.regionId, sel, pending.ctx || {});
      II.dialog.close(modal);
      if (typeof refresh === 'function') refresh();
      resolve(sel);
    };
    II.dialog.accent(modal, (FACTION_DATA[II.utils.playerKey()] || {}).border);
    II.dialog.open(modal, { locked: true, label: 'Conquest' });
    // The map plays the capture first (campaign map v2 Phase 6): till then the dialog holds the clicks,
    // unseen; then it rises in, beside the town.
    modal.classList.add('map-fx-waiting');
    const reveal = () => {
      _settlementPlace(modal, region);
      modal.classList.remove('map-fx-waiting');
      const go = modal.querySelector('[data-occ-go]');
      if (go) go.focus();
    };
    if (II.mapFx && II.mapFx.whenPlayed) II.mapFx.whenPlayed(reveal);
    else requestAnimationFrame(() => requestAnimationFrame(reveal));
  });
}

/** On load: finish any capture that was waiting on the dialog when the game saved, and turn the old
 *  pacifying turns into resistance (10 a turn left). */
function migrateSettlementPending() {
  if (!G || !G.regions) return;
  const turn = G.turn || 1;
  for (const r of G.regions) {
    if (!r) continue;
    if (r.occupiedUntilTurn) {
      if (r.occupiedUntilTurn > turn) r.resistance = Math.max(r.resistance || 0, (r.occupiedUntilTurn - turn) * 10);
      delete r.occupiedUntilTurn;
    }
    if (r.settlementPolicy === 'military') r.settlementPolicy = 'occupy';
    // (a city still waiting for its choice stays waiting: offered once the game is on screen — loadGame; it was
    // occupied here, its other ways never offered: bug list W7)
  }
  // the one queued keeps its words (a starved city's "Starved": its ctx) while its town still waits (W18)
  if (!(G.pendingSettlement && _settlementWaits(R(G.pendingSettlement.regionId)))) G.pendingSettlement = null;
}

if (typeof window !== 'undefined') {
  window.settlementNeedsChoice = settlementNeedsChoice;
  window.settlementIsReconquest = settlementIsReconquest;
  window.settlementPolicyLabel = settlementPolicyLabel;
  window.queuePlayerSettlement = queuePlayerSettlement;
  window.applySettlementPolicy = actions.applySettlementPolicy;
  window.aiPickSettlementPolicy = aiPickSettlementPolicy;
  window.showSettlementModal = showSettlementModal;
  window.showPendingSettlementOnCampaign = showPendingSettlementOnCampaign;
  window.hideSettlementModal = hideSettlementModal;
  window.migrateSettlementPending = migrateSettlementPending;
}

II.settlement = Object.assign(II.settlement || {}, {
  needsChoice:       settlementNeedsChoice,
  isReconquest:      settlementIsReconquest,
  policyLabel:       settlementPolicyLabel,
  queuePlayer:       queuePlayerSettlement,
  applyPolicy:       actions.applySettlementPolicy,
  aiPickPolicy:      aiPickSettlementPolicy,
  showModal:         showSettlementModal,
  showPendingOnCampaign: showPendingSettlementOnCampaign,
  // the conquest's card drawn, not asked: under the loading screen (panel-rehearsal.js); null: away again
  preview(region) {
    const modal = document.getElementById('settlement-modal');
    if (!modal || modal.onclick) return;
    if (region) _settlementFill(modal, region, region.owner, 'occupy');
    modal.classList.toggle('ii-modal--open', !!region);
  },
  waiting:           () => !!_settlementNext(),   // a city taken still waits for its choice
  wayFacts:          settlementWayFacts,
  sackLoot:          settlementSackLoot,
  restoreTo:         settlementRestoreTo,
  occupation:        occupationView,
  ifLeft:            resistanceIfLeft,
  units:             occupationUnits,
  settleTurns:       occupationSettleTurns,
  riseChance:        occupationRiseChance,
  tick:              occupationTick,
  // resistance v2 (docs/features/resistance-v2.md §9)
  view:              resistanceView,
  base:              resistanceBase,
  lasting:           resistanceLasting,
  base:              resistanceBase,
  ifHeldBy:          resistanceIfHeldBy,
  incomeKeep:        resistanceIncomeKeep,
  locked:            resistanceLocked,
  guards:            garrisonGuards,
  garrisonUpkeepOf:  garrisonUpkeepOf,
  garrisonUpkeep:    garrisonUpkeepGold,
  barHtml:           resistanceBarHtml,
  partsHtml:         resistancePartsHtml,
  vars:              resistanceVars,
});
