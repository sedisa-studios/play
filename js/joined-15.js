// js/live-defence.js
// ─────────────────────────────────────────────────────────────────────────────
// live-defence.js — battle engine v2 Phase 6a–b (docs/features/Implemented/live-defence.md): an AI attack on a town of
// the player's without walls is not decided in the AI's turn, nor one on an ally's the player could help at.
// ai.js claims it (claim: the attacking group stops where it stands, spent; G.pendingDefence keeps it, the save
// too), and the end-turn replay (ai-replay.js) stops at its card, where the town's chip grows into the defence
// card — With: the armies next door the player may send (armies-support.js); Fight: the field battle, the
// player's side in the attacker's seat (its armies in the town, those sent, its garrison, as a relief's —
// siege.js) against the attacking group; or Auto-resolve: quickBattle, as the AI's turn would have. A walled town
// of the player's the same, its Fight the storm from the walls (6c: the storm's sides true, siege-battle-defend.js);
// no one can come to it. Either way the result goes through the AI's own (ai.js _aiHostAttackOutcome). A save
// loaded with one still waiting offers it on the map. Off in the campaign sandbox (no one to ask).
// Load order: after ai.js, siege.js, army-orders.js and ai-replay.js. Public surface: II.liveDefence.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const LINES = [['troops', 'heavy'], ['lightInf', 'light'], ['cavalry', 'cav'], ['archers', 'arc']];
  const pk = () => II.utils.playerKey();
  const list = () => (Array.isArray(G.pendingDefence) ? G.pendingDefence : (G.pendingDefence = []));
  const drop = p => { G.pendingDefence = list().filter(q => q !== p); };
  const nameOf = fid => (FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  const isFleet = a => typeof isNavalArmy === 'function' && isNavalArmy(a);
  const men = a => (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0);
  const per = () => (typeof unitFigureScale === 'function' ? unitFigureScale() : 10);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const isMine = a => !a.faction || II.utils.isPlayerKey(a.faction);
  const isGuest = (a, T) => { const s = a.faction && G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[a.faction]; return !!s && s.liege === T.owner; };
  const walled = T => Number(T.fort) > 0;
  /** The siege the attacking group laid before the town, if any. */
  const siegeOf = (T, group) => { const rec = G.sieges && G.sieges[T.id]; return rec && group.some(h => h.id === rec.armyId) ? rec : null; };
  const _claimed = new Set();   // the battles claimed in this page's turns: their replay offers them

  /** Someone to ask: not the campaign sandbox's AI-only runs. */
  const enabled = () => !II.campaignSim && !!G && G.phase === 'campaign';
  /** A battle waiting at this town? */
  const busy = id => list().some(p => String(p.targetId) === String(id));

  /** The armies in a town that defend it: the player's, its owner's, and its owner's subjects' (subjects-army.js); the
   *  player's first, strongest first. */
  const inTown = T => Object.values(G.armies || {}).filter(a => a && String(a.locationId) === String(T.id) && !isFleet(a)
    && Array.isArray(a.units) && a.units.length && (isMine(a) || a.faction === T.owner || isGuest(a, T)))
    .sort((a, b) => (isMine(b) - isMine(a)) || men(b) - men(a));
  /** Is this battle the player's to answer? A town of theirs; an ally's (or a subject's), with the player free to fight
   *  the attackers (mayFight: at war with them, or a free people at a subject's) and an army of theirs in it, or next door able to come (none can to walls: forDefence). */
  function asks(fid, T) {
    if (II.utils.isPlayerKey(T.owner)) return true;
    const S = II.support;
    if (!S || !S.friendOf(pk(), T.owner) || !S.mayFight(pk(), T.owner, fid)) return false;
    return inTown(T).some(isMine) || S.forDefence(T, fid).length > 0;
  }

  /** ai.js: an AI group about to attack a town (group: with any it called from next door). A town whose battle
   *  is the player's to answer: it waits (true); one already waits there: 'busy' (the group looks for another);
   *  else false (decided now). */
  function claim(fid, host, group, target, opts) {
    if (!enabled() || !target) return false;
    if (busy(target.id)) return 'busy';
    if (!asks(fid, target)) return false;
    const landing = !!(opts && opts.landing);   // a fleet's troops landing on it (ai.js _aiFleetAssault, naval-v2.md §22)
    const p = { id: 'ld' + (G.turn || 1) + ':' + target.id, fid, owner: target.owner, leadId: host.id, hostIds: group.map(h => h.id),
      targetId: target.id, fromId: host.locationId, turn: G.turn || 1, landing };
    list().push(p);
    _claimed.add(p.id);
    group.forEach(h => { h.acted = true; });
    window._aiReplayQueue.push({ type: 'assault', fid, pending: p.id, regionId: target.id, regionName: target.name,
      targetOwner: target.owner, fx: target.fx, fy: target.fy, landing });
    return true;
  }
  /** ai.js _aiFleetEngage: an AI fleet about to attack the player's fleets in a sea zone (naval-v2.md §22). It waits (true;
   *  live-defence-sea.js offers it), or one waits there already ('busy'), or it is decided now (false). */
  function claimSea(fid, fleet, zoneId) {
    if (!enabled() || !II.seaDefence) return false;
    const z = String(zoneId);
    if (busy(z)) return 'busy';
    if (!II.armies.fleetsAt(z, pk()).length) return false;
    const p = { id: 'lds' + (G.turn || 1) + ':' + z, sea: true, fid, owner: pk(), leadId: fleet.id, hostIds: [fleet.id],
      targetId: z, fromId: fleet.locationId, turn: G.turn || 1 };
    list().push(p);
    _claimed.add(p.id);
    fleet.acted = true;
    if (typeof ensureWaterZoneAnchors === 'function') ensureWaterZoneAnchors();
    const c = window._waterZoneCentroids && window._waterZoneCentroids[z];   // (the replay pans to fx, fy: 0–1 of the map)
    window._aiReplayQueue.push({ type: 'assault', sea: true, fid, pending: p.id, regionId: z, regionName: II.seaOrders.zoneName(z),
      targetOwner: pk(), fx: c ? c.cx : undefined, fy: c ? c.cy : undefined });
    return true;
  }

  /** A waiting battle as things stand: its town still its owner's, the attackers still free to strike it (a peace or truce
   *  made since ends it: bug list W10), its hosts alive and beside it — or null. A landing's host is the fleet carrying its men. */
  function live(p) {
    const T = R(p.targetId);
    if (!T || T.owner !== (p.owner || T.owner) || (!p.owner && !II.utils.isPlayerKey(T.owner))) return null;
    if (typeof canWage === 'function' && !canWage(p.fid, T)) return null;
    const near = adj(T.id).map(String);
    const hosts = p.hostIds.map(id => G.armies[id]).filter(h => h && men(h) > 0 && !!p.landing === isFleet(h) && near.indexOf(String(h.locationId)) >= 0);
    if (!hosts.length) return null;
    const lead = hosts.find(h => h.id === p.leadId) || hosts[0];
    return { T, lead, group: [lead].concat(hosts.filter(h => h !== lead)) };
  }
  /** Those who come to the town's defence besides the armies in it that effectiveDefender counts (its owner's, its
   *  subjects', its liege's): those the player sent, the player's in an ally's town, an AI ally's own from next door. */
  const yours = T => { const s = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[T.owner]; return II.utils.isPlayerKey(T.owner) || !!(s && II.utils.isPlayerKey(s.liege)); };
  function helpersFor(T, fid, picks) {
    const own = yours(T) ? [] : inTown(T).filter(isMine);
    return own.concat(picks || [], II.support ? II.support.aiDefenders(T, fid) : []);
  }
  /** Taken: those of the player's armies (ids, as they stood before) still in it fall back to a town of
   *  theirs or their allies' beside it, or are lost (_aiHostConquer moves only those raised elsewhere; the end
   *  of turn's sweep has run already). */
  function driveOut(T, ids) {
    const S = II.support;
    ids.map(id => G.armies[id]).filter(a => a && String(a.locationId) === String(T.id)).forEach(a => {
      const to = adj(T.id).find(id => { const n = R(id); return n && !n.isSea && (II.utils.isPlayerKey(n.owner) || (S && S.friendOf(pk(), n.owner))); });
      const gen = typeof armyGeneral === 'function' ? armyGeneral(a) : null;
      if (to) {
        a.locationId = to; a.homeRegionId = to;
        if (gen) gen.homeRegionId = to;
        log((gen ? gen.name + "'s army" : 'An army') + ' falls back from ' + T.name + ' to ' + R(to).name + '.', 'wa');
      } else {
        if (gen) gen.armyId = null;
        delete G.armies[a.id];
        log((gen ? gen.name + "'s army" : 'An army') + ' is overrun at ' + T.name + '.', 'ba');
      }
    });
  }
  /** After a battle decided: the town held or taken, said; the realm's state looked at again. ids: the
   *  player's armies that stood in it. */
  function after(p, T, held, ids) {
    if (held) log(T.name + ' holds against ' + nameOf(p.fid) + '.', 'go', 'war');
    else {
      driveOut(T, ids);
      if (typeof checkWinCondition === 'function') checkWinCondition();
    }
    if (typeof updateFactionList === 'function') updateFactionList();
    if (typeof refresh === 'function') refresh();
  }
  // The town held or taken as the AI's own turn would: a landing's (the men landed, the fleet still at sea), or a host's.
  const outcome = (p, lead, group, T, eff, r) => (p.landing ? _aiLandingOutcome(p.fid, lead, T, r, eff) : _aiHostAttackOutcome(p.fid, lead, group, T, eff, r));
  /** Decided at once, as the AI's turn would have (quickBattle), with those sent (picks) → held, or null when
   *  it came to nothing. */
  function decide(p, picks, alone) {
    const L = live(p);
    drop(p);
    if (!L) return null;
    // alone: none of yours fight (a treaty binds you to the attacker — W15): the town's own and its AI friends
    const help = alone ? (II.support ? II.support.aiDefenders(L.T, p.fid) : []) : helpersFor(L.T, p.fid, picks);
    const eff = effectiveDefender(L.T, help), view = _aiCombinedHostView(L.group);
    const ids = alone ? [] : inTown(L.T).filter(isMine).map(a => a.id);
    if (II.support) II.support.mark(inTown(L.T).concat(help));
    const r = quickBattle(view, eff, walled(L.T) ? { storm: II.siege.stormOf(siegeOf(L.T, L.group), L.T.id) } : p.landing ? { field: _qbLanding(L.T) } : undefined);
    // the two sides as they went in, for the result card (a lone host's view is the host itself)
    const was = o => { const c = {}; LINES.forEach(([k]) => { c[k] = o[k] || 0; }); return c; };
    const before = { view: was(view), eff: was(eff) };
    outcome(p, L.lead, L.group, L.T, eff, r);
    after(p, L.T, !r.win, ids);
    return { held: !r.win, r, view: before.view, eff: before.eff, T: L.T, mine: !!ids.length || !!(picks && picks.length) || II.utils.isPlayerKey(p.owner || pk()) };
  }

  // ── An ally's town, its attacker at peace with you (bug list W15; the user, 2026-12-14) ──────────
  /** 'pact' (a treaty — a non-aggression pact, trade, alliance — binds you: you can't fight it), 'peace' (fighting it ends
   *  it: a plain peace declared on, a truce broken), or '' (at war with it, or the town is yours). */
  function _peaceWith(p, T) {
    if (!T || II.utils.isPlayerKey(T.owner)) return '';
    const f = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[p.fid];
    if (!f || f.state === 'war') return '';
    return ['nap', 'trade', 'alliance'].indexOf(f.state) >= 0 ? 'pact' : 'peace';
  }
  const _peaceLine = (p, T) => {
    const pw = _peaceWith(p, T), f = pw && G.diplomacy.factions[p.fid];
    if (!pw) return '';
    return '<div class="map-order__warn">' + esc(pw === 'pact' ? 'Your treaty with ' + nameOf(p.fid) + ' keeps you out: the town fights alone'
      : (f.state === 'truce' ? 'Fighting breaks your truce with ' : 'Fighting ends your peace with ') + nameOf(p.fid)) + '</div>';
  };
  /** To fight it at peace, the peace ends first — diplomacy.js's one door into war (a truce broken, with its dishonour). */
  function _endPeaceToFight(p) {
    const f = G.diplomacy.factions[p.fid];
    return typeof diploOpenWar === 'function' && diploOpenWar(pk(), p.fid, f.state === 'truce' ? 'break_truce' : 'declare') !== false;
  }

  // ── The defence card: the town's chip grown into it, as an order's (army-orders.js) ──────────
  let _card = null, _raf = 0, _fight = null;
  const btn = (act, glyph, word, mod, off) => '<button type="button" class="map-order__btn' + (mod ? ' map-order__btn--' + mod : '') + '" data-order="' + act + '"' + (off ? ' disabled' : '') + '>'
    + (glyph ? '<span class="roman-ico roman-ico--' + glyph + '" aria-hidden="true"></span>' : '') + word + '</button>';
  const picksOf = c => c.rows.filter(n => n.on).map(n => G.armies[n.id]).filter(Boolean);
  /** The town's chance of holding, as the order's band (army-orders.js odds, the attackers' turned round). */
  function oddsOf(c) {
    const o = II.armyOrders && II.armyOrders.odds ? II.armyOrders.odds(c.L.group, c.L.T, null, helpersFor(c.L.T, c.p.fid, picksOf(c))) : null;
    if (!o) return null;
    const lo = 100 - o.hi, hi = 100 - o.lo, mid = (lo + hi) / 2;
    return { lo, hi, tone: mid >= 60 ? 'good' : mid >= 40 ? 'even' : 'bad', share: Math.round(o.them / Math.max(0.001, o.you + o.them) * 100) };
  }
  // The card as things stand, and the map narrowed to its battle: the town red, the attackers' routes, those
  // in gold, those that could come outlined; an AI ally's own from next door with them.
  function show(c) {
    const T = c.L.T, od = oddsOf(c), AO = II.armyOrders;
    const nobody = !II.utils.isPlayerKey(T.owner) && !inTown(T).some(isMine) && !picksOf(c).length;   // an ally's: nothing of yours in it yet
    c.el.innerHTML = '<div class="map-order__head"><span class="roman-ico roman-ico--scutum" aria-hidden="true"></span>'
      + '<span class="map-order__name">' + esc(T.name) + '</span>'
      + (od ? '<span class="map-order__odds map-order__odds--' + od.tone + '">' + od.lo + '–' + od.hi + ' %</span>' : '') + '</div>'
      + '<div class="map-order__tug"><i></i></div>'
      + '<div class="map-order__ends"><span>' + esc(II.utils.isPlayerKey(T.owner) ? 'You' : nameOf(T.owner)) + '</span><span>' + esc(nameOf(c.p.fid)) + '</span></div>'
      + (walled(T) ? AO.wallsLine(T, siegeOf(T, c.L.group)) : '')
      + AO.withRow(c.rows)
      + _peaceLine(c.p, T)
      + '<div class="map-order__btns">' + btn('fight', 'gladii', 'Fight', 'red', nobody || _peaceWith(c.p, T) === 'pact') + btn('auto', '', 'Auto-resolve') + '</div>';
    c.el.classList.toggle('map-order--wide', c.rows.length > 4);
    const tug = c.el.querySelector('.map-order__tug');
    if (tug && od) tug.style.setProperty('--share', od.share + '%');
    const sid = String(T.id), routes = [];
    c.L.group.forEach(h => { if (!routes.some(q => String(q[0]) === String(h.locationId))) routes.push([h.locationId, sid, 'attack']); });
    const view = AO.battleMap(sid, c.rows, routes);
    (II.support ? II.support.aiDefenders(T, c.p.fid) : []).forEach(a => {
      const loc = String(a.locationId);
      view.rings[a.id] = 'in'; view.kinds[loc] = 'march';
      if (!routes.some(q => String(q[0]) === loc)) routes.push([loc, sid, 'march']);
    });
    // with others round its battle it stands off its town (army-orders.js), once where it stands is settled
    const places = Object.keys(view.kinds).concat(routes.map(q => String(q[0])));
    if (places.length > 2 && !c.off) c.off = AO.standOff(c.el, sid, places);
    view.off = !!c.off; view.cardEl = c.el; view.tap = tap;
    AO.focus(view);
    place();
  }
  // On the town's chip, or off it as it stands: in the replay's layer (it covers the map) by the screen, else on the map.
  function place() {
    if (!_card) return;
    const c = II.map.chipScreen(_card.L.T.id), off = _card.off;   // the town's chip as the map shows it (2D or 3D)
    if (!c) return;
    let x = c.x + (off ? off.dx : 0), y = c.y - c.half + (off ? off.dy : 0);
    if (_card.el.parentNode && _card.el.parentNode.id !== 'maparea') {
      const m = document.getElementById('maparea').getBoundingClientRect();
      x += m.left; y += m.top;
    }
    _card.el.style.left = Math.round(x) + 'px';
    _card.el.style.top = Math.round(y) + 'px';
  }
  // placed again only when the map moved or changed (II.map.viewKey): a read and a write every frame laid the page out again
  function follow() {
    _raf = 0;
    if (!_card) return;
    const k = II.map.viewKey ? II.map.viewKey() : '';
    if (!k || k !== _card.placedAt) { _card.placedAt = k; place(); }
    _raf = requestAnimationFrame(follow);
  }
  function closeCard() {
    if (_raf) { cancelAnimationFrame(_raf); _raf = 0; }
    if (_card) {
      if (_card.overlay) _card.overlay.removeEventListener('click', _card.onOverlay);
      if (_card.el.parentNode) _card.el.parentNode.removeChild(_card.el);
    }
    _card = null;
    if (II.armyOrders) II.armyOrders.focus(null);
  }
  // A marker of those that could come, tapped on the map: the next of them in, or all of them out.
  function tap(hit) {
    if (!_card) return;
    const there = _card.rows.filter(n => {
      const a = G.armies[n.id];
      return a && String(a.locationId) === String(hit.locationId) && (a.faction || '') === (hit.faction || '');
    });
    if (!there.length) return;
    const out = there.find(n => !n.on);
    if (out) out.on = true; else there.forEach(n => { n.on = false; });
    show(_card);
  }
  // The replay's layer covers the map: a tap on it, away from the cards, is a tap on the map.
  function onOverlayTap(ev) {
    if (ev.target.closest && ev.target.closest('.map-order, #ai-replay-card')) return;
    if (typeof mapCanvas === 'undefined' || !II.map.pick) return;
    // what the map shows under the tap (2D or 3D: II.map.pick, the host's marker first)
    const b = mapCanvas.getBoundingClientRect();
    const hit = II.map.pick((ev.clientX - b.left) * (mapW / b.width), (ev.clientY - b.top) * (mapH / b.height)).army;
    if (hit && hit.army) tap(hit.army);
  }

  /** The card for a waiting battle: the map on its town, narrowed to it; done(held) once decided — after its
   *  battle or its result card is closed; done(null) when it came to nothing (its town no longer its owner's,
   *  its hosts gone). */
  // A power's peace offer or demand still waiting, asked before its attack's card (the user, 2026-12-14: C48, C49):
  // accepted, the war is over and the attack drops (live: canWage, W10); refused, its battle comes. Its terms are
  // then answered on the war as you see it, before the battles they would follow.
  const _PLEAS = ['peace_counter_offer', 'ai_peace_demand'], _asked = new Set();   // (each asked once)
  function _pleaFrom(fid) {
    const q = (G.diplomacy && G.diplomacy.pending) || [];
    return q.find(e => e && e.factionId === fid && _PLEAS.indexOf(e.kind) >= 0 && !_asked.has(e.id) && !diploEventLapse(e)) || null;
  }
  function _askPlea(ev, then) {
    _asked.add(ev.id);
    const card = II.diplomacyCards.cardFor(ev, accepted => {
      if ((G.diplomacy.pending || []).indexOf(ev) >= 0) diploResolveEvent(ev, accepted);   // (answered once)
      G.diplomacy._evShown = (G.diplomacy._evShown || 0) + 1;
      // once its card has closed — and its scene (a peace's: the replay waits for it, the user 2026-12-14)
      setTimeout(() => (II.cutscene ? II.cutscene.whenDone(then) : then()), 0);
    });
    showEventPopup(Object.assign(card, { now: true }));
  }

  function offer(id, done) {
    const p0 = list().find(q => q.id === id);
    const plea = p0 && _pleaFrom(p0.fid);
    if (plea) { _askPlea(plea, () => offer(id, done)); return true; }
    if (p0 && p0.sea) return II.seaDefence.offer(p0, done);   // at sea: live-defence-sea.js
    const p = p0, L = p && live(p);
    if (!L) { if (p) drop(p); if (done) done(null); return false; }
    II.map.centreOn(L.T, { atLeast: 'battle' });
    const el = document.createElement('div');
    el.className = 'map-order map-order--defend';
    const overlay = document.getElementById('ai-replay-overlay');
    (overlay || document.getElementById('maparea')).appendChild(el);
    const AO = II.armyOrders;
    const rows = (II.support ? II.support.forDefence(L.T, p.fid) : []).map(a => ({ id: a.id, name: AO.allyName(a), where: R(a.locationId).name, men: men(a), on: false }));
    _card = { p, L, el, rows, off: null, overlay, done };
    if (!walled(L.T) && II.battleMode && II.battleMode.ahead) II.battleMode.ahead();
    if (overlay) { _card.onOverlay = onOverlayTap; overlay.addEventListener('click', onOverlayTap); }
    el.addEventListener('click', ev => {
      if (!_card) return;
      const ally = ev.target.closest && ev.target.closest('[data-ally]');
      if (ally) {
        ev.stopPropagation();
        const n = _card.rows.find(q => q.id === ally.getAttribute('data-ally'));
        if (n) { n.on = !n.on; show(_card); }
        return;
      }
      const b = ev.target.closest && ev.target.closest('[data-order]');
      if (!b || b.disabled) return;
      ev.stopPropagation();
      const picks = picksOf(_card);
      // at peace with the attacker (W15): to fight, your peace ends first; bound by a treaty, the town fights alone
      const pw = _peaceWith(p, L.T), yoursIn = !!picks.length || inTown(L.T).some(isMine);
      if (b.getAttribute('data-order') === 'fight') {
        if (pw === 'pact' || (pw === 'peace' && !_endPeaceToFight(p))) return;
        fight(p, done, picks);
      } else if (pw && yoursIn) {
        if (pw === 'peace' && _endPeaceToFight(p)) auto(p, done, picks); else auto(p, done, [], true);
      } else auto(p, done, picks);
    });
    show(_card);
    if (!_raf) _raf = requestAnimationFrame(follow);
    return true;
  }

  /** Auto-resolve: decided now; its result card over the map if any of the player's were in it, Continue → done. */
  function auto(p, done, picks, alone) {
    closeCard();
    const d = decide(p, picks, alone);
    if (!d) { if (done) done(null); return; }
    if (!d.mine) { if (done) done(d.held); return; }   // an ally's, none of yours sent: as AI against AI
    const lost = d.r.attackerLost || {}, dl = d.r.defenderLost || {}, n = (o, k) => Math.max(0, o[k] || 0);
    const inf = o => n(o, 'troops') + n(o, 'lightInf');
    const card = {
      atkInfLost: inf(lost) * per(), atkCavLost: n(lost, 'cavalry') * per(), atkArcLost: n(lost, 'archers') * per(),
      atkInfLeft: Math.max(0, inf(d.view) - inf(lost)) * per(), atkCavLeft: Math.max(0, n(d.view, 'cavalry') - n(lost, 'cavalry')) * per(),
      atkArcLeft: Math.max(0, n(d.view, 'archers') - n(lost, 'archers')) * per(),
      defInfLost: inf(dl) * per(), defCavLost: n(dl, 'cavalry') * per(), defArcLost: n(dl, 'archers') * per(),
      defInfLeft: Math.max(0, inf(d.eff) - inf(dl)) * per(), defCavLeft: Math.max(0, n(d.eff, 'cavalry') - n(dl, 'cavalry')) * per(),
      defArcLeft: Math.max(0, n(d.eff, 'archers') - n(dl, 'archers')) * per(),
    };
    const had = men(d.eff), share = had ? (inf(dl) + n(dl, 'cavalry') + n(dl, 'archers')) / had : 0;
    window._brcShown = false;
    window._accumulateBattleTierUnlocks = true;
    window._battleTierUnlockBuffer = [];
    const overlay = document.getElementById('ai-replay-overlay');
    if (overlay) overlay.classList.add('is-away');   // the result card over the map, not under the replay
    showBattleResultCard(Object.assign(card, {
      attackerWon: d.r.win, attackerName: nameOf(p.fid), defenderName: II.flavour.playerName(),
      attackerOwner: p.fid, defenderOwner: pk(), playerIsAttacker: false, defenderRegionName: d.T.name,
      honor: d.held ? (share < 0.2 ? 'Decisive Victory' : share < 0.4 ? 'Hard-Won Victory' : 'Pyrrhic Victory') : (share > 0.75 ? 'Crushing Defeat' : 'Defeat'),
      contextLine: 'Auto-resolved', noMorale: true,
      onContinue: () => {
        hideBattleResultCard();
        window._accumulateBattleTierUnlocks = false;
        if (overlay) overlay.classList.remove('is-away');
        if (typeof refresh === 'function') refresh();
        if (done) done(d.held);
      },
    }));
  }

  /** Fight: the field battle at the town — the armies in it, those sent, an AI ally's from next door and its
   *  garrison in the attacker's seat (the side you command), the attacking group as the side across the field
   *  (battle.js reads battleContext.hosts and .defence); the town's own ground. done(held) once back on the map. */
  function fight(p, done, picks) {
    closeCard();
    const L = live(p);
    if (!L) { drop(p); if (done) done(null); return; }
    if (walled(L.T)) { fightStorm(p, L, done); return; }
    const T = L.T, armies = inTown(T).concat((picks || []), II.support ? II.support.aiDefenders(T, p.fid) : []), gar = II.siege.garrisonForce(T);
    const force = armies.concat(gar.units.length ? [gar] : []);
    if (!force.length) { auto(p, done, picks); return; }   // no one to fight it: it falls as decided
    const lead = armies.find(isMine) || armies[0] || null, gen = lead && II.generals.battleCommander(lead);   // (a subject's alone in it leads)
    const pseudo = { id: T.id, name: gen ? gen.name + "'s Army" : T.name, owner: pk(), fort: 0, income: 0, road: false };
    LINES.forEach(([k]) => { pseudo[k] = force.reduce((s, a) => s + (a[k] || 0), 0); });
    if (lead && force[0] !== lead) force.splice(force.indexOf(lead), 1), force.unshift(lead);   // the per-class cap trims the others first
    const figs = buildAttackerFigureList(force);
    pseudo._unitFigureList = figs ? figs.list : null;
    pseudo._assaultArmyCount = Math.max(force.length, L.group.length);
    const ground = II.terrain.forBattle(T, L.lead.locationId, { walls: false });
    const ids = gar.units.map(u => u.id), map = {};
    if (figs && figs.scaled) ids.forEach(id => { if (figs.figureMap[id]) map[id] = figs.figureMap[id]; });
    const ctx = { type: 'field', terrain: ground.terrain, cover: ground.cover, weatherAt: T, hosts: L.group.map(h => h.id),
      defence: { id: p.id, garrison: ids.filter(id => id.indexOf('gar') === 0), figureMap: map } };
    if (ground.river) { ctx.river = ground.river; ctx.frozen = ground.frozen; }
    if (ground.landing) ctx.navalInvasion = true;   // a strait crossed by boat: the sea behind them
    // the attackers where they stand, the town's name and ground, no walls and no garrison of their own
    const camp = Object.assign({}, T, { id: L.lead.locationId, owner: p.fid, troops: 0, lightInf: 0, cavalry: 0, archers: 0, fort: 0, specials: null });
    window._pendingArmyBattleId = lead ? lead.id : null;
    if (lead && armies.length > 1) lead._combinedParticipants = armies.map(a => a.id);
    if (lead && figs && figs.scaled) lead._combinedFigureMap = figs.figureMap;
    if (II.support) II.support.mark(armies);
    if (II.battleSim) II.battleSim.options.scouted = true;   // they stand at your gates
    battle(p, pseudo, camp, ctx, done);
  }
  /** The storm from the walls: its sides true, the attacking group its attackers (their figures their own, by
   *  unit), the town its own garrison with the player's armies in it (battle.js reads battleContext.hosts and
   *  .defence; siege-battle.js o.defending). */
  function fightStorm(p, L, done) {
    const T = L.T, armies = inTown(T);
    if (!armies.length && !men(T)) { auto(p, done); return; }   // no one on the walls: it falls as decided
    const figs = buildAttackerFigureList(L.group), rec = siegeOf(T, L.group), ground = II.terrain.forBattle(T, L.lead.locationId, { walls: true });
    const pseudo = { id: T.id, name: nameOf(p.fid), owner: p.fid, fort: 0, income: 0, road: false };
    LINES.forEach(([k]) => { pseudo[k] = L.group.reduce((s, a) => s + (a[k] || 0), 0); });
    pseudo._unitFigureList = figs ? figs.list : null;
    pseudo._assaultArmyCount = Math.max(L.group.length, armies.length + 1);
    const ctx = { type: 'land_siege', siege: typeof getSiegeContext === 'function' ? getSiegeContext(T.id, L.lead.id) : null, storm: II.siege.stormOf(rec, T.id),
      terrain: ground.terrain, cover: ground.cover, hosts: armies.map(a => a.id), defence: { id: p.id, storm: true, lead: L.lead.generalId || null, figureMap: figs && figs.scaled ? figs.figureMap : null } };
    window._pendingArmyBattleId = null;
    if (II.support) II.support.mark(armies);
    battle(p, pseudo, T, ctx, done);
  }
  // Into the battle, the replay stepping aside; back on the map (the result card's Continue: battle-hud.js
  // returnToCampaign) → done(held).
  function battle(p, pseudo, foe, ctx, done) {
    const overlay = document.getElementById('ai-replay-overlay');
    if (overlay) overlay.classList.add('is-away');
    _fight = { p, held: null };
    startBattle(pseudo, foe, { battleContext: ctx });
    (function back() {
      if (G.phase === 'battle' || document.body.classList.contains('battle-fullscreen')) { setTimeout(back, 250); return; }
      const held = _fight ? _fight.held : null;
      _fight = null;
      if (overlay) overlay.classList.remove('is-away');
      if (done) done(held);
    })();
  }

  /** battle.js, its result (a defence's): won — the town held. The field: the attackers' losses are on their
   *  hosts already (battle.js); here the armies on the player's side (their units, XP, generals: armies.js
   *  resolveArmyBattle; those sent stay home) and the garrison's survivors. A storm: the player's are done
   *  (battle.js); here the attackers', by unit, and the lesson for the player's. Then the town held or taken (ai.js). */
  function settle(d, won, attribution, facts) {   // facts: the battle's, for the reactions (battle.js _battleFacts)
    const p = list().find(q => q.id === d.id);
    if (!p) return;
    drop(p);
    const T = R(p.targetId), ids = inTown(T).filter(isMine).map(a => a.id);
    // (an AI commander of a subject's army wiped out in it goes with it)
    const guests = inTown(T).filter(a => !isMine(a)).map(a => (typeof armyGeneral === 'function' ? armyGeneral(a) : null)).filter(g => g && g.faction);
    if (d.storm) {
      const was = p.hostIds.map(id => G.armies[id]).filter(Boolean), first = G.armies[p.leadId] || was[0];
      const gens = was.map(h => (typeof armyGeneral === 'function' ? armyGeneral(h) : null)).filter(Boolean);
      if (first) {
        if (was.length > 1) first._combinedParticipants = was.map(h => h.id);
        if (d.figureMap) first._combinedFigureMap = d.figureMap;
        window.resolveArmyBattle(first.id, 0, 0, !won, attribution);
      }
      gens.forEach(g => { if (!g.armyId && g.faction) delete G.generals[g.id]; });   // (an AI commander goes with his host)
      inTown(T).filter(a => isMine(a) || isGuest(a, T)).forEach(a => {
        if (typeof grantArmyBattleExperience === 'function') grantArmyBattleExperience(a, isMine(a) ? pk() : armyFidForVeterancy(a), { won, stacksLost: 0 });
        if (!isMine(a)) { if (typeof _aiAwardGeneralXP === 'function') _aiAwardGeneralXP(armyGeneral(a), won); return; }
        const g = typeof armyGeneral === 'function' ? armyGeneral(a) : null;
        if (g && typeof awardGeneralXP === 'function') awardGeneralXP(g, won);
      });
    } else {
      if (window._pendingArmyBattleId) {
        const pid = window._pendingArmyBattleId;
        window._pendingArmyBattleId = null;
        window.resolveArmyBattle(pid, 0, 0, won, attribution);
      }
      II.siege.garrisonBack(T, d.garrison, attribution && attribution.survivorsByUnitId, d.figureMap);
    }
    guests.forEach(g => { if (!g.armyId || !G.armies[g.armyId]) delete G.generals[g.id]; });
    const hosts = p.hostIds.map(id => G.armies[id]).filter(Boolean), lead = G.armies[p.leadId] || hosts[0];
    if (won) {
      if (lead && typeof _aiAwardGeneralXP === 'function') _aiAwardGeneralXP(armyGeneral(lead), false);
      if (actions.recordBattle) actions.recordBattle({ at: T.id, from: p.fromId, att: p.fid, def: T.owner, win: 'def', facts: facts ? Object.assign({}, facts, { now: true }) : null });
    } else if (lead) {
      // taken, as the AI's turn takes a town — the losses counted already; the town alone, so no army of
      // yours is counted twice
      const none = { win: true, attackerLost: {}, defenderLost: {} };
      outcome(p, lead, [lead].concat(hosts.filter(h => h !== lead)), T, T, none);
    }
    if (_fight) _fight.held = won || !lead;
    after(p, T, won || !lead, ids);
  }

  /** Every battle still waiting, decided at once (the replay over without its card; one left from an
   *  earlier turn as the next one's AI moves — its card, if open, closed). */
  function settleRest() {
    if (_card) closeCard();
    if (II.seaDefence) II.seaDefence.closeCard();
    list().slice().forEach(p => (p.sea ? II.seaDefence && II.seaDefence.decide(p) : decide(p)));
  }

  // A save loaded with a battle still waiting (saved as the turn ended, before the replay reached it):
  // offered on the map, one after another, once the campaign is on screen and nothing else is — no card, scene,
  // sitting or moment on the map (bug list W11: a peace offer answered first drops the attacks it ends, W10).
  function resume() {
    recheck();
    if (_card || _fight || !enabled() || (II.frontDoor && II.frontDoor.stage() !== 'game')) return;
    if (document.getElementById('ai-replay-overlay') || document.querySelector('.ii-modal--open')) return;
    const ev = document.getElementById('eventscreen');
    if ((ev && ev.style.display === 'flex') || document.getElementById('pol-overlay')) return;
    if ((II.cutscene && II.cutscene.isPlaying()) || (II.mapFx && II.mapFx.moments && II.mapFx.moments.playing())) return;
    if (document.body.classList.contains('battle-result-visible')) return;   // nor over the last battle's result (W16)
    const p = list().find(q => !_claimed.has(q.id));
    if (p) offer(p.id, () => {});
  }
  setInterval(() => { if (II.endturn.working && II.endturn.working()) return; if (typeof G !== 'undefined' && G && Array.isArray(G.pendingDefence) && G.pendingDefence.length) resume(); }, 1500);

  /** A war's end (a peace, a truce, a pact: diplomacy.js, beside II.siege.liftBarred), and every poll: an open defence card
   *  whose battle no longer stands goes at once, as one that came to nothing — the replay waiting on it goes on. */
  function recheck() {
    if (_card && !_fight && !live(_card.p)) {
      const c = _card;
      closeCard();
      drop(c.p);
      if (c.done) c.done(null);
    }
    if (II.seaDefence && II.seaDefence.recheck) II.seaDefence.recheck();
  }

  /** End Turn's: a battle still waiting is yours to answer first (decisions.js endTurnBlocked; bug list W12) — its card
   *  open, or opened now. True while one is up; false when none waits (those that no longer stand drop). */
  function openWaiting() {
    if (_card || _fight || (II.seaDefence && II.seaDefence.open && II.seaDefence.open())) return true;
    if (!enabled()) return false;
    for (const p of list().slice()) {
      if (p.sea ? II.seaDefence && II.seaDefence.offer(p, () => {}) : offer(p.id, () => {})) return true;
    }
    return false;
  }

  /** A load: the battles this page's turns claimed are the old campaign's — the loaded save's waiting battles are offered
   *  (resume), none skipped as claimed (bug list W4); a card open goes. */
  function reset() {
    _claimed.clear();
    if (_card) closeCard();
    if (II.seaDefence) II.seaDefence.closeCard();
  }

  // forget(p): a waiting battle decided elsewhere (live-defence-sea.js) leaves the list
  II.liveDefence = Object.assign(II.liveDefence || {}, { enabled, busy, claim, claimSea, offer, settle, settleRest, recheck, openWaiting, reset, driveOut, forget: drop });
})();

