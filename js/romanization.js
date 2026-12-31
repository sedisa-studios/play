// ── ROMANIZATION ─────────────────────────────────────────────────────────────
// Per-region civic integration system. Conquered foreign land slowly becomes
// "Roman" (or Punic, Celtic, Hellenic, …) under sustained occupation, buffering
// the empire against rebellion and granting a small income trickle once
// well-integrated. See `docs/features/Implemented/romanization.md` for design rationale and
// `data.js §11 ROMANIZATION` for all balance dials.
//
// This file holds:
//   • Pure logic helpers (no G mutation) — accrual computation, weighted
//     rebellion target picker, average computation for the unrest absorption.
//   • Six actions.* funnels. Three of them (captureRegion, addUnrest,
//     reduceUnrest) are general purpose and not strictly romanization-specific
//     — they are PROMOTION CANDIDATES (per ARCHITECTURE.md Conventions §2).
//     They live here for now because the Romanization feature is what
//     motivated centralising those mutations. If this file outgrows itself,
//     lift them into sibling files actions-world.js / actions-civic.js with
//     zero call-site impact.
// ─────────────────────────────────────────────────────────────────────────────

window.actions = window.actions || {};

// ── § PURE HELPERS (no G writes) ─────────────────────────────────────────────

function _romzClamp(v)   { return Math.max(0, Math.min(100, v)); }
function _romzCfg()      { return (typeof ROMANIZATION !== 'undefined') ? ROMANIZATION : {}; }

/** Display labels (noun/adj) for the player's faction (FACTION_FLAVOUR terms.assimilation). */
function romanizationLabels() {
  return II.flavour.t('assimilation');
}
window.romanizationLabels = romanizationLabels;

/** Average romanization across all player-owned regions, or 0 if none. */
function averagePlayerRomanization() {
  if (typeof G === 'undefined' || !G.regions) return 0;
  let sum = 0, count = 0;
  for (const r of G.regions) {
    if (r.owner !== II.utils.playerKey()) continue;
    sum += (r.romanization || 0);
    count++;
  }
  return count > 0 ? sum / count : 0;
}
window.averagePlayerRomanization = averagePlayerRomanization;

/**
 * Romanization recovery bonus (floored): extra unrest the empire sheds each turn,
 * floor(coeff * avgRomanization). Romanized provinces stabilise the realm by
 * RECOVERING faster — not by silently swallowing incoming unrest (the old model,
 * which erased nearly all feedback once romanization passed ~24%). Consumed by the
 * end-turn natural-decay step in endturn.js.
 */
function unrestRecovery() {
  const cfg = _romzCfg();
  const coeff = (cfg.effects && cfg.effects.unrestRecoveryCoeff) || 0;
  return Math.floor(coeff * averagePlayerRomanization());
}
window.unrestRecovery = unrestRecovery;

// ── The turn's own unrest ─────────────────────────────────────────────────────
// What every end turn adds or settles by itself: endturn.js applies it, in its own order; the
// topbar's unrest tip forecasts it (unrestForecast).
const OVEREXTENSION_FROM = 8;   // [TWEAK] provinces held before overextension raises unrest
const OVEREXTENSION_PER  = 3;   // [TWEAK] unrest a turn for each province past them
const UNREST_DECAY       = 3;   // [TWEAK] unrest that settles each turn by itself

/** Overextension's unrest this turn, holding `owned` provinces (before the difficulty dial). */
function overextensionUnrest(owned) {
  return owned > OVEREXTENSION_FROM ? Math.floor((owned - OVEREXTENSION_FROM) * OVEREXTENSION_PER) : 0;
}

/** The turn's natural decay: { base, romz (romanisation's recovery), missions (their unrest_decay_pct), total }. */
function unrestDecay() {
  const romz = unrestRecovery();
  const ud = typeof getMissionBuffValue === 'function' ? (getMissionBuffValue('unrest_decay_pct') || 0) : 0;
  const total = ud > 0 ? Math.round((UNREST_DECAY + romz) * (1 + ud)) : UNREST_DECAY + romz;
  return { base: UNREST_DECAY, romz, missions: total - UNREST_DECAY - romz, total };
}

/** The unrest a player's general settles at home each turn: Popular Rule / People's Champion
 *  (land), Coastal Patrols / Harbour Master (admiral). */
function generalUnrestRelief(gen) {
  const s = (gen && gen.skills) || [];
  if (s.includes('state_t3c') || s.includes('quar_t3c')) return 15;
  if (s.includes('state_t2c') || s.includes('quar_t2c')) return 5;
  return 0;
}

/** An addition to unrest after the difficulty dial (Easy ×0.80 / Normal ×1.0 / Hard ×1.40). */
function unrestAfterDifficulty(amount) {
  const um = (window.II && II.difficulty && typeof II.difficulty.player === 'function') ? II.difficulty.player().unrestMult : 1;
  return um !== 1 && amount > 0 ? Math.max(1, Math.round(amount * um)) : amount;
}

