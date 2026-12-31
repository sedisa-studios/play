// ── AI STRATEGY STATE and the AI's economy ───────────────────────────────────
// Combined plan: docs/features/Implemented/ai-diplomacy-implementation-plan.md §Phase 0.
// Design: docs/features/Implemented/improved-ai.md §3 (strategy state shape).
//
// G.aiStrategy: a record per faction (posture, war plan, threat, agenda, reserve), filled in
// on first need for old saves and new games alike (ensureAiStrategyState). The great powers'
// brains read and write it (ai.js). Here too: an AI power's income, upkeep and strain, its
// cities' people and what it builds (_aiFactionIncome, _aiPayUpkeepAndStrain, _aiGrow).

// Great-power AI factions = the doctrine keys.
function _aiStratGreatPowers() {
  return (typeof AI_DOCTRINES !== 'undefined' && AI_DOCTRINES)
    ? II.utils.aiGreatPowerKeys()
    : ['carthage', 'gaul', 'egypt', 'macedon', 'epirus', 'parthia', 'pontic', 'bithynia', 'attalid', 'galatia', 'cappadocia', 'seleucid', 'armenia'];
}

// Independents (tribes / poleis) — get a record too so Phase 9's tribal brain
// has somewhere to write, but flagged so Phase 2 skips them.
function _aiStratIndependents() {
  if (typeof FACTION_DATA === 'undefined' || !FACTION_DATA) return [];
  return Object.keys(FACTION_DATA).filter(id =>
    FACTION_DATA[id] && FACTION_DATA[id].independent && id !== 'neutral');
}

function _aiStratDefaultRecord(tier) {
  return {
    tier: tier,                 // 'power' | 'minor' — Phase 2 brain only runs 'power'
    posture: 'consolidate',     // expand|defend|consolidate|opportunist — set by Phase 2
    warPlan: null,              // { targetFaction,targetRegion,stagingRegion,armyId,phase,startedTurn }
    threat: {},                 // { regionId: 0..1 } danger score — Phase 2 fills/decays
    mainArmyId: null,           // primary host id once mustered (Phase 1)
    agenda: null,               // 1–2 line legible goal — assigned in Phase 3
    reserveGold: 0,             // gold earmarked for the active plan
    lastDecisionTurn: 0,
  };
}

// Idempotent default-init. Safe on load, on new game, and at top of runAI().
function ensureAiStrategyState() {
  if (typeof G === 'undefined' || !G) return;
  if (!G.aiStrategy || typeof G.aiStrategy !== 'object' || G.aiStrategy.version !== 1) {
    const prev = (G.aiStrategy && typeof G.aiStrategy === 'object') ? G.aiStrategy : null;
    G.aiStrategy = { version: 1, factions: (prev && prev.factions) || {} };
  }
  const S = G.aiStrategy;
  if (!S.factions || typeof S.factions !== 'object') S.factions = {};

  const seed = (ids, tier) => {
    for (const fid of ids) {
      const cur = S.factions[fid];
      if (!cur || typeof cur !== 'object') {
        S.factions[fid] = _aiStratDefaultRecord(tier);
      } else {
        // Backfill any missing sub-keys without clobbering live planning state.
        const d = _aiStratDefaultRecord(tier);
        for (const k of Object.keys(d)) {
          if (cur[k] === undefined) cur[k] = d[k];
        }
        cur.tier = tier;
      }
    }
  };
  seed(_aiStratGreatPowers(), 'power');
  seed(_aiStratIndependents(), 'minor');
}

// ── improved-ai Phase 3 — cross-system AI (the "less of a spreadsheet") ──────
// docs/features/Implemented/improved-ai.md §3.6 / plan Phase 3. Each is a posture-gated,
// bounded branch driven from runAI()/aiFactionBrain() — never a new subsystem.
// All reuse the existing writers/helpers (treasuryStrain, computeArmyUpkeepGold,
// BUILDING_CATALOG, the TIER_* tables) rather than forking private paths.

// — Digest: a freshly-conquered region carries a short income/cohesion penalty
//   so the AI pays a steamroll cost symmetric to the player's pacification.
function _aiRegionDigesting(region) {
  return !!(region && region._aiDigestUntil &&
    (typeof G !== 'undefined' && G ? (G.turn || 1) : 1) < region._aiDigestUntil);
}
function _aiApplyDigest(region) {
  if (region) region._aiDigestUntil = ((typeof G !== 'undefined' && G ? (G.turn || 1) : 1)) + 3;
}

