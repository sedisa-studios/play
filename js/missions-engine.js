// ── 13. MISSIONS ENGINE + UI ────────────────────────────────────────────────

function defaultMissionBuffs() {
  return {
    // existing
    global_income: 0,
    infantry_attack: 0,
    infantry_defense_owned: 0,
    morale_owned: 0,
    morale_global: 0,
    movement_pct: 0,
    // §1 new — permanent passive economy/stability buffs (additive)
    recruit_cost_pct: 0,        // negative = cheaper recruits
    upkeep_pct: 0,              // negative = cheaper upkeep
    building_cost_pct: 0,       // negative = cheaper buildings
    merc_cost_pct: 0,           // negative = cheaper mercs
    romanization_rate_pct: 0,   // positive = faster accrual
    trade_pact_income_flat: 0,  // +Au/turn per active trade pact
    unrest_decay_pct: 0,        // positive = faster natural decay
    war_exhaustion_floor_reduction: 0, // lowers effective WE cap
    envoy_effect_pct: 0,        // positive = envoys win more opinion and loyalty
  };
}

function defaultMissionCounters() {
  return {
    unitsRecruitedTotal: 0,
    espionageActions: 0,
    spyInciteCount: 0,
    spySabotageCount: 0,
    auguriesPerformed: 0,
    favourableOmenWins: 0,
    lastBattleTurn: 0,
    battlesWonByRegion: {},     // { regionId: count }
    navalWins: 0,               // sea battles won (battle-naval.js)
    wallsStormed: 0,            // walled cities taken by assault (recordMissionBattleWin)
    unrestStreak: {},           // { thresholdString: consecutiveTurns }
  };
}

function defaultMissionState() {
  return {
    version: 2,
    byFaction: {},
    buffs: defaultMissionBuffs(),
    unlocks: {},        // §5F mechanic / unit unlocks: { id: true }
    counters: defaultMissionCounters(),
    rewardHistory: [],
  };
}

function ensureMissionState() {
  if (!G.missions || typeof G.missions !== 'object') G.missions = defaultMissionState();
  const d = defaultMissionState();
  G.missions.version = d.version;
  if (!G.missions.byFaction) G.missions.byFaction = {};
  if (!G.missions.buffs) G.missions.buffs = { ...d.buffs };
  for (const [k, v] of Object.entries(d.buffs)) {
    if (typeof G.missions.buffs[k] !== 'number') G.missions.buffs[k] = v;
  }
  if (!G.missions.unlocks || typeof G.missions.unlocks !== 'object') G.missions.unlocks = {};
  // The time-limited missions became charges (events-charges.js, events-v2.md §8): an old save's go
  // quietly; the bundles they granted stay.
  delete G.missions.urgent;
  delete G.missions._urgentSpawnedThisTurn;
  if (!G.missions.counters || typeof G.missions.counters !== 'object') {
    G.missions.counters = defaultMissionCounters();
  }
  for (const [k, v] of Object.entries(d.counters)) {
    const cur = G.missions.counters[k];
    if (typeof v === 'number' && typeof cur !== 'number') G.missions.counters[k] = v;
    if (v && typeof v === 'object' && (!cur || typeof cur !== 'object')) {
      G.missions.counters[k] = Array.isArray(v) ? [] : {};
    }
  }
  // Per-faction: ensure progress + choices sub-objects on every faction slice.
  for (const fid of Object.keys(G.missions.byFaction)) {
    const fs = G.missions.byFaction[fid];
    if (!fs.claimed) fs.claimed = {};
    if (!fs.completedTurn) fs.completedTurn = {};
    if (!fs.progress) fs.progress = {};
    if (!fs.choices) fs.choices = {};
  }
  if (!Array.isArray(G.missions.rewardHistory)) G.missions.rewardHistory = [];
}

/** Single accessor for a mission unlock flag (used by engine consumers). */
window.hasMissionUnlock = function (id) {
  return !!(G.missions && G.missions.unlocks && G.missions.unlocks[id]);
};

// ── Mechanic-unlock economic effects (§5F) ───────────────────────────────────
// One aggregation point. Capstone/branch `unlock_mechanic` rewards set flags in
// G.missions.unlocks; this turns the ones in MISSION_UNLOCK_EFFECTS (missions-data.js) into
// multipliers consumed at the same four sites the Politics ledger uses (income, trade-pact
// payout, recruit cost, merc cost). Combat / unit-roster unlocks (cohors_praetoria,
// companion_cavalry, *_doctrine, *_charge) remain recognized flags via hasMissionUnlock() for a
// future combat pass.
window.missionUnlockEcon = function () {
  const out = { incomeMult: 1, tradePactMult: 1, recruitMult: 1, mercMult: 1 };
  const U = (G && G.missions && G.missions.unlocks) || {};
  if (!U || typeof U !== 'object') return out;
  const sum = { income: 0, tradePact: 0, recruit: 0, merc: 0 };
  Object.keys(MISSION_UNLOCK_EFFECTS).forEach(id => {
    if (!U[id]) return;
    const e = MISSION_UNLOCK_EFFECTS[id];
    Object.keys(sum).forEach(k => { sum[k] += e[k] || 0; });
  });
  out.incomeMult = 1 + Math.min(0.25, sum.income);
  out.tradePactMult = 1 + Math.min(0.45, sum.tradePact);
  out.recruitMult = Math.max(0.6, 1 - sum.recruit);
  out.mercMult = Math.max(0.7, 1 - sum.merc);
  return out;
};

