// js/subjects-army.js
// ─────────────────────────────────────────────────────────────────────────────
// subjects-army.js — what a subject's army does (docs/features/Implemented/subjects-at-war.md, bug list D10). II.subjects.
//
// A client fills its army a unit a turn, up to what its land feeds and its rank allows, and defends its own cities;
// that much for every liege's clients, the AI's too. One of yours takes an order besides, given from a city's Subjects
// tab (city-dock-subjects.js): defend a city of yours (its army moves in and fights beside the garrison), or attack an
// enemy's. It marches over its own land, yours and your other subjects'. Beside an enemy city it attacks as any AI host
// does (ai.js _aiHostAttackOrMarch, held to that one city): a storm, a siege, or with others under the same order; too
// weak for it, it stands there, raids the fields (the city's income halved) and joins your own attack
// (armies-support.js). A vassal great power keeps its own brain: its army takes the order, the rest of its hosts go
// for your enemies while you have any it can reach.
// The order: G.diplomacy.subjects[sid].order = { kind: 'attack' | 'defend', at: region id, since: turn, armyId, ready }.
// It ends when the city falls or can't be fought any more, under C.loyalty, when its own land is attacked, and an
// attack after C.attackTurns turns. Numbers: DIPLOMACY_CONSTANTS.subjectArmy.
// Load order: after ai.js and armies-support.js. Public surface: II.subjects.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const C = () => DIPLOMACY_CONSTANTS.subjectArmy;
  const STAGES = ['amicus', 'socius', 'civitas'];
  const MIX = { heavy: 2, light: 1, cav: 1 };      // what a people with no mix of its own raises (data-world.js TRIBE_RECRUIT_MIX)
  // How it fights: as the tribes do (ai.js _AI_TRIBE_DOC), with no leash and nothing taken from its garrisons.
  const DOC = { identity: { garrisonFloor: 99 }, attackRatio: 1.12, goldReserve: 0, counterOnly: false, preferRich: false };
  const FLAGS = { isFriendly: false, isAllied: false, atWar: true, fullWar: false };
  const pk = () => II.utils.playerKey();
  const subs = () => (G.diplomacy && G.diplomacy.subjects) || {};
  const rec = sid => subs()[sid] || null;
  const isMine = sid => { const s = rec(sid); return !!s && II.utils.isPlayerKey(s.liege); };
  const isVassal = sid => { const s = rec(sid); return !!s && s.type === 'vassal'; };
  const loyaltyOf = s => (s.loyalty != null ? s.loyalty : 50);
  const turnNow = () => (G && G.turn) || 1;
  const nameOf = fid => fac(fid).name;
  const ownedBy = sid => G.regions.filter(r => r && !r.isSea && r.owner === sid);
  const unitsOf = a => (Array.isArray(a.units) ? a.units.length : 0);
  const besieged = r => !!(G.sieges && G.sieges[r.id]);
  const near = id => adj(id).filter(n => { const r = R(n); return r && !r.isSea; });

  /** Its rank, 0 to 2. */
  const rank = sid => Math.max(0, STAGES.indexOf((rec(sid) || {}).stage || 'amicus'));
  /** Its army: the one under its order while it stands, else its strongest host on land. */
  function army(sid) {
    const s = rec(sid), a = s && s.order && G.armies[s.order.armyId];
    if (a && a.faction === sid) return a;
    return _aiHostsOf(sid).sort((x, y) => _aiHostTotal(y) - _aiHostTotal(x))[0] || null;
  }
  /** A client's army at full strength, in units: what its land feeds, and more at each rank. */
  function full(sid) {
    const c = C();
    if (isVassal(sid)) return getArmyMaxUnitStacks();   // (its own economy fills it; gold of yours may)
    return Math.min(getArmyMaxUnitStacks(), c.base + ownedBy(sid).reduce((n, r) => n + 1 + (r.tier || 1), 0) + c.rankUnits[rank(sid)]
      + (II.subjects.works ? II.subjects.works(sid, 'barracks') * DIPLOMACY_CONSTANTS.subjectBond.works.barracks : 0));
  }

  // ── the roads it may take ─────────────────────────────────────────────────────────────────────
  /** Land its army may stand on: its own, its liege's, and the liege's other subjects'. */
  function friendly(sid, r) {
    const s = rec(sid);
    if (!s || !r || r.isSea) return false;
    return r.owner === sid || r.owner === s.liege || !!(rec(r.owner) && rec(r.owner).liege === s.liege);
  }
  /** The shortest road over friendly land from `fromId` to a place where test(id) holds: { steps, path } (path from the
   *  first step), or null. */
  function road(sid, fromId, test) {
    if (test(fromId)) return { steps: 0, path: [] };
    const seen = { [fromId]: true };
    let ring = [{ id: fromId, path: [] }];
    while (ring.length) {
      const next = [];
      for (const n of ring) {
        for (const id of near(n.id)) {
          if (seen[id] || !friendly(sid, R(id))) continue;
          seen[id] = true;
          const path = n.path.concat(id);
          if (test(id)) return { steps: path.length, path };
          next.push({ id, path });
        }
      }
      ring = next;
    }
    return null;
  }
  const beside = T => { const s = new Set(near(T.id).map(String)); return id => s.has(String(id)); };
  const at = T => id => String(id) === String(T.id);
  /** Its army's road to its work at T: into a city it defends, to the land beside one it attacks. */
  const roadTo = (sid, a, T) => road(sid, a.locationId, II.utils.isPlayerKey(T.owner) ? at(T) : beside(T));
  /** How far T lies from its land, in provinces (1: next door), or Infinity. */
  function distance(sid, T) {
    let best = Infinity;
    for (const r of ownedBy(sid)) { const w = road(sid, r.id, beside(T)); if (w) best = Math.min(best, w.steps + 1); }
    return best;
  }
  const reach = sid => (isVassal(sid) ? Infinity : C().reach[rank(sid)]);

  // ── what it can do at a city ──────────────────────────────────────────────────────────────────
  /** Exempt from your wars (subjects-bond.js setExempt): its army stays home, is not filled, and fights for no one else. */
  const exempt = sid => !!(rec(sid) || {}).exempt;
  /** Its own land attacked: a city of it besieged, or assaulted last turn. */
  const hard = sid => ownedBy(sid).some(r => besieged(r) || (r._aiAssaultTurn && turnNow() - r._aiAssaultTurn <= 1));
  /** May subject `sid` be sent to T now? { ok, why, kind, steps, path }: why in two or three words. */
  function can(sid, T) {
    const s = rec(sid), no = why => ({ ok: false, why });
    if (!s || !isMine(sid) || !T || T.isSea) return no('no subject');
    const kind = II.utils.isPlayerKey(T.owner) ? 'defend' : 'attack';
    const a = army(sid);
    if (!a) return no('no army');
    if (loyaltyOf(s) < C().loyalty) return no('refuses orders');
    if (exempt(sid)) return no('exempt from war');
    if (kind === 'attack' && !canWage(pk(), T)) return no('not at war');
    if (kind === 'attack' && typeof openingBlocksAttack === 'function' && openingBlocksAttack(sid, T)) return no('not now');
    if (kind === 'attack' && !canWage(sid, T)) return no('under truce');
    const far = distance(sid, T), way = roadTo(sid, a, T);
    if (far === Infinity || !way) return no('no road');
    if (far > reach(sid)) return no('out of range');
    if (hard(sid)) return no('under attack');
    return { ok: true, why: '', kind, steps: way.steps, path: way.path, army: a };
  }
  /** Those under one order to attack T (with `sid`, as if it were), their armies. */
  const pointedAt = (T, sid) => Object.keys(subs()).filter(k => isMine(k) && (k === sid || orderAt(k, T, 'attack'))).map(army).filter(Boolean);
  const orderAt = (sid, T, kind) => { const o = (rec(sid) || {}).order; return !!o && String(o.at) === String(T.id) && (!kind || o.kind === kind); };
  /** What its army (`sid`'s, with those already sent) would do at T, by the AI's own reckoning: { word, tone }. An enemy
   *  city's defence counts only as far as you know it. */
  function outlook(sid, T) {
    const force = II.utils.isPlayerKey(T.owner) ? [army(sid)].filter(Boolean) : pointedAt(T, sid);
    if (!force.length) return { word: 'no army', tone: 'bad' };
    if (II.utils.isPlayerKey(T.owner)) {
      const threat = _topThreatForRegion(T), mine = _regionDefensePower(T), own = force.filter(a => String(a.locationId) !== String(T.id));
      if (!threat) return { word: 'no threat', tone: '' };
      const with_ = mine + own.reduce((n, a) => n + _rawForcePower(a), 0) * (1 + Number(T.fort || 0) * 0.18);
      return with_ >= threat.power ? { word: 'can hold it', tone: 'good' } : { word: 'too few to hold it', tone: 'bad' };
    }
    if (!II.espionage.knows(T)) return { word: 'defence unknown', tone: '' };
    return odds(force, T);
  }
  /** Could its army take T alone, by its own eyes (you may not have scouted it)? */
  const couldTake = (sid, T) => { const a = army(sid); return !!a && odds([a], T).tone === 'good'; };
  function odds(force, T) {
    const view = _aiCombinedHostView(force), bar = DOC.attackRatio;
    if (Number(T.fort) > 0) {
      if (_aiStormOdds(view, T) >= bar) return { word: 'can take it', tone: 'good' };
      return _aiStormOdds(view, T, true) >= bar * SIEGE_RULES.aiStormLateOdds || _aiHungerSiege(force[0], T)
        ? { word: 'can besiege it', tone: 'good' } : { word: 'needs support', tone: 'time' };
    }
    return force.reduce((n, a) => n + _aiHostPower(a), 0) >= _aiRegionDefPow(T) * _aiFieldK(view, T) * bar
      ? { word: 'can take it', tone: 'good' } : { word: 'needs support', tone: 'time' };
  }
  /** What an order to attack costs its loyalty. */
  const price = (sid, T) => (II.utils.isPlayerKey(T.owner) ? 0 : C().attackLoyalty[rank(sid)] || 0);

  /** The order given. → { ok, why }. o.free: at no cost of loyalty (it asked); o.yours: the city is to be yours. */
  function order(sid, regionId, o) {
    const T = R(regionId), c = can(sid, T);
    if (!c.ok) return c;
    const s = rec(sid), cost = o && o.free ? 0 : price(sid, T);
    s.loyalty = Math.max(0, loyaltyOf(s) - cost);
    s.order = { kind: c.kind, at: T.id, since: turnNow(), armyId: c.army.id };
    if (o && o.yours) s.order.yours = true;
    if (c.kind === 'attack') diploSubjectJoinsWar(sid, II.diplomacy.warPartyOf(T.owner));
    log(nameOf(sid) + (c.kind === 'attack' ? ' will attack ' : ' will defend ') + T.name + (cost ? ' (−' + cost + ' loyalty).' : '.'), 'ev', 'diplomacy');
    return c;
  }
  /** The order withdrawn; its army turns home on its next move. why: said in the chronicle, when it ends by itself. */
  function recall(sid, why) {
    const s = rec(sid), o = s && s.order;
    if (!o) return;
    delete s.order;
    if (why) log(nameOf(sid) + ' ' + why + '.', 'wa', 'diplomacy');
  }

  // ── its turn ──────────────────────────────────────────────────────────────────────────────────
  // While one host acts under an order, the one city its side may strike (mayTarget).
  let _only = null;
  let _front = { turn: 0, by: {} };
  /** A vassal's goal while you are at war: the nearest city of your enemies its army can come at; null with none. */
  function front(sid) {
    const s = rec(sid);
    if (!s || s.type !== 'vassal' || !isMine(sid) || s.exempt) return null;
    if (_front.turn !== turnNow()) _front = { turn: turnNow(), by: {} };
    if (sid in _front.by) return _front.by[sid];
    const F = (G.diplomacy && G.diplomacy.factions) || {}, a = army(sid);
    let goal = null;
    const foe = r => { const f = r && !r.isSea && F[II.diplomacy.warPartyOf(r.owner)]; return !!f && f.state === 'war' && canWage(sid, r); };
    if (a && Object.keys(F).some(k => F[k] && F[k].state === 'war')) {
      const w = road(sid, a.locationId, id => near(id).some(n => foe(R(n))));
      if (w) goal = near(w.path.length ? w.path[w.path.length - 1] : a.locationId).map(R).filter(foe).sort((x, y) => _aiRegionDefPow(x) - _aiRegionDefPow(y))[0] || null;
    }
    return (_front.by[sid] = goal);
  }
  /** ai.js _aiCanTargetRegion: may fid strike this city, as the subject it is? Under an order, that city alone; a
   *  vassal of yours with an enemy of yours in reach, your enemies alone. */
  function mayTarget(fid, T) {
    const s = rec(fid);
    if (!s) return true;
    if (s.exempt && isMine(fid)) return false;
    if (_only && _only.sid === fid) return String(T.id) === _only.at;
    if (!front(fid)) return true;
    const f = G.diplomacy.factions[II.diplomacy.warPartyOf(T.owner)];
    return !!f && f.state === 'war';
  }
  /** Two subjects of one liege sent at the same city: they fight for it together (armies-support.js). */
  function together(a, b) {
    const x = rec(a), y = rec(b);
    return !!(x && y && a !== b && x.liege === y.liege && x.order && y.order && x.order.kind === 'attack' && y.order.kind === 'attack'
      && String(x.order.at) === String(y.order.at));
  }

  function march(sid, a, to) {
    const from = R(a.locationId), r = R(to);
    (window._aiReplayQueue || []).push({ type: 'march', fid: sid, fromId: a.locationId, fromName: from && from.name, toId: to, toName: r.name, fx: r.fx, fy: r.fy });
    a.locationId = to;
  }
  /** Why its order can't go on, or '' (said in the chronicle). Over without a word (done): the city is yours or a
   *  subject's now, or no longer yours to defend. */
  function over(sid, s, T) {
    const o = s.order;
    if (!T) return { done: true };
    if (o.kind === 'attack' && (II.utils.isPlayerKey(T.owner) || T.owner === sid || (rec(T.owner) && isMine(T.owner)))) return { done: true };
    if (o.kind === 'defend' && !II.utils.isPlayerKey(T.owner)) return { done: true };
    if (loyaltyOf(s) < C().loyalty) return { why: 'refuses your orders and turns home' };
    if (hard(sid)) return { why: 'turns back to defend its own land' };
    if (o.kind === 'attack' && (!canWage(pk(), T) || !canWage(sid, T))) return { done: true };
    if (o.kind === 'attack' && turnNow() - o.since >= C().attackTurns) return { why: 'gives up on ' + T.name + ' and turns home' };
    return null;
  }
  /** Orders that have nothing left to do end at once, not on the subject's next turn: a city changed hands, a peace was made
   *  (diplomacy.js). */
  function tidy() {
    Object.keys(subs()).forEach(sid => { const s = rec(sid); if (s && s.order && isMine(sid) && (over(sid, s, R(s.order.at)) || {}).done) recall(sid); });
  }
  /** Its army at its order: the road, then its work there. doc, flags: how it fights (a vassal's own). */
  function obey(sid, s, a, doc, flags) {
    const T = R(s.order.at), o = s.order;
    a.acted = false;
    a._aiMovedTurn = turnNow();
    const way = roadTo(sid, a, T);
    if (!way) { recall(sid, 'finds no road to ' + T.name); return; }
    if (way.steps) { march(sid, a, way.path[0]); if (o.kind === 'defend' || way.steps > 1) return; o.ready = turnNow(); return; }
    if (o.kind === 'defend') return;
    if (!o.ready) o.ready = turnNow();
    const before = _aiHostTotal(a), was = T.owner;
    _only = { sid, at: String(T.id) };
    try { _aiHostAttackOrMarch(sid, a, doc, flags, T); } finally { _only = null; }
    if (T.owner === sid) {
      log(nameOf(sid) + ' takes ' + T.name + (o.yours ? ' for you.' : '.'), 'go', 'diplomacy');
      recall(sid);
      if (o.yours) { actions.captureRegion(T.id, pk()); queuePlayerSettlement(T.id, was); }   // as agreed: yours to settle
    }
    else if (!G.armies[a.id] || _aiHostTotal(a) < before) log(nameOf(sid) + ' is beaten back from ' + T.name + '.', 'wa', 'diplomacy');
    else T._raidedTurn = turnNow();                  // it holds before the city, its fields stripped (raided)
    if (G.armies[a.id]) a.acted = false;             // free to join your own attack
  }
  /** Under no order: home, and there to the city of its land most in need; a siege it can lift, lifted. */
  function home(sid, owned, a) {
    a.acted = false;
    a._aiMovedTurn = turnNow();
    if (II.generals.armyHeals(a) || II.siege.aiRelieve(sid, a)) return;
    const on = R(a.locationId);
    if (on && on.owner === sid && a._consolidateUntilTurn && turnNow() < a._consolidateUntilTurn) return;
    const need = r => {
      if (besieged(r)) return 0;                     // (shut: its relief is aiRelieve's)
      let strongest = 0;
      near(r.id).forEach(id => { const n = R(id); if (_aiMenace(sid, n)) strongest = Math.max(strongest, _aiRegionDefPow(Number(n.fort) > 0 ? Object.assign({}, n, { fort: 0 }) : n)); });
      return strongest - _aiRegionPow(r);
    };
    const anchor = _aiTribeAnchor(sid, owned);
    let goal = anchor, most = 0;
    owned.forEach(r => { const n = need(r) * (String(r.id) === String(a.locationId) ? 1.25 : 1); if (n > most) { most = n; goal = r; } });   // (it stays rather than pace between two)
    if (!goal || String(goal.id) === String(a.locationId) || (on && besieged(on))) return;
    const way = road(sid, a.locationId, at(goal)) || road(sid, a.locationId, id => R(id).owner === sid);
    if (way && way.steps) march(sid, a, way.path[0]);
    else if (!way && on && on.owner !== sid) sendHome(sid);       // cut off on land no longer friendly
  }
  /** A unit a turn, until its army is full; a new one raised where none is left. */
  function fill(sid, owned) {
    const open = owned.filter(r => !besieged(r) && !(typeof regionIsPacifying === 'function' && regionIsPacifying(r)));
    if (!open.length) return;
    let a = army(sid);
    if (!a) {
      const s = rec(sid), seat = _aiTribeAnchor(sid, owned), r = open.indexOf(seat) >= 0 ? seat : open[0];
      if (!s.raiseAt) { s.raiseAt = turnNow() + C().raiseAfter; return; }
      if (turnNow() < s.raiseAt) return;
      delete s.raiseAt;
      const gen = createAiGeneralAt(r.id, sid), id = 'army_' + (_nextArmyId++);
      a = G.armies[id] = { id, troops: 0, lightInf: 0, cavalry: 0, archers: 0, homeRegionId: r.id, locationId: r.id, generalId: gen ? gen.id : null,
        faction: sid, owner: sid, mercHiredThisTurn: false, units: [], _raisedOnTurn: turnNow(), acted: false };
      if (gen) gen.armyId = id;
    }
    const here = R(a.locationId);
    if (!friendly(sid, here) || besieged(here) || unitsOf(a) >= full(sid)) return;
    raise(sid, a, 1);
  }
  /** n more units of its people's mix, at its rank's tier. */
  function raise(sid, a, n) {
    const mix = TRIBE_RECRUIT_MIX[(FACTION_DATA[sid] || {}).culture] || MIX, have = cls => a.units.filter(u => u && u.cls === cls).length;
    for (let i = 0; i < n; i++) {
      const cls = Object.keys(mix).sort((x, y) => (have(x) + 1) / mix[x] - (have(y) + 1) / mix[y])[0];
      addUnitsToArmy(a, cls, isMine(sid) ? rank(sid) + 1 : 1, 1);
    }
  }
  /** ai.js _aiTribeBrain: a client's whole turn. */
  function clientTurn(sid, owned) {
    const s = rec(sid);
    if (!s) return;
    if (!s.exempt) fill(sid, owned);
    if (s.order) { const end = isMine(sid) ? over(sid, s, R(s.order.at)) : { done: true }; if (end) recall(sid, end.why); }
    const main = army(sid);
    if (main) { if (s.order) obey(sid, s, main, DOC, FLAGS); else home(sid, owned, main); }
    _aiHostsOf(sid).forEach(a => { if (a !== main) home(sid, owned, a); });
    _aiPruneHosts(sid);
  }
  /** ai.js aiFactionBrain, before its hosts act: a vassal's army at its order. → its id, taken from the others; or null. */
  function vassalTurn(sid, doc, flags) {
    const s = rec(sid);
    if (!s || !s.order || !isMine(sid)) return null;
    const end = over(sid, s, R(s.order.at)), a = army(sid);
    if (end || !a) { recall(sid, end && end.why); return null; }
    if (II.generals.armyHeals(a)) return a.id;
    obey(sid, s, a, Object.assign({}, DOC, { identity: doc.identity || DOC.identity }), flags);
    return a.id;
  }

  // ── what others ask of it ─────────────────────────────────────────────────────────────────────
  /** The armies of its subjects standing in a liege's city: they defend it with its own (ai.js effectiveDefender). */
  const guests = T => Object.values(G.armies || {}).filter(a => a && String(a.locationId) === String(T.id) && a.faction && a.faction !== T.owner
    && rec(a.faction) && rec(a.faction).liege === T.owner && _aiHostTotal(a) > 0);
  /** Its fields stripped by an army standing before it: half its income (the AI's, ai-strategy.js and ai.js). */
  const raided = r => !!r._raidedTurn && turnNow() - r._raidedTurn <= 1;
  /** No longer your subject (released, risen): its armies on others' land are home again. */
  function sendHome(sid) {
    const seat = _aiTribeAnchor(sid, ownedBy(sid)) || ownedBy(sid)[0];
    if (!seat) return;
    _aiHostsOf(sid).forEach(a => { const r = R(a.locationId); if (r && r.owner !== sid) { a.locationId = seat.id; a.homeRegionId = seat.id; } });
  }
  /** Those under an order of yours to attack this city whose army stands beside it: ids of armies (army-orders.js: in
   *  from the start). */
  const readyAt = T => Object.keys(subs()).filter(k => isMine(k) && orderAt(k, T, 'attack')).map(army).filter(a => a && beside(T)(a.locationId));

  /** What an army of a subject of yours is doing, in a few words ('' for anyone else's): its dock card's. */
  function doing(a) {
    const s = a && a.faction && isMine(a.faction) ? rec(a.faction) : null, o = s && s.order;
    if (!s) return '';
    const T = o && String(o.armyId) === String(a.id) && R(o.at);
    return T ? (o.kind === 'attack' ? 'Attacking ' : 'Defending ') + T.name : s.exempt ? 'Exempt from war' : 'Defending its land';
  }

  // ── the alerts (alert-rail.js) ────────────────────────────────────────────────────────────────
  /** In position: its army beside the city it is to attack, waiting for yours. [{ sid, T }] */
  const waiting = () => Object.keys(subs()).filter(k => isMine(k) && rec(k).order && rec(k).order.kind === 'attack' && rec(k).order.ready)
    .map(k => ({ sid: k, T: R(rec(k).order.at), a: army(k) })).filter(x => x.T && x.a && beside(x.T)(x.a.locationId) && canWage(pk(), x.T));
  const warKey = () => diploWarsOf(pk()).map(w => w.id).sort().join(',');
  let _idle = { key: '', list: [] };
  /** While you are at war: your clients with no order that could attack a city of your enemies, until looked at once in
   *  this war. [sid] */
  function idle() {
    const wars = warKey();
    if (!wars) return [];
    const F = G.diplomacy.factions, ids = Object.keys(subs()).filter(k => isMine(k) && !isVassal(k) && !exempt(k) && !rec(k).order && rec(k).seenWar !== wars);
    const key = turnNow() + '|' + wars + '|' + ids.map(k => k + Math.round(loyaltyOf(rec(k))) + rank(k) + ((army(k) || {}).locationId || '')).join();
    if (_idle.key !== key) {
      const foes = G.regions.filter(r => { const f = r && !r.isSea && F[II.diplomacy.warPartyOf(r.owner)]; return !!f && f.state === 'war'; });
      _idle = { key, list: ids.filter(k => foes.some(T => can(k, T).ok)) };
    }
    return _idle.list.filter(k => rec(k) && !rec(k).order && rec(k).seenWar !== wars);
  }
  const seen = sid => { if (rec(sid)) rec(sid).seenWar = warKey(); };
  /** Your subjects' cities besieged, or with an army of your enemies' beside them you have seen that could take them. */
  function attacked() {
    const F = (G.diplomacy && G.diplomacy.factions) || {};
    const foe = a => a && a.faction && F[a.faction] && F[a.faction].state === 'war' && !(typeof isNavalArmy === 'function' && isNavalArmy(a));
    const hostsNear = r => Object.values(G.armies || {}).filter(a => foe(a) && beside(r)(a.locationId) && II.espionage.isHostScouted(a));
    return G.regions.filter(r => r && !r.isSea && rec(r.owner) && isMine(r.owner)
      && ((besieged(r) && !isFriendlySiege(r)) || hostsNear(r).some(a => _aiHostPower(a) > _aiRegionDefPow(r))));
  }
  const isFriendlySiege = r => { const a = G.armies[(G.sieges[r.id] || {}).armyId]; return !a || (a.faction && rec(a.faction) && isMine(a.faction)); };

  II.subjects = Object.assign(II.subjects || {}, { rank, army, full, units: unitsOf, friendly, road, roadTo, distance, reach, can, outlook, price, order, recall, orderAt, raise, couldTake,
    front, mayTarget, together, clientTurn, vassalTurn, guests, raided, sendHome, readyAt, doing, waiting, idle, seen, attacked, tidy });
})();