// — Income (parity-lite): great-power income mirrors the player's per-city
//   roll-up (regionNetIncome) for the components an AI city legitimately has —
//   base × winter/road, traits, buildings (townIncomeBonus), TIER_INCOME and
//   the per-city stipend — with the AI digest cut in place of pacification.
//   Deliberately excluded: romanization, blockade (player-POV helper), war
//   exhaustion, generals, missions, politics and empire-wide multipliers.

// Static NODES base income, indexed once. Reading NODES instead of the live
// region.income neutralises legacy _aiGrow bumps still present in old saves.
let _aiBaseIncomeIndex = null;
II.startDates.onChange(() => { _aiBaseIncomeIndex = null; });
function _aiBaseRegionIncome(region) {
  if (!region) return 0;
  if (!_aiBaseIncomeIndex && typeof NODES !== 'undefined' && Array.isArray(NODES)) {
    _aiBaseIncomeIndex = new Map();
    for (const n of NODES) _aiBaseIncomeIndex.set(n.id, n.income || 0);
  }
  const base = _aiBaseIncomeIndex && _aiBaseIncomeIndex.get(region.id);
  return (typeof base === 'number') ? base : (region.income || 0);
}

// One AI city's income this turn. `provinceTraitOnce` is the shared Set for
// the once-per-province trait dedup (same pattern as calculateTotalIncome).
function _aiRegionIncome(region, provinceTraitOnce) {
  if (!region) return 0;
  let inc = _aiBaseRegionIncome(region);
  if (typeof season === 'function' && season() === 'Winter') inc = Math.floor(inc * 0.7);
  if (region.road) inc = Math.floor(inc * 1.2);
  if (typeof traitIncomeBonusForRegion === 'function') {
    inc += traitIncomeBonusForRegion(region, provinceTraitOnce || new Set());
  }
  if (typeof townIncomeBonus === 'function') inc += townIncomeBonus(region);
  if (typeof TIER_INCOME !== 'undefined' && TIER_INCOME[region.tier || 1] != null) {
    inc += TIER_INCOME[region.tier || 1];
  }
  const _econ = (typeof window !== 'undefined' && window.ECON_CONSTANTS) || { perCityStipend: 15 };
  inc += _econ.perCityStipend || 0;
  if (_aiRegionDigesting(region)) inc = Math.floor(inc * 0.5);
  if (II.espionage.unsettled(region)) inc = Math.floor(inc * 0.5);   // disquiet (espionage.js)
  if (II.subjects && II.subjects.raided(region)) inc = Math.floor(inc * 0.5);    // an army of your subjects' before it (subjects-army.js)
  return inc;
}

// Faction turn income: sum of owned city incomes × the great-power multiplier.
function _aiFactionIncome(owned) {
  let sum = 0;
  const provOnce = new Set();
  for (const r of (owned || [])) sum += _aiRegionIncome(r, provOnce);
  const bal = (typeof _AI_BALANCE !== 'undefined' && _AI_BALANCE)
    ? _AI_BALANCE
    : (typeof window !== 'undefined' ? window.AI_BALANCE : null);
  return Math.round(sum * ((bal && bal.greatPowerIncomeMult) || 1));
}

// — Want: bias province targeting toward the faction's legible historical
//   agenda (Carthage → Sicily, Parthia → the east, …).
function _aiAgendaMult(fid, region) {
  const doc = (typeof AI_DOCTRINES !== 'undefined') ? II.utils.aiDoctrineFor(fid) : null;
  const ag = doc && doc.identity && doc.identity.agenda;
  if (!ag || !Array.isArray(ag.provinces)) return 1;
  const pid = region && (region.province || region.provinceId);
  return (pid && ag.provinces.indexOf(pid) !== -1) ? 3.2 : 1;
}

