// js/army-orders.js
// ─────────────────────────────────────────────────────────────────────────────
// army-orders.js — orders on the map (campaign UI rework, slice 1). II.armyOrders.
//
// With one of your armies or fleets selected and free to act, the places it can go light up
// on the map — gold to march or sail, red to attack, green to land the troops a fleet carries,
// gold on the water where a fleet alongside can take your army aboard, grey where an attack is
// barred (no contact, a treaty, the siege the army is locked in). map-territory.js draws them
// as region marks (map-regions.js), map.js lights the targets' name chips (map-city-labels.js)
// and draws a dashed route to each. Clicking gold or green gives the order; clicking red or
// grey opens that city's chip into the order: the tug-of-war of the two forces, the chance of
// winning as a band, and Attack / Besiege / Pull out — or the reason it can't be attacked. The band
// and the tug show what you know of its men: all of them (an agent there, espionage.js); only the
// hosts on it you've scouted — '70–85 %*', "* Garrison not counted"; or nothing — a '?'.
// Your other armies on the tile join the attack (armies.js armyCoLocatedAllies): each is a
// toggle in the order, counted in the odds while it's on, and Attack takes them along.
//
// The rules are the game's own: getMarchTargets for the march, the enemy
// neighbours and their war gates, the siege lock, the fleet's coasts, the fleets alongside.
// The odds are the auto-resolve's own reckoning of the fight (ai-battle.js quickBattle).
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  const BAND = 15;                 // the chance band's width, in points

  /** The selected army when it is yours and free to act on the campaign map. */
  function selected() {
    if (typeof G === 'undefined' || !G || G.phase !== 'campaign' || !G.selectedArmy || !G.armies) return null;
    const a = G.armies[G.selectedArmy];
    return a && II.utils.isPlayerKey(a.faction) && !a.acted ? a : null;
  }
  /** The waiting general whose panel shows, while he may still ride this turn: a host that only marches. */
  function rider() {
    if (typeof G === 'undefined' || !G || G.phase !== 'campaign' || !II.ui.armyBar || !II.ui.armyBar.deployGeneral) return null;
    const g = II.ui.armyBar.deployGeneral();
    if (!g || !II.generals.rideTargets(g).length) return null;
    return { id: 'gen:' + g.id, locationId: g.homeRegionId, faction: II.utils.playerKey(), rider: g };
  }

  const nameOf = id => { const r = R(id); return r ? r.name : String(id); };

  // Why an attack on r is barred — the war gate's own refusals (canWage, diplomacy.js), so the order
  // never offers an attack armyAttack refuses: your own subject (its land is open to your armies — a
  // march), no contact, peace, a treaty. A truce isn't barred here: the attack offers to break it.
  // Minors with no record stay open.
  const _nameOf = fid => (typeof FACTION_DATA !== 'undefined' && FACTION_DATA[fid] && FACTION_DATA[fid].name) || fid;
  function gateOf(r) {
    const pk = II.utils.playerKey(), S = G.diplomacy && G.diplomacy.subjects, sub = S && S[r.owner];
    if (sub && sub.liege === pk) {
      const words = II.flavour.t('subjects') || {};
      return { why: 'Your ' + ((sub.stage && words[sub.stage]) || sub.type || 'subject') + ' — never attacked.', subject: true };
    }
    // (an AI power's client: its liege's record — attacking it is war with its liege, C45)
    const foe = II.diplomacy.warPartyOf(r.owner), client = foe !== r.owner;
    const f = G.diplomacy && G.diplomacy.factions ? G.diplomacy.factions[foe] : null;
    if (f) {
      // (a client's: "Carthage's client — at war with Carthage first: declare it in Diplomacy.")
      const theirs = client ? _nameOf(foe) + '\u2019s client \u2014 ' : '';
      if (!f.contact) return { why: theirs + (client ? 'no contact with ' + _nameOf(foe) + ' yet.' : 'No contact with them yet.') };
      if (f.state === 'peace' || f.state === 'cold_war' || f.state === 'trade') return { why: client ? theirs + 'at war with ' + _nameOf(foe) + ' first: declare it in Diplomacy.' : 'Not at war — declare war in Diplomacy first.', diplo: true };
      if (f.state === 'nap' || f.state === 'alliance' || f.state === 'vassal') return { why: 'A treaty protects them.', diplo: true };
      if (f.state === 'truce') return null;
    }
    if (typeof canWage === 'function' && !canWage(pk, r)) return { why: 'You cannot attack there.' };
    return null;
  }

  // Your armies on the same tile that may join an attack, and the ones you've left out of it
  // (kept until another army is selected). A fleet's landing is made by its own parties (partiesOf).
  let _left = new Set(), _leftFor = null;
  // Your armies next door you've called to this order's attack (armies-support.js): out until picked, for
  // this order alone.
  let _picked = new Set(), _pickedFor = null;
  function alliesOf(army) {
    if (_leftFor !== army.id) { _left = new Set(); _leftFor = army.id; _pickedFor = null; }
    if ((typeof isNavalArmy === 'function' && isNavalArmy(army)) || typeof armyCoLocatedAllies !== 'function') return [];
    return armyCoLocatedAllies(army);
  }
  // A fleet with the men of more than one general aboard: each party in or out of the landing, kept as the armies left
  // out are (armies-aboard.js). With one party alone there is nothing to choose: [].
  function partiesOf(fleet) {
    const ps = II.aboard.ashore(fleet);
    if (ps.length < 2) return [];
    const none = ps.every(p => _left.has(p.id));
    return ps.map(p => ({ id: p.id, name: p.gen ? p.gen.name : 'No general', men: p.men, on: none || !_left.has(p.id), gen: p.gen }));
  }
  const menOf = a => (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0);
  function allyName(a) {
    if (a.faction && !II.utils.isPlayerKey(a.faction)) return fac(a.faction).name;   // an ally's: its people's
    const g = typeof armyGeneral === 'function' ? armyGeneral(a) : null;
    return g ? g.name : (typeof isNavalArmy === 'function' && isNavalArmy(a) ? 'Fleet ' : 'Army ') + String(a.id).slice(-4);
  }

  // The chance of winning, as a band: the power ratio (your force against the city's garrison and
  // the hosts on it, behind its walls) mapped to a chance and rounded into a band, so the order
  // shows the odds without giving the result away. The force is the army and the allies joining.
  // hosts: count only these (the scouted hosts on a city whose garrison you haven't counted).
  // help: armies coming to its defence from next door (armies-support.js), counted on top.
  function odds(force, r, hosts, help) {
    if (typeof quickBattle !== 'function' || !force.length) return null;
    const LINE = ['troops', 'lightInf', 'cavalry', 'archers'];
    const joined = (base, list) => {
      const o = Object.assign({}, base, { units: (base.units || []).slice() });
      list.forEach(a => { LINE.forEach(k => { o[k] = (o[k] || 0) + (a[k] || 0); }); o.units = o.units.concat(a.units || []); });
      return o;
    };
    const lead = force[0], gen = II.generals.battleCommander(lead);
    const you = joined({ id: lead.homeRegionId, owner: lead.faction || lead.owner, locationId: lead.locationId, generalId: gen ? gen.id : null, fort: 0 }, force);
    const eff = hosts ? joined({ id: r.id, owner: hosts[0].faction || hosts[0].owner }, hosts) : typeof effectiveDefender === 'function' ? effectiveDefender(r) : r;
    const def = joined(eff, help || []);
    const sc = typeof getSiegeContext === 'function' ? getSiegeContext(r.id, lead.id) : null;
    def.fort = sc && sc.active ? sc.effectiveFort : (r.fort || 0);
    // as the fight would be fought: walls stormed by what this siege built, a landing on its shore
    const walled = Number(r.fort) > 0, rec = walled && G.sieges && G.sieges[r.id];
    const opts = walled ? { storm: II.siege.stormOf(rec && force.some(a => a.id === rec.armyId) ? rec : null, r.id), even: true }
      : typeof isNavalArmy === 'function' && isNavalArmy(lead) ? { field: _qbLanding(r), even: true } : { even: true };
    const ratio = quickBattle(you, def, opts).ratio;
    // (a storm's luck is wider than a field's: the auto-resolve's spread, and how far the reckoning falls from the battle)
    const k = walled ? 5 : 12, p = Math.pow(ratio, k) / (Math.pow(ratio, k) + 1);
    const lo = Math.max(0, Math.min(100 - BAND, Math.round((p - BAND / 200) * 20) * 5));
    const mid = lo + BAND / 2;
    return { you: ratio, them: 1, lo, hi: lo + BAND, tone: mid >= 60 ? 'good' : mid >= 40 ? 'even' : 'bad' };
  }

  // What you know of a city's defence: all of it (its garrison counted — an agent there, your
  // client, no fog), or only the hosts standing on it that you've scouted (the garrison not
  // counted: the odds are then at most what they show), or nothing. help: the hosts you've scouted
  // that will come to it from next door; unseen, those you haven't (armies-support.js).
  function defenceKnown(r) {
    const come = II.support ? II.support.aiDefenders(r, II.utils.playerKey()) : [];
    const help = come.filter(a => II.espionage.isHostScouted(a)), away = come.length - help.length;
    if (II.espionage.knows(r)) return { all: true, help, unseen: away };
    const hosts = Object.values(G.armies || {}).filter(a => a && II.support.defends(a, r));
    const seen = hosts.filter(a => II.espionage.isHostScouted(a));
    return { all: false, hosts: seen.length ? seen : null, unseen: hosts.length - seen.length + away, help };
  }

  /** Your subjects' armies under your order to attack r, beside it and free to join this army's attack (subjects-army.js). */
  function readyFor(army, r) {
    const there = II.subjects ? II.subjects.readyAt(r) : [];
    if (!there.length || !II.support) return [];
    const may = II.support.forAttack(army, r), ok = may.next.concat(may.here);
    return there.filter(a => ok.indexOf(a) >= 0);
  }

  // The town of yours these armies march out of, if it may rise once they have gone: "Ariminum may rise 14% · leave 2 units".
  function leavingLine(army, with_) {
    const r = R(army.locationId), v = r && !army.rider && II.settlement.ifLeft(r, [army].concat(with_ || []));
    return v ? r.name + ' may rise ' + Math.max(1, Math.round(v.rise * 100)) + '%' + (v.leave ? ' · leave\u00a0' + v.leave + (v.leave === 1 ? '\u00a0unit' : '\u00a0units') : '') : '';
  }
  const leavingHtml = line => (line ? '<div class="map-order__warn"><span class="roman-ico roman-ico--torch" aria-hidden="true"></span>' + _esc(line) + '</div>' : '');

  /** Where the army can go: { army, march, attack (id → order), land, board (zone → fleets), port (a fleet's harbours) }. */
  function targetsOf(army) {
    const out = { army, march: new Set(), attack: new Map(), land: new Set(), board: new Map(), port: new Set() };
    if (army.rider) { II.generals.rideTargets(army.rider).forEach(id => out.march.add(id)); return out; }
    const sea = typeof isSeaZone === 'function' ? isSeaZone : () => false;
    const fleet = typeof isNavalArmy === 'function' && isNavalArmy(army);
    const siegeId = typeof armyActiveSiegeCityId === 'function' ? armyActiveSiegeCityId(army.id) : null;
    // a besieging army holds its position until it pulls out (armies.js moveArmy)
    if (!siegeId && typeof getMarchTargets === 'function') getMarchTargets(army).forEach(id => out.march.add(String(id)));
    const men = a => (a.troops || 0) + (a.lightInf || 0) + (a.cavalry || 0) + (a.archers || 0);
    const strength = men(army);
    const allies = alliesOf(army).map(a => ({ id: a.id, name: allyName(a), men: men(a), on: !_left.has(a.id) }));
    const landing = fleet ? partiesOf(army) : [], sent = landing.filter(p => p.on).map(p => p.id);
    // a wounded general heals: his army holds — no march (getMarchTargets), no attack (generals.js)
    const heals = II.generals.woundTurns(typeof armyGeneral === 'function' ? armyGeneral(army) : null);
    adj(army.locationId).forEach(id => {
      const r = R(id), sid = String(id);
      if (!r || sea(id) || regionOwnedByPlayer(r) || r.owner === undefined) return;
      const besieged = !!siegeId && sid === String(siegeId);
      let gate = heals ? { why: 'Its general is healing — it holds ' + heals + ' more turn' + (heals === 1 ? '' : 's') + '.' }
        : siegeId && !besieged ? { why: 'Locked in the siege of ' + nameOf(siegeId) + ' — pull out of it first.' }
        : fleet && strength <= 0 ? { why: 'Warships cannot storm a city — embark troops first.' } : gateOf(r);
      // A truce stands: the attack breaks it, at its price (armyAttack asks).
      const fr = G.diplomacy && G.diplomacy.factions ? G.diplomacy.factions[II.diplomacy.warPartyOf(r.owner)] : null;   // (a client's: its liege's truce, C45)
      const truce = !gate && fr && fr.state === 'truce' ? (typeof fr.stateUntil === 'number' ? fr.stateUntil : true) : null;
      const sc = typeof getSiegeContext === 'function' ? getSiegeContext(id, army.id) : null;
      const active = sc ? sc.active : !!(G.sieges && G.sieges[id]);
      // the band and the tug show what you know: every defender, the scouted hosts alone
      // ('partial': its garrison, and any host not scouted, not counted), or nothing ('?')
      const dk = gate ? null : defenceKnown(r);
      // with it, only those the attack takes along (armies-support.js forAttack: armyAttack's own rule)
      const may = II.support ? new Set(II.support.forAttack(army, r).here.map(a => a.id)) : null;
      const withIt = may ? allies.filter(a => may.has(a.id)) : allies;
      const force = [landing.length ? II.aboard.landing(army, sent) : army].concat(withIt.filter(a => a.on).map(a => G.armies[a.id]));
      const ready = gate ? [] : readyFor(army, r);                       // your subjects waiting there: in from the start
      out.attack.set(sid, {
        id: sid, gate, besieged,
        canBesiege: !gate && (r.fort || 0) > 0 && strength >= 5 && !active && !siegeId,
        marchIn: out.march.has(sid),
        allies: withIt, landing,
        // (unknown: still computed for your side's figure, its band never shown)
        odds: gate ? null : odds(force.concat(ready), r, dk.all || !dk.hosts ? null : dk.hosts, dk.help),
        known: !!dk && dk.all,
        partial: dk && !dk.all && dk.hosts ? { unseen: dk.unseen } : null,
        dk, force,
        truce,
      });
    });
    // a fleet with no one aboard puts into a harbour of yours on its sea (with troops aboard they land there first)
    if (fleet && !(Array.isArray(army.units) && army.units.length) && strength <= 0 && typeof fleetPorts === 'function')
      fleetPorts(army).forEach(id => out.port.add(String(id)));
    if (fleet && Array.isArray(army.units) && army.units.length) {
      adj(army.locationId).forEach(id => {
        const r = R(id);
        if (r && !sea(id) && (regionOwnedByPlayer(r) || !r.owner)) out.land.add(String(id));   // where disembarkFleet lands
      });
    }
    // at sea (army-orders-sea.js): a zone where a people you're at war with has a fleet is a battle, not a sail; your fleets
    // lying beside this one join it, as armies standing together do
    if (fleet && II.seaOrders) {
      const beside = II.seaOrders.beside(army).map(a => ({ id: a.id, name: allyName(a), men: a.ships.length, unit: 'ships', on: !_left.has(a.id) }));
      II.seaOrders.targets(army).forEach((o, z) => {
        out.march.delete(z);
        out.attack.set(z, Object.assign(o, { allies: beside, force: [army].concat(beside.filter(a => a.on).map(a => G.armies[a.id])), odds: null }));
      });
    }
    if (!fleet && typeof _adjacentBoardableFleets === 'function') {
      _adjacentBoardableFleets(army).forEach(f => {
        const z = String(f.locationId);
        if (!out.board.has(z)) out.board.set(z, []);
        out.board.get(z).push(f);
      });
    }
    return out;
  }

  // ── this frame's lit places (prepare() runs once per paint, from map-territory.js) ──
  let _lit = null;     // the targets, while orders show
  let _kinds = null;   // id → 'march' | 'attack' | 'gated' | 'land' | 'board' | 'port'
  // A paint at a view that isn't the player's (map-view.js's zoom cache, at the country zoom): no
  // orders in it, and the live ones — the open order with them — stay as they are.
  const offView = () => !!(II.map && II.map.offView && II.map.offView());
  // A battle the map narrows to (live-defence.js: a town of yours attacked): its places lit as given, its
  // routes drawn, its town's chip under its card — no army's orders meanwhile. f: { kinds: { id: kind |
  // 'adj' (a dotted outline: could come, not committed) }, routes: [[fromId, toId, kind | colour]], rings:
  // { armyId: 'in' | 'could' }, open: the town, off: its card stands off it (the town's chip stays, a line ties
  // them), cardEl, tap(army): a marker tapped } | null. An open order with other armies round its battle
  // narrows the map the same way (_open.map).
  // f.pick(id): the focus is a choice (Reinforce: the town to send to) — a lit place clicked is picked; a
  // click anywhere else, Esc, or the city's dock closing lets it go.
  // f.any: its dotted places can be picked too, seas with them (a long march, army-marches.js).
  // f.end(): called once, when the focus goes or another takes its place.
  // f.quiet: shown alone — a subject's road (city-dock-subjects.js); the map's clicks are its own.
  let _focus = null;
  function focus(f) {
    const was = _focus;
    _focus = f || null;
    if (was && was.end && was !== _focus) was.end();
    if (_focus && _open) close();
    if (II.nav) {
      // above the city's dock: Esc lets the choice go and leaves the dock open
      if (picking()) II.nav.registerLayer('map:pick', { priority: II.nav.NAV_PRI.NESTED_POPOVER, isOpen: picking, close: () => focus(null), label: 'Pick' });
      else II.nav.unregisterLayer('map:pick');
    }
    if (typeof drawMap === 'function') drawMap();
  }
  const picking = () => !!(_focus && _focus.pick);
  const narrowed = () => _focus || (_open && _open.map) || null;
  /** A marker's armies in the battle the map is narrowed to: 'in' (the selected host's ring), 'could' (the
   *  hovered host's), or null. */
  function ringOf(armies) {
    const v = narrowed();
    if (!v || !v.rings || offView()) return null;
    let out = null;
    for (const a of armies) { const r = v.rings[a.id]; if (r === 'in') return 'in'; if (r) out = r; }
    return out;
  }
  function prepare() {
    if (offView()) return null;
    const far = II.marches.stops();   // a march over several turns: the places it stops at, alone
    if (_focus || far) { _lit = null; _kinds = Object.assign({}, _focus && _focus.kinds); (far || []).forEach(id => { _kinds[id] = 'march'; }); return _kinds; }
    const army = selected() || rider();
    const detail = II.map && II.map.detail ? II.map.detail() > 0 : true;
    if (!army || !detail) { _lit = _kinds = null; if (_open) close(); return null; }
    // this runs inside the map's paint: a failure turns the orders off, not the map
    try { _lit = targetsOf(army); }
    catch (e) { console.warn('army-orders: targets failed', e); _lit = _kinds = null; return null; }
    _kinds = {};
    _lit.march.forEach(id => { _kinds[id] = 'march'; });
    _lit.board.forEach((f, z) => { _kinds[z] = 'board'; });
    _lit.land.forEach(id => { _kinds[id] = 'land'; });
    _lit.port.forEach(id => { _kinds[id] = 'port'; });
    // barred from attacking a place you may march through (an ally's, a passage grant): march it is
    _lit.attack.forEach((o, id) => { _kinds[id] = !o.gate ? 'attack' : o.marchIn ? 'march' : 'gated'; });
    if (_open && !(_open.land ? _lit.land : _lit.attack).has(_open.id)) close();
    if (_open && _open.map) _kinds = Object.assign({}, _open.map.kinds);
    return _kinds;
  }
  // (a dotted outline is no lit place: its town's chip stays as it is)
  const kindOf = id => { const k = !offView() && _kinds && _kinds[String(id)]; return k && k !== 'adj' ? k : null; };
  /** The red cities and their bands this frame, as a key: the living map rebuilds its chip mask
   *  (map-fx.js) when it changes, so its overlay stays off the odds tags. */
  const oddsKey = () => (_lit ? Array.from(_lit.attack.values()).filter(o => o.odds).map(o => o.id + ':' + bandOf(o).text).join(',') : '');
  /** An order's band and tone, as far as you know the defence: '70–85 %'; '70–85 %*' when only the
   *  scouted hosts are counted (the * is the order's "Garrison not counted": it can only be
   *  lower); '?' when nothing is. */
  function bandOf(o) {
    if (o.known || o.partial) return { text: o.odds.lo + '–' + o.odds.hi + ' %' + (o.partial ? '*' : ''), tone: o.odds.tone };
    return { text: '?', tone: 'unknown' };
  }
  /** A red city's band for its name chip, and the band's tone. */
  function chipOdds(id) {
    if (_open && _open.off && _open.id === String(id)) return null;   // its order stands beside it: the band is there
    const o = _lit && _lit.attack.get(String(id));
    return o && o.odds ? bandOf(o) : null;
  }

  // ── the routes: a dashed, slightly bowed line from the army's town to each lit city ──
  const ROUTE = { march: '#ffd25a', attack: '#ec543a', gated: '#9a9088', land: '#82d670' }, ROUTE_INK = 'rgba(20,10,0,0.75)';
  function drawRoutes(ctx) {
    if (II.marches.draw(ctx)) return;   // a march over several turns, drawn alone (army-marches.js)
    if (offView() || typeof nodeXY !== 'function' || !(_focus || (_lit && _kinds))) return;
    try { _routes(ctx); } catch (e) { console.warn('army-orders: routes failed', e); }
  }
  function _routes(ctx) {
    const sea = id => typeof isSeaZone === 'function' && isSeaZone(id);
    const v = II.map && II.map.view ? II.map.view() : null, z = v && v.zoom > 0 ? v.zoom : 1;
    if (II.mapTiles) II.mapTiles.flush(ctx);          // (over what is laid so far)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 3 / z;
    const view = narrowed();
    if (view) {
      // (a battle's route may start or end at sea — a fleet attacking, a landing: from the fleet where it is drawn, off
      // its port — one in the battle first —, else the sea zone's middle; bug list V22)
      const fleetAt = id => {
        const ms = (window._cachedArmyMarkers || []).filter(m => m && m.kind === 'fleet' && String(m.locationId) === String(id) && m.box && typeof m.x === 'number');
        const m = ms.find(x => (x.armies || [x.army]).some(a => a && view.rings && view.rings[a.id])) || ms[0];
        return m ? { x: m.x, y: m.y } : null;
      };
      const at = id => (sea(id) ? fleetAt(id) || (typeof zoneCentroidPx === 'function' ? zoneCentroidPx(String(id)) : null) : R(id) ? nodeXY(R(id)) : null);
      (view.routes || []).forEach(([from, to, kind]) => {
        const p = at(from), q = at(to);
        if (p && q) _route(ctx, p, q, ROUTE[kind] || kind, z);
      });
      if (view.off && view.cardEl) _tie(ctx, view.cardEl, view.open || (_open && _open.id), z);
    } else {
      const fr = R(_lit.army.locationId);
      if (fr && !sea(fr.id)) {
        const a = nodeXY(fr);
        for (const id in _kinds) {
          const col = ROUTE[_kinds[id]], r = R(id);
          if (col && r && !sea(id)) _route(ctx, a, nodeXY(r), col, z);
        }
      }
    }
    ctx.restore();
  }
  // A card standing off its town: a thin line in the battle's red from its nearest edge to the town.
  function _tie(ctx, el, townId, z) {
    const m = document.getElementById('maparea'), s = m ? II.map.chipScreen(townId) : null;
    if (!s) return;
    const a = II.map.toMap(s.x, s.y), h = m.getBoundingClientRect(), b = el.getBoundingClientRect();
    // the town's chip (as the map shows it, 2D or 3D), and the card's nearest point to it, in the map's space
    const sx = s.x, sy = s.y, l = b.left - h.left, t = b.top - h.top;
    const px = Math.max(l, Math.min(l + b.width, sx)), py = Math.max(t, Math.min(t + b.height, sy)), d = Math.hypot(px - sx, py - sy);
    if (d < 24) return;
    const e = II.map.toMap(px, py), ex = e.x, ey = e.y, k = 1 - 20 / d;
    const line = (w, col) => { ctx.lineWidth = w / z; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + (a.x - ex) * k, ey + (a.y - ey) * k); ctx.stroke(); };
    ctx.setLineDash([]);
    line(3.5, ROUTE_INK);
    line(1.5, ROUTE.attack);
    ctx.lineWidth = 3 / z;
  }
  // One route, from a to b: dashed over a dark line (it reads on any ground, a gold one over a gold region),
  // bowed a little, its head along the curve's end tangent.
  function _route(ctx, a, b, col, z) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d < 1) return;
    const k1 = Math.min(0.35, 18 / z / d), k2 = Math.max(0.65, 1 - 18 / z / d);
    const x1 = a.x + dx * k1, y1 = a.y + dy * k1, x2 = a.x + dx * k2, y2 = a.y + dy * k2;
    const mx = (x1 + x2) / 2 - dy * 0.12, my = (y1 + y2) / 2 + dx * 0.12;
    const w = ctx.lineWidth;
    ctx.setLineDash([]);
    ctx.strokeStyle = ROUTE_INK;
    ctx.lineWidth = w + 2.5 / z;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();
    ctx.lineWidth = w;
    ctx.setLineDash([10 / z, 8 / z]);
    ctx.strokeStyle = col;
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();
    const ang = Math.atan2(y2 - my, x2 - mx), h = 9 / z;
    ctx.setLineDash([]);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x2 + Math.cos(ang) * h * 0.6, y2 + Math.sin(ang) * h * 0.6);
    ctx.lineTo(x2 + Math.cos(ang + 2.5) * h, y2 + Math.sin(ang + 2.5) * h);
    ctx.lineTo(x2 + Math.cos(ang - 2.5) * h, y2 + Math.sin(ang - 2.5) * h);
    ctx.closePath(); ctx.fill();
  }

  // ── a click on the map: a lit place takes it ──────────────────────────────────
  function _after() {
    close();
    if (typeof hideArmyBar === 'function') hideArmyBar();
  }
  /** The map's click at map-space (mx, my), the army marker under it if any, and whether a waiting general's is.
   *  → true when it gave or opened an order. */
  function click(mx, my, hit, genHit) {
    if (picking()) return pickAt(mx, my, hit);
    // a battle waits on its card: the map gives no orders meanwhile (a marker tapped may answer its card)
    if (_focus && _focus.quiet) focus(null);
    else if (_focus) { if (hit && _focus.tap) _focus.tap(hit); return true; }
    const army = selected() || rider();
    if (!army) return false;
    // a waiting general of yours: the click selects him, as it selects another army of yours
    if (genHit) { if (_open) close(); return false; }
    // an army that could come to the open order's attack, tapped: in or out
    if (hit && _open && pickFromMap(hit)) return true;
    const t = targetsOf(army), MR = II.mapRegions;
    let id = '';
    if (hit && hit.id !== army.id) {
      // another of yours: select it as before — unless it's a fleet alongside to board
      if (II.utils.isPlayerKey(hit.faction) && !t.board.has(String(hit.locationId))) { if (_open) close(); return false; }
      id = String(hit.locationId);   // an enemy host, or the fleet to board: where it stands
    } else {
      // a harbour picks its town (a fleet puts in there), over land or sea
      const harbour = II.mapHarbours && II.mapHarbours.at(mx, my);
      const land = harbour || (MR && MR.regionAt ? MR.regionAt(mx, my) : null);
      const water = !land && MR && MR.seaAt ? MR.seaAt(mx, my) : null;
      // the town's own sprite may stand over the water: fall back to the town under the point
      const near = !land && !water && typeof regionAtPoint === 'function' ? regionAtPoint(mx, my) : null;
      id = String(land || water || near || '');
    }
    if (!id) return false;
    const o = t.attack.get(id);
    if (o && !(o.gate && o.marchIn)) { open(id); return true; }
    if (t.land.has(id) && partiesOf(army).length) { open(id); return true; }   // who steps ashore
    if (t.land.has(id)) { if (typeof disembarkFleet === 'function') disembarkFleet(army.id, id); _after(); return true; }
    if (t.port.has(id)) { if (typeof putInFleet === 'function') putInFleet(army.id, id); _after(); return true; }
    if (t.board.has(id)) {
      const fl = t.board.get(id), line = leavingLine(army);
      const board = () => { if (fl.length === 1) { boardFleet(army.id, fl[0].id); _after(); } else boardFleetChoose(army.id); };
      if (line) II.dialog.confirm({ title: 'Board the fleet?', text: line + '.', yes: 'Board', no: 'Stay' }, board);
      else board();
      return true;
    }
    if (t.march.has(id) && army.rider) {
      // he rides, and his panel follows him: the town's garrison is the one he raises
      const gid = army.rider.id;
      II.generals.ride(gid, id);
      if (typeof refresh === 'function') refresh();
      showGeneralDeployBar(gid);
      return true;
    }
    if (t.march.has(id)) {
      // out of a town that may rise without them: asked first, on the town's chip; a second click there goes too
      const line = _open && _open.march && _open.id === id ? '' : leavingLine(army);
      if (line) { openMarch(army, id, line); return true; }
      moveArmy(army.id, id);
      _after();
      return true;
    }
    if (_open) { close(); return true; }   // a click beside an open order closes it, and no more
    return false;
  }
  // A choice on the map (focus with pick): a lit town — or a marker standing in one — is picked; a click
  // anywhere else lets the choice go and does what it would have, as a click beside an army's orders does.
  function pickAt(mx, my, hit) {
    const f = _focus, MR = II.mapRegions;
    const harbour = II.mapHarbours && II.mapHarbours.at(mx, my);
    const id = String(hit ? hit.locationId
      : harbour || (MR && MR.regionAt ? MR.regionAt(mx, my) : null) || (typeof regionAtPoint === 'function' ? regionAtPoint(mx, my) : null) || (f.any && MR.seaAt(mx, my)) || '');
    focus(null);
    const k = f.kinds[id];
    if (k && (f.any || k !== 'adj')) { f.pick(id); return true; }
    return false;
  }

  // ── the open order: the red city's chip grown into the order (a DOM chip over the map's) ──
  let _open = null, _el = null, _raf = 0, _placedAt = '';
  function el() {
    if (_el) return _el;
    const host = document.getElementById('maparea');
    if (!host) return null;
    _el = document.createElement('div');
    _el.id = 'map-order';
    _el.className = 'map-order';
    _el.hidden = true;
    _el.addEventListener('click', onOrderClick);
    host.appendChild(_el);
    return _el;
  }
  const _esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const _btn = (act, glyph, word, mod) => '<button type="button" class="map-order__btn' + (mod ? ' map-order__btn--' + mod : '') + '" data-order="' + act + '">'
    + (glyph ? '<span class="roman-ico roman-ico--' + glyph + '" aria-hidden="true"></span>' : '') + word + '</button>';
  // A town's walls, and what a storm has against them: ladders alone, or a siege's works (rec: siege.js).
  function wallsLine(r, rec) {
    const s = rec && II.siege.ensure(rec);
    const up = s ? (s.breached ? ['breach'] : SIEGE_RULES.fronts.map(f => s.fronts[f].built.map(id => II.siege.workOf(f, id)))
      .flat().filter(w => w && (w.opens || w.way)).map(w => w.name.toLowerCase())) : [];
    return '<div class="map-order__warn">Walls ' + (['', 'I', 'II', 'III'][r.fort] || r.fort) + ' · ' + (up.length ? up.join(', ') : 'ladders only') + '</div>';
  }
  // The armies that may join a battle, each a toggle: [{ id, name, men, on, where }]. With any from next door
  // (where: its town) they stand in rows, two columns of them when there are many.
  function withRow(list) {
    if (!list.length) return '';
    return '<div class="map-order__with' + (list.some(a => a.where) ? ' map-order__with--rows' : '') + '"><span class="map-order__with-lbl">With</span>'
      + list.map(a => '<button type="button" class="map-order__ally" data-ally="' + _esc(a.id) + '" aria-pressed="' + a.on + '"'
        + ' title="' + _esc(a.name) + ' · ' + a.men + ' ' + (a.unit || 'men') + '"><span>' + _esc(a.name) + '</span>' + (a.where ? '<small>' + _esc(a.where) + '</small>' : '') + '</button>').join('')
      + '</div>';
  }
  // A landing's parties, each a toggle with its men, the one who leads under the standard (armies-aboard.js).
  function landRow(list) {
    if (!list.length) return '';
    const lead = list.find(p => p.on && p.gen);
    return '<div class="map-order__with map-order__with--rows"><span class="map-order__with-lbl">Ashore</span>'
      + list.map(p => '<button type="button" class="map-order__ally" data-ally="' + _esc(p.id) + '" aria-pressed="' + p.on + '" title="' + _esc(p.name + ' · ' + p.men + ' men' + (p === lead ? ' · leads' : '')) + '">'
        + '<span>' + _esc(p.name) + '</span>' + (p === lead ? '<i class="roman-ico roman-ico--vexillum" aria-hidden="true"></i>' : '') + '<small>' + p.men + '</small></button>').join('')
      + '</div>';
  }
  /** A battle's map: its town red; an army in, its region lit gold and a gold route into the town; one that
   *  could come, its region's dotted outline; routes: the others' (the attackers', the enemy's helpers'). */
  function battleMap(town, near, routes) {
    const kinds = { [town]: 'attack' }, rings = {};
    near.forEach(n => {
      const a = G.armies[n.id];
      if (!a) return;
      const loc = String(a.locationId);
      rings[n.id] = n.on ? 'in' : 'could';
      if (loc === town) return;
      if (n.on) {
        kinds[loc] = 'march';
        if (!routes.some(q => String(q[0]) === loc)) routes.push([loc, town, 'march']);
      } else if (!kinds[loc]) kinds[loc] = 'adj';
    });
    return { kinds, rings, routes, open: town };
  }
  // Where a card stands when a battle's armies are round its town: of eight ways round the town, near or
  // further off, the one covering fewest of the battle's places (towns, their names, their routes), clear of
  // the screen's panels. → its offset from the town's chip { dx, dy }.
  const PANELS = ['.topbar-left', '.topbar-right', '#alert-rail', '#campaign-army-dock', '#army-navigator', '#ai-replay-card'];
  function standOff(cardEl, townId, placeIds) {
    const host = document.getElementById('maparea'), c = II.map.chipScreen(townId), T = R(townId);
    if (!host || !c || !T) return null;
    const h = host.getBoundingClientRect();
    const scr = p => { const s = II.map.toScreen(p); return s && { x: h.left + s.x, y: h.top + s.y }; };   // (null: behind the 3D camera)
    const ax = h.left + c.x, ay = h.top + c.y - c.half;
    const town = scr(nodeXY(T)), pts = [];
    if (!town) return null;
    placeIds.concat(townId).forEach(id => {
      const r = R(id);
      if (!r) return;
      const p = scr(nodeXY(r));
      if (!p) return;
      [[0, 0], [0, -30], [0, 14], [-30, 0], [30, 0], [-40, 26], [40, 26], [0, 26]].forEach(d => pts.push({ x: p.x + d[0], y: p.y + d[1] }));
      if (String(id) !== String(townId)) for (let i = 1; i < 8; i++) pts.push({ x: p.x + (town.x - p.x) * i / 8, y: p.y + (town.y - p.y) * i / 8 });
    });
    const panels = PANELS.map(s => document.querySelector(s)).filter(el => el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
      .map(el => el.getBoundingClientRect());
    const b = cardEl.getBoundingClientRect(), w = b.width, hh = b.height, pad = 8;
    let best = null;
    [0.75, 1.15, 1.6, 2.1].forEach(dist => {
      for (let k = 0; k < 8; k++) {
        const ang = k * Math.PI / 4, far = dist * Math.hypot(w, hh) / 2 + 30;
        const x0 = ax + Math.cos(ang) * far * 1.15 - w / 2, y0 = ay - 12 + Math.sin(ang) * far * 0.85 - hh / 2;
        let sc = pts.filter(p => p.x > x0 - pad && p.x < x0 + w + pad && p.y > y0 - pad && p.y < y0 + hh + pad).length + dist * 0.5;
        if (x0 < h.left + 8 || y0 < h.top + 8 || x0 + w > h.right - 8 || y0 + hh > h.bottom - 8) sc += 100;
        if (panels.some(q => x0 < q.right + 6 && x0 + w > q.left - 6 && y0 < q.bottom + 6 && y0 + hh > q.top - 6)) sc += 100;
        if (!best || sc < best.sc) best = { sc, dx: x0 + w / 2 - ax, dy: y0 - ay };
      }
    });
    return best && { dx: Math.round(best.dx), dy: Math.round(best.dy) };
  }
  // At sea (army-orders-sea.js): the sea's name, your chance ('…' while its auto-resolves run, '?' with their fleet not
  // scouted), the tug, With (your fleets beside it), Fight / Auto-resolve.
  function renderSea(o) {
    const f = typeof fac === 'function' ? fac(o.foe) : null, them = (f && f.name) || o.foe;
    const band = !o.known ? '<span class="map-order__odds map-order__odds--unknown" title="Their fleet is not scouted — scout it to count its ships">?</span>'
      : '<span class="map-order__odds map-order__odds--' + (o.odds ? o.odds.tone : 'unknown') + '">' + (o.odds ? o.odds.lo + '–' + o.odds.hi + ' %' : '…') + '</span>';
    let html = '<div class="map-order__head"><span class="roman-ico roman-ico--rostrum" aria-hidden="true"></span>'
      + '<span class="map-order__name">' + _esc(II.seaOrders.zoneName(o.id)) + '</span>' + (o.gate ? '' : band) + '</div>';
    if (o.gate) return html + '<div class="map-order__why">' + _esc(o.gate.why) + '</div>';
    html += '<div class="map-order__tug' + (o.known ? '' : ' is-unknown') + '"><i></i></div>'
      + '<div class="map-order__ends"><span>You</span><span>' + _esc(them) + '</span></div>';
    html += withRow(o.allies);
    return html + '<div class="map-order__btns">' + _btn('attack', 'rostrum', 'Fight', 'red') + _btn('auto', '', 'Auto-resolve') + '</div>';
  }
  function render(o) {
    if (o.sea) return renderSea(o);
    const r = R(o.id), f = typeof fac === 'function' ? fac(r.owner) : null, them = (f && f.name) || r.owner;
    let html = '<div class="map-order__head"><span class="roman-ico roman-ico--gladii" aria-hidden="true"></span>'
      + '<span class="map-order__name">' + _esc(r.name) + '</span>'
      + (o.odds ? '<span class="map-order__odds map-order__odds--' + bandOf(o).tone + '"'
        + (o.known ? '' : ' title="' + (o.partial ? 'The garrison is not counted: the chance is at most this' : 'Their men are not counted') + ' — an agent in the city counts them"')
        + '>' + bandOf(o).text + '</span>' : '')
      + '</div>';
    if (o.gate) {
      html += '<div class="map-order__why">' + _esc(o.gate.why) + '</div>';
      if (o.gate.diplo) html += '<div class="map-order__btns">' + _btn('diplo', 'libra', 'Diplomacy') + '</div>';
      return html;
    }
    html += '<div class="map-order__tug' + (o.known || o.partial ? '' : ' is-unknown') + '"><i></i></div>'
      + '<div class="map-order__ends"><span>You</span><span>' + _esc(them) + '</span></div>';
    // only the hosts you scouted are counted: say what is not
    if (o.partial) {
      html += '<div class="map-order__warn">* Garrison not counted'
        + (o.partial.unseen ? ' · ' + o.partial.unseen + (o.partial.unseen === 1 ? ' host' : ' hosts') + ' not scouted' : '') + '</div>';
    }
    else if (o.known && o.dk && o.dk.unseen) html += '<div class="map-order__warn">* ' + o.dk.unseen + (o.dk.unseen === 1 ? ' host' : ' hosts') + ' next door not scouted</div>';
    // their men not counted: an agent sent there counts them from next turn (espionage.js)
    const spy = o.known ? null : II.espionage.agentAt(r.id);
    if (spy) html += '<div class="map-order__warn"><span class="roman-ico roman-ico--oculus" aria-hidden="true"></span>' + _esc(spy.name) + ' arrives next turn</div>';
    if (o.truce) html += '<div class="map-order__warn">Truce' + (o.truce !== true ? ' until turn ' + o.truce : '') + ' — attacking breaks it</div>';
    html += leavingHtml(o.leaving);
    if (r.fort > 0) html += wallsLine(r, o.besieged && G.sieges ? G.sieges[o.id] : null);
    html += landRow(o.landing || []) + withRow(o.allies.concat(o.near || []));
    // Fight — the battle; Auto-resolve — decided at once, at these odds (battle-engine-v2.md §20).
    html += '<div class="map-order__btns">' + (!o.known && !spy && II.espionage.postable(r).ok ? _btn('agent', 'oculus', 'Send an agent', 'wide') : '')
      + _btn('attack', 'gladii', 'Fight', 'red') + _btn('auto', '', 'Auto-resolve')
      + (o.canBesiege ? _btn('besiege', 'turris', 'Lay siege') : '')
      + (o.besieged ? _btn('pullout', '', 'Pull out') : '')
      + (o.marchIn ? _btn('march', 'vexillum', 'March in') : '')
      + '</div>';
    return html;
  }
  function open(id) {
    const army = selected(), e = el();
    if (!army || !e) return;
    const sid = String(id), t = targetsOf(army), o = t.attack.get(sid);
    if (!o) { if (t.land.has(sid)) openLand(army, sid, e); return; }
    const was = _open && _open.id === sid ? _open : null;
    const ready = o.gate || o.sea ? [] : readyFor(army, R(sid));
    if (_pickedFor !== sid) { _picked = new Set(ready.map(a => a.id)); _pickedFor = sid; }
    e.classList.toggle('map-order--sea', !!o.sea);
    e.classList.remove('map-order--land');
    if (o.sea) { openSea(army, o, e); return; }
    // Your armies next door, and any ally's that could come (armies-support.js): the odds with those you've
    // called, and the map narrowed to the battle while anyone else is round it.
    const r = R(sid), sup = !o.gate && II.support ? II.support.forAttack(army, r) : null;
    const others = sup ? sup.next.concat(sup.here.filter(a => a.faction && !II.utils.isPlayerKey(a.faction))) : [];
    const called = others.filter(a => _picked.has(a.id)), help = (!o.gate && o.dk && o.dk.help) || [];
    o.near = others.map(a => ({ id: a.id, name: allyName(a), where: R(a.locationId).name, men: menOf(a), on: _picked.has(a.id) }));
    if ((called.length || ready.length) && o.odds) o.odds = odds(o.force.concat(called), r, o.dk.all || !o.dk.hosts ? null : o.dk.hosts, help);
    o.leaving = o.gate ? '' : leavingLine(army, o.force.slice(1));
    _open = { id: sid, armyId: army.id, joiners: o.landing.concat(o.allies).filter(a => a.on).map(a => a.id).concat(called.map(a => a.id)), near: o.near, map: null, off: null };
    if (others.length || help.length) {
      _open.map = battleMap(sid, o.near, [[army.locationId, sid, 'attack']].concat(help.map(a => [a.locationId, sid, (fac(a.faction) || {}).light || ROUTE.gated])));
      o.allies.forEach(a => { _open.map.rings[a.id] = a.on ? 'in' : 'could'; });
    }
    e.innerHTML = render(o);
    if (!o.gate && !(r.fort > 0) && II.battleMode && II.battleMode.ahead) II.battleMode.ahead();   // (a storm has no 3D yet)
    e.classList.toggle('map-order--gated', !!o.gate);
    e.classList.toggle('map-order--wide', o.allies.length + o.near.length > 4);
    // your share of the two forces: the tug-of-war's gold (army-orders.css reads --share)
    const tug = e.querySelector('.map-order__tug');
    if (tug && o.odds && (o.known || o.partial)) tug.style.setProperty('--share', Math.round(o.odds.you / Math.max(0.001, o.odds.you + o.odds.them) * 100) + '%');
    e.hidden = false;
    if (_open.map) {
      _open.places = Object.keys(_open.map.kinds).concat(_open.map.routes.map(q => String(q[0])));
      _open.zAt = II.map.view() && II.map.view().zoom;
      _open.off = was && was.off ? was.off : standOff(e, sid, _open.places);   // (it stays put as armies go in and out)
      _open.map.off = !!_open.off;
      _open.map.cardEl = e;
    }
    place();
    if (!_raf) _raf = requestAnimationFrame(follow);
    if (II.nav) II.nav.registerLayer('map:order', {
      priority: II.nav.NAV_PRI.CAB_POPUP, isOpen: () => !!_open, close, label: 'Order on the map',
    });
  }
  // Your own coast, or a free one, with more than one general's men aboard: who steps ashore.
  function openLand(army, sid, e) {
    const ps = partiesOf(army), r = R(sid);
    if (!ps.length) return;
    _open = { id: sid, armyId: army.id, joiners: ps.filter(p => p.on).map(p => p.id), near: [], map: null, off: null, land: true };
    e.innerHTML = '<div class="map-order__head"><span class="roman-ico roman-ico--vexillum" aria-hidden="true"></span><span class="map-order__name">' + _esc(r.name) + '</span></div>'
      + landRow(ps) + '<div class="map-order__btns">' + _btn('land', 'vexillum', 'Land') + '</div>';
    e.classList.remove('map-order--gated', 'map-order--wide', 'map-order--sea');
    e.classList.add('map-order--land');
    shown();
    if (typeof drawMap === 'function') drawMap();   // (the town's own chip gives way)
  }
  // A march out of a town that may rise once they have gone: what it risks, and March.
  function openMarch(army, sid, line) {
    const e = el();
    if (!e) return;
    _open = { id: sid, armyId: army.id, joiners: [], near: [], map: null, off: null, march: true };
    e.innerHTML = '<div class="map-order__head"><span class="roman-ico roman-ico--vexillum" aria-hidden="true"></span><span class="map-order__name">' + _esc(R(sid).name) + '</span></div>'
      + leavingHtml(line) + '<div class="map-order__btns">' + _btn('march', 'vexillum', 'March') + '</div>';
    e.classList.remove('map-order--gated', 'map-order--wide', 'map-order--sea');
    e.classList.add('map-order--land');
    shown();
    if (typeof drawMap === 'function') drawMap();   // (the town's own chip gives way)
  }
  // the card on its place, following the map, closed by Esc
  function shown() {
    _el.hidden = false;
    place();
    if (!_raf) _raf = requestAnimationFrame(follow);
    if (II.nav) II.nav.registerLayer('map:order', {
      priority: II.nav.NAV_PRI.CAB_POPUP, isOpen: () => !!_open, close, label: 'Order on the map',
    });
  }
  // The card at sea, under their fleet's marker; its chance comes in as its auto-resolves finish (army-orders-sea.js).
  function openSea(army, o, e) {
    const sid = o.id;
    _open = { id: sid, armyId: army.id, joiners: o.allies.filter(a => a.on).map(a => a.id), near: [], map: null, off: null, sea: o };
    if (o.known && !o.gate) o.odds = II.seaOrders.chance(o.force, o.theirs, sid, () => { if (_open && _open.id === sid && _open.sea) open(sid); });
    e.innerHTML = render(o);
    if (!o.gate && II.battleMode && II.battleMode.ahead) II.battleMode.ahead(true);
    e.classList.toggle('map-order--gated', !!o.gate);
    e.classList.toggle('map-order--wide', o.allies.length > 4);
    const tug = e.querySelector('.map-order__tug');
    if (tug && o.known) tug.style.setProperty('--share', II.seaOrders.share(o.force, o.theirs) + '%');
    e.hidden = false;
    place();
    if (!_raf) _raf = requestAnimationFrame(follow);
    if (II.nav) II.nav.registerLayer('map:order', {
      priority: II.nav.NAV_PRI.CAB_POPUP, isOpen: () => !!_open, close, label: 'Order on the map',
    });
  }
  function close() {
    const was = _open;
    _open = null;
    _pickedFor = null;
    if (_el) _el.hidden = true;
    if (_raf) { cancelAnimationFrame(_raf); _raf = 0; }
    if (II.nav) II.nav.unregisterLayer('map:order');
    if (was && typeof drawMap === 'function') drawMap();   // the city's own chip comes back
  }
  /** The city whose chip is open as an order (map.js leaves its canvas chip out). */
  const openId = () => (_open ? (_open.off || _open.sea ? null : _open.id) : _focus && !_focus.off ? _focus.open || null : null);
  // Keep the open chip on its city (or off it, as it stands) as the map pans and zooms; at sea, under their fleet.
  function place() {
    if (!_open || !_el || typeof _stableCityLabelAnchor !== 'function') return;
    if (_open.sea) {
      const s = II.seaOrders.anchor(_open.id, _open.sea.theirs), q = s && II.map.toScreen(s);
      if (q) { _el.style.left = Math.round(q.x) + 'px'; _el.style.top = Math.round(q.y) + 'px'; }
      return;
    }
    const c = II.map.chipScreen(_open.id);   // the town's chip as the map shows it (2D or 3D): its top, where the card stands
    if (!c) return;
    const off = _open.off;
    _el.style.left = Math.round(c.x + (off ? off.dx : 0)) + 'px';
    _el.style.top = Math.round(c.y - c.half + (off ? off.dy : 0)) + 'px';
  }
  function follow() {
    _raf = 0;
    if (!_open) return;
    // zoomed: the battle's places have moved round its town, so the card looks again
    const zNow = II.map.view() && II.map.view().zoom;
    if (_open.off && _open.zAt !== zNow && _open.map) { _open.zAt = zNow; _open.off = standOff(_el, _open.id, _open.places); _open.map.off = !!_open.off; _placedAt = ''; }
    // placed again only when the map moved or changed (II.map.viewKey): a write every frame laid the page out again
    const k = II.map.viewKey ? II.map.viewKey() : '';
    if (!k || k !== _placedAt) { _placedAt = k; place(); }
    _raf = requestAnimationFrame(follow);
  }
  // An army that could come, tapped on the map (the marker of those standing together): the next of them in,
  // or all of them out. → true when the tap was for that.
  function pickFromMap(hit) {
    const there = (_open.near || []).filter(n => {
      const a = G.armies[n.id];
      return a && String(a.locationId) === String(hit.locationId) && (a.faction || '') === (hit.faction || '');
    });
    if (!there.length) return false;
    const out = there.find(n => !_picked.has(n.id));
    if (out) _picked.add(out.id); else there.forEach(n => _picked.delete(n.id));
    open(_open.id);
    return true;
  }
  function onOrderClick(ev) {
    const ally = ev.target.closest && ev.target.closest('[data-ally]');
    if (ally && _open) {
      // an ally in or out: the odds here and on every red chip follow
      ev.stopPropagation();
      const k = ally.getAttribute('data-ally');
      if ((_open.near || []).some(n => n.id === k)) { if (_picked.has(k)) _picked.delete(k); else _picked.add(k); }
      else if (_left.has(k)) _left.delete(k);
      else if (!(_open.joiners.length === 1 && _open.joiners[0] === k && (_open.land || II.aboard.ashore(G.armies[_open.armyId]).some(p => p.id === k)))) _left.add(k);   // (someone lands)
      open(_open.id);
      if (typeof drawMap === 'function') drawMap();
      return;
    }
    const b = ev.target.closest && ev.target.closest('[data-order]');
    if (!b || !_open) return;
    ev.stopPropagation();
    const act = b.getAttribute('data-order'), id = _open.id, aid = _open.armyId, ids = _open.joiners;
    if (_open.sea && (act === 'attack' || act === 'auto')) { close(); II.armies.fleetAttack(aid, id, ids, { auto: act === 'auto' }); return; }
    if (act === 'attack') { close(); if (typeof armyAttack === 'function') armyAttack(aid, id, ids); }
    else if (act === 'auto') { close(); if (typeof armyAttack === 'function') armyAttack(aid, id, ids, { auto: true }); }
    else if (act === 'agent') {
      // one free goes at once; none: the town's Agents, to recruit one or call one home
      const free = II.espionage.free()[0];
      if (free) { II.espionage.post(free.id, id); if (typeof refresh === 'function') refresh(); open(id); }
      else { close(); II.cityDock.open(id, 'agents'); }
    }
    else if (act === 'land') { disembarkFleet(aid, id, ids); _after(); }
    else if (act === 'besiege') { close(); if (typeof armyBesiege === 'function') armyBesiege(aid, id); }
    else if (act === 'pullout') { close(); if (typeof armyPullOutSiege === 'function') armyPullOutSiege(aid, id); if (typeof drawMap === 'function') drawMap(); }
    else if (act === 'march') { if (typeof moveArmy === 'function') moveArmy(aid, id); _after(); }
    else if (act === 'diplo') {
      const r = R(id);
      close();
      window._diploSelectedFaction = r && r.owner;
      if (typeof openFactionsModal === 'function') openFactionsModal('diplomacy');
    }
  }

  II.armyOrders = Object.assign(II.armyOrders || {}, {
    targetsOf, prepare, kindOf, chipOdds, oddsKey, bandOf, drawRoutes, click, open, close, openId, odds, focus, picking, ringOf,
    withRow, wallsLine, battleMap, standOff, allyName,
  });
})();