/**
 * Next end turn's unrest as things stand: { rows: [{ label, value }] — what moves it, rising
 * first —, delta — the change, kept within 0–100 }. Only what each turn does by itself: events,
 * battles and choices come on top. The treasury's strain reads the gold after this turn's income.
 */
function unrestForecast() {
  const me = II.utils.playerKey(), rows = [];
  const add = (label, v) => { if (v) rows.push({ label, value: v }); };
  add('Overextension', unrestAfterDifficulty(overextensionUnrest(countOwnedProvinces(me))));
  const gold = G.gold + incomeBreakdownCached().total;
  if (gold < 0 && typeof treasuryStrain === 'function') add('Treasury strain', unrestAfterDifficulty(treasuryStrain(gold).unrestPerTurn));
  // An open crisis's stage (events-crises.js): the famine's hunger in the streets
  if (II.crises && II.crises.open()) add(II.crises.def(II.crises.open().id).names.name, unrestAfterDifficulty(II.crises.unrestTurn()));
  const d = unrestDecay();
  add('Natural decay', -d.base);
  add(romanizationLabels().noun, -d.romz);
  add('Missions', -d.missions);
  // endturn.js's pass over the cities: their traits (a province's once) and buildings
  let traits = 0, built = 0;
  const provSeen = new Set();
  playerRegions().forEach(region => {
    const idT = REGION_TRAITS[region.id], pT = REGION_TRAITS[region.province];
    if (idT && idT.type === 'unrest_reduction') traits += idT.value;
    if (pT && !provSeen.has(region.province)) {
      provSeen.add(region.province);
      if (pT.type === 'unrest_reduction') traits += pT.value;
    }
    if (typeof cityUnrestReductionPerTurn === 'function') built += Math.max(0, cityUnrestReductionPerTurn(region));
  });
  if (typeof empireForumBasilicaUnrestReduction === 'function') built += Math.max(0, empireForumBasilicaUnrestReduction());
  add('Buildings', -built);
  add('Province traits', -traits);
  const pm = (window.politics && politics.hasCouncil() && G.politics) ? politics.activeModifiers() : null;
  add('Politics', -((pm && pm.endTurnReduceUnrestExtra) || 0));
  let gens = 0;
  Object.values(G.generals || {}).forEach(gen => {
    if (!gen || gen.faction) return;
    const r = R(gen.homeRegionId);
    if (r && r.owner === me) gens += generalUnrestRelief(gen);
  });
  add('Generals', -gens);
  const u = G.unrest || 0, sum = rows.reduce((s, r) => s + r.value, 0);
  return { rows, delta: Math.max(0, Math.min(100, u + sum)) - u };
}

/** Per-region income trickle. +N Au/turn for any player region at threshold or above. */
function romanizationIncomeBonus(region) {
  if (!region || region.owner !== II.utils.playerKey()) return 0;
  const cfg = _romzCfg();
  const thresh    = (cfg.effects && cfg.effects.incomeBonusThreshold) || 60;
  const perRegion = (cfg.effects && cfg.effects.incomeBonusPerRegion) || 0;
  return (region.romanization || 0) >= thresh ? perRegion : 0;
}
window.romanizationIncomeBonus = romanizationIncomeBonus;

function _romzRegionUnderSiege(region) {
  if (!region || typeof G === 'undefined' || !G.sieges) return false;
  return !!G.sieges[region.id];
}

function _romzRegionHasGarrison(region) {
  if (!region || typeof G === 'undefined' || !G.armies) return false;
  for (const a of Object.values(G.armies)) {
    if (a && a.locationId === region.id) return true;
  }
  return false;
}

/**
 * Compute the per-turn romanization delta for a player-owned region.
 * Returns { delta, breakdown:[{label,value}] }. Pure — no G writes.
 * Siege floors the delta at 0 (sieges never *increase* romanization).
 */
function romanizationAccrualForRegion(region) {
  const cfg = _romzCfg();
  const acc = cfg.accrual || {};
  const breakdown = [];
  let delta = 0;
  if (!region || region.owner !== II.utils.playerKey()) return { delta: 0, breakdown };

  if (_romzRegionUnderSiege(region)) {
    delta += (acc.siege || 0);
    breakdown.push({ label: 'siege', value: acc.siege || 0 });
    return { delta: Math.min(0, delta), breakdown };
  }

  delta += (acc.base || 0);
  breakdown.push({ label: 'base', value: acc.base || 0 });

  if (region.road) {
    delta += (acc.road || 0);
    breakdown.push({ label: 'road', value: acc.road || 0 });
  }
  const b = II.province.workingBuildings(region);
  if (b.temple) {
    delta += (acc.temple || 0);
    breakdown.push({ label: 'temple', value: acc.temple || 0 });
  }
  if (b.market && b.market > 0) {
    delta += (acc.market || 0);
    breakdown.push({ label: 'market', value: acc.market || 0 });
  }
  if (_romzRegionHasGarrison(region)) {
    delta += (acc.garrison || 0);
    breakdown.push({ label: 'garrison', value: acc.garrison || 0 });
  }
  if (region._romzNative === false) {
    delta += (acc.foreignLand || 0);
    breakdown.push({ label: 'foreign land', value: acc.foreignLand || 0 });
  }
  if (region._romzColoniaBonus) {
    const bonus = (cfg.actions && cfg.actions.coloniaAccrualBonus) || 0;
    delta += bonus;
    breakdown.push({ label: 'colonia', value: bonus });
  }
  if (region._romzPostRebellionUntilTurn && G.turn <= region._romzPostRebellionUntilTurn) {
    delta += (acc.postRebellion || 0);
    breakdown.push({ label: 'post-rebellion', value: acc.postRebellion || 0 });
  }
  if (typeof cityRomanizationSynergyMult === 'function') {
    const synPct = cityRomanizationSynergyMult(region);
    if (synPct > 0 && delta > 0) {
      const add = delta * synPct;
      delta += add;
      breakdown.push({ label: 'city synergy', value: add });
    }
  }
  return { delta, breakdown };
}
window.romanizationAccrualForRegion = romanizationAccrualForRegion;

