// ── ARMIES · SPECIALS — each people's own unit (docs/features/Implemented/unique-units.md) ─────────────────
//
// A special is a unit record with `special` (its SPECIAL_UNITS id) beside its column's `cls`, so it
// counts as that class wherever a class is counted, and acts as a unit does: it is levied, pays
// upkeep, earns XP and rises I → III, stands in a garrison, and fights. Its stats, body, card and
// traits are its own. In a garrison it is a count per special (region.specials), as a class is.
//
// Sections:
//   1. Lookups               — specialOf, specialById, specialOwner, tier names
//   2. A unit's stats        — unitStats: the one resolver (special · hired · the owner's tree)
//   3. Where it is raised    — the city's own condition, both docks' gates, its price
//   4. Raising it            — into an army, into a city's garrison
//   5. The garrison's        — region.specials: read, add, take; army ⇄ garrison; recall
//   6. Changing hands        — an annexed subject's special becomes the new owner's unit of its class
//   7. The AI                — its levy; its garrison's losses in an auto-resolved battle
//   8. On the field          — the defence's specials in a realtime battle, and what is left of them
//
// Loads after armies.js. Public surface: II.armies.*, II.troopTrees.special.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const TABLE = () => (typeof SPECIAL_UNITS !== 'undefined' ? SPECIAL_UNITS : {});
  const clampTier = t => Math.max(1, Math.min(3, Number(t) || 1));
  const CLASS_KEY = { heavy: 'troops', light: 'lightInf', cav: 'cavalry', arc: 'archers' };

  // ── 1. Lookups ──────────────────────────────────────────────────────────────
  /** A people's special (its owner key's), or null. */
  function specialOf(fid) { return (fid && TABLE()[fid]) || null; }
  function specialById(id) {
    if (!id) return null;
    const T = TABLE();
    for (const k in T) if (T[k].id === id) return T[k];
    return null;
  }
  /** The people a special belongs to (`of`: a second one of theirs, under a key of its own: 218's royal elephants). */
  function specialOwner(id) {
    const T = TABLE();
    for (const k in T) if (T[k].id === id) return T[k].of || k;
    return null;
  }
  const specialOfUnit = u => (u && u.special ? specialById(u.special) : null);
  function tierName(sp, tier) { return ((sp.prefix || [])[clampTier(tier) - 1] || '') + sp.name; }
  function countIn(army, id) { return (army && Array.isArray(army.units) ? army.units : []).filter(u => u && u.special === id).length; }
  /** A unit's figures at full strength: a special's own (three elephants), else every unit's. Healing,
   *  consolidating and the health band read it. */
  function fullFigures(u) {
    const sp = specialOfUnit(u);
    return sp ? sp.figures : ((typeof unitFigureScale === 'function') ? unitFigureScale() : 10);
  }
  /** Its ? on Realm → Army and the faction sheet: its name, a line of history, what it does. */
  function sheetTip(sp) {
    const sh = sp.sheet || {}, e = s => escapeHtml(String(s));
    return '<b>' + e(sp.name) + '</b>' + (sh.history ? '<br><i>' + e(sh.history) + '</i>' : '') + (sh.rows || []).map(r => '<br>· ' + e(r)).join('');
  }

  // ── 2. A unit's stats ───────────────────────────────────────────────────────
  /** A unit record's stats at its tier: a special's own; a hired unit's band edge on its people's
   *  tree; else its owner's tree. `owner` is the army's owner key — never defaulted to the player. */
  function unitStats(u, owner) {
    if (!u) return null;
    const tier = clampTier(u.tier), sp = specialOfUnit(u);
    if (sp) {
      const i = tier - 1, m = (typeof TIER_STAT_MULT !== 'undefined' && TIER_STAT_MULT[i]) || 1, b = sp.stats;
      return {
        tier, name: tierName(sp, tier), special: sp.id,
        hp: Math.round(b.hp * ((typeof SPECIAL_TIER_HP !== 'undefined' && SPECIAL_TIER_HP[i]) || 1)),
        attack: Math.max(1, Math.round(b.attack * m)), defence: Math.round(b.defence * m),
        armour: Math.min(95, Math.round(b.armour * m)), morale: Math.max(5, Math.min(120, Math.round(b.morale * m))),
        charge: Math.round((b.charge || 0) * m),
        upkeep: Math.round(b.upkeep * ((typeof TIER_UPKEEP_MULT !== 'undefined' && TIER_UPKEEP_MULT[i]) || 1)),
        recruitMult: 1, aiRecruitBias: 1, worth: sp.worth != null ? sp.worth : null,
      };
    }
    if (u.isMerc) {
      const base = getUnitStats(u.spriteFaction || owner || 'neutral', u.cls, tier);
      return (u.band && typeof mercUnitStats === 'function') ? mercUnitStats(u.band, u.cls, base) : base;
    }
    return getUnitStats(owner || 'neutral', u.cls, tier);
  }

  // ── 3. Where it is raised ───────────────────────────────────────────────────
  const buildingName = id => (II.flavour && II.flavour.building) ? II.flavour.building(id).name
    : ((typeof BUILDING_CATALOG !== 'undefined' && BUILDING_CATALOG[id] && BUILDING_CATALOG[id].name) || id);
  /** Its gate in state words, as the Realm row shows it: "Stable in Africa", "Barracks + Harbor",
   *  "Archery Range · city tier 4". */
  function gateWords(sp) {
    const rq = (sp && sp.recruit) || {};
    const built = rq.building ? buildingName(rq.building) + (rq.also ? ' + ' + buildingName(rq.also) : '') : '';
    return built + (built && rq.where ? ' in ' : '') + (rq.where || '') + (rq.minTier ? ' · city tier ' + rq.minTier : '');
  }
  /** Why a city of `owner` can't raise its special — '' when it can (the city alone: its owner, its
   *  province, its building, its size). */
  function cityWhy(owner, city) {
    const sp = specialOf(owner);
    if (!sp) return 'none';
    if (!city || city.owner !== owner || city.isSea) return 'not yours';
    const rq = sp.recruit || {};
    if (Array.isArray(rq.provinces) && rq.provinces.indexOf(city.province || city.provinceId) < 0) return 'only in ' + rq.where;
    const needs = id => { const w = buildingName(id); return 'needs ' + (/^[AEIOU]/.test(w) ? 'an ' : 'a ') + w; };
    const b = II.province.workingBuildings(city), lacks = id => II.province.buildingRepairing(city, id) ? buildingName(id) + ' under repair' : needs(id);
    if (rq.building && !(Number(b[rq.building]) > 0)) return lacks(rq.building);
    if (rq.also && !(Number(b[rq.also]) > 0)) return lacks(rq.also);
    if (rq.minTier && (Number(city.tier) || 1) < rq.minTier) return 'city tier ' + rq.minTier;
    return '';
  }
  /** What it costs today: its price under the politics and mission modifiers, as armyLevyCost. */
  function costOf(owner) {
    const sp = specialOf(owner);
    if (!sp) return 0;
    let c = sp.recruit.cost;
    if (window.politics && typeof politics.activeModifiers === 'function') {
      const m = politics.activeModifiers().recruitGoldMult;
      if (typeof m === 'number' && m !== 1) c = Math.round(c * m);
    }
    if (typeof missionUnlockEcon === 'function') {
      const m = missionUnlockEcon().recruitMult;
      if (typeof m === 'number' && m !== 1) c = Math.round(c * m);
    }
    if (typeof getMissionBuffValue === 'function') {
      const b = getMissionBuffValue('recruit_cost_pct') || 0;
      if (b !== 0) c = Math.max(1, Math.round(c * (1 + b)));
    }
    return c;
  }
  const strained = () => typeof treasuryStrain === 'function' && !treasuryStrain(G.gold).canRecruit;
  /** The army dock's gate: the city the army stands in, the army's room, this turn's levies. */
  function armyGate(army) {
    const owner = army && (army.faction || II.utils.playerKey()), sp = specialOf(owner);
    if (!sp) return { ok: false, why: 'none', sp: null, cost: 0 };
    const cost = costOf(owner), rq = sp.recruit;
    let why = cityWhy(owner, R(army.locationId));
    const have = countIn(army, sp.id);
    if (!why && have >= rq.perArmy) why = have + ' of ' + rq.perArmy + ' in this army';
    if (!why) {
      const lv = _ensureArmyRecruitLevyClasses(army);
      if (lv.includes(sp.id)) why = 'levied';
      else if (lv.length >= ARMY_RECRUIT_BRANCHES_PER_TURN) why = lv.length + ' of ' + ARMY_RECRUIT_BRANCHES_PER_TURN + ' this turn';
    }
    if (!why && typeof armyUnitStackCapacityRemaining === 'function' && armyUnitStackCapacityRemaining(army) <= 0) why = 'army full';
    if (!why && strained()) why = 'treasury strained';
    return { ok: !why && G.gold >= cost, why, sp, cost };
  }
  /** The city dock's gate: the city itself, its garrison's room, its recruits this turn. */
  function cityGate(city) {
    const owner = city && city.owner, sp = specialOf(owner);
    if (!sp) return { ok: false, why: 'none', sp: null, cost: 0 };
    const cost = costOf(owner), rq = sp.recruit;
    let why = cityWhy(owner, city);
    const have = garrisonCount(city, sp.id);
    if (!why && have >= rq.perGarrison) why = have + ' of ' + rq.perGarrison + ' here';
    if (!why && typeof regionIsPacifying === 'function' && regionIsPacifying(city)) why = 'locked';
    const used = (G.townRecruits && G.townRecruits[city.id]) || 0;
    if (!why && used >= ARMY_RECRUIT_BRANCHES_PER_TURN) why = used + ' of ' + ARMY_RECRUIT_BRANCHES_PER_TURN + ' this turn';
    if (!why && strained()) why = 'treasury strained';
    return { ok: !why && G.gold >= cost, why, sp, cost };
  }
  /** For Realm → Army: the special, its gate's words, and whether a city of yours can raise it. */
  function realmState(fid) {
    const sp = specialOf(fid);
    if (!sp) return null;
    return { sp, words: gateWords(sp), ok: (G.regions || []).some(r => r.owner === fid && !cityWhy(fid, r)) };
  }

  // ── 4. Raising it ───────────────────────────────────────────────────────────
  const refused = g => II.topbar.hint(g.why ? g.sp.name + ': ' + g.why + '.' : 'Need ' + g.cost + ' Au to raise ' + g.sp.name + '.');
  /** The army dock's Recruit shelf: one into the army, at tier I. */
  function recruitIntoArmy(armyId) {
    const army = G.armies[armyId] || G.armies[String(armyId)];
    if (!army) return false;
    const g = armyGate(army);
    if (!g.sp) return false;
    if (!g.ok) { refused(g); return false; }
    actions.spendGold(g.cost, 'army_recruit');
    addUnitsToArmy(army, g.sp.cls, 1, 1, { special: g.sp.id, figureCount: g.sp.figures });
    _ensureArmyRecruitLevyClasses(army).push(g.sp.id);
    if (typeof bumpMissionCounter === 'function') bumpMissionCounter('unitsRecruitedTotal', 1);
    log(g.sp.name + ' join the army. (' + g.cost + ' Au)', 'go');
    refresh();
    return true;
  }
  /** The city dock's Recruit shelf (pvAct 'recruit_special'): one into the garrison. pvAct refreshes. */
  function recruitIntoCity(cityId) {
    const r = R(cityId);
    if (!r || !II.utils.isPlayerKey(r.owner)) return false;
    const g = cityGate(r);
    if (!g.sp) return false;
    if (!g.ok) { refused(g); return false; }
    actions.spendGold(g.cost, 'recruit_special');
    addToGarrison(r, g.sp.id, 1);
    if (!G.townRecruits) G.townRecruits = {};
    G.townRecruits[r.id] = (G.townRecruits[r.id] || 0) + 1;
    if (typeof bumpMissionCounter === 'function') bumpMissionCounter('unitsRecruitedTotal', 1);
    log(g.sp.name + ' raised in ' + r.name + '. (' + g.cost + ' Au)', 'go');
    return true;
  }

  // ── 5. The garrison's ───────────────────────────────────────────────────────
  /** A city's specials: [{ id, sp, n }] — its own people's only (another's never count). */
  function garrison(r) {
    const out = [];
    if (!r || !r.specials) return out;
    for (const id in r.specials) {
      const sp = specialById(id), n = Number(r.specials[id]) || 0;
      if (sp && n > 0 && specialOwner(id) === r.owner) out.push({ id, sp, n });
    }
    return out;
  }
  function garrisonCount(r, id) { return (r && r.specials && Number(r.specials[id])) || 0; }
  /** Adds up to `n`, as many as its garrison cap allows; returns how many went in. */
  function addToGarrison(r, id, n) {
    const sp = specialById(id);
    if (!r || !sp || !(n > 0)) return 0;
    const have = garrisonCount(r, id), k = Math.max(0, Math.min(n, (sp.recruit.perGarrison || 0) - have));
    if (k > 0) { r.specials = r.specials || {}; r.specials[id] = have + k; }
    return k;
  }
  function takeFromGarrison(r, id, n) {
    const have = garrisonCount(r, id), k = Math.max(0, Math.min(Math.floor(n) || 0, have));
    if (k > 0) { r.specials[id] = have - k; if (!r.specials[id]) delete r.specials[id]; }
    return k;
  }
  /** The transfer dialog's special row (modals.js): `n` moved between an army and a garrison, or
   *  two garrisons — as far as the receiving side has room. A garrison holds no rank: specials go
   *  in and come out at tier I, as every unit does. Returns how many moved. */
  function transfer(mode, srcId, dstId, n) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    if (!n) return 0;
    const say = (k, sp, words) => { if (k) log(sp.name + ' ×' + k + ' ' + words + '.', 'go'); };
    if (mode === 'army_to_city') {
      const army = G.armies[srcId], city = R(dstId), sp = city && specialOf(city.owner);
      if (!army || !sp) return 0;
      let moved = 0;
      (army.units || []).filter(u => u && u.special === sp.id)
        .sort((a, b) => (a.tier || 1) - (b.tier || 1))
        .forEach(u => {
          if (moved >= n || addToGarrison(city, u.special, 1) < 1) return;
          army.units.splice(army.units.indexOf(u), 1);
          moved++;
        });
      if (moved) rebuildLegacyShadowsFromUnits(army);
      say(moved, sp, 'to the ' + city.name + ' garrison');
      return moved;
    }
    if (mode === 'city_to_army') {
      const city = R(srcId), army = G.armies[dstId], sp = city && specialOf(city.owner);
      if (!army || !sp) return 0;
      const room = Math.max(0, Math.min(sp.recruit.perArmy - countIn(army, sp.id),
        typeof armyUnitStackCapacityRemaining === 'function' ? armyUnitStackCapacityRemaining(army) : n));
      const k = takeFromGarrison(city, sp.id, Math.min(n, room));
      if (k) addUnitsToArmy(army, sp.cls, 1, k, { special: sp.id, figureCount: sp.figures });
      say(k, sp, 'join the army from ' + city.name);
      return k;
    }
    if (mode === 'city_to_city') {
      const a = R(srcId), b = R(dstId), sp = a && specialOf(a.owner);
      if (!sp || !b) return 0;
      const k = addToGarrison(b, sp.id, Math.min(n, garrisonCount(a, sp.id)));
      takeFromGarrison(a, sp.id, k);
      say(k, sp, 'to ' + b.name);
      return k;
    }
    return 0;
  }
  /** How many of the army's specials the transfer dialog may move (an army's own people's). */
  function armyTransferable(army) {
    const sp = army && specialOf(army.faction || II.utils.playerKey());
    return sp ? countIn(army, sp.id) : 0;
  }
  /** Recall (armies.js recallArmy): the army's specials join its home garrison up to the cap; the rest
   *  are released. They leave the army's units here, before its classes are counted home. Returns
   *  how many were released. */
  function homeFromArmy(army, home) {
    const units = (army && Array.isArray(army.units) ? army.units : []).filter(u => u && u.special);
    if (!units.length) return 0;
    let released = 0;
    units.forEach(u => {
      const ok = home && specialOwner(u.special) === home.owner && addToGarrison(home, u.special, 1) > 0;
      if (!ok) released++;
    });
    army.units = army.units.filter(u => !(u && u.special));
    rebuildLegacyShadowsFromUnits(army);
    return released;
  }

  // ── 6. Changing hands ───────────────────────────────────────────────────────
  /** An army enrolled into another people (an annexed subject's, diplomacy-subjects.js): each special
   *  not of the new owner's people becomes the new owner's unit of its class, its men a full unit's
   *  share of what was left of it. No people ever holds another's special. Returns how many. */
  function convertForeign(army, newOwner) {
    let n = 0;
    const full = (typeof unitFigureScale === 'function') ? unitFigureScale() : 10;
    (army && Array.isArray(army.units) ? army.units : []).forEach(u => {
      if (!u || !u.special || specialOwner(u.special) === newOwner) return;
      const sp = specialById(u.special), of = sp ? sp.figures : full;
      delete u.special;
      u.figureCount = Math.max(1, Math.round((Number(u.figureCount) || of) / of * full));
      n++;
    });
    if (n && typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(army);
    return n;
  }

  // ── 7. The AI ───────────────────────────────────────────────────────────────
  /** The AI's levy (ai.js _aiReinforceHost), one a call: as its class levies do, it skips the
   *  buildings and where its host stands, but it needs a city of its own in the special's provinces
   *  and of its least tier, room in the host (its doctrine's `identity.special`, else the army cap)
   *  and the gold. */
  function aiRaise(fid, host, reserve) {
    const sp = specialOf(fid);
    if (!sp || !host || II.utils.isPlayerKey(fid)) return false;
    const rq = sp.recruit, doc = II.utils.aiDoctrineFor ? II.utils.aiDoctrineFor(fid) : null;
    const want = Math.min(rq.perArmy, (doc && doc.identity && doc.identity.special != null) ? doc.identity.special : rq.perArmy);
    if (countIn(host, sp.id) >= want) return false;
    if (typeof armyUnitStackCapacityRemaining === 'function' && armyUnitStackCapacityRemaining(host) <= 0) return false;
    const where = r => r.owner === fid && (!Array.isArray(rq.provinces) || rq.provinces.indexOf(r.province || r.provinceId) >= 0)
      && (!rq.minTier || (Number(r.tier) || 1) >= rq.minTier);
    if ((Array.isArray(rq.provinces) || rq.minTier) && !(G.regions || []).some(where)) return false;
    const cost = (typeof _aiRecruitCost === 'function') ? _aiRecruitCost(rq.cost) : rq.cost;
    if (!G.aiGold || (G.aiGold[fid] || 0) - (reserve || 0) < cost) return false;
    G.aiGold[fid] -= cost;
    addUnitsToArmy(host, sp.cls, 1, 1, { special: sp.id, figureCount: sp.figures });
    return true;
  }
  /** An auto-resolved battle's losses (ai.js applyMergedDefenderLosses): the garrison's specials fall
   *  with their class, at the share of it the battle took. `fielded`: the counts the defence fought
   *  with ({ troops, lightInf, cavalry, archers }, the garrison's specials not among them). */
  function garrisonLosses(region, lost, fielded) {
    garrison(region).forEach(({ id, sp, n }) => {
      const key = CLASS_KEY[sp.cls], share = Math.min(1, (Number(lost && lost[key]) || 0) / Math.max(1, (Number(fielded && fielded[key]) || 0) + n));
      const k = Math.min(n, Math.round(n * share));
      if (k) takeFromGarrison(region, id, k);
    });
  }

  // ── 8. On the field ─────────────────────────────────────────────────────────
  /** The defence's armies in a realtime battle (battle.js): a meta per figure — its host unit's (`unitId`, its
   *  tier, the men it has left; a special's body, a band's man his kit and edge) or its garrison's special
   *  (`garrisonSpecial`, tier I, full) — and, per host, those units by class, which leave its class's count: they
   *  fight as themselves, as the attacker's do in its figure list (armies.js buildAttackerFigureList), whose order
   *  they keep: by class, hired men first, low tier first, specials last. */
  function fieldDefence(region, hosts) {
    const figs = [], units = {};
    const CLS = ['heavy', 'light', 'cav', 'arc'], rank = m => CLS.indexOf(m.cls) * 10 + (m.special ? 5 : m.isMerc ? 0 : m.tier);
    (hosts || []).forEach(h => {
      const per = units[h.id] = { heavy: 0, light: 0, cav: 0, arc: 0 }, looks = mercUnitLooks(h);
      // (The player's army on an ally's walls fights as its own people, marked as a hired band is: armies.js buildAttackerFigureList.)
      const side = h.faction || II.utils.playerKey(), own = side === region.owner ? null : { isMerc: true, spriteFaction: side };
      (Array.isArray(h.units) ? h.units : []).forEach(u => {
        if (u && u.isMerc) {
          per[u.cls]++;
          const fc = Number(u.figureCount), n = Math.max(0, Number.isFinite(fc) ? fc : unitFigureScale());
          for (let i = 0; i < n; i++) figs.push({ isMerc: true, spriteFaction: u.spriteFaction || null, look: looks[u.id] || null, band: u.band || null, cls: u.cls, tier: clampTier(u.tier), unitId: u.id });
          return;
        }
        if (!u) return;
        const sp = specialOfUnit(u);
        if (!sp || specialOwner(sp.id) !== h.faction) {   // (a plain unit, or a special not its army's own)
          per[u.cls]++;
          const fc = Number(u.figureCount), n = Math.max(0, Number.isFinite(fc) ? fc : unitFigureScale());
          for (let i = 0; i < n; i++) figs.push(Object.assign({ cls: u.cls, tier: clampTier(u.tier), unitId: u.id }, own));
          return;
        }
        per[u.cls]++;
        const fc = Number(u.figureCount), n = Math.max(0, Math.min(sp.figures, Number.isFinite(fc) ? fc : sp.figures));
        for (let i = 0; i < n; i++) figs.push({ special: sp.id, cls: u.cls, tier: clampTier(u.tier), unitId: u.id });
      });
    });
    figs.sort((p, q) => rank(p) - rank(q));
    garrison(region).forEach(({ id, sp, n }) => {
      for (let k = 0; k < n; k++) {
        for (let i = 0; i < sp.figures; i++) figs.push({ special: id, cls: sp.cls, tier: 1, unitId: 'g' + region.id + ':' + id + ':' + k, garrisonSpecial: id });
      }
    });
    return { figs, units };
  }
  /** After it (battle.js _resolveDefenderHostBattle, before the classes are trimmed): a host's special
   *  or band keeps its men still alive, fled or not — a defender's survivors, as its class's are counted —
   *  or is lost; a garrison keeps a unit for every `figures` of its specials alive, rounded up.
   *  `figs`: those units' figures fought; `region` null: the city fell (captureRegion took them); `map`: the
   *  units thinned to their class's cap (II.battleSpawn.defenceFigures), each man left standing for his share;
   *  `won`: whether its side won (its fled come back if it did; beaten, those who got away — `_withdrew` — are left
   *  too, as battle.js _leftOf counts them: an Advanced battle's beaten side keeps every man alive, and without this
   *  a repulsed host was erased whole). */
  function fieldDefenceBack(figs, hosts, region, map, won) {
    const alive = new Map();
    const worth = f => { const m = map && map[f.parentUnitId]; return !f.alive || (f.routed && !won && !f._withdrew) ? 0 : m ? m.real / m.rendered : 1; };
    figs.forEach(f => alive.set(f.parentUnitId, (alive.get(f.parentUnitId) || 0) + worth(f)));
    (hosts || []).forEach(h => {
      if (!Array.isArray(h.units)) return;
      const before = h.units.length;
      h.units = h.units.filter(u => {
        if (!u || !alive.has(u.id)) return true;
        u.figureCount = Math.ceil(alive.get(u.id) - 1e-6);
        return u.figureCount > 0;
      });
      if (h.units.length !== before) rebuildLegacyShadowsFromUnits(h);
    });
    if (!region) return;
    const left = {};
    figs.forEach(f => { if (f.garrisonSpecial) left[f.garrisonSpecial] = (left[f.garrisonSpecial] || 0) + worth(f); });
    for (const id in left) {
      const sp = specialById(id), have = garrisonCount(region, id), keep = Math.ceil(left[id] / sp.figures);
      if (have > keep) takeFromGarrison(region, id, have - keep);
    }
  }

  window.II = window.II || {};
  II.armies = Object.assign(II.armies || {}, {
    specialOf, specialById, specialOwner, specialOfUnit, specialTierName: tierName, specialTip: sheetTip, armySpecialCount: countIn,
    unitStats, unitFullFigures: fullFigures,
    specialCityWhy: cityWhy, specialGateWords: gateWords, specialCost: costOf,
    specialArmyGate: armyGate, specialCityGate: cityGate, specialRealmState: realmState,
    recruitSpecialIntoArmy: recruitIntoArmy, recruitSpecialIntoCity: recruitIntoCity,
    garrisonSpecials: garrison, garrisonSpecialCount: garrisonCount,
    addGarrisonSpecial: addToGarrison, takeGarrisonSpecial: takeFromGarrison,
    transferSpecials: transfer, armyTransferableSpecials: armyTransferable, specialsHome: homeFromArmy,
    convertForeignSpecials: convertForeign,
    aiRaiseSpecial: aiRaise, garrisonSpecialLosses: garrisonLosses,
    fieldDefenceSpecials: fieldDefence, fieldDefenceSpecialsBack: fieldDefenceBack,
  });
  II.troopTrees = Object.assign(II.troopTrees || {}, { special: specialOf });
})();