;
// js/live-defence-sea.js
// ─────────────────────────────────────────────────────────────────────────────
// live-defence-sea.js — defending at sea, live (naval-v2.md §22, bug A29). II.seaDefence.
//
// An AI fleet's attack on the player's fleets is not decided in the AI's turn: ai.js _aiFleetEngage claims it
// (live-defence.js claimSea: the AI fleet stops, spent; G.pendingDefence keeps it, the save too), and the end-turn replay
// stops at its card, where the map pans to the player's fleets and the defence card hangs under them: their chance of
// holding (army-orders-sea.js, the attackers' turned round), the tug, Fight — the sea battle, the player in the defender's
// seat — or Auto-resolve, as the AI's turn would have, with the sea's result card. The player's fleets in the zone defend
// together, as they always have (no one comes from next door at sea). Either way through applyNavalOutcome.
// Load order: after live-defence.js, army-orders-sea.js and battle-naval.js.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const pk = () => II.utils.playerKey();
  const nameOf = fid => (FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const btn = (act, glyph, word, mod) => '<button type="button" class="map-order__btn' + (mod ? ' map-order__btn--' + mod : '') + '" data-order="' + act + '">'
    + (glyph ? '<span class="roman-ico roman-ico--' + glyph + '" aria-hidden="true"></span>' : '') + word + '</button>';

  /** A waiting battle at sea as things stand: the AI's fleet afloat in the zone or beside it, the player's fleets still in it,
   *  and its power still at war with the player (a peace or truce made since ends it: bug list W10; a minor has no
   *  record) → { z, lead, mine } | null. */
  function live(p) {
    const z = String(p.targetId), lead = G.armies[p.leadId];
    if (!lead || !(lead.ships || []).length) return null;
    const rec = G.diplomacy && G.diplomacy.factions && G.diplomacy.factions[p.fid];
    if (rec && rec.state !== 'war') return null;
    if (String(lead.locationId) !== z && adj(lead.locationId).map(String).indexOf(z) < 0) return null;
    const mine = II.armies.fleetsAt(z, pk());
    return mine.length ? { z, lead, mine } : null;
  }
  /** Decided at once, as the AI's turn would have → { held, res, atk, def, z }, or null when it came to nothing. */
  function decide(p) {
    const L = live(p);
    II.liveDefence.forget(p);
    if (!L) return null;
    const def = II.armies.fleetsAsOne(L.mine), res = navalQuickBattle(L.lead, def, { terrain: II.armies.seaTerrainOf(L.z), zone: L.z });
    applyNavalOutcome(L.lead, def, L.z, res, { ai: true });
    if (typeof refresh === 'function') refresh();
    return { held: !res.win, res, atk: L.lead, def, z: L.z };
  }

  // ── The defence card: under the player's fleets, the order card's shape (army-orders.js) ──
  let _card = null, _raf = 0;
  function show(c) {
    const ch = II.seaOrders.chance([c.L.lead], c.L.mine, c.L.z, () => { if (_card === c) show(c); });
    const od = ch && { lo: 100 - ch.hi, hi: 100 - ch.lo, tone: ch.tone === 'good' ? 'bad' : ch.tone === 'bad' ? 'good' : 'even' };
    c.el.innerHTML = '<div class="map-order__head"><span class="roman-ico roman-ico--scutum" aria-hidden="true"></span>'
      + '<span class="map-order__name">' + esc(II.seaOrders.zoneName(c.L.z)) + '</span>'
      + '<span class="map-order__odds map-order__odds--' + (od ? od.tone : 'unknown') + '">' + (od ? od.lo + '–' + od.hi + ' %' : '…') + '</span></div>'
      + '<div class="map-order__tug"><i></i></div>'
      + '<div class="map-order__ends"><span>You</span><span>' + esc(nameOf(c.p.fid)) + '</span></div>'
      + '<div class="map-order__btns">' + btn('fight', 'rostrum', 'Fight', 'red') + btn('auto', '', 'Auto-resolve') + '</div>';
    c.el.querySelector('.map-order__tug').style.setProperty('--share', II.seaOrders.share(c.L.mine, [c.L.lead]) + '%');
    const rings = {};
    c.L.mine.forEach(a => { rings[a.id] = 'in'; });
    const from = String(c.L.lead.locationId), routes = from !== c.L.z ? [[from, c.L.z, 'attack']] : [];   // where they come from, in red
    II.armyOrders.focus({ kinds: { [c.L.z]: 'attack' }, routes, rings, open: null, off: false, cardEl: c.el });
    place();
  }
  // Under the player's fleets: in the replay's layer (it covers the map) by the screen, else on the map. While the 3D
  // camera has them behind it (the map still gliding there) they are nowhere on the screen: the card waits unseen, and
  // past UNSEEN_MS stands in the map's middle, as the turn waits for its answer (bug list B31). → whether it is placed
  const UNSEEN_MS = 1500;
  function place() {
    if (!_card) return true;
    const a = II.seaOrders.anchor(_card.L.z, _card.L.mine);
    let q = a && II.map.toScreen(a);
    if (!q) {
      _card.unseen = _card.unseen || performance.now();
      if (performance.now() - _card.unseen < UNSEEN_MS) { _card.el.hidden = true; return false; }
      const m = document.getElementById('maparea');
      q = { x: m.clientWidth / 2, y: m.clientHeight / 3 };
    } else _card.unseen = 0;
    _card.el.hidden = false;
    let x = q.x, y = q.y;
    if (_card.el.parentNode && _card.el.parentNode.id !== 'maparea') {
      const m = document.getElementById('maparea').getBoundingClientRect();
      x += m.left; y += m.top;
    }
    _card.el.style.left = Math.round(x) + 'px';
    _card.el.style.top = Math.round(y) + 'px';
    return true;
  }
  // placed again only when the map moved or changed (II.map.viewKey): a read and a write every frame laid the page out again
  function follow() {
    _raf = 0;
    if (!_card) return;
    const k = II.map.viewKey ? II.map.viewKey() : '';
    if (!k || k !== _card.placedAt) _card.placedAt = place() ? k : null;
    _raf = requestAnimationFrame(follow);
  }
  function closeCard() {
    if (_raf) { cancelAnimationFrame(_raf); _raf = 0; }
    if (_card && _card.el.parentNode) _card.el.parentNode.removeChild(_card.el);
    _card = null;
    if (II.armyOrders) II.armyOrders.focus(null);
  }

  /** The card for a waiting battle at sea: the map on the player's fleets; done(held) once decided — after the battle or its
   *  result card is closed; done(null) when it came to nothing (the AI's fleet gone, the player's sailed away). */
  function offer(p, done) {
    const L = live(p);
    if (!L) { II.liveDefence.forget(p); if (done) done(null); return false; }
    const c = II.seaOrders.anchor(L.z, L.mine);          // (their ships, not the zone's middle: close in, they lay out of view)
    if (c) II.map.centreOn(c, { atLeast: 'battle' });
    const el = document.createElement('div');
    el.className = 'map-order map-order--defend map-order--sea';
    (document.getElementById('ai-replay-overlay') || document.getElementById('maparea')).appendChild(el);
    _card = { p, L, el, done };
    if (II.battleMode && II.battleMode.ahead) II.battleMode.ahead(true);
    el.addEventListener('click', ev => {
      const b = ev.target.closest && ev.target.closest('[data-order]');
      if (!b || !_card) return;
      ev.stopPropagation();
      if (b.getAttribute('data-order') === 'fight') fight(p, done); else auto(p, done);
    });
    show(_card);
    if (!_raf) _raf = requestAnimationFrame(follow);
    return true;
  }

  /** Auto-resolve: decided now, the sea's result card over the map; Continue → done(held). */
  function auto(p, done) {
    closeCard();
    const d = decide(p);
    if (!d) { if (done) done(null); return; }
    const overlay = document.getElementById('ai-replay-overlay');
    if (overlay) overlay.classList.add('is-away');   // the result card over the map, not under the replay
    II.naval.autoResult(d.atk, d.def, d.res, d.z, () => {
      if (overlay) overlay.classList.remove('is-away');
      if (done) done(d.held);
    });
  }

  /** Fight: the sea battle, the player's fleets in the zone in the defender's seat; done(held) once back on the map. */
  function fight(p, done) {
    closeCard();
    const L = live(p);
    II.liveDefence.forget(p);
    if (!L) { if (done) done(null); return; }
    const overlay = document.getElementById('ai-replay-overlay');
    if (overlay) overlay.classList.add('is-away');
    let held = null;
    startNavalBattle(L.lead, II.armies.fleetsAsOne(L.mine), { zoneId: L.z, terrain: II.armies.seaTerrainOf(L.z), onResult: res => { held = !res.win; } });
    (function back() {
      if (G.phase === 'battle' || document.body.classList.contains('battle-fullscreen')) { setTimeout(back, 250); return; }
      if (overlay) overlay.classList.remove('is-away');
      if (done) done(held);
    })();
  }

  /** An open card whose battle no longer stands (the war over, a fleet gone) goes at once, as one that came to nothing
   *  (live-defence.js recheck). */
  function recheck() {
    if (!_card || live(_card.p)) return;
    const c = _card;
    closeCard();
    II.liveDefence.forget(c.p);
    if (c.done) c.done(null);
  }

  II.seaDefence = Object.assign(II.seaDefence || {}, { offer, decide, closeCard, recheck, open: () => !!_card });
})();

;