function romanizationDeltaForRegion(region) {
  return romanizationAccrualForRegion(region).delta;
}
window.romanizationDeltaForRegion = romanizationDeltaForRegion;

function romanizationBreakdownForRegion(region) {
  return romanizationAccrualForRegion(region).breakdown;
}
window.romanizationBreakdownForRegion = romanizationBreakdownForRegion;

// ── § END-TURN ACCRUAL / DECAY ───────────────────────────────────────────────

/** Player regions: tick romanization upward by their per-region accrual delta. */
function accrueRomanization() {
  if (typeof G === 'undefined' || !G.regions) return;
  let _rzMult = 1;
  if (typeof getMissionBuffValue === 'function') {
    const _rr = getMissionBuffValue('romanization_rate_pct') || 0;
    if (_rr > 0) _rzMult = 1 + _rr;
  }
  for (const r of G.regions) {
    if (r.owner !== II.utils.playerKey()) continue;
    let { delta } = romanizationAccrualForRegion(r);
    if (!delta) continue;
    if (_rzMult !== 1 && delta > 0) delta = delta * _rzMult;
    actions.romanizationDelta(r.id, delta, 'accrual');
  }
}
window.accrueRomanization = accrueRomanization;

/** Foreign-held regions: decay stored romanization toward 0 each turn. */
function decayForeignRomanization() {
  if (typeof G === 'undefined' || !G.regions) return;
  const cfg = _romzCfg();
  const decay = cfg.foreignDecayPerTurn || 0;
  if (decay >= 0) return;
  for (const r of G.regions) {
    if (r.owner === II.utils.playerKey()) continue;
    if (!r.romanization || r.romanization <= 0) continue;
    actions.romanizationDelta(r.id, decay, 'foreign_decay');
  }
}
window.decayForeignRomanization = decayForeignRomanization;

// ── § REBELLION TARGETING ────────────────────────────────────────────────────

/**
 * Weighted pick from `regions`. A region's weight is `max(floor, 100 - romz)`,
 * so well-integrated regions are sharply less likely to rebel. A region at
 * 100 still has the floor weight but in practice almost never gets picked
 * when fragile regions exist.
 */
function pickRebellionTarget(regions) {
  if (!regions || !regions.length) return null;
  const cfg = _romzCfg();
  const floor = (cfg.effects && cfg.effects.rebellionWeightFloor) || 1;
  const weights = regions.map(r => Math.max(floor, 100 - (r.romanization || 0)));
  const total = weights.reduce((s, w) => s + w, 0);
  if (total <= 0) return regions[Math.floor(Math.random() * regions.length)];
  let pick = Math.random() * total;
  for (let i = 0; i < regions.length; i++) {
    pick -= weights[i];
    if (pick <= 0) return regions[i];
  }
  return regions[regions.length - 1];
}
window.pickRebellionTarget = pickRebellionTarget;

/** Tag a region with a post-rebellion grace period (penalty to accrual). */
function markPostRebellion(regionId) {
  const region = R(regionId);
  if (!region) return;
  const cfg = _romzCfg();
  const turns = (cfg.accrual && cfg.accrual.postRebellionTurns) || 0;
  if (turns > 0 && typeof G !== 'undefined') {
    region._romzPostRebellionUntilTurn = (G.turn || 0) + turns;
  }
}
window.markPostRebellion = markPostRebellion;

/**
 * A town of yours rises against you: back to its own people (or whoever it was taken from), a garrison of 4 at
 * least, the post-rebellion grace, its line; your armies mustered there fall back to a town of yours beside it,
 * or are lost. The one way a town rises — the realm's unrest (ai.js) and a crisis's ending (events-crises.js).
 * opts.card: told on the turn's Towns Rise card (events-charges.js), as the unrest's rising is; a crisis's
 * ending tells its own. False when it can't rise (not yours).
 */
/** A town of yours risen (actions.riseTown; a resistance rising — settlement.js _occupationRise): your armies standing in
 *  it retreat, their men with them, to your nearest town — next door if you hold one, else the closest by land, across
 *  the sea only when none is (the user, 2026-12-14); not into that town's garrison as well (they stood twice: bug list
 *  C29). Those only mustered there muster elsewhere. A fleet in it keeps to the water (bug list C58: the resistance
 *  rising left your army inside the town). cause: 'the rebellion' | 'the rising'. */