/** Bump a mission counter; safe no-op if state not ready. Used by wire sites. */
window.bumpMissionCounter = function (key, amount) {
  if (!G || !G.missions) return;
  if (!G.missions.counters) G.missions.counters = defaultMissionCounters();
  const c = G.missions.counters;
  if (typeof c[key] !== 'number') c[key] = 0;
  c[key] += (typeof amount === 'number' ? amount : 1);
};

/** Record a player battle win in a specific defender region (for objectives). */
window.recordMissionBattleWin = function (regionId) {
  if (!G || !G.missions) return;
  if (!G.missions.counters) G.missions.counters = defaultMissionCounters();
  const c = G.missions.counters;
  c.lastBattleTurn = G.turn || 0;
  if (!c.battlesWonByRegion) c.battlesWonByRegion = {};
  if (regionId) c.battlesWonByRegion[regionId] = (c.battlesWonByRegion[regionId] || 0) + 1;
  const r = regionId && R(regionId);
  if (r && (r.fort || 0) > 0) c.wallsStormed = (c.wallsStormed || 0) + 1;
};

/** End-turn tick: maintain consecutive-low-unrest streaks for the watched thresholds. */
window.tickMissionCounters = function () {
  if (!G || !G.missions) return;
  ensureMissionState();
  const c = G.missions.counters;
  if (!c.unrestStreak) c.unrestStreak = {};
  [20, 25, 30, 35, 40].forEach(thr => {
    const key = String(thr);
    if ((G.unrest || 0) < thr) c.unrestStreak[key] = (c.unrestStreak[key] || 0) + 1;
    else c.unrestStreak[key] = 0;
  });
};

function missionActiveFaction() {
  // STATE key: the player's progress is stored under the player's owner key.
  return II.utils.playerKey();
}

function missionTreeFaction() {
  // TREE selection: which faction's narrative tree to show — driven by the
  // chosen campaign faction (resolved decision #2 in docs/features/Implemented/missions.md).
  return (typeof playerCampaignFactionId === 'function') ? playerCampaignFactionId() : 'rome';
}

function missionTree() {
  const fid = missionTreeFaction();
  return MISSION_TREES[fid] || null;
}

function missionFactionState(fid) {
  ensureMissionState();
  if (!G.missions.byFaction[fid]) {
    G.missions.byFaction[fid] = { claimed: {}, completedTurn: {}, progress: {}, choices: {} };
  }
  const fs = G.missions.byFaction[fid];
  if (!fs.progress) fs.progress = {};
  if (!fs.choices) fs.choices = {};
  return fs;
}

/** A town is the player's for the missions when they hold it or one of their subjects (client or
 *  vassal) does — as countOwnedProvinces counts it for the win. */
function missionTownHeld(town) {
  if (!town || !town.owner) return false;
  const pk = II.utils.playerKey();
  if (town.owner === pk) return true;
  const s = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[town.owner];
  return !!(s && s.liege === pk);
}

/** A power kneels to you: your vassal (great powers are vassalized at the peace table) — a front's end,
 *  as good as destroying it. */
function missionFactionKneels(fid) {
  const s = fid && G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[fid];
  return !!(s && s.liege === II.utils.playerKey());
}

function isProvinceControlledByRome(provinceId) {
  const cap = typeof provinceCapital === 'function' ? provinceCapital(provinceId) : null;
  return missionTownHeld(cap);
}

function isProvinceFullyControlledByRome(provinceId) {
  const towns = typeof townsInProvince === 'function' ? townsInProvince(provinceId) : [];
  return towns.length > 0 && towns.every(missionTownHeld);
}

function _mkProg(current, target, label) {
  const t = target || 1;
  return { current, target: t, done: current >= t, label: label != null ? label : `${current}/${t}` };
}

function _missionCounters() {
  ensureMissionState();
  return G.missions.counters || defaultMissionCounters();
}

function _playerRegionsSafe() {
  return (typeof playerRegions === 'function') ? playerRegions() : (G.regions || []).filter(r => r.owner === II.utils.playerKey());
}

function _namedGeneral(name) {
  const list = Object.values(G.generals || {});
  return list.find(g => g && g.name === name) || null;
}

/** The player's armies and fleets. */
function _missionPlayerArmies() {
  return Object.values(G.armies || {}).filter(a => a && (!a.faction || a.faction === II.utils.playerKey()));
}
const _missionIsFleet = a => !!((typeof isNavalArmy === 'function') && isNavalArmy(a));

/** Building levels in the player's capital, finished and begun. */
function _missionCapitalLevels() {
  const home = (typeof playerHomeProvinceKey === 'function') ? playerHomeProvinceKey() : null;
  const cap = home && (typeof provinceCapital === 'function') ? provinceCapital(home) : null;
  if (!cap) return 0;
  const built = Object.values(cap.buildings || {}).reduce((s, v) => s + (Number(v) || 0), 0);
  return built + (Array.isArray(cap.construction) ? cap.construction.length : 0);
}

