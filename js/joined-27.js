// js/city-dock-subjects.js
// ─────────────────────────────────────────────────────────────────────────────
// city-dock-subjects.js — the Subjects tab of a city in the dock (docs/features/Implemented/subjects-at-war.md). II.cityDock.subjects.
//
// On a city of yours and on one you may attack, while you have a subject: a card each — its emblem, and at its foot what
// its army does here, or its units, or why it can't. Picked, the rail says how far it has to march and what it would do
// there, with Order Attack (its price in loyalty) or Order Defence, and the map shows its road; one already sent has
// Cancel or Recall. With none picked, the rail sums those sent. The rules are subjects-army.js's.
// Load order: before city-dock.js, which draws the cards and the rail. Public surface: II.cityDock.subjects.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  'use strict';
  const S = () => II.subjects;
  const mine = T => II.utils.isPlayerKey(T.owner);
  const all = () => diploSubjectsOf(II.utils.playerKey()).sort((a, b) => fac(a).name.localeCompare(fac(b).name));
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const marches = n => (n ? n + (n === 1 ? ' march' : ' marches') : 'in position');
  const fact = (g, t, tone) => ({ g, t, tone: tone || '', from: '' });
  /** Sent here: attacking this city, or defending it. */
  const sent = T => all().filter(f => S().orderAt(f, T, mine(T) ? 'defend' : 'attack'));

  /** Does this city have the tab? A subject to send, and a city of yours or one you are free to attack. */
  const has = T => !!T && !T.isSea && !!S() && all().length > 0 && (mine(T) || canWage(II.utils.playerKey(), T));
  const label = T => ({ glyph: 'signum', word: 'Subjects', n: sent(T).length || '' });

  const help = T => (mine(T)
    ? 'A subject\'s army in your city fights beside its garrison until you recall it, or its own land is attacked.'
    : 'A subject attacks by itself when it is strong enough, and a city it takes alone is its own. Too weak, it waits beside the city, halves its income, and joins your attack. It gives up after '
      + DIPLOMACY_CONSTANTS.subjectArmy.attackTurns + ' turns.');

  /** The tab's cards, as city-dock.js draws them. */
  function cards(T) {
    const d = mine(T), live = G.phase === 'campaign', list = all().map(f => ({ f, here: S().orderAt(f, T, d ? 'defend' : 'attack'), c: S().can(f, T) }));
    // (those who can go, or are sent, before the rest; each by name, so an order given moves no card)
    const able = x => x.here || x.c.ok;
    return list.filter(able).concat(list.filter(x => !able(x))).map(({ f, here, c }) => {
      const a = S().army(f), name = fac(f).name;
      const out = { id: 'sub:' + f, cat: 'military', name, art: II.diplomacyUi.medal(f), glyph: 'signum', line: name, help: help(T), tip: '' };
      const units = a ? S().units(a) : 0, far = a ? S().roadTo(f, a, T) : null;
      if (here) {
        const there = !!far && !far.steps;
        out.foot = there ? (d ? 'defends' : 'in position') : 'marching';
        out.done = true; out.mark = d ? 'scutum' : 'vexillum';
        out.fx = [fact('cohors', plural(units, 'unit'))].concat(there ? [] : far ? [fact('via', marches(far.steps))] : []);
        const o = S().outlook(f, T);
        out.fx.push(fact(d ? 'scutum' : 'gladii', o.word, o.tone));
        out.verb = { word: d ? 'Recall' : 'Cancel', ok: live, why: 'Not now', cancel: true };
        return out;
      }
      out.off = !c.ok;
      out.foot = c.ok ? plural(units, 'unit') : c.why;
      if (!c.ok) { out.fx = [fact('signum', c.why, 'time')]; return out; }
      const o = S().outlook(f, T), price = S().price(f, T);
      out.fx = [fact('cohors', plural(units, 'unit')), fact('via', marches(c.steps)), fact(d ? 'scutum' : 'gladii', o.word, o.tone)];
      out.verb = { word: d ? 'Order Defence' : 'Order Attack', ok: live, why: 'Not now', price: price ? { g: 'libra', n: price, tip: 'Costs ' + price + ' of its loyalty' } : null };
      return out;
    });
  }
  /** The rail with no card picked: those sent here and what they would do together; '' with none. */
  function line(T) {
    const on = sent(T);
    if (!on.length) return null;
    const units = on.reduce((n, f) => n + S().units(S().army(f) || {}), 0), o = S().outlook(on[0], T);
    return { glyph: mine(T) ? 'scutum' : 'vexillum', name: mine(T) ? 'Defending ' + T.name : 'Target: ' + T.name, help: help(T),
      fx: [fact('cohors', plural(units, 'unit')), fact(mine(T) ? 'scutum' : 'gladii', o.word, o.tone)] };
  }
  /** A picked subject's road on the map (army-orders.js focus): gold over its way, red into the city it attacks, green
   *  into the one it defends. Null when there is none to show. */
  function view(T, id) {
    const f = String(id || '').replace(/^sub:/, ''), a = /^sub:/.test(id || '') && S().army(f);
    if (!a || !(S().orderAt(f, T) || S().can(f, T).ok)) return null;
    const way = S().roadTo(f, a, T);
    if (!way) return null;
    const d = mine(T), stops = [a.locationId].concat(way.path).map(String), kinds = { [String(T.id)]: d ? 'land' : 'attack' }, routes = [];
    if (!d) stops.push(String(T.id));
    for (let i = 1; i < stops.length; i++) routes.push([stops[i - 1], stops[i], d ? 'land' : i === stops.length - 1 ? 'attack' : 'march']);
    return { quiet: true, kinds, routes, rings: { [a.id]: 'in' }, key: f + '|' + stops.join('>') };
  }
  /** The rail's button: the order given, or withdrawn. */
  function act(T, f) {
    if (S().orderAt(f, T, mine(T) ? 'defend' : 'attack')) { S().recall(f); log(fac(f).name + ' turns home.', 'ev', 'diplomacy'); }
    else { const r = S().order(f, T.id); if (!r.ok) { II.topbar.hint(fac(f).name + ': ' + r.why + '.'); return false; } }
    window.refresh();
    return true;
  }

  II.cityDock = Object.assign(II.cityDock || {}, { subjects: { has, label, cards, line, view, act } });
})();