;
// js/army-marches.js
// ── Marches over several turns (docs/features/Implemented/long-marches.md). II.marches ──────────
// An army or a fleet given a place farther off than it can go this turn: it sets out at once and goes on by itself as
// each turn begins, the shortest way it may take, till it is there — or something comes up: an enemy near the way, the way
// closed, a town that may rise once it leaves. Then it halts and the alert rail says so.
//
// The order is one field, army.march = { to, at (where it stood when last moved: moved by hand since, the order lapses),
// past (the enemies it was told to pass) }; a halt, army.halted = { turn, why }. The way is worked out afresh each time, never kept.
// Given from the dock's "March to" (then a place on the map), or a right-click on the place; asked on a card at the
// place, its way drawn, before anything moves. The steps are moveArmy's own (armies.js), with all its rules.
(function () {
  const pk = () => II.utils.playerKey();
  const sea = id => isSeaZone(id);
  const fleet = a => isNavalArmy(a);
  const nameOf = id => { const r = R(id); return r ? r.name : String(id); };
  const turns = n => n + (n === 1 ? ' turn' : ' turns');

  // ── the way ──
  const open = (a, id) => {
    const r = R(id);
    return !!r && (fleet(a) ? sea(id) : !sea(id) && (regionOwnedByPlayer(r) || diploCanTransit(r.owner, r)));
  };
  // the road between two neighbours, art px ([x, y]…, from a to b); none (a strait): straight
  let _roads = null;
  const artOf = id => { const p = sea(id) ? zoneCentroidPx(String(id)) : nodeXY(R(id)); return [(p.x - imgOffsetX) * MAP_ART_W / imgDrawW, (p.y - imgOffsetY) * MAP_ART_H / imgDrawH]; };
  function road(a, b) {
    if (!_roads) {
      _roads = new Map();
      ROAD_ROUTES.forEach(r => { const p = []; for (let k = 0; k < r[5].length; k += 2) p.push([r[5][k], r[5][k + 1]]); _roads.set(r[0] + '|' + r[1], p); _roads.set(r[1] + '|' + r[0], p.slice().reverse()); });
    }
    return _roads.get(a + '|' + b) || [artOf(a), artOf(b)];
  }
  const lengthOf = p => p.reduce((n, q, i) => (i ? n + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
  const _far = new Map();
  function dist(a, b) {
    const k = a < b ? a + '|' + b : b + '|' + a;
    if (!_far.has(k)) _far.set(k, lengthOf(sea(a) || sea(b) ? [artOf(a), artOf(b)] : road(a, b)));
    return _far.get(k);
  }
  /** Every place the army could come to, each with the place before it on its way: the fewest places to pass, and of
   *  those ways the shortest by road. Map id → id before. */
  function reach(a) {
    const from = String(a.locationId), prev = new Map([[from, null]]), far = new Map([[from, 0]]);
    let ring = [from];
    while (ring.length) {
      const next = [];
      ring.forEach(id => adj(id).map(String).forEach(n => {
        if (!open(a, n)) return;
        const d = far.get(id) + dist(id, n), seen = next.includes(n);
        if (prev.has(n) && (!seen || d >= far.get(n))) return;
        prev.set(n, id); far.set(n, d);
        if (!seen) next.push(n);
      }));
      ring = next;
    }
    return prev;
  }
  /** The way to `to`: the places after the army's own, in order; null when there is none. */
  function way(a, to, r) {
    const prev = r || reach(a), out = [];
    if (!prev.has(String(to))) return null;
    for (let id = String(to); id && id !== String(a.locationId); id = prev.get(id)) out.unshift(id);
    return out.length ? out : null;
  }
  // the steps it makes a turn: one, two under a general whose first march is free (armies.js moveArmy)
  const quick = a => { const g = armyGeneral(a); return !!g && (g.skills || []).includes(fleet(a) ? 'pilot_t1' : 'tact_t1'); };
  const now = a => (a.acted ? 0 : quick(a) && !a.marchCount ? 2 : 1);
  // the turns a way of so many places takes, this one counted while it can still go (the user counts a move a turn)
  const left = (a, steps) => (now(a) ? 1 : 0) + Math.max(0, Math.ceil((steps - now(a)) / (quick(a) ? 2 : 1)));
  const held = a => II.generals.armyHeals(a) || !!armyActiveSiegeCityId(a.id);

  // ── the order ──
  const orderOf = a => (a && a.march && String(a.march.at) === String(a.locationId) ? a.march : null);
  /** { to, name, turns, way } while the army is on a long march, else null. */
  function of(a) {
    const o = orderOf(a), w = o && way(a, o.to);
    return w ? { to: o.to, name: nameOf(o.to), turns: left(a, w.length), way: w } : null;
  }
  function give(a, to) {
    const w = way(a, to);
    if (!w) return false;
    delete a.halted;
    a.march = { to: String(to), at: String(a.locationId), past: threats(a, w).map(t => t.id) };   // (what stands near the way now, you have seen)
    step(a, true);
    if (!a.march) return true;
    const o = of(a);
    if (o) log(nameOf(a.locationId) + ' → ' + o.name + ' · ' + turns(o.turns) + '.', 'go');
    return true;
  }
  function drop(a) { delete a.march; }

  // ── on the way ──
  // who may attack it: a power at war with you, a tribe that keeps no peace with anyone
  const hostile = f => { const rec = G.diplomacy.factions[f], sub = (G.diplomacy.subjects || {})[f]; return diploAtWar(pk(), f) || (!rec && !(sub && sub.liege === pk())); };
  // their hosts (a fleet's: fleets) that you can see on these places or beside them
  function threats(a, stops) {
    const near = new Set(stops.concat(...stops.map(id => adj(id).map(String))));
    return Object.values(G.armies).filter(e => e && e.faction && e.faction !== pk() && near.has(String(e.locationId))
      && fleet(e) === fleet(a) && hostile(e.faction) && (!II.fog.active() || II.fog.isVisible(String(e.locationId))));
  }
  function halt(a, why) {
    drop(a);
    a.halted = { turn: G.turn, why };
    const g = armyGeneral(a);
    log((g ? g.name : 'An army') + ' halts at ' + nameOf(a.locationId) + ': ' + why + '.', 'wa');
  }
  /** Its steps for this turn. first: as the order is given — nothing holds it back, you have just looked. */
  function step(a, first) {
    for (let n = now(a); n > 0 && a.march; n--) {
      const w = way(a, a.march.to);
      if (!w) return halt(a, 'the way to ' + nameOf(a.march.to) + ' is closed');
      if (!first) {
        const t = threats(a, [w[0]]).find(e => !a.march.past.includes(e.id));
        if (t) return halt(a, (FACTION_DATA[t.faction] || {}).name + (fleet(t) ? ' ships' : ' troops') + ' near ' + nameOf(w[0]));
        const here = R(a.locationId), rise = !fleet(a) && here && regionOwnedByPlayer(here) && II.settlement.ifLeft(here, [a]);
        if (rise) return halt(a, here.name + ' may rise without it');
      }
      const order = a.march, was = a.locationId;
      moveArmy(a.id, w[0]);
      if (String(a.locationId) === String(was)) return;      // (a battle at sea, or refused)
      order.at = String(a.locationId);
      if (order.at === order.to) drop(a);
    }
  }
  /** A turn begins (endturn.js, the others having moved): every army on a long march goes on. */
  function turnBegins() {
    Object.values(G.armies).forEach(a => {
      if (a) delete a.halted;
      if (!a || !a.march || (a.faction && !II.utils.isPlayerKey(a.faction))) return;
      if (!orderOf(a) || armyActiveSiegeCityId(a.id)) { drop(a); return; }
      if (!held(a)) step(a);
    });
  }
  const halted = () => Object.values(G.armies).filter(a => a && a.halted && a.halted.turn === G.turn && !a.acted && !a.march && (!a.faction || II.utils.isPlayerKey(a.faction)));

  // ── giving it: a place picked, its card asked ──
  let _ask = null, _el = null, _pick = null;       // _ask: { id (the army's), to, way }; _pick: the army choosing a place
  const army = id => (G.armies && G.armies[id]) || null;
  function choose(a) {
    const r = reach(a), kinds = {};
    r.forEach((p, id) => { if (p) kinds[id] = 'adj'; });
    if (!Object.keys(kinds).length) return;
    close();
    _pick = { id: a.id, reach: r };
    II.armyOrders.focus({ kinds, routes: [], any: true, pick: id => ask(a, id), end: () => { _pick = null; } });
    II.topbar.hint(fleet(a) ? 'Choose a sea' : 'Choose a town');
  }
  function ask(a, to) {
    const w = way(a, to);
    if (!w) return false;
    _ask = { id: a.id, to: String(to), way: w };
    if (!_el) {
      _el = document.createElement('div');
      _el.className = 'map-order map-order--land map-order--march';
      _el.addEventListener('click', e => {
        if (!e.target.closest('[data-march]')) return;
        e.stopPropagation();
        const o = _ask, b = o && army(o.id);
        close();
        if (b) { give(b, o.to); if (army(b.id)) showArmyBar(b.id); drawMap(); }
      });
      document.getElementById('maparea').appendChild(_el);
    }
    const n = left(a, w.length), ico = g => '<span class="roman-ico roman-ico--' + g + '" aria-hidden="true"></span>';
    const here = R(a.locationId), rise = !fleet(a) && !a.acted && here && regionOwnedByPlayer(here) ? II.settlement.ifLeft(here, [a]) : null;
    _el.innerHTML = '<div class="map-order__head">' + ico(fleet(a) ? 'navis' : 'vexillum') + '<span class="map-order__name">' + escapeHtml(nameOf(to)) + '</span>'
      + '<span class="map-order__odds map-order__turns">' + ico('hora') + turns(n) + '</span></div>'
      + (rise ? '<div class="map-order__warn">' + ico('torch') + escapeHtml(here.name) + ' may rise ' + Math.max(1, Math.round(rise.rise * 100)) + '%</div>' : '')
      + '<div class="map-order__btns"><button type="button" class="map-order__btn" data-march>' + (fleet(a) ? 'Sail' : 'March') + '</button></div>';
    _el.hidden = false;
    II.nav.registerLayer('map:march', { priority: II.nav.NAV_PRI.CAB_POPUP, isOpen: () => !!_ask, close, label: 'Long march' });
    place();
    drawMap();
    return true;
  }
  function close() {
    if (!_ask) return;
    _ask = null; _el.hidden = true;
    II.nav.unregisterLayer('map:march');
    drawMap();
  }
  const spot = id => (sea(id) ? zoneCentroidPx(String(id)) : nodeXY(R(id)));
  function place() {
    if (!_ask) return;
    const a = army(_ask.id);
    if (!a || G.phase !== 'campaign' || G.selectedArmy !== a.id) { close(); return; }
    const s = II.map.toScreen(spot(_ask.to));
    _el.style.visibility = s ? '' : 'hidden';
    if (s) {
      // on the side of the place the way doesn't come in from
      const L = lineOf([String(a.locationId)].concat(_ask.way)).line, c = II.map.toScreen(px(L[Math.max(0, L.length - 30)])), under = !c || c.y <= s.y;
      const w = _el.offsetWidth / 2 + 8, m = _el.parentNode; _el.style.left = Math.max(w, Math.min(m.clientWidth - w, s.x)) + 'px'; _el.style.top = Math.max(document.getElementById('alert-rail').getBoundingClientRect().bottom - m.getBoundingClientRect().top + 8, Math.min(m.clientHeight - _el.offsetHeight - 8, under ? s.y + 14 : s.y - _el.offsetHeight - 18)) + 'px';
    }
    requestAnimationFrame(place);
  }

  // ── on the map: the way, a dot where each turn ends, a ring at its end ──
  const px = q => ({ x: imgOffsetX + q[0] * imgDrawW / MAP_ART_W, y: imgOffsetY + q[1] * imgDrawH / MAP_ART_H });
  // a line with a point every 2 art px, its corners rounded
  function fine(p) {
    for (let n = 0; n < 2; n++) p = p.length < 3 ? p : [p[0]].concat(...p.slice(1, -1).map((q, i) => [[(p[i][0] + 3 * q[0]) / 4, (p[i][1] + 3 * q[1]) / 4], [(p[i + 2][0] + 3 * q[0]) / 4, (p[i + 2][1] + 3 * q[1]) / 4]]), [p[p.length - 1]]);
    const out = [p[0]];
    for (let i = 1; i < p.length; i++) { const n = Math.ceil(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / 2); for (let k = 1; k <= n; k++) out.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / n, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / n]); }
    return out;
  }
  // The whole way as one line: { line: [[x, y]…], ends: where on it each place is passed }, art px. Two roads that share their last
  // stretch to a town are left where they part — the army turns off there, it doesn't go in and out again (the user,
  // 2026-12-20: "a bit weird going from Rome to Ariminum back to Mediolanum").
  const SAME = 5, _lines = new Map();                // art px: so near, it is the same road
  function lineOf(stops) {
    const key = stops.join('>');
    if (_lines.has(key)) return _lines.get(key);
    const legs = [];
    for (let i = 1; i < stops.length; i++) legs.push(fine(sea(stops[i]) ? II.mapFx._marchWay(stops[i - 1], stops[i], artOf(stops[i - 1]), artOf(stops[i]), true) : road(stops[i - 1], stops[i])));
    const ends = [];
    for (let i = 0; i + 1 < legs.length; i++) {
      const a = legs[i], b = legs[i + 1];
      let ai = a.length - 1, bi = 0;
      for (let k = a.length - 2, m = 1; k > 0 && m < b.length - 1; k--) {
        let best = SAME, at = -1;
        for (let j = bi; j < Math.min(b.length - 1, bi + 8); j++) { const d = Math.hypot(a[k][0] - b[j][0], a[k][1] - b[j][1]); if (d < best) { best = d; at = j; } }
        if (at < 0) break;
        ai = k; bi = at; m = at;
      }
      if (a.length - ai > 4) { legs[i] = a.slice(0, ai + 1); legs[i + 1] = b.slice(bi); }
      ends.push(legs[i][legs[i].length - 1]);
    }
    ends.push(legs[legs.length - 1][legs[legs.length - 1].length - 1]);
    const out = { line: [].concat(...legs), ends };
    if (_lines.size > 200) _lines.clear();
    _lines.set(key, out);
    return out;
  }
  const GOLD = '#ffd25a', INK = 'rgba(20,10,0,0.8)';
  // where it stands at each turn's end: [the place's index on the way, the turn]
  function halts(a, w) {
    const out = [];
    w.forEach((id, i) => { const n = left(a, i + 1); if (i === w.length - 1 || left(a, i + 2) > n) out.push([i, n]); });
    return out;
  }
  // the 3D map's: where the road comes in, or standing on the place's name's plate where that would cover it
  function above(p, id) {
    const q = II.map.toScreen(p), c = sea(id) ? null : II.map.chipScreen(id);
    if (!q || !c || Math.abs(q.x - c.x) > 70 || Math.abs(q.y - c.y) > 26) return p;
    return II.map.toMap(q.x, Math.min(q.y, c.y - 25));
  }
  // the 2D map's: on the road just short of the place, clear of its picture and its name's plate (drawn over the routes)
  function before(pts, end, at, z) {
    let k = pts.findIndex(p => p.x === end.x && p.y === end.y);
    for (let j = k; j >= 0; j--) {
      const dx = (pts[j].x - at.x) * z, dy = (pts[j].y - at.y) * z;
      if (Math.abs(dx) > 62 || dy < -50 || dy > 44) return pts[j];
    }
    return end;
  }
  // upright on the screen, the same size at any zoom (the 3D map's pen: flat, map3d-view.js groundPen)
  function coin(ctx, p, n, last, z) {
    const art = c => {
      const r = last ? 13 : 10.5, disc = (q, col) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, q, 0, Math.PI * 2); c.fill(); };
      c.setLineDash([]); c.shadowBlur = 0;
      disc(r + 2, INK); disc(r, GOLD);
      if (last) { disc(r - 2, INK); disc(r - 3.5, GOLD); }
      c.fillStyle = '#2a1600'; c.font = 'bold ' + (n > 9 ? 11 : 13) + 'px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(n), 0, 0.5);
    };
    if (ctx.flat) { ctx.flat(p.x, p.y, art); return; }
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(1 / z, 1 / z); art(ctx); ctx.restore();
  }
  function drawWay(ctx, a, w, sure) {
    const z = II.map.view().zoom || 1, stops = [String(a.locationId)].concat(w);
    const L = lineOf(stops), pts = L.line.map(px), ends = L.ends.map(px);
    const line = (wd, col, dash) => { ctx.setLineDash(dash); ctx.strokeStyle = col; ctx.lineWidth = wd / z; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); };
    if (II.mapTiles) II.mapTiles.flush(ctx);          // (over what is laid so far)
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    line(6, INK, []);
    line(3, GOLD, sure ? [] : [10 / z, 8 / z]);
    ctx.restore();
    // a coin where it stops for the turn, the turn on it: a town its road only passes has none (33 neighbours have no road
    // of their own, and the line between them runs by a third town; the user, 2026-12-20)
    halts(a, w).forEach(([i, n]) => coin(ctx, ctx.flat ? above(ends[i], w[i]) : before(pts, ends[i], spot(w[i]), z), n, i === w.length - 1, z));
  }
  // the way on the map now: the one pointed at while a place is chosen, the one asked, the selected army's — { a, w, sure } | null
  function shown() {
    if (G.phase !== 'campaign') return null;
    const a = army(_pick ? _pick.id : G.selectedArmy);
    if (!a) return null;
    const h = _pick && window._hoverRegionId, o = _pick || _ask ? null : of(a);
    const w = _pick ? h && way(a, h, _pick.reach) : _ask && _ask.id === a.id ? _ask.way : o && o.way;
    return w ? { a, w, sure: !!o } : null;
  }
  /** The places to light on the map: where it stops, no other (army-orders.js prepare); null when there is no way. */
  function stops() { const s = shown(); return s && halts(s.a, s.w).map(([i]) => s.w[i]); }
  // → true while a way shows or is chosen: it is drawn alone, without the arrows to the neighbours (army-orders.js)
  function draw(ctx) {
    if (II.map.offView && II.map.offView()) return false;
    const s = shown();
    if (s) drawWay(ctx, s.a, s.w, s.sure);
    return !!(s || _pick);
  }
  // while a place is chosen: the way to the one pointed at, and how long it takes
  let _hov = null;
  document.addEventListener('mousemove', () => {
    if (!_pick || window._hoverRegionId === _hov) return;
    _hov = window._hoverRegionId;
    const a = army(_pick.id), w = a && _hov && way(a, _hov, _pick.reach), n = w && left(a, w.length);
    II.topbar.hint(w ? nameOf(_hov) + ' · ' + turns(n) : fleet(a) ? 'Choose a sea' : 'Choose a town');
    drawMap();
  });

  // ── a right-click on a place: the same card (the right button still drags or turns the map) ──
  let _down = null;
  const area = document.getElementById('maparea');
  area.addEventListener('pointerdown', e => { if (e.button === 2) _down = [e.clientX, e.clientY]; else if (_ask && !e.target.closest('.map-order')) close(); }, true);
  area.addEventListener('contextmenu', e => {
    e.preventDefault();
    const a = army(G.selectedArmy), d = _down;
    _down = null;
    if (!a || !d || G.phase !== 'campaign' || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 4 || held(a) || (a.faction && !II.utils.isPlayerKey(a.faction))) return;
    const r = area.getBoundingClientRect(), p = II.map.pick(e.clientX - r.left, e.clientY - r.top);
    const to = p.army ? p.army.locationId : fleet(a) ? p.sea : p.region;
    if (_pick) II.armyOrders.focus(null);
    if (!to || !ask(a, to)) close();
  });

  /** The dock's button (army-bar.js): March to, or Halt; null when there is nowhere farther to go. */
  function cmd(a) {
    if (held(a)) return null;
    if (orderOf(a)) return { cmd: 'halt', glyph: 'scutum', word: 'Halt', tip: 'Stop here.' };
    return reach(a).size > 1 ? { cmd: 'marchto', glyph: 'via', word: fleet(a) ? 'Sail to' : 'March to', tip: 'Choose a place any distance away. Right-click on the map does the same.' } : null;
  }

  II.marches = { of, give, drop, choose, ask, turnBegins, halted, cmd, draw, stops, way, reach, lineOf };
})();