actions.armiesLeaveRisenTown = function (t, cause) {
  const mineId = id => R(id)?.owner === II.utils.playerKey();
  const nearestMine = from => {
    for (const bySea of [false, true]) {
      const seen = new Set([from]);
      let ring = [from];
      while (ring.length) {
        const next = [];
        for (const id of ring) for (const n of adj(id)) {
          if (seen.has(n)) continue;
          seen.add(n);
          const r = R(n);
          if (!r || (r.isSea && !bySea)) continue;
          if (!r.isSea && mineId(n)) return n;
          next.push(n);
        }
        ring = next;
      }
    }
    return null;
  };
  Object.values(G.armies).forEach(rArmy => {
    if (!rArmy || (rArmy.faction && !II.utils.isPlayerKey(rArmy.faction))) return;
    const inIt = rArmy.locationId === t.id, musteredThere = rArmy.homeRegionId === t.id;
    if (!inIt && !musteredThere) return;
    const fleet = typeof isNavalArmy === 'function' && isNavalArmy(rArmy);
    if (!inIt || fleet) {
      if (musteredThere && typeof reassignRomanArmyMusterAfterHomeLost === 'function' && reassignRomanArmyMusterAfterHomeLost(rArmy)) {
        const rg = armyGeneral(rArmy);
        const dr = R(rArmy.homeRegionId);
        log((rg ? rg.name + "'s army" : II.flavour.adj('Cap') + ' army') + ' muster moved to '
          + (dr ? dr.name : II.flavour.adj() + ' territory') + ' after ' + cause + ' in ' + t.name + '.', 'wa');
      }
      return;
    }
    const anyMine = G.regions.find(r => r && !r.isSea && II.utils.isPlayerKey(r.owner));
    const dest = adj(t.id).find(mineId) || nearestMine(t.id) || (anyMine && anyMine.id);
    const rg = armyGeneral(rArmy);
    if (dest) {
      const dr = R(dest);
      rArmy.locationId = dest;
      if (musteredThere) { rArmy.homeRegionId = dest; if (rg) rg.homeRegionId = dest; }
      log((rg ? rg.name + "'s" : 'Stranded') + ' army retreats to ' + dr.name + ' from ' + cause + '.', 'wa');
    } else {
      if (rg) { rg.armyId = null; }
      delete G.armies[rArmy.id];
      log('An army is lost in ' + cause + '!', 'ba');
    }
  });
};

actions.riseTown = function (regionId, opts) {
  const t = R(regionId);
  if (!t || t.isSea || !II.utils.isPlayerKey(t.owner)) return false;
  actions.captureRegion(t.id, rebelOwnerForRegion(t));
  t.troops = Math.max(t.troops || 0, 4);
  markPostRebellion(t.id);
  log('REBELLION! ' + t.name + ' has revolted against ' + II.flavour.playerName() + '!', 'ba', 'war');
  if (opts && opts.card && II.charges) II.charges.risen(t.id);
  if (typeof syncTownOwnership === 'function') syncTownOwnership();
  actions.armiesLeaveRisenTown(t, 'the rebellion');
  return true;
};

// ── § INITIALISATION / MIGRATION ─────────────────────────────────────────────

/**
 * Seed every region's romanization field for a new campaign, and as a
 * load-migration shim for older saves that don't have the field.
 *
 *   • Player capital region        → startCap   (default 100)
 *   • Regions native to player fac → startNative (default 100)
 *   • Everything else              → startForeign (default 0)
 *
 * Re-derives `_romzNative` every call from the start's owners (province.js startOwnerOf) so it
 * stays correct across saves and player-faction changes.
 *
 * Existing romanization values are preserved (only missing fields get
 * defaults), so this is safe to call after every load.
 */
function initRomanizationDefaults() {
  if (typeof G === 'undefined' || !G.regions) return;
  const cfg = _romzCfg();

  const nativeKey = II.utils.playerKey();
  const homeProvKey = (typeof playerHomeProvinceKey === 'function') ? playerHomeProvinceKey() : 'rome';
  const capital     = (typeof provinceCapital === 'function') ? provinceCapital(homeProvKey) : null;
  const capitalId   = capital ? capital.id : null;

  for (const r of G.regions) {
    const dataNativeOwner = startNativeOf(r.id) || r.owner;   // (whose it was as the campaign began: province.js)
    r._romzNative = (dataNativeOwner === nativeKey);

    if (typeof r.romanization === 'number') continue;

    if (capitalId && r.id === capitalId) {
      r.romanization = cfg.startCap !== undefined ? cfg.startCap : 100;
    } else if (r.owner === nativeKey && r.id in START_FOREIGN) {   // (held from the start, over strangers)
      r.romanization = START_FOREIGN[r.id];
    } else if (r._romzNative) {
      r.romanization = cfg.startNative !== undefined ? cfg.startNative : 100;
    } else {
      r.romanization = cfg.startForeign !== undefined ? cfg.startForeign : 0;
    }
  }

  if (!G.townLastPublicWorks) G.townLastPublicWorks = {};
}
window.initRomanizationDefaults = initRomanizationDefaults;