// Evaluate a single objective spec (type + params). Reused by multi_task.
function evalObjectiveSpec(type, p) {
  p = p || {};
  switch (type) {
    // ── Conquest ─────────────────────────────────────────────
    case 'control_provinces_specific': {
      const ids = p.provinceIds || [];
      let owned = 0;
      ids.forEach(pid => { if (isProvinceControlledByRome(pid)) owned++; });
      return _mkProg(owned, ids.length, `${owned}/${ids.length} provinces`);
    }
    case 'control_provinces_any_count': {
      const ids = p.provinceIds || [];
      const need = p.count || ids.length;
      let owned = 0;
      ids.forEach(pid => { if (isProvinceControlledByRome(pid)) owned++; });
      return _mkProg(owned, need, `${owned}/${need} provinces`);
    }
    case 'control_region_city': {
      const owned = missionTownHeld(R(p.regionId)) ? 1 : 0;
      return _mkProg(owned, 1, owned ? 'Controlled' : 'Not controlled');
    }
    case 'control_province_cities_all': {
      const ok = isProvinceFullyControlledByRome(p.provinceId);
      return _mkProg(ok ? 1 : 0, 1, ok ? 'All cities controlled' : 'Control every city in province');
    }
    case 'defeat_faction': {
      const fid = p.factionId;
      const remaining = (typeof countOwnedProvinces === 'function') ? countOwnedProvinces(fid) : 1;
      const done = remaining <= 0;
      return _mkProg(done ? 1 : 0, 1, done ? `${fid} defeated` : `${fid} still holds ${remaining}`);
    }
    case 'field_armies_count': {
      const n = Object.values(G.armies || {}).filter(a => {
        if (!a) return false;
        const h = R(a.homeRegionId);
        return h && h.owner === II.utils.playerKey();
      }).length;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} armies`);
    }

    // ── Economy ──────────────────────────────────────────────
    case 'treasury_threshold': {
      const g = Math.max(0, Math.floor(G.gold || 0));
      return _mkProg(Math.min(g, p.amount || 1), p.amount || 1, `${g}/${p.amount || 0} Au`);
    }
    case 'net_income_threshold': {
      const inc = (typeof calculateTotalIncome === 'function') ? calculateTotalIncome() : 0;
      return _mkProg(Math.min(inc, p.amount || 1), p.amount || 1, `${inc}/${p.amount || 0} Au/turn`);
    }
    case 'trade_pacts_count': {
      const n = II.diplomacy.tradePartners().length;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} trade pacts`);
    }
    case 'markets_count_total': {
      let n = 0;
      _playerRegionsSafe().forEach(r => { if (r.buildings && r.buildings.market) n++; });
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} markets`);
    }

    // ── Military ─────────────────────────────────────────────
    case 'recruit_units_total': {
      const n = _missionCounters().unitsRecruitedTotal || 0;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} recruited`);
    }
    case 'recruit_tier3_count': {
      let n = 0;
      Object.values(G.armies || {}).forEach(a => {
        if (!a || (a.faction && a.faction !== II.utils.playerKey())) return;
        const units = Array.isArray(a.units) ? a.units : [];
        units.forEach(u => { if (u && (u.tier || 1) >= 3) n++; });
      });
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} tier-III units`);
    }
    case 'battles_won_total': {
      const n = (G.stats && G.stats.battlesWon) || 0;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} battles won`);
    }
    case 'battles_won_in_region': {
      const m = _missionCounters().battlesWonByRegion || {};
      const n = m[p.regionId] || 0;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} wins at target`);
    }
    case 'named_general_battles': {
      const g = _namedGeneral(p.name);
      const n = g ? (g.battles || 0) : 0;
      return _mkProg(n, p.count || 1, g ? `${n}/${p.count || 1} battles` : `${p.name} not in service`);
    }
    case 'named_general_level': {
      const g = _namedGeneral(p.name);
      const n = g ? (g.level || 1) : 0;
      return _mkProg(n, p.level || 5, g ? `Lv ${n}/${p.level || 5}` : `${p.name} not in service`);
    }

    // ── Diplomacy ────────────────────────────────────────────
    case 'pacts_active_count': {
      const n = Object.keys(G.aiPacts || {}).length;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} pacts`);
    }
    case 'alliance_with_faction': {
      const pact = (G.aiPacts || {})[p.factionId];
      const ok = !!(pact && pact.type === 'alliance');
      return _mkProg(ok ? 1 : 0, 1, ok ? 'Allied' : 'No alliance');
    }
    case 'relations_threshold_with': {
      const v = (G.aiRel && G.aiRel[p.factionId] != null) ? G.aiRel[p.factionId] : -100;
      const ok = v >= (p.value || 0);
      return _mkProg(ok ? 1 : 0, 1, `${v} / ${p.value || 0}`);
    }
    case 'peace_streak': {
      const last = _missionCounters().lastBattleTurn || 0;
      const streak = Math.max(0, (G.turn || 0) - last);
      return _mkProg(streak, p.count || 1, `${streak}/${p.count || 1} turns of peace`);
    }

    // ── Cultural / Romanization ──────────────────────────────
    case 'romanization_threshold_count': {
      const thr = p.threshold != null ? p.threshold : 70;
      let n = 0;
      // `conquered`: only cities that were not yours by birth (those start at 100).
      _playerRegionsSafe().forEach(r => { if ((r.romanization || 0) >= thr && !(p.conquered && r._romzNative)) n++; });
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} integrated`);
    }
    case 'colonia_count': {
      let n = 0;
      _playerRegionsSafe().forEach(r => { if (r._romzColoniaBonus) n++; });
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} colonia`);
    }

    // ── Infrastructure ───────────────────────────────────────
    case 'build_count_in_capital': {
      const home = (typeof playerHomeProvinceKey === 'function') ? playerHomeProvinceKey() : 'rome';
      const cap = (typeof provinceCapital === 'function') ? provinceCapital(home) : null;
      const has = !!(cap && cap.buildings && cap.buildings[p.building]);
      return _mkProg(has ? 1 : 0, p.count || 1, has ? `${p.building} built` : `Build ${p.building} in capital`);
    }
    case 'roads_built_total': {
      const n = G.roadsBuilt || 0;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} roads`);
    }
    case 'building_total_count': {
      let n = 0;
      _playerRegionsSafe().forEach(r => { if (r.buildings && r.buildings[p.building]) n++; });
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} ${p.building}`);
    }

    // ── Internal ─────────────────────────────────────────────
    case 'unrest_below_for_turns': {
      const thr = p.threshold != null ? p.threshold : 30;
      const streak = (_missionCounters().unrestStreak || {})[String(thr)] || 0;
      return _mkProg(streak, p.count || 1, `${streak}/${p.count || 1} turns < ${thr}`);
    }
    case 'war_exhaustion_below': {
      const ok = (G.warExhaustion || 0) < (p.threshold || 1);
      return _mkProg(ok ? 1 : 0, 1, `WE ${G.warExhaustion || 0} / <${p.threshold || 0}`);
    }
    case 'reduce_region_unrest_below': {
      // No per-region unrest model; approximate with global unrest (urgent use).
      const ok = (G.unrest || 0) < (p.threshold || 30);
      return _mkProg(ok ? 1 : 0, 1, ok ? 'Quelled' : `Unrest ${G.unrest || 0}`);
    }

    // ── Espionage ────────────────────────────────────────────
    case 'espionage_actions_total': {
      const n = _missionCounters().espionageActions || 0;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} operations`);
    }
    case 'incite_count': {
      const n = _missionCounters().spyInciteCount || 0;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} incited`);
    }
    case 'sabotage_count': {
      const n = _missionCounters().spySabotageCount || 0;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} sabotaged`);
    }

    // ── Religious ────────────────────────────────────────────
    case 'favourable_omens_battles_won': {
      const n = _missionCounters().favourableOmenWins || 0;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} blessed wins`);
    }
    case 'auguries_performed': {
      const n = _missionCounters().auguriesPerformed || 0;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} ${II.flavour.t('auguries').toLowerCase()}`);
    }

    // ── City development (city-building.md §6.5 coupling) ─────
    case 'reach_tier_count': {
      // N owned cities at tier >= p.tier ("develop 3 Metropoles").
      const wantTier = p.tier || 3;
      let n = 0;
      _playerRegionsSafe().forEach(r => { if ((r.tier || 1) >= wantTier) n++; });
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1} at Tier ${wantTier}+`);
    }
    case 'city_population_total': {
      let sum = 0;
      _playerRegionsSafe().forEach(r => { sum += Math.floor(r.population || 0); });
      return _mkProg(sum, p.amount || 1, `${sum}/${p.amount || 1} population`);
    }

    // ── The fronts and the deeds (nav-panels slice) ─────────────
    case 'hold_provinces': {
      // A chapter: every city of its land(s) yours.
      const towns = [].concat(...(p.provinceIds || []).map(pid => (typeof townsInProvince === 'function') ? townsInProvince(pid) : []));
      const held = towns.filter(missionTownHeld).length;
      return _mkProg(held, towns.length || 1, `${held}/${towns.length} cities`);
    }
    case 'destroy_faction': {
      // A front's end: the rival holds no town and its capital is yours — or it kneels as your vassal.
      if (missionFactionKneels(p.factionId)) return _mkProg(2, 2, 'Your vassal');
      const left = (G.regions || []).filter(r => r && r.owner === p.factionId && !r.isSea).length;
      const n = (left === 0 ? 1 : 0) + (missionTownHeld(R(p.capitalId)) ? 1 : 0);
      return _mkProg(n, 2, left ? `${left} towns left` : 'No town left');
    }
    case 'general_in_command':
    case 'admiral_in_command': {
      const sea = type === 'admiral_in_command';
      const n = _missionPlayerArmies().filter(a => a.generalId && G.generals && G.generals[a.generalId] && _missionIsFleet(a) === sea).length;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1}`);
    }
    case 'capital_built': {
      // Building begun in the capital since the campaign's first look (its starting Barracks and
      // Market don't count).
      const fState = missionFactionState(missionActiveFaction());
      const now = _missionCapitalLevels();
      if (!fState.base) fState.base = { capital: now };
      const n = Math.max(0, now - fState.base.capital);
      return _mkProg(Math.min(n, p.count || 1), p.count || 1, `${n}/${p.count || 1}`);
    }
    case 'buildings_in_capital': {
      const home = (typeof playerHomeProvinceKey === 'function') ? playerHomeProvinceKey() : null;
      const cap = home && (typeof provinceCapital === 'function') ? provinceCapital(home) : null;
      const list = p.buildings || [];
      const n = list.filter(b => cap && cap.buildings && cap.buildings[b]).length;
      return _mkProg(n, list.length || 1, `${n}/${list.length}`);
    }
    case 'naval_battles_won': {
      const n = _missionCounters().navalWins || 0;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1}`);
    }
    case 'walls_stormed': {
      const n = _missionCounters().wallsStormed || 0;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1}`);
    }
    case 'ports_blockaded': {
      const pk = II.utils.playerKey();
      const n = (typeof regionBlockader !== 'function') ? 0
        : (G.regions || []).filter(r => r && r.owner && r.owner !== pk && !r.isSea && regionBlockader(r) === pk).length;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1}`);
    }
    case 'envoy_at_power': {
      const powers = II.utils.aiGreatPowerKeys();
      const n = Object.values((G.diplomacy && G.diplomacy.envoys) || {}).filter(e => e && e.postedTo && powers.indexOf(e.postedTo) >= 0).length;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1}`);
    }
    case 'clients_count':
    case 'client_stage': {
      // A client of yours — at or past a stage of the ladder (amicus → socius → civitas) when one is named. One you
      // started with (diploSeedClient) is not one won, but a stage it climbs to is reached.
      const pk = II.utils.playerKey(), LADDER = ['amicus', 'socius', 'civitas'];
      const want = type === 'client_stage' ? Math.max(0, LADDER.indexOf(p.stage)) : 0;
      const n = Object.values((G.diplomacy && G.diplomacy.subjects) || {}).filter(s => s && s.liege === pk && s.type === 'client'
        && !(type === 'clients_count' && s.fromStart) && LADDER.indexOf(s.stage || 'amicus') >= want).length;
      return _mkProg(n, p.count || 1, `${n}/${p.count || 1}`);
    }
    case 'general_skills': {
      const best = Object.values(G.generals || {}).filter(g => g && !g.faction).reduce((m, g) => Math.max(m, (g.skills || []).length), 0);
      return _mkProg(Math.min(best, p.count || 1), p.count || 1, `${best}/${p.count || 1} skills`);
    }
    case 'office_aligned': {
      const ok = !!(window.politics && politics.officeAligned && politics.officeAligned());
      return _mkProg(ok ? 1 : 0, 1, ok ? 'Aligned' : 'Not aligned');
    }

    default:
      return { current: 0, target: 1, done: false, label: 'Unknown objective' };
  }
}

function objectiveProgress(node) {
  const obj = node.objective || {};
  if (obj.type === 'multi_task') {
    const tasks = obj.tasks || [];
    const subs = tasks.map(t => {
      const r = evalObjectiveSpec(t.type, t.params);
      return { id: t.id, done: r.done, label: r.label, current: r.current, target: r.target };
    });
    const doneCount = subs.filter(s => s.done).length;
    let done, target, current, label;
    if (obj.mode === 'count') {
      target = obj.countTarget || tasks.length;
      current = doneCount;
      done = doneCount >= target;
      label = `${doneCount}/${target} tasks`;
    } else { // 'all'
      target = tasks.length;
      current = doneCount;
      done = doneCount >= tasks.length;
      label = `${doneCount}/${tasks.length} tasks`;
    }
    return { current, target, done, label, subs };
  }
  return evalObjectiveSpec(obj.type, obj.params);
}

function missionStatus(node, fState) {
  if (fState.claimed[node.id]) return 'completed_claimed';
  const prereqs = node.prereqs || [];
  const prereqOk = prereqs.every(id => !!fState.claimed[id]);
  if (!prereqOk) return 'locked';
  const prog = objectiveProgress(node);
  return prog.done ? 'completable' : 'available';
}

// ── The panel's model ─────────────────────────────────────────────────────────
// A faction's missions as the panel shows them: { root, fronts: [{ id, la, en, chapters }],
// deeds: [{ k, g, list }] } — the tree itself, once an older save has adopted it.
function missionView() {
  const tree = missionTree();
  if (!tree) return null;
  _missionAdopt(tree);
  return { root: tree.root, fronts: tree.fronts, deeds: tree.deeds || [] };
}

/** Every mission of the view, the guidance one first. */
function missionNodes(view) {
  view = view || missionView();
  if (!view) return [];
  return [view.root].concat(...view.fronts.map(f => f.chapters), ...view.deeds.map(g => g.list)).filter(Boolean);
}

/** A save from before a faction's missions were rewritten: what its player already holds or has
 *  done is marked claimed, without rewards — the old missions paid for it; but the first mission, never
 *  claimed, still pays. A new campaign only records the tree. */
function _missionAdopt(tree) {
  const fState = missionFactionState(missionActiveFaction());
  if (fState.treeId === tree.treeId) return;
  const old = Object.keys(fState.claimed).length > 0;
  fState.treeId = tree.treeId;
  if (!old) return;
  let n = 0;
  missionNodes({ root: tree.root, fronts: tree.fronts, deeds: tree.deeds || [] }).forEach(node => {
    if (node === tree.root || fState.claimed[node.id] || !objectiveProgress(node).done) return;
    fState.claimed[node.id] = true;
    fState.completedTurn[node.id] = G.turn || 1;
    n++;
  });
  if (n && typeof log === 'function') log('The missions are renewed: ' + n + ' already done.', 'ev');
}

/** Missions met and not yet claimed — conquests and deeds: the topbar
 *  badge, the panel's tabs, the alert rail. */
function missionClaimable() {
  ensureMissionState();
  const view = missionView();
  const fState = missionFactionState(missionActiveFaction());
  const met = list => list.filter(n => missionStatus(n, fState) === 'completable').length;
  if (!view) return { conquests: 0, deeds: 0 };
  return {
    conquests: met([view.root].concat(...view.fronts.map(f => f.chapters))),
    deeds: met([].concat(...view.deeds.map(g => g.list))),
  };
}

/** What the missions' upkeep buff does to the player's army bill (endturn.js, the forecast, the Realm). */
function missionUpkeepMult() {
  return Math.max(0.5, 1 + missionBuffValue('upkeep_pct'));
}

/** A mission as the panel draws it: 'done' (claimed), 'claim' (met), 'active' (part met), 'open'
 *  (nothing yet) or 'locked' (it waits on another). */
function missionNodeState(node, fState) {
  const st = missionStatus(node, fState || missionFactionState(missionActiveFaction()));
  if (st === 'completed_claimed') return 'done';
  if (st === 'completable') return 'claim';
  if (st === 'locked') return 'locked';
  const p = objectiveProgress(node);
  return (p.current || 0) > 0 && (p.target || 1) > 1 ? 'active' : 'open';
}

function missionBuffValue(key) {
  ensureMissionState();
  return (G.missions.buffs && typeof G.missions.buffs[key] === 'number') ? G.missions.buffs[key] : 0;
}
window.getMissionBuffValue = missionBuffValue;

window.getMissionMovementMultiplier = function () {
  return 1 + missionBuffValue('movement_pct');
};

window.getMissionBattleBuffs = function (regionId) {
  const reg = R(regionId);
  const isOwned = !!(reg && reg.owner === II.utils.playerKey());
  return {
    attackMult: 1 + missionBuffValue('infantry_attack'),
    takeMult: isOwned ? Math.max(0.7, 1 - missionBuffValue('infantry_defense_owned')) : 1,
    moraleBonus: Math.round((missionBuffValue('morale_global') + (isOwned ? missionBuffValue('morale_owned') : 0)) * 100),
  };
};

/** One reward. `from`: the mission's title, which a timed bundle keeps as its source. */
function applyMissionReward(rew, from) {
  const p = rew.params || {};
  if (rew.type === 'gold_flat') {
    actions.gainGold(p.amount || 0, 'mission_reward');
    return;
  }
  if (rew.type === 'unrest_delta') {
    const amt = p.amount || 0;
    if (amt > 0)      actions.addUnrest(amt, 'mission_reward');
    else if (amt < 0) actions.reduceUnrest(-amt, 'mission_reward');
    return;
  }
  if (rew.type === 'war_exhaustion_delta') {
    G.warExhaustion = Math.max(0, Math.min(100, G.warExhaustion + (p.amount || 0)));
    return;
  }
  if (rew.type === 'income_pct_buff') {
    G.missions.buffs[p.key || 'global_income'] += (p.value || 0);
    return;
  }
  if (rew.type === 'battle_stat_buff') {
    G.missions.buffs[p.key || 'infantry_attack'] += (p.value || 0);
    return;
  }
  if (rew.type === 'movement_pct_buff') {
    G.missions.buffs[p.key || 'movement_pct'] += (p.value || 0);
    return;
  }
  if (rew.type === 'spawn_named_general' && typeof createNamedGeneral === 'function') {
    // A land held through a client has no capital of yours to post him to: he comes home.
    if (!createNamedGeneral(p.name, p.provinceId, p.perk || null, p.flags || null)) {
      createNamedGeneral(p.name, playerHomeProvinceKey(), p.perk || null, p.flags || null);
    }
    return;
  }
  if (rew.type === 'upgrade_named_general' && typeof upgradeNamedGeneral === 'function') {
    upgradeNamedGeneral(p.name, p.addLevels || 1);
    return;
  }

  // ── §5 new reward types ───────────────────────────────────────────────────
  // A. Treasury & Economy — additive permanent buff keys
  if (rew.type === 'recruit_cost_pct')      { G.missions.buffs.recruit_cost_pct      += (p.value || 0); return; }
  if (rew.type === 'upkeep_pct')            { G.missions.buffs.upkeep_pct            += (p.value || 0); return; }
  if (rew.type === 'building_cost_pct')     { G.missions.buffs.building_cost_pct     += (p.value || 0); return; }
  if (rew.type === 'merc_cost_pct')         { G.missions.buffs.merc_cost_pct         += (p.value || 0); return; }
  if (rew.type === 'trade_pact_income_flat'){ G.missions.buffs.trade_pact_income_flat += (p.value || 0); return; }

  // C. Stability & Politics
  if (rew.type === 'unrest_decay_pct')                 { G.missions.buffs.unrest_decay_pct += (p.value || 0); return; }
  if (rew.type === 'timed') {   // a bundle for N turns, on the council's ledger (the charges with no card)
    if (window.politicsArcs && politicsArcs.timed) politicsArcs.timed(p.id || 'mission_timed', p.mods || {}, p.turns || 5, p.label, from);
    return;
  }
  if (rew.type === 'war_exhaustion_floor_reduction')   { G.missions.buffs.war_exhaustion_floor_reduction += (p.value || 0); return; }
  if (rew.type === 'relations_delta') {
    if (G.aiRel && G.aiRel[p.factionId] != null) {
      G.aiRel[p.factionId] = Math.max(-100, Math.min(100, G.aiRel[p.factionId] + (p.amount || 0)));
    }
    return;
  }

  // D. Cultural / Romanization
  if (rew.type === 'romanization_rate_pct') { G.missions.buffs.romanization_rate_pct += (p.value || 0); return; }
  if (rew.type === 'romanization_flat_region') {
    if (actions && actions.romanizationDelta) actions.romanizationDelta(p.regionId, p.value || 0, 'mission_reward');
    return;
  }
  if (rew.type === 'free_colonia_in_region') {
    // Free grant — no gold / garrison gating (unlike actions.foundColonia).
    if (actions && actions.grantColonia) actions.grantColonia(p.regionId, 'mission_reward');
    return;
  }

  // B. Military
  if (rew.type === 'unlock_unit') {
    G.missions.unlocks['unit_' + (p.unitId || p.id)] = true;
    return;
  }
  if (rew.type === 'free_recruit_unit') {
    const r = R(p.regionId);
    if (r) {
      const q = p.qty || 2;
      if (p.cls === 'cav')      r.cavalry = (r.cavalry || 0) + q;
      else if (p.cls === 'arc') r.archers = (r.archers || 0) + q;
      else if (p.cls === 'light') r.lightInf = (r.lightInf || 0) + q;
      else r.troops = (r.troops || 0) + q;
    }
    return;
  }
  if (rew.type === 'free_fort_tier_in_region') {
    const r = R(p.regionId);
    if (r) r.fort = Math.max(r.fort || 0, p.tier || 1);
    return;
  }

  // E. Generals / Heroes
  if (rew.type === 'grant_general_perk_slot') {
    // Legacy reward — now grants a free skill pick to the highest-level general.
    const _topGen = Object.values(G.generals || {}).filter(g => g && !g.faction).sort((a,b) => (b.level||1) - (a.level||1))[0];
    if (_topGen) { if (!Array.isArray(_topGen.skills)) _topGen.skills = []; II.generals.grantPick(_topGen); }
    G.missions.unlocks.general_perk_slot = true;
    return;
  }
  if (rew.type === 'grant_dynasty_general' && typeof createNamedGeneral === 'function') {
    // Deterministic dynasty names so name-based objectives (e.g. "Ptolemy
    // reaches level 4") can resolve. Avoids collisions with spawn_named_general.
    const DYN = {
      ptolemaic: 'Ptolemy', mithridatic: 'Pharnaces', barcid: 'Hasdrubal Barca',
      arverni: 'Vercingetorix', antigonid: 'Demetrius', iulii: 'Octavianus',
    };
    let nm = DYN[p.dynastyId];
    if (!nm) nm = (typeof pickRandomGeneralName === 'function') ? pickRandomGeneralName() : ('Heir of ' + (p.dynastyId || 'the House'));
    const home = (typeof playerHomeProvinceKey === 'function') ? playerHomeProvinceKey() : 'rome';
    createNamedGeneral(nm, p.provinceId || home, p.perk || null);
    return;
  }

  // F. Mechanic unlocks
  if (rew.type === 'bloc_influence') {
    const c = G.politics && G.politics.consuls;
    if (c && c.factionId && actions.shiftInfluence) actions.shiftInfluence(c.factionId, p.amount || 0, 'mission_reward');
    return;
  }
  if (rew.type === 'envoy_effect_pct') { G.missions.buffs.envoy_effect_pct += (p.value || 0); return; }
  if (rew.type === 'client_loyalty') {
    if (typeof diploRaiseClientLoyalty === 'function') diploRaiseClientLoyalty(p.amount || 0);
    return;
  }
  if (rew.type === 'unlock_mechanic') {
    G.missions.unlocks[p.id] = true;
    log('New capability unlocked: ' + String(p.id || 'mechanic').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) + '.', 'ev');
    return;
  }
}

function _grantMissionNode(node, fState, branchId) {
  // Base rewards (single / multi headline payoff).
  (node.rewards || []).forEach(rew => applyMissionReward(rew));

  // Multi-task: grant per-task rewards for every completed sub-task.
  if (node.objective && node.objective.type === 'multi_task' && node.taskRewards) {
    const prog = objectiveProgress(node);
    (prog.subs || []).forEach(s => {
      if (s.done && node.taskRewards[s.id]) {
        node.taskRewards[s.id].forEach(rew => applyMissionReward(rew));
      }
    });
  }

  // Branching: apply the chosen branch's rewards, lock the choice.
  if (Array.isArray(node.branches) && branchId) {
    const br = node.branches.find(b => b.id === branchId);
    if (br) {
      (br.rewards || []).forEach(rew => applyMissionReward(rew));
      fState.choices[node.id] = branchId;
    }
  }

  fState.claimed[node.id] = true;
  fState.completedTurn[node.id] = G.turn;
  G.missions.rewardHistory.push({ missionId: node.id, turn: G.turn, branch: branchId || null });
  log('Mission complete: ' + node.latinTitle + ' — ' + node.englishTitle + '.', 'go');
  showMissionRewardPopup(node);
  if (typeof refresh === 'function') refresh();
}

window.claimMissionReward = function (missionId) {
  const tree = missionTree();
  if (!tree) return;
  const fState = missionFactionState(missionActiveFaction());
  const node = missionNodes().find(n => n.id === missionId);
  if (!node) return;
  const status = missionStatus(node, fState);
  if (status !== 'completable') return;
  // Branching missions require a choice — defer to claimMissionWithChoice.
  if (Array.isArray(node.branches) && node.branches.length) {
    if (typeof window.openMissionBranchPicker === 'function') {
      window.openMissionBranchPicker(node);
      return;
    }
    // No picker UI available — default to the first branch.
    _grantMissionNode(node, fState, node.branches[0].id);
    return;
  }
  _grantMissionNode(node, fState, null);
};

window.claimMissionWithChoice = function (missionId, branchId) {
  const tree = missionTree();
  if (!tree) return;
  const fState = missionFactionState(missionActiveFaction());
  const node = missionNodes().find(n => n.id === missionId);
  if (!node) return;
  if (missionStatus(node, fState) !== 'completable') return;
  if (!Array.isArray(node.branches) || !node.branches.find(b => b.id === branchId)) return;
  _grantMissionNode(node, fState, branchId);
};

// Branch picker modal for branching missions (§3c). Opened by
// claimMissionReward when a node has `branches`; calls claimMissionWithChoice.
window.openMissionBranchPicker = function (node) {
  if (!node || !Array.isArray(node.branches)) return;
  let root = document.getElementById('mission-branch-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'mission-branch-root';
    document.body.appendChild(root);
  }
  const cards = node.branches.map(b => {
    const rew = (b.rewards || []).map(r => `<div class="mbp-rew">• ${escapeHtml(missionRewardText(r))}</div>`).join('');
    return `<button type="button" class="mbp-card" data-branch="${escapeHtml(b.id)}">
      <div class="mbp-card-title">${escapeHtml(b.label || b.id)}</div>
      <div class="mbp-card-rewards">${rew || 'No rewards'}</div>
    </button>`;
  }).join('');
  root.innerHTML = `<div class="mbp-overlay" id="mbp-overlay">
    <div class="mbp-card-wrap">
      <div class="mbp-head">${escapeHtml(node.latinTitle)} — choose your path</div>
      <div class="mbp-flavor">${escapeHtml(node.flavor || '')}</div>
      <div class="mbp-choices">${cards}</div>
      <div class="mbp-note">This choice is permanent.</div>
    </div>
  </div>`;
  const close = () => { root.innerHTML = ''; };
  const ov = document.getElementById('mbp-overlay');
  if (ov) ov.addEventListener('click', e => { if (e.target === ov) close(); });
  root.querySelectorAll('.mbp-card').forEach(btn => {
    btn.addEventListener('click', () => {
      const bid = btn.getAttribute('data-branch');
      close();
      claimMissionWithChoice(node.id, bid);
    });
  });
};

// Display-only campaign chapter (no gating in v1) — §4 progression curve.

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
// UI surface (openModal, closeModal, …) attached separately from missions-ui.js,
// which is loaded immediately after this file in index.html.
II.missions = Object.assign(II.missions || {}, {
  // State
  defaultState:      defaultMissionState,
  ensureState:       ensureMissionState,
  treeFaction:       missionTreeFaction,
  // Objectives + rewards
  evalObjective:     evalObjectiveSpec,
  objectiveProgress: objectiveProgress,
  townHeld:          missionTownHeld,
  kneels:            missionFactionKneels,
  applyReward:       applyMissionReward,
  // The panel's model
  view:              missionView,
  nodeState:         missionNodeState,
  nodes:             missionNodes,
  claimable:         missionClaimable,
  upkeepMult:        missionUpkeepMult,
});