;
// js/city-dock.js
// ─────────────────────────────────────────────────────────────────────────────
// city-dock.js — a city in the dock (campaign UI rework, slices 2 and 3). II.cityDock.
//
// The army dock's shell (#campaign-army-dock) in a city's mode (body.show-city-dock), campaign docks
// v2 (docs/features/Implemented/campaign-docks-v2.md): one grid and one height (204 px) on every tab and in every
// state. The tab row runs the dock's whole width, the city's tabs over its card and, over the cards,
// the rail — the selected card's details: its glyph, what it becomes, its facts as chips, its button
// at the far right. Under the tabs the city's card (#cd-card): its name (‹ › through your cities,
// Appoint beside it, its choices on the rail), its line with the trait's laurel, and four rows
// (city-dock-card.js) — and one row of cards: empty slots fold into one "+ n free", and what still
// doesn't fit pages behind a › card (army-bar.js fitRow).
// Your city — Buildings: the city's one action a turn (fort, road, colonia, public works,
// promotion), then its buildings and empty slots; an empty slot turns the row into the build list.
// Garrison: Reinforce, its men and the warships docked there, then each land border's men; the
// rail its guards, soldiers and defence. Recruit: a shelf. Besieged, a Siege tab too (siege-ui.js):
// their works, your food, men and walls, and Relieve; the city opens on it.
// With a subject to send, a Subjects tab on your cities and on those you may attack (city-dock-subjects.js).
// Someone else's city — Garrison: Diplomacy ↗ (a great power's), its men as far as you know them (a
// card you haven't counted until an agent of yours is there), its ships; a free people's Clientage
// and Sponsor / Demand on the rail. Agents: your agent there and its operations, or one to post
// (espionage.js). A sea, or land you haven't charted: the card alone.
// The city list (province-ui.js) says where your cities are. Clicking any region opens this
// (openProvinceViewForRegion routes here).
//
// Your city's verbs are province-ui.js's — pvAct, pvBuild, pvBuildWarship, cancelConstruction,
// promoteCity — which act on pvProvince / pvSelectedTownId; open() sets them. A card is chosen
// with a click; its verb is the rail's button, so nothing is spent by a stray click.
// The rail's words and its fit: docs/features/Implemented/city-dock-rail.md.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
  let _id = null;            // the open city
  const _tabs = { mine: 'buildings', theirs: 'garrison' };   // kept from city to city, per side
  let _sel = null;           // the selected card: 'act:fort', 'bld:market', 'rec:heavy', 'op:stir', 'free:<agent>' …
  let _list = false;         // Buildings shows the build list (an empty slot was clicked)
  let _cards = {};           // the tray's cards by id, for the selected card's lines
  let _appoint = false;      // Appoint pressed: its choices on the rail
  let _page = 0;             // the row's page, when its cards don't fit one (army-bar.js fitRow)
  let _road = '';            // the road of the subject picked, as it stands on the map (city-dock-subjects.js)
  let _alone = false;        // a sea, or land you haven't charted: the card alone

  const esc = s => escapeHtml(String(s));
  const ico = (g, cls) => '<span class="roman-ico roman-ico--' + g + (cls ? ' ' + cls : '') + '" aria-hidden="true"></span>';
  const btn = (attr, glyph, word, o) => {
    o = o || {};
    return '<button type="button" class="cab-btn' + (o.go ? ' cab-btn--go' : '') + '" ' + attr
      + (o.off ? ' disabled' : '') + (o.tip ? ' title="' + esc(o.tip) + '"' : '') + '>' + (glyph ? ico(glyph) : '') + esc(word)
      + (o.price ? '<span class="cab-btn__price">' + ico(o.price.g) + o.price.n + '</span>' : '') + '</button>';
  };
  const town = () => (_id ? R(_id) : null);
  const side = r => (II.utils.isPlayerKey(r.owner) ? 'mine' : 'theirs');
  const acted = r => !!(G.townActions && G.townActions[r.id]);
  const pacifying = r => typeof regionIsPacifying === 'function' && regionIsPacifying(r);
  const bName = key => II.flavour.building(key).name;
  const glyphOf = key => key.replace(/_/g, '-');
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  // ── the rail's facts: one a chip, its glyph and the fewest words ─────────────────────────────
  // The coin says Au; people and unrest have their glyphs; what a card shows already (HP, a ship's
  // hull) isn't said again. A building's facts are its tier's words (BUILDING_CATALOG), the
  // market's its income table's; an upgrade's numbers go from what they are now: "+12 → +25 a turn".
  const fact = (g, t, tone, from) => ({ g, t, tone: tone || '', from: from || '' });
  const FACT_WORDS = [
    [/^\+(\d+) Au\/turn per road-linked owned neighbour \(cap \+(\d+)\)$/, 'aureus', '+$1 to +$2 a turn', 'good'],
    [/^\+(\d+) Au\/turn$/, 'aureus', '+$1 a turn', 'good'],
    [/^\+(\d+) pop\/turn$/, 'plebs', '+$1 a turn', 'good'],
    [/^-(\d+) unrest(\/turn)?( \(.+\))?$/, 'fasces', '−$1 unrest a turn', 'good'],
    [/^-(\d+)% building cost empire-wide$/, 'incus', '−$1% building costs', 'good'],
    [/^Winter-attrition immunity$/, 'modius', 'no winter losses', 'good'],
    [/^builds (.+)$/, 'navis', '$1', ''],
    [/^Unlocks heavy-infantry recruiting$/, 'miles', 'heavy infantry', ''],
    [/^Unlocks cavalry recruiting$/, 'equites', 'cavalry', ''],
    [/^Unlocks archer recruiting$/, 'sagittarii', 'archers', ''],
  ];
  /** A building's facts at `level` (1-based). Words no pattern knows stand as they are. */
  function buildingFacts(key, level) {
    if (key === 'market') return [fact('aureus', '+' + BUILDING_INCOME.market[level] + ' a turn', 'good')];
    const tier = BUILDING_CATALOG[key].tiers[level - 1];
    return String((tier && tier.desc) || '').split(/;\s*/).filter(Boolean).map(t => {
      const w = FACT_WORDS.find(([re]) => re.test(t));
      return w ? fact(w[1], t.replace(w[0], w[2]), w[3]) : fact('tabula', t);
    });
  }
  /** Going up to `level`: each number with what it is now, its glyph and words the same. */
  function stepFacts(key, level) {
    const now = buildingFacts(key, level - 1), num = /^([+−]?\d+%?)(.*)$/;
    return buildingFacts(key, level).map(f => {
      const m = f.t.match(num);
      const was = m && now.find(w => { const n = w.t.match(num); return w.g === f.g && n && n[2] === m[2] && n[1] !== m[1]; });
      return was ? fact(f.g, f.t, f.tone, was.t.match(num)[1]) : f;
    });
  }
  const turnsFact = (n, left) => fact('hora', plural(n, 'turn') + (left ? ' left' : ''), 'time');
  const UNIT = { heavy: ['miles', 'heavy infantry'], light: ['velites', 'light infantry'], cav: ['equites', 'cavalry'], arc: ['sagittarii', 'archers'] };
  // a card's line of words as facts (an agent's): "35 % caught a turn · 2 operations"
  const wordFacts = s => String(s || '').split(/\s·\s/).filter(Boolean).map(t => fact(/caught/.test(t) ? 'oculus' : 'tabula', t));
  // why a verb can't, in the shelf's few words ("needs Stable"): the reasons are other files' sentences
  const WHY_WORDS = [[/^Already under construction$/, 'being built'], [/^No free building slots$/, 'no free slot'],
    [/^Requires city tier (\d)$/, (m, t) => 'needs tier ' + levelToRoman(+t)], [/^Requires a coastal city$/, 'needs the coast'],
    [/^Requires (.+) Lv 1$/, 'needs $1'], [/^Requires (.+)$/, 'needs $1'], [/^Needs a mining town or hill country$/, 'needs hills or ore'],
    [/^Locked — mission reward required$/, 'mission reward'], [/^City has already acted this turn$|^city has acted$/, 'acted this turn'],
    [/^City is locked$/, 'locked'], [/^Only the faction capital.*$/, 'capital only'], [/^Population \d+ \/ \d+ needed$/, 'too few people'],
    [/^Only against a great power$/, 'great powers only'], [/^(.+ )?[Uu]nder repair$/, 'under repair']];
  const whyWords = why => { const w = WHY_WORDS.reduce((s, [re, to]) => s.replace(re, to), String(why)); return w.charAt(0).toLowerCase() + w.slice(1); };

  // ── open / close ─────────────────────────────────────────────────────────────
  // a sea, or land you haven't charted (the fog's or your agents'), shows its card alone
  const alone = r => !!(r.isSea || isSeaZone(r.id) || II.espionage.knowledge(r) === 'uncharted'
    || (window._fogEnabled && window._fogVisCache && !window._fogVisCache.has(r.id)));

  /** Open the region `regionId` in the dock, on `tab` if given: a city, or a sea's or uncharted
   *  land's card alone. False (and nothing done) for no region. */
  function open(regionId, tab, sel) {
    const r = R(regionId);
    if (!r) return false;
    // the army's dock and the province view step aside
    if (document.body.classList.contains('show-army-bar') && typeof hideArmyBar === 'function') hideArmyBar();
    const other = _id !== String(r.id);
    if (other) { _sel = null; _list = false; _appoint = false; _page = 0; }
    _alone = alone(r);
    if (_alone) tab = null;
    else if (tab) _tabs[side(r)] = tab;
    else if (II.siege.ui.heldTab(r)) _tabs.mine = 'siege';
    _id = String(r.id);
    // from city to city with the build list open: open on the next one too, while it can build
    if (other && _walking && _building && !_alone && side(r) === 'mine' && _tab(r) === 'buildings') _list = !pacifying(r) && citySlotCap(r) > citySlotsUsed(r);
    if (sel) _sel = sel;                        // (a card picked as it opens: a subject's, from its sheet in Diplomacy)
    G.selected = _id;
    G.selectedArmy = null;
    pvProvince = _alone ? null : (typeof CITY_TO_PROVINCE !== 'undefined' && CITY_TO_PROVINCE[_id]) || r.province || _id;
    pvSelectedTownId = _alone ? null : _id;
    const b = document.body.classList;
    b.remove('show-army-bar', 'mode-army', 'cab-scout-mode', 'cab-enemy-readonly', 'cab-deploy-mode', 'city-nav-hidden');
    b.remove('dock-army');
    b.add('show-city-dock', 'dock-town', 'show-popup-overview');
    b.toggle('cd-alone', _alone);
    II.ui.armyBar.fitLanes();
    const nav = document.getElementById('city-nav-sidebar');
    if (nav) nav.setAttribute('aria-hidden', 'false');
    if (II.nav) II.nav.registerLayer('city:dock', {
      priority: II.nav.NAV_PRI.PROVINCE_VIEW, isOpen: () => !!_id, close: () => close(), label: 'City',
    });
    render();
    if (typeof updateSidebar === 'function') updateSidebar();
    _soon();
    return true;
  }
  // What goes with a city opened or closed, a frame each after the dock's own: the city list, then the map (its outline). In one
  // frame with the dock a tap stood a slow phone still for 0.2-0.4 s, every time. The living map leaves out a step of its clock.
  let _going = false;
  function _soon() {
    if (II.map && II.map.drawAfter) II.map.drawAfter(3);
    if (II.mapFx && II.mapFx.rest) II.mapFx.rest(150);
    if (_going) return;
    _going = true;                                  // (a frame's callbacks run before it is drawn: the next one's)
    requestAnimationFrame(() => requestAnimationFrame(() => { _going = false; if (typeof renderPvNavigator === 'function') renderPvNavigator(); }));
  }

  /** Open the next city as you go through yours (‹ ›, Tab, the city list): the build list stays open. */
  let _walking = false, _building = false;
  function walk(regionId) {
    _walking = true;
    try { return open(regionId); } finally { _walking = false; }
  }

  // down: the town's card goes, and its rail from the tab row, unless another town or an army has opened in it since
  const DOWN_MS = 400;                              // (the dock's slide, army-bar.css)
  function _empty() {
    if (_id) return;
    const cardEl = document.getElementById('cd-card'), tabs = document.getElementById('cab-tabs');
    if (cardEl) cardEl.innerHTML = '';
    if (tabs && document.body.classList.contains('dock-town')) { tabs.classList.remove('is-tight'); const rail = tabs.querySelector('.cd-rail'); if (rail) rail.remove(); }
  }

  /** Close the city: `quiet` when something else opens in its place and keeps the selection. */
  function close(quiet) {
    if (!_id) return;
    _id = null; _sel = null; _list = false; _cards = {}; _laneKey = ''; _appoint = false; _page = 0; _alone = false; _building = false;
    if (II.help) II.help.hide();
    if (typeof closeUnitStatPanel === 'function') closeUnitStatPanel();   // a unit's stats go with the city
    const b = document.body.classList;
    b.remove('show-city-dock', 'cab-rows-2', 'cab-rows-3', 'cab-rows-4', 'cab-has-shelf');   // (cd-alone stays: a sea's card slides away narrow, city-dock.css)
    setTimeout(_empty, DOWN_MS);                    // (it goes down with the town in it)
    if (II.nav) II.nav.unregisterLayer('city:dock');
    if (II.armyOrders && (II.armyOrders.picking() || _road)) II.armyOrders.focus(null);   // Reinforce's towns go with it, and a subject's road
    _road = '';
    if (quiet) return;
    pvProvince = null;
    pvSelectedTownId = null;
    b.remove('show-popup-overview');
    G.selected = null;
    if (typeof updateSidebar === 'function') updateSidebar();
    _soon();
  }

  const isOpen = () => !!_id;
  const openId = () => _id;

  /** After the game's state changed (refresh()): redraw — the city may have changed hands. */
  function refresh() {
    if (!_id) return;
    if (!town()) { close(); return; }
    render();
  }

  function render() {
    const r = town();
    if (!r) return;
    if (II.help) II.help.hide();
    if (_alone) { _renderAlone(r); return; }
    _renderCity(r);
    _renderTabs(r);
    _fitTabs();
    _renderTray(r);
    _renderRail();
    _showRoad(r);
  }
  // the picked subject's road on the map, until another card, tab or city is picked
  function _showRoad(r) {
    const v = _tab(r) === 'subjects' ? II.cityDock.subjects.view(r, _sel) : null, key = v ? r.id + '|' + v.key : '';
    if (key === _road || !II.armyOrders) return;
    if (key || !II.armyOrders.picking()) II.armyOrders.focus(v);
    _road = key;
  }

  // A sea: its name, "Open sea", its coasts. Land you haven't charted: what little the map says.
  function _renderAlone(r) {
    const el = document.getElementById('cd-card');
    if (!el) return;
    const tabs = document.getElementById('cab-tabs'), tray = document.getElementById('cab-tray-cards');
    if (tabs) tabs.innerHTML = '';
    if (tray) tray.innerHTML = '';
    const sea = r.isSea || isSeaZone(r.id);
    el.innerHTML = '<div class="dk-head"><div class="dk-name"><span class="dk-name__t">' + esc(sea ? r.name : 'Uncharted lands') + '</span>'
      + (sea ? '' : II.help.mark('No ' + esc(II.flavour.adj()) + ' has mapped this region. March an army to its borders to chart it.', 'Uncharted')) + '</div>'
      + '<div class="dk-line"><span class="dk-line__t">' + (sea ? 'Open sea' : 'Not yet charted') + '</span>' + (sea ? II.cityDock.card.weather(r) : '') + '</div></div>'
      + (sea ? II.cityDock.card.coasts(r) : '');
    II.cityDock.card.vars(el);
    const dock = document.getElementById('campaign-army-dock');
    _aloneH = el.offsetHeight + dock.offsetHeight - dock.clientHeight;   // the dock as tall as the card (and its border)
    document.body.style.setProperty('--cd-alone-h', _aloneH + 'px');
    _relayout();
  }

  // ── the city's half ──────────────────────────────────────────────────────────
  function _state(r) {
    if (II.siege.ui.heldTab(r)) return 'besieged by ' + fac(G.armies[G.sieges[r.id].armyId].faction).name;
    if (G.sieges && G.sieges[r.id]) return 'under siege';
    if (side(r) === 'theirs') return '';
    if (pacifying(r)) return 'locked';
    if (acted(r)) return 'has acted this turn';
    return '';
  }
  function _renderCity(r) {
    const el = document.getElementById('cd-card');
    if (!el) return;
    const C = II.cityDock.card, mine = side(r) === 'mine';
    // the line: (someone else's: its owner ·) its role · its province · its state; besieged, who by before the province
    const st = _state(r), held = II.siege.ui.heldTab(r), prov = C.provinceName(r);
    const line = [mine ? '' : C.owner(r), esc(pvCityRoleLabel(r)), held ? esc(st) : '', prov, !held && st ? esc(st) : ''].filter(Boolean).join(' · ');
    let name = '<span class="dk-name__t">' + esc(r.name) + '</span>';
    if (mine) {
      // ‹ › through your cities, in the city list's order; Appoint beside, lit when it can
      const order = II.province.cityOrder(), i = order.findIndex(c => String(c.id) === _id);
      if (order.length > 1) {
        name = '<button type="button" class="cd-step" data-cstep="-1" aria-label="Previous city">‹</button>' + name
          + '<button type="button" class="cd-step" data-cstep="1" aria-label="Next city">›</button><span class="cd-step__n">' + (i + 1) + ' / ' + order.length + '</span>';
      }
      const ap = _appointChoices(r);
      name += '<button type="button" class="cab-btn dk-appoint' + (ap.can ? ' cab-btn--go' : '') + '" data-ccmd="appoint" aria-pressed="' + _appoint + '"'
        + (G.phase === 'campaign' ? '' : ' disabled') + '>' + ico('vexillum') + 'Appoint</button>';
    } else name += C.relation(r);
    el.innerHTML = '<div class="dk-head"><div class="dk-name">' + name + '</div>'
      + '<div class="dk-line"><span class="dk-line__t">' + line + '</span>' + C.weather(r) + C.laurel(r) + '</div></div>'
      + C.ledger(r);
    C.vars(el);
  }

  // Appoint's choices (a general here, or deploy the one waiting; an admiral where warships dock), on
  // the rail while Appoint is pressed; `can` when one of them can be taken now.
  function _appointChoices(r) {
    const live = G.phase === 'campaign';
    const gen = getGeneralAtRegion(r.id);
    const out = [];
    const spare = II.modals.garrisonSpare(r);   // all but one heavy infantry (deploy, reinforce)
    if (gen) {
      out.push({ ok: live && spare >= 1, html: btn('data-ccmd="deploy"', 'cohors', 'Deploy ' + gen.name.split(' ').pop() + '\'s army',
        { go: live && spare >= 1, off: !live || spare < 1, tip: spare < 1 ? 'No troops to spare in the garrison' : '' }) });
    } else {
      const cost = II.generals.appointCost();
      const why = G.gold < cost ? 'Need ' + cost + ' Au' : II.modals.garrisonMen(r) < 3 ? 'Needs 3 troops in the garrison' : '';
      out.push({ ok: live && !why, html: btn('data-ccmd="general"', 'gladii', 'General · ' + (cost ? cost + ' Au' : 'free'), { go: live && !why, off: !live || !!why, tip: why }) });
    }
    if (buildingLevel(r, 'harbor') > 0) {
      const ok = live && G.gold >= 80;
      out.push({ ok, html: btn('data-ccmd="admiral"', 'navis', 'Admiral · 80 Au', { go: ok, off: !ok, tip: G.gold < 80 ? 'Need 80 Au' : '' }) });
    }
    return { can: out.some(o => o.ok), html: out.map(o => o.html).join('') };
  }

  // The Garrison tab's orders, its first cards: Reinforce (garrison troops to a neighbouring city of
  // yours) — or, someone else's, Diplomacy ↗ (the Diplomacy panel on a great power).
  function _orders(r) {
    const order = (attr, glyph, word, off, tip) => '<button type="button" class="cd-card dk-order" ' + attr + (off ? ' disabled' : '')
      + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + ico(glyph, 'cd-card__g') + '<span class="cd-card__name">' + esc(word) + '</span></button>';
    if (side(r) === 'mine') {
      const live = G.phase === 'campaign', spare = II.modals.garrisonSpare(r);
      const friend = adj(r.id).some(id => { const n = R(id); return n && II.utils.isPlayerKey(n.owner); });
      return order('data-ccmd="reinforce"', 'cohors', 'Reinforce', !(live && friend && spare > 0),
        !friend ? 'No city of yours borders ' + r.name : spare < 1 ? 'No troops to spare in the garrison' : 'Send troops from the garrison to a city of yours beside it');
    }
    if (isIndependentOwner(r.owner)) return '';
    return order('data-ccmd="diplo"', 'caduceus', 'Diplomacy ↗', false, fac(r.owner).name + ' in the Diplomacy panel');
  }

  // ── tabs ───────────────────────────────────────────────────────────────────
  function _renderTabs(r) {
    const el = document.getElementById('cab-tabs');
    if (!el) return;
    const T = side(r) === 'mine' ? [
      ['buildings', 'capitolium', 'Buildings', 'The fort, the road, the ' + II.flavour.t('colony').toLowerCase() + ', public works and a promotion share the city\'s one action a turn; buildings take gold, a slot and turns'],
      ['garrison', 'scutum', 'Garrison', 'Grows by one a turn up to the tier\'s cap; recruits come on top'],
      ['recruit', 'cohors', 'Recruit', 'Up to ' + ARMY_RECRUIT_BRANCHES_PER_TURN + ' a turn, into the garrison'],
    ] : [
      ['garrison', 'scutum', 'Garrison', 'Its men, as far as you know them, and its ships'],
      ['agents', 'oculus', 'Agents', 'An agent of yours here knows the city while it stays, and runs one operation a turn'],
    ];
    const cur = _tab(r), SJ = II.cityDock.subjects;
    if (SJ && SJ.has(r)) { const s = SJ.label(r); T.push(['subjects', s.glyph, s.word, '', s.n]); }
    if (II.siege.ui.heldTab(r)) { const s = II.siege.ui.heldLabel(r); T.push(['siege', s.glyph, s.word, '', s.n]); }
    // (a tab's name leads its tooltip: in a narrow window the tab is its icon alone, _fitTabs)
    el.innerHTML = T.map(([k, g, t, tip, n]) => '<button type="button" class="cab-tab" role="tab" data-ctab="' + k + '" aria-selected="' + (k === cur) + '"'
      + ' aria-label="' + esc(t) + '" title="' + esc(t + (tip ? ' — ' + tip : '')) + '">'
      + ico(g) + t + (n ? '<i>' + esc(n) + '</i>' : '') + '</button>').join('') + '<div class="cd-rail" hidden></div>';
  }
  // A window too narrow for the widest line beside the tabs' names (about 1,100 px and less): the
  // tabs keep their icons. The window decides, not the card, so the tabs stay put as cards are clicked.
  const RAIL_W = 640;   // the widest line any people's card can show: 625 px (docs/mockups/city-dock-details), and a margin
  let _tight = { key: '', on: false };   // (measured once for a window, its tabs and its type)
  function _fitTabs() {
    const el = document.getElementById('cab-tabs'), dock = document.getElementById('campaign-army-dock');
    const tabs = el ? [...el.querySelectorAll('.cab-tab')] : [], last = tabs[tabs.length - 1];
    if (!last || !dock) return;
    const key = [innerWidth, innerHeight, document.documentElement.style.cssText, document.body.classList.contains('dock-between'), document.fonts && document.fonts.status, tabs.map(t => t.textContent).join('|')].join('/');
    if (key === _tight.key) { el.classList.toggle('is-tight', _tight.on); return; }
    el.classList.remove('is-tight');
    const zoom = (dock.getBoundingClientRect().width / dock.offsetWidth) || 1;   // the dock's zoom: rects are drawn, RAIL_W is the dock's px
    _tight = { key, on: el.classList.toggle('is-tight', (el.getBoundingClientRect().right - last.getBoundingClientRect().right) / zoom < RAIL_W) };
  }

  // ── the tray ───────────────────────────────────────────────────────────────
  // A card, a unit card's height: its category the colour on its top edge, its glyph and name,
  // and at its foot what it costs (↑ an upgrade), else its state: ✓ done, the turns left, repairing.
  function card(o) {
    return '<button type="button" class="cd-card' + (o.id === _sel ? ' is-sel' : '') + (o.off ? ' is-off' : '') + (o.empty ? ' cd-card--empty' : '') + '"'
      + (o.cat ? ' data-cat="' + o.cat + '"' : '') + ' data-ccard="' + esc(o.id) + '"' + (o.tip ? ' title="' + esc(o.tip) + '"' : '') + '>'
      + (o.top ? '<span class="cd-card__top">' + o.top + '</span>' : '')
      + (o.mark ? ico(o.mark, 'cd-card__mark') : '')
      + (o.art || ico(o.glyph, 'cd-card__g'))
      + (o.name ? '<span class="cd-card__name">' + esc(o.name) + '</span>' : '')
      + (o.bar != null ? '<progress class="cd-card__bar" max="100" value="' + o.bar + '"></progress>' : '')
      + (o.foot != null ? '<span class="cd-card__foot' + (o.done ? ' is-done' : '') + '">' + o.foot + '</span>' : '')
      + (o.free ? '<span class="cd-card__free">' + esc(o.free) + '</span>' : '')
      + '</button>';
  }
  // A price on a card's foot (an upgrade's after its ↑), as on the Recruit shelf.
  const priced = (n, up) => (up ? '↑ ' : '') + ico('aureus', 'cd-price') + n;
  const stars = n => '<span class="cd-stars">' + [1, 2, 3].map(i => '<b' + (i <= n ? ' class="on"' : '') + '>★</b>').join('') + '</span>';
  // a group of cards, its bracket (and the bracket's ?) over it
  const group = (brk, help, inner) => '<div class="cd-grp">' + (brk ? '<span class="cd-grp__brk">' + esc(brk) + (help ? II.help.mark(help, brk) : '') + '</span>' : '')
    + '<div class="cd-grp__cards">' + inner + '</div></div>';
  const RULE = '<span class="cd-rule" aria-hidden="true"></span>';

  // the side's tab — the Siege tab only while the city is besieged, the Subjects tab while it has one
  const _tab = r => {
    const t = _tabs[side(r)];
    if (t === 'siege' && !II.siege.ui.heldTab(r)) return 'buildings';
    if (t === 'subjects' && !(II.cityDock.subjects && II.cityDock.subjects.has(r))) return side(r) === 'mine' ? 'buildings' : 'garrison';
    return t;
  };
  function _renderTray(r) {
    const tray = document.getElementById('cab-tray-cards');
    if (!tray) return;
    _cards = {};
    const s = side(r), tab = _tab(r);
    tray.setAttribute('data-tab', 'city-' + tab);
    if (tab === 'siege') {
      tray.innerHTML = II.siege.ui.heldHtml(r);
      II.siege.ui.paint(tray);
      _fitRow();
      _relayout();
      return;
    }
    if (tab === 'subjects') {
      const cs = II.cityDock.subjects.cards(r);
      cs.forEach(c => { _cards[c.id] = c; });
      tray.innerHTML = group('', '', cs.map(card).join(''));
    } else if (s === 'theirs') tray.innerHTML = tab === 'agents' ? _agentsHtml(r) : _theirGarrisonHtml(r);
    else if (tab === 'garrison') tray.innerHTML = _garrisonHtml(r);
    else if (tab === 'recruit') tray.innerHTML = _recruitHtml(r);
    else tray.innerHTML = _list ? _buildListHtml(r) : _buildingsHtml(r);
    if (_sel && !_cards[_sel]) _sel = null;
    _paint(tray, r);
    II.cityDock.card.vars(tray);
    _fitRow();
    _relayout();
  }
  // One row of cards: what doesn't fit pages behind a › card (army-bar.js fitRow).
  function _fitRow() {
    const tray = document.getElementById('cab-tray-cards');
    if (!tray || !_id || _alone) return;
    _page = II.ui.armyBar.fitRow(tray, _page);
  }

  function _whyNot(r) {
    if (G.phase !== 'campaign') return 'not now';
    if (pacifying(r)) return 'locked';
    if (acted(r)) return 'acted this turn';
    return '';
  }

  // the city's one action a turn
  function _actions(r) {
    const can = !acted(r) && G.phase === 'campaign' && !pacifying(r);
    const why = _whyNot(r);
    const trait = REGION_TRAITS[pvProvince];
    const fortCost = 200 - (trait && trait.type === 'fort_discount' ? trait.value : 0), fort = r.fort || 0;
    const RZ = ROMANIZATION.actions || {};
    const colCost = RZ.coloniaCost || 120, pwCost = RZ.publicWorksCost || 60, pwCool = RZ.publicWorksCooldownTurns || 3, pwGain = RZ.publicWorksGain || 10;
    const lastPW = (G.townLastPublicWorks && G.townLastPublicWorks[r.id]) || 0;
    const pwWait = lastPW > 0 ? Math.max(0, pwCool - ((G.turn || 0) - lastPW)) : 0;
    const rz = Math.round(r.romanization || 0);
    const army = Object.values(G.armies || {}).some(a => a && a.locationId === r.id);
    const L = romanizationLabels(), colonia = II.flavour.t('colony');
    const out = [];
    out.push({ id: 'act:fort', cat: 'military', glyph: 'fort', name: 'Fort', top: stars(fort),
      foot: fort >= 3 ? '✓' : priced(fortCost, true), done: fort >= 3, off: fort < 3 && (!can || G.gold < fortCost),
      line: fort < 3 ? 'Fort → level ' + (fort + 1) : 'Fort, level 3', title: 'Level ' + Math.min(3, fort + 1),
      fx: fort < 3 ? [fact('fort', '+' + (fort + 1) * 18 + '% defence', 'good', fort ? '+' + fort * 18 + '%' : ''), fact('fasces', '−3 unrest', 'good')]   // (pvAct)
        : [fact('fort', '+54% defence', 'good')],
      help: '+18 % defence a level when the city is attacked; each upgrade eases unrest.',
      verb: fort < 3 ? { word: (fort ? 'Upgrade' : 'Build') + ' · ' + fortCost + ' Au', ok: can && G.gold >= fortCost, why: why || 'Need ' + fortCost + ' Au' } : null });
    out.push({ id: 'act:road', cat: 'civic', glyph: 'road', name: 'Road', foot: r.road ? '✓' : priced(100), done: !!r.road,
      off: !r.road && (!can || G.gold < 100),
      line: 'Road', fx: [fact('aureus', '+20% income', 'good'), fact('road', 'joins the roads')],
      help: '+20 % income here, and the city joins the road network (a trade post needs one).',
      verb: r.road ? null : { word: 'Build · 100 Au', ok: can && G.gold >= 100, why: why || 'Need 100 Au' } });
    const col = !!r._romzColoniaBonus;
    out.push({ id: 'act:colonia', cat: 'culture', glyph: 'colonia', name: colonia, foot: col ? '✓' : priced(colCost), done: col,
      off: !col && (!can || !army || G.gold < colCost),
      line: colonia, fx: [fact('colonia', '+' + (RZ.coloniaAccrualBonus || 1) + ' ' + L.noun + ' a turn', 'good'), fact('colonia', 'never below ' + (RZ.coloniaFloor || 25))],
      help: 'Veteran settlers: ' + L.noun + ' never falls below ' + (RZ.coloniaFloor || 25) + ' here, and gains ' + (RZ.coloniaAccrualBonus || 1) + ' more a turn. Needs an army in the city.',
      verb: col ? null : { word: 'Found · ' + colCost + ' Au', ok: can && army && G.gold >= colCost, why: why || (!army ? 'Needs an army here' : 'Need ' + colCost + ' Au') } });
    out.push({ id: 'act:pw', cat: 'culture', glyph: 'opera', name: 'Public works', foot: rz >= 100 ? '✓' : pwWait ? plural(pwWait, 'turn') : priced(pwCost), done: rz >= 100,
      off: rz < 100 && (!!pwWait || !can || G.gold < pwCost),
      line: 'Public works', fx: [fact('opera', '+' + pwGain + ' ' + L.noun, 'good'), fact('hora', 'then a ' + pwCool + '-turn wait', 'time')],
      help: '+' + pwGain + ' ' + L.noun + ' here; then ' + pwCool + ' turns before the next.',
      verb: rz >= 100 ? null : { word: 'Fund · ' + pwCost + ' Au', ok: !pwWait && can && G.gold >= pwCost,
        why: pwWait ? 'Again in ' + plural(pwWait, 'turn') : why || 'Need ' + pwCost + ' Au' } });
    // promotion, while there is a tier to rise to (the last is the capital's alone)
    const t = r.tier || 1;
    if (t < 4 || (t === 4 && r.capital === true)) {
      const pc = canPromote(r);
      out.push({ id: 'act:promote', cat: 'civic', glyph: 'urbs', name: 'Promote', foot: priced(pc.cost, true), off: !pc.ok,
        line: 'Promote → ' + TIER_NAMES[t + 1], title: TIER_NAMES[t + 1],
        fx: [fact('capitolium', '+' + plural(TIER_SLOT_CAP[t + 1] - TIER_SLOT_CAP[t], 'slot'), 'good'),
          fact('aureus', '+' + (TIER_INCOME[t + 1] - TIER_INCOME[t]) + ' a turn', 'good'), fact('plebs', Math.floor(r.population || 0) + ' of ' + pc.threshold + ' people')],
        help: 'The city rises a tier: more slots, more income, a larger garrison.',
        verb: { word: 'Promote · ' + pc.cost + ' Au', ok: pc.ok, why: pc.reason } });
    }
    return out;
  }

  // its buildings, those being built, and its empty slots
  function _buildings(r) {
    const order = ['barracks', 'stable', 'archery_range', 'market', 'granary', 'temple', 'mine', 'farm', 'aqueduct', 'basilica', 'forum', 'harbor', 'trade_post'];
    const queued = new Map(buildingsInConstruction(r).map(p => [p.buildingId, p]));
    const out = [];
    order.forEach(key => {
      const lv = buildingLevel(r, key), p = queued.get(key), def = BUILDING_CATALOG[key];
      if ((!lv && !p) || !def) return;
      const max = def.maxLevel || def.tiers.length;
      const nameAt = l => key === 'market' ? getPvMarketTiers()[l - 1].label : bName(key);
      const toName = l => key === 'market' ? nameAt(l) : 'Level ' + l;
      if (p) {
        const to = p.targetLevel || 1;
        const total = Math.max(1, (p.completesTurn || 0) - (p.startedTurn || 0)), left = Math.max(0, (p.completesTurn || 0) - (G.turn || 0));
        out.push({ id: 'bld:' + key, cat: def.category, glyph: glyphOf(key), name: nameAt(to), top: max > 1 ? 'Lv ' + to : '',
          bar: Math.round((1 - left / total) * 100), foot: plural(left, 'turn'),
          line: nameAt(to) + (lv ? ', level ' + to : ''), title: lv ? toName(to) : nameAt(to),
          fx: buildingFacts(key, to).concat(turnsFact(left, true)),
          help: _pvBuildingFlavour(key, to),
          verb: { word: 'Cancel', ok: true, cancel: true } });
        return;
      }
      const nb = lv < max ? nextBuildTier(r, key) : null;
      const chk = canBuildHere(r, key), mend = II.province.buildingRepairing(r, key);
      const cost = nb ? effectiveBuildCost(r, nb.tier.cost) : 0;
      out.push({ id: 'bld:' + key, cat: def.category, glyph: glyphOf(key), name: nameAt(lv), top: max > 1 ? 'Lv ' + lv : '',
        foot: mend ? 'repairing' : nb ? priced(cost, true) : '✓', done: !nb && !mend, off: mend || (!!nb && (!chk.ok || G.gold < cost)),
        line: nb ? nameAt(lv) + ' → ' + (key === 'market' ? nameAt(lv + 1) : 'level ' + (lv + 1)) : nameAt(lv),
        title: nb ? toName(lv + 1) : nameAt(lv),   // what it becomes, not what it was
        fx: nb ? stepFacts(key, lv + 1).concat(turnsFact(nb.tier.buildTime || 1)) : buildingFacts(key, lv),
        help: _pvBuildingFlavour(key, nb ? lv + 1 : lv),
        verb: nb ? { word: 'Upgrade · ' + cost + ' Au', ok: chk.ok && G.gold >= cost, why: chk.ok ? 'Need ' + cost + ' Au' : chk.reason } : null });
    });
    // the empty slots, folded into one card: "+ n free"
    const free = citySlotCap(r) - citySlotsUsed(r);
    if (free > 0) out.push({ id: 'slot', empty: true, glyph: 'plus', tip: free > 1 ? 'Build here · ' + free + ' slots free' : 'Build here', free: free > 1 ? free + ' free' : '' });
    return out;
  }

  // what an empty slot can take: the buildings not yet here (those here go further on their own card)
  function _newBuildings(r) {
    const order = ['barracks', 'stable', 'archery_range', 'market', 'granary', 'mine', 'farm', 'temple', 'aqueduct', 'basilica', 'forum', 'harbor', 'trade_post'];
    const queued = new Set(buildingsInConstruction(r).map(p => p.buildingId));
    return order.filter(key => BUILDING_CATALOG[key] && !buildingLevel(r, key) && !queued.has(key)).map(key => {
      const def = BUILDING_CATALOG[key], tier = def.tiers[0], turns = tier.buildTime || 1;
      const chk = canBuildHere(r, key);
      const cost = effectiveBuildCost(r, tier.cost);
      const syn = citySynergyOnBuild(r, key, 1);
      return { id: 'new:' + key, cat: def.category, glyph: glyphOf(key), name: bName(key),
        foot: priced(cost), off: !chk.ok || G.gold < cost, tip: chk.ok ? '' : chk.reason,
        line: bName(key), fx: buildingFacts(key, 1).concat(turnsFact(turns)),
        help: _pvBuildingFlavour(key, 1) + (syn ? ' With it: ' + syn.label + ', ' + syn.desc + '.' : ''),
        verb: { word: 'Build · ' + cost + ' Au', ok: chk.ok && G.gold >= cost, why: chk.ok ? 'Need ' + cost + ' Au' : chk.reason } };
    });
  }

  function _buildingsHtml(r) {
    const acts = _actions(r), blds = _buildings(r);
    acts.concat(blds).forEach(c => { if (!c.empty) _cards[c.id] = c; });
    return '<div class="cd-grp cd-grp--acts"><span class="cd-grp__brk">one a turn</span>'
      + '<div class="cd-grp__cards">' + acts.map(card).join('') + '</div></div>'
      + RULE
      + '<div class="cd-grp"><div class="cd-grp__cards">' + blds.map(card).join('') + '</div></div>';
  }
  function _buildListHtml(r) {
    const list = _newBuildings(r);
    list.forEach(c => { _cards[c.id] = c; });
    return '<div class="cd-grp"><div class="cd-grp__cards">'
      + '<button type="button" class="cd-card cd-card--back" data-cback title="Back to the buildings">' + ico('capitolium', 'cd-card__g') + '<span class="cd-card__name">← Back</span></button>'
      + list.map(card).join('') + '</div></div>';
  }

  // the garrison: its men as the dock's cards (light infantry first, as the dialogs show them), and
  // the warships docked in its harbour — each card with its name under it
  const named = (inner, name) => '<span class="dk-named">' + inner + '<span class="dk-named__n">' + esc(name || '') + '</span></span>';
  function _men(r) {
    const tree = getTroopTree(r.owner);
    const nameOf = cls => { const t = tree && tree[cls]; const n = t && (t[garrisonTier(r, cls) - 1] || t[0]); return n ? n.name : (TROOP_TREE_CLASS_LABELS[cls] || cls); };
    return II.dialog.garrisonCards(r).map(([cls, n, sp]) => sp
      ? named('<span class="cd-unit" data-spec="' + sp + ':' + n + '"></span>', (II.armies.specialById(sp) || {}).name)   // a people's special (armies-special.js)
      : named('<span class="cd-unit" data-unit="' + cls + ':' + n + '"></span>', nameOf(cls))).join('');
  }
  // the docked warships, one card a kind (its type, its hull's tier, its squadron if hired) with how many, as the men are
  function _shipGroups(r) {
    const groups = new Map();
    (Array.isArray(r.ships) ? r.ships : []).forEach((s, i) => {
      const q = II.navies.squadronOf(s), k = s.type + ':' + (s.tier || 1) + ':' + (q ? q.id : '') + ':' + (s.builder || '');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(i);
    });
    return [...groups.values()];
  }
  const _ships = r => _shipGroups(r).map(g => named('<span class="cd-unit" data-ship="' + g.join(',') + '"></span>',
    (II.navies.shipStats(r.ships[g[0]], r.owner) || {}).name || 'Warship')).join('');
  // Each land border as a card: its people's colour, its men (? until scouted), "yours" in green, red when it could take the city.
  function _bordersHtml(r) {
    const list = II.cityDock.card.borders(r);
    if (!list.length) return '';
    return RULE + group('borders', '', list.map(b => named('<button type="button" class="dk-border' + (b.yours ? ' is-yours' : b.threat ? ' is-threat' : '') + '" data-cborder="' + esc(b.id) + '" title="' + esc(b.who) + '">'
      + '<i class="cd-dot" data-c="' + esc(b.c) + '"></i><b>' + (b.known ? b.men : '?') + '</b><em>' + (!b.known ? 'not scouted' : b.yours ? 'yours' : b.men === 1 ? 'man' : 'men') + '</em></button>', b.name)).join(''));
  }
  function _garrisonHtml(r) {
    const base = r.baseGarrison || { inf: 0, cav: 0, arc: 0 };
    const cap = tierGarrisonCap(r);
    const men = _men(r), ships = _ships(r);
    let html = group('orders', '', _orders(r)) + RULE
      + '<div class="cd-grp" title="Base garrison: infantry ' + (base.inf || 0) + ' of ' + (cap.inf || 0) + ', cavalry ' + (base.cav || 0) + ' of ' + (cap.cav || 0)
      + ', archers ' + (base.arc || 0) + ' of ' + (cap.arc || 0) + '; the rest were raised"><div class="cd-grp__cards">'
      + (men || '<span class="cab-tray__note">No garrison</span>') + '</div></div>';
    if (ships) html += RULE + '<div class="cd-grp" title="Docked; an admiral puts them to sea"><div class="cd-grp__cards">' + ships + '</div></div>';
    return html + _bordersHtml(r);
  }

  // someone else's garrison: Diplomacy ↗ for a great power; its men while you know them, a card you
  // haven't counted until then; its ships at the quay once it is in sight
  function _theirGarrisonHtml(r) {
    const E = II.espionage, k = E.knowledge(r), a = E.agentAt(r.id);
    const orders = _orders(r);
    let html = orders ? group('', '', orders) + RULE : '';
    if (E.knows(r)) {
      const by = k === 'full' ? '' : a && E.intel(r.id) ? a.name + '\'s count' : 'your client';
      html += group(by, by ? (a ? 'Renewed each turn ' + E.title(a) + ' stays.' : 'Your client hides nothing from you.') : '',
        _men(r) || '<span class="cab-tray__note">No garrison</span>');
    } else {
      html += group('not scouted', 'An agent posted here counts its men while it stays (Agents).', named('<span class="cd-unit" data-myst></span>', ''));
    }
    const ships = _ships(r);
    if (ships && k !== 'charted') html += RULE + group('docked', '', ships);
    return html;
  }

  // Agents: yours here and its operations — one a turn; with none here, the free ones to post
  // (or a new one to recruit) and those at work elsewhere.
  function _agentsHtml(r) {
    const E = II.espionage, C = ESPIONAGE_CONSTANTS, live = G.phase === 'campaign';
    const rankHelp = 'A Veteran after ' + C.rankOps[0] + ' operations (risk ×' + C.rankMult[1] + '), a Master after ' + C.rankOps[1]
      + ' (×' + C.rankMult[2] + '). Recalled, an agent is home next turn.';
    const at = (x, st) => st === 'travelling' ? 'on the way to ' + R(x.postedTo).name : st === 'returning' ? 'on the way home'
      : st === 'forging' ? 'forging a claim in ' + R(x.postedTo).name : 'in ' + R(x.postedTo).name;
    const here = E.agentAt(r.id);
    if (here) {
      const st = E.status(here), cf = st === 'forging';
      const me = { id: 'agent:' + here.id, cat: 'strategic', glyph: 'oculus', name: here.name, top: stars(E.rank(here) + 1),
        foot: st === 'travelling' ? 'next turn' : cf ? 'forging' : 'in place',
        line: E.title(here) + ' · ' + E.rankName(here),
        sub: st === 'travelling' ? 'in place next turn' : Math.round(E.risk(here, r) * 100) + ' % caught a turn' + (here.ops ? ' · ' + plural(here.ops, 'operation') : ''),
        help: 'Knows the city while it stays; caught, it is lost, and ' + fac(r.owner).name + ' remembers. ' + rankHelp,
        verb: { word: 'Recall', ok: live, why: 'Not now', cancel: true } };
      const ops = E.ops(here, r).map(o => ({ id: 'op:' + o.id, cat: o.cat, glyph: o.glyph, name: o.name, off: !o.verb.ok,
        line: o.line, sub: o.sub, help: o.help, verb: o.verb }));
      [me].concat(ops).forEach(c => { _cards[c.id] = c; });
      return group('', '', card(me)) + RULE + group(here.lastOp === G.turn ? 'one a turn · done' : 'one a turn', '', ops.map(card).join(''));
    }
    const p = E.postable(r), cards = [];
    E.free().forEach(x => cards.push({ id: 'free:' + x.id, cat: 'strategic', glyph: 'oculus', name: x.name, top: stars(E.rank(x) + 1),
      foot: 'free', off: !p.ok || !live, line: E.title(x) + ' · ' + E.rankName(x), sub: p.ok ? 'in place next turn' : p.why,
      help: 'Posted here, it knows the city while it stays — and may be caught at each turn\'s end, likelier behind walls and a large garrison. ' + rankHelp,
      verb: { word: 'Post here', ok: p.ok && live, why: live ? p.why : 'Not now', go: true } }));
    const n = E.list().length;
    if (n < C.agentCap) {
      cards.push({ id: 'recruit', cat: 'strategic', glyph: 'plus', name: 'Recruit', off: G.gold < C.agentCost || !live,
        line: 'Recruit an agent', sub: n + ' of ' + C.agentCap + ' in your corps',
        help: 'A new agent, free to post next to your land or an army of yours. You may keep ' + C.agentCap + '.',
        verb: { word: 'Recruit · ' + C.agentCost + ' Au', ok: live && G.gold >= C.agentCost, why: live ? 'Need ' + C.agentCost + ' Au' : 'Not now', go: true } });
    }
    E.list().filter(x => E.status(x) !== 'free').forEach(x => {
      const st = E.status(x);
      cards.push({ id: 'away:' + x.id, cat: 'strategic', glyph: 'oculus', name: x.name, top: stars(E.rank(x) + 1),
        foot: st === 'returning' ? 'home' : R(x.postedTo).name, off: true,
        line: E.title(x) + ' · ' + E.rankName(x), sub: at(x, st), help: rankHelp,
        verb: st === 'returning' ? null : { word: 'Recall', ok: live, why: 'Not now', cancel: true } });
    });
    cards.forEach(c => { _cards[c.id] = c; });
    return group(p.ok ? 'post an agent here' : p.why.toLowerCase(), '', cards.map(card).join(''));
  }

  // recruiting: a shelf — the unit's card, its name and its price, and why not when it can't be raised; the
  // verb is the selected card's button on the rail (_renderRail), or a second click on the card. The
  // city's one action a turn doesn't hold recruiting back: it has its own count a turn.
  function _recruitHtml(r) {
    const can = G.phase === 'campaign' && !pacifying(r);
    const cant = () => (pacifying(r) ? 'locked' : 'not now');
    const used = (G.townRecruits && G.townRecruits[r.id]) || 0, full = used >= ARMY_RECRUIT_BRANCHES_PER_TURN;
    const tree = getTroopTree(r.owner);
    const b = II.province.workingBuildings(r), out = id => II.province.buildingRepairing(r, id);
    const ROWS = [['heavy', 'recruit_heavy', 4, 'barracks'], ['light', 'recruit_light', 2, null], ['cav', 'recruit_cav', 2, 'stable'], ['arc', 'recruit_arc', 2, 'archery_range']];
    // (greyed when it can't be raised; why is its line's, on the rail, when it is picked)
    const offer = (id, art, name, why, cost) => '<div class="cab-shelf__offer' + (id === _sel ? ' is-sel' : '') + (why ? ' is-off' : '') + '" data-ccard="' + id + '"'
      + (why ? ' title="' + esc(name + ' · ' + why) + '"' : '') + '>'
      + art + '<span class="cab-shelf__name">' + esc(name) + '</span><span class="cab-shelf__price' + (G.gold < cost ? ' is-short' : '') + '">' + priced(cost) + '</span></div>';
    // the rail's facts: what it adds (its HP is on its card), and how many more this turn while it can be raised
    const left = why => (why ? [] : [fact('cohors', (ARMY_RECRUIT_BRANCHES_PER_TURN - used) + ' left this turn', 'time')]);
    let html = '<div class="cab-shelf">';
    ROWS.forEach(([cls, type, n, need]) => {
      const node = tree[cls][0], cost = pvRecruitCost(type, pvProvince);
      const why = need && !b[need] ? (out(need) ? bName(need) + ' under repair' : 'needs ' + bName(need)) : !can ? cant() : full ? used + ' of ' + ARMY_RECRUIT_BRANCHES_PER_TURN + ' this turn' : '';
      _cards['rec:' + cls] = { line: node.name, glyph: UNIT[cls][0],
        fx: [fact(UNIT[cls][0], '+' + n + ' ' + UNIT[cls][1], 'good')].concat(left(why)),
        help: (TROOP_TREE_CLASS_LABELS[cls] || cls) + ', tier I.',
        verb: { word: 'Recruit · ' + cost + ' Au', ok: !why && G.gold >= cost, why: why || 'Need ' + cost + ' Au', recruit: type } };
      html += offer('rec:' + cls, '<span class="cab-shelf__art" data-offer="' + cls + ':' + n + '"></span>', node.name, why, cost);
      // the people's special, right after its column's row (armies-special.js cityGate): one into the garrison
      const g = II.armies.specialCityGate ? II.armies.specialCityGate(r) : null;
      if (g && g.sp && g.sp.cls === cls) {
        const sp = g.sp;
        _cards['rec:special'] = { line: sp.name, glyph: 'stella', fx: [fact('stella', '+1 ' + UNIT[cls][1], 'good')].concat(left(g.why)),
          help: (TROOP_TREE_CLASS_LABELS[cls] || cls) + ', your people\'s special. Raised where ' + II.armies.specialGateWords(sp).toLowerCase() + ' stands.',
          verb: { word: 'Recruit · ' + g.cost + ' Au', ok: g.ok, why: g.why || 'Need ' + g.cost + ' Au', recruit: 'recruit_special' } };
        html += offer('rec:special', '<span class="cab-shelf__art" data-offer-special="' + sp.id + ':1"></span>', sp.name, g.why, g.cost);
      }
    });
    const hl = buildingLevel(r, 'harbor');
    if (hl > 0) {
      const seaAdj = adj(r.id).some(id => isSeaZone(id));
      const capN = harborBuildCap(r), built = (G.townShipBuilds && G.townShipBuilds[r.id]) || 0;
      const blk = regionBlockaded(r);
      html += RULE;
      ['assault', 'missile'].forEach(type => {
        const node = II.navies.stats(type, hl, r.owner);
        const why = !seaAdj ? 'no sea alongside' : out('harbor') ? bName('harbor') + ' under repair' : blk ? 'port blockaded' : built >= capN ? built + ' of ' + capN + ' this turn'
          : !can ? cant() : '';
        _cards['ship:' + type] = { line: node.name, glyph: 'navis',
          fx: [type === 'assault' ? fact('rostrum', 'front line') : fact('arcus', 'second line')],
          help: type === 'assault' ? 'The front line: rams and boards.' : 'The second line: stands off and looses volleys.',
          verb: { word: 'Build · ' + node.cost + ' Au', ok: !why && G.gold >= node.cost, why: why || 'Need ' + node.cost + ' Au', ship: type } };
        html += offer('ship:' + type, '<span class="cab-shelf__art" data-newship="' + type + ':' + hl + '"></span>', node.name, why, node.cost);
      });
    }
    return html + '</div>';
  }

  // the pictures: the dock's own unit and ship cards (army-bar.js), painted into their places
  function _paint(tray, r) {
    const AB = II.ui.armyBar;
    tray.querySelectorAll('[data-unit]').forEach(ph => {
      const [cls, n] = ph.getAttribute('data-unit').split(':');
      ph.appendChild(AB.unitCard(cls, garrisonTier(r, cls), +n, r.owner));   // the rank its battles have earned (veterancy.js)
    });
    tray.querySelectorAll('[data-myst]').forEach(ph => ph.appendChild(AB.mysteryCard(r.owner)));
    tray.querySelectorAll('[data-offer]').forEach(ph => {
      const [cls, n] = ph.getAttribute('data-offer').split(':');
      ph.appendChild(AB.unitCard(cls, 1, +n, r.owner));
    });
    // a people's special: on the shelf, and in the garrison (armies-special.js)
    tray.querySelectorAll('[data-offer-special], [data-spec]').forEach(ph => {
      const [id, n] = (ph.getAttribute('data-offer-special') || ph.getAttribute('data-spec')).split(':');
      const sp = II.armies.specialById(id);
      if (sp) ph.appendChild(AB.unitCard(sp.cls, 1, +n, r.owner, { special: sp.id }));
    });
    const ships = Array.isArray(r.ships) ? r.ships : [];
    tray.querySelectorAll('[data-ship]').forEach(ph => {
      const group = ph.getAttribute('data-ship').split(',').map(i => ships[+i]).filter(Boolean);
      if (group.length) ph.appendChild(AB.shipCard(group[0], r.owner, group));
    });
    tray.querySelectorAll('[data-newship]').forEach(ph => {
      const [type, tier] = ph.getAttribute('data-newship').split(':');
      const st = II.navies.stats(type, +tier, r.owner);
      ph.appendChild(AB.shipCard({ type, tier: +tier, hp: st.hull, maxHp: st.hull }, r.owner));
    });
  }

  // When the dock's place changes, the side lanes' room does too: the city list refits to it (it never scrolls).
  let _laneKey = '', _aloneH = 0;
  function _relayout() {
    const b = document.body.classList;
    const key = ['cd-alone', 'dock-between'].map(c => +b.contains(c)).join('') + (_alone ? _aloneH : '');
    if (key === _laneKey) return;
    _laneKey = key;
    _soon();
  }

  // ── the rail: the selected card on the tab row — its glyph, what it becomes and its ?, its facts,
  // its button at the far right. The button says its verb; one that can't is greyed and says why
  // instead, in few words, unless the price alone is why (the verb keeps it). With no card picked,
  // the tab's own line: your garrison and its defence, a free people's clientage, a besieged city's
  // barricades. ──────────────────────────────────────────────────────────────────────────────────
  const factHtml = f => '<span class="cd-fact' + (f.tone ? ' is-' + f.tone : '') + '">' + ico(f.g)
    + (f.from ? '<b>' + esc(f.from) + ' →</b> ' : '') + esc(f.t) + '</span>';
  // Your city's garrison on the rail (resistance v2, docs/features/resistance-v2.md §9.4): its town guards, which come
  // with its size and cost nothing, your soldiers beyond them, paid while it is still foreign, and while it still
  // resists the soldiers it needs; then its defence against its strongest neighbour.
  function _garrisonRail(r) {
    const S = II.settlement;
    if (!S || !S.guards) return '';
    const O = typeof OCCUPATION !== 'undefined' ? OCCUPATION : {};
    const guards = S.guards(r), soldiers = Math.max(0, S.units(r, true) - guards), up = Math.round(S.garrisonUpkeepOf(r));
    const tip = '<b>Town guards</b> come with the city\'s size and cost nothing; each holds down ' + O.guardHold + ' of its resistance.'
      + '<br><br><b>Your soldiers</b> in its garrison hold down ' + O.unitHold + ' each. While the city is still foreign (under '
      + ((O.lasting || {}).endAt || 90) + '% ' + esc(romanizationLabels().noun.toLowerCase()) + ') each costs half its upkeep in the field; '
      + 'at home they cost nothing.';
    const need = II.cityDock.card.need(r);
    const fx = [fact('scutum', 'Town guards ' + guards + ' · free')]
      .concat(soldiers ? [fact('cohors', 'Your soldiers ' + soldiers + (up ? ' · ' + up + ' Au a turn' : ' · free at home'), up ? 'bad' : '')] : [])
      .concat(need ? [fact('cohors', need + ' more to hold', 'bad')] : []);
    return '<span class="cd-rail__well">' + ico('scutum', 'cd-rail__g') + '<span class="cd-rail__name">Garrison' + II.help.mark(tip, 'Garrison') + '</span>'
      + '<span class="cd-rail__facts">' + fx.map(factHtml).join('') + '</span>' + II.cityDock.card.defence(r) + '</span>';
  }
  // A free people (no one's client): how near they are to yielding, and Demand / Sponsor when you can.
  function _clientageRail(r) {
    const owner = r.owner, sub = G.diplomacy && G.diplomacy.subjects && G.diplomacy.subjects[owner];
    if (!isIndependentOwner(owner) || sub || owner === 'neutral') return '';
    const c = II.cityDock.card.clientage(r), st = c.st, f = fac(owner);
    let verb = '';
    if (G.phase === 'campaign' && (st.wouldDemand || st.wouldSponsor)) {
      const inf = st.costIn === 'influence', poor = (inf ? II.diplomacy.influence() : G.gold) < st.cost;   // Demand is paid in Influence, Sponsor in gold
      verb = btn('data-ccmd="clientage"', 'libra', st.wouldDemand ? 'Demand' : 'Sponsor', {
        go: !st.blockedBy && !poor, off: !!st.blockedBy || poor, price: { g: inf ? 'laurus' : 'aureus', n: st.cost },
        tip: st.blockedBy ? st.blockWord : poor ? 'Need ' + st.cost + ' ' + (inf ? II.diplomacy.influenceWord() : 'Au') : st.wouldDemand ? f.name + ' yield: they become your client' : 'Sponsor a ruler: ' + f.name + ' become your client' });
    }
    return '<span class="cd-rail__well">' + ico('libra', 'cd-rail__g') + '<span class="cd-rail__name">Clientage' + II.help.mark(c.tip, 'Clientage') + '</span>'
      + '<span class="cd-rail__facts">' + factHtml(fact('libra', c.word, 'time')) + '</span>' + c.tug + verb + '</span>';
  }
  // Those of your subjects sent to this city, together.
  function _subjectsRail(r) {
    const l = II.cityDock.subjects.line(r);
    return l ? '<span class="cd-rail__well">' + ico(l.glyph, 'cd-rail__g') + '<span class="cd-rail__name">' + esc(l.name) + II.help.mark(esc(l.help), 'Subjects') + '</span>'
      + '<span class="cd-rail__facts">' + l.fx.map(factHtml).join('') + '</span></span>' : '';
  }
  function _renderRail() {
    const el = document.querySelector('#cab-tabs .cd-rail');
    if (!el) return;
    const r = _id && R(_id);
    if (_appoint && r && side(r) === 'mine') {
      el.innerHTML = '<span class="cd-rail__well cd-rail__well--choose">' + ico('vexillum', 'cd-rail__g') + '<span class="cd-rail__name">Appoint'
        + II.help.mark('A general here leads an army raised from this garrison; an admiral, where warships dock, puts them to sea. Each costs gold and needs men in the garrison.', 'Appoint')
        + '</span>' + _appointChoices(r).html + '</span>';
      el.hidden = false;
      II.cityDock.card.vars(el);
      return;
    }
    const c = _sel && _cards[_sel];
    if (!c) {
      const tab = r && _tab(r);
      const line = !r ? '' : tab === 'siege' ? II.siege.ui.heldLine(r) : tab === 'subjects' ? _subjectsRail(r)
        : tab !== 'garrison' ? '' : side(r) === 'mine' ? _garrisonRail(r) : _clientageRail(r);
      el.innerHTML = line;
      el.hidden = !line;
      II.cityDock.card.vars(el);
      return;
    }
    const v = c.verb, word = v && (v.ok || /^Need \d+ Au$/.test(v.why || '') ? v.word : whyWords(v.why));
    el.innerHTML = '<span class="cd-rail__well">' + ico(c.glyph || 'tabula', 'cd-rail__g')
      + '<span class="cd-rail__name">' + esc(c.title || c.line) + (c.help ? II.help.mark(esc(c.help), 'About ' + c.line) : '') + '</span>'
      + '<span class="cd-rail__facts">' + (c.fx || wordFacts(c.sub)).map(factHtml).join('') + '</span>'
      + (v ? btn('data-cverb="' + esc(_sel) + '"', '', word, { go: v.ok && !v.cancel, off: !v.ok, price: v.ok ? v.price : null, tip: v.price ? v.price.tip : '' }) : '') + '</span>';
    el.hidden = false;
  }

  // ── clicks ─────────────────────────────────────────────────────────────────
  // the city's card, the rail's Appoint and Clientage choices, the Garrison tab's orders
  function _onCmd(ev) {
    if (!_id) return;
    const bar = ev.target.closest && ev.target.closest('#cab-tabs [data-siege-bar]');   // a barricade, on a besieged city's line
    if (bar) { II.siege.ui.heldClick(ev, town()); return; }
    const s = ev.target.closest && ev.target.closest('[data-cstep]');
    if (s) { ev.stopPropagation(); _step(+s.getAttribute('data-cstep')); return; }
    const b = ev.target.closest && ev.target.closest('[data-ccmd]');
    if (!b || b.disabled) return;
    ev.stopPropagation();
    const cmd = b.getAttribute('data-ccmd'), r = town();
    if (cmd === 'appoint') { _appoint = !_appoint; if (_appoint) _sel = null; render(); return; }
    _appoint = false;
    if (cmd === 'general') doAppointGeneral(r.id);
    else if (cmd === 'admiral') doAppointAdmiral(r.id);
    else if (cmd === 'deploy') deployArmy(r.id);
    else if (cmd === 'reinforce') II.province.reinforce(r.id);
    else if (cmd === 'diplo') II.diplomacyUi.open(r.owner);
    else if (cmd === 'clientage') diploDemandClientageUI(r.owner);
    if (_id) render();
  }
  // ‹ › on the card: the city before or after this one in the city list's order
  function _step(d) {
    const order = II.province.cityOrder(), i = order.findIndex(c => String(c.id) === _id);
    if (order.length < 2 || i < 0) return;
    const next = order[(i + d + order.length) % order.length];
    if (!walk(next.id)) return;
    II.map.centreOn(next);
  }
  function _onTab(ev) {
    if (!_id) return;
    const t = ev.target.closest && ev.target.closest('[data-ctab]');
    if (!t) return;
    ev.stopPropagation();
    _tabs[side(town())] = t.getAttribute('data-ctab');
    _sel = null;
    _list = _building = false;
    _appoint = false;
    _page = 0;
    render();
  }
  function _onTray(ev) {
    if (!_id || !ev.target.closest) return;
    const t = ev.target;
    const pg0 = t.closest('[data-dkpage]');
    if (pg0 && _tab(town()) === 'siege') { ev.stopPropagation(); _page += +pg0.getAttribute('data-dkpage'); _fitRow(); return; }
    if (_tab(town()) === 'siege') { II.siege.ui.heldClick(ev, town()); return; }
    const bd = t.closest('[data-cborder]');   // a border: its city, the map on it
    if (bd) { ev.stopPropagation(); const n = R(bd.getAttribute('data-cborder')); if (n && open(n.id)) II.map.centreOn(n); return; }
    const pg = t.closest('[data-dkpage]');
    if (pg) { ev.stopPropagation(); _page += +pg.getAttribute('data-dkpage'); _fitRow(); return; }
    if (t.closest('[data-cback]')) { ev.stopPropagation(); _list = _building = false; _sel = null; _page = 0; render(); return; }
    const u = t.closest('.cd-unit');
    if (u) { ev.stopPropagation(); _garrisonStats(u); return; }
    const c = t.closest('[data-ccard]');
    if (!c) return;
    ev.stopPropagation();
    const id = c.getAttribute('data-ccard'), now = performance.now();
    if (now < _hushed) return;
    if (id === 'slot') { _list = _building = true; _sel = null; _appoint = false; _page = 0; _hushed = now + HUSH_MS; render(); return; }
    // clicked twice: bought, as its button on the rail would (never a Cancel or a Recall)
    const twice = _picked.id === id && now - _picked.t < DOUBLE_MS, v = (_cards[id] || {}).verb;
    _picked = { id: twice ? '' : id, t: now };
    if (twice && BUYS.test(id) && v && v.ok && !v.cancel) {
      _sel = id; _appoint = false;
      if (/^new:/.test(id)) _hushed = now + HUSH_MS;
      _run(id);
      return;
    }
    _sel = _sel === id ? null : id;
    _appoint = false;
    render();
    _offerStats(id);
  }
  // (hushed: the cards change places as the build list opens and closes, so a click more lands on none)
  const DOUBLE_MS = 400, HUSH_MS = 300, BUYS = /^(new|bld|act|rec|ship):/;
  let _picked = { id: '', t: 0 }, _hushed = 0;

  // ── a unit's stats: the sheet on the dock (unit-stat-panel.js) ────────────────────────────
  const _statsOff = () => { if (typeof closeUnitStatPanel === 'function') closeUnitStatPanel(); };
  // A Recruit offer picked: its stats, without its price (the rail's button says it); unpicked, they go.
  function _offerStats(id) {
    const r = town(), [kind, key] = id.split(':');
    if (_sel !== id || (kind !== 'rec' && kind !== 'ship')) { _statsOff(); return; }
    if (kind === 'ship') {
      const hl = buildingLevel(r, 'harbor'), st = II.navies.stats(key, hl, r.owner);
      showShipStatPanel({ type: key, tier: hl, hp: st.hull, maxHp: st.hull }, { faction: r.owner }, { noCost: true });
      return;
    }
    const sp = key === 'special' ? II.armies.specialOf(r.owner) : null;
    showUnitStatPanel({ fid: r.owner, cls: sp ? sp.cls : key, tier: 1, mode: 'city', special: sp ? sp.id : null, count: sp ? 1 : key === 'heavy' ? 4 : 2 });
  }
  // A garrison's man or docked ship: its stats (someone else's men, as a scout sees them); the
  // card marked while they show.
  function _garrisonStats(u) {
    const r = town(), mine = side(r) === 'mine';
    const unit = u.getAttribute('data-unit'), spec = u.getAttribute('data-spec'), ship = u.getAttribute('data-ship');
    if (!unit && !spec && ship == null) return;   // (a garrison not counted yet)
    const card = u.querySelector('.cab-card'), was = card && card.classList.contains('selected');
    document.querySelectorAll('#cab-tray-cards .cd-unit .cab-card.selected').forEach(c => c.classList.remove('selected'));
    if (was) { _statsOff(); return; }
    if (card) card.classList.add('selected');
    if (ship != null) { const sh = (Array.isArray(r.ships) ? r.ships : [])[+ship.split(',')[0]]; if (sh) showShipStatPanel(sh, { faction: r.owner }); return; }
    const [id, n] = (unit || spec).split(':'), sp = spec ? II.armies.specialById(id) : null;
    const cls = sp ? sp.cls : id;
    showUnitStatPanel({ fid: r.owner, cls, tier: sp ? 1 : garrisonTier(r, cls), mode: mine ? 'city' : 'scout', special: sp ? sp.id : null, count: +n });
  }
  // an agent's verb: what it did goes to the chronicle, and every surface redraws (this dock too)
  function _agentDone(res) {
    if (res && !res.ok && res.why) II.topbar.hint(res.why);
    window.refresh();
  }
  function _onVerb(ev) {
    if (!_id) return;
    const b = ev.target.closest && ev.target.closest('[data-cverb]');
    if (!b || b.disabled) return;
    ev.stopPropagation();
    _run(b.getAttribute('data-cverb'));
  }
  // what the picked card's button does
  function _run(id) {
    const r = town(), c = _cards[id];
    const [kind, key] = id.split(':');
    const E = II.espionage;
    if (kind === 'sub') { II.cityDock.subjects.act(r, key); return; }
    if (kind === 'rec') pvAct(c.verb.recruit);
    else if (kind === 'ship') pvBuildWarship(r.id, c.verb.ship);
    else if (kind === 'act' && key === 'promote') promoteCity(r.id);
    else if (kind === 'act') pvAct({ fort: 'fort', road: 'road', colonia: 'colonia', pw: 'public_works' }[key]);
    else if (kind === 'bld' && c.verb.cancel) { _sel = null; cancelConstruction(r.id, key); }
    else if (kind === 'op') { const a = E.agentAt(r.id); if (a) _agentDone(E.run(a.id, key)); }
    else if (kind === 'agent' || kind === 'away') { _sel = null; _agentDone(E.recall(key)); }
    else if (kind === 'free') { _sel = 'agent:' + key; _agentDone(E.post(key, r.id)); }
    else if (kind === 'recruit') { const res = E.recruit(); _sel = res.ok ? 'free:' + res.id : null; _agentDone(res); }
    else {
      // a new building: back to the buildings, its card (now being built) selected
      if (kind === 'new') { _list = false; _sel = 'bld:' + key; }
      pvBuild(key);
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    on('cab-tabs', _onTab);
    on('cab-tray-cards', _onTray);
    on('cab-tabs', _onVerb);   // the rail's button
    on('campaign-army-dock', _onCmd);   // the card, the rail's choices, the orders (after the tray's and the rail's own)
  });

  // a resize changes where the dock sits, how many cards a row holds, and the lanes' room
  let _resizeT = 0;
  window.addEventListener('resize', function () {
    clearTimeout(_resizeT);
    _resizeT = setTimeout(function () {
      if (!_id) return;
      II.ui.armyBar.fitLanes();
      _fitTabs();
      _fitRow();
      _laneKey = '';
      _relayout();
    }, 150);
  });

  II.cityDock = Object.assign(II.cityDock || {}, { open, walk, close, isOpen, openId, refresh });
})();