// ── § ACTIONS FUNNELS ────────────────────────────────────────────────────────

/**
 * GENERAL FUNNEL — promotion candidate to actions-world.js.
 * Single door for "this region changed hands". Sets the new owner via the
 * canonical setTownOwner write path and returns the previous owner.
 *
 * Does NOT manage unrest or any other side effect — callers handle those
 * via actions.addUnrest with the appropriate reason. Romanization is
 * preserved as-is across the capture (fresh foreign land was already 0
 * from init; reconquered regions retain their decayed value; native
 * regions retaken decay slowly under foreign rule via
 * decayForeignRomanization()).
 *
 * Returns the previous owner string, or null if regionId is invalid.
 */
/** True while a city can't recruit, build or be drawn from (settlement.js). A city of yours: while it is locked,
 *  the resistance your men don't hold at OCCUPATION.lockAt or more (resistance v2); someone else's: while its
 *  resistance is above 0, as before. What it keeps of its income is II.settlement.incomeKeep's. */
function regionIsPacifying(region) {
  if (!region) return false;
  if (II.utils.isPlayerKey(region.owner) && II.settlement && II.settlement.locked) return II.settlement.locked(region);
  return (region.resistance || 0) > 0;
}
window.regionIsPacifying = regionIsPacifying;

actions.captureRegion = function (regionId, newOwner, opts) {   // opts.given: handed over (a Restore), not lost
  const region = R(regionId);
  if (!region) return null;
  // Water zones are neutral pass-through territory — they can never be owned.
  if (region.isSea || (typeof isSeaZone === 'function' && isSeaZone(regionId))) return region.owner;
  const previousOwner = region.owner;
  if (previousOwner !== newOwner) delete region.garXp;   // a new garrison: its rank is earned again (veterancy.js garrisonTier)
  if (typeof setTownOwner === 'function') {
    setTownOwner(regionId, newOwner);
  } else {
    region.owner = newOwner;
    if (G.towns) G.towns[regionId] = newOwner;
  }
  // improved-siege: a captured city's siege ends with the capture — clear it
  // immediately so no stale SIEGE/% status lingers until end-turn cleanup.
  if (G.sieges && G.sieges[regionId]) delete G.sieges[regionId];
  // Its garrison's specials (armies-special.js) fall with it: no people takes another's.
  if (region.specials && previousOwner !== newOwner) delete region.specials;
  // Its docked warships: the captor takes a third as prizes — the soundest hulls — and the rest
  // burn at their moorings. They used to change hands whole, and silently.
  if (Array.isArray(region.ships) && region.ships.length && previousOwner !== newOwner) {
    const n = region.ships.length, kept = Math.round(n / 3);
    region.ships = region.ships.slice().sort((a, b) => (b.hp || 0) - (a.hp || 0)).slice(0, kept);
    II.navies.handOver(region.ships, previousOwner, newOwner);   // prizes keep their builder's people
    const pk = II.utils.playerKey(), ours = previousOwner === pk;
    if (newOwner === pk || ours) {
      const ships = (ours ? 'your ' : 'the ') + (n > 1 ? n + ' warships' : 'warship') + ' at ' + region.name;
      const taker = ours ? fac(newOwner).name + ' takes ' : '';
      log(kept ? (ours ? taker : '') + kept + ' of ' + ships + (ours ? ' as prizes' : ' taken as prizes') + (kept < n ? '; the rest burned.' : '.')
               : ships.charAt(0).toUpperCase() + ships.slice(1) + ' burned.', ours ? 'ba' : 'go');
    }
  }
  if (previousOwner === II.utils.playerKey()) region._lastRomeOwnerTurn = (G.turn || 1);
  if (opts && opts.given) region._given = true; else delete region._given;   // (the map's sound: map-fx-changes.js)
  delete region.sharedUntil;
  region._takenFrom = previousOwner;   // where a city that rises goes when it has no people of its own
  // A crisis's way out (events-charges.js): a town taken by you counts; one of yours lost or risen breaks a
  // streak of none lost.
  if (previousOwner !== newOwner && II.charges && II.charges.noteTaken) {
    if (II.utils.isPlayerKey(newOwner)) { II.charges.noteTaken(regionId); if (II.beats) II.beats.noteTaken(regionId); }
    else if (II.utils.isPlayerKey(previousOwner) && !(opts && opts.given)) {
      II.charges.noteLoss(regionId); if (II.beats) II.beats.noteLoss(newOwner);
      // every way a town is lost — a storm, a landing, a siege, a rising, a defence decided (the user, 2026-12-14: C22)
      if (G.stats) G.stats.regionsLost = (G.stats.regionsLost || 0) + 1;
    }
  }
  // Its resistance (settlement.js): the player's choice sets it; till then none (the choice is
  // waiting). Any other capture starts on the small resistance of a city retaken.
  const _deferPac = newOwner === II.utils.playerKey()
    && typeof settlementNeedsChoice === 'function'
    && settlementNeedsChoice(previousOwner, newOwner)
    && typeof settlementIsReconquest === 'function'
    && !settlementIsReconquest(region);
  delete region.occupiedUntilTurn;
  region.resistance = _deferPac ? 0 : ((typeof OCCUPATION !== 'undefined' && OCCUPATION.retaken) || 10);
  // Fog of war: a PLAYER capture charts the region + its ring. AI↔AI captures
  // must not reveal anything — fog is player-facing only.
  if (newOwner === II.utils.playerKey() && window.II && II.fog) II.fog.reveal(regionId);
  // city-building.md §1.5: a freshly captured city's auto base-garrison resets
  // to nothing — it only regrows once pacification ends (refill is gated by
  // regionIsPacifying). The conquest token (troops:1) is set separately.
  region.baseGarrison = { inf: 0, cav: 0, arc: 0 };
  // city-building.md §9 #6: a faction may hold only ONE Tier-5 Capital (its own
  // political home, never captured). A conquered enemy/tribal capital cannot
  // become a second Capital — it demotes to Tier 4 Metropolis for the new owner.
  // ("Move Capital" to re-designate is a post-v1 action.)
  if (region.tier === 5) {
    region.tier = 4;
    if (typeof markIncomeDirty === 'function') markIncomeDirty();   // tier changes income
    if (typeof region.population === 'number') {
      region.population = Math.min(region.population, 160);
    }
  }
  // improved-ai: symmetric overrun cleanup. An AI host standing in a region that just changed hands (and not to
  // its own faction) falls back to its people's land next door — a fleet in its harbour puts out to sea — or is
  // disbanded; one only mustered there keeps its place and gets another muster town (a fleet: a harbour), as your
  // armies do. This is the single ownership writer, so it fires for ANY capturer (player battle, AI, reclaim) and
  // fixes orphaned enemy hosts sitting in a region you've just retaken.
  Object.values(G.armies || {}).forEach(function (a) {
    if (!a || !a.faction || a.faction === II.utils.playerKey()) return;     // not an AI host
    if (a.faction === newOwner) return;                        // taken by its own side
    if (window._captureCleanupSkipArmyIds && window._captureCleanupSkipArmyIds[a.id]) return;
    if (a.locationId !== regionId && a.homeRegionId !== regionId) return;
    var gen = (typeof armyGeneral === 'function') ? armyGeneral(a) : null;
    var fleet = typeof isNavalArmy === 'function' && isNavalArmy(a);
    var owned = function (id) { var x = R(id); return !!(x && !x.isSea && x.owner === a.faction); };
    var harbour = function (id) { return owned(id) && (typeof buildingLevel === 'function' ? buildingLevel(R(id), 'harbor') : 0) > 0; };
    var fname =((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[a.faction]
      && FACTION_DATA[a.faction].name) || a.faction);
    // A new muster town of its people's: a fleet's a harbour (never the land: bug list C27), an army's the nearest town.
    // False when its people have none left: then it scatters, as it did before (a host of a fallen power would stand for
    // ever, its upkeep billed to whoever holds its old muster town — the regression review, 2026-12-14).
    var rehome = function () {
      var pick = fleet ? harbour : owned;
      var near = adj(a.locationId).find(pick) || adj(regionId).find(pick);
      var any = near || (G.regions.find(function (x) { return x && pick(x.id); }) || {}).id;
      if (!any) return false;
      a.homeRegionId = any; if (gen) gen.homeRegionId = any;
      return true;
    };
    var seen = II.fog && II.fog.isVisible(String(regionId));   // (told only where you can see it)
    var scatter = function () {
      if (gen) delete G.generals[gen.id];
      if (G.selectedArmy === a.id) G.selectedArmy = null;
      delete G.armies[a.id];
      if (seen) log(fname + (fleet ? ' fleet' : ' army') + ' is overrun at ' + region.name + ' and scatters.', 'ev', 'world');
    };
    // Away from the fallen town, only mustered there: it keeps its place (a siege it holds goes on), as your armies do.
    if (a.locationId !== regionId) { if (!rehome()) scatter(); return; }
    // Standing in it: an army falls back to its people's land next door, a fleet in its harbour puts out to the sea beside it.
    var ownAdj = fleet ? adj(regionId).find(function (id) { var x = R(id); return !!(x && x.isSea); }) : adj(regionId).find(owned);
    // (a subject's army caught in a fallen city of its liege's, its own land not beside it: to friendly land — subjects-army.js)
    var friendAdj = !ownAdj && !fleet && II.subjects ? adj(regionId).find(function (id) { return II.subjects.friendly(a.faction, R(id)); }) : null;
    if (friendAdj) {
      a.locationId = friendAdj;
      if (seen) log(fname + ' army falls back from ' + region.name + '.', 'ev', 'world');
    } else if (ownAdj && (!fleet || rehome())) {
      a.locationId = ownAdj;
      if (!fleet) { a.homeRegionId = ownAdj; if (gen) gen.homeRegionId = ownAdj; }
      if (seen) log(fname + (fleet ? ' fleet puts out from ' : ' army falls back from ') + region.name + '.', 'ev', 'world');
    } else {
      scatter();
    }
  });
  // Your armies in a friend's town that fell to one whose land they may not cross: they fall back (live-defence.js) — they
  // had stood on in the enemy's town (the user, 2026-12-16).
  if (previousOwner !== newOwner && !II.utils.isPlayerKey(previousOwner) && !II.utils.isPlayerKey(newOwner) && II.liveDefence && II.liveDefence.driveOut
    && !(typeof diploCanTransit === 'function' && diploCanTransit(newOwner, region))) {
    II.liveDefence.driveOut(region, Object.values(G.armies || {}).filter(function (a) { return a && (!a.faction || II.utils.isPlayerKey(a.faction)) && !isNavalArmy(a) && String(a.locationId) === String(regionId); }).map(function (a) { return a.id; }));
  }
  // Your generals and admirals waiting there leave with it (generals.js).
  if (previousOwner === II.utils.playerKey() && newOwner !== previousOwner && II.generals.rehomeStranded) II.generals.rehomeStranded();
  // Diplomacy follows the city: an agent posted there comes home, and a party that held its last city
  // is gone — its wars, clients, treaties and dispatches with it (diplomacy.js diploOnCityChanged).
  if (II.diplomacy && II.diplomacy.onCityChanged) II.diplomacy.onCityChanged(regionId, previousOwner, newOwner);
  // A town of yours again may meet a charge (events-charges.js): its ending once the moment is clear.
  if (newOwner === II.utils.playerKey() && II.charges) setTimeout(II.charges.endMet, 0);
  return previousOwner;
};