// — Feel cost (keystone): the AI pays per-host upkeep from G.aiGold each turn
//   and a sustained deficit applies an AI analogue of treasury strain
//   (recruit lockout, forced consolidate, and at true collapse shedding the
//   single weakest host). Tuned generous-but-finite: tier 0/1 still operate.
function _aiPayUpkeepAndStrain(fid, owned) {
  const S = (typeof G !== 'undefined' && G && G.aiStrategy && G.aiStrategy.factions)
    ? G.aiStrategy.factions[fid] : null;
  if (!S) return;
  const hosts = Object.values((G && G.armies) || {}).filter(a => a && a.faction === fid);
  let up = 0;
  if (typeof computeArmyUpkeepGold === 'function') {
    for (const h of hosts) up += computeArmyUpkeepGold(h) || 0;
  }
  const bal = (typeof _AI_BALANCE !== 'undefined' && _AI_BALANCE)
    ? _AI_BALANCE
    : (typeof window !== 'undefined' ? window.AI_BALANCE : null);
  if (bal && typeof bal.aiUpkeepMult === 'number') up = Math.round(up * bal.aiUpkeepMult);
  S.upkeep = up;
  G.aiGold[fid] = (G.aiGold[fid] || 0) - up;

  const strain = (typeof treasuryStrain === 'function')
    ? treasuryStrain(G.aiGold[fid]) : { tier: 0, canRecruit: true };
  if (G.aiGold[fid] < 0) S.deficitTurns = (S.deficitTurns || 0) + 1;
  else S.deficitTurns = 0;

  // Only TRUE collapse (gold ≤ −500, tier 3) or a very long deficit locks the
  // faction down — tier 1/2 keep operating so the AI doesn't freeze into a
  // plant the moment it dips negative (the perma-consolidate death-spiral).
  S.recruitLock = strain.tier >= 3;
  S.forceConsolidate = strain.tier >= 3 || (S.deficitTurns || 0) >= 4;

  if (strain.tier >= 3 && hosts.length) {
    let weak = null, wp = Infinity;
    for (const h of hosts) {
      if (typeof isNavalArmy === 'function' && isNavalArmy(h)) continue;   // a host on land, never a fleet (C32: an empty one counted 0)
      const p = (typeof _aiHostTotal === 'function') ? _aiHostTotal(h)
        : ((h.troops || 0) + (h.lightInf || 0) + (h.cavalry || 0) + (h.archers || 0));
      if (p < wp) { wp = p; weak = h; }
    }
    if (weak) {
      const home = (typeof R === 'function' && R(weak.homeRegionId)) || owned[0];
      if (home) {
        home.troops  = (home.troops  || 0) + (weak.troops || 0) + (weak.lightInf || 0);
        home.cavalry = (home.cavalry || 0) + (weak.cavalry || 0);
        home.archers = (home.archers || 0) + (weak.archers || 0);
      }
      const gen = (typeof armyGeneral === 'function') ? armyGeneral(weak) : null;
      if (gen && G.generals) delete G.generals[gen.id];
      if (G.selectedArmy === weak.id) G.selectedArmy = null;
      delete G.armies[weak.id];
      if (S.warPlan && S.warPlan.armyId === weak.id) S.warPlan = null;
      if (S.mainArmyId === weak.id) S.mainArmyId = null;
    }
  }
}

// — Population: AI cities grow like the player's (cityPopulationDelta minus
//   the player-only modifiers: romanization, war exhaustion, post-rebellion).
//   Runs every turn regardless of posture — demographics, not a spend. Without
//   this, AI cities never reach the TIER_POP_THRESHOLDS and promotions in
//   _aiGrow below almost never fire.
// A town's buildings' share of its growth a turn (the AI's: _aiTickCityPopulation, and what the builder weighs).
function _aiBuildingPop(b) {
  b = b || {};
  return (b.granary > 0 ? 1 : 0) + (b.farm > 0 ? (b.farm >= 2 ? 2 : 1) : 0) + (b.aqueduct > 0 ? 2 : 0)
    + (b.market >= 2 ? 1 : 0) + (b.temple >= 1 ? 0.5 : 0);
}
function _aiTickCityPopulation(owned) {
  if (!owned || !owned.length) return;
  const rt = (typeof REGION_TRAITS !== 'undefined') ? REGION_TRAITS : {};
  for (const r of owned) {
    if (!r) continue;
    if (G && G.sieges && G.sieges[r.id]) continue;
    if (_aiRegionDigesting(r)) continue;
    if (typeof regionIsPacifying === 'function' && regionIsPacifying(r)) continue;
    let d = 1 + _aiBuildingPop(r.buildings);
    const pid = r.province || r.provinceId;
    const tHere = (rt[r.id] && rt[r.id].type) || null;
    const tProv = (pid && rt[pid] && rt[pid].type) || null;
    if (tHere === 'fertile' || tProv === 'fertile') d += 1;
    r.population = Math.max(0, (r.population || 0) + d);
  }
}

