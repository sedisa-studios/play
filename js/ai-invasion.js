// ─────────────────────────────────────────────────────────────────────────────
// ai-invasion.js — the AI's invasions across the sea (naval-v2.md §23). II.aiInvasion.
//
// A great power at war plans one invasion at a time: a host of its own on a coast, a free fleet that can carry it, and an
// enemy coastal town it can't reach overland as quickly as by sea and could take from the sea (the landing's own test,
// _aiFleetAssault's). The fleet beside it, the host boards (its general a passenger, as a player's army boards); not beside
// it, the fleet sails to fetch it and the host waits for it a few turns. Loaded, the fleet sails a zone a turn toward the
// town, round the seas an enemy holds, and lands there (ai.js _aiFleetAssault — the player's town: its defence card,
// live-defence.js). Taken, the men land as a host and campaign on (land()). The town no longer worth it, or out of its
// reach too long, the fleet sails home and puts its host ashore.
// Load order: after ai.js. Called from ai.js (the great powers' turn, _aiFleetsAct, _aiFleetMove, _aiLandingOutcome).
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const RULE = { seaReach: 5, pickupReach: 4, waitTurns: 4, holdOff: 3, margin: 1.15, minShips: 2 };
  const sea = id => typeof isSeaZone === 'function' && isSeaZone(id);
  const men = a => (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0);
  const nameOf = fid => (FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  const foeFleetIn = (fid, z) => Object.values(G.armies || {}).some(a => a && a.faction && a.faction !== fid && isNavalArmy(a)
    && String(a.locationId) === String(z) && (a.ships || []).length && _aiAtWar(fid, a.faction));

  /** Breadth-first over the sea zones from `start` to any of `goals`, round the seas an enemy at war holds (a goal itself
   *  may be held): → { d, step } (step: the first zone on the way; null when start is a goal) | null. */
  function seaRoute(fid, start, goals, reach) {
    start = String(start);
    if (goals.has(start)) return { d: 0, step: null };
    const prev = new Map([[start, null]]), q = [start], depth = new Map([[start, 0]]);
    for (let i = 0; i < q.length; i++) {
      const at = q[i], d = depth.get(at);
      if (d >= reach) continue;
      for (const z of adj(at).filter(sea).map(String)) {
        if (prev.has(z) || (!goals.has(z) && foeFleetIn(fid, z))) continue;
        prev.set(z, at); depth.set(z, d + 1); q.push(z);
        if (goals.has(z)) {
          let step = z;
          while (prev.get(step) !== start) step = prev.get(step);
          return { d: d + 1, step };
        }
      }
    }
    return null;
  }
  /** Marches overland from a town to another, at most `reach` (across straits, as a host goes) — or Infinity. */
  function landDist(from, to, reach) {
    from = String(from); to = String(to);
    if (from === to) return 0;
    const seen = new Set([from]); let ring = [from];
    for (let d = 1; d <= reach; d++) {
      const next = [];
      for (const id of ring) for (const n of adj(id).map(String)) {
        if (seen.has(n) || sea(n)) continue;
        if (n === to) return d;
        seen.add(n); next.push(n);
      }
      ring = next;
    }
    return Infinity;
  }
  // The men a host would land with, as _aiFleetAssault weighs a landing (Pillar E: at their buffed strength).
  function landingView(fid, h, fleet, z) {
    return { id: h.id, owner: fid, faction: fid, generalId: h.generalId || fleet.generalId, locationId: z, homeRegionId: h.homeRegionId,
      troops: h.troops || 0, lightInf: h.lightInf || 0, cavalry: h.cavalry || 0, archers: h.archers || 0, units: h.units || [] };
  }
  /** Could these men take the town, landing from zone z? (_aiFleetAssault's test, with a margin for the voyage.) */
  function canTake(fid, view, t) {
    const ar = _aiAttackRatioForTarget(II.utils.aiDoctrineFor(fid), t) * RULE.margin;
    if (Number(t.fort) > 0) return _aiStormOdds(view, t) >= ar;
    const pow = _aiStatPow(view, fid) * _qbDealK(_aiCombatBoost(fid, typeof armyGeneral === 'function' ? armyGeneral(view) : null));
    return pow >= _aiRegionDefPow(t) * _aiFieldK(view, t) * ar;
  }
  const worth = t => (typeof provinceCapital === 'function' && provinceCapital(t.id) === t ? 2 : 1);   // a province's capital counts double
  const cargoOf = f => (f.units || []).length + men(f);
  const freeFleet = (fid, f) => f && f.faction === fid && isNavalArmy(f) && !f.acted && (f.ships || []).length >= RULE.minShips
    && !cargoOf(f) && !f._invasion && !_aiFleetWorn(f);

  /** How many zones from `start` each sea is (at most `reach`), round the seas an enemy at war holds — those reached but not
   *  passed through. → Map zone → zones. */
  function seaDepths(fid, start, reach) {
    start = String(start);
    const depth = new Map([[start, 0]]), q = [start];
    for (let i = 0; i < q.length; i++) {
      const at = q[i], d = depth.get(at);
      if (d >= reach || (i > 0 && foeFleetIn(fid, at))) continue;
      for (const z of adj(at).filter(sea).map(String)) if (!depth.has(z)) { depth.set(z, d + 1); q.push(z); }
    }
    return depth;
  }
  /** The best town overseas for this host and fleet: { t, z, d } | null. */
  function targetFor(fid, h, fleet, fromZone) {
    let best = null;
    const depth = seaDepths(fid, fromZone, RULE.seaReach);
    for (const t of G.regions) {
      if (!t || t.isSea || !t.owner || t.owner === fid || !_aiAtWar(fid, t.owner)) continue;
      // Carthage keeps off Syracuse while Hiero's arc is open, by sea as by land (opening.js; bug list C14)
      if (typeof openingBlocksAttack === 'function' && openingBlocksAttack(fid, t)) continue;
      if (II.liveDefence && II.liveDefence.busy(t.id)) continue;
      const coast = adj(t.id).map(String).filter(z => sea(z) && depth.has(z));
      if (!coast.length) continue;
      const d = Math.min(...coast.map(z => depth.get(z)));
      if (landDist(h.locationId, t.id, d + 1) <= d + 1) continue;               // as near overland: it marches
      const z = coast.find(c => !foeFleetIn(fid, c)) || coast[0];
      if (!canTake(fid, landingView(fid, h, fleet, z), t)) continue;
      const score = worth(t) * 10 - d;
      if (!best || score > best.score) best = { t, z, d, score };
    }
    return best;
  }

  /** A host boards the fleet beside it, for the town: its units aboard, its general a passenger (as boardFleet). */
  function board(fid, h, fleet, plan) {
    fleet.units = (fleet.units || []).concat(h.units || []);
    if (typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(fleet);
    const gen = typeof armyGeneral === 'function' ? armyGeneral(h) : null;
    if (gen) { fleet.passengerGenerals = (fleet.passengerGenerals || []).concat(gen.id); gen.armyId = fleet.id; }
    fleet._invasion = { target: plan.t.id, from: String(h.locationId), turn: G.turn || 1 };
    delete fleet._pickup;
    fleet.acted = true;
    delete G.armies[h.id];
    if (II.fog.isVisible(fleet._invasion.from)) log(nameOf(fid) + ' embarks an army at ' + (R(fleet._invasion.from) || {}).name + ', bound over the sea.', 'ev', 'world');
    if (typeof markMarkersDirty === 'function') markMarkersDirty();
  }

  /** The great powers' turn, before their hosts act (ai.js): one invasion at a time — board a host whose fleet lies beside
   *  it, or send a free fleet to fetch one. pinned: the hosts the capital keeps home. */
  function plan(fid, pinned) {
    const fleets = Object.values(G.armies || {}).filter(a => a && a.faction === fid && isNavalArmy(a));
    if (fleets.some(f => f._invasion)) return;
    // a fetch under way: board on arrival, or give it up
    const fetch = fleets.find(f => f._pickup);
    if (fetch) {
      const p = fetch._pickup, h = G.armies[p.host];
      if (!h || (G.turn || 1) > p.until) { delete fetch._pickup; if (h) delete h._awaitFleet; return; }
      if (freeFleet(fid, fetch) && adj(h.locationId).map(String).indexOf(String(fetch.locationId)) >= 0) {
        const pl = targetFor(fid, h, fetch, String(fetch.locationId));
        delete h._awaitFleet;
        if (pl && men(h) && (h.units || []).length <= fleetMarineCapacity(fetch)) board(fid, h, fetch, pl);
        else delete fetch._pickup;
      }
      return;
    }
    const hosts = _aiHostsOf(fid).filter(h => !h.acted && !(pinned && pinned.has(h.id)) && men(h) >= 3
      && !((h._consolidateUntilTurn || 0) > (G.turn || 1)) && adj(h.locationId).some(sea));
    let best = null;
    for (const h of hosts) {
      const shore = adj(h.locationId).map(String).filter(sea);
      for (const f of fleets) {
        if (!freeFleet(fid, f) || (h.units || []).length > fleetMarineCapacity(f)) continue;
        const beside = shore.indexOf(String(f.locationId)) >= 0;
        const to = beside ? null : seaRoute(fid, f.locationId, new Set(shore), RULE.pickupReach);
        if (!beside && !to) continue;
        const pl = targetFor(fid, h, f, beside ? String(f.locationId) : shore[0]);
        if (!pl) continue;
        const score = pl.score - (to ? to.d : 0);
        if (!best || score > best.score) best = { h, f, pl, beside, score, zone: beside ? null : shore[0] };
      }
    }
    if (!best) return;
    if (best.beside) { board(fid, best.h, best.f, best.pl); return; }
    best.f._pickup = { host: best.h.id, zone: best.zone, until: (G.turn || 1) + RULE.waitTurns };
    best.h._awaitFleet = { fleet: best.f.id, until: best.f._pickup.until };
  }

  /** A host waiting on its fleet holds where it stands (the great powers' ACT skips it). */
  const waiting = h => !!(h && h._awaitFleet && G.armies[h._awaitFleet.fleet] && (G.turn || 1) <= h._awaitFleet.until);

  /** Its men ashore at a town of their own as a host, their general with them (an invasion's end, or given up). */
  function ashore(fid, fleet, t) {
    if (!cargoOf(fleet)) return null;
    const id = 'army_' + (_nextArmyId++), gid = (fleet.passengerGenerals || [])[0] || null;
    const h = G.armies[id] = { id, troops: 0, lightInf: 0, cavalry: 0, archers: 0, homeRegionId: t.id, locationId: t.id, generalId: gid,
      faction: fid, owner: fid, mercHiredThisTurn: false, units: fleet.units || [], _raisedOnTurn: G.turn || 1, acted: true };
    if (gid && G.generals[gid]) G.generals[gid].armyId = id;
    (fleet.passengerGenerals || []).slice(1).forEach(g => { if (G.generals[g] && G.generals[g].faction) delete G.generals[g]; });
    if (typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(h);
    if (!h.units.length) { ['troops', 'lightInf', 'cavalry', 'archers'].forEach(k => { h[k] = fleet[k] || 0; }); }
    fleet.units = []; fleet.passengerGenerals = [];
    ['troops', 'lightInf', 'cavalry', 'archers'].forEach(k => { fleet[k] = 0; });
    if (typeof rebuildLegacyShadowsFromUnits === 'function') rebuildLegacyShadowsFromUnits(fleet);
    delete fleet._invasion;
    if (typeof markMarkersDirty === 'function') markMarkersDirty();
    return h;
  }

  /** ai.js _aiLandingOutcome, a town taken from the sea: an invasion's men land as a host (and the town's token garrison
   *  stays); a raid's marines (no general aboard) garrison it, as before. → true when it was an invasion. */
  function land(fid, fleet, t) {
    if (!fleet._invasion && !(fleet.passengerGenerals || []).length) return false;
    const h = ashore(fid, fleet, t);
    if (h) h._consolidateUntilTurn = (G.turn || 1) + 1;
    t.troops = Math.max(1, t.troops || 0);
    return true;
  }

  /** ai.js _aiFleetMove, before its blockade: a fleet fetching a host or carrying an invasion goes its own way. → true when
   *  it did (or holds on purpose). */
  function steer(fid, fleet) {
    if (fleet._pickup) {
      const r = seaRoute(fid, fleet.locationId, new Set([fleet._pickup.zone]), RULE.pickupReach + 2);
      if (r && r.step) { fleet.locationId = r.step; fleet.acted = true; }
      return true;
    }
    const inv = fleet._invasion;
    if (!inv) return false;
    // Its men all lost at sea: the invasion is over (bug C26 — ashore() had nothing to land, the mark stayed, and no
    // invasion ever started again). Its generals, with no army left to lead, go; the fleet is a fleet again.
    if (!cargoOf(fleet)) {
      (fleet.passengerGenerals || []).forEach(g => { if (G.generals[g] && G.generals[g].faction) delete G.generals[g]; });
      fleet.passengerGenerals = [];
      delete fleet._invasion;
      return false;
    }
    const t = R(inv.target), from = R(inv.from), turns = (G.turn || 1) - inv.turn;
    const lost = !cargoOf(fleet) || !t || t.owner === fid || !_aiAtWar(fid, t.owner);
    const coast = t ? adj(t.id).map(String).filter(sea) : [];
    // given up: the town no longer an enemy's, or too long at sea — home, and its men ashore at a town of its own beside it
    if (lost || turns > RULE.seaReach + RULE.holdOff) {
      const home = adj(fleet.locationId).map(R).find(r => r && !r.isSea && r.owner === fid);
      if (home) { ashore(fid, fleet, home); fleet.acted = true; return true; }
      const homeSeas = new Set();
      G.regions.forEach(r => { if (r && r.owner === fid && !r.isSea) adj(r.id).filter(sea).forEach(z => homeSeas.add(String(z))); });
      const r = seaRoute(fid, fleet.locationId, homeSeas, 8);
      if (r && r.step) { fleet.locationId = r.step; fleet.acted = true; }
      if (lost) delete inv.target;
      return true;
    }
    if (coast.indexOf(String(fleet.locationId)) >= 0) { fleet.acted = true; return true; }   // off its shore: it waits its chance
    const r = seaRoute(fid, fleet.locationId, new Set(coast), RULE.seaReach + 2);
    if (r && r.step) { fleet.locationId = r.step; fleet.acted = true; }
    return true;
  }

  /** ai.js _aiFleetAssault: the towns it may land on, its own target first. */
  const landingOrder = (fleet, ids) => {
    const tid = fleet._invasion && String(fleet._invasion.target);
    return tid && ids.map(String).indexOf(tid) >= 0 ? [tid].concat(ids.map(String).filter(i => i !== tid)) : ids;
  };

  II.aiInvasion = Object.assign(II.aiInvasion || {}, { plan, waiting, steer, land, landingOrder, seaRoute, landDist, RULE });
})();