/**
 * GENERAL FUNNEL — promotion candidate to actions-civic.js.
 * Add unrest. Model A: every source applies its full value so the player always
 * gets feedback (Populares +6, war declarations, battle losses, events). Romanization
 * no longer suppresses adds — it stabilises the realm through faster recovery
 * (unrestRecovery, applied to the end-turn decay). `reason` is kept for callers
 * / telemetry. Returns the amount applied.
 */
actions.addUnrest = function (amount, reason) {
  if (typeof G === 'undefined') return 0;
  if (!amount || amount <= 0) return 0;
  amount = unrestAfterDifficulty(amount);
  G.unrest = Math.min(100, (G.unrest || 0) + amount);
  return amount;
};

/**
 * GENERAL FUNNEL — promotion candidate to actions-civic.js.
 * Reduce unrest. Reductions are never absorbed; they always apply in full.
 * Returns the amount actually applied.
 */
actions.reduceUnrest = function (amount, reason) {
  if (typeof G === 'undefined') return 0;
  if (!amount || amount <= 0) return 0;
  const before = G.unrest || 0;
  G.unrest = Math.max(0, before - amount);
  return before - G.unrest;
};

/**
 * What a battle of the player's costs the realm, fought or auto-resolved alike: war exhaustion
 * +4 (to 50) and unrest +3. battle.js's
 * startBattle and armies-autoresolve.js's resolveAttack both pay it.
 */