;
// js/subjects-bond.js
// ─────────────────────────────────────────────────────────────────────────────
// subjects-bond.js — what a subject is worth to you, and what keeps it (docs/features/Implemented/subjects-at-war.md). II.subjects.
//
// Its tribute (a share of what its cities earn, by its rank; a switch, Low / Normal / High, that moves its loyalty too;
// twice as much while it is exempt from war; nothing under the loyalty line), its loyalty a turn and why (the one sum:
// diplomacy.js's tick applies it, the Clients page shows it), what you raise in its cities (Market, Barracks, Temple:
// real buildings, yours on admission), its army armed for gold, a city of yours granted to it, those who would rise
// with it, and what admitting it brings beside conquering it. The subject's record: G.diplomacy.subjects[sid]
// { tax, exempt, works: { regionId: [building, …] } } — all optional, an old save has none.
// Numbers: DIPLOMACY_CONSTANTS.subjectBond. Load order: after subjects-army.js. Public surface: II.subjects.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const C = () => DIPLOMACY_CONSTANTS.subjectBond;
  const A = II.subjects;                                    // its army (subjects-army.js)
  const pk = () => II.utils.playerKey();
  const rec = sid => (G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[sid]) || null;
  const isMine = sid => { const s = rec(sid); return !!s && II.utils.isPlayerKey(s.liege); };
  const loyaltyOf = sid => { const s = rec(sid); return s && s.loyalty != null ? s.loyalty : 50; };
  const turnNow = () => (G && G.turn) || 1;
  const nameOf = fid => fac(fid).name;
  const cities = sid => G.regions.filter(r => r && !r.isSea && r.owner === sid);
  const low = sid => loyaltyOf(sid) < DIPLOMACY_CONSTANTS.subjectArmy.loyalty;
  const shift = (sid, n) => { const s = rec(sid); if (s) s.loyalty = Math.max(0, Math.min(100, loyaltyOf(sid) + n)); };

  // ── what you raised in its cities ─────────────────────────────────────────────────────────────
  const WORKS = ['market', 'barracks', 'temple'];
  /** How many of a building you raised for it still stand in its hands. */
  const works = (sid, id) => { const w = (rec(sid) || {}).works; return w ? cities(sid).filter(r => (w[r.id] || []).indexOf(id) >= 0).length : 0; };
  /** What can be raised in city r of subject sid: [{ id, name, cost, ok, why }]. */
  function buildable(sid, r) {
    return WORKS.map(id => {
      const cost = effectiveBuildCost(r, BUILDING_CATALOG[id].tiers[0].cost), built = buildingLevel(r, id) > 0;
      const why = built ? 'Already built' : low(sid) ? 'Refused below ' + DIPLOMACY_CONSTANTS.subjectArmy.loyalty + ' loyalty' : G.sieges && G.sieges[r.id] ? 'Under siege' : '';
      return { id, name: II.flavour.building(id).name, cost, built, ok: !why && G.gold >= cost, why };
    });
  }
  function build(sid, regionId, id) {
    const r = R(regionId), s = rec(sid), b = r && s && isMine(sid) && r.owner === sid && buildable(sid, r).find(x => x.id === id);
    if (!b || !b.ok) return { ok: false, why: b ? b.why || 'Need ' + b.cost + ' Au' : 'Not your subject' };
    actions.spendGold(b.cost, 'subject_building');
    if (!r.buildings) r.buildings = {};
    r.buildings[id] = 1;
    s.works = s.works || {};
    s.works[r.id] = (s.works[r.id] || []).concat(id);
    log('You raise a ' + b.name + ' in ' + r.name + ' for ' + nameOf(sid) + ' (−' + b.cost + ' Au).', 'ev', 'diplomacy');
    return { ok: true };
  }

  // ── tribute ───────────────────────────────────────────────────────────────────────────────────
  const TAX = ['low', 'normal', 'high'];
  const tax = sid => { const t = (rec(sid) || {}).tax; return TAX.indexOf(t) >= 0 ? t : 'normal'; };
  const exempt = sid => !!(rec(sid) || {}).exempt;
  /** What its cities earn a turn, as the AI's books have it (ai-strategy.js). */
  const earns = sid => { const once = new Set(); return cities(sid).reduce((n, r) => n + _aiRegionIncome(r, once), 0); };
  /** Its tribute a turn. o.tax, o.rank: as if it stood so. An AI power's subjects pay the first rank's share. */
  function tribute(sid, o) {
    const s = rec(sid), c = C();
    if (!s) return 0;
    const mine = isMine(sid);
    if ((mine && low(sid)) || (s.noTributeUntil && turnNow() < s.noTributeUntil)) return 0;   // (forgiven: events-subjects.js)
    const at = o && o.rank != null ? o.rank : mine ? A.rank(sid) : 0, t = c.tax[(o && o.tax) || (mine ? tax(sid) : 'normal')];
    const relief = s._tributeReliefUntil && turnNow() < s._tributeReliefUntil ? 0.5 : 1;      // a vassal's petition granted
    const sum = (earns(sid) * c.tribute[s.type === 'vassal' ? 'vassal' : 'client'][at] + works(sid, 'market') * c.works.market) * t.k * relief;
    return Math.round(sum) * (mine && exempt(sid) ? c.exemptMult : 1);
  }
  function setTax(sid, t) {
    const s = rec(sid);
    if (!s || !isMine(sid) || TAX.indexOf(t) < 0) return { ok: false };
    if (t === 'normal') delete s.tax; else s.tax = t;
    return { ok: true };
  }
  /** Exempt from war: its army stays home and is not filled, and its tribute doubles; called back, it resents it. */
  function setExempt(sid, on) {
    const s = rec(sid);
    if (!s || !isMine(sid) || !!s.exempt === !!on) return { ok: false };
    if (on) {
      if (low(sid)) return { ok: false, why: 'refuses orders' };
      A.recall(sid);
      s.exempt = true;
      log(nameOf(sid) + ' is exempt from your wars, and pays double tribute.', 'ev', 'diplomacy');
    } else {
      delete s.exempt;
      shift(sid, -C().exemptBack);
      log(nameOf(sid) + ' is called back to your wars (−' + C().exemptBack + ' loyalty).', 'ev', 'diplomacy');
    }
    return { ok: true };
  }

  // ── loyalty ───────────────────────────────────────────────────────────────────────────────────
  const envoyAt = sid => Object.values((G.diplomacy && G.diplomacy.envoys) || {}).find(e => e && e.postedTo === sid) || null;
  /** What an envoy with it is worth a turn (diplomacy-subjects.js diploEnvoyTick applies it). */
  const envoyWorth = sid => II.diplomacy.envoyRates()[(rec(sid) || {}).stage !== 'civitas' ? 'climbing' : 'settled'];
  /** Your subjects' strength together beside yours, clients and vassals each with their own kind: a great power under you
   *  does not make the small peoples bold. */
  function strengthShare(kind) {
    const all = diploSubjectsOf(pk()).filter(f => rec(f).type === kind).reduce((n, f) => n + _diploStr(f), 0);
    return all / Math.max(1, _diploStr(pk()));
  }
  /** Its loyalty a turn, reason by reason: [{ id, word, n, fixed }]. The fixed ones are always there, 0 when they count
   *  for nothing (the page never grows a row at a click); the envoy's is applied by its own tick. */
  function reasons(sid) {
    const s = rec(sid), out = [];
    if (!s) return out;
    const add = (id, word, n, fixed) => { if (n || fixed) out.push({ id, word, n, fixed: !!fixed }); };
    const atWar = Object.values(G.diplomacy.factions).some(f => f && f.state === 'war');
    add('peace', 'Peace', !atWar && (G.unrest || 0) < 50 ? 2 : 0, true);
    const under = _diploCountRegions(pk()) > _diploCountRegions(sid) * 2;        // dwarfed by you: less as its rank grows
    add('under', 'Subjugation', under ? (_dc('dwarfPenaltyByStage', {})[s.stage || 'amicus'] || -3) : 0, true);
    add('envoy', 'Envoy', envoyAt(sid) ? envoyWorth(sid) : 0, true);
    const share = strengthShare(s.type);
    add('strength', 'Strength of subjects', C().strength.reduce((n, [from, v]) => (share >= from ? v : n), 0), true);
    add('tax', 'Tribute', low(sid) ? 0 : C().tax[tax(sid)].loyalty, true);
    add('temple', 'Temples', works(sid, 'temple') * C().works.temple);
    (s.ties || []).forEach(t => add('tie_' + t.id, t.name, !t.until || turnNow() < t.until ? t.n : 0));   // a marriage, a rival's silver (events-subjects.js)
    add('weary', 'War exhaustion', (G.warExhaustion || 0) > 30 ? -1 : 0);
    const pr = window.politics && politics.principateLoyalty ? politics.principateLoyalty(sid) : null;   // the Principate of Gaul
    add('principate', 'Principate', pr ? pr.add : 0);
    const f = G.diplomacy.factions[sid];
    add('opinion', 'Opinion of you', s.type === 'vassal' && f ? Math.round((f.opinion || 0) / 20) : 0);
    return out;
  }
  const perTurn = sid => reasons(sid).reduce((n, r) => n + r.n, 0);
  /** Those who would rise with it: your other subjects of the first rank under the line, when it stands there itself. */
  const wouldRise = sid => isMine(sid) && low(sid) && A.rank(sid) === 0 && !held(sid);
  /** Turns it cannot revolt yet: its ruler's son is at your court (events-subjects.js). */
  const held = sid => Math.max(0, ((rec(sid) || {}).hostageUntil || 0) - turnNow());
  const riseWith = sid => (wouldRise(sid) ? diploSubjectsOf(pk()).filter(f => f !== sid && wouldRise(f)) : []);
  /** Turns left before it loses its rank, or 0 when it stands firm. */
  function slipping(sid) {
    const s = rec(sid);
    if (!s || !isMine(sid) || A.rank(sid) === 0 || loyaltyOf(sid) >= _dc('sociusLoyalty', 60)) return 0;
    return Math.max(1, _dc('stageDemotionGrace', 3) - (s.belowFloorTurns || 0));
  }

  // ── its army, armed for gold ──────────────────────────────────────────────────────────────────
  /** { n, cost, ok, why }: how many units your gold would add now. */
  function canArm(sid) {
    const a = A.army(sid), c = C(), have = a ? A.units(a) : 0, n = Math.min(c.armMax, A.full(sid) - have);
    const on = a && R(a.locationId);
    const why = n <= 0 ? 'At full strength' : !a ? 'No army' : G.sieges && G.sieges[a.locationId] ? 'Under siege' : !A.friendly(sid, on) ? 'Too far away' : '';
    return { n: Math.max(0, n), cost: Math.max(1, n) * c.armPrice, ok: !why && G.gold >= Math.max(1, n) * c.armPrice, why };
  }
  function arm(sid) {
    const c = canArm(sid);
    if (!isMine(sid) || !c.ok) return { ok: false, why: c.why || 'Need ' + c.cost + ' Au' };
    actions.spendGold(c.cost, 'arm_subject');
    A.raise(sid, A.army(sid), c.n);
    log('You arm ' + c.n + (c.n === 1 ? ' unit' : ' units') + ' of ' + nameOf(sid) + ' (−' + c.cost + ' Au).', 'ev', 'diplomacy');
    return { ok: true };
  }

  // ── a city of yours granted ───────────────────────────────────────────────────────────────────
  /** May this city of yours go to it? Not your seat nor your last, not besieged; beside its land, or its own people's. */
  function canGrant(sid, T) {
    if (!T || T.isSea || !II.utils.isPlayerKey(T.owner) || !isMine(sid)) return false;
    if (factionCapitalRegion(pk()) === T || cities(pk()).length < 2 || T._settlementPending || (G.sieges && G.sieges[T.id])) return false;
    return nativeIndependentOwnerForRegion(T) === sid || adj(T.id).some(id => { const n = R(id); return n && !n.isSea && n.owner === sid; });
  }
  const grantable = sid => cities(pk()).filter(T => canGrant(sid, T));
  /** The city to its subject, its garrison with it. prize: a city just taken with its help, with no garrison yet. thanks: the
   *  loyalty it brings, when not a grant's (its old town given back). */
  function grant(sid, regionId, prize, thanks) {
    const T = R(regionId);
    if (!prize && !canGrant(sid, T)) return { ok: false, why: 'That city cannot be granted' };
    actions.captureRegion(T.id, sid, { given: true });
    T.resistance = 0;
    if (prize) { T.troops = 1; T.lightInf = 2; T.cavalry = 0; T.archers = 0; }
    const n = thanks || C().grantLoyalty;
    shift(sid, n);
    if (typeof markIncomeDirty === 'function') markIncomeDirty();
    if (typeof syncTownOwnership === 'function') syncTownOwnership();
    log(T.name + ' is granted to ' + nameOf(sid) + ' (+' + n + ' loyalty).', 'ev', 'diplomacy');
    return { ok: true };
  }
  /** A city taken with a subject's army in the fight and kept: it expected a share. */
  function prizeKept(sids) { (sids || []).filter(isMine).forEach(f => shift(f, -C().prizeKept)); }

  // ── admission ─────────────────────────────────────────────────────────────────────────────────
  /** May it be admitted now? { ok, why } — every gate of diploAnnexSubject's but the price. */
  function canAdmit(sid) {
    const s = rec(sid), no = why => ({ ok: false, why });
    if (!s || !isMine(sid)) return no('Not your subject');
    if (A.rank(sid) < 2) return no('Requires ' + II.flavour.t('subjects.civitas'));
    const why = diploAnnexBar(sid);
    return why ? no(why) : { ok: true, why: '' };
  }
  /** What admitting it brings, beside the same cities taken by force and occupied. */
  function admission(sid) {
    const own = cities(sid), O = OCCUPATION, occ = SETTLEMENT_POLICIES.occupy, a = A.army(sid), hosts = _aiHostsOf(sid);
    const resist = own.map(r => Math.min(100, II.settlement.base(r) + (occ.anger || 0)));
    const most = Math.max(0, ...resist), net = own.reduce((n, r) => n + _aiRegionIncome(r, new Set()), 0);
    return { cities: own, income: net, tribute: tribute(sid), assim: rec(sid).type === 'vassal' ? _dc('annexRomanizationVassal', 70) : _dc('annexRomanization', 95),
      units: hosts.reduce((n, h) => n + A.units(h), 0), upkeep: Math.round(hosts.reduce((n, h) => n + computeArmyUpkeepGold(h), 0)), army: a,
      force: { income: Math.round(net * (1 - Math.min(O.tollMax, most) / 100)), lasting: Math.max(0, most - (occ.anger || 0)), anger: occ.anger || 0,
        soldiers: Math.ceil(most / (O.unitHold || 10)), unrest: occ.unrest || 0 } };
  }

  II.subjects = Object.assign(II.subjects, { WORKS, works, buildable, build, TAX, tax, exempt, earns, tribute, setTax, setExempt, envoyAt, envoyWorth, reasons, perTurn,
    wouldRise, riseWith, held, slipping, low, canArm, arm, canGrant, grantable, grant, prizeKept, canAdmit, admission });
})();