;
// js/army-orders-sea.js
// ─────────────────────────────────────────────────────────────────────────────
// army-orders-sea.js — the order card at sea (naval-v2.md §22). II.seaOrders.
//
// With a fleet of yours selected and free to act, a sea zone beside it (or its own) where a people you're at war with
// has a fleet lights red: army-orders.js targetsOf asks targets(). Its click, on the water or on their fleet, opens the
// order card (army-orders.js, the land's card) under their fleet's marker: the sea's name, your chance, the tug, With
// (your fleets lying beside it, in to start), Fight / Auto-resolve (armies-naval.js fleetAttack).
//
// The chance is auto-resolve's own reckoning, as on land. At sea auto-resolve is the battle itself, run once, so the
// chance is the share won of 12 seeded auto-resolves: fought a little a frame once asked (SLICE ms), kept for the turn. Their fleet not scouted: '?'. The defence card at sea (live-defence-sea.js) uses the same.
// Load order: after army-orders.js and armies-naval.js.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const RUNS = 12, BAND = 15, SLICE = 10;
  const sea = id => typeof isSeaZone === 'function' && isSeaZone(id);
  const hullOf = list => list.reduce((t, a) => t + (a.ships || []).reduce((s, sh) => s + (sh.hp || sh.maxHp || 0), 0), 0);

  /** A sea zone's name (WATER_ZONE_NAMES), else its region's. */
  const zoneName = z => (window.WATER_ZONE_NAMES && WATER_ZONE_NAMES[z]) || (R(z) && R(z).name) || 'Open sea';
  /** Your fleets lying beside `fleet` that may join it: free, with ships. */
  const beside = fleet => II.armies.fleetsAt(fleet.locationId, fleet.faction, fleet).filter(a => !a.acted && (a.ships || []).length);
  const scouted = list => list.every(a => typeof isHostScouted === 'function' && isHostScouted(a));

  /** The sea zones a fleet may attack: zone id → { id, sea, foe (their people), theirs (their fleets there), known, gate }. */
  function targets(fleet) {
    const out = new Map();
    if (!(fleet.ships || []).length) return out;
    const gen = typeof armyGeneral === 'function' ? armyGeneral(fleet) : null, heals = II.generals.woundTurns(gen);
    [String(fleet.locationId)].concat(adj(fleet.locationId).map(String).filter(sea)).forEach(z => {
      const foe = !out.has(z) && II.armies.seaFoeAt(z, fleet.faction);
      if (!foe || !foe.fleets.length) return;
      out.set(z, { id: z, sea: true, foe: foe.faction, theirs: foe.fleets, known: scouted(foe.fleets),
        gate: heals ? { why: 'Its admiral is healing — it holds ' + heals + ' more turn' + (heals === 1 ? '' : 's') + '.' } : null });
    });
    return out;
  }

  // ── The chance: 12 seeded auto-resolves, one a frame, kept for the turn ──
  const _runs = new Map();
  const keyOf = (mine, theirs, z) => (G.turn || 1) + '|' + z + '|' + mine.concat(theirs)
    .map(a => a.id + ':' + (a.ships || []).map(s => s.id + '/' + Math.round(s.hp || 0)).join(',')).join(';');
  function band(p) {
    const lo = Math.max(0, Math.min(100 - BAND, Math.round((p * 100 - BAND / 2) / 5) * 5)), mid = lo + BAND / 2;
    return { lo, hi: lo + BAND, tone: mid >= 60 ? 'good' : mid >= 40 ? 'even' : 'bad' };
  }
  /** The attackers' (mine) chance against the defenders' (theirs) fleets in zone z: { lo, hi, tone } once its runs are in;
   *  else null, and onReady() when they are. */
  function chance(mine, theirs, z, onReady) {
    const k = keyOf(mine, theirs, z);
    let c = _runs.get(k);
    if (!c) {
      if (_runs.size > 40) _runs.clear();
      c = { n: 0, won: 0, ready: false, wait: [] };
      _runs.set(k, c);
      const A = II.armies.fleetsAsOne(mine, '__odds_atk'), D = II.armies.fleetsAsOne(theirs, '__odds_def');
      const o = { terrain: II.armies.seaTerrainOf(z), weather: II.weather ? II.weather.at(String(z)) : null, level: G.difficulty }, P = II.ai.seaRules();
      let more = null;
      const step = () => {
        const with_ = Object.assign({ seed: 9000 + c.n }, o);
        if (!more) more = P.begin(A, D, with_);
        const res = more(SLICE);
        if (res) { more = null; c.n++; if (res.win) c.won++; }
        if (c.n < RUNS) { requestAnimationFrame(step); return; }
        c.ready = true;
        c.wait.splice(0).forEach(fn => { try { fn(); } catch (e) { console.warn('sea orders: chance', e); } });
      };
      requestAnimationFrame(step);
    }
    if (c.ready) return band(c.won / RUNS);
    if (onReady && c.wait.indexOf(onReady) < 0) c.wait.push(onReady);
    return null;
  }
  /** The tug: the first fleets' share of the two sides' hulls. */
  const share = (mine, theirs) => { const a = hullOf(mine), b = hullOf(theirs); return Math.round(a / Math.max(1, a + b) * 100); };

  /** Where a sea card hangs: under the marker of these fleets, else under its zone's middle. → map-space { x, y } | null. */
  function anchor(z, fleets) {
    if (typeof _ensureMarkersCache === 'function') _ensureMarkersCache();
    const ids = new Set((fleets || []).map(a => a.id));
    const m = (window._cachedArmyMarkers || []).find(k => (k.armies || [k.army]).some(a => a && ids.has(a.id)));
    const b = m && II.map.markerPoint(m);   // the fleet as the map shows it (2D or 3D)
    if (b) return { x: b.x, y: b.y + 2 };
    const c = typeof zoneCentroidPx === 'function' ? zoneCentroidPx(String(z)) : null;
    return c ? { x: c.x, y: c.y + 14 } : null;
  }

  II.seaOrders = Object.assign(II.seaOrders || {}, { targets, beside, chance, share, anchor, zoneName });
})();