actions.battleToll = function () {
  G.warExhaustion = Math.min(50, (G.warExhaustion || 0) + 4);   // [TWEAK] exhaustion gained per battle
  actions.addUnrest(3, 'battle_start');
};

/** What falling back costs on top, from the field or out of a storm: war exhaustion +8 (to 50) and unrest +5. */
actions.retreatToll = function () {
  G.warExhaustion = Math.min(50, (G.warExhaustion || 0) + 8);
  actions.addUnrest(5, 'battle_retreat');
};

/**
 * The ONLY code that mutates `region.romanization`. Clamps to [0,100] and
 * emits a flavor log line when a region crosses a logThresholds value
 * upward. Returns the actual delta applied (post-clamp).
 */
actions.romanizationDelta = function (regionId, amount, reason) {
  const region = R(regionId);
  if (!region) return 0;
  const before = region.romanization || 0;
  const after  = _romzClamp(before + amount);
  region.romanization = after;
  if (amount > 0 && after > before) {
    const cfg = _romzCfg();
    const thresholds = cfg.logThresholds || [];
    const labels = romanizationLabels();
    for (const t of thresholds) {
      if (before < t && after >= t && typeof log === 'function') {
        if (t >= 100) {
          log(region.name + ' is now indistinguishable from a ' + labels.adj + ' town.', 'go');
        } else {
          log(region.name + ': increasingly ' + labels.adj + ' in character (' + t + '+).', 'ev');
        }
      }
    }
  }
  return after - before;
};

/**
 * Found a Colonia in `regionId`. One-shot per region; requires gold + a
 * friendly army in the region. Sets a romanization floor of coloniaFloor
 * and grants a permanent +coloniaAccrualBonus to the region's per-turn
 * accrual. Consumes the per-town action slot.
 *
 * Returns true on success, false (and logs the reason) otherwise.
 */