;
// js/events-subjects.js
// ─────────────────────────────────────────────────────────────────────────────
// events-subjects.js — your subjects' twelve events (docs/features/Implemented/subjects-at-war.md, "Round seven"): when each comes, whom it
// is about, and the effects only they have. The records are data-events-subjects.js's, the cards random-events.js's own.
//   • when       at your turn's start (endturn.js), once the other powers have moved and their dispatches are answered, in
//                the turn's one story slot, which it claims at the turn's end before the council and the roll take it (claim):
//                what the card reads is what is so, and the gold is what you have. One in GAP turns at the least; the same one to the same subject not within AGAIN.
//   • only whole one comes when every answer can be taken, its price with it (FIND gives its args or null).
//   • the moment a battle won beside you, an army lost, an attack, a ruler you chose (10 to 15 turns on) go before the rest.
//   • the args   a.s, a.s2 the subjects · a.town its city · a.n the power · a.man the general · a.turns the time given. Kept
//                in the decision, so a reload reads the same; stands() asks again when it is drawn.
// What lasts is on the subject's record (G.diplomacy.subjects[sid]): ties [{ id, name, n, until, by }], hostageUntil,
// noTributeUntil, ev { <event>: turn }, chosen (the turn you put a ruler there), flank { turn, at }, men [its army at the last
// turns' ends]; G.subjectEvents { last, told, wed, oldTown, claimed }. Additive, guarded: no SAVE_VERSION bump.
// Loads after events-catalogue.js and subjects-bond.js. II.subjectEvents.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const GAP = 6, CHANCE = 0.7, AGAIN = 20, GAP_MOMENT = 3, CHANCE_MOMENT = 0.7;
  const S = () => II.subjects, pk = () => II.utils.playerKey(), turn = () => (G && G.turn) || 1, gold = () => G.gold || 0;
  const subs = () => (G.diplomacy && G.diplomacy.subjects) || {}, rec = sid => subs()[sid] || null;
  const mine = sid => !!rec(sid) && II.utils.isPlayerKey(rec(sid).liege);
  const loyalty = sid => { const s = rec(sid); return s ? (s.loyalty != null ? s.loyalty : 50) : 0; };
  const citiesOf = f => G.regions.filter(r => r && !r.isSea && r.owner === f);
  const held = () => Object.keys(subs()).filter(k => mine(k) && citiesOf(k).length);
  const clients = () => held().filter(k => rec(k).type === 'client');
  const state = () => (G.subjectEvents && typeof G.subjectEvents === 'object' ? G.subjectEvents : (G.subjectEvents = {}));
  const pick = L => L[Math.floor(Math.random() * L.length)] || null;
  const fname = f => ((typeof FACTION_DATA !== 'undefined' && FACTION_DATA[f]) || {}).name || f;
  const homeOf = sid => { const L = citiesOf(sid); return L.slice().sort((x, y) => (y.tier || 1) - (x.tier || 1) || (y.income || 0) - (x.income || 0))[0] || null; };
  const fresh = (sid, id) => { const e = (rec(sid) || {}).ev; return !(e && e[id]) || turn() - e[id] >= AGAIN; };
  const influenceRoom = n => II.diplomacy.influence() + n <= (DIPLOMACY_CONSTANTS.influence || {}).cap;

  // ── when each comes: its args, or null ────────────────────────────────────────────────────────
  /** Turns an army of yours needs to walk into that city: land you may cross, a province a turn. */
  function marches(T) {
    const at = {};
    Object.values(G.armies || {}).forEach(a => { if (a && (!a.faction || II.utils.isPlayerKey(a.faction)) && !isNavalArmy(a) && countArmyUnitStacks(a) > 0 && !II.generals.armyHeals(a) && !armyActiveSiegeCityId(a.id)) at[a.locationId] = true; });
    const open = r => r && !r.isSea && (regionOwnedByPlayer(r) || diploCanTransit(r.owner, r));
    let ring = [String(T.id)];
    const seen = new Set(ring);
    for (let d = 0; ring.length && d <= 6; d++) {
      if (ring.some(id => at[id])) return d;
      const next = [];
      ring.forEach(id => adj(id).forEach(n => { if (!seen.has(String(n)) && (open(R(n)) || at[n])) { seen.add(String(n)); next.push(String(n)); } }));
      ring = next;
    }
    return Infinity;
  }
  const apart = (a, b) => {   // 1: side by side · 2: a province between
    const A = citiesOf(a), B = new Set(citiesOf(b).map(r => String(r.id)));
    if (A.some(r => adj(r.id).some(n => B.has(String(n))))) return 1;
    return A.some(r => adj(r.id).some(n => R(n) && !R(n).isSea && adj(n).some(m => B.has(String(m))))) ? 2 : 9;
  };
  const powers = () => II.utils.aiGreatPowerKeys().filter(f => { const d = G.diplomacy.factions[f]; return d && d.contact && !mine(f) && citiesOf(f).length; });

  const FIND = {
    men() {
      if (gold() < 120) return null;
      const L = S().attacked().filter(T => rec(T.owner).type === 'client' && S().army(T.owner) && fresh(T.owner, 'subject_men'));
      for (const T of L) { const d = marches(T); if (d > 0 && d <= 5) return { s: T.owner, town: T.id, turns: d + 2 }; }
      return null;
    },
    son() {
      const s = gold() >= 60 && pick(clients().filter(k => S().rank(k) === 0 && loyalty(k) >= 40 && turn() - (rec(k).sinceTurn || 0) >= 3 && !((rec(k).ev || {}).subject_son)));
      return s ? { s } : null;
    },
    pasture() {
      const L = clients().filter(k => fresh(k, 'subject_pasture')), P = [];
      L.forEach((a, i) => L.slice(i + 1).forEach(b => { if (apart(a, b) <= 2) P.push(Math.random() < 0.5 ? [a, b] : [b, a]); }));
      const p = pick(P);
      return p ? { s: p[0], s2: p[1] } : null;
    },
    silver() {
      if (gold() < 100 || !influenceRoom(5)) return null;
      const n = powers().map(f => [f, G.diplomacy.factions[f]]).filter(([, d]) => d.state === 'war' || (d.opinion || 0) < 0)
        .sort((x, y) => (y[1].state === 'war') - (x[1].state === 'war') || (x[1].opinion || 0) - (y[1].opinion || 0))[0];
      const s = n && held().filter(k => loyalty(k) >= 35 && loyalty(k) <= 75 && fresh(k, 'subject_silver')).sort((x, y) => loyalty(x) - loyalty(y))[0];
      return s ? { s, n: n[0] } : null;
    },
    rains() {
      if (gold() < 80 || ['Summer', 'Autumn'].indexOf(season()) < 0) return null;
      const s = pick(clients().filter(k => fresh(k, 'subject_rains') && S().tribute(k) > 0 && !S().exempt(k)));
      return s ? { s } : null;
    },
    town() {
      const P = [];
      clients().forEach(k => {
        if (rec(k).order || !fresh(k, 'subject_town')) return;
        G.regions.forEach(T => {
          if (!T || T.isSea || II.utils.isPlayerKey(T.owner) || mine(T.owner) || II.diplomacy.isWard(T.owner)) return;
          if (S().can(k, T).ok && S().couldTake(k, T)) P.push({ s: k, town: T.id, worth: T.income || 0 });
        });
      });
      const b = P.sort((x, y) => y.worth - x.worth)[0];
      return b ? { s: b.s, town: b.town } : null;
    },
    wedding() {
      if (state().wed) return null;
      const g = (typeof playerGenerals === 'function' ? playerGenerals() : []).filter(x => x.command !== 'sea' && (x.level || 1) >= 2).sort((x, y) => (y.level || 1) - (x.level || 1))[0];
      const s = g && clients().filter(k => loyalty(k) >= 50).sort((x, y) => loyalty(y) - loyalty(x))[0];
      return s ? { s, man: g.id } : null;
    },
    flank() {
      if (gold() < 70) return null;
      const s = held().find(k => rec(k).flank && turn() - rec(k).flank.turn <= 1 && fresh(k, 'subject_flank'));
      return s ? { s, town: rec(s).flank.at } : null;
    },
    oldTown() {
      const told = state().oldTown || [];
      const T = pick(citiesOf(pk()).filter(r => told.indexOf(r.id) < 0 && S().canGrant(nativeIndependentOwnerForRegion(r), r)));
      return T ? { s: nativeIndependentOwnerForRegion(T), town: T.id } : null;
    },
    chosen() {
      const s = gold() >= 60 && clients().find(k => rec(k).chosen && turn() - rec(k).chosen >= 10 && turn() - rec(k).chosen <= 15);
      return s ? { s } : null;
    },
    buried() {
      if (gold() < 80 || !citiesOf(pk()).some(r => (r.troops || 0) >= 1)) return null;
      const s = held().find(k => {
        const m = rec(k).men || [], was = Math.max(0, ...m.slice(0, -1)), now = m[m.length - 1] || 0;
        return m.length > 1 && was - now >= 3 && now <= was * 0.67 && fresh(k, 'subject_buried');
      });
      return s ? { s } : null;
    },
    table() {
      if (gold() < 50 || !influenceRoom(8)) return null;
      const L = held().filter(k => loyalty(k) >= 60 && fresh(k, 'subject_table')).sort((x, y) => loyalty(y) - loyalty(x)), n = pick(powers());
      return L.length >= 2 && n ? { s: L[0], s2: L[1], n } : null;
    },
  };
  const MOMENTS = ['flank', 'buried', 'men', 'chosen'];
  const KINDS = Object.keys(FIND);
  const record = kind => (typeof EVENT_SUBJECT_RECORDS !== 'undefined' ? EVENT_SUBJECT_RECORDS : []).find(r => r.subject === kind);

  /** What a card lacks to stand, drawn now or drawn again ('' when nothing): its subject yours still, its city as it was. With
   *  no subject in its args (the debug panel's way in) they are found. */
  function lack(r, a, dry) {
    if (!a.s) { const f = FIND[r.subject](); if (!f) return 'no subject it fits now'; if (!dry) Object.assign(a, f); return ''; }
    if (!mine(a.s) || (a.s2 && !mine(a.s2))) return 'no longer your subject';
    if (r.subject === 'oldTown' && !S().canGrant(a.s, R(a.town))) return 'that town cannot be given';
    if (r.subject === 'town' && (rec(a.s).order || !S().can(a.s, R(a.town)).ok)) return 'their chance is gone';
    if (r.subject === 'men' && (R(a.town) || {}).owner !== a.s) return 'the town is lost';
    if (r.subject === 'wedding' && !(G.generals[a.man] && !G.generals[a.man].faction)) return 'no general for it';
    return '';
  }

  function fire(kind, a) {
    const r = record(kind), T = turn(), st = state();
    if (!r || !a || !II.events.fireWith(r, a, { key: r.id + ':' + T })) return false;
    st.last = T;
    st.told = (st.told || []).filter(k => k !== kind).concat(kind).slice(-8);
    [a.s, a.s2].filter(Boolean).forEach(k => { const s = rec(k); if (s) (s.ev = s.ev || {})[r.id] = T; });
    if (kind === 'wedding') st.wed = T;
    if (kind === 'oldTown') (st.oldTown = st.oldTown || []).push(a.town);
    if (kind === 'chosen') delete rec(a.s).chosen;
    if (kind === 'flank') delete rec(a.s).flank;
    if (kind === 'buried') rec(a.s).men = [];
    return true;
  }
  const _ready = () => typeof G !== 'undefined' && G && G.phase === 'campaign' && G.diplomacy && held().length > 0;
  const _found = L => L.map(k => [k, FIND[k]()]).filter(x => x[1]);
  /** The turn's end (endturn.js), once the crises, the promises and the moments have had the story slot and before the
   *  council: a subject's turn to speak takes it. Its card comes at your turn's start (tick). */
  function claim() {
    if (!_ready() || G.eventFiredThisTurn) return;
    const st = state(), since = turn() - (st.last || -99);
    const moment = since >= GAP_MOMENT && Math.random() < CHANCE_MOMENT && _found(MOMENTS).length;
    if (!moment && !(since >= GAP && Math.random() < CHANCE && _found(KINDS).length)) return;
    G.eventFiredThisTurn = true;
    st.claimed = true;
  }
  /** Your turn's start (endturn.js): the card it claimed, found anew as things stand now — or one whose moment the other
   *  powers' turn brought, the slot still free. True when one came. */
  function tick() {
    if (!_ready()) return false;
    const st = state(), mine_ = st.claimed;
    delete st.claimed;
    if (!mine_ && (G.eventFiredThisTurn || turn() - (st.last || -99) < GAP_MOMENT)) return false;
    const told = st.told || [], all = mine_ ? _found(KINDS) : [], anew = all.filter(k => told.indexOf(k[0]) < 0);
    const x = _found(MOMENTS)[0] || pick(anew.length ? anew : all);   // (one not told yet before one told)
    return !!x && fire(x[0], x[1]);
  }

  // ── what the game tells it ────────────────────────────────────────────────────────────────────
  /** The turn's end: each subject's army counted (two turns back), and what has run its time taken off. */
  function turnEnd() {
    held().forEach(k => {
      const s = rec(k), a = S().army(k);
      s.men = (s.men || []).concat(a ? S().units(a) : 0).slice(-3);
      if (s.ties) { s.ties = s.ties.filter(t => !t.until || turn() < t.until); if (!s.ties.length) delete s.ties; }
    });
  }
  /** A battle of yours won with a subject's army in it: beside you in the attack, or in the city you held (war-record.js). */
  function noteBattle(b) {
    const T = b && R(b.at);
    if (!T || T.isSea || typeof G === 'undefined' || !G) return;
    const att = II.utils.isPlayerKey(b.att) && b.win === 'att', def = II.utils.isPlayerKey(b.def) && b.win === 'def';
    const L = att ? (T._fellows && T._fellows.turn === turn() ? T._fellows.sids : []) : def ? S().guests(T).map(a => a.faction) : [];
    L.filter(mine).forEach(k => { rec(k).flank = { turn: turn(), at: T.id }; });
  }
  /** You put your own man on its seat (diplomacy.js, the succession's answer). */
  const choseRuler = sid => { if (rec(sid)) rec(sid).chosen = turn(); };
  const hostage = sid => Math.max(0, ((rec(sid) || {}).hostageUntil || 0) - turn());
  /** The subjects a rival's silver runs to, not looked at yet (alert-rail.js). */
  const bought = () => held().filter(k => (rec(k).ties || []).some(t => t.id === 'silver' && !t.seen));
  const seen = sid => ((rec(sid) || {}).ties || []).forEach(t => { t.seen = true; });

  // ── the words ─────────────────────────────────────────────────────────────────────────────────
  const THE = /^(Kingdom|.* (Empire|Kingdom)$|Arverni)/;
  const called = f => ((/^tribe_/.test(f) && EVENT_SUBJECT_PLACES.indexOf(fname(f)) < 0) || THE.test(fname(f)) ? 'the ' : '') + fname(f);
  const ruler = f => {
    const K = EVENT_SUBJECT_RULER, c = (FACTION_DATA[f] || {}).culture;
    return K.power[f] || (/^polis_/.test(f) && K.polis[c]) || (/^(tribe|polis)_/.test(f) && K.culture[c]) || K.other;
  };
  const word = (key, fn) => II.events.addToken(key, { fits: r => !!r.subject, word: (r, a) => fn(a) });
  word('subject', a => (a.s ? called(a.s) : 'a subject of yours'));
  word('subject2', a => (a.s2 ? called(a.s2) : 'another'));
  word('ruler', a => (a.s ? ruler(a.s) : 'king'));
  word('home', a => { const r = a.s && homeOf(a.s); return r ? r.name : 'their town'; });
  word('town', a => (a.town && R(a.town) ? R(a.town).name : 'the town'));
  word('nadj', a => (a.n ? II.flavour.adj('', a.n) : 'foreign'));
  word('turns', a => String(a.turns || 4));

  /** The places and the people its card goes to: its city, the subject's own page. */
  function rows(a) {
    const T = a.town && R(a.town), out = [a.s, a.s2].filter(k => k && rec(k)).map(k => ({ label: fname(k), sub: Math.round(loyalty(k)) + ' loyalty', loyalty: Math.round(loyalty(k)), go: () => II.diplomacyUi.open({ tab: 'clients', fid: k }) }));
    if (T) out.push({ label: T.name, sub: II.utils.isPlayerKey(T.owner) ? 'Yours' : fname(T.owner), go: () => II.alerts.focus(T.id) });
    return out;
  }

  // ── the effects, read for the card and to apply ───────────────────────────────────────────────
  const sgn = n => (n > 0 ? '+' : '−') + Math.abs(n), turnsW = n => n + (n === 1 ? ' turn' : ' turns');
  const row = (sid, glyph, name, value, tone, where) => ({ type: 'stat', params: { group: sid ? fname(sid) : '', glyph, name, value, tone: tone || '', where } });
  const shift = (sid, n) => { const s = rec(sid); if (s) s.loyalty = Math.max(0, Math.min(100, loyalty(sid) + n)); };
  const fx = (key, r, apply) => II.events.addFx(key, { rows: (v, ctx) => r(v, ctx.a), apply: (v, ctx) => apply(v, ctx.a, ctx) });

  const whom = (v, a) => (v.all ? held().map(k => [k, v.all]) : [['s', v.s], ['s2', v.s2]].filter(x => x[1] && a[x[0]]).map(x => [a[x[0]], x[1]]));
  fx('ties', (v, a) => (v.all ? [Object.assign(row(null, 'libra', 'All your subjects', sgn(v.all) + ' loyalty', 'good'))] : whom(v, a).map(([k, n]) => row(k, 'libra', 'Loyalty', sgn(n), n > 0 ? 'good' : 'bad'))),
    (v, a) => whom(v, a).forEach(([k, n]) => shift(k, n)));
  const tieName = (v, a) => v.name.replace('{nadj}', a.n ? II.flavour.adj('', a.n) : 'Foreign');
  fx('tie', (v, a) => [row(a.s, 'hora', tieName(v, a), sgn(v.n) + ' loyalty a turn · ' + (v.turns ? turnsW(v.turns) : 'for good'), v.n > 0 ? 'good' : 'bad')],
    (v, a) => { const s = rec(a.s); s.ties = (s.ties || []).filter(t => t.id !== v.id).concat({ id: v.id, name: tieName(v, a), n: v.n, until: v.turns ? turn() + v.turns : 0, by: a.n || '' }); });
  fx('hostage', (v, a) => [row(a.s, 'scutum', 'Revolt', 'none for ' + turnsW(v.turns), 'good')], (v, a) => { rec(a.s).hostageUntil = turn() + v.turns; });
  fx('noTribute', (v, a) => [row(a.s, 'aureus', 'Tribute', 'none for ' + turnsW(v.turns) + ' · −' + S().tribute(a.s) + ' Au a turn', 'bad')], (v, a) => { rec(a.s).noTributeUntil = turn() + v.turns; });
  fx('arms', (v, a) => [row(a.s, 'gladii', 'Army', '+' + v.n + ' units', 'good')], (v, a) => S().raise(a.s, S().army(a.s), v.n));
  fx('march', (v, a) => [row(a.s, 'gladii', 'Attack', R(a.town) ? R(a.town).name : '', ''), row(null, 'urbs', 'The town, once taken', v.keep === 'you' ? 'yours' : 'theirs', v.keep === 'you' ? 'good' : '')],
    (v, a) => S().order(a.s, a.town, { free: true, yours: v.keep === 'you' }));
  fx('cede', (v, a) => [row(a.s, 'libra', 'Loyalty', sgn(v.loyalty), 'good'), row(null, 'urbs', R(a.town).name, 'theirs, its garrison too', 'bad')], (v, a) => S().grant(a.s, a.town, false, v.loyalty));
  fx('shared', (v, a) => [row(null, 'nummi', R(a.town).name, 'half its income · ' + turnsW(v.turns), 'bad')],
    (v, a) => { R(a.town).sharedUntil = turn() + v.turns; if (typeof markIncomeDirty === 'function') markIncomeDirty(); });
  fx('coin', (v, a) => [row(a.s, 'libra', 'Loyalty, even odds', sgn(v.win) + ' or ' + sgn(v.lose), '')],
    (v, a) => {
      const win = Math.random() < 0.5, g = G.generals[a.man];
      shift(a.s, win ? v.win : v.lose);
      if (win && g) g.wed = a.s;
      log((g ? g.name : 'Your general') + (win ? ' says yes: a wedding at ' + ((homeOf(a.s) || {}).name || 'their town') : ' says no') + ' (' + sgn(win ? v.win : v.lose) + ' loyalty, ' + fname(a.s) + ').', win ? 'go' : 'wa', 'diplomacy');
    });
  fx('wed', () => [], (v, a) => { const g = G.generals[a.man]; if (g) g.wed = a.s; });
  fx('court', v => { const b = EVENT_SUBJECT_COURT[pk()]; return b ? II.events.rows({ blocs: { [b]: v.n } }) : []; },
    v => { const b = EVENT_SUBJECT_COURT[pk()]; if (b && politics.hasCouncil()) actions.shiftInfluence(b, v.n, 'event'); });
  fx('influence', v => [row(null, 'laurus', II.diplomacy.influenceWord(), sgn(v), 'good')], v => actions.gainInfluence(v, 'subject_event'));

  // ── an army of yours, in time: the goal (events-charges.js runs its clock) ────────────────────
  const HELP = { done: 12, failed: -12 };
  II.charges.defs.push({ id: 'subject_help', goal: { type: 'army_at' }, turns: 4, custom: {
    params: a => ({ regionId: a.town, sid: a.s }), turns: a => a.turns,
    words: p => 'An army at ' + (R(p.regionId) || {}).name,
    /** Your army in the city, or a battle of yours won there or beside it since you gave your word. */
    met: (p, c) => {
      const at = id => Object.values(G.armies || {}).some(x => x && (!x.faction || II.utils.isPlayerKey(x.faction)) && !isNavalArmy(x) && String(x.locationId) === String(id));
      return (R(p.regionId) || {}).owner === p.sid && (at(p.regionId) || (G.battles || []).some(b => b.you && b.t >= c.start && [p.regionId].concat(adj(p.regionId)).map(String).indexOf(String(b.at)) >= 0
        && II.utils.isPlayerKey(b.win === 'att' ? b.att : b.def)));
    },
    /** Nothing left to do, and no one to blame: the danger gone before you came, or it is your subject no more. */
    moot: p => (!mine(p.sid) ? fname(p.sid) + ' no longer looks to you.' : safe(p) && (R(p.regionId) || {}).owner === p.sid ? 'The danger at ' + R(p.regionId).name + ' has passed.' : ''),
    end: (p, ok) => {
      if (!mine(p.sid)) return;
      shift(p.sid, ok ? HELP.done : HELP.failed);
      log(ok ? 'Your army stands at ' + R(p.regionId).name + ': your word was worth a march (' + sgn(HELP.done) + ' loyalty, ' + fname(p.sid) + ').'
        : 'No army of yours came to ' + R(p.regionId).name + ' (' + sgn(HELP.failed) + ' loyalty, ' + fname(p.sid) + ').', ok ? 'go' : 'wa', 'diplomacy');
    },
    rows: (p, ok) => [row(p.sid, 'libra', 'Loyalty', sgn(ok ? HELP.done : HELP.failed), ok ? 'good' : 'bad')],
  } });
  const safe = p => !S().attacked().some(r => String(r.id) === String(p.regionId));

  II.subjectEvents = { claim, tick, turnEnd, lack, rows, noteBattle, choseRuler, hostage, bought, seen, find: k => FIND[k](), fire, kinds: KINDS, called, ruler };
})();

;