;
// js/unit-stat-panel.js
// Unit stat sheet — opens from a card in the dock (an army's, a fleet's, a garrison's, an offer) and
// from the front door's sheet. Campaign docks v2 (docs/features/Implemented/campaign-docks-v2.md): a short sheet
// standing on the dock's top edge over its left half, the dock's material and its scale. Its head: the
// unit's card, its name (its lore behind the ?) and what it is, ×. Six numbers in a 3 × 2 grid. Then a
// row each, as far as they apply: this army's two (damage dealt and taken, its general behind the ?), a
// hired unit's terms, a special's or a ship's traits, its veterancy and its meter ("held" when its branch
// is locked), its cost — every rule and breakdown behind a ? (help-marks.js). A second click on its
// card, a click elsewhere, × or Esc closes it.
(function () {
  const esc = s => escapeHtml(String(s == null ? '' : s));
  const ico = g => '<span class="roman-ico roman-ico--' + g + '" aria-hidden="true"></span>';
  const q = (html, label) => II.help.mark(html, label);
  const pct = m => Math.round(m * 100) + '%';
  const signedPct = m => (m >= 1 ? '+' : '−') + Math.round(Math.abs(m - 1) * 100) + '%';
  const roman = t => (typeof levelToRoman === 'function') ? levelToRoman(t) : String(t);
  const SHIP_RANK = ['Green', 'Veteran', 'Elite'];   // a warship's veterancy (its hull is its tier)

  function figureScale() {
    return (typeof unitFigureScale === 'function')
      ? unitFigureScale()
      : ((typeof UNIT_FIGURE_SCALE !== 'undefined' && Number(UNIT_FIGURE_SCALE) > 0) ? Number(UNIT_FIGURE_SCALE) : 10);
  }

  // The head: its card (placed after drawing), its name and lore, what it is. No ×, like the dock: the
  // card picked again, a tap off the sheet or Escape closes it.
  function head(name, lore, sub) {
    return '<div class="usp-head"><span class="usp-card" data-usp-card></span><span class="usp-head__txt">'
      + '<b class="usp-title">' + esc(name) + (lore ? q(esc(lore), name) : '') + '</b>'
      + '<span class="usp-sub">' + esc(sub) + '</span></span></div>';
  }
  // The six: a cell each — its glyph, its figure, what it counts.
  const six = cells => '<div class="usp-six">' + cells.map(([g, v, u]) => '<span class="usp-six__c">' + ico(g) + '<b>' + esc(v) + '</b><i>' + esc(u) + '</i></span>').join('') + '</div>';
  // A row: its glyph, its words (figures bold), its ? at the far end.
  const row = (g, html, tip, label, cls) => '<div class="usp-row' + (cls ? ' ' + cls : '') + '">' + ico(g) + html + (tip ? q(tip, label) : '') + '</div>';
  const traitsRow = list => '<div class="usp-row usp-row--traits">' + list.map(t => '<span class="usp-trait">' + ico(t.glyph) + '<span>' + esc(t.name) + '</span>'
    + (t.tip ? q(esc(t.tip), t.name) : '') + '</span>').join('') + '</div>';
  // A hired unit's terms (mercenaries-v2.md): its edge, the rules behind the ?.
  const edgeWords = edge => Object.keys(edge || {}).map(k => k + ' ' + (edge[k] > 0 ? '+' : '−') + Math.abs(edge[k])).join(', ');
  function hiredRow(line, label) {
    const e = edgeWords(line && line.edge);
    return row('nummi', '<span>' + esc(label) + (e ? ' · ' + esc(e) : '') + '</span>', 'Paid once, for the whole band, at the experience it came with: hired men never earn XP or refill.'
      + ' When the treasury runs dry, they desert first.' + (e ? '<br>Their edge over their people’s own men: ' + esc(e) + '.' : ''), label);
  }

  function open(html, card) {
    const panel = document.getElementById('unit-stat-panel');
    const host = document.getElementById('unit-stat-panel-body');
    host.innerHTML = html;
    const ph = host.querySelector('[data-usp-card]');
    if (ph && card) ph.appendChild(card);
    host.querySelectorAll('[data-fill]').forEach(e => e.style.setProperty('--fill', e.getAttribute('data-fill') + '%'));
    place();
    document.body.classList.add('show-unit-stat-panel');
    panel.setAttribute('aria-hidden', 'false');
  }

  // On the dock's top edge, at its left end (the dock's place and height move with the window, the lanes
  // and its contents): measured from the dock as drawn, in the sheet's own (UI-scaled) units. With no dock
  // up, at the window's foot.
  function place() {
    const panel = document.getElementById('unit-stat-panel'), dock = document.getElementById('campaign-army-dock');
    if (!panel) return;
    const b = document.body.classList, up = dock && (b.contains('show-army-bar') || b.contains('show-city-dock'));
    const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1;
    const r = up ? dock.getBoundingClientRect() : null;
    // (the dock slides in: its resting top is the window's foot less its drawn height)
    const top = r ? window.innerHeight - r.height : window.innerHeight - 8;
    panel.style.setProperty('--sheet-x', ((r ? r.left : 16) / scale) + 'px');
    panel.style.setProperty('--sheet-y', ((window.innerHeight - top) / scale + 8) + 'px');
  }
  window.addEventListener('resize', function () {
    if (document.body.classList.contains('show-unit-stat-panel')) setTimeout(place, 200);   // (after the dock refits)
  });

  window.showUnitStatPanel = function (opts) {
    opts = opts || {};
    const fid = opts.fid || II.utils.playerKey();
    const armyId = opts.armyId || null;
    // individual-units PR 5b: with opts.unitId, the actual Unit record (its men, XP, name); without
    // one (recruit cards, merc minis, previews), opts.cls / tier.
    const _unitId = opts.unitId || null;
    let _unit = null;
    if (_unitId && armyId && typeof G !== 'undefined' && G && G.armies && G.armies[armyId]) {
      const a = G.armies[armyId];
      if (Array.isArray(a.units)) _unit = a.units.find(u => u && u.id === _unitId) || null;
    }
    const cls = _unit ? _unit.cls : opts.cls;
    const tier = Math.max(1, Math.min(3, Number(_unit ? _unit.tier : opts.tier) || 1));
    const mode = opts.mode || 'stack';
    const rawBattleFigures = _unit ? Number(_unit.figureCount) : 0;
    const battleFigures = _unit ? (Number.isFinite(rawBattleFigures) ? Math.max(0, rawBattleFigures) : figureScale()) : 0;
    const stackCount = _unit ? 1 : Math.max(0, Number(opts.stackCount) || 0);

    if (!document.getElementById('unit-stat-panel') || !cls || typeof getUnitStats !== 'function') return;
    // A hired unit (in an army, or a band's man on offer): its band's line gives its name and its
    // edge, its band its kit and lore (mercenaries-v2.md).
    const hired = !!(_unit && _unit.isMerc) || mode === 'merc';
    const band = hired ? ((_unit ? _unit.band : opts.band) || null) : null;
    const bandRec = band && typeof mercBand === 'function' ? mercBand(band) : null;
    const line = band && typeof mercLine === 'function' ? mercLine(band, cls) : null;
    const statsFid = (_unit && _unit.isMerc && _unit.spriteFaction) || fid;
    const look = hired ? ((_unit && _unit.look) || opts.look || (bandRec && (bandRec.look || bandRec.spriteFaction)) || statsFid) : null;
    // A people's special (armies-special.js): its own stats, name, lore, price and traits.
    const spec = !hired && II.armies.specialById ? II.armies.specialById((_unit && _unit.special) || opts.special) : null;
    const base = spec ? II.armies.unitStats({ cls, tier, special: spec.id }) : getUnitStats(statsFid, cls, tier);
    if (!base) return;
    const node = band && typeof mercUnitStats === 'function' ? mercUnitStats(band, cls, base) : base;

    const clsLabel = (typeof TROOP_TREE_CLASS_LABELS !== 'undefined' && TROOP_TREE_CLASS_LABELS[cls]) || cls;
    const baseRecruit = ARMY_LEVY_BASE[cls] || 40;
    const recruitCost = spec ? II.armies.specialCost(fid) : Math.round(baseRecruit * (node.recruitMult || 1));
    const lore = bandRec ? bandRec.desc : spec ? (spec.lore || [])[tier - 1] || ''
      : ((typeof troopNodeLore === 'function') ? troopNodeLore(fid, cls, tier) : '');
    const named = _unit && _unit.name;
    const full = _unit && spec && II.armies.unitFullFigures ? II.armies.unitFullFigures(_unit) : figureScale();
    const men = _unit ? ' · ' + battleFigures + ' of ' + full + ' men' : '';

    let html = head(named || (line && line.name) || node.name, lore,
      (bandRec ? bandRec.name + ' · ' + clsLabel : spec ? clsLabel + ' · special' : (named ? node.name + ' · ' + clsLabel : clsLabel)) + men);
    html += six([['gladius', node.attack, 'attack'], ['scutum', node.defence, 'defence'], ['miles', node.hp, 'health'],
      ['testudo', node.armour, 'armour'], ['signum', node.morale, 'morale'], ['ictus', (node.charge || 0) > 0 ? node.charge : '—', 'charge']]);
    if (spec) {
      const T = typeof SPECIAL_TRAIT_INFO !== 'undefined' ? SPECIAL_TRAIT_INFO : {};
      html += traitsRow(Object.keys(spec.traits || {}).filter(k => T[k]).map(k => T[k]));
    }

    // Scout view of an enemy host: its numbers alone (you haven't learned the rest). A town's own men
    // or its Recruit offer ('city', city-dock.js): the same — its price is the dock's button.
    if (mode !== 'scout' && mode !== 'city') {
      if (mode === 'stack' && armyId && typeof G !== 'undefined' && G && G.armies && G.armies[armyId]) {
        const army = G.armies[armyId];
        const gen = typeof armyGeneral === 'function' ? armyGeneral(army) : null;
        const mods = typeof generalBattleModsForBattle === 'function'
          ? generalBattleModsForBattle(gen, army.locationId)
          : { dealMult: 1, takeMult: 1, moraleBonus: 0, defMoraleHit: 0 };
        const skills = gen && Array.isArray(gen.skills) && typeof GENERAL_SKILL_TREE !== 'undefined'
          ? gen.skills.map(sid => (GENERAL_SKILL_TREE.find(s => s.id === sid) || {}).name).filter(Boolean) : [];
        const genTip = (gen ? '<b>' + esc(gen.name) + '</b>' + (skills.length ? '<br>' + esc(skills.join(', ')) : '') + '<br>What his command does to this line in battle: damage dealt '
            + pct(mods.dealMult) + ', melee damage taken ' + pct(mods.takeMult) + '.'
          : 'No general: the line fights at its own strength.')
          + (mods.moraleBonus ? '<br>Morale at the start +' + mods.moraleBonus + '.' : '') + (mods.defMoraleHit ? '<br>Enemy morale −' + mods.defMoraleHit + '.' : '');
        html += row('aquila', '<span class="usp-row__k">' + esc(gen ? gen.name.split(' ')[0] : 'No general') + '</span>'
          + '<span><b>' + signedPct(mods.dealMult) + '</b> dealt</span><span><b>' + signedPct(mods.takeMult) + '</b> taken</span>', genTip, 'This army');

        if (hired) html += hiredRow(line, 'Hired');
        else if (typeof xpProgressForDisplay === 'function') {
          // individual-units PR 5b: its own XP when a unit is given, else the line's average
          let ax;
          if (_unit) ax = Math.max(0, Number(_unit.xp) || 0);
          else if (typeof averageStackXpForBand === 'function') ax = averageStackXpForBand(army, cls, tier);
          else ax = 0;
          // its rank is the slot's tier; XP is the progress within it, toward the next
          const pr = xpProgressForDisplay(ax, tier);
          // its branch not yet opened past this tier: promotion held, and why
          let unlockedCap = 3;
          if (typeof getFactionUnitStats === 'function') {
            try { unlockedCap = Math.max(1, Math.min(3, Number(getFactionUnitStats(fid, cls).tier) || 1)); }
            catch (e) { unlockedCap = 3; }
          }
          const heldByUnlock = !pr.isMax && pr.tier >= unlockedCap;
          const vetTip = 'Lines gain XP after battles; enough promotes the line to the next tier. Mercenary slots do not earn XP.'
            + (pr.isMax ? '' : '<br>Next: ' + esc(pr.nextLabel) + ' at ' + pr.nextThreshold + ' XP.')
            + (heldByUnlock ? '<br><b>Held</b>: unlock Tier ' + roman(unlockedCap + 1) + ' for this branch to advance.' : '');
          html += row('laurus', '<span>' + (_unit ? '' : 'avg. ') + '<b>' + pr.currentXp + '</b>' + (pr.isMax ? ' XP' : ' / ' + pr.nextThreshold + ' XP') + '</span>'
            + '<span class="usp-bar" data-fill="' + (pr.isMax ? 100 : pr.pct) + '"><i></i></span>'
            + (heldByUnlock ? '<span class="usp-held">held</span>' : ''), vetTip, 'Veterancy');
        }
      }

      if (mode === 'merc') {
        // a band's man on offer: the band's terms (its price is the offer's button)
        html += hiredRow(line, 'Terms');
      } else if (!hired) {
        const lineUp = mode === 'stack' && stackCount > 1 ? '<span><b>' + (node.upkeep || 0) * stackCount + '</b> the line</span>' : '';
        html += row('aureus', '<span><b>' + recruitCost + '</b> to recruit</span><span><b>' + (node.upkeep || 0) + '</b> a turn</span>' + lineUp,
          'Au. A turn: per stack; an army’s first 4 stacks are free.', 'Cost', 'usp-row--cost');
      }
    }

    const count = _unit ? battleFigures : (opts.count != null ? opts.count : '');
    open(html, II.ui.armyBar && II.ui.armyBar.unitCard
      ? II.ui.armyBar.unitCard(cls, tier, count, statsFid, hired ? { look, hired: true, band } : spec ? { special: spec.id } : null) : null);
  };

  // naval-combat: the sheet for a WARSHIP (Assault/Missile × tier + veterancy). Opened from a ship's
  // card in a fleet or a town (city-dock.js; `o.noCost` for one on its Recruit shelf, priced on the
  // dock's button).
  window.showShipStatPanel = function (ship, army, o) {
    if (!document.getElementById('unit-stat-panel') || !ship || typeof getWarshipStats !== 'function') return;
    const owner = (army && army.faction) || II.utils.playerKey(), node = II.navies.shipStats(ship, owner);
    const vr = (typeof shipVetRank === 'function') ? shipVetRank(ship) : 1;
    const vMult = (typeof shipVetMult === 'function') ? shipVetMult(ship) : 1;
    const maxHp = ship.maxHp || node.hull || 140;
    const hp = Math.round((ship.hp != null) ? ship.hp : maxHp);
    const rank = (SHIP_RANK[vr - 1] || SHIP_RANK[0]) + (vr > 1 ? ' ' + '★'.repeat(vr - 1) : '');
    // Its people (the builder's, for a prize) and what their ships do best; a hired ship's squadron first
    // among its traits (armies-naval-hired.js), and its terms as its cost.
    const sq = II.navies.squadronOf(ship), hiredT = sq && II.navalHired ? II.navalHired.trait(ship) : null;
    const built = ship.builder || owner, style = II.navies.style(built), traits = (hiredT ? [hiredT] : []).concat(II.navies.traits(built));

    const men = shipMarines(ship, owner);
    let html = head(node.name, '', II.flavour.adj('Cap', II.navies.of(built)) + (style ? ' · ' + style : '') + ' · carries ' + (node.marineSlots || 0) + ' units');
    html += six([['rostrum', Math.round((node.ram || 0) * vMult), 'ram'], ['arcus', Math.round((node.volley || 0) * vMult), 'volley'], ['carina', hp + '/' + maxHp, 'hull'],
      ['testudo', node.hullArmour || 0, 'armour'], ['signum', node.morale || 0, 'morale'], ['miles', men + '/' + node.marines, 'marines']]);
    if (traits.length) html += traitsRow(traits);
    html += row('laurus', '<span><b>' + esc(rank) + '</b> · ' + Math.round(ship.xp || 0) + ' XP</span>',
      sq ? 'A hired ship keeps the rank it came with.' : 'Surviving ships gain XP after sea battles; ranks (Green, Veteran, Elite) raise hull, ram and volley.', 'Veterancy');
    if (!(o && o.noCost)) html += sq ? row('aureus', '<span><b>' + sq.cost + '</b> the squadron</span><span><b>0</b> a turn</span>', '', '', 'usp-row--cost')
      : row('aureus', '<span><b>' + (node.cost || 0) + '</b> to build</span><span><b>' + (node.upkeep || 0) + '</b> a turn</span>', 'Au.', 'Cost', 'usp-row--cost');
    const fid = (army && army.faction) || II.utils.playerKey();
    open(html, II.ui.armyBar && II.ui.armyBar.shipCard ? II.ui.armyBar.shipCard(ship, fid) : null);
  };

  window.closeUnitStatPanel = function () {
    const panel = document.getElementById('unit-stat-panel');
    document.body.classList.remove('show-unit-stat-panel');
    if (panel) panel.setAttribute('aria-hidden', 'true');
    document.querySelectorAll('#cab-tray-cards .cab-card.selected').forEach(c => c.classList.remove('selected'));
  };

  document.addEventListener('mousedown', function (e) {
    const panel = document.getElementById('unit-stat-panel');
    if (!panel || !document.body.classList.contains('show-unit-stat-panel')) return;
    if (panel.contains(e.target)) return;
    if (e.target.closest('.cab-shelf__offer')) return;
    if (e.target.closest('.cab-card')) return;
    if (e.target.closest('.ii-help-tip')) return;
    window.closeUnitStatPanel();
  });

  document.addEventListener('click', function (e) {
    // a band's card in the market (army-ui.js renderArmyMercTabHtml)
    const bu = e.target.closest('.cab-band__unit[data-band]');
    if (bu) {
      const d = bu.dataset;
      if (typeof window.showUnitStatPanel === 'function') {
        window.showUnitStatPanel({ fid: d.sf || 'neutral', cls: d.cls, tier: Number(d.tier) || 1, mode: 'merc', band: d.band, look: d.look || null });
      }
      return;
    }
    const rc = e.target.closest('.cab-shelf__offer[data-recruit-cls]');

    if (rc && !e.target.closest('button')) {
      const rcCls = rc.getAttribute('data-recruit-cls');
      const rcTier = parseInt(rc.getAttribute('data-recruit-tier'), 10) || 1;
      const rcFid = rc.getAttribute('data-recruit-fid')
        || ((typeof playerCampaignFactionId === 'function') ? playerCampaignFactionId() : 'rome');
      if (rcCls && typeof window.showUnitStatPanel === 'function') {
        window.showUnitStatPanel({ fid: rcFid, cls: rcCls, tier: rcTier, mode: 'recruit', special: rc.getAttribute('data-recruit-special') || null });
      }
    }
  }, true);

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    if (document.body.classList.contains('show-unit-stat-panel')) {
      window.closeUnitStatPanel();
      ev.stopPropagation();
    }
  }, true);

  II.ui = II.ui || {};
  II.ui.unitStatPanel = Object.assign(II.ui.unitStatPanel || {}, { place });
})();

// ── Public II.* surface (Phase 5 namespacing — additive) ───────────────────
window.II = window.II || {}; window.II.ui = window.II.ui || {};
window.II.ui.unitStatPanel = Object.assign(window.II.ui.unitStatPanel || {}, {
  open:  window.showUnitStatPanel,
  close: window.closeUnitStatPanel,
});

;
