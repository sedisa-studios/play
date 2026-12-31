// Stack-level veterancy: XP arrays parallel to army.comp, end-of-battle promotion.
// Depends on: data.js (VETERANCY, TROOP_TREE_CLASS_ORDER), armies.js (ensureArmyTierComposition),
// troop-trees / data (getFactionUnitStats), utils (playerCampaignFactionId, R).

(function () {
  const V = () => (typeof VETERANCY !== 'undefined' ? VETERANCY : {});

  /** XP → desired tier (1-3). The whole rank system is two thresholds. */
  function desiredTierFromXp(xp) {
    const v = V();
    const x = Math.max(0, Number(xp) || 0);
    const t2 = Number(v.xpToTier2) || 90;
    const t3 = Number(v.xpToTier3) || 340;
    if (x >= t3) return 3;
    if (x >= t2) return 2;
    return 1;
  }

  /** Clamp XP grants to the cap so saves don't accrue six-digit XP values. */
  function clampXp(xp) {
    const cap = Number(V().xpCap) || 380;
    const v = Math.max(0, Number(xp) || 0);
    return Math.min(cap, v);
  }

  function maxUnlockedClassTier(fid, cls) {
    if (typeof getFactionUnitStats !== 'function') return 3;
    try {
      return Math.max(1, Math.min(3, Number(getFactionUnitStats(fid, cls).tier) || 1));
    } catch (e) {
      return 1;
    }
  }

  /** A garrison's rank (the user's call 2026-11-14, generals-and-late-game.md §7c): its men fight at the tier the
   *  town's battles have earned (town.garXp, on VETERANCY's thresholds), no higher than its people has unlocked —
   *  no longer at the unlocked tier for free. A side that is no town on the map (an army's men with no records,
   *  the custom battle's seats) fights at the unlocked tier, as before. fid: the troop tree it fights with. */
  function garrisonTier(region, cls, fid) {
    const cap = maxUnlockedClassTier(fid || (region && region.owner), cls);
    const town = region && region.id != null && typeof R === 'function' ? R(region.id) : null;
    if (!town || town.isSea) return cap;
    return Math.min(cap, desiredTierFromXp(town.garXp));
  }
  /** A battle at a town its garrison held, or lost and still holds: its men learn, as an army's do per battle
   *  (war-record.js). A town that changes hands starts again (romanization.js captureRegion). */
  function grantGarrisonXp(town, won) {
    const v = V();
    town.garXp = clampXp((Number(town.garXp) || 0) + (won ? (v.xpWinPerStack || 26) : (v.xpLossPerStack || 11)));
  }

  // Whose army it is: its own faction — its muster city's owner only for an old army without one
  // (a city that falls under an army used to hand the army to its conqueror for the turn).
  function armyFidForVeterancy(army) {
    if (army.faction) return army.faction;
    const home = typeof R === 'function' ? R(army.homeRegionId) : null;
    const owner = home && home.owner;
    return owner || 'neutral';
  }

  // individual-units PR 3: count levy (non-merc) units. Walks units[]; falls
  // back to legacy stackXp scan only if units[] isn't populated yet (shouldn't
  // happen post-migration but defensive).
  function countLevySlots(army) {
    if (!army) return 0;
    if (Array.isArray(army.units)) {
      let n = 0;
      army.units.forEach(u => { if (u && !u.isMerc) n++; });
      return n;
    }
    if (!army.stackXp) return 0;
    let n = 0;
    (typeof TROOP_TREE_CLASS_ORDER !== 'undefined' ? TROOP_TREE_CLASS_ORDER : []).forEach(cls => {
      [1, 2, 3].forEach(ti => {
        const arr = army.stackXp[cls] && army.stackXp[cls]['t' + ti];
        if (!Array.isArray(arr)) return;
        arr.forEach(x => { if (x !== null && x !== undefined) n++; });
      });
    });
    return n;
  }

  // individual-units PR 3: ensureArmyStackXp now just delegates to the units →
  // shadow rebuilder. Keeps all the legacy callers (sidebar.js refresh, endturn
  // normalize, etc.) working transparently while units[] is the source of truth.
  function ensureArmyStackXp(army) {
    if (!army) return;
    if (typeof ensureArmyTierComposition === 'function') ensureArmyTierComposition(army);
    // If army.units is empty, migrate from legacy first.
    if ((!Array.isArray(army.units) || army.units.length === 0) && typeof migrateStacksToUnits === 'function') {
      migrateStacksToUnits(army);
    }
    if (typeof rebuildLegacyShadowsFromUnits === 'function') {
      rebuildLegacyShadowsFromUnits(army);
    }
  }

  // individual-units PR 3: these legacy helpers are now thin shims over the
  // unit pipeline. Kept around so any out-of-tree mod or unconverted caller
  // doesn't crash. New code should use addUnitsToArmy / removeUnitsByCount
  // (window-exported from armies.js) directly.

  function markMercStackSlots(army, cls, count) {
    // No-op: merc identity is now carried by unit.isMerc directly, set at
    // hire time via addUnitsToArmy(..., { isMerc: true }).
  }

  function takeFromTierLineWithStackXp(army, cls, count) {
    if (!army || count <= 0) return 0;
    if (typeof removeUnitsByCount !== 'function') return 0;
    return removeUnitsByCount(army, cls, count, { tierPriority: 'high' });
  }

  function appendRecruitXpSlots(army, cls, tier, n) {
    if (!army || !n) return;
    if (typeof addUnitsToArmy === 'function') {
      addUnitsToArmy(army, cls, tier, n);
    }
  }

  // individual-units PR 3: promotion walks army.units and bumps unit.tier in
  // place. No more shuffling between stackXp arrays. Mercs never promote.
  // Branch unlock cap (`maxUnlockedClassTier`) still applies — a unit that
  // earns past the cap holds at the unlocked tier (see stat panel for the
  // "Promotion held — unlock Tier X" message).
  function applyStackPromotionsForArmy(army, fid) {
    if (!army) return [];
    if (!Array.isArray(army.units) || army.units.length === 0) {
      if (typeof migrateStacksToUnits === 'function') migrateStacksToUnits(army);
    }
    if (!Array.isArray(army.units)) return [];
    const notes = [];
    army.units.forEach(u => {
      if (!u || u.isMerc) return;
      const cap = maxUnlockedClassTier(fid, u.cls);
      const want = Math.min(cap, desiredTierFromXp(u.xp));
      if (want > (u.tier || 1)) {
        u.tier = want;
        const node = typeof getTroopTree === 'function' ? getTroopTree(fid)[u.cls][u.tier - 1] : null;
        notes.push(node && node.name ? node.name : (u.cls + ' T' + u.tier));
      }
    });
    if (notes.length && typeof rebuildLegacyShadowsFromUnits === 'function') {
      rebuildLegacyShadowsFromUnits(army);
    }
    return notes;
  }

  function grantArmyBattleExperience(army, fid, opts) {
    opts = opts || {};
    const won = !!opts.won;
    const stacksLost = Math.max(0, Number(opts.stacksLost) || 0);
    ensureArmyStackXp(army);
    if (!Array.isArray(army.units) || army.units.length === 0) return [];
    const vv = V();
    const totalLevy = countLevySlots(army);
    if (totalLevy <= 0) return [];
    const winFlat = won
      ? (vv.xpWinPerStack != null ? vv.xpWinPerStack : ((vv.xpWinBonus || 0) / Math.max(1, totalLevy)))
      : (vv.xpLossPerStack != null ? vv.xpLossPerStack : ((vv.xpLossBonus || 0) / Math.max(1, totalLevy)));
    const killPart = ((vv.xpPerKill || 0) * stacksLost) / Math.max(1, totalLevy);
    const dmgPart = ((vv.xpPerDmgTaken || 0) * stacksLost) / Math.max(1, totalLevy);
    const add = winFlat + killPart + dmgPart;
    // individual-units PR 4d: walk units. Routed units (flagged on the unit by
    // resolveArmyBattle from the per-figure attribution) earn reduced XP per
    // VETERANCY.xpRoutedShare. The flag is cleared after each grant so it
    // doesn't carry across battles.
    const routedShare = vv.xpRoutedShare != null ? vv.xpRoutedShare : 0.35;
    army.units.forEach(u => {
      if (!u || u.isMerc) return;
      const mult = u._wasRouted ? routedShare : 1.0;
      u.xp = clampXp(Math.round((Number(u.xp) || 0) + add * mult));
      if (u._wasRouted) delete u._wasRouted;
    });
    return applyStackPromotionsForArmy(army, fid);
  }

  function averageStackXpForBand(army, cls, tier) {
    if (!army) return 0;
    // individual-units PR 3: walk units directly. Filters out mercs (they don't
    // earn XP). Returns 0 when no matching units exist.
    if (Array.isArray(army.units)) {
      let sum = 0, n = 0;
      const t = Math.max(1, Math.min(3, Number(tier) || 1));
      army.units.forEach(u => {
        if (!u || u.cls !== cls || u.tier !== t || u.isMerc) return;
        sum += Math.max(0, Number(u.xp) || 0);
        n++;
      });
      return n ? sum / n : 0;
    }
    // Legacy fallback (pre-migration)
    ensureArmyStackXp(army);
    const tk = 't' + Math.max(1, Math.min(3, Number(tier) || 1));
    const arr = army.stackXp[cls] && army.stackXp[cls][tk];
    if (!Array.isArray(arr) || !arr.length) return 0;
    let sum = 0;
    let n = 0;
    arr.forEach(x => {
      if (x === null || x === undefined) return;
      sum += Math.max(0, Number(x) || 0);
      n++;
    });
    return n ? sum / n : 0;
  }

  /**
   * Returns the tier-progress display payload.
   *   { tier, pct, currentXp, nextThreshold, nextLabel, isMax }
   * - `slotTier` (optional): if provided, the displayed rank anchors to the
   *   slot the stack physically sits in — *not* what its current XP would
   *   imply. This matters because reinforcement dilution / merge math can
   *   leave a Tier II stack with XP below `xpToTier2` (no-demotion rule).
   *   The slot is what the engine treats the stack as; XP is just progress.
   * - tier: the displayed tier (slotTier when given, else derived from xp)
   * - pct:  0..100 progress from this tier's floor toward next-tier threshold
   * - nextThreshold: XP required for next tier, or null at max
   * - nextLabel: 'Tier II' / 'Tier III' / 'Max'
   * - isMax: true if at tier 3
   */
  function xpProgressForDisplay(xp, slotTier) {
    const v = V();
    const x = Math.max(0, Number(xp) || 0);
    const t2 = Number(v.xpToTier2) || 90;
    const t3 = Number(v.xpToTier3) || 340;
    const tier = (slotTier != null)
      ? Math.max(1, Math.min(3, Number(slotTier) || 1))
      : desiredTierFromXp(x);
    if (tier >= 3) {
      return { tier: 3, pct: 100, currentXp: Math.round(x), nextThreshold: null, nextLabel: 'Max', isMax: true };
    }
    const floor   = tier === 1 ? 0   : t2;
    const ceiling = tier === 1 ? t2  : t3;
    const span = Math.max(1, ceiling - floor);
    // currentXp can be below floor (reinforcement dilution) — clamp pct at 0.
    const pct = Math.round(((x - floor) / span) * 100);
    return {
      tier,
      pct: Math.max(0, Math.min(100, pct)),
      currentXp: Math.round(x),
      nextThreshold: ceiling,
      nextLabel: 'Tier ' + (tier === 1 ? 'II' : 'III'),
      isMax: false,
    };
  }

  function applyAiDrillXpEndOfTurn() {
    const vv = V();
    const early = vv.xpPerTurnExistedEarly != null ? vv.xpPerTurnExistedEarly : 30;
    const late = vv.xpPerTurnExistedLate != null ? vv.xpPerTurnExistedLate : 15;
    Object.values(G.armies || {}).forEach(army => {
      if (!army) return;
      const fid = armyFidForVeterancy(army);
      if (fid === 'neutral' || II.utils.isPlayerKey(fid)) return;
      if (army._raisedOnTurn == null) army._raisedOnTurn = G.turn || 1;
      const age = Math.max(0, (G.turn || 1) - army._raisedOnTurn);
      const amt = age <= 10 ? early : late;
      ensureArmyStackXp(army);
      if (!Array.isArray(army.units)) return;
      const totalLevy = countLevySlots(army);
      if (totalLevy <= 0) return;
      const addEach = amt / totalLevy;
      // individual-units PR 3: walk units. Mercs are excluded (no XP regardless).
      army.units.forEach(u => {
        if (!u || u.isMerc) return;
        u.xp = clampXp(Math.round((Number(u.xp) || 0) + addEach));
      });
      applyStackPromotionsForArmy(army, fid);
    });
  }

  window.desiredTierFromXp = desiredTierFromXp;
  window.garrisonTier = garrisonTier;
  window.grantGarrisonXp = grantGarrisonXp;
  window.ensureArmyStackXp = ensureArmyStackXp;
  window.takeFromTierLineWithStackXp = takeFromTierLineWithStackXp;
  window.appendRecruitXpSlots = appendRecruitXpSlots;
  window.markMercStackSlots = markMercStackSlots;
  window.grantArmyBattleExperience = grantArmyBattleExperience;
  window.applyStackPromotionsForArmy = applyStackPromotionsForArmy;
  window.averageStackXpForBand = averageStackXpForBand;
  window.xpProgressForDisplay = xpProgressForDisplay;
  window.armyFidForVeterancy = armyFidForVeterancy;
  window.countLevySlots = countLevySlots;
  window.applyAiDrillXpEndOfTurn = applyAiDrillXpEndOfTurn;
})();

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
II.veterancy = Object.assign(II.veterancy || {}, {
  applyPromotions:        window.applyStackPromotionsForArmy,
  averageStackXpForBand:  window.averageStackXpForBand,
  xpProgressForDisplay:   window.xpProgressForDisplay,
  armyFid:                window.armyFidForVeterancy,
  countLevySlots:         window.countLevySlots,
  applyAiDrillEndOfTurn:  window.applyAiDrillXpEndOfTurn,
});