;
// js/army-merge.js
// ── ARMY REORGANIZE MODAL ─────────────────────────────────────────────────────
// Opens a side-by-side modal to transfer units between two co-located player
// armies. Provides per-unit transfer buttons and a "Merge All" shortcut.
// Triggered by the "⇄ Reorganize" button in the army-bar tray header.
//
// Public surface:
//   window.openArmyReorganizeModal(armyAId, armyBId)
//   window.closeArmyReorganizeModal()
// ─────────────────────────────────────────────────────────────────────────────

(function () {

  let _armyAId = null;
  let _armyBId = null;

  // ── Helpers ──────────────────────────────────────────────────────────────

  function _army(id) { return G && G.armies && G.armies[id]; }

  function _armyDisplayName(army) {
    if (!army) return '?';
    const gen = (typeof armyGeneral === 'function') ? armyGeneral(army) : null;
    if (gen) return gen.name;
    return 'Army ' + String(army.id).slice(-4);
  }

  function _unitName(unit) {
    const sp = II.armies.specialOfUnit ? II.armies.specialOfUnit(unit) : null;   // a people's special: its own name
    if (sp) return II.armies.specialTierName(sp, unit.tier);
    const fid = II.utils.playerKey();
    const tree = (typeof getTroopTree === 'function')
      ? getTroopTree(fid)
      : ((typeof TROOP_TREES !== 'undefined') ? TROOP_TREES[fid] : null);
    if (tree && tree[unit.cls] && tree[unit.cls][unit.tier - 1]) {
      return tree[unit.cls][unit.tier - 1].name;
    }
    return unit.cls.charAt(0).toUpperCase() + unit.cls.slice(1);
  }

  function _tierChevrons(tier) {
    if (tier === 3) return '✕';
    return '›'.repeat(tier);
  }

  // ── Modal DOM (created once) ──────────────────────────────────────────────

  function _ensureModal() {
    let el = document.getElementById('army-reorg-modal');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'army-reorg-modal';
    el.className = 'army-reorg-modal hidden';
    el.innerHTML =
      '<div class="army-reorg-backdrop"></div>' +
      '<div class="army-reorg-panel">' +
        '<div class="army-reorg-header">' +
          '<span class="army-reorg-header__title">Reorganize Armies</span>' +
          '<div class="army-reorg-header__actions" id="reorg-header-actions"></div>' +
          '<button class="army-reorg-close" onclick="closeArmyReorganizeModal()">✕</button>' +
        '</div>' +
        '<div class="army-reorg-body">' +
          '<div class="army-reorg-side" id="reorg-side-left"></div>' +
          '<div class="army-reorg-divider">⇄</div>' +
          '<div class="army-reorg-side" id="reorg-side-right"></div>' +
        '</div>' +
        '<div class="army-reorg-footer">' +
          '<button class="army-reorg-done-btn" onclick="closeArmyReorganizeModal()">Done</button>' +
        '</div>' +
      '</div>';
    el.querySelector('.army-reorg-backdrop').addEventListener('click', function () {
      closeArmyReorganizeModal();
    });
    document.body.appendChild(el);
    return el;
  }

  // ── Render one side's tray ────────────────────────────────────────────────

  // naval-combat: a fleet's reorg side lists ships (R/M + veterancy) instead of units.
  function _renderFleetSide(container, fromFleet, toFleetId, toFleet) {
    const ships = Array.isArray(fromFleet.ships) ? fromFleet.ships.filter(s => s) : [];
    const gen = (typeof armyGeneral === 'function') ? armyGeneral(fromFleet) : null;
    const genLine = gen
      ? '<span class="reorg-gen-badge">&#9875; ' + gen.name + '</span>'
      : '<span class="reorg-gen-badge reorg-gen-badge--empty">No admiral</span>';
    const mergeBtn = '<button class="army-reorg-merge-btn" ' + (ships.length === 0 ? 'disabled ' : '')
      + 'onclick="_reorgMergeAll(\'' + fromFleet.id + '\',\'' + toFleetId + '\')">Merge All &rsaquo;</button>';
    container.innerHTML =
      '<div class="army-reorg-side__hdr">' + genLine +
        '<span class="reorg-cap">' + ships.length + ' ships</span>' + mergeBtn + '</div>' +
      '<div class="army-reorg-side__name">' + _armyDisplayName(fromFleet) + '</div>' +
      '<div class="army-reorg-side__tray" id="reorg-tray-' + fromFleet.id + '"></div>';
    const tray = container.querySelector('.army-reorg-side__tray');
    if (!ships.length) { tray.innerHTML = '<div class="reorg-empty">No ships</div>'; return; }
    ships.forEach(function (sh) {
      const stats = II.navies.shipStats(sh, fromFleet.faction);
      const vr = (typeof shipVetRank === 'function') ? shipVetRank(sh) : 1;
      const pip = vr >= 3 ? '★★' : (vr === 2 ? '★' : '');
      const row = document.createElement('div');
      row.className = 'army-reorg-unit-row';
      row.innerHTML =
        '<div class="reorg-unit-info">' +
          '<span class="reorg-unit-name">' + (stats.name || 'Warship') + '</span>' +
          '<span class="reorg-unit-tier">' + (sh.type === 'missile' ? 'M' : 'R') + (pip ? ' ' + pip : '') + '</span>' +
        '</div>' +
        '<button class="army-reorg-xfer-btn" title="Transfer to ' + _armyDisplayName(toFleet) + '"' +
          ' onclick="_reorgTransfer(\'' + sh.id + '\',\'' + fromFleet.id + '\',\'' + toFleetId + '\')">&rsaquo;</button>';
      tray.appendChild(row);
    });
  }

  function _renderSide(container, fromArmy, toArmyId) {
    const toArmy = _army(toArmyId);
    if ((typeof isNavalArmy === 'function') && isNavalArmy(fromArmy)) {
      _renderFleetSide(container, fromArmy, toArmyId, toArmy);
      return;
    }
    const cap = (typeof getArmyMaxUnitStacks === 'function') ? getArmyMaxUnitStacks() : 20;
    const toCap = toArmy ? (typeof armyUnitStackCapacityRemaining === 'function'
      ? armyUnitStackCapacityRemaining(toArmy)
      : Math.max(0, cap - (toArmy.units || []).length))
      : 0;

    const stacks = Array.isArray(fromArmy.units) ? fromArmy.units.length : 0;
    const name = _armyDisplayName(fromArmy);
    const gen = (typeof armyGeneral === 'function') ? armyGeneral(fromArmy) : null;
    const genLine = gen
      ? '<span class="reorg-gen-badge">&#9876; ' + gen.name + '</span>'
      : '<span class="reorg-gen-badge reorg-gen-badge--empty">No commander</span>';

    // Merge-all button — transfers as many units as fit into the other army
    const mergeBtn = '<button class="army-reorg-merge-btn" '
      + (toCap <= 0 || stacks === 0 ? 'disabled ' : '')
      + 'onclick="_reorgMergeAll(\'' + fromArmy.id + '\',\'' + toArmyId + '\')">Merge All ›</button>';

    // Send-half — splits each unit TYPE down the middle rather than taking the
    // first half of the list, so the detachment keeps the parent's balance of
    // infantry, cavalry and archers instead of being all one arm.
    const halfBtn = '<button class="army-reorg-merge-btn army-reorg-half-btn" '
      + (toCap <= 0 || stacks < 2 ? 'disabled ' : '')
      + 'title="Send half of each unit type to the other army" '
      + 'onclick="_reorgSendHalf(\'' + fromArmy.id + '\',\'' + toArmyId + '\')">Send Half ›</button>';

    container.innerHTML =
      '<div class="army-reorg-side__hdr">' +
        genLine +
        '<span class="reorg-cap">' + stacks + '/' + cap + '</span>' +
        halfBtn +
        mergeBtn +
      '</div>' +
      '<div class="army-reorg-side__name">' + name + '</div>' +
      '<div class="army-reorg-side__tray" id="reorg-tray-' + fromArmy.id + '"></div>';

    const tray = container.querySelector('.army-reorg-side__tray');
    const units = Array.isArray(fromArmy.units) ? fromArmy.units.filter(u => u) : [];

    if (units.length === 0) {
      tray.innerHTML = '<div class="reorg-empty">No units</div>';
      return;
    }

    units.forEach(function (unit) {
      const row = document.createElement('div');
      row.className = 'army-reorg-unit-row';

      const maxFigs = II.armies.unitFullFigures ? II.armies.unitFullFigures(unit) : ((typeof unitFigureScale === 'function') ? unitFigureScale() : 10);
      const figs = Math.max(0, unit.figureCount || 0);
      const healthPct = maxFigs > 0 ? Math.round((figs / maxFigs) * 100) : 0;
      const healthCls = healthPct <= 30 ? 'reorg-hp--red' : (healthPct <= 70 ? 'reorg-hp--orange' : 'reorg-hp--green');
      const mercTag = unit.isMerc ? ' <em class="reorg-merc-tag">merc</em>' : '';

      row.innerHTML =
        '<div class="reorg-unit-info">' +
          '<span class="reorg-unit-name">' + _unitName(unit) + mercTag + '</span>' +
          '<span class="reorg-unit-tier">' + _tierChevrons(unit.tier) + '</span>' +
          '<span class="reorg-unit-hp ' + healthCls + '">' + figs + '/' + maxFigs + '</span>' +
        '</div>' +
        '<button class="army-reorg-xfer-btn' + (toCap <= 0 ? ' disabled' : '') + '"' +
          (toCap <= 0 ? ' disabled' : '') +
          ' title="Transfer to ' + _armyDisplayName(toArmy) + '"' +
          ' onclick="_reorgTransfer(\'' + unit.id + '\',\'' + fromArmy.id + '\',\'' + toArmyId + '\')">›</button>';

      tray.appendChild(row);
    });
  }

  // ── Render full modal contents ────────────────────────────────────────────

  function _renderModal() {
    const armyA = _army(_armyAId);
    const armyB = _army(_armyBId);
    if (!armyA || !armyB) { closeArmyReorganizeModal(); return; }

    const _titleEl = document.querySelector('#army-reorg-modal .army-reorg-header__title');
    if (_titleEl) _titleEl.textContent = ((typeof isNavalArmy === 'function') && isNavalArmy(armyA) && isNavalArmy(armyB))
      ? 'Reorganize Fleets' : 'Reorganize Armies';
    const left  = document.getElementById('reorg-side-left');
    const right = document.getElementById('reorg-side-right');
    if (left)  _renderSide(left,  armyA, _armyBId);
    if (right) _renderSide(right, armyB, _armyAId);

    // General transfer button: show only when exactly one army has a general
    const actionsEl = document.getElementById('reorg-header-actions');
    if (actionsEl) {
      actionsEl.innerHTML = '';
      const aHasGen = !!(armyA.generalId);
      const bHasGen = !!(armyB.generalId);
      if (aHasGen !== bHasGen) {
        const fromId = aHasGen ? _armyAId : _armyBId;
        const toId   = aHasGen ? _armyBId : _armyAId;
        const fromGen = (typeof armyGeneral === 'function') ? armyGeneral(_army(fromId)) : null;
        if (fromGen) {
          const btn = document.createElement('button');
          btn.className = 'army-reorg-gen-xfer-btn';
          btn.textContent = 'Transfer ' + fromGen.name.split(' ').pop();
          btn.title = 'Move general to the other army';
          btn.onclick = function () { _reorgTransferGeneral(fromId, toId); };
          actionsEl.appendChild(btn);
        }
      }
    }
  }

  // ── Transfer actions (called from inline onclick) ─────────────────────────

  window._reorgTransfer = function (id, fromId, toId) {
    const from = _army(fromId);
    if (from && (typeof isNavalArmy === 'function') && isNavalArmy(from)) {
      if (typeof transferShipById === 'function') transferShipById(fromId, id, toId);
    } else if (typeof transferUnitById === 'function') {
      transferUnitById(fromId, id, toId);
    }
    _renderModal();
  };

  window._reorgMergeAll = function (fromId, toId) {
    const from = _army(fromId), to = _army(toId);
    if (!from) return;
    if ((typeof isNavalArmy === 'function') && isNavalArmy(from)) {
      // Move every ship, then the carried marines + passenger generals.
      (from.ships || []).filter(s => s).map(s => s.id).forEach(function (sid) {
        if (typeof transferShipById === 'function') transferShipById(fromId, sid, toId);
      });
      if (to) {
        II.aboard.mark(from); II.aboard.mark(to);   // (each unit stays its own general's)
        if (Array.isArray(from.units) && from.units.length) {
          to.units = (to.units || []).concat(from.units); from.units = [];
          if (typeof rebuildLegacyShadowsFromUnits === 'function') { rebuildLegacyShadowsFromUnits(to); rebuildLegacyShadowsFromUnits(from); }
        }
        if (Array.isArray(from.passengerGenerals) && from.passengerGenerals.length) {
          to.passengerGenerals = (to.passengerGenerals || []).concat(from.passengerGenerals);
          from.passengerGenerals.forEach(function (pid) { const pg = G.generals && G.generals[pid]; if (pg) pg.armyId = toId; });
          from.passengerGenerals = [];
        }
      }
    } else if (Array.isArray(from.units)) {
      from.units.filter(u => u).map(u => u.id).forEach(function (uid) {
        if (typeof transferUnitById === 'function') transferUnitById(fromId, uid, toId);
      });
    }
    _renderModal();
  };

  /**
   * Send half of each unit TYPE to the other army.
   *
   * Splitting the raw list in half would hand over whatever happened to be at
   * the front of it — often every cavalry stack, or nothing but archers. Halving
   * per class instead means the detachment mirrors the parent army's balance,
   * which is what "half the army" is expected to mean.
   *
   * Weaker stacks go first, so the parent keeps its best units. Transfers run
   * through transferUnitById, so the destination's stack cap is still enforced
   * one unit at a time.
   */
  window._reorgSendHalf = function (fromId, toId) {
    const from = _army(fromId), to = _army(toId);
    if (!from || !to || !Array.isArray(from.units)) return;
    if ((typeof isNavalArmy === 'function') && isNavalArmy(from)) return;   // fleets use Merge All

    // (a people's special is halved on its own, never as its class's weakest)
    const byClass = {};
    from.units.forEach(u => { if (u) { const k = u.cls + (u.special ? ':' + u.special : ''); (byClass[k] = byClass[k] || []).push(u); } });

    const send = [];
    Object.keys(byClass).forEach(cls => {
      const list = byClass[cls];
      // Weakest first: fewest figures, then least veterancy.
      list.sort((a, b) => (a.figureCount || 0) - (b.figureCount || 0) || (a.xp || 0) - (b.xp || 0));
      const n = Math.floor(list.length / 2);          // odd counts leave the extra behind
      for (let i = 0; i < n; i++) send.push(list[i].id);
    });
    if (!send.length) return;

    send.forEach(uid => {
      if (typeof transferUnitById === 'function') transferUnitById(fromId, uid, toId);
    });
    _renderModal();
  };

  function _reorgTransferGeneral(fromId, toId) {
    const from = _army(fromId);
    const to   = _army(toId);
    if (!from || !to || !from.generalId) return;
    const genId = from.generalId;
    from.generalId = null;
    to.generalId   = genId;
    if (G.generals && G.generals[genId]) G.generals[genId].armyId = toId;
    _renderModal();
  }

  // ── Open / close ──────────────────────────────────────────────────────────

  window.openArmyReorganizeModal = function (armyAId, armyBId) {
    _armyAId = armyAId;
    _armyBId = armyBId;
    const modal = _ensureModal();
    _renderModal();
    modal.classList.remove('hidden');
  };

  window.closeArmyReorganizeModal = function () {
    const modal = document.getElementById('army-reorg-modal');
    if (modal) modal.classList.add('hidden');

    // Clean up armies that became empty and have no general
    const survivingId = _cleanupAfterReorg(_armyAId, _armyBId);

    _armyAId = null;
    _armyBId = null;

    if (typeof refresh === 'function') refresh();
    if (survivingId && typeof showArmyBar === 'function') {
      G.selectedArmy = survivingId;
      showArmyBar(survivingId);
    } else if (typeof updateSidebar === 'function') {
      updateSidebar();
    }
  };

  function _cleanupAfterReorg(idA, idB) {
    let survivor = null;
    [idA, idB].forEach(function (id) {
      const a = G && G.armies && G.armies[id];
      if (!a) return;
      const isFleet = (typeof isNavalArmy === 'function') && isNavalArmy(a);
      // A fleet is empty with no ships AND no marines (an emptied fleet is removed
      // even if it had an admiral — he's freed). A land army keeps its slot for a
      // waiting general.
      const isEmpty = isFleet
        ? (!Array.isArray(a.ships) || a.ships.length === 0) && (!Array.isArray(a.units) || a.units.length === 0)
        : (!Array.isArray(a.units) || a.units.length === 0) && !a.generalId;
      if (isEmpty) {
        if (a.generalId && G.generals && G.generals[a.generalId]) G.generals[a.generalId].armyId = null;
        (a.passengerGenerals || []).forEach(function (pid) { const pg = G.generals && G.generals[pid]; if (pg) pg.armyId = null; });
        if (G.selectedArmy === id) G.selectedArmy = null;
        delete G.armies[id];
      } else {
        survivor = survivor || id;
      }
    });
    // Prefer whichever is selected if both survived
    if (G.selectedArmy && G.armies && G.armies[G.selectedArmy]) {
      return G.selectedArmy;
    }
    return survivor;
  }

  // ── Deploy-bar → reorganize bridge ───────────────────────────────────────
  // Called by the "Reorganize with X" button in the undeployed-general tray.
  // Creates a bare empty army for the general (so the modal has two IDs to work
  // with), then opens the reorganize modal.
  window._deployBarReorg = function (generalId, otherArmyId) {
    if (typeof createEmptyArmyForGeneral !== 'function') return;
    const newArmyId = createEmptyArmyForGeneral(generalId);
    if (!newArmyId) return;
    if (typeof drawMap === 'function') drawMap();
    openArmyReorganizeModal(newArmyId, otherArmyId);
  };

  // ── Namespace ─────────────────────────────────────────────────────────────
  window.II = window.II || {};
  window.II.ui = window.II.ui || {};
  window.II.ui.armyMerge = {
    open:  window.openArmyReorganizeModal,
    close: window.closeArmyReorganizeModal,
  };

})();

;