actions.foundColonia = function (regionId) {
  const region = R(regionId);
  if (!region) return false;
  const _log = (typeof log === 'function') ? log : function () {};
  if (region.owner !== II.utils.playerKey())                  { _log('Cannot found a colonia in foreign land.', 'wa'); return false; }
  if (region._romzColoniaBonus)                 { _log(region.name + ' already has a colonia.', 'wa'); return false; }
  if (!_romzRegionHasGarrison(region))          { _log(II.flavour.t('colony') + ' requires a friendly army stationed in ' + region.name + '.', 'wa'); return false; }
  if (G.townActions && G.townActions[regionId]) { _log(region.name + ' has already acted this turn.', 'wa'); return false; }

  const cfg  = _romzCfg();
  const cost = (cfg.actions && cfg.actions.coloniaCost) || 120;
  if ((G.gold || 0) < cost) { _log('Not enough gold to found a colonia (need ' + cost + ' Au).', 'wa'); return false; }
  const floor = (cfg.actions && cfg.actions.coloniaFloor) || 25;

  actions.spendGold(cost, 'colonia');
  region._romzColoniaBonus = true;
  if ((region.romanization || 0) < floor) {
    actions.romanizationDelta(regionId, floor - (region.romanization || 0), 'colonia');
  }
  if (G.townActions) G.townActions[regionId] = true;
  if (typeof SFX !== 'undefined' && SFX.build) SFX.build();
  _log(II.flavour.t('colony') + ' founded in ' + region.name + ' · veteran settlers raise civic life.', 'go');
  return true;
};

/**
 * A Colonia granted, free: no gold, no garrison, no town action (a mission's reward; an event's answer, the
 * veterans settled: `colony`, random-events.js). The same Colonia as foundColonia's: its accrual bonus and its
 * romanization floor. False when the town isn't yours or has one already.
 */
actions.grantColonia = function (regionId, reason) {
  const region = R(regionId);
  if (!region || region.owner !== II.utils.playerKey() || region._romzColoniaBonus) return false;
  const cfg = _romzCfg();
  const floor = (cfg.actions && cfg.actions.coloniaFloor) || 25;
  region._romzColoniaBonus = true;
  if ((region.romanization || 0) < floor) actions.romanizationDelta(regionId, floor - (region.romanization || 0), reason || 'colonia');
  if (typeof log === 'function') log(II.flavour.t('colony') + ' founded in ' + region.name + ' · veteran settlers raise civic life.', 'go');
  return true;
};

/**
 * Public Works in `regionId`. Repeatable, gold-cost, +publicWorksGain
 * romanization, throttled by a per-region cooldown stored in
 * G.townLastPublicWorks[regionId] (turn of last invocation). Consumes
 * the per-town action slot.
 *
 * Returns true on success, false (and logs the reason) otherwise.
 */
actions.publicWorks = function (regionId) {
  const region = R(regionId);
  if (!region) return false;
  const _log = (typeof log === 'function') ? log : function () {};
  if (region.owner !== II.utils.playerKey())                  { _log('Cannot fund public works in foreign land.', 'wa'); return false; }
  if (G.townActions && G.townActions[regionId]) { _log(region.name + ' has already acted this turn.', 'wa'); return false; }

  const cfg  = _romzCfg();
  const cost = (cfg.actions && cfg.actions.publicWorksCost) || 60;
  const gain = (cfg.actions && cfg.actions.publicWorksGain) || 10;
  const cool = (cfg.actions && cfg.actions.publicWorksCooldownTurns) || 3;
  if (!G.townLastPublicWorks) G.townLastPublicWorks = {};
  const last = G.townLastPublicWorks[regionId] || 0;
  const turn = G.turn || 0;
  if (last > 0 && (turn - last) < cool) {
    const remaining = cool - (turn - last);
    _log(region.name + ' public works on cooldown · ' + remaining + ' turn(s) remaining.', 'wa');
    return false;
  }
  if ((G.gold || 0) < cost) { _log('Not enough gold for public works (need ' + cost + ' Au).', 'wa'); return false; }

  actions.spendGold(cost, 'public_works');
  actions.romanizationDelta(regionId, gain, 'public_works');
  G.townLastPublicWorks[regionId] = turn;
  if (G.townActions) G.townActions[regionId] = true;
  if (typeof SFX !== 'undefined' && SFX.build) SFX.build();
  const labels = romanizationLabels();
  _log('Public works in ' + region.name + ' · +' + gain + ' ' + labels.noun + '.', 'go');
  return true;
};

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.romanization = Object.assign(II.romanization || {}, {
  labels:                    window.romanizationLabels,
  averagePlayerRomanization: window.averagePlayerRomanization,
  incomeBonus:               window.romanizationIncomeBonus,
  accrualForRegion:          window.romanizationAccrualForRegion,
  deltaForRegion:            window.romanizationDeltaForRegion,
  breakdownForRegion:        window.romanizationBreakdownForRegion,
  accrue:                    window.accrueRomanization,
  decayForeign:              window.decayForeignRomanization,
  initDefaults:              window.initRomanizationDefaults,
  regionIsPacifying:         window.regionIsPacifying,
  overextensionFrom:         OVEREXTENSION_FROM,
  overextensionUnrest:       overextensionUnrest,
  unrestDecay:               unrestDecay,
  generalUnrestRelief:       generalUnrestRelief,
  unrestForecast:            unrestForecast,
});