// — Grow: in expand/consolidate the AI compounds like the player — one bounded
//   action/turn: a tier promotion (mirrors the player's canPromote thresholds,
//   minus the player-only owner/action gate) OR one real economy building from
//   BUILDING_CATALOG or a road, by payback. Since parity-lite income (_aiRegionIncome above) reads
//   region.tier and region.buildings directly, growing the city IS growing the
//   income — no region.income mutation.
function _aiCatBuildOK(region, def) {
  if (!region || !def) return false;
  if (typeof regionIsPacifying === 'function' && regionIsPacifying(region)) return false;
  if (G && G.sieges && G.sieges[region.id]) return false;
  const cur = (region.buildings && Number(region.buildings[def.id])) || 0;
  const max = def.maxLevel || (def.tiers ? def.tiers.length : 1);
  if (cur >= max) return false;
  const pr = def.prereq || {};
  if (pr.tier && (region.tier || 1) < pr.tier) return false;
  if (pr.building) {
    for (const bid in pr.building) {
      if (((region.buildings && region.buildings[bid]) || 0) < pr.building[bid]) return false;
    }
  }
  if (pr.coastal && !(typeof regionIsCoastal === 'function' && regionIsCoastal(region))) return false;
  if (pr.road && !region.road) return false;
  if (Array.isArray(pr.site) && !II.province.buildingSiteFits(region, pr.site)) return false;
  if (pr.unlock) return false;            // mission-gated — AI has no mission unlocks
  return true;
}
function _aiGrow(fid, owned, doc, posture) {
  if (posture !== 'expand' && posture !== 'consolidate') return;
  if (!owned || !owned.length) return;
  const S = (G.aiStrategy && G.aiStrategy.factions) ? G.aiStrategy.factions[fid] : null;
  if (S && S.recruitLock) return;          // strained — no discretionary spend
  const gold = G.aiGold[fid] || 0;
  const floor = 120;                       // keep a working reserve for the army
  // Pillar D: development (tier promote / building) costs scale with
  // aiBuildCostMult (guarded — ai.js defines it and loads after this file).
  const _bc = (typeof _aiBuildCost === 'function') ? _aiBuildCost : (x => x);

  const ownN = owned.length;
  const tierCap = ownN >= 5 ? 4 : 3;       // small realms don't sprawl to Metropolis
  let promo = null;
  for (const r of owned) {
    const t = r.tier || 1;
    const next = t + 1;
    if (next > 5) continue;
    let cap = tierCap;
    if (next === 5) {
      if (r.capital !== true ||
        (typeof isFactionHomeCapital === 'function' && !isFactionHomeCapital(r))) continue;
      cap = 5;
    }
    if (t >= cap) continue;
    if (typeof regionIsPacifying === 'function' && regionIsPacifying(r)) continue;
    if (G.sieges && G.sieges[r.id]) continue;
    if (_aiRegionDigesting(r)) continue;
    const popNeed = (typeof TIER_POP_THRESHOLDS !== 'undefined' && TIER_POP_THRESHOLDS[next]) || 0;
    if ((r.population || 0) < popNeed * 0.8) continue;
    const cost = _bc((typeof TIER_PROMOTE_COST !== 'undefined' && TIER_PROMOTE_COST[next]) || 9999);
    if (gold - cost < floor) continue;
    // Rank by full parity-lite city value (tier/traits/harbors), not raw base
    // income — biases promotion toward genuinely high-value cities.
    const val = _aiRegionIncome(r, new Set());
    if (!promo || val > promo.val) promo = { r: r, next: next, cost: cost, val: val };
  }
  if (promo) {
    G.aiGold[fid] = gold - promo.cost;
    promo.r.tier = promo.next;             // income follows via TIER_INCOME in _aiRegionIncome
    return;                                // one grow action per faction/turn
  }

  // The 'economy' category (market/granary/mine/farm), and of the rest those that do an AI town good: the aqueduct and
  // the basilica (income, and the aqueduct growth), the trade post (income by its roads), the temple (growth) — the
  // user, 2026-12-14 (bug list C47: the builder never looked past 'economy'). The military buildings unlock only your
  // recruits (the AI buys every class), the forum's cheaper building the AI's costs don't read, an AI town has no unrest.
  // Pick by ROI: townIncomeBonus delta per Au, not cheapest cost — and growth, while the town still needs it for its next
  // tier, at POP_AU an Au a turn for each man a turn. Simulating on a scratch clone also captures the granary+market
  // synergy, which the catalog effect metadata misses.
  const ALSO = { aqueduct: 1, basilica: 1, trade_post: 1, temple: 1 }, POP_AU = 3;   // [TWEAK]
  const popNeed = r => { const n = (typeof TIER_POP_THRESHOLDS !== 'undefined' && TIER_POP_THRESHOLDS[(r.tier || 1) + 1]) || 0; return n > (r.population || 0); };
  const cat = (typeof BUILDING_CATALOG !== 'undefined') ? BUILDING_CATALOG : null;
  if (!cat || typeof townIncomeBonus !== 'function') return;
  const usedFn = (typeof citySlotsUsed === 'function') ? citySlotsUsed : null;
  const capFn  = (typeof citySlotCap === 'function') ? citySlotCap : null;
  let best = null;
  for (const r of owned) {
    if (typeof regionIsPacifying === 'function' && regionIsPacifying(r)) continue;
    if (_aiRegionDigesting(r)) continue;
    // A road is one more choice, on the same payback: base × 1.2 as _aiRegionIncome reads it, at the
    // player's price (100 Au, province-ui.js), and no building slot. It shows on the map (map-roads.js).
    if (!r.road) {
      const base = _aiBaseRegionIncome(r), delta = Math.floor(base * 1.2) - base, cost = _bc(100);
      if (delta > 0 && gold - cost >= floor) {
        let score = delta / cost;
        if (r.capital === true) score *= 1.15;
        if (!best || score > best.score) best = { r: r, id: 'road', cost: cost, score: score };
      }
    }
    const curBonus = townIncomeBonus(r);
    for (const id in cat) {
      const def = cat[id];
      if (!def || (def.category !== 'economy' && !ALSO[id])) continue;
      if (!_aiCatBuildOK(r, def)) continue;
      const cur = (r.buildings && Number(r.buildings[id])) || 0;
      if (cur === 0 && usedFn && capFn && usedFn(r) >= capFn(r)) continue;
      const tierRec = def.tiers && def.tiers[cur];
      const cost = _bc((tierRec && tierRec.cost) || 9999);
      if (gold - cost < floor) continue;
      const scratch = { ...r, buildings: { ...(r.buildings || {}), [id]: cur + 1 } };
      const delta = townIncomeBonus(scratch) - curBonus
        + (popNeed(r) ? (_aiBuildingPop(scratch.buildings) - _aiBuildingPop(r.buildings)) * POP_AU : 0);
      if (delta <= 0) continue;
      let score = delta / cost;
      if (r.capital === true) score *= 1.15;   // mild bias toward capitals
      if (!best || score > best.score) best = { r: r, id: id, lvl: cur + 1, cost: cost, score: score };
    }
  }
  if (best) {
    G.aiGold[fid] = gold - best.cost;
    if (best.id === 'road') { best.r.road = true; return; }
    if (!best.r.buildings) best.r.buildings = {};
    best.r.buildings[best.id] = best.lvl;    // income follows via townIncomeBonus in _aiRegionIncome
  }
}

if (typeof window !== 'undefined') {
  window.ensureAiStrategyState = ensureAiStrategyState;
  window._aiRegionDigesting = _aiRegionDigesting;
  window._aiApplyDigest = _aiApplyDigest;
  window._aiBaseRegionIncome = _aiBaseRegionIncome;
  window._aiRegionIncome = _aiRegionIncome;
  window._aiFactionIncome = _aiFactionIncome;
  window._aiTickCityPopulation = _aiTickCityPopulation;
  window._aiAgendaMult = _aiAgendaMult;
  window._aiPayUpkeepAndStrain = _aiPayUpkeepAndStrain;
  window._aiGrow = _aiGrow;
}

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
// Attach to II.ai (alongside II.ai.run / II.ai.quickBattle from ai.js).
window.II = window.II || {}; window.II.ai = window.II.ai || {};
Object.assign(window.II.ai, {
  ensureStrategyState: window.ensureAiStrategyState,
});
